///|
/// Comprehensive unit tests covering `channel_delivery_and_work.mbt`,
/// `orchestration_planners.mbt`, and channel side-effect planners in
/// `reanchor_and_patch_planning.mbt`.

///|
test "content authority, idlest instance selection with ISO timestamps, and ordinal sorting" {
  assert_true(@message_authority.extract_content_authority_json("{\"contentRevision\":42}").contains("\"contentRevision\":42"))
  assert_eq(@message_authority.extract_content_authority_json("{\"contentRevision\":-1}"), "null")
  assert_eq(@message_authority.extract_content_authority_json("bad"), "null")

  // Idle beats busy; earlier lastSeenAt beats later; earlier connectedAt beats later; numeric ordinal beats lexical; id tie-break
  assert_eq(@message_authority.select_idlest_live_instance_index("[]"), -1)
  assert_eq(
    @message_authority.select_idlest_live_instance_index(
      "[{\"id\":\"b\",\"status\":\"busy\",\"lastSeenAt\":\"2026-01-01T00:00:00Z\"},{\"id\":\"a\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01-01T00:05:00+02:00\"}]",
    ),
    1,
  )
  assert_eq(
    @message_authority.select_idlest_live_instance_index(
      "[{\"id\":\"a\",\"status\":\"online\",\"lastSeenAt\":\"2026-01-01T00:05:00.5Z\",\"channelInstanceId\":\"10\"},{\"id\":\"b\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01-01T00:05:00.500Z\",\"channelInstanceId\":\"2\"}]",
    ),
    1,
  )
  assert_eq(
    @message_authority.select_idlest_live_instance_index(
      "[{\"id\":\"z\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01-01T00:00:00.12-01:00\",\"connectedAt\":\"2026-01-01T00:00:00Z\",\"channelInstanceId\":\"abc\"},{\"id\":\"a\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01-01T00:00:00.12-01:00\",\"connectedAt\":\"2026-01-01T00:00:00Z\",\"channelInstanceId\":\"abc\"}]",
    ),
    1,
  )
  // Invalid timestamps fallback to +Infinity cleanly
  assert_eq(
    @message_authority.select_idlest_live_instance_index(
      "[{\"id\":\"x\",\"status\":\"idle\",\"lastSeenAt\":\"bad-date\"},{\"id\":\"y\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01-01\"}]",
    ),
    1,
  )
}

///|
test "document work planning, resting wake plan, and launchable summon multiset filtering" {
  let instances = "[{\"id\":\"i1\",\"status\":\"idle\"},{\"id\":\"i2\",\"status\":\"offline\",\"rest\":\"sleeping\"},{\"id\":\"i3\",\"status\":\"idle\",\"offlineReason\":\"gone\"},{\"id\":\"i4\",\"status\":\"offline\",\"rest\":\"stopped\"}]"
  let p_all = @message_authority.plan_document_work_json(true, true, "all_eligible", "all_eligible", Some("i1"), instances, FixedArray::make(0, ""))
  assert_true(p_all.contains("\"wakeAllLiveAgents\":true"))
  assert_true(p_all.contains("\"resting\":{\"mode\":\"all\"}"))

  let p_tgt = @message_authority.plan_document_work_json(true, false, "targeted_only", "targeted_only", None, instances, ["i1", "i2", "i1"])
  assert_true(p_tgt.contains("\"mode\":\"targets\""))
  assert_true(p_tgt.contains("\"liveIds\":[\"i1\"]"))
  assert_true(p_tgt.contains("\"resting\":{\"mode\":\"targets\",\"instanceIds\":[\"i2\"]}"))

  let p_none = @message_authority.plan_document_work_json(false, false, "none", "none", None, instances, FixedArray::make(0, ""))
  assert_true(p_none.contains("\"audience\":{\"mode\":\"none\"}"))

  let r_all = @message_authority.select_resting_wake_plan_json(instances, true, false, false, FixedArray::make(0, ""))
  assert_eq(r_all, "{\"mode\":\"all\"}")
  let r_tgt = @message_authority.select_resting_wake_plan_json(instances, false, true, false, ["i2", "i4"])
  assert_true(r_tgt.contains("\"instanceIds\":[\"i2\"]"))
  let r_none = @message_authority.select_resting_wake_plan_json(instances, false, true, false, ["i4"])
  assert_eq(r_none, "{\"mode\":\"none\"}")

  let filtered = @message_authority.filter_launchable_edit_summons(["@codex", "@codex", "@claude"], [" @CODEX "])
  assert_eq(filtered.length(), 2)
  assert_eq(filtered[0], "@codex")
  assert_eq(filtered[1], "@claude")
  assert_eq(@message_authority.filter_launchable_edit_summons(["@codex"], FixedArray::make(0, "")).length(), 1)
}

///|
test "external edit context, yjs sync context, broadcast frames, app fact helpers, and validators" {
  let ext1 = @message_authority.extract_external_edit_route_context_json(
    "{\"actorSnapshot\":{\"agentName\":\"Codex\"},\"principal\":{\"kind\":\"user\",\"id\":\"u1\"}}",
  )
  assert_true(ext1.contains("\"authorLabel\":\"Codex\""))
  assert_true(ext1.contains("\"authorId\":\"u1\""))
  assert_true(@message_authority.extract_external_edit_route_context_json("bad").contains("\"authorLabel\":\"external\""))

  let yjs = @message_authority.extract_yjs_edit_sync_context_json(
    "{\"messageId\":\"m1\",\"entityVersion\":2,\"body\":\"hi\",\"from\":{\"agentName\":\"Codex\",\"userId\":\"u1\"},\"attachments\":[{\"id\":\"a\"}]}",
    None,
  )
  assert_true(yjs.contains("\"authorLabel\":\"Codex\""))
  assert_true(yjs.contains("\"authorId\":\"u1\""))
  assert_true(yjs.contains("\"hasAttachments\":true"))
  assert_eq(@message_authority.extract_yjs_edit_sync_context_json("{\"messageId\":\"m1\"}", None), "null")

  let frames = @message_authority.plan_broadcast_update_frames_json(
    "[{\"messageId\":\"m1\",\"attachments\":[],\"reactions\":[]},{\"messageId\":\"m2\",\"annotations\":[],\"thread\":{}}]",
    false,
    ["i1"],
    true,
    ["i1"],
    "{\"protocolVersion\":1,\"contentRevision\":9}",
  )
  assert_false(frames.contains("attachments"))
  assert_true(frames.contains("\"contentRevision\":9"))
  assert_true(frames.contains("\"wakeSubscriberInstanceIds\":[\"i1\"]"))

  assert_eq(@message_authority.github_fact_attempt_command_id("cmd-1", 0), "cmd-1")
  assert_eq(@message_authority.github_fact_attempt_command_id("cmd-1", 2), "cmd-1:r2")

  assert_eq(@message_authority.plan_app_fact_work_audience_json(false, ["i1"]), "{\"mode\":\"none\"}")
  assert_true(@message_authority.plan_app_fact_work_audience_json(true, [" i1 ", "i1", ""]).contains("\"instanceIds\":[\"i1\"]"))
  assert_eq(@message_authority.plan_app_fact_work_audience_json(true, FixedArray::make(0, "")), "{\"mode\":\"all\"}")

  let af = @message_authority.plan_app_fact_append_fields_json("{\"xmatrixEventCard\":{}}", true, Some(" u1 "), Some(" a1 "))
  assert_true(af.contains("\"xmatrixProvenance\":\"activity\""))
  assert_true(af.contains("\"underMessageId\":\"u1\""))
  assert_true(af.contains("\"afterMessageId\":\"a1\""))

  assert_true(@message_authority.is_committed_work_target_json("{\"mode\":\"none\",\"targetInstanceId\":null}"))
  assert_true(@message_authority.is_committed_work_target_json("{\"mode\":\"live\",\"targetInstanceId\":\"i1\"}"))
  assert_false(@message_authority.is_committed_work_target_json("{\"mode\":\"live\",\"targetInstanceId\":\"\"}"))
  assert_false(@message_authority.is_committed_work_target_json("{\"mode\":\"bypass\"}"))
  assert_true(
    @message_authority.is_live_routing_json("{\"recipientUserIds\":[],\"recipientNotifications\":[],\"instanceOwnerUserIds\":[]}"),
  )
  assert_false(@message_authority.is_live_routing_json("{}"))
}

///|
test "deliver channel message planner, cell response reducer, work block selector, and live delivery" {
  let dplan = @message_authority.plan_deliver_channel_message_json(
    "{\"channelId\":\"ch1\",\"body\":\"hi\",\"from\":{\"kind\":\"user\",\"userId\":\"u1\"},\"metadata\":{\"k\":1}}",
    "{\"recipientUserIds\":[\"u1\"],\"instanceOwnerUserIds\":[\"u1\"],\"workTarget\":{\"mode\":\"live\",\"targetInstanceId\":\"i1\"}}",
    "{\"k\":1}",
    false,
    false,
    false,
    Some("i1"),
  )
  assert_true(dplan.contains("\"allowFallbackWake\":true"))
  assert_true(dplan.contains("\"needsOpenQuestions\":true"))
  assert_true(dplan.contains("\"xmatrixWorkTargetInstanceId\":\"i1\""))

  let reduced = @message_authority.reduce_delivery_agent_responses_json(
    "[{\"ownerUserId\":\"u1\",\"ok\":true,\"body\":{\"agent\":{\"matched\":0,\"delivered\":0,\"wokenInstanceIds\":[],\"workDeliveredInstanceIds\":[],\"connectedInstances\":[{\"instanceId\":\"i2\",\"status\":\"idle\",\"lastSeenAt\":\"2026-01-01T00:00:00Z\"},{\"instanceId\":\"i3\",\"status\":\"busy\",\"lastSeenAt\":\"2026-01-01T00:00:00Z\"}],\"interruptedInstances\":[{\"instanceId\":\"i9\",\"agentName\":\"Codex\",\"channelInstanceId\":\"1\"}]}}},{\"ownerUserId\":\"u2\",\"ok\":false}]",
    true,
    true,
    true,
    false,
    true,
    Some("i2"),
  )
  assert_true(reduced.contains("\"zeroWorkDelivered\":true"))
  assert_true(reduced.contains("\"fallbackCandidate\""))
  assert_true(reduced.contains("\"id\":\"i2\""))
  assert_true(reduced.contains("\"agentName\":\"Codex\""))

  // Verified empty receipt for targeted delivery
  let verified = @message_authority.reduce_delivery_agent_responses_json(
    "[{\"ownerUserId\":\"u1\",\"ok\":true,\"body\":{\"agent\":{\"matched\":0,\"delivered\":0}}}]",
    true,
    false,
    false,
    false,
    false,
    Some("i1"),
  )
  assert_true(verified.contains("\"receiptVerified\":true"))
  assert_true(verified.contains("\"targetedDelivered\":false"))

  assert_true(@message_authority.parse_space_attention_subject_json("user:u1").contains("\"kind\":\"user\""))
  assert_true(@message_authority.parse_space_attention_subject_json("agent:a1").contains("\"kind\":\"agent\""))
  assert_eq(@message_authority.parse_space_attention_subject_json("bad"), "null")

  assert_true(@message_authority.resolve_attachment_owner_user_id_json("{\"senderSnapshot\":{\"userId\":\"u1\"}}").ok)
  assert_false(@message_authority.resolve_attachment_owner_user_id_json("{}").ok)

  let chosen = @message_authority.select_agent_run_work_block_id(
    "[{\"messageId\":\"m1\",\"from\":{\"instanceId\":\"i1\"},\"body\":\"real work\"},{\"messageId\":\"m2\",\"from\":{\"instanceId\":\"i1\"},\"body\":\"@github:list\"},{\"messageId\":\"m3\",\"from\":{\"instanceId\":\"i1\"},\"messageKind\":\"xmatrix.activity\",\"body\":\"act\"},{\"messageId\":\"m4\",\"from\":{\"instanceId\":\"i1\"},\"body\":\"sys\",\"messageResidual\":{\"appMetadata\":{\"xmatrixProvenance\":\"system_fact\"}}},{\"messageId\":\"m5\",\"from\":{\"instanceId\":\"i1\"},\"body\":\"rec\",\"recalledAt\":\"2026-01-01T00:00:00Z\"}]",
    "i1",
    [false, true, false, false, false],
  )
  assert_eq(chosen, Some("m1"))
  assert_eq(@message_authority.select_agent_run_work_block_id("[]", "", FixedArray::make(0, false)), None)

  let lplan = @message_authority.plan_channel_live_delivery_json(
    "{\"messageId\":\"m1\",\"containerKind\":\"channel\"}",
    "[{\"userId\":\"u1\"}]",
    false,
    true,
  )
  assert_true(lplan.contains("\"shouldPush\":true"))
  assert_true(lplan.contains("\"canRecordInterrupt\":true"))

  let lskip = @message_authority.plan_channel_live_delivery_json("{\"containerKind\":\"page\"}", "[]", false, true)
  assert_true(lskip.contains("\"skipDelivery\":true"))

  assert_true(@message_authority.build_card_answered_command_id("ch1", "u1", "uuid").contains("product:acknowledge-message:ch1:u1:responded:uuid"))
}

///|
test "orchestration planners and channel command/move/share/fallback helpers" {
  assert_eq(@message_authority.classify_app_fact_append_error(false, "x", true, 0), "rethrow")
  assert_eq(@message_authority.classify_app_fact_append_error(true, "invalid_position_target", true, 0), "fallback_tail")
  assert_eq(@message_authority.classify_app_fact_append_error(true, "message_exists", false, 0), "retry")
  assert_eq(@message_authority.classify_app_fact_append_error(true, "message_exists", false, 1), "rethrow")

  assert_eq(@message_authority.plan_app_fact_about_schedule_kind(false, true, true, "edited", false, 0), "none")
  assert_eq(@message_authority.plan_app_fact_about_schedule_kind(true, true, true, "edited", false, 0), "edit")
  assert_eq(@message_authority.plan_app_fact_about_schedule_kind(true, false, false, "appended", true, 1), "first_message")
  assert_eq(@message_authority.plan_app_fact_about_schedule_kind(true, false, false, "appended", true, 3), "new_message")
  assert_eq(@message_authority.plan_app_fact_about_schedule_kind(true, false, false, "appended", false, 0), "none")

  let init_del = @message_authority.build_app_fact_initial_delivery_payload_json(
    "ch1",
    "m1",
    "body",
    "{\"sequence\":2,\"committedAt\":\"2026-01-01T00:00:00Z\",\"position\":\"a0\",\"afterMessageId\":\"m0\"}",
    "{\"entityVersion\":1}",
    "{\"label\":\"GitHub\"}",
    "{\"k\":1}",
    "{\"wakeAllLiveAgents\":true}",
    "2026-01-01T00:00:00Z",
  )
  assert_true(init_del.contains("\"sequence\":2"))
  assert_eq(@message_authority.build_app_fact_initial_delivery_payload_json("ch1", "m1", "b", "{\"sequence\":0}", "", "", "", "", ""), "null")

  let post_eff = @message_authority.plan_document_patch_post_effects_json(
    "ch1",
    "[{\"previousBody\":\"old\",\"message\":{\"messageId\":\"m1\",\"sequence\":1,\"entityVersion\":2,\"body\":\"new\",\"editedAt\":\"2026-01-01T00:00:00Z\"}}]",
    "[{\"messageId\":\"m2\"}]",
    [true],
    "{\"m1\":2}",
    Some("u1"),
    "2026-01-01T00:00:00Z",
  )
  assert_true(post_eff.contains("\"substantivePatchEdit\":\"first_message_edit\""))
  assert_true(post_eff.contains("\"wokenInstanceCount\":2"))
  assert_true(post_eff.contains("\"closeBlockIds\":[\"m2\"]"))

  let wt = @message_authority.build_prepare_append_work_target_json("hi", "agent", "ag1", None, Some("m0"))
  assert_true(wt.contains("\"senderInstanceId\":\"ag1\""))
  let wt2 = @message_authority.build_prepare_append_work_target_json("hi", "agent", "ag1", Some("inst-9"), None)
  assert_true(wt2.contains("\"senderInstanceId\":\"inst-9\""))

  assert_true(@message_authority.should_retry_message_mutation_conflict(false, true, "message_version_conflict", 0, 5))
  assert_false(@message_authority.should_retry_message_mutation_conflict(true, true, "message_version_conflict", 0, 5))

  assert_eq(@message_authority.classify_append_coordination_error_code(true, "c", true, "E"), "c")
  assert_eq(@message_authority.classify_append_coordination_error_code(false, "", true, "TypeError"), "TypeError")
  assert_eq(@message_authority.classify_append_coordination_error_code(false, "", false, ""), "unknown")

  let fan = @message_authority.plan_block_placement_fanout_json(
    true,
    Some("sp1"),
    "{\"messageId\":\"m1\",\"entityVersion\":2,\"body\":\"b\"}",
    None,
    Some("2026-01-01T00:00:00Z"),
    "2026-01-01T00:00:01Z",
  )
  assert_true(fan.contains("\"blockId\":\"m1\""))
  assert_eq(@message_authority.plan_block_placement_fanout_json(false, Some("sp1"), "{}", None, None, ""), "null")

  let er = @message_authority.plan_external_edit_route_decision_json(
    "edit-message", true, true, "direct_pg", true, false, true, None, Some("base"),
  )
  assert_true(er.contains("\"shouldRoute\":true"))
  assert_true(er.contains("\"routedPrevBody\":\"base\""))

  let tw = @message_authority.build_targeted_agent_work_payload_json(
    "ch1", "m1", 3.0, "hi", "{\"label\":\"Dan\"}", "2026-01-01T00:00:00Z", "i1", "{\"k\":1}",
  )
  assert_true(tw.contains("\"wakeOnlyTargetedSubscribers\":true"))

  let ec = @message_authority.plan_channel_edit_command_context_json(
    "{\"principal\":{\"kind\":\"user\",\"id\":\"u1\"},\"skipYjsSync\":true}",
    "{\"messageId\":\"m1\",\"entityVersion\":2,\"sequence\":1,\"body\":\"new\"}",
    "old",
    true,
    true,
    false,
  )
  assert_true(ec.contains("\"shouldResolvePresence\":true"))

  let ms = @message_authority.plan_channel_command_meta_sync_json("message-attachment", "{\"messageId\":\"m1\",\"entityVersion\":2,\"attachments\":[{}]}", false)
  assert_true(ms.contains("\"hasAttachments\":true"))
  assert_true(@message_authority.plan_channel_command_meta_sync_json("edit-message", "{}", false).contains("\"shouldSync\":false"))

  let mu = @message_authority.plan_channel_move_updates_json("{\"messageId\":\"m1\",\"entityVersion\":2}", "[{\"messageId\":\"m2\",\"entityVersion\":3}]")
  assert_true(mu.contains("\"blockId\":\"m2\""))

  let sr = @message_authority.build_delivery_share_request_json(
    "{\"body\":\"hi\"}", "u1", true, true, "{\"userId\":\"u1\"}", "{\"i1\":[]}", true, true,
  )
  assert_true(sr.contains("\"openQuestionsByInstance\""))
  assert_true(sr.contains("\"reportLiveDeliveryInventory\":true"))

  let fb = @message_authority.build_fallback_work_payload_json("{\"deliveryKind\":\"update\",\"body\":\"hi\"}", "{\"k\":1}", "i7")
  assert_false(fb.contains("deliveryKind"))
  assert_true(fb.contains("\"xmatrixWorkTargetInstanceId\":\"i7\""))

  assert_true(@message_authority.plan_mark_card_answered_result_json("{\"responded\":true,\"ackedSequence\":5,\"attention\":{\"unread\":0}}").contains("\"shouldPublish\":true"))
  assert_true(@message_authority.plan_mark_card_answered_result_json("{\"responded\":false}").contains("\"shouldPublish\":false"))
}
