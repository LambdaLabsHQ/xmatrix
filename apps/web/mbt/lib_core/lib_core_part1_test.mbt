///| Blackbox tests (Part 1): hub_transport_policy, public_share_x,
/// shared_workspace_broadcast, human_frame_packets, user_facing_error,
/// product_tail_cache_persist_queue.

///|
test "hub_transport_policy covers all plan, renewal, error, and response branches" {
  let base : @lib_core.MbtHubTransportAttemptInput = {
    hasWindow: true,
    isStringInput: true,
    hasNonStringBody: false,
    hasApiPath: true,
    methodName: "GET",
    transport: "read",
    hasToken: true,
    admitted: true,
    isExtension: false,
    edgeAvailable: true,
    tokenExpired: false,
  }
  assert_eq(@lib_core.plan_hub_transport_attempt({ ..base, hasWindow: false }).reason, "ssr")
  assert_eq(@lib_core.plan_hub_transport_attempt({ ..base, isStringInput: false }).reason, "non_string_input")
  assert_eq(@lib_core.plan_hub_transport_attempt({ ..base, hasNonStringBody: true }).reason, "streaming_body")
  assert_eq(@lib_core.plan_hub_transport_attempt({ ..base, hasApiPath: false }).reason, "unmapped_path")
  assert_eq(@lib_core.plan_hub_transport_attempt({ ..base, transport: "" }).reason, "non_bearer_transport")
  assert_eq(@lib_core.plan_hub_transport_attempt({ ..base, transport: "stream" }).reason, "non_bearer_transport")
  assert_eq(@lib_core.plan_hub_transport_attempt({ ..base, transport: "direct", methodName: "POST" }).reason, "non_bearer_transport")
  assert_eq(@lib_core.plan_hub_transport_attempt({ ..base, hasToken: false }).reason, "missing_token")
  assert_eq(@lib_core.plan_hub_transport_attempt({ ..base, admitted: false }).reason, "unadmitted")

  let p1 = @lib_core.plan_hub_transport_attempt({ ..base, tokenExpired: true })
  assert_eq(p1.mode, "hub")
  assert_eq(p1.preRenew, true)
  assert_eq(p1.hops.length(), 2)
  assert_eq(p1.hops[0], "edge")
  assert_eq(p1.hops[1], "direct")

  let p2 = @lib_core.plan_hub_transport_attempt({ ..base, transport: "direct", isExtension: false, edgeAvailable: true })
  assert_eq(p2.mode, "hub")
  assert_eq(p2.hops.length(), 1)
  assert_eq(p2.hops[0], "direct")

  let p3 = @lib_core.plan_hub_transport_attempt({ ..base, transport: "command", isExtension: true, tokenExpired: true })
  assert_eq(p3.preRenew, false)
  assert_eq(p3.hops.length(), 1)

  assert_eq(@lib_core.decide_hub_renewal_outcome("aborted"), "abort")
  assert_eq(@lib_core.decide_hub_renewal_outcome("renewed"), "proceed")
  assert_eq(@lib_core.decide_hub_renewal_outcome("failed"), "fallback_web_and_notify")

  assert_eq(@lib_core.decide_hub_hop_error("read", true), "rethrow")
  assert_eq(@lib_core.decide_hub_hop_error("command", false), "rethrow")
  assert_eq(@lib_core.decide_hub_hop_error("read", false), "next_hop")

  let d1 = @lib_core.decide_hub_hop_response("edge", 401, true, false, false)
  assert_eq(d1.outcome, "retry_after_401_renewal")
  let d2 = @lib_core.decide_hub_hop_response("edge", 401, true, true, true)
  assert_eq(d2.outcome, "return_response")
  let d3 = @lib_core.decide_hub_hop_response("edge", 401, true, false, true)
  assert_eq(d3.outcome, "fallback_web_and_notify")
  assert_eq(d3.status, 401)
  let d4 = @lib_core.decide_hub_hop_response("direct", 426, false, false, false)
  assert_eq(d4.outcome, "fallback_web_and_notify")
  assert_eq(d4.status, 426)
  let d5 = @lib_core.decide_hub_hop_response("edge", 404, false, false, false)
  assert_eq(d5.outcome, "disable_edge_and_next_hop")
  let d6 = @lib_core.decide_hub_hop_response("edge", 405, false, false, false)
  assert_eq(d6.outcome, "disable_edge_and_next_hop")
  let d7 = @lib_core.decide_hub_hop_response("edge", 404, true, false, false)
  assert_eq(d7.outcome, "return_response")
}

///|
test "public_share_x handles attribution params, emoji clamping, OG paths, and signup paths" {
  let p_def = @lib_core.compute_attributed_share_params("", "", "", "")
  assert_eq(p_def.source, "x")
  assert_eq(p_def.medium, "organic_social")
  assert_eq(p_def.cleanHash, "")

  let p_custom = @lib_core.compute_attributed_share_params("gh", "social", "cta", "section:a")
  assert_eq(p_custom.source, "gh")
  assert_eq(p_custom.cleanHash, "#section:a")
  let p_hashed = @lib_core.compute_attributed_share_params("x", "m", "", "#already")
  assert_eq(p_hashed.cleanHash, "#already")

  // Surrogate pair emoji clamping and quote + title truncation
  let long_emoji = StringBuilder()
  for _ in 0..<260 {
    long_emoji.write_string("🚀")
  }
  let long_title = StringBuilder()
  for _ in 0..<90 {
    long_title.write_char('T')
  }
  let q_plan = @lib_core.compute_x_intent_plan(long_title.to_string(), long_emoji.to_string(), "")
  assert_eq(q_plan.content, "quote")
  assert_true(q_plan.text.length() > 0)

  let q_no_title = @lib_core.compute_x_intent_plan("", "short quote", "custom_c")
  assert_eq(q_no_title.content, "custom_c")
  assert_eq(q_no_title.text, "“short quote”")

  let no_q_empty_title = @lib_core.compute_x_intent_plan("   ", "", "")
  assert_eq(no_q_empty_title.text, "xMatrix")
  assert_eq(no_q_empty_title.content, "share_button")

  let long_only_title = @lib_core.compute_x_intent_plan(long_emoji.to_string(), "", "")
  assert_true(long_only_title.text.length() > 0)

  assert_eq(@lib_core.build_public_og_preview_path("", "page", "abc"), None)
  assert_eq(@lib_core.build_public_og_preview_path("https://xmatrix.page", "page", ""), None)
  assert_eq(
    @lib_core.build_public_og_preview_path("https://xmatrix.page", "page", "id/1"),
    Some("https://xmatrix.page/og/p/id%2F1.png"),
  )
  assert_eq(
    @lib_core.build_public_og_preview_path("https://xmatrix.page", "channel", "ch1"),
    Some("https://xmatrix.page/og/f/ch1.png"),
  )

  assert_eq(
    @lib_core.build_public_signup_path("page", "K8X4!@#_.-1"),
    "/login?ref=public_page&utm_source=public_page&utm_medium=referral&utm_content=page_k8x4_.-1",
  )
  assert_eq(
    @lib_core.build_public_signup_path("channel", "flow-123"),
    "/login?ref=public_page&utm_source=public_page&utm_medium=referral&utm_content=flow_flow-123",
  )
  assert_eq(
    @lib_core.build_public_signup_path("page", "!!!"),
    "/login?ref=public_page&utm_source=public_page&utm_medium=referral&utm_content=public_doc",
  )
  // Over 48 chars truncation
  assert_true(
    @lib_core.build_public_signup_path("page", "abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz").length() > 0,
  )
}

///|
test "shared_workspace_broadcast naming, fallback sender id, and filtering" {
  assert_eq(
    @lib_core.broadcast_channel_name("https://hub.example", "u1", "p1"),
    "xmatrix-workspace-sync:https://hub.example|u1|p1",
  )
  assert_eq(
    @lib_core.format_fallback_broadcast_sender_id(1700000000000.0, "abc123"),
    "view-1700000000000-abc123",
  )
  assert_eq(@lib_core.should_deliver_broadcast_event(false, "channel-delete", "a", "", "b"), false)
  assert_eq(@lib_core.should_deliver_broadcast_event(true, "channel-delete", "self", "", "self"), false)
  assert_eq(@lib_core.should_deliver_broadcast_event(true, "snapshot-reply", "peer", "other", "self"), false)
  assert_eq(@lib_core.should_deliver_broadcast_event(true, "snapshot-reply", "peer", "self", "self"), true)
  assert_eq(@lib_core.should_deliver_broadcast_event(true, "outgoing-upsert", "peer", "", "self"), true)
}

///|
test "human_frame_packets covers deferral, packet ms, block fast-path, eviction, limits, and disposal" {
  for ft in [
    "instance_activity", "instance_live", "instance_records", "presence",
    "enhanced_presence", "observable_event", "agent_lifecycle", "channel_updated",
  ] {
    assert_eq(@lib_core.is_deferred_human_frame(ft, "", false, 0, false), true)
  }
  assert_eq(@lib_core.is_deferred_human_frame("message", "", false, 0, false), false)
  assert_eq(@lib_core.is_deferred_human_frame("channel_block_state", "persisted", false, 0, false), false)
  assert_eq(@lib_core.is_deferred_human_frame("channel_block_state", "streaming", true, 1, true), false)
  assert_eq(@lib_core.is_deferred_human_frame("channel_block_state", "streaming", true, 1, false), true)
  assert_eq(@lib_core.is_deferred_human_frame("channel_block_state", "streaming", true, 2, true), true)

  assert_eq(@lib_core.resolve_human_packet_ms(true, 42.0, false), 42.0)
  assert_eq(@lib_core.resolve_human_packet_ms(true, 0.0, true), 100.0)
  assert_eq(@lib_core.resolve_human_packet_ms(false, 0.0, false), 16.0)
  assert_eq(@lib_core.resolve_human_packet_ms(false, 0.0, true), 100.0)

  let st = @lib_core.create_human_packet_state()
  // Empty open stays buffered, starts timer
  assert_eq(@lib_core.human_packet_push(st, true, "channel_block_state", "b1", "streaming", true, 1, false, 50), "start_timer")
  // Second deferred frame buffers
  assert_eq(@lib_core.human_packet_push(st, true, "presence", "", "", false, 0, false, 20), "buffer")
  // First visible text flushes immediately
  assert_eq(@lib_core.human_packet_push(st, true, "channel_block_state", "b1", "streaming", true, 2, true, 30), "flush")
  assert_eq(@lib_core.human_packet_take(st), true)
  assert_eq(@lib_core.human_packet_take(st), false)
  // Second visible text on same block stays deferred
  assert_eq(@lib_core.human_packet_push(st, true, "channel_block_state", "b1", "streaming", true, 3, true, 30), "start_timer")
  // Terminal status flushes & removes b1
  assert_eq(@lib_core.human_packet_push(st, true, "channel_block_state", "b1", "persisted", false, 0, true, 30), "flush")
  ignore(@lib_core.human_packet_take(st))
  // Terminal status on unknown block still flushes cleanly
  assert_eq(@lib_core.human_packet_push(st, true, "channel_block_state", "b-unknown", "abandoned", false, 0, false, 10), "flush")
  ignore(@lib_core.human_packet_take(st))
  // Non-JSON raw frame flushes immediately
  assert_eq(@lib_core.human_packet_push(st, false, "", "", "", false, 0, false, 10), "flush")
  ignore(@lib_core.human_packet_take(st))
  // Char limit triggers flush
  assert_eq(@lib_core.human_packet_push(st, true, "channel_updated", "", "", false, 0, false, 1048576), "flush")
  ignore(@lib_core.human_packet_take(st))
  // Eviction after 256 visible blocks + frame count limit
  for i in 0..<260 {
    let act = @lib_core.human_packet_push(st, true, "channel_block_state", "blk-" + i.to_string(), "streaming", true, 2, true, 10)
    assert_eq(act, "flush")
    ignore(@lib_core.human_packet_take(st))
  }
  // Dispose ignores subsequent pushes
  assert_eq(@lib_core.human_packet_push(st, true, "presence", "", "", false, 0, false, 10), "start_timer")
  assert_eq(@lib_core.human_packet_dispose(st), true)
  assert_eq(@lib_core.human_packet_push(st, true, "presence", "", "", false, 0, false, 10), "ignore")
}

///|
test "user_facing_error covers all API, problem, desktop IPC, iOS, timeout, deadline, and defect branches" {
  assert_eq(@lib_core.is_abort_error_name("AbortError"), true)
  assert_eq(@lib_core.is_abort_error_name("CancelledError"), true)
  assert_eq(@lib_core.is_abort_error_name("TypeError"), false)

  assert_eq(@lib_core.is_session_ended_message("X. Your session has ended. Sign in again."), true)
  assert_eq(@lib_core.is_session_ended_message("other"), false)

  // Persistent transient offline & unavailable
  let e0 = @lib_core.classify_api_error(0, "network_error", "Failed", true, true, "", "couldn't load")
  assert_true(e0.retryable)
  assert_eq(e0.reference, Some("network_error"))
  let e503p = @lib_core.classify_api_error(503, "postgres_unavailable", "x", true, true, "", "Action!")
  assert_true(e503p.retryable)
  // Non-persistent transient offline, 504, busy, >=500, 401
  let e_off = @lib_core.classify_api_error(0, "request_failed", "", false, false, "", "Load")
  assert_eq(e_off.reference, None)
  let e504 = @lib_core.classify_api_error(504, "request_failed", "Request failed (504)", false, false, "", "Load")
  assert_eq(e504.reference, Some("HTTP 504"))
  let e_busy = @lib_core.classify_api_error(503, "busy", "busy", false, true, "", "Load")
  assert_true(e_busy.retryable)
  let e500 = @lib_core.classify_api_error(500, "internal_error", "Internal error", false, false, "ref-1", "Load")
  assert_eq(e500.report, Some("ref-1"))
  let e401 = @lib_core.classify_api_error(401, "not_authenticated", "expired", false, false, "", "Load")
  assert_eq(e401.requiresSignIn, true)
  // Specific readable message vs generic codes vs bare code vs placeholder
  let e_spec = @lib_core.classify_api_error(409, "space_exists", "space id already exists", false, false, "", "Save")
  assert_eq(e_spec.message, "Save. Space id already exists.")
  assert_eq(e_spec.retryable, true)
  let e403 = @lib_core.classify_api_error(403, "forbidden", "bad", false, false, "", "Save")
  assert_eq(e403.message, "Save. You don't have permission to do this.")
  let e404 = @lib_core.classify_api_error(404, "not_found", "missing", false, false, "", "Save")
  assert_eq(e404.message, "Save. It may have been deleted, or you no longer have access.")
  let e409 = @lib_core.classify_api_error(409, "conflict", "conflict", false, false, "", "Save")
  assert_eq(e409.retryable, true)
  let e413 = @lib_core.classify_api_error(413, "version_conflict", "too big", false, false, "", "Save")
  assert_eq(e413.message, "Save. It is too large.")
  let e400_read = @lib_core.classify_api_error(400, "idempotency_conflict", "Bad input value", false, false, "", "Save")
  assert_eq(e400_read.message, "Save. Bad input value.")
  let e400_bare = @lib_core.classify_api_error(400, "idempotency_mismatch", "bare_code_123", false, false, "", "Save")
  assert_true(e400_bare.message.length() > 0)
  let e400_ph = @lib_core.classify_api_error(400, "custom", "Request failed (400)", false, false, "", "Save")
  assert_true(e400_ph.message.length() > 0)
  let e400_non_digit = @lib_core.classify_api_error(400, "custom", "Request failed (abc)", false, false, "", "Save")
  assert_eq(e400_non_digit.message, "Save. Request failed (abc).")
  let e400_empty_parens = @lib_core.classify_api_error(400, "custom", "Request failed ()", false, false, "", "Save")
  assert_eq(e400_empty_parens.message, "Save. Request failed ().")
  let e_empty_spec = @lib_core.classify_api_error(400, "custom", "中文提示。", false, false, "", "   ")
  assert_eq(e_empty_spec.message, " 中文提示。")

  // UserFacingProblem deduplication
  let p1 = @lib_core.format_user_facing_problem("Sign in first", "Couldn't send", false, true)
  assert_eq(p1.message, "Couldn't send. Sign in first.")
  assert_eq(p1.requiresSignIn, true)
  let p2 = @lib_core.format_user_facing_problem("Couldn't send. Retry now.", "Couldn't send", true, false)
  assert_eq(p2.message, "Couldn't send. Retry now.")

  // Non-API errors
  let ios_ref = @lib_core.classify_non_api_error(
    "Couldn't complete the purchase",
    "Couldn't complete the purchase",
    true,
    true,
    "Error",
    "Your App Store subscription is bound to another Space. Rebinding is not supported.",
    false,
  )
  assert_eq(ios_ref.isDefect, false)
  assert_eq(ios_ref.error.retryable, false)

  let tmo = @lib_core.classify_non_api_error("Act", "Act", false, true, "TimeoutError", "timeout", false)
  assert_eq(tmo.isDefect, false)
  assert_eq(tmo.error.retryable, true)

  let ipc1 = @lib_core.classify_non_api_error(
    "Act",
    "Act",
    false,
    true,
    "Error",
    "Error invoking remote method 'desktop:add': TypeError: Bad path",
    false,
  )
  assert_eq(ipc1.isDefect, false)
  assert_eq(ipc1.error.message, "Act. Bad path.")

  let ipc2 = @lib_core.classify_non_api_error(
    "Act",
    "Act",
    false,
    true,
    "Error",
    "Error invoking remote method 'desktop:add': Plain refusal",
    false,
  )
  assert_eq(ipc2.isDefect, false)
  assert_eq(ipc2.error.message, "Act. Plain refusal.")

  // Malformed IPC strings fall through
  let bad_ipc1 = @lib_core.classify_non_api_error("Act", "Act", false, true, "Error", "Error invoking remote method '': x", false)
  assert_eq(bad_ipc1.isDefect, true)
  let bad_ipc2 = @lib_core.classify_non_api_error("Act", "Act", false, true, "Error", "Error invoking remote method 'a'", false)
  assert_eq(bad_ipc2.isDefect, true)
  let bad_ipc3 = @lib_core.classify_non_api_error("Act", "Act", false, true, "Error", "Error invoking remote method 'a'x: y", false)
  assert_eq(bad_ipc3.isDefect, true)
  let bad_ipc4 = @lib_core.classify_non_api_error("Act", "Act", false, true, "Error", "Error invoking remote method 'a': Error: ", false)
  assert_eq(bad_ipc4.isDefect, true)

  let dl = @lib_core.classify_non_api_error("Act", "Act", false, true, "MessageSendDeadlineError", "deadline", true)
  assert_eq(dl.isDefect, false)
  assert_eq(dl.error.retryable, true)
}

///|
test "product_tail_cache_persist_queue covers leading edge, trailing debounce, batching, hold, flush, purge, cancel" {
  assert_eq(@lib_core.persist_queue_should_delete_missing(-1), true)
  assert_eq(@lib_core.persist_queue_should_delete_missing(1), true)
  assert_eq(@lib_core.persist_queue_should_delete_missing(0), false)

  let q = @lib_core.create_persist_queue_state(250.0)
  // Empty channel or missing store -> noop
  assert_eq(@lib_core.persist_queue_schedule(q, "", true, 1000.0, true).action, "noop")
  assert_eq(@lib_core.persist_queue_schedule(q, "c1", true, 1000.0, false).action, "noop")

  // Leading edge immediate
  assert_eq(@lib_core.persist_queue_schedule(q, "c1", true, 1000.0, true).action, "flush_immediate")
  @lib_core.persist_queue_record_persisted(q, "c1", 1000.0)

  // Rapid follow-up -> trailing immediate timer
  let p_trail = @lib_core.persist_queue_schedule(q, "c1", true, 1050.0, true)
  assert_eq(p_trail.action, "start_immediate_timer")
  assert_eq(p_trail.delayMs, 200.0)

  // Duplicate immediate or background while immediate timer active -> noop
  assert_eq(@lib_core.persist_queue_schedule(q, "c1", true, 1060.0, true).action, "noop")
  assert_eq(@lib_core.persist_queue_schedule(q, "c1", false, 1060.0, true).action, "noop")

  // Immediate timer fires
  @lib_core.persist_queue_on_immediate_timer_fired(q, "c1")
  @lib_core.persist_queue_record_persisted(q, "c1", 1250.0)

  // Background scheduling starts batch timer once
  let p_bg1 = @lib_core.persist_queue_schedule(q, "bg1", false, 1260.0, true)
  assert_eq(p_bg1.action, "start_batch_timer")
  assert_eq(@lib_core.persist_queue_schedule(q, "bg2", false, 1270.0, true).action, "noop")
  assert_eq(@lib_core.persist_queue_schedule(q, "bg1", false, 1275.0, true).action, "noop")

  // Batch timer fires with store
  let batch_ids = @lib_core.persist_queue_on_batch_timer_fired(q, true)
  assert_eq(batch_ids.length(), 2)
  // Batch timer when empty
  assert_eq(@lib_core.persist_queue_on_batch_timer_fired(q, true).length(), 0)
  // Batch timer without store drops dirty
  ignore(@lib_core.persist_queue_schedule(q, "bg3", false, 1300.0, true))
  assert_eq(@lib_core.persist_queue_on_batch_timer_fired(q, false).length(), 0)

  // Hold timers + flushPending
  ignore(@lib_core.persist_queue_schedule(q, "c1", true, 1300.0, true))
  ignore(@lib_core.persist_queue_schedule(q, "bg4", false, 1300.0, true))
  let held = @lib_core.persist_queue_hold_timers(q)
  assert_eq(held.hasDirty, true)
  assert_eq(held.cancelBatch, true)
  assert_eq(held.cancelChannelIds.length(), 1)
  let flushed = @lib_core.persist_queue_flush_pending(q, true)
  assert_eq(flushed.flushChannelIds.length(), 2)
  assert_eq(@lib_core.persist_queue_flush_pending(q, true).flushChannelIds.length(), 0)
  // Flush without store
  ignore(@lib_core.persist_queue_schedule(q, "bg5", false, 1400.0, true))
  assert_eq(@lib_core.persist_queue_flush_pending(q, false).flushChannelIds.length(), 0)

  // Purge single channel (with & without timer) and purge all + cancel timers
  ignore(@lib_core.persist_queue_schedule(q, "c1", true, 1310.0, true))
  assert_eq(@lib_core.persist_queue_purge_channel(q, "c1"), true)
  assert_eq(@lib_core.persist_queue_purge_channel(q, "c1"), false)
  // Background dirty promoted to immediate removes from backgroundDirty, and flushPending drains active immediate timer directly
  ignore(@lib_core.persist_queue_schedule(q, "c2", false, 1450.0, true))
  assert_eq(@lib_core.persist_queue_schedule(q, "c2", true, 1460.0, true).action, "flush_immediate")
  @lib_core.persist_queue_record_persisted(q, "c2", 1460.0)
  assert_eq(@lib_core.persist_queue_schedule(q, "c2", true, 1470.0, true).action, "start_immediate_timer")
  let flushed_imm = @lib_core.persist_queue_flush_pending(q, true)
  assert_eq(flushed_imm.cancelChannelIds.length(), 1)
  assert_eq(flushed_imm.flushChannelIds.length(), 1)
  ignore(@lib_core.persist_queue_schedule(q, "bg6", false, 1500.0, true))
  let pa = @lib_core.persist_queue_purge_all(q)
  assert_eq(pa.cancelBatch, true)
  ignore(@lib_core.persist_queue_schedule(q, "bg7", false, 1600.0, true))
  let ct = @lib_core.persist_queue_cancel_timers(q)
  assert_eq(ct.cancelBatch, true)
}
