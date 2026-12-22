//! DeepSeek prepaid balance, read from the official balance endpoint behind
//! the API key DeepSeek Harness (`dsh`) holds.

use std::path::{Path, PathBuf};

use serde_json::Value;

use super::cache::ProviderUsageCache;
use crate::fields::{first_f64, first_string};
use crate::host::home_dir_path;
use crate::usage::{LlmQuotaAccount, LlmQuotaCredits, LlmUsage};

const DEEPSEEK_BALANCE_URL: &str = "https://api.deepseek.com/user/balance";
const DEEPSEEK_API_KEY_REF: &str = "DEEPSEEK_API_KEY";
const DEEPSEEK_API_KEY_ROUTE: &str = "deepseek-official";

static DEEPSEEK_BALANCE: ProviderUsageCache = ProviderUsageCache::account_meter();

pub(crate) fn invalidate_deepseek_quota_cache() {
    DEEPSEEK_BALANCE.clear();
}

fn dsh_home() -> Option<PathBuf> {
    let home = home_dir_path();
    let Some(value) = crate::host::env_non_empty("DSH_HOME") else {
        return home.map(|h| h.join(".dsh"));
    };
    match value
        .strip_prefix("~/")
        .or_else(|| value.strip_prefix("~\\"))
    {
        Some(rest) => home.map(|h| h.join(rest)),
        None if value == "~" => home,
        None => Some(PathBuf::from(value)),
    }
}

fn unquoted_scalar(raw: &str) -> Option<String> {
    let raw = raw.trim();
    let value = match raw.chars().next()? {
        quote @ ('"' | '\'') => raw[1..].split(quote).next()?,
        _ => raw.split(" #").next()?.trim(),
    };
    (!value.is_empty()).then(|| value.to_string())
}

fn credential_file_ref(document: &str, name: &str) -> Option<String> {
    let mut in_refs = false;
    for line in document.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        if !line.starts_with([' ', '\t']) {
            in_refs = line.trim_end() == "refs:";
        } else if in_refs
            && let Some((key, value)) = trimmed.split_once(':')
            && unquoted_scalar(key).as_deref() == Some(name)
        {
            return unquoted_scalar(value);
        }
    }
    None
}

fn dotenv_value(document: &str, name: &str) -> Option<String> {
    document.lines().find_map(|line| {
        let line = line.trim();
        let (key, value) = line
            .strip_prefix("export ")
            .unwrap_or(line)
            .split_once('=')?;
        (key.trim() == name).then(|| unquoted_scalar(value))?
    })
}

fn deepseek_api_key_in(home: Option<&Path>, inherited: Option<String>) -> Option<String> {
    let read = |file: &str| std::fs::read_to_string(home?.join(file)).ok();
    read(".credentials.yaml")
        .and_then(|doc| credential_file_ref(&doc, DEEPSEEK_API_KEY_REF))
        .or_else(|| inherited.and_then(|v| unquoted_scalar(&v)))
        .or_else(|| read(".env").and_then(|doc| dotenv_value(&doc, DEEPSEEK_API_KEY_REF)))
}

fn official_endpoint() -> bool {
    crate::host::env_non_empty("DEEPSEEK_BASE_URL").is_none_or(|value| {
        value
            .trim_start_matches("https://")
            .split(['/', ':'])
            .next()
            == Some("api.deepseek.com")
    })
}

fn model_spends_api_key(model: Option<&str>) -> bool {
    let route = model
        .and_then(|m| serde_json::from_str::<Value>(m.trim()).ok())
        .and_then(|v| v.get(0)?.as_str().map(str::to_string));
    route.is_none_or(|r| r == DEEPSEEK_API_KEY_ROUTE)
}

/// The prepaid balance behind the key `dsh` would use for `model`.
pub async fn read_deepseek_balance_for_model(force: bool, model: Option<&str>) -> Option<LlmUsage> {
    if !model_spends_api_key(model) {
        return None;
    }
    read_deepseek_balance(force).await
}

/// The prepaid balance behind the DeepSeek API key `dsh` holds.
pub async fn read_deepseek_balance(force: bool) -> Option<LlmUsage> {
    let request = official_endpoint()
        .then(|| {
            deepseek_api_key_in(
                dsh_home().as_deref(),
                std::env::var(DEEPSEEK_API_KEY_REF).ok(),
            )
        })
        .flatten()
        .map(|key| super::bearer_json_get(DEEPSEEK_BALANCE_URL, &key));
    DEEPSEEK_BALANCE
        .read_json_with(
            force,
            "deepseek",
            request,
            deepseek_balance_usage_from_value,
        )
        .await
}

pub(crate) fn deepseek_balance_usage_from_value(value: &Value) -> Option<LlmUsage> {
    let balances: Vec<(f64, String)> = value
        .get("balance_infos")?
        .as_array()?
        .iter()
        .filter_map(|entry| {
            let entry = entry.as_object()?;
            let balance =
                first_f64(entry, &["total_balance"]).filter(|b| b.is_finite() && *b >= 0.0)?;
            let currency = first_string(entry, &["currency"])
                .filter(|c| c.len() == 3 && c.bytes().all(|b| b.is_ascii_alphabetic()))?
                .to_ascii_uppercase();
            Some((balance, currency))
        })
        .collect();
    let (balance, currency) = balances
        .iter()
        .find(|(b, _)| *b > 0.0)
        .or(balances.first())?
        .clone();
    Some(super::provider_usage(
        None,
        None,
        Some(LlmQuotaAccount {
            allowed: value.get("is_available").and_then(Value::as_bool),
            credits: Some(LlmQuotaCredits {
                balance: Some(balance),
                currency: Some(currency),
                unlimited: false,
            }),
            reset_credits: None,
        }),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn balance_parsing_key_resolution_and_model_routing() {
        let u = deepseek_balance_usage_from_value(&json!({
            "is_available": true,
            "balance_infos": [{ "currency": "CNY", "total_balance": "110.00", "granted_balance": "10.00", "topped_up_balance": "100.00" }]
        }))
        .unwrap();
        assert_eq!(u.quota_source.as_deref(), Some("provider_api"));
        assert!(u.quota_observed_at.is_some() && u.quota_usages.is_none());
        assert!(crate::usage::has_llm_usage(&u));
        let acct = u.quota_account.unwrap();
        let cred = acct.credits.unwrap();
        assert_eq!(
            (acct.allowed, cred.balance, cred.currency.as_deref()),
            (Some(true), Some(110.0), Some("CNY"))
        );

        let multi = deepseek_balance_usage_from_value(&json!({
            "is_available": true,
            "balance_infos": [{ "currency": "CNY", "total_balance": "0.00" }, { "currency": "usd", "total_balance": "3.5" }]
        }))
        .unwrap()
        .quota_account
        .unwrap()
        .credits
        .unwrap();
        assert_eq!(
            (multi.balance, multi.currency.as_deref()),
            (Some(3.5), Some("USD"))
        );

        let empty = deepseek_balance_usage_from_value(&json!({
            "is_available": false, "balance_infos": [{ "currency": "CNY", "total_balance": "0.00" }]
        }))
        .unwrap()
        .quota_account
        .unwrap();
        assert_eq!(
            (empty.allowed, empty.credits.unwrap().balance),
            (Some(false), Some(0.0))
        );

        for bad in [
            json!({ "error": { "message": "Authentication Fails" } }),
            json!({ "is_available": true, "balance_infos": [] }),
            json!({ "is_available": true, "balance_infos": [{ "currency": "CNY" }] }),
            json!({ "balance_infos": [{ "currency": "yuan", "total_balance": "1" }] }),
        ] {
            assert!(deepseek_balance_usage_from_value(&bad).is_none());
        }

        let home = crate::quota::TestTempDir::new("dsh", "resolve");
        let key = |inh: Option<&str>| deepseek_api_key_in(Some(&home), inh.map(str::to_string));
        assert_eq!(key(None), None);
        std::fs::write(
            home.join(".env"),
            "# home\nexport DEEPSEEK_API_KEY='sk-env-file'\n",
        )
        .unwrap();
        assert_eq!(key(None).as_deref(), Some("sk-env-file"));
        assert_eq!(key(Some(" sk-launch ")).as_deref(), Some("sk-launch"));
        let creds = "version: 1\nrefs:\n  OPENAI_API_KEY: sk-other\n  DEEPSEEK_API_KEY: \"sk-stored\" # mine\nrecords:\n  llm/x:\n    DEEPSEEK_API_KEY: sk-record\n";
        std::fs::write(home.join(".credentials.yaml"), creds).unwrap();
        assert_eq!(key(Some("sk-launch")).as_deref(), Some("sk-stored"));
        std::fs::write(
            home.join(".credentials.yaml"),
            "version: 1\nrefs:\n  OPENAI_API_KEY: sk-other\n",
        )
        .unwrap();
        assert_eq!(key(Some("sk-launch")).as_deref(), Some("sk-launch"));

        for (m, exp) in [
            (None, true),
            (Some("deepseek-flash"), true),
            (Some(r#"["deepseek-official","deepseek-flash"]"#), true),
            (Some(r#"["deepseek-account","deepseek-flash"]"#), false),
            (Some(r#"["llm-pi-ai","gpt-5"]"#), false),
        ] {
            assert_eq!(model_spends_api_key(m), exp);
        }
    }
}
