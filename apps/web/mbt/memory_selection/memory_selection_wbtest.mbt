///| Comprehensive white-box & black-box unit tests for `xmatrix/web_mbt/memory_selection`
/// covering all 10 domain modules + shared utilities with high branch/line coverage.

///|
test "util helpers cover ASCII/Unicode/JSON/surrogate edge cases" {
  assert_eq(to_ascii_lower("HeLLo😀World"), "hello😀world")
  assert_eq(trim_ws(" \t\r\n\u{00A0}\u{3000}hi \u{FEFF}"), "hi")
  assert_eq(trim_start_ws("  \thi"), "hi")
  assert_eq(trim_end_ws("hi  \n"), "hi")
  assert_eq(str_index_of("abc", "", 1), 1)
  assert_eq(str_index_of("abc", "", 10), 3)
  assert_eq(str_index_of("abc", "abcd", 0), -1)
  assert_eq(str_index_of("ababa", "ba", -2), 1)
  assert_eq(str_index_of("ababa", "zz", 0), -1)
  assert_eq(str_last_index_of_cu("a/b/c", 47, 99), 3)
  assert_eq(str_last_index_of_cu("abc", 47, 2), -1)
  assert_eq(str_starts_with_at("hello", "lo", 3), true)
  assert_eq(str_starts_with_at("hello", "lo", -1), false)
  assert_eq(str_starts_with_at("hello", "lx", 3), false)
  assert_eq(str_starts_with_ci("HTTP://x", "http:"), true)
  assert_eq(str_starts_with_ci("hi", "hello"), false)
  assert_eq(str_starts_with_ci("hx", "hi"), false)
  assert_eq(normalize_crlf("plain"), "plain")
  assert_eq(normalize_crlf("a\r\nb\rc"), "a\nb\nc")
  assert_eq(is_ascii_punct_cu(33), true)
  assert_eq(is_ascii_punct_cu(65), false)
  assert_eq(is_horizontal_space_cu(0x3000), true)
  assert_eq(is_horizontal_space_cu(10), false)
  assert_eq(split_codepoints("a😀b").length(), 3)
  assert_eq(cmp_ascii_lex("ab", "ac") < 0, true)
  assert_eq(cmp_ascii_lex("ab", "abc") < 0, true)
  assert_eq(cmp_ascii_lex("ab", "ab"), 0)
  // JSON sentinel unwrapping + invalid JSON + undefined array element
  assert_true(parse_json_safe("{invalid") is None)
  assert_true(parse_json_safe("{\"v\":{\"\\u0000$xm\":\"u\"}}") is None)
  let unwrapped = parse_json_safe(
    "{\"v\":{\"a\":1,\"b\":{\"\\u0000$xm\":\"u\"},\"arr\":[1,{\"\\u0000$xm\":\"u\"}]}}",
  )
  assert_true(unwrapped is Some(_))
  match unwrapped {
    Some(Json::Object(m)) => {
      assert_true(json_get_number(m, "a") == Some(1.0))
      assert_true(json_get_string(m, "a") is None)
      assert_true(json_get_bool(m, "a") is None)
      assert_true(json_get_array(m, "arr") is Some(_))
      assert_true(json_get_array(m, "a") is None)
      assert_true(json_get_object(m, "a") is None)
      assert_true(m.get("b") is None)
    }
    _ => assert_true(false)
  }
  // Plain non-v single-key object stays intact
  assert_true(parse_json_safe("{\"k\":true}") is Some(_))
}

///|
test "streaming_markdown_links handles progressive URLs, fences, escapes, code spans, and domains" {
  // Fast paths
  assert_eq(stabilize_streaming_markdown_links("").stabilized, false)
  assert_eq(stabilize_streaming_markdown_links("plain text").stabilized, false)
  assert_eq(
    stabilize_streaming_markdown_links(
      "[a](xmatrix-streaming-link:pending)",
    ).stabilized,
    false,
  )

  // Progressive link destinations
  let r1 = stabilize_streaming_markdown_links("See [doc](https://example.com/pa")
  assert_eq(r1.stabilized, true)
  assert_eq(r1.text, "See [doc](xmatrix-streaming-link:pending)")

  // Empty dest at EOF vs mid-text
  assert_eq(stabilize_streaming_markdown_links("[doc](").stabilized, true)
  assert_eq(stabilize_streaming_markdown_links("[doc](\nnext").stabilized, false)

  // Angle-bracket dest, title quotes, nested parens, escaped punct, domain-like, schemes
  assert_eq(
    stabilize_streaming_markdown_links("[doc](<https://a b").stabilized,
    true,
  )
  assert_eq(
    stabilize_streaming_markdown_links("[doc](<https://a> \"hi\")").stabilized,
    false,
  )
  assert_eq(
    stabilize_streaming_markdown_links(
      "[doc](https://example.com/a(b) \"title",
    ).stabilized,
    true,
  )
  assert_eq(
    stabilize_streaming_markdown_links(
      "[doc](https://example.com/a(b) 'title'",
    ).stabilized,
    true,
  )
  assert_eq(
    stabilize_streaming_markdown_links(
      "[doc](https://example.com/a(b)) done",
    ).stabilized,
    false,
  )
  assert_eq(
    stabilize_streaming_markdown_links("[doc](example.com/path\nnext").stabilized,
    true,
  )
  assert_eq(
    stabilize_streaming_markdown_links("[doc](custom://host\nnext").stabilized,
    true,
  )
  assert_eq(
    stabilize_streaming_markdown_links("[doc](/rel/path\nnext").stabilized,
    true,
  )
  assert_eq(
    stabilize_streaming_markdown_links("[doc](./rel\nnext").stabilized,
    true,
  )
  assert_eq(
    stabilize_streaming_markdown_links("[doc](../rel\nnext").stabilized,
    true,
  )
  assert_eq(
    stabilize_streaming_markdown_links("[doc](mailto:a@b\nnext").stabilized,
    true,
  )
  assert_eq(
    stabilize_streaming_markdown_links("[doc](https://a.com   \nnext").stabilized,
    true,
  )
  // Non-plausible destination (control char, non-url with space, non-domain)
  assert_eq(
    stabilize_streaming_markdown_links("[doc](hello world\nnext").stabilized,
    false,
  )
  assert_eq(
    stabilize_streaming_markdown_links("[doc](a.1\nnext").stabilized,
    false,
  )
  assert_eq(
    stabilize_streaming_markdown_links("[doc](.com\nnext").stabilized,
    false,
  )
  assert_eq(
    stabilize_streaming_markdown_links("[doc](bad_host.com\nnext").stabilized,
    false,
  )
  assert_eq(
    stabilize_streaming_markdown_links("[doc](foo\u{0001}bar").stabilized,
    false,
  )
  assert_eq(
    stabilize_streaming_markdown_links("[doc](https://a.com badtitle\nnext").stabilized,
    false,
  )

  // Fenced code blocks (` and ~), invalid backtick info, CRLF, inline code spans, images, escapes
  let fenced = "```md\r\n[a](https://x\r\n```\r\n~~~txt\n[b](https://y\n~~~ notclose\n~~~\n`[c](https://z`\n``a\n\nb``\n![img](https://i\n\\\\![img2](https://i2\n\\![esc](https://ok\n\\[no](https://no"
  let rf = stabilize_streaming_markdown_links(fenced)
  assert_eq(rf.stabilized, true)
  assert_true(str_contains(rf.text, "\\![esc](xmatrix-streaming-link:pending)"))

  // Nested brackets, escaped bracket in label, inline code in label, blank line breaks bracket
  let nested = "```bad`info\n[a [b] `c` \\]](https://ok\n[unclosed\n\n](https://no\n[a](https://x\\)still"
  let rn = stabilize_streaming_markdown_links(nested)
  assert_eq(rn.stabilized, true)
  // Blank line inside inline code span
  assert_eq(
    stabilize_streaming_markdown_links("`unclosed\n\n[a](https://ok").stabilized,
    true,
  )
  // Short/non-fence lines starting with space/tilde
  assert_eq(
    stabilize_streaming_markdown_links("  ~~\n   \n[a](https://ok").stabilized,
    true,
  )
  assert_eq(
    stabilize_streaming_markdown_links("```\n   ``\n   ```x\n```\n[a](https://ok").stabilized,
    true,
  )
}

///|
test "flow_linked_memory_model covers actor attribution, intervening human turns, window bounds, and dedup" {
  let msgs : FixedArray[MbtTimedFlowMemoryMessage] = [
    {
      id: "m1",
      hasSentAtMs: true,
      sentAtMs: 10000.0,
      hasEditedAtMs: true,
      editedAtMs: 20000.0,
      isAgent: true,
      senderInstanceId: "a1",
      canOwnMemory: true,
    },
    {
      id: "m2",
      hasSentAtMs: true,
      sentAtMs: 30000.0,
      hasEditedAtMs: false,
      editedAtMs: 0.0,
      isAgent: false,
      senderInstanceId: "",
      canOwnMemory: true,
    },
    {
      id: "m3",
      hasSentAtMs: true,
      sentAtMs: 50000.0,
      hasEditedAtMs: false,
      editedAtMs: 0.0,
      isAgent: true,
      senderInstanceId: "a1",
      canOwnMemory: true,
    },
    {
      id: "m4",
      hasSentAtMs: true,
      sentAtMs: 200000.0,
      hasEditedAtMs: false,
      editedAtMs: 0.0,
      isAgent: false,
      senderInstanceId: "",
      canOwnMemory: true,
    },
    {
      id: "m5",
      hasSentAtMs: false,
      sentAtMs: 0.0,
      hasEditedAtMs: false,
      editedAtMs: 0.0,
      isAgent: false,
      senderInstanceId: "",
      canOwnMemory: false,
    },
  ]
  let earliest = flm_earliest_message_ms(msgs)
  assert_eq(earliest.hasValue, true)
  assert_eq(earliest.value, 10000.0)
  assert_eq(flm_earliest_message_ms([]).hasValue, false)

  // Missing lastMessageId
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      15000.0,
      msgs,
      None,
      "",
      "",
      false,
      false,
      false,
      0.0,
    ),
    None,
  )
  // Empty timed vs non-owner only
  assert_eq(
    flm_resolve_owner_message_id(
      false,
      0.0,
      [],
      Some("last"),
      "",
      "",
      false,
      false,
      false,
      0.0,
    ),
    Some("last"),
  )
  assert_eq(
    flm_resolve_owner_message_id(
      false,
      0.0,
      [msgs[4]],
      Some("m5"),
      "",
      "",
      false,
      false,
      false,
      0.0,
    ),
    None,
  )
  // Agent covering window [sentAt, editedAt]
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      18000.0,
      msgs,
      Some("m5"),
      "agent",
      "a1",
      false,
      false,
      false,
      0.0,
    ),
    Some("m1"),
  )
  // Agent with intervening human turn -> prior same instance m1
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      24000.0,
      msgs,
      Some("m4"),
      "agent",
      "a1",
      false,
      false,
      false,
      0.0,
    ),
    Some("m1"),
  )
  // Agent following without intervening human
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      40000.0,
      msgs,
      Some("m4"),
      "agent",
      "a1",
      false,
      false,
      false,
      0.0,
    ),
    Some("m3"),
  )
  // Agent after all its messages -> latest same instance m3
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      90000.0,
      msgs,
      Some("m4"),
      "agent",
      "a1",
      false,
      false,
      false,
      0.0,
    ),
    Some("m3"),
  )
  // Agent before loaded window with hasOlderMessages -> None
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      1000.0,
      msgs,
      Some("m4"),
      "agent",
      "a1",
      true,
      true,
      true,
      10000.0,
    ),
    None,
  )
  // Agent with no timestamp + hasOlderMessages -> None
  assert_eq(
    flm_resolve_owner_message_id(
      false,
      0.0,
      msgs,
      Some("m4"),
      "agent",
      "a1",
      true,
      false,
      false,
      0.0,
    ),
    None,
  )
  // Unknown agent with hasOlderMessages -> None
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      40000.0,
      msgs,
      Some("m4"),
      "agent",
      "other",
      true,
      false,
      false,
      0.0,
    ),
    None,
  )
  // Agent with intervening human and no prior same instance + hasOlderMessages -> None
  let msgs_no_prior : FixedArray[MbtTimedFlowMemoryMessage] = [msgs[1], msgs[2]]
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      20000.0,
      msgs_no_prior,
      Some("m3"),
      "agent",
      "a1",
      true,
      true,
      true,
      5000.0,
    ),
    None,
  )
  // Non-actor covering any (human m2), before window, intervening human for any agent, and priorAgent > 60s before human m4
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      30000.0,
      msgs,
      Some("m4"),
      "",
      "",
      false,
      false,
      false,
      0.0,
    ),
    Some("m2"),
  )
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      1000.0,
      msgs,
      Some("m4"),
      "",
      "",
      true,
      false,
      false,
      0.0,
    ),
    None,
  )
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      24000.0,
      msgs,
      Some("m4"),
      "",
      "",
      false,
      false,
      false,
      0.0,
    ),
    Some("m1"),
  )
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      20000.0,
      msgs_no_prior,
      Some("m3"),
      "",
      "",
      true,
      true,
      true,
      5000.0,
    ),
    None,
  )
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      70000.0,
      msgs,
      Some("m4"),
      "",
      "",
      false,
      false,
      false,
      0.0,
    ),
    Some("m3"),
  )
  assert_eq(
    flm_resolve_owner_message_id(
      true,
      180000.0,
      msgs,
      Some("m4"),
      "",
      "",
      false,
      false,
      false,
      0.0,
    ),
    Some("m4"),
  )
  assert_eq(
    flm_resolve_owner_message_id(
      false,
      0.0,
      msgs,
      Some("m4"),
      "",
      "",
      false,
      false,
      false,
      0.0,
    ),
    Some("m4"),
  )
  assert_eq(
    flm_resolve_owner_message_id(
      false,
      0.0,
      msgs,
      Some("m4"),
      "",
      "",
      true,
      false,
      false,
      0.0,
    ),
    None,
  )

  // Assign entries: empty pageId, excluded, edited, embedded section, referenced page, quote head, normal bucket, empty messages
  let entries : FixedArray[MbtFlowMemoryEntryInput] = [
    { pageId: "", blockId: "", hasQuote: false, hasLinkTimeMs: false, linkTimeMs: 0.0, embeddedKey: "" },
    { pageId: "p-ex", blockId: "", hasQuote: false, hasLinkTimeMs: false, linkTimeMs: 0.0, embeddedKey: "" },
    { pageId: "p-ed", blockId: "", hasQuote: false, hasLinkTimeMs: false, linkTimeMs: 0.0, embeddedKey: "" },
    { pageId: "p-sec", blockId: "s1", hasQuote: false, hasLinkTimeMs: false, linkTimeMs: 0.0, embeddedKey: "p-sec#s1" },
    { pageId: "p-ref", blockId: "", hasQuote: false, hasLinkTimeMs: false, linkTimeMs: 0.0, embeddedKey: "" },
    { pageId: "p-q", blockId: "", hasQuote: true, hasLinkTimeMs: true, linkTimeMs: 5000.0, embeddedKey: "" },
    { pageId: "p-ok1", blockId: "s2", hasQuote: false, hasLinkTimeMs: true, linkTimeMs: 15000.0, embeddedKey: "p-ok1#s2" },
    { pageId: "p-ok2", blockId: "", hasQuote: false, hasLinkTimeMs: true, linkTimeMs: 16000.0, embeddedKey: "" },
    { pageId: "p-old", blockId: "", hasQuote: false, hasLinkTimeMs: true, linkTimeMs: 1000.0, embeddedKey: "" },
  ]
  let assigned = flm_assign_entries(
    entries,
    msgs,
    ["p-ed"],
    ["p-ref"],
    ["p-sec#s1"],
    Some("p-ex"),
    true,
  )
  assert_eq(assigned.headerIndices.length(), 1)
  assert_eq(assigned.headerIndices[0], 5)
  assert_eq(assigned.buckets.length(), 1)
  assert_eq(assigned.buckets[0].messageId, "m1")
  assert_eq(assigned.buckets[0].entryIndices.length(), 2)

  // Empty messages -> header
  let empty_assigned = flm_assign_entries(
    [entries[6]],
    [],
    [],
    [],
    [],
    None,
    false,
  )
  assert_eq(empty_assigned.headerIndices.length(), 1)
}

///|
test "slash_complete handles fences, target/command stages, dedup/sort, filtering, and edits" {
  assert_eq(sc_normalize_slash_token("  ///Compact "), "compact")
  assert_true(sc_find_active_slash_command("hello /cmd", 10) is None)
  assert_true(sc_find_active_slash_command("```\n/cmd", 8) is None)
  assert_true(sc_find_active_slash_command("```\ncode\n```x\n/cmd", 18) is None)
  assert_true(sc_find_active_slash_command("```\ncode\n```\n/cmd", 17) is Some(_))
  assert_true(sc_find_active_slash_command("  ~~~\ncode\n  ~~~\n/cmd", 21) is Some(_))
  assert_true(sc_find_active_slash_command("/cmd @", 6) is Some(_))
  assert_true(sc_find_active_slash_command("/cmd @cl", 8) is Some(_))
  assert_true(sc_find_active_slash_command("/cmd @cl extra", 14) is None)
  assert_true(sc_find_active_slash_command("/cmd@x", 6) is None)
  assert_true(sc_find_active_slash_command("/cmd)", 3) is Some(_))
  assert_true(sc_find_active_slash_command("   \n  ", 6) is None)

  let targets : FixedArray[MbtSlashTargetSortKey] = [
    { instanceId: "i1", isLocal: false, statusRank: 1, mention: "codex:1" },
    { instanceId: "i2", isLocal: true, statusRank: 2, mention: "claude:1" },
    { instanceId: "i3", isLocal: false, statusRank: 0, mention: "alpha:1" },
    { instanceId: "i4", isLocal: false, statusRank: 1, mention: "Beta:1" },
  ]
  let options : FixedArray[MbtRawSlashOption] = [
    { token: "/model", label: "Model", description: None, action: None, targetIndex: 0 },
    { token: "", label: "", description: None, action: None, targetIndex: 0 },
    { token: "/status", label: "", description: Some("Show status"), action: Some("run"), targetIndex: 0 },
    { token: "/status", label: "Dup", description: None, action: None, targetIndex: 0 },
    { token: "/status", label: "Dup2", description: None, action: None, targetIndex: 1 },
    { token: "/status", label: "Dup3", description: None, action: None, targetIndex: 2 },
    { token: "/status", label: "Dup4", description: None, action: None, targetIndex: 3 },
    { token: "/compact", label: "Compact", description: None, action: None, targetIndex: 1 },
    { token: "/bad", label: "Bad", description: None, action: None, targetIndex: 99 },
  ]
  let built = sc_build_slash_commands(targets, options)
  assert_eq(built.length(), 2)
  assert_eq(built[0].id, "compact")
  assert_eq(built[1].id, "status")
  assert_eq(built[1].targetIndices[0], 1) // local first
  assert_eq(built[1].targetIndices[1], 2) // statusRank 0
  assert_eq(built[1].targetIndices[2], 3) // Beta before codex
  assert_eq(built[1].targetIndices[3], 0)

  let fcmds = sc_filter_slash_command_indices(
    [
      { id: "compact", label: "Compact", description: None },
      { id: "status", label: "Status", description: Some("Show live info") },
    ],
    "",
  )
  assert_eq(fcmds.length(), 2)
  assert_eq(
    sc_filter_slash_command_indices(
      [
        { id: "compact", label: "Compact", description: None },
        { id: "status", label: "Status", description: Some("Show live info") },
      ],
      "live",
    ).length(),
    1,
  )

  let ftargs = sc_filter_slash_target_indices(
    [
      { mention: "claude:1", label: "Claude", isLocal: true },
      { mention: "codex:1", label: "Codex", isLocal: false },
    ],
    "",
  )
  assert_eq(ftargs.length(), 2)
  assert_eq(
    sc_filter_slash_target_indices(
      [
        { mention: "claude:1", label: "Claude", isLocal: true },
        { mention: "codex:1", label: "Codex", isLocal: false },
      ],
      "@local",
    ).length(),
    1,
  )

  // Complete token & target
  assert_eq(sc_complete_slash_command_token("plain", 5, "status").value, "plain")
  let ct = sc_complete_slash_command_token("/sta tail", 4, "/status")
  assert_eq(ct.value, "/status @ tail")
  assert_eq(sc_complete_slash_command_target("plain", 5, "status", "claude:1").value, "plain")
  assert_eq(
    sc_complete_slash_command_target("/status @cl", 11, "status", "claude:1").value,
    "@claude:1 /status ",
  )
  assert_eq(
    sc_complete_slash_command_target("/status @cl rest", 11, "status", "claude:1").value,
    "@claude:1 /status rest",
  )
}

///|
test "desktop_setup_progress covers all phases, poll tiers, daemon matching, and step branches" {
  assert_eq(dsp_strip_version_prefix("  xMatrix   5.2.0 "), "5.2.0")
  assert_eq(dsp_strip_version_prefix("5.2.0"), "5.2.0")
  assert_eq(dsp_poll_interval_ms(0.0), 2000)
  assert_eq(dsp_poll_interval_ms(60000.0), 5000)
  assert_eq(dsp_poll_interval_ms(300000.0), 15000)

  assert_eq(dsp_infer_daemon_phase(false, "", "", ""), None)
  assert_eq(dsp_infer_daemon_phase(true, "custom", "starting", ""), Some("custom"))
  assert_eq(dsp_infer_daemon_phase(true, "", "running", ""), Some("running"))
  assert_eq(dsp_infer_daemon_phase(true, "", "stopped", ""), Some("stopped"))
  assert_eq(dsp_infer_daemon_phase(true, "", "missing", ""), Some("missing"))
  assert_eq(dsp_infer_daemon_phase(true, "", "error", ""), Some("error"))
  assert_eq(dsp_infer_daemon_phase(true, "", "starting", "Saving your sign-in"), Some("saving_session"))
  assert_eq(dsp_infer_daemon_phase(true, "", "starting", "Installing the xMatrix CLI"), Some("installing_cli"))
  assert_eq(dsp_infer_daemon_phase(true, "", "starting", "Checking for an existing"), Some("checking_existing"))
  assert_eq(dsp_infer_daemon_phase(true, "", "starting", "LaunchAgent"), Some("starting_service"))
  assert_eq(dsp_infer_daemon_phase(true, "", "starting", "Scheduled Task"), Some("starting_service"))
  assert_eq(dsp_infer_daemon_phase(true, "", "starting", "systemd"), Some("starting_service"))
  assert_eq(dsp_infer_daemon_phase(true, "", "starting", "Waiting for the background service"), Some("waiting_for_service"))
  assert_eq(dsp_infer_daemon_phase(true, "", "starting", "Starting xMatrix daemon from"), Some("spawning_daemon"))
  assert_eq(dsp_infer_daemon_phase(true, "", "starting", "Retrying daemon"), Some("restarting"))
  assert_eq(dsp_infer_daemon_phase(true, "", "starting", "other"), Some("starting_service"))

  let strings : MbtDesktopSetupStrings = {
    signInTitle: "Sign in",
    serviceTitle: "Service",
    connectTitle: "Connect",
    scanTitle: "Scan",
    thisComputer: "this computer",
    ownerBusyDetail: "owner busy",
    ownerUnconfirmed: "unconfirmed",
    machineNameRequired: "name required",
    switchDelayed: "switch delayed",
    switchingAccount: "switching",
    savingSession: "saving",
    installingCli: "installing",
    checkingService: "checking",
    waitingForService: "waiting",
    spawningDaemon: "spawning",
    restartingService: "restarting",
    startingLaunchAgent: "launchagent",
    startingWindowsTask: "wintask",
    startingSystemd: "systemd",
    startingService: "starting",
    serviceStopped: "stopped",
    cliMissing: "missing",
    checkingConnection: "checking conn",
    connectingDelayed: "conn delayed",
    connectingHost: "conn host",
    scanningHost: "scanning",
  }

  let mk_input = fn(
    handoff_daemon : String,
    daemon_state : String,
    daemon_phase : String,
    daemon_msg : String,
    has_daemon_status : Bool,
    daemons : FixedArray[MbtDesktopMachineDaemon],
    can_reconnect : Bool,
    can_start : Bool,
    can_restart : Bool,
    sync_err : String,
    unconfirmed : Bool,
    delayed : Bool,
    loaded : Bool,
  ) -> MbtDesktopSetupInput {
    {
      userId: "u1",
      machineId: "",
      hostId: "h1",
      hostLabel: "",
      hasHandoff: handoff_daemon.length() > 0,
      handoffDaemon: handoff_daemon,
      handoffActiveRuns: 2,
      supportsPreflight: true,
      hasDaemonStatus: has_daemon_status,
      daemonPhase: daemon_phase,
      daemonState: daemon_state,
      daemonMessage: daemon_msg,
      daemonFailureDetail: Some("fail detail"),
      hasDaemonExitCode: true,
      daemonExitCode: 7,
      daemonErrorDetail: "err detail",
      bridgeSupportsDaemonStatus: true,
      canStartDaemon: can_start,
      canReconnect: can_reconnect,
      canRestart: can_restart,
      sessionSyncActive: false,
      sessionSyncError: sync_err,
      sessionSyncOwnerUnconfirmed: unconfirmed,
      needsFirstSession: false,
      needsSessionSync: false,
      daemonsLoaded: loaded,
      connectDelayed: delayed,
      daemons,
    }
  }

  // Online by hostId with zero agents & fallback name -> noAgentsMachineName = "this computer"
  let d_online_empty : MbtDesktopMachineDaemon = {
    userId: "u1",
    machineId: "m1",
    hostId: "h1",
    status: "online",
    machineName: "",
    name: "",
    hasInventory: true,
    installedCount: 0,
  }
  let p_online = dsp_derive_setup_progress(
    mk_input("", "running", "", "", true, [d_online_empty], true, true, true, "", false, false, true),
    strings,
  )
  assert_eq(p_online.inventoryReady, true)
  assert_eq(p_online.noAgentsMachineName, Some("this computer"))

  // Online with daemon.name fallback & no inventory -> scan active
  let d_online_name : MbtDesktopMachineDaemon = {
    userId: "u1",
    machineId: "m1",
    hostId: "h1",
    status: "online",
    machineName: "",
    name: "MyBox",
    hasInventory: false,
    installedCount: 0,
  }
  let p_scan = dsp_derive_setup_progress(
    mk_input("", "running", "", "", true, [d_online_name], true, true, true, "", false, false, true),
    strings,
  )
  assert_eq(p_scan.machineName, Some("MyBox"))
  assert_eq(p_scan.steps[3].state, "active")

  // ownerBusy without canRestart, ownerUnconfirmed without canReconnect, machineNameRequired, switchingAccount (delayed & not), sessionSyncError
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("owner-busy", "running", "", "", true, [], false, false, false, "", false, false, true),
      strings,
    ).ownerBusy,
    true,
  )
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("", "running", "", "", true, [], false, false, false, "", true, false, true),
      strings,
    ).steps[0].state,
    "blocked",
  )
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("", "running", "", "", true, [], true, false, false, "", true, false, true),
      strings,
    ).steps[0].actions.length(),
    2,
  )
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("machine-name-required", "stopped", "", "", true, [], true, false, false, "", false, false, true),
      strings,
    ).steps[0].state,
    "blocked",
  )
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("", "stopped", "", "Please name this machine", true, [], false, false, false, "", false, false, true),
      strings,
    ).steps[0].state,
    "blocked",
  )
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("restarting", "starting", "", "", true, [], false, false, false, "", false, true, true),
      strings,
    ).steps[0].detail,
    Some("switch delayed"),
  )
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("restarting", "starting", "", "", true, [], true, false, false, "", false, false, true),
      strings,
    ).steps[0].detail,
    Some("switching"),
  )
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("", "error", "", "", true, [], true, false, false, "sync boom", false, false, true),
      strings,
    ).steps[0].state,
    "error",
  )
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("", "missing", "", "", true, [], false, false, false, "sync boom", false, false, true),
      strings,
    ).steps[0].actions[0],
    "check_again",
  )

  // Service step variants: no status, starting phases, error, stopped, missing (with/without canStart)
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("", "", "", "", false, [], true, true, true, "", false, false, false),
      strings,
    ).steps[1].detail,
    Some("checking"),
  )
  let starting_cases : FixedArray[(String, String, String)] = [
    ("installing_cli", "", "installing"),
    ("checking_existing", "", "checking"),
    ("waiting_for_service", "", "waiting"),
    ("spawning_daemon", "", "spawning"),
    ("restarting", "", "restarting"),
    ("starting_service", "LaunchAgent", "launchagent"),
    ("starting_service", "Scheduled Task", "wintask"),
    ("starting_service", "systemd", "systemd"),
    ("starting_service", "other", "starting"),
    ("unknown_phase", "", "starting"),
  ]
  for i = 0; i < starting_cases.length(); i = i + 1 {
    let (ph, msg, expected_det) = starting_cases[i]
    let p = dsp_derive_setup_progress(
      mk_input("", "starting", ph, msg, true, [], true, true, true, "", false, false, true),
      strings,
    )
    assert_eq(p.steps[1].detail, Some(expected_det))
  }
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("", "error", "", "", true, [], true, false, true, "", false, false, true),
      strings,
    ).steps[1].actions[0],
    "check_again",
  )
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("", "stopped", "", "", true, [], true, false, true, "", false, false, true),
      strings,
    ).steps[1].state,
    "blocked",
  )
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("", "stopped", "", "", true, [], true, true, true, "", false, false, true),
      strings,
    ).steps[1].actions[0],
    "start_daemon",
  )
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("", "missing", "", "", true, [], true, false, true, "", false, false, true),
      strings,
    ).steps[1].actions.length(),
    0,
  )
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("", "missing", "", "", true, [], true, true, true, "", false, false, true),
      strings,
    ).steps[1].actions[0],
    "start_daemon",
  )
  // Connect step: checkingConnection (daemonsLoaded=false), connectingHost, connectingDelayed
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("", "running", "", "", true, [], true, true, true, "", false, false, false),
      strings,
    ).steps[2].detail,
    Some("checking conn"),
  )
  assert_eq(
    dsp_derive_setup_progress(
      mk_input("", "running", "", "", true, [], true, true, true, "", false, true, true),
      strings,
    ).steps[2].detail,
    Some("conn delayed"),
  )
  // Match by machineId miss + empty hostId
  let input_mid : MbtDesktopSetupInput = {
    ..mk_input("", "running", "", "", true, [d_online_empty], true, true, true, "", false, false, true),
    machineId: "m-other",
    hostLabel: "HostX",
  }
  assert_eq(dsp_derive_setup_progress(input_mid, strings).machineName, Some("HostX"))
}

///|
test "memory_diff_model covers compaction, bridge, tail, topic, atomic code, preview code/table, and summary await" {
  // Invalid JSON fallbacks
  assert_eq(mdm_compact_rich_diff_doc_json("bad", 120, 28, 28, 18, 26).elidedChars, 0)
  assert_true(str_contains(mdm_clip_rich_diff_preview_doc_json("bad", 28), "paragraph"))

  // Long paragraph with topic, leading context, bridge context, trailing context, entity refs, markdown_inline, and atomic code
  let long_before = "Topic: " + "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon "
  let long_bridge = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen "
  let long_after = " page:12345678-1234-1234-1234-123456789abc#sec-1 and channel:12345678-1234-1234-1234-123456789abc trailing unchanged prose that is definitely long enough to compact cleanly at word boundaries."
  let doc_json = "{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\",\"content\":[" +
    "{\"type\":\"text\",\"text\":" + Json::string(long_before).stringify() + "}," +
    "{\"type\":\"text\",\"text\":\"NEW1\",\"marks\":[{\"type\":\"inserted\"}]}," +
    "{\"type\":\"text\",\"text\":" + Json::string(long_bridge).stringify() + "}," +
    "{\"type\":\"markdown_inline\",\"attrs\":{\"source\":\"*raw*\"}}," +
    "{\"type\":\"text\",\"text\":\"DEL1\",\"marks\":[{\"type\":\"deleted\"}]}," +
    "{\"type\":\"text\",\"text\":" + Json::string(long_after).stringify() + "}" +
    "]}]}"
  let comp = mdm_compact_rich_diff_doc_json(doc_json, 120, 28, 28, 18, 26)
  assert_true(comp.elidedChars > 100)
  assert_true(str_contains(comp.docJson, "diff_elided"))

  // Leading without topic + atomic code node near budget
  let atomic_doc = "{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\",\"content\":[" +
    "{\"type\":\"text\",\"text\":\"shortprefixwithnocolonandlotsofunspacedwords1234567890123456789012345678901234567890 \"}," +
    "{\"type\":\"text\",\"text\":\"long_atomic_code_identifier_value\",\"marks\":[{\"type\":\"code\"}]}," +
    "{\"type\":\"text\",\"text\":\"INS\",\"marks\":[{\"type\":\"inserted\"}]}," +
    "{\"type\":\"text\",\"text\":\"long_atomic_link_identifier_value\",\"marks\":[{\"type\":\"link\"}]}," +
    "{\"type\":\"text\",\"text\":\" and lots of trailing unchanged prose text here to force compaction of the trailing run as well\"}" +
    "]}]}"
  let comp2 = mdm_compact_rich_diff_doc_json(atomic_doc, 100, 25, 25, 15, 20)
  assert_true(comp2.elidedChars > 0)

  // Clip preview on code_block, table (with changed row & header), nested blockquote, and short leading
  let code_doc = "{\"type\":\"doc\",\"content\":[{\"type\":\"code_block\",\"content\":[{\"type\":\"text\",\"text\":\"\\n  const x = 1;\\n  const y = 2;\"}]}]}"
  assert_true(str_contains(mdm_clip_rich_diff_preview_doc_json(code_doc, 28), "const x = 1;"))
  let empty_code_doc = "{\"type\":\"doc\",\"content\":[{\"type\":\"code_block\",\"content\":[]}]}"
  assert_true(str_contains(mdm_clip_rich_diff_preview_doc_json(empty_code_doc, 28), "paragraph"))

  let table_doc = "{\"type\":\"doc\",\"content\":[{\"type\":\"table\",\"content\":[" +
    "{\"type\":\"table_row\",\"content\":[{\"type\":\"table_cell\",\"content\":[{\"type\":\"text\",\"text\":\"H1\"}]},{\"type\":\"table_cell\",\"content\":[{\"type\":\"text\",\"text\":\"H2\"}]}]}," +
    "{\"type\":\"table_row\",\"content\":[{\"type\":\"table_cell\",\"attrs\":{\"change\":\"updated\"},\"content\":[{\"type\":\"text\",\"text\":\"V1\"}]},{\"type\":\"table_cell\",\"content\":[{\"type\":\"text\",\"text\":\"V2\"}]}]}" +
    "]}]}"
  assert_true(str_contains(mdm_clip_rich_diff_preview_doc_json(table_doc, 28), "V1"))
  let table_inline_chg = "{\"type\":\"doc\",\"content\":[{\"type\":\"table\",\"content\":[" +
    "{\"type\":\"table_row\",\"content\":[{\"type\":\"table_cell\",\"content\":[{\"type\":\"text\",\"text\":\"H1\"}]}]}," +
    "{\"type\":\"table_row\",\"content\":[{\"type\":\"table_cell\",\"content\":[{\"type\":\"text\",\"text\":\"Changed\",\"marks\":[{\"type\":\"inserted\"}]}]}]}" +
    "]}]}"
  assert_true(str_contains(mdm_clip_rich_diff_preview_doc_json(table_inline_chg, 28), "Changed"))

  let bq_doc = "{\"type\":\"doc\",\"content\":[{\"type\":\"blockquote\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"0123456789012345678901234567890123456789 \"},{\"type\":\"text\",\"text\":\"edit\",\"marks\":[{\"type\":\"inserted\"}]}]}]}]}"
  assert_true(str_contains(mdm_clip_rich_diff_preview_doc_json(bq_doc, 20), "…"))

  assert_eq(mdm_should_fold_removed_rich_diff("added", "x"), false)
  assert_eq(mdm_should_fold_removed_rich_diff("removed", "short"), false)
  assert_eq(mdm_format_folded_text_preview("  hello   world  ", 40), "hello world")
  assert_eq(mdm_format_folded_text_preview("hello world here", 5), "hello…")

  assert_eq(mdm_should_await_revision_summary("read", true, false, 1, 2, true, 1000.0, 2000.0), false)
  assert_eq(mdm_should_await_revision_summary("updated", true, true, 1, 2, true, 1000.0, 2000.0), false)
  assert_eq(mdm_should_await_revision_summary("updated", true, false, 2, 2, true, 1000.0, 2000.0), false)
  assert_eq(mdm_should_await_revision_summary("updated", true, false, 1, 2, false, 0.0, 2000.0), false)
  assert_eq(mdm_should_await_revision_summary("updated", true, false, 1, 2, true, 1000.0, 5000.0), true)
  assert_eq(mdm_should_await_revision_summary("updated", true, false, 1, 2, true, 1000.0, 99999.0), false)
}

///|
test "draft_standby_state covers parsing, malformed payloads, panel FSM, optimistic switch, and TTL rollback" {
  // Invalid payloads
  assert_eq(dss_parse_response_json("").ok, false)
  assert_eq(dss_parse_response_json("{}").ok, false)
  assert_eq(dss_parse_response_json("{\"collaborator\":null}").ok, false)
  assert_eq(dss_parse_response_json("{\"collaborator\":null,\"candidates\":[{}]}").ok, false)
  assert_eq(dss_parse_response_json("{\"collaborator\":{\"ownerUserId\":\"u\",\"machineId\":\"m\",\"harness\":\"h\",\"agentName\":\"a\",\"standbyState\":\"bad\",\"warmCapable\":true},\"candidates\":[]}").ok, false)
  assert_eq(dss_parse_response_json("{\"collaborator\":{\"ownerUserId\":\"u\",\"machineId\":\"m\",\"harness\":\"h\",\"agentName\":\"a\",\"standbyState\":\"ready\",\"warmCapable\":true,\"model\":42},\"candidates\":[]}").ok, false)
  assert_eq(dss_parse_response_json("{\"collaborator\":{\"ownerUserId\":\"u\",\"machineId\":\"m\",\"harness\":\"h\",\"agentName\":\"a\",\"standbyState\":\"ready\",\"warmCapable\":true,\"spaceId\":42},\"candidates\":[]}").ok, false)
  assert_eq(dss_parse_response_json("{\"collaborator\":{\"ownerUserId\":\"u\",\"machineId\":\"m\",\"harness\":\"h\",\"agentName\":\"a\",\"standbyState\":\"ready\",\"warmCapable\":true,\"machineName\":42},\"candidates\":[]}").ok, false)
  assert_eq(dss_parse_response_json("{\"collaborator\":{\"ownerUserId\":\"u\",\"machineId\":\"m\",\"harness\":\"h\",\"agentName\":\"a\",\"standbyState\":\"ready\",\"warmCapable\":true,\"effort\":42},\"candidates\":[]}").ok, false)
  assert_eq(dss_parse_response_json("{\"collaborator\":{\"ownerUserId\":\"\",\"machineId\":\"m\",\"harness\":\"h\",\"agentName\":\"a\",\"standbyState\":\"ready\",\"warmCapable\":true},\"candidates\":[]}").ok, false)
  assert_eq(dss_parse_response_json("{\"collaborator\":{\"ownerUserId\":\"u\",\"machineId\":\"\",\"harness\":\"h\",\"agentName\":\"a\",\"standbyState\":\"ready\",\"warmCapable\":true},\"candidates\":[]}").ok, false)
  assert_eq(dss_parse_response_json("{\"collaborator\":{\"ownerUserId\":\"u\",\"machineId\":\"m\",\"harness\":\"\",\"agentName\":\"a\",\"standbyState\":\"ready\",\"warmCapable\":true},\"candidates\":[]}").ok, false)
  assert_eq(dss_parse_response_json("{\"collaborator\":{\"ownerUserId\":\"u\",\"machineId\":\"m\",\"harness\":\"h\",\"agentName\":\"\",\"standbyState\":\"ready\",\"warmCapable\":true},\"candidates\":[]}").ok, false)
  assert_eq(dss_parse_response_json("{\"collaborator\":{\"ownerUserId\":\"u\",\"machineId\":\"m\",\"harness\":\"h\",\"agentName\":\"a\",\"standbyState\":\"ready\"},\"candidates\":[]}").ok, false)
  assert_eq(dss_parse_response_json("{\"collaborator\":123,\"candidates\":[]}").ok, false)

  let valid_json = "{\"collaborator\":{\"ownerUserId\":\"u1\",\"machineId\":\"m1\",\"harness\":\"claude\",\"agentName\":\"Claude\",\"standbyState\":\"ready\",\"warmCapable\":true,\"model\":\"opus\",\"effort\":\"high\"},\"candidates\":[]}"
  let parsed = dss_parse_response_json(valid_json)
  assert_eq(parsed.ok, true)
  assert_eq(parsed.kind, "active")
  assert_eq(parsed.candidates.length(), 1)
  let c1 = parsed.collaborator.unwrap()
  let c2 : MbtStandbyCollaborator = {
    ownerUserId: "u1",
    machineId: "m2",
    harness: "codex",
    agentName: "Codex",
    standbyState: "online",
    warmCapable: false,
    spaceId: None,
    machineName: Some("Box"),
    model: None,
    effort: None,
  }
  let c3 : MbtStandbyCollaborator = { ..c2, machineId: "m3", warmCapable: true }

  // Hint
  assert_true(dss_project_collaborator_hint(None) is None)
  let hint = dss_project_collaborator_hint(Some(c1)).unwrap()
  assert_eq(hint.model, Some("opus"))
  assert_eq(hint.effort, Some("high"))

  // Registrations & snapshot & panel FSM
  assert_eq(dss_summarize_registrations(false, true, []).kind, "error")
  assert_eq(dss_summarize_registrations(false, false, []).kind, "loading")
  let cat_manual = dss_summarize_registrations(true, false, [
    { state: "enabled", machineOnline: true, hasAutoAssignFalse: true },
    { state: "disabled", machineOnline: false, hasAutoAssignFalse: false },
  ])
  assert_eq(cat_manual.manualOnlyOnlineCount, 1)
  assert_eq(cat_manual.registeredCount, 2)

  assert_eq(dss_build_standby_query_snapshot(None, [], true, false, false).kind, "loading")
  assert_eq(dss_build_standby_query_snapshot(None, [], false, true, false).kind, "error")
  assert_eq(dss_build_standby_query_snapshot(None, [], false, false, false).kind, "idle")
  assert_eq(dss_build_standby_query_snapshot(None, [c1], false, false, true).kind, "error")
  let empty_q = dss_build_standby_query_snapshot(None, [], false, false, true)
  assert_eq(empty_q.kind, "loaded_empty")
  let active_q = dss_build_standby_query_snapshot(Some(c1), [c1, c2], false, false, true)
  assert_eq(dss_resolve_panel_state(active_q, cat_manual, true).canSwitch, true)
  assert_eq(dss_resolve_panel_state(empty_q, cat_manual, true).kind, "manual_mention_only")
  assert_eq(dss_resolve_panel_state(empty_q, dss_summarize_registrations(true, false, []), true).kind, "unconnected")
  assert_eq(dss_resolve_panel_state(empty_q, dss_summarize_registrations(false, false, []), true).kind, "loading")
  assert_eq(dss_resolve_panel_state(empty_q, dss_summarize_registrations(false, true, []), true).kind, "error")
  assert_eq(
    dss_resolve_panel_state(
      empty_q,
      dss_summarize_registrations(true, false, [{ state: "disabled", machineOnline: false, hasAutoAssignFalse: false }]),
      true,
    ).kind,
    "registered_unavailable",
  )

  // Optimistic switch: ready, warming, online
  assert_eq(dss_apply_optimistic_switch(c1, [c1, c2]).collaborator.standbyState, "ready")
  assert_eq(dss_apply_optimistic_switch(c2, [c1, c2]).collaborator.standbyState, "online")
  assert_eq(dss_apply_optimistic_switch(c3, [c1, c3]).collaborator.standbyState, "warming")

  // Commit + rollback + scoped view
  let dec_bad = dss_decode_standby_commit_json("bad", None, 100.0)
  assert_eq(dec_bad.ok, false)
  let dec_empty = dss_decode_standby_commit_json("{\"collaborator\":null,\"candidates\":[]}", None, 100.0)
  assert_eq(dec_empty.ok, true)
  let dec_ok = dss_decode_standby_commit_json(valid_json, Some(dss_collaborator_key_of(c2)), 100.0)
  assert_eq(dec_ok.ok, true)
  assert_eq(dec_ok.committed.hasReadyObservedAt, true)
  assert_eq(dss_snapshot_has_ready_slot(None, [c1]), true)
  assert_eq(dss_snapshot_has_ready_slot(None, [c2]), false)
  let not_expired = dss_resolve_committed_rollback(dec_ok.committed, 150.0, 1000.0)
  assert_eq(not_expired.hasReadyObservedAt, true)
  let expired = dss_resolve_committed_rollback(dec_ok.committed, 2000.0, 1000.0)
  assert_eq(expired.hasReadyObservedAt, false)
  assert_eq(expired.collaborator.unwrap().standbyState, "online")
  let dg_nonready = dss_downgrade_expired_ready(Some(c2), [c2])
  assert_eq(dg_nonready.collaborator.unwrap().standbyState, "online")

  let sv = dss_create_empty_scoped_view("s1", true)
  assert_eq(dss_project_scoped_view(sv, "s1", false).loading, true)
  assert_eq(dss_project_scoped_view(sv, "s2", false).scopeKey, "s2")
}

///|
test "auto_launch_completion covers field matching, filtering, interleaving, and completion" {
  assert_eq(alc_has_leading_horizontal_space(" x"), true)
  assert_eq(alc_has_leading_horizontal_space("\nx"), false)
  assert_eq(alc_launch_field_prefix("repo:foo"), true)
  assert_eq(alc_launch_field_prefix("param.fast"), true)
  assert_eq(alc_launch_field_prefix("mod"), true)
  assert_eq(alc_launch_field_prefix("zzz"), false)

  // Summon selection with unsorted spans, error span, and non-ws gap
  let spans : FixedArray[MbtSummonSpan] = [
    { start: 10, end: 15, hasError: false },
    { start: 0, end: 5, hasError: false },
    { start: 20, end: 25, hasError: true },
  ]
  assert_eq(alc_select_summon_at_completion("@auto  x  @codex  y  @bad ", 7, spans), 1)
  assert_eq(alc_select_summon_at_completion("@auto  x  @codex  y  @bad ", 9, spans), -1)
  assert_eq(alc_select_summon_at_completion("@auto  x  @codex  y  @bad ", 26, spans), -1)
  assert_eq(alc_select_summon_at_completion("no summons", 3, []), -1)

  // Match launch field candidate: negative cursor, quoted with escaped quotes, bare value, invalid colon field
  assert_true(alc_match_launch_field_candidate("@auto ", -1) is None)
  assert_true(alc_match_launch_field_candidate("@auto ", 6) is None)
  assert_true(alc_match_launch_field_candidate("@auto unknown:val", 17) is None)
  let qm = alc_match_launch_field_candidate("@auto pwd:\"/a \"\"b\"\"\" tail", 16).unwrap()
  assert_eq(qm.start, 6)
  assert_eq(qm.tokenEnd, 20)
  let bare = alc_match_launch_field_candidate("@auto 高", 7).unwrap()
  assert_eq(bare.query, "高")
  assert_true(alc_match_launch_field_candidate("@auto @foo", 10) is None)
  assert_true(alc_match_launch_field_candidate("@auto repo:a b", 14) is Some(_))

  let cands : FixedArray[MbtLaunchCandidateFilterInput] = [
    { id: "launch:auto", name: "auto", description: "Auto", launchField: "", hasHarnessTag: false, tagValue: "", hasTagValue: false, paramValuesJson: "" },
    { id: "launch:harness:codex:", name: "@codex", description: "Agent", launchField: "harness", hasHarnessTag: true, tagValue: "codex", hasTagValue: true, paramValuesJson: "" },
    { id: "launch:model:neon-high:", name: "model:neon-high", description: "Model", launchField: "model", hasHarnessTag: false, tagValue: "neon-high", hasTagValue: true, paramValuesJson: "" },
    { id: "launch:parameter:fast:on", name: "param.fast:on", description: "Fast", launchField: "parameters", hasHarnessTag: false, tagValue: "", hasTagValue: false, paramValuesJson: "{\"fast\":\"on\"}" },
  ]
  assert_eq(alc_filter_launch_candidate_indices(cands, "fast:\"on\"").length(), 1)
  assert_eq(alc_filter_launch_candidate_indices(cands, "param.fast:on").length(), 1)
  assert_eq(alc_filter_launch_candidate_indices(cands, "model:\"neon\"").length(), 1)
  assert_eq(alc_filter_launch_candidate_indices(cands, "auto").length(), 1)
  assert_eq(alc_launch_field_candidate_indices(cands, "mo").length(), 1)
  assert_eq(alc_launch_field_candidate_indices(cands, "fa").length(), 1)
  assert_eq(alc_launch_field_candidate_indices(cands, "high").length(), 1)
  assert_eq(alc_launch_field_candidate_indices(cands, "").length(), 4)
  assert_eq(alc_summon_start_indices(cands).length(), 2)
  assert_eq(alc_summon_condition_indices(cands, "").length(), 0)
  assert_eq(alc_summon_condition_indices(cands, "model:neon").length(), 1)
  assert_eq(alc_summon_condition_indices(cands, "high").length(), 1)
  assert_eq(alc_interleave_field_indices(["a", "a", "b", "c"]).length(), 4)

  // Complete launch fragment: harness with & without summon, CJK leading space, existing trailing space, fresh condition, auto
  let e1 = alc_complete_launch_fragment("中文@co", 2, 5, false, 0, true, true, "@codex")
  assert_eq(e1.value, "中文 @codex ")
  let e2 = alc_complete_launch_fragment("@auto cod", 6, 9, true, 0, true, true, "@codex")
  assert_eq(e2.value, "@codex ")
  let e3 = alc_complete_launch_fragment("中文@m next", 2, 4, false, 0, false, true, "@auto model:x")
  assert_eq(e3.value, "中文 @model:x next")
  let e4 = alc_complete_launch_fragment("@auto m", 6, 7, true, 0, false, true, "@auto model:x")
  assert_eq(e4.value, "@auto model:x ")
  let e5 = alc_complete_launch_fragment("@a", 0, 2, false, 0, false, false, "@auto")
  assert_eq(e5.value, "@auto ")
  assert_eq(alc_is_summon_already_landed(0, 5, [{ start: 0, end: 5 }]), false)
  assert_eq(alc_is_summon_already_landed(0, 5, [{ start: 10, end: 15 }]), true)
}

///|
test "page_doc_hast converts all schema nodes, marks, URLs, picture rows, and norn blocks" {
  assert_eq(pdh_attachment_place_from_src("attachment:3", None).numValue, 3)
  assert_eq(pdh_attachment_place_from_src("attachment:0", None).kind, "none")
  assert_eq(pdh_attachment_place_from_src("attachment:1a", None).kind, "none")
  assert_eq(pdh_attachment_place_from_src("media:x", Some("h1")).kind, "hash")

  assert_eq(pdh_message_url_transform("attachment:1", false, false), "attachment:1")
  assert_eq(pdh_message_url_transform("xmatrix:github/a/b/c", false, true), "xmatrix:github/a/b/c")
  assert_eq(pdh_message_url_transform("xmatrix:connector/github_1", false, false), "xmatrix:connector/github_1")
  assert_eq(pdh_message_url_transform("xmatrix:connector/bad!", false, false), "")
  assert_eq(pdh_message_url_transform("relative/path:1", false, false), "relative/path:1")
  assert_eq(pdh_message_url_transform("https://example.com", false, false), "https://example.com")
  assert_eq(pdh_message_url_transform("javascript:alert(1)", false, false), "")
  assert_eq(pdh_message_url_transform("plain", false, false), "plain")

  let pic_row = "{\"type\":\"paragraph\",\"content\":[{\"type\":\"image\",\"attrs\":{\"src\":\"attachment:1\"}},{\"type\":\"hard_break\"},{\"type\":\"text\",\"text\":\"   \"},{\"type\":\"image\",\"attrs\":{\"src\":\"media:h1\"}}]}"
  assert_eq(pdh_is_attachment_picture_row_json(pic_row, "{\"media:h1\":\"hash1\"}"), true)
  assert_eq(pdh_is_attachment_picture_row_json("bad", "{}"), false)
  assert_eq(pdh_is_attachment_picture_row_json("{\"type\":\"heading\",\"content\":[]}", "{}"), false)
  assert_eq(pdh_is_attachment_picture_row_json("{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"hi\"}]}", "{}"), false)

  let full_doc = "{\"type\":\"doc\",\"content\":[" +
    "{\"type\":\"heading\",\"attrs\":{\"level\":2,\"change\":\"updated\"},\"sourceSpan\":{\"start\":0,\"end\":5},\"content\":[{\"type\":\"text\",\"text\":\"Hi\",\"marks\":[{\"type\":\"strong\"},{\"type\":\"em\"},{\"type\":\"strike\"},{\"type\":\"inserted\"},{\"type\":\"deleted\"},{\"type\":\"code\"}]}]}," +
    "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"lnk\",\"marks\":[{\"type\":\"link\",\"attrs\":{\"href\":\"https://a.com\",\"title\":\"T\"}}]},{\"type\":\"text\",\"text\":\"pend\",\"marks\":[{\"type\":\"link\",\"attrs\":{\"href\":\"xmatrix-streaming-link:pending\"}}]},{\"type\":\"text\",\"text\":\"ref\",\"marks\":[{\"type\":\"link\",\"attrs\":{\"href\":\"page:1\"}}]},{\"type\":\"diff_elided\",\"attrs\":{\"chars\":12}},{\"type\":\"markdown_inline\",\"attrs\":{\"source\":\"*m*\"}}]}," +
    "{\"type\":\"horizontal_rule\"}," +
    "{\"type\":\"blockquote\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"image\",\"attrs\":{\"src\":\"attachment:2\",\"alt\":\"pic\"}}]}]}," +
    "{\"type\":\"code_block\",\"attrs\":{\"language\":\"norn demo\"},\"content\":[{\"type\":\"text\",\"text\":\"run()\"}]}," +
    "{\"type\":\"bullet_list\",\"content\":[{\"type\":\"list_item\",\"attrs\":{\"checked\":true},\"content\":[]},{\"type\":\"list_item\",\"attrs\":{\"checked\":false},\"content\":[]}]}," +
    "{\"type\":\"ordered_list\",\"attrs\":{\"order\":3},\"content\":[]}," +
    "{\"type\":\"table\",\"content\":[{\"type\":\"table_row\",\"content\":[{\"type\":\"table_header\",\"attrs\":{\"align\":\"left\"},\"content\":[]},{\"type\":\"table_cell\",\"content\":[]}]}]}," +
    "{\"type\":\"markdown\",\"content\":[{\"type\":\"text\",\"text\":\"raw\"}]}," +
    "{\"type\":\"paragraph\",\"content\":[{\"type\":\"image\",\"attrs\":{\"src\":\"media:h1\",\"alt\":\"a\",\"title\":\"t\"}}]}," +
    "{\"type\":\"unknown_node\"}" +
    "]}"
  let res = pdh_page_json_to_hast_json(
    full_doc,
    true,
    0,
    "{\"media:h1\":\"hash1\"}",
    "[]",
    "[\"page:1\"]",
    "[\"norn demo\"]",
  )
  assert_eq(res.nornRunCount, 1)
  assert_eq(res.picturedHashes.length(), 1)
  assert_true(str_contains(res.hastJson, "dataStreamingLink"))
  assert_true(str_contains(res.hastJson, "![pic](attachment:2)"))
  assert_true(str_contains(res.hastJson, "xmatrix-diff-elided"))
}

///|
test "memory_slice_model covers splitting, normalization, focus prep, saving, reconciliation, heading strip, and preview" {
  assert_eq(
    msm_normalize_memory_match_text("`code` **[Link](https://x)**\n- item 1\n1. item 2\n> # quote"),
    "code link item 1 item 2 quote",
  )
  let body = "# Title\n\nIntro line\n\n```ts\nconst a = 1;\n```\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n- bullet 1\n  cont 1\n- bullet 2\n\n## Sec\n\nPara 1\n\nPara 2\n"
  let blocks = msm_split_section_prose_blocks(body, 0, body.length())
  assert_true(blocks.length() >= 6)
  assert_eq(msm_split_section_prose_blocks(body, 5, 5).length(), 0)

  assert_true(msm_find_memory_prose_block_range(body, "Para 1") is Some(_))
  assert_true(msm_find_memory_prose_block_range(body, "Para") is Some(_))
  assert_true(msm_find_memory_prose_block_range(body, "a") is None)

  let focus = msm_resolve_diff_focus_texts(
    [
      { blockId: "sec", kind: "removed", plainText: "gone" },
      { blockId: "sec", kind: "added", plainText: "kept" },
    ],
    true,
    "sec",
    true,
    1,
  )
  assert_eq(focus.length(), 1)
  assert_eq(focus[0], "kept")
  let focus_all = msm_resolve_diff_focus_texts(
    [{ blockId: "", kind: "added", plainText: "preamble" }],
    false,
    "",
    false,
    -1,
  )
  assert_eq(focus_all[0], "preamble")

  // Prepare & finalize preamble, empty section, and focused section
  let prep_pre = msm_prepare_section_slice(
    "P1\n\nP2\n\n# H",
    true,
    "",
    "",
    0,
    0,
    7,
    0,
    7,
    ["P2"],
    false,
    0,
    false,
    0,
  )
  assert_eq(prep_pre.ready, true)
  let fin_pre = msm_finalize_section_slice(
    "P1\n\nP2\n\n# H",
    true,
    "",
    "",
    0,
    0,
    7,
    None,
    prep_pre.proseBlocks,
    0,
    1,
    0,
    0,
  )
  assert_eq(fin_pre.sectionId, None)

  let empty_prep = msm_prepare_section_slice(
    "## Empty\n",
    false,
    "empty",
    "Empty",
    2,
    0,
    9,
    0,
    9,
    [],
    false,
    0,
    false,
    0,
  )
  assert_eq(empty_prep.isEmptyBody, true)

  // Save payload & advance & reconcile (preamble + heading-included + mid-section)
  assert_eq(msm_format_section_for_save(None, "abc"), "abc\n")
  assert_eq(msm_format_section_for_save(Some("## H"), "## H\nbody"), "## H\nbody\n")
  assert_eq(msm_format_section_for_save(Some("## H"), "body"), "## H\n\nbody\n")
  assert_eq(msm_format_section_for_save(Some("## H"), ""), "## H\n")

  let adv_pre = msm_advance_slice_after_save("P1\n\nP2\n\n# H", fin_pre, "P1-new\n\nP2")
  assert_true(str_contains(adv_pre.nextPageBody, "P1-new"))
  assert_true(
    msm_reconcile_slice(
      "Prefix\n\nP1-new\n\nP2\n\n# H",
      adv_pre.nextPageBody,
      adv_pre.nextSlice,
      false,
      0,
      0,
    )
    is Some(_),
  )

  let sec_slice : MbtMemorySectionSlice = {
    sectionId: Some("sec"),
    sectionTitle: Some("Sec"),
    headingLine: Some("## Sec"),
    headingIncludedInEdit: true,
    markdown: "## Sec\n\nPara 1",
    editableMarkdown: "## Sec\n\nPara 1",
    sectionStart: 0,
    sectionEnd: 22,
    sliceStart: 0,
    sliceEnd: 14,
    omittedBefore: 0,
    omittedAfter: 1,
    isPartialPage: true,
    isEmptyBody: false,
  }
  let adv_sec = msm_advance_slice_after_save("## Sec\n\nPara 1\n\nPara 2\n## Next", sec_slice, "Para 1b")
  assert_true(str_contains(adv_sec.payload.body, "Para 2"))
  let mid_slice : MbtMemorySectionSlice = { ..sec_slice, headingIncludedInEdit: false, sliceStart: 8, sliceEnd: 14 }
  assert_true(str_contains(msm_build_save_payload("## Sec\n\nPara 1\n\nPara 2", mid_slice, "Mid").body, "Mid"))
  assert_true(
    msm_reconcile_slice("## Sec\n\nPara 1", "## Sec\n\nPara 1", sec_slice, true, 0, 14)
    is Some(_),
  )
  assert_true(
    msm_reconcile_slice("other", "expected", sec_slice, false, 0, 0) is None,
  )
  assert_true(
    msm_reconcile_slice("## Sec\n\nPara 1\n\nPara 2", "expected", sec_slice, true, 0, 22)
    is Some(_),
  )

  // Extract edited slices, strip redundant heading, compact preview
  let edited = msm_extract_edited_slices([
    { blockId: "b1", section: "S1", kind: "added", lineText: " hello " },
    { blockId: "b1", section: "S1", kind: "removed", lineText: "gone" },
  ])
  assert_eq(edited.length(), 1)
  assert_eq(edited[0].hasNonRemoval, true)

  assert_eq(
    msm_strip_redundant_leading_heading("\u{FEFF}# Title #\n\nBody", "Title", None),
    "Body",
  )
  assert_eq(
    msm_strip_redundant_leading_heading("## Sec\n\nBody", "Title", Some("Sec")),
    "Body",
  )
  assert_eq(
    msm_strip_redundant_leading_heading("## Other\n\nBody", "Title", Some("Sec")),
    "## Other\n\nBody",
  )
  assert_eq(msm_strip_redundant_leading_heading("plain", "Title", None), "plain")

  assert_eq(msm_compact_preview_text("").text, "")
  let pv = msm_compact_preview_text(
    "```ts\nconst x = 1\n```\n| A | B |\n| --- | --- |\n| 1 | 2 |\n# H\n- [link](u)\n> quote\n1. item",
  )
  assert_eq(pv.truncated, true)
  assert_true(str_contains(pv.text, "link"))
}

///|
test "collaborative_selection covers colors, reading focus, LF offsets, AST runs, wrapping, and slot emission" {
  assert_eq(cs_selection_background("#f0a", 0.22), "rgba(255, 0, 170, 0.22)")
  assert_eq(cs_selection_background("#112233", 0.5), "rgba(17, 34, 51, 0.5)")
  assert_eq(cs_selection_background("var(--c)", 0.22), "color-mix(in srgb, var(--c) 22%, transparent)")
  assert_eq(cs_selection_background("", 0.22), "color-mix(in srgb, #888888 22%, transparent)")
  assert_true(str_contains(cs_comment_anchor_style("#f2b632", true), "0.23"))
  assert_true(str_contains(cs_comment_anchor_style("#f2b632", false), "0.13"))

  // Reading focus range: empty, mention clause, long clause break, fence/table/list/blockquote/ordered skip
  assert_true(cs_extract_reading_focus_range("   ", "a") is None)
  let r_long = cs_extract_reading_focus_range(
    "This is a very long first sentence before the mention. Please @claude:1 review this long trailing part carefully and merge it now.",
    "@claude:1",
  )
  assert_true(r_long is Some(_))
  let r_skip = cs_extract_reading_focus_range(
    "```\ncode\n```\n|---|---|\n- [x] task item\n",
    "other",
  )
  assert_true(r_skip is Some(_))
  let r_bq = cs_extract_reading_focus_range("> quote line", "")
  assert_true(r_bq is Some(_))
  let r_ol = cs_extract_reading_focus_range("1. ordered line", "")
  assert_true(r_ol is Some(_))
  let r_hd = cs_extract_reading_focus_range("### Heading line", "")
  assert_true(r_hd is Some(_))

  assert_eq(cs_normalize_raw_offset_for_lf("a\r\nb\r\nc", 5), 3)
  assert_eq(cs_normalize_raw_offset_for_lf("abc", -1), 0)
  assert_eq(cs_normalize_raw_offset_for_lf("abc", 99), 3)

  let sliced = cs_slice_hast_text_node_json(
    "{\"type\":\"text\",\"value\":\"hello\",\"position\":{\"start\":{\"offset\":10},\"end\":{\"offset\":15}}}",
    "hello",
    1,
    4,
  )
  assert_true(str_contains(sliced, "\"offset\":11"))
  assert_eq(
    cs_collect_visible_hast_text_json("{\"type\":\"root\",\"children\":[{\"type\":\"text\",\"value\":\"ab\"}]}"),
    "ab",
  )
  assert_eq(cs_collect_visible_hast_text_json("bad"), "")

  // Runs & code spans + wrap + splittable + emit slots (paragraph split, tight li split, table colspan, unowned)
  let tree_json = "{\"type\":\"root\",\"children\":[" +
    "{\"type\":\"element\",\"tagName\":\"p\",\"position\":{\"start\":{\"offset\":0},\"end\":{\"offset\":20}},\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"hello \",\"position\":{\"start\":{\"offset\":0},\"end\":{\"offset\":6}}},{\"type\":\"element\",\"tagName\":\"br\",\"properties\":{},\"children\":[]},{\"type\":\"element\",\"tagName\":\"code\",\"position\":{\"start\":{\"offset\":6},\"end\":{\"offset\":13}},\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"world\"}]}]}," +
    "{\"type\":\"element\",\"tagName\":\"pre\",\"position\":{\"start\":{\"offset\":20},\"end\":{\"offset\":35}},\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"code\",\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"code\"}]}]}," +
    "{\"type\":\"element\",\"tagName\":\"ul\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"li\",\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"item text\",\"position\":{\"start\":{\"offset\":36},\"end\":{\"offset\":45}}},{\"type\":\"element\",\"tagName\":\"ul\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"li\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"p\",\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"nested\"}]}]}]}]}]}," +
    "{\"type\":\"element\",\"tagName\":\"table\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"tbody\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"tr\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"td\",\"properties\":{\"colSpan\":2},\"children\":[{\"type\":\"text\",\"value\":\"cell\"}]}]}]}]}" +
    "]}"
  let runs_json = cs_extract_runs_and_code_spans_json(tree_json, Some("hello `world`       ```\ncode\n```    item text"))
  assert_true(str_contains(runs_json, "\"codeElems\""))
  assert_true(str_contains(cs_extract_runs_and_code_spans_json("bad", None), "\"renderedText\":\"\""))

  let ranges_json = "[" +
    "{\"start\":0,\"end\":5,\"color\":\"#ff0000\",\"kind\":\"selection\",\"actorId\":\"u1\",\"actorKind\":\"user\",\"label\":\"Alice\"}," +
    "{\"start\":0,\"end\":5,\"color\":\"#00ff00\",\"kind\":\"reading\",\"fading\":true}," +
    "{\"start\":6,\"end\":11,\"color\":\"#0000ff\",\"kind\":\"coedit\",\"label\":\"Bob\"}," +
    "{\"start\":6,\"end\":11,\"color\":\"#f2b632\",\"kind\":\"anchor\",\"commentId\":\"c1\",\"active\":true,\"label\":\"Carol\"}," +
    "{\"start\":15,\"end\":24,\"color\":\"#f2b632\",\"kind\":\"anchor\",\"commentId\":\"c2\"}" +
    "]"
  let wrapped = cs_wrap_selections_and_collect_hosts_json(tree_json, ranges_json)
  assert_eq(wrapped.highlighted, true)
  assert_true(str_contains(wrapped.hostsJson, "\"c1\""))

  let ids_by_host = "{\"0\":[\"c1\"],\"2\":[\"c2\"],\"4\":[\"c3\"]}"
  let splittable = cs_collect_splittable_host_anchor_ends_json(wrapped.treeJson, ids_by_host)
  assert_true(str_contains(splittable, "\"c1\""))
  let split_plans = "{\"0\":{\"splitBuckets\":{\"6\":[\"c1\"]},\"afterIds\":[\"c1b\"]},\"2\":{\"splitBuckets\":{\"4\":[\"c2\"]},\"afterIds\":[\"c2b\"]}}"
  let emitted = cs_emit_inline_comment_slots_json(
    wrapped.treeJson,
    ids_by_host,
    "[\"unowned1\"]",
    split_plans,
  )
  assert_true(str_contains(emitted, "xmatrix-comment-slot"))
  assert_true(str_contains(emitted, "dataCommentSplitGroup"))
  assert_true(str_contains(emitted, "dataTableRowColspan"))
  assert_true(str_contains(emitted, "unowned1"))
}

///|
test "coverage boost: auto_launch_completion, streaming_markdown_links, page_doc_hast" {
  // auto_launch_completion
  assert_true(alc_match_launch_field_candidate("", 0) is None)
  assert_true(alc_match_launch_field_candidate("a\nrepo:x", 8) is None)
  assert_true(alc_match_launch_field_candidate("@auto repo:", 11) is Some(_))
  assert_true(alc_match_launch_field_candidate("@auto pwd:\"a b\"", 15) is Some(_))
  assert_eq(alc_matches_value_at_word_boundary("abc", ""), false)
  assert_eq(alc_matches_value_at_word_boundary("中-高", "高"), true)
  assert_eq(alc_matches_value_at_word_boundary("中、高", "高"), true)
  let cands2 : FixedArray[MbtLaunchCandidateFilterInput] = [
    { id: "c0", name: "plainval", description: "D", launchField: "", hasHarnessTag: false, tagValue: "", hasTagValue: false, paramValuesJson: "" },
    { id: "c1", name: "quotedval", description: "D", launchField: "model", hasHarnessTag: false, tagValue: "a\"b", hasTagValue: true, paramValuesJson: "" },
    { id: "c2", name: "noprefix", description: "D", launchField: "parameters", hasHarnessTag: false, tagValue: "", hasTagValue: false, paramValuesJson: "{\"k\":\"v\"}" },
  ]
  assert_eq(alc_filter_launch_candidate_indices(cands2, "model:\"a\"\"b\"").length(), 1)
  assert_eq(alc_launch_field_candidate_indices(cands2, "plain").length(), 1)
  assert_eq(alc_launch_field_candidate_indices(cands2, "nop").length(), 1)
  assert_eq(alc_summon_condition_indices(cands2, "quoted").length(), 1)

  // streaming_markdown_links
  assert_eq(stabilize_streaming_markdown_links("`unclosed\n  \t\n[a](https://ok").stabilized, true)
  assert_eq(stabilize_streaming_markdown_links("[a \\] b](https://ok").stabilized, true)
  assert_eq(stabilize_streaming_markdown_links("[a `code` b](https://ok").stabilized, true)
  assert_eq(stabilize_streaming_markdown_links("[a\nb](https://ok").stabilized, true)
  assert_eq(stabilize_streaming_markdown_links("[a [b] c](https://ok").stabilized, true)
  assert_eq(stabilize_streaming_markdown_links("[unclosed](").stabilized, true)
  assert_eq(stabilize_streaming_markdown_links("[unclosed\n\nno](").stabilized, false)
  assert_eq(stabilize_streaming_markdown_links("[a](x.a\nnext").stabilized, false)
  assert_eq(stabilize_streaming_markdown_links("[a](x.1a\nnext").stabilized, false)
  assert_eq(stabilize_streaming_markdown_links("[a](https://x \"t\"\nnext").stabilized, true)
  assert_eq(stabilize_streaming_markdown_links("[a](https://x\\)y").stabilized, true)
  assert_eq(stabilize_streaming_markdown_links("[unclosed").stabilized, false)
  assert_eq(stabilize_streaming_markdown_links("[unclosed [b](").stabilized, true)
  assert_eq(stabilize_streaming_markdown_links("[unclosed [b").stabilized, false)

  // page_doc_hast
  assert_eq(pdh_attachment_place_from_src("attachment:", None).kind, "none")
  assert_eq(pdh_message_url_transform("xmatrix:connector/", false, false), "")
  assert_eq(pdh_message_url_transform("xmatrix:connector/-bad", false, false), "")
  assert_eq(pdh_is_attachment_picture_row_json("{\"type\":\"paragraph\",\"content\":[]}", "{}"), false)
  assert_eq(pdh_is_attachment_picture_row_json("{\"type\":\"paragraph\",\"content\":[123]}", "{}"), false)
  assert_eq(pdh_is_attachment_picture_row_json("{\"type\":\"paragraph\",\"content\":[{\"type\":\"image\"}]}", "{}"), false)
  assert_eq(pdh_is_attachment_picture_row_json("{\"type\":\"paragraph\",\"content\":[{\"type\":\"image\",\"attrs\":{\"src\":\"https://x\"}}]}", "{}"), false)
  assert_eq(pdh_is_attachment_picture_row_json("{\"type\":\"paragraph\",\"content\":[{\"type\":\"markdown_inline\"}]}", "{}"), false)
  let rich_doc = "{\"type\":\"doc\",\"content\":[" +
    "{\"type\":\"heading\",\"attrs\":{\"level\":9},\"content\":[{\"type\":\"text\",\"text\":\"A\",\"sourceSpan\":{\"start\":0,\"end\":1},\"marks\":[{\"type\":\"strong\"}]},{\"type\":\"text\",\"text\":\"B\",\"marks\":[{\"type\":\"strong\"}]},{\"type\":\"text\",\"text\":\"\",\"marks\":[{\"type\":\"code\"}]},{\"type\":\"hard_break\"},{\"type\":\"markdown_inline\",\"attrs\":{\"source\":\"\"}}]}," +
    "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"l1\",\"marks\":[{\"type\":\"link\"}]},{\"type\":\"text\",\"text\":\"l2\",\"marks\":[{\"type\":\"link\",\"attrs\":{\"href\":\"https://a.com\"}}]},{\"type\":\"image\",\"attrs\":{\"src\":\"attachment:1\",\"alt\":\"a\"}}]}," +
    "{\"type\":\"code_block\",\"content\":[]}," +
    "{\"type\":\"markdown\",\"content\":[]}," +
    "{\"type\":\"heading\",\"content\":[]}," +
    "123" +
    "]}"
  let r_pdh = pdh_page_json_to_hast_json(rich_doc, false, 0, "{}", "[]", "[]", "[]")
  assert_eq(r_pdh.picturedNumbers.length(), 1)
  assert_eq(r_pdh.picturedNumbers[0], 1)
  assert_true(str_contains(pdh_page_json_to_hast_json("bad", false, 0, "{}", "[]", "[]", "[]").hastJson, "root"))
}

///|
test "coverage boost: memory_diff_model and memory_slice_model" {
  // memory_diff_model
  let doc_refs = "{\"type\":\"doc\",\"content\":[" +
    "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"short unchanged\"}]}," +
    "{\"type\":\"paragraph\",\"content\":[" +
    "{\"type\":\"text\",\"text\":\"alpha beta gamma delta page:12345678-1234-1234-1234-123456789abc#中文slug and page:short page:12345678X1234-1234-1234-123456789abc page:12345678-zzzz-1234-1234-123456789abc page:😀2345678-1234-1234-1234-123456789abc \"}," +
    "{\"type\":\"text\",\"text\":\"page:12345678-1234-1234-1234-123456789abc tail\"}," +
    "{\"type\":\"text\",\"text\":\"X\",\"marks\":[{\"type\":\"inserted\"}]}," +
    "{\"type\":\"text\",\"text\":\" short \"}," +
    "{\"type\":\"text\",\"text\":\"Y\",\"marks\":[{\"type\":\"deleted\"}]}," +
    "{\"type\":\"text\",\"text\":\" one two three four supercalifragilisticexpialidocious end trailing text that is long enough to elide cleanly\"}" +
    "]}," +
    "{\"type\":\"paragraph\",\"content\":[" +
    "{\"type\":\"hard_break\"}," +
    "{\"type\":\"text\",\"text\":\"no colon in this long leading run that exceeds twenty eight characters easily yes indeed\"}," +
    "{\"type\":\"text\",\"text\":\"Z\",\"marks\":[{\"type\":\"inserted\"}]}," +
    "{\"type\":\"text\",\"text\":\" short tail\"}" +
    "]}," +
    "{\"type\":\"paragraph\",\"content\":[" +
    "{\"type\":\"text\",\"text\":\"tiny\"}," +
    "{\"type\":\"text\",\"text\":\"a\"}," +
    "{\"type\":\"text\",\"text\":\"b\"}," +
    "{\"type\":\"text\",\"text\":\"c\"}," +
    "{\"type\":\"text\",\"text\":\"Z\",\"marks\":[{\"type\":\"inserted\"}]}," +
    "{\"type\":\"text\",\"text\":\"abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz0123456789\"}" +
    "]}," +
    "{\"type\":\"horizontal_rule\"}" +
    "]}"
  let c1 = mdm_compact_rich_diff_doc_json(doc_refs, 60, 22, 22, 12, 15)
  assert_true(c1.elidedChars > 0)
  let c_short_lead = mdm_clip_rich_diff_preview_doc_json(
    "{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"hi \"},{\"type\":\"text\",\"text\":\"ed\",\"marks\":[{\"type\":\"inserted\"}]}]}]}",
    28,
  )
  assert_true(str_contains(c_short_lead, "hi "))
  assert_true(str_contains(mdm_clip_rich_diff_preview_doc_json("{\"type\":\"doc\",\"content\":[{\"type\":\"table\",\"content\":[]}]}", 28), "paragraph"))
  assert_true(str_contains(mdm_clip_rich_diff_preview_doc_json("{\"type\":\"doc\",\"content\":[{\"type\":\"table\",\"content\":[{\"type\":\"table_row\",\"content\":[]}]}]}", 28), "paragraph"))
  assert_true(str_contains(mdm_clip_rich_diff_preview_doc_json("{\"type\":\"doc\",\"content\":[{\"type\":\"table\",\"content\":[{\"type\":\"table_row\",\"content\":[{\"type\":\"table_cell\",\"content\":[]},{\"type\":\"table_cell\",\"content\":[{\"type\":\"text\",\"text\":\"ok\"}]}]}]}]}", 28), "ok"))
  // Multi-node prefix/suffix keep & atomic non-text
  let multi_doc = "{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\",\"content\":[" +
    "{\"type\":\"text\",\"text\":\"a1 \"},{\"type\":\"text\",\"text\":\"a2 \"},{\"type\":\"hard_break\"},{\"type\":\"text\",\"text\":\"very long leading text without any topic colon that definitely triggers lead compaction here yes\"}," +
    "{\"type\":\"text\",\"text\":\"CHG\",\"marks\":[{\"type\":\"inserted\"}]}," +
    "{\"type\":\"text\",\"text\":\"b1 \"},{\"type\":\"text\",\"text\":\"b2 \"},{\"type\":\"hard_break\"},{\"type\":\"text\",\"text\":\"very long trailing text that definitely triggers tail compaction with word boundary snapback yes\"}" +
    "]}]}"
  assert_true(mdm_compact_rich_diff_doc_json(multi_doc, 60, 20, 20, 10, 15).elidedChars > 0)

  // memory_slice_model
  let complex_body = "   ```\r\ninside\r\n``` notclose\r\n   ```\r\n\r\n| A | B |  \r\nnot table\r\n\r\n1. ordered one\r\n\ttab cont\r\n2) ordered two\r\nplain after list\r\n\r\n![img](u) [a [b]](u) [a](u(v))\r\n"
  let cblocks = msm_split_section_prose_blocks(complex_body, 0, complex_body.length())
  assert_true(cblocks.length() >= 4)

  // Focus matching >= 3 chars, reverse contains >= 12 chars, char budget cap > 1600
  let long_para = "This is a long paragraph with plenty of characters to help reach the soft character budget ceiling quickly. " +
    "This is a long paragraph with plenty of characters to help reach the soft character budget ceiling quickly. " +
    "This is a long paragraph with plenty of characters to help reach the soft character budget ceiling quickly. " +
    "This is a long paragraph with plenty of characters to help reach the soft character budget ceiling quickly. "
  let big_sec = "## Big\r\n\r\n" + long_para + "\n\n" + long_para + "\n\n" + long_para + "\n\n" + long_para + "\n\nTarget paragraph twelve chars"
  let prep_big = msm_prepare_section_slice(
    big_sec,
    false,
    "big",
    "Big",
    2,
    0,
    big_sec.length(),
    0,
    big_sec.length(),
    ["Target paragraph twelve chars"],
    true,
    5,
    true,
    1,
  )
  assert_eq(prep_big.ready, true)
  assert_eq(prep_big.focusStart, 4)
  let prep_cap = msm_prepare_section_slice(
    big_sec,
    false,
    "big",
    "Big",
    2,
    0,
    big_sec.length(),
    0,
    big_sec.length(),
    [],
    false,
    0,
    false,
    0,
  )
  assert_true(prep_cap.maxBlocks < 6)
  let fin_mid = msm_finalize_section_slice(
    big_sec,
    false,
    "big",
    "Big",
    0,
    0,
    big_sec.length(),
    Some("## Big"),
    prep_big.proseBlocks,
    3,
    4,
    3,
    0,
  )
  assert_eq(fin_mid.headingIncludedInEdit, false)
  // Empty preamble + container fallback
  assert_eq(
    msm_prepare_section_slice("   ", true, "", "", 0, 0, 3, 0, 3, [], false, 0, false, 0).ready,
    false,
  )
  let container_body = "## Container\n### Child\nChild prose"
  let prep_cont = msm_prepare_section_slice(
    container_body,
    false,
    "container",
    "Container",
    2,
    0,
    13,
    0,
    container_body.length(),
    [],
    false,
    0,
    false,
    0,
  )
  assert_eq(prep_cont.isEmptyBody, false)
  // findMemoryProseBlockRange reverse containment & blank markdown
  assert_true(msm_find_memory_prose_block_range("   ", "hello") is None)
  assert_true(msm_find_memory_prose_block_range("```\n***\n```\n\nTarget block twelve chars", "prefix Target block twelve chars suffix") is Some(_))
  // Save payload with no trailing suffix + reconcile edge cases
  let full_sec_slice : MbtMemorySectionSlice = {
    sectionId: Some("sec"),
    sectionTitle: Some("Sec"),
    headingLine: Some("## Sec"),
    headingIncludedInEdit: true,
    markdown: "## Sec\n\nOnly",
    editableMarkdown: "## Sec\n\nOnly",
    sectionStart: 0,
    sectionEnd: 12,
    sliceStart: 0,
    sliceEnd: 12,
    omittedBefore: 0,
    omittedAfter: 0,
    isPartialPage: false,
    isEmptyBody: false,
  }
  assert_eq(msm_build_save_payload("## Sec\n\nOnly", full_sec_slice, "Only2").body, "## Sec\n\nOnly2\n")
  assert_true(msm_reconcile_slice("## Sec\n\nOther", "exp", full_sec_slice, true, 0, 13) is None)
  let empty_md_slice : MbtMemorySectionSlice = { ..full_sec_slice, sectionId: None, editableMarkdown: "" }
  assert_true(msm_reconcile_slice("no heading body", "exp", empty_md_slice, false, 0, 0) is None)
  let pre_slice : MbtMemorySectionSlice = { ..full_sec_slice, sectionId: None, editableMarkdown: "Only" }
  assert_true(msm_reconcile_slice("Only body\r\n# H\r\n", "exp", pre_slice, false, 0, 0) is Some(_))
  assert_true(msm_reconcile_slice("Only body no heading", "exp", pre_slice, false, 0, 0) is Some(_))

  // Strip redundant heading edge cases & compact preview edge cases
  assert_eq(msm_strip_redundant_leading_heading("  #Title", "Title", None), "  #Title")
  assert_eq(msm_strip_redundant_leading_heading("  # Title \t#\r\nBody", "Title", None), "Body")
  assert_eq(msm_strip_redundant_leading_heading("#   \nBody", "Title", None), "#   \nBody")
  assert_eq(msm_strip_redundant_leading_heading("# Title", "Title", None), "# Title")
  assert_eq(msm_compact_preview_text("||").text, "")
  assert_eq(msm_compact_preview_text("line 1\nline 2\nline 3").truncated, true)
  assert_eq(msm_compact_preview_text("***\nplain").text, "plain")
}

///|
test "coverage boost: collaborative_selection" {
  // Reading focus: leading trim, all-punct line, far anchor shift, table divider edge cases, indented list/blank lines
  assert_true(cs_extract_reading_focus_range("***\n   \n|| \n|abc|\n  - plain bullet", "") is Some(_))
  let far_body = "0123456789012345678901234567890123456789012345678901234567890123456789 @claude:1 end of sentence here."
  assert_true(cs_extract_reading_focus_range(far_body, "claude:1") is Some(_))
  assert_true(cs_extract_reading_focus_range("```code\n```", "") is None)
  assert_true(cs_extract_reading_focus_range("plain line without prefix", "") is Some(_))

  // Bad JSON fallbacks & non-matching pre codeText & no-rawSource code ticks
  assert_true(str_contains(cs_slice_hast_text_node_json("bad", "hi", 0, 1), "\"h\""))
  assert_eq(cs_wrap_selections_and_collect_hosts_json("bad", "[]").highlighted, false)
  assert_eq(cs_collect_splittable_host_anchor_ends_json("bad", "{}"), "[]")
  assert_eq(cs_emit_inline_comment_slots_json("bad", "{}", "[]", "{}"), "bad")

  // Rich tree covering: non-fading reading, mid-text cut, tight li without commentId, tight li with whitespace-only buffer,
  // li containing <p> with commentId, li containing <table>, tr without position & string colspan,
  // paragraph with zero-len img before/after split, paragraph without split plan, tight li without split plan, multi-id slot
  let rich_tree = "{\"type\":\"root\",\"children\":[" +
    "{\"type\":\"element\",\"tagName\":\"pre\",\"position\":{\"start\":{\"offset\":0},\"end\":{\"offset\":10}},\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"code\",\"position\":{\"start\":{\"offset\":0},\"end\":{\"offset\":5}},\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"nomatch\"}]}]}," +
    "{\"type\":\"element\",\"tagName\":\"p\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"img\",\"properties\":{},\"children\":[]},{\"type\":\"text\",\"value\":\"abcdefghij\"},{\"type\":\"element\",\"tagName\":\"img\",\"properties\":{},\"children\":[]}]}," +
    "{\"type\":\"element\",\"tagName\":\"p\",\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"no split plan para\"}]}," +
    "{\"type\":\"element\",\"tagName\":\"ul\",\"properties\":{},\"children\":[" +
      "{\"type\":\"element\",\"tagName\":\"li\",\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"   \"},{\"type\":\"element\",\"tagName\":\"p\",\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"li para\",\"position\":{\"start\":{\"offset\":20},\"end\":{\"offset\":27}}}]},{\"type\":\"element\",\"tagName\":\"table\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"tbody\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"tr\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"td\",\"properties\":{\"colspan\":\"3\"},\"children\":[{\"type\":\"text\",\"value\":\"cell\",\"position\":{\"start\":{\"offset\":30},\"end\":{\"offset\":34}}}]}]}]}]}]}," +
      "{\"type\":\"element\",\"tagName\":\"li\",\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"plain li\", \"position\":{\"start\":{\"offset\":40},\"end\":{\"offset\":48}}},{\"type\":\"text\",\"value\":\" more\", \"position\":{\"start\":{\"offset\":38},\"end\":{\"offset\":55}}},{\"type\":\"element\",\"tagName\":\"ul\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"li\",\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"child li\"}]}]}]}" +
    "]}," +
    "{\"type\":\"element\",\"tagName\":\"tr\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"td\",\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"orphan tr\"}]}]}" +
    "]}"
  assert_true(str_contains(cs_extract_runs_and_code_spans_json(rich_tree, Some("xxxxxxxxxx")), "codeElems"))
  assert_true(str_contains(cs_extract_runs_and_code_spans_json(rich_tree, None), "codeElems"))

  let ranges2 = "[" +
    "{\"start\":9,\"end\":14,\"color\":\"#2563eb\",\"kind\":\"reading\",\"fading\":false}," +
    "{\"start\":9,\"end\":14,\"color\":\"#f2b632\",\"kind\":\"anchor\",\"commentId\":\"c-mid\"}," +
    "{\"start\":18,\"end\":25,\"color\":\"#f2b632\",\"kind\":\"anchor\",\"commentId\":\"c-nosplit\"}," +
    "{\"start\":36,\"end\":40,\"color\":\"#f2b632\",\"kind\":\"anchor\",\"commentId\":\"c-lip\"}," +
    "{\"start\":45,\"end\":50,\"color\":\"#f2b632\",\"kind\":\"anchor\",\"commentId\":\"c-liplain\"}" +
    "]"
  let w2 = cs_wrap_selections_and_collect_hosts_json(rich_tree, ranges2)
  assert_eq(w2.highlighted, true)
  // Hosts: 0=pre, 1=p(img+text+img), 2=p(no split), 3=li>p, 4=li>table>tr, 5=plain li, 6=child li, 7=orphan tr
  let ids2 = "{\"1\":[\"c-mid\",\"c-mid2\"],\"2\":[\"c-nosplit\"],\"3\":[\"c-lip\"],\"5\":[\"c-liplain\"],\"7\":[\"c-tr\"]}"
  let sp2 = cs_collect_splittable_host_anchor_ends_json(w2.treeJson, ids2)
  assert_true(str_contains(sp2, "c-lip"))
  let plans2 = "{\"1\":{\"splitBuckets\":{\"5\":[\"c-mid\",\"c-mid2\"]},\"afterIds\":[]}}"
  let em2 = cs_emit_inline_comment_slots_json(w2.treeJson, ids2, "[]", plans2)
  assert_true(str_contains(em2, "c-mid,c-mid2"))
  assert_true(str_contains(em2, "c-nosplit"))
  assert_true(str_contains(em2, "c-liplain"))
  assert_true(str_contains(em2, "c-tr"))
}

///|
test "coverage boost 2: memory_diff_model and collaborative_selection 96%+" {
  // memory_diff_model: entity_ref_spans with non-ASCII slug & malformed UUIDs inside sliced run,
  // atomic markdown_inline > remaining after consumed > 0, unchanged blockquote container, code_block without content
  let long_slug_lead = "prefix page:short page:12345678X1234-1234-1234-1234-123456789abc page:12345678-zzzz-1234-1234-123456789abc page:😀2345678-1234-1234-1234-123456789abc page:12345678-1234-1234-1234-123456789abc#中文slug tail"
  let doc2 = "{\"type\":\"doc\",\"content\":[" +
    "{\"type\":\"blockquote\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"short\"}]}]}," +
    "{\"type\":\"paragraph\",\"content\":[" +
      "{\"type\":\"text\",\"text\":" + Json::string(long_slug_lead).stringify() + "}," +
      "{\"type\":\"text\",\"text\":\"X\",\"marks\":[{\"type\":\"inserted\"}]}," +
      "{\"type\":\"text\",\"text\":\"a \"}," +
      "{\"type\":\"markdown_inline\",\"attrs\":{\"source\":\"very_long_atomic_markdown_inline_source_exceeding_budget\"}}," +
      "{\"type\":\"text\",\"text\":\" and lots more trailing text to exceed minSavedChars easily here\"}" +
    "]}," +
    "{\"type\":\"paragraph\",\"content\":[" +
      "{\"type\":\"text\",\"text\":\"lots of leading text here to exceed minSavedChars easily before atomic \"}," +
      "{\"type\":\"markdown_inline\",\"attrs\":{\"source\":\"very_long_atomic_markdown_inline_source_exceeding_budget\"}}," +
      "{\"type\":\"text\",\"text\":\" z\"}," +
      "{\"type\":\"text\",\"text\":\"Y\",\"marks\":[{\"type\":\"inserted\"}]}" +
    "]}" +
    "]}"
  assert_true(mdm_compact_rich_diff_doc_json(doc2, 60, 20, 20, 10, 15).elidedChars > 0)
  assert_true(str_contains(mdm_clip_rich_diff_preview_doc_json("{\"type\":\"doc\",\"content\":[{\"type\":\"code_block\"}]}", 28), "paragraph"))

  // collaborative_selection: blank line prefix, indented bullet, out-of-range backticks,
  // clean whitespace-only li buffer + li>p splittable + orphan tr + nested ul skip_containers + p without children
  assert_eq(cs_reading_line_prefix_len("   "), 0)
  assert_eq(cs_reading_line_prefix_len("  - item"), 4)
  assert_eq(cs_count_leading_backticks(Some("abc"), 0, 100), 1)
  assert_eq(cs_is_table_divider_line(""), false)

  let tree3 = "{\"type\":\"root\",\"children\":[" +
    "{\"type\":\"element\",\"tagName\":\"ul\",\"properties\":{},\"children\":[" +
      "{\"type\":\"element\",\"tagName\":\"li\",\"properties\":{},\"children\":[" +
        "{\"type\":\"text\",\"value\":\"   \"}," +
        "{\"type\":\"element\",\"tagName\":\"p\",\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"lipara\",\"position\":{\"start\":{\"offset\":0},\"end\":{\"offset\":6}}}]}," +
        "{\"type\":\"element\",\"tagName\":\"span\",\"properties\":{\"dataCommentId\":\"c-outer\"},\"children\":[{\"type\":\"text\",\"value\":\"outer\"}]}," +
        "{\"type\":\"element\",\"tagName\":\"ul\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"li\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"span\",\"properties\":{\"dataCommentId\":\"c-inner\"},\"children\":[{\"type\":\"text\",\"value\":\"inner\"}]}]}]}" +
      "]}" +
    "]}," +
    "{\"type\":\"element\",\"tagName\":\"tr\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"td\",\"properties\":{},\"children\":[{\"type\":\"text\",\"value\":\"orphan\"}]}]}," +
    "{\"type\":\"element\",\"tagName\":\"p\",\"properties\":null}," +
    "{\"type\":\"element\",\"tagName\":\"p\",\"properties\":{},\"children\":[{\"type\":\"element\",\"tagName\":\"em\",\"properties\":null,\"children\":[{\"type\":\"text\",\"value\":\"splitme\"}]}]}," +
    "{\"type\":\"element\",\"tagName\":\"table\",\"properties\":{}}," +
    "{\"type\":\"element\",\"tagName\":\"tr\",\"properties\":{}}" +
    "]}"
  let w3 = cs_wrap_selections_and_collect_hosts_json(
    tree3,
    "[{\"start\":3,\"end\":8,\"color\":\"#f2b632\",\"kind\":\"anchor\",\"commentId\":\"c-lip\"}]",
  )
  // Hosts: 0=li>p, 1=li>span(outer), 2=nested li>span(inner), 3=orphan tr, 4=p(no children), 5=p(em splitme), 6=empty tr
  let ids3 = "{\"0\":[\"c-lip\"],\"1\":[\"c-outer\"],\"3\":[\"c-tr\"],\"4\":[\"c-nochild\"],\"5\":[\"c-em\"],\"6\":[\"c-emptytr\"]}"
  let sp3 = cs_collect_splittable_host_anchor_ends_json(w3.treeJson, ids3)
  assert_true(str_contains(sp3, "c-lip"))
  let plans3 = "{\"4\":{\"splitBuckets\":{\"1\":[\"c-nochild\"]},\"afterIds\":[]},\"5\":{\"splitBuckets\":{\"3\":[\"c-em\"]},\"afterIds\":[]}}"
  let em3 = cs_emit_inline_comment_slots_json(w3.treeJson, ids3, "[]", plans3)
  assert_true(str_contains(em3, "c-tr"))
  assert_true(str_contains(em3, "c-nochild"))
  assert_true(str_contains(em3, "c-em"))
}
