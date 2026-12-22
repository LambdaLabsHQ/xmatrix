///| Message sending, optimistic delivery, send success/failure recovery, unsent retry/discard,
///| extension pending staging, message editing (attachment dedup/ref normalization/CRDT single-writer),
///| message recall, problem dismissal, and questionnaire answers.

///|
pub(all) struct MbtSendChannelGuardInput {
  hasToken : Bool
  hasExplicitChannel : Bool
  explicitIsSelected : Bool
  hasSelectedChannel : Bool
  canUseSelectedChannel : Bool
  hasSummonBody : Bool
  body : String
  attachmentCount : Int
  uploadCount : Int
  historyRenderAuthorized : Bool
  writeTargetMode : String
  hasExplicitUnderMessageId : Bool
  hasAfterMessageId : Bool
  hasReplyTarget : Bool
  hasSilentPending : Bool
  hasClientMessageId : Bool
}

///|
pub(all) struct MbtSendChannelPlan {
  canSend : Bool
  fromComposer : Bool
  useUnderFromDraft : Bool
  useReplyTo : Bool
  commitDraft : Bool
  passDeliveryOptions : Bool
}

///|
#export_name("ssPlanSendChannelMessage")
pub fn ss_plan_send_channel_message(
  input : MbtSendChannelGuardInput,
) -> MbtSendChannelPlan {
  let noSend : MbtSendChannelPlan = {
    canSend: false,
    fromComposer: false,
    useUnderFromDraft: false,
    useReplyTo: false,
    commitDraft: false,
    passDeliveryOptions: false,
  }
  let hasTarget = input.hasExplicitChannel || input.hasSelectedChannel
  let canUseTarget = if input.hasExplicitChannel {
    if input.explicitIsSelected { input.canUseSelectedChannel } else { true }
  } else {
    input.canUseSelectedChannel
  }
  if !input.hasToken || !hasTarget || !canUseTarget {
    return noSend
  }
  if trim_ws(input.body).length() == 0 &&
    input.attachmentCount == 0 &&
    input.uploadCount == 0 {
    return noSend
  }
  let fromComposer = !input.hasSummonBody
  let hasReplySnapshot = fromComposer &&
    input.historyRenderAuthorized &&
    input.hasReplyTarget
  let useUnderFromDraft = fromComposer &&
    !input.hasExplicitUnderMessageId &&
    input.writeTargetMode == "under" &&
    hasReplySnapshot
  let hasAnyUnder = (fromComposer && input.hasExplicitUnderMessageId) ||
    useUnderFromDraft
  let useReplyTo = hasReplySnapshot && !hasAnyUnder && !(fromComposer && input.hasAfterMessageId)
  {
    canSend: true,
    fromComposer,
    useUnderFromDraft,
    useReplyTo,
    commitDraft: fromComposer,
    passDeliveryOptions: fromComposer &&
      (input.hasSilentPending || input.hasClientMessageId),
  }
}

///|
pub(all) struct MbtDeliverOutgoingInput {
  hasToken : Bool
  hasAfterMessageId : Bool
  hasUnderMessageId : Bool
  silentPending : Bool
  attachmentCount : Int
  uploadCount : Int
  hasUserId : Bool
  isExtensionCompanion : Bool
}

///|
pub(all) struct MbtDeliverOutgoingPlan {
  canDeliver : Bool
  /// "unpin_positioned" | "queue_tail_scroll" | "silent"
  scrollMode : String
  seedAttachmentMedia : Bool
  registerEmbedOutbox : Bool
  broadcastUpsert : Bool
}

///|
#export_name("ssPlanDeliverOutgoingMessage")
pub fn ss_plan_deliver_outgoing_message(
  input : MbtDeliverOutgoingInput,
) -> MbtDeliverOutgoingPlan {
  if !input.hasToken {
    return {
      canDeliver: false,
      scrollMode: "silent",
      seedAttachmentMedia: false,
      registerEmbedOutbox: false,
      broadcastUpsert: false,
    }
  }
  let scrollMode = if input.hasAfterMessageId || input.hasUnderMessageId {
    "unpin_positioned"
  } else if !input.silentPending {
    "queue_tail_scroll"
  } else {
    "silent"
  }
  {
    canDeliver: true,
    scrollMode,
    seedAttachmentMedia: input.attachmentCount > 0 && input.hasUserId,
    registerEmbedOutbox: input.isExtensionCompanion &&
      input.attachmentCount == 0 &&
      input.uploadCount == 0,
    broadcastUpsert: !input.silentPending,
  }
}

///|
pub(all) struct MbtOutgoingWatermarkInput {
  currentMessageCount : Double
  currentHistoryHeadSequence : Double
  confirmedSequence : Double
}

///|
pub(all) struct MbtOutgoingWatermarkResult {
  nextMessageCount : Double
  nextHistoryHeadSequence : Double
}

///|
#export_name("ssAdvanceChannelWatermark")
pub fn ss_advance_channel_watermark(
  input : MbtOutgoingWatermarkInput,
) -> MbtOutgoingWatermarkResult {
  {
    nextMessageCount: max_double(input.currentMessageCount, input.confirmedSequence),
    nextHistoryHeadSequence: max_double(
      input.currentHistoryHeadSequence,
      input.confirmedSequence,
    ),
  }
}

///|
pub(all) struct MbtConnectorResultChannelCandidate {
  id : String
  isThread : Bool
}

///|
#export_name("ssSelectConnectorResultChannelIndex")
pub fn ss_select_connector_result_channel_index(
  candidates : FixedArray[MbtConnectorResultChannelCandidate],
) -> Int {
  if candidates.length() == 0 {
    return -1
  }
  for i = 0; i < candidates.length(); i = i + 1 {
    if candidates[i].isThread {
      return i
    }
  }
  0
}

///|
pub(all) struct MbtOutgoingSendFailureInput {
  silentPending : Bool
  stillInOutgoing : Bool
  isDeadlineError : Bool
  isSentUploadFailed : Bool
  isApiError : Bool
  apiErrorStatus : Int
  isExtensionCompanion : Bool
}

///|
pub(all) struct MbtOutgoingSendFailurePlan {
  shouldHandle : Bool
  /// "unconfirmed" | "failed"
  failedStatus : String
  /// "deadline" | "upload" | "generic"
  errorSource : String
  ackEmbedOutbox : Bool
  reconcileUnconfirmed : Bool
  setHistoryError : Bool
  refreshSpaceAllowance : Bool
  clearEmbedPageThread : Bool
}

///|
#export_name("ssPlanOutgoingSendFailure")
pub fn ss_plan_outgoing_send_failure(
  input : MbtOutgoingSendFailureInput,
) -> MbtOutgoingSendFailurePlan {
  if !input.silentPending && !input.stillInOutgoing {
    return {
      shouldHandle: false,
      failedStatus: "failed",
      errorSource: "generic",
      ackEmbedOutbox: false,
      reconcileUnconfirmed: false,
      setHistoryError: false,
      refreshSpaceAllowance: false,
      clearEmbedPageThread: false,
    }
  }
  let permanentRefusal = is_permanent_http_outbox_refusal(
    input.isApiError,
    input.apiErrorStatus,
  )
  let errorSource = if input.isDeadlineError {
    "deadline"
  } else if input.isSentUploadFailed {
    "upload"
  } else {
    "generic"
  }
  let failedStatus = if input.isDeadlineError { "unconfirmed" } else { "failed" }
  {
    shouldHandle: true,
    failedStatus,
    errorSource,
    ackEmbedOutbox: permanentRefusal,
    reconcileUnconfirmed: input.isDeadlineError,
    setHistoryError: !input.isDeadlineError,
    refreshSpaceAllowance: !input.isDeadlineError,
    clearEmbedPageThread: !input.isDeadlineError &&
      input.isExtensionCompanion &&
      input.isApiError &&
      input.apiErrorStatus == 404,
  }
}

///|
pub(all) struct MbtResolveUnsentInput {
  foundOutgoing : Bool
  outgoingStatus : String
  /// "discard" | "retry"
  action : String
  hasChannel : Bool
  hasToken : Bool
  isExtensionCompanion : Bool
  attachmentCount : Int
  uploadCount : Int
}

///|
pub(all) struct MbtResolveUnsentPlan {
  /// "ignore" | "discard" | "retry"
  mode : String
  registerEmbedOutbox : Bool
}

///|
#export_name("ssPlanResolveUnsentMessage")
pub fn ss_plan_resolve_unsent_message(
  input : MbtResolveUnsentInput,
) -> MbtResolveUnsentPlan {
  if !input.foundOutgoing || input.outgoingStatus == "pending" {
    return { mode: "ignore", registerEmbedOutbox: false }
  }
  if input.action == "discard" {
    return { mode: "discard", registerEmbedOutbox: false }
  }
  if !input.hasChannel || !input.hasToken {
    return { mode: "ignore", registerEmbedOutbox: false }
  }
  {
    mode: "retry",
    registerEmbedOutbox: input.isExtensionCompanion &&
      input.attachmentCount == 0 &&
      input.uploadCount == 0,
  }
}

///|
pub(all) struct MbtExtensionPendingCheckInput {
  inOutgoing : Bool
  inOutboundClientIds : Bool
  inHistoryBook : Bool
}

///|
#export_name("ssShouldStageExtensionPendingMessage")
pub fn ss_should_stage_extension_pending_message(
  input : MbtExtensionPendingCheckInput,
) -> Bool {
  !input.inOutgoing && !input.inOutboundClientIds && !input.inHistoryBook
}

///|
pub(all) struct MbtAttachmentIdentity {
  id : String
  contentHash : String?
}

///|
#export_name("ssFilterNewEditAttachments")
pub fn ss_filter_new_edit_attachments(
  candidates : FixedArray[MbtAttachmentIdentity],
  existing : FixedArray[MbtAttachmentIdentity],
) -> FixedArray[Int] {
  let keptIndices : Array[Int] = []
  let seenIds : Array[String] = []
  for i = 0; i < candidates.length(); i = i + 1 {
    let c = candidates[i]
    if buf_contains_str(seenIds, c.id) {
      continue
    }
    let mut existsInExisting = false
    for j = 0; j < existing.length(); j = j + 1 {
      let e = existing[j]
      let hashMatch = match (c.contentHash, e.contentHash) {
        (Some(ch), Some(eh)) => ch.length() > 0 && ch == eh
        _ => false
      }
      if e.id == c.id || hashMatch {
        existsInExisting = true
        break
      }
    }
    if !existsInExisting {
      seenIds.push(c.id)
      keptIndices.push(i)
    }
  }
  to_fixed_int_array(keptIndices)
}

///|
pub(all) struct MbtAttachmentRefResolveInput {
  refStr : String
  attachmentIds : FixedArray[String]
}

///|
pub(all) struct MbtAttachmentRefResolveResult {
  /// "index" | "preserve_index" | "not_found"
  kind : String
  /// 0-based index into attachmentIds when kind == "index", or 1-based slot when kind == "preserve_index"
  index : Int
}

///|
#export_name("ssResolveEditAttachmentRef")
pub fn ss_resolve_edit_attachment_ref(
  input : MbtAttachmentRefResolveInput,
) -> MbtAttachmentRefResolveResult {
  let num = parse_positive_int_strict(input.refStr)
  if num > 0 {
    if input.attachmentIds.length() == 0 {
      return { kind: "preserve_index", index: num }
    }
    if num <= input.attachmentIds.length() {
      return { kind: "index", index: num - 1 }
    }
    return { kind: "not_found", index: -1 }
  }
  for i = 0; i < input.attachmentIds.length(); i = i + 1 {
    if input.attachmentIds[i] == input.refStr {
      return { kind: "index", index: i }
    }
  }
  { kind: "not_found", index: -1 }
}

///|
pub(all) struct MbtEditMessagePlanInput {
  hasPrior : Bool
  priorStatus : String
  priorFailure : String
  priorBody : String
  priorBaseBody : String
  hasPreviousHeld : Bool
  previousHeldBody : String
  previousHeldRecalledOrDeleted : Bool
  hasOptionBaseBody : Bool
  optionBaseBody : String
  messageBody : String
  normalizedBody : String
  sameRecoveryOpIds : Bool
  attachmentsOnly : Bool
  newAttachmentCount : Int
  hasChannel : Bool
  hasUserId : Bool
}

///|
pub(all) struct MbtEditMessagePlan {
  hasBaseBody : Bool
  baseBody : String
  reusePriorCommandId : Bool
  shouldPublish : Bool
  shouldSeedMedia : Bool
  shouldCommitAttachments : Bool
  isAttachmentsOnly : Bool
}

///|
#export_name("ssPlanEditMessage")
pub fn ss_plan_edit_message(input : MbtEditMessagePlanInput) -> MbtEditMessagePlan {
  let mut hasBaseBody = false
  let mut baseBody = ""
  if input.hasPrior &&
    input.hasPreviousHeld &&
    input.priorBaseBody != input.previousHeldBody {
    hasBaseBody = true
    baseBody = input.previousHeldBody
  } else if input.hasPrior {
    hasBaseBody = true
    baseBody = input.priorBaseBody
  } else if input.hasOptionBaseBody {
    hasBaseBody = true
    baseBody = input.optionBaseBody
  } else if input.hasPreviousHeld {
    hasBaseBody = true
    baseBody = input.previousHeldBody
  }

  let reusePriorCommandId = input.hasPrior &&
    input.priorStatus == "failed" &&
    input.priorFailure == "temporary" &&
    input.priorBody == input.normalizedBody &&
    hasBaseBody &&
    input.priorBaseBody == baseBody &&
    input.sameRecoveryOpIds

  let shouldPublish = !input.attachmentsOnly &&
    !input.previousHeldRecalledOrDeleted
  let shouldSeedMedia = input.newAttachmentCount > 0 && input.hasUserId
  let shouldCommitAttachments = input.newAttachmentCount > 0 && input.hasChannel

  {
    hasBaseBody,
    baseBody,
    reusePriorCommandId,
    shouldPublish,
    shouldSeedMedia,
    shouldCommitAttachments,
    isAttachmentsOnly: input.attachmentsOnly,
  }
}

///|
pub(all) struct MbtReconcileAttachmentItem {
  id : String
  contentHash : String?
  hasVersion : Bool
  version : Double
}

///|
pub(all) struct MbtCommittedAttachmentRef {
  attachmentId : String
  contentHash : String?
}

///|
pub(all) struct MbtReconciledAttachmentMeta {
  nextId : String
  nextVersion : Double
}

///|
#export_name("ssReconcileCommittedAttachments")
pub fn ss_reconcile_committed_attachments(
  items : FixedArray[MbtReconcileAttachmentItem],
  committed : FixedArray[MbtCommittedAttachmentRef],
) -> FixedArray[MbtReconciledAttachmentMeta] {
  FixedArray::makei(items.length(), fn(i) {
    let item = items[i]
    let mut nextId = item.id
    for j = 0; j < committed.length(); j = j + 1 {
      let c = committed[j]
      let hashMatch = match (item.contentHash, c.contentHash) {
        (Some(ih), Some(ch)) => ih.length() > 0 && ih == ch
        _ => false
      }
      if c.attachmentId == item.id || hashMatch {
        nextId = c.attachmentId
        break
      }
    }
    let nextVersion = if item.hasVersion &&
      is_safe_nonneg_int_double(item.version) &&
      item.version >= 1.0 {
      item.version
    } else {
      1.0
    }
    { nextId, nextVersion }
  })
}

///|
pub(all) struct MbtChangeMessageGuardInput {
  hasToken : Bool
  hasTargetChannelId : Bool
  hasMessageId : Bool
  isEvent : Bool
  targetIsSelected : Bool
  canUseSelectedChannel : Bool
}

///|
#export_name("ssCanChangeMessage")
pub fn ss_can_change_message(input : MbtChangeMessageGuardInput) -> Bool {
  input.hasToken &&
  input.hasTargetChannelId &&
  input.hasMessageId &&
  !input.isEvent &&
  (!input.targetIsSelected || input.canUseSelectedChannel)
}

///|
pub(all) struct MbtQuestionnairePatchCheckInput {
  hasHeld : Bool
  heldRecalled : Bool
  heldHasQuestionnaireState : Bool
}

///|
#export_name("ssShouldOptimisticallyPatchQuestionnaire")
pub fn ss_should_optimistically_patch_questionnaire(
  input : MbtQuestionnairePatchCheckInput,
) -> Bool {
  input.hasHeld && !input.heldRecalled && !input.heldHasQuestionnaireState
}

///|
#export_name("ssIsPermanentOutboxRefusal")
pub fn ss_is_permanent_outbox_refusal(isApiError : Bool, status : Int) -> Bool {
  is_permanent_http_outbox_refusal(isApiError, status)
}

///|
#export_name("ssShouldRunEditPictureNormalization")
pub fn ss_should_run_edit_picture_normalization(
  newAttachmentCount : Int,
  body : String,
) -> Bool {
  newAttachmentCount > 0 || str_index_of(body, "](attachment:", 0) >= 0
}
