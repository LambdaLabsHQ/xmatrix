///|
fn wrap_v(inner : String) -> String {
  "{\"v\":" + inner + "}"
}

///|
test "overview virtual page, result key, lists, changes, seen through, age, kept" {
  assert_eq(@ui_models.overview_is_virtual_page_id(Some("overview")), true)
  assert_eq(@ui_models.overview_is_virtual_page_id(Some("dream")), true)
  assert_eq(@ui_models.overview_is_virtual_page_id(Some("page-1")), false)
  assert_eq(@ui_models.overview_is_virtual_page_id(None), false)
  assert_eq(@ui_models.overview_result_key("p1", 4), "p1:4")

  let lists = @ui_models.overview_lists_indices_json(
    wrap_v(
      "[{\"pageId\":\"a\",\"revision\":1,\"kind\":\"shipped\"},{\"pageId\":\"b\",\"revision\":2,\"kind\":\"problem\"},{\"pageId\":\"c\",\"revision\":3,\"kind\":\"problem\"},{\"pageId\":\"d\",\"revision\":4,\"kind\":\"problem\"},123]",
    ),
    wrap_v(
      "[{\"pageId\":\"c\",\"revision\":3,\"conversationId\":null},{\"pageId\":\"d\",\"revision\":4,\"conversationId\":\"conv-1\"},123]",
    ),
  )
  assert_true(lists.contains("\"problemIndices\":[1]"))
  assert_true(lists.contains("\"conversationId\":\"conv-1\""))
  assert_eq(
    @ui_models.overview_lists_indices_json("", ""),
    "{\"problemIndices\":[],\"moving\":[]}",
  )

  let now = 1000000000.0
  let changes = @ui_models.overview_changes_indices_json(
    [now - 700000000.0, now - 100000.0, now - 1000.0, now - 50000.0],
    true,
    now - 20000.0,
    now,
  )
  assert_eq(
    changes,
    "[{\"index\":2,\"fresh\":true},{\"index\":3,\"fresh\":false},{\"index\":1,\"fresh\":false}]",
  )
  let changes_no_seen = @ui_models.overview_changes_indices_json(
    [now - 1000.0],
    false,
    0.0,
    now,
  )
  assert_eq(changes_no_seen, "[{\"index\":0,\"fresh\":true}]")

  assert_eq(
    @ui_models.overview_seen_through_index(true, 100.0, [50.0, 200.0, 150.0]),
    1,
  )
  assert_eq(@ui_models.overview_seen_through_index(true, 500.0, [50.0]), -1)
  assert_eq(@ui_models.overview_seen_through_index(false, 0.0, [50.0, 90.0]), 1)

  let age = @ui_models.overview_needs_by_age_indices_json(
    [now - 1000.0, now - 700000000.0, 0.0 / 0.0],
    now,
  )
  assert_eq(age, "{\"recent\":[0,2],\"older\":[1]}")

  let kept = @ui_models.overview_kept_order_json(
    ["c"],
    ["b", "a", "c"],
    [Some("a"), None, Some("b")],
  )
  assert_eq(
    kept,
    "[{\"source\":\"handled\",\"index\":1},{\"source\":\"handled\",\"index\":0},{\"source\":\"current\",\"index\":0}]",
  )
  let kept_after = @ui_models.overview_kept_order_json(
    ["a", "c"],
    ["b"],
    [Some("a")],
  )
  assert_eq(
    kept_after,
    "[{\"source\":\"current\",\"index\":0},{\"source\":\"handled\",\"index\":0},{\"source\":\"current\",\"index\":1}]",
  )
}

///|
test "overview needs, waits, attention key, digest signals, tree key, briefing discussion" {
  let needs = @ui_models.overview_needs_order_json(
    ["r1", "r2"],
    ["t1", "t2"],
    [100.0, 300.0],
    ["w1", "w2"],
    ["t3", ""],
    [200.0, 0.0 / 0.0],
  )
  assert_true(needs.contains("\"key\":\"request:r2\""))
  assert_true(needs.contains("\"key\":\"wait:w1\""))
  assert_true(needs.contains("\"key\":\"wait:w2\""))

  let waits = @ui_models.overview_waits_indices_json(
    wrap_v(
      "[{\"id\":\"q\",\"attention\":{\"unreadAttentionCount\":0}},{\"id\":\"c1\",\"attention\":{\"unreadAttentionCount\":1,\"lastMessageId\":\"m1\"}},{\"id\":\"c2\",\"attention\":{\"unreadAttentionCount\":2,\"lastMessageId\":\"m2\"}},{\"id\":\"c3\",\"attention\":{\"unreadAttentionCount\":1,\"lastMessageId\":\"m9\"}},{\"id\":\"c4\"},{\"id\":\"c5\",\"attention\":{\"unreadAttentionCount\":1}},123]",
    ),
    wrap_v(
      "[{\"channelId\":\"c1\",\"messageId\":\"m1\"},{\"channelId\":\"c2\",\"messageId\":\"m2\"},{\"channelId\":\"c3\",\"messageId\":\"m3\"},123]",
    ),
  )
  assert_eq(waits, "[2,3,5]")
  assert_eq(@ui_models.overview_waits_indices_json("", ""), "[]")

  let attn_key = @ui_models.overview_attention_key_json(
    wrap_v(
      "[{\"id\":\"a\",\"attention\":{\"unreadAttentionCount\":1,\"lastMessageId\":\"m1\"}},{\"id\":\"b\",\"attention\":{\"unreadAttentionCount\":0}},{\"id\":\"c\",\"attention\":{\"unreadAttentionCount\":2}},123]",
    ),
  )
  assert_eq(attn_key, "a:1:m1|c:2:")
  assert_eq(@ui_models.overview_attention_key_json(""), "")

  let signals = @ui_models.overview_digest_signals_json(
    wrap_v(
      "{\"problems\":[{\"pageId\":\"p1\",\"revision\":1,\"text\":\"  bug  \"},123],\"needs\":[{\"key\":\"n1\",\"text\":\"   \"},{\"key\":\"n2\",\"text\":\"ask\"},123],\"changes\":[{\"fresh\":false,\"page\":{\"pageId\":\"p2\",\"title\":\"Old\"}},{\"fresh\":true,\"page\":{\"pageId\":\"p3\",\"title\":\"New\",\"summary\":{\"text\":\"sum\"}}},{\"fresh\":true,\"page\":{\"pageId\":\"p4\",\"title\":\"Plain\",\"summary\":null}},123]}",
    ),
    4,
  )
  assert_true(signals.contains("\"key\":\"problem:p1:1\""))
  assert_true(signals.contains("\"key\":\"n2\""))
  assert_true(signals.contains("New \u2014 sum"))
  assert_true(signals.contains("\"text\":\"Plain\""))
  assert_eq(@ui_models.overview_digest_signals_json("", 2), "[]")
  assert_eq(@ui_models.overview_digest_signals_json(wrap_v("123"), 2), "[]")

  assert_eq(@ui_models.overview_tree_key([3, 7], [3, 0]), "2:10:3")

  let disc1 = @ui_models.overview_briefing_discussion_plan_json(
    "Last 24h",
    Some("Relay"),
    ["p1", "p2", "p1", " "],
    ["p1"],
  )
  assert_eq(
    disc1,
    "{\"label\":\"Overview \u00B7 Last 24h \u00B7 Relay\",\"pageIds\":[\"p1\"]}",
  )
  let disc2 = @ui_models.overview_briefing_discussion_plan_json(
    "Last 24h",
    None,
    ["p1", "p2", "p3", "p4"],
    ["p1", "p2", "p3", "p4"],
  )
  assert_eq(
    disc2,
    "{\"label\":\"Overview \u00B7 Last 24h\",\"pageIds\":[]}",
  )
  let disc3 = @ui_models.overview_briefing_discussion_plan_json(
    "  ",
    Some("Part"),
    [],
    [],
  )
  assert_eq(disc3, "{\"label\":\"Overview \u00B7 Briefing \u00B7 Part\",\"pageIds\":[]}")
  let disc4 = @ui_models.overview_briefing_discussion_plan_json("", None, [], [])
  assert_eq(disc4, "{\"label\":\"Overview\",\"pageIds\":[]}")
}

///|
test "overview system status, short names, attention, visible machines, live control, flow ranking" {
  assert_eq(@ui_models.overview_system_harness_short_name("Antigravity"), "agy")
  assert_eq(@ui_models.overview_system_harness_short_name("opencode"), "ocode")
  assert_eq(@ui_models.overview_system_harness_short_name("commandcode"), "cmd")
  assert_eq(@ui_models.overview_system_harness_short_name("codebuddy"), "buddy")
  assert_eq(@ui_models.overview_system_harness_short_name("codex"), "codex")

  assert_eq(@ui_models.overview_system_cell_attention("Not installed on this machine"), "Install")
  assert_eq(@ui_models.overview_system_cell_attention("Not available on this machine"), "N/A")
  assert_eq(@ui_models.overview_system_cell_attention("Not signed in"), "Sign in")
  assert_eq(@ui_models.overview_system_cell_attention("Too old: update"), "Update")
  assert_eq(@ui_models.overview_system_cell_attention("Not set up on its machine"), "Set up")
  assert_eq(@ui_models.overview_system_cell_attention("Out of quota \u00B7 window unavailable"), "Limit")
  assert_eq(@ui_models.overview_system_cell_attention("Out of balance"), "Balance")
  assert_eq(@ui_models.overview_system_cell_attention("Provider refusing requests"), "Refused")
  assert_eq(@ui_models.overview_system_cell_attention("5h limit reached"), "Limit")
  assert_eq(@ui_models.overview_system_cell_attention("Custom"), "Custom")

  let vis_short = @ui_models.overview_system_visible_machines_indices_json(
    wrap_v("[{\"id\":\"1\",\"online\":true,\"working\":0}]"),
    4,
  )
  assert_eq(vis_short, "[0]")
  let vis_prio = @ui_models.overview_system_visible_machines_indices_json(
    wrap_v(
      "[{\"id\":\"idle\",\"online\":true,\"working\":0},{\"id\":\"off\",\"online\":false,\"working\":0},{\"id\":\"attn\",\"online\":true,\"working\":0,\"cells\":{\"a\":{\"kind\":\"attention\"}}},{\"id\":\"work\",\"online\":true,\"working\":2},{\"id\":\"stall\",\"online\":true,\"stalled\":true,\"working\":0},{\"id\":\"load\",\"online\":true,\"loadAlert\":\"CPU 90%\",\"working\":0}]",
    ),
    4,
  )
  assert_eq(vis_prio, "[2,3,4,5]")
  assert_eq(@ui_models.overview_system_visible_machines_indices_json("", 2), "[]")

  assert_eq(
    @ui_models.overview_system_status_json(
      wrap_v("{\"machines\":[],\"registrations\":[],\"workingAgents\":0,\"busyMachines\":0}"),
    ),
    None,
  )
  assert_eq(@ui_models.overview_system_status_json(""), None)
  assert_eq(@ui_models.overview_system_status_json(wrap_v("123")), None)

  let sys = @ui_models.overview_system_status_json(
    wrap_v(
      "{\"machines\":[{\"id\":\"m1\",\"name\":\"Srv\",\"online\":true,\"stalled\":true,\"working\":0,\"loadAlert\":\"CPU 80%\"},{\"id\":\"m2\",\"name\":\"Off\",\"online\":false,\"working\":1}],\"registrations\":[{\"id\":\"r1\",\"harness\":\"codex\",\"machineId\":\"m1\",\"machineName\":\"Srv\",\"online\":true,\"state\":\"running\",\"working\":2,\"usagePercent\":62.4,\"usageHigh\":false,\"detail\":\"2 run\"},{\"id\":\"r2\",\"harness\":\"codex\",\"machineId\":\"m1\",\"machineName\":\"Srv\",\"online\":true,\"state\":\"running\",\"working\":0},{\"id\":\"r3\",\"harness\":\"claude\",\"machineId\":\"m1\",\"machineName\":\"Srv\",\"online\":true,\"state\":\"attention\",\"working\":0,\"attentionBrief\":\"Not signed in\",\"usagePercent\":95,\"usageHigh\":true},{\"id\":\"r4\",\"harness\":\"grok\",\"machineId\":\"m1\",\"machineName\":\"Srv\",\"online\":true,\"state\":\"paused\",\"working\":0,\"detail\":\"Paused\"},{\"id\":\"r5\",\"harness\":\"claude\",\"machineId\":\"m2\",\"machineName\":\"Off\",\"online\":false,\"state\":\"offline\",\"working\":0,\"detail\":\"Off\"},{\"id\":\"r6\",\"harness\":\"grok\",\"machineId\":\"m2\",\"machineName\":\"Off\",\"online\":false,\"state\":\"paused\",\"working\":0},{\"id\":\"r7\",\"harness\":\"gemini\",\"machineId\":\"m3\",\"machineName\":\"NewBox\",\"online\":true,\"state\":\"running\",\"working\":0,\"usagePercent\":10,\"usageHigh\":true,\"detail\":\"Ready\"}],\"workingAgents\":2,\"busyMachines\":1}",
    ),
  )
  assert_true(sys is Some(_))
  let sys_str = sys.unwrap()
  assert_true(sys_str.contains("\"attentionCount\":2"))
  assert_true(sys_str.contains("\"label\":\"2 run\""))
  assert_true(sys_str.contains("\"label\":\"Sign in\""))
  assert_true(sys_str.contains("\"label\":\"Off\""))
  assert_true(sys_str.contains("\"label\":\"On\""))
  assert_true(sys_str.contains("\"label\":\"Ready\""))
  assert_true(sys_str.contains("\"pausedAgents\":1"))

  assert_eq(@ui_models.overview_can_show_live_control(false, true, true, Some("localhost")), false)
  assert_eq(@ui_models.overview_can_show_live_control(true, true, false, Some("xmatrix.page")), true)
  assert_eq(@ui_models.overview_can_show_live_control(true, false, true, Some("xmatrix.page")), true)
  assert_eq(@ui_models.overview_can_show_live_control(true, false, false, None), false)
  assert_eq(@ui_models.overview_can_show_live_control(true, false, false, Some("localhost")), true)
  assert_eq(@ui_models.overview_can_show_live_control(true, false, false, Some("127.0.0.1")), true)
  assert_eq(@ui_models.overview_can_show_live_control(true, false, false, Some("beta.xmatrix.page")), true)
  assert_eq(@ui_models.overview_can_show_live_control(true, false, false, Some("a.pages.dev")), true)
  assert_eq(@ui_models.overview_can_show_live_control(true, false, false, Some("a.workers.dev")), true)
  assert_eq(@ui_models.overview_can_show_live_control(true, false, false, Some("xmatrix.page")), false)

  let ranked = @ui_models.overview_rank_live_flow_candidates_json(
    wrap_v(
      "[{\"id\":\"c0\",\"spaceId\":\"sp2\",\"mode\":\"open\",\"name\":\"Other\"},{\"id\":\"c1\",\"spaceId\":\"sp1\",\"mode\":\"closed\",\"name\":\"Closed\"},{\"id\":\"c2\",\"spaceId\":\"sp1\",\"mode\":\"open\",\"createdBy\":\"xmatrix-memory-dream\",\"name\":\"Dream\"},{\"id\":\"c3\",\"spaceId\":\"sp1\",\"mode\":\"open\",\"name\":\"Regular\",\"updatedAtMs\":100},{\"id\":\"c4\",\"spaceId\":\"sp1\",\"mode\":\"open\",\"name\":\"\u5B9E\u65F6\u603B\u89C8\",\"updatedAtMs\":50},{\"id\":\"c5\",\"spaceId\":\"sp1\",\"mode\":\"open\",\"name\":\"My live  overview\",\"updatedAtMs\":80},{\"id\":\"c6\",\"spaceId\":\"sp1\",\"mode\":\"open\",\"name\":\"Bound\",\"updatedAtMs\":10},{\"id\":\"c7\",\"spaceId\":\"sp1\",\"mode\":\"open\",\"name\":\"Live chat\",\"updatedAtMs\":200}]",
    ),
    "sp1",
    Some("c6"),
  )
  assert_eq(ranked, "[6,5,4,7,3]")
  assert_eq(@ui_models.overview_rank_live_flow_candidates_json("", "sp1", None), "[]")
}
