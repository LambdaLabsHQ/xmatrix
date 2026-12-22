const CLAUDE_SUBAGENT_FRAMES: &str = r#"root="$1"
emit() { printf '%s\n' "$1"; }
read_user || exit 0
touch "$root/turn-open"
emit '{"type":"system","subtype":"init","session_id":"s1","model":"claude-main"}'
emit '{"type":"assistant","message":{"id":"m1","role":"assistant","model":"claude-main","content":[{"type":"tool_use","id":"toolu_A","name":"Agent","input":{"run_in_background":true,"prompt":"work"}}]},"parent_tool_use_id":null,"session_id":"s1"}'
emit '{"type":"system","subtype":"task_started","task_id":"t1","tool_use_id":"toolu_A","is_backgrounded":true,"session_id":"s1"}'
emit '{"type":"user","message":{"role":"user","content":[{"type":"tool_result","tool_use_id":"toolu_A","content":"Async agent launched successfully."}]},"parent_tool_use_id":null,"session_id":"s1"}'
emit '{"type":"assistant","message":{"id":"sub1","role":"assistant","model":"claude-sub","content":[{"type":"text","text":"Control confirmed. Commit DB + CLI step."}]},"parent_tool_use_id":"toolu_A","session_id":"s1"}'
emit '{"type":"assistant","message":{"id":"sub2","role":"assistant","model":"claude-sub","content":[{"type":"tool_use","id":"toolu_S","name":"Bash","input":{"command":"true"}}]},"parent_tool_use_id":"toolu_A","session_id":"s1"}'
"#;

const CLAUDE_INTERRUPT_ANSWER: &str = r#"IFS= read -r line || exit 0
rid=$(printf '%s' "$line" | sed 's/.*"request_id":"\([^"]*\)".*/\1/')
emit "{\"type\":\"control_response\",\"response\":{\"subtype\":\"success\",\"request_id\":\"$rid\",\"response\":{\"still_queued\":[]}}}"
emit '{"type":"system","subtype":"task_notification","task_id":"t1","tool_use_id":"toolu_A","status":"stopped","summary":"bg","session_id":"s1"}'
emit '{"type":"user","message":{"role":"user","content":[{"type":"text","text":"[Request interrupted by user]"}]},"parent_tool_use_id":null,"session_id":"s1"}'
emit '{"type":"result","subtype":"error_during_execution","is_error":true,"terminal_reason":"aborted_streaming","stop_reason":"tool_use","errors":["[ede_diagnostic] result_type=user last_content_type=n/a stop_reason=tool_use"],"session_id":"s1"}'
emit '{"type":"user","message":{"role":"user","content":[{"type":"text","text":"[Request interrupted by user for tool use]"}]},"parent_tool_use_id":"toolu_A","session_id":"s1"}'
sleep 30
"#;

const CLAUDE_LEAKED_SUBAGENT_TEXT: &str = "Control confirmed";

fn claude_turn_failure_frame(frame: &serde_json::Value) -> bool {
    frame["reason"] == "turn_failed"
}

fn claude_turn_trace(event: &serde_json::Value, phase: &str) -> bool {
    event["channelId"] == "channel-1" && event["metadata"]["payload"]["phase"] == phase
}

impl ClaudeCliTurnFixture {
    async fn run_channel_turn(
        &mut self,
        attachments: Option<Vec<ChannelAttachment>>,
        local_image_paths: Option<Vec<PathBuf>>,
        events: Vec<AgentInstanceConnectionEvent>,
    ) -> VecDeque<AgentInstanceConnectionEvent> {
        let (event_tx, mut event_rx) = tokio::sync::mpsc::unbounded_channel();
        let marker = self.root.join("turn-open");
        let patience = self.patience;
        let feeder = tokio::spawn(async move {
            let deadline = std::time::Instant::now() + patience;
            while !marker.exists() {
                assert!(std::time::Instant::now() < deadline, "fake never read turn");
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
            for event in events {
                event_tx.send(event).expect("queue relay event");
            }
            tokio::time::sleep(patience * 2).await;
        });
        let mut pending = VecDeque::new();
        tokio::time::timeout(
            self.patience * 2,
            crate::runtime_claude_turn::run_claude_stream_turn(
                &mut self.session,
                "do the work".into(),
                attachments,
                local_image_paths,
                "channel-1".into(),
                None,
                None,
                &self.relay,
                &self.agent,
                true,
                true,
                None,
                &mut event_rx,
                &mut pending,
            ),
        )
        .await
        .expect("channel turn finishes");
        feeder.abort();
        pending
    }
}

async fn assert_completed_turn_answer(fixture: &ClaudeCliTurnFixture, text: &str) {
    let completed = fixture
        .wait_for_trace(0, |e| claude_turn_trace(e, "turn_completed"))
        .await;
    assert_eq!(
        fixture.traces.lock().unwrap()[completed]["metadata"]["payload"]["payload"]["text"],
        text
    );
}

fn claude_turn_image_attachment() -> ChannelAttachment {
    ChannelAttachment {
        id: format!("att-{}", uuid::Uuid::new_v4()),
        kind: "image".into(),
        name: "image.png".into(),
        mime_type: "image/png".into(),
        size: 8,
        channel_id: None,
        message_id: None,
        data_url: "data:image/png;base64,iVBORw0KGgo=".into(),
        url: None,
    }
}

#[test]
fn claude_subagent_replay_status_and_image_path_rules() {
    use crate::runtime_claude_messages::claude_frame_is_subagent;
    use crate::runtime_claude_stream_session::ActiveStreamTurn;
    use crate::runtime_claude_turn::claude_turn_image_paths_usable;

    let mut turn = ActiveStreamTurn::default();
    turn.observe_replay("do the work");
    assert!(turn.input_replayed);
    turn.pending_steers = vec!["[xMatrix] A".into(), "[xMatrix] B".into()];
    turn.observe_replay("[xMatrix] A\n\n[xMatrix] B");
    assert!(turn.pending_steers.is_empty());
    turn.pending_steers = vec!["[xMatrix] C".into(), "[xMatrix] D".into()];
    turn.observe_replay("something else");
    assert_eq!(turn.pending_steers, ["[xMatrix] D"]);

    assert!(matches!(
        ClaudeTurnStatus::for_result(true, true, false),
        ClaudeTurnStatus::Interrupted
    ));
    assert!(matches!(
        ClaudeTurnStatus::for_result(true, false, false),
        ClaudeTurnStatus::Failed
    ));
    assert!(matches!(
        ClaudeTurnStatus::for_result(false, true, false),
        ClaudeTurnStatus::Completed
    ));
    assert!(matches!(
        ClaudeTurnStatus::for_result(true, true, true),
        ClaudeTurnStatus::Failed
    ));

    assert!(claude_frame_is_subagent(
        &serde_json::json!({ "type": "assistant", "parent_tool_use_id": "toolu_A" })
    ));
    assert!(!claude_frame_is_subagent(
        &serde_json::json!({ "type": "assistant", "parent_tool_use_id": null })
    ));
    assert!(!claude_frame_is_subagent(
        &serde_json::json!({ "type": "result" })
    ));

    let dir = xmatrix_test_support::TempDir::new("claude-images");
    let live = dir.join("live.png");
    std::fs::write(&live, b"png").unwrap();
    let gone = dir.join("gone.png");
    let atts = vec![claude_turn_image_attachment()];
    assert!(claude_turn_image_paths_usable(
        Some(&atts),
        std::slice::from_ref(&live)
    ));
    assert!(!claude_turn_image_paths_usable(
        Some(&atts),
        std::slice::from_ref(&gone)
    ));
    assert!(!claude_turn_image_paths_usable(
        Some(&atts),
        &[live.clone(), live]
    ));
}

#[tokio::test]
async fn claude_subagent_isolation_interrupt_steering_and_image_materialization() {
    // 1. Subagent text/model never leak into turn answer or session model.
    let mut f = ClaudeCliTurnFixture::start(&format!(
        "{CLAUDE_SUBAGENT_FRAMES}emit '{{\"type\":\"result\",\"subtype\":\"success\",\"is_error\":false,\"session_id\":\"s1\"}}'\nsleep 30\n"
    )).await;
    let out = f.submit("do the work").await;
    assert!(matches!(out.status, ClaudeTurnStatus::Completed) && out.answer.is_empty());
    assert_eq!(
        f.session.presentation().current_model.as_deref(),
        Some("claude-main")
    );
    f.finish().await;

    // 2. Genuine failure reports turn_failed without subagent narration.
    let mut f = ClaudeCliTurnFixture::start(&format!(
        "{CLAUDE_SUBAGENT_FRAMES}emit '{{\"type\":\"result\",\"subtype\":\"error_during_execution\",\"is_error\":true,\"errors\":[\"API Error: 500\"],\"session_id\":\"s1\"}}'\nsleep 30\n"
    )).await;
    f.run_channel_turn(None, None, Vec::new()).await;
    let fail = f.wait_for(0, claude_turn_failure_frame).await;
    assert_eq!(
        f.frames.lock().unwrap()[fail]["detail"],
        "error_during_execution: API Error: 500"
    );
    let tf = f
        .wait_for_trace(0, |e| claude_turn_trace(e, "turn_failed"))
        .await;
    assert!(
        !serde_json::Value::from(f.traces.lock().unwrap()[..=tf].to_vec())
            .to_string()
            .contains(CLAUDE_LEAKED_SUBAGENT_TEXT)
    );
    f.finish().await;

    // 3. Wrapper interrupt closes as cancelled (interrupted), queues superseding msg, no turn_failed/subagent/ede_diagnostic.
    let mut f = ClaudeCliTurnFixture::start(&format!(
        "{CLAUDE_SUBAGENT_FRAMES}{CLAUDE_INTERRUPT_ANSWER}"
    ))
    .await;
    let mut pending = f
        .run_channel_turn(
            None,
            None,
            vec![interrupting_channel_message_event(
                "m-newer",
                "channel-1",
                "a newer message",
            )],
        )
        .await;
    assert!(
        matches!(pending.pop_front(), Some(AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::ChannelMessageReceived { message, .. })) if message.message_id == "m-newer")
    );
    let cancelled = f
        .wait_for_trace(0, |e| claude_turn_trace(e, "turn_cancelled"))
        .await;
    let traces = f.traces.lock().unwrap()[..=cancelled].to_vec();
    assert_eq!(
        traces[cancelled]["metadata"]["payload"]["payload"]["executionState"],
        "interrupted"
    );
    let rendered = serde_json::Value::from(traces.clone()).to_string();
    assert!(!traces.iter().any(|e| claude_turn_trace(e, "turn_failed")));
    assert!(
        !rendered.contains(CLAUDE_LEAKED_SUBAGENT_TEXT) && !rendered.contains("ede_diagnostic")
    );
    f.wait_for(0, |fr| claude_cli_turn_presence(fr, "idle"))
        .await;
    let frames = f.frames.lock().unwrap().clone();
    assert!(
        !frames.iter().any(claude_turn_failure_frame)
            && !serde_json::Value::from(frames)
                .to_string()
                .contains(CLAUDE_LEAKED_SUBAGENT_TEXT)
    );
    f.finish().await;

    // 4. Steered single & merged-pair messages join the running turn without cancelling.
    let steer_one = r#"root="$1"
emit() { printf '%s\n' "$1"; }
read_user || exit 0
emit '{"type":"system","subtype":"init","session_id":"s1","model":"claude-main"}'
emit '{"type":"user","isReplay":true,"message":{"role":"user","content":"do the work"},"session_id":"s1"}'
emit '{"type":"assistant","message":{"id":"m1","role":"assistant","model":"claude-main","content":[{"type":"tool_use","id":"toolu_B","name":"Bash","input":{"command":"sleep 5"}}]},"parent_tool_use_id":null,"session_id":"s1"}'
touch "$root/turn-open"
IFS= read -r line || exit 0
printf '%s\n' "$line" > "$root/steered"
emit '{"type":"user","message":{"role":"user","content":[{"type":"tool_result","tool_use_id":"toolu_B","content":"done"}]},"parent_tool_use_id":null,"session_id":"s1"}'
emit '{"type":"result","subtype":"success","is_error":false,"result":"first answer","session_id":"s1"}'
sleep 1
emit '{"type":"user","isReplay":true,"message":{"role":"user","content":"steered"},"session_id":"s1"}'
emit '{"type":"result","subtype":"success","is_error":false,"result":"steered answer","session_id":"s1"}'
sleep 30
"#;
    let mut f = ClaudeCliTurnFixture::start(steer_one).await;
    let pending = f
        .run_channel_turn(
            None,
            None,
            vec![steering_channel_message_event(
                "m-newer",
                "channel-1",
                "also check the docs",
            )],
        )
        .await;
    assert!(pending.is_empty());
    let steered = std::fs::read_to_string(f.root.join("steered")).unwrap();
    assert!(
        steered.contains(r#""type":"user""#)
            && steered.contains("also check the docs")
            && !steered.contains("control_request")
    );
    assert_completed_turn_answer(&f, "steered answer").await;
    assert!(!f.session.last_turn_interrupted);
    f.finish().await;

    let steer_two = r#"root="$1"
emit() { printf '%s\n' "$1"; }
read_user || exit 0
emit '{"type":"system","subtype":"init","session_id":"s1","model":"claude-main"}'
emit '{"type":"user","isReplay":true,"message":{"role":"user","content":"do the work"},"session_id":"s1"}'
emit '{"type":"assistant","message":{"id":"m1","role":"assistant","model":"claude-main","content":[{"type":"tool_use","id":"toolu_B","name":"Bash","input":{"command":"sleep 5"}}]},"parent_tool_use_id":null,"session_id":"s1"}'
touch "$root/turn-open"
IFS= read -r first || exit 0; IFS= read -r second || exit 0
emit '{"type":"user","message":{"role":"user","content":[{"type":"tool_result","tool_use_id":"toolu_B","content":"done"}]},"parent_tool_use_id":null,"session_id":"s1"}'
emit '{"type":"result","subtype":"success","is_error":false,"result":"first answer","session_id":"s1"}'
a=$(printf '%s' "$first" | sed -n 's/.*"text":"\([^"]*also check the docs[^"]*\)".*/\1/p')
b=$(printf '%s' "$second" | sed -n 's/.*"text":"\([^"]*and the tests[^"]*\)".*/\1/p')
emit "{\"type\":\"user\",\"isReplay\":true,\"message\":{\"role\":\"user\",\"content\":[{\"type\":\"text\",\"text\":\"$a\\n\"},{\"type\":\"text\",\"text\":\"$b\"}]},\"session_id\":\"s1\"}"
emit '{"type":"result","subtype":"success","is_error":false,"result":"merged answer","session_id":"s1"}'
sleep 30
"#;
    let mut f = ClaudeCliTurnFixture::start(steer_two).await;
    let pending = f
        .run_channel_turn(
            None,
            None,
            vec![
                steering_channel_message_event("m-a", "channel-1", "also check the docs"),
                steering_channel_message_event("m-b", "channel-1", "and the tests"),
            ],
        )
        .await;
    assert!(pending.is_empty());
    assert_completed_turn_answer(&f, "merged answer").await;
    f.finish().await;

    // 5. Missing image rematerializes from data_url; caller-owned image file is preserved.
    let mut f = ClaudeCliTurnFixture::start(
        r#"root="$1"
while IFS= read -r line; do
  printf '%s\n' "$line" > "$root/user-line"
  touch "$root/turn-open"
  printf '%s\n' '{"type":"result","subtype":"success","is_error":false,"result":"SEEN","session_id":"s1"}'
done
"#,
    ).await;
    let att = claude_turn_image_attachment();
    f.run_channel_turn(
        Some(vec![att.clone()]),
        Some(vec![f.root.join("gone.png")]),
        Vec::new(),
    )
    .await;
    let user: serde_json::Value = serde_json::from_str(
        std::fs::read_to_string(f.root.join("user-line"))
            .unwrap()
            .trim(),
    )
    .unwrap();
    assert!(
        user["message"]["content"]
            .as_array()
            .unwrap()
            .iter()
            .any(|b| b["type"] == "image" && b["source"]["data"] == "iVBORw0KGgo=")
    );
    std::fs::remove_file(f.root.join("turn-open")).unwrap();
    let kept = f.root.join("kept.png");
    std::fs::write(&kept, b"kept-png").unwrap();
    f.run_channel_turn(Some(vec![att]), Some(vec![kept.clone()]), Vec::new())
        .await;
    assert!(
        kept.is_file()
            && std::fs::read_to_string(f.root.join("user-line"))
                .unwrap()
                .contains("a2VwdC1wbmc=")
    );
    f.finish().await;
}
