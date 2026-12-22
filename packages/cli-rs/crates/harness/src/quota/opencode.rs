//! OpenCode quota, asked of OpenCode itself.
//!
//! `opencode serve` answers `GET /api/experimental/usage/limits` with the
//! OpenCode Go allowance (`go.rolling`, `go.weekly`, `go.monthly`: `percent`,
//! `limited`, `resetsAt` in Unix milliseconds) and the OpenCode Console
//! budgets (`budgets[]`: dollars `spent` of `limit`, `coverage`, `models`,
//! `resetsAt`) of the Console workspace OpenCode is signed in to, and
//! `data: null` when it is not signed in. OpenCode resolves its own sign-in:
//! nothing here opens its `auth.json` or calls an OpenCode endpoint.
//!
//! The runtime's `opencode acp` keeps its server private, so a read starts
//! `opencode serve` on a loopback port with a one-time password, asks it, and
//! kills it. Go windows answer for `opencode-go/*` models and Console budgets
//! for OpenCode Zen (`opencode/*`); a model OpenCode routes to any other
//! provider draws on no OpenCode quota and reads nothing.
//!
//! OpenCode releases before 2.2.0 have no such route. There the only answer
//! is the OpenCode Go usage endpoint, asked with the key OpenCode stored for
//! its `opencode-go` provider, so that key is read only under the owner's
//! per-machine [`SignInReadGrant`] (`super::grant`). Without one nothing is
//! opened and the quota is unknown; on 2.2.0 and later the grant is never
//! used and no credential is read.

use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde_json::Value;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};

use super::cli::{self, CliVersion};
use super::grant::{GrantMatch, GrantedRead, SignInReadGrant};
use super::windows::percent_window;
use crate::fields::{first_f64, first_string};
use crate::host::{home_dir_path, provider_client};
use crate::usage::{LlmQuotaUsage, LlmUsage};

/// First OpenCode release whose server has `/api/experimental/usage/limits`.
/// Before it, OpenCode's quota is read only under a grant.
pub const MIN_USAGE_LIMITS_CLI_VERSION: CliVersion = (2, 2, 0);
/// OpenCode Go's usage endpoint, asked with OpenCode's stored Go key on a
/// release before [`MIN_USAGE_LIMITS_CLI_VERSION`].
const OPENCODE_GO_USAGE_URL: &str = "https://opencode.ai/zen/go/v1/usage";
/// `opencode serve` listened within about a second (2.4.1); the daemon's probe
/// gives one target 5 s.
const OPENCODE_USAGE_TIMEOUT: Duration = Duration::from_millis(4_500);
const USAGE_LIMITS_PATH: &str = "/api/experimental/usage/limits";
/// The user `opencode serve` checks `OPENCODE_SERVER_PASSWORD` against.
const SERVER_USER: &str = "opencode";
/// The listening line comes first; bound what the reader waits through.
const MAX_SERVE_STDOUT_BYTES: u64 = 64 * 1024;
const FRESH_TTL: Duration = Duration::from_secs(180);
const ERROR_TTL: Duration = Duration::from_secs(60);

/// Which account an OpenCode model draws on, from its `provider/model` id.
#[derive(Debug, PartialEq, Eq)]
enum OpenCodeQuotaSource {
    /// OpenCode Go (`opencode-go/*`): the Go allowance.
    Go,
    /// OpenCode Zen (`opencode/*`): the Console budgets covering the model.
    Zen { model: String },
    /// The model is not known yet: the Go allowance, if any.
    Unknown,
    /// Another provider (an API key, a ChatGPT or Claude login): no OpenCode
    /// quota applies.
    None,
}

fn opencode_quota_source(model: Option<&str>) -> OpenCodeQuotaSource {
    let Some(model) = model.map(str::trim).filter(|model| !model.is_empty()) else {
        return OpenCodeQuotaSource::Unknown;
    };
    let Some((provider, id)) = model.split_once('/') else {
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

/// The account quota behind the model OpenCode is running, asked of
/// `opencode serve`. Never reads a credential: on a release before
/// [`MIN_USAGE_LIMITS_CLI_VERSION`] it has no answer
/// ([`read_opencode_usage_granted`] reads one under a grant).
pub async fn read_opencode_usage_for_model(force: bool, model: Option<&str>) -> Option<LlmUsage> {
    let source = opencode_quota_source(model);
    if source == OpenCodeQuotaSource::None || super::quota_probes_disabled() {
        return None;
    }
    let program = resolve_opencode_program()?;
    official_usage(&program, home_dir_path().as_deref(), force, source).await
}

/// The OpenCode Go allowance of the workspace OpenCode is signed in to.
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

/// Whether reading OpenCode's quota needs the owner's grant at `version`:
/// a known release before [`MIN_USAGE_LIMITS_CLI_VERSION`].
pub fn needs_sign_in_grant(version: Option<CliVersion>) -> bool {
    version.is_some_and(|version| version < MIN_USAGE_LIMITS_CLI_VERSION)
}

/// The account quota behind the model OpenCode is running, under the
/// owner's grant to read OpenCode's sign-in on this machine.
///
/// On OpenCode 2.2.0 and later this asks `opencode serve` and ignores the
/// grant. On an earlier release it reads OpenCode's stored Go key only with a
/// grant ([`GrantedRead::Closed`] without one), and uses it for one request
/// to the Go usage endpoint and nothing else.
pub async fn read_opencode_usage_granted(
    force: bool,
    model: Option<&str>,
    grant: Option<&SignInReadGrant>,
) -> GrantedRead {
    let program = resolve_opencode_program();
    let home = home_dir_path();
    read_opencode_usage_granted_with(
        force,
        model,
        grant,
        program.as_deref(),
        home.as_deref(),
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
            // An unreadable release is asked nothing and read nothing.
            None => nothing(),
        };
    }
    let Some(grant) = grant else {
        return GrantedRead::Closed;
    };
    // The Go endpoint answers for the Go allowance only: a Zen model's
    // Console budgets are not there, so no sign-in is read for one.
    if matches!(source, OpenCodeQuotaSource::Zen { .. }) {
        return nothing();
    }
    read_go_usage_under_grant(force, grant, sign_in, go_endpoint).await
}

/// The key OpenCode stored for its `opencode-go` provider, as it stands.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum GoSignIn {
    Key(String),
    /// A token whose `expires` has passed. It is never refreshed on
    /// OpenCode's behalf: that would rotate a credential OpenCode owns.
    Expired,
}

/// Where OpenCode keeps its Go sign-in. Every credential source this reader
/// can open sits behind this one call, so a read that never makes it opened
/// none of them.
pub(crate) trait OpenCodeSignIn: Sync {
    fn go_sign_in(&self) -> Option<GoSignIn>;
}

/// OpenCode's own Go sign-in on this machine: `OPENCODE_API_KEY`, then the
/// `opencode-go` entry of its `auth.json`.
struct LocalOpenCodeSignIn {
    dirs: Vec<PathBuf>,
}

impl OpenCodeSignIn for LocalOpenCodeSignIn {
    fn go_sign_in(&self) -> Option<GoSignIn> {
        if let Ok(key) = std::env::var("OPENCODE_API_KEY")
            && !key.trim().is_empty()
        {
            return Some(GoSignIn::Key(key.trim().to_string()));
        }
        self.dirs.iter().find_map(|dir| {
            let raw = std::fs::read_to_string(dir.join("auth.json")).ok()?;
            let value: Value = serde_json::from_str(&raw).ok()?;
            go_sign_in_from_auth(&value, now_unix_ms())
        })
    }
}

/// Candidate OpenCode data directories in precedence order: the XDG data
/// root on Linux and Windows, Application Support on macOS.
fn opencode_auth_dirs() -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if let Some(xdg) = std::env::var_os("XDG_DATA_HOME") {
        dirs.push(PathBuf::from(xdg).join("opencode"));
    }
    if let Some(home) = home_dir_path() {
        dirs.push(home.join(".local").join("share").join("opencode"));
        dirs.push(
            home.join("Library")
                .join("Application Support")
                .join("opencode"),
        );
        dirs.push(home.join("AppData").join("Roaming").join("opencode"));
    }
    if let Some(appdata) = std::env::var_os("APPDATA") {
        dirs.push(PathBuf::from(appdata).join("opencode"));
    }
    dirs
}

fn now_unix_ms() -> i64 {
    (time::OffsetDateTime::now_utc().unix_timestamp_nanos() / 1_000_000) as i64
}

/// The `opencode-go` entry of an `auth.json`: an API key, or an access token
/// unless its `expires` (Unix milliseconds) has passed.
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
        // Signed out: nothing to bind and nothing to ask.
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
    let bound = match super::grant::match_grant(grant, &token) {
        GrantMatch::Same { bound } => bound,
        GrantMatch::Changed => {
            // Another account's reading must not outlive the grant.
            cache.clear();
            return GrantedRead::SignInChanged;
        }
    };
    // A first read under a new grant asks afresh: the cache may hold a
    // reading of the sign-in a voided grant was bound to.
    if let Some(cached) = cache.hit_unless_forced(force || bound.is_some()) {
        return GrantedRead::Read {
            usage: cached,
            bound,
        };
    }
    let Some(value) = cache
        .fetch_json(
            "opencode",
            provider_client()
                .get(endpoint)
                .header(reqwest::header::AUTHORIZATION, format!("Bearer {token}"))
                .header(reqwest::header::ACCEPT, "application/json")
                .header(reqwest::header::USER_AGENT, "xmatrix/opencode"),
        )
        .await
    else {
        return GrantedRead::Read { usage: None, bound };
    };
    let usage = opencode_go_usage_from_value(&value);
    cache.store(usage.clone());
    GrantedRead::Read { usage, bound }
}

/// The Go endpoint's `usage.rolling` / `weekly` / `monthly` meters as 5h, 1w
/// and 1mo windows; a meter whose `status` is not `ok` is used up.
pub(crate) fn opencode_go_usage_from_value(value: &Value) -> Option<LlmUsage> {
    let payload = value
        .get("usage")
        .and_then(Value::as_object)
        .or_else(|| value.as_object())?;
    let quotas = [("rolling", "5h"), ("weekly", "1w"), ("monthly", "1mo")]
        .into_iter()
        .filter_map(|(field, label)| {
            let entry = payload.get(field).and_then(Value::as_object)?;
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
        .collect();
    super::observed_provider_quotas(quotas)
}

/// The last answer (`key`, `data`, `None` for a failed read) and when it was taken.
/// Holding the lock across a read makes concurrent readers share one server.
static OPENCODE_LIMITS: tokio::sync::Mutex<Option<(Instant, String, Option<Value>)>> =
    tokio::sync::Mutex::const_new(None);
static OPENCODE_GENERATION: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

fn opencode_limits_cache_key(home: Option<&Path>) -> String {
    let mut paths: Vec<PathBuf> = opencode_auth_dirs()
        .into_iter()
        .map(|dir| dir.join("auth.json"))
        .collect();
    if let Some(home) = home {
        paths.push(
            home.join(".local")
                .join("share")
                .join("opencode")
                .join("auth.json"),
        );
    }
    cli::credential_state_fingerprint(&paths)
}

/// Drop cached OpenCode quota readings so a newly signed-in (or signed-out)
/// account never inherits the previous one.
pub(crate) async fn invalidate_opencode_quota_cache() {
    OPENCODE_GENERATION.fetch_add(1, std::sync::atomic::Ordering::AcqRel);
    super::cache::account_meter_cache(super::cache::AccountMeter::OpenCode).clear();
    *OPENCODE_LIMITS.lock().await = None;
}

async fn read_opencode_usage_limits(
    program: &Path,
    home: Option<&Path>,
    force: bool,
) -> Option<Value> {
    if super::quota_probes_disabled() {
        return None;
    }
    let mut cached = OPENCODE_LIMITS.lock().await;
    for attempt in 0..2 {
        let key = opencode_limits_cache_key(home);
        if !force
            && attempt == 0
            && let Some((taken, cached_key, limits)) = cached.as_ref()
            && *cached_key == key
            && taken.elapsed()
                < if limits.is_some() {
                    FRESH_TTL
                } else {
                    ERROR_TTL
                }
        {
            return limits.clone();
        }
        let gen_before = OPENCODE_GENERATION.load(std::sync::atomic::Ordering::Acquire);
        let limits = ask_opencode_serve(program, home, OPENCODE_USAGE_TIMEOUT).await;
        let gen_same = OPENCODE_GENERATION.load(std::sync::atomic::Ordering::Acquire) == gen_before;
        let key_same = opencode_limits_cache_key(home) == key;
        if !gen_same || !key_same {
            if gen_same && !key_same && force && attempt == 0 {
                continue;
            }
            return None;
        }
        *cached = Some((Instant::now(), key, limits.clone()));
        return limits;
    }
    None
}

/// The `opencode` a spawn resolves: `PATH`, then the installer's
/// `~/.opencode/bin`.
fn resolve_opencode_program() -> Option<PathBuf> {
    let fallbacks: Vec<PathBuf> = home_dir_path()
        .map(|home| vec![home.join(".opencode").join("bin").join("opencode")])
        .unwrap_or_default();
    cli::resolve_program("opencode", &fallbacks)
}

/// A password for one short-lived loopback server, from the process's
/// OS-seeded hasher keys.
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
        .stderr(std::process::Stdio::null());
    command
}

/// The loopback URL `opencode serve` says it listens on
/// (`Server listening on http://127.0.0.1:46193`).
fn opencode_listening_url(line: &str) -> Option<String> {
    let start = line.find("http://127.0.0.1:")?;
    let url: String = line[start..]
        .chars()
        .take_while(|ch| !ch.is_whitespace())
        .collect();
    let port = url.strip_prefix("http://127.0.0.1:")?;
    (!port.is_empty() && port.chars().all(|ch| ch.is_ascii_digit())).then_some(url)
}

/// Start `opencode serve` on a loopback port, ask it for the usage limits,
/// and kill it, all within `timeout`. `Some(Value::Null)` is OpenCode saying
/// it is not signed in; `None` is a failed read. A release older than
/// [`MIN_USAGE_LIMITS_CLI_VERSION`] is never started.
async fn ask_opencode_serve(
    program: &Path,
    home: Option<&Path>,
    timeout: Duration,
) -> Option<Value> {
    if !cli::cli_at_least(program, home, MIN_USAGE_LIMITS_CLI_VERSION, "OpenCode").await {
        return None;
    }
    let password = one_time_password();
    let mut child = opencode_serve_command(program, home, &password)
        .spawn()
        .ok()?;
    let stdout = child.stdout.take()?;
    let exchange = async {
        let mut lines = BufReader::new(stdout.take(MAX_SERVE_STDOUT_BYTES)).lines();
        let url = loop {
            let line = lines.next_line().await.ok()??;
            if let Some(url) = opencode_listening_url(&line) {
                break url;
            }
        };
        let response = provider_client()
            .get(format!("{url}{USAGE_LIMITS_PATH}"))
            .basic_auth(SERVER_USER, Some(&password))
            .header(reqwest::header::ACCEPT, "application/json")
            .send()
            .await
            .ok()?;
        if !response.status().is_success() {
            return None;
        }
        let body: Value = response.json().await.ok()?;
        body.get("data").cloned()
    };
    let limits = tokio::time::timeout(timeout, exchange).await.ok().flatten();
    let _ = child.start_kill();
    let _ = child.wait().await;
    limits
}

/// Unix milliseconds as RFC 3339.
fn reset_from_millis(value: Option<&Value>) -> Option<String> {
    let millis = value?.as_f64().filter(|millis| millis.is_finite())?;
    time::OffsetDateTime::from_unix_timestamp_nanos((millis * 1_000_000.0) as i128)
        .ok()?
        .format(&time::format_description::well_known::Rfc3339)
        .ok()
}

/// The Go allowance as 5h (`rolling`), 1w and 1mo windows; a window OpenCode
/// marks `limited` is used up whatever its percent says.
pub(crate) fn opencode_go_usage_from_limits(limits: &Value) -> Option<LlmUsage> {
    let go = limits.get("go")?;
    let quotas = [("rolling", "5h"), ("weekly", "1w"), ("monthly", "1mo")]
        .into_iter()
        .filter_map(|(field, label)| {
            let meter = go.get(field)?;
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
        .collect();
    super::observed_provider_quotas(quotas)
}

/// Whether a Console budget constrains the Zen model `model`.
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

/// The tightest Console budget covering the Zen model `model`, as one
/// `budget` window of dollars spent against the limit.
pub(crate) fn opencode_budget_usage_from_limits(limits: &Value, model: &str) -> Option<LlmUsage> {
    let tightest = limits
        .get("budgets")?
        .as_array()?
        .iter()
        .filter(|budget| budget_covers(budget, model))
        .filter_map(|budget| {
            let limit = budget.get("limit").and_then(Value::as_f64)?;
            let spent = budget.get("spent").and_then(Value::as_f64)?;
            (limit > 0.0 && spent.is_finite()).then_some((budget, spent, limit))
        })
        .max_by(|(_, a_spent, a_limit), (_, b_spent, b_limit)| {
            (a_spent / a_limit).total_cmp(&(b_spent / b_limit))
        })?;
    let (budget, spent, limit) = tightest;
    super::observed_provider_quotas(vec![LlmQuotaUsage {
        label: Some("budget".to_string()),
        window: Some("opencode".to_string()),
        used: Some(spent),
        limit: Some(limit),
        remaining: Some((limit - spent).max(0.0)),
        percent: super::windows::normalized_quota_percent(None, Some(spent), Some(limit)),
        reset_at: reset_from_millis(budget.get("resetsAt")),
        scope: None,
    }])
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
            (Some("opencode/kimi-k2"), Src::Zen { model: "kimi-k2".into() }),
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
        assert_eq!((gq[0].percent, gq[0].remaining, gq[1].remaining), (Some(8.0), None, Some(0.0)));
        assert_eq!(gq[0].reset_at.as_deref(), Some("2026-09-21T14:13:20Z"));
        assert!(opencode_go_usage_from_limits(&Value::Null).is_none());
        let mut no_go = limits();
        no_go.as_object_mut().unwrap().remove("go");
        assert!(opencode_go_usage_from_limits(&no_go).is_none());

        let kimi = opencode_budget_usage_from_limits(&limits(), "kimi-k2").unwrap().quota_usages.unwrap();
        let k0 = &kimi[0];
        assert_eq!((k0.label.as_deref(), k0.used, k0.limit, k0.percent), (Some("budget"), Some(9.0), Some(10.0), Some(90.0)));
        let glm = opencode_budget_usage_from_limits(&limits(), "glm-5").unwrap().quota_usages.unwrap();
        assert_eq!(glm[0].percent, Some(20.0));
        let mut unb = limits();
        unb["budgets"] = json!([]);
        assert!(opencode_budget_usage_from_limits(&unb, "glm-5").is_none());

        for (line, exp) in [
            ("Server listening on http://127.0.0.1:46193", Some("http://127.0.0.1:46193")),
            ("opencode server listening on http://127.0.0.1:4096\n", Some("http://127.0.0.1:4096")),
            ("listening on http://0.0.0.0:80", None),
            ("Warning: unsecured", None),
        ] {
            assert_eq!(opencode_listening_url(line).as_deref(), exp);
        }

        let pw = one_time_password();
        assert!(pw.len() == 32 && pw != one_time_password());
        let cmd = opencode_serve_command(Path::new("opencode"), None, &pw);
        let args: Vec<_> = cmd.as_std().get_args().map(|a| a.to_string_lossy().into_owned()).collect();
        assert_eq!(args, ["serve", "--hostname", "127.0.0.1", "--port", "0"]);
        let has_pw = cmd.as_std().get_envs().any(|(k, v)| k == "OPENCODE_SERVER_PASSWORD" && v == Some(pw.as_ref()));
        assert!(has_pw);

        let key = json!({ "opencode-go": { "type": "api", "key": "k" } });
        let tok = json!({ "opencode-go": { "type": "oauth", "access": "t", "expires": 2_000 } });
        assert_eq!(go_sign_in_from_auth(&key, 0), Some(GoSignIn::Key("k".into())));
        assert_eq!(go_sign_in_from_auth(&tok, 1_000), Some(GoSignIn::Key("t".into())));
        assert_eq!(go_sign_in_from_auth(&tok, 2_000), Some(GoSignIn::Expired));
        assert_eq!(go_sign_in_from_auth(&json!({ "openai": { "type": "oauth", "access": "t" } }), 0), None);

        let go_v = opencode_go_usage_from_value(&json!({ "usage": {
            "rolling": { "status": "ok", "percent": 8, "resetsAt": "2026-09-21T12:25:57.573Z" },
            "weekly": { "status": "exceeded", "percent": 40 }
        }}))
        .unwrap();
        let gvq = assert_labels(go_v, &["5h", "1w"]);
        assert_eq!((gvq[0].percent, gvq[1].remaining), (Some(8.0), Some(0.0)));
        assert!(opencode_go_usage_from_value(&json!({})).is_none());

        for (ver, exp) in [(Some((1, 19, 6)), true), (Some((2, 1, 9)), true), (Some((2, 2, 0)), false), (None, false)] {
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
    async fn grant_gates_reject_other_provider_expired_or_changed_sign_in() {
        assert!(read_opencode_usage_for_model(true, Some("openai/gpt-6.1-terra")).await.is_none());
        let grant = SignInReadGrant::new("grant-key");
        let exp = read_go_usage_under_grant(true, &grant, &FixedSignIn(Some(GoSignIn::Expired)), NO_PROVIDER).await;
        assert!(matches!(exp, GrantedRead::SignInExpired));
        let fp = crate::quota::grant::sign_in_fingerprint("grant-key", "the-granted-go-key");
        let bound = SignInReadGrant { sign_in: Some(fp), ..grant };
        let other = FixedSignIn(Some(GoSignIn::Key("another-go-key".into())));
        assert!(matches!(read_go_usage_under_grant(false, &bound, &other, NO_PROVIDER).await, GrantedRead::SignInChanged));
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

        async fn read_granted_at(dir: &Path, prog: &Path, model: Option<&str>, grant: Option<&SignInReadGrant>, ep: &str) -> GrantedRead {
            let sign_in = LocalOpenCodeSignIn { dirs: vec![auth_dir(dir)] };
            read_opencode_usage_granted_with(true, model, grant, Some(prog), Some(dir), &sign_in, ep).await
        }

        #[tokio::test]
        async fn serve_route_and_legacy_granted_go_endpoint_containment() {
            let dir = TestTempDir::new("opencode-usage", "serve");
            let resp = json!({ "location": { "directory": "/" }, "data": limits() });
            let (ep, server) = crate::quota::serve_http_json("", vec![(Some("authorization: basic ".into()), resp)]);
            let port: u16 = ep.rsplit(':').next().unwrap().parse().unwrap();
            let prog = fake_opencode(&dir, "2.4.1", port);
            let data = ask_opencode_serve(&prog, Some(&dir), Duration::from_secs(10)).await.unwrap();
            assert!(server.join().unwrap()[0].starts_with("get /api/experimental/usage/limits "));
            assert!(opencode_go_usage_from_limits(&data).is_some());

            let old = TestTempDir::new("opencode-usage", "old");
            let old_p = fake_opencode(&old, "1.19.6", 9);
            assert!(ask_opencode_serve(&old_p, Some(&old), Duration::from_secs(10)).await.is_none());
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
            let read = read_granted_at(&gdir, &gprog, Some("opencode-go/kimi-k2"), Some(&grant), &go_ep).await;
            let go_reqs = go_srv.join().unwrap();
            assert!(go_reqs[0].starts_with("get /zen/go/v1/usage ") && !go_reqs[0].contains(OTHER));
            let GrantedRead::Read { usage: Some(usage), bound: Some(bound) } = read else {
                panic!("expected bound read: {read:?}");
            };
            let secrets = [KEY, OTHER, "sentinel-refresh", "sentinel-account", "sentinel-grant-key", bound.as_str()];
            crate::quota::assert_reading_holds_nothing_of_the_login(&usage, &auth_dir(&gdir), &secrets);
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
                ("closed", "1.19.6", Some("opencode-go/kimi-k2"), false, false),
                ("official", "2.4.1", None, true, true),
            ] {
                let d = TestTempDir::new("opencode-usage", slug);
                let p = fake_opencode(&d, ver, 9);
                let h = d.to_path_buf();
                let res = crate::quota::read_beside_fifos(&[auth_dir(&d).join("auth.json")], async move {
                    let g = granted.then(|| SignInReadGrant::new("grant-key"));
                    read_granted_at(&h, &p, model, g.as_ref(), NO_PROVIDER).await
                });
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
        let data = ask_opencode_serve(&prog, home_dir_path().as_deref(), OPENCODE_USAGE_TIMEOUT).await.unwrap();
        let _ = opencode_go_usage_from_limits(&data);
    }
}
