///| Whitebox tests for `util.mbt` and `sidebar_view_models.mbt`.

///|
test "util helpers cover edge cases" {
  assert_eq(wvm_trim("  hello \t\n\r\u000B\u000C\u00A0 "), "hello")
  assert_eq(wvm_trim("clean"), "clean")
  assert_eq(wvm_trim("   "), "")
  assert_eq(wvm_ascii_lower("AbC-123!"), "abc-123!")
  assert_eq(wvm_opt_non_empty(Some("x")), true)
  assert_eq(wvm_opt_non_empty(Some("")), false)
  assert_eq(wvm_opt_non_empty(None), false)
  assert_eq(wvm_opt_trimmed(Some(" hi ")), "hi")
  assert_eq(wvm_opt_trimmed(None), "")
  assert_eq(wvm_clamp_double(5.0, 8.0, 100.0), 8.0)
  assert_eq(wvm_clamp_double(150.0, 8.0, 100.0), 100.0)
  assert_eq(wvm_clamp_double(50.0, 8.0, 100.0), 50.0)
  assert_eq(wvm_clamp_double(20.0, 8.0, 4.0), 8.0)
  assert_eq(wvm_abs_double(-3.5), 3.5)
  assert_eq(wvm_abs_double(2.5), 2.5)
  assert_eq(wvm_strip_ws("a b\tc"), "abc")
  assert_eq(wvm_collapse_spaces("  web   1.2 \t beta  "), "web 1.2 beta")
  assert_eq(wvm_strip_leading_at("@@@bot"), "bot")
  assert_eq(wvm_strip_leading_at("bot"), "bot")
  assert_eq(wvm_is_admin_role(Some("owner")), true)
  assert_eq(wvm_is_admin_role(Some("admin")), true)
  assert_eq(wvm_is_admin_role(Some("member")), false)
  assert_eq(wvm_is_admin_role(None), false)
  assert_eq(wvm_ends_with_ws("hi "), true)
  assert_eq(wvm_ends_with_ws("hi"), false)
  assert_eq(wvm_ends_with_ws(""), false)
  assert_eq(wvm_contains_str("hello page:1", "page:"), true)
  assert_eq(wvm_contains_str("hello", "page:"), false)
  assert_eq(wvm_contains_str("hi", ""), true)
  assert_eq(wvm_contains_str("hi", "longer"), false)
  assert_eq(wvm_starts_with("user:123", "user:"), true)
  assert_eq(wvm_starts_with("u", "user:"), false)
  assert_eq(wvm_starts_with("xser:1", "user:"), false)
  assert_eq(wvm_ends_with("bot:1", ":1"), true)
  assert_eq(wvm_ends_with("b", ":1"), false)
  assert_eq(wvm_ends_with("bot:2", ":1"), false)
  assert_eq(wvm_is_positive_int_str("12"), true)
  assert_eq(wvm_is_positive_int_str("0"), false)
  assert_eq(wvm_is_positive_int_str(""), false)
  assert_eq(wvm_is_positive_int_str("1a"), false)
  assert_eq(wvm_is_positive_int_str("1/"), false)
}

///|
test "wvm_channel_activity_at compares updatedAt and lastMessageSentAt" {
  assert_eq(
    wvm_channel_activity_at({
      updatedAt: Some("2026-01-02T00:00:00Z"),
      hasUpdatedAtMs: true,
      updatedAtMs: 200.0,
      lastMessageSentAt: None,
      hasLastSentAtMs: false,
      lastSentAtMs: 0.0,
    }),
    Some("2026-01-02T00:00:00Z"),
  )
  assert_eq(
    wvm_channel_activity_at({
      updatedAt: Some("2026-01-03T00:00:00Z"),
      hasUpdatedAtMs: true,
      updatedAtMs: 300.0,
      lastMessageSentAt: Some("2026-01-02T00:00:00Z"),
      hasLastSentAtMs: true,
      lastSentAtMs: 200.0,
    }),
    Some("2026-01-03T00:00:00Z"),
  )
  assert_eq(
    wvm_channel_activity_at({
      updatedAt: Some("2026-01-01T00:00:00Z"),
      hasUpdatedAtMs: true,
      updatedAtMs: 100.0,
      lastMessageSentAt: Some("2026-01-02T00:00:00Z"),
      hasLastSentAtMs: true,
      lastSentAtMs: 200.0,
    }),
    Some("2026-01-02T00:00:00Z"),
  )
}

///|
test "wvm_partition_channel_list_sections and direct slicing" {
  let sections = wvm_partition_channel_list_sections(
    [
      { id: "c1", waitsOnReader: true, pinned: true },
      { id: "c2", waitsOnReader: false, pinned: true },
      { id: "c3", waitsOnReader: false, pinned: false },
    ],
    "Needs you",
    "Recent",
  )
  assert_eq(sections.length(), 3)
  assert_eq(sections[0].kind, "needs_you")
  assert_eq(sections[0].hasCount, true)
  assert_eq(sections[0].count, 1)
  assert_eq(sections[1].kind, "pinned")
  assert_eq(sections[1].hasCount, false)
  assert_eq(sections[2].kind, "recent")
  let empty = wvm_partition_channel_list_sections([], "Needs you", "Recent")
  assert_eq(empty.length(), 0)
  let slices = wvm_slice_direct_section_counts([10, 20, 5], 24)
  assert_eq(slices, [10, 14, 0])
}

///|
test "wvm_derive_sidebar_view_state covers errors skeleton and bounds" {
  let s1 = wvm_derive_sidebar_view_state({
    memberRole: Some("owner"),
    loading: true,
    rootCatalogLoading: false,
    rootCatalogLoaded: false,
    pinsReady: true,
    paintedConfirmed: false,
    visibleChannelCount: 0,
    rootCatalogError: Some("catalog fail"),
    error: Some("other"),
    spacesError: None,
    unifiedDesktop: true,
    orderedUnifiedCount: 30,
    desktopInitialRows: 24,
  })
  assert_eq(s1.isMaintainer, true)
  assert_eq(s1.showSkeletonActive, true)
  assert_eq(s1.showFlowError, true)
  assert_eq(s1.flowErrorMessage, Some("catalog fail"))
  assert_eq(s1.canRetryFlowError, true)
  assert_eq(s1.canDismissFlowError, false)
  assert_eq(s1.flowPaneBounded, true)
  assert_eq(s1.virtuosoInitialItemCount, 24)

  let s2 = wvm_derive_sidebar_view_state({
    memberRole: Some("member"),
    loading: false,
    rootCatalogLoading: false,
    rootCatalogLoaded: true,
    pinsReady: true,
    paintedConfirmed: true,
    visibleChannelCount: 0,
    rootCatalogError: None,
    error: Some("err"),
    spacesError: Some("space-err"),
    unifiedDesktop: true,
    orderedUnifiedCount: 3,
    desktopInitialRows: 24,
  })
  assert_eq(s2.isMaintainer, false)
  assert_eq(s2.showFlowError, true)
  assert_eq(s2.flowErrorMessage, Some("err"))
  assert_eq(s2.showEmptyFlows, true)
  assert_eq(s2.flowPaneBounded, false)
  assert_eq(s2.virtuosoInitialItemCount, 3)

  let s3 = wvm_derive_sidebar_view_state({
    memberRole: None,
    loading: false,
    rootCatalogLoading: false,
    rootCatalogLoaded: true,
    pinsReady: true,
    paintedConfirmed: true,
    visibleChannelCount: 1,
    rootCatalogError: None,
    error: Some("same"),
    spacesError: Some("same"),
    unifiedDesktop: false,
    orderedUnifiedCount: -1,
    desktopInitialRows: 24,
  })
  assert_eq(s3.showFlowError, false)
  assert_eq(s3.flowErrorMessage, None)
  assert_eq(s3.virtuosoInitialItemCount, 0)

  let s4 = wvm_derive_sidebar_view_state({
    memberRole: None,
    loading: false,
    rootCatalogLoading: false,
    rootCatalogLoaded: true,
    pinsReady: true,
    paintedConfirmed: true,
    visibleChannelCount: 1,
    rootCatalogError: None,
    error: Some("standalone"),
    spacesError: None,
    unifiedDesktop: false,
    orderedUnifiedCount: 2,
    desktopInitialRows: 24,
  })
  assert_eq(s4.showFlowError, true)
  assert_eq(s4.flowErrorMessage, Some("standalone"))
}

///|
test "context menu clamping, labels, and create button title" {
  let p1 = wvm_clamp_channel_context_menu_point({
    isPointerEvent: true,
    clientX: 900.0,
    clientY: 700.0,
    rectLeft: 10.0,
    rectTop: 20.0,
    rectHeight: 30.0,
    viewportWidth: 1000.0,
    viewportHeight: 750.0,
  })
  assert_eq(p1.x, 768.0)
  assert_eq(p1.y, 638.0)
  let p2 = wvm_clamp_channel_context_menu_point({
    isPointerEvent: false,
    clientX: 0.0,
    clientY: 0.0,
    rectLeft: 10.0,
    rectTop: 20.0,
    rectHeight: 30.0,
    viewportWidth: 1000.0,
    viewportHeight: 750.0,
  })
  assert_eq(p2.x, 34.0)
  assert_eq(p2.y, 54.0)

  let m1 = wvm_build_channel_context_menu_model("general", true, "copied")
  assert_eq(m1.showDone, true)
  assert_eq(m1.copyLabel, "Copied")
  assert_eq(m1.copyIcon, "check")
  let m2 = wvm_build_channel_context_menu_model("general", false, "failed")
  assert_eq(m2.copyLabel, "Copy failed")
  assert_eq(m2.copyDestructive, true)
  let m3 = wvm_build_channel_context_menu_model("general", false, "idle")
  assert_eq(m3.copyLabel, "Copy channel link")
  assert_eq(wvm_build_create_button_title("New flow", Some("⌘N")), "New flow (⌘N)")
  assert_eq(wvm_build_create_button_title("New flow", Some("")), "New flow")
  assert_eq(wvm_build_create_button_title("New flow", None), "New flow")
}

///|
test "space switcher model, rename validation, and click action" {
  let vm = wvm_build_space_switcher_view_model(
    [
      { id: "s1", name: "Core", memberCount: 1, roleLabel: "owner", ownerLabel: "you", disambiguatorId: "a1" },
      { id: "s2", name: " core ", memberCount: 3, roleLabel: "member", ownerLabel: "bob", disambiguatorId: "b2" },
    ],
    Some("s1"),
    Some("s1"),
    true,
    true,
  )
  assert_eq(vm.currentSpacePending, false)
  assert_eq(vm.renamingCurrentSpace, true)
  assert_eq(vm.headerDisplayName, "Core")
  assert_eq(vm.rows[0].selected, true)
  assert_eq(vm.rows[0].duplicateName, true)
  assert_eq(vm.rows[0].metaLabel, "1 member · a1")
  assert_eq(vm.rows[1].metaLabel, "3 members · b2")

  let vm_pending = wvm_build_space_switcher_view_model(
    [{ id: "s1", name: "", memberCount: 2, roleLabel: "owner", ownerLabel: "you", disambiguatorId: "a1" }],
    Some("missing"),
    None,
    true,
    false,
  )
  assert_eq(vm_pending.currentSpacePending, true)
  assert_eq(vm_pending.triggerAriaLabel, Some("Loading workspace"))
  assert_eq(vm_pending.headerDisplayName, "xMatrix")

  let vm_empty = wvm_build_space_switcher_view_model(
    [{ id: "s1", name: "", memberCount: 2, roleLabel: "owner", ownerLabel: "you", disambiguatorId: "a1" }],
    Some("s1"),
    None,
    false,
    false,
  )
  assert_eq(vm_empty.headerDisplayName, "xMatrix")

  let vm_none = wvm_build_space_switcher_view_model([], None, None, false, false)
  assert_eq(vm_none.showDefaultBuildingIcon, true)

  let r1 = wvm_validate_space_rename(false, "A", "B", false)
  assert_eq(r1.shouldSubmit, false)
  let r2 = wvm_validate_space_rename(true, "A", " A ", false)
  assert_eq(r2.resetToCurrentName, true)
  let r3 = wvm_validate_space_rename(true, "A", "New", false)
  assert_eq(r3.shouldSubmit, true)
  assert_eq(r3.trimmedName, "New")

  assert_eq(wvm_plan_space_row_click_action(true, true, false), "open_window")
  assert_eq(wvm_plan_space_row_click_action(false, true, false), "select")
}

///|
test "channel row, second line, mobile row, inline actions, list state, and startup layout" {
  let sl1 = wvm_build_channel_second_line_model(3, false, 0, 1, 0)
  assert_eq(sl1.effectiveBadgeCount, 3)
  assert_eq(sl1.showPresenceAvatars, true)
  let sl2 = wvm_build_channel_second_line_model(0, true, 0, 0, 1)
  assert_eq(sl2.effectiveBadgeCount, 1)
  let sl3 = wvm_build_channel_second_line_model(0, true, 5, 0, 0)
  assert_eq(sl3.effectiveBadgeCount, 5)
  let sl4 = wvm_build_channel_second_line_model(0, false, 2, 0, 0)
  assert_eq(sl4.effectiveBadgeCount, 0)

  let nav1 = wvm_build_channel_nav_item_model({
    channelTitle: "ops",
    active: false,
    unifiedDesktop: true,
    linkedPeer: true,
    hasUnreadMention: true,
    isPinnedRoot: true,
    pinnedSectionEnd: true,
    waitsOnReader: true,
    agentWorking: true,
  })
  assert_eq(nav1.pinActionLabel, "Unpin #ops")
  assert_eq(nav1.badgeTitle, "Unread mention in #ops")
  assert_eq(nav1.showWaitingDot, true)
  assert_eq(nav1.showPinnedMark, false)
  let nav2 = wvm_build_channel_nav_item_model({
    channelTitle: "ops",
    active: true,
    unifiedDesktop: true,
    linkedPeer: false,
    hasUnreadMention: false,
    isPinnedRoot: false,
    pinnedSectionEnd: false,
    waitsOnReader: false,
    agentWorking: true,
  })
  assert_eq(nav2.pinActionLabel, "Pin #ops")
  assert_eq(nav2.badgeTitle, "Unread messages in #ops")
  assert_eq(nav2.showAgentWorkingDot, true)

  assert_eq(wvm_mobile_pointer_exceeded_tolerance(-15.0, 2.0, 10.0), true)
  assert_eq(wvm_mobile_pointer_exceeded_tolerance(3.0, 4.0, 10.0), false)
  assert_eq(wvm_classify_mobile_row_keydown("Enter", false, true), "ignore")
  assert_eq(wvm_classify_mobile_row_keydown("ContextMenu", false, false), "open_actions")
  assert_eq(wvm_classify_mobile_row_keydown("F10", true, false), "open_actions")
  assert_eq(wvm_classify_mobile_row_keydown("Enter", false, false), "open")
  assert_eq(wvm_classify_mobile_row_keydown(" ", false, false), "open")
  assert_eq(wvm_classify_mobile_row_keydown("Escape", false, false), "ignore")

  let act1 = wvm_build_mobile_inline_actions_model("ops", true, true, "copied")
  assert_eq(act1.items.length(), 3)
  assert_eq(act1.items[1].label, "Unpin channel")
  assert_eq(act1.items[2].label, "Link copied")
  let act2 = wvm_build_mobile_inline_actions_model("ops", false, false, "failed")
  assert_eq(act2.items.length(), 2)
  assert_eq(act2.items[0].label, "Pin channel")
  assert_eq(act2.items[1].destructive, true)
  let act3 = wvm_build_mobile_inline_actions_model("ops", false, false, "idle")
  assert_eq(act3.items[1].label, "Copy channel link")

  let ml = wvm_derive_mobile_channel_list_state({
    paintedConfirmed: true,
    conversationCount: 35,
    pageLoading: false,
    pinsReady: true,
    hasPageError: false,
    showChannelSkeleton: false,
    foldedCount: 5,
    earlierFlowsOpen: true,
    mobileRecentVisibleLimit: 30,
  })
  assert_eq(ml.showOverview, true)
  assert_eq(ml.showEarlierToggle, true)
  assert_eq(ml.earlierToggleLabel, "Earlier flows (5)")
  assert_eq(ml.showEarlierCollapse, true)

  let st1 = wvm_plan_startup_shell_layout({
    view: "messages",
    viewLabel: "Flows",
    hidesDesktopSidebar: false,
    desktopFrameClass: Some("xmatrix-desktop-windows"),
  })
  assert_eq(st1.mobileTitle, "Workspace")
  assert_eq(st1.showWindowsCaptionBand, true)
  assert_eq(st1.surfaceMode, "messages")
  let st2 = wvm_plan_startup_shell_layout({
    view: "pages",
    viewLabel: "Memory",
    hidesDesktopSidebar: false,
    desktopFrameClass: None,
  })
  assert_eq(st2.surfaceMode, "pages")
  assert_eq(st2.mobileTitle, "Memory")
  let st3 = wvm_plan_startup_shell_layout({
    view: "settings",
    viewLabel: "Settings",
    hidesDesktopSidebar: true,
    desktopFrameClass: Some("xmatrix-desktop-macos"),
  })
  assert_eq(st3.isToolLayout, true)
  assert_eq(st3.surfaceMode, "tool")

  assert_eq(wvm_should_show_mobile_channel_skeleton(false, 0, true, true), true)
  assert_eq(wvm_should_show_mobile_channel_skeleton(true, 0, true, true), false)
  assert_eq(wvm_resolve_mobile_row_badge_count(true, true, 4, 1, 2), 4)
  assert_eq(wvm_resolve_mobile_row_badge_count(false, true, 4, 5, 2), 5)
  assert_eq(wvm_resolve_mobile_row_badge_count(false, true, 4, 1, 7), 7)
  assert_eq(wvm_should_start_long_press(true, "touch", 0), true)
  assert_eq(wvm_should_start_long_press(true, "mouse", 2), false)
  assert_eq(wvm_build_mobile_row_model("ops", true).badgeTitle, "Unread mention")
  assert_eq(wvm_build_mobile_row_model("ops", false).ariaLabel, "Open #ops")
}
