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

#[tokio::test]
async fn a_control_write_keeps_polling_the_turn_holding_the_writer() {
    let writer = tokio::sync::Mutex::new(());
    let controlled = tokio::sync::Notify::new();
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let mut pending = std::collections::VecDeque::new();
    let turn = async {
        let guard = writer.lock().await;
        tx.send(model_switch_event("sonnet")).unwrap();
        // A Windows stdin write yields while its turn still owns the writer.
        tokio::task::yield_now().await;
        drop(guard);
        controlled.notified().await;
        7
    };
    let result = tokio::time::timeout(
        Duration::from_secs(1),
        crate::await_turn_with_events(turn, &mut rx, &mut pending, async |_| {
            let _guard = writer.lock().await;
            controlled.notify_one();
            false
        }),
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
}

#[tokio::test]
async fn a_completed_turn_finishes_its_control_before_leaving_later_events_queued() {
    let ended = tokio::sync::Notify::new();
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let mut pending = std::collections::VecDeque::new();
    let mut handled = 0;
    let turn = async {
        tx.send(model_switch_event("opus")).unwrap();
        tx.send(effort_switch_event("high")).unwrap();
        tokio::task::yield_now().await;
        ended.notify_one();
        "finished"
    };
    let result = tokio::time::timeout(
        Duration::from_secs(1),
        crate::await_turn_with_events(turn, &mut rx, &mut pending, async |_| {
            ended.notified().await;
            handled += 1;
            true
        }),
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

/// The first two inputs a run loop takes once its last turn ended the given
/// way with `queued` waiting; `None` where it would wait for more input.
async fn run_loop_inputs_after_turn(
    turn_interrupted: bool,
    queued: Vec<AgentInstanceConnectionEvent>,
) -> [Option<crate::RunLoopInput>; 2] {
    let relay = AgentInstanceConnectionClient::new(
        "ws://127.0.0.1:9/ws".into(),
        "token".into(),
        "claude-test".into(),
        "claude_code".into(),
        None,
    );
    run_loop_inputs(&relay, turn_interrupted, queued).await
}

/// The first two inputs a run loop on `relay` takes after its last turn.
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

#[tokio::test]
async fn a_switch_that_cancelled_a_turn_resumes_it_on_the_new_selection() {
    let [first, second] = run_loop_inputs_after_turn(true, vec![model_switch_event("sonnet")]).await;
    let Some(crate::RunLoopInput::Resume { channel_id, prompt }) = first else {
        panic!("expected the cancelled turn to resume");
    };
    assert_eq!(channel_id, "channel");
    assert!(prompt.contains("model `sonnet`"), "{prompt}");
    assert!(prompt.contains("no person interrupted or rejected"), "{prompt}");
    // Resumed once: the loop then waits for input again.
    assert!(second.is_none());
}

#[tokio::test]
async fn a_switch_queued_behind_another_lands_before_the_work_resumes() {
    let [first, _] = run_loop_inputs_after_turn(
        true,
        vec![model_switch_event("opus"), effort_switch_event("high")],
    )
    .await;
    let Some(crate::RunLoopInput::Resume { prompt, .. }) = first else {
        panic!("expected one resume after both switches");
    };
    assert!(prompt.contains("model `opus` and effort `high`"), "{prompt}");
}

#[tokio::test]
async fn a_switch_between_turns_resumes_nothing() {
    let [first, _] = run_loop_inputs_after_turn(false, vec![model_switch_event("sonnet")]).await;
    assert!(first.is_none());
}

#[tokio::test]
async fn a_newer_message_is_the_next_turn_instead_of_a_resume() {
    let [first, second] = run_loop_inputs_after_turn(
        true,
        vec![
            model_switch_event("sonnet"),
            channel_message_event("m1", "channel", "do this instead"),
        ],
    )
    .await;
    assert!(matches!(first, Some(crate::RunLoopInput::Delivery { .. })));
    assert!(second.is_none());
}

/// A relay registered with a Hub that decides switch continuations, and the
/// frames the run loop sends it. The Hub answers a switch that cancelled a
/// turn with its continuation instruction, over the socket.
async fn continuation_hub_relay() -> (AgentInstanceConnectionClient, TraceFixtureLog) {
    hub_relay_with_capabilities(vec!["switch_continuation".into()]).await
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
        let (mut hub, mut frames) = trace_fixture_socket::registered_agent_socket(&listener, connected)
            .await
            .split();
        while let Some(Ok(frame)) = frames.next().await {
            let Ok(value) = serde_json::from_str::<serde_json::Value>(&frame.into_text().unwrap_or_default()) else {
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
                let _ = hub.send(tokio_tungstenite::tungstenite::Message::Text(text.into())).await;
            }
        }
    });
    let relay = AgentInstanceConnectionClient::new(
        url,
        "token".into(),
        "claude-test".into(),
        "claude_code".into(),
        None,
    );
    relay.register().await.unwrap();
    (relay, sent)
}

/// The Hub's committed instruction to continue the turn `switches` cancelled.
fn continuation_event(sequence: u64, switches: &[&str]) -> AgentInstanceConnectionEvent {
    AgentInstanceConnectionEvent::Server(
        serde_json::from_value(serde_json::json!({
            "type": "channel_message_received",
            "deliveryIntent": "context",
            "message": {
                "messageId": format!("continuation-{sequence}"), "channelId": "channel", "sequence": sequence,
                "from": { "kind": "system", "label": "xMatrix", "userId": "owner", "email": "" },
                "body": "[xMatrix] Hub-worded continuation", "sentAt": "2026-10-14T11:30:00.000Z",
                "metadata": { "xmatrixProvenance": "system_fact", "xmatrixSystemNotice": true,
                    "xmatrixSwitchContinuation": { "version": 1, "instanceId": "inst-claude-test", "requestIds": switches } },
            },
        }))
        .unwrap(),
    )
}

async fn inputs_with_hub_continuation(
    queued: Vec<AgentInstanceConnectionEvent>,
) -> ([Option<crate::RunLoopInput>; 2], TraceFixtureLog) {
    let (relay, sent) = continuation_hub_relay().await;
    (run_loop_inputs(&relay, true, queued).await, sent)
}

#[tokio::test]
async fn a_hub_that_decides_continuations_is_told_and_its_instruction_resumes_the_turn() {
    let ([first, second], sent) =
        inputs_with_hub_continuation(vec![model_switch_event("sonnet"), continuation_event(2, &["req-sonnet"])])
            .await;
    let Some(crate::RunLoopInput::Resume { channel_id, prompt }) = first else {
        panic!("expected the Hub's continuation to resume the turn");
    };
    assert_eq!(channel_id, "channel");
    assert_eq!(prompt, "[xMatrix] Hub-worded continuation", "the Hub words the input");
    assert!(second.is_none(), "resumed once, with no local resume of its own");
    let reported = sent.lock().unwrap().clone();
    assert!(reported.iter().any(|frame| frame["type"] == "agent_model_switch_result"
        && frame["interruptedTurn"] == true));
}

#[tokio::test]
async fn a_newer_message_supersedes_the_hubs_continuation() {
    let ([first, second], _) = inputs_with_hub_continuation(vec![
        model_switch_event("sonnet"),
        channel_message_event("m1", "channel", "do this instead"),
        continuation_event(3, &["req-sonnet"]),
    ])
    .await;
    assert!(matches!(first, Some(crate::RunLoopInput::Delivery { .. })));
    assert!(second.is_none(), "the continuation is acknowledged and dropped");
}

#[tokio::test]
async fn a_continuation_for_another_switch_runs_nothing() {
    let ([first, _], _) =
        inputs_with_hub_continuation(vec![model_switch_event("sonnet"), continuation_event(2, &["req-other"])])
            .await;
    assert!(first.is_none());
}

/// The Hub's continuation as its own frame to `instance`, naming `switches`.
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
async fn the_hubs_continuation_frame_resumes_the_turn_it_owes() {
    let ([first, second], _) = inputs_with_hub_continuation(vec![
        model_switch_event("sonnet"),
        continuation_frame("inst-claude-test", &["req-sonnet"]),
    ])
    .await;
    let Some(crate::RunLoopInput::Resume { channel_id, prompt }) = first else {
        panic!("expected the Hub's continuation frame to resume the turn");
    };
    assert_eq!(channel_id, "channel");
    assert_eq!(prompt, "[xMatrix] Hub-worded frame continuation");
    assert!(second.is_none(), "resumed once");
}

#[tokio::test]
async fn a_continuation_frame_for_another_instance_runs_nothing() {
    let ([first, second], _) = inputs_with_hub_continuation(vec![
        model_switch_event("sonnet"),
        continuation_frame("inst-someone-else", &["req-sonnet"]),
    ])
    .await;
    assert!(first.is_none(), "the frame is no turn and no event for the loop");
    assert!(second.is_none());
}

#[tokio::test]
async fn a_newer_message_supersedes_the_hubs_continuation_frame() {
    let ([first, second], _) = inputs_with_hub_continuation(vec![
        model_switch_event("sonnet"),
        channel_message_event("m1", "channel", "do this instead"),
        continuation_frame("inst-claude-test", &["req-sonnet"]),
    ])
    .await;
    assert!(matches!(first, Some(crate::RunLoopInput::Delivery { .. })));
    assert!(second.is_none(), "the continuation frame is dropped");
}

#[tokio::test]
async fn the_hubs_continuation_reaches_the_run_loop_over_the_socket() {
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
    // Delivered as context like any system fact, it is not dropped: it names
    // this Instance and the switch that cancelled its turn.
    let Some(crate::RunLoopInput::Resume { prompt, .. }) = input else {
        panic!("expected the Hub's continuation to resume the turn");
    };
    assert_eq!(prompt, "[xMatrix] Hub-worded continuation");
}

#[tokio::test]
async fn a_page_that_asked_again_behind_other_work_is_answered_once() {
    let ask = |turn: u64| {
        AgentInstanceConnectionEvent::PageCoWrite(
            xmatrix_cli_core::page_co_write::PageCoWriteEvent::Turn {
                channel_id: "channel".to_string(),
                turn,
                prompt: format!("the page at turn {turn}"),
            },
        )
    };
    let [first, second] = run_loop_inputs_after_turn(false, vec![ask(3), ask(4), ask(5)]).await;
    let Some(crate::RunLoopInput::Resume { prompt, .. }) = first else {
        panic!("expected the page's turn");
    };
    assert_eq!(prompt, "the page at turn 5");
    assert!(second.is_none(), "stale asks were answered too");
}

#[tokio::test]
async fn busy_model_switch_queues_then_interrupt_applies_model_idle_no_resume_and_preserves_queued_messages() {
    let (relay, sent) = interrupt_capable_relay(&["switch_continuation"]).await;
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let mut pending = std::collections::VecDeque::new();
    let interrupt_notify = std::sync::Arc::new(tokio::sync::Notify::new());
    let turn_notify = interrupt_notify.clone();

    // Busy turn: receives /model model-b (queued, does NOT interrupt), a newer channel
    // message (stays queued), then standalone :interrupt (ends the turn).
    tx.send(model_switch_event("model-b")).unwrap();
    tx.send(channel_message_event("m-next", "channel", "run this on model-b")).unwrap();
    tx.send(AgentInstanceConnectionEvent::Server(
        AgentInstanceServerMessage::AgentTurnInterruptRequested {
            request_id: "int-1".into(),
            channel_id: "channel".into(),
            reason: Some("stop turn".into()),
        },
    ))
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

    // Turn ended -> RunLoopEvents settles queued model switch first, clears pendingModel,
    // emits idle + AgentTurnInterruptResult(interrupted), never auto-resumes, and delivers m-next.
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
    assert_eq!(runtime.model.as_deref(), Some("model-b"), "queued model must apply at interrupt boundary");
    assert_eq!(runtime.switches, vec!["model-b".to_string()]);
    match next {
        Some(crate::RunLoopInput::Delivery { messages, .. }) => {
            assert_eq!(messages.len(), 1);
            assert_eq!(messages[0].message_id, "m-next");
        }
        other => panic!("expected queued message m-next (never Resume), got {}", other.is_some()),
    }
    assert!(
        events.next_input(&mut runtime).await.is_none(),
        "no auto-resume after standalone interrupt"
    );

    tokio::time::sleep(Duration::from_millis(50)).await;
    let frames = sent.lock().unwrap().clone();
    assert!(frames.iter().any(|f| f["type"] == "agent_model_switch_result"
        && f["requestId"] == "req-model-b"
        && f["queued"] == true
        && f.get("interruptedTurn").is_none()));
    assert_control_switch_applied(&frames, "req-model-b", "model-b", None);
    assert!(frames.iter().any(|f| f["type"] == "agent_turn_interrupt_result"
        && f["requestId"] == "int-1"
        && f["outcome"] == "interrupted"));
}

async fn interrupt_capable_relay(
    extra: &[&str],
) -> (
    crate::agent_instance_connection::AgentInstanceConnectionClient,
    std::sync::Arc<std::sync::Mutex<Vec<serde_json::Value>>>,
) {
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
        frames.iter().any(|f| f["type"] == "agent_control_switch_applied"
            && f["switchRequestId"] == switch_request_id
            && f["current"] == current
            && error.map_or(f.get("error").is_none(), |err| f["error"] == err)),
        "expected agent_control_switch_applied for {switch_request_id} (current={current}, error={error:?})"
    );
}

#[tokio::test]
async fn busy_model_switch_back_to_current_cancels_pending_and_idle_interrupt_returns_idle() {
    let (relay, sent) = interrupt_capable_relay(&[]).await;
    let mut pending = std::collections::VecDeque::new();
    assert!(crate::handle_busy_control_switch_event(
        Some(&relay),
        &model_switch_event("model-b"),
        Some("model-a"),
        None,
        &mut pending,
    ));
    assert_eq!(pending.len(), 1);
    assert!(crate::handle_busy_control_switch_event(
        Some(&relay),
        &model_switch_event("model-a"),
        Some("model-a"),
        None,
        &mut pending,
    ));
    assert!(pending.is_empty(), "switching back to current model cancels pending switch");

    let (tx, rx) = tokio::sync::mpsc::unbounded_channel();
    tx.send(AgentInstanceConnectionEvent::Server(
        AgentInstanceServerMessage::AgentTurnInterruptRequested {
            request_id: "int-idle".into(),
            channel_id: "channel".into(),
            reason: None,
        },
    ))
    .unwrap();
    drop(tx);
    let agent = test_serialized_agent("claude-test");
    let mut events =
        crate::RunLoopEvents::with_termination(rx, &relay, Some("channel"), &agent, false);
    assert!(events.next_input(&mut SwitchAcceptingRuntime::default()).await.is_none());
    tokio::time::sleep(Duration::from_millis(50)).await;
    let frames = sent.lock().unwrap().clone();
    assert_control_switch_applied(&frames, "req-model-b", "model-a", Some("cancelled"));
    assert!(frames.iter().any(|f| f["type"] == "agent_turn_interrupt_result"
        && f["requestId"] == "int-idle"
        && f["outcome"] == "idle"));
}

#[tokio::test]
async fn superseded_queued_switches_emit_applied_error_and_failed_interrupt_reports_error() {
    let (relay, sent) = interrupt_capable_relay(&[]).await;
    let mut pending = std::collections::VecDeque::new();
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

    // Failed interrupt_active_turn() reports outcome=error immediately and does NOT enqueue SettledTurnInterrupt.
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
            Err(crate::error::CliError::Launch("stdin closed".into()))
        }
    }
    let agent = test_serialized_agent("claude-test");
    let runtime_state = crate::AgentRuntimeStateTracker::new("test");
    let mut images = Vec::new();
    let int_event = AgentInstanceConnectionEvent::Server(
        AgentInstanceServerMessage::AgentTurnInterruptRequested {
            request_id: "int-fail".into(),
            channel_id: "channel".into(),
            reason: None,
        },
    );
    let consumed = crate::handle_active_turn_event(
        &int_event,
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
    assert!(
        !pending.iter().any(|ev| matches!(ev, AgentInstanceConnectionEvent::SettledTurnInterrupt { .. })),
        "failed interrupt must never enqueue SettledTurnInterrupt"
    );

    tokio::time::sleep(Duration::from_millis(50)).await;
    let frames = sent.lock().unwrap().clone();
    assert_control_switch_applied(&frames, "req-model-x", "model-a", Some("superseded"));
    assert_control_switch_applied(&frames, "req-high", "medium", Some("superseded"));
    assert_control_switch_applied(&frames, "req-model-y", "model-a", Some("superseded"));
    assert!(frames.iter().any(|f| f["type"] == "agent_turn_interrupt_result"
        && f["requestId"] == "int-fail"
        && f["outcome"] == "error"));
}

#[tokio::test]
async fn queued_self_reconfigure_continuation_resumes_once_when_applied_and_drops_on_failure_or_newer_message() {
    let (relay, _sent) = interrupt_capable_relay(&["switch_continuation"]).await;
    let agent = test_serialized_agent("claude-test");
    let instance_id = agent.instance_id.clone().unwrap();

    // 1. Happy path: busy model + effort switch settle at turn boundary, matching continuation resumes same session.
    let (tx, rx) = tokio::sync::mpsc::unbounded_channel();
    let mut events =
        crate::RunLoopEvents::with_termination(rx, &relay, Some("channel"), &agent, false);
    assert!(crate::handle_busy_control_switch_event(
        Some(&relay),
        &model_switch_event("opus"),
        Some("sonnet"),
        Some("low"),
        &mut events.pending,
    ));
    assert!(crate::handle_busy_control_switch_event(
        Some(&relay),
        &effort_switch_event("high"),
        Some("sonnet"),
        Some("low"),
        &mut events.pending,
    ));
    events.pending.push_back(AgentInstanceConnectionEvent::Server(
        AgentInstanceServerMessage::AgentSwitchContinuation {
            channel_id: "channel".into(),
            instance_id: instance_id.clone(),
            request_ids: vec!["req-opus".into(), "req-high".into()],
            prompt: "continue with opus/high".into(),
        },
    ));
    events.turn_ended("channel", false);
    drop(tx);
    let mut runtime = SwitchAcceptingRuntime::default();
    let next = events.next_input(&mut runtime).await;
    assert_eq!(runtime.model.as_deref(), Some("opus"));
    assert!(matches!(
        next,
        Some(crate::RunLoopInput::Resume { channel_id, prompt })
            if channel_id == "channel" && prompt == "continue with opus/high"
    ));
    assert!(events.next_input(&mut runtime).await.is_none());

    // 2. Failed switch: effort switch fails at turn boundary -> continuation frame MUST be dropped.
    let (tx_fail, rx_fail) = tokio::sync::mpsc::unbounded_channel();
    let mut fail_events =
        crate::RunLoopEvents::with_termination(rx_fail, &relay, Some("channel"), &agent, false);
    assert!(crate::handle_busy_control_switch_event(
        Some(&relay),
        &effort_switch_event("xhigh"),
        Some("sonnet"),
        Some("low"),
        &mut fail_events.pending,
    ));
    fail_events.pending.push_back(AgentInstanceConnectionEvent::Server(
        AgentInstanceServerMessage::AgentSwitchContinuation {
            channel_id: "channel".into(),
            instance_id: instance_id.clone(),
            request_ids: vec!["req-xhigh".into()],
            prompt: "must not run".into(),
        },
    ));
    fail_events.turn_ended("channel", false);
    drop(tx_fail);
    let mut failing_runtime = SwitchAcceptingRuntime {
        reject_effort: true,
        ..Default::default()
    };
    assert!(fail_events.next_input(&mut failing_runtime).await.is_none());

    // 3. Newer user message sitting behind the continuation frame supersedes it (no duplicate turn).
    let (tx_sup, rx_sup) = tokio::sync::mpsc::unbounded_channel();
    let mut sup_events =
        crate::RunLoopEvents::with_termination(rx_sup, &relay, Some("channel"), &agent, false);
    assert!(crate::handle_busy_control_switch_event(
        Some(&relay),
        &effort_switch_event("high"),
        Some("sonnet"),
        Some("low"),
        &mut sup_events.pending,
    ));
    sup_events.pending.push_back(AgentInstanceConnectionEvent::Server(
        AgentInstanceServerMessage::AgentSwitchContinuation {
            channel_id: "channel".into(),
            instance_id: instance_id.clone(),
            request_ids: vec!["req-high".into()],
            prompt: "superseded continuation".into(),
        },
    ));
    tx_sup
        .send(channel_message_event(
            "m-newer",
            "channel",
            "actually check X instead",
        ))
        .unwrap();
    sup_events.turn_ended("channel", false);
    drop(tx_sup);
    let mut sup_runtime = SwitchAcceptingRuntime::default();
    let superseded_next = sup_events.next_input(&mut sup_runtime).await;
    assert!(matches!(
        superseded_next,
        Some(crate::RunLoopInput::Delivery { messages, .. })
            if messages.len() == 1 && messages[0].message_id == "m-newer"
    ));

    // 4. Human-initiated busy switch with NO continuation frame stays idle (no spurious wake).
    let (tx_human, rx_human) = tokio::sync::mpsc::unbounded_channel();
    let mut human_events =
        crate::RunLoopEvents::with_termination(rx_human, &relay, Some("channel"), &agent, false);
    assert!(crate::handle_busy_control_switch_event(
        Some(&relay),
        &effort_switch_event("high"),
        Some("sonnet"),
        Some("low"),
        &mut human_events.pending,
    ));
    human_events.turn_ended("channel", false);
    drop(tx_human);
    assert!(human_events.next_input(&mut SwitchAcceptingRuntime::default()).await.is_none());

    // 5. Immediate idle self-reconfigure accepts only matching request_id continuation and ignores mismatched ids.
    let (tx_idle, rx_idle) = tokio::sync::mpsc::unbounded_channel();
    let mut idle_events =
        crate::RunLoopEvents::with_termination(rx_idle, &relay, Some("channel"), &agent, false);
    idle_events.turn_ended("channel", false);
    tx_idle.send(effort_switch_event("high")).unwrap();
    tx_idle
        .send(AgentInstanceConnectionEvent::Server(
            AgentInstanceServerMessage::AgentSwitchContinuation {
                channel_id: "channel".into(),
                instance_id: instance_id.clone(),
                request_ids: vec!["req-unrelated".into()],
                prompt: "wrong id".into(),
            },
        ))
        .unwrap();
    tx_idle
        .send(AgentInstanceConnectionEvent::Server(
            AgentInstanceServerMessage::AgentSwitchContinuation {
                channel_id: "channel".into(),
                instance_id,
                request_ids: vec!["req-high".into()],
                prompt: "matched idle self-reconfigure".into(),
            },
        ))
        .unwrap();
    drop(tx_idle);
    let idle_next = idle_events.next_input(&mut SwitchAcceptingRuntime::default()).await;
    assert!(matches!(
        idle_next,
        Some(crate::RunLoopInput::Resume { channel_id, prompt })
            if channel_id == "channel" && prompt == "matched idle self-reconfigure"
    ));
}

#[tokio::test]
async fn active_turn_steers_local_control_failure_outcome_immediately_when_live_sync_supported() {
    use std::sync::{Arc, Mutex};
    use xmatrix_cli_core::page_co_write::PageCoWriteEvent;

    struct RecordingInterrupter {
        live_sync: bool,
        parked_questions: bool,
        steered: Arc<Mutex<Vec<String>>>,
        interrupted: Arc<Mutex<bool>>,
    }
    impl crate::ActiveTurnInterrupter for RecordingInterrupter {
        fn can_steer(&self) -> bool {
            self.live_sync
        }
        fn has_parked_questions(&self) -> bool {
            self.parked_questions
        }
        fn supports_live_sync_nudge(&self) -> bool {
            self.live_sync
        }
        async fn answer_question(
            &self,
            _reply: &crate::runtime_harness_questions::QuestionnaireReply,
        ) -> bool {
            false
        }
        async fn cancel_questions_with_reason(&self, _reason: Option<&str>) {}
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
    let mut pending = std::collections::VecDeque::new();
    let mut images = Vec::new();
    let outcome = AgentInstanceConnectionEvent::PageCoWrite(PageCoWriteEvent::Outcome {
        channel_id: "channel".into(),
        prompt: "[Control] Your comment reply action failed: the Hub rejected the action (502 Bad Gateway).".into(),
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
                live_sync,
                parked_questions,
                steered: steered.clone(),
                interrupted: interrupted.clone(),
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
        if expect_consumed {
            assert_eq!(
                steered.lock().unwrap().as_slice(),
                &["[Control] Your comment reply action failed: the Hub rejected the action (502 Bad Gateway)."]
            );
        } else {
            assert!(steered.lock().unwrap().is_empty());
        }
    }
}

#[tokio::test]
async fn handle_active_turn_event_queues_steer_allowed_edits_for_queueing_backends_without_interrupt() {
    use std::sync::{Arc, Mutex};
    use xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent;
    use xmatrix_cli_core::protocol::AgentInstanceServerMessage;

    struct QueueingInterrupter {
        queue_until_turn_end: bool,
        steered: Arc<Mutex<Vec<String>>>,
        interrupted: Arc<Mutex<bool>>,
        questions_cancelled: Arc<Mutex<bool>>,
    }

    impl crate::ActiveTurnInterrupter for QueueingInterrupter {
        fn queues_edit_steer_until_turn_end(&self) -> bool {
            self.queue_until_turn_end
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

    let make_edit = |version: u64, body: &str, steer_allowed: bool| {
        let sender = channel_fixtures::sender(
            Some("user:u1"),
            "user",
            "Daniel",
            "u1",
            "d@example.com",
        );
        let mut message = channel_fixtures::message(
            "block-51",
            "channel",
            Some(51),
            sender,
            body,
            "2026-12-20T19:18:00Z",
        );
        message.entity_version = Some(version);
        message.body_hash = Some("a".repeat(64));
        message.previous_body = Some("prev".into());
        message.edited_at = Some("2026-12-20T19:20:00Z".into());
        AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::ChannelMessageReceived {
            message,
            client_message_id: None,
            ack_required: Some(true),
            interrupt_requested: Some(true),
            steer_allowed: Some(steer_allowed),
            delivery_intent: Some("work".into()),
            prompt: Some(format!("Block block-51 changed v{version}: {body}")),
            wake_entity_version: None,
        })
    };

    let agent = test_serialized_agent("grok");
    let runtime_state = crate::AgentRuntimeStateTracker::new("test");
    let mut pending = std::collections::VecDeque::new();
    let mut images = Vec::new();

    // 1. Queueing-only backend (e.g. Grok): steer_allowed edit is NOT written mid-turn and
    //    does NOT interrupt the running turn, so the caller queues it for coalescing at turn end.
    let steered = Arc::new(Mutex::new(Vec::new()));
    let interrupted = Arc::new(Mutex::new(false));
    let questions_cancelled = Arc::new(Mutex::new(false));
    let consumed = crate::handle_active_turn_event(
        &make_edit(14, "half draft", true),
        &QueueingInterrupter {
            queue_until_turn_end: true,
            steered: steered.clone(),
            interrupted: interrupted.clone(),
            questions_cancelled: questions_cancelled.clone(),
        },
        None,
        Some("channel"),
        &agent,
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
    assert!(!consumed, "queueing backend must leave steer_allowed edits in pending for coalescing");
    assert!(steered.lock().unwrap().is_empty(), "must not flood ACP stdin with queued prompt");
    assert!(!*interrupted.lock().unwrap(), "must not cancel running turn on steer_allowed edit");
    assert!(*questions_cancelled.lock().unwrap(), "parked questions still cancel on human edit");

    // 2. Explicit @mention (steer_allowed: false) still interrupts immediately.
    let steered = Arc::new(Mutex::new(Vec::new()));
    let interrupted = Arc::new(Mutex::new(false));
    let questions_cancelled = Arc::new(Mutex::new(false));
    let consumed = crate::handle_active_turn_event(
        &make_edit(15, "@grok:3 stop and check this", false),
        &QueueingInterrupter {
            queue_until_turn_end: true,
            steered: steered.clone(),
            interrupted: interrupted.clone(),
            questions_cancelled: questions_cancelled.clone(),
        },
        None,
        Some("channel"),
        &agent,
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
    assert!(!consumed);
    assert!(steered.lock().unwrap().is_empty());
    assert!(*interrupted.lock().unwrap(), "explicit @mention must interrupt running turn");

    // 3. Injecting backend (e.g. Antigravity) still steers mid-turn immediately.
    let steered = Arc::new(Mutex::new(Vec::new()));
    let interrupted = Arc::new(Mutex::new(false));
    let questions_cancelled = Arc::new(Mutex::new(false));
    let consumed = crate::handle_active_turn_event(
        &make_edit(16, "updated draft", true),
        &QueueingInterrupter {
            queue_until_turn_end: false,
            steered: steered.clone(),
            interrupted: interrupted.clone(),
            questions_cancelled: questions_cancelled.clone(),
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
    assert!(consumed);
    assert_eq!(steered.lock().unwrap().len(), 1);
    assert!(!*interrupted.lock().unwrap());
}
