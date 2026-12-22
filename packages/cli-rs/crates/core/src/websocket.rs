use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use futures_util::{Sink, SinkExt, Stream, StreamExt};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::{mpsc, oneshot};
use tokio_tungstenite::tungstenite::{Message, protocol::CloseFrame};
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream};

use crate::backoff::Backoff;
use crate::error::{CliError, Result};
use crate::http;
use crate::protocol::AgentOperationFailure;

pub(crate) type ClientWebSocket = WebSocketStream<MaybeTlsStream<tokio::net::TcpStream>>;

pub(crate) const DEFAULT_CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
pub(crate) const DEFAULT_HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(15);
pub(crate) const DEFAULT_READY_TIMEOUT: Duration = Duration::from_secs(60);
pub(crate) const DEFAULT_RECONNECT_BASE: Duration = Duration::from_secs(1);
pub(crate) const DEFAULT_RECONNECT_MAX: Duration = Duration::from_secs(30);

/// Per-address TCP budget for a Happy Eyeballs race. Families are tried in
/// parallel, so an unroutable AAAA cannot stall IPv4 and an IPv6-only network
/// is not starved waiting on IPv4.
const ADDRESS_CONNECT_TIMEOUT: Duration = Duration::from_secs(2);

/// The Hub's code for an operation met while it restarts: a Durable Object
/// reset by a deploy, a dropped connection to one, or an overloaded one. The
/// socket it arrived on belongs to the restarting Hub, so the client redials.
pub(crate) const SERVICE_RESTARTING: &str = "service_restarting";

/// Whether an error frame's structured `failure` says the Hub is restarting.
pub(crate) fn hub_restarting(failure: Option<&AgentOperationFailure>) -> bool {
    failure.is_some_and(|failure| failure.retryable && failure.code == SERVICE_RESTARTING)
}

/// The `failure` of a raw `{"type":"error", ...}` frame, when it is well formed.
pub(crate) fn frame_failure(frame: &str) -> Option<AgentOperationFailure> {
    let value = serde_json::from_str::<serde_json::Value>(frame).ok()?;
    if value.get("type")?.as_str()? != "error" {
        return None;
    }
    serde_json::from_value(value.get("failure")?.clone()).ok()
}

/// Whether a raw error frame says the Hub is restarting.
pub(crate) fn frame_hub_restarting(frame: &str) -> bool {
    hub_restarting(frame_failure(frame).as_ref())
}

/// Extracts the operator-facing message when a WebSocket close frame carries
/// the Hub's upgrade-required close code (`4003`).
pub(crate) fn upgrade_required_close_reason(
    frame: Option<&CloseFrame>,
    default_reason: &str,
) -> Option<String> {
    http::is_upgrade_required_close(frame).then(|| {
        frame
            .map(|frame| frame.reason.to_string())
            .filter(|reason| !reason.is_empty())
            .unwrap_or_else(|| default_reason.to_string())
    })
}

/// Shared single-slot handle for aborting/replacing a background task.
#[derive(Clone, Default)]
pub(crate) struct TaskSlot(Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>);

impl TaskSlot {
    pub(crate) fn replace(&self, handle: tokio::task::JoinHandle<()>) {
        if let Ok(mut guard) = self.0.lock() {
            if let Some(previous) = guard.take() {
                previous.abort();
            }
            *guard = Some(handle);
        } else {
            handle.abort();
        }
    }

    pub(crate) fn abort(&self) {
        if let Ok(mut guard) = self.0.lock()
            && let Some(handle) = guard.take()
        {
            handle.abort();
        }
    }
}

/// Correlated `requestId -> oneshot` map shared by WebSocket request/reply loops.
pub(crate) struct PendingMap<T>(HashMap<String, oneshot::Sender<std::result::Result<T, String>>>);

impl<T> Default for PendingMap<T> {
    fn default() -> Self {
        Self(HashMap::new())
    }
}

impl<T> PendingMap<T> {
    pub(crate) fn insert(
        &mut self,
        request_id: String,
        reply: oneshot::Sender<std::result::Result<T, String>>,
    ) {
        self.0.insert(request_id, reply);
    }

    pub(crate) fn remove(
        &mut self,
        request_id: &str,
    ) -> Option<oneshot::Sender<std::result::Result<T, String>>> {
        self.0.remove(request_id)
    }

    pub(crate) fn contains_key(&self, request_id: &str) -> bool {
        self.0.contains_key(request_id)
    }

    pub(crate) fn fail_all(&mut self, reason: &str) {
        for (_, reply) in self.0.drain() {
            let _ = reply.send(Err(reason.to_string()));
        }
    }
}

pub(crate) fn parse_correlated_reply(text: &str) -> Option<(serde_json::Value, String)> {
    let value: serde_json::Value = serde_json::from_str(text).ok()?;
    let request_id = value.get("requestId")?.as_str()?.to_string();
    Some((value, request_id))
}

pub(crate) fn reply_error_message(value: &serde_json::Value, fallback: &str) -> String {
    value
        .get("message")
        .and_then(serde_json::Value::as_str)
        .unwrap_or(fallback)
        .to_string()
}

/// Bounded-timeout single WebSocket frame send.
pub(crate) async fn send_frame_with_timeout<W>(
    write: &mut W,
    frame: Message,
    timeout: Duration,
    label: &str,
) -> std::result::Result<(), String>
where
    W: Sink<Message> + Unpin,
    W::Error: std::fmt::Display,
{
    match tokio::time::timeout(timeout, write.send(frame)).await {
        Ok(Ok(())) => Ok(()),
        Ok(Err(error)) => Err(format!("{label} write failed: {error}")),
        Err(_) => Err(format!(
            "{label} write timed out after {}s",
            timeout.as_secs()
        )),
    }
}

/// Outbound frame queued for [`run_timed_ws_writer`], with optional write-completion timestamp.
pub(crate) struct TimedWrite {
    pub frame: Message,
    pub written: Option<oneshot::Sender<tokio::time::Instant>>,
}

impl From<Message> for TimedWrite {
    fn from(frame: Message) -> Self {
        Self {
            frame,
            written: None,
        }
    }
}

/// Shared bounded-timeout WebSocket writer loop.
pub(crate) async fn run_timed_ws_writer<W, T>(
    mut write: W,
    mut rx: mpsc::Receiver<T>,
    timeout: Duration,
    label: &str,
    close_on_eof: bool,
    mut should_continue: impl FnMut() -> bool,
    mut into_write: impl FnMut(T) -> TimedWrite,
) -> std::result::Result<(), String>
where
    W: Sink<Message> + Unpin,
    W::Error: std::fmt::Display,
{
    while let Some(item) = rx.recv().await {
        if !should_continue() {
            return Ok(());
        }
        let item = into_write(item);
        send_frame_with_timeout(&mut write, item.frame, timeout, label).await?;
        if let Some(written) = item.written {
            let _ = written.send(tokio::time::Instant::now());
        }
    }
    if close_on_eof {
        let _ = tokio::time::timeout(timeout, write.close()).await;
    }
    Ok(())
}

/// Awaits an actor's initial ready signal under `timeout`, mapping timeout/close consistently.
pub(crate) async fn await_initial_ready<T>(
    ready_rx: oneshot::Receiver<std::result::Result<T, String>>,
    timeout: Duration,
    stopped_msg: &str,
    timeout_msg: &str,
    timeout_transient: bool,
) -> Result<T> {
    match tokio::time::timeout(timeout, ready_rx).await {
        Ok(Ok(Ok(value))) => Ok(value),
        Ok(Ok(Err(message))) => Err(CliError::Relay(message)),
        Ok(Err(_)) => Err(CliError::Relay(stopped_msg.into())),
        Err(_) => Err(if timeout_transient {
            CliError::RelayTransient(timeout_msg.into())
        } else {
            CliError::Relay(timeout_msg.into())
        }),
    }
}

pub async fn connect(
    request: tokio_tungstenite::tungstenite::http::Request<()>,
) -> Result<ClientWebSocket> {
    let url = request.uri().to_string();
    let Some((host, port)) = target(&url) else {
        // An activity frame can immediately precede the first words. Keep
        // plain relays on the same low-latency policy as secure ones.
        return tokio_tungstenite::connect_async_with_config(request, None, true)
            .await
            .map(|value| value.0)
            .map_err(|error| http::websocket_connect_error("WebSocket handshake failed", error));
    };
    let proxy = proxy_for(
        &host,
        crate::run_env::var("HTTPS_PROXY")
            .or_else(|_| crate::run_env::var("https_proxy"))
            .ok(),
        crate::run_env::var("NO_PROXY")
            .or_else(|_| crate::run_env::var("no_proxy"))
            .ok(),
    );
    let stream = if let Some(proxy) = proxy {
        let proxy = proxy
            .strip_prefix("http://")
            .and_then(|value| value.split('/').next())
            .filter(|value| !value.is_empty())
            .ok_or_else(|| CliError::Relay("HTTPS_PROXY must use http://host:port".into()))?;
        let mut stream = tokio::net::TcpStream::connect(proxy).await?;
        let authority = format!("{host}:{port}");
        stream
            .write_all(
                format!("CONNECT {authority} HTTP/1.1\r\nHost: {authority}\r\n\r\n").as_bytes(),
            )
            .await?;
        let mut response = Vec::new();
        while !response.ends_with(b"\r\n\r\n") && response.len() < 8192 {
            let mut byte = [0];
            if stream.read_exact(&mut byte).await.is_err() {
                break;
            }
            response.push(byte[0]);
        }
        if !response.starts_with(b"HTTP/1.1 200 ") && !response.starts_with(b"HTTP/1.0 200 ") {
            return Err(CliError::Relay("HTTPS proxy CONNECT failed".into()));
        }
        stream
    } else {
        connect_tcp_happy_eyeballs(&host, port).await?
    };
    // Apply to the selected TCP socket for both direct and CONNECT routes.
    let _ = stream.set_nodelay(true);
    tokio_tungstenite::client_async_tls(request, stream)
        .await
        .map(|value| value.0)
        .map_err(|error| http::websocket_connect_error("WebSocket handshake failed", error))
}

pub(crate) async fn connect_endpoint(
    url: &str,
    component: http::ClientComponent,
    timeout: Duration,
) -> std::result::Result<Result<ClientWebSocket>, tokio::time::error::Elapsed> {
    tokio::time::timeout(timeout, async {
        let request = http::websocket_request(url, component).await?;
        connect(request).await
    })
    .await
}

pub(crate) struct ConnectionFailure {
    pub reason: String,
    pub upgrade_required: bool,
    /// The Hub could not be reached or answered with a passing failure, as
    /// opposed to refusing this client.
    pub transient: bool,
}

pub(crate) async fn connect_domain(
    url: &str,
    component: http::ClientComponent,
    timeout: Duration,
    timeout_reason: &str,
) -> std::result::Result<ClientWebSocket, ConnectionFailure> {
    match connect_endpoint(url, component, timeout).await {
        Ok(Ok(stream)) => Ok(stream),
        Ok(Err(error)) => Err(ConnectionFailure {
            upgrade_required: matches!(&error, CliError::UpgradeRequired(_)),
            transient: error.is_transient() || matches!(&error, CliError::Io(_)),
            reason: error.to_string(),
        }),
        Err(_) => Err(ConnectionFailure {
            reason: timeout_reason.into(),
            upgrade_required: false,
            transient: true,
        }),
    }
}

pub(crate) struct ConnectionOptions<'a> {
    pub component: http::ClientComponent,
    pub timeout: Duration,
    pub timeout_reason: &'a str,
    /// Keep retrying a transient failure before the first connection instead
    /// of failing the initial waiter; the caller's ready timeout bounds it.
    pub retry_initial_transient: bool,
}

/// Domain connection admission preserves one initial ready waiter and the
/// existing event/backoff behavior for established sockets.
pub(crate) async fn connect_with_reconnect<T, E>(
    url: &str,
    options: ConnectionOptions<'_>,
    ready: &mut Option<oneshot::Sender<std::result::Result<T, String>>>,
    events: &mpsc::UnboundedSender<E>,
    backoff: &mut Backoff,
    event_types: ReconnectEvents<E>,
) -> std::result::Result<Option<ClientWebSocket>, ()> {
    match connect_domain(
        url,
        options.component,
        options.timeout,
        options.timeout_reason,
    )
    .await
    {
        Ok(stream) => Ok(Some(stream)),
        Err(failure) if failure.transient && options.retry_initial_transient && ready.is_some() => {
            retry_initial_transient(&failure.reason, backoff).await;
            Ok(None)
        }
        Err(failure) => {
            if handle_connection_failure(
                ready,
                events,
                failure.reason,
                failure.upgrade_required,
                backoff,
                event_types,
            )
            .await
            {
                Err(())
            } else {
                Ok(None)
            }
        }
    }
}

/// A transient failure before the first connection: reported, then waited
/// out, leaving the initial waiter to the next attempt.
pub(crate) async fn retry_initial_transient(reason: &str, backoff: &mut Backoff) {
    eprintln!(
        "⚠ {reason}; retrying in up to {}s",
        backoff.ceiling().as_secs().max(1)
    );
    backoff.wait().await;
}

/// Handshake read failures end the initial waiter; established sockets back
/// off before retrying without emitting a domain event.
pub(crate) async fn fail_handshake_or_wait<T>(
    ready: &mut Option<oneshot::Sender<std::result::Result<T, String>>>,
    reason: &str,
    backoff: &mut Backoff,
) -> bool {
    if fail_initial_ready(ready, reason) {
        return true;
    }
    backoff.wait().await;
    false
}

pub(crate) struct ReconnectEvents<E> {
    pub disconnected: fn(String) -> E,
    pub error: fn(String) -> E,
}

/// Initial readiness fails before any reconnect event. Established sessions
/// stop on fatal failures and retain exponential backoff for transient failures.
pub(crate) async fn handle_connection_failure<T, E>(
    ready: &mut Option<oneshot::Sender<std::result::Result<T, String>>>,
    events: &mpsc::UnboundedSender<E>,
    reason: String,
    fatal: bool,
    backoff: &mut Backoff,
    event_types: ReconnectEvents<E>,
) -> bool {
    if fail_initial_ready(ready, &reason) {
        return true;
    }
    let event = if fatal {
        (event_types.error)(reason)
    } else {
        (event_types.disconnected)(reason)
    };
    let _ = events.send(event);
    if fatal {
        return true;
    }
    backoff.wait().await;
    false
}

/// Build a domain endpoint from either an HTTP or WebSocket Hub address.
pub(crate) fn connection_host(hub_url: &str) -> (bool, &str) {
    let value = hub_url.trim().trim_end_matches('/');
    let secure = value.starts_with("https://") || value.starts_with("wss://");
    let host = value
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .trim_start_matches("wss://")
        .trim_start_matches("ws://")
        .split(['/', '?', '#'])
        .next()
        .unwrap_or_default();
    (secure, host)
}

pub(crate) fn http_base_url(hub_url: &str) -> String {
    let (secure, host) = connection_host(hub_url);
    format!("{}://{host}", if secure { "https" } else { "http" })
}

pub(crate) fn domain_connection_url(hub_url: &str, path: &str) -> String {
    let (secure, host) = connection_host(hub_url);
    format!("{}://{host}{path}", if secure { "wss" } else { "ws" })
}

/// Hub routes `/ws/*?owner=<id>` onto `user-<id>` only for this charset.
/// Any other id is left off, and the socket stays on the single cell.
pub(crate) fn with_runtime_owner(url: String, owner_user_id: &str) -> String {
    if !runtime_owner_id(owner_user_id) {
        return url;
    }
    let joiner = if url.contains('?') { '&' } else { '?' };
    format!("{url}{joiner}owner={owner_user_id}")
}

fn runtime_owner_id(value: &str) -> bool {
    let bytes = value.as_bytes();
    !bytes.is_empty()
        && bytes.len() <= 128
        && bytes
            .iter()
            .all(|byte| byte.is_ascii_alphanumeric() || *byte == b'_' || *byte == b'-')
}

/// Fail the initial ready waiter once; established connections handle the
/// same failure through their domain-specific reconnect events instead.
pub(crate) fn fail_initial_ready<T>(
    ready: &mut Option<oneshot::Sender<std::result::Result<T, String>>>,
    reason: &str,
) -> bool {
    if let Some(sender) = ready.take() {
        let _ = sender.send(Err(reason.to_string()));
        true
    } else {
        false
    }
}

pub(crate) async fn receive_handshake_text<S>(
    read: &mut S,
    timeout: Duration,
    domain: &str,
    closed_reason: &str,
    timeout_reason: &str,
) -> std::result::Result<String, String>
where
    S: Stream<Item = std::result::Result<Message, tokio_tungstenite::tungstenite::Error>> + Unpin,
{
    match tokio::time::timeout(timeout, read.next()).await {
        Ok(Some(Ok(message))) => message
            .into_text()
            .map(|text| text.to_string())
            .map_err(|error| format!("{domain} returned a non-text handshake: {error}")),
        Ok(Some(Err(error))) => Err(format!("{domain} handshake failed: {error}")),
        Ok(None) => Err(closed_reason.to_string()),
        Err(_) => Err(timeout_reason.to_string()),
    }
}

async fn connect_one(addr: SocketAddr) -> std::result::Result<tokio::net::TcpStream, String> {
    match tokio::time::timeout(
        ADDRESS_CONNECT_TIMEOUT,
        tokio::net::TcpStream::connect(addr),
    )
    .await
    {
        Ok(Ok(stream)) => Ok(stream),
        Ok(Err(error)) => Err(error.to_string()),
        Err(_) => Err(format!("connect to {addr} timed out")),
    }
}

async fn connect_tcp_happy_eyeballs(host: &str, port: u16) -> Result<tokio::net::TcpStream> {
    let addrs: Vec<SocketAddr> = tokio::net::lookup_host((host, port))
        .await
        .map_err(|error| CliError::Relay(format!("Failed to resolve {host}: {error}")))?
        .collect();
    if addrs.is_empty() {
        return Err(CliError::Relay(format!("No addresses for {host}:{port}")));
    }

    let mut set = tokio::task::JoinSet::new();
    for addr in addrs {
        set.spawn(async move { connect_one(addr).await });
    }

    let mut last_error = None;
    while let Some(joined) = set.join_next().await {
        match joined {
            Ok(Ok(stream)) => {
                set.abort_all();
                return Ok(stream);
            }
            Ok(Err(error)) => last_error = Some(error),
            Err(error) => last_error = Some(error.to_string()),
        }
    }
    Err(CliError::Relay(format!(
        "WebSocket TCP connect failed for {host}:{port}: {}",
        last_error.unwrap_or_else(|| "no addresses".into())
    )))
}

fn target(url: &str) -> Option<(String, u16)> {
    let authority = url.strip_prefix("wss://")?.split('/').next()?;
    let (host, port) = authority
        .rsplit_once(':')
        .map_or((authority, 443), |(host, port)| {
            (host, port.parse().unwrap_or(443))
        });
    Some((host.to_string(), port))
}

fn proxy_for(host: &str, proxy: Option<String>, no_proxy: Option<String>) -> Option<String> {
    (!no_proxy
        .unwrap_or_default()
        .split(',')
        .map(str::trim)
        .any(|entry| {
            let suffix = entry.trim_start_matches('.');
            entry == "*"
                || (!suffix.is_empty() && (suffix == host || host.ends_with(&format!(".{suffix}"))))
        }))
    .then_some(proxy)
    .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn relay_socket_nodelay_target_parsing_and_no_proxy() {
        use tokio_tungstenite::tungstenite::client::IntoClientRequest;

        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("ws://{}/ws", listener.local_addr().unwrap());
        let server = tokio::spawn(async move {
            let (tcp, _) = listener.accept().await.unwrap();
            tokio_tungstenite::accept_async(tcp).await.unwrap()
        });
        let client = connect(url.into_client_request().unwrap()).await.unwrap();
        let _peer = server.await.unwrap();
        assert!(client.get_ref().get_ref().nodelay().unwrap());

        assert_eq!(
            target("wss://hub.example/ws"),
            Some(("hub.example".into(), 443))
        );
        assert_eq!(target("ws://localhost/ws"), None);
        let proxy = Some("http://127.0.0.1:7890".into());
        assert_eq!(proxy_for("hub.example", proxy.clone(), None), proxy);
        assert_eq!(
            proxy_for("hub.example", proxy, Some("localhost,.example".into())),
            None
        );

        let frame_retryable =
            |frame: &str| frame_failure(frame).is_some_and(|failure| failure.retryable);
        let restarting = r#"{"type":"error","message":"Request failed","failure":{"code":"service_restarting","diagnosticId":"diag_11111111-1111-4111-8111-111111111111","retryable":true,"stage":"runtime.session"}}"#;
        assert!(frame_hub_restarting(restarting) && frame_retryable(restarting));
        assert!(!frame_hub_restarting(
            r#"{"type":"error","message":"Durable Object reset because its code was updated."}"#
        ));
        let outage = restarting.replace("service_restarting", "postgres_runtime_unavailable");
        assert!(!frame_hub_restarting(&outage) && frame_retryable(&outage));
        let refused = restarting.replace("true", "false");
        assert!(!frame_hub_restarting(&refused) && !frame_retryable(&refused));
        assert!(!frame_retryable(
            r#"{"type":"presence","failure":{"retryable":true}}"#
        ));
        assert!(!frame_retryable("not json"));
    }
}
