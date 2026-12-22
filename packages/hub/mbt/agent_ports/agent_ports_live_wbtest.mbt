///|
/// Comprehensive unit tests for `shared.mbt`, `live_watches.mbt`, and `live_output_engine.mbt`.

///|
test "shared helpers: whitespace, utf8, unicode, control chars, bounds, json, labels" {
  // Whitespace & trimming
  assert_true(trim_js("  \t\n\r\u{00A0}\u{FEFF}\u{2028}\u{2029}\u{2005}\u{3000}abc  ") == "abc")
  assert_true(trim_js("   ") == "")
  assert_true(slice_str("hello", -1, 100) == "hello")
  assert_true(slice_str("hello", 3, 2) == "")
  assert_true(slice_str("hello", 1, 4) == "ell")
  assert_true(to_ascii_lower("AbC-123_XYZ") == "abc-123_xyz")
  assert_true(str_starts_with("user:u1:d1", "user:u1:"))
  assert_false(str_starts_with("hi", "hello"))
  assert_false(str_starts_with("ab", "ac"))
  assert_true(str_has_whitespace("a b"))
  assert_false(str_has_whitespace("ab"))
  assert_true(str_has_control_char("a\u{0000}b"))
  assert_true(str_has_control_char("a\u{0085}b"))
  assert_false(str_has_control_char("clean text"))
  // Unicode code point count & UTF-8 byte length (ASCII, 2-byte, 3-byte, 4-byte surrogate pair, lone surrogate)
  assert_eq(unicode_code_point_count("abc"), 3)
  assert_eq(unicode_code_point_count("a😀b"), 3)
  assert_eq(utf8_byte_length("a"), 1)
  assert_eq(utf8_byte_length("é"), 2)
  assert_eq(utf8_byte_length("中"), 3)
  assert_eq(utf8_byte_length("😀"), 4)
  // Bounded text / single line / id validators
  assert_true(bounded_text_check("ch-1", 10))
  assert_false(bounded_text_check("", 10))
  assert_false(bounded_text_check(" ch-1", 10))
  assert_false(bounded_text_check("123456", 5))
  assert_true(bounded_single_line_str("ok line", 10))
  assert_false(bounded_single_line_str("bad\nline", 20))
  assert_false(bounded_single_line_str(" pad ", 20))
  assert_true(is_valid_card_request_id("req_1-AZ"))
  assert_false(is_valid_card_request_id(""))
  assert_false(is_valid_card_request_id("bad:id"))
  assert_true(is_valid_activity_message_id("act.1_2-A"))
  assert_false(is_valid_activity_message_id(""))
  assert_false(is_valid_activity_message_id("bad:id"))
  // Label & @ replacement
  assert_eq(sanitize_parameter_label("@claude:1`test\r\n"), "claude:1 test")
  assert_eq(sanitize_parameter_label("@@`\r\n"), "The agent")
  assert_eq(replace_at_signs_fullwidth("ping @alice and ＠bob"), "ping \u{FE6B}alice and \u{FE6B}bob")
  assert_eq(truncate_str("abcdef", 3), "abc")
  assert_eq(truncate_str("ab", 5), "ab")
  // Numbers & status helpers
  assert_true(is_safe_nonneg_int_double(0.0))
  assert_true(is_safe_pos_int_double(1.0))
  assert_false(is_safe_pos_int_double(0.0))
  assert_false(is_safe_integer_double(1.5))
  assert_true(is_live_agent_status_str("online"))
  assert_true(is_live_agent_status_str("busy"))
  assert_true(is_live_agent_status_str("idle"))
  assert_false(is_live_agent_status_str("offline"))
  assert_true(is_active_working_verb("reading"))
  assert_true(is_active_working_verb("thinking"))
  assert_true(is_active_working_verb("editing"))
  assert_true(is_active_working_verb("writing"))
  assert_true(is_active_working_verb("tool"))
  assert_true(is_active_working_verb("waiting"))
  assert_false(is_active_working_verb("idle"))
  // JSON helpers
  assert_true(parse_json_safe("{invalid") is None)
  assert_true(parse_json_obj("[]") is None)
  assert_true(parse_json_arr("{}") is None)
  let m = parse_json_obj("{\"a\":\" x \",\"b\":\"\",\"n\":3,\"t\":true,\"f\":false,\"z\":null,\"o\":{}}").unwrap()
  assert_eq(json_get_trimmed_nonempty(m, "a"), Some("x"))
  assert_eq(json_get_trimmed_nonempty(m, "b"), None)
  assert_eq(json_get_trimmed_nonempty(m, "missing"), None)
  assert_eq(json_get_num(m, "n"), Some(3.0))
  assert_eq(json_get_num(m, "a"), None)
  assert_eq(json_get_bool(m, "t"), Some(true))
  assert_eq(json_get_bool(m, "f"), Some(false))
  assert_eq(json_get_bool(m, "a"), None)
  assert_true(json_get_obj(m, "o") is Some(_))
  assert_true(json_get_obj(m, "a") is None)
  assert_true(json_is_absent_or_null(m, "z"))
  assert_true(json_is_absent_or_null(m, "missing"))
  assert_false(json_is_absent_or_null(m, "a"))
  let merged = merge_unique_strings(["u1", "u2"], ["u2", "u3"])
  assert_eq(merged.length(), 3)
  let same = merge_unique_strings(["u1"], [])
  assert_eq(same.length(), 1)
}

///|
test "live_watches: hydrate, grant, space move, capacity, renewal, forgetSpace, parsers" {
  let w = live_watches_create()
  // Invalid JSON / malformed entries
  assert_eq(live_watches_hydrate_json(w, "not-array", 1000.0), 0)
  let bad_and_good = "[123,[\"short\"],[\" \",\"sp1\",[]],[\"ch1\",\"sp1\",[\"bad\",[\"u0\"],[\"u_exp\",900],[\"u1\",5000,1000,1,1],[\"u2\",5000,null,0,0],[\"u3\",5000,1500,1]]]]"
  assert_eq(live_watches_hydrate_json(w, bad_and_good, 1000.0), 1)
  assert_true(live_watches_has(w, "ch1", "u1", 1000.0))
  assert_false(live_watches_has(w, "ch1", "u_exp", 1000.0))
  assert_false(live_watches_has(w, "missing", "u1", 1000.0))
  assert_false(live_watches_has(w, "ch1", "missing", 1000.0))
  assert_true(live_watches_can_write(w, "ch1", "u1", 1000.0))
  assert_false(live_watches_can_write(w, "ch1", "u2", 1000.0))
  assert_false(live_watches_can_write(w, "ch1", "u3", 1000.0))
  assert_false(live_watches_can_write(w, "missing", "u1", 1000.0))
  assert_false(live_watches_can_write(w, "ch1", "missing", 1000.0))
  // Local renewal
  let r1 = live_watches_can_renew_locally(w, "ch1", "u1", 2000.0)
  assert_true(r1.canRenew)
  assert_eq(r1.spaceId, "sp1")
  assert_eq(r1.authAt, 1000.0)
  let r_expired_auth = live_watches_can_renew_locally(w, "ch1", "u1", 301000.0)
  assert_false(r_expired_auth.canRenew)
  assert_false(live_watches_can_renew_locally(w, "missing", "u1", 2000.0).canRenew)
  assert_false(live_watches_can_renew_locally(w, "ch1", "missing", 2000.0).canRenew)
  assert_false(live_watches_can_renew_locally(w, "ch1", "u2", 2000.0).canRenew)
  assert_eq(live_watches_remaining_ms(w, "ch1", 2000.0), 3000.0)
  assert_eq(live_watches_remaining_ms(w, "missing", 2000.0), 0.0)
  // Grant: preserve previous options when omitted, and space change evicts old watchers
  let g1 = live_watches_grant(w, {
    channelId: "ch1",
    spaceId: "sp1",
    userId: "u1",
    nowMs: 2000.0,
    watchTtlMs: 30000.0,
    hasAuthAt: false,
    authAt: 0.0,
    hasLocalOnly: false,
    localOnly: false,
    hasCanWrite: false,
    canWrite: false,
  })
  assert_true(g1.granted)
  assert_true(live_watches_can_write(w, "ch1", "u1", 25000.0))
  // Grant with authAt only (no localOnly, no canWrite)
  let g_auth = live_watches_grant(w, {
    channelId: "ch2",
    spaceId: "sp2",
    userId: "u_a",
    nowMs: 2000.0,
    watchTtlMs: 30000.0,
    hasAuthAt: true,
    authAt: 2000.0,
    hasLocalOnly: false,
    localOnly: false,
    hasCanWrite: false,
    canWrite: false,
  })
  assert_true(g_auth.granted)
  // Grant plain watcher (no options)
  let g_plain = live_watches_grant(w, {
    channelId: "ch2",
    spaceId: "sp2",
    userId: "u_p",
    nowMs: 2000.0,
    watchTtlMs: 30000.0,
    hasAuthAt: false,
    authAt: 0.0,
    hasLocalOnly: false,
    localOnly: false,
    hasCanWrite: false,
    canWrite: false,
  })
  assert_true(g_plain.granted)
  // Grant with localOnly=true & no authAt (covers null tuple serialization branch)
  let g_loc = live_watches_grant(w, {
    channelId: "ch2",
    spaceId: "sp2",
    userId: "u_loc",
    nowMs: 2000.0,
    watchTtlMs: 30000.0,
    hasAuthAt: false,
    authAt: 0.0,
    hasLocalOnly: true,
    localOnly: true,
    hasCanWrite: false,
    canWrite: false,
  })
  assert_true(g_loc.granted)
  // Space move resets channel watchers
  let g_move = live_watches_grant(w, {
    channelId: "ch1",
    spaceId: "sp_new",
    userId: "u_new",
    nowMs: 3000.0,
    watchTtlMs: 30000.0,
    hasAuthAt: true,
    authAt: 3000.0,
    hasLocalOnly: true,
    localOnly: true,
    hasCanWrite: true,
    canWrite: true,
  })
  assert_true(g_move.granted)
  assert_false(live_watches_has(w, "ch1", "u1", 3000.0))
  assert_true(live_watches_has(w, "ch1", "u_new", 3000.0))
  // Forget space: unknown space returns changed=false; known space deletes
  assert_false(live_watches_forget_space(w, "unknown_sp", 3000.0).changed)
  let f1 = live_watches_forget_space(w, "sp_new", 3000.0)
  assert_true(f1.changed)
  assert_false(f1.shouldDeleteStorage)
  let f2 = live_watches_forget_space(w, "sp2", 3000.0)
  assert_true(f2.changed)
  assert_true(f2.shouldDeleteStorage)
  assert_eq(live_watches_watchers(w, "ch2", 3000.0).length(), 0)
  // Capacity bounds: 64 watchers per channel & 256 channels
  let w_cap = live_watches_create()
  for i = 0; i < 64; i = i + 1 {
    let r = live_watches_grant(w_cap, {
      channelId: "full-ch",
      spaceId: "sp",
      userId: "u" + i.to_string(),
      nowMs: 100.0,
      watchTtlMs: 50.0,
      hasAuthAt: false,
      authAt: 0.0,
      hasLocalOnly: false,
      localOnly: false,
      hasCanWrite: false,
      canWrite: false,
    })
    assert_true(r.granted)
  }
  // 65th watcher at now=110 rejected
  assert_false(
    live_watches_grant(w_cap, {
      channelId: "full-ch",
      spaceId: "sp",
      userId: "u64",
      nowMs: 110.0,
      watchTtlMs: 50.0,
      hasAuthAt: false,
      authAt: 0.0,
      hasLocalOnly: false,
      localOnly: false,
      hasCanWrite: false,
      canWrite: false,
    }).granted,
  )
  // At now=200 all 64 expired -> 65th succeeds and re-inserts channel
  assert_true(
    live_watches_grant(w_cap, {
      channelId: "full-ch",
      spaceId: "sp",
      userId: "u64",
      nowMs: 200.0,
      watchTtlMs: 50.0,
      hasAuthAt: false,
      authAt: 0.0,
      hasLocalOnly: false,
      localOnly: false,
      hasCanWrite: false,
      canWrite: false,
    }).granted,
  )
  // Channel capacity 256
  let w_ch = live_watches_create()
  for i = 0; i < 256; i = i + 1 {
    let _ = live_watches_grant(w_ch, {
      channelId: "c" + i.to_string(),
      spaceId: "sp",
      userId: "u1",
      nowMs: 100.0,
      watchTtlMs: 50.0,
      hasAuthAt: false,
      authAt: 0.0,
      hasLocalOnly: false,
      localOnly: false,
      hasCanWrite: false,
      canWrite: false,
    })
  }
  assert_false(
    live_watches_grant(w_ch, {
      channelId: "c256",
      spaceId: "sp",
      userId: "u1",
      nowMs: 110.0,
      watchTtlMs: 50.0,
      hasAuthAt: false,
      authAt: 0.0,
      hasLocalOnly: false,
      localOnly: false,
      hasCanWrite: false,
      canWrite: false,
    }).granted,
  )
  // Expired channels allow new channel at now=200
  assert_true(
    live_watches_grant(w_ch, {
      channelId: "c256",
      spaceId: "sp",
      userId: "u1",
      nowMs: 200.0,
      watchTtlMs: 50.0,
      hasAuthAt: false,
      authAt: 0.0,
      hasLocalOnly: false,
      localOnly: false,
      hasCanWrite: false,
      canWrite: false,
    }).granted,
  )
  // parseChannelLiveWatchJson
  assert_true(parse_channel_live_watch_json("{\"channelId\":\"c1\",\"spaceId\":\"s1\",\"userId\":\"u1\"}").valid)
  assert_false(parse_channel_live_watch_json("[]").valid)
  assert_false(parse_channel_live_watch_json("{\"channelId\":\" c1\",\"spaceId\":\"s1\",\"userId\":\"u1\"}").valid)
  assert_false(parse_channel_live_watch_json("{\"channelId\":\"c1\",\"spaceId\":123,\"userId\":\"u1\"}").valid)
  assert_false(parse_channel_live_watch_json("{\"channelId\":\"c1\",\"spaceId\":\"s1\"}").valid)
  // parseLiveOutputFrameJson: valid full tool frame, writing frame, and all rejection paths
  let ok_tool = parse_live_output_frame_json({
    rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"seg1\",\"seq\":2,\"state\":\"tool\",\"append\":\"hi\",\"toolName\":\"bash\",\"toolDetail\":\"run ls\",\"toolDiff\":\"+a\\n-b\",\"workMessageId\":\"w1\",\"anchorMessageId\":\"a1\",\"phaseSince\":123,\"replyMessageId\":\"r1\",\"replyToMessageId\":\"rt1\",\"replyAfterMessageId\":\"ra1\",\"editMessageId\":\"e1\",\"editMode\":\"replace\",\"replyAbandoned\":false}",
    appendMaxChars: 100,
    toolDetailMaxChars: 50,
    toolDiffMaxChars: 200,
    hasWorkingPresence: true,
    workingPresenceValid: true,
    workingPresenceJson: "{\"verb\":\"running_tool\"}",
  })
  assert_true(ok_tool.valid)
  assert_eq(ok_tool.state, "tool")
  assert_true(ok_tool.hasPhaseSince)
  // Reject invalid states, bad seq, conflicting after+under, bad editMode, toolDetail on non-tool, control char in diff, bad wp
  assert_false(parse_live_output_frame_json({ rawJson: "[]", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":0,\"state\":\"thinking\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: true, workingPresenceValid: false, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":-1,\"state\":\"thinking\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":0,\"state\":\"bad\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":0,\"state\":\"writing\",\"append\":\"too long string\"}", appendMaxChars: 5, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":0,\"state\":\"writing\",\"replyAfterMessageId\":\"a\",\"replyUnderMessageId\":\"b\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":0,\"state\":\"writing\",\"editMode\":\"replace\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":0,\"state\":\"writing\",\"toolDetail\":\"x\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":0,\"state\":\"tool\",\"toolDiff\":\"\\u0000\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":0,\"state\":\"tool\",\"toolDiff\":\"   \"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":0,\"state\":\"tool\",\"toolDiff\":\"123456\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 5, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":0,\"state\":\"idle\",\"phaseSince\":-5}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":0,\"state\":\"idle\",\"replyAbandoned\":\"yes\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":0,\"state\":\"idle\",\"toolName\":123}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
}

///|
test "live_output_engine: block states, human presence, drafts, attention routing, frames, hydration, drops" {
  let watches = live_watches_create()
  let _ = live_watches_grant(watches, {
    channelId: "ch1",
    spaceId: "sp1",
    userId: "u1",
    nowMs: 1000.0,
    watchTtlMs: 60000.0,
    hasAuthAt: false,
    authAt: 0.0,
    hasLocalOnly: false,
    localOnly: false,
    hasCanWrite: false,
    canWrite: false,
  })
  let eng = live_output_create()
  // Block state probe + apply_full + apply_delta + forget + non-streaming
  assert_false(live_output_probe_block_state(eng, "ch1", "b1").hasLocal)
  let e_open = live_output_apply_block_state_json(
    eng,
    watches,
    "{\"type\":\"channel_block_state\",\"channelId\":\"ch1\",\"blockId\":\"b1\",\"status\":\"streaming\",\"entityVersion\":1,\"liveRev\":1,\"body\":\"\",\"from\":{\"kind\":\"agent\"},\"placement\":{\"mode\":\"append\"},\"since\":1000}",
    "apply_full",
    false,
    1000.0,
    ["u2"],
  )
  assert_eq(e_open.recipients.length(), 2)
  assert_false(e_open.immediate)
  let probe1 = live_output_probe_block_state(eng, "ch1", "b1")
  assert_true(probe1.hasLocal)
  assert_false(probe1.hadVisibleText)
  let e_delta = live_output_apply_block_state_json(
    eng,
    watches,
    "{\"type\":\"channel_block_state\",\"channelId\":\"ch1\",\"blockId\":\"b1\",\"status\":\"streaming\",\"entityVersion\":1,\"liveRev\":2,\"append\":\"Hello\"}",
    "apply_delta",
    false,
    1100.0,
    [],
  )
  assert_true(e_delta.immediate)
  assert_eq(live_output_block_state_snapshots_json(eng, "ch1").length(), 1)
  // apply_full preserving from/placement/since when omitted
  let _ = live_output_apply_block_state_json(
    eng,
    watches,
    "{\"type\":\"channel_block_state\",\"channelId\":\"ch1\",\"blockId\":\"b1\",\"status\":\"streaming\",\"entityVersion\":1,\"liveRev\":3,\"body\":\"Hello world\"}",
    "apply_full",
    true,
    1200.0,
    [],
  )
  let e_persisted = live_output_apply_block_state_json(
    eng,
    watches,
    "{\"type\":\"channel_block_state\",\"channelId\":\"ch1\",\"blockId\":\"b1\",\"status\":\"persisted\",\"entityVersion\":1,\"liveRev\":4}",
    "ignore",
    true,
    1300.0,
    [],
  )
  assert_true(e_persisted.immediate)
  assert_eq(live_output_block_state_snapshots_json(eng, "ch1").length(), 0)
  assert_false(live_output_forget_block_state(eng, "ch1", "b1"))
  // Human presence + probe + editing block ids + idle clear + expiry
  assert_false(live_output_probe_prev_human_presence(eng, "ch1", "user:u1").hasPrev)
  let hp = live_output_apply_human_presence_json(
    eng,
    watches,
    "{\"channelId\":\"ch1\",\"userId\":\"u1\",\"userName\":\"Alice\"}",
    "{\"verb\":\"editing\",\"blockId\":\"blk1\",\"object\":\"doc\"}",
    "user:u1",
    1000.0,
    5000.0,
    1000.0,
    [],
  )
  assert_eq(hp.recipients.length(), 1)
  let prev_hp = live_output_probe_prev_human_presence(eng, "ch1", "user:u1")
  assert_true(prev_hp.hasPrev)
  assert_eq(prev_hp.verb, "editing")
  assert_eq(live_output_active_human_presence_json(eng, "ch1", 2000.0).length(), 1)
  assert_eq(live_output_active_human_editing_block_ids(eng, "ch1", 2000.0, []).length(), 1)
  // Human waiting presence
  let _ = live_output_apply_human_presence_json(
    eng,
    watches,
    "{\"channelId\":\"ch1\",\"userId\":\"u2\"}",
    "{\"verb\":\"waiting\",\"waitingOn\":{\"kind\":\"human\"}}",
    "user:u2",
    1000.0,
    5000.0,
    1000.0,
    [],
  )
  // Human draft: edit active -> sets editing; inactive -> releases editing; commit clear; disconnect clear
  let d1 = live_output_apply_human_draft_json(
    eng,
    watches,
    "{\"channelId\":\"ch1\",\"userId\":\"u1\",\"userName\":\"Alice\"}",
    "{\"draftId\":\"d1\",\"mode\":\"edit\",\"blockId\":\"blk1\",\"active\":true,\"body\":\"hi\"}",
    "user:u1:d1",
    5000.0,
    1000.0,
    [],
    [],
  )
  assert_eq(d1.presenceAction, "set_editing")
  assert_eq(d1.presenceBlockId, "blk1")
  assert_eq(live_output_list_drafts_for_expiry(eng, "ch1").length(), 1)
  assert_eq(live_output_active_drafts_json(eng, "ch1", []).length(), 1)
  // Still editing -> should NOT release
  assert_false(live_output_should_release_editing(eng, "ch1", "u1", "user:u1", "blk1", []))
  // Commit clear edit draft
  let cc = live_output_clear_human_draft_for_commit(eng, watches, "ch1", "u1", "edit", "blk1", "", "", 1500.0, [])
  assert_eq(cc.clearedFramesJson.length(), 1)
  assert_true(live_output_should_release_editing(eng, "ch1", "u1", "user:u1", "blk1", []))
  assert_false(live_output_should_release_editing(eng, "ch1", "u1", "user:u1", "", []))
  // Clear to idle
  let _ = live_output_apply_human_presence_json(
    eng,
    watches,
    "{\"channelId\":\"ch1\",\"userId\":\"u1\"}",
    "{\"verb\":\"idle\"}",
    "user:u1",
    1500.0,
    5000.0,
    1500.0,
    [],
  )
  assert_false(live_output_should_release_editing(eng, "ch1", "u1", "user:u1", "blk1", []))
  // Insert draft + clearHumanDrafts on disconnect + inactive draft
  let _ = live_output_apply_human_draft_json(
    eng,
    watches,
    "{\"channelId\":\"ch1\",\"userId\":\"u1\",\"userName\":\"Alice\"}",
    "{\"draftId\":\"d2\",\"mode\":\"insert\",\"afterBlockId\":\"a1\",\"active\":true,\"body\":\"new\"}",
    "user:u1:d2",
    5000.0,
    1600.0,
    [],
    [],
  )
  let disc = live_output_clear_human_drafts(eng, "u1", 1700.0)
  assert_eq(disc.length(), 1)
  let _ = live_output_apply_human_draft_json(
    eng,
    watches,
    "{\"channelId\":\"ch1\",\"userId\":\"u1\"}",
    "{\"draftId\":\"d3\",\"mode\":\"edit\",\"blockId\":\"blk2\",\"active\":true,\"body\":\"x\"}",
    "user:u1:d3",
    5000.0,
    1800.0,
    [],
    [],
  )
  let d_off = live_output_apply_human_draft_json(
    eng,
    watches,
    "{\"channelId\":\"ch1\",\"userId\":\"u1\"}",
    "{\"draftId\":\"d3\",\"mode\":\"edit\",\"active\":false}",
    "user:u1:d3",
    5000.0,
    1900.0,
    [],
    [],
  )
  assert_eq(d_off.presenceAction, "release_editing")
  assert_eq(d_off.presenceBlockId, "blk2")
  // Expiry prunes human presence
  assert_eq(live_output_active_human_presence_json(eng, "ch1", 10000.0).length(), 0)
  // Agent locus, anchor, pre-plan, sanitize, build attention, instance live, seed resting, clear agent, route event
  live_output_set_agent_host_channel(eng, "inst1", "ch1")
  assert_eq(live_output_get_agent_host_channel(eng, "inst1"), "ch1")
  live_output_sync_agent_locus(eng, "inst1", true, "channel", "ch1", "blkA", true, 5, true, 10)
  let anc = live_output_get_agent_anchor(eng, "inst1", "ch1")
  assert_true(anc.found)
  assert_eq(anc.charOffset, 5)
  assert_false(live_output_get_agent_anchor(eng, "inst1", "other").found)
  let pre = live_output_pre_plan_frame_json(
    eng,
    "{\"instanceId\":\"inst1\",\"channelId\":\"ch1\",\"activeMessageId\":\"m1\"}",
    "{\"channelId\":\"ch1\",\"state\":\"writing\",\"replyMessageId\":\"r1\",\"workingPresence\":{\"blockId\":\"w1\"},\"workMessageId\":\"w1\"}",
    "",
  )
  assert_true(pre.isWritingFrame)
  assert_true(pre.wpMatchesWorkBlock)
  let san = live_output_sanitize_frame_json(
    eng,
    "{\"instanceId\":\"inst1\",\"channelId\":\"ch1\",\"activeMessageId\":\"m1\"}",
    "{\"channelId\":\"ch1\",\"state\":\"writing\",\"phaseSince\":500,\"workingPresence\":{\"blockId\":\"w1\"}}",
    pre,
    "keep_attention_anchor",
    "idle",
  )
  assert_true(san.hasExplicitPhaseSince)
  assert_true(san.hasRestoredCharOffset)
  let att = live_output_build_frame_attention(
    false,
    false,
    "idle",
    "ch1",
    san,
    "{\"actor\":{\"kind\":\"agent\",\"id\":\"inst1\"},\"verb\":\"writing\",\"object\":\"reply\"}",
    2000.0,
  )
  assert_false(att.keepWaiting)
  let att_wait = live_output_build_frame_attention(
    true,
    true,
    "waiting",
    "ch1",
    san,
    "{\"actor\":{\"kind\":\"agent\",\"id\":\"inst1\"},\"verb\":\"idle\"}",
    2000.0,
  )
  assert_true(att_wait.keepWaiting)
  let live_msg = live_output_build_instance_live_json(san.effectiveFrameJson, "inst1", "claude:1", true, "writing", 1500.0)
  assert_true(parse_json_obj(live_msg) is Some(_))
  // Seed resting & clear agent (both leave and rest returning from page)
  assert_false(live_output_plan_seed_resting(eng, "inst1", "ch1", "claude:1", "b0", true, 2000.0).shouldPush)
  assert_true(live_output_plan_seed_resting(eng, "inst1", "ch1", "claude:1", "b0", false, 2000.0).shouldPush)
  assert_false(live_output_plan_seed_resting(eng, "inst2", "ch1", "", "", false, 2000.0).shouldPush)
  let cl_rest = live_output_plan_clear_agent(eng, "inst1", "ch1", true, true, "page", "pg1", 2100.0)
  assert_true(cl_rest.shouldPush)
  let cl_leave = live_output_plan_clear_agent(eng, "inst1", "ch1", false, true, "channel", "ch1", 2100.0)
  assert_true(cl_leave.shouldPush)
  // Route attention events (channel & page)
  let r_ch = live_output_route_attention_event_json(
    eng,
    watches,
    "inst1",
    "{\"container\":{\"kind\":\"channel\",\"id\":\"ch1\"},\"record\":{\"verb\":\"writing\"}}",
    true,
    2000.0,
    [],
  )
  assert_true(r_ch.shouldBroadcast)
  let r_pg = live_output_route_attention_event_json(
    eng,
    watches,
    "inst1",
    "{\"container\":{\"kind\":\"page\",\"id\":\"pg1\"},\"record\":{\"verb\":\"editing\"}}",
    true,
    2000.0,
    [],
  )
  assert_true(r_pg.shouldBroadcast)
  let r_pg_idle = live_output_route_attention_event_json(
    eng,
    watches,
    "inst1",
    "{\"container\":{\"kind\":\"page\",\"id\":\"pg1\"},\"record\":{\"verb\":\"idle\"}}",
    true,
    2000.0,
    [],
  )
  assert_false(r_pg_idle.shouldBroadcast)
  // Sync null locus clears host channel & anchor
  live_output_sync_agent_locus(eng, "inst1", false, "", "", "", false, 0, false, 0)
  assert_eq(live_output_get_agent_host_channel(eng, "inst1"), "")
  assert_false(live_output_get_agent_anchor(eng, "inst1", "").found)
  // Hydrate attention plan (rest, focus, pruned bad entries, live filter)
  let hyd = live_output_plan_hydrate_attention(
    [
      "bad",
      "{\"container\":{\"kind\":\"bad\",\"id\":\"c1\"}}",
      "{\"container\":{\"kind\":\"channel\",\"id\":\"ch1\"}}",
      "{\"container\":{\"kind\":\"channel\",\"id\":\"ch1\"}}",
      "{\"container\":{\"kind\":\"page\",\"id\":\"pg1\"}}",
      "{\"container\":{\"kind\":\"channel\",\"id\":\"ch1\"}}",
    ],
    [
      "",
      "",
      "{\"actor\":{\"kind\":\"agent\",\"id\":\"a1\"},\"verb\":\"idle\",\"blockId\":\"b1\",\"since\":100,\"charOffset\":1,\"charEnd\":2}",
      "{\"actor\":{\"kind\":\"agent\",\"id\":\"a2\"},\"verb\":\"idle\",\"since\":100}",
      "{\"actor\":{\"kind\":\"agent\",\"id\":\"a3\"},\"verb\":\"editing\",\"blockId\":\"b2\",\"object\":\"doc\",\"since\":200}",
      "{\"actor\":{\"kind\":\"agent\",\"id\":\"dead\"},\"verb\":\"writing\",\"since\":300}",
    ],
    true,
    ["a1", "a2", "a3"],
  )
  assert_true(hyd.pruned)
  assert_eq(hyd.items.length(), 2)
  // Drop reporting rate limit
  let dr1 = live_output_record_drop(eng, "invalid", 1000.0)
  assert_false(dr1.shouldReport)
  let dr2 = live_output_record_drop(eng, "wrongChannel", 70000.0)
  assert_true(dr2.shouldReport)
  assert_eq(dr2.invalid, 1)
  assert_eq(dr2.wrongChannel, 1)
  assert_eq(live_output_merge_recipients(["u1"], ["u2"]).length(), 2)
}

///|
test "live_watches & live_output_engine: edge cases for high coverage" {
  // Hydrate malformed types & >64 watchers + >256 channels
  let w = live_watches_create()
  assert_eq(
    live_watches_hydrate_json(
      w,
      "[[123,\"sp\",[]],[\"c1\",123,[]],[\"c1\",\"sp\",123],[\"c1\",\"sp\",[[123,9000],[\"u1\",\"bad\"]]]]",
      1000.0,
    ),
    0,
  )
  let many_watchers = StringBuilder()
  many_watchers.write_string("[[\"cw\",\"sp\",[")
  for i = 0; i < 66; i = i + 1 {
    if i > 0 { many_watchers.write_string(",") }
    many_watchers.write_string("[\"u" + i.to_string() + "\",9000]")
  }
  many_watchers.write_string("]]]")
  assert_eq(live_watches_hydrate_json(w, many_watchers.to_string(), 1000.0), 1)
  assert_eq(live_watches_watchers(w, "cw", 1000.0).length(), 64)
  let many_ch = StringBuilder()
  many_ch.write_string("[")
  for i = 0; i < 258; i = i + 1 {
    if i > 0 { many_ch.write_string(",") }
    many_ch.write_string("[\"ch_" + i.to_string() + "\",\"sp\",[[\"u1\",9000]]]")
  }
  many_ch.write_string("]")
  let w2 = live_watches_create()
  assert_eq(live_watches_hydrate_json(w2, many_ch.to_string(), 1000.0), 256)
  // parseChannelLiveWatchJson missing channelId
  assert_false(parse_channel_live_watch_json("{\"spaceId\":\"s1\",\"userId\":\"u1\"}").valid)
  // parseLiveOutputFrameJson missing required fields & wrong field types
  assert_false(parse_live_output_frame_json({ rawJson: "{\"segmentId\":\"s\",\"seq\":0,\"state\":\"idle\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c\",\"seq\":0,\"state\":\"idle\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c\",\"segmentId\":\"s\",\"state\":\"idle\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":0}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":0,\"state\":\"idle\",\"append\":123}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":0,\"state\":\"idle\",\"toolName\":\" bad \"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":0,\"state\":\"idle\",\"phaseSince\":\"bad\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":0,\"state\":\"tool\",\"toolDetail\":123}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":0,\"state\":\"tool\",\"toolDiff\":123}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: false, workingPresenceValid: true, workingPresenceJson: "" }).valid)
  assert_false(parse_live_output_frame_json({ rawJson: "{\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":0,\"state\":\"idle\"}", appendMaxChars: 10, toolDetailMaxChars: 10, toolDiffMaxChars: 10, hasWorkingPresence: true, workingPresenceValid: true, workingPresenceJson: "{bad" }).valid)
  // live_output_engine edge cases
  let eng = live_output_create()
  let watches = live_watches_create()
  assert_eq(live_output_list_drafts_for_expiry(eng, "empty").length(), 0)
  assert_eq(live_output_active_drafts_json(eng, "empty", []).length(), 0)
  assert_eq(live_output_clear_human_draft_for_commit(eng, watches, "empty", "u1", "edit", "b1", "", "", 100.0, []).clearedFramesJson.length(), 0)
  // Human presence idle clears empty channel map; should_release false when verb != editing
  let _ = live_output_apply_human_presence_json(eng, watches, "{\"channelId\":\"c1\",\"userId\":\"u1\"}", "{\"verb\":\"reading\",\"blockId\":\"b1\"}", "user:u1", 100.0, 5000.0, 100.0, [])
  assert_false(live_output_should_release_editing(eng, "c1", "u1", "user:u1", "b1", []))
  let _ = live_output_apply_human_presence_json(eng, watches, "{\"channelId\":\"c1\",\"userId\":\"u1\"}", "{\"verb\":\"idle\"}", "user:u1", 100.0, 5000.0, 100.0, [])
  // Active edit draft included in activeHumanEditingBlockIds, then pruned by expired key
  let _ = live_output_apply_human_draft_json(eng, watches, "{\"channelId\":\"c1\",\"userId\":\"u1\"}", "{\"draftId\":\"d1\",\"mode\":\"edit\",\"blockId\":\"b9\",\"active\":true}", "user:u1:d1", 5000.0, 100.0, [], [])
  assert_eq(live_output_active_human_editing_block_ids(eng, "c1", 100.0, []).length(), 1)
  assert_eq(live_output_active_drafts_json(eng, "c1", ["user:u1:d1"]).length(), 0)
  // Inactive draft with no prior blockId -> presenceAction == "none"
  let d_none = live_output_apply_human_draft_json(eng, watches, "{\"channelId\":\"c1\",\"userId\":\"u1\"}", "{\"draftId\":\"d_none\",\"mode\":\"insert\",\"active\":false}", "user:u1:d_none", 5000.0, 100.0, [], [])
  assert_eq(d_none.presenceAction, "none")
  // Commit clear insert mode + non-matching prefix + no match
  let _ = live_output_apply_human_draft_json(eng, watches, "{\"channelId\":\"c1\",\"userId\":\"u2\"}", "{\"draftId\":\"d_other\",\"mode\":\"insert\",\"afterBlockId\":\"a1\",\"active\":true}", "user:u2:d_other", 5000.0, 100.0, [], [])
  let _ = live_output_apply_human_draft_json(eng, watches, "{\"channelId\":\"c1\",\"userId\":\"u1\"}", "{\"draftId\":\"d_ins\",\"mode\":\"insert\",\"afterBlockId\":\"a1\",\"underBlockId\":\"\",\"active\":true}", "user:u1:d_ins", 5000.0, 100.0, [], [])
  assert_eq(live_output_clear_human_draft_for_commit(eng, watches, "c1", "u1", "insert", "", "wrong", "", 200.0, []).clearedFramesJson.length(), 0)
  assert_eq(live_output_clear_human_draft_for_commit(eng, watches, "c1", "u1", "insert", "", "a1", "", 200.0, []).clearedFramesJson.length(), 1)
  // Fill 64 drafts and trigger expiry prune path on 65th
  let exp_keys : Array[String] = []
  for i = 0; i < 64; i = i + 1 {
    let k = "user:u9:d" + i.to_string()
    exp_keys.push(k)
    let _ = live_output_apply_human_draft_json(eng, watches, "{\"channelId\":\"c_full\",\"userId\":\"u9\"}", "{\"draftId\":\"d" + i.to_string() + "\",\"mode\":\"insert\",\"active\":true}", k, 5000.0, 100.0, [], [])
  }
  let _ = live_output_apply_human_draft_json(eng, watches, "{\"channelId\":\"c_full\",\"userId\":\"u9\"}", "{\"draftId\":\"d64\",\"mode\":\"insert\",\"active\":true}", "user:u9:d64", 5000.0, 200.0, FixedArray::from_array(exp_keys), [])
  // Route attention events: bad json, missing container, missing record, empty watchers, missing host channel
  assert_false(live_output_route_attention_event_json(eng, watches, "i1", "bad", false, 100.0, []).shouldBroadcast)
  assert_false(live_output_route_attention_event_json(eng, watches, "i1", "{}", false, 100.0, []).shouldBroadcast)
  assert_false(live_output_route_attention_event_json(eng, watches, "i1", "{\"container\":{\"kind\":\"channel\",\"id\":\"c1\"}}", false, 100.0, []).shouldBroadcast)
  assert_false(live_output_route_attention_event_json(eng, watches, "i1", "{\"container\":{\"kind\":\"channel\",\"id\":\"unwatched\"},\"record\":{\"verb\":\"writing\"}}", false, 100.0, []).shouldBroadcast)
  assert_false(live_output_route_attention_event_json(eng, watches, "no_host", "{\"container\":{\"kind\":\"page\",\"id\":\"p1\"},\"record\":{\"verb\":\"writing\"}}", false, 100.0, []).shouldBroadcast)
  live_output_set_agent_host_channel(eng, "has_host", "unwatched")
  assert_false(live_output_route_attention_event_json(eng, watches, "has_host", "{\"container\":{\"kind\":\"page\",\"id\":\"p1\"},\"record\":{\"verb\":\"writing\"}}", false, 100.0, []).shouldBroadcast)
  // Pre-plan & sanitize with prev_locus_json, editMessageId, anchorMessageId, replyMessageId, use_explicit
  let pre_edit = live_output_pre_plan_frame_json(eng, "{\"instanceId\":\"i1\",\"channelId\":\"c1\"}", "{\"state\":\"thinking\",\"editMessageId\":\"e1\"}", "{\"container\":{\"kind\":\"channel\",\"id\":\"c1\"},\"blockId\":\"pb1\"}")
  assert_true(pre_edit.prevSameChannel)
  assert_eq(pre_edit.structuralTarget, "e1")
  let pre_anc = live_output_pre_plan_frame_json(eng, "{\"instanceId\":\"i1\",\"channelId\":\"c1\"}", "{\"state\":\"thinking\",\"anchorMessageId\":\"a1\"}", "")
  assert_eq(pre_anc.structuralTarget, "a1")
  let pre_rep = live_output_pre_plan_frame_json(eng, "{\"instanceId\":\"i1\",\"channelId\":\"c1\"}", "{\"state\":\"thinking\",\"replyMessageId\":\"r1\"}", "")
  assert_eq(pre_rep.structuralTarget, "r1")
  let san_exp = live_output_sanitize_frame_json(eng, "{\"instanceId\":\"i1\",\"channelId\":\"c1\",\"activeMessageId\":\"act1\"}", "{\"state\":\"thinking\",\"replyToMessageId\":\"rt1\"}", pre_edit, "use_explicit", "thinking")
  assert_eq(san_exp.explicitTarget, "e1")
  assert_false(san_exp.hasExplicitPhaseSince)
  // Block state channel cap (>256 channels fallback)
  let eng_bs = live_output_create()
  for i = 0; i < 257; i = i + 1 {
    let _ = live_output_apply_block_state_json(eng_bs, watches, "{\"channelId\":\"bc" + i.to_string() + "\",\"blockId\":\"b1\",\"status\":\"streaming\",\"entityVersion\":1,\"liveRev\":1,\"body\":\"hi\"}", "apply_full", false, 100.0, [])
  }
  // Hydrate attention cap (>128 items) & bad record/actor
  let h_entries : Array[String] = []
  let h_recs : Array[String] = []
  for i = 0; i < 130; i = i + 1 {
    h_entries.push("{\"container\":{\"kind\":\"channel\",\"id\":\"c1\"}}")
    h_recs.push("{\"actor\":{\"kind\":\"agent\",\"id\":\"a" + i.to_string() + "\"},\"verb\":\"writing\",\"since\":100}")
  }
  assert_true(live_output_plan_hydrate_attention(FixedArray::from_array(h_entries), FixedArray::from_array(h_recs), false, []).pruned)
  assert_true(live_output_plan_hydrate_attention(["{\"container\":{\"kind\":\"channel\",\"id\":\"c1\"}}", "{\"container\":{\"kind\":\"channel\",\"id\":\"c1\"}}"], ["{}", "{\"actor\":{\"kind\":\"user\",\"id\":\"u1\"}}"], false, []).pruned)
  // liveOutputBuildAgentFocusJson
  assert_eq(live_output_build_agent_focus_json(eng, "i1", "claude:1", "channel", "", "", "b1", false, 0, false, 0, "reading", "", 100.0), "")
  let foc = live_output_build_agent_focus_json(eng, "i1", "claude:1", "page", "pg1", "ch1", "b1", true, 2, true, 8, "editing", "doc", 100.0)
  assert_true(parse_json_obj(foc) is Some(_))
}
