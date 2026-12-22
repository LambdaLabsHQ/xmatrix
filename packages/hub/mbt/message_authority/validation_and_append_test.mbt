///|
/// Comprehensive unit tests covering `shared_utils.mbt`,
/// `validation_and_identity.mbt`, `append_planning.mbt`, and
/// `product_projection.mbt`.

///|
test "bounded text validation handles ascii, utf8 multibyte, surrogates, and overflow" {
  let ok1 = @message_authority.validate_bounded_text("  hello world  ", true, "channelId", 300)
  assert_true(ok1.ok)
  assert_eq(ok1.payloadJson, "\"hello world\"")

  let not_str = @message_authority.validate_bounded_text("hello", false, "channelId", 300)
  assert_false(not_str.ok)
  assert_eq(not_str.status, 400)
  assert_eq(not_str.code, "invalid_command")
  assert_eq(not_str.message, "channelId is invalid")

  let empty = @message_authority.validate_bounded_text("   \t\n\u{00A0}\u{3000} ", true, "field", 300)
  assert_false(empty.ok)

  // 2-byte UTF-8 (é = 2 bytes), 3-byte (中 = 3 bytes), 4-byte surrogate pair (😀 = 4 bytes)
  let utf8_ok = @message_authority.validate_bounded_text("aé中😀", true, "x", 10)
  assert_true(utf8_ok.ok)
  let utf8_over = @message_authority.validate_bounded_text("aé中😀", true, "x", 9)
  assert_false(utf8_over.ok)
}

///|
test "principal validation covers user, agent, writeProof, and invalid shapes" {
  let u = @message_authority.validate_principal_json("{\"kind\":\"user\",\"id\":\" u-1 \"}")
  assert_true(u.ok)
  assert_eq(u.payloadJson, "{\"kind\":\"user\",\"id\":\"u-1\"}")

  let a_proof = @message_authority.validate_principal_json(
    "{\"kind\":\"agent\",\"id\":\"a-1\",\"writeProof\":{\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"k1\"}}",
  )
  assert_true(a_proof.ok)
  assert_true(a_proof.payloadJson.contains("\"executionKey\":\"k1\""))

  let a_no_proof = @message_authority.validate_principal_json("{\"kind\":\"agent\",\"id\":\"a-1\",\"writeProof\":false}")
  assert_true(a_no_proof.ok)

  let bad_kind = @message_authority.validate_principal_json("{\"kind\":\"system\",\"id\":\"x\"}")
  assert_false(bad_kind.ok)
  assert_eq(bad_kind.code, "invalid_principal")

  let bad_id = @message_authority.validate_principal_json("{\"kind\":\"user\",\"id\":\"   \"}")
  assert_false(bad_id.ok)

  let bad_proof_type = @message_authority.validate_principal_json("{\"kind\":\"agent\",\"id\":\"a-1\",\"writeProof\":123}")
  assert_false(bad_proof_type.ok)

  let bad_run = @message_authority.validate_principal_json("{\"kind\":\"agent\",\"id\":\"a-1\",\"writeProof\":{\"runId\":\"\"}}")
  assert_false(bad_run.ok)

  let bad_inst = @message_authority.validate_principal_json(
    "{\"kind\":\"agent\",\"id\":\"a-1\",\"writeProof\":{\"runId\":\"r\",\"instanceId\":\"\"}}",
  )
  assert_false(bad_inst.ok)

  let bad_key = @message_authority.validate_principal_json(
    "{\"kind\":\"agent\",\"id\":\"a-1\",\"writeProof\":{\"runId\":\"r\",\"instanceId\":\"i\",\"executionKey\":\"\"}}",
  )
  assert_false(bad_key.ok)

  let bad_json = @message_authority.validate_principal_json("not-json")
  assert_false(bad_json.ok)
}

///|
test "streaming and collaborative editability metadata checks" {
  assert_false(@message_authority.is_streaming_block_metadata_json(""))
  assert_false(@message_authority.is_streaming_block_metadata_json("{\"xmatrixLiveWork\":null}"))
  assert_true(@message_authority.is_streaming_block_metadata_json("{\"xmatrixLiveWork\":{\"step\":1}}"))
  assert_true(@message_authority.is_streaming_block_metadata_json("{\"xmatrixStreaming\":true}"))
  assert_true(
    @message_authority.is_streaming_block_metadata_json("{\"xmatrixActivity\":{\"kind\":\"work\",\"inProgress\":true}}"),
  )
  assert_false(
    @message_authority.is_streaming_block_metadata_json("{\"xmatrixActivity\":{\"kind\":\"work\",\"inProgress\":false}}"),
  )
  assert_false(
    @message_authority.is_streaming_block_metadata_json("{\"xmatrixActivity\":{\"kind\":\"other\",\"inProgress\":true}}"),
  )

  assert_true(@message_authority.is_collaboratively_editable_block("m-1", "user", "xmatrix.message.text", ""))
  assert_true(
    @message_authority.is_collaboratively_editable_block(
      "m-1",
      "agent",
      "xmatrix.message.text",
      "{\"xmatrixWorkTargetInstanceId\":\"i1\",\"browserPage\":{},\"xmatrixLastEditedBy\":{},\"custom\":1}",
    ),
  )
  assert_false(@message_authority.is_collaboratively_editable_block("m-1", "system", "xmatrix.message.text", ""))
  assert_false(@message_authority.is_collaboratively_editable_block("m-1", "user", "xmatrix.activity", ""))
  assert_false(@message_authority.is_collaboratively_editable_block("thread-root:1", "user", "xmatrix.message.text", ""))
  assert_false(@message_authority.is_collaboratively_editable_block("app:github:1", "user", "xmatrix.message.text", ""))
  assert_false(@message_authority.is_collaboratively_editable_block("norn-ask:1", "user", "xmatrix.message.text", ""))
  assert_false(@message_authority.is_collaboratively_editable_block("norn-end:norn-ask:1", "user", "xmatrix.message.text", ""))
  assert_false(
    @message_authority.is_collaboratively_editable_block("m-1", "user", "xmatrix.message.text", "{\"questionnaire\":{}}"),
  )
  assert_false(
    @message_authority.is_collaboratively_editable_block("m-1", "user", "xmatrix.message.text", "{\"xmatrixEventCard\":{}}"),
  )
}

///|
test "sender snapshots, agent presentation, and caller origin stripping" {
  let imp_ok = @message_authority.build_imported_sender_snapshot_json(
    "{\"name\":\"Alice\",\"email\":\"a@x.com\",\"avatarUrl\":\"https://a\"}",
    "slack:1",
  )
  assert_true(imp_ok.ok)
  assert_true(imp_ok.payloadJson.contains("\"avatarUrl\":\"https://a\""))

  let imp_min = @message_authority.build_imported_sender_snapshot_json("{\"name\":\"Bob\"}", "slack:2")
  assert_true(imp_min.ok)
  assert_true(imp_min.payloadJson.contains("\"email\":\"\""))

  assert_false(@message_authority.build_imported_sender_snapshot_json("bad", "s").ok)
  assert_false(@message_authority.build_imported_sender_snapshot_json("{\"name\":\"\"}", "s").ok)

  let pres_new = @message_authority.build_agent_sender_presentation_json(
    "{\"goal\":\"ship\",\"gitBranch\":\"main\",\"model\":\"claude-4\",\"effort\":\"high\",\"models\":[{\"id\":\"claude-4\"}]}",
    Some("Claude 4"),
  )
  assert_true(pres_new.contains("\"id\":\"model\""))
  assert_true(pres_new.contains("\"value\":\"Claude 4\""))

  let pres_upd = @message_authority.build_agent_sender_presentation_json(
    "{\"model\":\"m1\",\"models\":[],\"statusChips\":[{\"id\":\"MODEL\",\"label\":\"Model\",\"value\":\"old\"}]}",
    None,
  )
  assert_true(pres_upd.contains("\"value\":\"m1\""))
  assert_eq(@message_authority.build_agent_sender_presentation_json("bad", None), "{}")

  let user_snap = @message_authority.build_postgres_sender_snapshot_json(
    "{\"kind\":\"user\",\"id\":\"u1\",\"displayName\":\"Dan\",\"email\":\"d@x.com\",\"avatarUrl\":\"https://av\",\"version\":3}",
    "",
    None,
    None,
  )
  assert_true(user_snap.contains("\"identityId\":\"user:u1\""))
  assert_true(user_snap.contains("\"catalogVersion\":3"))

  let agent_snap = @message_authority.build_postgres_sender_snapshot_json(
    "{\"kind\":\"agent\",\"id\":\"ag1\",\"name\":\"Codex\",\"runtime\":\"codex\",\"ownerUserId\":\"u1\",\"ownerEmail\":\"u@x.com\",\"version\":2}",
    "{\"instanceId\":\"inst1\",\"channelInstanceId\":4,\"repository\":\"org/repo\",\"registration\":{\"ownerUserId\":\"u1\"},\"origin\":{\"channelId\":\"ch0\",\"messageId\":\"m0\"},\"presentation\":{\"model\":\"gpt5\",\"models\":[],\"statusChips\":[{\"id\":\"repo\",\"value\":\"stale\"},{\"id\":\"branch\",\"value\":\"main\"}]}}",
    Some("https://role.png"),
    Some("GPT-5"),
  )
  assert_true(agent_snap.contains("\"instanceLabel\":\"Codex:4\""))
  assert_true(agent_snap.contains("\"value\":\"org/repo\""))
  assert_true(agent_snap.contains("\"originChannelId\":\"ch0\""))
  assert_true(agent_snap.contains("\"originMessageId\":\"m0\""))
  assert_true(agent_snap.contains("\"avatarUrl\":\"https://role.png\""))
  assert_eq(@message_authority.build_postgres_sender_snapshot_json("bad", "", None, None), "{}")

  let stripped = @message_authority.strip_caller_origin_json(
    "{\"label\":\"A\",\"originChannelId\":\"c\",\"originMessageId\":\"m\"}",
  )
  assert_true(stripped.ok)
  assert_false(stripped.payloadJson.contains("originChannelId"))
  assert_false(@message_authority.strip_caller_origin_json("[]").ok)
}

///|
test "failure classification, stale route check, and bounded request id" {
  let auth = @message_authority.classify_postgres_message_failure(
    true, false, false, true, 409, "conflict", "msg_conflict", false, true,
    Some("fence"), false, false, "tx err", "tx_code",
  )
  assert_eq(auth.status, 409)
  assert_true(auth.includeDetails)
  assert_eq(auth.reason, Some("fence"))
  assert_false(auth.outage)

  let space_503 = @message_authority.classify_postgres_message_failure(
    false, false, true, true, 503, "moving", "space_moving", true, false, None,
    false, false, "tx err", "tx_code",
  )
  assert_eq(space_503.status, 503)
  assert_true(space_503.outage)
  assert_false(space_503.reported)

  let tx = @message_authority.classify_postgres_message_failure(
    false, false, false, false, 500, "", "", false, false, None, true, false,
    "conflict", "pg_tx_conflict",
  )
  assert_true(tx.shouldReportConflict)
  assert_eq(tx.code, "pg_tx_conflict")

  let retryable = @message_authority.classify_postgres_message_failure(
    false, false, false, false, 500, "", "", false, false, None, false, true,
    "tx", "tx",
  )
  assert_eq(retryable.status, 503)
  assert_true(retryable.shouldCaptureDiagnostic)

  let internal = @message_authority.classify_postgres_message_failure(
    false, false, false, false, 500, "", "", false, false, None, false, false,
    "tx", "tx",
  )
  assert_eq(internal.status, 500)
  assert_false(internal.retryable)

  assert_true(@message_authority.is_stale_channel_route(true, false, 0, None))
  assert_true(@message_authority.is_stale_channel_route(false, true, 404, None))
  assert_true(@message_authority.is_stale_channel_route(false, true, 503, Some("space_placement_unavailable")))
  assert_false(@message_authority.is_stale_channel_route(false, true, 500, Some("other")))

  assert_eq(@message_authority.build_bounded_request_id("op", "123", 20), "op:123")
  assert_eq(@message_authority.build_bounded_request_id("prefix", "1234567890", 10), "prefix:123")
}

///|
test "append preflight, commit planning, finalize, and acknowledge" {
  let base_cmd = "{\"commandId\":\"cmd-1\",\"messageId\":\"m-1\",\"principal\":{\"kind\":\"user\",\"id\":\"u-1\"},\"body\":\"hello\",\"afterMessageId\":\"m-0\",\"residual\":{\"replyToMessageId\":\"m-r\",\"appMetadata\":{\"k\":1}}}"
  let ok_pre = @message_authority.plan_append_preflight_json(
    "ch-1",
    base_cmd,
    "{\"isSentAtValid\":true,\"activityMessageKind\":\"xmatrix.message.text\"}",
  )
  assert_true(ok_pre.ok)
  assert_true(ok_pre.payloadJson.contains("\"replyToMessageId\":\"m-r\""))

  // Rejections: questionnaire, inbox, invalid app, invalid xmatrix, invalid imported, invalid presentation, invalid body
  assert_false(@message_authority.plan_append_preflight_json("", base_cmd, "{}").ok)
  assert_false(@message_authority.plan_append_preflight_json("ch-1", "bad", "{}").ok)
  assert_false(
    @message_authority.plan_append_preflight_json("ch-1", base_cmd, "{\"isQuestionnaireAnswer\":true}").ok,
  )
  assert_false(
    @message_authority.plan_append_preflight_json("ch-1", base_cmd, "{\"isAgentInstructionKind\":true}").ok,
  )
  assert_false(
    @message_authority.plan_append_preflight_json(
      "ch-1",
      "{\"commandId\":\"c\",\"messageId\":\"m\",\"principal\":{\"kind\":\"user\",\"id\":\"u\"},\"messageKind\":\"xmatrix.agent.instruction\",\"body\":\"x\"}",
      "{}",
    ).ok,
  )
  assert_false(
    @message_authority.plan_append_preflight_json(
      "ch-1",
      "{\"commandId\":\"c\",\"messageId\":\"m\",\"principal\":{\"kind\":\"user\",\"id\":\"u\"},\"appAuthorId\":\"github\",\"body\":\"x\"}",
      "{\"hasAppProvider\":false}",
    ).ok,
  )
  assert_false(
    @message_authority.plan_append_preflight_json(
      "ch-1",
      "{\"commandId\":\"c\",\"messageId\":\"m\",\"principal\":{\"kind\":\"user\",\"id\":\"u\"},\"appAuthorId\":\"github\",\"body\":\"x\"}",
      "{\"hasAppProvider\":true,\"hasValidAppPresentation\":false}",
    ).ok,
  )
  let app_ok = @message_authority.plan_append_preflight_json(
    "ch-1",
    "{\"commandId\":\"c\",\"messageId\":\"m\",\"principal\":{\"kind\":\"user\",\"id\":\"u\"},\"appAuthorId\":\"github\",\"body\":\"x\"}",
    "{\"hasAppProvider\":true,\"hasValidAppPresentation\":true,\"isSentAtValid\":true}",
  )
  assert_true(app_ok.ok)
  assert_true(app_ok.payloadJson.contains("\"presentedKind\":\"app\""))

  let xm_ok = @message_authority.plan_append_preflight_json(
    "ch-1",
    "{\"commandId\":\"c\",\"messageId\":\"m\",\"principal\":{\"kind\":\"user\",\"id\":\"u\"},\"xmatrixAuthor\":true,\"body\":\"x\"}",
    "{\"isSentAtValid\":true}",
  )
  assert_true(xm_ok.ok)
  assert_false(
    @message_authority.plan_append_preflight_json(
      "ch-1",
      "{\"commandId\":\"c\",\"messageId\":\"m\",\"principal\":{\"kind\":\"agent\",\"id\":\"a\"},\"xmatrixAuthor\":true,\"body\":\"x\"}",
      "{\"isSentAtValid\":true}",
    ).ok,
  )
  let imp_ok = @message_authority.plan_append_preflight_json(
    "ch-1",
    "{\"commandId\":\"c\",\"messageId\":\"m\",\"principal\":{\"kind\":\"user\",\"id\":\"u\"},\"importedAuthor\":{\"source\":\"slack\",\"id\":\"u9\",\"name\":\"N\"},\"body\":\"x\"}",
    "{\"isSentAtValid\":true}",
  )
  assert_true(imp_ok.ok)
  assert_false(
    @message_authority.plan_append_preflight_json(
      "ch-1",
      "{\"commandId\":\"c\",\"messageId\":\"m\",\"principal\":{\"kind\":\"agent\",\"id\":\"a\"},\"importedAuthor\":{\"source\":\"slack\",\"id\":\"u9\"},\"body\":\"x\"}",
      "{}",
    ).ok,
  )
  assert_false(
    @message_authority.plan_append_preflight_json(
      "ch-1",
      "{\"commandId\":\"c\",\"messageId\":\"m\",\"principal\":{\"kind\":\"user\",\"id\":\"u\"},\"body\":123}",
      "{}",
    ).ok,
  )
  assert_false(
    @message_authority.plan_append_preflight_json(
      "ch-1",
      "{\"commandId\":\"c\",\"messageId\":\"m\",\"principal\":{\"kind\":\"user\",\"id\":\"u\"},\"body\":\"x\"}",
      "{\"isSentAtValid\":false}",
    ).ok,
  )

  let commit_ok = @message_authority.plan_append_commit_json(
    "{\"sanitizedAppMetadata\":{\"xmatrixProvenance\":\"system_fact\"},\"hasResolvedWorkTarget\":true,\"workTargetMetadataValue\":\"inst-1\",\"hasVoiceBlock\":true,\"hasVoiceHandoff\":false,\"messageKind\":\"xmatrix.message.text\",\"hasImportedAuthor\":false,\"afterMessageId\":\"m-0\",\"rawResidual\":{\"replyToMessageId\":\"m-r\"},\"hasSealedAttachments\":true,\"senderSnapshotUserId\":\"u-1\",\"command\":{\"body\":\"hi\",\"sealedAttachments\":[],\"agentRunProof\":{\"runId\":\"r\"},\"senderSnapshot\":{\"x\":1}}}",
  )
  assert_true(commit_ok.ok)
  assert_true(commit_ok.payloadJson.contains("\"silent\":true"))
  assert_true(commit_ok.payloadJson.contains("\"attachmentOwnerUserId\":\"u-1\""))
  assert_false(commit_ok.payloadJson.contains("sealedAttachments"))

  let commit_bad_owner = @message_authority.plan_append_commit_json(
    "{\"hasSealedAttachments\":true,\"senderSnapshotUserId\":\"\"}",
  )
  assert_false(commit_bad_owner.ok)
  assert_false(@message_authority.plan_append_commit_json("bad").ok)

  let fin = @message_authority.finalize_append_result_json(
    "{\"messageId\":\"m-1\",\"billingNotice\":{\"reason\":\"low\"}}",
    "agent",
    "ag-1",
    Some("u-owner"),
    "{\"mode\":\"live\",\"targetInstanceId\":\"i-1\"}",
    "m-1",
    "ch-1",
    "hello",
  )
  assert_true(fin.contains("\"userId\":\"u-owner\""))
  assert_true(fin.contains("\"workTarget\""))

  let fin_no_owner = @message_authority.finalize_append_result_json(
    "{\"billingNotice\":{\"reason\":\"low\"}}",
    "agent",
    "ag-1",
    None,
    "",
    "m-2",
    "ch-1",
    "hello",
  )
  assert_false(fin_no_owner.contains("billingNotice"))

  let ack = @message_authority.plan_acknowledge_json(
    "ch-1",
    "{\"kind\":\"user\",\"id\":\"u-1\"}",
    "{\"sequence\":\"007\",\"messageId\":\"m-7\",\"responded\":true,\"respondedMessageId\":\"m-6\",\"freshInkSeenAt\":\"2026-01-01T00:00:00Z\",\"freshInkSeenBlocks\":{\"m-1\":\"2026-01-01T00:00:00Z\"}}",
  )
  assert_true(ack.ok)
  assert_true(ack.payloadJson.contains("\"sequence\":7"))
  assert_true(ack.payloadJson.contains("\"responded\":true"))
  assert_false(@message_authority.plan_acknowledge_json("ch-1", "bad", "{}").ok)
  assert_false(@message_authority.plan_acknowledge_json("ch-1", "{}", "{\"messageId\":\"\"}").ok)
}

///|
test "product projection, thread summary, tombstone, moved update, and outline scanner" {
  let proj = @message_authority.project_product_message_json(
    "{\"message\":{\"messageId\":\"m1\",\"channelId\":\"ch1\",\"sequence\":5,\"position\":\"a0\",\"parentMessageId\":\"p0\",\"senderKind\":\"user\",\"senderId\":\"u1\",\"sentAt\":\"2026-01-01T00:00:00Z\",\"editedAt\":\"2026-01-01T00:01:00Z\",\"movedAt\":\"2026-01-01T00:02:00Z\",\"messageKind\":\"xmatrix.message.text\",\"payloadSchemaVersion\":1,\"bodyHash\":\"bh\",\"senderSnapshotDigest\":\"sd\",\"recordDigest\":\"rd\",\"reactions\":[],\"annotations\":[],\"attachments\":[{\"id\":\"a1\"}]},\"payload\":{\"body\":\"hello\",\"senderSnapshot\":{\"label\":\"Dan\"},\"residual\":{\"editStart\":2}},\"rich\":{\"afterMessageId\":\"m0\",\"replyToMessageId\":\"mr\",\"appMetadata\":{\"xmatrixLastEditedBy\":{\"label\":\"Bob\"}}},\"publicationEvidence\":{\"entityVersion\":2},\"from\":{\"label\":\"Dan\"},\"questionnaireState\":{\"state\":\"answered\"},\"commandResult\":{\"ok\":true},\"thread\":{\"channelId\":\"t1\"},\"attachmentKinds\":[\"image\"]}",
  )
  assert_true(proj.contains("\"editStart\":2"))
  assert_true(proj.contains("\"kind\":\"image\""))
  assert_true(proj.contains("\"editedBy\""))
  assert_true(proj.contains("\"questionnaireState\""))

  // Recalled tombstone strips body, attachments, bodyHash
  let recalled = @message_authority.project_product_message_json(
    "{\"message\":{\"messageId\":\"m2\",\"channelId\":\"ch1\",\"sequence\":6,\"senderKind\":\"user\",\"senderId\":\"u1\",\"sentAt\":\"2026-01-01T00:00:00Z\",\"recalledAt\":\"2026-01-01T00:05:00Z\",\"attachments\":[{\"id\":\"a1\"}]}}",
  )
  assert_true(recalled.contains("\"body\":\"\""))
  assert_true(recalled.contains("\"attachments\":[]"))
  assert_true(recalled.contains("\"identityId\":\"user:u1\""))
  assert_eq(@message_authority.project_product_message_json("bad"), "{}")

  let ts = @message_authority.validate_product_thread_summary_json(
    "{\"channelId\":\"t1\",\"updatedAt\":\"2026-01-01T00:00:00Z\",\"replyCount\":3,\"replies\":[{\"id\":1},\"bad\",{\"id\":2},{\"id\":3}]}",
  )
  assert_true(ts.contains("\"replyCount\":3"))
  assert_false(ts.contains("\"id\":3"))
  assert_eq(@message_authority.validate_product_thread_summary_json("{\"channelId\":\"\",\"updatedAt\":\"x\",\"replyCount\":0}"), "null")
  assert_eq(@message_authority.validate_product_thread_summary_json("bad"), "null")

  let tomb_del = @message_authority.build_tombstone_product_message_json(
    "{\"position\":\"a1\",\"parentMessageId\":\"p1\",\"sentAt\":\"2026-01-01T00:00:00Z\"}",
    "{\"label\":\"Dan\"}",
    "{\"messageId\":\"m1\",\"channelId\":\"ch1\",\"sequence\":1,\"entityVersion\":2,\"kind\":\"delete\",\"deletedAt\":\"2026-01-01T00:01:00Z\"}",
  )
  assert_true(tomb_del.contains("\"deletedAt\""))
  let tomb_rec = @message_authority.build_tombstone_product_message_json(
    "{\"sentAt\":\"2026-01-01T00:00:00Z\"}",
    "{\"label\":\"Dan\"}",
    "{\"messageId\":\"m1\",\"channelId\":\"ch1\",\"sequence\":1,\"entityVersion\":2,\"kind\":\"recall\",\"recalledAt\":\"2026-01-01T00:01:00Z\"}",
  )
  assert_true(tomb_rec.contains("\"recalledAt\""))

  let moved = @message_authority.build_moved_product_update_json(
    "{\"messageId\":\"m1\",\"afterMessageId\":\"old\"}",
    "3",
    "{\"label\":\"Dan\"}",
    Some("new"),
  )
  assert_true(moved.contains("\"afterMessageId\":\"new\""))
  assert_true(moved.contains("\"movedBy\""))
  assert_eq(@message_authority.build_moved_product_update_json("bad", "1", "", None), "null")

  // Outline scanner with fenced code blocks, h1-h4, inline links/images/code, closing hashes
  let outline = @message_authority.project_message_outline_entries_json(
    "[{\"messageId\":\"s\",\"timelineSequence\":1,\"authorKind\":\"system\",\"messageKind\":\"xmatrix.message.text\",\"body\":\"# Skip\"},{\"messageId\":\"a\",\"timelineSequence\":2,\"authorKind\":\"user\",\"messageKind\":\"xmatrix.activity\",\"body\":\"# Skip\"},{\"messageId\":\"r\",\"timelineSequence\":3,\"authorKind\":\"user\",\"messageKind\":\"xmatrix.message.text\",\"body\":\"# Skip\",\"isRetiredPlan\":true},{\"messageId\":\"m1\",\"timelineSequence\":4,\"position\":\"a0\",\"authorKind\":\"user\",\"messageKind\":\"xmatrix.message.text\",\"body\":\"# **Title** [Link](https://x) `code` ###\\r\\n```ts\\n# Not a heading\\n```\\n~~~\\n## Also fenced\\n~~~\\n## ![Alt](img.png) Sub\\n#### H4 ignored\",\"isOutlineEligible\":true}]",
  )
  assert_true(outline.contains("\"title\":\"Title Link code\""))
  assert_true(outline.contains("\"title\":\"Alt Sub\""))
  assert_false(outline.contains("Not a heading"))
  assert_false(outline.contains("Also fenced"))
  assert_false(outline.contains("H4 ignored"))
  assert_eq(@message_authority.project_message_outline_entries_json("bad"), "[]")
}
