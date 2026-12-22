// Generated from apps/web/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
var $reinterpret_view = new DataView(new ArrayBuffer(8));
function $i64_reinterpret_f64(a) {
  $reinterpret_view.setBigUint64(0, BigInt.asUintN(64, a), false);
  return $reinterpret_view.getFloat64(0, false);
}
function _M0TPC28internal7strconv9FloatInfo(param0, param1, param2) {
  this.mantissa_bits = param0;
  this.exponent_bits = param1;
  this.bias = param2;
}
function _M0DTPC14json4Json4Null() {}
_M0DTPC14json4Json4Null.prototype.$tag = 0;
var _M0DTPC14json4Json4Null__ = new _M0DTPC14json4Json4Null();
function _M0DTPC14json4Json4True() {}
_M0DTPC14json4Json4True.prototype.$tag = 1;
var _M0DTPC14json4Json4True__ = new _M0DTPC14json4Json4True();
function _M0DTPC14json4Json5False() {}
_M0DTPC14json4Json5False.prototype.$tag = 2;
var _M0DTPC14json4Json5False__ = new _M0DTPC14json4Json5False();
function _M0DTPC14json4Json6Number(param0, param1) {
  this._0 = param0;
  this._1 = param1;
}
_M0DTPC14json4Json6Number.prototype.$tag = 3;
function _M0DTPC14json4Json6String(param0) {
  this._0 = param0;
}
_M0DTPC14json4Json6String.prototype.$tag = 4;
function _M0DTPC14json4Json5Array(param0) {
  this._0 = param0;
}
_M0DTPC14json4Json5Array.prototype.$tag = 5;
function _M0DTPC14json4Json6Object(param0) {
  this._0 = param0;
}
_M0DTPC14json4Json6Object.prototype.$tag = 6;
function _M0TP37xmatrix8web__mbt12shell__state24MbtTimelineScrollPosPlan(param0, param1, param2, param3, param4) {
  this.ignore = param0;
  this.clearBottomStick = param1;
  this.runStickCleanup = param2;
  this.clearPendingChannelScroll = param3;
  this.updatePinnedAndTop = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state25MbtTimelineTailScrollPlan(param0, param1, param2, param3) {
  this.action = param0;
  this.scrollBottomNow = param1;
  this.nextBottomStickUntilMs = param2;
  this.settleOpening = param3;
}
function _M0TP37xmatrix8web__mbt12shell__state29MbtThreadRootContextGuardPlan(param0, param1, param2) {
  this.shouldBuild = param0;
  this.parentChannelId = param1;
  this.rootMessageId = param2;
}
function _M0TP37xmatrix8web__mbt12shell__state25MbtLocalSaveOverlayResult(param0, param1, param2) {
  this.mode = param0;
  this.localSave = param1;
  this.showConflictingBody = param2;
}
function _M0TP37xmatrix8web__mbt12shell__state23MbtOlderHistoryLoadPlan(param0, param1, param2) {
  this.action = param0;
  this.clearHistoryError = param1;
  this.setOlderLoading = param2;
}
function _M0TP37xmatrix8web__mbt12shell__state27MbtAdministeredMemberResult(param0, param1) {
  this.allowed = param0;
  this.errorMessage = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state24MbtInternalLinkRoutePlan(param0) {
  this.action = param0;
}
function _M0TP37xmatrix8web__mbt12shell__state17MbtEmbedStartPlan(param0, param1, param2) {
  this.action = param0;
  this.targetSpaceId = param1;
  this.memberName = param2;
}
function _M0TP37xmatrix8web__mbt12shell__state20MbtWorkspaceLoadPlan(param0, param1, param2, param3, param4) {
  this.mode = param0;
  this.loadingWorkspace = param1;
  this.applyProjects = param2;
  this.applyEvents = param3;
  this.applySpaces = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state24MbtCanonicalPathSyncPlan(param0, param1, param2) {
  this.shouldReplace = param0;
  this.replaceTarget = param1;
  this.browserPath = param2;
}
function _M0TP37xmatrix8web__mbt12shell__state25MbtRemoteHistoryApplyPlan(param0, param1, param2, param3, param4) {
  this.shouldApply = param0;
  this.mapClientMessageId = param1;
  this.filterOutgoingByClientId = param2;
  this.invalidateOlderPrefetcher = param3;
  this.setHistoryChannelAndStopLoading = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state33MbtWorkspaceRefetchIntervalResult(param0, param1) {
  this.enabled = param0;
  this.intervalMs = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state21MbtDismissProblemPlan(param0, param1) {
  this.shouldRun = param0;
  this.cancelQuotaRetries = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state30MbtInstallDesktopCliResultPlan(param0) {
  this.action = param0;
}
function _M0TP37xmatrix8web__mbt12shell__state23MbtTimelineFastPathPlan(param0) {
  this.mode = param0;
}
function _M0TP37xmatrix8web__mbt12shell__state22MbtDeliverOutgoingPlan(param0, param1, param2, param3, param4) {
  this.canDeliver = param0;
  this.scrollMode = param1;
  this.seedAttachmentMedia = param2;
  this.registerEmbedOutbox = param3;
  this.broadcastUpsert = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state20MbtResolveUnsentPlan(param0, param1) {
  this.mode = param0;
  this.registerEmbedOutbox = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state26MbtCliSessionSavedStepPlan(param0) {
  this.action = param0;
}
function _M0TP37xmatrix8web__mbt12shell__state25MbtLocalActionGuardResult(param0, param1) {
  this.allowed = param0;
  this.errorMessage = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state23MbtDaemonStartGuardPlan(param0, param1) {
  this.action = param0;
  this.errorMessage = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state29MbtOpenAgentCreateGuardResult(param0, param1) {
  this.allowed = param0;
  this.errorMessage = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state19MbtSwitchIntentPlan(param0, param1, param2, param3, param4, param5, param6) {
  this.shouldAct = param0;
  this.holdPersist = param1;
  this.triggerPreload = param2;
  this.adoptSettledPreload = param3;
  this.cache = param4;
  this.checkpointClosed = param5;
  this.hasMessagesMsZero = param6;
}
function _M0TP37xmatrix8web__mbt12shell__state23MbtPointerRowIntentPlan(param0, param1, param2, param3) {
  this.clearDwell = param0;
  this.scheduleDwellPreload = param1;
  this.noteSwitchIntent = param2;
  this.preloadImmediately = param3;
}
function _M0TP37xmatrix8web__mbt12shell__state14MbtPreloadPlan(param0, param1, param2, param3) {
  this.action = param0;
  this.prefetchMissingEdits = param1;
  this.prefetchVerifiedEdits = param2;
  this.prefetchPrivateConnectors = param3;
}
function _M0TP37xmatrix8web__mbt12shell__state31MbtHistoryClearOrInvalidatePlan(param0, param1) {
  this.action = param0;
  this.requestRevalidation = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state24MbtApplyFocusHistoryPlan(param0, param1) {
  this.action = param0;
  this.invalidateMessageHistoryQueries = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state28MbtTimelineLayoutPreJumpPlan(param0, param1, param2, param3, param4) {
  this.action = param0;
  this.channelChanged = param1;
  this.tailChanged = param2;
  this.timelineRehydrated = param3;
  this.updateLastTarget = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state26MbtTimelineJumpOutcomePlan(param0, param1, param2, param3) {
  this.action = param0;
  this.clearPendingChannelScroll = param1;
  this.cancelJump = param2;
  this.armHighlight = param3;
}
function _M0TP37xmatrix8web__mbt12shell__state19MbtUnsentActionPlan(param0) {
  this.route = param0;
}
function _M0TP37xmatrix8web__mbt12shell__state27MbtSpaceLanguagePatchResult(param0, param1, param2) {
  this.ok = param0;
  this.errorMessage = param1;
  this.metadataJson = param2;
}
function _M0TP37xmatrix8web__mbt12shell__state19MbtRenameEntityPlan(param0, param1, param2) {
  this.status = param0;
  this.errorMessage = param1;
  this.nextName = param2;
}
function _M0TP37xmatrix8web__mbt12shell__state18MbtCreateSpacePlan(param0, param1, param2, param3) {
  this.status = param0;
  this.errorMessage = param1;
  this.name = param2;
  this.clearStateInput = param3;
}
function _M0TP37xmatrix8web__mbt12shell__state22MbtStartBlankSpacePlan(param0, param1) {
  this.action = param0;
  this.trimmedName = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state26MbtInternalChannelLinkPlan(param0, param1) {
  this.action = param0;
  this.preloadUuid = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state28MbtCreateNewConversationPlan(param0, param1, param2, param3, param4, param5, param6) {
  this.allowed = param0;
  this.errorMessage = param1;
  this.memberName = param2;
  this.explicitName = param3;
  this.useExplicitName = param4;
  this.includeCreatedByExtension = param5;
  this.hasExtraMeta = param6;
}
function _M0TP37xmatrix8web__mbt12shell__state31MbtBeginConversationRecoverPlan(param0) {
  this.action = param0;
}
function _M0TP37xmatrix8web__mbt12shell__state29MbtLastConversationReopenPlan(param0, param1, param2) {
  this.markChecked = param0;
  this.shouldReopen = param1;
  this.reopenAddress = param2;
}
function _M0TP37xmatrix8web__mbt12shell__state23MbtReopenedFallbackPlan(param0, param1) {
  this.shouldFallback = param0;
  this.listPath = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state27MbtWorkingSpaceRedirectPlan(param0, param1, param2) {
  this.markRedirected = param0;
  this.shouldRedirect = param1;
  this.targetSpaceId = param2;
}
function _M0TP37xmatrix8web__mbt12shell__state26MbtAgentTraceReconcilePlan(param0, param1, param2, param3, param4) {
  this.clearAllReplicas = param0;
  this.cancelBootstrap = param1;
  this.clearPanelState = param2;
  this.closeTarget = param3;
  this.bumpRevision = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state27MbtAgentTraceInvalidatePlan(param0, param1, param2, param3, param4) {
  this.shouldPurgeReplicas = param0;
  this.cancelBootstrap = param1;
  this.clearPanelState = param2;
  this.closeTarget = param3;
  this.bumpRevision = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state18MbtSendChannelPlan(param0, param1, param2, param3, param4, param5) {
  this.canSend = param0;
  this.fromComposer = param1;
  this.useUnderFromDraft = param2;
  this.useReplyTo = param3;
  this.commitDraft = param4;
  this.passDeliveryOptions = param5;
}
function _M0TP37xmatrix8web__mbt12shell__state26MbtOutgoingSendFailurePlan(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.shouldHandle = param0;
  this.failedStatus = param1;
  this.errorSource = param2;
  this.ackEmbedOutbox = param3;
  this.reconcileUnconfirmed = param4;
  this.setHistoryError = param5;
  this.refreshSpaceAllowance = param6;
  this.clearEmbedPageThread = param7;
}
function _M0TP37xmatrix8web__mbt12shell__state29MbtAttachmentRefResolveResult(param0, param1) {
  this.kind = param0;
  this.index = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state27MbtDesktopNotifSelectResult(param0) {
  this.notifyIndex = param0;
}
function _M0TP37xmatrix8web__mbt12shell__state24MbtReconnectPostSavePlan(param0, param1) {
  this.action = param0;
  this.machineId = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state32MbtReconnectHostnameFallbackPlan(param0, param1) {
  this.ok = param0;
  this.hostname = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state19MbtRebornSenderPlan(param0, param1, param2, param3, param4, param5) {
  this.action = param0;
  this.errorMessage = param1;
  this.target = param2;
  this.busyKey = param3;
  this.hasOrdinal = param4;
  this.ordinal = param5;
}
function _M0TP37xmatrix8web__mbt12shell__state23MbtSwitchCheckpointPlan(param0, param1) {
  this.action = param0;
  this.waitMs = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state24MbtHistoryQueryScopePlan(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13) {
  this.bypassCache = param0;
  this.contentRevision = param1;
  this.queryScopeHead = param2;
  this.isSequenceOlderQuery = param3;
  this.isPositionOlderQuery = param4;
  this.isOlderPageQuery = param5;
  this.isInitialTail = param6;
  this.tryTakePreload = param7;
  this.includeOpenBundle = param8;
  this.highPriority = param9;
  this.staleTimeMs = param10;
  this.useOlderTimeout = param11;
  this.timeoutMs = param12;
  this.enableOlderRetry = param13;
}
function _M0TPC16string10StringView(param0, param1, param2) {
  this.str = param0;
  this.start = param1;
  this.end = param2;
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
function _M0TPB4IterGUsRPC14json4JsonEE(param0, param1) {
  this.f = param0;
  this.size_hint = param1;
}
function $make_array_len_and_init(a, b) {
  const arr = new Array(a);
  arr.fill(b);
  return arr;
}
function _M0TPB9ArrayViewGkE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function $makebytes(a, b) {
  const arr = new Uint8Array(a);
  if (b !== 0) {
    arr.fill(b);
  }
  return arr;
}
function _M0TPB3MapGsRPC14json4JsonE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB5EntryGsRPC14json4JsonE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB8MutLocalGORPB5EntryGsRPC14json4JsonEE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGiE(param0) {
  this.val = param0;
}
function _M0DTPC16result6ResultGuRPB7FailureE3Err(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGuRPB7FailureE3Err.prototype.$tag = 0;
function _M0DTPC16result6ResultGuRPB7FailureE2Ok(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGuRPB7FailureE2Ok.prototype.$tag = 1;
function _M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar(param0, param1) {
  this._0 = param0;
  this._1 = param1;
}
_M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar.prototype.$tag = 6;
function _M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof() {}
_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof.prototype.$tag = 5;
var _M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__ = new _M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof();
function _M0DTPC15error5Error54moonbitlang_2fcore_2fjson_2eParseError_2eInvalidNumber(param0, param1) {
  this._0 = param0;
  this._1 = param1;
}
_M0DTPC15error5Error54moonbitlang_2fcore_2fjson_2eParseError_2eInvalidNumber.prototype.$tag = 4;
function _M0DTPC15error5Error59moonbitlang_2fcore_2fjson_2eParseError_2eInvalidIdentEscape(param0) {
  this._0 = param0;
}
_M0DTPC15error5Error59moonbitlang_2fcore_2fjson_2eParseError_2eInvalidIdentEscape.prototype.$tag = 3;
function _M0DTPC15error5Error53moonbitlang_2fcore_2fjson_2eParseError_2eDuplicateKey(param0, param1) {
  this._0 = param0;
  this._1 = param1;
}
_M0DTPC15error5Error53moonbitlang_2fcore_2fjson_2eParseError_2eDuplicateKey.prototype.$tag = 2;
function _M0DTPC15error5Error59moonbitlang_2fcore_2fjson_2eParseError_2eDepthLimitExceeded() {}
_M0DTPC15error5Error59moonbitlang_2fcore_2fjson_2eParseError_2eDepthLimitExceeded.prototype.$tag = 1;
function _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure(param0) {
  this._0 = param0;
}
_M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure.prototype.$tag = 0;
function _M0DTPC16result6ResultGRPC16string10StringViewRPB7FailureE3Err(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGRPC16string10StringViewRPB7FailureE3Err.prototype.$tag = 0;
function _M0DTPC16result6ResultGRPC16string10StringViewRPB7FailureE2Ok(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGRPC16string10StringViewRPB7FailureE2Ok.prototype.$tag = 1;
function _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPB7FailureE3Err(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGORPC28internal7strconv6NumberRPB7FailureE3Err.prototype.$tag = 0;
function _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPB7FailureE2Ok(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGORPC28internal7strconv6NumberRPB7FailureE2Ok.prototype.$tag = 1;
function _M0DTPC16result6ResultGdRPB7FailureE3Err(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGdRPB7FailureE3Err.prototype.$tag = 0;
function _M0DTPC16result6ResultGdRPB7FailureE2Ok(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGdRPB7FailureE2Ok.prototype.$tag = 1;
function _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE3Err(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE3Err.prototype.$tag = 0;
function _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok.prototype.$tag = 1;
function _M0TPC28internal7strconv6Number(param0, param1, param2, param3) {
  this.exponent = param0;
  this.mantissa = param1;
  this.negative = param2;
  this.many_digits = param3;
}
function _M0DTPC16result6ResultGdRPC15error5ErrorE3Err(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGdRPC15error5ErrorE3Err.prototype.$tag = 0;
function _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGdRPC15error5ErrorE2Ok.prototype.$tag = 1;
function $i64_clz(a) {
  a = BigInt.asUintN(64, a);
  if (a === 0n) return 64;
  const hi = Number(a >> 32n);
  if (hi !== 0) {
    return Math.clz32(hi);
  }
  return 32 + Math.clz32(Number(a & 0xffffffffn));
}
function _M0TPC28internal7strconv12EiselProduct(param0, param1) {
  this.lo = param0;
  this.hi = param1;
}
function _M0TPC28internal7strconv7Decimal(param0, param1, param2, param3, param4, param5) {
  this.digits = param0;
  this.digits_num = param1;
  this.decimal_point = param2;
  this.negative = param3;
  this.truncated = param4;
  this.overflowed = param5;
}
function _M0DTPC16result6ResultGRPC28internal7strconv7DecimalRPC15error5ErrorE3Err(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGRPC28internal7strconv7DecimalRPC15error5ErrorE3Err.prototype.$tag = 0;
function _M0DTPC16result6ResultGRPC28internal7strconv7DecimalRPC15error5ErrorE2Ok(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGRPC28internal7strconv7DecimalRPC15error5ErrorE2Ok.prototype.$tag = 1;
function $f64_convert_i64_u(a) {
  return Number(a);
}
function _M0DTPC16option6OptionGdE4None() {}
_M0DTPC16option6OptionGdE4None.prototype.$tag = 0;
var _M0DTPC16option6OptionGdE4None__ = new _M0DTPC16option6OptionGdE4None();
function _M0DTPC16option6OptionGdE4Some(param0) {
  this._0 = param0;
}
_M0DTPC16option6OptionGdE4Some.prototype.$tag = 1;
function _M0TPC14json8Position(param0, param1) {
  this.line = param0;
  this.column = param1;
}
function _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE3Err(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE3Err.prototype.$tag = 0;
function _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok.prototype.$tag = 1;
function _M0DTPC16result6ResultGcRPC14json10ParseErrorE3Err(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGcRPC14json10ParseErrorE3Err.prototype.$tag = 0;
function _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok.prototype.$tag = 1;
function _M0DTPC16result6ResultGiRPC14json10ParseErrorE3Err(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGiRPC14json10ParseErrorE3Err.prototype.$tag = 0;
function _M0DTPC16result6ResultGiRPC14json10ParseErrorE2Ok(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGiRPC14json10ParseErrorE2Ok.prototype.$tag = 1;
function _M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err.prototype.$tag = 0;
function _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok.prototype.$tag = 1;
function _M0DTPC16result6ResultGuRPC14json10ParseErrorE3Err(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGuRPC14json10ParseErrorE3Err.prototype.$tag = 0;
function _M0DTPC16result6ResultGuRPC14json10ParseErrorE2Ok(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGuRPC14json10ParseErrorE2Ok.prototype.$tag = 1;
function $f64_convert_i64(a) {
  return Number(BigInt.asIntN(64, a));
}
function _M0TPC14json11LexedNumber(param0, param1) {
  this.repr = param0;
  this.value = param1;
}
function _M0TPC14json14JsonNumberScan(param0, param1, param2, param3, param4) {
  this.negative = param0;
  this.is_integer = param1;
  this.mantissa = param2;
  this.exponent = param3;
  this.many_digits = param4;
}
function _M0TPC14json12ParseContext(param0, param1, param2, param3, param4) {
  this.offset = param0;
  this.input = param1;
  this.end_offset = param2;
  this.reject_duplicate_keys = param3;
  this.preserve_number_repr = param4;
}
function _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE3Err(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE3Err.prototype.$tag = 0;
function _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(param0) {
  this._0 = param0;
}
_M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok.prototype.$tag = 1;
function _M0TPB9ArrayViewGUsRPC14json4JsonEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRPC14json4JsonE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0DTPC14json11ParserStack9Outermost() {}
_M0DTPC14json11ParserStack9Outermost.prototype.$tag = 0;
var _M0DTPC14json11ParserStack9Outermost__ = new _M0DTPC14json11ParserStack9Outermost();
function _M0DTPC14json11ParserStack11InsideArray(param0, param1) {
  this._0 = param0;
  this._1 = param1;
}
_M0DTPC14json11ParserStack11InsideArray.prototype.$tag = 1;
function _M0DTPC14json11ParserStack12InsideObject(param0, param1, param2) {
  this._0 = param0;
  this._1 = param1;
  this._2 = param2;
}
_M0DTPC14json11ParserStack12InsideObject.prototype.$tag = 2;
function _M0TPB5ArrayGsE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRPC14json10WriteFrameE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0DTPC14json10WriteFrame5Array(param0, param1) {
  this._0 = param0;
  this._1 = param1;
}
_M0DTPC14json10WriteFrame5Array.prototype.$tag = 0;
function _M0DTPC14json10WriteFrame6Object(param0, param1) {
  this._0 = param0;
  this._1 = param1;
}
_M0DTPC14json10WriteFrame6Object.prototype.$tag = 1;
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state22MbtOlderPageCommitPlan(param0, param1, param2) {
  this.applyOpenBundle = param0;
  this.noProgress = param1;
  this.olderBoundaryUnverified = param2;
}
function _M0TP37xmatrix8web__mbt12shell__state15MbtJumpSeekPlan(param0, param1) {
  this.canSeek = param0;
  this.beforeSequence = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state16MbtEmbedOpenPlan(param0, param1) {
  this.action = param0;
  this.channelIdFromPath = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state18MbtStartupGatePlan(param0, param1, param2, param3, param4, param5) {
  this.hasChannelRoute = param0;
  this.isMessagesChannelRoute = param1;
  this.startupHistoryChannelId = param2;
  this.startupCatalogKey = param3;
  this.startupGateKey = param4;
  this.startupBackgroundReady = param5;
}
function _M0TP37xmatrix8web__mbt12shell__state20MbtFocusDispatchPlan(param0, param1, param2, param3, param4) {
  this.focusedChannelId = param0;
  this.immediateDispatch = param1;
  this.skipDuplicate = param2;
  this.leavingFocusedChannel = param3;
  this.shouldMobileLeaveReconcile = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state25MbtRouteSelectionDiffPlan(param0, param1, param2, param3, param4) {
  this.routeSelectionChanged = param0;
  this.closeMobileDetails = param1;
  this.routeNamesChannel = param2;
  this.effectiveRouteChannelId = param3;
  this.appendCachedChannel = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state27MbtRevokedSpacesAuditResult(param0, param1, param2) {
  this.hasUnauthorizedSelectedSpace = param0;
  this.unauthorizedSelectedSpaceId = param1;
  this.revokedCachedSpaceIds = param2;
}
function _M0TP37xmatrix8web__mbt12shell__state20MbtEmbedDisplayState(param0, param1, param2, param3) {
  this.pendingSendCount = param0;
  this.announcePendingSends = param1;
  this.selectedChannelHasDisplayedRows = param2;
  this.announceChannelDisplayed = param3;
}
function _M0TP37xmatrix8web__mbt12shell__state20MbtAppViewChangePlan(param0, param1, param2, param3, param4) {
  this.keepSelectedChannel = param0;
  this.keepSelectedPage = param1;
  this.clearSelectedPage = param2;
  this.clearSelectedChannel = param3;
  this.closeMobileDetails = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state23MbtOpenHumanProfilePlan(param0, param1, param2) {
  this.profileUserId = param0;
  this.useChangeAppView = param1;
  this.switchSpaceId = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdate(param0, param1) {
  this.channelId = param0;
  this.readSequence = param1;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt12shell__state26MbtRenderableOutgoingMatchE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state26MbtRenderableOutgoingMatch(param0, param1, param2, param3, param4, param5, param6) {
  this.outgoingIndex = param0;
  this.hasReplyTarget = param1;
  this.replyMessageId = param2;
  this.replyAuthor = param3;
  this.replyBody = param4;
  this.hasReplySequence = param5;
  this.replySequence = param6;
}
function _M0TP37xmatrix8web__mbt12shell__state18MbtSpaceDeletePlan(param0, param1, param2, param3) {
  this.allowed = param0;
  this.errorMessage = param1;
  this.navigateAfterDelete = param2;
  this.nextSpaceId = param3;
}
function _M0TP37xmatrix8web__mbt12shell__state26MbtOutgoingWatermarkResult(param0, param1) {
  this.nextMessageCount = param0;
  this.nextHistoryHeadSequence = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state18MbtEditMessagePlan(param0, param1, param2, param3, param4, param5, param6) {
  this.hasBaseBody = param0;
  this.baseBody = param1;
  this.reusePriorCommandId = param2;
  this.shouldPublish = param3;
  this.shouldSeedMedia = param4;
  this.shouldCommitAttachments = param5;
  this.isAttachmentsOnly = param6;
}
function _M0TP37xmatrix8web__mbt12shell__state27MbtReconciledAttachmentMeta(param0, param1) {
  this.nextId = param0;
  this.nextVersion = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state16MbtStopAgentPlan(param0, param1, param2, param3, param4, param5) {
  this.action = param0;
  this.errorMessage = param1;
  this.target = param2;
  this.hasOrdinal = param3;
  this.ordinal = param4;
  this.instanceId = param5;
}
function _M0TP37xmatrix8web__mbt12shell__state21MbtInterruptAgentPlan(param0, param1, param2, param3, param4, param5) {
  this.canSend = param0;
  this.cleanTarget = param1;
  this.busyKey = param2;
  this.hasOrdinal = param3;
  this.ordinal = param4;
  this.instanceId = param5;
}
function _M0TP37xmatrix8web__mbt12shell__state18MbtRebornAgentPlan(param0, param1, param2, param3, param4) {
  this.action = param0;
  this.errorMessage = param1;
  this.target = param2;
  this.ordinal = param3;
  this.instanceId = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state19MbtHandoffAgentPlan(param0, param1, param2, param3, param4, param5, param6) {
  this.action = param0;
  this.errorMessage = param1;
  this.target = param2;
  this.ordinal = param3;
  this.successorAgent = param4;
  this.targetChannelId = param5;
  this.locale = param6;
}
function _M0TP37xmatrix8web__mbt12shell__state22MbtReconcileEvalResult(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.errorMessage = param1;
  this.errorCode = param2;
  this.agentName = param3;
  this.shouldReconcileInstances = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state28MbtSaveAgentConfigValidation(param0, param1, param2, param3, param4, param5) {
  this.status = param0;
  this.errorMessage = param1;
  this.name = param2;
  this.runtime = param3;
  this.harnessSeed = param4;
  this.confirmDisplayName = param5;
}
function _M0TP37xmatrix8web__mbt12shell__state27MbtSwitchStalledStageResult(param0, param1) {
  this.stage = param0;
  this.waitingMs = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state20MbtOpeningFrameState(param0, param1, param2, param3, param4) {
  this.selectedChannelProvisional = param0;
  this.selectedChannelKnown = param1;
  this.enteringStaleCachedChannel = param2;
  this.historyRenderAuthorized = param3;
  this.awaitingOpeningMemory = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state24MbtChannelNavigationPlan(param0, param1, param2, param3, param4, param5, param6) {
  this.changingChannel = param0;
  this.clearComposing = param1;
  this.pendingExplicitSpaceId = param2;
  this.loadingHistory = param3;
  this.stalePreviewTarget = param4;
  this.jumpAction = param5;
  this.switchMode = param6;
}
function _M0TP37xmatrix8web__mbt12shell__state27MbtForgetDeletedChannelPlan(param0, param1, param2, param3) {
  this.clearSelection = param0;
  this.announceEmbedClear = param1;
  this.redirectRoute = param2;
  this.redirectPath = param3;
}
function _M0TP37xmatrix8web__mbt12shell__state24MbtPurgeRevokedSpacePlan(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.shouldPurge = param0;
  this.affectedChannelIds = param1;
  this.clearSelection = param2;
  this.announceEmbedClear = param3;
  this.removeUserQueries = param4;
  this.useTailStoreDelete = param5;
  this.useDirectSpaceCacheDelete = param6;
  this.shouldBroadcast = param7;
}
function _M0TP37xmatrix8web__mbt12shell__state23MbtHighWaterMergeResult(param0, param1, param2, param3, param4) {
  this.hasResult = param0;
  this.shouldStore = param1;
  this.nextHeadSequence = param2;
  this.hasNextRevision = param3;
  this.nextContentRevision = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state19MbtSidecarApplyPlan(param0, param1, param2, param3, param4) {
  this.resolvedSpaceId = param0;
  this.applyOpenBundle = param1;
  this.seedEmptyMemory = param2;
  this.seedBundledPageEdits = param3;
  this.schedulePersist = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state32MbtAuthoritativeHeadUpdateResult(param0, param1) {
  this.shouldUpdate = param0;
  this.nextHead = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state29MbtHistoryPagePostProcessPlan(param0, param1) {
  this.shouldNoteAuthoritativeHead = param0;
  this.shouldUpdateFreshInk = param1;
}
function _M0TP37xmatrix8web__mbt12shell__state34MbtRevisionSidecarInvalidationPlan(param0, param1, param2) {
  this.shouldInvalidate = param0;
  this.invalidateOpenBundle = param1;
  this.invalidatePageMessageEdits = param2;
}
function _M0TP37xmatrix8web__mbt12shell__state35MbtRevisionSidecarInvalidationInput(param0, param1, param2, param3, param4) {
  this.hasUserId = param0;
  this.hasPrevRevision = param1;
  this.prevRevision = param2;
  this.hasNextRevision = param3;
  this.nextRevision = param4;
}
function _M0TP37xmatrix8web__mbt12shell__state26MbtApplyChannelHistoryPlan(param0, param1, param2, param3, param4, param5) {
  this.invalidateOlderPrefetch = param0;
  this.deleteAuthoritativeHead = param1;
  this.invalidateOpenBundle = param2;
  this.invalidatePageMessageEdits = param3;
  this.recordSwitchMessages = param4;
  this.prewarmTimeline = param5;
}
function _M0TP37xmatrix8web__mbt12shell__state25MbtChannelSummarySyncPlan(param0, param1, param2, param3) {
  this.changed = param0;
  this.nextMessageCount = param1;
  this.useIncomingUpdatedAt = param2;
  this.useIncomingLastMessage = param3;
}
function _M0TP37xmatrix8web__mbt12shell__state22MbtHeadCatchUpStepPlan(param0, param1, param2) {
  this.action = param0;
  this.collectMessages = param1;
  this.nextCursor = param2;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS248GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4nextN6constrS249GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4IterN6constrS258GUsRPC14json4JsonEE = 0;
var _M0FPC16double14not__a__number = $i64_reinterpret_f64(9221120237041090561n);
var _M0FPC16double8infinity = $i64_reinterpret_f64(9218868437227405312n);
var _M0FPC16double13neg__infinity = $i64_reinterpret_f64(18442240474082181120n);
var _M0FPC28internal7strconv15range__err__str = "value out of range";
var _M0FPC28internal7strconv16syntax__err__str = "invalid syntax";
var _M0FPC28internal7strconv17min__19digit__int = 1000000000000000000n;
var _M0FPC28internal7strconv27eisel__lemire__pow10__table = [18054884314459144840n, 1671618768450675795n, 11284302696536965525n, 1044761730281672372n, 14105378370671206906n, 5917638181279478369n, 17631722963339008632n, 16620419763454123769n, 11019826852086880395n, 10387762352158827356n, 13774783565108600494n, 8373016921771146291n, 17218479456385750618n, 1242899115359157055n, 10761549660241094136n, 5388497965526861063n, 13451937075301367670n, 6735622456908576329n, 16814921344126709587n, 17642900107990496220n, 10509325840079193492n, 8720969558280366185n, 13136657300098991865n, 10901211947850457732n, 16420821625123739831n, 18238200953240460069n, 10263013515702337394n, 18316404623416369399n, 12828766894627921743n, 13672133742415685941n, 16035958618284902179n, 12478481159592219522n, 10022474136428063862n, 5493207715531443249n, 12528092670535079827n, 16089881681269079869n, 15660115838168849784n, 15500666083158961933n, 9787572398855531115n, 9687916301974351208n, 12234465498569413894n, 7498209359040551106n, 15293081873211767368n, 149389661945913074n, 9558176170757354605n, 93368538716195671n, 11947720213446693256n, 4728396691822632493n, 14934650266808366570n, 5910495864778290617n, 9334156416755229106n, 8305745933913819539n, 11667695520944036383n, 1158810380537498616n, 14584619401180045478n, 15283571030954036982n, 18230774251475056848n, 9881091751837770420n, 11394233907171910530n, 6175682344898606512n, 14242792383964888162n, 16942974967978033949n, 17803490479956110203n, 11955346673117766628n, 11127181549972568877n, 5166248661484910190n, 13908976937465711096n, 11069496845283525642n, 17386221171832138870n, 13836871056604407053n, 10866388232395086794n, 4036358391950366504n, 13582985290493858492n, 14268820026792733938n, 16978731613117323115n, 17836025033490917422n, 10611707258198326947n, 8841672636718129437n, 13264634072747908684n, 6440404777470273892n, 16580792590934885855n, 8050505971837842365n, 10362995369334303659n, 11949095260039733334n, 12953744211667879574n, 10324683056622278764n, 16192180264584849468n, 3682481783923072647n, 10120112665365530917n, 11524923151806696212n, 12650140831706913647n, 571095884476206553n, 15812676039633642058n, 14548927910877421904n, 9882922524771026286n, 13704765962725776594n, 12353653155963782858n, 7907585416552444934n, 15442066444954728573n, 661109733835780360n, 9651291528096705358n, 2719036592861056677n, 12064114410120881697n, 12622167777931096654n, 15080143012651102122n, 1942651667131707105n, 9425089382906938826n, 5825843310384704845n, 11781361728633673532n, 16505676174835656864n, 14726702160792091916n, 2185351144835019464n, 18408377700990114895n, 2731688931043774330n, 11505236063118821809n, 8624834609543440812n, 14381545078898527261n, 15392729280356688919n, 17976931348623159077n, 5405853545163697437n, 11235582092889474423n, 5684501474941004850n, 14044477616111843029n, 2493940825248868159n, 17555597020139803786n, 7729112049988473103n, 10972248137587377366n, 9442381049670183593n, 13715310171984221708n, 2579604275232953683n, 17144137714980277135n, 3224505344041192104n, 10715086071862673209n, 8932844867666826921n, 13393857589828341511n, 15777742103010921555n, 16742321987285426889n, 15110491610336264040n, 10463951242053391806n, 2526528228819083169n, 13079939052566739757n, 12381532322878629770n, 16349923815708424697n, 1641857348316123500n, 10218702384817765435n, 12555375888766046947n, 12773377981022206794n, 11082533842530170780n, 15966722476277758493n, 4629795266307937667n, 9979201547673599058n, 5199465050656154994n, 12474001934591998822n, 15722703350174969551n, 15592502418239998528n, 10430007150863936130n, 9745314011399999080n, 6518754469289960081n, 12181642514249998850n, 8148443086612450102n, 15227053142812498563n, 962181821410786819n, 9516908214257811601n, 16742264702877599426n, 11896135267822264502n, 7092772823314835570n, 14870169084777830627n, 18089338065998320271n, 9293855677986144142n, 8999993282035256217n, 11617319597482680178n, 2026619565689294464n, 14521649496853350222n, 11756646493966393888n, 18152061871066687778n, 5472436080603216552n, 11345038669416679861n, 8031958568804398249n, 14181298336770849826n, 14651634229432885715n, 17726622920963562283n, 9091170749936331336n, 11079139325602226427n, 3376138709496513133n, 13848924157002783033n, 18055231442152805128n, 17311155196253478792n, 8733981247408842698n, 10819471997658424245n, 5458738279630526686n, 13524339997073030306n, 11435108867965546262n, 16905424996341287883n, 5070514048102157020n, 10565890622713304927n, 863228270850154185n, 13207363278391631158n, 14914093393844856443n, 16509204097989538948n, 9419244705451294746n, 10318252561243461842n, 15110399977761835024n, 12897815701554327303n, 9664627935347517973n, 16122269626942909129n, 7469098900757009562n, 10076418516839318205n, 16197401859041600736n, 12595523146049147757n, 6411694268519837208n, 15744403932561434696n, 12626303854077184414n, 9840252457850896685n, 7891439908798240259n, 12300315572313620856n, 14475985904425188227n, 15375394465392026070n, 18094982380531485284n, 9609621540870016294n, 6697677969404790399n, 12012026926087520367n, 17595469498610763806n, 15015033657609400459n, 17382650854836066854n, 9384396036005875287n, 8558313775058847832n, 11730495045007344109n, 6086206200396171886n, 14663118806259180136n, 12219443768922602761n, 18328898507823975170n, 15274304711153253452n, 11455561567389984481n, 14158126462898171311n, 14319451959237480602n, 3862600023340550427n, 17899314949046850752n, 14051622066030463842n, 11187071843154281720n, 8782263791269039901n, 13983839803942852150n, 10977829739086299876n, 17479799754928565188n, 4498915137003099037n, 10924874846830353242n, 12035193997481712706n, 13656093558537941553n, 5820620459997365075n, 17070116948172426941n, 11887461593424094248n, 10668823092607766838n, 9735506505103752857n, 13336028865759708548n, 2946011094524915263n, 16670036082199635685n, 3682513868156144079n, 10418772551374772303n, 4607414176811284001n, 13023465689218465379n, 1147581702586717097n, 16279332111523081723n, 15269535183515560084n, 10174582569701926077n, 7237616480483531100n, 12718228212127407596n, 13658706619031801779n, 15897785265159259495n, 17073383273789752224n, 9936115790724537184n, 17588393573759676996n, 12420144738405671481n, 3538747893490044629n, 15525180923007089351n, 9035120885289943691n, 9703238076879430844n, 12564479580947296663n, 12129047596099288555n, 15705599476184120828n, 15161309495124110694n, 15020313326802763131n, 9475818434452569184n, 4776009810824339053n, 11844773043065711480n, 5970012263530423816n, 14805966303832139350n, 7462515329413029771n, 9253728939895087094n, 52386062455755702n, 11567161174868858867n, 9288854614924470436n, 14458951468586073584n, 6999382250228200141n, 18073689335732591980n, 8749227812785250177n, 11296055834832869987n, 14691639419845557168n, 14120069793541087484n, 13752863256379558556n, 17650087241926359355n, 17191079070474448196n, 11031304526203974597n, 8438581409832836170n, 13789130657754968246n, 15159912780718433117n, 17236413322193710308n, 9726518939043265588n, 10772758326371068942n, 15302446373756816800n, 13465947907963836178n, 9904685930341245193n, 16832434884954795223n, 3157485376071780683n, 10520271803096747014n, 8890957387685944783n, 13150339753870933768n, 1890324697752655170n, 16437924692338667210n, 2362905872190818963n, 10273702932711667006n, 6088502188546649756n, 12842128665889583757n, 16833999772538088003n, 16052660832361979697n, 7207441660390446292n, 10032913020226237310n, 16033866083812498692n, 12541141275282796638n, 10818960567910847557n, 15676426594103495798n, 4300328673033783639n, 9797766621314684873n, 16522763475928278486n, 12247208276643356092n, 6818396289628184396n, 15309010345804195115n, 8522995362035230495n, 9568131466127621947n, 3021029092058325107n, 11960164332659527433n, 17611344420355070096n, 14950205415824409292n, 8179122470161673908n, 9343878384890255807n, 14335323580705822000n, 11679847981112819759n, 13307468457454889596n, 14599809976391024699n, 12022649553391224092n, 18249762470488780874n, 10416625923311642211n, 11406101544055488046n, 11122077220497164286n, 14257626930069360058n, 4679224488766679549n, 17822033662586700072n, 15072402647813125244n, 11138771039116687545n, 9420251654883203278n, 13923463798895859431n, 16387000587031392001n, 17404329748619824289n, 15872064715361852097n, 10877706092887390181n, 3002511419460075705n, 13597132616109237726n, 8364825292752482535n, 16996415770136547158n, 1232659579085827361n, 10622759856335341973n, 14605470292210805812n, 13278449820419177467n, 4421779809981343554n, 16598062275523971834n, 915538744049291538n, 10373788922202482396n, 5183897733458195115n, 12967236152753102995n, 6479872166822743894n, 16209045190941378744n, 3488154190101041964n, 10130653244338361715n, 2180096368813151227n, 12663316555422952143n, 16560178516298602746n, 15829145694278690179n, 16088537126945865529n, 9893216058924181362n, 7749492695127472003n, 12366520073655226703n, 463493832054564196n, 15458150092069033378n, 14414425345350368957n, 9661343807543145861n, 13620701859271368502n, 12076679759428932327n, 3190819268807046916n, 15095849699286165408n, 17823582141290972357n, 9434906062053853380n, 11139738838306857723n, 11793632577567316725n, 13924673547883572154n, 14742040721959145907n, 3570783879572301480n, 18427550902448932383n, 18298537904747540562n, 11517219314030582739n, 18354115218108294707n, 14396524142538228424n, 18330958004207980480n, 17995655178172785531n, 4466953431550423984n, 11247284486357990957n, 486002885505321038n, 14059105607947488696n, 5219189625309039202n, 17573882009934360870n, 6523987031636299002n, 10983676256208975543n, 17912549950054850588n, 13729595320261219429n, 17779001419141175331n, 17161994150326524287n, 8388693718644305452n, 10726246343954077679n, 12160462601793772764n, 13407807929942597099n, 10588892233814828051n, 16759759912428246374n, 8624429273841147159n, 10474849945267653984n, 778582277723329070n, 13093562431584567480n, 973227847154161338n, 16366953039480709350n, 1216534808942701673n, 10229345649675443343n, 14595392310871352257n, 12786682062094304179n, 13632554370161802418n, 15983352577617880224n, 12429006944274865118n, 9989595361011175140n, 7768129340171790699n, 12486994201263968925n, 9710161675214738374n, 15608742751579961156n, 16749388112445810871n, 9755464219737475723n, 1244995533423855986n, 12194330274671844653n, 15391302472061983695n, 15242912843339805817n, 5404070034795315907n, 9526820527087378635n, 14906758817815542202n, 11908525658859223294n, 14021762503842039848n, 14885657073574029118n, 8303831092947774002n, 9303535670983768199n, 578208414664970847n, 11629419588729710248n, 14557818573613377271n, 14536774485912137810n, 18197273217016721589n, 18170968107390172263n, 13523219484416126178n, 11356855067118857664n, 15369541205401160717n, 14196068833898572081n, 765182433041899281n, 17745086042373215101n, 5568164059729762005n, 11090678776483259438n, 5785945546544795205n, 13863348470604074297n, 16455803970035769814n, 17329185588255092872n, 6734696907262548556n, 10830740992659433045n, 4209185567039092847n, 13538426240824291306n, 9873167977226253963n, 16923032801030364133n, 3118087934678041646n, 10576895500643977583n, 4254647968387469981n, 13221119375804971979n, 706623942056949572n, 16526399219756214973n, 14718337982853350677n, 10328999512347634358n, 11504804248497038125n, 12911249390434542948n, 5157633273766521849n, 16139061738043178685n, 6447041592208152311n, 10086913586276986678n, 6335244004343789146n, 12608641982846233347n, 17142427042284512241n, 15760802478557791684n, 16816347784428252397n, 9850501549098619803n, 1286845328412881940n, 12313126936373274753n, 15443614715798266137n, 15391408670466593442n, 5469460339465668959n, 9619630419041620901n, 8030098730593431003n, 12024538023802026126n, 14649309431669176658n, 15030672529752532658n, 9088264752731695015n, 9394170331095332911n, 10291851488884697288n, 11742712913869166139n, 8253128342678483706n, 14678391142336457674n, 5704724409920716729n, 18347988927920572092n, 16354277549255671720n, 11467493079950357558n, 998051431430019017n, 14334366349937946947n, 10470936326142299579n, 17917957937422433684n, 8476984389250486570n, 11198723710889021052n, 14521487280136329914n, 13998404638611276315n, 18151859100170412392n, 17498005798264095394n, 18078137856785627587n, 10936253623915059621n, 15910522178918405146n, 13670317029893824527n, 6053094668365842720n, 17087896287367280659n, 2954682317029915496n, 10679935179604550411n, 17987577512639554849n, 13349918974505688014n, 17872785872372055657n, 16687398718132110018n, 13117610303610293764n, 10429624198832568761n, 12810192458183821506n, 13037030248540710952n, 2177682517447613171n, 16296287810675888690n, 2722103146809516464n, 10185179881672430431n, 6313000485183335694n, 12731474852090538039n, 3279564588051781713n, 15914343565113172548n, 17934513790346890853n, 9946464728195732843n, 1985699082112030975n, 12433080910244666053n, 16317181907922202431n, 15541351137805832567n, 6561419329620589327n, 9713344461128645354n, 11018416108653950185n, 12141680576410806693n, 4549648098962661924n, 15177100720513508366n, 10298746142130715309n, 9485687950320942729n, 1825030320404309164n, 11857109937901178411n, 6892973918932774359n, 14821387422376473014n, 4004531380238580045n, 9263367138985295633n, 16337890167931276240n, 11579208923731619542n, 6587304654631931588n, 14474011154664524427n, 17457502855144690293n, 18092513943330655534n, 17210192550503474962n, 11307821214581659709n, 6144684325637283947n, 14134776518227074636n, 12292541425473992838n, 17668470647783843295n, 15365676781842491048n, 11042794154864902059n, 16521077016292638761n, 13803492693581127574n, 16039660251938410547n, 17254365866976409468n, 10826203278068237376n, 10783978666860255917n, 15989749085647424168n, 13479973333575319897n, 6152128301777116498n, 16849966666969149871n, 12301846395648783526n, 10531229166855718669n, 14606183024921571560n, 13164036458569648337n, 4422670725869800738n, 16455045573212060421n, 10140024425764638826n, 10284403483257537763n, 8643358275316593218n, 12855504354071922204n, 6192511825718353619n, 16069380442589902755n, 7740639782147942024n, 10043362776618689222n, 2532056854628769813n, 12554203470773361527n, 12388443105140738074n, 15692754338466701909n, 10873867862998534689n, 9807971461541688693n, 9102010423587778132n, 12259964326927110866n, 15989199047912110569n, 15324955408658888583n, 10763126773035362404n, 9578097130411805364n, 13644483260788183358n, 11972621413014756705n, 17055604075985229198n, 14965776766268445882n, 7484447039699372786n, 9353610478917778676n, 9289465418239495895n, 11692013098647223345n, 11611831772799369869n, 14615016373309029182n, 679731660717048624n, 18268770466636286477n, 10073036612751086588n, 11417981541647679048n, 8601490892183123069n, 14272476927059598810n, 10751863615228903837n, 17840596158824498513n, 4216457482181353988n, 11150372599265311570n, 14164500972431816002n, 13937965749081639463n, 8482254178684994195n, 17422457186352049329n, 5991131704928854840n, 10889035741470030830n, 15273672361649004035n, 13611294676837538538n, 9868718415206479236n, 17014118346046923173n, 3112525982153323237n, 10633823966279326983n, 4251171748059520975n, 13292279957849158729n, 702278666647013314n, 16615349947311448411n, 5489534351736154547n, 10384593717069655257n, 1125115960621402640n, 12980742146337069071n, 6018080969204141204n, 16225927682921336339n, 2910915193077788601n, 10141204801825835211n, 17960223060169475539n, 12676506002282294014n, 17838592806784456520n, 15845632502852867518n, 13074868971625794843n, 9903520314283042199n, 3560107088838733872n, 12379400392853802748n, 18285191916330581053n, 15474250491067253436n, 4409745821703674700n, 9671406556917033397n, 11979463175419572495n, 12089258196146291747n, 1139270913992301907n, 15111572745182864683n, 15259146697772541096n, 9444732965739290427n, 7231123676894144233n, 11805916207174113034n, 4427218577690292387n, 14757395258967641292n, 14757395258967641292n, 9223372036854775808n, 0n, 11529215046068469760n, 0n, 14411518807585587200n, 0n, 18014398509481984000n, 0n, 11258999068426240000n, 0n, 14073748835532800000n, 0n, 17592186044416000000n, 0n, 10995116277760000000n, 0n, 13743895347200000000n, 0n, 17179869184000000000n, 0n, 10737418240000000000n, 0n, 13421772800000000000n, 0n, 16777216000000000000n, 0n, 10485760000000000000n, 0n, 13107200000000000000n, 0n, 16384000000000000000n, 0n, 10240000000000000000n, 0n, 12800000000000000000n, 0n, 16000000000000000000n, 0n, 10000000000000000000n, 0n, 12500000000000000000n, 0n, 15625000000000000000n, 0n, 9765625000000000000n, 0n, 12207031250000000000n, 0n, 15258789062500000000n, 0n, 9536743164062500000n, 0n, 11920928955078125000n, 0n, 14901161193847656250n, 0n, 9313225746154785156n, 4611686018427387904n, 11641532182693481445n, 5764607523034234880n, 14551915228366851806n, 11817445422220181504n, 18189894035458564758n, 5548434740920451072n, 11368683772161602973n, 17302829768357445632n, 14210854715202003717n, 7793479155164643328n, 17763568394002504646n, 14353534962383192064n, 11102230246251565404n, 4359273333062107136n, 13877787807814456755n, 5449091666327633920n, 17347234759768070944n, 2199678564482154496n, 10842021724855044340n, 1374799102801346560n, 13552527156068805425n, 1718498878501683200n, 16940658945086006781n, 6759809616554491904n, 10587911840678754238n, 6530724019560251392n, 13234889800848442797n, 17386777061305090048n, 16543612251060553497n, 7898413271349198848n, 10339757656912845935n, 16465723340661719040n, 12924697071141057419n, 15970468157399760896n, 16155871338926321774n, 15351399178322313216n, 10097419586828951109n, 4982938468024057856n, 12621774483536188886n, 10840359103457460224n, 15777218104420236108n, 4327076842467049472n, 9860761315262647567n, 11927795063396681728n, 12325951644078309459n, 10298057810818464256n, 15407439555097886824n, 8260886245095692416n, 9629649721936179265n, 5163053903184807760n, 12037062152420224081n, 11065503397408397604n, 15046327690525280101n, 18443565265187884909n, 9403954806578300063n, 13833071299956122020n, 11754943508222875079n, 12679653106517764621n, 14693679385278593849n, 11237880364719817872n, 18367099231598242312n, 212292400617608628n, 11479437019748901445n, 132682750386005392n, 14349296274686126806n, 4777539456409894645n, 17936620343357658507n, 15195296357367144114n, 11210387714598536567n, 7191217214140771119n, 14012984643248170709n, 4377335499248575995n, 17516230804060213386n, 10083355392488107898n, 10947644252537633366n, 10913783138732455340n, 13684555315672041708n, 4418856886560793367n, 17105694144590052135n, 5523571108200991709n, 10691058840368782584n, 10369760970266701674n, 13363823550460978230n, 12962201212833377092n, 16704779438076222788n, 6979379479186945558n, 10440487148797639242n, 13585484211346616781n, 13050608935997049053n, 7758483227328495169n, 16313261169996311316n, 14309790052588006865n, 10195788231247694572n, 18166990819722280098n, 12744735289059618216n, 4261994450943298507n, 15930919111324522770n, 5327493063679123134n, 9956824444577826731n, 7941369183226839863n, 12446030555722283414n, 5315025460606161924n, 15557538194652854267n, 15867153862612478214n, 9723461371658033917n, 7611128154919104931n, 12154326714572542396n, 14125596212076269068n, 15192908393215677995n, 17656995265095336336n, 9495567745759798747n, 8729779031470891258n, 11869459682199748434n, 6300537770911226168n, 14836824602749685542n, 17099044250493808518n, 9273015376718553464n, 6075216638131242420n, 11591269220898191830n, 7594020797664053025n, 14489086526122739788n, 269153960225290473n, 18111358157653424735n, 336442450281613091n, 11319598848533390459n, 7127805559067090038n, 14149498560666738074n, 4298070930406474644n, 17686873200833422592n, 14595960699862869113n, 11054295750520889120n, 9122475437414293195n, 13817869688151111400n, 11403094296767866494n, 17272337110188889250n, 14253867870959833118n, 10795210693868055781n, 13520353437777283602n, 13494013367335069727n, 3065383741939440791n, 16867516709168837158n, 17666787732706464701n, 10542197943230523224n, 6430056314514152534n, 13177747429038154030n, 8037570393142690668n, 16472184286297692538n, 823590954573587527n, 10295115178936057836n, 5126430365035880108n, 12868893973670072295n, 6408037956294850135n, 16086117467087590369n, 3398361426941174765n, 10053823416929743980n, 13653190937906703988n, 12567279271162179975n, 17066488672383379985n, 15709099088952724969n, 16721424822051837077n, 9818186930595453106n, 3533361486141316317n, 12272733663244316382n, 13640073894531421205n, 15340917079055395478n, 7826720331309500698n, 9588073174409622174n, 280014188641050032n, 11985091468012027717n, 9573389772656088348n, 14981364335015034646n, 16578423234247498339n, 9363352709384396654n, 5749828502977298558n, 11704190886730495817n, 16410657665576399005n, 14630238608413119772n, 6678264026688335045n, 18287798260516399715n, 8347830033360418806n, 11429873912822749822n, 2911550761636567802n, 14287342391028437277n, 12862810488900485560n, 17859177988785546597n, 2243455055843443238n, 11161986242990966623n, 3708002419115845976n, 13952482803738708279n, 23317005467419566n, 17440603504673385348n, 13864204312116438170n, 10900377190420865842n, 17888499731927549664n, 13625471488026082303n, 13137252628054661272n, 17031839360032602879n, 11809879766640938686n, 10644899600020376799n, 14298703881791668535n, 13306124500025470999n, 13261693833812197764n, 16632655625031838749n, 11965431273837859301n, 10395409765644899218n, 9784237555362356015n, 12994262207056124023n, 3006924907348169211n, 16242827758820155028n, 17593714189467375226n, 10151767349262596893n, 1772699331562333708n, 12689709186578246116n, 6827560182880305039n, 15862136483222807645n, 8534450228600381299n, 9913835302014254778n, 7639874402088932264n, 12392294127517818473n, 326470965756389522n, 15490367659397273091n, 5019774725622874806n, 9681479787123295682n, 831516194300602802n, 12101849733904119602n, 10262767279730529310n, 15127312167380149503n, 3605087062808385830n, 9454570104612593439n, 9170708441896323000n, 11818212630765741799n, 6851699533943015846n, 14772765788457177249n, 3952938399001381903n, 9232978617785735780n, 13999801545444333449n, 11541223272232169725n, 17499751931805416812n, 14426529090290212157n, 8039631859474607303n, 18033161362862765196n, 14661225842770647033n, 11270725851789228247n, 18386638188586430203n, 14088407314736535309n, 18371611717305649850n, 17610509143420669137n, 9129456591349898601n, 11006568214637918210n, 17235125415662156385n, 13758210268297397763n, 12320534732722919674n, 17197762835371747204n, 10788982397476261688n, 10748601772107342002n, 15966486035277439363n, 13435752215134177503n, 10734735507242023396n, 16794690268917721879n, 8806733365625141341n, 10496681418073576174n, 12421737381156795194n, 13120851772591970218n, 6303799689591218185n, 16401064715739962772n, 17103121648843798539n, 10250665447337476733n, 1466078993672598279n, 12813331809171845916n, 6444284760518135752n, 16016664761464807395n, 8055355950647669691n, 10010415475915504622n, 2728754459941099604n, 12513019344894380777n, 12634315111781150314n, 15641274181117975972n, 1957835834444274180n, 9775796363198734982n, 10447019433382447170n, 12219745453998418728n, 3835402254873283155n, 15274681817498023410n, 4794252818591603944n, 9546676135936264631n, 7608094030047140369n, 11933345169920330789n, 4898431519131537557n, 14916681462400413486n, 10734725417341809851n, 9322925914000258429n, 2097517367411243253n, 11653657392500323036n, 7233582727691441970n, 14567071740625403795n, 9041978409614302462n, 18208839675781754744n, 6690786993590490174n, 11380524797363596715n, 4181741870994056359n, 14225655996704495894n, 615491320315182544n, 17782069995880619867n, 9992736187248753989n, 11113793747425387417n, 3939617107816777291n, 13892242184281734271n, 9536207403198359517n, 17365302730352167839n, 7308573235570561493n, 10853314206470104899n, 11485387299872682789n, 13566642758087631124n, 9745048106413465582n, 16958303447609538905n, 12181310133016831978n, 10598939654755961816n, 695789805494438130n, 13248674568444952270n, 869737256868047663n, 16560843210556190337n, 10310543607939835386n, 10350527006597618960n, 17973304801030866876n, 12938158758247023701n, 4019886927579031980n, 16172698447808779626n, 9636544677901177879n, 10107936529880487266n, 10634526442115624078n, 12634920662350609083n, 4069786015789754290n, 15793650827938261354n, 475546501309804958n, 9871031767461413346n, 4908902581746016003n, 12338789709326766682n, 15359500264037295811n, 15423487136658458353n, 9976003293191843956n, 9639679460411536470n, 17764217104313372233n, 12049599325514420588n, 12981899343536939483n, 15061999156893025735n, 16227374179421174354n, 9413749473058141084n, 17059637889779315827n, 11767186841322676356n, 2877803288514593168n, 14708983551653345445n, 3597254110643241460n, 18386229439566681806n, 9108253656731439729n, 11491393399729176129n, 1080972517029761926n, 14364241749661470161n, 5962901664714590312n, 17955302187076837701n, 12065313099320625794n, 11222063866923023563n, 9846663696289085073n, 14027579833653779454n, 7696643601933968437n, 17534474792067224318n, 397432465562684739n, 10959046745042015198n, 14083453346258841674n, 13698808431302518998n, 8380944645968776284n, 17123510539128148748n, 1252808770606194547n, 10702194086955092967n, 10006377518483647400n, 13377742608693866209n, 7896285879677171346n, 16722178260867332761n, 14482043368023852087n, 10451361413042082976n, 2133748077373825698n, 13064201766302603720n, 2667185096717282123n, 16330252207878254650n, 3333981370896602653n, 10206407629923909156n, 6695424375237764562n, 12758009537404886445n, 8369280469047205703n, 15947511921756108056n, 15073286604736395033n, 9967194951097567535n, 9420804127960246895n, 12458993688871959419n, 7164319141522920715n, 15573742111089949274n, 4343712908476262990n, 9733588819431218296n, 7326506586225052273n, 12166986024289022870n, 9158133232781315341n, 15208732530361278588n, 2224294504121868368n, 9505457831475799117n, 10613556101930943538n, 11881822289344748896n, 17878631145841067327n, 14852277861680936121n, 3901544858591782542n, 9282673663550585075n, 13967680582688333849n, 11603342079438231344n, 12847914709933029407n, 14504177599297789180n, 16059893387416286759n, 18130221999122236476n, 1628122660560806833n, 11331388749451397797n, 10240948699705280078n, 14164235936814247246n, 17412871893058988002n, 17705294921017809058n, 12542717829468959195n, 11065809325636130661n, 12450884661845487401n, 13832261657045163327n, 1728547772024695539n, 17290327071306454158n, 15995742770313033136n, 10806454419566533849n, 5385653213018257806n, 13508068024458167311n, 11343752534700210161n, 16885085030572709139n, 9568004649947874797n, 10553178144107943212n, 3674159897003727796n, 13191472680134929015n, 4592699871254659745n, 16489340850168661269n, 1129188820640936778n, 10305838031355413293n, 3011586022114279438n, 12882297539194266616n, 8376168546070237202n, 16102871923992833270n, 10470210682587796502n, 10064294952495520794n, 1932195658189984910n, 12580368690619400992n, 11638616609592256945n, 15725460863274251240n, 14548270761990321182n, 9828413039546407025n, 9092669226243950738n, 12285516299433008781n, 15977522551232326327n, 15356895374291260977n, 6136845133758244197n, 9598059608932038110n, 15364743254667372383n, 11997574511165047638n, 9982557031479439671n, 14996968138956309548n, 3254824252494523781n, 9373105086847693467n, 11257637194663853171n, 11716381358559616834n, 9460360474902428559n, 14645476698199521043n, 2602078556773259891n, 18306845872749401303n, 17087656251248738576n, 11441778670468375814n, 17597314184671543466n, 14302223338085469768n, 12773270693984653525n, 17877779172606837210n, 15966588367480816906n, 11173611982879273256n, 14590803748102898470n, 13967014978599091570n, 18238504685128623088n, 17458768723248864463n, 13574758819556003052n, 10911730452030540289n, 15401753289863583763n, 13639663065038175362n, 5417133557047315992n, 17049578831297719202n, 15994788983163920798n, 10655986769561074501n, 14608429132904838403n, 13319983461951343127n, 4425478360848884291n, 16649979327439178909n, 920161932633717460n, 10406237079649486818n, 2880944217109767365n, 13007796349561858522n, 12824552308241985014n, 16259745436952323153n, 6807318348447705459n, 10162340898095201970n, 15783789013848285672n, 12702926122619002463n, 10506364230455581282n, 15878657653273753079n, 8521269269642088699n, 9924161033296095674n, 12243322321167387293n, 12405201291620119593n, 6080780864604458308n, 15506501614525149491n, 12212662099182960789n, 9691563509078218432n, 5327070802775656541n, 12114454386347773040n, 6658838503469570676n, 15143067982934716300n, 8323548129336963345n, 9464417489334197687n, 14425589617690377899n, 11830521861667747109n, 13420301003685584469n, 14788152327084683887n, 2940318199324816875n, 9242595204427927429n, 8755227902219092403n, 11553244005534909286n, 15555720896201253407n, 14441555006918636608n, 10221279083396790951n, 18051943758648295760n, 12776598854245988689n, 11282464849155184850n, 7985374283903742931n, 14103081061443981063n, 758345818024902856n, 17628851326804976328n, 14782990327813292282n, 11018032079253110205n, 9239368954883307676n, 13772540099066387756n, 16160897212031522499n, 17215675123832984696n, 1754377441329851508n, 10759796952395615435n, 1096485900831157192n, 13449746190494519293n, 15205665431321110202n, 16812182738118149117n, 5172023733869224041n, 10507614211323843198n, 5538357842881958977n, 13134517764154803997n, 16146319340457224530n, 16418147205193504997n, 6347841120289366950n, 10261342003245940623n, 6273243709394548296n, 12826677504057425779n, 3229868618315797466n, 16033346880071782223n, 17872393828176910545n, 10020841800044863889n, 18087775170251650946n, 12526052250056079862n, 8774660907532399971n, 15657565312570099828n, 1744954097560724156n, 9785978320356312392n, 10313968347830228405n, 12232472900445390490n, 12892460434787785506n, 15290591125556738113n, 6892203506629956075n, 9556619453472961320n, 15836842237712192307n, 11945774316841201651n, 1349308723430688768n, 14932217896051502063n, 15521693959570524672n, 9332636185032188789n, 16618587752372659776n, 11665795231290235987n, 6938176635183661008n, 14582244039112794984n, 4061034775552188356n, 18227805048890993730n, 5076293469440235445n, 11392378155556871081n, 7784369436827535057n, 14240472694446088851n, 14342147814461806725n, 17800590868057611064n, 13315998749649870503n, 11125369292536006915n, 8322499218531169064n, 13906711615670008644n, 5791438004736573426n, 17383389519587510805n, 7239297505920716783n, 10864618449742194253n, 6830403950414141941n, 13580773062177742816n, 13149690956445065330n, 16975966327722178520n, 16437113695556331663n, 10609978954826361575n, 10273196059722707289n, 13262473693532951969n, 8229809056225996208n, 16578092116916189961n, 14898947338709883164n, 10361307573072618726n, 2394313059052595121n, 12951634466340773407n, 12216263360670519709n, 16189543082925966759n, 10658643182410761733n, 10118464426828729224n, 13579181016647807939n, 12648080533535911530n, 16973976270809759924n, 15810100666919889413n, 11994098301657424097n, 9881312916824930883n, 9802154447749584012n, 12351641146031163604n, 7641007041259592112n, 15439551432538954505n, 9551258801574490140n, 9649719645336846565n, 17498751797052526097n, 12062149556671058207n, 8038381691033493909n, 15077686945838822759n, 5436291095364479483n];
var _M0FPC28internal7strconv12double__info = new _M0TPC28internal7strconv9FloatInfo(52, 11, -1023);
var _M0FPC28internal7strconv25min__exponent__fast__path = 18446744073709551594n;
var _M0FPC28internal7strconv25max__exponent__fast__path = 22n;
var _M0FPC28internal7strconv36max__exponent__disguised__fast__path = 37n;
var _M0FPC28internal7strconv25max__mantissa__fast__path = 9007199254740992n;
var _M0FPC28internal7strconv6powtab = [1, 3, 6, 9, 13, 16, 19, 23, 26, 29, 33, 36, 39, 43, 46, 49, 53, 56, 59];
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS669 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS670 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS671 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS672 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS673 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS674 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS675 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS676 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS677 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS678 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS679 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS680 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS681 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS682 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS683 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS684 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS685 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS686 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS687 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS688 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS689 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS690 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS691 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS692 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS693 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS694 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS695 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS696 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS697 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS698 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS699 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS700 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS701 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS702 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS703 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS704 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS705 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS706 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS707 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS708 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS709 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS710 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS711 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS712 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS713 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS714 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS715 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS716 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS717 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS718 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS719 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS720 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS721 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS722 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS723 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS724 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS725 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS726 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS727 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS728 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS729 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS669, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS670, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS671, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS672, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS673, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS674, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS675, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS676, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS677, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS678, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS679, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS680, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS681, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS682, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS683, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS684, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS685, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS686, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS687, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS688, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS689, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS690, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS691, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS692, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS693, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS694, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS695, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS696, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS697, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS698, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS699, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS700, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS701, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS702, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS703, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS704, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS705, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS706, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS707, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS708, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS709, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS710, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS711, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS712, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS713, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS714, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS715, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS716, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS717, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS718, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS719, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS720, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS721, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS722, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS723, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS724, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS725, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS726, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS727, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS728, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS729];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS895 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS1176 = 0n;
var _M0FP37xmatrix8web__mbt12shell__state44ss__plan__timeline__scroll__position__changeN6recordS1802 = new _M0TP37xmatrix8web__mbt12shell__state24MbtTimelineScrollPosPlan(true, false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state44ss__plan__timeline__scroll__position__changeN6recordS1803 = new _M0TP37xmatrix8web__mbt12shell__state24MbtTimelineScrollPosPlan(true, false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state44ss__plan__timeline__scroll__position__changeN6recordS1804 = new _M0TP37xmatrix8web__mbt12shell__state24MbtTimelineScrollPosPlan(true, false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state44ss__plan__timeline__scroll__position__changeN6recordS1805 = new _M0TP37xmatrix8web__mbt12shell__state24MbtTimelineScrollPosPlan(false, true, true, true, true);
var _M0FP37xmatrix8web__mbt12shell__state32ss__plan__timeline__tail__scrollN6recordS1832 = new _M0TP37xmatrix8web__mbt12shell__state25MbtTimelineTailScrollPlan("yield_to_editor", false, 0, false);
var _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__contextN6recordS1842 = new _M0TP37xmatrix8web__mbt12shell__state29MbtThreadRootContextGuardPlan(false, "", "");
var _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__contextN6recordS1843 = new _M0TP37xmatrix8web__mbt12shell__state29MbtThreadRootContextGuardPlan(false, "", "");
var _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__contextN6recordS1844 = new _M0TP37xmatrix8web__mbt12shell__state29MbtThreadRootContextGuardPlan(false, "", "");
var _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__contextN6recordS1845 = new _M0TP37xmatrix8web__mbt12shell__state29MbtThreadRootContextGuardPlan(false, "", "");
var _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__contextN6recordS1846 = new _M0TP37xmatrix8web__mbt12shell__state29MbtThreadRootContextGuardPlan(false, "", "");
var _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__contextN6recordS1847 = new _M0TP37xmatrix8web__mbt12shell__state29MbtThreadRootContextGuardPlan(false, "", "");
var _M0FP37xmatrix8web__mbt12shell__state32ss__plan__timeline__row__overlayN6recordS1857 = new _M0TP37xmatrix8web__mbt12shell__state25MbtLocalSaveOverlayResult("writing", "", false);
var _M0FP37xmatrix8web__mbt12shell__state32ss__plan__timeline__row__overlayN6recordS1858 = new _M0TP37xmatrix8web__mbt12shell__state25MbtLocalSaveOverlayResult("none", "", false);
var _M0FP37xmatrix8web__mbt12shell__state30ss__plan__older__history__loadN6recordS1862 = new _M0TP37xmatrix8web__mbt12shell__state23MbtOlderHistoryLoadPlan("skip", false, false);
var _M0FP37xmatrix8web__mbt12shell__state30ss__plan__older__history__loadN6recordS1863 = new _M0TP37xmatrix8web__mbt12shell__state23MbtOlderHistoryLoadPlan("commit_staged_sync", false, false);
var _M0FP37xmatrix8web__mbt12shell__state34ss__validate__administered__memberN6recordS1894 = new _M0TP37xmatrix8web__mbt12shell__state27MbtAdministeredMemberResult(false, "Sign in before managing members");
var _M0FP37xmatrix8web__mbt12shell__state34ss__validate__administered__memberN6recordS1895 = new _M0TP37xmatrix8web__mbt12shell__state27MbtAdministeredMemberResult(false, "Only workspace owners and admins can manage members");
var _M0FP37xmatrix8web__mbt12shell__state34ss__validate__administered__memberN6recordS1896 = new _M0TP37xmatrix8web__mbt12shell__state27MbtAdministeredMemberResult(false, "Member not found");
var _M0FP37xmatrix8web__mbt12shell__state34ss__validate__administered__memberN6recordS1897 = new _M0TP37xmatrix8web__mbt12shell__state27MbtAdministeredMemberResult(true, "");
var _M0FP37xmatrix8web__mbt12shell__state36ss__validate__invite__space__membersN6recordS1899 = new _M0TP37xmatrix8web__mbt12shell__state27MbtAdministeredMemberResult(false, "Sign in before inviting members");
var _M0FP37xmatrix8web__mbt12shell__state36ss__validate__invite__space__membersN6recordS1900 = new _M0TP37xmatrix8web__mbt12shell__state27MbtAdministeredMemberResult(false, "Only workspace owners and admins can invite members");
var _M0FP37xmatrix8web__mbt12shell__state36ss__validate__invite__space__membersN6recordS1901 = new _M0TP37xmatrix8web__mbt12shell__state27MbtAdministeredMemberResult(true, "");
var _M0FP37xmatrix8web__mbt12shell__state29ss__plan__internal__app__linkN6recordS1921 = new _M0TP37xmatrix8web__mbt12shell__state24MbtInternalLinkRoutePlan("open_page");
var _M0FP37xmatrix8web__mbt12shell__state29ss__plan__internal__app__linkN6recordS1922 = new _M0TP37xmatrix8web__mbt12shell__state24MbtInternalLinkRoutePlan("open_short_page");
var _M0FP37xmatrix8web__mbt12shell__state29ss__plan__internal__app__linkN6recordS1923 = new _M0TP37xmatrix8web__mbt12shell__state24MbtInternalLinkRoutePlan("open_channel");
var _M0FP37xmatrix8web__mbt12shell__state29ss__plan__internal__app__linkN6recordS1924 = new _M0TP37xmatrix8web__mbt12shell__state24MbtInternalLinkRoutePlan("unhandled");
var _M0FP37xmatrix8web__mbt12shell__state36ss__plan__embed__start__conversationN6recordS1956 = new _M0TP37xmatrix8web__mbt12shell__state17MbtEmbedStartPlan("skip", "", "");
var _M0FP37xmatrix8web__mbt12shell__state36ss__plan__embed__start__conversationN6recordS1957 = new _M0TP37xmatrix8web__mbt12shell__state17MbtEmbedStartPlan("queue_pending", "", "");
var _M0FP37xmatrix8web__mbt12shell__state25ss__plan__workspace__loadN6recordS2059 = new _M0TP37xmatrix8web__mbt12shell__state20MbtWorkspaceLoadPlan("mobile_fixture", false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state25ss__plan__workspace__loadN6recordS2060 = new _M0TP37xmatrix8web__mbt12shell__state20MbtWorkspaceLoadPlan("signed_out", false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state31ss__plan__canonical__path__syncN6recordS2114 = new _M0TP37xmatrix8web__mbt12shell__state24MbtCanonicalPathSyncPlan(false, "", "");
var _M0FP37xmatrix8web__mbt12shell__state32ss__plan__remote__history__applyN6recordS2182 = new _M0TP37xmatrix8web__mbt12shell__state25MbtRemoteHistoryApplyPlan(false, false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state38ss__plan__workspace__refetch__intervalN6recordS2206 = new _M0TP37xmatrix8web__mbt12shell__state33MbtWorkspaceRefetchIntervalResult(false, 0);
var _M0FP37xmatrix8web__mbt12shell__state35ss__plan__dismiss__problem__messageN6recordS2294 = new _M0TP37xmatrix8web__mbt12shell__state21MbtDismissProblemPlan(false, false);
var _M0FP37xmatrix8web__mbt12shell__state39ss__plan__install__desktop__cli__resultN6recordS2298 = new _M0TP37xmatrix8web__mbt12shell__state30MbtInstallDesktopCliResultPlan("refresh_daemon_status");
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__assembly__modeN6recordS2312 = new _M0TP37xmatrix8web__mbt12shell__state23MbtTimelineFastPathPlan("clean_reset");
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__assembly__modeN6recordS2313 = new _M0TP37xmatrix8web__mbt12shell__state23MbtTimelineFastPathPlan("clean_same_ref");
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__assembly__modeN6recordS2314 = new _M0TP37xmatrix8web__mbt12shell__state23MbtTimelineFastPathPlan("clean_reset");
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__assembly__modeN6recordS2315 = new _M0TP37xmatrix8web__mbt12shell__state23MbtTimelineFastPathPlan("clean_share");
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__assembly__modeN6recordS2316 = new _M0TP37xmatrix8web__mbt12shell__state23MbtTimelineFastPathPlan("merge_overlay");
var _M0FP37xmatrix8web__mbt12shell__state36ss__plan__deliver__outgoing__messageN6recordS2329 = new _M0TP37xmatrix8web__mbt12shell__state22MbtDeliverOutgoingPlan(false, "silent", false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__resolve__unsent__messageN6recordS2341 = new _M0TP37xmatrix8web__mbt12shell__state20MbtResolveUnsentPlan("ignore", false);
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__resolve__unsent__messageN6recordS2342 = new _M0TP37xmatrix8web__mbt12shell__state20MbtResolveUnsentPlan("discard", false);
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__resolve__unsent__messageN6recordS2343 = new _M0TP37xmatrix8web__mbt12shell__state20MbtResolveUnsentPlan("ignore", false);
var _M0FP37xmatrix8web__mbt12shell__state34ss__compute__desktop__frame__classN6constrS2404 = "xmatrix-desktop-macos xmatrix-desktop-fullscreen";
var _M0FP37xmatrix8web__mbt12shell__state34ss__compute__desktop__frame__classN6constrS2405 = "xmatrix-desktop-macos";
var _M0FP37xmatrix8web__mbt12shell__state34ss__compute__desktop__frame__classN6constrS2406 = "xmatrix-desktop-windows";
var _M0FP37xmatrix8web__mbt12shell__state44ss__plan__desktop__cli__session__saved__stepN6recordS2436 = new _M0TP37xmatrix8web__mbt12shell__state26MbtCliSessionSavedStepPlan("refresh_context_only");
var _M0FP37xmatrix8web__mbt12shell__state44ss__plan__desktop__cli__session__saved__stepN6recordS2437 = new _M0TP37xmatrix8web__mbt12shell__state26MbtCliSessionSavedStepPlan("start_daemon_first_session");
var _M0FP37xmatrix8web__mbt12shell__state44ss__plan__desktop__cli__session__saved__stepN6recordS2438 = new _M0TP37xmatrix8web__mbt12shell__state26MbtCliSessionSavedStepPlan("verify_machine_and_start");
var _M0FP37xmatrix8web__mbt12shell__state32ss__check__add__local__workspaceN6recordS2483 = new _M0TP37xmatrix8web__mbt12shell__state25MbtLocalActionGuardResult(false, "Sign in before adding a local directory.");
var _M0FP37xmatrix8web__mbt12shell__state32ss__check__add__local__workspaceN6recordS2484 = new _M0TP37xmatrix8web__mbt12shell__state25MbtLocalActionGuardResult(false, "Update the desktop app to add local directories from this screen.");
var _M0FP37xmatrix8web__mbt12shell__state32ss__check__add__local__workspaceN6recordS2485 = new _M0TP37xmatrix8web__mbt12shell__state25MbtLocalActionGuardResult(true, "");
var _M0FP37xmatrix8web__mbt12shell__state33ss__check__desktop__daemon__startN6recordS2487 = new _M0TP37xmatrix8web__mbt12shell__state23MbtDaemonStartGuardPlan("ignore", "");
var _M0FP37xmatrix8web__mbt12shell__state33ss__check__desktop__daemon__startN6recordS2488 = new _M0TP37xmatrix8web__mbt12shell__state23MbtDaemonStartGuardPlan("error", "Name this machine before starting the daemon.");
var _M0FP37xmatrix8web__mbt12shell__state33ss__check__desktop__daemon__startN6recordS2489 = new _M0TP37xmatrix8web__mbt12shell__state23MbtDaemonStartGuardPlan("start", "");
var _M0FP37xmatrix8web__mbt12shell__state34ss__resolve__live__trace__activityN6constrS2602 = "Processing";
var _M0FP37xmatrix8web__mbt12shell__state34ss__resolve__live__trace__activityN6constrS2603 = "Instance is no longer live";
var _M0FP37xmatrix8web__mbt12shell__state30ss__check__open__agent__createN6recordS2611 = new _M0TP37xmatrix8web__mbt12shell__state29MbtOpenAgentCreateGuardResult(true, "");
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__channel__switch__intentN5noActS2626 = new _M0TP37xmatrix8web__mbt12shell__state19MbtSwitchIntentPlan(false, false, false, false, "miss", false, false);
var _M0FP37xmatrix8web__mbt12shell__state30ss__plan__pointer__row__intentN6recordS2672 = new _M0TP37xmatrix8web__mbt12shell__state23MbtPointerRowIntentPlan(false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state35ss__plan__preload__channel__historyN6recordS2760 = new _M0TP37xmatrix8web__mbt12shell__state14MbtPreloadPlan("skip", false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state35ss__plan__preload__channel__historyN6recordS2761 = new _M0TP37xmatrix8web__mbt12shell__state14MbtPreloadPlan("start_network", false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state40ss__plan__history__clear__or__invalidateN6recordS2792 = new _M0TP37xmatrix8web__mbt12shell__state31MbtHistoryClearOrInvalidatePlan("clear_all", false);
var _M0FP37xmatrix8web__mbt12shell__state31ss__plan__apply__focus__historyN6recordS2805 = new _M0TP37xmatrix8web__mbt12shell__state24MbtApplyFocusHistoryPlan("revalidate", false);
var _M0FP37xmatrix8web__mbt12shell__state31ss__plan__apply__focus__historyN6recordS2806 = new _M0TP37xmatrix8web__mbt12shell__state24MbtApplyFocusHistoryPlan("rebuild", true);
var _M0FP37xmatrix8web__mbt12shell__state31ss__plan__apply__focus__historyN6recordS2807 = new _M0TP37xmatrix8web__mbt12shell__state24MbtApplyFocusHistoryPlan("merge", false);
var _M0FP37xmatrix8web__mbt12shell__state37ss__plan__timeline__layout__pre__jumpN4noOpS1809 = new _M0TP37xmatrix8web__mbt12shell__state28MbtTimelineLayoutPreJumpPlan("return_early", false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state37ss__plan__timeline__layout__pre__jumpN6recordS1810 = new _M0TP37xmatrix8web__mbt12shell__state28MbtTimelineLayoutPreJumpPlan("queue_preview_edit", false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1822 = new _M0TP37xmatrix8web__mbt12shell__state26MbtTimelineJumpOutcomePlan("return_early", false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1823 = new _M0TP37xmatrix8web__mbt12shell__state26MbtTimelineJumpOutcomePlan("fallthrough_scroll", false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1824 = new _M0TP37xmatrix8web__mbt12shell__state26MbtTimelineJumpOutcomePlan("seek_sequence", false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1825 = new _M0TP37xmatrix8web__mbt12shell__state26MbtTimelineJumpOutcomePlan("return_early", false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1826 = new _M0TP37xmatrix8web__mbt12shell__state26MbtTimelineJumpOutcomePlan("return_early", false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1827 = new _M0TP37xmatrix8web__mbt12shell__state26MbtTimelineJumpOutcomePlan("abandon_jump", false, true, false);
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1828 = new _M0TP37xmatrix8web__mbt12shell__state26MbtTimelineJumpOutcomePlan("settle_jump", false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1829 = new _M0TP37xmatrix8web__mbt12shell__state26MbtTimelineJumpOutcomePlan("return_early", false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__unsent__actionN6recordS1836 = new _M0TP37xmatrix8web__mbt12shell__state19MbtUnsentActionPlan("ignore");
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__unsent__actionN6recordS1837 = new _M0TP37xmatrix8web__mbt12shell__state19MbtUnsentActionPlan("discard_local");
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__unsent__actionN6recordS1838 = new _M0TP37xmatrix8web__mbt12shell__state19MbtUnsentActionPlan("retry_local_recall");
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__unsent__actionN6recordS1839 = new _M0TP37xmatrix8web__mbt12shell__state19MbtUnsentActionPlan("retry_local_edit");
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__unsent__actionN6recordS1840 = new _M0TP37xmatrix8web__mbt12shell__state19MbtUnsentActionPlan("resolve_outgoing");
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FPC28internal7strconv17parse__scientificN8exp__numS767 = 0n;
var _M0FP37xmatrix8web__mbt12shell__state53ss__build__space__preferred__language__metadata__jsonN6recordS1868 = new _M0TP37xmatrix8web__mbt12shell__state27MbtSpaceLanguagePatchResult(false, "Sign in before updating the space", "");
var _M0FP37xmatrix8web__mbt12shell__state53ss__build__space__preferred__language__metadata__jsonN6recordS1869 = new _M0TP37xmatrix8web__mbt12shell__state27MbtSpaceLanguagePatchResult(false, "Space not found", "");
var _M0FP37xmatrix8web__mbt12shell__state24ss__plan__rename__entityN6recordS1891 = new _M0TP37xmatrix8web__mbt12shell__state19MbtRenameEntityPlan("ignore", "", "");
var _M0FP37xmatrix8web__mbt12shell__state23ss__plan__create__spaceN6recordS1903 = new _M0TP37xmatrix8web__mbt12shell__state18MbtCreateSpacePlan("ignore", "", "", false);
var _M0FP37xmatrix8web__mbt12shell__state23ss__plan__create__spaceN6recordS1904 = new _M0TP37xmatrix8web__mbt12shell__state18MbtCreateSpacePlan("error", "Workspace name is required.", "", false);
var _M0FP37xmatrix8web__mbt12shell__state29ss__plan__start__blank__spaceN6recordS1913 = new _M0TP37xmatrix8web__mbt12shell__state22MbtStartBlankSpacePlan("ignore", "");
var _M0FP37xmatrix8web__mbt12shell__state29ss__plan__start__blank__spaceN6recordS1914 = new _M0TP37xmatrix8web__mbt12shell__state22MbtStartBlankSpacePlan("create_personal", "");
var _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1932 = new _M0TP37xmatrix8web__mbt12shell__state26MbtInternalChannelLinkPlan("navigate_local", false);
var _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1933 = new _M0TP37xmatrix8web__mbt12shell__state26MbtInternalChannelLinkPlan("open_external_fallback", false);
var _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1934 = new _M0TP37xmatrix8web__mbt12shell__state26MbtInternalChannelLinkPlan("error_sign_in", false);
var _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1935 = new _M0TP37xmatrix8web__mbt12shell__state26MbtInternalChannelLinkPlan("resolve_public_share", false);
var _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1936 = new _M0TP37xmatrix8web__mbt12shell__state26MbtInternalChannelLinkPlan("resolve_space_uuid", true);
var _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1937 = new _M0TP37xmatrix8web__mbt12shell__state26MbtInternalChannelLinkPlan("resolve_space_token", false);
var _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1938 = new _M0TP37xmatrix8web__mbt12shell__state26MbtInternalChannelLinkPlan("fetch_full_catalog", false);
var _M0FP37xmatrix8web__mbt12shell__state35ss__plan__create__new__conversationN6recordS1940 = new _M0TP37xmatrix8web__mbt12shell__state28MbtCreateNewConversationPlan(false, "Choose a Space first", "", "", false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state27ss__plan__embed__open__pathN6markerS1981 = "/channels/";
var _M0FP37xmatrix8web__mbt12shell__state39ss__plan__begin__conversation__recoveryN6recordS1989 = new _M0TP37xmatrix8web__mbt12shell__state31MbtBeginConversationRecoverPlan("return_confirmed");
var _M0FP37xmatrix8web__mbt12shell__state39ss__plan__begin__conversation__recoveryN6recordS1990 = new _M0TP37xmatrix8web__mbt12shell__state31MbtBeginConversationRecoverPlan("cleanup_and_rethrow");
var _M0FP37xmatrix8web__mbt12shell__state39ss__plan__begin__conversation__recoveryN6recordS1991 = new _M0TP37xmatrix8web__mbt12shell__state31MbtBeginConversationRecoverPlan("rethrow");
var _M0FP37xmatrix8web__mbt12shell__state36ss__plan__last__conversation__reopenN6recordS2085 = new _M0TP37xmatrix8web__mbt12shell__state29MbtLastConversationReopenPlan(false, false, "");
var _M0FP37xmatrix8web__mbt12shell__state36ss__plan__last__conversation__reopenN6recordS2086 = new _M0TP37xmatrix8web__mbt12shell__state29MbtLastConversationReopenPlan(true, false, "");
var _M0FP37xmatrix8web__mbt12shell__state36ss__plan__last__conversation__reopenN6recordS2087 = new _M0TP37xmatrix8web__mbt12shell__state29MbtLastConversationReopenPlan(true, false, "");
var _M0FP37xmatrix8web__mbt12shell__state36ss__plan__last__conversation__reopenN6recordS2088 = new _M0TP37xmatrix8web__mbt12shell__state29MbtLastConversationReopenPlan(true, false, "");
var _M0FP37xmatrix8web__mbt12shell__state42ss__plan__reopened__conversation__fallbackN6recordS2093 = new _M0TP37xmatrix8web__mbt12shell__state23MbtReopenedFallbackPlan(false, "");
var _M0FP37xmatrix8web__mbt12shell__state42ss__plan__reopened__conversation__fallbackN6recordS2094 = new _M0TP37xmatrix8web__mbt12shell__state23MbtReopenedFallbackPlan(false, "");
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__working__space__redirectN6recordS2101 = new _M0TP37xmatrix8web__mbt12shell__state27MbtWorkingSpaceRedirectPlan(false, false, "");
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__working__space__redirectN6recordS2102 = new _M0TP37xmatrix8web__mbt12shell__state27MbtWorkingSpaceRedirectPlan(true, false, "");
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__working__space__redirectN6recordS2103 = new _M0TP37xmatrix8web__mbt12shell__state27MbtWorkingSpaceRedirectPlan(false, false, "");
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__working__space__redirectN6recordS2104 = new _M0TP37xmatrix8web__mbt12shell__state27MbtWorkingSpaceRedirectPlan(true, false, "");
var _M0FP37xmatrix8web__mbt12shell__state42ss__plan__agent__trace__channel__reconcileN6recordS2138 = new _M0TP37xmatrix8web__mbt12shell__state26MbtAgentTraceReconcilePlan(true, true, true, false, true);
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__agent__trace__invalidateN6recordS2144 = new _M0TP37xmatrix8web__mbt12shell__state27MbtAgentTraceInvalidatePlan(false, false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__agent__trace__invalidateN6recordS2145 = new _M0TP37xmatrix8web__mbt12shell__state27MbtAgentTraceInvalidatePlan(true, false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state34ss__plan__agent__trace__invalidateN6recordS2146 = new _M0TP37xmatrix8web__mbt12shell__state27MbtAgentTraceInvalidatePlan(true, false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state32ss__plan__send__channel__messageN6noSendS2320 = new _M0TP37xmatrix8web__mbt12shell__state18MbtSendChannelPlan(false, false, false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__outgoing__send__failureN6recordS2336 = new _M0TP37xmatrix8web__mbt12shell__state26MbtOutgoingSendFailurePlan(false, "failed", "generic", false, false, false, false, false);
var _M0FP37xmatrix8web__mbt12shell__state34ss__resolve__edit__attachment__refN6recordS2365 = new _M0TP37xmatrix8web__mbt12shell__state29MbtAttachmentRefResolveResult("not_found", -1);
var _M0FP37xmatrix8web__mbt12shell__state34ss__resolve__edit__attachment__refN6recordS2366 = new _M0TP37xmatrix8web__mbt12shell__state29MbtAttachmentRefResolveResult("not_found", -1);
var _M0FP37xmatrix8web__mbt12shell__state47ss__select__desktop__notification__event__indexN6recordS2416 = new _M0TP37xmatrix8web__mbt12shell__state27MbtDesktopNotifSelectResult(-1);
var _M0FP37xmatrix8web__mbt12shell__state47ss__select__desktop__notification__event__indexN6recordS2417 = new _M0TP37xmatrix8web__mbt12shell__state27MbtDesktopNotifSelectResult(-1);
var _M0FP37xmatrix8web__mbt12shell__state31ss__plan__reconnect__post__saveN6recordS2455 = new _M0TP37xmatrix8web__mbt12shell__state24MbtReconnectPostSavePlan("return_false_owner_busy", "");
var _M0FP37xmatrix8web__mbt12shell__state31ss__plan__reconnect__post__saveN6recordS2456 = new _M0TP37xmatrix8web__mbt12shell__state24MbtReconnectPostSavePlan("throw_update_required", "");
var _M0FP37xmatrix8web__mbt12shell__state42ss__resolve__reconnect__hostname__fallbackN6recordS2469 = new _M0TP37xmatrix8web__mbt12shell__state32MbtReconnectHostnameFallbackPlan(false, "");
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__reborn__message__senderN6recordS2558 = new _M0TP37xmatrix8web__mbt12shell__state19MbtRebornSenderPlan("ignore", "", "", "", false, 0);
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__reborn__message__senderN6recordS2559 = new _M0TP37xmatrix8web__mbt12shell__state19MbtRebornSenderPlan("error", "This message sender cannot be reborn.", "", "", false, 0);
var _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2614 = "ignore";
var _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2615 = "";
var _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2616 = "";
var _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2617 = "";
var _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2618 = "";
var _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2619 = "";
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__switch__checkpoint__armN6recordS2644 = new _M0TP37xmatrix8web__mbt12shell__state23MbtSwitchCheckpointPlan("skip", 0);
var _M0FP37xmatrix8web__mbt12shell__state33ss__plan__switch__checkpoint__armN6recordS2645 = new _M0TP37xmatrix8web__mbt12shell__state23MbtSwitchCheckpointPlan("close_immediately", 0);
var _M0FP37xmatrix8web__mbt12shell__state31ss__plan__history__query__scopeN6recordS2776 = new _M0TP37xmatrix8web__mbt12shell__state24MbtHistoryQueryScopePlan(true, 0, 0, false, false, false, false, false, false, false, 0, false, 0, false);
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRPC14json4JsonEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRPC14json4JsonEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGiE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB13StringBuilder13write__objectGiE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGiE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB13StringBuilder13write__objectGsE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGsE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB13StringBuilder13write__objectGdE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGdE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0FPB32code__point__of__surrogate__pair(leading, trailing) {
  return (((Math.imul(leading - 55296 | 0, 1024) | 0) + trailing | 0) - 56320 | 0) + 65536 | 0;
}
function _M0MPC14byte4Byte7to__hexN14to__hex__digitS213(i) {
  if (i < 10) {
    const _p = (i + 48 | 0) & 255;
    return _p;
  } else {
    const _p = (i + 97 | 0) & 255;
    const _p$2 = (_p - 10 | 0) & 255;
    return _p$2;
  }
}
function _M0MPC14byte4Byte7to__hex(b) {
  const _self = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  if (16 === 0) {
    $panic();
  }
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS213((b / 16 | 0) & 255));
  if (16 === 0) {
    $panic();
  }
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS213((b % 16 | 0) & 255));
  const _p = _self;
  return _p.val;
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
function _M0IP016_24default__implPB4Show6outputGiE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC13int3IntPB4Show10to__string(self));
}
function _M0IP016_24default__implPB4Show6outputGsE(self, logger) {
  logger.method_table.method_0(logger.self, self);
}
function _M0IP016_24default__implPB4Show6outputGdE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC16double6DoublePB4Show10to__string(self));
}
function _M0MPB4Iter4nextGUsRPC14json4JsonEE(self) {
  const _func = self.f;
  const result = _func();
  const _bind = self.size_hint;
  if (result === undefined) {
    self.size_hint = _M0MPB4Iter4nextN6constrS249GUsRPC14json4JsonEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS248GUsRPC14json4JsonEE;
    }
  }
  return result;
}
function _M0MPC13int3Int18to__string_2einner(self, radix) {
  return _M0FPB19int__to__string__js(self, radix);
}
function _M0MPB4Iter4IterGUsRPC14json4JsonEE(f, size_hint) {
  let size_hint$2;
  if (size_hint === undefined) {
    size_hint$2 = undefined;
  } else {
    const _Some = size_hint;
    const _n = _Some;
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS258GUsRPC14json4JsonEE;
  }
  return new _M0TPB4IterGUsRPC14json4JsonEE(f, size_hint$2);
}
function _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(length, value) {
  if (length <= 0) {
    return [];
  } else {
    const array = $make_array_len_and_init(length, value(0));
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < length) {
        if (i >>> 0 < array.length) {
          array[i] = value(i);
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return array;
  }
}
function _M0MPC15array10FixedArray5makeiGiE(length, value) {
  if (length <= 0) {
    return [];
  } else {
    const array = $make_array_len_and_init(length, value(0));
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < length) {
        if (i >>> 0 < array.length) {
          array[i] = value(i);
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return array;
  }
}
function _M0MPC15array10FixedArray5makeiGsE(length, value) {
  if (length <= 0) {
    return [];
  } else {
    const array = $make_array_len_and_init(length, value(0));
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < length) {
        if (i >>> 0 < array.length) {
          array[i] = value(i);
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return array;
  }
}
function _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt12shell__state26MbtRenderableOutgoingMatchE(length, value) {
  if (length <= 0) {
    return [];
  } else {
    const array = $make_array_len_and_init(length, value(0));
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < length) {
        if (i >>> 0 < array.length) {
          array[i] = value(i);
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return array;
  }
}
function _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt12shell__state27MbtReconciledAttachmentMetaE(length, value) {
  if (length <= 0) {
    return [];
  } else {
    const array = $make_array_len_and_init(length, value(0));
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < length) {
        if (i >>> 0 < array.length) {
          array[i] = value(i);
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return array;
  }
}
function _M0MPC16string10StringView11code__units(self) {
  const _p = self.str.length;
  let _bind;
  if (_p <= 0) {
    _bind = [];
  } else {
    const _p$2 = $make_array_len_and_init(_p, self.str.charCodeAt(0));
    let _tmp = 1;
    while (true) {
      const _p$3 = _tmp;
      if (_p$3 < _p) {
        if (_p$3 >>> 0 < _p$2.length) {
          _p$2[_p$3] = self.str.charCodeAt(_p$3);
        } else {
          $oob();
        }
        _tmp = _p$3 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _bind = _p$2;
  }
  const _bind$2 = self.start;
  const _bind$3 = self.end;
  const _bind$4 = _bind.length;
  const _bind$5 = _bind$2 < 0 ? 0 : _bind$2 > _bind$4 ? _bind$4 : _bind$2;
  const _bind$6 = _bind$3 < 0 ? 0 : _bind$3 > _bind$4 ? _bind$4 : _bind$3;
  return new _M0TPB9ArrayViewGkE(_bind, _bind$5, _bind$6 > _bind$5 ? _bind$6 : _bind$5);
}
function _M0MPC16string10StringView9to__owned(self) {
  return self.str.substring(self.start, self.end);
}
function _M0MPC16string6String19exact__view_2einner(self, start, end) {
  const len = self.length;
  let end$2;
  if (end === undefined) {
    end$2 = len;
  } else {
    const _Some = end;
    const _end = _Some;
    end$2 = _end;
  }
  if (start >= 0 && (start <= end$2 && end$2 <= len)) {
    if (start < len) {
      const _p = self.charCodeAt(start);
      if (!(_p >= 56320 && _p <= 57343)) {
      } else {
        $panic();
      }
    }
    if (end$2 < len) {
      const _p = self.charCodeAt(end$2);
      if (!(_p >= 56320 && _p <= 57343)) {
      } else {
        $panic();
      }
    }
    return new _M0TPC16string10StringView(self, start, end$2);
  } else {
    return $panic();
  }
}
function _M0MPC16string6String24char__length__ge_2einner(self, len, start, end) {
  let end$2;
  if (end === undefined) {
    end$2 = self.length;
  } else {
    const _Some = end;
    end$2 = _Some;
  }
  let _tmp = start;
  let _tmp$2 = 0;
  while (true) {
    const index = _tmp;
    const count = _tmp$2;
    if (index < end$2 && count < len) {
      const c1 = self.charCodeAt(index);
      if (c1 >= 55296 && c1 <= 56319 && (index + 1 | 0) < end$2) {
        const c2 = self.charCodeAt(index + 1 | 0);
        if (c2 >= 56320 && c2 <= 57343) {
          _tmp = index + 2 | 0;
          _tmp$2 = count + 1 | 0;
          continue;
        } else {
          $panic("invalid surrogate pair");
        }
      }
      _tmp = index + 1 | 0;
      _tmp$2 = count + 1 | 0;
      continue;
    } else {
      return count >= len;
    }
  }
}
function _M0MPC16string6String31offset__of__nth__char__backward(self, n, start_offset, end_offset) {
  let _tmp = end_offset;
  let _tmp$2 = 0;
  while (true) {
    const utf16_offset = _tmp;
    const char_count = _tmp$2;
    if ((utf16_offset - 1 | 0) >= start_offset && char_count < n) {
      const c = self.charCodeAt(utf16_offset - 1 | 0);
      if (c >= 56320 && c <= 57343) {
        _tmp = utf16_offset - 2 | 0;
        _tmp$2 = char_count + 1 | 0;
        continue;
      } else {
        _tmp = utf16_offset - 1 | 0;
        _tmp$2 = char_count + 1 | 0;
        continue;
      }
    } else {
      return char_count < n || utf16_offset < start_offset ? undefined : utf16_offset;
    }
  }
}
function _M0MPC16string6String30offset__of__nth__char__forward(self, n, start_offset, end_offset) {
  if (start_offset >= 0 && start_offset <= end_offset) {
    let _tmp = start_offset;
    let _tmp$2 = 0;
    while (true) {
      const utf16_offset = _tmp;
      const char_count = _tmp$2;
      if (utf16_offset < end_offset && char_count < n) {
        const c = self.charCodeAt(utf16_offset);
        if (c >= 55296 && c <= 56319) {
          _tmp = utf16_offset + 2 | 0;
          _tmp$2 = char_count + 1 | 0;
          continue;
        } else {
          _tmp = utf16_offset + 1 | 0;
          _tmp$2 = char_count + 1 | 0;
          continue;
        }
      } else {
        return char_count < n || utf16_offset >= end_offset ? undefined : utf16_offset;
      }
    }
  } else {
    return $panic("Invalid start index");
  }
}
function _M0MPC16string6String29offset__of__nth__char_2einner(self, i, start, end) {
  let end$2;
  if (end === undefined) {
    end$2 = self.length;
  } else {
    const _Some = end;
    end$2 = _Some;
  }
  return i >= 0 ? _M0MPC16string6String30offset__of__nth__char__forward(self, i, start, end$2) : _M0MPC16string6String31offset__of__nth__char__backward(self, -i | 0, start, end$2);
}
function _M0IPB13StringBuilderPB6Logger11write__view(self, str) {
  self.val = `${self.val}${_M0MPC16string10StringView9to__owned(str)}`;
}
function _M0MPC16string6String6repeat(self, n) {
  if (n < 0) {
    return $panic("negative repeat count");
  } else {
    if (n === 0) {
      return "";
    } else {
      if (n === 1) {
        return self;
      } else {
        const len = self.length;
        const total = Math.imul(len, n) | 0;
        let _tmp;
        if (len === 0) {
          _tmp = true;
        } else {
          if (n === 0) {
            $panic();
          }
          _tmp = (total / n | 0) === len;
        }
        if (_tmp) {
          const buf = _M0MPB13StringBuilder21StringBuilder_2einner(total);
          const str = self;
          let _tmp$2 = 0;
          while (true) {
            const _ = _tmp$2;
            if (_ < n) {
              buf.val = `${buf.val}${str}`;
              _tmp$2 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          return buf.val;
        } else {
          return $panic("repeat result too large");
        }
      }
    }
  }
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
function _M0MPC15array5Array8capacityGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array7reallocGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(self, self.len + 1 | 0);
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
function _M0MPC16string10StringView3get(self, idx) {
  return idx >= 0 && idx < (self.end - self.start | 0) ? self.str.charCodeAt(self.start + idx | 0) : -1;
}
function _M0MPC16string10StringView9get__char(self, idx) {
  if (idx >= 0 && idx < (self.end - self.start | 0)) {
    const c = self.str.charCodeAt(self.start + idx | 0);
    if (c >= 55296 && c <= 56319) {
      if ((idx + 1 | 0) < (self.end - self.start | 0)) {
        const next = self.str.charCodeAt(self.start + (idx + 1 | 0) | 0);
        return next >= 56320 && next <= 57343 ? _M0FPB32code__point__of__surrogate__pair(c, next) : -1;
      } else {
        return -1;
      }
    } else {
      return c >= 56320 && c <= 57343 ? -1 : c;
    }
  } else {
    return -1;
  }
}
function _M0IPC13int3IntPB4Show10to__string(self) {
  return _M0MPC13int3Int18to__string_2einner(self, 10);
}
function _M0MPC16option6Option10unwrap__orGcE(self, default$$) {
  if (self === -1) {
    return default$$;
  } else {
    const _Some = self;
    const _t = _Some;
    return _t;
  }
}
function _M0MPC16option6Option3mapGRPC16string10StringViewsE(self, f) {
  if (self === undefined) {
    return undefined;
  } else {
    const _Some = self;
    const _t = _Some;
    return f(_t);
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
function _M0FPB8new__mapGsRPC14json4JsonE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsRPC14json4JsonE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry) {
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
function _M0MPB3Map10set__entryGsRPC14json4JsonE(self, entry, new_idx) {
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
function _M0MPB3Map10push__awayGsRPC14json4JsonE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGsRPC14json4JsonE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGsRPC14json4JsonE(self, entry$2, idx$2);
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
function _M0MPB3Map20rehash__place__entryGsRPC14json4JsonE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGsRPC14json4JsonE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, outer);
        return undefined;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map4growGsRPC14json4JsonE(self) {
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
      _M0MPB3Map20rehash__place__entryGsRPC14json4JsonE(self, _e);
      _tmp = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGsRPC14json4JsonE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsRPC14json4JsonE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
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
          _M0MPB3Map4growGsRPC14json4JsonE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGsRPC14json4JsonE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsRPC14json4JsonE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3setGsRPC14json4JsonE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3MapGsRPC14json4JsonE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsRPC14json4JsonE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsRPC14json4JsonE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map8containsGsRPC14json4JsonE(self, key) {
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
function _M0MPB3Map13remove__entryGsRPC14json4JsonE(self, entry) {
  const _bind = entry.prev;
  if (_bind === -1) {
    self.head = entry.next;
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
    _tmp$2.next = entry.next;
  }
  const _bind$2 = entry.next;
  if (_bind$2 === undefined) {
    self.tail = entry.prev;
    return;
  } else {
    const _Some = _bind$2;
    const _next = _Some;
    _next.prev = entry.prev;
    return;
  }
}
function _M0MPB3Map11shift__backGsRPC14json4JsonE(self, idx) {
  let _tmp = idx;
  while (true) {
    const cur = _tmp;
    const next = cur + 1 & self.capacity_mask;
    _L: {
      const _bind = self.entries[next];
      if (_bind === undefined) {
        break _L;
      } else {
        const _Some = _bind;
        const _x = _Some;
        const _x$2 = _x.psl;
        if (_x$2 === 0) {
          break _L;
        } else {
          _x.psl = _x.psl - 1 | 0;
          _M0MPB3Map10set__entryGsRPC14json4JsonE(self, _x, cur);
          _tmp = next;
          continue;
        }
      }
    }
    self.entries[cur] = undefined;
    return;
  }
}
function _M0MPB3Map18remove__with__hashGsRPC14json4JsonE(self, key, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        _M0MPB3Map13remove__entryGsRPC14json4JsonE(self, _entry);
        _M0MPB3Map11shift__backGsRPC14json4JsonE(self, idx);
        self.size = self.size - 1 | 0;
        return;
      }
      if (i > _entry.psl) {
        return;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map6removeGsRPC14json4JsonE(self, key) {
  _M0MPB3Map18remove__with__hashGsRPC14json4JsonE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map4iterGsRPC14json4JsonE(self) {
  const curr_entry = new _M0TPB8MutLocalGORPB5EntryGsRPC14json4JsonEE(self.head);
  const len = self.size;
  const remaining = new _M0TPB8MutLocalGiE(len);
  return _M0MPB4Iter4IterGUsRPC14json4JsonEE(() => {
    _L: {
      if (remaining.val > 0) {
        const _bind = curr_entry.val;
        if (_bind === undefined) {
          break _L;
        } else {
          const _Some = _bind;
          const _x = _Some;
          const _key = _x.key;
          const _value = _x.value;
          const _next = _x.next;
          curr_entry.val = _next;
          remaining.val = remaining.val - 1 | 0;
          return { _0: _key, _1: _value };
        }
      } else {
        break _L;
      }
    }
    return undefined;
  }, len);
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
function _M0MPC16double6Double7to__int(self) {
  return self !== self ? 0 : self >= 2147483647 ? 2147483647 : self <= -2147483648 ? -2147483648 : self | 0;
}
function _M0MPC16double6Double4ceil(_tmp) {
  return Math.ceil(_tmp);
}
function _M0MPC16double6Double5floor(_tmp) {
  return Math.floor(_tmp);
}
function _M0MPC16double6Double5round(_tmp) {
  return Math.round(_tmp);
}
function _M0IPC16double6DoublePB4Show10to__string(self) {
  return String(self);
}
function _M0MPC15array5Array3popGRPC14json10WriteFrameE(self) {
  const len = self.len;
  if (len === 0) {
    return undefined;
  } else {
    const index = len - 1 | 0;
    const v = self.buf[index];
    self.len = index;
    return v;
  }
}
function _M0FPC28internal7strconv10range__errGuE() {
  return new _M0DTPC16result6ResultGuRPB7FailureE3Err(new _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure(_M0FPC28internal7strconv15range__err__str));
}
function _M0FPC28internal7strconv11syntax__errGRPC16string10StringViewE() {
  return new _M0DTPC16result6ResultGRPC16string10StringViewRPB7FailureE3Err(new _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure(_M0FPC28internal7strconv16syntax__err__str));
}
function _M0FPC28internal7strconv11syntax__errGORPC28internal7strconv6NumberE() {
  return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPB7FailureE3Err(new _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure(_M0FPC28internal7strconv16syntax__err__str));
}
function _M0FPC28internal7strconv11syntax__errGuE() {
  return new _M0DTPC16result6ResultGuRPB7FailureE3Err(new _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure(_M0FPC28internal7strconv16syntax__err__str));
}
function _M0FPC28internal7strconv11syntax__errGdE() {
  return new _M0DTPC16result6ResultGdRPB7FailureE3Err(new _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure(_M0FPC28internal7strconv16syntax__err__str));
}
function _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(self, init, f) {
  let _tmp = self;
  let _tmp$2 = init;
  let _tmp$3 = 0;
  while (true) {
    const str = _tmp;
    const ret = _tmp$2;
    const len = _tmp$3;
    _L: {
      if ((str.end - str.start | 0) >= 1) {
        const _x = str.str.charCodeAt(str.start);
        if (_x >= 48 && _x <= 57) {
          const _x$2 = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
          _tmp = _x$2;
          _tmp$2 = f(_x - 48 | 0, ret);
          _tmp$3 = len + 1 | 0;
          continue;
        } else {
          if (_x === 95) {
            const _x$2 = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
            _tmp = _x$2;
            continue;
          } else {
            break _L;
          }
        }
      } else {
        break _L;
      }
    }
    return { _0: str, _1: ret, _2: len };
  }
}
function _M0FPC28internal7strconv13parse__digits(s, x) {
  return _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s, x, (digit, acc) => BigInt.asUintN(64, BigInt.asUintN(64, acc * 10n) + BigInt.asUintN(64, BigInt(digit >>> 0))));
}
function _M0FPC28internal7strconv20try__parse__19digits(s, x) {
  let _tmp = s;
  let _tmp$2 = x;
  let _tmp$3 = 0;
  while (true) {
    const s$2 = _tmp;
    const x$2 = _tmp$2;
    const len = _tmp$3;
    let s$3;
    _L: {
      if ((s$2.end - s$2.start | 0) >= 1) {
        const _x = s$2.str.charCodeAt(s$2.start);
        if (_x >= 48 && _x <= 57) {
          const _x$2 = new _M0TPC16string10StringView(s$2.str, s$2.start + 1 | 0, s$2.end);
          if (BigInt.asUintN(64, x$2) < BigInt.asUintN(64, _M0FPC28internal7strconv17min__19digit__int)) {
            _tmp = _x$2;
            _tmp$2 = BigInt.asUintN(64, BigInt.asUintN(64, x$2 * 10n) + BigInt.asUintN(64, BigInt((_x - 48 | 0) >>> 0)));
            _tmp$3 = len + 1 | 0;
            continue;
          } else {
            s$3 = s$2;
            break _L;
          }
        } else {
          if (_x === 95) {
            const _x$2 = new _M0TPC16string10StringView(s$2.str, s$2.start + 1 | 0, s$2.end);
            _tmp = _x$2;
            continue;
          } else {
            s$3 = s$2;
            break _L;
          }
        }
      } else {
        s$3 = s$2;
        break _L;
      }
    }
    return { _0: s$3, _1: x$2, _2: len };
  }
}
function _M0FPC28internal7strconv17parse__scientific(s) {
  let s$2 = s;
  let neg_exp = false;
  let rest;
  let ch;
  _L: {
    _L$2: {
      const _bind = s$2;
      if ((_bind.end - _bind.start | 0) >= 1) {
        const _x = _bind.str.charCodeAt(_bind.start);
        switch (_x) {
          case 43: {
            const _x$2 = new _M0TPC16string10StringView(_bind.str, _bind.start + 1 | 0, _bind.end);
            rest = _x$2;
            ch = _x;
            break _L$2;
          }
          case 45: {
            const _x$3 = new _M0TPC16string10StringView(_bind.str, _bind.start + 1 | 0, _bind.end);
            rest = _x$3;
            ch = _x;
            break _L$2;
          }
        }
      }
      break _L;
    }
    neg_exp = ch === 45;
    s$2 = rest;
  }
  _L$2: {
    const _bind = s$2;
    if ((_bind.end - _bind.start | 0) >= 1) {
      const _x = _bind.str.charCodeAt(_bind.start);
      if (_x >= 48 && _x <= 57) {
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS767, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
        const _s = _bind$2._0;
        const _exp_num = _bind$2._1;
        return neg_exp ? { _0: _s, _1: BigInt.asUintN(64, -_exp_num) } : { _0: _s, _1: _exp_num };
      } else {
        break _L$2;
      }
    } else {
      break _L$2;
    }
  }
  return undefined;
}
function _M0FPC28internal7strconv13parse__number(s) {
  let s$2;
  let negative;
  _L: {
    let rest;
    _L$2: {
      if ((s.end - s.start | 0) >= 1) {
        const _x = s.str.charCodeAt(s.start);
        switch (_x) {
          case 45: {
            const _x$2 = new _M0TPC16string10StringView(s.str, s.start + 1 | 0, s.end);
            s$2 = _x$2;
            negative = true;
            break _L;
          }
          case 43: {
            const _x$3 = new _M0TPC16string10StringView(s.str, s.start + 1 | 0, s.end);
            rest = _x$3;
            break _L$2;
          }
          default: {
            rest = s;
            break _L$2;
          }
        }
      } else {
        rest = s;
        break _L$2;
      }
    }
    s$2 = rest;
    negative = false;
    break _L;
  }
  if ((s$2.end - s$2.start | 0) === 0) {
    return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(undefined);
  }
  const _bind = _M0FPC28internal7strconv13parse__digits(s$2, 0n);
  const _s = _bind._0;
  const _mantissa = _bind._1;
  const _consumed = _bind._2;
  let mantissa = _mantissa;
  let s$3 = _s;
  let n_digits = _consumed;
  let n_after_dot = 0;
  let exponent = 0n;
  const _bind$2 = s$3;
  if ((_bind$2.end - _bind$2.start | 0) >= 1) {
    const _x = _bind$2.str.charCodeAt(_bind$2.start);
    if (_x === 46) {
      const _x$2 = new _M0TPC16string10StringView(_bind$2.str, _bind$2.start + 1 | 0, _bind$2.end);
      s$3 = _x$2;
      const _bind$3 = _M0FPC28internal7strconv13parse__digits(s$3, mantissa);
      const _new_s = _bind$3._0;
      const _new_mantissa = _bind$3._1;
      const _consumed_digit = _bind$3._2;
      s$3 = _new_s;
      mantissa = _new_mantissa;
      n_after_dot = _consumed_digit;
      exponent = BigInt.asUintN(64, -BigInt.asUintN(64, BigInt(n_after_dot)));
    }
  }
  n_digits = n_digits + n_after_dot | 0;
  if (n_digits === 0) {
    return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(undefined);
  }
  let exp_number = 0n;
  let rest;
  _L$2: {
    _L$3: {
      const _bind$3 = s$3;
      if ((_bind$3.end - _bind$3.start | 0) >= 1) {
        const _x = _bind$3.str.charCodeAt(_bind$3.start);
        switch (_x) {
          case 101: {
            const _x$2 = new _M0TPC16string10StringView(_bind$3.str, _bind$3.start + 1 | 0, _bind$3.end);
            rest = _x$2;
            break _L$3;
          }
          case 69: {
            const _x$3 = new _M0TPC16string10StringView(_bind$3.str, _bind$3.start + 1 | 0, _bind$3.end);
            rest = _x$3;
            break _L$3;
          }
        }
      }
      break _L$2;
    }
    const _bind$3 = _M0FPC28internal7strconv17parse__scientific(rest);
    let _bind$4;
    if (_bind$3 === undefined) {
      return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(undefined);
    } else {
      const _Some = _bind$3;
      _bind$4 = _Some;
    }
    const _new_s = _bind$4._0;
    const _exp_number_val = _bind$4._1;
    s$3 = _new_s;
    exp_number = _exp_number_val;
    exponent = BigInt.asUintN(64, exponent + exp_number);
  }
  const _bind$3 = s$3;
  if ((_bind$3.end - _bind$3.start | 0) === 0) {
    if (n_digits <= 19) {
      return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(new _M0TPC28internal7strconv6Number(exponent, mantissa, negative, false));
    }
    n_digits = n_digits - 19 | 0;
    let many_digits = false;
    let _tmp = s.str;
    let _tmp$2 = s.start;
    let _tmp$3 = s.end;
    _L$3: while (true) {
      const s_str = _tmp;
      const s_start = _tmp$2;
      const s_end = _tmp$3;
      _L$4: {
        let rest$2;
        let ch;
        _L$5: {
          if ((s_end - s_start | 0) >= 1) {
            const _x = s_str.charCodeAt(s_start);
            switch (_x) {
              case 48: {
                const _x$2 = new _M0TPC16string10StringView(s_str, s_start + 1 | 0, s_end);
                rest$2 = _x$2;
                ch = _x;
                break _L$5;
              }
              case 46: {
                const _x$3 = new _M0TPC16string10StringView(s_str, s_start + 1 | 0, s_end);
                rest$2 = _x$3;
                ch = _x;
                break _L$5;
              }
              default: {
                break _L$4;
              }
            }
          } else {
            break _L$4;
          }
        }
        const _tmp$4 = n_digits;
        if (2 === 0) {
          $panic();
        }
        n_digits = _tmp$4 - ((ch - 46 | 0) / 2 | 0) | 0;
        _tmp = rest$2.str;
        _tmp$2 = rest$2.start;
        _tmp$3 = rest$2.end;
        continue;
      }
      break;
    }
    if (n_digits > 0) {
      many_digits = true;
      mantissa = 0n;
      const _bind$4 = _M0FPC28internal7strconv20try__parse__19digits(s, mantissa);
      const _s$2 = _bind$4._0;
      const _new_mantissa = _bind$4._1;
      const _consumed_digit = _bind$4._2;
      mantissa = _new_mantissa;
      let _tmp$4;
      if (BigInt.asUintN(64, mantissa) >= BigInt.asUintN(64, _M0FPC28internal7strconv17min__19digit__int)) {
        _tmp$4 = _consumed_digit;
      } else {
        if (_M0MPC16string6String24char__length__ge_2einner(_s$2.str, 1, _s$2.start, _s$2.end)) {
          const _tmp$5 = _s$2.str;
          const _bind$5 = _M0MPC16string6String29offset__of__nth__char_2einner(_s$2.str, 1, _s$2.start, _s$2.end);
          let _tmp$6;
          if (_bind$5 === undefined) {
            _tmp$6 = _s$2.end;
          } else {
            const _Some = _bind$5;
            _tmp$6 = _Some;
          }
          const _x = new _M0TPC16string10StringView(_tmp$5, _tmp$6, _s$2.end);
          const _bind$6 = _M0FPC28internal7strconv20try__parse__19digits(_x, mantissa);
          const _new_mantissa$2 = _bind$6._1;
          const _consumed_digit$2 = _bind$6._2;
          mantissa = _new_mantissa$2;
          _tmp$4 = _consumed_digit$2;
        } else {
          return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(undefined);
        }
      }
      exponent = BigInt.asUintN(64, BigInt(_tmp$4));
      exponent = BigInt.asUintN(64, exponent + exp_number);
    }
    return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(new _M0TPC28internal7strconv6Number(exponent, mantissa, negative, many_digits));
  } else {
    return _M0FPC28internal7strconv11syntax__errGORPC28internal7strconv6NumberE();
  }
}
function _M0FPC28internal7strconv15parse__inf__nan(rest) {
  let pos;
  let rest$2;
  _L: {
    let rest$3;
    _L$2: {
      if ((rest.end - rest.start | 0) >= 1) {
        const _x = rest.str.charCodeAt(rest.start);
        switch (_x) {
          case 45: {
            const _x$2 = new _M0TPC16string10StringView(rest.str, rest.start + 1 | 0, rest.end);
            pos = false;
            rest$2 = _x$2;
            break _L;
          }
          case 43: {
            const _x$3 = new _M0TPC16string10StringView(rest.str, rest.start + 1 | 0, rest.end);
            rest$3 = _x$3;
            break _L$2;
          }
          default: {
            rest$3 = rest;
            break _L$2;
          }
        }
      } else {
        rest$3 = rest;
        break _L$2;
      }
    }
    pos = true;
    rest$2 = rest$3;
    break _L;
  }
  let _cursor_305 = 0;
  const _input_end_307 = rest$2.end - rest$2.start | 0;
  let _accept_state_308 = -1;
  let _match_end_309 = -1;
  let _labelled_block_result;
  _L$2: {
    let _labelled_block_result$2;
    _L$3: {
      if ((_cursor_305 + 2 | 0) < _input_end_307) {
        let _labelled_block_result$3;
        _L$4: {
          let _labelled_block_result$4;
          _L$5: {
            const _next_char_330 = rest$2.str.charCodeAt(rest$2.start + _cursor_305 | 0);
            _cursor_305 = _cursor_305 + 1 | 0;
            if (_next_char_330 < 79) {
              if (_next_char_330 < 74) {
                if (_next_char_330 < 73) {
                  _labelled_block_result = undefined;
                  break _L$2;
                } else {
                  _labelled_block_result$3 = undefined;
                  break _L$4;
                }
              } else {
                if (_next_char_330 > 77) {
                  _labelled_block_result$4 = undefined;
                  break _L$5;
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            } else {
              if (_next_char_330 > 104) {
                if (_next_char_330 < 110) {
                  if (_next_char_330 < 106) {
                    _labelled_block_result$3 = undefined;
                    break _L$4;
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                } else {
                  if (_next_char_330 > 110) {
                    _labelled_block_result = undefined;
                    break _L$2;
                  } else {
                    _labelled_block_result$4 = undefined;
                    break _L$5;
                  }
                }
              } else {
                _labelled_block_result = undefined;
                break _L$2;
              }
            }
          }
          let _labelled_block_result$5;
          _L$6: {
            const _next_char_328 = rest$2.str.charCodeAt(rest$2.start + _cursor_305 | 0);
            _cursor_305 = _cursor_305 + 1 | 0;
            if (_next_char_328 < 66) {
              if (_next_char_328 < 65) {
                _labelled_block_result = undefined;
                break _L$2;
              } else {
                _labelled_block_result$5 = undefined;
                break _L$6;
              }
            } else {
              if (_next_char_328 > 96) {
                if (_next_char_328 < 98) {
                  _labelled_block_result$5 = undefined;
                  break _L$6;
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              } else {
                _labelled_block_result = undefined;
                break _L$2;
              }
            }
          }
          let _labelled_block_result$6;
          _L$7: {
            const _next_char_326 = rest$2.str.charCodeAt(rest$2.start + _cursor_305 | 0);
            _cursor_305 = _cursor_305 + 1 | 0;
            if (_next_char_326 < 79) {
              if (_next_char_326 < 78) {
                _labelled_block_result = undefined;
                break _L$2;
              } else {
                _labelled_block_result$6 = undefined;
                break _L$7;
              }
            } else {
              if (_next_char_326 > 109) {
                if (_next_char_326 < 111) {
                  _labelled_block_result$6 = undefined;
                  break _L$7;
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              } else {
                _labelled_block_result = undefined;
                break _L$2;
              }
            }
          }
          if (_cursor_305 < _input_end_307) {
            _labelled_block_result = undefined;
            break _L$2;
          } else {
            _accept_state_308 = 0;
            _match_end_309 = _cursor_305;
            _labelled_block_result = undefined;
            break _L$2;
          }
        }
        let _labelled_block_result$4;
        _L$5: {
          const _next_char_324 = rest$2.str.charCodeAt(rest$2.start + _cursor_305 | 0);
          _cursor_305 = _cursor_305 + 1 | 0;
          if (_next_char_324 < 79) {
            if (_next_char_324 < 78) {
              _labelled_block_result = undefined;
              break _L$2;
            } else {
              _labelled_block_result$4 = undefined;
              break _L$5;
            }
          } else {
            if (_next_char_324 > 109) {
              if (_next_char_324 < 111) {
                _labelled_block_result$4 = undefined;
                break _L$5;
              } else {
                _labelled_block_result = undefined;
                break _L$2;
              }
            } else {
              _labelled_block_result = undefined;
              break _L$2;
            }
          }
        }
        let _labelled_block_result$5;
        _L$6: {
          const _next_char_322 = rest$2.str.charCodeAt(rest$2.start + _cursor_305 | 0);
          _cursor_305 = _cursor_305 + 1 | 0;
          if (_next_char_322 < 71) {
            if (_next_char_322 < 70) {
              _labelled_block_result = undefined;
              break _L$2;
            } else {
              _labelled_block_result$5 = undefined;
              break _L$6;
            }
          } else {
            if (_next_char_322 > 101) {
              if (_next_char_322 < 103) {
                _labelled_block_result$5 = undefined;
                break _L$6;
              } else {
                _labelled_block_result = undefined;
                break _L$2;
              }
            } else {
              _labelled_block_result = undefined;
              break _L$2;
            }
          }
        }
        if (_cursor_305 < _input_end_307) {
          let _labelled_block_result$6;
          _L$7: {
            const _next_char_320 = rest$2.str.charCodeAt(rest$2.start + _cursor_305 | 0);
            _cursor_305 = _cursor_305 + 1 | 0;
            if (_next_char_320 < 74) {
              if (_next_char_320 < 73) {
                _labelled_block_result = undefined;
                break _L$2;
              } else {
                _labelled_block_result$6 = undefined;
                break _L$7;
              }
            } else {
              if (_next_char_320 > 104) {
                if (_next_char_320 < 106) {
                  _labelled_block_result$6 = undefined;
                  break _L$7;
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              } else {
                _labelled_block_result = undefined;
                break _L$2;
              }
            }
          }
          if ((_cursor_305 + 3 | 0) < _input_end_307) {
            let _labelled_block_result$7;
            _L$8: {
              const _next_char_318 = rest$2.str.charCodeAt(rest$2.start + _cursor_305 | 0);
              _cursor_305 = _cursor_305 + 1 | 0;
              if (_next_char_318 < 79) {
                if (_next_char_318 < 78) {
                  _labelled_block_result = undefined;
                  break _L$2;
                } else {
                  _labelled_block_result$7 = undefined;
                  break _L$8;
                }
              } else {
                if (_next_char_318 > 109) {
                  if (_next_char_318 < 111) {
                    _labelled_block_result$7 = undefined;
                    break _L$8;
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            }
            let _labelled_block_result$8;
            _L$9: {
              const _next_char_316 = rest$2.str.charCodeAt(rest$2.start + _cursor_305 | 0);
              _cursor_305 = _cursor_305 + 1 | 0;
              if (_next_char_316 < 74) {
                if (_next_char_316 < 73) {
                  _labelled_block_result = undefined;
                  break _L$2;
                } else {
                  _labelled_block_result$8 = undefined;
                  break _L$9;
                }
              } else {
                if (_next_char_316 > 104) {
                  if (_next_char_316 < 106) {
                    _labelled_block_result$8 = undefined;
                    break _L$9;
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            }
            let _labelled_block_result$9;
            _L$10: {
              const _next_char_314 = rest$2.str.charCodeAt(rest$2.start + _cursor_305 | 0);
              _cursor_305 = _cursor_305 + 1 | 0;
              if (_next_char_314 < 85) {
                if (_next_char_314 < 84) {
                  _labelled_block_result = undefined;
                  break _L$2;
                } else {
                  _labelled_block_result$9 = undefined;
                  break _L$10;
                }
              } else {
                if (_next_char_314 > 115) {
                  if (_next_char_314 < 117) {
                    _labelled_block_result$9 = undefined;
                    break _L$10;
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            }
            let _labelled_block_result$10;
            _L$11: {
              const _next_char_312 = rest$2.str.charCodeAt(rest$2.start + _cursor_305 | 0);
              _cursor_305 = _cursor_305 + 1 | 0;
              if (_next_char_312 < 90) {
                if (_next_char_312 < 89) {
                  _labelled_block_result = undefined;
                  break _L$2;
                } else {
                  _labelled_block_result$10 = undefined;
                  break _L$11;
                }
              } else {
                if (_next_char_312 > 120) {
                  if (_next_char_312 < 122) {
                    _labelled_block_result$10 = undefined;
                    break _L$11;
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            }
            if (_cursor_305 < _input_end_307) {
              _labelled_block_result = undefined;
              break _L$2;
            } else {
              _labelled_block_result$2 = undefined;
              break _L$3;
            }
          } else {
            _labelled_block_result = undefined;
            break _L$2;
          }
        } else {
          _labelled_block_result$2 = undefined;
          break _L$3;
        }
      } else {
        _labelled_block_result = undefined;
        break _L$2;
      }
    }
    _accept_state_308 = 1;
    _match_end_309 = _cursor_305;
    _labelled_block_result = undefined;
    break _L$2;
  }
  const _bind = _accept_state_308;
  switch (_bind) {
    case 0: {
      return new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok(_M0FPC16double14not__a__number);
    }
    case 1: {
      return pos ? new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok(_M0FPC16double8infinity) : new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok(_M0FPC16double13neg__infinity);
    }
    default: {
      return _M0FPC28internal7strconv11syntax__errGdE();
    }
  }
}
function _M0FPC28internal7strconv12checked__mul(a, b) {
  if (BigInt.asUintN(64, a) === BigInt.asUintN(64, 0n) || BigInt.asUintN(64, b) === BigInt.asUintN(64, 0n)) {
    return _M0FPC28internal7strconv12checked__mulN6constrS895;
  }
  if (BigInt.asUintN(64, a) === BigInt.asUintN(64, 1n)) {
    return b;
  }
  if (BigInt.asUintN(64, b) === BigInt.asUintN(64, 1n)) {
    return a;
  }
  if ($i64_clz(b) === 0 || $i64_clz(a) === 0) {
    return undefined;
  }
  if (b === 0n) {
    $panic();
  }
  const quotient = BigInt.asUintN(64, BigInt.asUintN(64, 18446744073709551615n) / BigInt.asUintN(64, b));
  if (BigInt.asUintN(64, a) > BigInt.asUintN(64, quotient)) {
    return undefined;
  }
  return BigInt.asUintN(64, a * b);
}
function _M0FPC28internal7strconv17check__underscore(str) {
  if (_M0MPC16string10StringView20contains__code__unit(str, 95)) {
    let rest;
    if ((str.end - str.start | 0) >= 1) {
      const _x = str.str.charCodeAt(str.start);
      switch (_x) {
        case 43: {
          const _x$2 = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
          rest = _x$2;
          break;
        }
        case 45: {
          const _x$3 = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
          rest = _x$3;
          break;
        }
        default: {
          rest = str;
        }
      }
    } else {
      rest = str;
    }
    let rest$2;
    let allow_underscore;
    let hex;
    _L: {
      let _cursor_224 = 0;
      const _input_end_226 = rest.end - rest.start | 0;
      let _accept_state_227 = -1;
      let _match_end_228 = -1;
      let _labelled_block_result;
      _L$2: {
        if ((_cursor_224 + 1 | 0) < _input_end_226) {
          if (rest.str.charCodeAt(rest.start + _cursor_224 | 0) === 48) {
            _cursor_224 = _cursor_224 + 1 | 0;
            let _labelled_block_result$2;
            _L$3: {
              let _labelled_block_result$3;
              _L$4: {
                let _labelled_block_result$4;
                _L$5: {
                  const _next_char_230 = rest.str.charCodeAt(rest.start + _cursor_224 | 0);
                  _cursor_224 = _cursor_224 + 1 | 0;
                  if (_next_char_230 < 89) {
                    if (_next_char_230 < 79) {
                      if (_next_char_230 === 66) {
                        _labelled_block_result$2 = undefined;
                        break _L$3;
                      } else {
                        _labelled_block_result = undefined;
                        break _L$2;
                      }
                    } else {
                      if (_next_char_230 > 79) {
                        if (_next_char_230 < 88) {
                          _labelled_block_result = undefined;
                          break _L$2;
                        } else {
                          _labelled_block_result$4 = undefined;
                          break _L$5;
                        }
                      } else {
                        _labelled_block_result$3 = undefined;
                        break _L$4;
                      }
                    }
                  } else {
                    if (_next_char_230 > 97) {
                      if (_next_char_230 < 112) {
                        if (_next_char_230 < 99) {
                          _labelled_block_result$2 = undefined;
                          break _L$3;
                        } else {
                          if (_next_char_230 > 110) {
                            _labelled_block_result$3 = undefined;
                            break _L$4;
                          } else {
                            _labelled_block_result = undefined;
                            break _L$2;
                          }
                        }
                      } else {
                        if (_next_char_230 > 119) {
                          if (_next_char_230 < 121) {
                            _labelled_block_result$4 = undefined;
                            break _L$5;
                          } else {
                            _labelled_block_result = undefined;
                            break _L$2;
                          }
                        } else {
                          _labelled_block_result = undefined;
                          break _L$2;
                        }
                      }
                    } else {
                      _labelled_block_result = undefined;
                      break _L$2;
                    }
                  }
                }
                _accept_state_227 = 2;
                _match_end_228 = _cursor_224;
                _labelled_block_result = undefined;
                break _L$2;
              }
              _accept_state_227 = 1;
              _match_end_228 = _cursor_224;
              _labelled_block_result = undefined;
              break _L$2;
            }
            _accept_state_227 = 0;
            _match_end_228 = _cursor_224;
            _labelled_block_result = undefined;
            break _L$2;
          } else {
            _labelled_block_result = undefined;
            break _L$2;
          }
        } else {
          _labelled_block_result = undefined;
          break _L$2;
        }
      }
      const _bind = _accept_state_227;
      switch (_bind) {
        case 2: {
          const rest$3 = _M0MPC16string10StringView12unsafe__view(rest, _match_end_228, _input_end_226);
          rest$2 = rest$3;
          allow_underscore = true;
          hex = true;
          break _L;
        }
        case 1: {
          const rest$4 = _M0MPC16string10StringView12unsafe__view(rest, _match_end_228, _input_end_226);
          rest$2 = rest$4;
          allow_underscore = true;
          hex = false;
          break _L;
        }
        case 0: {
          const rest$5 = _M0MPC16string10StringView12unsafe__view(rest, _match_end_228, _input_end_226);
          rest$2 = rest$5;
          allow_underscore = true;
          hex = false;
          break _L;
        }
        default: {
          rest$2 = rest;
          allow_underscore = false;
          hex = false;
          break _L;
        }
      }
    }
    let _tmp = rest$2.str;
    let _tmp$2 = rest$2.start;
    let _tmp$3 = rest$2.end;
    let _tmp$4 = allow_underscore;
    let _tmp$5 = false;
    while (true) {
      const rest_str = _tmp;
      const rest_start = _tmp$2;
      const rest_end = _tmp$3;
      const allow_underscore$2 = _tmp$4;
      const follow_underscore = _tmp$5;
      let rest$3;
      _L$2: {
        _L$3: {
          let rest$4;
          _L$4: {
            _L$5: {
              let rest$5;
              _L$6: {
                let rest$6;
                _L$7: {
                  if ((rest_end - rest_start | 0) === 0) {
                    return true;
                  } else {
                    if ((rest_end - rest_start | 0) === 1) {
                      const _x = rest_str.charCodeAt(rest_start);
                      if (_x === 95) {
                        return false;
                      } else {
                        if (_x >= 48 && _x <= 57) {
                          const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                          rest$6 = _x$2;
                          break _L$7;
                        } else {
                          if (_x >= 97 && _x <= 102) {
                            const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                            if (hex) {
                              rest$5 = _x$2;
                              break _L$6;
                            } else {
                              if (_x === 101) {
                                if (follow_underscore === true) {
                                  break _L$5;
                                } else {
                                  rest$4 = _x$2;
                                  break _L$4;
                                }
                              } else {
                                if (follow_underscore === true) {
                                  break _L$3;
                                } else {
                                  rest$3 = _x$2;
                                  break _L$2;
                                }
                              }
                            }
                          } else {
                            if (_x >= 65 && _x <= 70) {
                              const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                              if (hex) {
                                rest$5 = _x$2;
                                break _L$6;
                              } else {
                                if (_x === 69) {
                                  if (follow_underscore === true) {
                                    break _L$5;
                                  } else {
                                    rest$4 = _x$2;
                                    break _L$4;
                                  }
                                } else {
                                  if (follow_underscore === true) {
                                    break _L$3;
                                  } else {
                                    rest$3 = _x$2;
                                    break _L$2;
                                  }
                                }
                              }
                            } else {
                              if (_x === 46) {
                                if (follow_underscore === true) {
                                  break _L$5;
                                } else {
                                  const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                  rest$4 = _x$2;
                                  break _L$4;
                                }
                              } else {
                                if (_x === 43) {
                                  if (follow_underscore === true) {
                                    break _L$5;
                                  } else {
                                    const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                    rest$4 = _x$2;
                                    break _L$4;
                                  }
                                } else {
                                  if (_x === 45) {
                                    if (follow_underscore === true) {
                                      break _L$5;
                                    } else {
                                      const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                      rest$4 = _x$2;
                                      break _L$4;
                                    }
                                  } else {
                                    if (follow_underscore === true) {
                                      break _L$3;
                                    } else {
                                      const _bind = _M0MPC16string6String29offset__of__nth__char_2einner(rest_str, 1, rest_start, rest_end);
                                      let _tmp$6;
                                      if (_bind === undefined) {
                                        _tmp$6 = rest_end;
                                      } else {
                                        const _Some = _bind;
                                        _tmp$6 = _Some;
                                      }
                                      const _x$2 = new _M0TPC16string10StringView(rest_str, _tmp$6, rest_end);
                                      rest$3 = _x$2;
                                      break _L$2;
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    } else {
                      const _x = rest_str.charCodeAt(rest_start);
                      if (_x === 95) {
                        if (allow_underscore$2 === false) {
                          return false;
                        } else {
                          const _bind = rest_start + 1 | 0;
                          _tmp$2 = _bind;
                          _tmp$4 = false;
                          _tmp$5 = true;
                          continue;
                        }
                      } else {
                        if (_x >= 48 && _x <= 57) {
                          const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                          rest$6 = _x$2;
                          break _L$7;
                        } else {
                          if (_x >= 97 && _x <= 102) {
                            const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                            if (hex) {
                              rest$5 = _x$2;
                              break _L$6;
                            } else {
                              if (_x === 101) {
                                if (follow_underscore === true) {
                                  break _L$5;
                                } else {
                                  rest$4 = _x$2;
                                  break _L$4;
                                }
                              } else {
                                if (follow_underscore === true) {
                                  break _L$3;
                                } else {
                                  rest$3 = _x$2;
                                  break _L$2;
                                }
                              }
                            }
                          } else {
                            if (_x >= 65 && _x <= 70) {
                              const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                              if (hex) {
                                rest$5 = _x$2;
                                break _L$6;
                              } else {
                                if (_x === 69) {
                                  if (follow_underscore === true) {
                                    break _L$5;
                                  } else {
                                    rest$4 = _x$2;
                                    break _L$4;
                                  }
                                } else {
                                  if (follow_underscore === true) {
                                    break _L$3;
                                  } else {
                                    rest$3 = _x$2;
                                    break _L$2;
                                  }
                                }
                              }
                            } else {
                              if (_x === 46) {
                                if (follow_underscore === true) {
                                  break _L$5;
                                } else {
                                  const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                  rest$4 = _x$2;
                                  break _L$4;
                                }
                              } else {
                                if (_x === 43) {
                                  if (follow_underscore === true) {
                                    break _L$5;
                                  } else {
                                    const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                    rest$4 = _x$2;
                                    break _L$4;
                                  }
                                } else {
                                  if (_x === 45) {
                                    if (follow_underscore === true) {
                                      break _L$5;
                                    } else {
                                      const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                      rest$4 = _x$2;
                                      break _L$4;
                                    }
                                  } else {
                                    if (follow_underscore === true) {
                                      break _L$3;
                                    } else {
                                      const _bind = _M0MPC16string6String29offset__of__nth__char_2einner(rest_str, 1, rest_start, rest_end);
                                      let _tmp$6;
                                      if (_bind === undefined) {
                                        _tmp$6 = rest_end;
                                      } else {
                                        const _Some = _bind;
                                        _tmp$6 = _Some;
                                      }
                                      const _x$2 = new _M0TPC16string10StringView(rest_str, _tmp$6, rest_end);
                                      rest$3 = _x$2;
                                      break _L$2;
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                }
                _tmp = rest$6.str;
                _tmp$2 = rest$6.start;
                _tmp$3 = rest$6.end;
                _tmp$4 = true;
                _tmp$5 = false;
                continue;
              }
              _tmp = rest$5.str;
              _tmp$2 = rest$5.start;
              _tmp$3 = rest$5.end;
              _tmp$4 = true;
              _tmp$5 = false;
              continue;
            }
            return false;
          }
          _tmp = rest$4.str;
          _tmp$2 = rest$4.start;
          _tmp$3 = rest$4.end;
          _tmp$4 = false;
          _tmp$5 = false;
          continue;
        }
        return false;
      }
      _tmp = rest$3.str;
      _tmp$2 = rest$3.start;
      _tmp$3 = rest$3.end;
      _tmp$4 = false;
      _tmp$5 = false;
      continue;
    }
  } else {
    return true;
  }
}
function _M0FPC28internal7strconv14eisel__umul128(a, b) {
  const a_lo = BigInt.asUintN(64, a & 4294967295n);
  const a_hi = BigInt.asUintN(64, BigInt.asUintN(64, a) >> BigInt(32 & 63));
  const b_lo = BigInt.asUintN(64, b & 4294967295n);
  const b_hi = BigInt.asUintN(64, BigInt.asUintN(64, b) >> BigInt(32 & 63));
  const x = BigInt.asUintN(64, a_lo * b_lo);
  const y = BigInt.asUintN(64, BigInt.asUintN(64, a_hi * b_lo) + BigInt.asUintN(64, BigInt.asUintN(64, x) >> BigInt(32 & 63)));
  const z = BigInt.asUintN(64, BigInt.asUintN(64, a_lo * b_hi) + BigInt.asUintN(64, y & 4294967295n));
  const hi = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, a_hi * b_hi) + BigInt.asUintN(64, BigInt.asUintN(64, y) >> BigInt(32 & 63))) + BigInt.asUintN(64, BigInt.asUintN(64, z) >> BigInt(32 & 63)));
  return new _M0TPC28internal7strconv12EiselProduct(BigInt.asUintN(64, a * b), hi);
}
function _M0FPC28internal7strconv20try__eisel__lemire64(mantissa, exponent, negative) {
  if (BigInt.asUintN(64, mantissa) === BigInt.asUintN(64, 0n)) {
    return negative ? $i64_reinterpret_f64(9223372036854775808n) : 0;
  }
  if (BigInt.asIntN(64, exponent) < BigInt.asIntN(64, 18446744073709551268n) || BigInt.asIntN(64, exponent) > BigInt.asIntN(64, 347n)) {
    return _M0FPC16double14not__a__number;
  }
  const exponent$2 = Number(BigInt.asIntN(32, exponent)) | 0;
  const table_index = Math.imul(exponent$2 - -348 | 0, 2) | 0;
  const pow_hi = table_index >>> 0 < _M0FPC28internal7strconv27eisel__lemire__pow10__table.length ? _M0FPC28internal7strconv27eisel__lemire__pow10__table[table_index] : $oob();
  const _p = table_index + 1 | 0;
  const pow_lo = _p >>> 0 < _M0FPC28internal7strconv27eisel__lemire__pow10__table.length ? _M0FPC28internal7strconv27eisel__lemire__pow10__table[_p] : $oob();
  const pow_exp2 = 1 + (Math.imul(exponent$2, 108853) >> 15) | 0;
  const leading_zeros = $i64_clz(mantissa);
  const normalized = BigInt.asUintN(64, mantissa << BigInt(leading_zeros & 63));
  let result_exp2 = ((pow_exp2 + 63 | 0) + 1023 | 0) - leading_zeros | 0;
  const product = _M0FPC28internal7strconv14eisel__umul128(normalized, pow_hi);
  let product_hi = product.hi;
  let product_lo = product.lo;
  if (BigInt.asUintN(64, BigInt.asUintN(64, product_hi & 511n)) === BigInt.asUintN(64, 511n) && BigInt.asUintN(64, BigInt.asUintN(64, product_lo + normalized)) < BigInt.asUintN(64, normalized)) {
    const wider = _M0FPC28internal7strconv14eisel__umul128(normalized, pow_lo);
    let merged_hi = product_hi;
    const merged_lo = BigInt.asUintN(64, product_lo + wider.hi);
    if (BigInt.asUintN(64, merged_lo) < BigInt.asUintN(64, product_lo)) {
      merged_hi = BigInt.asUintN(64, merged_hi + 1n);
    }
    if (BigInt.asUintN(64, BigInt.asUintN(64, merged_hi & 511n)) === BigInt.asUintN(64, 511n) && (BigInt.asUintN(64, BigInt.asUintN(64, merged_lo + 1n)) === BigInt.asUintN(64, 0n) && BigInt.asUintN(64, BigInt.asUintN(64, wider.lo + normalized)) < BigInt.asUintN(64, normalized))) {
      return _M0FPC16double14not__a__number;
    }
    product_hi = merged_hi;
    product_lo = merged_lo;
  }
  const top_bit = Number(BigInt.asIntN(32, BigInt.asUintN(64, BigInt.asUintN(64, product_hi) >> BigInt(63 & 63)))) | 0;
  let result_mantissa = BigInt.asUintN(64, BigInt.asUintN(64, product_hi) >> BigInt(top_bit + 9 & 63));
  result_exp2 = result_exp2 - (1 - top_bit | 0) | 0;
  if (BigInt.asUintN(64, product_lo) === BigInt.asUintN(64, 0n) && (BigInt.asUintN(64, BigInt.asUintN(64, product_hi & 511n)) === BigInt.asUintN(64, 0n) && BigInt.asUintN(64, BigInt.asUintN(64, result_mantissa & 3n)) === BigInt.asUintN(64, 1n))) {
    return _M0FPC16double14not__a__number;
  }
  result_mantissa = BigInt.asUintN(64, result_mantissa + BigInt.asUintN(64, result_mantissa & 1n));
  result_mantissa = BigInt.asUintN(64, BigInt.asUintN(64, result_mantissa) >> BigInt(1 & 63));
  if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, result_mantissa) >> BigInt(53 & 63))) > BigInt.asUintN(64, 0n)) {
    result_mantissa = BigInt.asUintN(64, BigInt.asUintN(64, result_mantissa) >> BigInt(1 & 63));
    result_exp2 = result_exp2 + 1 | 0;
  }
  if (result_exp2 <= 0 || result_exp2 >= 2047) {
    return _M0FPC16double14not__a__number;
  }
  const exponent_bits = BigInt.asUintN(64, BigInt.asUintN(64, BigInt(result_exp2 >>> 0)) << BigInt(52 & 63));
  let result_bits = BigInt.asUintN(64, exponent_bits | BigInt.asUintN(64, result_mantissa & 4503599627370495n));
  if (negative) {
    result_bits = BigInt.asUintN(64, result_bits | 9223372036854775808n);
  }
  return $i64_reinterpret_f64(result_bits);
}
function _M0MPC28internal7strconv7Decimal9new__priv() {
  return new _M0TPC28internal7strconv7Decimal($makebytes(800, 0), 0, 0, false, false, 0);
}
function _M0MPC28internal7strconv7Decimal4trim(self) {
  while (true) {
    let _tmp;
    if (self.digits_num > 0) {
      const _tmp$2 = self.digits;
      const _tmp$3 = self.digits_num - 1 | 0;
      _tmp = (_tmp$3 >>> 0 < _tmp$2.length ? _tmp$2[_tmp$3] : $oob()) === 0;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      self.digits_num = self.digits_num - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (self.digits_num === 0) {
    self.decimal_point = 0;
    return;
  } else {
    return;
  }
}
function _M0FPC28internal7strconv26parse__decimal__from__view(str) {
  const d = _M0MPC28internal7strconv7Decimal9new__priv();
  let has_dp = false;
  let has_digits = false;
  let rest;
  _L: {
    _L$2: {
      if ((str.end - str.start | 0) >= 1) {
        const _x = str.str.charCodeAt(str.start);
        switch (_x) {
          case 45: {
            const _x$2 = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
            d.negative = true;
            rest = _x$2;
            break;
          }
          case 43: {
            rest = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
            break;
          }
          default: {
            break _L$2;
          }
        }
      } else {
        break _L$2;
      }
      break _L;
    }
    rest = str;
  }
  let rest$2;
  let _tmp = rest;
  while (true) {
    const rest$3 = _tmp;
    let rest$4;
    _L$2: {
      _L$3: {
        if ((rest$3.end - rest$3.start | 0) >= 1) {
          const _x = rest$3.str.charCodeAt(rest$3.start);
          if (_x === 95) {
            const _x$2 = new _M0TPC16string10StringView(rest$3.str, rest$3.start + 1 | 0, rest$3.end);
            _tmp = _x$2;
            continue;
          } else {
            if (_x === 46) {
              const _x$2 = new _M0TPC16string10StringView(rest$3.str, rest$3.start + 1 | 0, rest$3.end);
              if (!has_dp) {
                has_dp = true;
                d.decimal_point = d.digits_num;
                _tmp = _x$2;
                continue;
              } else {
                const _bind = _M0FPC28internal7strconv11syntax__errGuE();
                if (_bind.$tag === 1) {
                  const _ok = _bind;
                  _ok._0;
                } else {
                  return _bind;
                }
              }
            } else {
              if (_x >= 48 && _x <= 57) {
                const _x$2 = new _M0TPC16string10StringView(rest$3.str, rest$3.start + 1 | 0, rest$3.end);
                has_digits = true;
                if (_x === 48 && d.digits_num === 0) {
                  d.decimal_point = d.decimal_point - 1 | 0;
                  _tmp = _x$2;
                  continue;
                }
                if (d.digits_num < d.digits.length) {
                  const _tmp$2 = d.digits;
                  const _tmp$3 = d.digits_num;
                  if (_tmp$3 >>> 0 < _tmp$2.length) {
                    _tmp$2[_tmp$3] = (_x - 48 | 0) & 255;
                  } else {
                    $oob();
                  }
                  d.digits_num = d.digits_num + 1 | 0;
                } else {
                  if (!has_dp) {
                    d.overflowed = d.overflowed + 1 | 0;
                  }
                  if (_x !== 48) {
                    d.truncated = true;
                  }
                }
                _tmp = _x$2;
                continue;
              } else {
                rest$4 = rest$3;
                break _L$3;
              }
            }
          }
        } else {
          rest$4 = rest$3;
          break _L$3;
        }
        break _L$2;
      }
      rest$2 = rest$4;
      break;
    }
    continue;
  }
  if (has_digits) {
    if (!has_dp) {
      d.decimal_point = d.digits_num;
    }
    let rest$3;
    let rest$4;
    _L$2: {
      _L$3: {
        if ((rest$2.end - rest$2.start | 0) >= 1) {
          const _x = rest$2.str.charCodeAt(rest$2.start);
          switch (_x) {
            case 101: {
              const _x$2 = new _M0TPC16string10StringView(rest$2.str, rest$2.start + 1 | 0, rest$2.end);
              rest$4 = _x$2;
              break _L$3;
            }
            case 69: {
              const _x$3 = new _M0TPC16string10StringView(rest$2.str, rest$2.start + 1 | 0, rest$2.end);
              rest$4 = _x$3;
              break _L$3;
            }
            default: {
              rest$3 = rest$2;
            }
          }
        } else {
          rest$3 = rest$2;
        }
        break _L$2;
      }
      let exp_sign = 1;
      let rest$5;
      if ((rest$4.end - rest$4.start | 0) >= 1) {
        const _x = rest$4.str.charCodeAt(rest$4.start);
        switch (_x) {
          case 43: {
            rest$5 = new _M0TPC16string10StringView(rest$4.str, rest$4.start + 1 | 0, rest$4.end);
            break;
          }
          case 45: {
            const _x$2 = new _M0TPC16string10StringView(rest$4.str, rest$4.start + 1 | 0, rest$4.end);
            exp_sign = -1;
            rest$5 = _x$2;
            break;
          }
          default: {
            rest$5 = rest$4;
          }
        }
      } else {
        rest$5 = rest$4;
      }
      _L$4: {
        _L$5: {
          if ((rest$5.end - rest$5.start | 0) >= 1) {
            const _x = rest$5.str.charCodeAt(rest$5.start);
            if (_x >= 48 && _x <= 57) {
              const effective_dp = d.decimal_point + d.overflowed | 0;
              const exp_limit = exp_sign > 0 ? (effective_dp < 311 ? 311 - effective_dp | 0 : 0) : effective_dp > -331 ? effective_dp + 331 | 0 : 0;
              let exp = 0;
              let rest$6;
              let _tmp$2 = rest$5;
              while (true) {
                const rest$7 = _tmp$2;
                let rest$8;
                _L$6: {
                  if ((rest$7.end - rest$7.start | 0) >= 1) {
                    const _x$2 = rest$7.str.charCodeAt(rest$7.start);
                    if (_x$2 === 95) {
                      const _x$3 = new _M0TPC16string10StringView(rest$7.str, rest$7.start + 1 | 0, rest$7.end);
                      _tmp$2 = _x$3;
                      continue;
                    } else {
                      if (_x$2 >= 48 && _x$2 <= 57) {
                        const _x$3 = new _M0TPC16string10StringView(rest$7.str, rest$7.start + 1 | 0, rest$7.end);
                        if (exp < exp_limit) {
                          exp = (Math.imul(exp, 10) | 0) + (_x$2 - 48 | 0) | 0;
                          if (exp > exp_limit) {
                            exp = exp_limit;
                          }
                        }
                        _tmp$2 = _x$3;
                        continue;
                      } else {
                        rest$8 = rest$7;
                        break _L$6;
                      }
                    }
                  } else {
                    rest$8 = rest$7;
                    break _L$6;
                  }
                }
                rest$6 = rest$8;
                break;
              }
              d.decimal_point = d.decimal_point + (Math.imul(exp_sign, exp) | 0) | 0;
              rest$3 = rest$6;
            } else {
              break _L$5;
            }
          } else {
            break _L$5;
          }
          break _L$4;
        }
        const _bind = _M0FPC28internal7strconv11syntax__errGRPC16string10StringViewE();
        if (_bind.$tag === 1) {
          const _ok = _bind;
          rest$3 = _ok._0;
        } else {
          return _bind;
        }
      }
    }
    if ((rest$3.end - rest$3.start | 0) === 0) {
      _M0MPC28internal7strconv7Decimal4trim(d);
      return new _M0DTPC16result6ResultGRPC28internal7strconv7DecimalRPC15error5ErrorE2Ok(d);
    } else {
      return _M0FPC28internal7strconv11syntax__errGRPC16string10StringViewE();
    }
  } else {
    return _M0FPC28internal7strconv11syntax__errGRPC16string10StringViewE();
  }
}
function _M0FPC28internal7strconv20parse__decimal__priv(str) {
  return _M0FPC28internal7strconv26parse__decimal__from__view(str);
}
function _M0FPC28internal7strconv14assemble__bits(mantissa, exponent, negative) {
  const biased_exp = exponent - _M0FPC28internal7strconv12double__info.bias | 0;
  let bits = BigInt.asUintN(64, mantissa & BigInt.asUintN(64, BigInt.asUintN(64, 1n << BigInt(_M0FPC28internal7strconv12double__info.mantissa_bits & 63)) - 1n));
  const exp_bits = BigInt.asUintN(64, BigInt(biased_exp & ((1 << _M0FPC28internal7strconv12double__info.exponent_bits) - 1 | 0)));
  bits = BigInt.asUintN(64, bits | BigInt.asUintN(64, exp_bits << BigInt(_M0FPC28internal7strconv12double__info.mantissa_bits & 63)));
  if (negative) {
    bits = BigInt.asUintN(64, bits | BigInt.asUintN(64, BigInt.asUintN(64, 1n << BigInt(_M0FPC28internal7strconv12double__info.mantissa_bits & 63)) << BigInt(_M0FPC28internal7strconv12double__info.exponent_bits & 63)));
  }
  return bits;
}
function _M0MPC28internal7strconv7Decimal17should__round__up(self, d) {
  if (d < 0 || d >= self.digits_num) {
    return false;
  }
  let _tmp;
  const _tmp$2 = self.digits;
  if ((d >>> 0 < _tmp$2.length ? _tmp$2[d] : $oob()) === 5) {
    _tmp = (d + 1 | 0) === self.digits_num;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    if (self.truncated) {
      return true;
    }
    let _tmp$3;
    if (d > 0) {
      const _tmp$4 = self.digits;
      const _tmp$5 = d - 1 | 0;
      if (2 === 0) {
        $panic();
      }
      _tmp$3 = ((_tmp$5 >>> 0 < _tmp$4.length ? _tmp$4[_tmp$5] : $oob()) % 2 | 0) !== 0;
    } else {
      _tmp$3 = false;
    }
    return _tmp$3;
  }
  const _tmp$3 = self.digits;
  return (d >>> 0 < _tmp$3.length ? _tmp$3[d] : $oob()) >= 5;
}
function _M0MPC28internal7strconv7Decimal16rounded__integer(self) {
  if (self.decimal_point > 20) {
    return 18446744073709551615n;
  }
  let _tmp = 0n;
  let _tmp$2 = 0;
  while (true) {
    const n = _tmp;
    const i = _tmp$2;
    if (i < self.decimal_point && i < self.digits_num) {
      const _tmp$3 = BigInt.asUintN(64, n * 10n);
      const _tmp$4 = self.digits;
      const _p = i >>> 0 < _tmp$4.length ? _tmp$4[i] : $oob();
      _tmp = BigInt.asUintN(64, _tmp$3 + BigInt.asUintN(64, BigInt(_p)));
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      let n$2;
      let _tmp$3 = n;
      let _tmp$4 = i;
      while (true) {
        const n$3 = _tmp$3;
        const i$2 = _tmp$4;
        if (i$2 < self.decimal_point) {
          _tmp$3 = BigInt.asUintN(64, n$3 * 10n);
          _tmp$4 = i$2 + 1 | 0;
          continue;
        } else {
          n$2 = n$3;
          break;
        }
      }
      return _M0MPC28internal7strconv7Decimal17should__round__up(self, self.decimal_point) ? BigInt.asUintN(64, n$2 + 1n) : n$2;
    }
  }
}
function _M0MPC28internal7strconv7Decimal11new__digits(self, s) {
  const new_digits = (s >>> 0 < _M0FPC28internal7strconv19left__shift__cheats.length ? _M0FPC28internal7strconv19left__shift__cheats[s] : $oob())._0;
  const cheat_num = (s >>> 0 < _M0FPC28internal7strconv19left__shift__cheats.length ? _M0FPC28internal7strconv19left__shift__cheats[s] : $oob())._1;
  const _bind = cheat_num.length;
  let less;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      const code_unit = cheat_num.charCodeAt(i);
      if (i >= self.digits_num) {
        less = true;
        break;
      }
      const d = code_unit - 48 | 0;
      const _tmp$2 = self.digits;
      if ((i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob()) !== d) {
        const _tmp$3 = self.digits;
        less = (i >>> 0 < _tmp$3.length ? _tmp$3[i] : $oob()) < d;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      less = false;
      break;
    }
  }
  return less ? new_digits - 1 | 0 : new_digits;
}
function _M0MPC28internal7strconv7Decimal11left__shift(self, s) {
  const new_digits = _M0MPC28internal7strconv7Decimal11new__digits(self, s);
  let read_index = self.digits_num - 1 | 0;
  let write_index = self.digits_num + new_digits | 0;
  let acc = 0n;
  while (true) {
    if (read_index >= 0) {
      const _tmp = self.digits;
      const _tmp$2 = read_index;
      const _p = _tmp$2 >>> 0 < _tmp.length ? _tmp[_tmp$2] : $oob();
      const d = BigInt.asUintN(64, BigInt(_p));
      acc = BigInt.asUintN(64, acc + BigInt.asUintN(64, d << BigInt(s & 63)));
      if (10n === 0n) {
        $panic();
      }
      const quo = BigInt.asUintN(64, BigInt.asIntN(64, acc) / BigInt.asIntN(64, 10n));
      const rem = Number(BigInt.asIntN(32, BigInt.asUintN(64, acc - BigInt.asUintN(64, quo * 10n)))) | 0;
      write_index = write_index - 1 | 0;
      if (write_index < self.digits.length) {
        const _tmp$3 = self.digits;
        const _tmp$4 = write_index;
        if (_tmp$4 >>> 0 < _tmp$3.length) {
          _tmp$3[_tmp$4] = rem & 255;
        } else {
          $oob();
        }
      } else {
        if (rem !== 0) {
          self.truncated = true;
        }
      }
      acc = quo;
      read_index = read_index - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  while (true) {
    if (BigInt.asIntN(64, acc) > BigInt.asIntN(64, 0n)) {
      if (10n === 0n) {
        $panic();
      }
      const quo = BigInt.asUintN(64, BigInt.asIntN(64, acc) / BigInt.asIntN(64, 10n));
      const rem = Number(BigInt.asIntN(32, BigInt.asUintN(64, acc - BigInt.asUintN(64, 10n * quo)))) | 0;
      write_index = write_index - 1 | 0;
      if (write_index < self.digits.length) {
        const _tmp = self.digits;
        const _tmp$2 = write_index;
        if (_tmp$2 >>> 0 < _tmp.length) {
          _tmp[_tmp$2] = rem & 255;
        } else {
          $oob();
        }
      } else {
        if (rem !== 0) {
          self.truncated = true;
        }
      }
      acc = quo;
      continue;
    } else {
      break;
    }
  }
  self.digits_num = self.digits_num + new_digits | 0;
  if (self.digits_num > self.digits.length) {
    self.digits_num = self.digits.length;
  }
  self.decimal_point = self.decimal_point + new_digits | 0;
  _M0MPC28internal7strconv7Decimal4trim(self);
}
function _M0MPC28internal7strconv7Decimal12right__shift(self, s) {
  let read_index = 0;
  let write_index = 0;
  let acc = 0n;
  while (true) {
    if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, acc) >> BigInt(s & 63))) === BigInt.asUintN(64, 0n)) {
      if (read_index >= self.digits_num) {
        while (true) {
          if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, acc) >> BigInt(s & 63))) === BigInt.asUintN(64, 0n)) {
            acc = BigInt.asUintN(64, acc * 10n);
            read_index = read_index + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        break;
      }
      const _tmp = self.digits;
      const _tmp$2 = read_index;
      const d = _tmp$2 >>> 0 < _tmp.length ? _tmp[_tmp$2] : $oob();
      acc = BigInt.asUintN(64, BigInt.asUintN(64, acc * 10n) + BigInt.asUintN(64, BigInt(d)));
      read_index = read_index + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  self.decimal_point = self.decimal_point - (read_index - 1 | 0) | 0;
  const mask = BigInt.asUintN(64, BigInt.asUintN(64, 1n << BigInt(s & 63)) - 1n);
  while (true) {
    if (read_index < self.digits_num) {
      const out = BigInt.asUintN(64, BigInt.asUintN(64, acc) >> BigInt(s & 63));
      const _tmp = self.digits;
      const _tmp$2 = write_index;
      if (_tmp$2 >>> 0 < _tmp.length) {
        _tmp[_tmp$2] = (Number(BigInt.asIntN(32, out)) | 0) & 255;
      } else {
        $oob();
      }
      write_index = write_index + 1 | 0;
      acc = BigInt.asUintN(64, acc & mask);
      const _tmp$3 = self.digits;
      const _tmp$4 = read_index;
      const d = _tmp$4 >>> 0 < _tmp$3.length ? _tmp$3[_tmp$4] : $oob();
      acc = BigInt.asUintN(64, BigInt.asUintN(64, acc * 10n) + BigInt.asUintN(64, BigInt(d)));
      read_index = read_index + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  while (true) {
    if (BigInt.asUintN(64, acc) > BigInt.asUintN(64, 0n)) {
      const out = BigInt.asUintN(64, BigInt.asUintN(64, acc) >> BigInt(s & 63));
      if (write_index < self.digits.length) {
        const _tmp = self.digits;
        const _tmp$2 = write_index;
        if (_tmp$2 >>> 0 < _tmp.length) {
          _tmp[_tmp$2] = (Number(BigInt.asIntN(32, out)) | 0) & 255;
        } else {
          $oob();
        }
        write_index = write_index + 1 | 0;
      } else {
        if (BigInt.asUintN(64, out) > BigInt.asUintN(64, 0n)) {
          self.truncated = true;
        }
      }
      acc = BigInt.asUintN(64, acc & mask);
      acc = BigInt.asUintN(64, acc * 10n);
      continue;
    } else {
      break;
    }
  }
  self.digits_num = write_index;
  _M0MPC28internal7strconv7Decimal4trim(self);
}
function _M0MPC28internal7strconv7Decimal11shift__priv(self, s) {
  if (self.digits_num === 0) {
    return undefined;
  }
  let s$2 = s;
  if (s$2 > 0) {
    while (true) {
      if (s$2 > 59) {
        _M0MPC28internal7strconv7Decimal11left__shift(self, 59);
        s$2 = s$2 - 59 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPC28internal7strconv7Decimal11left__shift(self, s$2);
  }
  if (s$2 < 0) {
    while (true) {
      if (s$2 < -59) {
        _M0MPC28internal7strconv7Decimal12right__shift(self, 59);
        s$2 = s$2 + 59 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPC28internal7strconv7Decimal12right__shift(self, -s$2 | 0);
    return;
  } else {
    return;
  }
}
function _M0MPC28internal7strconv7Decimal16to__double__priv(self) {
  let exponent = 0;
  let mantissa = 0n;
  const effective_dp = self.decimal_point + self.overflowed | 0;
  if (self.digits_num === 0 || effective_dp < -330) {
    mantissa = 0n;
    exponent = _M0FPC28internal7strconv12double__info.bias;
    const bits = _M0FPC28internal7strconv14assemble__bits(mantissa, exponent, self.negative);
    return new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok($i64_reinterpret_f64(bits));
  }
  if (self.decimal_point > 310) {
    const _bind = _M0FPC28internal7strconv10range__errGuE();
    if (_bind.$tag === 1) {
      const _ok = _bind;
      _ok._0;
    } else {
      return _bind;
    }
  }
  self.decimal_point = self.decimal_point + self.overflowed | 0;
  while (true) {
    if (self.decimal_point > 0) {
      let n;
      if (self.decimal_point >= _M0FPC28internal7strconv6powtab.length) {
        n = 60;
      } else {
        const _p = self.decimal_point;
        n = _p >>> 0 < _M0FPC28internal7strconv6powtab.length ? _M0FPC28internal7strconv6powtab[_p] : $oob();
      }
      _M0MPC28internal7strconv7Decimal11shift__priv(self, -n | 0);
      exponent = exponent + n | 0;
      continue;
    } else {
      break;
    }
  }
  while (true) {
    let _tmp;
    if (self.decimal_point < 0) {
      _tmp = true;
    } else {
      let _tmp$2;
      if (self.decimal_point === 0) {
        const _tmp$3 = self.digits;
        _tmp$2 = (0 >>> 0 < _tmp$3.length ? _tmp$3[0] : $oob()) < 5;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    }
    if (_tmp) {
      let n;
      if ((-self.decimal_point | 0) >= _M0FPC28internal7strconv6powtab.length) {
        n = 60;
      } else {
        const _p = -self.decimal_point | 0;
        n = _p >>> 0 < _M0FPC28internal7strconv6powtab.length ? _M0FPC28internal7strconv6powtab[_p] : $oob();
      }
      _M0MPC28internal7strconv7Decimal11shift__priv(self, n);
      exponent = exponent - n | 0;
      continue;
    } else {
      break;
    }
  }
  exponent = exponent - 1 | 0;
  if (exponent < (_M0FPC28internal7strconv12double__info.bias + 1 | 0)) {
    const n = (_M0FPC28internal7strconv12double__info.bias + 1 | 0) - exponent | 0;
    _M0MPC28internal7strconv7Decimal11shift__priv(self, -n | 0);
    exponent = exponent + n | 0;
  }
  if ((exponent - _M0FPC28internal7strconv12double__info.bias | 0) >= ((1 << _M0FPC28internal7strconv12double__info.exponent_bits) - 1 | 0)) {
    const _bind = _M0FPC28internal7strconv10range__errGuE();
    if (_bind.$tag === 1) {
      const _ok = _bind;
      _ok._0;
    } else {
      return _bind;
    }
  }
  _M0MPC28internal7strconv7Decimal11shift__priv(self, _M0FPC28internal7strconv12double__info.mantissa_bits + 1 | 0);
  mantissa = _M0MPC28internal7strconv7Decimal16rounded__integer(self);
  if (BigInt.asUintN(64, mantissa) === BigInt.asUintN(64, BigInt.asUintN(64, 2n << BigInt(_M0FPC28internal7strconv12double__info.mantissa_bits & 63)))) {
    mantissa = BigInt.asUintN(64, BigInt.asIntN(64, mantissa) >> BigInt(1 & 63));
    exponent = exponent + 1 | 0;
    if ((exponent - _M0FPC28internal7strconv12double__info.bias | 0) >= ((1 << _M0FPC28internal7strconv12double__info.exponent_bits) - 1 | 0)) {
      const _bind = _M0FPC28internal7strconv10range__errGuE();
      if (_bind.$tag === 1) {
        const _ok = _bind;
        _ok._0;
      } else {
        return _bind;
      }
    }
  }
  if (BigInt.asUintN(64, BigInt.asUintN(64, mantissa & BigInt.asUintN(64, 1n << BigInt(_M0FPC28internal7strconv12double__info.mantissa_bits & 63)))) === BigInt.asUintN(64, 0n)) {
    exponent = _M0FPC28internal7strconv12double__info.bias;
  }
  const bits = _M0FPC28internal7strconv14assemble__bits(mantissa, exponent, self.negative);
  return new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok($i64_reinterpret_f64(bits));
}
function _M0FPC28internal7strconv17pow10__fast__path(exponent) {
  const _p = exponent & 31;
  return _p >>> 0 < _M0FPC28internal7strconv5table.length ? _M0FPC28internal7strconv5table[_p] : $oob();
}
function _M0MPC28internal7strconv6Number14is__fast__path(self) {
  return BigInt.asIntN(64, _M0FPC28internal7strconv25min__exponent__fast__path) <= BigInt.asIntN(64, self.exponent) && (BigInt.asIntN(64, self.exponent) <= BigInt.asIntN(64, _M0FPC28internal7strconv36max__exponent__disguised__fast__path) && (BigInt.asUintN(64, self.mantissa) <= BigInt.asUintN(64, _M0FPC28internal7strconv25max__mantissa__fast__path) && !self.many_digits));
}
function _M0MPC28internal7strconv6Number15try__fast__path(self) {
  if (_M0MPC28internal7strconv6Number14is__fast__path(self)) {
    let value;
    if (BigInt.asIntN(64, self.exponent) <= BigInt.asIntN(64, _M0FPC28internal7strconv25max__exponent__fast__path)) {
      const value$2 = $f64_convert_i64_u(BigInt.asUintN(64, self.mantissa));
      value = BigInt.asIntN(64, self.exponent) < BigInt.asIntN(64, 0n) ? value$2 / _M0FPC28internal7strconv17pow10__fast__path(-(Number(BigInt.asIntN(32, self.exponent)) | 0) | 0) : value$2 * _M0FPC28internal7strconv17pow10__fast__path(Number(BigInt.asIntN(32, self.exponent)) | 0);
    } else {
      const shift = BigInt.asUintN(64, self.exponent - _M0FPC28internal7strconv25max__exponent__fast__path);
      const _tmp = self.mantissa;
      const _p = Number(BigInt.asIntN(32, shift)) | 0;
      const _bind = _M0FPC28internal7strconv12checked__mul(_tmp, _p >>> 0 < _M0FPC28internal7strconv10int__pow10.length ? _M0FPC28internal7strconv10int__pow10[_p] : $oob());
      if (_bind === undefined) {
        return _M0DTPC16option6OptionGdE4None__;
      } else {
        const _Some = _bind;
        const _mantissa = _Some;
        if (BigInt.asUintN(64, _mantissa) > BigInt.asUintN(64, _M0FPC28internal7strconv25max__mantissa__fast__path)) {
          return _M0DTPC16option6OptionGdE4None__;
        }
        value = $f64_convert_i64_u(BigInt.asUintN(64, _mantissa)) * _M0FPC28internal7strconv17pow10__fast__path(Number(BigInt.asIntN(32, _M0FPC28internal7strconv25max__exponent__fast__path)) | 0);
      }
    }
    return new _M0DTPC16option6OptionGdE4Some(self.negative ? -value : value);
  } else {
    return _M0DTPC16option6OptionGdE4None__;
  }
}
function _M0FPC28internal7strconv13parse__double(str) {
  if (!((str.end - str.start | 0) === 0)) {
    if (_M0FPC28internal7strconv17check__underscore(str)) {
      const _bind = _M0FPC28internal7strconv13parse__number(str);
      let _bind$2;
      if (_bind.$tag === 1) {
        const _ok = _bind;
        _bind$2 = _ok._0;
      } else {
        return _bind;
      }
      if (_bind$2 === undefined) {
        return _M0FPC28internal7strconv15parse__inf__nan(str);
      } else {
        const _Some = _bind$2;
        const _num = _Some;
        const _bind$3 = _M0MPC28internal7strconv6Number15try__fast__path(_num);
        if (_bind$3.$tag === 1) {
          const _Some$2 = _bind$3;
          const _value = _Some$2._0;
          return new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok(_value);
        } else {
          const fast = _num.many_digits ? _M0FPC16double14not__a__number : _M0FPC28internal7strconv20try__eisel__lemire64(_num.mantissa, _num.exponent, _num.negative);
          if (fast !== fast) {
            const _bind$4 = _M0FPC28internal7strconv20parse__decimal__priv(str);
            let _tmp;
            if (_bind$4.$tag === 1) {
              const _ok = _bind$4;
              _tmp = _ok._0;
            } else {
              return _bind$4;
            }
            return _M0MPC28internal7strconv7Decimal16to__double__priv(_tmp);
          } else {
            return new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok(fast);
          }
        }
      }
    } else {
      return _M0FPC28internal7strconv11syntax__errGdE();
    }
  } else {
    return _M0FPC28internal7strconv11syntax__errGdE();
  }
}
function _M0MPC14json4Json4JsonGdE(value) {
  return _M0IPC16double6DoublePC14json6ToJson8to__json(value);
}
function _M0FPC14json20offset__to__position(input, offset) {
  const _bind = _M0MPC16string10StringView11code__units(input);
  const _bind$2 = _bind.end - _bind.start | 0;
  const _bind$3 = offset < 0 ? 0 : offset > _bind$2 ? _bind$2 : offset;
  const _bind_buf = _bind.buf;
  const _bind_start = _bind.start;
  const _bind_end = _bind$3 + _bind.start | 0;
  const _bind$4 = _bind_end - _bind_start | 0;
  let _tmp = 0;
  let _tmp$2 = 1;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp;
    const line = _tmp$2;
    const column = _tmp$3;
    if (_ < _bind$4) {
      const code_unit = _bind_buf[_bind_start + _ | 0];
      if (code_unit === 10) {
        _tmp = _ + 1 | 0;
        _tmp$2 = line + 1 | 0;
        _tmp$3 = 0;
        continue;
      } else {
        _tmp = _ + 1 | 0;
        _tmp$3 = column + 1 | 0;
        continue;
      }
    } else {
      return new _M0TPC14json8Position(line, column);
    }
  }
}
function _M0MPC14json12ParseContext21invalid__char_2einnerGORPC14json4JsonE(ctx, shift) {
  const offset = ctx.offset + shift | 0;
  return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE3Err(new _M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar(_M0FPC14json20offset__to__position(ctx.input, offset), _M0MPC16option6Option10unwrap__orGcE(_M0MPC16string10StringView9get__char(ctx.input, offset), 65533)));
}
function _M0MPC14json12ParseContext21invalid__char_2einnerGcE(ctx, shift) {
  const offset = ctx.offset + shift | 0;
  return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE3Err(new _M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar(_M0FPC14json20offset__to__position(ctx.input, offset), _M0MPC16option6Option10unwrap__orGcE(_M0MPC16string10StringView9get__char(ctx.input, offset), 65533)));
}
function _M0MPC14json12ParseContext21invalid__char_2einnerGiE(ctx, shift) {
  const offset = ctx.offset + shift | 0;
  return new _M0DTPC16result6ResultGiRPC14json10ParseErrorE3Err(new _M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar(_M0FPC14json20offset__to__position(ctx.input, offset), _M0MPC16option6Option10unwrap__orGcE(_M0MPC16string10StringView9get__char(ctx.input, offset), 65533)));
}
function _M0MPC14json12ParseContext21invalid__char_2einnerGsE(ctx, shift) {
  const offset = ctx.offset + shift | 0;
  return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err(new _M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar(_M0FPC14json20offset__to__position(ctx.input, offset), _M0MPC16option6Option10unwrap__orGcE(_M0MPC16string10StringView9get__char(ctx.input, offset), 65533)));
}
function _M0MPC14json12ParseContext21invalid__char_2einnerGuE(ctx, shift) {
  const offset = ctx.offset + shift | 0;
  return new _M0DTPC16result6ResultGuRPC14json10ParseErrorE3Err(new _M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar(_M0FPC14json20offset__to__position(ctx.input, offset), _M0MPC16option6Option10unwrap__orGcE(_M0MPC16string10StringView9get__char(ctx.input, offset), 65533)));
}
function _M0IPC16double6DoublePC14json6ToJson8to__json(self) {
  if (self !== self) {
    const _p = "NaN";
    return new _M0DTPC14json4Json6String(_p);
  } else {
    if (self > $i64_reinterpret_f64(9218868437227405311n)) {
      const _p = "Infinity";
      return new _M0DTPC14json4Json6String(_p);
    } else {
      if (self < $i64_reinterpret_f64(18442240474082181119n)) {
        const _p = "-Infinity";
        return new _M0DTPC14json4Json6String(_p);
      } else {
        const _p = undefined;
        return new _M0DTPC14json4Json6Number(self, _p);
      }
    }
  }
}
function _M0MPC14json12ParseContext21lex__skip__whitespace(ctx) {
  const end = ctx.end_offset;
  let _tmp;
  let _tmp$2 = ctx.offset;
  _L: while (true) {
    const offset = _tmp$2;
    if (offset >= end) {
      _tmp = offset;
      break;
    }
    _L$2: {
      const _bind = ctx.input;
      const _bind$2 = _bind.str.charCodeAt(_bind.start + offset | 0);
      switch (_bind$2) {
        case 32: {
          break _L$2;
        }
        case 9: {
          break _L$2;
        }
        case 13: {
          break _L$2;
        }
        case 10: {
          break _L$2;
        }
        default: {
          _tmp = offset;
          break _L;
        }
      }
    }
    _tmp$2 = offset + 1 | 0;
    continue;
  }
  ctx.offset = _tmp;
}
function _M0FPC14json12checked__mul(a, b) {
  if (BigInt.asUintN(64, a) === BigInt.asUintN(64, 0n) || BigInt.asUintN(64, b) === BigInt.asUintN(64, 0n)) {
    return _M0FPC14json12checked__mulN6constrS1176;
  }
  if (BigInt.asUintN(64, a) === BigInt.asUintN(64, 1n)) {
    return b;
  }
  if (BigInt.asUintN(64, b) === BigInt.asUintN(64, 1n)) {
    return a;
  }
  if ($i64_clz(b) === 0 || $i64_clz(a) === 0) {
    return undefined;
  }
  if (b === 0n) {
    $panic();
  }
  const quotient = BigInt.asUintN(64, BigInt.asUintN(64, 18446744073709551615n) / BigInt.asUintN(64, b));
  return BigInt.asUintN(64, a) > BigInt.asUintN(64, quotient) ? undefined : BigInt.asUintN(64, a * b);
}
function _M0FPC14json23json__pow10__fast__path(exponent) {
  const _p = exponent & 31;
  return _p >>> 0 < _M0FPC14json12pow10__table.length ? _M0FPC14json12pow10__table[_p] : $oob();
}
function _M0MPC14json14JsonNumberScan17try__fast__double(self) {
  if (BigInt.asUintN(64, self.mantissa) === BigInt.asUintN(64, 0n)) {
    return self.negative ? -0 : 0;
  }
  if (self.many_digits || (BigInt.asIntN(64, self.exponent) < BigInt.asIntN(64, 18446744073709551594n) || (BigInt.asIntN(64, self.exponent) > BigInt.asIntN(64, 37n) || BigInt.asUintN(64, self.mantissa) > BigInt.asUintN(64, 9007199254740992n)))) {
    return _M0FPC16double14not__a__number;
  }
  let value;
  if (BigInt.asIntN(64, self.exponent) <= BigInt.asIntN(64, 22n)) {
    const value$2 = $f64_convert_i64_u(BigInt.asUintN(64, self.mantissa));
    value = BigInt.asIntN(64, self.exponent) < BigInt.asIntN(64, 0n) ? value$2 / _M0FPC14json23json__pow10__fast__path(-(Number(BigInt.asIntN(32, self.exponent)) | 0) | 0) : value$2 * _M0FPC14json23json__pow10__fast__path(Number(BigInt.asIntN(32, self.exponent)) | 0);
  } else {
    const shift = BigInt.asUintN(64, self.exponent - 22n);
    const _tmp = self.mantissa;
    const _p = Number(BigInt.asIntN(32, shift)) | 0;
    const _bind = _M0FPC14json12checked__mul(_tmp, _p >>> 0 < _M0FPC14json17int__pow10__table.length ? _M0FPC14json17int__pow10__table[_p] : $oob());
    if (_bind === undefined) {
      return _M0FPC16double14not__a__number;
    } else {
      const _Some = _bind;
      const _mantissa = _Some;
      if (BigInt.asUintN(64, _mantissa) > BigInt.asUintN(64, 9007199254740992n)) {
        return _M0FPC16double14not__a__number;
      }
      value = $f64_convert_i64_u(BigInt.asUintN(64, _mantissa)) * _M0FPC14json23json__pow10__fast__path(22);
    }
  }
  return self.negative ? -value : value;
}
function _M0MPC14json12ParseContext17lex__integer__end(ctx, start, end) {
  const _bind = ctx.input;
  const negative = _bind.str.charCodeAt(_bind.start + start | 0) === 45;
  const number_start = negative ? start + 1 | 0 : start;
  let _tmp = number_start;
  let _tmp$2 = 0n;
  while (true) {
    const i = _tmp;
    const acc = _tmp$2;
    if (i >= end) {
      const value = negative ? BigInt.asUintN(64, -acc) : acc;
      const _bind$2 = $f64_convert_i64(BigInt.asIntN(64, value));
      const _bind$3 = undefined;
      return new _M0TPC14json11LexedNumber(_bind$3, _bind$2);
    }
    const _bind$2 = ctx.input;
    const digit = BigInt.asUintN(64, BigInt(_bind$2.str.charCodeAt(_bind$2.start + i | 0) - 48 | 0));
    if (10n === 0n) {
      $panic();
    }
    if (BigInt.asIntN(64, acc) > BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, 9007199254740991n - digit)) / BigInt.asIntN(64, 10n)))) {
      const s = _M0MPC16string10StringView12unsafe__view(ctx.input, start, end);
      let _try_err;
      _L: {
        const _bind$3 = _M0FPC28internal7strconv13parse__double(s);
        let value;
        if (_bind$3.$tag === 1) {
          const _ok = _bind$3;
          value = _ok._0;
        } else {
          const _err = _bind$3;
          _try_err = _err._0;
          break _L;
        }
        const _bind$4 = s;
        return new _M0TPC14json11LexedNumber(_bind$4, value);
      }
      let _tmp$3;
      if (negative) {
        const _bind$3 = s;
        _tmp$3 = new _M0TPC14json11LexedNumber(_bind$3, _M0FPC16double13neg__infinity);
      } else {
        const _bind$3 = s;
        _tmp$3 = new _M0TPC14json11LexedNumber(_bind$3, _M0FPC16double8infinity);
      }
      return _tmp$3;
    }
    _tmp = i + 1 | 0;
    _tmp$2 = BigInt.asUintN(64, BigInt.asUintN(64, acc * 10n) + digit);
    continue;
  }
}
function _M0MPC14json12ParseContext18scan__json__number(ctx, start, end) {
  const _bind = ctx.input;
  const negative = _bind.str.charCodeAt(_bind.start + start | 0) === 45;
  let has_decimal = false;
  let has_exponent = false;
  let exponent_negative = false;
  let exponent_part = 0n;
  let fractional_digits = 0;
  let mantissa = 0n;
  let significant_digits = 0;
  let seen_nonzero = false;
  const _bind$2 = negative ? start + 1 | 0 : start;
  let _tmp = _bind$2;
  while (true) {
    const i = _tmp;
    if (i < end) {
      _L: {
        _L$2: {
          const _bind$3 = ctx.input;
          const _bind$4 = _bind$3.str.charCodeAt(_bind$3.start + i | 0);
          if (_bind$4 >= 48 && _bind$4 <= 57) {
            const digit = _bind$4 - 48 | 0;
            if (has_exponent) {
              if (BigInt.asIntN(64, exponent_part) < BigInt.asIntN(64, 100000n)) {
                const next_exponent = BigInt.asUintN(64, BigInt.asUintN(64, exponent_part * 10n) + BigInt.asUintN(64, BigInt(digit)));
                exponent_part = BigInt.asIntN(64, next_exponent) > BigInt.asIntN(64, 100000n) ? 100000n : next_exponent;
              }
            } else {
              if (has_decimal) {
                fractional_digits = fractional_digits + 1 | 0;
              }
              if (digit !== 0 || seen_nonzero) {
                seen_nonzero = true;
                significant_digits = significant_digits + 1 | 0;
                if (significant_digits <= 19) {
                  mantissa = BigInt.asUintN(64, BigInt.asUintN(64, mantissa * 10n) + BigInt.asUintN(64, BigInt(digit >>> 0)));
                }
              }
            }
          } else {
            if (_bind$4 === 46) {
              has_decimal = true;
            } else {
              if (_bind$4 === 101) {
                break _L$2;
              } else {
                if (_bind$4 === 69) {
                  break _L$2;
                }
              }
            }
          }
          break _L;
        }
        has_exponent = true;
        if ((i + 1 | 0) < end) {
          const _bind$3 = ctx.input;
          const next = _bind$3.str.charCodeAt(_bind$3.start + (i + 1 | 0) | 0);
          if (next === 45) {
            exponent_negative = true;
          }
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const exponent_part$2 = exponent_negative ? BigInt.asUintN(64, -exponent_part) : exponent_part;
  return new _M0TPC14json14JsonNumberScan(negative, !has_decimal && !has_exponent, mantissa, BigInt.asUintN(64, exponent_part$2 - BigInt.asUintN(64, BigInt(fractional_digits))), significant_digits > 19);
}
function _M0MPC14json12ParseContext18lex__number__value(ctx, start, end) {
  const scan = _M0MPC14json12ParseContext18scan__json__number(ctx, start, end);
  if (scan.is_integer) {
    if (!scan.many_digits && (BigInt.asUintN(64, scan.exponent) === BigInt.asUintN(64, 0n) && BigInt.asUintN(64, scan.mantissa) <= BigInt.asUintN(64, 9007199254740991n))) {
      const v = $f64_convert_i64(BigInt.asIntN(64, scan.mantissa));
      const value = scan.negative ? -v : v;
      const _bind = undefined;
      return new _M0TPC14json11LexedNumber(_bind, value);
    }
    return _M0MPC14json12ParseContext17lex__integer__end(ctx, start, end);
  }
  const fast = _M0MPC14json14JsonNumberScan17try__fast__double(scan);
  if (!(fast !== fast)) {
    const _bind = undefined;
    return new _M0TPC14json11LexedNumber(_bind, fast);
  }
  if (!scan.many_digits) {
    const fast$2 = _M0FPC28internal7strconv20try__eisel__lemire64(scan.mantissa, scan.exponent, scan.negative);
    if (!(fast$2 !== fast$2)) {
      const _bind = undefined;
      return new _M0TPC14json11LexedNumber(_bind, fast$2);
    }
  }
  const s = _M0MPC16string10StringView12unsafe__view(ctx.input, start, end);
  let _try_err;
  _L: {
    const _bind = _M0FPC28internal7strconv13parse__double(s);
    let d;
    if (_bind.$tag === 1) {
      const _ok = _bind;
      d = _ok._0;
    } else {
      const _err = _bind;
      _try_err = _err._0;
      break _L;
    }
    const _bind$2 = undefined;
    return new _M0TPC14json11LexedNumber(_bind$2, d);
  }
  if (scan.negative) {
    const _bind = s;
    return new _M0TPC14json11LexedNumber(_bind, _M0FPC16double13neg__infinity);
  } else {
    const _bind = s;
    return new _M0TPC14json11LexedNumber(_bind, _M0FPC16double8infinity);
  }
}
function _M0MPC14json12ParseContext16lex__number__end(ctx, start, end) {
  const number = _M0MPC14json12ParseContext18lex__number__value(ctx, start, end);
  if (ctx.preserve_number_repr) {
    const _bind = number.value;
    const _bind$2 = _M0MPC16string10StringView12unsafe__view(ctx.input, start, end);
    return new _M0TPC14json11LexedNumber(_bind$2, _bind);
  } else {
    return number;
  }
}
function _M0MPC14json12ParseContext20reject__char_2einnerGcE(ctx, blame) {
  if (ctx.offset < ctx.end_offset) {
    const _tmp = ctx.offset;
    const _bind = _M0MPC16string10StringView9get__char(ctx.input, ctx.offset);
    let _tmp$2;
    if (_bind === -1) {
      _tmp$2 = 1;
    } else {
      const _Some = _bind;
      const _c = _Some;
      const _p = _c;
      _tmp$2 = _p <= 65535 ? 1 : 2;
    }
    ctx.offset = _tmp + _tmp$2 | 0;
    return _M0MPC14json12ParseContext21invalid__char_2einnerGcE(ctx, blame - ctx.offset | 0);
  } else {
    return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
  }
}
function _M0MPC14json12ParseContext20reject__char_2einnerGiE(ctx, blame) {
  if (ctx.offset < ctx.end_offset) {
    const _tmp = ctx.offset;
    const _bind = _M0MPC16string10StringView9get__char(ctx.input, ctx.offset);
    let _tmp$2;
    if (_bind === -1) {
      _tmp$2 = 1;
    } else {
      const _Some = _bind;
      const _c = _Some;
      const _p = _c;
      _tmp$2 = _p <= 65535 ? 1 : 2;
    }
    ctx.offset = _tmp + _tmp$2 | 0;
    return _M0MPC14json12ParseContext21invalid__char_2einnerGiE(ctx, blame - ctx.offset | 0);
  } else {
    return new _M0DTPC16result6ResultGiRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
  }
}
function _M0MPC14json12ParseContext20reject__char_2einnerGuE(ctx, blame) {
  if (ctx.offset < ctx.end_offset) {
    const _tmp = ctx.offset;
    const _bind = _M0MPC16string10StringView9get__char(ctx.input, ctx.offset);
    let _tmp$2;
    if (_bind === -1) {
      _tmp$2 = 1;
    } else {
      const _Some = _bind;
      const _c = _Some;
      const _p = _c;
      _tmp$2 = _p <= 65535 ? 1 : 2;
    }
    ctx.offset = _tmp + _tmp$2 | 0;
    return _M0MPC14json12ParseContext21invalid__char_2einnerGuE(ctx, blame - ctx.offset | 0);
  } else {
    return new _M0DTPC16result6ResultGuRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
  }
}
function _M0MPC14json12ParseContext12reject__charGcE(ctx, blame$46$opt) {
  let blame;
  if (blame$46$opt === undefined) {
    blame = ctx.offset;
  } else {
    const _Some = blame$46$opt;
    blame = _Some;
  }
  return _M0MPC14json12ParseContext20reject__char_2einnerGcE(ctx, blame);
}
function _M0MPC14json12ParseContext12reject__charGiE(ctx, blame$46$opt) {
  let blame;
  if (blame$46$opt === undefined) {
    blame = ctx.offset;
  } else {
    const _Some = blame$46$opt;
    blame = _Some;
  }
  return _M0MPC14json12ParseContext20reject__char_2einnerGiE(ctx, blame);
}
function _M0MPC14json12ParseContext16lex__hex__digits(ctx, n) {
  let _tmp;
  let _tmp$2 = 0;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$2;
    const r = _tmp$3;
    if (_ < n) {
      if (ctx.offset < ctx.end_offset) {
        const _bind = ctx.input;
        const unit = _bind.str.charCodeAt(_bind.start + ctx.offset | 0);
        let d;
        if (unit >= 48 && unit <= 57) {
          d = unit - 48 | 0;
        } else {
          if (unit >= 65 && unit <= 70) {
            d = (unit - 65 | 0) + 10 | 0;
          } else {
            if (unit >= 97 && unit <= 102) {
              d = (unit - 97 | 0) + 10 | 0;
            } else {
              const _bind$2 = _M0MPC14json12ParseContext12reject__charGiE(ctx, undefined);
              if (_bind$2.$tag === 1) {
                const _ok = _bind$2;
                d = _ok._0;
              } else {
                return _bind$2;
              }
            }
          }
        }
        ctx.offset = ctx.offset + 1 | 0;
        _tmp$2 = _ + 1 | 0;
        _tmp$3 = r << 4 | d;
        continue;
      } else {
        return new _M0DTPC16result6ResultGiRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
      }
    } else {
      _tmp = r;
      break;
    }
  }
  return new _M0DTPC16result6ResultGiRPC14json10ParseErrorE2Ok(_tmp);
}
function _M0MPC14json12ParseContext19unpaired__surrogateGcE(ctx, escape_start) {
  return _M0MPC14json12ParseContext21invalid__char_2einnerGcE(ctx, escape_start - ctx.offset | 0);
}
function _M0MPC14json12ParseContext20lex__unicode__escape(ctx) {
  const escape_start = ctx.offset - 2 | 0;
  const _bind = _M0MPC14json12ParseContext16lex__hex__digits(ctx, 4);
  let first;
  if (_bind.$tag === 1) {
    const _ok = _bind;
    first = _ok._0;
  } else {
    return _bind;
  }
  if (first >= 55296 && first <= 56319) {
    _L: {
      const _bind$2 = _M0MPC16string10StringView3get(ctx.input, ctx.offset);
      if (_bind$2 === -1) {
        break _L;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x === 92) {
          const _scanner_data_462 = ctx.input;
          const _scanner_data_start_463 = _scanner_data_462.start;
          const _scan_cursor_468 = ctx.offset;
          if (_scan_cursor_468 >>> 0 > (_scanner_data_462.end - _scanner_data_462.start | 0) >>> 0) {
            $panic("lexscan: cursor is out of range");
          }
          let _cursor_459 = _scanner_data_start_463 + _scan_cursor_468 | 0;
          const _input_end_461 = _scanner_data_start_463 + (_scanner_data_462.end - _scanner_data_462.start | 0) | 0;
          const _start_460 = _cursor_459;
          let _accept_state_464 = -1;
          let _match_end_465 = -1;
          let _labelled_block_result;
          _L$2: {
            if (_cursor_459 < _input_end_461) {
              const _next_char_467 = _scanner_data_462.str.charCodeAt(_cursor_459);
              _cursor_459 = _cursor_459 + 1 | 0;
              if (_next_char_467 < 93) {
                if (_next_char_467 < 92) {
                  _labelled_block_result = undefined;
                  break _L$2;
                } else {
                  if (_cursor_459 < _input_end_461) {
                    if (_scanner_data_462.str.charCodeAt(_cursor_459) === 117) {
                      _cursor_459 = _cursor_459 + 1 | 0;
                      _accept_state_464 = 1;
                      _match_end_465 = _cursor_459;
                      _labelled_block_result = undefined;
                      break _L$2;
                    } else {
                      _labelled_block_result = undefined;
                      break _L$2;
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                }
              } else {
                if (_next_char_467 > 56319) {
                  if (_next_char_467 < 57344) {
                    _accept_state_464 = 0;
                    _match_end_465 = _cursor_459;
                    _labelled_block_result = undefined;
                    break _L$2;
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            } else {
              _labelled_block_result = undefined;
              break _L$2;
            }
          }
          const _bind$3 = _accept_state_464;
          switch (_bind$3) {
            case 1: {
              const _p = _match_end_465 - _scanner_data_start_463 | 0;
              ctx.offset = _p;
              break;
            }
            case 0: {
              $panic("lexscan: cursor is inside a surrogate pair");
              break;
            }
            default: {
              const _p$2 = _start_460 - _scanner_data_start_463 | 0;
              ctx.offset = _p$2;
              ctx.offset = ctx.offset + 1 | 0;
              const _bind$4 = _M0MPC14json12ParseContext20reject__char_2einnerGuE(ctx, escape_start);
              if (_bind$4.$tag === 1) {
                const _ok = _bind$4;
                _ok._0;
              } else {
                return _bind$4;
              }
            }
          }
          const _bind$5 = _M0MPC14json12ParseContext16lex__hex__digits(ctx, 4);
          let second;
          if (_bind$5.$tag === 1) {
            const _ok = _bind$5;
            second = _ok._0;
          } else {
            return _bind$5;
          }
          return second >= 56320 && second <= 57343 ? new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(((first << 10) + second | 0) - 56613888 | 0) : _M0MPC14json12ParseContext19unpaired__surrogateGcE(ctx, escape_start);
        } else {
          break _L;
        }
      }
    }
    return _M0MPC14json12ParseContext20reject__char_2einnerGcE(ctx, escape_start);
  } else {
    return first >= 56320 && first <= 57343 ? _M0MPC14json12ParseContext19unpaired__surrogateGcE(ctx, escape_start) : new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(first);
  }
}
function _M0MPC14json12ParseContext11lex__escape(ctx) {
  const i = ctx.offset;
  if (i < ctx.end_offset) {
    const _bind = ctx.input;
    const escape = _bind.str.charCodeAt(_bind.start + i | 0);
    ctx.offset = i + 1 | 0;
    _L: {
      switch (escape) {
        case 98: {
          return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(8);
        }
        case 102: {
          return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(12);
        }
        case 110: {
          return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(10);
        }
        case 114: {
          return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(13);
        }
        case 116: {
          return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(9);
        }
        case 34: {
          break _L;
        }
        case 92: {
          break _L;
        }
        case 47: {
          break _L;
        }
        case 117: {
          return _M0MPC14json12ParseContext20lex__unicode__escape(ctx);
        }
        default: {
          ctx.offset = i;
          return _M0MPC14json12ParseContext12reject__charGcE(ctx, undefined);
        }
      }
    }
    return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(escape);
  } else {
    return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
  }
}
function _M0MPC14json12ParseContext17lex__string__slow(ctx, run_start) {
  const end = ctx.end_offset;
  const _p = end - run_start | 0;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(_p < 32 ? _p : 32);
  const _p$2 = ctx.input;
  const base = _p$2.start;
  const _p$3 = ctx.input;
  const input = _p$3.str;
  let _tmp = ctx.offset;
  let _tmp$2 = run_start;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp;
    const start = _tmp$2;
    if (i < end) {
      const unit = input.charCodeAt(base + i | 0);
      if (unit <= 92) {
        if (unit < 32) {
          ctx.offset = i + 1 | 0;
          const _bind = _M0MPC14json12ParseContext21invalid__char_2einnerGuE(ctx, -1);
          if (_bind.$tag === 1) {
            const _ok = _bind;
            _ok._0;
          } else {
            return _bind;
          }
        }
        if (unit === 34 || unit === 92) {
          if (start < i) {
            _M0IPB13StringBuilderPB6Logger11write__view(buf, new _M0TPC16string10StringView(input, base + start | 0, base + i | 0));
          }
          if (unit === 34) {
            ctx.offset = i + 1 | 0;
            break;
          }
          ctx.offset = i + 1 | 0;
          const _bind = _M0MPC14json12ParseContext11lex__escape(ctx);
          let _tmp$4;
          if (_bind.$tag === 1) {
            const _ok = _bind;
            _tmp$4 = _ok._0;
          } else {
            return _bind;
          }
          _M0IPB13StringBuilderPB6Logger11write__char(buf, _tmp$4);
          _tmp = ctx.offset;
          _tmp$2 = ctx.offset;
          _tmp$3 = ctx.offset + 32 | 0;
          continue;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
    }
  }
  return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok(buf.val);
}
function _M0MPC14json12ParseContext11lex__string(ctx) {
  const string_start = ctx.offset;
  const end = ctx.end_offset;
  let _tmp = string_start;
  while (true) {
    const i = _tmp;
    if (i < end) {
      const _bind = ctx.input;
      const c = _bind.str.charCodeAt(_bind.start + i | 0);
      if (c === 34) {
        ctx.offset = i + 1 | 0;
        const _p = ctx.input;
        const base = _p.start;
        const _p$2 = ctx.input;
        return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok(_p$2.str.substring(base + string_start | 0, base + i | 0));
      } else {
        if (c === 92) {
          ctx.offset = i;
          const _bind$2 = _M0MPC14json12ParseContext17lex__string__slow(ctx, string_start);
          let _tmp$2;
          if (_bind$2.$tag === 1) {
            const _ok = _bind$2;
            _tmp$2 = _ok._0;
          } else {
            return _bind$2;
          }
          return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok(_tmp$2);
        } else {
          if (c < 32) {
            ctx.offset = i + 1 | 0;
            const _bind$2 = _M0MPC14json12ParseContext21invalid__char_2einnerGuE(ctx, -1);
            if (_bind$2.$tag === 1) {
              const _ok = _bind$2;
              _ok._0;
            } else {
              return _bind$2;
            }
          }
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
}
function _M0MPC14json12ParseContext16unexpected__charGORPC14json4JsonE(ctx) {
  if (ctx.offset < ctx.end_offset) {
    return _M0MPC14json12ParseContext21invalid__char_2einnerGORPC14json4JsonE(ctx, 0);
  } else {
    return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
  }
}
function _M0MPC14json12ParseContext16unexpected__charGsE(ctx) {
  if (ctx.offset < ctx.end_offset) {
    return _M0MPC14json12ParseContext21invalid__char_2einnerGsE(ctx, 0);
  } else {
    return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
  }
}
function _M0MPC14json12ParseContext16unexpected__charGuE(ctx) {
  if (ctx.offset < ctx.end_offset) {
    return _M0MPC14json12ParseContext21invalid__char_2einnerGuE(ctx, 0);
  } else {
    return new _M0DTPC16result6ResultGuRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
  }
}
function _M0MPC14json12ParseContext17unexpected__tokenGORPC14json4JsonE(ctx) {
  _M0MPC14json12ParseContext21lex__skip__whitespace(ctx);
  return _M0MPC14json12ParseContext16unexpected__charGORPC14json4JsonE(ctx);
}
function _M0MPC14json12ParseContext17unexpected__tokenGsE(ctx) {
  _M0MPC14json12ParseContext21lex__skip__whitespace(ctx);
  return _M0MPC14json12ParseContext16unexpected__charGsE(ctx);
}
function _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx) {
  _M0MPC14json12ParseContext21lex__skip__whitespace(ctx);
  return _M0MPC14json12ParseContext16unexpected__charGuE(ctx);
}
function _M0MPC14json12ParseContext10lex__value(ctx) {
  const _scanner_data_281 = ctx.input;
  const _scanner_data_start_282 = _scanner_data_281.start;
  const _scan_cursor_316 = ctx.offset;
  if (_scan_cursor_316 >>> 0 > (_scanner_data_281.end - _scanner_data_281.start | 0) >>> 0) {
    $panic("lexscan: cursor is out of range");
  }
  let _cursor_278 = _scanner_data_start_282 + _scan_cursor_316 | 0;
  const _input_end_280 = _scanner_data_start_282 + (_scanner_data_281.end - _scanner_data_281.start | 0) | 0;
  const _start_279 = _cursor_278;
  let _accept_state_283 = -1;
  let _match_end_284 = -1;
  let _match_tag_saver_0_285 = -1;
  let _tag_0_298 = -1;
  let _labelled_block_result;
  _L: {
    let _labelled_block_result$2;
    _L$2: {
      let _labelled_block_result$3;
      _L$3: {
        let _labelled_block_result$4;
        _L$4: {
          let _labelled_block_result$5;
          _L$5: {
            let _labelled_block_result$6;
            _L$6: {
              let _labelled_block_result$7;
              _L$7: {
                let _labelled_block_result$8;
                _L$8: {
                  let _labelled_block_result$9;
                  _L$9: {
                    let _labelled_block_result$10;
                    _L$10: {
                      let _labelled_block_result$11;
                      _L$11: {
                        let _labelled_block_result$12;
                        _L$12: {
                          _tag_0_298 = _cursor_278;
                          if (_cursor_278 < _input_end_280) {
                            let _labelled_block_result$13;
                            _L$13: {
                              const _next_char_302 = _scanner_data_281.str.charCodeAt(_cursor_278);
                              _cursor_278 = _cursor_278 + 1 | 0;
                              if (_next_char_302 < 58) {
                                if (_next_char_302 < 33) {
                                  if (_next_char_302 < 13) {
                                    if (_next_char_302 >= 9 && _next_char_302 <= 10) {
                                      _labelled_block_result$13 = undefined;
                                      break _L$13;
                                    } else {
                                      _labelled_block_result = undefined;
                                      break _L;
                                    }
                                  } else {
                                    if (_next_char_302 > 13) {
                                      if (_next_char_302 < 32) {
                                        _labelled_block_result = undefined;
                                        break _L;
                                      } else {
                                        _labelled_block_result$13 = undefined;
                                        break _L$13;
                                      }
                                    } else {
                                      _labelled_block_result$13 = undefined;
                                      break _L$13;
                                    }
                                  }
                                } else {
                                  if (_next_char_302 > 33) {
                                    if (_next_char_302 < 46) {
                                      if (_next_char_302 < 35) {
                                        _labelled_block_result$10 = undefined;
                                        break _L$10;
                                      } else {
                                        if (_next_char_302 > 44) {
                                          _labelled_block_result$12 = undefined;
                                          break _L$12;
                                        } else {
                                          _labelled_block_result = undefined;
                                          break _L;
                                        }
                                      }
                                    } else {
                                      if (_next_char_302 > 47) {
                                        if (_next_char_302 < 49) {
                                          _labelled_block_result$9 = undefined;
                                          break _L$9;
                                        } else {
                                          _labelled_block_result$11 = undefined;
                                          break _L$11;
                                        }
                                      } else {
                                        _labelled_block_result = undefined;
                                        break _L;
                                      }
                                    }
                                  } else {
                                    _labelled_block_result = undefined;
                                    break _L;
                                  }
                                }
                              } else {
                                if (_next_char_302 > 90) {
                                  if (_next_char_302 < 116) {
                                    if (_next_char_302 < 103) {
                                      if (_next_char_302 < 92) {
                                        _labelled_block_result$3 = undefined;
                                        break _L$3;
                                      } else {
                                        if (_next_char_302 > 101) {
                                          _labelled_block_result$2 = undefined;
                                          break _L$2;
                                        } else {
                                          _labelled_block_result = undefined;
                                          break _L;
                                        }
                                      }
                                    } else {
                                      if (_next_char_302 > 109) {
                                        if (_next_char_302 < 111) {
                                          _labelled_block_result$4 = undefined;
                                          break _L$4;
                                        } else {
                                          _labelled_block_result = undefined;
                                          break _L;
                                        }
                                      } else {
                                        _labelled_block_result = undefined;
                                        break _L;
                                      }
                                    }
                                  } else {
                                    if (_next_char_302 > 116) {
                                      if (_next_char_302 < 124) {
                                        if (_next_char_302 < 123) {
                                          _labelled_block_result = undefined;
                                          break _L;
                                        } else {
                                          _labelled_block_result$3 = undefined;
                                          break _L$3;
                                        }
                                      } else {
                                        if (_next_char_302 > 56319) {
                                          if (_next_char_302 < 57344) {
                                            _accept_state_283 = 0;
                                            _match_end_284 = _cursor_278;
                                            _labelled_block_result = undefined;
                                            break _L;
                                          } else {
                                            _labelled_block_result = undefined;
                                            break _L;
                                          }
                                        } else {
                                          _labelled_block_result = undefined;
                                          break _L;
                                        }
                                      }
                                    } else {
                                      _labelled_block_result$7 = undefined;
                                      break _L$7;
                                    }
                                  }
                                } else {
                                  _labelled_block_result = undefined;
                                  break _L;
                                }
                              }
                            }
                            while (true) {
                              _tag_0_298 = _cursor_278;
                              if (_cursor_278 < _input_end_280) {
                                let _labelled_block_result$14;
                                _L$14: {
                                  const _next_char_300 = _scanner_data_281.str.charCodeAt(_cursor_278);
                                  _cursor_278 = _cursor_278 + 1 | 0;
                                  if (_next_char_300 < 49) {
                                    if (_next_char_300 < 33) {
                                      if (_next_char_300 < 13) {
                                        if (_next_char_300 >= 9 && _next_char_300 <= 10) {
                                          _labelled_block_result$14 = undefined;
                                          break _L$14;
                                        } else {
                                          _labelled_block_result = undefined;
                                          break _L;
                                        }
                                      } else {
                                        if (_next_char_300 > 13) {
                                          if (_next_char_300 < 32) {
                                            _labelled_block_result = undefined;
                                            break _L;
                                          } else {
                                            _labelled_block_result$14 = undefined;
                                            break _L$14;
                                          }
                                        } else {
                                          _labelled_block_result$14 = undefined;
                                          break _L$14;
                                        }
                                      }
                                    } else {
                                      if (_next_char_300 > 33) {
                                        if (_next_char_300 < 45) {
                                          if (_next_char_300 < 35) {
                                            _labelled_block_result$10 = undefined;
                                            break _L$10;
                                          } else {
                                            _labelled_block_result = undefined;
                                            break _L;
                                          }
                                        } else {
                                          if (_next_char_300 > 45) {
                                            if (_next_char_300 < 48) {
                                              _labelled_block_result = undefined;
                                              break _L;
                                            } else {
                                              _labelled_block_result$9 = undefined;
                                              break _L$9;
                                            }
                                          } else {
                                            _labelled_block_result$12 = undefined;
                                            break _L$12;
                                          }
                                        }
                                      } else {
                                        _labelled_block_result = undefined;
                                        break _L;
                                      }
                                    }
                                  } else {
                                    if (_next_char_300 > 57) {
                                      if (_next_char_300 < 110) {
                                        if (_next_char_300 < 92) {
                                          if (_next_char_300 < 91) {
                                            _labelled_block_result = undefined;
                                            break _L;
                                          } else {
                                            _labelled_block_result$3 = undefined;
                                            break _L$3;
                                          }
                                        } else {
                                          if (_next_char_300 > 101) {
                                            if (_next_char_300 < 103) {
                                              _labelled_block_result$2 = undefined;
                                              break _L$2;
                                            } else {
                                              _labelled_block_result = undefined;
                                              break _L;
                                            }
                                          } else {
                                            _labelled_block_result = undefined;
                                            break _L;
                                          }
                                        }
                                      } else {
                                        if (_next_char_300 > 110) {
                                          if (_next_char_300 < 117) {
                                            if (_next_char_300 < 116) {
                                              _labelled_block_result = undefined;
                                              break _L;
                                            } else {
                                              _labelled_block_result$7 = undefined;
                                              break _L$7;
                                            }
                                          } else {
                                            if (_next_char_300 > 122) {
                                              if (_next_char_300 < 124) {
                                                _labelled_block_result$3 = undefined;
                                                break _L$3;
                                              } else {
                                                _labelled_block_result = undefined;
                                                break _L;
                                              }
                                            } else {
                                              _labelled_block_result = undefined;
                                              break _L;
                                            }
                                          }
                                        } else {
                                          _labelled_block_result$4 = undefined;
                                          break _L$4;
                                        }
                                      }
                                    } else {
                                      _labelled_block_result$11 = undefined;
                                      break _L$11;
                                    }
                                  }
                                }
                                continue;
                              } else {
                                _labelled_block_result = undefined;
                                break _L;
                              }
                            }
                          } else {
                            _labelled_block_result = undefined;
                            break _L;
                          }
                        }
                        _accept_state_283 = 1;
                        _match_end_284 = _cursor_278;
                        if (_cursor_278 < _input_end_280) {
                          const _next_char_304 = _scanner_data_281.str.charCodeAt(_cursor_278);
                          _cursor_278 = _cursor_278 + 1 | 0;
                          if (_next_char_304 < 49) {
                            if (_next_char_304 < 48) {
                              _labelled_block_result = undefined;
                              break _L;
                            } else {
                              _labelled_block_result$9 = undefined;
                              break _L$9;
                            }
                          } else {
                            if (_next_char_304 > 57) {
                              _labelled_block_result = undefined;
                              break _L;
                            } else {
                              _labelled_block_result$11 = undefined;
                              break _L$11;
                            }
                          }
                        } else {
                          _labelled_block_result = undefined;
                          break _L;
                        }
                      }
                      while (true) {
                        _match_tag_saver_0_285 = _tag_0_298;
                        _accept_state_283 = 2;
                        _match_end_284 = _cursor_278;
                        if (_cursor_278 < _input_end_280) {
                          const _next_char_306 = _scanner_data_281.str.charCodeAt(_cursor_278);
                          _cursor_278 = _cursor_278 + 1 | 0;
                          if (_next_char_306 < 58) {
                            if (_next_char_306 < 47) {
                              if (_next_char_306 < 46) {
                                _labelled_block_result = undefined;
                                break _L;
                              } else {
                                _labelled_block_result$8 = undefined;
                                break _L$8;
                              }
                            } else {
                              if (_next_char_306 > 47) {
                                continue;
                              } else {
                                _labelled_block_result = undefined;
                                break _L;
                              }
                            }
                          } else {
                            if (_next_char_306 > 68) {
                              if (_next_char_306 < 101) {
                                if (_next_char_306 < 70) {
                                  _labelled_block_result$6 = undefined;
                                  break _L$6;
                                } else {
                                  _labelled_block_result = undefined;
                                  break _L;
                                }
                              } else {
                                if (_next_char_306 > 101) {
                                  _labelled_block_result = undefined;
                                  break _L;
                                } else {
                                  _labelled_block_result$6 = undefined;
                                  break _L$6;
                                }
                              }
                            } else {
                              _labelled_block_result = undefined;
                              break _L;
                            }
                          }
                        } else {
                          _labelled_block_result = undefined;
                          break _L;
                        }
                      }
                    }
                    _accept_state_283 = 3;
                    _match_end_284 = _cursor_278;
                    _labelled_block_result = undefined;
                    break _L;
                  }
                  _match_tag_saver_0_285 = _tag_0_298;
                  _accept_state_283 = 2;
                  _match_end_284 = _cursor_278;
                  if (_cursor_278 < _input_end_280) {
                    const _next_char_307 = _scanner_data_281.str.charCodeAt(_cursor_278);
                    _cursor_278 = _cursor_278 + 1 | 0;
                    if (_next_char_307 < 69) {
                      if (_next_char_307 === 46) {
                        _labelled_block_result$8 = undefined;
                        break _L$8;
                      } else {
                        _labelled_block_result = undefined;
                        break _L;
                      }
                    } else {
                      if (_next_char_307 > 69) {
                        if (_next_char_307 === 101) {
                          _labelled_block_result$6 = undefined;
                          break _L$6;
                        } else {
                          _labelled_block_result = undefined;
                          break _L;
                        }
                      } else {
                        _labelled_block_result$6 = undefined;
                        break _L$6;
                      }
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                }
                _accept_state_283 = 4;
                _match_end_284 = _cursor_278;
                if (_cursor_278 < _input_end_280) {
                  const _next_char_310 = _scanner_data_281.str.charCodeAt(_cursor_278);
                  _cursor_278 = _cursor_278 + 1 | 0;
                  if (_next_char_310 >= 48 && _next_char_310 <= 57) {
                    while (true) {
                      _match_tag_saver_0_285 = _tag_0_298;
                      _accept_state_283 = 2;
                      _match_end_284 = _cursor_278;
                      if (_cursor_278 < _input_end_280) {
                        const _next_char_309 = _scanner_data_281.str.charCodeAt(_cursor_278);
                        _cursor_278 = _cursor_278 + 1 | 0;
                        if (_next_char_309 < 69) {
                          if (_next_char_309 >= 48 && _next_char_309 <= 57) {
                            continue;
                          } else {
                            _labelled_block_result = undefined;
                            break _L;
                          }
                        } else {
                          if (_next_char_309 > 69) {
                            if (_next_char_309 === 101) {
                              _labelled_block_result$6 = undefined;
                              break _L$6;
                            } else {
                              _labelled_block_result = undefined;
                              break _L;
                            }
                          } else {
                            _labelled_block_result$6 = undefined;
                            break _L$6;
                          }
                        }
                      } else {
                        _labelled_block_result = undefined;
                        break _L;
                      }
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              }
              _accept_state_283 = 5;
              _match_end_284 = _cursor_278;
              if (_cursor_278 < _input_end_280) {
                if (_scanner_data_281.str.charCodeAt(_cursor_278) === 114) {
                  _cursor_278 = _cursor_278 + 1 | 0;
                  _accept_state_283 = 5;
                  _match_end_284 = _cursor_278;
                  if (_cursor_278 < _input_end_280) {
                    if (_scanner_data_281.str.charCodeAt(_cursor_278) === 117) {
                      _cursor_278 = _cursor_278 + 1 | 0;
                      _accept_state_283 = 5;
                      _match_end_284 = _cursor_278;
                      if (_cursor_278 < _input_end_280) {
                        if (_scanner_data_281.str.charCodeAt(_cursor_278) === 101) {
                          _cursor_278 = _cursor_278 + 1 | 0;
                          _accept_state_283 = 6;
                          _match_end_284 = _cursor_278;
                          _labelled_block_result = undefined;
                          break _L;
                        } else {
                          _labelled_block_result = undefined;
                          break _L;
                        }
                      } else {
                        _labelled_block_result = undefined;
                        break _L;
                      }
                    } else {
                      _labelled_block_result = undefined;
                      break _L;
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              } else {
                _labelled_block_result = undefined;
                break _L;
              }
            }
            _accept_state_283 = 7;
            _match_end_284 = _cursor_278;
            if (_cursor_278 < _input_end_280) {
              let _labelled_block_result$7;
              _L$7: {
                const _next_char_312 = _scanner_data_281.str.charCodeAt(_cursor_278);
                _cursor_278 = _cursor_278 + 1 | 0;
                if (_next_char_312 < 45) {
                  if (_next_char_312 === 43) {
                    _labelled_block_result$7 = undefined;
                    break _L$7;
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                } else {
                  if (_next_char_312 > 45) {
                    if (_next_char_312 >= 48 && _next_char_312 <= 57) {
                      _labelled_block_result$5 = undefined;
                      break _L$5;
                    } else {
                      _labelled_block_result = undefined;
                      break _L;
                    }
                  } else {
                    _labelled_block_result$7 = undefined;
                    break _L$7;
                  }
                }
              }
              _accept_state_283 = 7;
              _match_end_284 = _cursor_278;
              if (_cursor_278 < _input_end_280) {
                const _next_char_311 = _scanner_data_281.str.charCodeAt(_cursor_278);
                _cursor_278 = _cursor_278 + 1 | 0;
                if (_next_char_311 >= 48 && _next_char_311 <= 57) {
                  _labelled_block_result$5 = undefined;
                  break _L$5;
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              } else {
                _labelled_block_result = undefined;
                break _L;
              }
            } else {
              _labelled_block_result = undefined;
              break _L;
            }
          }
          while (true) {
            _match_tag_saver_0_285 = _tag_0_298;
            _accept_state_283 = 2;
            _match_end_284 = _cursor_278;
            if (_cursor_278 < _input_end_280) {
              const _next_char_315 = _scanner_data_281.str.charCodeAt(_cursor_278);
              _cursor_278 = _cursor_278 + 1 | 0;
              if (_next_char_315 >= 48 && _next_char_315 <= 57) {
                continue;
              } else {
                _labelled_block_result = undefined;
                break _L;
              }
            } else {
              _labelled_block_result = undefined;
              break _L;
            }
          }
        }
        _accept_state_283 = 5;
        _match_end_284 = _cursor_278;
        if (_cursor_278 < _input_end_280) {
          if (_scanner_data_281.str.charCodeAt(_cursor_278) === 117) {
            _cursor_278 = _cursor_278 + 1 | 0;
            _accept_state_283 = 5;
            _match_end_284 = _cursor_278;
            if (_cursor_278 < _input_end_280) {
              if (_scanner_data_281.str.charCodeAt(_cursor_278) === 108) {
                _cursor_278 = _cursor_278 + 1 | 0;
                _accept_state_283 = 5;
                _match_end_284 = _cursor_278;
                if (_cursor_278 < _input_end_280) {
                  if (_scanner_data_281.str.charCodeAt(_cursor_278) === 108) {
                    _cursor_278 = _cursor_278 + 1 | 0;
                    _accept_state_283 = 8;
                    _match_end_284 = _cursor_278;
                    _labelled_block_result = undefined;
                    break _L;
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              } else {
                _labelled_block_result = undefined;
                break _L;
              }
            } else {
              _labelled_block_result = undefined;
              break _L;
            }
          } else {
            _labelled_block_result = undefined;
            break _L;
          }
        } else {
          _labelled_block_result = undefined;
          break _L;
        }
      }
      _accept_state_283 = 9;
      _match_end_284 = _cursor_278;
      _labelled_block_result = undefined;
      break _L;
    }
    _accept_state_283 = 5;
    _match_end_284 = _cursor_278;
    if (_cursor_278 < _input_end_280) {
      if (_scanner_data_281.str.charCodeAt(_cursor_278) === 97) {
        _cursor_278 = _cursor_278 + 1 | 0;
        _accept_state_283 = 5;
        _match_end_284 = _cursor_278;
        if (_cursor_278 < _input_end_280) {
          if (_scanner_data_281.str.charCodeAt(_cursor_278) === 108) {
            _cursor_278 = _cursor_278 + 1 | 0;
            _accept_state_283 = 5;
            _match_end_284 = _cursor_278;
            if (_cursor_278 < _input_end_280) {
              if (_scanner_data_281.str.charCodeAt(_cursor_278) === 115) {
                _cursor_278 = _cursor_278 + 1 | 0;
                _accept_state_283 = 5;
                _match_end_284 = _cursor_278;
                if (_cursor_278 < _input_end_280) {
                  if (_scanner_data_281.str.charCodeAt(_cursor_278) === 101) {
                    _cursor_278 = _cursor_278 + 1 | 0;
                    _accept_state_283 = 10;
                    _match_end_284 = _cursor_278;
                    _labelled_block_result = undefined;
                    break _L;
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              } else {
                _labelled_block_result = undefined;
                break _L;
              }
            } else {
              _labelled_block_result = undefined;
              break _L;
            }
          } else {
            _labelled_block_result = undefined;
            break _L;
          }
        } else {
          _labelled_block_result = undefined;
          break _L;
        }
      } else {
        _labelled_block_result = undefined;
        break _L;
      }
    } else {
      _labelled_block_result = undefined;
      break _L;
    }
  }
  const _bind = _accept_state_283;
  switch (_bind) {
    case 9: {
      const _p = _match_end_284 - _scanner_data_start_282 | 0;
      ctx.offset = _p;
      return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(undefined);
    }
    case 3: {
      const _p$2 = _match_end_284 - _scanner_data_start_282 | 0;
      ctx.offset = _p$2;
      const _bind$2 = _M0MPC14json12ParseContext11lex__string(ctx);
      let _p$3;
      if (_bind$2.$tag === 1) {
        const _ok = _bind$2;
        _p$3 = _ok._0;
      } else {
        return _bind$2;
      }
      return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(new _M0DTPC14json4Json6String(_p$3));
    }
    case 2: {
      const num_start = _match_tag_saver_0_285;
      const num_end = _match_end_284;
      const _p$4 = _match_end_284 - _scanner_data_start_282 | 0;
      ctx.offset = _p$4;
      const num_end$2 = ctx.offset;
      const _bind$3 = _M0MPC14json12ParseContext16lex__number__end(ctx, num_end$2 - (num_end - num_start | 0) | 0, num_end$2);
      const _n = _bind$3.value;
      const _repr = _bind$3.repr;
      const repr = _M0MPC16option6Option3mapGRPC16string10StringViewsE(_repr, (repr$2) => _M0MPC16string10StringView9to__owned(repr$2));
      return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(new _M0DTPC14json4Json6Number(_n, repr));
    }
    case 8: {
      const _p$5 = _match_end_284 - _scanner_data_start_282 | 0;
      ctx.offset = _p$5;
      return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(_M0FPC14json4null);
    }
    case 6: {
      const _p$6 = _match_end_284 - _scanner_data_start_282 | 0;
      ctx.offset = _p$6;
      return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(_M0DTPC14json4Json4True__);
    }
    case 10: {
      const _p$7 = _match_end_284 - _scanner_data_start_282 | 0;
      ctx.offset = _p$7;
      return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(_M0DTPC14json4Json5False__);
    }
    case 1: {
      const _p$8 = _match_end_284 - _scanner_data_start_282 | 0;
      ctx.offset = _p$8;
      return _M0MPC14json12ParseContext16unexpected__charGORPC14json4JsonE(ctx);
    }
    case 4: {
      const _p$9 = _match_end_284 - _scanner_data_start_282 | 0;
      ctx.offset = _p$9;
      return _M0MPC14json12ParseContext16unexpected__charGORPC14json4JsonE(ctx);
    }
    case 7: {
      const _p$10 = _match_end_284 - _scanner_data_start_282 | 0;
      ctx.offset = _p$10;
      return _M0MPC14json12ParseContext16unexpected__charGORPC14json4JsonE(ctx);
    }
    case 5: {
      const _p$11 = _match_end_284 - _scanner_data_start_282 | 0;
      ctx.offset = _p$11;
      return _M0MPC14json12ParseContext16unexpected__charGORPC14json4JsonE(ctx);
    }
    case 0: {
      return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok($panic("lexscan: cursor is inside a surrogate pair"));
    }
    default: {
      const _p$12 = _start_279 - _scanner_data_start_282 | 0;
      ctx.offset = _p$12;
      return _M0MPC14json12ParseContext17unexpected__tokenGORPC14json4JsonE(ctx);
    }
  }
}
function _M0MPC14json12ParseContext12make_2einner(input, reject_duplicate_keys, preserve_number_repr) {
  return new _M0TPC14json12ParseContext(0, input, input.end - input.start | 0, reject_duplicate_keys, preserve_number_repr);
}
function _M0MPC14json12ParseContext26lex__empty__container__end(ctx, close) {
  _M0MPC14json12ParseContext21lex__skip__whitespace(ctx);
  let _tmp;
  if (ctx.offset < ctx.end_offset) {
    const _bind = ctx.input;
    _tmp = _bind.str.charCodeAt(_bind.start + ctx.offset | 0) === close;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    ctx.offset = ctx.offset + 1 | 0;
    return true;
  } else {
    return false;
  }
}
function _M0MPC14json12ParseContext19lex__property__name(ctx, map) {
  const _scanner_data_641 = ctx.input;
  const _scanner_data_start_642 = _scanner_data_641.start;
  const _scan_cursor_652 = ctx.offset;
  if (_scan_cursor_652 >>> 0 > (_scanner_data_641.end - _scanner_data_641.start | 0) >>> 0) {
    $panic("lexscan: cursor is out of range");
  }
  let _cursor_638 = _scanner_data_start_642 + _scan_cursor_652 | 0;
  const _input_end_640 = _scanner_data_start_642 + (_scanner_data_641.end - _scanner_data_641.start | 0) | 0;
  const _start_639 = _cursor_638;
  let _accept_state_643 = -1;
  let _match_end_644 = -1;
  let _labelled_block_result;
  _L: {
    let _labelled_block_result$2;
    _L$2: {
      if (_cursor_638 < _input_end_640) {
        let _labelled_block_result$3;
        _L$3: {
          const _next_char_650 = _scanner_data_641.str.charCodeAt(_cursor_638);
          _cursor_638 = _cursor_638 + 1 | 0;
          if (_next_char_650 < 32) {
            if (_next_char_650 < 11) {
              if (_next_char_650 < 9) {
                _labelled_block_result = undefined;
                break _L;
              } else {
                _labelled_block_result$3 = undefined;
                break _L$3;
              }
            } else {
              if (_next_char_650 > 12) {
                if (_next_char_650 < 14) {
                  _labelled_block_result$3 = undefined;
                  break _L$3;
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              } else {
                _labelled_block_result = undefined;
                break _L;
              }
            }
          } else {
            if (_next_char_650 > 32) {
              if (_next_char_650 < 35) {
                if (_next_char_650 < 34) {
                  _labelled_block_result = undefined;
                  break _L;
                } else {
                  _labelled_block_result$2 = undefined;
                  break _L$2;
                }
              } else {
                if (_next_char_650 > 56319) {
                  if (_next_char_650 < 57344) {
                    _accept_state_643 = 0;
                    _match_end_644 = _cursor_638;
                    _labelled_block_result = undefined;
                    break _L;
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              }
            } else {
              _labelled_block_result$3 = undefined;
              break _L$3;
            }
          }
        }
        while (true) {
          if (_cursor_638 < _input_end_640) {
            let _labelled_block_result$4;
            _L$4: {
              const _next_char_648 = _scanner_data_641.str.charCodeAt(_cursor_638);
              _cursor_638 = _cursor_638 + 1 | 0;
              if (_next_char_648 < 14) {
                if (_next_char_648 < 11) {
                  if (_next_char_648 < 9) {
                    _labelled_block_result = undefined;
                    break _L;
                  } else {
                    _labelled_block_result$4 = undefined;
                    break _L$4;
                  }
                } else {
                  if (_next_char_648 > 12) {
                    _labelled_block_result$4 = undefined;
                    break _L$4;
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                }
              } else {
                if (_next_char_648 > 31) {
                  if (_next_char_648 < 34) {
                    if (_next_char_648 < 33) {
                      _labelled_block_result$4 = undefined;
                      break _L$4;
                    } else {
                      _labelled_block_result = undefined;
                      break _L;
                    }
                  } else {
                    if (_next_char_648 > 34) {
                      _labelled_block_result = undefined;
                      break _L;
                    } else {
                      _labelled_block_result$2 = undefined;
                      break _L$2;
                    }
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              }
            }
            continue;
          } else {
            _labelled_block_result = undefined;
            break _L;
          }
        }
      } else {
        _labelled_block_result = undefined;
        break _L;
      }
    }
    _accept_state_643 = 1;
    _match_end_644 = _cursor_638;
    _labelled_block_result = undefined;
    break _L;
  }
  const _bind = _accept_state_643;
  switch (_bind) {
    case 1: {
      const _p = _match_end_644 - _scanner_data_start_642 | 0;
      ctx.offset = _p;
      break;
    }
    case 0: {
      $panic("lexscan: cursor is inside a surrogate pair");
      break;
    }
    default: {
      const _p$2 = _start_639 - _scanner_data_start_642 | 0;
      ctx.offset = _p$2;
      const _bind$2 = _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx);
      if (_bind$2.$tag === 1) {
        const _ok = _bind$2;
        _ok._0;
      } else {
        return _bind$2;
      }
    }
  }
  const offset = ctx.offset - 1 | 0;
  const _bind$3 = _M0MPC14json12ParseContext11lex__string(ctx);
  let name;
  if (_bind$3.$tag === 1) {
    const _ok = _bind$3;
    name = _ok._0;
  } else {
    return _bind$3;
  }
  if (ctx.reject_duplicate_keys && _M0MPB3Map8containsGsRPC14json4JsonE(map, name)) {
    return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err(new _M0DTPC15error5Error53moonbitlang_2fcore_2fjson_2eParseError_2eDuplicateKey(_M0FPC14json20offset__to__position(ctx.input, offset), name));
  }
  const _scanner_data_675 = ctx.input;
  const _scanner_data_start_676 = _scanner_data_675.start;
  const _scan_cursor_686 = ctx.offset;
  if (_scan_cursor_686 >>> 0 > (_scanner_data_675.end - _scanner_data_675.start | 0) >>> 0) {
    $panic("lexscan: cursor is out of range");
  }
  let _cursor_672 = _scanner_data_start_676 + _scan_cursor_686 | 0;
  const _input_end_674 = _scanner_data_start_676 + (_scanner_data_675.end - _scanner_data_675.start | 0) | 0;
  const _start_673 = _cursor_672;
  let _accept_state_677 = -1;
  let _match_end_678 = -1;
  let _labelled_block_result$2;
  _L$2: {
    let _labelled_block_result$3;
    _L$3: {
      if (_cursor_672 < _input_end_674) {
        let _labelled_block_result$4;
        _L$4: {
          const _next_char_684 = _scanner_data_675.str.charCodeAt(_cursor_672);
          _cursor_672 = _cursor_672 + 1 | 0;
          if (_next_char_684 < 32) {
            if (_next_char_684 < 11) {
              if (_next_char_684 < 9) {
                _labelled_block_result$2 = undefined;
                break _L$2;
              } else {
                _labelled_block_result$4 = undefined;
                break _L$4;
              }
            } else {
              if (_next_char_684 > 12) {
                if (_next_char_684 < 14) {
                  _labelled_block_result$4 = undefined;
                  break _L$4;
                } else {
                  _labelled_block_result$2 = undefined;
                  break _L$2;
                }
              } else {
                _labelled_block_result$2 = undefined;
                break _L$2;
              }
            }
          } else {
            if (_next_char_684 > 32) {
              if (_next_char_684 < 59) {
                if (_next_char_684 < 58) {
                  _labelled_block_result$2 = undefined;
                  break _L$2;
                } else {
                  _labelled_block_result$3 = undefined;
                  break _L$3;
                }
              } else {
                if (_next_char_684 > 56319) {
                  if (_next_char_684 < 57344) {
                    _accept_state_677 = 0;
                    _match_end_678 = _cursor_672;
                    _labelled_block_result$2 = undefined;
                    break _L$2;
                  } else {
                    _labelled_block_result$2 = undefined;
                    break _L$2;
                  }
                } else {
                  _labelled_block_result$2 = undefined;
                  break _L$2;
                }
              }
            } else {
              _labelled_block_result$4 = undefined;
              break _L$4;
            }
          }
        }
        while (true) {
          if (_cursor_672 < _input_end_674) {
            let _labelled_block_result$5;
            _L$5: {
              const _next_char_682 = _scanner_data_675.str.charCodeAt(_cursor_672);
              _cursor_672 = _cursor_672 + 1 | 0;
              if (_next_char_682 < 14) {
                if (_next_char_682 < 11) {
                  if (_next_char_682 < 9) {
                    _labelled_block_result$2 = undefined;
                    break _L$2;
                  } else {
                    _labelled_block_result$5 = undefined;
                    break _L$5;
                  }
                } else {
                  if (_next_char_682 > 12) {
                    _labelled_block_result$5 = undefined;
                    break _L$5;
                  } else {
                    _labelled_block_result$2 = undefined;
                    break _L$2;
                  }
                }
              } else {
                if (_next_char_682 > 31) {
                  if (_next_char_682 < 58) {
                    if (_next_char_682 < 33) {
                      _labelled_block_result$5 = undefined;
                      break _L$5;
                    } else {
                      _labelled_block_result$2 = undefined;
                      break _L$2;
                    }
                  } else {
                    if (_next_char_682 > 58) {
                      _labelled_block_result$2 = undefined;
                      break _L$2;
                    } else {
                      _labelled_block_result$3 = undefined;
                      break _L$3;
                    }
                  }
                } else {
                  _labelled_block_result$2 = undefined;
                  break _L$2;
                }
              }
            }
            continue;
          } else {
            _labelled_block_result$2 = undefined;
            break _L$2;
          }
        }
      } else {
        _labelled_block_result$2 = undefined;
        break _L$2;
      }
    }
    _accept_state_677 = 1;
    _match_end_678 = _cursor_672;
    _labelled_block_result$2 = undefined;
    break _L$2;
  }
  const _bind$4 = _accept_state_677;
  switch (_bind$4) {
    case 1: {
      const _p$3 = _match_end_678 - _scanner_data_start_676 | 0;
      ctx.offset = _p$3;
      return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok(name);
    }
    case 0: {
      return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok($panic("lexscan: cursor is inside a surrogate pair"));
    }
    default: {
      const _p$4 = _start_673 - _scanner_data_start_676 | 0;
      ctx.offset = _p$4;
      return _M0MPC14json12ParseContext17unexpected__tokenGsE(ctx);
    }
  }
}
function _M0MPC14json12ParseContext18stack__safe__parse(ctx, stack) {
  let _tmp;
  let _tmp$2 = stack;
  _L: while (true) {
    const stack$2 = _tmp$2;
    const _bind = _M0MPC14json12ParseContext10lex__value(ctx);
    let _bind$2;
    if (_bind.$tag === 1) {
      const _ok = _bind;
      _bind$2 = _ok._0;
    } else {
      return _bind;
    }
    let value;
    if (_bind$2 === undefined) {
      const _bind$3 = ctx.input;
      if (_bind$3.str.charCodeAt(_bind$3.start + (ctx.offset - 1 | 0) | 0) === 123) {
        const _bind$4 = [];
        const map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
        if (_M0MPC14json12ParseContext26lex__empty__container__end(ctx, 125)) {
          value = new _M0DTPC14json4Json6Object(map);
        } else {
          const _bind$5 = _M0MPC14json12ParseContext19lex__property__name(ctx, map);
          let last_key;
          if (_bind$5.$tag === 1) {
            const _ok = _bind$5;
            last_key = _ok._0;
          } else {
            return _bind$5;
          }
          _tmp$2 = new _M0DTPC14json11ParserStack12InsideObject(map, last_key, stack$2);
          continue;
        }
      } else {
        const vec = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        if (_M0MPC14json12ParseContext26lex__empty__container__end(ctx, 93)) {
          value = new _M0DTPC14json4Json5Array(vec);
        } else {
          _tmp$2 = new _M0DTPC14json11ParserStack11InsideArray(vec, stack$2);
          continue;
        }
      }
    } else {
      const _Some = _bind$2;
      value = _Some;
    }
    let _tmp$3 = value;
    let _tmp$4 = stack$2;
    _L$2: while (true) {
      const value$2 = _tmp$3;
      const stack$3 = _tmp$4;
      switch (stack$3.$tag) {
        case 0: {
          _tmp = value$2;
          break _L;
        }
        case 1: {
          const _InsideArray = stack$3;
          const _vec = _InsideArray._0;
          const _next = _InsideArray._1;
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(_vec, value$2);
          const _scanner_data_525 = ctx.input;
          const _scanner_data_start_526 = _scanner_data_525.start;
          const _scan_cursor_537 = ctx.offset;
          if (_scan_cursor_537 >>> 0 > (_scanner_data_525.end - _scanner_data_525.start | 0) >>> 0) {
            $panic("lexscan: cursor is out of range");
          }
          let _cursor_522 = _scanner_data_start_526 + _scan_cursor_537 | 0;
          const _input_end_524 = _scanner_data_start_526 + (_scanner_data_525.end - _scanner_data_525.start | 0) | 0;
          const _start_523 = _cursor_522;
          let _accept_state_527 = -1;
          let _match_end_528 = -1;
          let _labelled_block_result;
          _L$3: {
            let _labelled_block_result$2;
            _L$4: {
              let _labelled_block_result$3;
              _L$5: {
                if (_cursor_522 < _input_end_524) {
                  let _labelled_block_result$4;
                  _L$6: {
                    const _next_char_535 = _scanner_data_525.str.charCodeAt(_cursor_522);
                    _cursor_522 = _cursor_522 + 1 | 0;
                    if (_next_char_535 < 33) {
                      if (_next_char_535 < 13) {
                        if (_next_char_535 >= 9 && _next_char_535 <= 10) {
                          _labelled_block_result$4 = undefined;
                          break _L$6;
                        } else {
                          _labelled_block_result = undefined;
                          break _L$3;
                        }
                      } else {
                        if (_next_char_535 > 13) {
                          if (_next_char_535 < 32) {
                            _labelled_block_result = undefined;
                            break _L$3;
                          } else {
                            _labelled_block_result$4 = undefined;
                            break _L$6;
                          }
                        } else {
                          _labelled_block_result$4 = undefined;
                          break _L$6;
                        }
                      }
                    } else {
                      if (_next_char_535 > 43) {
                        if (_next_char_535 < 94) {
                          if (_next_char_535 < 45) {
                            _labelled_block_result$2 = undefined;
                            break _L$4;
                          } else {
                            if (_next_char_535 > 92) {
                              _labelled_block_result$3 = undefined;
                              break _L$5;
                            } else {
                              _labelled_block_result = undefined;
                              break _L$3;
                            }
                          }
                        } else {
                          if (_next_char_535 > 56319) {
                            if (_next_char_535 < 57344) {
                              _accept_state_527 = 0;
                              _match_end_528 = _cursor_522;
                              _labelled_block_result = undefined;
                              break _L$3;
                            } else {
                              _labelled_block_result = undefined;
                              break _L$3;
                            }
                          } else {
                            _labelled_block_result = undefined;
                            break _L$3;
                          }
                        }
                      } else {
                        _labelled_block_result = undefined;
                        break _L$3;
                      }
                    }
                  }
                  while (true) {
                    if (_cursor_522 < _input_end_524) {
                      let _labelled_block_result$5;
                      _L$7: {
                        const _next_char_533 = _scanner_data_525.str.charCodeAt(_cursor_522);
                        _cursor_522 = _cursor_522 + 1 | 0;
                        if (_next_char_533 < 32) {
                          if (_next_char_533 < 11) {
                            if (_next_char_533 < 9) {
                              _labelled_block_result = undefined;
                              break _L$3;
                            } else {
                              _labelled_block_result$5 = undefined;
                              break _L$7;
                            }
                          } else {
                            if (_next_char_533 > 12) {
                              if (_next_char_533 < 14) {
                                _labelled_block_result$5 = undefined;
                                break _L$7;
                              } else {
                                _labelled_block_result = undefined;
                                break _L$3;
                              }
                            } else {
                              _labelled_block_result = undefined;
                              break _L$3;
                            }
                          }
                        } else {
                          if (_next_char_533 > 32) {
                            if (_next_char_533 < 45) {
                              if (_next_char_533 < 44) {
                                _labelled_block_result = undefined;
                                break _L$3;
                              } else {
                                _labelled_block_result$2 = undefined;
                                break _L$4;
                              }
                            } else {
                              if (_next_char_533 > 92) {
                                if (_next_char_533 < 94) {
                                  _labelled_block_result$3 = undefined;
                                  break _L$5;
                                } else {
                                  _labelled_block_result = undefined;
                                  break _L$3;
                                }
                              } else {
                                _labelled_block_result = undefined;
                                break _L$3;
                              }
                            }
                          } else {
                            _labelled_block_result$5 = undefined;
                            break _L$7;
                          }
                        }
                      }
                      continue;
                    } else {
                      _labelled_block_result = undefined;
                      break _L$3;
                    }
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L$3;
                }
              }
              _accept_state_527 = 1;
              _match_end_528 = _cursor_522;
              _labelled_block_result = undefined;
              break _L$3;
            }
            _accept_state_527 = 2;
            _match_end_528 = _cursor_522;
            _labelled_block_result = undefined;
            break _L$3;
          }
          const _bind$3 = _accept_state_527;
          switch (_bind$3) {
            case 2: {
              const _p = _match_end_528 - _scanner_data_start_526 | 0;
              ctx.offset = _p;
              _tmp$2 = stack$3;
              continue _L;
            }
            case 1: {
              const _p$2 = _match_end_528 - _scanner_data_start_526 | 0;
              ctx.offset = _p$2;
              _tmp$3 = new _M0DTPC14json4Json5Array(_vec);
              _tmp$4 = _next;
              continue _L$2;
            }
            case 0: {
              $panic("lexscan: cursor is inside a surrogate pair");
              break;
            }
            default: {
              const _p$3 = _start_523 - _scanner_data_start_526 | 0;
              ctx.offset = _p$3;
              const _bind$4 = _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx);
              if (_bind$4.$tag === 1) {
                const _ok = _bind$4;
                _ok._0;
              } else {
                return _bind$4;
              }
            }
          }
          break;
        }
        default: {
          const _InsideObject = stack$3;
          const _map = _InsideObject._0;
          const _last_key = _InsideObject._1;
          const _next$2 = _InsideObject._2;
          _M0MPB3Map3setGsRPC14json4JsonE(_map, _last_key, value$2);
          const _scanner_data_563 = ctx.input;
          const _scanner_data_start_564 = _scanner_data_563.start;
          const _scan_cursor_575 = ctx.offset;
          if (_scan_cursor_575 >>> 0 > (_scanner_data_563.end - _scanner_data_563.start | 0) >>> 0) {
            $panic("lexscan: cursor is out of range");
          }
          let _cursor_560 = _scanner_data_start_564 + _scan_cursor_575 | 0;
          const _input_end_562 = _scanner_data_start_564 + (_scanner_data_563.end - _scanner_data_563.start | 0) | 0;
          const _start_561 = _cursor_560;
          let _accept_state_565 = -1;
          let _match_end_566 = -1;
          let _labelled_block_result$2;
          _L$4: {
            let _labelled_block_result$3;
            _L$5: {
              let _labelled_block_result$4;
              _L$6: {
                if (_cursor_560 < _input_end_562) {
                  let _labelled_block_result$5;
                  _L$7: {
                    const _next_char_573 = _scanner_data_563.str.charCodeAt(_cursor_560);
                    _cursor_560 = _cursor_560 + 1 | 0;
                    if (_next_char_573 < 33) {
                      if (_next_char_573 < 13) {
                        if (_next_char_573 >= 9 && _next_char_573 <= 10) {
                          _labelled_block_result$5 = undefined;
                          break _L$7;
                        } else {
                          _labelled_block_result$2 = undefined;
                          break _L$4;
                        }
                      } else {
                        if (_next_char_573 > 13) {
                          if (_next_char_573 < 32) {
                            _labelled_block_result$2 = undefined;
                            break _L$4;
                          } else {
                            _labelled_block_result$5 = undefined;
                            break _L$7;
                          }
                        } else {
                          _labelled_block_result$5 = undefined;
                          break _L$7;
                        }
                      }
                    } else {
                      if (_next_char_573 > 43) {
                        if (_next_char_573 < 126) {
                          if (_next_char_573 < 45) {
                            _labelled_block_result$3 = undefined;
                            break _L$5;
                          } else {
                            if (_next_char_573 > 124) {
                              _labelled_block_result$4 = undefined;
                              break _L$6;
                            } else {
                              _labelled_block_result$2 = undefined;
                              break _L$4;
                            }
                          }
                        } else {
                          if (_next_char_573 > 56319) {
                            if (_next_char_573 < 57344) {
                              _accept_state_565 = 0;
                              _match_end_566 = _cursor_560;
                              _labelled_block_result$2 = undefined;
                              break _L$4;
                            } else {
                              _labelled_block_result$2 = undefined;
                              break _L$4;
                            }
                          } else {
                            _labelled_block_result$2 = undefined;
                            break _L$4;
                          }
                        }
                      } else {
                        _labelled_block_result$2 = undefined;
                        break _L$4;
                      }
                    }
                  }
                  while (true) {
                    if (_cursor_560 < _input_end_562) {
                      let _labelled_block_result$6;
                      _L$8: {
                        const _next_char_571 = _scanner_data_563.str.charCodeAt(_cursor_560);
                        _cursor_560 = _cursor_560 + 1 | 0;
                        if (_next_char_571 < 32) {
                          if (_next_char_571 < 11) {
                            if (_next_char_571 < 9) {
                              _labelled_block_result$2 = undefined;
                              break _L$4;
                            } else {
                              _labelled_block_result$6 = undefined;
                              break _L$8;
                            }
                          } else {
                            if (_next_char_571 > 12) {
                              if (_next_char_571 < 14) {
                                _labelled_block_result$6 = undefined;
                                break _L$8;
                              } else {
                                _labelled_block_result$2 = undefined;
                                break _L$4;
                              }
                            } else {
                              _labelled_block_result$2 = undefined;
                              break _L$4;
                            }
                          }
                        } else {
                          if (_next_char_571 > 32) {
                            if (_next_char_571 < 45) {
                              if (_next_char_571 < 44) {
                                _labelled_block_result$2 = undefined;
                                break _L$4;
                              } else {
                                _labelled_block_result$3 = undefined;
                                break _L$5;
                              }
                            } else {
                              if (_next_char_571 > 124) {
                                if (_next_char_571 < 126) {
                                  _labelled_block_result$4 = undefined;
                                  break _L$6;
                                } else {
                                  _labelled_block_result$2 = undefined;
                                  break _L$4;
                                }
                              } else {
                                _labelled_block_result$2 = undefined;
                                break _L$4;
                              }
                            }
                          } else {
                            _labelled_block_result$6 = undefined;
                            break _L$8;
                          }
                        }
                      }
                      continue;
                    } else {
                      _labelled_block_result$2 = undefined;
                      break _L$4;
                    }
                  }
                } else {
                  _labelled_block_result$2 = undefined;
                  break _L$4;
                }
              }
              _accept_state_565 = 1;
              _match_end_566 = _cursor_560;
              _labelled_block_result$2 = undefined;
              break _L$4;
            }
            _accept_state_565 = 2;
            _match_end_566 = _cursor_560;
            _labelled_block_result$2 = undefined;
            break _L$4;
          }
          const _bind$5 = _accept_state_565;
          switch (_bind$5) {
            case 2: {
              const _p$4 = _match_end_566 - _scanner_data_start_564 | 0;
              ctx.offset = _p$4;
              const _bind$6 = _M0MPC14json12ParseContext19lex__property__name(ctx, _map);
              let _tmp$5;
              if (_bind$6.$tag === 1) {
                const _ok = _bind$6;
                _tmp$5 = _ok._0;
              } else {
                return _bind$6;
              }
              _InsideObject._1 = _tmp$5;
              _tmp$2 = stack$3;
              continue _L;
            }
            case 1: {
              const _p$5 = _match_end_566 - _scanner_data_start_564 | 0;
              ctx.offset = _p$5;
              _tmp$3 = new _M0DTPC14json4Json6Object(_map);
              _tmp$4 = _next$2;
              continue _L$2;
            }
            case 0: {
              $panic("lexscan: cursor is inside a surrogate pair");
              break;
            }
            default: {
              const _p$6 = _start_561 - _scanner_data_start_564 | 0;
              ctx.offset = _p$6;
              const _bind$7 = _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx);
              if (_bind$7.$tag === 1) {
                const _ok = _bind$7;
                _ok._0;
              } else {
                return _bind$7;
              }
            }
          }
        }
      }
      continue;
    }
    continue;
  }
  return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp);
}
function _M0MPC14json12ParseContext16parse__container(ctx, remaining_available_depth) {
  const _bind = ctx.input;
  if (_bind.str.charCodeAt(_bind.start + (ctx.offset - 1 | 0) | 0) === 123) {
    return _M0MPC14json12ParseContext13parse__object(ctx, remaining_available_depth);
  } else {
    return _M0MPC14json12ParseContext12parse__array(ctx, remaining_available_depth);
  }
}
function _M0MPC14json12ParseContext12parse__array(ctx, remaining_available_depth) {
  const vec = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  if (_M0MPC14json12ParseContext26lex__empty__container__end(ctx, 93)) {
    return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(new _M0DTPC14json4Json5Array(vec));
  }
  if (remaining_available_depth <= 0) {
    const _bind = _M0MPC14json12ParseContext18stack__safe__parse(ctx, new _M0DTPC14json11ParserStack11InsideArray(vec, _M0DTPC14json11ParserStack9Outermost__));
    let _tmp;
    if (_bind.$tag === 1) {
      const _ok = _bind;
      _tmp = _ok._0;
    } else {
      return _bind;
    }
    return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp);
  }
  const child_remaining_available_depth = remaining_available_depth - 1 | 0;
  let _tmp;
  _L: while (true) {
    const _bind = _M0MPC14json12ParseContext10lex__value(ctx);
    let _bind$2;
    if (_bind.$tag === 1) {
      const _ok = _bind;
      _bind$2 = _ok._0;
    } else {
      return _bind;
    }
    let value;
    if (_bind$2 === undefined) {
      const _bind$3 = _M0MPC14json12ParseContext16parse__container(ctx, child_remaining_available_depth);
      if (_bind$3.$tag === 1) {
        const _ok = _bind$3;
        value = _ok._0;
      } else {
        return _bind$3;
      }
    } else {
      const _Some = _bind$2;
      value = _Some;
    }
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(vec, value);
    const _scanner_data_605 = ctx.input;
    const _scanner_data_start_606 = _scanner_data_605.start;
    const _scan_cursor_617 = ctx.offset;
    if (_scan_cursor_617 >>> 0 > (_scanner_data_605.end - _scanner_data_605.start | 0) >>> 0) {
      $panic("lexscan: cursor is out of range");
    }
    let _cursor_602 = _scanner_data_start_606 + _scan_cursor_617 | 0;
    const _input_end_604 = _scanner_data_start_606 + (_scanner_data_605.end - _scanner_data_605.start | 0) | 0;
    const _start_603 = _cursor_602;
    let _accept_state_607 = -1;
    let _match_end_608 = -1;
    let _labelled_block_result;
    _L$2: {
      let _labelled_block_result$2;
      _L$3: {
        let _labelled_block_result$3;
        _L$4: {
          if (_cursor_602 < _input_end_604) {
            let _labelled_block_result$4;
            _L$5: {
              const _next_char_615 = _scanner_data_605.str.charCodeAt(_cursor_602);
              _cursor_602 = _cursor_602 + 1 | 0;
              if (_next_char_615 < 33) {
                if (_next_char_615 < 13) {
                  if (_next_char_615 >= 9 && _next_char_615 <= 10) {
                    _labelled_block_result$4 = undefined;
                    break _L$5;
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                } else {
                  if (_next_char_615 > 13) {
                    if (_next_char_615 < 32) {
                      _labelled_block_result = undefined;
                      break _L$2;
                    } else {
                      _labelled_block_result$4 = undefined;
                      break _L$5;
                    }
                  } else {
                    _labelled_block_result$4 = undefined;
                    break _L$5;
                  }
                }
              } else {
                if (_next_char_615 > 43) {
                  if (_next_char_615 < 94) {
                    if (_next_char_615 < 45) {
                      _labelled_block_result$2 = undefined;
                      break _L$3;
                    } else {
                      if (_next_char_615 > 92) {
                        _labelled_block_result$3 = undefined;
                        break _L$4;
                      } else {
                        _labelled_block_result = undefined;
                        break _L$2;
                      }
                    }
                  } else {
                    if (_next_char_615 > 56319) {
                      if (_next_char_615 < 57344) {
                        _accept_state_607 = 0;
                        _match_end_608 = _cursor_602;
                        _labelled_block_result = undefined;
                        break _L$2;
                      } else {
                        _labelled_block_result = undefined;
                        break _L$2;
                      }
                    } else {
                      _labelled_block_result = undefined;
                      break _L$2;
                    }
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            }
            while (true) {
              if (_cursor_602 < _input_end_604) {
                let _labelled_block_result$5;
                _L$6: {
                  const _next_char_613 = _scanner_data_605.str.charCodeAt(_cursor_602);
                  _cursor_602 = _cursor_602 + 1 | 0;
                  if (_next_char_613 < 32) {
                    if (_next_char_613 < 11) {
                      if (_next_char_613 < 9) {
                        _labelled_block_result = undefined;
                        break _L$2;
                      } else {
                        _labelled_block_result$5 = undefined;
                        break _L$6;
                      }
                    } else {
                      if (_next_char_613 > 12) {
                        if (_next_char_613 < 14) {
                          _labelled_block_result$5 = undefined;
                          break _L$6;
                        } else {
                          _labelled_block_result = undefined;
                          break _L$2;
                        }
                      } else {
                        _labelled_block_result = undefined;
                        break _L$2;
                      }
                    }
                  } else {
                    if (_next_char_613 > 32) {
                      if (_next_char_613 < 45) {
                        if (_next_char_613 < 44) {
                          _labelled_block_result = undefined;
                          break _L$2;
                        } else {
                          _labelled_block_result$2 = undefined;
                          break _L$3;
                        }
                      } else {
                        if (_next_char_613 > 92) {
                          if (_next_char_613 < 94) {
                            _labelled_block_result$3 = undefined;
                            break _L$4;
                          } else {
                            _labelled_block_result = undefined;
                            break _L$2;
                          }
                        } else {
                          _labelled_block_result = undefined;
                          break _L$2;
                        }
                      }
                    } else {
                      _labelled_block_result$5 = undefined;
                      break _L$6;
                    }
                  }
                }
                continue;
              } else {
                _labelled_block_result = undefined;
                break _L$2;
              }
            }
          } else {
            _labelled_block_result = undefined;
            break _L$2;
          }
        }
        _accept_state_607 = 1;
        _match_end_608 = _cursor_602;
        _labelled_block_result = undefined;
        break _L$2;
      }
      _accept_state_607 = 2;
      _match_end_608 = _cursor_602;
      _labelled_block_result = undefined;
      break _L$2;
    }
    const _bind$3 = _accept_state_607;
    switch (_bind$3) {
      case 2: {
        const _p = _match_end_608 - _scanner_data_start_606 | 0;
        ctx.offset = _p;
        continue _L;
      }
      case 1: {
        const _p$2 = _match_end_608 - _scanner_data_start_606 | 0;
        ctx.offset = _p$2;
        _tmp = new _M0DTPC14json4Json5Array(vec);
        break _L;
      }
      case 0: {
        $panic("lexscan: cursor is inside a surrogate pair");
        break;
      }
      default: {
        const _p$3 = _start_603 - _scanner_data_start_606 | 0;
        ctx.offset = _p$3;
        const _bind$4 = _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx);
        if (_bind$4.$tag === 1) {
          const _ok = _bind$4;
          _ok._0;
        } else {
          return _bind$4;
        }
      }
    }
    continue;
  }
  return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp);
}
function _M0MPC14json12ParseContext13parse__object(ctx, remaining_available_depth) {
  const _bind = [];
  const map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  if (_M0MPC14json12ParseContext26lex__empty__container__end(ctx, 125)) {
    return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(new _M0DTPC14json4Json6Object(map));
  }
  if (remaining_available_depth <= 0) {
    const _bind$2 = _M0MPC14json12ParseContext19lex__property__name(ctx, map);
    let name;
    if (_bind$2.$tag === 1) {
      const _ok = _bind$2;
      name = _ok._0;
    } else {
      return _bind$2;
    }
    const _bind$3 = _M0MPC14json12ParseContext18stack__safe__parse(ctx, new _M0DTPC14json11ParserStack12InsideObject(map, name, _M0DTPC14json11ParserStack9Outermost__));
    let _tmp;
    if (_bind$3.$tag === 1) {
      const _ok = _bind$3;
      _tmp = _ok._0;
    } else {
      return _bind$3;
    }
    return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp);
  }
  const child_remaining_available_depth = remaining_available_depth - 1 | 0;
  let _tmp;
  _L: while (true) {
    const _bind$2 = _M0MPC14json12ParseContext19lex__property__name(ctx, map);
    let name;
    if (_bind$2.$tag === 1) {
      const _ok = _bind$2;
      name = _ok._0;
    } else {
      return _bind$2;
    }
    const _bind$3 = _M0MPC14json12ParseContext10lex__value(ctx);
    let _bind$4;
    if (_bind$3.$tag === 1) {
      const _ok = _bind$3;
      _bind$4 = _ok._0;
    } else {
      return _bind$3;
    }
    let _tmp$2;
    if (_bind$4 === undefined) {
      const _bind$5 = _M0MPC14json12ParseContext16parse__container(ctx, child_remaining_available_depth);
      if (_bind$5.$tag === 1) {
        const _ok = _bind$5;
        _tmp$2 = _ok._0;
      } else {
        return _bind$5;
      }
    } else {
      const _Some = _bind$4;
      _tmp$2 = _Some;
    }
    _M0MPB3Map3setGsRPC14json4JsonE(map, name, _tmp$2);
    const _scanner_data_714 = ctx.input;
    const _scanner_data_start_715 = _scanner_data_714.start;
    const _scan_cursor_726 = ctx.offset;
    if (_scan_cursor_726 >>> 0 > (_scanner_data_714.end - _scanner_data_714.start | 0) >>> 0) {
      $panic("lexscan: cursor is out of range");
    }
    let _cursor_711 = _scanner_data_start_715 + _scan_cursor_726 | 0;
    const _input_end_713 = _scanner_data_start_715 + (_scanner_data_714.end - _scanner_data_714.start | 0) | 0;
    const _start_712 = _cursor_711;
    let _accept_state_716 = -1;
    let _match_end_717 = -1;
    let _labelled_block_result;
    _L$2: {
      let _labelled_block_result$2;
      _L$3: {
        let _labelled_block_result$3;
        _L$4: {
          if (_cursor_711 < _input_end_713) {
            let _labelled_block_result$4;
            _L$5: {
              const _next_char_724 = _scanner_data_714.str.charCodeAt(_cursor_711);
              _cursor_711 = _cursor_711 + 1 | 0;
              if (_next_char_724 < 33) {
                if (_next_char_724 < 13) {
                  if (_next_char_724 >= 9 && _next_char_724 <= 10) {
                    _labelled_block_result$4 = undefined;
                    break _L$5;
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                } else {
                  if (_next_char_724 > 13) {
                    if (_next_char_724 < 32) {
                      _labelled_block_result = undefined;
                      break _L$2;
                    } else {
                      _labelled_block_result$4 = undefined;
                      break _L$5;
                    }
                  } else {
                    _labelled_block_result$4 = undefined;
                    break _L$5;
                  }
                }
              } else {
                if (_next_char_724 > 43) {
                  if (_next_char_724 < 126) {
                    if (_next_char_724 < 45) {
                      _labelled_block_result$2 = undefined;
                      break _L$3;
                    } else {
                      if (_next_char_724 > 124) {
                        _labelled_block_result$3 = undefined;
                        break _L$4;
                      } else {
                        _labelled_block_result = undefined;
                        break _L$2;
                      }
                    }
                  } else {
                    if (_next_char_724 > 56319) {
                      if (_next_char_724 < 57344) {
                        _accept_state_716 = 0;
                        _match_end_717 = _cursor_711;
                        _labelled_block_result = undefined;
                        break _L$2;
                      } else {
                        _labelled_block_result = undefined;
                        break _L$2;
                      }
                    } else {
                      _labelled_block_result = undefined;
                      break _L$2;
                    }
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            }
            while (true) {
              if (_cursor_711 < _input_end_713) {
                let _labelled_block_result$5;
                _L$6: {
                  const _next_char_722 = _scanner_data_714.str.charCodeAt(_cursor_711);
                  _cursor_711 = _cursor_711 + 1 | 0;
                  if (_next_char_722 < 32) {
                    if (_next_char_722 < 11) {
                      if (_next_char_722 < 9) {
                        _labelled_block_result = undefined;
                        break _L$2;
                      } else {
                        _labelled_block_result$5 = undefined;
                        break _L$6;
                      }
                    } else {
                      if (_next_char_722 > 12) {
                        if (_next_char_722 < 14) {
                          _labelled_block_result$5 = undefined;
                          break _L$6;
                        } else {
                          _labelled_block_result = undefined;
                          break _L$2;
                        }
                      } else {
                        _labelled_block_result = undefined;
                        break _L$2;
                      }
                    }
                  } else {
                    if (_next_char_722 > 32) {
                      if (_next_char_722 < 45) {
                        if (_next_char_722 < 44) {
                          _labelled_block_result = undefined;
                          break _L$2;
                        } else {
                          _labelled_block_result$2 = undefined;
                          break _L$3;
                        }
                      } else {
                        if (_next_char_722 > 124) {
                          if (_next_char_722 < 126) {
                            _labelled_block_result$3 = undefined;
                            break _L$4;
                          } else {
                            _labelled_block_result = undefined;
                            break _L$2;
                          }
                        } else {
                          _labelled_block_result = undefined;
                          break _L$2;
                        }
                      }
                    } else {
                      _labelled_block_result$5 = undefined;
                      break _L$6;
                    }
                  }
                }
                continue;
              } else {
                _labelled_block_result = undefined;
                break _L$2;
              }
            }
          } else {
            _labelled_block_result = undefined;
            break _L$2;
          }
        }
        _accept_state_716 = 1;
        _match_end_717 = _cursor_711;
        _labelled_block_result = undefined;
        break _L$2;
      }
      _accept_state_716 = 2;
      _match_end_717 = _cursor_711;
      _labelled_block_result = undefined;
      break _L$2;
    }
    const _bind$5 = _accept_state_716;
    switch (_bind$5) {
      case 2: {
        const _p = _match_end_717 - _scanner_data_start_715 | 0;
        ctx.offset = _p;
        continue _L;
      }
      case 1: {
        const _p$2 = _match_end_717 - _scanner_data_start_715 | 0;
        ctx.offset = _p$2;
        _tmp = new _M0DTPC14json4Json6Object(map);
        break _L;
      }
      case 0: {
        $panic("lexscan: cursor is inside a surrogate pair");
        break;
      }
      default: {
        const _p$3 = _start_712 - _scanner_data_start_715 | 0;
        ctx.offset = _p$3;
        const _bind$6 = _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx);
        if (_bind$6.$tag === 1) {
          const _ok = _bind$6;
          _ok._0;
        } else {
          return _bind$6;
        }
      }
    }
    continue;
  }
  return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp);
}
function _M0FPC14json13parse_2einner(input, max_nesting_depth, reject_duplicate_keys, preserve_number_repr) {
  const ctx = _M0MPC14json12ParseContext12make_2einner(input, reject_duplicate_keys, preserve_number_repr);
  const _bind = _M0MPC14json12ParseContext10lex__value(ctx);
  let _bind$2;
  if (_bind.$tag === 1) {
    const _ok = _bind;
    _bind$2 = _ok._0;
  } else {
    return _bind;
  }
  let val;
  if (_bind$2 === undefined) {
    const _bind$3 = _M0MPC14json12ParseContext16parse__container(ctx, max_nesting_depth);
    if (_bind$3.$tag === 1) {
      const _ok = _bind$3;
      val = _ok._0;
    } else {
      return _bind$3;
    }
  } else {
    const _Some = _bind$2;
    val = _Some;
  }
  _M0MPC14json12ParseContext21lex__skip__whitespace(ctx);
  return ctx.offset >= ctx.end_offset ? new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(val) : _M0MPC14json12ParseContext21invalid__char_2einnerGsE(ctx, 0);
}
function _M0FPC14json21first__escape__scalar(str, escape_slash, start, end) {
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i < end) {
      const _p = str.charCodeAt(i);
      if (_p === 34 || (_p === 92 || (_p < 32 || escape_slash && _p === 47))) {
        return i;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return end;
}
function _M0FPC14json13first__escape(str, escape_slash) {
  return _M0FPC14json21first__escape__scalar(str, escape_slash, 0, str.length);
}
function _M0FPC14json13write__escape(buf, code) {
  switch (code) {
    case 34: {
      const _p = "\\\"";
      buf.val = `${buf.val}${_p}`;
      return;
    }
    case 92: {
      const _p$2 = "\\\\";
      buf.val = `${buf.val}${_p$2}`;
      return;
    }
    case 47: {
      const _p$3 = "\\/";
      buf.val = `${buf.val}${_p$3}`;
      return;
    }
    case 10: {
      const _p$4 = "\\n";
      buf.val = `${buf.val}${_p$4}`;
      return;
    }
    case 13: {
      const _p$5 = "\\r";
      buf.val = `${buf.val}${_p$5}`;
      return;
    }
    case 8: {
      const _p$6 = "\\b";
      buf.val = `${buf.val}${_p$6}`;
      return;
    }
    case 9: {
      const _p$7 = "\\t";
      buf.val = `${buf.val}${_p$7}`;
      return;
    }
    case 12: {
      const _p$8 = "\\f";
      buf.val = `${buf.val}${_p$8}`;
      return;
    }
    default: {
      const _p$9 = "\\u00";
      buf.val = `${buf.val}${_p$9}`;
      _M0MPB13StringBuilder13write__objectGsE(buf, _M0MPC14byte4Byte7to__hex(code & 255));
      return;
    }
  }
}
function _M0FPC14json14write__escaped(buf, str, escape_slash) {
  const first = _M0FPC14json13first__escape(str, escape_slash);
  if (first === str.length) {
    buf.val = `${buf.val}${str}`;
    return undefined;
  }
  let run_start = 0;
  const _bind = str.length;
  let _tmp = first;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      const code = str.charCodeAt(i);
      if (code === 34 || (code === 92 || (code < 32 || escape_slash && code === 47))) {
        _M0IPB13StringBuilderPB6Logger11write__view(buf, _M0MPC16string6String19exact__view_2einner(str, run_start, i));
        _M0FPC14json13write__escape(buf, code);
        run_start = i + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0IPB13StringBuilderPB6Logger11write__view(buf, _M0MPC16string6String19exact__view_2einner(str, run_start, undefined));
}
function _M0FPC14json13write__indent(buf, cache, level, indent) {
  while (true) {
    if (cache.len <= level) {
      if (cache.len >= 1) {
        const _bind = cache.len - 1 | 0;
        const _last = cache.buf[_bind];
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(cache, "\n");
      }
      continue;
    } else {
      break;
    }
  }
  if (level < 0 || level >= cache.len) {
    $panic();
  }
  const _p = cache.buf[level];
  buf.val = `${buf.val}${_p}`;
}
function _M0MPC14json4Json17stringify_2einner(self, escape_slash, indent, replacer) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(0);
  const indent_cache = new _M0TPB5ArrayGsE([], 0);
  const stack = new _M0TPB5ArrayGRPC14json10WriteFrameE([], 0);
  let depth = 0;
  let _tmp = self;
  _L: while (true) {
    const x = _tmp;
    if (x === undefined) {
      if (stack.len === 0) {
        break;
      } else {
        const _bind = stack.len - 1 | 0;
        const _x = stack.buf[_bind];
        if (_x.$tag === 0) {
          const _Array = _x;
          const _arr = _Array._0;
          const _i = _Array._1;
          if (_i < _arr.len) {
            if (_i < 0 || _i >= _arr.len) {
              $panic();
            }
            const element = _arr.buf[_i];
            _Array._1 = _i + 1 | 0;
            if (_i > 0) {
              _M0IPB13StringBuilderPB6Logger11write__char(buf, 44);
              if (indent > 0) {
                _M0FPC14json13write__indent(buf, indent_cache, depth, indent);
              }
            }
            _tmp = element;
            continue;
          } else {
            depth = depth - 1 | 0;
            _M0MPC15array5Array3popGRPC14json10WriteFrameE(stack);
            if (indent > 0) {
              _M0FPC14json13write__indent(buf, indent_cache, depth, indent);
            }
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 93);
            _tmp = undefined;
            continue;
          }
        } else {
          const _Object = _x;
          const _iterator = _Object._0;
          const _first = _Object._1;
          const _bind$2 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_iterator);
          if (_bind$2 === undefined) {
            depth = depth - 1 | 0;
            _M0MPC15array5Array3popGRPC14json10WriteFrameE(stack);
            if (indent > 0 && !_first) {
              _M0FPC14json13write__indent(buf, indent_cache, depth, indent);
            }
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 125);
            _tmp = undefined;
            continue;
          } else {
            const _Some = _bind$2;
            const _x$2 = _Some;
            const _k = _x$2._0;
            const _v = _x$2._1;
            let v2 = _v;
            if (replacer === undefined) {
            } else {
              const _Some$2 = replacer;
              const _replacer = _Some$2;
              const _func = _replacer.f;
              const _bind$3 = _func(_k, _v);
              if (_bind$3 === undefined) {
                _tmp = undefined;
                continue;
              } else {
                const _Some$3 = _bind$3;
                const _v$2 = _Some$3;
                v2 = _v$2;
              }
            }
            if (!_first) {
              _M0IPB13StringBuilderPB6Logger11write__char(buf, 44);
            }
            if (indent > 0) {
              _M0FPC14json13write__indent(buf, indent_cache, depth, indent);
            }
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
            _M0FPC14json14write__escaped(buf, _k, escape_slash);
            const _p = "\":";
            buf.val = `${buf.val}${_p}`;
            if (indent > 0) {
              _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
            }
            _Object._1 = false;
            _tmp = v2;
            continue;
          }
        }
      }
    } else {
      const _Some = x;
      const _value = _Some;
      switch (_value.$tag) {
        case 6: {
          const _Object = _value;
          const _members = _Object._0;
          if (_members.size === 0) {
            const _p = "{}";
            buf.val = `${buf.val}${_p}`;
          } else {
            depth = depth + 1 | 0;
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 123);
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
          }
          break;
        }
        case 5: {
          const _Array = _value;
          const _arr = _Array._0;
          if (_arr.len === 0) {
            const _p = "[]";
            buf.val = `${buf.val}${_p}`;
          } else {
            depth = depth + 1 | 0;
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 91);
            if (indent > 0) {
              _M0FPC14json13write__indent(buf, indent_cache, depth, indent);
            }
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
          }
          break;
        }
        case 4: {
          const _String = _value;
          const _s = _String._0;
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
          _M0FPC14json14write__escaped(buf, _s, escape_slash);
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
          break;
        }
        case 3: {
          const _Number = _value;
          const _n = _Number._0;
          const _repr = _Number._1;
          if (_repr === undefined) {
            if (!(_n >= _M0FPB18double__min__value && _n <= _M0FPB18double__max__value)) {
              _tmp = _M0MPC14json4Json4JsonGdE(_n);
              continue _L;
            } else {
              _M0MPB13StringBuilder13write__objectGdE(buf, _n);
            }
          } else {
            const _Some$2 = _repr;
            const _r = _Some$2;
            buf.val = `${buf.val}${_r}`;
          }
          break;
        }
        case 1: {
          const _p = "true";
          buf.val = `${buf.val}${_p}`;
          break;
        }
        case 2: {
          const _p$2 = "false";
          buf.val = `${buf.val}${_p$2}`;
          break;
        }
        default: {
          const _p$3 = "null";
          buf.val = `${buf.val}${_p$3}`;
        }
      }
      _tmp = undefined;
      continue;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt12shell__state14is__js__ws__cu(cu) {
  return cu === 32 || (cu === 9 || (cu === 10 || (cu === 13 || (cu === 11 || (cu === 12 || (cu === 160 || (cu === 65279 || (cu === 5760 || (cu >= 8192 && cu <= 8202 || (cu === 8232 || (cu === 8233 || (cu === 8239 || (cu === 8287 || cu === 12288)))))))))))));
}
function _M0FP37xmatrix8web__mbt12shell__state8trim__ws(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix8web__mbt12shell__state14is__js__ws__cu(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
      _tmp = _M0FP37xmatrix8web__mbt12shell__state14is__js__ws__cu(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
function _M0FP37xmatrix8web__mbt12shell__state16to__ascii__lower(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const cu = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (cu >= 65 && cu <= 90) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, cu + 32 | 0);
      } else {
        const _p = s.substring(i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt12shell__state23starts__with__ascii__ci(s, prefix_lower) {
  const plen = prefix_lower.length;
  if (s.length < plen) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < plen) {
      const cu = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      const lo = cu >= 65 && cu <= 90 ? cu + 32 | 0 : cu;
      if (lo !== (i >>> 0 < prefix_lower.length ? prefix_lower.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8web__mbt12shell__state17str__starts__with(s, prefix) {
  const plen = prefix.length;
  if (s.length < plen) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < plen) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) !== (i >>> 0 < prefix.length ? prefix.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8web__mbt12shell__state14str__index__of(haystack, needle, from) {
  const hlen = haystack.length;
  const nlen = needle.length;
  const start = from < 0 ? 0 : from;
  if (nlen === 0) {
    return start <= hlen ? start : hlen;
  }
  if ((start + nlen | 0) > hlen) {
    return -1;
  }
  const first = 0 >>> 0 < needle.length ? needle.charCodeAt(0) : $oob();
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i <= (hlen - nlen | 0)) {
      if ((i >>> 0 < haystack.length ? haystack.charCodeAt(i) : $oob()) === first) {
        let ok = true;
        let _tmp$2 = 1;
        while (true) {
          const j = _tmp$2;
          if (j < nlen) {
            const _tmp$3 = i + j | 0;
            if ((_tmp$3 >>> 0 < haystack.length ? haystack.charCodeAt(_tmp$3) : $oob()) !== (j >>> 0 < needle.length ? needle.charCodeAt(j) : $oob())) {
              ok = false;
              break;
            }
            _tmp$2 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (ok) {
          return i;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix8web__mbt12shell__state24str__last__index__of__cu(s, target) {
  let i = s.length - 1 | 0;
  while (true) {
    if (i >= 0) {
      const _tmp = i;
      if ((_tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob()) === target) {
        return i;
      }
      i = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix8web__mbt12shell__state18strip__leading__at(s) {
  const trimmed = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(s);
  const len = trimmed.length;
  let start = 0;
  while (true) {
    if (start < len) {
      const _tmp = start;
      const cu = _tmp >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp) : $oob();
      if (cu === 64 || cu === 65312) {
        start = start + 1 | 0;
      } else {
        break;
      }
      continue;
    } else {
      break;
    }
  }
  return trimmed.substring(start, len);
}
function _M0FP37xmatrix8web__mbt12shell__state22strip__leading__hashes(s) {
  const trimmed = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(s);
  const len = trimmed.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = (_tmp$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$2) : $oob()) === 35;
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
  return _M0FP37xmatrix8web__mbt12shell__state8trim__ws(trimmed.substring(start, len));
}
function _M0FP37xmatrix8web__mbt12shell__state28parse__positive__int__strict(raw) {
  const s = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(raw);
  const len = s.length;
  if (len === 0 || len > 9) {
    return -1;
  }
  const first = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (first < 49 || first > 57) {
    return -1;
  }
  let value = first - 48 | 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const cu = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (cu < 48 || cu > 57) {
        return -1;
      }
      value = (Math.imul(value, 10) | 0) + (cu - 48 | 0) | 0;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return value;
}
function _M0FP37xmatrix8web__mbt12shell__state26extract__trailing__ordinal(target) {
  const colon = _M0FP37xmatrix8web__mbt12shell__state24str__last__index__of__cu(target, 58);
  if (colon < 0 || (colon + 1 | 0) >= target.length) {
    return -1;
  }
  const suffix = target.substring(colon + 1 | 0, target.length);
  return _M0FP37xmatrix8web__mbt12shell__state28parse__positive__int__strict(suffix);
}
function _M0FP37xmatrix8web__mbt12shell__state11is__hex__cu(cu) {
  return cu >= 48 && cu <= 57 || (cu >= 65 && cu <= 70 || cu >= 97 && cu <= 102);
}
function _M0FP37xmatrix8web__mbt12shell__state16is__uuid__string(s) {
  if (s.length !== 36) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 36) {
      const cu = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (i === 8 || (i === 13 || (i === 18 || i === 23))) {
        if (cu !== 45) {
          return false;
        }
      } else {
        if (!_M0FP37xmatrix8web__mbt12shell__state11is__hex__cu(cu)) {
          return false;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt12shell__state12max__double3(a, b, c) {
  const _p = a >= b ? a : b;
  return _p >= c ? _p : c;
}
function _M0FP37xmatrix8web__mbt12shell__state12max__double4(a, b, c, d) {
  const _p = a >= b ? a : b;
  const _p$2 = c >= d ? c : d;
  return _p >= _p$2 ? _p : _p$2;
}
function _M0FP37xmatrix8web__mbt12shell__state29is__safe__nonneg__int__double(v) {
  return v >= 0 && (v <= 9007199254740991 && _M0MPC16double6Double5floor(v) === v);
}
function _M0FP37xmatrix8web__mbt12shell__state20array__contains__str(arr, target) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < arr.length) {
      if ((i >>> 0 < arr.length ? arr[i] : $oob()) === target) {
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
function _M0FP37xmatrix8web__mbt12shell__state18buf__contains__str(arr, target) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < arr.len) {
      if (i < 0 || i >= arr.len) {
        $panic();
      }
      if (arr.buf[i] === target) {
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
function _M0FP37xmatrix8web__mbt12shell__state21to__fixed__str__array(arr) {
  return _M0MPC15array10FixedArray5makeiGsE(arr.len, (i) => {
    if (i < 0 || i >= arr.len) {
      $panic();
    }
    return arr.buf[i];
  });
}
function _M0FP37xmatrix8web__mbt12shell__state21to__fixed__int__array(arr) {
  return _M0MPC15array10FixedArray5makeiGiE(arr.len, (i) => {
    if (i < 0 || i >= arr.len) {
      $panic();
    }
    return arr.buf[i];
  });
}
function _M0FP37xmatrix8web__mbt12shell__state26dedup__non__empty__strings(items) {
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < items.length) {
      const s = i >>> 0 < items.length ? items[i] : $oob();
      if (s.length > 0 && !_M0FP37xmatrix8web__mbt12shell__state18buf__contains__str(out, s)) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(out, s);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8web__mbt12shell__state21to__fixed__str__array(out);
}
function _M0FP37xmatrix8web__mbt12shell__state20json__escape__string(s) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const cu = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (cu === 34) {
        const _p = "\\\"";
        buf.val = `${buf.val}${_p}`;
      } else {
        if (cu === 92) {
          const _p = "\\\\";
          buf.val = `${buf.val}${_p}`;
        } else {
          if (cu === 8) {
            const _p = "\\b";
            buf.val = `${buf.val}${_p}`;
          } else {
            if (cu === 12) {
              const _p = "\\f";
              buf.val = `${buf.val}${_p}`;
            } else {
              if (cu === 10) {
                const _p = "\\n";
                buf.val = `${buf.val}${_p}`;
              } else {
                if (cu === 13) {
                  const _p = "\\r";
                  buf.val = `${buf.val}${_p}`;
                } else {
                  if (cu === 9) {
                    const _p = "\\t";
                    buf.val = `${buf.val}${_p}`;
                  } else {
                    if (cu < 32) {
                      const _p = "\\u00";
                      buf.val = `${buf.val}${_p}`;
                      const hi = cu >> 4 & 15;
                      const lo = cu & 15;
                      _M0IPB13StringBuilderPB6Logger11write__char(buf, hi < 10 ? 48 + hi | 0 : 87 + hi | 0);
                      _M0IPB13StringBuilderPB6Logger11write__char(buf, lo < 10 ? 48 + lo | 0 : 87 + lo | 0);
                    } else {
                      const _p = s.substring(i, i + 1 | 0);
                      buf.val = `${buf.val}${_p}`;
                    }
                  }
                }
              }
            }
          }
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
  return buf.val;
}
function _M0FP37xmatrix8web__mbt12shell__state24json__encode__str__array(items) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0IPB13StringBuilderPB6Logger11write__char(buf, 91);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < items.length) {
      if (i > 0) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 44);
      }
      const _p = _M0FP37xmatrix8web__mbt12shell__state20json__escape__string(i >>> 0 < items.length ? items[i] : $oob());
      buf.val = `${buf.val}${_p}`;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0IPB13StringBuilderPB6Logger11write__char(buf, 93);
  return buf.val;
}
function _M0FP37xmatrix8web__mbt12shell__state22make__json__tuple__key(parts) {
  return _M0FP37xmatrix8web__mbt12shell__state24json__encode__str__array(parts);
}
function _M0FP37xmatrix8web__mbt12shell__state36is__permanent__http__outbox__refusal(isApiError, status) {
  return isApiError && (status >= 400 && (status < 500 && (status !== 401 && (status !== 408 && status !== 429))));
}
function _M0FP37xmatrix8web__mbt12shell__state41ss__resolve__referenced__channel__indices(targetId, messages, allChannels) {
  let tid;
  if (targetId === undefined) {
    tid = "";
  } else {
    const _Some = targetId;
    tid = _Some;
  }
  const linkOriginIds = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < messages.length) {
      const m = i >>> 0 < messages.length ? messages[i] : $oob();
      if (m.isAgent) {
        const _bind = m.originChannelId;
        if (_bind === undefined) {
        } else {
          const _Some = _bind;
          const _oid = _Some;
          if (_oid.length > 0 && (!(_oid === tid) && !_M0FP37xmatrix8web__mbt12shell__state18buf__contains__str(linkOriginIds, _oid))) {
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(linkOriginIds, _oid);
          }
        }
      }
      const _bind = m.relaySourceChannelId;
      if (_bind === undefined) {
      } else {
        const _Some = _bind;
        const _sid = _Some;
        if (_sid.length > 0 && (!(_sid === tid) && !_M0FP37xmatrix8web__mbt12shell__state18buf__contains__str(linkOriginIds, _sid))) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(linkOriginIds, _sid);
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const matched = new _M0TPB5ArrayGiE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < allChannels.length) {
      const c = i >>> 0 < allChannels.length ? allChannels[i] : $oob();
      let isChildThread;
      if (tid.length > 0) {
        let _tmp$3;
        if (c.isThread) {
          const _bind = c.threadRootChannelId;
          let _tmp$4;
          if (_bind === undefined) {
            _tmp$4 = false;
          } else {
            const _Some = _bind;
            const _rid = _Some;
            _tmp$4 = _rid === tid;
          }
          _tmp$3 = _tmp$4;
        } else {
          _tmp$3 = false;
        }
        isChildThread = _tmp$3;
      } else {
        isChildThread = false;
      }
      if (isChildThread || _M0FP37xmatrix8web__mbt12shell__state18buf__contains__str(linkOriginIds, c.id)) {
        _M0MPC15array5Array4pushGiE(matched, i);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8web__mbt12shell__state21to__fixed__int__array(matched);
}
function _M0FP37xmatrix8web__mbt12shell__state44ss__plan__timeline__scroll__position__change(input) {
  if (!input.timelineActive) {
    return _M0FP37xmatrix8web__mbt12shell__state44ss__plan__timeline__scroll__position__changeN6recordS1802;
  }
  if (!input.pinned && input.standsWhereLanded) {
    return _M0FP37xmatrix8web__mbt12shell__state44ss__plan__timeline__scroll__position__changeN6recordS1803;
  }
  const withinStick = input.hasPendingChannelScroll || input.nowMs <= input.bottomStickUntilMs;
  if (withinStick) {
    if (input.pinned) {
      return _M0FP37xmatrix8web__mbt12shell__state44ss__plan__timeline__scroll__position__changeN6recordS1804;
    }
    return _M0FP37xmatrix8web__mbt12shell__state44ss__plan__timeline__scroll__position__changeN6recordS1805;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state24MbtTimelineScrollPosPlan(false, false, !input.pinned, false, true);
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__should__hold__timeline__bottom(input) {
  return input.hasRoot && (!input.hasEditorAboveReplies && (input.underfilledSpacerHeight <= 0.5 && (input.selectedChannelMatches && (!input.hasHash && (!input.hasPendingJump && (!input.hasLiveDocAddress && input.pinnedToBottom))))));
}
function _M0FP37xmatrix8web__mbt12shell__state37ss__plan__timeline__layout__pre__jump(input) {
  if (!input.hasSelectedChannelId) {
    return _M0FP37xmatrix8web__mbt12shell__state37ss__plan__timeline__layout__pre__jumpN4noOpS1809;
  }
  if (!input.hasPendingJumpForChannel && input.liveDocAddressKind === "section") {
    return _M0FP37xmatrix8web__mbt12shell__state37ss__plan__timeline__layout__pre__jumpN4noOpS1809;
  }
  const _bind = input.pendingChannelScrollChannelId;
  let scrollMatchesSelected;
  if (_bind === undefined) {
    scrollMatchesSelected = false;
  } else {
    const _Some = _bind;
    const _id = _Some;
    scrollMatchesSelected = _id === input.selectedChannelId;
  }
  let _tmp;
  if (scrollMatchesSelected) {
    let _tmp$2;
    if (input.liveDocAddressKind === "none") {
      let _tmp$3;
      if (input.hasOpeningEditTarget) {
        let _tmp$4;
        if (input.openingEditMessageId.length > 0) {
          let _tmp$5;
          if (input.hasOpeningEditSequence) {
            let _tmp$6;
            if (input.hasOlderMessages) {
              let _tmp$7;
              let _tmp$8;
              if (!input.hasPendingJumpForChannel) {
                _tmp$8 = true;
              } else {
                const _p = input.pendingJumpMessageId;
                const _p$2 = input.openingEditMessageId;
                _tmp$8 = !(_p === _p$2);
              }
              if (_tmp$8) {
                _tmp$7 = !input.openingEditInTimeline;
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
          _tmp$4 = _tmp$5;
        } else {
          _tmp$4 = false;
        }
        _tmp$3 = _tmp$4;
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
    return _M0FP37xmatrix8web__mbt12shell__state37ss__plan__timeline__layout__pre__jumpN6recordS1810;
  }
  if (scrollMatchesSelected && (input.loadingWorkspace || (input.loadingHistory || (input.timelineLength === 0 || (!input.hasScrollRoot || !input.timelineBelongsToSelected))))) {
    return _M0FP37xmatrix8web__mbt12shell__state37ss__plan__timeline__layout__pre__jumpN4noOpS1809;
  }
  if (!input.hasLatestTimelineItemId) {
    return _M0FP37xmatrix8web__mbt12shell__state37ss__plan__timeline__layout__pre__jumpN4noOpS1809;
  }
  const _bind$2 = input.lastTargetChannelId;
  let channelChanged;
  if (_bind$2 === undefined) {
    channelChanged = true;
  } else {
    const _Some = _bind$2;
    const _id = _Some;
    const _p = input.selectedChannelId;
    channelChanged = !(_id === _p);
  }
  let tailChanged;
  if (channelChanged) {
    tailChanged = true;
  } else {
    const _p = input.lastTargetItemId;
    const _p$2 = input.latestTimelineItemId;
    tailChanged = !(_p === _p$2);
  }
  const timelineRehydrated = input.previousTimelineLength === 0 && input.timelineLength > 0;
  if (input.hasPendingJumpForChannel && (input.pendingJumpSource === "preview" && (scrollMatchesSelected && (input.hasOpeningEditAttr || (input.isTailMessage || input.isSupersededPreview))))) {
    return new _M0TP37xmatrix8web__mbt12shell__state28MbtTimelineLayoutPreJumpPlan("cancel_preview_and_continue", channelChanged, tailChanged, timelineRehydrated, true);
  }
  return new _M0TP37xmatrix8web__mbt12shell__state28MbtTimelineLayoutPreJumpPlan("try_land_jump", channelChanged, tailChanged, timelineRehydrated, true);
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcome(input) {
  if (input.jumpOutcome === "opening") {
    return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1822;
  }
  if (input.jumpOutcome === "settling") {
    return new _M0TP37xmatrix8web__mbt12shell__state26MbtTimelineJumpOutcomePlan(input.hasPendingJumpForChannel ? "settle_jump" : "return_early", false, false, false);
  }
  if (input.jumpOutcome === "landed") {
    return new _M0TP37xmatrix8web__mbt12shell__state26MbtTimelineJumpOutcomePlan("landed", input.scrollMatchesSelected, !input.hasPendingJumpForChannel || input.pendingJumpMatchesCurrent, input.hasJumpTargetMessageId && (input.shouldHighlight && !input.isHeadingTarget));
  }
  if (!input.hasPendingJumpForChannel) {
    return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1823;
  }
  if (!input.targetIsLoaded) {
    const canSeekBySequence = input.hasEvidenceSequence && (input.evidenceSequence > 0 && (input.pendingJumpSource === "preview" || (!input.hasEarliestLoaded || input.evidenceSequence < input.earliestLoaded)));
    let _tmp;
    if (canSeekBySequence) {
      let _tmp$2;
      const _p = input.seekState;
      const _p$2 = "attempted";
      if (!(_p === _p$2)) {
        const _p$3 = input.seekState;
        const _p$4 = "in_flight";
        _tmp$2 = !(_p$3 === _p$4);
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1824;
    }
    if (canSeekBySequence && input.seekState === "in_flight") {
      return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1825;
    }
    if (input.hasOlderMessages) {
      return new _M0TP37xmatrix8web__mbt12shell__state26MbtTimelineJumpOutcomePlan(!input.olderLoading && !input.olderLoadFailed ? "load_older" : "return_early", false, false, false);
    }
    if (input.loadingHistory || (input.loadingWorkspace || (input.olderLoading || (input.historyRefreshInFlight || input.timelineLength === 0)))) {
      return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1826;
    }
    return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1827;
  }
  if (!input.loadingHistory && (!input.loadingWorkspace && (!input.olderLoading && !input.historyRefreshInFlight))) {
    return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1828;
  }
  return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcomeN6recordS1829;
}
function _M0FP37xmatrix8web__mbt12shell__state32ss__plan__timeline__tail__scroll(input) {
  if (input.matchesOpeningFocusOrEditorAbove) {
    return _M0FP37xmatrix8web__mbt12shell__state32ss__plan__timeline__tail__scrollN6recordS1832;
  }
  if (input.scrollMatchesSelected) {
    return new _M0TP37xmatrix8web__mbt12shell__state25MbtTimelineTailScrollPlan("land_pending_open", true, input.nowMs + input.bottomStickMs, true);
  }
  const channelOpenStillOwnsScroll = input.nowMs <= input.bottomStickUntilMs;
  if ((input.tailChanged || (input.timelineRehydrated || channelOpenStillOwnsScroll)) && input.pinnedToBottom) {
    const liveAppend = input.tailChanged && (!input.channelChanged && !input.timelineRehydrated);
    return new _M0TP37xmatrix8web__mbt12shell__state25MbtTimelineTailScrollPlan("follow_tail", !liveAppend, liveAppend ? 0 : input.nowMs + input.bottomStickMs, !liveAppend);
  }
  if (input.timelineRehydrated) {
    return new _M0TP37xmatrix8web__mbt12shell__state25MbtTimelineTailScrollPlan("restore_scroll_top", false, input.bottomStickUntilMs, false);
  }
  return new _M0TP37xmatrix8web__mbt12shell__state25MbtTimelineTailScrollPlan("noop", false, input.bottomStickUntilMs, false);
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__unsent__action(input) {
  if (input.hasLocalSave && (input.hasChannelId && input.hasMessageId)) {
    let _tmp;
    const _p = input.localStatus;
    const _p$2 = "failed";
    if (!(_p === _p$2)) {
      _tmp = true;
    } else {
      let _tmp$2;
      if (input.localFailure === "merge") {
        const _p$3 = input.action;
        const _p$4 = "discard";
        _tmp$2 = !(_p$3 === _p$4);
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    }
    if (_tmp) {
      return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__unsent__actionN6recordS1836;
    }
    if (input.action === "discard") {
      return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__unsent__actionN6recordS1837;
    }
    if (input.hasRecalledAt) {
      return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__unsent__actionN6recordS1838;
    }
    return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__unsent__actionN6recordS1839;
  }
  return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__unsent__actionN6recordS1840;
}
function _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__context(input) {
  if (!input.hasSelectedChannel || !input.selectedIsThread) {
    return _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__contextN6recordS1842;
  }
  const _bind = input.parentChannelId;
  let pid;
  if (_bind === undefined) {
    return _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__contextN6recordS1844;
  } else {
    const _Some = _bind;
    const _s = _Some;
    if (_s.length > 0) {
      pid = _s;
    } else {
      return _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__contextN6recordS1843;
    }
  }
  const _bind$2 = input.rootMessageId;
  let rid;
  if (_bind$2 === undefined) {
    return _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__contextN6recordS1846;
  } else {
    const _Some = _bind$2;
    const _s = _Some;
    if (_s.length > 0) {
      rid = _s;
    } else {
      return _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__contextN6recordS1845;
    }
  }
  if (input.rootAlreadyInThreadHistory) {
    return _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__contextN6recordS1847;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state29MbtThreadRootContextGuardPlan(true, pid, rid);
}
function _M0FP37xmatrix8web__mbt12shell__state32ss__plan__timeline__row__overlay(input) {
  if (input.hasLocal) {
    const localSave = input.hasFlushId && input.localStatus === "saving" ? "flushing" : input.localStatus;
    const showConflictingBody = input.localStatus === "failed" && (input.hasBaseBody && (input.localFailure === "unconfirmed" || (input.localFailure === "conflict" || input.rebaseConflict)));
    return new _M0TP37xmatrix8web__mbt12shell__state25MbtLocalSaveOverlayResult("local", localSave, showConflictingBody);
  }
  if (input.isWriting) {
    return _M0FP37xmatrix8web__mbt12shell__state32ss__plan__timeline__row__overlayN6recordS1857;
  }
  return _M0FP37xmatrix8web__mbt12shell__state32ss__plan__timeline__row__overlayN6recordS1858;
}
function _M0FP37xmatrix8web__mbt12shell__state30ss__plan__older__history__load(input) {
  if (!input.hasToken || (!input.hasSelectedChannel || (input.historyLength === 0 || (!input.hasOlderMessages || input.inFlightSameChannel)))) {
    return _M0FP37xmatrix8web__mbt12shell__state30ss__plan__older__history__loadN6recordS1862;
  }
  if (input.hasStagedPage && (!input.scrollingMovesNoRows || !input.hasScrollRoot)) {
    return _M0FP37xmatrix8web__mbt12shell__state30ss__plan__older__history__loadN6recordS1863;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state23MbtOlderHistoryLoadPlan("fetch_async", input.olderLoadFailed, !input.hasStagedPage);
}
function _M0FP37xmatrix8web__mbt12shell__state29ss__plan__older__page__commit(input) {
  return new _M0TP37xmatrix8web__mbt12shell__state22MbtOlderPageCommitPlan(input.hasOpenBundle && input.hasUserId, input.hasOlderCursor && (input.hasMore && !input.cursorAdvanced), !input.hasServerContentRevision);
}
function _M0FP37xmatrix8web__mbt12shell__state20ss__plan__jump__seek(input) {
  const canSeek = input.hasToken && (input.selectedMatchesChannel && (input.hasPendingJump && (input.pendingMatchesRequest && (input.pendingMatchesChannel && input.pendingMatchesMessage))));
  return new _M0TP37xmatrix8web__mbt12shell__state15MbtJumpSeekPlan(canSeek, input.sequence + 1);
}
function _M0FP37xmatrix8web__mbt12shell__state53ss__build__space__preferred__language__metadata__json(hasToken, hasSpace, existingMetadataJson, language) {
  if (!hasToken) {
    return _M0FP37xmatrix8web__mbt12shell__state53ss__build__space__preferred__language__metadata__jsonN6recordS1868;
  }
  if (!hasSpace) {
    return _M0FP37xmatrix8web__mbt12shell__state53ss__build__space__preferred__language__metadata__jsonN6recordS1869;
  }
  let parsed;
  _L: {
    _L$2: {
      let _bind;
      let _try_err;
      _L$3: {
        _L$4: {
          const _bind$2 = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(existingMetadataJson, 0, existingMetadataJson.length), 128, false, false);
          if (_bind$2.$tag === 1) {
            const _ok = _bind$2;
            _bind = _ok._0;
          } else {
            const _err = _bind$2;
            _try_err = _err._0;
            break _L$4;
          }
          break _L$3;
        }
        _bind = undefined;
      }
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          const _obj = _Object._0;
          const _bind$2 = [];
          const copy = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
          let _tmp = _obj.head;
          while (true) {
            const _p = _tmp;
            if (_p === undefined) {
              break;
            } else {
              const _p$2 = _p;
              const _p$3 = _p$2;
              const _p$4 = _p$3.key;
              const _p$5 = _p$3.value;
              const _p$6 = _p$3.next;
              _M0MPB3Map3setGsRPC14json4JsonE(copy, _p$4, _p$5);
              _tmp = _p$6;
              continue;
            }
          }
          parsed = copy;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    const _bind = [];
    parsed = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  }
  if (language.length > 0) {
    const defaultLocale = language === "zh" ? "zh-CN" : "en";
    const _bind = [];
    const localeObj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(localeObj, "defaultLocale", new _M0DTPC14json4Json6String(defaultLocale));
    const _p = "zh-CN";
    const _tmp = new _M0DTPC14json4Json6String(_p);
    const _p$2 = "en";
    const _p$3 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp, new _M0DTPC14json4Json6String(_p$2)], 2);
    _M0MPB3Map3setGsRPC14json4JsonE(localeObj, "supportedLocales", new _M0DTPC14json4Json5Array(_p$3));
    _M0MPB3Map3setGsRPC14json4JsonE(parsed, "locale", new _M0DTPC14json4Json6Object(localeObj));
    _M0MPB3Map3setGsRPC14json4JsonE(parsed, "preferredLanguage", new _M0DTPC14json4Json6String(language));
  } else {
    _M0MPB3Map6removeGsRPC14json4JsonE(parsed, "locale");
    _M0MPB3Map6removeGsRPC14json4JsonE(parsed, "preferredLanguage");
  }
  return new _M0TP37xmatrix8web__mbt12shell__state27MbtSpaceLanguagePatchResult(true, "", _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(parsed), false, 0, undefined));
}
function _M0FP37xmatrix8web__mbt12shell__state24ss__plan__rename__entity(input) {
  if (!input.hasToken || input.busy) {
    return _M0FP37xmatrix8web__mbt12shell__state24ss__plan__rename__entityN6recordS1891;
  }
  const nextName = input.stripHashes ? _M0FP37xmatrix8web__mbt12shell__state22strip__leading__hashes(input.rawName) : _M0FP37xmatrix8web__mbt12shell__state8trim__ws(input.rawName);
  if (nextName.length === 0) {
    return new _M0TP37xmatrix8web__mbt12shell__state19MbtRenameEntityPlan("error", input.emptyError, "");
  }
  return new _M0TP37xmatrix8web__mbt12shell__state19MbtRenameEntityPlan("proceed", "", nextName);
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__validate__administered__member(input) {
  if (!input.hasToken || !input.hasUser) {
    return _M0FP37xmatrix8web__mbt12shell__state34ss__validate__administered__memberN6recordS1894;
  }
  if (!input.hasSpace || !input.canInvite) {
    return _M0FP37xmatrix8web__mbt12shell__state34ss__validate__administered__memberN6recordS1895;
  }
  if (!input.hasMember) {
    return _M0FP37xmatrix8web__mbt12shell__state34ss__validate__administered__memberN6recordS1896;
  }
  if (input.memberRole === "owner") {
    return new _M0TP37xmatrix8web__mbt12shell__state27MbtAdministeredMemberResult(false, input.ownerRefusal);
  }
  return _M0FP37xmatrix8web__mbt12shell__state34ss__validate__administered__memberN6recordS1897;
}
function _M0FP37xmatrix8web__mbt12shell__state36ss__validate__invite__space__members(input) {
  if (!input.hasToken || !input.hasUser) {
    return _M0FP37xmatrix8web__mbt12shell__state36ss__validate__invite__space__membersN6recordS1899;
  }
  if (!input.hasSpace || !input.canInvite) {
    return _M0FP37xmatrix8web__mbt12shell__state36ss__validate__invite__space__membersN6recordS1900;
  }
  return _M0FP37xmatrix8web__mbt12shell__state36ss__validate__invite__space__membersN6recordS1901;
}
function _M0FP37xmatrix8web__mbt12shell__state23ss__plan__create__space(input) {
  if (!input.hasToken || input.creatingSpace) {
    return _M0FP37xmatrix8web__mbt12shell__state23ss__plan__create__spaceN6recordS1903;
  }
  let raw;
  let clearStateInput;
  _L: {
    const _bind = input.nameOverride;
    if (_bind === undefined) {
      raw = input.stateSpaceName;
      clearStateInput = true;
      break _L;
    } else {
      const _Some = _bind;
      const _o = _Some;
      raw = _o;
      clearStateInput = false;
      break _L;
    }
  }
  const name = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(raw);
  if (name.length === 0) {
    return _M0FP37xmatrix8web__mbt12shell__state23ss__plan__create__spaceN6recordS1904;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state18MbtCreateSpacePlan("create", "", name, clearStateInput);
}
function _M0FP37xmatrix8web__mbt12shell__state29ss__plan__start__blank__space(hasToken, creatingSpace, nameOverride) {
  if (!hasToken || creatingSpace) {
    return _M0FP37xmatrix8web__mbt12shell__state29ss__plan__start__blank__spaceN6recordS1913;
  }
  let trimmed;
  if (nameOverride === undefined) {
    trimmed = "";
  } else {
    const _Some = nameOverride;
    const _s = _Some;
    trimmed = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(_s);
  }
  if (trimmed.length > 0) {
    return new _M0TP37xmatrix8web__mbt12shell__state22MbtStartBlankSpacePlan("create_named", trimmed);
  }
  return _M0FP37xmatrix8web__mbt12shell__state29ss__plan__start__blank__spaceN6recordS1914;
}
function _M0FP37xmatrix8web__mbt12shell__state29ss__plan__internal__app__link(input) {
  if (input.hasPageLink) {
    const _bind = input.pageLinkPageId;
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _pid = _Some;
      if (_pid.length > 0) {
        return _M0FP37xmatrix8web__mbt12shell__state29ss__plan__internal__app__linkN6recordS1921;
      }
    }
    const _bind$2 = input.pageLinkPublicId;
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _pubId = _Some;
      if (_pubId.length > 0) {
        return _M0FP37xmatrix8web__mbt12shell__state29ss__plan__internal__app__linkN6recordS1922;
      }
    }
  }
  if (input.hasChannelLink) {
    return _M0FP37xmatrix8web__mbt12shell__state29ss__plan__internal__app__linkN6recordS1923;
  }
  return _M0FP37xmatrix8web__mbt12shell__state29ss__plan__internal__app__linkN6recordS1924;
}
function _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolution(input) {
  if (input.foundLocally) {
    return _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1932;
  }
  if (!input.hasToken) {
    if (input.hasFallbackHref && input.hasPublicId) {
      return _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1933;
    }
    return _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1934;
  }
  if (input.hasPublicId) {
    return _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1935;
  }
  if (input.hasCurrentSpaceId) {
    if (_M0FP37xmatrix8web__mbt12shell__state16is__uuid__string(input.channelKey)) {
      return _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1936;
    }
    return _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1937;
  }
  return _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolutionN6recordS1938;
}
function _M0FP37xmatrix8web__mbt12shell__state35ss__plan__create__new__conversation(input) {
  if (!input.hasToken || (!input.hasUser || !input.hasCurrentSpaceId)) {
    return _M0FP37xmatrix8web__mbt12shell__state35ss__plan__create__new__conversationN6recordS1940;
  }
  const _bind = input.userName;
  let memberName;
  if (_bind === undefined) {
    const _bind$2 = input.userEmail;
    if (_bind$2 === undefined) {
      memberName = "Human";
    } else {
      const _Some = _bind$2;
      const _e = _Some;
      memberName = _e.length > 0 ? _e : "Human";
    }
  } else {
    const _Some = _bind;
    const _n = _Some;
    if (_n.length > 0) {
      memberName = _n;
    } else {
      const _bind$2 = input.userEmail;
      if (_bind$2 === undefined) {
        memberName = "Human";
      } else {
        const _Some$2 = _bind$2;
        const _e = _Some$2;
        memberName = _e.length > 0 ? _e : "Human";
      }
    }
  }
  const _bind$2 = input.customName;
  let explicitName;
  if (_bind$2 === undefined) {
    explicitName = "";
  } else {
    const _Some = _bind$2;
    const _c = _Some;
    explicitName = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(_c);
  }
  return new _M0TP37xmatrix8web__mbt12shell__state28MbtCreateNewConversationPlan(true, "", memberName, explicitName, explicitName.length > 0, input.isExtensionCompanion, input.isExtensionCompanion || input.hasStandbyCollaborator);
}
function _M0FP37xmatrix8web__mbt12shell__state36ss__plan__embed__start__conversation(input) {
  if (input.alreadyClaimed) {
    return _M0FP37xmatrix8web__mbt12shell__state36ss__plan__embed__start__conversationN6recordS1956;
  }
  const _bind = input.startSpaceId;
  let targetSpaceId;
  if (_bind === undefined) {
    const _bind$2 = input.currentSpaceId;
    if (_bind$2 === undefined) {
      targetSpaceId = "";
    } else {
      const _Some = _bind$2;
      targetSpaceId = _Some;
    }
  } else {
    const _Some = _bind;
    const _s = _Some;
    if (_s.length > 0) {
      targetSpaceId = _s;
    } else {
      const _bind$2 = input.currentSpaceId;
      if (_bind$2 === undefined) {
        targetSpaceId = "";
      } else {
        const _Some$2 = _bind$2;
        targetSpaceId = _Some$2;
      }
    }
  }
  if (!input.hasToken || (!input.hasUser || targetSpaceId.length === 0)) {
    return _M0FP37xmatrix8web__mbt12shell__state36ss__plan__embed__start__conversationN6recordS1957;
  }
  const _bind$2 = input.userName;
  let memberName;
  if (_bind$2 === undefined) {
    const _bind$3 = input.userEmail;
    if (_bind$3 === undefined) {
      memberName = "Human";
    } else {
      const _Some = _bind$3;
      const _e = _Some;
      memberName = _e.length > 0 ? _e : "Human";
    }
  } else {
    const _Some = _bind$2;
    const _n = _Some;
    if (_n.length > 0) {
      memberName = _n;
    } else {
      const _bind$3 = input.userEmail;
      if (_bind$3 === undefined) {
        memberName = "Human";
      } else {
        const _Some$2 = _bind$3;
        const _e = _Some$2;
        memberName = _e.length > 0 ? _e : "Human";
      }
    }
  }
  const _bind$3 = input.startTitle;
  let hasTitle;
  if (_bind$3 === undefined) {
    hasTitle = false;
  } else {
    const _Some = _bind$3;
    const _t = _Some;
    hasTitle = _t.length > 0;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state17MbtEmbedStartPlan(hasTitle ? "start_with_title" : "start_with_body", targetSpaceId, memberName);
}
function _M0FP37xmatrix8web__mbt12shell__state27ss__plan__embed__open__path(path) {
  if (path === "/app/new" || path === "/app") {
    return new _M0TP37xmatrix8web__mbt12shell__state16MbtEmbedOpenPlan("new_conversation", undefined);
  }
  const hashIdx = _M0FP37xmatrix8web__mbt12shell__state14str__index__of(path, "#", 0);
  const base = hashIdx >= 0 ? path.substring(0, hashIdx) : path;
  const idx = _M0FP37xmatrix8web__mbt12shell__state14str__index__of(base, _M0FP37xmatrix8web__mbt12shell__state27ss__plan__embed__open__pathN6markerS1981, 0);
  if (idx < 0) {
    return new _M0TP37xmatrix8web__mbt12shell__state16MbtEmbedOpenPlan("open_link", undefined);
  }
  const rest = base.substring(idx + _M0FP37xmatrix8web__mbt12shell__state27ss__plan__embed__open__pathN6markerS1981.length | 0, base.length);
  if (rest.length === 0) {
    return new _M0TP37xmatrix8web__mbt12shell__state16MbtEmbedOpenPlan("open_link", undefined);
  }
  return new _M0TP37xmatrix8web__mbt12shell__state16MbtEmbedOpenPlan("open_link", rest);
}
function _M0FP37xmatrix8web__mbt12shell__state36ss__can__update__channel__visibility(input) {
  if (input.hasToken) {
    let _tmp;
    if (!input.updatingVisibility) {
      const _p = input.currentMode;
      const _p$2 = input.nextMode;
      _tmp = !(_p === _p$2);
    } else {
      _tmp = false;
    }
    return _tmp;
  } else {
    return false;
  }
}
function _M0FP37xmatrix8web__mbt12shell__state41ss__should__seed__empty__created__channel(input) {
  return input.historyHeadSequence === 0 && !input.historyBookHasChannel;
}
function _M0FP37xmatrix8web__mbt12shell__state39ss__plan__begin__conversation__recovery(input) {
  if (input.hasConfirmed) {
    return _M0FP37xmatrix8web__mbt12shell__state39ss__plan__begin__conversation__recoveryN6recordS1989;
  }
  if (input.hasResolveResult && _M0FP37xmatrix8web__mbt12shell__state36is__permanent__http__outbox__refusal(input.isApiError, input.apiErrorStatus)) {
    return _M0FP37xmatrix8web__mbt12shell__state39ss__plan__begin__conversation__recoveryN6recordS1990;
  }
  return _M0FP37xmatrix8web__mbt12shell__state39ss__plan__begin__conversation__recoveryN6recordS1991;
}
function _M0FP37xmatrix8web__mbt12shell__state23ss__plan__startup__gate(input) {
  const _bind = input.channelKey;
  let hasChannelKey;
  if (_bind === undefined) {
    hasChannelKey = false;
  } else {
    const _Some = _bind;
    const _s = _Some;
    hasChannelKey = _s.length > 0;
  }
  const _bind$2 = input.legacyChannelId;
  let hasLegacyId;
  if (_bind$2 === undefined) {
    hasLegacyId = false;
  } else {
    const _Some = _bind$2;
    const _s = _Some;
    hasLegacyId = _s.length > 0;
  }
  const hasChannelRoute = hasChannelKey || hasLegacyId;
  const isMessagesChannelRoute = input.routeView === "messages" && hasChannelRoute;
  const _bind$3 = input.exactRouteHistoryId;
  let startupHistoryChannelId;
  if (_bind$3 === undefined) {
    startupHistoryChannelId = input.routeChannelId;
  } else {
    const _Some = _bind$3;
    const _s = _Some;
    startupHistoryChannelId = _s.length > 0 ? _s : input.routeChannelId;
  }
  const _bind$4 = input.userId;
  let uid;
  if (_bind$4 === undefined) {
    uid = "";
  } else {
    const _Some = _bind$4;
    uid = _Some;
  }
  const hasAuth = input.hasToken && uid.length > 0;
  const _bind$5 = input.resolvedSpaceId;
  let resolvedSpaceStr;
  if (_bind$5 === undefined) {
    resolvedSpaceStr = "";
  } else {
    const _Some = _bind$5;
    resolvedSpaceStr = _Some;
  }
  const hasResolvedSpace = resolvedSpaceStr.length > 0;
  let startupCatalogKey;
  if (hasAuth) {
    const _bind$6 = input.resolvedSpaceId;
    let spaceJson;
    if (_bind$6 === undefined) {
      spaceJson = "null";
    } else {
      const _Some = _bind$6;
      const _s = _Some;
      spaceJson = _M0FP37xmatrix8web__mbt12shell__state20json__escape__string(_s);
    }
    startupCatalogKey = `[${_M0FP37xmatrix8web__mbt12shell__state20json__escape__string(uid)},${spaceJson}]`;
  } else {
    startupCatalogKey = undefined;
  }
  let startupGateKey;
  if (hasAuth) {
    if (input.view === "messages") {
      if (isMessagesChannelRoute) {
        const _bind$6 = input.channelKey;
        let ckJson;
        if (_bind$6 === undefined) {
          ckJson = "null";
        } else {
          const _Some = _bind$6;
          const _s = _Some;
          ckJson = _M0FP37xmatrix8web__mbt12shell__state20json__escape__string(_s);
        }
        const _bind$7 = input.legacyChannelId;
        let legJson;
        if (_bind$7 === undefined) {
          legJson = "null";
        } else {
          const _Some = _bind$7;
          const _s = _Some;
          legJson = _M0FP37xmatrix8web__mbt12shell__state20json__escape__string(_s);
        }
        startupGateKey = `[${_M0FP37xmatrix8web__mbt12shell__state20json__escape__string(uid)},${ckJson},${legJson}]`;
      } else {
        startupGateKey = startupCatalogKey;
      }
    } else {
      startupGateKey = input.view === "pages" ? `[\"pages\",${_M0FP37xmatrix8web__mbt12shell__state20json__escape__string(uid)},${_M0FP37xmatrix8web__mbt12shell__state20json__escape__string(resolvedSpaceStr)}]` : undefined;
    }
  } else {
    startupGateKey = undefined;
  }
  const _bind$6 = input.settledStartupCatalogKey;
  let settledMatches;
  if (startupCatalogKey === undefined) {
    settledMatches = false;
  } else {
    const _Some = startupCatalogKey;
    const _a = _Some;
    if (_bind$6 === undefined) {
      settledMatches = false;
    } else {
      const _Some$2 = _bind$6;
      const _b = _Some$2;
      settledMatches = _a === _b;
    }
  }
  const _bind$7 = input.selectedChannelId;
  let selectedMatchesStartup;
  if (_bind$7 === undefined) {
    selectedMatchesStartup = startupHistoryChannelId === undefined;
  } else {
    const _Some = _bind$7;
    const _a = _Some;
    if (startupHistoryChannelId === undefined) {
      selectedMatchesStartup = false;
    } else {
      const _Some$2 = startupHistoryChannelId;
      const _b = _Some$2;
      selectedMatchesStartup = _a === _b;
    }
  }
  const startupBackgroundReady = input.view === "pages" ? input.hasMobileFixture || (input.hasSpacesError || input.spacesAuthorityReady && (input.spaceCount === 0 || hasResolvedSpace)) : isMessagesChannelRoute ? input.hasHistoryError || selectedMatchesStartup && !input.loadingHistory : input.hasMobileFixture || (input.hasSpacesError || (input.spacesAuthorityReady && input.spaceCount === 0 || hasResolvedSpace && settledMatches));
  return new _M0TP37xmatrix8web__mbt12shell__state18MbtStartupGatePlan(hasChannelRoute, isMessagesChannelRoute, startupHistoryChannelId, startupCatalogKey, startupGateKey, startupBackgroundReady);
}
function _M0FP37xmatrix8web__mbt12shell__state25ss__plan__focus__dispatch(input) {
  const focusedChannelId = input.conversationViewOpen && !input.selectedChannelCreating ? input.selectedChannelId : undefined;
  const immediateDispatch = !(focusedChannelId === undefined);
  const _bind = input.lastRequestChannelId;
  let sameChannel;
  if (_bind === undefined) {
    sameChannel = focusedChannelId === undefined;
  } else {
    const _Some = _bind;
    const _a = _Some;
    if (focusedChannelId === undefined) {
      sameChannel = false;
    } else {
      const _Some$2 = focusedChannelId;
      const _b = _Some$2;
      sameChannel = _a === _b;
    }
  }
  const skipDuplicate = input.hasLastRequest && (input.sameSocket && sameChannel);
  const _bind$2 = input.lastRequestChannelId;
  let hadFocusedBefore;
  if (_bind$2 === undefined) {
    hadFocusedBefore = false;
  } else {
    const _Some = _bind$2;
    const _s = _Some;
    hadFocusedBefore = _s.length > 0;
  }
  const leavingFocusedChannel = input.hasLastRequest && (hadFocusedBefore && !immediateDispatch);
  const shouldMobileLeaveReconcile = !skipDuplicate && (leavingFocusedChannel && (input.relayConnected && (input.isMobilePowerClient && input.nowMs - input.lastMobileLeaveReconcileAtMs >= 15000)));
  return new _M0TP37xmatrix8web__mbt12shell__state20MbtFocusDispatchPlan(focusedChannelId, immediateDispatch, skipDuplicate, leavingFocusedChannel, shouldMobileLeaveReconcile);
}
function _M0FP37xmatrix8web__mbt12shell__state25ss__plan__workspace__load(input) {
  if (input.hasMobileFixture) {
    return _M0FP37xmatrix8web__mbt12shell__state25ss__plan__workspace__loadN6recordS2059;
  }
  if (!input.hasToken) {
    return _M0FP37xmatrix8web__mbt12shell__state25ss__plan__workspace__loadN6recordS2060;
  }
  if (input.hasPrimaryError) {
    return new _M0TP37xmatrix8web__mbt12shell__state20MbtWorkspaceLoadPlan("error", input.spacesPending, false, false, false);
  }
  return new _M0TP37xmatrix8web__mbt12shell__state20MbtWorkspaceLoadPlan("apply_data", input.spacesPending, input.hasProjectsData, input.hasEventsData, input.hasSpacesData);
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__plan__route__selection__change(input) {
  const _bind = input.prevChannelId;
  const _bind$2 = input.nextChannelId;
  let chSame;
  if (_bind === undefined) {
    chSame = _bind$2 === undefined;
  } else {
    const _Some = _bind;
    const _a = _Some;
    if (_bind$2 === undefined) {
      chSame = false;
    } else {
      const _Some$2 = _bind$2;
      const _b = _Some$2;
      chSame = _a === _b;
    }
  }
  const _bind$3 = input.prevSpaceId;
  const _bind$4 = input.nextSpaceId;
  let spSame;
  if (_bind$3 === undefined) {
    spSame = _bind$4 === undefined;
  } else {
    const _Some = _bind$3;
    const _a = _Some;
    if (_bind$4 === undefined) {
      spSame = false;
    } else {
      const _Some$2 = _bind$4;
      const _b = _Some$2;
      spSame = _a === _b;
    }
  }
  let routeSelectionChanged;
  if (!chSame) {
    routeSelectionChanged = true;
  } else {
    let _tmp;
    if (!spSame) {
      _tmp = true;
    } else {
      const _p = input.prevView;
      const _p$2 = input.nextView;
      _tmp = !(_p === _p$2);
    }
    routeSelectionChanged = _tmp;
  }
  const routeNamesChannel = input.hasChannelKey || (input.hasLegacyChannelId || input.hasConversationKey);
  const _bind$5 = input.nextChannelId;
  let effectiveRouteChannelId;
  if (_bind$5 === undefined) {
    effectiveRouteChannelId = input.cachedRouteChannelId;
  } else {
    const _Some = _bind$5;
    const _id = _Some;
    effectiveRouteChannelId = _id;
  }
  const _bind$6 = input.nextChannelId;
  const appendCachedChannel = _bind$6 === undefined ? input.hasCachedRouteChannel : false;
  return new _M0TP37xmatrix8web__mbt12shell__state25MbtRouteSelectionDiffPlan(routeSelectionChanged, routeSelectionChanged, routeNamesChannel, effectiveRouteChannelId, appendCachedChannel);
}
function _M0FP37xmatrix8web__mbt12shell__state36ss__plan__last__conversation__reopen(input) {
  if (!input.hasUserId || input.alreadyChecked) {
    return _M0FP37xmatrix8web__mbt12shell__state36ss__plan__last__conversation__reopenN6recordS2085;
  }
  const _p = input.currentLocation;
  const _p$2 = "/app";
  if (!(_p === _p$2)) {
    return _M0FP37xmatrix8web__mbt12shell__state36ss__plan__last__conversation__reopenN6recordS2086;
  }
  const _bind = input.savedAddress;
  if (_bind === undefined) {
    return _M0FP37xmatrix8web__mbt12shell__state36ss__plan__last__conversation__reopenN6recordS2088;
  } else {
    const _Some = _bind;
    const _addr = _Some;
    return _addr.length > 0 ? new _M0TP37xmatrix8web__mbt12shell__state29MbtLastConversationReopenPlan(true, true, _addr) : _M0FP37xmatrix8web__mbt12shell__state36ss__plan__last__conversation__reopenN6recordS2087;
  }
}
function _M0FP37xmatrix8web__mbt12shell__state42ss__plan__reopened__conversation__fallback(input) {
  const _bind = input.reopenedAddress;
  if (_bind === undefined) {
    return _M0FP37xmatrix8web__mbt12shell__state42ss__plan__reopened__conversation__fallbackN6recordS2094;
  } else {
    const _Some = _bind;
    const _reopened = _Some;
    let _tmp;
    if (!input.hasHistoryError) {
      _tmp = true;
    } else {
      const _p = input.browserPath;
      _tmp = !(_p === _reopened);
    }
    if (_tmp) {
      return _M0FP37xmatrix8web__mbt12shell__state42ss__plan__reopened__conversation__fallbackN6recordS2093;
    }
    const idx = _M0FP37xmatrix8web__mbt12shell__state24str__last__index__of__cu(_reopened, 47);
    const listPath = idx >= 0 ? _reopened.substring(0, idx) : _reopened;
    return new _M0TP37xmatrix8web__mbt12shell__state23MbtReopenedFallbackPlan(true, listPath);
  }
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__plan__working__space__redirect(input) {
  if (input.alreadyRedirected || input.spaceIds.length === 0) {
    return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__working__space__redirectN6recordS2101;
  }
  let _tmp;
  if (input.hasRouteSpaceId) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (input.hasLegacyChannelId) {
      _tmp$2 = true;
    } else {
      let _tmp$3;
      const _p = input.routeView;
      const _p$2 = "messages";
      if (!(_p === _p$2)) {
        _tmp$3 = true;
      } else {
        const _p$3 = input.liveRouteView;
        const _p$4 = "messages";
        _tmp$3 = !(_p$3 === _p$4);
      }
      _tmp$2 = _tmp$3;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__working__space__redirectN6recordS2102;
  }
  const _bind = input.workingSpaceId;
  let target;
  if (_bind === undefined) {
    target = "";
  } else {
    const _Some = _bind;
    const _id = _Some;
    target = _id.length > 0 && _M0FP37xmatrix8web__mbt12shell__state20array__contains__str(input.spaceIds, _id) ? _id : "";
  }
  const _bind$2 = input.workingSpaceId;
  let hasWorking;
  if (_bind$2 === undefined) {
    hasWorking = false;
  } else {
    const _Some = _bind$2;
    const _id = _Some;
    hasWorking = _id.length > 0;
  }
  if (!hasWorking && !input.workingSpaceLoaded) {
    return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__working__space__redirectN6recordS2103;
  }
  if (target.length === 0) {
    return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__working__space__redirectN6recordS2104;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state27MbtWorkingSpaceRedirectPlan(true, true, target);
}
function _M0FP37xmatrix8web__mbt12shell__state31ss__plan__canonical__path__sync(input) {
  if (!input.hasCurrentSpaceId || input.location === input.canonicalPath) {
    return _M0FP37xmatrix8web__mbt12shell__state31ss__plan__canonical__path__syncN6recordS2114;
  }
  const target = input.includeHash ? `${input.canonicalPath}${input.liveHash}` : input.canonicalPath;
  return new _M0TP37xmatrix8web__mbt12shell__state24MbtCanonicalPathSyncPlan(true, target, input.canonicalPath);
}
function _M0FP37xmatrix8web__mbt12shell__state37ss__view__preserves__return__location(view) {
  return view === "admin" || (view === "settings" || (view === "apps" || (view === "team" || view === "import")));
}
function _M0FP37xmatrix8web__mbt12shell__state38ss__should__auto__open__desktop__setup(input) {
  return input.hasDesktopBridge && (input.hasToken && (input.hasSetupStatus && (!input.hasCompletedAt && (!input.alreadyAutoOpened && input.hasCurrentSpaceId))));
}
function _M0FP37xmatrix8web__mbt12shell__state26ss__audit__revoked__spaces(input) {
  if (!input.spacesLoaded) {
    return new _M0TP37xmatrix8web__mbt12shell__state27MbtRevokedSpacesAuditResult(false, "", []);
  }
  const _bind = input.selectedChannelSpaceId;
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _sid = _Some;
    if (_sid.length > 0 && !_M0FP37xmatrix8web__mbt12shell__state20array__contains__str(input.authorizedSpaceIds, _sid)) {
      return new _M0TP37xmatrix8web__mbt12shell__state27MbtRevokedSpacesAuditResult(true, _sid, []);
    }
  }
  const revoked = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < input.cachedChannelSpaceIds.length) {
      const _tmp$2 = input.cachedChannelSpaceIds;
      const sid = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
      if (sid.length > 0 && (!_M0FP37xmatrix8web__mbt12shell__state20array__contains__str(input.authorizedSpaceIds, sid) && !_M0FP37xmatrix8web__mbt12shell__state18buf__contains__str(revoked, sid))) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(revoked, sid);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt12shell__state27MbtRevokedSpacesAuditResult(false, "", _M0FP37xmatrix8web__mbt12shell__state21to__fixed__str__array(revoked));
}
function _M0FP37xmatrix8web__mbt12shell__state29ss__is__history__cache__shown(input) {
  const _bind = input.selectedChannelId;
  let selectedId;
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _id = _Some;
    if (_id.length > 0) {
      selectedId = _id;
    } else {
      return false;
    }
  }
  if (input.channelId === selectedId) {
    return true;
  }
  if (!input.hasChannel) {
    return false;
  }
  if (input.channelIsThread) {
    const _bind$2 = input.channelThreadRootId;
    let _tmp;
    if (_bind$2 === undefined) {
      _tmp = false;
    } else {
      const _Some = _bind$2;
      const _rootId = _Some;
      _tmp = _rootId === selectedId;
    }
    return _tmp;
  }
  if (!input.hasSelectedChannel) {
    return true;
  }
  const _bind$2 = input.selectedThreadRootId;
  if (_bind$2 === undefined) {
    return false;
  } else {
    const _Some = _bind$2;
    const _rootId = _Some;
    return _rootId === input.channelId;
  }
}
function _M0FP37xmatrix8web__mbt12shell__state42ss__plan__agent__trace__channel__reconcile(input) {
  const _bind = input.targetChannelId;
  let targetAllowed;
  if (_bind === undefined) {
    targetAllowed = true;
  } else {
    const _Some = _bind;
    const _cid = _Some;
    targetAllowed = _cid.length > 0 ? _M0FP37xmatrix8web__mbt12shell__state20array__contains__str(input.allowedChannelIds, _cid) : true;
  }
  if (input.hasCurrentTarget && !targetAllowed) {
    return new _M0TP37xmatrix8web__mbt12shell__state26MbtAgentTraceReconcilePlan(input.revalidateAll, true, true, true, false);
  }
  if (input.hasCurrentTarget && input.revalidateAll) {
    return _M0FP37xmatrix8web__mbt12shell__state42ss__plan__agent__trace__channel__reconcileN6recordS2138;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state26MbtAgentTraceReconcilePlan(input.revalidateAll, false, false, false, false);
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__plan__agent__trace__invalidate(input) {
  if (input.affectedChannelIds.length === 0) {
    return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__agent__trace__invalidateN6recordS2144;
  }
  if (!input.hasCurrentTarget) {
    return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__agent__trace__invalidateN6recordS2145;
  }
  const _bind = input.targetChannelId;
  let targetHasChannel;
  if (_bind === undefined) {
    targetHasChannel = false;
  } else {
    const _Some = _bind;
    const _cid = _Some;
    targetHasChannel = _cid.length > 0;
  }
  const _bind$2 = input.targetChannelId;
  let targetAffected;
  if (_bind$2 === undefined) {
    targetAffected = true;
  } else {
    const _Some = _bind$2;
    const _cid = _Some;
    targetAffected = _cid.length > 0 ? _M0FP37xmatrix8web__mbt12shell__state20array__contains__str(input.affectedChannelIds, _cid) : true;
  }
  if (!targetAffected) {
    return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__agent__trace__invalidateN6recordS2146;
  }
  const closeTarget = input.currentTargetAction === "close" && targetHasChannel;
  return new _M0TP37xmatrix8web__mbt12shell__state27MbtAgentTraceInvalidatePlan(true, true, true, closeTarget, !closeTarget);
}
function _M0FP37xmatrix8web__mbt12shell__state32ss__can__prewarm__older__history(input) {
  return input.hasToken && (input.hasSelectedChannelId && (input.conversationViewOpen && (!input.loadingHistory && (input.hasOlderMessages && (input.hasBeforePosition && (input.canPrefetchInBackground && input.historyChannelMatchesSelected))))));
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__derive__embed__display__state(input) {
  const pendingSendCount = input.creatingChannelCount + input.pendingOutgoingCount | 0;
  const selectedChannelHasDisplayedRows = input.hasSelectedChannel && (input.historyRenderAuthorized || (input.historyLength > 0 || input.hasOutgoingForSelected));
  const announceChannelDisplayed = input.isExtensionCompanion && (!input.isExtensionInlinePopover && selectedChannelHasDisplayedRows);
  return new _M0TP37xmatrix8web__mbt12shell__state20MbtEmbedDisplayState(pendingSendCount, input.isExtensionInlinePopover, selectedChannelHasDisplayedRows, announceChannelDisplayed);
}
function _M0FP37xmatrix8web__mbt12shell__state27ss__plan__app__view__change(input) {
  const keepSelectedChannel = input.nextView === "messages" && (input.currentView === "messages" && !input.hasSelectedPageId);
  let keepSelectedPage;
  if (!input.isMobileViewport) {
    const _p = input.nextView;
    const _p$2 = "messages";
    keepSelectedPage = !(_p === _p$2);
  } else {
    keepSelectedPage = false;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state20MbtAppViewChangePlan(keepSelectedChannel, keepSelectedPage, !keepSelectedPage, !keepSelectedChannel, !keepSelectedChannel);
}
function _M0FP37xmatrix8web__mbt12shell__state30ss__plan__open__human__profile(input) {
  const _bind = input.targetUserId;
  let profileUserId;
  if (_bind === undefined) {
    profileUserId = undefined;
  } else {
    const _Some = _bind;
    const _uid = _Some;
    if (_uid.length === 0) {
      profileUserId = undefined;
    } else {
      const _bind$2 = input.currentUserId;
      let sameAsSelf;
      if (_bind$2 === undefined) {
        sameAsSelf = false;
      } else {
        const _Some$2 = _bind$2;
        const _cur = _Some$2;
        sameAsSelf = _cur === _uid;
      }
      profileUserId = sameAsSelf ? undefined : _uid;
    }
  }
  const _bind$2 = input.targetSpaceId;
  let switchSpaceId;
  if (_bind$2 === undefined) {
    switchSpaceId = "";
  } else {
    const _Some = _bind$2;
    const _sid = _Some;
    if (_sid.length === 0) {
      switchSpaceId = "";
    } else {
      const _bind$3 = input.currentSpaceId;
      let sameSpace;
      if (_bind$3 === undefined) {
        sameSpace = false;
      } else {
        const _Some$2 = _bind$3;
        const _cur = _Some$2;
        sameSpace = _cur === _sid;
      }
      switchSpaceId = sameSpace ? "" : _sid;
    }
  }
  return new _M0TP37xmatrix8web__mbt12shell__state23MbtOpenHumanProfilePlan(profileUserId, switchSpaceId.length === 0, switchSpaceId);
}
function _M0FP37xmatrix8web__mbt12shell__state32ss__plan__remote__history__apply(input) {
  if (input.incomingCount === 0) {
    return _M0FP37xmatrix8web__mbt12shell__state32ss__plan__remote__history__applyN6recordS2182;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state25MbtRemoteHistoryApplyPlan(true, input.hasClientMessageId && input.hasFirstConfirmedId, input.hasClientMessageId, input.anyBeforeHeldCursor, input.hasUserId && input.isSelectedChannel);
}
function _M0FP37xmatrix8web__mbt12shell__state30is__uri__component__unreserved(cu) {
  return cu >= 65 && cu <= 90 || (cu >= 97 && cu <= 122 || (cu >= 48 && cu <= 57 || (cu === 45 || (cu === 95 || (cu === 46 || (cu === 33 || (cu === 126 || (cu === 42 || (cu === 39 || (cu === 40 || cu === 41))))))))));
}
function _M0FP37xmatrix8web__mbt12shell__state17hex__upper__digit(n) {
  const d = n & 15;
  return d < 10 ? 48 + d | 0 : 55 + d | 0;
}
function _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, byte) {
  _M0IPB13StringBuilderPB6Logger11write__char(buf, 37);
  _M0IPB13StringBuilderPB6Logger11write__char(buf, _M0FP37xmatrix8web__mbt12shell__state17hex__upper__digit(byte >> 4 & 15));
  _M0IPB13StringBuilderPB6Logger11write__char(buf, _M0FP37xmatrix8web__mbt12shell__state17hex__upper__digit(byte & 15));
}
function _M0FP37xmatrix8web__mbt12shell__state22encode__uri__component(s) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = s.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const cu = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (cu < 128 && _M0FP37xmatrix8web__mbt12shell__state30is__uri__component__unreserved(cu)) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, cu);
        i = i + 1 | 0;
      } else {
        if (cu < 128) {
          _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, cu);
          i = i + 1 | 0;
        } else {
          if (cu < 2048) {
            _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, 192 | cu >> 6);
            _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, 128 | cu & 63);
            i = i + 1 | 0;
          } else {
            if (cu >= 55296 && (cu <= 56319 && (i + 1 | 0) < len)) {
              const _tmp$2 = i + 1 | 0;
              const lo = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
              if (lo >= 56320 && lo <= 57343) {
                const cp = (65536 + (cu - 55296 << 10) | 0) + (lo - 56320 | 0) | 0;
                _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, 240 | cp >> 18);
                _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, 128 | cp >> 12 & 63);
                _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, 128 | cp >> 6 & 63);
                _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, 128 | cp & 63);
                i = i + 2 | 0;
              } else {
                _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, 224 | cu >> 12);
                _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, 128 | cu >> 6 & 63);
                _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, 128 | cu & 63);
                i = i + 1 | 0;
              }
            } else {
              _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, 224 | cu >> 12);
              _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, 128 | cu >> 6 & 63);
              _M0FP37xmatrix8web__mbt12shell__state16write__pct__byte(buf, 128 | cu & 63);
              i = i + 1 | 0;
            }
          }
        }
      }
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt12shell__state31ss__build__embed__channel__path(spaceId, channelId) {
  return `/app/${_M0FP37xmatrix8web__mbt12shell__state22encode__uri__component(spaceId)}/channels/${_M0FP37xmatrix8web__mbt12shell__state22encode__uri__component(channelId)}`;
}
function _M0FP37xmatrix8web__mbt12shell__state32ss__build__history__preload__key(userId, accessToken, channelId) {
  let uJson;
  if (userId === undefined) {
    uJson = "null";
  } else {
    const _Some = userId;
    const _u = _Some;
    uJson = _M0FP37xmatrix8web__mbt12shell__state20json__escape__string(_u);
  }
  return `[${uJson},${_M0FP37xmatrix8web__mbt12shell__state20json__escape__string(accessToken)},${_M0FP37xmatrix8web__mbt12shell__state20json__escape__string(channelId)}]`;
}
function _M0FP37xmatrix8web__mbt12shell__state29ss__build__string__tuple__key(parts) {
  return _M0FP37xmatrix8web__mbt12shell__state22make__json__tuple__key(parts);
}
function _M0FP37xmatrix8web__mbt12shell__state38ss__plan__workspace__refetch__interval(input) {
  if (input.documentHidden || input.relayPushConnected && !input.hasWorkspaceError) {
    return _M0FP37xmatrix8web__mbt12shell__state38ss__plan__workspace__refetch__intervalN6recordS2206;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state33MbtWorkspaceRefetchIntervalResult(true, input.refreshIntervalMs);
}
function _M0FP37xmatrix8web__mbt12shell__state44ss__diff__observed__channel__read__sequences(channels, observed) {
  const updates = new _M0TPB5ArrayGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < channels.length) {
      _L: {
        const ch = i >>> 0 < channels.length ? channels[i] : $oob();
        if (!ch.hasReadSequence) {
          break _L;
        }
        let found = false;
        let prevSeq = 0;
        let _tmp$2 = 0;
        while (true) {
          const j = _tmp$2;
          if (j < observed.length) {
            if ((j >>> 0 < observed.length ? observed[j] : $oob()).channelId === ch.channelId) {
              found = true;
              prevSeq = (j >>> 0 < observed.length ? observed[j] : $oob()).readSequence;
              break;
            }
            _tmp$2 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (!found || prevSeq !== ch.readSequence) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(updates, new _M0TP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdate(ch.channelId, ch.readSequence));
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(updates.len, (i) => {
    if (i < 0 || i >= updates.len) {
      $panic();
    }
    return updates.buf[i];
  });
}
function _M0FP37xmatrix8web__mbt12shell__state38ss__collect__event__view__channel__ids(eventChannelIds) {
  const deduped = _M0FP37xmatrix8web__mbt12shell__state26dedup__non__empty__strings(eventChannelIds);
  const _p = deduped.length + 1 | 0;
  if (_p <= 0) {
    return [];
  } else {
    const _p$2 = $make_array_len_and_init(_p, "");
    let _tmp = 1;
    while (true) {
      const _p$3 = _tmp;
      if (_p$3 < _p) {
        let _tmp$2;
        if (_p$3 === 0) {
          _tmp$2 = "";
        } else {
          const _tmp$3 = _p$3 - 1 | 0;
          _tmp$2 = _tmp$3 >>> 0 < deduped.length ? deduped[_tmp$3] : $oob();
        }
        if (_p$3 >>> 0 < _p$2.length) {
          _p$2[_p$3] = _tmp$2;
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
function _M0FP37xmatrix8web__mbt12shell__state31ss__collect__agent__sender__ids(senderIds) {
  return _M0FP37xmatrix8web__mbt12shell__state26dedup__non__empty__strings(senderIds);
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__project__renderable__outgoing(outgoing, authorized) {
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt12shell__state26MbtRenderableOutgoingMatchE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < outgoing.length) {
      _L: {
        const item = i >>> 0 < outgoing.length ? outgoing[i] : $oob();
        let alreadyInHistory = false;
        let _tmp$2 = 0;
        while (true) {
          const j = _tmp$2;
          if (j < authorized.length) {
            if ((j >>> 0 < authorized.length ? authorized[j] : $oob()).messageId === item.clientMessageId) {
              alreadyInHistory = true;
              break;
            }
            _tmp$2 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (alreadyInHistory) {
          break _L;
        }
        let hasReplyTarget = false;
        let replyMessageId = "";
        let replyAuthor = "";
        let replyBody = "";
        let hasReplySequence = false;
        let replySequence = 0;
        const _bind = item.replyToMessageId;
        if (_bind === undefined) {
        } else {
          const _Some = _bind;
          const _rid = _Some;
          if (_rid.length > 0) {
            let _tmp$3 = 0;
            while (true) {
              const j = _tmp$3;
              if (j < authorized.length) {
                if ((j >>> 0 < authorized.length ? authorized[j] : $oob()).messageId === _rid) {
                  const target = j >>> 0 < authorized.length ? authorized[j] : $oob();
                  hasReplyTarget = true;
                  replyMessageId = target.messageId;
                  replyAuthor = target.authorLabel;
                  replyBody = target.recalled ? "Message recalled" : target.body;
                  hasReplySequence = target.hasSequence;
                  replySequence = target.sequence;
                  break;
                }
                _tmp$3 = j + 1 | 0;
                continue;
              } else {
                break;
              }
            }
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(out, new _M0TP37xmatrix8web__mbt12shell__state26MbtRenderableOutgoingMatch(i, hasReplyTarget, replyMessageId, replyAuthor, replyBody, hasReplySequence, replySequence));
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt12shell__state26MbtRenderableOutgoingMatchE(out.len, (i) => {
    if (i < 0 || i >= out.len) {
      $panic();
    }
    return out.buf[i];
  });
}
function _M0FP37xmatrix8web__mbt12shell__state45ss__build__agent__registration__command__json(input) {
  const _bind = [];
  const keyObj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = input.spaceId;
  _M0MPB3Map3setGsRPC14json4JsonE(keyObj, "spaceId", new _M0DTPC14json4Json6String(_p));
  const _p$2 = input.ownerUserId;
  _M0MPB3Map3setGsRPC14json4JsonE(keyObj, "ownerUserId", new _M0DTPC14json4Json6String(_p$2));
  const _p$3 = input.machineId;
  _M0MPB3Map3setGsRPC14json4JsonE(keyObj, "machineId", new _M0DTPC14json4Json6String(_p$3));
  const _p$4 = input.harness;
  _M0MPB3Map3setGsRPC14json4JsonE(keyObj, "harness", new _M0DTPC14json4Json6String(_p$4));
  const _bind$2 = [];
  const launchObj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _p$5 = input.launchRuntime;
  _M0MPB3Map3setGsRPC14json4JsonE(launchObj, "runtime", new _M0DTPC14json4Json6String(_p$5));
  const argsArr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < input.launchRuntimeArgs.length) {
      const _tmp$2 = input.launchRuntimeArgs;
      const _p$6 = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(argsArr, new _M0DTPC14json4Json6String(_p$6));
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(launchObj, "runtimeArgs", new _M0DTPC14json4Json5Array(argsArr));
  const _bind$3 = input.backend;
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _b = _Some;
    if (_b.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(launchObj, "backend", new _M0DTPC14json4Json6String(_b));
    }
  }
  const _bind$4 = input.accessJson;
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _aj = _Some;
    if (_aj.length > 0) {
      let _bind$5;
      let _try_err;
      _L: {
        _L$2: {
          const _bind$6 = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(_aj, 0, _aj.length), 128, false, false);
          if (_bind$6.$tag === 1) {
            const _ok = _bind$6;
            _bind$5 = _ok._0;
          } else {
            const _err = _bind$6;
            _try_err = _err._0;
            break _L$2;
          }
          break _L;
        }
        _bind$5 = undefined;
      }
      if (_bind$5 === undefined) {
      } else {
        const _Some$2 = _bind$5;
        const _parsedAccess = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(launchObj, "access", _parsedAccess);
      }
    }
  }
  const modelsArr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < input.models.length) {
      const _tmp$3 = input.models;
      const _p$6 = i >>> 0 < _tmp$3.length ? _tmp$3[i] : $oob();
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(modelsArr, new _M0DTPC14json4Json6String(_p$6));
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let capsJson;
  _L: {
    _L$2: {
      let _bind$5;
      let _try_err;
      _L$3: {
        _L$4: {
          const _bind$6 = input.capabilitiesJson;
          const _bind$7 = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(_bind$6, 0, _bind$6.length), 128, false, false);
          if (_bind$7.$tag === 1) {
            const _ok = _bind$7;
            _bind$5 = _ok._0;
          } else {
            const _err = _bind$7;
            _try_err = _err._0;
            break _L$4;
          }
          break _L$3;
        }
        _bind$5 = undefined;
      }
      if (_bind$5 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$5;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          const _arr = _Array._0;
          capsJson = new _M0DTPC14json4Json5Array(_arr);
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    const _p$6 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    capsJson = new _M0DTPC14json4Json5Array(_p$6);
  }
  const _bind$5 = [];
  const envObj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  const _p$6 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(envObj, "schemaVersion", new _M0DTPC14json4Json6Number(1, _p$6));
  _M0MPB3Map3setGsRPC14json4JsonE(envObj, "enabled", _M0DTPC14json4Json4True__);
  _M0MPB3Map3setGsRPC14json4JsonE(envObj, "models", new _M0DTPC14json4Json5Array(modelsArr));
  const _p$7 = input.description;
  _M0MPB3Map3setGsRPC14json4JsonE(envObj, "description", new _M0DTPC14json4Json6String(_p$7));
  const _p$8 = input.availability;
  _M0MPB3Map3setGsRPC14json4JsonE(envObj, "availability", new _M0DTPC14json4Json6String(_p$8));
  _M0MPB3Map3setGsRPC14json4JsonE(envObj, "capabilities", capsJson);
  _M0MPB3Map3setGsRPC14json4JsonE(envObj, "launch", new _M0DTPC14json4Json6Object(launchObj));
  const _bind$6 = [];
  const root = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
  const _p$9 = "create";
  _M0MPB3Map3setGsRPC14json4JsonE(root, "action", new _M0DTPC14json4Json6String(_p$9));
  const _p$10 = input.commandId;
  _M0MPB3Map3setGsRPC14json4JsonE(root, "commandId", new _M0DTPC14json4Json6String(_p$10));
  _M0MPB3Map3setGsRPC14json4JsonE(root, "key", new _M0DTPC14json4Json6Object(keyObj));
  const _p$11 = input.displayName;
  _M0MPB3Map3setGsRPC14json4JsonE(root, "displayName", new _M0DTPC14json4Json6String(_p$11));
  _M0MPB3Map3setGsRPC14json4JsonE(root, "environment", new _M0DTPC14json4Json6Object(envObj));
  const _bind$7 = input.defaultWorkspace;
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _ws = _Some;
    if (_ws.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(root, "defaultWorkspace", new _M0DTPC14json4Json6String(_ws));
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(root), false, 0, undefined);
}
function _M0FP37xmatrix8web__mbt12shell__state37ss__build__collaborator__action__json(input) {
  const _bind = [];
  const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = input.kind;
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "kind", new _M0DTPC14json4Json6String(_p));
  const _p$2 = input.target;
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "target", new _M0DTPC14json4Json6String(_p$2));
  if (input.hasOrdinal) {
    const _p$3 = input.ordinal + 0;
    const _p$4 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "ordinal", new _M0DTPC14json4Json6Number(_p$3, _p$4));
  }
  const _bind$2 = input.instanceId;
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _id = _Some;
    if (_id.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(obj, "instanceId", new _M0DTPC14json4Json6String(_id));
    }
  }
  if (input.hasTo) {
    const _bind$3 = [];
    const toObj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
    const _p$3 = input.toAgent;
    _M0MPB3Map3setGsRPC14json4JsonE(toObj, "agent", new _M0DTPC14json4Json6String(_p$3));
    const _p$4 = input.toOrdinal + 0;
    const _p$5 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(toObj, "ordinal", new _M0DTPC14json4Json6Number(_p$4, _p$5));
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "to", new _M0DTPC14json4Json6Object(toObj));
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(obj), false, 0, undefined);
}
function _M0FP37xmatrix8web__mbt12shell__state35ss__plan__dismiss__problem__message(input) {
  if (!input.hasTargetChannelId || (!input.hasToken || input.targetIdCount === 0)) {
    return _M0FP37xmatrix8web__mbt12shell__state35ss__plan__dismiss__problem__messageN6recordS2294;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state21MbtDismissProblemPlan(true, input.retryIdCount > 0);
}
function _M0FP37xmatrix8web__mbt12shell__state41ss__is__dismiss__recall__tolerable__error(isApiError, status) {
  return isApiError && status === 404;
}
function _M0FP37xmatrix8web__mbt12shell__state39ss__plan__install__desktop__cli__result(input) {
  if (!input.ok) {
    const _bind = input.reason;
    let isNoSeed;
    if (_bind === undefined) {
      isNoSeed = false;
    } else {
      const _Some = _bind;
      const _r = _Some;
      isNoSeed = _r === "no-seed";
    }
    return new _M0TP37xmatrix8web__mbt12shell__state30MbtInstallDesktopCliResultPlan(isNoSeed ? "open_install_and_missing" : "set_missing");
  }
  return _M0FP37xmatrix8web__mbt12shell__state39ss__plan__install__desktop__cli__resultN6recordS2298;
}
function _M0FP37xmatrix8web__mbt12shell__state23ss__plan__delete__space(input) {
  if (!input.hasToken) {
    return new _M0TP37xmatrix8web__mbt12shell__state18MbtSpaceDeletePlan(false, "Sign in before deleting a Space", false, undefined);
  }
  const _bind = input.currentSpaceId;
  let deletingCurrent;
  if (_bind === undefined) {
    deletingCurrent = false;
  } else {
    const _Some = _bind;
    const _cur = _Some;
    deletingCurrent = _cur === input.deletingSpaceId;
  }
  let nextSpaceId;
  if (deletingCurrent && input.remainingSpaceIds.length > 0) {
    const _tmp = input.remainingSpaceIds;
    nextSpaceId = 0 >>> 0 < _tmp.length ? _tmp[0] : $oob();
  } else {
    nextSpaceId = undefined;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state18MbtSpaceDeletePlan(true, "", deletingCurrent, nextSpaceId);
}
function _M0FP37xmatrix8web__mbt12shell__state32ss__build__space__channels__path(spacePath) {
  return _M0FP37xmatrix8web__mbt12shell__state17str__starts__with(spacePath, "/") ? `${spacePath}/channels` : `/${spacePath}/channels`;
}
function _M0FP37xmatrix8web__mbt12shell__state29ss__build__space__pages__path(spacePath) {
  return _M0FP37xmatrix8web__mbt12shell__state17str__starts__with(spacePath, "/") ? `${spacePath}/pages` : `/${spacePath}/pages`;
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__assembly__mode(input) {
  if (!input.hasLocalEdits && (input.writingCount === 0 && !input.hasChannelOutgoing)) {
    if (input.channelChanged) {
      return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__assembly__modeN6recordS2312;
    }
    if (input.previousSameRef) {
      return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__assembly__modeN6recordS2313;
    }
    if (input.previousEmpty) {
      return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__assembly__modeN6recordS2314;
    }
    return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__assembly__modeN6recordS2315;
  }
  return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__assembly__modeN6recordS2316;
}
function _M0FP37xmatrix8web__mbt12shell__state48ss__should__fallback__recall__after__crdt__error(input) {
  return input.isError && input.errorMessage === "tombstone_unconfirmed";
}
function _M0FP37xmatrix8web__mbt12shell__state44ss__should__request__live__channel__snapshot(input) {
  return input.hasUserId && (input.hasRequestedChannelId && (!input.hasChannel || !input.hasHistoryRows && !input.hasOutgoingForChannel));
}
function _M0FP37xmatrix8web__mbt12shell__state32ss__plan__send__channel__message(input) {
  const hasTarget = input.hasExplicitChannel || input.hasSelectedChannel;
  const canUseTarget = input.hasExplicitChannel ? (input.explicitIsSelected ? input.canUseSelectedChannel : true) : input.canUseSelectedChannel;
  if (!input.hasToken || (!hasTarget || !canUseTarget)) {
    return _M0FP37xmatrix8web__mbt12shell__state32ss__plan__send__channel__messageN6noSendS2320;
  }
  if (_M0FP37xmatrix8web__mbt12shell__state8trim__ws(input.body).length === 0 && (input.attachmentCount === 0 && input.uploadCount === 0)) {
    return _M0FP37xmatrix8web__mbt12shell__state32ss__plan__send__channel__messageN6noSendS2320;
  }
  const fromComposer = !input.hasSummonBody;
  const hasReplySnapshot = fromComposer && (input.historyRenderAuthorized && input.hasReplyTarget);
  const useUnderFromDraft = fromComposer && (!input.hasExplicitUnderMessageId && (input.writeTargetMode === "under" && hasReplySnapshot));
  const hasAnyUnder = fromComposer && input.hasExplicitUnderMessageId || useUnderFromDraft;
  const useReplyTo = hasReplySnapshot && (!hasAnyUnder && !(fromComposer && input.hasAfterMessageId));
  return new _M0TP37xmatrix8web__mbt12shell__state18MbtSendChannelPlan(true, fromComposer, useUnderFromDraft, useReplyTo, fromComposer, fromComposer && (input.hasSilentPending || input.hasClientMessageId));
}
function _M0FP37xmatrix8web__mbt12shell__state36ss__plan__deliver__outgoing__message(input) {
  if (!input.hasToken) {
    return _M0FP37xmatrix8web__mbt12shell__state36ss__plan__deliver__outgoing__messageN6recordS2329;
  }
  const scrollMode = input.hasAfterMessageId || input.hasUnderMessageId ? "unpin_positioned" : !input.silentPending ? "queue_tail_scroll" : "silent";
  return new _M0TP37xmatrix8web__mbt12shell__state22MbtDeliverOutgoingPlan(true, scrollMode, input.attachmentCount > 0 && input.hasUserId, input.isExtensionCompanion && (input.attachmentCount === 0 && input.uploadCount === 0), !input.silentPending);
}
function _M0FP37xmatrix8web__mbt12shell__state31ss__advance__channel__watermark(input) {
  const _p = input.currentMessageCount;
  const _p$2 = input.confirmedSequence;
  const _tmp = _p >= _p$2 ? _p : _p$2;
  const _p$3 = input.currentHistoryHeadSequence;
  const _p$4 = input.confirmedSequence;
  return new _M0TP37xmatrix8web__mbt12shell__state26MbtOutgoingWatermarkResult(_tmp, _p$3 >= _p$4 ? _p$3 : _p$4);
}
function _M0FP37xmatrix8web__mbt12shell__state45ss__select__connector__result__channel__index(candidates) {
  if (candidates.length === 0) {
    return -1;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < candidates.length) {
      if ((i >>> 0 < candidates.length ? candidates[i] : $oob()).isThread) {
        return i;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return 0;
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__plan__outgoing__send__failure(input) {
  if (!input.silentPending && !input.stillInOutgoing) {
    return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__outgoing__send__failureN6recordS2336;
  }
  const permanentRefusal = _M0FP37xmatrix8web__mbt12shell__state36is__permanent__http__outbox__refusal(input.isApiError, input.apiErrorStatus);
  const errorSource = input.isDeadlineError ? "deadline" : input.isSentUploadFailed ? "upload" : "generic";
  const failedStatus = input.isDeadlineError ? "unconfirmed" : "failed";
  return new _M0TP37xmatrix8web__mbt12shell__state26MbtOutgoingSendFailurePlan(true, failedStatus, errorSource, permanentRefusal, input.isDeadlineError, !input.isDeadlineError, !input.isDeadlineError, !input.isDeadlineError && (input.isExtensionCompanion && (input.isApiError && input.apiErrorStatus === 404)));
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__plan__resolve__unsent__message(input) {
  if (!input.foundOutgoing || input.outgoingStatus === "pending") {
    return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__resolve__unsent__messageN6recordS2341;
  }
  if (input.action === "discard") {
    return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__resolve__unsent__messageN6recordS2342;
  }
  if (!input.hasChannel || !input.hasToken) {
    return _M0FP37xmatrix8web__mbt12shell__state34ss__plan__resolve__unsent__messageN6recordS2343;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state20MbtResolveUnsentPlan("retry", input.isExtensionCompanion && (input.attachmentCount === 0 && input.uploadCount === 0));
}
function _M0FP37xmatrix8web__mbt12shell__state46ss__should__stage__extension__pending__message(input) {
  return !input.inOutgoing && (!input.inOutboundClientIds && !input.inHistoryBook);
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__filter__new__edit__attachments(candidates, existing) {
  const keptIndices = new _M0TPB5ArrayGiE([], 0);
  const seenIds = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < candidates.length) {
      _L: {
        const c = i >>> 0 < candidates.length ? candidates[i] : $oob();
        if (_M0FP37xmatrix8web__mbt12shell__state18buf__contains__str(seenIds, c.id)) {
          break _L;
        }
        let existsInExisting = false;
        let _tmp$2 = 0;
        while (true) {
          const j = _tmp$2;
          if (j < existing.length) {
            const e = j >>> 0 < existing.length ? existing[j] : $oob();
            const _bind = c.contentHash;
            const _bind$2 = e.contentHash;
            let hashMatch;
            if (_bind === undefined) {
              hashMatch = false;
            } else {
              const _Some = _bind;
              const _ch = _Some;
              if (_bind$2 === undefined) {
                hashMatch = false;
              } else {
                const _Some$2 = _bind$2;
                const _eh = _Some$2;
                hashMatch = _ch.length > 0 && _ch === _eh;
              }
            }
            if (e.id === c.id || hashMatch) {
              existsInExisting = true;
              break;
            }
            _tmp$2 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (!existsInExisting) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(seenIds, c.id);
          _M0MPC15array5Array4pushGiE(keptIndices, i);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8web__mbt12shell__state21to__fixed__int__array(keptIndices);
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__resolve__edit__attachment__ref(input) {
  const num = _M0FP37xmatrix8web__mbt12shell__state28parse__positive__int__strict(input.refStr);
  if (num > 0) {
    if (input.attachmentIds.length === 0) {
      return new _M0TP37xmatrix8web__mbt12shell__state29MbtAttachmentRefResolveResult("preserve_index", num);
    }
    if (num <= input.attachmentIds.length) {
      return new _M0TP37xmatrix8web__mbt12shell__state29MbtAttachmentRefResolveResult("index", num - 1 | 0);
    }
    return _M0FP37xmatrix8web__mbt12shell__state34ss__resolve__edit__attachment__refN6recordS2365;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < input.attachmentIds.length) {
      const _tmp$2 = input.attachmentIds;
      if ((i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob()) === input.refStr) {
        return new _M0TP37xmatrix8web__mbt12shell__state29MbtAttachmentRefResolveResult("index", i);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8web__mbt12shell__state34ss__resolve__edit__attachment__refN6recordS2366;
}
function _M0FP37xmatrix8web__mbt12shell__state23ss__plan__edit__message(input) {
  let hasBaseBody = false;
  let baseBody = "";
  let _tmp;
  if (input.hasPrior) {
    let _tmp$2;
    if (input.hasPreviousHeld) {
      const _p = input.priorBaseBody;
      const _p$2 = input.previousHeldBody;
      _tmp$2 = !(_p === _p$2);
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    hasBaseBody = true;
    baseBody = input.previousHeldBody;
  } else {
    if (input.hasPrior) {
      hasBaseBody = true;
      baseBody = input.priorBaseBody;
    } else {
      if (input.hasOptionBaseBody) {
        hasBaseBody = true;
        baseBody = input.optionBaseBody;
      } else {
        if (input.hasPreviousHeld) {
          hasBaseBody = true;
          baseBody = input.previousHeldBody;
        }
      }
    }
  }
  const reusePriorCommandId = input.hasPrior && (input.priorStatus === "failed" && (input.priorFailure === "temporary" && (input.priorBody === input.normalizedBody && (hasBaseBody && (input.priorBaseBody === baseBody && input.sameRecoveryOpIds)))));
  const shouldPublish = !input.attachmentsOnly && !input.previousHeldRecalledOrDeleted;
  const shouldSeedMedia = input.newAttachmentCount > 0 && input.hasUserId;
  const shouldCommitAttachments = input.newAttachmentCount > 0 && input.hasChannel;
  return new _M0TP37xmatrix8web__mbt12shell__state18MbtEditMessagePlan(hasBaseBody, baseBody, reusePriorCommandId, shouldPublish, shouldSeedMedia, shouldCommitAttachments, input.attachmentsOnly);
}
function _M0FP37xmatrix8web__mbt12shell__state37ss__reconcile__committed__attachments(items, committed) {
  return _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt12shell__state27MbtReconciledAttachmentMetaE(items.length, (i) => {
    const item = i >>> 0 < items.length ? items[i] : $oob();
    let nextId = item.id;
    let _tmp = 0;
    while (true) {
      const j = _tmp;
      if (j < committed.length) {
        const c = j >>> 0 < committed.length ? committed[j] : $oob();
        const _bind = item.contentHash;
        const _bind$2 = c.contentHash;
        let hashMatch;
        if (_bind === undefined) {
          hashMatch = false;
        } else {
          const _Some = _bind;
          const _ih = _Some;
          if (_bind$2 === undefined) {
            hashMatch = false;
          } else {
            const _Some$2 = _bind$2;
            const _ch = _Some$2;
            hashMatch = _ih.length > 0 && _ih === _ch;
          }
        }
        if (c.attachmentId === item.id || hashMatch) {
          nextId = c.attachmentId;
          break;
        }
        _tmp = j + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const nextVersion = item.hasVersion && (_M0FP37xmatrix8web__mbt12shell__state29is__safe__nonneg__int__double(item.version) && item.version >= 1) ? item.version : 1;
    return new _M0TP37xmatrix8web__mbt12shell__state27MbtReconciledAttachmentMeta(nextId, nextVersion);
  });
}
function _M0FP37xmatrix8web__mbt12shell__state24ss__can__change__message(input) {
  return input.hasToken && (input.hasTargetChannelId && (input.hasMessageId && (!input.isEvent && (!input.targetIsSelected || input.canUseSelectedChannel))));
}
function _M0FP37xmatrix8web__mbt12shell__state48ss__should__optimistically__patch__questionnaire(input) {
  return input.hasHeld && (!input.heldRecalled && !input.heldHasQuestionnaireState);
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__is__permanent__outbox__refusal(isApiError, status) {
  return _M0FP37xmatrix8web__mbt12shell__state36is__permanent__http__outbox__refusal(isApiError, status);
}
function _M0FP37xmatrix8web__mbt12shell__state45ss__should__run__edit__picture__normalization(newAttachmentCount, body) {
  return newAttachmentCount > 0 || _M0FP37xmatrix8web__mbt12shell__state14str__index__of(body, "](attachment:", 0) >= 0;
}
function _M0FP37xmatrix8web__mbt12shell__state26ss__compute__window__title(view, hasSelectedChannel, selectedChannelTitle, viewLabel) {
  return view === "messages" && hasSelectedChannel ? `#${selectedChannelTitle} - xMatrix` : `${viewLabel} - xMatrix`;
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__compute__desktop__frame__class(platform, isFullScreen) {
  if (platform === undefined) {
    return undefined;
  } else {
    const _Some = platform;
    const _p = _Some;
    return _p === "darwin" ? (isFullScreen ? _M0FP37xmatrix8web__mbt12shell__state34ss__compute__desktop__frame__classN6constrS2404 : _M0FP37xmatrix8web__mbt12shell__state34ss__compute__desktop__frame__classN6constrS2405) : _p === "win32" ? _M0FP37xmatrix8web__mbt12shell__state34ss__compute__desktop__frame__classN6constrS2406 : undefined;
  }
}
function _M0FP37xmatrix8web__mbt12shell__state32ss__compute__local__setup__ready(input) {
  return input.hasUser && (input.hasLocalMachineName && (input.daemonState === "running" && (input.localWorkspaceCount > 0 && input.localManagedAgentCount > 0)));
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__sum__channel__mention__counts(counts) {
  let total = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < counts.length) {
      if ((i >>> 0 < counts.length ? counts[i] : $oob()) > 0) {
        total = total + (i >>> 0 < counts.length ? counts[i] : $oob()) | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return total;
}
function _M0FP37xmatrix8web__mbt12shell__state47ss__select__desktop__notification__event__index(input) {
  if (!input.hadKnownIds || input.events.length === 0) {
    return _M0FP37xmatrix8web__mbt12shell__state47ss__select__desktop__notification__event__indexN6recordS2416;
  }
  if (!input.documentHidden && input.documentHasFocus) {
    return _M0FP37xmatrix8web__mbt12shell__state47ss__select__desktop__notification__event__indexN6recordS2417;
  }
  let latestIndex = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < input.events.length) {
      _L: {
        const _tmp$2 = input.events;
        const ev = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
        if (_M0FP37xmatrix8web__mbt12shell__state20array__contains__str(input.knownEventIds, ev.id)) {
          break _L;
        }
        if (!ev.isNativeNotification || ev.alreadyHandled) {
          break _L;
        }
        const _bind = ev.channelId;
        const _bind$2 = input.selectedChannelId;
        let sameSelected;
        if (_bind === undefined) {
          sameSelected = false;
        } else {
          const _Some = _bind;
          const _a = _Some;
          if (_bind$2 === undefined) {
            sameSelected = false;
          } else {
            const _Some$2 = _bind$2;
            const _b = _Some$2;
            sameSelected = _a === _b;
          }
        }
        if (ev.eventType === "channel_mention" || !sameSelected) {
          latestIndex = i;
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt12shell__state27MbtDesktopNotifSelectResult(latestIndex);
}
function _M0FP37xmatrix8web__mbt12shell__state39ss__format__desktop__notification__body(agentName, eventLabel) {
  if (agentName === undefined) {
    return eventLabel;
  } else {
    const _Some = agentName;
    const _name = _Some;
    return _name.length > 0 ? `${_name} ${eventLabel}` : eventLabel;
  }
}
function _M0FP37xmatrix8web__mbt12shell__state46ss__should__start__desktop__cli__session__sync(input) {
  return input.hasSaveCliSession && (input.hasStartDaemon && (input.hasToken && (!input.tokenMatchesLastSynced && (input.firstSession || input.needsSessionSync))));
}
function _M0FP37xmatrix8web__mbt12shell__state44ss__plan__desktop__cli__session__saved__step(input) {
  const _bind = input.savedDaemon;
  let isBusyOrRestarting;
  if (_bind === undefined) {
    isBusyOrRestarting = false;
  } else {
    const _Some = _bind;
    const _d = _Some;
    isBusyOrRestarting = _d === "owner-busy" || _d === "restarting";
  }
  if (isBusyOrRestarting) {
    return _M0FP37xmatrix8web__mbt12shell__state44ss__plan__desktop__cli__session__saved__stepN6recordS2436;
  }
  if (input.firstSession) {
    return _M0FP37xmatrix8web__mbt12shell__state44ss__plan__desktop__cli__session__saved__stepN6recordS2437;
  }
  return _M0FP37xmatrix8web__mbt12shell__state44ss__plan__desktop__cli__session__saved__stepN6recordS2438;
}
function _M0FP37xmatrix8web__mbt12shell__state36ss__can__reconnect__desktop__machine(input) {
  const hasActionFn = input.action === "restart" ? input.hasRestartDaemon : input.hasStartDaemon;
  return input.hasSaveCliSession && (input.hasStartDaemon && (hasActionFn && (input.hasToken && (input.hasUser && !input.localActionBusy))));
}
function _M0FP37xmatrix8web__mbt12shell__state42ss__should__force__replace__desktop__owner(input) {
  const _p = input.action;
  const _p$2 = "restart";
  if (!(_p === _p$2)) {
    return false;
  }
  const _bind = input.handoffUserId;
  let userMatches;
  if (_bind === undefined) {
    userMatches = false;
  } else {
    const _Some = _bind;
    const _uid = _Some;
    userMatches = _uid === input.sessionUserId;
  }
  const _bind$2 = input.handoffDaemon;
  let daemonBusy;
  if (_bind$2 === undefined) {
    daemonBusy = false;
  } else {
    const _Some = _bind$2;
    const _d = _Some;
    daemonBusy = _d === "owner-busy";
  }
  return userMatches && daemonBusy;
}
function _M0FP37xmatrix8web__mbt12shell__state31ss__plan__reconnect__post__save(input) {
  const _bind = input.savedDaemon;
  let isOwnerBusy;
  if (_bind === undefined) {
    isOwnerBusy = false;
  } else {
    const _Some = _bind;
    const _d = _Some;
    isOwnerBusy = _d === "owner-busy";
  }
  if (isOwnerBusy) {
    return _M0FP37xmatrix8web__mbt12shell__state31ss__plan__reconnect__post__saveN6recordS2455;
  }
  const _bind$2 = input.contextMachineId;
  let machineId;
  if (_bind$2 === undefined) {
    machineId = "";
  } else {
    const _Some = _bind$2;
    machineId = _Some;
  }
  const _bind$3 = input.savedMachineId;
  let savedMismatch;
  if (_bind$3 === undefined) {
    savedMismatch = false;
  } else {
    const _Some = _bind$3;
    const _sm = _Some;
    savedMismatch = _sm.length > 0 && !(_sm === machineId);
  }
  if (!input.savedOk || (machineId.length === 0 || savedMismatch)) {
    return _M0FP37xmatrix8web__mbt12shell__state31ss__plan__reconnect__post__saveN6recordS2456;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state24MbtReconnectPostSavePlan("continue", machineId);
}
function _M0FP37xmatrix8web__mbt12shell__state42ss__resolve__reconnect__hostname__fallback(input) {
  const _bind = input.hostname;
  let h1;
  if (_bind === undefined) {
    h1 = "";
  } else {
    const _Some = _bind;
    const _s = _Some;
    h1 = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(_s);
  }
  let resolved;
  if (h1.length > 0) {
    resolved = h1;
  } else {
    const _bind$2 = input.hostName;
    if (_bind$2 === undefined) {
      resolved = "";
    } else {
      const _Some = _bind$2;
      const _s = _Some;
      resolved = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(_s);
    }
  }
  const _bind$2 = input.savedMachineId;
  let savedMatches;
  if (_bind$2 === undefined) {
    savedMatches = false;
  } else {
    const _Some = _bind$2;
    const _sm = _Some;
    savedMatches = _sm === input.machineId;
  }
  if (resolved.length === 0 || !savedMatches) {
    return _M0FP37xmatrix8web__mbt12shell__state42ss__resolve__reconnect__hostname__fallbackN6recordS2469;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state32MbtReconnectHostnameFallbackPlan(true, resolved);
}
function _M0FP37xmatrix8web__mbt12shell__state32ss__check__add__local__workspace(input) {
  if (!input.hasToken) {
    return _M0FP37xmatrix8web__mbt12shell__state32ss__check__add__local__workspaceN6recordS2483;
  }
  if (!input.hasChooser) {
    return _M0FP37xmatrix8web__mbt12shell__state32ss__check__add__local__workspaceN6recordS2484;
  }
  return _M0FP37xmatrix8web__mbt12shell__state32ss__check__add__local__workspaceN6recordS2485;
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__check__desktop__daemon__start(input) {
  if (!input.hasBridgeMethod) {
    return _M0FP37xmatrix8web__mbt12shell__state33ss__check__desktop__daemon__startN6recordS2487;
  }
  if (!input.hasLocalMachineName) {
    return _M0FP37xmatrix8web__mbt12shell__state33ss__check__desktop__daemon__startN6recordS2488;
  }
  return _M0FP37xmatrix8web__mbt12shell__state33ss__check__desktop__daemon__startN6recordS2489;
}
function _M0FP37xmatrix8web__mbt12shell__state29ss__check__account__unchanged(sessionUserId, currentUserId, currentAccessToken, expectedToken) {
  let userOk;
  if (currentUserId === undefined) {
    userOk = false;
  } else {
    const _Some = currentUserId;
    const _u = _Some;
    userOk = _u === sessionUserId;
  }
  if (!userOk) {
    return false;
  }
  if (currentAccessToken === undefined) {
    return true;
  } else {
    const _Some = currentAccessToken;
    const _tok = _Some;
    return _tok.length === 0 || _tok === expectedToken;
  }
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__should__check__local__runtime(hasDesktopBridge, localActionBusy, loadingDiscoveries) {
  return hasDesktopBridge && (!localActionBusy && !loadingDiscoveries);
}
function _M0FP37xmatrix8web__mbt12shell__state38ss__plan__desktop__notification__reply(hasToken, channelId, body) {
  return hasToken && (channelId.length > 0 && _M0FP37xmatrix8web__mbt12shell__state8trim__ws(body).length > 0);
}
function _M0FP37xmatrix8web__mbt12shell__state35ss__is__lifecycle__control__blocked(input) {
  return !input.hasToken || (!input.hasSelectedChannel || (!input.canUseSelectedChannel || (input.isStopping || input.isReborning)));
}
function _M0FP37xmatrix8web__mbt12shell__state31ss__plan__stop__agent__instance(input) {
  if (input.blocked) {
    return new _M0TP37xmatrix8web__mbt12shell__state16MbtStopAgentPlan("ignore", "", "", false, 0, input.instanceId);
  }
  const _bind = input.target;
  let target;
  if (_bind === undefined) {
    target = "";
  } else {
    const _Some = _bind;
    const _t = _Some;
    target = _t.length > 0 ? _t : "";
  }
  if (target.length === 0) {
    return new _M0TP37xmatrix8web__mbt12shell__state16MbtStopAgentPlan("error", "This instance has no channel address to stop.", "", false, 0, input.instanceId);
  }
  const _bind$2 = input.channelInstanceId;
  let rawOrd;
  if (_bind$2 === undefined) {
    rawOrd = "";
  } else {
    const _Some = _bind$2;
    rawOrd = _Some;
  }
  const ord = _M0FP37xmatrix8web__mbt12shell__state28parse__positive__int__strict(rawOrd);
  return new _M0TP37xmatrix8web__mbt12shell__state16MbtStopAgentPlan("reconcile", "", target, ord > 0, ord > 0 ? ord : 0, input.instanceId);
}
function _M0FP37xmatrix8web__mbt12shell__state36ss__plan__interrupt__agent__instance(input) {
  if (!input.hasToken || (!input.hasSelectedChannel || !input.canUseSelectedChannel)) {
    return new _M0TP37xmatrix8web__mbt12shell__state21MbtInterruptAgentPlan(false, "", "", false, 0, undefined);
  }
  const cleanTarget = _M0FP37xmatrix8web__mbt12shell__state18strip__leading__at(input.rawTarget);
  const _bind = input.instanceId;
  let instId;
  if (_bind === undefined) {
    instId = undefined;
  } else {
    const _Some = _bind;
    const _s = _Some;
    instId = _s.length > 0 ? _s : undefined;
  }
  const hasInst = !(instId === undefined);
  if (cleanTarget.length === 0 && !hasInst) {
    return new _M0TP37xmatrix8web__mbt12shell__state21MbtInterruptAgentPlan(false, "", "", false, 0, undefined);
  }
  let busyKey;
  if (instId === undefined) {
    busyKey = cleanTarget;
  } else {
    const _Some = instId;
    busyKey = _Some;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state21MbtInterruptAgentPlan(true, cleanTarget, busyKey, input.hasOrdinal, input.ordinal, instId);
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__plan__reborn__agent__instance(input) {
  if (input.blocked) {
    return new _M0TP37xmatrix8web__mbt12shell__state18MbtRebornAgentPlan("ignore", "", "", 0, input.instanceId);
  }
  const _bind = input.channelInstanceId;
  let rawOrd;
  if (_bind === undefined) {
    rawOrd = "";
  } else {
    const _Some = _bind;
    rawOrd = _Some;
  }
  const ord = _M0FP37xmatrix8web__mbt12shell__state28parse__positive__int__strict(rawOrd);
  if (ord <= 0) {
    return new _M0TP37xmatrix8web__mbt12shell__state18MbtRebornAgentPlan("error", "This instance has no channel instance number to reborn.", "", 0, input.instanceId);
  }
  if (input.mentionName.length === 0 || _M0FP37xmatrix8web__mbt12shell__state16to__ascii__lower(input.mentionName) === "xmatrix") {
    return new _M0TP37xmatrix8web__mbt12shell__state18MbtRebornAgentPlan("error", "This agent cannot be reborn from the work controls.", "", 0, input.instanceId);
  }
  return new _M0TP37xmatrix8web__mbt12shell__state18MbtRebornAgentPlan("reconcile", "", `${input.mentionName}:${_M0MPC13int3Int18to__string_2einner(ord, 10)}`, ord, input.instanceId);
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__plan__handoff__agent__instance(input) {
  const locale = _M0FP37xmatrix8web__mbt12shell__state23starts__with__ascii__ci(input.navigatorLanguage, "zh") ? "zh" : "en";
  const _bind = input.channelIdOverride;
  let overrideClean;
  if (_bind === undefined) {
    overrideClean = "";
  } else {
    const _Some = _bind;
    const _s = _Some;
    overrideClean = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(_s);
  }
  const hasChannelAccess = input.hasToken && (overrideClean.length > 0 || input.hasSelectedChannel && input.canUseSelectedChannel);
  if (!hasChannelAccess || input.requestInFlight) {
    return new _M0TP37xmatrix8web__mbt12shell__state19MbtHandoffAgentPlan("busy_error", "This instance is already busy with another lifecycle action.", "", 0, "auto", undefined, locale);
  }
  const _bind$2 = input.channelInstanceId;
  let rawOrd;
  if (_bind$2 === undefined) {
    const _bind$3 = input.parsedNaturalChannelInstanceId;
    if (_bind$3 === undefined) {
      rawOrd = "";
    } else {
      const _Some = _bind$3;
      const _p = _Some;
      rawOrd = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(_p);
    }
  } else {
    const _Some = _bind$2;
    const _s = _Some;
    const t = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(_s);
    if (t.length > 0) {
      rawOrd = t;
    } else {
      const _bind$3 = input.parsedNaturalChannelInstanceId;
      if (_bind$3 === undefined) {
        rawOrd = "";
      } else {
        const _Some$2 = _bind$3;
        const _p = _Some$2;
        rawOrd = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(_p);
      }
    }
  }
  const ord = _M0FP37xmatrix8web__mbt12shell__state28parse__positive__int__strict(rawOrd);
  if (ord <= 0 || (input.mentionName.length === 0 || _M0FP37xmatrix8web__mbt12shell__state16to__ascii__lower(input.mentionName) === "xmatrix")) {
    return new _M0TP37xmatrix8web__mbt12shell__state19MbtHandoffAgentPlan("invalid_error", "This instance cannot be handed off from the work controls.", "", 0, "auto", undefined, locale);
  }
  const _bind$3 = input.rawSuccessorAgent;
  let strippedSuccessor;
  if (_bind$3 === undefined) {
    strippedSuccessor = "";
  } else {
    const _Some = _bind$3;
    const _s = _Some;
    strippedSuccessor = _M0FP37xmatrix8web__mbt12shell__state18strip__leading__at(_s);
  }
  const successorAgent = strippedSuccessor.length > 0 ? strippedSuccessor : "auto";
  let targetChannelId;
  if (overrideClean.length > 0) {
    targetChannelId = overrideClean;
  } else {
    const _bind$4 = input.parsedNaturalChannelId;
    if (_bind$4 === undefined) {
      targetChannelId = input.selectedChannelId;
    } else {
      const _Some = _bind$4;
      const _s = _Some;
      targetChannelId = _s.length > 0 ? _s : input.selectedChannelId;
    }
  }
  return new _M0TP37xmatrix8web__mbt12shell__state19MbtHandoffAgentPlan("reconcile", "", `${input.mentionName}:${_M0MPC13int3Int18to__string_2einner(ord, 10)}`, ord, successorAgent, targetChannelId, locale);
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__plan__reborn__message__sender(input) {
  if (!input.hasToken || (!input.hasSelectedChannel || !input.canUseSelectedChannel)) {
    return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__reborn__message__senderN6recordS2558;
  }
  const _bind = input.target;
  let target;
  if (_bind === undefined) {
    target = "";
  } else {
    const _Some = _bind;
    const _t = _Some;
    target = _t.length > 0 ? _t : "";
  }
  if (target.length === 0) {
    return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__reborn__message__senderN6recordS2559;
  }
  const _bind$2 = input.senderInstanceId;
  let busyKey;
  if (_bind$2 === undefined) {
    busyKey = "";
  } else {
    const _Some = _bind$2;
    const _s = _Some;
    busyKey = _s.length > 0 ? _s : "";
  }
  let busyKey$2;
  if (busyKey.length > 0) {
    busyKey$2 = busyKey;
  } else {
    const _bind$3 = input.senderMention;
    if (_bind$3 === undefined) {
      busyKey$2 = "";
    } else {
      const _Some = _bind$3;
      const _s = _Some;
      busyKey$2 = _s.length > 0 ? _s : "";
    }
  }
  let busyKey$3;
  if (busyKey$2.length > 0) {
    busyKey$3 = busyKey$2;
  } else {
    const _bind$3 = input.messageId;
    if (_bind$3 === undefined) {
      busyKey$3 = input.author;
    } else {
      const _Some = _bind$3;
      const _s = _Some;
      busyKey$3 = _s.length > 0 ? _s : input.author;
    }
  }
  const ord = _M0FP37xmatrix8web__mbt12shell__state26extract__trailing__ordinal(target);
  return new _M0TP37xmatrix8web__mbt12shell__state19MbtRebornSenderPlan("reconcile", "", target, busyKey$3, ord > 0, ord > 0 ? ord : 0);
}
function _M0FP37xmatrix8web__mbt12shell__state37ss__evaluate__collaborator__reconcile(input) {
  if (!input.ok) {
    let failedDetail = undefined;
    let failedCode = undefined;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < input.applied.length) {
        const _tmp$2 = input.applied;
        const entry = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
        if (entry.status === "error") {
          failedDetail = entry.detail;
          failedCode = entry.code;
          break;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind = failedDetail;
    let detailStr;
    if (_bind === undefined) {
      detailStr = "";
    } else {
      const _Some = _bind;
      const _d = _Some;
      detailStr = _d.length > 0 ? _d : "";
    }
    const _bind$2 = input.firstPayloadError;
    let payloadErrStr;
    if (_bind$2 === undefined) {
      payloadErrStr = "";
    } else {
      const _Some = _bind$2;
      const _e = _Some;
      payloadErrStr = _e.length > 0 ? _e : "";
    }
    const firstError = detailStr.length > 0 ? detailStr : payloadErrStr.length > 0 ? payloadErrStr : input.fallbackError;
    return new _M0TP37xmatrix8web__mbt12shell__state22MbtReconcileEvalResult(false, firstError, failedCode, undefined, false);
  }
  const isStopKind = input.actionKind === "stop" || input.actionKind === "stop_all";
  let hasSkipped = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < input.applied.length) {
      const _tmp$2 = input.applied;
      if ((i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob()).status === "skipped") {
        hasSkipped = true;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const shouldReconcileInstances = isStopKind && (input.applied.length === 0 || hasSkipped);
  let agentName;
  if (input.applied.length > 0) {
    const _tmp$2 = input.applied;
    const _bind = (0 >>> 0 < _tmp$2.length ? _tmp$2[0] : $oob()).detail;
    if (_bind === undefined) {
      agentName = undefined;
    } else {
      const _Some = _bind;
      const _d = _Some;
      agentName = _d.length > 0 ? _d : undefined;
    }
  } else {
    agentName = undefined;
  }
  return new _M0TP37xmatrix8web__mbt12shell__state22MbtReconcileEvalResult(true, undefined, undefined, agentName, shouldReconcileInstances);
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__resolve__live__trace__activity(input) {
  if (input.hasInstance) {
    const _bind = input.staleActivity;
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _s = _Some;
      if (_s.length > 0) {
        return _s;
      }
    }
    const _bind$2 = input.instanceActivity;
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _s = _Some;
      if (_s.length > 0) {
        return _s;
      }
    }
    if (input.instanceStatus === "busy") {
      return _M0FP37xmatrix8web__mbt12shell__state34ss__resolve__live__trace__activityN6constrS2602;
    }
    return undefined;
  }
  return input.hasInstanceId ? _M0FP37xmatrix8web__mbt12shell__state34ss__resolve__live__trace__activityN6constrS2603 : undefined;
}
function _M0FP37xmatrix8web__mbt12shell__state30ss__check__open__agent__create(input) {
  if (!input.hasUser || !input.canCreateAgent) {
    const msg = input.hasCurrentSpace ? `Only owners and admins can add Agents to ${input.currentSpaceName}.` : "Choose a Space before adding an agent.";
    return new _M0TP37xmatrix8web__mbt12shell__state29MbtOpenAgentCreateGuardResult(false, msg);
  }
  return _M0FP37xmatrix8web__mbt12shell__state30ss__check__open__agent__createN6recordS2611;
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__config(input) {
  const empty = new _M0TP37xmatrix8web__mbt12shell__state28MbtSaveAgentConfigValidation(_M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2614, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2615, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2616, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2617, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2618, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2619);
  if (!input.hasDialog || input.saving) {
    return empty;
  }
  const name = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(input.rawName);
  const trimmedRuntime = _M0FP37xmatrix8web__mbt12shell__state8trim__ws(input.rawRuntime);
  const runtime = trimmedRuntime.length > 0 ? trimmedRuntime : input.presetRuntime;
  if (name.length === 0) {
    return new _M0TP37xmatrix8web__mbt12shell__state28MbtSaveAgentConfigValidation("error", "Name the agent", _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2616, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2617, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2618, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2619);
  }
  if (runtime.length === 0) {
    return new _M0TP37xmatrix8web__mbt12shell__state28MbtSaveAgentConfigValidation("error", "Choose how this agent runs", _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2616, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2617, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2618, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2619);
  }
  if (!input.hasTargetSpace || (!input.hasUser || !input.canCreateAgent)) {
    return new _M0TP37xmatrix8web__mbt12shell__state28MbtSaveAgentConfigValidation("error", "Only Space owners and admins can add Agents to this Space.", _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2616, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2617, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2618, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2619);
  }
  if (!input.hasToken || !input.hasMachineId) {
    return new _M0TP37xmatrix8web__mbt12shell__state28MbtSaveAgentConfigValidation("error", "Add an agent from the xMatrix desktop app on the machine it runs on.", _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2616, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2617, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2618, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__configN7_2abindS2619);
  }
  const isCustom = input.presetId === "custom";
  return new _M0TP37xmatrix8web__mbt12shell__state28MbtSaveAgentConfigValidation("proceed", "", name, runtime, isCustom ? runtime : input.presetId, isCustom ? name : input.presetDisplayName);
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__plan__channel__switch__intent(input) {
  if (input.channelId.length === 0 || !input.hasPerf) {
    return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__channel__switch__intentN5noActS2626;
  }
  const _bind = input.currentSelectedId;
  let hasCurrent;
  if (_bind === undefined) {
    hasCurrent = false;
  } else {
    const _Some = _bind;
    const _id = _Some;
    hasCurrent = _id.length > 0;
  }
  const _bind$2 = input.currentSelectedId;
  let sameAsCurrent;
  if (_bind$2 === undefined) {
    sameAsCurrent = false;
  } else {
    const _Some = _bind$2;
    const _id = _Some;
    sameAsCurrent = _id === input.channelId;
  }
  if (!hasCurrent && !input.rowPress || sameAsCurrent) {
    return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__channel__switch__intentN5noActS2626;
  }
  if (input.hasExistingTiming && (input.existingChannelId === input.channelId && (!input.rowPress && input.nowMs - input.existingStartedAtMs < 500))) {
    return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__channel__switch__intentN5noActS2626;
  }
  const cachedWindowReady = !input.cachedStale && (input.cachedMessageCount > 0 && (!input.underfilled && (input.hasUserId && input.hasOpeningContext)));
  const triggerPreload = !cachedWindowReady && (input.hasToken && (input.hasUserId && input.isWarming));
  const hasPriorPreload = !cachedWindowReady && (input.hasToken && input.hasPriorPreload);
  const floorOk = !input.hasRevisionFloor || input.hasSettledRevision && input.settledRevision >= input.revisionFloor;
  const adoptSettledPreload = hasPriorPreload && (!input.hasLocalChanges && (input.hasSettledPreload && floorOk));
  const messagesAlreadyPresent = !input.cachedStale && input.cachedMessageCount > 0;
  const cache = cachedWindowReady ? "hit" : hasPriorPreload || triggerPreload ? "preload" : "miss";
  const hasMessagesMsZero = cache === "hit" || (adoptSettledPreload || messagesAlreadyPresent);
  return new _M0TP37xmatrix8web__mbt12shell__state19MbtSwitchIntentPlan(true, true, triggerPreload, adoptSettledPreload, cache, input.documentHidden, hasMessagesMsZero);
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__plan__switch__checkpoint__arm(input) {
  const _bind = input.selectedChannelId;
  let matchesSelected;
  if (_bind === undefined) {
    matchesSelected = false;
  } else {
    const _Some = _bind;
    const _id = _Some;
    matchesSelected = _id === input.activeChannelId;
  }
  let _tmp;
  if (!input.hasActive) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (!matchesSelected) {
      _tmp$2 = true;
    } else {
      let _tmp$3;
      if (input.checkpointClosed) {
        _tmp$3 = true;
      } else {
        let _tmp$4;
        const _p = input.view;
        const _p$2 = "messages";
        if (!(_p === _p$2)) {
          _tmp$4 = true;
        } else {
          _tmp$4 = !input.hasToken || !input.hasUserId;
        }
        _tmp$3 = _tmp$4;
      }
      _tmp$2 = _tmp$3;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__switch__checkpoint__armN6recordS2644;
  }
  if (input.documentHidden) {
    return _M0FP37xmatrix8web__mbt12shell__state33ss__plan__switch__checkpoint__armN6recordS2645;
  }
  const remaining = input.switchWaitMs - (input.nowMs - input.startedAtMs);
  const clamped = remaining > 0 ? remaining : 0;
  return new _M0TP37xmatrix8web__mbt12shell__state23MbtSwitchCheckpointPlan("arm_timer", _M0MPC16double6Double7to__int(_M0MPC16double6Double4ceil(clamped)));
}
function _M0FP37xmatrix8web__mbt12shell__state32ss__plan__switch__stalled__stage(input) {
  const stage = !input.hasMessagesMs ? "messages" : input.hasOpeningContext ? "frame" : "context";
  const elapsed = input.nowMs - input.startedAtMs;
  const clamped = elapsed > 0 ? elapsed : 0;
  return new _M0TP37xmatrix8web__mbt12shell__state27MbtSwitchStalledStageResult(stage, _M0MPC16double6Double7to__int(_M0MPC16double6Double5round(clamped)));
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__compute__switch__approx__count(input) {
  const a = input.hasCatalogMessageCount ? input.catalogMessageCount : -1;
  const b = input.hasCatalogHead ? input.catalogHead : -1;
  const c = input.hasHeldHead ? input.heldHead : -1;
  const d = input.hasHeldWindow ? input.heldMessageCount : -1;
  return _M0FP37xmatrix8web__mbt12shell__state12max__double4(a, b, c, d);
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__derive__opening__frame__state(input) {
  const selectedChannelProvisional = input.hasProvisionalChannel;
  const selectedChannelKnown = input.hasAuthoritativeChannel;
  const _bind = input.enteredChannelId;
  let enteredSame;
  if (_bind === undefined) {
    enteredSame = false;
  } else {
    const _Some = _bind;
    const _id = _Some;
    enteredSame = _id === input.selectedChannelId;
  }
  const enteringStaleCachedChannel = input.hasSelectedChannelId && (!selectedChannelProvisional && (!enteredSame && input.cachedWindowStale));
  const historyRenderAuthorized = input.hasMobileFixture || input.hasUserId && (input.hasSelectedChannelId && !enteringStaleCachedChannel);
  const awaitingOpeningMemory = input.awaitingBundle && (input.hasUserId && (input.hasAuthoritativeChannel && (input.heldMessageCount > 0 && (!input.heldIsProvisional && (!input.hasLocalChanges && !input.hasOpeningContext)))));
  return new _M0TP37xmatrix8web__mbt12shell__state20MbtOpeningFrameState(selectedChannelProvisional, selectedChannelKnown, enteringStaleCachedChannel, historyRenderAuthorized, awaitingOpeningMemory);
}
function _M0FP37xmatrix8web__mbt12shell__state30ss__plan__pointer__row__intent(input) {
  if (input.eventKind === "over") {
    const schedule = input.channelId.length > 0 && input.pointerType === "mouse";
    return new _M0TP37xmatrix8web__mbt12shell__state23MbtPointerRowIntentPlan(true, schedule, false, false);
  }
  if (input.channelId.length === 0) {
    return _M0FP37xmatrix8web__mbt12shell__state30ss__plan__pointer__row__intentN6recordS2672;
  }
  const primaryUnmodified = input.button === 0 && (!input.metaKey && (!input.ctrlKey && (!input.shiftKey && !input.altKey)));
  const skipPreloadOnHit = primaryUnmodified && input.switchTimingIsHitForChannel;
  return new _M0TP37xmatrix8web__mbt12shell__state23MbtPointerRowIntentPlan(false, false, primaryUnmodified, !skipPreloadOnHit);
}
function _M0FP37xmatrix8web__mbt12shell__state36ss__can__stage__fast__frame0__switch(input) {
  const _bind = input.currentSpaceId;
  let sameSpace;
  if (_bind === undefined) {
    sameSpace = false;
  } else {
    const _Some = _bind;
    const _sid = _Some;
    sameSpace = _sid === input.channelSpaceId;
  }
  const isCleanPreviewBlockTarget = !input.hasDocumentTarget || !input.includeUrlHash && input.documentTargetKind === "block";
  return input.channelInState && (!input.isMobileViewport && (!input.hasMobileFixture && (!input.isExtensionCompanion && (input.currentView === "messages" && (!input.composingConversation && (!input.hasSelectedPageId && (sameSpace && (input.nextRouteSpaceIdMatchesChannel && (isCleanPreviewBlockTarget && (!input.hasNextHash && (!input.hasExistingTargetDraft && (!input.targetIsThread && (!input.currentIsThread && !input.hasLocalChanges)))))))))))));
}
function _M0FP37xmatrix8web__mbt12shell__state39ss__fast__switch__target__matches__tail(input) {
  if (!input.hasTailMessageId) {
    return false;
  }
  const docOk = !input.hasDocumentTarget || input.documentTargetKind === "block" && input.documentTargetBlockId === input.tailMessageId;
  const effOk = !input.hasEffectiveTargetId || input.effectiveTargetId === input.tailMessageId;
  return docOk && effOk;
}
function _M0FP37xmatrix8web__mbt12shell__state29ss__plan__channel__navigation(input) {
  const _bind = input.currentSelectedChannelId;
  let changingChannel;
  if (_bind === undefined) {
    changingChannel = true;
  } else {
    const _Some = _bind;
    const _id = _Some;
    const _p = input.channelId;
    changingChannel = !(_id === _p);
  }
  const _bind$2 = input.nextRouteSpaceId;
  let routeMatchesSpace;
  if (_bind$2 === undefined) {
    routeMatchesSpace = false;
  } else {
    const _Some = _bind$2;
    const _sid = _Some;
    routeMatchesSpace = _sid === input.channelSpaceId;
  }
  const pendingExplicitSpaceId = routeMatchesSpace ? undefined : input.channelSpaceId;
  const _bind$3 = input.lastMessageId;
  let lastMsgMatches;
  if (_bind$3 === undefined) {
    lastMsgMatches = false;
  } else {
    const _Some = _bind$3;
    const _mid = _Some;
    lastMsgMatches = _mid === input.resolvedBlockId;
  }
  const stalePreviewTarget = input.resolvedAddressKind === "block" && (!input.includeUrlHash && (!lastMsgMatches && (input.hasSequence && (input.hasChannelHead && input.sequence < input.channelHead))));
  const jumpAction = input.resolvedAddressKind === "heading" ? "queue_heading" : input.resolvedAddressKind === "block" ? (stalePreviewTarget ? "cancel" : input.includeUrlHash ? "queue_block_explicit" : "queue_block_preview") : input.resolvedAddressKind === "section" ? "clear_for_section" : "cancel";
  let switchMode;
  if (changingChannel) {
    switchMode = input.canStageFastFrame0 ? "stage_fast_frame0" : "mobile_forward";
  } else {
    const _bind$4 = input.fastSwitchSnapshotChannelId;
    let matchesStaged;
    if (_bind$4 === undefined) {
      matchesStaged = false;
    } else {
      const _Some = _bind$4;
      const _id = _Some;
      matchesStaged = _id === input.channelId;
    }
    switchMode = matchesStaged ? "flush_fast_switch" : "direct_commit";
  }
  return new _M0TP37xmatrix8web__mbt12shell__state24MbtChannelNavigationPlan(changingChannel, input.composingConversation, pendingExplicitSpaceId, !input.hasImmediateHistory, stalePreviewTarget, jumpAction, switchMode);
}
function _M0FP37xmatrix8web__mbt12shell__state38ss__find__stale__provisional__channels(spaceId, cachedRows, authoritativeChannelIds) {
  if (spaceId.length === 0) {
    return [];
  }
  const stale = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < cachedRows.length) {
      const row = i >>> 0 < cachedRows.length ? cachedRows[i] : $oob();
      if (row.spaceId === spaceId && (!row.inRealtime && !_M0FP37xmatrix8web__mbt12shell__state20array__contains__str(authoritativeChannelIds, row.channelId))) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(stale, row.channelId);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8web__mbt12shell__state21to__fixed__str__array(stale);
}
function _M0FP37xmatrix8web__mbt12shell__state34ss__plan__forget__deleted__channel(input) {
  const _bind = input.selectedChannelId;
  let clearSelection;
  if (_bind === undefined) {
    clearSelection = false;
  } else {
    const _Some = _bind;
    const _id = _Some;
    clearSelection = _id === input.channelId;
  }
  const _bind$2 = input.routeNamedChannelId;
  let routeMatches;
  if (_bind$2 === undefined) {
    routeMatches = false;
  } else {
    const _Some = _bind$2;
    const _id = _Some;
    routeMatches = _id === input.channelId;
  }
  let redirectPath;
  if (routeMatches) {
    const _bind$3 = input.spaceAppPath;
    if (_bind$3 === undefined) {
      redirectPath = "/app";
    } else {
      const _Some = _bind$3;
      const _p = _Some;
      redirectPath = _p.length > 0 ? `${_p}/channels` : "/app";
    }
  } else {
    redirectPath = "";
  }
  return new _M0TP37xmatrix8web__mbt12shell__state27MbtForgetDeletedChannelPlan(clearSelection, clearSelection && input.isExtensionCompanion, routeMatches, redirectPath);
}
function _M0FP37xmatrix8web__mbt12shell__state31ss__plan__purge__revoked__space(input) {
  if (input.spaceId.length === 0) {
    return new _M0TP37xmatrix8web__mbt12shell__state24MbtPurgeRevokedSpacePlan(false, [], false, false, false, false, false, false);
  }
  const combined = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < input.channelIdsInSpace.length) {
      const _tmp$2 = input.channelIdsInSpace;
      const id = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
      if (!_M0FP37xmatrix8web__mbt12shell__state18buf__contains__str(combined, id)) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(combined, id);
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
    if (i < input.cachedChannelIdsInSpace.length) {
      const _tmp$3 = input.cachedChannelIdsInSpace;
      const id = i >>> 0 < _tmp$3.length ? _tmp$3[i] : $oob();
      if (!_M0FP37xmatrix8web__mbt12shell__state18buf__contains__str(combined, id)) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt12shell__state23MbtChannelReadSeqUpdateE(combined, id);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const affected = _M0FP37xmatrix8web__mbt12shell__state21to__fixed__str__array(combined);
  const _bind = input.selectedChannelId;
  let clearSelection;
  if (_bind === undefined) {
    clearSelection = false;
  } else {
    const _Some = _bind;
    const _id = _Some;
    clearSelection = _M0FP37xmatrix8web__mbt12shell__state20array__contains__str(affected, _id);
  }
  return new _M0TP37xmatrix8web__mbt12shell__state24MbtPurgeRevokedSpacePlan(true, affected, clearSelection, clearSelection && input.isExtensionCompanion, input.hasUserId, input.hasActiveTailStore, !input.hasActiveTailStore && input.hasUserId, input.broadcast);
}
function _M0FP37xmatrix8web__mbt12shell__state53ss__should__clear__selection__on__provisional__revoke(input) {
  if (input.channelId.length === 0) {
    return false;
  }
  const _bind = input.selectedChannelId;
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _id = _Some;
    return _id === input.channelId && (!input.inRealtime && !input.inChannelsList);
  }
}
function _M0FP37xmatrix8web__mbt12shell__state39ss__can__prepare__fast__channel__switch(input) {
  return !input.hasMobileFixture && (input.hasUserId && (input.hasHeldWindow && (input.heldMessageCount > 0 && (input.hasOpeningContext && !input.cachedStale))));
}
function _M0FP37xmatrix8web__mbt12shell__state31ss__merge__channel__high__water(input) {
  const prevHead = input.hasPrev ? input.prevHeadSequence : 0;
  const chHead = input.hasChannel ? input.channelHeadSequence : 0;
  const rtHead = input.hasRealtime ? input.realtimeHeadSequence : 0;
  const nextHead = _M0FP37xmatrix8web__mbt12shell__state12max__double3(prevHead, chHead, rtHead);
  const chRev = input.hasChannelRevision ? input.channelContentRevision : 0;
  const rtRev = input.hasRealtimeRevision ? input.realtimeContentRevision : 0;
  const candidateRev = chRev >= rtRev ? chRev : rtRev;
  const prevRev = input.hasPrevRevision ? input.prevContentRevision : 0;
  const hasNextRevision = candidateRev > 0 || input.hasPrevRevision;
  const nextContentRevision = candidateRev > 0 ? (prevRev >= candidateRev ? prevRev : candidateRev) : prevRev;
  const headAdvanced = nextHead > prevHead;
  const revAdvanced = hasNextRevision && (!input.hasPrevRevision || nextContentRevision > prevRev);
  const shouldStore = headAdvanced || revAdvanced;
  const hasResult = input.hasChannel || (input.hasRealtime || input.hasPrev);
  return new _M0TP37xmatrix8web__mbt12shell__state23MbtHighWaterMergeResult(hasResult, shouldStore, nextHead, hasNextRevision, nextContentRevision);
}
function _M0FP37xmatrix8web__mbt12shell__state35ss__plan__preload__channel__history(input) {
  if (!input.hasToken || !input.hasUserId) {
    return _M0FP37xmatrix8web__mbt12shell__state35ss__plan__preload__channel__historyN6recordS2760;
  }
  const windowUpToDate = input.hasHeldWindow && (input.heldMessageCount > 0 && (!input.heldIsStale && !(input.heldHasOlderMessages && input.heldNeedsMoreOpeningRows)));
  if (windowUpToDate && (!input.isWarming && input.hasOpeningMemory)) {
    return new _M0TP37xmatrix8web__mbt12shell__state14MbtPreloadPlan("warm_from_held", input.hasVerifiedEdits, !input.hasVerifiedEdits && input.hasHeldContentRevision, true);
  }
  return _M0FP37xmatrix8web__mbt12shell__state35ss__plan__preload__channel__historyN6recordS2761;
}
function _M0FP37xmatrix8web__mbt12shell__state30ss__plan__sidecar__application(input) {
  const _bind = input.openBundleSpaceId;
  let resolvedSpaceId;
  if (_bind === undefined) {
    resolvedSpaceId = input.fallbackSpaceId;
  } else {
    const _Some = _bind;
    const _s = _Some;
    resolvedSpaceId = _s;
  }
  if (!input.hasUserId) {
    return new _M0TP37xmatrix8web__mbt12shell__state19MbtSidecarApplyPlan(resolvedSpaceId, false, false, false, false);
  }
  let hasSpace;
  if (resolvedSpaceId === undefined) {
    hasSpace = false;
  } else {
    const _Some = resolvedSpaceId;
    const _s = _Some;
    hasSpace = _s.length > 0;
  }
  const applyOpenBundle = input.hasOpenBundle;
  const seedEmptyMemory = input.emptyMemoryContext && hasSpace;
  const seedBundledPageEdits = input.hasPageEdits && input.hasContentRevision;
  const touched = applyOpenBundle || (seedEmptyMemory || seedBundledPageEdits);
  return new _M0TP37xmatrix8web__mbt12shell__state19MbtSidecarApplyPlan(resolvedSpaceId, applyOpenBundle, seedEmptyMemory, seedBundledPageEdits, touched && input.historyBookHasChannel);
}
function _M0FP37xmatrix8web__mbt12shell__state31ss__plan__history__query__scope(input) {
  if (input.extendSnapshot) {
    return _M0FP37xmatrix8web__mbt12shell__state31ss__plan__history__query__scopeN6recordS2776;
  }
  const _p = input.heldContentRevisionScope;
  const _p$2 = input.catalogContentRevision;
  const contentRevision = _p >= _p$2 ? _p : _p$2;
  const isSequenceOlderQuery = input.hasBeforeSequence;
  const isPositionOlderQuery = input.hasBeforePosition;
  const isOlderPageQuery = isSequenceOlderQuery || isPositionOlderQuery;
  const queryScopeHead = isSequenceOlderQuery ? 0 : isPositionOlderQuery ? contentRevision : input.knownHead;
  const isInitialTail = input.limit === input.initialHistoryLimit && (!input.hasBefore && (!input.hasBeforeSequence && (!input.hasBeforePosition && !input.hasAfterSequence)));
  const tryTakePreload = !input.freshWindow && isInitialTail;
  const includeOpenBundle = isInitialTail || isPositionOlderQuery;
  const staleTimeMs = input.freshWindow ? 0 : isOlderPageQuery ? 300000 : 1000;
  const useOlderTimeout = isOlderPageQuery && !input.hasCustomTimeout;
  return new _M0TP37xmatrix8web__mbt12shell__state24MbtHistoryQueryScopePlan(false, contentRevision, queryScopeHead, isSequenceOlderQuery, isPositionOlderQuery, isOlderPageQuery, isInitialTail, tryTakePreload, includeOpenBundle, isInitialTail, staleTimeMs, useOlderTimeout, useOlderTimeout ? input.olderHistoryFetchTimeoutMs : 0, isOlderPageQuery);
}
function _M0FP37xmatrix8web__mbt12shell__state37ss__plan__authoritative__head__update(input) {
  if (!input.hasCandidate || !_M0FP37xmatrix8web__mbt12shell__state29is__safe__nonneg__int__double(input.candidateHead)) {
    return new _M0TP37xmatrix8web__mbt12shell__state32MbtAuthoritativeHeadUpdateResult(false, input.prevHead);
  }
  if (input.consecutiveOnly) {
    if (input.candidateHead < 1 || !input.hasPrev) {
      return new _M0TP37xmatrix8web__mbt12shell__state32MbtAuthoritativeHeadUpdateResult(false, input.prevHead);
    }
    if (input.candidateHead === input.prevHead + 1) {
      return new _M0TP37xmatrix8web__mbt12shell__state32MbtAuthoritativeHeadUpdateResult(true, input.candidateHead);
    }
    return new _M0TP37xmatrix8web__mbt12shell__state32MbtAuthoritativeHeadUpdateResult(false, input.prevHead);
  }
  const base = input.hasPrev ? input.prevHead : 0;
  return input.candidateHead > base ? new _M0TP37xmatrix8web__mbt12shell__state32MbtAuthoritativeHeadUpdateResult(true, input.candidateHead) : new _M0TP37xmatrix8web__mbt12shell__state32MbtAuthoritativeHeadUpdateResult(false, base);
}
function _M0FP37xmatrix8web__mbt12shell__state38ss__plan__history__page__post__process(input) {
  const fallbackProves = !input.hasBeforeSequence && (!input.hasBeforePosition && ((!input.hasAfterSequence || input.replacesWindow) && (!input.hasBefore && (!input.alreadyHasAuthoritativeHead && (input.hasPageHistoryHead && (input.pageHistoryHead > 0 && input.latestPageSequence >= input.pageHistoryHead))))));
  return new _M0TP37xmatrix8web__mbt12shell__state29MbtHistoryPagePostProcessPlan(input.provesSequenceHead || fallbackProves, input.hasFreshInkReadState || input.hasPrincipalAckedSequence);
}
function _M0FP37xmatrix8web__mbt12shell__state40ss__plan__history__clear__or__invalidate(input) {
  if (input.mode === "clear") {
    if (!input.hasChannelId) {
      return _M0FP37xmatrix8web__mbt12shell__state40ss__plan__history__clear__or__invalidateN6recordS2792;
    }
    return new _M0TP37xmatrix8web__mbt12shell__state31MbtHistoryClearOrInvalidatePlan("clear_channel", !input.bookHasChannel && input.isSelectedChannel);
  }
  if (!input.bookHasChannel || !input.isSelectedChannel && !input.hasLocalChanges) {
    return new _M0TP37xmatrix8web__mbt12shell__state31MbtHistoryClearOrInvalidatePlan("clear_channel", !input.bookHasChannel && input.isSelectedChannel);
  }
  return new _M0TP37xmatrix8web__mbt12shell__state31MbtHistoryClearOrInvalidatePlan("invalidate_in_place", input.isSelectedChannel);
}
function _M0FP37xmatrix8web__mbt12shell__state45ss__plan__sidecar__invalidation__on__revision(input) {
  const advanced = input.hasNextRevision && (input.hasPrevRevision && input.nextRevision > input.prevRevision);
  return new _M0TP37xmatrix8web__mbt12shell__state34MbtRevisionSidecarInvalidationPlan(advanced, advanced && input.hasUserId, advanced);
}
function _M0FP37xmatrix8web__mbt12shell__state33ss__plan__apply__channel__history(input) {
  const rebuilt = input.mode === "rebuild" && input.windowChanged;
  const sidecar = _M0FP37xmatrix8web__mbt12shell__state45ss__plan__sidecar__invalidation__on__revision(new _M0TP37xmatrix8web__mbt12shell__state35MbtRevisionSidecarInvalidationInput(input.hasUserId, input.hasPrevRevision, input.prevRevision, input.hasNextRevision, input.nextRevision));
  return new _M0TP37xmatrix8web__mbt12shell__state26MbtApplyChannelHistoryPlan(rebuilt, rebuilt && input.hasMore, sidecar.invalidateOpenBundle, sidecar.invalidatePageMessageEdits, input.messageCount > 0, input.messageCount > 0 && !input.isSelectedChannel);
}
function _M0FP37xmatrix8web__mbt12shell__state32ss__plan__channel__summary__sync(input) {
  const nextMessageCount = input.hasMessageCount && input.incomingMessageCount > 0 ? (input.incomingMessageCount > input.currentMessageCount ? input.incomingMessageCount : input.currentMessageCount) : input.currentMessageCount;
  const useIncomingUpdatedAt = input.hasUpdatedAt && input.incomingUpdatedAtMs > input.currentUpdatedAtMs;
  const previewEligible = input.hasLastMessage && (!input.hasCurrentLastMessage || input.incomingPreviewTimeMs >= input.currentPreviewTimeMs);
  const useIncomingLastMessage = previewEligible && !(input.hasCurrentLastMessage && input.lastMessageSameValue);
  const changed = nextMessageCount !== input.currentMessageCount || (useIncomingUpdatedAt || useIncomingLastMessage);
  return new _M0TP37xmatrix8web__mbt12shell__state25MbtChannelSummarySyncPlan(changed, nextMessageCount, useIncomingUpdatedAt, useIncomingLastMessage);
}
function _M0FP37xmatrix8web__mbt12shell__state31ss__plan__apply__focus__history(input) {
  if (input.needsPrefix) {
    return _M0FP37xmatrix8web__mbt12shell__state31ss__plan__apply__focus__historyN6recordS2805;
  }
  if (input.hasHeldRevision && (input.hasContentRevision && input.contentRevision > input.heldRevision)) {
    return _M0FP37xmatrix8web__mbt12shell__state31ss__plan__apply__focus__historyN6recordS2806;
  }
  return _M0FP37xmatrix8web__mbt12shell__state31ss__plan__apply__focus__historyN6recordS2807;
}
function _M0FP37xmatrix8web__mbt12shell__state31ss__plan__head__catch__up__step(input) {
  if (!input.stillOpen) {
    return new _M0TP37xmatrix8web__mbt12shell__state22MbtHeadCatchUpStepPlan("abort", false, input.cursor);
  }
  if (!input.deltaAccepted) {
    return new _M0TP37xmatrix8web__mbt12shell__state22MbtHeadCatchUpStepPlan("rebuild", false, input.cursor);
  }
  const collectMessages = input.messageCount > 0;
  if (!input.hasMore) {
    return new _M0TP37xmatrix8web__mbt12shell__state22MbtHeadCatchUpStepPlan("done", collectMessages, input.cursor);
  }
  if (input.latestPageSequence <= input.cursor) {
    return new _M0TP37xmatrix8web__mbt12shell__state22MbtHeadCatchUpStepPlan("rebuild", collectMessages, input.cursor);
  }
  if ((input.pageIndex + 1 | 0) >= input.maxPages) {
    return new _M0TP37xmatrix8web__mbt12shell__state22MbtHeadCatchUpStepPlan("rebuild", collectMessages, input.latestPageSequence);
  }
  return new _M0TP37xmatrix8web__mbt12shell__state22MbtHeadCatchUpStepPlan("continue", collectMessages, input.latestPageSequence);
}
function _M0FP37xmatrix8web__mbt12shell__state43ss__should__revalidate__on__merge__revision(input) {
  return input.hasIncomingRevision && (input.hasHeldRevision && input.incomingRevision > input.heldRevision);
}
export { _M0FP37xmatrix8web__mbt12shell__state41ss__resolve__referenced__channel__indices as ssResolveReferencedChannelIndices, _M0FP37xmatrix8web__mbt12shell__state44ss__plan__timeline__scroll__position__change as ssPlanTimelineScrollPositionChange, _M0FP37xmatrix8web__mbt12shell__state34ss__should__hold__timeline__bottom as ssShouldHoldTimelineBottom, _M0FP37xmatrix8web__mbt12shell__state37ss__plan__timeline__layout__pre__jump as ssPlanTimelineLayoutPreJump, _M0FP37xmatrix8web__mbt12shell__state33ss__plan__timeline__jump__outcome as ssPlanTimelineJumpOutcome, _M0FP37xmatrix8web__mbt12shell__state32ss__plan__timeline__tail__scroll as ssPlanTimelineTailScroll, _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__unsent__action as ssPlanTimelineUnsentAction, _M0FP37xmatrix8web__mbt12shell__state31ss__plan__thread__root__context as ssPlanThreadRootContext, _M0FP37xmatrix8web__mbt12shell__state32ss__plan__timeline__row__overlay as ssPlanTimelineRowOverlay, _M0FP37xmatrix8web__mbt12shell__state30ss__plan__older__history__load as ssPlanOlderHistoryLoad, _M0FP37xmatrix8web__mbt12shell__state29ss__plan__older__page__commit as ssPlanOlderPageCommit, _M0FP37xmatrix8web__mbt12shell__state20ss__plan__jump__seek as ssPlanJumpSeek, _M0FP37xmatrix8web__mbt12shell__state53ss__build__space__preferred__language__metadata__json as ssBuildSpacePreferredLanguageMetadataJson, _M0FP37xmatrix8web__mbt12shell__state24ss__plan__rename__entity as ssPlanRenameEntity, _M0FP37xmatrix8web__mbt12shell__state34ss__validate__administered__member as ssValidateAdministeredMember, _M0FP37xmatrix8web__mbt12shell__state36ss__validate__invite__space__members as ssValidateInviteSpaceMembers, _M0FP37xmatrix8web__mbt12shell__state23ss__plan__create__space as ssPlanCreateSpace, _M0FP37xmatrix8web__mbt12shell__state29ss__plan__start__blank__space as ssPlanStartBlankSpace, _M0FP37xmatrix8web__mbt12shell__state29ss__plan__internal__app__link as ssPlanInternalAppLink, _M0FP37xmatrix8web__mbt12shell__state45ss__plan__internal__channel__link__resolution as ssPlanInternalChannelLinkResolution, _M0FP37xmatrix8web__mbt12shell__state35ss__plan__create__new__conversation as ssPlanCreateNewConversation, _M0FP37xmatrix8web__mbt12shell__state36ss__plan__embed__start__conversation as ssPlanEmbedStartConversation, _M0FP37xmatrix8web__mbt12shell__state27ss__plan__embed__open__path as ssPlanEmbedOpenPath, _M0FP37xmatrix8web__mbt12shell__state36ss__can__update__channel__visibility as ssCanUpdateChannelVisibility, _M0FP37xmatrix8web__mbt12shell__state41ss__should__seed__empty__created__channel as ssShouldSeedEmptyCreatedChannel, _M0FP37xmatrix8web__mbt12shell__state39ss__plan__begin__conversation__recovery as ssPlanBeginConversationRecovery, _M0FP37xmatrix8web__mbt12shell__state23ss__plan__startup__gate as ssPlanStartupGate, _M0FP37xmatrix8web__mbt12shell__state25ss__plan__focus__dispatch as ssPlanFocusDispatch, _M0FP37xmatrix8web__mbt12shell__state25ss__plan__workspace__load as ssPlanWorkspaceLoad, _M0FP37xmatrix8web__mbt12shell__state34ss__plan__route__selection__change as ssPlanRouteSelectionChange, _M0FP37xmatrix8web__mbt12shell__state36ss__plan__last__conversation__reopen as ssPlanLastConversationReopen, _M0FP37xmatrix8web__mbt12shell__state42ss__plan__reopened__conversation__fallback as ssPlanReopenedConversationFallback, _M0FP37xmatrix8web__mbt12shell__state34ss__plan__working__space__redirect as ssPlanWorkingSpaceRedirect, _M0FP37xmatrix8web__mbt12shell__state31ss__plan__canonical__path__sync as ssPlanCanonicalPathSync, _M0FP37xmatrix8web__mbt12shell__state37ss__view__preserves__return__location as ssViewPreservesReturnLocation, _M0FP37xmatrix8web__mbt12shell__state38ss__should__auto__open__desktop__setup as ssShouldAutoOpenDesktopSetup, _M0FP37xmatrix8web__mbt12shell__state26ss__audit__revoked__spaces as ssAuditRevokedSpaces, _M0FP37xmatrix8web__mbt12shell__state29ss__is__history__cache__shown as ssIsHistoryCacheShown, _M0FP37xmatrix8web__mbt12shell__state42ss__plan__agent__trace__channel__reconcile as ssPlanAgentTraceChannelReconcile, _M0FP37xmatrix8web__mbt12shell__state34ss__plan__agent__trace__invalidate as ssPlanAgentTraceInvalidate, _M0FP37xmatrix8web__mbt12shell__state32ss__can__prewarm__older__history as ssCanPrewarmOlderHistory, _M0FP37xmatrix8web__mbt12shell__state33ss__derive__embed__display__state as ssDeriveEmbedDisplayState, _M0FP37xmatrix8web__mbt12shell__state27ss__plan__app__view__change as ssPlanAppViewChange, _M0FP37xmatrix8web__mbt12shell__state30ss__plan__open__human__profile as ssPlanOpenHumanProfile, _M0FP37xmatrix8web__mbt12shell__state32ss__plan__remote__history__apply as ssPlanRemoteHistoryApply, _M0FP37xmatrix8web__mbt12shell__state31ss__build__embed__channel__path as ssBuildEmbedChannelPath, _M0FP37xmatrix8web__mbt12shell__state32ss__build__history__preload__key as ssBuildHistoryPreloadKey, _M0FP37xmatrix8web__mbt12shell__state29ss__build__string__tuple__key as ssBuildStringTupleKey, _M0FP37xmatrix8web__mbt12shell__state38ss__plan__workspace__refetch__interval as ssPlanWorkspaceRefetchInterval, _M0FP37xmatrix8web__mbt12shell__state44ss__diff__observed__channel__read__sequences as ssDiffObservedChannelReadSequences, _M0FP37xmatrix8web__mbt12shell__state38ss__collect__event__view__channel__ids as ssCollectEventViewChannelIds, _M0FP37xmatrix8web__mbt12shell__state31ss__collect__agent__sender__ids as ssCollectAgentSenderIds, _M0FP37xmatrix8web__mbt12shell__state33ss__project__renderable__outgoing as ssProjectRenderableOutgoing, _M0FP37xmatrix8web__mbt12shell__state45ss__build__agent__registration__command__json as ssBuildAgentRegistrationCommandJson, _M0FP37xmatrix8web__mbt12shell__state37ss__build__collaborator__action__json as ssBuildCollaboratorActionJson, _M0FP37xmatrix8web__mbt12shell__state35ss__plan__dismiss__problem__message as ssPlanDismissProblemMessage, _M0FP37xmatrix8web__mbt12shell__state41ss__is__dismiss__recall__tolerable__error as ssIsDismissRecallTolerableError, _M0FP37xmatrix8web__mbt12shell__state39ss__plan__install__desktop__cli__result as ssPlanInstallDesktopCliResult, _M0FP37xmatrix8web__mbt12shell__state23ss__plan__delete__space as ssPlanDeleteSpace, _M0FP37xmatrix8web__mbt12shell__state32ss__build__space__channels__path as ssBuildSpaceChannelsPath, _M0FP37xmatrix8web__mbt12shell__state29ss__build__space__pages__path as ssBuildSpacePagesPath, _M0FP37xmatrix8web__mbt12shell__state34ss__plan__timeline__assembly__mode as ssPlanTimelineAssemblyMode, _M0FP37xmatrix8web__mbt12shell__state48ss__should__fallback__recall__after__crdt__error as ssShouldFallbackRecallAfterCrdtError, _M0FP37xmatrix8web__mbt12shell__state44ss__should__request__live__channel__snapshot as ssShouldRequestLiveChannelSnapshot, _M0FP37xmatrix8web__mbt12shell__state32ss__plan__send__channel__message as ssPlanSendChannelMessage, _M0FP37xmatrix8web__mbt12shell__state36ss__plan__deliver__outgoing__message as ssPlanDeliverOutgoingMessage, _M0FP37xmatrix8web__mbt12shell__state31ss__advance__channel__watermark as ssAdvanceChannelWatermark, _M0FP37xmatrix8web__mbt12shell__state45ss__select__connector__result__channel__index as ssSelectConnectorResultChannelIndex, _M0FP37xmatrix8web__mbt12shell__state33ss__plan__outgoing__send__failure as ssPlanOutgoingSendFailure, _M0FP37xmatrix8web__mbt12shell__state34ss__plan__resolve__unsent__message as ssPlanResolveUnsentMessage, _M0FP37xmatrix8web__mbt12shell__state46ss__should__stage__extension__pending__message as ssShouldStageExtensionPendingMessage, _M0FP37xmatrix8web__mbt12shell__state34ss__filter__new__edit__attachments as ssFilterNewEditAttachments, _M0FP37xmatrix8web__mbt12shell__state34ss__resolve__edit__attachment__ref as ssResolveEditAttachmentRef, _M0FP37xmatrix8web__mbt12shell__state23ss__plan__edit__message as ssPlanEditMessage, _M0FP37xmatrix8web__mbt12shell__state37ss__reconcile__committed__attachments as ssReconcileCommittedAttachments, _M0FP37xmatrix8web__mbt12shell__state24ss__can__change__message as ssCanChangeMessage, _M0FP37xmatrix8web__mbt12shell__state48ss__should__optimistically__patch__questionnaire as ssShouldOptimisticallyPatchQuestionnaire, _M0FP37xmatrix8web__mbt12shell__state34ss__is__permanent__outbox__refusal as ssIsPermanentOutboxRefusal, _M0FP37xmatrix8web__mbt12shell__state45ss__should__run__edit__picture__normalization as ssShouldRunEditPictureNormalization, _M0FP37xmatrix8web__mbt12shell__state26ss__compute__window__title as ssComputeWindowTitle, _M0FP37xmatrix8web__mbt12shell__state34ss__compute__desktop__frame__class as ssComputeDesktopFrameClass, _M0FP37xmatrix8web__mbt12shell__state32ss__compute__local__setup__ready as ssComputeLocalSetupReady, _M0FP37xmatrix8web__mbt12shell__state33ss__sum__channel__mention__counts as ssSumChannelMentionCounts, _M0FP37xmatrix8web__mbt12shell__state47ss__select__desktop__notification__event__index as ssSelectDesktopNotificationEventIndex, _M0FP37xmatrix8web__mbt12shell__state39ss__format__desktop__notification__body as ssFormatDesktopNotificationBody, _M0FP37xmatrix8web__mbt12shell__state46ss__should__start__desktop__cli__session__sync as ssShouldStartDesktopCliSessionSync, _M0FP37xmatrix8web__mbt12shell__state44ss__plan__desktop__cli__session__saved__step as ssPlanDesktopCliSessionSavedStep, _M0FP37xmatrix8web__mbt12shell__state36ss__can__reconnect__desktop__machine as ssCanReconnectDesktopMachine, _M0FP37xmatrix8web__mbt12shell__state42ss__should__force__replace__desktop__owner as ssShouldForceReplaceDesktopOwner, _M0FP37xmatrix8web__mbt12shell__state31ss__plan__reconnect__post__save as ssPlanReconnectPostSave, _M0FP37xmatrix8web__mbt12shell__state42ss__resolve__reconnect__hostname__fallback as ssResolveReconnectHostnameFallback, _M0FP37xmatrix8web__mbt12shell__state32ss__check__add__local__workspace as ssCheckAddLocalWorkspace, _M0FP37xmatrix8web__mbt12shell__state33ss__check__desktop__daemon__start as ssCheckDesktopDaemonStart, _M0FP37xmatrix8web__mbt12shell__state29ss__check__account__unchanged as ssCheckAccountUnchanged, _M0FP37xmatrix8web__mbt12shell__state33ss__should__check__local__runtime as ssShouldCheckLocalRuntime, _M0FP37xmatrix8web__mbt12shell__state38ss__plan__desktop__notification__reply as ssPlanDesktopNotificationReply, _M0FP37xmatrix8web__mbt12shell__state35ss__is__lifecycle__control__blocked as ssIsLifecycleControlBlocked, _M0FP37xmatrix8web__mbt12shell__state31ss__plan__stop__agent__instance as ssPlanStopAgentInstance, _M0FP37xmatrix8web__mbt12shell__state36ss__plan__interrupt__agent__instance as ssPlanInterruptAgentInstance, _M0FP37xmatrix8web__mbt12shell__state33ss__plan__reborn__agent__instance as ssPlanRebornAgentInstance, _M0FP37xmatrix8web__mbt12shell__state34ss__plan__handoff__agent__instance as ssPlanHandoffAgentInstance, _M0FP37xmatrix8web__mbt12shell__state33ss__plan__reborn__message__sender as ssPlanRebornMessageSender, _M0FP37xmatrix8web__mbt12shell__state37ss__evaluate__collaborator__reconcile as ssEvaluateCollaboratorReconcile, _M0FP37xmatrix8web__mbt12shell__state34ss__resolve__live__trace__activity as ssResolveLiveTraceActivity, _M0FP37xmatrix8web__mbt12shell__state30ss__check__open__agent__create as ssCheckOpenAgentCreate, _M0FP37xmatrix8web__mbt12shell__state33ss__validate__save__agent__config as ssValidateSaveAgentConfig, _M0FP37xmatrix8web__mbt12shell__state33ss__plan__channel__switch__intent as ssPlanChannelSwitchIntent, _M0FP37xmatrix8web__mbt12shell__state33ss__plan__switch__checkpoint__arm as ssPlanSwitchCheckpointArm, _M0FP37xmatrix8web__mbt12shell__state32ss__plan__switch__stalled__stage as ssPlanSwitchStalledStage, _M0FP37xmatrix8web__mbt12shell__state34ss__compute__switch__approx__count as ssComputeSwitchApproxCount, _M0FP37xmatrix8web__mbt12shell__state33ss__derive__opening__frame__state as ssDeriveOpeningFrameState, _M0FP37xmatrix8web__mbt12shell__state30ss__plan__pointer__row__intent as ssPlanPointerRowIntent, _M0FP37xmatrix8web__mbt12shell__state36ss__can__stage__fast__frame0__switch as ssCanStageFastFrame0Switch, _M0FP37xmatrix8web__mbt12shell__state39ss__fast__switch__target__matches__tail as ssFastSwitchTargetMatchesTail, _M0FP37xmatrix8web__mbt12shell__state29ss__plan__channel__navigation as ssPlanChannelNavigation, _M0FP37xmatrix8web__mbt12shell__state38ss__find__stale__provisional__channels as ssFindStaleProvisionalChannels, _M0FP37xmatrix8web__mbt12shell__state34ss__plan__forget__deleted__channel as ssPlanForgetDeletedChannel, _M0FP37xmatrix8web__mbt12shell__state31ss__plan__purge__revoked__space as ssPlanPurgeRevokedSpace, _M0FP37xmatrix8web__mbt12shell__state53ss__should__clear__selection__on__provisional__revoke as ssShouldClearSelectionOnProvisionalRevoke, _M0FP37xmatrix8web__mbt12shell__state39ss__can__prepare__fast__channel__switch as ssCanPrepareFastChannelSwitch, _M0FP37xmatrix8web__mbt12shell__state31ss__merge__channel__high__water as ssMergeChannelHighWater, _M0FP37xmatrix8web__mbt12shell__state35ss__plan__preload__channel__history as ssPlanPreloadChannelHistory, _M0FP37xmatrix8web__mbt12shell__state30ss__plan__sidecar__application as ssPlanSidecarApplication, _M0FP37xmatrix8web__mbt12shell__state31ss__plan__history__query__scope as ssPlanHistoryQueryScope, _M0FP37xmatrix8web__mbt12shell__state37ss__plan__authoritative__head__update as ssPlanAuthoritativeHeadUpdate, _M0FP37xmatrix8web__mbt12shell__state38ss__plan__history__page__post__process as ssPlanHistoryPagePostProcess, _M0FP37xmatrix8web__mbt12shell__state40ss__plan__history__clear__or__invalidate as ssPlanHistoryClearOrInvalidate, _M0FP37xmatrix8web__mbt12shell__state45ss__plan__sidecar__invalidation__on__revision as ssPlanSidecarInvalidationOnRevision, _M0FP37xmatrix8web__mbt12shell__state33ss__plan__apply__channel__history as ssPlanApplyChannelHistory, _M0FP37xmatrix8web__mbt12shell__state32ss__plan__channel__summary__sync as ssPlanChannelSummarySync, _M0FP37xmatrix8web__mbt12shell__state31ss__plan__apply__focus__history as ssPlanApplyFocusHistory, _M0FP37xmatrix8web__mbt12shell__state31ss__plan__head__catch__up__step as ssPlanHeadCatchUpStep, _M0FP37xmatrix8web__mbt12shell__state43ss__should__revalidate__on__merge__revision as ssShouldRevalidateOnMergeRevision }
//# sourceMappingURL=shell_state.js.map
