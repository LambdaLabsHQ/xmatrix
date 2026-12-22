async fn capacity_fixture_relay(
    mode: &'static str,
    agent: &SerializedAgent,
) -> (Arc<AgentInstanceConnectionClient>, TraceFixtureLog) {
    use futures_util::{SinkExt, StreamExt};
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let frames: TraceFixtureLog = Arc::default();
    let rec = frames.clone();
    let conn_agent = agent.clone();
    tokio::spawn(async move {
        let mut sock = trace_fixture_socket::registered_agent_socket(
            &listener,
            AgentInstanceServerMessage::AgentInstanceConnected {
                agent: conn_agent.clone(),
                peers: vec![],
                hub_version: None,
                hub_release_channel: None,
                hub_capabilities: Some(vec![
                    "agent_turn_retry".into(),
                    "agent_turn_retry_channel_message".into(),
                ]),
            },
        )
        .await;
        let mut failures = 0;
        while let Some(Ok(msg)) = sock.next().await {
            let Ok(text) = msg.into_text() else { continue };
            let v: serde_json::Value = serde_json::from_str(&text).unwrap();
            rec.lock().unwrap().push(v.clone());
            let resp = if v["type"] == "ping" {
                Some(
                    serde_json::json!({"type":"pong","requestId":v["requestId"],"ts":"2026-10-13T10:30:00Z"}),
                )
            } else if v["type"] == "agent_turn_retry" {
                if v["action"] == "failed" {
                    failures += 1;
                    if mode == "hold" {
                        continue;
                    }
                }
                let retry = v["action"] == "failed" && failures == 1 && mode != "stop";
                if retry && mode == "permit" {
                    Some(serde_json::json!({
                        "type":"agent_inbox_wake", "channelId":"channel-1",
                        "inboxId":"instruction:capacity-retry:attempt", "wakeKind":"capacity-retry",
                        "payload": {
                            "body":"Continue the previous request approved by Hub.",
                            "sentAt":"2026-10-14T10:00:00Z",
                            "from":{"identityId":"system:xmatrix","kind":"system","label":"xMatrix","userId":"owner","email":""},
                            "metadata":{"xmatrixProvenance":"system_fact","xmatrixSystemNotice":true,
                                "xmatrixTurnRetry":{"version":1,"state":"issued","requestId":v["requestId"],
                                    "operationId":v["operationId"],"attemptToken":"hub-permit",
                                    "runId":"run-1","ownerUserId":"owner","instanceId":conn_agent.instance_id,
                                    "expiresAt": std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as u64 + 120_000}}
                        }
                    }))
                } else {
                    Some(serde_json::json!({
                        "type":"agent_turn_retry_decision", "requestId":v["requestId"],
                        "operationId": if mode == "wrong_scope" { serde_json::json!("other-operation") } else { v["operationId"].clone() },
                        "threadId":v["threadId"].as_str().unwrap_or("none"), "turnId":v["turnId"].as_str().unwrap_or("none"),
                        "attemptToken":"hub-permit", "action":if retry {"retry"} else {"stop"},
                        "input":if retry {Some("Continue the previous request approved by Hub.")} else {None},
                        "reason":"exhausted",
                    }))
                }
            } else {
                None
            };
            if let Some(r) = resp
                && sock
                    .send(tokio_tungstenite::tungstenite::Message::Text(
                        r.to_string().into(),
                    ))
                    .await
                    .is_err()
            {
                break;
            }
        }
    });
    let mut relay = test_relay_client(format!("ws://{addr}/ws/agent-instances"), "codex", "codex");
    relay.set_runtime_capabilities(vec![
        "agent_turn_retry".into(),
        "agent_turn_retry_channel_message".into(),
    ]);
    relay.register().await.unwrap();
    (Arc::new(relay), frames)
}

#[tokio::test]
async fn codex_capacity_authority_permits_interrupts_and_safety_bounds() {
    // 1. Never retries without Hub authority.
    for mode in ["codex-capacity-recover", "codex-capacity-terminal-only"] {
        let mut codex = initialized_codex_fixture(mode).await;
        let turn = tokio::time::timeout(
            Duration::from_secs(2),
            codex.submit_turn(CodexTurnRequest::new("orig", &test_serialized_agent(mode))),
        )
        .await
        .unwrap()
        .unwrap();
        assert!(
            turn.failed
                && codex
                    .request("thread/goal/get", serde_json::json!({}))
                    .await
                    .unwrap()["capacityStarts"]
                    == 1
        );
        codex.shutdown().await;
    }

    // 2. Executes inbox permit and retains settings.
    let mut agent = test_serialized_agent("capacity");
    agent.instance_id = Some("channel-1:1".into());
    let (relay, frames) = capacity_fixture_relay("permit", &agent).await;
    let mut codex = initialized_codex_fixture("codex-capacity-hub-recover").await;
    let turn = tokio::time::timeout(
        Duration::from_secs(5),
        codex.submit_turn(CodexTurnRequest {
            trace_relay: Some(&relay),
            trace_channel_id: Some("channel-1"),
            model: Some("codex-fixture"),
            effort: Some("high"),
            ..CodexTurnRequest::new("orig", &agent)
        }),
    )
    .await
    .unwrap()
    .unwrap();
    assert!(!turn.failed && turn.local_output == "capacity recovered");
    let reports = frames.lock().unwrap().clone();
    let failed = reports
        .iter()
        .find(|r| r["type"] == "agent_turn_retry" && r["action"] == "failed")
        .unwrap();
    assert!(
        reports.iter().any(|r| r["type"] == "agent_inbox_ack"
            && r["inboxId"] == "instruction:capacity-retry:attempt")
    );
    assert!(
        failed["safeToContinue"] == true
            && failed.get("attempt").is_none()
            && failed.get("delayMs").is_none()
    );
    assert_eq!(
        codex
            .request("thread/goal/get", serde_json::json!({}))
            .await
            .unwrap()["capacityStarts"],
        2
    );
    codex.shutdown().await;
    relay.disconnect();

    // 3. Obeys Hub stop & rejects foreign permits.
    for mode in ["permit", "stop", "wrong_scope", "private_permit"] {
        let agent = test_serialized_agent("capacity");
        let (relay, _) = capacity_fixture_relay(mode, &agent).await;
        let mut codex = initialized_codex_fixture("codex-capacity-exhausted").await;
        let turn = tokio::time::timeout(
            Duration::from_secs(5),
            codex.submit_turn(CodexTurnRequest {
                trace_relay: Some(&relay),
                trace_channel_id: Some("channel-1"),
                ..CodexTurnRequest::new("orig", &agent)
            }),
        )
        .await
        .unwrap()
        .unwrap();
        assert!(turn.failed && turn.failure_reported_by_hub == matches!(mode, "permit" | "stop"));
        assert_eq!(
            codex
                .request("thread/goal/get", serde_json::json!({}))
                .await
                .unwrap()["capacityStarts"],
            if mode == "permit" { 2 } else { 1 }
        );
        codex.shutdown().await;
        relay.disconnect();
    }

    // 4. Hub wait yields to new message and shutdown and reports cancelled.
    for shutdown in [false, true] {
        let agent = test_serialized_agent("capacity");
        let (relay, frames) = capacity_fixture_relay("hold", &agent).await;
        let mut codex = initialized_codex_fixture("codex-capacity-recover").await;
        let ev = if shutdown {
            AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::ShutdownRequested {
                reason: Some("stop".into()),
            })
        } else {
            interrupting_channel_message_event("new-message", "channel-1", "continue now")
        };
        let mut events = test_event_after(Duration::from_millis(300), ev, "interrupt Hub wait");
        let mut pending = VecDeque::new();
        let res = tokio::time::timeout(
            Duration::from_secs(2),
            super::submit_codex_turn_interruptible(
                &mut codex,
                &mut events,
                &mut pending,
                CodexTurnRequest {
                    trace_relay: Some(&relay),
                    trace_channel_id: Some("channel-1"),
                    ..CodexTurnRequest::new("orig", &agent)
                },
            ),
        )
        .await
        .unwrap();
        assert!(if shutdown {
            matches!(res, super::InterruptibleCodexTurn::Shutdown(_))
        } else {
            matches!(res, super::InterruptibleCodexTurn::Interrupted)
        });
        tokio::time::timeout(Duration::from_secs(2), async {
            while !frames
                .lock()
                .unwrap()
                .iter()
                .any(|r| r["type"] == "agent_turn_retry" && r["action"] == "cancelled")
            {
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
        })
        .await
        .unwrap();
        assert_eq!(
            codex
                .request("thread/goal/get", serde_json::json!({}))
                .await
                .unwrap()["capacityStarts"],
            1
        );
        codex.shutdown().await;
        relay.disconnect();
    }

    // 5. Safety reporting & bounded native recovery.
    for (mode, eligible, restart) in [
        ("codex-capacity-recover", Some(true), false),
        ("codex-capacity-progress", Some(false), false),
        ("codex-capacity-other-error", Some(true), false),
        ("codex-capacity-provider-retry", None, false),
        ("codex-capacity-no-terminal", None, false),
    ] {
        let mut codex = initialized_codex_fixture(mode).await;
        let mut offer = None;
        let turn = tokio::time::timeout(
            Duration::from_secs(13),
            codex.submit_turn_attempt(
                CodexTurnRequest::new("orig", &test_serialized_agent(mode)),
                &mut offer,
                true,
            ),
        )
        .await
        .unwrap()
        .unwrap();
        assert_eq!(
            (offer.map(|o| o.safe_to_continue), turn.restart_after_turn),
            (eligible, restart),
            "{mode}"
        );
        if mode == "codex-capacity-no-terminal" {
            assert!(codex.child.try_wait().unwrap().is_some());
        } else {
            assert_eq!(
                codex
                    .request("thread/goal/get", serde_json::json!({}))
                    .await
                    .unwrap()["capacityStarts"],
                1
            );
        }
        codex.shutdown().await;
    }
}
