use serde_json::{Value, json};

use super::*;

fn client(kind: &str) -> (AgentInstanceConnectionClient, mpsc::Receiver<String>) {
    let c = AgentInstanceConnectionClient::new(
        "ws://localhost/ws/agent-instances".into(),
        "token".into(),
        "builder".into(),
        kind.into(),
        None,
    );
    let (writer, rx) = mpsc::channel(64);
    *c.io.write_tx.lock().unwrap() = Some(writer);
    (c, rx)
}

fn send_presence(c: &AgentInstanceConnectionClient, status: &str) {
    let rt = if status == "busy" { "running" } else { "idle" };
    let msg = serde_json::from_value(json!({
        "type": "presence_update", "status": status, "intent": "retain this task",
        "runtimeState": {"status": rt, "activeChannelId": "ch1"}
    }))
    .unwrap();
    c.send_message(msg).unwrap();
}

fn send_trace(c: &AgentInstanceConnectionClient, phase: &str, payload: Value) {
    c.send_message(AgentInstanceClientMessage::EventPublish {
        request_id: None,
        channel_id: "ch1".into(),
        event_type: "llm_trace".into(),
        payload: json!({"schemaVersion": 1, "source": "arbitrary-provider", "phase": phase, "payload": payload}),
        event_id: None,
        timestamp: None,
    })
    .unwrap();
}

fn frame(rx: &mut mpsc::Receiver<String>) -> Value {
    serde_json::from_str(&rx.try_recv().unwrap()).unwrap()
}

#[test]
fn harnesses_publish_safe_retries_notices_lifecycle_failures_and_reconnect_replay() {
    let retry_ev = json!({"category":"connection","status":"retrying"});
    for kind in ["codex", "claude_code", "gemini", "copilot", "opencode"] {
        let (c, mut rx) = client(kind);
        send_presence(&c, "busy");
        frame(&mut rx);
        send_trace(
            &c,
            "runtime_event",
            json!({"category":"connection","status":"retrying","message":"PRIVATE_ERROR","rawPreview":"PRIVATE_TRACE"}),
        );
        let retry = frame(&mut rx);
        assert_eq!(retry["type"], "presence_update");
        assert_eq!(retry["runtimeState"]["issue"]["kind"], "retrying");
        assert!(!retry.to_string().contains("PRIVATE") && retry.get("intent").is_none());
        send_trace(&c, "runtime_event", retry_ev.clone());
        assert!(rx.try_recv().is_err());
        send_presence(&c, "busy");
        assert_eq!(
            frame(&mut rx)["runtimeState"]["issue"],
            retry["runtimeState"]["issue"]
        );
        send_trace(&c, "assistant_delta", json!({"delta":"PRIVATE_RESPONSE"}));
        let recovered = frame(&mut rx);
        assert!(
            recovered["runtimeState"].get("issue").is_none()
                && !recovered.to_string().contains("PRIVATE")
        );
        assert!(rx.try_recv().is_err());
    }

    // Error advisory stays visible without becoming a task failure or leaking private text.
    let (c, mut rx) = client("gemini");
    send_presence(&c, "busy");
    frame(&mut rx);
    send_trace(
        &c,
        "runtime_event",
        json!({"category":"notice","status":"error","summary":"PRIVATE_WARNING"}),
    );
    let notice = frame(&mut rx);
    assert_eq!(notice["runtimeState"]["notice"]["severity"], "error");
    assert!(
        notice["runtimeState"].get("issue").is_none() && !notice.to_string().contains("PRIVATE")
    );

    // Legacy lifecycle failure persists through idle until new work.
    let (c, mut rx) = client("external-cli");
    send_presence(&c, "busy");
    frame(&mut rx);
    c.send_message(serde_json::from_value(json!({"type":"agent_lifecycle","channelId":"ch1","layer":"application","status":"failed","reason":"turn_failed","detail":"PRIVATE_DIAGNOSTIC"})).unwrap()).unwrap();
    assert_eq!(frame(&mut rx)["runtimeState"]["issue"]["kind"], "failed");
    assert_eq!(frame(&mut rx)["type"], "agent_lifecycle");
    send_presence(&c, "idle");
    assert_eq!(frame(&mut rx)["runtimeState"]["issue"]["kind"], "failed");
    send_presence(&c, "busy");
    assert!(frame(&mut rx)["runtimeState"].get("issue").is_none());

    // Reconnect replays current symptoms and does not leak across instances.
    let (c, mut rx) = client("codex");
    send_presence(&c, "busy");
    frame(&mut rx);
    *c.io.write_tx.lock().unwrap() = None;
    send_trace(&c, "runtime_event", retry_ev);
    let (writer, mut replay) = mpsc::channel(4);
    install_connected_writer(&c.io.write_tx, &c.io.latest_presence, writer).unwrap();
    let restored = frame(&mut replay);
    assert_eq!(restored["runtimeState"]["issue"]["kind"], "retrying");
    assert_eq!(restored["intent"], "retain this task");

    let (other, mut other_rx) = client("codex");
    send_presence(&other, "busy");
    assert!(frame(&mut other_rx)["runtimeState"].get("issue").is_none());
}

#[tokio::test(start_paused = true)]
async fn maintenance_timer_reports_silence_once_and_retries_full_queue() {
    let (c, mut rx) = client("gemini");
    send_presence(&c, "busy");
    frame(&mut rx);
    let clock = Arc::new(AtomicU64::new(now_ms()));
    let task_clock = clock.clone();
    let handle = spawn_trace_reaper(c.io.clone(), move || task_clock.load(Ordering::Acquire));
    tokio::task::yield_now().await;
    clock.fetch_add(
        crate::agent_runtime_issue::NO_PROGRESS_MS,
        Ordering::Release,
    );
    tokio::time::advance(std::time::Duration::from_millis(TRACE_REAP_INTERVAL_MS)).await;
    tokio::task::yield_now().await;
    assert_eq!(frame(&mut rx)["runtimeState"]["issue"]["kind"], "stalled");
    tokio::time::advance(std::time::Duration::from_millis(TRACE_REAP_INTERVAL_MS)).await;
    tokio::task::yield_now().await;
    assert!(rx.try_recv().is_err());
    handle.abort();

    let (writer, mut full_queue) = mpsc::channel(1);
    writer.try_send("already queued".into()).unwrap();
    *c.io.write_tx.lock().unwrap() = Some(writer);
    send_trace(
        &c,
        "runtime_event",
        json!({"category":"connection","status":"retrying"}),
    );
    assert!(
        c.io.latest_presence
            .lock()
            .unwrap()
            .as_ref()
            .unwrap()
            .issue_dirty
    );
    full_queue.try_recv().unwrap();
    c.io.latest_presence
        .lock()
        .unwrap()
        .as_mut()
        .unwrap()
        .publish_issue(&c.io.write_tx);
    assert_eq!(
        frame(&mut full_queue)["runtimeState"]["issue"]["kind"],
        "retrying"
    );
    assert!(
        !c.io
            .latest_presence
            .lock()
            .unwrap()
            .as_ref()
            .unwrap()
            .issue_dirty
    );
}

#[test]
fn racing_presence_and_retry_cannot_publish_a_final_state_without_the_retry() {
    for _ in 0..16 {
        let (c, mut rx) = client("codex");
        let c = Arc::new(c);
        send_presence(&c, "busy");
        frame(&mut rx);
        let start = Arc::new(std::sync::Barrier::new(3));
        let (c1, s1, c2, s2) = (c.clone(), start.clone(), c.clone(), start.clone());
        let t1 = std::thread::spawn(move || {
            s1.wait();
            send_presence(&c1, "busy");
        });
        let t2 = std::thread::spawn(move || {
            s2.wait();
            send_trace(
                &c2,
                "runtime_event",
                json!({"category":"connection","status":"retrying"}),
            );
        });
        start.wait();
        t1.join().unwrap();
        t2.join().unwrap();
        frame(&mut rx);
        assert_eq!(frame(&mut rx)["runtimeState"]["issue"]["kind"], "retrying");
    }
}

#[test]
fn same_execution_turn_recovery_and_active_turn_switch_clear_failed_badge() {
    let (c, mut rx) = client("antigravity");
    send_presence(&c, "busy");
    frame(&mut rx);
    send_trace(&c, "turn_started", json!({"threadId": "s1", "turnId": "1"}));
    send_trace(&c, "turn_failed", json!({"threadId": "s1", "turnId": "1"}));
    assert_eq!(frame(&mut rx)["runtimeState"]["issue"]["kind"], "failed");

    // Recovery turn starting while still busy clears Failed and publishes cleared presence.
    send_trace(&c, "turn_started", json!({"threadId": "s1", "turnId": "2"}));
    assert!(frame(&mut rx)["runtimeState"].get("issue").is_none());
    send_trace(
        &c,
        "runtime_event",
        json!({"threadId": "s1", "turnId": "2", "category": "connection", "status": "retrying"}),
    );
    assert_eq!(frame(&mut rx)["runtimeState"]["issue"]["kind"], "retrying");
    send_trace(
        &c,
        "assistant_delta",
        json!({"threadId": "s1", "turnId": "2", "delta": "recovered"}),
    );
    assert!(frame(&mut rx)["runtimeState"].get("issue").is_none());

    // Busy presence advancing activeTurnId clears prior turn's Failed badge.
    send_trace(&c, "turn_failed", json!({"threadId": "s1", "turnId": "2"}));
    assert_eq!(frame(&mut rx)["runtimeState"]["issue"]["kind"], "failed");
    let switch_msg = serde_json::from_value(json!({
        "type": "presence_update",
        "status": "busy",
        "runtimeState": {"status": "running", "activeChannelId": "ch1", "activeThreadId": "s1", "activeTurnId": "3"}
    }))
    .unwrap();
    c.send_message(switch_msg).unwrap();
    assert!(frame(&mut rx)["runtimeState"].get("issue").is_none());
}
