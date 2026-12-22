//! The owner's per-machine, per-harness permission for xMatrix to read a
//! harness's local sign-in to show its quota (`xmatrix config quotaAccess`).
//!
//! Some harnesses (Cursor, and OpenCode before 2.2.0) have no official quota
//! interface: the only way to learn their quota is to read the sign-in they
//! stored for themselves. That
//! sign-in is the harness's, not a permission for xMatrix, so it is read only
//! under an explicit grant kept here, in this machine's CLI config. The grant
//! is off by default and separate from `quotaProbes`: that switch is on by
//! default and covers every provider, so it never counts as this grant, but it
//! still wins: with `quotaProbes off` (or `XMATRIX_DISABLE_QUOTA_PROBES=1`)
//! nothing is read even under a grant.
//!
//! A grant is bound to the sign-in it is first read with (a local-only keyed
//! fingerprint, see `xmatrix_harness::quota::grant`). Another account or
//! credential voids it, and with it the last reading.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Mutex;

use serde::Serialize;
use xmatrix_harness::quota::{self, Account, GrantedRead, Provider, ReadOptions, SignInReadGrant};

use crate::config::{self, CliConfig};
use crate::error::{CliError, Result};
use crate::protocol::LlmUsage;

/// Harnesses whose quota may be read only under a grant, by preset id:
/// Cursor always, OpenCode on a release before its usage-limits route.
const GRANT_HARNESSES: &[(&str, Provider)] = &[
    ("cursor", Provider::Cursor),
    ("opencode", Provider::OpenCode),
];

/// The provider a harness's quota is read from, when it may be read only
/// under a grant.
pub fn quota_access_provider(harness: &str) -> Option<Provider> {
    GRANT_HARNESSES
        .iter()
        .find(|(id, _)| *id == harness)
        .map(|(_, provider)| *provider)
        .filter(|provider| provider.takes_sign_in_read_grant())
}

/// Every harness whose quota may be read only under a grant.
pub fn quota_access_harnesses() -> impl Iterator<Item = &'static str> {
    GRANT_HARNESSES
        .iter()
        .filter(|(_, provider)| provider.takes_sign_in_read_grant())
        .map(|(id, _)| *id)
}

/// Whether `harness` at the release its inventory reports (`version`, when
/// known) is read only under a grant, so its grant state is worth showing.
pub fn quota_access_applies(harness: &str, version: Option<&str>) -> bool {
    quota_access_provider(harness).is_some_and(|provider| {
        provider.needs_sign_in_grant_at(version.and_then(quota::parse_cli_semver))
    })
}

/// Harnesses whose last read under a grant found their sign-in expired.
static SIGN_IN_EXPIRED: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());

/// Whether the last read of `harness` under a grant in this process found its
/// sign-in expired: its quota is unknown until the harness signs in again.
pub fn sign_in_expired(harness: &str) -> bool {
    SIGN_IN_EXPIRED
        .lock()
        .is_ok_and(|expired| expired.contains(harness))
}

fn note_sign_in_expired(harness: &str, expired: bool) {
    if let Ok(mut set) = SIGN_IN_EXPIRED.lock() {
        if expired {
            set.insert(harness.to_string());
        } else {
            set.remove(harness);
        }
    }
}

/// Whether xMatrix may read a harness's sign-in on this machine now. Its
/// serialized form is the `quotaAccess` the daemon reports for that harness.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum QuotaAccess {
    Granted,
    NotGranted,
    /// Granted or not, every quota probe is switched off on this machine.
    ProbesOff,
}

impl QuotaAccess {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Granted => "granted",
            Self::NotGranted => "not_granted",
            Self::ProbesOff => "probes_off",
        }
    }
}

/// The grant a read may use, or why there is none.
fn usable_grant(
    config: &CliConfig,
    env: impl Fn(&str) -> Option<String>,
    harness: &str,
) -> std::result::Result<SignInReadGrant, QuotaAccess> {
    if config::quota_probes_disabled_with(config, env) {
        return Err(QuotaAccess::ProbesOff);
    }
    quota_access_provider(harness)
        .and_then(|_| config.quota_access.get(harness).cloned())
        .ok_or(QuotaAccess::NotGranted)
}

pub fn quota_access_with(
    config: &CliConfig,
    env: impl Fn(&str) -> Option<String>,
    harness: &str,
) -> QuotaAccess {
    match usable_grant(config, env, harness) {
        Ok(_) => QuotaAccess::Granted,
        Err(state) => state,
    }
}

/// This machine's current answer for `harness`.
pub fn quota_access(harness: &str) -> QuotaAccess {
    quota_access_with(
        &config::load_config_sync(),
        |key| crate::run_env::var(key).ok(),
        harness,
    )
}

/// Grant (`on`) or revoke (`off`) reading `harness`'s sign-in. Granting again
/// keeps the existing grant and its binding; revoking takes effect at the next
/// read, which every reader makes from this file.
pub async fn set_quota_access(harness: &str, on: bool) -> Result<QuotaAccess> {
    if quota_access_provider(harness).is_none() {
        let known: Vec<_> = quota_access_harnesses().collect();
        return Err(CliError::Io(std::io::Error::new(
            std::io::ErrorKind::InvalidInput,
            format!(
                "'{harness}' needs no quota access grant. Harnesses that do: {}.",
                known.join(", ")
            ),
        )));
    }
    let mut config = config::load_config().await;
    let changed = set_grant(&mut config.quota_access, harness, on);
    if changed {
        config::write_config(&config).await?;
    }
    Ok(quota_access_with(
        &config,
        |key| crate::run_env::var(key).ok(),
        harness,
    ))
}

fn set_grant(grants: &mut BTreeMap<String, SignInReadGrant>, harness: &str, on: bool) -> bool {
    if !on {
        return grants.remove(harness).is_some();
    }
    if grants.contains_key(harness) {
        return false;
    }
    grants.insert(
        harness.to_string(),
        SignInReadGrant::new(uuid::Uuid::new_v4().simple().to_string()),
    );
    true
}

/// What a read under a grant changed in the stored grant. Only the grant the
/// read used is changed: a grant revoked and given again meanwhile has a new
/// key and stays as it is.
fn apply_read(
    grants: &mut BTreeMap<String, SignInReadGrant>,
    harness: &str,
    used: &SignInReadGrant,
    read: &GrantedRead,
) -> bool {
    let Some(current) = grants
        .get_mut(harness)
        .filter(|grant| grant.key == used.key)
    else {
        return false;
    };
    match read {
        GrantedRead::SignInChanged => {
            grants.remove(harness);
            true
        }
        GrantedRead::Read {
            bound: Some(bound), ..
        } if current.sign_in.is_none() => {
            current.sign_in = Some(bound.clone());
            true
        }
        _ => false,
    }
}

/// A quota read of a harness that may be read only under a grant.
#[derive(Debug)]
pub enum GrantedQuota {
    /// Read (`None`: the provider gave no answer, or the harness is signed out).
    Usage(Option<LlmUsage>),
    /// The harness needs a grant here and has none, or the sign-in changed
    /// and voided it: nothing was asked.
    NotGranted,
    /// The sign-in's token has expired: the provider was not asked and the
    /// token was not refreshed.
    SignInExpired,
    /// Every quota probe is off on this machine: nothing was read.
    ProbesOff,
}

impl GrantedQuota {
    pub fn usage(self) -> Option<LlmUsage> {
        match self {
            Self::Usage(usage) => usage,
            Self::NotGranted | Self::SignInExpired | Self::ProbesOff => None,
        }
    }
}

/// Read `harness`'s quota for the harness running `model` (when known),
/// under this machine's grant when it has one: the reader decides whether it
/// needs it. Binds the grant on its first read and voids it when the
/// sign-in changed.
pub async fn read_granted_quota(harness: &str, force: bool, model: Option<&str>) -> GrantedQuota {
    let Some(provider) = quota_access_provider(harness) else {
        return GrantedQuota::NotGranted;
    };
    let config = config::load_config_sync();
    let read = read_with(
        &config,
        |key| crate::run_env::var(key).ok(),
        harness,
        |grant| async move {
            quota::read_granted(
                provider,
                ReadOptions {
                    account: Account::DefaultLogin,
                    force,
                },
                model,
                grant.as_ref(),
            )
            .await
        },
    )
    .await;
    let Some((grant, read)) = read else {
        return GrantedQuota::ProbesOff;
    };
    if let Some(grant) = grant.as_ref()
        && matches!(
            read,
            GrantedRead::SignInChanged | GrantedRead::Read { bound: Some(_), .. }
        )
    {
        let mut config = config::load_config().await;
        if apply_read(&mut config.quota_access, harness, grant, &read)
            && let Err(error) = config::write_config(&config).await
        {
            eprintln!("Quota access for {harness} was not saved: {error}");
        }
    }
    note_sign_in_expired(harness, matches!(read, GrantedRead::SignInExpired));
    granted_quota(read, grant.is_some())
}

/// Run `read` with the grant `harness` has here (`None` without one), unless
/// every quota probe is off, which wins over any grant: then nothing runs.
async fn read_with<F, Fut>(
    config: &CliConfig,
    env: impl Fn(&str) -> Option<String>,
    harness: &str,
    read: F,
) -> Option<(Option<SignInReadGrant>, GrantedRead)>
where
    F: FnOnce(Option<SignInReadGrant>) -> Fut,
    Fut: std::future::Future<Output = GrantedRead>,
{
    let grant = match usable_grant(config, env, harness) {
        Ok(grant) => Some(grant),
        Err(QuotaAccess::ProbesOff) => return None,
        Err(_) => None,
    };
    let read = read(grant.clone()).await;
    Some((grant, read))
}

fn granted_quota(read: GrantedRead, had_grant: bool) -> GrantedQuota {
    match read {
        GrantedRead::Read { usage, .. } => GrantedQuota::Usage(usage),
        GrantedRead::SignInChanged => GrantedQuota::NotGranted,
        GrantedRead::SignInExpired => GrantedQuota::SignInExpired,
        // A reader closes with a grant in hand only when probes are off.
        GrantedRead::Closed if had_grant => GrantedQuota::ProbesOff,
        GrantedRead::Closed => GrantedQuota::NotGranted,
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering};

    use super::{GrantedRead as Gr, QuotaAccess as Qa, *};

    fn granted(provider: &str) -> CliConfig {
        let mut cfg = CliConfig::default();
        assert!(set_grant(&mut cfg.quota_access, provider, true));
        cfg
    }

    #[test]
    fn grant_lifecycle_overrides_binding_providers_and_config_roundtrip() {
        let empty = CliConfig::default();
        let no_env = |_: &str| None;
        let env_off = |k: &str| (k == config::QUOTA_PROBES_DISABLE_ENV).then(|| "1".to_string());
        assert_eq!(quota_access_with(&empty, no_env, "cursor"), Qa::NotGranted);
        assert!(usable_grant(&empty, no_env, "cursor").is_err());

        let mut cfg = granted("cursor");
        assert_eq!(quota_access_with(&cfg, no_env, "cursor"), Qa::Granted);
        assert_eq!(quota_access_with(&cfg, no_env, "codex"), Qa::NotGranted);

        let raw = serde_json::to_string(&cfg).unwrap();
        assert_eq!(
            serde_json::from_str::<CliConfig>(&raw)
                .unwrap()
                .quota_access,
            cfg.quota_access
        );
        assert!(
            !serde_json::to_string(&empty)
                .unwrap()
                .contains("quotaAccess")
        );

        let mut off = cfg.clone();
        off.quota_probes = Some(false);
        assert_eq!(
            usable_grant(&off, no_env, "cursor").err(),
            Some(Qa::ProbesOff)
        );
        assert_eq!(
            usable_grant(&cfg, env_off, "cursor").err(),
            Some(Qa::ProbesOff)
        );

        cfg.quota_access.get_mut("cursor").unwrap().sign_in = Some("bound".into());
        let before = cfg.quota_access.clone();
        assert!(!set_grant(&mut cfg.quota_access, "cursor", true));
        assert_eq!(cfg.quota_access, before);
        let stale = SignInReadGrant::new("earlier");
        assert!(!apply_read(
            &mut cfg.quota_access,
            "cursor",
            &stale,
            &Gr::SignInChanged
        ));
        assert!(cfg.quota_access.contains_key("cursor"));

        let mut cfg = granted("cursor");
        let used = cfg.quota_access["cursor"].clone();
        let bound = Gr::Read {
            usage: None,
            bound: Some("fingerprint".into()),
        };
        assert!(apply_read(&mut cfg.quota_access, "cursor", &used, &bound));
        assert_eq!(
            cfg.quota_access["cursor"].sign_in.as_deref(),
            Some("fingerprint")
        );
        assert!(apply_read(
            &mut cfg.quota_access,
            "cursor",
            &used,
            &Gr::SignInChanged
        ));
        assert_eq!(quota_access_with(&cfg, no_env, "cursor"), Qa::NotGranted);

        let mut rev = granted("cursor");
        assert!(set_grant(&mut rev.quota_access, "cursor", false));
        assert_eq!(
            usable_grant(&rev, no_env, "cursor").err(),
            Some(Qa::NotGranted)
        );

        assert_eq!(quota_access_provider("cursor"), Some(Provider::Cursor));
        assert_eq!(quota_access_provider("opencode"), Some(Provider::OpenCode));
        assert_eq!(quota_access_provider("codex"), None);
        for (provider, ver, want) in [
            ("opencode", Some("1.19.6"), true),
            ("opencode", Some("2.1.9"), true),
            ("opencode", Some("2.2.0"), false),
            ("opencode", Some("2.4.1"), false),
            ("opencode", None, false),
            ("cursor", None, true),
            ("codex", Some("1.0.0"), false),
        ] {
            assert_eq!(quota_access_applies(provider, ver), want);
        }
    }

    #[tokio::test]
    async fn opencode_read_with_respects_global_switch_and_grant_state() {
        let calls = AtomicUsize::new(0);
        let reader = |_: Option<SignInReadGrant>| {
            calls.fetch_add(1, Ordering::SeqCst);
            async {
                Gr::Read {
                    usage: None,
                    bound: None,
                }
            }
        };
        let mut off = granted("opencode");
        off.quota_probes = Some(false);
        let env_off = |k: &str| (k == config::QUOTA_PROBES_DISABLE_ENV).then(|| "1".to_string());
        assert!(
            read_with(&off, |_| None, "opencode", reader)
                .await
                .is_none()
        );
        assert!(
            read_with(&CliConfig::default(), env_off, "opencode", reader)
                .await
                .is_none()
        );
        assert_eq!(calls.load(Ordering::SeqCst), 0);

        let (grant, read) = read_with(
            &CliConfig::default(),
            |_| None,
            "opencode",
            |g| async move {
                assert!(g.is_none());
                Gr::Closed
            },
        )
        .await
        .unwrap();
        assert!(matches!(
            granted_quota(read, grant.is_some()),
            GrantedQuota::NotGranted
        ));

        let (grant, _) = read_with(
            &granted("opencode"),
            |_| None,
            "opencode",
            |g| async move {
                assert!(g.is_some());
                Gr::Closed
            },
        )
        .await
        .unwrap();
        assert!(grant.is_some());
        assert!(matches!(
            granted_quota(Gr::SignInExpired, true),
            GrantedQuota::SignInExpired
        ));
    }
}
