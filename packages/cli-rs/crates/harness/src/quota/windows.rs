//! Quota-window arithmetic shared by every provider reader.

use serde_json::{Map, Value};

use crate::usage::LlmQuotaUsage;

pub(crate) fn percent_window(
    label: &str,
    window: &str,
    percent: f64,
    exhausted: bool,
    reset_at: Option<String>,
) -> LlmQuotaUsage {
    scoped_percent_window(label, window, percent, exhausted, reset_at, None)
}

pub(crate) fn scoped_percent_window(
    label: &str,
    window: &str,
    percent: f64,
    exhausted: bool,
    reset_at: Option<String>,
    scope: Option<&str>,
) -> LlmQuotaUsage {
    LlmQuotaUsage {
        label: Some(label.into()),
        window: Some(window.into()),
        remaining: exhausted.then_some(0.0),
        percent: normalized_quota_percent(Some(percent), None, None),
        reset_at,
        scope: scope.map(str::to_string),
        ..LlmQuotaUsage::default()
    }
}

pub(crate) fn used_limit_window(
    label: &str,
    window: &str,
    used: f64,
    limit: f64,
    reset_at: Option<String>,
) -> LlmQuotaUsage {
    LlmQuotaUsage {
        label: Some(label.into()),
        window: Some(window.into()),
        used: Some(used),
        limit: Some(limit),
        remaining: Some((limit - used).max(0.0)),
        percent: normalized_quota_percent(None, Some(used), Some(limit)),
        reset_at,
        scope: None,
    }
}

/// Whether a map is an app-server rate-limit snapshot (`primary`/`secondary`).
///
/// Those snapshots are session-local and never an account quota source; the
/// caller uses this to recognise and drop them.
pub fn is_rate_limit_snapshot_map(map: &Map<String, Value>) -> bool {
    map.contains_key("primary") || map.contains_key("secondary")
}

/// The short label the meters use for a window of `minutes` ("5h", "1w").
pub(crate) fn rate_limit_window_label(minutes: f64) -> Option<String> {
    if !minutes.is_finite() || minutes <= 0.0 {
        return None;
    }
    let minutes = minutes.round() as u64;
    for (unit, suffix) in [(43_200, "mo"), (10_080, "w"), (1_440, "d"), (60, "h")] {
        if minutes.is_multiple_of(unit) {
            return Some(format!("{}{suffix}", minutes / unit));
        }
    }
    Some(format!("{minutes}m"))
}

/// Merge `next` into `target`, replacing a window with the same label/window
/// key (case-insensitively) rather than listing it twice.
pub(crate) fn append_quota_usages(
    target: &mut Option<Vec<LlmQuotaUsage>>,
    next: Vec<LlmQuotaUsage>,
) {
    if next.is_empty() {
        return;
    }
    let target = target.get_or_insert_with(Vec::new);
    for quota in next {
        let key = quota_usage_key(&quota);
        if key.is_empty() {
            target.push(quota);
            continue;
        }
        if let Some(existing) = target
            .iter_mut()
            .find(|item| quota_usage_key(item).eq_ignore_ascii_case(&key))
        {
            *existing = quota;
        } else {
            target.push(quota);
        }
    }
}

/// Settle a window's percent to 0-100 (`used`/`limit` take precedence over reported percent).
pub(crate) fn normalized_quota_percent(
    reported: Option<f64>,
    used: Option<f64>,
    limit: Option<f64>,
) -> Option<f64> {
    if let (Some(used), Some(limit)) = (used, limit)
        && limit > 0.0
        && used.is_finite()
        && limit.is_finite()
    {
        return Some(((used / limit) * 100.0).max(0.0));
    }
    reported.filter(|percent| percent.is_finite() && *percent >= 0.0)
}

/// A prepaid credit balance (decimal string or number); negative/non-finite rejected.
pub(crate) fn credit_balance(balance: Option<&Value>) -> Option<f64> {
    balance
        .and_then(crate::fields::json_f64)
        .filter(|b| b.is_finite() && *b >= 0.0)
}

fn quota_usage_key(quota: &LlmQuotaUsage) -> String {
    let label = quota.label.as_deref().unwrap_or("").to_ascii_lowercase();
    let window = quota.window.as_deref().unwrap_or("").to_ascii_lowercase();
    match (label.is_empty(), window.is_empty()) {
        (true, true) => String::new(),
        (false, true) => label,
        (true, false) => window,
        (false, false) => format!("{label}:{window}"),
    }
}

/// Keep only the Codex windows (exact `codex` window first) and order them
/// 5h, 1w, then the rest.
pub(crate) fn prefer_codex_quota_windows(quotas: &mut Option<Vec<LlmQuotaUsage>>) {
    let Some(items) = quotas.as_mut() else {
        return;
    };
    if items.iter().any(is_exact_codex_quota_usage) {
        items.retain(is_exact_codex_quota_usage);
    } else if items.iter().any(is_codex_quota_usage) {
        items.retain(is_codex_quota_usage);
    }
    items.sort_by_key(|quota| match quota.label.as_deref().unwrap_or("") {
        label if label.eq_ignore_ascii_case("5h") => 0,
        label if label.eq_ignore_ascii_case("1w") => 1,
        _ => 2,
    });
}

fn is_exact_codex_quota_usage(quota: &LlmQuotaUsage) -> bool {
    quota
        .window
        .as_deref()
        .map(|value| value.eq_ignore_ascii_case("codex"))
        .unwrap_or(false)
}

fn is_codex_quota_usage(quota: &LlmQuotaUsage) -> bool {
    quota
        .window
        .as_deref()
        .or(quota.label.as_deref())
        .map(|value| value.to_ascii_lowercase().contains("codex"))
        .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quota_percent_window_labels_and_dedup_append() {
        for (pct, used, lim, expected) in [
            (Some(0.5), Some(3.0), Some(12.0), Some(25.0)),
            (Some(1.0), None, None, Some(1.0)),
            (Some(7.0), Some(0.0), Some(0.0), Some(7.0)),
            (Some(-5.0), None, None, None),
            (Some(f64::NAN), None, None, None),
            (None, None, None, None),
        ] {
            assert_eq!(normalized_quota_percent(pct, used, lim), expected);
        }
        for (mins, label) in [
            (120.0, "2h"),
            (300.0, "5h"),
            (10_080.0, "1w"),
            (43_200.0, "1mo"),
        ] {
            assert_eq!(rate_limit_window_label(mins).as_deref(), Some(label));
        }
        let w = |label: &str, pct: f64| LlmQuotaUsage {
            label: Some(label.into()),
            window: Some("codex".into()),
            percent: Some(pct),
            ..LlmQuotaUsage::default()
        };
        let mut target = None;
        append_quota_usages(&mut target, vec![w("5h", 10.0), w("1w", 20.0)]);
        append_quota_usages(&mut target, vec![w("5H", 30.0)]);
        let target = target.unwrap();
        assert_eq!((target.len(), target[0].percent), (2, Some(30.0)));
    }
}
