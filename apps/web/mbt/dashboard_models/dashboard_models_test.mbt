///| Comprehensive blackbox tests for all 5 dashboard_models MoonBit modules:
/// 1. agent_trace_stream.mbt
/// 2. working_cursor_state.mbt
/// 3. mention_complete.mbt
/// 4. conversation_activity_rows.mbt
/// 5. channel_attention_projection.mbt

// ===========================================================================
// 1. agent_trace_stream.mbt
// ===========================================================================

///|
fn raw_ev(
  id : String,
  ts : Double,
  payload_json : String,
  seq? : Int = -1,
) -> @dashboard_models.MbtRawTraceEvent {
  { id, timestamp: ts, hasSequence: seq >= 0, sequence: if seq >= 0 { seq } else { 0 }, payloadJson: payload_json }
}

///|
test "agent_trace_stream turn lifecycle, deltas, truncation, and header status" {
  // Invalid/empty payloadJson and missing phase skipped
  let bad = @dashboard_models.build_agent_trace_result(
    [
      raw_ev("e0", 100.0, ""),
      raw_ev("e1", 100.0, "not-json"),
      raw_ev("e2", 100.0, "{}"),
      raw_ev("e3", 100.0, "{\"phase\":\"\"}"),
    ],
    false,
  )
  assert_eq(bad.items.length(), 0)
  assert_true(bad.headerStatus is None)

  // Multi-turn with turn_started, assistant_delta, segment switches, CRLF/blank-line normalization, turn_completed, turn_failed, turn_cancelled
  let long_err = StringBuilder()
  for _ in 0..<350 {
    long_err.write_char('x')
  }
  let long_err_s = long_err.to_string()
  let long_text = StringBuilder()
  for _ in 0..<2100 {
    long_text.write_char('a')
  }
  let long_text_s = long_text.to_string()

  let res = @dashboard_models.build_agent_trace_result(
    [
      raw_ev("t1-start", 200.0, "{\"phase\":\"turn_started\",\"threadId\":\"th1\",\"turnId\":\"tu1\",\"payload\":{\"input\":{\"userMessage\":\"  hello\\r\\n\\r\\n\\r\\nworld  \"}}}", seq=1),
      raw_ev("t1-d1", 210.0, "{\"phase\":\"assistant_delta\",\"source\":\"claude\",\"threadId\":\"th1\",\"turnId\":\"tu1\",\"payload\":{\"messageId\":\"m1\",\"delta\":\"Part 1 \"}}", seq=2),
      raw_ev("t1-d2", 220.0, "{\"phase\":\"output_delta\",\"source\":\"claude\",\"threadId\":\"th1\",\"turnId\":\"tu1\",\"payload\":{\"messageId\":\"m1\",\"delta\":{\"text\":\"Part 2\\r\\n\\r\\n\\r\\nEnd  \"}}}", seq=3),
      raw_ev("t1-d3", 230.0, "{\"phase\":\"assistant_delta\",\"threadId\":\"th1\",\"turnId\":\"tu1\",\"payload\":{\"message_id\":\"m2\",\"content\":\"\\\"{\\\\\\\"delta\\\\\\\":\\\\\\\"Second seg\\\\\\\"}\\\"\"}}", seq=4),
      raw_ev("t1-d4", 235.0, "{\"phase\":\"assistant_delta\",\"threadId\":\"th1\",\"turnId\":\"tu1\",\"payload\":{\"message_id\":\"m2\",\"delta\":{\"payload\":{\"delta\":\"!\"}}}}", seq=5),
      raw_ev("t1-done", 240.0, "{\"phase\":\"turn_completed\",\"threadId\":\"th1\",\"turnId\":\"tu1\",\"payload\":{}}", seq=6),
      // Unkeyed turn + orphan session delta + unkeyed event
      raw_ev("u-start", 100.0, "{\"phase\":\"turn_started\",\"payload\":{\"input\":[\"arr1\",{\"payload\":{\"text\":\"arr2\"}}]}}", seq=0),
      raw_ev("u-cancel", 150.0, "{\"phase\":\"turn_cancelled\",\"payload\":{\"reason\":\"user stopped\"}}", seq=7),
      raw_ev("sess-d", 250.0, "{\"phase\":\"assistant_delta\",\"session_id\":\"s1\",\"payload\":{\"delta\":\"orphan chunk\"}}", seq=8),
      raw_ev("bare-ev", 260.0, "{\"phase\":\"custom_phase-name\",\"payload\":{\"body\":\"" + long_text_s + "\"}}", seq=9),
      // Failed turn with long error -> headerStatus truncated to 300 + "..."
      raw_ev("t2-start", 300.0, "{\"phase\":\"turn_started\",\"turnId\":\"tu2\",\"payload\":{\"input\":\"run\"}}", seq=10),
      raw_ev("t2-fail", 310.0, "{\"phase\":\"turn_failed\",\"turnId\":\"tu2\",\"payload\":{\"error\":\"" + long_err_s + "\"}}", seq=11),
    ],
    true,
  )
  assert_true(res.items.length() >= 7)
  assert_eq(res.items[0].title, "Input")
  match res.headerStatus {
    Some(hs) => {
      assert_eq(hs.tone, "error")
      assert_eq(hs.title, "Last turn failed")
      assert_true(hs.detail.length() == 303)
    }
    None => fail("expected header status")
  }
}

///|
test "agent_trace_stream connection retries, recovery, loss, and non-traceOrder sorting" {
  // Retrying still in flight -> warning header status
  let r1 = @dashboard_models.build_agent_trace_result(
    [
      raw_ev("e1", 100.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"connection\",\"status\":\"retrying\",\"message\":\"Reconnecting...\",\"details\":{\"additionalDetails\":\"attempt 1\"}}}"),
      raw_ev("e2", 110.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"error\",\"status\":\"failed\",\"message\":\"Reconnecting... 2/5\"}}"),
    ],
    false,
  )
  assert_eq(r1.items.length(), 1)
  assert_eq(r1.items[0].title, "Connection reconnecting")
  assert_eq(r1.items[0].fields[2].value, "2")
  assert_eq(r1.headerStatus.unwrap().tone, "warning")

  // Retrying followed by turn_failed -> Connection lost (consumes turn_failed)
  let r2 = @dashboard_models.build_agent_trace_result(
    [
      raw_ev("e1", 100.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"connection\",\"status\":\"retrying\"}}"),
      raw_ev("e2", 120.0, "{\"phase\":\"turn_failed\",\"turnId\":\"t1\",\"payload\":{\"error\":\"network down\"}}"),
    ],
    false,
  )
  assert_eq(r2.items.length(), 1)
  assert_eq(r2.items[0].title, "Connection lost")
  assert_eq(r2.headerStatus.unwrap().title, "Connection lost")

  // Retrying followed by runtime error -> Connection lost + error section kept
  let r3 = @dashboard_models.build_agent_trace_result(
    [
      raw_ev("e1", 200.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t2\",\"payload\":{\"category\":\"connection\",\"status\":\"retrying\",\"error\":{\"message\":\"drop\",\"additionalDetails\":\"eof\"}}}"),
      raw_ev("e2", 210.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t2\",\"payload\":{\"category\":\"error\",\"status\":\"failed\",\"message\":\"fatal\"}}"),
      // Earlier turn to exercise turn startedAt sorting
      raw_ev("e0", 50.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t0\",\"payload\":{\"category\":\"connection\",\"status\":\"retrying\",\"message\":\"retry0\"}}"),
      raw_ev("e0b", 60.0, "{\"phase\":\"assistant_delta\",\"turnId\":\"t0\",\"payload\":{\"delta\":\"recovered\"}}"),
    ],
    false,
  )
  assert_eq(r3.items[0].title, "Connection restored")
  assert_eq(r3.items[1].title, "Output")
  assert_eq(r3.items[2].title, "Connection lost")
  assert_eq(r3.items[3].title, "Runtime error")

  // Retrying followed by turn_cancelled -> keeps original title
  let r4 = @dashboard_models.build_agent_trace_result(
    [
      raw_ev("e1", 100.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"connection\",\"status\":\"retrying\",\"message\":\"r\"}}"),
      raw_ev("e2", 110.0, "{\"phase\":\"turn_cancelled\",\"turnId\":\"t1\",\"payload\":{\"error\":\"aborted\"}}"),
    ],
    false,
  )
  assert_eq(r4.items.length(), 2)
  assert_eq(r4.items[1].title, "Cancelled")
}

///|
test "agent_trace_stream runtime events, suppression, ACP tool coalescing, and JSON formatting" {
  let res = @dashboard_models.build_agent_trace_result(
    [
      // Suppressed runtime traces: patchUpdated, turn/diff, item/completed agentMessage, message userMessage, turn info/completed
      raw_ev("s1", 10.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"status\":\"delta\",\"runtimeMethod\":\"item/fileChange/patchUpdated\",\"delta\":\"x\"}}"),
      raw_ev("s2", 11.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"runtimeMethod\":\"turn/diff/updated\",\"category\":\"diff\"}}"),
      raw_ev("s3", 12.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"runtimeMethod\":\"item/completed\",\"itemType\":\"agentMessage\",\"message\":\"hi\"}}"),
      raw_ev("s4", 13.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"message\",\"details\":{\"type\":\"userMessage\"}}}"),
      raw_ev("s5", 14.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"turn\",\"status\":\"completed\"}}"),
      // Reasoning + Plan + Turn started + Connection event + Generic runtime
      raw_ev("r1", 20.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"reasoning\",\"status\":\"started\",\"itemId\":\"ri1\"}}"),
      raw_ev("r2", 21.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"plan\",\"summary\":\"Step 1\",\"details\":{\"message\":\"plan msg\",\"output\":{\"nested\":[1,true,false,null,{},[]]}}}}"),
      raw_ev("r3", 22.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"turn\",\"status\":\"started\",\"summary\":\"go\"}}"),
      raw_ev("r4", 23.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"connection\",\"status\":\"open\",\"message\":\"connected\"}}"),
      raw_ev("r5", 24.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"other\",\"status\":\"ok\",\"message\":\"plain\"}}"),
      // Runtime delta (non-tool + tool delta + segment switch)
      raw_ev("rd1", 30.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"status\":\"delta\",\"category\":\"tool\",\"runtimeMethod\":\"exec/out\",\"itemId\":\"it1\",\"delta\":\"line1\\n\"}}"),
      raw_ev("rd2", 31.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"status\":\"delta\",\"category\":\"tool\",\"runtimeMethod\":\"exec/out\",\"itemId\":\"it1\",\"delta\":\"line2\"}}"),
      raw_ev("rd3", 32.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"status\":\"delta\",\"category\":\"other\",\"messageId\":\"rm2\",\"details\":{\"output\":\"alt\"}}}"),
      // ACP tool_call + tool_call_update merge (keeping original Tool name, merging blocks & fields, locations, commandActions, changes diff, metadata)
      raw_ev("tc1", 40.0, "{\"phase\":\"tool_call\",\"turnId\":\"t1\",\"payload\":{\"update\":{\"toolCallId\":\"c1\",\"name\":\"ReadFile\",\"kind\":\"read\",\"status\":\"started\",\"locations\":[{\"path\":\"src/a.ts\",\"line\":42}],\"commandActions\":[{\"command\":\"ls\"},{\"cmd\":\"-la\"}],\"arguments\":\"{\\\"k\\\":\\\"v\\\"}\",\"extraMeta\":123}}}"),
      raw_ev("tc2", 41.0, "{\"phase\":\"tool_call_update\",\"turnId\":\"t1\",\"payload\":{\"update\":{\"toolCallId\":\"c1\",\"title\":\"RenamedTool\",\"status\":\"completed\",\"exitCode\":0,\"success\":true,\"output\":42,\"changes\":[{\"diff\":\"@@ -1 +1 @@\"}],\"rawPreview\":false}}}"),
      // Direct tool phases and runtime tool titles
      raw_ev("tc3", 42.0, "{\"phase\":\"tool_call_started\",\"turnId\":\"t1\",\"payload\":{\"item\":{\"action\":{\"type\":\"web_search\",\"command\":\"q\"},\"cwd\":\"/tmp\"}}}"),
      raw_ev("tc4", 43.0, "{\"phase\":\"tool_call_delta\",\"turnId\":\"t1\",\"payload\":{\"details\":{\"toolCall\":{\"tool_name\":\"bash\",\"output\":\"ok\"}}}}"),
      raw_ev("tc5", 44.0, "{\"phase\":\"tool_call_completed\",\"turnId\":\"t1\",\"payload\":{\"details\":{\"invocation\":{\"name\":\"edit\",\"patch\":\"--- a\\n+++ b\"}}}}"),
      raw_ev("tc6", 45.0, "{\"phase\":\"tool_result\",\"turnId\":\"t1\",\"payload\":{\"toolName\":\"grep\",\"result\":[\"hit1\",\"hit2\"]}}"),
      raw_ev("rt1", 46.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"tool\",\"status\":\"failed\",\"itemType\":\"function_call\",\"error\":\"boom\"}}"),
      raw_ev("rt2", 47.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"tool\",\"status\":\"started\",\"summary\":\"s\"}}"),
      raw_ev("rt3", 48.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"tool\",\"status\":\"completed\",\"summary\":\"c\"}}"),
      raw_ev("rt4", 49.0, "{\"phase\":\"runtime_event\",\"turnId\":\"t1\",\"payload\":{\"category\":\"tool\",\"status\":\"other\",\"summary\":\"o\"}}"),
    ],
    false,
  )
  assert_true(res.items.length() >= 15)
  // Verify ACP tool call coalesced into one card preserving "ReadFile"
  let mut found_readfile = false
  for item in res.items {
    if item.title == "Tool call" && item.hasFields {
      for f in item.fields {
        if f.label == "Tool" && f.value == "ReadFile" {
          found_readfile = true
        }
      }
    }
  }
  assert_true(found_readfile)

  // Channel message trace stream & status fallback
  let stream = @dashboard_models.build_channel_message_trace_stream(
    [
      { isAgent: false, sentAtMs: 200.0, instanceId: "i1", identityId: "a1", label: "Codex", agentName: "Codex", body: "human" },
      { isAgent: true, sentAtMs: 50.0, instanceId: "i1", identityId: "a1", label: "Codex", agentName: "Codex", body: "too old" },
      { isAgent: true, sentAtMs: 300.0, instanceId: "i1", identityId: "a1", label: "Codex", agentName: "", body: "second  \r\n" },
      { isAgent: true, sentAtMs: 150.0, instanceId: "i2", identityId: "other", label: "other", agentName: "Codex", body: "first" },
    ],
    { id: "a1", name: "Codex", status: "online", activity: "thinking", instanceIds: ["i1"], instanceScoped: false },
    true,
    100.0,
  )
  assert_eq(stream, "first\n\nsecond")

  let scoped = @dashboard_models.build_channel_message_trace_stream(
    [
      { isAgent: true, sentAtMs: 200.0, instanceId: "i1", identityId: "a1", label: "X", agentName: "X", body: "keep" },
      { isAgent: true, sentAtMs: 210.0, instanceId: "i2", identityId: "a1", label: "X", agentName: "X", body: "skip" },
    ],
    { id: "a1", name: "X", status: "online", activity: "", instanceIds: ["i1"], instanceScoped: true },
    false,
    0.0,
  )
  assert_eq(scoped, "keep")

  assert_eq(@dashboard_models.build_trace_status_fallback("online", "thinking"), "Status: thinking\nPresence: online")
  assert_eq(@dashboard_models.build_trace_status_fallback("online", "online"), "Status: online")
  assert_eq(@dashboard_models.build_trace_status_fallback("", ""), "")
}

// ===========================================================================
// 2. working_cursor_state.mbt
// ===========================================================================

///|
test "working_cursor_state formatting, opaque IDs, colors, elapsed, and offscreen actors" {
  assert_true(@dashboard_models.wc_is_waiting_on_viewer("waiting", "user", "", ""))
  assert_true(@dashboard_models.wc_is_waiting_on_viewer("waiting", "user", "u1", "u1"))
  assert_false(@dashboard_models.wc_is_waiting_on_viewer("waiting", "user", "u2", "u1"))
  assert_false(@dashboard_models.wc_is_waiting_on_viewer("editing", "user", "u1", "u1"))

  assert_eq(@dashboard_models.wc_format_action("editing", "doc", "", "", ""), "正在改 · doc")
  assert_eq(@dashboard_models.wc_format_action("editing", "", "", "", ""), "正在改")
  assert_eq(@dashboard_models.wc_format_action("writing", "p", "", "", ""), "正在写 · p")
  assert_eq(@dashboard_models.wc_format_action("writing", "", "", "", ""), "正在写")
  assert_eq(@dashboard_models.wc_format_action("tool", "bash", "", "", ""), "bash")
  assert_eq(@dashboard_models.wc_format_action("tool", "", "", "", ""), "运行工具")
  assert_eq(@dashboard_models.wc_format_action("thinking", "x", "", "", ""), "思考中")
  assert_eq(@dashboard_models.wc_format_action("reading", "spec", "", "", ""), "在看 · spec")
  assert_eq(@dashboard_models.wc_format_action("reading", "", "", "", ""), "在看")
  assert_eq(@dashboard_models.wc_format_action("waiting", "reply", "user", "u1", "u1"), "在等你 · reply")
  assert_eq(@dashboard_models.wc_format_action("waiting", "", "user", "u1", "u1"), "在等你")
  assert_eq(@dashboard_models.wc_format_action("waiting", "build", "ci", "", ""), "在等 build")
  assert_eq(@dashboard_models.wc_format_action("waiting", "", "ci", "", ""), "在等 CI")
  assert_eq(@dashboard_models.wc_format_action("waiting", "codex", "agent", "", ""), "在等 codex")
  assert_eq(@dashboard_models.wc_format_action("waiting", "", "agent", "", ""), "在等同伴")
  assert_eq(@dashboard_models.wc_format_action("waiting", "bob", "user", "u2", "u1"), "在等他人 · bob")
  assert_eq(@dashboard_models.wc_format_action("waiting", "", "user", "u2", "u1"), "在等他人")
  assert_eq(@dashboard_models.wc_format_action("waiting", "gate", "", "", ""), "在等 gate")
  assert_eq(@dashboard_models.wc_format_action("waiting", "", "", "", ""), "等待中")
  assert_eq(@dashboard_models.wc_format_action("idle", "", "", "", ""), "空闲")
  assert_eq(@dashboard_models.wc_format_action("custom_verb", "obj", "", "", ""), "在干活 · obj")
  assert_eq(@dashboard_models.wc_format_action("custom_verb", "", "", "", ""), "在干活")

  // Opaque actor IDs (UUID 36, compact 32, prefixed, with :slot, invalid)
  assert_true(@dashboard_models.wc_is_opaque_actor_id(""))
  assert_true(@dashboard_models.wc_is_opaque_actor_id("@@@"))
  assert_true(@dashboard_models.wc_is_opaque_actor_id("d2efd7ec-f81b-21e8-0d96-169886005dad:8"))
  assert_true(@dashboard_models.wc_is_opaque_actor_id("agent:0123456789abcdef0123456789abcdef"))
  assert_true(@dashboard_models.wc_is_opaque_actor_id("user:0123456789abcdef0123456789abcdef:2"))
  assert_false(@dashboard_models.wc_is_opaque_actor_id("d2efd7ec-f81b-21e8-0d96-169886005dad:bad space"))
  assert_false(@dashboard_models.wc_is_opaque_actor_id("codex:1"))
  assert_eq(@dashboard_models.wc_resolve_actor_display_name("", "", "d2efd7ec-f81b-21e8-0d96-169886005dad", true), "Member")
  assert_eq(@dashboard_models.wc_resolve_actor_display_name("", "", "d2efd7ec-f81b-21e8-0d96-169886005dad", false), "Agent")
  assert_eq(@dashboard_models.wc_resolve_actor_display_name("@Alice", "Bob", "id", true), "Alice")
  assert_eq(@dashboard_models.wc_resolve_actor_display_name("", "Bob", "id", true), "Bob")
  assert_eq(@dashboard_models.wc_resolve_actor_display_name("", "", "charlie", true), "charlie")

  // Colors (all 5 vendor prefixes + hash + collision stepping)
  assert_eq(@dashboard_models.wc_resolve_cursor_color("k", "Claude:1"), "#d46a3c")
  assert_eq(@dashboard_models.wc_resolve_cursor_color("k", "codex"), "#2563eb")
  assert_eq(@dashboard_models.wc_resolve_cursor_color("k", "antigravity"), "#2563eb")
  assert_eq(@dashboard_models.wc_resolve_cursor_color("k", "cursor-1"), "#059669")
  assert_eq(@dashboard_models.wc_resolve_cursor_color("k", "Gemini"), "#7c3aed")
  assert_eq(@dashboard_models.wc_resolve_cursor_color("k", "Grok"), "#db2777")
  assert_true(@dashboard_models.wc_resolve_cursor_color("user:alice", "Alice").length() == 7)

  let assigned = @dashboard_models.wc_assign_cursor_colors([
    { actorKey: "agent:c2", isAgent: true, isActive: true, since: 20.0, resolvedName: "Claude:2", actorName: "", actorId: "c2" },
    { actorKey: "agent:c1", isAgent: true, isActive: false, since: 10.0, resolvedName: "Claude:1", actorName: "", actorId: "c1" },
    { actorKey: "agent:c1", isAgent: true, isActive: true, since: 5.0, resolvedName: "Claude:1", actorName: "", actorId: "c1" },
    { actorKey: "user:idle", isAgent: false, isActive: false, since: 1.0, resolvedName: "Idle", actorName: "", actorId: "idle" },
    { actorKey: "user:u1", isAgent: false, isActive: true, since: 10.0, resolvedName: "Alice", actorName: "", actorId: "u1" },
  ])
  assert_eq(assigned.length(), 3)
  assert_eq(assigned[0].actorKey, "agent:c1")
  assert_eq(assigned[0].color, "#d46a3c")
  assert_true(assigned[2].color != "#d46a3c")

  // Elapsed formatting
  assert_eq(@dashboard_models.wc_format_elapsed(1000.0, 500.0), "0s")
  assert_eq(@dashboard_models.wc_format_elapsed(0.0, 45000.0), "45s")
  assert_eq(@dashboard_models.wc_format_elapsed(0.0, 120000.0), "2m")
  assert_eq(@dashboard_models.wc_format_elapsed(0.0, 195000.0), "3m 15s")
  assert_eq(@dashboard_models.wc_format_elapsed(0.0, 3600000.0), "1h")
  assert_eq(@dashboard_models.wc_format_elapsed(0.0, 3900000.0), "1h 5m")

  // Offscreen actor attribution
  let a1 = @dashboard_models.wc_resolve_recent_offscreen_actor({
    isEdited: true, own: true, senderKind: "user", senderId: "user:me", senderInstanceId: "", author: "Me",
    hasEditedBy: true, editedByKind: "agent", editedByUserId: "", editedByIdentityId: "", editedByInstanceId: "i1",
    editedByLabel: "Codex", editedByAgentName: "Codex", currentUserIdentityId: "user:me",
  })
  assert_eq(a1.unwrap().actorKey, "agent:i1")
  assert_false(a1.unwrap().keepRowFace)

  // Self edit by user ignored
  let a2 = @dashboard_models.wc_resolve_recent_offscreen_actor({
    isEdited: true, own: false, senderKind: "user", senderId: "user:u2", senderInstanceId: "", author: "Bob",
    hasEditedBy: true, editedByKind: "user", editedByUserId: "user:me", editedByIdentityId: "", editedByInstanceId: "",
    editedByLabel: "Me", editedByAgentName: "", currentUserIdentityId: "user:me",
  })
  assert_true(a2 is None)

  // Peer user edit attributed
  let a3 = @dashboard_models.wc_resolve_recent_offscreen_actor({
    isEdited: true, own: false, senderKind: "user", senderId: "user:u2", senderInstanceId: "", author: "Bob",
    hasEditedBy: true, editedByKind: "user", editedByUserId: "u2", editedByIdentityId: "", editedByInstanceId: "",
    editedByLabel: "Bob", editedByAgentName: "", currentUserIdentityId: "user:me",
  })
  assert_eq(a3.unwrap().actorKey, "user:u2")
  assert_true(a3.unwrap().keepRowFace)

  // Sent by own / app / viewer / peer agent / peer user
  assert_true(@dashboard_models.wc_resolve_recent_offscreen_actor({
    isEdited: false, own: true, senderKind: "user", senderId: "u1", senderInstanceId: "", author: "Me",
    hasEditedBy: false, editedByKind: "", editedByUserId: "", editedByIdentityId: "", editedByInstanceId: "",
    editedByLabel: "", editedByAgentName: "", currentUserIdentityId: "u1",
  }) is None)
  assert_true(@dashboard_models.wc_resolve_recent_offscreen_actor({
    isEdited: false, own: false, senderKind: "app", senderId: "gh", senderInstanceId: "", author: "GitHub",
    hasEditedBy: false, editedByKind: "", editedByUserId: "", editedByIdentityId: "", editedByInstanceId: "",
    editedByLabel: "", editedByAgentName: "", currentUserIdentityId: "u1",
  }) is None)
  assert_true(@dashboard_models.wc_resolve_recent_offscreen_actor({
    isEdited: false, own: false, senderKind: "user", senderId: "user:u1", senderInstanceId: "", author: "Me",
    hasEditedBy: false, editedByKind: "", editedByUserId: "", editedByIdentityId: "", editedByInstanceId: "",
    editedByLabel: "", editedByAgentName: "", currentUserIdentityId: "user:u1",
  }) is None)
  let a4 = @dashboard_models.wc_resolve_recent_offscreen_actor({
    isEdited: false, own: false, senderKind: "agent", senderId: "ag1", senderInstanceId: "i9", author: "Claude",
    hasEditedBy: false, editedByKind: "", editedByUserId: "", editedByIdentityId: "", editedByInstanceId: "",
    editedByLabel: "", editedByAgentName: "", currentUserIdentityId: "u1",
  })
  assert_eq(a4.unwrap().actorKey, "agent:i9")
  let a5 = @dashboard_models.wc_resolve_recent_offscreen_actor({
    isEdited: false, own: false, senderKind: "user", senderId: "user:u2", senderInstanceId: "", author: "Bob",
    hasEditedBy: false, editedByKind: "", editedByUserId: "", editedByIdentityId: "", editedByInstanceId: "",
    editedByLabel: "", editedByAgentName: "", currentUserIdentityId: "u1",
  })
  assert_eq(a5.unwrap().actorKey, "user:u2")

  // Layout collision push right & pull left + overflow + empty
  assert_true(@dashboard_models.wc_layout_offscreen_cursor_offsets([], 200.0, 6.0).positioned)
  assert_false(@dashboard_models.wc_layout_offscreen_cursor_offsets([{ key: "a", width: 100.0, desiredX: 0.0, priority: 0 }], 50.0, 6.0).positioned)
  let laid = @dashboard_models.wc_layout_offscreen_cursor_offsets(
    [
      { key: "b", width: 40.0, desiredX: 80.0, priority: 1 },
      { key: "a", width: 40.0, desiredX: 80.0, priority: 0 },
    ],
    100.0,
    6.0,
  )
  assert_true(laid.positioned)
  assert_eq(laid.offsets[0].key, "a")
  assert_eq(laid.offsets[0].x, 14)
  assert_eq(laid.offsets[1].x, 60)

  // Sort offscreen items & eviction reconciliation
  let sorted_idx = @dashboard_models.wc_sort_offscreen_items([
    { index: 0, priority: 1, since: 10.0, actorKey: "b" },
    { index: 1, priority: 2, since: 5.0, actorKey: "c" },
    { index: 2, priority: 1, since: 20.0, actorKey: "a" },
    { index: 3, priority: 1, since: 20.0, actorKey: "aa" },
  ])
  assert_eq(sorted_idx, [1, 2, 3, 0])

  let ev0 = @dashboard_models.wc_reconcile_evictions([], true, [], ["a"])
  assert_false(ev0.changed)
  let ev1 = @dashboard_models.wc_reconcile_evictions(["a", "b", "c"], true, ["a"], ["a", "b"])
  assert_true(ev1.changed)
  assert_eq(ev1.evictedIds, ["a"])
}

///|
test "working_cursor_state mapRawRangeToRendered across fences, headings, lists, links, escapes, and code" {
  // Full span fast path
  let full = @dashboard_models.wc_map_raw_range_to_rendered("abc", "abc", 0, 3)
  assert_eq(full.start, 0)
  assert_eq(full.end, 3)

  // Heading, blockquote, ordered/unordered task list, code fence open/close, escapes, inline code, links forward & backward
  let raw = "# Title\n> quote\n- [x] task\n1. item\n```ts\nconst x = 1\n```\nSee [link](https://example.com/(a\\)b)) and `code` \\*end\\* [tail](https://x.io)!"
  let ren = "Title\nquote\ntask\nitem\nconst x = 1\nSee link and code *end* tail!"
  let pos_and = 86 // near "and"
  let r1 = @dashboard_models.wc_map_raw_range_to_rendered(raw, ren, pos_and, pos_and + 3)
  assert_true(r1.start <= r1.end)
  // Backward link skipping + trailing end
  let r2 = @dashboard_models.wc_map_raw_range_to_rendered(raw, ren, 2, raw.length() - 1)
  assert_true(r2.start >= 0 && r2.end <= ren.length())
  // HAST structural newline insertion
  let r3 = @dashboard_models.wc_map_raw_range_to_rendered("ab", "a\nb", 1, 2)
  assert_eq(r3.start, 1)
  assert_eq(r3.end, 3)
  // Unclosed link / newline inside link / clamped start inside fence
  let r4 = @dashboard_models.wc_map_raw_range_to_rendered("```js\ncode\n```", "code", 2, 10)
  assert_eq(r4.start, 0)
  let r5 = @dashboard_models.wc_map_raw_range_to_rendered("[a](b\nc) d", "a d", 5, 8)
  assert_true(r5.start <= r5.end)
}

// ===========================================================================
// 3. mention_complete.mbt
// ===========================================================================

///|
test "mention_complete core helpers, error copy, daemon matching, active mention, completion, and parsing" {
  assert_eq(@dashboard_models.mc_mention_token(" @My  App "), "my-app")
  assert_true(@dashboard_models.mc_is_composable_agent_mention_name("codex-1.a_b"))
  assert_false(@dashboard_models.mc_is_composable_agent_mention_name(""))
  assert_false(@dashboard_models.mc_is_composable_agent_mention_name("-bad"))
  assert_false(@dashboard_models.mc_is_composable_agent_mention_name("bad space"))

  assert_true(@dashboard_models.mc_connector_completion_error_message("App connection not found").length() > 0)
  assert_true(@dashboard_models.mc_connector_completion_error_message("App connection is not configured").length() > 0)
  assert_true(@dashboard_models.mc_connector_completion_error_message("Channel not found").length() > 0)
  assert_true(@dashboard_models.mc_connector_completion_error_message("github_app_not_configured").length() > 0)
  assert_true(@dashboard_models.mc_connector_completion_error_message("github_api_500").length() > 0)
  assert_true(@dashboard_models.mc_connector_completion_error_message("other").length() > 0)

  assert_eq(@dashboard_models.mc_connector_completion_recovery("github_installation_missing"), Some("configure"))
  assert_eq(@dashboard_models.mc_connector_completion_recovery("Channel not found"), None)
  assert_eq(@dashboard_models.mc_connector_completion_recovery("other"), Some("retry"))

  // Daemon matching (online preferred over offline, missing desktop -> None)
  assert_true(@dashboard_models.mc_local_mention_context_from_daemon([], false, "", "", "") is None)
  assert_true(@dashboard_models.mc_local_mention_context_from_daemon([], true, " ", "", "") is None)
  let d_ctx = @dashboard_models.mc_local_mention_context_from_daemon(
    [
      { status: "offline", machineId: "m1", hostId: "h-off", hostName: "off", metaMachineId: "", metaHostId: "", metaHostName: "" },
      { status: "online", machineId: "m1", hostId: "h-on", hostName: "on", metaMachineId: "", metaHostId: "", metaHostName: "" },
    ],
    true, "m1", "dh", "dn",
  )
  assert_eq(d_ctx.unwrap().hostId, Some("h-on"))
  let d_off = @dashboard_models.mc_local_mention_context_from_daemon(
    [{ status: "offline", machineId: "m2", hostId: "", hostName: "", metaMachineId: "", metaHostId: "mh", metaHostName: "mn" }],
    true, "m2", "", "",
  )
  assert_eq(d_off.unwrap().hostName, Some("mn"))
  assert_true(@dashboard_models.mc_local_mention_context_from_daemon([], true, "m3", "", "") is None)

  // Active mention + completion
  assert_eq(@dashboard_models.mc_last_mention_at_index("hi @foo", -1), -1)
  assert_eq(@dashboard_models.mc_last_mention_at_index("hi ＠foo", 6), 3)
  assert_eq(@dashboard_models.mc_last_mention_at_index("plain", 5), -1)

  let m1 = @dashboard_models.mc_build_active_mention("hello @codex:1 /goal pause", 26, 6)
  assert_eq(m1.unwrap().query, "codex:1 /goal pause")
  assert_true(@dashboard_models.mc_build_active_mention("hello @bad*star", 15, 6) is None)
  assert_true(@dashboard_models.mc_build_active_mention("hello @two words", 16, 6) is None)
  assert_true(@dashboard_models.mc_build_active_mention("hello @a /b\nc", 13, 6) is None)
  assert_true(@dashboard_models.mc_build_active_mention("hi", 1, -1) is None)

  let c1 = @dashboard_models.mc_complete_mention("你好@co，测试", 2, 5, "codex", " ")
  assert_eq(c1.value, "你好 @codex ，测试")
  assert_true(c1.hasMentionStart)
  assert_eq(c1.mentionStart, 3)

  let c2 = @dashboard_models.mc_complete_mention("hi @co world", 3, 6, "codex", " ")
  assert_eq(c2.value, "hi @codex world")
  assert_false(c2.hasMentionStart)
  assert_eq(c2.cursor, 10)

  // Filtering, grouping, sorting
  let f_cands : FixedArray[@dashboard_models.MbtFilterCandidateInput] = [
    { name: "Codex", email: "c@x.io", mention: "codex", action: "agent-model-switch", kind: "agent", description: "Fast coder", isLocal: true },
    { name: "Effort", email: "", mention: "codex /effort", action: "agent-effort-switch", kind: "agent", description: "", isLocal: false },
    { name: "Goal", email: "", mention: "codex /goal", action: "agent-goal-set", kind: "agent", description: "", isLocal: false },
    { name: "GitHub", email: "", mention: "github", action: "", kind: "app", description: "Repo tool", isLocal: false },
  ]
  assert_eq(@dashboard_models.mc_filter_mention_candidates(f_cands, "", true, 2), [0, 1])
  assert_eq(@dashboard_models.mc_filter_mention_candidates(f_cands, "codex /e", false, 0), [1])
  assert_eq(@dashboard_models.mc_filter_mention_candidates(f_cands, "connector", false, 0), [3])
  assert_eq(@dashboard_models.mc_filter_mention_candidates(f_cands, "this machine", false, 0), [0])
  assert_eq(@dashboard_models.mc_filter_mention_candidates(f_cands, "switch model", false, 0), [0])
  assert_eq(@dashboard_models.mc_filter_mention_candidates(f_cands, "switch effort", false, 0), [1])

  let groups = @dashboard_models.mc_grouped_mention_candidates(
    [
      { kind: "agent", isInstance: true },
      { kind: "agent", isInstance: false },
      { kind: "agent", isInstance: false },
      { kind: "agent", isInstance: false },
      { kind: "agent", isInstance: false },
      { kind: "app", isInstance: false },
    ],
    2,
    ["instance"],
    true,
    ["instance", "agent"],
  )
  assert_eq(groups.length(), 3)
  assert_eq(groups[1].hiddenCount, 2)
  assert_eq(groups[2].indices.length(), 0)
  assert_eq(groups[2].hiddenCount, 1)

  let sorted = @dashboard_models.mc_sort_channel_target_indices([
    { index: 0, kind: "app", isLocal: false, statusRank: 0, name: "Zap" },
    { index: 1, kind: "app", isLocal: false, statusRank: 0, name: "Alpha" },
    { index: 2, kind: "user", isLocal: false, statusRank: 0, name: "Bob" },
    { index: 3, kind: "agent", isLocal: false, statusRank: 0, name: "Grok" },
    { index: 4, kind: "agent", isLocal: true, statusRank: 1, name: "Codex" },
  ])
  assert_eq(sorted, [4, 3, 2, 1, 0])

  // Parse app mentions + cache key + advertised commands + options + efforts + query parse + app arg step
  let apps : FixedArray[@dashboard_models.MbtAppConnectorInput] = [
    { id: "github", name: "GitHub", status: "available", actions: [{ id: "pr", label: "Pull Request" }] },
  ]
  let parsed_apps = @dashboard_models.mc_parse_app_mentions("check @github:pr and @github:pr and @unknown @", apps)
  assert_eq(parsed_apps.length(), 1)
  assert_eq(parsed_apps[0].actionId, Some("pr"))
  assert_eq(@dashboard_models.mc_app_completion_cache_key("sp", "ch", "gh", "repos", "Org"), "sp:ch:gh:repos:org")

  let adv = @dashboard_models.mc_advertised_instance_commands(
    [
      { token: "invalid", label: "x", description: None, mode: None, argumentSource: None, hasFreeform: false, freeform: false },
      { token: "/fast", label: "Fast", description: None, mode: Some("typed"), argumentSource: None, hasFreeform: false, freeform: false },
      { token: "/goal", label: "Goal", description: None, mode: Some("typed"), argumentSource: None, hasFreeform: false, freeform: false },
      { token: "/model", label: "", description: None, mode: Some("typed"), argumentSource: Some("agent-models"), hasFreeform: false, freeform: false },
    ],
    true, 1, true,
  )
  assert_eq(adv.length(), 4) // /fast, /goal, /model + synthesized /config

  let opts = @dashboard_models.mc_instance_command_options(
    "codex",
    ["goal", "goal.pause"],
    adv,
    [
      { id: "model", token: "/model", label: "Model", description: None, action: Some("agent-model-switch") },
      { id: "effort", token: "/effort", label: "Effort", description: None, action: Some("agent-effort-switch") },
      { id: "goal", token: "/goal", label: "Goal", description: None, action: Some("agent-goal-set") },
    ],
    true, true,
  )
  assert_eq(opts.length(), 5)
  assert_true(@dashboard_models.mc_agent_supports_goal_command("claude", []))
  assert_true(@dashboard_models.mc_agent_supports_goal_control([], "status"))
  assert_false(@dashboard_models.mc_agent_supports_goal_control(["goal.get"], "pause"))
  assert_true(@dashboard_models.mc_agent_supports_goal_control(["goal.get"], "status"))

  let effs = @dashboard_models.mc_instance_effort_options([
    {
      supportedEfforts: [
        { reasoningEffort: "high", description: Some("Deep") },
        { reasoningEffort: "HIGH", description: None },
        { reasoningEffort: " ", description: None },
      ],
      defaultReasoningEffort: "medium",
    },
  ])
  assert_eq(effs.length(), 2)

  assert_eq(@dashboard_models.mc_agent_instance_mention_label("codex", "2", ""), "codex:2")
  assert_eq(@dashboard_models.mc_agent_instance_mention_label("codex", "", "@Codex:3"), "Codex:3")
  assert_eq(@dashboard_models.mc_agent_instance_mention_label("codex", "", "other"), "codex")

  assert_true(@dashboard_models.mc_is_local_agent_candidate(["m1"], true, "m1", false, ""))
  assert_false(@dashboard_models.mc_is_local_agent_candidate(["m1"], true, "m2", true, "m1"))
  assert_true(@dashboard_models.mc_is_local_agent_candidate(["m1"], false, "", true, "m1"))
  assert_false(@dashboard_models.mc_is_local_agent_candidate([], false, "", true, "m1"))

  let q_cmd = @dashboard_models.mc_parse_mention_query("codex:1 /model gpt")
  assert_eq(q_cmd.stage, "command")
  assert_eq(q_cmd.targetToken, "codex:1")
  assert_eq(q_cmd.tail, "model gpt")
  let q_col = @dashboard_models.mc_parse_mention_query("github:pr:org/repo")
  assert_eq(q_col.stage, "colon")
  assert_true(q_col.hasActionSeparator)
  assert_eq(q_col.actionToken, "pr")
  let q_ord = @dashboard_models.mc_parse_mention_query("codex:12:foo")
  assert_eq(q_ord.ordinal, "12")
  assert_eq(@dashboard_models.mc_parse_mention_query("plain").stage, "target")

  let steps : FixedArray[@dashboard_models.MbtAppArgSchemaStep] = [
    { id: "repo", label: "Repo", source: "repos", trailingDelimiter: "#", hasNext: true },
    { id: "pr", label: "PR", source: "prs", trailingDelimiter: " ", hasNext: false },
  ]
  assert_eq(@dashboard_models.mc_resolve_app_argument_step("#1", steps).kind, "empty")
  let st_opt = @dashboard_models.mc_resolve_app_argument_step("org/repo#4", steps)
  assert_eq(st_opt.kind, "options")
  assert_eq(st_opt.schemaIndex, 1)
  assert_eq(st_opt.parent, Some("org/repo"))
  assert_eq(@dashboard_models.mc_resolve_app_argument_step("org/repo#42 ", steps).kind, "done")
  assert_eq(@dashboard_models.mc_resolve_app_argument_step("x", []).kind, "done")
}

// ===========================================================================
// 4. conversation_activity_rows.mbt
// ===========================================================================

///|
fn compat(actor : String) -> @dashboard_models.MbtTurnCompatItem {
  { isEvent: false, extClientId: "", extName: "", isFailedOrUnconfirmed: false, hasChromeBreaker: false, actorKey: actor }
}

///|
test "conversation_activity_rows alert parsing, pre-passes, pass1/2/3/4 planning" {
  // Legacy GitHub CI alert parsing (valid + checks + links + "and N more" + invalid shapes)
  let ci = @dashboard_models.car_parse_legacy_github_ci_alert_body(
    "CI failed on [acme/web#42](https://github.com/acme/web/pull/42) at ABCDEF1234: [build (linux)](https://github.com/acme/web/runs/1), lint, and 2 more.",
  )
  assert_eq(ci.unwrap().repository, "acme/web")
  assert_eq(ci.unwrap().number, 42)
  assert_eq(ci.unwrap().sha, "abcdef1")
  assert_eq(ci.unwrap().failed.length(), 2)
  assert_eq(ci.unwrap().more, 2)
  assert_true(@dashboard_models.car_parse_legacy_github_ci_alert_body("CI failed on [acme/web#7](https://github.com/acme/web/pull/7) at 1234567.") is Some(_))
  assert_true(@dashboard_models.car_parse_legacy_github_ci_alert_body("nope") is None)
  assert_true(@dashboard_models.car_parse_legacy_github_ci_alert_body("CI failed on [bad](https://github.com/a/b) at 1234567") is None)
  assert_true(@dashboard_models.car_parse_legacy_github_ci_alert_body("CI failed on [a/b#1](https://evil.com/x) at 1234567") is None)
  assert_true(@dashboard_models.car_parse_legacy_github_ci_alert_body("CI failed on [a/b#1](https://github.com/a/b) at short") is None)

  assert_eq(@dashboard_models.car_workflow_run_id_key_from_url("https://github.com/acme/web/actions/runs/9876543210123/job/1"), "9876543210123")
  assert_eq(@dashboard_models.car_workflow_run_id_key_from_url("https://github.com/acme/web"), "")

  assert_eq(@dashboard_models.car_actor_key("a1", "agent", "i1"), "a1#i1")
  assert_eq(@dashboard_models.car_actor_key("u1", "user", ""), "user:u1")
  assert_eq(@dashboard_models.car_actor_key("", "user", ""), "")
  assert_true(@dashboard_models.car_same_turn(compat("u:1"), compat("u:1")))
  assert_false(@dashboard_models.car_same_turn({ ..compat("u:1"), isEvent: true }, compat("u:1")))
  assert_false(@dashboard_models.car_same_turn(compat("u:1"), { ..compat("u:1"), extClientId: "slack" }))
  assert_false(@dashboard_models.car_same_turn(compat("u:1"), { ..compat("u:1"), isFailedOrUnconfirmed: true }))
  assert_false(@dashboard_models.car_same_turn(compat("u:1"), { ..compat("u:1"), hasChromeBreaker: true }))

  // Connector receipts + owned receipts + fix exclusion
  let rp = @dashboard_models.car_collect_connector_receipts([
    {
      index: 0, messageId: "cmd1", id: "m0", isApp: false, isSystemFact: false, isRecalled: false, isEdited: false,
      hasParsedInvocation: true, hasParsedReceipt: false, replyTo: "", hasReceiptFixes: false,
      ownedReceiptIds: ["r-own"], ownedReceiptHasFixes: [false],
    },
    {
      index: 1, messageId: "r-own", id: "m1", isApp: true, isSystemFact: true, isRecalled: false, isEdited: false,
      hasParsedInvocation: false, hasParsedReceipt: true, replyTo: "cmd1", hasReceiptFixes: false,
      ownedReceiptIds: [], ownedReceiptHasFixes: [],
    },
    {
      index: 2, messageId: "r-fix", id: "m2", isApp: true, isSystemFact: true, isRecalled: false, isEdited: false,
      hasParsedInvocation: false, hasParsedReceipt: true, replyTo: "cmd1", hasReceiptFixes: true,
      ownedReceiptIds: [], ownedReceiptHasFixes: [],
    },
    {
      index: 3, messageId: "r-leg", id: "m3", isApp: true, isSystemFact: true, isRecalled: false, isEdited: false,
      hasParsedInvocation: false, hasParsedReceipt: true, replyTo: "cmd1", hasReceiptFixes: false,
      ownedReceiptIds: [], ownedReceiptHasFixes: [],
    },
  ])
  assert_eq(rp.absorbedIndices, [1, 3])
  assert_eq(rp.commandsWithFix, ["cmd1"])

  // Anchored reply targets & owned Norn cards
  let anch = @dashboard_models.car_collect_anchored_reply_targets(
    [
      { index: 0, messageId: "m1", parentMessageId: "p1", replyTo: "r1", isRecalled: false },
      { index: 1, messageId: "norn:1:0", parentMessageId: "", replyTo: "m1", isRecalled: false },
      { index: 2, messageId: "m2", parentMessageId: "", replyTo: "m1", isRecalled: true },
    ],
    [],
  )
  assert_eq(anch, ["p1", "r1"])
  let norn = @dashboard_models.car_collect_owned_norn_cards(
    [
      { index: 0, messageId: "src1", replyTo: "", isRecalled: false, isNornRunSource: true, isNornCard: false },
      { index: 1, messageId: "norn:1:0", replyTo: "src1", isRecalled: false, isNornRunSource: false, isNornCard: true },
    ],
    anch,
  )
  assert_eq(norn.absorbedIndices, [1])
  assert_eq(norn.links.length(), 1)

  // Absorbed & orphan GitHub failure alerts
  let ap = @dashboard_models.car_collect_absorbed_failure_alerts(
    [
      {
        index: 0, messageId: "app:github:pr:acme/web#1", replyTo: "", body: "", isApp: true, isRecalled: false,
        isEvent: false, hasReactionsOrThread: false, hasNonInteractivePrFact: true, prFactKey: "acme/web#1",
        workflowRunIds: [], hasLegacyRunFact: false,
      },
      {
        index: 1, messageId: "app:github:alert:ci:abcdef1:1", replyTo: "app:github:pr:acme/web#1",
        body: "CI failed on [acme/web#1](https://github.com/acme/web/pull/1) at abcdef1.", isApp: true,
        isRecalled: false, isEvent: false, hasReactionsOrThread: false, hasNonInteractivePrFact: false,
        prFactKey: "", workflowRunIds: [], hasLegacyRunFact: false,
      },
      {
        index: 2, messageId: "app:github:alert:ci:1111111:9", replyTo: "",
        body: "CI failed on [acme/web#9](https://github.com/acme/web/pull/9) at 1111111.", isApp: true,
        isRecalled: false, isEvent: false, hasReactionsOrThread: false, hasNonInteractivePrFact: false,
        prFactKey: "", workflowRunIds: [], hasLegacyRunFact: false,
      },
      {
        index: 3, messageId: "app:github:alert:ci:2222222:9", replyTo: "",
        body: "CI failed on [acme/web#9](https://github.com/acme/web/pull/9) at 2222222.", isApp: true,
        isRecalled: false, isEvent: false, hasReactionsOrThread: false, hasNonInteractivePrFact: false,
        prFactKey: "", workflowRunIds: [], hasLegacyRunFact: false,
      },
      {
        index: 4, messageId: "app:github:alert:run:555", replyTo: "", body: "run failed", isApp: true,
        isRecalled: false, isEvent: false, hasReactionsOrThread: false, hasNonInteractivePrFact: false,
        prFactKey: "", workflowRunIds: [], hasLegacyRunFact: true,
      },
    ],
    [],
    [[], [], [], [], []],
  )
  assert_eq(ap.absorbedIndices, [1, 2])
  assert_eq(ap.orphanCiAlerts.length(), 1)
  assert_eq(ap.orphanCiAlerts[0].index, 3)
  assert_eq(ap.orphanRunIndices, [4])

  // Pass 1 (retired, work, read-only connector, stalled stretch, foldable connector stretch, workflow run + PR slip reorder + title propagation)
  let p1 = @dashboard_models.car_plan_conversation_pass1([
    { index: 0, id: "0", messageId: "m0", isRetired: true, isWork: false, isReadOnlyConnector: false, stalledKey: "", isFoldableConnector: false, isWorkflowRun: false, isGitHubSaid: false, hasPr: false, prKey: "", prTitle: "", turn: compat("a") },
    { index: 1, id: "1", messageId: "m1", isRetired: false, isWork: false, isReadOnlyConnector: false, stalledKey: "i:1", isFoldableConnector: false, isWorkflowRun: false, isGitHubSaid: false, hasPr: false, prKey: "", prTitle: "", turn: compat("sys") },
    { index: 2, id: "2", messageId: "m2", isRetired: false, isWork: false, isReadOnlyConnector: false, stalledKey: "i:1", isFoldableConnector: false, isWorkflowRun: false, isGitHubSaid: false, hasPr: false, prKey: "", prTitle: "", turn: compat("sys") },
    { index: 3, id: "3", messageId: "m3", isRetired: false, isWork: false, isReadOnlyConnector: false, stalledKey: "", isFoldableConnector: true, isWorkflowRun: false, isGitHubSaid: false, hasPr: false, prKey: "", prTitle: "", turn: compat("a1") },
    { index: 4, id: "4", messageId: "m4", isRetired: false, isWork: false, isReadOnlyConnector: false, stalledKey: "", isFoldableConnector: true, isWorkflowRun: false, isGitHubSaid: false, hasPr: false, prKey: "", prTitle: "", turn: compat("a1") },
    { index: 5, id: "5", messageId: "m5", isRetired: false, isWork: false, isReadOnlyConnector: false, stalledKey: "", isFoldableConnector: false, isWorkflowRun: false, isGitHubSaid: true, hasPr: true, prKey: "a/b#1", prTitle: "Fix", turn: compat("app:gh") },
    { index: 6, id: "6", messageId: "m6", isRetired: false, isWork: true, isReadOnlyConnector: false, stalledKey: "", isFoldableConnector: false, isWorkflowRun: false, isGitHubSaid: false, hasPr: false, prKey: "", prTitle: "", turn: compat("a1") },
    { index: 7, id: "7", messageId: "m7", isRetired: false, isWork: false, isReadOnlyConnector: true, stalledKey: "", isFoldableConnector: false, isWorkflowRun: false, isGitHubSaid: false, hasPr: false, prKey: "", prTitle: "", turn: compat("a1") },
    { index: 8, id: "8", messageId: "m8", isRetired: false, isWork: false, isReadOnlyConnector: false, stalledKey: "", isFoldableConnector: false, isWorkflowRun: true, isGitHubSaid: true, hasPr: false, prKey: "", prTitle: "", turn: compat("app:gh") },
    { index: 9, id: "9", messageId: "m9", isRetired: false, isWork: false, isReadOnlyConnector: false, stalledKey: "", isFoldableConnector: false, isWorkflowRun: false, isGitHubSaid: true, hasPr: true, prKey: "a/b#1", prTitle: "", turn: compat("app:gh") },
    { index: 10, id: "10", messageId: "m10", isRetired: false, isWork: false, isReadOnlyConnector: false, stalledKey: "", isFoldableConnector: false, isWorkflowRun: false, isGitHubSaid: false, hasPr: false, prKey: "", prTitle: "", turn: compat("app:gh") },
  ])
  assert_eq(p1.rows.length(), 4)
  assert_eq(p1.rows[0].kind, "stalled_stretch")
  assert_eq(p1.rows[1].kind, "connector_calls")
  assert_eq(p1.rows[2].kind, "github_slip")
  assert_eq(p1.rows[2].slipEntries[1].prTitle, Some("Fix"))
  assert_true(p1.rows[3].continuation)
  assert_eq(p1.pendingTraces.length(), 2)

  // Pass 2 (explicit, prev, next, unanchored connector + work batching, empty host rows)
  let p2 = @dashboard_models.car_plan_pass2_assembly(
    2,
    [
      { kind: "work", hostIndex: 0, itemIndex: 10, slot: "unanchored", explicitHostIdx: -1, turn: compat("a1") },
      { kind: "work", hostIndex: 0, itemIndex: 11, slot: "unanchored", explicitHostIdx: -1, turn: compat("a1") },
      { kind: "connector", hostIndex: 0, itemIndex: 12, slot: "unanchored", explicitHostIdx: -1, turn: compat("a1") },
      { kind: "connector", hostIndex: 0, itemIndex: 13, slot: "unanchored", explicitHostIdx: -1, turn: compat("a1") },
      { kind: "work", hostIndex: 1, itemIndex: 14, slot: "attach_explicit_subject", explicitHostIdx: 0, turn: compat("a1") },
      { kind: "connector", hostIndex: 1, itemIndex: 15, slot: "attach_prev_same_actor", explicitHostIdx: -1, turn: compat("a1") },
      { kind: "work", hostIndex: 1, itemIndex: 16, slot: "attach_next_same_actor", explicitHostIdx: -1, turn: compat("a1") },
    ],
  )
  assert_eq(p2[0].kind, "unanchored_work_fold")
  assert_eq(p2[1].kind, "unanchored_connector")
  assert_eq(p2[2].attachedWorkIndices, [14])
  assert_eq(p2[2].attachedConnectorIndices, [15])
  assert_eq(p2[3].attachedWorkIndices, [16])

  let p2_empty = @dashboard_models.car_plan_pass2_assembly(
    0,
    [{ kind: "work", hostIndex: 0, itemIndex: 0, slot: "unanchored", explicitHostIdx: -1, turn: compat("a1") }],
  )
  assert_eq(p2_empty[0].kind, "unanchored_work_single")

  // Pass 3: contiguous app fact coalescing
  let coal = @dashboard_models.car_coalesce_contiguous_app_facts([
    { index: 0, hasIdentity: true, factKey: "rel#1", hasRank: true, rank: 1.0 },
    { index: 1, hasIdentity: true, factKey: "rel#1", hasRank: true, rank: 3.0 },
    { index: 2, hasIdentity: true, factKey: "rel#1", hasRank: true, rank: 2.0 },
    { index: 3, hasIdentity: true, factKey: "rel#2", hasRank: false, rank: 0.0 },
    { index: 4, hasIdentity: false, factKey: "", hasRank: false, rank: 0.0 },
  ])
  assert_eq(coal.length(), 3)
  assert_eq(coal[0].winnerIndex, 1)
  assert_eq(coal[0].foldedIndices, [0, 1, 2])

  // Pass 4: prose absorption (partial slip, full slip, connector provider, settled URL, no-op)
  let abs_noop = @dashboard_models.car_plan_prose_absorption([
    {
      index: 0, isProseCandidate: true, actorKey: "a1", proseGitHubKeys: [], proseConnectorProviders: [], proseUrls: [],
      isGitHubSlip: false, isAnchored: false, slipEntries: [], isConnectorGroup: false, isLoneWriteCall: false,
      connectorProviders: [], isSettledConnector: false, connectorReceiptUrls: [],
    },
  ])
  assert_false(abs_noop.hasChanges)

  let abs = @dashboard_models.car_plan_prose_absorption([
    {
      index: 0, isProseCandidate: false, actorKey: "app:gh", proseGitHubKeys: [], proseConnectorProviders: [], proseUrls: [],
      isGitHubSlip: true, isAnchored: false, slipEntries: [{ matchKeys: ["pr:a/b#1"] }, { matchKeys: ["pr:a/b#2"] }],
      isConnectorGroup: false, isLoneWriteCall: false, connectorProviders: [], isSettledConnector: false, connectorReceiptUrls: [],
    },
    {
      index: 1, isProseCandidate: false, actorKey: "a1", proseGitHubKeys: [], proseConnectorProviders: [], proseUrls: [],
      isGitHubSlip: false, isAnchored: false, slipEntries: [], isConnectorGroup: true, isLoneWriteCall: false,
      connectorProviders: ["github"], isSettledConnector: true, connectorReceiptUrls: ["https://u"],
    },
    {
      index: 2, isProseCandidate: false, actorKey: "a1", proseGitHubKeys: [], proseConnectorProviders: [], proseUrls: [],
      isGitHubSlip: false, isAnchored: false, slipEntries: [], isConnectorGroup: false, isLoneWriteCall: true,
      connectorProviders: ["linear"], isSettledConnector: true, connectorReceiptUrls: ["https://lin/1"],
    },
    {
      index: 3, isProseCandidate: true, actorKey: "a1", proseGitHubKeys: ["pr:a/b#1"], proseConnectorProviders: ["github"],
      proseUrls: ["https://lin/1"], isGitHubSlip: false, isAnchored: false, slipEntries: [], isConnectorGroup: false,
      isLoneWriteCall: false, connectorProviders: [], isSettledConnector: false, connectorReceiptUrls: [],
    },
  ])
  assert_true(abs.hasChanges)
  assert_eq(abs.remainingSlips.length(), 1)
  assert_eq(abs.remainingSlips[0].entryIndices, [1])
  assert_eq(abs.droppedRowIndices, [1, 2])
  assert_eq(abs.ownedGitHub.length(), 1)
  assert_eq(abs.ownedConnectors.length(), 2)
}

// ===========================================================================
// 5. channel_attention_projection.mbt
// ===========================================================================

///|
test "channel_attention_projection filtering, host indexing, eval traces, display, visible rows, and cursor assignment" {
  // Filter timeline for attention
  let filtered = @dashboard_models.cap_filter_timeline_for_attention(
    [
      { index: 0, id: "row0", messageId: "m0", filteredOut: false },
      { index: 1, id: "row1", messageId: "m1", filteredOut: true },
      { index: 2, id: "row2", messageId: "c1", filteredOut: true },
    ],
    [
      { legacy: false, id: "th1", blockId: "m0", rootId: "r-root", rootMessageId: "c1", replies: [{ id: "rep-id", messageId: "rep-msg" }] },
      { legacy: true, id: "th-skip", blockId: "m0", rootId: "", rootMessageId: "", replies: [] },
    ],
    [],
  )
  assert_eq(filtered.visibleIndices, [0])
  assert_eq(filtered.loadedMessageIds.length(), 6)
  assert_true(filtered.blockAliases.length() >= 5)
  assert_true(filtered.commentTargets.length() >= 4)

  // Index timeline hosts (pre-host non-host backfill, renderable host, edited agent, attached + folded work superseding)
  let indexed = @dashboard_models.cap_index_timeline_hosts([
    {
      rowIndex: 0, id: "w0", messageId: "wm0", isRenderableHost: false, memberKeys: [],
      authoredAgentInstanceId: "", editedAgentInstanceId: "", nonHostExtraIds: ["wf1"],
      workTraces: [{ senderInstanceId: "inst1", isInProgress: true, updatedAtMs: 100.0, traceMessageId: "wm0", sourceKind: "folded", rowIndex: 0, subIndex: 0 }],
    },
    {
      rowIndex: 1, id: "h1", messageId: "hm1", isRenderableHost: true, memberKeys: ["child1"],
      authoredAgentInstanceId: "inst1", editedAgentInstanceId: "inst2", nonHostExtraIds: [],
      workTraces: [
        { senderInstanceId: "inst1", isInProgress: false, updatedAtMs: 200.0, traceMessageId: "", sourceKind: "attached", rowIndex: 1, subIndex: 0 },
        { senderInstanceId: "inst2", isInProgress: true, updatedAtMs: 150.0, traceMessageId: "tm2", sourceKind: "attached", rowIndex: 1, subIndex: 1 },
      ],
    },
    {
      rowIndex: 2, id: "r2", messageId: "rm2", isRenderableHost: false, memberKeys: [],
      authoredAgentInstanceId: "", editedAgentInstanceId: "", nonHostExtraIds: [], workTraces: [],
    },
  ])
  assert_eq(indexed.hostBlockIds, ["hm1"])
  assert_eq(indexed.lastHostBlockId, Some("hm1"))
  assert_eq(indexed.persistedWork.length(), 1)
  assert_eq(indexed.persistedWork[0].instanceId, "inst2")

  // Aggregate eval traces (running DESC ordering, zombie suppression, legacy superseding, ledger badge binding)
  let agg = @dashboard_models.cap_aggregate_eval_traces(
    [
      { traceIndex: 0, actorInstanceId: "inst2", isRunning: false, traceTsMs: 300.0, hasActiveTurn: false, activeTurnIndex: -1, resolvedSubjectBlock: "hm1", surfaceMode: "block_provenance_badge", evaluationId: "ev0" },
      { traceIndex: 1, actorInstanceId: "inst2", isRunning: true, traceTsMs: 200.0, hasActiveTurn: true, activeTurnIndex: 0, resolvedSubjectBlock: "hm1", surfaceMode: "cursor_only", evaluationId: "ev1" },
      { traceIndex: 2, actorInstanceId: "inst3", isRunning: true, traceTsMs: 500.0, hasActiveTurn: true, activeTurnIndex: 1, resolvedSubjectBlock: "", surfaceMode: "cursor_only", evaluationId: "ev2" },
      { traceIndex: 3, actorInstanceId: "inst3", isRunning: true, traceTsMs: 600.0, hasActiveTurn: true, activeTurnIndex: 2, resolvedSubjectBlock: "", surfaceMode: "cursor_only", evaluationId: "ev3" },
      { traceIndex: 4, actorInstanceId: "inst2", isRunning: false, traceTsMs: 400.0, hasActiveTurn: false, activeTurnIndex: -1, resolvedSubjectBlock: "hm1", surfaceMode: "block_provenance_badge", evaluationId: "ev4" },
    ],
    indexed.persistedWork,
  )
  assert_eq(agg.keptLegacyInstances.length(), 0)
  assert_eq(agg.runningOverrides.length(), 1)
  assert_eq(agg.runningOverrides[0].evaluationId, "ev3")
  assert_eq(agg.ledgerBindings.length(), 1)
  assert_eq(agg.ledgerBindings[0].traceIndices, [0, 4])

  // Display label & verb text
  assert_eq(@dashboard_models.cap_resolve_agent_display_label("DirName", "a", "1", "l", "r"), "DirName")
  assert_eq(@dashboard_models.cap_resolve_agent_display_label("", "Codex", "2", "", ""), "Codex:2")
  assert_eq(@dashboard_models.cap_resolve_agent_display_label("", "Codex", "", "MyLabel", ""), "MyLabel")
  assert_eq(@dashboard_models.cap_resolve_agent_display_label("", "", "", "", "Rec"), "Rec")
  assert_eq(@dashboard_models.cap_resolve_agent_display_label("", "", "", "", ""), "Agent")

  assert_eq(@dashboard_models.cap_agent_verb_text(false, "writing", "", "", "", "", false), "")
  assert_eq(@dashboard_models.cap_agent_verb_text(true, "writing", "", "", "", "", false), "正在写")
  assert_eq(@dashboard_models.cap_agent_verb_text(true, "editing", "", "", "", "", false), "正在改")
  assert_eq(@dashboard_models.cap_agent_verb_text(true, "reading", "评论", "", "", "", true), "在看")
  assert_eq(@dashboard_models.cap_agent_verb_text(true, "reading", "spec", "", "", "", false), "在看 · spec")

  // Visible rows planning (keep, folded drop/keep/single/shrink, standalone drop, update_traces, attach_ledger)
  let vis = @dashboard_models.cap_plan_visible_rows([
    { rowIndex: 0, hostKey: "k0", hasFoldedWork: true, foldedExcluded: [true, true], standaloneExcluded: false, hasAttachedWork: false, attachedExcluded: [], hasLedgerTraces: false },
    { rowIndex: 1, hostKey: "k1", hasFoldedWork: true, foldedExcluded: [false, false], standaloneExcluded: false, hasAttachedWork: false, attachedExcluded: [], hasLedgerTraces: false },
    { rowIndex: 2, hostKey: "k2", hasFoldedWork: true, foldedExcluded: [true, false], standaloneExcluded: false, hasAttachedWork: false, attachedExcluded: [], hasLedgerTraces: false },
    { rowIndex: 3, hostKey: "k3", hasFoldedWork: true, foldedExcluded: [false, true, false], standaloneExcluded: false, hasAttachedWork: false, attachedExcluded: [], hasLedgerTraces: false },
    { rowIndex: 4, hostKey: "k4", hasFoldedWork: false, foldedExcluded: [], standaloneExcluded: true, hasAttachedWork: false, attachedExcluded: [], hasLedgerTraces: false },
    { rowIndex: 5, hostKey: "k5", hasFoldedWork: false, foldedExcluded: [], standaloneExcluded: false, hasAttachedWork: true, attachedExcluded: [true, false], hasLedgerTraces: true },
    { rowIndex: 6, hostKey: "k6", hasFoldedWork: false, foldedExcluded: [], standaloneExcluded: false, hasAttachedWork: false, attachedExcluded: [], hasLedgerTraces: true },
    { rowIndex: 7, hostKey: "k7", hasFoldedWork: false, foldedExcluded: [], standaloneExcluded: false, hasAttachedWork: false, attachedExcluded: [], hasLedgerTraces: false },
  ])
  assert_eq(vis.length(), 6)
  assert_eq(vis[0].action, "keep")
  assert_eq(vis[1].action, "folded_single")
  assert_eq(vis[2].action, "folded_shrink")
  assert_eq(vis[3].action, "update_traces")
  assert_eq(vis[4].action, "attach_ledger")
  assert_eq(vis[5].action, "keep")

  // Select projected row cursors
  assert_true(@dashboard_models.cap_select_projected_row_cursors("r1", "r1", false))
  assert_false(@dashboard_models.cap_select_projected_row_cursors("r1", "r1", true))
  assert_false(@dashboard_models.cap_select_projected_row_cursors("r1", "r2", false))

  // Resolve block cursor assignment (streaming author priority, human reading fallback, resting-only primary)
  let asg1 = @dashboard_models.cap_resolve_block_cursor_assignment(
    [
      { index: 0, resting: false, actorId: "a1", isReading: false },
      { index: 1, resting: false, actorId: "a2", isReading: true },
      { index: 2, resting: true, actorId: "a3", isReading: false },
    ],
    [true],
    true,
    "a2",
  )
  assert_true(asg1.hasWorkingCursor)
  assert_eq(asg1.primaryIndex, 1)
  assert_eq(asg1.extraActiveIndices, [0, 0])
  assert_eq(asg1.parkedAgentIndices, [2])
  assert_true(asg1.hasReading && asg1.readingIsAgent && asg1.readingIndex == 1)

  let asg2 = @dashboard_models.cap_resolve_block_cursor_assignment(
    [
      { index: 0, resting: true, actorId: "a1", isReading: false },
      { index: 1, resting: true, actorId: "a2", isReading: false },
    ],
    [],
    false,
    "",
  )
  assert_false(asg2.hasWorkingCursor)
  assert_true(asg2.hasPrimary && asg2.primaryIndex == 0)
  assert_eq(asg2.parkedAgentIndices, [1])

  let asg3 = @dashboard_models.cap_resolve_block_cursor_assignment([], [true], false, "")
  assert_true(asg3.hasWorkingCursor && !asg3.primaryIsAgent)
  assert_true(asg3.hasReading && !asg3.readingIsAgent && asg3.readingIndex == 0)

  let asg4 = @dashboard_models.cap_resolve_block_cursor_assignment([], [], false, "")
  assert_false(asg4.hasWorkingCursor)
  assert_false(asg4.hasPrimary)
}

///|
test "mention_complete extended edge cases for >=95% coverage" {
  // token_end scanning & terminator detection (ASCII, CJK punctuation, brackets, EOF)
  let m_mid = @dashboard_models.mc_build_active_mention("hi @cod_tail rest", 6, 3)
  assert_eq(m_mid.unwrap().tokenEnd, 12)
  let m_cjk = @dashboard_models.mc_build_active_mention("hi @cod_tail。more", 6, 3)
  assert_eq(m_cjk.unwrap().tokenEnd, 12)
  let m_br = @dashboard_models.mc_build_active_mention("hi @cod_tail]more", 6, 3)
  assert_eq(m_br.unwrap().tokenEnd, 12)
  let m_eof = @dashboard_models.mc_build_active_mention("hi @cod_tail", 6, 3)
  assert_eq(m_eof.unwrap().tokenEnd, 12)
  assert_true(@dashboard_models.mc_build_active_mention("hi @a", 1, 3) is None)
  assert_true(@dashboard_models.mc_build_active_mention("hi @ ", 5, 3) is None)

  // filter limit break on non-empty query & no-limit empty query
  let cands : FixedArray[@dashboard_models.MbtFilterCandidateInput] = [
    { name: "Alpha", email: "", mention: "alpha", action: "", kind: "agent", description: "", isLocal: false },
    { name: "Alphas", email: "", mention: "alphas", action: "", kind: "agent", description: "", isLocal: false },
  ]
  assert_eq(@dashboard_models.mc_filter_mention_candidates(cands, "alp", true, 1), [0])
  assert_eq(@dashboard_models.mc_filter_mention_candidates(cands, "", false, 0), [0, 1])

  // advertised commands: /fast dropped when parameters present without fast; /config present; /fast synthesized
  let adv1 = @dashboard_models.mc_advertised_instance_commands(
    [
      { token: "/fast", label: "Fast", description: None, mode: None, argumentSource: None, hasFreeform: false, freeform: false },
      { token: "/config", label: "", description: None, mode: Some("typed"), argumentSource: None, hasFreeform: false, freeform: false },
    ],
    true, 1, false,
  )
  assert_eq(adv1.length(), 1)
  assert_eq(adv1[0].label, "/config")

  let adv2 = @dashboard_models.mc_advertised_instance_commands([], true, 1, true)
  assert_eq(adv2.length(), 2) // synthesized /config and /fast

  // instanceCommandOptions with empty advertised (fallback goal + unknown action) and non-empty advertised label fallback
  let opts1 = @dashboard_models.mc_instance_command_options(
    "codex",
    [],
    [],
    [
      { id: "model", token: "/model", label: "Model", description: None, action: Some("unknown-action") },
      { id: "goal", token: "/goal", label: "Goal", description: None, action: Some("agent-goal-set") },
    ],
    false, false,
  )
  assert_eq(opts1.length(), 1)
  assert_eq(opts1[0].id, "goal")

  let opts2 = @dashboard_models.mc_instance_command_options(
    "plain",
    [],
    [{ token: "/custom", label: "", description: None, mode: Some("passthrough"), argumentSource: None, hasFreeform: false, freeform: false }],
    [],
    false, false,
  )
  assert_eq(opts2[0].label, "/custom")

  // isLocalAgentCandidate edge branches
  assert_false(@dashboard_models.mc_is_local_agent_candidate(["m1"], true, "", false, ""))
  assert_false(@dashboard_models.mc_is_local_agent_candidate(["m1"], false, "", true, ""))
  assert_false(@dashboard_models.mc_is_local_agent_candidate(["m1"], false, "", true, "m2"))

  // sort ties (statusRank + case-sensitive tie-breaker)
  let s = @dashboard_models.mc_sort_channel_target_indices([
    { index: 0, kind: "user", isLocal: false, statusRank: 1, name: "alpha" },
    { index: 1, kind: "user", isLocal: false, statusRank: 0, name: "beta" },
    { index: 2, kind: "user", isLocal: false, statusRank: 0, name: "Alpha" },
    { index: 3, kind: "user", isLocal: false, statusRank: 0, name: "alpha" },
  ])
  assert_eq(s, [2, 3, 1, 0])

  // parse_mention_query colon without second colon
  let q = @dashboard_models.mc_parse_mention_query("codex:2")
  assert_eq(q.stage, "colon")
  assert_false(q.hasActionSeparator)
  assert_eq(q.ordinal, "2")
}

///|
test "working_cursor_state extended edge cases for >=95% coverage" {
  // assign_cursor_colors same-since tiebreaker & opaque bad hex
  assert_false(@dashboard_models.wc_is_opaque_actor_id("zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz"))
  assert_false(@dashboard_models.wc_is_opaque_actor_id("d2efd7ec-f81b-21e8-0d96-169886005dad:"))
  let cols = @dashboard_models.wc_assign_cursor_colors([
    { actorKey: "user:b", isAgent: false, isActive: true, since: 10.0, resolvedName: "Bob", actorName: "", actorId: "b" },
    { actorKey: "user:a", isAgent: false, isActive: true, since: 10.0, resolvedName: "Alice", actorName: "", actorId: "a" },
  ])
  assert_eq(cols[0].actorKey, "user:a")

  // mapRawRangeToRendered: inline code open/close, backslash escape, heading/container/fence mid-start breaks,
  // uppercase [X] task, 1) ordered list, HAST \n forward & backward, nested parens backward, short fence, unclosed fence
  let raw_inline = "pre `code` \\*star\\* [lbl](https://a.com) post"
  let ren_inline = "pre code *star* lbl post"
  let r_in = @dashboard_models.wc_map_raw_range_to_rendered(raw_inline, ren_inline, raw_inline.length() - 4, raw_inline.length())
  assert_eq(r_in.start, ren_inline.length() - 4)
  assert_eq(r_in.end, ren_inline.length())

  // Backward nested parens in link & newline-aborted backward parens & plain ')'
  let raw_bk = "hi [a](https://x.com/(1)) end"
  let ren_bk = "hi a end"
  let r_bk = @dashboard_models.wc_map_raw_range_to_rendered(raw_bk, ren_bk, 0, 2)
  assert_eq(r_bk.start, 0)
  assert_eq(r_bk.end, 2)
  let r_bk2 = @dashboard_models.wc_map_raw_range_to_rendered("hi (a\nb)", "hi (a\nb)", 0, 2)
  assert_eq(r_bk2.end, 2)
  let r_bk3 = @dashboard_models.wc_map_raw_range_to_rendered("hi a)", "hi a)", 0, 2)
  assert_eq(r_bk3.end, 2)

  // HAST structural newline in both forward & backward scans
  let r_nl_fwd = @dashboard_models.wc_map_raw_range_to_rendered("abcd", "ab\ncd", 3, 4)
  assert_eq(r_nl_fwd.start, 4)
  let r_nl_bwd = @dashboard_models.wc_map_raw_range_to_rendered("abcd", "ab\ncd", 0, 1)
  assert_eq(r_nl_bwd.end, 1)

  // Fence close at EOF without newline, short tilde, heading/container mid-prefix break, [X] checkbox, 1) ordered, bad list
  let r_fc = @dashboard_models.wc_map_raw_range_to_rendered("~~~\ncode\n~~~", "code", 11, 12)
  assert_true(r_fc.start <= r_fc.end)
  let r_hd = @dashboard_models.wc_map_raw_range_to_rendered("## hi", "hi", 1, 5)
  assert_eq(r_hd.start, 0)
  let r_ct = @dashboard_models.wc_map_raw_range_to_rendered("- [X] done\n1) two\n99no\n~~x\n", "done\ntwo\n99no\n~~x\n", 1, 10)
  assert_true(r_ct.start <= r_ct.end)
  let r_ct2 = @dashboard_models.wc_map_raw_range_to_rendered("- [X] done\n1) two\n99no\n~~x\n", "done\ntwo\n99no\n~~x\n", 20, 26)
  assert_true(r_ct2.start <= r_ct2.end)
  // Unclosed forward link & bad close fence (too short)
  let r_ul = @dashboard_models.wc_map_raw_range_to_rendered("a [x](unclosed", "a [x](unclosed", 10, 14)
  assert_true(r_ul.start <= r_ul.end)
  let r_sf = @dashboard_models.wc_map_raw_range_to_rendered("````\n```\nx\n````\na", "```\nx\na", 16, 17)
  assert_true(r_sf.start <= r_sf.end)

  // Empty actor IDs in resolve_recent_offscreen_actor
  assert_true(@dashboard_models.wc_resolve_recent_offscreen_actor({
    isEdited: true, own: false, senderKind: "agent", senderId: "", senderInstanceId: "", author: "",
    hasEditedBy: true, editedByKind: "agent", editedByUserId: "", editedByIdentityId: "", editedByInstanceId: "",
    editedByLabel: "", editedByAgentName: "", currentUserIdentityId: "u1",
  }) is None)
  assert_true(@dashboard_models.wc_resolve_recent_offscreen_actor({
    isEdited: true, own: false, senderKind: "user", senderId: "", senderInstanceId: "", author: "",
    hasEditedBy: true, editedByKind: "user", editedByUserId: "", editedByIdentityId: "", editedByInstanceId: "",
    editedByLabel: "", editedByAgentName: "", currentUserIdentityId: "u1",
  }) is None)
  assert_true(@dashboard_models.wc_resolve_recent_offscreen_actor({
    isEdited: false, own: false, senderKind: "user", senderId: "", senderInstanceId: "", author: "",
    hasEditedBy: false, editedByKind: "", editedByUserId: "", editedByIdentityId: "", editedByInstanceId: "",
    editedByLabel: "", editedByAgentName: "", currentUserIdentityId: "u1",
  }) is None)

  // sort_offscreen_items both since directions
  let s2 = @dashboard_models.wc_sort_offscreen_items([
    { index: 0, priority: 1, since: 30.0, actorKey: "a" },
    { index: 1, priority: 1, since: 10.0, actorKey: "b" },
  ])
  assert_eq(s2, [0, 1])
}

///|
test "conversation_activity_rows extended edge cases for >=95% coverage" {
  // Invalid CI alert shapes (missing ](, bad url space, empty detail, trailing dot absent, non-digit)
  assert_true(@dashboard_models.car_parse_legacy_github_ci_alert_body("CI failed on [a/b#1") is None)
  assert_true(@dashboard_models.car_parse_legacy_github_ci_alert_body("CI failed on [a/b#1](https://github.com/a/b/pull/1)") is None)
  assert_true(@dashboard_models.car_parse_legacy_github_ci_alert_body("CI failed on [a/b#1](https://github.com/a/b/pull/1) at 1234567: .") is Some(_))
  assert_true(@dashboard_models.car_parse_legacy_github_ci_alert_body("CI failed on [a/b#1a](https://github.com/a/b/pull/1) at 1234567") is None)
  assert_eq(@dashboard_models.car_workflow_run_id_key_from_url("https://github.com/a/b/actions/runs/"), "")

  // Receipts: owned receipt with fixes + duplicate owned receipt
  let rp = @dashboard_models.car_collect_connector_receipts([
    {
      index: 0, messageId: "c1", id: "0", isApp: false, isSystemFact: false, isRecalled: false, isEdited: false,
      hasParsedInvocation: true, hasParsedReceipt: false, replyTo: "", hasReceiptFixes: false,
      ownedReceiptIds: ["r1", "r1"], ownedReceiptHasFixes: [true, false],
    },
  ])
  assert_eq(rp.commandsWithFix, ["c1"])
  assert_eq(rp.entries.length(), 1)

  // Anchored with ignored indices + empty Norn run sources + anchored/unmatched Norn cards
  let anch = @dashboard_models.car_collect_anchored_reply_targets(
    [
      { index: 0, messageId: "m0", parentMessageId: "", replyTo: "t0", isRecalled: false },
      { index: 1, messageId: "m1", parentMessageId: "", replyTo: "t1", isRecalled: false },
    ],
    [0],
  )
  assert_eq(anch, ["t1"])

  let norn_empty = @dashboard_models.car_collect_owned_norn_cards(
    [{ index: 0, messageId: "m0", replyTo: "", isRecalled: false, isNornRunSource: false, isNornCard: false }],
    [],
  )
  assert_eq(norn_empty.links.length(), 0)

  let norn_skip = @dashboard_models.car_collect_owned_norn_cards(
    [
      { index: 0, messageId: "src", replyTo: "", isRecalled: false, isNornRunSource: true, isNornCard: false },
      { index: 1, messageId: "norn:anch", replyTo: "src", isRecalled: false, isNornRunSource: false, isNornCard: true },
      { index: 2, messageId: "norn:other", replyTo: "unknown", isRecalled: false, isNornRunSource: false, isNornCard: true },
    ],
    ["norn:anch"],
  )
  assert_eq(norn_skip.links.length(), 0)

  // Failure alerts: run block prefix, run_id_keys_per_item, replyTo repo fallback, anchored/reaction skip, reply orphan key, invalid alert ids
  let ap = @dashboard_models.car_collect_absorbed_failure_alerts(
    [
      {
        index: 0, messageId: "app:github:run:777:extra", replyTo: "", body: "", isApp: true, isRecalled: false,
        isEvent: false, hasReactionsOrThread: false, hasNonInteractivePrFact: false, prFactKey: "",
        workflowRunIds: [], hasLegacyRunFact: false,
      },
      {
        index: 1, messageId: "run-meta", replyTo: "", body: "", isApp: true, isRecalled: false,
        isEvent: false, hasReactionsOrThread: false, hasNonInteractivePrFact: false, prFactKey: "",
        workflowRunIds: [], hasLegacyRunFact: false,
      },
      {
        index: 2, messageId: "app:github:alert:run:777", replyTo: "", body: "x", isApp: true, isRecalled: false,
        isEvent: false, hasReactionsOrThread: false, hasNonInteractivePrFact: false, prFactKey: "",
        workflowRunIds: [], hasLegacyRunFact: false,
      },
      {
        index: 3, messageId: "app:github:alert:run:888:1", replyTo: "", body: "x", isApp: true, isRecalled: false,
        isEvent: false, hasReactionsOrThread: true, hasNonInteractivePrFact: false, prFactKey: "",
        workflowRunIds: [], hasLegacyRunFact: false,
      },
      {
        index: 4, messageId: "app:github:alert:ci:abcdef1:5:extra", replyTo: "app:github:pr:owner/repo#5",
        body: "unparseable", isApp: true, isRecalled: false, isEvent: false, hasReactionsOrThread: false,
        hasNonInteractivePrFact: false, prFactKey: "", workflowRunIds: [], hasLegacyRunFact: false,
      },
      {
        index: 5, messageId: "app:github:alert:ci:badsha", replyTo: "some-target", body: "x", isApp: true,
        isRecalled: false, isEvent: false, hasReactionsOrThread: false, hasNonInteractivePrFact: false,
        prFactKey: "", workflowRunIds: [], hasLegacyRunFact: false,
      },
      {
        index: 6, messageId: "app:github:alert:run:notnum", replyTo: "", body: "x", isApp: true,
        isRecalled: false, isEvent: false, hasReactionsOrThread: false, hasNonInteractivePrFact: false,
        prFactKey: "", workflowRunIds: [], hasLegacyRunFact: false,
      },
      {
        index: 7, messageId: "app:github:alert:other:1", replyTo: "", body: "x", isApp: true,
        isRecalled: false, isEvent: false, hasReactionsOrThread: false, hasNonInteractivePrFact: false,
        prFactKey: "", workflowRunIds: [], hasLegacyRunFact: false,
      },
    ],
    ["anchored-id"],
    [[], ["888"], [], [], [], [], [], []],
  )
  assert_eq(ap.absorbedIndices, [2])

  // Pass 1: single stalled notice, switching stalled key, single connector call, switching connector actor, PR slip with isGitHubSaid=false
  let p1 = @dashboard_models.car_plan_conversation_pass1([
    { index: 0, id: "0", messageId: "m0", isRetired: false, isWork: false, isReadOnlyConnector: false, stalledKey: "i:1", isFoldableConnector: false, isWorkflowRun: false, isGitHubSaid: false, hasPr: false, prKey: "", prTitle: "", turn: compat("sys") },
    { index: 1, id: "1", messageId: "m1", isRetired: false, isWork: false, isReadOnlyConnector: false, stalledKey: "i:2", isFoldableConnector: false, isWorkflowRun: false, isGitHubSaid: false, hasPr: false, prKey: "", prTitle: "", turn: compat("sys") },
    { index: 2, id: "2", messageId: "m2", isRetired: false, isWork: false, isReadOnlyConnector: false, stalledKey: "", isFoldableConnector: true, isWorkflowRun: false, isGitHubSaid: false, hasPr: false, prKey: "", prTitle: "", turn: compat("a1") },
    { index: 3, id: "3", messageId: "m3", isRetired: false, isWork: false, isReadOnlyConnector: false, stalledKey: "", isFoldableConnector: true, isWorkflowRun: false, isGitHubSaid: false, hasPr: false, prKey: "", prTitle: "", turn: compat("a2") },
    { index: 4, id: "4", messageId: "m4", isRetired: false, isWork: false, isReadOnlyConnector: false, stalledKey: "", isFoldableConnector: false, isWorkflowRun: false, isGitHubSaid: false, hasPr: true, prKey: "o/r#1", prTitle: "", turn: compat("a2") },
  ])
  assert_eq(p1.rows.length(), 5)
  assert_eq(p1.rows[4].kind, "github_slip")

  // Pass 2: multiple unanchored buckets (connector different actors, work different actors + empty actor, attach_prev_fact)
  let p2 = @dashboard_models.car_plan_pass2_assembly(
    1,
    [
      { kind: "connector", hostIndex: 0, itemIndex: 0, slot: "unanchored", explicitHostIdx: -1, turn: compat("a1") },
      { kind: "connector", hostIndex: 0, itemIndex: 1, slot: "unanchored", explicitHostIdx: -1, turn: compat("a2") },
      { kind: "work", hostIndex: 0, itemIndex: 2, slot: "unanchored", explicitHostIdx: -1, turn: compat("a1") },
      { kind: "work", hostIndex: 0, itemIndex: 3, slot: "unanchored", explicitHostIdx: -1, turn: compat("a2") },
      { kind: "work", hostIndex: 0, itemIndex: 4, slot: "unanchored", explicitHostIdx: -1, turn: compat("") },
      { kind: "connector", hostIndex: 1, itemIndex: 5, slot: "attach_prev_fact", explicitHostIdx: -1, turn: compat("a1") },
      { kind: "work", hostIndex: 1, itemIndex: 6, slot: "attach_prev_fact", explicitHostIdx: -1, turn: compat("a1") },
      { kind: "connector", hostIndex: 0, itemIndex: 7, slot: "attach_next_fact", explicitHostIdx: -1, turn: compat("a1") },
    ],
  )
  assert_true(p2.length() >= 6)

  // Pass 3: unranked -> ranked, unranked -> unranked
  let c3 = @dashboard_models.car_coalesce_contiguous_app_facts([
    { index: 0, hasIdentity: true, factKey: "k1", hasRank: false, rank: 0.0 },
    { index: 1, hasIdentity: true, factKey: "k1", hasRank: true, rank: 1.0 },
    { index: 2, hasIdentity: true, factKey: "k2", hasRank: false, rank: 0.0 },
    { index: 3, hasIdentity: true, factKey: "k2", hasRank: false, rank: 0.0 },
  ])
  assert_eq(c3[0].winnerIndex, 1)
  assert_eq(c3[1].winnerIndex, 3)

  // Pass 4: full GitHub slip drop + anchored slip skipped + anchored connector skipped + no-refs fast exit
  let a4_no_refs = @dashboard_models.car_plan_prose_absorption([
    {
      index: 0, isProseCandidate: true, actorKey: "a1", proseGitHubKeys: [], proseConnectorProviders: [], proseUrls: [],
      isGitHubSlip: false, isAnchored: false, slipEntries: [], isConnectorGroup: false, isLoneWriteCall: false,
      connectorProviders: [], isSettledConnector: false, connectorReceiptUrls: [],
    },
    {
      index: 1, isProseCandidate: false, actorKey: "a1", proseGitHubKeys: [], proseConnectorProviders: [], proseUrls: [],
      isGitHubSlip: true, isAnchored: true, slipEntries: [{ matchKeys: ["pr:x#1"] }], isConnectorGroup: false, isLoneWriteCall: false,
      connectorProviders: [], isSettledConnector: false, connectorReceiptUrls: [],
    },
  ])
  assert_false(a4_no_refs.hasChanges)

  let a4_full = @dashboard_models.car_plan_prose_absorption([
    {
      index: 0, isProseCandidate: false, actorKey: "app:gh", proseGitHubKeys: [], proseConnectorProviders: [], proseUrls: [],
      isGitHubSlip: true, isAnchored: false, slipEntries: [{ matchKeys: ["pr:a/b#1"] }],
      isConnectorGroup: false, isLoneWriteCall: false, connectorProviders: [], isSettledConnector: false, connectorReceiptUrls: [],
    },
    {
      index: 1, isProseCandidate: false, actorKey: "app:gh", proseGitHubKeys: [], proseConnectorProviders: [], proseUrls: [],
      isGitHubSlip: true, isAnchored: true, slipEntries: [{ matchKeys: ["pr:a/b#1"] }],
      isConnectorGroup: false, isLoneWriteCall: false, connectorProviders: [], isSettledConnector: false, connectorReceiptUrls: [],
    },
    {
      index: 2, isProseCandidate: false, actorKey: "a1", proseGitHubKeys: [], proseConnectorProviders: [], proseUrls: [],
      isGitHubSlip: false, isAnchored: true, slipEntries: [], isConnectorGroup: true, isLoneWriteCall: false,
      connectorProviders: ["github"], isSettledConnector: true, connectorReceiptUrls: [],
    },
    {
      index: 3, isProseCandidate: true, actorKey: "a2", proseGitHubKeys: ["pr:a/b#1"], proseConnectorProviders: ["github"],
      proseUrls: [], isGitHubSlip: false, isAnchored: false, slipEntries: [], isConnectorGroup: false,
      isLoneWriteCall: false, connectorProviders: [], isSettledConnector: false, connectorReceiptUrls: [],
    },
    {
      index: 4, isProseCandidate: false, actorKey: "", proseGitHubKeys: [], proseConnectorProviders: [], proseUrls: [],
      isGitHubSlip: false, isAnchored: false, slipEntries: [], isConnectorGroup: true, isLoneWriteCall: false,
      connectorProviders: ["github"], isSettledConnector: false, connectorReceiptUrls: [],
    },
  ])
  assert_true(a4_full.hasChanges)
  assert_eq(a4_full.droppedRowIndices, [0, 4])
  assert_eq(a4_full.transfers.length(), 2)
}
