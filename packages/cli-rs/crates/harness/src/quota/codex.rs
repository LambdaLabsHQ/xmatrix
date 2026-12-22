//! Codex / ChatGPT account quota, read through Codex's own app-server method
//! `account/rateLimits/read` (openai/codex#5302).
//!
//! Codex resolves and refreshes its own sign-in, so xMatrix never opens the
//! Codex credential file or calls a ChatGPT backend endpoint itself. A running
//! Codex session asks the app-server it already holds (the runtime sends
//! [`ACCOUNT_RATE_LIMITS_METHOD`] and parses the result with
//! [`codex_account_usage_from_response`]); a pre-launch probe briefly starts
//! `codex app-server` for one config home, makes the same request, and stops it.
//!
//! The response is the account's quota. It shares the `primary`/`secondary`
//! window shape with the per-thread `rateLimits` snapshots a session streams,
//! but those snapshots are never parsed as account quota: only the answer to
//! this request is, so one account yields one meter no matter how many Codex
//! threads run on it.

use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::Duration;

use colored::Colorize;
use serde_json::{Map, Value};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};

use super::cache::KeyedProviderUsageCache;
use super::cli;
use super::windows::{credit_balance, normalized_quota_percent, rate_limit_window_label};
use crate::fields::{first_f64, first_reset_at};
use crate::host::home_dir_path;
use crate::usage::{
    LlmQuotaAccount, LlmQuotaCredits, LlmQuotaResetCredits, LlmQuotaUsage, LlmUsage, has_llm_usage,
};

/// The app-server request that answers the signed-in account's rate limits.
pub const ACCOUNT_RATE_LIMITS_METHOD: &str = "account/rateLimits/read";

/// The app-server request that redeems an earned rate-limit reset credit.
pub const ACCOUNT_RATE_LIMIT_RESET_CREDIT_CONSUME_METHOD: &str =
    "account/rateLimitResetCredit/consume";

/// The app-server request that answers the signed-in account's identity.
pub const ACCOUNT_READ_METHOD: &str = "account/read";

/// Bound on one account identity read via `codex app-server`.
const ACCOUNT_READ_TIMEOUT: Duration = Duration::from_secs(5);

/// First Codex release whose app-server answers [`ACCOUNT_RATE_LIMITS_METHOD`].
pub const MIN_ACCOUNT_RATE_LIMITS_VERSION: (u64, u64, u64) = (0, 48, 0);

/// First Codex release that accepts request params on the method
/// (`excludeResetCreditDetails`). Older releases reject any params object.
const MIN_ACCOUNT_RATE_LIMITS_PARAMS_VERSION: (u64, u64, u64) = (0, 154, 0);

/// Bound on one pre-launch probe: app-server start, handshake, and the
/// provider read it makes on our behalf.
const PROBE_TIMEOUT: Duration = Duration::from_secs(15);
/// How long a probe app-server gets to exit on stdin EOF before it is killed.
const PROBE_EXIT_GRACE: Duration = Duration::from_secs(2);
const MAX_PROBE_LINE_BYTES: usize = 1024 * 1024;

const INITIALIZE_ID: u64 = 1;
const RATE_LIMITS_ID: u64 = 2;

static CODEX_ACCOUNT_USAGE: KeyedProviderUsageCache =
    KeyedProviderUsageCache::new(Duration::from_secs(120), Duration::from_secs(60));
static CODEX_GENERATION: AtomicU64 = AtomicU64::new(0);

/// Drop cached Codex account quota readings so a newly signed-in (or signed-out)
/// account never inherits the previous one.
pub(crate) fn invalidate_codex_quota_cache() {
    CODEX_GENERATION.fetch_add(1, Ordering::AcqRel);
    CODEX_ACCOUNT_USAGE.clear();
}

static LOGGED_UNSUPPORTED_VERSION: AtomicBool = AtomicBool::new(false);

/// A Codex release as `(major, minor, patch)`.
pub type CodexVersion = (u64, u64, u64);

/// The Codex release that answered `initialize`, from its `userAgent`
/// (`<client>/<codex version> (<os>) ...`). A source build reports `0.0.0`,
/// which says nothing about its protocol, so it reads as unknown.
pub fn codex_version_from_initialize(result: &Value) -> Option<CodexVersion> {
    let agent = result.get("userAgent").and_then(Value::as_str)?;
    let product = agent.split_whitespace().next()?;
    let (_, version) = product.rsplit_once('/')?;
    let core = version.split(['-', '+']).next()?;
    let mut parts = core.split('.').map(|part| part.parse::<u64>().ok());
    let parsed = (
        parts.next()??,
        parts.next()??,
        parts.next().flatten().unwrap_or(0),
    );
    (parsed != (0, 0, 0)).then_some(parsed)
}

/// Whether an app-server of `version` answers [`ACCOUNT_RATE_LIMITS_METHOD`].
/// An unknown version is asked: a refusal is an ordinary failed read. A known
/// older release is skipped with one log line per process.
pub fn account_rate_limits_supported(version: Option<CodexVersion>) -> bool {
    let Some(version) = version else {
        return true;
    };
    if version >= MIN_ACCOUNT_RATE_LIMITS_VERSION {
        return true;
    }
    if !LOGGED_UNSUPPORTED_VERSION.swap(true, Ordering::Relaxed) {
        let (major, minor, patch) = version;
        let (min_major, min_minor, min_patch) = MIN_ACCOUNT_RATE_LIMITS_VERSION;
        eprintln!(
            "{} Codex {major}.{minor}.{patch} has no {ACCOUNT_RATE_LIMITS_METHOD}; Codex quota \
             is not read until Codex is updated to {min_major}.{min_minor}.{min_patch} or newer",
            "⚠".yellow().bold(),
        );
    }
    false
}

/// Params for [`ACCOUNT_RATE_LIMITS_METHOD`]: ask for reset-credit details
/// (`expiresAt`, etc.) where the release supports request params, and send none
/// to older releases, which refuse any params object.
pub fn account_rate_limits_params(version: Option<CodexVersion>) -> Value {
    match version {
        Some(version) if version >= MIN_ACCOUNT_RATE_LIMITS_PARAMS_VERSION => {
            serde_json::json!({ "excludeResetCreditDetails": false })
        }
        _ => Value::Null,
    }
}

/// The account quota in an `account/rateLimits/read` result, stamped as
/// observed now.
///
/// Shape (camelCase since the method shipped; snake_case window fields are
/// accepted for the earliest releases): `{ rateLimits: { primary, secondary,
/// credits, spendControlReached, rateLimitReachedType }, rateLimitsByLimitId:
/// { codex: { ... } }, ordinaryUsageAllowed }`. The `codex` bucket is the
/// Codex meter when the multi-bucket view is present; otherwise the
/// single-bucket `rateLimits`. Only the result envelope is accepted, never a
/// bare window snapshot.
pub fn codex_account_usage_from_response(response: &Value) -> Option<LlmUsage> {
    let root = response.as_object()?;
    let snapshot = root
        .get("rateLimitsByLimitId")
        .and_then(|buckets| buckets.get("codex"))
        .and_then(Value::as_object)
        .or_else(|| root.get("rateLimits").and_then(Value::as_object))?;
    let quota_usages: Vec<LlmQuotaUsage> = ["primary", "secondary"]
        .into_iter()
        .filter_map(|key| snapshot.get(key).and_then(Value::as_object))
        .filter_map(codex_window_quota)
        .collect();
    let quota_account = codex_account(root, snapshot);
    if quota_usages.is_empty() {
        // A plan change can leave both windows null. Malformed windows, a
        // reset credit or an unusable credit balance never lift a refusal.
        if ["primary", "secondary"]
            .iter()
            .any(|key| snapshot.get(*key).is_some_and(|v| !v.is_null()))
        {
            return None;
        }
        let account = quota_account.as_ref()?;
        let exhausted_unitless_credits = account.allowed == Some(false)
            && account.credits.as_ref().is_some_and(|credits| {
                !credits.unlimited
                    && credits
                        .balance
                        .is_some_and(|amount| amount.is_finite() && amount <= 0.0)
            });
        if account.allowed != Some(true) && !exhausted_unitless_credits {
            return None;
        }
    }
    let mut usage = LlmUsage {
        quota_source: Some("provider_api".to_string()),
        quota_usages: (!quota_usages.is_empty()).then_some(quota_usages),
        quota_account,
        quota_observed_at: super::observed_now(),
        ..LlmUsage::default()
    };
    super::windows::prefer_codex_quota_windows(&mut usage.quota_usages);
    has_llm_usage(&usage).then_some(usage)
}

fn codex_window_quota(window: &Map<String, Value>) -> Option<LlmQuotaUsage> {
    let percent = first_f64(window, &["usedPercent", "used_percent"])?;
    let minutes = first_f64(
        window,
        &["windowDurationMins", "window_minutes", "windowMinutes"],
    )?;
    Some(LlmQuotaUsage {
        label: Some(rate_limit_window_label(minutes)?),
        window: Some("Codex".to_string()),
        used: None,
        limit: None,
        remaining: None,
        percent: normalized_quota_percent(Some(percent), None, None),
        reset_at: first_reset_at(window, &["resetsAt", "resets_at"]),
        scope: None,
    })
}

/// Whether the account still serves requests. `ordinaryUsageAllowed` turns
/// false once the plan windows are used up, while credits keep serving; the
/// account refuses only when no credits are left, a spend limit is reached, or
/// the backend names a workspace credit or usage limit as the block.
fn codex_account(
    root: &Map<String, Value>,
    snapshot: &Map<String, Value>,
) -> Option<LlmQuotaAccount> {
    let flag = |map: &Map<String, Value>, key: &str| map.get(key).and_then(Value::as_bool);
    let credits_map = snapshot.get("credits").and_then(Value::as_object);
    let unlimited = credits_map.and_then(|map| flag(map, "unlimited")) == Some(true);
    let has_credits = credits_map.and_then(|map| flag(map, "hasCredits")) == Some(true);
    let workspace_blocked = snapshot
        .get("rateLimitReachedType")
        .and_then(Value::as_str)
        .is_some_and(|kind| kind.starts_with("workspace_"));
    let credits_serve = (has_credits || unlimited)
        && flag(snapshot, "spendControlReached") != Some(true)
        && !workspace_blocked;
    let allowed = flag(root, "ordinaryUsageAllowed")
        .map(|allowed| allowed || credits_serve)
        .or_else(|| credits_serve.then_some(true));
    let credits = (has_credits || unlimited).then(|| LlmQuotaCredits {
        balance: credit_balance(credits_map.and_then(|map| map.get("balance"))),
        currency: None,
        unlimited,
    });
    let reset_credits = codex_reset_credits(root);
    (allowed.is_some() || credits.is_some() || reset_credits.is_some()).then_some(LlmQuotaAccount {
        allowed,
        credits,
        reset_credits,
    })
}

fn codex_reset_credits(root: &Map<String, Value>) -> Option<LlmQuotaResetCredits> {
    let summary = root
        .get("rateLimitResetCredits")
        .or_else(|| root.get("rate_limit_reset_credits"))
        .and_then(Value::as_object)?;
    let available_count = summary
        .get("availableCount")
        .or_else(|| summary.get("available_count"))
        .and_then(Value::as_u64)
        .filter(|count| *count > 0)?;
    let earliest_expires = summary
        .get("credits")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(Value::as_object)
        .filter(|credit| {
            credit
                .get("status")
                .and_then(Value::as_str)
                .is_none_or(|status| status == "available")
        })
        .filter_map(|credit| {
            credit
                .get("expiresAt")
                .or_else(|| credit.get("expires_at"))
                .and_then(|value| {
                    value
                        .as_i64()
                        .or_else(|| value.as_u64().and_then(|n| i64::try_from(n).ok()))
                })
                .filter(|secs| *secs > 0)
        })
        .min();
    let next_expires_at = earliest_expires.and_then(|secs| {
        time::OffsetDateTime::from_unix_timestamp(secs)
            .ok()?
            .format(&time::format_description::well_known::Rfc3339)
            .ok()
    });
    Some(LlmQuotaResetCredits {
        available_count,
        next_expires_at,
    })
}

fn resolve_codex_program() -> Option<PathBuf> {
    which::which("codex").ok()
}

fn codex_credential_paths(home: Option<&Path>) -> Vec<PathBuf> {
    let resolved_home = home
        .map(Path::to_path_buf)
        .or_else(|| {
            std::env::var_os("CODEX_HOME")
                .filter(|v| !v.is_empty())
                .map(PathBuf::from)
        })
        .or_else(|| home_dir_path().map(|h| h.join(".codex")));
    resolved_home
        .map(|dir| vec![dir.join("auth.json")])
        .unwrap_or_default()
}

/// The cache slot for one Codex login: the exact config home, or the process
/// `CODEX_HOME` (Codex's default home when unset), plus a stat-only fingerprint
/// of its `auth.json`.
fn codex_quota_cache_key(home: Option<&Path>) -> String {
    let base = match home {
        Some(home) => {
            let base = home.canonicalize().unwrap_or_else(|_| home.to_path_buf());
            format!("home\u{0}{}", base.to_string_lossy())
        }
        None => format!(
            "process\u{0}{}",
            std::env::var_os("CODEX_HOME")
                .map(|value| value.to_string_lossy().into_owned())
                .unwrap_or_default()
        ),
    };
    let cred_fp = cli::credential_state_fingerprint(&codex_credential_paths(home));
    format!("{base}\u{0}{cred_fp}")
}

/// The account quota of one Codex login, asked of a short-lived
/// `codex app-server`. `home` binds the probe to that config home
/// (`CODEX_HOME`), so a pre-launch read sees the account a spawn with that home
/// would bill; `None` inherits the process environment.
pub async fn read_codex_account_usage(home: Option<&Path>, force: bool) -> Option<LlmUsage> {
    read_codex_account_usage_unless(
        super::quota_probes_disabled(),
        resolve_codex_program,
        home,
        force,
    )
    .await
}

/// The disabled switch is decided before Codex is even looked up, so a
/// disabled machine never starts a process.
async fn read_codex_account_usage_unless(
    disabled: bool,
    resolve_program: impl FnOnce() -> Option<PathBuf>,
    home: Option<&Path>,
    force: bool,
) -> Option<LlmUsage> {
    if disabled {
        return None;
    }
    let program = resolve_program()?;
    read_codex_account_usage_with_program(&program, home, force, PROBE_TIMEOUT).await
}

async fn read_codex_account_usage_with_program(
    program: &Path,
    home: Option<&Path>,
    force: bool,
    timeout: Duration,
) -> Option<LlmUsage> {
    for attempt in 0..2 {
        let key = codex_quota_cache_key(home);
        if let Some(cached) = CODEX_ACCOUNT_USAGE.hit_unless_forced(&key, force || attempt > 0) {
            return cached;
        }
        let switched = AtomicBool::new(false);
        let result = CODEX_ACCOUNT_USAGE
            .single_flight(&key, || async {
                let gen_before = CODEX_GENERATION.load(Ordering::Acquire);
                let response = probe_account_rate_limits(program, home, timeout).await;
                let usage = response
                    .as_ref()
                    .and_then(codex_account_usage_from_response);
                if response.is_some() && usage.is_none() {
                    eprintln!(
                        "Codex {ACCOUNT_RATE_LIMITS_METHOD}: no usable windows or account verdict"
                    );
                }
                let gen_same = CODEX_GENERATION.load(Ordering::Acquire) == gen_before;
                let key_same = codex_quota_cache_key(home) == key;
                if !gen_same || !key_same {
                    if gen_same && !key_same {
                        switched.store(true, Ordering::Release);
                    }
                    return None;
                }
                CODEX_ACCOUNT_USAGE.store(&key, usage.clone());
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

fn probe_command(program: &Path, home: Option<&Path>) -> tokio::process::Command {
    let mut command = tokio::process::Command::new(program);
    command
        .arg("app-server")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true);
    if let Some(home) = home {
        command.env("CODEX_HOME", home);
    }
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

/// The signed-in email in an `account/read` result, if Codex is signed in
/// with a ChatGPT account. Never reads any credential file.
pub fn codex_account_email_from_response(response: &Value) -> Option<String> {
    let email = response
        .get("account")
        .and_then(|account| account.get("email"))
        .and_then(Value::as_str)?
        .trim();
    (!email.is_empty()).then(|| email.to_string())
}

/// Ask `codex app-server` for the signed-in account's email without refreshing
/// tokens or opening any credential file.
pub async fn read_codex_account_email(program: &Path, home: Option<&Path>) -> Option<String> {
    let response = probe_app_server_request(
        program,
        home,
        ACCOUNT_READ_TIMEOUT,
        ACCOUNT_READ_METHOD,
        |_| {
            Some(serde_json::json!({
                "jsonrpc": "2.0",
                "id": RATE_LIMITS_ID,
                "method": ACCOUNT_READ_METHOD,
                "params": { "refreshToken": false },
            }))
        },
    )
    .await?;
    codex_account_email_from_response(&response)
}

/// Start `codex app-server`, complete the `initialize` handshake, ask
/// [`ACCOUNT_RATE_LIMITS_METHOD`], and stop the server. The result object, or
/// `None` on an older release, a refusal, a timeout, or an exit.
async fn probe_account_rate_limits(
    program: &Path,
    home: Option<&Path>,
    timeout: Duration,
) -> Option<Value> {
    probe_app_server_request(
        program,
        home,
        timeout,
        ACCOUNT_RATE_LIMITS_METHOD,
        |version| {
            if !account_rate_limits_supported(version) {
                return None;
            }
            let mut request = serde_json::json!({
                "jsonrpc": "2.0",
                "id": RATE_LIMITS_ID,
                "method": ACCOUNT_RATE_LIMITS_METHOD,
            });
            let params = account_rate_limits_params(version);
            if !params.is_null() {
                request["params"] = params;
            }
            Some(request)
        },
    )
    .await
}

/// Result of redeeming an earned Codex rate-limit reset credit.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CodexResetCreditOutcome {
    Reset,
    AlreadyRedeemed,
    NothingToReset,
    NoCredit,
}

/// Failure redeeming a Codex rate-limit reset credit.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CodexResetCreditError {
    Unsupported(String),
    Failed(String),
}

const RESET_CREDIT_UNSUPPORTED_MESSAGE: &str =
    "Update Codex CLI on this machine to redeem reset credits.";

/// Redeem one earned Codex rate-limit reset credit through `codex app-server`
/// using `idempotency_key` so retries never consume a second credit.
pub async fn consume_codex_reset_credit(
    home: Option<&Path>,
    idempotency_key: &str,
) -> Result<CodexResetCreditOutcome, CodexResetCreditError> {
    let Some(program) = resolve_codex_program() else {
        return Err(CodexResetCreditError::Failed(
            "Codex CLI is not installed on this machine.".to_string(),
        ));
    };
    let outcome =
        consume_codex_reset_credit_with_program(&program, home, idempotency_key, PROBE_TIMEOUT)
            .await;
    // Invalidate the cached reading after any consume attempt so the follow-up
    // probe reads the account's live windows and remaining reset count.
    invalidate_codex_quota_cache();
    outcome
}

async fn consume_codex_reset_credit_with_program(
    program: &Path,
    home: Option<&Path>,
    idempotency_key: &str,
    timeout: Duration,
) -> Result<CodexResetCreditOutcome, CodexResetCreditError> {
    let key = idempotency_key.trim();
    if key.is_empty() {
        return Err(CodexResetCreditError::Failed(
            "Reset credit request is missing an idempotency key.".to_string(),
        ));
    }
    let response = app_server_rpc_request(program, home, timeout, |version| {
        if let Some(version) = version
            && version < MIN_ACCOUNT_RATE_LIMITS_PARAMS_VERSION
        {
            return Err(CodexResetCreditError::Unsupported(
                RESET_CREDIT_UNSUPPORTED_MESSAGE.to_string(),
            ));
        }
        Ok(serde_json::json!({
            "jsonrpc": "2.0",
            "id": RATE_LIMITS_ID,
            "method": ACCOUNT_RATE_LIMIT_RESET_CREDIT_CONSUME_METHOD,
            "params": { "idempotencyKey": key },
        }))
    })
    .await;
    let result = response?;
    match result.get("outcome").and_then(Value::as_str) {
        Some("reset") => Ok(CodexResetCreditOutcome::Reset),
        Some("alreadyRedeemed" | "already_redeemed") => {
            Ok(CodexResetCreditOutcome::AlreadyRedeemed)
        }
        Some("nothingToReset" | "nothing_to_reset") => Ok(CodexResetCreditOutcome::NothingToReset),
        Some("noCredit" | "no_credit") => Ok(CodexResetCreditOutcome::NoCredit),
        other => Err(CodexResetCreditError::Failed(format!(
            "Unexpected Codex reset-credit outcome: {}",
            other.unwrap_or("missing")
        ))),
    }
}

async fn probe_app_server_request(
    program: &Path,
    home: Option<&Path>,
    timeout: Duration,
    method: &str,
    build_request: impl FnOnce(Option<CodexVersion>) -> Option<Value>,
) -> Option<Value> {
    app_server_rpc_request(program, home, timeout, |version| {
        build_request(version).ok_or_else(|| CodexResetCreditError::Failed(String::new()))
    })
    .await
    .inspect_err(|error| {
        // RPC errors can include account details. Only log a fixed category.
        if method == ACCOUNT_RATE_LIMITS_METHOD {
            let category = match error {
                CodexResetCreditError::Unsupported(_) => "unsupported method",
                CodexResetCreditError::Failed(reason) if reason == PROBE_TIMEOUT_MESSAGE => {
                    "timeout"
                }
                CodexResetCreditError::Failed(_) => "RPC failed",
            };
            eprintln!("Codex {method}: {category}");
        }
    })
    .ok()
}

const PROBE_TIMEOUT_MESSAGE: &str = "Codex app-server timed out.";

async fn app_server_rpc_request(
    program: &Path,
    home: Option<&Path>,
    timeout: Duration,
    build_request: impl FnOnce(Option<CodexVersion>) -> Result<Value, CodexResetCreditError>,
) -> Result<Value, CodexResetCreditError> {
    let mut child = probe_command(program, home).spawn().map_err(|error| {
        CodexResetCreditError::Failed(format!("Could not start Codex app-server: {error}"))
    })?;
    let mut stdin = child
        .stdin
        .take()
        .ok_or_else(|| CodexResetCreditError::Failed("Codex app-server stdin unavailable".into()))?;
    let stdout = child.stdout.take().ok_or_else(|| {
        CodexResetCreditError::Failed("Codex app-server stdout unavailable".into())
    })?;
    let exchange = async {
        let mut lines = BufReader::new(stdout).lines();
        write_json_line(
            &mut stdin,
            &serde_json::json!({
                "jsonrpc": "2.0",
                "id": INITIALIZE_ID,
                "method": "initialize",
                "params": {
                    "clientInfo": { "name": "xmatrix", "version": env!("CARGO_PKG_VERSION") },
                },
            }),
        )
        .await
        .ok_or_else(|| {
            CodexResetCreditError::Failed("Could not send initialize to Codex app-server".into())
        })?;
        let initialized = read_rpc_response(&mut lines, INITIALIZE_ID).await?;
        let version = codex_version_from_initialize(&initialized);
        let request = build_request(version)?;
        write_json_line(
            &mut stdin,
            &serde_json::json!({ "jsonrpc": "2.0", "method": "initialized" }),
        )
        .await
        .ok_or_else(|| {
            CodexResetCreditError::Failed("Could not send initialized to Codex app-server".into())
        })?;
        write_json_line(&mut stdin, &request).await.ok_or_else(|| {
            CodexResetCreditError::Failed("Could not send request to Codex app-server".into())
        })?;
        read_rpc_response(&mut lines, RATE_LIMITS_ID).await
    };
    let result = match tokio::time::timeout(timeout, exchange).await {
        Ok(outcome) => outcome,
        Err(_) => Err(CodexResetCreditError::Failed(
            PROBE_TIMEOUT_MESSAGE.to_string(),
        )),
    };
    // Close stdin so the app-server exits on its own, then make sure it is gone.
    drop(stdin);
    if tokio::time::timeout(PROBE_EXIT_GRACE, child.wait())
        .await
        .is_err()
    {
        let _ = child.kill().await;
    }
    result
}

async fn write_json_line(stdin: &mut tokio::process::ChildStdin, value: &Value) -> Option<()> {
    let mut line = serde_json::to_vec(value).ok()?;
    line.push(b'\n');
    stdin.write_all(&line).await.ok()?;
    stdin.flush().await.ok()
}

/// The `result` of response `id`, skipping notifications and other messages.
async fn read_rpc_response(
    lines: &mut tokio::io::Lines<BufReader<tokio::process::ChildStdout>>,
    id: u64,
) -> Result<Value, CodexResetCreditError> {
    while let Some(line) = lines
        .next_line()
        .await
        .map_err(|error| CodexResetCreditError::Failed(format!("Read error: {error}")))?
    {
        if line.len() > MAX_PROBE_LINE_BYTES {
            continue;
        }
        let Ok(message) = serde_json::from_str::<Value>(&line) else {
            continue;
        };
        if message.get("id").and_then(Value::as_u64) != Some(id) || message.get("method").is_some()
        {
            continue;
        }
        if let Some(result) = message.get("result") {
            return Ok(result.clone());
        }
        if let Some(error) = message.get("error") {
            let code = error.get("code").and_then(Value::as_i64);
            let detail = error
                .get("message")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|msg| !msg.is_empty())
                .unwrap_or("Codex rejected the request");
            if code == Some(-32601) {
                return Err(CodexResetCreditError::Unsupported(
                    RESET_CREDIT_UNSUPPORTED_MESSAGE.to_string(),
                ));
            }
            return Err(CodexResetCreditError::Failed(detail.to_string()));
        }
        return Err(CodexResetCreditError::Failed(
            "Codex returned an empty response.".to_string(),
        ));
    }
    Err(CodexResetCreditError::Failed(
        "Codex app-server closed before answering.".to_string(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A real `account/rateLimits/read` result (Codex 0.172.0, account id
    /// removed), with the 5-hour primary and weekly secondary windows.
    fn sample_response() -> Value {
        let snapshot = serde_json::json!({
            "limitId": "codex",
            "primary": { "usedPercent": 3, "windowDurationMins": 300, "resetsAt": 1795559834 },
            "secondary": { "usedPercent": 41, "windowDurationMins": 10080, "resetsAt": 1796146634 },
            "credits": { "hasCredits": true, "unlimited": false, "balance": "137.5" },
            "individualLimit": null,
            "spendControlReached": false,
            "planType": "plus",
            "rateLimitReachedType": null
        });
        serde_json::json!({
            "ordinaryUsageAllowed": true,
            "rateLimits": snapshot.clone(),
            "rateLimitsByLimitId": { "codex": snapshot },
            "rateLimitResetCredits": { "availableCount": 1, "credits": null },
            "rateLimitUpsell": null
        })
    }

    #[test]
    fn account_read_extracts_chatgpt_email_and_ignores_api_key_or_blank() {
        assert_eq!(
            codex_account_email_from_response(&serde_json::json!({
                "account": { "type": "chatgpt", "email": " dev@example.com ", "planType": "plus" }
            })),
            Some("dev@example.com".to_string())
        );
        assert_eq!(
            codex_account_email_from_response(&serde_json::json!({
                "account": { "type": "apiKey", "email": null }
            })),
            None
        );
        assert_eq!(
            codex_account_email_from_response(&serde_json::json!({
                "account": { "email": "   " }
            })),
            None
        );
    }

    #[test]
    fn account_read_yields_one_codex_meter_with_5h_and_1w_windows() {
        let usage = codex_account_usage_from_response(&sample_response()).unwrap();
        assert!(usage.quota_observed_at.is_some());
        let quotas = super::super::assert_provider_window_labels(usage.clone(), &["5h", "1w"]);
        assert!(quotas.iter().all(|q| q.window.as_deref() == Some("Codex")));
        assert_eq!(quotas[0].percent, Some(3.0));
        assert_eq!(quotas[0].reset_at.as_deref(), Some("1795559834"));
        assert_eq!(quotas[1].percent, Some(41.0));
        assert_eq!(
            usage.quota_account,
            Some(LlmQuotaAccount {
                allowed: Some(true),
                credits: Some(LlmQuotaCredits {
                    balance: Some(137.5),
                    currency: None,
                    unlimited: false
                }),
                reset_credits: Some(LlmQuotaResetCredits {
                    available_count: 1,
                    next_expires_at: None,
                }),
            })
        );
    }

    #[test]
    fn reset_credits_pick_earliest_available_expiry_and_skip_zero_or_redeemed() {
        let mut response = sample_response();
        response["rateLimitResetCredits"] = serde_json::json!({
            "availableCount": 3,
            "credits": [
                { "id": "redeemed", "status": "redeemed", "resetType": "codexRateLimits", "grantedAt": 1790000000, "expiresAt": 1795000000 },
                { "id": "later", "status": "available", "resetType": "codexRateLimits", "grantedAt": 1790000000, "expiresAt": 1797000000 },
                { "id": "no-expiry", "status": "available", "resetType": "codexRateLimits", "grantedAt": 1790000000, "expiresAt": null },
                { "id": "soonest", "status": "available", "resetType": "codexRateLimits", "grantedAt": 1790000000, "expiresAt": 1796000000 }
            ]
        });
        let account = codex_account_usage_from_response(&response)
            .unwrap()
            .quota_account
            .unwrap();
        assert_eq!(
            account.reset_credits,
            Some(LlmQuotaResetCredits {
                available_count: 3,
                next_expires_at: Some("2026-11-30T00:53:20Z".to_string()),
            })
        );

        response["rateLimitResetCredits"] = serde_json::json!({
            "availableCount": 0,
            "credits": []
        });
        assert_eq!(
            codex_account_usage_from_response(&response)
                .unwrap()
                .quota_account
                .unwrap()
                .reset_credits,
            None
        );
    }

    #[test]
    fn codex_bucket_wins_over_the_single_bucket_view() {
        let mut response = sample_response();
        response["rateLimits"]["primary"]["usedPercent"] = 90.into();
        response["rateLimitsByLimitId"]["other_model"] = serde_json::json!({
            "primary": { "usedPercent": 77, "windowDurationMins": 300 }
        });
        let quotas = codex_account_usage_from_response(&response)
            .unwrap()
            .quota_usages
            .unwrap();
        assert_eq!(quotas.len(), 2, "one account meter, not one per bucket");
        assert_eq!(quotas[0].percent, Some(3.0));

        let mut single = sample_response();
        single
            .as_object_mut()
            .unwrap()
            .remove("rateLimitsByLimitId");
        single["rateLimits"]["primary"]["usedPercent"] = 90.into();
        let quotas = codex_account_usage_from_response(&single)
            .unwrap()
            .quota_usages
            .unwrap();
        assert_eq!(quotas[0].percent, Some(90.0));
    }

    #[test]
    fn earliest_release_snake_case_windows_parse() {
        // Codex 0.48.0 serialized the snapshot without camelCase renames.
        let response = serde_json::json!({
            "rateLimits": {
                "primary": { "used_percent": 12.5, "window_minutes": 300, "resets_at": 1784012345 },
                "secondary": { "used_percent": 40.0, "window_minutes": 10080, "resets_at": 1784487804 }
            }
        });
        let usage = codex_account_usage_from_response(&response).unwrap();
        assert_eq!(
            usage.quota_account, None,
            "no account flags in that release"
        );
        let quotas = super::super::assert_provider_window_labels(usage, &["5h", "1w"]);
        assert_eq!(quotas[0].percent, Some(12.5));
        assert_eq!(quotas[1].reset_at.as_deref(), Some("1784487804"));
    }

    #[test]
    fn used_up_plan_windows_stay_allowed_only_while_credits_serve() {
        let blocked = |patch: Value| {
            let mut response = sample_response();
            response
                .as_object_mut()
                .unwrap()
                .remove("rateLimitsByLimitId");
            response["ordinaryUsageAllowed"] = false.into();
            response["rateLimits"]["primary"]["usedPercent"] = 100.into();
            for (key, value) in patch.as_object().unwrap() {
                response["rateLimits"][key] = value.clone();
            }
            codex_account_usage_from_response(&response)
                .unwrap()
                .quota_account
                .unwrap()
        };
        assert_eq!(blocked(serde_json::json!({})).allowed, Some(true));
        assert_eq!(
            blocked(serde_json::json!({ "spendControlReached": true })).allowed,
            Some(false)
        );
        assert_eq!(
            blocked(serde_json::json!({
                "rateLimitReachedType": "workspace_member_credits_depleted"
            }))
            .allowed,
            Some(false)
        );
        let no_credits = blocked(serde_json::json!({
            "credits": { "hasCredits": false, "unlimited": false, "balance": "0" }
        }));
        assert_eq!(no_credits.allowed, Some(false));
        assert_eq!(no_credits.credits, None);
    }

    #[test]
    fn windowless_codex_account_requires_permission_to_serve() {
        let read = |response: Value| codex_account_usage_from_response(&response);
        let usage = read(serde_json::json!({
            "ordinaryUsageAllowed": true, "rateLimits": { "primary": null, "secondary": null }
        }))
        .unwrap();
        assert!(usage.quota_usages.is_none());
        assert!(usage.has_account_quota());
        let mut credit = serde_json::json!({
            "rateLimits": { "credits": { "hasCredits": true, "balance": "24" } }
        });
        assert_eq!(
            read(credit.clone()).unwrap().quota_account.unwrap().allowed,
            Some(true)
        );
        credit["rateLimits"]["spendControlReached"] = true.into();
        assert!(read(credit).is_none());
        assert!(
            read(serde_json::json!({
                "ordinaryUsageAllowed": true, "rateLimits": { "primary": { "usedPercent": 12 } }
            }))
            .is_none()
        );
        assert!(
            read(serde_json::json!({
                "rateLimits": {}, "rateLimitResetCredits": { "availableCount": 2 }
            }))
            .is_none()
        );
    }

    #[test]
    fn bare_window_snapshots_are_not_an_account_read() {
        // A per-thread snapshot is the inner object, not the read's envelope.
        let thread_snapshot = serde_json::json!({
            "primary": { "usedPercent": 12, "windowDurationMins": 300 },
            "secondary": { "usedPercent": 34, "windowDurationMins": 10080 }
        });
        assert!(codex_account_usage_from_response(&thread_snapshot).is_none());
        assert!(codex_account_usage_from_response(&serde_json::json!({})).is_none());
        assert!(
            codex_account_usage_from_response(&serde_json::json!({ "rateLimits": {} })).is_none()
        );
    }

    #[test]
    fn version_gate_reads_initialize_user_agent() {
        let init = |agent: &str| serde_json::json!({ "userAgent": agent });
        assert_eq!(
            codex_version_from_initialize(&init(
                "xmatrix/0.172.0 (Ubuntu 24.4.0; x86_64) unknown (xmatrix; 0.0.0)"
            )),
            Some((0, 172, 0))
        );
        assert_eq!(
            codex_version_from_initialize(&init("codex_cli_rs/0.48.0-alpha.2 (Mac OS 15.0)")),
            Some((0, 48, 0))
        );
        assert_eq!(
            codex_version_from_initialize(&init("xmatrix/0.0.0 (Linux)")),
            None
        );
        assert_eq!(codex_version_from_initialize(&serde_json::json!({})), None);

        assert!(!account_rate_limits_supported(Some((0, 47, 9))));
        assert!(account_rate_limits_supported(Some((0, 48, 0))));
        assert!(account_rate_limits_supported(None));
        assert_eq!(account_rate_limits_params(Some((0, 48, 0))), Value::Null);
        assert_eq!(account_rate_limits_params(None), Value::Null);
        assert_eq!(
            account_rate_limits_params(Some((0, 172, 0))),
            serde_json::json!({ "excludeResetCreditDetails": false })
        );
    }

    #[test]
    fn cache_key_separates_homes_from_the_process_login() {
        let a = PathBuf::from("accounts/alpha");
        let b = PathBuf::from("accounts/beta");
        assert_ne!(
            codex_quota_cache_key(Some(&a)),
            codex_quota_cache_key(Some(&b))
        );
        assert_eq!(
            codex_quota_cache_key(Some(&a)),
            codex_quota_cache_key(Some(&a))
        );
        assert_ne!(codex_quota_cache_key(Some(&a)), codex_quota_cache_key(None));
    }

    #[cfg(unix)]
    mod unix_app_server_tests {
        use super::*;

        fn unique_temp_dir(name: &str) -> crate::quota::TestTempDir {
            crate::quota::TestTempDir::new("codex-quota", name)
        }

        /// A stand-in `codex` that speaks the app-server handshake on stdio,
        /// records each message it receives and its `CODEX_HOME`, and answers
        /// as release `version`.
        fn fake_codex(dir: &Path, version: &str, response: &Value) -> PathBuf {
            let log = dir.join("received");
            let script = format!(
                r#"#!/bin/sh
[ "$1" = "app-server" ] || exit 2
printf 'CODEX_HOME=%s\n' "$CODEX_HOME" >> "{log}"
while IFS= read -r line; do
  printf '%s\n' "$line" >> "{log}"
  case "$line" in
    *'"method":"initialize"'*)
      printf '%s\n' '{{"method":"configWarning","params":{{}}}}'
      printf '%s\n' '{{"id":1,"result":{{"userAgent":"xmatrix/{version} (Linux) unknown"}}}}' ;;
    *'"method":"account/rateLimits/read"'*)
      printf '%s\n' '{{"method":"account/updated","params":{{}}}}'
      printf '%s\n' '{{"id":2,"result":{response}}}' ;;
  esac
done
"#,
                log = log.display(),
                response = response,
            );
            let path = dir.join("codex");
            crate::quota::write_test_executable(&path, &script);
            path
        }

        fn received(dir: &Path) -> String {
            std::fs::read_to_string(dir.join("received")).unwrap_or_default()
        }

        #[tokio::test]
        async fn probe_asks_the_app_server_for_the_home_without_credential_files() {
            let dir = unique_temp_dir("probe");
            // The home holds no credential file: Codex owns its sign-in, and
            // the reader neither needs nor opens one.
            let home = dir.join("home");
            std::fs::create_dir_all(&home).unwrap();
            let program = fake_codex(&dir, "0.172.0", &sample_response());

            let usage = read_codex_account_usage_with_program(
                &program,
                Some(&home),
                true,
                Duration::from_secs(10),
            )
            .await
            .expect("account usage");
            let quotas = super::super::super::assert_provider_window_labels(usage, &["5h", "1w"]);
            assert_eq!(quotas[1].percent, Some(41.0));

            let log = received(&dir);
            assert!(
                log.contains(&format!("CODEX_HOME={}\n", home.display())),
                "{log}"
            );
            assert!(log.contains(r#""method":"initialized""#), "{log}");
            assert!(
                log.contains(r#""method":"account/rateLimits/read","params":{"excludeResetCreditDetails":false}"#),
                "{log}"
            );
            // A cached reading answers without starting the app-server again.
            std::fs::remove_file(dir.join("received")).unwrap();
            assert!(
                read_codex_account_usage_with_program(
                    &program,
                    Some(&home),
                    false,
                    Duration::from_secs(10)
                )
                .await
                .is_some()
            );
            assert_eq!(received(&dir), "");
        }

        #[test]
        fn the_reader_opens_no_codex_login_file() {
            let dir = unique_temp_dir("no-login-file");
            let home = dir.join("home");
            std::fs::create_dir_all(&home).unwrap();
            // Codex's login file is a FIFO with no writer: opening it for
            // reading blocks forever, so a reader that touched it never
            // returns. The stand-in app-server does not open it either.
            let status = std::process::Command::new("mkfifo")
                .arg(home.join("auth.json"))
                .status()
                .expect("mkfifo");
            assert!(status.success());
            let program = fake_codex(&dir, "0.172.0", &sample_response());

            let (done, finished) = std::sync::mpsc::channel();
            let (thread_home, thread_program) = (home.clone(), program.clone());
            std::thread::spawn(move || {
                let rt = tokio::runtime::Builder::new_current_thread()
                    .enable_all()
                    .build()
                    .expect("runtime");
                let usage = rt.block_on(read_codex_account_usage_with_program(
                    &thread_program,
                    Some(&thread_home),
                    true,
                    Duration::from_secs(10),
                ));
                let _ = done.send(usage);
            });
            let usage = finished
                .recv_timeout(Duration::from_secs(20))
                .expect("the reader blocked: it opened the Codex login file");
            assert!(usage.is_some());
        }

        #[tokio::test]
        async fn disabled_probes_never_start_codex() {
            let dir = unique_temp_dir("disabled");
            let program = fake_codex(&dir, "0.172.0", &sample_response());
            let resolved = std::sync::atomic::AtomicBool::new(false);
            let usage = read_codex_account_usage_unless(
                true,
                || {
                    resolved.store(true, Ordering::Relaxed);
                    Some(program.clone())
                },
                Some(&dir),
                true,
            )
            .await;
            assert!(usage.is_none());
            assert!(!resolved.load(Ordering::Relaxed), "codex was looked up");
            assert_eq!(received(&dir), "", "codex was started");

            let enabled =
                read_codex_account_usage_unless(false, || Some(program.clone()), Some(&dir), true)
                    .await;
            assert!(enabled.is_some());
        }

        #[tokio::test]
        async fn older_release_is_never_asked_the_method() {
            let dir = unique_temp_dir("old");
            let home = dir.join("home");
            std::fs::create_dir_all(&home).unwrap();
            let program = fake_codex(&dir, "0.47.0", &sample_response());

            assert!(
                read_codex_account_usage_with_program(
                    &program,
                    Some(&home),
                    true,
                    Duration::from_secs(10)
                )
                .await
                .is_none()
            );
            let log = received(&dir);
            assert!(log.contains(r#""method":"initialize""#), "{log}");
            assert!(!log.contains(ACCOUNT_RATE_LIMITS_METHOD), "{log}");
        }

        #[tokio::test]
        async fn unanswered_probe_times_out_and_stops_the_server() {
            let dir = unique_temp_dir("hang");
            let program = dir.join("codex");
            crate::quota::write_test_executable(&program, "#!/bin/sh\nexec sleep 30\n");

            let started = std::time::Instant::now();
            assert!(
                probe_account_rate_limits(&program, None, Duration::from_millis(300))
                    .await
                    .is_none()
            );
            assert!(started.elapsed() < Duration::from_secs(5));
        }

        fn fake_consume_codex(dir: &Path, version: &str, reply_line: &str) -> PathBuf {
            let log = dir.join("received");
            let script = format!(
                r#"#!/bin/sh
[ "$1" = "app-server" ] || exit 2
while IFS= read -r line; do
  printf '%s\n' "$line" >> "{log}"
  case "$line" in
    *'"method":"initialize"'*)
      printf '%s\n' '{{"id":1,"result":{{"userAgent":"xmatrix/{version} (Linux) unknown"}}}}' ;;
    *'"method":"account/rateLimitResetCredit/consume"'*)
      printf '%s\n' '{reply_line}' ;;
  esac
done
"#,
                log = log.display(),
            );
            let path = dir.join("codex");
            crate::quota::write_test_executable(&path, &script);
            path
        }

        #[tokio::test]
        async fn consume_reset_credit_maps_outcomes_and_unsupported_versions() {
            for (outcome, expected) in [
                ("reset", CodexResetCreditOutcome::Reset),
                ("alreadyRedeemed", CodexResetCreditOutcome::AlreadyRedeemed),
                ("nothingToReset", CodexResetCreditOutcome::NothingToReset),
                ("noCredit", CodexResetCreditOutcome::NoCredit),
            ] {
                let dir = unique_temp_dir(&format!("consume-{outcome}"));
                let reply = format!(r#"{{"id":2,"result":{{"outcome":"{outcome}"}}}}"#);
                let program = fake_consume_codex(&dir, "0.172.0", &reply);
                let result = consume_codex_reset_credit_with_program(
                    &program,
                    Some(&dir),
                    "key-123",
                    Duration::from_secs(10),
                )
                .await;
                assert_eq!(result, Ok(expected));
                let log = received(&dir);
                assert!(
                    log.contains(r#""method":"account/rateLimitResetCredit/consume","params":{"idempotencyKey":"key-123"}"#),
                    "{log}"
                );
            }

            let old_dir = unique_temp_dir("consume-old");
            let old_program = fake_consume_codex(
                &old_dir,
                "0.153.0",
                r#"{"id":2,"result":{"outcome":"reset"}}"#,
            );
            let old_result = consume_codex_reset_credit_with_program(
                &old_program,
                Some(&old_dir),
                "key-old",
                Duration::from_secs(10),
            )
            .await;
            assert!(matches!(old_result, Err(CodexResetCreditError::Unsupported(_))));
            assert!(!received(&old_dir).contains(ACCOUNT_RATE_LIMIT_RESET_CREDIT_CONSUME_METHOD));

            let err_dir = unique_temp_dir("consume-err");
            let err_program = fake_consume_codex(
                &err_dir,
                "0.172.0",
                r#"{"id":2,"error":{"code":-32601,"message":"method not found"}}"#,
            );
            let err_result = consume_codex_reset_credit_with_program(
                &err_program,
                Some(&err_dir),
                "key-err",
                Duration::from_secs(10),
            )
            .await;
            assert!(matches!(err_result, Err(CodexResetCreditError::Unsupported(_))));
        }
    }
}
