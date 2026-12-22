//! Cursor Agent subscription quota, read from DashboardService behind a [`SignInReadGrant`].

use std::future::Future;
use std::path::PathBuf;
use std::pin::Pin;

use serde_json::Value;

use super::grant::{GrantedRead, SignInReadGrant};
use super::windows::scoped_percent_window;
use crate::{
    fields::{first_f64, first_string},
    host::{home_dir_path, provider_client},
    usage::{LlmQuotaUsage, LlmUsage},
};

const CURSOR_PERIOD_USAGE_URL: &str =
    "https://api2.cursor.sh/aiserver.v1.DashboardService/GetCurrentPeriodUsage";

fn cursor_auth_paths() -> Vec<PathBuf> {
    let mut paths = Vec::new();
    if let Some(appdata) = std::env::var_os("APPDATA") {
        let base = PathBuf::from(appdata);
        paths.extend([base.join("Cursor/auth.json"), base.join("cursor/auth.json")]);
    }
    if let Some(xdg) = std::env::var_os("XDG_CONFIG_HOME") {
        paths.push(PathBuf::from(xdg).join("cursor/auth.json"));
    }
    if let Some(home) = home_dir_path() {
        paths.extend([
            home.join(".cursor/auth.json"),
            home.join(".config/cursor/auth.json"),
            home.join("AppData/Roaming/Cursor/auth.json"),
        ]);
    }
    paths
}

fn cursor_token_from_auth_file(path: &PathBuf) -> Option<String> {
    let value: Value = serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()?;
    first_string(
        value.as_object()?,
        &["accessToken", "access_token", "token"],
    )
}

fn token_from_secret(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    (!trimmed.is_empty()).then(|| trimmed.to_string())
}

pub(crate) trait CursorSignIn: Sync {
    fn access_token(&self) -> Pin<Box<dyn Future<Output = Option<String>> + Send + '_>>;
}

struct LocalCursorSignIn;

impl CursorSignIn for LocalCursorSignIn {
    fn access_token(&self) -> Pin<Box<dyn Future<Output = Option<String>> + Send + '_>> {
        Box::pin(async {
            if let Some(token) = ["CURSOR_API_KEY", "CURSOR_AUTH_TOKEN"]
                .into_iter()
                .find_map(crate::host::env_non_empty)
            {
                return Some(token);
            }
            if let Some(raw) =
                crate::host::macos_keychain_password("cursor-access-token", Some("cursor-user"))
                    .await
                && let Some(token) = token_from_secret(&raw)
            {
                return Some(token);
            }
            cursor_auth_paths()
                .iter()
                .find_map(cursor_token_from_auth_file)
        })
    }
}

/// Cursor billing-cycle and Auto/API bucket quotas, read only under a [`SignInReadGrant`].
pub async fn read_cursor_period_usage(force: bool, grant: Option<&SignInReadGrant>) -> GrantedRead {
    read_cursor_period_usage_with(force, grant, &LocalCursorSignIn, CURSOR_PERIOD_USAGE_URL).await
}

pub(crate) async fn read_cursor_period_usage_with(
    force: bool,
    grant: Option<&SignInReadGrant>,
    sign_in: &dyn CursorSignIn,
    endpoint: &str,
) -> GrantedRead {
    let Some(grant) = grant.filter(|_| !super::quota_probes_disabled()) else {
        return GrantedRead::Closed;
    };
    let Some(token) = sign_in.access_token().await else {
        let cache = super::cache::account_meter_cache(super::cache::AccountMeter::Cursor);
        return GrantedRead::Read {
            usage: cache.unavailable(),
            bound: None,
        };
    };
    super::grant::read_under_grant(
        super::cache::AccountMeter::Cursor,
        "cursor",
        force,
        grant,
        &token,
        |token| {
            provider_client()
                .post(endpoint)
                .header(reqwest::header::AUTHORIZATION, format!("Bearer {token}"))
                .header(reqwest::header::CONTENT_TYPE, "application/json")
                .header(reqwest::header::ACCEPT, "application/json")
                .header(reqwest::header::USER_AGENT, "xmatrix/cursor")
                .header("Connect-Protocol-Version", "1")
                .body("{}")
        },
        cursor_period_usage_from_value,
    )
    .await
}

fn cursor_reset_at(root: &serde_json::Map<String, Value>) -> Option<String> {
    let raw = first_string(
        root,
        &[
            "billingCycleEnd",
            "billing_cycle_end",
            "billingCycleEndMs",
            "resetAt",
            "resetsAt",
            "reset_at",
            "resets_at",
        ],
    )?;
    if raw.contains('T') {
        return Some(raw);
    }
    let digits: String = raw.chars().take_while(|ch| ch.is_ascii_digit()).collect();
    let millis: i64 = digits.parse().ok().filter(|m| *m > 0)?;
    super::rfc3339_from_unix_secs(millis / 1000)
}

/// The pool a Cursor model spends: `Auto` or `API`.
pub fn cursor_quota_scope_for_model(model: &str) -> &'static str {
    let id = model.trim().to_ascii_lowercase();
    if id.is_empty()
        || id == "default"
        || id == "auto"
        || id.starts_with("default[")
        || id.starts_with("composer")
        || id.starts_with("grok")
    {
        "Auto"
    } else {
        "API"
    }
}

fn cycle_window(
    percent: Option<f64>,
    reset_at: Option<&str>,
    scope: Option<&str>,
) -> Option<LlmQuotaUsage> {
    let percent = percent.filter(|v| v.is_finite() && *v >= 0.0)?;
    Some(scoped_percent_window(
        "1mo",
        "cursor",
        percent,
        percent >= 100.0,
        reset_at.map(str::to_string),
        scope,
    ))
}

pub(crate) fn cursor_period_usage_from_value(value: &Value) -> Option<LlmUsage> {
    let root = value.as_object()?;
    if root.get("enabled").and_then(Value::as_bool) == Some(false) {
        return None;
    }
    let plan = root
        .get("planUsage")
        .and_then(Value::as_object)
        .unwrap_or(root);
    let reset_at = cursor_reset_at(root);
    let reset_at = reset_at.as_deref();
    let pools: Vec<LlmQuotaUsage> = [
        ("Auto", &["autoPercentUsed", "auto_percent_used"]),
        ("API", &["apiPercentUsed", "api_percent_used"]),
    ]
    .into_iter()
    .filter_map(|(scope, keys)| cycle_window(first_f64(plan, keys), reset_at, Some(scope)))
    .collect();
    let total = first_f64(
        plan,
        &[
            "totalPercentUsed",
            "total_percent_used",
            "percentUsed",
            "percent_used",
            "percent",
        ],
    );
    let account = cycle_window(total, reset_at, None).filter(|_| pools.is_empty());
    if account.is_none() && pools.is_empty() {
        return None;
    }
    Some(super::provider_usage(
        account.map(|w| vec![w]),
        Some(pools),
        None,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::quota::check_quotas;
    use serde_json::json;
    use std::sync::atomic::{AtomicUsize, Ordering};

    struct CountingSignIn(Option<&'static str>, AtomicUsize);

    impl CountingSignIn {
        fn new(token: Option<&'static str>) -> Self {
            Self(token, AtomicUsize::new(0))
        }
    }

    impl CursorSignIn for CountingSignIn {
        fn access_token(&self) -> Pin<Box<dyn Future<Output = Option<String>> + Send + '_>> {
            self.1.fetch_add(1, Ordering::SeqCst);
            Box::pin(async move { self.0.map(str::to_string) })
        }
    }

    const NO_PROVIDER: &str = "http://127.0.0.1:9/never";

    #[tokio::test]
    async fn grant_gates_containment_and_ungranted_rejection() {
        let sign_in = CountingSignIn::new(Some("sentinel-cursor-token"));
        assert!(matches!(
            read_cursor_period_usage_with(true, None, &sign_in, NO_PROVIDER).await,
            GrantedRead::Closed
        ));
        assert_eq!(sign_in.1.load(Ordering::SeqCst), 0);

        for account in [
            super::super::Account::Process,
            super::super::Account::DefaultLogin,
        ] {
            let opts = super::super::ReadOptions {
                account,
                force: true,
            };
            assert!(
                super::super::read(super::super::Provider::Cursor, opts)
                    .await
                    .is_none()
            );
        }
        assert!(super::super::Provider::Cursor.needs_sign_in_grant_at(None));

        const TOKEN: &str = "sentinel-cursor-access-token";
        let (ep, srv) = crate::quota::serve_http_json(
            "/usage",
            vec![(
                Some(format!("authorization: bearer {TOKEN}\r\n")),
                json!({ "billingCycleEnd": "1900000000000", "planUsage": {"autoPercentUsed": 10, "apiPercentUsed": 20} }),
            )],
        );
        let grant = SignInReadGrant::new("sentinel-grant-key");
        let read = read_cursor_period_usage_with(
            true,
            Some(&grant),
            &CountingSignIn::new(Some(TOKEN)),
            &ep,
        )
        .await;
        srv.join().unwrap();
        let GrantedRead::Read {
            usage: Some(usage),
            bound: Some(bound),
        } = read
        else {
            panic!("expected bound read: {read:?}");
        };
        let wire = serde_json::to_string(&usage).unwrap();
        for needle in [TOKEN, "sentinel-grant-key", bound.as_str()] {
            assert!(!wire.contains(needle), "{needle} leaked");
        }
        assert!(!bound.contains(TOKEN) && usage.scoped_quota_usages.map(|p| p.len()) == Some(2));

        let bound_grant = SignInReadGrant {
            sign_in: Some(super::super::grant::sign_in_fingerprint(
                "grant-key",
                "the-granted-account-key",
            )),
            ..SignInReadGrant::new("grant-key")
        };
        assert!(matches!(
            read_cursor_period_usage_with(
                true,
                Some(&bound_grant),
                &CountingSignIn::new(Some("the-granted-account-key")),
                NO_PROVIDER
            )
            .await,
            GrantedRead::Read { bound: None, .. }
        ));
        assert!(matches!(
            read_cursor_period_usage_with(
                false,
                Some(&bound_grant),
                &CountingSignIn::new(Some("another-account-key")),
                NO_PROVIDER
            )
            .await,
            GrantedRead::SignInChanged
        ));
    }

    #[test]
    fn token_parsing_payload_buckets_models_and_rejections() {
        assert_eq!(
            token_from_secret("  cursor-test-token\n").as_deref(),
            Some("cursor-test-token")
        );
        assert!(token_from_secret(" \n").is_none() && token_from_secret("").is_none());

        let u = cursor_period_usage_from_value(&json!({
            "billingCycleEnd": "1791883943000", "enabled": true,
            "planUsage": { "totalPercentUsed": 60.35, "autoPercentUsed": 59.01, "apiPercentUsed": 100 }
        })).unwrap();
        assert!(
            u.quota_source.as_deref() == Some("provider_api")
                && u.quota_observed_at.is_some()
                && u.quota_usages.is_none()
        );
        let pools = u.scoped_quota_usages.unwrap();
        check_quotas(
            &pools,
            &[
                (
                    Some("Auto"),
                    Some("1mo"),
                    59.01,
                    Some("2026-10-13T09:32:23Z"),
                ),
                (Some("API"), Some("1mo"), 100.0, None),
            ],
        );
        assert!(pools[0].remaining.is_none() && pools[1].remaining == Some(0.0));

        let tot = cursor_period_usage_from_value(&json!({ "billingCycleEnd": "1791883943000", "planUsage": { "totalPercentUsed": 60.35 } })).unwrap();
        assert!(tot.scoped_quota_usages.is_some_and(|p| p.is_empty()));
        check_quotas(
            &tot.quota_usages.unwrap(),
            &[(None, Some("1mo"), 60.35, None)],
        );

        let iso = cursor_period_usage_from_value(&json!({ "billingCycleEnd": "2026-10-13T08:12:23Z", "enabled": true, "planUsage": { "totalPercentUsed": 12 } })).unwrap();
        assert_eq!(
            iso.quota_usages.unwrap()[0].reset_at.as_deref(),
            Some("2026-10-13T08:12:23Z")
        );

        for m in ["", "default", "Auto", "default[]", "composer-2.5", "grok-4"] {
            assert_eq!(cursor_quota_scope_for_model(m), "Auto", "{m:?}");
        }
        for m in ["claude-4.5-sonnet", "gpt-5", "gemini-3-pro"] {
            assert_eq!(cursor_quota_scope_for_model(m), "API", "{m:?}");
        }
        for bad in [
            json!({ "enabled": false }),
            json!({ "enabled": true }),
            json!({}),
        ] {
            assert!(cursor_period_usage_from_value(&bad).is_none());
        }
    }
}
