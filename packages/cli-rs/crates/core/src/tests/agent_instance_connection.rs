mod agent_socket_fixture {
    include!(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/tests/support/agent_socket_fixture.rs"
    ));
}

use std::collections::{HashMap, VecDeque};
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, AtomicU64, Ordering},
};

use tokio::{
    io::AsyncWriteExt,
    sync::{Notify, mpsc},
};

use crate::agent_trace_store::{
    AgentHostTraceAvailability, AgentHostTraceStore, HOST_TRACE_MAX_AGE_MS,
};
use crate::protocol::{
    AgentGoalStatus, AgentInstanceClientMessage, AgentInstanceServerMessage, AgentOperationFailure,
    AgentRuntimeState, ChannelActivity, LlmQuotaUsage, LlmUsage, SerializedAgent,
};

use crate::agent_instance_delivery::tests::{replay_frame, test_channel_message};

use super::{
    AgentInstanceConnectionClient, AgentInstanceConnectionEvent, ChannelDeliveryDeduper,
    LIVE_OUTPUT_WRITER_HEADROOM, TRACE_REAP_INTERVAL_MS, WRITE_CHANNEL_CAPACITY,
    advance_channel_waterline, authority_compatible_channel_message, flush_pending_acks,
    install_connected_writer, instance_resume_key_with_headless, is_remote_shutdown_close_reason,
    metadata_with_previous_instance_id_value, note_live_output_wanted, now_ms, queue_pending_ack,
    reconnect_channel_catchup_message, remember_channel_waterline, remember_last_channel_ack,
    replay_last_channel_acks, replay_unanswered_reports, send_trace_history_response,
    server_message_request_id, settle_unanswered_report, should_log_client_network_sample_failure,
    signal_disconnect, spawn_trace_reaper, terminal_reconnect_rejection,
};
use std::time::Duration;

#[test]
fn client_network_sample_failure_logs_are_rate_limited() {
    let last_log_ms = AtomicU64::new(0);
    assert!(!should_log_client_network_sample_failure(
        59_999,
        &last_log_ms
    ));
    assert!(should_log_client_network_sample_failure(
        60_000,
        &last_log_ms
    ));
    assert!(!should_log_client_network_sample_failure(
        60_001,
        &last_log_ms
    ));
    assert!(should_log_client_network_sample_failure(
        120_000,
        &last_log_ms
    ));
}

use xmatrix_test_support::http::read_async_request as read_test_http_request;

#[test]
fn agent_connection_url_discards_machine_paths() {
    assert_eq!(
        super::derive_connection_url("wss://hub.example.com/ws/machine-daemons?stale=1"),
        "wss://hub.example.com/ws/agent-instances"
    );
    assert_eq!(
        super::derive_connection_url_for_owner(
            "wss://hub.example.com/ws/machine-daemons?stale=1",
            "user_1",
        ),
        "wss://hub.example.com/ws/agent-instances?owner=user_1"
    );
    assert_eq!(
        super::derive_connection_url_for_owner("https://hub.example.com", "not a user"),
        "wss://hub.example.com/ws/agent-instances"
    );
    assert_eq!(
        super::derive_http_base_url("wss://hub.example.com/ws/agent-instances"),
        "https://hub.example.com"
    );
}

async fn attachment_test_listener() -> (tokio::net::TcpListener, std::net::SocketAddr) {
    let _ = rustls::crypto::ring::default_provider().install_default();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    (listener, address)
}

fn test_client_at(url: impl Into<String>, token: &str) -> AgentInstanceConnectionClient {
    AgentInstanceConnectionClient::new(
        url.into(),
        token.into(),
        "builder".into(),
        "codex".into(),
        None,
    )
}

fn test_client() -> AgentInstanceConnectionClient {
    test_client_at("ws://localhost/ws/agent-instances", "token")
}

/// A client registered with the fake Hub listening at `address`.
async fn registered_test_client(address: std::net::SocketAddr) -> AgentInstanceConnectionClient {
    let client = test_client_at(format!("ws://{address}/ws/agent-instances"), "token");
    client.register().await.expect("fake hub registration");
    client
}

fn presence_test_client() -> Arc<AgentInstanceConnectionClient> {
    Arc::new(AgentInstanceConnectionClient::new(
        "ws://127.0.0.1:1/ws/agent-instances".into(),
        "token".into(),
        "claude".into(),
        "claude_code".into(),
        None,
    ))
}

async fn pending_default_presence_commit() -> (
    Arc<AgentInstanceConnectionClient>,
    mpsc::Receiver<String>,
    tokio::task::JoinHandle<crate::error::Result<()>>,
) {
    let client = presence_test_client();
    let (writer, mut frames) = mpsc::channel(4);
    *client.write_tx.lock().unwrap() = Some(writer);
    let requester = client.clone();
    let commit = tokio::spawn(async move {
        requester
            .commit_presence(super::AgentPresenceSnapshot::default().message())
            .await
    });
    // Observe both the presence update and its correlated commit fence.
    frames.recv().await.unwrap();
    frames.recv().await.unwrap();
    (client, frames, commit)
}

#[tokio::test]
async fn presence_commit_requires_correlated_pong_on_the_same_connection() {
    for scenario in [
        "committed",
        "refused",
        "reconnected",
        "queue-full",
        "offline",
    ] {
        let client = presence_test_client();
        let (writer, mut frames) = mpsc::channel(if scenario == "queue-full" { 1 } else { 4 });
        if scenario != "offline" {
            *client.write_tx.lock().unwrap() = Some(writer);
        }
        let requester = client.clone();
        let commit = tokio::spawn(async move {
            requester
                .commit_presence(
                    super::AgentPresenceSnapshot {
                        model: Some("claude-observed".into()),
                        effort: Some("medium".into()),
                        ..Default::default()
                    }
                    .message(),
                )
                .await
        });
        if scenario == "offline" || scenario == "queue-full" {
            assert!(commit.await.unwrap().is_err());
            assert!(client.pending.lock().await.is_empty());
            continue;
        }
        let presence: serde_json::Value =
            serde_json::from_str(&frames.recv().await.unwrap()).unwrap();
        let ping: serde_json::Value = serde_json::from_str(&frames.recv().await.unwrap()).unwrap();
        assert_eq!(presence["type"], "presence_update");
        assert_eq!(ping["type"], "ping");
        assert_eq!(presence["requestId"], ping["requestId"]);
        assert!(!commit.is_finished(), "an enqueued frame is not a commit");
        let id = ping["requestId"].as_str().unwrap().to_string();
        if scenario == "reconnected" {
            client
                .generation
                .fetch_add(1, std::sync::atomic::Ordering::AcqRel);
        }
        let response = if scenario == "refused" {
            AgentInstanceServerMessage::Error {
                request_id: Some(id.clone()),
                message: "presentation refused".into(),
                failure: None,
            }
        } else {
            AgentInstanceServerMessage::Pong {
                request_id: Some(id.clone()),
                ts: "2026-10-03T23:00:00Z".into(),
            }
        };
        client
            .pending
            .lock()
            .await
            .remove(&id)
            .unwrap()
            .send(response)
            .unwrap();
        assert_eq!(commit.await.unwrap().is_ok(), scenario == "committed");
        assert!(client.pending.lock().await.is_empty());
    }
}

#[tokio::test]
async fn cancelling_presence_commit_retires_its_waiter() {
    let (client, _frames, commit) = pending_default_presence_commit().await;
    assert_eq!(client.pending.lock().await.len(), 1);
    commit.abort();
    assert!(commit.await.unwrap_err().is_cancelled());
    assert!(client.pending.lock().await.is_empty());
}

#[tokio::test(start_paused = true)]
async fn the_idle_heartbeat_is_the_frame_the_relay_runtime_answers_itself() {
    let (write_tx, mut frames) = tokio::sync::mpsc::channel::<String>(4);
    let (event_tx, _events) = tokio::sync::mpsc::unbounded_channel();
    let signals = super::ConnectionSignals {
        generation: std::sync::Arc::new(std::sync::atomic::AtomicU64::new(7)),
        intentional_close: std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false)),
        disconnect_notify: std::sync::Arc::new(tokio::sync::Notify::new()),
        disconnect_generation: std::sync::Arc::new(std::sync::atomic::AtomicU64::new(0)),
    };
    let activity = std::sync::Arc::new(std::sync::atomic::AtomicU64::new(super::now_ms()));
    let ping = super::spawn_ping(write_tx, 7, activity, signals, event_tx);
    tokio::time::advance(std::time::Duration::from_millis(
        super::HEARTBEAT_INTERVAL_MS + 1,
    ))
    .await;
    let frame = frames.recv().await.unwrap();
    ping.abort();
    // Any other frame wakes the Durable Object that owns this socket.
    assert_eq!(frame, super::EDGE_HEARTBEAT_FRAME);
    let hub = std::fs::read_to_string(
        std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../../protocol/src/connections/human.ts"),
    )
    .unwrap();
    assert!(
        hub.contains(&format!("HUMAN_HEARTBEAT_PING = '{frame}'")),
        "the Hub must auto-answer exactly this frame"
    );
}

#[tokio::test(start_paused = true)]
async fn a_stalled_presence_commit_expires_its_waiter() {
    let (client, _frames, commit) = pending_default_presence_commit().await;
    tokio::time::advance(std::time::Duration::from_millis(
        super::REQUEST_TIMEOUT_MS + 1,
    ))
    .await;
    assert!(
        commit
            .await
            .unwrap()
            .unwrap_err()
            .to_string()
            .contains("timed out")
    );
    assert!(client.pending.lock().await.is_empty());
}

#[tokio::test]
async fn attachment_download_rejects_a_channel_outside_the_run_binding() {
    let client = test_client_at("http://127.0.0.1:1", "run-token");

    let error = client
        .download_channel_attachment("channel-other", "message-1", "attachment-1", 3)
        .await
        .expect_err("foreign-channel reads must fail before HTTP");

    assert!(error.to_string().contains("outside the Agent run binding"));
}

#[tokio::test]
async fn allow_attachment_download_channel_seeds_client_gate_without_clearing() {
    let client = test_client_at("http://127.0.0.1:1", "run-token");
    client.allow_attachment_download_channel("birth-channel");
    client.allow_attachment_download_channel("thread-root-channel");
    client.allow_attachment_download_channel("  ");
    let channels = client.history_channels.lock().unwrap().clone();
    assert!(channels.contains("birth-channel"));
    assert!(channels.contains("thread-root-channel"));
    assert_eq!(channels.len(), 2);

    // join_channel formerly cleared the set; seed must survive so Hub-issued
    // attachment coordinates remain downloadable after auto-join.
    if let Ok(mut history) = client.history_channels.lock() {
        history.insert("birth-channel".into());
    }
    assert!(
        client
            .history_channels
            .lock()
            .unwrap()
            .contains("thread-root-channel")
    );
}

async fn assert_png_attachment_download(address: std::net::SocketAddr) {
    let client = test_client_at(format!("ws://{address}/ws/agent-instances"), "run-token");
    client
        .history_channels
        .lock()
        .unwrap()
        .insert("channel-1".into());

    let download = client
        .download_channel_attachment("channel-1", "message-1", "attachment-1", 3)
        .await
        .unwrap();

    assert_eq!(download.mime_type, "image/png");
    assert_eq!(download.bytes, b"PNG");
}

#[tokio::test]
async fn attachment_download_uses_the_run_token_and_exact_owner_coordinates() {
    let (listener, address) = attachment_test_listener().await;
    let server = tokio::spawn(async move {
        let (mut stream, _) = listener.accept().await.unwrap();
        let request = read_test_http_request(&mut stream).await;
        assert!(
            request
                .starts_with("POST /api/relay-v2/message-attachments/product-media HTTP/1.1\r\n")
        );
        assert!(
            request
                .to_ascii_lowercase()
                .contains("\r\nauthorization: bearer run-token\r\n")
        );
        assert!(request.contains(
            r#"{"attachmentId":"attachment-1","channelId":"channel-1","messageId":"message-1"}"#
        ));
        stream
            .write_all(
                b"HTTP/1.1 200 OK\r\ncontent-type: image/png\r\ncontent-length: 3\r\nconnection: close\r\n\r\nPNG",
            )
            .await
            .unwrap();
    });
    assert_png_attachment_download(address).await;
    server.await.unwrap();
}

#[tokio::test]
async fn attachment_download_retries_a_transient_not_found_response() {
    let (listener, address) = attachment_test_listener().await;
    let server = tokio::spawn(async move {
        for attempt in 0..3 {
            let (mut stream, _) = listener.accept().await.unwrap();
            read_test_http_request(&mut stream).await;
            if attempt < 2 {
                stream
                    .write_all(
                        b"HTTP/1.1 404 Not Found\r\ncontent-length: 0\r\nconnection: close\r\n\r\n",
                    )
                    .await
                    .unwrap();
            } else {
                stream
                    .write_all(
                        b"HTTP/1.1 200 OK\r\ncontent-type: image/png\r\ncontent-length: 3\r\nconnection: close\r\n\r\nPNG",
                    )
                    .await
                    .unwrap();
            }
        }
    });
    assert_png_attachment_download(address).await;
    server.await.unwrap();
}

pub(crate) fn trace_test_agent(instance_id: &str) -> SerializedAgent {
    SerializedAgent {
        id: "agent:1".into(),
        instance_id: Some(instance_id.into()),
        user_id: "owner:1".into(),
        name: "builder".into(),
        agent_type: "codex".into(),
        lifetime: None,
        email: "owner@example.test".into(),
        metadata: serde_json::json!({}),
        connected_at: "2026-07-20T00:00:00Z".into(),
        last_seen_at: "2026-07-20T00:00:00Z".into(),
        status: "online".into(),
        avatar_url: None,
        runtime_state: None,
        model: None,
        usage: None,
        instances: None,
    }
}

#[tokio::test]
async fn trace_history_response_waits_for_a_busy_writer_instead_of_dropping() {
    let (write_tx, mut write_rx) = mpsc::channel(1);
    write_tx.send("busy".into()).await.unwrap();
    let response = AgentInstanceClientMessage::TraceHistoryResult {
        request_id: "request:1".into(),
        instance_id: "instance:1".into(),
        availability: "available".into(),
        complete: true,
        events: Vec::new(),
        next_cursor: None,
    };
    let sender =
        tokio::spawn(async move { send_trace_history_response(&write_tx, &response).await });

    tokio::task::yield_now().await;
    assert!(!sender.is_finished());
    assert_eq!(write_rx.recv().await.as_deref(), Some("busy"));
    assert!(sender.await.unwrap());
    let delivered = write_rx.recv().await.unwrap();
    assert!(delivered.contains("trace_history_result"));
    assert!(delivered.contains("request:1"));
}

/// End to end over a real WebSocket: a Hub asks for a live delta with a
/// wait, and the host answers only once the Agent publishes a newer step.
#[tokio::test]
async fn a_waiting_trace_read_over_the_socket_answers_when_the_agent_publishes() {
    use futures_util::{SinkExt as _, StreamExt as _};
    let agent = trace_test_agent("instance:1");
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let (asked_tx, asked_rx) = tokio::sync::oneshot::channel::<std::time::Instant>();
    let (answer_tx, answer_rx) =
        tokio::sync::oneshot::channel::<(std::time::Instant, serde_json::Value)>();
    let hub_agent = agent.clone();
    tokio::spawn(async move {
        let mut socket = agent_socket_fixture::registered_agent_socket(
            &listener,
            AgentInstanceServerMessage::AgentInstanceConnected {
                agent: hub_agent,
                peers: Vec::new(),
                hub_version: None,
                hub_release_channel: None,
                hub_capabilities: Some(vec!["channel_activity".into()]),
            },
        )
        .await;
        let request = serde_json::to_string(&AgentInstanceServerMessage::TraceHistoryRequested {
            received_order: None,
            request_id: "request:wait".into(),
            instance_id: "instance:1".into(),
            max_events: 500,
            since: Some("2026-07-20T00:00:01Z".into()),
            before: None,
            max_bytes: None,
            wait_ms: Some(10_000),
        })
        .unwrap();
        // Give the host a moment to bind its trace session and record the baseline.
        tokio::time::sleep(Duration::from_millis(100)).await;
        socket
            .send(tokio_tungstenite::tungstenite::Message::Text(
                request.into(),
            ))
            .await
            .unwrap();
        let _ = asked_tx.send(std::time::Instant::now());
        while let Some(Ok(message)) = socket.next().await {
            let Ok(text) = message.into_text() else {
                continue;
            };
            let Ok(value) = serde_json::from_str::<serde_json::Value>(&text) else {
                continue;
            };
            if value["type"] == "trace_history_result" {
                let _ = answer_tx.send((std::time::Instant::now(), value));
                break;
            }
        }
    });

    let client = registered_test_client(address).await;
    // What the Hub listed on connect is what this client may send.
    assert!(client.hub_accepts("channel_activity"));
    assert!(!client.hub_accepts("channel_unknown"));
    client
        .trace_store
        .lock()
        .unwrap()
        .bind_session(&agent, now_ms());
    let publish = |id: &str, at: &str| AgentInstanceClientMessage::EventPublish {
        request_id: None,
        channel_id: "channel:1".into(),
        event_type: "llm_trace".into(),
        payload: serde_json::json!({ "phase": "tool_call" }),
        event_id: Some(id.into()),
        timestamp: Some(at.into()),
    };
    client
        .send_message(publish("event:1", "2026-07-20T00:00:01Z"))
        .unwrap();

    let asked = asked_rx.await.unwrap();
    tokio::time::sleep(Duration::from_millis(300)).await;
    let mut answer_rx = answer_rx;
    assert!(
        answer_rx.try_recv().is_err(),
        "the host holds the read while nothing is new"
    );
    client
        .send_message(publish("event:2", "2026-07-20T00:00:02Z"))
        .unwrap();
    let (answered, value) = tokio::time::timeout(Duration::from_secs(5), answer_rx)
        .await
        .expect("answered after the new step")
        .unwrap();
    assert!(answered.duration_since(asked) >= Duration::from_millis(300));
    assert_eq!(value["requestId"], "request:wait");
    let ids: Vec<_> = value["events"]
        .as_array()
        .unwrap()
        .iter()
        .map(|event| event["id"].as_str().unwrap().to_string())
        .collect();
    assert_eq!(ids, ["event:2", "event:1"]);
    client.disconnect();
}

#[tokio::test(start_paused = true)]
async fn timer_reaps_a_silent_paused_trace_session_with_a_controlled_clock() {
    let trace_store = Arc::new(Mutex::new(AgentHostTraceStore::default()));
    {
        let mut store = trace_store.lock().unwrap();
        store.bind_session(&trace_test_agent("instance:1"), 1_000);
        store.record(
            "channel:1",
            serde_json::json!({ "payload": { "delta": "secret" } }),
            "event:1".into(),
            "2026-07-20T00:00:00Z".into(),
            1_000,
        );
    }
    let clock = Arc::new(AtomicU64::new(1_000));
    let task_clock = clock.clone();
    let intentional_close = Arc::new(AtomicBool::new(false));
    let reaper = spawn_trace_reaper(
        trace_store.clone(),
        intentional_close,
        Arc::new(Mutex::new(None)),
        Arc::new(Mutex::new(None)),
        move || task_clock.load(Ordering::Acquire),
    );

    // Let the immediate interval tick observe the initial, unexpired time.
    tokio::task::yield_now().await;
    assert_eq!(trace_store.lock().unwrap().retained_event_count(), 1);

    clock.store(1_000 + HOST_TRACE_MAX_AGE_MS + 1, Ordering::Release);
    tokio::time::advance(std::time::Duration::from_millis(TRACE_REAP_INTERVAL_MS)).await;
    tokio::task::yield_now().await;

    let store = trace_store.lock().unwrap();
    assert_eq!(store.retained_event_count(), 0);
    assert!(store.has_expired_history());
    assert_eq!(store.current_instance_id(), Some("instance:1"));
    drop(store);
    reaper.abort();
}

#[test]
fn dropping_the_connection_clears_trace_payload_and_terminalizes_ownership() {
    let client = test_client();
    {
        let mut store = client.trace_store.lock().unwrap();
        store.bind_session(&trace_test_agent("instance:drop"), 1_000);
        store.record(
            "channel:1",
            serde_json::json!({ "payload": { "delta": "secret" } }),
            "event:drop".into(),
            "2026-07-20T00:00:00Z".into(),
            1_000,
        );
    }
    let trace_store = client.trace_store.clone();

    drop(client);

    let mut store = trace_store.lock().unwrap();
    assert_eq!(store.current_instance_id(), None);
    assert_eq!(store.retained_event_count(), 0);
    assert_eq!(
        store
            .history(
                "instance:drop",
                crate::agent_trace_store::AgentHostTraceHistoryQuery {
                    max_events: 20,
                    ..Default::default()
                },
                2_000
            )
            .availability,
        AgentHostTraceAvailability::Expired
    );
}

fn disconnect_state(
    generation_value: u64,
    intentional: bool,
) -> (
    Arc<AtomicU64>,
    Arc<AtomicBool>,
    Arc<Notify>,
    Arc<AtomicU64>,
    mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
    mpsc::UnboundedReceiver<AgentInstanceConnectionEvent>,
) {
    let (tx, rx) = mpsc::unbounded_channel();
    (
        Arc::new(AtomicU64::new(generation_value)),
        Arc::new(AtomicBool::new(intentional)),
        Arc::new(Notify::new()),
        Arc::new(AtomicU64::new(0)),
        tx,
        rx,
    )
}

#[test]
fn signal_disconnect_ignores_stale_generation() {
    let (generation, intentional_close, notify, disconnect_generation, tx, mut rx) =
        disconnect_state(2, false);

    signal_disconnect(
        1,
        &generation,
        &intentional_close,
        &notify,
        &disconnect_generation,
        &tx,
        "stale".into(),
    );

    assert_eq!(disconnect_generation.load(Ordering::Acquire), 0);
    assert!(rx.try_recv().is_err());
}

#[test]
fn channel_history_replay_waits_for_ack_before_reconnect_waterline() {
    let waterlines = Arc::new(Mutex::new(HashMap::new()));
    let replay = replay_frame(
        test_channel_message(
            "msg-7",
            Some(7),
            "user",
            None,
            "replayed",
            "2026-05-19T00:00:00Z",
        ),
        None,
    );

    remember_channel_waterline(&waterlines, &replay);

    let waterlines_guard = waterlines.lock().unwrap();
    assert_eq!(waterlines_guard.get("ch-1"), None);
    drop(waterlines_guard);

    advance_channel_waterline(&waterlines, "ch-1".into(), Some(7));

    let waterlines = waterlines.lock().unwrap();
    assert_eq!(waterlines.get("ch-1"), Some(&7));
}

#[test]
fn acks_taken_while_the_socket_is_down_are_replayed_on_the_next_writer() {
    let client = AgentInstanceConnectionClient::new(
        "ws://localhost/ws/agent-instances".into(),
        "token".into(),
        "acker".into(),
        "codex".into(),
        None,
    );

    // Disconnected: the runtime already accepted the message, so the ack is
    // held rather than lost, and the waterline still moves so catch-up asks
    // only for what this instance has not handled.
    client
        .ack_channel_message("msg-7".into(), "ch-1".into(), Some(7))
        .unwrap();
    assert_eq!(client.pending_acks.lock().unwrap().len(), 1);
    assert_eq!(
        client.channel_waterlines.lock().unwrap().get("ch-1"),
        Some(&7)
    );

    let (writer, mut receiver) = mpsc::channel(4);
    assert_eq!(flush_pending_acks(&client.pending_acks, &writer), 1);
    let flushed: serde_json::Value = serde_json::from_str(&receiver.try_recv().unwrap()).unwrap();
    assert_eq!(flushed["type"], "channel_message_ack");
    assert_eq!(flushed["messageId"], "msg-7");
    assert_eq!(flushed["sequence"], 7);
    assert!(client.pending_acks.lock().unwrap().is_empty());
    // A second reconnect must not resend an ack the hub already has.
    assert_eq!(flush_pending_acks(&client.pending_acks, &writer), 0);
}

#[test]
fn a_report_is_sent_again_on_every_new_writer_until_the_hub_answers_it() {
    let client = AgentInstanceConnectionClient::new(
        "ws://localhost/ws/agent-instances".into(),
        "token".into(),
        "reporter".into(),
        "claude".into(),
        None,
    );
    let report = |request_id: &str| AgentInstanceClientMessage::ChannelActivity {
        request_id: Some(request_id.into()),
        channel_id: "ch-1".into(),
        message_id: None,
        activity: ChannelActivity::PullRequest {
            url: "https://github.com/acme/app/pull/7".into(),
            repository: None,
            number: None,
        },
    };
    let answer = |request_id: &str, retryable: Option<bool>| match retryable {
        None => AgentInstanceServerMessage::ChannelMessageDispatched {
            request_id: Some(request_id.into()),
            message_id: format!("activity:{request_id}"),
            channel_id: "ch-1".into(),
            recipients: Vec::new(),
        },
        Some(retryable) => AgentInstanceServerMessage::Error {
            request_id: Some(request_id.into()),
            message: "rejected".into(),
            failure: Some(AgentOperationFailure {
                code: "runtime.authority_rejected".into(),
                diagnostic_id: "diag_1".into(),
                retryable,
                stage: "authority.request".into(),
                origin_stage: None,
            }),
        },
    };

    // Disconnected, as when the pull request's URL came back: the report is kept.
    client.send_report("r-1".into(), report("r-1"));
    client.send_report("r-2".into(), report("r-2"));
    client.send_report("r-3".into(), report("r-3"));
    let (writer, mut receiver) = mpsc::channel(8);
    assert_eq!(
        replay_unanswered_reports(&client.unanswered_reports, &writer),
        3
    );
    let replayed: serde_json::Value = serde_json::from_str(&receiver.try_recv().unwrap()).unwrap();
    assert_eq!(replayed["type"], "channel_activity");
    assert_eq!(replayed["requestId"], "r-1");
    assert_eq!(replayed["activity"]["kind"], "pull_request");

    // That socket died before any answer: the next one gets them all again.
    let (writer, _receiver) = mpsc::channel(8);
    assert_eq!(
        replay_unanswered_reports(&client.unanswered_reports, &writer),
        3
    );

    // Recorded, refused, and failed in a way the Hub says to try again.
    settle_unanswered_report(&client.unanswered_reports, &answer("r-1", None));
    settle_unanswered_report(&client.unanswered_reports, &answer("r-2", Some(false)));
    settle_unanswered_report(&client.unanswered_reports, &answer("r-3", Some(true)));
    let (writer, mut receiver) = mpsc::channel(8);
    assert_eq!(
        replay_unanswered_reports(&client.unanswered_reports, &writer),
        1
    );
    let retried: serde_json::Value = serde_json::from_str(&receiver.try_recv().unwrap()).unwrap();
    assert_eq!(retried["requestId"], "r-3");
}

#[test]
fn an_ack_that_died_with_its_socket_is_replayed_on_the_next_writer() {
    let client = AgentInstanceConnectionClient::new(
        "ws://localhost/ws/agent-instances".into(),
        "token".into(),
        "acker".into(),
        "codex".into(),
        None,
    );
    let (writer, receiver) = mpsc::channel(4);
    install_connected_writer(&client.write_tx, &client.latest_presence, writer).unwrap();

    client
        .ack_channel_message("msg-7".into(), "ch-1".into(), Some(7))
        .unwrap();
    // Enqueuing onto a live writer succeeds, so the retry queue never sees
    // this ack — yet nothing here proves the frame left the socket.
    assert!(client.pending_acks.lock().unwrap().is_empty());
    // The connection dies with the frame still unsent.
    drop(receiver);

    let (next_writer, mut next_receiver) = mpsc::channel(4);
    assert_eq!(
        replay_last_channel_acks(&client.last_channel_acks, &next_writer),
        1
    );
    let replayed: serde_json::Value =
        serde_json::from_str(&next_receiver.try_recv().unwrap()).unwrap();
    assert_eq!(replayed["type"], "channel_message_ack");
    assert_eq!(replayed["sequence"], 7);
}

#[test]
fn replay_carries_one_newest_ack_per_channel() {
    let acks = Arc::new(Mutex::new(HashMap::new()));
    // Out of order on purpose: several acks for one channel can be in
    // flight, and the highest must win regardless of arrival order.
    for (channel_id, sequence) in [("ch-1", 3u64), ("ch-1", 9), ("ch-1", 5), ("ch-2", 2)] {
        remember_last_channel_ack(
            &acks,
            &AgentInstanceClientMessage::ChannelMessageAck {
                message_id: format!("{channel_id}-{sequence}"),
                channel_id: channel_id.into(),
                sequence: Some(sequence),
            },
        );
    }
    // A cumulative ack subsumes the ones below it, so replay is bounded by
    // the channel count rather than by how many acks were lost.
    let (writer, mut receiver) = mpsc::channel(4);
    assert_eq!(replay_last_channel_acks(&acks, &writer), 2);

    let mut by_channel = HashMap::new();
    while let Ok(json) = receiver.try_recv() {
        let frame: serde_json::Value = serde_json::from_str(&json).unwrap();
        by_channel.insert(
            frame["channelId"].as_str().unwrap().to_string(),
            frame["sequence"].as_u64().unwrap(),
        );
    }
    assert_eq!(by_channel.get("ch-1"), Some(&9));
    assert_eq!(by_channel.get("ch-2"), Some(&2));
}

#[test]
fn a_saturated_writer_keeps_the_unsent_acks_in_order_for_the_next_reconnect() {
    let pending = Arc::new(Mutex::new(VecDeque::new()));
    for sequence in 1..=3u64 {
        queue_pending_ack(
            &pending,
            AgentInstanceClientMessage::ChannelMessageAck {
                message_id: format!("msg-{sequence}"),
                channel_id: "ch-1".into(),
                sequence: Some(sequence),
            },
        );
    }

    // One slot: the first ack lands and the rest survive for the next writer.
    let (writer, mut receiver) = mpsc::channel(1);
    assert_eq!(flush_pending_acks(&pending, &writer), 1);
    let first: serde_json::Value = serde_json::from_str(&receiver.try_recv().unwrap()).unwrap();
    assert_eq!(first["messageId"], "msg-1");
    let queued = pending.lock().unwrap();
    assert_eq!(queued.len(), 2);
    let remaining: Vec<String> = queued
        .iter()
        .map(|ack| {
            serde_json::to_value(ack).unwrap()["messageId"]
                .as_str()
                .unwrap()
                .to_string()
        })
        .collect();
    assert_eq!(remaining, vec!["msg-2".to_string(), "msg-3".to_string()]);
}

#[test]
fn one_socket_drops_duplicate_live_and_history_delivery_by_message_identity() {
    let mut deduper = ChannelDeliveryDeduper::default();
    let message = test_channel_message(
        "message-1",
        Some(7),
        "user",
        Some("user:1"),
        "do the thing",
        "2026-08-04T00:00:00Z",
    );
    let live = AgentInstanceServerMessage::ChannelMessageReceived {
        message: message.clone(),
        client_message_id: None,
        ack_required: Some(true),
        interrupt_requested: Some(true),
        steer_allowed: None,
        delivery_intent: None,
        prompt: None,
        wake_entity_version: None,
    };

    assert!(deduper.accept(&live));
    assert!(
        !deduper.accept(&replay_frame(message.clone(), None)),
        "a history handoff racing the live frame must not create a second runtime turn",
    );

    let mut edited_v2 = message;
    edited_v2.entity_version = Some(2);
    edited_v2.edited_at = Some("2026-08-04T00:05:00Z".into());
    edited_v2.body = "PR #7 · CI 绿待评审".into();
    let edited_live = AgentInstanceServerMessage::ChannelMessageReceived {
        message: edited_v2.clone(),
        client_message_id: None,
        ack_required: Some(true),
        interrupt_requested: None,
        steer_allowed: None,
        delivery_intent: None,
        prompt: None,
        wake_entity_version: None,
    };
    assert!(
        deduper.accept(&edited_live),
        "an in-place edited block with a higher entity_version must wake the runtime for a new turn",
    );
    assert!(
        !deduper.accept(&replay_frame(edited_v2, None)),
        "a duplicate replay of the same edited entity_version is still deduplicated",
    );
}

async fn bind_agent_ws_fixture() -> (
    tokio::net::TcpListener,
    std::net::SocketAddr,
    AgentInstanceServerMessage,
) {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let connected = AgentInstanceServerMessage::AgentInstanceConnected {
        agent: trace_test_agent("instance:1"),
        peers: Vec::new(),
        hub_version: None,
        hub_release_channel: None,
        hub_capabilities: None,
    };
    (listener, address, connected)
}

fn ws_text_frame(
    server_msg: AgentInstanceServerMessage,
) -> tokio_tungstenite::tungstenite::Message {
    tokio_tungstenite::tungstenite::Message::Text(
        serde_json::to_string(&server_msg).unwrap().into(),
    )
}

/// Real WebSocket end-to-end proof: when an in-place GitHub fact block is first
/// seen at v1 (silent context) and later edited to v2 (CI failed) and v3 (CI
/// passed), each bumped `entity_version` delivered as work reaches the runtime
/// event stream and starts a fresh turn with the updated body.
#[tokio::test]
async fn in_place_edited_message_with_higher_entity_version_starts_a_new_turn_over_real_websocket() {
    use futures_util::SinkExt as _;
    let (listener, address, connected) = bind_agent_ws_fixture().await;
    let pr_block_id = "app:github:pr:lambdalabshq/xmatrix#7:ch-1";
    let make_block = |version: u64, edited_at: Option<&str>, body: &str| {
        let mut msg = test_channel_message(
            pr_block_id,
            Some(12),
            "app",
            Some("github"),
            body,
            "2026-12-02T08:00:00Z",
        );
        msg.entity_version = Some(version);
        msg.edited_at = edited_at.map(str::to_string);
        msg
    };
    fn received_frame(
        msg: crate::protocol::ChannelMessage,
        intent: Option<&str>,
    ) -> tokio_tungstenite::tungstenite::Message {
        ws_text_frame(AgentInstanceServerMessage::ChannelMessageReceived {
            message: msg,
            client_message_id: None,
            ack_required: Some(true),
            interrupt_requested: None,
            steer_allowed: None,
            delivery_intent: intent.map(str::to_string),
            prompt: None,
            wake_entity_version: None,
        })
    }
    let hub = tokio::spawn(async move {
        let mut ws = agent_socket_fixture::registered_agent_socket(&listener, &connected).await;
        // v1 arrives as context-only (CI running -> does not start a turn).
        ws.send(received_frame(make_block(1, None, "PR #7 · CI 跑着"), Some("context")))
            .await
            .unwrap();
        // v2 and v3 edit the same message_id in place and wake the subscriber as work.
        for (version, edited_at, body) in [
            (2, "2026-12-02T08:05:00Z", "PR #7 · CI 红"),
            (3, "2026-12-02T08:10:00Z", "PR #7 · CI 绿待评审"),
        ] {
            let block = make_block(version, Some(edited_at), body);
            ws.send(ws_text_frame(AgentInstanceServerMessage::ChannelMessageUpdated {
                channel_id: "ch-1".into(),
                message: block.clone(),
            }))
            .await
            .unwrap();
            ws.send(received_frame(block, None)).await.unwrap();
        }
        ws
    });

    let mut client = registered_test_client(address).await;
    let mut events = client.event_rx.take().unwrap();
    let mut received: Vec<(String, Option<u64>, String)> = Vec::new();
    while received.len() < 2 {
        let event = tokio::time::timeout(Duration::from_secs(5), events.recv())
            .await
            .expect("timed out waiting for in-place edited work deliveries")
            .expect("event stream closed");
        if let AgentInstanceConnectionEvent::Server(
            AgentInstanceServerMessage::ChannelMessageReceived { message, .. },
        ) = event
        {
            received.push((message.message_id, message.entity_version, message.body));
        }
    }
    assert_eq!(
        received,
        vec![
            (pr_block_id.to_string(), Some(2), "PR #7 · CI 红".to_string()),
            (pr_block_id.to_string(), Some(3), "PR #7 · CI 绿待评审".to_string()),
        ],
        "same message_id edited to v2 and v3 must each wake the runtime as a distinct turn",
    );
    let ws = hub.await.unwrap();
    client.disconnect();
    drop(ws);
}

/// End to end over two real WebSockets: the connection drops before the
/// runtime has acknowledged a message, and the reconnect's catch-up replays
/// it with one the first connection never carried.
#[tokio::test]
async fn a_reconnect_hands_the_runtime_only_what_it_does_not_already_hold() {
    use futures_util::SinkExt as _;
    let (listener, address, connected) = bind_agent_ws_fixture().await;
    let message = |id: &str, sequence| {
        test_channel_message(
            id,
            Some(sequence),
            "user",
            Some("user:1"),
            "do the thing",
            "2026-08-04T00:00:00Z",
        )
    };
    let frame = ws_text_frame;
    let hub = tokio::spawn(async move {
        let mut first = agent_socket_fixture::registered_agent_socket(&listener, &connected).await;
        first
            .send(frame(AgentInstanceServerMessage::ChannelMessageReceived {
                message: message("message-1", 7),
                client_message_id: None,
                ack_required: Some(true),
                interrupt_requested: None,
                steer_allowed: None,
                delivery_intent: None,
                prompt: None,
                wake_entity_version: None,
            }))
            .await
            .unwrap();
        drop(first);
        let mut second = agent_socket_fixture::registered_agent_socket(&listener, &connected).await;
        for (id, sequence) in [("message-1", 7), ("message-2", 8)] {
            second
                .send(frame(replay_frame(message(id, sequence), None)))
                .await
                .unwrap();
        }
        second
    });
    let mut client = registered_test_client(address).await;
    let mut events = client.event_rx.take().unwrap();
    let mut handed: Vec<String> = Vec::new();
    // What the runtime is handed, until the connection is quiet a moment after the catch-up.
    loop {
        let quiet = if handed.iter().any(|id| id == "message-2") {
            300
        } else {
            10_000
        };
        let Ok(Some(event)) =
            tokio::time::timeout(Duration::from_millis(quiet), events.recv()).await
        else {
            break;
        };
        if let AgentInstanceConnectionEvent::Server(
            AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
            | AgentInstanceServerMessage::ChannelHistoryReplay { message, .. },
        ) = event
        {
            handed.push(message.message_id);
        }
    }
    assert_eq!(
        handed,
        ["message-1", "message-2"],
        "the held message is one runtime turn; the one only the catch-up carried still arrives"
    );
    let second = hub.await.unwrap();
    client.disconnect();
    drop(second);
}

#[test]
fn channel_history_snapshot_updates_reconnect_waterline() {
    let waterlines = Arc::new(Mutex::new(HashMap::new()));
    let history = AgentInstanceServerMessage::ChannelHistory {
        request_id: None,
        channel_id: "ch-1".into(),
        messages: [
            ("msg-3", 3, "history", "2026-05-19T00:00:00Z"),
            ("msg-9", 9, "history latest", "2026-05-19T00:00:01Z"),
        ]
        .into_iter()
        .map(|(id, sequence, body, at)| {
            let mut message = test_channel_message(id, Some(sequence), "user", None, body, at);
            message.from.label = "Human".into();
            message.from.email = "human@example.com".into();
            message
        })
        .collect(),
    };

    remember_channel_waterline(&waterlines, &history);

    let waterlines = waterlines.lock().unwrap();
    assert_eq!(waterlines.get("ch-1"), Some(&9));
}

#[test]
fn dispatched_channel_message_completes_pending_request() {
    let request_id = "request-1".to_string();
    let message = AgentInstanceServerMessage::ChannelMessageDispatched {
        request_id: Some(request_id.clone()),
        message_id: "message-1".to_string(),
        channel_id: "channel-1".to_string(),
        recipients: Vec::new(),
    };

    assert_eq!(server_message_request_id(&message), Some(request_id));
}

#[test]
fn authority_compatible_channel_message_omits_live_delivery_ack_request() {
    let message =
        authority_compatible_channel_message("channel-1".to_string(), "visible error".to_string());
    let json = serde_json::to_value(message).unwrap();

    assert_eq!(json["type"], "channel_message");
    assert_eq!(json["channelId"], "channel-1");
    assert_eq!(json["body"], "visible error");
    assert!(json.get("ackRequired").is_none());
}

#[test]
fn reconnect_stops_only_on_a_terminal_hub_rejection() {
    let rejection = |code: &str, retryable: bool| AgentInstanceServerMessage::Error {
        request_id: None,
        message: "Agent credential does not match the live Authority run".into(),
        failure: Some(crate::protocol::AgentOperationFailure {
            code: code.into(),
            diagnostic_id: "diag_1".into(),
            retryable,
            stage: "relay.validate_binding".into(),
            origin_stage: None,
        }),
    };
    let reason = terminal_reconnect_rejection(&rejection("agent_run_binding_mismatch", false))
        .expect("a binding mismatch can never reconnect");
    assert!(reason.contains("agent_run_binding_mismatch"));
    assert!(terminal_reconnect_rejection(&rejection("agent_run_not_live", false)).is_some());
    assert!(terminal_reconnect_rejection(&rejection("agent_run_binding_mismatch", true)).is_none());
    assert!(terminal_reconnect_rejection(&rejection("relay_unavailable", false)).is_none());
    assert!(
        terminal_reconnect_rejection(&AgentInstanceServerMessage::Error {
            request_id: None,
            message: "Agent session request could not be completed".into(),
            failure: None,
        })
        .is_none()
    );
}

#[test]
fn reconnect_catchup_reestablishes_the_active_channel_before_replay() {
    let message = reconnect_channel_catchup_message(
        "channel-1".into(),
        Some(41),
        crate::protocol::AgentInstanceJoinEditWatermark::default(),
    );
    let json = serde_json::to_value(message).unwrap();

    assert_eq!(json["type"], "join_channel");
    assert_eq!(json["channelId"], "channel-1");
    assert_eq!(json["historyLimit"], 0);
    assert_eq!(json["afterSequence"], 41);
    assert!(json.get("editedAfter").is_none());

    let with_edit_watermark = reconnect_channel_catchup_message(
        "channel-1".into(),
        Some(41),
        crate::protocol::AgentInstanceJoinEditWatermark {
            edited_after: Some("2026-12-14T15:00:35.000Z".into()),
            ..Default::default()
        },
    );
    let json_with_edit = serde_json::to_value(with_edit_watermark).unwrap();
    assert_eq!(json_with_edit["editedAfter"], "2026-12-14T15:00:35.000Z");

    // Server-authored edit cursor holds advancing past ChannelJoined.server_time while
    // pending_edit_catchup_count > 0 so disconnecting before catch-up frames arrive keeps
    // the prior cursor (or falls back to LaunchContext.snapshot_at on initial join).
    let cursors: Arc<Mutex<HashMap<String, super::ChannelEditCursorState>>> =
        Arc::new(Mutex::new(HashMap::new()));
    let confirmed = || {
        cursors
            .lock()
            .unwrap()
            .get("channel-1")
            .and_then(|s| s.confirmed.as_ref())
            .map(|(_, ts)| ts.clone())
    };
    let send_joined = |rid: &str, ts: &str, pending: Option<usize>| {
        super::remember_channel_edit_cursor(
            &cursors,
            &AgentInstanceServerMessage::ChannelJoined {
                request_id: Some(rid.into()),
                channel_id: "channel-1".into(),
                agent: trace_test_agent("inst-1"),
                server_time: Some(ts.into()),
                pending_edit_catchup_count: pending,
                edit_catchup_cursor: None,
            },
        );
    };
    send_joined("r0", "2020-01-01T00:00:20Z", Some(2));
    assert_eq!(confirmed(), None);
    super::clear_pending_join_edit_cursors(&cursors);
    assert_eq!(confirmed(), None);

    // Rejoin with 2 pending frames; delivering both commits server_time.
    send_joined("r1", "2020-01-01T00:00:20Z", Some(2));
    let mut edited_msg = serde_json::from_value::<crate::protocol::ChannelMessage>(serde_json::json!({
        "messageId": "m-1",
        "channelId": "channel-1",
        "sequence": 1,
        "entityVersion": 2,
        "from": { "kind": "user", "label": "Daniel", "userId": "u1", "email": "d@x.test" },
        "body": "updated",
        "sentAt": "2020-01-01T00:00:01Z",
        "editedAt": "2020-01-01T00:00:05Z"
    }))
    .unwrap();
    let send_updated = |msg: &crate::protocol::ChannelMessage| {
        super::remember_channel_edit_cursor(
            &cursors,
            &AgentInstanceServerMessage::ChannelMessageUpdated {
                channel_id: "channel-1".into(),
                message: msg.clone(),
            },
        );
    };
    send_updated(&edited_msg);
    assert_eq!(confirmed(), None);
    super::remember_channel_edit_cursor(
        &cursors,
        &AgentInstanceServerMessage::ChannelMessageReceived {
            message: edited_msg.clone(),
            client_message_id: None,
            ack_required: Some(true),
            interrupt_requested: Some(true),
            steer_allowed: Some(true),
            delivery_intent: None,
            prompt: None,
            wake_entity_version: None,
        },
    );
    assert_eq!(confirmed().as_deref(), Some("2020-01-01T00:00:20Z"));
    // Older server timestamp never rewinds the cursor, newer live edit advances it.
    edited_msg.edited_at = Some("2020-01-01T00:00:02Z".into());
    send_updated(&edited_msg);
    assert_eq!(confirmed().as_deref(), Some("2020-01-01T00:00:20Z"));
    edited_msg.edited_at = Some("2020-01-01T00:00:25Z".into());
    send_updated(&edited_msg);
    assert_eq!(confirmed().as_deref(), Some("2020-01-01T00:00:25Z"));

    // Live update arriving BEFORE channel_joined must never advance confirmed cursor.
    let pre_join_cursors: Arc<Mutex<HashMap<String, super::ChannelEditCursorState>>> =
        Arc::new(Mutex::new(HashMap::new()));
    let mut pre_join_msg = edited_msg.clone();
    pre_join_msg.message_id = "other".into();
    pre_join_msg.edited_at = Some("2020-01-01T00:00:18Z".into());
    super::remember_channel_edit_cursor(
        &pre_join_cursors,
        &AgentInstanceServerMessage::ChannelMessageUpdated {
            channel_id: "channel-1".into(),
            message: pre_join_msg,
        },
    );
    super::remember_channel_edit_cursor(
        &pre_join_cursors,
        &AgentInstanceServerMessage::ChannelJoined {
            request_id: Some("join".into()),
            channel_id: "channel-1".into(),
            agent: trace_test_agent("inst-1"),
            server_time: Some("2020-01-01T00:00:20Z".into()),
            pending_edit_catchup_count: Some(3),
            edit_catchup_cursor: None,
        },
    );
    super::clear_pending_join_edit_cursors(&pre_join_cursors);
    assert_eq!(
        pre_join_cursors
            .lock()
            .unwrap()
            .get("channel-1")
            .and_then(|s| s.confirmed.as_ref()),
        None,
        "reconnect must fall back to the launch snapshot"
    );

    // Truncated edit catch-up batch holds confirmed cursor frozen even if live edits follow.
    super::remember_channel_edit_cursor(
        &pre_join_cursors,
        &AgentInstanceServerMessage::ChannelJoined {
            request_id: Some("join-trunc".into()),
            channel_id: "channel-1".into(),
            agent: trace_test_agent("inst-1"),
            server_time: None,
            pending_edit_catchup_count: Some(500),
            edit_catchup_cursor: Some(crate::protocol::EditCatchupCursor {
                edited_at: "2020-01-01T00:00:10Z".into(),
                sequence: 500,
            }),
        },
    );
    super::remember_channel_edit_cursor(
        &pre_join_cursors,
        &AgentInstanceServerMessage::ChannelMessageUpdated {
            channel_id: "channel-1".into(),
            message: edited_msg,
        },
    );
    assert_eq!(
        pre_join_cursors
            .lock()
            .unwrap()
            .get("channel-1")
            .and_then(|s| s.confirmed.as_ref()),
        None,
        "truncated catch-up must never confirm batch completion"
    );
}

#[test]
fn quota_snapshot_does_not_regress_when_an_old_turn_reports_usage() {
    let quota = |observed: &str, percent| LlmUsage {
        quota_source: Some("provider_api".into()),
        quota_observed_at: Some(observed.into()),
        quota_usages: Some(vec![LlmQuotaUsage {
            percent: Some(percent),
            ..Default::default()
        }]),
        ..Default::default()
    };
    let mut current = Some(quota("2026-09-21T18:30:00Z", 100.0));
    let mut stale = quota("2026-09-21T18:00:00Z", 20.0);
    stale.total_tokens = Some(200);
    super::merge_usage(&mut current, &stale);
    let current = current.unwrap();
    assert_eq!(current.total_tokens, Some(200));
    assert_eq!(current.quota_usages.unwrap()[0].percent, Some(100.0));
    assert_eq!(
        current.quota_observed_at.as_deref(),
        Some("2026-09-21T18:30:00Z")
    );
}

#[test]
fn stale_quota_is_removed_from_outbound_presence_but_newer_quota_recovers() {
    let client = test_client();
    let message = |observed: Option<&str>, percent| {
        super::AgentPresenceSnapshot {
            usage: Some(LlmUsage {
                total_tokens: Some(200),
                quota_source: Some("provider_api".into()),
                quota_observed_at: observed.map(str::to_string),
                quota_usages: Some(vec![LlmQuotaUsage {
                    percent: Some(percent),
                    ..Default::default()
                }]),
                ..Default::default()
            }),
            ..Default::default()
        }
        .message()
    };
    let mut fresh = message(Some("2026-09-21T18:30:00Z"), 100.0);
    client.prepare_outbound_message(&mut fresh);
    for observed in [Some("2026-09-21T18:00:00Z"), None, Some("invalid")] {
        let mut stale = message(observed, 20.0);
        client.prepare_outbound_message(&mut stale);
        let AgentInstanceClientMessage::PresenceUpdate {
            usage: Some(usage), ..
        } = stale
        else {
            panic!("expected usage")
        };
        assert!(usage.quota_usages.is_none());
        assert!(usage.quota_observed_at.is_none());
        assert_eq!(usage.total_tokens, Some(200));
    }
    let mut recovered = message(Some("2026-09-22T02:31:00+08:00"), 10.0);
    client.prepare_outbound_message(&mut recovered);
    let latest = client.latest_presence.lock().unwrap();
    assert_eq!(
        latest
            .as_ref()
            .unwrap()
            .usage
            .as_ref()
            .unwrap()
            .quota_usages
            .as_ref()
            .unwrap()[0]
            .percent,
        Some(10.0)
    );
}

#[test]
fn reconnect_replays_merged_presence_and_preserves_quota_windows() {
    let client = test_client();
    let full = super::AgentPresenceSnapshot {
        status: Some("busy".into()),
        activity: Some("working".into()),
        files: Some(vec!["src/main.rs".into()]),
        intent: Some("verify reconnect".into()),
        git_branch: Some("fix/reconnect".into()),
        capabilities: Some(vec!["chat".into(), "tools".into()]),
        runtime_state: Some(AgentRuntimeState {
            status: "running".into(),
            source: Some("codex".into()),
            active_channel_id: Some("channel-1".into()),
            started_at_millis: Some(1),
            updated_at_millis: Some(2),
            ..Default::default()
        }),
        goal: Some(Some(AgentGoalStatus {
            active: Some(true),
            objective: Some("restore presentation".into()),
            ..Default::default()
        })),
        model: Some("gpt-5.6-sol".into()),
        effort: Some("xhigh".into()),
        usage: Some(LlmUsage {
            input_tokens: Some(100),
            output_tokens: Some(23),
            total_tokens: Some(123),
            context_used_tokens: Some(123),
            context_window_tokens: Some(1_000),
            context_usage_percent: Some(12.3),
            quota_usages: Some(vec![LlmQuotaUsage {
                label: Some("5h".into()),
                window: Some("5h".into()),
                used: Some(30.0),
                limit: Some(100.0),
                remaining: Some(70.0),
                percent: Some(30.0),
                ..Default::default()
            }]),
            ..Default::default()
        }),
        ..Default::default()
    }
    .message();
    assert!(client.send_message(full).is_err());

    let token_only = super::AgentPresenceSnapshot {
        usage: Some(LlmUsage {
            input_tokens: Some(150),
            output_tokens: Some(30),
            total_tokens: Some(180),
            ..Default::default()
        }),
        ..Default::default()
    }
    .message();
    assert!(client.send_message(token_only).is_err());

    let (writer, mut receiver) = mpsc::channel(2);
    install_connected_writer(&client.write_tx, &client.latest_presence, writer).unwrap();
    let replay: serde_json::Value = serde_json::from_str(&receiver.try_recv().unwrap()).unwrap();
    assert_eq!(replay["type"], "presence_update");
    assert_eq!(replay["model"], "gpt-5.6-sol");
    assert_eq!(replay["effort"], "xhigh");
    assert_eq!(replay["gitBranch"], "fix/reconnect");
    assert_eq!(replay["goal"]["objective"], "restore presentation");
    assert_eq!(replay["runtimeState"]["status"], "running");
    assert_eq!(replay["usage"]["totalTokens"], 180);
    assert_eq!(replay["usage"]["contextWindowTokens"], 1_000);
    assert_eq!(replay["usage"]["quotaUsages"][0]["remaining"], 70.0);
    assert_eq!(replay["statusChips"][0]["id"], "model");
    assert_eq!(replay["statusChips"][0]["value"], "gpt-5.6-sol");
    assert_eq!(replay["statusChips"][1]["id"], "effort");
    assert_eq!(replay["statusChips"][1]["value"], "xhigh");
    assert!(client.write_tx_clone().is_some());
}

#[test]
fn reconnect_snapshot_resolves_and_retains_model_display_name_from_catalog() {
    let mut snapshot = super::AgentPresenceSnapshot::default();
    let presence =
        |model: Option<&str>,
         models: Option<Vec<crate::protocol::AgentModelInfo>>,
         status_chips: Option<Vec<crate::protocol::AgentStatusChip>>| {
            super::AgentPresenceSnapshot {
                status: Some("busy".into()),
                model: model.map(str::to_string),
                models,
                status_chips,
                ..Default::default()
            }
            .message()
        };
    let catalog = vec![crate::protocol::AgentModelInfo {
        id: "claude-fable-5-2".into(),
        model: "claude-fable-5-2".into(),
        display_name: Some("Fable 5.2".into()),
        is_default: Some(true),
        ..Default::default()
    }];
    snapshot.merge(&presence(Some("claude-fable-5-2"), Some(catalog), None));
    // A later raw-id model chip frame without `models` keeps the resolved name.
    snapshot.merge(&presence(
        Some("claude-fable-5-2"),
        None,
        Some(vec![crate::protocol::AgentStatusChip {
            id: "model".into(),
            label: "Model".into(),
            value: Some("claude-fable-5-2".into()),
            ..Default::default()
        }]),
    ));
    let AgentInstanceClientMessage::PresenceUpdate {
        model,
        status_chips,
        ..
    } = snapshot.message()
    else {
        panic!("expected presence update");
    };
    assert_eq!(model.as_deref(), Some("claude-fable-5-2"));
    let chips = status_chips.expect("expected model chip");
    assert_eq!(chips[0].id, "model");
    assert_eq!(chips[0].value.as_deref(), Some("Fable 5.2"));
}

#[test]
fn reconnect_snapshot_applies_explicit_goal_clear_and_idle_runtime_clear() {
    let client = test_client();
    let running = super::AgentPresenceSnapshot {
        status: Some("busy".into()),
        runtime_state: Some(AgentRuntimeState {
            status: "running".into(),
            ..Default::default()
        }),
        goal: Some(Some(AgentGoalStatus {
            objective: Some("old goal".into()),
            ..Default::default()
        })),
        ..Default::default()
    }
    .message();
    assert!(client.send_message(running).is_err());
    let cleared = super::AgentPresenceSnapshot {
        status: Some("idle".into()),
        goal: Some(None),
        ..Default::default()
    }
    .message();
    assert!(client.send_message(cleared).is_err());

    let replay = client
        .latest_presence
        .lock()
        .unwrap()
        .as_ref()
        .map(|snapshot| serde_json::to_value(snapshot.message()).unwrap())
        .unwrap();
    assert_eq!(replay["status"], "idle");
    assert!(replay.get("runtimeState").is_none());
    assert!(replay.get("goal").is_some_and(serde_json::Value::is_null));
}

#[test]
fn signal_disconnect_ignores_intentional_close() {
    let (generation, intentional_close, notify, disconnect_generation, tx, mut rx) =
        disconnect_state(3, true);

    signal_disconnect(
        3,
        &generation,
        &intentional_close,
        &notify,
        &disconnect_generation,
        &tx,
        "closed".into(),
    );

    assert_eq!(disconnect_generation.load(Ordering::Acquire), 0);
    assert!(rx.try_recv().is_err());
}

#[test]
fn signal_disconnect_emits_once_per_generation() {
    let (generation, intentional_close, notify, disconnect_generation, tx, mut rx) =
        disconnect_state(4, false);

    signal_disconnect(
        4,
        &generation,
        &intentional_close,
        &notify,
        &disconnect_generation,
        &tx,
        "first".into(),
    );
    signal_disconnect(
        4,
        &generation,
        &intentional_close,
        &notify,
        &disconnect_generation,
        &tx,
        "second".into(),
    );

    assert_eq!(disconnect_generation.load(Ordering::Acquire), 4);
    match rx.try_recv() {
        Ok(AgentInstanceConnectionEvent::Disconnected { reason }) => {
            assert_eq!(reason, "first")
        }
        other => panic!("expected one disconnect event, got {other:?}"),
    }
    assert!(rx.try_recv().is_err());
}

#[test]
fn remote_shutdown_close_reason_matches_web_stop() {
    assert!(is_remote_shutdown_close_reason("Stopped from xMatrix web"));
    assert!(is_remote_shutdown_close_reason("Stopped from xMatrix"));
    assert!(is_remote_shutdown_close_reason("Session expired"));
    assert!(!is_remote_shutdown_close_reason(
        "WebSocket read stream ended"
    ));
}

#[test]
fn local_trace_stays_off_the_writer_and_process_lifecycle_keeps_the_trace_session() {
    let client = test_client();
    let agent = trace_test_agent("instance:1");
    client.trace_store.lock().unwrap().bind_session(&agent, 0);
    let publish = AgentInstanceClientMessage::EventPublish {
        request_id: None,
        channel_id: "channel:1".into(),
        event_type: "llm_trace".into(),
        payload: serde_json::json!({ "payload": { "delta": "secret" } }),
        event_id: None,
        timestamp: None,
    };
    let (write_tx, mut write_rx) = mpsc::channel(1);
    *client.write_tx.lock().unwrap() = Some(write_tx);
    client.send(publish).expect("local trace record");
    assert!(
        write_rx.try_recv().is_err(),
        "local trace records must not occupy the relay writer queue"
    );
    assert_eq!(
        client
            .trace_store
            .lock()
            .unwrap()
            .history(
                "instance:1",
                crate::agent_trace_store::AgentHostTraceHistoryQuery {
                    max_events: 20,
                    ..Default::default()
                },
                now_ms()
            )
            .events
            .len(),
        1
    );

    let mut terminal = AgentInstanceClientMessage::AgentLifecycle {
        request_id: None,
        channel_id: Some("channel:1".into()),
        agent_id: Some("agent:1".into()),
        instance_id: Some("instance:1".into()),
        agent_name: Some("builder".into()),
        layer: "process".into(),
        status: "exited".into(),
        reason: None,
        detail: None,
        snapshot: None,
        resets_at: None,
        quota_scope: None,
        quota_scope_reason: None,
        usage: None,
        pending_tasks: None,
        ts: None,
    };
    client.prepare_outbound_message(&mut terminal);
    let history = client.trace_store.lock().unwrap().history(
        "instance:1",
        crate::agent_trace_store::AgentHostTraceHistoryQuery {
            max_events: 20,
            ..Default::default()
        },
        now_ms(),
    );
    assert_eq!(
        history.availability,
        crate::agent_trace_store::AgentHostTraceAvailability::Available
    );
    assert_eq!(history.events.len(), 1);
}

fn live_frame(channel_id: &str) -> crate::protocol::LiveOutputFrame {
    crate::protocol::LiveOutputFrame {
        channel_id: channel_id.into(),
        segment_id: "segment-1".into(),
        state: crate::protocol::LiveOutputState::Writing,
        append: Some("words".into()),
        tool_name: None,
        tool_detail: None,
        tool_diff: None,
        work_message_id: None,
        anchor_message_id: None,
        phase_since: None,
        working_presence: None,
        reply_message_id: None,
        reply_to_message_id: None,
        reply_after_message_id: None,
        reply_under_message_id: None,
        edit_message_id: None,
        edit_mode: None,
        reply_abandoned: None,
    }
}

fn written_seq(frames: &mut mpsc::Receiver<String>) -> Option<u64> {
    let frame: serde_json::Value = serde_json::from_str(&frames.try_recv().ok()?).unwrap();
    assert_eq!(frame["type"], "live_output");
    frame["seq"].as_u64()
}

#[test]
fn live_output_is_written_only_for_a_channel_someone_watches_now() {
    let client = presence_test_client();
    let (writer, mut frames) = mpsc::channel(WRITE_CHANNEL_CAPACITY);
    *client.write_tx.lock().unwrap() = Some(writer);

    // No watch was ever announced.
    assert!(!client.live_output_wanted("channel:1"));
    assert!(!client.send_live_output(live_frame("channel:1")));

    note_live_output_wanted(&client.live_output, 0, "channel:1".into(), 60_000);
    assert!(client.live_output_wanted("channel:1"));
    assert!(
        !client.send_live_output(live_frame("channel:2")),
        "a watch of one Channel reports nothing of another"
    );
    assert!(client.send_live_output(live_frame("channel:1")));
    assert!(client.send_live_output(live_frame("channel:1")));
    assert_eq!(written_seq(&mut frames), Some(1));
    assert_eq!(written_seq(&mut frames), Some(2));

    // A watch that ended: nothing more is written until it is renewed.
    note_live_output_wanted(&client.live_output, 0, "channel:1".into(), 0);
    assert!(!client.live_output_wanted("channel:1"));
    assert!(!client.send_live_output(live_frame("channel:1")));
    assert!(frames.try_recv().is_err());
}

#[test]
fn a_live_frame_is_dropped_unnumbered_rather_than_crowd_the_writer() {
    let client = presence_test_client();
    let (writer, mut frames) = mpsc::channel(WRITE_CHANNEL_CAPACITY);
    *client.write_tx.lock().unwrap() = Some(writer.clone());
    note_live_output_wanted(&client.live_output, 0, "channel:1".into(), 60_000);
    assert!(client.send_live_output(live_frame("channel:1")));
    assert_eq!(written_seq(&mut frames), Some(1));

    // Other frames wait in the writer: live output leaves them their room.
    for _ in 0..=WRITE_CHANNEL_CAPACITY - LIVE_OUTPUT_WRITER_HEADROOM {
        writer.try_send("queued".into()).unwrap();
    }
    assert!(!client.send_live_output(live_frame("channel:1")));
    client
        .send(AgentInstanceClientMessage::Ping { request_id: None })
        .expect("a control frame is still written");
    while frames.try_recv().is_ok() {}

    // The dropped frame took no number.
    assert!(client.send_live_output(live_frame("channel:1")));
    assert_eq!(written_seq(&mut frames), Some(2));
}

#[test]
fn a_new_socket_session_starts_without_watches_and_numbers_from_one() {
    let client = presence_test_client();
    let (writer, mut frames) = mpsc::channel(WRITE_CHANNEL_CAPACITY);
    *client.write_tx.lock().unwrap() = Some(writer);
    note_live_output_wanted(&client.live_output, 0, "channel:1".into(), 60_000);
    assert!(client.send_live_output(live_frame("channel:1")));
    assert_eq!(written_seq(&mut frames), Some(1));

    client
        .generation
        .store(1, std::sync::atomic::Ordering::Release);
    assert!(
        !client.send_live_output(live_frame("channel:1")),
        "the previous session's watch does not carry over"
    );
    // A want that was still in flight from the old session is not this one's.
    note_live_output_wanted(&client.live_output, 0, "channel:1".into(), 60_000);
    assert!(!client.live_output_wanted("channel:1"));
    note_live_output_wanted(&client.live_output, 1, "channel:1".into(), 60_000);
    assert!(client.send_live_output(live_frame("channel:1")));
    assert_eq!(written_seq(&mut frames), Some(1));
}

#[test]
fn instance_resume_key_includes_channel_workspace_and_machine_scope() {
    let metadata = serde_json::json!({
        "autoJoinChannelId": "channel-1",
        "workspaceCwd": "/work/project",
        "machineId": "machine-1",
    });

    let left = instance_resume_key_with_headless(
        "wss://relay.example/ws",
        Some("agent-1"),
        "codex",
        "codex",
        Some(&metadata),
        false,
    );
    let right = instance_resume_key_with_headless(
        "wss://relay.example/ws",
        Some("agent-1"),
        "codex",
        "codex",
        Some(&serde_json::json!({
            "autoJoinChannelId": "channel-2",
            "workspaceCwd": "/work/project",
            "machineId": "machine-1",
        })),
        false,
    );

    for observation in ["old", "renamed"] {
        let mut renamed = metadata.clone();
        renamed["hostname"] = serde_json::json!(observation);
        assert_eq!(
            left,
            instance_resume_key_with_headless(
                "wss://relay.example/ws",
                Some("agent-1"),
                "codex",
                "codex",
                Some(&renamed),
                false
            )
        );
    }
    assert!(
        instance_resume_key_with_headless(
            "wss://relay.example/ws",
            Some("agent-1"),
            "codex",
            "codex",
            Some(&serde_json::json!({"hostname":"host", "hostId":"host"})),
            false
        )
        .is_none()
    );
    assert_ne!(left, right);
    assert!(
        instance_resume_key_with_headless(
            "wss://relay.example/ws",
            Some("agent-1"),
            "codex",
            "codex",
            Some(&metadata),
            true
        )
        .is_none()
    );
}

#[test]
fn metadata_previous_instance_id_value_preserves_existing_object_fields() {
    let metadata = metadata_with_previous_instance_id_value(
        Some(serde_json::json!({ "workspaceCwd": "/work/project" })),
        "instance-1",
    )
    .expect("metadata");

    assert_eq!(metadata["workspaceCwd"], "/work/project");
    assert_eq!(metadata["previousInstanceId"], "instance-1");
}

mod operation_failure_tests {
    use super::super::*;

    type TestWsServer = tokio_tungstenite::WebSocketStream<tokio::net::TcpStream>;

    async fn accept_connect_frame(
        listener: tokio::net::TcpListener,
    ) -> (TestWsServer, serde_json::Value) {
        let (stream, _) = listener.accept().await.unwrap();
        let mut socket = tokio_tungstenite::accept_async(stream).await.unwrap();
        let request = socket.next().await.unwrap().unwrap().into_text().unwrap();
        let body: serde_json::Value = serde_json::from_str(&request).unwrap();
        assert_eq!(body["type"], "agent_instance_connect");
        (socket, body)
    }

    async fn send_json_frame(socket: &mut TestWsServer, payload: serde_json::Value) {
        socket
            .send(Message::Text(payload.to_string().into()))
            .await
            .unwrap();
    }

    fn connect_test_client(address: std::net::SocketAddr) -> AgentInstanceConnectionClient {
        super::test_client_at(format!("ws://{address}/ws/agent-instances"), "fixture-token")
    }

    fn test_serialized_agent() -> serde_json::Value {
        serde_json::json!({
            "id": "agent-1",
            "instanceId": "instance-1",
            "userId": "user-1",
            "name": "builder",
            "type": "codex",
            "email": "builder@xmatrix.local",
            "metadata": {},
            "status": "online",
            "connectedAt": "2026-12-01T00:00:00.000Z",
            "lastSeenAt": "2026-12-01T00:00:00.000Z"
        })
    }

    #[tokio::test]
    async fn a_missing_registration_confirmation_produces_typed_deadline_evidence() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let (stop, stopped) = tokio::sync::oneshot::channel::<()>();
        let server = tokio::spawn(async move {
            let (_socket, _body) = accept_connect_frame(listener).await;
            let _ = stopped.await;
        });
        let client = connect_test_client(address);
        let error = client.register().await.unwrap_err();
        let failure = error
            .operation_failure()
            .unwrap_or_else(|| panic!("expected typed deadline evidence, got {error}"));
        assert_eq!(failure.code, "relay.registration_timeout");
        assert_eq!(failure.stage, "relay.await_confirmation");
        assert!(failure.is_valid_observation());
        assert!(error.is_relay_transient());
        assert!(!error.to_string().contains("fixture-token"));
        let _ = stop.send(());
        server.await.unwrap();
    }

    #[test]
    fn safe_failure_classification_and_correlation_survive_the_client() {
        let failure = crate::protocol::AgentOperationFailure {
            code: "postgres_runtime_unavailable".into(),
            diagnostic_id: "diag_11111111-1111-4111-8111-111111111111".into(),
            stage: "relay.authenticate".into(),
            origin_stage: Some("authority.request".into()),
            retryable: true,
        };
        let error = agent_operation_error("Registration failed".into(), Some(failure));
        assert!(error.is_relay_transient());
        assert!(error.to_string().contains("postgres_runtime_unavailable"));
        assert!(error.to_string().contains("stage=relay.authenticate"));
        assert!(error.to_string().contains("origin=authority.request"));
        assert!(
            error
                .to_string()
                .contains("diag_11111111-1111-4111-8111-111111111111")
        );
        assert!(matches!(
            agent_operation_error("Denied".into(), None),
            CliError::Relay(_)
        ));
    }

    async fn send_agent_connected(
        socket: &mut TestWsServer,
        hub_capabilities: &[&str],
    ) -> serde_json::Value {
        let agent = test_serialized_agent();
        send_json_frame(
            socket,
            serde_json::json!({
                "type": "agent_instance_connected",
                "agent": agent,
                "peers": [],
                "hubCapabilities": hub_capabilities
            }),
        )
        .await;
        agent
    }

    #[tokio::test]
    async fn inline_join_channel_resolves_in_single_round_trip_when_hub_advertises_capability() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let (done_tx, done_rx) = tokio::sync::oneshot::channel::<()>();
        let server = tokio::spawn(async move {
            let (mut socket, body) = accept_connect_frame(listener).await;
            let inline = &body["joinChannel"];
            assert_eq!(inline["channelId"], "channel-inline-1");
            assert_eq!(inline["historyLimit"], 0);
            let inline_request_id = inline["requestId"]
                .as_str()
                .expect("inline joinChannel requestId")
                .to_string();

            let agent =
                send_agent_connected(&mut socket, &[AGENT_CONNECT_JOIN_CHANNEL_CAPABILITY]).await;
            send_json_frame(
                &mut socket,
                serde_json::json!({
                    "type": "channel_joined",
                    "requestId": inline_request_id,
                    "channelId": "channel-inline-1",
                    "agent": agent
                }),
            )
            .await;

            // Verify client does NOT send a redundant standalone join_channel frame.
            tokio::select! {
                _ = done_rx => {}
                next = socket.next() => {
                    if let Some(Ok(Message::Text(text))) = next {
                        let extra: serde_json::Value = serde_json::from_str(&text).unwrap();
                        assert_ne!(extra["type"], "join_channel", "unexpected standalone join_channel");
                    }
                }
            }
        });

        let mut client = connect_test_client(address);
        client.set_initial_join_channel("channel-inline-1".into(), 0);
        client.register().await.expect("register");
        client
            .join_channel("channel-inline-1".into(), 0)
            .await
            .expect("inline join_channel");
        let _ = done_tx.send(());
        client.disconnect();
        server.await.unwrap();
    }

    #[tokio::test]
    async fn truncated_join_requests_the_next_edit_page_over_the_same_socket() {
        let (listener, address) = super::attachment_test_listener().await;
        let server = tokio::spawn(async move {
            let (mut socket, body) = accept_connect_frame(listener).await;
            let agent = send_agent_connected(
                &mut socket,
                &[
                    AGENT_CONNECT_JOIN_CHANNEL_CAPABILITY,
                    crate::protocol::AGENT_JOIN_EDIT_CATCHUP_CAPABILITY,
                ],
            )
            .await;
            let cursor = serde_json::json!({"editedAt":"2026-12-14T15:00:36.000Z","sequence":500});
            send_json_frame(
                &mut socket,
                serde_json::json!({
                    "type": "channel_joined",
                    "requestId": body["joinChannel"]["requestId"],
                    "channelId": "ch-review",
                    "agent": agent,
                    "pendingEditCatchupCount": 1,
                    "editCatchupCursor": cursor,
                }),
            )
            .await;
            send_json_frame(
                &mut socket,
                serde_json::json!({
                    "type": "channel_message_updated",
                    "channelId": "ch-review",
                    "message": {
                        "messageId": "silent", "channelId": "ch-review", "sequence": 500,
                        "entityVersion": 2, "body": "draft",
                        "from": {"kind": "user", "label": "Test", "userId": "user-1"},
                        "sentAt": "2026-12-14T15:00:30Z", "editedAt": cursor["editedAt"]
                    }
                }),
            )
            .await;
            let continued_req = tokio::time::timeout(std::time::Duration::from_secs(2), async {
                while let Some(Ok(frame)) = socket.next().await {
                    if let Message::Text(text) = frame {
                        let v: serde_json::Value = serde_json::from_str(&text).unwrap();
                        if v["editCatchupCursor"] == cursor {
                            return Some(v);
                        }
                    }
                }
                None
            })
            .await
            .ok()
            .flatten();
            if let Some(req) = &continued_req {
                send_json_frame(
                    &mut socket,
                    serde_json::json!({
                        "type": "channel_joined",
                        "requestId": req["requestId"],
                        "channelId": "ch-review",
                        "agent": agent,
                        "serverTime": "2026-12-14T15:00:37.000Z",
                        "pendingEditCatchupCount": 1
                    }),
                )
                .await;
                send_json_frame(
                    &mut socket,
                    serde_json::json!({
                        "type": "channel_message_received",
                        "message": {
                            "messageId": "block-501", "channelId": "ch-review", "sequence": 501,
                            "entityVersion": 2, "body": "Question?",
                            "from": {"kind": "user", "label": "Test", "userId": "user-1"},
                            "sentAt": "2026-12-14T15:00:30Z", "editedAt": "2026-12-14T15:00:36.500Z"
                        },
                        "prompt": "Question?",
                        "ackRequired": true,
                        "interruptRequested": true
                    }),
                )
                .await;
            }
            continued_req.is_some()
        });
        let mut client = connect_test_client(address);
        let mut events = client.event_rx.take().unwrap();
        client.set_initial_join_channel("ch-review".into(), 0);
        client.register().await.unwrap();
        client.join_channel("ch-review".into(), 0).await.unwrap();
        let continued = server.await.unwrap();
        assert!(continued, "no continuation for the only waking edit on page 11");
        let received = tokio::time::timeout(std::time::Duration::from_secs(2), async {
            while let Some(event) = events.recv().await {
                if let AgentInstanceConnectionEvent::Server(
                    AgentInstanceServerMessage::ChannelMessageReceived { message, .. },
                ) = event
                    && message.message_id == "block-501"
                {
                    return true;
                }
            }
            false
        })
        .await
        .unwrap_or(false);
        client.disconnect();
        assert!(received, "page 11 waking edit was not delivered to runtime");
    }

    #[tokio::test]
    async fn inline_join_channel_falls_back_to_standalone_join_on_legacy_hub() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            let (mut socket, _body) = accept_connect_frame(listener).await;
            let agent = send_agent_connected(&mut socket, &[]).await;

            let join_text = socket.next().await.unwrap().unwrap().into_text().unwrap();
            let join_body: serde_json::Value = serde_json::from_str(&join_text).unwrap();
            assert_eq!(join_body["type"], "join_channel");
            assert_eq!(join_body["channelId"], "channel-legacy-1");
            send_json_frame(
                &mut socket,
                serde_json::json!({
                    "type": "channel_joined",
                    "requestId": join_body["requestId"],
                    "channelId": "channel-legacy-1",
                    "agent": agent
                }),
            )
            .await;
        });

        let mut client = connect_test_client(address);
        client.set_initial_join_channel("channel-legacy-1".into(), 0);
        client.register().await.expect("register");
        client
            .join_channel("channel-legacy-1".into(), 0)
            .await
            .expect("fallback join_channel");
        client.disconnect();
        server.await.unwrap();
    }

    #[tokio::test]
    async fn prebound_trace_and_presence_survive_parallel_arc_register() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let (seen_tx, seen_rx) = tokio::sync::oneshot::channel::<()>();
        let server = tokio::spawn(async move {
            let (mut socket, _body) = accept_connect_frame(listener).await;
            let _agent = send_agent_connected(&mut socket, &[]).await;
            let first_after_connect = socket.next().await.unwrap().unwrap().into_text().unwrap();
            let presence: serde_json::Value = serde_json::from_str(&first_after_connect).unwrap();
            assert_eq!(presence["type"], "presence_update");
            assert_eq!(presence["status"], "busy");
            let _ = seen_tx.send(());
        });

        let client = std::sync::Arc::new(connect_test_client(address));
        let provisional: crate::protocol::SerializedAgent =
            serde_json::from_value(test_serialized_agent()).unwrap();
        client.prebind_trace_session(&provisional);
        let _ = client.send_message(AgentInstanceClientMessage::EventPublish {
            request_id: None,
            channel_id: "channel-parallel-1".into(),
            event_type: "llm_trace".into(),
            payload: serde_json::json!({ "type": "turn_started", "source": "acp" }),
            event_id: Some("evt-pre-register".into()),
            timestamp: Some("2026-11-30T00:00:00Z".into()),
        });
        let busy_presence: AgentInstanceClientMessage = serde_json::from_value(serde_json::json!({
            "type": "presence_update",
            "status": "busy",
            "activity": "thinking"
        }))
        .unwrap();
        let _ = client.send_message(busy_presence);

        let (registered, _) = client.register().await.expect("register via Arc");
        assert_eq!(registered.instance_id, provisional.instance_id);
        let retained = client.trace_store.lock().unwrap().retained_event_count();
        assert_eq!(retained, 1, "prebound trace must survive registration");

        tokio::time::timeout(std::time::Duration::from_secs(5), seen_rx)
            .await
            .expect("buffered presence must flush upon connect")
            .unwrap();
        client.disconnect();
        server.await.unwrap();
    }

    #[test]
    fn connect_message_carries_coarse_platform_and_release_channel_without_fingerprints() {
        let frame = serialize_connect_message(
            "tok".into(),
            Some("id-1".into()),
            "builder".into(),
            "codex".into(),
            vec![crate::protocol::HUB_CAPABILITY_CHANNEL_DOCUMENT_V1.into()],
            None,
            None,
        )
        .expect("serialize connect message");
        let parsed: serde_json::Value = serde_json::from_str(&frame).unwrap();
        let platform = parsed["runtime"]["platform"].as_str();
        assert!(matches!(platform, Some("macos" | "windows" | "linux")));
        assert!(matches!(
            parsed["runtime"]["releaseChannel"].as_str(),
            Some("stable" | "beta" | "dev")
        ));
        assert_eq!(
            crate::protocol::infer_release_channel("4.16.1-beta.344").as_deref(),
            Some("beta")
        );
        assert_eq!(
            crate::protocol::infer_release_channel("4.16.1").as_deref(),
            Some("stable")
        );
        assert_eq!(
            crate::protocol::infer_release_channel("0.0.0").as_deref(),
            Some("dev")
        );
    }

    #[tokio::test]
    async fn block_stream_v1_open_delta_close_respects_hub_capability_and_correlates_result() {
        let client = super::presence_test_client();
        let (writer, mut frames) = mpsc::channel(WRITE_CHANNEL_CAPACITY);
        *client.write_tx.lock().unwrap() = Some(writer);

        // Without hub capability, block_stream_v1 frames are not written.
        let open_msg = AgentInstanceClientMessage::BlockStreamOpen {
            request_id: None,
            channel_id: "ch-1".into(),
            block_id: "b-1".into(),
            mode: crate::protocol::BlockStreamMode::Create,
            placement: None,
            initial_text: Some("Hi".into()),
            base_body: None,
            expected_entity_version: None,
        };
        assert!(!client.send_block_stream_frame(open_msg.clone()));
        assert!(frames.try_recv().is_err());

        // Once Hub advertises `block_stream_v1`, open -> delta -> close write in FIFO order.
        *client.hub_capabilities.write().unwrap() =
            vec![crate::protocol::BLOCK_STREAM_V1_CAPABILITY.into()];
        assert!(client.send_block_stream_frame(open_msg));
        assert!(client.send_block_stream_frame(AgentInstanceClientMessage::BlockStreamDelta {
            channel_id: "ch-1".into(),
            block_id: "b-1".into(),
            seq: 1,
            append: " there".into(),
        }));

        let close_client = Arc::new(client);
        let close_handle = {
            let c = close_client.clone();
            tokio::spawn(async move {
                c.close_block_stream(BlockStreamCloseRequest {
                    channel_id: "ch-1".into(),
                    block_id: "b-1".into(),
                    final_body: Some("Hi there".into()),
                    final_reply_execution_id: None,
                    launch: None,
                    wait: None,
                    read_through_sequence: None,
                })
                .await
            })
        };

        let f1: serde_json::Value = serde_json::from_str(&frames.recv().await.unwrap()).unwrap();
        let f2: serde_json::Value = serde_json::from_str(&frames.recv().await.unwrap()).unwrap();
        let f3: serde_json::Value = serde_json::from_str(&frames.recv().await.unwrap()).unwrap();
        assert_eq!(f1["type"], "block_stream_open");
        assert_eq!(f2["type"], "block_stream_delta");
        assert_eq!(f3["type"], "block_stream_close");
        let rid = f3["requestId"].as_str().unwrap().to_string();

        // Simulate Hub returning `block_stream_result` correlated by `requestId`.
        let tx = close_client.pending.lock().await.remove(&rid).unwrap();
        let _ = tx.send(AgentInstanceServerMessage::BlockStreamResult {
            request_id: Some(rid),
            channel_id: "ch-1".into(),
            block_id: "b-1".into(),
            action: "close".into(),
            ok: true,
            entity_version: Some(1),
            sequence: Some(9),
            body: Some("Hi there".into()),
            notice: None,
            code: None,
            error: None,
        });

        let outcome = close_handle.await.unwrap().expect("close_block_stream ok");
        assert_eq!(outcome.entity_version, Some(1));
        assert_eq!(outcome.sequence, Some(9));
        assert_eq!(outcome.body.as_deref(), Some("Hi there"));
    }
}

#[tokio::test]
async fn edit_continuation_survives_a_temporarily_full_writer() {
    let (tx, mut rx) = mpsc::channel(WRITE_CHANNEL_CAPACITY);
    for _ in 0..WRITE_CHANNEL_CAPACITY {
        tx.try_send("busy".to_string()).unwrap();
    }

    let cursors = Arc::new(Mutex::new(HashMap::new()));
    let waterlines = Arc::new(Mutex::new(HashMap::from([("ch-review".into(), 501_u64)])));
    let joined = AgentInstanceServerMessage::ChannelJoined {
        request_id: Some("first-batch".into()),
        channel_id: "ch-review".into(),
        agent: trace_test_agent("inst-1"),
        server_time: None,
        pending_edit_catchup_count: Some(0),
        edit_catchup_cursor: Some(crate::protocol::EditCatchupCursor {
            edited_at: "2026-12-14T15:00:38.000Z".into(),
            sequence: 500,
        }),
    };
    let (id, cursor) = super::remember_channel_edit_cursor(&cursors, &joined).unwrap();
    super::send_edit_catchup_continuation(&tx, &waterlines, &cursors, id, cursor);
    for _ in 0..WRITE_CHANNEL_CAPACITY {
        assert_eq!(rx.recv().await.unwrap(), "busy");
    }
    let followup = tokio::time::timeout(Duration::from_secs(1), rx.recv())
        .await
        .expect("no continuation after capacity returned on the same socket")
        .unwrap();
    let frame: serde_json::Value = serde_json::from_str(&followup).unwrap();
    assert_eq!(frame["type"], "join_channel");
    assert_eq!(frame["editCatchupCursor"]["sequence"], 500);
}
