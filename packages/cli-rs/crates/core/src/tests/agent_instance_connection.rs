mod agent_socket_fixture {
    include!(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/tests/support/agent_socket_fixture.rs"
    ));
}

use std::collections::{HashMap, VecDeque};
use std::future::Future;
use std::net::SocketAddr;
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, AtomicU64, Ordering},
};
use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use serde_json::{Value, json};
use tokio::sync::{Notify, mpsc};
use tokio_tungstenite::tungstenite::Message;

use crate::agent_trace_store::{
    AgentHostTraceAvailability as Avail, AgentHostTraceHistoryQuery as Query, HOST_TRACE_MAX_AGE_MS,
};
use crate::protocol::{
    AgentInstanceClientMessage as Cli, AgentInstanceJoinEditWatermark,
    AgentInstanceServerMessage as Srv, AgentOperationFailure, ChannelMessage, EditCatchupCursor,
    LiveOutputFrame, LlmQuotaUsage, LlmUsage,
};
use crate::test_support::{
    assert_json_subset, channel_msg, channel_msg_at, http_reply, received_msg, replay_msg,
    spawn_http_replies, test_agent,
};

use super::*;

type TestWsServer = tokio_tungstenite::WebSocketStream<tokio::net::TcpStream>;

fn client_at(url: impl Into<String>, token: &str) -> AgentInstanceConnectionClient {
    AgentInstanceConnectionClient::new(
        url.into(),
        token.into(),
        "builder".into(),
        "codex".into(),
        None,
    )
}

fn test_client() -> AgentInstanceConnectionClient {
    client_at("ws://127.0.0.1:8787/ws/agent-instances", "token")
}

fn connected_client(cap: usize) -> (Arc<AgentInstanceConnectionClient>, mpsc::Receiver<String>) {
    let client = Arc::new(test_client());
    let (write_tx, rx) = mpsc::channel(cap);
    *client.io.write_tx.lock().unwrap() = Some(write_tx);
    (client, rx)
}

fn from_json<T: serde::de::DeserializeOwned>(val: Value) -> T {
    serde_json::from_value(val).unwrap()
}

fn to_val<T: serde::Serialize>(val: &T) -> Value {
    serde_json::to_value(val).unwrap()
}

fn next_json(rx: &mut mpsc::Receiver<String>) -> Value {
    serde_json::from_str(&rx.try_recv().unwrap()).unwrap()
}

async fn recv_json(rx: &mut mpsc::Receiver<String>) -> Value {
    serde_json::from_str(&rx.recv().await.unwrap()).unwrap()
}

async fn ws_next_json(ws: &mut TestWsServer) -> Value {
    serde_json::from_str(&ws.next().await.unwrap().unwrap().into_text().unwrap()).unwrap()
}

fn ws_frame(msg: &Srv) -> Message {
    Message::Text(serde_json::to_string(msg).unwrap().into())
}

async fn spawn_ws<F, Fut, T>(f: F) -> (SocketAddr, tokio::task::JoinHandle<T>)
where
    F: FnOnce(tokio::net::TcpListener) -> Fut + Send + 'static,
    Fut: Future<Output = T> + Send + 'static,
    T: Send + 'static,
{
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    (addr, tokio::spawn(f(listener)))
}

async fn accept_connect(listener: &tokio::net::TcpListener) -> (TestWsServer, Value) {
    let (stream, _) = listener.accept().await.unwrap();
    let mut ws = tokio_tungstenite::accept_async(stream).await.unwrap();
    let body = ws_next_json(&mut ws).await;
    assert_eq!(body["type"], "agent_instance_connect");
    (ws, body)
}

async fn send_json(ws: &mut TestWsServer, payload: Value) {
    ws.send(Message::Text(payload.to_string().into()))
        .await
        .unwrap();
}

async fn send_connected(ws: &mut TestWsServer, caps: &[&str]) -> Value {
    let agent = to_val(&test_agent("instance-1"));
    send_json(
        ws,
        json!({"type":"agent_instance_connected","agent":agent,"peers":[],"hubCapabilities":caps}),
    )
    .await;
    agent
}

async fn registered_client(addr: SocketAddr) -> AgentInstanceConnectionClient {
    let client = client_at(format!("ws://{addr}/ws/agent-instances"), "fixture-token");
    client.register().await.unwrap();
    client
}

async fn pending_presence_commit() -> (
    Arc<AgentInstanceConnectionClient>,
    mpsc::Receiver<String>,
    tokio::task::JoinHandle<Result<()>>,
) {
    let (client, mut frames) = connected_client(4);
    let c = client.clone();
    let commit = tokio::spawn(async move {
        c.commit_presence(from_json(
            json!({"type":"presence_update","model":"claude-observed"}),
        ))
        .await
    });
    let _ = frames.recv().await.unwrap();
    let _ = frames.recv().await.unwrap();
    (client, frames, commit)
}

#[test]
fn pure_helpers_rate_limit_urls_rejections_and_resume_keys() {
    let last = AtomicU64::new(0);
    for (ts, want) in [
        (59_999, false),
        (60_000, true),
        (60_001, false),
        (120_000, true),
    ] {
        assert_eq!(should_log_client_network_sample_failure(ts, &last), want);
    }

    assert_eq!(
        derive_connection_url("wss://hub.example.com/ws/machine-daemons?stale=1"),
        "wss://hub.example.com/ws/agent-instances"
    );
    assert_eq!(
        derive_connection_url_for_owner(
            "wss://hub.example.com/ws/machine-daemons?stale=1",
            "user_1"
        ),
        "wss://hub.example.com/ws/agent-instances?owner=user_1"
    );
    assert_eq!(
        derive_connection_url_for_owner("https://hub.example.com", "not a user"),
        "wss://hub.example.com/ws/agent-instances"
    );
    assert_eq!(
        derive_http_base_url("wss://hub.example.com/ws/agent-instances"),
        "https://hub.example.com"
    );

    let disp: Srv = from_json(
        json!({"type":"channel_message_dispatched","requestId":"request-1","messageId":"m-1","channelId":"ch-1","recipients":[]}),
    );
    assert_eq!(
        server_message_request_id(&disp).as_deref(),
        Some("request-1")
    );

    let compat = to_val(&authority_compatible_channel_message(
        "ch-1".into(),
        "visible error".into(),
    ));
    assert_json_subset(
        &compat,
        &json!({"type":"channel_message","channelId":"ch-1","body":"visible error"}),
    );
    assert!(compat.get("ackRequired").is_none());

    for (reason, want) in [
        ("Stopped from xMatrix web", true),
        ("Stopped from xMatrix", true),
        ("Session expired", true),
        ("WebSocket read stream ended", false),
    ] {
        assert_eq!(is_remote_shutdown_close_reason(reason), want);
    }

    let err_msg = |code: Option<&str>, retryable: bool| -> Srv {
        from_json(match code {
            Some(c) => {
                json!({"type":"error","message":"denied","failure":{"code":c,"diagnosticId":"d1","retryable":retryable,"stage":"relay.validate_binding"}})
            }
            None => json!({"type":"error","message":"failed"}),
        })
    };
    let rej = terminal_reconnect_rejection(&err_msg(Some("agent_run_binding_mismatch"), false));
    assert!(rej.unwrap().contains("agent_run_binding_mismatch"));
    assert!(terminal_reconnect_rejection(&err_msg(Some("agent_run_not_live"), false)).is_some());
    for (code, retryable) in [
        (Some("agent_run_binding_mismatch"), true),
        (Some("relay_unavailable"), false),
        (None, false),
    ] {
        assert!(terminal_reconnect_rejection(&err_msg(code, retryable)).is_none());
    }

    let meta = json!({"autoJoinChannelId":"ch-1","workspaceCwd":"/work","machineId":"m-1"});
    let key = |m: &Value, headless| {
        instance_resume_key_with_headless(
            "wss://r/ws",
            Some("a-1"),
            "codex",
            "codex",
            Some(m),
            headless,
        )
    };
    let left = key(&meta, false);
    let right = key(
        &json!({"autoJoinChannelId":"ch-2","workspaceCwd":"/work","machineId":"m-1"}),
        false,
    );
    for host in ["old", "renamed"] {
        let mut renamed = meta.clone();
        renamed["hostname"] = json!(host);
        assert_eq!(left, key(&renamed, false));
    }
    assert!(key(&json!({"hostname":"h","hostId":"h"}), false).is_none());
    assert_ne!(left, right);
    assert!(key(&meta, true).is_none());

    let prev =
        metadata_with_previous_instance_id_value(Some(json!({"workspaceCwd":"/work"})), "inst-1")
            .unwrap();
    assert_json_subset(
        &prev,
        &json!({"workspaceCwd":"/work","previousInstanceId":"inst-1"}),
    );

    let frame = serialize_connect_message(
        "tok".into(),
        Some("id-1".into()),
        "builder".into(),
        "codex".into(),
        vec![crate::protocol::HUB_CAPABILITY_CHANNEL_DOCUMENT_V1.into()],
        None,
        None,
    )
    .unwrap();
    let parsed: Value = serde_json::from_str(&frame).unwrap();
    assert!(matches!(
        parsed["runtime"]["platform"].as_str(),
        Some("macos" | "windows" | "linux")
    ));
    assert!(matches!(
        parsed["runtime"]["releaseChannel"].as_str(),
        Some("stable" | "beta" | "dev")
    ));
    for (ver, ch) in [
        ("4.16.1-beta.344", "beta"),
        ("4.16.1", "stable"),
        ("0.0.0", "dev"),
    ] {
        assert_eq!(
            crate::protocol::infer_release_channel(ver).as_deref(),
            Some(ch)
        );
    }
}

#[tokio::test]
async fn presence_commit_lifecycle_and_cancellation() {
    for scenario in [
        "committed",
        "refused",
        "reconnected",
        "queue-full",
        "offline",
    ] {
        let (client, mut frames) = connected_client(if scenario == "queue-full" { 1 } else { 4 });
        if scenario == "offline" {
            *client.io.write_tx.lock().unwrap() = None;
        }
        let c = client.clone();
        let commit = tokio::spawn(async move {
            c.commit_presence(from_json(
                json!({"type":"presence_update","model":"claude-observed","effort":"medium"}),
            ))
            .await
        });
        if matches!(scenario, "offline" | "queue-full") {
            assert!(commit.await.unwrap().is_err());
            assert!(client.io.pending.lock().await.is_empty());
            continue;
        }
        let (p, ping) = (recv_json(&mut frames).await, recv_json(&mut frames).await);
        assert_eq!(
            (&p["type"], &ping["type"]),
            (&json!("presence_update"), &json!("ping"))
        );
        assert_eq!(p["requestId"], ping["requestId"]);
        assert!(!commit.is_finished());
        let id = ping["requestId"].as_str().unwrap().to_string();
        if scenario == "reconnected" {
            client.io.generation.fetch_add(1, Ordering::AcqRel);
        }
        let resp: Srv = if scenario == "refused" {
            from_json(json!({"type":"error","requestId":id,"message":"refused"}))
        } else {
            from_json(json!({"type":"pong","requestId":id,"ts":"2026-10-03T23:00:00Z"}))
        };
        client
            .io
            .pending
            .lock()
            .await
            .remove(&id)
            .unwrap()
            .send(resp)
            .unwrap();
        assert_eq!(commit.await.unwrap().is_ok(), scenario == "committed");
        assert!(client.io.pending.lock().await.is_empty());
    }

    let (client, _frames, commit) = pending_presence_commit().await;
    assert_eq!(client.io.pending.lock().await.len(), 1);
    commit.abort();
    assert!(commit.await.unwrap_err().is_cancelled());
    assert!(client.io.pending.lock().await.is_empty());
}

#[tokio::test(start_paused = true)]
async fn paused_timers_cover_heartbeat_commit_timeout_and_trace_reaping() {
    let (write_tx, mut frames) = mpsc::channel::<String>(4);
    let (event_tx, _events) = mpsc::unbounded_channel();
    let ping_io = Arc::new(SessionIo::new(event_tx, None));
    ping_io.generation.store(7, Ordering::Release);
    let ping = spawn_ping(write_tx, 7, ping_io);
    tokio::time::advance(Duration::from_millis(HEARTBEAT_INTERVAL_MS + 1)).await;
    let frame = frames.recv().await.unwrap();
    ping.abort();
    assert_eq!(frame, EDGE_HEARTBEAT_FRAME);
    let hub_path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../protocol/src/connections/human.ts");
    if hub_path.exists() {
        assert!(
            std::fs::read_to_string(hub_path)
                .unwrap()
                .contains(&format!("HUMAN_HEARTBEAT_PING = '{frame}'"))
        );
    }

    let (client, _frames, commit) = pending_presence_commit().await;
    tokio::time::advance(Duration::from_millis(REQUEST_TIMEOUT_MS + 1)).await;
    assert!(
        commit
            .await
            .unwrap()
            .unwrap_err()
            .to_string()
            .contains("timed out")
    );
    assert!(client.io.pending.lock().await.is_empty());

    let (reap_tx, _reap_rx) = mpsc::unbounded_channel();
    let reap_io = Arc::new(SessionIo::new(reap_tx, None));
    {
        let mut s = reap_io.trace_store.lock().unwrap();
        s.bind_session(&test_agent("i:1"), 1_000);
        s.record(
            "ch:1",
            json!({"payload":{"delta":"secret"}}),
            "e:1".into(),
            "2026-07-20T00:00:00Z".into(),
            1_000,
        );
    }
    let clock = Arc::new(AtomicU64::new(1_000));
    let tc = clock.clone();
    let reaper = spawn_trace_reaper(reap_io.clone(), move || tc.load(Ordering::Acquire));
    tokio::task::yield_now().await;
    assert_eq!(
        reap_io.trace_store.lock().unwrap().retained_event_count(),
        1
    );
    clock.store(1_000 + HOST_TRACE_MAX_AGE_MS + 1, Ordering::Release);
    tokio::time::advance(Duration::from_millis(TRACE_REAP_INTERVAL_MS)).await;
    tokio::task::yield_now().await;
    {
        let s = reap_io.trace_store.lock().unwrap();
        assert_eq!(
            (s.retained_event_count(), s.has_expired_history()),
            (0, true)
        );
        assert_eq!(s.current_instance_id(), Some("i:1"));
    }
    reaper.abort();
}

#[tokio::test]
async fn attachment_download_enforces_binding_seeds_channels_and_retries_404() {
    let client = client_at("http://127.0.0.1:1", "run-token");
    let err = client
        .download_channel_attachment("ch-other", "m-1", "a-1", 3)
        .await
        .unwrap_err();
    assert!(err.to_string().contains("outside the Agent run binding"));

    for ch in ["birth-channel", "thread-root-channel", "  "] {
        client.allow_attachment_download_channel(ch);
    }
    let channels = client.history_channels.lock().unwrap().clone();
    assert_eq!(channels.len(), 2);
    assert!(channels.contains("birth-channel") && channels.contains("thread-root-channel"));
    client
        .history_channels
        .lock()
        .unwrap()
        .insert("birth-channel".into());
    assert!(
        client
            .history_channels
            .lock()
            .unwrap()
            .contains("thread-root-channel")
    );

    let png = http_reply("200 OK", "content-type: image/png\r\n", b"PNG");
    let nf = http_reply("404 Not Found", "", b"");
    for (replies, check_req) in [
        (vec![png.clone()], true),
        (vec![nf.clone(), nf, png], false),
    ] {
        let (addr, _, server) = spawn_http_replies(replies).await;
        let dl_client = client_at(format!("ws://{addr}/ws/agent-instances"), "run-token");
        dl_client
            .history_channels
            .lock()
            .unwrap()
            .insert("channel-1".into());
        let dl = dl_client
            .download_channel_attachment("channel-1", "message-1", "attachment-1", 3)
            .await
            .unwrap();
        assert_eq!(
            (dl.mime_type.as_str(), dl.bytes.as_slice()),
            ("image/png", b"PNG".as_slice())
        );
        let reqs = server.await.unwrap();
        if check_req {
            assert!(
                reqs[0].starts_with(
                    "POST /api/relay-v2/message-attachments/product-media HTTP/1.1\r\n"
                )
            );
            assert!(
                reqs[0]
                    .to_ascii_lowercase()
                    .contains("\r\nauthorization: bearer run-token\r\n")
            );
            assert!(reqs[0].contains(
                r#"{"attachmentId":"attachment-1","channelId":"channel-1","messageId":"message-1"}"#
            ));
        }
    }
}

#[tokio::test]
async fn trace_store_writer_drop_and_real_ws_waiting_read() {
    let (tx, mut rx) = mpsc::channel(1);
    tx.send("busy".into()).await.unwrap();
    let resp: Cli = from_json(
        json!({"type":"trace_history_result","requestId":"r:1","instanceId":"i:1","availability":"available","complete":true,"events":[]}),
    );
    let sender = tokio::spawn(async move { send_trace_history_response(&tx, &resp).await });
    tokio::task::yield_now().await;
    assert!(!sender.is_finished());
    assert_eq!(rx.recv().await.as_deref(), Some("busy"));
    assert!(sender.await.unwrap());
    let delivered = rx.recv().await.unwrap();
    assert!(delivered.contains("trace_history_result") && delivered.contains("r:1"));

    let client = test_client();
    let agent = test_agent("i:1");
    client
        .io
        .trace_store
        .lock()
        .unwrap()
        .bind_session(&agent, 1_000);
    let (tx, mut rx) = mpsc::channel(1);
    *client.io.write_tx.lock().unwrap() = Some(tx);
    client.send(from_json(json!({"type":"event_publish","channelId":"ch:1","eventType":"llm_trace","payload":{"payload":{"delta":"secret"}}}))).unwrap();
    assert!(rx.try_recv().is_err());
    let mut term: Cli = from_json(
        json!({"type":"agent_lifecycle","channelId":"ch:1","agentId":"agent:1","instanceId":"i:1","agentName":"builder","layer":"process","status":"exited"}),
    );
    client.prepare_outbound_message(&mut term);
    let q = Query {
        max_events: 20,
        ..Default::default()
    };
    let h = client
        .io
        .trace_store
        .lock()
        .unwrap()
        .history("i:1", q, now_ms());
    assert_eq!((h.availability, h.events.len()), (Avail::Available, 1));
    let io_ref = client.io.clone();
    drop(client);
    {
        let mut s = io_ref.trace_store.lock().unwrap();
        assert_eq!(
            (s.current_instance_id(), s.retained_event_count()),
            (None, 0)
        );
        assert_eq!(s.history("i:1", q, now_ms()).availability, Avail::Expired);
    }

    let (asked_tx, asked_rx) = tokio::sync::oneshot::channel();
    let (answer_tx, mut answer_rx) = tokio::sync::oneshot::channel();
    let hub_agent = agent.clone();
    let (addr, _hub) = spawn_ws(move |listener| async move {
        let mut ws = agent_socket_fixture::registered_agent_socket(
            &listener,
            json!({"type":"agent_instance_connected","agent":hub_agent,"peers":[],"hubCapabilities":["channel_activity"]}),
        ).await;
        tokio::time::sleep(Duration::from_millis(100)).await;
        send_json(&mut ws, json!({"type":"trace_history_requested","requestId":"r:wait","instanceId":"i:1","maxEvents":500,"since":"2026-07-20T00:00:01Z","waitMs":10_000})).await;
        let _ = asked_tx.send(std::time::Instant::now());
        while let Some(Ok(m)) = ws.next().await {
            if let Ok(t) = m.into_text()
                && let Ok(v) = serde_json::from_str::<Value>(&t)
                && v["type"] == "trace_history_result"
            {
                let _ = answer_tx.send((std::time::Instant::now(), v));
                break;
            }
        }
    })
    .await;

    let client = registered_client(addr).await;
    assert!(client.hub_accepts("channel_activity") && !client.hub_accepts("channel_unknown"));
    client
        .io
        .trace_store
        .lock()
        .unwrap()
        .bind_session(&agent, now_ms());
    let publish = |id: &str, at: &str| -> Cli {
        from_json(
            json!({"type":"event_publish","channelId":"ch:1","eventType":"llm_trace","payload":{"phase":"tool_call"},"eventId":id,"timestamp":at}),
        )
    };
    client
        .send_message(publish("e:1", "2026-07-20T00:00:01Z"))
        .unwrap();
    let asked = asked_rx.await.unwrap();
    tokio::time::sleep(Duration::from_millis(300)).await;
    assert!(answer_rx.try_recv().is_err());
    client
        .send_message(publish("e:2", "2026-07-20T00:00:02Z"))
        .unwrap();
    let (answered, value) = tokio::time::timeout(Duration::from_secs(5), answer_rx)
        .await
        .unwrap()
        .unwrap();
    assert!(answered.duration_since(asked) >= Duration::from_millis(300));
    assert_eq!(value["requestId"], "r:wait");
    let ids: Vec<_> = value["events"]
        .as_array()
        .unwrap()
        .iter()
        .map(|e| e["id"].as_str().unwrap())
        .collect();
    assert_eq!(ids, ["e:2", "e:1"]);
    client.disconnect();
}

#[test]
fn signal_disconnect_waterlines_acks_and_unanswered_reports() {
    for (cur_gen, call_gen, intentional, calls, want_gen, want_reason) in [
        (2, 1, false, 1, 0, None),
        (3, 3, true, 1, 0, None),
        (4, 4, false, 2, 4, Some("first")),
    ] {
        let generation = Arc::new(AtomicU64::new(cur_gen));
        let ic = Arc::new(AtomicBool::new(intentional));
        let notify = Arc::new(Notify::new());
        let dgen = Arc::new(AtomicU64::new(0));
        let (tx, mut rx) = mpsc::unbounded_channel();
        for idx in 0..calls {
            let r = if idx == 0 { "first" } else { "second" };
            signal_disconnect_raw(call_gen, &generation, &ic, &notify, &dgen, &tx, r.into());
        }
        assert_eq!(dgen.load(Ordering::Acquire), want_gen);
        match want_reason {
            Some(want) => assert!(
                matches!(rx.try_recv(), Ok(AgentInstanceConnectionEvent::Disconnected { reason }) if reason == want)
            ),
            None => assert!(rx.try_recv().is_err()),
        }
        assert!(rx.try_recv().is_err());
    }

    let wl = Arc::new(Mutex::new(HashMap::new()));
    remember_channel_waterline(
        &wl,
        &replay_msg(channel_msg("m-7", Some(7), "user", None, "r"), None),
    );
    assert_eq!(wl.lock().unwrap().get("ch-1"), None);
    advance_channel_waterline(&wl, "ch-1".into(), Some(7));
    assert_eq!(wl.lock().unwrap().get("ch-1"), Some(&7));
    let hist = Srv::ChannelHistory {
        request_id: None,
        channel_id: "ch-1".into(),
        messages: [3, 9]
            .map(|s| channel_msg(&format!("m-{s}"), Some(s), "user", None, "h"))
            .into(),
    };
    remember_channel_waterline(&wl, &hist);
    assert_eq!(wl.lock().unwrap().get("ch-1"), Some(&9));

    let client = test_client();
    client
        .ack_channel_message("msg-7".into(), "ch-1".into(), Some(7))
        .unwrap();
    assert_eq!(client.pending_acks.lock().unwrap().len(), 1);
    assert_eq!(
        client.io.channel_waterlines.lock().unwrap().get("ch-1"),
        Some(&7)
    );
    let (w, mut rx) = mpsc::channel(4);
    assert_eq!(flush_pending_acks(&client.pending_acks, &w), 1);
    assert_json_subset(
        &next_json(&mut rx),
        &json!({"type":"channel_message_ack","messageId":"msg-7","sequence":7}),
    );
    assert!(client.pending_acks.lock().unwrap().is_empty());
    assert_eq!(flush_pending_acks(&client.pending_acks, &w), 0);

    let client = test_client();
    let (w, dead_rx) = mpsc::channel(4);
    install_connected_writer(&client.io.write_tx, &client.io.latest_presence, w).unwrap();
    client
        .ack_channel_message("msg-7".into(), "ch-1".into(), Some(7))
        .unwrap();
    assert!(client.pending_acks.lock().unwrap().is_empty());
    drop(dead_rx);
    let (w2, mut rx2) = mpsc::channel(4);
    assert_eq!(
        replay_last_channel_acks(&client.io.last_channel_acks, &w2),
        1
    );
    assert_eq!(next_json(&mut rx2)["sequence"], 7);

    let acks = Arc::new(Mutex::new(HashMap::new()));
    let make_ack = |ch: &str, seq: u64| -> Cli {
        from_json(
            json!({"type":"channel_message_ack","messageId":format!("{ch}-{seq}"),"channelId":ch,"sequence":seq}),
        )
    };
    for (ch, seq) in [("ch-1", 3), ("ch-1", 9), ("ch-1", 5), ("ch-2", 2)] {
        remember_last_channel_ack(&acks, &make_ack(ch, seq));
    }
    let (w, mut rx) = mpsc::channel(4);
    assert_eq!(replay_last_channel_acks(&acks, &w), 2);
    let mut by_ch = HashMap::new();
    while let Ok(s) = rx.try_recv() {
        let f: Value = serde_json::from_str(&s).unwrap();
        by_ch.insert(
            f["channelId"].as_str().unwrap().to_string(),
            f["sequence"].as_u64().unwrap(),
        );
    }
    assert_eq!((by_ch.get("ch-1"), by_ch.get("ch-2")), (Some(&9), Some(&2)));

    let pending = Arc::new(Mutex::new(VecDeque::new()));
    for seq in 1..=3 {
        queue_pending_ack(&pending, make_ack("ch-1", seq));
    }
    let (w, mut rx) = mpsc::channel(1);
    assert_eq!(flush_pending_acks(&pending, &w), 1);
    assert_eq!(next_json(&mut rx)["messageId"], "ch-1-1");
    let left: Vec<_> = pending
        .lock()
        .unwrap()
        .iter()
        .map(|a| to_val(a)["messageId"].as_str().unwrap().to_string())
        .collect();
    assert_eq!(left, ["ch-1-2", "ch-1-3"]);

    // Unanswered reports replay across dead sockets until settled.
    let client = test_client();
    for id in ["r-1", "r-2", "r-3"] {
        client.send_report(id.into(), from_json(json!({"type":"channel_activity","requestId":id,"channelId":"ch-1","activity":{"kind":"pull_request","url":"https://github.com/acme/app/pull/7"}})));
    }
    let (w1, mut rx1) = mpsc::channel(8);
    assert_eq!(
        replay_unanswered_reports(&client.io.unanswered_reports, &w1),
        3
    );
    assert_json_subset(
        &next_json(&mut rx1),
        &json!({"type":"channel_activity","requestId":"r-1","activity":{"kind":"pull_request"}}),
    );
    let (w2, _rx2) = mpsc::channel(8);
    assert_eq!(
        replay_unanswered_reports(&client.io.unanswered_reports, &w2),
        3
    );
    for msg in [
        json!({"type":"channel_message_dispatched","requestId":"r-1","messageId":"a:1","channelId":"ch-1","recipients":[]}),
        json!({"type":"error","requestId":"r-2","message":"no","failure":{"code":"runtime.authority_rejected","diagnosticId":"d","retryable":false,"stage":"authority.request"}}),
        json!({"type":"error","requestId":"r-3","message":"no","failure":{"code":"runtime.authority_rejected","diagnosticId":"d","retryable":true,"stage":"authority.request"}}),
    ] {
        settle_unanswered_report(&client.io.unanswered_reports, &from_json(msg));
    }
    let (w3, mut rx3) = mpsc::channel(8);
    assert_eq!(
        replay_unanswered_reports(&client.io.unanswered_reports, &w3),
        1
    );
    assert_eq!(next_json(&mut rx3)["requestId"], "r-3");
}

#[tokio::test]
async fn deduper_and_real_ws_in_place_edits_and_reconnect_dedup() {
    let mut deduper = ChannelDeliveryDeduper::default();
    let mut msg = channel_msg("m-1", Some(7), "user", Some("user:1"), "do");
    assert!(deduper.accept(&received_msg(msg.clone(), None)));
    assert!(!deduper.accept(&replay_msg(msg.clone(), None)));
    msg.entity_version = Some(2);
    msg.edited_at = Some("2026-08-04T00:05:00Z".into());
    assert!(deduper.accept(&received_msg(msg.clone(), None)));
    assert!(!deduper.accept(&replay_msg(msg, None)));

    let connected = json!({"type":"agent_instance_connected","agent":test_agent("i:1"),"peers":[]});
    let pr_id = "app:github:pr:lambdalabshq/xmatrix#7:ch-1";
    let make_block = |ver: u64, at: Option<&str>, body: &str| {
        let mut m = channel_msg_at(
            pr_id,
            Some(12),
            "app",
            Some("github"),
            body,
            "2026-12-02T08:00:00Z",
        );
        m.entity_version = Some(ver);
        m.edited_at = at.map(str::to_string);
        m
    };
    let conn1 = connected.clone();
    let (addr, hub) = spawn_ws(move |listener| async move {
        let mut ws = agent_socket_fixture::registered_agent_socket(&listener, &conn1).await;
        ws.send(ws_frame(&received_msg(
            make_block(1, None, "PR #7 · CI 跑着"),
            Some("context"),
        )))
        .await
        .unwrap();
        for (ver, at, body) in [
            (2, "2026-12-02T08:05:00Z", "PR #7 · CI 红"),
            (3, "2026-12-02T08:10:00Z", "PR #7 · CI 绿待评审"),
        ] {
            let b = make_block(ver, Some(at), body);
            ws.send(ws_frame(&Srv::ChannelMessageUpdated {
                channel_id: "ch-1".into(),
                message: b.clone(),
            }))
            .await
            .unwrap();
            ws.send(ws_frame(&received_msg(b, None))).await.unwrap();
        }
        ws
    })
    .await;
    let mut client = registered_client(addr).await;
    let mut events = client.event_rx.take().unwrap();
    let mut got = Vec::new();
    while got.len() < 2 {
        if let AgentInstanceConnectionEvent::Server(Srv::ChannelMessageReceived {
            message, ..
        }) = tokio::time::timeout(Duration::from_secs(5), events.recv())
            .await
            .unwrap()
            .unwrap()
        {
            got.push((message.message_id, message.entity_version, message.body));
        }
    }
    assert_eq!(
        got,
        vec![
            (pr_id.into(), Some(2), "PR #7 · CI 红".into()),
            (pr_id.into(), Some(3), "PR #7 · CI 绿待评审".into())
        ]
    );
    let ws = hub.await.unwrap();
    client.disconnect();
    drop(ws);

    let (addr, hub) = spawn_ws(move |listener| async move {
        let mut s1 = agent_socket_fixture::registered_agent_socket(&listener, &connected).await;
        s1.send(ws_frame(&received_msg(
            channel_msg("m-1", Some(7), "user", Some("user:1"), "do"),
            None,
        )))
        .await
        .unwrap();
        drop(s1);
        let mut s2 = agent_socket_fixture::registered_agent_socket(&listener, &connected).await;
        for (id, seq) in [("m-1", 7), ("m-2", 8)] {
            s2.send(ws_frame(&replay_msg(
                channel_msg(id, Some(seq), "user", Some("user:1"), "do"),
                None,
            )))
            .await
            .unwrap();
        }
        s2
    })
    .await;
    let mut client = registered_client(addr).await;
    let mut events = client.event_rx.take().unwrap();
    let mut handed = Vec::new();
    loop {
        let quiet = if handed.iter().any(|id| id == "m-2") {
            300
        } else {
            10_000
        };
        let Ok(Some(ev)) = tokio::time::timeout(Duration::from_millis(quiet), events.recv()).await
        else {
            break;
        };
        if let AgentInstanceConnectionEvent::Server(
            Srv::ChannelMessageReceived { message, .. } | Srv::ChannelHistoryReplay { message, .. },
        ) = ev
        {
            handed.push(message.message_id);
        }
    }
    assert_eq!(handed, ["m-1", "m-2"]);
    let s2 = hub.await.unwrap();
    client.disconnect();
    drop(s2);
}

#[tokio::test]
async fn reconnect_edit_cursors_and_continuation_on_full_writer() {
    let plain = to_val(&reconnect_channel_catchup_message(
        "ch-1".into(),
        Some(41),
        AgentInstanceJoinEditWatermark::default(),
    ));
    assert_json_subset(
        &plain,
        &json!({"type":"join_channel","channelId":"ch-1","historyLimit":0,"afterSequence":41}),
    );
    assert!(plain.get("editedAfter").is_none());
    let wm = AgentInstanceJoinEditWatermark {
        edited_after: Some("2026-12-14T15:00:35.000Z".into()),
        ..Default::default()
    };
    assert_eq!(
        to_val(&reconnect_channel_catchup_message(
            "ch-1".into(),
            Some(41),
            wm
        ))["editedAfter"],
        "2026-12-14T15:00:35.000Z"
    );

    let joined = |rid: &str,
                  ts: Option<&str>,
                  pending: Option<usize>,
                  cur: Option<EditCatchupCursor>| Srv::ChannelJoined {
        request_id: Some(rid.into()),
        channel_id: "ch-1".into(),
        agent: test_agent("inst-1"),
        server_time: ts.map(str::to_string),
        pending_edit_catchup_count: pending,
        edit_catchup_cursor: cur,
    };
    let updated = |m: &ChannelMessage| Srv::ChannelMessageUpdated {
        channel_id: "ch-1".into(),
        message: m.clone(),
    };
    let conf = |c: &Arc<Mutex<HashMap<String, ChannelEditCursorState>>>| {
        c.lock()
            .unwrap()
            .get("ch-1")
            .and_then(|s| s.confirmed.as_ref())
            .map(|(_, t)| t.clone())
    };
    let rec = remember_channel_edit_cursor;

    let cursors = Arc::new(Mutex::new(HashMap::new()));
    rec(
        &cursors,
        &joined("r0", Some("2020-01-01T00:00:20Z"), Some(2), None),
    );
    assert_eq!(conf(&cursors), None);
    clear_pending_join_edit_cursors(&cursors);
    assert_eq!(conf(&cursors), None);

    rec(
        &cursors,
        &joined("r1", Some("2020-01-01T00:00:20Z"), Some(2), None),
    );
    let mut edited = channel_msg_at(
        "m-1",
        Some(1),
        "user",
        Some("u1"),
        "updated",
        "2020-01-01T00:00:01Z",
    );
    edited.entity_version = Some(2);
    edited.edited_at = Some("2020-01-01T00:00:05Z".into());
    rec(&cursors, &updated(&edited));
    assert_eq!(conf(&cursors), None);
    rec(&cursors, &received_msg(edited.clone(), None));
    assert_eq!(conf(&cursors).as_deref(), Some("2020-01-01T00:00:20Z"));
    edited.edited_at = Some("2020-01-01T00:00:02Z".into());
    rec(&cursors, &updated(&edited));
    assert_eq!(conf(&cursors).as_deref(), Some("2020-01-01T00:00:20Z"));
    edited.edited_at = Some("2020-01-01T00:00:25Z".into());
    rec(&cursors, &updated(&edited));
    assert_eq!(conf(&cursors).as_deref(), Some("2020-01-01T00:00:25Z"));

    let pre = Arc::new(Mutex::new(HashMap::new()));
    let mut other = edited.clone();
    other.message_id = "other".into();
    other.edited_at = Some("2020-01-01T00:00:18Z".into());
    rec(&pre, &updated(&other));
    rec(
        &pre,
        &joined("join", Some("2020-01-01T00:00:20Z"), Some(3), None),
    );
    clear_pending_join_edit_cursors(&pre);
    assert_eq!(conf(&pre), None);
    let cur = EditCatchupCursor {
        edited_at: "2020-01-01T00:00:10Z".into(),
        sequence: 500,
    };
    rec(&pre, &joined("trunc", None, Some(500), Some(cur)));
    rec(&pre, &updated(&edited));
    assert_eq!(conf(&pre), None);

    let (tx, mut rx) = mpsc::channel(WRITE_CHANNEL_CAPACITY);
    for _ in 0..WRITE_CHANNEL_CAPACITY {
        tx.try_send("busy".into()).unwrap();
    }
    let cursors = Arc::new(Mutex::new(HashMap::new()));
    let waterlines = Arc::new(Mutex::new(HashMap::from([("ch-1".into(), 501_u64)])));
    let cur = EditCatchupCursor {
        edited_at: "2026-12-14T15:00:38.000Z".into(),
        sequence: 500,
    };
    let (id, cursor) = rec(&cursors, &joined("first", None, Some(0), Some(cur))).unwrap();
    send_edit_catchup_continuation(&tx, &waterlines, &cursors, id, cursor);
    for _ in 0..WRITE_CHANNEL_CAPACITY {
        assert_eq!(rx.recv().await.unwrap(), "busy");
    }
    let raw = tokio::time::timeout(Duration::from_secs(1), rx.recv())
        .await
        .unwrap()
        .unwrap();
    let f: Value = serde_json::from_str(&raw).unwrap();
    assert_json_subset(
        &f,
        &json!({"type":"join_channel","editCatchupCursor":{"sequence":500}}),
    );
}

#[test]
fn quota_and_presence_snapshot_merging_across_reconnects() {
    let quota_usage = |obs: Option<&str>, pct: f64| LlmUsage {
        total_tokens: Some(200),
        quota_source: Some("provider_api".into()),
        quota_observed_at: obs.map(str::to_string),
        quota_usages: Some(vec![LlmQuotaUsage {
            percent: Some(pct),
            ..Default::default()
        }]),
        ..Default::default()
    };

    let mut cur = Some(quota_usage(Some("2026-09-21T18:30:00Z"), 100.0));
    merge_usage(&mut cur, &quota_usage(Some("2026-09-21T18:00:00Z"), 20.0));
    let cur = cur.unwrap();
    assert_eq!(
        (cur.total_tokens, cur.quota_usages.unwrap()[0].percent),
        (Some(200), Some(100.0))
    );
    assert_eq!(
        cur.quota_observed_at.as_deref(),
        Some("2026-09-21T18:30:00Z")
    );

    let client = test_client();
    let qmsg = |obs: Option<&str>, pct: f64| {
        AgentPresenceSnapshot {
            usage: Some(quota_usage(obs, pct)),
            ..Default::default()
        }
        .message()
    };
    let mut fresh = qmsg(Some("2026-09-21T18:30:00Z"), 100.0);
    client.prepare_outbound_message(&mut fresh);
    for obs in [Some("2026-09-21T18:00:00Z"), None, Some("invalid")] {
        let mut stale = qmsg(obs, 20.0);
        client.prepare_outbound_message(&mut stale);
        let Cli::PresenceUpdate { usage: Some(u), .. } = stale else {
            panic!()
        };
        assert!(
            u.quota_usages.is_none()
                && u.quota_observed_at.is_none()
                && u.total_tokens == Some(200)
        );
    }
    let mut recovered = qmsg(Some("2026-09-22T02:31:00+08:00"), 10.0);
    client.prepare_outbound_message(&mut recovered);
    let latest_v = to_val(
        &client
            .io
            .latest_presence
            .lock()
            .unwrap()
            .as_ref()
            .unwrap()
            .message(),
    );
    assert_eq!(latest_v["usage"]["quotaUsages"][0]["percent"], 10.0);

    let client = test_client();
    let full: Cli = from_json(json!({
        "type":"presence_update","status":"busy","activity":"working","files":["src/main.rs"],
        "intent":"verify","gitBranch":"fix/reconnect","capabilities":["chat","tools"],
        "runtimeState":{"status":"running","source":"codex","activeChannelId":"ch-1","startedAtMillis":1,"updatedAtMillis":2},
        "goal":{"active":true,"objective":"restore presentation"},
        "model":"gpt-5.6-sol","effort":"xhigh",
        "usage":{"inputTokens":100,"outputTokens":23,"totalTokens":123,"contextUsedTokens":123,"contextWindowTokens":1000,"contextUsagePercent":12.3,"quotaUsages":[{"label":"5h","window":"5h","used":30.0,"limit":100.0,"remaining":70.0,"percent":30.0}]}
    }));
    assert!(client.send_message(full).is_err());
    assert!(client.send_message(from_json(json!({"type":"presence_update","usage":{"inputTokens":150,"outputTokens":30,"totalTokens":180}}))).is_err());
    let (writer, mut rx) = mpsc::channel(2);
    install_connected_writer(&client.io.write_tx, &client.io.latest_presence, writer).unwrap();
    assert_json_subset(
        &next_json(&mut rx),
        &json!({
            "type":"presence_update","model":"gpt-5.6-sol","effort":"xhigh","gitBranch":"fix/reconnect",
            "goal":{"objective":"restore presentation"},"runtimeState":{"status":"running"},
            "usage":{"totalTokens":180,"contextWindowTokens":1000,"quotaUsages":[{"remaining":70.0}]},
            "statusChips":[{"id":"model","value":"gpt-5.6-sol"},{"id":"effort","value":"xhigh"}]
        }),
    );
    assert!(client.write_tx_clone().is_some());

    let mut snap = AgentPresenceSnapshot::default();
    snap.merge(&from_json(json!({"type":"presence_update","status":"busy","model":"claude-fable-5-2","models":[{"id":"claude-fable-5-2","model":"claude-fable-5-2","displayName":"Fable 5.2","isDefault":true}]})));
    snap.merge(&from_json(json!({"type":"presence_update","status":"busy","model":"claude-fable-5-2","statusChips":[{"id":"model","label":"Model","value":"claude-fable-5-2"}]})));
    assert_json_subset(
        &to_val(&snap.message()),
        &json!({"model":"claude-fable-5-2","statusChips":[{"id":"model","value":"Fable 5.2"}]}),
    );

    let client = test_client();
    assert!(client.send_message(from_json(json!({"type":"presence_update","status":"busy","runtimeState":{"status":"running"},"goal":{"objective":"old"}}))).is_err());
    let mut clear_msg: Cli = from_json(json!({"type":"presence_update","status":"idle"}));
    if let Cli::PresenceUpdate { goal, .. } = &mut clear_msg {
        *goal = Some(None);
    }
    assert!(client.send_message(clear_msg).is_err());
    let cleared = to_val(
        &client
            .io
            .latest_presence
            .lock()
            .unwrap()
            .as_ref()
            .unwrap()
            .message(),
    );
    assert_eq!(cleared["status"], "idle");
    assert!(
        cleared.get("runtimeState").is_none() && cleared.get("goal").is_some_and(Value::is_null)
    );
}

#[test]
fn live_output_watch_headroom_and_session_reset_contracts() {
    let lf = |ch: &str| -> LiveOutputFrame {
        from_json(
            json!({"channelId":ch,"segmentId":"segment-1","state":"writing","append":"words"}),
        )
    };
    let next_seq = |rx: &mut mpsc::Receiver<String>| -> Option<u64> {
        let f: Value = serde_json::from_str(&rx.try_recv().ok()?).unwrap();
        assert_eq!(f["type"], "live_output");
        f["seq"].as_u64()
    };

    let (client, mut frames) = connected_client(WRITE_CHANNEL_CAPACITY);
    assert!(!client.live_output_wanted("ch:1") && !client.send_live_output(lf("ch:1")));
    note_live_output_wanted(&client.io.live_output, 0, "ch:1".into(), 60_000);
    assert!(client.live_output_wanted("ch:1") && !client.send_live_output(lf("ch:2")));
    assert!(client.send_live_output(lf("ch:1")) && client.send_live_output(lf("ch:1")));
    assert_eq!(
        (next_seq(&mut frames), next_seq(&mut frames)),
        (Some(1), Some(2))
    );
    note_live_output_wanted(&client.io.live_output, 0, "ch:1".into(), 0);
    assert!(!client.live_output_wanted("ch:1") && !client.send_live_output(lf("ch:1")));
    assert!(frames.try_recv().is_err());

    let (client, mut frames) = connected_client(WRITE_CHANNEL_CAPACITY);
    let writer = client.io.write_tx.lock().unwrap().clone().unwrap();
    note_live_output_wanted(&client.io.live_output, 0, "ch:1".into(), 60_000);
    assert!(client.send_live_output(lf("ch:1")));
    assert_eq!(next_seq(&mut frames), Some(1));
    for _ in 0..=WRITE_CHANNEL_CAPACITY - LIVE_OUTPUT_WRITER_HEADROOM {
        writer.try_send("queued".into()).unwrap();
    }
    assert!(!client.send_live_output(lf("ch:1")));
    client.send(Cli::Ping { request_id: None }).unwrap();
    while frames.try_recv().is_ok() {}
    assert!(client.send_live_output(lf("ch:1")));
    assert_eq!(next_seq(&mut frames), Some(2));

    let (client, mut frames) = connected_client(WRITE_CHANNEL_CAPACITY);
    note_live_output_wanted(&client.io.live_output, 0, "ch:1".into(), 60_000);
    assert!(client.send_live_output(lf("ch:1")));
    assert_eq!(next_seq(&mut frames), Some(1));
    client.io.generation.store(1, Ordering::Release);
    assert!(!client.send_live_output(lf("ch:1")));
    note_live_output_wanted(&client.io.live_output, 0, "ch:1".into(), 60_000);
    assert!(!client.live_output_wanted("ch:1"));
    note_live_output_wanted(&client.io.live_output, 1, "ch:1".into(), 60_000);
    assert!(client.send_live_output(lf("ch:1")));
    assert_eq!(next_seq(&mut frames), Some(1));
}

#[tokio::test]
async fn handshake_failures_inline_join_edit_pagination_prebind_and_block_stream() {
    let failure = AgentOperationFailure {
        code: "postgres_runtime_unavailable".into(),
        diagnostic_id: "diag_11111111-1111-4111-8111-111111111111".into(),
        stage: "relay.authenticate".into(),
        origin_stage: Some("authority.request".into()),
        retryable: true,
    };
    let err = agent_operation_error("Registration failed".into(), Some(failure));
    let text = err.to_string();
    assert!(err.is_relay_transient());
    for needle in [
        "postgres_runtime_unavailable",
        "stage=relay.authenticate",
        "origin=authority.request",
        "diag_11111111-1111-4111-8111-111111111111",
    ] {
        assert!(text.contains(needle), "{text}");
    }
    assert!(matches!(
        agent_operation_error("Denied".into(), None),
        CliError::Relay(_)
    ));

    let (stop, stopped) = tokio::sync::oneshot::channel::<()>();
    let (addr, server) = spawn_ws(move |l| async move {
        let (_ws, _body) = accept_connect(&l).await;
        let _ = stopped.await;
    })
    .await;
    let err = client_at(format!("ws://{addr}/ws/agent-instances"), "fixture-token")
        .register()
        .await
        .unwrap_err();
    let f = err.operation_failure().unwrap();
    assert_eq!(
        (f.code.as_str(), f.stage.as_str()),
        ("relay.registration_timeout", "relay.await_confirmation")
    );
    assert!(
        f.is_valid_observation()
            && err.is_relay_transient()
            && !err.to_string().contains("fixture-token")
    );
    let _ = stop.send(());
    server.await.unwrap();

    for inline_cap in [true, false] {
        let ch = if inline_cap {
            "channel-inline-1"
        } else {
            "channel-legacy-1"
        };
        let (done_tx, done_rx) = tokio::sync::oneshot::channel::<()>();
        let (addr, server) = spawn_ws(move |l| async move {
            let (mut ws, body) = accept_connect(&l).await;
            let caps: &[&str] = if inline_cap { &[AGENT_CONNECT_JOIN_CHANNEL_CAPABILITY] } else { &[] };
            let agent = send_connected(&mut ws, caps).await;
            let rid = if inline_cap {
                assert_json_subset(&body["joinChannel"], &json!({"channelId":ch,"historyLimit":0}));
                body["joinChannel"]["requestId"].as_str().unwrap().to_string()
            } else {
                let join = ws_next_json(&mut ws).await;
                assert_json_subset(&join, &json!({"type":"join_channel","channelId":ch}));
                join["requestId"].as_str().unwrap().to_string()
            };
            send_json(&mut ws, json!({"type":"channel_joined","requestId":rid,"channelId":ch,"agent":agent})).await;
            if inline_cap {
                tokio::select! {
                    _ = done_rx => {}
                    next = ws.next() => {
                        if let Some(Ok(Message::Text(t))) = next {
                            assert_ne!(serde_json::from_str::<Value>(&t).unwrap()["type"], "join_channel");
                        }
                    }
                }
            }
        })
        .await;
        let mut client = client_at(format!("ws://{addr}/ws/agent-instances"), "fixture-token");
        client.set_initial_join_channel(ch.into(), 0);
        client.register().await.unwrap();
        client.join_channel(ch.into(), 0).await.unwrap();
        let _ = done_tx.send(());
        client.disconnect();
        server.await.unwrap();
    }

    let (addr, server) = spawn_ws(|l| async move {
        let (mut ws, body) = accept_connect(&l).await;
        let caps = &[AGENT_CONNECT_JOIN_CHANNEL_CAPABILITY, crate::protocol::AGENT_JOIN_EDIT_CATCHUP_CAPABILITY];
        let agent = send_connected(&mut ws, caps).await;
        let cursor = json!({"editedAt":"2026-12-14T15:00:36.000Z","sequence":500});
        send_json(&mut ws, json!({"type":"channel_joined","requestId":body["joinChannel"]["requestId"],"channelId":"ch-review","agent":agent,"pendingEditCatchupCount":1,"editCatchupCursor":cursor})).await;
        send_json(&mut ws, json!({"type":"channel_message_updated","channelId":"ch-review","message":{"messageId":"silent","channelId":"ch-review","sequence":500,"entityVersion":2,"body":"draft","from":{"kind":"user","label":"T","userId":"u1"},"sentAt":"2026-12-14T15:00:30Z","editedAt":cursor["editedAt"]}})).await;
        let cont = tokio::time::timeout(Duration::from_secs(2), async {
            while let Some(Ok(Message::Text(t))) = ws.next().await {
                let v: Value = serde_json::from_str(&t).unwrap();
                if v["editCatchupCursor"] == cursor { return Some(v); }
            }
            None
        })
        .await
        .ok()
        .flatten();
        if let Some(req) = &cont {
            send_json(&mut ws, json!({"type":"channel_joined","requestId":req["requestId"],"channelId":"ch-review","agent":agent,"serverTime":"2026-12-14T15:00:37.000Z","pendingEditCatchupCount":1})).await;
            send_json(&mut ws, json!({"type":"channel_message_received","message":{"messageId":"block-501","channelId":"ch-review","sequence":501,"entityVersion":2,"body":"Q?","from":{"kind":"user","label":"T","userId":"u1"},"sentAt":"2026-12-14T15:00:30Z","editedAt":"2026-12-14T15:00:36.500Z"},"prompt":"Q?","ackRequired":true,"interruptRequested":true})).await;
        }
        cont.is_some()
    })
    .await;
    let mut client = client_at(format!("ws://{addr}/ws/agent-instances"), "fixture-token");
    let mut events = client.event_rx.take().unwrap();
    client.set_initial_join_channel("ch-review".into(), 0);
    client.register().await.unwrap();
    client.join_channel("ch-review".into(), 0).await.unwrap();
    assert!(server.await.unwrap());
    let received = tokio::time::timeout(Duration::from_secs(2), async {
        while let Some(ev) = events.recv().await {
            if let AgentInstanceConnectionEvent::Server(Srv::ChannelMessageReceived {
                message, ..
            }) = ev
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
    assert!(received);

    let (seen_tx, seen_rx) = tokio::sync::oneshot::channel();
    let (addr, server) = spawn_ws(move |l| async move {
        let (mut ws, _) = accept_connect(&l).await;
        send_connected(&mut ws, &[]).await;
        assert_json_subset(
            &ws_next_json(&mut ws).await,
            &json!({"type":"presence_update","status":"busy"}),
        );
        let _ = seen_tx.send(());
    })
    .await;
    let client = Arc::new(client_at(
        format!("ws://{addr}/ws/agent-instances"),
        "fixture-token",
    ));
    let provisional = test_agent("instance-1");
    client.prebind_trace_session(&provisional);
    let _ = client.send_message(from_json(json!({"type":"event_publish","channelId":"ch-1","eventType":"llm_trace","payload":{"type":"turn_started"},"eventId":"e1","timestamp":"2026-11-30T00:00:00Z"})));
    let _ = client.send_message(from_json(
        json!({"type":"presence_update","status":"busy","activity":"thinking"}),
    ));
    let (registered, _) = client.register().await.unwrap();
    assert_eq!(registered.instance_id, provisional.instance_id);
    assert_eq!(
        client.io.trace_store.lock().unwrap().retained_event_count(),
        1
    );
    tokio::time::timeout(Duration::from_secs(5), seen_rx)
        .await
        .unwrap()
        .unwrap();
    client.disconnect();
    server.await.unwrap();

    // block_stream_v1 capability gate & correlated close result.
    let (client, mut frames) = connected_client(WRITE_CHANNEL_CAPACITY);
    let open: Cli = from_json(
        json!({"type":"block_stream_open","channelId":"ch-1","blockId":"b-1","mode":"create","initialText":"Hi"}),
    );
    assert!(!client.send_block_stream_frame(open.clone()) && frames.try_recv().is_err());
    *client.hub_capabilities.write().unwrap() =
        vec![crate::protocol::BLOCK_STREAM_V1_CAPABILITY.into()];
    assert!(client.send_block_stream_frame(open));
    assert!(client.send_block_stream_frame(from_json(json!({"type":"block_stream_delta","channelId":"ch-1","blockId":"b-1","seq":1,"append":" there"}))));
    let c = client.clone();
    let close = tokio::spawn(async move {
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
    });
    let (f1, f2, f3) = (
        recv_json(&mut frames).await,
        recv_json(&mut frames).await,
        recv_json(&mut frames).await,
    );
    assert_eq!(
        (&f1["type"], &f2["type"], &f3["type"]),
        (
            &json!("block_stream_open"),
            &json!("block_stream_delta"),
            &json!("block_stream_close")
        )
    );
    let rid = f3["requestId"].as_str().unwrap().to_string();
    let tx = client.io.pending.lock().await.remove(&rid).unwrap();
    let _ = tx.send(from_json(json!({"type":"block_stream_result","requestId":rid,"channelId":"ch-1","blockId":"b-1","action":"close","ok":true,"entityVersion":1,"sequence":9,"body":"Hi there"})));
    let out = close.await.unwrap().unwrap();
    assert_eq!(
        (out.entity_version, out.sequence, out.body.as_deref()),
        (Some(1), Some(9), Some("Hi there"))
    );
}

#[tokio::test]
async fn reconnect_pauses_on_invalid_run_credential_until_token_changes() {
    let (reconnected_tx, reconnected_rx) = oneshot::channel();
    let (first_refusal_tx, first_refusal_rx) = oneshot::channel();
    let (second_dial_tx, second_dial_rx) = oneshot::channel();
    let (addr, server) = spawn_ws(move |listener| async move {
        // Initial connection succeeds and then drops abruptly to trigger reconnect.
        let (mut ws1, body1) = accept_connect(&listener).await;
        assert_eq!(body1["token"], "expired-token");
        send_connected(&mut ws1, &[]).await;
        drop(ws1);

        // First reconnect sends the expired token and is refused with agent_run_credential_invalid.
        let (mut ws2, body2) = accept_connect(&listener).await;
        assert_eq!(body2["token"], "expired-token");
        send_json(
            &mut ws2,
            json!({
                "type": "error",
                "message": "The Agent run credential is invalid or expired. Reconnect with a fresh credential.",
                "failure": {
                    "code": "agent_run_credential_invalid",
                    "diagnosticId": "diag-expired",
                    "retryable": false,
                    "stage": "relay.authenticate"
                }
            }),
        )
        .await;
        drop(ws2);
        let _ = first_refusal_tx.send(());

        // While the token has not changed, the client must not redial with the same refused token.
        let unexpected_redial =
            tokio::time::timeout(Duration::from_millis(2_400), listener.accept()).await;
        let _ = second_dial_tx.send(unexpected_redial.is_err());

        // Once a fresh token is installed, reconnect resumes immediately and succeeds.
        let (mut ws3, body3) = tokio::time::timeout(Duration::from_secs(3), accept_connect(&listener))
            .await
            .expect("client should reconnect immediately after token update");
        assert_eq!(body3["token"], "fresh-token");
        send_connected(&mut ws3, &[]).await;
        let _ = reconnected_tx.send(());
        // Keep socket open briefly so client observes Reconnected before disconnect.
        tokio::time::sleep(Duration::from_millis(200)).await;
    })
    .await;

    let mut client = client_at(format!("ws://{addr}/ws/agent-instances"), "expired-token");
    let mut events = client.event_rx.take().unwrap();
    let refresh_handle = client.auth_refresh_handle();
    client.register().await.unwrap();

    tokio::time::timeout(Duration::from_secs(4), first_refusal_rx)
        .await
        .unwrap()
        .unwrap();
    tokio::time::timeout(Duration::from_secs(1), refresh_handle.notified())
        .await
        .expect("credential refusal should request an auth refresh");

    // Re-writing the exact same refused token must still keep reconnect paused.
    client.update_auth_token("expired-token".into()).unwrap();

    let stayed_paused = tokio::time::timeout(Duration::from_secs(4), second_dial_rx)
        .await
        .unwrap()
        .unwrap();
    assert!(
        stayed_paused,
        "reconnect loop must not redial with the same refused token before a new token arrives"
    );

    // Installing a distinct fresh token wakes reconnect immediately.
    let updated_at = std::time::Instant::now();
    client.update_auth_token("fresh-token".into()).unwrap();
    tokio::time::timeout(Duration::from_secs(2), reconnected_rx)
        .await
        .unwrap()
        .unwrap();
    assert!(
        updated_at.elapsed() < Duration::from_millis(900),
        "fresh token should reconnect immediately without waiting for reconnect backoff (took {:?})",
        updated_at.elapsed()
    );

    let saw_reconnected = tokio::time::timeout(Duration::from_secs(2), async {
        while let Some(ev) = events.recv().await {
            if matches!(ev, AgentInstanceConnectionEvent::Reconnected { .. }) {
                return true;
            }
        }
        false
    })
    .await
    .unwrap_or(false);
    assert!(saw_reconnected, "client should emit Reconnected event");

    client.disconnect();
    server.await.unwrap();
}
