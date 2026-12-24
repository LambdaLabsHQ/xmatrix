/// A runtime that accepts any switch, so these tests exercise only the run
/// loop's decision of what comes next.
#[derive(Default)]
struct SwitchAcceptingRuntime {
    model: Option<String>,
    switches: Vec<String>,
    reject_effort: bool,
}

impl crate::ChannelControlledRuntime for SwitchAcceptingRuntime {
    async fn request_model_switch(&mut self, requested: &str) -> Result<String, String> {
        self.model = Some(requested.to_string());
        self.switches.push(requested.to_string());
        Ok(requested.to_string())
    }

    async fn request_effort_switch(&mut self, requested: &str) -> Result<String, String> {
        if self.reject_effort {
            return Err("unsupported effort".to_string());
        }
        Ok(requested.to_string())
    }

    fn switch_presence(&self) -> crate::PresencePatch {
        match &self.model {
            Some(model) => crate::PresencePatch::presentation(crate::model_presentation(
                Some(model.clone()),
                None,
                None,
            )),
            None => crate::PresencePatch::usage(None),
        }
    }

    fn current_model(&self) -> Option<String> {
        self.model.clone()
    }

    async fn parameter_control(
        &mut self,
        _command: crate::harness_parameters::ParameterCommand,
        _message: &crate::InboundChannelMessage,
        _agent: &SerializedAgent,
    ) -> Result<String, String> {
        Err("unused".to_string())
    }

    fn parameter_presence(&self) -> crate::PresencePatch {
        crate::PresencePatch::usage(None)
    }

    fn parameter_catalog(&self) -> Vec<crate::protocol::HarnessParameter> {
        Vec::new()
    }
}

fn model_switch_event(model: &str) -> AgentInstanceConnectionEvent {
    AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::AgentModelSwitchRequested {
        request_id: format!("req-{model}"),
        model: model.to_string(),
    })
}

fn effort_switch_event(effort: &str) -> AgentInstanceConnectionEvent {
    AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::AgentEffortSwitchRequested {
        request_id: format!("req-{effort}"),
        effort: effort.to_string(),
    })
}

fn turn_interrupt_event(request_id: &str, reason: Option<&str>) -> AgentInstanceConnectionEvent {
    AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::AgentTurnInterruptRequested {
        request_id: request_id.into(),
        channel_id: "channel".into(),
        reason: reason.map(str::to_string),
    })
}

#[tokio::test]
async fn await_turn_with_events_keeps_polling_writer_and_settles_inflight_control() {
    // 1. A control write waits on a writer lock held by the active turn without stalling it.
    let writer = tokio::sync::Mutex::new(());
    let controlled = tokio::sync::Notify::new();
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let mut pending = VecDeque::new();
    let result = tokio::time::timeout(
        Duration::from_secs(1),
        crate::await_turn_with_events(
            async {
                let guard = writer.lock().await;
                tx.send(model_switch_event("sonnet")).unwrap();
                tokio::task::yield_now().await;
                drop(guard);
                controlled.notified().await;
                7
            },
            &mut rx,
            &mut pending,
            async |_| {
                let _guard = writer.lock().await;
                controlled.notify_one();
                false
            },
        ),
    )
    .await
    .expect("the control must not stop polling the turn that releases its writer");
    assert_eq!(result, 7);
    assert!(matches!(
        pending.pop_front(),
        Some(AgentInstanceConnectionEvent::Server(
            AgentInstanceServerMessage::AgentModelSwitchRequested { model, .. }
        )) if model == "sonnet"
    ));
    assert!(pending.is_empty());

    // 2. A completed turn finishes its in-flight control before leaving later events queued.
    let ended = tokio::sync::Notify::new();
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let mut handled = 0;
    let result = tokio::time::timeout(
        Duration::from_secs(1),
        crate::await_turn_with_events(
            async {
                tx.send(model_switch_event("opus")).unwrap();
                tx.send(effort_switch_event("high")).unwrap();
                tokio::task::yield_now().await;
                ended.notify_one();
                "finished"
            },
            &mut rx,
            &mut pending,
            async |_| {
                ended.notified().await;
                handled += 1;
                true
            },
        ),
    )
    .await
    .expect("a completed turn must settle its in-flight control");
    assert_eq!(result, "finished");
    assert_eq!(handled, 1);
    assert!(pending.is_empty());
    assert!(matches!(
        rx.try_recv(),
        Ok(AgentInstanceConnectionEvent::Server(
            AgentInstanceServerMessage::AgentEffortSwitchRequested { effort, .. }
        )) if effort == "high"
    ));
}

async fn run_loop_inputs(
    relay: &AgentInstanceConnectionClient,
    turn_interrupted: bool,
    queued: Vec<AgentInstanceConnectionEvent>,
) -> [Option<crate::RunLoopInput>; 2] {
    let agent = test_serialized_agent("claude-test");
    let (_tx, rx) = tokio::sync::mpsc::unbounded_channel();
    let mut events =
        crate::RunLoopEvents::with_termination(rx, relay, Some("channel"), &agent, false);
    events.pending.extend(queued);
    events.turn_ended("channel", turn_interrupted);
    let mut inputs = [None, None];
    for input in &mut inputs {
        *input = tokio::time::timeout(
            Duration::from_millis(200),
            events.next_input(&mut SwitchAcceptingRuntime::default()),
        )
        .await
        .ok()
        .flatten();
    }
    inputs
}

async fn hub_relay_with_capabilities(
    hub_capabilities: Vec<String>,
) -> (AgentInstanceConnectionClient, TraceFixtureLog) {
    use futures_util::{SinkExt as _, StreamExt as _};
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/ws/agent-instances", listener.local_addr().unwrap());
    let sent: TraceFixtureLog = Arc::default();
    let log = sent.clone();
    let agent = test_serialized_agent("claude-test");
    tokio::spawn(async move {
        let connected = AgentInstanceServerMessage::AgentInstanceConnected {
            agent,
            peers: Vec::new(),
            hub_version: None,
            hub_release_channel: None,
            hub_capabilities: Some(hub_capabilities),
        };
        let (mut hub, mut frames) =
            trace_fixture_socket::registered_agent_socket(&listener, connected)
                .await
                .split();
        while let Some(Ok(frame)) = frames.next().await {
            let Ok(value) =
                serde_json::from_str::<serde_json::Value>(&frame.into_text().unwrap_or_default())
            else {
                continue;
            };
            log.lock().unwrap().push(value.clone());
            if value["type"] == "agent_model_switch_result" && value["interruptedTurn"] == true {
                let AgentInstanceConnectionEvent::Server(instruction) =
                    continuation_event(9, &[value["requestId"].as_str().unwrap()])
                else {
                    unreachable!()
                };
                let text = serde_json::to_string(&instruction).unwrap();
                let _ = hub
                    .send(tokio_tungstenite::tungstenite::Message::Text(text.into()))
                    .await;
            }
        }
    });
    let relay = test_relay_client(url, "claude-test", "claude_code");
    relay.register().await.unwrap();
    (relay, sent)
}

async fn continuation_hub_relay() -> (AgentInstanceConnectionClient, TraceFixtureLog) {
    hub_relay_with_capabilities(vec!["switch_continuation".into()]).await
}

fn continuation_event(sequence: u64, switches: &[&str]) -> AgentInstanceConnectionEvent {
    AgentInstanceConnectionEvent::Server(
        serde_json::from_value(serde_json::json!({
            "type": "channel_message_received",
            "deliveryIntent": "context",
            "message": {
                "messageId": format!("continuation-{sequence}"),
                "channelId": "channel",
                "sequence": sequence,
                "from": { "kind": "system", "label": "xMatrix", "userId": "owner", "email": "" },
                "body": "[xMatrix] Hub-worded continuation",
                "sentAt": "2026-10-14T11:30:00.000Z",
                "metadata": {
                    "xmatrixProvenance": "system_fact",
                    "xmatrixSystemNotice": true,
                    "xmatrixSwitchContinuation": {
                        "version": 1,
                        "instanceId": "inst-claude-test",
                        "requestIds": switches,
                    },
                },
            },
        }))
        .unwrap(),
    )
}

fn continuation_frame(instance: &str, switches: &[&str]) -> AgentInstanceConnectionEvent {
    AgentInstanceConnectionEvent::Server(
        serde_json::from_value(serde_json::json!({
            "type": "agent_switch_continuation",
            "channelId": "channel",
            "instanceId": instance,
            "requestIds": switches,
            "prompt": "[xMatrix] Hub-worded frame continuation",
        }))
        .unwrap(),
    )
}

#[tokio::test]
async fn local_run_loop_resumes_cancelled_switches_and_coalesces_page_asks() {
    let relay = test_relay_client("ws://127.0.0.1:9/ws".into(), "claude-test", "claude_code");
    let ask = |turn: u64| {
        AgentInstanceConnectionEvent::PageCoWrite(
            xmatrix_cli_core::page_co_write::PageCoWriteEvent::Turn {
                channel_id: "channel".into(),
                turn,
                prompt: format!("the page at turn {turn}"),
            },
        )
    };

    // (label, interrupted, queued, expected: Some(Ok(substrs)) = Resume, Some(Err(())) = Delivery, None = idle)
    let cases: &[(
        &str,
        bool,
        Vec<AgentInstanceConnectionEvent>,
        Option<Result<&[&str], ()>>,
    )] = &[
        (
            "single cancelled model switch",
            true,
            vec![model_switch_event("sonnet")],
            Some(Ok(&["model `sonnet`", "no person interrupted or rejected"])),
        ),
        (
            "queued model + effort switches",
            true,
            vec![model_switch_event("opus"), effort_switch_event("high")],
            Some(Ok(&["model `opus` and effort `high`"])),
        ),
        (
            "switch between turns",
            false,
            vec![model_switch_event("sonnet")],
            None,
        ),
        (
            "newer message supersedes switch resume",
            true,
            vec![
                model_switch_event("sonnet"),
                channel_message_event("m1", "channel", "do this instead"),
            ],
            Some(Err(())),
        ),
        (
            "multiple page asks coalesce to latest",
            false,
            vec![ask(3), ask(4), ask(5)],
            Some(Ok(&["the page at turn 5"])),
        ),
    ];

    for (label, interrupted, queued, expected) in cases {
        let [first, second] = run_loop_inputs(&relay, *interrupted, queued.clone()).await;
        match expected {
            None => assert!(first.is_none(), "{label}: expected no input"),
            Some(Err(())) => {
                assert!(
                    matches!(first, Some(crate::RunLoopInput::Delivery { .. })),
                    "{label}: expected delivery"
                );
            }
            Some(Ok(needles)) => {
                let Some(crate::RunLoopInput::Resume { channel_id, prompt }) = first else {
                    panic!("{label}: expected Resume");
                };
                assert_eq!(channel_id, "channel", "{label}");
                for needle in *needles {
                    assert!(prompt.contains(needle), "{label}: {prompt}");
                }
            }
        }
        assert!(second.is_none(), "{label}: expected single input");
    }
}

#[tokio::test]
async fn hub_decided_continuations_via_message_frame_and_socket() {
    let cases: &[(
        &str,
        Vec<AgentInstanceConnectionEvent>,
        Option<Result<&str, ()>>,
        bool,
    )] = &[
        (
            "message continuation resumes once and reports interruptedTurn",
            vec![
                model_switch_event("sonnet"),
                continuation_event(2, &["req-sonnet"]),
            ],
            Some(Ok("[xMatrix] Hub-worded continuation")),
            true,
        ),
        (
            "newer message supersedes continuation event",
            vec![
                model_switch_event("sonnet"),
                channel_message_event("m1", "channel", "do this instead"),
                continuation_event(3, &["req-sonnet"]),
            ],
            Some(Err(())),
            false,
        ),
        (
            "continuation event for another switch ignored",
            vec![
                model_switch_event("sonnet"),
                continuation_event(2, &["req-other"]),
            ],
            None,
            false,
        ),
        (
            "continuation frame resumes matching instance",
            vec![
                model_switch_event("sonnet"),
                continuation_frame("inst-claude-test", &["req-sonnet"]),
            ],
            Some(Ok("[xMatrix] Hub-worded frame continuation")),
            false,
        ),
        (
            "continuation frame for another instance ignored",
            vec![
                model_switch_event("sonnet"),
                continuation_frame("inst-someone-else", &["req-sonnet"]),
            ],
            None,
            false,
        ),
        (
            "newer message supersedes continuation frame",
            vec![
                model_switch_event("sonnet"),
                channel_message_event("m1", "channel", "do this instead"),
                continuation_frame("inst-claude-test", &["req-sonnet"]),
            ],
            Some(Err(())),
            false,
        ),
    ];

    for (label, queued, expected, check_reported) in cases {
        let (relay, sent) = continuation_hub_relay().await;
        let [first, second] = run_loop_inputs(&relay, true, queued.clone()).await;
        match expected {
            None => assert!(first.is_none(), "{label}"),
            Some(Err(())) => assert!(
                matches!(first, Some(crate::RunLoopInput::Delivery { .. })),
                "{label}"
            ),
            Some(Ok(exact)) => {
                let Some(crate::RunLoopInput::Resume { channel_id, prompt }) = first else {
                    panic!("{label}: expected Resume");
                };
                assert_eq!(channel_id, "channel", "{label}");
                assert_eq!(prompt, *exact, "{label}");
            }
        }
        assert!(second.is_none(), "{label}: expected at most one input");
        if *check_reported {
            let reported = sent.lock().unwrap().clone();
            assert!(
                reported.iter().any(|frame| {
                    frame["type"] == "agent_model_switch_result" && frame["interruptedTurn"] == true
                }),
                "{label}"
            );
        }
    }

    // Live socket round-trip: Hub sends continuation after receiving switch result.
    let (mut relay, _) = continuation_hub_relay().await;
    let rx = relay.event_rx.take().expect("event receiver");
    let agent = test_serialized_agent("claude-test");
    let mut events =
        crate::RunLoopEvents::with_termination(rx, &relay, Some("channel"), &agent, false);
    events.pending.push_back(model_switch_event("sonnet"));
    events.turn_ended("channel", true);
    let input = tokio::time::timeout(
        Duration::from_secs(5),
        events.next_input(&mut SwitchAcceptingRuntime::default()),
    )
    .await
    .expect("the Hub's continuation arrives");
    assert!(matches!(
        input,
        Some(crate::RunLoopInput::Resume { ref prompt, .. })
            if prompt == "[xMatrix] Hub-worded continuation"
    ));
}

async fn interrupt_capable_relay(
    extra: &[&str],
) -> (AgentInstanceConnectionClient, TraceFixtureLog) {
    let mut caps: Vec<String> = extra.iter().map(|cap| (*cap).into()).collect();
    caps.push(crate::protocol::AGENT_RUNTIME_TURN_INTERRUPT.into());
    caps.push(crate::protocol::AGENT_RUNTIME_QUEUED_CONTROL_SWITCH.into());
    hub_relay_with_capabilities(caps).await
}

fn assert_control_switch_applied(
    frames: &[serde_json::Value],
    switch_request_id: &str,
    current: &str,
    error: Option<&str>,
) {
    assert!(
        frames
            .iter()
            .any(|f| f["type"] == "agent_control_switch_applied"
                && f["switchRequestId"] == switch_request_id
                && f["current"] == current
                && error.map_or(f.get("error").is_none(), |err| f["error"] == err)),
        "expected agent_control_switch_applied for {switch_request_id} (current={current}, error={error:?})"
    );
}

#[tokio::test]
async fn busy_model_switch_queues_then_interrupt_applies_model_idle_no_resume_and_preserves_queued_messages()
 {
    let (relay, sent) = interrupt_capable_relay(&["switch_continuation"]).await;
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let mut pending = VecDeque::new();
    let interrupt_notify = Arc::new(tokio::sync::Notify::new());
    let turn_notify = interrupt_notify.clone();

    tx.send(model_switch_event("model-b")).unwrap();
    tx.send(channel_message_event(
        "m-next",
        "channel",
        "run this on model-b",
    ))
    .unwrap();
    tx.send(turn_interrupt_event("int-1", Some("stop turn")))
        .unwrap();

    let mut interrupted = false;
    crate::await_turn_with_event_queue(
        async move { turn_notify.notified().await },
        &mut rx,
        &mut pending,
        async |event, queue| {
            if crate::handle_busy_control_switch_event(
                Some(&relay),
                event,
                Some("model-a"),
                None,
                queue,
            ) {
                return true;
            }
            if let Some(req_id) = crate::active_turn_interrupt_request(event, Some("channel")) {
                interrupted = true;
                queue.push_back(AgentInstanceConnectionEvent::SettledTurnInterrupt {
                    request_id: req_id,
                    execution_id: Some("exec-1".into()),
                });
                interrupt_notify.notify_one();
                return true;
            }
            false
        },
    )
    .await;
    assert!(interrupted, "standalone interrupt should end active turn");

    drop(tx);
    let agent = test_serialized_agent("claude-test");
    let mut events =
        crate::RunLoopEvents::with_termination(rx, &relay, Some("channel"), &agent, false);
    events.pending = pending;
    events.turn_ended("channel", true);
    let mut runtime = SwitchAcceptingRuntime {
        model: Some("model-a".into()),
        ..Default::default()
    };
    let next = events.next_input(&mut runtime).await;
    assert_eq!(runtime.model.as_deref(), Some("model-b"));
    assert_eq!(runtime.switches, vec!["model-b".to_string()]);
    match next {
        Some(crate::RunLoopInput::Delivery { messages, .. }) => {
            assert_eq!(messages.len(), 1);
            assert_eq!(messages[0].message_id, "m-next");
        }
        other => panic!(
            "expected queued message m-next (never Resume), got {}",
            other.is_some()
        ),
    }
    assert!(events.next_input(&mut runtime).await.is_none());

    tokio::time::sleep(Duration::from_millis(50)).await;
    let frames = sent.lock().unwrap().clone();
    assert!(
        frames
            .iter()
            .any(|f| f["type"] == "agent_model_switch_result"
                && f["requestId"] == "req-model-b"
                && f["queued"] == true
                && f.get("interruptedTurn").is_none())
    );
    assert_control_switch_applied(&frames, "req-model-b", "model-b", None);
    assert!(
        frames
            .iter()
            .any(|f| f["type"] == "agent_turn_interrupt_result"
                && f["requestId"] == "int-1"
                && f["outcome"] == "interrupted")
    );
}

#[tokio::test]
async fn queued_switch_cancel_supersede_and_interrupt_edge_outcomes() {
    // 1. Switch back to current cancels pending; idle interrupt reports outcome=idle.
    let (relay, sent) = interrupt_capable_relay(&[]).await;
    let mut pending = VecDeque::new();
    assert!(crate::handle_busy_control_switch_event(
        Some(&relay),
        &model_switch_event("model-b"),
        Some("model-a"),
        None,
        &mut pending,
    ));
    assert!(crate::handle_busy_control_switch_event(
        Some(&relay),
        &model_switch_event("model-a"),
        Some("model-a"),
        None,
        &mut pending,
    ));
    assert!(pending.is_empty());

    let (tx, rx) = tokio::sync::mpsc::unbounded_channel();
    tx.send(turn_interrupt_event("int-idle", None)).unwrap();
    drop(tx);
    let agent = test_serialized_agent("claude-test");
    let mut events =
        crate::RunLoopEvents::with_termination(rx, &relay, Some("channel"), &agent, false);
    assert!(
        events
            .next_input(&mut SwitchAcceptingRuntime::default())
            .await
            .is_none()
    );
    tokio::time::sleep(Duration::from_millis(50)).await;
    let frames = sent.lock().unwrap().clone();
    assert_control_switch_applied(&frames, "req-model-b", "model-a", Some("cancelled"));
    assert!(
        frames
            .iter()
            .any(|f| f["type"] == "agent_turn_interrupt_result"
                && f["requestId"] == "int-idle"
                && f["outcome"] == "idle")
    );

    // 2. Superseded switches emit applied errors; failed interrupt reports outcome=error.
    let (relay, sent) = interrupt_capable_relay(&[]).await;
    let mut pending = VecDeque::new();
    for event in [
        model_switch_event("model-x"),
        model_switch_event("model-y"),
        effort_switch_event("high"),
        model_switch_event("model-z"),
    ] {
        assert!(crate::handle_busy_control_switch_event(
            Some(&relay),
            &event,
            Some("model-a"),
            Some("medium"),
            &mut pending,
        ));
    }
    assert_eq!(pending.len(), 1);
    assert!(matches!(
        pending.front(),
        Some(AgentInstanceConnectionEvent::QueuedControlSwitch { kind, value, .. })
            if kind == "model" && value == "model-z"
    ));

    struct FailingInterrupter;
    impl crate::ActiveTurnInterrupter for FailingInterrupter {
        async fn answer_question(
            &self,
            _reply: &crate::runtime_harness_questions::QuestionnaireReply,
        ) -> bool {
            false
        }
        async fn cancel_questions_with_reason(&self, _reason: Option<&str>) {}
        async fn steer_active_turn_blocks(
            &self,
            _blocks: Vec<serde_json::Value>,
        ) -> crate::error::Result<bool> {
            Ok(false)
        }
        async fn interrupt_active_turn(&self) -> crate::error::Result<()> {
            Err(CliError::Launch("stdin closed".into()))
        }
    }
    let runtime_state = crate::AgentRuntimeStateTracker::new("test");
    let mut images = Vec::new();
    let consumed = crate::handle_active_turn_event(
        &turn_interrupt_event("int-fail", None),
        &FailingInterrupter,
        Some(&relay),
        Some("channel"),
        &agent,
        &runtime_state,
        &None,
        false,
        "test",
        Some("model-a"),
        Some("medium"),
        &mut pending,
        &mut images,
        |_, _, _| Vec::new(),
    )
    .await;
    assert!(consumed);
    assert!(!pending.iter().any(|ev| matches!(
        ev,
        AgentInstanceConnectionEvent::SettledTurnInterrupt { .. }
    )));
    tokio::time::sleep(Duration::from_millis(50)).await;
    let frames = sent.lock().unwrap().clone();
    for (req, cur) in [
        ("req-model-x", "model-a"),
        ("req-high", "medium"),
        ("req-model-y", "model-a"),
    ] {
        assert_control_switch_applied(&frames, req, cur, Some("superseded"));
    }
    assert!(
        frames
            .iter()
            .any(|f| f["type"] == "agent_turn_interrupt_result"
                && f["requestId"] == "int-fail"
                && f["outcome"] == "error")
    );
}

#[tokio::test]
async fn queued_self_reconfigure_continuation_matrix() {
    let (relay, _) = interrupt_capable_relay(&["switch_continuation"]).await;
    let agent = test_serialized_agent("claude-test");
    let instance_id = agent.instance_id.clone().unwrap();
    let mk_cont = |ids: &[&str], prompt: &str| {
        AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::AgentSwitchContinuation {
            channel_id: "channel".into(),
            instance_id: instance_id.clone(),
            request_ids: ids.iter().map(|s| (*s).into()).collect(),
            prompt: prompt.into(),
        })
    };

    let run_case = |busy_switches: Vec<AgentInstanceConnectionEvent>,
                    pending_tail: Vec<AgentInstanceConnectionEvent>,
                    rx_events: Vec<AgentInstanceConnectionEvent>,
                    reject_effort: bool| {
        let relay = &relay;
        let agent = &agent;
        async move {
            let (tx, rx) = tokio::sync::mpsc::unbounded_channel();
            let mut events =
                crate::RunLoopEvents::with_termination(rx, relay, Some("channel"), agent, false);
            for ev in busy_switches {
                assert!(crate::handle_busy_control_switch_event(
                    Some(relay),
                    &ev,
                    Some("sonnet"),
                    Some("low"),
                    &mut events.pending,
                ));
            }
            events.pending.extend(pending_tail);
            for ev in rx_events {
                tx.send(ev).unwrap();
            }
            events.turn_ended("channel", false);
            drop(tx);
            let mut runtime = SwitchAcceptingRuntime {
                reject_effort,
                ..Default::default()
            };
            let first = events.next_input(&mut runtime).await;
            let second = events.next_input(&mut runtime).await;
            (first, second, runtime.model)
        }
    };

    // 1. Happy path: busy model + effort switch + matching continuation resumes once.
    let (first, second, model) = run_case(
        vec![model_switch_event("opus"), effort_switch_event("high")],
        vec![mk_cont(
            &["req-opus", "req-high"],
            "continue with opus/high",
        )],
        vec![],
        false,
    )
    .await;
    assert_eq!(model.as_deref(), Some("opus"));
    assert!(matches!(
        first,
        Some(crate::RunLoopInput::Resume { ref channel_id, ref prompt })
            if channel_id == "channel" && prompt == "continue with opus/high"
    ));
    assert!(second.is_none());

    // 2. Failed effort switch drops continuation.
    let (first, _, _) = run_case(
        vec![effort_switch_event("xhigh")],
        vec![mk_cont(&["req-xhigh"], "must not run")],
        vec![],
        true,
    )
    .await;
    assert!(first.is_none());

    // 3. Newer user message supersedes continuation.
    let (first, _, _) = run_case(
        vec![effort_switch_event("high")],
        vec![mk_cont(&["req-high"], "superseded continuation")],
        vec![channel_message_event(
            "m-newer",
            "channel",
            "actually check X instead",
        )],
        false,
    )
    .await;
    assert!(matches!(
        first,
        Some(crate::RunLoopInput::Delivery { ref messages, .. })
            if messages.len() == 1 && messages[0].message_id == "m-newer"
    ));

    // 4. Human busy switch with no continuation stays idle.
    let (first, _, _) = run_case(vec![effort_switch_event("high")], vec![], vec![], false).await;
    assert!(first.is_none());

    // 5. Immediate idle self-reconfigure accepts only matching request_id continuation.
    let (first, _, _) = run_case(
        vec![],
        vec![],
        vec![
            effort_switch_event("high"),
            mk_cont(&["req-unrelated"], "wrong id"),
            mk_cont(&["req-high"], "matched idle self-reconfigure"),
        ],
        false,
    )
    .await;
    assert!(matches!(
        first,
        Some(crate::RunLoopInput::Resume { ref channel_id, ref prompt })
            if channel_id == "channel" && prompt == "matched idle self-reconfigure"
    ));
}

#[tokio::test]
async fn active_turn_steers_local_control_failure_and_edit_cases() {
    use std::sync::Mutex;
    use xmatrix_cli_core::page_co_write::PageCoWriteEvent;

    struct RecordingInterrupter {
        can_steer: bool,
        live_sync: bool,
        parked_questions: bool,
        queue_edit_steer: bool,
        steered: Arc<Mutex<Vec<String>>>,
        interrupted: Arc<Mutex<bool>>,
        questions_cancelled: Arc<Mutex<bool>>,
    }
    impl crate::ActiveTurnInterrupter for RecordingInterrupter {
        fn can_steer(&self) -> bool {
            self.can_steer
        }
        fn has_parked_questions(&self) -> bool {
            self.parked_questions
        }
        fn supports_live_sync_nudge(&self) -> bool {
            self.live_sync
        }
        fn queues_edit_steer_until_turn_end(&self) -> bool {
            self.queue_edit_steer
        }
        async fn answer_question(
            &self,
            _reply: &crate::runtime_harness_questions::QuestionnaireReply,
        ) -> bool {
            false
        }
        async fn cancel_questions_with_reason(&self, _reason: Option<&str>) {
            *self.questions_cancelled.lock().unwrap() = true;
        }
        async fn steer_active_turn_blocks(
            &self,
            blocks: Vec<serde_json::Value>,
        ) -> crate::error::Result<bool> {
            let text = blocks
                .first()
                .and_then(|value| value["text"].as_str())
                .unwrap_or_default()
                .to_string();
            self.steered.lock().unwrap().push(text);
            Ok(true)
        }
        async fn interrupt_active_turn(&self) -> crate::error::Result<()> {
            *self.interrupted.lock().unwrap() = true;
            Ok(())
        }
    }

    let agent = test_serialized_agent("antigravity");
    let runtime_state = crate::AgentRuntimeStateTracker::new("test");
    let mut pending = VecDeque::new();
    let mut images = Vec::new();
    let outcome_text = "[Control] Your comment reply action failed: the Hub rejected the action (502 Bad Gateway).";
    let outcome = AgentInstanceConnectionEvent::PageCoWrite(PageCoWriteEvent::Outcome {
        channel_id: "channel".into(),
        prompt: outcome_text.into(),
    });

    for (live_sync, parked_questions, expect_consumed) in [
        (true, false, true),
        (false, false, false),
        (true, true, false),
    ] {
        let steered = Arc::new(Mutex::new(Vec::new()));
        let interrupted = Arc::new(Mutex::new(false));
        let consumed = crate::handle_active_turn_event(
            &outcome,
            &RecordingInterrupter {
                can_steer: live_sync,
                live_sync,
                parked_questions,
                queue_edit_steer: false,
                steered: steered.clone(),
                interrupted: interrupted.clone(),
                questions_cancelled: Arc::new(Mutex::new(false)),
            },
            None,
            Some("channel"),
            &agent,
            &runtime_state,
            &None,
            false,
            "agy ACP",
            None,
            None,
            &mut pending,
            &mut images,
            |text, _, _| vec![serde_json::json!({ "type": "text", "text": text })],
        )
        .await;
        assert_eq!(consumed, expect_consumed);
        assert!(!*interrupted.lock().unwrap());
        let expected: &[&str] = if expect_consumed {
            &[outcome_text]
        } else {
            &[]
        };
        assert_eq!(steered.lock().unwrap().as_slice(), expected);
    }

    let grok_agent = test_serialized_agent("grok");
    for (
        version,
        body,
        steer_allowed,
        queue_edit_steer,
        expect_consumed,
        steered_len,
        interrupted_exp,
    ) in [
        (14u64, "half draft", true, true, false, 0usize, false),
        (
            15u64,
            "@grok:3 stop and check this",
            false,
            true,
            false,
            0usize,
            true,
        ),
        (16u64, "updated draft", true, false, true, 1usize, false),
    ] {
        let mut msg = test_channel_message("block-51", "channel", body);
        msg.sequence = Some(51);
        msg.entity_version = Some(version);
        msg.body_hash = Some("a".repeat(64));
        msg.previous_body = Some("prev".into());
        msg.edited_at = Some("2026-12-20T19:20:00Z".into());
        let edit_event = AgentInstanceConnectionEvent::Server(
            AgentInstanceServerMessage::ChannelMessageReceived {
                message: msg,
                client_message_id: None,
                ack_required: Some(true),
                interrupt_requested: Some(true),
                steer_allowed: Some(steer_allowed),
                delivery_intent: Some("work".into()),
                prompt: Some(format!("Block block-51 changed v{version}: {body}")),
                wake_entity_version: None,
            },
        );
        let steered = Arc::new(Mutex::new(Vec::new()));
        let interrupted = Arc::new(Mutex::new(false));
        let questions_cancelled = Arc::new(Mutex::new(false));
        let consumed = crate::handle_active_turn_event(
            &edit_event,
            &RecordingInterrupter {
                can_steer: true,
                live_sync: !queue_edit_steer,
                parked_questions: false,
                queue_edit_steer,
                steered: steered.clone(),
                interrupted: interrupted.clone(),
                questions_cancelled: questions_cancelled.clone(),
            },
            None,
            Some("channel"),
            &grok_agent,
            &runtime_state,
            &None,
            false,
            "grok ACP",
            None,
            None,
            &mut pending,
            &mut images,
            |text, _, _| vec![serde_json::json!({ "type": "text", "text": text })],
        )
        .await;
        assert_eq!(consumed, expect_consumed, "v{version}");
        assert_eq!(steered.lock().unwrap().len(), steered_len, "v{version}");
        assert_eq!(*interrupted.lock().unwrap(), interrupted_exp, "v{version}");
        assert!(*questions_cancelled.lock().unwrap(), "v{version}");
    }
}

#[tokio::test]
async fn shutdown_requested_interrupts_active_turn_and_bounds_unresponsive_harness() {
    struct ShutdownTestInterrupter {
        interrupted: Arc<Mutex<bool>>,
        questions_cancelled: Arc<Mutex<Option<String>>>,
    }

    impl crate::ActiveTurnInterrupter for ShutdownTestInterrupter {
        fn can_steer(&self) -> bool {
            false
        }
        async fn answer_question(
            &self,
            _reply: &crate::runtime_harness_questions::QuestionnaireReply,
        ) -> bool {
            false
        }
        async fn cancel_questions_with_reason(&self, reason: Option<&str>) {
            *self.questions_cancelled.lock().unwrap() = reason.map(str::to_string);
        }
        async fn steer_active_turn_blocks(
            &self,
            _blocks: Vec<serde_json::Value>,
        ) -> crate::error::Result<bool> {
            Ok(false)
        }
        async fn interrupt_active_turn(&self) -> crate::error::Result<()> {
            *self.interrupted.lock().unwrap() = true;
            Ok(())
        }
    }

    let agent = test_serialized_agent("opencode");
    let runtime_state = crate::AgentRuntimeStateTracker::for_current_run("opencode");
    let interrupted = Arc::new(Mutex::new(false));
    let questions_cancelled = Arc::new(Mutex::new(None));
    let interrupter = ShutdownTestInterrupter {
        interrupted: interrupted.clone(),
        questions_cancelled: questions_cancelled.clone(),
    };
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let mut pending = VecDeque::new();
    let mut images = Vec::new();
    let shutdown_event = AgentInstanceConnectionEvent::Server(
        AgentInstanceServerMessage::ShutdownRequested {
            reason: Some("launch cancelled before connect".into()),
        },
    );
    tx.send(shutdown_event).unwrap();

    // Even if the underlying harness ignores session/cancel and never resolves,
    // the bounded grace window aborts the turn and leaves ShutdownRequested in
    // `pending` so the outer run loop tears down cleanly.
    let outcome: Option<()> = tokio::time::timeout(
        Duration::from_secs(1),
        crate::runtime_run_loop_input::await_turn_with_live_sync_or_shutdown(
            std::future::pending::<()>(),
            &mut rx,
            &mut pending,
            Some("channel"),
            &interrupter,
            Duration::from_millis(40),
            async |event, pending_q| {
                crate::handle_active_turn_event(
                    event,
                    &interrupter,
                    None,
                    Some("channel"),
                    &agent,
                    &runtime_state,
                    &None,
                    false,
                    "OpenCode ACP",
                    None,
                    None,
                    pending_q,
                    &mut images,
                    |text, _, _| vec![serde_json::json!({ "type": "text", "text": text })],
                )
                .await
            },
        ),
    )
    .await
    .expect("shutdown grace must abort an unresponsive active turn promptly");
    assert_eq!(outcome, None);
    assert!(
        *interrupted.lock().unwrap(),
        "ShutdownRequested must call interrupt_active_turn"
    );
    assert_eq!(
        questions_cancelled.lock().unwrap().as_deref(),
        Some("shutdown"),
        "ShutdownRequested must cancel parked questions with shutdown reason"
    );
    assert!(
        matches!(
            pending.front(),
            Some(AgentInstanceConnectionEvent::Server(
                AgentInstanceServerMessage::ShutdownRequested { .. }
            ))
        ),
        "ShutdownRequested must remain queued for the outer run loop to exit"
    );
}
