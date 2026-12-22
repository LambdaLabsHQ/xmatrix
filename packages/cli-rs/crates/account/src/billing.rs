//! Presentation-only billing. Hub remains the authorization boundary.
use std::time::Duration;
use xmatrix_cli_core::{
    error::{CliError, Result},
    http, protocol,
};

pub enum Query {
    SpaceStatus(String),
}

impl Query {
    fn path(&self) -> Result<String> {
        match self {
            Self::SpaceStatus(space) if !space.trim().is_empty() => Ok(format!(
                "/api/spaces/{}/billing",
                urlencoding::encode(space)
            )),
            Self::SpaceStatus(_) => Err(CliError::Auth("Space ID must not be empty".into())),
        }
    }
}

pub async fn query(hub: &str, token: &str, query: Query, json: bool) -> Result<()> {
    let url = protocol::with_route(hub, &query.path()?);
    let value: serde_json::Value = tokio::time::timeout(
        Duration::from_secs(30),
        http::request_json(&url, "GET", Some(token), None),
    )
    .await
    .map_err(|_| CliError::Http("Billing request timed out".into()))??;
    if !json {
        match query {
            Query::SpaceStatus(space) => println!("Space Pro billing — {space} — {hub}"),
        }
    }
    println!(
        "{}",
        if json {
            serde_json::to_string(&value)?
        } else {
            serde_json::to_string_pretty(&value)?
        }
    );
    Ok(())
}

/// Who a grant candidate is looked up by.
pub enum GrantCandidate {
    Email(String),
    Handle(String),
    User(String),
}

fn candidate_path(candidate: &GrantCandidate) -> Result<String> {
    let (key, value) = match candidate {
        GrantCandidate::Email(v) => ("email", v),
        GrantCandidate::Handle(v) => ("handle", v),
        GrantCandidate::User(v) => ("userId", v),
    };
    if value.trim().is_empty() {
        return Err(CliError::Auth(format!("{key} must not be empty")));
    }
    Ok(format!(
        "/api/admin/billing-grants/candidate?{key}={}",
        urlencoding::encode(value.trim())
    ))
}

async fn bounded<T>(future: impl std::future::Future<Output = Result<T>>) -> Result<T> {
    tokio::time::timeout(Duration::from_secs(30), future)
        .await
        .map_err(|_| CliError::Http("Billing grant request timed out".into()))?
}

/// The person behind a piece of feedback, as JSON.
pub async fn grant_candidate(hub: &str, token: &str, candidate: GrantCandidate) -> Result<()> {
    let url = protocol::with_route(hub, &candidate_path(&candidate)?);
    let value: serde_json::Value =
        bounded(http::request_json(&url, "GET", Some(token), None)).await?;
    println!("{}", serde_json::to_string_pretty(&value)?);
    Ok(())
}

/// The Hub emails the recipient directly. No code passes through the CLI.
pub async fn grant_issue(
    hub: &str,
    token: &str,
    target: GrantCandidate,
    resend: bool,
    reference: &str,
    reason: &str,
) -> Result<()> {
    let (key, recipient) = match &target {
        GrantCandidate::User(id) => ("userId", id),
        GrantCandidate::Email(address) => ("email", address),
        GrantCandidate::Handle(_) => return Err(CliError::Auth("Pass --user or --email".into())),
    };
    for (name, value) in [
        (key, recipient.as_str()),
        ("reference", reference),
        ("reason", reason),
    ] {
        if value.trim().is_empty() {
            return Err(CliError::Auth(format!("--{name} must not be empty")));
        }
    }
    let body = serde_json::json!({
        (key): recipient.trim(), "delivery": "email", "resend": resend,
        "reference": reference.trim(), "reason": reason.trim(),
    });
    post_and_print(hub, token, "/api/admin/billing-grants", body).await
}

/// POST an operator request and print the Hub's JSON answer.
async fn post_and_print(hub: &str, token: &str, path: &str, body: serde_json::Value) -> Result<()> {
    send_and_print(hub, token, "POST", path, Some(body)).await
}

/// The operator's internal addresses: list them, or add or remove one.
pub async fn internal_addresses(
    hub: &str,
    token: &str,
    change: Option<(&str, &str)>,
) -> Result<()> {
    let path = "/api/admin/internal-email-addresses";
    match change {
        None => send_and_print(hub, token, "GET", path, None).await,
        Some((method, email)) => {
            if !email.contains('@') {
                return Err(CliError::Auth("Pass one email address".into()));
            }
            send_and_print(
                hub,
                token,
                method,
                path,
                Some(serde_json::json!({ "email": email.trim() })),
            )
            .await
        }
    }
}

async fn send_and_print(
    hub: &str,
    token: &str,
    method: &str,
    path: &str,
    body: Option<serde_json::Value>,
) -> Result<()> {
    let url = protocol::with_route(hub, path);
    let value: serde_json::Value =
        bounded(http::request_json(&url, method, Some(token), body)).await?;
    println!("{}", serde_json::to_string_pretty(&value)?);
    Ok(())
}

/// Send one campaign batch to people named by user id; the Hub skips the unsubscribed.
pub async fn campaign_send(
    hub: &str,
    token: &str,
    campaign: &str,
    users: &[String],
    dry_run: bool,
) -> Result<()> {
    let campaign = campaign.trim();
    if campaign.is_empty()
        || !campaign
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-')
    {
        return Err(CliError::Auth(
            "Campaign id must be letters, digits and dashes".into(),
        ));
    }
    let users: Vec<&str> = users
        .iter()
        .map(|u| u.trim())
        .filter(|u| !u.is_empty())
        .collect();
    if users.is_empty() || users.len() > 50 || users.iter().any(|u| u.contains('@')) {
        return Err(CliError::Auth(
            "Pass 1–50 user ids (not email addresses)".into(),
        ));
    }
    let body = serde_json::json!({ "userIds": users, "dryRun": dry_run });
    post_and_print(
        hub,
        token,
        &format!("/api/admin/email-campaigns/{campaign}/send"),
        body,
    )
    .await
}

pub fn page_url(hub: &str) -> Result<&'static str> {
    match hub.trim_end_matches('/') {
        protocol::DEFAULT_HUB_URL => Ok("https://xmatrix.page/billing"),
        _ => Err(CliError::Auth(
            "Custom Hub: open your deployment's billing page manually".into(),
        )),
    }
}

#[cfg(test)]
mod tests {
    use xmatrix_test_support::http as http_fixture;

    use super::*;

    async fn serve_once(status: &'static str, body: &'static str, request: Query) -> Result<()> {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        listener.set_nonblocking(true).unwrap();
        let hub = format!("http://{}", listener.local_addr().unwrap());
        let expected_path = request.path().unwrap();
        let server = std::thread::spawn(move || {
            let mut stream = http_fixture::accept_before(
                &listener,
                Duration::from_secs(5),
                "Mock request not received",
            );
            // Windows may inherit nonblocking mode on accept.
            stream.set_nonblocking(false).unwrap();
            let (headers, _) = http_fixture::read_request(&mut stream);
            let lower = headers.to_lowercase();
            assert!(lower.starts_with(&format!("get {expected_path} http/1.1\r\n")));
            assert!(lower.contains("authorization: bearer billing-test-token\r\n"));
            http_fixture::write_response(&mut stream, status, "application/json", body.as_bytes());
        });
        let result = query(&hub, "billing-test-token", request, true).await;
        server.join().unwrap();
        result
    }

    #[tokio::test]
    async fn queries_use_authenticated_get_and_preserve_failures() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        for (status, body, ok) in [
            ("200 OK", r#"{"ok":true}"#, true),
            (
                "401 Unauthorized",
                r#"{"error":"billing unavailable"}"#,
                false,
            ),
            ("403 Forbidden", r#"{"error":"billing unavailable"}"#, false),
            (
                "500 Internal Server Error",
                r#"{"error":"billing unavailable"}"#,
                false,
            ),
            ("200 OK", "not json", false),
        ] {
            assert_eq!(
                serve_once(status, body, Query::SpaceStatus("space-1".into()))
                    .await
                    .is_ok(),
                ok,
                "{status} / {body}"
            );
        }
    }

    #[test]
    fn billing_paths_candidates_and_page_urls() {
        assert_eq!(
            candidate_path(&GrantCandidate::Email("a+b@x.io".into())).unwrap(),
            "/api/admin/billing-grants/candidate?email=a%2Bb%40x.io"
        );
        assert_eq!(
            candidate_path(&GrantCandidate::Handle("@dan".into())).unwrap(),
            "/api/admin/billing-grants/candidate?handle=%40dan"
        );
        assert!(candidate_path(&GrantCandidate::User(" ".into())).is_err());
        assert!(Query::SpaceStatus(" ".into()).path().is_err());
        assert_eq!(
            Query::SpaceStatus("a/b?c".into()).path().unwrap(),
            "/api/spaces/a%2Fb%3Fc/billing"
        );
        assert_eq!(
            page_url(protocol::DEFAULT_HUB_URL).unwrap(),
            "https://xmatrix.page/billing"
        );
        assert!(page_url("https://example.com").is_err());
    }
}
