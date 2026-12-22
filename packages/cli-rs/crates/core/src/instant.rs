const MINUTE_SECONDS: i64 = 60;
const HOUR_SECONDS: i64 = 60 * MINUTE_SECONDS;
const DAY_SECONDS: i64 = 24 * HOUR_SECONDS;

const RFC3339: &time::format_description::well_known::Rfc3339 =
    &time::format_description::well_known::Rfc3339;

pub(crate) fn parse_rfc3339(value: &str) -> Option<time::OffsetDateTime> {
    time::OffsetDateTime::parse(value, RFC3339).ok()
}

pub fn now_utc_rfc3339() -> Option<String> {
    time::OffsetDateTime::now_utc().format(RFC3339).ok()
}

pub fn now_utc_rfc3339_or_epoch() -> String {
    now_utc_rfc3339().unwrap_or_else(|| "1970-01-01T00:00:00Z".to_string())
}

pub fn parse_rfc3339_nanos(value: &str) -> Option<i128> {
    parse_rfc3339(value).map(time::OffsetDateTime::unix_timestamp_nanos)
}

pub fn clamp_utc_rfc3339_not_before(started_at: &str, candidate: String) -> String {
    match (parse_rfc3339(started_at), parse_rfc3339(&candidate)) {
        (Some(start), Some(end)) if end < start => started_at.to_string(),
        _ => candidate,
    }
}

pub fn relative_age(sent_at: &str, now: &str) -> Option<String> {
    let seconds = (parse_rfc3339(now)? - parse_rfc3339(sent_at)?)
        .whole_seconds()
        .max(0);
    Some(if seconds < MINUTE_SECONDS {
        "just now".into()
    } else if seconds < HOUR_SECONDS {
        format!("{}m ago", seconds / MINUTE_SECONDS)
    } else if seconds < DAY_SECONDS {
        format!("{}h ago", seconds / HOUR_SECONDS)
    } else {
        format!("{}d ago", seconds / DAY_SECONDS)
    })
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
