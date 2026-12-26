///| Comprehensive white-box tests for message_delivery, collaborator_lifecycle,
///| space_channel_admin, desktop_bridge_planner, and payload_builders.

///|
test "message_delivery: send, deliver, watermark, failures, unsent, edit, questionnaire" {
  assert_false(ss_plan_send_channel_message({
    hasToken: false, hasExplicitChannel: false, explicitIsSelected: false, hasSelectedChannel: true,
    canUseSelectedChannel: true, hasSummonBody: false, body: "hi", attachmentCount: 0, uploadCount: 0,
    historyRenderAuthorized: true, writeTargetMode: "", hasExplicitUnderMessageId: false,
    hasAfterMessageId: false, hasReplyTarget: false, hasSilentPending: false, hasClientMessageId: false,
  }).canSend)
  assert_false(ss_plan_send_channel_message({
    hasToken: true, hasExplicitChannel: true, explicitIsSelected: true, hasSelectedChannel: true,
    canUseSelectedChannel: true, hasSummonBody: false, body: "   ", attachmentCount: 0, uploadCount: 0,
    historyRenderAuthorized: true, writeTargetMode: "", hasExplicitUnderMessageId: false,
    hasAfterMessageId: false, hasReplyTarget: false, hasSilentPending: false, hasClientMessageId: false,
  }).canSend)
  let snd = ss_plan_send_channel_message({
    hasToken: true, hasExplicitChannel: true, explicitIsSelected: false, hasSelectedChannel: false,
    canUseSelectedChannel: false, hasSummonBody: false, body: "hi", attachmentCount: 0, uploadCount: 0,
    historyRenderAuthorized: true, writeTargetMode: "under", hasExplicitUnderMessageId: false,
    hasAfterMessageId: false, hasReplyTarget: true, hasSilentPending: true, hasClientMessageId: false,
  })
  assert_true(snd.canSend)
  assert_true(snd.useUnderFromDraft)
  assert_false(snd.useReplyTo)
  assert_true(snd.passDeliveryOptions)

  assert_false(ss_plan_deliver_outgoing_message({ hasToken: false, hasAfterMessageId: false, hasUnderMessageId: false, silentPending: false, attachmentCount: 0, uploadCount: 0, hasUserId: true, isExtensionCompanion: true }).canDeliver)
  assert_eq(ss_plan_deliver_outgoing_message({ hasToken: true, hasAfterMessageId: true, hasUnderMessageId: false, silentPending: false, attachmentCount: 1, uploadCount: 0, hasUserId: true, isExtensionCompanion: true }).scrollMode, "unpin_positioned")
  assert_eq(ss_plan_deliver_outgoing_message({ hasToken: true, hasAfterMessageId: false, hasUnderMessageId: false, silentPending: false, attachmentCount: 0, uploadCount: 0, hasUserId: true, isExtensionCompanion: true }).scrollMode, "queue_tail_scroll")
  assert_eq(ss_plan_deliver_outgoing_message({ hasToken: true, hasAfterMessageId: false, hasUnderMessageId: false, silentPending: true, attachmentCount: 0, uploadCount: 0, hasUserId: true, isExtensionCompanion: false }).scrollMode, "silent")

  let wm = ss_advance_channel_watermark({ currentMessageCount: 3.0, currentHistoryHeadSequence: 5.0, confirmedSequence: 4.0 })
  assert_eq(wm.nextMessageCount, 4.0)
  assert_eq(wm.nextHistoryHeadSequence, 5.0)
  assert_eq(ss_select_connector_result_channel_index([]), -1)
  assert_eq(ss_select_connector_result_channel_index([{ id: "c1", isThread: false }, { id: "t1", isThread: true }]), 1)
  assert_eq(ss_select_connector_result_channel_index([{ id: "c1", isThread: false }]), 0)

  assert_false(ss_plan_outgoing_send_failure({ silentPending: false, stillInOutgoing: false, isDeadlineError: false, isSentUploadFailed: false, isApiError: false, apiErrorStatus: 0, isExtensionCompanion: false }).shouldHandle)
  let fDead = ss_plan_outgoing_send_failure({ silentPending: false, stillInOutgoing: true, isDeadlineError: true, isSentUploadFailed: false, isApiError: false, apiErrorStatus: 0, isExtensionCompanion: false })
  assert_eq(fDead.failedStatus, "unconfirmed")
  assert_eq(fDead.errorSource, "deadline")
  let fUp = ss_plan_outgoing_send_failure({ silentPending: true, stillInOutgoing: false, isDeadlineError: false, isSentUploadFailed: true, isApiError: false, apiErrorStatus: 0, isExtensionCompanion: false })
  assert_eq(fUp.errorSource, "upload")
  let f404 = ss_plan_outgoing_send_failure({ silentPending: false, stillInOutgoing: true, isDeadlineError: false, isSentUploadFailed: false, isApiError: true, apiErrorStatus: 404, isExtensionCompanion: true })
  assert_true(f404.ackEmbedOutbox)
  assert_true(f404.clearEmbedPageThread)

  assert_eq(ss_plan_resolve_unsent_message({ foundOutgoing: false, outgoingStatus: "", action: "retry", hasChannel: true, hasToken: true, isExtensionCompanion: false, attachmentCount: 0, uploadCount: 0 }).mode, "ignore")
  assert_eq(ss_plan_resolve_unsent_message({ foundOutgoing: true, outgoingStatus: "failed", action: "discard", hasChannel: true, hasToken: true, isExtensionCompanion: false, attachmentCount: 0, uploadCount: 0 }).mode, "discard")
  assert_eq(ss_plan_resolve_unsent_message({ foundOutgoing: true, outgoingStatus: "failed", action: "retry", hasChannel: false, hasToken: true, isExtensionCompanion: false, attachmentCount: 0, uploadCount: 0 }).mode, "ignore")
  let ru = ss_plan_resolve_unsent_message({ foundOutgoing: true, outgoingStatus: "failed", action: "retry", hasChannel: true, hasToken: true, isExtensionCompanion: true, attachmentCount: 0, uploadCount: 0 })
  assert_eq(ru.mode, "retry")
  assert_true(ru.registerEmbedOutbox)

  assert_true(ss_should_stage_extension_pending_message({ inOutgoing: false, inOutboundClientIds: false, inHistoryBook: false }))
  assert_eq(
    ss_filter_new_edit_attachments(
      [
        { id: "a1", contentHash: Some("h1") },
        { id: "a1", contentHash: Some("h1") },
        { id: "a2", contentHash: Some("h2") },
        { id: "a3", contentHash: None },
      ],
      [{ id: "e1", contentHash: Some("h2") }],
    ),
    [0, 3],
  )
  assert_eq(ss_resolve_edit_attachment_ref({ refStr: "2", attachmentIds: [] }).kind, "preserve_index")
  assert_eq(ss_resolve_edit_attachment_ref({ refStr: "1", attachmentIds: ["a1"] }).kind, "index")
  assert_eq(ss_resolve_edit_attachment_ref({ refStr: "5", attachmentIds: ["a1"] }).kind, "not_found")
  assert_eq(ss_resolve_edit_attachment_ref({ refStr: "a1", attachmentIds: ["a1"] }).index, 0)
  assert_eq(ss_resolve_edit_attachment_ref({ refStr: "missing", attachmentIds: ["a1"] }).kind, "not_found")

  let ep1 = ss_plan_edit_message({ hasPrior: true, priorStatus: "failed", priorFailure: "temporary", priorBody: "b", priorBaseBody: "old", hasPreviousHeld: true, previousHeldBody: "newer", previousHeldRecalledOrDeleted: false, hasOptionBaseBody: false, optionBaseBody: "", messageBody: "m", normalizedBody: "b", sameRecoveryOpIds: true, attachmentsOnly: false, newAttachmentCount: 1, hasChannel: true, hasUserId: true })
  assert_eq(ep1.baseBody, "newer")
  assert_true(ep1.shouldCommitAttachments)
  let ep2 = ss_plan_edit_message({ hasPrior: true, priorStatus: "failed", priorFailure: "temporary", priorBody: "b", priorBaseBody: "same", hasPreviousHeld: true, previousHeldBody: "same", previousHeldRecalledOrDeleted: false, hasOptionBaseBody: false, optionBaseBody: "", messageBody: "m", normalizedBody: "b", sameRecoveryOpIds: true, attachmentsOnly: false, newAttachmentCount: 0, hasChannel: false, hasUserId: false })
  assert_true(ep2.reusePriorCommandId)
  let ep3 = ss_plan_edit_message({ hasPrior: false, priorStatus: "", priorFailure: "", priorBody: "", priorBaseBody: "", hasPreviousHeld: false, previousHeldBody: "", previousHeldRecalledOrDeleted: false, hasOptionBaseBody: true, optionBaseBody: "opt", messageBody: "m", normalizedBody: "b", sameRecoveryOpIds: true, attachmentsOnly: true, newAttachmentCount: 0, hasChannel: false, hasUserId: false })
  assert_eq(ep3.baseBody, "opt")
  assert_false(ep3.shouldPublish)
  let ep4 = ss_plan_edit_message({ hasPrior: false, priorStatus: "", priorFailure: "", priorBody: "", priorBaseBody: "", hasPreviousHeld: true, previousHeldBody: "held", previousHeldRecalledOrDeleted: false, hasOptionBaseBody: false, optionBaseBody: "", messageBody: "m", normalizedBody: "b", sameRecoveryOpIds: true, attachmentsOnly: false, newAttachmentCount: 0, hasChannel: false, hasUserId: false })
  assert_eq(ep4.baseBody, "held")

  let rec = ss_reconcile_committed_attachments(
    [
      { id: "local-1", contentHash: Some("h1"), hasVersion: true, version: 3.0 },
      { id: "local-2", contentHash: None, hasVersion: false, version: 0.0 },
    ],
    [{ attachmentId: "srv-1", contentHash: Some("h1") }],
  )
  assert_eq(rec[0].nextId, "srv-1")
  assert_eq(rec[0].nextVersion, 3.0)
  assert_eq(rec[1].nextId, "local-2")
  assert_eq(rec[1].nextVersion, 1.0)

  assert_true(ss_can_change_message({ hasToken: true, hasTargetChannelId: true, hasMessageId: true, isEvent: false, targetIsSelected: true, canUseSelectedChannel: true }))
  assert_true(ss_should_optimistically_patch_questionnaire({ hasHeld: true, heldRecalled: false, heldHasQuestionnaireState: false }))
  assert_true(ss_is_permanent_outbox_refusal(true, 403))
  assert_true(ss_should_run_edit_picture_normalization(0, "![img](attachment:1)"))
}

///|
test "collaborator_lifecycle: stop, interrupt, reborn, handoff, reconcile, trace, agent config" {
  assert_true(ss_is_lifecycle_control_blocked({ hasToken: false, hasSelectedChannel: true, canUseSelectedChannel: true, isStopping: false, isReborning: false }))
  assert_eq(ss_plan_stop_agent_instance({ blocked: true, target: Some("codex:1"), channelInstanceId: Some("1"), instanceId: "i1" }).action, "ignore")
  assert_eq(ss_plan_stop_agent_instance({ blocked: false, target: None, channelInstanceId: None, instanceId: "i1" }).action, "error")
  let stp = ss_plan_stop_agent_instance({ blocked: false, target: Some("codex:2"), channelInstanceId: Some("2"), instanceId: "i1" })
  assert_eq(stp.action, "reconcile")
  assert_eq(stp.ordinal, 2)
  let stpNoOrd = ss_plan_stop_agent_instance({ blocked: false, target: Some("codex:2"), channelInstanceId: None, instanceId: "i1" })
  assert_false(stpNoOrd.hasOrdinal)

  assert_false(ss_plan_interrupt_agent_instance({ hasToken: false, hasSelectedChannel: true, canUseSelectedChannel: true, rawTarget: "@codex", instanceId: None, hasOrdinal: false, ordinal: 0 }).canSend)
  assert_false(ss_plan_interrupt_agent_instance({ hasToken: true, hasSelectedChannel: true, canUseSelectedChannel: true, rawTarget: "@@", instanceId: Some(""), hasOrdinal: false, ordinal: 0 }).canSend)
  let intr1 = ss_plan_interrupt_agent_instance({ hasToken: true, hasSelectedChannel: true, canUseSelectedChannel: true, rawTarget: "@codex", instanceId: Some("i1"), hasOrdinal: true, ordinal: 1 })
  assert_true(intr1.canSend)
  assert_eq(intr1.busyKey, "i1")
  let intr2 = ss_plan_interrupt_agent_instance({ hasToken: true, hasSelectedChannel: true, canUseSelectedChannel: true, rawTarget: "@codex", instanceId: None, hasOrdinal: false, ordinal: 0 })
  assert_eq(intr2.busyKey, "codex")

  assert_eq(ss_plan_reborn_agent_instance({ blocked: true, channelInstanceId: Some("1"), mentionName: "codex", instanceId: "i1" }).action, "ignore")
  assert_eq(ss_plan_reborn_agent_instance({ blocked: false, channelInstanceId: None, mentionName: "codex", instanceId: "i1" }).action, "error")
  assert_eq(ss_plan_reborn_agent_instance({ blocked: false, channelInstanceId: Some("1"), mentionName: "xMatrix", instanceId: "i1" }).action, "error")
  assert_eq(ss_plan_reborn_agent_instance({ blocked: false, channelInstanceId: Some("3"), mentionName: "codex", instanceId: "i1" }).target, "codex:3")

  assert_eq(ss_plan_handoff_agent_instance({ hasToken: true, channelIdOverride: None, hasSelectedChannel: false, canUseSelectedChannel: false, requestInFlight: false, channelInstanceId: Some("1"), parsedNaturalChannelInstanceId: None, parsedNaturalChannelId: None, selectedChannelId: None, mentionName: "codex", instanceId: "i1", rawSuccessorAgent: None, navigatorLanguage: "zh-CN" }).action, "busy_error")
  assert_eq(ss_plan_handoff_agent_instance({ hasToken: true, channelIdOverride: Some("c1"), hasSelectedChannel: true, canUseSelectedChannel: true, requestInFlight: false, channelInstanceId: Some(""), parsedNaturalChannelInstanceId: None, parsedNaturalChannelId: None, selectedChannelId: None, mentionName: "xmatrix", instanceId: "i1", rawSuccessorAgent: None, navigatorLanguage: "en-US" }).action, "invalid_error")
  let ho1 = ss_plan_handoff_agent_instance({ hasToken: true, channelIdOverride: Some("c9"), hasSelectedChannel: false, canUseSelectedChannel: false, requestInFlight: false, channelInstanceId: Some("2"), parsedNaturalChannelInstanceId: None, parsedNaturalChannelId: None, selectedChannelId: None, mentionName: "codex", instanceId: "i1", rawSuccessorAgent: Some("@claude"), navigatorLanguage: "zh" })
  assert_eq(ho1.action, "reconcile")
  assert_eq(ho1.successorAgent, "claude")
  assert_eq(ho1.targetChannelId, Some("c9"))
  assert_eq(ho1.locale, "zh")
  let ho2 = ss_plan_handoff_agent_instance({ hasToken: true, channelIdOverride: None, hasSelectedChannel: true, canUseSelectedChannel: true, requestInFlight: false, channelInstanceId: None, parsedNaturalChannelInstanceId: Some("4"), parsedNaturalChannelId: Some("c2"), selectedChannelId: Some("c1"), mentionName: "codex", instanceId: "i1", rawSuccessorAgent: None, navigatorLanguage: "en" })
  assert_eq(ho2.successorAgent, "auto")
  assert_eq(ho2.targetChannelId, Some("c2"))
  let ho3 = ss_plan_handoff_agent_instance({ hasToken: true, channelIdOverride: None, hasSelectedChannel: true, canUseSelectedChannel: true, requestInFlight: false, channelInstanceId: Some(" "), parsedNaturalChannelInstanceId: Some("4"), parsedNaturalChannelId: Some(""), selectedChannelId: Some("c1"), mentionName: "codex", instanceId: "i1", rawSuccessorAgent: Some(""), navigatorLanguage: "en" })
  assert_eq(ho3.targetChannelId, Some("c1"))
  let ho4 = ss_plan_handoff_agent_instance({ hasToken: true, channelIdOverride: None, hasSelectedChannel: true, canUseSelectedChannel: true, requestInFlight: false, channelInstanceId: Some("1"), parsedNaturalChannelInstanceId: None, parsedNaturalChannelId: None, selectedChannelId: Some("c1"), mentionName: "codex", instanceId: "i1", rawSuccessorAgent: None, navigatorLanguage: "en" })
  assert_eq(ho4.targetChannelId, Some("c1"))

  assert_eq(ss_plan_reborn_message_sender({ hasToken: false, hasSelectedChannel: true, canUseSelectedChannel: true, target: Some("a:1"), senderInstanceId: None, senderMention: None, messageId: None, author: "A" }).action, "ignore")
  assert_eq(ss_plan_reborn_message_sender({ hasToken: true, hasSelectedChannel: true, canUseSelectedChannel: true, target: None, senderInstanceId: None, senderMention: None, messageId: None, author: "A" }).action, "error")
  let rs1 = ss_plan_reborn_message_sender({ hasToken: true, hasSelectedChannel: true, canUseSelectedChannel: true, target: Some("codex:2"), senderInstanceId: Some("i1"), senderMention: None, messageId: None, author: "A" })
  assert_eq(rs1.busyKey, "i1")
  assert_eq(rs1.ordinal, 2)
  assert_eq(ss_plan_reborn_message_sender({ hasToken: true, hasSelectedChannel: true, canUseSelectedChannel: true, target: Some("codex"), senderInstanceId: Some(""), senderMention: Some("m1"), messageId: None, author: "A" }).busyKey, "m1")
  assert_eq(ss_plan_reborn_message_sender({ hasToken: true, hasSelectedChannel: true, canUseSelectedChannel: true, target: Some("codex"), senderInstanceId: None, senderMention: None, messageId: Some("msg1"), author: "A" }).busyKey, "msg1")
  assert_eq(ss_plan_reborn_message_sender({ hasToken: true, hasSelectedChannel: true, canUseSelectedChannel: true, target: Some("codex"), senderInstanceId: None, senderMention: Some(""), messageId: Some(""), author: "FallbackAuthor" }).busyKey, "FallbackAuthor")

  let evErr1 = ss_evaluate_collaborator_reconcile({ ok: false, actionKind: "stop", applied: [{ status: "error", detail: Some("boom"), code: Some("E1") }], firstPayloadError: None, fallbackError: "fb" })
  assert_eq(evErr1.errorMessage, Some("boom"))
  let evErr2 = ss_evaluate_collaborator_reconcile({ ok: false, actionKind: "stop", applied: [], firstPayloadError: Some("perr"), fallbackError: "fb" })
  assert_eq(evErr2.errorMessage, Some("perr"))
  let evErr3 = ss_evaluate_collaborator_reconcile({ ok: false, actionKind: "stop", applied: [{ status: "error", detail: Some(""), code: None }], firstPayloadError: Some(""), fallbackError: "fb" })
  assert_eq(evErr3.errorMessage, Some("fb"))
  let evOk1 = ss_evaluate_collaborator_reconcile({ ok: true, actionKind: "stop", applied: [{ status: "skipped", detail: Some("codex"), code: None }], firstPayloadError: None, fallbackError: "fb" })
  assert_true(evOk1.shouldReconcileInstances)
  assert_eq(evOk1.agentName, Some("codex"))
  let evOk2 = ss_evaluate_collaborator_reconcile({ ok: true, actionKind: "reborn", applied: [], firstPayloadError: None, fallbackError: "fb" })
  assert_false(evOk2.shouldReconcileInstances)
  assert_eq(evOk2.agentName, None)
  let evOk3 = ss_evaluate_collaborator_reconcile({ ok: true, actionKind: "stop_all", applied: [{ status: "applied", detail: Some(""), code: None }], firstPayloadError: None, fallbackError: "fb" })
  assert_eq(evOk3.agentName, None)

  assert_eq(ss_resolve_live_trace_activity({ hasInstance: true, staleActivity: Some("stale"), instanceActivity: None, instanceStatus: "idle", hasInstanceId: true }), Some("stale"))
  assert_eq(ss_resolve_live_trace_activity({ hasInstance: true, staleActivity: None, instanceActivity: Some("reading"), instanceStatus: "idle", hasInstanceId: true }), Some("reading"))
  assert_eq(ss_resolve_live_trace_activity({ hasInstance: true, staleActivity: None, instanceActivity: None, instanceStatus: "busy", hasInstanceId: true }), Some("Processing"))
  assert_eq(ss_resolve_live_trace_activity({ hasInstance: true, staleActivity: None, instanceActivity: None, instanceStatus: "idle", hasInstanceId: true }), None)
  assert_eq(ss_resolve_live_trace_activity({ hasInstance: false, staleActivity: None, instanceActivity: None, instanceStatus: "", hasInstanceId: true }), Some("Instance is no longer live"))
  assert_eq(ss_resolve_live_trace_activity({ hasInstance: false, staleActivity: None, instanceActivity: None, instanceStatus: "", hasInstanceId: false }), None)

  assert_false(ss_check_open_agent_create({ hasUser: false, hasCurrentSpace: true, currentSpaceName: "S", canCreateAgent: false }).allowed)
  assert_false(ss_check_open_agent_create({ hasUser: true, hasCurrentSpace: false, currentSpaceName: "", canCreateAgent: false }).allowed)
  assert_true(ss_check_open_agent_create({ hasUser: true, hasCurrentSpace: true, currentSpaceName: "S", canCreateAgent: true }).allowed)

  assert_eq(ss_validate_save_agent_config({ hasDialog: false, saving: false, rawName: "a", rawRuntime: "r", presetId: "codex", presetRuntime: "codex", presetDisplayName: "Codex", hasTargetSpace: true, hasUser: true, canCreateAgent: true, hasToken: true, hasMachineId: true }).status, "ignore")
  assert_eq(ss_validate_save_agent_config({ hasDialog: true, saving: false, rawName: " ", rawRuntime: "r", presetId: "codex", presetRuntime: "codex", presetDisplayName: "Codex", hasTargetSpace: true, hasUser: true, canCreateAgent: true, hasToken: true, hasMachineId: true }).status, "error")
  assert_eq(ss_validate_save_agent_config({ hasDialog: true, saving: false, rawName: "a", rawRuntime: "", presetId: "custom", presetRuntime: "", presetDisplayName: "Custom", hasTargetSpace: true, hasUser: true, canCreateAgent: true, hasToken: true, hasMachineId: true }).status, "error")
  assert_eq(ss_validate_save_agent_config({ hasDialog: true, saving: false, rawName: "a", rawRuntime: "r", presetId: "custom", presetRuntime: "", presetDisplayName: "Custom", hasTargetSpace: false, hasUser: true, canCreateAgent: false, hasToken: true, hasMachineId: true }).status, "error")
  assert_eq(ss_validate_save_agent_config({ hasDialog: true, saving: false, rawName: "a", rawRuntime: "r", presetId: "custom", presetRuntime: "", presetDisplayName: "Custom", hasTargetSpace: true, hasUser: true, canCreateAgent: true, hasToken: false, hasMachineId: false }).status, "error")
  let vc = ss_validate_save_agent_config({ hasDialog: true, saving: false, rawName: "MyBot", rawRuntime: "my-bin", presetId: "custom", presetRuntime: "", presetDisplayName: "Custom", hasTargetSpace: true, hasUser: true, canCreateAgent: true, hasToken: true, hasMachineId: true })
  assert_eq(vc.status, "proceed")
  assert_eq(vc.confirmDisplayName, "MyBot")
  let vp = ss_validate_save_agent_config({ hasDialog: true, saving: false, rawName: "Bot", rawRuntime: "", presetId: "codex", presetRuntime: "codex", presetDisplayName: "Codex", hasTargetSpace: true, hasUser: true, canCreateAgent: true, hasToken: true, hasMachineId: true })
  assert_eq(vp.confirmDisplayName, "Codex")
}

///|
test "space_channel_admin: metadata, rename, members, spaces, links, conversations, embed" {
  assert_false(ss_build_space_preferred_language_metadata_json(false, true, "{}", "zh").ok)
  assert_false(ss_build_space_preferred_language_metadata_json(true, false, "{}", "zh").ok)
  let mZh = ss_build_space_preferred_language_metadata_json(true, true, "{\"keep\":1}", "zh")
  assert_true(mZh.ok)
  assert_true(str_index_of(mZh.metadataJson, "zh-CN", 0) >= 0)
  let mEn = ss_build_space_preferred_language_metadata_json(true, true, "invalid-json", "en")
  assert_true(str_index_of(mEn.metadataJson, "\"en\"", 0) >= 0)
  let mClear = ss_build_space_preferred_language_metadata_json(true, true, "{\"preferredLanguage\":\"zh\",\"locale\":{}}", "")
  assert_eq(mClear.metadataJson, "{}")

  assert_eq(ss_plan_rename_entity({ hasToken: false, busy: false, rawName: "a", stripHashes: false, emptyError: "e" }).status, "ignore")
  assert_eq(ss_plan_rename_entity({ hasToken: true, busy: false, rawName: "###", stripHashes: true, emptyError: "e" }).status, "error")
  assert_eq(ss_plan_rename_entity({ hasToken: true, busy: false, rawName: " #gen ", stripHashes: true, emptyError: "e" }).nextName, "gen")
  assert_eq(ss_plan_rename_entity({ hasToken: true, busy: false, rawName: " Space ", stripHashes: false, emptyError: "e" }).nextName, "Space")

  assert_false(ss_validate_administered_member({ hasToken: false, hasUser: true, hasSpace: true, canInvite: true, hasMember: true, memberRole: "member", ownerRefusal: "no" }).allowed)
  assert_false(ss_validate_administered_member({ hasToken: true, hasUser: true, hasSpace: true, canInvite: false, hasMember: true, memberRole: "member", ownerRefusal: "no" }).allowed)
  assert_false(ss_validate_administered_member({ hasToken: true, hasUser: true, hasSpace: true, canInvite: true, hasMember: false, memberRole: "member", ownerRefusal: "no" }).allowed)
  assert_false(ss_validate_administered_member({ hasToken: true, hasUser: true, hasSpace: true, canInvite: true, hasMember: true, memberRole: "owner", ownerRefusal: "no" }).allowed)
  assert_true(ss_validate_administered_member({ hasToken: true, hasUser: true, hasSpace: true, canInvite: true, hasMember: true, memberRole: "member", ownerRefusal: "no" }).allowed)

  assert_false(ss_validate_invite_space_members({ hasToken: false, hasUser: true, hasSpace: true, canInvite: true }).allowed)
  assert_false(ss_validate_invite_space_members({ hasToken: true, hasUser: true, hasSpace: false, canInvite: false }).allowed)
  assert_true(ss_validate_invite_space_members({ hasToken: true, hasUser: true, hasSpace: true, canInvite: true }).allowed)

  assert_eq(ss_plan_create_space({ hasToken: false, creatingSpace: false, nameOverride: None, stateSpaceName: "x" }).status, "ignore")
  assert_eq(ss_plan_create_space({ hasToken: true, creatingSpace: false, nameOverride: Some("  "), stateSpaceName: "x" }).status, "error")
  let cs = ss_plan_create_space({ hasToken: true, creatingSpace: false, nameOverride: None, stateSpaceName: " Team " })
  assert_eq(cs.status, "create")
  assert_true(cs.clearStateInput)

  assert_eq(ss_plan_start_blank_space(false, false, None).action, "ignore")
  assert_eq(ss_plan_start_blank_space(true, false, Some(" Alpha ")).action, "create_named")
  assert_eq(ss_plan_start_blank_space(true, false, None).action, "create_personal")

  assert_eq(ss_plan_internal_app_link({ hasPageLink: true, pageLinkPageId: Some("p1"), pageLinkPublicId: None, hasChannelLink: false }).action, "open_page")
  assert_eq(ss_plan_internal_app_link({ hasPageLink: true, pageLinkPageId: None, pageLinkPublicId: Some("pub1"), hasChannelLink: false }).action, "open_short_page")
  assert_eq(ss_plan_internal_app_link({ hasPageLink: false, pageLinkPageId: None, pageLinkPublicId: None, hasChannelLink: true }).action, "open_channel")
  assert_eq(ss_plan_internal_app_link({ hasPageLink: false, pageLinkPageId: None, pageLinkPublicId: None, hasChannelLink: false }).action, "unhandled")

  assert_eq(ss_plan_internal_channel_link_resolution({ foundLocally: true, hasToken: false, hasFallbackHref: false, hasPublicId: false, hasCurrentSpaceId: false, channelKey: "k" }).action, "navigate_local")
  assert_eq(ss_plan_internal_channel_link_resolution({ foundLocally: false, hasToken: false, hasFallbackHref: true, hasPublicId: true, hasCurrentSpaceId: false, channelKey: "k" }).action, "open_external_fallback")
  assert_eq(ss_plan_internal_channel_link_resolution({ foundLocally: false, hasToken: false, hasFallbackHref: false, hasPublicId: false, hasCurrentSpaceId: false, channelKey: "k" }).action, "error_sign_in")
  assert_eq(ss_plan_internal_channel_link_resolution({ foundLocally: false, hasToken: true, hasFallbackHref: false, hasPublicId: true, hasCurrentSpaceId: false, channelKey: "k" }).action, "resolve_public_share")
  assert_eq(ss_plan_internal_channel_link_resolution({ foundLocally: false, hasToken: true, hasFallbackHref: false, hasPublicId: false, hasCurrentSpaceId: true, channelKey: "e3284238-170b-4a3a-b83c-d6bc07907367" }).action, "resolve_space_uuid")
  assert_eq(ss_plan_internal_channel_link_resolution({ foundLocally: false, hasToken: true, hasFallbackHref: false, hasPublicId: false, hasCurrentSpaceId: true, channelKey: "slug" }).action, "resolve_space_token")
  assert_eq(ss_plan_internal_channel_link_resolution({ foundLocally: false, hasToken: true, hasFallbackHref: false, hasPublicId: false, hasCurrentSpaceId: false, channelKey: "slug" }).action, "fetch_full_catalog")

  assert_false(ss_plan_create_new_conversation({ hasToken: false, hasUser: true, hasCurrentSpaceId: true, userName: None, userEmail: None, customName: None, isExtensionCompanion: false, hasStandbyCollaborator: false }).allowed)
  assert_eq(ss_plan_create_new_conversation({ hasToken: true, hasUser: true, hasCurrentSpaceId: true, userName: Some("Dan"), userEmail: None, customName: Some(" Topic "), isExtensionCompanion: true, hasStandbyCollaborator: false }).memberName, "Dan")
  assert_eq(ss_plan_create_new_conversation({ hasToken: true, hasUser: true, hasCurrentSpaceId: true, userName: Some(""), userEmail: Some("d@x"), customName: None, isExtensionCompanion: false, hasStandbyCollaborator: false }).memberName, "d@x")
  assert_eq(ss_plan_create_new_conversation({ hasToken: true, hasUser: true, hasCurrentSpaceId: true, userName: None, userEmail: None, customName: None, isExtensionCompanion: false, hasStandbyCollaborator: false }).memberName, "Human")

  assert_eq(ss_plan_embed_start_conversation({ alreadyClaimed: true, hasToken: true, hasUser: true, startSpaceId: Some("s1"), currentSpaceId: None, userName: None, userEmail: None, startTitle: None }).action, "skip")
  assert_eq(ss_plan_embed_start_conversation({ alreadyClaimed: false, hasToken: false, hasUser: true, startSpaceId: Some(""), currentSpaceId: None, userName: None, userEmail: None, startTitle: None }).action, "queue_pending")
  assert_eq(ss_plan_embed_start_conversation({ alreadyClaimed: false, hasToken: true, hasUser: true, startSpaceId: Some("s1"), currentSpaceId: None, userName: Some("Dan"), userEmail: None, startTitle: Some("T") }).action, "start_with_title")
  assert_eq(ss_plan_embed_start_conversation({ alreadyClaimed: false, hasToken: true, hasUser: true, startSpaceId: None, currentSpaceId: Some("s2"), userName: Some(""), userEmail: Some("a@b"), startTitle: None }).memberName, "a@b")
  assert_eq(ss_plan_embed_start_conversation({ alreadyClaimed: false, hasToken: true, hasUser: true, startSpaceId: Some(""), currentSpaceId: Some("s2"), userName: None, userEmail: None, startTitle: None }).memberName, "Human")

  assert_eq(ss_plan_embed_open_path("/app/new").action, "new_conversation")
  assert_eq(ss_plan_embed_open_path("/app/s1/channels/c1#doc:m1").channelIdFromPath, Some("c1"))
  assert_eq(ss_plan_embed_open_path("/app/s1/pages").channelIdFromPath, None)
  assert_eq(ss_plan_embed_open_path("/app/s1/channels/").channelIdFromPath, None)
  assert_true(ss_can_update_channel_visibility({ hasToken: true, updatingVisibility: false, currentMode: "open", nextMode: "closed" }))
  assert_true(ss_should_seed_empty_created_channel({ historyHeadSequence: 0.0, historyBookHasChannel: false }))
  assert_eq(ss_plan_begin_conversation_recovery({ hasConfirmed: true, hasResolveResult: true, isApiError: false, apiErrorStatus: 0 }).action, "return_confirmed")
  assert_eq(ss_plan_begin_conversation_recovery({ hasConfirmed: false, hasResolveResult: true, isApiError: true, apiErrorStatus: 403 }).action, "cleanup_and_rethrow")
  assert_eq(ss_plan_begin_conversation_recovery({ hasConfirmed: false, hasResolveResult: false, isApiError: true, apiErrorStatus: 500 }).action, "rethrow")
}

///|
test "desktop_bridge_planner and payload_builders" {
  assert_eq(ss_compute_window_title("messages", true, "general", "Messages"), "#general - xMatrix")
  assert_eq(ss_compute_window_title("pages", false, "", "Memory"), "Memory - xMatrix")
  assert_eq(ss_compute_desktop_frame_class(Some("darwin"), true), Some("xmatrix-desktop-macos xmatrix-desktop-fullscreen"))
  assert_eq(ss_compute_desktop_frame_class(Some("darwin"), false), Some("xmatrix-desktop-macos"))
  assert_eq(ss_compute_desktop_frame_class(Some("win32"), false), Some("xmatrix-desktop-windows"))
  assert_eq(ss_compute_desktop_frame_class(Some("linux"), false), None)
  assert_eq(ss_compute_desktop_frame_class(None, false), None)
  assert_true(ss_compute_local_setup_ready({ hasUser: true, hasLocalMachineName: true, daemonState: "running", localWorkspaceCount: 1, localManagedAgentCount: 1 }))
  assert_eq(ss_sum_channel_mention_counts([2, 0, -1, 3]), 5)

  assert_eq(ss_select_desktop_notification_event_index({ hadKnownIds: false, knownEventIds: [], events: [], documentHidden: true, documentHasFocus: false, selectedChannelId: None }).notifyIndex, -1)
  assert_eq(ss_select_desktop_notification_event_index({ hadKnownIds: true, knownEventIds: ["e0"], events: [{ id: "e1", eventType: "channel_mention", channelId: Some("c1"), isNativeNotification: true, alreadyHandled: false }], documentHidden: false, documentHasFocus: true, selectedChannelId: None }).notifyIndex, -1)
  assert_eq(
    ss_select_desktop_notification_event_index({
      hadKnownIds: true,
      knownEventIds: ["e0"],
      events: [
        { id: "e0", eventType: "channel_mention", channelId: Some("c1"), isNativeNotification: true, alreadyHandled: false },
        { id: "e1", eventType: "other", channelId: Some("c1"), isNativeNotification: false, alreadyHandled: false },
        { id: "e2", eventType: "other", channelId: Some("c2"), isNativeNotification: true, alreadyHandled: false },
      ],
      documentHidden: true,
      documentHasFocus: false,
      selectedChannelId: Some("c1"),
    }).notifyIndex,
    2,
  )
  assert_eq(ss_format_desktop_notification_body(Some("codex"), "replied"), "codex replied")
  assert_eq(ss_format_desktop_notification_body(Some(""), "replied"), "replied")
  assert_eq(ss_format_desktop_notification_body(None, "replied"), "replied")

  assert_true(ss_should_start_desktop_cli_session_sync({ hasSaveCliSession: true, hasStartDaemon: true, hasToken: true, tokenMatchesLastSynced: false, firstSession: true, needsSessionSync: false }))
  assert_eq(ss_plan_desktop_cli_session_saved_step({ savedDaemon: Some("owner-busy"), firstSession: false }).action, "refresh_context_only")
  assert_eq(ss_plan_desktop_cli_session_saved_step({ savedDaemon: None, firstSession: true }).action, "start_daemon_first_session")
  assert_eq(ss_plan_desktop_cli_session_saved_step({ savedDaemon: None, firstSession: false }).action, "verify_machine_and_start")

  assert_true(ss_can_reconnect_desktop_machine({ action: "restart", hasSaveCliSession: true, hasStartDaemon: true, hasRestartDaemon: true, hasToken: true, hasUser: true, localActionBusy: false }))
  assert_true(ss_can_reconnect_desktop_machine({ action: "connect", hasSaveCliSession: true, hasStartDaemon: true, hasRestartDaemon: false, hasToken: true, hasUser: true, localActionBusy: false }))
  assert_false(ss_should_force_replace_desktop_owner({ action: "connect", handoffUserId: Some("u1"), sessionUserId: "u1", handoffDaemon: Some("owner-busy") }))
  assert_true(ss_should_force_replace_desktop_owner({ action: "restart", handoffUserId: Some("u1"), sessionUserId: "u1", handoffDaemon: Some("owner-busy") }))
  assert_false(ss_should_force_replace_desktop_owner({ action: "restart", handoffUserId: None, sessionUserId: "u1", handoffDaemon: None }))

  assert_eq(ss_plan_reconnect_post_save({ savedOk: true, savedDaemon: Some("owner-busy"), savedMachineId: Some("m1"), contextMachineId: Some("m1") }).action, "return_false_owner_busy")
  assert_eq(ss_plan_reconnect_post_save({ savedOk: false, savedDaemon: None, savedMachineId: Some("m2"), contextMachineId: Some("m1") }).action, "throw_update_required")
  assert_eq(ss_plan_reconnect_post_save({ savedOk: true, savedDaemon: None, savedMachineId: None, contextMachineId: Some("m1") }).action, "continue")
  assert_eq(ss_plan_reconnect_post_save({ savedOk: true, savedDaemon: None, savedMachineId: Some("m1"), contextMachineId: None }).action, "throw_update_required")

  assert_eq(ss_resolve_reconnect_hostname_fallback({ hostname: Some("mac.local"), hostName: None, savedMachineId: Some("m1"), machineId: "m1" }).ok, true)
  assert_eq(ss_resolve_reconnect_hostname_fallback({ hostname: Some(" "), hostName: Some("win.local"), savedMachineId: Some("m1"), machineId: "m1" }).hostname, "win.local")
  assert_eq(ss_resolve_reconnect_hostname_fallback({ hostname: None, hostName: None, savedMachineId: None, machineId: "m1" }).ok, false)

  assert_false(ss_check_add_local_workspace({ hasToken: false, hasChooser: true }).allowed)
  assert_false(ss_check_add_local_workspace({ hasToken: true, hasChooser: false }).allowed)
  assert_true(ss_check_add_local_workspace({ hasToken: true, hasChooser: true }).allowed)

  assert_eq(ss_check_desktop_daemon_start({ hasBridgeMethod: false, hasLocalMachineName: false }).action, "ignore")
  assert_eq(ss_check_desktop_daemon_start({ hasBridgeMethod: true, hasLocalMachineName: false }).action, "error")
  assert_eq(ss_check_desktop_daemon_start({ hasBridgeMethod: true, hasLocalMachineName: true }).action, "start")

  assert_false(ss_check_account_unchanged("u1", None, Some("t"), "t"))
  assert_true(ss_check_account_unchanged("u1", Some("u1"), Some("t"), "t"))
  assert_true(ss_check_account_unchanged("u1", Some("u1"), None, "t"))
  assert_true(ss_should_check_local_runtime(true, false, false))
  assert_true(ss_plan_desktop_notification_reply(true, "c1", "hi"))

  // payload_builders
  let loneHigh = "😀".unsafe_substring(start=0, end=1)
  let embPath = ss_build_embed_channel_path("sp 1/é中😀", "c" + loneHigh + "1")
  assert_true(str_starts_with(embPath, "/app/sp%201%2F%C3%A9%E4%B8%AD%F0%9F%98%80/channels/"))
  assert_eq(ss_build_history_preload_key(Some("u1"), "tok", "c1"), "[\"u1\",\"tok\",\"c1\"]")
  assert_eq(ss_build_history_preload_key(None, "tok", "c1"), "[null,\"tok\",\"c1\"]")
  assert_eq(ss_build_string_tuple_key(["a", "b"]), "[\"a\",\"b\"]")
  assert_false(ss_plan_workspace_refetch_interval({ documentHidden: true, relayPushConnected: false, hasWorkspaceError: false, refreshIntervalMs: 30000 }).enabled)
  assert_eq(ss_plan_workspace_refetch_interval({ documentHidden: false, relayPushConnected: false, hasWorkspaceError: false, refreshIntervalMs: 30000 }).intervalMs, 30000)

  let diffs = ss_diff_observed_channel_read_sequences(
    [
      { channelId: "c1", hasReadSequence: false, readSequence: 0.0 },
      { channelId: "c2", hasReadSequence: true, readSequence: 5.0 },
      { channelId: "c3", hasReadSequence: true, readSequence: 9.0 },
    ],
    [{ channelId: "c2", readSequence: 5.0 }, { channelId: "c3", readSequence: 7.0 }],
  )
  assert_eq(diffs.length(), 1)
  assert_eq(diffs[0].channelId, "c3")
  assert_eq(ss_collect_event_view_channel_ids(["", "c1", "c1", "c2"]), ["", "c1", "c2"])
  assert_eq(ss_collect_agent_sender_ids(["", "i1", "i1"]), ["i1"])

  let proj = ss_project_renderable_outgoing(
    [
      { clientMessageId: "m1", replyToMessageId: None },
      { clientMessageId: "m2", replyToMessageId: Some("m1") },
      { clientMessageId: "m3", replyToMessageId: Some("mRec") },
      { clientMessageId: "m4", replyToMessageId: None },
    ],
    [
      { messageId: "m1", authorLabel: "Dan", body: "hello", recalled: false, hasSequence: true, sequence: 1.0 },
      { messageId: "mRec", authorLabel: "Bob", body: "secret", recalled: true, hasSequence: false, sequence: 0.0 },
    ],
  )
  assert_eq(proj.length(), 3)
  assert_eq(proj[0].replyBody, "hello")
  assert_false(proj[1].hasReplyTarget)
  assert_eq(proj[1].replyBody, "")

  let regJson = ss_build_agent_registration_command_json({
    commandId: "cmd1", spaceId: "sp1", ownerUserId: "u1", machineId: "m1", harness: "codex",
    displayName: "Codex", models: ["gpt-5"], description: "desc", availability: "ready",
    capabilitiesJson: "[{\"key\":\"code\"}]", launchRuntime: "codex", launchRuntimeArgs: ["--fast"],
    backend: Some("local"), accessJson: Some("{\"mode\":\"rw\"}"), defaultWorkspace: Some("/repo"),
  })
  assert_true(str_index_of(regJson, "\"commandId\":\"cmd1\"", 0) >= 0)
  let regJsonMin = ss_build_agent_registration_command_json({
    commandId: "cmd2", spaceId: "sp1", ownerUserId: "u1", machineId: "m1", harness: "codex",
    displayName: "Codex", models: [], description: "", availability: "unknown",
    capabilitiesJson: "bad-json", launchRuntime: "codex", launchRuntimeArgs: [],
    backend: None, accessJson: Some("bad"), defaultWorkspace: None,
  })
  assert_true(str_index_of(regJsonMin, "\"capabilities\":[]", 0) >= 0)

  let actJson = ss_build_collaborator_action_json({
    kind: "handoff", target: "codex:1", hasOrdinal: true, ordinal: 1,
    instanceId: Some("i1"), hasTo: true, toAgent: "claude", toOrdinal: 1,
  })
  assert_true(str_index_of(actJson, "\"to\"", 0) >= 0)
  let actJsonMin = ss_build_collaborator_action_json({
    kind: "stop", target: "codex:1", hasOrdinal: false, ordinal: 0,
    instanceId: None, hasTo: false, toAgent: "", toOrdinal: 0,
  })
  assert_true(str_index_of(actJsonMin, "\"kind\":\"stop\"", 0) >= 0)

  assert_false(ss_plan_dismiss_problem_message({ hasTargetChannelId: false, hasToken: true, targetIdCount: 1, retryIdCount: 0 }).shouldRun)
  assert_true(ss_plan_dismiss_problem_message({ hasTargetChannelId: true, hasToken: true, targetIdCount: 1, retryIdCount: 2 }).cancelQuotaRetries)
  assert_true(ss_is_dismiss_recall_tolerable_error(true, 404))
  assert_eq(ss_plan_install_desktop_cli_result({ ok: false, reason: Some("no-seed") }).action, "open_install_and_missing")
  assert_eq(ss_plan_install_desktop_cli_result({ ok: false, reason: None }).action, "set_missing")
  assert_eq(ss_plan_install_desktop_cli_result({ ok: true, reason: None }).action, "refresh_daemon_status")

  assert_false(ss_plan_delete_space({ hasToken: false, deletingSpaceId: "s1", currentSpaceId: Some("s1"), remainingSpaceIds: [] }).allowed)
  assert_eq(ss_plan_delete_space({ hasToken: true, deletingSpaceId: "s1", currentSpaceId: Some("s1"), remainingSpaceIds: ["s2"] }).nextSpaceId, Some("s2"))
  assert_eq(ss_plan_delete_space({ hasToken: true, deletingSpaceId: "s1", currentSpaceId: None, remainingSpaceIds: ["s2"] }).nextSpaceId, None)
  assert_eq(ss_build_space_channels_path("/app/s1"), "/app/s1/channels")
  assert_eq(ss_build_space_channels_path("app/s1"), "/app/s1/channels")
  assert_eq(ss_build_space_pages_path("/app/s1"), "/app/s1/pages")
  assert_eq(ss_build_space_pages_path("app/s1"), "/app/s1/pages")

  assert_eq(ss_plan_timeline_assembly_mode({ hasLocalEdits: false, writingCount: 0, hasChannelOutgoing: false, channelChanged: true, previousSameRef: false, previousEmpty: false }).mode, "clean_reset")
  assert_eq(ss_plan_timeline_assembly_mode({ hasLocalEdits: false, writingCount: 0, hasChannelOutgoing: false, channelChanged: false, previousSameRef: true, previousEmpty: false }).mode, "clean_same_ref")
  assert_eq(ss_plan_timeline_assembly_mode({ hasLocalEdits: false, writingCount: 0, hasChannelOutgoing: false, channelChanged: false, previousSameRef: false, previousEmpty: true }).mode, "clean_reset")
  assert_eq(ss_plan_timeline_assembly_mode({ hasLocalEdits: false, writingCount: 0, hasChannelOutgoing: false, channelChanged: false, previousSameRef: false, previousEmpty: false }).mode, "clean_share")
  assert_eq(ss_plan_timeline_assembly_mode({ hasLocalEdits: true, writingCount: 0, hasChannelOutgoing: false, channelChanged: false, previousSameRef: false, previousEmpty: false }).mode, "merge_overlay")
  assert_true(ss_should_fallback_recall_after_crdt_error({ isError: true, errorMessage: "tombstone_unconfirmed" }))
  assert_true(ss_should_request_live_channel_snapshot({ hasUserId: true, hasRequestedChannelId: true, hasChannel: false, hasHistoryRows: false, hasOutgoingForChannel: false }))
}
