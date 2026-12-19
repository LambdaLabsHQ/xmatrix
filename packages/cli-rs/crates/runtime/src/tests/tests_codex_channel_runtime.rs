mod attachment_fixture {
    include!(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../core/tests/support/attachment_fixture.rs"
    ));
}

#[test]
fn combined_inbound_prompt_preserves_each_message_once() {
    let prompt = combined_inbound_channel_prompt(vec![
        "xMatrix channel chan-a messageId=m1 from Yiming Hu [user]: first".to_string(),
        "xMatrix channel chan-a messageId=m2 from Yiming Hu [user]: second".to_string(),
    ]);

    assert!(prompt.starts_with("Multiple xMatrix messages delivered together:"));
    assert_eq!(prompt.matches("messageId=m1").count(), 1);
    assert_eq!(prompt.matches("messageId=m2").count(), 1);
    assert_eq!(prompt.matches("\n---\n").count(), 1);
}

#[test]
fn combined_inbound_prompt_preserves_reply_and_attachment_context() {
    let sender = test_sender("Yiming Hu");
    let reply_sender = MessageSender {
        kind: "agent".to_string(),
        label: "codex".to_string(),
        identity_id: Some("agent:codex".to_string()),
        instance_id: Some("inst-1".to_string()),
        ..test_sender("codex")
    };
    let reply = ChannelReplyContext {
        message_id: "reply-1".to_string(),
        from: reply_sender,
        body_preview: "previous answer".to_string(),
        sent_at: "2026-01-01T00:00:00.000Z".to_string(),
        recalled_at: None,
    };
    let mut first_files = LocalImageFiles::empty();
    first_files.remember_path("att-1", PathBuf::from("/tmp/one.png"));
    let mut second_files = LocalImageFiles::empty();
    second_files.remember_path("att-2", PathBuf::from("/tmp/two.png"));
    let parts = vec![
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
            Some(&first_files),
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
            Some(&second_files),
        ),
    ];

    let prompt = combined_inbound_channel_prompt(parts);

    assert!(prompt.contains("messageId=m1 replyToMessageId=reply-1"));
    assert!(!prompt.contains("Reply context:"));
    assert!(prompt.contains("- image one.png at /tmp/one.png"));
    assert!(prompt.contains("messageId=m2"));
    assert!(prompt.contains("- image two.png at /tmp/two.png"));
}

#[test]
fn the_hubs_rendering_is_the_turn_and_this_machine_adds_where_its_files_are() {
    let message = |hub_prompt: Option<&str>| InboundChannelMessage {
        hub_prompt: hub_prompt.map(str::to_string),
        entity_version: None,
        body_hash: None,
        message_id: "m-hub".to_string(),
        channel_id: "chan-hub-prompt".to_string(),
        sequence: Some(1),
        from: test_sender("Yiming Hu"),
        body: "look".to_string(),
        previous_body: None,
        reply_to_message_id: None,
        after_message_id: None,
        parent_message_id: None,
        reply_to: None,
        attachments: Some(vec![test_attachment("att-1", "one.png")]),
        metadata: None,
    };
    let agent = test_agent_record();
    let hub = "xMatrix channel chan-hub-prompt messageId=m-hub from Yiming Hu [user]:look";
    assert_eq!(message(Some(hub)).prompt_text(&agent, None), hub);
    let mut revised = message(Some(hub));
    revised.entity_version = Some(2);
    assert_eq!(revised.prompt_text(&agent, None), hub);
    let mut files = LocalImageFiles::empty();
    files.remember_path("att-1", PathBuf::from("/tmp/one.png"));
    let with_files = message(Some(hub)).prompt_text(&agent, Some(&files));
    assert!(with_files.starts_with(hub), "{with_files}");
    assert!(
        with_files.ends_with("\n\nLocal copies:\n- image one.png at /tmp/one.png (68 bytes, image/png) — read this file to view the image"),
        "{with_files}"
    );
    // From an older Hub the runtime still writes the message itself.
    assert!(
        message(None)
            .prompt_text(&agent, None)
            .starts_with("xMatrix channel chan-hub-prompt messageId=m-hub deliveredAt=")
    );
}

#[test]
fn replying_to_an_edited_child_uses_its_position_in_the_document() {
    let mut edited = test_channel_message("m2", "chan-anchored-reply", "What does this mean?");
    edited.entity_version = Some(2);
    edited.parent_message_id = Some("m1".into());
    let message =
        inbound_channel_message_from_event(channel_live_event(edited, None, None)).unwrap();
    let prompt = inbound_channel_batch_prompt(&[message], &test_agent_record());

    assert!(prompt.contains("⟦doc after:m2⟧"), "{prompt}");
    assert!(!prompt.contains("⟦doc under:m2⟧"), "{prompt}");
}

#[test]
fn inline_comment_turns_keep_default_reply_anchor_inside_comment_thread() {
    let mut comment_root = test_channel_message(
        "c11",
        "chan-comment",
        "```comment\ntarget: b10\nquote: 金标 + 矩阵号\n```\n给我找几个例子？",
    );
    comment_root.parent_message_id = Some("b10".into());
    let root_msg =
        inbound_channel_message_from_event(channel_live_event(comment_root, None, None)).unwrap();
    assert_eq!(
        root_msg.reply_anchor(),
        Some(crate::runtime_live_output::ReplyAnchor::After("c11"))
    );
    let fallback_prompt = inbound_channel_batch_prompt(&[root_msg], &test_agent_record());
    assert!(
        fallback_prompt.contains("ALWAYS reply inside the original comment thread"),
        "{fallback_prompt}"
    );
    assert!(
        fallback_prompt.contains("⟦doc comment reply:c11⟧"),
        "{fallback_prompt}"
    );
    assert!(
        fallback_prompt.contains("[label](#doc:b10)"),
        "{fallback_prompt}"
    );
    assert!(fallback_prompt.contains("⟦doc patch:b10⟧"), "{fallback_prompt}");
    assert!(
        fallback_prompt.contains("⟦doc comment resolve:c11⟧"),
        "{fallback_prompt}"
    );
    assert!(
        fallback_prompt.contains("decide for yourself whether to mark"),
        "{fallback_prompt}"
    );
    assert!(
        fallback_prompt.contains("resolved comments and replies disappear from the document flow"),
        "{fallback_prompt}"
    );
    assert!(
        !fallback_prompt.contains("Do NOT blindly reply"),
        "{fallback_prompt}"
    );

    let mut hub_comment_reply = test_channel_message("r13", "chan-comment", "给我找几个例子？");
    hub_comment_reply.parent_message_id = Some("b10".into());
    hub_comment_reply.after_message_id = Some("c11".into());
    let mut reply_msg =
        inbound_channel_message_from_event(channel_live_event(hub_comment_reply, None, None))
            .unwrap();
    reply_msg.hub_prompt = Some(
        "xMatrix channel chan-comment #13 messageId=r13 from Daniel [user]:给我找几个例子？\n\n[xMatrix document placement] This message is a reply in inline comment #11 (c11) on block #10 (b10)."
            .into(),
    );
    assert_eq!(
        reply_msg.reply_anchor(),
        Some(crate::runtime_live_output::ReplyAnchor::After("r13"))
    );
}

#[test]
fn combined_inbound_attachments_collects_all_messages() {
    let messages = vec![
        InboundChannelMessage {
            hub_prompt: None,
            entity_version: None,
            body_hash: None,
            message_id: "m1".to_string(),
            channel_id: "chan-a".to_string(),
            sequence: Some(1),
            from: test_sender("Yiming Hu"),
            body: "first".to_string(),
            previous_body: None,
            reply_to_message_id: None,
            after_message_id: None,
            parent_message_id: None,
            reply_to: None,
            attachments: Some(vec![test_attachment("att-1", "one.png")]),
            metadata: None,
        },
        InboundChannelMessage {
            hub_prompt: None,
            entity_version: None,
            body_hash: None,
            message_id: "m2".to_string(),
            channel_id: "chan-a".to_string(),
            sequence: Some(2),
            from: test_sender("Yiming Hu"),
            body: "second".to_string(),
            previous_body: None,
            reply_to_message_id: None,
            after_message_id: None,
            parent_message_id: None,
            reply_to: None,
            attachments: Some(vec![test_attachment("att-2", "two.png")]),
            metadata: None,
        },
    ];

    let attachments = combined_inbound_channel_attachments(&messages).unwrap();

    assert_eq!(attachments.len(), 2);
    assert_eq!(attachments[0].id, "att-1");
    assert_eq!(attachments[1].id, "att-2");
}

#[test]
fn inbound_ready_drain_stops_at_lifecycle_boundary() {
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    tx.send(channel_message_event("m1", "chan-a", "first"))
        .unwrap();
    tx.send(channel_message_event("m2", "chan-a", "second"))
        .unwrap();
    tx.send(AgentInstanceConnectionEvent::Disconnected {
        reason: "offline".to_string(),
    })
    .unwrap();
    tx.send(channel_message_event("m3", "chan-a", "after disconnect"))
        .unwrap();

    let mut pending = VecDeque::new();
    let mut messages = Vec::new();

    drain_ready_inbound_channel_messages(&mut rx, &mut pending, "chan-a", &mut messages, None);

    assert_channel_message_ids(&messages, &["m1", "m2"]);
    assert_eq!(pending.len(), 1);
    assert!(matches!(
        pending.pop_front(),
        Some(AgentInstanceConnectionEvent::Disconnected { .. })
    ));
    assert!(matches!(
        rx.try_recv().unwrap(),
        AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::ChannelMessageReceived { message, .. })
            if message.message_id == "m3"
    ));
}

#[test]
fn inbound_drain_combines_tail_revisions_without_splitting_or_replaying_the_original() {
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let mut first = test_channel_message("tail", "chan-revise", "draft");
    first.entity_version = Some(1);
    let mut revised = first.clone();
    revised.entity_version = Some(2);
    revised.body = "updated".into();
    tx.send(channel_live_event(first, None, None)).unwrap();
    tx.send(channel_live_event(revised, None, None)).unwrap();
    tx.send(channel_message_event("different", "chan-revise", "new")).unwrap();
    let mut pending = VecDeque::new();
    let mut batch = Vec::new();
    drain_ready_inbound_channel_messages(&mut rx, &mut pending, "chan-revise", &mut batch, None);
    assert_channel_message_ids(&batch, &["tail"]);
    assert_eq!(batch[0].previous_body.as_deref(), Some("draft"));
    assert_eq!(batch[0].body, "updated");
    assert_eq!(pending.len(), 1);
}

#[test]
fn inbound_drain_keeps_an_edited_passage_separate_from_a_new_topic() {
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
}

#[test]
fn inbound_ready_drain_stops_in_front_of_slash_passthrough_message() {
    let agent = test_serialized_agent("codex");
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

    let mut pending = VecDeque::new();
    let mut messages = Vec::new();

    drain_ready_inbound_channel_messages(
        &mut rx,
        &mut pending,
        "chan-a",
        &mut messages,
        Some(&agent),
    );

    // The slash command must not join the batch; it parks in pending so
    // it seeds the next delivery, and nothing newer jumps ahead of it.
    assert_eq!(messages.len(), 1);
    assert_eq!(messages[0].message_id, "m1");
    assert_eq!(pending.len(), 1);
    assert!(matches!(
        rx.try_recv().unwrap(),
        AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::ChannelMessageReceived { message, .. })
            if message.message_id == "m3"
    ));

    // The parked slash command seeds its own single-message batch.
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
    assert_eq!(slash_batch.len(), 1);
    assert_eq!(
        single_message_slash_passthrough(&slash_batch, &agent).as_deref(),
        Some("/goal ship it")
    );
}

#[test]
fn inbound_pending_drain_parks_slash_passthrough_for_next_delivery() {
    let agent = test_serialized_agent("codex");
    let (_tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let mut pending = VecDeque::from([
        channel_message_event("m2", "chan-a", "@codex:1 /goal clear"),
        channel_message_event("m3", "chan-a", "queued after slash"),
    ]);
    let mut messages = seeded_inbound_messages();

    drain_ready_inbound_channel_messages(
        &mut rx,
        &mut pending,
        "chan-a",
        &mut messages,
        Some(&agent),
    );

    assert_eq!(messages.len(), 1);
    assert_eq!(messages[0].message_id, "m1");
    // Both the slash command and everything behind it stay pending, in order.
    assert_eq!(pending.len(), 2);
    assert!(matches!(
        pending.front(),
        Some(AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::ChannelMessageReceived { message, .. }))
            if message.message_id == "m2"
    ));
}

#[test]
fn inbound_drain_without_agent_keeps_slash_messages_batched() {
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    tx.send(channel_message_event(
        "m2",
        "chan-a",
        "@codex:1 /goal ship it",
    ))
    .unwrap();

    let mut pending = VecDeque::new();
    let mut messages = seeded_inbound_messages();

    drain_ready_inbound_channel_messages(&mut rx, &mut pending, "chan-a", &mut messages, None);

    assert_eq!(messages.len(), 2);
    assert!(pending.is_empty());
}

#[test]
fn inbound_drain_ignores_attachment_bearing_slash_messages() {
    let agent = test_serialized_agent("codex");
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::ChannelMessageReceived {
        mut message,
        ack_required,
        interrupt_requested,
        ..
    }) = channel_message_event("m2", "chan-a", "@codex:1 /goal ship it")
    else {
        unreachable!("channel_message_event returns a channel message");
    };
    message.attachments = Some(vec![test_attachment("att-1", "one.png")]);
    tx.send(AgentInstanceConnectionEvent::Server(
        AgentInstanceServerMessage::ChannelMessageReceived {
            prompt: None,
            message,
            client_message_id: None,
            ack_required,
            interrupt_requested,
            steer_allowed: None,
            delivery_intent: None,
            wake_entity_version: None,
        },
    ))
    .unwrap();

    let mut pending = VecDeque::new();
    let mut messages = seeded_inbound_messages();

    drain_ready_inbound_channel_messages(
        &mut rx,
        &mut pending,
        "chan-a",
        &mut messages,
        Some(&agent),
    );

    // Attachment-bearing bodies are not passthrough-eligible, so they
    // keep normal batching.
    assert_eq!(messages.len(), 2);
    assert!(pending.is_empty());
}

#[test]
fn codex_app_turn_input_preserves_channel_image_attachment() {
    let attachment = test_attachment("att-1", "screen.png");
    let sender = test_sender("Yiming Hu");

    let prompt = format_incoming_channel_message(
        "chan-1",
        &sender,
        "我发了个图片，你能看到吗",
        Some(std::slice::from_ref(&attachment)),
    );
    let image_files = write_local_image_files(Some(std::slice::from_ref(&attachment)))
        .expect("image attachment should materialize");
    let input = codex_turn_input_items(&prompt, Some(&[attachment]), Some(image_files.paths()))
        .expect("local image input should encode");

    assert_eq!(input.len(), 2);
    assert_eq!(input[0]["type"], "text");
    let prompt_text = input[0]["text"].as_str().unwrap();
    assert!(prompt_text.contains("xMatrix channel chan-1 from Yiming Hu [user]"));
    assert!(!prompt_text.contains("xMatrix channel contract:"));
    assert!(prompt_text.contains("Attachments:"));
    assert!(prompt_text.contains("- image screen.png (68 bytes, image/png)"));
    assert!(!prompt_text.contains("data:image/png;base64"));
    assert_eq!(input[1]["type"], "image");
    assert_eq!(input[1]["url"], "data:image/png;base64,iVBORw0KGgo=");
}

#[test]
fn codex_app_turn_does_not_forward_remote_image_after_local_download_failure() {
    let attachment = ChannelAttachment {
        id: "att-1".to_string(),
        kind: "image".to_string(),
        name: "screen.png".to_string(),
        mime_type: "image/png".to_string(),
        size: 68,
        channel_id: Some("chan-1".to_string()),
        message_id: Some("message-1".to_string()),
        data_url: String::new(),
        url: Some("https://hub.example.test/stale-image-url".to_string()),
    };
    let prompt = codex_turn_text_with_unavailable_images("please inspect this image");

    let input = codex_turn_input_items(&prompt, Some(&[attachment]), Some(&[]))
        .expect("failed local materialization should still produce text input");

    assert_eq!(input.len(), 1);
    assert_eq!(input[0]["type"], "text");
    let text = input[0]["text"].as_str().unwrap();
    assert!(text.contains("xMatrix retried local retrieval"));
    assert!(text.contains("do not claim to have inspected"));
    assert!(!text.contains("stale-image-url"));
}

#[test]
fn claude_inbound_message_embeds_local_image_paths() {
    let attachment = test_attachment("att-1", "screen.png");
    let sender = test_sender("Yiming Hu");

    let local_path = PathBuf::from("/tmp/xmatrix-attachment-fake.png");
    let payload = format_incoming_channel_message_with_local_paths(
        "chan-1",
        &sender,
        "看这张图",
        Some(&[attachment]),
        Some(std::slice::from_ref(&local_path)),
    );

    assert!(payload.contains("xMatrix channel chan-1 from Yiming Hu [user]"));
    assert!(payload.contains("Attachments:"));
    assert!(payload.contains("- image screen.png at /tmp/xmatrix-attachment-fake.png"));
    assert!(payload.contains("read this file to view the image"));
    assert!(!payload.contains("xMatrix channel contract:"));
    assert!(!payload.contains("data:image/png;base64"));
}

#[test]
fn write_local_image_files_materializes_image_bytes_on_disk() {
    let original_bytes: Vec<u8> = vec![137, 80, 78, 71, 13, 10, 26, 10];
    let encoded = base64::engine::general_purpose::STANDARD.encode(&original_bytes);
    let attachment = ChannelAttachment {
        size: original_bytes.len() as u64,
        data_url: format!("data:image/png;base64,{encoded}"),
        ..test_attachment("att-1", "shot.png")
    };

    let files = write_local_image_files(Some(&[attachment])).unwrap();
    assert_eq!(files.paths().len(), 1);
    let path = files.paths()[0].clone();
    let on_disk = std::fs::read(&path).unwrap();
    assert_eq!(on_disk, original_bytes);
    assert_eq!(path.extension().and_then(|s| s.to_str()), Some("png"));
    assert!(
        path.file_name()
            .and_then(|s| s.to_str())
            .map(|s| s.starts_with("xmatrix-attachment-"))
            .unwrap_or(false)
    );

    drop(files);
    assert!(!path.exists());
}

#[test]
fn incoming_file_attachment_uses_local_path_when_materialized() {
    let attachment = ChannelAttachment {
        id: "att-file".to_string(),
        kind: "file".to_string(),
        name: "notes.pdf".to_string(),
        mime_type: "application/pdf".to_string(),
        size: 12,
        channel_id: Some("ch-1".to_string()),
        message_id: Some("msg-1".to_string()),
        data_url: String::new(),
        url: None,
    };
    let sender = test_sender("Yiming Hu");
    let payload = format_incoming_channel_message_with_local_paths(
        "chan-1",
        &sender,
        "see this pdf",
        Some(&[attachment]),
        Some(&[PathBuf::from("/tmp/xmatrix-attachment-notes.pdf")]),
    );
    assert!(payload.contains("- file notes.pdf at /tmp/xmatrix-attachment-notes.pdf"));
    assert!(payload.contains("read this file"));
}

#[tokio::test]
async fn materialize_reuses_durable_attachment_cache_across_drops() {
    let _guard = test_process_env_lock();
    let root = std::env::temp_dir().join(format!(
        "xmatrix-attachment-cache-test-{}",
        uuid::Uuid::new_v4()
    ));
    std::fs::create_dir_all(&root).unwrap();
    let previous = xmatrix_cli_core::run_env::var("XMATRIX_CONFIG_DIR").ok();
    unsafe { std::env::set_var("XMATRIX_CONFIG_DIR", &root) };

    let original_bytes: Vec<u8> = vec![37, 80, 68, 70, 45, 49, 46, 52];
    let encoded = base64::engine::general_purpose::STANDARD.encode(&original_bytes);
    let attachment = ChannelAttachment {
        id: "att-pdf".to_string(),
        kind: "file".to_string(),
        name: "notes.pdf".to_string(),
        mime_type: "application/pdf".to_string(),
        size: original_bytes.len() as u64,
        channel_id: Some("ch-1".to_string()),
        message_id: Some("msg-1".to_string()),
        data_url: format!("data:application/pdf;base64,{encoded}"),
        url: None,
    };

    let first = materialize_local_image_files(Some(std::slice::from_ref(&attachment)), None)
        .await
        .unwrap();
    assert_eq!(first.paths().len(), 1);
    let ephemeral = first.paths()[0].clone();
    assert_eq!(std::fs::read(&ephemeral).unwrap(), original_bytes);
    let stem = attachment_cache::cache_stem_for_attachment(&attachment, Some(&original_bytes));
    let cached = attachment_cache::cached_attachment_path(&stem);
    assert!(cached.exists());
    drop(first);
    assert!(!ephemeral.exists());
    assert!(cached.exists());

    let second = materialize_local_image_files(Some(&[attachment]), None)
        .await
        .unwrap();
    assert_eq!(second.paths().len(), 1);
    assert_eq!(std::fs::read(&second.paths()[0]).unwrap(), original_bytes);
    drop(second);

    match previous {
        Some(value) => unsafe { std::env::set_var("XMATRIX_CONFIG_DIR", value) },
        None => unsafe { std::env::remove_var("XMATRIX_CONFIG_DIR") },
    }
    let _ = std::fs::remove_dir_all(root);
}

#[test]
fn incoming_url_attachment_uses_local_path_when_materialized() {
    let attachment = attachment_fixture::stored_url_attachment();
    let sender = test_sender("Yiming Hu");
    let local_path = PathBuf::from("/tmp/xmatrix-attachment-url.png");

    let payload = format_incoming_channel_message_with_local_paths(
        "chan-1",
        &sender,
        "",
        Some(&[attachment]),
        Some(&[local_path]),
    );

    assert!(payload.contains("- image stored.png at /tmp/xmatrix-attachment-url.png"));
    assert!(payload.contains("read this file to view the image"));
    assert!(!payload.contains("https://xmatrix.sh/api/xmatrix/channels/"));
}

#[test]
fn channel_image_data_url_accepts_parameters_before_base64() {
    let original_bytes: Vec<u8> = vec![1, 2, 3, 4];
    let encoded = base64::engine::general_purpose::STANDARD.encode(&original_bytes);
    let attachment = ChannelAttachment {
        size: original_bytes.len() as u64,
        data_url: format!("DATA:IMAGE/PNG;charset=utf-8;BASE64,{encoded}"),
        ..test_attachment("att-1", "shot.png")
    };

    let bytes = decode_channel_image_attachment_data_url(&attachment).unwrap();

    assert_eq!(bytes, original_bytes);
}

#[test]
fn channel_image_data_url_rejects_mime_mismatch() {
    let attachment = ChannelAttachment {
        data_url: "data:image/jpeg;base64,AQID".to_string(),
        ..attachment_fixture::image_attachment("att-1", "shot.png", "image/png", 3)
    };

    let error = decode_channel_image_attachment_data_url(&attachment).unwrap_err();

    assert!(
        error
            .to_string()
            .contains("Invalid channel image attachment data URL")
    );
}

#[test]
fn render_initial_message_attachment_lines_includes_paths() {
    let attachment = ChannelAttachment {
        data_url: "data:image/png;base64,AAAA".to_string(),
        ..attachment_fixture::image_attachment("att-1", "task.png", "image/png", 12)
    };
    let path = PathBuf::from("/tmp/xmatrix-attachment-init.png");
    let mut files = LocalImageFiles::empty();
    files.remember_path("att-1", path);
    let lines = render_initial_message_attachment_lines(Some(&[attachment]), &files);
    assert!(lines.contains("Attachments from xMatrix chat:"));
    assert!(lines.contains("- image task.png at /tmp/xmatrix-attachment-init.png"));
    assert!(lines.contains("read this file to view the image"));
}

#[test]
fn append_local_attachment_prompt_lines_adds_local_copies_when_hub_already_listed_attachments() {
    let attachment = ChannelAttachment {
        data_url: String::new(),
        ..attachment_fixture::image_attachment("att-1", "shot.jpg", "image/jpeg", 219_233)
    };
    let path = PathBuf::from("/tmp/xmatrix-attachment-shot.jpg");
    let mut files = LocalImageFiles::empty();
    files.push(&attachment, path.clone());

    let hub_prompt =
        "xMatrix channel ch-1 messageId=m-1 from Daniel [user]:look\n\nAttachments:\n- image shot.jpg (219233 bytes, image/jpeg)";
    let rendered =
        append_local_attachment_prompt_lines(hub_prompt, Some(std::slice::from_ref(&attachment)), &files);
    assert!(rendered.contains("Local copies:\n- image shot.jpg at /tmp/xmatrix-attachment-shot.jpg"), "{rendered}");
    // Running again when the path is already present must not duplicate it.
    let deduped = append_local_attachment_prompt_lines(&rendered, Some(&[attachment]), &files);
    assert_eq!(deduped, rendered);
}

#[test]
fn shared_bootstrap_is_folded_once_into_the_first_runtime_input() {
    let mut bootstrap = Some("shared bootstrap".to_string());

    let first = codex_turn_with_bootstrap(&mut bootstrap, "current input");
    assert_eq!(first, "shared bootstrap\n\ncurrent input");
    assert!(bootstrap.is_none());
    assert_eq!(
        codex_turn_with_bootstrap(&mut bootstrap, "next input"),
        "next input"
    );

    let mut blank_bootstrap = Some("  \n".to_string());
    assert_eq!(
        codex_turn_with_bootstrap(&mut blank_bootstrap, "first input"),
        "first input"
    );
}

#[test]
fn child_agent_env_enforces_utf8_instead_of_inheriting_old_encoding() {
    let mut env = vec![
        ("PythonUtf8".to_string(), "0".to_string()),
        ("LC_ALL".to_string(), "C".to_string()),
        ("OTHER".to_string(), "keep".to_string()),
    ];
    append_windows_utf8_env(&mut env).unwrap();
    if cfg!(windows) {
        for &(key, value) in WINDOWS_UTF8_CHILD_ENV {
            let matching = env
                .iter()
                .filter(|(name, _)| name.eq_ignore_ascii_case(key))
                .collect::<Vec<_>>();
            assert_eq!(matching.len(), 1);
            assert_eq!(matching[0].1, value);
        }
    } else {
        assert_eq!(env[0].1, "0");
        assert_eq!(env[1].1, "C");
    }
    assert!(
        env.iter()
            .any(|(key, value)| key == "OTHER" && value == "keep")
    );
}

#[test]
fn codex_app_cwd_preflight_rejects_missing_directory() {
    let missing = std::env::temp_dir().join(format!("xmatrix-missing-cwd-{}", std::process::id()));
    let result = validate_codex_app_cwd(Some(&missing.to_string_lossy()));

    assert!(result.is_err());
    assert!(
        result
            .unwrap_err()
            .to_string()
            .contains("cwd preflight hook failed")
    );
}

#[test]
fn codex_resume_session_round_trips_by_resume_key() {
    let _guard = test_process_env_lock();
    let key = format!("codex-resume-test-{}", uuid::Uuid::new_v4());
    save_codex_resume_session_id(Some(&key), Some("thread-123")).expect("save codex resume");

    assert_eq!(
        load_codex_resume_session_id(Some(&key)).as_deref(),
        Some("thread-123")
    );

    let _ = std::fs::remove_file(codex_resume_session_path(&key));
}

#[test]
fn codex_resume_session_ignores_blank_values() {
    assert_eq!(load_codex_resume_session_id(None), None);
    assert_eq!(load_codex_resume_session_id(Some("   ")), None);
    save_codex_resume_session_id(Some("   "), Some("thread-123")).expect("blank key ignored");
    save_codex_resume_session_id(Some("codex-blank-thread"), Some("   "))
        .expect("blank session ignored");

    let _ = std::fs::remove_file(codex_resume_session_path("codex-blank-thread"));
}

#[test]
fn codex_cancelled_turn_is_not_labeled_failed() {
    let message = codex_turn_error_message("operation was canceled");

    assert!(message.contains("turn cancelled"));
    assert!(!message.contains("turn failed"));
}

#[test]
fn codex_turn_restart_is_limited_to_session_transport_failures() {
    assert!(!codex_turn_error_requires_restart(
        "Invalid channel image attachment data URL"
    ));
    assert!(!codex_turn_error_requires_restart("Network failed"));
    assert!(!codex_turn_error_requires_restart(
        "codex app-server turn/start failed: {\"message\":\"image not found\"}"
    ));
    assert!(codex_turn_error_requires_restart(
        "Codex app-server exited during turn"
    ));
    assert!(codex_turn_error_requires_restart(
        "codex app-server write failed: broken pipe"
    ));
    assert!(codex_turn_error_requires_restart(
        "Codex app-server connection lost: no events for 180s after final reconnect attempt (Reconnecting... 5/5)"
    ));
}

#[test]
fn codex_auth_failure_exits_instead_of_leaving_app_server_idle() {
    assert!(codex_auth_failure_requires_exit(
        "The token could not be refreshed because you logged out or switched accounts."
    ));
    assert!(codex_auth_failure_requires_exit(
        "Refresh token already used; please sign in again"
    ));
    assert!(codex_auth_failure_requires_exit(
        "Authentication required. Run `codex login`"
    ));
    assert!(!codex_auth_failure_requires_exit(
        "You have 120 weighted tokens left"
    ));
    assert!(!codex_auth_failure_requires_exit(
        "Codex app-server connection lost"
    ));
}

#[test]
fn codex_app_error_message_prefers_human_readable_fields() {
    let direct = serde_json::json!({
        "message": "Network failed",
        "code": "network_error",
        "data": {"httpStatusCode": 403, "requestId": "req-safe"},
    });
    let nested = serde_json::json!({
        "error": {
            "message": "Connection reset by peer",
            "type": "api_error"
        }
    });

    assert_eq!(
        codex_app_error_message(&direct),
        "Network failed | code=network_error | httpStatusCode=403 | requestId=req-safe"
    );
    assert_eq!(
        codex_app_error_message(&nested),
        "Connection reset by peer | type=api_error"
    );
}

#[test]
fn codex_app_transport_reconnect_errors_are_transient() {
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
}

#[test]
fn codex_https_fallback_clears_final_reconnect_grace() {
    let mut state = CodexTransportRecoveryState::Healthy;

    assert!(state.observe_transport_error("Reconnecting... 2/5 (unexpected status 403 Forbidden)"));
    assert_eq!(state, CodexTransportRecoveryState::WebsocketReconnecting);
    assert!(state.observe_transport_error("Reconnecting... 5/5 (unexpected status 403 Forbidden)"));
    assert!(state.awaiting_https_fallback());
    assert_eq!(
        codex_reconnect_wait_timeout(state.awaiting_https_fallback()),
        Some(std::time::Duration::from_secs(180)),
    );

    assert!(state.observe_transport_error(
        "Falling back from WebSockets to HTTPS transport. unexpected status 403 Forbidden"
    ));
    assert_eq!(state, CodexTransportRecoveryState::Healthy);
    assert_eq!(
        codex_reconnect_wait_timeout(state.awaiting_https_fallback()),
        None
    );

    state.observe_non_error_event();
    assert_eq!(state, CodexTransportRecoveryState::Healthy);
}

#[test]
fn codex_final_reconnect_without_fallback_keeps_silence_grace() {
    let mut state = CodexTransportRecoveryState::Healthy;
    assert!(state.observe_transport_error("Reconnecting... 5/5"));

    assert_eq!(state.last_exhausted_error(), Some("Reconnecting... 5/5"));
    assert_eq!(
        codex_reconnect_wait_timeout(state.awaiting_https_fallback()),
        Some(std::time::Duration::from_secs(180)),
    );
}

#[test]
fn codex_non_transport_error_does_not_change_recovery_state() {
    let mut state = CodexTransportRecoveryState::Healthy;
    assert!(!state.observe_transport_error("Network failed"));
    assert_eq!(state, CodexTransportRecoveryState::Healthy);
}

#[test]
fn codex_reconnect_attempts_parses_attempt_fraction() {
    assert_eq!(
        codex_reconnect_attempts("Reconnecting... 2/5"),
        Some((2, 5))
    );
    assert_eq!(
        codex_reconnect_attempts("Reconnecting... 5/5 (unexpected status 403 Forbidden)"),
        Some((5, 5))
    );
    assert_eq!(codex_reconnect_attempts("Reconnecting..."), None);
    assert_eq!(
        codex_reconnect_attempts("Falling back from WebSockets to HTTPS transport"),
        None
    );
    assert_eq!(codex_reconnect_attempts("Network failed"), None);
}

#[test]
fn codex_reconnect_wait_timeout_error_reports_connection_loss() {
    let error = codex_reconnect_wait_timeout_error("Reconnecting... 5/5", 180);
    assert!(error.contains("connection lost"));
    assert!(error.contains("no events for 180s"));
    assert!(error.contains("Reconnecting... 5/5"));
}

#[tokio::test]
async fn agent_disconnect_falls_back_locally_without_failing_completed_work() {
    let hard_disconnected = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let hard_disconnected_for_callback = hard_disconnected.clone();
    let result = finish_agent_disconnect(
        async { Err(CliError::Relay("unregister unavailable".to_string())) },
        move || {
            hard_disconnected_for_callback.store(true, std::sync::atomic::Ordering::SeqCst);
        },
    )
    .await;

    assert!(result.is_ok());
    assert!(hard_disconnected.load(std::sync::atomic::Ordering::SeqCst));
}

#[test]
fn codex_runtime_trace_payload_classifies_transient_reconnect_errors() {
    let params = serde_json::json!({
        "error": {
            "message": "Reconnecting... 2/5",
            "additionalDetails": "request timed out",
        },
        "threadId": "thread-1",
        "turnId": "turn-1",
    });

    let payload = codex_runtime_trace_payload("error", &params, "thread-1", Some("turn-1"));

    assert_eq!(payload["category"], "connection");
    assert_eq!(payload["status"], "retrying");
    assert_eq!(
        payload["summary"],
        "connection retrying: Reconnecting... 2/5 | request timed out"
    );
    assert_eq!(
        payload["message"],
        "Reconnecting... 2/5 | request timed out"
    );
}

#[test]
fn codex_runtime_trace_payload_keeps_fatal_errors_with_readable_summary() {
    let params = serde_json::json!({
        "error": { "message": "Model unavailable" },
    });

    let payload = codex_runtime_trace_payload("error", &params, "thread-1", None);

    assert_eq!(payload["category"], "error");
    assert_eq!(payload["status"], "failed");
    assert_eq!(payload["summary"], "error failed: Model unavailable");
    assert_eq!(payload["message"], "Model unavailable");
}

#[test]
fn codex_text_input_redacts_inline_data_urls() {
    let text = "before data:image/png;base64,iVBORw0KGgo= after";
    let input = codex_turn_input_items(text, None, None).unwrap();
    let prompt_text = input[0]["text"].as_str().unwrap();

    assert!(prompt_text.contains("before [data URL redacted: "));
    assert!(prompt_text.contains(" after"));
    assert!(!prompt_text.contains("data:image/png;base64"));
}

#[test]
fn codex_raw_response_message_extracts_output_text() {
    let item = serde_json::json!({
        "type": "message",
        "role": "assistant",
        "phase": codex_primary_output_phase(),
        "content": [
            { "type": "output_text", "text": "hello " },
            { "type": "output_text", "text": "world" }
        ]
    });

    let (text, phase) = codex_raw_response_message_text(&item).unwrap();

    assert_eq!(text, "hello world");
    assert_eq!(
        phase.as_deref(),
        Some(codex_primary_output_phase().as_str())
    );
    for (field, value) in [
        ("type", "reasoning"),
        ("type", "function_call_output"),
        ("role", "tool"),
        ("channel", "analysis"),
        ("phase", "reasoning"),
    ] {
        let mut hidden = item.clone();
        hidden[field] = serde_json::json!(value);
        assert!(
            codex_raw_response_message_text(&hidden).is_none(),
            "{field}={value} is not assistant output"
        );
    }
    assert!(
        codex_raw_response_message_text(&serde_json::json!({ "delta": "unclassified" })).is_none()
    );
}

#[test]
fn codex_raw_response_delta_extracts_common_stream_shapes() {
    let direct = serde_json::json!({
        "itemId": "raw-1",
        "delta": "hello "
    });
    let nested = serde_json::json!({
        "item": {
            "id": "raw-2",
            "type": "message",
            "role": "assistant",
            "content": [
                { "type": "output_text", "text": "world" }
            ]
        }
    });

    assert_eq!(codex_response_item_id(&direct).as_deref(), Some("raw-1"));
    assert_eq!(codex_response_item_id(&nested).as_deref(), Some("raw-2"));
    assert_eq!(
        codex_raw_response_delta_text(&direct).as_deref(),
        Some("hello ")
    );
    assert_eq!(
        codex_raw_response_delta_text(&nested).as_deref(),
        Some("world")
    );
}

#[test]
fn codex_runtime_trace_payload_normalizes_function_call_items() {
    let event = serde_json::json!({
        "item": {
            "id": "call-1",
            "type": "function_call",
            "name": "exec_command",
            "status": "completed",
            "arguments": { "cmd": "rg trace apps/web" }
        }
    });

    let payload = codex_runtime_trace_payload(
        "rawResponseItem/completed",
        &event,
        "thread-1",
        Some("turn-1"),
    );

    assert_eq!(payload["threadId"], "thread-1");
    assert_eq!(payload["turnId"], "turn-1");
    assert_eq!(payload["runtimeMethod"], "rawResponseItem/completed");
    assert_eq!(payload["category"], "tool");
    assert_eq!(payload["status"], "completed");
    assert_eq!(payload["itemId"], "call-1");
    assert_eq!(payload["itemType"], "function_call");
    assert_eq!(payload["toolName"], "exec_command");
    assert_eq!(payload["details"]["arguments"]["cmd"], "rg trace apps/web");
}

#[test]
fn codex_runtime_trace_payload_normalizes_shell_call_shapes() {
    let event = serde_json::json!({
        "item": {
            "id": "call-2",
            "type": "local_shell_call",
            "status": "completed",
            "call_id": "call_abc",
            "action": { "type": "shell_command", "command": "git status --short" },
            "output": " M packages/cli-rs/src/main.rs"
        }
    });

    let payload =
        codex_runtime_trace_payload("responseItem/completed", &event, "thread-1", Some("turn-1"));

    assert_eq!(payload["category"], "tool");
    assert_eq!(payload["status"], "completed");
    assert_eq!(payload["itemType"], "local_shell_call");
    assert_eq!(payload["toolName"], "shell_command");
    assert_eq!(payload["details"]["call_id"], "call_abc");
    assert_eq!(
        payload["details"]["action"]["command"],
        "git status --short"
    );
    assert!(should_publish_codex_runtime_trace(
        "responseItem/completed",
        &event
    ));
}

#[test]
fn codex_runtime_trace_payload_normalizes_function_call_output_items() {
    let event = serde_json::json!({
        "item": {
            "type": "function_call_output",
            "call_id": "call_abc",
            "output": "Exit code: 0\nWall time: 0.3 seconds\nOutput:\n M packages/cli-rs/src/main.rs"
        }
    });

    let payload = codex_runtime_trace_payload(
        "rawResponseItem/completed",
        &event,
        "thread-1",
        Some("turn-1"),
    );

    assert_eq!(payload["category"], "tool");
    assert_eq!(payload["status"], "completed");
    assert_eq!(payload["itemType"], "function_call_output");
    assert_eq!(payload["details"]["call_id"], "call_abc");
    assert!(
        payload["details"]["output"]
            .as_str()
            .unwrap()
            .contains("Exit code: 0")
    );
    assert!(should_publish_codex_runtime_trace(
        "rawResponseItem/completed",
        &event
    ));
}

#[test]
fn codex_runtime_trace_payload_covers_historical_tool_item_types() {
    let cases = vec![
        (
            "custom_tool_call",
            serde_json::json!({
                "type": "custom_tool_call",
                "name": "apply_patch",
                "status": "completed",
                "call_id": "call_patch",
                "input": "*** Begin Patch\n*** End Patch"
            }),
        ),
        (
            "custom_tool_call_output",
            serde_json::json!({
                "type": "custom_tool_call_output",
                "call_id": "call_patch",
                "output": "Success. Updated files"
            }),
        ),
        (
            "patch_apply_end",
            serde_json::json!({
                "type": "patch_apply_end",
                "status": "completed",
                "call_id": "call_patch",
                "success": true,
                "stdout": "Success. Updated files",
                "stderr": "",
                "changes": ["packages/cli-rs/src/main.rs"]
            }),
        ),
        (
            "exec_command_end",
            serde_json::json!({
                "type": "exec_command_end",
                "status": "completed",
                "call_id": "call_exec",
                "command": "cargo test codex_runtime_trace",
                "exit_code": 0,
                "stdout": "test result: ok",
                "stderr": "",
                "formatted_output": "Exit code: 0\nOutput:\ntest result: ok"
            }),
        ),
        (
            "mcp_tool_call_end",
            serde_json::json!({
                "type": "mcp_tool_call_end",
                "call_id": "call_mcp",
                "duration": 42,
                "invocation": { "tool": "browser.open" },
                "result": { "ok": true }
            }),
        ),
        (
            "web_search_call",
            serde_json::json!({
                "type": "web_search_call",
                "status": "completed",
                "action": { "query": "xmatrix trace" }
            }),
        ),
        (
            "web_search_end",
            serde_json::json!({
                "type": "web_search_end",
                "call_id": "ws_123",
                "query": "xmatrix trace",
                "action": { "query": "xmatrix trace" }
            }),
        ),
        (
            "image_generation_call",
            serde_json::json!({
                "type": "image_generation_call",
                "id": "ig_123",
                "status": "generating",
                "revised_prompt": "diagram"
            }),
        ),
        (
            "image_generation_end",
            serde_json::json!({
                "type": "image_generation_end",
                "call_id": "ig_123",
                "status": "completed",
                "saved_path": "C:/tmp/image.png"
            }),
        ),
        (
            "tool_search_call",
            serde_json::json!({
                "type": "tool_search_call",
                "status": "completed",
                "call_id": "call_search",
                "arguments": { "query": "browser tools" }
            }),
        ),
        (
            "tool_search_output",
            serde_json::json!({
                "type": "tool_search_output",
                "status": "completed",
                "call_id": "call_search",
                "tools": [{ "name": "browser.open" }]
            }),
        ),
    ];

    for (item_type, item) in cases {
        let event = serde_json::json!({ "item": item });
        let payload = codex_runtime_trace_payload(
            "responseItem/completed",
            &event,
            "thread-1",
            Some("turn-1"),
        );

        assert_eq!(payload["category"], "tool", "{item_type}");
        assert_eq!(payload["itemType"], item_type, "{item_type}");
        assert!(
            should_publish_codex_runtime_trace("responseItem/completed", &event),
            "{item_type}"
        );
        assert!(payload.get("details").is_some(), "{item_type}");
    }
}

/* The daemon hands the wrapper the name the Hub bound the Run to, and the Hub
compares it verbatim. The Hub accepts any display name, so a wrapper that
folded a name it did not like into an ASCII slug (`测试助手` became
`xmatrix-agent`) made that Agent fail every handshake. */
#[test]
fn the_name_the_hub_bound_the_run_to_is_sent_verbatim() {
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
    // The Hub trims the display name it stores and the name it compares.
    assert_eq!(
        super::build_agent_name_from(Some(" 测试助手 "), "codex"),
        "测试助手"
    );
}

#[test]
fn without_a_bound_name_the_wrapper_names_itself_after_its_tool() {
    for missing in [None, Some(""), Some("  ")] {
        let name = super::build_agent_name_from(missing, "codex");
        assert!(name.starts_with("codex-"), "{name}");
    }
}

#[test]
fn sanitizing_still_folds_names_the_platform_rejects() {
    // Names the wrapper makes up itself (tool, directory, host) are still folded.
    assert_eq!(super::sanitize_agent_name("My Agent"), "my-agent");
    assert_eq!(
        super::sanitize_agent_name("claude-Devs-MacBook-Pro.local"),
        "claude-devs-macbook-pro-local"
    );
}

#[test]
fn a_linked_agent_header_names_the_channel_its_ordinal_belongs_to() {
    let linked = MessageSender {
        kind: "agent".to_string(),
        label: "claude:3".to_string(),
        origin_channel_id: Some("chan-home".to_string()),
        ..test_sender("claude:3")
    };
    let prompt = format_incoming_channel_message("chan-away", &linked, "can you confirm?", None);
    assert!(
        prompt.contains("xMatrix channel chan-away from claude:3 [agent] via Channel chan-home:")
    );

    let local = MessageSender {
        kind: "agent".to_string(),
        label: "claude:3".to_string(),
        ..test_sender("claude:3")
    };
    let prompt = format_incoming_channel_message("chan-away", &local, "hi", None);
    assert!(prompt.contains("xMatrix channel chan-away from claude:3 [agent]:"));
}

#[test]
fn a_relayed_reply_header_names_who_answered_and_where_to_answer_back() {
    let relayed = MessageSender {
        kind: "user".to_string(),
        label: "claude:2".to_string(),
        ..test_sender("claude:2")
    };
    let metadata = serde_json::json!({
        "xmatrixProvenance": "cross_channel_reply",
        "crossChannelReply": {
            "sourceChannelId": "chan-away",
            "sourceMessageId": "reply-9",
            "linkMessageId": "link-1",
            "replierKind": "agent",
        },
    });
    let prompt = format_incoming_channel_message_with_context(
        "chan-home",
        Some("link-reply:reply-9"),
        None,
        None,
        false,
        &relayed,
        Some(&metadata),
        "confirmed",
        None,
        None,
    );
    assert!(
        prompt.contains(
            "from claude:2 [agent] replying in Channel chan-away to a cross-Channel request from this Channel \
             (answer there in Channel chan-away, replying to messageId=reply-9):"
        ),
        "{prompt}"
    );
    assert!(prompt.contains("messageId=reply-9):confirmed"), "{prompt}");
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
fn a_message_from_the_chrome_side_panel_names_the_page_beside_it() {
    let person = MessageSender {
        kind: "user".to_string(),
        label: "Daniel".to_string(),
        ..test_sender("Daniel")
    };
    let metadata = serde_json::json!({ "browserPage": { "title": "Pool  sizing", "href": "https://docs.example.test/pool" } });
    let prompt = format_incoming_channel_message_with_context(
        "chan-a",
        Some("m1"),
        None,
        None,
        false,
        &person,
        Some(&metadata),
        "what does this say?",
        None,
        None,
    );
    assert!(prompt.contains(
        "what does this say?\n\nViewing in Chrome: Pool sizing <https://docs.example.test/pool> (`xmatrix browse` reads this page from their browser)"
    ));
    // Only a web address is named.
    let unsafe_page =
        serde_json::json!({ "browserPage": { "title": "x", "href": "file:///etc/passwd" } });
    let prompt = format_incoming_channel_message_with_context(
        "chan-a",
        Some("m2"),
        None,
        None,
        false,
        &person,
        Some(&unsafe_page),
        "hi",
        None,
        None,
    );
    assert!(!prompt.contains("Viewing in Chrome"));
}

#[tokio::test]
async fn a_catchup_task_keeps_the_newer_block_as_context() {
    use futures_util::SinkExt as _;
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let agent = test_serialized_agent("edit-catchup");
    let mut updated = test_channel_message("m1", "ch-catchup-review", "Latest contextual edit");
    updated.entity_version = Some(3);
    updated.edited_at = Some("2026-12-14T15:00:37.000Z".into());
    let mut task = updated.clone();
    task.entity_version = Some(2);
    task.edited_at = Some("2026-12-14T15:00:36.000Z".into());
    task.body = "Please review the database change".into();
    let frames = vec![
        serde_json::json!({"type":"channel_message_updated", "channelId":updated.channel_id, "message":updated}),
        serde_json::json!({"type":"channel_message_received", "message":task, "prompt":task.body,
            "ackRequired":true, "interruptRequested":true, "wakeEntityVersion":2}),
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
        for frame in frames {
            socket
                .send(tokio_tungstenite::tungstenite::Message::Text(
                    frame.to_string().into(),
                ))
                .await
                .unwrap();
        }
        let _ = finished.await;
    });
    let mut relay = AgentInstanceConnectionClient::new(
        format!("ws://{address}/ws/agent-instances"),
        "test".into(),
        "codex".into(),
        "codex".into(),
        None,
    );
    let mut events = relay.event_rx.take().unwrap();
    relay.register().await.unwrap();
    let work = tokio::time::timeout(Duration::from_secs(3), async {
        while let Some(event) = events.recv().await {
            if let Ok(message) = inbound_channel_message_from_event(event) {
                return message;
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
    assert!(prompt.contains("Please review the database change"), "{prompt}");
    assert!(
        prompt.contains("Latest contextual edit"),
        "newer context discarded: {prompt}"
    );
}
