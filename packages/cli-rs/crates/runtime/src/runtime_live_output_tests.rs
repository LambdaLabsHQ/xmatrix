use super::*;

const CHANNEL: &str = "channel:1";

fn reporter() -> Reporter {
    Reporter::new(CHANNEL)
}

fn frames(reporter: &mut Reporter) -> Vec<LiveOutputFrame> {
    std::iter::from_fn(|| reporter.next_frame(true)).collect()
}

fn closed(ends: Vec<ReplyEnd>) -> ClosedReply {
    match ends.as_slice() {
        [ReplyEnd::Closed(reply)] => reply.clone(),
        other => panic!("expected one closed reply, got {other:?}"),
    }
}

fn test_agent(name: &str, kind: &str) -> SerializedAgent {
    serde_json::from_value(serde_json::json!({
        "id": format!("agent:{name}"),
        "userId": "user:1",
        "name": name,
        "type": kind,
        "email": "",
        "metadata": {},
        "connectedAt": "",
        "lastSeenAt": "",
        "status": "online",
    }))
    .unwrap()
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

fn splitmix64(state: &mut u64) -> u64 {
    *state = state.wrapping_add(0x9e37_79b9_7f4a_7c15);
    let mut z = *state;
    z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
    z ^ (z >> 31)
}

#[test]
fn property_unmarked_adversarial_and_block_stream_v1_convergence() {
    // 1. Adversarial unmarked/code/invalid/unclosed inputs never leak a Closed reply.
    let adversarial = [
        "⚠ Individual quota reached. Resets in 82h38m6s.",
        "截图显示状态和补丁标记进了正文。我会核对 Channel 回读，再把原验收块改成实际结果。",
        "Use `⟦doc edit:self⟧quoted⟦/doc⟧`.\n```md\n⟦doc append⟧fenced⟦/doc⟧\n```",
        "⟦status⟧Cursor status with `tick` and plenty of words here",
        "⟦doc⟧missing target with plenty of words inside invalid block⟦/doc⟧",
        "⟦doc edit:self⟧Unclosed block with plenty of words that never closes",
        "<<<\nraw patch hunk outside any doc marker\n===\nreplacement\n>>>",
    ];
    let mut rng = 0x11ce_0077_2026_1221u64;
    for input in adversarial {
        let mut r = reporter();
        r.turn_started();
        let mut all_ends = Vec::new();
        let chars: Vec<char> = input.chars().collect();
        let mut idx = 0;
        while idx < chars.len() {
            let step = (splitmix64(&mut rng) as usize % 5) + 1;
            let end = (idx + step).min(chars.len());
            let chunk: String = chars[idx..end].iter().collect();
            all_ends.extend(r.text(&chunk));
            if !input.starts_with("⟦doc edit:self⟧") {
                assert!(
                    frames(&mut r).iter().all(|f| f.append.is_none()),
                    "{input:?}"
                );
            }
            idx = end;
        }
        all_ends.extend(r.tool(Some("Bash"), Some("git status"), None));
        all_ends.extend(r.thinking());
        all_ends.extend(r.turn_ended_with_summary().0);
        assert!(
            !all_ends.iter().any(|e| matches!(e, ReplyEnd::Closed(_))),
            "{input:?}"
        );
    }

    // 2. Seeded block_stream_v1 random chunking, UTF-16 emojis, reconnects & drop rollbacks
    //    always converge to exact body with strictly monotonic seq and UTF-16 bounded frames.
    let long_a = "a".repeat(2500);
    let alphabet = ["hello ", "中文段落 ", "🚀", "line\n", long_a.as_str()];
    fn apply_stream_frames(
        batch: Vec<AgentInstanceClientMessage>,
        allow_long_reopen: bool,
        active_id: &mut Option<String>,
        assembled: &mut String,
        expected_seq: &mut u64,
    ) {
        for frame in batch {
            match frame {
                AgentInstanceClientMessage::BlockStreamOpen {
                    block_id,
                    initial_text,
                    ..
                } => {
                    let text = initial_text.unwrap_or_default();
                    if !allow_long_reopen {
                        assert!(text.encode_utf16().count() <= BLOCK_STREAM_DELTA_MAX_CHARS);
                    }
                    *active_id = Some(block_id);
                    *assembled = text;
                    *expected_seq = 1;
                }
                AgentInstanceClientMessage::BlockStreamDelta {
                    block_id,
                    seq,
                    append,
                    ..
                } => {
                    assert_eq!(Some(block_id), *active_id);
                    assert_eq!(seq, *expected_seq);
                    assert!(append.encode_utf16().count() <= BLOCK_STREAM_DELTA_MAX_CHARS);
                    assembled.push_str(&append);
                    *expected_seq += 1;
                }
                other => panic!("unexpected frame {other:?}"),
            }
        }
    }
    for case in 0..32 {
        let mut body = String::new();
        let parts = (splitmix64(&mut rng) as usize % 6) + 1;
        for _ in 0..parts {
            let tok = alphabet[splitmix64(&mut rng) as usize % alphabet.len()];
            body.push_str(tok);
        }
        let body = body.trim().to_string();
        let full = format!("⟦doc append final⟧{body}⟦/doc⟧");
        let mut r = reporter();
        r.set_use_block_stream(true);
        r.turn_started();

        let mut assembled = String::new();
        let mut expected_seq = 0u64;
        let mut active_id: Option<String> = None;

        let chars: Vec<char> = full.chars().collect();
        let mut idx = 0;
        let mut closed_reply = None;
        while idx < chars.len() {
            let step = (splitmix64(&mut rng) as usize % 600) + 1;
            let end = (idx + step).min(chars.len());
            let chunk: String = chars[idx..end].iter().collect();
            let ends = r.text(&chunk);
            apply_stream_frames(
                r.drain_block_stream_outbox(),
                false,
                &mut active_id,
                &mut assembled,
                &mut expected_seq,
            );
            apply_stream_frames(
                r.take_block_stream_frames(),
                false,
                &mut active_id,
                &mut assembled,
                &mut expected_seq,
            );
            if case % 4 == 0
                && end < chars.len()
                && let Some(id) = active_id.clone()
            {
                r.note_block_stream_opened_generation(&id, 1);
                r.reset_block_stream_if_reconnected(2);
                apply_stream_frames(
                    r.take_block_stream_frames(),
                    true,
                    &mut active_id,
                    &mut assembled,
                    &mut expected_seq,
                );
            }
            if !ends.is_empty() {
                closed_reply = Some(closed(ends));
            }
            idx = end;
        }
        apply_stream_frames(
            r.drain_block_stream_outbox(),
            false,
            &mut active_id,
            &mut assembled,
            &mut expected_seq,
        );
        apply_stream_frames(
            r.take_block_stream_frames(),
            false,
            &mut active_id,
            &mut assembled,
            &mut expected_seq,
        );
        let reply = closed_reply.expect("closed reply");
        assert_eq!(assembled, reply.body, "case {case} block stream diverged");
    }
}

#[test]
fn local_states_marked_reply_streaming_watch_lapses_chunking_and_abandonment() {
    let mut r = reporter();
    assert!(r.turn_started().is_empty());
    let first = r.next_frame(true).unwrap();
    assert_eq!(
        (
            first.state,
            first.append.as_deref(),
            first.reply_message_id.as_deref()
        ),
        (LiveOutputState::Thinking, None, None)
    );
    assert!(r.next_frame(true).is_none());

    assert!(r.text("Let me check the secret config.").is_empty());
    r.text(" It says so.");
    let writing = frames(&mut r);
    assert_eq!(writing.len(), 1);
    assert_eq!(
        (writing[0].state, writing[0].append.as_deref()),
        (LiveOutputState::Writing, None)
    );

    r.tool(Some("Bash"), Some("cargo test"), None);
    let tf = r.next_frame(true).unwrap();
    assert_eq!(
        (tf.state, tf.tool_name.as_deref(), tf.tool_detail.as_deref()),
        (LiveOutputState::Tool, Some("Bash"), Some("cargo test"))
    );
    r.thinking();
    assert_eq!(r.next_frame(true).unwrap().state, LiveOutputState::Thinking);
    r.turn_ended();
    assert_eq!(r.next_frame(true).unwrap().state, LiveOutputState::Idle);
    assert!(!r.active());

    // Marked reply streams under its own segment/message_id, coalesces deltas, strips goal sentinels.
    r.turn_started();
    let local_seg = r.next_frame(true).unwrap().segment_id;
    assert!(
        r.text("Checking.\n⟦say reply:m-0 final⟧\nThe fix ")
            .is_empty()
    );
    let opened = r.next_frame(true).unwrap();
    assert_ne!(opened.segment_id, local_seg);
    assert_eq!(
        (
            opened.append.as_deref(),
            opened.reply_to_message_id.as_deref()
        ),
        (Some("The fix "), Some("m-0"))
    );
    let msg_id = opened.reply_message_id.clone().unwrap();

    r.text("is ");
    r.text("merged.\n<!-");
    assert_eq!(
        r.next_frame(true).unwrap().append.as_deref(),
        Some("is merged.\n")
    );
    r.text("- GOAL_COM");
    assert!(r.next_frame(true).is_none());
    let reply = closed(r.text("PLETE -->Done.\n⟦/say⟧ local after"));
    assert_eq!(reply.body, "The fix is merged.\nDone.");
    assert_eq!(
        (
            reply.reply.message_id.as_str(),
            reply.reply.reply_to.as_deref(),
            reply.final_reply
        ),
        (msg_id.as_str(), Some("m-0"), true)
    );
    let tail = frames(&mut r);
    assert_eq!(tail.len(), 1);
    assert_eq!(tail[0].append.as_deref(), Some("Done."));
    assert_eq!(
        r.text("⟦say final⟧<!-- GOAL_COMPLETE -->⟦/say⟧"),
        [ReplyEnd::Empty]
    );

    // Unwatched reply still closes cleanly; late watcher gets current tool or full reply in fresh segment.
    r.turn_started();
    r.text("⟦say⟧Hello ");
    assert!(r.next_frame(false).is_none());
    assert_eq!(closed(r.text("there.⟦/say⟧")).body, "Hello there.");
    r.turn_ended();
    assert!(r.next_frame(false).is_none() && r.next_frame(true).is_none());

    r.turn_started();
    r.tool(Some("Bash"), None, None);
    assert!(r.next_frame(false).is_none() && r.active());
    assert_eq!(
        r.next_frame(true).unwrap().tool_name.as_deref(),
        Some("Bash")
    );

    r.text("⟦say⟧The first half");
    let f1 = r.next_frame(true).unwrap();
    r.text(", the middle");
    assert!(r.next_frame(false).is_none());
    r.text(", the end");
    let f2 = r.next_frame(true).unwrap();
    assert_ne!(f2.segment_id, f1.segment_id);
    assert_eq!(
        f2.append.as_deref(),
        Some("The first half, the middle, the end")
    );
    r.text(".");
    assert_eq!(r.next_frame(true).unwrap().append.as_deref(), Some("."));
    r.frame_dropped();
    let f3 = r.next_frame(true).unwrap();
    assert_ne!(f3.segment_id, f2.segment_id);
    assert_eq!(
        f3.append.as_deref(),
        Some("The first half, the middle, the end.")
    );
    let _ = r.turn_ended();
    let _ = frames(&mut r);

    // Long text splits into bounded frames; non-final reply resumes Thinking with fresh work_message_id.
    r.turn_started();
    let init_work = r.next_frame(true).unwrap().work_message_id.unwrap();
    let long = "é".repeat(LIVE_OUTPUT_APPEND_MAX_CHARS * 2 + 10);
    r.text(&format!("⟦say⟧{long}"));
    let first_chunk = r.next_frame(true).unwrap();
    assert_eq!(
        first_chunk.append.as_ref().map(|s| s.chars().count()),
        Some(LIVE_OUTPUT_APPEND_MAX_CHARS)
    );
    let long_reply = closed(r.text("⟦/say⟧"));
    let rest = frames(&mut r);
    let (reply_tail, after_reply): (Vec<_>, Vec<_>) =
        rest.iter().partition(|f| f.reply_message_id.is_some());
    let shown: String = std::iter::once(&first_chunk)
        .chain(reply_tail.iter().copied())
        .filter_map(|f| f.append.clone())
        .collect();
    assert_eq!(shown, long_reply.body);
    assert_eq!(after_reply.len(), 1);
    assert_eq!(after_reply[0].state, LiveOutputState::Thinking);
    assert_ne!(
        after_reply[0].work_message_id.as_deref(),
        Some(init_work.as_str())
    );

    // Local text after non-final reply transitions Thinking -> Writing.
    assert!(r.text("Thinking aloud.").is_empty());
    assert_eq!(r.next_frame(true).unwrap().state, LiveOutputState::Writing);

    // Unclosed reply / refused reply abandon for watchers; unseen reply does not.
    r.text("⟦say⟧half a rep");
    let shown = r.next_frame(true).unwrap();
    assert_eq!(r.turn_ended(), [ReplyEnd::Unclosed]);
    let after = frames(&mut r);
    assert_eq!(after.len(), 2);
    assert_eq!(
        (after[0].reply_abandoned, &after[0].reply_message_id),
        (Some(true), &shown.reply_message_id)
    );
    assert_eq!(after[1].state, LiveOutputState::Idle);

    r.turn_started();
    let whole = closed(r.text("⟦say⟧whole⟦/say⟧"));
    frames(&mut r);
    r.abandon(&whole.reply);
    assert_eq!(r.next_frame(true).unwrap().reply_abandoned, Some(true));

    r.text("⟦say⟧unseen");
    assert!(r.next_frame(false).is_none());
    assert_eq!(r.turn_ended(), [ReplyEnd::Unclosed]);
    assert!(r.next_frame(true).is_none());

    // Empty reply, new turn ending open reply, code marker ignored, interrupted keeps closed + retracts unclosed.
    r.turn_started();
    assert_eq!(r.text("⟦say⟧ \n ⟦/say⟧"), [ReplyEnd::Empty]);
    assert!(r.text("Use `⟦say⟧ … ⟦/say⟧`.").is_empty());
    r.text("⟦say⟧left open");
    assert_eq!(r.turn_started(), [ReplyEnd::Unclosed]);
    let done = closed(r.text("⟦say⟧done block⟦/say⟧⟦say⟧partial"));
    assert_eq!(done.body, "done block");
    let _ = frames(&mut r);
    assert_eq!(r.turn_ended(), [ReplyEnd::Unclosed]);
    let ef = frames(&mut r);
    assert!(
        ef.iter().any(|f| f.reply_abandoned == Some(true))
            && ef.last().unwrap().state == LiveOutputState::Idle
    );
}

#[test]
fn cross_channel_edits_questions_status_placement_and_working_presence() {
    let mut r = reporter();
    r.turn_started();
    r.tool(Some("Read"), Some("README.md"), None);
    let _ = frames(&mut r);

    // Cross-channel reply never streams or abandons locally.
    assert!(
        r.text(r#"⟦say channel:channel:2 launch attach:"/tmp/my shot.png" final⟧secret"#)
            .is_empty()
    );
    assert!(
        frames(&mut r)
            .iter()
            .all(|f| f.append.is_none() && f.reply_message_id.is_none())
    );
    assert!(r.take_committed_work().is_empty());
    let cc = closed(r.text(" only⟦/say⟧"));
    assert_eq!(
        (
            cc.body.as_str(),
            cc.channel.as_deref(),
            cc.launch,
            cc.final_reply
        ),
        ("secret only", Some("channel:2"), true, true)
    );
    assert!(
        !cc.targets_channel(CHANNEL)
            && cc.targets_channel("channel:2")
            && cc.attachments == vec!["/tmp/my shot.png"]
    );
    r.text("⟦say channel:channel:2⟧unfinished");
    let _ = frames(&mut r);
    assert_eq!(r.turn_ended(), [ReplyEnd::Unclosed]);
    assert!(frames(&mut r).iter().all(|f| f.reply_abandoned.is_none()));

    // Explicit current channel streams locally; in-place edit streams under edit_message_id & anchors working_presence.
    r.turn_started();
    let _ = frames(&mut r);
    r.text(&format!("⟦say channel:{CHANNEL} wait⟧local"));
    assert_eq!(r.next_frame(true).unwrap().append.as_deref(), Some("local"));
    assert!(closed(r.text("⟦/say⟧")).wait);

    r.turn_started();
    let _ = frames(&mut r);
    r.text("⟦say edit:m-99⟧updated body");
    let ef = frames(&mut r);
    assert!(ef.iter().all(|f| f.reply_message_id.is_none()));
    assert!(ef.iter().any(|f| {
        f.edit_message_id.as_deref() == Some("m-99")
            && f.edit_mode.as_deref() == Some("replace")
            && f.anchor_message_id.as_deref() == Some("m-99")
            && f.working_presence
                .as_ref()
                .is_some_and(|w| w.verb == "editing" && w.block_id.as_deref() == Some("m-99"))
    }));
    let edited = closed(r.text("⟦/say⟧"));
    assert_eq!(
        (
            edited.edit.as_deref(),
            edited.streamed_edit.as_deref(),
            edited.body.as_str()
        ),
        (Some("m-99"), Some("m-99"), "updated body")
    );
    r.text("⟦doc edit:block-42⟧half");
    let seg = r.next_frame(true).unwrap().segment_id;
    assert_eq!(r.turn_ended(), [ReplyEnd::Unclosed]);
    let ab = frames(&mut r);
    assert!(ab.iter().any(|f| f.reply_abandoned == Some(true)
        && f.edit_message_id.as_deref() == Some("block-42")
        && f.segment_id == seg));
    assert_eq!(
        ab.last().unwrap().working_presence.as_ref().unwrap().verb,
        "idle"
    );

    // Question & bodyless control cards never stream as reply text; status updates cursor only; bare doc invalid.
    r.turn_started();
    assert!(
        r.text(
            "⟦say choose @Daniel option:Approve option:Decline by:2h otherwise:Decline⟧Proceed"
        )
        .is_empty()
    );
    assert!(
        frames(&mut r)
            .iter()
            .all(|f| f.append.is_none() && f.reply_message_id.is_none())
    );
    let card = closed(r.text("?⟦/say⟧"));
    assert!(
        matches!(card.control.as_deref(), Some(MarkedControl::Question(q)) if q.verb == xmatrix_cli_channel::QuestionVerb::Choose && q.options == ["Approve", "Decline"])
    );
    let del = closed(r.text("⟦say delete:m-1⟧⟦/say⟧"));
    assert!(
        del.body.is_empty()
            && matches!(del.control.as_deref(), Some(MarkedControl::DeleteMessage { message_id, .. }) if message_id == "m-1")
    );
    assert!(r.text("⟦status⟧Running Wave 2 tests⟦/status⟧").is_empty());
    assert!(
        frames(&mut r)
            .iter()
            .any(|f| f.state == LiveOutputState::Tool
                && f.tool_name.as_deref() == Some("status")
                && f.tool_detail.as_deref() == Some("Running Wave 2 tests"))
    );
    assert!(
        matches!(r.text("⟦doc⟧missing target⟦/doc⟧").as_slice(), [ReplyEnd::Invalid { header, reason }] if header == "⟦doc⟧" && reason.contains("Missing required target"))
    );

    // Placement parity across after / under / tail / default under / default after.
    let cases: &[(
        &str,
        Option<DraftPlacement>,
        Option<&str>,
        Option<&str>,
        bool,
    )] = &[
        ("⟦say after:b-1⟧A", None, Some("b-1"), None, true),
        ("⟦say under:b-2⟧B", None, None, Some("b-2"), true),
        ("⟦say final⟧C", None, None, None, false),
        (
            "⟦say final⟧D",
            Some(DraftPlacement::Under("m-mid".into())),
            None,
            Some("m-mid"),
            false,
        ),
        (
            "⟦say final⟧E",
            Some(DraftPlacement::After("m-child".into())),
            Some("m-child"),
            None,
            false,
        ),
    ];
    for (open, default_p, exp_after, exp_under, exp_explicit) in cases {
        let mut pr = reporter();
        pr.turn_started();
        let _ = frames(&mut pr);
        pr.set_default_reply_placement(default_p.clone());
        assert!(pr.text(open).is_empty());
        let live = frames(&mut pr);
        assert!(live.iter().any(|f| f.reply_message_id.is_some()
            && f.reply_after_message_id.as_deref() == *exp_after
            && f.reply_under_message_id.as_deref() == *exp_under));
        let c = closed(pr.text("⟦/say⟧"));
        assert_eq!(
            (c.after.as_deref(), c.under.as_deref(), c.explicit_placement),
            (*exp_after, *exp_under, *exp_explicit)
        );
    }

    // Non-final edit:self creates under trigger, then edits in place and keeps subsequent tools anchored.
    let mut r2 = reporter();
    r2.set_trigger_message_id(Some("trigger-1".into()));
    r2.set_default_reply_placement(Some(DraftPlacement::Under("trigger-1".into())));
    r2.turn_started();
    let tf = frames(&mut r2).pop().unwrap();
    let twp = tf.working_presence.as_ref().unwrap();
    assert_eq!(
        (twp.verb.as_str(), twp.block_id.as_deref(), tf.phase_since),
        ("thinking", tf.work_message_id.as_deref(), twp.since)
    );
    let first = closed(r2.text("⟦doc edit:self⟧Initial.⟦/doc⟧"));
    assert_eq!(
        (
            first.edit.as_deref(),
            first.under.as_deref(),
            first.streamed
        ),
        (Some("self"), Some("trigger-1"), true)
    );
    let _ = r2.text("⟦doc edit:self⟧Updated.");
    assert!(
        frames(&mut r2)
            .iter()
            .any(|f| f.edit_message_id.as_deref() == Some(first.reply.message_id.as_str()))
    );
    let second = closed(r2.text("⟦/doc⟧"));
    assert_eq!((second.edit.as_deref(), second.under), (Some("self"), None));
    r2.tool(Some("Bash"), Some("pnpm test"), None);
    let tool_f = frames(&mut r2).pop().unwrap();
    assert_eq!(
        tool_f.anchor_message_id.as_deref(),
        Some(first.reply.message_id.as_str())
    );
    assert_eq!(
        tool_f.working_presence.as_ref().unwrap().object.as_deref(),
        Some("Bash · pnpm test")
    );
}

#[test]
fn work_spans_diffs_parallel_tools_checkpoints_sanitization_and_message_boundaries() {
    // Tool name bounds, BOM stripping, and secret redaction.
    let mut r = reporter();
    r.tool(
        Some(&format!("mcp__server__{}\n", "x".repeat(200))),
        None,
        None,
    );
    let name = r.next_frame(true).unwrap().tool_name.unwrap();
    assert_eq!(name.chars().count(), TOOL_NAME_MAX_CHARS);
    assert!(!name.contains('\n'));
    r.tool(Some(""), None, None);
    assert_eq!(r.next_frame(true).unwrap().tool_name, None);
    assert_eq!(
        sanitize_tool_detail("curl -H 'Authorization: Bearer secret123' https://user:pass@example.com/api?token=abc&q=1\nsecond").as_deref(),
        Some("curl -H 'Authorization: Bearer [redacted]' https://[redacted]@example.com/api?token=[redacted]&q=1")
    );
    assert_eq!(
        sanitize_tool_detail("OPENAI_API_KEY=sk-1234567890abcdef --password supersecret")
            .as_deref(),
        Some("OPENAI_API_KEY=[redacted] --password [redacted]")
    );
    let long = sanitize_tool_detail(&"a".repeat(250)).unwrap();
    assert_eq!(long.chars().count(), LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS);
    assert!(long.ends_with('…') && sanitize_tool_detail(" \n\t ").is_none());

    // Work span rotation, BOM trim, 2-phase enrichment, diff budget & repeated unfitted enrichments.
    let mut r = reporter();
    r.turn_started();
    let empty_id = r.next_frame(true).unwrap().work_message_id.unwrap();
    r.turn_ended();
    assert!(r.take_committed_work().is_empty());

    r.turn_started();
    let span1 = r.next_frame(true).unwrap().work_message_id.unwrap();
    assert_ne!(span1, empty_id);
    r.tool(Some("\u{FEFF}Edit\u{FEFF}"), None, None);
    let _ = r.next_frame(true);
    r.tool(
        Some("\u{FEFF}Edit\u{FEFF}"),
        Some("\u{FEFF}a.tsx\u{FEFF}"),
        Some("-old\n+new"),
    );
    let ef = r.next_frame(true).unwrap();
    assert_eq!(
        (ef.tool_detail.as_deref(), ef.tool_diff.as_deref()),
        (Some("a.tsx"), Some("-old\n+new"))
    );
    r.thinking();
    let _ = r.next_frame(true);
    r.tool(Some("fileChange"), None, None);
    let _ = r.next_frame(true);
    r.enrich_tool(
        Some("fileChange"),
        Some("b.tsx"),
        Some("@@ -1 +1 @@\n-a\n+b"),
        true,
    );
    let q = frames(&mut r);
    assert_eq!(
        (q.len(), q[0].state, q[1].state),
        (2, LiveOutputState::Tool, LiveOutputState::Thinking)
    );
    assert_eq!(r.text("⟦say final⟧Done.⟦/say⟧").len(), 1);
    let comm = r.take_committed_work();
    assert_eq!(
        (comm.len(), comm[0].message_id.as_str()),
        (1, span1.as_str())
    );
    match &comm[0].activity {
        ChannelActivity::Work { steps, .. } => {
            assert_eq!(
                (
                    steps.len(),
                    steps[0].tool.as_str(),
                    steps[0].diff.as_deref(),
                    steps[1].diff.as_deref()
                ),
                (2, "Edit", Some("-old\n+new"), Some("@@ -1 +1 @@\n-a\n+b"))
            );
        }
        other => panic!("{other:?}"),
    }

    // Diff budget with repeated unfitted streaming enrichments never exceeds cap.
    r.turn_started();
    let full = "+".repeat(LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS);
    for i in 0..5 {
        r.tool(Some("Edit"), Some(&format!("a{i}.rs")), Some(&full));
        r.thinking();
    }
    r.tool(Some("Edit"), Some("near.rs"), Some(&"+".repeat(3_850)));
    r.thinking();
    r.tool(Some("Edit"), Some("tiny.rs"), Some(&"+".repeat(50)));
    let bigger = "+".repeat(500);
    for _ in 0..8 {
        r.enrich_tool(Some("Edit"), Some("tiny.rs"), Some(&bigger), false);
    }
    r.thinking();
    r.tool(Some("Edit"), Some("overflow.rs"), Some(&bigger));
    r.turn_ended();
    let total = committed_work_diff_chars(&r.take_committed_work()[0]);
    assert!(total > 0 && total <= WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS);

    // Multi-turn edit reuses evaluationId & binds subject_block_id; read-only turn stays None.
    let work_ids = |c: &[CommittedWork]| match &c[0].activity {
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
        other => panic!("{other:?}"),
    };
    let mut r = reporter();
    r.turn_started();
    r.tool(Some("Read"), Some("a.ts"), None);
    let _ = r.text("⟦doc edit:block-13⟧v1⟦/doc⟧");
    r.turn_ended();
    let (e1, t1, s1) = work_ids(&r.take_committed_work());
    r.turn_started();
    r.tool(Some("Bash"), Some("test"), None);
    let _ = r.text("⟦doc edit:block-13 final⟧v2⟦/doc⟧");
    r.turn_ended();
    let (e2, t2, s2) = work_ids(&r.take_committed_work());
    assert_eq!(
        (s1.as_deref(), s2.as_deref(), e2),
        (Some("block-13"), Some("block-13"), e1)
    );
    assert_ne!(t2, t1);
    r.turn_started();
    r.tool(Some("Bash"), Some("gh pr checks"), None);
    r.turn_ended();
    assert_eq!(work_ids(&r.take_committed_work()).2, None);

    // Parallel tools stay in Tool until all finish.
    let mut r = reporter();
    r.turn_started();
    let _ = frames(&mut r);
    r.tool_with_id(
        Some("c-bash"),
        Some("Bash"),
        Some("cargo test"),
        None,
        false,
    );
    let bash_since = frames(&mut r).last().unwrap().phase_since.unwrap();
    r.tool_with_id(Some("c-read"), Some("Read"), Some("lib.rs"), None, false);
    assert_eq!(
        frames(&mut r).pop().unwrap().tool_name.as_deref(),
        Some("Read")
    );
    r.enrich_tool_with_id(Some("c-read"), Some("Read"), None, None, true);
    let after_read = frames(&mut r).pop().unwrap();
    assert_eq!(
        (
            after_read.state,
            after_read.tool_name.as_deref(),
            after_read.phase_since
        ),
        (LiveOutputState::Tool, Some("Bash"), Some(bash_since))
    );
    r.enrich_tool_with_id(Some("c-bash"), Some("Bash"), None, None, true);
    assert_eq!(
        frames(&mut r).pop().unwrap().state,
        LiveOutputState::Thinking
    );

    // Work span checkpoints coalesce then finalize.
    let mut r = reporter();
    r.turn_started();
    let wid = r.next_frame(true).unwrap().work_message_id.unwrap();
    let t0 = std::time::Instant::now();
    assert!(
        r.take_due_work_checkpoint(t0 + Duration::from_secs(10))
            .is_none()
    );
    r.tool(Some("Read"), Some("app.tsx"), None);
    assert!(r.take_due_work_checkpoint(t0).is_none());
    r.enrich_tool(Some("Edit"), Some("app.tsx"), Some("-a\n+b"), false);
    let t1 = t0 + WORK_CHECKPOINT_FIRST_DELAY + Duration::from_millis(50);
    let cp1 = r.take_due_work_checkpoint(t1).unwrap();
    assert_eq!(cp1.message_id, wid);
    assert!(
        r.take_due_work_checkpoint(t1 + Duration::from_secs(10))
            .is_none()
    );
    r.tool(Some("Bash"), Some("cargo test"), None);
    assert!(
        r.take_due_work_checkpoint(t1 + Duration::from_secs(5))
            .is_none()
    );
    assert!(
        r.take_due_work_checkpoint(t1 + WORK_CHECKPOINT_EVERY + Duration::from_millis(50))
            .is_some()
    );
    r.turn_ended();
    let fin = r.take_committed_work();
    assert!(
        matches!(&fin[0].activity, ChannelActivity::Work { steps, in_progress: None, .. } if steps.len() == 2)
    );

    // Beta.286 unclosed prefix + tool boundary + watchdog nudge + message id switch + steer boundary.
    for prefix in [
        "`xmatrix --version",
        "```sh\nxmatrix",
        "⟦doc edit:self⟧`x",
        "⟦doc⟧miss `x",
        "⟦status⟧old `x",
    ] {
        let mut r = reporter();
        r.set_default_reply_placement(Some(DraftPlacement::Under("t-1".into())));
        r.turn_started();
        let _ = closed(r.text("⟦doc edit:self⟧step 3⟦/doc⟧"));
        assert!(
            !r.text(prefix)
                .iter()
                .any(|e| matches!(e, ReplyEnd::Closed(_)))
        );
        assert!(
            !r.tool(Some("Bash"), Some("xmatrix --version"), None)
                .iter()
                .any(|e| matches!(e, ReplyEnd::Closed(_)))
        );
        let patch = closed(r.text(
            "⟦status⟧含 `tick`\n⟦doc patch:self final⟧\n<<<\nstep 3\n===\ndone\n>>>\n⟦/doc⟧",
        ));
        assert_eq!(
            (patch.patch.as_deref(), patch.final_reply),
            (Some("self"), true)
        );
        assert!(frames(&mut r).iter().all(|f| f.append.is_none()) && r.turn_ended().is_empty());
    }

    let mut r = reporter();
    r.set_default_reply_placement(Some(DraftPlacement::Under("t-1".into())));
    r.turn_started();
    assert!(r.text("⟦status⟧checking CI").is_empty());
    for i in 0..8 {
        r.tool(Some("Bash"), Some(&format!("step {i}")), None);
    }
    let nudge = r.live_sync.take_nudge(
        std::time::Instant::now() + Duration::from_secs(181),
        false,
        true,
    );
    assert!(
        nudge
            .as_deref()
            .is_some_and(|s| s.contains("⟦doc edit:self⟧"))
    );
    assert_eq!(
        closed(r.text("⟦doc under:#1⟧posted.⟦/doc⟧"))
            .under
            .as_deref(),
        Some("#1")
    );

    let mut r = reporter();
    r.turn_started();
    assert_eq!(r.text_for_message(Some("m1"), "⟦doc confirm @codex after:#1⟧ok?⟦/doc⟧\n⟦status⟧`t\n⟦doc patch:self final⟧\n<<<\na\n===\n`x").len(), 1);
    assert!(r.finish_message_boundary().is_empty());
    r.thinking();
    r.tool(Some("Bash"), Some("history"), None);
    assert_eq!(
        closed(r.text_for_message(
            Some("m2"),
            "⟦status⟧`t\n⟦doc patch:self final⟧\n<<<\na\n===\nb\n>>>\n⟦/doc⟧"
        ))
        .body,
        "<<<\na\n===\nb\n>>>"
    );

    let mut r = reporter();
    r.turn_started();
    assert!(
        r.text_for_message(Some("m1"), "⟦doc under:#1⟧Half")
            .is_empty()
    );
    let ab_id = r.next_frame(true).unwrap().reply_message_id.unwrap();
    assert_eq!(
        closed(r.text_for_message(Some("m2"), "⟦doc under:#1 final⟧Clean.⟦/doc⟧")).body,
        "Clean."
    );
    assert!(
        frames(&mut r)
            .iter()
            .any(|f| f.reply_abandoned == Some(true)
                && f.reply_message_id.as_deref() == Some(ab_id.as_str()))
    );
}

#[test]
fn block_stream_v1_lifecycle_edges_utf16_emoji_and_upgrade() {
    // 1. Marker-only + whitespace waits; first visible text opens immediately; cursor stays text-free.
    let mut r = reporter();
    r.set_use_block_stream(true);
    r.turn_started();
    assert!(r.text("⟦doc under:m-10⟧").is_empty() && r.drain_block_stream_outbox().is_empty());
    assert!(r.text("   \n\t").is_empty() && r.drain_block_stream_outbox().is_empty());
    assert!(r.text("Hello").is_empty());
    let open = r.drain_block_stream_outbox();
    let bid = match &open[..] {
        [
            AgentInstanceClientMessage::BlockStreamOpen {
                block_id,
                mode: BlockStreamMode::Create,
                placement,
                initial_text: Some(t),
                ..
            },
        ] => {
            assert_eq!(
                (
                    placement
                        .as_ref()
                        .and_then(|p| p.under_message_id.as_deref()),
                    t.as_str()
                ),
                (Some("m-10"), "Hello")
            );
            block_id.clone()
        }
        other => panic!("{other:?}"),
    };
    let cf = r.next_frame(true).unwrap();
    assert_eq!(
        (cf.append, cf.reply_message_id, cf.edit_message_id),
        (None, None, None)
    );
    assert_eq!(cf.working_presence.as_ref().unwrap().verb, "writing");
    assert!(r.text(" world").is_empty());
    assert!(
        matches!(r.take_block_stream_frames().as_slice(), [AgentInstanceClientMessage::BlockStreamDelta { seq: 1, append, .. }] if append == " world")
    );
    let rep = closed(r.text("!⟦/doc⟧"));
    assert_eq!(
        rep.block_stream,
        Some(ClosedBlockStream {
            block_id: bid.clone(),
            mode: BlockStreamMode::Create
        })
    );
    assert!(
        matches!(r.drain_block_stream_outbox().as_slice(), [AgentInstanceClientMessage::BlockStreamDelta { seq: 2, append, .. }] if append == "!")
    );

    // 2. Edit open + unclosed abort; live edit before receipt keeps one block across assistant messages.
    let mut r = reporter();
    r.set_use_block_stream(true);
    r.turn_started();
    assert!(r.text("⟦doc edit:block-99⟧Revised").is_empty());
    assert!(
        matches!(r.take_block_stream_frames().as_slice(), [AgentInstanceClientMessage::BlockStreamOpen { block_id, mode: BlockStreamMode::Replace, initial_text: Some(t), .. }] if block_id == "block-99" && t == "Revised")
    );
    assert_eq!(
        r.next_frame(true)
            .unwrap()
            .working_presence
            .as_ref()
            .unwrap()
            .verb,
        "editing"
    );
    assert_eq!(r.turn_ended(), [ReplyEnd::Unclosed]);
    assert!(
        matches!(r.drain_block_stream_outbox().as_slice(), [AgentInstanceClientMessage::BlockStreamAbort { block_id, reason: Some(reason), .. }] if block_id == "block-99" && reason == "unclosed")
    );

    let mut r = Reporter::new("live-edit-before-receipt");
    r.set_use_block_stream(true);
    r.turn_started();
    let first = closed(r.text_for_message(Some("a"), "⟦doc under:q⟧First.⟦/doc⟧"));
    let fid = first.reply.message_id;
    assert_eq!(r.drain_block_stream_outbox().len(), 1);
    r.text_for_message(Some("b"), "⟦doc edit:self final⟧Second.");
    r.set_use_block_stream(true);
    let rev = closed(r.text("⟦/doc⟧"));
    assert_eq!(
        (
            rev.streamed_edit.as_deref(),
            rev.block_stream.is_none(),
            r.drain_block_stream_outbox().is_empty()
        ),
        (Some(fid.as_str()), true, true)
    );
    r.turn_ended();
    r.turn_started();
    let next = closed(r.text("⟦doc edit:self⟧Independent.⟦/doc⟧"));
    assert_ne!(next.reply.message_id, fid);

    // 3. Upgrade pre-connect unshown draft; delta drop rollback; surrogate-pair emoji UTF-16 split.
    let mut r = reporter();
    r.set_use_block_stream(false);
    r.turn_started();
    assert!(
        r.text("⟦doc append⟧先吐出的第一行").is_empty()
            && r.drain_block_stream_outbox().is_empty()
    );
    r.set_use_block_stream(true);
    assert!(
        matches!(r.drain_block_stream_outbox().as_slice(), [AgentInstanceClientMessage::BlockStreamOpen { initial_text: Some(t), .. }] if t == "先吐出的第一行")
    );
    let mut r = reporter();
    r.set_use_block_stream(true);
    r.turn_started();
    assert!(r.text("⟦doc append⟧前半段").is_empty());
    let id = match &r.drain_block_stream_outbox()[0] {
        AgentInstanceClientMessage::BlockStreamOpen { block_id, .. } => block_id.clone(),
        other => panic!("{other:?}"),
    };
    assert!(r.text("后半段").is_empty() && r.take_block_stream_frames().len() == 1);
    r.block_stream_open_dropped(&id);
    assert!(
        matches!(r.take_block_stream_frames().as_slice(), [AgentInstanceClientMessage::BlockStreamOpen { block_id, initial_text: Some(t), .. }] if block_id == &id && t == "前半段后半段")
    );

    let mut r = reporter();
    r.set_use_block_stream(true);
    r.turn_started();
    let _ = closed(r.text(&format!("⟦doc append final⟧{}⟦/doc⟧", "🚀".repeat(5_000))));
    let out = r.drain_block_stream_outbox();
    assert_eq!(out.len(), 2);
    match (&out[0], &out[1]) {
        (
            AgentInstanceClientMessage::BlockStreamOpen {
                initial_text: Some(t1),
                ..
            },
            AgentInstanceClientMessage::BlockStreamDelta {
                seq: 1, append: t2, ..
            },
        ) => {
            assert_eq!(t1.encode_utf16().count(), BLOCK_STREAM_DELTA_MAX_CHARS);
            assert_eq!(
                t2.encode_utf16().count(),
                10_000 - BLOCK_STREAM_DELTA_MAX_CHARS
            );
        }
        other => panic!("{other:?}"),
    }
}

#[tokio::test]
async fn observe_trace_dedups_backends_and_respects_page_co_write_boundary() {
    use futures_util::{SinkExt as _, StreamExt as _};
    use xmatrix_cli_core::page_assistant_output::CAPABILITY as PAGE_OUTPUT_CAPABILITY;
    use xmatrix_cli_core::protocol::AgentInstanceServerMessage;

    // 1. Multi-backend trace observation without tool input leakage + codex liveStreamed dedup.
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
    let agent = test_agent("builder", "codex");
    let obs =
        |phase, source, payload| observe_trace(&relay, &agent, TURN, phase, source, &payload);
    let state = || {
        let all = locked(&LIVE);
        let r = &all.get(TURN).unwrap().reporter;
        (
            r.state,
            r.tool_name.clone(),
            r.draft.as_ref().map(|d| d.text.clone()),
        )
    };
    assert!(!obs(
        "turn_started",
        "codex_app_server",
        serde_json::json!({})
    ));
    assert_eq!(state(), (LiveOutputState::Thinking, None, None));
    obs(
        "assistant_delta",
        "acp",
        serde_json::json!({"delta":"⟦say⟧Half"}),
    );
    obs(
        "assistant_delta",
        CLAUDE_SOURCE,
        serde_json::json!({"delta":" twice"}),
    );
    assert_eq!(
        state(),
        (LiveOutputState::Writing, None, Some("Half".into()))
    );
    obs(
        "tool_call",
        "acp",
        serde_json::json!({"update":{"kind":"execute","title":"rm -rf ./secret"}}),
    );
    assert_eq!(state().1.as_deref(), Some("execute"));
    obs(
        "tool_call_started",
        CLAUDE_SOURCE,
        serde_json::json!({"item":{"name":"Bash","input":{"command":"cat .env"}}}),
    );
    assert_eq!(state().1.as_deref(), Some("Bash"));
    obs("tool_result", CLAUDE_SOURCE, serde_json::json!({}));
    assert_eq!(state().0, LiveOutputState::Thinking);
    obs(
        "runtime_event",
        "codex_app_server",
        serde_json::json!({"category":"tool","status":"started","summary":"ls"}),
    );
    assert_eq!((state().0, state().1), (LiveOutputState::Tool, None));
    assert!(obs(
        "turn_interrupted",
        "codex_app_server",
        serde_json::json!({})
    ));
    assert_eq!(state(), (LiveOutputState::Idle, None, None));
    assert!(heard.try_recv().is_err());

    const CODEX_CH: &str = "chan-codex-live-dedup";
    observe_trace(
        &relay,
        &agent,
        CODEX_CH,
        "turn_started",
        "codex_app_server",
        &serde_json::json!({}),
    );
    text_with_message_id(
        &relay,
        &agent,
        CODEX_CH,
        Some("item-1"),
        "⟦doc append⟧实时首行",
    );
    observe_trace(
        &relay,
        &agent,
        CODEX_CH,
        "assistant_delta",
        "codex_app_server",
        &serde_json::json!({"delta":"⟦doc append⟧实时首行","messageId":"item-1","liveStreamed":true}),
    );
    assert_eq!(
        locked(&LIVE)
            .get(CODEX_CH)
            .and_then(|l| l.reporter.draft.as_ref())
            .map(|d| d.text.clone())
            .as_deref(),
        Some("实时首行")
    );
    observe_trace(
        &relay,
        &agent,
        CODEX_CH,
        "turn_interrupted",
        "codex_app_server",
        &serde_json::json!({}),
    );

    // 2. page_assistant_output_v1 does not swallow ordinary Channel marked replies, but Page co-write turns do.
    const P_CH: &str = "c-live-page-output-cap-does-not-swallow-say";
    let _ = rustls::crypto::ring::default_provider().install_default();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let agy = test_agent("antigravity", "antigravity");
    let agy_srv = agy.clone();
    let (ws_tx, mut ws_rx) = tokio::sync::mpsc::unbounded_channel::<Value>();
    let server = tokio::spawn(async move {
        let (s, _) = listener.accept().await.unwrap();
        let mut ws = tokio_tungstenite::accept_async(s).await.unwrap();
        let _ = ws.next().await;
        for msg in [
            AgentInstanceServerMessage::AgentInstanceConnected {
                agent: agy_srv,
                peers: Vec::new(),
                hub_version: None,
                hub_release_channel: None,
                hub_capabilities: Some(vec![PAGE_OUTPUT_CAPABILITY.into()]),
            },
            AgentInstanceServerMessage::LiveOutputWanted {
                channel_id: P_CH.into(),
                for_ms: 60_000,
            },
        ] {
            ws.send(tokio_tungstenite::tungstenite::Message::Text(
                serde_json::to_string(&msg).unwrap().into(),
            ))
            .await
            .unwrap();
        }
        while let Some(Ok(m)) = ws.next().await {
            if let Ok(t) = m.into_text()
                && let Ok(v) = serde_json::from_str::<Value>(&t)
            {
                let _ = ws_tx.send(v);
            }
        }
    });
    let mut p_client = AgentInstanceConnectionClient::new(
        format!("ws://{addr}/ws/agent-instances"),
        "token".into(),
        "antigravity".into(),
        "antigravity".into(),
        None,
    );
    let mut p_heard = p_client.event_rx.take().unwrap();
    let p_relay = Arc::new(p_client);
    p_relay.register().await.unwrap();
    tokio::time::timeout(Duration::from_secs(2), async {
        while !p_relay.live_output_wanted(P_CH) {
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await
    .unwrap();
    let send_trace = |phase: &'static str, payload: Value| {
        crate::runtime_presence_updates::send_llm_trace_with_source(
            &p_relay, P_CH, phase, "acp", &agy, None, None, payload,
        )
    };
    send_trace("turn_started", serde_json::json!({})).await;
    assert!(crate::runtime_page_output::enabled(P_CH) && !writes_a_page(P_CH));
    send_trace(
        "assistant_delta",
        serde_json::json!({"delta":"⟦say⟧Hello from ACP"}),
    )
    .await;
    let streamed = tokio::time::timeout(Duration::from_secs(2), async {
        while let Some(f) = ws_rx.recv().await {
            if f["type"] == "live_output"
                && f["append"] == "Hello from ACP"
                && f["replyMessageId"].is_string()
            {
                return f;
            }
        }
        panic!("closed before stream");
    })
    .await
    .unwrap();
    assert_eq!(streamed["state"], "writing");
    send_trace("turn_completed", serde_json::json!({})).await;
    let notice = tokio::time::timeout(Duration::from_secs(2), async {
        while let Some(ev) = p_heard.recv().await {
            if let xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent::PageCoWrite(xmatrix_cli_core::page_co_write::PageCoWriteEvent::Outcome { prompt, .. }) = ev && prompt.contains("never closed with ⟦/doc⟧") {
                return prompt;
            }
        }
        panic!("missing unclosed notice");
    }).await.unwrap();
    assert!(notice.contains("[Reply]"));

    text_with_message_id(&p_relay, &agy, P_CH, None, "⟦say⟧Streaming from Claude");
    assert_eq!(
        locked(&LIVE)
            .get(P_CH)
            .and_then(|l| l.reporter.draft.as_ref())
            .map(|d| d.text.as_str()),
        Some("Streaming from Claude")
    );
    observe_trace(
        &p_relay,
        &agy,
        P_CH,
        "turn_interrupted",
        "acp",
        &serde_json::json!({}),
    );

    crate::runtime_page_co_write::follow(
        &p_relay,
        P_CH,
        &xmatrix_cli_core::protocol::ChannelPageCoWrite {
            version: 1,
            space_id: "space-1".into(),
            page_id: "page-1".into(),
            active: true,
        },
        false,
    );
    crate::runtime_page_co_write::turn_queued(P_CH, 1);
    send_trace("turn_started", serde_json::json!({})).await;
    assert!(writes_a_page(P_CH));
    send_trace(
        "assistant_delta",
        serde_json::json!({"delta":"⟦say⟧Not a channel reply"}),
    )
    .await;
    assert!(
        locked(&LIVE)
            .get(P_CH)
            .and_then(|l| l.reporter.draft.as_ref())
            .is_none()
    );
    send_trace("turn_completed", serde_json::json!({})).await;
    assert!(!writes_a_page(P_CH));
    server.abort();
}
