//! Account-quota probes: what each provider says this login has left.
//!
//! Every reader returns `Option<LlmUsage>` whose quota facts carry
//! `quota_source = "provider_api"` and a `quota_observed_at` stamp, or `None`
//! when the provider has no usable answer. A reader never invents a reading:
//! a missing credential, transport failure, HTTP error, or unrecognised body is
//! `None`, remembered briefly so a flapping provider is not hammered.
//!
//! [`read`] is the single entrypoint; the per-provider modules also expose
//! their readers and pure `*_from_value` parsers for callers that already hold
//! a provider payload.

use std::path::PathBuf;

use crate::usage::LlmUsage;

pub mod antigravity;
mod cache;
pub mod claude;
mod cli;
pub mod codex;
pub mod cursor;
pub mod deepseek;
pub mod grant;
pub mod grok;

pub use cli::{CliVersion, parse_cli_semver};
pub use grant::{GrantedRead, SignInReadGrant};
pub mod opencode;
pub mod windows;
pub mod zai;

/// Global opt-out environment variable that disables all local provider quota
/// probes (both daemon pre-launch probes and live session polling) so xMatrix
/// does not read local provider credential stores or query provider usage APIs.
pub const QUOTA_PROBES_DISABLE_ENV: &str = "XMATRIX_DISABLE_QUOTA_PROBES";

/// Whether `value` turns on a boolean disable flag (`1`, `true`, `yes`, `on`).
pub fn is_flag_enabled_value(value: Option<&str>) -> bool {
    value.is_some_and(|raw| {
        matches!(
            raw.trim().to_ascii_lowercase().as_str(),
            "1" | "true" | "yes" | "on"
        )
    })
}

/// Whether all provider quota probes are disabled in the given environment view.
pub fn quota_probes_disabled_in(env: impl Fn(&str) -> Option<String>) -> bool {
    is_flag_enabled_value(env(QUOTA_PROBES_DISABLE_ENV).as_deref())
}

/// Whether all provider quota probes are disabled in the current process
/// environment (`XMATRIX_DISABLE_QUOTA_PROBES`).
pub fn quota_probes_disabled() -> bool {
    quota_probes_disabled_in(|key| std::env::var(key).ok())
}

pub(crate) fn provider_usage(
    quota_usages: Option<Vec<crate::usage::LlmQuotaUsage>>,
    scoped_quota_usages: Option<Vec<crate::usage::LlmQuotaUsage>>,
    quota_account: Option<crate::usage::LlmQuotaAccount>,
) -> LlmUsage {
    LlmUsage {
        quota_source: Some("provider_api".to_string()),
        quota_observed_at: observed_now(),
        quota_usages,
        scoped_quota_usages,
        quota_account,
        ..LlmUsage::default()
    }
}

pub(crate) fn observed_provider_quotas(
    quotas: Vec<crate::usage::LlmQuotaUsage>,
) -> Option<LlmUsage> {
    let mut windows = None;
    windows::append_quota_usages(&mut windows, quotas);
    let usage = provider_usage(Some(windows?), None, None);
    crate::usage::has_llm_usage(&usage).then_some(usage)
}

/// Format Unix seconds as RFC 3339 UTC.
pub(crate) fn rfc3339_from_unix_secs(secs: i64) -> Option<String> {
    time::OffsetDateTime::from_unix_timestamp(secs)
        .ok()?
        .format(&time::format_description::well_known::Rfc3339)
        .ok()
}

/// Format Unix milliseconds as RFC 3339 UTC.
pub(crate) fn rfc3339_from_unix_millis(millis: i64) -> Option<String> {
    time::OffsetDateTime::from_unix_timestamp_nanos(i128::from(millis) * 1_000_000)
        .ok()?
        .format(&time::format_description::well_known::Rfc3339)
        .ok()
}

/// A provider whose account quota this crate can read.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Provider {
    /// Google Antigravity (`agy`) Gemini and Claude/GPT model pools.
    Antigravity,
    /// Claude Code / Claude.ai subscription 5h and 1w windows, asked of
    /// Claude Code (`get_usage`).
    Claude,
    /// Codex ChatGPT subscription windows (app-server `account/rateLimits/read`).
    Codex,
    /// Cursor Agent billing-cycle and Auto/API buckets.
    Cursor,
    /// DeepSeek prepaid API balance (an amount, not a window).
    DeepSeek,
    /// Grok Build credits (weekly or monthly).
    Grok,
    /// OpenCode Go 5h/1w/1mo windows, asked of `opencode serve`.
    OpenCode,
    /// Z.ai / Zhipu coding-plan windows.
    Zai,
}

/// Which login a read is bound to.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Account {
    /// The login the current process environment resolves (explicit token
    /// variables first, then the provider CLI's default files). Supported by
    /// every provider.
    Process,
    /// The login stored in one explicit provider config home (`CODEX_HOME`,
    /// a Grok home). Never consults the process environment, so a pre-launch
    /// probe reads exactly the account a spawn with that home would bill.
    /// Supported by [`Provider::Codex`] and [`Provider::Grok`].
    Home(PathBuf),
    /// The provider CLI's default login, ignoring token/config overrides in
    /// the environment. Supported by [`Provider::Antigravity`],
    /// [`Provider::Claude`] (a `claude` started without them), and
    /// [`Provider::Cursor`].
    DefaultLogin,
}

/// How to read one provider's quota.
#[derive(Clone, Debug)]
pub struct ReadOptions {
    pub account: Account,
    /// Bypass the success/error TTL cache and ask the provider now.
    pub force: bool,
}

/// Drop cached provider quota readings for `preset_id` after its sign-in
/// changed (signing in again or signing out) so a new account never inherits
/// the previous account's cached snapshot.
pub async fn invalidate_quota_cache(preset_id: &str) {
    match preset_id {
        "antigravity" => antigravity::invalidate_antigravity_quota_cache(),
        "claude" => claude::invalidate_claude_quota_cache(),
        "codex" => codex::invalidate_codex_quota_cache(),
        "cursor" => cache::account_meter_cache(cache::AccountMeter::Cursor).clear(),
        "deepseek" => deepseek::invalidate_deepseek_quota_cache(),
        "grok" => grok::invalidate_grok_quota_cache(),
        "opencode" => opencode::invalidate_opencode_quota_cache(),
        _ => {}
    }
}

/// Read one provider's account quota.
///
/// Returns `None` when the provider has no reading for that account, when
/// the provider does not support the requested [`Account`] binding, or when
/// the provider is read only under a grant (Cursor, read through
/// [`read_granted`]). OpenCode is read here only through its official
/// interface; [`read_granted`] also reads it on a release without one.
pub async fn read(provider: Provider, options: ReadOptions) -> Option<LlmUsage> {
    if quota_probes_disabled() {
        return None;
    }
    let force = options.force;
    match (provider, options.account) {
        (Provider::Antigravity, Account::Process) => {
            antigravity::read_antigravity_quota_usage(force).await
        }
        (Provider::Antigravity, Account::DefaultLogin) => {
            antigravity::read_antigravity_quota_usage_for_default_account(force).await
        }
        (Provider::Claude, Account::Process) => claude::read_claude_usage(force, true).await,
        (Provider::Claude, Account::DefaultLogin) => {
            claude::read_claude_usage_for_default_account(force).await
        }
        (Provider::Codex, Account::Process) => codex::read_codex_account_usage(None, force).await,
        (Provider::Codex, Account::Home(home)) => {
            codex::read_codex_account_usage(Some(&home), force).await
        }
        // Read only under a grant: see [`read_granted`].
        (Provider::Cursor, _) => None,
        (Provider::DeepSeek, Account::Process) => deepseek::read_deepseek_balance(force).await,
        (Provider::Grok, Account::Process) => grok::read_grok_build_billing_usage(force).await,
        (Provider::Grok, Account::Home(home)) => {
            grok::read_grok_build_billing_usage_for_home(&home, force).await
        }
        (Provider::OpenCode, Account::Process) => opencode::read_opencode_go_usage(force).await,
        (Provider::Zai, Account::Process) => zai::read_zai_coding_plan_quota_usage(force).await,
        _ => None,
    }
}

/// Read one provider's account quota under the owner's grant to read its
/// local sign-in, for the harness running `model` when known. A provider
/// that needs no grant ignores it; one that does opens no credential source
/// without it ([`GrantedRead::Closed`]).
pub async fn read_granted(
    provider: Provider,
    options: ReadOptions,
    model: Option<&str>,
    grant: Option<&SignInReadGrant>,
) -> GrantedRead {
    match provider {
        Provider::Cursor => cursor::read_cursor_period_usage(options.force, grant).await,
        Provider::OpenCode => {
            opencode::read_opencode_usage_granted(options.force, model, grant).await
        }
        _ => GrantedRead::Read {
            usage: read(provider, options).await,
            bound: None,
        },
    }
}

impl Provider {
    /// Whether this provider's quota may be read from the harness's own local
    /// sign-in, and then only under a grant: always for Cursor, which has no
    /// official quota interface, and for OpenCode releases before its
    /// usage-limits route ([`Provider::needs_sign_in_grant_at`]).
    pub fn takes_sign_in_read_grant(self) -> bool {
        matches!(self, Provider::Cursor | Provider::OpenCode)
    }

    /// Whether, with the harness at `version` (when known), its quota is
    /// read only under a grant.
    pub fn needs_sign_in_grant_at(self, version: Option<CliVersion>) -> bool {
        match self {
            Provider::Cursor => true,
            Provider::OpenCode => opencode::needs_sign_in_grant(version),
            _ => false,
        }
    }
}

/// The current instant as RFC 3339, the `quota_observed_at` stamp.
fn observed_now() -> Option<String> {
    time::OffsetDateTime::now_utc()
        .format(&time::format_description::well_known::Rfc3339)
        .ok()
}

#[cfg(test)]
pub(crate) fn read_fixture_http_request(
    listener: &std::net::TcpListener,
    missing_request: &str,
) -> (std::net::TcpStream, String) {
    use std::io::Read;
    use std::time::{Duration, Instant};
    let deadline = Instant::now() + Duration::from_secs(10);
    let mut stream = loop {
        match listener.accept() {
            Ok((stream, _)) => break stream,
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                assert!(Instant::now() < deadline, "{missing_request}");
                std::thread::sleep(Duration::from_millis(5));
            }
            Err(e) => panic!("accept: {e}"),
        }
    };
    stream.set_nonblocking(false).unwrap();
    stream
        .set_read_timeout(Some(Duration::from_secs(5)))
        .unwrap();
    let mut req = Vec::new();
    while !req.ends_with(b"\r\n\r\n") {
        let mut byte = [0];
        assert_eq!(stream.read(&mut byte).unwrap(), 1);
        req.push(byte[0]);
        assert!(req.len() < 8192);
    }
    let headers = String::from_utf8(req).unwrap().to_ascii_lowercase();
    if let Some(len) = headers.lines().find_map(|l| {
        l.strip_prefix("content-length:")?
            .trim()
            .parse::<usize>()
            .ok()
    }) {
        assert!(len <= 65_536);
        let mut body = vec![0u8; len];
        stream.read_exact(&mut body).unwrap();
    }
    (stream, headers)
}

#[cfg(test)]
fn assert_reading_holds_nothing_of_the_login(
    usage: &LlmUsage,
    home: &std::path::Path,
    file_values: &[&str],
) {
    use sha2::Digest;
    let raw = std::fs::read_to_string(home.join("auth.json")).unwrap();
    let fp = crate::host::lowercase_hex(&sha2::Sha256::digest(raw.as_bytes()));
    let home = home.to_string_lossy();
    let wire = serde_json::to_string(usage).unwrap();
    for needle in file_values
        .iter()
        .copied()
        .chain([fp.as_str(), home.as_ref()])
    {
        assert!(!wire.contains(needle), "{needle} leaked into {wire}");
    }
}

#[cfg(all(test, unix))]
pub(crate) fn write_test_executable(path: &std::path::Path, script: &str) {
    use std::os::unix::fs::PermissionsExt;
    std::fs::write(path, script).unwrap();
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o755)).unwrap();
}

#[cfg(test)]
pub(crate) struct TestTempDir(PathBuf);

#[cfg(test)]
impl TestTempDir {
    pub(crate) fn new(prefix: &str, name: &str) -> Self {
        use std::sync::atomic::{AtomicU64, Ordering};
        static NEXT: AtomicU64 = AtomicU64::new(0);
        let n = NEXT.fetch_add(1, Ordering::Relaxed);
        let dir =
            std::env::temp_dir().join(format!("xm-{prefix}-{name}-{}-{n}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        Self(dir)
    }
}

#[cfg(test)]
impl std::ops::Deref for TestTempDir {
    type Target = std::path::Path;
    fn deref(&self) -> &Self::Target {
        &self.0
    }
}

#[cfg(test)]
impl AsRef<std::path::Path> for TestTempDir {
    fn as_ref(&self) -> &std::path::Path {
        &self.0
    }
}

#[cfg(test)]
impl Drop for TestTempDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

#[cfg(all(test, unix))]
pub(crate) fn read_beside_fifos<T: Send + 'static>(
    paths: &[PathBuf],
    read: impl std::future::Future<Output = T> + Send + 'static,
) -> T {
    for path in paths {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        assert!(
            std::process::Command::new("mkfifo")
                .arg(path)
                .status()
                .unwrap()
                .success()
        );
    }
    let (done, finished) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let rt = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        let _ = done.send(rt.block_on(read));
    });
    finished
        .recv_timeout(std::time::Duration::from_secs(20))
        .expect("opened credential FIFO")
}

#[cfg(test)]
pub(crate) fn serve_http_json(
    path: &str,
    responses: Vec<(Option<String>, serde_json::Value)>,
) -> (String, std::thread::JoinHandle<Vec<String>>) {
    use std::io::Write;
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    listener.set_nonblocking(true).unwrap();
    let endpoint = format!("http://{}{path}", listener.local_addr().unwrap());
    let server = std::thread::spawn(move || {
        let mut seen = Vec::with_capacity(responses.len());
        for (expected_header, payload) in responses {
            let (mut stream, headers) =
                read_fixture_http_request(&listener, "missing HTTP request");
            if let Some(needle) = expected_header {
                assert!(headers.contains(&needle), "missing {needle:?} in {headers}");
            }
            let body = payload.to_string();
            let resp = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            );
            stream.write_all(resp.as_bytes()).unwrap();
            seen.push(headers);
        }
        seen
    });
    (endpoint, server)
}

#[cfg(test)]
pub(crate) fn check_quotas(
    qs: &[crate::usage::LlmQuotaUsage],
    want: &[(Option<&str>, Option<&str>, f64, Option<&str>)],
) {
    assert_eq!(qs.len(), want.len());
    for (q, &(scope, label, pct, reset)) in qs.iter().zip(want) {
        assert_eq!(q.scope.as_deref(), scope);
        assert_eq!(q.label.as_deref(), label);
        assert!(
            (q.percent.unwrap() - pct).abs() < 1e-6,
            "want {pct}, got {:?}",
            q.percent
        );
        if let Some(r) = reset {
            assert_eq!(q.reset_at.as_deref(), Some(r));
        }
    }
}

#[cfg(test)]
fn assert_provider_window_labels(
    usage: LlmUsage,
    labels: &[&str],
) -> Vec<crate::usage::LlmQuotaUsage> {
    assert_eq!(usage.quota_source.as_deref(), Some("provider_api"));
    let quotas = usage.quota_usages.unwrap();
    assert_eq!(quotas.len(), labels.len());
    for (quota, label) in quotas.iter().zip(labels) {
        assert_eq!(quota.label.as_deref(), Some(*label));
    }
    quotas
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn global_quota_probe_opt_out_flag_parses_truthy_and_falsy_values() {
        for (val, exp) in [
            (Some("1"), true),
            (Some("true"), true),
            (Some("TRUE"), true),
            (Some("yes"), true),
            (Some("On"), true),
            (Some("  1  "), true),
            (Some(""), false),
            (Some("0"), false),
            (Some("false"), false),
            (Some("no"), false),
            (Some("off"), false),
            (None, false),
        ] {
            let env = |k: &str| {
                (k == QUOTA_PROBES_DISABLE_ENV)
                    .then(|| val.map(str::to_string))
                    .flatten()
            };
            assert_eq!(quota_probes_disabled_in(env), exp, "{val:?}");
            assert_eq!(
                antigravity::is_quota_probe_disabled_value(val),
                exp,
                "{val:?}"
            );
            if exp {
                assert!(antigravity::is_quota_probe_disabled_in(env), "{val:?}");
            }
        }
    }

    #[tokio::test]
    async fn unsupported_account_bindings_read_nothing() {
        let home = std::env::temp_dir().join("xmatrix-harness-unsupported-home");
        for p in [
            Provider::Antigravity,
            Provider::Claude,
            Provider::Cursor,
            Provider::OpenCode,
            Provider::Zai,
        ] {
            assert!(
                read(
                    p,
                    ReadOptions {
                        account: Account::Home(home.clone()),
                        force: true
                    }
                )
                .await
                .is_none()
            );
        }
        for p in [
            Provider::Codex,
            Provider::Grok,
            Provider::OpenCode,
            Provider::Zai,
        ] {
            assert!(
                read(
                    p,
                    ReadOptions {
                        account: Account::DefaultLogin,
                        force: true
                    }
                )
                .await
                .is_none()
            );
        }
    }

    #[test]
    fn live_e2e_codex_and_grok_quota_readers() {
        if std::env::var("XMATRIX_LIVE_QUOTA_E2E").ok().as_deref() != Some("1") {
            return;
        }
        let rt = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        let codex = rt
            .block_on(codex::read_codex_account_usage(None, true))
            .unwrap();
        let grok = rt
            .block_on(grok::read_grok_build_billing_usage(true))
            .unwrap();
        assert!(
            codex
                .quota_usages
                .unwrap()
                .iter()
                .any(|q| matches!(q.label.as_deref(), Some("1w" | "5h")) && q.percent.is_some())
        );
        assert!(
            grok.quota_usages
                .unwrap()
                .iter()
                .any(|q| matches!(q.label.as_deref(), Some("1mo" | "1w")) && q.percent.is_some())
        );
    }
}
