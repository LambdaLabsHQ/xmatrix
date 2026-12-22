use std::sync::OnceLock;
use std::sync::atomic::{AtomicU8, Ordering};
use std::time::Duration;

use reqwest::header::{AUTHORIZATION, CONTENT_TYPE, HeaderMap, HeaderName, HeaderValue};

/// The MIME type without optional Content-Type parameters; keeps the server's case.
pub fn response_mime_type(response: &reqwest::Response) -> Option<&str> {
    response
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(';').next())
        .map(str::trim)
        .filter(|value| !value.is_empty())
}
use serde::de::DeserializeOwned;
use tokio_tungstenite::tungstenite::client::IntoClientRequest;

use crate::error::{CliError, HttpStatusError, Result};

pub(crate) const CLIENT_COMPATIBILITY_PROTOCOL_VERSION: u32 = 2;
pub(crate) const CLIENT_UPGRADE_REQUIRED_CLOSE_CODE: u16 = 4003;
pub(crate) const CLIENT_COMPONENT_HEADER: &str = "x-xmatrix-client-component";
pub(crate) const CLIENT_VERSION_HEADER: &str = "x-xmatrix-client-version";
pub(crate) const CLIENT_PROTOCOL_HEADER: &str = "x-xmatrix-client-protocol";
pub(crate) const CLIENT_PLATFORM_HEADER: &str = "x-xmatrix-client-platform";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum ClientComponent {
    Cli,
    Daemon,
}

static PROCESS_COMPONENT: AtomicU8 = AtomicU8::new(0);

impl ClientComponent {
    fn as_str(self) -> &'static str {
        match self {
            Self::Cli => "cli",
            Self::Daemon => "daemon",
        }
    }
}

pub fn mark_process_as_daemon() {
    PROCESS_COMPONENT.store(1, Ordering::Release);
}

pub(crate) fn process_client_component() -> ClientComponent {
    if PROCESS_COMPONENT.load(Ordering::Acquire) == 1 {
        ClientComponent::Daemon
    } else {
        ClientComponent::Cli
    }
}

pub(crate) fn client_platform_name(os: &str) -> &str {
    match os {
        "macos" => "darwin",
        "windows" => "win32",
        other => other,
    }
}

pub(crate) fn client_identity_headers(component: ClientComponent) -> HeaderMap {
    let mut headers = HeaderMap::new();
    headers.insert(
        HeaderName::from_static(CLIENT_COMPONENT_HEADER),
        HeaderValue::from_static(component.as_str()),
    );
    headers.insert(
        HeaderName::from_static(CLIENT_VERSION_HEADER),
        HeaderValue::from_static(crate::version::current()),
    );
    headers.insert(
        HeaderName::from_static(CLIENT_PROTOCOL_HEADER),
        HeaderValue::from_str(&CLIENT_COMPATIBILITY_PROTOCOL_VERSION.to_string())
            .expect("numeric protocol version is a valid header value"),
    );
    headers.insert(
        HeaderName::from_static(CLIENT_PLATFORM_HEADER),
        HeaderValue::from_str(client_platform_name(std::env::consts::OS))
            .expect("platform name is a valid header value"),
    );
    headers
}

/// Well inside the edge's own idle close, so a request is never written onto a
/// socket the peer has already dropped — the shape that surfaces as
/// `peer closed connection without sending TLS close_notify`.
const POOL_IDLE_TIMEOUT: Duration = Duration::from_secs(15);
const TCP_KEEPALIVE: Duration = Duration::from_secs(30);
/// Bounds only reaching the Hub. There is deliberately no whole-request
/// timeout: long polls and streamed bodies outlive any fixed budget.
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

static CLI_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
static DAEMON_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();

tokio::task_local! {
    /// The client requests inside [`on_fresh_connections`] are sent with.
    static FRESH_CONNECTION_CLIENT: reqwest::Client;
}

pub fn client() -> Result<reqwest::Client> {
    if let Ok(client) = FRESH_CONNECTION_CLIENT.try_with(Clone::clone) {
        return Ok(client);
    }
    client_for(process_client_component())
}

/// Runs `operation` with every Hub request on a connection of its own.
///
/// A request on a pooled connection waits for as long as the peer keeps
/// acknowledging it, and work that recovers from a lost connection must not
/// depend on the connections that may have been lost with it.
pub async fn on_fresh_connections<T>(operation: impl std::future::Future<Output = T>) -> Result<T> {
    let client = client_builder(process_client_component())
        .pool_max_idle_per_host(0)
        .build()?;
    Ok(FRESH_CONNECTION_CLIENT.scope(client, operation).await)
}

fn client_builder(component: ClientComponent) -> reqwest::ClientBuilder {
    reqwest::Client::builder()
        .default_headers(client_identity_headers(component))
        .redirect(reqwest::redirect::Policy::none())
        .pool_idle_timeout(POOL_IDLE_TIMEOUT)
        .tcp_keepalive(TCP_KEEPALIVE)
        .connect_timeout(CONNECT_TIMEOUT)
}

/// One pooled client per component, built once per process.
///
/// A `reqwest::Client` owns its connection pool, so building one per request —
/// which this did — means every call pays a fresh TLS handshake and no
/// connection is ever reused. At the daemon's steady request rate that is a
/// handshake storm against the Hub, and each handshake the edge drops
/// (`tls handshake eof`) took down the daemon's whole session and forced a
/// credential re-enrollment. Cloning is cheap: the client is internally shared.
pub(crate) fn client_for(component: ClientComponent) -> Result<reqwest::Client> {
    let cell = match component {
        ClientComponent::Cli => &CLI_CLIENT,
        ClientComponent::Daemon => &DAEMON_CLIENT,
    };
    if let Some(client) = cell.get() {
        return Ok(client.clone());
    }
    // Build outside `get_or_init` so a builder failure stays an error rather
    // than a panic; a lost race just drops the extra client.
    let built = client_builder(component).build()?;
    Ok(cell.get_or_init(|| built).clone())
}

/// Header carrying a caller-generated idempotency key so transient gateway
/// failures (502/503/504 without a Hub JSON verdict) can be safely replayed.
pub const IDEMPOTENCY_KEY_HEADER: &str = "x-xmatrix-idempotency-key";

/// Sends a request, replaying it only where a replay cannot duplicate an effect.
///
/// - A connect-phase failure — including a TLS handshake the peer drops — means
///   the request never reached the Hub, so it is replayed once even for a POST.
///   That single retry keeps one dropped handshake from being reported as a
///   dead Hub session: the daemon used to tear down its connection and
///   re-enroll, and in every such window the Hub queues agent launches.
/// - Over its allowance (429) the Hub says how long to wait. Waiting once is the
///   backoff a command loop needs; a second refusal is reported, not chased.
/// - A transient failure (502/503/504) is replayed up to
///   [`TRANSIENT_ATTEMPTS`] sends in all, honouring `Retry-After`, when the Hub
///   said `retryable: true` — it says so only where a replay is safe — or, with
///   no JSON verdict, when the request carries [`IDEMPOTENCY_KEY_HEADER`] or is
///   a GET/HEAD carrying `Retry-After`.
pub async fn send_with_retry(request: reqwest::RequestBuilder) -> Result<reqwest::Response> {
    let (client, request) = request.build_split();
    let mut request = request?;
    let safe_method = matches!(
        *request.method(),
        reqwest::Method::GET | reqwest::Method::HEAD
    );
    let has_idempotency_key = request
        .headers()
        .get(IDEMPOTENCY_KEY_HEADER)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| !value.trim().is_empty());
    let mut connect_retried = false;
    let mut rate_limit_waited = false;
    let mut sends = 1;
    loop {
        // A streaming body cannot be replayed; such a request is sent once.
        let replay = request.try_clone();
        let response = match client.execute(request).await {
            Err(error) if error.is_connect() && !connect_retried => match replay {
                Some(replay) => {
                    connect_retried = true;
                    request = replay;
                    continue;
                }
                None => return Err(error.into()),
            },
            result => result?,
        };
        let Some(replay) = replay else {
            return Ok(response);
        };
        if !rate_limit_waited && let Some(wait) = rate_limit_wait(&response) {
            rate_limit_waited = true;
            tokio::time::sleep(wait).await;
            request = replay;
            continue;
        }
        if sends >= TRANSIENT_ATTEMPTS || !transient_status(response.status().as_u16()) {
            return Ok(response);
        }
        let (response, body) = buffered(response).await?;
        let retry_after = response
            .headers()
            .get(reqwest::header::RETRY_AFTER)
            .and_then(|value| value.to_str().ok());
        match transient_retry_wait(
            response.status().as_u16(),
            retry_after,
            &body,
            safe_method,
            has_idempotency_key,
            sends,
        ) {
            Some(wait) => {
                tokio::time::sleep(crate::backoff::jitter_above(wait, MAX_TRANSIENT_WAIT)).await;
                sends += 1;
                request = replay;
            }
            None => return Ok(response),
        }
    }
}

/// Sends in all, the first included, for a request the Hub calls transient.
const TRANSIENT_ATTEMPTS: u32 = 3;
/// The longest a single transient replay waits, whatever `Retry-After` asks.
const MAX_TRANSIENT_WAIT: Duration = Duration::from_secs(30);
/// The wait before the first replay when the Hub names none; it doubles.
const DEFAULT_TRANSIENT_WAIT: Duration = Duration::from_secs(1);

/// Statuses the Hub, or the edge in front of it, answers a passing outage with.
fn transient_status(status: u16) -> bool {
    matches!(status, 502..=504)
}

/// How long to wait before replaying a transient failure; `None` when the
/// reply must be reported. `sends` counts the sends already made.
fn transient_retry_wait(
    status: u16,
    retry_after: Option<&str>,
    body: &[u8],
    safe_method: bool,
    has_idempotency_key: bool,
    sends: u32,
) -> Option<Duration> {
    if sends >= TRANSIENT_ATTEMPTS || !transient_status(status) {
        return None;
    }
    let verdict = serde_json::from_slice::<serde_json::Value>(body)
        .ok()
        .and_then(|value| value.get("retryable").and_then(serde_json::Value::as_bool));
    let retry_after = retry_after.and_then(parse_retry_after);
    let replay = match verdict {
        Some(retryable) => retryable,
        None => has_idempotency_key || (safe_method && retry_after.is_some()),
    };
    replay.then(|| {
        retry_after
            .unwrap_or_else(|| DEFAULT_TRANSIENT_WAIT.saturating_mul(1u32 << (sends - 1).min(4)))
            .min(MAX_TRANSIENT_WAIT)
    })
}

/// `Retry-After` in delta-seconds, the form the Hub sends.
fn parse_retry_after(value: &str) -> Option<Duration> {
    value.trim().parse::<u64>().ok().map(Duration::from_secs)
}

/// Reads a reply's body so it can be inspected, returning an equivalent reply
/// for the caller to report.
async fn buffered(response: reqwest::Response) -> Result<(reqwest::Response, Vec<u8>)> {
    let status = response.status();
    let headers = response.headers().clone();
    let body = response.bytes().await?.to_vec();
    let mut rebuilt = tokio_tungstenite::tungstenite::http::Response::builder().status(status);
    if let Some(slot) = rebuilt.headers_mut() {
        *slot = headers;
    }
    let rebuilt = rebuilt
        .body(body.clone())
        .map_err(|error| CliError::Http(format!("Invalid Hub reply: {error}")))?;
    Ok((reqwest::Response::from(rebuilt), body))
}

/// The longest a single request waits out a rate limit before retrying.
const MAX_RATE_LIMIT_WAIT: Duration = Duration::from_secs(60);

/// How long a 429 asks the caller to wait, bounded; `None` for any other reply.
fn rate_limit_wait(response: &reqwest::Response) -> Option<Duration> {
    if response.status() != reqwest::StatusCode::TOO_MANY_REQUESTS {
        return None;
    }
    let wait = response
        .headers()
        .get(reqwest::header::RETRY_AFTER)
        .and_then(|value| value.to_str().ok())
        .and_then(parse_retry_after);
    Some(wait.map_or(MAX_RATE_LIMIT_WAIT, |wait| wait.min(MAX_RATE_LIMIT_WAIT)))
}

pub(crate) async fn websocket_request(
    url: &str,
    component: ClientComponent,
) -> Result<tokio_tungstenite::tungstenite::http::Request<()>> {
    let mut request = url.into_client_request()?;
    let headers = request.headers_mut();
    headers.insert(
        CLIENT_COMPONENT_HEADER,
        component.as_str().parse().map_err(|error| {
            CliError::Relay(format!("Invalid client component header: {error}"))
        })?,
    );
    headers.insert(
        CLIENT_VERSION_HEADER,
        crate::version::current()
            .parse()
            .map_err(|error| CliError::Relay(format!("Invalid client version header: {error}")))?,
    );
    headers.insert(
        CLIENT_PROTOCOL_HEADER,
        CLIENT_COMPATIBILITY_PROTOCOL_VERSION
            .to_string()
            .parse()
            .map_err(|error| CliError::Relay(format!("Invalid client protocol header: {error}")))?,
    );
    headers.insert(
        CLIENT_PLATFORM_HEADER,
        client_platform_name(std::env::consts::OS)
            .parse()
            .map_err(|error| CliError::Relay(format!("Invalid client platform header: {error}")))?,
    );
    Ok(request)
}

pub(crate) fn websocket_connect_error(
    context: &str,
    error: tokio_tungstenite::tungstenite::Error,
) -> CliError {
    if let tokio_tungstenite::tungstenite::Error::Http(response) = &error
        && response.status() == tokio_tungstenite::tungstenite::http::StatusCode::UPGRADE_REQUIRED
    {
        let message = response
            .body()
            .as_deref()
            .and_then(|body| serde_json::from_slice::<serde_json::Value>(body).ok())
            .and_then(|value| {
                value
                    .get("error")
                    .and_then(serde_json::Value::as_str)
                    .map(str::to_string)
            })
            .unwrap_or_else(|| {
                "This xMatrix client is no longer compatible. Run `xmatrix update` before reconnecting."
                    .to_string()
            });
        return CliError::UpgradeRequired(message);
    }
    // A handshake the Hub answered with a client error is its refusal; any
    // other failure — no route, a dropped TLS handshake, a 5xx from a
    // restarting Hub — is an outage a redial can get past.
    let refused = matches!(&error, tokio_tungstenite::tungstenite::Error::Http(response)
        if response.status().is_client_error()
            && !matches!(response.status().as_u16(), 408 | 429));
    let reason = format!("{context}: {error}");
    if refused {
        CliError::Relay(reason)
    } else {
        CliError::RelayTransient(reason)
    }
}

pub(crate) fn is_upgrade_required_close(
    frame: Option<&tokio_tungstenite::tungstenite::protocol::CloseFrame>,
) -> bool {
    frame.is_some_and(|frame| u16::from(frame.code) == CLIENT_UPGRADE_REQUIRED_CLOSE_CODE)
}

/// Send one broker request over the daemon's Unix socket.
///
/// `Ok(None)` means there is no socket to use and the caller should fall back to
/// TCP. A socket that exists but refuses is reported before falling back: a
/// transport that silently disappears is how a broken daemon looks healthy.
#[cfg(unix)]
async fn request_daemon_json_over_socket(
    path: &str,
    capability: &str,
    body: &serde_json::Value,
) -> std::result::Result<Option<serde_json::Value>, DaemonBrokerRequestError> {
    if crate::config::agent_cli_hub().is_some() {
        return Ok(None);
    }
    let record = match crate::daemon_record::read_record() {
        Ok(record) => match record {
            Some(record) => record,
            None => return Ok(None),
        },
        Err(error) => {
            eprintln!("⚠ daemon record unusable, using the TCP Hub broker: {error}");
            return Ok(None);
        }
    };
    let Some(socket) = record.request_broker_socket else {
        return Ok(None);
    };
    let stream = match tokio::net::UnixStream::connect(&socket).await {
        Ok(stream) => stream,
        Err(error) => {
            eprintln!("⚠ daemon request socket {socket} unavailable, using TCP: {error}");
            return Ok(None);
        }
    };
    daemon_json_over_stream(stream, path, capability, body)
        .await
        .map(Some)
}

/// Whether the daemon on the other end serves this route at all.
///
/// A daemon built before a route answers it through its fallback arm, which
/// wrote `200 OK` with `{"error":"not found"}`; one built after answers `404`.
/// Both mean "this daemon is too old for what you asked", and only the second
/// used to be recognised, so the upgrade hint never reached anyone.
fn daemon_route_is_unserved(status: u16, error: Option<&str>) -> bool {
    status == 404 || error == Some("not found")
}

/// The request/response half, over whichever stream the caller connected.
#[cfg(unix)]
async fn daemon_json_over_stream<S: tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin>(
    mut stream: S,
    path: &str,
    capability: &str,
    body: &serde_json::Value,
) -> std::result::Result<serde_json::Value, DaemonBrokerRequestError> {
    use tokio::io::AsyncWriteExt as _;
    let encoded = serde_json::to_vec(body).map_err(|err| {
        DaemonBrokerRequestError::Other(CliError::Auth(format!(
            "Invalid local daemon Hub request: {err}"
        )))
    })?;
    let mut request = format!(
        "POST {path} HTTP/1.1\r\nhost: localhost\r\nx-xmatrix-request-capability: {capability}\r\n\
         content-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
        encoded.len(),
    )
    .into_bytes();
    request.extend_from_slice(&encoded);
    stream.write_all(&request).await.map_err(|err| {
        DaemonBrokerRequestError::Other(CliError::Auth(format!(
            "Local daemon Hub request failed: {err}"
        )))
    })?;
    stream.flush().await.map_err(|err| {
        DaemonBrokerRequestError::Other(CliError::Auth(format!(
            "Local daemon Hub request failed: {err}"
        )))
    })?;

    let (status, response) = crate::local_http_response::read_local_http_response(&mut stream)
        .await
        .map_err(DaemonBrokerRequestError::Other)?;
    #[derive(serde::Deserialize)]
    struct BrokerResponse {
        #[serde(default)]
        value: Option<serde_json::Value>,
        #[serde(default)]
        error: Option<String>,
        #[serde(default)]
        reason: Option<String>,
    }
    let payload: BrokerResponse = serde_json::from_slice(&response).map_err(|err| {
        DaemonBrokerRequestError::Other(CliError::Auth(format!(
            "Invalid local daemon Hub broker response: {err}"
        )))
    })?;
    if path == "/request/send-recovery"
        && daemon_route_is_unserved(status, payload.error.as_deref())
    {
        return Err(DaemonBrokerRequestError::Other(CliError::UpgradeRequired(
            "This daemon does not support send recovery".into(),
        )));
    }
    if status == 401 {
        return Err(DaemonBrokerRequestError::Unauthorized {
            message: payload.error.unwrap_or_else(|| {
                format!("Local daemon Hub broker rejected the request ({status})")
            }),
            reason: payload.reason,
        });
    }
    if !(200..300).contains(&status) || payload.error.is_some() {
        return Err(DaemonBrokerRequestError::Other(CliError::Http(
            payload.error.unwrap_or_else(|| {
                format!("Local daemon Hub broker rejected the request ({status})")
            }),
        )));
    }
    Ok(payload.value.unwrap_or(serde_json::Value::Null))
}

pub async fn request_json<T: DeserializeOwned>(
    url: &str,
    method: &str,
    token: Option<&str>,
    body: Option<serde_json::Value>,
) -> Result<T> {
    match request_json_direct(url, method, token, body).await? {
        JsonReply::Accepted(value) => Ok(value),
        JsonReply::Refused { error, .. } => Err(error),
    }
}

/// A direct Hub reply that keeps the HTTP status of a refusal, for callers that
/// must tell a definitive client error from a server error or lost response.
pub enum JsonReply<T> {
    Accepted(T),
    Refused { status: u16, error: CliError },
}

impl<T> JsonReply<T> {
    /// A 4xx other than timeout/rate limit: the Hub decided, nothing is pending.
    pub fn is_definitive_refusal(&self) -> bool {
        matches!(self, Self::Refused { status, .. }
            if (400..500).contains(status) && *status != 408 && *status != 429)
    }
}

/// Like [`request_json`] without the daemon request broker hop, which the
/// daemon itself never takes, returning refusals with their status.
pub async fn request_json_direct<T: DeserializeOwned>(
    url: &str,
    method: &str,
    token: Option<&str>,
    body: Option<serde_json::Value>,
) -> Result<JsonReply<T>> {
    let client = client()?;

    let mut req = match method {
        "POST" => client.post(url),
        "PUT" => client.put(url),
        "PATCH" => client.patch(url),
        "DELETE" => client.delete(url),
        _ => client.get(url),
    };

    req = req.header(CONTENT_TYPE, "application/json");

    if let Some(t) = token {
        req = req.header(AUTHORIZATION, format!("Bearer {t}"));
    }

    if let Some(b) = body {
        req = req.json(&b);
    }

    let response = send_with_retry(req).await?;
    let status = response.status();

    if status.is_redirection() || status.is_client_error() || status.is_server_error() {
        let error = response_rejection_error(response).await;
        return Ok(JsonReply::Refused {
            status: status.as_u16(),
            error,
        });
    }

    let payload = response.json::<T>().await?;
    Ok(JsonReply::Accepted(payload))
}

/// Keep on-disk v1 journals stable. Translate only at submission, including a
/// retry from an older journal. Both paths retain the original operation ID.
pub fn document_append_payload(mut input: serde_json::Value) -> serde_json::Value {
    if let Some(fields) = input.as_object_mut() {
        for (old, new) in [
            ("clientMessageId", "opId"),
            ("body", "insertText"),
            ("afterMessageId", "afterBlockId"),
            ("underMessageId", "underBlockId"),
            ("replyToMessageId", "replyToBlockId"),
        ] {
            if let Some(value) = fields.remove(old) {
                fields.insert(new.to_owned(), value);
            }
        }
    }
    input
}

/// Explicit Agent sends use the daemon's private recovery journal when present.
/// Older daemons ignore the optional flag and retain their existing behavior.
pub async fn request_journaled_message<T: DeserializeOwned>(
    url: &str,
    token: &str,
    body: serde_json::Value,
    agent_send: bool,
) -> Result<T> {
    if agent_send && let Some((broker_url, capability)) = crate::access::daemon_request_broker() {
        // A running v1 broker still expects the legacy envelope, including
        // its path. The current daemon selects the document route itself
        // after authorizing the Run and saving the journal.
        let broker_target = url
            .strip_suffix("/document/append")
            .map(|base| format!("{base}/messages"));
        match request_json_via_daemon(
            &broker_url,
            &capability,
            broker_target.as_deref().unwrap_or(url),
            "POST",
            Some(token),
            Some(body.clone()),
            true,
        )
        .await
        {
            Ok(value) => return Ok(value),
            Err(err) if agent_send_may_use_run_token(&err) => {
                // The Run token is already this Agent's Hub credential. A
                // request-broker 401 (stale locator, hashed-key mismatch, or
                // an unrelated process on the spawn-time port) must not block
                // the send or fall through to the launching human.
            }
            Err(err) => return Err(err),
        }
    }
    if agent_send {
        return request_json(url, "POST", Some(token), Some(document_append_payload(body))).await;
    }
    request_json(url, "POST", Some(token), Some(body)).await
}

fn agent_send_may_use_run_token(err: &CliError) -> bool {
    match err.http_message().or(match err {
        CliError::Auth(message) => Some(message.as_str()),
        _ => None,
    }) {
        Some(message) => {
            let message = message.to_ascii_lowercase();
            message.contains("unauthorized")
                || message.contains("capability not granted")
                || message.contains("capability_not_granted")
        }
        _ => false,
    }
}

async fn request_json_via_daemon<T: DeserializeOwned>(
    broker_url: &str,
    capability: &str,
    url: &str,
    method: &str,
    token: Option<&str>,
    body: Option<serde_json::Value>,
    journal_send: bool,
) -> Result<T> {
    request_daemon_json(
        broker_url,
        capability,
        "/request/hub-json",
        serde_json::json!({
            "url": url, "method": method, "token": token, "body": body, "journalSend": journal_send,
        }),
    )
    .await
}

pub async fn recover_message_send<T: DeserializeOwned>(
    hub_url: &str,
    channel_id: &str,
    message_id: &str,
) -> Result<T> {
    let (broker_url, capability) = crate::access::daemon_request_broker().ok_or_else(|| {
        CliError::Auth("Send recovery requires the original Agent's daemon Run capability".into())
    })?;
    request_daemon_json(
        &broker_url,
        &capability,
        "/request/send-recovery",
        serde_json::json!({
            "hubUrl": hub_url, "channelId": channel_id, "messageId": message_id,
        }),
    )
    .await
}

async fn request_daemon_json<T: DeserializeOwned>(
    broker_url: &str,
    capability: &str,
    path: &str,
    body: serde_json::Value,
) -> Result<T> {
    match request_daemon_json_once(broker_url, capability, path, body.clone()).await {
        Ok(value) => Ok(value),
        Err(first_error) if first_error.should_rediscover_capability() => {
            match crate::access::rediscovered_daemon_request_capability(capability) {
                crate::access::DaemonRequestCapabilityRediscovery::Replacement {
                    url,
                    capability: rediscovered_capability,
                } => match request_daemon_json_once(&url, &rediscovered_capability, path, body)
                    .await
                {
                    Ok(value) => Ok(value),
                    Err(second_error) => Err(annotate_refused_after_rediscovery(second_error)),
                },
                crate::access::DaemonRequestCapabilityRediscovery::Ambiguous { distinct_count } => {
                    Err(annotate_ambiguous_rediscovery(
                        first_error.into_cli_error(),
                        distinct_count,
                    ))
                }
                crate::access::DaemonRequestCapabilityRediscovery::Unreadable { detail } => Err(
                    annotate_unreadable_rediscovery(first_error.into_cli_error(), detail),
                ),
                crate::access::DaemonRequestCapabilityRediscovery::None => {
                    Err(annotate_no_replacement_found(first_error.into_cli_error()))
                }
            }
        }
        Err(err) => Err(err.into_cli_error()),
    }
}

#[derive(Debug)]
enum DaemonBrokerRequestError {
    /// HTTP 401 from the request broker. `reason` is machine-readable when the
    /// daemon is new enough (`capability_not_granted` / `capability_malformed`);
    /// older daemons leave it empty. Unauthorized has always been a real 401
    /// early-return — including on 0.16.279 — so status alone is enough.
    Unauthorized {
        message: String,
        reason: Option<String>,
    },
    Other(CliError),
}

impl DaemonBrokerRequestError {
    fn should_rediscover_capability(&self) -> bool {
        match self {
            // Only opt out when the daemon explicitly said the caller presented
            // junk. Missing reason (old daemon) and future unknown reasons retry
            // — otherwise a newer daemon's new reason would leave an older
            // client unable to rediscover.
            Self::Unauthorized { reason, .. } => reason.as_deref() != Some("capability_malformed"),
            Self::Other(_) => false,
        }
    }

    fn into_cli_error(self) -> CliError {
        match self {
            Self::Unauthorized { message, .. } => CliError::Http(message),
            Self::Other(error) => error,
        }
    }
}

fn annotate_no_replacement_found(error: CliError) -> CliError {
    match error {
        CliError::Http(message) => CliError::Http(format!(
            "{message}: registry rediscovery found no replacement verifier key for this Run"
        )),
        CliError::Auth(message) => CliError::Auth(format!(
            "{message}: registry rediscovery found no replacement verifier key for this Run"
        )),
        other => other,
    }
}

fn annotate_ambiguous_rediscovery(error: CliError, distinct_count: usize) -> CliError {
    match error {
        CliError::Http(message) => CliError::Http(format!(
            "{message}: registry rediscovery found {distinct_count} distinct verifier keys for this Run and declined to choose"
        )),
        CliError::Auth(message) => CliError::Auth(format!(
            "{message}: registry rediscovery found {distinct_count} distinct verifier keys for this Run and declined to choose"
        )),
        other => other,
    }
}

fn annotate_unreadable_rediscovery(error: CliError, detail: String) -> CliError {
    match error {
        CliError::Http(message) => CliError::Http(format!(
            "{message}: registry rediscovery could not read persisted Run state ({detail})"
        )),
        CliError::Auth(message) => CliError::Auth(format!(
            "{message}: registry rediscovery could not read persisted Run state ({detail})"
        )),
        other => other,
    }
}

fn annotate_refused_after_rediscovery(error: DaemonBrokerRequestError) -> CliError {
    let error = error.into_cli_error();
    match error {
        CliError::Http(message) => CliError::Http(format!(
            "{message}: registry rediscovery found a replacement verifier key but this daemon still refused it"
        )),
        CliError::Auth(message) => CliError::Auth(format!(
            "{message}: registry rediscovery found a replacement verifier key but this daemon still refused it"
        )),
        other => other,
    }
}

async fn request_daemon_json_once<T: DeserializeOwned>(
    broker_url: &str,
    capability: &str,
    path: &str,
    body: serde_json::Value,
) -> std::result::Result<T, DaemonBrokerRequestError> {
    #[derive(serde::Deserialize)]
    struct BrokerResponse {
        #[serde(default)]
        value: Option<serde_json::Value>,
        #[serde(default)]
        error: Option<String>,
        #[serde(default)]
        reason: Option<String>,
    }

    // Prefer the daemon's Unix socket when it recorded one. `reqwest` speaks
    // only TCP, so the socket path writes the request itself — the same shape
    // the auth broker client already uses — rather than adding a second HTTP
    // client dependency for one transport.
    #[cfg(unix)]
    if let Some(value) = request_daemon_json_over_socket(path, capability, &body).await? {
        return serde_json::from_value::<T>(value).map_err(|err| {
            DaemonBrokerRequestError::Other(CliError::Auth(format!(
                "Invalid local daemon Hub broker response: {err}"
            )))
        });
    }

    let request = reqwest::Client::new()
        .post(format!("{broker_url}{path}"))
        .header("x-xmatrix-request-capability", capability)
        .json(&body);
    let request = if path == "/request/send-recovery" {
        request.timeout(std::time::Duration::from_secs(75))
    } else {
        request
    };
    let response = request.send().await.map_err(|err| {
        DaemonBrokerRequestError::Other(CliError::Auth(format!(
            "Local daemon Hub broker unavailable: {err}"
        )))
    })?;
    let status = response.status();
    let payload: BrokerResponse = response.json().await.map_err(|err| {
        DaemonBrokerRequestError::Other(CliError::Auth(format!(
            "Invalid local daemon Hub broker response: {err}"
        )))
    })?;
    if path == "/request/send-recovery"
        && daemon_route_is_unserved(status.as_u16(), payload.error.as_deref())
    {
        return Err(DaemonBrokerRequestError::Other(CliError::UpgradeRequired(
            "This daemon does not support send recovery".into(),
        )));
    }
    if status.as_u16() == 401 {
        return Err(DaemonBrokerRequestError::Unauthorized {
            message: payload
                .error
                .unwrap_or_else(|| format!("Local daemon Hub broker failed with {status}")),
            reason: payload.reason,
        });
    }
    if !status.is_success() || payload.error.is_some() {
        return Err(DaemonBrokerRequestError::Other(CliError::Http(
            payload
                .error
                .unwrap_or_else(|| format!("Local daemon Hub broker failed with {status}")),
        )));
    }
    serde_json::from_value(payload.value.ok_or_else(|| {
        DaemonBrokerRequestError::Other(CliError::Http(
            "Local daemon Hub broker returned no value".into(),
        ))
    })?)
    .map_err(|err| DaemonBrokerRequestError::Other(CliError::Json(err)))
}

pub async fn put_bytes<T: DeserializeOwned>(
    url: &str,
    token: &str,
    content_type: &str,
    checksum_sha256: &str,
    body: Vec<u8>,
) -> Result<T> {
    let request = client()?
        .put(url)
        .header(AUTHORIZATION, format!("Bearer {token}"))
        .header(CONTENT_TYPE, content_type)
        .header("x-xmatrix-content-sha256", checksum_sha256)
        .body(body);
    let response = send_with_retry(request).await?;
    let status = response.status();
    if status.is_redirection() || status.is_client_error() || status.is_server_error() {
        return Err(response_rejection_error(response).await);
    }
    Ok(response.json::<T>().await?)
}

/// Accept only a successful status before callers consume a media body.
pub(crate) async fn require_success(response: reqwest::Response) -> Result<reqwest::Response> {
    let status = response.status();
    if !status.is_success() {
        let text = response.text().await.unwrap_or_default();
        return Err(response_status_error(status, &text));
    }
    Ok(response)
}

/// JSON endpoints read the refusal body into the error.
async fn response_rejection_error(response: reqwest::Response) -> CliError {
    let status = response.status();
    let text = response.text().await.unwrap_or_default();
    response_status_error(status, &text)
}

pub(crate) fn response_status_error(status: reqwest::StatusCode, body: &str) -> CliError {
    let response = serde_json::from_str::<serde_json::Value>(body).ok();
    let detail = response
        .as_ref()
        .and_then(|value| {
            value
                .get("error")
                .and_then(|error| error.as_str().map(str::to_string))
        })
        .unwrap_or_else(|| format!("Request failed with status {status}"));
    let detail = match response
        .as_ref()
        .and_then(|value| channel_catalog_timeout_boundary(status, value))
    {
        Some(boundary) => format!("{detail} (boundary: {boundary})"),
        None => detail,
    };
    if status == reqwest::StatusCode::UPGRADE_REQUIRED {
        return CliError::UpgradeRequired(detail);
    }
    let field = |name: &str| response.as_ref().and_then(|value| value.get(name));
    CliError::HttpStatus(Box::new(HttpStatusError {
        status: status.as_u16(),
        code: field("code")
            .and_then(serde_json::Value::as_str)
            .map(str::to_string),
        // The Hub marks only an outage or a rate limit retryable; the flag on
        // any other status is not a verdict this client acts on.
        retryable: (transient_status(status.as_u16())
            || status == reqwest::StatusCode::TOO_MANY_REQUESTS)
            && field("retryable").and_then(serde_json::Value::as_bool) == Some(true),
        message: detail,
    }))
}

fn channel_catalog_timeout_boundary(
    status: reqwest::StatusCode,
    response: &serde_json::Value,
) -> Option<&str> {
    if status != reqwest::StatusCode::SERVICE_UNAVAILABLE
        || response.get("code").and_then(serde_json::Value::as_str)
            != Some("channel_catalog_timeout")
    {
        return None;
    }
    let boundary = response.get("boundary")?.as_str()?;
    matches!(
        boundary,
        "directory" | "authority_page" | "revision_probe" | "projection" | "runtime_presence"
    )
    .then_some(boundary)
}

/// Normalize a Hub origin while preserving each caller's CLI diagnostics.
pub fn normalize_hub_origin(value: &str, parse_error: &str, origin_error: &str) -> Result<String> {
    let parsed =
        reqwest::Url::parse(value.trim()).map_err(|_| CliError::Auth(parse_error.to_string()))?;
    if !matches!(parsed.scheme(), "http" | "https")
        || parsed.host_str().is_none()
        || !parsed.username().is_empty()
        || parsed.password().is_some()
        || !matches!(parsed.path(), "" | "/")
        || parsed.query().is_some()
        || parsed.fragment().is_some()
    {
        return Err(CliError::Auth(origin_error.to_string()));
    }
    Ok(parsed.origin().ascii_serialization())
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::Ordering;

    use serde_json::{Value, json};
    use tokio_tungstenite::tungstenite::{self, http::StatusCode};

    use super::*;
    use crate::test_support::{http_json, http_reply, spawn_http_replies};

    const RESTARTING: &[u8] =
        br#"{"error":"xMatrix is restarting; try again","code":"service_restarting","retryable":true}"#;

    fn reply(status: u16, retry_after: Option<&str>) -> reqwest::Response {
        let mut resp = tungstenite::http::Response::builder().status(status);
        if let Some(value) = retry_after {
            resp = resp.header("retry-after", value);
        }
        reqwest::Response::from(resp.body(Vec::<u8>::new()).unwrap())
    }

    fn ws_err(status: StatusCode, body: Option<Vec<u8>>) -> CliError {
        let resp = tungstenite::http::Response::builder()
            .status(status)
            .body(body)
            .unwrap();
        websocket_connect_error(
            "WebSocket handshake failed",
            tungstenite::Error::Http(Box::new(resp)),
        )
    }

    #[tokio::test]
    async fn identity_headers_run_token_fallback_and_ws_errors() {
        for (err, expected) in [
            (CliError::Http("unauthorized".into()), true),
            (CliError::Auth("unauthorized".into()), true),
            (
                CliError::Http("unauthorized: capability not granted by this daemon".into()),
                true,
            ),
            (
                CliError::Http(
                    "unauthorized: registry rediscovery found no replacement verifier key".into(),
                ),
                true,
            ),
            (
                CliError::Http("principal cannot access this channel".into()),
                false,
            ),
            (CliError::Launch("A message needs a body".into()), false),
        ] {
            assert_eq!(agent_send_may_use_run_token(&err), expected);
        }

        let check = |h: &reqwest::header::HeaderMap, comp: &str| {
            assert_eq!(h.get(CLIENT_COMPONENT_HEADER).unwrap(), comp);
            assert_eq!(
                h.get(CLIENT_VERSION_HEADER).unwrap(),
                crate::version::current()
            );
            assert_eq!(h.get(CLIENT_PROTOCOL_HEADER).unwrap(), "2");
        };
        check(&client_identity_headers(ClientComponent::Cli), "cli");
        check(&client_identity_headers(ClientComponent::Daemon), "daemon");
        let ws = websocket_request(
            "wss://hub.example/ws/machine-daemons",
            ClientComponent::Daemon,
        )
        .await
        .unwrap();
        check(ws.headers(), "daemon");

        let up = ws_err(
            StatusCode::UPGRADE_REQUIRED,
            Some(br#"{"error":"Run xmatrix update before reconnecting."}"#.to_vec()),
        );
        assert!(
            matches!(up, CliError::UpgradeRequired(m) if m == "Run xmatrix update before reconnecting.")
        );
        let denied = ws_err(StatusCode::FORBIDDEN, None);
        assert!(matches!(denied, CliError::Relay(_)) && !denied.is_transient());
        assert!(ws_err(StatusCode::SERVICE_UNAVAILABLE, None).is_transient());
        let closed = websocket_connect_error(
            "WebSocket handshake failed",
            tungstenite::Error::ConnectionClosed,
        );
        assert!(closed.is_transient());
        assert_eq!(
            closed.to_string(),
            "WebSocket handshake failed: Connection closed normally"
        );
    }

    #[test]
    fn status_errors_rate_limits_and_retry_verdicts() {
        let s = Duration::from_secs;
        for (st, ra, want) in [
            (429, Some("5"), Some(s(5))),
            (429, Some("3600"), Some(MAX_RATE_LIMIT_WAIT)),
            (429, None, Some(MAX_RATE_LIMIT_WAIT)),
            (503, Some("5"), None),
            (200, None, None),
        ] {
            assert_eq!(rate_limit_wait(&reply(st, ra)), want);
        }
        for (raw, want) in [
            ("5", Some(s(5))),
            (" 0 ", Some(Duration::ZERO)),
            ("Wed, 21 Oct 2015 07:28:00 GMT", None),
            ("-1", None),
            ("", None),
        ] {
            assert_eq!(parse_retry_after(raw), want);
        }

        let refusal = |st: u16, body: &str| {
            response_status_error(reqwest::StatusCode::from_u16(st).unwrap(), body)
        };
        let err = refusal(503, std::str::from_utf8(RESTARTING).unwrap());
        assert_eq!(err.to_string(), "xMatrix is restarting; try again");
        assert!(err.is_transient());
        assert_eq!(
            err.http_status(),
            Some(&HttpStatusError {
                status: 503,
                code: Some("service_restarting".into()),
                retryable: true,
                message: "xMatrix is restarting; try again".into(),
            })
        );
        for (st, body) in [
            (
                500,
                r#"{"error":"Internal error","code":"internal_error","retryable":false}"#,
            ),
            (403, r#"{"error":"forbidden","retryable":true}"#),
            (503, r#"{"error":"unavailable"}"#),
            (502, "<html>bad gateway</html>"),
        ] {
            let e = refusal(st, body);
            assert!(!e.is_transient() && e.http_status().map(|x| x.status) == Some(st));
        }
        assert_eq!(
            refusal(502, "<html>bad gateway</html>").to_string(),
            "Request failed with status 502 Bad Gateway"
        );

        let refused: &[u8] = br#"{"error":"Internal error","retryable":false}"#;
        let edge: &[u8] = b"<html>503 Service Unavailable</html>";
        for (st, ra, body, safe, idem, att, want) in [
            (503, Some("2"), RESTARTING, true, false, 1, Some(s(2))),
            (503, Some("2"), RESTARTING, false, false, 1, Some(s(2))),
            (503, None, RESTARTING, false, false, 1, Some(s(1))),
            (503, None, RESTARTING, false, false, 2, Some(s(2))),
            (
                503,
                Some("3600"),
                RESTARTING,
                true,
                false,
                1,
                Some(MAX_TRANSIENT_WAIT),
            ),
            (
                503,
                Some("1"),
                RESTARTING,
                true,
                false,
                TRANSIENT_ATTEMPTS - 1,
                Some(s(1)),
            ),
            (
                503,
                Some("1"),
                RESTARTING,
                true,
                false,
                TRANSIENT_ATTEMPTS,
                None,
            ),
            (503, Some("1"), refused, true, true, 1, None),
            (503, None, edge, true, false, 1, None),
        ] {
            assert_eq!(transient_retry_wait(st, ra, body, safe, idem, att), want);
        }
        for st in [502, 503, 504] {
            assert_eq!(
                transient_retry_wait(st, Some("3"), edge, true, false, 1),
                Some(s(3))
            );
            assert_eq!(
                transient_retry_wait(st, Some("3"), edge, false, false, 1),
                None
            );
            assert_eq!(
                transient_retry_wait(st, None, b"Bad", false, true, 1),
                Some(s(1))
            );
        }
        for st in [400, 404, 409, 500] {
            assert_eq!(
                transient_retry_wait(st, Some("1"), RESTARTING, true, true, 1),
                None
            );
        }
    }

    #[tokio::test]
    async fn http_retry_and_buffered_response_end_to_end() {
        let hdrs = "content-type: application/json\r\nretry-after: 0\r\n";
        let rest = http_reply("503 Service Unavailable", hdrs, RESTARTING);
        let refused = http_reply(
            "503 Service Unavailable",
            hdrs,
            br#"{"error":"Internal error","code":"failed","retryable":false}"#,
        );
        let edge_502 = http_reply(
            "502 Bad Gateway",
            "content-type: text/plain\r\nretry-after: 0\r\n",
            b"Bad",
        );
        let ok = http_json("200 OK", r#"{"ok":true}"#);

        for (idem, want_status, want_calls) in [
            (Some("idem-502-1"), reqwest::StatusCode::OK, 2),
            (None, reqwest::StatusCode::BAD_GATEWAY, 1),
        ] {
            let (addr, n, _) = spawn_http_replies(vec![edge_502.clone(), ok.clone()]).await;
            let mut req = client()
                .unwrap()
                .post(format!("http://{addr}/api/f"))
                .body(r#"{"b":1}"#);
            if let Some(key) = idem {
                req = req.header(IDEMPOTENCY_KEY_HEADER, key);
            }
            assert_eq!(send_with_retry(req).await.unwrap().status(), want_status);
            assert_eq!(n.load(Ordering::SeqCst), want_calls);
        }

        let (addr, n, _) = spawn_http_replies(vec![rest.clone(), rest.clone(), ok.clone()]).await;
        let url = format!("http://{addr}/api/f");
        let body: Value = request_json(&url, "POST", None, Some(json!({"n": 1})))
            .await
            .unwrap();
        assert_eq!((body, n.load(Ordering::SeqCst)), (json!({"ok": true}), 3));

        let (addr, n, _) =
            spawn_http_replies(vec![rest.clone(), rest.clone(), rest, ok.clone()]).await;
        let err = request_json::<Value>(&format!("http://{addr}/api/f"), "POST", None, None)
            .await
            .unwrap_err();
        assert_eq!(n.load(Ordering::SeqCst), 3);
        assert_eq!(err.to_string(), "xMatrix is restarting; try again");
        let st = err.http_status().unwrap();
        assert!(st.status == 503 && st.code.as_deref() == Some("service_restarting"));
        assert!(st.retryable && err.is_transient());

        let (addr, n, _) = spawn_http_replies(vec![refused, ok]).await;
        let err = request_json::<Value>(&format!("http://{addr}/api/f"), "GET", None, None)
            .await
            .unwrap_err();
        assert_eq!(n.load(Ordering::SeqCst), 1);
        assert!(!err.is_transient() && err.to_string() == "Internal error");

        let resp = tungstenite::http::Response::builder()
            .status(503)
            .header("retry-after", "1")
            .body(RESTARTING.to_vec())
            .unwrap();
        let (rebuilt, body) = buffered(reqwest::Response::from(resp)).await.unwrap();
        assert_eq!(body.as_slice(), RESTARTING);
        assert_eq!(rebuilt.status(), reqwest::StatusCode::SERVICE_UNAVAILABLE);
        assert_eq!(rebuilt.headers().get("retry-after").unwrap(), "1");
        assert_eq!(rebuilt.bytes().await.unwrap(), RESTARTING);
    }
}

#[cfg(all(test, unix))]
mod daemon_socket_transport_tests {
    use serde_json::{Value, json};
    use tokio::io::{AsyncReadExt as _, AsyncWriteExt as _};

    use super::*;
    use crate::test_support::http_json;

    async fn call_uds(
        route: &str,
        body: Value,
        status: &str,
        resp_body: &str,
    ) -> (std::result::Result<Value, DaemonBrokerRequestError>, String) {
        let dir = xmatrix_test_support::TempDir::new("xm-broker");
        let path = dir.join("broker.sock");
        let listener = tokio::net::UnixListener::bind(&path).unwrap();
        let reply = http_json(status, resp_body);
        let served = tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.unwrap();
            let mut seen = vec![0u8; 4096];
            let read = stream.read(&mut seen).await.unwrap();
            stream.write_all(&reply).await.unwrap();
            stream.flush().await.unwrap();
            String::from_utf8_lossy(&seen[..read]).to_string()
        });
        let stream = tokio::net::UnixStream::connect(&path).await.unwrap();
        let res = daemon_json_over_stream(stream, route, "cap-123", &body).await;
        (res, served.await.unwrap())
    }

    #[tokio::test]
    async fn unix_socket_broker_roundtrip_errors_and_upgrade_detection() {
        let ok_body = r#"{"value":{"messageId":"m1"}}"#;
        let (val, req) = call_uds(
            "/request/hub-json",
            json!({"url":"https://hub.test"}),
            "200 OK",
            ok_body,
        )
        .await;
        assert_eq!(val.unwrap()["messageId"], "m1");
        for needle in [
            "POST /request/hub-json HTTP/1.1",
            "x-xmatrix-request-capability: cap-123",
            "\"url\":\"https://hub.test\"",
            "content-length: 26",
        ] {
            assert!(req.contains(needle), "{req}");
        }

        let (err, _) = call_uds(
            "/request/hub-json",
            json!({}),
            "403 Forbidden",
            r#"{"error":"unauthorized"}"#,
        )
        .await;
        assert!(
            matches!(err.unwrap_err(), DaemonBrokerRequestError::Other(CliError::Http(ref m)) if m.contains("unauthorized"))
        );

        for (st, body) in [
            ("404 Not Found", r#"{"value":null}"#),
            ("200 OK", r#"{"error":"not found"}"#),
        ] {
            let (err, _) = call_uds("/request/send-recovery", json!({}), st, body).await;
            assert!(matches!(
                err.unwrap_err(),
                DaemonBrokerRequestError::Other(CliError::UpgradeRequired(_))
            ));
        }

        for (st, err_msg, want) in [
            (404, None, true),
            (200, Some("not found"), true),
            (500, Some("run refused"), false),
            (200, None, false),
            (400, Some("invalid run payload: x"), false),
        ] {
            assert_eq!(daemon_route_is_unserved(st, err_msg), want);
        }
    }
}

#[cfg(test)]
#[path = "http_catalog_error_tests.rs"]
mod catalog_error_tests;

#[cfg(test)]
mod capability_rediscovery_decision_tests {
    use super::*;

    #[test]
    fn rediscovery_retries_unless_the_daemon_named_malformed() {
        let unauth = |reason: Option<&str>| DaemonBrokerRequestError::Unauthorized {
            message: "unauthorized".into(),
            reason: reason.map(str::to_string),
        };
        for (err, want) in [
            (unauth(None), true),
            (unauth(Some("capability_not_granted")), true),
            (unauth(Some("capability_malformed")), false),
            (unauth(Some("capability_expired")), true),
            (
                DaemonBrokerRequestError::Other(CliError::Http("unauthorized".into())),
                false,
            ),
        ] {
            assert_eq!(err.should_rediscover_capability(), want, "{err:?}");
        }
    }

    #[test]
    fn client_compatibility_constants_match_protocol_policy_json() {
        let policy: serde_json::Value = serde_json::from_str(include_str!(
            "../../../../protocol/src/client-compatibility-policy.json"
        ))
        .expect("checked-in client-compatibility-policy.json");
        assert_eq!(
            policy["protocolVersion"].as_u64(),
            Some(u64::from(CLIENT_COMPATIBILITY_PROTOCOL_VERSION)),
            "Rust CLI protocolVersion must stay synced with client-compatibility-policy.json"
        );
        assert_eq!(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, 4003);
        assert_eq!(client_platform_name("macos"), "darwin");
        assert_eq!(client_platform_name("windows"), "win32");
        assert_eq!(client_platform_name("linux"), "linux");
        let platforms = policy["minimumPlatformVersions"]
            .as_object()
            .expect("minimumPlatformVersions object");
        assert!(platforms.contains_key(client_platform_name("macos")));
        assert!(platforms.contains_key(client_platform_name("windows")));
    }
}
