//! The one place an instant becomes text an agent will read.
//!
//! Everything xMatrix stores or sends is UTC RFC-3339 with a trailing `Z`, and
//! an instance is told so. That is not enough on its own: a model asked how
//! long a channel has been quiet has to subtract, and the only other clock it
//! has is the provider's local one. Subtracting a UTC timestamp from a local
//! wall clock is wrong by exactly the machine's UTC offset — a Focus review on
//! a UTC+8 machine read a reply sent four minutes earlier as eight hours of
//! silence, and told the channel so.
//!
//! Two defences, in order of preference:
//!
//! 1. [`relative_age`] — answer "how long ago" with a duration. A duration has
//!    no zone, so a reader that only repeats it cannot be wrong. Prefer this
//!    wherever the question is recency rather than a particular instant.
//! 2. [`now_utc_rfc3339`] — when an absolute instant is genuinely what is
//!    wanted, give the reader "now" in the same zone the instant is in, so the
//!    subtraction it falls back to has both operands in one zone.

const MINUTE_SECONDS: i64 = 60;
const HOUR_SECONDS: i64 = 60 * MINUTE_SECONDS;
const DAY_SECONDS: i64 = 24 * HOUR_SECONDS;

const RFC3339: &time::format_description::well_known::Rfc3339 =
    &time::format_description::well_known::Rfc3339;

/// The wall clock as RFC-3339 in UTC, the zone every xMatrix timestamp is in.
///
/// `None` only if the clock cannot be formatted at all, which callers report as
/// "no anchor" rather than substituting a plausible-looking wrong one.
pub fn now_utc_rfc3339() -> Option<String> {
    time::OffsetDateTime::now_utc().format(RFC3339).ok()
}

/// The wall clock as UTC RFC-3339, falling back to the Unix epoch string if unformattable.
pub fn now_utc_rfc3339_or_epoch() -> String {
    now_utc_rfc3339().unwrap_or_else(|| "1970-01-01T00:00:00Z".to_string())
}

/// Parse a server-authored RFC-3339 timestamp to Unix epoch nanoseconds for monotonic cursor ordering.
pub fn parse_rfc3339_nanos(value: &str) -> Option<i128> {
    time::OffsetDateTime::parse(value, RFC3339)
        .ok()
        .map(|dt| dt.unix_timestamp_nanos())
}

/// Returns `candidate` if it is at or after `started_at`, otherwise `started_at`,
/// so a backward wall-clock step never produces an inverted interval.
pub fn clamp_utc_rfc3339_not_before(started_at: &str, candidate: String) -> String {
    match (
        time::OffsetDateTime::parse(started_at, RFC3339),
        time::OffsetDateTime::parse(&candidate, RFC3339),
    ) {
        (Ok(start), Ok(end)) if end < start => started_at.to_string(),
        _ => candidate,
    }
}

/// How long before `now` the instant `sent_at` was, as a duration.
///
/// Both arguments are RFC-3339; either being unparseable yields `None`, so a
/// caller omits the age rather than printing a guess. An instant slightly in
/// the future — a sender's clock running ahead — reads as `just now` instead
/// of a negative age.
pub fn relative_age(sent_at: &str, now: &str) -> Option<String> {
    let sent = time::OffsetDateTime::parse(sent_at, RFC3339).ok()?;
    let now = time::OffsetDateTime::parse(now, RFC3339).ok()?;
    Some(describe_age((now - sent).whole_seconds()))
}

/// Floored, never rounded up: a stated age has always already elapsed.
fn describe_age(seconds: i64) -> String {
    let seconds = seconds.max(0);
    if seconds < MINUTE_SECONDS {
        return "just now".to_string();
    }
    if seconds < HOUR_SECONDS {
        return format!("{}m ago", seconds / MINUTE_SECONDS);
    }
    if seconds < DAY_SECONDS {
        return format!("{}h ago", seconds / HOUR_SECONDS);
    }
    format!("{}d ago", seconds / DAY_SECONDS)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn relative_age_utc_clock_and_interval_clamping() {
        let now = "2026-09-18T20:28:34Z";
        for (ts, reference, expected) in [
            ("2026-09-18T20:24:45Z", now, Some("3m ago")),
            ("2026-09-18T20:28:00Z", now, Some("just now")),
            ("2026-09-18T19:29:00Z", now, Some("59m ago")),
            ("2026-09-18T12:28:34Z", now, Some("8h ago")),
            ("2026-09-16T20:28:34Z", now, Some("2d ago")),
            ("2026-09-18T20:30:00Z", now, Some("just now")),
            ("yesterday", now, None),
            (now, "now", None),
        ] {
            assert_eq!(
                relative_age(ts, reference).as_deref(),
                expected,
                "{ts} vs {reference}"
            );
        }

        let current = now_utc_rfc3339().unwrap();
        assert!(current.ends_with('Z') && time::OffsetDateTime::parse(&current, RFC3339).is_ok());

        let start = "2026-12-02T00:03:19.500Z";
        assert_eq!(
            clamp_utc_rfc3339_not_before(start, "2026-12-02T00:03:19.100Z".into()),
            start
        );
        assert_eq!(
            clamp_utc_rfc3339_not_before(start, "2026-12-02T00:03:20Z".into()),
            "2026-12-02T00:03:20Z"
        );
    }
}
