//! A bounded, acknowledged assistant stream. The Hub owns its product meaning.
use crate::MutexExt;
use crate::runtime_page_stream_write::tell as report;
use std::collections::{BTreeSet, HashMap};
use std::sync::{
    Arc, LazyLock, Mutex,
    atomic::{AtomicBool, AtomicUsize, Ordering},
};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tokio::sync::mpsc;
use xmatrix_cli_core::agent_instance_connection::{
    AgentInstanceConnectionClient, AgentInstanceConnectionEvent,
};
use xmatrix_cli_core::error::CliError;
use xmatrix_cli_core::page_assistant_output::{
    AssistantOutput, CAPABILITY, MAX_TEXT_BYTES, OutputStatus, OutputTarget, chunks,
};
use xmatrix_cli_core::page_co_write::PageCoWriteConnector;
use xmatrix_cli_core::page_media::PageReferences;

// Transport limits, not product timing. At most one MiB waits for a Hub receipt.
const QUEUE_FRAMES: usize = 4096;
const QUEUE_BYTES: usize = 1024 * 1024;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(15);
const RETRY_WITHIN: Duration = Duration::from_secs(120);
const AUTH_REFRESH_WAIT: Duration = Duration::from_secs(5);
const AUTH_REFRESH_POLL: Duration = Duration::from_millis(50);

struct Stream {
    id: String,
    started_at: i64,
    target: Option<OutputTarget>,
    cancelled: AtomicBool,
}
impl Stream {
    fn new(target: Option<OutputTarget>) -> Arc<Self> {
        Arc::new(Self {
            id: uuid::Uuid::new_v4().to_string(),
            started_at: SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_millis() as i64,
            target,
            cancelled: AtomicBool::new(false),
        })
    }
}
struct Piece {
    stream: Arc<Stream>,
    text: Option<String>,
}
struct Forwarder {
    enabled: bool,
    active: Option<Arc<Stream>>,
    sender: mpsc::Sender<Piece>,
    media: PageReferences,
    bytes: Arc<AtomicUsize>,
}

impl Forwarder {
    fn enqueue(&self, stream: Arc<Stream>, text: Option<String>) -> bool {
        let size = text.as_ref().map_or(0, String::len);
        if !xmatrix_cli_core::atomic_limit::try_reserve(&self.bytes, size, QUEUE_BYTES) {
            return false;
        }
        if self.sender.try_send(Piece { stream, text }).is_err() {
            self.bytes.fetch_sub(size, Ordering::Relaxed);
            return false;
        }
        true
    }
    fn finish(
        &mut self,
        events: &mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
        channel: &str,
        cancelled: bool,
    ) {
        let Some(stream) = self.active.take() else {
            return;
        };
        if cancelled {
            stream.cancelled.store(true, Ordering::Relaxed);
        }
        let tail = self.media.finish();
        if !tail.is_empty() && !stream.cancelled.load(Ordering::Relaxed) {
            for text in chunks(&tail) {
                if !self.enqueue(stream.clone(), Some(text.to_owned())) {
                    stream.cancelled.store(true, Ordering::Relaxed);
                    break;
                }
            }
        }
        self.media = PageReferences::default();
        if !self.enqueue(stream.clone(), None) {
            stream.cancelled.store(true, Ordering::Relaxed);
            report(events, channel,
                    "Assistant output delivery stopped before its end was acknowledged: the local queue is full.".into());
        }
    }
}
static FORWARDERS: LazyLock<Mutex<HashMap<String, Forwarder>>> = LazyLock::new(Default::default);

pub(crate) fn enabled(channel: &str) -> bool {
    FORWARDERS
        .lock_unpoisoned()
        .get(channel)
        .is_some_and(|f| f.enabled)
}

/// Returns true when this Run selected Hub interpretation. Never switch a live
/// Run back to the legacy parser after an output or transport error.
pub(crate) fn observe(
    relay: &AgentInstanceConnectionClient,
    channel: &str,
    phase: &str,
    payload: &serde_json::Value,
) -> bool {
    let target = crate::runtime_page_co_write::output_target(channel);
    if crate::runtime_page_co_write::answering(channel) && target.is_none() {
        return false;
    }
    let mut all = FORWARDERS.lock_unpoisoned();
    let forwarder = all.entry(channel.to_owned()).or_insert_with(|| {
        let enabled = relay.hub_accepts(CAPABILITY);
        let (sender, receiver) = mpsc::channel(QUEUE_FRAMES);
        let bytes = Arc::new(AtomicUsize::new(0));
        if enabled {
            tokio::spawn(forward(
                relay.page_co_write_connector(),
                channel.to_owned(),
                receiver,
                relay.local_event_sender(),
                bytes.clone(),
                Some(relay.auth_refresh_handle()),
            ));
        }
        Forwarder {
            enabled,
            active: None,
            sender,
            media: PageReferences::default(),
            bytes,
        }
    });
    if !forwarder.enabled {
        return false;
    }
    if phase == "assistant_delta" {
        if let Some(text) = payload
            .get("delta")
            .and_then(|v| v.as_str())
            .filter(|text| !text.is_empty())
        {
            let stream = forwarder
                .active
                .get_or_insert_with(|| Stream::new(target.clone()))
                .clone();
            // Local attachment paths belong to this host; resolve them before
            // forwarding. This adapter does not interpret page-write markers.
            let text = forwarder.media.push(text);
            for text in chunks(&text) {
                if stream.cancelled.load(Ordering::Relaxed) {
                    break;
                }
                if !forwarder.enqueue(stream.clone(), Some(text.to_owned())) {
                    stream.cancelled.store(true, Ordering::Relaxed);
                    report(&relay.local_event_sender(), channel,
                        "Assistant output delivery stopped: the local acknowledgement queue reached its byte limit.".into());
                    break;
                }
            }
        }
    } else if phase == "turn_started"
        && payload.get("continued").and_then(|v| v.as_bool()) != Some(true)
    {
        forwarder.finish(&relay.local_event_sender(), channel, false);
        // Even an answer with no text must acknowledge the Page's turn end.
        if target.is_some() {
            forwarder.active = Some(Stream::new(target));
        }
    } else if matches!(
        phase,
        "turn_completed" | "turn_failed" | "turn_interrupted" | "turn_cancelled"
    ) {
        forwarder.finish(
            &relay.local_event_sender(),
            channel,
            phase != "turn_completed",
        );
    }
    true
}

async fn forward(
    connector: PageCoWriteConnector,
    channel: String,
    mut queue: mpsc::Receiver<Piece>,
    events: mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
    bytes: Arc<AtomicUsize>,
    auth_refresh: Option<Arc<tokio::sync::Notify>>,
) {
    let mut current = String::new();
    let mut seq = 0;
    let mut stopped = false;
    let mut pending = None;
    loop {
        let mut piece = if let Some(piece) = pending.take() {
            piece
        } else {
            let Some(piece) = queue.recv().await else {
                break;
            };
            bytes.fetch_sub(
                piece.text.as_ref().map_or(0, String::len),
                Ordering::Relaxed,
            );
            piece
        };
        // Coalesce whatever has already arrived, without delaying first output.
        // The exact resulting frame stays unchanged through retries and 429s.
        if let Some(text) = &mut piece.text {
            while text.len() < MAX_TEXT_BYTES {
                let Ok(next) = queue.try_recv() else {
                    break;
                };
                bytes.fetch_sub(next.text.as_ref().map_or(0, String::len), Ordering::Relaxed);
                if next.stream.id == piece.stream.id
                    && next
                        .text
                        .as_ref()
                        .is_some_and(|part| text.len() + part.len() <= MAX_TEXT_BYTES)
                {
                    text.push_str(next.text.as_deref().unwrap());
                } else {
                    pending = Some(next);
                    break;
                }
            }
        }
        if current != piece.stream.id {
            current = piece.stream.id.clone();
            seq = 0;
            stopped = false;
        }
        if stopped {
            continue;
        }
        let mut input = AssistantOutput {
            stream: current.clone(),
            started_at: piece.stream.started_at,
            seq,
            kind: if piece.text.is_some() { "text" } else { "end" }.into(),
            text: piece.text,
            target: piece.stream.target.clone(),
        };
        let mut confirmed = 0;
        let began = Instant::now();
        let mut problems = BTreeSet::new();
        let mut retried_auth = false;
        loop {
            if piece.stream.cancelled.load(Ordering::Relaxed) {
                input.kind = "cancel".into();
                input.text = None;
                confirmed = 0;
            }
            let token_before = connector.current_token();
            let result = tokio::time::timeout(
                REQUEST_TIMEOUT,
                connector.assistant_output(&channel, &input),
            )
            .await;
            match result {
                Ok(Ok(ack)) if ack.matches(&input, confirmed) => {
                    confirmed = ack.at;
                    problems.extend(ack.problems);
                    match ack.status {
                        OutputStatus::Accepted => {
                            stopped = input.kind == "cancel";
                            seq += 1;
                            break;
                        }
                        OutputStatus::Limited => {
                            tokio::time::sleep(Duration::from_millis(
                                ack.retry_after_ms.unwrap_or(0).min(15_000),
                            ))
                            .await;
                        }
                        OutputStatus::Unknown | OutputStatus::Rejected => {
                            if problems.is_empty() {
                                problems.insert(format!("Assistant output {:?} at sequence {} ({} characters confirmed).",
                                    ack.status, ack.seq, ack.at));
                            }
                            stopped = true;
                            break;
                        }
                    }
                }
                Ok(Ok(_)) => {
                    problems.insert("Assistant output delivery stopped: the Hub returned an invalid acknowledgement.".into());
                    stopped = true;
                    break;
                }
                Ok(Err(CliError::HttpStatus(error)))
                    if error.status == 401
                        && !retried_auth
                        && began.elapsed() < RETRY_WITHIN
                        && let Some(notify) = auth_refresh.as_ref() =>
                {
                    retried_auth = true;
                    notify.notify_one();
                    let wait_until = Instant::now() + AUTH_REFRESH_WAIT;
                    let mut refreshed = false;
                    while Instant::now() < wait_until {
                        if connector.current_token().as_deref() != token_before.as_deref() {
                            refreshed = true;
                            break;
                        }
                        tokio::time::sleep(AUTH_REFRESH_POLL).await;
                    }
                    if refreshed {
                        continue;
                    }
                    problems.insert(format!(
                        "Assistant output delivery was refused: {}",
                        error.message
                    ));
                    stopped = true;
                    break;
                }
                Ok(Err(CliError::HttpStatus(error))) if !error.retryable => {
                    problems.insert(format!(
                        "Assistant output delivery was refused: {}",
                        error.message
                    ));
                    stopped = true;
                    break;
                }
                _ if began.elapsed() < RETRY_WITHIN => {
                    tokio::time::sleep(Duration::from_millis(500)).await
                }
                _ => {
                    problems.insert(
                        "Assistant output delivery could not be confirmed after transport retries."
                            .into(),
                    );
                    stopped = true;
                    break;
                }
            }
        }
        if stopped {
            piece.stream.cancelled.store(true, Ordering::Relaxed);
        }
        if !problems.is_empty() {
            report(
                &events,
                &channel,
                problems.into_iter().collect::<Vec<_>>().join("\n"),
            );
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::RwLock;
    use tokio::net::TcpListener;
    use xmatrix_test_support::http;

    async fn forward_hello_stream(
        address: std::net::SocketAddr,
        token: Arc<RwLock<String>>,
        stream: Arc<Stream>,
        auth_refresh: Option<Arc<tokio::sync::Notify>>,
    ) -> mpsc::UnboundedReceiver<AgentInstanceConnectionEvent> {
        let connector = PageCoWriteConnector::new(format!("ws://{address}"), token);
        let (sender, receiver) = mpsc::channel(QUEUE_FRAMES);
        let (events, notices) = mpsc::unbounded_channel();
        sender
            .send(Piece {
                stream: stream.clone(),
                text: Some("hello".into()),
            })
            .await
            .unwrap();
        sender.send(Piece { stream, text: None }).await.unwrap();
        drop(sender);
        tokio::time::timeout(
            Duration::from_secs(10),
            forward(
                connector,
                "channel".into(),
                receiver,
                events,
                Arc::new(AtomicUsize::new(5)),
                auth_refresh,
            ),
        )
        .await
        .unwrap();
        notices
    }

    fn ack_reply(body: &serde_json::Value, status: &str, at: usize) -> serde_json::Value {
        serde_json::json!({
            "stream": body["stream"], "seq": body["seq"], "status": status,
            "at": at, "retryAfterMs": 0, "problems": []
        })
    }

    fn parse_http_request(raw: &str) -> (String, String, String, serde_json::Value) {
        let (head, body) = raw.split_once("\r\n\r\n").unwrap();
        let mut lines = head.lines();
        let mut req_line = lines.next().unwrap().split_whitespace();
        let method = req_line.next().unwrap().to_string();
        let path = req_line.next().unwrap().to_string();
        let auth = lines
            .find_map(|line| {
                let (k, v) = line.split_once(':')?;
                k.eq_ignore_ascii_case("authorization")
                    .then(|| v.trim().to_string())
            })
            .unwrap_or_default();
        (method, path, auth, serde_json::from_str(body).unwrap())
    }

    #[tokio::test]
    async fn page_output_resends_lost_partial_receipts_and_refreshes_on_401() {
        let _ = rustls::crypto::ring::default_provider().install_default();

        // 1. Partial and dropped receipts resend identical frame before advancing to end.
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let hub = tokio::spawn(async move {
            let mut received = Vec::new();
            for attempt in 0..4 {
                let (mut socket, _) = listener.accept().await.unwrap();
                let raw = http::read_async_request(&mut socket).await;
                let (method, path, _, body) = parse_http_request(&raw);
                assert_eq!(
                    (method.as_str(), path.as_str()),
                    ("POST", "/api/channels/channel/page-output")
                );
                received.push(body.clone());
                if attempt == 1 {
                    continue;
                }
                let status = if attempt == 0 { "limited" } else { "accepted" };
                let at = if attempt == 0 {
                    2
                } else if body["type"] == "text" {
                    5
                } else {
                    0
                };
                http::write_async_json(
                    &mut socket,
                    "200 OK",
                    &ack_reply(&body, status, at).to_string(),
                )
                .await;
            }
            received
        });
        let stream = Arc::new(Stream {
            id: "native-turn".into(),
            started_at: 1,
            target: Some(OutputTarget {
                page: "page".into(),
                session: "socket-one".into(),
                turn: 42,
            }),
            cancelled: AtomicBool::new(false),
        });
        let mut notices = forward_hello_stream(
            address,
            Arc::new(RwLock::new("test-token".into())),
            stream,
            None,
        )
        .await;
        let received = hub.await.unwrap();
        assert!(received[0] == received[1] && received[1] == received[2]);
        assert_eq!(
            (&received[3]["seq"], &received[3]["type"]),
            (&serde_json::json!(1), &serde_json::json!("end"))
        );
        assert_eq!(
            received[3]["target"],
            serde_json::json!({ "page": "page", "session": "socket-one", "turn": 42 })
        );
        assert!(notices.try_recv().is_err());

        // 2. 401 wakes auth refresh and retries with fresh token.
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let hub = tokio::spawn(async move {
            let mut auth_headers = Vec::new();
            for attempt in 0..3 {
                let (mut socket, _) = listener.accept().await.unwrap();
                let raw = http::read_async_request(&mut socket).await;
                let (_, _, auth, body) = parse_http_request(&raw);
                auth_headers.push(auth);
                if attempt == 0 {
                    http::write_async_json(
                        &mut socket,
                        "401 Unauthorized",
                        r#"{"error":"Invalid or expired auth token"}"#,
                    )
                    .await;
                    continue;
                }
                let at = if body["type"] == "text" { 5 } else { 0 };
                http::write_async_json(
                    &mut socket,
                    "200 OK",
                    &ack_reply(&body, "accepted", at).to_string(),
                )
                .await;
            }
            auth_headers
        });
        let token = Arc::new(RwLock::new("expired-token".into()));
        let auth_refresh = Arc::new(tokio::sync::Notify::new());
        let (rt, rn) = (token.clone(), auth_refresh.clone());
        let refresher = tokio::spawn(async move {
            rn.notified().await;
            *rt.write().unwrap() = "fresh-token".into();
        });
        let stream = Arc::new(Stream {
            id: "auth-refresh-stream".into(),
            started_at: 1,
            target: None,
            cancelled: AtomicBool::new(false),
        });
        let mut notices = forward_hello_stream(address, token, stream, Some(auth_refresh)).await;
        refresher.await.unwrap();
        assert_eq!(
            hub.await.unwrap(),
            [
                "Bearer expired-token",
                "Bearer fresh-token",
                "Bearer fresh-token"
            ]
        );
        assert!(notices.try_recv().is_err());
    }
}
