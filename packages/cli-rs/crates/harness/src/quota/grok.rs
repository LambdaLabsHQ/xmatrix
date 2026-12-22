//! Grok Build billing quota: monthly credits and optional weekly window.

use std::path::{Path, PathBuf};
use std::time::Duration;

use serde_json::Value;
use sha2::{Digest, Sha256};

use super::cache::KeyedProviderUsageCache;
use super::windows::{normalized_quota_percent, used_limit_window};
use crate::fields::{first_f64, first_string, nested_val_number};
use crate::host::{home_dir_path, lowercase_hex};
use crate::usage::{LlmQuotaUsage, LlmUsage};

const GROK_BUILD_BILLING_URL: &str = "https://cli-chat-proxy.grok.com/v1/billing?format=credits";

static GROK_BILLING: KeyedProviderUsageCache =
    KeyedProviderUsageCache::new(Duration::from_secs(120), Duration::from_secs(60));

pub(crate) fn invalidate_grok_quota_cache() {
    GROK_BILLING.invalidate();
}

fn grok_build_oauth_credentials() -> Option<GrokAuthSnapshot> {
    if let Some(token) = crate::host::env_non_empty("GROK_CLI_OAUTH_TOKEN") {
        let content_fingerprint = lowercase_hex(&Sha256::digest(token.as_bytes()));
        return Some(GrokAuthSnapshot {
            token,
            user_id: None,
            content_fingerprint,
        });
    }
    grok_auth_snapshot_in(&home_dir_path()?.join(".grok"))
}

fn grok_credentials_from_auth_json(raw: &str) -> Option<(String, Option<String>)> {
    let value: Value = serde_json::from_str(raw).ok()?;
    let now_ms = super::now_unix_ms();
    value.as_object()?.values().find_map(|entry| {
        let entry = entry.as_object()?;
        let token = first_string(entry, &["key", "accessToken", "access_token"])?;
        if let Some(expires_at) = first_string(entry, &["expires_at", "expiresAt"])
            && let Ok(parsed) = chrono_like_parse_rfc3339_millis(&expires_at)
            && parsed <= now_ms + 60_000
        {
            return None;
        }
        let user_id = first_string(entry, &["user_id", "userId", "principal_id", "principalId"]);
        Some((token, user_id))
    })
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
    let parsed =
        time::OffsetDateTime::parse(trimmed, &time::format_description::well_known::Rfc3339)
            .map_err(|_| ())?;
    i64::try_from(parsed.unix_timestamp_nanos() / 1_000_000).map_err(|_| ())
}

fn grok_cli_user_agent() -> String {
    grok_cli_user_agent_in(
        &home_dir_path()
            .map(|h| h.join(".grok"))
            .unwrap_or_else(|| PathBuf::from(".grok")),
    )
}

fn grok_cli_user_agent_in(grok_home: &Path) -> String {
    let version = crate::host::env_non_empty("GROK_CLI_VERSION").or_else(|| {
        let value: Value =
            serde_json::from_str(&std::fs::read_to_string(grok_home.join("version.json")).ok()?)
                .ok()?;
        first_string(value.as_object()?, &["version"])
    });
    format!("grok/{}", version.as_deref().unwrap_or("xmatrix"))
}

/// Grok Build subscription/credit allowance from cli-chat-proxy billing.
pub async fn read_grok_build_billing_usage(force: bool) -> Option<LlmUsage> {
    if super::quota_probes_disabled() {
        return None;
    }
    let Some(snapshot) = grok_build_oauth_credentials() else {
        return GROK_BILLING.unavailable("process");
    };
    let key = format!("process\u{0}{}", snapshot.content_fingerprint);
    read_grok_usage_with_snapshot(
        &key,
        &snapshot,
        GROK_BUILD_BILLING_URL,
        grok_cli_user_agent(),
        force,
        || Some(snapshot.content_fingerprint.clone()),
    )
    .await
}

async fn read_grok_usage_with_snapshot(
    key: &str,
    snapshot: &GrokAuthSnapshot,
    endpoint: &str,
    user_agent: String,
    force: bool,
    current_fingerprint: impl FnOnce() -> Option<String>,
) -> Option<LlmUsage> {
    if let Some(cached) = GROK_BILLING.hit_unless_forced(key, force) {
        return cached;
    }
    let request = grok_billing_request(
        endpoint,
        &snapshot.token,
        snapshot.user_id.as_deref(),
        user_agent,
    );
    let value = GROK_BILLING.fetch_json(key, "grok", request).await?;
    if current_fingerprint().as_deref() != Some(snapshot.content_fingerprint.as_str()) {
        return None;
    }
    let usage = grok_billing_usage_from_value(&value);
    GROK_BILLING.store(key, usage.clone());
    usage
}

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
    let mut request = super::bearer_json_get(endpoint, token)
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

pub(crate) async fn read_grok_build_billing_usage_for_home(
    grok_home: &Path,
    force: bool,
) -> Option<LlmUsage> {
    if super::quota_probes_disabled() {
        return None;
    }
    read_grok_usage_from_endpoint(grok_home, force, GROK_BUILD_BILLING_URL).await
}

async fn read_grok_usage_from_endpoint(
    grok_home: &Path,
    force: bool,
    endpoint: &str,
) -> Option<LlmUsage> {
    let snapshot = grok_auth_snapshot_in(grok_home)?;
    let key = grok_quota_cache_key(grok_home, &snapshot.content_fingerprint);
    read_grok_usage_with_snapshot(
        &key,
        &snapshot,
        endpoint,
        grok_cli_user_agent_in(grok_home),
        force,
        || Some(grok_auth_snapshot_in(grok_home)?.content_fingerprint),
    )
    .await
}

pub fn grok_billing_usage_from_value(value: &Value) -> Option<LlmUsage> {
    super::observed_provider_quotas(grok_billing_quota_usages(value.as_object()?))
}

pub fn grok_billing_quota_usages(map: &serde_json::Map<String, Value>) -> Vec<LlmQuotaUsage> {
    let config = map.get("config").and_then(Value::as_object).unwrap_or(map);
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
    let mut quotas: Vec<LlmQuotaUsage> = grok_credits_period_quota(config).into_iter().collect();
    for (label, limit_keys, used_keys) in [
        (
            "1mo",
            ["monthlyLimit", "monthly_limit", "limit"].as_slice(),
            ["used", "includedUsed", "included_used"].as_slice(),
        ),
        (
            "1w",
            ["weeklyLimit", "weekly_limit"].as_slice(),
            ["weeklyUsed", "weekly_used"].as_slice(),
        ),
    ] {
        if let (Some(limit), Some(used)) = (
            nested_val_number(config, limit_keys),
            nested_val_number(config, used_keys),
        ) && limit > 0.0
        {
            quotas.push(used_limit_window(
                label,
                "grok",
                used,
                limit,
                period_end.clone(),
            ));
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
    let period_type = period.and_then(|p| first_string(p, &["type", "periodType", "period_type"]));
    let label =
        grok_period_window_label(period_type.as_deref()).unwrap_or_else(|| "1w".to_string());
    let reset_at = period
        .and_then(|p| first_string(p, &["end", "endsAt", "ends_at", "resetAt", "reset_at"]))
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
        percent: normalized_quota_percent(Some(percent), None, None),
        reset_at,
        ..LlmQuotaUsage::default()
    })
}

fn grok_product_usage_percent(config: &serde_json::Map<String, Value>) -> Option<f64> {
    let items = config
        .get("productUsage")
        .or_else(|| config.get("product_usage"))
        .and_then(Value::as_array)?;
    let mut fallback = None;
    for item in items.iter().filter_map(Value::as_object) {
        let percent = first_f64(item, &["usagePercent", "usage_percent", "percent"]);
        let product = first_string(item, &["product", "name"]).unwrap_or_default();
        if product.eq_ignore_ascii_case("GrokBuild")
            || product.to_ascii_lowercase().contains("build")
        {
            return percent;
        }
        fallback = fallback.or(percent);
    }
    fallback
}

fn grok_period_window_label(period_type: Option<&str>) -> Option<String> {
    let raw = period_type.unwrap_or("").to_ascii_uppercase();
    for (needle, label) in [("WEEK", "1w"), ("MONTH", "1mo"), ("DAY", "1d")] {
        if raw.contains(needle) {
            return Some(label.to_string());
        }
    }
    if raw.contains("5H") || (raw.contains("HOUR") && raw.contains('5')) {
        return Some("5h".to_string());
    }
    if raw.contains("2H") || (raw.contains("HOUR") && raw.contains('2')) {
        return Some("2h".to_string());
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
