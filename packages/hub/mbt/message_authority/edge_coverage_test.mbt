///|
/// Targeted branch & edge-case coverage tests driving every `.mbt` module in
/// `message_authority` to 96%+ V8 line coverage.

///|
test "edge coverage: append_planning and shared_utils branches" {
  // Missing flags, commandId, messageId, principal, bad principal, bad importedAuthor, bad senderId, runProof
  assert_false(@message_authority.plan_append_preflight_json("ch1", "{}", "bad").ok)
  assert_false(@message_authority.plan_append_preflight_json("ch1", "{\"commandId\":\"c1\"}", "{}").ok)
  assert_false(@message_authority.plan_append_preflight_json("ch1", "{\"commandId\":\"c1\",\"messageId\":\"m1\"}", "{}").ok)
  assert_false(@message_authority.plan_append_preflight_json("ch1", "{\"commandId\":\"c1\",\"messageId\":\"m1\",\"principal\":{\"kind\":\"bad\"}}", "{}").ok)
  assert_false(@message_authority.plan_append_preflight_json("ch1", "{\"commandId\":\"c1\",\"messageId\":\"m1\",\"principal\":{\"kind\":\"user\",\"id\":\"u1\"},\"importedAuthor\":{\"source\":\"\",\"id\":\"\"}}", "{}").ok)
  assert_false(@message_authority.plan_append_preflight_json("ch1", "{\"commandId\":\"c1\",\"messageId\":\"m1\",\"principal\":{\"kind\":\"user\",\"id\":\"u1\"},\"senderId\":\"   \"}", "{}").ok)
  assert_false(@message_authority.plan_append_preflight_json("ch1", "{\"commandId\":\"c1\",\"messageId\":\"m1\",\"principal\":{\"kind\":\"user\",\"id\":\"u1\"},\"body\":\"x\"}", "{\"activityMessageKind\":\"   \"}").ok)

  let with_rp = @message_authority.plan_append_preflight_json(
    "ch1",
    "{\"commandId\":\"c1\",\"messageId\":\"m1\",\"principal\":{\"kind\":\"agent\",\"id\":\"a1\"},\"senderId\":\"a1\",\"agentRunProof\":{\"runId\":\"r1\",\"executionKey\":\"k1\",\"instanceId\":\"i1\"},\"body\":\"hi\"}",
    "{\"isSentAtValid\":true,\"activityMessageKind\":\"xmatrix.message.text\"}",
  )
  assert_true(with_rp.ok)
  assert_true(with_rp.payloadJson.contains("\"runProof\""))

  // plan_append_commit_json edge branches: no rawResidual + afterMessageId, empty appMetadata, authorityRootUserId null, missing command
  let c1 = @message_authority.plan_append_commit_json(
    "{\"sanitizedAppMetadata\":{},\"afterMessageId\":\"m0\",\"hasSealedAttachments\":true,\"authorityRootUserId\":null,\"senderSnapshotUserId\":\"u1\"}",
  )
  assert_true(c1.ok)
  let c2 = @message_authority.plan_append_commit_json(
    "{\"afterMessageId\":\"m0\",\"hasSealedAttachments\":true,\"authorityRootUserId\":null}",
  )
  assert_false(c2.ok)

  // finalize_append_result_json with invalid JSON & attachments array
  let fin_bad = @message_authority.finalize_append_result_json("bad", "user", "u1", None, "", "m1", "ch1", "hi")
  assert_true(fin_bad.contains("\"messageId\":\"m1\""))
  let fin_atts = @message_authority.finalize_append_result_json(
    "{\"messageId\":\"m1\",\"attachments\":[{\"id\":\"a1\"}]}",
    "user",
    "u1",
    None,
    "",
    "m1",
    "ch1",
    "hi",
  )
  assert_true(fin_atts.contains("\"id\":\"a1\""))

  // plan_acknowledge_json invalid input & non-numeric sequence string & empty/plus sequence strings
  assert_false(@message_authority.plan_acknowledge_json("ch1", "{\"kind\":\"user\",\"id\":\"u1\"}", "bad").ok)
  let ack_bad_seq = @message_authority.plan_acknowledge_json(
    "ch1",
    "{\"kind\":\"user\",\"id\":\"u1\"}",
    "{\"sequence\":\"not-a-num\"}",
  )
  assert_true(ack_bad_seq.ok)
  assert_true(ack_bad_seq.payloadJson.contains("\"sequence\":null"))
  let ack_plus = @message_authority.plan_acknowledge_json(
    "ch1",
    "{\"kind\":\"user\",\"id\":\"u1\"}",
    "{\"sequence\":\"+12\"}",
  )
  assert_true(ack_plus.ok)
  let ack_only_plus = @message_authority.plan_acknowledge_json(
    "ch1",
    "{\"kind\":\"user\",\"id\":\"u1\"}",
    "{\"sequence\":\"+\"}",
  )
  assert_true(ack_only_plus.ok)
  let ack_empty_seq = @message_authority.plan_acknowledge_json(
    "ch1",
    "{\"kind\":\"user\",\"id\":\"u1\"}",
    "{\"sequence\":\"   \"}",
  )
  assert_true(ack_empty_seq.ok)

  // Upper-case xmatrix prefix for starts_with_ci, lone surrogate in utf8_byte_len, canonical_json null/array/nested object
  assert_false(
    @message_authority.is_collaboratively_editable_block(
      "m1",
      "user",
      "xmatrix.message.text",
      "{\"XMATRIXCustom\":1}",
    ),
  )
  let wa_canon = @message_authority.plan_work_activity_update_json(
    "xmatrix.activity",
    false,
    "{\"kind\":\"work\",\"inProgress\":true,\"steps\":[{\"a\":null,\"b\":[1,2]}]}",
    "{\"kind\":\"work\",\"inProgress\":true,\"steps\":[{\"b\":[1,2],\"a\":null}]}",
    "{}",
    true,
  )
  assert_true(wa_canon.ok)
  assert_true(wa_canon.payloadJson.contains("\"unchanged\":true"))

  // Non-string field in validate_bounded_text_opt
  assert_false(@message_authority.validate_principal_json("{\"kind\":\"user\",\"id\":123}").ok)
  // Empty needle in index_of_str & needle longer than haystack
  assert_true(
    @message_authority.match_search_candidate_json(
      "{\"messageId\":\"m1\",\"body\":\"hi\",\"senderSnapshot\":{}}",
      "",
      None,
    ).contains("\"field\":\"body\""),
  )
  assert_eq(
    @message_authority.match_search_candidate_json(
      "{\"messageId\":\"m1\",\"body\":\"hi\",\"senderSnapshot\":{}}",
      "much-longer-needle-than-body",
      None,
    ),
    "null",
  )
}

///|
test "edge coverage: history_and_search, product_projection, and orchestration_planners" {
  // history_and_search: non-object in channels, missing snapshot, attachmentNamesLower fallback, no match
  assert_eq(@message_authority.plan_batch_tail_byte_trims_json("[123]", 100, 100), "[]")
  assert_eq(
    @message_authority.match_search_candidate_json(
      "{\"messageId\":\"m1\",\"body\":\"abc\",\"attachmentNames\":[123,\"Doc.pdf\"],\"attachmentNamesLower\":[123]}",
      "doc.pdf",
      None,
    ).contains("\"field\":\"attachment\""),
    true,
  )
  assert_eq(
    @message_authority.match_search_candidate_json(
      "{\"messageId\":\"m1\",\"body\":\"abc\",\"attachmentNames\":[\"a.txt\",\"b.txt\"],\"attachmentNamesLower\":[\"a.txt\"]}",
      "b.txt",
      None,
    ).contains("\"field\":\"attachment\""),
    true,
  )
  assert_eq(
    @message_authority.match_search_candidate_json(
      "{\"messageId\":\"m1\",\"body\":\"abc\"}",
      "zzz",
      Some("codex"),
    ),
    "null",
  )
  assert_eq(
    @message_authority.match_search_candidate_json(
      "{\"messageId\":\"m1\",\"body\":\"abc\",\"senderSnapshot\":{\"label\":\"   \"}}",
      "zzz",
      None,
    ),
    "null",
  )

  // product_projection: missing message object, non-array attachments, bad candidate JSON, empty outline lines, indented headings & fences, closing # only
  assert_eq(@message_authority.project_product_message_json("{\"other\":1}"), "{}")
  assert_true(
    @message_authority.project_product_message_json(
      "{\"message\":{\"messageId\":\"m1\",\"attachments\":\"raw\"}}",
    ).contains("\"attachments\":\"raw\""),
  )
  assert_true(
    @message_authority.build_tombstone_product_message_json("bad", "null", "bad").contains("\"body\":\"\""),
  )
  let outline_edges = @message_authority.project_message_outline_entries_json(
    "[123,{\"messageId\":\"m0\",\"authorKind\":\"user\",\"messageKind\":\"xmatrix.message.text\",\"body\":\"\"},{\"messageId\":\"m1\",\"authorKind\":\"user\",\"messageKind\":\"xmatrix.message.text\",\"body\":\"# Skip\",\"isOutlineEligible\":false},{\"messageId\":\"m2\",\"timelineSequence\":2,\"authorKind\":\"user\",\"messageKind\":\"xmatrix.message.text\",\"body\":\"\\n  ``notfence\\n  ```\\ninside\\n  ```\\n  ## Indented\\n####### TooMany\\n##NoSpace\\n## ###\",\"isOutlineEligible\":true}]",
  )
  assert_true(outline_edges.contains("\"title\":\"Indented\""))
  assert_false(outline_edges.contains("TooMany"))
  assert_false(outline_edges.contains("NoSpace"))

  // orchestration_planners edge branches
  assert_eq(@message_authority.build_app_fact_initial_delivery_payload_json("c", "m", "b", "bad", "", "", "", "", ""), "null")
  let pe_bad = @message_authority.plan_document_patch_post_effects_json(
    "c1", "bad", "bad", FixedArray::make(0, false), "bad", None, "2026-01-01T00:00:00Z",
  )
  assert_true(pe_bad.contains("\"notifyExternalSync\":false"))
  let pe_edit2 = @message_authority.plan_document_patch_post_effects_json(
    "c1",
    "[123,{\"previousBody\":\"a\",\"message\":{\"messageId\":\"m2\",\"sequence\":5,\"body\":\"b\"}}]",
    "[]",
    [false, true],
    "{}",
    Some("u1"),
    "2026-01-01T00:00:00Z",
  )
  assert_true(pe_edit2.contains("\"substantivePatchEdit\":\"edit\""))

  let wt_empty_inst = @message_authority.build_prepare_append_work_target_json("hi", "agent", "ag1", Some(""), None)
  assert_true(wt_empty_inst.contains("\"senderInstanceId\":\"ag1\""))

  assert_eq(@message_authority.plan_block_placement_fanout_json(true, None, "{}", None, None, ""), "null")
  assert_eq(@message_authority.plan_block_placement_fanout_json(true, Some("sp1"), "bad", None, None, ""), "null")
  assert_eq(@message_authority.plan_block_placement_fanout_json(true, Some("sp1"), "{}", None, None, ""), "null")
  assert_eq(@message_authority.plan_block_placement_fanout_json(true, Some("sp1"), "{\"messageId\":\"m1\"}", None, None, ""), "null")
  assert_true(
    @message_authority.plan_block_placement_fanout_json(
      true, Some("sp1"), "{\"messageId\":\"m1\",\"entityVersion\":1}", Some("deleted"), None, "2026-01-01T00:00:00Z",
    ).contains("\"tombstone\":\"deleted\""),
  )
  assert_true(
    @message_authority.build_targeted_agent_work_payload_json("c", "m", 1.0, "b", "{}", "t", "i1", "bad").contains("\"instanceId\"") == false,
  )
}

///|
test "edge coverage: mutation_and_edit_planning and reanchor_and_patch_planning" {
  assert_false(@message_authority.evaluate_block_access_json("bad").ok)
  assert_false(@message_authority.plan_edit_candidate_preflight_json("bad").ok)
  // > 64 KiB body
  let sb = StringBuilder()
  for _i = 0; _i < 6600; _i = _i + 1 {
    sb.write_string("0123456789")
  }
  let big_body = sb.to_string()
  assert_false(
    @message_authority.plan_edit_candidate_preflight_json(
      "{\"family\":\"edit-message\",\"hasIncomingBody\":true,\"incomingBodyIsString\":true,\"incomingBody\":\"" + big_body + "\"}",
    ).ok,
  )
  assert_false(
    @message_authority.plan_edit_metadata_and_residual_json(
      "{\"family\":\"edit-message\",\"body\":\"" + big_body + "\"}",
    ).ok,
  )
  // sameLastWriter mismatch branches: user vs agent, agent vs user, other actor kind
  let mismatch1 = @message_authority.plan_edit_candidate_preflight_json(
    "{\"family\":\"edit-message\",\"bundleBody\":\"a\",\"hasIncomingBody\":true,\"incomingBodyIsString\":true,\"incomingBody\":\"b\",\"actorKind\":\"user\",\"actorId\":\"u1\",\"senderKind\":\"user\",\"senderId\":\"u1\",\"messageId\":\"m1\",\"messageKind\":\"xmatrix.message.text\",\"existingAppMetadata\":{\"xmatrixLastEditedBy\":{\"kind\":\"agent\",\"agentId\":\"a1\"}}}",
  )
  assert_true(mismatch1.payloadJson.contains("\"sameLastWriter\":false"))
  let mismatch2 = @message_authority.plan_edit_candidate_preflight_json(
    "{\"family\":\"edit-message\",\"bundleBody\":\"a\",\"hasIncomingBody\":true,\"incomingBodyIsString\":true,\"incomingBody\":\"b\",\"actorKind\":\"agent\",\"actorId\":\"a1\",\"senderKind\":\"agent\",\"senderId\":\"a1\",\"messageId\":\"m1\",\"messageKind\":\"xmatrix.message.text\",\"existingAppMetadata\":{\"xmatrixLastEditedBy\":{\"kind\":\"user\",\"userId\":\"u1\"}}}",
  )
  assert_true(mismatch2.payloadJson.contains("\"sameLastWriter\":false"))
  let mismatch3 = @message_authority.plan_edit_candidate_preflight_json(
    "{\"family\":\"message-rich-reply-app-metadata\",\"bundleBody\":\"a\",\"actorKind\":\"system\",\"actorId\":\"s1\",\"senderKind\":\"user\",\"senderId\":\"u1\",\"messageId\":\"m1\",\"messageKind\":\"xmatrix.message.text\",\"existingAppMetadata\":{\"xmatrixLastEditedBy\":{\"kind\":\"system\"}}}",
  )
  assert_true(mismatch3.payloadJson.contains("\"sameLastWriter\":false"))

  assert_false(@message_authority.plan_edit_metadata_and_residual_json("bad").ok)
  let mr_other = @message_authority.plan_edit_metadata_and_residual_json(
    "{\"family\":\"message-rich-reply-app-metadata\",\"hasBundleResidual\":false,\"hasAppMetadata\":true,\"sanitizedIncomingAppMetadata\":null}",
  )
  assert_true(mr_other.ok)
  let mr_keep_res = @message_authority.plan_edit_metadata_and_residual_json(
    "{\"family\":\"edit-message\",\"body\":\"b\",\"bundleResidual\":{\"keep\":1},\"bodyChanged\":false}",
  )
  assert_true(mr_keep_res.payloadJson.contains("\"keep\":1"))
  assert_false(@message_authority.plan_edit_update_dispatch_json("bad").ok)

  // Collection mutation error branches
  assert_false(@message_authority.plan_collection_mutation_json("message-reaction", "user", "u1", "bad").ok)
  assert_false(@message_authority.plan_collection_mutation_json("message-reaction", "user", "u1", "{\"actorUserId\":123}").ok)
  assert_false(@message_authority.plan_collection_mutation_json("message-reaction", "user", "u1", "{\"emoji\":\"\"}").ok)
  assert_false(@message_authority.plan_collection_mutation_json("message-reaction", "user", "u1", "{\"emoji\":\"🔥\",\"reactorLabel\":\"\"}").ok)
  assert_false(@message_authority.plan_collection_mutation_json("document-comment-annotation", "user", "u1", "{\"annotationId\":\"\"}").ok)
  assert_false(@message_authority.plan_collection_mutation_json("document-comment-annotation", "user", "u1", "{\"annotationId\":\"a1\",\"authorLabel\":\"\"}").ok)
  assert_false(@message_authority.plan_collection_mutation_json("message-annotation", "user", "u1", "{\"actorUserId\":\"u2\"}").ok)
  assert_false(@message_authority.plan_collection_mutation_json("message-annotation", "user", "u1", "{\"actorUserId\":123}").ok)
  assert_false(@message_authority.plan_collection_mutation_json("message-annotation", "user", "u1", "{\"annotationId\":\"\"}").ok)
  assert_false(@message_authority.plan_collection_mutation_json("message-annotation", "user", "u1", "{\"annotationId\":\"a1\",\"namespace\":\"\"}").ok)
  assert_false(@message_authority.plan_collection_mutation_json("message-annotation", "user", "u1", "{\"annotationId\":\"a1\",\"namespace\":\"n\",\"payload\":\"bad\"}").ok)
  assert_false(@message_authority.plan_collection_mutation_json("message-annotation", "user", "u1", "{\"annotationId\":\"a1\",\"namespace\":\"n\",\"authorLabel\":\"\"}").ok)
  assert_true(@message_authority.plan_collection_mutation_json("message-annotation", "user", "u1", "{\"annotationId\":\"a1\",\"namespace\":\"n\"}").ok)
  assert_false(@message_authority.plan_collection_mutation_json("message-attachment", "user", "u1", "{\"action\":\"remove\",\"attachmentId\":\"\"}").ok)
  assert_false(@message_authority.plan_collection_mutation_json("message-attachment", "user", "u1", "{\"action\":\"add\",\"actorUserId\":\"\"}").ok)

  // Move, patch targets, work activity, questionnaire, sender repair error branches
  assert_false(@message_authority.plan_message_move_json("move-message", "c1", "{}", "bad").ok)
  assert_false(@message_authority.plan_message_move_json("move-message", "c1", "bad", "{\"messageId\":\"m1\"}").ok)
  assert_false(@message_authority.plan_message_move_json("move-message", "c1", "{}", "{\"messageId\":\"\"}").ok)
  assert_true(@message_authority.plan_document_patch_targets_json("bad").ok)
  assert_false(@message_authority.plan_document_patch_targets_json("[123]").ok)
  assert_false(@message_authority.plan_document_patch_targets_json("[{\"chunkId\":\"\"}]").ok)
  assert_false(@message_authority.plan_work_activity_update_json("xmatrix.activity", false, "{\"kind\":\"work\"}", "bad", "", false).ok)
  assert_eq(@message_authority.extract_questionnaire_route_json("bad", "{}", false), "null")
  assert_eq(@message_authority.extract_questionnaire_route_json("{\"kind\":\"other\"}", "{}", false), "null")
  assert_eq(@message_authority.extract_questionnaire_route_json("{\"kind\":\"xmatrix.questionnaire.v1\"}", "{}", false), "null")

  assert_false(@message_authority.plan_sender_repair_request_json("user", "bad").ok)
  assert_false(@message_authority.plan_sender_repair_request_json("user", "{}").ok)
  assert_false(@message_authority.plan_sender_repair_request_json("user", "{\"identity\":{\"agentId\":\"\"}}").ok)
  assert_false(@message_authority.plan_sender_repair_request_json("user", "{\"identity\":{\"agentId\":\"a\",\"agentName\":\"\"}}").ok)
  assert_false(@message_authority.plan_sender_repair_request_json("user", "{\"identity\":{\"agentId\":\"a\",\"agentName\":\"n\",\"instanceId\":\"\"}}").ok)
  assert_false(@message_authority.plan_sender_repair_request_json("user", "{\"identity\":{\"agentId\":\"a\",\"agentName\":\"n\",\"instanceId\":\"i\",\"channelInstanceId\":\"\"}}").ok)
  assert_false(@message_authority.plan_sender_repair_request_json("user", "{\"identity\":{\"agentId\":\"a\",\"agentName\":\"n\",\"instanceId\":\"i\",\"channelInstanceId\":\"1\",\"userId\":\"\"}}").ok)
  assert_false(@message_authority.plan_sender_repair_request_json("user", "{\"identity\":{\"agentId\":\"agent:u1:a\",\"agentName\":\"n\",\"instanceId\":\"i\",\"channelInstanceId\":\"1\",\"userId\":\"u1\"}}").ok)
  assert_false(@message_authority.plan_sender_repair_request_json("user", "{\"identity\":{\"agentId\":\"agent:u1:a\",\"agentName\":\"n\",\"instanceId\":\"i\",\"channelInstanceId\":\"1\",\"userId\":\"u1\"},\"repairs\":[]}").ok)
  assert_false(@message_authority.plan_sender_repair_request_json("user", "{\"identity\":{\"agentId\":\"agent:u1:a\",\"agentName\":\"n\",\"instanceId\":\"i\",\"channelInstanceId\":\"1\",\"userId\":\"u1\"},\"repairs\":[123]}").ok)
  assert_false(@message_authority.plan_sender_repair_request_json("user", "{\"identity\":{\"agentId\":\"agent:u1:a\",\"agentName\":\"n\",\"instanceId\":\"i\",\"channelInstanceId\":\"1\",\"userId\":\"u1\"},\"repairs\":[{\"messageId\":\"\"}]}").ok)
  assert_false(@message_authority.plan_sender_repair_request_json("user", "{\"identity\":{\"agentId\":\"agent:u1:a\",\"agentName\":\"n\",\"instanceId\":\"i\",\"channelInstanceId\":\"1\",\"userId\":\"u1\"},\"repairs\":[{\"messageId\":\"m1\",\"expectedRecordDigest\":\"\"}]}").ok)
  assert_false(@message_authority.validate_sender_repair_candidate_json("agent", "a", "d", true, "{}", "bad").ok)
  assert_false(@message_authority.validate_sender_repair_candidate_json("agent", "agent:u1:a", "d", true, "{\"agentName\":123}", "{\"agentId\":\"agent:u1:a\",\"agentName\":\"n\",\"instanceId\":\"i\",\"channelInstanceId\":\"1\",\"instanceLabel\":\"n:1\",\"userId\":\"u1\",\"expectedRecordDigest\":\"d\"}").ok)

  // reanchor_and_patch_planning edge branches
  assert_true(@message_authority.plan_document_patch_restore_fields_json("bad", "user", "u1", "", "", "t", false, false).contains("\"senderKind\":\"user\""))
  assert_true(@message_authority.plan_document_patch_restore_fields_json("{\"from\":{\"label\":\"F\"}}", "user", "u1", "", "", "t", false, false).contains("\"label\":\"F\""))
  assert_true(@message_authority.build_recovery_op_conflict_details_json("bad", 1, "c", "r").contains("\"currentEntityVersion\":1"))
  assert_true(@message_authority.build_edit_mutation_envelope_json("bad", "bad", "bad", "sp1", "old").contains("\"fanoutSpaceId\":\"sp1\""))
  assert_eq(@message_authority.extract_batch_tail_agent_message_ids("bad").length(), 0)
  assert_eq(@message_authority.extract_batch_tail_agent_message_ids("[123]").length(), 0)
  assert_false(@message_authority.plan_evaluation_trace_upsert_json("c", "e1", "", "Name").ok)
  assert_false(@message_authority.plan_evaluation_trace_upsert_json("c", "e1", "i1", "").ok)
  let ec_agent = @message_authority.plan_channel_edit_command_context_json(
    "{\"principal\":{\"kind\":\"agent\",\"id\":\"a1\"}}",
    "{\"editedBy\":{\"instanceId\":\"inst-7\"},\"body\":\"x\"}",
    "old",
    false,
    false,
    false,
  )
  assert_true(ec_agent.contains("\"editingAgentInstanceId\":\"inst-7\""))
  assert_true(@message_authority.plan_channel_edit_command_context_json("bad", "bad", "", false, false, false).contains("\"editedBody\":\"\""))
  assert_true(@message_authority.plan_channel_command_meta_sync_json("message-reaction", "bad", false).contains("\"shouldSync\":false"))
  assert_true(@message_authority.plan_channel_command_meta_sync_json("message-reaction", "{}", false).contains("\"shouldSync\":false"))
  assert_true(@message_authority.build_delivery_share_request_json("bad", "u1", false, false, "", "", false, false).contains("\"instances\":false"))
  assert_true(@message_authority.build_fallback_work_payload_json("bad", "bad", "i1").contains("\"xmatrixWorkTargetInstanceId\":\"i1\""))
  assert_true(@message_authority.plan_mark_card_answered_result_json("bad").contains("\"shouldPublish\":false"))
  assert_true(@message_authority.plan_mark_card_answered_result_json("{\"responded\":true}").contains("\"readSequence\":0"))
}

///|
test "edge coverage: channel_delivery_and_work ISO parser, yjs fallbacks, and reducer branches" {
  // Invalid ISO dates hitting every parser guard
  assert_eq(@message_authority.extract_content_authority_json("{}"), "null")
  assert_eq(@message_authority.select_idlest_live_instance_index("bad"), -1)
  let bad_dates = "[{\"id\":\"a\",\"status\":\"idle\",\"lastSeenAt\":\"2026/01/01\",\"connectedAt\":\"2026-01-01T00:00:00Z\"},{\"id\":\"b\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01/01\",\"connectedAt\":\"2026-01-01T00:00:01Z\"},{\"id\":\"c\",\"status\":\"idle\",\"lastSeenAt\":\"2026-13-01\"},{\"id\":\"d\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01-01X00:00\"},{\"id\":\"e\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01-01T00-00\"},{\"id\":\"f\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01-01T00:00:00.Z\"},{\"id\":\"g\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01-01T00:00:00Q\"},{\"id\":\"h\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01-01T00:00:00Zextra\"},{\"id\":\"i\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01-01T99:00:00Z\"},{\"id\":\"j\",\"status\":\"idle\",\"channelInstanceId\":\"01\",\"connectedAt\":\"2026-01-01T00:00:00Z\"},{\"id\":\"k\",\"status\":\"idle\",\"channelInstanceId\":\"1\",\"connectedAt\":\"2026-01-01T00:00:00Z\"},{\"id\":\"l\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01-01T00:00:00.1234Z\"}]"
  assert_eq(@message_authority.select_idlest_live_instance_index(bad_dates), 11)

  // plan_document_work_json & select_resting_wake_plan_json with malformed items
  assert_true(@message_authority.plan_document_work_json(true, false, "targeted_only", "targeted_only", None, "bad", ["i1"]).contains("\"liveIds\":[]"))
  assert_true(@message_authority.plan_document_work_json(true, false, "targeted_only", "targeted_only", None, "[123,{\"id\":\"i2\",\"status\":\"idle\"}]", ["i1"]).contains("\"liveIds\":[]"))
  assert_eq(@message_authority.select_resting_wake_plan_json("bad", false, true, false, ["i1"]), "{\"mode\":\"none\"}")
  assert_eq(@message_authority.select_resting_wake_plan_json("[123]", false, true, false, ["i1"]), "{\"mode\":\"none\"}")

  // Yjs sync context fallback branches
  assert_eq(@message_authority.extract_yjs_edit_sync_context_json("bad", None), "null")
  assert_eq(@message_authority.extract_yjs_edit_sync_context_json("{}", None), "null")
  assert_eq(@message_authority.extract_yjs_edit_sync_context_json("{\"messageId\":\"m1\",\"entityVersion\":1}", None), "null")
  let y1 = @message_authority.extract_yjs_edit_sync_context_json(
    "{\"messageId\":\"m1\",\"entityVersion\":1,\"body\":\"b\",\"editedBy\":{\"label\":\"EB\",\"userId\":\"u-eb\"}}",
    None,
  )
  assert_true(y1.contains("\"authorLabel\":\"EB\""))
  assert_true(y1.contains("\"authorId\":\"u-eb\""))
  let y2 = @message_authority.extract_yjs_edit_sync_context_json(
    "{\"messageId\":\"m1\",\"entityVersion\":1,\"body\":\"b\",\"editedBy\":{},\"from\":{\"label\":\"FL\"}}",
    Some("u-act"),
  )
  assert_true(y2.contains("\"authorLabel\":\"FL\""))
  assert_true(y2.contains("\"authorId\":\"u-act\""))
  let y3 = @message_authority.extract_yjs_edit_sync_context_json(
    "{\"messageId\":\"m1\",\"entityVersion\":1,\"body\":\"b\",\"from\":{\"label\":\"\",\"agentName\":\"\"}}",
    Some(""),
  )
  assert_true(y3.contains("\"authorLabel\":\"external\""))
  let y4 = @message_authority.extract_yjs_edit_sync_context_json(
    "{\"messageId\":\"m1\",\"entityVersion\":1,\"body\":\"b\",\"from\":{}}",
    None,
  )
  assert_true(y4.contains("\"authorLabel\":\"external\""))
  let y5 = @message_authority.extract_yjs_edit_sync_context_json(
    "{\"messageId\":\"m1\",\"entityVersion\":1,\"body\":\"b\"}",
    None,
  )
  assert_true(y5.contains("\"authorLabel\":\"external\""))

  // Broadcast update frames edge branches
  assert_eq(@message_authority.plan_broadcast_update_frames_json("bad", true, FixedArray::make(0, ""), false, FixedArray::make(0, ""), ""), "[]")
  assert_true(@message_authority.plan_broadcast_update_frames_json("[123,{\"messageId\":\"m1\"}]", true, FixedArray::make(0, ""), false, FixedArray::make(0, ""), "").contains("\"wakeAllLiveAgents\":true"))

  // Deliver channel message & reducer edge branches
  let dp_upd = @message_authority.plan_deliver_channel_message_json(
    "{\"deliveryKind\":\"update\",\"channelId\":\"ch1\",\"from\":{\"kind\":\"user\",\"id\":\"u2\"},\"metadata\":{\"k\":1}}",
    "{\"recipientUserIds\":[\"u1\"],\"instanceOwnerUserIds\":[\"u1\"]}",
    "{}",
    false,
    true,
    true,
    None,
  )
  assert_true(dp_upd.contains("\"humans\":[]"))
  assert_true(dp_upd.contains("\"allowFallbackWake\":true"))

  let dp_unchanged = @message_authority.plan_deliver_channel_message_json(
    "{\"body\":\"hi\",\"from\":{\"kind\":\"agent\"}}",
    "{}",
    "",
    true,
    false,
    false,
    None,
  )
  assert_true(dp_unchanged.contains("\"attachOnResponse\":true"))

  let red_edges = @message_authority.reduce_delivery_agent_responses_json(
    "[123,{\"ownerUserId\":\"u1\",\"ok\":true,\"body\":{}},{\"ownerUserId\":\"u1\",\"ok\":true,\"body\":{\"agent\":{\"matched\":1,\"delivered\":1,\"wokenInstanceIds\":[\"i1\",\"i1\",123],\"workDeliveredInstanceIds\":[\"i1\"],\"connectedInstances\":[123,{\"instanceId\":\"i1\",\"status\":\"offline\"},{\"instanceId\":\"i2\",\"status\":\"idle\",\"channelInstanceId\":\"1\",\"connectedAt\":\"2026-01-01T00:00:00Z\"}],\"interruptedInstances\":[123,{\"instanceId\":\"i9\",\"agentName\":\"Codex\"},{\"instanceId\":\"i9\",\"agentName\":\"Codex\"}]}}}]",
    true,
    true,
    true,
    true,
    true,
    Some("i1"),
  )
  assert_true(red_edges.contains("\"targetedDelivered\":true"))

  // resolve_attachment_owner_user_id_json + select_agent_run_work_block_id branches
  assert_false(@message_authority.resolve_attachment_owner_user_id_json("bad").ok)
  assert_true(@message_authority.resolve_attachment_owner_user_id_json("{\"actorUserId\":\"u1\"}").ok)
  assert_true(@message_authority.resolve_attachment_owner_user_id_json("{\"authorityRootUserId\":\"u2\"}").ok)

  assert_eq(
    @message_authority.select_agent_run_work_block_id(
      "[123,{},{\"messageId\":\"m1\",\"senderSnapshot\":{\"instanceId\":\"i1\"},\"body\":\"   \"},{\"messageId\":\"m2\",\"senderInstanceId\":\"i1\",\"body\":\"ok\"}]",
      "i1",
      [false, false, false, false],
    ),
    Some("m2"),
  )
  assert_eq(@message_authority.select_agent_run_work_block_id("bad", "i1", FixedArray::make(0, false)), None)
}
