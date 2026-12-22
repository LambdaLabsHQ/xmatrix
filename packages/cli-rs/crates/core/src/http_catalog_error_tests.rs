use super::*;
use reqwest::StatusCode;
use serde_json::{Value, json};

#[test]
fn catalog_timeout_boundary_rendering_and_other_refusals() {
    for boundary in [
        "directory",
        "authority_page",
        "revision_probe",
        "projection",
        "runtime_presence",
    ] {
        let body = json!({"error": "Catalog timeout", "code": "channel_catalog_timeout", "retryable": true, "boundary": boundary});
        let err = response_status_error(StatusCode::SERVICE_UNAVAILABLE, &body.to_string());
        assert_eq!(
            err.http_message(),
            Some(format!("Catalog timeout (boundary: {boundary})").as_str())
        );
    }

    for boundary in [
        Value::Null,
        json!("none"),
        json!("future_stage"),
        json!("private\nsecond"),
        json!({"secret": "private"}),
    ] {
        let body = json!({"error": "unavailable", "code": "channel_catalog_timeout", "boundary": boundary});
        assert_eq!(
            response_status_error(StatusCode::SERVICE_UNAVAILABLE, &body.to_string())
                .http_message(),
            Some("unavailable")
        );
    }
    assert_eq!(
        response_status_error(
            StatusCode::SERVICE_UNAVAILABLE,
            r#"{"error":"unavailable","code":"channel_catalog_timeout"}"#
        )
        .http_message(),
        Some("unavailable")
    );

    let body = r#"{"error":"refused","code":"channel_catalog_timeout","boundary":"directory"}"#;
    for status in [StatusCode::FORBIDDEN, StatusCode::BAD_REQUEST] {
        assert_eq!(
            response_status_error(status, body).http_message(),
            Some("refused")
        );
    }
    assert!(
        matches!(response_status_error(StatusCode::UPGRADE_REQUIRED, body), CliError::UpgradeRequired(m) if m == "refused")
    );
    assert_eq!(
        response_status_error(
            StatusCode::SERVICE_UNAVAILABLE,
            r#"{"error":"unavailable","code":"postgres_unavailable","boundary":"directory"}"#
        )
        .http_message(),
        Some("unavailable")
    );
}
