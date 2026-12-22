//! Read-only execution of the bounded `machine_quota_probe` machine command.
//!
//! The daemon resolves each registration target (`registration:<harness>`)
//! exactly as a registered spawn of it would: through the daemon's own
//! environment, with no local overlay. It then reads the provider quota bound
//! to the credential that spawn would use. It never starts a Run, never
//! resolves a target it does not recognise, and reports `unavailable` (with a
//! reason) instead of inventing a reading.
use std::path::PathBuf;
use std::time::{Duration, Instant};

use sha2::{Digest, Sha256};
use xmatrix_cli_agent::agent_preset_by_id;
use xmatrix_cli_core::machine_daemon_connection::{
    MachineDaemonCommandLease, MachineDaemonReport, MachineQuotaProbeRequest,
    MachineQuotaProbeResultProbe, MachineQuotaProbeTarget, MachineQuotaProbeTargetResult,
    MachineQuotaProbeWindow,
};
use xmatrix_cli_core::protocol::{LlmQuotaUsage, LlmUsage};
use xmatrix_harness::quota::{self, Account, Provider, ReadOptions};

/// The protocol caps a probe at this many targets.
const MAX_PROBE_TARGETS: usize = 32;
/// The whole probe (all targets, run concurrently) must finish inside this budget.
const PROBE_TOTAL_BUDGET: Duration = Duration::from_secs(20);
/// One slow provider must not consume the budget of every later target.
const PROBE_TARGET_BUDGET: Duration = Duration::from_secs(15);
/// The Hub rejects an observed result with more windows than this.
const MAX_PROBE_WINDOWS: usize = 8;
/// The Hub rejects a window label longer than this many bytes.
const MAX_WINDOW_LABEL_BYTES: usize = 24;
/// The longest window scope (a model family, a pool) the Hub accepts.
const MAX_SCOPE_BYTES: usize = 64;
/// A registration target names its harness; owner and machine are this daemon.
const REGISTRATION_TARGET_PREFIX: &str = "registration:";
/// The harness is read only under its owner's grant on this machine, and there
/// is none (never given, revoked, or voided by another sign-in).
const NOT_GRANTED: &str = "not_granted";

/// The owner has not allowed reading this harness's sign-in on this machine.
#[derive(Debug, PartialEq, Eq)]
struct NotGranted;

pub(crate) async fn execute_machine_quota_probe(
    request_id: String,
    probe: MachineQuotaProbeRequest,
    relay_lease: Option<MachineDaemonCommandLease>,
) -> MachineDaemonReport {
    let deadline = Instant::now() + PROBE_TOTAL_BUDGET;
    let disabled = xmatrix_cli_core::config::quota_probes_disabled();
    let mut results = if disabled {
        probe
            .targets
            .iter()
            .take(MAX_PROBE_TARGETS)
            .map(|target| unavailable(target, "configuration_unavailable"))
            .collect()
    } else {
        probe_targets_with(&probe.targets, deadline, resolve_target, |account| {
            read_account(account, probe.fresh)
        })
        .await
    };
    accept_only_what_the_hub_asked(&mut results, &probe);
    MachineDaemonReport::MachineQuotaProbeResult {
        request_id,
        probe: MachineQuotaProbeResultProbe {
            request_id: probe.request_id,
            connection_epoch: probe.connection_epoch,
            results,
        },
        relay_lease,
    }
}

async fn probe_targets_with<R, F, Fut>(
    targets: &[MachineQuotaProbeTarget],
    deadline: Instant,
    resolve: R,
    read: F,
) -> Vec<MachineQuotaProbeTargetResult>
where
    R: Fn(&str) -> Resolution + Copy,
    F: Fn(QuotaAccount) -> Fut + Copy,
    Fut: std::future::Future<Output = Result<Option<LlmUsage>, NotGranted>>,
{
    futures_util::future::join_all(
        targets
            .iter()
            .take(MAX_PROBE_TARGETS)
            .map(|target| probe_one_target_with(target, deadline, resolve, read)),
    )
    .await
}

fn unavailable(target: &MachineQuotaProbeTarget, reason: &str) -> MachineQuotaProbeTargetResult {
    MachineQuotaProbeTargetResult {
        target_id: target.target_id.clone(),
        configuration_digest: target.configuration_digest.clone(),
        status: "unavailable".to_string(),
        quota_source: None,
        quota_observed_at: None,
        quota_usages: Vec::new(),
        scoped_quota_usages: None,
        quota_account: None,
        reason: Some(reason.to_string()),
    }
}

/// The only failure `read_with_budget` reports; the caller maps it to a
/// `timeout` result.
enum ReadOutcome {
    Timeout,
}

/// Run the reader inside the probe's remaining budget.
///
/// The deadline bounds the whole probe, so the reader future is wrapped rather
/// than only checked before the call: a reader that hangs past the budget is
/// cancelled instead of extending the probe.
async fn read_with_budget<F, Fut, T>(deadline: Instant, read: F) -> Result<T, ReadOutcome>
where
    F: FnOnce() -> Fut,
    Fut: std::future::Future<Output = T>,
{
    let Some(remaining) = deadline.checked_duration_since(Instant::now()) else {
        return Err(ReadOutcome::Timeout);
    };
    match tokio::time::timeout(remaining, read()).await {
        Ok(usage) => Ok(usage),
        Err(_) => Err(ReadOutcome::Timeout),
    }
}

/// The provider account a spawn of the target would run under.
#[derive(Clone, Debug, PartialEq, Eq)]
enum QuotaAccount {
    /// ChatGPT quota of the Codex config home.
    Codex(PathBuf),
    /// Grok Build billing of the Grok config home's `auth.json`.
    Grok(PathBuf),
    /// Claude subscription of the default Claude Code login.
    ClaudeDefault,
    /// Cursor subscription of the default Cursor Agent login.
    CursorDefault,
    /// The OpenCode Console workspace `opencode serve` is signed in to.
    OpenCodeDefault,
    /// Prepaid balance of the API key DeepSeek Harness holds.
    DeepSeekDefault,
    /// Google Antigravity (`agy`) default OAuth login.
    AntigravityDefault,
}

impl QuotaAccount {
    fn digest_parts(&self) -> (&'static str, String) {
        match self {
            Self::Codex(home) => ("codex", home.to_string_lossy().into_owned()),
            Self::Grok(home) => ("grok", home.to_string_lossy().into_owned()),
            Self::ClaudeDefault => ("claude", "default-login".to_string()),
            Self::CursorDefault => ("cursor", "default-login".to_string()),
            Self::OpenCodeDefault => ("opencode", "default-login".to_string()),
            Self::DeepSeekDefault => ("deepseek", "default-login".to_string()),
            Self::AntigravityDefault => ("antigravity", "default-login".to_string()),
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
enum Resolution {
    /// The account plus a digest that changes when the resolved configuration
    /// changes, so a reading taken under another configuration is discarded.
    Account {
        account: QuotaAccount,
        digest: String,
    },
    /// Unknown target, or a harness with no pre-launch quota reader.
    Unsupported,
    /// Known target whose spawn could use a credential this reader cannot
    /// prove it reads (inherited token, relocated config, no home).
    ConfigurationUnavailable,
}

/// Keys every spawn removes from the daemon's inherited environment before it
/// applies the target's own values (see `spawn_headless_agent`). Only the ones
/// that choose a provider credential matter here.
const SPAWN_REMOVED_KEYS: &[&str] = &[
    "CODEX_HOME",
    "GROK_HOME",
    "ANTHROPIC_API_KEY",
    "ANTHROPIC_AUTH_TOKEN",
    "ANTHROPIC_BASE_URL",
];

/// The environment a registered spawn hands its runtime: the daemon's own,
/// less the keys every spawn removes.
struct SpawnEnv<'a> {
    inherited: &'a dyn Fn(&str) -> Option<String>,
}

impl SpawnEnv<'_> {
    /// The non-empty value the spawned runtime would see for `key`, or `None`.
    fn effective(&self, key: &str) -> Option<String> {
        if SPAWN_REMOVED_KEYS.contains(&key) {
            return None;
        }
        (self.inherited)(key)
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty())
    }

    fn any_effective(&self, keys: &[&str]) -> bool {
        keys.iter().any(|key| self.effective(key).is_some())
    }
}

/// Everything resolution reads from the host, injectable for tests.
struct HostView<'a> {
    inherited: &'a dyn Fn(&str) -> Option<String>,
    /// The daemon's home, which every registered spawn shares.
    home: Option<PathBuf>,
}

fn resolve_target(target_id: &str) -> Resolution {
    let inherited = |key: &str| xmatrix_cli_core::run_env::var(key).ok();
    resolve_target_on(
        target_id,
        &HostView {
            inherited: &inherited,
            home: xmatrix_harness::home_dir_path(),
        },
    )
}

/// Resolve a registration target's quota account exactly as a registered
/// spawn of its harness would, through the shared preset registry. Anything
/// else is not a target and never falls back to another account.
fn resolve_target_on(target_id: &str, host: &HostView<'_>) -> Resolution {
    let Some(harness) = target_id.strip_prefix(REGISTRATION_TARGET_PREFIX) else {
        return Resolution::Unsupported;
    };
    let Some(preset) = agent_preset_by_id(harness).filter(|preset| preset.id == harness) else {
        return Resolution::Unsupported;
    };
    let spawn = SpawnEnv {
        inherited: host.inherited,
    };
    if quota::quota_probes_disabled_in(|key| spawn.effective(key)) {
        return Resolution::ConfigurationUnavailable;
    }
    let account = match preset.id.as_str() {
        // Every spawn removes the daemon's own CODEX_HOME.
        "codex" => match host.home.as_ref() {
            Some(home) => QuotaAccount::Codex(home.join(".codex")),
            None => return Resolution::ConfigurationUnavailable,
        },
        "grok" => {
            // The reader reads `<home>/.grok/auth.json`. An inherited token may
            // or may not reach the runtime (a sandboxed runtime drops it), so
            // it is not an account this reader can vouch for.
            if spawn.any_effective(&["GROK_CLI_OAUTH_TOKEN"]) {
                return Resolution::ConfigurationUnavailable;
            }
            match host.home.as_ref() {
                Some(home) => QuotaAccount::Grok(home.join(".grok")),
                None => return Resolution::ConfigurationUnavailable,
            }
        }
        "claude" => {
            // The reader asks a `claude` started without login overrides, so
            // Claude Code reads its own default login. Any token, API key,
            // gateway, or relocated config dir means the spawn may bill
            // another account.
            if spawn.any_effective(quota::claude::CLAUDE_LOGIN_OVERRIDE_KEYS) || host.home.is_none()
            {
                return Resolution::ConfigurationUnavailable;
            }
            QuotaAccount::ClaudeDefault
        }
        "cursor" => {
            // The reader prefers CURSOR_API_KEY / CURSOR_AUTH_TOKEN, then the
            // macOS login keychain item `cursor-access-token`, then CLI
            // auth.json under APPDATA/Cursor or ~/.cursor. Those are the
            // account a default registered spawn bills. It opens none of them
            // without the owner's grant on this machine (`read_account`).
            QuotaAccount::CursorDefault
        }
        // OpenCode 2.2.0 and later is asked through `opencode serve`, which
        // reads its own sign-in exactly as a spawn of it would; an earlier
        // release's stored Go key is read only under the owner's grant.
        "opencode" => QuotaAccount::OpenCodeDefault,
        // The reader resolves the key DeepSeek Harness would: its stored
        // credential file first, then the environment the spawn inherits.
        "deepseek" => QuotaAccount::DeepSeekDefault,
        "antigravity" => {
            if quota::antigravity::is_quota_probe_disabled_in(|key| spawn.effective(key))
                || spawn.any_effective(quota::antigravity::ANTIGRAVITY_LOGIN_OVERRIDE_KEYS)
                || host.home.is_none()
            {
                return Resolution::ConfigurationUnavailable;
            }
            QuotaAccount::AntigravityDefault
        }
        _ => return Resolution::Unsupported,
    };
    let (provider_tag, location) = account.digest_parts();
    let mut hasher = Sha256::new();
    for part in [target_id, provider_tag, location.as_str()] {
        hasher.update(part.as_bytes());
        hasher.update([0]);
    }
    Resolution::Account {
        account,
        digest: crate::lowercase_hex(&hasher.finalize()),
    }
}

async fn read_account(account: QuotaAccount, fresh: bool) -> Result<Option<LlmUsage>, NotGranted> {
    // Respect each reader's short success TTL: a probe is not a reason to
    // hammer the provider, and a cached reading keeps its observation time.
    // A fresh probe checks a refusal, which only a newer reading can answer;
    // the Hub sends one per target and joins concurrent askers to it.
    let (provider, account) = match account {
        QuotaAccount::Codex(home) => (Provider::Codex, Account::Home(home)),
        QuotaAccount::Grok(home) => (Provider::Grok, Account::Home(home)),
        QuotaAccount::ClaudeDefault => (Provider::Claude, Account::DefaultLogin),
        // Cursor has no official quota interface, and OpenCode before 2.2.0
        // none either: read under the owner's grant where one is needed.
        QuotaAccount::CursorDefault => return read_under_grant("cursor", fresh).await,
        QuotaAccount::OpenCodeDefault => return read_under_grant("opencode", fresh).await,
        QuotaAccount::DeepSeekDefault => (Provider::DeepSeek, Account::Process),
        QuotaAccount::AntigravityDefault => (Provider::Antigravity, Account::DefaultLogin),
    };
    Ok(quota::read(
        provider,
        ReadOptions {
            account,
            force: fresh,
        },
    )
    .await)
}

async fn read_under_grant(harness: &str, fresh: bool) -> Result<Option<LlmUsage>, NotGranted> {
    use xmatrix_cli_core::quota_access::{GrantedQuota, read_granted_quota};
    match read_granted_quota(harness, fresh, None).await {
        GrantedQuota::Usage(usage) => Ok(usage),
        GrantedQuota::ProbesOff => Ok(None),
        // An expired sign-in is not refreshed and nothing is asked: to the
        // Hub that is a read without a grant, so the last reading goes too.
        GrantedQuota::NotGranted | GrantedQuota::SignInExpired => Err(NotGranted),
    }
}

async fn probe_one_target_with<R, F, Fut>(
    target: &MachineQuotaProbeTarget,
    deadline: Instant,
    resolve: R,
    read: F,
) -> MachineQuotaProbeTargetResult
where
    R: Fn(&str) -> Resolution,
    F: FnOnce(QuotaAccount) -> Fut,
    Fut: std::future::Future<Output = Result<Option<LlmUsage>, NotGranted>>,
{
    if Instant::now() >= deadline {
        return unavailable(target, "timeout");
    }
    let (account, before) = match resolve(&target.target_id) {
        Resolution::Account { account, digest } => (account, digest),
        Resolution::Unsupported => return unavailable(target, "unsupported"),
        Resolution::ConfigurationUnavailable => {
            return unavailable(target, "configuration_unavailable");
        }
    };
    let target_deadline = deadline.min(Instant::now() + PROBE_TARGET_BUDGET);
    let usage = match read_with_budget(target_deadline, || read(account)).await {
        Ok(Ok(usage)) => usage,
        Ok(Err(NotGranted)) => return unavailable(target, NOT_GRANTED),
        Err(ReadOutcome::Timeout) => {
            eprintln!("Quota probe timeout for {}", target.target_id);
            return unavailable(target, "timeout");
        }
    };
    // Re-resolve after the read: a target whose configuration changed mid-read
    // must not report a reading taken under a different configuration.
    match resolve(&target.target_id) {
        Resolution::Account { digest, .. } if digest == before => {}
        _ => return unavailable(target, "configuration_unavailable"),
    }
    match usage {
        Some(usage) => observed_result(target, usage),
        None => unavailable(target, "provider_unavailable"),
    }
}

/// An `observed` result, or `provider_unavailable` when the reading cannot be
/// one: the Hub rejects the whole response for a single observed result
/// without a `provider_api` source, an observation time, or a usable window.
fn observed_result(
    target: &MachineQuotaProbeTarget,
    usage: LlmUsage,
) -> MachineQuotaProbeTargetResult {
    let probe_windows = |windows: Option<&[LlmQuotaUsage]>, scoped: bool| {
        windows
            .unwrap_or_default()
            .iter()
            .filter_map(|window| probe_window(window, scoped))
            .take(MAX_PROBE_WINDOWS)
            .collect::<Vec<_>>()
    };
    let quota_usages = probe_windows(usage.quota_usages.as_deref(), false);
    let scoped_quota_usages = usage
        .scoped_quota_usages
        .as_deref()
        .map(|windows| probe_windows(Some(windows), true));
    let mut result = MachineQuotaProbeTargetResult {
        target_id: target.target_id.clone(),
        configuration_digest: target.configuration_digest.clone(),
        status: "observed".to_string(),
        quota_source: usage.quota_source.clone(),
        quota_observed_at: usage.quota_observed_at.clone(),
        quota_usages,
        scoped_quota_usages,
        quota_account: usage.quota_account.clone(),
        reason: None,
    };
    let account_only = usage.quota_usages.as_deref().unwrap_or_default().is_empty()
        && (has_balance(&result) || positive_verdict(&result));
    if (!has_window(&result) && !account_only)
        || usage.quota_source.as_deref() != Some("provider_api")
        || usage.quota_observed_at.is_none()
    {
        result = unavailable(target, "provider_unavailable");
    }
    result
}

/// A window the Hub accepts, or `None`: a percent in 0..=100, and for a scoped
/// window a scope it can store. A bad label is dropped, not the window.
fn probe_window(window: &LlmQuotaUsage, scoped: bool) -> Option<MachineQuotaProbeWindow> {
    let percent = window
        .percent
        .filter(|percent| (0.0..=100.0).contains(percent))?;
    let scope = if scoped {
        Some(probe_text(window.scope.as_deref(), MAX_SCOPE_BYTES)?)
    } else {
        None
    };
    Some(MachineQuotaProbeWindow {
        percent,
        reset_at: window.reset_at.clone(),
        label: probe_text(window.label.as_deref(), MAX_WINDOW_LABEL_BYTES),
        scope,
    })
}

fn has_window(result: &MachineQuotaProbeTargetResult) -> bool {
    !result.quota_usages.is_empty()
        || result
            .scoped_quota_usages
            .as_ref()
            .is_some_and(|windows| !windows.is_empty())
}

fn positive_verdict(result: &MachineQuotaProbeTargetResult) -> bool {
    !has_balance(result)
        && result
            .quota_account
            .as_ref()
            .is_some_and(|account| account.allowed == Some(true))
}

fn exhausted_unitless_credits(result: &MachineQuotaProbeTargetResult) -> bool {
    !has_balance(result)
        && result.quota_account.as_ref().is_some_and(|account| {
            account.allowed == Some(false)
                && account.credits.as_ref().is_some_and(|credits| {
                    !credits.unlimited
                        && credits
                            .balance
                            .is_some_and(|amount| amount.is_finite() && amount <= 0.0)
                })
        })
}

fn valid_iso_currency(currency: &str) -> Option<String> {
    let trimmed = currency.trim();
    if trimmed.len() == 3 && trimmed.bytes().all(|b| b.is_ascii_alphabetic()) {
        Some(trimmed.to_ascii_uppercase())
    } else {
        None
    }
}

fn has_balance(result: &MachineQuotaProbeTargetResult) -> bool {
    result
        .quota_account
        .as_ref()
        .and_then(|account| account.credits.as_ref())
        .is_some_and(|credits| {
            credits
                .balance
                .is_some_and(|amount| amount.is_finite() && amount >= 0.0)
                && credits
                    .currency
                    .as_deref()
                    .is_some_and(|currency| valid_iso_currency(currency).is_some())
        })
}

/// The Hub rejects the whole response for one field it did not ask for, so
/// each optional part travels only when the probe asked for it, and a reading
/// left with nothing the Hub accepts becomes `provider_unavailable`.
fn accept_only_what_the_hub_asked(
    results: &mut [MachineQuotaProbeTargetResult],
    probe: &MachineQuotaProbeRequest,
) {
    for result in results {
        if !probe.window_labels {
            for window in &mut result.quota_usages {
                window.label = None;
            }
        }
        if !probe.scoped_quota_usages {
            result.scoped_quota_usages = None;
        }
        if !probe.quota_account {
            result.quota_account = None;
        } else if let Some(account) = result.quota_account.as_mut() {
            if !probe.reset_credits {
                account.reset_credits = None;
            }
            if let Some(credits) = account.credits.as_mut() {
                // Sanitize invalid balance/currency values before serialization so one
                // malformed target cannot cause the Hub to reject the entire probe batch.
                if credits
                    .balance
                    .is_some_and(|amount| !amount.is_finite() || amount < 0.0)
                {
                    credits.balance = None;
                }
                if !probe.account_balance || credits.balance.is_none() {
                    credits.currency = None;
                } else {
                    credits.currency = credits
                        .currency
                        .as_deref()
                        .and_then(valid_iso_currency);
                }
            }
        }
        // A Hub that did not ask about grants reads a missing grant as a
        // configuration this daemon cannot read under.
        if !probe.access_grants && result.reason.as_deref() == Some(NOT_GRANTED) {
            result.reason = Some("configuration_unavailable".to_string());
        }
        // Scoped windows alone stand only for a Hub that asked for them, and
        // a balance alone only for a Hub that asked for it.
        let account_only = if has_balance(result) {
            probe.account_balance
        } else {
            probe.account_verdict_only
                && (positive_verdict(result) || exhausted_unitless_credits(result))
        };
        if result.status == "observed" && !has_window(result) && !account_only {
            *result = unavailable(
                &MachineQuotaProbeTarget {
                    target_id: std::mem::take(&mut result.target_id),
                    configuration_digest: std::mem::take(&mut result.configuration_digest),
                },
                "provider_unavailable",
            );
        }
    }
}

/// Text the Hub accepts: trimmed, non-empty and short; anything else is
/// dropped rather than failing the whole reading.
fn probe_text(text: Option<&str>, max_bytes: usize) -> Option<String> {
    text.filter(|text| !text.is_empty() && text.trim() == *text && text.len() <= max_bytes)
        .map(str::to_string)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use xmatrix_cli_core::protocol::{LlmQuotaAccount, LlmQuotaCredits, LlmQuotaResetCredits};

    fn asking(parts: serde_json::Value) -> MachineQuotaProbeRequest {
        let mut probe = json!({
            "requestId": "quota:1",
            "connectionEpoch": 3,
            "targets": [{ "targetId": "registration:claude", "configurationDigest": "d" }]
        });
        probe
            .as_object_mut()
            .unwrap()
            .extend(parts.as_object().unwrap().clone());
        serde_json::from_value(probe).expect("probe")
    }

    fn target(target_id: &str, digest: &str) -> MachineQuotaProbeTarget {
        MachineQuotaProbeTarget {
            target_id: target_id.into(),
            configuration_digest: digest.into(),
        }
    }

    fn provider_usage(windows: Vec<LlmQuotaUsage>) -> LlmUsage {
        LlmUsage {
            quota_source: Some("provider_api".into()),
            quota_observed_at: Some("2026-09-21T18:00:00Z".into()),
            quota_usages: Some(windows),
            ..Default::default()
        }
    }

    fn claude_reading() -> LlmUsage {
        use crate::runtime_usage_limit::claude_test_window as w;
        LlmUsage {
            scoped_quota_usages: Some(vec![
                w(
                    "1w",
                    100.0,
                    "2026-11-19T17:59:59.768897+00:00",
                    Some("Fable"),
                ),
                w("1w", 100.0, "2026-11-19T18:00:00+00:00", Some(" padded ")),
            ]),
            ..provider_usage(vec![
                w("5h", 0.0, "2026-11-15T23:00:00.312470+00:00", None),
                w("1w", 55.0, "2026-11-19T17:59:59.768880+00:00", None),
            ])
        }
    }

    fn filter_wire(
        res: &MachineQuotaProbeTargetResult,
        flags: serde_json::Value,
    ) -> serde_json::Value {
        let mut v = vec![res.clone()];
        accept_only_what_the_hub_asked(&mut v, &asking(flags));
        serde_json::to_value(&v[0]).unwrap()
    }

    fn fixture_home() -> PathBuf {
        PathBuf::from("/fixture/home")
    }

    fn resolve_fixture(target_id: &str, inherited: &[(&str, &str)]) -> Resolution {
        let map: std::collections::BTreeMap<_, _> = inherited
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect();
        let env = |k: &str| map.get(k).cloned();
        resolve_target_on(
            target_id,
            &HostView {
                inherited: &env,
                home: Some(fixture_home()),
            },
        )
    }

    fn account_of(res: Resolution) -> QuotaAccount {
        match res {
            Resolution::Account { account, .. } => account,
            other => panic!("expected account, got {other:?}"),
        }
    }

    fn grok_usage(percent: f64) -> LlmUsage {
        let mut u = xmatrix_harness::quota::grok::grok_billing_usage_from_value(&json!({
            "config": {
                "currentPeriod": {"type": "BILLING_PERIOD_TYPE_WEEKLY", "end": "2026-09-30T00:00:00Z"},
                "creditUsagePercent": percent,
            }
        }))
        .unwrap();
        u.quota_observed_at = Some("2026-09-24T10:00:00Z".into());
        u
    }

    fn grok_account() -> Resolution {
        Resolution::Account {
            account: QuotaAccount::Grok(PathBuf::from("/fixture/home/.grok")),
            digest: "digest-grok".into(),
        }
    }

    #[test]
    fn accept_only_what_the_hub_asked_strips_currency_and_sanitizes_invalid_credits() {
        let balance_result =
            |target_id: &str, with_window: bool, balance: f64, currency: &str| {
                MachineQuotaProbeTargetResult {
                    target_id: target_id.to_string(),
                    configuration_digest: "d".to_string(),
                    status: "observed".to_string(),
                    reason: None,
                    quota_source: Some("provider_api".to_string()),
                    quota_observed_at: Some("2026-12-21T10:00:00Z".to_string()),
                    quota_usages: if with_window {
                        vec![MachineQuotaProbeWindow {
                            percent: 10.0,
                            reset_at: Some("2026-12-21T11:00:00Z".to_string()),
                            label: None,
                            scope: None,
                        }]
                    } else {
                        vec![]
                    },
                    scoped_quota_usages: None,
                    quota_account: Some(xmatrix_cli_core::protocol::LlmQuotaAccount {
                        allowed: Some(true),
                        credits: Some(xmatrix_cli_core::protocol::LlmQuotaCredits {
                            balance: Some(balance),
                            currency: Some(currency.to_string()),
                            unlimited: false,
                        }),
                        reset_credits: None,
                    }),
                }
            };
        let mut results = vec![balance_result("registration:codex", true, 12.5, "cny")];
        // Hub asked for quota_account but NOT account_balance: currency must be stripped
        // so the Hub does not reject the entire probe batch with QuotaProbeValidationError("credits").
        accept_only_what_the_hub_asked(
            &mut results,
            &asking(serde_json::json!({ "quotaAccount": true, "accountBalance": false })),
        );
        assert_eq!(
            results[0]
                .quota_account
                .as_ref()
                .and_then(|a| a.credits.as_ref())
                .and_then(|c| c.currency.as_deref()),
            None
        );

        // When Hub asks for account_balance, valid lowercase ISO currency is normalized to uppercase,
        // and invalid currency/negative balance is dropped instead of poisoning the batch.
        let mut results_asked = vec![
            balance_result("registration:a", false, 12.5, "cny"),
            balance_result("registration:b", false, -1.0, "yuan"),
        ];
        accept_only_what_the_hub_asked(
            &mut results_asked,
            &asking(serde_json::json!({ "quotaAccount": true, "accountBalance": true })),
        );
        assert_eq!(results_asked[0].status, "observed");
        assert_eq!(
            results_asked[0]
                .quota_account
                .as_ref()
                .and_then(|a| a.credits.as_ref())
                .and_then(|c| c.currency.as_deref()),
            Some("CNY")
        );
        assert_eq!(results_asked[1].status, "unavailable");
        assert_eq!(results_asked[1].reason.as_deref(), Some("provider_unavailable"));
    }

    #[tokio::test]
    async fn probe_caps_targets_and_echoes_digests() {
        assert_eq!(
            resolve_target("profile:does-not-exist:probe-test"),
            Resolution::Unsupported
        );
        let probe = MachineQuotaProbeRequest {
            request_id: "probe-1".into(),
            connection_epoch: 7,
            targets: (0..(MAX_PROBE_TARGETS + 5))
                .map(|i| target(&format!("profile:missing:{i}"), &format!("d{i}")))
                .collect(),
            window_labels: false,
            quota_account: false,
            fresh: false,
            account_balance: false,
            account_verdict_only: false,
            scoped_quota_usages: false,
            access_grants: false,
            reset_credits: false,
        };
        let MachineDaemonReport::MachineQuotaProbeResult {
            request_id,
            probe,
            relay_lease,
        } = execute_machine_quota_probe("cmd-1".into(), probe, None).await
        else {
            panic!("expected quota probe result");
        };
        assert_eq!(
            (
                request_id.as_str(),
                probe.request_id.as_str(),
                probe.connection_epoch
            ),
            ("cmd-1", "probe-1", 7)
        );
        assert!(relay_lease.is_none());
        assert_eq!(probe.results.len(), MAX_PROBE_TARGETS);
        for (i, r) in probe.results.iter().enumerate() {
            assert_eq!(r.target_id, format!("profile:missing:{i}"));
            assert_eq!(r.configuration_digest, format!("d{i}"));
            assert_eq!(r.status, "unavailable");
            assert_eq!(r.reason.as_deref(), Some("unsupported"));
            assert!(r.quota_source.is_none() && r.quota_usages.is_empty());
        }
    }

    #[test]
    fn observed_wire_mapping_sanitization_and_negotiation_contract() {
        // Malformed percent (>100) dropped; valid window preserved; unavailable stays minimal.
        let res = observed_result(
            &target("profile:codex", "digest-1"),
            provider_usage(vec![
                LlmQuotaUsage {
                    label: Some("1w".into()),
                    percent: Some(100.0),
                    reset_at: Some("1790423712".into()),
                    ..Default::default()
                },
                LlmQuotaUsage {
                    label: Some("bad".into()),
                    percent: Some(140.0),
                    ..Default::default()
                },
            ]),
        );
        let wire = serde_json::to_value(&res).unwrap();
        assert_eq!(wire["status"], "observed");
        assert_eq!(wire["quotaSource"], "provider_api");
        assert_eq!(wire["quotaObservedAt"], "2026-09-21T18:00:00Z");
        assert!(wire.get("providerApi").is_none());
        assert_eq!(res.quota_usages.len(), 1);
        assert_eq!(res.quota_usages[0].label.as_deref(), Some("1w"));

        let unavail =
            serde_json::to_value(unavailable(&target("profile:codex", "d"), "timeout")).unwrap();
        let mut keys: Vec<_> = unavail
            .as_object()
            .unwrap()
            .keys()
            .map(String::as_str)
            .collect();
        keys.sort_unstable();
        assert_eq!(
            keys,
            ["configurationDigest", "reason", "status", "targetId"]
        );

        // Request flag defaults & opt-ins parse cleanly.
        assert!(!asking(json!({})).window_labels && !asking(json!({})).fresh);
        assert!(asking(json!({ "windowLabels": true, "fresh": true, "quotaAccount": true })).fresh);

        // Window labels: padded/oversized dropped; stripped when Hub didn't ask.
        let labeled = observed_result(
            &target("registration:claude", "d"),
            provider_usage(vec![
                LlmQuotaUsage {
                    label: Some("5h".into()),
                    percent: Some(40.0),
                    ..Default::default()
                },
                LlmQuotaUsage {
                    label: Some(" padded ".into()),
                    percent: Some(10.0),
                    ..Default::default()
                },
                LlmQuotaUsage {
                    label: Some("x".repeat(MAX_WINDOW_LABEL_BYTES + 1)),
                    percent: Some(10.0),
                    ..Default::default()
                },
            ]),
        );
        let labels: Vec<_> = labeled
            .quota_usages
            .iter()
            .map(|w| w.label.as_deref())
            .collect();
        assert_eq!(labels, [Some("5h"), None, None]);
        assert!(
            filter_wire(&labeled, json!({}))["quotaUsages"][0]
                .get("label")
                .is_none()
        );

        // Windowless verdict with credits requires accountVerdictOnly negotiation.
        let verdict = observed_result(
            &target("registration:other", "d"),
            xmatrix_harness::quota::codex::codex_account_usage_from_response(&json!({
                "rateLimits": { "credits": { "hasCredits": true, "balance": "35" } }
            }))
            .unwrap(),
        );
        for (negotiated, expected) in [(false, "unavailable"), (true, "observed")] {
            let w = filter_wire(
                &verdict,
                json!({ "quotaAccount": true, "accountBalance": true, "accountVerdictOnly": negotiated }),
            );
            assert!(w.get("quotaUsages").is_none());
            assert_eq!(w["status"], expected);
        }

        // Balance-only reading needs quotaAccount + accountBalance; resetCredits needs resetCredits.
        let balance_only = observed_result(
            &target("registration:deepseek", "d"),
            LlmUsage {
                quota_source: Some("provider_api".into()),
                quota_observed_at: Some("2026-09-21T18:00:00Z".into()),
                quota_account: Some(LlmQuotaAccount {
                    allowed: Some(true),
                    credits: Some(LlmQuotaCredits {
                        balance: Some(12.34),
                        currency: Some("CNY".into()),
                        unlimited: false,
                    }),
                    reset_credits: None,
                }),
                ..Default::default()
            },
        );
        assert_eq!(
            filter_wire(
                &balance_only,
                json!({ "quotaAccount": true, "accountBalance": true })
            )["status"],
            "observed"
        );
        assert_eq!(
            filter_wire(&balance_only, json!({ "quotaAccount": true })),
            json!({ "targetId": "registration:deepseek", "configurationDigest": "d", "status": "unavailable", "reason": "provider_unavailable" })
        );

        let mut with_reset = provider_usage(vec![LlmQuotaUsage {
            percent: Some(100.0),
            ..Default::default()
        }]);
        with_reset.quota_account = Some(LlmQuotaAccount {
            allowed: Some(true),
            credits: None,
            reset_credits: Some(LlmQuotaResetCredits {
                available_count: 2,
                next_expires_at: Some("2026-12-20T00:00:00Z".into()),
            }),
        });
        let reset_res = observed_result(&target("registration:codex", "d"), with_reset);
        assert!(
            filter_wire(&reset_res, json!({ "quotaAccount": true }))["quotaAccount"]
                .get("resetCredits")
                .is_none()
        );
        assert!(
            filter_wire(&reset_res, json!({}))
                .get("quotaAccount")
                .is_none()
        );

        // Scoped windows & pool-only readings negotiate via scopedQuotaUsages.
        let claude = observed_result(&target("registration:claude", "d"), claude_reading());
        let w_scoped = filter_wire(
            &claude,
            json!({ "windowLabels": true, "scopedQuotaUsages": true }),
        );
        assert_eq!(w_scoped["quotaUsages"].as_array().unwrap().len(), 2);
        assert_eq!(
            w_scoped["scopedQuotaUsages"],
            json!([{ "percent": 100.0, "label": "1w", "scope": "Fable", "resetAt": "2026-11-19T17:59:59.768897+00:00" }])
        );
        assert!(
            filter_wire(&claude, json!({ "windowLabels": true }))
                .get("scopedQuotaUsages")
                .is_none()
        );

        let pools = observed_result(
            &target("registration:cursor", "d"),
            LlmUsage {
                quota_usages: None,
                scoped_quota_usages: Some(vec![LlmQuotaUsage {
                    label: Some("1mo".into()),
                    percent: Some(59.0),
                    scope: Some("Auto".into()),
                    ..Default::default()
                }]),
                ..provider_usage(Vec::new())
            },
        );
        assert_eq!(
            filter_wire(&pools, json!({ "scopedQuotaUsages": true }))["scopedQuotaUsages"][0]["scope"],
            "Auto"
        );
        assert_eq!(filter_wire(&pools, json!({}))["status"], "unavailable");
    }

    #[test]
    fn the_hub_payload_has_no_field_that_can_carry_a_credential() {
        let reading = LlmUsage {
            quota_account: Some(LlmQuotaAccount {
                allowed: Some(true),
                credits: Some(LlmQuotaCredits {
                    balance: Some(3.0),
                    currency: Some("USD".into()),
                    unlimited: true,
                }),
                reset_credits: Some(LlmQuotaResetCredits {
                    available_count: 2,
                    next_expires_at: Some("2026-12-20T00:00:00Z".into()),
                }),
            }),
            ..claude_reading()
        };
        let mut results = vec![observed_result(
            &target("registration:claude", "d"),
            reading,
        )];
        let probe = asking(json!({
            "windowLabels": true, "quotaAccount": true, "accountBalance": true,
            "scopedQuotaUsages": true, "resetCredits": true
        }));
        accept_only_what_the_hub_asked(&mut results, &probe);
        let report = MachineDaemonReport::MachineQuotaProbeResult {
            request_id: "cmd-1".into(),
            probe: MachineQuotaProbeResultProbe {
                request_id: probe.request_id,
                connection_epoch: probe.connection_epoch,
                results,
            },
            relay_lease: None,
        };
        fn paths(v: &serde_json::Value, at: String, out: &mut Vec<String>) {
            match v {
                serde_json::Value::Object(m) => {
                    for (k, c) in m {
                        let p = if at.is_empty() {
                            k.clone()
                        } else {
                            format!("{at}.{k}")
                        };
                        out.push(p.clone());
                        paths(c, p, out);
                    }
                }
                serde_json::Value::Array(items) => {
                    for i in items {
                        paths(i, format!("{at}[]"), out);
                    }
                }
                _ => {}
            }
        }
        let mut fields = Vec::new();
        paths(
            &serde_json::to_value(&report).unwrap(),
            String::new(),
            &mut fields,
        );
        fields.sort_unstable();
        fields.dedup();
        assert_eq!(
            fields,
            [
                "probe",
                "probe.connectionEpoch",
                "probe.requestId",
                "probe.results",
                "probe.results[].configurationDigest",
                "probe.results[].quotaAccount",
                "probe.results[].quotaAccount.allowed",
                "probe.results[].quotaAccount.credits",
                "probe.results[].quotaAccount.credits.balance",
                "probe.results[].quotaAccount.credits.currency",
                "probe.results[].quotaAccount.credits.unlimited",
                "probe.results[].quotaAccount.resetCredits",
                "probe.results[].quotaAccount.resetCredits.availableCount",
                "probe.results[].quotaAccount.resetCredits.nextExpiresAt",
                "probe.results[].quotaObservedAt",
                "probe.results[].quotaSource",
                "probe.results[].quotaUsages",
                "probe.results[].quotaUsages[].label",
                "probe.results[].quotaUsages[].percent",
                "probe.results[].quotaUsages[].resetAt",
                "probe.results[].scopedQuotaUsages",
                "probe.results[].scopedQuotaUsages[].label",
                "probe.results[].scopedQuotaUsages[].percent",
                "probe.results[].scopedQuotaUsages[].resetAt",
                "probe.results[].scopedQuotaUsages[].scope",
                "probe.results[].status",
                "probe.results[].targetId",
                "requestId",
                "type",
            ]
        );
    }

    #[test]
    fn target_resolution_rules_and_opt_outs() {
        for bad in [
            "profile:grok",
            "",
            "registration:kimi",
            "registration:custom",
            "registration:not-a-harness",
            "registration:Grok",
            "registration:",
        ] {
            assert_eq!(
                resolve_fixture(bad, &[("GROK_HOME", "/fixture/daemon-grok")]),
                Resolution::Unsupported,
                "{bad}"
            );
        }

        let cases: &[(&str, &[(&str, &str)], QuotaAccount)] = &[
            (
                "registration:grok",
                &[],
                QuotaAccount::Grok(fixture_home().join(".grok")),
            ),
            (
                "registration:grok",
                &[("GROK_HOME", "/fixture/daemon-grok")],
                QuotaAccount::Grok(fixture_home().join(".grok")),
            ),
            ("registration:claude", &[], QuotaAccount::ClaudeDefault),
            (
                "registration:claude",
                &[("ANTHROPIC_API_KEY", "fixture-daemon-key")],
                QuotaAccount::ClaudeDefault,
            ),
            ("registration:cursor", &[], QuotaAccount::CursorDefault),
            (
                "registration:cursor",
                &[("CURSOR_API_KEY", "fixture-key")],
                QuotaAccount::CursorDefault,
            ),
            (
                "registration:antigravity",
                &[],
                QuotaAccount::AntigravityDefault,
            ),
            (
                "registration:antigravity",
                &[("XMATRIX_DISABLE_ANTIGRAVITY_QUOTA_PROBE", "0")],
                QuotaAccount::AntigravityDefault,
            ),
            (
                "registration:codex",
                &[("CODEX_HOME", "/fixture/daemon-codex")],
                QuotaAccount::Codex(fixture_home().join(".codex")),
            ),
        ];
        for (tgt, env, expected) in cases {
            assert_eq!(
                &account_of(resolve_fixture(tgt, env)),
                expected,
                "{tgt} {env:?}"
            );
        }

        let blocked: &[(&str, (&str, &str))] = &[
            ("registration:grok", ("GROK_CLI_OAUTH_TOKEN", "tok")),
            (
                "registration:claude",
                ("CLAUDE_CONFIG_DIR", "/fixture/claude"),
            ),
            ("registration:claude", ("CLAUDE_CODE_OAUTH_TOKEN", "tok")),
            ("registration:antigravity", ("JETSKI_OAUTH_TOKEN", "tok")),
            (
                "registration:antigravity",
                ("ANTIGRAVITY_APP_DATA_DIR", "/fixture/agy"),
            ),
            ("registration:antigravity", ("GEMINI_API_KEY", "k")),
            ("registration:antigravity", ("GOOGLE_API_KEY", "k")),
            ("registration:antigravity", ("AGY_ADC_AUTH", "1")),
            (
                "registration:antigravity",
                ("XMATRIX_DISABLE_ANTIGRAVITY_QUOTA_PROBE", "1"),
            ),
            (
                "registration:antigravity",
                ("XMATRIX_DISABLE_ANTIGRAVITY_QUOTA_PROBE", "true"),
            ),
        ];
        for (tgt, env) in blocked {
            assert_eq!(
                resolve_fixture(tgt, &[*env]),
                Resolution::ConfigurationUnavailable,
                "{tgt} {env:?}"
            );
        }

        for tgt in [
            "registration:claude",
            "registration:codex",
            "registration:cursor",
            "registration:grok",
            "registration:opencode",
            "registration:deepseek",
            "registration:antigravity",
        ] {
            assert_eq!(
                resolve_fixture(tgt, &[("XMATRIX_DISABLE_QUOTA_PROBES", "1")]),
                Resolution::ConfigurationUnavailable,
                "{tgt}"
            );
        }

        let digest = |t: &str| match resolve_fixture(t, &[]) {
            Resolution::Account { digest, .. } => digest,
            other => panic!("expected account, got {other:?}"),
        };
        assert_eq!(digest("registration:grok"), digest("registration:grok"));
        assert_ne!(digest("registration:grok"), digest("registration:codex"));
    }

    #[tokio::test]
    async fn probe_execution_outcomes_and_budget_enforcement() {
        let now = Instant::now();
        assert!(matches!(
            read_with_budget(now + Duration::from_millis(40), || async {
                tokio::time::sleep(Duration::from_millis(300)).await;
                None::<LlmUsage>
            })
            .await,
            Err(ReadOutcome::Timeout)
        ));
        assert!(matches!(
            read_with_budget(now - Duration::from_millis(1), || async {
                None::<LlmUsage>
            })
            .await,
            Err(ReadOutcome::Timeout)
        ));
        assert!(matches!(
            read_with_budget(now + Duration::from_secs(5), || async { None::<LlmUsage> }).await,
            Ok(None)
        ));

        let far = Instant::now() + Duration::from_secs(5);
        // Observed grok reading.
        let res = probe_one_target_with(
            &target("registration:grok", "server-digest"),
            far,
            |_| grok_account(),
            |acct| async move {
                assert_eq!(
                    acct,
                    QuotaAccount::Grok(PathBuf::from("/fixture/home/.grok"))
                );
                Ok(Some(grok_usage(100.0)))
            },
        )
        .await;
        assert_eq!(
            (
                res.status.as_str(),
                res.target_id.as_str(),
                res.configuration_digest.as_str()
            ),
            ("observed", "registration:grok", "server-digest")
        );
        assert_eq!(res.quota_usages[0].percent, 100.0);
        assert_eq!(
            res.quota_usages[0].reset_at.as_deref(),
            Some("2026-09-30T00:00:00Z")
        );

        // Unresolved targets never invoke reader.
        for (resolution, reason) in [
            (Resolution::Unsupported, "unsupported"),
            (
                Resolution::ConfigurationUnavailable,
                "configuration_unavailable",
            ),
        ] {
            let cell = std::cell::Cell::new(Some(resolution));
            let r = probe_one_target_with(
                &target("registration:x", "d"),
                far,
                |_| cell.take().unwrap(),
                |_| async { panic!("unresolved target must not read") },
            )
            .await;
            assert_eq!(
                (r.status.as_str(), r.reason.as_deref()),
                ("unavailable", Some(reason))
            );
        }

        // Mid-read config change discards reading.
        let calls = std::cell::Cell::new(0);
        let changed = probe_one_target_with(
            &target("registration:grok", "d"),
            far,
            |_| {
                calls.set(calls.get() + 1);
                if calls.get() == 1 {
                    grok_account()
                } else {
                    Resolution::Account {
                        account: QuotaAccount::Grok(PathBuf::from("/fixture/other/.grok")),
                        digest: "other".into(),
                    }
                }
            },
            |_| async { Ok(Some(grok_usage(10.0))) },
        )
        .await;
        assert_eq!(changed.reason.as_deref(), Some("configuration_unavailable"));

        // Readings Hub would reject map to provider_unavailable.
        let mut unstamped = grok_usage(50.0);
        unstamped.quota_observed_at = None;
        let mut out_of_range = grok_usage(50.0);
        out_of_range.quota_usages.as_mut().unwrap()[0].percent = Some(140.0);
        let mut other_source = grok_usage(50.0);
        other_source.quota_source = Some("session".into());
        for usage in [unstamped, out_of_range, other_source] {
            let r = probe_one_target_with(
                &target("registration:grok", "d"),
                far,
                |_| grok_account(),
                |_| async move { Ok(Some(usage)) },
            )
            .await;
            assert_eq!(
                (r.status.as_str(), r.reason.as_deref()),
                ("unavailable", Some("provider_unavailable"))
            );
        }
    }

    #[tokio::test(start_paused = true)]
    async fn per_target_budget_and_concurrent_target_probing() {
        let deadline = Instant::now() + PROBE_TOTAL_BUDGET;
        let started = Instant::now();
        let timed_out = tokio::time::timeout(
            PROBE_TARGET_BUDGET + Duration::from_secs(2),
            probe_one_target_with(
                &target("registration:grok", "d"),
                deadline,
                |_| grok_account(),
                |_| std::future::pending(),
            ),
        )
        .await
        .expect("per-target budget ends read");
        assert_eq!(timed_out.reason.as_deref(), Some("timeout"));
        assert!(started.elapsed() < PROBE_TOTAL_BUDGET);

        let deadline = Instant::now() + PROBE_TOTAL_BUDGET;
        let started = Instant::now();
        let targets = vec![
            target("registration:antigravity", "d1"),
            target("registration:codex", "d2"),
            target("registration:grok", "d3"),
        ];
        let results = probe_targets_with(
            &targets,
            deadline,
            |_| grok_account(),
            |_| async {
                tokio::time::sleep(Duration::from_secs(8)).await;
                Ok(Some(grok_usage(25.0)))
            },
        )
        .await;
        assert_eq!(results.len(), 3);
        assert!(results.iter().all(|r| r.status == "observed"));
        assert!(started.elapsed() < Duration::from_secs(10));
    }
}
