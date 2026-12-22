// Generated from apps/web/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
var $reinterpret_view = new DataView(new ArrayBuffer(8));
function $i64_reinterpret_f64(a) {
  $reinterpret_view.setBigUint64(0, BigInt.asUintN(64, a), false);
  return $reinterpret_view.getFloat64(0, false);
}
function _M0TP37xmatrix8web__mbt22cache__history__models21MbtShowRecentDiffPlan(param0, param1) {
  this.action = param0;
  this.pendingScrollAction = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models19MbtPhoneSummaryPlan(param0, param1, param2) {
  this.source = param0;
  this.topCallIndex = param1;
  this.updating = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models26MbtNormalizedSystemMachine(param0, param1, param2, param3) {
  this.online = param0;
  this.stalled = param1;
  this.working = param2;
  this.includeLoadAlert = param3;
}
function _M0TP37xmatrix8web__mbt22cache__history__models18MbtOptionalSafeInt(param0, param1) {
  this.valid = param0;
  this.value = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models16MbtApplyPagePlan(param0, param1, param2, param3) {
  this.action = param0;
  this.replaceThrough = param1;
  this.hasResolvedHeadSeq = param2;
  this.resolvedHeadSeq = param3;
}
function _M0TP37xmatrix8web__mbt22cache__history__models19MbtSocketUpdatePlan(param0, param1, param2) {
  this.apply = param0;
  this.advanceRev = param1;
  this.nextRev = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models17MbtInvalidatePlan(param0, param1, param2, param3) {
  this.apply = param0;
  this.useRemaining = param1;
  this.hasPendingRev = param2;
  this.pendingRev = param3;
}
function _M0TP37xmatrix8web__mbt22cache__history__models23MbtOrderWatermarkResult(param0, param1) {
  this.usePrior = param0;
  this.bestIndex = param1;
}
function _M0TPC16string10StringView(param0, param1, param2) {
  this.str = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models15MbtNavEntryMeta(param0, param1) {
  this.title = param0;
  this.kind = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models23MbtNavScrollRestoreTick(param0, param1) {
  this.action = param0;
  this.scrollTop = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models17MbtSettleTickPlan(param0, param1) {
  this.action = param0;
  this.delayMs = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models19MbtParsedPageRevKey(param0, param1, param2) {
  this.valid = param0;
  this.pageId = param1;
  this.revision = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models20MbtEditedHistoryPlan(param0, param1, param2) {
  this.apply = param0;
  this.isMove = param1;
  this.previousBodyChoice = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models22MbtBoundedReasonResult(param0, param1, param2) {
  this.valid = param0;
  this.hasReason = param1;
  this.reason = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models22MbtTraceEnvelopeResult(param0, param1, param2) {
  this.valid = param0;
  this.errorMessage = param1;
  this.normalizedComplete = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models18MbtTraceStatusCopy(param0, param1) {
  this.title = param0;
  this.detail = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models19MbtHeldTraceFailure(param0, param1, param2) {
  this.hold = param0;
  this.complete = param1;
  this.staleSince = param2;
}
function $oob() {
  throw new Error("Index out of bounds");
}
class $PanicError extends Error {}
function $panic(message) {
  throw new $PanicError(message);
}
function _M0TPB13StringBuilder(param0) {
  this.val = param0;
}
var _M0FPB12random__seed = () => {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj != null && typeof cryptoObj.getRandomValues === "function") {
    try {
      const array = new Uint32Array(1);
      cryptoObj.getRandomValues(array);
      return array[0] | 0; // Convert to signed 32
    } catch (_) {
      // The host refuses Web Crypto here, e.g. Workers at module load
    }
  }
  return Math.floor(Math.random() * 0x100000000) | 0; // Fallback to Math.random
};
var _M0FPB19int__to__string__js = (x, radix) => {
  return x.toString(radix);
};
var _M0FPB21int64__to__string__js = (num, radix) => BigInt.asIntN(64, num).toString(radix);
function $make_array_len_and_init(a, b) {
  const arr = new Array(a);
  arr.fill(b);
  return arr;
}
var _M0FPB13js__index__of = (s, start, end, p) => {
  if (end - start < p.length) return -1;
  if (end === s.length) return s.indexOf(p, start);
  const i = s.substring(start, end).indexOf(p);
  return i < 0 ? i : start + i;
};
var _M0FPB13js__substring = (s, start, end) => start === 0 && end === s.length ? s : s.substring(start, end);
var _M0FPB22js__code__unit__string = (c) => String.fromCharCode(c);
function $compare_int(a, b) {
  return (a >= b) - (a <= b);
}
function _M0TPB3MapGssE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB3MapGiiE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB3MapGsiE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB3MapGsdE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB3MapGsbE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB5EntryGssE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGiiE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsiE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsdE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsbE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0DTPC16option6OptionGdE4None() {}
_M0DTPC16option6OptionGdE4None.prototype.$tag = 0;
var _M0DTPC16option6OptionGdE4None__ = new _M0DTPC16option6OptionGdE4None();
function _M0DTPC16option6OptionGdE4Some(param0) {
  this._0 = param0;
}
_M0DTPC16option6OptionGdE4Some.prototype.$tag = 1;
function _M0TP37xmatrix8web__mbt22cache__history__models18MbtMobileBackState(param0, param1, param2, param3, param4) {
  this.conversationOverPage = param0;
  this.pageOpen = param1;
  this.composingOpen = param2;
  this.conversationOpen = param3;
  this.showBack = param4;
}
function _M0TP37xmatrix8web__mbt22cache__history__models15MbtAppRouteInfo(param0, param1, param2, param3, param4) {
  this.spaceKey = param0;
  this.channelKey = param1;
  this.legacyChannelId = param2;
  this.conversationKey = param3;
  this.view = param4;
}
function _M0TPB5ArrayGsE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntry(param0, param1, param2, param3, param4, param5) {
  this.id = param0;
  this.path = param1;
  this.title = param2;
  this.kind = param3;
  this.hasScrollTop = param4;
  this.scrollTop = param5;
}
function _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryState(param0, param1, param2) {
  this.entries = param0;
  this.index = param1;
  this.nextId = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models16MbtNavPushResult(param0, param1, param2, param3) {
  this.state = param0;
  this.entry = param1;
  this.pushed = param2;
  this.changed = param3;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntryE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models19MbtNavReplaceResult(param0, param1, param2) {
  this.state = param0;
  this.entry = param1;
  this.changed = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(param0, param1) {
  this.state = param0;
  this.changed = param1;
}
function _M0TPB5ArrayGkE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models23MbtPlaceholderSelection(param0, param1) {
  this.selectedIds = param0;
  this.sameSummonsIds = param1;
}
function _M0TPB9ArrayViewGsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB8MutLocalGiE(param0) {
  this.val = param0;
}
function _M0TP37xmatrix8web__mbt22cache__history__models19MbtVisibleRowScopes(param0, param1) {
  this.invocationIds = param0;
  this.agentIds = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models23MbtFirstItemIndexResult(param0, param1) {
  this.prependedCount = param0;
  this.nextFirstItemIndex = param1;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUiiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUssEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models13MbtRowKeyPairE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models13MbtRowKeyPair(param0, param1) {
  this.key = param0;
  this.value = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models22MbtStableRowKeysResult(param0, param1) {
  this.rowKeys = param0;
  this.nextByMember = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models13MbtRowKeyPairE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsdEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models19MbtChannelHighWaterE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models19MbtChannelHighWater(param0, param1) {
  this.channelId = param0;
  this.sequence = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models19MbtChannelHighWaterE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models18MbtAnchorSelection(param0, param1, param2, param3, param4, param5, param6) {
  this.rowId = param0;
  this.offset = param1;
  this.heldViewportDocTop = param2;
  this.heldScrollTop = param3;
  this.hasBackup = param4;
  this.backupRowId = param5;
  this.backupHeldViewportDocTop = param6;
}
function _M0TP37xmatrix8web__mbt22cache__history__models21MbtScrollDeltaOutcome(param0, param1, param2) {
  this.applied = param0;
  this.clamped = param1;
  this.hitBound = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models20MbtBottomClampResult(param0, param1, param2, param3, param4, param5) {
  this.credited = param0;
  this.clampedDelta = param1;
  this.nextHeldScrollTop = param2;
  this.nextHeldViewportDocTop = param3;
  this.nextScrollDelta = param4;
  this.nextLayoutDelta = param5;
}
function _M0TP37xmatrix8web__mbt22cache__history__models24MbtLayoutCorrectionState(param0, param1, param2, param3, param4) {
  this.nextPrependCorrected = param0;
  this.clearUncorrected = param1;
  this.advanceByApplied = param2;
  this.nextHeldScrollTop = param3;
  this.nextHeldViewportDocTop = param4;
}
function _M0TP37xmatrix8web__mbt22cache__history__models20MbtHeaderShiftResult(param0, param1) {
  this.viewportShift = param0;
  this.shouldApply = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models16MbtUserInputPlan(param0, param1, param2, param3, param4, param5) {
  this.ignore = param0;
  this.nextPointerHeld = param1;
  this.nextTouchHeld = param2;
  this.nextIosInputUntil = param3;
  this.shouldReleasePrepend = param4;
  this.markPrependInput = param5;
}
function _M0TP37xmatrix8web__mbt22cache__history__models19MbtHoldLayoutResult(param0, param1) {
  this.layoutDelta = param0;
  this.shouldApply = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models19MbtDiffScrollTarget(param0, param1, param2) {
  this.useDirectScrollTop = param0;
  this.shouldAssign = param1;
  this.nextScrollTop = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models23MbtTextblockDiffSegmentE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models23MbtTextblockDiffSegment(param0, param1, param2, param3) {
  this.start = param0;
  this.end = param1;
  this.isAdded = param2;
  this.diffIndex = param3;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models23MbtTextblockDiffSegmentE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models21MbtDiffViewUpdatePlan(param0, param1, param2, param3, param4) {
  this.clearScrollState = param0;
  this.scheduleRelay = param1;
  this.scrollAction = param2;
  this.reportSig = param3;
  this.shouldNotify = param4;
}
function _M0TP37xmatrix8web__mbt22cache__history__models15MbtVisibleCount(param0, param1) {
  this.visibleCount = param0;
  this.hiddenCount = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models25MbtExtractedTextEmbedRefs(param0, param1, param2) {
  this.githubKeys = param0;
  this.connectorProviders = param1;
  this.urls = param2;
}
function _M0TPB5ArrayGRPB5ArrayGiEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models20MbtParagraphSlotPlanE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models20MbtParagraphSlotPlan(param0, param1, param2, param3, param4) {
  this.paraIndex = param0;
  this.memoryIndices = param1;
  this.editIndices = param2;
  this.githubIndices = param3;
  this.connectorIndices = param4;
}
function _M0TPB9ArrayViewGiE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models21MbtParagraphEmbedPlan(param0, param1, param2, param3, param4) {
  this.slots = param0;
  this.unplacedMemoryIndices = param1;
  this.unplacedEditIndices = param2;
  this.unplacedGitHubIndices = param3;
  this.unplacedConnectorIndices = param4;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models20MbtParagraphSlotPlanE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models24MbtOpeningFrameVisitNext(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.changed = param0;
  this.channelId = param1;
  this.visitId = param2;
  this.wasProvisional = param3;
  this.hasHead = param4;
  this.headSequence = param5;
  this.hasRev = param6;
  this.contentRevision = param7;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models17MbtMergeKeyedItemE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models17MbtMergeKeyedItem(param0, param1) {
  this.fromNext = param0;
  this.index = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models17MbtMergeKeyedItemE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models22MbtBundledLaunchesPlan(param0, param1) {
  this.canMergeExisting = param0;
  this.mergedSourceIds = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models27MbtBundledPageEditsSeedPlan(param0, param1, param2) {
  this.accept = param0;
  this.canMergeExisting = param1;
  this.mergedMessageIds = param2;
}
function $i64_trunc_f64(a) {
  if (Number.isNaN(a)) return 0n;
  if (a >= 9223372036854775807) return 9223372036854775807n;
  if (a <= -9223372036854775808) return 9223372036854775808n;
  return BigInt.asUintN(64, BigInt(Math.trunc(a)));
}
function _M0TP37xmatrix8web__mbt22cache__history__models23MbtPageEditsQueryAction(param0, param1) {
  this.action = param0;
  this.requestedIds = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models27MbtReadBundledPageEditsPlan(param0, param1) {
  this.hit = param0;
  this.matchingEditIndices = param1;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models13MbtPageRevRefE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models13MbtPageRevRef(param0, param1) {
  this.pageId = param0;
  this.revision = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models13MbtPageRevRefE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models26MbtPersistedBundleRefsPlan(param0, param1, param2) {
  this.summaryPageIds = param0;
  this.docPageIds = param1;
  this.revRefs = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models26MbtDiskBundleAdmissionPlan(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.admitAny = param0;
  this.includeLinkedPages = param1;
  this.includeMemoryCursorTrail = param2;
  this.includePageSummaries = param3;
  this.includeEvaluationTraces = param4;
  this.includePageEdits = param5;
  this.includeAgentLaunches = param6;
  this.includePageDocuments = param7;
  this.includePageRevisions = param8;
}
function _M0TP37xmatrix8web__mbt22cache__history__models24MbtHistoryBookCommitPlan(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12) {
  this.rejectedByFloor = param0;
  this.unchanged = param1;
  this.nextHasOlder = param2;
  this.nextHasRev = param3;
  this.nextRev = param4;
  this.nextHasPending = param5;
  this.nextPending = param6;
  this.nextHasHeadSeq = param7;
  this.nextHeadSeq = param8;
  this.nextOlderUnverified = param9;
  this.nextProvisional = param10;
  this.nextHasProvRev = param11;
  this.nextProvRev = param12;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelAction(param0, param1) {
  this.index = param0;
  this.needsTrim = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models20MbtHeldJudgmentsPlan(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11) {
  this.action = param0;
  this.copyNewerContent = param1;
  this.copyHeldPlacement = param2;
  this.fillPosition = param3;
  this.fillParent = param4;
  this.fillAfter = param5;
  this.mergeCommandResult = param6;
  this.keepQuestionnaireState = param7;
  this.keepAnnotations = param8;
  this.keepCommandResult = param9;
  this.keepAttachments = param10;
  this.keepPreviousBody = param11;
}
function _M0TP37xmatrix8web__mbt22cache__history__models20MbtCatalogLeasesPlan(param0, param1, param2, param3) {
  this.unchanged = param0;
  this.key = param1;
  this.entries = param2;
  this.nextSerial = param3;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models20MbtCatalogLeaseEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models20MbtCatalogLeaseEntry(param0, param1, param2) {
  this.spaceId = param0;
  this.leaseId = param1;
  this.reused = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models20MbtCatalogLeaseEntryE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models22MbtCatalogChangeDetailE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models22MbtCatalogChangeDetailE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models22MbtObserveRevisionPlan(param0, param1, param2) {
  this.action = param0;
  this.nextWatermark = param1;
  this.updateStaleRefetch = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntry(param0, param1, param2, param3, param4) {
  this.channelId = param0;
  this.fromFallback = param1;
  this.fallbackIndex = param2;
  this.nextOwnActivityAt = param3;
  this.updatedActivity = param4;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models25MbtCatalogMessageMovePlan(param0, param1) {
  this.moves = param0;
  this.lacking = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGAsE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGAsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt22cache__history__models20MbtCommitResolvePlan(param0, param1) {
  this.useHeld = param0;
  this.evictOldest = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models22MbtLiveSyncDelayResult(param0, param1) {
  this.nextFailures = param0;
  this.delayMs = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models19MbtTraceRequestPlan(param0, param1) {
  this.instanceIds = param0;
  this.omittedCount = param1;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models17MbtMergedEventRefE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models17MbtMergedEventRef(param0, param1) {
  this.responseIndex = param0;
  this.eventIndex = param1;
}
function _M0TP37xmatrix8web__mbt22cache__history__models18MbtMergedTracePlan(param0, param1) {
  this.complete = param0;
  this.eventRefs = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models17MbtMergedEventRefE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0FP37xmatrix8web__mbt22cache__history__models22diff__block__bar__base = "relative after:content-[''] after:pointer-events-none after:absolute after:top-[0.15em] after:bottom-[0.15em] after:-left-[14px] after:w-[3px] after:rounded-[3px]";
var _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1711 = "Agents";
var _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1712 = "Flow";
var _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1713 = "Memory";
var _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1714 = "Machines";
var _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1715 = "This Machine";
var _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1716 = "App";
var _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1717 = "Import";
var _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1718 = "Activity";
var _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1719 = "Team";
var _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1720 = "Profile";
var _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1721 = "Settings";
var _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1722 = "Platform admin";
var _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1723 = "More";
var _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__directionN6constrS1862 = "back";
var _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__directionN6constrS1863 = "forward";
var _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__directionN6constrS1864 = "back";
var _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__directionN6constrS1865 = "forward";
var _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__directionN6constrS1866 = "back";
var _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__directionN6constrS1867 = "forward";
var _M0FP37xmatrix8web__mbt22cache__history__models29prd__plan__show__recent__diffN6recordS2395 = new _M0TP37xmatrix8web__mbt22cache__history__models21MbtShowRecentDiffPlan("set_current", "keep");
var _M0FP37xmatrix8web__mbt22cache__history__models29prd__plan__show__recent__diffN6recordS2396 = new _M0TP37xmatrix8web__mbt22cache__history__models21MbtShowRecentDiffPlan("noop", "keep");
var _M0FP37xmatrix8web__mbt22cache__history__models25pom__plan__phone__summaryN6recordS2415 = new _M0TP37xmatrix8web__mbt22cache__history__models19MbtPhoneSummaryPlan("live", -1, false);
var _M0FP37xmatrix8web__mbt22cache__history__models25pom__plan__phone__summaryN6recordS2416 = new _M0TP37xmatrix8web__mbt22cache__history__models19MbtPhoneSummaryPlan("none", -1, false);
var _M0FP37xmatrix8web__mbt22cache__history__models31pom__normalize__system__machineN6recordS2424 = new _M0TP37xmatrix8web__mbt22cache__history__models26MbtNormalizedSystemMachine(false, false, 0, false);
var _M0FP37xmatrix8web__mbt22cache__history__models29chb__history__revision__floorN6recordS2996 = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtOptionalSafeInt(false, 0);
var _M0FP37xmatrix8web__mbt22cache__history__models22chb__plan__apply__pageN6recordS3052 = new _M0TP37xmatrix8web__mbt22cache__history__models16MbtApplyPagePlan("ignore", 0, false, 0);
var _M0FP37xmatrix8web__mbt22cache__history__models25chb__plan__socket__updateN6recordS3080 = new _M0TP37xmatrix8web__mbt22cache__history__models19MbtSocketUpdatePlan(false, false, 0);
var _M0FP37xmatrix8web__mbt22cache__history__models25chb__plan__socket__updateN6recordS3081 = new _M0TP37xmatrix8web__mbt22cache__history__models19MbtSocketUpdatePlan(false, false, 0);
var _M0FP37xmatrix8web__mbt22cache__history__models25chb__plan__socket__updateN6recordS3082 = new _M0TP37xmatrix8web__mbt22cache__history__models19MbtSocketUpdatePlan(false, false, 0);
var _M0FP37xmatrix8web__mbt22cache__history__models21chb__plan__invalidateN6recordS3095 = new _M0TP37xmatrix8web__mbt22cache__history__models17MbtInvalidatePlan(false, false, false, 0);
var _M0FP37xmatrix8web__mbt22cache__history__models21chb__plan__invalidateN6recordS3096 = new _M0TP37xmatrix8web__mbt22cache__history__models17MbtInvalidatePlan(false, false, false, 0);
var _M0FP37xmatrix8web__mbt22cache__history__models36atod__pick__newest__order__watermarkN6recordS3588 = new _M0TP37xmatrix8web__mbt22cache__history__models23MbtOrderWatermarkResult(false, -1);
var _M0FP37xmatrix8web__mbt22cache__history__models30wsn__view__for__route__segmentN6constrS1656 = "pages";
var _M0FP37xmatrix8web__mbt22cache__history__models30wsn__view__for__route__segmentN6constrS1657 = "messages";
var _M0FP37xmatrix8web__mbt22cache__history__models30wsn__view__for__route__segmentN6constrS1658 = "agents";
var _M0MPC16string10StringView4findN6constrS756 = 0;
var _M0FP37xmatrix8web__mbt22cache__history__models30wsn__plan__browser__path__pushN6recordS1702 = new _M0TPC16string10StringView("#", 0, 1);
var _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__metaN6recordS1751 = new _M0TP37xmatrix8web__mbt22cache__history__models15MbtNavEntryMeta("Workspace", "view");
var _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__metaN6recordS1752 = new _M0TP37xmatrix8web__mbt22cache__history__models15MbtNavEntryMeta("Flow", "flow");
var _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__metaN6recordS1753 = new _M0TP37xmatrix8web__mbt22cache__history__models15MbtNavEntryMeta("Flow", "view");
var _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__metaN6recordS1754 = new _M0TP37xmatrix8web__mbt22cache__history__models15MbtNavEntryMeta("Overview", "overview");
var _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__metaN6recordS1755 = new _M0TP37xmatrix8web__mbt22cache__history__models15MbtNavEntryMeta("Memory", "page");
var _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__metaN6recordS1756 = new _M0TP37xmatrix8web__mbt22cache__history__models15MbtNavEntryMeta("Flow", "view");
var _M0FP37xmatrix8web__mbt22cache__history__models32wnh__plan__scroll__restore__tickN6recordS1895 = new _M0TP37xmatrix8web__mbt22cache__history__models23MbtNavScrollRestoreTick("abort", 0);
var _M0FP37xmatrix8web__mbt22cache__history__models32wnh__plan__scroll__restore__tickN6recordS1896 = new _M0TP37xmatrix8web__mbt22cache__history__models23MbtNavScrollRestoreTick("continue", 0);
var _M0FP37xmatrix8web__mbt22cache__history__models17int64__to__base36N6digitsS1935 = "0123456789abcdefghijklmnopqrstuvwxyz";
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FP37xmatrix8web__mbt22cache__history__models23tra__plan__settle__tickN6recordS2275 = new _M0TP37xmatrix8web__mbt22cache__history__models17MbtSettleTickPlan("paint_then_reschedule", 0);
var _M0FP37xmatrix8web__mbt22cache__history__models23tra__plan__settle__tickN6recordS2276 = new _M0TP37xmatrix8web__mbt22cache__history__models17MbtSettleTickPlan("release", 0);
var _M0FP37xmatrix8web__mbt22cache__history__models34fie__parse__connector__embed__hrefN6recordS2471 = new _M0TPC16string10StringView("xmatrix:connector/", 0, 18);
var _M0FP37xmatrix8web__mbt22cache__history__models26fie__normalize__embed__urlN6recordS2477 = new _M0TPC16string10StringView(":443", 0, 4);
var _M0FP37xmatrix8web__mbt22cache__history__models26fie__normalize__embed__urlN6recordS2478 = new _M0TPC16string10StringView(":80", 0, 3);
var _M0FP37xmatrix8web__mbt22cache__history__models34cobc__normalize__content__revisionN6recordS2772 = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtOptionalSafeInt(false, 0);
var _M0FP37xmatrix8web__mbt22cache__history__models32cobc__parse__page__revision__keyN6recordS2775 = new _M0TP37xmatrix8web__mbt22cache__history__models19MbtParsedPageRevKey(false, "", 0);
var _M0FP37xmatrix8web__mbt22cache__history__models38cobc__plan__page__edits__query__actionN6recordS2844 = new _M0TPC16string10StringView("rev:", 0, 4);
var _M0FP37xmatrix8web__mbt22cache__history__models46ch__resolve__incremental__catch__up__watermarkN6recordS3207 = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtOptionalSafeInt(false, 0);
var _M0FP37xmatrix8web__mbt22cache__history__models46ch__resolve__incremental__catch__up__watermarkN6recordS3208 = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtOptionalSafeInt(false, 0);
var _M0FP37xmatrix8web__mbt22cache__history__models34ch__plan__edited__history__messageN6recordS3219 = new _M0TP37xmatrix8web__mbt22cache__history__models20MbtEditedHistoryPlan(false, false, "none");
var _M0FP37xmatrix8web__mbt22cache__history__models21atod__bounded__reasonN6recordS3456 = new _M0TP37xmatrix8web__mbt22cache__history__models22MbtBoundedReasonResult(true, false, "");
var _M0FP37xmatrix8web__mbt22cache__history__models21atod__bounded__reasonN6recordS3457 = new _M0TP37xmatrix8web__mbt22cache__history__models22MbtBoundedReasonResult(false, false, "");
var _M0FP37xmatrix8web__mbt22cache__history__models21atod__bounded__reasonN6recordS3458 = new _M0TP37xmatrix8web__mbt22cache__history__models22MbtBoundedReasonResult(false, false, "");
var _M0FP37xmatrix8web__mbt22cache__history__models33atod__validate__bootstrap__configN6constrS3476 = "Agent trace event limit is invalid";
var _M0FP37xmatrix8web__mbt22cache__history__models33atod__validate__bootstrap__configN6constrS3477 = "Agent trace event limit is invalid";
var _M0FP37xmatrix8web__mbt22cache__history__models33atod__validate__bootstrap__configN6constrS3478 = "Agent trace request concurrency is invalid";
var _M0FP37xmatrix8web__mbt22cache__history__models33atod__validate__bootstrap__configN6constrS3479 = "Agent trace request timeout is invalid";
var _M0FP37xmatrix8web__mbt22cache__history__models33atod__validate__bootstrap__configN6constrS3480 = "Agent trace wait is invalid";
var _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3486 = new _M0TP37xmatrix8web__mbt22cache__history__models22MbtTraceEnvelopeResult(false, "Agent trace instance id is invalid", false);
var _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3487 = new _M0TP37xmatrix8web__mbt22cache__history__models22MbtTraceEnvelopeResult(false, "Agent trace event limit is invalid", false);
var _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3488 = new _M0TP37xmatrix8web__mbt22cache__history__models22MbtTraceEnvelopeResult(false, "Agent host trace response is invalid", false);
var _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3489 = new _M0TP37xmatrix8web__mbt22cache__history__models22MbtTraceEnvelopeResult(false, "Agent host trace availability is invalid", false);
var _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3490 = new _M0TP37xmatrix8web__mbt22cache__history__models22MbtTraceEnvelopeResult(false, "Agent host trace response is incomplete", false);
var _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3491 = new _M0TP37xmatrix8web__mbt22cache__history__models22MbtTraceEnvelopeResult(false, "Agent host trace reason is invalid", false);
var _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3492 = new _M0TP37xmatrix8web__mbt22cache__history__models22MbtTraceEnvelopeResult(false, "Agent host trace cursor is invalid", false);
var _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3493 = new _M0TP37xmatrix8web__mbt22cache__history__models22MbtTraceEnvelopeResult(false, "Unavailable Agent host trace cannot claim retained history", false);
var _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3494 = new _M0TP37xmatrix8web__mbt22cache__history__models22MbtTraceEnvelopeResult(true, "", false);
var _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3495 = new _M0TP37xmatrix8web__mbt22cache__history__models22MbtTraceEnvelopeResult(false, "Agent host trace response exceeds the requested bound", false);
var _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6recordS3544 = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtTraceStatusCopy("Only recent trace history is available", "The Agent host has no earlier page: older steps fell outside its retention window, or the host predates trace paging (update it with xmatrix update). Live sync continues while this detail stays open.");
var _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6constrS3545 = _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6recordS3544;
var _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6recordS3546 = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtTraceStatusCopy("Local trace retention expired", "This instance no longer retains the requested history. Hub and R2 do not keep a fallback trace copy.");
var _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6constrS3547 = _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6recordS3546;
var _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6recordS3548 = new _M0TPC16string10StringView("timeout", 0, 7);
var _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6recordS3549 = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtTraceStatusCopy("You cannot view this trace", "A trace is visible to the Agent's owner and to people who can read its Channel in the owner's Space. Previously loaded history for this instance was cleared.");
var _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6constrS3550 = _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6recordS3549;
var _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6recordS3551 = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtTraceStatusCopy("Your session expired", "Sign in again to reload this trace. Previously loaded history for this instance was cleared.");
var _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6constrS3552 = _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6recordS3551;
var _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6recordS3553 = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtTraceStatusCopy("Agent host trace request failed", "No history was accepted. Live sync will retry while this detail stays open.");
var _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6constrS3554 = _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6recordS3553;
var _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN19retry__no__fallbackS3555 = "Sync retries while this detail stays open; Hub and R2 provide no fallback history.";
var _M0FP37xmatrix8web__mbt22cache__history__models34atod__hold__read__through__failureN6recordS3565 = new _M0TP37xmatrix8web__mbt22cache__history__models19MbtHeldTraceFailure(false, false, 0);
var _M0FP37xmatrix8web__mbt22cache__history__models34atod__hold__read__through__failureN6recordS3566 = new _M0TP37xmatrix8web__mbt22cache__history__models19MbtHeldTraceFailure(false, false, 0);
var _M0FP37xmatrix8web__mbt22cache__history__models34atod__hold__read__through__failureN6recordS3567 = new _M0TP37xmatrix8web__mbt22cache__history__models19MbtHeldTraceFailure(false, false, 0);
var _M0FP37xmatrix8web__mbt22cache__history__models30atod__older__page__error__copyN6recordS3580 = new _M0TPC16string10StringView("timeout", 0, 7);
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGkEE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = dst_offset + i | 0;
        const _tmp$3 = src_offset + i | 0;
        if (_tmp$2 >>> 0 < dst.length) {
          dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp = len - 1 | 0;
    let _tmp$2 = len > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRPB5ArrayGiEEE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = dst_offset + i | 0;
        const _tmp$3 = src_offset + i | 0;
        if (_tmp$2 >>> 0 < dst.length) {
          dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp = len - 1 | 0;
    let _tmp$2 = len > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = dst_offset + i | 0;
        const _tmp$3 = src_offset + i | 0;
        if (_tmp$2 >>> 0 < dst.length) {
          dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp = len - 1 | 0;
    let _tmp$2 = len > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRPB5ArrayGiEEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGkE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGkEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGkE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGkE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGiE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB13StringBuilder13write__objectGlE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGlE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB13StringBuilder13write__objectGiE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGiE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB13StringBuilder13write__objectGsE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGsE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB13StringBuilder13write__objectGbE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGbE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(src, allocate_len, len, src_offset, dst_offset) {
  let _tmp;
  if (allocate_len >= 0) {
    let _tmp$2;
    if (len >= 0) {
      let _tmp$3;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(src, allocate_len, src_offset, dst_offset, len);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "bounds check failed: allocate_len = ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
    const _p$2 = ", src_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
    const _p$3 = ", dst_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
    const _p$4 = ", len = ";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
    const _p$5 = ", src.length = ";
    _string_builder.val = `${_string_builder.val}${_p$5}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
    return $panic(_string_builder.val);
  }
}
function _M0MPB18UninitializedArray23make__and__blit_2einnerGkE(src, allocate_len, len, src_offset, dst_offset) {
  let _tmp;
  if (allocate_len >= 0) {
    let _tmp$2;
    if (len >= 0) {
      let _tmp$3;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGkE(src, allocate_len, src_offset, dst_offset, len);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "bounds check failed: allocate_len = ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
    const _p$2 = ", src_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
    const _p$3 = ", dst_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
    const _p$4 = ", len = ";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
    const _p$5 = ", src.length = ";
    _string_builder.val = `${_string_builder.val}${_p$5}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
    return $panic(_string_builder.val);
  }
}
function _M0MPB18UninitializedArray23make__and__blit_2einnerGiE(src, allocate_len, len, src_offset, dst_offset) {
  let _tmp;
  if (allocate_len >= 0) {
    let _tmp$2;
    if (len >= 0) {
      let _tmp$3;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGiE(src, allocate_len, src_offset, dst_offset, len);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "bounds check failed: allocate_len = ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
    const _p$2 = ", src_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
    const _p$3 = ", dst_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
    const _p$4 = ", len = ";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
    const _p$5 = ", src.length = ";
    _string_builder.val = `${_string_builder.val}${_p$5}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
    return $panic(_string_builder.val);
  }
}
function _M0MPB13StringBuilder21StringBuilder_2einner(capacity) {
  return capacity >= 0 ? new _M0TPB13StringBuilder("") : $panic("capacity must be non-negative");
}
function _M0IPB13StringBuilderPB6Logger11write__char(self, ch) {
  self.val = `${self.val}${String.fromCodePoint(ch)}`;
}
function _M0IPB13StringBuilderPB6Logger13write__string(self, str) {
  self.val = `${self.val}${str}`;
}
function _M0IP016_24default__implPB2Eq10not__equalGOsE(x, y) {
  return !_M0IPC16option6OptionPB2Eq5equalGsE(x, y);
}
function _M0IP016_24default__implPB7Compare2ltGsE(x, y) {
  return _M0IPC16string6StringPB7Compare7compare(x, y) < 0;
}
function _M0FPB14avalanche__acc(acc) {
  let acc$2 = acc;
  acc$2 = acc$2 ^ (acc$2 >>> 15 | 0);
  acc$2 = Math.imul(acc$2, -2048144777) | 0;
  acc$2 = acc$2 ^ (acc$2 >>> 13 | 0);
  acc$2 = Math.imul(acc$2, -1028477379) | 0;
  acc$2 = acc$2 ^ (acc$2 >>> 16 | 0);
  return acc$2;
}
function _M0FPB13finalize__acc(acc) {
  return _M0FPB14avalanche__acc(acc);
}
function _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE(self, show) {
  show.method_table.method_0(show.self, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE(self, show) {
  show.method_table.method_0(show.self, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPC16string6String21clamped__view_2einner(self, start, end) {
  const len = self.length;
  let lo;
  if (start <= 0) {
    lo = 0;
  } else {
    if (start >= len) {
      lo = len;
    } else {
      let _tmp;
      const _p = self.charCodeAt(start);
      if (_p >= 56320 && _p <= 57343) {
        const _p$2 = self.charCodeAt(start - 1 | 0);
        _tmp = _p$2 >= 55296 && _p$2 <= 56319;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        lo = start + 1 | 0;
      } else {
        lo = start;
      }
    }
  }
  let hi;
  if (end === undefined) {
    hi = len;
  } else {
    const _Some = end;
    const _e = _Some;
    if (_e <= 0) {
      hi = 0;
    } else {
      if (_e >= len) {
        hi = len;
      } else {
        let _tmp;
        const _p = self.charCodeAt(_e);
        if (_p >= 56320 && _p <= 57343) {
          const _p$2 = self.charCodeAt(_e - 1 | 0);
          _tmp = _p$2 >= 55296 && _p$2 <= 56319;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          hi = _e - 1 | 0;
        } else {
          hi = _e;
        }
      }
    }
  }
  return lo >= hi ? new _M0TPC16string10StringView(self, lo, lo) : new _M0TPC16string10StringView(self, lo, hi);
}
function _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE(self, value, start, len) {
  _M0IPB13StringBuilderPB6Logger11write__view(self, _M0MPC16string6String21clamped__view_2einner(value, start, start + len | 0));
}
function _M0IP016_24default__implPB4Show6outputGlE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC15int645Int64PB4Show10to__string(self));
}
function _M0IP016_24default__implPB4Show6outputGiE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC13int3IntPB4Show10to__string(self));
}
function _M0IP016_24default__implPB4Show6outputGsE(self, logger) {
  logger.method_table.method_0(logger.self, self);
}
function _M0IP016_24default__implPB4Show6outputGbE(self, logger) {
  logger.method_table.method_0(logger.self, self ? "true" : "false");
}
function _M0MPC13int3Int18to__string_2einner(self, radix) {
  return _M0FPB19int__to__string__js(self, radix);
}
function _M0MPC15int645Int6418to__string_2einner(self, radix) {
  return _M0FPB21int64__to__string__js(self, radix);
}
function _M0MPC16string10StringView9to__owned(self) {
  return self.str.substring(self.start, self.end);
}
function _M0MPC16string6String20unsafe__range__equal(self, start, other, other_start, len) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (self.charCodeAt(start + i | 0) === other.charCodeAt(other_start + i | 0)) {
      } else {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0IPB13StringBuilderPB6Logger11write__view(self, str) {
  self.val = `${self.val}${_M0MPC16string10StringView9to__owned(str)}`;
}
function _M0FPB19kmp__failure__table(pattern) {
  const m = pattern.end - pattern.start | 0;
  const table = $make_array_len_and_init(m, 0);
  let k = 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < m) {
      const c = pattern.str.charCodeAt(pattern.start + i | 0);
      while (true) {
        if (k > 0 && c !== pattern.str.charCodeAt(pattern.start + k | 0)) {
          const _tmp$2 = k - 1 | 0;
          k = _tmp$2 >>> 0 < table.length ? table[_tmp$2] : $oob();
          continue;
        } else {
          break;
        }
      }
      if (c === pattern.str.charCodeAt(pattern.start + k | 0)) {
        k = k + 1 | 0;
      }
      if (i >>> 0 < table.length) {
        table[i] = k;
      } else {
        $oob();
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return table;
}
function _M0FPB24find__pattern__kmp__from(target, pattern, start) {
  const n = target.end - target.start | 0;
  const m = pattern.end - pattern.start | 0;
  const table = _M0FPB19kmp__failure__table(pattern);
  let k = 0;
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const c = target.str.charCodeAt(target.start + i | 0);
      while (true) {
        if (k > 0 && c !== pattern.str.charCodeAt(pattern.start + k | 0)) {
          const _tmp$2 = k - 1 | 0;
          k = _tmp$2 >>> 0 < table.length ? table[_tmp$2] : $oob();
          continue;
        } else {
          break;
        }
      }
      if (c === pattern.str.charCodeAt(pattern.start + k | 0)) {
        k = k + 1 | 0;
      }
      if (k === m) {
        return (i - m | 0) + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FPB36find__two__anchor__candidate__scalar(data, start, candidate_end, first, last_offset, last) {
  let _tmp = start;
  while (true) {
    const pos = _tmp;
    if (pos < candidate_end) {
      if (data.charCodeAt(pos) === first && data.charCodeAt(pos + last_offset | 0) === last) {
        return pos;
      }
      _tmp = pos + 1 | 0;
      continue;
    } else {
      return -1;
    }
  }
}
function _M0FPB42find__two__anchor__candidate__from__string(data, start, candidate_end, first, last_offset, last) {
  return _M0FPB36find__two__anchor__candidate__scalar(data, start, candidate_end, first, last_offset, last);
}
function _M0FPB21string__ranges__equal(left, left_start, right, right_start, length) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < length) {
      if (left.charCodeAt(left_start + i | 0) !== right.charCodeAt(right_start + i | 0)) {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FPB22find__by__two__anchors(target, pattern) {
  const target_len = target.end - target.start | 0;
  const pattern_len = pattern.end - pattern.start | 0;
  const target_start = target.start;
  const pattern_start = pattern.start;
  const last_offset = pattern_len - 1 | 0;
  const candidate_end = ((target_start + target_len | 0) - pattern_len | 0) + 1 | 0;
  const first = pattern.str.charCodeAt(pattern.start);
  const last = pattern.str.charCodeAt(pattern.start + last_offset | 0);
  const middle_len = last_offset - 1 | 0;
  let _tmp = target_start;
  let _tmp$2 = 0;
  while (true) {
    const pos = _tmp;
    const failures = _tmp$2;
    if (pos < candidate_end) {
      const found = _M0FPB42find__two__anchor__candidate__from__string(target.str, pos, candidate_end, first, last_offset, last);
      if (found < 0) {
        return undefined;
      }
      if (_M0FPB21string__ranges__equal(target.str, found + 1 | 0, pattern.str, pattern_start + 1 | 0, middle_len)) {
        return found - target_start | 0;
      }
      const failures$2 = failures + 1 | 0;
      const scanned = found - target_start | 0;
      let _tmp$3;
      if (failures$2 > 64) {
        _tmp$3 = true;
      } else {
        if (8 === 0) {
          $panic();
        }
        _tmp$3 = failures$2 > (4 + (scanned / 8 | 0) | 0);
      }
      if (_tmp$3) {
        return _M0FPB24find__pattern__kmp__from(target, pattern, scanned + 1 | 0);
      }
      _tmp = found + 1 | 0;
      _tmp$2 = failures$2;
      continue;
    } else {
      return undefined;
    }
  }
}
function _M0FPB13find__pattern(target, pattern) {
  if ((pattern.end - pattern.start | 0) <= 250) {
    const target_start = target.start;
    const pattern_start = pattern.start;
    const found = _M0FPB13js__index__of(target.str, target_start, target_start + (target.end - target.start | 0) | 0, _M0FPB13js__substring(pattern.str, pattern_start, pattern_start + (pattern.end - pattern.start | 0) | 0));
    return found < 0 ? undefined : found - target_start | 0;
  } else {
    return _M0FPB22find__by__two__anchors(target, pattern);
  }
}
function _M0FPB24find__code__unit__scalar(data, start, end, code) {
  let _tmp = start;
  while (true) {
    const pos = _tmp;
    if (pos < end) {
      if (data.charCodeAt(pos) === code) {
        return pos;
      }
      _tmp = pos + 1 | 0;
      continue;
    } else {
      return -1;
    }
  }
}
function _M0FPB30find__code__unit__from__string(data, start, end, code) {
  return (end - start | 0) <= 8 ? _M0FPB24find__code__unit__scalar(data, start, end, code) : _M0FPB13js__index__of(data, start, end, _M0FPB22js__code__unit__string(code));
}
function _M0FPB28find__code__unit__from__view(target, start, end, code) {
  const target_start = target.start;
  const found = _M0FPB30find__code__unit__from__string(target.str, target_start + start | 0, target_start + end | 0, code);
  return found < 0 ? -1 : found - target_start | 0;
}
function _M0MPC16string10StringView16find__code__unit(self, code) {
  const found = _M0FPB28find__code__unit__from__view(self, 0, self.end - self.start | 0, code);
  return found < 0 ? undefined : found;
}
function _M0MPC16string10StringView4find(self, str) {
  const pattern_len = str.end - str.start | 0;
  switch (pattern_len) {
    case 0: {
      return _M0MPC16string10StringView4findN6constrS756;
    }
    case 1: {
      return _M0MPC16string10StringView16find__code__unit(self, str.str.charCodeAt(str.start));
    }
    default: {
      return pattern_len > (self.end - self.start | 0) ? undefined : _M0FPB13find__pattern(self, str);
    }
  }
}
function _M0MPC16string10StringView11has__suffix(self, str) {
  const self_len = self.end - self.start | 0;
  const str_len = str.end - str.start | 0;
  if (str_len <= self_len) {
    const start = self_len - str_len | 0;
    return str_len === 0 || self.str.charCodeAt(self.start + start | 0) === str.str.charCodeAt(str.start) ? _M0MPC16string6String20unsafe__range__equal(self.str, self.start + start | 0, str.str, str.start, str_len) : false;
  } else {
    return false;
  }
}
function _M0MPC16string6String11has__suffix(self, str) {
  return _M0MPC16string10StringView11has__suffix(new _M0TPC16string10StringView(self, 0, self.length), str);
}
function _M0MPC16string10StringView11has__prefix(self, str) {
  const str_len = str.end - str.start | 0;
  return str_len <= (self.end - self.start | 0) ? (str_len === 0 || self.str.charCodeAt(self.start) === str.str.charCodeAt(str.start) ? _M0MPC16string6String20unsafe__range__equal(self.str, self.start, str.str, str.start, str_len) : false) : false;
}
function _M0MPC16string6String11has__prefix(self, str) {
  return _M0MPC16string10StringView11has__prefix(new _M0TPC16string10StringView(self, 0, self.length), str);
}
function _M0FPB23array__growth__capacity(current, len, required) {
  if (required < len) {
    $panic("Array capacity overflow");
  }
  const start = current === 0 ? 8 : current;
  let _tmp = start;
  while (true) {
    const space = _tmp;
    if (space < required) {
      const next = Math.imul(space, 2) | 0;
      if (next <= space) {
        return required;
      }
      _tmp = next;
      continue;
    } else {
      return space;
    }
  }
}
function _M0MPC15array5Array8capacityGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGkE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array14resize__bufferGkE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGkE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array14resize__bufferGiE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGiE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array7reallocGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(self, new_cap);
}
function _M0MPC15array5Array7reallocGkE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGkE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGkE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(self, self.len + 1 | 0);
  }
  const length = self.len;
  self.buf[length] = value;
  self.len = length + 1 | 0;
}
function _M0MPC15array5Array4pushGkE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGkE(self, self.len + 1 | 0);
  }
  const length = self.len;
  self.buf[length] = value;
  self.len = length + 1 | 0;
}
function _M0MPC15array5Array4pushGiE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGiE(self, self.len + 1 | 0);
  }
  const length = self.len;
  self.buf[length] = value;
  self.len = length + 1 | 0;
}
function _M0FPB36string__contains__code__unit__scalar(str, start, end, code) {
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i < end) {
      if (str.charCodeAt(i) === code) {
        return true;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FPB28string__contains__code__unit(str, start, end, code) {
  return _M0FPB36string__contains__code__unit__scalar(str, start, end, code);
}
function _M0MPC16string10StringView20contains__code__unit(self, code) {
  return _M0FPB28string__contains__code__unit(self.str, self.start, self.end, code);
}
function _M0MPC16string10StringView8contains(self, str) {
  const _bind = str.end - str.start | 0;
  switch (_bind) {
    case 0: {
      return true;
    }
    case 1: {
      return _M0MPC16string10StringView20contains__code__unit(self, str.str.charCodeAt(str.start));
    }
    default: {
      const _bind$2 = _M0MPC16string10StringView4find(self, str);
      return !(_bind$2 === undefined);
    }
  }
}
function _M0MPC16string6String8contains(self, str) {
  return _M0MPC16string10StringView8contains(new _M0TPC16string10StringView(self, 0, self.length), str);
}
function _M0IPC16string6StringPB7Compare7compare(self, other) {
  const len = self.length;
  const _bind = $compare_int(len, other.length);
  if (_bind === 0) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const x = self.charCodeAt(i);
        const y = other.charCodeAt(i);
        if (x !== y) {
          return x < y ? -1 : 1;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return 0;
  } else {
    return _bind;
  }
}
function _M0IPC13int3IntPB4Show10to__string(self) {
  return _M0MPC13int3Int18to__string_2einner(self, 10);
}
function _M0IPC15int645Int64PB4Show10to__string(self) {
  return _M0MPC15int645Int6418to__string_2einner(self, 10);
}
function _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(array) {
  const _p = array.end - array.start | 0;
  if (_p <= 0) {
    return [];
  } else {
    const _p$2 = $make_array_len_and_init(_p, array.buf[array.start + 0 | 0]);
    let _tmp = 1;
    while (true) {
      const _p$3 = _tmp;
      if (_p$3 < _p) {
        if (_p$3 >>> 0 < _p$2.length) {
          _p$2[_p$3] = array.buf[array.start + _p$3 | 0];
        } else {
          $oob();
        }
        _tmp = _p$3 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _p$2;
  }
}
function _M0MPC15array10FixedArray11from__arrayGiE(array) {
  const _p = array.end - array.start | 0;
  if (_p <= 0) {
    return [];
  } else {
    const _p$2 = $make_array_len_and_init(_p, array.buf[array.start + 0 | 0]);
    let _tmp = 1;
    while (true) {
      const _p$3 = _tmp;
      if (_p$3 < _p) {
        if (_p$3 >>> 0 < _p$2.length) {
          _p$2[_p$3] = array.buf[array.start + _p$3 | 0];
        } else {
          $oob();
        }
        _tmp = _p$3 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _p$2;
  }
}
function _M0IPC16option6OptionPB2Eq5equalGsE(self, other) {
  if (self === undefined) {
    return other === undefined;
  } else {
    const _Some = self;
    const _x = _Some;
    if (other === undefined) {
      return false;
    } else {
      const _Some$2 = other;
      const _y = _Some$2;
      return _x === _y;
    }
  }
}
function _M0MPC16option6Option10unwrap__orGiE(self, default$$) {
  if (self === undefined) {
    return default$$;
  } else {
    const _Some = self;
    const _t = _Some;
    return _t;
  }
}
function _M0MPC16option6Option10unwrap__orGsE(self, default$$) {
  if (self === undefined) {
    return default$$;
  } else {
    const _Some = self;
    const _t = _Some;
    return _t;
  }
}
function _M0MPC16option6Option10unwrap__orGdE(self, default$$) {
  if (self.$tag === 1) {
    const _Some = self;
    const _t = _Some._0;
    return _t;
  } else {
    return default$$;
  }
}
function _M0FPB21calc__grow__threshold(capacity) {
  if (16 === 0) {
    $panic();
  }
  const _tmp = Math.imul(capacity / 16 | 0, 13) | 0;
  if (16 === 0) {
    $panic();
  }
  if (16 === 0) {
    $panic();
  }
  return _tmp + ((Math.imul(capacity % 16 | 0, 13) | 0) / 16 | 0) | 0;
}
function _M0MPC13int3Int20next__power__of__two(self) {
  if (self >= 0) {
    if (self <= 1) {
      return 1;
    }
    if (self > 1073741824) {
      return 1073741824;
    }
    return (2147483647 >> (Math.clz32(self - 1 | 0) - 1 | 0)) + 1 | 0;
  } else {
    return $panic();
  }
}
function _M0FPB8new__mapGssE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGssE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGiiE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGiiE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGsiE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsiE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGsdE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsdE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGsbE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsbE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB21capacity__for__length(length) {
  if (length <= _M0FPB21calc__grow__threshold(1073741824)) {
    let capacity = _M0MPC13int3Int20next__power__of__two(length);
    if (length > _M0FPB21calc__grow__threshold(capacity)) {
      capacity = Math.imul(capacity, 2) | 0;
    }
    return capacity;
  } else {
    return $panic("Map capacity overflow");
  }
}
function _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry) {
  const _bind = self.tail;
  if (_bind === -1) {
    self.head = entry;
  } else {
    const _tmp = self.entries;
    const _p = _bind >>> 0 < _tmp.length ? _tmp[_bind] : $oob();
    let _tmp$2;
    if (_p === undefined) {
      _tmp$2 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$2 = _p$2;
    }
    _tmp$2.next = entry;
  }
  self.tail = idx;
  self.entries[idx] = entry;
  self.size = self.size + 1 | 0;
}
function _M0MPB3Map20add__entry__to__tailGiiE(self, idx, entry) {
  const _bind = self.tail;
  if (_bind === -1) {
    self.head = entry;
  } else {
    const _tmp = self.entries;
    const _p = _bind >>> 0 < _tmp.length ? _tmp[_bind] : $oob();
    let _tmp$2;
    if (_p === undefined) {
      _tmp$2 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$2 = _p$2;
    }
    _tmp$2.next = entry;
  }
  self.tail = idx;
  self.entries[idx] = entry;
  self.size = self.size + 1 | 0;
}
function _M0MPB3Map20add__entry__to__tailGsiE(self, idx, entry) {
  const _bind = self.tail;
  if (_bind === -1) {
    self.head = entry;
  } else {
    const _tmp = self.entries;
    const _p = _bind >>> 0 < _tmp.length ? _tmp[_bind] : $oob();
    let _tmp$2;
    if (_p === undefined) {
      _tmp$2 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$2 = _p$2;
    }
    _tmp$2.next = entry;
  }
  self.tail = idx;
  self.entries[idx] = entry;
  self.size = self.size + 1 | 0;
}
function _M0MPB3Map20add__entry__to__tailGsdE(self, idx, entry) {
  const _bind = self.tail;
  if (_bind === -1) {
    self.head = entry;
  } else {
    const _tmp = self.entries;
    const _p = _bind >>> 0 < _tmp.length ? _tmp[_bind] : $oob();
    let _tmp$2;
    if (_p === undefined) {
      _tmp$2 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$2 = _p$2;
    }
    _tmp$2.next = entry;
  }
  self.tail = idx;
  self.entries[idx] = entry;
  self.size = self.size + 1 | 0;
}
function _M0MPB3Map20add__entry__to__tailGsbE(self, idx, entry) {
  const _bind = self.tail;
  if (_bind === -1) {
    self.head = entry;
  } else {
    const _tmp = self.entries;
    const _p = _bind >>> 0 < _tmp.length ? _tmp[_bind] : $oob();
    let _tmp$2;
    if (_p === undefined) {
      _tmp$2 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$2 = _p$2;
    }
    _tmp$2.next = entry;
  }
  self.tail = idx;
  self.entries[idx] = entry;
  self.size = self.size + 1 | 0;
}
function _M0MPB3Map10set__entryGssE(self, entry, new_idx) {
  const _bind = entry.next;
  if (_bind === undefined) {
    self.tail = new_idx;
  } else {
    const _Some = _bind;
    const _next = _Some;
    _next.prev = new_idx;
  }
  self.entries[new_idx] = entry;
}
function _M0MPB3Map10set__entryGiiE(self, entry, new_idx) {
  const _bind = entry.next;
  if (_bind === undefined) {
    self.tail = new_idx;
  } else {
    const _Some = _bind;
    const _next = _Some;
    _next.prev = new_idx;
  }
  self.entries[new_idx] = entry;
}
function _M0MPB3Map10set__entryGsiE(self, entry, new_idx) {
  const _bind = entry.next;
  if (_bind === undefined) {
    self.tail = new_idx;
  } else {
    const _Some = _bind;
    const _next = _Some;
    _next.prev = new_idx;
  }
  self.entries[new_idx] = entry;
}
function _M0MPB3Map10set__entryGsdE(self, entry, new_idx) {
  const _bind = entry.next;
  if (_bind === undefined) {
    self.tail = new_idx;
  } else {
    const _Some = _bind;
    const _next = _Some;
    _next.prev = new_idx;
  }
  self.entries[new_idx] = entry;
}
function _M0MPB3Map10set__entryGsbE(self, entry, new_idx) {
  const _bind = entry.next;
  if (_bind === undefined) {
    self.tail = new_idx;
  } else {
    const _Some = _bind;
    const _next = _Some;
    _next.prev = new_idx;
  }
  self.entries[new_idx] = entry;
}
function _M0MPB3Map10push__awayGssE(self, idx, entry) {
  let _tmp = entry.psl + 1 | 0;
  let _tmp$2 = idx + 1 & self.capacity_mask;
  let _tmp$3 = entry;
  while (true) {
    const psl = _tmp;
    const idx$2 = _tmp$2;
    const entry$2 = _tmp$3;
    const _bind = self.entries[idx$2];
    if (_bind === undefined) {
      entry$2.psl = psl;
      _M0MPB3Map10set__entryGssE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGssE(self, entry$2, idx$2);
        _tmp = _curr_entry.psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        _tmp$3 = _curr_entry;
        continue;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map10push__awayGiiE(self, idx, entry) {
  let _tmp = entry.psl + 1 | 0;
  let _tmp$2 = idx + 1 & self.capacity_mask;
  let _tmp$3 = entry;
  while (true) {
    const psl = _tmp;
    const idx$2 = _tmp$2;
    const entry$2 = _tmp$3;
    const _bind = self.entries[idx$2];
    if (_bind === undefined) {
      entry$2.psl = psl;
      _M0MPB3Map10set__entryGiiE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGiiE(self, entry$2, idx$2);
        _tmp = _curr_entry.psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        _tmp$3 = _curr_entry;
        continue;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map10push__awayGsiE(self, idx, entry) {
  let _tmp = entry.psl + 1 | 0;
  let _tmp$2 = idx + 1 & self.capacity_mask;
  let _tmp$3 = entry;
  while (true) {
    const psl = _tmp;
    const idx$2 = _tmp$2;
    const entry$2 = _tmp$3;
    const _bind = self.entries[idx$2];
    if (_bind === undefined) {
      entry$2.psl = psl;
      _M0MPB3Map10set__entryGsiE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGsiE(self, entry$2, idx$2);
        _tmp = _curr_entry.psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        _tmp$3 = _curr_entry;
        continue;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map10push__awayGsdE(self, idx, entry) {
  let _tmp = entry.psl + 1 | 0;
  let _tmp$2 = idx + 1 & self.capacity_mask;
  let _tmp$3 = entry;
  while (true) {
    const psl = _tmp;
    const idx$2 = _tmp$2;
    const entry$2 = _tmp$3;
    const _bind = self.entries[idx$2];
    if (_bind === undefined) {
      entry$2.psl = psl;
      _M0MPB3Map10set__entryGsdE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGsdE(self, entry$2, idx$2);
        _tmp = _curr_entry.psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        _tmp$3 = _curr_entry;
        continue;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map10push__awayGsbE(self, idx, entry) {
  let _tmp = entry.psl + 1 | 0;
  let _tmp$2 = idx + 1 & self.capacity_mask;
  let _tmp$3 = entry;
  while (true) {
    const psl = _tmp;
    const idx$2 = _tmp$2;
    const entry$2 = _tmp$3;
    const _bind = self.entries[idx$2];
    if (_bind === undefined) {
      entry$2.psl = psl;
      _M0MPB3Map10set__entryGsbE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGsbE(self, entry$2, idx$2);
        _tmp = _curr_entry.psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        _tmp$3 = _curr_entry;
        continue;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGssE(self, outer) {
  const hash = outer.hash;
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      outer.psl = psl;
      outer.prev = self.tail;
      _M0MPB3Map20add__entry__to__tailGssE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGssE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, outer);
        return undefined;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGiiE(self, outer) {
  const hash = outer.hash;
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      outer.psl = psl;
      outer.prev = self.tail;
      _M0MPB3Map20add__entry__to__tailGiiE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGiiE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGiiE(self, idx, outer);
        return undefined;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGsiE(self, outer) {
  const hash = outer.hash;
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      outer.psl = psl;
      outer.prev = self.tail;
      _M0MPB3Map20add__entry__to__tailGsiE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGsiE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGsiE(self, idx, outer);
        return undefined;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGsdE(self, outer) {
  const hash = outer.hash;
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      outer.psl = psl;
      outer.prev = self.tail;
      _M0MPB3Map20add__entry__to__tailGsdE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGsdE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGsdE(self, idx, outer);
        return undefined;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGsbE(self, outer) {
  const hash = outer.hash;
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      outer.psl = psl;
      outer.prev = self.tail;
      _M0MPB3Map20add__entry__to__tailGsbE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGsbE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGsbE(self, idx, outer);
        return undefined;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map4growGssE(self) {
  const old_head = self.head;
  const new_capacity = self.capacity << 1;
  self.entries = $make_array_len_and_init(new_capacity, undefined);
  self.capacity = new_capacity;
  self.capacity_mask = new_capacity - 1 | 0;
  self.grow_at = _M0FPB21calc__grow__threshold(self.capacity);
  self.size = 0;
  self.head = undefined;
  self.tail = -1;
  let _tmp = old_head;
  while (true) {
    const x = _tmp;
    if (x === undefined) {
      return;
    } else {
      const _Some = x;
      const _e = _Some;
      const next_in_chain = _e.next;
      _e.next = undefined;
      _M0MPB3Map20rehash__place__entryGssE(self, _e);
      _tmp = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map4growGiiE(self) {
  const old_head = self.head;
  const new_capacity = self.capacity << 1;
  self.entries = $make_array_len_and_init(new_capacity, undefined);
  self.capacity = new_capacity;
  self.capacity_mask = new_capacity - 1 | 0;
  self.grow_at = _M0FPB21calc__grow__threshold(self.capacity);
  self.size = 0;
  self.head = undefined;
  self.tail = -1;
  let _tmp = old_head;
  while (true) {
    const x = _tmp;
    if (x === undefined) {
      return;
    } else {
      const _Some = x;
      const _e = _Some;
      const next_in_chain = _e.next;
      _e.next = undefined;
      _M0MPB3Map20rehash__place__entryGiiE(self, _e);
      _tmp = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map4growGsiE(self) {
  const old_head = self.head;
  const new_capacity = self.capacity << 1;
  self.entries = $make_array_len_and_init(new_capacity, undefined);
  self.capacity = new_capacity;
  self.capacity_mask = new_capacity - 1 | 0;
  self.grow_at = _M0FPB21calc__grow__threshold(self.capacity);
  self.size = 0;
  self.head = undefined;
  self.tail = -1;
  let _tmp = old_head;
  while (true) {
    const x = _tmp;
    if (x === undefined) {
      return;
    } else {
      const _Some = x;
      const _e = _Some;
      const next_in_chain = _e.next;
      _e.next = undefined;
      _M0MPB3Map20rehash__place__entryGsiE(self, _e);
      _tmp = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map4growGsdE(self) {
  const old_head = self.head;
  const new_capacity = self.capacity << 1;
  self.entries = $make_array_len_and_init(new_capacity, undefined);
  self.capacity = new_capacity;
  self.capacity_mask = new_capacity - 1 | 0;
  self.grow_at = _M0FPB21calc__grow__threshold(self.capacity);
  self.size = 0;
  self.head = undefined;
  self.tail = -1;
  let _tmp = old_head;
  while (true) {
    const x = _tmp;
    if (x === undefined) {
      return;
    } else {
      const _Some = x;
      const _e = _Some;
      const next_in_chain = _e.next;
      _e.next = undefined;
      _M0MPB3Map20rehash__place__entryGsdE(self, _e);
      _tmp = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map4growGsbE(self) {
  const old_head = self.head;
  const new_capacity = self.capacity << 1;
  self.entries = $make_array_len_and_init(new_capacity, undefined);
  self.capacity = new_capacity;
  self.capacity_mask = new_capacity - 1 | 0;
  self.grow_at = _M0FPB21calc__grow__threshold(self.capacity);
  self.size = 0;
  self.head = undefined;
  self.tail = -1;
  let _tmp = old_head;
  while (true) {
    const x = _tmp;
    if (x === undefined) {
      return;
    } else {
      const _Some = x;
      const _e = _Some;
      const next_in_chain = _e.next;
      _e.next = undefined;
      _M0MPB3Map20rehash__place__entryGsbE(self, _e);
      _tmp = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGssE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGssE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGssE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGssE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGssE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGssE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGiiE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGiiE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGiiE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGiiE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGiiE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGiiE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGiiE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGiiE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsiE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGsiE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsiE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGsiE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGsiE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGsiE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsiE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsiE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsdE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGsdE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsdE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGsdE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGsdE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGsdE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsdE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsdE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGssE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGssE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGssE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsbE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGsbE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsbE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGsbE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGsbE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGsbE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsbE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsbE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3setGssE(self, key, value) {
  _M0MPB3Map15set__with__hashGssE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGiiE(self, key, value) {
  _M0MPB3Map15set__with__hashGiiE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
}
function _M0MPB3Map3setGsiE(self, key, value) {
  _M0MPB3Map15set__with__hashGsiE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsdE(self, key, value) {
  _M0MPB3Map15set__with__hashGsdE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3MapGssE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGssE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGssE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGiiE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGiiE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGiiE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsiE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsiE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsiE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsdE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsdE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsdE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGssE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsbE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsbE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsbE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3getGssE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return _entry.value;
      }
      if (i > _entry.psl) {
        return undefined;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3getGiiE(self, key) {
  const hash = _M0IPC13int3IntPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return _entry.value;
      }
      if (i > _entry.psl) {
        return undefined;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3getGsiE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return _entry.value;
      }
      if (i > _entry.psl) {
        return undefined;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3getGsdE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return _M0DTPC16option6OptionGdE4None__;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return new _M0DTPC16option6OptionGdE4Some(_entry.value);
      }
      if (i > _entry.psl) {
        return _M0DTPC16option6OptionGdE4None__;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3getGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return _entry.value;
      }
      if (i > _entry.psl) {
        return undefined;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map8containsGsiE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return false;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return true;
      }
      if (i > _entry.psl) {
        return false;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map8containsGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return false;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return true;
      }
      if (i > _entry.psl) {
        return false;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map8containsGsbE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return false;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return true;
      }
      if (i > _entry.psl) {
        return false;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0IPC16string6StringPB4Hash4hash(self) {
  let acc = (_M0FPB4seed >>> 0) + (374761393 >>> 0) | 0;
  const _bind = self.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      acc = (acc >>> 0) + (4 >>> 0) | 0;
      const v = self.charCodeAt(i);
      acc = _M0FPB13consume4__acc(acc, v);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FPB13finalize__acc(acc);
}
function _M0IPC13int3IntPB4Hash4hash(self) {
  const acc = (((_M0FPB4seed >>> 0) + (374761393 >>> 0) | 0) >>> 0) + (4 >>> 0) | 0;
  return _M0FPB13finalize__acc(_M0FPB13consume4__acc(acc, self));
}
function _M0MPC16double6Double7to__int(self) {
  return self !== self ? 0 : self >= 2147483647 ? 2147483647 : self <= -2147483648 ? -2147483648 : self | 0;
}
function _M0MPC16double6Double5trunc(_tmp) {
  return Math.trunc(_tmp);
}
function _M0MPC16double6Double4ceil(_tmp) {
  return Math.ceil(_tmp);
}
function _M0MPC16double6Double5floor(_tmp) {
  return Math.floor(_tmp);
}
function _M0MPC15array5Array5clearGsE(self) {
  if (0 <= self.len) {
    self.len = 0;
    return;
  } else {
    $panic();
    return;
  }
}
function _M0FP37xmatrix8web__mbt22cache__history__models24wsn__mobile__back__state(view, channel, page, composing, conversation_over_page_in) {
  const conversation_over_page = view === "pages" && (channel && conversation_over_page_in);
  const page_open = view === "pages" && (page && !conversation_over_page);
  const composing_open = view === "messages" && composing;
  const conversation_open = (view === "messages" || conversation_over_page) && channel;
  return new _M0TP37xmatrix8web__mbt22cache__history__models18MbtMobileBackState(conversation_over_page, page_open, composing_open, conversation_open, conversation_open || (page_open || composing_open));
}
function _M0FP37xmatrix8web__mbt22cache__history__models20wsn__is__fleet__view(view) {
  return view === "status" || (view === "agents" || (view === "machines" || view === "local"));
}
function _M0FP37xmatrix8web__mbt22cache__history__models18wsn__dock__tab__of(view) {
  return view === "pages" || view === "messages" ? view : _M0FP37xmatrix8web__mbt22cache__history__models20wsn__is__fleet__view(view) ? "status" : "more";
}
function _M0FP37xmatrix8web__mbt22cache__history__models18wsn__is__app__view(value) {
  switch (value) {
    case "pages": {
      return true;
    }
    case "messages": {
      return true;
    }
    case "local": {
      return true;
    }
    case "machines": {
      return true;
    }
    case "status": {
      return true;
    }
    case "agents": {
      return true;
    }
    case "apps": {
      return true;
    }
    case "import": {
      return true;
    }
    case "activity": {
      return true;
    }
    case "team": {
      return true;
    }
    case "profile": {
      return true;
    }
    case "settings": {
      return true;
    }
    case "admin": {
      return true;
    }
    case "more": {
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8web__mbt22cache__history__models30wsn__view__for__route__segment(value) {
  if (value.length === 0) {
    return undefined;
  }
  _L: {
    _L$2: {
      switch (value) {
        case "direct": {
          break _L$2;
        }
        case "flow": {
          break _L$2;
        }
        case "memory": {
          break _L;
        }
        case "automation": {
          break _L;
        }
        case "roles": {
          return _M0FP37xmatrix8web__mbt22cache__history__models30wsn__view__for__route__segmentN6constrS1658;
        }
        default: {
          return _M0FP37xmatrix8web__mbt22cache__history__models18wsn__is__app__view(value) ? value : undefined;
        }
      }
    }
    return _M0FP37xmatrix8web__mbt22cache__history__models30wsn__view__for__route__segmentN6constrS1657;
  }
  return _M0FP37xmatrix8web__mbt22cache__history__models30wsn__view__for__route__segmentN6constrS1656;
}
function _M0FP37xmatrix8web__mbt22cache__history__models29wsn__conversation__view__open(view) {
  return view === "messages" || view === "pages";
}
function _M0FP37xmatrix8web__mbt22cache__history__models13is__ascii__ws(c) {
  return c === 32 || (c === 9 || (c === 10 || (c === 13 || (c === 11 || (c === 12 || (c === 65279 || c === 160))))));
}
function _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix8web__mbt22cache__history__models13is__ascii__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      start = start + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let end = len;
  while (true) {
    let _tmp;
    if (end > start) {
      const _tmp$2 = end - 1 | 0;
      _tmp = _M0FP37xmatrix8web__mbt22cache__history__models13is__ascii__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      end = end - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return start === 0 && end === len ? s : s.substring(start, end);
}
function _M0FP37xmatrix8web__mbt22cache__history__models21wsn__app__route__info(decoded_segments, legacy_channel_id_raw, query_view, query_conversation_id_raw) {
  const legacy_trimmed = _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(legacy_channel_id_raw);
  const legacy_channel_id = legacy_trimmed.length > 0 ? legacy_trimmed : undefined;
  const fallback_view = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt22cache__history__models30wsn__view__for__route__segment(query_view), "messages");
  let _tmp;
  if (decoded_segments.length === 0) {
    _tmp = true;
  } else {
    const _p = 0 >>> 0 < decoded_segments.length ? decoded_segments[0] : $oob();
    const _p$2 = "app";
    _tmp = !(_p === _p$2);
  }
  if (_tmp) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models15MbtAppRouteInfo(undefined, undefined, legacy_channel_id, undefined, fallback_view);
  }
  const top_level_view = decoded_segments.length === 2 ? _M0FP37xmatrix8web__mbt22cache__history__models30wsn__view__for__route__segment(1 >>> 0 < decoded_segments.length ? decoded_segments[1] : $oob()) : undefined;
  const space_key = top_level_view === undefined ? (decoded_segments.length >= 2 && (1 >>> 0 < decoded_segments.length ? decoded_segments[1] : $oob()).length > 0 ? (1 >>> 0 < decoded_segments.length ? decoded_segments[1] : $oob()) : undefined) : undefined;
  const app_child = decoded_segments.length >= 3 ? (2 >>> 0 < decoded_segments.length ? decoded_segments[2] : $oob()) : "";
  const channel_key = (app_child === "channels" || app_child === "c") && (decoded_segments.length >= 4 && (3 >>> 0 < decoded_segments.length ? decoded_segments[3] : $oob()).length > 0) ? (3 >>> 0 < decoded_segments.length ? decoded_segments[3] : $oob()) : undefined;
  const segment_view = _M0FP37xmatrix8web__mbt22cache__history__models30wsn__view__for__route__segment(app_child);
  let view;
  if (channel_key === undefined) {
    if (legacy_channel_id === undefined) {
      if (top_level_view === undefined) {
        if (segment_view === undefined) {
          view = decoded_segments.length === 2 ? "messages" : fallback_view;
        } else {
          const _Some = segment_view;
          view = _Some;
        }
      } else {
        const _Some = top_level_view;
        view = _Some;
      }
    } else {
      view = "messages";
    }
  } else {
    view = "messages";
  }
  const conv_trimmed = _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(query_conversation_id_raw);
  const conversation_key = view === "pages" && conv_trimmed.length > 0 ? conv_trimmed : undefined;
  return new _M0TP37xmatrix8web__mbt22cache__history__models15MbtAppRouteInfo(space_key, channel_key, legacy_channel_id, conversation_key, view);
}
function _M0FP37xmatrix8web__mbt22cache__history__models20wsn__app__view__path(view, has_channel, channel_space_path, channel_path, has_route_space, route_space_path) {
  const space_path = view === "messages" && has_channel ? channel_space_path : has_route_space ? route_space_path : has_channel ? channel_space_path : "/app";
  if (view === "messages") {
    if (has_channel) {
      return channel_path;
    }
    let _tmp;
    if (has_route_space) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, space_path);
      const _p = "/channels";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _tmp = _string_builder.val;
    } else {
      _tmp = space_path;
    }
    return _tmp;
  }
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, space_path);
  const _p = "/";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, view);
  return _string_builder.val;
}
function _M0FP37xmatrix8web__mbt22cache__history__models19wsn__pathname__only(path) {
  const len = path.length;
  let end = len;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < path.length ? path.charCodeAt(i) : $oob();
      if (c === 63 || c === 35) {
        end = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return end === 0 ? "/" : path.substring(0, end);
}
function _M0FP37xmatrix8web__mbt22cache__history__models30wsn__plan__browser__path__push(current_return_path, current_location, next_path, is_phone) {
  if (current_return_path === next_path) {
    return "noop";
  }
  if (!_M0MPC16string6String8contains(next_path, _M0FP37xmatrix8web__mbt22cache__history__models30wsn__plan__browser__path__pushN6recordS1702) && current_location === next_path) {
    return "noop";
  }
  return is_phone ? "replace" : "push";
}
function _M0FP37xmatrix8web__mbt22cache__history__models31wsn__plan__pending__nav__status(now, requested_at, ttl_ms, channel_present) {
  if (now - requested_at > ttl_ms) {
    return "expired";
  }
  if (channel_present) {
    return "ready";
  }
  return "wait";
}
function _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__title(segment) {
  _L: {
    _L$2: {
      _L$3: {
        switch (segment) {
          case "pages": {
            break _L$3;
          }
          case "memory": {
            break _L$3;
          }
          case "automation": {
            break _L$3;
          }
          case "messages": {
            break _L$2;
          }
          case "flow": {
            break _L$2;
          }
          case "direct": {
            break _L$2;
          }
          case "channels": {
            break _L$2;
          }
          case "c": {
            break _L$2;
          }
          case "status": {
            break _L;
          }
          case "agents": {
            break _L;
          }
          case "roles": {
            break _L;
          }
          case "machines": {
            return _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1714;
          }
          case "local": {
            return _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1715;
          }
          case "apps": {
            return _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1716;
          }
          case "import": {
            return _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1717;
          }
          case "activity": {
            return _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1718;
          }
          case "team": {
            return _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1719;
          }
          case "profile": {
            return _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1720;
          }
          case "settings": {
            return _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1721;
          }
          case "admin": {
            return _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1722;
          }
          case "more": {
            return _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1723;
          }
          default: {
            return undefined;
          }
        }
      }
      return _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1713;
    }
    return _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1712;
  }
  return _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__titleN6constrS1711;
}
function _M0FP37xmatrix8web__mbt22cache__history__models21split__path__segments(pathname) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = pathname.length;
  let start = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i <= len) {
      if (i === len || (i >>> 0 < pathname.length ? pathname.charCodeAt(i) : $oob()) === 47) {
        if (i > start) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, pathname.substring(start, i));
        }
        start = i + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8web__mbt22cache__history__models18find__query__param(search, key) {
  if (search.length <= 1 || (0 >>> 0 < search.length ? search.charCodeAt(0) : $oob()) !== 63) {
    return undefined;
  }
  const len = search.length;
  let i = 1;
  while (true) {
    if (i < len) {
      let amp = len;
      let _tmp = i;
      while (true) {
        const j = _tmp;
        if (j < len) {
          if ((j >>> 0 < search.length ? search.charCodeAt(j) : $oob()) === 38) {
            amp = j;
            break;
          }
          _tmp = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let eq = -1;
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j < amp) {
          if ((j >>> 0 < search.length ? search.charCodeAt(j) : $oob()) === 61) {
            eq = j;
            break;
          }
          _tmp$2 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const k = eq >= 0 ? search.substring(i, eq) : search.substring(i, amp);
      if (k === key) {
        const v = eq >= 0 ? search.substring(eq + 1 | 0, amp) : "";
        return v;
      }
      i = amp + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8web__mbt22cache__history__models20wnh__nav__path__base(normalized_path) {
  const len = normalized_path.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < normalized_path.length ? normalized_path.charCodeAt(i) : $oob()) === 35) {
        return normalized_path.substring(0, i);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return normalized_path;
}
function _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__meta(pathname, search) {
  const segments = _M0FP37xmatrix8web__mbt22cache__history__models21split__path__segments(pathname);
  let _tmp;
  if (segments.len === 0) {
    _tmp = true;
  } else {
    if (0 >= segments.len) {
      $panic();
    }
    const _p = segments.buf[0];
    const _p$2 = "app";
    _tmp = !(_p === _p$2);
  }
  if (_tmp) {
    return _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__metaN6recordS1751;
  }
  let child;
  if (segments.len >= 3) {
    if (2 >= segments.len) {
      $panic();
    }
    child = segments.buf[2];
  } else {
    if (segments.len === 2) {
      if (1 >= segments.len) {
        $panic();
      }
      child = segments.buf[1];
    } else {
      child = "";
    }
  }
  if (child === "channels" || child === "c") {
    let _tmp$2;
    if (segments.len >= 4) {
      if (3 >= segments.len) {
        $panic();
      }
      _tmp$2 = segments.buf[3].length > 0;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      return _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__metaN6recordS1752;
    }
    return _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__metaN6recordS1753;
  }
  if (child === "pages" || (child === "memory" || child === "automation")) {
    const _bind = _M0FP37xmatrix8web__mbt22cache__history__models18find__query__param(search, "page");
    let page_param;
    if (_bind === undefined) {
      page_param = "";
    } else {
      const _Some = _bind;
      const _v = _Some;
      page_param = _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(_v);
    }
    if (page_param.length === 0 || page_param === "overview") {
      return _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__metaN6recordS1754;
    }
    return _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__metaN6recordS1755;
  }
  if (child.length > 0) {
    const _bind = _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__title(child);
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _title = _Some;
      return new _M0TP37xmatrix8web__mbt22cache__history__models15MbtNavEntryMeta(_title, "view");
    }
  }
  const _bind = _M0FP37xmatrix8web__mbt22cache__history__models18find__query__param(search, "view");
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _raw = _Some;
    const trimmed = _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(_raw);
    if (trimmed.length > 0) {
      const _bind$2 = _M0FP37xmatrix8web__mbt22cache__history__models20view__segment__title(trimmed);
      if (_bind$2 === undefined) {
      } else {
        const _Some$2 = _bind$2;
        const _title = _Some$2;
        return new _M0TP37xmatrix8web__mbt22cache__history__models15MbtNavEntryMeta(_title, "view");
      }
    }
  }
  return _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__metaN6recordS1756;
}
function _M0FP37xmatrix8web__mbt22cache__history__models27resolve__entry__title__kind(inferred, has_meta_title, meta_title, has_meta_kind, meta_kind) {
  const trimmed = has_meta_title ? _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(meta_title) : "";
  const title = trimmed.length > 0 ? trimmed : inferred.title;
  const kind = has_meta_kind && meta_kind.length > 0 ? meta_kind : inferred.kind;
  return { _0: title, _1: kind };
}
function _M0FP37xmatrix8web__mbt22cache__history__models20wnh__create__initial(normalized_path, inferred_title, inferred_kind, has_meta_title, meta_title, has_meta_kind, meta_kind) {
  const _bind = _M0FP37xmatrix8web__mbt22cache__history__models27resolve__entry__title__kind(new _M0TP37xmatrix8web__mbt22cache__history__models15MbtNavEntryMeta(inferred_title, inferred_kind), has_meta_title, meta_title, has_meta_kind, meta_kind);
  const _title = _bind._0;
  const _kind = _bind._1;
  const entry = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntry(1, normalized_path, _title, _kind, false, 0);
  return new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryState([entry], 0, 2);
}
function _M0FP37xmatrix8web__mbt22cache__history__models9wnh__push(state, normalized_path, inferred_title, inferred_kind, has_meta_title, meta_title, has_meta_kind, meta_kind, max_entries) {
  const len = state.entries.length;
  if (len === 0 || (state.index < 0 || state.index >= len)) {
    const initial = _M0FP37xmatrix8web__mbt22cache__history__models20wnh__create__initial(normalized_path, inferred_title, inferred_kind, has_meta_title, meta_title, has_meta_kind, meta_kind);
    const _tmp = initial.entries;
    return new _M0TP37xmatrix8web__mbt22cache__history__models16MbtNavPushResult(initial, 0 >>> 0 < _tmp.length ? _tmp[0] : $oob(), true, true);
  }
  const _tmp = state.entries;
  const _tmp$2 = state.index;
  const current = _tmp$2 >>> 0 < _tmp.length ? _tmp[_tmp$2] : $oob();
  if (current.path === normalized_path) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models16MbtNavPushResult(state, current, false, false);
  }
  const _bind = _M0FP37xmatrix8web__mbt22cache__history__models27resolve__entry__title__kind(new _M0TP37xmatrix8web__mbt22cache__history__models15MbtNavEntryMeta(inferred_title, inferred_kind), has_meta_title, meta_title, has_meta_kind, meta_kind);
  const _title = _bind._0;
  const _kind = _bind._1;
  const entry = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntry(state.nextId, normalized_path, _title, _kind, false, 0);
  const limit = max_entries < 1 ? 1 : max_entries;
  const retained_len = state.index + 2 | 0;
  const start = retained_len > limit ? retained_len - limit | 0 : 0;
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntryE([], 0);
  let _tmp$3 = start;
  while (true) {
    const i = _tmp$3;
    if (i <= state.index) {
      const _tmp$4 = state.entries;
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, i >>> 0 < _tmp$4.length ? _tmp$4[i] : $oob());
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, entry);
  const entries = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntryE(out.buf, 0, out.len));
  return new _M0TP37xmatrix8web__mbt22cache__history__models16MbtNavPushResult(new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryState(entries, entries.length - 1 | 0, state.nextId + 1 | 0), entry, true, true);
}
function _M0FP37xmatrix8web__mbt22cache__history__models12wnh__replace(state, normalized_path, inferred_title, inferred_kind, has_meta_title, meta_title, has_meta_kind, meta_kind, preserve_meta) {
  const len = state.entries.length;
  if (len === 0 || (state.index < 0 || state.index >= len)) {
    const initial = _M0FP37xmatrix8web__mbt22cache__history__models20wnh__create__initial(normalized_path, inferred_title, inferred_kind, has_meta_title, meta_title, has_meta_kind, meta_kind);
    const _tmp = initial.entries;
    return new _M0TP37xmatrix8web__mbt22cache__history__models19MbtNavReplaceResult(initial, 0 >>> 0 < _tmp.length ? _tmp[0] : $oob(), true);
  }
  const _tmp = state.entries;
  const _tmp$2 = state.index;
  const current = _tmp$2 >>> 0 < _tmp.length ? _tmp[_tmp$2] : $oob();
  const keep_meta = preserve_meta || _M0FP37xmatrix8web__mbt22cache__history__models20wnh__nav__path__base(current.path) === _M0FP37xmatrix8web__mbt22cache__history__models20wnh__nav__path__base(normalized_path);
  const base_title = keep_meta ? current.title : inferred_title;
  const base_kind = keep_meta ? current.kind : inferred_kind;
  const _bind = _M0FP37xmatrix8web__mbt22cache__history__models27resolve__entry__title__kind(new _M0TP37xmatrix8web__mbt22cache__history__models15MbtNavEntryMeta(base_title, base_kind), has_meta_title, meta_title, has_meta_kind, meta_kind);
  const _title = _bind._0;
  const _kind = _bind._1;
  const _bind$2 = current.id;
  const next_entry = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntry(_bind$2, normalized_path, _title, _kind, false, 0);
  if (current.path === normalized_path && (current.title === _title && current.kind === _kind)) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models19MbtNavReplaceResult(state, current, false);
  }
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntryE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < len) {
      let _tmp$4;
      if (i === state.index) {
        _tmp$4 = next_entry;
      } else {
        const _tmp$5 = state.entries;
        _tmp$4 = i >>> 0 < _tmp$5.length ? _tmp$5[i] : $oob();
      }
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, _tmp$4);
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models19MbtNavReplaceResult(new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryState(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntryE(out.buf, 0, out.len)), state.index, state.nextId), next_entry, true);
}
function _M0FP37xmatrix8web__mbt22cache__history__models26wnh__update__current__meta(state, title, kind, has_path, normalized_meta_path) {
  const len = state.entries.length;
  if (len === 0 || (state.index < 0 || state.index >= len)) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(state, false);
  }
  const _tmp = state.entries;
  const _tmp$2 = state.index;
  const current = _tmp$2 >>> 0 < _tmp.length ? _tmp[_tmp$2] : $oob();
  let _tmp$3;
  if (has_path) {
    const _p = _M0FP37xmatrix8web__mbt22cache__history__models20wnh__nav__path__base(normalized_meta_path);
    const _p$2 = _M0FP37xmatrix8web__mbt22cache__history__models20wnh__nav__path__base(current.path);
    _tmp$3 = !(_p === _p$2);
  } else {
    _tmp$3 = false;
  }
  if (_tmp$3) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(state, false);
  }
  const trimmed = _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(title);
  if (trimmed.length === 0) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(state, false);
  }
  if (current.title === trimmed && current.kind === kind) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(state, false);
  }
  const updated = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntry(current.id, current.path, trimmed, kind, current.hasScrollTop, current.scrollTop);
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntryE([], 0);
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < len) {
      let _tmp$5;
      if (i === state.index) {
        _tmp$5 = updated;
      } else {
        const _tmp$6 = state.entries;
        _tmp$5 = i >>> 0 < _tmp$6.length ? _tmp$6[i] : $oob();
      }
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, _tmp$5);
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryState(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntryE(out.buf, 0, out.len)), state.index, state.nextId), true);
}
function _M0FP37xmatrix8web__mbt22cache__history__models33wnh__update__current__scroll__top(state, raw_scroll_top) {
  const len = state.entries.length;
  if (len === 0 || (state.index < 0 || state.index >= len)) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(state, false);
  }
  const scroll_top = !(raw_scroll_top !== raw_scroll_top) && (!(raw_scroll_top > _M0FPB18double__max__value || raw_scroll_top < _M0FPB18double__min__value) && raw_scroll_top > 0) ? _M0MPC16double6Double7to__int(_M0MPC16double6Double5floor(raw_scroll_top + 0.5)) : 0;
  const _tmp = state.entries;
  const _tmp$2 = state.index;
  const current = _tmp$2 >>> 0 < _tmp.length ? _tmp[_tmp$2] : $oob();
  const prev_scroll = current.hasScrollTop ? current.scrollTop : 0;
  if (prev_scroll === scroll_top) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(state, false);
  }
  const updated = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntry(current.id, current.path, current.title, current.kind, true, scroll_top);
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntryE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < len) {
      let _tmp$4;
      if (i === state.index) {
        _tmp$4 = updated;
      } else {
        const _tmp$5 = state.entries;
        _tmp$4 = i >>> 0 < _tmp$5.length ? _tmp$5[i] : $oob();
      }
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, _tmp$4);
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryState(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntryE(out.buf, 0, out.len)), state.index, state.nextId), true);
}
function _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__direction(key, code, meta_key, ctrl_key, alt_key, shift_key, default_prevented, is_composing, apple) {
  if (default_prevented || is_composing) {
    return undefined;
  }
  if (apple) {
    if (meta_key && (!ctrl_key && (!alt_key && !shift_key))) {
      if (code === "BracketLeft" || key === "[") {
        return _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__directionN6constrS1862;
      }
      if (code === "BracketRight" || key === "]") {
        return _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__directionN6constrS1863;
      }
    }
    if (ctrl_key && (!meta_key && !alt_key)) {
      if (!shift_key && (code === "Minus" || key === "-")) {
        return _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__directionN6constrS1864;
      }
      if (shift_key && (code === "Minus" || (key === "_" || key === "-"))) {
        return _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__directionN6constrS1865;
      }
    }
    return undefined;
  }
  if (!alt_key || (ctrl_key || (meta_key || shift_key))) {
    return undefined;
  }
  if (key === "ArrowLeft") {
    return _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__directionN6constrS1866;
  }
  if (key === "ArrowRight") {
    return _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__directionN6constrS1867;
  }
  return undefined;
}
function _M0FP37xmatrix8web__mbt22cache__history__models25wnh__sync__on__pop__state(state, has_entry_id, entry_id, normalized_path, inferred_title, inferred_kind) {
  const len = state.entries.length;
  if (has_entry_id) {
    let target_idx = -1;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = state.entries;
        if ((i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob()).id === entry_id) {
          target_idx = i;
          break;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (target_idx >= 0) {
      const _tmp$2 = state.entries;
      const _tmp$3 = target_idx;
      const target = _tmp$3 >>> 0 < _tmp$2.length ? _tmp$2[_tmp$3] : $oob();
      if (state.index === target_idx && target.path === normalized_path) {
        return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(state, false);
      }
      if (target.path === normalized_path) {
        return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryState(state.entries, target_idx, state.nextId), true);
      }
      const updated = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntry(target.id, normalized_path, target.title, target.kind, target.hasScrollTop, target.scrollTop);
      const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntryE([], 0);
      let _tmp$4 = 0;
      while (true) {
        const i = _tmp$4;
        if (i < len) {
          let _tmp$5;
          if (i === target_idx) {
            _tmp$5 = updated;
          } else {
            const _tmp$6 = state.entries;
            _tmp$5 = i >>> 0 < _tmp$6.length ? _tmp$6[i] : $oob();
          }
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, _tmp$5);
          _tmp$4 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryState(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntryE(out.buf, 0, out.len)), target_idx, state.nextId), true);
    }
  }
  let _tmp;
  if (state.index > 0) {
    const _tmp$2 = state.entries;
    const _tmp$3 = state.index - 1 | 0;
    _tmp = (_tmp$3 >>> 0 < _tmp$2.length ? _tmp$2[_tmp$3] : $oob()).path === normalized_path;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryState(state.entries, state.index - 1 | 0, state.nextId), true);
  }
  let _tmp$2;
  if (state.index >= 0) {
    let _tmp$3;
    if ((state.index + 1 | 0) < len) {
      const _tmp$4 = state.entries;
      const _tmp$5 = state.index + 1 | 0;
      _tmp$3 = (_tmp$5 >>> 0 < _tmp$4.length ? _tmp$4[_tmp$5] : $oob()).path === normalized_path;
    } else {
      _tmp$3 = false;
    }
    _tmp$2 = _tmp$3;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryState(state.entries, state.index + 1 | 0, state.nextId), true);
  }
  const id = has_entry_id ? entry_id : state.nextId;
  const next_id = (state.nextId + 1 | 0) > (id + 1 | 0) ? state.nextId + 1 | 0 : id + 1 | 0;
  const entry = new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryEntry(id, normalized_path, inferred_title, inferred_kind, false, 0);
  return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtNavStateUpdate(new _M0TP37xmatrix8web__mbt22cache__history__models18MbtNavHistoryState([entry], 0, next_id), true);
}
function _M0FP37xmatrix8web__mbt22cache__history__models32wnh__plan__scroll__restore__tick(has_scroller, scroll_height, client_height, target_scroll_top, attempts, max_frames) {
  if (has_scroller) {
    const raw_max = scroll_height - client_height;
    const max_scroll = raw_max > 0 ? raw_max : 0;
    if (max_scroll >= target_scroll_top + 0) {
      return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtNavScrollRestoreTick("set_and_abort", target_scroll_top);
    }
    if (max_scroll > 0) {
      return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtNavScrollRestoreTick(attempts >= max_frames ? "set_and_abort" : "set_and_continue", _M0MPC16double6Double7to__int(max_scroll));
    }
  }
  return attempts >= max_frames ? _M0FP37xmatrix8web__mbt22cache__history__models32wnh__plan__scroll__restore__tickN6recordS1895 : _M0FP37xmatrix8web__mbt22cache__history__models32wnh__plan__scroll__restore__tickN6recordS1896;
}
function _M0FP37xmatrix8web__mbt22cache__history__models22wnh__plan__jump__delta(target_index, current_index, entries_len) {
  if (target_index < 0 || target_index >= entries_len) {
    return 0;
  }
  return target_index - current_index | 0;
}
function _M0FP37xmatrix8web__mbt22cache__history__models12ascii__lower(s) {
  const len = s.length;
  let needs = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 65 && c <= 90) {
        needs = true;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!needs) {
    return s;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(len);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      const mapped = c >= 65 && c <= 90 ? (c + 32 | 0) & 65535 : c;
      _M0IPB13StringBuilderPB6Logger11write__char(buf, mapped);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(v) {
  if (v !== v || (v > _M0FPB18double__max__value || v < _M0FPB18double__min__value)) {
    return false;
  }
  return _M0MPC16double6Double5trunc(v) === v && (v >= -9007199254740991 && v <= 9007199254740991);
}
function _M0FP37xmatrix8web__mbt22cache__history__models25parse__positive__int__str(s) {
  const len = s.length;
  if (len === 0 || len > 9) {
    return -1;
  }
  let acc = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c < 48 || c > 57) {
        return -1;
      }
      acc = (Math.imul(acc, 10) | 0) + (c - 48 | 0) | 0;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return acc > 0 ? acc : -1;
}
function _M0FP37xmatrix8web__mbt22cache__history__models21str__cmp__code__units(a, b) {
  const la = a.length;
  const lb = b.length;
  const n = la < lb ? la : lb;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const ca = i >>> 0 < a.length ? a.charCodeAt(i) : $oob();
      const cb = i >>> 0 < b.length ? b.charCodeAt(i) : $oob();
      if (ca !== cb) {
        return ca < cb ? -1 : 1;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return la < lb ? -1 : la > lb ? 1 : 0;
}
function _M0FP37xmatrix8web__mbt22cache__history__models17int64__to__base36(value) {
  if (BigInt.asUintN(64, value) === BigInt.asUintN(64, 0n)) {
    return "0";
  }
  const rev = new _M0TPB5ArrayGkE([], 0);
  let n = value;
  while (true) {
    if (BigInt.asIntN(64, n) > BigInt.asIntN(64, 0n)) {
      if (36n === 0n) {
        $panic();
      }
      const rem = Number(BigInt.asIntN(32, BigInt.asUintN(64, BigInt.asIntN(64, n) % BigInt.asIntN(64, 36n)))) | 0;
      _M0MPC15array5Array4pushGkE(rev, rem >>> 0 < _M0FP37xmatrix8web__mbt22cache__history__models17int64__to__base36N6digitsS1935.length ? _M0FP37xmatrix8web__mbt22cache__history__models17int64__to__base36N6digitsS1935.charCodeAt(rem) : $oob());
      if (36n === 0n) {
        $panic();
      }
      n = BigInt.asUintN(64, BigInt.asIntN(64, n) / BigInt.asIntN(64, 36n));
      continue;
    } else {
      break;
    }
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(rev.len);
  let _tmp = rev.len - 1 | 0;
  while (true) {
    const i = _tmp;
    if (i >= 0) {
      if (i < 0 || i >= rev.len) {
        $panic();
      }
      _M0IPB13StringBuilderPB6Logger11write__char(buf, rev.buf[i]);
      _tmp = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt22cache__history__models20collapse__whitespace(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(len);
  let in_ws = false;
  let started = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix8web__mbt22cache__history__models13is__ascii__ws(c)) {
        if (started) {
          in_ws = true;
        }
      } else {
        if (in_ws) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
          in_ws = false;
        }
        started = true;
        _M0IPB13StringBuilderPB6Logger11write__char(buf, c);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt22cache__history__models35tvm__compact__invocation__body__key(body) {
  const len = body.length;
  if (len <= 48) {
    return body;
  }
  const len_u = len;
  let h1 = -559038737 ^ len_u;
  let h2 = 1103547991 ^ len_u;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const _p = i >>> 0 < body.length ? body.charCodeAt(i) : $oob();
      const ch = _p;
      h1 = Math.imul(h1 ^ ch, -1640531535) | 0;
      h2 = Math.imul(h2 ^ ch, 1597334677) | 0;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const next_h1 = Math.imul(h1 ^ (h1 >>> 16 | 0), -2048144789) ^ (Math.imul(h2 ^ (h2 >>> 13 | 0), -1028477387) | 0);
  const next_h2 = Math.imul(h2 ^ (h2 >>> 16 | 0), -2048144789) ^ (Math.imul(next_h1 ^ (next_h1 >>> 13 | 0), -1028477387) | 0);
  const _p = next_h2 & 2097151;
  const hash53 = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt(_p >>> 0)) * 4294967296n) + BigInt.asUintN(64, BigInt(next_h1 >>> 0)));
  const len36 = _M0FP37xmatrix8web__mbt22cache__history__models17int64__to__base36(BigInt.asUintN(64, BigInt(len)));
  const hash36 = _M0FP37xmatrix8web__mbt22cache__history__models17int64__to__base36(hash53);
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _p$2 = "\u0000";
  _string_builder.val = `${_string_builder.val}${_p$2}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, len36);
  const _p$3 = ":";
  _string_builder.val = `${_string_builder.val}${_p$3}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, hash36);
  return _string_builder.val;
}
function _M0FP37xmatrix8web__mbt22cache__history__models41tvm__select__invocation__placeholder__ids(entries) {
  const selected = new _M0TPB5ArrayGsE([], 0);
  const same_summons = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.length) {
      _L: {
        const e = i >>> 0 < entries.length ? entries[i] : $oob();
        if (!e.hasPrior) {
          break _L;
        }
        if (e.sameRevision) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(selected, e.id);
        } else {
          if (!e.priorRecalled && (!e.currentRecalled && (e.currentSummons.length > 0 && e.priorSummons === e.currentSummons))) {
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(same_summons, e.id);
          }
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtPlaceholderSelection(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(selected.buf, 0, selected.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(same_summons.buf, 0, same_summons.len)));
}
function _M0FP37xmatrix8web__mbt22cache__history__models23tvm__held__scope__reuse(same_channel, prev_ids, next_ids) {
  if (!same_channel) {
    return false;
  }
  if (next_ids.length === 0 && prev_ids.length > 0) {
    return false;
  }
  const _bind = [];
  const held = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < prev_ids.length) {
      _M0MPB3Map3setGsbE(held, i >>> 0 < prev_ids.length ? prev_ids[i] : $oob(), true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < next_ids.length) {
      if (!_M0MPB3Map8containsGsbE(held, i >>> 0 < next_ids.length ? next_ids[i] : $oob())) {
        return false;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt22cache__history__models36tvm__select__prioritized__scope__idsN3addS1982(_env, id) {
  const seen_count = _env._3;
  const seen = _env._2;
  const valid = _env._1;
  const limit = _env._0;
  if (seen_count.val >= limit || (_M0MPB3Map8containsGsbE(seen, id) || !_M0MPB3Map8containsGsbE(valid, id))) {
    return undefined;
  }
  _M0MPB3Map3setGsbE(seen, id, true);
  seen_count.val = seen_count.val + 1 | 0;
}
function _M0FP37xmatrix8web__mbt22cache__history__models36tvm__select__prioritized__scope__ids(all_ids, visible_ids, previous_ids, prefetch_page_size, limit) {
  if (all_ids.length === 0 || limit <= 0) {
    return [];
  }
  const _bind = [];
  const valid = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const unique_all = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < all_ids.length) {
      const id = i >>> 0 < all_ids.length ? all_ids[i] : $oob();
      if (id.length > 0 && !_M0MPB3Map8containsGsbE(valid, id)) {
        _M0MPB3Map3setGsbE(valid, id, true);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(unique_all, id);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const seen_count = new _M0TPB8MutLocalGiE(0);
  const _env = { _0: limit, _1: valid, _2: seen, _3: seen_count };
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < visible_ids.length) {
      _M0FP37xmatrix8web__mbt22cache__history__models36tvm__select__prioritized__scope__idsN3addS1982(_env, i >>> 0 < visible_ids.length ? visible_ids[i] : $oob());
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const prefetch_start = unique_all.len > prefetch_page_size ? unique_all.len - prefetch_page_size | 0 : 0;
  let _tmp$3 = unique_all.len - 1 | 0;
  while (true) {
    const i = _tmp$3;
    if (i >= prefetch_start) {
      if (i < 0 || i >= unique_all.len) {
        $panic();
      }
      _M0FP37xmatrix8web__mbt22cache__history__models36tvm__select__prioritized__scope__idsN3addS1982(_env, unique_all.buf[i]);
      _tmp$3 = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < previous_ids.length) {
      _M0FP37xmatrix8web__mbt22cache__history__models36tvm__select__prioritized__scope__idsN3addS1982(_env, i >>> 0 < previous_ids.length ? previous_ids[i] : $oob());
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp$5 = 0;
  while (true) {
    const i = _tmp$5;
    if (i < unique_all.len) {
      if (i < 0 || i >= unique_all.len) {
        $panic();
      }
      const id = unique_all.buf[i];
      if (_M0MPB3Map8containsGsbE(seen, id)) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, id);
      }
      _tmp$5 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt22cache__history__models34tvm__collect__visible__row__scopesN8add__invS2015(_env, id, is_src) {
  const seen_inv = _env._3;
  const valid = _env._2;
  const max_invocation_ids = _env._1;
  const invocation_ids = _env._0;
  if (!is_src || (invocation_ids.len >= max_invocation_ids || (id.length === 0 || (_M0MPB3Map8containsGsbE(seen_inv, id) || !_M0MPB3Map8containsGsbE(valid, id))))) {
    return undefined;
  }
  _M0MPB3Map3setGsbE(seen_inv, id, true);
  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(invocation_ids, id);
}
function _M0FP37xmatrix8web__mbt22cache__history__models34tvm__collect__visible__row__scopesN5visitS2016(_env, item) {
  const valid = _env._3;
  const seen_agent = _env._2;
  const _env$2 = _env._1;
  const agent_ids = _env._0;
  _M0FP37xmatrix8web__mbt22cache__history__models34tvm__collect__visible__row__scopesN8add__invS2015(_env$2, item.id, item.isInvocationSource);
  if (item.isEligibleAgent && (item.agentMessageId.length > 0 && (!_M0MPB3Map8containsGsbE(seen_agent, item.agentMessageId) && _M0MPB3Map8containsGsbE(valid, item.agentMessageId)))) {
    _M0MPB3Map3setGsbE(seen_agent, item.agentMessageId, true);
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(agent_ids, item.agentMessageId);
  }
  if (item.parentId.length > 0) {
    _M0FP37xmatrix8web__mbt22cache__history__models34tvm__collect__visible__row__scopesN8add__invS2015(_env$2, item.parentId, item.parentIsInvocationSource);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8web__mbt22cache__history__models34tvm__collect__visible__row__scopes(items, valid_timeline_ids, max_invocation_ids) {
  const _bind = [];
  const valid = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < valid_timeline_ids.length) {
      _M0MPB3Map3setGsbE(valid, i >>> 0 < valid_timeline_ids.length ? valid_timeline_ids[i] : $oob(), true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const invocation_ids = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = [];
  const seen_inv = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const agent_ids = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = [];
  const seen_agent = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const _env = { _0: invocation_ids, _1: max_invocation_ids, _2: valid, _3: seen_inv };
  const _env$2 = { _0: agent_ids, _1: _env, _2: seen_agent, _3: valid };
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < items.length) {
      if (!(i >>> 0 < items.length ? items[i] : $oob()).isSecondaryFold) {
        _M0FP37xmatrix8web__mbt22cache__history__models34tvm__collect__visible__row__scopesN5visitS2016(_env$2, i >>> 0 < items.length ? items[i] : $oob());
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < items.length) {
      if ((i >>> 0 < items.length ? items[i] : $oob()).isSecondaryFold) {
        _M0FP37xmatrix8web__mbt22cache__history__models34tvm__collect__visible__row__scopesN5visitS2016(_env$2, i >>> 0 < items.length ? items[i] : $oob());
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models19MbtVisibleRowScopes(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(invocation_ids.buf, 0, invocation_ids.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(agent_ids.buf, 0, agent_ids.len)));
}
function _M0FP37xmatrix8web__mbt22cache__history__models38tvm__resolve__next__first__item__index(same_channel, prev_item_ids, prev_member_keys, next_item_ids, next_member_keys, current_first_item_index, default_index) {
  if (!same_channel) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtFirstItemIndexResult(0, default_index);
  }
  const prev_len = prev_item_ids.length;
  const next_len = next_item_ids.length;
  if (prev_len === 0 || next_len === 0) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtFirstItemIndexResult(0, current_first_item_index);
  }
  const first_prev_id = 0 >>> 0 < prev_item_ids.length ? prev_item_ids[0] : $oob();
  let exact_offset = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < next_len) {
      if ((i >>> 0 < next_item_ids.length ? next_item_ids[i] : $oob()) === first_prev_id) {
        exact_offset = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (exact_offset > 0 && (exact_offset + prev_len | 0) <= next_len) {
    let all_match = true;
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < prev_len) {
        const _tmp$3 = exact_offset + i | 0;
        const _p = _tmp$3 >>> 0 < next_item_ids.length ? next_item_ids[_tmp$3] : $oob();
        const _p$2 = i >>> 0 < prev_item_ids.length ? prev_item_ids[i] : $oob();
        if (!(_p === _p$2)) {
          all_match = false;
          break;
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (all_match) {
      const prepended = exact_offset < current_first_item_index ? exact_offset : current_first_item_index;
      return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtFirstItemIndexResult(prepended, current_first_item_index - prepended | 0);
    }
  }
  const _bind = [];
  const next_index_by_key = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  let _tmp$2 = 0;
  while (true) {
    const row_idx = _tmp$2;
    if (row_idx < next_member_keys.length) {
      const keys = row_idx >>> 0 < next_member_keys.length ? next_member_keys[row_idx] : $oob();
      let _tmp$3 = 0;
      while (true) {
        const j = _tmp$3;
        if (j < keys.length) {
          const k = j >>> 0 < keys.length ? keys[j] : $oob();
          if (!_M0MPB3Map8containsGsiE(next_index_by_key, k)) {
            _M0MPB3Map3setGsiE(next_index_by_key, k, row_idx);
          }
          _tmp$3 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp$2 = row_idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const matched_prev = new _M0TPB5ArrayGiE([], 0);
  const matched_next = new _M0TPB5ArrayGiE([], 0);
  const matched_shift = new _M0TPB5ArrayGiE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const prev_idx = _tmp$3;
    if (prev_idx < prev_len) {
      let found_idx = -1;
      if (prev_idx < prev_member_keys.length) {
        const keys = prev_idx >>> 0 < prev_member_keys.length ? prev_member_keys[prev_idx] : $oob();
        let _tmp$4 = 0;
        while (true) {
          const j = _tmp$4;
          if (j < keys.length) {
            const _bind$2 = _M0MPB3Map3getGsiE(next_index_by_key, j >>> 0 < keys.length ? keys[j] : $oob());
            if (_bind$2 === undefined) {
            } else {
              const _Some = _bind$2;
              const _cand = _Some;
              found_idx = _cand;
              break;
            }
            _tmp$4 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      } else {
        const _bind$2 = _M0MPB3Map3getGsiE(next_index_by_key, prev_idx >>> 0 < prev_item_ids.length ? prev_item_ids[prev_idx] : $oob());
        if (_bind$2 === undefined) {
        } else {
          const _Some = _bind$2;
          const _cand = _Some;
          found_idx = _cand;
        }
      }
      if (found_idx >= 0) {
        _M0MPC15array5Array4pushGiE(matched_prev, prev_idx);
        _M0MPC15array5Array4pushGiE(matched_next, found_idx);
        _M0MPC15array5Array4pushGiE(matched_shift, found_idx - prev_idx | 0);
      }
      _tmp$3 = prev_idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const matched_len = matched_prev.len;
  const all_survived = matched_len === prev_len;
  const majority_survived = matched_len >= 2 && (Math.imul(matched_len, 2) | 0) >= prev_len;
  if (!all_survived && !majority_survived) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtFirstItemIndexResult(0, current_first_item_index);
  }
  let _tmp$4;
  if (0 >= matched_prev.len) {
    $panic();
  }
  if (matched_prev.buf[0] === 0) {
    if (0 >= matched_next.len) {
      $panic();
    }
    _tmp$4 = matched_next.buf[0] === 0;
  } else {
    _tmp$4 = false;
  }
  if (_tmp$4) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtFirstItemIndexResult(0, current_first_item_index);
  }
  const _bind$2 = [];
  const shift_counts = _M0MPB3Map3MapGiiE(new _M0TPB9ArrayViewGUiiEE(_bind$2, 0, 0), undefined);
  const _bind$3 = [];
  const shift_earliest = _M0MPB3Map3MapGiiE(new _M0TPB9ArrayViewGUiiEE(_bind$3, 0, 0), undefined);
  const distinct_shifts = new _M0TPB5ArrayGiE([], 0);
  let _tmp$5 = 0;
  while (true) {
    const i = _tmp$5;
    if (i < matched_len) {
      _L: {
        if (i < 0 || i >= matched_shift.len) {
          $panic();
        }
        const sh = matched_shift.buf[i];
        if (sh <= 0) {
          break _L;
        }
        const _bind$4 = _M0MPB3Map3getGiiE(shift_counts, sh);
        if (_bind$4 === undefined) {
          _M0MPB3Map3setGiiE(shift_counts, sh, 1);
          if (i < 0 || i >= matched_prev.len) {
            $panic();
          }
          _M0MPB3Map3setGiiE(shift_earliest, sh, matched_prev.buf[i]);
          _M0MPC15array5Array4pushGiE(distinct_shifts, sh);
        } else {
          const _Some = _bind$4;
          const _c = _Some;
          _M0MPB3Map3setGiiE(shift_counts, sh, _c + 1 | 0);
        }
        break _L;
      }
      _tmp$5 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let best_shift = 0;
  let best_count = 0;
  let best_earliest = 2147483647;
  let _tmp$6 = 0;
  while (true) {
    const i = _tmp$6;
    if (i < distinct_shifts.len) {
      if (i < 0 || i >= distinct_shifts.len) {
        $panic();
      }
      const sh = distinct_shifts.buf[i];
      const cnt = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGiiE(shift_counts, sh), 0);
      const earliest = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGiiE(shift_earliest, sh), 2147483647);
      if (cnt > best_count || cnt === best_count && earliest < best_earliest) {
        best_shift = sh;
        best_count = cnt;
        best_earliest = earliest;
      }
      _tmp$6 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (best_shift <= 0 || !all_survived && best_count < 2) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtFirstItemIndexResult(0, current_first_item_index);
  }
  const prepended = best_shift < current_first_item_index ? best_shift : current_first_item_index;
  return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtFirstItemIndexResult(prepended, current_first_item_index - prepended | 0);
}
function _M0FP37xmatrix8web__mbt22cache__history__models43tvm__has__non__tail__row__structure__change(same_channel, prev_item_ids, next_item_ids) {
  if (!same_channel || (prev_item_ids.length === 0 || next_item_ids.length === 0)) {
    return false;
  }
  const shared = prev_item_ids.length < next_item_ids.length ? prev_item_ids.length : next_item_ids.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < shared) {
      const _p = i >>> 0 < prev_item_ids.length ? prev_item_ids[i] : $oob();
      const _p$2 = i >>> 0 < next_item_ids.length ? next_item_ids[i] : $oob();
      if (!(_p === _p$2)) {
        return true;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix8web__mbt22cache__history__models40tvm__assign__stable__timeline__row__keys(rows, prev_member_ids, prev_member_keys) {
  const _bind = [];
  const prev_map = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const prev_len = prev_member_ids.length < prev_member_keys.length ? prev_member_ids.length : prev_member_keys.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < prev_len) {
      _M0MPB3Map3setGssE(prev_map, i >>> 0 < prev_member_ids.length ? prev_member_ids[i] : $oob(), i >>> 0 < prev_member_keys.length ? prev_member_keys[i] : $oob());
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const row_keys = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models13MbtRowKeyPairE([], 0);
  const _bind$2 = [];
  const claimed = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const next_by_member = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models13MbtRowKeyPairE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < rows.length) {
      const row = i >>> 0 < rows.length ? rows[i] : $oob();
      if (!row.hasConnectorCalls) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(row_keys, new _M0TP37xmatrix8web__mbt22cache__history__models13MbtRowKeyPair(row.id, row.id));
        _M0MPB3Map3setGsbE(claimed, row.id, true);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < rows.length) {
      _L: {
        const row = i >>> 0 < rows.length ? rows[i] : $oob();
        if (!row.hasConnectorCalls) {
          break _L;
        }
        const _bind$3 = _M0MPB3Map3getGssE(prev_map, row.firstCallId);
        let candidate;
        if (_bind$3 === undefined) {
          candidate = _M0MPB3Map3getGssE(prev_map, row.lastCallId);
        } else {
          const _Some = _bind$3;
          const _k = _Some;
          candidate = _k;
        }
        let key;
        _L$2: {
          _L$3: {
            if (candidate === undefined) {
              break _L$3;
            } else {
              const _Some = candidate;
              const _c = _Some;
              if (!_M0MPB3Map8containsGsbE(claimed, _c)) {
                key = _c;
              } else {
                break _L$3;
              }
            }
            break _L$2;
          }
          if (!_M0MPB3Map8containsGsbE(claimed, row.id)) {
            key = row.id;
          } else {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, row.id);
            const _p = ":";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, row.lastCallId);
            const base = _string_builder.val;
            let k = base;
            let suffix = 1;
            while (true) {
              if (_M0MPB3Map8containsGsbE(claimed, k)) {
                const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, base);
                const _p$2 = ":";
                _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
                _M0MPB13StringBuilder13write__objectGiE(_string_builder$2, suffix);
                k = _string_builder$2.val;
                suffix = suffix + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            key = k;
          }
        }
        _M0MPB3Map3setGsbE(claimed, key, true);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(row_keys, new _M0TP37xmatrix8web__mbt22cache__history__models13MbtRowKeyPair(row.id, key));
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(next_by_member, new _M0TP37xmatrix8web__mbt22cache__history__models13MbtRowKeyPair(row.firstCallId, key));
        const _p = row.lastCallId;
        const _p$2 = row.firstCallId;
        if (!(_p === _p$2)) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(next_by_member, new _M0TP37xmatrix8web__mbt22cache__history__models13MbtRowKeyPair(row.lastCallId, key));
        }
        break _L;
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models22MbtStableRowKeysResult(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models13MbtRowKeyPairE(row_keys.buf, 0, row_keys.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models13MbtRowKeyPairE(next_by_member.buf, 0, next_by_member.len)));
}
function _M0FP37xmatrix8web__mbt22cache__history__models36tvm__estimate__timeline__row__height(recalled, is_work_activity, is_folded_or_connector, github_slip_visible_count, body, attachment_count) {
  if (recalled) {
    return 32;
  }
  if (is_work_activity) {
    return 26;
  }
  if (is_folded_or_connector) {
    return 38;
  }
  if (github_slip_visible_count > 0) {
    const extra = github_slip_visible_count - 1 | 0;
    const clamped_extra = extra > 4 ? 4 : extra;
    return 96 + (Math.imul(clamped_extra, 32) | 0) | 0;
  }
  const len = body.length;
  let lines = 0;
  let line_len = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < body.length ? body.charCodeAt(i) : $oob()) === 10) {
        const _tmp$2 = lines;
        let _tmp$3;
        if (line_len <= 46) {
          _tmp$3 = 1;
        } else {
          if (46 === 0) {
            $panic();
          }
          _tmp$3 = (line_len + 45 | 0) / 46 | 0;
        }
        lines = _tmp$2 + _tmp$3 | 0;
        line_len = 0;
      } else {
        line_len = line_len + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _tmp$2 = lines;
  let _tmp$3;
  if (line_len <= 46) {
    _tmp$3 = 1;
  } else {
    if (46 === 0) {
      $panic();
    }
    _tmp$3 = (line_len + 45 | 0) / 46 | 0;
  }
  lines = _tmp$2 + _tmp$3 | 0;
  const raw = (28 + (Math.imul(lines, 22) | 0) | 0) + (Math.imul(attachment_count, 160) | 0) | 0;
  return raw < 44 ? 44 : raw > 960 ? 960 : raw;
}
function _M0FP37xmatrix8web__mbt22cache__history__models34tvm__compute__exposed__high__water(entries, fallback_channel_id) {
  const _bind = [];
  const hw = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind, 0, 0), undefined);
  const order = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.length) {
      _L: {
        const e = i >>> 0 < entries.length ? entries[i] : $oob();
        const cid = e.channelId.length > 0 ? e.channelId : fallback_channel_id;
        let _tmp$2;
        if (cid.length === 0) {
          _tmp$2 = true;
        } else {
          let _tmp$3;
          const _p = e.sequence;
          if (_p !== _p) {
            _tmp$3 = true;
          } else {
            let _tmp$4;
            const _p$2 = e.sequence;
            if (_p$2 > _M0FPB18double__max__value || _p$2 < _M0FPB18double__min__value) {
              _tmp$4 = true;
            } else {
              _tmp$4 = e.sequence <= 0;
            }
            _tmp$3 = _tmp$4;
          }
          _tmp$2 = _tmp$3;
        }
        if (_tmp$2) {
          break _L;
        }
        const _bind$2 = _M0MPB3Map3getGsdE(hw, cid);
        if (_bind$2.$tag === 1) {
          const _Some = _bind$2;
          const _prev = _Some._0;
          if (e.sequence > _prev) {
            _M0MPB3Map3setGsdE(hw, cid, e.sequence);
          }
        } else {
          _M0MPB3Map3setGsdE(hw, cid, e.sequence);
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(order, cid);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models19MbtChannelHighWaterE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < order.len) {
      if (i < 0 || i >= order.len) {
        $panic();
      }
      const cid = order.buf[i];
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, new _M0TP37xmatrix8web__mbt22cache__history__models19MbtChannelHighWater(cid, _M0MPC16option6Option10unwrap__orGdE(_M0MPB3Map3getGsdE(hw, cid), 0)));
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models19MbtChannelHighWaterE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt22cache__history__models24tvm__message__anchor__id(message_id) {
  if (message_id.length > 0) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "message:";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, message_id);
    return _string_builder.val;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8web__mbt22cache__history__models24tvm__message__copy__text(body, is_event, author) {
  let _tmp;
  if (is_event) {
    const _p = "xMatrix";
    _tmp = !(author === _p);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, author);
    const _p = " - ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, body);
    return _string_builder.val;
  } else {
    return body;
  }
}
function _M0FP37xmatrix8web__mbt22cache__history__models32tvm__reaction__reactors__summary(reactor_identity_ids, reactor_labels, current_user_identity_id) {
  const n = reactor_identity_ids.length < reactor_labels.length ? reactor_identity_ids.length : reactor_labels.length;
  if (n === 0) {
    return "";
  }
  const names = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const label = (i >>> 0 < reactor_identity_ids.length ? reactor_identity_ids[i] : $oob()) === current_user_identity_id ? "You" : i >>> 0 < reactor_labels.length ? reactor_labels[i] : $oob();
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(names, label);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (n === 1) {
    if (0 >= names.len) {
      $panic();
    }
    return names.buf[0];
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < (n - 1 | 0)) {
      if (i > 0) {
        const _p = ", ";
        buf.val = `${buf.val}${_p}`;
      }
      if (i < 0 || i >= names.len) {
        $panic();
      }
      const _p = names.buf[i];
      buf.val = `${buf.val}${_p}`;
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p = " and ";
  buf.val = `${buf.val}${_p}`;
  const _bind = n - 1 | 0;
  if (_bind < 0 || _bind >= names.len) {
    $panic();
  }
  const _p$2 = names.buf[_bind];
  buf.val = `${buf.val}${_p$2}`;
  return buf.val;
}
function _M0FP37xmatrix8web__mbt22cache__history__models28tvm__attachment__copy__label(name, failed, copied) {
  const prefix = failed ? "Could not copy" : copied ? "Copied" : "Copy";
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, prefix);
  const _p = " ";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
  return _string_builder.val;
}
function _M0FP37xmatrix8web__mbt22cache__history__models30tra__select__anchor__candidate(root_top, root_bottom, scroll_top, has_focused, focused_row_id, focused_top, focused_bottom, rows) {
  if (has_focused && (focused_bottom > root_top && focused_top < root_bottom)) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models18MbtAnchorSelection(focused_row_id, focused_top - root_top, scroll_top + focused_top, scroll_top, false, "", 0);
  }
  let has_chosen = false;
  let chosen_id = "";
  let chosen_offset = 0;
  let chosen_rect_top = 0;
  let has_clipped = false;
  let clipped_id = "";
  let clipped_offset = 0;
  let clipped_rect_top = 0;
  let has_backup = false;
  let backup_id = "";
  let backup_doc_top = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < rows.length) {
      _L: {
        const row = i >>> 0 < rows.length ? rows[i] : $oob();
        const offset = row.contentTop - root_top;
        if (row.contentBottom <= root_top) {
          break _L;
        }
        if (row.contentTop >= root_bottom && has_clipped) {
          break;
        }
        if (!has_chosen) {
          if (row.contentTop >= root_top - 1) {
            has_chosen = true;
            chosen_id = row.rowId;
            chosen_offset = offset;
            chosen_rect_top = row.contentTop;
          } else {
            if (!has_clipped) {
              has_clipped = true;
              clipped_id = row.rowId;
              clipped_offset = row.rowTop - root_top;
              clipped_rect_top = row.contentTop;
            }
          }
          break _L;
        }
        if (row.contentTop < root_bottom) {
          has_backup = true;
          backup_id = row.rowId;
          backup_doc_top = scroll_top + row.contentTop;
        }
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (has_chosen) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models18MbtAnchorSelection(chosen_id, chosen_offset, scroll_top + chosen_rect_top, scroll_top, has_backup, backup_id, backup_doc_top);
  }
  if (has_clipped) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models18MbtAnchorSelection(clipped_id, clipped_offset, scroll_top + clipped_rect_top, scroll_top, has_backup, backup_id, backup_doc_top);
  }
  return undefined;
}
function _M0FP37xmatrix8web__mbt22cache__history__models36tra__compute__scroll__delta__outcome(delta, before, after, scroll_height, client_height) {
  const applied = after - before;
  let max_scroll_top;
  if (scroll_height > 0) {
    const raw = scroll_height - client_height;
    max_scroll_top = raw > 0 ? raw : 0;
  } else {
    max_scroll_top = 0;
  }
  const hit_top = delta < 0 && (scroll_height > 0 && after <= 0.5);
  const hit_bottom = delta > 0 && (max_scroll_top > 0 && after >= max_scroll_top - 1);
  return new _M0TP37xmatrix8web__mbt22cache__history__models21MbtScrollDeltaOutcome(applied, Math.abs(delta - applied) >= 1, hit_top || hit_bottom);
}
function _M0FP37xmatrix8web__mbt22cache__history__models35tra__credit__browser__bottom__clamp(scroll_top, scroll_height, client_height, held_scroll_top, held_viewport_doc_top, scroll_delta, layout_delta, is_prepend, user_input_during_prepend) {
  const raw_max = scroll_height - client_height;
  const max_scroll_top = raw_max > 0 ? raw_max : 0;
  const at_clamp_bound = scroll_top >= max_scroll_top - 1 && held_scroll_top > max_scroll_top + 0.5;
  const passive_shrink_clamp = is_prepend && (!user_input_during_prepend && scroll_delta >= layout_delta - 2);
  if (scroll_delta <= -0.5 && (layout_delta <= -0.5 && (at_clamp_bound || passive_shrink_clamp))) {
    const clamped_delta = scroll_top - held_scroll_top;
    return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtBottomClampResult(true, clamped_delta, scroll_top, held_viewport_doc_top + clamped_delta, 0, layout_delta - clamped_delta);
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtBottomClampResult(false, 0, held_scroll_top, held_viewport_doc_top, scroll_delta, layout_delta);
}
function _M0FP37xmatrix8web__mbt22cache__history__models36tra__plan__layout__correction__state(correction, applied, clamped, hit_bound, is_prepend, prev_prepend_corrected, after_scroll_top, prev_held_viewport_doc_top) {
  const mark_corrected = is_prepend && (!clamped || correction >= 0);
  return new _M0TP37xmatrix8web__mbt22cache__history__models24MbtLayoutCorrectionState(prev_prepend_corrected || mark_corrected, mark_corrected, !hit_bound, after_scroll_top, prev_held_viewport_doc_top + applied);
}
function _M0FP37xmatrix8web__mbt22cache__history__models27tra__compute__header__shift(held_viewport_doc_top, held_scroll_top, current_content_top) {
  const before_content_top = held_viewport_doc_top - held_scroll_top;
  const viewport_shift = current_content_top - before_content_top;
  return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtHeaderShiftResult(viewport_shift, Math.abs(viewport_shift) >= 0.5);
}
function _M0FP37xmatrix8web__mbt22cache__history__models36tra__compute__idle__recapture__delay(now, ios_input_until, pointer_held, touch_held, tail_ms) {
  if (pointer_held || touch_held) {
    return _M0MPC16double6Double7to__int(tail_ms);
  }
  const remaining = _M0MPC16double6Double4ceil(ios_input_until - now) + 2;
  const delay = tail_ms > remaining ? tail_ms : remaining;
  return _M0MPC16double6Double7to__int(delay);
}
function _M0FP37xmatrix8web__mbt22cache__history__models23tra__plan__settle__tick(now, last_activity_at, last_input_at, max_ms, settle_ms, has_content, layout_delta, ios_user_scrolling, input_needs_paint) {
  if (has_content && (now - last_input_at <= max_ms && (Math.abs(layout_delta) >= 0.5 && !ios_user_scrolling))) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtSettleTickPlan("reconcile_and_reschedule", _M0MPC16double6Double7to__int(settle_ms));
  }
  const idle = now - last_activity_at;
  if (idle < settle_ms) {
    const rem = settle_ms - idle;
    const delay = rem > 0 ? _M0MPC16double6Double7to__int(rem) : 0;
    return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtSettleTickPlan("reschedule", delay);
  }
  if (input_needs_paint) {
    return _M0FP37xmatrix8web__mbt22cache__history__models23tra__plan__settle__tickN6recordS2275;
  }
  return _M0FP37xmatrix8web__mbt22cache__history__models23tra__plan__settle__tickN6recordS2276;
}
function _M0FP37xmatrix8web__mbt22cache__history__models22tra__plan__user__input(event_type, pointer_buttons, now, prev_pointer_held, prev_touch_held, prev_ios_input_until, scrolling_moves_no_rows, is_prepend, tail_ms) {
  if (event_type === "pointermove" && pointer_buttons === 0) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models16MbtUserInputPlan(true, prev_pointer_held, prev_touch_held, prev_ios_input_until, false, false);
  }
  const next_pointer_held = prev_pointer_held || event_type === "pointerdown";
  const next_touch_held = prev_touch_held || (event_type === "touchstart" || event_type === "touchmove");
  const candidate_until = now + tail_ms;
  let next_ios_until = prev_ios_input_until;
  let should_release = false;
  let _tmp;
  if (scrolling_moves_no_rows) {
    const _p = "keydown";
    _tmp = !(event_type === _p);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    if (candidate_until > next_ios_until) {
      next_ios_until = candidate_until;
    }
    if (is_prepend) {
      should_release = true;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models16MbtUserInputPlan(false, next_pointer_held, next_touch_held, next_ios_until, should_release, is_prepend && !should_release);
}
function _M0FP37xmatrix8web__mbt22cache__history__models30tra__plan__hold__layout__delta(scroll_top, content_top, held_viewport_doc_top) {
  const layout_delta = scroll_top + content_top - held_viewport_doc_top;
  return new _M0TP37xmatrix8web__mbt22cache__history__models19MbtHoldLayoutResult(layout_delta, Math.abs(layout_delta) >= 0.5);
}
function _M0FP37xmatrix8web__mbt22cache__history__models21prd__diff__class__for(kind, is_block, is_current) {
  if (kind === "added") {
    if (is_block) {
      if (is_current) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix8web__mbt22cache__history__models22diff__block__bar__base);
        const _p = " page-diff-added is-block is-current rounded-[4px] bg-[oklch(0.62_0.14_148/0.20)] after:w-[4px] after:bg-[oklch(0.48_0.14_148)]";
        _string_builder.val = `${_string_builder.val}${_p}`;
        return _string_builder.val;
      } else {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix8web__mbt22cache__history__models22diff__block__bar__base);
        const _p = " page-diff-added is-block rounded-[4px] bg-[oklch(0.62_0.14_148/0.11)] after:bg-[oklch(0.48_0.14_148)]";
        _string_builder.val = `${_string_builder.val}${_p}`;
        return _string_builder.val;
      }
    } else {
      return is_current ? "page-diff-added is-current rounded-[3px] px-[2px] bg-[oklch(0.62_0.14_148/0.30)] text-[oklch(0.28_0.115_148)] dark:bg-[oklch(0.62_0.14_148/0.34)] dark:text-[oklch(0.84_0.12_148)] shadow-[inset_0_-1.5px_0_oklch(0.46_0.14_148/0.72)] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]" : "page-diff-added rounded-[3px] px-[2px] bg-[oklch(0.62_0.14_148/0.17)] text-[oklch(0.28_0.115_148)] dark:bg-[oklch(0.62_0.14_148/0.22)] dark:text-[oklch(0.84_0.12_148)] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]";
    }
  } else {
    if (kind === "removed") {
      if (is_block) {
        if (is_current) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix8web__mbt22cache__history__models22diff__block__bar__base);
          const _p = " page-diff-removed is-block is-current rounded-[4px] px-[6px] py-[2px] my-[0.25em] bg-[oklch(0.58_0.17_24/0.18)] text-[oklch(0.44_0.155_24)] dark:text-[oklch(0.76_0.14_24)] line-through select-none [&>:first-child]:mt-0 [&>:last-child]:mb-0 after:w-[4px] after:bg-[oklch(0.53_0.175_24)]";
          _string_builder.val = `${_string_builder.val}${_p}`;
          return _string_builder.val;
        } else {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix8web__mbt22cache__history__models22diff__block__bar__base);
          const _p = " page-diff-removed is-block rounded-[4px] px-[6px] py-[2px] my-[0.25em] bg-[oklch(0.58_0.17_24/0.10)] text-[oklch(0.44_0.155_24)] dark:text-[oklch(0.76_0.14_24)] line-through select-none [&>:first-child]:mt-0 [&>:last-child]:mb-0 after:bg-[oklch(0.53_0.175_24)]";
          _string_builder.val = `${_string_builder.val}${_p}`;
          return _string_builder.val;
        }
      } else {
        return is_current ? "page-diff-removed is-current rounded-[3px] px-[2px] mr-[0.2em] bg-[oklch(0.58_0.17_24/0.24)] text-[oklch(0.44_0.155_24)] dark:text-[oklch(0.76_0.14_24)] line-through whitespace-pre-wrap select-none [box-decoration-break:clone] [-webkit-box-decoration-break:clone]" : "page-diff-removed rounded-[3px] px-[2px] mr-[0.2em] bg-[oklch(0.58_0.17_24/0.13)] text-[oklch(0.44_0.155_24)] dark:text-[oklch(0.76_0.14_24)] line-through whitespace-pre-wrap select-none [box-decoration-break:clone] [-webkit-box-decoration-break:clone]";
      }
    } else {
      if (is_current) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix8web__mbt22cache__history__models22diff__block__bar__base);
        const _p = " page-diff-changed-block is-current rounded-[4px] bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_7%,transparent)] after:w-[4px] after:bg-[var(--m-ink-attention,var(--accent))]";
        _string_builder.val = `${_string_builder.val}${_p}`;
        return _string_builder.val;
      } else {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix8web__mbt22cache__history__models22diff__block__bar__base);
        const _p = " page-diff-changed-block after:bg-[var(--m-ink-attention,var(--accent))]";
        _string_builder.val = `${_string_builder.val}${_p}`;
        return _string_builder.val;
      }
    }
  }
}
function _M0FP37xmatrix8web__mbt22cache__history__models33prd__compute__scroll__target__top(container_top, container_height, target_top, target_height, target_width, scroll_top, scroll_height, client_height) {
  if (container_height <= 0 || target_height <= 0 && target_width <= 0) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models19MbtDiffScrollTarget(false, false, scroll_top);
  }
  const half = (container_height - target_height) / 2;
  const offset = half > 24 ? half : 24;
  const desired_top = container_top + offset;
  const raw_max = scroll_height - client_height;
  const max_scroll = raw_max > 0 ? raw_max : 0;
  const candidate = scroll_top + (target_top - desired_top);
  const clamped = candidate < 0 ? 0 : candidate > max_scroll ? max_scroll : candidate;
  return new _M0TP37xmatrix8web__mbt22cache__history__models19MbtDiffScrollTarget(true, Math.abs(clamped - scroll_top) >= 0.5, clamped);
}
function _M0FP37xmatrix8web__mbt22cache__history__models28prd__overlaps__active__range(starts, ends, from, to) {
  const n = starts.length < ends.length ? starts.length : ends.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if ((i >>> 0 < starts.length ? starts[i] : $oob()) < to && (i >>> 0 < ends.length ? ends[i] : $oob()) > from) {
        return true;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix8web__mbt22cache__history__models30prd__plan__textblock__segments(content_start, content_end, added_froms, added_tos, added_indices, removed_ats) {
  const pts = new _M0TPB5ArrayGiE([content_start, content_end], 2);
  const add_len = added_froms.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < add_len) {
      const _p = i >>> 0 < added_froms.length ? added_froms[i] : $oob();
      _M0MPC15array5Array4pushGiE(pts, _p < content_start ? content_start : _p > content_end ? content_end : _p);
      const _p$2 = i >>> 0 < added_tos.length ? added_tos[i] : $oob();
      _M0MPC15array5Array4pushGiE(pts, _p$2 < content_start ? content_start : _p$2 > content_end ? content_end : _p$2);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < removed_ats.length) {
      const _p = i >>> 0 < removed_ats.length ? removed_ats[i] : $oob();
      _M0MPC15array5Array4pushGiE(pts, _p < content_start ? content_start : _p > content_end ? content_end : _p);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3 = 1;
  while (true) {
    const i = _tmp$3;
    if (i < pts.len) {
      if (i < 0 || i >= pts.len) {
        $panic();
      }
      const key = pts.buf[i];
      let j = i - 1 | 0;
      while (true) {
        let _tmp$4;
        if (j >= 0) {
          const _bind = j;
          if (_bind < 0 || _bind >= pts.len) {
            $panic();
          }
          _tmp$4 = pts.buf[_bind] > key;
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          const _bind = j + 1 | 0;
          const _bind$2 = j;
          if (_bind$2 < 0 || _bind$2 >= pts.len) {
            $panic();
          }
          const _bind$3 = pts.buf[_bind$2];
          if (_bind < 0 || _bind >= pts.len) {
            $panic();
          }
          pts.buf[_bind] = _bind$3;
          j = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind = j + 1 | 0;
      if (_bind < 0 || _bind >= pts.len) {
        $panic();
      }
      pts.buf[_bind] = key;
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const sorted = new _M0TPB5ArrayGiE([], 0);
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < pts.len) {
      let _tmp$5;
      if (sorted.len === 0) {
        _tmp$5 = true;
      } else {
        if (i < 0 || i >= pts.len) {
          $panic();
        }
        const _tmp$6 = pts.buf[i];
        const _bind = sorted.len - 1 | 0;
        if (_bind < 0 || _bind >= sorted.len) {
          $panic();
        }
        _tmp$5 = _tmp$6 !== sorted.buf[_bind];
      }
      if (_tmp$5) {
        if (i < 0 || i >= pts.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGiE(sorted, pts.buf[i]);
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models23MbtTextblockDiffSegmentE([], 0);
  let _tmp$5 = 0;
  while (true) {
    const i = _tmp$5;
    if ((i + 1 | 0) < sorted.len) {
      _L: {
        if (i < 0 || i >= sorted.len) {
          $panic();
        }
        const start = sorted.buf[i];
        const _bind = i + 1 | 0;
        if (_bind < 0 || _bind >= sorted.len) {
          $panic();
        }
        const end = sorted.buf[_bind];
        if (end <= start) {
          break _L;
        }
        let hit_idx = -1;
        let _tmp$6 = 0;
        while (true) {
          const j = _tmp$6;
          if (j < add_len) {
            if ((j >>> 0 < added_froms.length ? added_froms[j] : $oob()) <= start && (j >>> 0 < added_tos.length ? added_tos[j] : $oob()) >= end) {
              hit_idx = j >>> 0 < added_indices.length ? added_indices[j] : $oob();
              break;
            }
            _tmp$6 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, new _M0TP37xmatrix8web__mbt22cache__history__models23MbtTextblockDiffSegment(start, end, hit_idx >= 0, hit_idx >= 0 ? hit_idx : 0));
        break _L;
      }
      _tmp$5 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models23MbtTextblockDiffSegmentE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt22cache__history__models23prd__clamp__diff__index(raw, count) {
  if (count <= 0 || raw <= 0) {
    return 0;
  }
  return raw >= count ? count - 1 | 0 : raw;
}
function _M0FP37xmatrix8web__mbt22cache__history__models23prd__plan__view__update(has_baseline, ready, hunk_count, prev_ready, doc_changed, visible, has_explicit_scroll, explicit_smooth, baseline_matches_scrolled, current, prev_sig) {
  const clear_scroll_state = !has_baseline;
  const schedule_relay = has_baseline && (prev_ready && doc_changed);
  const scroll_action = visible ? (has_explicit_scroll && hunk_count > 0 ? (explicit_smooth ? "explicit_smooth" : "explicit_instant") : has_baseline && (ready && (hunk_count > 0 && !baseline_matches_scrolled)) ? "initial_instant" : "none") : "none";
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGiE(_string_builder, hunk_count);
  const _p = ":";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGiE(_string_builder, current);
  const _p$2 = ":";
  _string_builder.val = `${_string_builder.val}${_p$2}`;
  _M0MPB13StringBuilder13write__objectGbE(_string_builder, ready);
  const sig = _string_builder.val;
  return new _M0TP37xmatrix8web__mbt22cache__history__models21MbtDiffViewUpdatePlan(clear_scroll_state, schedule_relay, scroll_action, sig, !(sig === prev_sig));
}
function _M0FP37xmatrix8web__mbt22cache__history__models29prd__plan__show__recent__diff(same_baseline, has_baseline, has_initial_current, initial_current, prev_current, skip_initial_scroll) {
  if (same_baseline) {
    if (has_baseline && (has_initial_current && prev_current !== initial_current)) {
      return _M0FP37xmatrix8web__mbt22cache__history__models29prd__plan__show__recent__diffN6recordS2395;
    }
    return _M0FP37xmatrix8web__mbt22cache__history__models29prd__plan__show__recent__diffN6recordS2396;
  }
  const scroll_act = !has_baseline ? "keep" : skip_initial_scroll ? "delete" : "set_instant";
  return new _M0TP37xmatrix8web__mbt22cache__history__models21MbtShowRecentDiffPlan("set_baseline", scroll_act);
}
function _M0FP37xmatrix8web__mbt22cache__history__models36pom__find__suggested__actions__index(is_written, call_counts) {
  const n = is_written.length < call_counts.length ? is_written.length : call_counts.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if ((i >>> 0 < is_written.length ? is_written[i] : $oob()) && (i >>> 0 < call_counts.length ? call_counts[i] : $oob()) > 0) {
        return i;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix8web__mbt22cache__history__models30pom__visible__harnesses__count(total, limit) {
  const clamped_limit = limit < 0 ? 0 : limit;
  return total <= clamped_limit ? new _M0TP37xmatrix8web__mbt22cache__history__models15MbtVisibleCount(total, 0) : new _M0TP37xmatrix8web__mbt22cache__history__models15MbtVisibleCount(clamped_limit, total - clamped_limit | 0);
}
function _M0FP37xmatrix8web__mbt22cache__history__models31pom__find__result__agent__index(author_kinds) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < author_kinds.length) {
      if ((i >>> 0 < author_kinds.length ? author_kinds[i] : $oob()) === "agent") {
        return i;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix8web__mbt22cache__history__models25pom__plan__phone__summary(has_live_digest, has_briefing, call_urgencies, behind) {
  if (has_live_digest) {
    return _M0FP37xmatrix8web__mbt22cache__history__models25pom__plan__phone__summaryN6recordS2415;
  }
  if (!has_briefing) {
    return _M0FP37xmatrix8web__mbt22cache__history__models25pom__plan__phone__summaryN6recordS2416;
  }
  let top_idx = call_urgencies.length > 0 ? 0 : -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < call_urgencies.length) {
      if ((i >>> 0 < call_urgencies.length ? call_urgencies[i] : $oob()) === "now") {
        top_idx = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models19MbtPhoneSummaryPlan("briefing", top_idx, behind === "writing");
}
function _M0FP37xmatrix8web__mbt22cache__history__models31pom__normalize__system__machine(is_online, is_stalled, has_working_on, working_on, active_runs, has_load_alert) {
  if (!is_online) {
    return _M0FP37xmatrix8web__mbt22cache__history__models31pom__normalize__system__machineN6recordS2424;
  }
  const raw_working = has_working_on ? working_on : active_runs;
  return new _M0TP37xmatrix8web__mbt22cache__history__models26MbtNormalizedSystemMachine(true, is_stalled, raw_working > 0 ? raw_working : 0, has_load_alert);
}
function _M0FP37xmatrix8web__mbt22cache__history__models16is__ascii__alnum(c) {
  return c >= 48 && c <= 57 || (c >= 65 && c <= 90 || c >= 97 && c <= 122);
}
function _M0FP37xmatrix8web__mbt22cache__history__models18is__provider__char(c) {
  return _M0FP37xmatrix8web__mbt22cache__history__models16is__ascii__alnum(c) || (c === 95 || c === 45);
}
function _M0FP37xmatrix8web__mbt22cache__history__models14is__repo__char(c) {
  return _M0FP37xmatrix8web__mbt22cache__history__models16is__ascii__alnum(c) || (c === 95 || (c === 46 || c === 45));
}
function _M0FP37xmatrix8web__mbt22cache__history__models23is__valid__provider__id(s) {
  const len = s.length;
  if (len === 0 || len > 64) {
    return false;
  }
  if (!_M0FP37xmatrix8web__mbt22cache__history__models16is__ascii__alnum(0 >>> 0 < s.length ? s.charCodeAt(0) : $oob())) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (!_M0FP37xmatrix8web__mbt22cache__history__models18is__provider__char(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt22cache__history__models23is__external__url__stop(c) {
  return _M0FP37xmatrix8web__mbt22cache__history__models13is__ascii__ws(c) || (c === 60 || (c === 62 || (c === 40 || (c === 41 || (c === 91 || (c === 93 || (c === 34 || (c === 39 || c === 96))))))));
}
function _M0FP37xmatrix8web__mbt22cache__history__models24is__trailing__url__punct(c) {
  return c === 46 || (c === 44 || (c === 59 || (c === 58 || (c === 33 || (c === 63 || (c === 12290 || (c === 65292 || (c === 65307 || (c === 65306 || (c === 65281 || (c === 65311 || (c === 65289 || (c === 12305 || (c === 12303 || c === 12299))))))))))))));
}
function _M0FP37xmatrix8web__mbt22cache__history__models17match__ci__prefix(s, start, lower_prefix) {
  const plen = lower_prefix.length;
  if ((start + plen | 0) > s.length) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < plen) {
      const _tmp$2 = start + i | 0;
      const c = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
      const lc = c >= 65 && c <= 90 ? (c + 32 | 0) & 65535 : c;
      if (lc !== (i >>> 0 < lower_prefix.length ? lower_prefix.charCodeAt(i) : $oob())) {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt22cache__history__models19match__http__prefix(s, start) {
  if (_M0FP37xmatrix8web__mbt22cache__history__models17match__ci__prefix(s, start, "https://")) {
    return 8;
  }
  if (_M0FP37xmatrix8web__mbt22cache__history__models17match__ci__prefix(s, start, "http://")) {
    return 7;
  }
  return 0;
}
function _M0FP37xmatrix8web__mbt22cache__history__models22parse__github__url__at(s, start, kind_seg) {
  const scheme_len = _M0FP37xmatrix8web__mbt22cache__history__models19match__http__prefix(s, start);
  if (scheme_len === 0) {
    return undefined;
  }
  const host_start = start + scheme_len | 0;
  if (!_M0FP37xmatrix8web__mbt22cache__history__models17match__ci__prefix(s, host_start, "github.com/")) {
    return undefined;
  }
  const owner_start = host_start + 11 | 0;
  const len = s.length;
  let i = owner_start;
  while (true) {
    let _tmp;
    if (i < len) {
      const _tmp$2 = i;
      _tmp = _M0FP37xmatrix8web__mbt22cache__history__models14is__repo__char(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp;
  if (i === owner_start) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (i >= len) {
      _tmp$2 = true;
    } else {
      const _tmp$3 = i;
      _tmp$2 = (_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob()) !== 47;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return undefined;
  }
  const repo_start = i + 1 | 0;
  i = repo_start;
  while (true) {
    let _tmp$2;
    if (i < len) {
      const _tmp$3 = i;
      _tmp$2 = _M0FP37xmatrix8web__mbt22cache__history__models14is__repo__char(_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob());
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (i === repo_start || i >= len) {
    return undefined;
  }
  const repo_end = i;
  if (!_M0FP37xmatrix8web__mbt22cache__history__models17match__ci__prefix(s, repo_end, kind_seg)) {
    return undefined;
  }
  const num_start = repo_end + kind_seg.length | 0;
  if (num_start >= len) {
    return undefined;
  }
  const first_digit = num_start >>> 0 < s.length ? s.charCodeAt(num_start) : $oob();
  if (first_digit < 49 || first_digit > 57) {
    return undefined;
  }
  i = num_start + 1 | 0;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      const d = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
      if (d >= 48 && d <= 57) {
        i = i + 1 | 0;
      } else {
        break;
      }
      continue;
    } else {
      break;
    }
  }
  const num_end = i;
  if (num_end < len) {
    const next_c = num_end >>> 0 < s.length ? s.charCodeAt(num_end) : $oob();
    if (next_c !== 47 && (next_c !== 63 && (next_c !== 35 && (!_M0FP37xmatrix8web__mbt22cache__history__models13is__ascii__ws(next_c) && (next_c !== 41 && (next_c !== 93 && next_c !== 62)))))) {
      return undefined;
    }
  }
  const repo = _M0FP37xmatrix8web__mbt22cache__history__models12ascii__lower(s.substring(owner_start, repo_end));
  const num = s.substring(num_start, num_end);
  return { _0: repo, _1: num, _2: num_end };
}
function _M0FP37xmatrix8web__mbt22cache__history__models34fie__parse__connector__embed__href(href) {
  if (!_M0MPC16string6String11has__prefix(href, _M0FP37xmatrix8web__mbt22cache__history__models34fie__parse__connector__embed__hrefN6recordS2471)) {
    return undefined;
  }
  const provider = _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(href.substring(18, href.length));
  return _M0FP37xmatrix8web__mbt22cache__history__models23is__valid__provider__id(provider) ? _M0FP37xmatrix8web__mbt22cache__history__models12ascii__lower(provider) : undefined;
}
function _M0FP37xmatrix8web__mbt22cache__history__models34fie__parse__connector__embed__code(text) {
  const trimmed = _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(text);
  if (!_M0FP37xmatrix8web__mbt22cache__history__models17match__ci__prefix(trimmed, 0, "connector:")) {
    return undefined;
  }
  const provider = trimmed.substring(10, trimmed.length);
  return _M0FP37xmatrix8web__mbt22cache__history__models23is__valid__provider__id(provider) ? _M0FP37xmatrix8web__mbt22cache__history__models12ascii__lower(provider) : undefined;
}
function _M0FP37xmatrix8web__mbt22cache__history__models26fie__normalize__embed__url(raw) {
  const t = _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(raw);
  let end = t.length;
  while (true) {
    let _tmp;
    if (end > 0) {
      const _tmp$2 = end - 1 | 0;
      _tmp = _M0FP37xmatrix8web__mbt22cache__history__models24is__trailing__url__punct(_tmp$2 >>> 0 < t.length ? t.charCodeAt(_tmp$2) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      end = end - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (end === 0) {
    return undefined;
  }
  const s = t.substring(0, end);
  const scheme_len = _M0FP37xmatrix8web__mbt22cache__history__models19match__http__prefix(s, 0);
  if (scheme_len === 0) {
    return undefined;
  }
  const is_https = scheme_len === 8;
  const protocol = is_https ? "https:" : "http:";
  const len = s.length;
  let _tmp = scheme_len;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c <= 32 || (c === 60 || c === 62)) {
        return undefined;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let auth_end = len;
  let _tmp$2 = scheme_len;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c === 47 || (c === 63 || c === 35)) {
        auth_end = i;
        break;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (auth_end <= scheme_len) {
    return undefined;
  }
  let host_start = scheme_len;
  let _tmp$3 = scheme_len;
  while (true) {
    const i = _tmp$3;
    if (i < auth_end) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === 64) {
        host_start = i + 1 | 0;
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (host_start >= auth_end) {
    return undefined;
  }
  let host = _M0FP37xmatrix8web__mbt22cache__history__models12ascii__lower(s.substring(host_start, auth_end));
  if (is_https && _M0MPC16string6String11has__suffix(host, _M0FP37xmatrix8web__mbt22cache__history__models26fie__normalize__embed__urlN6recordS2477)) {
    host = host.substring(0, host.length - 4 | 0);
  } else {
    if (!is_https && _M0MPC16string6String11has__suffix(host, _M0FP37xmatrix8web__mbt22cache__history__models26fie__normalize__embed__urlN6recordS2478)) {
      host = host.substring(0, host.length - 3 | 0);
    }
  }
  if (host.length === 0) {
    return undefined;
  }
  let hash_pos = len;
  let _tmp$4 = auth_end;
  while (true) {
    const i = _tmp$4;
    if (i < len) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === 35) {
        hash_pos = i;
        break;
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let query_pos = hash_pos;
  let _tmp$5 = auth_end;
  while (true) {
    const i = _tmp$5;
    if (i < hash_pos) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === 63) {
        query_pos = i;
        break;
      }
      _tmp$5 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const raw_path = auth_end < query_pos ? s.substring(auth_end, query_pos) : "/";
  let path_end = raw_path.length;
  while (true) {
    let _tmp$6;
    if (path_end > 0) {
      const _tmp$7 = path_end - 1 | 0;
      _tmp$6 = (_tmp$7 >>> 0 < raw_path.length ? raw_path.charCodeAt(_tmp$7) : $oob()) === 47;
    } else {
      _tmp$6 = false;
    }
    if (_tmp$6) {
      path_end = path_end - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const pathname = path_end === 0 ? "/" : raw_path.substring(0, path_end);
  let search;
  if (query_pos < hash_pos) {
    const q = s.substring(query_pos, hash_pos);
    search = q === "?" ? "" : q;
  } else {
    search = "";
  }
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, protocol);
  const _p = "//";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, host);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, pathname);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, search);
  return _string_builder.val;
}
function _M0FP37xmatrix8web__mbt22cache__history__models32fie__parse__github__pr__url__key(url) {
  const trimmed = _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(url);
  const _bind = _M0FP37xmatrix8web__mbt22cache__history__models22parse__github__url__at(trimmed, 0, "/pull/");
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _x = _Some;
    const _repo = _x._0;
    const _num = _x._1;
    const _end_pos = _x._2;
    if (_end_pos < trimmed.length) {
      const next_c = _end_pos >>> 0 < trimmed.length ? trimmed.charCodeAt(_end_pos) : $oob();
      if (next_c !== 47 && (next_c !== 63 && next_c !== 35)) {
        return undefined;
      }
    }
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "pr:";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, _repo);
    const _p$2 = "#";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, _num);
    return _string_builder.val;
  }
}
function _M0FP37xmatrix8web__mbt22cache__history__models33fie__parse__github__run__url__key(url) {
  const trimmed = _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(url);
  const _bind = _M0FP37xmatrix8web__mbt22cache__history__models22parse__github__url__at(trimmed, 0, "/actions/runs/");
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _x = _Some;
    const _num = _x._1;
    const _end_pos = _x._2;
    if (_end_pos < trimmed.length) {
      const next_c = _end_pos >>> 0 < trimmed.length ? trimmed.charCodeAt(_end_pos) : $oob();
      if (next_c !== 47 && (next_c !== 63 && next_c !== 35)) {
        return undefined;
      }
    }
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "run:";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, _num);
    return _string_builder.val;
  }
}
function _M0FP37xmatrix8web__mbt22cache__history__models36fie__parse__github__run__message__id(message_id) {
  if (!_M0FP37xmatrix8web__mbt22cache__history__models17match__ci__prefix(message_id, 0, "app:github:run:")) {
    return undefined;
  }
  const len = message_id.length;
  if (15 >= len) {
    return undefined;
  }
  const first = 15 >>> 0 < message_id.length ? message_id.charCodeAt(15) : $oob();
  if (first < 49 || first > 57) {
    return undefined;
  }
  let i = 16;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < message_id.length ? message_id.charCodeAt(_tmp) : $oob();
      if (c >= 48 && c <= 57) {
        i = i + 1 | 0;
      } else {
        break;
      }
      continue;
    } else {
      break;
    }
  }
  let _tmp;
  if (i >= len) {
    _tmp = true;
  } else {
    const _tmp$2 = i;
    _tmp = (_tmp$2 >>> 0 < message_id.length ? message_id.charCodeAt(_tmp$2) : $oob()) !== 58;
  }
  if (_tmp) {
    return undefined;
  }
  const num = message_id.substring(15, i);
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _p = "run:";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, num);
  return _string_builder.val;
}
function _M0FP37xmatrix8web__mbt22cache__history__models31fie__extract__text__embed__refsN7add__ghS2539(_env, k) {
  const gh_out = _env._1;
  const gh_seen = _env._0;
  if (!_M0MPB3Map8containsGsbE(gh_seen, k)) {
    _M0MPB3Map3setGsbE(gh_seen, k, true);
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(gh_out, k);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8web__mbt22cache__history__models31fie__extract__text__embed__refsN9add__connS2540(_env, p) {
  const conn_out = _env._1;
  const conn_seen = _env._0;
  if (!_M0MPB3Map8containsGsbE(conn_seen, p)) {
    _M0MPB3Map3setGsbE(conn_seen, p, true);
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(conn_out, p);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8web__mbt22cache__history__models31fie__extract__text__embed__refs(body, include_connector_refs) {
  const _bind = [];
  const gh_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const gh_out = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = [];
  const conn_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const conn_out = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = [];
  const url_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const url_out = new _M0TPB5ArrayGsE([], 0);
  const _env = { _0: gh_seen, _1: gh_out };
  const _env$2 = { _0: conn_seen, _1: conn_out };
  const len = body.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < body.length ? body.charCodeAt(_tmp) : $oob();
      if (c === 104 || c === 72) {
        const scheme_len = _M0FP37xmatrix8web__mbt22cache__history__models19match__http__prefix(body, i);
        if (scheme_len > 0) {
          const _bind$4 = _M0FP37xmatrix8web__mbt22cache__history__models22parse__github__url__at(body, i, "/pull/");
          if (_bind$4 === undefined) {
          } else {
            const _Some = _bind$4;
            const _x = _Some;
            const _repo = _x._0;
            const _num = _x._1;
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "pr:";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, _repo);
            const _p$2 = "#";
            _string_builder.val = `${_string_builder.val}${_p$2}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, _num);
            _M0FP37xmatrix8web__mbt22cache__history__models31fie__extract__text__embed__refsN7add__ghS2539(_env, _string_builder.val);
          }
          const _bind$5 = _M0FP37xmatrix8web__mbt22cache__history__models22parse__github__url__at(body, i, "/actions/runs/");
          if (_bind$5 === undefined) {
          } else {
            const _Some = _bind$5;
            const _x = _Some;
            const _num = _x._1;
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "run:";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, _num);
            _M0FP37xmatrix8web__mbt22cache__history__models31fie__extract__text__embed__refsN7add__ghS2539(_env, _string_builder.val);
          }
          let end = i + scheme_len | 0;
          while (true) {
            let _tmp$2;
            if (end < len) {
              const _tmp$3 = end;
              _tmp$2 = !_M0FP37xmatrix8web__mbt22cache__history__models23is__external__url__stop(_tmp$3 >>> 0 < body.length ? body.charCodeAt(_tmp$3) : $oob());
            } else {
              _tmp$2 = false;
            }
            if (_tmp$2) {
              end = end + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const raw_url = body.substring(i, end);
          const _bind$6 = _M0FP37xmatrix8web__mbt22cache__history__models26fie__normalize__embed__url(raw_url);
          if (_bind$6 === undefined) {
          } else {
            const _Some = _bind$6;
            const _norm = _Some;
            if (!_M0MPB3Map8containsGsbE(url_seen, _norm)) {
              _M0MPB3Map3setGsbE(url_seen, _norm, true);
              _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(url_out, _norm);
            }
          }
          i = end;
          continue;
        }
      }
      if (include_connector_refs) {
        if ((c === 120 || c === 88) && _M0FP37xmatrix8web__mbt22cache__history__models17match__ci__prefix(body, i, "xmatrix:connector/")) {
          const pstart = i + 18 | 0;
          if (pstart < len && _M0FP37xmatrix8web__mbt22cache__history__models16is__ascii__alnum(pstart >>> 0 < body.length ? body.charCodeAt(pstart) : $oob())) {
            let pend = pstart + 1 | 0;
            while (true) {
              let _tmp$2;
              if (pend < len) {
                const _tmp$3 = pend;
                _tmp$2 = _M0FP37xmatrix8web__mbt22cache__history__models18is__provider__char(_tmp$3 >>> 0 < body.length ? body.charCodeAt(_tmp$3) : $oob());
              } else {
                _tmp$2 = false;
              }
              if (_tmp$2) {
                pend = pend + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            const plen = pend - pstart | 0;
            if (plen <= 64) {
              _M0FP37xmatrix8web__mbt22cache__history__models31fie__extract__text__embed__refsN9add__connS2540(_env$2, _M0FP37xmatrix8web__mbt22cache__history__models12ascii__lower(body.substring(pstart, pend)));
            }
            i = pend;
            continue;
          }
        }
        if (c === 96 && _M0FP37xmatrix8web__mbt22cache__history__models17match__ci__prefix(body, i + 1 | 0, "connector:")) {
          const pstart = i + 11 | 0;
          if (pstart < len && _M0FP37xmatrix8web__mbt22cache__history__models16is__ascii__alnum(pstart >>> 0 < body.length ? body.charCodeAt(pstart) : $oob())) {
            let pend = pstart + 1 | 0;
            while (true) {
              let _tmp$2;
              if (pend < len) {
                const _tmp$3 = pend;
                _tmp$2 = _M0FP37xmatrix8web__mbt22cache__history__models18is__provider__char(_tmp$3 >>> 0 < body.length ? body.charCodeAt(_tmp$3) : $oob());
              } else {
                _tmp$2 = false;
              }
              if (_tmp$2) {
                pend = pend + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            const plen = pend - pstart | 0;
            let _tmp$2;
            if (plen <= 64) {
              let _tmp$3;
              if (pend < len) {
                const _tmp$4 = pend;
                _tmp$3 = (_tmp$4 >>> 0 < body.length ? body.charCodeAt(_tmp$4) : $oob()) === 96;
              } else {
                _tmp$3 = false;
              }
              _tmp$2 = _tmp$3;
            } else {
              _tmp$2 = false;
            }
            if (_tmp$2) {
              _M0FP37xmatrix8web__mbt22cache__history__models31fie__extract__text__embed__refsN9add__connS2540(_env$2, _M0FP37xmatrix8web__mbt22cache__history__models12ascii__lower(body.substring(pstart, pend)));
              i = pend + 1 | 0;
              continue;
            }
          }
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models25MbtExtractedTextEmbedRefs(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(gh_out.buf, 0, gh_out.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(conn_out.buf, 0, conn_out.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(url_out.buf, 0, url_out.len)));
}
function _M0FP37xmatrix8web__mbt22cache__history__models26fie__collapse__plain__text(raw) {
  return _M0FP37xmatrix8web__mbt22cache__history__models20collapse__whitespace(raw);
}
function _M0FP37xmatrix8web__mbt22cache__history__models28resolve__cursor__anchor__idx(paragraphs, excerpt, has_char_offset, raw_char_offset) {
  const len = paragraphs.length;
  if (len === 0) {
    return -1;
  }
  const valid_offset = has_char_offset && (!(raw_char_offset !== raw_char_offset) && !(raw_char_offset > _M0FPB18double__max__value || raw_char_offset < _M0FPB18double__min__value));
  const char_offset = valid_offset ? (raw_char_offset < 0 ? 0 : raw_char_offset) : 0;
  if (excerpt.length > 0) {
    const matches = new _M0TPB5ArrayGiE([], 0);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        _L: {
          const text = (i >>> 0 < paragraphs.length ? paragraphs[i] : $oob()).plainText;
          if (text.length === 0) {
            break _L;
          }
          if (_M0MPC16string6String8contains(text, new _M0TPC16string10StringView(excerpt, 0, excerpt.length)) || text.length >= 16 && _M0MPC16string6String8contains(excerpt, new _M0TPC16string10StringView(text, 0, text.length))) {
            _M0MPC15array5Array4pushGiE(matches, i);
          }
          break _L;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (matches.len === 1) {
      if (0 >= matches.len) {
        $panic();
      }
      return matches.buf[0];
    }
    if (matches.len > 1) {
      if (!valid_offset) {
        if (0 >= matches.len) {
          $panic();
        }
        return matches.buf[0];
      }
      if (0 >= matches.len) {
        $panic();
      }
      let best = matches.buf[0];
      const _tmp$2 = best;
      const _p = _tmp$2 >>> 0 < paragraphs.length ? paragraphs[_tmp$2] : $oob();
      let best_dist = Math.abs((_p.hasSourceEnd ? _p.offset + 0 : _p.textStart + 0) - char_offset);
      let _tmp$3 = 1;
      while (true) {
        const i = _tmp$3;
        if (i < matches.len) {
          if (i < 0 || i >= matches.len) {
            $panic();
          }
          const idx = matches.buf[i];
          const _p$2 = idx >>> 0 < paragraphs.length ? paragraphs[idx] : $oob();
          const dist = Math.abs((_p$2.hasSourceEnd ? _p$2.offset + 0 : _p$2.textStart + 0) - char_offset);
          if (dist < best_dist) {
            best = idx;
            best_dist = dist;
          }
          _tmp$3 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return best;
    }
  }
  if (!valid_offset) {
    return -1;
  }
  if ((0 >>> 0 < paragraphs.length ? paragraphs[0] : $oob()).hasSourceEnd) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const p = i >>> 0 < paragraphs.length ? paragraphs[i] : $oob();
        const hi = p.hasSourceEnd ? p.sourceEnd : p.offset;
        if (char_offset >= p.offset + 0 && char_offset <= hi + 0) {
          return i;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let preceding = 0;
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < len) {
        if ((i >>> 0 < paragraphs.length ? paragraphs[i] : $oob()).offset + 0 <= char_offset) {
          preceding = i;
        } else {
          break;
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return preceding;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const p = i >>> 0 < paragraphs.length ? paragraphs[i] : $oob();
      if (char_offset >= p.textStart + 0 && char_offset <= p.textEnd + 0) {
        return i;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let preceding = 0;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      if ((i >>> 0 < paragraphs.length ? paragraphs[i] : $oob()).textStart + 0 <= char_offset) {
        preceding = i;
      } else {
        break;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return preceding;
}
function _M0FP37xmatrix8web__mbt22cache__history__models28fie__plan__paragraph__embeds(paragraphs, memory_keys, edit_page_ids_lower, edit_message_ids, edit_anchor_has, edit_anchor_block_ids, edit_anchor_excerpts, edit_anchor_has_offset, edit_anchor_offsets, github_keys_by_item, conn_providers_by_item, conn_urls_by_item) {
  const mem_len = memory_keys.length;
  const edit_len = edit_page_ids_lower.length;
  const gh_len = github_keys_by_item.length;
  const conn_len = conn_providers_by_item.length;
  const para_len = paragraphs.length;
  const placed_mem = $make_array_len_and_init(mem_len, false);
  const placed_edit = $make_array_len_and_init(edit_len, false);
  const placed_gh = $make_array_len_and_init(gh_len, false);
  const placed_conn = $make_array_len_and_init(conn_len, false);
  const slot_mem = new _M0TPB5ArrayGRPB5ArrayGiEE([], 0);
  const slot_edit = new _M0TPB5ArrayGRPB5ArrayGiEE([], 0);
  const slot_gh = new _M0TPB5ArrayGRPB5ArrayGiEE([], 0);
  const slot_conn = new _M0TPB5ArrayGRPB5ArrayGiEE([], 0);
  let _tmp = 0;
  while (true) {
    const _i = _tmp;
    if (_i < para_len) {
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(slot_mem, new _M0TPB5ArrayGiE([], 0));
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(slot_edit, new _M0TPB5ArrayGiE([], 0));
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(slot_gh, new _M0TPB5ArrayGiE([], 0));
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(slot_conn, new _M0TPB5ArrayGiE([], 0));
      _tmp = _i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const para_idx = _tmp$2;
    if (para_idx < para_len) {
      const para = para_idx >>> 0 < paragraphs.length ? paragraphs[para_idx] : $oob();
      if (para.memoryKeys.length > 0) {
        const _bind = [];
        const set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
        let _tmp$3 = 0;
        while (true) {
          const j = _tmp$3;
          if (j < para.memoryKeys.length) {
            const _tmp$4 = para.memoryKeys;
            _M0MPB3Map3setGsbE(set, j >>> 0 < _tmp$4.length ? _tmp$4[j] : $oob(), true);
            _tmp$3 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$4 = 0;
        while (true) {
          const i = _tmp$4;
          if (i < mem_len) {
            if (!(i >>> 0 < placed_mem.length ? placed_mem[i] : $oob()) && _M0MPB3Map8containsGsbE(set, i >>> 0 < memory_keys.length ? memory_keys[i] : $oob())) {
              if (i >>> 0 < placed_mem.length) {
                placed_mem[i] = true;
              } else {
                $oob();
              }
              if (para_idx < 0 || para_idx >= slot_mem.len) {
                $panic();
              }
              _M0MPC15array5Array4pushGiE(slot_mem.buf[para_idx], i);
            }
            _tmp$4 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      if (para.pageIds.length > 0) {
        const _bind = [];
        const set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
        let _tmp$3 = 0;
        while (true) {
          const j = _tmp$3;
          if (j < para.pageIds.length) {
            const _tmp$4 = para.pageIds;
            _M0MPB3Map3setGsbE(set, j >>> 0 < _tmp$4.length ? _tmp$4[j] : $oob(), true);
            _tmp$3 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$4 = 0;
        while (true) {
          const i = _tmp$4;
          if (i < edit_len) {
            if (!(i >>> 0 < placed_edit.length ? placed_edit[i] : $oob()) && _M0MPB3Map8containsGsbE(set, i >>> 0 < edit_page_ids_lower.length ? edit_page_ids_lower[i] : $oob())) {
              if (i >>> 0 < placed_edit.length) {
                placed_edit[i] = true;
              } else {
                $oob();
              }
              if (para_idx < 0 || para_idx >= slot_edit.len) {
                $panic();
              }
              _M0MPC15array5Array4pushGiE(slot_edit.buf[para_idx], i);
            }
            _tmp$4 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      if (para.githubKeys.length > 0) {
        const _bind = [];
        const set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
        let _tmp$3 = 0;
        while (true) {
          const j = _tmp$3;
          if (j < para.githubKeys.length) {
            const _tmp$4 = para.githubKeys;
            _M0MPB3Map3setGsbE(set, j >>> 0 < _tmp$4.length ? _tmp$4[j] : $oob(), true);
            _tmp$3 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$4 = 0;
        while (true) {
          const i = _tmp$4;
          if (i < gh_len) {
            _L: {
              if (i >>> 0 < placed_gh.length ? placed_gh[i] : $oob()) {
                break _L;
              }
              const keys = i >>> 0 < github_keys_by_item.length ? github_keys_by_item[i] : $oob();
              let hit = false;
              let _tmp$5 = 0;
              while (true) {
                const k = _tmp$5;
                if (k < keys.length) {
                  if (_M0MPB3Map8containsGsbE(set, k >>> 0 < keys.length ? keys[k] : $oob())) {
                    hit = true;
                    break;
                  }
                  _tmp$5 = k + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              if (hit) {
                if (i >>> 0 < placed_gh.length) {
                  placed_gh[i] = true;
                } else {
                  $oob();
                }
                if (para_idx < 0 || para_idx >= slot_gh.len) {
                  $panic();
                }
                _M0MPC15array5Array4pushGiE(slot_gh.buf[para_idx], i);
              }
              break _L;
            }
            _tmp$4 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      if (para.connectorProviders.length > 0 || para.urls.length > 0) {
        const _bind = [];
        const prov_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
        let _tmp$3 = 0;
        while (true) {
          const j = _tmp$3;
          if (j < para.connectorProviders.length) {
            const _tmp$4 = para.connectorProviders;
            _M0MPB3Map3setGsbE(prov_set, j >>> 0 < _tmp$4.length ? _tmp$4[j] : $oob(), true);
            _tmp$3 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$2 = [];
        const url_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
        let _tmp$4 = 0;
        while (true) {
          const j = _tmp$4;
          if (j < para.urls.length) {
            const _tmp$5 = para.urls;
            _M0MPB3Map3setGsbE(url_set, j >>> 0 < _tmp$5.length ? _tmp$5[j] : $oob(), true);
            _tmp$4 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$5 = 0;
        while (true) {
          const i = _tmp$5;
          if (i < conn_len) {
            _L: {
              if (i >>> 0 < placed_conn.length ? placed_conn[i] : $oob()) {
                break _L;
              }
              const provs = i >>> 0 < conn_providers_by_item.length ? conn_providers_by_item[i] : $oob();
              let hit = false;
              let _tmp$6 = 0;
              while (true) {
                const k = _tmp$6;
                if (k < provs.length) {
                  if (_M0MPB3Map8containsGsbE(prov_set, k >>> 0 < provs.length ? provs[k] : $oob())) {
                    hit = true;
                    break;
                  }
                  _tmp$6 = k + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              if (!hit && i < conn_urls_by_item.length) {
                const urls = i >>> 0 < conn_urls_by_item.length ? conn_urls_by_item[i] : $oob();
                let _tmp$7 = 0;
                while (true) {
                  const k = _tmp$7;
                  if (k < urls.length) {
                    if (_M0MPB3Map8containsGsbE(url_set, k >>> 0 < urls.length ? urls[k] : $oob())) {
                      hit = true;
                      break;
                    }
                    _tmp$7 = k + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
              }
              if (hit) {
                if (i >>> 0 < placed_conn.length) {
                  placed_conn[i] = true;
                } else {
                  $oob();
                }
                if (para_idx < 0 || para_idx >= slot_conn.len) {
                  $panic();
                }
                _M0MPC15array5Array4pushGiE(slot_conn.buf[para_idx], i);
              }
              break _L;
            }
            _tmp$5 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      _tmp$2 = para_idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < edit_len) {
      _L: {
        if ((i >>> 0 < placed_edit.length ? placed_edit[i] : $oob()) || (i >= edit_anchor_has.length || !(i >>> 0 < edit_anchor_has.length ? edit_anchor_has[i] : $oob()))) {
          break _L;
        }
        const msg_id = i < edit_message_ids.length ? (i >>> 0 < edit_message_ids.length ? edit_message_ids[i] : $oob()) : "";
        const block_id = i < edit_anchor_block_ids.length ? (i >>> 0 < edit_anchor_block_ids.length ? edit_anchor_block_ids[i] : $oob()) : "";
        if (msg_id.length > 0 && !(block_id === msg_id)) {
          break _L;
        }
        const excerpt = i < edit_anchor_excerpts.length ? (i >>> 0 < edit_anchor_excerpts.length ? edit_anchor_excerpts[i] : $oob()) : "";
        const has_off = i < edit_anchor_has_offset.length && (i >>> 0 < edit_anchor_has_offset.length ? edit_anchor_has_offset[i] : $oob());
        const off = i < edit_anchor_offsets.length ? (i >>> 0 < edit_anchor_offsets.length ? edit_anchor_offsets[i] : $oob()) : 0;
        const target = _M0FP37xmatrix8web__mbt22cache__history__models28resolve__cursor__anchor__idx(paragraphs, excerpt, has_off, off);
        if (target >= 0) {
          if (i >>> 0 < placed_edit.length) {
            placed_edit[i] = true;
          } else {
            $oob();
          }
          if (target < 0 || target >= slot_edit.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGiE(slot_edit.buf[target], i);
        }
        break _L;
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const slots = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models20MbtParagraphSlotPlanE([], 0);
  let _tmp$4 = 0;
  while (true) {
    const para_idx = _tmp$4;
    if (para_idx < para_len) {
      _L: {
        let _tmp$5;
        if (para_idx < 0 || para_idx >= slot_mem.len) {
          $panic();
        }
        if (slot_mem.buf[para_idx].len === 0) {
          let _tmp$6;
          if (para_idx < 0 || para_idx >= slot_edit.len) {
            $panic();
          }
          if (slot_edit.buf[para_idx].len === 0) {
            let _tmp$7;
            if (para_idx < 0 || para_idx >= slot_gh.len) {
              $panic();
            }
            if (slot_gh.buf[para_idx].len === 0) {
              if (para_idx < 0 || para_idx >= slot_conn.len) {
                $panic();
              }
              _tmp$7 = slot_conn.buf[para_idx].len === 0;
            } else {
              _tmp$7 = false;
            }
            _tmp$6 = _tmp$7;
          } else {
            _tmp$6 = false;
          }
          _tmp$5 = _tmp$6;
        } else {
          _tmp$5 = false;
        }
        if (_tmp$5) {
          break _L;
        }
        if (para_idx < 0 || para_idx >= slot_mem.len) {
          $panic();
        }
        const _bind = slot_mem.buf[para_idx];
        const _tmp$6 = _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(_bind.buf, 0, _bind.len));
        if (para_idx < 0 || para_idx >= slot_edit.len) {
          $panic();
        }
        const _bind$2 = slot_edit.buf[para_idx];
        const _tmp$7 = _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(_bind$2.buf, 0, _bind$2.len));
        if (para_idx < 0 || para_idx >= slot_gh.len) {
          $panic();
        }
        const _bind$3 = slot_gh.buf[para_idx];
        const _tmp$8 = _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(_bind$3.buf, 0, _bind$3.len));
        if (para_idx < 0 || para_idx >= slot_conn.len) {
          $panic();
        }
        const _bind$4 = slot_conn.buf[para_idx];
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(slots, new _M0TP37xmatrix8web__mbt22cache__history__models20MbtParagraphSlotPlan(para_idx, _tmp$6, _tmp$7, _tmp$8, _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(_bind$4.buf, 0, _bind$4.len))));
        break _L;
      }
      _tmp$4 = para_idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const unplaced_mem = new _M0TPB5ArrayGiE([], 0);
  let _tmp$5 = 0;
  while (true) {
    const i = _tmp$5;
    if (i < mem_len) {
      if (!(i >>> 0 < placed_mem.length ? placed_mem[i] : $oob())) {
        _M0MPC15array5Array4pushGiE(unplaced_mem, i);
      }
      _tmp$5 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const unplaced_edit = new _M0TPB5ArrayGiE([], 0);
  let _tmp$6 = 0;
  while (true) {
    const i = _tmp$6;
    if (i < edit_len) {
      if (!(i >>> 0 < placed_edit.length ? placed_edit[i] : $oob())) {
        _M0MPC15array5Array4pushGiE(unplaced_edit, i);
      }
      _tmp$6 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const unplaced_gh = new _M0TPB5ArrayGiE([], 0);
  let _tmp$7 = 0;
  while (true) {
    const i = _tmp$7;
    if (i < gh_len) {
      if (!(i >>> 0 < placed_gh.length ? placed_gh[i] : $oob())) {
        _M0MPC15array5Array4pushGiE(unplaced_gh, i);
      }
      _tmp$7 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const unplaced_conn = new _M0TPB5ArrayGiE([], 0);
  let _tmp$8 = 0;
  while (true) {
    const i = _tmp$8;
    if (i < conn_len) {
      if (!(i >>> 0 < placed_conn.length ? placed_conn[i] : $oob())) {
        _M0MPC15array5Array4pushGiE(unplaced_conn, i);
      }
      _tmp$8 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models21MbtParagraphEmbedPlan(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models20MbtParagraphSlotPlanE(slots.buf, 0, slots.len)), _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(unplaced_mem.buf, 0, unplaced_mem.len)), _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(unplaced_edit.buf, 0, unplaced_edit.len)), _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(unplaced_gh.buf, 0, unplaced_gh.len)), _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(unplaced_conn.buf, 0, unplaced_conn.len)));
}
function _M0FP37xmatrix8web__mbt22cache__history__models21fie__build__slot__key(edit_page_ids, memory_keys, github_first_keys, connector_group_ids) {
  const parts = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < edit_page_ids.length) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "edit:";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, i >>> 0 < edit_page_ids.length ? edit_page_ids[i] : $oob());
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(parts, _string_builder.val);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < memory_keys.length) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "mem:";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, i >>> 0 < memory_keys.length ? memory_keys[i] : $oob());
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(parts, _string_builder.val);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < github_first_keys.length) {
      const k = i >>> 0 < github_first_keys.length ? github_first_keys[i] : $oob();
      let _tmp$4;
      if (k.length > 0) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "gh:";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, k);
        _tmp$4 = _string_builder.val;
      } else {
        _tmp$4 = "gh:slip";
      }
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(parts, _tmp$4);
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < connector_group_ids.length) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "conn:";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, i >>> 0 < connector_group_ids.length ? connector_group_ids[i] : $oob());
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(parts, _string_builder.val);
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp$5 = 0;
  while (true) {
    const i = _tmp$5;
    if (i < parts.len) {
      if (i > 0) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 124);
      }
      if (i < 0 || i >= parts.len) {
        $panic();
      }
      const _p = parts.buf[i];
      buf.val = `${buf.val}${_p}`;
      _tmp$5 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt22cache__history__models36cobc__advance__opening__frame__visit(prev_channel_id, prev_visit_id, prev_was_provisional, prev_has_head, prev_head, prev_has_rev, prev_rev, channel_id, is_provisional, live_has_head, live_head, live_has_rev, live_rev) {
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(prev_channel_id, channel_id)) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models24MbtOpeningFrameVisitNext(true, channel_id, prev_visit_id + 1 | 0, is_provisional, live_has_head, live_head, live_has_rev, live_rev);
  }
  const provisional_promoted = prev_was_provisional && !is_provisional;
  const initially_unresolved = !prev_has_head && (!prev_has_rev && (live_has_head || live_has_rev));
  if (provisional_promoted || initially_unresolved) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models24MbtOpeningFrameVisitNext(true, prev_channel_id, prev_visit_id, is_provisional, live_has_head, live_head, live_has_rev, live_rev);
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models24MbtOpeningFrameVisitNext(false, prev_channel_id, prev_visit_id, prev_was_provisional, prev_has_head, prev_head, prev_has_rev, prev_rev);
}
function _M0FP37xmatrix8web__mbt22cache__history__models35cobc__bundled__page__edits__ttl__ms(has_revision, versioned_ttl_ms, unversioned_ttl_ms) {
  return has_revision ? versioned_ttl_ms : unversioned_ttl_ms;
}
function _M0FP37xmatrix8web__mbt22cache__history__models26cobc__can__apply__sidecars(has_held, held_rev, has_incoming, incoming_rev) {
  if (!has_held) {
    return true;
  }
  if (!has_incoming) {
    return false;
  }
  return incoming_rev >= held_rev;
}
function _M0FP37xmatrix8web__mbt22cache__history__models39cobc__should__record__sidecar__revision(has_held, held_rev, incoming_rev) {
  return !(has_held && held_rev >= incoming_rev);
}
function _M0FP37xmatrix8web__mbt22cache__history__models34cobc__normalize__content__revision(has_value, value) {
  return has_value && (_M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(value) && value >= 0) ? new _M0TP37xmatrix8web__mbt22cache__history__models18MbtOptionalSafeInt(true, value) : _M0FP37xmatrix8web__mbt22cache__history__models34cobc__normalize__content__revisionN6recordS2772;
}
function _M0FP37xmatrix8web__mbt22cache__history__models32cobc__parse__page__revision__key(key, doc_page_id, doc_head_revision) {
  const len = key.length;
  let sep = -1;
  let _tmp = len - 1 | 0;
  while (true) {
    const i = _tmp;
    if (i >= 0) {
      if ((i >>> 0 < key.length ? key.charCodeAt(i) : $oob()) === 58) {
        sep = i;
        break;
      }
      _tmp = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const page_id = sep > 0 ? key.substring(0, sep) : doc_page_id;
  const parsed_rev = sep > 0 ? _M0FP37xmatrix8web__mbt22cache__history__models25parse__positive__int__str(key.substring(sep + 1 | 0, len)) : -1;
  const revision = parsed_rev > 0 ? parsed_rev + 0 : doc_head_revision;
  if (page_id.length === 0 || (!(doc_page_id === page_id) || (!_M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(revision) || revision <= 0))) {
    return _M0FP37xmatrix8web__mbt22cache__history__models32cobc__parse__page__revision__keyN6recordS2775;
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models19MbtParsedPageRevKey(true, page_id, revision);
}
function _M0FP37xmatrix8web__mbt22cache__history__models25cobc__merge__keyed__order(prev_keys, next_keys) {
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models17MbtMergeKeyedItemE([], 0);
  const _bind = [];
  const idx_by_key = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < prev_keys.length) {
      const k = i >>> 0 < prev_keys.length ? prev_keys[i] : $oob();
      const _bind$2 = _M0MPB3Map3getGsiE(idx_by_key, k);
      if (_bind$2 === undefined) {
        _M0MPB3Map3setGsiE(idx_by_key, k, out.len);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, new _M0TP37xmatrix8web__mbt22cache__history__models17MbtMergeKeyedItem(false, i));
      } else {
        const _Some = _bind$2;
        const _pos = _Some;
        const _bind$3 = new _M0TP37xmatrix8web__mbt22cache__history__models17MbtMergeKeyedItem(false, i);
        if (_pos < 0 || _pos >= out.len) {
          $panic();
        }
        out.buf[_pos] = _bind$3;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < next_keys.length) {
      const k = i >>> 0 < next_keys.length ? next_keys[i] : $oob();
      const _bind$2 = _M0MPB3Map3getGsiE(idx_by_key, k);
      if (_bind$2 === undefined) {
        _M0MPB3Map3setGsiE(idx_by_key, k, out.len);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, new _M0TP37xmatrix8web__mbt22cache__history__models17MbtMergeKeyedItem(true, i));
      } else {
        const _Some = _bind$2;
        const _pos = _Some;
        const _bind$3 = new _M0TP37xmatrix8web__mbt22cache__history__models17MbtMergeKeyedItem(true, i);
        if (_pos < 0 || _pos >= out.len) {
          $panic();
        }
        out.buf[_pos] = _bind$3;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models17MbtMergeKeyedItemE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt22cache__history__models28cobc__merge__unique__strings(prev, next) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < prev.length) {
      const s = i >>> 0 < prev.length ? prev[i] : $oob();
      if (!_M0MPB3Map8containsGsbE(seen, s)) {
        _M0MPB3Map3setGsbE(seen, s, true);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, s);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < next.length) {
      const s = i >>> 0 < next.length ? next[i] : $oob();
      if (!_M0MPB3Map8containsGsbE(seen, s)) {
        _M0MPB3Map3setGsbE(seen, s, true);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, s);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt22cache__history__models37cobc__plan__bundled__launches__update(now, ttl_ms, has_existing, existing_received_at, existing_has_rev, existing_rev, existing_source_ids, incoming_has_rev, incoming_rev, incoming_source_ids) {
  const fresh = has_existing && now - existing_received_at <= ttl_ms;
  const can_merge = fresh && (!incoming_has_rev || (!existing_has_rev || incoming_rev === existing_rev));
  const base_ids = can_merge ? existing_source_ids : [];
  return new _M0TP37xmatrix8web__mbt22cache__history__models22MbtBundledLaunchesPlan(can_merge, _M0FP37xmatrix8web__mbt22cache__history__models28cobc__merge__unique__strings(base_ids, incoming_source_ids));
}
function _M0FP37xmatrix8web__mbt22cache__history__models38cobc__plan__bundled__page__edits__seed(now, unversioned_ttl_ms, versioned_ttl_ms, has_existing, existing_received_at, existing_has_rev, existing_rev, existing_message_ids, incoming_has_rev, incoming_rev, incoming_message_ids) {
  const existing_ttl = existing_has_rev ? versioned_ttl_ms : unversioned_ttl_ms;
  const fresh = has_existing && (now >= existing_received_at && now - existing_received_at <= existing_ttl);
  if (!incoming_has_rev && (fresh && existing_has_rev)) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models27MbtBundledPageEditsSeedPlan(false, false, []);
  }
  if (incoming_has_rev && (fresh && (existing_has_rev && incoming_rev < existing_rev))) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models27MbtBundledPageEditsSeedPlan(false, false, []);
  }
  const can_merge = fresh && (incoming_has_rev === existing_has_rev && (!incoming_has_rev || incoming_rev === existing_rev));
  const base_ids = can_merge ? existing_message_ids : [];
  return new _M0TP37xmatrix8web__mbt22cache__history__models27MbtBundledPageEditsSeedPlan(true, can_merge, _M0FP37xmatrix8web__mbt22cache__history__models28cobc__merge__unique__strings(base_ids, incoming_message_ids));
}
function _M0FP37xmatrix8web__mbt22cache__history__models38cobc__plan__page__edits__query__action(after_channel, has_normalized_rev, normalized_rev, covered_ids) {
  let target_rev_tag;
  if (has_normalized_rev) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "rev:";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGlE(_string_builder, $i64_trunc_f64(normalized_rev));
    target_rev_tag = _string_builder.val;
  } else {
    target_rev_tag = "rev:unversioned";
  }
  const has_rev_tag = after_channel.length > 0 && _M0MPC16string6String11has__prefix(0 >>> 0 < after_channel.length ? after_channel[0] : $oob(), _M0FP37xmatrix8web__mbt22cache__history__models38cobc__plan__page__edits__query__actionN6recordS2844);
  const matches_revision = has_rev_tag ? (0 >>> 0 < after_channel.length ? after_channel[0] : $oob()) === target_rev_tag : !has_normalized_rev;
  if (!matches_revision) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtPageEditsQueryAction("skip", []);
  }
  const start = has_rev_tag ? 1 : 0;
  const req_len = after_channel.length - start | 0;
  if (req_len <= 0) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtPageEditsQueryAction("remove", []);
  }
  const _bind = [];
  const covered = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < covered_ids.length) {
      _M0MPB3Map3setGsbE(covered, i >>> 0 < covered_ids.length ? covered_ids[i] : $oob(), true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const requested = new _M0TPB5ArrayGsE([], 0);
  let _tmp$2 = start;
  while (true) {
    const i = _tmp$2;
    if (i < after_channel.length) {
      const id = i >>> 0 < after_channel.length ? after_channel[i] : $oob();
      if (!_M0MPB3Map8containsGsbE(covered, id)) {
        return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtPageEditsQueryAction("remove", []);
      }
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(requested, id);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtPageEditsQueryAction("update", _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(requested.buf, 0, requested.len)));
}
function _M0FP37xmatrix8web__mbt22cache__history__models34cobc__can__read__bundled__launches(now, ttl_ms, received_at, cached_source_ids, requested_source_ids) {
  if (requested_source_ids.length === 0 || now - received_at > ttl_ms) {
    return false;
  }
  const _bind = [];
  const covered = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < cached_source_ids.length) {
      _M0MPB3Map3setGsbE(covered, i >>> 0 < cached_source_ids.length ? cached_source_ids[i] : $oob(), true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < requested_source_ids.length) {
      if (!_M0MPB3Map8containsGsbE(covered, i >>> 0 < requested_source_ids.length ? requested_source_ids[i] : $oob())) {
        return false;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt22cache__history__models38cobc__plan__read__bundled__page__edits(now, unversioned_ttl_ms, versioned_ttl_ms, cached_received_at, cached_has_rev, cached_rev, cached_message_ids, cached_edit_message_ids, requested_message_ids, expected_has_rev, expected_rev) {
  if (requested_message_ids.length === 0) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models27MbtReadBundledPageEditsPlan(false, []);
  }
  if (expected_has_rev) {
    if (!cached_has_rev || cached_rev !== expected_rev) {
      return new _M0TP37xmatrix8web__mbt22cache__history__models27MbtReadBundledPageEditsPlan(false, []);
    }
  } else {
    if (cached_has_rev) {
      return new _M0TP37xmatrix8web__mbt22cache__history__models27MbtReadBundledPageEditsPlan(false, []);
    }
  }
  const ttl_ms = expected_has_rev ? versioned_ttl_ms : unversioned_ttl_ms;
  if (now < cached_received_at || now - cached_received_at > ttl_ms) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models27MbtReadBundledPageEditsPlan(false, []);
  }
  const _bind = [];
  const covered = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < cached_message_ids.length) {
      _M0MPB3Map3setGsbE(covered, i >>> 0 < cached_message_ids.length ? cached_message_ids[i] : $oob(), true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const requested = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < requested_message_ids.length) {
      const id = i >>> 0 < requested_message_ids.length ? requested_message_ids[i] : $oob();
      if (!_M0MPB3Map8containsGsbE(covered, id)) {
        return new _M0TP37xmatrix8web__mbt22cache__history__models27MbtReadBundledPageEditsPlan(false, []);
      }
      _M0MPB3Map3setGsbE(requested, id, true);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const indices = new _M0TPB5ArrayGiE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < cached_edit_message_ids.length) {
      if (_M0MPB3Map8containsGsbE(requested, i >>> 0 < cached_edit_message_ids.length ? cached_edit_message_ids[i] : $oob())) {
        _M0MPC15array5Array4pushGiE(indices, i);
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models27MbtReadBundledPageEditsPlan(true, _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(indices.buf, 0, indices.len)));
}
function _M0FP37xmatrix8web__mbt22cache__history__models37cobc__plan__prefetch__edit__snapshots(candidate_page_ids, candidate_revisions, cached_keys, max_count) {
  const _bind = [];
  const cached = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < cached_keys.length) {
      _M0MPB3Map3setGsbE(cached, i >>> 0 < cached_keys.length ? cached_keys[i] : $oob(), true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models13MbtPageRevRefE([], 0);
  const len = candidate_page_ids.length < candidate_revisions.length ? candidate_page_ids.length : candidate_revisions.length;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len && out.len < max_count) {
      _L: {
        const page_id = i >>> 0 < candidate_page_ids.length ? candidate_page_ids[i] : $oob();
        const rev = i >>> 0 < candidate_revisions.length ? candidate_revisions[i] : $oob();
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, page_id);
        const _p = ":";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGiE(_string_builder, rev);
        const key = _string_builder.val;
        if (_M0MPB3Map8containsGsbE(seen, key) || _M0MPB3Map8containsGsbE(cached, key)) {
          break _L;
        }
        _M0MPB3Map3setGsbE(seen, key, true);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, new _M0TP37xmatrix8web__mbt22cache__history__models13MbtPageRevRef(page_id, rev));
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models13MbtPageRevRefE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt22cache__history__models37cobc__plan__missing__embed__page__ids(candidate_page_ids, cached_page_ids, max_count) {
  const _bind = [];
  const cached = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < cached_page_ids.length) {
      _M0MPB3Map3setGsbE(cached, i >>> 0 < cached_page_ids.length ? cached_page_ids[i] : $oob(), true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < candidate_page_ids.length && out.len < max_count) {
      _L: {
        const page_id = i >>> 0 < candidate_page_ids.length ? candidate_page_ids[i] : $oob();
        if (_M0MPB3Map8containsGsbE(seen, page_id)) {
          break _L;
        }
        _M0MPB3Map3setGsbE(seen, page_id, true);
        if (!_M0MPB3Map8containsGsbE(cached, page_id)) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, page_id);
        }
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt22cache__history__models35cobc__plan__persisted__bundle__refsN12add__summaryS2931(_env, id) {
  const summary_out = _env._1;
  const summary_seen = _env._0;
  if (!_M0MPB3Map8containsGsbE(summary_seen, id)) {
    _M0MPB3Map3setGsbE(summary_seen, id, true);
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(summary_out, id);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8web__mbt22cache__history__models35cobc__plan__persisted__bundle__refsN8add__docS2932(_env, id) {
  const doc_seen = _env._1;
  const doc_out = _env._0;
  if (!_M0MPB3Map8containsGsbE(doc_seen, id)) {
    _M0MPB3Map3setGsbE(doc_seen, id, true);
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(doc_out, id);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8web__mbt22cache__history__models35cobc__plan__persisted__bundle__refs(link_page_ids, link_needs_doc, trail_page_ids, trail_needs_doc, edit_page_ids, edit_rev_page_ids, edit_revs, msg_page_ids, msg_needs_doc, max_revs) {
  const _bind = [];
  const summary_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const summary_out = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = [];
  const doc_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const doc_out = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = [];
  const rev_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const rev_out = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models13MbtPageRevRefE([], 0);
  const _env = { _0: summary_seen, _1: summary_out };
  const _env$2 = { _0: doc_out, _1: doc_seen };
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < link_page_ids.length) {
      const id = i >>> 0 < link_page_ids.length ? link_page_ids[i] : $oob();
      _M0FP37xmatrix8web__mbt22cache__history__models35cobc__plan__persisted__bundle__refsN12add__summaryS2931(_env, id);
      if (i < link_needs_doc.length && (i >>> 0 < link_needs_doc.length ? link_needs_doc[i] : $oob())) {
        _M0FP37xmatrix8web__mbt22cache__history__models35cobc__plan__persisted__bundle__refsN8add__docS2932(_env$2, id);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < trail_page_ids.length) {
      const id = i >>> 0 < trail_page_ids.length ? trail_page_ids[i] : $oob();
      _M0FP37xmatrix8web__mbt22cache__history__models35cobc__plan__persisted__bundle__refsN12add__summaryS2931(_env, id);
      if (i < trail_needs_doc.length && (i >>> 0 < trail_needs_doc.length ? trail_needs_doc[i] : $oob())) {
        _M0FP37xmatrix8web__mbt22cache__history__models35cobc__plan__persisted__bundle__refsN8add__docS2932(_env$2, id);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < edit_page_ids.length) {
      const id = i >>> 0 < edit_page_ids.length ? edit_page_ids[i] : $oob();
      _M0FP37xmatrix8web__mbt22cache__history__models35cobc__plan__persisted__bundle__refsN12add__summaryS2931(_env, id);
      _M0FP37xmatrix8web__mbt22cache__history__models35cobc__plan__persisted__bundle__refsN8add__docS2932(_env$2, id);
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const rev_len = edit_rev_page_ids.length < edit_revs.length ? edit_rev_page_ids.length : edit_revs.length;
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < rev_len) {
      const page_id = i >>> 0 < edit_rev_page_ids.length ? edit_rev_page_ids[i] : $oob();
      const rev = i >>> 0 < edit_revs.length ? edit_revs[i] : $oob();
      let _return_value;
      _L: {
        _L$2: {
          if (page_id.length === 0 || (rev < 1 || rev_out.len >= max_revs)) {
            _return_value = undefined;
            break _L$2;
          }
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, page_id);
          const _p = ":";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, rev);
          const key = _string_builder.val;
          if (!_M0MPB3Map8containsGsbE(rev_seen, key)) {
            _M0MPB3Map3setGsbE(rev_seen, key, true);
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(rev_out, new _M0TP37xmatrix8web__mbt22cache__history__models13MbtPageRevRef(page_id, rev));
          }
          break _L;
        }
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$5 = 0;
  while (true) {
    const i = _tmp$5;
    if (i < msg_page_ids.length) {
      const id = i >>> 0 < msg_page_ids.length ? msg_page_ids[i] : $oob();
      _M0FP37xmatrix8web__mbt22cache__history__models35cobc__plan__persisted__bundle__refsN12add__summaryS2931(_env, id);
      if (i < msg_needs_doc.length && (i >>> 0 < msg_needs_doc.length ? msg_needs_doc[i] : $oob())) {
        _M0FP37xmatrix8web__mbt22cache__history__models35cobc__plan__persisted__bundle__refsN8add__docS2932(_env$2, id);
      }
      _tmp$5 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models26MbtPersistedBundleRefsPlan(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(summary_out.buf, 0, summary_out.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(doc_out.buf, 0, doc_out.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models13MbtPageRevRefE(rev_out.buf, 0, rev_out.len)));
}
function _M0FP37xmatrix8web__mbt22cache__history__models41cobc__plan__disk__open__bundle__admission(admit_channel_metadata, admit_window_sidecars, admit_immutable_revisions, admit_page_documents, has_linked_pages, has_memory_cursor_trail, has_page_summaries, has_evaluation_traces, has_page_edits, has_agent_launches, has_page_documents, has_page_revisions) {
  const admit_any = admit_channel_metadata || (admit_window_sidecars || (admit_immutable_revisions || admit_page_documents));
  return new _M0TP37xmatrix8web__mbt22cache__history__models26MbtDiskBundleAdmissionPlan(admit_any, admit_channel_metadata && has_linked_pages, admit_channel_metadata && has_memory_cursor_trail, admit_channel_metadata && has_page_summaries, admit_channel_metadata && has_evaluation_traces, admit_window_sidecars && has_page_edits, admit_window_sidecars && has_agent_launches, admit_page_documents && has_page_documents, admit_immutable_revisions && has_page_revisions);
}
function _M0FP37xmatrix8web__mbt22cache__history__models29chb__history__revision__floor(has_content_rev, content_rev, has_pending_rev, pending_rev) {
  return has_content_rev ? new _M0TP37xmatrix8web__mbt22cache__history__models18MbtOptionalSafeInt(true, content_rev) : has_pending_rev ? new _M0TP37xmatrix8web__mbt22cache__history__models18MbtOptionalSafeInt(true, pending_rev) : _M0FP37xmatrix8web__mbt22cache__history__models29chb__history__revision__floorN6recordS2996;
}
function _M0FP37xmatrix8web__mbt22cache__history__models23chb__can__accept__delta(held_has_pending, held_has_rev, held_rev, base_has_rev, base_rev, page_has_rev, page_rev) {
  if (held_has_pending) {
    return false;
  }
  if (!(base_has_rev === held_has_rev)) {
    return false;
  }
  if (base_has_rev && base_rev !== held_rev) {
    return false;
  }
  if (!base_has_rev) {
    return true;
  }
  return page_has_rev && page_rev === base_rev;
}
function _M0FP37xmatrix8web__mbt22cache__history__models23chb__plan__commit__meta(has_held, held_has_rev, held_rev, held_has_pending, held_pending, held_has_older, held_has_head_seq, held_head_seq, held_older_unverified, held_provisional, held_has_prov_rev, held_prov_rev, is_replace, has_opt_older, opt_older, opt_rev_kind, opt_rev, has_opt_pending, opt_pending, has_opt_head_seq, opt_head_seq, has_opt_unverified, opt_unverified, opt_prov_kind, has_opt_prov_rev, opt_prov_rev, same_cursor, rows_unchanged) {
  const floor = _M0FP37xmatrix8web__mbt22cache__history__models29chb__history__revision__floor(held_has_rev, held_rev, held_has_pending, held_pending);
  const rejected = has_held && (floor.valid && (opt_rev_kind === 2 ? opt_rev < floor.value : is_replace));
  if (rejected) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models24MbtHistoryBookCommitPlan(true, true, held_has_older, held_has_rev, held_rev, held_has_pending, held_pending, held_has_head_seq, held_head_seq, held_older_unverified, held_provisional, held_has_prov_rev, held_prov_rev);
  }
  const next_older = has_opt_older ? opt_older : has_held ? held_has_older : false;
  const next_has_rev = opt_rev_kind === 1 ? false : opt_rev_kind === 2 ? true : is_replace ? false : has_held && held_has_rev;
  let next_rev;
  if (opt_rev_kind === 2) {
    const base = has_held && held_has_rev ? held_rev : 0;
    next_rev = opt_rev > base ? opt_rev : base;
  } else {
    next_rev = next_has_rev ? held_rev : 0;
  }
  const next_has_pending = !next_has_rev && (has_opt_pending || has_held && held_has_pending);
  const next_pending = !next_has_rev ? (has_opt_pending ? opt_pending : has_held && held_has_pending ? held_pending : 0) : 0;
  const next_has_head_seq = has_opt_head_seq ? true : is_replace ? false : has_held && held_has_head_seq;
  let next_head_seq;
  if (has_opt_head_seq) {
    if (is_replace) {
      next_head_seq = opt_head_seq;
    } else {
      const base = has_held && held_has_head_seq ? held_head_seq : 0;
      next_head_seq = opt_head_seq > base ? opt_head_seq : base;
    }
  } else {
    next_head_seq = next_has_head_seq ? held_head_seq : 0;
  }
  const next_unverified = has_opt_unverified ? opt_unverified : is_replace ? false : has_held && held_older_unverified;
  const next_provisional = opt_prov_kind === 2 ? true : opt_prov_kind === 1 ? false : is_replace || opt_rev_kind !== 0 ? false : has_held && held_provisional;
  const next_has_prov_rev = next_provisional && (has_opt_prov_rev || has_held && held_has_prov_rev);
  const next_prov_rev = next_provisional ? (has_opt_prov_rev ? opt_prov_rev : has_held && held_has_prov_rev ? held_prov_rev : 0) : 0;
  const unchanged = has_held && (held_has_older === next_older && (held_has_rev === next_has_rev && ((!held_has_rev || held_rev === next_rev) && (held_has_pending === next_has_pending && ((!held_has_pending || held_pending === next_pending) && (held_has_head_seq === next_has_head_seq && ((!held_has_head_seq || held_head_seq === next_head_seq) && (held_older_unverified === next_unverified && (held_provisional === next_provisional && (held_has_prov_rev === next_has_prov_rev && ((!held_has_prov_rev || held_prov_rev === next_prov_rev) && (same_cursor && rows_unchanged))))))))))));
  return new _M0TP37xmatrix8web__mbt22cache__history__models24MbtHistoryBookCommitPlan(false, unchanged, next_older, next_has_rev, next_rev, next_has_pending, next_pending, next_has_head_seq, next_head_seq, next_unverified, next_provisional, next_has_prov_rev, next_prov_rev);
}
function _M0FP37xmatrix8web__mbt22cache__history__models22chb__plan__apply__page(has_held, held_has_floor, held_has_rev, held_rev, held_provisional, is_rebuild, has_content_rev, content_rev, has_history_head_seq, history_head_seq, newest_msg_seq, has_coverage, coverage_head, coverage_catalog) {
  if (has_held && (held_has_floor && !has_content_rev)) {
    return _M0FP37xmatrix8web__mbt22cache__history__models22chb__plan__apply__pageN6recordS3052;
  }
  const rebuild_cov = is_rebuild && has_coverage ? coverage_head : 0;
  const replace_through = has_history_head_seq ? history_head_seq : newest_msg_seq > rebuild_cov ? newest_msg_seq : rebuild_cov;
  const has_resolved_head_seq = has_history_head_seq || has_coverage;
  const resolved_head_seq = has_history_head_seq ? history_head_seq : has_coverage ? (replace_through > coverage_catalog ? replace_through : coverage_catalog) : 0;
  const should_replace = is_rebuild || has_held && (held_provisional || has_content_rev && (!held_has_rev || content_rev > held_rev));
  return new _M0TP37xmatrix8web__mbt22cache__history__models16MbtApplyPagePlan(should_replace ? "commit_replace" : "merge_rows", replace_through, has_resolved_head_seq, resolved_head_seq);
}
function _M0FP37xmatrix8web__mbt22cache__history__models21chb__plan__warm__page(has_held, held_provisional, held_has_rev, held_rev, held_head_seq, incoming_has_rev, incoming_rev, incoming_head_seq) {
  if (!has_held || held_provisional) {
    return "commit_init";
  }
  if (!held_has_rev || (!incoming_has_rev || (held_rev !== incoming_rev || held_head_seq > incoming_head_seq))) {
    return "reject";
  }
  return "merge_missing";
}
function _M0FP37xmatrix8web__mbt22cache__history__models25chb__plan__socket__update(has_held, same_channel, held_has_floor, held_floor, held_has_rev, held_rev, incoming_has_rev, incoming_rev, has_edit, has_prior, same_body) {
  if (!has_held || !same_channel) {
    return _M0FP37xmatrix8web__mbt22cache__history__models25chb__plan__socket__updateN6recordS3080;
  }
  if (incoming_has_rev && (held_has_floor && incoming_rev < held_floor)) {
    return _M0FP37xmatrix8web__mbt22cache__history__models25chb__plan__socket__updateN6recordS3081;
  }
  const contiguous = held_has_rev && (incoming_has_rev && incoming_rev === held_rev + 1);
  if (!has_edit && (!contiguous || has_prior && !same_body)) {
    return _M0FP37xmatrix8web__mbt22cache__history__models25chb__plan__socket__updateN6recordS3082;
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models19MbtSocketUpdatePlan(true, contiguous, contiguous ? incoming_rev : 0);
}
function _M0FP37xmatrix8web__mbt22cache__history__models21chb__plan__invalidate(has_held, removal_has_rev, removal_rev, held_has_floor, held_floor, remaining_len, held_has_older) {
  if (!has_held) {
    return _M0FP37xmatrix8web__mbt22cache__history__models21chb__plan__invalidateN6recordS3095;
  }
  if (removal_has_rev && (held_has_floor && removal_rev < held_floor)) {
    return _M0FP37xmatrix8web__mbt22cache__history__models21chb__plan__invalidateN6recordS3096;
  }
  const has_pending = removal_has_rev || held_has_floor;
  const pending = removal_has_rev ? removal_rev : held_has_floor ? held_floor : 0;
  return new _M0TP37xmatrix8web__mbt22cache__history__models17MbtInvalidatePlan(true, remaining_len > 0 || !held_has_older, has_pending, pending);
}
function _M0FP37xmatrix8web__mbt22cache__history__models24chb__can__project__flush(has_row, recalled_or_deleted, has_row_ver, row_ver, version, same_body) {
  if (!has_row || recalled_or_deleted) {
    return false;
  }
  const effective_ver = has_row_ver ? row_ver : 0;
  if (version < effective_ver) {
    return false;
  }
  if (has_row_ver && (version === row_ver && !same_body)) {
    return false;
  }
  return true;
}
function _M0FP37xmatrix8web__mbt22cache__history__models24chb__plan__settle__flush(has_change, is_saving, has_op_id, op_id, change_flush_id, has_failure, has_saved, change_recalled, saved_recalled, rebased_matches_saved) {
  if (!has_change || !is_saving) {
    return "noop";
  }
  if (has_op_id) {
    if (op_id.length === 0 || !(change_flush_id === op_id)) {
      return "noop";
    }
  } else {
    if (!has_failure) {
      return "noop";
    }
  }
  if (has_failure) {
    return "fail_explicit";
  }
  if (!has_saved || (change_recalled ? !saved_recalled : !rebased_matches_saved)) {
    return "fail_conflict";
  }
  return "forget";
}
function _M0FP37xmatrix8web__mbt22cache__history__models25chb__plan__compact__order(ids, pinned_id, cached_ats, msg_counts, max_channels, max_messages) {
  const n = ids.length;
  const indices = new _M0TPB5ArrayGiE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      _M0MPC15array5Array4pushGiE(indices, i);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 1;
  while (true) {
    const i = _tmp$2;
    if (i < indices.len) {
      if (i < 0 || i >= indices.len) {
        $panic();
      }
      const key = indices.buf[i];
      const key_pin = pinned_id.length > 0 && (key >>> 0 < ids.length ? ids[key] : $oob()) === pinned_id ? 1 : 0;
      const key_at = key >>> 0 < cached_ats.length ? cached_ats[key] : $oob();
      let j = i - 1 | 0;
      while (true) {
        if (j >= 0) {
          const _bind = j;
          if (_bind < 0 || _bind >= indices.len) {
            $panic();
          }
          const cur = indices.buf[_bind];
          const cur_pin = pinned_id.length > 0 && (cur >>> 0 < ids.length ? ids[cur] : $oob()) === pinned_id ? 1 : 0;
          const cur_at = cur >>> 0 < cached_ats.length ? cached_ats[cur] : $oob();
          const key_before = key_pin > cur_pin || key_pin === cur_pin && key_at > cur_at;
          if (key_before) {
            const _bind$2 = j + 1 | 0;
            if (_bind$2 < 0 || _bind$2 >= indices.len) {
              $panic();
            }
            indices.buf[_bind$2] = cur;
            j = j - 1 | 0;
          } else {
            break;
          }
          continue;
        } else {
          break;
        }
      }
      const _bind = j + 1 | 0;
      if (_bind < 0 || _bind >= indices.len) {
        $panic();
      }
      indices.buf[_bind] = key;
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const take = indices.len < max_channels ? indices.len : max_channels;
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < take) {
      if (i < 0 || i >= indices.len) {
        $panic();
      }
      const idx = indices.buf[i];
      const is_pinned = pinned_id.length > 0 && (idx >>> 0 < ids.length ? ids[idx] : $oob()) === pinned_id;
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, new _M0TP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelAction(idx, !is_pinned && (idx >>> 0 < msg_counts.length ? msg_counts[idx] : $oob()) > max_messages));
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt22cache__history__models25ch__calendar__day__number(year, month, day) {
  const y = month <= 2 ? year - 1 | 0 : year;
  let era;
  if (y >= 0) {
    if (400 === 0) {
      $panic();
    }
    era = y / 400 | 0;
  } else {
    if (400 === 0) {
      $panic();
    }
    era = (y - 399 | 0) / 400 | 0;
  }
  const yoe = y - (Math.imul(era, 400) | 0) | 0;
  const m_adj = month > 2 ? month - 3 | 0 : month + 9 | 0;
  if (5 === 0) {
    $panic();
  }
  const doy = ((((Math.imul(153, m_adj) | 0) + 2 | 0) / 5 | 0) + day | 0) - 1 | 0;
  const _tmp = Math.imul(yoe, 365) | 0;
  if (4 === 0) {
    $panic();
  }
  const _tmp$2 = _tmp + (yoe / 4 | 0) | 0;
  if (100 === 0) {
    $panic();
  }
  const doe = (_tmp$2 - (yoe / 100 | 0) | 0) + doy | 0;
  return ((Math.imul(era, 146097) | 0) + doe | 0) - 719468 | 0;
}
function _M0FP37xmatrix8web__mbt22cache__history__models31ch__classify__timestamp__bucket(msg_year, msg_month, msg_day, ref_year, ref_month, ref_day) {
  const days_ago = _M0FP37xmatrix8web__mbt22cache__history__models25ch__calendar__day__number(ref_year, ref_month, ref_day) - _M0FP37xmatrix8web__mbt22cache__history__models25ch__calendar__day__number(msg_year, msg_month, msg_day) | 0;
  if (days_ago === 0) {
    return "today";
  }
  if (days_ago === 1) {
    return "yesterday";
  }
  if (days_ago > 1 && days_ago < 7) {
    return "within_week";
  }
  if (msg_year === ref_year) {
    return "same_year";
  }
  return "other_year";
}
function _M0FP37xmatrix8web__mbt22cache__history__models26ch__same__position__cursor(has_left, left_pos, left_has_id, left_id, has_right, right_pos, right_has_id, right_id) {
  if (!has_left && !has_right) {
    return true;
  }
  if (!has_left || !has_right) {
    return false;
  }
  return left_pos === right_pos && (left_has_id === right_has_id && (!left_has_id || left_id === right_id));
}
function _M0FP37xmatrix8web__mbt22cache__history__models30ch__compare__position__cursors(left_pos, left_id, right_pos, right_id) {
  const cmp = _M0FP37xmatrix8web__mbt22cache__history__models21str__cmp__code__units(left_pos, right_pos);
  return cmp !== 0 ? cmp : _M0FP37xmatrix8web__mbt22cache__history__models21str__cmp__code__units(left_id, right_id);
}
function _M0FP37xmatrix8web__mbt22cache__history__models37ch__earliest__position__cursor__index(positions, message_ids) {
  let best_idx = -1;
  let best_pos = "";
  let best_id = "";
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < positions.length) {
      _L: {
        const pos = i >>> 0 < positions.length ? positions[i] : $oob();
        if (pos.length === 0) {
          break _L;
        }
        const id = i < message_ids.length ? _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(i >>> 0 < message_ids.length ? message_ids[i] : $oob()) : "";
        if (best_idx < 0 || _M0FP37xmatrix8web__mbt22cache__history__models30ch__compare__position__cursors(pos, id, best_pos, best_id) < 0) {
          best_idx = i;
          best_pos = pos;
          best_id = id;
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return best_idx;
}
function _M0FP37xmatrix8web__mbt22cache__history__models26ch__pick__position__cursor(has_left, left_pos, left_id, has_right, right_pos, right_id, sign) {
  if (!has_left && !has_right) {
    return 0;
  }
  if (!has_left) {
    return 2;
  }
  if (!has_right) {
    return 1;
  }
  return (Math.imul(_M0FP37xmatrix8web__mbt22cache__history__models30ch__compare__position__cursors(left_pos, left_id, right_pos, right_id), sign) | 0) >= 0 ? 1 : 2;
}
function _M0FP37xmatrix8web__mbt22cache__history__models41ch__history__page__proves__sequence__head(has_more, has_after_seq, has_before_seq, has_before_pos, has_before) {
  if (has_more) {
    return false;
  }
  if (has_after_seq) {
    return true;
  }
  return !has_before_seq && (!has_before_pos && !has_before);
}
function _M0FP37xmatrix8web__mbt22cache__history__models39ch__resolve__effective__presented__head(presented_head, has_confirmed, confirmed_head) {
  if (presented_head <= 0) {
    return 0;
  }
  if (has_confirmed && confirmed_head > 0) {
    return confirmed_head;
  }
  return presented_head;
}
function _M0FP37xmatrix8web__mbt22cache__history__models46ch__resolve__incremental__catch__up__watermark(has_confirmed, confirmed_head, has_gap, manifest_gap, sparse_tail, force_refresh, tail_contiguous) {
  if (sparse_tail) {
    return _M0FP37xmatrix8web__mbt22cache__history__models46ch__resolve__incremental__catch__up__watermarkN6recordS3207;
  }
  const valid_confirmed = has_confirmed && (_M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(confirmed_head) && confirmed_head > 0);
  const valid_gap = has_gap && (_M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(manifest_gap) && manifest_gap > 0);
  if (valid_gap) {
    const v = valid_confirmed && confirmed_head < manifest_gap ? confirmed_head : manifest_gap;
    return new _M0TP37xmatrix8web__mbt22cache__history__models18MbtOptionalSafeInt(true, v);
  }
  if ((force_refresh || tail_contiguous) && valid_confirmed) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models18MbtOptionalSafeInt(true, confirmed_head);
  }
  return _M0FP37xmatrix8web__mbt22cache__history__models46ch__resolve__incremental__catch__up__watermarkN6recordS3208;
}
function _M0FP37xmatrix8web__mbt22cache__history__models34ch__plan__edited__history__message(held_recalled_or_deleted, edit_has_moved_at, edit_moved_at, held_moved_at, edit_edited_at, held_edited_at, edit_timestamp_valid, has_held_version, held_version, has_incoming_version, incoming_version, can_apply_edit_by_time, same_human_editor, held_has_prev_body, held_prev_body_differs_from_edit, edit_has_prev_body, edit_prev_body_differs_from_edit, held_has_body, edit_has_body, held_body_differs_from_edit) {
  if (held_recalled_or_deleted) {
    return _M0FP37xmatrix8web__mbt22cache__history__models34ch__plan__edited__history__messageN6recordS3219;
  }
  const is_move = edit_has_moved_at && (!(edit_moved_at === held_moved_at) || edit_edited_at === held_edited_at);
  const ts = is_move ? edit_moved_at : edit_edited_at;
  if (ts.length === 0 || !edit_timestamp_valid) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtEditedHistoryPlan(false, is_move, "none");
  }
  const valid_held_ver = has_held_version && (_M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(held_version) && held_version >= 1);
  const valid_inc_ver = has_incoming_version && (_M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(incoming_version) && incoming_version >= 1);
  if (valid_held_ver && !valid_inc_ver) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtEditedHistoryPlan(false, is_move, "none");
  }
  if (valid_held_ver && valid_inc_ver) {
    if (incoming_version < held_version) {
      return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtEditedHistoryPlan(false, is_move, "none");
    }
    if (incoming_version === held_version && !can_apply_edit_by_time) {
      return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtEditedHistoryPlan(false, is_move, "none");
    }
  } else {
    if (!can_apply_edit_by_time) {
      return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtEditedHistoryPlan(false, is_move, "none");
    }
  }
  const prev_choice = same_human_editor && (held_has_prev_body && held_prev_body_differs_from_edit) ? "held_prev" : edit_has_prev_body && edit_prev_body_differs_from_edit ? "edit_prev" : held_has_body && (edit_has_body && held_body_differs_from_edit) ? "held_body" : held_has_prev_body ? "held_prev" : "none";
  return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtEditedHistoryPlan(true, is_move, prev_choice);
}
function _M0FP37xmatrix8web__mbt22cache__history__models31ch__plan__with__held__judgments(recall_winner, incoming_is_older_edit, held_has_moved_at, incoming_has_moved_at, held_has_pos, inc_has_pos, held_has_parent, inc_has_parent, held_has_after, inc_has_after, held_has_cmd, inc_has_cmd, held_has_qstate, inc_has_qstate, held_has_ann, inc_has_ann, held_has_att, inc_has_att, held_att_nonempty, inc_att_empty_array, inc_ver_lte_held_ver, held_has_prev_body_str, inc_has_prev_body, both_body_str_equal, held_prev_differs_from_inc_body) {
  if (recall_winner === "incoming_recalled" || recall_winner === "held_recalled") {
    return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtHeldJudgmentsPlan(recall_winner, false, false, false, false, false, false, false, false, false, false, false);
  }
  const copy_held_placement = incoming_is_older_edit || held_has_moved_at && !incoming_has_moved_at;
  const fill_coords = !copy_held_placement && !incoming_has_moved_at;
  const keep_att = held_has_att && (!inc_has_att || held_att_nonempty && (inc_att_empty_array && (incoming_is_older_edit || inc_ver_lte_held_ver)));
  const keep_prev_body = held_has_prev_body_str && (!inc_has_prev_body && (both_body_str_equal && held_prev_differs_from_inc_body));
  return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtHeldJudgmentsPlan("merge", incoming_is_older_edit, copy_held_placement, fill_coords && (held_has_pos && !inc_has_pos), fill_coords && (held_has_parent && !inc_has_parent), fill_coords && (held_has_after && !inc_has_after), held_has_cmd && inc_has_cmd, held_has_qstate && !inc_has_qstate, held_has_ann && !inc_has_ann, held_has_cmd && !inc_has_cmd, keep_att, keep_prev_body);
}
function _M0FP37xmatrix8web__mbt22cache__history__models41ch__resolve__applied__channel__has__older(has_held_older, held_has_older, incoming_has_older, has_held_rev, held_rev, has_inc_rev, inc_rev, has_held_cursor, held_cursor_pos, held_cursor_id, has_inc_cursor_id, inc_cursor_pos, inc_cursor_id, held_contains_inc_boundary) {
  if (has_held_older && held_has_older) {
    return true;
  }
  if (!incoming_has_older) {
    return false;
  }
  if (!has_held_rev || (!has_inc_rev || held_rev !== inc_rev)) {
    return true;
  }
  if (has_held_older && (!held_has_older && (has_held_cursor && (has_inc_cursor_id && (_M0FP37xmatrix8web__mbt22cache__history__models30ch__compare__position__cursors(held_cursor_pos, held_cursor_id, inc_cursor_pos, inc_cursor_id) < 0 && held_contains_inc_boundary))))) {
    return false;
  }
  return true;
}
function _M0FP37xmatrix8web__mbt22cache__history__models26ccr__next__catalog__leases(held_key, held_session, held_space_ids, held_lease_ids, session, space_ids, serial_start) {
  let key;
  if (space_ids.length === 0) {
    key = "";
  } else {
    const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    buf.val = `${buf.val}${session}`;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < space_ids.length) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 0);
        const _p = i >>> 0 < space_ids.length ? space_ids[i] : $oob();
        buf.val = `${buf.val}${_p}`;
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    key = buf.val;
  }
  if (held_key === key) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtCatalogLeasesPlan(true, key, [], serial_start);
  }
  const _bind = [];
  const kept = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  if (held_session === session) {
    const n = held_space_ids.length < held_lease_ids.length ? held_space_ids.length : held_lease_ids.length;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < n) {
        _M0MPB3Map3setGsiE(kept, i >>> 0 < held_space_ids.length ? held_space_ids[i] : $oob(), i >>> 0 < held_lease_ids.length ? held_lease_ids[i] : $oob());
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  let serial = serial_start;
  const entries = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models20MbtCatalogLeaseEntryE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < space_ids.length) {
      const sid = i >>> 0 < space_ids.length ? space_ids[i] : $oob();
      const _bind$2 = _M0MPB3Map3getGsiE(kept, sid);
      if (_bind$2 === undefined) {
        serial = serial + 1 | 0;
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(entries, new _M0TP37xmatrix8web__mbt22cache__history__models20MbtCatalogLeaseEntry(sid, serial, false));
      } else {
        const _Some = _bind$2;
        const _id = _Some;
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(entries, new _M0TP37xmatrix8web__mbt22cache__history__models20MbtCatalogLeaseEntry(sid, _id, true));
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtCatalogLeasesPlan(false, key, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models20MbtCatalogLeaseEntryE(entries.buf, 0, entries.len)), serial);
}
function _M0FP37xmatrix8web__mbt22cache__history__models31ccr__coalesce__catalog__changes(details) {
  let has_rev = false;
  let rev_idx = 0;
  let rev_val = 0;
  let has_struct = false;
  let struct_idx = 0;
  const _bind = [];
  const per_channel_idx = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  const per_channel_order = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < details.length) {
      const d = i >>> 0 < details.length ? details[i] : $oob();
      if (d.kind === "revision" && d.hasRevision) {
        if (!has_rev || d.revision > rev_val) {
          has_rev = true;
          rev_idx = i;
          rev_val = d.revision;
        }
      } else {
        if ((d.kind === "message" || d.kind === "presence") && d.channelId.length > 0) {
          const _bind$2 = _M0MPB3Map3getGsiE(per_channel_idx, d.channelId);
          if (_bind$2 === undefined) {
            _M0MPB3Map3setGsiE(per_channel_idx, d.channelId, i);
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(per_channel_order, d.channelId);
          } else {
            const _Some = _bind$2;
            const _prev_i = _Some;
            const prev_kind = (_prev_i >>> 0 < details.length ? details[_prev_i] : $oob()).kind;
            if (d.kind === "presence" || prev_kind === "message") {
              _M0MPB3Map3setGsiE(per_channel_idx, d.channelId, i);
            }
          }
        } else {
          if (!has_struct) {
            has_struct = true;
            struct_idx = i;
          }
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models22MbtCatalogChangeDetailE([], 0);
  if (has_rev) {
    const _tmp$2 = rev_idx;
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, _tmp$2 >>> 0 < details.length ? details[_tmp$2] : $oob());
  }
  if (has_struct) {
    const _tmp$2 = struct_idx;
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, _tmp$2 >>> 0 < details.length ? details[_tmp$2] : $oob());
  } else {
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < per_channel_order.len) {
        if (i < 0 || i >= per_channel_order.len) {
          $panic();
        }
        const cid = per_channel_order.buf[i];
        const _bind$2 = _M0MPB3Map3getGsiE(per_channel_idx, cid);
        if (_bind$2 === undefined) {
        } else {
          const _Some = _bind$2;
          const _idx = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, _idx >>> 0 < details.length ? details[_idx] : $oob());
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models22MbtCatalogChangeDetailE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt22cache__history__models29ccr__query__catalog__revision(page_revisions) {
  const len = page_revisions.length;
  if (len === 0) {
    return 0;
  }
  let min_rev = _M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(0 >>> 0 < page_revisions.length ? page_revisions[0] : $oob()) ? (0 >>> 0 < page_revisions.length ? page_revisions[0] : $oob()) : 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const v = _M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(i >>> 0 < page_revisions.length ? page_revisions[i] : $oob()) ? (i >>> 0 < page_revisions.length ? page_revisions[i] : $oob()) : 0;
      if (v < min_rev) {
        min_rev = v;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return min_rev;
}
function _M0FP37xmatrix8web__mbt22cache__history__models28ccr__plan__observe__revision(revision, current_watermark, has_source, prev_stale_refetch, is_source_search) {
  if (!_M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(revision) || revision < 1) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models22MbtObserveRevisionPlan("noop", current_watermark, false);
  }
  if (has_source) {
    if (revision >= current_watermark) {
      return new _M0TP37xmatrix8web__mbt22cache__history__models22MbtObserveRevisionPlan("noop", current_watermark, false);
    }
    if (prev_stale_refetch < current_watermark) {
      return new _M0TP37xmatrix8web__mbt22cache__history__models22MbtObserveRevisionPlan(is_source_search ? "remove_source" : "invalidate_source", current_watermark, true);
    }
    return new _M0TP37xmatrix8web__mbt22cache__history__models22MbtObserveRevisionPlan("noop", current_watermark, false);
  }
  if (revision <= current_watermark) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models22MbtObserveRevisionPlan("noop", current_watermark, false);
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models22MbtObserveRevisionPlan("advance_watermark", revision, false);
}
function _M0FP37xmatrix8web__mbt22cache__history__models31ccr__is__search__catalog__query(seg5, seg6) {
  return seg5 === "catalog" && seg6 === "search";
}
function _M0FP37xmatrix8web__mbt22cache__history__models27ccr__is__conversation__list(seg6, seg7, seg8_is_null, seg9) {
  return seg6 === "flat" && (seg7 === "all" && (seg8_is_null && seg9.length === 0));
}
function _M0FP37xmatrix8web__mbt22cache__history__models27ccr__in__conversation__list(channel_space_id, space_id, has_intake_of, intake_of_is_string, intake_of, has_viewer, viewer_id) {
  if (!(channel_space_id === space_id)) {
    return false;
  }
  if (!has_intake_of) {
    return true;
  }
  return intake_of_is_string && (has_viewer && intake_of === viewer_id);
}
function _M0FP37xmatrix8web__mbt22cache__history__models32ccr__plan__message__query__moves(messages, listed_ids, listed_own_activity_at, initial_first_id, is_flat, is_conversations, has_pages, awaited_ids, fallback_channel_ids, fallback_in_list, fallback_activity_at) {
  const _bind = [];
  const listed = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < listed_ids.length) {
      const at = i < listed_own_activity_at.length ? (i >>> 0 < listed_own_activity_at.length ? listed_own_activity_at[i] : $oob()) : "";
      _M0MPB3Map3setGssE(listed, i >>> 0 < listed_ids.length ? listed_ids[i] : $oob(), at);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const awaited = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < awaited_ids.length) {
      _M0MPB3Map3setGsbE(awaited, i >>> 0 < awaited_ids.length ? awaited_ids[i] : $oob(), true);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = [];
  const fallback_idx = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$3, 0, 0), undefined);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < fallback_channel_ids.length) {
      _M0MPB3Map3setGsiE(fallback_idx, i >>> 0 < fallback_channel_ids.length ? fallback_channel_ids[i] : $oob(), i);
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const moved_order = new _M0TPB5ArrayGsE([], 0);
  const _bind$4 = [];
  const moved_entry = _M0MPB3Map3MapGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(new _M0TPB9ArrayViewGUsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryEE(_bind$4, 0, 0), undefined);
  let first_id = initial_first_id;
  let lacking = false;
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < messages.length) {
      _L: {
        const msg = i >>> 0 < messages.length ? messages[i] : $oob();
        const cid = msg.channelId;
        const at = msg.at;
        const existing_moved = _M0MPB3Map3getGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(moved_entry, cid);
        const existing_listed = _M0MPB3Map3getGssE(listed, cid);
        let entry = undefined;
        if (existing_moved === undefined) {
          if (existing_listed === undefined) {
            const can_use_fallback = is_conversations && has_pages;
            const fb_idx = can_use_fallback ? _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(fallback_idx, cid), -1) : -1;
            const valid_fb = fb_idx >= 0 && (fb_idx < fallback_in_list.length && (fb_idx >>> 0 < fallback_in_list.length ? fallback_in_list[fb_idx] : $oob()));
            if (!valid_fb) {
              if (is_flat && !(is_conversations && (has_pages && _M0MPB3Map8containsGsbE(awaited, cid)))) {
                lacking = true;
              }
              break _L;
            }
            const fb_at = at.length > 0 ? at : fb_idx < fallback_activity_at.length ? (fb_idx >>> 0 < fallback_activity_at.length ? fallback_activity_at[fb_idx] : $oob()) : "";
            entry = new _M0TP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntry(cid, true, fb_idx, fb_at, true);
          } else {
            const _Some = existing_listed;
            const _found_at = _Some;
            if (at.length > 0 && (_found_at.length > 0 && _M0IP016_24default__implPB7Compare2ltGsE(at, _found_at))) {
              break _L;
            }
            const updated_act = at.length > 0 && !(at === _found_at);
            const next_at = updated_act ? at : _found_at;
            if (cid === first_id && !updated_act) {
              break _L;
            }
            entry = new _M0TP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntry(cid, false, -1, next_at, updated_act);
          }
        } else {
          const _Some = existing_moved;
          const _m = _Some;
          if (at.length > 0 && (_m.nextOwnActivityAt.length > 0 && _M0IP016_24default__implPB7Compare2ltGsE(at, _m.nextOwnActivityAt))) {
            break _L;
          }
          let next_at;
          let _tmp$5;
          if (at.length > 0) {
            const _p = _m.nextOwnActivityAt;
            _tmp$5 = !(at === _p);
          } else {
            _tmp$5 = false;
          }
          if (_tmp$5) {
            next_at = at;
          } else {
            next_at = _m.nextOwnActivityAt;
          }
          const _p = _m.nextOwnActivityAt;
          const changed_at = !(next_at === _p);
          if (cid === first_id && !changed_at) {
            break _L;
          }
          entry = new _M0TP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntry(cid, _m.fromFallback, _m.fallbackIndex, next_at, _m.updatedActivity || changed_at);
        }
        const _bind$5 = entry;
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _e = _Some;
          if (_M0MPB3Map8containsGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(moved_entry, cid)) {
            const filtered = new _M0TPB5ArrayGsE([], 0);
            let _tmp$5 = 0;
            while (true) {
              const j = _tmp$5;
              if (j < moved_order.len) {
                if (j < 0 || j >= moved_order.len) {
                  $panic();
                }
                const _p = moved_order.buf[j];
                if (!(_p === cid)) {
                  if (j < 0 || j >= moved_order.len) {
                    $panic();
                  }
                  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(filtered, moved_order.buf[j]);
                }
                _tmp$5 = j + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            _M0MPC15array5Array5clearGsE(moved_order);
            let _tmp$6 = 0;
            while (true) {
              const j = _tmp$6;
              if (j < filtered.len) {
                if (j < 0 || j >= filtered.len) {
                  $panic();
                }
                _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(moved_order, filtered.buf[j]);
                _tmp$6 = j + 1 | 0;
                continue;
              } else {
                break;
              }
            }
          }
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(moved_order, cid);
          _M0MPB3Map3setGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(moved_entry, cid, _e);
          first_id = cid;
        }
        break _L;
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const moves = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE([], 0);
  let _tmp$5 = 0;
  while (true) {
    const i = _tmp$5;
    if (i < moved_order.len) {
      if (i < 0 || i >= moved_order.len) {
        $panic();
      }
      const _bind$5 = _M0MPB3Map3getGsRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(moved_entry, moved_order.buf[i]);
      if (_bind$5 === undefined) {
      } else {
        const _Some = _bind$5;
        const _e = _Some;
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(moves, _e);
      }
      _tmp$5 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models25MbtCatalogMessageMovePlan(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models19MbtCatalogMoveEntryE(moves.buf, 0, moves.len)), lacking);
}
function _M0FP37xmatrix8web__mbt22cache__history__models26ccr__plan__resolve__chunks(unknown_ids, limit) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const unique = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < unknown_ids.length) {
      const id = i >>> 0 < unknown_ids.length ? unknown_ids[i] : $oob();
      if (id.length > 0 && !_M0MPB3Map8containsGsbE(seen, id)) {
        _M0MPB3Map3setGsbE(seen, id, true);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(unique, id);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const chunk_size = limit < 1 ? 1 : limit;
  const chunks = new _M0TPB5ArrayGAsE([], 0);
  let i = 0;
  while (true) {
    if (i < unique.len) {
      const end = (i + chunk_size | 0) < unique.len ? i + chunk_size | 0 : unique.len;
      const chunk = new _M0TPB5ArrayGsE([], 0);
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j < end) {
          if (j < 0 || j >= unique.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(chunk, unique.buf[j]);
          _tmp$2 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(chunks, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(chunk.buf, 0, chunk.len)));
      i = end;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGAsE(chunks.buf, 0, chunks.len));
}
function _M0FP37xmatrix8web__mbt22cache__history__models26ccr__plan__commit__resolve(has_held, held_generation, generation, fresh, committed_size, max_size) {
  if (has_held && held_generation > generation) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtCommitResolvePlan(!fresh, false);
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models20MbtCommitResolvePlan(false, committed_size >= max_size);
}
function _M0FP37xmatrix8web__mbt22cache__history__models27atod__live__sync__delay__ms(held, failed, refresh_interval_ms, prev_failures) {
  const failures = failed ? prev_failures + 1 | 0 : 0;
  if (failures > 0) {
    const shift = failures > 20 ? 20 : failures;
    const mult = 1 << shift;
    const raw = BigInt.asUintN(64, BigInt.asUintN(64, BigInt(refresh_interval_ms)) * BigInt.asUintN(64, BigInt(mult)));
    const capped = BigInt.asIntN(64, raw) > BigInt.asIntN(64, 30000n) ? 30000 : Number(BigInt.asIntN(32, raw)) | 0;
    return new _M0TP37xmatrix8web__mbt22cache__history__models22MbtLiveSyncDelayResult(failures, capped);
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models22MbtLiveSyncDelayResult(0, held ? 0 : refresh_interval_ms);
}
function _M0FP37xmatrix8web__mbt22cache__history__models29atod__is__exact__instance__id(value) {
  const len = value.length;
  return len > 0 && (len <= 160 && _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(value) === value);
}
function _M0FP37xmatrix8web__mbt22cache__history__models21atod__bounded__reason(has_value, is_string, value) {
  if (!has_value) {
    return _M0FP37xmatrix8web__mbt22cache__history__models21atod__bounded__reasonN6recordS3456;
  }
  if (!is_string) {
    return _M0FP37xmatrix8web__mbt22cache__history__models21atod__bounded__reasonN6recordS3457;
  }
  const trimmed = _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(value);
  return trimmed.length > 0 && trimmed.length <= 160 ? new _M0TP37xmatrix8web__mbt22cache__history__models22MbtBoundedReasonResult(true, true, trimmed) : _M0FP37xmatrix8web__mbt22cache__history__models21atod__bounded__reasonN6recordS3458;
}
function _M0FP37xmatrix8web__mbt22cache__history__models29atod__plan__history__requests(candidates, max_instances) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const unique = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < candidates.length) {
      const id = i >>> 0 < candidates.length ? candidates[i] : $oob();
      if (_M0FP37xmatrix8web__mbt22cache__history__models29atod__is__exact__instance__id(id) && !_M0MPB3Map8containsGsbE(seen, id)) {
        _M0MPB3Map3setGsbE(seen, id, true);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(unique, id);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const take = unique.len < max_instances ? unique.len : max_instances;
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < take) {
      if (i < 0 || i >= unique.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(out, unique.buf[i]);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const omitted = unique.len > max_instances ? unique.len - max_instances | 0 : 0;
  return new _M0TP37xmatrix8web__mbt22cache__history__models19MbtTraceRequestPlan(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len)), omitted);
}
function _M0FP37xmatrix8web__mbt22cache__history__models33atod__validate__bootstrap__config(limit, head_limit, wait_ms, concurrency, timeout_ms) {
  if (!_M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(limit) || (limit < 1 || limit > 500)) {
    return _M0FP37xmatrix8web__mbt22cache__history__models33atod__validate__bootstrap__configN6constrS3476;
  }
  if (!_M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(head_limit) || (head_limit < 1 || head_limit > limit)) {
    return _M0FP37xmatrix8web__mbt22cache__history__models33atod__validate__bootstrap__configN6constrS3477;
  }
  if (!_M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(concurrency) || (concurrency < 1 || concurrency > 8)) {
    return _M0FP37xmatrix8web__mbt22cache__history__models33atod__validate__bootstrap__configN6constrS3478;
  }
  if (!_M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(timeout_ms) || (timeout_ms < 1 || timeout_ms > 60000)) {
    return _M0FP37xmatrix8web__mbt22cache__history__models33atod__validate__bootstrap__configN6constrS3479;
  }
  if (!_M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(wait_ms) || (wait_ms < 0 || wait_ms > 25000)) {
    return _M0FP37xmatrix8web__mbt22cache__history__models33atod__validate__bootstrap__configN6constrS3480;
  }
  return undefined;
}
function _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelope(expected_instance_id, limit, is_plain_record, availability, complete_is_bool, complete, cursor_is_null, events_is_array, events_len, reason_valid, has_next_cursor, next_cursor_is_string, next_cursor) {
  if (!_M0FP37xmatrix8web__mbt22cache__history__models29atod__is__exact__instance__id(expected_instance_id)) {
    return _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3486;
  }
  if (!_M0FP37xmatrix8web__mbt22cache__history__models21is__safe__int__double(limit) || (limit < 1 || limit > 500)) {
    return _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3487;
  }
  if (!is_plain_record) {
    return _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3488;
  }
  let _tmp;
  const _p = "available";
  if (!(availability === _p)) {
    let _tmp$2;
    const _p$2 = "unavailable";
    if (!(availability === _p$2)) {
      const _p$3 = "expired";
      _tmp$2 = !(availability === _p$3);
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3489;
  }
  if (!complete_is_bool || (!cursor_is_null || !events_is_array)) {
    return _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3490;
  }
  if (!reason_valid) {
    return _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3491;
  }
  if (has_next_cursor && (!next_cursor_is_string || (next_cursor.length === 0 || next_cursor.length > 240))) {
    return _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3492;
  }
  const _p$2 = "available";
  if (!(availability === _p$2)) {
    if (complete || events_len !== 0) {
      return _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3493;
    }
    return _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3494;
  }
  if (events_len + 0 > limit) {
    return _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelopeN6recordS3495;
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models22MbtTraceEnvelopeResult(true, "", complete && !has_next_cursor);
}
function _M0FP37xmatrix8web__mbt22cache__history__models37atod__merge__history__responses__plan(requested_ids, resp_instance_ids, resp_availabilities, resp_completes, resp_event_ids) {
  const _bind = [];
  const req_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const requested = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < requested_ids.length) {
      const id = i >>> 0 < requested_ids.length ? requested_ids[i] : $oob();
      if (_M0FP37xmatrix8web__mbt22cache__history__models29atod__is__exact__instance__id(id) && !_M0MPB3Map8containsGsbE(req_seen, id)) {
        _M0MPB3Map3setGsbE(req_seen, id, true);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(requested, id);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const by_instance = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$2, 0, 0), undefined);
  let duplicate_response = false;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < resp_instance_ids.length) {
      _L: {
        const iid = i >>> 0 < resp_instance_ids.length ? resp_instance_ids[i] : $oob();
        if (!_M0MPB3Map8containsGsbE(req_seen, iid)) {
          break _L;
        }
        if (_M0MPB3Map8containsGsiE(by_instance, iid)) {
          duplicate_response = true;
        }
        _M0MPB3Map3setGsiE(by_instance, iid, i);
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = [];
  const seen_events = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const event_refs = new _M0TPB5ArrayGRP37xmatrix8web__mbt22cache__history__models17MbtMergedEventRefE([], 0);
  let all_complete = requested.len > 0 && (!duplicate_response && by_instance.size === requested.len);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < requested.len) {
      _L: {
        if (i < 0 || i >= requested.len) {
          $panic();
        }
        const iid = requested.buf[i];
        const _bind$4 = _M0MPB3Map3getGsiE(by_instance, iid);
        if (_bind$4 === undefined) {
          all_complete = false;
        } else {
          const _Some = _bind$4;
          const _r_idx = _Some;
          const avail = _r_idx < resp_availabilities.length ? (_r_idx >>> 0 < resp_availabilities.length ? resp_availabilities[_r_idx] : $oob()) : "";
          const comp = _r_idx < resp_completes.length && (_r_idx >>> 0 < resp_completes.length ? resp_completes[_r_idx] : $oob());
          const _p = "available";
          if (!(avail === _p)) {
            all_complete = false;
            break _L;
          }
          if (!comp) {
            all_complete = false;
          }
          if (_r_idx < resp_event_ids.length) {
            const evs = _r_idx >>> 0 < resp_event_ids.length ? resp_event_ids[_r_idx] : $oob();
            let _tmp$4 = 0;
            while (true) {
              const e_idx = _tmp$4;
              if (e_idx < evs.length) {
                const eid = e_idx >>> 0 < evs.length ? evs[e_idx] : $oob();
                if (!_M0MPB3Map8containsGsbE(seen_events, eid)) {
                  _M0MPB3Map3setGsbE(seen_events, eid, true);
                  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(event_refs, new _M0TP37xmatrix8web__mbt22cache__history__models17MbtMergedEventRef(_r_idx, e_idx));
                }
                _tmp$4 = e_idx + 1 | 0;
                continue;
              } else {
                break;
              }
            }
          }
        }
        break _L;
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models18MbtMergedTracePlan(all_complete, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt22cache__history__models23MbtCompactChannelActionE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt22cache__history__models17MbtMergedEventRefE(event_refs.buf, 0, event_refs.len)));
}
function _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copy(phase, complete, has_next_cursor, has_stale_since, reason) {
  if (phase === "loading" || has_stale_since) {
    return undefined;
  }
  if (phase === "available" && (complete || has_next_cursor)) {
    return undefined;
  }
  if (phase === "available") {
    return _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6constrS3545;
  }
  if (phase === "expired") {
    return _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6constrS3547;
  }
  if (phase === "unavailable") {
    if (_M0MPC16string6String8contains(reason, _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6recordS3548)) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "The exact Agent host did not answer the latest live-sync request. ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN19retry__no__fallbackS3555);
      return new _M0TP37xmatrix8web__mbt22cache__history__models18MbtTraceStatusCopy("Agent host timed out", _string_builder.val);
    }
    if (reason === "host_overloaded") {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "Too many trace reads are open for this instance right now. ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN19retry__no__fallbackS3555);
      return new _M0TP37xmatrix8web__mbt22cache__history__models18MbtTraceStatusCopy("Agent host is busy", _string_builder.val);
    }
    if (reason === "host_offline") {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "Local trace history is unavailable until the exact Agent host can answer. ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN19retry__no__fallbackS3555);
      return new _M0TP37xmatrix8web__mbt22cache__history__models18MbtTraceStatusCopy("Agent host is offline", _string_builder.val);
    }
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "The Agent host is connected but did not return this instance's trace history. ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN19retry__no__fallbackS3555);
    return new _M0TP37xmatrix8web__mbt22cache__history__models18MbtTraceStatusCopy("Agent host could not read its trace", _string_builder.val);
  }
  if (phase === "error") {
    if (reason === "trace_access_denied" || reason === "http_403") {
      return _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6constrS3550;
    }
    if (reason === "http_401") {
      return _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6constrS3552;
    }
  }
  return _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copyN6constrS3554;
}
function _M0FP37xmatrix8web__mbt22cache__history__models34atod__hold__read__through__failure(has_prev, prev_phase, prev_complete, prev_has_stale_since, prev_stale_since, next_phase, next_reason, now, grace_ms) {
  let _tmp;
  if (!has_prev) {
    _tmp = true;
  } else {
    const _p = "available";
    _tmp = !(prev_phase === _p);
  }
  if (_tmp) {
    return _M0FP37xmatrix8web__mbt22cache__history__models34atod__hold__read__through__failureN6recordS3565;
  }
  const is_auth_failure = next_reason === "trace_access_denied" || (next_reason === "http_401" || next_reason === "http_403");
  const transient = next_phase === "unavailable" || next_phase === "error" && !is_auth_failure;
  if (!transient) {
    return _M0FP37xmatrix8web__mbt22cache__history__models34atod__hold__read__through__failureN6recordS3566;
  }
  const stale_since = prev_has_stale_since ? prev_stale_since : now;
  if (now - stale_since >= grace_ms) {
    return _M0FP37xmatrix8web__mbt22cache__history__models34atod__hold__read__through__failureN6recordS3567;
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models19MbtHeldTraceFailure(true, prev_complete, stale_since);
}
function _M0FP37xmatrix8web__mbt22cache__history__models30atod__older__page__error__copy(phase, reason) {
  if (reason === "host_paging_unsupported") {
    return "This Agent host predates trace paging. Update it with xmatrix update to load earlier steps.";
  }
  if (reason === "trace_access_denied" || reason === "http_403") {
    return "You can no longer view this trace.";
  }
  if (phase === "expired") {
    return "This instance no longer retains its trace history.";
  }
  if (phase === "unavailable" || _M0MPC16string6String8contains(reason, _M0FP37xmatrix8web__mbt22cache__history__models30atod__older__page__error__copyN6recordS3580)) {
    return "The Agent host did not answer. Try again.";
  }
  return "Earlier trace could not be loaded. Try again.";
}
function _M0FP37xmatrix8web__mbt22cache__history__models34atod__bounded__http__failure__code(has_code, raw_code, status) {
  if (has_code) {
    const trimmed = _M0FP37xmatrix8web__mbt22cache__history__models9trim__str(raw_code);
    if (trimmed.length > 0 && trimmed.length <= 120) {
      return trimmed;
    }
  }
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _p = "http_";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGiE(_string_builder, status);
  return _string_builder.val;
}
function _M0FP37xmatrix8web__mbt22cache__history__models36atod__pick__newest__order__watermark(stream_ids, sequences, has_prior, prior_stream_id, prior_sequence) {
  const n = stream_ids.length < sequences.length ? stream_ids.length : sequences.length;
  let best_idx = -1;
  let best_seq = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      _L: {
        if ((i >>> 0 < stream_ids.length ? stream_ids[i] : $oob()).length === 0) {
          break _L;
        }
        if (best_idx < 0 || (i >>> 0 < sequences.length ? sequences[i] : $oob()) > best_seq) {
          best_idx = i;
          best_seq = i >>> 0 < sequences.length ? sequences[i] : $oob();
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (best_idx < 0) {
    return _M0FP37xmatrix8web__mbt22cache__history__models36atod__pick__newest__order__watermarkN6recordS3588;
  }
  let _tmp$2;
  if (has_prior) {
    let _tmp$3;
    const _tmp$4 = best_idx;
    if (prior_stream_id === (_tmp$4 >>> 0 < stream_ids.length ? stream_ids[_tmp$4] : $oob())) {
      _tmp$3 = prior_sequence > best_seq;
    } else {
      _tmp$3 = false;
    }
    _tmp$2 = _tmp$3;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtOrderWatermarkResult(true, best_idx);
  }
  return new _M0TP37xmatrix8web__mbt22cache__history__models23MbtOrderWatermarkResult(false, best_idx);
}
export { _M0FP37xmatrix8web__mbt22cache__history__models24wsn__mobile__back__state as wsnMobileBackState, _M0FP37xmatrix8web__mbt22cache__history__models20wsn__is__fleet__view as wsnIsFleetView, _M0FP37xmatrix8web__mbt22cache__history__models18wsn__dock__tab__of as wsnDockTabOf, _M0FP37xmatrix8web__mbt22cache__history__models18wsn__is__app__view as wsnIsAppView, _M0FP37xmatrix8web__mbt22cache__history__models30wsn__view__for__route__segment as wsnViewForRouteSegment, _M0FP37xmatrix8web__mbt22cache__history__models29wsn__conversation__view__open as wsnConversationViewOpen, _M0FP37xmatrix8web__mbt22cache__history__models21wsn__app__route__info as wsnAppRouteInfo, _M0FP37xmatrix8web__mbt22cache__history__models20wsn__app__view__path as wsnAppViewPath, _M0FP37xmatrix8web__mbt22cache__history__models19wsn__pathname__only as wsnPathnameOnly, _M0FP37xmatrix8web__mbt22cache__history__models30wsn__plan__browser__path__push as wsnPlanBrowserPathPush, _M0FP37xmatrix8web__mbt22cache__history__models31wsn__plan__pending__nav__status as wsnPlanPendingNavStatus, _M0FP37xmatrix8web__mbt22cache__history__models20wnh__nav__path__base as wnhNavPathBase, _M0FP37xmatrix8web__mbt22cache__history__models28wnh__infer__nav__entry__meta as wnhInferNavEntryMeta, _M0FP37xmatrix8web__mbt22cache__history__models20wnh__create__initial as wnhCreateInitial, _M0FP37xmatrix8web__mbt22cache__history__models9wnh__push as wnhPush, _M0FP37xmatrix8web__mbt22cache__history__models12wnh__replace as wnhReplace, _M0FP37xmatrix8web__mbt22cache__history__models26wnh__update__current__meta as wnhUpdateCurrentMeta, _M0FP37xmatrix8web__mbt22cache__history__models33wnh__update__current__scroll__top as wnhUpdateCurrentScrollTop, _M0FP37xmatrix8web__mbt22cache__history__models29wnh__nav__shortcut__direction as wnhNavShortcutDirection, _M0FP37xmatrix8web__mbt22cache__history__models25wnh__sync__on__pop__state as wnhSyncOnPopState, _M0FP37xmatrix8web__mbt22cache__history__models32wnh__plan__scroll__restore__tick as wnhPlanScrollRestoreTick, _M0FP37xmatrix8web__mbt22cache__history__models22wnh__plan__jump__delta as wnhPlanJumpDelta, _M0FP37xmatrix8web__mbt22cache__history__models35tvm__compact__invocation__body__key as tvmCompactInvocationBodyKey, _M0FP37xmatrix8web__mbt22cache__history__models41tvm__select__invocation__placeholder__ids as tvmSelectInvocationPlaceholderIds, _M0FP37xmatrix8web__mbt22cache__history__models23tvm__held__scope__reuse as tvmHeldScopeReuse, _M0FP37xmatrix8web__mbt22cache__history__models36tvm__select__prioritized__scope__ids as tvmSelectPrioritizedScopeIds, _M0FP37xmatrix8web__mbt22cache__history__models34tvm__collect__visible__row__scopes as tvmCollectVisibleRowScopes, _M0FP37xmatrix8web__mbt22cache__history__models38tvm__resolve__next__first__item__index as tvmResolveNextFirstItemIndex, _M0FP37xmatrix8web__mbt22cache__history__models43tvm__has__non__tail__row__structure__change as tvmHasNonTailRowStructureChange, _M0FP37xmatrix8web__mbt22cache__history__models40tvm__assign__stable__timeline__row__keys as tvmAssignStableTimelineRowKeys, _M0FP37xmatrix8web__mbt22cache__history__models36tvm__estimate__timeline__row__height as tvmEstimateTimelineRowHeight, _M0FP37xmatrix8web__mbt22cache__history__models34tvm__compute__exposed__high__water as tvmComputeExposedHighWater, _M0FP37xmatrix8web__mbt22cache__history__models24tvm__message__anchor__id as tvmMessageAnchorId, _M0FP37xmatrix8web__mbt22cache__history__models24tvm__message__copy__text as tvmMessageCopyText, _M0FP37xmatrix8web__mbt22cache__history__models32tvm__reaction__reactors__summary as tvmReactionReactorsSummary, _M0FP37xmatrix8web__mbt22cache__history__models28tvm__attachment__copy__label as tvmAttachmentCopyLabel, _M0FP37xmatrix8web__mbt22cache__history__models30tra__select__anchor__candidate as traSelectAnchorCandidate, _M0FP37xmatrix8web__mbt22cache__history__models36tra__compute__scroll__delta__outcome as traComputeScrollDeltaOutcome, _M0FP37xmatrix8web__mbt22cache__history__models35tra__credit__browser__bottom__clamp as traCreditBrowserBottomClamp, _M0FP37xmatrix8web__mbt22cache__history__models36tra__plan__layout__correction__state as traPlanLayoutCorrectionState, _M0FP37xmatrix8web__mbt22cache__history__models27tra__compute__header__shift as traComputeHeaderShift, _M0FP37xmatrix8web__mbt22cache__history__models36tra__compute__idle__recapture__delay as traComputeIdleRecaptureDelay, _M0FP37xmatrix8web__mbt22cache__history__models23tra__plan__settle__tick as traPlanSettleTick, _M0FP37xmatrix8web__mbt22cache__history__models22tra__plan__user__input as traPlanUserInput, _M0FP37xmatrix8web__mbt22cache__history__models30tra__plan__hold__layout__delta as traPlanHoldLayoutDelta, _M0FP37xmatrix8web__mbt22cache__history__models21prd__diff__class__for as prdDiffClassFor, _M0FP37xmatrix8web__mbt22cache__history__models33prd__compute__scroll__target__top as prdComputeScrollTargetTop, _M0FP37xmatrix8web__mbt22cache__history__models28prd__overlaps__active__range as prdOverlapsActiveRange, _M0FP37xmatrix8web__mbt22cache__history__models30prd__plan__textblock__segments as prdPlanTextblockSegments, _M0FP37xmatrix8web__mbt22cache__history__models23prd__clamp__diff__index as prdClampDiffIndex, _M0FP37xmatrix8web__mbt22cache__history__models23prd__plan__view__update as prdPlanViewUpdate, _M0FP37xmatrix8web__mbt22cache__history__models29prd__plan__show__recent__diff as prdPlanShowRecentDiff, _M0FP37xmatrix8web__mbt22cache__history__models36pom__find__suggested__actions__index as pomFindSuggestedActionsIndex, _M0FP37xmatrix8web__mbt22cache__history__models30pom__visible__harnesses__count as pomVisibleHarnessesCount, _M0FP37xmatrix8web__mbt22cache__history__models31pom__find__result__agent__index as pomFindResultAgentIndex, _M0FP37xmatrix8web__mbt22cache__history__models25pom__plan__phone__summary as pomPlanPhoneSummary, _M0FP37xmatrix8web__mbt22cache__history__models31pom__normalize__system__machine as pomNormalizeSystemMachine, _M0FP37xmatrix8web__mbt22cache__history__models34fie__parse__connector__embed__href as fieParseConnectorEmbedHref, _M0FP37xmatrix8web__mbt22cache__history__models34fie__parse__connector__embed__code as fieParseConnectorEmbedCode, _M0FP37xmatrix8web__mbt22cache__history__models26fie__normalize__embed__url as fieNormalizeEmbedUrl, _M0FP37xmatrix8web__mbt22cache__history__models32fie__parse__github__pr__url__key as fieParseGitHubPullRequestUrlKey, _M0FP37xmatrix8web__mbt22cache__history__models33fie__parse__github__run__url__key as fieParseGitHubWorkflowRunUrlKey, _M0FP37xmatrix8web__mbt22cache__history__models36fie__parse__github__run__message__id as fieParseGitHubRunMessageId, _M0FP37xmatrix8web__mbt22cache__history__models31fie__extract__text__embed__refs as fieExtractTextEmbedRefs, _M0FP37xmatrix8web__mbt22cache__history__models26fie__collapse__plain__text as fieCollapsePlainText, _M0FP37xmatrix8web__mbt22cache__history__models28fie__plan__paragraph__embeds as fiePlanParagraphEmbeds, _M0FP37xmatrix8web__mbt22cache__history__models21fie__build__slot__key as fieBuildSlotKey, _M0FP37xmatrix8web__mbt22cache__history__models36cobc__advance__opening__frame__visit as cobcAdvanceOpeningFrameVisit, _M0FP37xmatrix8web__mbt22cache__history__models35cobc__bundled__page__edits__ttl__ms as cobcBundledPageEditsTtlMs, _M0FP37xmatrix8web__mbt22cache__history__models26cobc__can__apply__sidecars as cobcCanApplySidecars, _M0FP37xmatrix8web__mbt22cache__history__models39cobc__should__record__sidecar__revision as cobcShouldRecordSidecarRevision, _M0FP37xmatrix8web__mbt22cache__history__models34cobc__normalize__content__revision as cobcNormalizeContentRevision, _M0FP37xmatrix8web__mbt22cache__history__models32cobc__parse__page__revision__key as cobcParsePageRevisionKey, _M0FP37xmatrix8web__mbt22cache__history__models25cobc__merge__keyed__order as cobcMergeKeyedOrder, _M0FP37xmatrix8web__mbt22cache__history__models28cobc__merge__unique__strings as cobcMergeUniqueStrings, _M0FP37xmatrix8web__mbt22cache__history__models37cobc__plan__bundled__launches__update as cobcPlanBundledLaunchesUpdate, _M0FP37xmatrix8web__mbt22cache__history__models38cobc__plan__bundled__page__edits__seed as cobcPlanBundledPageEditsSeed, _M0FP37xmatrix8web__mbt22cache__history__models38cobc__plan__page__edits__query__action as cobcPlanPageEditsQueryAction, _M0FP37xmatrix8web__mbt22cache__history__models34cobc__can__read__bundled__launches as cobcCanReadBundledLaunches, _M0FP37xmatrix8web__mbt22cache__history__models38cobc__plan__read__bundled__page__edits as cobcPlanReadBundledPageEdits, _M0FP37xmatrix8web__mbt22cache__history__models37cobc__plan__prefetch__edit__snapshots as cobcPlanPrefetchEditSnapshots, _M0FP37xmatrix8web__mbt22cache__history__models37cobc__plan__missing__embed__page__ids as cobcPlanMissingEmbedPageIds, _M0FP37xmatrix8web__mbt22cache__history__models35cobc__plan__persisted__bundle__refs as cobcPlanPersistedBundleRefs, _M0FP37xmatrix8web__mbt22cache__history__models41cobc__plan__disk__open__bundle__admission as cobcPlanDiskOpenBundleAdmission, _M0FP37xmatrix8web__mbt22cache__history__models29chb__history__revision__floor as chbHistoryRevisionFloor, _M0FP37xmatrix8web__mbt22cache__history__models23chb__can__accept__delta as chbCanAcceptDelta, _M0FP37xmatrix8web__mbt22cache__history__models23chb__plan__commit__meta as chbPlanCommitMeta, _M0FP37xmatrix8web__mbt22cache__history__models22chb__plan__apply__page as chbPlanApplyPage, _M0FP37xmatrix8web__mbt22cache__history__models21chb__plan__warm__page as chbPlanWarmPage, _M0FP37xmatrix8web__mbt22cache__history__models25chb__plan__socket__update as chbPlanSocketUpdate, _M0FP37xmatrix8web__mbt22cache__history__models21chb__plan__invalidate as chbPlanInvalidate, _M0FP37xmatrix8web__mbt22cache__history__models24chb__can__project__flush as chbCanProjectFlush, _M0FP37xmatrix8web__mbt22cache__history__models24chb__plan__settle__flush as chbPlanSettleFlush, _M0FP37xmatrix8web__mbt22cache__history__models25chb__plan__compact__order as chbPlanCompactOrder, _M0FP37xmatrix8web__mbt22cache__history__models25ch__calendar__day__number as chCalendarDayNumber, _M0FP37xmatrix8web__mbt22cache__history__models31ch__classify__timestamp__bucket as chClassifyTimestampBucket, _M0FP37xmatrix8web__mbt22cache__history__models26ch__same__position__cursor as chSamePositionCursor, _M0FP37xmatrix8web__mbt22cache__history__models30ch__compare__position__cursors as chComparePositionCursors, _M0FP37xmatrix8web__mbt22cache__history__models37ch__earliest__position__cursor__index as chEarliestPositionCursorIndex, _M0FP37xmatrix8web__mbt22cache__history__models26ch__pick__position__cursor as chPickPositionCursor, _M0FP37xmatrix8web__mbt22cache__history__models41ch__history__page__proves__sequence__head as chHistoryPageProvesSequenceHead, _M0FP37xmatrix8web__mbt22cache__history__models39ch__resolve__effective__presented__head as chResolveEffectivePresentedHead, _M0FP37xmatrix8web__mbt22cache__history__models46ch__resolve__incremental__catch__up__watermark as chResolveIncrementalCatchUpWatermark, _M0FP37xmatrix8web__mbt22cache__history__models34ch__plan__edited__history__message as chPlanEditedHistoryMessage, _M0FP37xmatrix8web__mbt22cache__history__models31ch__plan__with__held__judgments as chPlanWithHeldJudgments, _M0FP37xmatrix8web__mbt22cache__history__models41ch__resolve__applied__channel__has__older as chResolveAppliedChannelHasOlder, _M0FP37xmatrix8web__mbt22cache__history__models26ccr__next__catalog__leases as ccrNextCatalogLeases, _M0FP37xmatrix8web__mbt22cache__history__models31ccr__coalesce__catalog__changes as ccrCoalesceCatalogChanges, _M0FP37xmatrix8web__mbt22cache__history__models29ccr__query__catalog__revision as ccrQueryCatalogRevision, _M0FP37xmatrix8web__mbt22cache__history__models28ccr__plan__observe__revision as ccrPlanObserveRevision, _M0FP37xmatrix8web__mbt22cache__history__models31ccr__is__search__catalog__query as ccrIsSearchCatalogQuery, _M0FP37xmatrix8web__mbt22cache__history__models27ccr__is__conversation__list as ccrIsConversationList, _M0FP37xmatrix8web__mbt22cache__history__models27ccr__in__conversation__list as ccrInConversationList, _M0FP37xmatrix8web__mbt22cache__history__models32ccr__plan__message__query__moves as ccrPlanMessageQueryMoves, _M0FP37xmatrix8web__mbt22cache__history__models26ccr__plan__resolve__chunks as ccrPlanResolveChunks, _M0FP37xmatrix8web__mbt22cache__history__models26ccr__plan__commit__resolve as ccrPlanCommitResolve, _M0FP37xmatrix8web__mbt22cache__history__models27atod__live__sync__delay__ms as atodLiveSyncDelayMs, _M0FP37xmatrix8web__mbt22cache__history__models29atod__is__exact__instance__id as atodIsExactInstanceId, _M0FP37xmatrix8web__mbt22cache__history__models21atod__bounded__reason as atodBoundedReason, _M0FP37xmatrix8web__mbt22cache__history__models29atod__plan__history__requests as atodPlanHistoryRequests, _M0FP37xmatrix8web__mbt22cache__history__models33atod__validate__bootstrap__config as atodValidateBootstrapConfig, _M0FP37xmatrix8web__mbt22cache__history__models34atod__validate__response__envelope as atodValidateResponseEnvelope, _M0FP37xmatrix8web__mbt22cache__history__models37atod__merge__history__responses__plan as atodMergeHistoryResponsesPlan, _M0FP37xmatrix8web__mbt22cache__history__models18atod__status__copy as atodStatusCopy, _M0FP37xmatrix8web__mbt22cache__history__models34atod__hold__read__through__failure as atodHoldReadThroughFailure, _M0FP37xmatrix8web__mbt22cache__history__models30atod__older__page__error__copy as atodOlderPageErrorCopy, _M0FP37xmatrix8web__mbt22cache__history__models34atod__bounded__http__failure__code as atodBoundedHttpFailureCode, _M0FP37xmatrix8web__mbt22cache__history__models36atod__pick__newest__order__watermark as atodPickNewestOrderWatermark }
//# sourceMappingURL=cache_history_models.js.map
