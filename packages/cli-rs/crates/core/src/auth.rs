use std::path::PathBuf;
use std::time::{Duration, SystemTime};

use serde::Deserialize;
use uuid::Uuid;

use crate::config::{CliSession, save_session, unix_now_secs};
use crate::error::{CliError, Result};
use crate::protocol::{
    AuthResponse, AuthUser, DEFAULT_HUB_URL, DEFAULT_WEB_URL, HubRoutes, with_route,
};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MeResponse {
    user: AuthUser,
}

const SESSION_REFRESH_LOCK_TIMEOUT: Duration = Duration::from_secs(15);
const SESSION_ROUND_TRIP_TIMEOUT: Duration = Duration::from_secs(30);
const SESSION_REFRESH_LOCK_RETRY_DELAY: Duration = Duration::from_millis(100);
const SESSION_REFRESH_LOCK_STALE_SECS: u64 = 120;

async fn session_round_trip<T>(request: impl std::future::Future<Output = Result<T>>) -> Result<T> {
    tokio::time::timeout(SESSION_ROUND_TRIP_TIMEOUT, request)
        .await
        .unwrap_or_else(|_| {
            Err(CliError::RelayTransient(format!(
                "the Hub did not answer within {}s",
                SESSION_ROUND_TRIP_TIMEOUT.as_secs()
            )))
        })
}

pub async fn login_with_browser(hub_url: &str) -> Result<AuthResponse> {
    match start_device_login(hub_url).await {
        Ok(device_login) => {
            println!(
                "Open this URL in any browser:\n  {}\nVerification code: {}\nOnly approve the browser prompt if it shows the same code.\n\nWaiting for approval on xmatrix.page...",
                device_login.verification_uri_complete, device_login.user_code
            );
            poll_device_login(hub_url, &device_login).await
        }
        Err(error) => {
            eprintln!(
                "Hosted browser login unavailable ({error}). Falling back to localhost callback."
            );
            login_with_browser_loopback(hub_url).await
        }
    }
}

wire_struct! {
    pub struct DeviceLoginStartResponse {
        pub device_code: String,
        pub user_code: String,
        pub verification_uri_complete: String,
        pub expires_in: u64,
        pub interval: u64,
    }

    struct DeviceLoginPollResponse {
        status: String,
        interval?: u64,
        token?: String,
        refresh_token?: String,
        user?: AuthUser,
        hub_url?: String,
        relay_url?: String,
        error?: String,
    }
}

pub async fn start_device_login(hub_url: &str) -> Result<DeviceLoginStartResponse> {
    crate::http::request_json(
        &with_route(hub_url, HubRoutes::DEVICE_START),
        "POST",
        None,
        None,
    )
    .await
    .map_err(|e| CliError::Auth(format!("Failed to start browser login: {e}")))
}

pub async fn login_for_setup_intent(hub_url: &str, setup_intent: &str) -> Result<AuthResponse> {
    let body = serde_json::json!({
        "setupIntentId": setup_intent.trim(),
        "hostname": local_hostname(),
        "platform": format!("{}-{}", std::env::consts::OS, std::env::consts::ARCH),
    });
    let device_login: DeviceLoginStartResponse = crate::http::request_json(
        &with_route(hub_url, HubRoutes::DEVICE_START),
        "POST",
        None,
        Some(body),
    )
    .await
    .map_err(|e| CliError::Auth(format!("Could not connect this machine: {e}")))?;
    println!(
        "Approve this terminal in xMatrix, on the page that showed this command.\nVerification code: {}\nOnly approve it if the page shows the same code.\n\nWaiting for approval...",
        device_login.user_code
    );
    poll_device_login(hub_url, &device_login).await
}

pub fn local_hostname() -> String {
    gethostname::gethostname()
        .to_string_lossy()
        .trim()
        .to_string()
}

pub async fn poll_device_login(
    hub_url: &str,
    device_login: &DeviceLoginStartResponse,
) -> Result<AuthResponse> {
    let url = with_route(hub_url, HubRoutes::DEVICE_TOKEN);
    let deadline = tokio::time::Instant::now() + Duration::from_secs(device_login.expires_in);
    let mut poll_interval = device_login.interval.max(1);

    loop {
        let response: DeviceLoginPollResponse = match crate::http::request_json(
            &url,
            "POST",
            None,
            Some(serde_json::json!({ "deviceCode": device_login.device_code })),
        )
        .await
        {
            Ok(response) => response,
            Err(err) if tokio::time::Instant::now() < deadline => {
                eprintln!("Browser login poll failed: {err}. Retrying...");
                tokio::time::sleep(Duration::from_secs(poll_interval)).await;
                continue;
            }
            Err(err) => return Err(CliError::Auth(format!("Browser login failed: {err}"))),
        };

        match response.status.as_str() {
            "approved" => {
                let token = response.token.ok_or_else(|| {
                    CliError::Auth("Missing token in device login response".into())
                })?;
                let user = response.user.ok_or_else(|| {
                    CliError::Auth("Missing user in device login response".into())
                })?;
                return Ok(AuthResponse {
                    token,
                    refresh_token: response.refresh_token,
                    user,
                    hub_url: response.hub_url.unwrap_or_else(|| hub_url.to_string()),
                    relay_url: response
                        .relay_url
                        .unwrap_or_else(|| crate::human_connection::derive_connection_url(hub_url)),
                });
            }
            "pending" => {}
            "expired" => {
                return Err(CliError::Auth(response.error.unwrap_or_else(|| {
                    "Browser login expired. Run `xmatrix login` again.".into()
                })));
            }
            _ => {
                return Err(CliError::Auth(response.error.unwrap_or_else(|| {
                    format!("Unexpected browser login status '{}'", response.status)
                })));
            }
        }

        if let Some(next_interval) = response.interval {
            poll_interval = next_interval.max(1);
        }
        if tokio::time::Instant::now() >= deadline {
            return Err(CliError::Auth(
                "Browser login timed out. Run `xmatrix login` again.".into(),
            ));
        }
        tokio::time::sleep(Duration::from_secs(poll_interval)).await;
    }
}

async fn login_with_browser_loopback(hub_url: &str) -> Result<AuthResponse> {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| CliError::Auth(format!("Failed to listen: {e}")))?;
    let port = listener
        .local_addr()
        .map_err(|e| CliError::Auth(format!("Failed to get addr: {e}")))?
        .port();

    let redirect_uri = format!("http://localhost:{port}/callback");
    let state = Uuid::new_v4().to_string();
    let login_url = resolve_browser_login_url(hub_url, &redirect_uri, &state).await;
    println!("Open this URL in any browser:\n  {login_url}\n");

    let callback = loop {
        let (stream, _) = listener
            .accept()
            .await
            .map_err(|e| CliError::Auth(format!("Accept failed: {e}")))?;
        if let Some(payload) = handle_cli_callback(stream, &state).await? {
            break payload;
        }
    };

    let me: MeResponse = crate::http::request_json(
        &with_route(hub_url, HubRoutes::ME),
        "GET",
        Some(&callback.token),
        None,
    )
    .await
    .map_err(|e| CliError::Auth(format!("Token verification failed: {e}")))?;

    let auth = AuthResponse {
        token: callback.token,
        refresh_token: callback.refresh_token,
        user: me.user,
        hub_url: hub_url.to_string(),
        relay_url: crate::human_connection::derive_connection_url(hub_url),
    };
    Ok(exchange_instance_session(hub_url, &auth.token)
        .await
        .unwrap_or(auth))
}

async fn resolve_browser_login_url(hub_url: &str, redirect_uri: &str, state: &str) -> String {
    let hub_login_url = format!(
        "{}?redirect_uri={}&state={}",
        with_route(hub_url, HubRoutes::LOGIN),
        urlencoding::encode(redirect_uri),
        urlencoding::encode(state)
    );
    let available = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(3))
        .build()
        .ok();
    let hub_ok = match available {
        Some(client) => client
            .get(&hub_login_url)
            .send()
            .await
            .is_ok_and(|r| r.status() != reqwest::StatusCode::NOT_FOUND),
        None => true,
    };
    if hub_ok {
        return hub_login_url;
    }
    web_login_url(hub_url, redirect_uri, state).unwrap_or(hub_login_url)
}

fn web_login_url(hub_url: &str, redirect_uri: &str, state: &str) -> Option<String> {
    let base_url = crate::config::non_empty_env("XMATRIX_WEB_URL")
        .map(|v| v.trim_end_matches('/').to_string())
        .filter(|v| !v.is_empty())
        .or_else(|| {
            (hub_url.trim_end_matches('/') == DEFAULT_HUB_URL).then(|| DEFAULT_WEB_URL.into())
        })?;
    Some(format!(
        "{base_url}/login?cli_callback={}&cli_state={}&cli_hub={}",
        urlencoding::encode(redirect_uri),
        urlencoding::encode(state),
        urlencoding::encode(hub_url),
    ))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CliCallbackPayload {
    token: String,
    state: String,
    #[serde(default, alias = "refreshToken")]
    refresh_token: Option<String>,
}

async fn handle_cli_callback(
    stream: tokio::net::TcpStream,
    expected_state: &str,
) -> Result<Option<CliCallbackPayload>> {
    let mut buf = vec![0u8; 8192];
    stream.readable().await.ok();
    let n = stream
        .try_read(&mut buf)
        .map_err(|e| CliError::Auth(format!("Read failed: {e}")))?;
    let request = String::from_utf8_lossy(&buf[..n]).to_string();
    let method = request
        .lines()
        .next()
        .and_then(|line| line.split_whitespace().next())
        .unwrap_or_default();

    let payload = match method {
        "OPTIONS" => {
            write_http_response(&stream, "204 No Content", "text/plain", "").await?;
            return Ok(None);
        }
        "POST" => {
            let body = request
                .split("\r\n\r\n")
                .nth(1)
                .ok_or_else(|| CliError::Auth("Missing callback payload".into()))?;
            let payload: CliCallbackPayload = serde_json::from_str(body)
                .map_err(|e| CliError::Auth(format!("Invalid callback payload: {e}")))?;
            if payload.state != expected_state {
                return Err(reject_state_mismatch(&stream).await);
            }
            payload
        }
        "GET" => {
            let token = extract_param(&request, "token")
                .ok_or_else(|| CliError::Auth("No token in callback".into()))?;
            let state = extract_param(&request, "state");
            if state.as_deref().is_some_and(|s| s != expected_state) {
                return Err(reject_state_mismatch(&stream).await);
            }
            CliCallbackPayload {
                token,
                state: state.unwrap_or_default(),
                refresh_token: extract_param(&request, "refresh_token"),
            }
        }
        _ => {
            write_json_error(
                &stream,
                "405 Method Not Allowed",
                "Unsupported callback method",
            )
            .await?;
            return Err(CliError::Auth("Unsupported callback method".into()));
        }
    };
    write_http_response(&stream, "200 OK", "text/html", SUCCESS_HTML).await?;
    Ok(Some(payload))
}

const SUCCESS_HTML: &str = r#"<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>xMatrix CLI Login</title>
  </head>
  <body>
    <h2>xMatrix CLI login successful</h2>
    <p>This localhost callback is expected for <code>xmatrix login</code>.</p>
    <p>You can close this tab and return to your terminal.</p>
    <script>window.close()</script>
  </body>
</html>"#;

async fn reject_state_mismatch(stream: &tokio::net::TcpStream) -> CliError {
    const MISMATCH: &str = "CLI login state mismatch";
    write_json_error(stream, "401 Unauthorized", MISMATCH)
        .await
        .err()
        .unwrap_or_else(|| CliError::Auth(MISMATCH.into()))
}

async fn write_json_error(
    stream: &tokio::net::TcpStream,
    status: &str,
    message: &str,
) -> Result<()> {
    write_http_response(
        stream,
        status,
        "application/json",
        &serde_json::json!({ "error": message }).to_string(),
    )
    .await
}

async fn write_http_response(
    stream: &tokio::net::TcpStream,
    status: &str,
    content_type: &str,
    body: &str,
) -> Result<()> {
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}; charset=utf-8\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nCache-Control: no-store\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        body.len(),
        body
    );
    stream.writable().await.ok();
    stream
        .try_write(response.as_bytes())
        .map_err(|e| CliError::Auth(format!("Write failed: {e}")))?;
    Ok(())
}

pub async fn exchange_instance_session(hub_url: &str, token: &str) -> Result<AuthResponse> {
    session_round_trip(crate::http::request_json(
        &with_route(hub_url, HubRoutes::EXCHANGE_SESSION),
        "POST",
        Some(token),
        None,
    ))
    .await
    .map_err(|e| CliError::Auth(format!("Session exchange failed: {e}")))
}

pub async fn end_hub_session(session: &CliSession) {
    let Some(refresh_token) = session.refresh_token.as_deref().filter(|t| !t.is_empty()) else {
        return;
    };
    let url = with_route(&session.hub_url, HubRoutes::SIGN_OUT);
    let req = crate::http::request_json::<serde_json::Value>(
        &url,
        "POST",
        None,
        Some(serde_json::json!({ "refreshToken": refresh_token })),
    );
    match tokio::time::timeout(Duration::from_secs(10), req).await {
        Ok(Ok(_)) => {}
        Ok(Err(err)) => eprintln!("Could not end the session at the Hub: {err}"),
        Err(_) => eprintln!("Could not end the session at the Hub: timed out"),
    }
}

async fn save_auth_response(r: AuthResponse) -> Result<CliSession> {
    save_session(
        r.token,
        r.refresh_token,
        r.user,
        r.hub_url,
        r.relay_url,
        None,
    )
    .await
}

pub async fn refresh_cli_session(session: &CliSession) -> Result<CliSession> {
    let _lock = acquire_session_refresh_lock().await?;
    let session = newest_saved_session_for_refresh(session).await;
    let response = match refresh_auth_response(&session).await {
        Ok(response) => response,
        Err(err) if is_stale_refresh_token_error(&err) => {
            if let Some(saved) = newer_saved_session(&session).await {
                return Ok(saved);
            }
            if let Ok(resp) = exchange_instance_session(&session.hub_url, &session.token).await
                && let Ok(saved) = save_auth_response(resp).await
            {
                return Ok(saved);
            }
            return Err(CliError::Auth(format!("Session refresh failed: {err}")));
        }
        Err(err) => return Err(refresh_failure(err)),
    };
    save_auth_response(response).await
}

pub async fn refresh_session_in_memory(session: &CliSession) -> Result<CliSession> {
    let r = refresh_auth_response(session)
        .await
        .map_err(refresh_failure)?;
    Ok(CliSession {
        token: r.token,
        refresh_token: r.refresh_token,
        user: r.user,
        hub_url: r.hub_url,
        relay_url: r.relay_url,
        updated_at: unix_now_secs().to_string(),
        expires_at: crate::config::renewed_session_expires_at(),
    })
}

fn refresh_failure(err: CliError) -> CliError {
    if err.is_transient() {
        CliError::RelayTransient(format!(
            "Session refresh could not complete because xMatrix is unreachable or restarting; the session was kept: {err}"
        ))
    } else {
        CliError::Auth(format!("Session refresh failed: {err}"))
    }
}

struct SessionRefreshLock(PathBuf);

impl Drop for SessionRefreshLock {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

async fn acquire_session_refresh_lock() -> Result<SessionRefreshLock> {
    let dir = crate::config::config_dir();
    tokio::fs::create_dir_all(&dir).await?;
    let path = dir.join("session-refresh.lock");
    let deadline = tokio::time::Instant::now() + SESSION_REFRESH_LOCK_TIMEOUT;

    loop {
        match tokio::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
            .await
        {
            Ok(_) => return Ok(SessionRefreshLock(path)),
            Err(err) if err.kind() == std::io::ErrorKind::AlreadyExists => {
                let stale = tokio::fs::metadata(&path)
                    .await
                    .ok()
                    .and_then(|m| m.modified().ok())
                    .and_then(|t| SystemTime::now().duration_since(t).ok())
                    .is_some_and(|age| age.as_secs() >= SESSION_REFRESH_LOCK_STALE_SECS);
                if stale {
                    let _ = tokio::fs::remove_file(&path).await;
                    continue;
                }
                if tokio::time::Instant::now() >= deadline {
                    return Err(CliError::Auth(
                        "Timed out waiting for another xMatrix process to refresh the session"
                            .into(),
                    ));
                }
                tokio::time::sleep(SESSION_REFRESH_LOCK_RETRY_DELAY).await;
            }
            Err(err) => return Err(CliError::Io(err)),
        }
    }
}

async fn refresh_auth_response(session: &CliSession) -> Result<AuthResponse> {
    let refresh_token = session.refresh_token.as_deref().ok_or_else(|| {
        CliError::Auth("Saved session cannot be refreshed. Run: xmatrix login".into())
    })?;
    session_round_trip(crate::http::request_json(
        &with_route(&session.hub_url, HubRoutes::REFRESH),
        "POST",
        None,
        Some(serde_json::json!({ "refreshToken": refresh_token })),
    ))
    .await
}

async fn newer_saved_session(session: &CliSession) -> Option<CliSession> {
    let saved = crate::config::load_session_for_hub(&session.hub_url).await?;
    let newer = session.hub_url == saved.hub_url
        && session.user.id == saved.user.id
        && saved.updated_at.parse::<u64>().unwrap_or(0)
            >= session.updated_at.parse::<u64>().unwrap_or(0)
        && saved.refresh_token != session.refresh_token;
    newer.then_some(saved)
}

async fn newest_saved_session_for_refresh(session: &CliSession) -> CliSession {
    newer_saved_session(session)
        .await
        .unwrap_or_else(|| session.clone())
}

fn is_stale_refresh_token_error(err: &CliError) -> bool {
    let msg = err.to_string().to_ascii_lowercase();
    msg.contains("invalid refresh token")
        || msg.contains("already used")
        || msg.contains("refresh token")
}

fn extract_param(request: &str, param: &str) -> Option<String> {
    let query = request
        .lines()
        .next()?
        .split_whitespace()
        .nth(1)?
        .split('?')
        .nth(1)?;
    query.split('&').find_map(|pair| {
        let (k, v) = pair.split_once('=')?;
        (k == param).then(|| urlencoding::decode(v).unwrap_or_default().into_owned())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn callback_payload_and_refresh_outage_classification() {
        let payload: CliCallbackPayload =
            serde_json::from_str(r#"{"token":"access","refreshToken":"refresh","state":"state"}"#)
                .unwrap();
        assert_eq!(payload.refresh_token.as_deref(), Some("refresh"));

        let refusal = |status, retryable, message: &str| {
            CliError::HttpStatus(Box::new(crate::error::HttpStatusError {
                status,
                code: None,
                retryable,
                message: message.into(),
            }))
        };
        let outage = refresh_failure(refusal(503, true, "xMatrix is restarting; try again"));
        assert!(matches!(outage, CliError::RelayTransient(_)) && outage.is_transient());
        assert!(!outage.to_string().contains("Session refresh failed"));

        let refused = refresh_failure(refusal(401, false, "Invalid refresh token"));
        assert!(matches!(refused, CliError::Auth(_)));
        assert_eq!(
            refused.to_string(),
            "Session refresh failed: Invalid refresh token"
        );
        assert!(matches!(
            refresh_failure(refusal(503, false, "Internal error")),
            CliError::Auth(_)
        ));
    }
}
