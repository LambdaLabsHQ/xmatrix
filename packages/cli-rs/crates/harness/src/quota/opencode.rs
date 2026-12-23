//! OpenCode quota via `opencode serve` (2.2.0+) or granted Go endpoint (earlier).

use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde_json::Value;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};

use super::cache::KeyedCache;
use super::cli::{self, CliVersion};
use super::grant::{GrantedRead, SignInReadGrant};
use super::windows::{percent_window, used_limit_window};
use crate::fields::{first_f64, first_string};
use crate::host::{home_dir_path, loopback_client};
use crate::usage::{LlmQuotaUsage, LlmUsage};

pub const MIN_USAGE_LIMITS_CLI_VERSION: CliVersion = (2, 2, 0);
const OPENCODE_GO_USAGE_URL: &str = "https://opencode.ai/zen/go/v1/usage";
/// Total wall-clock budget for `opencode serve` quota probing (including up to
/// `OPENCODE_SERVE_MAX_ATTEMPTS` attempts with exponential backoff), aligned
/// with the daemon's `PROBE_TARGET_BUDGET`.
const OPENCODE_USAGE_TIMEOUT: Duration = Duration::from_secs(15);
const OPENCODE_SERVE_MAX_ATTEMPTS: usize = 3;
const OPENCODE_SERVE_INITIAL_BACKOFF: Duration = Duration::from_millis(500);
const OPENCODE_SERVE_MIN_ATTEMPT_BUDGET: Duration = Duration::from_millis(500);
const USAGE_LIMITS_PATH: &str = "/api/experimental/usage/limits";
const SERVER_USER: &str = "opencode";
const MAX_SERVE_STDOUT_BYTES: u64 = 64 * 1024;
const FRESH_TTL: Duration = Duration::from_secs(180);
const ERROR_TTL: Duration = Duration::from_secs(60);

#[derive(Debug, PartialEq, Eq)]
enum OpenCodeQuotaSource {
    Go,
    Zen { model: String },
    Unknown,
    None,
}

fn opencode_quota_source(model: Option<&str>) -> OpenCodeQuotaSource {
    let Some((provider, id)) = model
        .map(str::trim)
        .filter(|m| !m.is_empty())
        .and_then(|m| m.split_once('/'))
    else {
        return OpenCodeQuotaSource::Unknown;
    };
    match provider.to_ascii_lowercase().as_str() {
        "opencode-go" => OpenCodeQuotaSource::Go,
        "opencode" => OpenCodeQuotaSource::Zen {
            model: id.to_string(),
        },
        _ => OpenCodeQuotaSource::None,
    }
}

pub async fn read_opencode_usage_for_model(force: bool, model: Option<&str>) -> Option<LlmUsage> {
    let source = opencode_quota_source(model);
    if source == OpenCodeQuotaSource::None || super::quota_probes_disabled() {
        return None;
    }
    official_usage(
        &resolve_opencode_program()?,
        home_dir_path().as_deref(),
        force,
        source,
    )
    .await
}

pub async fn read_opencode_go_usage(force: bool) -> Option<LlmUsage> {
    read_opencode_usage_for_model(force, None).await
}

async fn official_usage(
    program: &Path,
    home: Option<&Path>,
    force: bool,
    source: OpenCodeQuotaSource,
) -> Option<LlmUsage> {
    let limits = read_opencode_usage_limits(program, home, force).await?;
    match source {
        OpenCodeQuotaSource::Go | OpenCodeQuotaSource::Unknown => {
            opencode_go_usage_from_limits(&limits)
        }
        OpenCodeQuotaSource::Zen { model } => opencode_budget_usage_from_limits(&limits, &model),
        OpenCodeQuotaSource::None => None,
    }
}

pub fn needs_sign_in_grant(version: Option<CliVersion>) -> bool {
    version.is_some_and(|version| version < MIN_USAGE_LIMITS_CLI_VERSION)
}

pub async fn read_opencode_usage_granted(
    force: bool,
    model: Option<&str>,
    grant: Option<&SignInReadGrant>,
) -> GrantedRead {
    read_opencode_usage_granted_with(
        force,
        model,
        grant,
        resolve_opencode_program().as_deref(),
        home_dir_path().as_deref(),
        &LocalOpenCodeSignIn {
            dirs: opencode_auth_dirs(),
        },
        OPENCODE_GO_USAGE_URL,
    )
    .await
}

async fn read_opencode_usage_granted_with(
    force: bool,
    model: Option<&str>,
    grant: Option<&SignInReadGrant>,
    program: Option<&Path>,
    home: Option<&Path>,
    sign_in: &dyn OpenCodeSignIn,
    go_endpoint: &str,
) -> GrantedRead {
    if super::quota_probes_disabled() {
        return GrantedRead::Closed;
    }
    let nothing = || GrantedRead::Read {
        usage: None,
        bound: None,
    };
    let source = opencode_quota_source(model);
    let Some(program) = program.filter(|_| source != OpenCodeQuotaSource::None) else {
        return nothing();
    };
    let version = cli::cli_version(program, home).await;
    if !needs_sign_in_grant(version) {
        return match version {
            Some(_) => GrantedRead::Read {
                usage: official_usage(program, home, force, source).await,
                bound: None,
            },
            None => nothing(),
        };
    }
    let Some(grant) = grant else {
        return GrantedRead::Closed;
    };
    if matches!(source, OpenCodeQuotaSource::Zen { .. }) {
        return nothing();
    }
    read_go_usage_under_grant(force, grant, sign_in, go_endpoint).await
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum GoSignIn {
    Key(String),
    Expired,
}

pub(crate) trait OpenCodeSignIn: Sync {
    fn go_sign_in(&self) -> Option<GoSignIn>;
}

struct LocalOpenCodeSignIn {
    dirs: Vec<PathBuf>,
}

impl OpenCodeSignIn for LocalOpenCodeSignIn {
    fn go_sign_in(&self) -> Option<GoSignIn> {
        if let Some(key) = crate::host::env_non_empty("OPENCODE_API_KEY") {
            return Some(GoSignIn::Key(key));
        }
        self.dirs.iter().find_map(|dir| {
            let value: Value =
                serde_json::from_str(&std::fs::read_to_string(dir.join("auth.json")).ok()?).ok()?;
            go_sign_in_from_auth(&value, super::now_unix_ms())
        })
    }
}

fn opencode_auth_dirs() -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if let Some(xdg) = std::env::var_os("XDG_DATA_HOME") {
        dirs.push(PathBuf::from(xdg).join("opencode"));
    }
    if let Some(home) = home_dir_path() {
        dirs.extend([
            home.join(".local/share/opencode"),
            home.join("Library/Application Support/opencode"),
            home.join("AppData/Roaming/opencode"),
        ]);
    }
    if let Some(appdata) = std::env::var_os("APPDATA") {
        dirs.push(PathBuf::from(appdata).join("opencode"));
    }
    dirs
}

fn go_sign_in_from_auth(value: &Value, now_ms: i64) -> Option<GoSignIn> {
    let entry = value.as_object()?.get("opencode-go")?.as_object()?;
    let token = first_string(entry, &["key", "apiKey", "api_key", "access", "token"])?;
    if entry
        .get("expires")
        .and_then(Value::as_i64)
        .is_some_and(|expires| expires <= now_ms)
    {
        return Some(GoSignIn::Expired);
    }
    Some(GoSignIn::Key(token))
}

async fn read_go_usage_under_grant(
    force: bool,
    grant: &SignInReadGrant,
    sign_in: &dyn OpenCodeSignIn,
    endpoint: &str,
) -> GrantedRead {
    let cache = super::cache::account_meter_cache(super::cache::AccountMeter::OpenCode);
    let token = match sign_in.go_sign_in() {
        None => {
            return GrantedRead::Read {
                usage: cache.unavailable(),
                bound: None,
            };
        }
        Some(GoSignIn::Expired) => {
            cache.clear();
            return GrantedRead::SignInExpired;
        }
        Some(GoSignIn::Key(token)) => token,
    };
    super::grant::read_under_grant(
        super::cache::AccountMeter::OpenCode,
        "opencode",
        force,
        grant,
        &token,
        |token| {
            super::bearer_json_get(endpoint, token)
                .header(reqwest::header::USER_AGENT, "xmatrix/opencode")
        },
        opencode_go_usage_from_value,
    )
    .await
}

const GO_WINDOWS: [(&str, &str); 3] = [("rolling", "5h"), ("weekly", "1w"), ("monthly", "1mo")];

fn opencode_go_windows(
    root: &Value,
    parse: impl Fn(&Value, &str) -> Option<LlmQuotaUsage>,
) -> Option<LlmUsage> {
    let quotas = GO_WINDOWS
        .into_iter()
        .filter_map(|(field, label)| parse(root.get(field)?, label))
        .collect();
    super::observed_provider_quotas(quotas)
}

pub(crate) fn opencode_go_usage_from_value(value: &Value) -> Option<LlmUsage> {
    let payload = value
        .get("usage")
        .filter(|v| v.is_object())
        .unwrap_or(value);
    opencode_go_windows(payload, |entry, label| {
        let entry = entry.as_object()?;
        let percent = first_f64(
            entry,
            &[
                "percent",
                "usedPercent",
                "used_percent",
                "usagePercent",
                "usage_percent",
            ],
        )?;
        let exhausted = first_string(entry, &["status"])
            .is_some_and(|status| !status.eq_ignore_ascii_case("ok"))
            || percent >= 100.0;
        Some(percent_window(
            label,
            "opencode",
            percent,
            exhausted,
            first_string(entry, &["resetsAt", "resets_at", "resetAt", "reset_at"]),
        ))
    })
}

static OPENCODE_LIMITS: KeyedCache<Value> = KeyedCache::new(FRESH_TTL, ERROR_TTL);

fn opencode_limits_cache_key(home: Option<&Path>) -> String {
    let mut paths: Vec<PathBuf> = opencode_auth_dirs()
        .into_iter()
        .map(|dir| dir.join("auth.json"))
        .collect();
    if let Some(home) = home {
        paths.push(home.join(".local/share/opencode/auth.json"));
    }
    cli::credential_state_fingerprint(&paths)
}

pub(crate) fn invalidate_opencode_quota_cache() {
    OPENCODE_LIMITS.invalidate();
    super::cache::account_meter_cache(super::cache::AccountMeter::OpenCode).clear();
}

async fn read_opencode_usage_limits(
    program: &Path,
    home: Option<&Path>,
    force: bool,
) -> Option<Value> {
    if super::quota_probes_disabled() {
        return None;
    }
    OPENCODE_LIMITS
        .read_fenced(
            force,
            true,
            || opencode_limits_cache_key(home),
            || ask_opencode_serve(program, home, OPENCODE_USAGE_TIMEOUT),
        )
        .await
}

fn resolve_opencode_program() -> Option<PathBuf> {
    let fallbacks: Vec<PathBuf> = home_dir_path()
        .map(|h| {
            #[cfg(windows)]
            {
                vec![
                    h.join(".opencode/bin/opencode.exe"),
                    h.join(".opencode/bin/opencode"),
                ]
            }
            #[cfg(not(windows))]
            {
                vec![h.join(".opencode/bin/opencode")]
            }
        })
        .unwrap_or_default();
    cli::resolve_program("opencode", &fallbacks)
}

fn one_time_password() -> String {
    use std::hash::{BuildHasher, Hasher};
    (0..2)
        .map(|_| {
            let mut hasher = std::collections::hash_map::RandomState::new().build_hasher();
            hasher.write_u128(Instant::now().elapsed().as_nanos());
            format!("{:016x}", hasher.finish())
        })
        .collect()
}

fn opencode_serve_command(
    program: &Path,
    home: Option<&Path>,
    password: &str,
) -> tokio::process::Command {
    let mut command = cli::probe_command(program, home);
    command
        .args(["serve", "--hostname", "127.0.0.1", "--port", "0"])
        .env("OPENCODE_SERVER_PASSWORD", password)
        // A short-lived quota probe never watches workspace files; disabling
        // the watcher avoids Linux inotify EMFILE stalls and home-dir scans.
        .env("OPENCODE_FILEWATCHER_DISABLE", "1")
        .env("OPENCODE_DISABLE_FILEWATCHER", "1")
        .stderr(std::process::Stdio::null());
    command
}

fn opencode_listening_url(line: &str) -> Option<String> {
    let start = line.find("http://127.0.0.1:")?;
    let url: String = line[start..]
        .chars()
        .take_while(|ch| !ch.is_whitespace())
        .collect();
    let port = url.strip_prefix("http://127.0.0.1:")?;
    (!port.is_empty() && port.chars().all(|ch| ch.is_ascii_digit())).then_some(url)
}

#[derive(Debug, PartialEq)]
enum ServeAttempt {
    Observed(Value),
    /// Terminal refusal or valid empty payload where retrying will not help.
    Terminal,
    /// Transient spawn, bind, transport, timeout, or 408/429/5xx failure.
    Retryable,
}

fn is_retryable_serve_status(status: reqwest::StatusCode) -> bool {
    status == reqwest::StatusCode::REQUEST_TIMEOUT
        || status == reqwest::StatusCode::TOO_MANY_REQUESTS
        || status.is_server_error()
}

fn serve_attempt_budget(remaining: Duration, total: Duration, attempt: usize) -> Duration {
    match attempt {
        0 => remaining.min(total / 3),
        1 => remaining.min((total * 2) / 3),
        _ => remaining,
    }
}

async fn retry_serve_with_backoff<F, Fut>(
    total_timeout: Duration,
    initial_backoff: Duration,
    max_attempts: usize,
    mut run_attempt: F,
) -> Option<Value>
where
    F: FnMut(Duration) -> Fut,
    Fut: std::future::Future<Output = ServeAttempt>,
{
    let deadline = Instant::now() + total_timeout;
    let attempts = max_attempts.max(1);
    for attempt in 0..attempts {
        let Some(remaining) = deadline.checked_duration_since(Instant::now()) else {
            break;
        };
        if attempt > 0 && remaining < OPENCODE_SERVE_MIN_ATTEMPT_BUDGET {
            break;
        }
        let budget = serve_attempt_budget(remaining, total_timeout, attempt);
        match run_attempt(budget).await {
            ServeAttempt::Observed(value) => return Some(value),
            ServeAttempt::Terminal => return None,
            ServeAttempt::Retryable => {
                if attempt + 1 >= attempts {
                    break;
                }
                let backoff = initial_backoff.saturating_mul(1u32 << attempt);
                let Some(left) = deadline.checked_duration_since(Instant::now()) else {
                    break;
                };
                if left <= backoff + OPENCODE_SERVE_MIN_ATTEMPT_BUDGET {
                    break;
                }
                tokio::time::sleep(backoff).await;
            }
        }
    }
    None
}

async fn ask_opencode_serve_once(
    program: &Path,
    home: Option<&Path>,
    timeout: Duration,
) -> ServeAttempt {
    let password = one_time_password();
    let Ok(mut child) = opencode_serve_command(program, home, &password).spawn() else {
        return ServeAttempt::Retryable;
    };
    let Some(stdout) = child.stdout.take() else {
        cli::kill_and_wait(&mut child).await;
        return ServeAttempt::Retryable;
    };
    let exchange = async {
        let mut lines = BufReader::new(stdout.take(MAX_SERVE_STDOUT_BYTES)).lines();
        let url = loop {
            match lines.next_line().await {
                Ok(Some(line)) => {
                    if let Some(url) = opencode_listening_url(&line) {
                        break url;
                    }
                }
                Ok(None) | Err(_) => return ServeAttempt::Retryable,
            }
        };
        let response = match loopback_client()
            .get(format!("{url}{USAGE_LIMITS_PATH}"))
            .basic_auth(SERVER_USER, Some(&password))
            .header(reqwest::header::ACCEPT, "application/json")
            .send()
            .await
        {
            Ok(response) => response,
            Err(_) => return ServeAttempt::Retryable,
        };
        let status = response.status();
        if !status.is_success() {
            return if is_retryable_serve_status(status) {
                ServeAttempt::Retryable
            } else {
                ServeAttempt::Terminal
            };
        }
        match response.json::<Value>().await {
            Ok(body) => match body.get("data").cloned() {
                Some(data) => ServeAttempt::Observed(data),
                None => ServeAttempt::Terminal,
            },
            Err(_) => ServeAttempt::Retryable,
        }
    };
    let outcome = tokio::time::timeout(timeout, exchange)
        .await
        .unwrap_or(ServeAttempt::Retryable);
    cli::kill_and_wait(&mut child).await;
    outcome
}

async fn ask_opencode_serve(
    program: &Path,
    home: Option<&Path>,
    timeout: Duration,
) -> Option<Value> {
    if !cli::cli_at_least(program, home, MIN_USAGE_LIMITS_CLI_VERSION, "OpenCode").await {
        return None;
    }
    retry_serve_with_backoff(
        timeout,
        OPENCODE_SERVE_INITIAL_BACKOFF,
        OPENCODE_SERVE_MAX_ATTEMPTS,
        |attempt_timeout| ask_opencode_serve_once(program, home, attempt_timeout),
    )
    .await
}

fn reset_from_millis(value: Option<&Value>) -> Option<String> {
    let millis = value?.as_f64().filter(|m| m.is_finite())?;
    super::rfc3339_from_unix_millis(millis as i64)
}

pub(crate) fn opencode_go_usage_from_limits(limits: &Value) -> Option<LlmUsage> {
    opencode_go_windows(limits.get("go")?, |meter, label| {
        let percent = meter.get("percent").and_then(Value::as_f64)?;
        let limited = meter.get("limited").and_then(Value::as_bool) == Some(true);
        Some(percent_window(
            label,
            "opencode",
            percent,
            limited || percent >= 100.0,
            reset_from_millis(meter.get("resetsAt")),
        ))
    })
}

fn budget_covers(budget: &Value, model: &str) -> bool {
    match budget.get("coverage").and_then(Value::as_str) {
        Some("all") => true,
        Some("models") => budget
            .get("models")
            .and_then(Value::as_array)
            .is_some_and(|models| {
                models.iter().any(|entry| {
                    entry.get("providerID").and_then(Value::as_str) == Some("opencode")
                        && entry.get("modelID").and_then(Value::as_str) == Some(model)
                })
            }),
        _ => false,
    }
}

pub(crate) fn opencode_budget_usage_from_limits(limits: &Value, model: &str) -> Option<LlmUsage> {
    let (budget, spent, limit) = limits
        .get("budgets")?
        .as_array()?
        .iter()
        .filter(|b| budget_covers(b, model))
        .filter_map(|b| {
            let limit = b.get("limit").and_then(Value::as_f64)?;
            let spent = b.get("spent").and_then(Value::as_f64)?;
            (limit > 0.0 && spent.is_finite()).then_some((b, spent, limit))
        })
        .max_by(|(_, a_s, a_l), (_, b_s, b_l)| (a_s / a_l).total_cmp(&(b_s / b_l)))?;
    super::observed_provider_quotas(vec![used_limit_window(
        "budget",
        "opencode",
        spent,
        limit,
        reset_from_millis(budget.get("resetsAt")),
    )])
}

#[cfg(test)]
mod tests {
    use super::{OpenCodeQuotaSource as Src, *};
    use crate::quota::assert_provider_window_labels as assert_labels;
    use serde_json::json;

    fn limits() -> Value {
        json!({
            "workspace": { "id": "wrk_1", "usageURL": "https://opencode.ai/wrk_1/activity/overview" },
            "go": {
                "rolling": { "percent": 8, "limited": false, "resetsAt": 1_790_000_000_000_i64 },
                "weekly": { "percent": 100, "limited": true, "resetsAt": 1_790_500_000_000_i64 },
                "monthly": { "percent": 3, "limited": false, "resetsAt": 1_791_000_000_000_i64 }
            },
            "budgets": [
                { "id": "all", "limit": 100, "spent": 20, "scope": "combined", "per": "set", "coverage": "all", "models": [], "vendors": [], "picked": false, "shared": true, "resetsAt": 1_790_000_000_000_i64 },
                { "id": "kimi", "limit": 10, "spent": 9, "scope": "each", "per": "model", "coverage": "models", "vendors": [], "picked": true, "shared": false, "models": [{ "providerID": "opencode", "modelID": "kimi-k2", "name": "Kimi K2" }], "resetsAt": 1_790_100_000_000_i64 }
            ]
        })
    }

    #[test]
    fn source_limits_budgets_auth_listening_and_command_contract() {
        for (model, exp) in [
            (Some("opencode-go/kimi-k2"), Src::Go),
            (
                Some("opencode/kimi-k2"),
                Src::Zen {
                    model: "kimi-k2".into(),
                },
            ),
            (Some("openai/gpt-6.1-terra"), Src::None),
            (Some("anthropic/claude-opus"), Src::None),
            (None, Src::Unknown),
            (Some(" "), Src::Unknown),
        ] {
            assert_eq!(opencode_quota_source(model), exp);
        }

        let go = opencode_go_usage_from_limits(&limits()).unwrap();
        assert!(go.quota_observed_at.is_some());
        let gq = assert_labels(go, &["5h", "1w", "1mo"]);
        assert_eq!(
            (gq[0].percent, gq[0].remaining, gq[1].remaining),
            (Some(8.0), None, Some(0.0))
        );
        assert_eq!(gq[0].reset_at.as_deref(), Some("2026-09-21T14:13:20Z"));
        assert!(opencode_go_usage_from_limits(&Value::Null).is_none());
        let mut no_go = limits();
        no_go.as_object_mut().unwrap().remove("go");
        assert!(opencode_go_usage_from_limits(&no_go).is_none());

        let kimi = opencode_budget_usage_from_limits(&limits(), "kimi-k2")
            .unwrap()
            .quota_usages
            .unwrap();
        let k0 = &kimi[0];
        assert_eq!(
            (k0.label.as_deref(), k0.used, k0.limit, k0.percent),
            (Some("budget"), Some(9.0), Some(10.0), Some(90.0))
        );
        let glm = opencode_budget_usage_from_limits(&limits(), "glm-5")
            .unwrap()
            .quota_usages
            .unwrap();
        assert_eq!(glm[0].percent, Some(20.0));
        let mut unb = limits();
        unb["budgets"] = json!([]);
        assert!(opencode_budget_usage_from_limits(&unb, "glm-5").is_none());

        for (line, exp) in [
            (
                "Server listening on http://127.0.0.1:46193",
                Some("http://127.0.0.1:46193"),
            ),
            (
                "opencode server listening on http://127.0.0.1:4096\n",
                Some("http://127.0.0.1:4096"),
            ),
            ("listening on http://0.0.0.0:80", None),
            ("Warning: unsecured", None),
        ] {
            assert_eq!(opencode_listening_url(line).as_deref(), exp);
        }

        let pw = one_time_password();
        assert!(pw.len() == 32 && pw != one_time_password());
        let cmd = opencode_serve_command(Path::new("opencode"), None, &pw);
        let args: Vec<_> = cmd
            .as_std()
            .get_args()
            .map(|a| a.to_string_lossy().into_owned())
            .collect();
        assert_eq!(args, ["serve", "--hostname", "127.0.0.1", "--port", "0"]);
        let has_env = |key: &str, expected: &str| {
            cmd.as_std()
                .get_envs()
                .any(|(k, v)| k == key && v == Some(expected.as_ref()))
        };
        assert!(has_env("OPENCODE_SERVER_PASSWORD", &pw));
        assert!(has_env("OPENCODE_FILEWATCHER_DISABLE", "1"));
        assert!(has_env("OPENCODE_DISABLE_FILEWATCHER", "1"));
        assert_eq!(OPENCODE_USAGE_TIMEOUT, Duration::from_secs(15));
        assert_eq!(
            serve_attempt_budget(Duration::from_secs(15), Duration::from_secs(15), 0),
            Duration::from_secs(5)
        );
        assert_eq!(
            serve_attempt_budget(Duration::from_millis(9_500), Duration::from_secs(15), 1),
            Duration::from_millis(9_500)
        );
        assert_eq!(
            serve_attempt_budget(Duration::from_secs(14), Duration::from_secs(15), 1),
            Duration::from_secs(10)
        );
        assert!(is_retryable_serve_status(
            reqwest::StatusCode::TOO_MANY_REQUESTS
        ));
        assert!(is_retryable_serve_status(
            reqwest::StatusCode::REQUEST_TIMEOUT
        ));
        assert!(is_retryable_serve_status(
            reqwest::StatusCode::SERVICE_UNAVAILABLE
        ));
        assert!(!is_retryable_serve_status(
            reqwest::StatusCode::UNAUTHORIZED
        ));
        assert!(!is_retryable_serve_status(reqwest::StatusCode::FORBIDDEN));
        assert!(!is_retryable_serve_status(reqwest::StatusCode::NOT_FOUND));

        let key = json!({ "opencode-go": { "type": "api", "key": "k" } });
        let tok = json!({ "opencode-go": { "type": "oauth", "access": "t", "expires": 2_000 } });
        assert_eq!(
            go_sign_in_from_auth(&key, 0),
            Some(GoSignIn::Key("k".into()))
        );
        assert_eq!(
            go_sign_in_from_auth(&tok, 1_000),
            Some(GoSignIn::Key("t".into()))
        );
        assert_eq!(go_sign_in_from_auth(&tok, 2_000), Some(GoSignIn::Expired));
        assert_eq!(
            go_sign_in_from_auth(&json!({ "openai": { "type": "oauth", "access": "t" } }), 0),
            None
        );

        let go_v = opencode_go_usage_from_value(&json!({ "usage": {
            "rolling": { "status": "ok", "percent": 8, "resetsAt": "2026-09-21T12:25:57.573Z" },
            "weekly": { "status": "exceeded", "percent": 40 }
        }}))
        .unwrap();
        let gvq = assert_labels(go_v, &["5h", "1w"]);
        assert_eq!((gvq[0].percent, gvq[1].remaining), (Some(8.0), Some(0.0)));
        assert!(opencode_go_usage_from_value(&json!({})).is_none());

        for (ver, exp) in [
            (Some((1, 19, 6)), true),
            (Some((2, 1, 9)), true),
            (Some((2, 2, 0)), false),
            (None, false),
        ] {
            assert_eq!(needs_sign_in_grant(ver), exp);
        }
    }

    struct FixedSignIn(Option<GoSignIn>);
    impl OpenCodeSignIn for FixedSignIn {
        fn go_sign_in(&self) -> Option<GoSignIn> {
            match &self.0 {
                Some(GoSignIn::Key(k)) => Some(GoSignIn::Key(k.clone())),
                Some(GoSignIn::Expired) => Some(GoSignIn::Expired),
                None => None,
            }
        }
    }

    const NO_PROVIDER: &str = "http://127.0.0.1:9/never";

    #[tokio::test]
    async fn serve_retry_applies_exponential_backoff_and_stops_on_terminal() {
        let mut calls = 0usize;
        let mut timestamps = Vec::new();
        let observed =
            retry_serve_with_backoff(Duration::from_secs(5), Duration::from_millis(20), 3, |_| {
                calls += 1;
                timestamps.push(Instant::now());
                let n = calls;
                async move {
                    if n < 3 {
                        ServeAttempt::Retryable
                    } else {
                        ServeAttempt::Observed(json!({ "ok": true }))
                    }
                }
            })
            .await;
        assert_eq!(observed, Some(json!({ "ok": true })));
        assert_eq!(calls, 3);
        let first_gap = timestamps[1].duration_since(timestamps[0]);
        let second_gap = timestamps[2].duration_since(timestamps[1]);
        assert!(first_gap >= Duration::from_millis(15));
        assert!(second_gap >= Duration::from_millis(30));

        let mut terminal_calls = 0usize;
        let terminal =
            retry_serve_with_backoff(Duration::from_secs(5), Duration::from_millis(20), 3, |_| {
                terminal_calls += 1;
                async { ServeAttempt::Terminal }
            })
            .await;
        assert!(terminal.is_none());
        assert_eq!(terminal_calls, 1);

        let mut exhausted_calls = 0usize;
        let exhausted = retry_serve_with_backoff(
            Duration::from_millis(600),
            Duration::from_millis(250),
            3,
            |_| {
                exhausted_calls += 1;
                async { ServeAttempt::Retryable }
            },
        )
        .await;
        assert!(exhausted.is_none());
        assert_eq!(exhausted_calls, 1);
    }

    #[tokio::test]
    async fn grant_gates_reject_other_provider_expired_or_changed_sign_in() {
        assert!(
            read_opencode_usage_for_model(true, Some("openai/gpt-6.1-terra"))
                .await
                .is_none()
        );
        let grant = SignInReadGrant::new("grant-key");
        let exp = read_go_usage_under_grant(
            true,
            &grant,
            &FixedSignIn(Some(GoSignIn::Expired)),
            NO_PROVIDER,
        )
        .await;
        assert!(matches!(exp, GrantedRead::SignInExpired));
        let fp = crate::quota::grant::sign_in_fingerprint("grant-key", "the-granted-go-key");
        let bound = SignInReadGrant {
            sign_in: Some(fp),
            ..grant
        };
        let other = FixedSignIn(Some(GoSignIn::Key("another-go-key".into())));
        assert!(matches!(
            read_go_usage_under_grant(false, &bound, &other, NO_PROVIDER).await,
            GrantedRead::SignInChanged
        ));
    }

    #[cfg(unix)]
    mod fake_cli {
        use super::*;
        use crate::quota::TestTempDir;

        fn fake_opencode(dir: &Path, ver: &str, port: u16) -> PathBuf {
            let marker = dir.join("served");
            let script = format!(
                "#!/bin/sh\nif [ \"$1\" = \"--version\" ]; then echo \"opencode v{ver}\"; exit 0; fi\n\
                 if [ \"$1\" = \"serve\" ] && [ -n \"$OPENCODE_SERVER_PASSWORD\" ]; then\n  echo served > \"{}\"\n  echo \"Server listening on http://127.0.0.1:{port}\"\n  sleep 30\nfi\nexit 2\n",
                marker.display()
            );
            let path = dir.join("opencode");
            crate::quota::write_test_executable(&path, &script);
            path
        }

        fn auth_dir(dir: &Path) -> PathBuf {
            dir.join(".local/share/opencode")
        }

        async fn read_granted_at(
            dir: &Path,
            prog: &Path,
            model: Option<&str>,
            grant: Option<&SignInReadGrant>,
            ep: &str,
        ) -> GrantedRead {
            let sign_in = LocalOpenCodeSignIn {
                dirs: vec![auth_dir(dir)],
            };
            read_opencode_usage_granted_with(
                true,
                model,
                grant,
                Some(prog),
                Some(dir),
                &sign_in,
                ep,
            )
            .await
        }

        #[tokio::test]
        async fn serve_route_and_legacy_granted_go_endpoint_containment() {
            let dir = TestTempDir::new("opencode-usage", "serve");
            let resp = json!({ "location": { "directory": "/" }, "data": limits() });
            let (ep, server) = crate::quota::serve_http_json(
                "",
                vec![(Some("authorization: basic ".into()), resp)],
            );
            let port: u16 = ep.rsplit(':').next().unwrap().parse().unwrap();
            let prog = fake_opencode(&dir, "2.4.1", port);
            let data = ask_opencode_serve(&prog, Some(&dir), Duration::from_secs(10))
                .await
                .unwrap();
            assert!(server.join().unwrap()[0].starts_with("get /api/experimental/usage/limits "));
            assert!(opencode_go_usage_from_limits(&data).is_some());

            let old = TestTempDir::new("opencode-usage", "old");
            let old_p = fake_opencode(&old, "1.19.6", 9);
            assert!(
                ask_opencode_serve(&old_p, Some(&old), Duration::from_secs(10))
                    .await
                    .is_none()
            );
            assert!(!old.join("served").exists());

            const KEY: &str = "sentinel-opencode-go-key";
            const OTHER: &str = "sentinel-openai-access-token";
            let gdir = TestTempDir::new("opencode-usage", "granted");
            let gprog = fake_opencode(&gdir, "1.19.6", 9);
            std::fs::create_dir_all(auth_dir(&gdir)).unwrap();
            let auth_json = json!({
                "opencode-go": { "type": "api", "key": KEY },
                "openai": { "type": "oauth", "access": OTHER, "refresh": "sentinel-refresh", "expires": i64::MAX, "accountId": "sentinel-account" }
            });
            std::fs::write(auth_dir(&gdir).join("auth.json"), auth_json.to_string()).unwrap();
            let go_body = json!({ "usage": {
                "rolling": { "status": "ok", "percent": 8, "resetsAt": "2026-09-21T12:25:57Z" },
                "weekly": { "status": "ok", "percent": 30, "resetsAt": "2026-09-28T00:00:00Z" },
                "monthly": { "status": "exceeded", "percent": 100, "resetsAt": "2026-10-14T20:57:54Z" }
            }});
            let (go_ep, go_srv) = crate::quota::serve_http_json(
                "/zen/go/v1/usage",
                vec![(Some(format!("authorization: bearer {KEY}\r\n")), go_body)],
            );
            let grant = SignInReadGrant::new("sentinel-grant-key");
            let read = read_granted_at(
                &gdir,
                &gprog,
                Some("opencode-go/kimi-k2"),
                Some(&grant),
                &go_ep,
            )
            .await;
            let go_reqs = go_srv.join().unwrap();
            assert!(go_reqs[0].starts_with("get /zen/go/v1/usage ") && !go_reqs[0].contains(OTHER));
            let GrantedRead::Read {
                usage: Some(usage),
                bound: Some(bound),
            } = read
            else {
                panic!("expected bound read: {read:?}");
            };
            let secrets = [
                KEY,
                OTHER,
                "sentinel-refresh",
                "sentinel-account",
                "sentinel-grant-key",
                bound.as_str(),
            ];
            crate::quota::assert_reading_holds_nothing_of_the_login(
                &usage,
                &auth_dir(&gdir),
                &secrets,
            );
            assert!(!bound.contains(KEY) && !gdir.join("served").exists());
            let q = assert_labels(usage, &["5h", "1w", "1mo"]);
            assert_eq!((q[0].percent, q[2].remaining), (Some(8.0), Some(0.0)));
        }

        #[test]
        fn official_and_ungranted_reads_never_open_credentials_fifo() {
            let dir = TestTempDir::new("opencode-usage", "no-creds");
            let prog = fake_opencode(&dir, "2.4.1", 9);
            let home = dir.to_path_buf();
            crate::quota::read_beside_fifos(&[auth_dir(&dir).join("auth.json")], async move {
                ask_opencode_serve(&prog, Some(&home), Duration::from_secs(5)).await
            });

            for (slug, ver, model, granted, expect_served) in [
                (
                    "closed",
                    "1.19.6",
                    Some("opencode-go/kimi-k2"),
                    false,
                    false,
                ),
                ("official", "2.4.1", None, true, true),
            ] {
                let d = TestTempDir::new("opencode-usage", slug);
                let p = fake_opencode(&d, ver, 9);
                let h = d.to_path_buf();
                let res = crate::quota::read_beside_fifos(
                    &[auth_dir(&d).join("auth.json")],
                    async move {
                        let g = granted.then(|| SignInReadGrant::new("grant-key"));
                        read_granted_at(&h, &p, model, g.as_ref(), NO_PROVIDER).await
                    },
                );
                assert_eq!(d.join("served").exists(), expect_served);
                if granted {
                    assert!(matches!(res, GrantedRead::Read { bound: None, .. }));
                } else {
                    assert!(matches!(res, GrantedRead::Closed));
                }
            }
        }
    }

    #[tokio::test]
    async fn live_e2e_opencode_usage_limits() {
        if std::env::var("XMATRIX_LIVE_QUOTA_E2E").ok().as_deref() != Some("1") {
            return;
        }
        let prog = std::env::var_os("XMATRIX_LIVE_OPENCODE")
            .map(PathBuf::from)
            .or_else(resolve_opencode_program)
            .expect("an opencode binary");
        let data = ask_opencode_serve(&prog, home_dir_path().as_deref(), OPENCODE_USAGE_TIMEOUT)
            .await
            .unwrap();
        let _ = opencode_go_usage_from_limits(&data);
    }
}
