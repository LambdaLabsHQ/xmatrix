///|
fn wrap_v(json_body : String) -> String {
  "{\"v\":" + json_body + "}"
}

// ===========================================================================
// 1. problem_catalog.mbt
// ===========================================================================

///|
test "problem_catalog tables and template interpolation" {
  assert_true(@collab_routing.problem_handoff_refusals().length() == 16)
  assert_true(@collab_routing.problem_reborn_refusals().length() == 6)
  assert_true(@collab_routing.problem_startup_failures().length() == 12)
  assert_true(@collab_routing.problem_launch_rejection_causes_zh().length() > 70)
  assert_true(@collab_routing.problem_wake_extra_causes().length() == 5)
  assert_true(@collab_routing.problem_permanent_wake_refusal_codes().length() == 15)
  assert_true(@collab_routing.problem_reborn_failure_causes_zh().length() == 16)
  assert_true(@collab_routing.problem_routing_failure_causes().length() == 11)

  assert_eq(
    @collab_routing.problem_fill_template(
      "{source} -> {successor} ({missing}) {123} {unclosed",
      ["source", "successor"],
      ["@a:1", "@b"],
    ),
    "@a:1 -> @b ({missing}) {123} {unclosed",
  )
  assert_eq(
    @collab_routing.problem_fill_template("{x}", ["x", "y"], ["ok"]),
    "ok",
  )
}

///|
test "problem_catalog lifecycle refusals and legacy note code parsing" {
  assert_eq(@collab_routing.problem_lifecycle_refusal_row_key("handoff", "no_machine"), "no_machine")
  assert_eq(
    @collab_routing.problem_lifecycle_refusal_row_key("handoff", "registration_not_found"),
    "no_machine",
  )
  assert_eq(
    @collab_routing.problem_lifecycle_refusal_row_key("handoff", "registration_harness_unavailable"),
    "no_machine",
  )
  assert_eq(
    @collab_routing.problem_lifecycle_refusal_row_key("handoff", "registration_machine_unavailable"),
    "no_machine",
  )
  assert_eq(
    @collab_routing.problem_lifecycle_refusal_row_key("handoff", "registration_model_unavailable"),
    "launch_failed",
  )
  assert_eq(
    @collab_routing.problem_lifecycle_refusal_row_key("handoff", "registration_handoff_failed"),
    "registration_handoff_failed",
  )
  assert_eq(
    @collab_routing.problem_lifecycle_refusal_row_key("handoff", "brand_new_code"),
    "registration_handoff_failed",
  )
  assert_eq(
    @collab_routing.problem_lifecycle_refusal_row_key("reborn", "registration_daemon_offline"),
    "registration_daemon_offline",
  )
  assert_eq(
    @collab_routing.problem_lifecycle_refusal_row_key("reborn", "unknown_reborn"),
    "registration_reborn_failed",
  )

  assert_eq(@collab_routing.problem_other_handoff("@a:1", Some("@auto")), "@a:1:handoff:@<agent>")
  assert_eq(@collab_routing.problem_other_handoff("@a:1", Some(" @AUTO ")), "@a:1:handoff:@<agent>")
  assert_eq(@collab_routing.problem_other_handoff("@a:1", Some("@claude")), "@a:1:handoff:@auto")
  assert_eq(@collab_routing.problem_other_handoff("@a:1", None), "@a:1:handoff:@auto")

  let w_en = @collab_routing.problem_lifecycle_refusal_words("handoff", "registration_quota_exhausted", "en", "@claude:1", None)
  assert_true(w_en.title.contains("the new Agent"))
  let w_zh = @collab_routing.problem_lifecycle_refusal_words("handoff", "registration_quota_exhausted", "zh", "@claude:1", None)
  assert_true(w_zh.title.contains("新的 Agent"))
  let r_en = @collab_routing.problem_lifecycle_refusal_words("reborn", "registration_daemon_offline", "en", "@codex:2", Some("@codex"))
  assert_true(r_en.title.contains("@codex:2"))

  assert_eq(@collab_routing.problem_lifecycle_refusal_code(Some("my_code"), "ignored"), Some("my_code"))
  assert_eq(@collab_routing.problem_lifecycle_refusal_code(Some(""), "xMatrix could not hand off @a:1 to @b (registration_quota_exhausted)."), Some("registration_quota_exhausted"))
  assert_eq(@collab_routing.problem_lifecycle_refusal_code(None, "xMatrix could not hand off @a:1 to @b\n (registration_quota_exhausted)."), None)
  assert_eq(@collab_routing.problem_lifecycle_refusal_code(None, "Reborn failed [registration_daemon_offline] for @codex:2."), Some("registration_daemon_offline"))
  assert_eq(@collab_routing.problem_lifecycle_refusal_code(None, "Reborn failed [BAD] for @codex:2."), None)
  assert_eq(@collab_routing.problem_lifecycle_refusal_code(None, "xMatrix could not find @codex:2 to reborn."), Some("lifecycle_source_not_found"))
  assert_eq(@collab_routing.problem_lifecycle_refusal_code(None, "xMatrix could not find @codex:2 to hand off."), Some("lifecycle_source_not_found"))
  assert_eq(@collab_routing.problem_lifecycle_refusal_code(None, "xMatrix refused an invalid handoff source for @codex:2."), Some("lifecycle_source_invalid"))
  assert_eq(@collab_routing.problem_lifecycle_refusal_code(None, "xMatrix refused an invalid reborn target for @codex:2."), Some("lifecycle_source_invalid"))
  assert_eq(@collab_routing.problem_lifecycle_refusal_code(None, "unrelated sentence (foo_bar)."), None)
}

///|
test "problem_catalog startup, launch rejection, stored reason, and generic causes" {
  let sf_en = @collab_routing.problem_startup_failure_words("machine_disk_full", "en", "@codex", Some("  mac-mini "))
  assert_eq(sf_en.title, "mac-mini is out of disk space")
  let sf_zh = @collab_routing.problem_startup_failure_words("unknown_code", "zh", "@codex", None)
  assert_true(sf_zh.title.contains("那台电脑"))
  let sf_en_def = @collab_routing.problem_startup_failure_words("unknown_code", "en", "@codex", Some("  "))
  assert_true(sf_en_def.title.contains("its computer"))

  assert_true(@collab_routing.problem_launch_rejection_cause_zh("registration_disabled") is Some(_))
  assert_eq(@collab_routing.problem_launch_rejection_cause_zh("nonexistent_code"), None)

  let lw_dedicated = @collab_routing.problem_launch_rejection_words("registration_launch_changed", "zh", None)
  assert_eq(lw_dedicated.title, "这次召唤的配置和正在启动的那次不一致")
  let lw_fallback_en = @collab_routing.problem_launch_rejection_words("unknown_rej", "en", Some("Something failed.  "))
  assert_eq(lw_fallback_en.title, "Something failed")
  assert_eq(lw_fallback_en.explanation, "So no Agent was started.")
  let lw_fallback_none_en = @collab_routing.problem_launch_rejection_words("unknown_rej", "en", None)
  assert_eq(lw_fallback_none_en.title, "Couldn't start this Agent")
  let lw_fallback_none_zh = @collab_routing.problem_launch_rejection_words("unknown_rej", "zh", None)
  assert_eq(lw_fallback_none_zh.title, "没法启动这个 Agent")
  let lw_no_period = @collab_routing.problem_launch_rejection_words("unknown_rej", "zh", Some("原因没有句点"))
  assert_eq(lw_no_period.title, "原因没有句点")

  let p_empty = @collab_routing.problem_parse_stored_failure_reason("   ")
  assert_eq(p_empty.code, "")
  assert_false(p_empty.hasColonDetail)
  let p_bare = @collab_routing.problem_parse_stored_failure_reason("ECONNREFUSED")
  assert_eq(p_bare.code, "ECONNREFUSED")
  assert_true(p_bare.isUpperCode)
  assert_true(p_bare.allTokenChars)
  assert_false(p_bare.hasSeparator)
  let p_detail = @collab_routing.problem_parse_stored_failure_reason("reborn_spawn_failed: slot reclaimed")
  assert_eq(p_detail.code, "reborn_spawn_failed")
  assert_eq(p_detail.detail, Some("slot reclaimed"))
  assert_true(p_detail.hasColonDetail)
  assert_true(p_detail.hasSeparator)
  let p_empty_detail = @collab_routing.problem_parse_stored_failure_reason("aborted:   ")
  assert_eq(p_empty_detail.code, "aborted")
  assert_eq(p_empty_detail.detail, None)
  assert_true(p_empty_detail.isLowerWord)
  let p_short = @collab_routing.problem_parse_stored_failure_reason("x")
  assert_false(p_short.allTokenChars)
  assert_false(p_short.isUpperCode)
  assert_false(p_short.isLowerWord)
  let p_bad_chars = @collab_routing.problem_parse_stored_failure_reason("123_abc")
  assert_false(p_bad_chars.allTokenChars)
  let p_bad_sym = @collab_routing.problem_parse_stored_failure_reason("abc$def")
  assert_false(p_bad_sym.allTokenChars)
  let p_bad_up = @collab_routing.problem_parse_stored_failure_reason("AB_CD")
  assert_false(p_bad_up.isUpperCode)
  let p_bad_low = @collab_routing.problem_parse_stored_failure_reason("ab_cd")
  assert_false(p_bad_low.isLowerWord)

  assert_true(@collab_routing.problem_wake_extra_cause("instance_not_found", "en") is Some(_))
  assert_true(@collab_routing.problem_wake_extra_cause("instance_not_found", "zh") is Some(_))
  assert_eq(@collab_routing.problem_wake_extra_cause("missing", "en"), None)
  assert_true(@collab_routing.problem_startup_cause("harness_missing", "en") is Some(_))
  assert_true(@collab_routing.problem_startup_cause("harness_missing", "zh") is Some(_))
  assert_eq(@collab_routing.problem_startup_cause("missing", "en"), None)
  assert_true(@collab_routing.problem_reborn_cause_zh("reborn_failed") is Some(_))
  assert_eq(@collab_routing.problem_reborn_cause_zh("missing"), None)
  assert_true(@collab_routing.problem_routing_cause("timeout", "en") is Some(_))
  assert_true(@collab_routing.problem_routing_cause("timeout", "zh") is Some(_))
  assert_eq(@collab_routing.problem_routing_cause("missing", "en"), None)

  assert_true(@collab_routing.problem_generic_cause("launch", "en").length() > 0)
  assert_true(@collab_routing.problem_generic_cause("launch", "zh").length() > 0)
  assert_true(@collab_routing.problem_generic_cause("reborn", "en").length() > 0)
  assert_true(@collab_routing.problem_generic_cause("reborn", "zh").length() > 0)
  assert_true(@collab_routing.problem_generic_cause("routing", "en").length() > 0)
  assert_true(@collab_routing.problem_generic_cause("routing", "zh").length() > 0)
  assert_true(@collab_routing.problem_generic_cause("routing_unrecorded", "en").length() > 0)
  assert_true(@collab_routing.problem_generic_cause("routing_unrecorded", "zh").length() > 0)
  assert_true(@collab_routing.problem_generic_cause("wake", "en").length() > 0)
  assert_true(@collab_routing.problem_generic_cause("wake", "zh").length() > 0)
}

// ===========================================================================
// 2. channel_activity.mbt
// ===========================================================================

///|
test "channel_activity classification, wake specs, and metadata helpers" {
  assert_eq(@collab_routing.activity_harness_program_id("card-1"), "norn-harness:card-1")
  let long_id = String::make(250, 'a')
  assert_eq(@collab_routing.activity_harness_program_id(long_id).length(), 240)

  assert_eq(@collab_routing.activity_resolve_message_kind(Some("x"), true, false), Some("xmatrix.activity"))
  assert_eq(@collab_routing.activity_resolve_message_kind(Some("x"), false, true), Some("xmatrix.quiet"))
  assert_eq(@collab_routing.activity_resolve_message_kind(Some("x"), false, false), Some("x"))
  assert_eq(@collab_routing.activity_resolve_message_kind(None, false, false), None)

  assert_false(@collab_routing.activity_is_agent_instruction_json(wrap_v("null"), false))
  assert_true(@collab_routing.activity_is_agent_instruction_json(wrap_v("{}"), true))
  assert_true(@collab_routing.activity_is_agent_instruction_json(wrap_v("{\"xmatrixCollaboratorGoalSync\":true}"), false))
  assert_true(@collab_routing.activity_is_agent_instruction_json(wrap_v("{\"xmatrixProvenance\":\"system_fact\",\"xmatrixConnectorReceiptWake\":{}}"), false))
  assert_true(@collab_routing.activity_is_agent_instruction_json(wrap_v("{\"xmatrixProvenance\":\"system_fact\",\"xmatrixDocumentCommentWake\":{}}"), false))
  assert_true(@collab_routing.activity_is_agent_instruction_json(wrap_v("{\"xmatrixQuiet\":true,\"xmatrixSettingsReady\":{}}"), false))
  assert_false(@collab_routing.activity_is_agent_instruction_json(wrap_v("{\"xmatrixSwitchContinuation\":{}}"), false))
  assert_true(@collab_routing.activity_is_agent_instruction_json(wrap_v("{\"xmatrixSystemNotice\":true,\"xmatrixSwitchContinuation\":{}}"), false))
  assert_true(@collab_routing.activity_is_agent_instruction_json(wrap_v("{\"xmatrixSystemNotice\":true,\"xmatrixPageCoWrite\":{}}"), false))
  assert_true(@collab_routing.activity_is_agent_instruction_json(wrap_v("{\"xmatrixSystemNotice\":true,\"xmatrixNornEndWake\":{}}"), false))
  assert_true(@collab_routing.activity_is_agent_instruction_json(wrap_v("{\"xmatrixSystemNotice\":true,\"xmatrixTurnRetry\":{\"state\":\"issued\",\"version\":1}}"), false))
  assert_false(@collab_routing.activity_is_agent_instruction_json(wrap_v("{\"xmatrixSystemNotice\":true,\"xmatrixTurnRetry\":{\"state\":\"done\",\"version\":1}}"), false))

  assert_true(@collab_routing.activity_is_settled_system_transition_json(wrap_v("{\"messageId\":\"norn-end:1\",\"body\":\"ok The program finished:   Answered(yes)\"}")))
  assert_false(@collab_routing.activity_is_settled_system_transition_json(wrap_v("{\"messageId\":\"norn-end:1\",\"body\":\"xThe program finished: Answered(yes)\"}")))
  assert_false(@collab_routing.activity_is_settled_system_transition_json(wrap_v("{\"messageId\":\"norn-end:1\",\"body\":\"short\"}")))
  assert_false(@collab_routing.activity_is_settled_system_transition_json(wrap_v("null")))
  assert_false(@collab_routing.activity_is_settled_system_transition_json(wrap_v("{\"metadata\":{}}")))
  assert_true(@collab_routing.activity_is_settled_system_transition_json(wrap_v("{\"metadata\":{\"xmatrixSystemNotice\":true,\"source\":\"machine_stop_result\",\"stopOutcome\":\"completed\",\"stopCause\":\"\"}}")))
  assert_false(@collab_routing.activity_is_settled_system_transition_json(wrap_v("{\"metadata\":{\"xmatrixSystemNotice\":true,\"source\":\"machine_stop_result\",\"stopOutcome\":\"completed\",\"stopCause\":\"oom\"}}")))
  assert_true(@collab_routing.activity_is_settled_system_transition_json(wrap_v("{\"messageId\":\"settings-ready:1\",\"metadata\":{\"xmatrixSystemNotice\":true}}")))
  assert_true(@collab_routing.activity_is_settled_system_transition_json(wrap_v("{\"metadata\":{\"xmatrixSystemNotice\":true,\"kind\":\"xmatrix.questionnaire.withdrawn\"}}")))
  assert_true(@collab_routing.activity_is_settled_system_transition_json(wrap_v("{\"metadata\":{\"xmatrixSystemNotice\":true,\"xmatrixStallRecoveredAt\":\"2026-01-01T00:00:00Z\"}}")))

  assert_eq(@collab_routing.activity_classify_record_surface(true, false, false, false, false, false), "agent_inbox_wake")
  assert_eq(@collab_routing.activity_classify_record_surface(false, true, false, false, false, false), "agent_inbox_wake")
  assert_eq(@collab_routing.activity_classify_record_surface(false, false, false, true, false, false), "settled_transition")
  assert_eq(@collab_routing.activity_classify_record_surface(false, false, false, false, false, true), "execution_activity")
  assert_eq(@collab_routing.activity_classify_record_surface(false, false, false, false, false, false), "document_block")

  assert_true(@collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("{}"), false) is None)
  assert_true(@collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("{\"metadata\":{\"kind\":\"xmatrix.questionnaire_answer.v1\"}}"), true) is None)
  let sw = @collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("{\"replyToMessageId\":\"r1\",\"metadata\":{\"xmatrixSwitchContinuation\":{\"instanceId\":\"i1\"},\"sourceMessageId\":\"s1\"}}"), true)
  assert_eq(sw.map(fn(x) { x.wakeKind }), Some("switch-continuation"))
  let rt = @collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("{\"replyToMessageId\":\"r1\",\"metadata\":{\"xmatrixTurnRetry\":{\"instanceId\":\"i2\"}}}"), true)
  assert_eq(rt.map(fn(x) { x.wakeKind }), Some("capacity-retry"))
  let pcw = @collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("{\"replyToMessageId\":\"r1\",\"metadata\":{\"xmatrixPageCoWrite\":{},\"xmatrixRequesterInstanceId\":\"i3\"}}"), true)
  assert_eq(pcw.map(fn(x) { x.wakeKind }), Some("page-co-write"))
  let nw = @collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("{\"replyToMessageId\":\"r1\",\"metadata\":{\"xmatrixNornEndWake\":{},\"xmatrixOnlyInstanceId\":\"i4\"}}"), true)
  assert_eq(nw.map(fn(x) { x.wakeKind }), Some("norn-end-wake"))
  let cr = @collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("{\"replyToMessageId\":\"r1\",\"metadata\":{\"xmatrixConnectorReceiptWake\":{\"commandMessageId\":\"c1\"},\"xmatrixConnectorRequesterInstanceId\":\"i5\"}}"), true)
  assert_eq(cr.map(fn(x) { x.wakeKind }), Some("connector-receipt-wake"))
  let sr = @collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("{\"replyToMessageId\":\"r1\",\"metadata\":{\"xmatrixSettingsReady\":{\"cardMessageId\":\"card1\"},\"xmatrixRequesterInstanceId\":\"i6\"}}"), true)
  assert_eq(sr.map(fn(x) { x.wakeKind }), Some("settings-ready"))
  let dc = @collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("{\"replyToMessageId\":\"r1\",\"metadata\":{\"xmatrixDocumentCommentWake\":{\"targetInstanceId\":\"i7\",\"anchorBlockId\":\"b1\"}}}"), true)
  assert_eq(dc.map(fn(x) { x.wakeKind }), Some("document-comment"))
  let gs = @collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("{\"replyToMessageId\":\"r1\",\"metadata\":{\"xmatrixCollaboratorGoalSync\":true,\"xmatrixRequesterInstanceId\":\"i8\"}}"), true)
  assert_eq(gs.map(fn(x) { x.wakeKind }), Some("collaborator-goal-sync"))
  assert_true(@collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("{\"metadata\":{}}"), true) is None)

  assert_true(@collab_routing.activity_is_reserved_metadata_key("xmatrixProvenance"))
  assert_true(@collab_routing.activity_is_reserved_metadata_key("XmatrixFoo"))
  assert_true(@collab_routing.activity_is_reserved_metadata_key("crossChannelReply"))
  assert_true(@collab_routing.activity_is_reserved_metadata_key("appMentions"))
  assert_true(@collab_routing.activity_is_reserved_metadata_key("nornRequest"))
  assert_false(@collab_routing.activity_is_reserved_metadata_key("short"))
  assert_false(@collab_routing.activity_is_reserved_metadata_key("normalKey"))
}

///|
test "channel_activity normalize, line formatting, and command result merging" {
  assert_true(@collab_routing.activity_is_bounded_multi_line_diff("@@ -1 +1 @@\n+\tok", 100))
  assert_false(@collab_routing.activity_is_bounded_multi_line_diff("   \n\t ", 100))
  assert_false(@collab_routing.activity_is_bounded_multi_line_diff("a\rb", 100))
  assert_false(@collab_routing.activity_is_bounded_multi_line_diff("abcdef", 3))

  assert_eq(@collab_routing.activity_normalize_json(wrap_v("null")).errorReason, "activity")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"plan\"}")).errorReason, "plan_retired")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"other\"}")).errorReason, "kind")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"pull_request\",\"url\":\"https://gitlab.com/a/b/pull/1\"}")).errorReason, "pull_request_url")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"pull_request\",\"url\":\"https://github.com/a/b/pull/1\",\"extra\":1}")).errorReason, "pull_request_fields")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"pull_request\",\"url\":\"https://github.com/a/b/pull/1\",\"number\":2}")).errorReason, "pull_request_mismatch")
  let pr_ok = @collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"pull_request\",\"url\":\"https://github.com/Owner-1/Repo.2_a/pull/42\"}"))
  assert_true(pr_ok.ok)
  assert_eq(@collab_routing.activity_format_line_json(wrap_v(pr_ok.valueJson)), "↗ Opened pull request Owner-1/Repo.2_a#42")

  let work_ok = @collab_routing.activity_normalize_json(
    wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T18:00:00.123456789Z\",\"endedAt\":\"2026-12-01T18:02:00.123456789+00:00\",\"inProgress\":true,\"evaluationId\":\"ev1\",\"turnId\":\"t1\",\"subjectBlockId\":\"b1\",\"steps\":[{\"tool\":\"Edit\",\"detail\":\"a.ts\",\"diff\":\"+x\",\"at\":\"2026-12-01T18:00:05Z\"},{\"tool\":\"Edit\",\"detail\":\"a.ts\",\"diff\":\"+y\",\"at\":\"2026-12-01T18:00:10Z\"},{\"tool\":\"Edit\",\"diff\":\"+z\",\"at\":\"2026-12-01T18:00:15Z\"}]}"),
  )
  assert_true(work_ok.ok)
  assert_eq(work_ok.diffStepLens.length(), 3)
  assert_eq(@collab_routing.activity_format_line_json(wrap_v(work_ok.valueJson)), "Worked for 2m · 3 actions · 2 files")

  let work_zero = @collab_routing.activity_normalize_json(
    wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T18:00:00Z\",\"endedAt\":\"2026-12-01T18:00:00Z\",\"steps\":[]}"),
  )
  assert_true(work_zero.ok)
  assert_eq(@collab_routing.activity_format_line_json(wrap_v(work_zero.valueJson)), "Worked for 1s")

  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T18:00:10Z\",\"endedAt\":\"2026-12-01T18:00:00Z\",\"steps\":[]}")).errorReason, "work_timestamps")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T18:00:00Z\",\"endedAt\":\"2026-12-01T18:00:01Z\",\"inProgress\":false,\"steps\":[]}")).errorReason, "work_in_progress")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T18:00:00Z\",\"endedAt\":\"2026-12-01T18:00:01Z\",\"evaluationId\":\" bad \",\"steps\":[]}")).errorReason, "work_evaluation_id")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T18:00:00Z\",\"endedAt\":\"2026-12-01T18:00:01Z\",\"turnId\":\"\\n\",\"steps\":[]}")).errorReason, "work_turn_id")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T18:00:00Z\",\"endedAt\":\"2026-12-01T18:00:01Z\",\"subjectBlockId\":\"\",\"steps\":[]}")).errorReason, "work_subject_block_id")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T18:00:00Z\",\"endedAt\":\"2026-12-01T18:00:01Z\",\"steps\":[{\"tool\":\"Edit\",\"at\":\"bad\"}]}")).errorReason, "work_step_at")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T18:00:00Z\",\"endedAt\":\"2026-12-01T18:00:01Z\",\"steps\":[{\"tool\":\"Edit\",\"detail\":\"a\\nb\",\"at\":\"2026-12-01T18:00:00Z\"}]}")).errorReason, "work_step_detail")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T18:00:00Z\",\"endedAt\":\"2026-12-01T18:00:01Z\",\"steps\":[{\"tool\":\"Edit\",\"diff\":\"a\\rb\",\"at\":\"2026-12-01T18:00:00Z\"}]}")).errorReason, "work_step_diff")

  let hex64 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  let payload = "{\"problem\":{\"count\":2,\"references\":[\"r1\"],\"retryId\":\"" + hex64 + "\"},\"controls\":[{\"status\":\"ok\"}],\"note\":{\"at\":\"2026-12-01T18:00:00Z\",\"text\":\"done\",\"stopOutcome\":\"stopped\",\"runId\":\"run1\",\"code\":\"ok_code\",\"outcomes\":[{\"status\":\"interrupted\",\"instanceId\":\"i1\",\"mentionTarget\":\"@a:1\"},{\"status\":\"bad\"}]},\"interrupts\":[{\"instanceId\":\"i1\",\"agentName\":\"codex\",\"channelInstanceId\":\"2\",\"at\":\"2026-12-01T18:00:01Z\"}],\"connectorReceipt\":{\"id\":\"rec1\",\"appId\":\"gh\",\"appName\":\"GitHub\",\"body\":\"ok\",\"at\":\"2026-12-01T18:00:02Z\",\"privateOwnerUserId\":\"u1\",\"entries\":[{\"subject\":\"s\",\"status\":\"completed\",\"detail\":\"d\",\"private\":true}]},\"reusedInstances\":[{\"sourceMention\":\"@a\",\"instanceId\":\"i1\",\"agentName\":\"codex\",\"harness\":\"codex\",\"channelInstanceId\":3,\"mode\":\"live\",\"at\":\"2026-12-01T18:00:03Z\"}]}"
  let merged1 = @collab_routing.activity_merge_command_result_json(
    wrap_v("{}"),
    "ann-1",
    wrap_v(payload),
    Some(wrap_v("{\"kind\":\"answered\"}")),
    Some(wrap_v("[{\"label\":\"fix\"}]")),
    None,
  )
  assert_true(merged1.contains("ann-1"))
  assert_true(merged1.contains("rec1"))
  assert_true(merged1.contains("reusedInstances"))
  let merged2 = @collab_routing.activity_merge_command_results_json(
    wrap_v(merged1),
    wrap_v("{\"problem\":{\"count\":1},\"notes\":[{\"id\":\"ann-1\",\"text\":\"newer\",\"at\":\"2026-12-01T18:00:05Z\"},{\"id\":\"ann-0\",\"text\":\"earlier\",\"at\":\"2026-12-01T17:00:00Z\"}]}"),
  )
  assert_true(merged2.contains("newer"))
  assert_true(merged2.contains("ann-0"))
}

// ===========================================================================
// 3. agent_routing.mbt
// ===========================================================================

///|
test "agent_routing catalog helpers, labels, and decision copy" {
  let opt1 : @collab_routing.MbtRoutingModelOption = {
    model: "[\"deepseek\",\"flash\"]",
    description: "Fast",
    efforts: [{ value: "low", description: "" }, { value: "low", description: "" }, { value: "high", description: "" }],
    defaultEffort: Some("medium"),
    names: Some(["DeepSeek Flash", "DeepSeek-Flash"]),
    isDefault: false,
    quotaScopes: Some(["DeepSeek"]),
  }
  let opt2 : @collab_routing.MbtRoutingModelOption = {
    model: "claude-opus",
    description: "",
    efforts: [],
    defaultEffort: Some("high"),
    names: Some(["opus"]),
    isDefault: true,
    quotaScopes: None,
  }
  let catalog : FixedArray[@collab_routing.MbtRoutingModelOption] = [opt1, opt2]

  assert_true(@collab_routing.routing_model_option_named(opt1.model, opt1.names, "deepseek-flash"))
  assert_false(@collab_routing.routing_model_option_named(opt1.model, opt1.names, "  "))
  assert_false(@collab_routing.routing_model_option_named(opt2.model, None, "other"))

  assert_eq(@collab_routing.routing_model_effort_options([], None).length(), 0)
  assert_eq(@collab_routing.routing_model_effort_options(catalog, Some("opus")), ["high"])
  assert_eq(@collab_routing.routing_model_effort_options(catalog, Some("DeepSeek-Flash")), ["low", "high"])
  assert_eq(@collab_routing.routing_model_effort_options(catalog, None), ["high"])

  assert_eq(@collab_routing.routing_model_written_name(opt2, catalog), "claude-opus")
  assert_eq(@collab_routing.routing_model_written_name(opt1, catalog), "DeepSeek-Flash")

  let idxs = @collab_routing.routing_default_catalog_indices(catalog, Some("deepseek-flash"))
  assert_eq(idxs.explicitDefaultIndex, 1)
  assert_eq(idxs.paramModelIndex, 0)

  let norm_opts = @collab_routing.routing_model_options_json(
    wrap_v("[{\"model\":\"m1\",\"id\":\"id1\",\"displayName\":\"M1\",\"aliases\":[\"m1\",\"a1\",\"a1\"],\"description\":\"ok\",\"supportedReasoningEfforts\":[{\"reasoningEffort\":\"low\",\"description\":\"L\"},{\"reasoningEffort\":\"low\",\"description\":\"dup\"}],\"defaultReasoningEffort\":\"low\",\"isDefault\":true,\"quotaScopes\":[\"S1\"]},{\"model\":\"m2\",\"hidden\":true}]"),
  )
  assert_true(norm_opts.contains("\"m1\""))
  assert_false(norm_opts.contains("\"m2\""))

  assert_eq(@collab_routing.routing_host_observed_requirements(["docker", "github", "github"]), ["github"])
  assert_eq(@collab_routing.routing_bounded_label("  a\u0007\tb  "), Some("a b"))
  assert_eq(@collab_routing.routing_bounded_label("   "), None)
  assert_eq(@collab_routing.routing_bounded_label(String::make(90, 'x')).map(fn(s) { s.length() }), Some(80))

  let known : FixedArray[@collab_routing.MbtHarnessLabelEntry] = [{ key: "codex", label: "Codex" }]
  assert_eq(@collab_routing.routing_harness_label("codex", known), "Codex")
  assert_eq(@collab_routing.routing_harness_label("my_custom--agent", known), "my custom agent")
  assert_eq(
    @collab_routing.routing_exclusion_text(["disabled", "wrong_space", "model_unsupported", "harness_mismatch", "machine_mismatch", "effort_unsupported", "machine_unreachable", "unattended_unavailable", "availability_window", "capability_unavailable", "execution_unsupported", "other"]),
    "turned off, different space, model not declared, different harness, different machine, effort not supported, machine daemon unreachable, needs someone present, outside its available hours, missing a required capability, harness cannot be started, other",
  )
  assert_eq(@collab_routing.routing_choice_identity(Some("MyBot"), "codex", Some("Mac"), "m1", Some("Alice"), known), "MyBot · Codex · Mac · Alice")
  assert_eq(@collab_routing.routing_quota_text(true, 42.0, false), "42% left")
  assert_eq(@collab_routing.routing_quota_text(true, 100.0, true), "Quota unknown")
  assert_eq(@collab_routing.routing_quota_text(false, 0.0, false), "Quota unknown")

  assert_true(@collab_routing.routing_failure_text_entries().length() == 11)
  assert_true(@collab_routing.routing_lookup_failure_text("timeout") is Some(_))
  assert_eq(@collab_routing.routing_lookup_failure_text("unknown"), None)
  assert_eq(@collab_routing.routing_failure_text(None), "Cause: not recorded.")
  assert_true(@collab_routing.routing_failure_text(Some("jev_rate_limited")).contains("rate-limited"))
  assert_true(@collab_routing.routing_failure_text(Some("brand_new")).contains("unexpected error"))
  assert_true(@collab_routing.routing_is_valid_failure_code_shape("jev_rate_limited"))
  assert_false(@collab_routing.routing_is_valid_failure_code_shape("Bad-Code"))

  let copy_sel = @collab_routing.routing_decision_copy_json(
    "jev",
    wrap_v("[{\"harness\":\"codex\",\"machineId\":\"m1\",\"selected\":true,\"remainingQuota\":75},{\"harness\":\"claude\",\"machineId\":\"m2\",\"selected\":false,\"excluded\":[\"machine_mismatch\"]}]"),
    None,
    known,
  )
  assert_true(copy_sel.verdict.contains("xMatrix chose Codex · m1. 75%"))
  let copy_unavail = @collab_routing.routing_decision_copy_json("jev-unavailable", wrap_v("[{\"harness\":\"codex\",\"machineId\":\"m1\",\"selected\":false}]"), Some("timeout"), known)
  assert_true(copy_unavail.verdict.contains("1 environment was checked."))
  let copy_abstain = @collab_routing.routing_decision_copy_json("jev-abstained", wrap_v("[]"), None, known)
  assert_true(copy_abstain.verdict.contains("0 environments were checked."))
  let copy_det = @collab_routing.routing_decision_copy_json("deterministic", wrap_v("[]"), None, known)
  assert_true(copy_det.verdict.contains("No eligible environment"))
}

///|
test "agent_routing machine resources, presented decisions, declarations, requirements, and quota" {
  let now = 1795000000000.0
  let mr = @collab_routing.routing_parse_machine_resources_json(
    wrap_v("{\"observedAt\":\"2026-11-18T10:00:00Z\",\"cpuLogicalCount\":8,\"cpuUsagePercent\":25.5,\"memoryTotalBytes\":1000,\"memoryAvailableBytes\":500,\"swapTotalBytes\":100,\"swapFreeBytes\":200,\"loadAverage\":[1.0,2.0,3.0],\"diskTotalBytes\":1000,\"diskAvailableBytes\":400,\"hostCapabilities\":[\"github\",\"docker\",\"github\"],\"formFactor\":\"laptop\"}"),
    now,
    false,
  )
  assert_true(mr is Some(_))
  let mr_str = match mr { Some(s) => s; None => "" }
  assert_true(mr_str.contains("\"formFactor\":\"laptop\""))
  assert_false(mr_str.contains("swapFreeBytes"))
  assert_eq(@collab_routing.routing_parse_machine_resources_json(wrap_v("{\"observedAt\":\"2026-11-18T10:00:00Z\"}"), now, false), None)
  assert_eq(@collab_routing.routing_parse_machine_resources_json(wrap_v("{\"observedAt\":\"2099-01-01T00:00:00Z\",\"cpuLogicalCount\":4}"), now, false), None)

  let pd = @collab_routing.routing_parse_presented_decision_json(
    wrap_v("{\"source\":\"jev\",\"evaluatedAt\":\"2026-11-18T10:00:00Z\",\"candidateCount\":2,\"fallbackReason\":\"jev-abstained\",\"failureCode\":\"timeout\",\"machine\":{\"id\":\"m1\",\"name\":\"Mac\"},\"rows\":[{\"harness\":\"codex\",\"machineId\":\"m1\",\"label\":\"Bot\",\"machineLabel\":\"Mac\",\"ownerLabel\":\"Dan\",\"remainingQuota\":100,\"quotaAssumed\":true,\"activeRuns\":1,\"machineActiveRuns\":2,\"lastSpawnFailureAt\":\"2026-11-18T09:00:00Z\",\"quotaObservation\":{\"status\":\"fresh\",\"source\":\"provider\",\"observedAt\":\"2026-11-18T09:55:00Z\",\"expiresAt\":\"2026-11-18T10:10:00Z\"},\"selected\":true,\"excluded\":[\"disabled\",\"bogus\"],\"machineResources\":{\"observedAt\":\"2026-11-18T09:59:00Z\",\"cpuLogicalCount\":4}}]}"),
  )
  assert_true(pd is Some(_))
  assert_eq(@collab_routing.routing_parse_presented_decision_json(wrap_v("{\"source\":\"bad\"}")), None)

  let decl_ok = @collab_routing.routing_parse_declaration_json(
    wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"modelAliases\":{\"m1\":\"prov/m1\"},\"description\":\"ok\",\"availability\":\"unattended\",\"availableUntil\":\"2026-12-01T00:00:00Z\",\"defaultWorkspace\":\"/work\",\"quotaPoolId\":\"p1\",\"capabilities\":[{\"key\":\"cap.1\",\"description\":\"desc\",\"expiresAt\":\"2026-12-01T00:00:00Z\"}]}"),
  )
  assert_true(decl_ok.ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":2}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"modelAliases\":{\"other\":\"x\"},\"description\":\"\",\"availability\":\"unknown\",\"capabilities\":[]}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\",\"m1\"],\"description\":\"\",\"availability\":\"unknown\",\"capabilities\":[]}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"description\":\"\",\"availability\":\"unknown\",\"capabilities\":[{\"key\":\"BAD\",\"description\":\"d\",\"expiresAt\":\"2026-12-01T00:00:00Z\"}]}")).ok)

  let req_ok = @collab_routing.routing_parse_requirements_json(
    wrap_v("{\"model\":\"m1\",\"machineId\":\"mach1\",\"effort\":\"high\",\"unattended\":false,\"requiredCapabilities\":[\"a\",\"a\"],\"availableThrough\":\"2026-12-01T00:00:00Z\"}"),
  )
  assert_true(req_ok.ok)
  assert_false(@collab_routing.routing_parse_requirements_json(wrap_v("{\"unattended\":false,\"requiredCapabilities\":[],\"unknown\":1}")).ok)

  assert_eq(@collab_routing.routing_quota_reset_time_json(wrap_v("1700000000")), 1700000000000.0)
  assert_eq(@collab_routing.routing_quota_reset_time_json(wrap_v("\"1700000000\"")), 1700000000000.0)
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10:00:00Z\"")) > 0.0)
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("0")).is_nan())

  assert_true(@collab_routing.routing_quota_scope_constrains(Some("fable"), Some(["Fable"])))
  assert_false(@collab_routing.routing_quota_scope_constrains(Some(" "), Some(["Fable"])))

  let ext = @collab_routing.routing_extract_provider_usage_json(
    wrap_v("{\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"scopedQuotaObservedAt\":\"2026-11-18T09:59:00Z\",\"quotaAccount\":{\"allowed\":true},\"quotaUsages\":[{\"percent\":40,\"resetAt\":\"2026-11-19T00:00:00Z\"}],\"scopedQuotaUsages\":[{\"percent\":100,\"scope\":\"Fable\",\"reset_at\":\"2026-11-20T00:00:00Z\"}],\"billingHolds\":{\"accountUntil\":\"2027-01-01T00:00:00Z\",\"scopes\":[{\"scope\":\"Fable\",\"until\":\"2027-02-01T00:00:00Z\"}]}}"),
    now,
    true,
    ["Fable"],
    false,
  )
  assert_true(ext.ok)
  assert_eq(ext.accountWindows.length(), 1)
  assert_eq(ext.scopedWindows.length(), 1)
  assert_eq(ext.holds.length(), 2)

  let sum1 = @collab_routing.routing_compute_quota_expiry_summary(
    false,
    [{ remaining: 60.0, expires: 100.0 }, { remaining: 0.0, expires: 200.0 }],
    [{ remaining: 50.0, expires: 150.0 }],
    [],
  )
  assert_eq(sum1.expires, 200.0)
  assert_eq(sum1.accountMinBp, 0)
  let sum2 = @collab_routing.routing_compute_quota_expiry_summary(
    true,
    [{ remaining: 60.0, expires: 100.0 }],
    [],
    [],
  )
  assert_eq(sum2.expires, 100.0)
}

// ===========================================================================
// 4. quota_probe.mbt
// ===========================================================================

///|
test "quota_probe pre-scope wire, windows, pace, refusal attribution, merge, and validation" {
  let pre = @collab_routing.quota_probe_from_pre_scope_cursor_json(
    wrap_v("{\"quotaUsages\":[{\"label\":\"Auto\",\"percent\":50},{\"label\":\"1mo\",\"percent\":20}]}"),
    "cursor",
  )
  assert_true(pre is Some(_))
  assert_eq(@collab_routing.quota_probe_from_pre_scope_cursor_json(wrap_v("{\"quotaUsages\":[]}"), "claude"), None)
  assert_eq(@collab_routing.quota_probe_from_pre_scope_cursor_json(wrap_v("{\"quotaUsages\":[],\"scopedQuotaUsages\":[]}"), "cursor"), None)

  let now = 1795000000000.0
  let wins = @collab_routing.quota_probe_read_windows_json(
    wrap_v("[{\"label\":\"5h\",\"usedPercent\":100,\"resetAt\":\"2026-12-01T00:00:00Z\",\"refused\":true},{\"label\":\"expired\",\"usedPercent\":10,\"resetAt\":\"2020-01-01T00:00:00Z\"},{\"usedPercent\":20,\"scope\":\"Auto\"}]"),
    now,
    true,
  )
  assert_true(wins.contains("\"refused\":true"))
  assert_false(wins.contains("expired"))

  assert_eq(@collab_routing.quota_probe_window_length_ms(Some("5h")), 18000000.0)
  assert_eq(@collab_routing.quota_probe_window_length_ms(Some("10m")), 600000.0)
  assert_eq(@collab_routing.quota_probe_window_length_ms(Some("2d")), 172800000.0)
  assert_eq(@collab_routing.quota_probe_window_length_ms(Some("1w")), 604800000.0)
  assert_eq(@collab_routing.quota_probe_window_length_ms(Some("1mo")), 2592000000.0)
  assert_eq(@collab_routing.quota_probe_window_length_ms(Some("bad")), -1.0)
  assert_eq(@collab_routing.quota_probe_window_length_ms(None), -1.0)

  assert_eq(@collab_routing.quota_probe_pace_json(0.0, wrap_v("[]"), now, false, []), 0.0)
  let pace = @collab_routing.quota_probe_pace_json(
    50.0,
    wrap_v("[{\"label\":\"5h\",\"usedPercent\":50,\"resetAt\":\"2026-11-19T12:30:00Z\"},{\"label\":\"1w\",\"usedPercent\":20,\"scope\":\"Fable\"}]"),
    now,
    true,
    ["Fable"],
  )
  assert_true(pace > 0.0)

  let attr = @collab_routing.quota_probe_analyze_refusal_candidates(
    [
      { isAccount: true, index: 0, scope: "account", usedPercent: 100.0, resetMatches: true },
      { isAccount: false, index: 0, scope: "Fable", usedPercent: 100.0, resetMatches: true },
      { isAccount: false, index: 1, scope: "Other", usedPercent: 50.0, resetMatches: false },
    ],
    None,
  )
  assert_eq(attr.candidateCount, 2)
  assert_eq(attr.usedUpCount, 2)
  assert_true(attr.hasAccountUsedUp)
  assert_eq(attr.distinctUsedUpScopes, 2)

  assert_true(@collab_routing.quota_probe_window_match_same_bucket(Some("5h"), Some("5h"), Some("Auto"), Some(" auto ")))
  assert_false(@collab_routing.quota_probe_window_match_same_bucket(Some("5h"), None, None, None))
  let hw = @collab_routing.quota_probe_merge_window_high_water(
    40.0,
    false,
    [{ usedPercent: 80.0, refused: true, preserve: true }, { usedPercent: 95.0, refused: false, preserve: false }],
  )
  assert_eq(hw.usedPercent, 80.0)
  assert_true(hw.refused)
  let hw_none = @collab_routing.quota_probe_merge_window_high_water(40.0, false, [])
  assert_eq(hw_none.usedPercent, 40.0)

  let dig = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  let req_json = "{\"requestId\":\"req-1\",\"connectionEpoch\":1,\"targets\":[{\"targetId\":\"registration:claude\",\"configurationDigest\":\"" + dig + "\"}],\"windowLabels\":true,\"quotaAccount\":true,\"fresh\":true,\"accountBalance\":true,\"accountVerdictOnly\":true,\"scopedQuotaUsages\":true,\"accessGrants\":true,\"resetCredits\":true}"
  let req_res = @collab_routing.quota_probe_parse_request_json(wrap_v(req_json))
  assert_true(req_res.ok)
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("{\"requestId\":\"req-1\",\"connectionEpoch\":1,\"targets\":[],\"fresh\":false}")).ok)
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("{\"requestId\":\"req-1\",\"connectionEpoch\":1,\"targets\":[],\"accountBalance\":true}")).ok)

  let resp_ok = @collab_routing.quota_probe_parse_response_json(
    wrap_v("{\"requestId\":\"req-1\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"registration:claude\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"quotaUsages\":[{\"percent\":30,\"label\":\"5h\",\"resetAt\":\"2026-11-18T15:00:00Z\"}],\"scopedQuotaUsages\":[{\"percent\":10,\"label\":\"1w\",\"scope\":\"Fable\"}],\"quotaAccount\":{\"allowed\":true,\"credits\":{\"balance\":10,\"currency\":\"USD\",\"unlimited\":false},\"resetCredits\":{\"availableCount\":2,\"nextExpiresAt\":\"2026-12-01T00:00:00Z\"}}}]}"),
    wrap_v(req_json),
    now,
  )
  assert_true(resp_ok.ok)
  let resp_unavail = @collab_routing.quota_probe_parse_response_json(
    wrap_v("{\"requestId\":\"req-1\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"registration:claude\",\"configurationDigest\":\"" + dig + "\",\"status\":\"unavailable\",\"reason\":\"not_granted\"}]}"),
    wrap_v(req_json),
    now,
  )
  assert_true(resp_unavail.ok)
  let resp_future = @collab_routing.quota_probe_parse_response_json(
    wrap_v("{\"requestId\":\"req-1\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"registration:claude\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2099-01-01T00:00:00Z\",\"quotaUsages\":[{\"percent\":10}]}]}"),
    wrap_v(req_json),
    now,
  )
  assert_false(resp_future.ok)
  assert_eq(resp_future.errorReason, "observation_in_future")
  assert_true(resp_future.hasFutureObservedMs)
}

// ===========================================================================
// 5. collaborator_declaration.mbt
// ===========================================================================

///|
test "collaborator_declaration parse, self reconcile, format, fences, and deltas" {
  let parsed = @collab_routing.collab_parse_declaration(
    "# comment\n@antigravity:5  machine:Mac  model:opus  goal:\"修 \\\"IME\\\" flush\"  fast:on  param.beta_1:'yes'\n@codex  effort:high\n",
  )
  assert_eq(parsed.errors.length(), 0)
  assert_eq(parsed.facts.length(), 2)
  assert_eq(parsed.facts[0].ordinal, 5)
  assert_eq(parsed.facts[0].goal, Some("修 \"IME\" flush"))
  let formatted = @collab_routing.collab_format_declaration(parsed.facts)
  assert_true(formatted.contains("@antigravity:5"))
  assert_true(formatted.contains("fast:on"))
  assert_true(formatted.contains("param.beta_1:yes"))
  assert_true(@collab_routing.collab_spawn_signature(parsed.facts[0]).contains("@antigravity"))

  let bad = @collab_routing.collab_parse_declaration(
    "/stop now\n/kill\n@a:1:reborn\n@a:1:handoff:@b\n/interrupt\n/model opus\n/effort high\n/reasoning low\n/goal x\nnotmention\n@bad!name\n@a:0\n@a:4\n@a:4\n@a bad\n@a unknown:1\n@a param.BAD:1\n@a model:1 model:2\n@a fast:on fast:off\n@a model:\n@a goal:\"unclosed\n@a goal:\"ok\"junk\n@a goal:\"   \"",
  )
  assert_true(bad.errors.length() >= 20)

  let self_ok = @collab_routing.collab_parse_self_reconcile("self effort:high model:opus", "self", ["model", "effort"])
  assert_true(self_ok.isSelf)
  assert_eq(self_ok.errors.length(), 0)
  assert_eq(self_ok.effort, Some("high"))
  let self_bad = @collab_routing.collab_parse_self_reconcile("self machine:Mac", "self", ["model", "effort"])
  assert_true(self_bad.isSelf)
  assert_eq(self_bad.errors.length(), 1)
  let non_self = @collab_routing.collab_parse_self_reconcile("@codex model:opus", "self", ["model", "effort"])
  assert_false(non_self.isSelf)

  assert_true(@collab_routing.collab_is_collaborator_fence_info("collaborators"))
  assert_true(@collab_routing.collab_is_collaborator_fence_info("norn facts collaborators"))
  assert_true(@collab_routing.collab_is_collaborator_fence_info("norn 1 facts collaborators"))
  assert_false(@collab_routing.collab_is_collaborator_fence_info(" collaborators"))
  assert_false(@collab_routing.collab_is_collaborator_fence_info("norn 2 facts collaborators"))
  assert_true(@collab_routing.collab_is_norn_fence_info("norn"))
  assert_true(@collab_routing.collab_is_norn_fence_info("norn 1"))
  assert_false(@collab_routing.collab_is_norn_fence_info("normal"))

  let lines : FixedArray[String] = ["intro", "```collaborators", "@codex", "```", "outro"]
  let spans : FixedArray[@collab_routing.MbtCollabFenceSpan] = [{ startLine: 1, endLine: 3 }]
  assert_eq(@collab_routing.collab_extract_fence_blocks(lines, spans), ["@codex"])
  assert_eq(@collab_routing.collab_strip_fence_spans(lines, spans), "intro\noutro")

  let sd = @collab_routing.collab_slot_delta_fields(
    "codex", Some("Mac"), Some("m1"), Some("low"), None, None, Some("g1"),
    "codex", Some("Mac"), None, Some("high"), None, None, None,
    Some("m1"), Some("low"),
  )
  assert_false(sd.identityChanged)
  assert_true(sd.configChanged)
  assert_true(sd.modelCleared)
  assert_true(sd.effortChanged)
  assert_true(sd.goalChanged)

  let bd = @collab_routing.collab_birthplace_delta_fields(
    false,
    "codex", Some("Mac"), Some("m1"), Some("low"), Some("o/r"), Some("/w"), Some("g"),
    Some("codex"), Some("Mac"), Some("m1"), Some("low"), Some("o/r"), Some("/w"), Some("g"),
    Some("claude"), Some("Linux"), Some("m2"), Some("high"), Some("o/r2"), Some("/w2"), None,
  )
  assert_true(bd.identityChanged)
  assert_true(bd.configChanged)
  assert_true(bd.goalCleared)
  let bd_rem = @collab_routing.collab_birthplace_delta_fields(
    true, "codex", None, None, None, None, None, None,
    None, None, None, None, None, None, None,
    None, None, None, None, None, None, None,
  )
  assert_false(bd_rem.identityChanged)

  assert_eq(@collab_routing.collab_parse_positive_ordinal(Some(" 42 ")), 42)
  assert_eq(@collab_routing.collab_parse_positive_ordinal(Some("0")), -1)
  assert_eq(@collab_routing.collab_parse_positive_ordinal(None), -1)
  assert_eq(@collab_routing.collab_normalize_agent_name("codex:12"), "codex")
  assert_eq(@collab_routing.collab_normalize_agent_name("  "), "agent")
  assert_eq(@collab_routing.collab_normalize_agent_name(":12"), "agent")
}

///|
test "collaborator_declaration incomplete scanning, command diff, and flush plans" {
  let spans : FixedArray[@collab_routing.MbtUnboundSpanCandidate] = [
    { harness: Some("codex"), tagHarness: None, isAuto: false, isCondition: false },
    { harness: None, tagHarness: None, isAuto: true, isCondition: false },
  ]
  assert_eq(@collab_routing.collab_locate_unbound_birthplace_span(spans, true, 0, Some("codex")), 0)
  assert_eq(@collab_routing.collab_locate_unbound_birthplace_span(spans, false, -1, Some("codex")), 0)
  assert_eq(@collab_routing.collab_locate_unbound_birthplace_span([spans[1]], false, -1, Some("claude")), 0)
  assert_eq(@collab_routing.collab_locate_unbound_birthplace_span(spans, false, -1, None), -1)

  assert_true(@collab_routing.collab_is_condition_summon_prefix_field("model"))
  assert_true(@collab_routing.collab_is_condition_summon_prefix_field("param.fast_1"))
  assert_false(@collab_routing.collab_is_condition_summon_prefix_field("param.bad!"))
  assert_false(@collab_routing.collab_is_condition_summon_prefix_field("other"))

  let fields : FixedArray[String] = ["machine", "model", "effort", "repo", "pwd", "goal", "parameters"]
  assert_true(@collab_routing.collab_is_launch_field_prefix_word("mod", fields))
  assert_true(@collab_routing.collab_is_launch_field_prefix_word("param.x", fields))
  assert_false(@collab_routing.collab_is_launch_field_prefix_word("zzz", fields))

  assert_eq(@collab_routing.collab_scan_incomplete_field_token_end("model: rest", 0), 6)
  assert_eq(@collab_routing.collab_scan_incomplete_field_token_end("pwd:\"/work\" rest", 0), -1)
  assert_eq(@collab_routing.collab_scan_incomplete_field_token_end("pwd:\"/work\nrest", 0), 10)
  assert_eq(@collab_routing.collab_scan_incomplete_field_token_end("pwd:\"\"\"unclosed", 0), 15)
  assert_true(@collab_routing.collab_scan_immediate_incomplete_field_length("@a model: hi", 2) > 0)
  assert_eq(@collab_routing.collab_scan_incomplete_condition_candidates("hi @model: next @pwd:\"/a").length(), 2)

  let err_end = @collab_routing.collab_scan_trailing_error_fields("@auto effort:high effort:\"lo\"\"w\" rest", 17, fields)
  assert_eq(err_end, 32)
  assert_true(@collab_routing.collab_compute_typed_command_end("@auto model:", 5, false, false, fields) == 12)
  assert_true(@collab_routing.collab_compute_typed_command_end("@auto m", 5, false, true, fields) == 7)
  assert_true(@collab_routing.collab_compute_typed_command_end("@auto effort:high effort:low", 17, true, false, fields) == 28)

  assert_eq(@collab_routing.collab_line_start_offsets("a\r\nb\nc", ["a", "b", "c"]), [0, 3, 5])

  let cmd1 : @collab_routing.MbtWrittenCommand = { kind: "summon", start: 6, end: 12, key: "summon:@codex" }
  let cmd2 : @collab_routing.MbtWrittenCommand = { kind: "summon", start: 0, end: 5, key: "summon:@auto" }
  let sorted = @collab_routing.collab_sort_commands_by_start([cmd1, cmd2])
  assert_eq(sorted[0].start, 0)
  assert_eq(@collab_routing.collab_pending_block_commands([cmd2], [cmd2, cmd1]).length(), 1)
  assert_eq(@collab_routing.collab_pending_block_commands([], []).length(), 0)

  let diff_add = @collab_routing.collab_diff_block_commands_core(
    "hello",
    "hello @codex",
    [],
    [{ kind: "summon", start: 6, end: 12, key: "summon:@codex" }],
  )
  assert_true(diff_add.hasPending)
  assert_false(diff_add.hasDeleted)
  assert_eq(diff_add.projectedRaw, "hello ")

  let diff_edit = @collab_routing.collab_diff_block_commands_core(
    "@codex model:a hi",
    "@codex model:b hi",
    [{ kind: "summon", start: 0, end: 14, key: "summon:@codex model:a" }],
    [{ kind: "summon", start: 0, end: 14, key: "summon:@codex model:b" }],
  )
  assert_eq(diff_edit.projectedRaw, "@codex model:a hi")

  let diff_del = @collab_routing.collab_diff_block_commands_core(
    "@codex hi",
    "hi",
    [{ kind: "summon", start: 0, end: 6, key: "summon:@codex" }],
    [],
  )
  assert_true(diff_del.hasDeleted)

  assert_eq(@collab_routing.collab_resolve_block_flush_decision("shortcut", "x", true, true, false, "").action, "reject_incomplete")
  assert_eq(@collab_routing.collab_resolve_block_flush_decision("shortcut", "x", false, true, false, "").action, "commit")
  assert_eq(@collab_routing.collab_resolve_block_flush_decision("pause", "x", false, true, false, "").action, "hold")
  assert_eq(@collab_routing.collab_resolve_block_flush_decision("pause", "@codex", false, true, true, "   ").action, "hold")
  let fl = @collab_routing.collab_resolve_block_flush_decision("pause", "hello", false, false, true, "hello")
  assert_eq(fl.action, "commit")
  assert_true(fl.allowAutoSummon)

  assert_true(@collab_routing.collab_commands_signature_equal(["b", "a"], ["a", "b"]))
  assert_false(@collab_routing.collab_commands_signature_equal(["a"], ["b"]))
  assert_false(@collab_routing.collab_commands_signature_equal(["a"], ["a", "b"]))
  assert_true(@collab_routing.collab_commands_signature_equal([], []))
}

// ===========================================================================
// 6. Comprehensive edge-case coverage across common, routing, activity, probe
// ===========================================================================

///|
test "common edge cases: crlf, utf8/surrogates, iso/rfc3339, and validators" {
  // CRLF and bare CR splitting + trim_end_js
  let crlf = @collab_routing.collab_parse_declaration("@codex  model:a   \r\n@claude\r@gemini")
  assert_eq(crlf.facts.length(), 3)
  assert_eq(crlf.errors.length(), 0)

  // UTF-8 2-byte (é), 3-byte (中), 4-byte surrogate pair (🚀) in quota probe text + diff codepoints
  let dig = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  assert_true(
    @collab_routing.quota_probe_parse_request_json(
      wrap_v("{\"requestId\":\"req-é中🚀\",\"connectionEpoch\":1,\"targets\":[{\"targetId\":\"t1\",\"configurationDigest\":\"" + dig + "\"}]}"),
    ).ok,
  )
  assert_true(@collab_routing.activity_is_bounded_multi_line_diff("é中🚀\nok", 10))
  assert_false(@collab_routing.activity_is_bounded_multi_line_diff("🚀a🚀b", 3))

  // is_hex64 / is_lower_snake_code / is_lower_underscore_only / is_utc_timestamp_shape / is_harness_param_id_mbt
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"targets\":[{\"targetId\":\"t\",\"configurationDigest\":\"short\"}]}")).ok)
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"targets\":[{\"targetId\":\"t\",\"configurationDigest\":\"ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ\"}]}")).ok)
  assert_false(@collab_routing.routing_is_valid_failure_code_shape(""))
  assert_false(@collab_routing.routing_is_valid_failure_code_shape("bad-code"))
  assert_eq(@collab_routing.problem_lifecycle_refusal_code(None, "Reborn failed [a!] for @x:1."), None)
  assert_eq(@collab_routing.problem_lifecycle_refusal_code(None, "Reborn failed [] for @x:1."), None)
  assert_true(@collab_routing.collab_parse_declaration("@a param.:1\n@a param.a!:1").errors.length() == 2)

  // ISO-8601 edge cases via routing_quota_reset_time_json & routing_parse_machine_resources_json
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10:00:00+05:30\"")) > 0.0)
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10:00:00-0430\"")) > 0.0)
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"+010000-01-01T00:00:00Z\"")) > 0.0)
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"-000100-01-01T00:00:00Z\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"-000000-01-01T00:00:00Z\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-13-01T00:00:00Z\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-02-30T00:00:00Z\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18X10:00:00Z\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10;00:00Z\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10:60:00Z\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10:00:60Z\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10:00:00.Z\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T24:01:00Z\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10:00:00+25:00\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10:00:00+05:60\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10:00:00+05:xx\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10:00:00+05xx\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10:00:00+xx:00\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10:00:00?\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-11-18T10:00:00Zextra\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-xx-01\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-01-xx\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-01-01Txx:00:00Z\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-01-01T10:xx:00Z\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"2026-01-01T10:00:xxZ\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"abc\"")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("\"1700000000.5\"")) == 1700000000500.0)
  assert_true(@collab_routing.routing_quota_reset_time_json(wrap_v("true")).is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json("").is_nan())
  assert_true(@collab_routing.routing_quota_reset_time_json("{").is_nan())

  // format_iso_ms pre-1970 negative epoch, negative year, and >9999 year via machine resources
  assert_true(
    @collab_routing.routing_parse_machine_resources_json(
      wrap_v("{\"observedAt\":\"1969-12-31T23:59:59.500Z\",\"cpuLogicalCount\":2}"),
      1795000000000.0,
      false,
    ) is Some(_),
  )
  assert_true(
    @collab_routing.routing_parse_machine_resources_json(
      wrap_v("{\"observedAt\":\"-000001-06-15T12:00:00Z\",\"cpuLogicalCount\":2}"),
      1795000000000.0,
      false,
    ) is Some(_),
  )
  assert_true(
    @collab_routing.routing_parse_machine_resources_json(
      wrap_v("{\"observedAt\":\"+010000-01-01T00:00:00Z\",\"cpuLogicalCount\":2}"),
      900000000000000.0,
      false,
    ) is Some(_),
  )

  // RFC3339 edge cases via activity_normalize_json
  for bad_ts in [
    "2026-13-01T00:00:00Z",
    "2026-12-01T00:00:00.Z",
    "2026-12-01T00:00:00.1234567890Z",
    "2026-12-01T00:00:00",
    "2026-12-01T00:00:00+25:00",
    "2026-12-01T00:00:00-05:60",
    "2026-12-01T00:00:00+0500",
    "2026-12-01T00:00:00X",
    "2026-12-01T00:00:00Zextra",
    "2026-12-01X00:00:00Z",
  ] {
    assert_eq(
      @collab_routing.activity_normalize_json(
        wrap_v("{\"kind\":\"work\",\"startedAt\":\"" + bad_ts + "\",\"endedAt\":\"2026-12-01T00:00:01Z\",\"steps\":[]}"),
      ).errorReason,
      "work_timestamps",
    )
  }
  assert_true(
    @collab_routing.activity_normalize_json(
      wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T00:00:00-05:00\",\"endedAt\":\"2026-12-01T06:00:00Z\",\"steps\":[]}"),
    ).ok,
  )
}

///|
test "agent_routing, channel_activity, and quota_probe error branches" {
  // agent_routing error and fallback branches
  let no_def_cat : FixedArray[@collab_routing.MbtRoutingModelOption] = [
    { model: "m-one", description: "", efforts: [{ value: "med", description: "" }], defaultEffort: None, names: None, isDefault: false, quotaScopes: None },
  ]
  assert_eq(@collab_routing.routing_model_effort_options(no_def_cat, Some("m-one")), ["med"])
  assert_eq(@collab_routing.routing_model_effort_options(no_def_cat, None), ["med"])
  assert_eq(@collab_routing.routing_model_options_json("{"), "[]")
  assert_eq(@collab_routing.routing_parse_machine_resources_json("{", 100.0, false), None)
  let det_sel = @collab_routing.routing_decision_copy_json(
    "deterministic",
    wrap_v("[{\"harness\":\"codex\",\"machineId\":\"m1\",\"selected\":true}]"),
    None,
    [],
  )
  assert_true(det_sel.verdict.contains("Recorded selection:"))
  assert_true(@collab_routing.routing_decision_copy_json("deterministic", "{", None, []).verdict.contains("0 environments"))
  assert_eq(@collab_routing.routing_parse_presented_decision_json("{"), None)
  assert_eq(@collab_routing.routing_parse_presented_decision_json(wrap_v("null")), None)
  let pd_str_runs = @collab_routing.routing_parse_presented_decision_json(
    wrap_v("{\"source\":\"deterministic\",\"rows\":[{\"harness\":\"codex\",\"machineId\":\"m1\",\"activeRuns\":\"\"},{\"harness\":\"codex\",\"machineId\":\"m2\",\"activeRuns\":\"0\"},{\"harness\":\"codex\",\"machineId\":\"m3\",\"activeRuns\":\"5\"},{\"harness\":\"codex\",\"machineId\":\"m4\",\"activeRuns\":\"bad\"}]}"),
  )
  assert_true(pd_str_runs is Some(_))

  assert_false(@collab_routing.routing_parse_declaration_json("{").ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[],\"availability\":\"bad\",\"capabilities\":[]}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"modelAliases\":{\"m1\":\"   \"},\"description\":\"\",\"availability\":\"unknown\",\"capabilities\":[]}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"modelAliases\":{\"m1\":123},\"description\":\"\",\"availability\":\"unknown\",\"capabilities\":[]}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"description\":\"\",\"availability\":\"unknown\",\"capabilities\":[{\"key\":\"a\",\"description\":\"d\",\"expiresAt\":\"2026-12-01T00:00:00Z\",\"extra\":1}]}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"description\":\"\",\"availability\":\"unknown\",\"capabilities\":[{\"key\":\"a!\",\"description\":\"d\",\"expiresAt\":\"2026-12-01T00:00:00Z\"}]}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"description\":123,\"availability\":\"unknown\",\"capabilities\":[]}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"description\":\"\",\"availability\":\"unknown\",\"availableUntil\":\"bad\",\"capabilities\":[]}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"description\":\"\",\"availability\":\"unknown\",\"availableUntil\":123,\"capabilities\":[]}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"description\":\"\",\"availability\":\"unknown\",\"defaultWorkspace\":\"   \",\"capabilities\":[]}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"description\":\"\",\"availability\":\"unknown\",\"defaultWorkspace\":123,\"capabilities\":[]}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"description\":\"\",\"availability\":\"unknown\",\"quotaPoolId\":\"   \",\"capabilities\":[]}")).ok)
  assert_false(@collab_routing.routing_parse_declaration_json(wrap_v("{\"schemaVersion\":1,\"enabled\":true,\"models\":[\"m1\"],\"description\":\"\",\"availability\":\"unknown\",\"quotaPoolId\":123,\"capabilities\":[]}")).ok)

  assert_false(@collab_routing.routing_parse_requirements_json("{").ok)
  assert_false(@collab_routing.routing_parse_requirements_json(wrap_v("{\"requiredCapabilities\":[]}")).ok)
  assert_false(@collab_routing.routing_parse_requirements_json(wrap_v("{\"unattended\":false}")).ok)
  assert_false(@collab_routing.routing_parse_requirements_json(wrap_v("{\"unattended\":false,\"requiredCapabilities\":[],\"model\":123}")).ok)
  assert_false(@collab_routing.routing_parse_requirements_json(wrap_v("{\"unattended\":false,\"requiredCapabilities\":[],\"machineId\":\"  \"}")).ok)
  assert_false(@collab_routing.routing_parse_requirements_json(wrap_v("{\"unattended\":false,\"requiredCapabilities\":[],\"machineId\":123}")).ok)
  assert_false(@collab_routing.routing_parse_requirements_json(wrap_v("{\"unattended\":false,\"requiredCapabilities\":[],\"effort\":\"  \"}")).ok)
  assert_false(@collab_routing.routing_parse_requirements_json(wrap_v("{\"unattended\":false,\"requiredCapabilities\":[],\"effort\":123}")).ok)
  assert_false(@collab_routing.routing_parse_requirements_json(wrap_v("{\"unattended\":false,\"requiredCapabilities\":[],\"availableThrough\":\"not-utc\"}")).ok)
  assert_false(@collab_routing.routing_parse_requirements_json(wrap_v("{\"unattended\":false,\"requiredCapabilities\":[],\"availableThrough\":123}")).ok)

  assert_false(@collab_routing.routing_extract_provider_usage_json("{", 100.0, false, [], true).ok)
  let no_obs = @collab_routing.routing_extract_provider_usage_json(wrap_v("{\"quotaSource\":\"provider_api\"}"), 100.0, false, [], true)
  assert_true(no_obs.ok)
  assert_false(no_obs.hasRawObserved)

  // channel_activity error and edge branches
  assert_false(@collab_routing.activity_is_agent_instruction_json("{", false))
  assert_false(@collab_routing.activity_is_settled_system_transition_json("{"))
  assert_true(@collab_routing.activity_is_settled_system_transition_json(wrap_v("{\"metadata\":{\"xmatrixSystemNotice\":true,\"source\":\"machine_stop_result\",\"stopOutcome\":\"completed\",\"stopCause\":null}}")))
  assert_true(@collab_routing.activity_is_settled_system_transition_json(wrap_v("{\"metadata\":{\"xmatrixSystemNotice\":true,\"source\":\"machine_stop_result\",\"stopOutcome\":\"completed\",\"stopCause\":false}}")))
  assert_false(@collab_routing.activity_is_settled_system_transition_json(wrap_v("{\"metadata\":{\"xmatrixSystemNotice\":true,\"source\":\"machine_stop_result\",\"stopOutcome\":\"completed\",\"stopCause\":{}}}")))
  assert_true(@collab_routing.activity_extract_inbox_wake_spec_json("{", true) is None)
  assert_true(@collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("null"), true) is None)
  assert_true(@collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("{}"), true) is None)
  let dc_non_obj = @collab_routing.activity_extract_inbox_wake_spec_json(wrap_v("{\"replyToMessageId\":\"r1\",\"metadata\":{\"xmatrixDocumentCommentWake\":true,\"xmatrixRequesterInstanceId\":\"i1\"}}"), true)
  assert_eq(dc_non_obj.map(fn(x) { x.sourceBlockId }), Some(Some("r1")))

  assert_eq(@collab_routing.activity_normalize_json("{").errorReason, "activity")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{}")).errorReason, "kind")
  for bad_pr in [
    "https://github.com/noslash",
    "https://github.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/repo/pull/1",
    "https://github.com/-bad/repo/pull/1",
    "https://github.com/a!b/repo/pull/1",
    "https://github.com/owner/noslash",
    "https://github.com/owner/" + String::make(101, 'r') + "/pull/1",
    "https://github.com/owner/re!po/pull/1",
    "https://github.com/owner/repo/issues/1",
  ] {
    assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"pull_request\",\"url\":\"" + bad_pr + "\"}")).errorReason, "pull_request_url")
  }
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T00:00:00Z\",\"endedAt\":\"2026-12-01T00:00:01Z\",\"evaluationId\":1,\"steps\":[]}")).errorReason, "work_evaluation_id")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T00:00:00Z\",\"endedAt\":\"2026-12-01T00:00:01Z\",\"turnId\":1,\"steps\":[]}")).errorReason, "work_turn_id")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T00:00:00Z\",\"endedAt\":\"2026-12-01T00:00:01Z\",\"subjectBlockId\":1,\"steps\":[]}")).errorReason, "work_subject_block_id")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T00:00:00Z\",\"endedAt\":\"2026-12-01T00:00:01Z\",\"steps\":[{\"tool\":\"Edit\",\"at\":\"2026-12-01T00:00:00Z\",\"extra\":1}]}")).errorReason, "work_step_fields")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T00:00:00Z\",\"endedAt\":\"2026-12-01T00:00:01Z\",\"steps\":[{\"tool\":\"Edit\",\"detail\":1,\"at\":\"2026-12-01T00:00:00Z\"}]}")).errorReason, "work_step_detail")
  assert_eq(@collab_routing.activity_normalize_json(wrap_v("{\"kind\":\"work\",\"startedAt\":\"2026-12-01T00:00:00Z\",\"endedAt\":\"2026-12-01T00:00:01Z\",\"steps\":[{\"tool\":\"Edit\",\"diff\":1,\"at\":\"2026-12-01T00:00:00Z\"}]}")).errorReason, "work_step_diff")
  assert_eq(@collab_routing.activity_format_line_json("{"), "")
  assert_eq(@collab_routing.activity_format_line_json(wrap_v("null")), "")

  let m_retry = @collab_routing.activity_merge_command_results_json(
    wrap_v("{\"problem\":{\"count\":1}}"),
    wrap_v("{\"problem\":{\"count\":2,\"retryId\":\"abc\"}}"),
  )
  assert_true(m_retry.contains("\"retryId\":\"abc\""))
  assert_eq(@collab_routing.activity_merge_command_results_json("{", "{"), "{}")
  assert_eq(@collab_routing.activity_merge_command_results_json(wrap_v("null"), wrap_v("null")), "{}")

  let m_list = @collab_routing.activity_merge_command_result_json(
    "{",
    "ann-2",
    wrap_v("{\"problem\":{\"count\":1,\"references\":[123,\"ok\"]},\"interrupts\":[{\"instanceId\":\"\",\"agentName\":\"a\",\"at\":\"t\"}],\"connectorReceipts\":[{\"id\":\"r1\",\"appId\":\"gh\",\"appName\":\"GH\",\"body\":\"b\",\"at\":\"t\"},{\"id\":\"\"}],\"reusedInstances\":[{\"sourceMention\":\"\",\"instanceId\":\"i\",\"agentName\":\"a\",\"mode\":\"live\",\"at\":\"t\"}]}"),
    None,
    None,
    Some(wrap_v("[[{\"label\":\"fix1\"}]]")),
  )
  assert_true(m_list.contains("r1"))
  assert_eq(@collab_routing.activity_merge_command_result_json(wrap_v("{}"), "", "{", None, None, None), "{}")

  // quota_probe error and edge branches
  let dig = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  assert_eq(@collab_routing.quota_probe_from_pre_scope_cursor_json("{", "cursor"), None)
  assert_eq(@collab_routing.quota_probe_read_windows_json("{", 100.0, false), "[]")
  assert_eq(@collab_routing.quota_probe_pace_json(50.0, "{", 100.0, false, []), 0.5)
  assert_false(@collab_routing.quota_probe_window_match_same_bucket(Some("5h"), Some("5h"), Some("Auto"), None))
  assert_false(@collab_routing.quota_probe_parse_request_json("{").ok)
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("null")).ok)
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("{\"accountVerdictOnly\":false}")).ok)
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("{\"accountBalance\":false}")).ok)
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("{\"resetCredits\":false}")).ok)
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("{\"requestId\":123}")).ok)
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":\"1\"}")).ok)
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"targets\":null}")).ok)
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"targets\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\",\"extra\":1}]}")).ok)
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"targets\":[{\"targetId\":123,\"configurationDigest\":\"" + dig + "\"}]}")).ok)
  assert_false(@collab_routing.quota_probe_parse_request_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"targets\":[{\"targetId\":\"t\",\"configurationDigest\":123}]}")).ok)

  let req_base = "{\"requestId\":\"r\",\"connectionEpoch\":1,\"targets\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\"}],\"quotaAccount\":true,\"accountBalance\":true,\"resetCredits\":true,\"windowLabels\":true}"
  let now = 1795000000000.0
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{}"), "{", now).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{}"), wrap_v(req_base), 0.0 / 0.0).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json("{", wrap_v(req_base), now).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"results\":null}"), wrap_v(req_base), now).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"quotaUsages\":null}]}"), wrap_v(req_base), now).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"quotaUsages\":[{\"percent\":10,\"resetAt\":123}]}]}"), wrap_v(req_base), now).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"quotaUsages\":[{\"percent\":10}],\"quotaAccount\":123}]}"), wrap_v(req_base), now).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"quotaUsages\":[{\"percent\":10}],\"quotaAccount\":{\"credits\":123}}]}"), wrap_v(req_base), now).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"quotaUsages\":[{\"percent\":10}],\"quotaAccount\":{\"credits\":{\"currency\":123}}}]}"), wrap_v(req_base), now).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"quotaUsages\":[{\"percent\":10}],\"quotaAccount\":{\"credits\":{\"balance\":-1}}}]}"), wrap_v(req_base), now).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"quotaUsages\":[{\"percent\":10}],\"quotaAccount\":{\"credits\":{\"balance\":\"bad\"}}}]}"), wrap_v(req_base), now).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"quotaUsages\":[{\"percent\":10}],\"quotaAccount\":{\"credits\":{\"unlimited\":\"yes\"}}}]}"), wrap_v(req_base), now).ok)
  assert_true(@collab_routing.quota_probe_parse_response_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"quotaUsages\":[{\"percent\":10}],\"quotaAccount\":{\"credits\":{\"unlimited\":true}}}]}"), wrap_v(req_base), now).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"quotaUsages\":[{\"percent\":10}],\"quotaAccount\":{\"resetCredits\":123}}]}"), wrap_v(req_base), now).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"quotaUsages\":[{\"percent\":10}],\"quotaAccount\":{\"resetCredits\":{\"availableCount\":\"1\"}}}]}"), wrap_v(req_base), now).ok)
  assert_false(@collab_routing.quota_probe_parse_response_json(wrap_v("{\"requestId\":\"r\",\"connectionEpoch\":1,\"results\":[{\"targetId\":\"t\",\"configurationDigest\":\"" + dig + "\",\"status\":\"observed\",\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-11-18T10:00:00Z\",\"quotaUsages\":[{\"percent\":10}],\"quotaAccount\":{\"resetCredits\":{\"availableCount\":1,\"nextExpiresAt\":123}}}]}"), wrap_v(req_base), now).ok)
}
