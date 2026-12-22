use super::*;

const CHANNEL: &str = "channel:1";

fn reporter() -> Reporter {
    Reporter::new(CHANNEL)
}

/// Every frame due now, as a watcher would get them tick after tick.
fn frames(reporter: &mut Reporter) -> Vec<LiveOutputFrame> {
    std::iter::from_fn(|| reporter.next_frame(true)).collect()
}

fn closed(ends: Vec<ReplyEnd>) -> ClosedReply {
    match ends.as_slice() {
        [ReplyEnd::Closed(reply)] => reply.clone(),
        other => panic!("expected one closed reply, got {other:?}"),
    }
}

#[test]
fn text_outside_a_reply_is_reported_as_a_state_and_never_as_words() {
    let mut reporter = reporter();
    assert!(reporter.turn_started().is_empty());
    let first = reporter.next_frame(true).expect("a turn began");
    assert_eq!(
        (
            first.state,
            first.append.clone(),
            first.reply_message_id.clone()
        ),
        (LiveOutputState::Thinking, None, None)
    );
    assert!(reporter.next_frame(true).is_none(), "nothing changed");

    assert!(reporter.text("Let me check the secret config.").is_empty());
    reporter.text(" It says so.");
    let writing = frames(&mut reporter);
    assert_eq!(writing.len(), 1, "more local text is not another frame");
    assert_eq!(
        (writing[0].state, writing[0].append.clone()),
        (LiveOutputState::Writing, None)
    );

    reporter.tool(Some("Bash"), Some("cargo test"), None);
    let tool = reporter.next_frame(true).unwrap();
    assert_eq!(
        (
            tool.state,
            tool.tool_name.as_deref(),
            tool.tool_detail.as_deref(),
        ),
        (LiveOutputState::Tool, Some("Bash"), Some("cargo test"))
    );
    reporter.thinking();
    let thinking = reporter.next_frame(true).unwrap();
    assert_eq!(
        (thinking.state, thinking.tool_name, thinking.tool_detail),
        (LiveOutputState::Thinking, None, None)
    );

    reporter.turn_ended();
    assert_eq!(
        reporter.next_frame(true).unwrap().state,
        LiveOutputState::Idle
    );
    assert!(
        !reporter.active(),
        "an idle Instance has nothing more to say"
    );
}

#[test]
fn a_marked_reply_streams_under_its_message_id_and_closes_into_a_message() {
    let mut reporter = reporter();
    reporter.turn_started();
    let local_segment = reporter.next_frame(true).unwrap().segment_id;
    assert!(
        reporter
            .text("Checking.\n⟦say reply:m-0 final⟧\nThe fix ")
            .is_empty()
    );
    let opened = reporter.next_frame(true).unwrap();
    assert_ne!(opened.segment_id, local_segment, "a reply is its own text");
    assert_eq!(opened.append.as_deref(), Some("The fix "));
    assert_eq!(opened.reply_to_message_id.as_deref(), Some("m-0"));
    let message_id = opened.reply_message_id.clone().expect("the chosen id");

    reporter.text("is ");
    reporter.text("merged.\n");
    let more = reporter.next_frame(true).unwrap();
    assert_eq!(
        more.append.as_deref(),
        Some("is merged.\n"),
        "deltas coalesce"
    );
    assert_eq!(
        (more.segment_id.as_str(), more.reply_message_id.as_deref()),
        (opened.segment_id.as_str(), Some(message_id.as_str()))
    );

    let reply = closed(reporter.text("Done.\n⟦/say⟧ local afterthought"));
    assert_eq!(reply.body, "The fix is merged.\nDone.");
    assert_eq!(reply.reply.message_id, message_id);
    assert_eq!(reply.reply.reply_to.as_deref(), Some("m-0"));
    assert!(reply.final_reply);
    let tail = frames(&mut reporter);
    assert_eq!(tail.len(), 1, "the rest of the reply, and no local words");
    assert_eq!(tail[0].append.as_deref(), Some("Done."));
    assert_eq!(
        tail[0].reply_message_id.as_deref(),
        Some(message_id.as_str())
    );

    // What follows the reply is a new text, and not a reply.
    reporter.tool(Some("Read"), None, None);
    let after = reporter.next_frame(true).unwrap();
    assert_ne!(after.segment_id, opened.segment_id);
    assert_eq!(after.reply_message_id, None);
}

#[test]
fn goal_sentinels_never_leak_into_streamed_preview_or_committed_reply() {
    let mut reporter = reporter();
    reporter.turn_started();
    reporter.next_frame(true);

    reporter.text("⟦say final⟧All verified. <!-");
    let first = reporter.next_frame(true).unwrap();
    assert_eq!(
        first.append.as_deref(),
        Some("All verified. "),
        "partial sentinel prefix must be held back from live preview"
    );

    reporter.text("- GOAL_COM");
    assert!(
        reporter.next_frame(true).is_none(),
        "streaming sentinel chunks must not emit any preview frame"
    );

    let reply = closed(reporter.text("PLETE -->⟦/say⟧"));
    assert_eq!(reply.body, "All verified.");
    assert!(
        frames(&mut reporter)
            .into_iter()
            .filter_map(|frame| frame.append)
            .all(|chunk| !chunk.contains("GOAL_COMPLETE") && !chunk.contains("<!--")),
        "no live frame may carry sentinel text"
    );

    // A reply containing only a goal sentinel closes as empty and sends nothing.
    let ends = reporter.text("⟦say final⟧<!-- GOAL_COMPLETE -->⟦/say⟧");
    assert_eq!(ends, [ReplyEnd::Empty]);
}

#[test]
fn nothing_is_reported_while_no_one_watches_but_the_reply_is_still_closed() {
    let mut reporter = reporter();
    reporter.turn_started();
    reporter.text("⟦say⟧Hello ");
    assert!(reporter.next_frame(false).is_none());
    reporter.text("there.");
    assert!(reporter.next_frame(false).is_none());
    let reply = closed(reporter.text("⟦/say⟧"));
    assert_eq!(reply.body, "Hello there.");
    assert!(reporter.next_frame(false).is_none());
    reporter.turn_ended();
    assert!(reporter.next_frame(false).is_none());
    assert!(!reporter.active());
    assert!(
        reporter.next_frame(true).is_none(),
        "a watcher who comes once it is idle is shown nothing"
    );
}

#[test]
fn a_watcher_who_comes_mid_reply_gets_the_whole_reply_in_a_fresh_segment() {
    let mut reporter = reporter();
    reporter.turn_started();
    reporter.text("⟦say⟧The first half");
    let first = reporter.next_frame(true).unwrap();
    assert_eq!(first.append.as_deref(), Some("The first half"));
    // The watch lapsed while more was written.
    reporter.text(", the middle");
    assert!(reporter.next_frame(false).is_none());
    reporter.text(", the end");
    let again = reporter.next_frame(true).unwrap();
    assert_ne!(again.segment_id, first.segment_id);
    assert_eq!(
        again.append.as_deref(),
        Some("The first half, the middle, the end")
    );
    assert_eq!(again.reply_message_id, first.reply_message_id);
    // A frame the socket had no room for is made up the same way.
    reporter.text(".");
    let lost = reporter.next_frame(true).unwrap();
    assert_eq!(lost.append.as_deref(), Some("."));
    reporter.frame_dropped();
    let whole = reporter.next_frame(true).unwrap();
    assert_ne!(whole.segment_id, again.segment_id);
    assert_eq!(
        whole.append.as_deref(),
        Some("The first half, the middle, the end.")
    );
}

#[test]
fn a_watcher_who_comes_while_it_works_is_shown_what_it_is_doing() {
    let mut reporter = reporter();
    reporter.turn_started();
    reporter.tool(Some("Bash"), None, None);
    assert!(reporter.next_frame(false).is_none());
    assert!(reporter.active(), "it keeps checking while it works");
    let late = reporter.next_frame(true).unwrap();
    assert_eq!(
        (late.state, late.tool_name.as_deref()),
        (LiveOutputState::Tool, Some("Bash"))
    );
}

#[test]
fn long_text_is_split_into_frames_of_bounded_size() {
    let mut reporter = reporter();
    reporter.turn_started();
    frames(&mut reporter);
    let long = "é".repeat(LIVE_OUTPUT_APPEND_MAX_CHARS * 2 + 10);
    reporter.text(&format!("⟦say⟧{long}"));
    let first = reporter.next_frame(true).unwrap();
    assert_eq!(
        first.append.as_ref().map(|text| text.chars().count()),
        Some(LIVE_OUTPUT_APPEND_MAX_CHARS)
    );
    assert!(reporter.active(), "the rest is due on the next tick");
    // Closed with text still unsent: the rest follows, in order, then work resumes.
    let reply = closed(reporter.text("⟦/say⟧"));
    let rest = frames(&mut reporter);
    let (reply_tail, after_reply): (Vec<_>, Vec<_>) = rest
        .iter()
        .partition(|frame| frame.reply_message_id.is_some());
    let sizes: Vec<usize> = reply_tail
        .iter()
        .map(|frame| frame.append.as_ref().unwrap().chars().count())
        .collect();
    assert_eq!(sizes, [LIVE_OUTPUT_APPEND_MAX_CHARS, 10]);
    let shown: String = std::iter::once(&first)
        .chain(reply_tail.iter().copied())
        .filter_map(|frame| frame.append.clone())
        .collect();
    assert_eq!(shown, reply.body);
    assert!(
        reply_tail
            .iter()
            .all(|frame| frame.segment_id == first.segment_id)
    );
    assert_eq!(after_reply.len(), 1);
    assert_eq!(after_reply[0].state, LiveOutputState::Thinking);
    assert_ne!(after_reply[0].segment_id, first.segment_id);
    assert!(after_reply[0].work_message_id.is_some());
}

#[test]
fn a_non_final_reply_resumes_thinking_so_watchers_never_go_blank_mid_turn() {
    let mut reporter = reporter();
    reporter.turn_started();
    let initial_work = reporter.next_frame(true).unwrap().work_message_id.unwrap();

    assert!(reporter.text("⟦say⟧Ack, checking now.").is_empty());
    let streamed = reporter.next_frame(true).unwrap();
    assert_eq!(streamed.append.as_deref(), Some("Ack, checking now."));
    let reply_id = streamed.reply_message_id.clone().unwrap();

    // Closing a non-final reply with no remaining text still emits a fresh Thinking frame.
    let closed_reply = closed(reporter.text("⟦/say⟧"));
    assert_eq!(closed_reply.reply.message_id, reply_id);
    assert!(!closed_reply.final_reply);
    let resumed = reporter
        .next_frame(true)
        .expect("work row resumes immediately");
    assert_eq!(resumed.state, LiveOutputState::Thinking);
    assert_eq!(resumed.reply_message_id, None);
    assert_ne!(resumed.segment_id, streamed.segment_id);
    assert_ne!(
        resumed.work_message_id.as_deref(),
        Some(initial_work.as_str())
    );
    assert!(resumed.work_message_id.is_some());

    // Subsequent local text transitions Thinking -> Writing instead of being silently dropped.
    assert!(reporter.text("Thinking aloud locally.").is_empty());
    let writing = reporter
        .next_frame(true)
        .expect("local text reports Writing");
    assert_eq!(writing.state, LiveOutputState::Writing);
    assert_eq!(writing.append, None);
    assert_eq!(writing.work_message_id, resumed.work_message_id);
}

#[test]
fn a_reply_left_open_or_refused_is_abandoned_for_those_who_saw_it() {
    let mut reporter = reporter();
    reporter.turn_started();
    reporter.text("⟦say⟧half a rep");
    let shown = reporter.next_frame(true).unwrap();
    assert_eq!(reporter.turn_ended(), [ReplyEnd::Unclosed]);
    let after = frames(&mut reporter);
    assert_eq!(after.len(), 2);
    assert_eq!(after[0].reply_abandoned, Some(true));
    assert_eq!(after[0].reply_message_id, shown.reply_message_id);
    assert_eq!(after[0].segment_id, shown.segment_id);
    assert_eq!(after[0].append, None);
    assert_eq!(
        (after[1].state, after[1].reply_message_id.clone()),
        (LiveOutputState::Idle, None)
    );

    // A reply that closed and was then refused.
    reporter.turn_started();
    let reply = closed(reporter.text("⟦say⟧whole⟦/say⟧"));
    frames(&mut reporter);
    reporter.abandon(&reply.reply);
    assert!(reporter.active());
    let refused = reporter.next_frame(true).unwrap();
    assert_eq!(refused.reply_abandoned, Some(true));
    assert_eq!(
        refused.reply_message_id.as_deref(),
        Some(reply.reply.message_id.as_str())
    );

    // No one saw the next one: no one is told it was given up.
    reporter.text("⟦say⟧unseen");
    assert!(reporter.next_frame(false).is_none());
    assert_eq!(reporter.turn_ended(), [ReplyEnd::Unclosed]);
    assert!(reporter.next_frame(false).is_none());
    assert!(reporter.next_frame(true).is_none());
}

#[test]
fn an_empty_reply_sends_nothing_and_a_new_turn_ends_what_was_open() {
    let mut reporter = reporter();
    reporter.turn_started();
    assert_eq!(reporter.text("⟦say⟧ \n ⟦/say⟧"), [ReplyEnd::Empty]);
    reporter.text("⟦say⟧left open");
    // The last turn's end was never reported; the next one's start ends it.
    assert_eq!(reporter.turn_started(), [ReplyEnd::Unclosed]);
    assert_eq!(
        closed(reporter.text("⟦say⟧next⟦/say⟧")).body,
        "next",
        "the new turn's text starts outside any reply"
    );
}

#[test]
fn a_cross_channel_reply_never_streams_text_or_abandons_in_the_current_channel() {
    let mut reporter = reporter();
    reporter.turn_started();
    reporter.tool(Some("Read"), Some("README.md"), None);
    let before = frames(&mut reporter);
    let work_id = before.last().and_then(|f| f.work_message_id.clone());
    assert!(work_id.is_some());

    assert!(
        reporter
            .text(
                r#"⟦say channel:channel:2 launch attach:"/tmp/my shot.png" final⟧secret for channel 2"#
            )
            .is_empty()
    );
    let while_writing = frames(&mut reporter);
    assert!(
        while_writing
            .iter()
            .all(|frame| frame.append.is_none() && frame.reply_message_id.is_none()),
        "cross-channel words never appear in the current channel's live stream"
    );
    assert!(
        reporter.take_committed_work().is_empty(),
        "opening a cross-channel reply does not split the current channel's work span"
    );

    let reply = closed(reporter.text(" only⟦/say⟧"));
    assert_eq!(reply.body, "secret for channel 2 only");
    assert_eq!(reply.channel.as_deref(), Some("channel:2"));
    assert!(!reply.targets_channel(CHANNEL));
    assert!(reply.targets_channel("channel:2"));
    assert!(reply.launch);
    assert!(reply.final_reply);
    assert_eq!(reply.attachments, vec!["/tmp/my shot.png"]);
    assert!(frames(&mut reporter).is_empty());

    // An unclosed cross-channel reply emits no reply_abandoned frame locally.
    reporter.text("⟦say channel:channel:2⟧unfinished secret");
    assert!(
        frames(&mut reporter)
            .iter()
            .all(|frame| frame.append.is_none() && frame.reply_message_id.is_none())
    );
    assert_eq!(reporter.turn_ended(), [ReplyEnd::Unclosed]);
    assert!(
        frames(&mut reporter)
            .iter()
            .all(|frame| frame.reply_abandoned.is_none())
    );

    // Naming the current channel explicitly still streams locally as usual.
    reporter.turn_started();
    frames(&mut reporter);
    reporter.text(&format!("⟦say channel:{CHANNEL} wait⟧local text"));
    let local_frame = reporter.next_frame(true).unwrap();
    assert_eq!(local_frame.append.as_deref(), Some("local text"));
    assert!(local_frame.reply_message_id.is_some());
    let local_reply = closed(reporter.text("⟦/say⟧"));
    assert!(local_reply.targets_channel(CHANNEL));
    assert!(local_reply.wait);

    // An in-place edit streams in place under edit_message_id (never as a new reply bubble or reply_abandoned).
    reporter.turn_started();
    frames(&mut reporter);
    reporter.text("⟦say edit:m-99⟧updated body");
    let edit_frames = frames(&mut reporter);
    assert!(
        edit_frames.iter().all(|frame| frame.reply_message_id.is_none()),
        "in-place edit must never allocate a new reply row: {edit_frames:?}"
    );
    assert!(
        edit_frames.iter().any(|frame| {
            frame.edit_message_id.as_deref() == Some("m-99")
                && frame.edit_mode.as_deref() == Some("replace")
                && frame.append.as_deref() == Some("updated body")
        }),
        "in-place edit should stream directly into edit_message_id=m-99: {edit_frames:?}"
    );
    let edited = closed(reporter.text("⟦/say⟧"));
    assert_eq!(edited.edit.as_deref(), Some("m-99"));
    assert_eq!(edited.body, "updated body");
    reporter.text("⟦say edit:m-99⟧unclosed edit");
    frames(&mut reporter);
    assert_eq!(reporter.turn_ended(), [ReplyEnd::Unclosed]);
    let abandoned_frames = frames(&mut reporter);
    assert!(
        abandoned_frames
            .iter()
            .all(|frame| frame.reply_message_id.is_none()),
        "abandoned in-place edit must never name a reply row: {abandoned_frames:?}"
    );
    assert!(
        abandoned_frames.iter().any(|frame| {
            frame.reply_abandoned == Some(true)
                && frame.edit_message_id.as_deref() == Some("m-99")
        }),
        "unclosed in-place edit must emit reply_abandoned with edit_message_id=m-99 so watchers retract its preview: {abandoned_frames:?}"
    );
}

#[test]
fn a_question_opens_only_as_a_closed_card_and_never_streams_as_a_reply() {
    let mut reporter = reporter();
    reporter.turn_started();
    assert!(reporter.text("⟦say cho").is_empty());
    assert!(
        reporter
            .text("ose @Daniel option:Approve option:Decline by:2h otherwise:Decline⟧Proceed")
            .is_empty()
    );
    assert!(
        frames(&mut reporter)
            .iter()
            .all(|frame| frame.append.is_none() && frame.reply_message_id.is_none())
    );
    let card = closed(reporter.text("?⟦/say⟧"));
    let Some(MarkedControl::Question(question)) = card.control.as_deref() else {
        panic!("expected question control");
    };
    assert_eq!(question.verb, xmatrix_cli_channel::QuestionVerb::Choose);
    assert_eq!(question.who, "@Daniel");
    assert_eq!(question.options, ["Approve", "Decline"]);
    assert_eq!(question.by.as_deref(), Some("2h"));
    assert_eq!(question.otherwise.as_deref(), Some("Decline"));
    assert_eq!(card.body, "Proceed?");

    // Bodyless control actions close cleanly without being rejected as empty replies.
    let deleted = closed(reporter.text("⟦say delete:m-1⟧⟦/say⟧"));
    assert!(deleted.body.is_empty());
    assert_eq!(
        deleted.control.as_deref(),
        Some(&MarkedControl::DeleteMessage {
            message_id: "m-1".into(),
            channel: None,
            permanent: false,
        })
    );

    assert!(
        reporter
            .text("⟦say confirm @Daniel launch⟧Wrong action⟦/say⟧")
            .is_empty()
    );
    reporter.text("⟦say ask @Daniel⟧What changed?");
    assert_eq!(reporter.turn_ended(), [ReplyEnd::Unclosed]);
}

#[test]
fn a_marker_talked_about_in_code_is_not_a_reply() {
    let mut reporter = reporter();
    reporter.turn_started();
    assert!(reporter.text("Use `⟦say⟧ … ⟦/say⟧` to reply.").is_empty());
    assert!(
        frames(&mut reporter)
            .iter()
            .all(|frame| frame.append.is_none())
    );
}

#[tokio::test]
async fn traces_of_any_backend_report_the_turn_without_its_tool_input() {
    const TURN: &str = "c-live-observe-trace";
    let mut client = AgentInstanceConnectionClient::new(
        "ws://127.0.0.1:1/ws/agent-instances".into(),
        "token".into(),
        "builder".into(),
        "codex".into(),
        None,
    );
    let mut heard = client.event_rx.take().unwrap();
    let relay = Arc::new(client);
    let agent: SerializedAgent = serde_json::from_value(serde_json::json!({
        "id": "agent:1", "userId": "user:1", "name": "builder", "type": "codex",
        "email": "", "metadata": {}, "connectedAt": "", "lastSeenAt": "", "status": "online",
    }))
    .unwrap();
    let observe = |phase: &str, source: &str, payload: Value| {
        observe_trace(&relay, &agent, TURN, phase, source, &payload)
    };
    let state = || {
        let all = locked(&LIVE);
        let reporter = &all.get(TURN).unwrap().reporter;
        (
            reporter.state,
            reporter.tool_name.clone(),
            reporter.draft.as_ref().map(|draft| draft.text.clone()),
        )
    };
    assert!(!observe(
        "turn_started",
        "codex_app_server",
        serde_json::json!({})
    ));
    assert_eq!(state(), (LiveOutputState::Thinking, None, None));
    observe(
        "assistant_delta",
        "acp",
        serde_json::json!({ "delta": "⟦say⟧Half" }),
    );
    // Claude's text is reported from its stream, not from this trace of it.
    observe(
        "assistant_delta",
        CLAUDE_SOURCE,
        serde_json::json!({ "delta": " twice" }),
    );
    assert_eq!(
        state(),
        (LiveOutputState::Writing, None, Some("Half".into()))
    );
    observe(
        "tool_call",
        "acp",
        serde_json::json!({ "update": { "kind": "execute", "title": "rm -rf ./secret" } }),
    );
    assert_eq!(state().1.as_deref(), Some("execute"));
    observe(
        "tool_call_started",
        CLAUDE_SOURCE,
        serde_json::json!({ "item": { "name": "Bash", "input": { "command": "cat .env" } } }),
    );
    assert_eq!(state().1.as_deref(), Some("Bash"));
    observe("tool_result", CLAUDE_SOURCE, serde_json::json!({}));
    assert_eq!(state().0, LiveOutputState::Thinking);
    observe(
        "runtime_event",
        "codex_app_server",
        serde_json::json!({ "category": "tool", "status": "started", "summary": "ls -la" }),
    );
    assert_eq!((state().0, state().1), (LiveOutputState::Tool, None));

    // A turn a person stopped leaves its open reply unsent and unmentioned.
    assert!(observe(
        "turn_interrupted",
        "codex_app_server",
        serde_json::json!({})
    ));
    assert_eq!(state(), (LiveOutputState::Idle, None, None));
    assert!(heard.try_recv().is_err());
}

#[test]
fn only_a_tool_name_of_bounded_size_is_reported() {
    let mut reporter = reporter();
    reporter.tool(
        Some(&format!("mcp__server__{}\n", "x".repeat(200))),
        None,
        None,
    );
    let frame = reporter.next_frame(true).unwrap();
    let name = frame.tool_name.unwrap();
    assert_eq!(name.chars().count(), TOOL_NAME_MAX_CHARS);
    assert!(!name.contains('\n'));
    reporter.tool(Some(""), None, None);
    assert_eq!(reporter.next_frame(true).unwrap().tool_name, None);
}

#[test]
fn tool_detail_is_single_line_bounded_and_redacts_secrets() {
    assert_eq!(
        sanitize_tool_detail("curl -H 'Authorization: Bearer secret123' https://user:pass@example.com/api?token=abc&q=1\nsecond line").as_deref(),
        Some("curl -H 'Authorization: Bearer [redacted]' https://[redacted]@example.com/api?token=[redacted]&q=1")
    );
    assert_eq!(
        sanitize_tool_detail("OPENAI_API_KEY=sk-1234567890abcdef --password supersecret")
            .as_deref(),
        Some("OPENAI_API_KEY=[redacted] --password [redacted]")
    );
    let long = sanitize_tool_detail(&"a".repeat(250)).unwrap();
    assert_eq!(long.chars().count(), LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS);
    assert!(long.ends_with('…'));
    assert_eq!(sanitize_tool_detail("   \n\t  "), None);
}

#[test]
fn work_span_commits_before_reply_and_rotates_work_message_id_while_skipping_empty_turns() {
    let mut reporter = reporter();
    // Silent-skip turn (no tool steps, no reply): commits nothing.
    reporter.turn_started();
    let first_id = reporter.next_frame(true).unwrap().work_message_id.unwrap();
    reporter.turn_ended();
    assert!(reporter.take_committed_work().is_empty());

    // Turn with Claude-style 2-phase tool enrichment + reply + follow-up tool:
    reporter.turn_started();
    let span1 = reporter.next_frame(true).unwrap().work_message_id.unwrap();
    assert_ne!(span1, first_id);

    reporter.tool(Some("Read"), None, None);
    let _ = reporter.next_frame(true);
    // Enriching the active tool adds detail without double-counting the step.
    reporter.tool(Some("Read"), Some("packages/hub/src/index.ts"), None);
    let enriched = reporter.next_frame(true).unwrap();
    assert_eq!(enriched.work_message_id.as_deref(), Some(span1.as_str()));
    assert_eq!(
        enriched.tool_detail.as_deref(),
        Some("packages/hub/src/index.ts")
    );

    // Opening a marked reply commits span1 ahead of the reply.
    assert!(reporter.text("⟦say final⟧Done.⟦/say⟧").len() == 1);
    let reply_frames = frames(&mut reporter);
    assert_eq!(reply_frames.len(), 1);
    assert_eq!(reply_frames[0].append.as_deref(), Some("Done."));
    assert_eq!(reply_frames[0].work_message_id, None);
    let committed = reporter.take_committed_work();
    assert_eq!(committed.len(), 1);
    assert_eq!(committed[0].message_id, span1);
    match &committed[0].activity {
        ChannelActivity::Work { steps, .. } => {
            assert_eq!(steps.len(), 1);
            assert_eq!(steps[0].tool, "Read");
            assert_eq!(
                steps[0].detail.as_deref(),
                Some("packages/hub/src/index.ts")
            );
        }
        other => panic!("expected work activity, got {other:?}"),
    }

    // Subsequent work starts under a brand new work_message_id.
    reporter.tool(Some("Bash"), Some("cargo test"), None);
    let span2_frame = reporter.next_frame(true).unwrap();
    let span2 = span2_frame.work_message_id.unwrap();
    assert_ne!(span2, span1);
    assert_eq!(span2_frame.tool_detail.as_deref(), Some("cargo test"));

    reporter.turn_ended();
    let committed_after = reporter.take_committed_work();
    assert_eq!(committed_after.len(), 1);
    assert_eq!(committed_after[0].message_id, span2);
}

#[test]
fn multi_turn_edit_reuses_evaluation_id_and_binds_subject_block_while_noop_stays_unanchored() {
    let extract_work_ids = |committed: &[CommittedWork]| {
        assert_eq!(committed.len(), 1);
        match &committed[0].activity {
            ChannelActivity::Work {
                evaluation_id,
                turn_id,
                subject_block_id,
                ..
            } => (
                evaluation_id.clone(),
                turn_id.clone(),
                subject_block_id.clone(),
            ),
            other => panic!("expected work activity, got {other:?}"),
        }
    };

    let mut reporter = reporter();

    // Turn 1: edits block-13 in place.
    reporter.turn_started();
    reporter.tool(Some("Read"), Some("a.ts"), None);
    let _ = reporter.text("⟦doc edit:block-13⟧Progress v1⟦/doc⟧");
    reporter.turn_ended();
    let (eval_id_1, turn_id_1, subject_1) = extract_work_ids(&reporter.take_committed_work());
    assert_eq!(subject_1.as_deref(), Some("block-13"));
    assert!(eval_id_1.is_some());

    // Turn 2: edits the same block-13 again -> reuses the SAME evaluation_id with a distinct turn_id.
    reporter.turn_started();
    reporter.tool(Some("Bash"), Some("pnpm test"), None);
    let _ = reporter.text("⟦doc edit:block-13 final⟧Progress v2⟦/doc⟧");
    reporter.turn_ended();
    let (eval_id_2, turn_id_2, subject_2) = extract_work_ids(&reporter.take_committed_work());
    assert_eq!(subject_2.as_deref(), Some("block-13"));
    assert_eq!(eval_id_2, eval_id_1, "multi-turn edits on one block fold under one evaluationId");
    assert_ne!(turn_id_2, turn_id_1, "each turn keeps its own idempotent turnId");

    // Turn 3: read-only identity check with no doc edit -> subject_block_id stays None.
    reporter.turn_started();
    reporter.tool(Some("Bash"), Some("gh pr checks"), None);
    reporter.turn_ended();
    let (_eval_id_3, _turn_id_3, subject_3) = extract_work_ids(&reporter.take_committed_work());
    assert_eq!(subject_3.as_deref(), None);
}

#[test]
fn tool_diff_streams_enriches_on_completion_and_respects_span_budget() {
    let mut reporter = reporter();
    reporter.turn_started();
    let _ = reporter.next_frame(true);

    // Claude 2-phase Edit: start with name only, then enrich with path + diff.
    reporter.tool(Some("Edit"), None, None);
    let _ = reporter.next_frame(true);
    reporter.tool(
        Some("Edit"),
        Some("apps/web/src/a.tsx"),
        Some("-const old = 1;\n+const next = 2;"),
    );
    let live_edit = reporter.next_frame(true).unwrap();
    assert_eq!(live_edit.tool_detail.as_deref(), Some("apps/web/src/a.tsx"));
    assert_eq!(
        live_edit.tool_diff.as_deref(),
        Some("-const old = 1;\n+const next = 2;")
    );

    // Codex/ACP completion-time enrichment queues the enriched tool frame before Thinking.
    reporter.thinking();
    let _ = reporter.next_frame(true);
    reporter.tool(Some("fileChange"), None, None);
    let _ = reporter.next_frame(true);
    reporter.enrich_tool(
        Some("fileChange"),
        Some("apps/web/src/b.tsx"),
        Some("@@ -1 +1 @@\n-a\n+b"),
        true,
    );
    let queued = frames(&mut reporter);
    assert_eq!(queued.len(), 2);
    assert_eq!(queued[0].state, LiveOutputState::Tool);
    assert_eq!(queued[0].tool_detail.as_deref(), Some("apps/web/src/b.tsx"));
    assert_eq!(queued[0].tool_diff.as_deref(), Some("@@ -1 +1 @@\n-a\n+b"));
    assert_eq!(queued[1].state, LiveOutputState::Thinking);
    assert_eq!(queued[1].tool_diff, None);

    reporter.turn_ended();
    let committed = reporter.take_committed_work();
    assert_eq!(committed.len(), 1);
    match &committed[0].activity {
        ChannelActivity::Work { steps, .. } => {
            assert_eq!(steps.len(), 2);
            assert_eq!(
                steps[0].diff.as_deref(),
                Some("-const old = 1;\n+const next = 2;")
            );
            assert_eq!(steps[1].diff.as_deref(), Some("@@ -1 +1 @@\n-a\n+b"));
        }
        other => panic!("expected work activity, got {other:?}"),
    }

    // Span total diff budget caps cumulative diffs across many edits.
    reporter.turn_started();
    let big = "+".repeat(LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS);
    for idx in 0..8 {
        reporter.tool(Some("Write"), Some(&format!("f{idx}.ts")), Some(&big));
        reporter.thinking();
    }
    reporter.turn_ended();
    let capped = reporter.take_committed_work();
    let total = committed_work_diff_chars(&capped[0]);
    assert!(total <= WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS);
    assert!(total > 0);
}

fn committed_work_diff_chars(committed: &CommittedWork) -> usize {
    match &committed.activity {
        ChannelActivity::Work { steps, .. } => steps
            .iter()
            .filter_map(|s| s.diff.as_ref())
            .map(|d| d.chars().count())
            .sum(),
        other => panic!("expected work activity, got {other:?}"),
    }
}

#[test]
fn repeated_unfitted_enrich_tool_diffs_never_drift_past_span_diff_budget() {
    let mut reporter = reporter();
    reporter.turn_started();
    // Fill 23,850 chars across 6 steps, then add a 50-char diff step (total 23,900).
    let full = "+".repeat(LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS);
    for idx in 0..5 {
        reporter.tool(Some("Edit"), Some(&format!("a{idx}.rs")), Some(&full));
        reporter.thinking();
    }
    let near = "+".repeat(3_850);
    reporter.tool(Some("Edit"), Some("near.rs"), Some(&near));
    reporter.thinking();
    let tiny = "+".repeat(50);
    reporter.tool(Some("Edit"), Some("tiny.rs"), Some(&tiny));

    // Repeated streaming enrich_tool calls with a 500-char diff cannot fit into the
    // remaining 150-char budget (< 200 truncation floor), so the 50-char diff stays on
    // the step and must NOT subtract 50 from the budget on each rejected attempt.
    let bigger = "+".repeat(500);
    for _ in 0..8 {
        reporter.enrich_tool(Some("Edit"), Some("tiny.rs"), Some(&bigger), false);
    }
    reporter.thinking();
    reporter.tool(Some("Edit"), Some("overflow.rs"), Some(&bigger));
    reporter.turn_ended();

    let committed = reporter.take_committed_work();
    assert_eq!(committed.len(), 1);
    let total = committed_work_diff_chars(&committed[0]);
    assert!(
        total <= WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS,
        "total diff chars {total} exceeded budget {WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS}"
    );
}

#[test]
fn bom_is_stripped_from_tool_name_and_detail_to_match_hub_trim() {
    let mut reporter = reporter();
    reporter.turn_started();
    reporter.tool(Some("\u{FEFF}Edit\u{FEFF}"), Some("\u{FEFF}src/lib.rs\u{FEFF}"), None);
    reporter.turn_ended();
    let committed = reporter.take_committed_work();
    match &committed[0].activity {
        ChannelActivity::Work { steps, .. } => {
            assert_eq!(steps[0].tool, "Edit");
            assert_eq!(steps[0].detail.as_deref(), Some("src/lib.rs"));
        }
        other => panic!("expected work activity, got {other:?}"),
    }
}

#[test]
fn in_place_edit_draft_sets_anchor_message_id_on_live_frames() {
    let mut reporter = reporter();
    reporter.turn_started();
    assert!(
        reporter
            .text("⟦say edit:block-42⟧Rewriting block")
            .is_empty()
    );
    let queued = frames(&mut reporter);
    assert!(
        queued
            .iter()
            .any(|frame| frame.anchor_message_id.as_deref() == Some("block-42")),
        "expected live frame to carry anchor_message_id=block-42: {queued:?}"
    );
    let editing_presence = queued
        .iter()
        .find_map(|frame| frame.working_presence.as_ref())
        .expect("expected working_presence on editing frame");
    assert_eq!(editing_presence.verb, "editing");
    assert_eq!(editing_presence.block_id.as_deref(), Some("block-42"));
    assert!(editing_presence.since.is_some());

    let _ = reporter.text("⟦/say⟧");
    reporter.turn_ended();
    let ended = frames(&mut reporter);
    assert!(ended.iter().all(|frame| frame.anchor_message_id.is_none()));
    let idle_presence = ended
        .last()
        .and_then(|frame| frame.working_presence.as_ref())
        .expect("expected idle working_presence on turn_ended");
    assert_eq!(idle_presence.verb, "idle");
    assert_eq!(idle_presence.block_id, None);
}

#[test]
fn non_final_write_and_edit_keep_subsequent_thinking_and_tool_anchored_to_block() {
    let mut reporter = reporter();
    reporter.set_trigger_message_id(Some("trigger-1".into()));
    reporter.turn_started();
    let _ = frames(&mut reporter);

    // Agent edits block-2 non-finally, then runs a tool.
    let closed = reporter.text("⟦doc edit:block-2⟧Progress update⟦/doc⟧");
    assert_eq!(closed.len(), 1);
    let after_edit = frames(&mut reporter);
    let think_frame = after_edit.last().expect("thinking frame after non-final edit");
    assert_eq!(think_frame.anchor_message_id.as_deref(), Some("block-2"));
    assert_eq!(
        think_frame
            .working_presence
            .as_ref()
            .and_then(|wp| wp.block_id.as_deref()),
        Some("block-2")
    );

    reporter.tool(Some("Bash"), Some("playwright"), None);
    let tool_frames = frames(&mut reporter);
    let tool_frame = tool_frames.last().expect("tool frame");
    assert_eq!(tool_frame.anchor_message_id.as_deref(), Some("block-2"));
    assert_eq!(
        tool_frame
            .working_presence
            .as_ref()
            .and_then(|wp| wp.block_id.as_deref()),
        Some("block-2")
    );
}

#[test]
fn working_presence_tracks_block_priority_sanitized_object_and_phase_since() {
    let mut reporter = reporter();
    reporter.set_trigger_message_id(Some("trigger-1".into()));
    reporter.turn_started();
    let thinking = frames(&mut reporter);
    let think_frame = thinking.last().expect("thinking frame");
    let think_wp = think_frame
        .working_presence
        .as_ref()
        .expect("thinking working_presence");
    assert_eq!(think_wp.verb, "thinking");
    // WorkSpan is active during turn_started, so work_message_id takes priority over trigger_message_id.
    assert_eq!(
        think_wp.block_id.as_deref(),
        think_frame.work_message_id.as_deref()
    );
    let think_since = think_wp.since.expect("phase since");
    assert_eq!(think_frame.phase_since, Some(think_since));

    reporter.tool(Some("Bash"), Some("pnpm test"), None);
    let tool_frames = frames(&mut reporter);
    let tool_frame = tool_frames.last().expect("tool frame");
    let tool_wp = tool_frame
        .working_presence
        .as_ref()
        .expect("tool working_presence");
    assert_eq!(tool_wp.verb, "tool");
    assert_eq!(tool_wp.object.as_deref(), Some("Bash · pnpm test"));
    let tool_since = tool_wp.since.expect("tool phase since");
    assert!(tool_since >= think_since);
    assert_eq!(tool_frame.phase_since, Some(tool_since));

    // Streaming a new reply switches blockId to reply_message_id and verb to writing.
    assert!(reporter.text("⟦say⟧Hello world").is_empty());
    let reply_frames = frames(&mut reporter);
    let reply_frame = reply_frames.last().expect("reply frame");
    let reply_wp = reply_frame
        .working_presence
        .as_ref()
        .expect("reply working_presence");
    assert_eq!(reply_wp.verb, "writing");
    assert_eq!(reply_wp.block_id, reply_frame.reply_message_id);
    let reply_since = reply_wp.since.expect("writing phase since");
    assert!(reply_since >= tool_since);
    assert_eq!(reply_frame.phase_since, Some(reply_since));
}

#[test]
fn parallel_tools_keep_running_tool_active_until_all_finish() {
    let mut reporter = reporter();
    reporter.turn_started();
    frames(&mut reporter);

    // Start a long-running Bash tool and a fast concurrent Read tool.
    reporter.tool_with_id(Some("call-bash"), Some("Bash"), Some("cargo test"), None, false);
    let bash_started = frames(&mut reporter).last().unwrap().phase_since.unwrap();

    reporter.tool_with_id(Some("call-read"), Some("Read"), Some("src/lib.rs"), None, false);
    let read_frame = frames(&mut reporter).pop().unwrap();
    assert_eq!(read_frame.state, LiveOutputState::Tool);
    assert_eq!(read_frame.tool_name.as_deref(), Some("Read"));

    // When the fast Read finishes while Bash is still running, stay in Tool(Bash) — NEVER flip to Thinking!
    reporter.enrich_tool_with_id(Some("call-read"), Some("Read"), None, None, true);
    let after_read = frames(&mut reporter).pop().unwrap();
    assert_eq!(after_read.state, LiveOutputState::Tool);
    assert_eq!(after_read.tool_name.as_deref(), Some("Bash"));
    assert_eq!(after_read.tool_detail.as_deref(), Some("cargo test"));
    assert_eq!(after_read.phase_since, Some(bash_started));

    // Only when the last active tool finishes do we transition to Thinking.
    reporter.enrich_tool_with_id(Some("call-bash"), Some("Bash"), None, None, true);
    let after_bash = frames(&mut reporter).pop().unwrap();
    assert_eq!(after_bash.state, LiveOutputState::Thinking);
    assert!(after_bash.phase_since.unwrap() >= bash_started);
}

#[test]
fn streaming_and_closed_reply_share_one_placement_decision_for_after_under_default_and_tail() {
    let mut reporter = reporter();
    reporter.turn_started();
    frames(&mut reporter);

    // 1. Explicit `after:b-1` matches across live frames and ClosedReply.
    assert!(reporter.text("⟦say after:b-1⟧Inserted after b-1").is_empty());
    let after_frames = frames(&mut reporter);
    assert!(after_frames.iter().any(|f| {
        f.reply_message_id.is_some()
            && f.reply_after_message_id.as_deref() == Some("b-1")
            && f.reply_under_message_id.is_none()
    }));
    let after_closed = closed(reporter.text("⟦/say⟧"));
    assert_eq!(after_closed.after.as_deref(), Some("b-1"));
    assert_eq!(after_closed.under, None);
    assert!(after_closed.explicit_placement);

    // 2. Explicit `under:b-2` matches across live frames and ClosedReply.
    assert!(reporter.text("⟦say under:b-2⟧Child under b-2").is_empty());
    let under_frames = frames(&mut reporter);
    assert!(under_frames.iter().any(|f| {
        f.reply_message_id.is_some()
            && f.reply_under_message_id.as_deref() == Some("b-2")
            && f.reply_after_message_id.is_none()
    }));
    let under_closed = closed(reporter.text("⟦/say⟧"));
    assert_eq!(under_closed.under.as_deref(), Some("b-2"));
    assert_eq!(under_closed.after, None);
    assert!(under_closed.explicit_placement);

    // 3. A normal turn without an anchor streams and commits at the tail.
    assert!(reporter.text("⟦say final⟧Tail conclusion").is_empty());
    let tail_frames = frames(&mut reporter);
    assert!(tail_frames.iter().any(|f| {
        f.reply_message_id.is_some()
            && f.reply_after_message_id.is_none()
            && f.reply_under_message_id.is_none()
    }));
    let tail_closed = closed(reporter.text("⟦/say⟧"));
    assert_eq!(tail_closed.after, None);
    assert_eq!(tail_closed.under, None);
    assert!(!tail_closed.explicit_placement);

    // 4. A top-level edit streams and commits under its anchor.
    reporter.set_default_reply_placement(Some(DraftPlacement::Under("m-mid".into())));
    assert!(reporter.text("⟦say final⟧In-place answer").is_empty());
    let mid_frames = frames(&mut reporter);
    assert!(mid_frames.iter().any(|f| {
        f.reply_message_id.is_some()
            && f.reply_under_message_id.as_deref() == Some("m-mid")
            && f.reply_after_message_id.is_none()
    }));
    let mid_closed = closed(reporter.text("⟦/say⟧"));
    assert_eq!(mid_closed.under.as_deref(), Some("m-mid"));
    assert_eq!(mid_closed.after, None);
    assert!(!mid_closed.explicit_placement);

    // 5. A child edit streams and commits immediately after that child.
    reporter.set_default_reply_placement(Some(DraftPlacement::After("m-child".into())));
    assert!(reporter.text("⟦say final⟧Answer at the child").is_empty());
    assert!(frames(&mut reporter).iter().any(|frame| {
        frame.reply_message_id.is_some()
            && frame.reply_after_message_id.as_deref() == Some("m-child")
            && frame.reply_under_message_id.is_none()
    }));
    let child_closed = closed(reporter.text("⟦/say⟧"));
    assert_eq!(child_closed.after.as_deref(), Some("m-child"));
    assert_eq!(child_closed.under, None);
    assert!(!child_closed.explicit_placement);
}

#[tokio::test]
async fn marked_replies_still_parse_when_hub_advertises_page_assistant_output() {
    use futures_util::{SinkExt as _, StreamExt as _};
    use xmatrix_cli_core::page_assistant_output::CAPABILITY as PAGE_OUTPUT_CAPABILITY;
    use xmatrix_cli_core::protocol::AgentInstanceServerMessage;

    const CHANNEL: &str = "c-live-page-output-cap-does-not-swallow-say";
    let _ = rustls::crypto::ring::default_provider().install_default();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let agent: SerializedAgent = serde_json::from_value(serde_json::json!({
        "id": "agent:1", "userId": "user:1", "name": "antigravity", "type": "antigravity",
        "email": "", "metadata": {}, "connectedAt": "", "lastSeenAt": "", "status": "online",
    }))
    .unwrap();
    let connected_agent = agent.clone();
    let (ws_frame_tx, mut ws_frame_rx) = tokio::sync::mpsc::unbounded_channel::<Value>();
    let server = tokio::spawn(async move {
        let (ws_stream, _) = listener.accept().await.unwrap();
        let mut ws = tokio_tungstenite::accept_async(ws_stream).await.unwrap();
        let _connect = ws.next().await;
        let connected = serde_json::to_string(&AgentInstanceServerMessage::AgentInstanceConnected {
            agent: connected_agent,
            peers: Vec::new(),
            hub_version: None,
            hub_release_channel: None,
            hub_capabilities: Some(vec![PAGE_OUTPUT_CAPABILITY.into()]),
        })
        .unwrap();
        ws.send(tokio_tungstenite::tungstenite::Message::Text(connected.into()))
            .await
            .unwrap();
        let wanted = serde_json::to_string(&AgentInstanceServerMessage::LiveOutputWanted {
            channel_id: CHANNEL.into(),
            for_ms: 60_000,
        })
        .unwrap();
        ws.send(tokio_tungstenite::tungstenite::Message::Text(wanted.into()))
            .await
            .unwrap();
        while let Some(Ok(message)) = ws.next().await {
            if let Ok(text) = message.into_text()
                && let Ok(value) = serde_json::from_str::<Value>(&text)
            {
                let _ = ws_frame_tx.send(value);
            }
        }
    });

    let mut client = AgentInstanceConnectionClient::new(
        format!("ws://{address}/ws/agent-instances"),
        "token".into(),
        "antigravity".into(),
        "antigravity".into(),
        None,
    );
    let mut heard = client.event_rx.take().unwrap();
    let relay = Arc::new(client);
    relay.register().await.unwrap();
    assert!(relay.hub_accepts(PAGE_OUTPUT_CAPABILITY));
    // Wait for the watcher signal to land on the relay connection.
    tokio::time::timeout(Duration::from_secs(2), async {
        while !relay.live_output_wanted(CHANNEL) {
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await
    .expect("live_output_wanted received");

    // Drive the real trace pipeline: turn_started enables runtime_page_output for this Channel.
    crate::runtime_presence_updates::send_llm_trace_with_source(
        &relay,
        CHANNEL,
        "turn_started",
        "acp",
        &agent,
        None,
        None,
        serde_json::json!({}),
    )
    .await;
    assert!(
        crate::runtime_page_output::enabled(CHANNEL),
        "precondition: Hub page_assistant_output_v1 enables runtime_page_output on ordinary Channels"
    );
    assert!(
        !writes_a_page(CHANNEL),
        "an ordinary Channel turn is not a Page co-write turn"
    );

    // ACP/Codex trace path: marked reply must enter SayParser and stream as live reply text.
    crate::runtime_presence_updates::send_llm_trace_with_source(
        &relay,
        CHANNEL,
        "assistant_delta",
        "acp",
        &agent,
        None,
        None,
        serde_json::json!({ "delta": "⟦say⟧Hello from ACP" }),
    )
    .await;
    let streamed_frame = tokio::time::timeout(Duration::from_secs(2), async {
        while let Some(frame) = ws_frame_rx.recv().await {
            if frame["type"] == "live_output"
                && frame["append"].as_str() == Some("Hello from ACP")
                && frame["replyMessageId"].is_string()
            {
                return frame;
            }
        }
        panic!("websocket closed before marked reply streamed");
    })
    .await
    .expect("marked reply must stream when page_assistant_output_v1 is enabled");
    assert_eq!(streamed_frame["state"], "writing");

    // Closing the turn with an unclosed ⟦say⟧ proves ends reach runtime_marked_reply::ended.
    crate::runtime_presence_updates::send_llm_trace_with_source(
        &relay,
        CHANNEL,
        "turn_completed",
        "acp",
        &agent,
        None,
        None,
        serde_json::json!({}),
    )
    .await;
    let unclosed_notice = tokio::time::timeout(Duration::from_secs(2), async {
        while let Some(event) = heard.recv().await {
            if let xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent::PageCoWrite(
                xmatrix_cli_core::page_co_write::PageCoWriteEvent::Outcome { prompt, .. },
            ) = event
                && prompt.contains("never closed with ⟦/doc⟧")
            {
                return prompt;
            }
        }
        panic!("event channel closed before unclosed reply notice");
    })
    .await
    .expect("runtime_marked_reply must receive ReplyEnd from ordinary Channel turns");
    assert!(unclosed_notice.contains("[Reply]"));

    // Claude direct streaming path must also parse ⟦say⟧ while page_assistant_output_v1 is enabled.
    text_with_message_id(&relay, &agent, CHANNEL, None, "⟦say⟧Streaming from Claude");
    {
        let all = locked(&LIVE);
        let draft = all
            .get(CHANNEL)
            .and_then(|live| live.reporter.draft.as_ref())
            .map(|draft| draft.text.as_str());
        assert_eq!(draft, Some("Streaming from Claude"));
    }
    observe_trace(&relay, &agent, CHANNEL, "turn_interrupted", "acp", &serde_json::json!({}));

    // Negative boundary: while a Page co-write turn IS answering, ⟦say⟧ stays page text.
    crate::runtime_page_co_write::follow(
        &relay,
        CHANNEL,
        &xmatrix_cli_core::protocol::ChannelPageCoWrite {
            version: 1,
            space_id: "space-1".into(),
            page_id: "page-1".into(),
            active: true,
        },
        false,
    );
    crate::runtime_page_co_write::turn_queued(CHANNEL, 1);
    crate::runtime_presence_updates::send_llm_trace_with_source(
        &relay,
        CHANNEL,
        "turn_started",
        "acp",
        &agent,
        None,
        None,
        serde_json::json!({}),
    )
    .await;
    assert!(writes_a_page(CHANNEL));
    crate::runtime_presence_updates::send_llm_trace_with_source(
        &relay,
        CHANNEL,
        "assistant_delta",
        "acp",
        &agent,
        None,
        None,
        serde_json::json!({ "delta": "⟦say⟧Not a channel reply" }),
    )
    .await;
    {
        let all = locked(&LIVE);
        assert!(
            all.get(CHANNEL)
                .and_then(|live| live.reporter.draft.as_ref())
                .is_none(),
            "Page co-write turns must not open a marked reply draft"
        );
    }
    crate::runtime_presence_updates::send_llm_trace_with_source(
        &relay,
        CHANNEL,
        "turn_completed",
        "acp",
        &agent,
        None,
        None,
        serde_json::json!({}),
    )
    .await;
    assert!(!writes_a_page(CHANNEL));

    server.abort();
}

#[test]
fn work_span_checkpoints_coalesce_in_progress_steps_and_diffs_then_finalize() {
    let mut reporter = reporter();
    reporter.turn_started();
    let start_frame = reporter.next_frame(true).unwrap();
    let work_id = start_frame.work_message_id.unwrap();
    let t0 = std::time::Instant::now();
    assert!(
        reporter
            .take_due_work_checkpoint(t0 + Duration::from_secs(10))
            .is_none(),
        "zero-step spans never emit noisy checkpoints"
    );

    reporter.tool(Some("Read"), Some("src/app.tsx"), None);
    assert!(
        reporter.take_due_work_checkpoint(t0).is_none(),
        "first checkpoint coalesces briefly so fast detail/diff updates fold in"
    );
    reporter.enrich_tool(Some("Edit"), Some("src/app.tsx"), Some("-a\n+b"), false);

    let first = reporter
        .take_due_work_checkpoint(t0 + WORK_CHECKPOINT_FIRST_DELAY + Duration::from_millis(50))
        .expect("first checkpoint flushes after coalesce delay");
    assert_eq!(first.message_id, work_id);
    match &first.activity {
        ChannelActivity::Work {
            steps, in_progress, ..
        } => {
            assert_eq!(*in_progress, Some(true));
            assert_eq!(steps.len(), 1);
            assert_eq!(steps[0].diff.as_deref(), Some("-a\n+b"));
        }
        other => panic!("expected work activity, got {other:?}"),
    }
    assert!(
        reporter
            .take_due_work_checkpoint(t0 + Duration::from_secs(10))
            .is_none(),
        "clean span emits no redundant checkpoints"
    );

    let t1 = t0 + WORK_CHECKPOINT_FIRST_DELAY + Duration::from_millis(50);
    reporter.tool(Some("Bash"), Some("cargo test"), None);
    assert!(
        reporter
            .take_due_work_checkpoint(t1 + Duration::from_secs(5))
            .is_none(),
        "subsequent checkpoints respect WORK_CHECKPOINT_EVERY (10s)"
    );
    let second = reporter
        .take_due_work_checkpoint(t1 + WORK_CHECKPOINT_EVERY + Duration::from_millis(50))
        .expect("second checkpoint flushes with both steps");
    assert_eq!(second.message_id, work_id);
    match &second.activity {
        ChannelActivity::Work {
            steps, in_progress, ..
        } => {
            assert_eq!(*in_progress, Some(true));
            assert_eq!(steps.len(), 2);
            assert_eq!(steps[1].tool, "Bash");
        }
        other => panic!("expected work activity, got {other:?}"),
    }

    reporter.turn_ended();
    let finalized = reporter.take_committed_work();
    assert_eq!(finalized.len(), 1);
    assert_eq!(finalized[0].message_id, work_id);
    match &finalized[0].activity {
        ChannelActivity::Work {
            steps, in_progress, ..
        } => {
            assert_eq!(*in_progress, None);
            assert_eq!(steps.len(), 2);
            assert_eq!(steps[0].diff.as_deref(), Some("-a\n+b"));
        }
        other => panic!("expected work activity, got {other:?}"),
    }
}

#[test]
fn interrupted_turn_keeps_closed_say_discards_unclosed_and_retracts_preview() {
    let mut reporter = reporter();
    reporter.turn_started();
    let closed_ends = reporter.text("⟦say⟧done block⟦/say⟧⟦say⟧partial streaming");
    let closed_reply = closed(closed_ends);
    assert_eq!(closed_reply.body, "done block");
    let _streaming_frames = frames(&mut reporter);

    // Interrupt ends the turn: unclosed block is dropped (ReplyEnd::Unclosed),
    // its streaming preview is abandoned (`reply_abandoned: Some(true)`), and
    // the live state transitions to Idle.
    let ended = reporter.turn_ended();
    assert_eq!(ended, [ReplyEnd::Unclosed]);
    let end_frames = frames(&mut reporter);
    assert!(
        end_frames.iter().any(|frame| frame.reply_abandoned == Some(true)),
        "interrupted turn must retract the unclosed streaming preview"
    );
    assert_eq!(
        end_frames.last().map(|frame| frame.state),
        Some(LiveOutputState::Idle),
        "interrupted turn must emit Idle frame"
    );
}

#[test]
fn status_marker_updates_the_cursor_and_does_not_post_a_block() {
    let mut reporter = reporter();
    reporter.turn_started();
    let status_ends = reporter.text("⟦status⟧Running Wave 2 tests⟦/status⟧");
    assert!(
        status_ends.is_empty(),
        "a status line stays on the cursor"
    );
    let status_frames = frames(&mut reporter);
    assert!(status_frames.iter().any(|frame| {
        frame.state == LiveOutputState::Tool
            && frame.tool_name.as_deref() == Some("status")
            && frame.tool_detail.as_deref() == Some("Running Wave 2 tests")
            && frame.reply_message_id.is_none()
    }));

    let invalid_ends = reporter.text("⟦doc⟧missing target⟦/doc⟧");
    assert_eq!(invalid_ends.len(), 1);
    assert!(matches!(
        &invalid_ends[0],
        ReplyEnd::Invalid { header, reason }
            if header == "⟦doc⟧" && reason.contains("Missing required target")
    ));
}

#[test]
fn unmarked_text_and_provider_quota_errors_never_enter_channel_body() {
    let adversarial_inputs = [
        "⚠ Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 82h38m6s.",
        "截图显示状态和补丁标记进了正文。我会核对 Channel 回读，再把原验收块改成实际结果。",
        "Checked the two latest channels. Both runs wrote progress only as local text, so nobody saw it.\n\nSecond bare paragraph with more than forty non-whitespace characters.",
        "Use `⟦doc edit:self⟧quoted inside inline code⟦/doc⟧` to reply.\n\n```md\n⟦doc append⟧quoted inside fenced code⟦/doc⟧\n```",
        "⟦status⟧Cursor status with `tick` and more than forty non-whitespace characters here",
        "⟦doc⟧missing target with more than forty non-whitespace characters inside invalid block⟦/doc⟧",
        "⟦doc edit:self⟧Unclosed block with more than forty non-whitespace characters that never closes",
        "<<<\nraw patch hunk outside any doc marker with plenty of text\n===\nreplacement\n>>>",
    ];

    for input in adversarial_inputs {
        let mut reporter = reporter();
        reporter.turn_started();
        // Stream chunk-by-chunk (2 chars per chunk) across a paragraph break, tool call,
        // thinking boundary, and turn end: NO Closed reply and NO streamed preview append
        // may ever be emitted from any unmarked or unclosed/invalid input.
        let mut all_ends = Vec::new();
        let chars: Vec<char> = input.chars().collect();
        for chunk in chars.chunks(2) {
            let s: String = chunk.iter().collect();
            all_ends.extend(reporter.text(&s));
            let emitted_frames = frames(&mut reporter);
            if !input.starts_with("⟦doc edit:self⟧") {
                assert!(
                    emitted_frames.iter().all(|f| f.append.is_none()),
                    "non-doc input must never stream preview text: {input:?} -> {emitted_frames:?}"
                );
            }
        }
        all_ends.extend(reporter.tool(Some("Bash"), Some("git status"), None));
        all_ends.extend(reporter.thinking());
        let (turn_ends, _) = reporter.turn_ended_with_summary();
        all_ends.extend(turn_ends);
        assert!(
            !all_ends.iter().any(|e| matches!(e, ReplyEnd::Closed(_))),
            "unmarked/invalid/unclosed input leaked a Closed Channel reply: {input:?} -> {all_ends:?}"
        );
    }
}

#[test]
fn beta_286_unclosed_backtick_or_doc_before_tool_never_leaks_status_or_patch_markup() {
    let leaking_prefixes = [
        "`xmatrix --version",
        "```sh\nxmatrix --version",
        "⟦doc edit:self⟧`xmatrix --version",
        "⟦doc⟧missing target `xmatrix --version",
        "⟦status⟧old status `xmatrix --version",
    ];

    for prefix in leaking_prefixes {
        let mut reporter = reporter();
        reporter.set_default_reply_placement(Some(DraftPlacement::Under("trigger-1".into())));
        reporter.turn_started();

        // First, establish a real living block via `edit:self`.
        let init = closed(reporter.text("⟦doc edit:self⟧步骤 3：已原地更新裸段落进度块⟦/doc⟧"));
        assert_eq!(init.edit.as_deref(), Some("self"));
        assert_eq!(init.body, "步骤 3：已原地更新裸段落进度块");

        // Now emit a broken/unclosed prefix right before a tool call (exact `#beta.286`
        // `#3` failure family).
        let pre_ends = reporter.text(prefix);
        assert!(
            !pre_ends.iter().any(|e| matches!(e, ReplyEnd::Closed(_))),
            "prefix {prefix:?} must not close a reply"
        );
        let tool_ends = reporter.tool(Some("Bash"), Some("xmatrix --version"), None);
        assert!(
            !tool_ends.iter().any(|e| matches!(e, ReplyEnd::Closed(_))),
            "tool boundary after {prefix:?} must never commit a reply"
        );

        // Immediately emit an unclosed status with backticks followed by `patch:self final`.
        let tail = "⟦status⟧验证含反引号 `tick` 的未闭合状态\n⟦doc patch:self final⟧\n<<<\n步骤 3：已原地更新裸段落进度块\n===\n`xmatrix --version` 输出 `xmatrix 4.16.1-beta.286`。\n>>>\n⟦/doc⟧";
        let patch_ends = reporter.text(tail);
        let patch_reply = closed(patch_ends);
        assert_eq!(
            patch_reply.patch.as_deref(),
            Some("self"),
            "prefix {prefix:?}: patch:self final must parse cleanly after tool boundary"
        );
        assert!(patch_reply.final_reply);
        assert!(
            !patch_reply.body.contains("⟦status⟧")
                && !patch_reply.body.contains("⟦doc patch:self final⟧"),
            "prefix {prefix:?}: raw marker syntax leaked into patch body: {:?}",
            patch_reply.body
        );
        // Live frames for `patch:` must NEVER stream raw `<<<`/`===`/`>>>` syntax.
        let patch_frames = frames(&mut reporter);
        assert!(
            patch_frames.iter().all(|f| f.append.is_none()),
            "prefix {prefix:?}: patch: block must never stream raw hunk text in live preview"
        );
        assert!(
            reporter.turn_ended().is_empty(),
            "prefix {prefix:?}: turn_ended must emit nothing extra"
        );
    }
}

#[test]
fn unclosed_status_before_tool_never_swallows_next_doc_and_does_not_silence_watchdog() {
    let mut reporter = reporter();
    reporter.set_default_reply_placement(Some(DraftPlacement::Under("trigger-1".into())));
    reporter.turn_started();

    // Emit unclosed `⟦status⟧` right before tools (exact `493a18b7` / `cf5d8e99` failure mode).
    assert!(reporter.text("⟦status⟧PR #2673 opened; checking CI").is_empty());
    for i in 0..8 {
        reporter.tool(Some("Bash"), Some(&format!("step {i}")), None);
    }
    // `⟦status⟧` alone must NOT satisfy `LiveSyncWatchdog` — after 8 tools and 181s,
    // the watchdog must still nudge to post a real document block.
    let nudge = reporter.live_sync.take_nudge(
        std::time::Instant::now() + std::time::Duration::from_secs(181),
        false,
        true,
    );
    assert!(
        nudge.as_deref().is_some_and(|text| text.contains("⟦doc edit:self⟧")),
        "status-only turn must still trigger live-sync nudge, got {nudge:?}"
    );

    // Next assistant chunk emits `⟦doc under:#1⟧` — must NOT be swallowed!
    let doc_ends = reporter.text("⟦doc under:#1⟧PR summary posted.⟦/doc⟧");
    let reply = closed(doc_ends);
    assert_eq!(reply.body, "PR summary posted.");
    assert_eq!(reply.under.as_deref(), Some("#1"));
}

#[test]
fn edit_self_creates_living_block_under_trigger_then_updates_same_block_in_place() {
    let mut reporter = reporter();
    reporter.set_default_reply_placement(Some(DraftPlacement::Under("trigger-1".into())));
    reporter.turn_started();

    // First `edit:self` in a fresh turn streams as a child under `trigger-1`.
    let first_ends = reporter.text("⟦doc edit:self⟧Initial progress.⟦/doc⟧");
    let first = closed(first_ends);
    assert_eq!(first.edit.as_deref(), Some("self"));
    assert_eq!(first.under.as_deref(), Some("trigger-1"));
    assert!(first.streamed);

    // Second `edit:self` in the same turn streams as an in-place edit of the first block.
    let _ = reporter.text("⟦doc edit:self⟧Updated progress.");
    let live_frames = frames(&mut reporter);
    assert!(
        live_frames.iter().any(|frame| {
            frame.edit_message_id.as_deref() == Some(first.reply.message_id.as_str())
                && frame.edit_mode.as_deref() == Some("replace")
        }),
        "second edit:self must stream as in-place edit of the first living block"
    );
    let second = closed(reporter.text("⟦/doc⟧"));
    assert_eq!(second.edit.as_deref(), Some("self"));
    assert!(second.under.is_none());
}

#[test]
fn steer_interrupted_doc_draft_is_abandoned_at_tool_and_thinking_boundaries() {
    let mut reporter = reporter();
    reporter.turn_started();

    // Reproduce `fdec7be8`: an assistant message emits a question card, an unclosed
    // `⟦status⟧` with backticks, then starts streaming `⟦doc patch:self final⟧` and
    // is aborted mid-backtick by a mid-turn steer before calling tools.
    let before_interrupt = reporter.text_for_message(
        Some("msg-aborted"),
        "⟦doc confirm @codex after:#1⟧Check card?⟦/doc⟧\n\
         ⟦status⟧验证含反引号 `tick` 的未闭合状态\n\
         ⟦doc patch:self final⟧\n\
         <<<\n步骤 3\n===\n`xmatrix --version",
    );
    assert_eq!(before_interrupt.len(), 1);
    assert!(matches!(
        before_interrupt[0],
        ReplyEnd::Closed(ref r) if r.control.is_some()
    ));

    // Steer aborts `msg-aborted` and transitions to reasoning + tool execution.
    assert!(reporter.finish_message_boundary().is_empty());
    reporter.thinking();
    reporter.tool(Some("Bash"), Some("xmatrix channel history"), None);

    // Next assistant message emits the full unclosed status + patch cleanly:
    // it must NOT be concatenated onto the aborted `msg-aborted` patch draft.
    let clean = reporter.text_for_message(
        Some("msg-clean"),
        "⟦status⟧验证含反引号 `tick` 的未闭合状态\n\
         ⟦doc patch:self final⟧\n\
         <<<\n步骤 3\n===\n`xmatrix --version` 输出 4.16.1-beta.287\n>>>\n\
         ⟦/doc⟧",
    );
    let reply = closed(clean);
    assert_eq!(reply.patch.as_deref(), Some("self"));
    assert!(reply.final_reply);
    assert_eq!(
        reply.body,
        "<<<\n步骤 3\n===\n`xmatrix --version` 输出 4.16.1-beta.287\n>>>"
    );
}

#[test]
fn switching_message_id_abandons_streamed_draft_without_unclosed_refusal() {
    let mut reporter = reporter();
    reporter.turn_started();

    assert!(
        reporter
            .text_for_message(Some("msg-1"), "⟦doc under:#1⟧Half-written draft")
            .is_empty()
    );
    let shown = reporter.next_frame(true).expect("streamed draft frame");
    let abandoned_id = shown.reply_message_id.clone().expect("reply id");

    // A new message id arrives directly (no intervening tool call): the interrupted
    // streamed draft is abandoned for watchers, no `ReplyEnd::Unclosed` is returned,
    // and the new message parses cleanly.
    let ends = reporter.text_for_message(
        Some("msg-2"),
        "⟦doc under:#1 final⟧Clean replacement.⟦/doc⟧",
    );
    let reply = closed(ends);
    assert_eq!(reply.body, "Clean replacement.");
    assert!(reply.final_reply);
    let after = frames(&mut reporter);
    assert!(
        after.iter().any(|frame| {
            frame.reply_abandoned == Some(true)
                && frame.reply_message_id.as_deref() == Some(abandoned_id.as_str())
        }),
        "interrupted streamed draft must emit reply_abandoned when message id switches"
    );
}

#[test]
fn unclosed_streamed_edit_emits_edit_abandoned_with_matching_segment() {
    let mut reporter = reporter();
    reporter.turn_started();
    assert!(
        reporter
            .text("⟦doc edit:block-42⟧Half-written replacement")
            .is_empty()
    );
    let shown = reporter.next_frame(true).expect("streamed edit frame");
    assert_eq!(shown.edit_message_id.as_deref(), Some("block-42"));
    let edit_segment = shown.segment_id.clone();

    // Turn ends before `⟦/doc⟧`: must emit `reply_abandoned` targeting `block-42` + `edit_segment`
    // so Web retracts its settling preview immediately.
    let ends = reporter.turn_ended();
    assert_eq!(ends, vec![ReplyEnd::Unclosed]);
    let after = frames(&mut reporter);
    assert!(
        after.iter().any(|frame| {
            frame.reply_abandoned == Some(true)
                && frame.edit_message_id.as_deref() == Some("block-42")
                && frame.segment_id == edit_segment
        }),
        "unclosed streamed edit must emit reply_abandoned with edit_message_id and segment_id"
    );
}

#[test]
fn closed_streamed_edit_records_target_block_id_for_refusal_abandonment() {
    let mut reporter = reporter();
    reporter.turn_started();
    let ends = reporter.text("⟦doc edit:block-77 final⟧Updated text⟦/doc⟧");
    let reply = closed(ends);
    assert_eq!(reply.streamed_edit.as_deref(), Some("block-77"));
    assert!(!reply.streamed);
    assert!(reply.block_stream.is_none());
}

#[test]
fn block_stream_v1_streams_new_block_over_single_channel_and_keeps_live_output_cursor_only() {
    let mut reporter = reporter();
    reporter.set_use_block_stream(true);
    reporter.turn_started();
    assert!(reporter.text("⟦doc under:m-10⟧Hello").is_empty());

    let first = reporter.take_block_stream_frames();
    assert_eq!(first.len(), 1);
    let opened_block_id = match &first[0] {
        AgentInstanceClientMessage::BlockStreamOpen {
            block_id,
            mode,
            placement,
            initial_text,
            ..
        } => {
            assert_eq!(*mode, BlockStreamMode::Create);
            assert_eq!(
                placement.as_ref().and_then(|p| p.under_message_id.as_deref()),
                Some("m-10")
            );
            assert_eq!(initial_text.as_deref(), Some("Hello"));
            block_id.clone()
        }
        other => panic!("expected BlockStreamOpen, got {other:?}"),
    };

    // `live_output` carries only cursor presence (anchored on the block), NEVER reply text.
    let cursor_frame = reporter.next_frame(true).expect("cursor frame");
    assert_eq!(cursor_frame.append, None);
    assert_eq!(cursor_frame.reply_message_id, None);
    assert_eq!(cursor_frame.edit_message_id, None);
    assert_eq!(
        cursor_frame
            .working_presence
            .as_ref()
            .and_then(|p| p.block_id.as_deref()),
        Some(opened_block_id.as_str())
    );
    assert_eq!(
        cursor_frame
            .working_presence
            .as_ref()
            .map(|p| p.verb.as_str()),
        Some("writing")
    );

    assert!(reporter.text(" world").is_empty());
    let second = reporter.take_block_stream_frames();
    assert!(matches!(
        &second[..],
        [AgentInstanceClientMessage::BlockStreamDelta { block_id, seq: 1, append, .. }]
            if block_id == &opened_block_id && append == " world"
    ));

    let ends = reporter.text("!⟦/doc⟧");
    let reply = closed(ends);
    assert_eq!(reply.body, "Hello world!");
    assert!(!reply.streamed);
    assert!(reply.streamed_edit.is_none());
    assert_eq!(
        reply.block_stream,
        Some(ClosedBlockStream {
            block_id: opened_block_id.clone(),
            mode: BlockStreamMode::Create,
        })
    );
    // Unsent tail bytes ("!") must flush as an ordered BlockStreamDelta BEFORE close_block_stream
    // so the DO memory object converges 100% before checkpointing to PostgreSQL.
    let tail_outbox = reporter.drain_block_stream_outbox();
    assert!(matches!(
        &tail_outbox[..],
        [AgentInstanceClientMessage::BlockStreamDelta { block_id, seq: 2, append, .. }]
            if block_id == &opened_block_id && append == "!"
    ));
}

#[test]
fn live_edit_before_create_receipt_keeps_one_block_across_assistant_messages() {
    let mut reporter = Reporter::new("live-edit-before-receipt");
    reporter.set_use_block_stream(true);
    reporter.turn_started();
    let first = closed(reporter.text_for_message(
        Some("answer"),
        "⟦doc under:question⟧Scroll with the page.⟦/doc⟧",
    ));
    let id = first.reply.message_id;
    assert!(matches!(
        reporter.drain_block_stream_outbox().as_slice(),
        [AgentInstanceClientMessage::BlockStreamOpen { mode: BlockStreamMode::Create, .. }]
    ));

    // A steer can start a second assistant message before the first close is acknowledged.
    reporter.text_for_message(Some("revision"), "⟦doc edit:self final⟧Dock at the edge.");
    reporter.set_use_block_stream(true);
    let revision = closed(reporter.text("⟦/doc⟧"));
    assert_eq!(revision.streamed_edit.as_deref(), Some(id.as_str()));
    assert!(revision.block_stream.is_none());
    assert!(reporter.drain_block_stream_outbox().is_empty());

    reporter.turn_ended();
    reporter.turn_started();
    let next = closed(reporter.text("⟦doc edit:self⟧Independent answer.⟦/doc⟧"));
    assert_eq!(next.block_stream.unwrap().mode, BlockStreamMode::Create);
    assert_ne!(next.reply.message_id, id);
}

#[test]
fn block_stream_v1_edit_and_unclosed_abort_emit_ordered_frames() {
    let mut reporter = reporter();
    reporter.set_use_block_stream(true);
    reporter.turn_started();
    assert!(reporter.text("⟦doc edit:block-99⟧Revised").is_empty());

    let opened = reporter.take_block_stream_frames();
    assert!(matches!(
        &opened[..],
        [AgentInstanceClientMessage::BlockStreamOpen {
            block_id,
            mode: BlockStreamMode::Replace,
            initial_text: Some(text),
            ..
        }] if block_id == "block-99" && text == "Revised"
    ));

    let cursor_frame = reporter.next_frame(true).expect("editing cursor frame");
    assert_eq!(cursor_frame.edit_message_id, None);
    assert_eq!(cursor_frame.append, None);
    assert_eq!(
        cursor_frame
            .working_presence
            .as_ref()
            .map(|p| p.verb.as_str()),
        Some("editing")
    );

    let ends = reporter.turn_ended();
    assert_eq!(ends, vec![ReplyEnd::Unclosed]);
    let aborted = reporter.drain_block_stream_outbox();
    assert!(matches!(
        &aborted[..],
        [AgentInstanceClientMessage::BlockStreamAbort {
            block_id,
            reason: Some(reason),
            ..
        }] if block_id == "block-99" && reason == "unclosed"
    ));
}

#[test]
fn block_stream_v1_short_reply_opens_immediately_on_close() {
    let mut reporter = reporter();
    reporter.set_use_block_stream(true);
    reporter.turn_started();
    let ends = reporter.text("⟦doc append final⟧Done.⟦/doc⟧");
    let reply = closed(ends);
    let bs = reply.block_stream.expect("block_stream metadata");
    let outbox = reporter.drain_block_stream_outbox();
    assert!(matches!(
        &outbox[..],
        [AgentInstanceClientMessage::BlockStreamOpen {
            block_id,
            mode: BlockStreamMode::Create,
            initial_text: Some(text),
            ..
        }] if block_id == &bs.block_id && text == "Done."
    ));
}

#[test]
fn block_stream_v1_large_single_chunk_close_flushes_open_plus_tail_deltas() {
    let mut reporter = reporter();
    reporter.set_use_block_stream(true);
    reporter.turn_started();
    let long_body = "a".repeat(BLOCK_STREAM_DELTA_MAX_CHARS + 42);
    let ends = reporter.text(&format!("⟦doc append final⟧{long_body}⟦/doc⟧"));
    let reply = closed(ends);
    let bs = reply.block_stream.expect("block_stream metadata");
    let outbox = reporter.drain_block_stream_outbox();
    assert_eq!(outbox.len(), 2);
    assert!(matches!(
        &outbox[0],
        AgentInstanceClientMessage::BlockStreamOpen {
            block_id,
            initial_text: Some(text),
            ..
        } if block_id == &bs.block_id && text.len() == BLOCK_STREAM_DELTA_MAX_CHARS
    ));
    assert!(matches!(
        &outbox[1],
        AgentInstanceClientMessage::BlockStreamDelta {
            block_id,
            seq: 1,
            append,
            ..
        } if block_id == &bs.block_id && append.len() == 42
    ));
}

#[test]
fn block_stream_v1_marker_only_chunk_waits_for_first_visible_text_then_opens_immediately() {
    let mut reporter = reporter();
    reporter.set_use_block_stream(true);
    reporter.turn_started();

    // Opening marker alone and whitespace-only text must not emit an empty BlockStreamOpen.
    assert!(reporter.text("⟦doc append⟧").is_empty());
    assert!(reporter.drain_block_stream_outbox().is_empty());
    assert!(reporter.text("   \n\t").is_empty());
    assert!(reporter.drain_block_stream_outbox().is_empty());

    // First non-empty visible text enqueues BlockStreamOpen immediately in outbox (0ms).
    assert!(reporter.text("第一行").is_empty());
    let opened = reporter.drain_block_stream_outbox();
    let opened_block_id = match &opened[..] {
        [
            AgentInstanceClientMessage::BlockStreamOpen {
                block_id,
                mode: BlockStreamMode::Create,
                initial_text: Some(text),
                ..
            },
        ] => {
            assert_eq!(text, "第一行");
            block_id.clone()
        }
        other => panic!("expected immediate BlockStreamOpen in outbox, got {other:?}"),
    };

    // Subsequent text does not re-open; paced deltas follow in strict sequence.
    assert!(reporter.text("续写").is_empty());
    assert!(reporter.drain_block_stream_outbox().is_empty());
    let deltas = reporter.take_block_stream_frames();
    assert!(matches!(
        &deltas[..],
        [AgentInstanceClientMessage::BlockStreamDelta {
            block_id,
            seq: 1,
            append,
            ..
        }] if block_id == &opened_block_id && append == "续写"
    ));
}

#[test]
fn block_stream_v1_upgrades_pre_connect_unshown_draft_when_capability_arrives() {
    let mut reporter = reporter();
    // Parallel launch: turn starts and emits first line before relay_registered advertises block_stream_v1.
    reporter.set_use_block_stream(false);
    reporter.turn_started();
    assert!(reporter.text("⟦doc append⟧先吐出的第一行").is_empty());
    assert!(reporter.drain_block_stream_outbox().is_empty());

    // Once relay finishes connecting and advertises block_stream_v1, the unshown draft upgrades immediately.
    reporter.set_use_block_stream(true);
    let opened = reporter.drain_block_stream_outbox();
    assert!(matches!(
        &opened[..],
        [AgentInstanceClientMessage::BlockStreamOpen {
            mode: BlockStreamMode::Create,
            initial_text: Some(text),
            ..
        }] if text == "先吐出的第一行"
    ));
}

#[tokio::test]
async fn observe_trace_skips_live_streamed_codex_deltas() {
    const CH: &str = "chan-codex-live-dedup";
    let relay = Arc::new(AgentInstanceConnectionClient::new(
        "ws://127.0.0.1:1".into(),
        "token".into(),
        "codex".into(),
        "codex".into(),
        None,
    ));
    let agent: SerializedAgent = serde_json::from_value(serde_json::json!({
        "id": "agent-codex",
        "userId": "user:1",
        "name": "codex",
        "type": "codex",
        "email": "",
        "metadata": {},
        "connectedAt": "",
        "lastSeenAt": "",
        "status": "busy",
    }))
    .unwrap();
    observe_trace(&relay, &agent, CH, "turn_started", "codex_app_server", &serde_json::json!({}));
    text_with_message_id(&relay, &agent, CH, Some("item-1"), "⟦doc append⟧实时首行");
    // Coalesced trace marked liveStreamed must not duplicate the text already fed directly.
    observe_trace(
        &relay,
        &agent,
        CH,
        "assistant_delta",
        "codex_app_server",
        &serde_json::json!({ "delta": "⟦doc append⟧实时首行", "messageId": "item-1", "liveStreamed": true }),
    );
    let text = {
        let all = locked(&LIVE);
        all.get(CH)
            .and_then(|live| live.reporter.draft.as_ref())
            .map(|draft| draft.text.clone())
    };
    assert_eq!(text.as_deref(), Some("实时首行"));
    observe_trace(&relay, &agent, CH, "turn_interrupted", "codex_app_server", &serde_json::json!({}));
}

fn assert_single_reopen_frame(
    frames: &[AgentInstanceClientMessage],
    expected_block_id: &str,
    expected_text: &str,
) {
    assert!(matches!(
        frames,
        [AgentInstanceClientMessage::BlockStreamOpen {
            block_id,
            initial_text: Some(text),
            ..
        }] if block_id == expected_block_id && text == expected_text
    ));
}

#[test]
fn block_stream_v1_reopens_with_full_draft_after_ws_reconnect_generation_change() {
    let mut reporter = reporter();
    reporter.set_use_block_stream(true);
    reporter.turn_started();

    let first = "a".repeat(BLOCK_STREAM_DELTA_MAX_CHARS);
    let second = "b".repeat(500);
    assert!(reporter.text(&format!("⟦doc append⟧{first}")).is_empty());
    let opened = reporter.drain_block_stream_outbox();
    let opened_block_id = match &opened[..] {
        [AgentInstanceClientMessage::BlockStreamOpen { block_id, initial_text: Some(text), .. }] => {
            assert_eq!(text.len(), BLOCK_STREAM_DELTA_MAX_CHARS);
            block_id.clone()
        }
        other => panic!("expected initial BlockStreamOpen, got {other:?}"),
    };
    reporter.note_block_stream_opened_generation(&opened_block_id, 1);

    assert!(reporter.text(&second).is_empty());
    let deltas = reporter.take_block_stream_frames();
    assert!(matches!(
        &deltas[..],
        [AgentInstanceClientMessage::BlockStreamDelta { seq: 1, append, .. }] if append == &second
    ));

    // Same generation does not reset.
    reporter.reset_block_stream_if_reconnected(1);
    assert!(!reporter.has_pending_block_stream());

    // WS reconnects under generation 2: stream resets and reopens with FULL accumulated draft (> DELTA_MAX_CHARS) without truncation!
    reporter.reset_block_stream_if_reconnected(2);
    assert!(reporter.has_pending_block_stream());
    let reopened = reporter.take_block_stream_frames();
    assert_single_reopen_frame(&reopened, &opened_block_id, &format!("{first}{second}"));
    reporter.note_block_stream_opened_generation(&opened_block_id, 2);

    // Next delta resumes cleanly from seq 1 with only the newly appended suffix.
    assert!(reporter.text("尾段").is_empty());
    let next = reporter.take_block_stream_frames();
    assert!(matches!(
        &next[..],
        [AgentInstanceClientMessage::BlockStreamDelta {
            block_id,
            seq: 1,
            append,
            ..
        }] if block_id == &opened_block_id && append == "尾段"
    ));
}

#[test]
fn block_stream_v1_delta_drop_rolls_back_and_reopens_with_full_text() {
    let mut reporter = reporter();
    reporter.set_use_block_stream(true);
    reporter.turn_started();

    assert!(reporter.text("⟦doc append⟧前半段").is_empty());
    let opened = reporter.drain_block_stream_outbox();
    let opened_block_id = match &opened[..] {
        [AgentInstanceClientMessage::BlockStreamOpen { block_id, .. }] => block_id.clone(),
        other => panic!("expected BlockStreamOpen, got {other:?}"),
    };

    assert!(reporter.text("后半段").is_empty());
    let deltas = reporter.take_block_stream_frames();
    assert!(matches!(
        &deltas[..],
        [AgentInstanceClientMessage::BlockStreamDelta { seq: 1, append, .. }] if append == "后半段"
    ));

    // Simulate WS send failure on BlockStreamDelta -> rollback & reopen with full accumulated body.
    reporter.block_stream_open_dropped(&opened_block_id);
    assert!(reporter.has_pending_block_stream());
    let reopened = reporter.take_block_stream_frames();
    assert_single_reopen_frame(&reopened, &opened_block_id, "前半段后半段");
}

#[test]
fn block_stream_v1_surrogate_pair_emoji_slices_by_utf16_code_units() {
    let mut reporter = reporter();
    reporter.set_use_block_stream(true);
    reporter.turn_started();
    // Each 🚀 is 1 Rust char but 2 UTF-16 code units: 5,000 emojis = 10,000 UTF-16 units (> 8,000 Hub cap).
    let emoji_body = "🚀".repeat(5_000);
    let ends = reporter.text(&format!("⟦doc append final⟧{emoji_body}⟦/doc⟧"));
    let _ = closed(ends);
    let outbox = reporter.drain_block_stream_outbox();
    assert_eq!(outbox.len(), 2, "5,000 surrogate-pair emojis must split across 2 UTF-16 bounded frames");
    match &outbox[0] {
        AgentInstanceClientMessage::BlockStreamOpen {
            initial_text: Some(text),
            ..
        } => {
            assert_eq!(text.encode_utf16().count(), BLOCK_STREAM_DELTA_MAX_CHARS);
        }
        other => panic!("expected BlockStreamOpen, got {other:?}"),
    }
    match &outbox[1] {
        AgentInstanceClientMessage::BlockStreamDelta { seq: 1, append, .. } => {
            assert_eq!(append.encode_utf16().count(), 10_000 - BLOCK_STREAM_DELTA_MAX_CHARS);
        }
        other => panic!("expected BlockStreamDelta, got {other:?}"),
    }
}

#[test]
fn legacy_live_output_piece_bounds_astral_emoji_by_utf16_code_units() {
    let astral = "🚀".repeat(LIVE_OUTPUT_APPEND_MAX_CHARS);
    let first = piece(&astral);
    assert!(
        first.encode_utf16().count() <= LIVE_OUTPUT_APPEND_MAX_CHARS,
        "legacy live_output chunk exceeded UTF-16 cap"
    );
    assert!(!first.is_empty());
}

#[test]
fn block_stream_open_rejection_prunes_only_matching_block_id() {
    let mut reporter = reporter();
    reporter.set_use_block_stream(true);
    reporter.turn_started();
    let _ = closed(reporter.text("⟦doc append⟧sibling-ok⟦/doc⟧"));
    assert!(reporter.text("⟦doc append⟧rejected-body").is_empty());
    let queued = reporter.drain_block_stream_outbox();
    assert_eq!(queued.len(), 2);
    let sibling_id = match &queued[0] {
        AgentInstanceClientMessage::BlockStreamOpen { block_id, .. } => block_id.clone(),
        other => panic!("expected sibling open, got {other:?}"),
    };
    let rejected_id = match &queued[1] {
        AgentInstanceClientMessage::BlockStreamOpen { block_id, .. } => block_id.clone(),
        other => panic!("expected rejected open, got {other:?}"),
    };
    // Re-queue both and reject only the second block_id.
    reporter.block_stream_outbox.extend(queued);
    reporter.handle_block_stream_open_rejected(&rejected_id);
    let remaining = reporter.drain_block_stream_outbox();
    assert_eq!(remaining.len(), 1);
    assert!(matches!(
        &remaining[0],
        AgentInstanceClientMessage::BlockStreamOpen { block_id, .. } if block_id == &sibling_id
    ));
}
