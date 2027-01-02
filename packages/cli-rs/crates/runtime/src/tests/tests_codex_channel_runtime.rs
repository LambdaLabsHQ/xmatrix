mod attachment_fixture {
    include!("../../../core/tests/support/attachment_fixture.rs");
}

fn seeded_inbound_messages() -> Vec<InboundChannelMessage> {
    vec![inbound_channel_message_from_event(channel_message_event("m1", "chan-a", "seed")).unwrap()]
}

fn assert_channel_message_ids(messages: &[InboundChannelMessage], expected: &[&str]) {
    assert_eq!(messages.len(), expected.len());
    for (message, expected_id) in messages.iter().zip(expected) {
        assert_eq!(&message.message_id, expected_id);
    }
}

#[test]
fn inbound_prompt_rendering_hub_prompts_comments_replies_and_browser_pages() {
    let prompt = combined_inbound_channel_prompt(vec![
        "xMatrix channel chan-a blockId=m1 from Yiming Hu [user]: first".into(),
        "xMatrix channel chan-a blockId=m2 from Yiming Hu [user]: second".into(),
    ]);
    assert!(prompt.starts_with("Multiple xMatrix document updates delivered together:"));
    assert_eq!(
        (
            prompt.matches("blockId=m1").count(),
            prompt.matches("blockId=m2").count(),
            prompt.matches("\n---\n").count()
        ),
        (1, 1, 1)
    );

    // Reply context + local image paths.
    let sender = test_sender("Yiming Hu");
    let reply = ChannelReplyContext {
        message_id: "reply-1".into(),
        from: MessageSender {
            kind: "agent".into(),
            label: "codex".into(),
            identity_id: Some("agent:codex".into()),
            instance_id: Some("inst-1".into()),
            ..test_sender("codex")
        },
        body_preview: "previous answer".into(),
        sent_at: "2026-01-01T00:00:00.000Z".into(),
        recalled_at: None,
    };
    let (mut f1, mut f2) = (LocalImageFiles::empty(), LocalImageFiles::empty());
    f1.remember_path("att-1", PathBuf::from("/tmp/one.png"));
    f2.remember_path("att-2", PathBuf::from("/tmp/two.png"));
    let combined = combined_inbound_channel_prompt(vec![
        format_incoming_channel_message_with_context(
            "chan-a",
            Some("m1"),
            Some("reply-1"),
            Some(&reply),
            true,
            &sender,
            None,
            "first",
            Some(&[test_attachment("att-1", "one.png")]),
            Some(&f1),
        ),
        format_incoming_channel_message_with_context(
            "chan-a",
            Some("m2"),
            None,
            None,
            false,
            &sender,
            None,
            "second",
            Some(&[test_attachment("att-2", "two.png")]),
            Some(&f2),
        ),
    ]);
    assert!(
        combined.contains("blockId=m1 replyToBlockId=reply-1")
            && !combined.contains("Reply context:")
    );
    assert!(
        combined.contains("- image one.png at /tmp/one.png")
            && combined.contains("- image two.png at /tmp/two.png")
    );

    // Hub prompt passthrough + local copies + fallback rendering.
    let mk_msg = |hub_prompt: Option<&str>| {
        let mut m = test_inbound_message("m-hub", "chan-hub-prompt", "look");
        m.hub_prompt = hub_prompt.map(str::to_string);
        m.attachments = Some(vec![test_attachment("att-1", "one.png")]);
        m
    };
    let agent = test_agent_record();
    let hub = "xMatrix channel chan-hub-prompt blockId=m-hub from Yiming Hu [user]:look";
    assert_eq!(mk_msg(Some(hub)).prompt_text(&agent, None), hub);
    let mut rev = mk_msg(Some(hub));
    rev.entity_version = Some(2);
    assert_eq!(rev.prompt_text(&agent, None), hub);
    rev.previous_body = Some("look".into());
    rev.body = "look again".into();
    let supplied =
        "Hub context\n\n[Edit diff]\nblockId=m-hub v2 charOffset=[4,10) UTF-16\n+  again";
    rev.hub_prompt = Some(supplied.into());
    assert_eq!(rev.prompt_text(&agent, None), supplied);
    let with_files = mk_msg(Some(hub)).prompt_text(&agent, Some(&f1));
    assert!(with_files.starts_with(hub) && with_files.ends_with("\n\nLocal copies:\n- image one.png at /tmp/one.png (68 bytes, image/png) — read this file to view the image"));
    assert!(
        mk_msg(None)
            .prompt_text(&agent, None)
            .starts_with("xMatrix channel chan-hub-prompt blockId=m-hub deliveredAt=")
    );

    // No Hub prompt: include the source change without suggesting a reply location.
    let mut edited = test_channel_message("m2", "chan-anchored-reply", "What does this mean?");
    edited.entity_version = Some(2);
    edited.parent_message_id = Some("m1".into());
    edited.previous_body = Some("What?".into());
    let edited_prompt = inbound_channel_batch_prompt(
        &[inbound_channel_message_from_event(channel_live_event(edited, None, None)).unwrap()],
        &agent,
    );
    assert!(edited_prompt.contains("blockId=m2 v2 charOffset=[4,19) UTF-16"));
    assert!(edited_prompt.contains("+  does this mean"));
    assert!(!edited_prompt.contains("⟦doc ") && !edited_prompt.contains("document placement"));

    let mut croot = test_channel_message(
        "c11",
        "chan-comment",
        "```comment\ntarget: b10\nquote: 金标 + 矩阵号\n```\n给我找几个例子？",
    );
    croot.parent_message_id = Some("b10".into());
    let root_msg =
        inbound_channel_message_from_event(channel_live_event(croot, None, None)).unwrap();
    assert_eq!(
        root_msg.reply_anchor(),
        Some(crate::runtime_live_output::ReplyAnchor::After("c11"))
    );
    let cp = inbound_channel_batch_prompt(&[root_msg], &agent);
    assert!(cp.contains("[Inline comment] commentId=c11 blockId=b10"));
    assert!(!cp.contains("⟦doc "));

    let mut creply = test_channel_message("r13", "chan-comment", "给我找几个例子？");
    creply.parent_message_id = Some("b10".into());
    creply.after_message_id = Some("c11".into());
    let mut reply_msg =
        inbound_channel_message_from_event(channel_live_event(creply, None, None)).unwrap();
    reply_msg.hub_prompt = Some("xMatrix channel chan-comment #13 blockId=r13 from Daniel [user]:给我找几个例子？\n\n[xMatrix document placement] This message is a reply in inline comment #11 (c11) on block #10 (b10).".into());
    assert_eq!(
        reply_msg.reply_anchor(),
        Some(crate::runtime_live_output::ReplyAnchor::After("r13"))
    );

    reply_msg.parent_message_id = None;
    reply_msg.hub_prompt = Some("More?\n\n[Inline comment] commentId=c11 blockId=b10".into());
    assert_eq!(
        reply_msg.reply_anchor(),
        Some(crate::runtime_live_output::ReplyAnchor::After("r13"))
    );

    // Combined attachments across messages.
    let mut m1 = test_inbound_message("m1", "chan-a", "first");
    m1.attachments = Some(vec![test_attachment("att-1", "one.png")]);
    let mut m2 = test_inbound_message("m2", "chan-a", "second");
    m2.attachments = Some(vec![test_attachment("att-2", "two.png")]);
    let atts = combined_inbound_channel_attachments(&[m1, m2]).unwrap();
    assert_eq!(
        (atts.len(), atts[0].id.as_str(), atts[1].id.as_str()),
        (2, "att-1", "att-2")
    );

    // Linked agent, cross-channel reply, and Chrome side panel headers.
    let linked = MessageSender {
        kind: "agent".into(),
        label: "claude:3".into(),
        origin_channel_id: Some("chan-home".into()),
        ..test_sender("claude:3")
    };
    assert!(
        format_incoming_channel_message("chan-away", &linked, "confirm?", None)
            .contains("xMatrix channel chan-away from claude:3 [agent] via Channel chan-home:")
    );
    let local = MessageSender {
        kind: "agent".into(),
        label: "claude:3".into(),
        ..test_sender("claude:3")
    };
    assert!(
        format_incoming_channel_message("chan-away", &local, "hi", None)
            .contains("xMatrix channel chan-away from claude:3 [agent]:")
    );

    let relayed = MessageSender {
        kind: "user".into(),
        label: "claude:2".into(),
        ..test_sender("claude:2")
    };
    let relay_meta = serde_json::json!({"xmatrixProvenance":"cross_channel_reply","crossChannelReply":{"sourceChannelId":"chan-away","sourceMessageId":"reply-9","linkMessageId":"link-1","replierKind":"agent"}});
    let rp = format_incoming_channel_message_with_context(
        "chan-home",
        Some("link-reply:reply-9"),
        None,
        None,
        false,
        &relayed,
        Some(&relay_meta),
        "confirmed",
        None,
        None,
    );
    assert!(rp.contains("from claude:2 [agent] replying in Channel chan-away to a cross-Channel request from this Channel (answer there in Channel chan-away, replying to blockId=reply-9):confirmed"));

    let person = MessageSender {
        kind: "user".into(),
        label: "Daniel".into(),
        ..test_sender("Daniel")
    };
    let ok_page = serde_json::json!({"browserPage":{"title":"Pool  sizing","href":"https://docs.example.test/pool"}});
    assert!(format_incoming_channel_message_with_context("chan-a", Some("m1"), None, None, false, &person, Some(&ok_page), "what?", None, None)
        .contains("what?\n\nViewing in Chrome: Pool sizing <https://docs.example.test/pool> (`xmatrix browse` reads this page from their browser)"));
    let bad_page = serde_json::json!({"browserPage":{"title":"x","href":"file:///etc/passwd"}});
    assert!(
        !format_incoming_channel_message_with_context(
            "chan-a",
            Some("m2"),
            None,
            None,
            false,
            &person,
            Some(&bad_page),
            "hi",
            None,
            None
        )
        .contains("Viewing in Chrome")
    );
}

#[test]
fn inbound_ready_drain_boundaries_revisions_and_slash_parking() {
    let agent = test_serialized_agent("codex");

    // 1. Stops at lifecycle boundary.
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    for ev in [
        channel_message_event("m1", "chan-a", "first"),
        channel_message_event("m2", "chan-a", "second"),
        AgentInstanceConnectionEvent::Disconnected {
            reason: "offline".into(),
        },
        channel_message_event("m3", "chan-a", "after disconnect"),
    ] {
        tx.send(ev).unwrap();
    }
    let (mut pending, mut msgs) = (VecDeque::new(), Vec::new());
    drain_ready_inbound_channel_messages(&mut rx, &mut pending, "chan-a", &mut msgs, None);
    assert_channel_message_ids(&msgs, &["m1", "m2"]);
    assert!(matches!(
        pending.pop_front(),
        Some(AgentInstanceConnectionEvent::Disconnected { .. })
    ));
    assert!(
        matches!(rx.try_recv().unwrap(), AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::ChannelMessageReceived { message, .. }) if message.message_id == "m3")
    );

    // 2. Combines tail revisions without splitting; keeps edited passage separate from new topic.
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let mut v1 = test_channel_message("tail", "chan-revise", "draft");
    v1.entity_version = Some(1);
    let mut v2 = v1.clone();
    v2.entity_version = Some(2);
    v2.body = "updated".into();
    tx.send(channel_live_event(v1, None, None)).unwrap();
    tx.send(channel_live_event(v2, None, None)).unwrap();
    tx.send(channel_message_event("different", "chan-revise", "new"))
        .unwrap();
    let (mut pending, mut batch) = (VecDeque::new(), Vec::new());
    drain_ready_inbound_channel_messages(&mut rx, &mut pending, "chan-revise", &mut batch, None);
    assert_channel_message_ids(&batch, &["tail"]);
    assert_eq!(
        (
            batch[0].previous_body.as_deref(),
            batch[0].body.as_str(),
            pending.len()
        ),
        (Some("draft"), "updated", 1)
    );

    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    tx.send(channel_message_event("m2", "chan-a", "A new topic"))
        .unwrap();
    let mut edited = test_channel_message("m1", "chan-a", "这是什么意思？");
    edited.entity_version = Some(2);
    let mut pending = VecDeque::from([channel_live_event(edited, None, None)]);
    let mut batch = Vec::new();
    drain_ready_inbound_channel_messages(&mut rx, &mut pending, "chan-a", &mut batch, None);
    assert_channel_message_ids(&batch, &["m1"]);
    let mut next = vec![inbound_channel_message_from_event(pending.pop_front().unwrap()).unwrap()];
    drain_ready_inbound_channel_messages(&mut rx, &mut pending, "chan-a", &mut next, None);
    assert_channel_message_ids(&next, &["m2"]);

    // 3. Slash command parks in pending and seeds its own lone batch; pending slash stays parked;
    //    without agent or with attachments, normal batching applies.
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    tx.send(channel_message_event("m1", "chan-a", "first"))
        .unwrap();
    tx.send(channel_message_event(
        "m2",
        "chan-a",
        "@codex:1 /goal ship it",
    ))
    .unwrap();
    tx.send(channel_message_event("m3", "chan-a", "after slash"))
        .unwrap();
    let (mut pending, mut msgs) = (VecDeque::new(), Vec::new());
    drain_ready_inbound_channel_messages(&mut rx, &mut pending, "chan-a", &mut msgs, Some(&agent));
    assert_channel_message_ids(&msgs, &["m1"]);
    assert_eq!(pending.len(), 1);
    let mut slash_batch =
        vec![inbound_channel_message_from_event(pending.pop_front().unwrap()).unwrap()];
    tx.send(channel_message_event("m4", "chan-a", "even newer"))
        .unwrap();
    drain_ready_inbound_channel_messages(
        &mut rx,
        &mut pending,
        "chan-a",
        &mut slash_batch,
        Some(&agent),
    );
    assert_eq!(
        (
            slash_batch.len(),
            single_message_slash_passthrough(&slash_batch, &agent).as_deref()
        ),
        (1, Some("/goal ship it"))
    );

    let (_tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let mut pending = VecDeque::from([
        channel_message_event("m2", "chan-a", "@codex:1 /goal clear"),
        channel_message_event("m3", "chan-a", "queued after slash"),
    ]);
    let mut msgs = seeded_inbound_messages();
    drain_ready_inbound_channel_messages(&mut rx, &mut pending, "chan-a", &mut msgs, Some(&agent));
    assert_channel_message_ids(&msgs, &["m1"]);
    assert_eq!(pending.len(), 2);
    assert_pending_message_front(&pending, "m2");

    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    tx.send(channel_message_event(
        "m2",
        "chan-a",
        "@codex:1 /goal ship it",
    ))
    .unwrap();
    let (mut pending, mut msgs) = (VecDeque::new(), seeded_inbound_messages());
    drain_ready_inbound_channel_messages(&mut rx, &mut pending, "chan-a", &mut msgs, None);
    assert_eq!((msgs.len(), pending.len()), (2, 0));

    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let mut att_msg = test_channel_message("m2", "chan-a", "@codex:1 /goal ship it");
    att_msg.attachments = Some(vec![test_attachment("att-1", "one.png")]);
    tx.send(channel_live_event(att_msg, None, None)).unwrap();
    let (mut pending, mut msgs) = (VecDeque::new(), seeded_inbound_messages());
    drain_ready_inbound_channel_messages(&mut rx, &mut pending, "chan-a", &mut msgs, Some(&agent));
    assert_eq!((msgs.len(), pending.len()), (2, 0));
}

#[test]
fn attachments_materialization_decoding_bootstrap_env_and_agent_names() {
    let sender = test_sender("Yiming Hu");
    let att = test_attachment("att-1", "screen.png");

    // Codex image attachment input + failed remote download fallback + data URL redaction.
    let prompt = format_incoming_channel_message(
        "chan-1",
        &sender,
        "我发了个图片，你能看到吗",
        Some(std::slice::from_ref(&att)),
    );
    let files = write_local_image_files(Some(std::slice::from_ref(&att))).unwrap();
    let input = codex_turn_input_items(
        &prompt,
        Some(std::slice::from_ref(&att)),
        Some(files.paths()),
    )
    .unwrap();
    assert_eq!(
        (
            input.len(),
            input[0]["type"].as_str(),
            input[1]["type"].as_str(),
            input[1]["url"].as_str()
        ),
        (
            2,
            Some("text"),
            Some("image"),
            Some("data:image/png;base64,iVBORw0KGgo=")
        )
    );
    let text = input[0]["text"].as_str().unwrap();
    assert!(
        text.contains("- image screen.png (68 bytes, image/png)")
            && !text.contains("xMatrix channel contract:")
            && !text.contains("data:image/png;base64")
    );

    let remote_att = ChannelAttachment {
        channel_id: Some("chan-1".into()),
        message_id: Some("message-1".into()),
        data_url: String::new(),
        url: Some("https://hub.example.test/stale-image-url".into()),
        ..att.clone()
    };
    let unavail = codex_turn_input_items(
        &codex_turn_text_with_unavailable_images("inspect"),
        Some(&[remote_att]),
        Some(&[]),
    )
    .unwrap();
    let utext = unavail[0]["text"].as_str().unwrap();
    assert!(
        unavail.len() == 1
            && utext.contains("xMatrix retried local retrieval")
            && utext.contains("do not claim to have inspected")
            && !utext.contains("stale-image-url")
    );

    let redacted = codex_turn_input_items(
        "before data:image/png;base64,iVBORw0KGgo= after",
        None,
        None,
    )
    .unwrap();
    let rtext = redacted[0]["text"].as_str().unwrap();
    assert!(
        rtext.contains("before [data URL redacted: ")
            && rtext.contains(" after")
            && !rtext.contains("data:image/png;base64")
    );

    // Local paths for images, files, URL attachments, initial message lines, and deduped local copies.
    let p = PathBuf::from("/tmp/xmatrix-attachment-fake.png");
    let claude_payload = format_incoming_channel_message_with_local_paths(
        "chan-1",
        &sender,
        "看这张图",
        Some(&[att]),
        Some(&[p]),
    );
    assert!(
        claude_payload.contains("- image screen.png at /tmp/xmatrix-attachment-fake.png")
            && claude_payload.contains("read this file to view the image")
            && !claude_payload.contains("data:image/png;base64")
    );

    let pdf_att = ChannelAttachment {
        id: "att-file".into(),
        kind: "file".into(),
        name: "notes.pdf".into(),
        mime_type: "application/pdf".into(),
        size: 12,
        channel_id: Some("ch-1".into()),
        message_id: Some("msg-1".into()),
        data_url: String::new(),
        url: None,
    };
    let pdf_payload = format_incoming_channel_message_with_local_paths(
        "chan-1",
        &sender,
        "see pdf",
        Some(&[pdf_att]),
        Some(&[PathBuf::from("/tmp/xmatrix-attachment-notes.pdf")]),
    );
    assert!(
        pdf_payload.contains("- file notes.pdf at /tmp/xmatrix-attachment-notes.pdf")
            && pdf_payload.contains("read this file")
    );

    let url_payload = format_incoming_channel_message_with_local_paths(
        "chan-1",
        &sender,
        "",
        Some(&[attachment_fixture::stored_url_attachment()]),
        Some(&[PathBuf::from("/tmp/xmatrix-attachment-url.png")]),
    );
    assert!(
        url_payload.contains("- image stored.png at /tmp/xmatrix-attachment-url.png")
            && !url_payload.contains("https://xmatrix.sh/api/xmatrix/channels/")
    );

    // Materialize + drop cleanup + data URL decoding + mime mismatch rejection.
    let raw_png: Vec<u8> = vec![137, 80, 78, 71, 13, 10, 26, 10];
    let enc = base64::engine::general_purpose::STANDARD.encode(&raw_png);
    let mat_att = ChannelAttachment {
        size: raw_png.len() as u64,
        data_url: format!("DATA:IMAGE/PNG;charset=utf-8;BASE64,{enc}"),
        ..test_attachment("att-1", "shot.png")
    };
    assert_eq!(
        decode_channel_image_attachment_data_url(&mat_att).unwrap(),
        raw_png
    );
    let mat_files = write_local_image_files(Some(&[mat_att])).unwrap();
    let mat_path = mat_files.paths()[0].clone();
    assert_eq!(fs::read(&mat_path).unwrap(), raw_png);
    assert_eq!(mat_path.extension().and_then(|s| s.to_str()), Some("png"));
    assert!(
        mat_path
            .file_name()
            .unwrap()
            .to_string_lossy()
            .starts_with("xmatrix-attachment-")
    );
    drop(mat_files);
    assert!(!mat_path.exists());

    let mismatch = ChannelAttachment {
        data_url: "data:image/jpeg;base64,AQID".into(),
        ..attachment_fixture::image_attachment("att-1", "shot.png", "image/png", 3)
    };
    assert!(
        decode_channel_image_attachment_data_url(&mismatch)
            .unwrap_err()
            .to_string()
            .contains("Invalid channel image attachment data URL")
    );

    let init_att = ChannelAttachment {
        data_url: "data:image/png;base64,AAAA".into(),
        ..attachment_fixture::image_attachment("att-1", "task.png", "image/png", 12)
    };
    let mut init_files = LocalImageFiles::empty();
    init_files.remember_path("att-1", PathBuf::from("/tmp/xmatrix-attachment-init.png"));
    let init_lines = render_initial_message_attachment_lines(Some(&[init_att]), &init_files);
    assert!(
        init_lines.contains("Attachments from xMatrix chat:")
            && init_lines.contains("- image task.png at /tmp/xmatrix-attachment-init.png")
    );

    let shot_att = ChannelAttachment {
        data_url: String::new(),
        ..attachment_fixture::image_attachment("att-1", "shot.jpg", "image/jpeg", 219_233)
    };
    let mut shot_files = LocalImageFiles::empty();
    shot_files.push(&shot_att, PathBuf::from("/tmp/xmatrix-attachment-shot.jpg"));
    let hub_p = "xMatrix channel ch-1 blockId=m-1 from Daniel [user]:look\n\nAttachments:\n- image shot.jpg (219233 bytes, image/jpeg)";
    let rendered = append_local_attachment_prompt_lines(
        hub_p,
        Some(std::slice::from_ref(&shot_att)),
        &shot_files,
    );
    assert!(
        rendered.contains("Local copies:\n- image shot.jpg at /tmp/xmatrix-attachment-shot.jpg")
    );
    assert_eq!(
        append_local_attachment_prompt_lines(&rendered, Some(&[shot_att]), &shot_files),
        rendered
    );

    // Shared bootstrap, Windows UTF-8 env, CWD preflight, resume session roundtrip, agent naming.
    let mut bp = Some("shared bootstrap".to_string());
    assert_eq!(
        codex_turn_with_bootstrap(&mut bp, "current input"),
        "shared bootstrap\n\ncurrent input"
    );
    assert_eq!(
        codex_turn_with_bootstrap(&mut bp, "next input"),
        "next input"
    );
    assert_eq!(
        codex_turn_with_bootstrap(&mut Some("  \n".into()), "first input"),
        "first input"
    );

    let mut env = vec![
        ("PythonUtf8".into(), "0".into()),
        ("LC_ALL".into(), "C".into()),
        ("OTHER".into(), "keep".into()),
    ];
    append_windows_utf8_env(&mut env).unwrap();
    if cfg!(windows) {
        for &(k, v) in WINDOWS_UTF8_CHILD_ENV {
            let m: Vec<_> = env
                .iter()
                .filter(|(n, _)| n.eq_ignore_ascii_case(k))
                .collect();
            assert_eq!((m.len(), m[0].1.as_str()), (1, v));
        }
    } else {
        assert_eq!((env[0].1.as_str(), env[1].1.as_str()), ("0", "C"));
    }
    assert!(env.iter().any(|(k, v)| k == "OTHER" && v == "keep"));

    let missing = std::env::temp_dir().join(format!("xmatrix-missing-cwd-{}", std::process::id()));
    assert!(
        validate_codex_app_cwd(Some(&missing.to_string_lossy()))
            .unwrap_err()
            .to_string()
            .contains("cwd preflight hook failed")
    );

    {
        let _guard = test_process_env_lock();
        let key = format!("codex-resume-test-{}", uuid::Uuid::new_v4());
        save_codex_resume_session_id(Some(&key), Some("thread-123")).unwrap();
        assert_eq!(
            load_codex_resume_session_id(Some(&key)).as_deref(),
            Some("thread-123")
        );
        let _ = fs::remove_file(codex_resume_session_path(&key));
        assert_eq!(load_codex_resume_session_id(None), None);
        assert_eq!(load_codex_resume_session_id(Some("   ")), None);
        save_codex_resume_session_id(Some("   "), Some("thread-123")).unwrap();
        save_codex_resume_session_id(Some("codex-blank-thread"), Some("   ")).unwrap();
        let _ = fs::remove_file(codex_resume_session_path("codex-blank-thread"));
    }

    let long = "名".repeat(26);
    for name in [
        "测试助手",
        "测试工程师claude",
        "My Agent",
        "emoji-🎉",
        "claude-Devs-MacBook-Pro.local",
        "codex_worker.02",
        long.as_str(),
    ] {
        assert_eq!(super::build_agent_name_from(Some(name), "codex"), name);
    }
    assert_eq!(
        super::build_agent_name_from(Some(" 测试助手 "), "codex"),
        "测试助手"
    );
    for missing in [None, Some(""), Some("  ")] {
        assert!(super::build_agent_name_from(missing, "codex").starts_with("codex-"));
    }
    assert_eq!(super::sanitize_agent_name("My Agent"), "my-agent");
    assert_eq!(
        super::sanitize_agent_name("claude-Devs-MacBook-Pro.local"),
        "claude-devs-macbook-pro-local"
    );
}

#[test]
fn materialize_reuses_durable_attachment_cache_across_drops() {
    let root = TempDir::new("attachment-cache");
    let _env = EnvGuard::new().set("XMATRIX_CONFIG_DIR", root.path());
    let original_bytes: Vec<u8> = vec![37, 80, 68, 70, 45, 49, 46, 52];
    let encoded = base64::engine::general_purpose::STANDARD.encode(&original_bytes);
    let att = ChannelAttachment {
        id: "att-pdf".into(),
        kind: "file".into(),
        name: "notes.pdf".into(),
        mime_type: "application/pdf".into(),
        size: original_bytes.len() as u64,
        channel_id: Some("ch-1".into()),
        message_id: Some("msg-1".into()),
        data_url: format!("data:application/pdf;base64,{encoded}"),
        url: None,
    };
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(async {
            let first = materialize_local_image_files(Some(std::slice::from_ref(&att)), None)
                .await
                .unwrap();
            let ephemeral = first.paths()[0].clone();
            assert_eq!(fs::read(&ephemeral).unwrap(), original_bytes);
            let cached = attachment_cache::cached_attachment_path(
                &attachment_cache::cache_stem_for_attachment(&att, Some(&original_bytes)),
            );
            assert!(cached.exists());
            drop(first);
            assert!(!ephemeral.exists() && cached.exists());
            let second = materialize_local_image_files(Some(&[att]), None)
                .await
                .unwrap();
            assert_eq!(fs::read(&second.paths()[0]).unwrap(), original_bytes);
        });
}

#[test]
fn codex_errors_transport_recovery_and_trace_normalization() {
    // Error classification & formatting.
    let cancelled = codex_turn_error_message("operation was canceled");
    assert!(cancelled.contains("turn cancelled") && !cancelled.contains("turn failed"));

    for (msg, restart) in [
        ("Invalid channel image attachment data URL", false),
        ("Network failed", false),
        (
            "codex app-server turn/start failed: {\"message\":\"image not found\"}",
            false,
        ),
        ("Codex app-server exited during turn", true),
        ("codex app-server write failed: broken pipe", true),
        (
            "Codex app-server connection lost: no events for 180s after final reconnect attempt (Reconnecting... 5/5)",
            true,
        ),
    ] {
        assert_eq!(codex_turn_error_requires_restart(msg), restart, "{msg}");
    }

    for (msg, exit) in [
        (
            "The token could not be refreshed because you logged out or switched accounts.",
            true,
        ),
        ("Refresh token already used; please sign in again", true),
        ("Authentication required. Run `codex login`", true),
        ("You have 120 weighted tokens left", false),
        ("Codex app-server connection lost", false),
    ] {
        assert_eq!(codex_auth_failure_requires_exit(msg), exit, "{msg}");
    }

    assert_eq!(
        codex_app_error_message(
            &serde_json::json!({"message":"Network failed","code":"network_error","data":{"httpStatusCode":403,"requestId":"req-safe"}})
        ),
        "Network failed | code=network_error | httpStatusCode=403 | requestId=req-safe"
    );
    assert_eq!(
        codex_app_error_message(
            &serde_json::json!({"error":{"message":"Connection reset by peer","type":"api_error"}})
        ),
        "Connection reset by peer | type=api_error"
    );

    // Transport recovery state machine & reconnect attempts.
    assert!(codex_app_error_is_transient_transport(
        "Reconnecting... 2/5 (unexpected status 403 Forbidden)"
    ));
    assert!(codex_app_error_is_transient_transport(
        "Falling back from WebSockets to HTTPS transport. unexpected status 403 Forbidden"
    ));
    assert!(!codex_app_error_is_transient_transport("Network failed"));
    assert!(!codex_app_error_is_transient_transport(
        "codex app-server turn/start failed"
    ));

    let mut st = CodexTransportRecoveryState::Healthy;
    assert!(
        !st.observe_transport_error("Network failed") && st == CodexTransportRecoveryState::Healthy
    );
    assert!(st.observe_transport_error("Reconnecting... 2/5 (unexpected status 403 Forbidden)"));
    assert_eq!(st, CodexTransportRecoveryState::WebsocketReconnecting);
    assert!(st.observe_transport_error("Reconnecting... 5/5 (unexpected status 403 Forbidden)"));
    assert!(
        st.awaiting_https_fallback()
            && codex_reconnect_wait_timeout(true) == Some(Duration::from_secs(180))
    );
    assert!(st.observe_transport_error(
        "Falling back from WebSockets to HTTPS transport. unexpected status 403 Forbidden"
    ));
    assert_eq!(st, CodexTransportRecoveryState::Healthy);
    assert_eq!(
        codex_reconnect_wait_timeout(st.awaiting_https_fallback()),
        None
    );
    st.observe_non_error_event();
    assert_eq!(st, CodexTransportRecoveryState::Healthy);

    let mut st2 = CodexTransportRecoveryState::Healthy;
    assert!(st2.observe_transport_error("Reconnecting... 5/5"));
    assert_eq!(st2.last_exhausted_error(), Some("Reconnecting... 5/5"));

    for (msg, expected) in [
        ("Reconnecting... 2/5", Some((2, 5))),
        (
            "Reconnecting... 5/5 (unexpected status 403 Forbidden)",
            Some((5, 5)),
        ),
        ("Reconnecting...", None),
        ("Falling back from WebSockets to HTTPS transport", None),
        ("Network failed", None),
    ] {
        assert_eq!(codex_reconnect_attempts(msg), expected);
    }
    let timeout_err = codex_reconnect_wait_timeout_error("Reconnecting... 5/5", 180);
    assert!(
        timeout_err.contains("connection lost")
            && timeout_err.contains("no events for 180s")
            && timeout_err.contains("Reconnecting... 5/5")
    );

    // Error trace payloads.
    let retry_p = codex_runtime_trace_payload(
        "error",
        &serde_json::json!({"error":{"message":"Reconnecting... 2/5","additionalDetails":"request timed out"},"threadId":"thread-1","turnId":"turn-1"}),
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(
        (
            retry_p["category"].as_str(),
            retry_p["status"].as_str(),
            retry_p["summary"].as_str()
        ),
        (
            Some("connection"),
            Some("retrying"),
            Some("connection retrying: Reconnecting... 2/5 | request timed out")
        )
    );
    let will_retry_p = codex_runtime_trace_payload(
        "error",
        &serde_json::json!({"willRetry": true, "error":{"message":"503 Server overloaded"},"threadId":"thread-1","turnId":"turn-1"}),
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(
        (
            will_retry_p["category"].as_str(),
            will_retry_p["status"].as_str(),
            will_retry_p["summary"].as_str()
        ),
        (
            Some("connection"),
            Some("retrying"),
            Some("connection retrying: 503 Server overloaded")
        )
    );
    let fatal_p = codex_runtime_trace_payload(
        "error",
        &serde_json::json!({"willRetry": false, "error":{"message":"Model unavailable"}}),
        "thread-1",
        None,
    );
    assert_eq!(
        (
            fatal_p["category"].as_str(),
            fatal_p["status"].as_str(),
            fatal_p["summary"].as_str()
        ),
        (
            Some("error"),
            Some("failed"),
            Some("error failed: Model unavailable")
        )
    );

    // Raw response output & deltas.
    let item = serde_json::json!({"type":"message","role":"assistant","phase":codex_primary_output_phase(),"content":[{"type":"output_text","text":"hello "},{"type":"output_text","text":"world"}]});
    assert_eq!(
        codex_raw_response_message_text(&item),
        Some(("hello world".into(), Some(codex_primary_output_phase())))
    );
    for (field, val) in [
        ("type", "reasoning"),
        ("type", "function_call_output"),
        ("role", "tool"),
        ("channel", "analysis"),
        ("phase", "reasoning"),
    ] {
        let mut hidden = item.clone();
        hidden[field] = serde_json::json!(val);
        assert!(codex_raw_response_message_text(&hidden).is_none());
    }
    assert!(
        codex_raw_response_message_text(&serde_json::json!({"delta":"unclassified"})).is_none()
    );

    let direct = serde_json::json!({"itemId":"raw-1","delta":"hello "});
    let nested = serde_json::json!({"item":{"id":"raw-2","type":"message","role":"assistant","content":[{"type":"output_text","text":"world"}]}});
    assert_eq!(
        (
            codex_response_item_id(&direct).as_deref(),
            codex_raw_response_delta_text(&direct).as_deref()
        ),
        (Some("raw-1"), Some("hello "))
    );
    assert_eq!(
        (
            codex_response_item_id(&nested).as_deref(),
            codex_raw_response_delta_text(&nested).as_deref()
        ),
        (Some("raw-2"), Some("world"))
    );

    // Tool item normalization across function_call, local_shell_call, function_call_output, and historical types.
    let fc = codex_runtime_trace_payload(
        "rawResponseItem/completed",
        &serde_json::json!({"item":{"id":"call-1","type":"function_call","name":"exec_command","status":"completed","arguments":{"cmd":"rg trace apps/web"}}}),
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(
        (
            fc["category"].as_str(),
            fc["itemId"].as_str(),
            fc["toolName"].as_str()
        ),
        (Some("tool"), Some("call-1"), Some("exec_command"))
    );
    let shell_ev = serde_json::json!({"item":{"id":"call-2","type":"local_shell_call","status":"completed","call_id":"call_abc","action":{"type":"shell_command","command":"git status --short"},"output":" M a.rs"}});
    let shell = codex_runtime_trace_payload(
        "responseItem/completed",
        &shell_ev,
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(
        (shell["category"].as_str(), shell["toolName"].as_str()),
        (Some("tool"), Some("shell_command"))
    );
    assert!(should_publish_codex_runtime_trace(
        "responseItem/completed",
        &shell_ev
    ));
    let fco_ev = serde_json::json!({"item":{"type":"function_call_output","call_id":"call_abc","output":"Exit code: 0"}});
    let fco = codex_runtime_trace_payload(
        "rawResponseItem/completed",
        &fco_ev,
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(
        (fco["category"].as_str(), fco["itemType"].as_str()),
        (Some("tool"), Some("function_call_output"))
    );
    assert!(should_publish_codex_runtime_trace(
        "rawResponseItem/completed",
        &fco_ev
    ));

    for (item_type, item) in [
        (
            "custom_tool_call",
            serde_json::json!({"type":"custom_tool_call","name":"apply_patch","status":"completed","call_id":"c","input":"patch"}),
        ),
        (
            "custom_tool_call_output",
            serde_json::json!({"type":"custom_tool_call_output","call_id":"c","output":"Success"}),
        ),
        (
            "patch_apply_end",
            serde_json::json!({"type":"patch_apply_end","status":"completed","call_id":"c","success":true,"changes":["a.rs"]}),
        ),
        (
            "exec_command_end",
            serde_json::json!({"type":"exec_command_end","status":"completed","call_id":"c","command":"cargo test","exit_code":0}),
        ),
        (
            "mcp_tool_call_end",
            serde_json::json!({"type":"mcp_tool_call_end","call_id":"c","duration":42,"invocation":{"tool":"browser.open"}}),
        ),
        (
            "web_search_call",
            serde_json::json!({"type":"web_search_call","status":"completed","action":{"query":"xmatrix"}}),
        ),
        (
            "web_search_end",
            serde_json::json!({"type":"web_search_end","call_id":"w","query":"xmatrix"}),
        ),
        (
            "image_generation_call",
            serde_json::json!({"type":"image_generation_call","id":"i","status":"generating"}),
        ),
        (
            "image_generation_end",
            serde_json::json!({"type":"image_generation_end","call_id":"i","status":"completed","saved_path":"a.png"}),
        ),
        (
            "tool_search_call",
            serde_json::json!({"type":"tool_search_call","status":"completed","call_id":"s","arguments":{"query":"browser"}}),
        ),
        (
            "tool_search_output",
            serde_json::json!({"type":"tool_search_output","status":"completed","call_id":"s","tools":[{"name":"browser.open"}]}),
        ),
    ] {
        let ev = serde_json::json!({ "item": item });
        assert_codex_tool_trace("responseItem/completed", &ev, item_type);
    }
}

fn assert_codex_tool_trace(method: &str, ev: &Value, item_type: &str) {
    let p = codex_runtime_trace_payload(method, ev, "thread-1", Some("turn-1"));
    assert_eq!(
        (p["category"].as_str(), p["itemType"].as_str()),
        (Some("tool"), Some(item_type))
    );
    assert!(should_publish_codex_runtime_trace(method, ev) && p.get("details").is_some());
}

#[tokio::test]
async fn agent_disconnect_fallback_and_catchup_task_context() {
    let hard = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let hard_cb = hard.clone();
    assert!(
        finish_agent_disconnect(
            async { Err(CliError::Relay("unregister unavailable".into())) },
            move || hard_cb.store(true, std::sync::atomic::Ordering::SeqCst),
        )
        .await
        .is_ok()
    );
    assert!(hard.load(std::sync::atomic::Ordering::SeqCst));

    // Catch-up task keeps a newer contextual edit in prompt.
    use futures_util::SinkExt as _;
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let agent = test_serialized_agent("edit-catchup");
    let mut updated = test_channel_message("m1", "ch-catchup-review", "Latest contextual edit");
    updated.entity_version = Some(3);
    updated.edited_at = Some("2026-12-14T15:00:37.000Z".into());
    let mut task = updated.clone();
    task.entity_version = Some(2);
    task.edited_at = Some("2026-12-14T15:00:36.000Z".into());
    task.body = "Please review the database change".into();
    let frames = vec![
        serde_json::json!({"type":"channel_message_updated","channelId":updated.channel_id,"message":updated}),
        serde_json::json!({"type":"channel_message_received","message":task,"prompt":task.body,"ackRequired":true,"interruptRequested":true,"wakeEntityVersion":2}),
    ];
    let (done, finished) = tokio::sync::oneshot::channel();
    let server = tokio::spawn(async move {
        let mut socket = trace_fixture_socket::registered_agent_socket(
            &listener,
            AgentInstanceServerMessage::AgentInstanceConnected {
                agent,
                peers: Vec::new(),
                hub_version: None,
                hub_release_channel: None,
                hub_capabilities: None,
            },
        )
        .await;
        for f in frames {
            socket
                .send(tokio_tungstenite::tungstenite::Message::Text(
                    f.to_string().into(),
                ))
                .await
                .unwrap();
        }
        let _ = finished.await;
    });
    let mut relay = test_relay_client(format!("ws://{addr}/ws/agent-instances"), "codex", "codex");
    let mut events = relay.event_rx.take().unwrap();
    relay.register().await.unwrap();
    let work = tokio::time::timeout(Duration::from_secs(3), async {
        while let Some(ev) = events.recv().await {
            if let Ok(msg) = inbound_channel_message_from_event(ev) {
                return msg;
            }
        }
        panic!("missing work");
    })
    .await
    .unwrap();
    let prompt = inbound_channel_batch_prompt(&[work], &test_agent_record());
    let _ = done.send(());
    relay.disconnect();
    server.await.unwrap();
    assert!(
        prompt.contains("Please review the database change")
            && prompt.contains("Latest contextual edit"),
        "{prompt}"
    );
}

#[tokio::test]
async fn pending_turn_failure_resends_while_idle_but_clears_on_turn_running() {
    crate::clear_pending_turn_failure();
    let agent = test_serialized_agent("pending-failure-reconnect");
    let (url, frames, _, _) = trace_fixture_hub(agent.clone()).await;
    let relay = Arc::new(test_relay_client(url, "pending-failure-reconnect", "codex"));
    relay.register().await.expect("register relay");

    // 1. Previous turn fails and goes idle -> idle reconnect still resends the unresolved failure.
    send_presence(relay.as_ref(), Some("busy"), PresencePatch::default());
    crate::report_turn_failure(relay.as_ref(), Some("ch-1"), &agent, "previous boom", false);
    send_presence(relay.as_ref(), Some("idle"), PresencePatch::default());
    let before_idle_reconnect = frames.lock().unwrap().len();
    crate::emit_agent_connection_reconnected_lifecycle(relay.as_ref(), Some("ch-1"), &agent);
    tokio::time::timeout(Duration::from_secs(3), async {
        loop {
            let replayed = frames
                .lock()
                .unwrap()
                .iter()
                .skip(before_idle_reconnect)
                .any(|f| f["type"] == "agent_lifecycle" && f["reason"] == "turn_failed");
            if replayed {
                break;
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    })
    .await
    .expect("idle reconnect must resend unresolved pending turn failure");

    // 2. New turn starts (`turn_running`) -> mid-turn WS reconnect must NOT replay stale turn_failed
    // or mark the healthy running turn's runtimeState.issue as failed.
    send_presence(relay.as_ref(), Some("busy"), PresencePatch::default());
    write_current_run_status("turn_running", false, None);
    let before_running_reconnect = frames.lock().unwrap().len();
    crate::emit_agent_connection_reconnected_lifecycle(relay.as_ref(), Some("ch-1"), &agent);
    tokio::time::timeout(Duration::from_secs(3), async {
        loop {
            let reconnected = frames
                .lock()
                .unwrap()
                .iter()
                .skip(before_running_reconnect)
                .any(|f| {
                    f["type"] == "agent_lifecycle"
                        && f["layer"] == "transport"
                        && f["status"] == "reconnected"
                });
            if reconnected {
                break;
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    })
    .await
    .expect("mid-turn reconnect should publish transport reconnected");
    tokio::time::sleep(Duration::from_millis(80)).await;

    let after_running: Vec<Value> = frames
        .lock()
        .unwrap()
        .iter()
        .skip(before_running_reconnect)
        .cloned()
        .collect();
    assert!(
        !after_running
            .iter()
            .any(|f| f["type"] == "agent_lifecycle" && f["reason"] == "turn_failed"),
        "turn_running must clear PENDING_TURN_FAILURE before mid-turn reconnect: {after_running:#?}"
    );
    assert!(
        !after_running
            .iter()
            .any(|f| f["runtimeState"]["issue"]["kind"] == "failed"),
        "mid-turn reconnect must not mark running turn Failed: {after_running:#?}"
    );

    crate::clear_pending_turn_failure();
    relay.disconnect();
}
