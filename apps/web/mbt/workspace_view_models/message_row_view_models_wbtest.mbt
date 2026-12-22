///| Whitebox tests for `message_row_cursors.mbt` and `message_row_view_models.mbt`.

///|
fn make_cursor_desc(
  source_index : Int,
  actor_kind : String,
  actor_id : String,
  show_caret : Bool,
  has_clamped : Bool,
) -> WvmRowCursorDescriptor {
  {
    sourceIndex: source_index,
    actorKind: actor_kind,
    actorId: actor_id,
    color: "#3366ff",
    label: actor_id,
    verbText: Some("editing"),
    liveInstanceId: Some("inst-1"),
    showCaret: show_caret,
    hasClampedChar: has_clamped,
    clampedStart: 2,
    clampedEnd: 5,
    hasSelection: true,
    selectionStart: 1,
    selectionEnd: 4,
  }
}

///|
test "cursor baseline and collaborative cursor tree cover all branches" {
  // 1. Suppressed when recalled
  let sup = wvm_plan_cursor_baseline({
    recalled: true,
    editing: false,
    includeInEditingSurface: false,
    hasCardBody: false,
    writing: false,
    displayBody: "hello",
    senderKind: "user",
    senderId: Some("u1"),
    author: "Alice",
    writingUserColor: "#111",
    hasPrevious: false,
    previousActive: false,
    previousBody: "",
    hasRemoteDraft: false,
    remoteActorId: "",
    remoteColor: "",
    remoteLabel: "",
    hasRemoteCaret: false,
    remoteCaretOffset: 0,
    hasRemoteSelection: false,
    remoteSelectionStart: 0,
    remoteSelectionEnd: 0,
    workingCursor: None,
  })
  assert_eq(sup.suppressed, true)
  let sup_tree = wvm_resolve_collaborative_cursor_tree({
    suppressed: true,
    cursorBlockId: "m1",
    displayBodyLength: 5,
    writing: false,
    streamActive: false,
    advancing: false,
    activeCursor: None,
    hasActiveEditRange: false,
    activeEditStart: 0,
    activeEditEnd: 0,
    workingCursor: None,
    extraActiveCursors: [],
    parkedCursors: [],
    hasReadingFocus: false,
    readingFocusActorId: "",
    readingFocusStart: 0,
    readingFocusEnd: 0,
  })
  assert_eq(sup_tree.primary is None, true)

  // 2. Remote draft priority + passive working + extra + parked deduplication
  let rem = wvm_plan_cursor_baseline({
    recalled: false,
    editing: false,
    includeInEditingSurface: false,
    hasCardBody: false,
    writing: false,
    displayBody: "hello world",
    senderKind: "user",
    senderId: Some("u1"),
    author: "Alice",
    writingUserColor: "#111",
    hasPrevious: true,
    previousActive: true,
    previousBody: "hello",
    hasRemoteDraft: true,
    remoteActorId: "u2",
    remoteColor: "#f00",
    remoteLabel: "Bob",
    hasRemoteCaret: true,
    remoteCaretOffset: 4,
    hasRemoteSelection: true,
    remoteSelectionStart: 1,
    remoteSelectionEnd: 4,
    workingCursor: Some(make_cursor_desc(0, "agent", "a1", false, true)),
  })
  assert_eq(rem.baselineActive, true)
  assert_eq(rem.baselineBody, "hello")
  assert_eq(rem.needInkRange, true)
  let rem_tree = wvm_resolve_collaborative_cursor_tree({
    suppressed: false,
    cursorBlockId: "m1",
    displayBodyLength: 11,
    writing: false,
    streamActive: true,
    advancing: true,
    activeCursor: rem.activeCursor,
    hasActiveEditRange: false,
    activeEditStart: 0,
    activeEditEnd: 0,
    workingCursor: Some(make_cursor_desc(0, "agent", "a1", false, true)),
    extraActiveCursors: [
      make_cursor_desc(0, "user", "u2", true, true),
      make_cursor_desc(1, "agent", "a2", true, true),
    ],
    parkedCursors: [
      make_cursor_desc(0, "agent", "a1", false, false),
      make_cursor_desc(1, "user", "u3", false, false),
    ],
    hasReadingFocus: false,
    readingFocusActorId: "",
    readingFocusStart: 0,
    readingFocusEnd: 0,
  })
  assert_eq(rem_tree.primary is Some(_), true)
  assert_eq(rem_tree.extras.length(), 3)

  // 3. Working cursor with showCaret + activeEditRange fallback
  let wc = make_cursor_desc(0, "agent", "a1", true, false)
  let wplan = wvm_plan_cursor_baseline({
    recalled: false,
    editing: true,
    includeInEditingSurface: true,
    hasCardBody: false,
    writing: false,
    displayBody: "hello world",
    senderKind: "agent",
    senderId: Some("a1"),
    author: "Bot",
    writingUserColor: "#111",
    hasPrevious: false,
    previousActive: false,
    previousBody: "",
    hasRemoteDraft: false,
    remoteActorId: "",
    remoteColor: "",
    remoteLabel: "",
    hasRemoteCaret: false,
    remoteCaretOffset: 0,
    hasRemoteSelection: false,
    remoteSelectionStart: 0,
    remoteSelectionEnd: 0,
    workingCursor: Some(wc),
  })
  let wtree = wvm_resolve_collaborative_cursor_tree({
    suppressed: false,
    cursorBlockId: "m1",
    displayBodyLength: 11,
    writing: false,
    streamActive: false,
    advancing: false,
    activeCursor: wplan.activeCursor,
    hasActiveEditRange: true,
    activeEditStart: 2,
    activeEditEnd: 6,
    workingCursor: Some(wc),
    extraActiveCursors: [],
    parkedCursors: [],
    hasReadingFocus: false,
    readingFocusActorId: "",
    readingFocusStart: 0,
    readingFocusEnd: 0,
  })
  assert_eq(wtree.primary.unwrap().editEndOffset, 6)

  // 4. Writing non-agent user (senderId None fallback + no active edit range)
  let wr = wvm_plan_cursor_baseline({
    recalled: false,
    editing: false,
    includeInEditingSurface: false,
    hasCardBody: false,
    writing: true,
    displayBody: "hi",
    senderKind: "user",
    senderId: None,
    author: "Alice",
    writingUserColor: "#222",
    hasPrevious: false,
    previousActive: false,
    previousBody: "",
    hasRemoteDraft: false,
    remoteActorId: "",
    remoteColor: "",
    remoteLabel: "",
    hasRemoteCaret: false,
    remoteCaretOffset: 0,
    hasRemoteSelection: false,
    remoteSelectionStart: 0,
    remoteSelectionEnd: 0,
    workingCursor: None,
  })
  assert_eq(wr.baselineBody, "")
  let wr_tree = wvm_resolve_collaborative_cursor_tree({
    suppressed: false,
    cursorBlockId: "m1",
    displayBodyLength: 2,
    writing: true,
    streamActive: false,
    advancing: false,
    activeCursor: wr.activeCursor,
    hasActiveEditRange: false,
    activeEditStart: 0,
    activeEditEnd: 0,
    workingCursor: None,
    extraActiveCursors: [],
    parkedCursors: [],
    hasReadingFocus: false,
    readingFocusActorId: "",
    readingFocusStart: 0,
    readingFocusEnd: 0,
  })
  assert_eq(wr_tree.primary.unwrap().statusAriaLabel, Some("Writing"))

  // 5. Passive working cursor with readingFocus anchor, clamped anchor, and fallback
  let pw_rf = make_cursor_desc(0, "user", "u9", false, false)
  let pt1 = wvm_resolve_collaborative_cursor_tree({
    suppressed: false,
    cursorBlockId: "m1",
    displayBodyLength: 10,
    writing: false,
    streamActive: false,
    advancing: false,
    activeCursor: None,
    hasActiveEditRange: false,
    activeEditStart: 0,
    activeEditEnd: 0,
    workingCursor: Some(pw_rf),
    extraActiveCursors: [],
    parkedCursors: [],
    hasReadingFocus: true,
    readingFocusActorId: "u9",
    readingFocusStart: 3,
    readingFocusEnd: 7,
  })
  assert_eq(pt1.primary.unwrap().editStartOffset, 3)
  let pw_clamped = make_cursor_desc(0, "user", "u9", false, true)
  let pt2 = wvm_resolve_collaborative_cursor_tree({
    suppressed: false,
    cursorBlockId: "m1",
    displayBodyLength: 10,
    writing: false,
    streamActive: false,
    advancing: false,
    activeCursor: None,
    hasActiveEditRange: false,
    activeEditStart: 0,
    activeEditEnd: 0,
    workingCursor: Some(pw_clamped),
    extraActiveCursors: [],
    parkedCursors: [],
    hasReadingFocus: false,
    readingFocusActorId: "",
    readingFocusStart: 0,
    readingFocusEnd: 0,
  })
  assert_eq(pt2.primary.unwrap().editStartOffset, 2)
  let pt3 = wvm_resolve_collaborative_cursor_tree({
    suppressed: false,
    cursorBlockId: "m1",
    displayBodyLength: 10,
    writing: false,
    streamActive: false,
    advancing: false,
    activeCursor: None,
    hasActiveEditRange: false,
    activeEditStart: 0,
    activeEditEnd: 0,
    workingCursor: Some(pw_rf),
    extraActiveCursors: [],
    parkedCursors: [],
    hasReadingFocus: false,
    readingFocusActorId: "",
    readingFocusStart: 0,
    readingFocusEnd: 0,
  })
  assert_eq(pt3.primary.unwrap().hasEditOffsets, false)

  // 6. Parked cursors only & empty
  let pk = wvm_resolve_collaborative_cursor_tree({
    suppressed: false,
    cursorBlockId: "m1",
    displayBodyLength: 10,
    writing: false,
    streamActive: false,
    advancing: false,
    activeCursor: None,
    hasActiveEditRange: false,
    activeEditStart: 0,
    activeEditEnd: 0,
    workingCursor: None,
    extraActiveCursors: [],
    parkedCursors: [
      make_cursor_desc(0, "agent", "p1", false, false),
      make_cursor_desc(1, "agent", "p2", false, false),
    ],
    hasReadingFocus: false,
    readingFocusActorId: "",
    readingFocusStart: 0,
    readingFocusEnd: 0,
  })
  assert_eq(pk.primary.unwrap().actorId, "p1")
  assert_eq(pk.extras.length(), 1)
  let empty = wvm_resolve_collaborative_cursor_tree({
    suppressed: false,
    cursorBlockId: "m1",
    displayBodyLength: 10,
    writing: false,
    streamActive: false,
    advancing: false,
    activeCursor: None,
    hasActiveEditRange: false,
    activeEditStart: 0,
    activeEditEnd: 0,
    workingCursor: None,
    extraActiveCursors: [],
    parkedCursors: [],
    hasReadingFocus: false,
    readingFocusActorId: "",
    readingFocusStart: 0,
    readingFocusEnd: 0,
  })
  assert_eq(empty.primary is None, true)
}

///|
fn base_fast_prose_input() -> WvmFastRestingProseInput {
  {
    hasBlockStreamEntry: false,
    hasCursorAssignmentActivity: false,
    isJoined: true,
    inPageMargin: false,
    contextOnly: false,
    foldsDiscussionHead: false,
    liveEditActive: false,
    liveEditFocused: false,
    hasRemoteEditDraft: false,
    hasCollaborativeSelections: false,
    waitsOnReader: false,
    isJumpHighlighted: false,
    hasOpenReductionAnchors: false,
    hasReadingFocus: false,
    hasPageEdits: false,
    hasMemoryEmbeds: false,
    hasLinkedMemory: false,
    hasInvocationActivity: false,
    hasMessageId: true,
    senderKind: "user",
    hasBlockingMessageFlags: false,
    hasMetadataOrCardProps: false,
    hasRichAttachmentsOrTraces: false,
    isFastBodyEligible: true,
  }
}

///|
fn base_fast_gh_input() -> WvmFastGitHubSlipInput {
  {
    hasGitHubSlip: true,
    hasMessageId: true,
    hasBlockStreamEntry: false,
    hasCursorAssignmentActivity: false,
    inPageMargin: false,
    contextOnly: false,
    foldsDiscussionHead: false,
    waitsOnReader: false,
    isJumpHighlighted: false,
    hasOpenReductionAnchors: false,
    hasReadingFocus: false,
    hasPageEdits: false,
    hasMemoryEmbeds: false,
    hasLinkedMemory: false,
    hasBlockingMessageFlags: false,
    hasAttachmentsOrThread: false,
    hasAttachedTraces: false,
  }
}

///|
test "fast resting prose and github slip predicates" {
  let b = base_fast_prose_input()
  assert_eq(wvm_can_render_fast_resting_prose_row(b), true)
  assert_eq(wvm_can_render_fast_resting_prose_row({ ..b, hasBlockStreamEntry: true }), false)
  assert_eq(wvm_can_render_fast_resting_prose_row({ ..b, isJoined: false }), false)
  assert_eq(wvm_can_render_fast_resting_prose_row({ ..b, liveEditActive: true }), false)
  assert_eq(wvm_can_render_fast_resting_prose_row({ ..b, waitsOnReader: true }), false)
  assert_eq(wvm_can_render_fast_resting_prose_row({ ..b, hasPageEdits: true }), false)
  assert_eq(wvm_can_render_fast_resting_prose_row({ ..b, senderKind: "system" }), false)
  assert_eq(wvm_can_render_fast_resting_prose_row({ ..b, hasBlockingMessageFlags: true }), false)

  let g = base_fast_gh_input()
  assert_eq(wvm_can_render_fast_github_slip_row(g), true)
  assert_eq(wvm_can_render_fast_github_slip_row({ ..g, hasGitHubSlip: false }), false)
  assert_eq(wvm_can_render_fast_github_slip_row({ ..g, hasBlockStreamEntry: true }), false)
  assert_eq(wvm_can_render_fast_github_slip_row({ ..g, contextOnly: true }), false)
  assert_eq(wvm_can_render_fast_github_slip_row({ ..g, waitsOnReader: true }), false)
  assert_eq(wvm_can_render_fast_github_slip_row({ ..g, hasPageEdits: true }), false)
  assert_eq(wvm_can_render_fast_github_slip_row({ ..g, hasBlockingMessageFlags: true }), false)
  assert_eq(wvm_can_render_fast_github_slip_row({ ..g, hasAttachedTraces: true }), false)

  assert_eq(wvm_fast_row_class_variant(true, true), "compact_write")
  assert_eq(wvm_fast_row_class_variant(true, false), "compact")
  assert_eq(wvm_fast_row_class_variant(false, true), "default_write")
  assert_eq(wvm_fast_row_class_variant(false, false), "default")
}

///|
fn empty_card_route_input() -> WvmCardBodyRouteInput {
  {
    hasOnboardingStage: false,
    hasSupportHandoff: false,
    hasCrossSpaceRead: false,
    hasNornRequest: false,
    hasChannel: true,
    hasSettingsRequest: false,
    hasToken: true,
    hasMessageId: true,
    hasSequence: true,
    hasSecretRequest: false,
    hasSecretAccessRequest: false,
    hasQuestionnaire: false,
    hasRoutingDecision: false,
    hasQuotaRetryId: false,
    hasSignedOutNotice: false,
    hasOfflineNotice: false,
    hasLaunchRejection: false,
    hasTurnFailure: false,
    hasStalledTurn: false,
    hasSpaceFlowFeed: false,
    hasSpacePageFeed: false,
    hasEventCard: false,
    hasGitHubSlip: false,
    hasGitHubFact: false,
    hasWorkActivity: false,
    hasConnectorReceipt: false,
    isMachineRunFailure: false,
    problemCount: 0,
    canReportFailure: false,
    isEvent: false,
  }
}

///|
test "wvm_resolve_card_body_route covers every branch" {
  let e = empty_card_route_input()
  assert_eq(wvm_resolve_card_body_route({ ..e, hasOnboardingStage: true }).kind, "onboarding")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasSupportHandoff: true }).kind, "support_handoff")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasCrossSpaceRead: true }).kind, "cross_space_read")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasNornRequest: true }).kind, "norn_request")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasSettingsRequest: true }).kind, "settings_request")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasSecretRequest: true }).kind, "secret_request")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasSecretAccessRequest: true }).kind, "secret_access_request")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasQuestionnaire: true }).kind, "questionnaire")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasRoutingDecision: true }).kind, "routing_decision")
  let rec = wvm_resolve_card_body_route({ ..e, hasQuotaRetryId: true, problemCount: 2 })
  assert_eq(rec.kind, "recovery")
  assert_eq(rec.supportOfferInCard, true)
  assert_eq(rec.wrapProblemHistory, true)
  assert_eq(wvm_resolve_card_body_route({ ..e, hasTurnFailure: true }).kind, "turn_failure")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasStalledTurn: true }).kind, "stalled_turn")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasSpaceFlowFeed: true }).kind, "space_flow_feed")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasSpacePageFeed: true }).kind, "space_page_feed")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasEventCard: true }).kind, "event_card")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasGitHubSlip: true }).kind, "github_slip")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasGitHubFact: true }).kind, "github_fact")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasWorkActivity: true }).kind, "work_activity")
  assert_eq(wvm_resolve_card_body_route({ ..e, hasConnectorReceipt: true }).kind, "connector_receipt")
  assert_eq(wvm_resolve_card_body_route({ ..e, isMachineRunFailure: true }).kind, "machine_run_failure")
  let none_r = wvm_resolve_card_body_route({ ..e, canReportFailure: true })
  assert_eq(none_r.kind, "none")
  assert_eq(none_r.wrapSupportOfferOutside, true)
  assert_eq(none_r.hasCardBody, true)
}

///|
test "capabilities, edit commit, save failure, context menu, attachments, and helpers" {
  let caps = wvm_plan_row_capabilities({
    isJoined: true,
    contextOnly: false,
    inPageMargin: false,
    recalled: false,
    writing: false,
    sendStatus: Some("failed"),
    hasLocalSave: false,
    streamActive: false,
    smoothAdvancing: false,
    hasRemoteEditDraft: true,
    liveEditActive: false,
    liveEditFocused: false,
    hasBlockStreamText: false,
    hasPersistedStreamOverlay: false,
    isHumanReadOnly: false,
    hasMessageId: true,
    hasOnDismissProblem: true,
    hasSignedOutRequestedBy: false,
    isDismissibleProblemMetadata: true,
    hasAnyProblemNotice: false,
    hasCardBody: false,
    hasWorkActivity: false,
    isEvent: false,
    hasGitHubSlip: false,
    hasConnectorInvocation: false,
    hasGoalCommand: false,
    senderKind: "user",
    own: true,
    hasParsedReductionRequest: false,
    hasResolvedBlockFold: false,
    isVoiceBlock: false,
    displayBody: "plain prose",
    plainTextMaxLength: 500,
    startsWithComments: false,
    hasOpenReductionAnchors: false,
    hasInstanceMentionInMultiPara: false,
    hasContinuationInvocations: false,
    isDirectHttpsMediaLink: false,
    hasQuotedAttachmentImage: false,
    carriesNorn: false,
  })
  assert_eq(caps.isOutboundPending, true)
  assert_eq(caps.unsentStatus, Some("failed"))
  assert_eq(caps.previewRemoteEdit, true)
  let caps2 = wvm_plan_row_capabilities({
    isJoined: true,
    contextOnly: false,
    inPageMargin: false,
    recalled: false,
    writing: false,
    sendStatus: None,
    hasLocalSave: false,
    streamActive: false,
    smoothAdvancing: false,
    hasRemoteEditDraft: false,
    liveEditActive: false,
    liveEditFocused: false,
    hasBlockStreamText: false,
    hasPersistedStreamOverlay: false,
    isHumanReadOnly: false,
    hasMessageId: true,
    hasOnDismissProblem: true,
    hasSignedOutRequestedBy: false,
    isDismissibleProblemMetadata: false,
    hasAnyProblemNotice: true,
    hasCardBody: false,
    hasWorkActivity: false,
    isEvent: false,
    hasGitHubSlip: false,
    hasConnectorInvocation: false,
    hasGoalCommand: false,
    senderKind: "user",
    own: true,
    hasParsedReductionRequest: false,
    hasResolvedBlockFold: false,
    isVoiceBlock: false,
    displayBody: "plain prose",
    plainTextMaxLength: 500,
    startsWithComments: false,
    hasOpenReductionAnchors: false,
    hasInstanceMentionInMultiPara: false,
    hasContinuationInvocations: false,
    isDirectHttpsMediaLink: false,
    hasQuotedAttachmentImage: false,
    carriesNorn: false,
  })
  assert_eq(caps2.canCoEditBlock, true)
  assert_eq(caps2.isAlwaysLiveSurface, true)
  assert_eq(caps2.editRequested, true)
  assert_eq(caps2.canRecallMessage, true)
  assert_eq(caps2.canDismissProblemNotice, true)

  // Live edit commit planner
  let c1 = wvm_plan_live_edit_commit({
    body: "  updated ",
    rawText: Some("updated"),
    baseBody: Some("old"),
    committedDisplayBody: "old",
    originalMessageBody: "old",
    reason: Some("blur"),
    keepOpen: false,
    hasFlushId: true,
    hasEditAttachments: false,
    hasExistingAttachments: false,
    hasRecoveryOpIds: false,
    isAlwaysLiveSurface: false,
    hasTargetChannelId: true,
    hasMessageId: true,
  })
  assert_eq(c1.action, "record_flush")
  assert_eq(c1.shouldCloseEditor, true)
  let c2 = wvm_plan_live_edit_commit({
    body: "",
    rawText: Some(""),
    baseBody: None,
    committedDisplayBody: "old",
    originalMessageBody: "orig",
    reason: None,
    keepOpen: false,
    hasFlushId: true,
    hasEditAttachments: false,
    hasExistingAttachments: false,
    hasRecoveryOpIds: false,
    isAlwaysLiveSurface: false,
    hasTargetChannelId: true,
    hasMessageId: true,
  })
  assert_eq(c2.action, "noop")
  let c3 = wvm_plan_live_edit_commit({
    body: "",
    rawText: None,
    baseBody: None,
    committedDisplayBody: "orig",
    originalMessageBody: "orig",
    reason: Some("shortcut"),
    keepOpen: false,
    hasFlushId: false,
    hasEditAttachments: true,
    hasExistingAttachments: false,
    hasRecoveryOpIds: false,
    isAlwaysLiveSurface: true,
    hasTargetChannelId: true,
    hasMessageId: true,
  })
  assert_eq(c3.action, "submit_http_edit")
  assert_eq(c3.effectiveBody, "orig")
  assert_eq(c3.shouldCloseEditor, false)
  let c4 = wvm_plan_live_edit_commit({
    body: "same",
    rawText: Some("same"),
    baseBody: Some("same"),
    committedDisplayBody: "same",
    originalMessageBody: "same",
    reason: Some("blur"),
    keepOpen: false,
    hasFlushId: false,
    hasEditAttachments: false,
    hasExistingAttachments: false,
    hasRecoveryOpIds: false,
    isAlwaysLiveSurface: false,
    hasTargetChannelId: true,
    hasMessageId: true,
  })
  assert_eq(c4.action, "noop")

  // Local save failure banner
  assert_eq(wvm_build_local_save_failure_model(Some("unconfirmed"), true, false).conflictSummary, "Compare with last known saved text")
  assert_eq(wvm_build_local_save_failure_model(Some("denied"), false, false).messageText, "Not saved. Check access to this message.")
  assert_eq(wvm_build_local_save_failure_model(Some("merge"), false, false).messageText, "Original kept. Merge not confirmed.")
  assert_eq(wvm_build_local_save_failure_model(Some("files"), false, false).messageText, "Text recovered. Attach your files again before saving.")
  assert_eq(wvm_build_local_save_failure_model(Some("invalid"), false, false).messageText, "Not saved. Review your changes.")
  let cf = wvm_build_local_save_failure_model(Some("conflict"), true, false)
  assert_eq(cf.retryLabel, "Save my version")
  let tmp = wvm_build_local_save_failure_model(Some("temporary"), false, true)
  assert_eq(tmp.retryLabel, "Retry")
  assert_eq(tmp.discardLabel, "Undo removal")
  assert_eq(wvm_build_local_save_failure_model(None, false, false).messageText, "Edit not saved")

  // Context menu, attachments, author click, provenance, declaration removal, reborn, highlight
  assert_eq(wvm_resolve_row_context_menu_point(0.0, 0.0, 10.0, 20.0).x, 30.0)
  assert_eq(wvm_resolve_row_context_menu_point(50.0, 60.0, 10.0, 20.0).y, 60.0)
  assert_eq(wvm_resolve_fast_context_menu_return_focus(true, false, true, false, false), "author_gutter")
  assert_eq(wvm_resolve_fast_context_menu_return_focus(false, true, true, false, false), "resting_block")
  assert_eq(wvm_resolve_fast_context_menu_return_focus(false, false, true, false, false), "external")
  assert_eq(wvm_fast_context_menu_excluded_selector(true), "a, button, input, textarea, select")
  assert_eq(wvm_fast_context_menu_excluded_selector(false).length() > 35, true)

  let t1 = wvm_build_attachment_tile_model("markdown", "doc.md", None, true, false, true)
  assert_eq(t1.primaryAction, "open")
  assert_eq(t1.subtitleKind, "Markdown")
  assert_eq(t1.audioProgressLabel, "Downloading audio")
  let t2 = wvm_build_attachment_tile_model("file", "a.bin", Some("application/octet-stream"), false, false, false)
  assert_eq(t2.subtitleKind, "application/octet-stream")
  assert_eq(t2.videoProgressLabel, "Loading video")
  let t3 = wvm_build_attachment_tile_model("file", "a.bin", None, false, false, false)
  assert_eq(t3.subtitleKind, "File")
  let t4 = wvm_build_attachment_tile_model("image", "p.png", Some("image/png"), true, false, false)
  assert_eq(t4.showImageHoverActions, true)

  assert_eq(wvm_resolve_author_click_action(true, "user", false, true), "toggle_live_identity")
  assert_eq(wvm_resolve_author_click_action(false, "agent", false, false), "open_agent_trace")
  assert_eq(wvm_resolve_author_click_action(false, "user", false, true), "open_human_profile")
  assert_eq(wvm_resolve_author_click_action(false, "system", true, false), "none")
  assert_eq(wvm_strip_user_prefix("user:42"), "42")
  assert_eq(wvm_strip_user_prefix("42"), "42")
  assert_eq(wvm_should_show_row_provenance_badge(true, false, false, false, false, false, false, false, false), true)
  assert_eq(wvm_should_show_row_provenance_badge(true, true, false, false, false, false, false, false, false), false)

  assert_eq(wvm_plan_remove_declaration("a", "a", false, true).action, "noop")
  assert_eq(wvm_plan_remove_declaration("a", " ", false, true).action, "recall")
  assert_eq(wvm_plan_remove_declaration("a", " ", false, false).action, "noop")
  assert_eq(wvm_plan_remove_declaration("a", " ", true, false).action, "edit")
  assert_eq(wvm_plan_remove_declaration("a b", " b ", false, false).nextBody, "b")
  assert_eq(wvm_is_positive_attachment_index("3"), true)
  assert_eq(wvm_select_rich_message_body(true, Some("r"), Some("f"), "d"), "")
  assert_eq(wvm_select_rich_message_body(false, Some("r"), Some("f"), "d"), "r")
  assert_eq(wvm_select_rich_message_body(false, None, Some("f"), "d"), "f")
  assert_eq(wvm_select_rich_message_body(false, None, None, "d"), "d")
  assert_eq(wvm_build_reborn_button_model("Bot", true).label, "Confirm")
  assert_eq(wvm_build_reborn_button_model("Bot", false).label, "Reborn")
  assert_eq(wvm_is_fast_resting_edit_key("Enter"), true)
  assert_eq(wvm_is_fast_resting_edit_key("a"), false)
  assert_eq(wvm_full_row_highlight_variant(true, true, false, false), "jump_card")
  assert_eq(wvm_full_row_highlight_variant(false, false, true, false), "context_menu")
  assert_eq(wvm_full_row_highlight_variant(false, false, false, true), "write_target")
  assert_eq(wvm_full_row_highlight_variant(false, false, false, false), "none")
  assert_eq(wvm_can_open_full_row_context_menu(true, false, false, false, false, false, false), true)
  assert_eq(wvm_can_open_full_row_context_menu(false, false, false, false, false, false, false), false)
  assert_eq(wvm_can_start_prose_interaction(true, false, false, true, 0), true)
  assert_eq(wvm_can_start_prose_interaction(true, false, false, true, 2), false)
  assert_eq(wvm_should_check_event_card("app", false, false, false, false, false), true)
  assert_eq(wvm_should_check_event_card("user", false, false, false, false, false), false)
  assert_eq(wvm_can_swipe_comment_row(true, false, false, false, false, true, true, true), true)
  assert_eq(wvm_can_swipe_comment_row(true, false, false, false, false, true, false, true), false)
  assert_eq(wvm_should_show_browser_page_footer(false, true, false, false), true)
  assert_eq(wvm_should_show_browser_page_footer(false, true, false, true), false)
  assert_eq(wvm_is_co_edit_trace_enabled(false, false, false, false, false, true, true), true)
  assert_eq(wvm_is_co_edit_trace_enabled(false, true, true, false, false, true, true), true)
  assert_eq(wvm_should_show_full_author_gutter(false, false, false, false, false, false, true), true)
  assert_eq(wvm_should_show_full_author_gutter(true, false, false, false, false, false, true), false)
}
