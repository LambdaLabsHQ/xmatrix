//! Grok Build billing quota: monthly credits and the optional weekly window,
//! read from the xAI billing endpoint behind the CLI's own OAuth credentials.

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::Value;
use sha2::{Digest, Sha256};

use super::cache::{KeyedProviderUsageCache, ProviderUsageCache};
use super::windows::normalized_quota_percent;
use crate::fields::{first_f64, first_string, nested_val_number};
use crate::host::{home_dir_path, lowercase_hex, provider_client};
use crate::usage::{LlmQuotaUsage, LlmUsage};

const GROK_BUILD_BILLING_URL: &str = "https://cli-chat-proxy.grok.com/v1/billing?format=credits";

static GROK_BILLING: ProviderUsageCache =
    ProviderUsageCache::new(Duration::from_secs(120), Duration::from_secs(60));

/// Pre-launch probe readings: one slot per Grok home and credential snapshot,
/// so one account's reading never answers for another target.
static GROK_BILLING_BY_HOME: KeyedProviderUsageCache =
    KeyedProviderUsageCache::new(Duration::from_secs(120), Duration::from_secs(60));

/// Drop cached Grok billing readings so a newly signed-in (or signed-out)
/// account never inherits the previous one.
pub(crate) fn invalidate_grok_quota_cache() {
    GROK_BILLING.clear();
    GROK_BILLING_BY_HOME.clear();
}

/// Credentials the in-instance reader uses: the CLI's explicit token, else the
/// default `~/.grok/auth.json`.
fn grok_build_oauth_credentials() -> Option<(String, Option<String>)> {
    if let Ok(token) = std::env::var("GROK_CLI_OAUTH_TOKEN") {
        let trimmed = token.trim();
        if !trimmed.is_empty() {
            return Some((trimmed.to_string(), None));
        }
    }
    let path = home_dir_path()?.join(".grok").join("auth.json");
    let raw = std::fs::read_to_string(path).ok()?;
    grok_credentials_from_auth_json(&raw)
}

/// The first unexpired access token (and its user id) in one `auth.json` body.
fn grok_credentials_from_auth_json(raw: &str) -> Option<(String, Option<String>)> {
    let value: Value = serde_json::from_str(raw).ok()?;
    let root = value.as_object()?;
    // ~/.grok/auth.json is keyed by issuer::client_id entries with a `key` access token.
    for (_issuer, entry) in root {
        let Some(entry) = entry.as_object() else {
            continue;
        };
        if let Some(token) = entry
            .get("key")
            .or_else(|| entry.get("accessToken"))
            .or_else(|| entry.get("access_token"))
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|value| !value.is_empty())
        {
            if let Some(expires_at) = entry
                .get("expires_at")
                .or_else(|| entry.get("expiresAt"))
                .and_then(Value::as_str)
                && let Ok(parsed) = chrono_like_parse_rfc3339_millis(expires_at)
            {
                let now_ms = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .ok()?
                    .as_millis() as i64;
                if parsed <= now_ms + 60_000 {
                    continue;
                }
            }
            let user_id =
                first_string(entry, &["user_id", "userId", "principal_id", "principalId"]);
            return Some((token.to_string(), user_id));
        }
    }
    None
}

fn chrono_like_parse_rfc3339_millis(value: &str) -> Result<i64, ()> {
    let trimmed = value.trim();
    if let Ok(numeric) = trimmed.parse::<i64>() {
        return Ok(if numeric > 1_000_000_000_000 {
            numeric
        } else {
            numeric * 1000
        });
    }
    let parsed = time::OffsetDateTime::parse(trimmed, &time::format_description::well_known::Rfc3339)
        .map_err(|_| ())?;
    let millis = parsed.unix_timestamp_nanos() / 1_000_000;
    i64::try_from(millis).map_err(|_| ())
}

fn grok_cli_user_agent() -> String {
    let grok_home = home_dir_path()
        .map(|home| home.join(".grok"))
        .unwrap_or_else(|| PathBuf::from(".grok"));
    grok_cli_user_agent_in(&grok_home)
}

fn grok_cli_user_agent_in(grok_home: &Path) -> String {
    if let Ok(version) = std::env::var("GROK_CLI_VERSION") {
        let trimmed = version.trim();
        if !trimmed.is_empty() {
            return format!("grok/{trimmed}");
        }
    }
    if let Ok(raw) = std::fs::read_to_string(grok_home.join("version.json"))
        && let Ok(value) = serde_json::from_str::<Value>(&raw)
        && let Some(version) = value
            .get("version")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|value| !value.is_empty())
    {
        return format!("grok/{version}");
    }
    "grok/xmatrix".to_string()
}

/// Grok Build subscription/credit allowance from cli-chat-proxy billing.
/// Unified SuperGrok accounts expose `{ config: { currentPeriod, creditUsagePercent? } }`
/// via `?format=credits`. Proto3 JSON omits `creditUsagePercent` at 0%, so a
/// current period without a percent is zero usage, not a missing quota.
/// Legacy monthly-credit accounts still send
/// `{ config: { monthlyLimit: {val}, used: {val}, billingPeriodEnd } }`.
pub async fn read_grok_build_billing_usage(force: bool) -> Option<LlmUsage> {
    if super::quota_probes_disabled() {
        return None;
    }
    if let Some(cached) = GROK_BILLING.hit_unless_forced(force) {
        return cached;
    }

    let Some((token, user_id)) = grok_build_oauth_credentials() else {
        return GROK_BILLING.unavailable();
    };

    let request = grok_billing_request(
        GROK_BUILD_BILLING_URL,
        &token,
        user_id.as_deref(),
        grok_cli_user_agent(),
    );
    let value = GROK_BILLING.fetch_json("grok", request).await?;

    let usage = grok_billing_usage_from_value(&value);
    GROK_BILLING.store(usage.clone());
    usage
}

/// The billing request the Grok CLI itself sends for one OAuth credential.
fn grok_billing_request(
    endpoint: &str,
    token: &str,
    user_id: Option<&str>,
    user_agent: String,
) -> reqwest::RequestBuilder {
    let version = user_agent
        .strip_prefix("grok/")
        .unwrap_or("xmatrix")
        .to_string();
    let mut request = provider_client()
        .get(endpoint)
        .header(reqwest::header::AUTHORIZATION, format!("Bearer {token}"))
        .header(reqwest::header::ACCEPT, "application/json")
        .header(reqwest::header::USER_AGENT, user_agent)
        .header("X-Grok-CLI-Version", &version)
        .header("X-XAI-Token-Auth", "xai-grok-cli")
        .header("x-grok-client-version", &version)
        .header("x-grok-client-identifier", "grok-shell")
        .header("x-grok-client-mode", "cli");
    if let Some(user_id) = user_id {
        request = request.header("x-userid", user_id);
    }
    request
}

/// One snapshot of a Grok home's `auth.json`: the credential it yields and a
/// one-way fingerprint of the exact bytes. The fingerprint is an in-memory
/// cache key only; neither the file nor the digest is logged or sent.
struct GrokAuthSnapshot {
    token: String,
    user_id: Option<String>,
    content_fingerprint: String,
}

fn grok_auth_snapshot_in(grok_home: &Path) -> Option<GrokAuthSnapshot> {
    let raw = std::fs::read_to_string(grok_home.join("auth.json")).ok()?;
    let (token, user_id) = grok_credentials_from_auth_json(&raw)?;
    Some(GrokAuthSnapshot {
        token,
        user_id,
        content_fingerprint: lowercase_hex(&Sha256::digest(raw.as_bytes())),
    })
}

fn grok_quota_cache_key(grok_home: &Path, content_fingerprint: &str) -> String {
    let base = grok_home
        .canonicalize()
        .unwrap_or_else(|_| grok_home.to_path_buf());
    format!("{}\u{0}{content_fingerprint}", base.to_string_lossy())
}

/// Grok Build billing read from one explicit Grok config home.
///
/// The pre-launch probe resolves that home exactly as a spawn of its target
/// would and passes it in; the process environment (including
/// `GROK_CLI_OAUTH_TOKEN`) is never consulted here, and two targets share a
/// cache slot only when they share the home and the exact credential bytes.
pub(crate) async fn read_grok_build_billing_usage_for_home(
    grok_home: &Path,
    force: bool,
) -> Option<LlmUsage> {
    if super::quota_probes_disabled() {
        return None;
    }
    read_grok_usage_from_endpoint(grok_home, force, GROK_BUILD_BILLING_URL).await
}

// The production entrypoint fixes the provider URL; tests use loopback.
async fn read_grok_usage_from_endpoint(
    grok_home: &Path,
    force: bool,
    endpoint: &str,
) -> Option<LlmUsage> {
    // Resolve the credential before the cache: a rotated `auth.json` must not
    // reuse the previous account's reading, and a home without a credential is
    // a miss that never touches another account's slot.
    let snapshot = grok_auth_snapshot_in(grok_home)?;
    let key = grok_quota_cache_key(grok_home, &snapshot.content_fingerprint);
    if let Some(cached) = GROK_BILLING_BY_HOME.hit_unless_forced(&key, force) {
        return cached;
    }
    let request = grok_billing_request(
        endpoint,
        &snapshot.token,
        snapshot.user_id.as_deref(),
        grok_cli_user_agent_in(grok_home),
    );
    let value = GROK_BILLING_BY_HOME
        .fetch_json(&key, "grok", request)
        .await?;
    // The request may outlive an account switch at the same home.
    if grok_auth_snapshot_in(grok_home)?.content_fingerprint != snapshot.content_fingerprint {
        return None;
    }
    let usage = grok_billing_usage_from_value(&value);
    GROK_BILLING_BY_HOME.store(&key, usage.clone());
    usage
}

pub fn grok_billing_usage_from_value(value: &Value) -> Option<LlmUsage> {
    super::observed_provider_quotas(grok_billing_quota_usages(value.as_object()?))
}

pub fn grok_billing_quota_usages(map: &serde_json::Map<String, Value>) -> Vec<LlmQuotaUsage> {
    let config = map.get("config").and_then(Value::as_object).unwrap_or(map);

    let limit = nested_val_number(config, &["monthlyLimit", "monthly_limit", "limit"]);
    let used = nested_val_number(config, &["used", "includedUsed", "included_used"]);
    let period_end = first_string(
        config,
        &[
            "billingPeriodEnd",
            "billing_period_end",
            "periodEnd",
            "period_end",
            "resets_at",
            "resetsAt",
        ],
    );

    // Weekly fields are optional; present only when xAI returns them.
    let weekly_limit = nested_val_number(config, &["weeklyLimit", "weekly_limit"]);
    let weekly_used = nested_val_number(config, &["weeklyUsed", "weekly_used"]);

    let mut quotas = Vec::new();
    // Unified SuperGrok billing: percent + currentPeriod, monthlyLimit is 0.
    if let Some(quota) = grok_credits_period_quota(config) {
        quotas.push(quota);
    }
    for (label, limit, used) in [("1mo", limit, used), ("1w", weekly_limit, weekly_used)] {
        if let (Some(limit), Some(used)) = (limit, used)
            && limit > 0.0
        {
            quotas.push(LlmQuotaUsage {
                label: Some(label.to_string()),
                window: Some("grok".to_string()),
                used: Some(used),
                limit: Some(limit),
                remaining: Some((limit - used).max(0.0)),
                percent: Some((used / limit) * 100.0),
                reset_at: period_end.clone(),
                scope: None,
            });
        }
    }
    quotas
}

fn grok_credits_period_quota(config: &serde_json::Map<String, Value>) -> Option<LlmQuotaUsage> {
    let period = config
        .get("currentPeriod")
        .or_else(|| config.get("current_period"))
        .and_then(Value::as_object);
    let percent = first_f64(
        config,
        &[
            "creditUsagePercent",
            "credit_usage_percent",
            "usagePercent",
            "usage_percent",
        ],
    )
    .or_else(|| grok_product_usage_percent(config))
    .or_else(|| period.is_some().then_some(0.0))?;
    let period_type =
        period.and_then(|period| first_string(period, &["type", "periodType", "period_type"]));
    let label =
        grok_period_window_label(period_type.as_deref()).unwrap_or_else(|| "1w".to_string());
    let reset_at = period
        .and_then(|period| {
            first_string(period, &["end", "endsAt", "ends_at", "resetAt", "reset_at"])
        })
        .or_else(|| {
            first_string(
                config,
                &[
                    "billingPeriodEnd",
                    "billing_period_end",
                    "periodEnd",
                    "period_end",
                ],
            )
        });
    Some(LlmQuotaUsage {
        label: Some(label),
        window: Some("grok".to_string()),
        used: None,
        limit: None,
        remaining: None,
        percent: normalized_quota_percent(Some(percent), None, None),
        reset_at,
        scope: None,
    })
}

fn grok_product_usage_percent(config: &serde_json::Map<String, Value>) -> Option<f64> {
    let items = config
        .get("productUsage")
        .or_else(|| config.get("product_usage"))
        .and_then(Value::as_array)?;
    let mut fallback = None;
    for item in items {
        let Some(item) = item.as_object() else {
            continue;
        };
        let percent = first_f64(item, &["usagePercent", "usage_percent", "percent"]);
        let product = first_string(item, &["product", "name"]).unwrap_or_default();
        if product.eq_ignore_ascii_case("GrokBuild")
            || product.to_ascii_lowercase().contains("build")
        {
            return percent;
        }
        if fallback.is_none() {
            fallback = percent;
        }
    }
    fallback
}

fn grok_period_window_label(period_type: Option<&str>) -> Option<String> {
    let raw = period_type.unwrap_or("").to_ascii_uppercase();
    if raw.contains("WEEK") {
        return Some("1w".to_string());
    }
    if raw.contains("MONTH") {
        return Some("1mo".to_string());
    }
    if raw.contains("5H") || (raw.contains("HOUR") && raw.contains('5')) {
        return Some("5h".to_string());
    }
    if raw.contains("2H") || (raw.contains("HOUR") && raw.contains('2')) {
        return Some("2h".to_string());
    }
    if raw.contains("DAY") {
        return Some("1d".to_string());
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::quota::{TestTempDir, assert_provider_window_labels as assert_labels};
    use serde_json::json;

    fn write_auth(home: &Path, token: &str, user: &str) {
        std::fs::create_dir_all(home).unwrap();
        let body = json!({"https://auth.fixture::client": { "key": token, "user_id": user }});
        std::fs::write(home.join("auth.json"), body.to_string()).unwrap();
    }

    fn serve_billing(expected: &[(&str, f64)]) -> (String, std::thread::JoinHandle<Vec<String>>) {
        let resps = expected.iter().map(|(tok, pct)| (
            Some(format!("authorization: bearer {tok}\r\n")),
            json!({"config": {"currentPeriod": {"type": "BILLING_PERIOD_TYPE_WEEKLY", "end": "2026-09-30T00:00:00Z"}, "creditUsagePercent": pct}}),
        )).collect();
        crate::quota::serve_http_json("/v1/billing", resps)
    }

    fn pct(u: &LlmUsage) -> Option<f64> {
        u.quota_usages.as_ref()?.first()?.percent
    }

    #[tokio::test]
    async fn caching_isolation_rotation_containment_and_missing_login() {
        let (ha, hb) = (
            TestTempDir::new("grok-home", "a"),
            TestTempDir::new("grok-home", "b"),
        );
        write_auth(&ha, "fixture-a", "user-a");
        write_auth(&hb, "fixture-b", "user-b");
        let (ep, srv) = serve_billing(&[("fixture-a", 100.0), ("fixture-b", 10.0)]);
        let a = read_grok_usage_from_endpoint(&ha, false, &ep)
            .await
            .unwrap();
        assert_eq!(
            (pct(&a), a.quota_source.as_deref()),
            (Some(100.0), Some("provider_api"))
        );
        assert!(a.quota_observed_at.is_some());
        let b = read_grok_usage_from_endpoint(&hb, false, &ep)
            .await
            .unwrap();
        assert_eq!(pct(&b), Some(10.0));
        let a2 = read_grok_usage_from_endpoint(&ha, false, &ep)
            .await
            .unwrap();
        assert_eq!(
            (pct(&a2), a2.quota_observed_at),
            (Some(100.0), a.quota_observed_at)
        );
        srv.join().unwrap();

        let rot = TestTempDir::new("grok-home", "rotated");
        write_auth(&rot, "fixture-old", "user-old");
        let (ep2, srv2) = serve_billing(&[("fixture-old", 100.0), ("fixture-new", 0.0)]);
        assert_eq!(
            pct(&read_grok_usage_from_endpoint(&rot, false, &ep2)
                .await
                .unwrap()),
            Some(100.0)
        );
        write_auth(&rot, "fixture-new", "user-new");
        assert_eq!(
            pct(&read_grok_usage_from_endpoint(&rot, false, &ep2)
                .await
                .unwrap()),
            Some(0.0)
        );
        srv2.join().unwrap();

        let cont = TestTempDir::new("grok-home", "containment");
        write_auth(&cont, "sentinel-grok-key", "sentinel-grok-user");
        let (ep3, srv3) = serve_billing(&[("sentinel-grok-key", 30.0)]);
        let u = read_grok_usage_from_endpoint(&cont, true, &ep3)
            .await
            .unwrap();
        srv3.join().unwrap();
        super::super::assert_reading_holds_nothing_of_the_login(
            &u,
            &cont,
            &["sentinel-grok-key", "sentinel-grok-user"],
        );

        let empty = TestTempDir::new("grok-home", "empty");
        assert!(
            read_grok_usage_from_endpoint(&empty, false, "http://127.0.0.1:9/unused")
                .await
                .is_none()
        );
    }

    #[test]
    fn auth_expiry_and_billing_formats_parse_accurately() {
        let raw = json!({
            "issuer::old": {"key": "fixture-expired", "expires_at": "2000-01-01T00:00:00Z"},
            "issuer::new": {"key": "fixture-live", "userId": "user-live"},
        })
        .to_string();
        assert_eq!(
            grok_credentials_from_auth_json(&raw),
            Some(("fixture-live".into(), Some("user-live".into())))
        );

        let monthly = json!({"config": {
            "monthlyLimit": { "val": 150000 }, "used": { "val": 4922 }, "onDemandCap": { "val": 0 },
            "billingPeriodStart": "2026-07-01T00:00:00+00:00", "billingPeriodEnd": "2026-08-01T00:00:00+00:00"
        }});
        let mq = assert_labels(grok_billing_usage_from_value(&monthly).unwrap(), &["1mo"]);
        assert_eq!(
            (mq[0].window.as_deref(), mq[0].used, mq[0].limit),
            (Some("grok"), Some(4922.0), Some(150000.0))
        );
        assert_eq!(mq[0].reset_at.as_deref(), Some("2026-08-01T00:00:00+00:00"));
        assert!((mq[0].percent.unwrap() - (4922.0 / 150000.0 * 100.0)).abs() < 0.01);

        for (pct_field, exp) in [(Some(23.0), 23.0), (None, 0.0)] {
            let mut cfg = json!({
                "currentPeriod": {"type": "USAGE_PERIOD_TYPE_WEEKLY", "start": "2026-08-13T19:53:31.648309+00:00", "end": "2026-08-20T19:53:31.648309+00:00"},
                "onDemandCap": {"val": 0}, "onDemandUsed": {"val": 0}, "isUnifiedBillingUser": true, "prepaidBalance": {"val": 0},
                "billingPeriodStart": "2026-08-13T19:53:31.648309+00:00", "billingPeriodEnd": "2026-08-20T19:53:31.648309+00:00",
            });
            if let Some(p) = pct_field {
                cfg["creditUsagePercent"] = json!(p);
                cfg["productUsage"] = json!([{"product": "GrokBuild", "usagePercent": p}]);
            } else {
                cfg["topUpMethod"] = json!("TOP_UP_METHOD_SAVED_PAYMENT_METHOD");
            }
            let wq = assert_labels(
                grok_billing_usage_from_value(&json!({"config": cfg})).unwrap(),
                &["1w"],
            );
            assert_eq!(
                (wq[0].window.as_deref(), wq[0].percent),
                (Some("grok"), Some(exp))
            );
            assert_eq!(
                wq[0].reset_at.as_deref(),
                Some("2026-08-20T19:53:31.648309+00:00")
            );
        }

        assert!(grok_billing_usage_from_value(&json!({"config": {
            "monthlyLimit": { "val": 0 }, "used": { "val": 0 }, "billingPeriodEnd": "2026-09-01T00:00:00+00:00"
        }})).is_none());
    }

    #[test]
    fn rfc3339_expiry_parser_handles_utc_offsets_fractional_and_invalid() {
        assert_eq!(
            chrono_like_parse_rfc3339_millis("2026-01-01T00:00:00Z"),
            Ok(1_767_225_600_000)
        );
        assert_eq!(
            chrono_like_parse_rfc3339_millis("2026-01-01T08:00:00.250+08:00"),
            Ok(1_767_225_600_250)
        );
        assert_eq!(
            chrono_like_parse_rfc3339_millis("1767225600"),
            Ok(1_767_225_600_000)
        );
        assert!(chrono_like_parse_rfc3339_millis("not-a-timestamp").is_err());
    }
}
