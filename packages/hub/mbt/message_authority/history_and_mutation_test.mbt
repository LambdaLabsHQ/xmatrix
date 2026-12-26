///|
/// Comprehensive unit tests covering `history_and_search.mbt`,
/// `mutation_and_edit_planning.mbt`, and `reanchor_and_patch_planning.mbt`.

///|
test "history request planning, byte budget selection, and batch tails trimming" {
  let p_ok = @message_authority.plan_history_request(false, false, Some("position"), true, 20, true, 100.0, 200)
  assert_true(p_ok.ok)
  assert_false(p_ok.forward)
  assert_eq(p_ok.expandCap, 100)
  assert_true(p_ok.passExpandFoldedTo)

  let p_fwd = @message_authority.plan_history_request(true, false, Some("position"), false, 0, true, 100.0, 200)
  assert_true(p_fwd.ok)
  assert_true(p_fwd.forward)
  assert_eq(p_fwd.requestedLimit, 50)
  assert_false(p_fwd.passExpandFoldedTo)

  let p_bad = @message_authority.plan_history_request(false, false, Some("position"), true, 20, true, 999.0, 200)
  assert_false(p_bad.ok)
  assert_eq(p_bad.errorStatus, 400)

  let p_nan = @message_authority.plan_history_request(false, false, None, true, 20, true, 1.5, 200)
  assert_false(p_nan.ok)

  // Budget selection: empty, forward, backward, 413 overflow
  let empty_b = @message_authority.select_history_page_by_budget(FixedArray::make(0, 0), false, 10000)
  assert_true(empty_b.ok)
  assert_eq(empty_b.endIndex, 0)

  let sizes : FixedArray[Int] = [400, 400, 400]
  let fwd_b = @message_authority.select_history_page_by_budget(sizes, true, 2000)
  assert_true(fwd_b.ok)
  assert_eq(fwd_b.startIndex, 0)
  assert_eq(fwd_b.endIndex, 2)
  assert_true(fwd_b.truncated)

  let bwd_b = @message_authority.select_history_page_by_budget(sizes, false, 2000)
  assert_true(bwd_b.ok)
  assert_eq(bwd_b.startIndex, 1)
  assert_eq(bwd_b.endIndex, 3)
  assert_true(bwd_b.truncated)

  let over_fwd = @message_authority.select_history_page_by_budget([5000], true, 1000)
  assert_false(over_fwd.ok)
  assert_eq(over_fwd.errorStatus, 413)

  let over_bwd = @message_authority.select_history_page_by_budget([5000], false, 1000)
  assert_false(over_bwd.ok)
  assert_eq(over_bwd.errorStatus, 413)

  // Batch tails byte trimming and phase-2 planning
  let trims = @message_authority.plan_batch_tail_byte_trims_json(
    "[{\"channelId\":\"c1\",\"hasMore\":false,\"messageBytes\":[500,500,500]},{\"channelId\":\"c2\",\"hasMore\":true,\"messageBytes\":[5000]}]",
    1600,
    2000,
  )
  assert_true(trims.contains("\"keepCount\":2"))
  assert_true(trims.contains("\"omitChannel\":true"))
  assert_eq(@message_authority.plan_batch_tail_byte_trims_json("bad", 100, 100), "[]")

  let ph2_yes = @message_authority.plan_batch_tails_fold_phase2(2, 10000, 100000)
  assert_true(ph2_yes.shouldRunPhase2)
  assert_eq(ph2_yes.phase2TotalMaxBytes, 90000)

  let ph2_no = @message_authority.plan_batch_tails_fold_phase2(2, 95000, 100000)
  assert_false(ph2_no.shouldRunPhase2)
}

///|
test "message search query, candidate matching, snippets, and loop planning" {
  let q_ok = @message_authority.plan_message_search_query("  Hello World  ", false, false, false)
  assert_true(q_ok.ok)
  assert_eq(q_ok.needle, "hello world")
  assert_eq(q_ok.budget, 5000)

  let q_res = @message_authority.plan_message_search_query("", true, false, true)
  assert_true(q_res.ok)
  assert_eq(q_res.budget, 20000)

  let q_empty = @message_authority.plan_message_search_query("   ", false, false, false)
  assert_false(q_empty.ok)

  // Match body, attachment, sender, agentName filter, and miss
  let body_hit = @message_authority.match_search_candidate_json(
    "{\"messageId\":\"m1\",\"channelId\":\"c1\",\"entityVersion\":1,\"searchRankSequence\":\"10\",\"timelineSequence\":2,\"sentAt\":\"2026-01-01T00:00:00Z\",\"body\":\"Prefix text with target needle inside\\nmultiline text\",\"senderSnapshot\":{\"label\":\"Dan\"}}",
    "target needle",
    None,
  )
  assert_true(body_hit.contains("\"field\":\"body\""))
  assert_true(body_hit.contains("\"fieldPriority\":0"))

  let att_hit = @message_authority.match_search_candidate_json(
    "{\"messageId\":\"m2\",\"channelId\":\"c1\",\"entityVersion\":1,\"searchRankSequence\":\"9\",\"timelineSequence\":1,\"sentAt\":\"2026-01-01T00:00:00Z\",\"body\":\"no match\",\"senderSnapshot\":{\"name\":\"Alice\"},\"attachmentNames\":[\"report-Q4.pdf\"]}",
    "q4.pdf",
    None,
  )
  assert_true(att_hit.contains("\"field\":\"attachment\""))
  assert_true(att_hit.contains("\"snippet\":\"report-Q4.pdf\""))

  let sender_hit = @message_authority.match_search_candidate_json(
    "{\"messageId\":\"m3\",\"channelId\":\"c1\",\"entityVersion\":1,\"searchRankSequence\":\"8\",\"timelineSequence\":1,\"sentAt\":\"2026-01-01T00:00:00Z\",\"body\":\"hello\",\"senderSnapshot\":{\"agentName\":\"Codex\"}}",
    "codex",
    Some("codex"),
  )
  assert_true(sender_hit.contains("\"field\":\"sender\""))

  let agent_miss = @message_authority.match_search_candidate_json(
    "{\"messageId\":\"m3\",\"body\":\"codex\",\"senderSnapshot\":{\"agentName\":\"Claude\"}}",
    "codex",
    Some("codex"),
  )
  assert_eq(agent_miss, "null")
  assert_eq(@message_authority.match_search_candidate_json("bad", "x", None), "null")

  // Loop step decisions
  let s_init = @message_authority.plan_search_loop_step(0, 5000, 0, 80, 1000, 0, 0, true)
  assert_true(s_init.continueScan)
  assert_eq(s_init.nextRequested, 1000)

  let s_proven = @message_authority.plan_search_loop_step(50, 5000, 3, 80, 1000, 50, 1000, false)
  assert_false(s_proven.continueScan)
  assert_eq(s_proven.execution, "proven")

  let s_budget = @message_authority.plan_search_loop_step(5000, 5000, 10, 80, 1000, 1000, 1000, false)
  assert_false(s_budget.continueScan)
  assert_eq(s_budget.execution, "budget_exhausted")
}

///|
test "block access, edit preflight, edit metadata/residual, and edit dispatch" {
  assert_true(
    @message_authority.evaluate_block_access_json(
      "{\"requireWrite\":true,\"actorKind\":\"user\",\"canWrite\":true,\"canRead\":true,\"checkCandidate\":true,\"hasPayloadBundle\":true,\"checkCoedit\":true,\"blockId\":\"m1\",\"senderKind\":\"user\",\"messageKind\":\"xmatrix.message.text\"}",
    ).ok,
  )
  assert_false(
    @message_authority.evaluate_block_access_json(
      "{\"requireWrite\":true,\"actorKind\":\"agent\",\"allowAgent\":false,\"canWrite\":true}",
    ).ok,
  )
  assert_false(
    @message_authority.evaluate_block_access_json("{\"requireWrite\":false,\"canRead\":false}").ok,
  )
  assert_false(
    @message_authority.evaluate_block_access_json(
      "{\"requireWrite\":false,\"canRead\":true,\"checkCandidate\":true,\"recalled\":true}",
    ).ok,
  )
  assert_false(
    @message_authority.evaluate_block_access_json(
      "{\"requireWrite\":false,\"canRead\":true,\"checkCandidate\":true,\"deleted\":true}",
    ).ok,
  )
  assert_false(
    @message_authority.evaluate_block_access_json(
      "{\"requireWrite\":false,\"canRead\":true,\"checkCandidate\":true,\"hasPayloadBundle\":false}",
    ).ok,
  )
  assert_false(
    @message_authority.evaluate_block_access_json(
      "{\"requireWrite\":true,\"actorKind\":\"user\",\"canWrite\":true,\"checkCoedit\":true,\"appMetadata\":{\"xmatrixStreaming\":true}}",
    ).ok,
  )
  assert_false(
    @message_authority.evaluate_block_access_json(
      "{\"requireWrite\":true,\"actorKind\":\"user\",\"canWrite\":true,\"checkCoedit\":true,\"blockId\":\"app:1\",\"senderKind\":\"app\",\"messageKind\":\"xmatrix.message.text\"}",
    ).ok,
  )

  // Edit preflight: author, co-editor, fold-only edit, streaming reject, non-editable reject, sameLastWriter
  let ep1 = @message_authority.plan_edit_candidate_preflight_json(
    "{\"family\":\"edit-message\",\"bundleBody\":\"old\",\"hasIncomingBody\":false,\"hasFold\":true,\"actorKind\":\"user\",\"actorId\":\"u1\",\"senderKind\":\"user\",\"senderId\":\"u1\",\"messageId\":\"m1\",\"messageKind\":\"xmatrix.message.text\"}",
  )
  assert_true(ep1.ok)
  assert_true(ep1.payloadJson.contains("\"sameLastWriter\":true"))

  let ep_agent_writer = @message_authority.plan_edit_candidate_preflight_json(
    "{\"family\":\"edit-message\",\"bundleBody\":\"old\",\"hasIncomingBody\":true,\"incomingBodyIsString\":true,\"incomingBody\":\"new\",\"actorKind\":\"agent\",\"actorId\":\"ag1\",\"senderKind\":\"user\",\"senderId\":\"u1\",\"messageId\":\"m1\",\"messageKind\":\"xmatrix.message.text\",\"existingAppMetadata\":{\"xmatrixLastEditedBy\":{\"kind\":\"agent\",\"agentId\":\"ag1\"}}}",
  )
  assert_true(ep_agent_writer.ok)
  assert_true(ep_agent_writer.payloadJson.contains("\"sameLastWriter\":true"))

  let ep_user_writer = @message_authority.plan_edit_candidate_preflight_json(
    "{\"family\":\"edit-message\",\"bundleBody\":\"old\",\"hasIncomingBody\":true,\"incomingBodyIsString\":true,\"incomingBody\":\"new\",\"actorKind\":\"user\",\"actorId\":\"u2\",\"senderKind\":\"user\",\"senderId\":\"u1\",\"messageId\":\"m1\",\"messageKind\":\"xmatrix.message.text\",\"existingAppMetadata\":{\"xmatrixLastEditedBy\":{\"kind\":\"user\",\"identityId\":\"user:u2\"}}}",
  )
  assert_true(ep_user_writer.ok)
  assert_true(ep_user_writer.payloadJson.contains("\"sameLastWriter\":true"))

  assert_false(
    @message_authority.plan_edit_candidate_preflight_json(
      "{\"family\":\"edit-message\",\"hasIncomingBody\":true,\"incomingBodyIsString\":false}",
    ).ok,
  )
  assert_false(
    @message_authority.plan_edit_candidate_preflight_json(
      "{\"family\":\"edit-message\",\"hasIncomingBody\":true,\"incomingBodyIsString\":true,\"incomingBody\":\"x\",\"actorKind\":\"user\",\"actorId\":\"u2\",\"senderKind\":\"user\",\"senderId\":\"u1\",\"messageId\":\"m1\",\"messageKind\":\"xmatrix.message.text\",\"existingAppMetadata\":{\"xmatrixStreaming\":true}}",
    ).ok,
  )
  assert_false(
    @message_authority.plan_edit_candidate_preflight_json(
      "{\"family\":\"edit-message\",\"hasIncomingBody\":true,\"incomingBodyIsString\":true,\"incomingBody\":\"x\",\"actorKind\":\"user\",\"actorId\":\"u2\",\"senderKind\":\"system\",\"senderId\":\"xmatrix\",\"messageId\":\"m1\",\"messageKind\":\"xmatrix.message.text\"}",
    ).ok,
  )

  // Metadata and residual planning: rich-reply, co-edit stamp, author clear, fold set/clear/invalid
  let mr1 = @message_authority.plan_edit_metadata_and_residual_json(
    "{\"family\":\"message-rich-reply-app-metadata\",\"body\":\"b\",\"hasBundleResidual\":true,\"bundleResidual\":{\"k\":1},\"hasReplyToMessageId\":true,\"replyToMessageId\":\"m0\",\"hasAppMetadata\":true,\"existingAppMetadata\":{\"xmatrixWorkTargetInstanceId\":\"i1\"},\"sanitizedIncomingAppMetadata\":{\"foo\":\"bar\"}}",
  )
  assert_true(mr1.ok)
  assert_true(mr1.payloadJson.contains("\"xmatrixWorkTargetInstanceId\":\"i1\""))

  let mr2 = @message_authority.plan_edit_metadata_and_residual_json(
    "{\"family\":\"edit-message\",\"body\":\"b\",\"isOriginalAuthor\":false,\"actorSnapshot\":{\"label\":\"Co\"},\"foldAction\":\"set\",\"normalizedFold\":{\"mode\":\"manual\"},\"bodyChanged\":true,\"editStart\":3,\"revisionsFlagEnabled\":false}",
  )
  assert_true(mr2.ok)
  assert_true(mr2.payloadJson.contains("\"recordBlockRevision\":true"))
  assert_true(mr2.payloadJson.contains("\"editStart\":3"))

  let mr3 = @message_authority.plan_edit_metadata_and_residual_json(
    "{\"family\":\"edit-message\",\"body\":\"b\",\"isOriginalAuthor\":true,\"existingAppMetadata\":{\"xmatrixLastEditedBy\":{\"label\":\"Co\"},\"xmatrixFold\":{\"mode\":\"manual\"}},\"foldAction\":\"clear\",\"bodyChanged\":false,\"candidateFrom\":{\"label\":\"Orig\"}}",
  )
  assert_true(mr3.ok)
  assert_true(mr3.payloadJson.contains("\"hasResidual\":false"))

  assert_false(
    @message_authority.plan_edit_metadata_and_residual_json(
      "{\"family\":\"edit-message\",\"body\":\"b\",\"foldAction\":\"invalid\"}",
    ).ok,
  )

  // Edit dispatch & voice transcript conflict
  let disp_ok = @message_authority.plan_edit_update_dispatch_json(
    "{\"family\":\"edit-message\",\"actorKind\":\"user\",\"actorId\":\"u1\",\"senderKind\":\"user\",\"senderId\":\"u1\",\"bundleBody\":\"old\",\"body\":\"new\",\"incomingBody\":\"new\",\"explicitExpectedVersion\":true,\"baseBodyMatchesBundle\":true,\"hasInputBody\":true,\"inputBodyIsString\":true,\"hasLiveEdits\":true,\"sourceExecutionId\":\" exec-1 \"}",
  )
  assert_true(disp_ok.ok)
  assert_true(disp_ok.payloadJson.contains("\"launchOnEdit\":true"))
  assert_true(disp_ok.payloadJson.contains("\"passTreeEdits\":true"))

  let voice_bad = @message_authority.plan_edit_update_dispatch_json(
    "{\"family\":\"edit-message\",\"actorKind\":\"user\",\"actorId\":\"u1\",\"senderKind\":\"user\",\"senderId\":\"u1\",\"bundleBody\":\"not voice\",\"body\":\"**Voice transcript** x\",\"hasVoiceTranscript\":true,\"explicitExpectedVersion\":true,\"baseBodyMatchesBundle\":true}",
  )
  assert_false(voice_bad.ok)
  assert_eq(voice_bad.code, "message_edit_conflict")
}

///|
test "collection mutations, move, work activity, system notice, app fact, questionnaire, repair, and undo" {
  // Reactions, doc-comments, annotations, attachments
  assert_true(
    @message_authority.plan_collection_mutation_json("message-reaction", "user", "u1", "{\"emoji\":\"🔥\"}").ok,
  )
  assert_false(
    @message_authority.plan_collection_mutation_json("message-reaction", "user", "u1", "{\"actorUserId\":\"u2\",\"emoji\":\"🔥\"}").ok,
  )
  assert_true(
    @message_authority.plan_collection_mutation_json("document-comment-annotation", "user", "u1", "{\"annotationId\":\"a1\",\"action\":\"remove\",\"expectedAnnotationVersion\":2}").ok,
  )
  assert_false(
    @message_authority.plan_collection_mutation_json("document-comment-annotation", "user", "u1", "{\"annotationId\":\"a1\",\"payload\":\"bad\"}").ok,
  )
  assert_true(
    @message_authority.plan_collection_mutation_json("message-annotation", "user", "u1", "{\"annotationId\":\"a1\",\"namespace\":\"ns\",\"payload\":{\"x\":1}}").ok,
  )
  assert_false(
    @message_authority.plan_collection_mutation_json("message-annotation", "agent", "ag1", "{\"annotationId\":\"a1\"}").ok,
  )
  assert_true(
    @message_authority.plan_collection_mutation_json("message-attachment", "user", "u1", "{\"action\":\"remove\",\"attachmentId\":\"att1\"}").ok,
  )
  assert_true(
    @message_authority.plan_collection_mutation_json("message-attachment", "user", "u1", "{\"action\":\"add\"}").ok,
  )

  // Message move & patch targets
  let mv = @message_authority.plan_message_move_json(
    "move-message",
    "ch1",
    "{\"kind\":\"user\",\"id\":\"u1\"}",
    "{\"messageId\":\"m1\",\"expectedEntityVersion\":2,\"afterMessageId\":\"m0\",\"underMessageId\":\"p0\",\"actorSnapshot\":{\"label\":\"Dan\"}}",
  )
  assert_true(mv.ok)
  assert_true(mv.payloadJson.contains("\"expectedEntityVersion\":2"))

  let pt = @message_authority.plan_document_patch_targets_json(
    "[{\"chunkId\":\"m1\",\"kind\":\"edit\"},{\"chunkId\":\"m2\",\"kind\":\"restore\"},{\"chunkId\":\"m3\",\"kind\":\"recall\"}]",
  )
  assert_true(pt.ok)
  assert_true(pt.payloadJson.contains("\"block-undo\""))

  // Work activity update
  let wa_ok = @message_authority.plan_work_activity_update_json(
    "xmatrix.activity",
    false,
    "{\"kind\":\"work\",\"inProgress\":true,\"steps\":[{\"id\":1}]}",
    "{\"kind\":\"work\",\"inProgress\":false,\"steps\":[{\"id\":1},{\"id\":2}]}",
    "{}",
    true,
  )
  assert_true(wa_ok.ok)
  assert_true(wa_ok.payloadJson.contains("\"unchanged\":false"))

  let wa_same = @message_authority.plan_work_activity_update_json(
    "xmatrix.activity",
    false,
    "{\"kind\":\"work\",\"inProgress\":false,\"steps\":[]}",
    "{\"kind\":\"work\",\"inProgress\":false,\"steps\":[]}",
    "",
    false,
  )
  assert_true(wa_same.ok)
  assert_true(wa_same.payloadJson.contains("\"unchanged\":true"))
  assert_false(@message_authority.plan_work_activity_update_json("xmatrix.message.text", false, "{}", "{}", "", false).ok)
  assert_false(@message_authority.plan_work_activity_update_json("xmatrix.activity", false, "{\"kind\":\"other\"}", "{}", "", false).ok)

  // System notice update
  let sn_ok = @message_authority.plan_system_notice_update_json(
    "xmatrix.system.runtime-failure",
    false,
    "old",
    "{\"appMetadata\":{\"source\":\"s1\",\"instanceId\":\"i1\"}}",
    true,
    "s1",
    "i1",
    "new",
    "{\"retries\":2}",
  )
  assert_true(sn_ok.ok)
  assert_true(sn_ok.payloadJson.contains("\"unchanged\":false"))
  let sn_same = @message_authority.plan_system_notice_update_json(
    "xmatrix.system.runtime-failure",
    false,
    "same",
    "{\"appMetadata\":{\"source\":\"s1\",\"instanceId\":\"i1\",\"xmatrixProvenance\":\"system_fact\",\"xmatrixSystemNotice\":true}}",
    true,
    "s1",
    "i1",
    "same",
    "{}",
  )
  assert_true(sn_same.ok)
  assert_true(sn_same.payloadJson.contains("\"unchanged\":true"))
  assert_false(@message_authority.plan_system_notice_update_json("xmatrix.message.text", false, "b", "{}", true, "s", "i", "b", "{}").ok)
  assert_false(@message_authority.plan_system_notice_update_json("xmatrix.system.runtime-failure", false, "b", "{}", true, "s", "i", "b", "{}").ok)

  // App fact candidate validation
  assert_true(@message_authority.validate_app_fact_candidate(true, "github", "system", "xmatrix", false).ok)
  assert_false(@message_authority.validate_app_fact_candidate(true, "github", "app", "github", false).ok)
  assert_true(@message_authority.validate_app_fact_candidate(false, "github", "app", "github", false).ok)
  assert_false(@message_authority.validate_app_fact_candidate(false, "github", "app", "sentry", false).ok)

  // Questionnaire route
  let qr = @message_authority.extract_questionnaire_route_json(
    "{\"kind\":\"xmatrix.questionnaire.v1\",\"toolUseId\":\"tu-1\"}",
    "{\"instanceId\":\"inst-1\"}",
    false,
  )
  assert_true(qr.contains("\"requestKey\":\"tu-1\""))
  assert_eq(
    @message_authority.extract_questionnaire_route_json(
      "{\"kind\":\"xmatrix.questionnaire.v1\",\"nornRequest\":true,\"requestKey\":\"rk\"}",
      "{\"instanceId\":\"inst-1\"}",
      false,
    ),
    "null",
  )
  assert_true(
    @message_authority.extract_questionnaire_route_json(
      "{\"kind\":\"xmatrix.questionnaire.v1\",\"nornRequest\":true,\"requestKey\":\"rk\"}",
      "{\"instanceId\":\"inst-1\"}",
      true,
    ).contains("\"requestKey\":\"rk\""),
  )

  // Sender repair request & candidate
  let rep_req = @message_authority.plan_sender_repair_request_json(
    "user",
    "{\"identity\":{\"agentId\":\"agent:u1:codex\",\"agentName\":\"Codex\",\"instanceId\":\"i1\",\"channelInstanceId\":\"1\",\"userId\":\"u1\"},\"repairs\":[{\"messageId\":\"m1\",\"expectedRecordDigest\":\"d1\"}]}",
  )
  assert_true(rep_req.ok)
  assert_false(@message_authority.plan_sender_repair_request_json("agent", "{}").ok)
  assert_false(
    @message_authority.plan_sender_repair_request_json(
      "user",
      "{\"identity\":{\"agentId\":\"agent:u1:codex\",\"agentName\":\"Codex\",\"instanceId\":\"i1\",\"channelInstanceId\":\"1\",\"userId\":\"u1\"},\"repairs\":[{\"messageId\":\"m1\",\"expectedRecordDigest\":\"d1\"},{\"messageId\":\"m1\",\"expectedRecordDigest\":\"d2\"}]}",
    ).ok,
  )

  let rep_cand = @message_authority.validate_sender_repair_candidate_json(
    "agent",
    "agent:u1:codex",
    "d1",
    true,
    "{\"agentName\":\"Unknown agent\",\"label\":\"Unknown agent\"}",
    "{\"agentId\":\"agent:u1:codex\",\"agentName\":\"Codex\",\"instanceId\":\"i1\",\"channelInstanceId\":\"1\",\"instanceLabel\":\"Codex:1\",\"userId\":\"u1\",\"expectedRecordDigest\":\"d1\"}",
  )
  assert_true(rep_cand.ok)
  assert_true(rep_cand.payloadJson.contains("\"label\":\"Codex:1\""))

  assert_false(
    @message_authority.validate_sender_repair_candidate_json(
      "agent",
      "agent:u1:codex",
      "wrong",
      true,
      "{}",
      "{\"agentId\":\"agent:u1:codex\",\"expectedRecordDigest\":\"d1\"}",
    ).ok,
  )
  assert_false(
    @message_authority.validate_sender_repair_candidate_json(
      "agent",
      "agent:u1:codex",
      "d1",
      true,
      "{\"agentName\":\"Other\"}",
      "{\"agentId\":\"agent:u1:codex\",\"agentName\":\"Codex\",\"instanceId\":\"i1\",\"channelInstanceId\":\"1\",\"instanceLabel\":\"Codex:1\",\"userId\":\"u1\",\"expectedRecordDigest\":\"d1\"}",
    ).ok,
  )

  // Block undo preflight
  assert_true(@message_authority.validate_block_undo_preflight("b1", true, true, 3, 3, true, 2, true, 2, true, 3, true).ok)
  assert_false(@message_authority.validate_block_undo_preflight("b1", false, false, 0, 1, false, 0, false, 0, false, 0, false).ok)
  assert_false(@message_authority.validate_block_undo_preflight("b1", true, true, 2, 3, false, 0, true, 2, true, 3, true).ok)
  assert_false(@message_authority.validate_block_undo_preflight("b1", true, false, 0, 3, true, 1, false, 0, false, 0, false).ok)
  assert_false(@message_authority.validate_block_undo_preflight("b1", true, false, 0, 3, false, 0, false, 0, false, 0, false).ok)
  assert_false(@message_authority.validate_block_undo_preflight("b1", true, false, 0, 3, false, 0, true, 3, true, 3, true).ok)
  assert_false(@message_authority.validate_block_undo_preflight("b1", true, false, 0, 3, false, 0, true, 2, true, 3, false).ok)
}

///|
test "reanchor, document patch ops, history meta, edit envelope, and eval trace helpers" {
  assert_true(@message_authority.should_scan_inline_comments("a", "b", false, false))
  assert_false(@message_authority.should_scan_inline_comments("a", "a", false, false))
  assert_true(@message_authority.should_reanchor_inline_comment(true, "m1", "m1", "open", true))
  assert_false(@message_authority.should_reanchor_inline_comment(true, "m1", "m1", "resolved", true))

  let pe = @message_authority.plan_document_patch_edit_op_json("user", true, 1, true, true, "a", "b", 1, false, true)
  assert_true(pe.contains("\"launchOnEdit\":true"))
  assert_true(@message_authority.plan_document_patch_recall_op(2, true, 2, false, true).ok)
  assert_false(@message_authority.plan_document_patch_recall_op(2, true, 1, false, true).ok)

  let pr = @message_authority.plan_document_patch_restore_fields_json(
    "{}",
    "user",
    "u1",
    "{\"label\":\"Dan\"}",
    "{\"label\":\"xMatrix\"}",
    "2026-01-01T00:00:00Z",
    false,
    true,
  )
  assert_true(pr.contains("\"label\":\"Dan\""))
  let pr2 = @message_authority.plan_document_patch_restore_fields_json(
    "{}",
    "user",
    "u1",
    "",
    "{\"label\":\"xMatrix\"}",
    "2026-01-01T00:00:00Z",
    true,
    false,
  )
  assert_true(pr2.contains("\"label\":\"xMatrix\""))

  let recov = @message_authority.build_recovery_op_conflict_details_json("{\"op\":\"1\"}", 4, "cur", "rej")
  assert_true(recov.contains("\"currentEntityVersion\":4"))

  let hmeta = @message_authority.build_history_response_meta_json("ch1", false, 1, 2, 10.0, 5.0, "9", "{\"seen\":true}")
  assert_true(hmeta.contains("\"hasMore\":true"))
  assert_true(hmeta.contains("\"principalFreshInkReadState\""))

  let eenv = @message_authority.build_edit_mutation_envelope_json(
    "{\"entityVersion\":2}",
    "{\"sentAt\":\"2026-01-01T00:00:00Z\",\"position\":\"a1\",\"parentMessageId\":\"p1\"}",
    "{\"from\":{\"label\":\"Dan\"},\"editedBy\":{\"label\":\"Bob\"},\"attachments\":[]}",
    "sp1",
    "old",
  )
  assert_true(eenv.contains("\"fanoutSpaceId\":\"sp1\""))

  let agent_ids = @message_authority.extract_batch_tail_agent_message_ids(
    "[{\"messageId\":\"m1\",\"from\":{\"kind\":\"agent\"}},{\"messageId\":\"m2\",\"from\":{\"kind\":\"user\"}}]",
  )
  assert_eq(agent_ids.length(), 1)
  assert_eq(agent_ids[0], "m1")

  let et = @message_authority.plan_evaluation_trace_upsert_json("cmd1", "ev1", "inst1", "Codex")
  assert_true(et.ok)
  assert_false(@message_authority.plan_evaluation_trace_upsert_json("cmd1", "", "inst1", "Codex").ok)
}

///|
test "paragraph coauthors survive creator edits and stay out of removed content" {
  let input =
    #|{"family":"edit-message","bodyChanged":true,"existingAppMetadata":{"xmatrixLastEditedBy":{"kind":"user","userId":"u1","label":"Lee","email":"private"}},"actorSnapshot":{"kind":"agent","instanceId":"a1","label":"Lee","goal":"private"}}
  let edit = @message_authority.plan_edit_metadata_and_residual_json(input).payloadJson
  let authors =
    #|"paragraphCoauthors":[{"kind":"user","label":"Lee","userId":"u1"},{"kind":"agent","label":"Lee","instanceId":"a1"}]
  assert_true(edit.contains(authors))
  assert_false(edit.contains("email"))
  let saved = "{" + authors + "}"
  let creator =
    #|{"family":"edit-message","bodyChanged":true,"isOriginalAuthor":true,"bundleResidual":
  let repeat_editor =
    #|{"family":"edit-message","bodyChanged":true,"actorSnapshot":{"kind":"user","userId":"u1","label":"Lee"},"bundleResidual":
  for prefix in [creator, repeat_editor] {
    let result = @message_authority.plan_edit_metadata_and_residual_json(prefix + saved + "}")
    assert_true(result.payloadJson.contains(authors))
  }
  let metadata_only =
    #|{"family":"edit-message","bodyChanged":false,"actorSnapshot":{"kind":"user","userId":"u2","label":"Ada"}}
  assert_false(@message_authority.plan_edit_metadata_and_residual_json(metadata_only).payloadJson.contains("paragraphCoauthors"))
  for hidden in ["", ",\"recalledAt\":\"now\"", ",\"deletedAt\":\"now\""] {
    let block = @message_authority.project_product_message_json(
      "{\"message\":{\"editedAt\":\"now\"" + hidden + "},\"payload\":{\"body\":\"edit\",\"residual\":" + saved + "}}",
    )
    assert_eq(block.contains("paragraphCoauthors"), hidden == "")
  }
}
