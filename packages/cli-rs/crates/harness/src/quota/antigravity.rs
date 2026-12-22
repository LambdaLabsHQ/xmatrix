//! Google Antigravity (`agy`) account quota, read through the official
//! `agy -p "/usage" --output-format json` command.
//!
//! Delegating to the unmodified `agy` CLI lets Antigravity handle its own
//! authentication (including system keyring sign-ins on macOS and Windows where
//! no plaintext OAuth token file exists) without reading local OAuth token
//! files or calling private Cloud Code endpoints directly.
//!
//! `agy -p "/usage" --output-format json` executes without creating a
//! conversation or spending model tokens (`num_turns: 0`, `total_tokens: 0`)
//! and returns grouped pool buckets (`Gemini Models`, `Claude and GPT models`)
//! with full floating-point `remaining_fraction` and `reset_time`. Every window
//! travels in `scoped_quota_usages`, paired with `quota_scopes` on
//! Antigravity's ACP model catalog so one pool's exhaustion never stops models
//! in another pool.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

use colored::Colorize;
use serde_json::{Map, Value};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};

use super::cache::KeyedProviderUsageCache;
use super::cli::{self, CliVersion};
use super::windows::percent_window;
use crate::fields::first_string;
use crate::host::home_dir_path;
use crate::usage::{LlmQuotaUsage, LlmUsage};

/// Environment variables that make an `agy` spawn bill something other than
/// the default CLI sign-in.
pub const ANTIGRAVITY_LOGIN_OVERRIDE_KEYS: &[&str] = &[
    "JETSKI_OAUTH_TOKEN",
    "ANTIGRAVITY_APP_DATA_DIR",
    "GEMINI_API_KEY",
    "GOOGLE_API_KEY",
    "AGY_ADC_AUTH",
];

/// Opt-out environment variable that disables Antigravity quota probing
/// completely (both daemon pre-launch probes and live ACP session probes).
pub const ANTIGRAVITY_QUOTA_DISABLE_ENV: &str = "XMATRIX_DISABLE_ANTIGRAVITY_QUOTA_PROBE";

/// First `agy` release that answers read-only `-p "/usage" --output-format json`
/// non-interactively without starting an LLM turn or spending tokens.
const MIN_PRINT_USAGE_CLI_VERSION: CliVersion = (1, 1, 11);
const AGY_USAGE_TIMEOUT: Duration = Duration::from_secs(15);
const MAX_USAGE_STDOUT_BYTES: usize = 256 * 1024;
const MAX_USAGE_STDERR_BYTES: usize = 32 * 1024;

const SCOPE_GEMINI: &str = "Gemini";
const SCOPE_CLAUDE_GPT: &str = "Claude & GPT";
const MAX_SCOPE_BYTES: usize = 64;

struct AntigravityQuotaStore {
    cache: KeyedProviderUsageCache,
    /// Monotonic generation bumped whenever cached Antigravity readings are
    /// invalidated (for example after completing remote sign-in), so an
    /// in-flight `agy -p "/usage"` reading from the previous account is
    /// discarded.
    generation: AtomicU64,
}

impl AntigravityQuotaStore {
    const fn new(fresh_ttl: Duration, error_ttl: Duration) -> Self {
        Self {
            cache: KeyedProviderUsageCache::new(fresh_ttl, error_ttl),
            generation: AtomicU64::new(0),
        }
    }

    fn invalidate(&self) {
        self.generation.fetch_add(1, Ordering::AcqRel);
        self.cache.clear();
    }
}

/// Conservative cache TTL (3m success, 1m failure) so background probes avoid
/// frequent `agy` subprocess invocations.
static ANTIGRAVITY_QUOTA: AntigravityQuotaStore =
    AntigravityQuotaStore::new(Duration::from_secs(180), Duration::from_secs(60));

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum AgyEnvMode {
    /// Inherit the current process environment (used by live ACP Runs).
    Process,
    /// Strip [`ANTIGRAVITY_LOGIN_OVERRIDE_KEYS`] so the command resolves only
    /// the machine's default `agy` sign-in.
    DefaultLogin,
}

/// Whether `value` turns on a boolean disable flag (`1`, `true`, `yes`, `on`).
pub fn is_quota_probe_disabled_value(value: Option<&str>) -> bool {
    super::is_flag_enabled_value(value)
}

/// Whether Antigravity quota probing is disabled in the given environment view.
pub fn is_quota_probe_disabled_in(env: impl Fn(&str) -> Option<String>) -> bool {
    super::quota_probes_disabled_in(&env)
        || is_quota_probe_disabled_value(env(ANTIGRAVITY_QUOTA_DISABLE_ENV).as_deref())
}

/// Whether Antigravity quota probing is disabled in the current process
/// environment (`XMATRIX_DISABLE_ANTIGRAVITY_QUOTA_PROBE`).
pub fn antigravity_quota_probe_disabled() -> bool {
    is_quota_probe_disabled_in(|key| std::env::var(key).ok())
}

/// Drop cached Antigravity quota readings and fence any in-flight read so a
/// newly signed-in account never inherits the previous account's snapshot.
pub fn invalidate_antigravity_quota_cache() {
    ANTIGRAVITY_QUOTA.invalidate();
}

fn debug_report(detail: &str) {
    if std::env::var("XMATRIX_ANTIGRAVITY_QUOTA_DEBUG").is_ok() {
        eprintln!("{} antigravity quota {detail}", "⚠".yellow().bold());
    }
}

fn antigravity_credential_paths(
    mode: AgyEnvMode,
    env: &(dyn Fn(&str) -> Option<String> + Sync),
    home: Option<&Path>,
) -> Vec<PathBuf> {
    let mut paths = Vec::new();
    if mode == AgyEnvMode::Process
        && let Some(app_data) = env("ANTIGRAVITY_APP_DATA_DIR")
            .map(|raw| raw.trim().to_string())
            .filter(|value| !value.is_empty())
    {
        paths.push(PathBuf::from(app_data).join("antigravity-oauth-token"));
    } else if let Some(home) = home {
        paths.push(
            home.join(".gemini")
                .join("antigravity-cli")
                .join("antigravity-oauth-token"),
        );
    }
    paths
}

fn cache_key_for_mode(
    mode: AgyEnvMode,
    env: &(dyn Fn(&str) -> Option<String> + Sync),
    home: Option<&Path>,
) -> String {
    let base = match mode {
        AgyEnvMode::DefaultLogin => cli::login_cache_key("default", home, &[], &[], env),
        AgyEnvMode::Process => cli::login_cache_key(
            "process",
            home,
            ANTIGRAVITY_LOGIN_OVERRIDE_KEYS,
            &["ANTIGRAVITY_APP_DATA_DIR"],
            env,
        ),
    };
    let cred_fp = cli::credential_state_fingerprint(&antigravity_credential_paths(mode, env, home));
    format!("{base}\u{0}{cred_fp}")
}

fn process_env_lookup(key: &str) -> Option<String> {
    std::env::var(key).ok()
}

/// Read Antigravity quota for the login resolved by the current process
/// environment by invoking `agy -p "/usage" --output-format json`.
pub async fn read_antigravity_quota_usage(force: bool) -> Option<LlmUsage> {
    if antigravity_quota_probe_disabled() {
        return None;
    }
    let program = resolve_agy_program()?;
    read_antigravity_quota_with_program(
        &ANTIGRAVITY_QUOTA,
        &program,
        AgyEnvMode::Process,
        force,
        AGY_USAGE_TIMEOUT,
        &process_env_lookup,
        home_dir_path().as_deref(),
    )
    .await
}

/// Read Antigravity quota for the default CLI sign-in, ignoring process
/// login-override variables. Callers must first prove a registered spawn sees
/// no override.
pub(crate) async fn read_antigravity_quota_usage_for_default_account(
    force: bool,
) -> Option<LlmUsage> {
    if antigravity_quota_probe_disabled() {
        return None;
    }
    let program = resolve_agy_program()?;
    read_antigravity_quota_with_program(
        &ANTIGRAVITY_QUOTA,
        &program,
        AgyEnvMode::DefaultLogin,
        force,
        AGY_USAGE_TIMEOUT,
        &process_env_lookup,
        home_dir_path().as_deref(),
    )
    .await
}

async fn read_antigravity_quota_with_program(
    store: &AntigravityQuotaStore,
    program: &Path,
    mode: AgyEnvMode,
    force: bool,
    timeout: Duration,
    env: &(dyn Fn(&str) -> Option<String> + Sync),
    home: Option<&Path>,
) -> Option<LlmUsage> {
    for attempt in 0..2 {
        let key = cache_key_for_mode(mode, env, home);
        if let Some(cached) = store.cache.hit_unless_forced(&key, force || attempt > 0) {
            return cached;
        }
        let switched = std::sync::atomic::AtomicBool::new(false);
        let result = store
            .cache
            .single_flight(&key, || async {
                let gen_before = store.generation.load(Ordering::Acquire);
                if !agy_supports_print_usage(program, home).await {
                    if store.generation.load(Ordering::Acquire) == gen_before
                        && cache_key_for_mode(mode, env, home) == key
                    {
                        store.cache.store(&key, None);
                    }
                    return None;
                }
                let Some(payload) = run_agy_usage_command(program, mode, home, timeout).await
                else {
                    let gen_same = store.generation.load(Ordering::Acquire) == gen_before;
                    let key_same = cache_key_for_mode(mode, env, home) == key;
                    if gen_same && key_same {
                        store.cache.store(&key, None);
                    } else if gen_same && !key_same {
                        switched.store(true, Ordering::Release);
                    }
                    return None;
                };
                // Discard the reading if the cache was invalidated or the local
                // credential / override environment changed while `agy` was running.
                let gen_same = store.generation.load(Ordering::Acquire) == gen_before;
                let key_same = cache_key_for_mode(mode, env, home) == key;
                if !gen_same || !key_same {
                    if gen_same && !key_same {
                        switched.store(true, Ordering::Release);
                    }
                    return None;
                }
                let mut usage = antigravity_cli_usage_from_value(&payload);
                if let Some(usage) = usage.as_mut() {
                    usage.quota_observed_at = super::observed_now();
                }
                store.cache.store(&key, usage.clone());
                usage
            })
            .await;
        if switched.load(Ordering::Acquire) && force && attempt == 0 {
            continue;
        }
        return result;
    }
    None
}

fn configure_agy_command(program: &Path, home: Option<&Path>) -> tokio::process::Command {
    let mut command = cli::probe_command(program, home);
    command.env("AGY_CLI_DISABLE_AUTO_UPDATE", "true");
    command
}

fn resolve_agy_program() -> Option<PathBuf> {
    let mut fallbacks = Vec::new();
    #[cfg(not(windows))]
    if let Some(home) = home_dir_path() {
        fallbacks.push(home.join(".local").join("bin").join("agy"));
    }
    #[cfg(windows)]
    if let Some(local_app_data) = std::env::var_os("LOCALAPPDATA") {
        fallbacks.push(
            PathBuf::from(local_app_data)
                .join("agy")
                .join("bin")
                .join("agy.exe"),
        );
    }
    cli::resolve_program("agy", &fallbacks)
}

async fn agy_supports_print_usage(program: &Path, home: Option<&Path>) -> bool {
    match cli::cli_version_with_env(program, home, &[("AGY_CLI_DISABLE_AUTO_UPDATE", "true")]).await
    {
        Some(version) if version >= MIN_PRINT_USAGE_CLI_VERSION => true,
        Some((major, minor, patch)) => {
            debug_report(&format!(
                "skipping agy {major}.{minor}.{patch}: requires >= {}.{}.{} for non-interactive /usage",
                MIN_PRINT_USAGE_CLI_VERSION.0,
                MIN_PRINT_USAGE_CLI_VERSION.1,
                MIN_PRINT_USAGE_CLI_VERSION.2
            ));
            false
        }
        None => {
            debug_report("could not determine agy CLI version");
            false
        }
    }
}

/// Detect when an unauthenticated `agy -p "/usage"` enters its interactive
/// 60-second OAuth sign-in prompt so the probe can kill it immediately instead
/// of waiting out the probe timeout.
fn stderr_requests_interactive_auth(line: &str) -> bool {
    let lower = line.to_ascii_lowercase();
    lower.contains("authentication required")
        || lower.contains("please visit the url to log in")
        || lower.contains("waiting for authentication")
        || lower.contains("paste the authorization code")
}

fn build_agy_usage_command(
    program: &Path,
    mode: AgyEnvMode,
    home: Option<&Path>,
) -> tokio::process::Command {
    let mut command = configure_agy_command(program, home);
    command.args(["-p", "/usage", "--output-format", "json"]);
    if mode == AgyEnvMode::DefaultLogin {
        for key in ANTIGRAVITY_LOGIN_OVERRIDE_KEYS {
            command.env_remove(key);
        }
    }
    command
}

async fn run_agy_usage_command(
    program: &Path,
    mode: AgyEnvMode,
    home: Option<&Path>,
    timeout: Duration,
) -> Option<Value> {
    let mut command = build_agy_usage_command(program, mode, home);
    let mut child = match command.spawn() {
        Ok(child) => child,
        Err(err) => {
            debug_report(&format!("failed to spawn agy: {err}"));
            return None;
        }
    };
    let stdout = child.stdout.take()?;
    let stderr = child.stderr.take()?;

    let (auth_tx, auth_rx) = tokio::sync::oneshot::channel::<()>();
    let auth_prompted = async move {
        if auth_rx.await.is_err() {
            std::future::pending::<()>().await;
        }
    };

    let stdout_fut = async move {
        let mut bytes = Vec::new();
        let mut limited = stdout.take((MAX_USAGE_STDOUT_BYTES + 1) as u64);
        limited.read_to_end(&mut bytes).await.ok()?;
        (bytes.len() <= MAX_USAGE_STDOUT_BYTES).then_some(bytes)
    };

    let stderr_fut = async move {
        let mut reader = BufReader::new(stderr.take(MAX_USAGE_STDERR_BYTES as u64));
        let mut line = String::new();
        let mut tx = Some(auth_tx);
        loop {
            line.clear();
            match reader.read_line(&mut line).await {
                Ok(0) | Err(_) => break,
                Ok(_) => {
                    if stderr_requests_interactive_auth(&line) {
                        if let Some(tx) = tx.take() {
                            let _ = tx.send(());
                        }
                        break;
                    }
                }
            }
        }
    };

    enum RunOutcome {
        Completed {
            stdout: Option<Vec<u8>>,
            status: std::io::Result<std::process::ExitStatus>,
        },
        AuthPrompted,
    }

    let run = async {
        tokio::select! {
            biased;
            () = auth_prompted => RunOutcome::AuthPrompted,
            (stdout, (), status) = async {
                tokio::join!(stdout_fut, stderr_fut, child.wait())
            } => RunOutcome::Completed { stdout, status },
        }
    };

    let outcome = match tokio::time::timeout(timeout, run).await {
        Ok(outcome) => outcome,
        Err(_) => {
            let _ = child.start_kill();
            let _ = child.wait().await;
            debug_report("agy -p \"/usage\" timed out");
            return None;
        }
    };

    match outcome {
        RunOutcome::AuthPrompted => {
            let _ = child.start_kill();
            let _ = child.wait().await;
            debug_report("agy is signed out (aborted interactive auth prompt)");
            None
        }
        RunOutcome::Completed { stdout, status } => {
            let Ok(status) = status else {
                debug_report("agy wait failed");
                return None;
            };
            if !status.success() {
                debug_report(&format!("agy -p \"/usage\" exited with {status}"));
                return None;
            }
            let Some(stdout) = stdout else {
                debug_report("agy -p \"/usage\" stdout exceeded bound");
                return None;
            };
            let trimmed = String::from_utf8(stdout).ok()?;
            match serde_json::from_str::<Value>(trimmed.trim()) {
                Ok(value) => Some(value),
                Err(err) => {
                    debug_report(&format!("agy -p \"/usage\" JSON parse failed: {err}"));
                    None
                }
            }
        }
    }
}

/// The quota pool an Antigravity model spends (`Gemini` or `Claude & GPT`), or
/// `None` for unrecognised model ids.
pub fn antigravity_quota_scope_for_model(model: &str) -> Option<&'static str> {
    let id = model.trim().to_ascii_lowercase();
    if id.starts_with("gemini") {
        Some(SCOPE_GEMINI)
    } else if id.starts_with("claude") || id.starts_with("gpt") {
        Some(SCOPE_CLAUDE_GPT)
    } else {
        None
    }
}

/// Parse `agy -p "/usage" --output-format json` stdout JSON into scoped pool
/// windows (`Gemini` and `Claude & GPT`, 5h and 1w, preserving floating-point
/// precision).
pub fn antigravity_cli_usage_from_value(value: &Value) -> Option<LlmUsage> {
    let root = value.as_object()?;
    let status = root.get("status").and_then(Value::as_str)?;
    if !status.eq_ignore_ascii_case("SUCCESS") {
        return None;
    }
    if root
        .get("num_turns")
        .and_then(Value::as_u64)
        .is_some_and(|turns| turns > 0)
    {
        return None;
    }
    let command = root.get("command")?.as_object()?;
    let command_name = command.get("name").and_then(Value::as_str)?;
    if !command_name.eq_ignore_ascii_case("usage") && !command_name.eq_ignore_ascii_case("quota") {
        return None;
    }
    let data = command.get("data")?;
    let mut scoped = Vec::new();
    collect_summary_windows(data, &mut scoped);
    dedupe_and_sort_windows(&mut scoped);
    if scoped.is_empty() {
        return None;
    }
    Some(LlmUsage {
        quota_source: Some("provider_api".to_string()),
        quota_observed_at: super::observed_now(),
        quota_usages: None,
        scoped_quota_usages: Some(scoped),
        ..LlmUsage::default()
    })
}

fn collect_summary_windows(summary: &Value, out: &mut Vec<LlmQuotaUsage>) {
    let Some(root) = summary.as_object() else {
        return;
    };
    if let Some(groups) = root.get("groups").and_then(Value::as_array) {
        for group in groups {
            let Some(group) = group.as_object() else {
                continue;
            };
            let Some(buckets) = group.get("buckets").and_then(Value::as_array) else {
                continue;
            };
            let Some(scope) = summary_group_scope(group, buckets) else {
                continue;
            };
            for bucket in buckets {
                if let Some(window) = summary_bucket_window(bucket, &scope) {
                    out.push(window);
                }
            }
        }
    }
    if let Some(buckets) = root.get("buckets").and_then(Value::as_array) {
        for bucket in buckets {
            let Some(scope) = bucket
                .as_object()
                .and_then(|map| first_string(map, &["id", "bucketId", "bucket_id"]))
                .and_then(|id| scope_from_bucket_id(&id))
            else {
                continue;
            };
            if let Some(window) = summary_bucket_window(bucket, scope) {
                out.push(window);
            }
        }
    }
}

fn summary_group_scope(group: &Map<String, Value>, buckets: &[Value]) -> Option<String> {
    if let Some(display_name) = first_string(group, &["name", "displayName", "display_name"]) {
        let lower = display_name.to_ascii_lowercase();
        if lower.contains("claude") && lower.contains("gpt") {
            return Some(SCOPE_CLAUDE_GPT.to_string());
        }
        let cleaned = strip_trailing_models_word(&display_name);
        if !cleaned.is_empty() && cleaned.len() <= MAX_SCOPE_BYTES {
            return Some(cleaned.to_string());
        }
    }
    buckets.iter().find_map(|bucket| {
        bucket
            .as_object()
            .and_then(|map| first_string(map, &["id", "bucketId", "bucket_id"]))
            .and_then(|id| scope_from_bucket_id(&id))
            .map(str::to_string)
    })
}

fn strip_trailing_models_word(name: &str) -> &str {
    let trimmed = name.trim();
    if trimmed.len() > " models".len()
        && trimmed[trimmed.len() - " models".len()..].eq_ignore_ascii_case(" models")
    {
        trimmed[..trimmed.len() - " models".len()].trim()
    } else {
        trimmed
    }
}

fn scope_from_bucket_id(bucket_id: &str) -> Option<&'static str> {
    let lower = bucket_id.trim().to_ascii_lowercase();
    if lower.starts_with("3p-") || lower.starts_with("3p_") {
        Some(SCOPE_CLAUDE_GPT)
    } else if lower.starts_with("gemini") {
        Some(SCOPE_GEMINI)
    } else {
        None
    }
}

fn summary_bucket_reset_at(map: &Map<String, Value>) -> Option<String> {
    let raw = first_string(map, &["reset_time", "resetTime"])?;
    // Proto3 encodes an unset google.protobuf.Timestamp as Unix epoch zero
    // ("1970-01-01T00:00:00Z") on untouched pools (`remaining_fraction: 1`).
    // Keep the bucket without a reset time instead of emitting a 1970 reset
    // that downstream expiry checks would drop as already elapsed.
    if let Ok(numeric) = raw.parse::<i64>() {
        return (numeric > 0).then_some(raw);
    }
    if let Ok(parsed) =
        time::OffsetDateTime::parse(&raw, &time::format_description::well_known::Rfc3339)
    {
        return (parsed.unix_timestamp_nanos() > 0).then_some(raw);
    }
    Some(raw)
}

fn summary_bucket_window(bucket: &Value, scope: &str) -> Option<LlmQuotaUsage> {
    let map = bucket.as_object()?;
    if map.get("disabled").and_then(Value::as_bool) == Some(true) {
        return None;
    }
    let label = summary_bucket_label(map)?;
    let reset_at = summary_bucket_reset_at(map);
    let used_percent = used_percent_from_remaining_fraction(map, reset_at.is_some())?;
    let mut window = percent_window(
        label,
        "antigravity",
        used_percent,
        used_percent >= 100.0,
        reset_at,
    );
    window.scope = Some(scope.to_string());
    Some(window)
}

fn summary_bucket_label(map: &Map<String, Value>) -> Option<&'static str> {
    let candidate = first_string(map, &["window"]).or_else(|| {
        first_string(map, &["id", "bucketId", "bucket_id"])
            .and_then(|id| id.rsplit(['-', '_']).next().map(str::to_string))
    })?;
    match candidate
        .trim()
        .to_ascii_lowercase()
        .replace(['_', '-', ' '], "")
        .as_str()
    {
        "5h" | "5hour" | "5hours" | "fivehour" | "fivehours" => Some("5h"),
        "1w" | "7d" | "week" | "weekly" | "sevenday" => Some("1w"),
        "2h" | "2hour" | "2hours" | "twohour" | "twohours" => Some("2h"),
        "1mo" | "month" | "monthly" | "1month" => Some("1mo"),
        "1d" | "day" | "daily" | "1day" => Some("1d"),
        _ => None,
    }
}

/// Convert `remaining_fraction` (`0..=1` remaining) to xMatrix used percent
/// (`0..=100` used) without rounding. Proto3 JSON omits float fields at `0.0`,
/// so an omitted `remaining_fraction` alongside a `reset_time` means 0%
/// remaining (100% used).
fn used_percent_from_remaining_fraction(
    map: &Map<String, Value>,
    has_reset_time: bool,
) -> Option<f64> {
    let raw = map
        .get("remaining_fraction")
        .or_else(|| map.get("remainingFraction"));
    match raw.and_then(Value::as_f64) {
        Some(fraction) if fraction.is_finite() && (0.0..=1.0).contains(&fraction) => {
            Some(((1.0 - fraction) * 100.0).clamp(0.0, 100.0))
        }
        Some(_) => None,
        None if has_reset_time => Some(100.0),
        None => None,
    }
}

fn dedupe_and_sort_windows(windows: &mut Vec<LlmQuotaUsage>) {
    let mut seen = std::collections::HashSet::new();
    windows.retain(|window| {
        let key = format!(
            "{}\u{0}{}",
            window.scope.as_deref().unwrap_or("").to_ascii_lowercase(),
            window.label.as_deref().unwrap_or("").to_ascii_lowercase()
        );
        seen.insert(key)
    });
    windows.sort_by(|left, right| {
        let rank_label = |label: Option<&str>| match label.unwrap_or("") {
            "5h" => 0,
            "1w" => 1,
            "2h" => 2,
            "1mo" => 3,
            _ => 4,
        };
        let rank_scope = |scope: Option<&str>| match scope.unwrap_or("") {
            SCOPE_GEMINI => 0,
            SCOPE_CLAUDE_GPT => 1,
            _ => 2,
        };
        rank_label(left.label.as_deref())
            .cmp(&rank_label(right.label.as_deref()))
            .then_with(|| {
                rank_scope(left.scope.as_deref()).cmp(&rank_scope(right.scope.as_deref()))
            })
            .then_with(|| left.scope.cmp(&right.scope))
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::quota::check_quotas;
    use serde_json::json;

    fn usage_payload(groups: Value) -> Value {
        json!({ "status": "SUCCESS", "num_turns": 0, "command": { "name": "usage", "data": { "groups": groups } } })
    }

    fn sample_payload() -> Value {
        usage_payload(json!([
            { "name": "Gemini Models", "buckets": [
                { "id": "gemini-weekly", "window": "weekly", "remaining_fraction": 0.8899799585342407, "reset_time": "2026-11-28T09:31:21Z" },
                { "id": "gemini-5h", "window": "5h", "remaining_fraction": 0.9539, "reset_time": "2026-11-22T22:28:39Z" }
            ]},
            { "name": "Claude and GPT models", "buckets": [
                { "id": "3p-weekly", "window": "weekly", "remaining_fraction": 1, "reset_time": "2026-11-29T17:30:43Z" },
                { "id": "3p-5h", "window": "5h", "remaining_fraction": 0.75, "reset_time": "2026-11-22T22:30:43Z" }
            ]}
        ]))
    }

    fn scoped_of(v: &Value) -> Vec<crate::usage::LlmQuotaUsage> {
        antigravity_cli_usage_from_value(v)
            .unwrap()
            .scoped_quota_usages
            .unwrap()
    }

    #[test]
    fn parses_usage_payloads_including_exhausted_epoch_zero_and_rejections() {
        let usage = antigravity_cli_usage_from_value(&sample_payload()).unwrap();
        assert_eq!(usage.quota_source.as_deref(), Some("provider_api"));
        assert!(usage.quota_observed_at.is_some() && usage.quota_usages.is_none());
        let sc = usage.scoped_quota_usages.unwrap();
        check_quotas(
            &sc,
            &[
                (
                    Some("Gemini"),
                    Some("5h"),
                    4.61,
                    Some("2026-11-22T22:28:39Z"),
                ),
                (Some("Claude & GPT"), Some("5h"), 25.0, None),
                (
                    Some("Gemini"),
                    Some("1w"),
                    11.00200414657593,
                    Some("2026-11-28T09:31:21Z"),
                ),
                (Some("Claude & GPT"), Some("1w"), 0.0, None),
            ],
        );

        let s = scoped_of(&usage_payload(
            json!([{ "name": "Claude and GPT models", "buckets": [
                { "id": "3p-5h", "window": "5h", "reset_time": "2026-11-22T16:00:00Z" },
                { "id": "3p-weekly", "window": "weekly", "disabled": true, "reset_time": "2026-11-29T11:00:00Z" }
            ]}]),
        ));
        check_quotas(&s, &[(Some("Claude & GPT"), Some("5h"), 100.0, None)]);
        assert_eq!(s[0].remaining, Some(0.0));

        let u = scoped_of(&usage_payload(json!([
            { "name": "Gemini Models", "buckets": [{ "id": "gemini-weekly", "window": "weekly", "reset_time": "2026-12-10T14:21:19Z" }] },
            { "name": "Claude and GPT models", "buckets": [
                { "id": "3p-weekly", "window": "weekly", "remaining_fraction": 1, "reset_time": "1970-01-01T00:00:00Z" },
                { "id": "3p-5h", "window": "5h", "remaining_fraction": 1, "reset_time": "1970-01-01T00:00:00Z" },
                { "id": "3p-daily", "window": "daily", "reset_time": "1970-01-01T00:00:00Z" }
            ]}
        ])));
        check_quotas(
            &u,
            &[
                (Some("Claude & GPT"), Some("5h"), 0.0, None),
                (
                    Some("Gemini"),
                    Some("1w"),
                    100.0,
                    Some("2026-12-10T14:21:19Z"),
                ),
                (Some("Claude & GPT"), Some("1w"), 0.0, None),
            ],
        );
        assert!(u[0].reset_at.is_none() && u[2].reset_at.is_none());

        let mut llm_turn = sample_payload();
        llm_turn["num_turns"] = json!(1);
        let mut other_cmd = sample_payload();
        other_cmd["command"]["name"] = json!("help");
        for bad in [
            json!({ "status": "ERROR", "num_turns": 0 }),
            llm_turn,
            other_cmd,
            usage_payload(json!([])),
        ] {
            assert!(antigravity_cli_usage_from_value(&bad).is_none());
        }
    }

    #[test]
    fn scope_semver_cache_keys_auth_stderr_and_command_env() {
        for (m, exp) in [
            ("gemini-4-neon-high", Some("Gemini")),
            ("gemini-pro-orchestrator", Some("Gemini")),
            ("claude-opus-5-5-high", Some("Claude & GPT")),
            ("gpt-oss-120b-medium", Some("Claude & GPT")),
            ("tab_flash_lite", None),
        ] {
            assert_eq!(antigravity_quota_scope_for_model(m), exp);
        }

        use super::super::cli::parse_cli_semver;
        assert_eq!(parse_cli_semver("1.5.14\n"), Some((1, 5, 14)));
        assert_eq!(parse_cli_semver("agy 1.1.11"), Some((1, 1, 11)));
        assert!(parse_cli_semver("1.1.10").unwrap() < MIN_PRINT_USAGE_CLI_VERSION);
        assert!(parse_cli_semver("1.1.11").unwrap() >= MIN_PRINT_USAGE_CLI_VERSION);

        let home = PathBuf::from("/fixture/home");
        let empty = |_: &str| None;
        let w_dir = |k: &str| (k == "ANTIGRAVITY_APP_DATA_DIR").then(|| "/fixture/alt".into());
        let w_tok = |k: &str| (k == "JETSKI_OAUTH_TOKEN").then(|| "ya29.secret".into());
        let k_def = cache_key_for_mode(AgyEnvMode::DefaultLogin, &empty, Some(&home));
        let k_proc = cache_key_for_mode(AgyEnvMode::Process, &empty, Some(&home));
        let k_dir = cache_key_for_mode(AgyEnvMode::Process, &w_dir, Some(&home));
        let k_tok = cache_key_for_mode(AgyEnvMode::Process, &w_tok, Some(&home));
        assert!(k_def != k_proc && k_proc != k_dir && k_proc != k_tok);
        assert!(!k_tok.contains("ya29.secret"));

        assert!(stderr_requests_interactive_auth(
            "Authentication required. Please visit the URL:"
        ));
        assert!(stderr_requests_interactive_auth(
            "Waiting for authentication (timeout 60s)..."
        ));
        assert!(!stderr_requests_interactive_auth(
            "Fetching usage summary..."
        ));

        let dcmd = build_agy_usage_command(Path::new("agy"), AgyEnvMode::DefaultLogin, None);
        let denvs: Vec<_> = dcmd.as_std().get_envs().collect();
        let pcmd = build_agy_usage_command(Path::new("agy"), AgyEnvMode::Process, None);
        let penvs: Vec<_> = pcmd.as_std().get_envs().collect();
        for k in ANTIGRAVITY_LOGIN_OVERRIDE_KEYS {
            assert!(
                denvs.iter().any(|(ek, ev)| *ek == *k && ev.is_none()),
                "{k}"
            );
            assert!(
                !penvs.iter().any(|(ek, ev)| *ek == *k && ev.is_none()),
                "{k}"
            );
        }
        let no_upd = Some(std::ffi::OsStr::new("true"));
        assert!(
            denvs
                .iter()
                .any(|(ek, ev)| *ek == "AGY_CLI_DISABLE_AUTO_UPDATE" && *ev == no_upd)
        );
    }

    #[cfg(unix)]
    mod unix_cli_tests {
        use super::*;
        use crate::quota::TestTempDir;

        fn fake_agy(dir: &Path, ver: &str, check_env: bool, body: &str) -> PathBuf {
            let guard = if check_env {
                "if [ \"$AGY_CLI_DISABLE_AUTO_UPDATE\" != \"true\" ]; then exit 9; fi\n  "
            } else {
                ""
            };
            let s = format!(
                "#!/bin/sh\nif [ \"$1\" = \"--version\" ]; then\n  {guard}echo \"{ver}\"\n  exit 0\nfi\n{body}\n"
            );
            let p = dir.join("agy");
            crate::quota::write_test_executable(&p, &s);
            p
        }

        async fn read_agy(
            s: &AntigravityQuotaStore,
            p: &Path,
            d: &Path,
            force: bool,
            ms: u64,
        ) -> Option<LlmUsage> {
            let dur = Duration::from_millis(ms);
            read_antigravity_quota_with_program(
                s,
                p,
                AgyEnvMode::DefaultLogin,
                force,
                dur,
                &|_| None,
                Some(d),
            )
            .await
        }

        fn pct0(u: Option<LlmUsage>) -> f64 {
            u.unwrap().scoped_quota_usages.unwrap()[0].percent.unwrap()
        }

        #[tokio::test]
        async fn invokes_native_usage_caches_invalidates_and_tracks_oauth_token_switches() {
            let store =
                AntigravityQuotaStore::new(Duration::from_secs(180), Duration::from_secs(60));
            let dir = TestTempDir::new("agy", "native");
            let count = dir.join("calls");
            let body = format!(
                "if [ \"$1\" = \"-p\" ] && [ \"$2\" = \"/usage\" ] && [ \"$3\" = \"--output-format\" ] && [ \"$4\" = \"json\" ]; then\n  echo x >> \"{}\"\n  printf '%s\\n' '{}'\n  exit 0\nfi\nexit 2",
                count.display(),
                sample_payload()
            );
            let prog = fake_agy(&dir, "1.5.14", true, &body);
            let first = read_agy(&store, &prog, &dir, true, 4000).await.unwrap();
            let q0 = &first.scoped_quota_usages.as_ref().unwrap()[..1];
            check_quotas(q0, &[(Some("Gemini"), Some("5h"), 4.61, None)]);
            let second = read_agy(&store, &prog, &dir, false, 4000).await.unwrap();
            assert_eq!(second.quota_observed_at, first.quota_observed_at);
            assert_eq!(std::fs::read_to_string(&count).unwrap().lines().count(), 1);
            store.invalidate();
            let third = read_agy(&store, &prog, &dir, false, 4000).await.unwrap();
            assert_eq!(third.scoped_quota_usages.unwrap().len(), 4);
            assert_eq!(std::fs::read_to_string(&count).unwrap().lines().count(), 2);

            let (mut va, mut vb) = (sample_payload(), sample_payload());
            for i in 0..2 {
                va["command"]["data"]["groups"][0]["buckets"][i]["remaining_fraction"] = json!(0.0);
                vb["command"]["data"]["groups"][0]["buckets"][i]["remaining_fraction"] =
                    json!(0.98);
            }
            let sw = |c: &Path, delay: &str| {
                format!(
                    "n=$(cat \"{c}\" 2>/dev/null || echo 0)\nn=$((n + 1))\necho \"$n\" > \"{c}\"\nif [ \"$n\" -eq 1 ]; then {delay}printf '%s\\n' '{va}'; else printf '%s\\n' '{vb}'; fi",
                    c = c.display()
                )
            };

            let d1 = TestTempDir::new("agy", "tok-sw");
            let t1 = d1.join(".gemini/antigravity-cli/antigravity-oauth-token");
            std::fs::create_dir_all(t1.parent().unwrap()).unwrap();
            std::fs::write(&t1, "token-acct-a").unwrap();
            let c1 = d1.join("count");
            let p1 = fake_agy(&d1, "1.5.14", true, &sw(&c1, ""));
            assert_eq!(pct0(read_agy(&store, &p1, &d1, false, 4000).await), 100.0);
            std::fs::write(&t1, "token-acct-b-longer").unwrap();
            assert!((pct0(read_agy(&store, &p1, &d1, false, 4000).await) - 2.0).abs() < 1e-9);
            assert_eq!(std::fs::read_to_string(&c1).unwrap().trim(), "2");

            let d2 = TestTempDir::new("agy", "mid-sw");
            let t2 = d2.join(".gemini/antigravity-cli/antigravity-oauth-token");
            std::fs::create_dir_all(t2.parent().unwrap()).unwrap();
            std::fs::write(&t2, "token-old").unwrap();
            let c2 = d2.join("count");
            let p2 = fake_agy(&d2, "1.5.14", true, &sw(&c2, "sleep 0.25; "));
            let (res, ()) = tokio::join!(read_agy(&store, &p2, &d2, true, 4000), async {
                tokio::time::sleep(Duration::from_millis(80)).await;
                std::fs::write(&t2, "token-new-switched").unwrap();
            });
            assert!((pct0(res) - 2.0).abs() < 1e-9);
            assert_eq!(std::fs::read_to_string(&c2).unwrap().trim(), "2");
        }

        #[tokio::test]
        async fn old_version_auth_prompt_timeout_and_midflight_invalidation_fail_closed() {
            let store =
                AntigravityQuotaStore::new(Duration::from_secs(180), Duration::from_secs(60));
            let d1 = TestTempDir::new("agy", "old");
            let mark = d1.join("invoked");
            let p1 = fake_agy(
                &d1,
                "1.1.10",
                false,
                &format!("echo x > \"{}\"", mark.display()),
            );
            assert!(read_agy(&store, &p1, &d1, true, 4000).await.is_none() && !mark.exists());

            for (slug, body, ms) in [
                (
                    "auth",
                    "echo 'Authentication required. Please visit the URL:' >&2\nsleep 30",
                    5000,
                ),
                ("hang", "sleep 30", 200),
            ] {
                let d = TestTempDir::new("agy", slug);
                let p = fake_agy(&d, "1.5.14", true, body);
                let t0 = std::time::Instant::now();
                assert!(read_agy(&store, &p, &d, true, ms).await.is_none());
                assert!(t0.elapsed() < Duration::from_secs(2));
            }

            let d3 = TestTempDir::new("agy", "mid-inv");
            let p3 = fake_agy(
                &d3,
                "1.5.14",
                true,
                &format!("sleep 0.3\nprintf '%s\\n' '{}'", sample_payload()),
            );
            let (res, ()) = tokio::join!(read_agy(&store, &p3, &d3, true, 4000), async {
                tokio::time::sleep(Duration::from_millis(120)).await;
                store.invalidate();
            });
            assert!(res.is_none());
        }

        #[test]
        fn antigravity_quota_never_opens_oauth_token_fifo() {
            let d = TestTempDir::new("agy", "fifo");
            let fifo = d.join(".gemini/antigravity-cli/antigravity-oauth-token");
            let p = fake_agy(
                &d,
                "1.5.14",
                true,
                &format!("printf '%s\\n' '{}'", sample_payload()),
            );
            let home = d.to_path_buf();
            let u = crate::quota::read_beside_fifos(std::slice::from_ref(&fifo), async move {
                let s =
                    AntigravityQuotaStore::new(Duration::from_secs(180), Duration::from_secs(60));
                read_agy(&s, &p, &home, false, 4000).await
            });
            assert!(u.is_some());
        }
    }

    #[tokio::test]
    async fn live_e2e_antigravity_quota_reader() {
        if std::env::var("XMATRIX_LIVE_QUOTA_E2E").ok().as_deref() != Some("1") {
            return;
        }
        let u = read_antigravity_quota_usage(true).await.unwrap();
        assert_eq!(u.quota_source.as_deref(), Some("provider_api"));
        let sc = u.scoped_quota_usages.as_ref().unwrap();
        for l in ["5h", "1w"] {
            assert!(sc.iter().any(|w| w.scope.as_deref() == Some("Gemini")
                && w.label.as_deref() == Some(l)
                && w.percent.is_some()));
        }
    }
}
