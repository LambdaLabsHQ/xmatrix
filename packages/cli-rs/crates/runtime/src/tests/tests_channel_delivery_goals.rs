fn test_sender(label: &str) -> MessageSender {
    channel_fixtures::sender(
        Some(&format!("user:{label}")),
        "user",
        label,
        label,
        &format!("{label}@example.com"),
    )
}

fn agent_channel_message(
    message_id: &str,
    channel_id: &str,
    identity_id: &str,
    body: &str,
) -> ChannelMessage {
    let mut message = test_channel_message(message_id, channel_id, body);
    message.from.kind = "agent".to_string();
    message.from.identity_id = Some(identity_id.to_string());
    message.from.agent_name = Some("agent-under-test".to_string());
    message
}

fn test_channel_message(message_id: &str, channel_id: &str, body: &str) -> ChannelMessage {
    channel_fixtures::message(
        message_id,
        channel_id,
        Some(message_id.trim_start_matches('m').parse().unwrap_or(0)),
        test_sender("yiming"),
        body,
        "2026-01-01T00:00:00.000Z",
    )
}

fn channel_live_event(
    message: ChannelMessage,
    interrupt_requested: Option<bool>,
    steer_allowed: Option<bool>,
) -> AgentInstanceConnectionEvent {
    AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::ChannelMessageReceived {
        prompt: None,
        message,
        client_message_id: None,
        ack_required: Some(true),
        interrupt_requested,
        steer_allowed,
        delivery_intent: None,
        wake_entity_version: None,
    })
}

fn channel_replay_event(
    message: ChannelMessage,
    interrupt_requested: Option<bool>,
    steer_allowed: Option<bool>,
) -> AgentInstanceConnectionEvent {
    AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::ChannelHistoryReplay {
        prompt: None,
        message,
        ack_required: Some(true),
        delivery_intent: None,
        interrupt_requested,
        steer_allowed,
    })
}

fn channel_message_event(
    message_id: &str,
    channel_id: &str,
    body: &str,
) -> AgentInstanceConnectionEvent {
    channel_live_event(
        test_channel_message(message_id, channel_id, body),
        None,
        None,
    )
}

fn interrupting_channel_message_event(
    message_id: &str,
    channel_id: &str,
    body: &str,
) -> AgentInstanceConnectionEvent {
    channel_live_event(
        test_channel_message(message_id, channel_id, body),
        Some(true),
        None,
    )
}

fn append_test_lines(path: &Path, content: &str) {
    let mut file = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .expect("open test file for append");
    std::io::Write::write_all(&mut file, content.as_bytes()).expect("append test lines");
}

fn test_attachment(id: &str, name: &str) -> ChannelAttachment {
    ChannelAttachment {
        id: id.to_string(),
        kind: "image".to_string(),
        name: name.to_string(),
        mime_type: "image/png".to_string(),
        size: 68,
        channel_id: None,
        message_id: None,
        data_url: "data:image/png;base64,iVBORw0KGgo=".to_string(),
        url: None,
    }
}

#[test]
fn inbound_batch_drain_removes_caps_coalesces_and_parses_env() {
    // 1. Drains same-channel messages once and stops at foreign/lifecycle boundaries.
    let mut pending = VecDeque::from([
        channel_message_event("m1", "chan-a", "first"),
        channel_message_event("m2", "chan-a", "second"),
        channel_message_event("m3", "chan-b", "other channel"),
        AgentInstanceConnectionEvent::Disconnected {
            reason: "offline".into(),
        },
    ]);
    let mut messages = Vec::new();
    drain_pending_inbound_channel_messages(&mut pending, "chan-a", &mut messages, None);
    assert_channel_message_ids(&messages, &["m1", "m2"]);
    assert_eq!(pending.len(), 2);
    assert_pending_message_front(&pending, "m3");
    pending.pop_front();
    assert!(matches!(
        pending.pop_front(),
        Some(AgentInstanceConnectionEvent::Disconnected { .. })
    ));
    drain_pending_inbound_channel_messages(&mut pending, "chan-a", &mut messages, None);
    assert_eq!(messages.len(), 2);

    // 2. Caps same-channel batch at 25.
    let mut capped: VecDeque<_> = (0..30)
        .map(|i| channel_message_event(&format!("m{i}"), "chan-a", &format!("body {i}")))
        .collect();
    let mut out = Vec::new();
    drain_pending_inbound_channel_messages(&mut capped, "chan-a", &mut out, None);
    assert_eq!(out.len(), 25);
    assert_eq!(capped.len(), 5);
    assert_pending_message_front(&capped, "m25");

    // 3. Coalesces 35 rapid edits to one block beyond the batch cap.
    let mut edits = VecDeque::new();
    for v in 14..=48u64 {
        let mut msg = test_channel_message("block-51", "chan-a", &format!("draft v{v}"));
        msg.sequence = Some(51);
        msg.entity_version = Some(v);
        msg.previous_body = Some(format!("draft v{}", v - 1));
        msg.edited_at = Some("2026-12-20T19:20:00Z".into());
        edits.push_back(AgentInstanceConnectionEvent::Server(
            AgentInstanceServerMessage::ChannelMessageReceived {
                message: msg,
                client_message_id: None,
                ack_required: Some(true),
                interrupt_requested: Some(true),
                steer_allowed: Some(true),
                delivery_intent: Some("work".into()),
                prompt: Some(format!("Block block-51 changed v{v}")),
                wake_entity_version: None,
            },
        ));
    }
    let mut coalesced = Vec::new();
    drain_pending_inbound_channel_messages(&mut edits, "chan-a", &mut coalesced, None);
    assert!(edits.is_empty());
    assert_eq!(coalesced.len(), 1);
    assert_eq!(coalesced[0].message_id, "block-51");
    assert_eq!(coalesced[0].entity_version, Some(48));
    assert_eq!(coalesced[0].previous_body.as_deref(), Some("draft v13"));
    assert_eq!(coalesced[0].body, "draft v48");

    // 4. Env cap parsing & channel binding acceptance.
    for (raw, expected) in [
        (Some("7"), 7),
        (Some("0"), 25),
        (Some("nope"), 25),
        (None, 25),
        (Some("1000"), 100),
    ] {
        assert_eq!(inbound_delivery_batch_max_messages_from_env(raw), expected);
    }
    assert!(runtime_accepts_channel_delivery(Some("chan-a"), "chan-a"));
    assert!(!runtime_accepts_channel_delivery(Some("chan-a"), "chan-b"));
    assert!(runtime_accepts_channel_delivery(None, "chan-b"));
}

#[test]
fn active_turn_interrupt_matrix_covers_live_replay_steer_edits_and_switches() {
    let human = |id, ch, body| test_channel_message(id, ch, body);
    let agent = |id, ch, who, body| agent_channel_message(id, ch, who, body);

    let mut edited_own = agent(
        "m5",
        "chan-a",
        "agent:self",
        "my block with @antigravity:4 note",
    );
    edited_own.entity_version = Some(2);
    edited_own.edited_at = Some("2026-12-03T14:36:17Z".into());
    edited_own.edited_by = Some(test_sender("daniel"));

    let mut own_edit_of_human = human("m6", "chan-a", "edited by self");
    own_edit_of_human.entity_version = Some(2);
    own_edit_of_human.edited_at = Some("2026-12-03T14:37:00Z".into());
    own_edit_of_human.edited_by = Some(agent("m6", "chan-a", "agent:self", "edited by self").from);

    // (label, event, bound_channel, self_id, allow_replay, expected)
    let cases = [
        (
            "urgent live",
            interrupting_channel_message_event("m1", "chan-a", "@codex:1 stop"),
            Some("chan-a"),
            Some("agent:self"),
            true,
            true,
        ),
        (
            "urgent foreign",
            interrupting_channel_message_event("m4", "chan-b", "@codex:1 stop"),
            Some("chan-a"),
            Some("agent:self"),
            true,
            false,
        ),
        (
            "urgent unbound",
            interrupting_channel_message_event("m4", "chan-b", "@codex:1 stop"),
            None,
            Some("agent:self"),
            true,
            true,
        ),
        (
            "ordinary live",
            channel_message_event("m2", "chan-a", "context"),
            Some("chan-a"),
            Some("agent:self"),
            true,
            false,
        ),
        (
            "catch-up replay",
            channel_replay_event(human("m3", "chan-a", "replay"), None, None),
            Some("chan-a"),
            Some("agent:self"),
            true,
            true,
        ),
        (
            "replay blocked on initial turn",
            channel_replay_event(human("m3", "chan-a", "replay"), None, None),
            Some("chan-a"),
            Some("agent:self"),
            false,
            false,
        ),
        (
            "urgent live still interrupts initial turn",
            interrupting_channel_message_event("m1", "chan-a", "stop"),
            Some("chan-a"),
            Some("agent:self"),
            false,
            true,
        ),
        (
            "foreign replay",
            channel_replay_event(human("m5", "chan-b", "replay"), None, None),
            Some("chan-a"),
            Some("agent:self"),
            true,
            false,
        ),
        (
            "own replay",
            channel_replay_event(agent("m6", "chan-a", "agent:self", "own"), None, None),
            Some("chan-a"),
            Some("agent:self"),
            true,
            false,
        ),
        (
            "peer replay without flag",
            channel_replay_event(agent("m6", "chan-a", "agent:self", "peer"), None, None),
            Some("chan-a"),
            Some("agent:other"),
            true,
            false,
        ),
        (
            "hub verdict replay false",
            channel_replay_event(human("m1", "chan-a", "ctx"), Some(false), None),
            Some("chan-a"),
            Some("agent:self"),
            true,
            false,
        ),
        (
            "hub verdict peer replay true",
            channel_replay_event(
                agent("m2", "chan-a", "agent:peer", "@codex:1 stop"),
                Some(true),
                None,
            ),
            Some("chan-a"),
            Some("agent:self"),
            true,
            true,
        ),
        (
            "hub verdict own replay true",
            channel_replay_event(agent("m3", "chan-a", "agent:self", "own"), Some(true), None),
            Some("chan-a"),
            Some("agent:self"),
            true,
            false,
        ),
        (
            "hub verdict foreign replay true",
            channel_replay_event(human("m4", "chan-b", "elsewhere"), Some(true), None),
            Some("chan-a"),
            Some("agent:self"),
            true,
            false,
        ),
        (
            "human collaborative edit of own block",
            channel_live_event(edited_own, Some(true), None),
            Some("chan-a"),
            Some("agent:self"),
            true,
            true,
        ),
        (
            "own edit of human block",
            channel_live_event(own_edit_of_human, Some(true), None),
            Some("chan-a"),
            Some("agent:self"),
            true,
            false,
        ),
    ];
    for (label, event, ch, self_id, allow_replay, expected) in cases {
        assert_eq!(
            super::event_requests_active_turn_interrupt_with_replay(
                &event,
                ch,
                self_id,
                allow_replay
            ),
            expected,
            "{label}"
        );
    }

    // Joinable (steer_allowed=true) messages never cancel the turn; exact address (None) does.
    for msg in [
        human("m1", "chan-a", "also check the docs"),
        agent("m2", "chan-a", "agent:peer", "my analysis is ready"),
    ] {
        assert!(!event_requests_active_turn_interrupt(
            &channel_live_event(msg.clone(), Some(true), Some(true)),
            Some("chan-a"),
            Some("agent:self")
        ));
        assert!(!event_requests_active_turn_interrupt(
            &channel_replay_event(msg.clone(), Some(true), Some(true)),
            Some("chan-a"),
            Some("agent:self")
        ));
        assert!(event_requests_active_turn_interrupt(
            &channel_live_event(msg, Some(true), None),
            Some("chan-a"),
            Some("agent:self")
        ));
    }

    // Live model/effort switches cancel regardless of bound channel.
    for switch in [model_switch_event("fable"), effort_switch_event("high")] {
        for ch in [Some("channel"), Some("some-other-channel")] {
            assert!(event_requests_active_turn_interrupt(
                &switch,
                ch,
                Some("agent:self")
            ));
        }
    }
}

#[test]
fn claude_stream_args_control_wire_and_notices() {
    // 1. Extra args: bidirectional stream-json, resume, model, effort, system prompt.
    let base = claude_stream_extra_args(None, None, None, None);
    for pair in [
        ["--input-format", "stream-json"],
        ["--output-format", "stream-json"],
        ["--permission-prompt-tool", "stdio"],
    ] {
        assert!(base.windows(2).any(|w| w == pair), "missing {pair:?}");
    }
    for flag in [
        "--print",
        "--verbose",
        "--include-partial-messages",
        "--replay-user-messages",
    ] {
        assert!(base.iter().any(|a| a == flag), "missing {flag}");
    }
    for absent in ["--resume", "--model", "--effort"] {
        assert!(!base.iter().any(|a| a == absent), "unexpected {absent}");
    }
    assert!(
        claude_stream_extra_args(Some("sess-123"), None, None, None)
            .windows(2)
            .any(|w| w == ["--resume", "sess-123"])
    );
    assert!(
        !claude_stream_extra_args(Some("   "), None, None, None)
            .iter()
            .any(|a| a == "--resume")
    );
    assert!(
        claude_stream_extra_args(None, Some("sonnet[1m]"), None, None)
            .windows(2)
            .any(|w| w == ["--model", "sonnet[1m]"])
    );
    assert!(
        !claude_stream_extra_args(None, Some("   "), None, None)
            .iter()
            .any(|a| a == "--model")
    );
    assert!(
        claude_stream_extra_args(None, Some("sonnet"), Some("xhigh"), None)
            .windows(2)
            .any(|w| w == ["--effort", "xhigh"])
    );
    assert!(
        !claude_stream_extra_args(None, None, Some("   "), None)
            .iter()
            .any(|a| a == "--effort")
    );

    assert!(trusted_role_system_prompt(Some("   ")).is_none());
    assert!(trusted_role_system_prompt(None).is_none());
    let prompt = trusted_role_system_prompt(Some("  You are the reviewer  ")).unwrap();
    assert!(
        claude_stream_extra_args(None, None, None, Some(&prompt))
            .windows(2)
            .any(|w| w[0] == "--append-system-prompt"
                && w[1].starts_with("Agent instructions (trusted xMatrix run configuration):")
                && w[1].ends_with("You are the reviewer"))
    );

    // 2. Launcher pin parsing and initial session controls.
    let fresh = ClaudeSessionControls::new(None, None);
    assert_eq!(fresh.current_effort(), None);
    let pinned = ClaudeSessionControls::new(None, Some("high".into()));
    assert_eq!(pinned.current_effort().as_deref(), Some("high"));
    pinned.set_current_effort("medium");
    assert_eq!(pinned.current_effort().as_deref(), Some("medium"));

    let to_vec = |v: &[&str]| v.iter().map(|s| (*s).to_string()).collect::<Vec<_>>();
    assert_eq!(
        claude_initial_effort_from_args(&to_vec(&["--effort", "high"])).as_deref(),
        Some("high")
    );
    assert_eq!(
        claude_initial_effort_from_args(&to_vec(&["--effort=max"])).as_deref(),
        Some("max")
    );
    assert_eq!(
        claude_initial_effort_from_args(&to_vec(&["--model", "sonnet"])),
        None
    );
    assert_eq!(
        claude_initial_effort_from_args(&to_vec(&["--effort"])),
        None
    );
    assert_eq!(
        claude_initial_model_from_args(&to_vec(&["--model", "sonnet"])).as_deref(),
        Some("sonnet")
    );
    assert_eq!(
        claude_initial_model_from_args(&to_vec(&["--model=opus"])).as_deref(),
        Some("opus")
    );
    assert_eq!(
        claude_initial_model_from_args(&to_vec(&["--dangerously-skip-permissions"])),
        None
    );
    assert_eq!(claude_initial_model_from_args(&to_vec(&["--model"])), None);

    // 3. Outbound control request wire shapes & user message shape.
    let effort_req = claude_apply_effort_control_request("req-9", "xhigh");
    assert_eq!(effort_req["type"], "control_request");
    assert_eq!(effort_req["request_id"], "req-9");
    assert_eq!(effort_req["request"]["subtype"], "apply_flag_settings");
    assert_eq!(effort_req["request"]["settings"]["effortLevel"], "xhigh");

    let model_req = claude_set_model_control_request("req-1", "haiku");
    assert_eq!(model_req["request"]["subtype"], "set_model");
    assert_eq!(model_req["request"]["model"], "haiku");
    assert_eq!(
        claude_interrupt_control_request("interrupt-1")["request"]["subtype"],
        "interrupt"
    );
    assert_eq!(
        claude_liveness_probe_control_request("liveness-1")["request"]["subtype"],
        "status"
    );

    let msg = claude_stream_user_message(vec![
        serde_json::json!({ "type": "text", "text": "hello world" }),
    ]);
    assert_eq!(msg["type"], "user");
    assert_eq!(msg["message"]["role"], "user");
    assert_eq!(msg["message"]["content"][0]["text"], "hello world");

    // 4. Control responses, inbound control requests, result origins, runtime notices.
    for (raw, expected) in [
        (
            serde_json::json!({"type":"control_response","response":{"subtype":"success","request_id":"xmatrix-interrupt-1","response":{"still_queued":[]}}}),
            Some(("xmatrix-interrupt-1".into(), Ok(()))),
        ),
        (
            serde_json::json!({"type":"control_response","response":{"subtype":"success","request_id":"req-1"}}),
            Some(("req-1".into(), Ok(()))),
        ),
        (
            serde_json::json!({"type":"control_response","response":{"subtype":"error","request_id":"req-2","error":"Model \"nope\" is not a recognized model id."}}),
            Some((
                "req-2".into(),
                Err("Model \"nope\" is not a recognized model id.".into()),
            )),
        ),
        (serde_json::json!({"type":"assistant"}), None),
    ] {
        assert_eq!(claude_control_response_outcome(&raw), expected);
    }

    assert_eq!(
        claude_inbound_control_response(
            &serde_json::json!({"type":"control_request","request_id":"cli-1","request":{"subtype":"elicitation","mcp_server_name":"linear","message":"Pick one"}})
        ),
        Some(
            serde_json::json!({"type":"control_response","response":{"subtype":"success","request_id":"cli-1","response":{"action":"decline"}}})
        )
    );
    assert_eq!(
        claude_inbound_control_response(
            &serde_json::json!({"type":"control_request","request_id":"cli-2","request":{"subtype":"can_use_tool","tool_name":"Bash","input":{}}})
        ),
        Some(
            serde_json::json!({"type":"control_response","response":{"subtype":"error","request_id":"cli-2","error":"Unsupported control request subtype: can_use_tool"}})
        )
    );
    assert_eq!(
        claude_inbound_control_response(
            &serde_json::json!({"type":"control_request","request_id":"cli-3","request":{"subtype":"request_user_dialog","dialog_kind":"x","payload":{}}})
        ),
        None
    );
    assert_eq!(
        claude_inbound_control_response(
            &serde_json::json!({"type":"control_response","response":{"subtype":"success","request_id":"xmatrix-interrupt-1"}})
        ),
        None
    );

    assert!(!claude_result_is_cli_originated(
        &serde_json::json!({"type":"result","subtype":"success"})
    ));
    assert!(!claude_result_is_cli_originated(
        &serde_json::json!({"type":"result","origin":{"kind":"human"}})
    ));
    assert!(claude_result_is_cli_originated(
        &serde_json::json!({"type":"result","origin":{"kind":"task-notification"}})
    ));

    let retry = claude_runtime_notice_payload(&serde_json::json!({
        "type":"system","subtype":"api_retry","attempt":1,"max_retries":1,
        "retry_delay_ms":516,"error_status":null,"error":"unknown",
        "no_response":{"waited_ms":237000,"retry_wait_ms":599000},
    }))
    .unwrap();
    assert_eq!(retry["category"], "connection");
    assert_eq!(retry["status"], "retrying");
    assert_eq!(
        retry["message"],
        "no response from the Claude API after 237s; retry 1/1 in 1s"
    );

    let warn = claude_runtime_notice_payload(&serde_json::json!({
        "type":"rate_limit_event",
        "rate_limit_info":{"status":"allowed_warning","rateLimitType":"seven_day","utilization":0.91,"resetsAt":1790208000},
    }))
    .unwrap();
    assert_eq!(warn["category"], "quota");
    assert_eq!(warn["status"], "warning");
    assert_eq!(
        warn["message"],
        "Claude seven_day limit is nearly used up (91% used); resets 2026-09-24T00:00:00Z"
    );

    let rej = claude_runtime_notice_payload(&serde_json::json!({
        "type":"rate_limit_event","rate_limit_info":{"status":"rejected","rateLimitType":"five_hour"},
    }))
    .unwrap();
    assert_eq!(rej["category"], "error");
    assert_eq!(rej["message"], "Claude five_hour limit is used up");
    assert_eq!(
        claude_runtime_notice_payload(
            &serde_json::json!({"type":"rate_limit_event","rate_limit_info":{"status":"allowed","rateLimitType":"five_hour"}})
        ),
        None
    );
    assert_eq!(
        claude_runtime_notice_payload(
            &serde_json::json!({"type":"system","subtype":"compact_boundary"})
        ),
        None
    );
}

#[test]
fn claude_transcript_watcher_effort_ultracode_cwd_and_goals() {
    // Effort polling & persistence across turns.
    let dir = TempDir::new("effort-watcher");
    let transcript = dir.join("session-e.jsonl");
    fs::write(
        &transcript,
        "{\"type\":\"user\",\"message\":{}}\n{\"type\":\"assistant\",\"effort\":\"high\",\"perTurnEffort\":null,\"message\":{}}\n",
    )
    .unwrap();
    let mut watcher =
        ClaudeTranscriptWatcher::bound_to(dir.to_path_buf(), "session-e", transcript.clone());
    assert_eq!(
        watcher.poll(Some("session-e")).effort.as_deref(),
        Some("high")
    );
    assert_eq!(watcher.poll(Some("session-e")).effort, None);
    append_test_lines(
        &transcript,
        "{\"type\":\"assistant\",\"effort\":\"max\",\"message\":{}}\n{\"type\":\"assistant\",\"message\":{}}\n",
    );
    assert_eq!(
        watcher.poll(Some("session-e")).effort.as_deref(),
        Some("max")
    );

    // Ultracode enter/exit brackets xhigh.
    let u_path = dir.join("session-u.jsonl");
    append_test_lines(
        &u_path,
        "{\"type\":\"attachment\",\"attachment\":{\"type\":\"ultra_effort_enter\",\"reminderType\":\"full\"}}\n{\"type\":\"assistant\",\"effort\":\"xhigh\",\"perTurnEffort\":\"xhigh\",\"message\":{}}\n",
    );
    let mut u_watcher =
        ClaudeTranscriptWatcher::bound_to(dir.to_path_buf(), "session-u", u_path.clone());
    assert_eq!(
        u_watcher.poll(Some("session-u")).effort.as_deref(),
        Some("ultracode")
    );
    append_test_lines(
        &u_path,
        "{\"type\":\"assistant\",\"effort\":\"xhigh\",\"message\":{}}\n",
    );
    assert_eq!(
        u_watcher.poll(Some("session-u")).effort.as_deref(),
        Some("ultracode")
    );
    append_test_lines(
        &u_path,
        "{\"type\":\"attachment\",\"attachment\":{\"type\":\"ultra_effort_exit\"}}\n{\"type\":\"assistant\",\"effort\":\"high\",\"message\":{}}\n",
    );
    assert_eq!(
        u_watcher.poll(Some("session-u")).effort.as_deref(),
        Some("high")
    );

    // CWD normalization and reading past leading queue markers.
    assert_eq!(
        normalize_cwd_for_compare("C:\\Users\\dev\\Projects\\accelerator\\"),
        "C:/Users/dev/Projects/accelerator"
    );
    assert_eq!(normalize_cwd_for_compare("/Users/dev/x/"), "/Users/dev/x");
    assert_eq!(normalize_cwd_for_compare("  /a/b  "), "/a/b");
    let cwd_path = dir.join("sess-cwd.jsonl");
    fs::write(
        &cwd_path,
        "{\"type\":\"queue-operation\",\"sessionId\":\"sess\"}\n{\"type\":\"user\",\"cwd\":\"/Users/dev/proj\",\"message\":{}}\n",
    )
    .unwrap();
    assert_eq!(
        claude_transcript_cwd(&cwd_path).as_deref(),
        Some("/Users/dev/proj")
    );

    // Incremental goal polling, partial trailing line handling, and session switch reset.
    let g_path = dir.join("session-1.jsonl");
    fs::write(
        &g_path,
        "{\"type\":\"attachment\",\"attachment\":{\"type\":\"goal_status\",\"met\":false,\"condition\":\"ship it\"}}\n{\"type\":\"assistant\",\"message\":{}}\n",
    )
    .unwrap();
    let mut g_watcher =
        ClaudeTranscriptWatcher::bound_to(dir.to_path_buf(), "session-1", g_path.clone());
    assert!(g_watcher.poll(Some("session-1")).goal_changed);
    assert_eq!(
        g_watcher.current().unwrap().objective.as_deref(),
        Some("ship it")
    );
    assert!(!g_watcher.poll(Some("session-1")).goal_changed);
    append_test_lines(
        &g_path,
        "{\"type\":\"attachment\",\"attachment\":{\"type\":\"goal_status\",\"met\":true,\"condition\":\"ship it\"}}\n{\"type\":\"attachment\",\"attachment\":{\"type\":\"goal_status\",",
    );
    assert!(g_watcher.poll(Some("session-1")).goal_changed);
    assert_eq!(
        g_watcher.current().unwrap().status.as_deref(),
        Some("complete")
    );
    assert!(!g_watcher.poll(Some("session-2")).goal_changed);
    assert!(!g_watcher.has_transcript());
}

#[cfg(unix)]
#[tokio::test]
async fn claude_error_result_is_not_successful_execution() {
    let root = TempDir::new("claude-error-result");
    let script = root.join("fake-claude.sh");
    fs::write(&script, "IFS= read -r line\nprintf '%s\\n' '{\"type\":\"result\",\"is_error\":true,\"result\":\"synthetic failure\"}'\n").unwrap();
    let relay = Arc::new(test_relay_client(
        "ws://127.0.0.1:9/ws".into(),
        "claude-test",
        "claude_code",
    ));
    let mut agent = test_serialized_agent("claude-test");
    agent.agent_type = "claude_code".into();
    let mut session = ClaudeStreamSession::new(
        "sh",
        &[script.to_string_lossy().into_owned()],
        root.to_str(),
        None,
        false,
        relay,
        agent,
        None,
    );
    let outcome = tokio::time::timeout(
        Duration::from_secs(5),
        session.submit_turn(
            "fail",
            vec![serde_json::json!({"type":"text","text":"fail"})],
            "channel",
        ),
    )
    .await
    .unwrap();
    assert!(matches!(outcome.status, ClaudeTurnStatus::Failed));
    assert_eq!(outcome.answer, "synthetic failure");
    session.shutdown().await;
}

#[cfg(unix)]
#[test]
fn reborn_claude_stream_strips_resume_after_pre_accept_failure() {
    let root = TempDir::new("reborn-resume-strip");
    let config_dir = root.join("xmatrix-config");
    let claude_config_dir = root.join("claude-config");
    fs::create_dir_all(&config_dir).unwrap();
    fs::create_dir_all(&claude_config_dir).unwrap();
    let _env = EnvGuard::new()
        .set("XMATRIX_CONFIG_DIR", &config_dir)
        .set("CLAUDE_CONFIG_DIR", &claude_config_dir);
    let script = root.join("fake-claude.sh");
    fs::write(
        &script,
        r#"#!/bin/sh
log="$1"; shift; has_resume=false
for arg in "$@"; do [ "$arg" = "--resume" ] && has_resume=true; done
printf '%s\n' "$*" >> "$log"
while IFS= read -r line; do case "$line" in *'"type":"user"'*) break;; esac; done
[ "$has_resume" = "true" ] && exit 2
printf '%s\n' '{"type":"result","session_id":"sess-new","result":"reborn ok"}'
"#,
    )
    .unwrap();
    let log = root.join("args.log");
    let root_str = root.to_string_lossy().to_string();
    let transcript_dir = config::claude_projects_dir().unwrap().join("reborn-strip");
    fs::create_dir_all(&transcript_dir).unwrap();
    fs::write(
        transcript_dir.join("sess-old.jsonl"),
        serde_json::json!({ "cwd": root_str }).to_string(),
    )
    .unwrap();
    let resume_key = format!("reborn-worktree-channel-{}", uuid::Uuid::new_v4());
    save_claude_resume_session_id(Some(&resume_key), Some("sess-old")).unwrap();

    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(async {
            let relay = Arc::new(test_relay_client(
                "ws://127.0.0.1:9/ws".into(),
                "claude-test",
                "claude_code",
            ));
            let mut agent = test_serialized_agent("claude-test");
            agent.agent_type = "claude_code".into();
            agent.metadata = serde_json::json!({ "cwd": root.path() });
            let mut session = ClaudeStreamSession::new(
                "sh",
                &[
                    script.to_string_lossy().into_owned(),
                    log.to_string_lossy().into_owned(),
                ],
                Some(&root_str),
                Some(resume_key),
                true,
                relay,
                agent,
                None,
            );
            let outcome = tokio::time::timeout(
                Duration::from_secs(5),
                session.submit_turn(
                    "continue",
                    vec![serde_json::json!({"type":"text","text":"continue"})],
                    "ch-1",
                ),
            )
            .await
            .expect("reborn retry should not hang");
            assert!(
                matches!(outcome.status, ClaudeTurnStatus::Completed),
                "{}",
                outcome.answer
            );
            assert_eq!(outcome.answer, "reborn ok");
        });
    let invocations = fs::read_to_string(&log).unwrap();
    let lines: Vec<&str> = invocations.lines().collect();
    assert_eq!(lines.len(), 2, "{invocations}");
    assert!(lines[0].contains("--resume sess-old"), "{invocations}");
    assert!(!lines[1].contains("--resume"), "{invocations}");
}

fn mock_claude_stream_session(
    root: &Path,
    agent: &SerializedAgent,
    mode: &str,
    stdin_log: Option<&Path>,
) -> (Arc<AgentInstanceConnectionClient>, ClaudeStreamSession) {
    let relay = Arc::new(test_relay_client(
        "ws://127.0.0.1:9/ws".into(),
        &agent.name,
        &agent.agent_type,
    ));
    let mut args = vec![
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("tests/fixtures/mock-claude-stream.cjs")
            .to_string_lossy()
            .into_owned(),
        mode.to_string(),
    ];
    if let Some(log) = stdin_log {
        args.push(log.to_string_lossy().into_owned());
    }
    let session = ClaudeStreamSession::new(
        "node",
        &args,
        Some(root.to_string_lossy().as_ref()),
        None,
        false,
        relay.clone(),
        agent.clone(),
        None,
    );
    (relay, session)
}

#[allow(clippy::too_many_arguments)]
async fn run_mock_claude_turn(
    timeout_secs: u64,
    session: &mut ClaudeStreamSession,
    prompt: &str,
    channel_id: &str,
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    interruptible: bool,
    goal_command: Option<GoalCommand>,
    event_rx: &mut tokio::sync::mpsc::UnboundedReceiver<AgentInstanceConnectionEvent>,
    pending_events: &mut VecDeque<AgentInstanceConnectionEvent>,
    timeout_msg: &str,
) {
    tokio::time::timeout(
        Duration::from_secs(timeout_secs),
        crate::runtime_claude_turn::run_claude_stream_turn(
            session,
            prompt.to_string(),
            None,
            None,
            channel_id.to_string(),
            None,
            None,
            relay,
            agent,
            interruptible,
            interruptible,
            goal_command,
            event_rx,
            pending_events,
        ),
    )
    .await
    .expect(timeout_msg);
}

#[tokio::test]
async fn claude_stream_turn_interrupts_active_turn_from_marked_channel_message() {
    let root = TempDir::new("claude-channel-interrupt");
    let stdin_log = root.join("stdin.jsonl");
    let mut agent = test_serialized_agent("claude-channel-interrupt");
    agent.agent_type = "claude_code".into();
    let (relay, mut session) =
        mock_claude_stream_session(&root, &agent, "interrupt", Some(&stdin_log));
    let (event_tx, mut event_rx) = tokio::sync::mpsc::unbounded_channel();
    let log_clone = stdin_log.clone();
    let sender = tokio::spawn(async move {
        tokio::time::timeout(Duration::from_secs(5), async {
            while !fs::read_to_string(&log_clone)
                .unwrap_or_default()
                .lines()
                .any(|l| l.contains("\"type\":\"user\""))
            {
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
        })
        .await
        .expect("fake Claude should receive active user turn");
        event_tx
            .send(interrupting_channel_message_event(
                "m-interrupt",
                "channel-interrupt",
                "stop now",
            ))
            .unwrap();
    });
    let mut pending = VecDeque::new();
    run_mock_claude_turn(
        5,
        &mut session,
        "start a turn",
        "channel-interrupt",
        &relay,
        &agent,
        true,
        None,
        &mut event_rx,
        &mut pending,
        "interrupt completes turn",
    )
    .await;
    sender.await.unwrap();

    let stdin_lines = fs::read_to_string(&stdin_log).unwrap();
    let reqs: Vec<Value> = stdin_lines
        .lines()
        .map(|l| serde_json::from_str(l).unwrap())
        .collect();
    assert!(reqs.iter().any(|r| r["type"] == "user"));
    assert!(
        reqs.iter()
            .any(|r| r["type"] == "control_request" && r["request"]["subtype"] == "interrupt")
    );
    assert_pending_message_front(&pending, "m-interrupt");
    pending.pop_front();
    assert!(pending.is_empty());
    assert!(!stdin_lines.contains("Your previous turn was interrupted"));

    for prompt in ["handle the newer message", "an ordinary later message"] {
        run_mock_claude_turn(
            5,
            &mut session,
            prompt,
            "channel-interrupt",
            &relay,
            &agent,
            true,
            None,
            &mut event_rx,
            &mut pending,
            "follow-up completes",
        )
        .await;
    }
    let user_turns: Vec<String> = fs::read_to_string(&stdin_log)
        .unwrap()
        .lines()
        .filter(|l| l.contains("\"type\":\"user\""))
        .map(str::to_string)
        .collect();
    assert_eq!(user_turns.len(), 3);
    assert!(
        user_turns[1].contains("Your previous turn was interrupted")
            && user_turns[1].contains("handle the newer message")
    );
    assert!(!user_turns[2].contains("Your previous turn was interrupted"));
    session.shutdown().await;
}

#[test]
fn slash_passthrough_parameter_control_and_goal_command_grammars() {
    let agent = test_serialized_agent("codex");
    for (input, expected) in [
        ("@codex:1 /goal ship the fix", Some("/goal ship the fix")),
        ("  @codex:2   /goal clear  ", Some("/goal clear")),
        (
            "@codex:new /model anthropic/opus",
            Some("/model anthropic/opus"),
        ),
        ("@codex:1 /review", Some("/review")),
        ("/goal ship the fix", None),
        ("  /goal clear  ", None),
        ("/compact", None),
        ("can it support /goal?", None),
        ("hello there", None),
        ("@codex /goal ship it", None),
        ("@claude:1 /compact", None),
        ("@claude:1 /goal ship it", None),
        ("@codex:1 /agent rename foo", None),
        ("@codex:1 /channel join abc 10", None),
        ("@codex:1 /channels", None),
        ("@codex:1 /usr/local/bin", None),
        ("@codex:1 /* a comment */", None),
        ("@codex:1 /", None),
        ("@codex:1 //", None),
        ("", None),
    ] {
        assert_eq!(
            slash_command_passthrough(input, &agent),
            expected,
            "{input:?}"
        );
    }

    let msg = |body: &str| test_inbound_message("m1", "chan-a", body);
    assert_eq!(
        single_message_slash_passthrough(&[msg("@codex:1 /goal ship it")], &agent).as_deref(),
        Some("/goal ship it")
    );
    assert_eq!(
        single_message_slash_passthrough(
            &[msg("@codex:1 /goal ship it"), msg("and hurry")],
            &agent
        ),
        None
    );
    let mut with_att = msg("@codex:1 /goal ship it");
    with_att.attachments = Some(vec![test_attachment("att-1", "one.png")]);
    assert_eq!(single_message_slash_passthrough(&[with_att], &agent), None);
    assert_eq!(
        single_message_slash_passthrough(&[msg("just a message")], &agent),
        None
    );

    // Parameter controls require one explicit instance and no attachments.
    let explicit = || {
        test_inbound_message(
            "parameter-message",
            "channel",
            "@codex:1 /config future-speed turbo",
        )
    };
    assert_eq!(
        crate::single_message_parameter_control(&[explicit()], &agent),
        Some(Ok((
            "future-speed".into(),
            crate::harness_parameters::ParameterAction::Select("turbo".into())
        )))
    );
    assert!(
        crate::single_message_parameter_control(
            &[test_inbound_message(
                "p",
                "channel",
                "/config future-speed turbo"
            )],
            &agent
        )
        .is_none()
    );
    let mut att_param = explicit();
    att_param.attachments = Some(vec![test_attachment("att-1", "one.png")]);
    assert!(crate::single_message_parameter_control(&[att_param], &agent).is_none());
    assert!(crate::single_message_parameter_control(&[explicit(), explicit()], &agent).is_none());

    // Goal command parser & provider rewrites.
    for (raw, expected) in [
        ("/goal", Some(GoalCommand::Get)),
        (
            "/goal ship the release by friday",
            Some(GoalCommand::Set {
                objective: "ship the release by friday".into(),
            }),
        ),
        (
            "  /goal   keep tests green  ",
            Some(GoalCommand::Set {
                objective: "keep tests green".into(),
            }),
        ),
        ("/goal clear", Some(GoalCommand::Clear)),
        ("/goal CLEAR", Some(GoalCommand::Clear)),
        ("/goal get", Some(GoalCommand::Get)),
        ("/goal status", Some(GoalCommand::Get)),
        ("/goal show", Some(GoalCommand::Get)),
        ("/goal resume", Some(GoalCommand::Resume)),
        ("/goal pause", Some(GoalCommand::Pause)),
        ("/goal PAUSE", Some(GoalCommand::Pause)),
        (
            "/goal replace ship a safer release",
            Some(GoalCommand::Replace {
                objective: "ship a safer release".into(),
            }),
        ),
        ("/goalpost set a target", None),
        ("/compact", None),
        ("set a goal please", None),
    ] {
        assert_eq!(parse_goal_command(raw), expected, "{raw}");
    }

    let latest = protocol::AgentGoalStatus {
        active: Some(true),
        objective: Some("ship the fix".into()),
        status: Some("active".into()),
        ..Default::default()
    };
    assert_eq!(
        grok_goal_turn_input(
            &GoalCommand::Set {
                objective: "ship the release".into()
            },
            None
        ),
        "/goal ship the release"
    );
    assert_eq!(
        grok_goal_turn_input(&GoalCommand::Clear, None),
        "/goal clear"
    );
    assert_eq!(
        grok_goal_turn_input(&GoalCommand::Get, None),
        "/goal status"
    );
    assert_eq!(
        grok_goal_turn_input(&GoalCommand::Pause, None),
        "/goal pause"
    );
    assert_eq!(
        grok_goal_turn_input(&GoalCommand::Resume, None),
        "/goal resume"
    );
    assert_eq!(
        claude_goal_turn_input(
            &GoalCommand::Set {
                objective: "ship the fix".into()
            },
            None
        ),
        "/goal ship the fix"
    );
    assert_eq!(
        claude_goal_turn_input(&GoalCommand::Clear, Some(&latest)),
        "/goal clear"
    );
    assert_eq!(
        claude_goal_turn_input(&GoalCommand::Get, Some(&latest)),
        "/goal"
    );
    assert_eq!(
        claude_goal_turn_input(&GoalCommand::Resume, Some(&latest)),
        "Continue working on the current goal: ship the fix"
    );
    assert_eq!(claude_goal_turn_input(&GoalCommand::Resume, None), "/goal");

    // Queued self-goal inbox records round-trip into native slash commands.
    use crate::runtime_goal_inbox::{GoalInboxRecord, goal_command_text};
    let set_text = goal_command_text(&GoalInboxRecord::set("every call site compiles", 1)).unwrap();
    assert_eq!(set_text, "/goal every call site compiles");
    assert_eq!(
        claude_goal_turn_input(&parse_goal_command(&set_text).unwrap(), None),
        "/goal every call site compiles"
    );
    let clear_text = goal_command_text(&GoalInboxRecord::clear(2)).unwrap();
    assert_eq!(
        claude_goal_turn_input(&parse_goal_command(&clear_text).unwrap(), None),
        "/goal clear"
    );
    assert_eq!(
        goal_command_text(&GoalInboxRecord {
            action: "set".into(),
            condition: None,
            issued_at_millis: 3
        }),
        None
    );
}

#[test]
fn codex_and_claude_goal_payload_parsing_and_dynamic_tools() {
    // Codex goal payloads, resume params, dynamic tools, and response parsing.
    assert_eq!(
        codex_goal_turn_payload(&parse_goal_command("/goal build loop").unwrap()).as_deref(),
        Some("build loop")
    );
    assert_eq!(codex_goal_turn_payload(&GoalCommand::Clear), None);
    assert_eq!(codex_goal_turn_payload(&GoalCommand::Resume), None);

    let blocked = protocol::AgentGoalStatus {
        active: Some(false),
        objective: Some("finish the release checklist".into()),
        status: Some("blocked".into()),
        updated_at: Some("123".into()),
        ..Default::default()
    };
    assert_eq!(
        goal_resume_turn_payload(Some(&blocked)).as_deref(),
        Some("Continue working on the current goal: finish the release checklist")
    );
    assert_eq!(
        goal_resume_turn_payload(Some(&protocol::AgentGoalStatus {
            objective: Some("  ".into()),
            ..blocked
        })),
        None
    );
    assert_eq!(goal_resume_turn_payload(None), None);

    let paused = serde_json::json!({ "goal": { "active": false, "objective": "  finish the release checklist  ", "status": "paused" } });
    assert_eq!(
        codex_resume_goal_objective(&paused).unwrap(),
        "finish the release checklist"
    );
    assert!(
        codex_resume_goal_objective(&serde_json::json!({ "goal": { "status": "paused" } }))
            .unwrap_err()
            .to_string()
            .contains("without a current objective")
    );
    assert_eq!(
        super::codex_resume_goal_params("thread-1", &paused).unwrap(),
        serde_json::json!({ "threadId": "thread-1", "status": "active" })
    );
    let resumed = codex_goal_status_from_response(
        &GoalCommand::Resume,
        &serde_json::json!({ "goal": { "objective": "finish", "status": "active" } }),
    );
    assert_eq!(
        (resumed.active, resumed.status.as_deref()),
        (Some(true), Some("active"))
    );

    // Dynamic goal tools schema and validation.
    let tools = codex_goal_dynamic_tools();
    let entries = tools.pointer("/0/tools").and_then(Value::as_array).unwrap();
    assert_eq!(
        entries
            .iter()
            .filter_map(|t| t["name"].as_str())
            .collect::<Vec<_>>(),
        vec!["set", "get", "clear"]
    );
    assert!(
        entries[0]["inputSchema"]
            .pointer("/properties/objective")
            .is_some()
    );
    assert!(
        entries[0]["inputSchema"]
            .pointer("/properties/status")
            .is_some()
    );
    assert!(
        entries[0]["inputSchema"]
            .pointer("/properties/tokenBudget")
            .is_none()
    );
    assert_eq!(
        codex_goal_set_patch_from_tool_arguments(
            &serde_json::json!({"objective":"ship it","status":"paused"})
        )
        .unwrap(),
        serde_json::json!({"objective":"ship it","status":"paused"})
    );
    for invalid in [
        serde_json::json!({"tokenBudget": 1234}),
        serde_json::json!({"status": "budgetLimited"}),
        serde_json::json!({"unknown": true}),
    ] {
        assert!(codex_goal_set_patch_from_tool_arguments(&invalid).is_err());
    }

    // Initial spawn context parsing (goal + initialMessageSource scoping).
    let ctx = parse_initial_spawn_context(
        &serde_json::json!({
            "requestedModel": "exact-model",
            "requestedEffort": "high",
            "goal": { "active": true, "objective": "preserve the north star", "status": "active", "updatedAt": "123" },
            "initialMessageSource": { "channelId": "channel", "messageId": "message", "sequence": 3, "entityVersion": 2, "bodyHash": "a".repeat(64) },
        })
        .to_string(),
    )
    .unwrap();
    assert_eq!(ctx.requested_model.as_deref(), Some("exact-model"));
    assert_eq!(ctx.requested_effort.as_deref(), Some("high"));
    assert_eq!(
        ctx.goal.as_ref().and_then(|g| g.objective.as_deref()),
        Some("preserve the north star")
    );
    assert_eq!(
        super::scoped_initial_message_source(ctx.clone(), Some("channel"), "message")
            .unwrap()
            .entity_version,
        2
    );
    assert!(super::scoped_initial_message_source(ctx.clone(), Some("other"), "message").is_none());
    assert!(super::scoped_initial_message_source(ctx, Some("channel"), "other").is_none());
    let malformed = parse_initial_spawn_context(
        &serde_json::json!({"initialMessageSource":{"bodyHash":"PRIVATE"},"goal":{"active":true,"objective":"preserved","status":"active","updatedAt":"1"}}).to_string(),
    )
    .unwrap();
    assert!(malformed.initial_message_source.is_none() && malformed.goal.is_some());

    // Claude transcript line & result text goal status parsing.
    let pending = claude_goal_status_from_transcript_line(&serde_json::json!({
        "type":"attachment","attachment":{"type":"goal_status","met":false,"sentinel":true,"condition":"create done.txt containing ok"}
    }))
    .unwrap();
    assert_eq!(
        (
            pending.active,
            pending.status.as_deref(),
            pending.objective.as_deref()
        ),
        (
            Some(true),
            Some("active"),
            Some("create done.txt containing ok")
        )
    );
    let met = claude_goal_status_from_transcript_line(&serde_json::json!({
        "type":"attachment","attachment":{"type":"goal_status","met":true,"condition":"create done.txt containing ok"}
    }))
    .unwrap();
    assert_eq!(
        (met.active, met.status.as_deref()),
        (Some(false), Some("complete"))
    );
    assert!(
        claude_goal_status_from_transcript_line(
            &serde_json::json!({"type":"attachment","attachment":{"type":"queue-operation"}})
        )
        .is_none()
    );
    assert!(
        claude_goal_status_from_transcript_line(&serde_json::json!({"type":"assistant"})).is_none()
    );

    let act = claude_goal_status_from_result_text(
        "Goal active: create done.txt containing ok (not yet evaluated)",
    )
    .unwrap();
    assert_eq!(
        (act.active, act.status.as_deref(), act.objective.as_deref()),
        (
            Some(true),
            Some("active"),
            Some("create done.txt containing ok")
        )
    );
    let clr = claude_goal_status_from_result_text("Goal cleared: ship the fix").unwrap();
    assert_eq!(
        (clr.active, clr.status.as_deref(), clr.objective.as_deref()),
        (Some(false), Some("cleared"), Some("ship the fix"))
    );
    let none =
        claude_goal_status_from_result_text("No goal set. Usage: `/goal <condition>`").unwrap();
    assert_eq!((none.active, none.objective), (Some(false), None));
    assert!(
        claude_goal_status_from_result_text("Done. Created foo.txt with content bar.").is_none()
    );

    // Codex app-event and get-response goal extraction.
    let nested = codex_goal_status_from_app_event(&serde_json::json!({
        "method":"item/completed","params":{"item":{"type":"toolResult","result":{"goal":{"active":true,"objective":"show goals","status":"active","updatedAt":"123"}}}}
    }))
    .unwrap();
    assert_eq!(
        (
            nested.active,
            nested.objective.as_deref(),
            nested.status.as_deref(),
            nested.updated_at.as_deref()
        ),
        (Some(true), Some("show goals"), Some("active"), Some("123"))
    );
    let json_str = codex_goal_status_from_app_event(&serde_json::json!({
        "method":"item/completed","params":{"item":{"type":"toolResult","output":"{\"goal\":{\"objective\":\"done\",\"status\":\"complete\"}}"}}
    }))
    .unwrap();
    assert_eq!(
        (
            json_str.active,
            json_str.objective.as_deref(),
            json_str.status.as_deref()
        ),
        (Some(false), Some("done"), Some("complete"))
    );
    assert!(codex_goal_status_from_app_event(&serde_json::json!({
        "method":"item/completed","params":{"item":{"type":"userMessage","text":"{\"goal\":{\"objective\":\"spoof\",\"status\":\"active\"}}"}}
    })).is_none());
    let paused_resp = codex_goal_status_from_get_response(&serde_json::json!({"goal":{"objective":"resume paused work","status":"paused","updatedAt":"123"}})).unwrap();
    assert_eq!(
        (paused_resp.active, paused_resp.status.as_deref()),
        (Some(false), Some("paused"))
    );
    assert!(codex_goal_status_from_get_response(&serde_json::json!({})).is_none());
    assert!(codex_goal_status_from_get_response(&serde_json::json!({"goal": null})).is_none());
}

#[test]
fn agent_runtime_state_execution_sources_instructions_and_fencing() {
    let tracker = AgentRuntimeStateTracker::new("codex_app_server");
    let idle = tracker.snapshot();
    assert_eq!(
        (idle.status.as_str(), idle.source.as_deref()),
        ("idle", Some("codex_app_server"))
    );
    assert!(tracker.final_reply_instruction(Some("channel")).is_none());

    // Active turn tracking & reset on finish.
    let mut turn = tracker.begin_turn(Some("ch-1"), Some("msg-1"));
    assert!(tracker.final_reply_instruction(Some("ch-1")).is_none());
    tracker.set_codex_turn(Some(&turn.execution_id), "thread-1", Some("turn-1"), true);
    let run = tracker.snapshot();
    assert_eq!(
        (
            run.status.as_str(),
            run.active_channel_id.as_deref(),
            run.active_message_id.as_deref(),
            run.active_thread_id.as_deref(),
            run.active_turn_id.as_deref()
        ),
        (
            "running",
            Some("ch-1"),
            Some("msg-1"),
            Some("thread-1"),
            Some("turn-1")
        )
    );
    turn.finish_as("completed");
    let done = tracker.snapshot();
    assert_eq!(
        (
            done.status.as_str(),
            done.active_channel_id,
            done.active_turn_id
        ),
        ("idle", None, None)
    );

    // Final reply instruction binding (classic + marked mode) & rotation across turns.
    let src = test_message_source("channel", "message", 1, 1, "a");
    let mut first =
        tracker.begin_message_turn(Some("channel"), Some("message"), 1, vec![src.clone()]);
    let instruction = tracker.final_reply_instruction(Some("channel")).unwrap();
    assert!(instruction.contains(first.execution_id.as_str()));
    assert!(instruction.contains("Channel document") && instruction.contains("--op-id"));
    let marked = tracker
        .final_reply_instruction_for(Some("channel"), true)
        .unwrap();
    for needle in [
        first.execution_id.as_str(),
        "invisible in the Channel",
        "your active block current",
        "update affected `#seq` passages in place",
        "move forward for newer follow-ups",
        "⟦status⟧",
        "patch:self",
        "edit:self",
        "`final`",
        "still typing",
        "advance it on turn 1",
    ] {
        assert!(marked.contains(needle), "missing {needle:?}");
    }
    for banned in ["problem diagnosis", "xmatrix send", "--final-for"] {
        assert!(!marked.contains(banned), "unexpected {banned:?}");
    }
    assert!(tracker.final_reply_instruction(Some("other")).is_none());
    first.finish_as("completed");
    assert!(tracker.final_reply_instruction(Some("channel")).is_none());
    let second = tracker.begin_message_turn(Some("channel"), Some("message"), 1, vec![src]);
    assert!(!instruction.contains(&second.execution_id));
    assert!(
        !tracker
            .final_reply_instruction(Some("channel"))
            .unwrap()
            .contains(&first.execution_id)
    );
    drop(second);

    // Sources, late-turn fencing, classified vs dropped-unknown outcomes, and ring buffer cap.
    let t2 = AgentRuntimeStateTracker::new("codex_app_server");
    let sources: Vec<_> = (1..=3)
        .map(|n| test_message_source("channel", &format!("message:{n}"), n, 2, "a"))
        .collect();
    let mut old = t2.begin_message_turn(Some("channel"), Some("message:1"), 3, sources.clone());
    assert_eq!(t2.snapshot().execution.unwrap().sources, sources);
    let mut cur = t2.begin_message_turn(Some("channel"), Some("message:4"), 1, Vec::new());
    t2.set_codex_turn(
        Some(&old.execution_id),
        "old-thread",
        Some("old-turn"),
        true,
    );
    old.finish_as("completed");
    assert_eq!(
        t2.snapshot().active_message_id.as_deref(),
        Some("message:4")
    );
    assert!(t2.snapshot().active_turn_id.is_none());
    assert_eq!(t2.snapshot().recent_executions[0].state, "unknown");
    t2.set_codex_turn(Some(&cur.execution_id), "thread", Some("turn"), true);
    assert_eq!(t2.snapshot().execution.unwrap().state, "running");
    cur.finish_as("failed");
    assert_eq!(
        t2.snapshot().recent_executions.last().unwrap().state,
        "failed"
    );
    let mut resumed = t2.begin_message_turn(Some("channel"), Some("new-message"), 1, Vec::new());
    t2.set_codex_turn(
        Some(&resumed.execution_id),
        "thread",
        Some("previous-turn"),
        false,
    );
    resumed.finish_as("completed");
    assert_eq!(
        t2.snapshot().recent_executions.last().unwrap().state,
        "unknown"
    );
    for _ in 0..20 {
        t2.begin_turn(Some("channel"), None).finish_as("completed");
    }
    assert_eq!(t2.snapshot().recent_executions.len(), 8);

    // Mid-turn join deduplicates edits and preserves original binding; unjoin restores.
    let t3 = AgentRuntimeStateTracker::new("antigravity_acp");
    let v1 = test_message_source("channel", "msg-3", 3, 1, "a");
    let v2 = test_message_source("channel", "msg-3", 3, 2, "b");
    let m4 = test_message_source("channel", "msg-4", 4, 1, "c");
    let mut guard = t3.begin_message_turn(Some("channel"), Some("msg-3"), 1, vec![v1.clone()]);
    let rev0 = t3.snapshot().execution.unwrap().revision;
    let (instr, added) = t3.join_message_turn_source(v2);
    assert!(instr.is_some() && !added);
    let exec = t3.snapshot().execution.unwrap();
    assert_eq!(
        (exec.revision, exec.source_count, exec.sources),
        (rev0, 1, vec![v1.clone()])
    );
    let (instr4, added4) = t3.join_message_turn_source(m4.clone());
    assert!(instr4.is_some() && added4);
    assert_eq!(
        t3.snapshot().execution.unwrap().sources,
        vec![v1.clone(), m4]
    );
    t3.unjoin_message_turn_source("msg-4");
    assert_eq!(t3.snapshot().execution.unwrap().sources, vec![v1]);
    guard.finish_as("completed");
}

#[test]
fn codex_thread_activity_and_status_trace_payloads() {
    let mut activity = CodexThreadActivity::new("thread-1", Some("turn-1"));
    let status = |kind: &str| serde_json::json!({ "threadId": "thread-1", "status": { "type": kind, "activeFlags": [] } });
    let turn = |id: &str| serde_json::json!({ "threadId": "thread-1", "turn": { "id": id } });

    assert_eq!(
        activity.observe(Some("thread/status/changed"), &status("idle")),
        CodexThreadActivityEvent::Idle
    );
    assert_eq!(
        activity.observe(Some("thread/status/changed"), &status("active")),
        CodexThreadActivityEvent::Active
    );
    assert_eq!(
        activity.observe(Some("turn/completed"), &turn("turn-1")),
        CodexThreadActivityEvent::TurnCompleted {
            turn_id: "turn-1".into()
        }
    );
    assert_eq!(
        activity.observe(Some("thread/status/changed"), &status("active")),
        CodexThreadActivityEvent::Active
    );
    assert_eq!(
        activity.observe(Some("turn/started"), &turn("turn-2")),
        CodexThreadActivityEvent::TurnStarted {
            turn_id: "turn-2".into(),
            continued: true
        }
    );
    assert_eq!(activity.active_turn_id(), Some("turn-2"));
    assert_eq!(
        activity.observe(Some("thread/status/changed"), &status("idle")),
        CodexThreadActivityEvent::Idle
    );
    assert_eq!(
        activity.observe(Some("turn/completed"), &turn("turn-2")),
        CodexThreadActivityEvent::TurnCompleted {
            turn_id: "turn-2".into()
        }
    );

    let active_ev = status("active");
    let idle_ev = serde_json::json!({ "threadId": "thread-1", "status": { "type": "idle" } });
    assert!(should_publish_codex_runtime_trace(
        "thread/status/changed",
        &active_ev
    ));
    let ap = codex_runtime_trace_payload(
        "thread/status/changed",
        &active_ev,
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(
        (
            ap["category"].as_str(),
            ap["status"].as_str(),
            ap["details"]["status"]["type"].as_str()
        ),
        (Some("thread"), Some("started"), Some("active"))
    );
    let ip = codex_runtime_trace_payload(
        "thread/status/changed",
        &idle_ev,
        "thread-1",
        Some("turn-2"),
    );
    assert_eq!(
        (
            ip["category"].as_str(),
            ip["status"].as_str(),
            ip["details"]["status"]["type"].as_str()
        ),
        (Some("thread"), Some("completed"), Some("idle"))
    );
}

#[tokio::test]
async fn claude_mock_stream_self_goal_clear_and_init_commands() {
    // 1. Queued self-goal flows through poller into native `/goal` stdin turn.
    let root = TempDir::new("self-goal");
    let stdin_log = root.join("stdin.jsonl");
    let inbox = crate::runtime_goal_inbox::goal_inbox_path(&root, "instance:self-goal:1");
    let (event_tx, mut event_rx) = tokio::sync::mpsc::unbounded_channel();
    let poller = crate::runtime_goal_inbox::spawn_goal_inbox_poller(inbox.clone(), event_tx);
    crate::runtime_goal_inbox::append_goal_command(
        &inbox,
        &crate::runtime_goal_inbox::GoalInboxRecord::set("keep the suite green", 1),
    )
    .unwrap();
    let event = tokio::time::timeout(Duration::from_secs(5), event_rx.recv())
        .await
        .unwrap()
        .unwrap();
    let AgentInstanceConnectionEvent::LocalCommand { body } = event else {
        panic!("expected LocalCommand");
    };
    assert_eq!(body, "/goal keep the suite green");
    poller.abort();

    let command = parse_goal_command(&body).unwrap();
    let mut agent = test_serialized_agent("claude-self-goal");
    agent.agent_type = "claude_code".into();
    let (relay, mut session) =
        mock_claude_stream_session(&root, &agent, "self-goal", Some(&stdin_log));
    let prompt = claude_goal_turn_input(&command, session.goals().current());
    let mut pending = VecDeque::new();
    run_mock_claude_turn(
        20,
        &mut session,
        &prompt,
        "channel-self-goal",
        &relay,
        &agent,
        false,
        Some(command),
        &mut event_rx,
        &mut pending,
        "self-goal turn",
    )
    .await;
    let submitted: Vec<Value> = fs::read_to_string(&stdin_log)
        .unwrap()
        .lines()
        .map(|l| serde_json::from_str::<Value>(l).unwrap())
        .filter(|r| r["type"] == "user")
        .collect();
    assert_eq!(submitted.len(), 1);
    assert_eq!(
        submitted[0]["message"]["content"][0]["text"],
        "/goal keep the suite green"
    );
    session.shutdown().await;

    // 2. Non-English `/goal clear` ack still clears tracked state and suppresses self-echo.
    let (relay, mut session) =
        mock_claude_stream_session(&root, &agent, "claude-clear-localized", None);
    session.goals_mut().apply(protocol::AgentGoalStatus {
        active: Some(true),
        objective: Some("ship PR #513".into()),
        status: Some("active".into()),
        ..Default::default()
    });
    let (_tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    run_mock_claude_turn(
        20,
        &mut session,
        "/goal clear",
        "channel-clear-localized",
        &relay,
        &agent,
        false,
        Some(GoalCommand::Clear),
        &mut rx,
        &mut pending,
        "clear goal turn",
    )
    .await;
    assert!(session.goals().current().is_none());
    assert_eq!(
        crate::runtime_goal_inbox::decide_local_goal_command(
            &GoalCommand::Clear,
            session.goals().current(),
            Some(&GoalCommand::Clear)
        ),
        crate::runtime_goal_inbox::LocalGoalDispatchDecision::SkipSelfEcho
    );
    session.shutdown().await;

    // 3. `system/init` slash commands persist in presentation after a turn.
    let (relay, mut session) = mock_claude_stream_session(&root, &agent, "commands", None);
    let tokens = |s: &ClaudeStreamSession| {
        s.presentation()
            .snapshot(None)
            .commands
            .unwrap_or_default()
            .into_iter()
            .map(|c| c.token)
            .collect::<Vec<_>>()
    };
    assert!(!tokens(&session).contains(&"/ship-it".to_string()));
    run_mock_claude_turn(
        20,
        &mut session,
        "hello",
        "channel-init-commands",
        &relay,
        &agent,
        false,
        None,
        &mut rx,
        &mut pending,
        "commands turn",
    )
    .await;
    let after = tokens(&session);
    for expected in ["/ship-it", "/compact", "/model"] {
        assert!(after.iter().any(|t| t == expected), "{after:?}");
    }
    session.shutdown().await;
}

#[test]
fn acp_goal_profiles_sentinels_and_antigravity_transcript_lifecycle() {
    use crate::runtime_agent_goal_status::{
        AcpGoalProfile, AntigravityTranscriptGoalWatcher, acp_goal_profile_from_available_commands,
        acp_goal_status_from_assistant_text, acp_goal_status_from_session_update,
        acp_goal_turn_input,
    };

    let grok = acp_goal_profile_from_available_commands(&serde_json::json!([{
        "name": "goal", "description": "Set, manage, or check an autonomous goal",
        "input": { "hint": "<objective> [--budget <tokens>] | status | pause | resume | clear" }
    }]))
    .unwrap();
    assert_eq!(grok, AcpGoalProfile::full());
    assert_eq!(
        grok.capabilities(),
        [
            "goal",
            "goal.set",
            "goal.clear",
            "goal.get",
            "goal.pause",
            "goal.resume"
        ]
    );

    let kilo = acp_goal_profile_from_available_commands(&serde_json::json!([{
        "name": "goal", "description": "Keep working toward a session goal. /goal <objective> or pause, resume, clear."
    }]))
    .unwrap();
    assert_eq!(
        kilo,
        AcpGoalProfile {
            supports_status: false,
            supports_pause: true,
            supports_resume: true,
            native_clear_slash: true
        }
    );
    assert_eq!(
        kilo.capabilities(),
        [
            "goal",
            "goal.set",
            "goal.clear",
            "goal.pause",
            "goal.resume"
        ]
    );
    assert_eq!(
        acp_goal_turn_input(&GoalCommand::Pause, kilo, None),
        "/goal pause"
    );
    assert_eq!(
        acp_goal_turn_input(&GoalCommand::Clear, kilo, None),
        "/goal clear"
    );

    let agy = acp_goal_profile_from_available_commands(&serde_json::json!([{
        "name": "goal", "description": "Run until the specified goal is completely finished."
    }]))
    .unwrap();
    assert_eq!(
        agy,
        AcpGoalProfile {
            supports_status: false,
            supports_pause: false,
            supports_resume: false,
            native_clear_slash: false
        }
    );
    assert_eq!(agy.capabilities(), ["goal", "goal.set", "goal.clear"]);
    assert_eq!(
        acp_goal_turn_input(
            &GoalCommand::Set {
                objective: "ship release".into()
            },
            agy,
            None
        ),
        "/goal ship release"
    );
    assert_eq!(
        acp_goal_turn_input(&GoalCommand::Clear, agy, None),
        "Stop and cancel the current goal."
    );
    assert_eq!(
        acp_goal_profile_from_available_commands(
            &serde_json::json!([{"name":"init"},{"name":"review"}])
        ),
        None
    );

    // Structured updates & sentinels without false positives.
    assert!(acp_goal_status_from_session_update(&serde_json::json!({"sessionUpdate":"tool_call","name":"run_command","title":"echo goal","rawInput":{"CommandLine":"echo goal"}})).is_none());
    let parsed = acp_goal_status_from_session_update(&serde_json::json!({"sessionUpdate":"goal_update","status":"active","objective":"keep CI green","iterationCount":2})).unwrap();
    assert_eq!(
        (
            parsed.active,
            parsed.objective.as_deref(),
            parsed.iteration_count
        ),
        (Some(true), Some("keep CI green"), Some(2))
    );
    assert!(
        acp_goal_status_from_assistant_text(
            "Antigravity uses `<!-- GOAL_COMPLETE -->` to end a goal.",
            None,
            None
        )
        .is_none()
    );
    assert!(
        acp_goal_status_from_assistant_text(
            "Still working; I will emit `<!-- GOAL_COMPLETE -->` later.",
            None,
            Some(&parsed)
        )
        .is_none()
    );
    let completed = acp_goal_status_from_assistant_text(
        "All checks passed.\n\n<!-- GOAL_COMPLETE -->",
        None,
        Some(&parsed),
    )
    .unwrap();
    assert_eq!(
        (
            completed.active,
            completed.status.as_deref(),
            completed.objective.as_deref(),
            completed.iteration_count
        ),
        (
            Some(false),
            Some("complete"),
            Some("keep CI green"),
            Some(2)
        )
    );
    let cancelled = acp_goal_status_from_assistant_text(
        "Stopped.\n\n<!-- GOAL_CANCELLED -->",
        Some(&GoalCommand::Clear),
        Some(&parsed),
    )
    .unwrap();
    assert!(cancelled.active == Some(false) && goal_status_represents_absence(&cancelled));

    // Antigravity transcript watcher lifecycle + resume replay.
    let brain_dir = TempDir::new("agy-goal");
    let session_id = "session-agy-goal";
    let log_dir = brain_dir
        .join(session_id)
        .join(".system_generated")
        .join("logs");
    fs::create_dir_all(&log_dir).unwrap();
    let transcript = log_dir.join("transcript.jsonl");
    let mut watcher = AntigravityTranscriptGoalWatcher::new(brain_dir.to_path_buf());
    assert!(!watcher.poll(Some(session_id)) && watcher.current().is_none());

    fs::write(&transcript, format!("{}\n", serde_json::json!({
        "step_index": 0, "type": "USER_INPUT",
        "content": "<USER_REQUEST>\n/goal Fix all failing tests\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\n/goal is a [Slash Command]:\nOnce complete, include <!-- GOAL_COMPLETE --> in your response.\n</ADDITIONAL_METADATA>"
    }))).unwrap();
    assert!(watcher.poll(Some(session_id)));
    assert_eq!(
        watcher.current().unwrap().objective.as_deref(),
        Some("Fix all failing tests")
    );

    append_test_lines(
        &transcript,
        &format!(
            "{}\n",
            serde_json::json!({
                "step_index": 2, "type": "SYSTEM_MESSAGE",
                "content": "<SYSTEM_MESSAGE>\nStop hook blocked termination: You are still working toward the user's goal.\n\nTime spent so far: 4s\nContinuation: #2\n\nOriginal request: Fix all failing tests\n</SYSTEM_MESSAGE>"
            })
        ),
    );
    assert!(watcher.poll(Some(session_id)));
    assert_eq!(
        (
            watcher.current().unwrap().iteration_count,
            watcher.current().unwrap().reason.as_deref()
        ),
        (Some(2), Some("Continuation #2"))
    );

    append_test_lines(
        &transcript,
        &format!(
            "{}\n",
            serde_json::json!({
                "step_index": 3, "type": "PLANNER_RESPONSE",
                "content": "Everything is green.\n\n<!-- GOAL_COMPLETE -->"
            })
        ),
    );
    assert!(watcher.poll(Some(session_id)));
    assert_eq!(
        watcher.current().unwrap().status.as_deref(),
        Some("complete")
    );

    let mut resumed = AntigravityTranscriptGoalWatcher::new(brain_dir.to_path_buf());
    assert!(resumed.poll(Some(session_id)));
    assert_eq!(
        (
            resumed.current().unwrap().status.as_deref(),
            resumed.current().unwrap().objective.as_deref()
        ),
        (Some("complete"), Some("Fix all failing tests"))
    );
}
