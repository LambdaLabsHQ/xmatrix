///| Whitebox tests for `shell_view_models.mbt` and `shell_tail_and_embed_models.mbt`.

///|
test "active nav meta and route settled" {
  let base_nav : WvmActiveNavMetaInput = {
    view: "messages",
    composingConversation: true,
    newConversationCustomName: "  Sprint  ",
    selectedChannelTitle: Some("general"),
    selectedPageId: None,
    selectedPageTitle: None,
    viewLabel: "Settings",
    messagesViewLabel: "Flows",
    pagesViewLabel: "Memory",
    overviewPageId: "__overview__",
    overviewTitle: "Overview",
    dreamPageId: "__dream__",
    dreamTitle: "Dream",
  }
  assert_eq(wvm_derive_active_nav_meta(base_nav).title, "Sprint")
  assert_eq(wvm_derive_active_nav_meta({ ..base_nav, newConversationCustomName: " " }).title, "New flow")
  assert_eq(wvm_derive_active_nav_meta({ ..base_nav, composingConversation: false }).title, "general")
  assert_eq(wvm_derive_active_nav_meta({ ..base_nav, composingConversation: false, selectedChannelTitle: None }).title, "Flows")
  assert_eq(wvm_derive_active_nav_meta({ ..base_nav, view: "pages", selectedPageId: None }).kind, "overview")
  assert_eq(wvm_derive_active_nav_meta({ ..base_nav, view: "pages", selectedPageId: Some("__overview__") }).title, "Overview")
  assert_eq(wvm_derive_active_nav_meta({ ..base_nav, view: "pages", selectedPageId: Some("__dream__") }).title, "Dream")
  assert_eq(wvm_derive_active_nav_meta({ ..base_nav, view: "pages", selectedPageId: Some("p1"), selectedPageTitle: Some("Spec") }).title, "Spec")
  assert_eq(wvm_derive_active_nav_meta({ ..base_nav, view: "pages", selectedPageId: Some("p1"), selectedPageTitle: None }).title, "Memory")
  assert_eq(wvm_derive_active_nav_meta({ ..base_nav, view: "settings" }).title, "Settings")

  assert_eq(
    wvm_is_nav_route_settled({
      view: "messages",
      routeView: "pages",
      composingConversation: false,
      routeChannelId: None,
      selectedChannelId: None,
      selectedPageId: None,
      locationPageId: None,
      overviewPageId: "__overview__",
    }),
    false,
  )
  assert_eq(
    wvm_is_nav_route_settled({
      view: "messages",
      routeView: "messages",
      composingConversation: false,
      routeChannelId: Some("c1"),
      selectedChannelId: Some("c2"),
      selectedPageId: None,
      locationPageId: None,
      overviewPageId: "__overview__",
    }),
    false,
  )
  assert_eq(
    wvm_is_nav_route_settled({
      view: "messages",
      routeView: "messages",
      composingConversation: false,
      routeChannelId: Some("c1"),
      selectedChannelId: None,
      selectedPageId: None,
      locationPageId: None,
      overviewPageId: "__overview__",
    }),
    false,
  )
  assert_eq(
    wvm_is_nav_route_settled({
      view: "pages",
      routeView: "pages",
      composingConversation: false,
      routeChannelId: None,
      selectedChannelId: None,
      selectedPageId: Some("__overview__"),
      locationPageId: None,
      overviewPageId: "__overview__",
    }),
    true,
  )
  assert_eq(
    wvm_is_nav_route_settled({
      view: "pages",
      routeView: "pages",
      composingConversation: false,
      routeChannelId: None,
      selectedChannelId: None,
      selectedPageId: Some("__overview__"),
      locationPageId: Some(""),
      overviewPageId: "__overview__",
    }),
    true,
  )
  assert_eq(
    wvm_is_nav_route_settled({
      view: "pages",
      routeView: "pages",
      composingConversation: false,
      routeChannelId: None,
      selectedChannelId: None,
      selectedPageId: Some("p1"),
      locationPageId: Some("p2"),
      overviewPageId: "__overview__",
    }),
    false,
  )
}

///|
test "mobile dock state, dock tab switch, leave page, back action, and opened page bar" {
  let d1 = wvm_plan_mobile_dock_state({
    view: "pages",
    dockTabView: "pages",
    dockTabIndex: 1,
    isMobileViewport: true,
    bridgeClient: Some("ios"),
    bridgePlatform: Some("ios"),
    loading: false,
    hasUser: true,
    hasSelectedChannel: false,
    hasSelectedChannelId: false,
    composingConversation: false,
    selectedPageId: Some("__overview__"),
    overviewPageId: "__overview__",
    hasAgentConfigDialog: false,
    mobileChannelDetailsOpen: false,
    searchSurfaceActive: false,
    workspaceSearchOpen: false,
    hasPageFromOverview: false,
    isCompanion: false,
    isDockTabView: true,
    pageTreeEmpty: false,
    canMovePages: false,
  })
  assert_eq(d1.isIOSNativeShell, true)
  assert_eq(d1.mobileDockView, "messages")
  assert_eq(d1.mobileDockSlot, 0)
  assert_eq(d1.mobileDockPhase, "hydrated_pushed_screen")
  let d2 = wvm_plan_mobile_dock_state({
    view: "messages",
    dockTabView: "messages",
    dockTabIndex: 0,
    isMobileViewport: false,
    bridgeClient: None,
    bridgePlatform: None,
    loading: true,
    hasUser: false,
    hasSelectedChannel: false,
    hasSelectedChannelId: false,
    composingConversation: false,
    selectedPageId: None,
    overviewPageId: "__overview__",
    hasAgentConfigDialog: false,
    mobileChannelDetailsOpen: false,
    searchSurfaceActive: false,
    workspaceSearchOpen: false,
    hasPageFromOverview: false,
    isCompanion: false,
    isDockTabView: true,
    pageTreeEmpty: false,
    canMovePages: false,
  })
  assert_eq(d2.mobileDockPhase, "hydrated_loading")
  let d3 = wvm_plan_mobile_dock_state({
    view: "messages",
    dockTabView: "messages",
    dockTabIndex: 0,
    isMobileViewport: false,
    bridgeClient: None,
    bridgePlatform: None,
    loading: false,
    hasUser: true,
    hasSelectedChannel: false,
    hasSelectedChannelId: false,
    composingConversation: false,
    selectedPageId: None,
    overviewPageId: "__overview__",
    hasAgentConfigDialog: false,
    mobileChannelDetailsOpen: false,
    searchSurfaceActive: false,
    workspaceSearchOpen: false,
    hasPageFromOverview: false,
    isCompanion: false,
    isDockTabView: true,
    pageTreeEmpty: false,
    canMovePages: false,
  })
  assert_eq(d3.mobileDockPhase, "hydrated_tab_root")
  let d4 = wvm_plan_mobile_dock_state({
    view: "pages",
    dockTabView: "pages",
    dockTabIndex: 1,
    isMobileViewport: true,
    bridgeClient: None,
    bridgePlatform: None,
    loading: true,
    hasUser: true,
    hasSelectedChannel: true,
    hasSelectedChannelId: true,
    composingConversation: false,
    selectedPageId: Some("p1"),
    overviewPageId: "__overview__",
    hasAgentConfigDialog: false,
    mobileChannelDetailsOpen: false,
    searchSurfaceActive: false,
    workspaceSearchOpen: false,
    hasPageFromOverview: false,
    isCompanion: false,
    isDockTabView: true,
    pageTreeEmpty: false,
    canMovePages: false,
  })
  assert_eq(d4.mobileDockSlot, 1)
  assert_eq(d4.mobileDockPhase, "hydrated_pushed_screen")

  // Change dock tab
  assert_eq(
    wvm_plan_change_dock_tab({
      nextView: "messages",
      currentView: "pages",
      selectedPageId: Some("__overview__"),
      overviewPageId: "__overview__",
      composingConversation: false,
      hasSelectedChannelId: false,
      canCreateChannel: true,
      nextSlot: 0,
      currentSlot: 1,
    }).action,
    "close_page_to_flow",
  )
  assert_eq(
    wvm_plan_change_dock_tab({
      nextView: "messages",
      currentView: "messages",
      selectedPageId: None,
      overviewPageId: "__overview__",
      composingConversation: true,
      hasSelectedChannelId: false,
      canCreateChannel: true,
      nextSlot: 0,
      currentSlot: 0,
    }).action,
    "close_composing",
  )
  assert_eq(
    wvm_plan_change_dock_tab({
      nextView: "messages",
      currentView: "messages",
      selectedPageId: None,
      overviewPageId: "__overview__",
      composingConversation: false,
      hasSelectedChannelId: true,
      canCreateChannel: true,
      nextSlot: 0,
      currentSlot: 0,
    }).action,
    "back_to_channel_list",
  )
  assert_eq(
    wvm_plan_change_dock_tab({
      nextView: "pages",
      currentView: "pages",
      selectedPageId: Some("__overview__"),
      overviewPageId: "__overview__",
      composingConversation: false,
      hasSelectedChannelId: false,
      canCreateChannel: true,
      nextSlot: 1,
      currentSlot: 0,
    }).action,
    "change_view_pages",
  )
  assert_eq(
    wvm_plan_change_dock_tab({
      nextView: "pages",
      currentView: "pages",
      selectedPageId: Some("p1"),
      overviewPageId: "__overview__",
      composingConversation: false,
      hasSelectedChannelId: false,
      canCreateChannel: true,
      nextSlot: 1,
      currentSlot: 1,
    }).action,
    "close_page",
  )
  assert_eq(
    wvm_plan_change_dock_tab({
      nextView: "status",
      currentView: "messages",
      selectedPageId: None,
      overviewPageId: "__overview__",
      composingConversation: false,
      hasSelectedChannelId: false,
      canCreateChannel: true,
      nextSlot: 2,
      currentSlot: 0,
    }).action,
    "slide_or_change",
  )

  // Leave page & back action
  assert_eq(wvm_plan_leave_page_action(Some("p1"), Some("p1"), true, "__ov__"), "open_overview_replace")
  assert_eq(wvm_plan_leave_page_action(Some("__ov__"), None, true, "__ov__"), "close_page_to_flow")
  assert_eq(wvm_plan_leave_page_action(Some("p1"), None, true, "__ov__"), "close_page")
  assert_eq(wvm_plan_leave_page_action(None, None, true, "__ov__"), "close_page")

  let b0 : WvmMobileBackActionInput = {
    mobileChannelDetailsOpen: false,
    phonePageConversation: false,
    phonePageOpen: false,
    view: "messages",
    hasSelectedChannel: false,
    isSplitToolView: false,
    isMoreTabView: false,
  }
  assert_eq(wvm_plan_mobile_back_action({ ..b0, mobileChannelDetailsOpen: true }), "close_details")
  assert_eq(wvm_plan_mobile_back_action({ ..b0, phonePageConversation: true }), "close_page_conversation")
  assert_eq(wvm_plan_mobile_back_action({ ..b0, phonePageOpen: true }), "leave_page")
  assert_eq(wvm_plan_mobile_back_action({ ..b0, hasSelectedChannel: true }), "back_to_channel_list")
  assert_eq(wvm_plan_mobile_back_action({ ..b0, isSplitToolView: true }), "try_close_split_selection")
  assert_eq(wvm_plan_mobile_back_action({ ..b0, view: "team", isMoreTabView: true }), "back_to_more")
  assert_eq(wvm_plan_mobile_back_action(b0), "unhandled")

  // Opened page bar
  assert_eq(wvm_resolve_opened_page_bar(false, None, None, false, None, "ov", "Overview", "dr", "Dream") is None, true)
  assert_eq(wvm_resolve_opened_page_bar(true, Some("ov"), None, true, None, "ov", "Overview", "dr", "Dream").unwrap().back, Some("Back to Overview"))
  assert_eq(wvm_resolve_opened_page_bar(true, Some("ov"), None, false, None, "ov", "Overview", "dr", "Dream").unwrap().back, Some("Back to flow"))
  assert_eq(wvm_resolve_opened_page_bar(true, Some("dr"), None, true, None, "ov", "Overview", "dr", "Dream").unwrap().back, Some("Back to Dream"))
  assert_eq(wvm_resolve_opened_page_bar(true, Some("dr"), None, false, None, "ov", "Overview", "dr", "Dream").unwrap().back, Some("Back to memory"))
  assert_eq(wvm_resolve_opened_page_bar(true, Some("p1"), Some("Doc"), false, Some("p1"), "ov", "Overview", "dr", "Dream").unwrap().back, Some("Back to Overview"))
  assert_eq(wvm_resolve_opened_page_bar(true, None, None, false, None, "ov", "Overview", "dr", "Dream").unwrap().title, "Page")
}

///|
test "onboarding, voice surface, overview reg, issue label, mentions, web pages, layout, permissions, shortcuts" {
  let ob = wvm_plan_space_onboarding_visibility({
    hasToken: true,
    hasCurrentSpaceId: true,
    loadingWorkspace: false,
    startupRootLoaded: true,
    hasStartupRootError: false,
    registrationSuccess: true,
    installedEnablingAll: false,
    bringingLocal: false,
    hasInstalledError: false,
    installedCandidateCount: 1,
    installedReady: true,
    view: "messages",
    hasSelectedChannel: false,
    hasRouteChannelId: false,
    hasRouteKeyOrSelectedId: false,
    spaceAgentSetupKind: "ready",
    spaceFirstTaskKind: "hidden",
    spaceChannelCount: 0,
    welcomeQueryPending: false,
    isMobileViewport: true,
    spacesLoaded: true,
    spaceCount: 0,
    composingConversation: false,
  })
  assert_eq(ob.channelsLoaded, true)
  assert_eq(ob.showSpaceAgentSetup, true)
  assert_eq(ob.showMobileAgentSetup, true)
  assert_eq(ob.showZeroSpaceStart, true)

  let vs1 = wvm_plan_voice_active_surface({
    view: "pages",
    selectedPageId: Some("p1"),
    isSelectedPageVirtual: false,
    selectedPageTitle: Some("Title"),
    selectedPageAccessMode: Some("open"),
    hasSelectedChannel: false,
    selectedChannelId: None,
    selectedChannelTitle: None,
    selectedChannelMode: None,
    currentSpaceId: Some("s1"),
    currentSpaceName: Some("MySpace"),
  })
  assert_eq(vs1.kind, "page")
  assert_eq(vs1.isRestricted, false)
  let vs1b = wvm_plan_voice_active_surface({
    view: "pages",
    selectedPageId: Some("p1"),
    isSelectedPageVirtual: false,
    selectedPageTitle: None,
    selectedPageAccessMode: None,
    hasSelectedChannel: false,
    selectedChannelId: None,
    selectedChannelTitle: None,
    selectedChannelMode: None,
    currentSpaceId: None,
    currentSpaceName: None,
  })
  assert_eq(vs1b.title, "Page")
  assert_eq(vs1b.isRestricted, true)
  let vs2 = wvm_plan_voice_active_surface({
    view: "messages",
    selectedPageId: None,
    isSelectedPageVirtual: false,
    selectedPageTitle: None,
    selectedPageAccessMode: None,
    hasSelectedChannel: true,
    selectedChannelId: Some("c1"),
    selectedChannelTitle: Some("general"),
    selectedChannelMode: Some("closed"),
    currentSpaceId: Some("s1"),
    currentSpaceName: None,
  })
  assert_eq(vs2.kind, "channel")
  assert_eq(vs2.isRestricted, true)
  let vs2b = wvm_plan_voice_active_surface({
    view: "messages",
    selectedPageId: None,
    isSelectedPageVirtual: false,
    selectedPageTitle: None,
    selectedPageAccessMode: None,
    hasSelectedChannel: true,
    selectedChannelId: None,
    selectedChannelTitle: None,
    selectedChannelMode: None,
    currentSpaceId: None,
    currentSpaceName: None,
  })
  assert_eq(vs2b.isRestricted, false)
  let vs3 = wvm_plan_voice_active_surface({
    view: "settings",
    selectedPageId: None,
    isSelectedPageVirtual: false,
    selectedPageTitle: None,
    selectedPageAccessMode: None,
    hasSelectedChannel: false,
    selectedChannelId: None,
    selectedChannelTitle: None,
    selectedChannelMode: None,
    currentSpaceId: None,
    currentSpaceName: None,
  })
  assert_eq(vs3.title, "Space")

  let or1 = wvm_derive_overview_reg_row({
    activityState: "running",
    activityWorking: 2,
    activityBrief: Some("busy"),
    activityLine: "Working",
    missingKind: Some("unsupported"),
    isSignedOut: false,
    hasLiveMachineOnline: true,
    liveMachineOnline: true,
    hasTightestUsage: true,
    tightestUsagePercent: 85.0,
    tightestUsageTone: "amber",
  })
  assert_eq(or1.state, "attention")
  assert_eq(or1.usageHigh, true)
  assert_eq(
    wvm_derive_overview_reg_row({
      activityState: "running",
      activityWorking: 1,
      activityBrief: None,
      activityLine: "ok",
      missingKind: Some("missing"),
      isSignedOut: false,
      hasLiveMachineOnline: false,
      liveMachineOnline: false,
      hasTightestUsage: false,
      tightestUsagePercent: 0.0,
      tightestUsageTone: "green",
    }).detail,
    "Not installed on this machine",
  )
  assert_eq(
    wvm_derive_overview_reg_row({
      activityState: "running",
      activityWorking: 1,
      activityBrief: None,
      activityLine: "ok",
      missingKind: None,
      isSignedOut: true,
      hasLiveMachineOnline: false,
      liveMachineOnline: false,
      hasTightestUsage: false,
      tightestUsagePercent: 0.0,
      tightestUsageTone: "green",
    }).detail,
    "Not signed in",
  )
  assert_eq(
    wvm_derive_overview_reg_row({
      activityState: "attention",
      activityWorking: 0,
      activityBrief: Some("warn"),
      activityLine: "warn",
      missingKind: None,
      isSignedOut: false,
      hasLiveMachineOnline: false,
      liveMachineOnline: false,
      hasTightestUsage: false,
      tightestUsagePercent: 0.0,
      tightestUsageTone: "green",
    }).attentionBrief,
    Some("warn"),
  )

  assert_eq(wvm_build_issue_report_client_label(false, None, None, None, None, "abc"), "web abc")
  assert_eq(wvm_build_issue_report_client_label(true, Some("electron"), Some("darwin"), None, Some("1.0"), "abc"), "electron darwin 1.0")
  assert_eq(wvm_build_issue_report_client_label(true, None, None, Some("linux"), None, "abc"), "desktop linux")
  assert_eq(wvm_build_issue_report_client_label(true, None, None, None, None, "abc"), "desktop")

  let mc = wvm_build_inline_mention_candidates(
    [
      { id: "i1", agentName: Some("@Claude"), label: None, harness: Some("claude"), channelInstanceId: Some("1") },
      { id: "i2", agentName: Some("Claude:1"), label: None, harness: Some("claude"), channelInstanceId: Some("1") },
      { id: "i3", agentName: None, label: Some("Codex"), harness: None, channelInstanceId: None },
      { id: "i4", agentName: None, label: None, harness: Some("gemini"), channelInstanceId: None },
      { id: "i5", agentName: None, label: None, harness: None, channelInstanceId: None },
    ],
    [
      { userId: "u1", name: Some("Alice Smith"), handle: Some("alice smith") },
      { userId: "u1", name: Some("Dup"), handle: None },
      { userId: "u2", name: None, handle: Some("bob") },
      { userId: "u3", name: None, handle: None },
    ],
  )
  assert_eq(mc.length(), 6)
  assert_eq(mc[0].token, "Claude:1")
  assert_eq(mc[3].token, "alicesmith")

  let wp = wvm_collect_own_web_pages(
    [
      { isCurrentUser: true, title: Some("A"), href: Some("https://a.com") },
      { isCurrentUser: false, title: Some("Other"), href: Some("https://o.com") },
      { isCurrentUser: true, title: None, href: Some("https://b.com") },
      { isCurrentUser: true, title: Some("A2"), href: Some("https://a.com") },
      { isCurrentUser: true, title: None, href: None },
    ],
    5,
  )
  assert_eq(wp.length(), 2)
  assert_eq(wp[0].href, "https://a.com")

  let lay = wvm_plan_conversation_surface_layout({
    placement: "main",
    isCompanion: false,
    isInlinePopover: false,
    isDesktopDetailsRailViewport: true,
    isMainDraftChannel: true,
    hasToken: true,
    channelHistoryOpen: false,
    hasSelectedChannel: false,
    resolvingConversation: false,
    mobileChannelDetailsOpen: false,
    newConversationTitleBody: "",
    automaticDraftTitle: "Auto",
    newConversationCustomName: "",
    newConversationMode: "closed",
    welcomeLocale: "zh",
    channelHasPendingApprovals: false,
    hasSpaceAllowanceNotice: false,
    isMobileViewport: false,
    isSpaceDreamChannel: false,
    hasDreamActionError: true,
    view: "pages",
    hasAgentConfigDialog: false,
    showSpaceAgentSetup: false,
    showSpaceFirstTask: false,
    selectedPageId: None,
    overviewPageId: "__overview__",
    desktopFrameClass: Some("xmatrix-desktop-windows"),
  })
  assert_eq(lay.draftHeadingLabel, "新建 Flow")
  assert_eq(lay.showWindowsCaptionBand, true)
  assert_eq(lay.desktopOverviewSelected, true)
  let lay2 = wvm_plan_conversation_surface_layout({
    placement: "beside-page",
    isCompanion: false,
    isInlinePopover: false,
    isDesktopDetailsRailViewport: false,
    isMainDraftChannel: false,
    hasToken: true,
    channelHistoryOpen: false,
    hasSelectedChannel: true,
    resolvingConversation: false,
    mobileChannelDetailsOpen: false,
    newConversationTitleBody: "Hello",
    automaticDraftTitle: "Hello",
    newConversationCustomName: "Custom",
    newConversationMode: "open",
    welcomeLocale: "en",
    channelHasPendingApprovals: true,
    hasSpaceAllowanceNotice: false,
    isMobileViewport: false,
    isSpaceDreamChannel: false,
    hasDreamActionError: false,
    view: "pages",
    hasAgentConfigDialog: false,
    showSpaceAgentSetup: false,
    showSpaceFirstTask: false,
    selectedPageId: Some("__overview__"),
    overviewPageId: "__overview__",
    desktopFrameClass: None,
  })
  assert_eq(lay2.topBarDraftTitle, "Custom")
  assert_eq(lay2.hasBottomDock, true)

  let perms = wvm_plan_channel_permissions({
    spaceRole: Some("owner"),
    channelCreatedBy: Some("u1"),
    currentUserId: "u1",
    hasCurrentSpace: true,
    hasSelectedChannel: true,
    canUseSelectedChannel: true,
    isMobileViewport: false,
    placement: "main",
    hasToken: true,
    isSpaceDreamChannel: true,
  })
  assert_eq(perms.canChangeVisibility, true)
  assert_eq(perms.canToggleDesktopDreamRules, true)
  let perms2 = wvm_plan_channel_permissions({
    spaceRole: None,
    channelCreatedBy: None,
    currentUserId: "u1",
    hasCurrentSpace: true,
    hasSelectedChannel: true,
    canUseSelectedChannel: false,
    isMobileViewport: true,
    placement: "beside-page",
    hasToken: false,
    isSpaceDreamChannel: false,
  })
  assert_eq(perms2.canEditSpace, true)
  assert_eq(perms2.canChangeVisibility, false)

  assert_eq(wvm_is_new_flow_shortcut(false, false, true, false, false, false, "N"), true)
  assert_eq(wvm_is_new_flow_shortcut(true, false, true, false, false, false, "n"), false)
  assert_eq(wvm_plan_editor_preload_schedule(true, false, false, false, false).delayMs, 0)
  assert_eq(wvm_plan_editor_preload_schedule(false, true, true, false, false).delayMs, 120)
  assert_eq(wvm_plan_editor_preload_schedule(false, false, false, false, false).mode, "none")
  assert_eq(wvm_plan_editor_preload_schedule(false, true, false, false, false).mode, "idle")
  assert_eq(wvm_plan_startup_report_delay_ms(true, false, true, false, 5000), 20000)
  assert_eq(wvm_plan_startup_report_delay_ms(false, false, false, false, 5000), 5000)
  assert_eq(wvm_resolve_ios_native_active_view(Some("pages"), true, "messages", None, "ov", false), "pages")
  assert_eq(wvm_resolve_ios_native_active_view(None, true, "pages", Some("ov"), "ov", false), "messages")
  assert_eq(wvm_resolve_ios_native_active_view(None, true, "pages", Some("p1"), "ov", true), "status")
  assert_eq(wvm_resolve_ios_native_active_view(None, true, "pages", Some("p1"), "ov", false), "pages")
  assert_eq(wvm_resolve_ios_native_active_view(None, false, "machines", None, "ov", true), "status")
  assert_eq(wvm_resolve_ios_native_active_view(None, false, "team", None, "ov", false), "team")
  assert_eq(wvm_should_offer_create_for_view("messages", true), true)
  assert_eq(wvm_should_offer_create_for_view("team", true), false)
  assert_eq(wvm_resolve_tool_surface_views("messages", "messages", false), ["more", "status", "more"])
  assert_eq(wvm_resolve_tool_surface_views("team", "more", true), ["team", "team", "team"])
}

///|
test "tail editor, compose inserts, inline popover, quote stage/unstage, height, outbox, and companion" {
  let ts = wvm_plan_timeline_tail_state({
    awaitingOpeningMemory: false,
    resolvingConversation: false,
    loadingWorkspace: false,
    hasSelectedChannel: true,
    hasSelectedChannelId: true,
    timelineLength: 0,
    renderableHistoryLength: 0,
    hasThreadRootMessage: false,
    channelCount: 1,
    catalogPending: false,
    hasHistoryError: false,
    loadingHistory: false,
    historyRenderAuthorized: true,
    isMobileViewport: false,
    isCompanion: false,
    isInlinePopover: false,
    view: "messages",
    hasActiveSurfaceChannel: true,
    canUseSelectedChannel: true,
    showSpaceAgentSetup: false,
    showSpaceFirstTask: false,
    surfaceKind: "draft_new_flow",
    unifiedTailDraftOpen: false,
    inlineInsertOpen: false,
    workspaceSearchOpen: false,
    hasActiveTailDraft: false,
  })
  assert_eq(ts.showTailSlot, true)
  assert_eq(ts.tailAutoFocus, true)
  assert_eq(ts.tailAriaLabel, "What should happen")
  assert_eq(ts.tailPlaceholder, None)
  let ts2 = wvm_plan_timeline_tail_state({
    awaitingOpeningMemory: false,
    resolvingConversation: false,
    loadingWorkspace: false,
    hasSelectedChannel: true,
    hasSelectedChannelId: true,
    timelineLength: 3,
    renderableHistoryLength: 3,
    hasThreadRootMessage: false,
    channelCount: 1,
    catalogPending: false,
    hasHistoryError: false,
    loadingHistory: false,
    historyRenderAuthorized: true,
    isMobileViewport: false,
    isCompanion: false,
    isInlinePopover: true,
    view: "messages",
    hasActiveSurfaceChannel: true,
    canUseSelectedChannel: true,
    showSpaceAgentSetup: false,
    showSpaceFirstTask: false,
    surfaceKind: "bound_channel",
    unifiedTailDraftOpen: true,
    inlineInsertOpen: false,
    workspaceSearchOpen: false,
    hasActiveTailDraft: true,
  })
  assert_eq(ts2.tailAutoFocus, false)
  assert_eq(ts2.tailPlaceholder, Some("Write, or @agent…"))
  let ts3 = wvm_plan_timeline_tail_state({
    awaitingOpeningMemory: false,
    resolvingConversation: false,
    loadingWorkspace: false,
    hasSelectedChannel: true,
    hasSelectedChannelId: true,
    timelineLength: 3,
    renderableHistoryLength: 3,
    hasThreadRootMessage: false,
    channelCount: 1,
    catalogPending: false,
    hasHistoryError: false,
    loadingHistory: false,
    historyRenderAuthorized: true,
    isMobileViewport: false,
    isCompanion: false,
    isInlinePopover: false,
    view: "messages",
    hasActiveSurfaceChannel: true,
    canUseSelectedChannel: true,
    showSpaceAgentSetup: false,
    showSpaceFirstTask: false,
    surfaceKind: "bound_channel",
    unifiedTailDraftOpen: true,
    inlineInsertOpen: false,
    workspaceSearchOpen: false,
    hasActiveTailDraft: true,
  })
  assert_eq(ts3.tailAutoFocus, true)

  assert_eq(wvm_plan_compose_mention_insert("", "bot").nextBody, "@bot ")
  assert_eq(wvm_plan_compose_mention_insert("hi ", "@bot").nextBody, "hi @bot ")
  assert_eq(wvm_plan_compose_mention_insert("hi", "bot").nextBody, "hi @bot ")
  assert_eq(wvm_plan_prefill_command_insert("", "/go").nextBody, "/go")
  assert_eq(wvm_plan_prefill_command_insert("hi\n", "/go").nextBody, "hi\n/go")
  assert_eq(wvm_plan_prefill_command_insert("hi", "/go").nextBody, "hi\n/go")

  assert_eq(wvm_plan_channel_tail_keydown(false, false, false, false, false, "a", false), "open_printable")
  assert_eq(wvm_plan_channel_tail_keydown(false, false, false, false, true, "Process", false), "open_ime")
  assert_eq(wvm_plan_channel_tail_keydown(false, false, false, false, false, "Enter", false), "ignore")
  assert_eq(wvm_plan_channel_tail_keydown(true, false, false, false, false, "a", false), "ignore")

  assert_eq(wvm_should_bump_inline_popover_editing("a", false, false, false, true), true)
  assert_eq(wvm_should_bump_inline_popover_editing("Escape", false, false, false, true), false)
  assert_eq(wvm_should_minimize_inline_popover_on_escape("Escape", false, false, false, false, false, true, "  "), true)
  assert_eq(wvm_should_minimize_inline_popover_on_escape("Escape", false, false, false, false, false, true, "txt"), false)
  assert_eq(wvm_should_minimize_inline_popover_on_escape("Enter", false, false, false, false, false, false, ""), false)

  let sq1 = wvm_plan_stage_quote({
    isDraft: true,
    hasChannelId: false,
    canUseSelectedChannel: false,
    hasTypedText: true,
    hasBoundBlockId: false,
    boundMatchesLastRowOrNoLastRow: false,
    previousPosition: Some("before"),
    tailDraftMatchesChannel: false,
    hasSuppressedTailClientIds: false,
  })
  assert_eq(sq1.position, "after")
  assert_eq(sq1.materializeLead, true)
  let sq2 = wvm_plan_stage_quote({
    isDraft: false,
    hasChannelId: true,
    canUseSelectedChannel: true,
    hasTypedText: false,
    hasBoundBlockId: false,
    boundMatchesLastRowOrNoLastRow: false,
    previousPosition: None,
    tailDraftMatchesChannel: false,
    hasSuppressedTailClientIds: false,
  })
  assert_eq(sq2.position, "before")
  assert_eq(sq2.openTailDraft, true)

  assert_eq(wvm_plan_unstage_quote({ soft: true, hasBoundBlock: true, isDraft: false, hasChannelId: true, hasTypedText: false }).clearBoundAndOutbox, false)
  assert_eq(wvm_plan_unstage_quote({ soft: true, hasBoundBlock: false, isDraft: true, hasChannelId: false, hasTypedText: false }).clearNewConversationDraft, true)
  assert_eq(wvm_plan_unstage_quote({ soft: false, hasBoundBlock: true, isDraft: false, hasChannelId: true, hasTypedText: false }).releaseBoundSession, true)
  assert_eq(wvm_plan_unstage_quote({ soft: false, hasBoundBlock: false, isDraft: false, hasChannelId: true, hasTypedText: false }).dismissEmptyChannelTail, true)

  assert_eq(wvm_update_inline_quote_follow(false, true, 10.0, 20.0, 100.0), true)
  assert_eq(wvm_update_inline_quote_follow(true, false, 10.0, 20.0, 100.0), false)
  assert_eq(wvm_update_inline_quote_follow(true, false, 20.0, 20.0, 100.0), true)
  let hr = wvm_plan_inline_height_report(100, 90, true, true, 200.0, 50.0, 100.0)
  assert_eq(hr.shouldReportHeight, true)
  assert_eq(hr.shouldScrollFollow, true)
  let hr2 = wvm_plan_inline_height_report(90, 100, false, false, 100.0, 0.0, 100.0)
  assert_eq(hr2.shouldReportHeight, true)

  assert_eq(wvm_plan_draft_first_save_failure(true, true, false, false, true, None).action, "ok")
  assert_eq(wvm_plan_draft_first_save_failure(false, true, true, true, true, None).action, "rethrow_original")
  assert_eq(wvm_plan_draft_first_save_failure(false, true, false, false, true, Some("Oops.")).userMessage, "Oops. Press ⌘/Ctrl+Enter to retry the first save.")
  assert_eq(wvm_plan_draft_first_save_failure(false, true, false, false, true, None).userMessage, "Press ⌘/Ctrl+Enter to retry the first save.")

  assert_eq(wvm_plan_channel_media_intake_active("messages", true, true, false, false, false, false, false, false, false), true)
  assert_eq(wvm_resolve_bound_tail_target_channel(Some("c1"), Some("c2"), Some("c3")), Some("c1"))
  assert_eq(wvm_resolve_bound_tail_target_channel(None, Some("c2"), Some("c3")), Some("c2"))
  assert_eq(wvm_resolve_bound_tail_target_channel(None, None, Some("c3")), Some("c3"))
  assert_eq(wvm_plan_inline_outbox_change("  ", true, true), "clear")
  assert_eq(wvm_plan_inline_outbox_change("hi", true, false), "register_bound")
  assert_eq(wvm_plan_inline_outbox_change("hi", false, true), "register_draft")
  assert_eq(wvm_plan_inline_outbox_change("hi", false, false), "noop")
  assert_eq(wvm_should_suppress_inline_tail_presence(true, false, false, false), true)
  assert_eq(wvm_plan_drop_files_route(true, false, false), "draft_flow")
  assert_eq(wvm_plan_drop_files_route(false, true, true), "try_block_edit")
  assert_eq(wvm_plan_drop_files_route(false, true, false), "channel_tail")
  assert_eq(wvm_plan_drop_files_route(false, false, false), "none")
  let comp = wvm_plan_companion_state({
    hasCompanion: true,
    isInlinePopover: false,
    composingConversation: false,
    hasSelectedChannel: false,
    hasRouteChannelKey: false,
    hasCompanionPagePath: false,
  })
  assert_eq(comp.companionIdle, true)
  assert_eq(comp.showCompanionHeader, true)

  let cl = wvm_derive_catalog_load_state(true, true, false, true, false)
  assert_eq(cl.channelsLoaded, true)
  assert_eq(cl.catalogPending, false)
  let hf = wvm_derive_harness_setup_flags(true, false, true, false, false, true, 2)
  assert_eq(hf.keepHarnessSetup, true)
  assert_eq(hf.agentsLoaded, true)
  assert_eq(wvm_is_workspace_app_path("/app"), true)
  assert_eq(wvm_is_workspace_app_path("/app/s1"), true)
  assert_eq(wvm_is_workspace_app_path("/workspace/1"), true)
  assert_eq(wvm_is_workspace_app_path("/login"), false)
  assert_eq(wvm_has_page_section_focus(Some("b1"), false, 0, false), true)
  assert_eq(wvm_has_page_section_focus(None, false, 0, false), false)
  let tl = wvm_derive_timeline_loading_state(
    false, false, false, true, true, 0, 0, false, 1, false, false, true, true,
    false, false, "messages", true, false, false,
  )
  assert_eq(tl.timelineLoading, true)
  assert_eq(tl.desktopTailHasHistory, false)
  assert_eq(tl.mainDesktopDocumentTailEligible, true)
}
