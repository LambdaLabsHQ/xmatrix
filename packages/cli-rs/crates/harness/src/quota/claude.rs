//! Claude subscription quota, asked of Claude Code via stream-json `get_usage`.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

use serde_json::Value;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};

use super::cache::KeyedProviderUsageCache;
use super::cli::{self, CliVersion, LoginEnvMode as ClaudeLogin};
use super::windows::normalized_quota_percent;
use crate::host::home_dir_path;
use crate::usage::{LlmQuotaAccount, LlmQuotaCredits, LlmQuotaUsage, LlmUsage};

/// Environment that makes a Claude Code spawn bill something other than the default login.
pub const CLAUDE_LOGIN_OVERRIDE_KEYS: &[&str] = &[
    "CLAUDE_CODE_OAUTH_TOKEN",
    "CLAUDE_CONFIG_DIR",
    "ANTHROPIC_API_KEY",
    "ANTHROPIC_AUTH_TOKEN",
    "ANTHROPIC_BASE_URL",
];

const MIN_GET_USAGE_CLI_VERSION: CliVersion = (2, 1, 261);
const CLAUDE_USAGE_TIMEOUT: Duration = Duration::from_millis(4_500);
const MAX_USAGE_STDOUT_BYTES: u64 = 4 * 1024 * 1024;
const CLAUDE_RATE_LIMIT_VERDICT_TTL: Duration = Duration::from_secs(10 * 60);
const CLAUDE_ACCOUNT_WINDOWS: [(&str, &str); 2] = [("five_hour", "5h"), ("seven_day", "1w")];

static CLAUDE_USAGE: KeyedProviderUsageCache =
    KeyedProviderUsageCache::new(Duration::from_secs(180), Duration::from_secs(60));
static CLAUDE_RATE_LIMIT_VERDICT: std::sync::Mutex<Option<(std::time::Instant, LlmUsage)>> =
    std::sync::Mutex::new(None);

pub(crate) fn invalidate_claude_quota_cache() {
    CLAUDE_USAGE.invalidate();
    if let Ok(mut verdict) = CLAUDE_RATE_LIMIT_VERDICT.lock() {
        *verdict = None;
    }
}

fn claude_window_usage(
    label: &str,
    percent: Option<f64>,
    reset_at: Option<String>,
    scope: Option<&str>,
) -> LlmQuotaUsage {
    LlmQuotaUsage {
        label: Some(label.to_string()),
        window: Some("claude".to_string()),
        percent,
        reset_at,
        scope: scope.map(str::to_string),
        ..LlmQuotaUsage::default()
    }
}

pub(crate) fn claude_rate_limit_event_usage(value: &Value) -> Option<LlmUsage> {
    if value.get("type").and_then(Value::as_str) != Some("rate_limit_event") {
        return None;
    }
    let info = value.get("rate_limit_info")?;
    let status = info.get("status").and_then(Value::as_str)?;
    let windows = info.get("unifiedWindows").and_then(Value::as_object)?;
    let quotas: Vec<LlmQuotaUsage> = CLAUDE_ACCOUNT_WINDOWS
        .into_iter()
        .filter_map(|(key, label)| {
            let w = windows.get(key)?;
            let frac = w.get("utilization").and_then(Value::as_f64)?;
            Some(claude_window_usage(
                label,
                normalized_quota_percent(Some(frac * 100.0), None, None),
                claude_resets_at(w),
                None,
            ))
        })
        .collect();
    if quotas.is_empty() {
        return None;
    }
    let on_overage = info.get("isUsingOverage").and_then(Value::as_bool) == Some(true);
    Some(super::provider_usage(
        Some(quotas),
        None,
        (status != "rejected").then(|| LlmQuotaAccount {
            allowed: Some(true),
            credits: on_overage.then(LlmQuotaCredits::default),
            reset_credits: None,
        }),
    ))
}

/// A rate-limit verdict's `resetsAt` (Unix seconds) as RFC 3339.
pub fn claude_resets_at(value: &Value) -> Option<String> {
    super::rfc3339_from_unix_secs(value.get("resetsAt").and_then(Value::as_i64)?)
}

/// Keep a `rate_limit_event` as this process's account quota; returns it.
pub fn record_claude_rate_limit_event(value: &Value) -> Option<LlmUsage> {
    let usage = claude_rate_limit_event_usage(value)?;
    if let Ok(mut verdict) = CLAUDE_RATE_LIMIT_VERDICT.lock() {
        *verdict = Some((std::time::Instant::now(), usage.clone()));
    }
    Some(usage)
}

fn fresh_claude_rate_limit_verdict() -> Option<LlmUsage> {
    let verdict = CLAUDE_RATE_LIMIT_VERDICT.lock().ok()?;
    let (seen, usage) = verdict.as_ref()?;
    (seen.elapsed() < CLAUDE_RATE_LIMIT_VERDICT_TTL).then(|| usage.clone())
}

/// The `get_usage` control request (plan rate limits only).
pub fn claude_get_usage_control_request(request_id: &str, detached: bool) -> Value {
    let mut request = serde_json::json!({ "subtype": "get_usage", "skip_behaviors": true });
    if detached {
        request["detached"] = Value::Bool(true);
    }
    serde_json::json!({
        "type": "control_request",
        "request_id": request_id,
        "request": request,
    })
}

fn claude_get_usage_answer(frame: &Value, request_id: &str) -> Option<Option<Value>> {
    if frame.get("type").and_then(Value::as_str) != Some("control_response") {
        return None;
    }
    let response = frame.get("response")?;
    if response.get("request_id").and_then(Value::as_str) != Some(request_id) {
        return None;
    }
    let success = response.get("subtype").and_then(Value::as_str) == Some("success");
    Some(success.then(|| response.get("response").cloned()).flatten())
}

fn claude_usage_window(window: &Value, label: &str, scope: Option<&str>) -> Option<LlmQuotaUsage> {
    let percent = normalized_quota_percent(
        window.get("utilization").and_then(Value::as_f64),
        None,
        None,
    )?;
    Some(claude_window_usage(
        label,
        Some(percent),
        window
            .get("resets_at")
            .and_then(Value::as_str)
            .map(str::to_string),
        scope,
    ))
}

/// Parse a `get_usage` answer into account windows, model-scoped windows, and extra-usage state.
pub fn claude_usage_report_from_value(report: &Value) -> Option<LlmUsage> {
    if report.get("rate_limits_available").and_then(Value::as_bool) != Some(true) {
        return None;
    }
    let limits = report.get("rate_limits")?.as_object()?;
    let account: Vec<LlmQuotaUsage> = CLAUDE_ACCOUNT_WINDOWS
        .into_iter()
        .filter_map(|(key, label)| claude_usage_window(limits.get(key)?, label, None))
        .collect();
    let scoped: Option<Vec<LlmQuotaUsage>> = limits
        .get("model_scoped")
        .and_then(Value::as_array)
        .map(|rows| {
            rows.iter()
                .filter_map(|row| {
                    let scope = row
                        .get("display_name")
                        .and_then(Value::as_str)
                        .map(str::trim)
                        .filter(|s| !s.is_empty())?;
                    claude_usage_window(row, "1w", Some(scope))
                })
                .collect()
        });
    if account.is_empty() && scoped.as_ref().is_none_or(Vec::is_empty) {
        return None;
    }
    let extra = limits.get("extra_usage");
    let extra_usage_serves = extra
        .and_then(|e| e.get("is_enabled"))
        .and_then(Value::as_bool)
        == Some(true)
        && extra
            .and_then(|e| e.get("utilization"))
            .and_then(Value::as_f64)
            .is_none_or(|spent| spent < 100.0);
    Some(super::provider_usage(
        (!account.is_empty()).then_some(account),
        scoped,
        extra_usage_serves.then(|| LlmQuotaAccount {
            allowed: None,
            credits: Some(LlmQuotaCredits::default()),
            reset_credits: None,
        }),
    ))
}

fn claude_credential_paths(
    login: ClaudeLogin,
    env: &(dyn Fn(&str) -> Option<String> + Sync),
    home: Option<&Path>,
) -> Vec<PathBuf> {
    let mut paths = Vec::new();
    let config_dir = (login == ClaudeLogin::Process)
        .then(|| {
            env("CLAUDE_CONFIG_DIR")
                .map(|r| r.trim().to_string())
                .filter(|v| !v.is_empty())
                .map(PathBuf::from)
        })
        .flatten()
        .or_else(|| home.map(|h| h.join(".claude")));
    if let Some(dir) = config_dir {
        paths.push(dir.join(".credentials.json"));
    }
    if let Some(home) = home {
        paths.push(home.join(".claude.json"));
    }
    paths
}

fn claude_login_key(login: ClaudeLogin, env: &(dyn Fn(&str) -> Option<String> + Sync)) -> String {
    let home = home_dir_path();
    let creds = claude_credential_paths(login, env, home.as_deref());
    cli::mode_login_cache_key(
        login,
        home.as_deref(),
        CLAUDE_LOGIN_OVERRIDE_KEYS,
        &["CLAUDE_CONFIG_DIR", "ANTHROPIC_BASE_URL"],
        env,
        &creds,
    )
}

fn resolve_claude_program() -> Option<PathBuf> {
    let fallbacks: Vec<PathBuf> = home_dir_path()
        .map(|h| vec![h.join(".local/bin/claude"), h.join(".claude/local/claude")])
        .unwrap_or_default();
    cli::resolve_program("claude", &fallbacks)
}

/// Whether a running Claude Code release answers `get_usage`.
pub fn claude_version_answers_get_usage(version: Option<&str>) -> bool {
    cli::version_at_least(
        "a running session",
        version.and_then(cli::parse_cli_semver),
        MIN_GET_USAGE_CLI_VERSION,
        "Claude Code",
    )
}

/// Read this process's Claude quota through `ask` (or a fresh `rate_limit_event` when `verdict`).
pub async fn read_claude_usage_with<F, Fut>(force: bool, verdict: bool, ask: F) -> Option<LlmUsage>
where
    F: FnOnce() -> Fut,
    Fut: std::future::Future<Output = Option<Value>>,
{
    read_claude_usage_as(ClaudeLogin::Process, force, verdict, &cli::process_env, ask).await
}

async fn read_claude_usage_as<F, Fut>(
    login: ClaudeLogin,
    force: bool,
    verdict: bool,
    env: &(dyn Fn(&str) -> Option<String> + Sync),
    ask: F,
) -> Option<LlmUsage>
where
    F: FnOnce() -> Fut,
    Fut: std::future::Future<Output = Option<Value>>,
{
    if super::quota_probes_disabled_in(env) {
        return None;
    }
    if verdict && let Some(v) = fresh_claude_rate_limit_verdict() {
        return Some(v);
    }
    let mut ask = Some(ask);
    CLAUDE_USAGE
        .read_fenced(
            force,
            false,
            || claude_login_key(login, env),
            || {
                let ask = ask.take();
                async move {
                    ask?()
                        .await
                        .as_ref()
                        .and_then(claude_usage_report_from_value)
                }
            },
        )
        .await
}

pub async fn read_claude_usage(force: bool, verdict: bool) -> Option<LlmUsage> {
    read_claude_usage_with(force, verdict, || ask_spawned_claude(ClaudeLogin::Process)).await
}

pub fn known_claude_usage(verdict: bool) -> Option<LlmUsage> {
    if super::quota_probes_disabled() {
        return None;
    }
    if verdict && let Some(v) = fresh_claude_rate_limit_verdict() {
        return Some(v);
    }
    CLAUDE_USAGE
        .hit(&claude_login_key(ClaudeLogin::Process, &cli::process_env))
        .flatten()
}

pub(crate) async fn read_claude_usage_for_default_account(force: bool) -> Option<LlmUsage> {
    read_claude_usage_as(
        ClaudeLogin::DefaultLogin,
        force,
        false,
        &cli::process_env,
        || ask_spawned_claude(ClaudeLogin::DefaultLogin),
    )
    .await
}

async fn ask_spawned_claude(login: ClaudeLogin) -> Option<Value> {
    let program = resolve_claude_program()?;
    ask_claude_program(
        &program,
        login,
        home_dir_path().as_deref(),
        CLAUDE_USAGE_TIMEOUT,
    )
    .await
}

fn claude_usage_command(
    program: &Path,
    login: ClaudeLogin,
    home: Option<&Path>,
) -> tokio::process::Command {
    let mut command = cli::probe_command(program, home);
    command
        .args([
            "-p",
            "--input-format",
            "stream-json",
            "--output-format",
            "stream-json",
            "--verbose",
        ])
        .stdin(std::process::Stdio::piped())
        .stderr(std::process::Stdio::null());
    cli::strip_login_overrides(&mut command, login, CLAUDE_LOGIN_OVERRIDE_KEYS);
    command
}

async fn ask_claude_program(
    program: &Path,
    login: ClaudeLogin,
    home: Option<&Path>,
    timeout: Duration,
) -> Option<Value> {
    static NEXT_REQUEST: AtomicU64 = AtomicU64::new(1);
    if !cli::cli_at_least(program, home, MIN_GET_USAGE_CLI_VERSION, "Claude Code").await {
        return None;
    }
    let mut child = claude_usage_command(program, login, home).spawn().ok()?;
    let mut stdin = child.stdin.take()?;
    let stdout = child.stdout.take()?;
    let request_id = format!(
        "xmatrix-usage-{}",
        NEXT_REQUEST.fetch_add(1, Ordering::Relaxed)
    );
    let exchange = async {
        cli::write_json_line(
            &mut stdin,
            &claude_get_usage_control_request(&request_id, false),
        )
        .await?;
        let mut lines = BufReader::new(stdout.take(MAX_USAGE_STDOUT_BYTES)).lines();
        while let Some(line) = lines.next_line().await.ok()? {
            if let Ok(frame) = serde_json::from_str::<Value>(&line)
                && let Some(answer) = claude_get_usage_answer(&frame, &request_id)
            {
                return answer;
            }
        }
        None
    };
    let answer = tokio::time::timeout(timeout, exchange).await.ok().flatten();
    drop(stdin);
    cli::kill_and_wait(&mut child).await;
    answer
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::quota::{assert_provider_window_labels as assert_labels, check_quotas};
    use serde_json::json;

    fn report() -> Value {
        json!({
            "session": { "total_cost_usd": 0 }, "subscription_type": "pro", "rate_limits_available": true,
            "rate_limits": {
                "five_hour": { "utilization": 30, "resets_at": "2030-01-01T05:00:00.000001+00:00", "limit_dollars": null, "locked_reason": null },
                "seven_day": { "utilization": 60, "resets_at": "2030-01-03T18:00:00.000002+00:00" },
                "seven_day_oauth_apps": null, "seven_day_opus": null, "seven_day_sonnet": null,
                "extra_usage": { "is_enabled": false, "monthly_limit": null, "used_credits": null, "utilization": null, "currency": null },
                "model_scoped": [{ "display_name": "Fable", "utilization": 100, "resets_at": "2030-01-03T17:59:59.000003+00:00" }]
            },
            "behaviors": null
        })
    }

    fn rle(status: &str, kind: &str, seven_day: f64, overage: bool) -> Value {
        json!({
            "type": "rate_limit_event",
            "rate_limit_info": {
                "status": status, "resetsAt": 1_791_482_400, "rateLimitType": kind,
                "utilization": seven_day, "isUsingOverage": overage,
                "unifiedWindows": {
                    "five_hour": { "utilization": 0.35, "resetsAt": 1_791_237_600 },
                    "seven_day": { "utilization": seven_day, "resetsAt": 1_791_482_400 }
                }
            }
        })
    }

    #[test]
    fn get_usage_reports_control_messages_env_overrides_and_verdicts() {
        let u = claude_usage_report_from_value(&report()).unwrap();
        assert!(u.quota_observed_at.is_some() && u.quota_account.is_none());
        let acct = assert_labels(u.clone(), &["5h", "1w"]);
        check_quotas(
            &acct,
            &[
                (None, Some("5h"), 30.0, None),
                (
                    None,
                    Some("1w"),
                    60.0,
                    Some("2030-01-03T18:00:00.000002+00:00"),
                ),
            ],
        );
        check_quotas(
            &u.scoped_quota_usages.unwrap(),
            &[(Some("Fable"), Some("1w"), 100.0, None)],
        );

        let mut r = report();
        r["rate_limits"]["model_scoped"] = json!([]);
        assert!(
            claude_usage_report_from_value(&r)
                .unwrap()
                .scoped_quota_usages
                .is_some_and(|v| v.is_empty())
        );
        r["rate_limits"]
            .as_object_mut()
            .unwrap()
            .remove("model_scoped");
        assert!(
            claude_usage_report_from_value(&r)
                .unwrap()
                .scoped_quota_usages
                .is_none()
        );
        r["rate_limits"]["extra_usage"] = json!({ "is_enabled": true, "monthly_limit": 5000, "used_credits": 100, "utilization": 2.0 });
        let paid = claude_usage_report_from_value(&r)
            .unwrap()
            .quota_account
            .unwrap();
        assert!(paid.credits.is_some() && paid.allowed.is_none());
        r["rate_limits"]["extra_usage"]["utilization"] = json!(100);
        assert!(
            claude_usage_report_from_value(&r)
                .unwrap()
                .quota_account
                .is_none()
        );

        for bad in [
            json!({ "rate_limits_available": false, "rate_limits": null }),
            json!({ "rate_limits_available": true, "rate_limits": { "five_hour": null, "seven_day": { "utilization": null } } }),
            json!("nope"),
            json!({}),
        ] {
            assert!(claude_usage_report_from_value(&bad).is_none());
        }

        let req = claude_get_usage_control_request("r-7", false);
        assert_eq!(req["type"], "control_request");
        assert_eq!(req["request_id"], "r-7");
        assert_eq!(
            req["request"],
            json!({ "subtype": "get_usage", "skip_behaviors": true })
        );
        assert_eq!(
            claude_get_usage_control_request("r-8", true)["request"]["detached"],
            true
        );
        let ans = |id: &str, st: &str| json!({ "type": "control_response", "response": { "subtype": st, "request_id": id, "response": { "ok": 1 } } });
        assert_eq!(
            claude_get_usage_answer(&ans("r-7", "success"), "r-7"),
            Some(Some(json!({ "ok": 1 })))
        );
        assert_eq!(
            claude_get_usage_answer(&ans("r-7", "error"), "r-7"),
            Some(None)
        );
        assert_eq!(
            claude_get_usage_answer(&ans("other", "success"), "r-7"),
            None
        );
        assert_eq!(
            claude_get_usage_answer(&json!({ "type": "system" }), "r-7"),
            None
        );

        let dcmd = claude_usage_command(Path::new("claude"), ClaudeLogin::DefaultLogin, None);
        let denvs: Vec<_> = dcmd.as_std().get_envs().collect();
        for k in CLAUDE_LOGIN_OVERRIDE_KEYS {
            assert!(
                denvs.iter().any(|(ek, ev)| *ek == *k && ev.is_none()),
                "{k}"
            );
        }
        let pcmd = claude_usage_command(Path::new("claude"), ClaudeLogin::Process, None);
        assert!(pcmd.as_std().get_envs().all(|(_, v)| v.is_some()));

        let warn = claude_rate_limit_event_usage(&rle("allowed_warning", "seven_day", 0.99, false))
            .unwrap();
        assert!(warn.quota_observed_at.is_some() && warn.scoped_quota_usages.is_none());
        let wq = assert_labels(warn.clone(), &["5h", "1w"]);
        check_quotas(
            &wq,
            &[
                (None, Some("5h"), 35.0, None),
                (None, Some("1w"), 99.0, Some("2026-10-08T18:00:00Z")),
            ],
        );
        let wa = warn.quota_account.unwrap();
        assert!(wa.allowed == Some(true) && wa.credits.is_none());

        let ov = claude_rate_limit_event_usage(&rle("allowed", "seven_day", 1.0, true))
            .unwrap()
            .quota_account
            .unwrap();
        assert!(ov.allowed == Some(true) && ov.credits.is_some());

        for kind in ["seven_day_fable", "seven_day"] {
            let rej = claude_rate_limit_event_usage(&rle("rejected", kind, 0.5, true)).unwrap();
            assert!(rej.quota_account.is_none() && rej.scoped_quota_usages.is_none());
            let rq = rej.quota_usages.unwrap();
            assert!(
                rq.len() == 2
                    && rq.iter().all(|w| w.scope.is_none())
                    && rq[1].percent == Some(50.0)
            );
        }
        assert!(claude_rate_limit_event_usage(&json!({ "type": "assistant" })).is_none());
        assert!(claude_rate_limit_event_usage(&json!({ "type": "rate_limit_event", "rate_limit_info": { "status": "allowed", "rateLimitType": "five_hour" } })).is_none());
    }

    #[tokio::test]
    async fn disabled_switch_and_recorded_verdict_short_circuit_claude() {
        let off = |k: &str| (k == super::super::QUOTA_PROBES_DISABLE_ENV).then(|| "1".into());
        let asked = std::sync::atomic::AtomicBool::new(false);
        let u = read_claude_usage_as(ClaudeLogin::DefaultLogin, true, false, &off, || async {
            asked.store(true, Ordering::SeqCst);
            Some(report())
        })
        .await;
        assert!(u.is_none() && !asked.load(Ordering::SeqCst));

        record_claude_rate_limit_event(&rle("allowed_warning", "seven_day", 0.99, false)).unwrap();
        let cached = read_claude_usage_with(true, true, || async {
            asked.store(true, Ordering::SeqCst);
            None
        })
        .await
        .unwrap();
        assert!(!asked.load(Ordering::SeqCst));
        assert_eq!(cached.quota_account.unwrap().allowed, Some(true));
        assert_eq!(cached.quota_usages.unwrap()[1].percent, Some(99.0));
    }

    #[cfg(unix)]
    mod fake_cli {
        use super::*;
        use crate::quota::TestTempDir;

        fn fake_claude(dir: &Path, ver: &str, rep: &Value) -> PathBuf {
            let log = dir.join("stdin.log");
            let ans = json!({ "type": "control_response", "response": { "subtype": "success", "request_id": "__ID__", "response": rep } }).to_string();
            let s = format!(
                "#!/bin/sh\nif [ \"$1\" = \"--version\" ]; then echo \"{ver} (Claude Code)\"; exit 0; fi\n\
                 echo '{{\"type\":\"system\",\"subtype\":\"status\"}}'\n\
                 while IFS= read -r line; do\n  printf '%s\\n' \"$line\" >> \"{}\"\n  id=$(printf '%s' \"$line\" | sed -n 's/.*\"request_id\":\"\\([^\"]*\\)\".*/\\1/p')\n  printf '%s\\n' '{ans}' | sed \"s/__ID__/$id/\"\ndone\n",
                log.display()
            );
            let p = dir.join("claude");
            crate::quota::write_test_executable(&p, &s);
            p
        }

        async fn ask(p: &Path, d: &Path) -> Option<Value> {
            ask_claude_program(
                p,
                ClaudeLogin::DefaultLogin,
                Some(d),
                Duration::from_secs(10),
            )
            .await
        }

        #[tokio::test]
        async fn spawned_claude_sends_get_usage_and_respects_version_gate() {
            let d = TestTempDir::new("claude", "ask");
            let rep = ask(&fake_claude(&d, "2.1.331", &report()), &d)
                .await
                .unwrap();
            assert!(claude_usage_report_from_value(&rep).is_some());
            let raw = std::fs::read_to_string(d.join("stdin.log")).unwrap();
            let lines: Vec<Value> = raw
                .lines()
                .map(|l| serde_json::from_str(l).unwrap())
                .collect();
            assert_eq!(lines.len(), 1);
            assert_eq!(lines[0]["type"], "control_request");
            assert_eq!(lines[0]["request"]["subtype"], "get_usage");
            assert_eq!(lines[0]["request"]["skip_behaviors"], true);

            let old = TestTempDir::new("claude", "old");
            assert!(
                ask(&fake_claude(&old, "2.1.260", &report()), &old)
                    .await
                    .is_none()
            );
            assert!(!old.join("stdin.log").exists());
        }

        #[test]
        fn a_read_opens_no_claude_credential() {
            let d = TestTempDir::new("claude", "fifo");
            let p = fake_claude(&d, "2.1.331", &report());
            let home = d.to_path_buf();
            let fifos = [d.join(".claude/.credentials.json"), d.join(".claude.json")];
            assert!(
                crate::quota::read_beside_fifos(&fifos, async move { ask(&p, &home).await })
                    .is_some()
            );
        }
    }

    #[tokio::test]
    async fn live_e2e_claude_get_usage() {
        if std::env::var("XMATRIX_LIVE_QUOTA_E2E").ok().as_deref() != Some("1") {
            return;
        }
        let u = read_claude_usage_for_default_account(true).await.unwrap();
        assert!(
            u.quota_usages
                .unwrap()
                .iter()
                .any(|w| w.label.as_deref() == Some("1w"))
        );
    }
}
