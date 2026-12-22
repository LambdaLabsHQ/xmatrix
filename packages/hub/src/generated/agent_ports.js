// Generated from packages/hub/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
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
function _M0TP37xmatrix8hub__mbt12agent__ports19MbtDropReportEffect(param0, param1, param2) {
  this.shouldReport = param0;
  this.wrongChannel = param1;
  this.invalid = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports24MbtBlockStreamCloseGuard(param0, param1, param2) {
  this.allowed = param0;
  this.code = param1;
  this.error = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(param0, param1, param2) {
  this.ok = param0;
  this.source = param1;
  this.field = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports24MbtInlineJoinParseResult(param0, param1, param2) {
  this.valid = param0;
  this.joinJson = param1;
  this.fallbackRequestId = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports19MbtTraceRequestPlan(param0, param1, param2, param3) {
  this.action = param0;
  this.boundedMaxEvents = param1;
  this.coalesceKey = param2;
  this.coalescedRequestId = param3;
}
function _M0TP37xmatrix8hub__mbt12agent__ports25MbtControlSwitchSelection(param0, param1, param2) {
  this.outcome = param0;
  this.selected = param1;
  this.message = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports26MbtPresentationPersistPlan(param0, param1, param2, param3, param4, param5) {
  this.shouldPersist = param0;
  this.snapshotJson = param1;
  this.digest = param2;
  this.liveStatus = param3;
  this.hasOrdering = param4;
  this.orderingJson = param5;
}
function _M0TP37xmatrix8hub__mbt12agent__ports26MbtConnectErrorPreDecision(param0, param1) {
  this.action = param0;
  this.errorCode = param1;
}
function _M0TP37xmatrix8hub__mbt12agent__ports26MbtConnectRecoveryDecision(param0, param1, param2, param3, param4) {
  this.action = param0;
  this.errorCode = param1;
  this.recoveredStatus = param2;
  this.recoveredVersion = param3;
  this.setRunStatusRunning = param4;
}
function _M0TP37xmatrix8hub__mbt12agent__ports25MbtActivityEnvelopeResult(param0, param1, param2, param3, param4, param5) {
  this.ok = param0;
  this.errorCode = param1;
  this.errorReason = param2;
  this.afterMessageId = param3;
  this.underMessageId = param4;
  this.clientMessageId = param5;
}
function _M0TP37xmatrix8hub__mbt12agent__ports21MbtInboxAckValidation(param0, param1, param2) {
  this.ok = param0;
  this.trimmedInboxId = param1;
  this.requestId = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports29MbtHistoryObservabilityParsed(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.valid = param0;
  this.mode = param1;
  this.limit = param2;
  this.entryCount = param3;
  this.afterSequence = param4;
  this.cursorSequence = param5;
  this.effectiveAfterSequence = param6;
  this.replayedSequence = param7;
  this.tailSequence = param8;
  this.truncated = param9;
}
function _M0TP37xmatrix8hub__mbt12agent__ports19MbtWatchGrantEffect(param0, param1, param2, param3) {
  this.granted = param0;
  this.shouldPersist = param1;
  this.shouldDeleteStorage = param2;
  this.persistEntriesJson = param3;
}
function _M0TP37xmatrix8hub__mbt12agent__ports21MbtLocalRenewalResult(param0, param1, param2) {
  this.canRenew = param0;
  this.spaceId = param1;
  this.authAt = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports21MbtWatchPersistEffect(param0, param1, param2) {
  this.changed = param0;
  this.shouldDeleteStorage = param1;
  this.persistEntriesJson = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports25MbtParsedChannelLiveWatch(param0, param1, param2, param3) {
  this.valid = param0;
  this.channelId = param1;
  this.spaceId = param2;
  this.userId = param3;
}
function _M0TP37xmatrix8hub__mbt12agent__ports24MbtParsedLiveOutputFrame(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10) {
  this.valid = param0;
  this.frameJson = param1;
  this.channelId = param2;
  this.state = param3;
  this.editMessageId = param4;
  this.replyMessageId = param5;
  this.anchorMessageId = param6;
  this.workMessageId = param7;
  this.replyToMessageId = param8;
  this.hasPhaseSince = param9;
  this.phaseSince = param10;
}
function _M0TP37xmatrix8hub__mbt12agent__ports18MbtBlockStateProbe(param0, param1, param2, param3) {
  this.hasLocal = param0;
  this.localEntity = param1;
  this.localLive = param2;
  this.hadVisibleText = param3;
}
function _M0TP37xmatrix8hub__mbt12agent__ports25MbtPrevHumanPresenceProbe(param0, param1, param2, param3, param4) {
  this.hasPrev = param0;
  this.verb = param1;
  this.hasObject = param2;
  this.object = param3;
  this.since = param4;
}
function _M0TP37xmatrix8hub__mbt12agent__ports18MbtAgentAnchorView(param0, param1, param2, param3, param4, param5, param6) {
  this.found = param0;
  this.channelId = param1;
  this.blockId = param2;
  this.hasCharOffset = param3;
  this.charOffset = param4;
  this.hasCharEnd = param5;
  this.charEnd = param6;
}
function _M0TP37xmatrix8hub__mbt12agent__ports29MbtLiveFrameAttentionDecision(param0, param1) {
  this.keepWaiting = param0;
  this.attentionInputJson = param1;
}
function _M0TP37xmatrix8hub__mbt12agent__ports16MbtAgentRestPlan(param0, param1) {
  this.shouldPush = param0;
  this.attentionInputJson = param1;
}
function _M0TP37xmatrix8hub__mbt12agent__ports27MbtBlockStreamCloseRecovery(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14, param15) {
  this.shouldReopen = param0;
  this.channelId = param1;
  this.blockId = param2;
  this.authorLabel = param3;
  this.mode = param4;
  this.initialText = param5;
  this.hasBaseBody = param6;
  this.baseBody = param7;
  this.hasExpectedEntityVersion = param8;
  this.expectedEntityVersion = param9;
  this.placementJson = param10;
  this.fromJson = param11;
  this.hasSince = param12;
  this.since = param13;
  this.minLiveRev = param14;
  this.principalJson = param15;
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
function _M0TPB3MapGssE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB5EntryGsRPC14json4JsonE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(param0, param1, param2, param3, param4, param5) {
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
function _M0TP37xmatrix8hub__mbt12agent__ports15EditWakeTracker(param0, param1) {
  this.seen = param0;
  this.order = param1;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports23MbtCatchupDedupDecision(param0, param1, param2) {
  this.keepFlags = param0;
  this.updateFirstJoinedCount = param1;
  this.newPendingEditCatchupCount = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports23MbtRunBindingCheckInput(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14, param15, param16, param17, param18, param19, param20) {
  this.token = param0;
  this.identityId = param1;
  this.name = param2;
  this.ctxRunId = param3;
  this.ctxExecutionKey = param4;
  this.ctxAutoJoinChannelId = param5;
  this.ctxMachineId = param6;
  this.principalAgentId = param7;
  this.principalAgentName = param8;
  this.principalRunId = param9;
  this.principalExecutionKey = param10;
  this.principalChannelId = param11;
  this.principalMachineId = param12;
  this.runRunId = param13;
  this.runAgentId = param14;
  this.runExecutionKey = param15;
  this.runChannelId = param16;
  this.runMachineId = param17;
  this.runInstanceId = param18;
  this.runStatus = param19;
  this.runInstanceStatus = param20;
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
function _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports22MbtFanoutRecipientPlanE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt12agent__ports22MbtFanoutRecipientPlan(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14, param15, param16, param17) {
  this.sessionIndex = param0;
  this.instanceId = param1;
  this.agentId = param2;
  this.agentName = param3;
  this.channelInstanceId = param4;
  this.actorName = param5;
  this.effectiveStatus = param6;
  this.lastSeenAt = param7;
  this.connectedAt = param8;
  this.isUpdate = param9;
  this.shouldWakeOnUpdate = param10;
  this.deliveryIntent = param11;
  this.targetedWork = param12;
  this.interruptRequested = param13;
  this.steerAllowed = param14;
  this.cancelsActiveTurn = param15;
  this.explicitlyAddressed = param16;
  this.emitAttentionOnWork = param17;
}
function _M0TPB9ArrayViewGRP37xmatrix8hub__mbt12agent__ports22MbtFanoutRecipientPlanE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports13TraceRegistry(param0, param1, param2, param3, param4) {
  this.terminal_set = param0;
  this.terminal_order = param1;
  this.pending_by_req = param2;
  this.pending_order = param3;
  this.req_by_key = param4;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUssEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports16PendingTraceMeta(param0, param1, param2, param3, param4) {
  this.key = param0;
  this.socket_id = param1;
  this.instance_id = param2;
  this.machine_id = param3;
  this.has_wait_ms = param4;
}
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGiE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports20MbtTurnInterruptPlanE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt12agent__ports20MbtTurnInterruptPlan(param0, param1, param2, param3, param4) {
  this.sessionIndex = param0;
  this.instanceId = param1;
  this.mentionTarget = param2;
  this.action = param3;
  this.message = param4;
}
function _M0TPB9ArrayViewGRP37xmatrix8hub__mbt12agent__ports20MbtTurnInterruptPlanE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports26MbtTurnInterruptResultEval(param0, param1, param2, param3) {
  this.status = param0;
  this.shouldClearLiveOutput = param1;
  this.executionId = param2;
  this.message = param3;
}
function _M0TP37xmatrix8hub__mbt12agent__ports20MbtRehydrateDecision(param0, param1) {
  this.action = param0;
  this.replaceIndices = param1;
}
function _M0TP37xmatrix8hub__mbt12agent__ports22MbtBlockStreamOpenPrep(param0, param1, param2) {
  this.minLiveRev = param0;
  this.hasSince = param1;
  this.since = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports17PostgresPortState(param0, param1, param2) {
  this.resting_by_instance = param0;
  this.presentation_digests = param1;
  this.active_stall_notices = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports24MbtActivityPlacementPlan(param0, param1, param2) {
  this.inferredAfterMessageId = param0;
  this.effectiveAfterMessageId = param1;
  this.prAnchorUnder = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports21MbtUsageLimitHoldPlan(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.hasResetsAt = param0;
  this.resetsAt = param1;
  this.hasQuotaScope = param2;
  this.quotaScope = param3;
  this.hasQuotaScopeReason = param4;
  this.quotaScopeReason = param5;
  this.billingRefusal = param6;
  this.scopedBillingRefusal = param7;
}
function _M0TP37xmatrix8hub__mbt12agent__ports17LiveWatchesEngine(param0) {
  this.channels = param0;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecord(param0, param1, param2, param3, param4, param5, param6) {
  this.expires_at = param0;
  this.has_auth_at = param1;
  this.auth_at = param2;
  this.has_local_only = param3;
  this.local_only = param4;
  this.has_can_write = param5;
  this.can_write = param6;
}
function _M0TP37xmatrix8hub__mbt12agent__ports16HeldChannelWatch(param0, param1) {
  this.space_id = param0;
  this.watchers = param1;
}
function _M0TP37xmatrix8hub__mbt12agent__ports16LiveOutputEngine(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.human_presence = param0;
  this.live_drafts = param1;
  this.block_states = param2;
  this.agent_host_channels = param3;
  this.agent_anchors = param4;
  this.dropped_wrong_channel = param5;
  this.dropped_invalid = param6;
  this.drops_reported_at = param7;
}
function _M0TPB9ArrayViewGUsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntry(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.frame_json = param0;
  this.entity_version = param1;
  this.live_rev = param2;
  this.body = param3;
  this.from_json = param4;
  this.placement_json = param5;
  this.has_since = param6;
  this.since = param7;
}
function _M0TP37xmatrix8hub__mbt12agent__ports26MbtBlockStatePublishEffect(param0, param1) {
  this.recipients = param0;
  this.immediate = param1;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports19MbtDraftExpiryProbeE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt12agent__ports19MbtDraftExpiryProbe(param0, param1, param2) {
  this.key = param0;
  this.updatedAt = param1;
  this.expiresAt = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix8hub__mbt12agent__ports19MbtDraftExpiryProbeE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntry(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.record_json = param0;
  this.verb = param1;
  this.object = param2;
  this.has_object = param3;
  this.block_id = param4;
  this.since = param5;
  this.has_expires_at = param6;
  this.expires_at = param7;
}
function _M0TP37xmatrix8hub__mbt12agent__ports27MbtHumanPresenceApplyEffect(param0, param1, param2) {
  this.recordJson = param0;
  this.frameJson = param1;
  this.recipients = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntry(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10) {
  this.record_json = param0;
  this.actor_id = param1;
  this.actor_name = param2;
  this.mode = param3;
  this.block_id = param4;
  this.after_block_id = param5;
  this.under_block_id = param6;
  this.created_at = param7;
  this.updated_at = param8;
  this.expires_at = param9;
  this.active = param10;
}
function _M0TP37xmatrix8hub__mbt12agent__ports24MbtHumanDraftApplyEffect(param0, param1, param2, param3, param4) {
  this.recordJson = param0;
  this.frameJson = param1;
  this.recipients = param2;
  this.presenceAction = param3;
  this.presenceBlockId = param4;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDrafts(param0, param1, param2, param3) {
  this.channelId = param0;
  this.clearedFramesJson = param1;
  this.releasedBlockIds = param2;
  this.releasedUserNames = param3;
}
function _M0TPB9ArrayViewGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports25MbtCommitDraftClearEffect(param0, param1, param2, param3) {
  this.recipients = param0;
  this.clearedFramesJson = param1;
  this.releasedBlockIds = param2;
  this.releasedUserNames = param3;
}
function _M0TP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntry(param0, param1, param2, param3, param4, param5) {
  this.channel_id = param0;
  this.block_id = param1;
  this.has_char_offset = param2;
  this.char_offset = param3;
  this.has_char_end = param4;
  this.char_end = param5;
}
function _M0TP37xmatrix8hub__mbt12agent__ports23MbtAttentionRouteEffect(param0, param1, param2) {
  this.shouldBroadcast = param0;
  this.recipients = param1;
  this.frameJson = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports19MbtLiveFramePrePlan(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14) {
  this.prevSameChannel = param0;
  this.attentionAnchor = param1;
  this.structuralTarget = param2;
  this.hasStructuralTarget = param3;
  this.hasWorkingPresenceBlock = param4;
  this.hasAttentionAnchor = param5;
  this.wpMatchesWorkBlock = param6;
  this.wpMatchesActiveTrigger = param7;
  this.isWritingFrame = param8;
  this.hasLastAnchor = param9;
  this.lastAnchorBlockId = param10;
  this.hasLastCharOffset = param11;
  this.lastCharOffset = param12;
  this.hasLastCharEnd = param13;
  this.lastCharEnd = param14;
}
function _M0TP37xmatrix8hub__mbt12agent__ports21MbtLiveFrameSanitized(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.effectiveFrameJson = param0;
  this.explicitTarget = param1;
  this.fallbackBlockId = param2;
  this.hasRestoredCharOffset = param3;
  this.restoredCharOffset = param4;
  this.hasRestoredCharEnd = param5;
  this.restoredCharEnd = param6;
  this.hasExplicitPhaseSince = param7;
  this.explicitPhaseSince = param8;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports23MbtHydrateAttentionItemE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt12agent__ports23MbtHydrateAttentionItem(param0, param1, param2) {
  this.instanceId = param0;
  this.hostChannelId = param1;
  this.attentionInputJson = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports23MbtHydrateAttentionPlan(param0, param1) {
  this.pruned = param0;
  this.items = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8hub__mbt12agent__ports23MbtHydrateAttentionItemE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports19BlockStreamRegistry(param0, param1, param2) {
  this.active = param0;
  this.last_live_revs = param1;
  this.live_rev_order = param2;
}
function _M0TPB9ArrayViewGUsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntry(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14, param15, param16) {
  this.channel_id = param0;
  this.block_id = param1;
  this.mode = param2;
  this.author_label = param3;
  this.placement_json = param4;
  this.from_json = param5;
  this.has_since = param6;
  this.since = param7;
  this.has_base_body = param8;
  this.base_body = param9;
  this.has_expected_entity_version = param10;
  this.expected_entity_version = param11;
  this.principal_json = param12;
  this.streamed_text = param13;
  this.last_seq = param14;
  this.last_live_rev = param15;
  this.mirror_complete = param16;
}
function _M0TP37xmatrix8hub__mbt12agent__ports25MbtBlockStreamDeltaEffect(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14, param15, param16) {
  this.action = param0;
  this.reopenChannelId = param1;
  this.reopenBlockId = param2;
  this.reopenAuthorLabel = param3;
  this.reopenMode = param4;
  this.reopenInitialText = param5;
  this.reopenInitialSeq = param6;
  this.hasBaseBody = param7;
  this.reopenBaseBody = param8;
  this.hasExpectedEntityVersion = param9;
  this.reopenExpectedEntityVersion = param10;
  this.reopenPlacementJson = param11;
  this.reopenFromJson = param12;
  this.hasSince = param13;
  this.reopenSince = param14;
  this.reopenMinLiveRev = param15;
  this.reopenPrincipalJson = param16;
}
function _M0TP37xmatrix8hub__mbt12agent__ports25MbtBlockStreamCloseFinish(param0, param1, param2) {
  this.cancelDisconnectAbort = param0;
  this.recoverStallNotice = param1;
  this.publishStateFrame = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports19MbtTrackedStreamRefE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt12agent__ports19MbtTrackedStreamRef(param0, param1) {
  this.channelId = param0;
  this.blockId = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8hub__mbt12agent__ports19MbtTrackedStreamRefE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS422GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4nextN6constrS423GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4IterN6constrS488GUsRPC14json4JsonEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2941 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2942 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2943 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2944 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2945 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2946 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2947 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2948 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2949 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2950 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2951 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2952 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2953 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2954 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2955 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2956 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2957 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2958 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2959 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2960 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2961 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2962 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2963 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2964 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2965 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2966 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2967 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2968 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2969 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2970 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2971 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2972 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2973 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2974 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2975 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2976 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2977 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2978 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2979 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2980 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2981 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2982 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2983 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2984 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2985 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2986 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2987 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2988 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2989 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2990 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2991 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2992 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2993 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2994 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2995 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2996 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2997 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2998 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2999 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3000 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3001 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS2941, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2942, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2943, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2944, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2945, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2946, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2947, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2948, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2949, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2950, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2951, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2952, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2953, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2954, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2955, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2956, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2957, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2958, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2959, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2960, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2961, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2962, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2963, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2964, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2965, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2966, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2967, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2968, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2969, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2970, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2971, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2972, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2973, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2974, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2975, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2976, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2977, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2978, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2979, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2980, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2981, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2982, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2983, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2984, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2985, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2986, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2987, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2988, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2989, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2990, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2991, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2992, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2993, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2994, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2995, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2996, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2997, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2998, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2999, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3000, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3001];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS3167 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS3448 = 0n;
var _M0FP37xmatrix8hub__mbt12agent__ports27inline__join__allowed__keys = ["requestId", "channelId", "historyLimit", "afterSequence", "afterContentRevision", "editedAfter", "snapshotFromSequence", "editedVersions", "editCatchupCursor"];
var _M0FP37xmatrix8hub__mbt12agent__ports28agent__append__allowed__keys = ["appMentions", "body", "channelId", "metadata", "replyToMessageId", "requestId", "type"];
var _M0FP37xmatrix8hub__mbt12agent__ports23activity__allowed__keys = ["activity", "afterMessageId", "channelId", "messageId", "requestId", "type", "underMessageId"];
var _M0FP37xmatrix8hub__mbt12agent__ports26live__output__record__dropN6recordS6308 = new _M0TP37xmatrix8hub__mbt12agent__ports19MbtDropReportEffect(false, 0, 0);
var _M0FP37xmatrix8hub__mbt12agent__ports35block__stream__check__close__guardsN6recordS6385 = new _M0TP37xmatrix8hub__mbt12agent__ports24MbtBlockStreamCloseGuard(false, "raw_say_marker_in_message_body", "Refusing raw ⟦say⟧ reply markers in message body");
var _M0FP37xmatrix8hub__mbt12agent__ports35block__stream__check__close__guardsN6recordS6386 = new _M0TP37xmatrix8hub__mbt12agent__ports24MbtBlockStreamCloseGuard(false, "agent_instance_required", "Mention an existing @agent:N instance or pass launch to start a new Agent");
var _M0FP37xmatrix8hub__mbt12agent__ports35block__stream__check__close__guardsN6recordS6387 = new _M0TP37xmatrix8hub__mbt12agent__ports24MbtBlockStreamCloseGuard(true, "", "");
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4032 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "connect_message", "token");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4033 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "connect_message", "agentId");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4034 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "connect_message", "agentName");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4035 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "connect_message", "runId");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4036 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "connect_message", "executionKey");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4037 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "connect_message", "channelId");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4038 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "connect_message", "machineId");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4039 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "authority_binding", "runId");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4040 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "authority_binding", "agentId");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4041 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "authority_binding", "executionKey");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4042 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "authority_binding", "channelId");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4043 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "authority_binding", "machineId");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4044 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "authority_binding", "instanceId");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4045 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "authority_binding", "status");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4046 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "authority_binding", "instanceStatus");
var _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4047 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(true, "", "");
var _M0FPC28internal7strconv17parse__scientificN8exp__numS3039 = 0n;
var _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4131 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "refresh_principal", "ownerUserId");
var _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4132 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "refresh_principal", "agentId");
var _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4133 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "refresh_principal", "agentName");
var _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4134 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "refresh_principal", "spaceId");
var _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4135 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "refresh_principal", "runId");
var _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4136 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "refresh_principal", "executionKey");
var _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4137 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "refresh_principal", "channelId");
var _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4138 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(false, "refresh_principal", "machineId");
var _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4139 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBindingValidationResult(true, "", "");
var _M0FP37xmatrix8hub__mbt12agent__ports34parse__inline__join__channel__jsonN6recordS4256 = new _M0TP37xmatrix8hub__mbt12agent__ports24MbtInlineJoinParseResult(false, "", "");
var _M0FP37xmatrix8hub__mbt12agent__ports30trace__registry__plan__requestN6recordS4360 = new _M0TP37xmatrix8hub__mbt12agent__ports19MbtTraceRequestPlan("expired", 0, "", "");
var _M0FP37xmatrix8hub__mbt12agent__ports30trace__registry__plan__requestN6recordS4361 = new _M0TP37xmatrix8hub__mbt12agent__ports19MbtTraceRequestPlan("offline", 0, "", "");
var _M0FP37xmatrix8hub__mbt12agent__ports32resolve__control__switch__optionN6recordS4436 = new _M0TP37xmatrix8hub__mbt12agent__ports25MbtControlSwitchSelection("catalog", "", "");
var _M0FP37xmatrix8hub__mbt12agent__ports32resolve__control__switch__optionN6recordS4437 = new _M0TP37xmatrix8hub__mbt12agent__ports25MbtControlSwitchSelection("error", "", "This Runtime cannot apply live switches.");
var _M0FP37xmatrix8hub__mbt12agent__ports50postgres__port__state__plan__presentation__persistN6recordS5118 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtPresentationPersistPlan(false, "", "", "", false, "");
var _M0FP37xmatrix8hub__mbt12agent__ports36classify__connect__transition__errorN6recordS5164 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtConnectErrorPreDecision("client_error", "agent_run_not_live");
var _M0FP37xmatrix8hub__mbt12agent__ports36classify__connect__transition__errorN6recordS5165 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtConnectErrorPreDecision("client_error", "agent_instance_not_live");
var _M0FP37xmatrix8hub__mbt12agent__ports36classify__connect__transition__errorN6recordS5166 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtConnectErrorPreDecision("rethrow", "");
var _M0FP37xmatrix8hub__mbt12agent__ports36classify__connect__transition__errorN6recordS5167 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtConnectErrorPreDecision("retry_read", "");
var _M0FP37xmatrix8hub__mbt12agent__ports34evaluate__connect__error__recoveryN6recordS5171 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtConnectRecoveryDecision("client_error", "agent_run_not_live", "", 0, false);
var _M0FP37xmatrix8hub__mbt12agent__ports34evaluate__connect__error__recoveryN6recordS5172 = new _M0TP37xmatrix8hub__mbt12agent__ports26MbtConnectRecoveryDecision("rethrow", "", "", 0, false);
var _M0FP37xmatrix8hub__mbt12agent__ports37validate__channel__activity__envelopeN6recordS5218 = new _M0TP37xmatrix8hub__mbt12agent__ports25MbtActivityEnvelopeResult(false, "invalid_agent_message_fields", "", "", "", "");
var _M0FP37xmatrix8hub__mbt12agent__ports37validate__channel__activity__envelopeN6recordS5219 = new _M0TP37xmatrix8hub__mbt12agent__ports25MbtActivityEnvelopeResult(false, "invalid_channel_activity", "after_message_id", "", "", "");
var _M0FP37xmatrix8hub__mbt12agent__ports37validate__channel__activity__envelopeN6recordS5220 = new _M0TP37xmatrix8hub__mbt12agent__ports25MbtActivityEnvelopeResult(false, "invalid_channel_activity", "under_message_id", "", "", "");
var _M0FP37xmatrix8hub__mbt12agent__ports37validate__channel__activity__envelopeN6recordS5221 = new _M0TP37xmatrix8hub__mbt12agent__ports25MbtActivityEnvelopeResult(false, "invalid_channel_activity", "placement_conflict", "", "", "");
var _M0FP37xmatrix8hub__mbt12agent__ports37validate__channel__activity__envelopeN6recordS5222 = new _M0TP37xmatrix8hub__mbt12agent__ports25MbtActivityEnvelopeResult(false, "invalid_channel_activity", "activity_message_id", "", "", "");
var _M0FP37xmatrix8hub__mbt12agent__ports27validate__inbox__ack__inputN6recordS5248 = new _M0TP37xmatrix8hub__mbt12agent__ports21MbtInboxAckValidation(false, "", "");
var _M0FP37xmatrix8hub__mbt12agent__ports15json__get__boolN6constrS4623 = true;
var _M0FP37xmatrix8hub__mbt12agent__ports15json__get__boolN6constrS4624 = false;
var _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293 = new _M0TP37xmatrix8hub__mbt12agent__ports29MbtHistoryObservabilityParsed(false, "", 0, 0, 0, 0, 0, 0, 0, false);
var _M0FP37xmatrix8hub__mbt12agent__ports32serialize__watches__for__storageN5tupleS5385 = { _0: true, _1: "[]" };
var _M0FP37xmatrix8hub__mbt12agent__ports20live__watches__grantN6recordS5456 = new _M0TP37xmatrix8hub__mbt12agent__ports19MbtWatchGrantEffect(false, false, false, "[]");
var _M0FP37xmatrix8hub__mbt12agent__ports20live__watches__grantN6recordS5457 = new _M0TP37xmatrix8hub__mbt12agent__ports19MbtWatchGrantEffect(false, false, false, "[]");
var _M0FP37xmatrix8hub__mbt12agent__ports34live__watches__can__renew__locallyN6recordS5508 = new _M0TP37xmatrix8hub__mbt12agent__ports21MbtLocalRenewalResult(false, "", 0);
var _M0FP37xmatrix8hub__mbt12agent__ports34live__watches__can__renew__locallyN6recordS5509 = new _M0TP37xmatrix8hub__mbt12agent__ports21MbtLocalRenewalResult(false, "", 0);
var _M0FP37xmatrix8hub__mbt12agent__ports34live__watches__can__renew__locallyN6recordS5510 = new _M0TP37xmatrix8hub__mbt12agent__ports21MbtLocalRenewalResult(false, "", 0);
var _M0FP37xmatrix8hub__mbt12agent__ports28live__watches__forget__spaceN6recordS5538 = new _M0TP37xmatrix8hub__mbt12agent__ports21MbtWatchPersistEffect(false, false, "[]");
var _M0FP37xmatrix8hub__mbt12agent__ports33parse__channel__live__watch__jsonN7invalidS5557 = new _M0TP37xmatrix8hub__mbt12agent__ports25MbtParsedChannelLiveWatch(false, "", "", "");
var _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576 = new _M0TP37xmatrix8hub__mbt12agent__ports24MbtParsedLiveOutputFrame(false, "", "", "", "", "", "", "", "", false, 0);
var _M0FP37xmatrix8hub__mbt12agent__ports33live__output__probe__block__stateN6recordS5665 = new _M0TP37xmatrix8hub__mbt12agent__ports18MbtBlockStateProbe(false, 0, 0, false);
var _M0FP37xmatrix8hub__mbt12agent__ports33live__output__probe__block__stateN6recordS5666 = new _M0TP37xmatrix8hub__mbt12agent__ports18MbtBlockStateProbe(false, 0, 0, false);
var _M0FP37xmatrix8hub__mbt12agent__ports42live__output__probe__prev__human__presenceN6recordS5850 = new _M0TP37xmatrix8hub__mbt12agent__ports25MbtPrevHumanPresenceProbe(false, "idle", false, "", 0);
var _M0FP37xmatrix8hub__mbt12agent__ports42live__output__probe__prev__human__presenceN6recordS5851 = new _M0TP37xmatrix8hub__mbt12agent__ports25MbtPrevHumanPresenceProbe(false, "idle", false, "", 0);
var _M0FP37xmatrix8hub__mbt12agent__ports32live__output__get__agent__anchorN6recordS6067 = new _M0TP37xmatrix8hub__mbt12agent__ports18MbtAgentAnchorView(false, "", "", false, 0, false, 0);
var _M0FP37xmatrix8hub__mbt12agent__ports32live__output__get__agent__anchorN6recordS6068 = new _M0TP37xmatrix8hub__mbt12agent__ports18MbtAgentAnchorView(false, "", "", false, 0, false, 0);
var _M0FP37xmatrix8hub__mbt12agent__ports37live__output__build__frame__attentionN6recordS6180 = new _M0TP37xmatrix8hub__mbt12agent__ports29MbtLiveFrameAttentionDecision(true, "");
var _M0FP37xmatrix8hub__mbt12agent__ports33live__output__plan__seed__restingN6recordS6219 = new _M0TP37xmatrix8hub__mbt12agent__ports16MbtAgentRestPlan(false, "");
var _M0FP37xmatrix8hub__mbt12agent__ports33live__output__plan__seed__restingN6recordS6220 = new _M0TP37xmatrix8hub__mbt12agent__ports16MbtAgentRestPlan(false, "");
var _M0FP37xmatrix8hub__mbt12agent__ports39block__stream__prepare__close__recoveryN9none__resS6392 = new _M0TP37xmatrix8hub__mbt12agent__ports27MbtBlockStreamCloseRecovery(false, "", "", "", "", "", false, "", false, 0, "", "", false, 0, 0, "");
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGiE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB13StringBuilder13write__objectGsE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGsE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB13StringBuilder13write__objectGiE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGiE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB13StringBuilder13write__objectGdE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGdE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPC14byte4Byte7to__hexN14to__hex__digitS387(i) {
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
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS387((b / 16 | 0) & 255));
  if (16 === 0) {
    $panic();
  }
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS387((b % 16 | 0) & 255));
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
function _M0IP016_24default__implPB4Show6outputGsE(self, logger) {
  logger.method_table.method_0(logger.self, self);
}
function _M0IP016_24default__implPB4Show6outputGiE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC13int3IntPB4Show10to__string(self));
}
function _M0IP016_24default__implPB4Show6outputGdE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC16double6DoublePB4Show10to__string(self));
}
function _M0MPB4Iter4nextGUsRPC14json4JsonEE(self) {
  const _func = self.f;
  const result = _func();
  const _bind = self.size_hint;
  if (result === undefined) {
    self.size_hint = _M0MPB4Iter4nextN6constrS423GUsRPC14json4JsonEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS422GUsRPC14json4JsonEE;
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
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS488GUsRPC14json4JsonEE;
  }
  return new _M0TPB4IterGUsRPC14json4JsonEE(f, size_hint$2);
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
function _M0MPC15array5Array8capacityGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array7reallocGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self, self.len + 1 | 0);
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
function _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsE(array) {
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
function _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(self, default$$) {
  if (self === undefined) {
    return default$$;
  } else {
    const _Some = self;
    const _t = _Some;
    return _t;
  }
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
function _M0MPC16option6Option10unwrap__orGiE(self, default$$) {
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
function _M0MPC16option6Option10unwrap__orGbE(self, default$$) {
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
function _M0FPB8new__mapGssE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGssE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGsiE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsiE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPC14json4JsonE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPC14json4JsonE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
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
function _M0MPB3Map15set__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(_bind$2, _bind$3, psl, hash, key, value);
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
function _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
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
function _M0MPB3Map3setGsRPC14json4JsonE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsiE(self, key, value) {
  _M0MPB3Map15set__with__hashGsiE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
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
  const m = _M0FPB8new__mapGssE(capacity$2);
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
function _M0MPB3Map3MapGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(arr, capacity) {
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
      _M0MPB3Map3setGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(arr, capacity) {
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
      _M0MPB3Map3setGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(arr, capacity) {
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
      _M0MPB3Map3setGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(m, e._0, e._1);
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
function _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(arr, capacity) {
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
      _M0MPB3Map3setGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(m, e._0, e._1);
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
function _M0MPB3Map3getGsRPC14json4JsonE(self, key) {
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
function _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(self, key) {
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
function _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(self, key) {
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
function _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(self, key) {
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
function _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(self, key) {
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
function _M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(self, key) {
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
function _M0MPB3Map8containsGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(self, key) {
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
function _M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(self, key) {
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
function _M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(self, key) {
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
function _M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self, key) {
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
function _M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(self, key) {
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
function _M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(self, key) {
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
function _M0MPB3Map13remove__entryGssE(self, entry) {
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
function _M0MPB3Map13remove__entryGsiE(self, entry) {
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
function _M0MPB3Map13remove__entryGsbE(self, entry) {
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
function _M0MPB3Map11shift__backGssE(self, idx) {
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
          _M0MPB3Map10set__entryGssE(self, _x, cur);
          _tmp = next;
          continue;
        }
      }
    }
    self.entries[cur] = undefined;
    return;
  }
}
function _M0MPB3Map11shift__backGsiE(self, idx) {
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
          _M0MPB3Map10set__entryGsiE(self, _x, cur);
          _tmp = next;
          continue;
        }
      }
    }
    self.entries[cur] = undefined;
    return;
  }
}
function _M0MPB3Map11shift__backGsbE(self, idx) {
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
          _M0MPB3Map10set__entryGsbE(self, _x, cur);
          _tmp = next;
          continue;
        }
      }
    }
    self.entries[cur] = undefined;
    return;
  }
}
function _M0MPB3Map18remove__with__hashGssE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsiE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGsiE(self, _entry);
        _M0MPB3Map11shift__backGsiE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsbE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGsbE(self, _entry);
        _M0MPB3Map11shift__backGsbE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGssE(self, _entry);
        _M0MPB3Map11shift__backGssE(self, idx);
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
function _M0MPB3Map6removeGssE(self, key) {
  _M0MPB3Map18remove__with__hashGssE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRPC14json4JsonE(self, key) {
  _M0MPB3Map18remove__with__hashGsRPC14json4JsonE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsiE(self, key) {
  _M0MPB3Map18remove__with__hashGsiE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(self, key) {
  _M0MPB3Map18remove__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(self, key) {
  _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(self, key) {
  _M0MPB3Map18remove__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(self, key) {
  _M0MPB3Map18remove__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsbE(self, key) {
  _M0MPB3Map18remove__with__hashGsbE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(self, key) {
  _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(self, key) {
  _M0MPB3Map18remove__with__hashGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(self, key) {
  _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(self, key) {
  _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(self, key) {
  _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self, key) {
  _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(self, key) {
  _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(self, key) {
  _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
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
function _M0MPB3Map5iter2GsRPC14json4JsonE(self) {
  return _M0MPB3Map4iterGsRPC14json4JsonE(self);
}
function _M0MPB5Iter24nextGsRPC14json4JsonE(self) {
  return _M0MPB4Iter4nextGUsRPC14json4JsonEE(self);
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
function _M0MPC16double6Double5floor(_tmp) {
  return Math.floor(_tmp);
}
function _M0IPC16double6DoublePB4Show10to__string(self) {
  return String(self);
}
function _M0MPC15array5Array6removeGsE(self, index) {
  if (index >= 0 && index < self.len) {
    const value = self.buf[index];
    _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(self.buf, index, self.buf, index + 1 | 0, (self.len - index | 0) - 1 | 0);
    const _p = self.len - 1 | 0;
    if (_p <= self.len) {
      self.len = _p;
    } else {
      $panic();
    }
    return value;
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "index out of bounds: the len is from 0 to ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, self.len);
    const _p$2 = " but the index is ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, index);
    return $panic(_string_builder.val);
  }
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS3039, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS3167;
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
    return _M0FPC14json12checked__mulN6constrS3448;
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
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(_vec, value$2);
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
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(vec, value);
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
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(cache, "\n");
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
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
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
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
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
function _M0FP37xmatrix8hub__mbt12agent__ports27edit__wake__tracker__create() {
  const _bind = [];
  return new _M0TP37xmatrix8hub__mbt12agent__ports15EditWakeTracker(_M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined), new _M0TPB5ArrayGsE([], 0));
}
function _M0FP37xmatrix8hub__mbt12agent__ports27edit__wake__tracker__accept(tracker, has_edited_at, has_wake_version, wake_version, has_msg_version, msg_version, channel_id, message_id) {
  if (!has_edited_at) {
    return true;
  }
  let version;
  if (has_wake_version && wake_version >= 1) {
    version = wake_version;
  } else {
    if (has_msg_version && msg_version >= 1) {
      version = msg_version;
    } else {
      return true;
    }
  }
  const key = `${channel_id}\u0000${message_id}`;
  const _bind = _M0MPB3Map3getGsiE(tracker.seen, key);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _prev = _Some;
    if (version <= _prev) {
      return false;
    }
  }
  const is_new = !_M0MPB3Map8containsGsiE(tracker.seen, key);
  _M0MPB3Map3setGsiE(tracker.seen, key, version);
  if (is_new) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(tracker.order, key);
  }
  let _tmp;
  const _p = tracker.seen;
  if (_p.size > 256) {
    _tmp = tracker.order.len > 0;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    const oldest = _M0MPC15array5Array6removeGsE(tracker.order, 0);
    _M0MPB3Map6removeGsiE(tracker.seen, oldest);
  }
  return true;
}
function _M0FP37xmatrix8hub__mbt12agent__ports26plan__catchup__edit__dedup(tracker, frames) {
  const len = frames.length;
  const keep = $make_array_len_and_init(len, false);
  let first_kept_idx = -1;
  let remaining_edit_frames = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const f = i >>> 0 < frames.length ? frames[i] : $oob();
      let kept;
      const _p = f.frameType;
      const _p$2 = "channel_message_received";
      if (!(_p === _p$2)) {
        kept = true;
      } else {
        kept = _M0FP37xmatrix8hub__mbt12agent__ports27edit__wake__tracker__accept(tracker, f.hasEditedAt, f.hasWakeEntityVersion, f.wakeEntityVersion, f.hasMsgEntityVersion, f.msgEntityVersion, f.channelId, f.messageId);
      }
      if (i >>> 0 < keep.length) {
        keep[i] = kept;
      } else {
        $oob();
      }
      if (kept) {
        if (first_kept_idx < 0) {
          first_kept_idx = i;
        }
        if (f.frameType === "channel_message_updated" || f.frameType === "channel_message_received" && f.hasEditedAt) {
          remaining_edit_frames = remaining_edit_frames + 1 | 0;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let update_first;
  if (first_kept_idx >= 0) {
    let _tmp$2;
    const _tmp$3 = first_kept_idx;
    if ((_tmp$3 >>> 0 < frames.length ? frames[_tmp$3] : $oob()).frameType === "channel_joined") {
      const _tmp$4 = first_kept_idx;
      _tmp$2 = (_tmp$4 >>> 0 < frames.length ? frames[_tmp$4] : $oob()).hasPendingEditCatchupCount;
    } else {
      _tmp$2 = false;
    }
    update_first = _tmp$2;
  } else {
    update_first = false;
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports23MbtCatchupDedupDecision(keep, update_first, remaining_edit_frames);
}
function _M0FP37xmatrix8hub__mbt12agent__ports30classify__inbound__frame__lane(frame_type) {
  return frame_type === "block_stream_open" || (frame_type === "block_stream_delta" || frame_type === "live_output") ? "preview" : frame_type === "channel_activity" || frame_type === "presence_update" ? "report" : "ordered";
}
function _M0FP37xmatrix8hub__mbt12agent__ports31should__ignore__dispatch__frame(msg_type, event_type) {
  return msg_type === "event_publish" && event_type === "llm_trace";
}
function _M0FP37xmatrix8hub__mbt12agent__ports10is__js__ws(c) {
  return c === 32 || (c === 9 || (c === 10 || (c === 13 || (c === 11 || (c === 12 || (c === 160 || (c === 65279 || (c === 8232 || (c === 8233 || (c >= 8192 && c <= 8202 || c === 12288))))))))));
}
function _M0FP37xmatrix8hub__mbt12agent__ports10slice__str(s, start, end) {
  const len = s.length;
  const a = start < 0 ? 0 : start > len ? len : start;
  const b = end < a ? a : end > len ? len : end;
  return a === 0 && b === len ? s : s.substring(a, b);
}
function _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix8hub__mbt12agent__ports10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
      _tmp = _M0FP37xmatrix8hub__mbt12agent__ports10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return _M0FP37xmatrix8hub__mbt12agent__ports10slice__str(s, start, end);
}
function _M0FP37xmatrix8hub__mbt12agent__ports39agent__instance__has__live__replacement(live_instance_ids, target_instance_id) {
  const id = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(target_instance_id);
  if (id.length === 0) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < live_instance_ids.length) {
      if ((i >>> 0 < live_instance_ids.length ? live_instance_ids[i] : $oob()) === id) {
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
function _M0FP37xmatrix8hub__mbt12agent__ports22has__newer__connection(live_runs, target_instance_id, has_conn_ver, conn_ver) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < live_runs.length) {
      const live = i >>> 0 < live_runs.length ? live_runs[i] : $oob();
      if (live.instanceId === target_instance_id && live.hasConnectionVersion) {
        if (!has_conn_ver || live.connectionVersion > conn_ver) {
          return true;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix8hub__mbt12agent__ports26same__trace__host__session(left_instance_id, left_machine_id, right_instance_id, right_machine_id) {
  return left_instance_id === right_instance_id && left_machine_id === right_machine_id;
}
function _M0FP37xmatrix8hub__mbt12agent__ports32agent__instance__mention__target(agent_name, channel_instance_id) {
  const name = agent_name.length > 0 ? agent_name : "agent";
  const ord = channel_instance_id.length > 0 ? channel_instance_id : "1";
  return `${name}:${ord}`;
}
function _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(obj, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _m = _Object._0;
        return _m;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        return _s;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(raw) {
  let _try_err;
  _L: {
    const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(raw, 0, raw.length), 128, false, false);
    let _bind$2;
    if (_bind.$tag === 1) {
      const _ok = _bind;
      _bind$2 = _ok._0;
    } else {
      const _err = _bind;
      _try_err = _err._0;
      break _L;
    }
    return _bind$2;
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(raw) {
  _L: {
    const _bind = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(raw);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _map = _Object._0;
        return _map;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__binding(input) {
  if (_M0FP37xmatrix8hub__mbt12agent__ports8trim__js(input.token).length === 0) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4032;
  }
  const _p = input.identityId;
  const _p$2 = input.principalAgentId;
  if (!(_p === _p$2)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4033;
  }
  const _p$3 = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(input.name);
  const _p$4 = input.principalAgentName;
  if (!(_p$3 === _p$4)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4034;
  }
  const _p$5 = input.ctxRunId;
  const _p$6 = input.principalRunId;
  if (!(_p$5 === _p$6)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4035;
  }
  const _p$7 = input.ctxExecutionKey;
  const _p$8 = input.principalExecutionKey;
  if (!(_p$7 === _p$8)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4036;
  }
  const _p$9 = input.ctxAutoJoinChannelId;
  const _p$10 = input.principalChannelId;
  if (!(_p$9 === _p$10)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4037;
  }
  const _p$11 = input.ctxMachineId;
  const _p$12 = input.principalMachineId;
  if (!(_p$11 === _p$12)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4038;
  }
  const _p$13 = input.runRunId;
  const _p$14 = input.principalRunId;
  if (!(_p$13 === _p$14)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4039;
  }
  const _p$15 = input.runAgentId;
  const _p$16 = input.principalAgentId;
  if (!(_p$15 === _p$16)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4040;
  }
  const _p$17 = input.runExecutionKey;
  const _p$18 = input.principalExecutionKey;
  if (!(_p$17 === _p$18)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4041;
  }
  const _p$19 = input.runChannelId;
  const _p$20 = input.principalChannelId;
  if (!(_p$19 === _p$20)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4042;
  }
  const _p$21 = input.runMachineId;
  const _p$22 = input.principalMachineId;
  if (!(_p$21 === _p$22)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4043;
  }
  if (input.runInstanceId.length === 0) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4044;
  }
  let _tmp;
  const _p$23 = input.runStatus;
  const _p$24 = "starting";
  if (!(_p$23 === _p$24)) {
    const _p$25 = input.runStatus;
    const _p$26 = "running";
    _tmp = !(_p$25 === _p$26);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4045;
  }
  const _p$25 = input.runInstanceStatus;
  if (!(_p$25 === "online" || (_p$25 === "busy" || _p$25 === "idle"))) {
    return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4046;
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__bindingN6recordS4047;
}
function _M0FP37xmatrix8hub__mbt12agent__ports28validate__run__binding__json(message_json, auth_json) {
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(message_json);
  const _bind = [];
  const msg = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _tmp$2 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(msg, "runContext");
  const _bind$2 = [];
  const ctx = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const _tmp$3 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(auth_json);
  const _bind$3 = [];
  const auth = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$3, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
  const _tmp$4 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(auth, "principal");
  const _bind$4 = [];
  const principal = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$4, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined));
  const _tmp$5 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(auth, "run");
  const _bind$5 = [];
  const run = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$5, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined));
  return _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__binding(new _M0TP37xmatrix8hub__mbt12agent__ports23MbtRunBindingCheckInput(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(msg, "token"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(msg, "identityId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(msg, "name"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(ctx, "runId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(ctx, "executionKey"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(ctx, "autoJoinChannelId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(ctx, "machineId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "agentId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "agentName"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "runId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "executionKey"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "channelId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "machineId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(run, "runId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(run, "agentId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(run, "executionKey"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(run, "channelId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(run, "machineId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(run, "instanceId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(run, "status"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(run, "instanceStatus"), "")));
}
function _M0FP37xmatrix8hub__mbt12agent__ports18is__finite__double(n) {
  return !(n !== n) && !(n > _M0FPB18double__max__value || n < _M0FPB18double__min__value);
}
function _M0FP37xmatrix8hub__mbt12agent__ports25is__safe__integer__double(n) {
  return _M0FP37xmatrix8hub__mbt12agent__ports18is__finite__double(n) && (_M0MPC16double6Double5floor(n) === n && (n >= -9007199254740991 && n <= 9007199254740991));
}
function _M0FP37xmatrix8hub__mbt12agent__ports26is__safe__pos__int__double(n) {
  return _M0FP37xmatrix8hub__mbt12agent__ports25is__safe__integer__double(n) && n >= 1;
}
function _M0FP37xmatrix8hub__mbt12agent__ports9json__arr(a) {
  return new _M0DTPC14json4Json5Array(a);
}
function _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(obj, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 3) {
        const _Number = _x;
        const _n = _Number._0;
        return _M0FP37xmatrix8hub__mbt12agent__ports18is__finite__double(_n) ? new _M0DTPC16option6OptionGdE4Some(_n) : _M0DTPC16option6OptionGdE4None__;
      } else {
        break _L;
      }
    }
  }
  return _M0DTPC16option6OptionGdE4None__;
}
function _M0FP37xmatrix8hub__mbt12agent__ports9json__int(n) {
  const _p = n + 0;
  const _p$2 = undefined;
  return new _M0DTPC14json4Json6Number(_p, _p$2);
}
function _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(m) {
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(j) {
  return _M0MPC14json4Json17stringify_2einner(j, false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt12agent__ports34deduplicate__catchup__output__json(tracker, output_json) {
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(output_json);
  let parsed;
  if (_bind === undefined) {
    return output_json;
  } else {
    const _Some = _bind;
    parsed = _Some;
  }
  switch (parsed.$tag) {
    case 5: {
      const _Array = parsed;
      const _arr = _Array._0;
      const kept = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      let remaining_edits = 0;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const item = _arr.buf[i];
          let should_keep;
          let is_edit_frame;
          _L: {
            if (item.$tag === 6) {
              const _Object = item;
              const _obj = _Object._0;
              const ftype = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(_obj, "type"), "");
              if (ftype === "channel_message_received") {
                const _tmp$2 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(_obj, "message");
                const _bind$2 = [];
                const msg = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
                const has_edited_at = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(msg, "editedAt"), "").length > 0;
                let has_wv;
                let wv;
                _L$2: {
                  const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(_obj, "wakeEntityVersion");
                  if (_bind$3.$tag === 1) {
                    const _Some = _bind$3;
                    const _n = _Some._0;
                    if (_M0FP37xmatrix8hub__mbt12agent__ports26is__safe__pos__int__double(_n)) {
                      has_wv = true;
                      wv = _M0MPC16double6Double7to__int(_n);
                      break _L$2;
                    } else {
                      has_wv = false;
                      wv = 0;
                      break _L$2;
                    }
                  } else {
                    has_wv = false;
                    wv = 0;
                    break _L$2;
                  }
                }
                let has_mv;
                let mv;
                _L$3: {
                  const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(msg, "entityVersion");
                  if (_bind$3.$tag === 1) {
                    const _Some = _bind$3;
                    const _n = _Some._0;
                    if (_M0FP37xmatrix8hub__mbt12agent__ports26is__safe__pos__int__double(_n)) {
                      has_mv = true;
                      mv = _M0MPC16double6Double7to__int(_n);
                      break _L$3;
                    } else {
                      has_mv = false;
                      mv = 0;
                      break _L$3;
                    }
                  } else {
                    has_mv = false;
                    mv = 0;
                    break _L$3;
                  }
                }
                const accepted = _M0FP37xmatrix8hub__mbt12agent__ports27edit__wake__tracker__accept(tracker, has_edited_at, has_wv, wv, has_mv, mv, _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(msg, "channelId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(msg, "messageId"), ""));
                should_keep = accepted;
                is_edit_frame = has_edited_at;
                break _L;
              } else {
                should_keep = true;
                is_edit_frame = ftype === "channel_message_updated";
                break _L;
              }
            } else {
              should_keep = true;
              is_edit_frame = false;
              break _L;
            }
          }
          if (should_keep) {
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(kept, item);
            if (is_edit_frame) {
              remaining_edits = remaining_edits + 1 | 0;
            }
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (kept.len > 0) {
        if (0 >= kept.len) {
          $panic();
        }
        const _bind$2 = kept.buf[0];
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          const _first = _Object._0;
          if (_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(_first, "type"), "") === "channel_joined" && _M0MPB3Map8containsGsRPC14json4JsonE(_first, "pendingEditCatchupCount")) {
            if (remaining_edits > 0) {
              _M0MPB3Map3setGsRPC14json4JsonE(_first, "pendingEditCatchupCount", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(remaining_edits));
            } else {
              _M0MPB3Map6removeGsRPC14json4JsonE(_first, "pendingEditCatchupCount");
            }
            const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(_first);
            if (0 >= kept.len) {
              $panic();
            }
            kept.buf[0] = _bind$3;
          }
        }
      }
      return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__arr(kept));
    }
    case 6: {
      const _Object = parsed;
      const _obj = _Object._0;
      if (_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(_obj, "type"), "") === "channel_message_received") {
        const _tmp$2 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(_obj, "message");
        const _bind$2 = [];
        const msg = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
        const has_edited_at = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(msg, "editedAt"), "").length > 0;
        let has_wv;
        let wv;
        _L: {
          const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(_obj, "wakeEntityVersion");
          if (_bind$3.$tag === 1) {
            const _Some = _bind$3;
            const _n = _Some._0;
            if (_M0FP37xmatrix8hub__mbt12agent__ports26is__safe__pos__int__double(_n)) {
              has_wv = true;
              wv = _M0MPC16double6Double7to__int(_n);
              break _L;
            } else {
              has_wv = false;
              wv = 0;
              break _L;
            }
          } else {
            has_wv = false;
            wv = 0;
            break _L;
          }
        }
        let has_mv;
        let mv;
        _L$2: {
          const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(msg, "entityVersion");
          if (_bind$3.$tag === 1) {
            const _Some = _bind$3;
            const _n = _Some._0;
            if (_M0FP37xmatrix8hub__mbt12agent__ports26is__safe__pos__int__double(_n)) {
              has_mv = true;
              mv = _M0MPC16double6Double7to__int(_n);
              break _L$2;
            } else {
              has_mv = false;
              mv = 0;
              break _L$2;
            }
          } else {
            has_mv = false;
            mv = 0;
            break _L$2;
          }
        }
        if (!_M0FP37xmatrix8hub__mbt12agent__ports27edit__wake__tracker__accept(tracker, has_edited_at, has_wv, wv, has_mv, mv, _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(msg, "channelId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(msg, "messageId"), ""))) {
          return "";
        }
      }
      return output_json;
    }
    default: {
      return output_json;
    }
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principal(expected, actual) {
  const _p = actual.ownerUserId;
  const _p$2 = expected.ownerUserId;
  if (!(_p === _p$2)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4131;
  }
  const _p$3 = actual.agentId;
  const _p$4 = expected.agentId;
  if (!(_p$3 === _p$4)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4132;
  }
  const _p$5 = actual.agentName;
  const _p$6 = expected.agentName;
  if (!(_p$5 === _p$6)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4133;
  }
  const _p$7 = actual.spaceId;
  const _p$8 = expected.spaceId;
  if (!(_p$7 === _p$8)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4134;
  }
  const _p$9 = actual.runId;
  const _p$10 = expected.runId;
  if (!(_p$9 === _p$10)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4135;
  }
  const _p$11 = actual.executionKey;
  const _p$12 = expected.executionKey;
  if (!(_p$11 === _p$12)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4136;
  }
  const _p$13 = actual.channelId;
  const _p$14 = expected.channelId;
  if (!(_p$13 === _p$14)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4137;
  }
  const _p$15 = actual.machineId;
  const _p$16 = expected.machineId;
  if (!(_p$15 === _p$16)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4138;
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principalN6recordS4139;
}
function _M0FP37xmatrix8hub__mbt12agent__ports22delivery__authored__by(from_kind, from_instance_id, from_agent_id, from_identity_id, session_instance_id, session_agent_id) {
  const _p = "agent";
  if (!(from_kind === _p)) {
    return false;
  }
  const inst = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(from_instance_id);
  if (inst.length === 0 || !(inst === session_instance_id)) {
    return false;
  }
  return from_agent_id === session_agent_id || (from_identity_id === session_agent_id || from_identity_id === `agent:${session_agent_id}`);
}
function _M0FP37xmatrix8hub__mbt12agent__ports27delivery__was__authored__by(from_kind, from_instance_id, from_agent_id, from_identity_id, session_instance_id, session_agent_id) {
  return _M0FP37xmatrix8hub__mbt12agent__ports22delivery__authored__by(from_kind, from_instance_id, from_agent_id, from_identity_id, session_instance_id, session_agent_id);
}
function _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(arr) {
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsE(new _M0TPB9ArrayViewGsE(arr.buf, 0, arr.len));
}
function _M0FP37xmatrix8hub__mbt12agent__ports34plan__document__window__recipients(input) {
  const _bind = [];
  const wake_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  if (input.hasWakeSubscribers) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < input.wakeSubscriberInstanceIds.length) {
        const _tmp$2 = input.wakeSubscriberInstanceIds;
        _M0MPB3Map3setGsbE(wake_set, i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob(), true);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$2 = [];
  const seen_agents = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < input.sessions.length) {
      _L: {
        const _tmp$2 = input.sessions;
        const s = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
        const _p = s.channelId;
        const _p$2 = input.channelId;
        if (!(_p === _p$2)) {
          break _L;
        }
        const targeted = input.hasWakeSubscribers && _M0MPB3Map8containsGsbE(wake_set, s.instanceId);
        if (input.wakeOnlyTargetedSubscribers && !targeted) {
          break _L;
        }
        let include_session;
        if (input.isUpdate) {
          const authored = input.hasEditedBy ? _M0FP37xmatrix8hub__mbt12agent__ports22delivery__authored__by(input.editedByKind, input.editedByInstanceId, input.editedByAgentId, input.editedByIdentityId, s.instanceId, s.agentId) : _M0FP37xmatrix8hub__mbt12agent__ports22delivery__authored__by(input.fromKind, input.fromInstanceId, input.fromAgentId, input.fromIdentityId, s.instanceId, s.agentId);
          include_session = (input.wakeAllLiveAgents || targeted) && !authored;
        } else {
          const authored = _M0FP37xmatrix8hub__mbt12agent__ports22delivery__authored__by(input.fromKind, input.fromInstanceId, input.fromAgentId, input.fromIdentityId, s.instanceId, s.agentId);
          include_session = (!input.hasWakeSubscribers || targeted) && !authored;
        }
        if (include_session && !_M0MPB3Map8containsGsbE(seen_agents, s.agentId)) {
          _M0MPB3Map3setGsbE(seen_agents, s.agentId, true);
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, s.agentId);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(out);
}
function _M0FP37xmatrix8hub__mbt12agent__ports30plan__channel__message__fanout(input) {
  const _bind = [];
  const wake_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  if (input.hasWakeSubscribers) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < input.wakeSubscriberInstanceIds.length) {
        const _tmp$2 = input.wakeSubscriberInstanceIds;
        _M0MPB3Map3setGsbE(wake_set, i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob(), true);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$2 = [];
  const attention_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  if (input.hasAttentionTargets) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < input.attentionTargetInstanceIds.length) {
        const _tmp$2 = input.attentionTargetInstanceIds;
        _M0MPB3Map3setGsbE(attention_set, i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob(), true);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  let requester_is_live = false;
  if (input.relayRequesterInstanceId.length > 0) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < input.sessions.length) {
        const _tmp$2 = input.sessions;
        const s = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
        if (s.channelId === input.channelId && s.instanceId === input.relayRequesterInstanceId) {
          requester_is_live = true;
          break;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const plans = new _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports22MbtFanoutRecipientPlanE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < input.sessions.length) {
      _L: {
        const _tmp$2 = input.sessions;
        const s = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
        const _p = s.channelId;
        const _p$2 = input.channelId;
        if (!(_p === _p$2)) {
          break _L;
        }
        const targeted_sub = input.hasWakeSubscribers && _M0MPB3Map8containsGsbE(wake_set, s.instanceId);
        if (input.wakeOnlyTargetedSubscribers && !targeted_sub) {
          break _L;
        }
        if (!input.isUpdate && _M0FP37xmatrix8hub__mbt12agent__ports22delivery__authored__by(input.fromKind, input.fromInstanceId, input.fromAgentId, input.fromIdentityId, s.instanceId, s.agentId)) {
          break _L;
        }
        if (input.relayReplierInstanceId.length > 0 && input.relayReplierInstanceId === s.instanceId) {
          break _L;
        }
        let answer_is_anothers;
        if (requester_is_live) {
          const _p$3 = s.instanceId;
          const _p$4 = input.relayRequesterInstanceId;
          answer_is_anothers = !(_p$3 === _p$4);
        } else {
          answer_is_anothers = false;
        }
        const effective_status = s.instanceStatus === "busy" || s.runtimeStatus === "running" ? "busy" : s.instanceStatus;
        const actor_name = s.agentName.length > 0 ? `${s.agentName}:${s.channelInstanceId.length > 0 ? s.channelInstanceId : "1"}` : "";
        if (input.isUpdate) {
          const authored = input.hasEditedBy ? _M0FP37xmatrix8hub__mbt12agent__ports22delivery__authored__by(input.editedByKind, input.editedByInstanceId, input.editedByAgentId, input.editedByIdentityId, s.instanceId, s.agentId) : _M0FP37xmatrix8hub__mbt12agent__ports22delivery__authored__by(input.fromKind, input.fromInstanceId, input.fromAgentId, input.fromIdentityId, s.instanceId, s.agentId);
          const should_wake = (input.wakeAllLiveAgents || targeted_sub) && !authored;
          const is_fact_feed = input.fromKind === "app" || (input.isQuiet || input.isSpaceLiveSource);
          const explicitly_addressed = !is_fact_feed && (input.hasAttentionTargets ? _M0MPB3Map8containsGsbE(attention_set, s.instanceId) : s.addressesRecipient);
          const interrupt_requested = !is_fact_feed;
          const steer_allowed = interrupt_requested && !explicitly_addressed;
          const cancels_active_turn = interrupt_requested && (!steer_allowed && effective_status === "busy");
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(plans, new _M0TP37xmatrix8hub__mbt12agent__ports22MbtFanoutRecipientPlan(s.index, s.instanceId, s.agentId, s.agentName, s.channelInstanceId, actor_name, effective_status, s.lastSeenAt, s.connectedAt, true, should_wake, "work", should_wake, interrupt_requested, steer_allowed, cancels_active_turn, explicitly_addressed, explicitly_addressed));
        } else {
          const targeted_work = input.wakeAllLiveAgents || targeted_sub;
          const delivery_intent = input.wakeAllLiveAgents || input.hasWakeSubscribers ? (targeted_work ? "work" : "context") : answer_is_anothers ? "context" : s.defaultDeliveryIntent;
          let interrupt_requested;
          const _p$3 = "context";
          if (!(delivery_intent === _p$3)) {
            let _tmp$3;
            if (!answer_is_anothers) {
              let _tmp$4;
              if (targeted_work) {
                const _p$4 = input.fromKind;
                const _p$5 = "app";
                if (!(_p$4 === _p$5)) {
                  _tmp$4 = !input.isQuiet;
                } else {
                  _tmp$4 = false;
                }
              } else {
                _tmp$4 = s.defaultRequestsInterrupt;
              }
              _tmp$3 = _tmp$4;
            } else {
              _tmp$3 = false;
            }
            interrupt_requested = _tmp$3;
          } else {
            interrupt_requested = false;
          }
          const addressed = input.hasAttentionTargets ? _M0MPB3Map8containsGsbE(attention_set, s.instanceId) : s.addressesRecipient;
          const steer_allowed = interrupt_requested && (targeted_work ? !addressed : s.defaultMaySteer);
          const cancels_active_turn = interrupt_requested && (!steer_allowed && effective_status === "busy");
          let emit_attention;
          if (delivery_intent === "work") {
            let _tmp$3;
            const _p$4 = input.fromKind;
            const _p$5 = "app";
            if (!(_p$4 === _p$5)) {
              _tmp$3 = addressed;
            } else {
              _tmp$3 = false;
            }
            emit_attention = _tmp$3;
          } else {
            emit_attention = false;
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(plans, new _M0TP37xmatrix8hub__mbt12agent__ports22MbtFanoutRecipientPlan(s.index, s.instanceId, s.agentId, s.agentName, s.channelInstanceId, actor_name, effective_status, s.lastSeenAt, s.connectedAt, false, false, delivery_intent, targeted_work, interrupt_requested, steer_allowed, cancels_active_turn, addressed, emit_attention));
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt12agent__ports22MbtFanoutRecipientPlanE(plans.buf, 0, plans.len));
}
function _M0FP37xmatrix8hub__mbt12agent__ports28json__get__trimmed__nonempty(obj, key) {
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, key);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _s = _Some;
    const t = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(_s);
    return t.length > 0 ? t : undefined;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports9json__str(s) {
  return new _M0DTPC14json4Json6String(s);
}
function _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(m, key, v) {
  if (v === undefined) {
    return;
  } else {
    const _Some = v;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, key, _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_s));
    return;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports32normalize__message__sender__json(raw_json) {
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(raw_json);
  let obj;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    obj = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "kind");
  let kind;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    const _k = _Some;
    if (_k === "agent" || (_k === "app" || (_k === "user" || _k === "system"))) {
      kind = _k;
    } else {
      return undefined;
    }
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports28json__get__trimmed__nonempty(obj, "label");
  let label;
  if (_bind$3 === undefined) {
    const _bind$4 = _M0FP37xmatrix8hub__mbt12agent__ports28json__get__trimmed__nonempty(obj, "name");
    if (_bind$4 === undefined) {
      const _bind$5 = _M0FP37xmatrix8hub__mbt12agent__ports28json__get__trimmed__nonempty(obj, "agentName");
      if (_bind$5 === undefined) {
        return undefined;
      } else {
        const _Some = _bind$5;
        label = _Some;
      }
    } else {
      const _Some = _bind$4;
      label = _Some;
    }
  } else {
    const _Some = _bind$3;
    label = _Some;
  }
  const user_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "userId"), "");
  const email = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "email"), "");
  const _bind$4 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(kind));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "label", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(label));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "userId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(user_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "email", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(email));
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "identityId", _M0FP37xmatrix8hub__mbt12agent__ports28json__get__trimmed__nonempty(obj, "identityId"));
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "agentName", _M0FP37xmatrix8hub__mbt12agent__ports28json__get__trimmed__nonempty(obj, "agentName"));
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports28json__get__trimmed__nonempty(obj, "instanceId"));
  const _bind$5 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "avatarUrl");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _a = _Some;
    if (_a.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "avatarUrl", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_a));
    }
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports29is__safe__nonneg__int__double(n) {
  return _M0FP37xmatrix8hub__mbt12agent__ports25is__safe__integer__double(n) && n >= 0;
}
function _M0FP37xmatrix8hub__mbt12agent__ports20fixed__str__contains(arr, target) {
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
function _M0FP37xmatrix8hub__mbt12agent__ports24json__keys__all__allowed(obj, allowed) {
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(obj);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _k = _x._0;
      if (!_M0FP37xmatrix8hub__mbt12agent__ports20fixed__str__contains(allowed, _k)) {
        return false;
      }
      continue;
    }
  }
  return true;
}
function _M0FP37xmatrix8hub__mbt12agent__ports9json__num(n) {
  const _p = undefined;
  return new _M0DTPC14json4Json6Number(n, _p);
}
function _M0FP37xmatrix8hub__mbt12agent__ports34parse__inline__join__channel__json(input) {
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(input.rawJson);
  let obj;
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports34parse__inline__join__channel__jsonN6recordS4256;
  } else {
    const _Some = _bind;
    obj = _Some;
  }
  const fallback_req_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "requestId"), "");
  const invalid = new _M0TP37xmatrix8hub__mbt12agent__ports24MbtInlineJoinParseResult(false, "", fallback_req_id);
  if (!_M0FP37xmatrix8hub__mbt12agent__ports24json__keys__all__allowed(obj, _M0FP37xmatrix8hub__mbt12agent__ports27inline__join__allowed__keys)) {
    return invalid;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "channelId");
  let channel_id;
  if (_bind$2 === undefined) {
    return invalid;
  } else {
    const _Some = _bind$2;
    const _s = _Some;
    if (_M0FP37xmatrix8hub__mbt12agent__ports8trim__js(_s).length > 0) {
      channel_id = _s;
    } else {
      return invalid;
    }
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(obj, "historyLimit");
  let history_limit;
  if (_bind$3.$tag === 1) {
    const _Some = _bind$3;
    history_limit = _Some._0;
  } else {
    return invalid;
  }
  const _bind$4 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "type", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("join_channel"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "historyLimit", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(history_limit));
  const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "requestId");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "requestId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_s));
    } else {
      return invalid;
    }
  }
  const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "afterSequence");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      const _n = _Number._0;
      if (_M0FP37xmatrix8hub__mbt12agent__ports18is__finite__double(_n)) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "afterSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_n));
      } else {
        return invalid;
      }
    } else {
      return invalid;
    }
  }
  const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "afterContentRevision");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      const _n = _Number._0;
      if (_M0FP37xmatrix8hub__mbt12agent__ports29is__safe__nonneg__int__double(_n)) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "afterContentRevision", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_n));
      } else {
        return invalid;
      }
    } else {
      return invalid;
    }
  }
  const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "editedAfter");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      if (input.editedAfterDateValid) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "editedAfter", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_s));
      } else {
        return invalid;
      }
    } else {
      return invalid;
    }
  }
  const _bind$9 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "snapshotFromSequence");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      const _n = _Number._0;
      if (_M0FP37xmatrix8hub__mbt12agent__ports29is__safe__nonneg__int__double(_n)) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "snapshotFromSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_n));
      } else {
        return invalid;
      }
    } else {
      return invalid;
    }
  }
  const _bind$10 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "editedVersions");
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _ev_map = _Object._0;
      if (_ev_map.size > 256) {
        return invalid;
      }
      const _bind$11 = [];
      const ev_out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_ev_map);
      while (true) {
        const _bind$12 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$12 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$12;
          const _x$2 = _Some$2;
          const _k = _x$2._0;
          const _v = _x$2._1;
          if (_M0FP37xmatrix8hub__mbt12agent__ports8trim__js(_k).length === 0 || _k.length > 300) {
            return invalid;
          }
          if (_v.$tag === 3) {
            const _Number = _v;
            const _n = _Number._0;
            if (_M0FP37xmatrix8hub__mbt12agent__ports26is__safe__pos__int__double(_n)) {
              _M0MPB3Map3setGsRPC14json4JsonE(ev_out, _k, _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_n));
            } else {
              return invalid;
            }
          } else {
            return invalid;
          }
          continue;
        }
      }
      _M0MPB3Map3setGsRPC14json4JsonE(out, "editedVersions", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(ev_out));
    } else {
      return invalid;
    }
  }
  const _bind$11 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "editCatchupCursor");
  if (_bind$11 === undefined) {
  } else {
    const _Some = _bind$11;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _cursor_map = _Object._0;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_cursor_map);
      while (true) {
        const _bind$12 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$12 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$12;
          const _x$2 = _Some$2;
          const _k = _x$2._0;
          let _tmp;
          const _p = "editedAt";
          if (!(_k === _p)) {
            const _p$2 = "sequence";
            _tmp = !(_k === _p$2);
          } else {
            _tmp = false;
          }
          if (_tmp) {
            return invalid;
          }
          continue;
        }
      }
      _L: {
        _L$2: {
          const _bind$12 = _M0MPB3Map3getGsRPC14json4JsonE(_cursor_map, "editedAt");
          const _bind$13 = _M0MPB3Map3getGsRPC14json4JsonE(_cursor_map, "sequence");
          if (_bind$12 === undefined) {
            break _L$2;
          } else {
            const _Some$2 = _bind$12;
            const _x$2 = _Some$2;
            if (_x$2.$tag === 4) {
              if (_bind$13 === undefined) {
                break _L$2;
              } else {
                const _Some$3 = _bind$13;
                const _x$3 = _Some$3;
                if (_x$3.$tag === 3) {
                  const _Number = _x$3;
                  const _seq = _Number._0;
                  if (!input.cursorEditedAtDateValid || (input.cursorEditedAtIso.length === 0 || !_M0FP37xmatrix8hub__mbt12agent__ports29is__safe__nonneg__int__double(_seq))) {
                    return invalid;
                  }
                  const _bind$14 = [];
                  const cur_out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$14, 0, 0), undefined);
                  _M0MPB3Map3setGsRPC14json4JsonE(cur_out, "editedAt", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.cursorEditedAtIso));
                  _M0MPB3Map3setGsRPC14json4JsonE(cur_out, "sequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_seq));
                  _M0MPB3Map3setGsRPC14json4JsonE(out, "editCatchupCursor", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(cur_out));
                } else {
                  break _L$2;
                }
              }
            } else {
              break _L$2;
            }
          }
          break _L;
        }
        return invalid;
      }
    } else {
      return invalid;
    }
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports24MbtInlineJoinParseResult(true, _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out)), fallback_req_id);
}
function _M0FP37xmatrix8hub__mbt12agent__ports23trace__registry__create() {
  const _bind = [];
  const _tmp = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _tmp$2 = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = [];
  const _tmp$3 = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaEE(_bind$2, 0, 0), undefined);
  const _tmp$4 = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = [];
  return new _M0TP37xmatrix8hub__mbt12agent__ports13TraceRegistry(_tmp, _tmp$2, _tmp$3, _tmp$4, _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$3, 0, 0), undefined));
}
function _M0FP37xmatrix8hub__mbt12agent__ports35trace__registry__remember__terminal(reg, instance_id) {
  if (_M0MPB3Map8containsGsbE(reg.terminal_set, instance_id)) {
    return undefined;
  }
  _M0MPB3Map3setGsbE(reg.terminal_set, instance_id, true);
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(reg.terminal_order, instance_id);
  while (true) {
    if (reg.terminal_order.len > 256) {
      const expired = _M0MPC15array5Array6removeGsE(reg.terminal_order, 0);
      _M0MPB3Map6removeGsbE(reg.terminal_set, expired);
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports33trace__registry__forget__terminal(reg, instance_id) {
  if (!_M0MPB3Map8containsGsbE(reg.terminal_set, instance_id)) {
    return undefined;
  }
  _M0MPB3Map6removeGsbE(reg.terminal_set, instance_id);
  let idx = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < reg.terminal_order.len) {
      const _bind = reg.terminal_order;
      if (i < 0 || i >= _bind.len) {
        $panic();
      }
      if (_bind.buf[i] === instance_id) {
        idx = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (idx >= 0) {
    _M0MPC15array5Array6removeGsE(reg.terminal_order, idx);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports29trace__registry__is__terminal(reg, instance_id) {
  return _M0MPB3Map8containsGsbE(reg.terminal_set, instance_id);
}
function _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(b) {
  return b ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__;
}
function _M0FP37xmatrix8hub__mbt12agent__ports27build__trace__coalesce__key(instance_id, bounded_max_events, has_since, since, has_before, before, wait_ms, received_order) {
  const arr = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id), _M0FP37xmatrix8hub__mbt12agent__ports9json__int(bounded_max_events), has_since ? _M0FP37xmatrix8hub__mbt12agent__ports9json__str(since) : _M0DTPC14json4Json4Null__, has_before ? _M0FP37xmatrix8hub__mbt12agent__ports9json__str(before) : _M0DTPC14json4Json4Null__, _M0FP37xmatrix8hub__mbt12agent__ports9json__int(wait_ms), _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(received_order)], 6);
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__arr(arr));
}
function _M0FP37xmatrix8hub__mbt12agent__ports30trace__registry__plan__request(reg, input) {
  if (_M0MPB3Map8containsGsbE(reg.terminal_set, input.instanceId)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports30trace__registry__plan__requestN6recordS4360;
  }
  if (input.matchingCount !== 1) {
    return _M0FP37xmatrix8hub__mbt12agent__ports30trace__registry__plan__requestN6recordS4361;
  }
  const bounded = input.maxEvents < 1 ? 1 : input.maxEvents > input.maxAllowedEvents ? input.maxAllowedEvents : input.maxEvents;
  const key = _M0FP37xmatrix8hub__mbt12agent__ports27build__trace__coalesce__key(input.instanceId, bounded, input.hasSince, input.since, input.hasBefore, input.before, input.waitMs, input.receivedOrder);
  const _bind = _M0MPB3Map3getGssE(reg.req_by_key, key);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _existing_req_id = _Some;
    const _bind$2 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(reg.pending_by_req, _existing_req_id);
    if (_bind$2 === undefined) {
      _M0MPB3Map6removeGssE(reg.req_by_key, key);
    } else {
      const _Some$2 = _bind$2;
      const _pending = _Some$2;
      if (_pending.socket_id === input.socketId) {
        return new _M0TP37xmatrix8hub__mbt12agent__ports19MbtTraceRequestPlan("coalesce", bounded, key, _existing_req_id);
      } else {
        _M0MPB3Map6removeGssE(reg.req_by_key, key);
      }
    }
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports19MbtTraceRequestPlan("start", bounded, key, "");
}
function _M0FP37xmatrix8hub__mbt12agent__ports34trace__registry__register__pending(reg, request_id, key, socket_id, instance_id, machine_id, has_wait_ms) {
  if (!_M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(reg.pending_by_req, request_id)) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(reg.pending_order, request_id);
  }
  _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(reg.pending_by_req, request_id, new _M0TP37xmatrix8hub__mbt12agent__ports16PendingTraceMeta(key, socket_id, instance_id, machine_id, has_wait_ms));
  _M0MPB3Map3setGssE(reg.req_by_key, key, request_id);
}
function _M0FP37xmatrix8hub__mbt12agent__ports32trace__registry__finish__pending(reg, request_id) {
  const _bind = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(reg.pending_by_req, request_id);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _pending = _Some;
    _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(reg.pending_by_req, request_id);
    let idx = -1;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < reg.pending_order.len) {
        const _bind$2 = reg.pending_order;
        if (i < 0 || i >= _bind$2.len) {
          $panic();
        }
        if (_bind$2.buf[i] === request_id) {
          idx = i;
          break;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (idx >= 0) {
      _M0MPC15array5Array6removeGsE(reg.pending_order, idx);
    }
    const _bind$2 = _M0MPB3Map3getGssE(reg.req_by_key, _pending.key);
    if (_bind$2 === undefined) {
    } else {
      const _Some$2 = _bind$2;
      const _cur = _Some$2;
      if (_cur === request_id) {
        _M0MPB3Map6removeGssE(reg.req_by_key, _pending.key);
      }
    }
    return true;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports37trace__registry__validate__completion(reg, request_id, socket_id, msg_instance_id, has_session, session_machine_id) {
  const _bind = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(reg.pending_by_req, request_id);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _pending = _Some;
    return _pending.socket_id === socket_id && (_pending.instance_id === msg_instance_id && (has_session && session_machine_id === _pending.machine_id));
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports35trace__registry__find__oldest__wait(reg, instance_id) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < reg.pending_order.len) {
      const _bind = reg.pending_order;
      if (i < 0 || i >= _bind.len) {
        $panic();
      }
      const req_id = _bind.buf[i];
      const _bind$2 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(reg.pending_by_req, req_id);
      if (_bind$2 === undefined) {
      } else {
        const _Some = _bind$2;
        const _p = _Some;
        if (_p.instance_id === instance_id && _p.has_wait_ms) {
          return req_id;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return "";
}
function _M0FP37xmatrix8hub__mbt12agent__ports44trace__registry__find__requests__for__socket(reg, socket_id) {
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < reg.pending_order.len) {
      const _bind = reg.pending_order;
      if (i < 0 || i >= _bind.len) {
        $panic();
      }
      const req_id = _bind.buf[i];
      const _bind$2 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports16PendingTraceMetaE(reg.pending_by_req, req_id);
      if (_bind$2 === undefined) {
      } else {
        const _Some = _bind$2;
        const _p = _Some;
        if (_p.socket_id === socket_id) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, req_id);
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(out);
}
function _M0FP37xmatrix8hub__mbt12agent__ports16to__ascii__lower(s) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const cu = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (cu >= 65 && cu <= 90) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, cu + 32 | 0);
      } else {
        const _p = _M0FP37xmatrix8hub__mbt12agent__ports10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix8hub__mbt12agent__ports30match__control__switch__target(channel_id, target, candidates) {
  const wanted = _M0FP37xmatrix8hub__mbt12agent__ports16to__ascii__lower(_M0FP37xmatrix8hub__mbt12agent__ports8trim__js(target));
  const out = new _M0TPB5ArrayGiE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < candidates.length) {
      _L: {
        const c = i >>> 0 < candidates.length ? candidates[i] : $oob();
        const _p = c.channelId;
        if (!(_p === channel_id)) {
          break _L;
        }
        const mention = _M0FP37xmatrix8hub__mbt12agent__ports16to__ascii__lower(_M0FP37xmatrix8hub__mbt12agent__ports32agent__instance__mention__target(c.agentName, c.channelInstanceId));
        const id_target = _M0FP37xmatrix8hub__mbt12agent__ports16to__ascii__lower(`${c.agentId}:${c.channelInstanceId.length > 0 ? c.channelInstanceId : "undefined"}`);
        if (mention === wanted || id_target === wanted) {
          _M0MPC15array5Array4pushGiE(out, c.sessionIndex);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8hub__mbt12agent__ports32resolve__control__switch__option(kind, target, has_value, value, matched_model_option, options, has_await_control) {
  if (!has_value || value.length === 0) {
    return _M0FP37xmatrix8hub__mbt12agent__ports32resolve__control__switch__optionN6recordS4436;
  }
  let selected;
  if (kind === "model") {
    selected = matched_model_option.length > 0 ? matched_model_option : options.length === 0 ? _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(value) : "";
  } else {
    const lowered = _M0FP37xmatrix8hub__mbt12agent__ports16to__ascii__lower(value);
    let found = "";
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < options.length) {
        if (_M0FP37xmatrix8hub__mbt12agent__ports16to__ascii__lower(i >>> 0 < options.length ? options[i] : $oob()) === lowered) {
          found = i >>> 0 < options.length ? options[i] : $oob();
          break;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    selected = found.length > 0 ? found : options.length === 0 ? _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(value) : "";
  }
  if (selected.length === 0) {
    const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "`";
    buf.val = `${buf.val}${_p}`;
    buf.val = `${buf.val}${value}`;
    const _p$2 = "` is not one @";
    buf.val = `${buf.val}${_p$2}`;
    buf.val = `${buf.val}${target}`;
    const _p$3 = " offers. It offers ";
    buf.val = `${buf.val}${_p$3}`;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < options.length) {
        if (i > 0) {
          const _p$4 = ", ";
          buf.val = `${buf.val}${_p$4}`;
        }
        const _p$4 = "`";
        buf.val = `${buf.val}${_p$4}`;
        const _p$5 = i >>> 0 < options.length ? options[i] : $oob();
        buf.val = `${buf.val}${_p$5}`;
        const _p$6 = "`";
        buf.val = `${buf.val}${_p$6}`;
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _p$4 = ".";
    buf.val = `${buf.val}${_p$4}`;
    return new _M0TP37xmatrix8hub__mbt12agent__ports25MbtControlSwitchSelection("error", "", buf.val);
  }
  if (!has_await_control) {
    return _M0FP37xmatrix8hub__mbt12agent__ports32resolve__control__switch__optionN6recordS4437;
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports25MbtControlSwitchSelection("send", selected, "");
}
function _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(m, key, v) {
  if (v.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(m, key, _M0FP37xmatrix8hub__mbt12agent__ports9json__str(v));
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports39evaluate__control__switch__result__json(input) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  if (input.interruptedTurn) {
    const _bind$2 = [];
    const cont = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(cont, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.instanceId));
    _M0MPB3Map3setGsRPC14json4JsonE(cont, "requestId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.requestId));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "continuation", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(cont));
  }
  const err_trimmed = input.hasError ? _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(input.error) : "";
  if (err_trimmed.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "status", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("error"));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "message", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(err_trimmed));
    return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
  }
  const confirmed = input.hasValue ? _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(input.value) : "";
  if (confirmed.length === 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "status", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("error"));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "message", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("The instance did not confirm a selection."));
    return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
  }
  let _tmp;
  if (input.hasOptions) {
    const _p = _M0FP37xmatrix8hub__mbt12agent__ports16to__ascii__lower(confirmed);
    const _p$2 = _M0FP37xmatrix8hub__mbt12agent__ports16to__ascii__lower(input.selected);
    _tmp = !(_p === _p$2);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "status", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("error"));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "message", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(`the instance confirmed \`${confirmed}\` instead of \`${input.selected}\`.`));
    return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("switched"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "selected", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(confirmed));
  if (input.queued) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.instanceId));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "nextTurn", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(true));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "switchRequestId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.requestId));
    _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "previousValue", input.current);
    _M0MPB3Map3setGsRPC14json4JsonE(out, "summary", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(`下一轮起用 ${confirmed}`));
  } else {
    if (input.includeSwitchReceipt) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.instanceId));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "switchRequestId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.requestId));
      _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "previousValue", input.current);
    }
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports30plan__turn__interrupt__targets(channel_id, requested_instance_ids, candidates, has_await_control) {
  const _bind = [];
  const allowed = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < requested_instance_ids.length) {
      const id = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(i >>> 0 < requested_instance_ids.length ? requested_instance_ids[i] : $oob());
      if (id.length > 0) {
        _M0MPB3Map3setGsbE(allowed, id, true);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (allowed.size === 0) {
    return [];
  }
  const plans = new _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports20MbtTurnInterruptPlanE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < candidates.length) {
      _L: {
        const c = i >>> 0 < candidates.length ? candidates[i] : $oob();
        let _tmp$3;
        const _p = c.channelId;
        if (!(_p === channel_id)) {
          _tmp$3 = true;
        } else {
          _tmp$3 = !_M0MPB3Map8containsGsbE(allowed, c.instanceId);
        }
        if (_tmp$3) {
          break _L;
        }
        const mention = _M0FP37xmatrix8hub__mbt12agent__ports32agent__instance__mention__target(c.agentName, c.channelInstanceId);
        if (!c.supportsInterrupt) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(plans, new _M0TP37xmatrix8hub__mbt12agent__ports20MbtTurnInterruptPlan(c.sessionIndex, c.instanceId, mention, "unsupported", `@${mention} 当前 CLI 版本不支持中断本轮（可升级 CLI 或在 Collaborators 面板停止该实例）。`));
        } else {
          if (!has_await_control) {
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(plans, new _M0TP37xmatrix8hub__mbt12agent__ports20MbtTurnInterruptPlan(c.sessionIndex, c.instanceId, mention, "error", "This Runtime cannot interrupt turns."));
          } else {
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(plans, new _M0TP37xmatrix8hub__mbt12agent__ports20MbtTurnInterruptPlan(c.sessionIndex, c.instanceId, mention, "send", ""));
          }
        }
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt12agent__ports20MbtTurnInterruptPlanE(plans.buf, 0, plans.len));
}
function _M0FP37xmatrix8hub__mbt12agent__ports41format__turn__interrupt__timeout__message(mention_target) {
  return `@${mention_target} 仍在运行（15 秒内未完成中断结算，实例保持运行中，未自动停止）。`;
}
function _M0FP37xmatrix8hub__mbt12agent__ports33evaluate__turn__interrupt__result(has_outcome, outcome, execution_id, error_text) {
  const status = has_outcome && outcome.length > 0 ? outcome : "error";
  const should_clear = status === "interrupted" || status === "idle";
  return new _M0TP37xmatrix8hub__mbt12agent__ports26MbtTurnInterruptResultEval(status, should_clear, execution_id, _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(error_text));
}
function _M0FP37xmatrix8hub__mbt12agent__ports33find__unique__turn__retry__target(action, has_input, run_id, instance_id, owner_user_id, channel_id, sessions) {
  let _tmp;
  const _p = "stop";
  if (!(action === _p)) {
    _tmp = true;
  } else {
    _tmp = has_input;
  }
  if (_tmp) {
    return -1;
  }
  let matched = -1;
  let count = 0;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < sessions.length) {
      const s = i >>> 0 < sessions.length ? sessions[i] : $oob();
      if (s.runId === run_id && (s.instanceId === instance_id && (s.ownerUserId === owner_user_id && (s.channelId === channel_id && s.hasCapability)))) {
        matched = s.sessionIndex;
        count = count + 1 | 0;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return count === 1 ? matched : -1;
}
function _M0FP37xmatrix8hub__mbt12agent__ports42find__unique__switch__continuation__target(channel_id, instance_id, sessions) {
  let matched = -1;
  let count = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < sessions.length) {
      const s = i >>> 0 < sessions.length ? sessions[i] : $oob();
      if (s.instanceId === instance_id && (s.channelId === channel_id && s.hasCapability)) {
        matched = s.sessionIndex;
        count = count + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return count === 1 ? matched : -1;
}
function _M0FP37xmatrix8hub__mbt12agent__ports26find__inbox__wake__targets(channel_id, instance_id, wake_channel_id, sessions) {
  if (!(wake_channel_id === channel_id)) {
    return [];
  }
  const out = new _M0TPB5ArrayGiE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < sessions.length) {
      const s = i >>> 0 < sessions.length ? sessions[i] : $oob();
      if (s.channelId === channel_id && s.instanceId === instance_id) {
        _M0MPC15array5Array4pushGiE(out, s.sessionIndex);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8hub__mbt12agent__ports33find__want__live__output__targets(channel_id, for_ms, sessions) {
  if (for_ms <= 0) {
    return [];
  }
  const out = new _M0TPB5ArrayGiE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < sessions.length) {
      const s = i >>> 0 < sessions.length ? sessions[i] : $oob();
      if (s.channelId === channel_id && s.hasCapability) {
        _M0MPC15array5Array4pushGiE(out, s.sessionIndex);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8hub__mbt12agent__ports33build__trace__request__wire__json(request_id, instance_id, bounded_max_events, max_bytes, has_since, since, has_before, before, wait_ms, received_order, owner_user_id, agent_id, agent_name, channel_id, run_id, machine_id, host_id) {
  const _bind = [];
  const wire = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(wire, "type", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("trace_history_requested"));
  if (received_order) {
    _M0MPB3Map3setGsRPC14json4JsonE(wire, "receivedOrder", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(true));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(wire, "requestId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(request_id));
  _M0MPB3Map3setGsRPC14json4JsonE(wire, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0MPB3Map3setGsRPC14json4JsonE(wire, "maxEvents", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(bounded_max_events));
  _M0MPB3Map3setGsRPC14json4JsonE(wire, "maxBytes", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(max_bytes));
  if (has_since && since.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(wire, "since", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(since));
  }
  if (has_before && before.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(wire, "before", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(before));
  }
  if (wait_ms > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(wire, "waitMs", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(wait_ms));
  }
  const _bind$2 = [];
  const binding = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(binding, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0MPB3Map3setGsRPC14json4JsonE(binding, "ownerUserId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(owner_user_id));
  _M0MPB3Map3setGsRPC14json4JsonE(binding, "agentId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(agent_id));
  _M0MPB3Map3setGsRPC14json4JsonE(binding, "agentName", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(agent_name));
  _M0MPB3Map3setGsRPC14json4JsonE(binding, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(binding, "allowedChannelIds", _M0FP37xmatrix8hub__mbt12agent__ports9json__arr(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id)], 1)));
  _M0MPB3Map3setGsRPC14json4JsonE(binding, "runId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(run_id));
  _M0MPB3Map3setGsRPC14json4JsonE(binding, "machineId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(machine_id));
  _M0MPB3Map3setGsRPC14json4JsonE(binding, "hostId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(host_id));
  const _bind$3 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "wire", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(wire));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "binding", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(binding));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports23plan__rehydrate__action(compatible, refused_by_cell, has_newer, target_instance_id, target_machine_id, live_instance_ids, live_machine_ids, is_same_socket) {
  if (!compatible) {
    return new _M0TP37xmatrix8hub__mbt12agent__ports20MbtRehydrateDecision("close_upgrade", []);
  }
  if (refused_by_cell) {
    return new _M0TP37xmatrix8hub__mbt12agent__ports20MbtRehydrateDecision("refused", []);
  }
  if (has_newer) {
    return new _M0TP37xmatrix8hub__mbt12agent__ports20MbtRehydrateDecision("close_superseded", []);
  }
  const replace = new _M0TPB5ArrayGiE([], 0);
  const len = live_instance_ids.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      let _tmp$2;
      if (!(i >>> 0 < is_same_socket.length ? is_same_socket[i] : $oob())) {
        const _p = i >>> 0 < live_instance_ids.length ? live_instance_ids[i] : $oob();
        const _p$2 = i >>> 0 < live_machine_ids.length ? live_machine_ids[i] : $oob();
        _tmp$2 = _p === target_instance_id && _p$2 === target_machine_id;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        _M0MPC15array5Array4pushGiE(replace, i);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports20MbtRehydrateDecision("restore", _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(replace.buf, 0, replace.len)));
}
function _M0FP37xmatrix8hub__mbt12agent__ports17is__control__char(c) {
  return c >= 0 && c <= 31 || c >= 127 && c <= 159;
}
function _M0FP37xmatrix8hub__mbt12agent__ports16is__ascii__alnum(c) {
  return c >= 97 && c <= 122 || (c >= 65 && c <= 90 || c >= 48 && c <= 57);
}
function _M0FP37xmatrix8hub__mbt12agent__ports17str__starts__with(s, prefix) {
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
function _M0FP37xmatrix8hub__mbt12agent__ports20str__has__whitespace(s) {
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (_M0FP37xmatrix8hub__mbt12agent__ports10is__js__ws(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8hub__mbt12agent__ports23str__has__control__char(s) {
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (_M0FP37xmatrix8hub__mbt12agent__ports17is__control__char(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8hub__mbt12agent__ports27unicode__code__point__count(s) {
  const len = s.length;
  let count = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const cu = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (cu >= 55296 && (cu <= 56319 && (i + 1 | 0) < len)) {
        const _tmp$2 = i + 1 | 0;
        const next = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
        if (next >= 56320 && next <= 57343) {
          i = i + 2 | 0;
          count = count + 1 | 0;
          continue;
        }
      }
      i = i + 1 | 0;
      count = count + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return count;
}
function _M0FP37xmatrix8hub__mbt12agent__ports18utf8__byte__length(s) {
  const len = s.length;
  let bytes = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const cu = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (cu < 128) {
        bytes = bytes + 1 | 0;
        i = i + 1 | 0;
      } else {
        if (cu < 2048) {
          bytes = bytes + 2 | 0;
          i = i + 1 | 0;
        } else {
          if (cu >= 55296 && (cu <= 56319 && (i + 1 | 0) < len)) {
            const _tmp$2 = i + 1 | 0;
            const next = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
            if (next >= 56320 && next <= 57343) {
              bytes = bytes + 4 | 0;
              i = i + 2 | 0;
            } else {
              bytes = bytes + 3 | 0;
              i = i + 1 | 0;
            }
          } else {
            bytes = bytes + 3 | 0;
            i = i + 1 | 0;
          }
        }
      }
      continue;
    } else {
      break;
    }
  }
  return bytes;
}
function _M0FP37xmatrix8hub__mbt12agent__ports18bounded__text__str(value, limit) {
  const len = value.length;
  return len > 0 && (len <= limit && value === _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(value));
}
function _M0FP37xmatrix8hub__mbt12agent__ports26bounded__single__line__str(value, limit) {
  return value.length > 0 && (value === _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(value) && (_M0FP37xmatrix8hub__mbt12agent__ports27unicode__code__point__count(value) <= limit && !_M0FP37xmatrix8hub__mbt12agent__ports23str__has__control__char(value)));
}
function _M0FP37xmatrix8hub__mbt12agent__ports28is__valid__card__request__id(s) {
  const len = s.length;
  if (len < 1 || len > 160) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!_M0FP37xmatrix8hub__mbt12agent__ports16is__ascii__alnum(c) && (c !== 95 && c !== 45)) {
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
function _M0FP37xmatrix8hub__mbt12agent__ports32is__valid__activity__message__id(s) {
  const len = s.length;
  if (len < 1 || len > 160) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!_M0FP37xmatrix8hub__mbt12agent__ports16is__ascii__alnum(c) && (c !== 46 && (c !== 95 && c !== 45))) {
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
function _M0FP37xmatrix8hub__mbt12agent__ports26sanitize__parameter__label(label) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = label.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const cu = i >>> 0 < label.length ? label.charCodeAt(i) : $oob();
      if (cu === 64 || (cu === 65312 || (cu === 96 || (cu === 13 || cu === 10)))) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
      } else {
        const _p = _M0FP37xmatrix8hub__mbt12agent__ports10slice__str(label, i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const trimmed = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(buf.val);
  return trimmed.length > 0 ? trimmed : "The agent";
}
function _M0FP37xmatrix8hub__mbt12agent__ports29replace__at__signs__fullwidth(s) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const cu = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (cu === 64 || cu === 65312) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 65131);
      } else {
        const _p = _M0FP37xmatrix8hub__mbt12agent__ports10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix8hub__mbt12agent__ports25is__active__working__verb(verb) {
  return verb === "reading" || (verb === "thinking" || (verb === "editing" || (verb === "writing" || (verb === "tool" || verb === "waiting"))));
}
function _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__arr(raw) {
  _L: {
    const _bind = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(raw);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _arr = _Array._0;
        return _arr;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt12agent__ports15json__get__bool(obj, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      switch (_x.$tag) {
        case 1: {
          return _M0FP37xmatrix8hub__mbt12agent__ports15json__get__boolN6constrS4623;
        }
        case 2: {
          return _M0FP37xmatrix8hub__mbt12agent__ports15json__get__boolN6constrS4624;
        }
        default: {
          break _L;
        }
      }
    }
  }
  return -1;
}
function _M0FP37xmatrix8hub__mbt12agent__ports26json__is__absent__or__null(obj, key) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
  if (_bind === undefined) {
    return true;
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 0) {
      return true;
    } else {
      return false;
    }
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__num(m, key, has_v, v) {
  if (has_v) {
    _M0MPB3Map3setGsRPC14json4JsonE(m, key, _M0FP37xmatrix8hub__mbt12agent__ports9json__num(v));
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(m, key, has_v, v) {
  if (has_v) {
    _M0MPB3Map3setGsRPC14json4JsonE(m, key, _M0FP37xmatrix8hub__mbt12agent__ports9json__int(v));
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports19map__set__opt__bool(m, key, has_v, v) {
  if (has_v) {
    _M0MPB3Map3setGsRPC14json4JsonE(m, key, _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(v));
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports22merge__unique__strings(base, extra) {
  if (extra.length === 0) {
    return base;
  }
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < base.length) {
      const s = i >>> 0 < base.length ? base[i] : $oob();
      if (!_M0MPB3Map8containsGsbE(seen, s)) {
        _M0MPB3Map3setGsbE(seen, s, true);
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, s);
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
    if (i < extra.length) {
      const s = i >>> 0 < extra.length ? extra[i] : $oob();
      if (!_M0MPB3Map8containsGsbE(seen, s)) {
        _M0MPB3Map3setGsbE(seen, s, true);
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, s);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(out);
}
function _M0FP37xmatrix8hub__mbt12agent__ports13truncate__str(s, max_len) {
  return s.length <= max_len ? s : _M0FP37xmatrix8hub__mbt12agent__ports10slice__str(s, 0, max_len);
}
function _M0FP37xmatrix8hub__mbt12agent__ports28agent__stream__author__label(agent_name, channel_instance_id) {
  return channel_instance_id.length > 0 ? `${agent_name}:${channel_instance_id}` : agent_name;
}
function _M0FP37xmatrix8hub__mbt12agent__ports28block__stream__prepare__open(reg, instance_id, block_id, mode, now_ms) {
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(reg.active, instance_id);
  let existing_opt;
  if (_bind === undefined) {
    existing_opt = undefined;
  } else {
    const _Some = _bind;
    const _m = _Some;
    existing_opt = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(_m, block_id);
  }
  let existing_rev;
  if (existing_opt === undefined) {
    existing_rev = 0;
  } else {
    const _Some = existing_opt;
    const _e = _Some;
    existing_rev = _e.last_live_rev;
  }
  const last_rev = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(reg.last_live_revs, block_id), 0);
  const min_rev = existing_rev > last_rev ? existing_rev : last_rev;
  let has_since;
  let since;
  _L: {
    if (mode === "create") {
      if (existing_opt === undefined) {
        has_since = true;
        since = now_ms;
        break _L;
      } else {
        const _Some = existing_opt;
        const _e = _Some;
        if (_e.has_since) {
          has_since = true;
          since = _e.since;
          break _L;
        } else {
          has_since = true;
          since = now_ms;
          break _L;
        }
      }
    } else {
      has_since = false;
      since = 0;
      break _L;
    }
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports22MbtBlockStreamOpenPrep(min_rev, has_since, since);
}
function _M0FP37xmatrix8hub__mbt12agent__ports34build__agent__stream__sender__json(agent_id, agent_name, owner_user_id, instance_id, channel_instance_id, git_branch, model, effort) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("agent"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "identityId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(agent_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "label", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(agent_name));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "agentName", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(agent_name));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "userId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(owner_user_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "email", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(""));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "channelInstanceId", channel_instance_id);
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "gitBranch", git_branch);
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "model", model);
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "effort", effort);
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports38build__block__stream__open__plan__json(reg, session_json, parsed_json, now_ms) {
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(session_json);
  const _bind = [];
  const sess = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _tmp$2 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(sess, "principal");
  const _bind$2 = [];
  const principal = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const _tmp$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(sess, "run");
  const _bind$3 = [];
  const run = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$3, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
  const _tmp$4 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(sess, "presentation");
  const _bind$4 = [];
  const pres = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$4, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined));
  const _tmp$5 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(parsed_json);
  const _bind$5 = [];
  const parsed = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$5, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined));
  const instance_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(run, "instanceId"), "");
  const agent_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "agentId"), "");
  const agent_name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "agentName"), "");
  const owner_user_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "ownerUserId"), "");
  const space_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "spaceId"), "");
  const channel_inst_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(run, "channelInstanceId"), "");
  const channel_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(parsed, "channelId"), "");
  const block_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(parsed, "blockId"), "");
  const mode = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(parsed, "mode"), "create");
  const author_label = channel_inst_id.length > 0 ? `${agent_name}:${channel_inst_id}` : agent_name;
  const sender_str = _M0FP37xmatrix8hub__mbt12agent__ports34build__agent__stream__sender__json(agent_id, agent_name, owner_user_id, instance_id, channel_inst_id, _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(pres, "gitBranch"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(pres, "model"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(pres, "effort"), ""));
  const _tmp$6 = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(sender_str);
  const _bind$6 = [];
  const sender_val = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$6, _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(_M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined)));
  const prep = _M0FP37xmatrix8hub__mbt12agent__ports28block__stream__prepare__open(reg, instance_id, block_id, mode, now_ms);
  const _bind$7 = [];
  const stream_principal = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(stream_principal, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("agent"));
  _M0MPB3Map3setGsRPC14json4JsonE(stream_principal, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(agent_id));
  _M0MPB3Map3setGsRPC14json4JsonE(stream_principal, "agentSpaceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(space_id));
  _M0MPB3Map3setGsRPC14json4JsonE(stream_principal, "label", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(author_label));
  _M0MPB3Map3setGsRPC14json4JsonE(stream_principal, "actorSnapshot", sender_val);
  const _bind$8 = [];
  const req = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(req, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(req, "blockId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(block_id));
  _M0MPB3Map3setGsRPC14json4JsonE(req, "ownerId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0MPB3Map3setGsRPC14json4JsonE(req, "authorLabel", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(author_label));
  _M0MPB3Map3setGsRPC14json4JsonE(req, "mode", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(mode));
  const _bind$9 = _M0MPB3Map3getGsRPC14json4JsonE(parsed, "initialText");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      _M0MPB3Map3setGsRPC14json4JsonE(req, "initialText", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_s));
    }
  }
  const _bind$10 = _M0MPB3Map3getGsRPC14json4JsonE(parsed, "baseBody");
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      _M0MPB3Map3setGsRPC14json4JsonE(req, "baseBody", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_s));
    }
  }
  const _bind$11 = _M0MPB3Map3getGsRPC14json4JsonE(parsed, "expectedEntityVersion");
  if (_bind$11 === undefined) {
  } else {
    const _Some = _bind$11;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      const _n = _Number._0;
      _M0MPB3Map3setGsRPC14json4JsonE(req, "expectedEntityVersion", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_n));
    }
  }
  const _bind$12 = _M0MPB3Map3getGsRPC14json4JsonE(parsed, "placement");
  if (_bind$12 === undefined) {
  } else {
    const _Some = _bind$12;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _p = _Object._0;
      _M0MPB3Map3setGsRPC14json4JsonE(req, "placement", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(_p));
    }
  }
  if (mode === "create") {
    _M0MPB3Map3setGsRPC14json4JsonE(req, "from", sender_val);
    _M0MPB3Map3setGsRPC14json4JsonE(req, "since", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(prep.since));
  }
  if (prep.minLiveRev > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(req, "minLiveRev", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(prep.minLiveRev));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(req, "principal", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(stream_principal));
  const _bind$13 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$13, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "openRequest", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(req));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "authorLabel", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(author_label));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "senderJson", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(mode === "create" ? sender_str : ""));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "principalJson", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(stream_principal))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "hasSince", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(prep.hasSince));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "since", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(prep.since));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "minLiveRev", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(prep.minLiveRev));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports43build__block__stream__reopen__request__json(owner_id, channel_id, block_id, author_label, mode, initial_text, has_initial_seq, initial_seq, has_base_body, base_body, has_expected_ver, expected_ver, placement_json, from_json, has_since, since, min_live_rev, principal_json) {
  const _bind = [];
  const req = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(req, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(req, "blockId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(block_id));
  _M0MPB3Map3setGsRPC14json4JsonE(req, "ownerId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(owner_id));
  _M0MPB3Map3setGsRPC14json4JsonE(req, "authorLabel", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(author_label));
  _M0MPB3Map3setGsRPC14json4JsonE(req, "mode", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(mode));
  _M0MPB3Map3setGsRPC14json4JsonE(req, "initialText", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(initial_text));
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(req, "initialSeq", has_initial_seq, initial_seq);
  if (has_base_body) {
    _M0MPB3Map3setGsRPC14json4JsonE(req, "baseBody", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(base_body));
  }
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(req, "expectedEntityVersion", has_expected_ver, expected_ver);
  if (placement_json.length > 0) {
    const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(placement_json);
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _v = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(req, "placement", _v);
    }
  }
  if (from_json.length > 0) {
    const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(from_json);
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _v = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(req, "from", _v);
    }
  }
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__num(req, "since", has_since, since);
  if (min_live_rev > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(req, "minLiveRev", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(min_live_rev));
  }
  if (principal_json.length > 0) {
    const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(principal_json);
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _v = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(req, "principal", _v);
    }
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(req));
}
function _M0FP37xmatrix8hub__mbt12agent__ports42build__block__stream__close__payload__json(session_json, parsed_json, presentation_snapshot_json, app_metadata_json, create_command_id, edit_command_id) {
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(session_json);
  const _bind = [];
  const sess = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _tmp$2 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(sess, "principal");
  const _bind$2 = [];
  const principal = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const _tmp$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(sess, "run");
  const _bind$3 = [];
  const run = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$3, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
  const _tmp$4 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(sess, "presentation");
  const _bind$4 = [];
  const pres = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$4, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined));
  const _tmp$5 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(parsed_json);
  const _bind$5 = [];
  const parsed = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$5, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined));
  const agent_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "agentId"), "");
  const agent_name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "agentName"), "");
  const owner_user_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "ownerUserId"), "");
  const space_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "spaceId"), "");
  const run_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "runId"), "");
  const execution_key = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(principal, "executionKey"), "");
  const instance_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(run, "instanceId"), "");
  const channel_inst_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(run, "channelInstanceId"), "");
  const channel_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(parsed, "channelId"), "");
  const block_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(parsed, "blockId"), "");
  const sender_str = _M0FP37xmatrix8hub__mbt12agent__ports34build__agent__stream__sender__json(agent_id, agent_name, owner_user_id, instance_id, channel_inst_id, _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(pres, "gitBranch"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(pres, "model"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(pres, "effort"), ""));
  const _tmp$6 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(sender_str);
  const _bind$6 = [];
  const sender_map = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$6, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined));
  const _bind$7 = [];
  const snapshot_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(sender_map);
  while (true) {
    const _bind$8 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$8 === undefined) {
      break;
    } else {
      const _Some = _bind$8;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(snapshot_map, _k, _v);
      continue;
    }
  }
  const _bind$8 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(presentation_snapshot_json);
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _pm = _Some;
    const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(_pm);
    while (true) {
      const _bind$9 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
      if (_bind$9 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$9;
        const _x = _Some$2;
        const _k = _x._0;
        const _v = _x._1;
        _M0MPB3Map3setGsRPC14json4JsonE(snapshot_map, _k, _v);
        continue;
      }
    }
  }
  const _bind$9 = [];
  const write_proof = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(write_proof, "runId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(run_id));
  _M0MPB3Map3setGsRPC14json4JsonE(write_proof, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0MPB3Map3setGsRPC14json4JsonE(write_proof, "executionKey", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(execution_key));
  const _bind$10 = [];
  const cmd_principal = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(cmd_principal, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("agent"));
  _M0MPB3Map3setGsRPC14json4JsonE(cmd_principal, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(agent_id));
  _M0MPB3Map3setGsRPC14json4JsonE(cmd_principal, "agentSpaceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(space_id));
  _M0MPB3Map3setGsRPC14json4JsonE(cmd_principal, "writeProof", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(write_proof));
  const _bind$11 = [];
  const run_proof = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(run_proof, "runId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(run_id));
  _M0MPB3Map3setGsRPC14json4JsonE(run_proof, "executionKey", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(execution_key));
  _M0MPB3Map3setGsRPC14json4JsonE(run_proof, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  const _bind$12 = [];
  const create_cmd = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$12, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "commandId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(create_command_id));
  _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "messageId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(block_id));
  _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "principal", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(cmd_principal));
  _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "agentRunProof", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(run_proof));
  _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "senderSnapshot", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(snapshot_map));
  const _bind$13 = _M0MPB3Map3getGsRPC14json4JsonE(parsed, "finalReplyExecutionId");
  if (_bind$13 === undefined) {
  } else {
    const _Some = _bind$13;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      if (_s.length > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "finalReplyExecutionId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_s));
      }
    }
  }
  const _bind$14 = _M0MPB3Map3getGsRPC14json4JsonE(parsed, "readThroughSequence");
  if (_bind$14 === undefined) {
  } else {
    const _Some = _bind$14;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      const _n = _Number._0;
      _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "readThroughSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_n));
    }
  }
  const _bind$15 = _M0MPB3Map3getGsRPC14json4JsonE(parsed, "wait");
  if (_bind$15 === undefined) {
  } else {
    const _Some = _bind$15;
    const _x = _Some;
    switch (_x.$tag) {
      case 1: {
        _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "awaitsResponse", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(true));
        break;
      }
      case 2: {
        _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "awaitsResponse", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(false));
        break;
      }
    }
  }
  const _bind$16 = _M0MPB3Map3getGsRPC14json4JsonE(parsed, "launch");
  if (_bind$16 === undefined) {
  } else {
    const _Some = _bind$16;
    const _x = _Some;
    switch (_x.$tag) {
      case 1: {
        _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "launch", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(true));
        break;
      }
      case 2: {
        _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "launch", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(false));
        break;
      }
    }
  }
  const _bind$17 = _M0MPB3Map3getGsRPC14json4JsonE(parsed, "attachments");
  if (_bind$17 === undefined) {
  } else {
    const _Some = _bind$17;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _a = _Array._0;
      _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "attachments", _M0FP37xmatrix8hub__mbt12agent__ports9json__arr(_a));
    }
  }
  const _bind$18 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(app_metadata_json);
  if (_bind$18 === undefined) {
  } else {
    const _Some = _bind$18;
    const _am = _Some;
    if (_am.size > 0) {
      const _bind$19 = [];
      const residual = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$19, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(residual, "appMetadata", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(_am));
      _M0MPB3Map3setGsRPC14json4JsonE(create_cmd, "residual", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(residual));
    }
  }
  const _bind$19 = [];
  const edit_cmd = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$19, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(edit_cmd, "commandId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(edit_command_id));
  _M0MPB3Map3setGsRPC14json4JsonE(edit_cmd, "messageId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(block_id));
  _M0MPB3Map3setGsRPC14json4JsonE(edit_cmd, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(edit_cmd, "actorSnapshot", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(snapshot_map));
  _M0MPB3Map3setGsRPC14json4JsonE(edit_cmd, "principal", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(cmd_principal));
  const _bind$20 = [];
  const close_payload = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$20, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(close_payload, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(close_payload, "blockId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(block_id));
  _M0MPB3Map3setGsRPC14json4JsonE(close_payload, "ownerId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  const _bind$21 = _M0MPB3Map3getGsRPC14json4JsonE(parsed, "finalBody");
  if (_bind$21 === undefined) {
  } else {
    const _Some = _bind$21;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      _M0MPB3Map3setGsRPC14json4JsonE(close_payload, "finalBody", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_s));
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(close_payload, "actorUserId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(owner_user_id));
  _M0MPB3Map3setGsRPC14json4JsonE(close_payload, "senderInstanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0MPB3Map3setGsRPC14json4JsonE(close_payload, "senderRunId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(run_id));
  _M0MPB3Map3setGsRPC14json4JsonE(close_payload, "fallbackSender", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(sender_map));
  _M0MPB3Map3setGsRPC14json4JsonE(close_payload, "createCommand", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(create_cmd));
  _M0MPB3Map3setGsRPC14json4JsonE(close_payload, "editCommand", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(edit_cmd));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(close_payload));
}
function _M0FP37xmatrix8hub__mbt12agent__ports37build__append__as__run__command__json(command_id, message_id, channel_id, body, message_kind, after_message_id, under_message_id, agent_id, run_id, execution_key, instance_id, sender_snapshot_json, residual_json, waits_on_user_ids) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "commandId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(command_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "messageId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(message_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "body", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(body));
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "messageKind", message_kind);
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "afterMessageId", after_message_id);
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "underMessageId", under_message_id);
  const _bind$2 = [];
  const principal = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(principal, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("agent"));
  _M0MPB3Map3setGsRPC14json4JsonE(principal, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(agent_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "principal", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(principal));
  const _bind$3 = [];
  const proof = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(proof, "runId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(run_id));
  _M0MPB3Map3setGsRPC14json4JsonE(proof, "executionKey", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(execution_key));
  _M0MPB3Map3setGsRPC14json4JsonE(proof, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "agentRunProof", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(proof));
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(sender_snapshot_json);
  const _bind$4 = [];
  _M0MPB3Map3setGsRPC14json4JsonE(out, "senderSnapshot", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(_M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined))));
  if (residual_json.length > 0) {
    const _bind$5 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(residual_json);
    if (_bind$5 === undefined) {
    } else {
      const _Some = _bind$5;
      const _r = _Some;
      if (_r.size > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "residual", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(_r));
      }
    }
  }
  if (waits_on_user_ids.length > 0) {
    const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < waits_on_user_ids.length) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(arr, _M0FP37xmatrix8hub__mbt12agent__ports9json__str(i >>> 0 < waits_on_user_ids.length ? waits_on_user_ids[i] : $oob()));
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "waitsOnUserIds", _M0FP37xmatrix8hub__mbt12agent__ports9json__arr(arr));
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports36build__stall__notice__payloads__jsonN12make__appendS4893(_env, include_reply) {
  const sender_snapshot_json = _env._7;
  const append_meta = _env._6;
  const channel_id = _env._5;
  const body = _env._4;
  const reply_to_message_id = _env._3;
  const notice_id = _env._2;
  const append_command_id = _env._1;
  const principal = _env._0;
  const _bind = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  if (include_reply && reply_to_message_id.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(res, "replyToMessageId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(reply_to_message_id));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(res, "appMetadata", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(append_meta));
  const _bind$2 = [];
  const cmd = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(cmd, "commandId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(append_command_id));
  _M0MPB3Map3setGsRPC14json4JsonE(cmd, "messageId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(notice_id));
  _M0MPB3Map3setGsRPC14json4JsonE(cmd, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(cmd, "body", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(body));
  _M0MPB3Map3setGsRPC14json4JsonE(cmd, "messageKind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("xmatrix.system.runtime-failure"));
  _M0MPB3Map3setGsRPC14json4JsonE(cmd, "principal", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(principal));
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(sender_snapshot_json);
  const _bind$3 = [];
  _M0MPB3Map3setGsRPC14json4JsonE(cmd, "senderSnapshot", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(_M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined))));
  _M0MPB3Map3setGsRPC14json4JsonE(cmd, "residual", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(res));
  return _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(cmd);
}
function _M0FP37xmatrix8hub__mbt12agent__ports36build__stall__notice__payloads__jsonN11make__stateS4894(_env, id) {
  const stalled_turns = _env._6;
  const channel_id = _env._5;
  const body = _env._4;
  const app_meta = _env._3;
  const reply_to_message_id = _env._2;
  const since_millis = _env._1;
  const last_since_millis = _env._0;
  const _bind = [];
  const st = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(st, "noticeId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(id));
  _M0MPB3Map3setGsRPC14json4JsonE(st, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(st, "firstSinceMillis", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(since_millis));
  _M0MPB3Map3setGsRPC14json4JsonE(st, "lastSinceMillis", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(last_since_millis));
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(st, "lastReplyToMessageId", reply_to_message_id);
  _M0MPB3Map3setGsRPC14json4JsonE(st, "stalledTurns", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(stalled_turns));
  _M0MPB3Map3setGsRPC14json4JsonE(st, "body", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(body));
  _M0MPB3Map3setGsRPC14json4JsonE(st, "appMetadata", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(app_meta));
  return _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(st);
}
function _M0FP37xmatrix8hub__mbt12agent__ports36build__stall__notice__payloads__json(channel_id, instance_id, owner_user_id, notice_id, update_notice_id, update_command_id, append_command_id, address, body, since_millis, last_since_millis, minutes, stalled_turns, reply_to_message_id, sender_snapshot_json) {
  const _bind = [];
  const app_meta = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(app_meta, "source", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("turn_stalled"));
  _M0MPB3Map3setGsRPC14json4JsonE(app_meta, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0MPB3Map3setGsRPC14json4JsonE(app_meta, "address", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(address));
  _M0MPB3Map3setGsRPC14json4JsonE(app_meta, "stalledSinceMillis", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(since_millis));
  _M0MPB3Map3setGsRPC14json4JsonE(app_meta, "stalledMinutes", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(minutes));
  _M0MPB3Map3setGsRPC14json4JsonE(app_meta, "stalledTurns", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(stalled_turns));
  const _bind$2 = [];
  const principal = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(principal, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("user"));
  _M0MPB3Map3setGsRPC14json4JsonE(principal, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(owner_user_id));
  const _bind$3 = [];
  const update_payload = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(update_payload, "commandId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(update_command_id));
  _M0MPB3Map3setGsRPC14json4JsonE(update_payload, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(update_payload, "messageId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(update_notice_id));
  _M0MPB3Map3setGsRPC14json4JsonE(update_payload, "principal", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(principal));
  _M0MPB3Map3setGsRPC14json4JsonE(update_payload, "source", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("turn_stalled"));
  _M0MPB3Map3setGsRPC14json4JsonE(update_payload, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0MPB3Map3setGsRPC14json4JsonE(update_payload, "body", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(body));
  _M0MPB3Map3setGsRPC14json4JsonE(update_payload, "appMetadata", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(app_meta));
  const _bind$4 = [];
  const append_meta = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(append_meta, "xmatrixProvenance", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("system_fact"));
  _M0MPB3Map3setGsRPC14json4JsonE(append_meta, "xmatrixSystemNotice", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(true));
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(app_meta);
  while (true) {
    const _bind$5 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$5 === undefined) {
      break;
    } else {
      const _Some = _bind$5;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(append_meta, _k, _v);
      continue;
    }
  }
  const _env = { _0: principal, _1: append_command_id, _2: notice_id, _3: reply_to_message_id, _4: body, _5: channel_id, _6: append_meta, _7: sender_snapshot_json };
  const _env$2 = { _0: last_since_millis, _1: since_millis, _2: reply_to_message_id, _3: app_meta, _4: body, _5: channel_id, _6: stalled_turns };
  const _bind$5 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "updatePayload", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(update_payload));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "appendWithReply", _M0FP37xmatrix8hub__mbt12agent__ports36build__stall__notice__payloads__jsonN12make__appendS4893(_env, true));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "appendWithoutReply", _M0FP37xmatrix8hub__mbt12agent__ports36build__stall__notice__payloads__jsonN12make__appendS4893(_env, false));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "updatedStateJson", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports36build__stall__notice__payloads__jsonN11make__stateS4894(_env$2, update_notice_id))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "appendedStateJson", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports36build__stall__notice__payloads__jsonN11make__stateS4894(_env$2, notice_id))));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports42postgres__port__state__take__stall__notice(state, instance_id) {
  const existing = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGssE(state.active_stall_notices, instance_id), "");
  _M0MPB3Map6removeGssE(state.active_stall_notices, instance_id);
  return existing;
}
function _M0FP37xmatrix8hub__mbt12agent__ports37build__stall__recovery__command__json(state, instance_id, owner_user_id, command_id_prefix, recovered_at) {
  const raw = _M0FP37xmatrix8hub__mbt12agent__ports42postgres__port__state__take__stall__notice(state, instance_id);
  if (raw.length === 0) {
    return "";
  }
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(raw);
  let active;
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    active = _Some;
  }
  const body = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(active, "body"), "");
  const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(active, "appMetadata");
  let app_meta;
  if (_bind$2 === undefined) {
    return "";
  } else {
    const _Some = _bind$2;
    app_meta = _Some;
  }
  if (body.length === 0) {
    return "";
  }
  const notice_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(active, "noticeId"), "");
  const channel_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(active, "channelId"), "");
  const _bind$3 = [];
  const next_meta = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(app_meta);
  while (true) {
    const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$4 === undefined) {
      break;
    } else {
      const _Some = _bind$4;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(next_meta, _k, _v);
      continue;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(next_meta, "xmatrixStallRecoveredAt", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(recovered_at));
  const _bind$4 = [];
  const principal = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(principal, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("user"));
  _M0MPB3Map3setGsRPC14json4JsonE(principal, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(owner_user_id));
  const _bind$5 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "commandId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(command_id_prefix));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "messageId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(notice_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "principal", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(principal));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "source", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("turn_stalled"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "body", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(body));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "appMetadata", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(next_meta));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports39build__activity__append__payloads__json(message_id, channel_id, activity_line, message_kind, provenance, activity_json, effective_after, explicit_under) {
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(activity_json);
  const _bind = [];
  const activity_val = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(_M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined)));
  const _bind$2 = [];
  const app_meta = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(app_meta, "xmatrixProvenance", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(provenance));
  _M0MPB3Map3setGsRPC14json4JsonE(app_meta, "xmatrixActivity", activity_val);
  const _bind$3 = [];
  const base_res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(base_res, "appMetadata", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(app_meta));
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(base_res, "afterMessageId", effective_after);
  const _bind$4 = [];
  const fallback_res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(fallback_res, "appMetadata", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(app_meta));
  const _bind$5 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "messageId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(message_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "body", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(activity_line));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "messageKind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(message_kind));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "baseResidualJson", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(base_res))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "fallbackResidualJson", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(fallback_res))));
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "afterMessageId", effective_after);
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "underMessageId", explicit_under);
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports32validate__live__instance__status(status) {
  return status === "online" || (status === "busy" || status === "idle");
}
function _M0FP37xmatrix8hub__mbt12agent__ports27validate__live__run__status(status) {
  return status === "starting" || status === "running";
}
function _M0FP37xmatrix8hub__mbt12agent__ports31build__auth__run__binding__jsonN9make__errS5006(kind, msg) {
  const _bind = [];
  const e = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(e, "ok", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(false));
  _M0MPB3Map3setGsRPC14json4JsonE(e, "errorKind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(kind));
  _M0MPB3Map3setGsRPC14json4JsonE(e, "errorMessage", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(msg));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(e));
}
function _M0FP37xmatrix8hub__mbt12agent__ports31build__auth__run__binding__json(run_json, metadata_json, instance_status, has_connection_version, connection_version, has_refresh_seq, refresh_seq, refresh_conn_version, repo_ref, initial_join_since, initial_join_watermark_json) {
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(run_json);
  const _bind = [];
  const val = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _tmp$2 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(metadata_json);
  const _bind$2 = [];
  const meta = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(val, "runId");
  let _tmp$3;
  if (_bind$3 === undefined) {
    _tmp$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(val, "id"), "");
  } else {
    const _Some = _bind$3;
    _tmp$3 = _Some;
  }
  const run_id = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(_tmp$3);
  const instance_id = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(val, "instanceId"), ""));
  const exec_key = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(meta, "executionKey"), ""));
  const channel_id = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(val, "channelId"), ""));
  const machine_id = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(meta, "machineId"), ""));
  const status = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(val, "status"), "");
  if (run_id.length === 0) {
    return _M0FP37xmatrix8hub__mbt12agent__ports31build__auth__run__binding__jsonN9make__errS5006("required", "run.runId is required");
  }
  if (instance_id.length === 0) {
    return _M0FP37xmatrix8hub__mbt12agent__ports31build__auth__run__binding__jsonN9make__errS5006("required", "run.instanceId is required");
  }
  if (exec_key.length === 0) {
    return _M0FP37xmatrix8hub__mbt12agent__ports31build__auth__run__binding__jsonN9make__errS5006("required", "run.metadata.executionKey is required");
  }
  if (channel_id.length === 0) {
    return _M0FP37xmatrix8hub__mbt12agent__ports31build__auth__run__binding__jsonN9make__errS5006("required", "run.channelId is required");
  }
  if (machine_id.length === 0) {
    return _M0FP37xmatrix8hub__mbt12agent__ports31build__auth__run__binding__jsonN9make__errS5006("required", "run.metadata.machineId is required");
  }
  if (!(status === "starting" || status === "running")) {
    return _M0FP37xmatrix8hub__mbt12agent__ports31build__auth__run__binding__jsonN9make__errS5006("client", "agent_run_not_live");
  }
  if (!_M0FP37xmatrix8hub__mbt12agent__ports32validate__live__instance__status(instance_status)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports31build__auth__run__binding__jsonN9make__errS5006("client", "agent_instance_not_live");
  }
  const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(val, "channelInstanceId");
  let channel_inst_id;
  if (_bind$4 === undefined) {
    channel_inst_id = "";
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    switch (_x.$tag) {
      case 4: {
        const _String = _x;
        const _s = _String._0;
        channel_inst_id = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(_s);
        break;
      }
      case 3: {
        const _Number = _x;
        const _n = _Number._0;
        channel_inst_id = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(_M0MPC13int3Int18to__string_2einner(_M0MPC16double6Double7to__int(_n), 10));
        break;
      }
      default: {
        channel_inst_id = "";
      }
    }
  }
  const _bind$5 = _M0FP37xmatrix8hub__mbt12agent__ports28json__get__trimmed__nonempty(meta, "cwd");
  let cwd;
  if (_bind$5 === undefined) {
    cwd = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports28json__get__trimmed__nonempty(meta, "canonicalCwd"), "");
  } else {
    const _Some = _bind$5;
    cwd = _Some;
  }
  const _bind$6 = [];
  const run_out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "runId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(run_id));
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "agentId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "executionKey", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(exec_key));
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "machineId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(machine_id));
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "hostId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(meta, "hostId"), "")));
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "status", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(status));
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "instanceStatus", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_status));
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(run_out, "connectionVersion", has_connection_version, connection_version);
  if (has_refresh_seq && (has_connection_version && refresh_conn_version === connection_version)) {
    _M0MPB3Map3setGsRPC14json4JsonE(run_out, "presenceSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(refresh_seq));
  }
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(run_out, "channelInstanceId", channel_inst_id);
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(run_out, "cwd", cwd);
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(run_out, "repository", repo_ref);
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(run_out, "initialJoinSince", initial_join_since);
  if (initial_join_watermark_json.length > 0) {
    const _bind$7 = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(initial_join_watermark_json);
    if (_bind$7 === undefined) {
    } else {
      const _Some = _bind$7;
      const _w = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(run_out, "initialJoinWatermark", _w);
    }
  }
  const _bind$7 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "ok", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(true));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "run", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(run_out));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports39build__history__observable__event__json(event_id, owner_user_id, agent_id, agent_name, channel_id, metadata_json, timestamp) {
  const _bind = [];
  const ev = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(ev, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(event_id));
  _M0MPB3Map3setGsRPC14json4JsonE(ev, "type", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("channel_history_replayed"));
  _M0MPB3Map3setGsRPC14json4JsonE(ev, "workspaceUserId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(owner_user_id));
  _M0MPB3Map3setGsRPC14json4JsonE(ev, "agentId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(agent_id));
  _M0MPB3Map3setGsRPC14json4JsonE(ev, "agentName", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(agent_name));
  _M0MPB3Map3setGsRPC14json4JsonE(ev, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(metadata_json);
  const _bind$2 = [];
  _M0MPB3Map3setGsRPC14json4JsonE(ev, "metadata", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(_M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined))));
  _M0MPB3Map3setGsRPC14json4JsonE(ev, "timestamp", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(timestamp));
  const _bind$3 = [];
  const body = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(body, "userId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(owner_user_id));
  _M0MPB3Map3setGsRPC14json4JsonE(body, "event", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(ev));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(body));
}
function _M0FP37xmatrix8hub__mbt12agent__ports46build__parameter__control__result__entry__json(channel_id, space_id, source_message_id, instance_id, notice_text) {
  const _bind = [];
  const note = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(note, "text", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(notice_text));
  _M0MPB3Map3setGsRPC14json4JsonE(note, "code", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("parameter_control"));
  const _bind$2 = [];
  const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(entry, "note", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(note));
  const _bind$3 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "spaceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(space_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "messageId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_M0FP37xmatrix8hub__mbt12agent__ports8trim__js(source_message_id)));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "key", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_M0FP37xmatrix8hub__mbt12agent__ports13truncate__str(`parameter-control:${instance_id}`, 120)));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "entry", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(entry));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports40build__withdraw__question__command__json(channel_id, card_message_id, instance_id, interrupted) {
  const _bind = [];
  const settlement = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(settlement, "state", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("cancelled"));
  if (interrupted) {
    _M0MPB3Map3setGsRPC14json4JsonE(settlement, "reason", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("interrupted"));
  }
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "messageId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(card_message_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "settlement", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(settlement));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "askedByInstanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports35build__unregister__transition__json(command_id, actor_user_id, at, space_id, channel_id, instance_id, expected_version, terminal) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "commandId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(command_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "actorUserId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(actor_user_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "at", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(at));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("instance_transition"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "spaceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(space_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "expectedVersion", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(expected_version));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("offline"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "terminal", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(terminal));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports29postgres__port__state__create() {
  const _bind = [];
  const _tmp = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const _tmp$2 = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$2, 0, 0), undefined);
  const _bind$3 = [];
  return new _M0TP37xmatrix8hub__mbt12agent__ports17PostgresPortState(_tmp, _tmp$2, _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$3, 0, 0), undefined));
}
function _M0FP37xmatrix8hub__mbt12agent__ports37postgres__port__state__check__resting(state, run_id, instance_id, resting, has_updated_at, updated_at) {
  const key = `${run_id}:${instance_id}`;
  const observed = `${resting ? "true:" : "false:"}${has_updated_at ? String(updated_at) : ""}`;
  const _bind = _M0MPB3Map3getGssE(state.resting_by_instance, key);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _prev = _Some;
    if (_prev === observed) {
      return false;
    }
  }
  _M0MPB3Map3setGssE(state.resting_by_instance, key, observed);
  return true;
}
function _M0FP37xmatrix8hub__mbt12agent__ports37postgres__port__state__clear__resting(state, run_id, instance_id) {
  _M0MPB3Map6removeGssE(state.resting_by_instance, `${run_id}:${instance_id}`);
}
function _M0FP37xmatrix8hub__mbt12agent__ports39postgres__port__state__forget__instance(state, instance_id, clear_stall_notice) {
  _M0MPB3Map6removeGssE(state.presentation_digests, instance_id);
  if (clear_stall_notice) {
    _M0MPB3Map6removeGssE(state.active_stall_notices, instance_id);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports41postgres__port__state__get__stall__notice(state, instance_id) {
  return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGssE(state.active_stall_notices, instance_id), "");
}
function _M0FP37xmatrix8hub__mbt12agent__ports41postgres__port__state__set__stall__notice(state, instance_id, notice_json) {
  _M0MPB3Map3setGssE(state.active_stall_notices, instance_id, notice_json);
}
function _M0FP37xmatrix8hub__mbt12agent__ports50postgres__port__state__plan__presentation__persist(state, input) {
  if (!input.atomicInstanceConnect) {
    return _M0FP37xmatrix8hub__mbt12agent__ports50postgres__port__state__plan__presentation__persistN6recordS5118;
  }
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(input.durableSnapshotJson);
  let snap;
  if (_bind === undefined) {
    const _bind$2 = [];
    snap = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    snap = _Some;
  }
  if (input.machineOffline) {
    _M0MPB3Map3setGsRPC14json4JsonE(snap, "offlineReason", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("machine_offline"));
  }
  if (input.parametersReported && !_M0MPB3Map8containsGsRPC14json4JsonE(snap, "parameters")) {
    _M0MPB3Map3setGsRPC14json4JsonE(snap, "parameters", _M0FP37xmatrix8hub__mbt12agent__ports9json__arr(new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
  }
  if (!input.hasCanonicalModels || !input.hasCanonicalModelsObservedAt) {
    if (input.catalogReported) {
      _M0MPB3Map3setGsRPC14json4JsonE(snap, "models", _M0FP37xmatrix8hub__mbt12agent__ports9json__arr(new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
    } else {
      _M0MPB3Map6removeGsRPC14json4JsonE(snap, "models");
    }
    _M0MPB3Map6removeGsRPC14json4JsonE(snap, "modelsObservedAt");
  }
  let live_status;
  const _p = input.status;
  if (_p === "online" || (_p === "busy" || _p === "idle")) {
    live_status = input.status;
  } else {
    live_status = "";
  }
  const snap_json_val = _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(snap);
  const digest = _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__arr(new _M0TPB5ArrayGRPC14json4JsonE([live_status.length > 0 ? _M0FP37xmatrix8hub__mbt12agent__ports9json__str(live_status) : _M0DTPC14json4Json4Null__, snap_json_val], 2)));
  const _bind$2 = _M0MPB3Map3getGssE(state.presentation_digests, input.instanceId);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _prev = _Some;
    if (_prev === digest) {
      return new _M0TP37xmatrix8hub__mbt12agent__ports26MbtPresentationPersistPlan(false, "", digest, live_status, false, "");
    }
  }
  const has_ordering = input.hasConnectionVersion && input.hasPresenceSequence;
  let ordering_json;
  if (has_ordering) {
    const _bind$3 = [];
    const ord = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(ord, "expectedVersion", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(input.connectionVersion));
    _M0MPB3Map3setGsRPC14json4JsonE(ord, "runId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.runId));
    _M0MPB3Map3setGsRPC14json4JsonE(ord, "presenceSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(input.presenceSequence));
    ordering_json = _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(ord));
  } else {
    ordering_json = "";
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports26MbtPresentationPersistPlan(true, _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(snap_json_val), digest, live_status, has_ordering, ordering_json);
}
function _M0FP37xmatrix8hub__mbt12agent__ports51postgres__port__state__commit__presentation__digest(state, instance_id, digest, recorded) {
  if (recorded) {
    _M0MPB3Map3setGssE(state.presentation_digests, instance_id, digest);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports41should__observe__quota__from__usage__json(has_usage, usage_json) {
  if (!has_usage || usage_json.length === 0) {
    return false;
  }
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(usage_json);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _m = _Some;
    return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(_m, "quotaSource"), "") === "provider_api";
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports36should__clear__active__stall__notice(prev_status, next_status, prev_issue_kind) {
  if (prev_status === "running") {
    let _tmp;
    const _p = "running";
    if (!(next_status === _p)) {
      const _p$2 = "stalled";
      _tmp = !(prev_issue_kind === _p$2);
    } else {
      _tmp = false;
    }
    return _tmp;
  } else {
    return false;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports35classify__transport__offline__error(is_circuit_open, is_control_error, error_code, error_retryable, attempt) {
  if (is_control_error && (!error_retryable && (error_code === "conflict" || (error_code === "not_found" || error_code === "space_not_found")))) {
    return "ignore_expected_fence";
  }
  const should_retry = is_circuit_open ? false : is_control_error ? error_retryable : true;
  return attempt === 0 && should_retry ? "retry" : "report";
}
function _M0FP37xmatrix8hub__mbt12agent__ports24validate__refresh__claim(has_conn_version, conn_version, session_instance_id, row_instance_id, has_row_version, row_version) {
  return has_conn_version && (row_instance_id === session_instance_id && (has_row_version && row_version === conn_version));
}
function _M0FP37xmatrix8hub__mbt12agent__ports31should__claim__connect__version(has_connect_msg, atomic_connect, instance_status, run_status, instance_id) {
  return has_connect_msg && ((atomic_connect || instance_status === "offline") && ((run_status === "starting" || run_status === "running") && _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(instance_id).length > 0));
}
function _M0FP37xmatrix8hub__mbt12agent__ports36classify__connect__transition__error(is_control_error, error_code, error_status) {
  if (is_control_error) {
    if (error_code === "agent_run_not_live") {
      return _M0FP37xmatrix8hub__mbt12agent__ports36classify__connect__transition__errorN6recordS5164;
    }
    if (error_code === "agent_instance_not_live") {
      return _M0FP37xmatrix8hub__mbt12agent__ports36classify__connect__transition__errorN6recordS5165;
    }
    let _tmp;
    if (error_status >= 400) {
      let _tmp$2;
      if (error_status < 500) {
        const _p = "conflict";
        _tmp$2 = !(error_code === _p);
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      return _M0FP37xmatrix8hub__mbt12agent__ports36classify__connect__transition__errorN6recordS5166;
    }
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports36classify__connect__transition__errorN6recordS5167;
}
function _M0FP37xmatrix8hub__mbt12agent__ports34evaluate__connect__error__recovery(recovered_status, recovered_instance_id, orig_instance_id, recovered_instance_status, has_recovered_version, recovered_version, atomic_connect, expected_version) {
  let _tmp;
  const _p = "starting";
  if (!(recovered_status === _p)) {
    const _p$2 = "running";
    _tmp = !(recovered_status === _p$2);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix8hub__mbt12agent__ports34evaluate__connect__error__recoveryN6recordS5171;
  }
  const min_version = atomic_connect ? expected_version + 1 | 0 : 1;
  return recovered_instance_id === orig_instance_id && ((recovered_instance_status === "online" || (recovered_instance_status === "busy" || recovered_instance_status === "idle")) && (has_recovered_version && recovered_version >= min_version)) ? new _M0TP37xmatrix8hub__mbt12agent__ports26MbtConnectRecoveryDecision("recover", "", recovered_instance_status, recovered_version, atomic_connect) : _M0FP37xmatrix8hub__mbt12agent__ports34evaluate__connect__error__recoveryN6recordS5172;
}
function _M0FP37xmatrix8hub__mbt12agent__ports29build__connected__agent__json(input) {
  const channel_inst_id = input.channelInstanceId.length > 0 ? input.channelInstanceId : "1";
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(input.runContextJson);
  let meta;
  if (_bind === undefined) {
    const _bind$2 = [];
    meta = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    meta = _Some;
  }
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "runId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.runId));
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "executionKey", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.executionKey));
  const _bind$2 = [];
  const inst = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(inst, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.instanceId));
  _M0MPB3Map3setGsRPC14json4JsonE(inst, "channelInstanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_inst_id));
  _M0MPB3Map3setGsRPC14json4JsonE(inst, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.channelId));
  _M0MPB3Map3setGsRPC14json4JsonE(inst, "label", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(`${input.agentName.length > 0 ? input.agentName : "agent"}:${channel_inst_id}`));
  _M0MPB3Map3setGsRPC14json4JsonE(inst, "connectedAt", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.nowIso));
  _M0MPB3Map3setGsRPC14json4JsonE(inst, "lastSeenAt", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.nowIso));
  _M0MPB3Map3setGsRPC14json4JsonE(inst, "status", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.instanceStatus));
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(inst, "machineId", input.machineId);
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(inst, "hostId", input.hostId);
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(inst, "cwd", input.cwd);
  if (input.presentationJson.length > 0) {
    const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(input.presentationJson);
    if (_bind$3 === undefined) {
    } else {
      const _Some = _bind$3;
      const _pm = _Some;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_pm);
      while (true) {
        const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$4 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$4;
          const _x = _Some$2;
          const _k = _x._0;
          const _v = _x._1;
          _M0MPB3Map3setGsRPC14json4JsonE(inst, _k, _v);
          continue;
        }
      }
    }
  }
  const _bind$3 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.agentId));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.instanceId));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelInstanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_inst_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "userId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.ownerUserId));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "name", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.agentName));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "type", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.runtimeKind));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "lifetime", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("short"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "email", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.email));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "metadata", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(meta));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "connectedAt", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.nowIso));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "lastSeenAt", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.nowIso));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.instanceStatus));
  if (input.summaryPresentationJson.length > 0) {
    const _bind$4 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(input.summaryPresentationJson);
    if (_bind$4 === undefined) {
    } else {
      const _Some = _bind$4;
      const _sm = _Some;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_sm);
      while (true) {
        const _bind$5 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$5 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$5;
          const _x = _Some$2;
          const _k = _x._0;
          const _v = _x._1;
          _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _v);
          continue;
        }
      }
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "instances", _M0FP37xmatrix8hub__mbt12agent__ports9json__arr(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(inst)], 1)));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports24validate__bound__channel(has_channel_id, msg_channel_id, bound_channel_id) {
  return !has_channel_id || msg_channel_id === bound_channel_id;
}
function _M0FP37xmatrix8hub__mbt12agent__ports39validate__agent__append__envelope__keys(keys) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < keys.length) {
      if (!_M0FP37xmatrix8hub__mbt12agent__ports20fixed__str__contains(_M0FP37xmatrix8hub__mbt12agent__ports28agent__append__allowed__keys, i >>> 0 < keys.length ? keys[i] : $oob())) {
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
function _M0FP37xmatrix8hub__mbt12agent__ports37validate__channel__activity__envelope(input) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < input.keys.length) {
      const _tmp$2 = input.keys;
      if (!_M0FP37xmatrix8hub__mbt12agent__ports20fixed__str__contains(_M0FP37xmatrix8hub__mbt12agent__ports23activity__allowed__keys, i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob())) {
        return _M0FP37xmatrix8hub__mbt12agent__ports37validate__channel__activity__envelopeN6recordS5218;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let after_id;
  if (input.hasAfter) {
    const t = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(input.afterRaw);
    if (t.length === 0 || (t.length > 160 || _M0FP37xmatrix8hub__mbt12agent__ports20str__has__whitespace(t))) {
      return _M0FP37xmatrix8hub__mbt12agent__ports37validate__channel__activity__envelopeN6recordS5219;
    }
    after_id = t;
  } else {
    after_id = "";
  }
  let under_id;
  if (input.hasUnder) {
    const t = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(input.underRaw);
    if (t.length === 0 || (t.length > 160 || _M0FP37xmatrix8hub__mbt12agent__ports20str__has__whitespace(t))) {
      return _M0FP37xmatrix8hub__mbt12agent__ports37validate__channel__activity__envelopeN6recordS5220;
    }
    under_id = t;
  } else {
    under_id = "";
  }
  if (input.hasAfter && input.hasUnder) {
    return _M0FP37xmatrix8hub__mbt12agent__ports37validate__channel__activity__envelopeN6recordS5221;
  }
  let msg_id;
  if (input.hasMessageId) {
    if (!_M0FP37xmatrix8hub__mbt12agent__ports32is__valid__activity__message__id(input.messageIdRaw)) {
      return _M0FP37xmatrix8hub__mbt12agent__ports37validate__channel__activity__envelopeN6recordS5222;
    }
    msg_id = input.messageIdRaw;
  } else {
    msg_id = "";
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports25MbtActivityEnvelopeResult(true, "", "", after_id, under_id, msg_id);
}
function _M0FP37xmatrix8hub__mbt12agent__ports25plan__activity__placement(activity_kind, explicit_after, explicit_under, has_active_channel, active_channel_id, msg_channel_id, active_message_id) {
  const inferred_after = (activity_kind === "work" || activity_kind === "pull_request") && (explicit_after.length === 0 && (explicit_under.length === 0 && (!has_active_channel || active_channel_id === msg_channel_id))) ? active_message_id : "";
  const effective_after = explicit_after.length > 0 ? explicit_after : inferred_after;
  const pr_anchor_under = explicit_under.length > 0 ? explicit_under : effective_after;
  return new _M0TP37xmatrix8hub__mbt12agent__ports24MbtActivityPlacementPlan(inferred_after, effective_after, pr_anchor_under);
}
function _M0FP37xmatrix8hub__mbt12agent__ports32validate__withdraw__question__id(card_request_id) {
  return _M0FP37xmatrix8hub__mbt12agent__ports28is__valid__card__request__id(card_request_id);
}
function _M0FP37xmatrix8hub__mbt12agent__ports32validate__settle__queued__switch(switch_request_id, kind, selected) {
  return _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(switch_request_id).length > 0 && ((kind === "model" || kind === "effort") && _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(selected).length > 0);
}
function _M0FP37xmatrix8hub__mbt12agent__ports35validate__parameter__control__input(msg_channel_id, bound_channel_id, source_message_id) {
  return msg_channel_id === bound_channel_id && (_M0FP37xmatrix8hub__mbt12agent__ports8trim__js(source_message_id).length > 0 && source_message_id.length <= 300);
}
function _M0FP37xmatrix8hub__mbt12agent__ports27validate__inbox__ack__input(msg_channel_id, bound_channel_id, instance_id, inbox_id_raw) {
  const trimmed = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(inbox_id_raw);
  if (!(msg_channel_id === bound_channel_id) || (trimmed.length === 0 || trimmed.length > 300)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports27validate__inbox__ack__inputN6recordS5248;
  }
  const req_id = _M0FP37xmatrix8hub__mbt12agent__ports13truncate__str(`agent-inbox-ack:${instance_id}:${trimmed}`, 200);
  return new _M0TP37xmatrix8hub__mbt12agent__ports21MbtInboxAckValidation(true, trimmed, req_id);
}
function _M0FP37xmatrix8hub__mbt12agent__ports24plan__usage__limit__hold(billing_refusal, scoped_billing_refusal, has_explicit_scope, explicit_scope, has_quota_scope_reason, quota_scope_reason, inferred_scope, has_resets_at, resets_at) {
  const scoped = billing_refusal && scoped_billing_refusal;
  const scope = has_explicit_scope ? _M0FP37xmatrix8hub__mbt12agent__ports13truncate__str(explicit_scope, 64) : scoped && inferred_scope.length > 0 ? _M0FP37xmatrix8hub__mbt12agent__ports13truncate__str(inferred_scope, 64) : "";
  const reason = has_quota_scope_reason ? _M0FP37xmatrix8hub__mbt12agent__ports13truncate__str(quota_scope_reason, 64) : "";
  const resets = has_resets_at ? _M0FP37xmatrix8hub__mbt12agent__ports13truncate__str(resets_at, 64) : "";
  return new _M0TP37xmatrix8hub__mbt12agent__ports21MbtUsageLimitHoldPlan(has_resets_at, resets, scope.length > 0, scope, reason.length > 0, reason, billing_refusal, scoped);
}
function _M0FP37xmatrix8hub__mbt12agent__ports33plan__turn__failure__post__commit(usage_limited, used_up, has_target, holds_norn) {
  if (!usage_limited) {
    return "none";
  }
  if (used_up === "scope" || used_up === "unresolved") {
    return "offer_retry";
  }
  return has_target && !holds_norn ? "handoff" : "none";
}
function _M0FP37xmatrix8hub__mbt12agent__ports37should__check__repeat__before__append(usage_limited, used_up) {
  return !usage_limited || (used_up === "scope" || used_up === "unresolved");
}
function _M0FP37xmatrix8hub__mbt12agent__ports34format__parameter__control__notice(input) {
  const who = _M0FP37xmatrix8hub__mbt12agent__ports26sanitize__parameter__label(input.label);
  const parameter = _M0FP37xmatrix8hub__mbt12agent__ports29replace__at__signs__fullwidth(input.parameter);
  const named = parameter.length > 0 ? `\`${parameter}\`` : "a parameter";
  const err_text = _M0FP37xmatrix8hub__mbt12agent__ports29replace__at__signs__fullwidth(input.error);
  if (err_text.length > 0) {
    const verb = input.action === "query" ? "read" : "change";
    return `Could not ${verb} ${named} for ${who}: ${err_text}`;
  }
  const raw_current = _M0FP37xmatrix8hub__mbt12agent__ports29replace__at__signs__fullwidth(input.current);
  const current = raw_current.length > 0 ? raw_current : "not reported";
  const pending = _M0FP37xmatrix8hub__mbt12agent__ports29replace__at__signs__fullwidth(input.pending);
  const filtered_choices = new _M0TPB5ArrayGsE([], 0);
  const max_choices = input.choices.length > 25 ? 25 : input.choices.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < max_choices) {
      const _tmp$2 = input.choices;
      const c = _M0FP37xmatrix8hub__mbt12agent__ports29replace__at__signs__fullwidth(i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob());
      if (c.length > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(filtered_choices, c);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const raw_notice = _M0FP37xmatrix8hub__mbt12agent__ports29replace__at__signs__fullwidth(input.notice);
  const provider_note = raw_notice.length > 0 ? ` (${raw_notice})` : "";
  if (input.action === "query") {
    const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    buf.val = `${buf.val}${who}`;
    const _p = " ";
    buf.val = `${buf.val}${_p}`;
    buf.val = `${buf.val}${named}`;
    const _p$2 = ": `";
    buf.val = `${buf.val}${_p$2}`;
    buf.val = `${buf.val}${current}`;
    const _p$3 = "`";
    buf.val = `${buf.val}${_p$3}`;
    buf.val = `${buf.val}${provider_note}`;
    const _p$4 = ".";
    buf.val = `${buf.val}${_p$4}`;
    if (pending.length > 0) {
      const _p$5 = " Pending selection: `";
      buf.val = `${buf.val}${_p$5}`;
      buf.val = `${buf.val}${pending}`;
      const _p$6 = "`.";
      buf.val = `${buf.val}${_p$6}`;
    }
    if (filtered_choices.len > 0) {
      const _p$5 = " Choices: ";
      buf.val = `${buf.val}${_p$5}`;
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < filtered_choices.len) {
          if (i > 0) {
            const _p$6 = ", ";
            buf.val = `${buf.val}${_p$6}`;
          }
          if (i < 0 || i >= filtered_choices.len) {
            $panic();
          }
          const _p$6 = filtered_choices.buf[i];
          buf.val = `${buf.val}${_p$6}`;
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _p$6 = ".";
      buf.val = `${buf.val}${_p$6}`;
    }
    return buf.val;
  }
  if (pending.length > 0) {
    return `Selected ${named} to \`${pending}\` for ${who}; awaiting provider confirmation (current: \`${current}\`)${provider_note}.`;
  }
  if (raw_current.length === 0) {
    return `The provider has not reported ${named} for ${who}${provider_note}.`;
  }
  return `Set ${named} to \`${current}\` for ${who}${provider_note}.`;
}
function _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__obj(obs) {
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(obs, "entryCount");
  let entry_count;
  if (_bind.$tag === 1) {
    const _Some = _bind;
    const _n = _Some._0;
    if (_M0FP37xmatrix8hub__mbt12agent__ports25is__safe__integer__double(_n)) {
      entry_count = _M0MPC16double6Double7to__int(_n);
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
    }
  } else {
    return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(obs, "afterSequence");
  let after_seq;
  if (_bind$2.$tag === 1) {
    const _Some = _bind$2;
    const _n = _Some._0;
    if (_M0FP37xmatrix8hub__mbt12agent__ports25is__safe__integer__double(_n)) {
      after_seq = _M0MPC16double6Double7to__int(_n);
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
    }
  } else {
    return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(obs, "cursorSequence");
  let cursor_seq;
  if (_bind$3.$tag === 1) {
    const _Some = _bind$3;
    const _n = _Some._0;
    if (_M0FP37xmatrix8hub__mbt12agent__ports25is__safe__integer__double(_n)) {
      cursor_seq = _M0MPC16double6Double7to__int(_n);
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
    }
  } else {
    return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(obs, "effectiveAfterSequence");
  let eff_after;
  if (_bind$4.$tag === 1) {
    const _Some = _bind$4;
    const _n = _Some._0;
    if (_M0FP37xmatrix8hub__mbt12agent__ports25is__safe__integer__double(_n)) {
      eff_after = _M0MPC16double6Double7to__int(_n);
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
    }
  } else {
    return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
  }
  const _bind$5 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(obs, "replayedSequence");
  let replayed_seq;
  if (_bind$5.$tag === 1) {
    const _Some = _bind$5;
    const _n = _Some._0;
    if (_M0FP37xmatrix8hub__mbt12agent__ports25is__safe__integer__double(_n)) {
      replayed_seq = _M0MPC16double6Double7to__int(_n);
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
    }
  } else {
    return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
  }
  const _bind$6 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(obs, "tailSequence");
  let tail_seq;
  if (_bind$6.$tag === 1) {
    const _Some = _bind$6;
    const _n = _Some._0;
    if (_M0FP37xmatrix8hub__mbt12agent__ports25is__safe__integer__double(_n)) {
      tail_seq = _M0MPC16double6Double7to__int(_n);
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
    }
  } else {
    return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
  }
  const _bind$7 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(obs, "limit");
  let limit;
  if (_bind$7.$tag === 1) {
    const _Some = _bind$7;
    const _n = _Some._0;
    if (_M0FP37xmatrix8hub__mbt12agent__ports25is__safe__integer__double(_n)) {
      limit = _M0MPC16double6Double7to__int(_n);
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
    }
  } else {
    return _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__objN7invalidS5293;
  }
  const mode = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obs, "mode"), "afterSequence");
  const truncated = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt12agent__ports15json__get__bool(obs, "truncated"), false);
  return new _M0TP37xmatrix8hub__mbt12agent__ports29MbtHistoryObservabilityParsed(true, mode, limit, entry_count, after_seq, cursor_seq, eff_after, replayed_seq, tail_seq, truncated);
}
function _M0FP37xmatrix8hub__mbt12agent__ports36build__after__sequence__metric__json(obs) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "mode", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("afterSequence"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "limit", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(obs.limit));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "entryCount", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(obs.entryCount));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "afterSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(obs.afterSequence));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "cursorSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(obs.cursorSequence));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "effectiveAfterSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(obs.effectiveAfterSequence));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "replayedSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(obs.replayedSequence));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "tailSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(obs.tailSequence));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "truncated", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(obs.truncated));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports32plan__join__birth__metrics__json(has_after_sequence, history_limit, observability_json) {
  if (has_after_sequence) {
    return [];
  }
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const birth = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(birth, "mode", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("join_birth"));
  _M0MPB3Map3setGsRPC14json4JsonE(birth, "limit", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(history_limit));
  _M0MPB3Map3setGsRPC14json4JsonE(birth, "entryCount", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(0));
  _M0MPB3Map3setGsRPC14json4JsonE(birth, "cursorSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(0));
  _M0MPB3Map3setGsRPC14json4JsonE(birth, "tailSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(0));
  _M0MPB3Map3setGsRPC14json4JsonE(birth, "truncated", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(false));
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(birth)));
  if (observability_json.length > 0) {
    const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(observability_json);
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _m = _Some;
      const parsed = _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__obj(_m);
      if (parsed.valid && parsed.entryCount > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, _M0FP37xmatrix8hub__mbt12agent__ports36build__after__sequence__metric__json(parsed));
      }
    }
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(out);
}
function _M0FP37xmatrix8hub__mbt12agent__ports26plan__replay__metric__json(history_limit, after_sequence, observability_json, replayed_count, max_replayed_seq) {
  if (observability_json.length > 0) {
    const _bind = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(observability_json);
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _m = _Some;
      const parsed = _M0FP37xmatrix8hub__mbt12agent__ports34parse__history__observability__obj(_m);
      if (parsed.valid) {
        return _M0FP37xmatrix8hub__mbt12agent__ports36build__after__sequence__metric__json(parsed);
      }
    }
  }
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "mode", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("afterSequence"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "limit", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(history_limit));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "entryCount", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(replayed_count));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "afterSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(after_sequence));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "cursorSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(after_sequence));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "replayedSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(max_replayed_seq));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "tailSequence", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(max_replayed_seq));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "truncated", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(false));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports21live__watches__create() {
  const _bind = [];
  return new _M0TP37xmatrix8hub__mbt12agent__ports17LiveWatchesEngine(_M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchEE(_bind, 0, 0), undefined));
}
function _M0FP37xmatrix8hub__mbt12agent__ports30is__known__live__output__state(state) {
  return state === "thinking" || (state === "tool" || (state === "writing" || state === "idle"));
}
function _M0FP37xmatrix8hub__mbt12agent__ports33is__bounded__multiline__diff__str(value, max_chars) {
  if (_M0FP37xmatrix8hub__mbt12agent__ports8trim__js(value).length === 0) {
    return false;
  }
  if (_M0FP37xmatrix8hub__mbt12agent__ports27unicode__code__point__count(value) > max_chars) {
    return false;
  }
  const len = value.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const cu = i >>> 0 < value.length ? value.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix8hub__mbt12agent__ports17is__control__char(cu) && (cu !== 9 && cu !== 10)) {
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
function _M0FP37xmatrix8hub__mbt12agent__ports24prune__channel__watchers(engine, channel_id, now_ms) {
  const _bind = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(engine.channels, channel_id);
  if (_bind === undefined) {
    return new _M0TPB5ArrayGsE([], 0);
  } else {
    const _Some = _bind;
    const _held = _Some;
    const expired = new _M0TPB5ArrayGsE([], 0);
    const active = new _M0TPB5ArrayGsE([], 0);
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_held.watchers);
    while (true) {
      const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$2;
        const _x = _Some$2;
        const _user_id = _x._0;
        const _watcher = _x._1;
        if (_watcher.expires_at <= now_ms) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(expired, _user_id);
        } else {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(active, _user_id);
        }
        continue;
      }
    }
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < expired.len) {
        const _tmp$2 = _held.watchers;
        if (i < 0 || i >= expired.len) {
          $panic();
        }
        _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(_tmp$2, expired.buf[i]);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _p = _held.watchers;
    if (_p.size === 0) {
      _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(engine.channels, channel_id);
    }
    return active;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports24forget__expired__watches(engine, now_ms) {
  const channel_ids = new _M0TPB5ArrayGsE([], 0);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(engine.channels);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _channel_id = _x._0;
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(channel_ids, _channel_id);
      continue;
    }
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < channel_ids.len) {
      if (i < 0 || i >= channel_ids.len) {
        $panic();
      }
      _M0FP37xmatrix8hub__mbt12agent__ports24prune__channel__watchers(engine, channel_ids.buf[i], now_ms);
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports32serialize__watches__for__storage(engine, now_ms) {
  _M0FP37xmatrix8hub__mbt12agent__ports24forget__expired__watches(engine, now_ms);
  const entries = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(engine.channels);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _channel_id = _x._0;
      const _held = _x._1;
      const watchers = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(_held.watchers);
      while (true) {
        const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
        if (_bind$2 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$2;
          const _x$2 = _Some$2;
          const _user_id = _x$2._0;
          const _watcher = _x$2._1;
          if (_watcher.expires_at <= now_ms) {
            continue;
          }
          const tuple = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt12agent__ports9json__str(_user_id), _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_watcher.expires_at)], 2);
          if (_watcher.has_can_write) {
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(tuple, _watcher.has_auth_at ? _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_watcher.auth_at) : _M0DTPC14json4Json4Null__);
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(tuple, _M0FP37xmatrix8hub__mbt12agent__ports9json__int(_watcher.has_local_only && _watcher.local_only ? 1 : 0));
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(tuple, _M0FP37xmatrix8hub__mbt12agent__ports9json__int(_watcher.can_write ? 1 : 0));
          } else {
            if (_watcher.has_local_only && _watcher.local_only) {
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(tuple, _watcher.has_auth_at ? _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_watcher.auth_at) : _M0DTPC14json4Json4Null__);
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(tuple, _M0FP37xmatrix8hub__mbt12agent__ports9json__int(1));
            } else {
              if (_watcher.has_auth_at) {
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(tuple, _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_watcher.auth_at));
              }
            }
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(watchers, _M0FP37xmatrix8hub__mbt12agent__ports9json__arr(tuple));
          continue;
        }
      }
      if (watchers.len > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(entries, _M0FP37xmatrix8hub__mbt12agent__ports9json__arr(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt12agent__ports9json__str(_channel_id), _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_held.space_id), _M0FP37xmatrix8hub__mbt12agent__ports9json__arr(watchers)], 3)));
      }
      continue;
    }
  }
  return entries.len > 0 ? { _0: false, _1: _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__arr(entries)) } : _M0FP37xmatrix8hub__mbt12agent__ports32serialize__watches__for__storageN5tupleS5385;
}
function _M0FP37xmatrix8hub__mbt12agent__ports28live__watches__hydrate__json(engine, stored_json, now_ms) {
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__arr(stored_json);
  let entries;
  if (_bind === undefined) {
    return 0;
  } else {
    const _Some = _bind;
    entries = _Some;
  }
  let hydrated_channels = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.len) {
      _L: {
        if (i < 0 || i >= entries.len) {
          $panic();
        }
        const _bind$2 = entries.buf[i];
        let entry;
        if (_bind$2.$tag === 5) {
          const _Array = _bind$2;
          entry = _Array._0;
        } else {
          break _L;
        }
        if (entry.len < 3) {
          break _L;
        }
        if (0 >= entry.len) {
          $panic();
        }
        const _bind$3 = entry.buf[0];
        let channel_id;
        if (_bind$3.$tag === 4) {
          const _String = _bind$3;
          channel_id = _String._0;
        } else {
          break _L;
        }
        if (1 >= entry.len) {
          $panic();
        }
        const _bind$4 = entry.buf[1];
        let space_id;
        if (_bind$4.$tag === 4) {
          const _String = _bind$4;
          space_id = _String._0;
        } else {
          break _L;
        }
        if (2 >= entry.len) {
          $panic();
        }
        const _bind$5 = entry.buf[2];
        let raw_watchers;
        if (_bind$5.$tag === 5) {
          const _Array = _bind$5;
          raw_watchers = _Array._0;
        } else {
          break _L;
        }
        if (!_M0FP37xmatrix8hub__mbt12agent__ports18bounded__text__str(channel_id, 180) || !_M0FP37xmatrix8hub__mbt12agent__ports18bounded__text__str(space_id, 200)) {
          break _L;
        }
        let _tmp$2;
        if (!_M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(engine.channels, channel_id)) {
          const _p = engine.channels;
          _tmp$2 = _p.size >= 256;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          break;
        }
        const _bind$6 = [];
        const watchers = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordEE(_bind$6, 0, 0), undefined);
        let _tmp$3 = 0;
        while (true) {
          const j = _tmp$3;
          if (j < raw_watchers.len) {
            _L$2: {
              if (j < 0 || j >= raw_watchers.len) {
                $panic();
              }
              const _bind$7 = raw_watchers.buf[j];
              let raw;
              if (_bind$7.$tag === 5) {
                const _Array = _bind$7;
                raw = _Array._0;
              } else {
                break _L$2;
              }
              if (raw.len < 2) {
                break _L$2;
              }
              if (0 >= raw.len) {
                $panic();
              }
              const _bind$8 = raw.buf[0];
              let user_id;
              if (_bind$8.$tag === 4) {
                const _String = _bind$8;
                user_id = _String._0;
              } else {
                break _L$2;
              }
              if (1 >= raw.len) {
                $panic();
              }
              const _bind$9 = raw.buf[1];
              let expires_at;
              if (_bind$9.$tag === 3) {
                const _Number = _bind$9;
                expires_at = _Number._0;
              } else {
                break _L$2;
              }
              if (!_M0FP37xmatrix8hub__mbt12agent__ports18bounded__text__str(user_id, 200) || (!_M0FP37xmatrix8hub__mbt12agent__ports18is__finite__double(expires_at) || expires_at <= now_ms)) {
                break _L$2;
              }
              if (watchers.size >= 64) {
                break;
              }
              let has_auth_at = false;
              let auth_at = 0;
              if (raw.len >= 3) {
                if (2 >= raw.len) {
                  $panic();
                }
                const _bind$10 = raw.buf[2];
                if (_bind$10.$tag === 3) {
                  const _Number = _bind$10;
                  const _n = _Number._0;
                  if (_M0FP37xmatrix8hub__mbt12agent__ports18is__finite__double(_n)) {
                    has_auth_at = true;
                    auth_at = _n;
                  }
                }
              }
              let has_local_only = false;
              let local_only = false;
              if (raw.len >= 4) {
                if (3 >= raw.len) {
                  $panic();
                }
                const _bind$10 = raw.buf[3];
                if (_bind$10.$tag === 3) {
                  const _Number = _bind$10;
                  const _n = _Number._0;
                  if (_n === 1) {
                    has_local_only = true;
                    local_only = true;
                  }
                }
              }
              let has_can_write = false;
              let can_write = false;
              if (raw.len >= 5) {
                if (4 >= raw.len) {
                  $panic();
                }
                const _bind$10 = raw.buf[4];
                if (_bind$10.$tag === 3) {
                  const _Number = _bind$10;
                  const _n = _Number._0;
                  if (_n === 1) {
                    has_can_write = true;
                    can_write = true;
                  } else {
                    if (_n === 0) {
                      has_can_write = true;
                      can_write = false;
                    }
                  }
                }
              }
              _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(watchers, user_id, new _M0TP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecord(expires_at, has_auth_at, auth_at, has_local_only, local_only, has_can_write, can_write));
              break _L$2;
            }
            _tmp$3 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (watchers.size > 0) {
          _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(engine.channels, channel_id, new _M0TP37xmatrix8hub__mbt12agent__ports16HeldChannelWatch(space_id, watchers));
          hydrated_channels = hydrated_channels + 1 | 0;
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return hydrated_channels;
}
function _M0FP37xmatrix8hub__mbt12agent__ports20live__watches__grant(engine, input) {
  let held_opt = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(engine.channels, input.channelId);
  const _bind = held_opt;
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _existing = _Some;
    const _p = _existing.space_id;
    const _p$2 = input.spaceId;
    if (!(_p === _p$2)) {
      held_opt = undefined;
    }
  }
  const _bind$2 = held_opt;
  let held;
  if (_bind$2 === undefined) {
    let _tmp;
    if (!_M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(engine.channels, input.channelId)) {
      const _p = engine.channels;
      _tmp = _p.size >= 256;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      _M0FP37xmatrix8hub__mbt12agent__ports24forget__expired__watches(engine, input.nowMs);
      const _p = engine.channels;
      if (_p.size >= 256) {
        return _M0FP37xmatrix8hub__mbt12agent__ports20live__watches__grantN6recordS5456;
      }
    }
    const _tmp$2 = input.spaceId;
    const _bind$3 = [];
    const created = new _M0TP37xmatrix8hub__mbt12agent__ports16HeldChannelWatch(_tmp$2, _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordEE(_bind$3, 0, 0), undefined));
    _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(engine.channels, input.channelId, created);
    held = created;
  } else {
    const _Some = _bind$2;
    held = _Some;
  }
  let _tmp;
  if (!_M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(held.watchers, input.userId)) {
    const _p = held.watchers;
    _tmp = _p.size >= 64;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    _M0FP37xmatrix8hub__mbt12agent__ports24prune__channel__watchers(engine, input.channelId, input.nowMs);
    const _p = held.watchers;
    if (_p.size >= 64) {
      return _M0FP37xmatrix8hub__mbt12agent__ports20live__watches__grantN6recordS5457;
    }
    _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(engine.channels, input.channelId, held);
  }
  const prev = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(held.watchers, input.userId);
  let has_auth_at;
  let auth_at;
  _L: {
    if (input.hasAuthAt) {
      has_auth_at = true;
      auth_at = input.authAt;
      break _L;
    } else {
      if (prev === undefined) {
        has_auth_at = false;
        auth_at = 0;
        break _L;
      } else {
        const _Some = prev;
        const _p = _Some;
        has_auth_at = _p.has_auth_at;
        auth_at = _p.auth_at;
        break _L;
      }
    }
  }
  let has_local_only;
  let local_only;
  _L$2: {
    if (input.hasLocalOnly) {
      has_local_only = true;
      local_only = input.localOnly;
      break _L$2;
    } else {
      if (prev === undefined) {
        has_local_only = false;
        local_only = false;
        break _L$2;
      } else {
        const _Some = prev;
        const _p = _Some;
        has_local_only = _p.has_local_only;
        local_only = _p.local_only;
        break _L$2;
      }
    }
  }
  let has_can_write;
  let can_write;
  _L$3: {
    if (input.hasCanWrite) {
      has_can_write = true;
      can_write = input.canWrite;
      break _L$3;
    } else {
      if (prev === undefined) {
        has_can_write = false;
        can_write = false;
        break _L$3;
      } else {
        const _Some = prev;
        const _p = _Some;
        has_can_write = _p.has_can_write;
        can_write = _p.can_write;
        break _L$3;
      }
    }
  }
  _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(held.watchers, input.userId, new _M0TP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecord(input.nowMs + input.watchTtlMs, has_auth_at, auth_at, has_local_only, local_only, has_can_write, can_write));
  const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports32serialize__watches__for__storage(engine, input.nowMs);
  const _should_delete = _bind$3._0;
  const _entries_json = _bind$3._1;
  return new _M0TP37xmatrix8hub__mbt12agent__ports19MbtWatchGrantEffect(true, true, _should_delete, _entries_json);
}
function _M0FP37xmatrix8hub__mbt12agent__ports18live__watches__has(engine, channel_id, user_id, now_ms) {
  const _bind = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(engine.channels, channel_id);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _held = _Some;
    const _bind$2 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(_held.watchers, user_id);
    if (_bind$2 === undefined) {
      return false;
    } else {
      const _Some$2 = _bind$2;
      const _w = _Some$2;
      return _w.expires_at > now_ms;
    }
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports25live__watches__can__write(engine, channel_id, user_id, now_ms) {
  const _bind = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(engine.channels, channel_id);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _held = _Some;
    const _bind$2 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(_held.watchers, user_id);
    if (_bind$2 === undefined) {
      return false;
    } else {
      const _Some$2 = _bind$2;
      const _w = _Some$2;
      return _w.expires_at > now_ms && (_w.has_can_write && _w.can_write);
    }
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports34live__watches__can__renew__locally(engine, channel_id, user_id, now_ms) {
  const _bind = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(engine.channels, channel_id);
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports34live__watches__can__renew__locallyN6recordS5508;
  } else {
    const _Some = _bind;
    const _held = _Some;
    const _bind$2 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports17HeldWatcherRecordE(_held.watchers, user_id);
    if (_bind$2 === undefined) {
      return _M0FP37xmatrix8hub__mbt12agent__ports34live__watches__can__renew__locallyN6recordS5509;
    } else {
      const _Some$2 = _bind$2;
      const _w = _Some$2;
      return _w.expires_at <= now_ms || (!_w.has_local_only || (!_w.local_only || (!_w.has_auth_at || now_ms - _w.auth_at >= 300000))) ? _M0FP37xmatrix8hub__mbt12agent__ports34live__watches__can__renew__locallyN6recordS5510 : new _M0TP37xmatrix8hub__mbt12agent__ports21MbtLocalRenewalResult(true, _held.space_id, _w.auth_at);
    }
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports23live__watches__watchers(engine, channel_id, now_ms) {
  return _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(_M0FP37xmatrix8hub__mbt12agent__ports24prune__channel__watchers(engine, channel_id, now_ms));
}
function _M0FP37xmatrix8hub__mbt12agent__ports28live__watches__remaining__ms(engine, channel_id, now_ms) {
  const _bind = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(engine.channels, channel_id);
  if (_bind === undefined) {
    return 0;
  } else {
    const _Some = _bind;
    const _held = _Some;
    let latest = 0;
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_held.watchers);
    while (true) {
      const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$2;
        const _x = _Some$2;
        const _w = _x._1;
        if (_w.expires_at > latest) {
          latest = _w.expires_at;
        }
        continue;
      }
    }
    const rem = latest - now_ms;
    return rem > 0 ? rem : 0;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports28live__watches__forget__space(engine, space_id, now_ms) {
  const to_remove = new _M0TPB5ArrayGsE([], 0);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(engine.channels);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _channel_id = _x._0;
      const _held = _x._1;
      if (_held.space_id === space_id) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(to_remove, _channel_id);
      }
      continue;
    }
  }
  if (to_remove.len === 0) {
    return _M0FP37xmatrix8hub__mbt12agent__ports28live__watches__forget__spaceN6recordS5538;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < to_remove.len) {
      const _tmp$2 = engine.channels;
      if (i < 0 || i >= to_remove.len) {
        $panic();
      }
      _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports16HeldChannelWatchE(_tmp$2, to_remove.buf[i]);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports32serialize__watches__for__storage(engine, now_ms);
  const _should_delete = _bind._0;
  const _entries_json = _bind._1;
  return new _M0TP37xmatrix8hub__mbt12agent__ports21MbtWatchPersistEffect(true, _should_delete, _entries_json);
}
function _M0FP37xmatrix8hub__mbt12agent__ports20bounded__text__check(value, limit) {
  return _M0FP37xmatrix8hub__mbt12agent__ports18bounded__text__str(value, limit);
}
function _M0FP37xmatrix8hub__mbt12agent__ports33parse__channel__live__watch__json(raw_json) {
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(raw_json);
  let obj;
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports33parse__channel__live__watch__jsonN7invalidS5557;
  } else {
    const _Some = _bind;
    obj = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "channelId");
  let channel_id;
  if (_bind$2 === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports33parse__channel__live__watch__jsonN7invalidS5557;
  } else {
    const _Some = _bind$2;
    channel_id = _Some;
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "spaceId");
  let space_id;
  if (_bind$3 === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports33parse__channel__live__watch__jsonN7invalidS5557;
  } else {
    const _Some = _bind$3;
    space_id = _Some;
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "userId");
  let user_id;
  if (_bind$4 === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports33parse__channel__live__watch__jsonN7invalidS5557;
  } else {
    const _Some = _bind$4;
    user_id = _Some;
  }
  if (!_M0FP37xmatrix8hub__mbt12agent__ports18bounded__text__str(channel_id, 180) || (!_M0FP37xmatrix8hub__mbt12agent__ports18bounded__text__str(space_id, 200) || !_M0FP37xmatrix8hub__mbt12agent__ports18bounded__text__str(user_id, 200))) {
    return _M0FP37xmatrix8hub__mbt12agent__ports33parse__channel__live__watch__jsonN7invalidS5557;
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports25MbtParsedChannelLiveWatch(true, channel_id, space_id, user_id);
}
function _M0FP37xmatrix8hub__mbt12agent__ports28parse__optional__bounded__id(obj, key) {
  if (_M0FP37xmatrix8hub__mbt12agent__ports26json__is__absent__or__null(obj, key)) {
    return { _0: true, _1: undefined };
  }
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, key);
  if (_bind === undefined) {
    return { _0: false, _1: undefined };
  } else {
    const _Some = _bind;
    const _s = _Some;
    return _M0FP37xmatrix8hub__mbt12agent__ports18bounded__text__str(_s, 200) ? { _0: true, _1: _s } : { _0: false, _1: undefined };
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__json(input) {
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(input.rawJson);
  let obj;
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
  } else {
    const _Some = _bind;
    obj = _Some;
  }
  if (input.hasWorkingPresence && !input.workingPresenceValid) {
    return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "channelId");
  let channel_id;
  if (_bind$2 === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
  } else {
    const _Some = _bind$2;
    const _s = _Some;
    if (_M0FP37xmatrix8hub__mbt12agent__ports18bounded__text__str(_s, 180)) {
      channel_id = _s;
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
    }
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "segmentId");
  let segment_id;
  if (_bind$3 === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
  } else {
    const _Some = _bind$3;
    const _s = _Some;
    if (_M0FP37xmatrix8hub__mbt12agent__ports18bounded__text__str(_s, 200)) {
      segment_id = _s;
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
    }
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(obj, "seq");
  let seq;
  if (_bind$4.$tag === 1) {
    const _Some = _bind$4;
    const _n = _Some._0;
    if (_M0FP37xmatrix8hub__mbt12agent__ports29is__safe__nonneg__int__double(_n)) {
      seq = _n;
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
    }
  } else {
    return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
  }
  const _bind$5 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "state");
  let state;
  if (_bind$5 === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
  } else {
    const _Some = _bind$5;
    const _s = _Some;
    if (_M0FP37xmatrix8hub__mbt12agent__ports30is__known__live__output__state(_s)) {
      state = _s;
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
    }
  }
  let append_opt;
  if (_M0FP37xmatrix8hub__mbt12agent__ports26json__is__absent__or__null(obj, "append")) {
    append_opt = undefined;
  } else {
    const _bind$6 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "append");
    if (_bind$6 === undefined) {
      return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
    } else {
      const _Some = _bind$6;
      const _s = _Some;
      if (_s.length <= input.appendMaxChars) {
        append_opt = _s.length > 0 ? _s : undefined;
      } else {
        return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
      }
    }
  }
  const _bind$6 = _M0FP37xmatrix8hub__mbt12agent__ports28parse__optional__bounded__id(obj, "toolName");
  const _ok_tool_name = _bind$6._0;
  const _tool_name = _bind$6._1;
  const _bind$7 = _M0FP37xmatrix8hub__mbt12agent__ports28parse__optional__bounded__id(obj, "workMessageId");
  const _ok_work_id = _bind$7._0;
  const _work_message_id = _bind$7._1;
  const _bind$8 = _M0FP37xmatrix8hub__mbt12agent__ports28parse__optional__bounded__id(obj, "anchorMessageId");
  const _ok_anchor_id = _bind$8._0;
  const _anchor_message_id = _bind$8._1;
  const _bind$9 = _M0FP37xmatrix8hub__mbt12agent__ports28parse__optional__bounded__id(obj, "replyMessageId");
  const _ok_reply_id = _bind$9._0;
  const _reply_message_id = _bind$9._1;
  const _bind$10 = _M0FP37xmatrix8hub__mbt12agent__ports28parse__optional__bounded__id(obj, "replyToMessageId");
  const _ok_reply_to_id = _bind$10._0;
  const _reply_to_message_id = _bind$10._1;
  const _bind$11 = _M0FP37xmatrix8hub__mbt12agent__ports28parse__optional__bounded__id(obj, "replyAfterMessageId");
  const _ok_reply_after_id = _bind$11._0;
  const _reply_after_message_id = _bind$11._1;
  const _bind$12 = _M0FP37xmatrix8hub__mbt12agent__ports28parse__optional__bounded__id(obj, "replyUnderMessageId");
  const _ok_reply_under_id = _bind$12._0;
  const _reply_under_message_id = _bind$12._1;
  const _bind$13 = _M0FP37xmatrix8hub__mbt12agent__ports28parse__optional__bounded__id(obj, "editMessageId");
  const _ok_edit_id = _bind$13._0;
  const _edit_message_id = _bind$13._1;
  if (!_ok_tool_name || (!_ok_work_id || (!_ok_anchor_id || (!_ok_reply_id || (!_ok_reply_to_id || (!_ok_reply_after_id || (!_ok_reply_under_id || !_ok_edit_id))))))) {
    return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
  }
  if (_reply_after_message_id === undefined) {
  } else {
    if (_reply_under_message_id === undefined) {
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
    }
  }
  let has_phase_since = false;
  let phase_since = 0;
  if (!_M0FP37xmatrix8hub__mbt12agent__ports26json__is__absent__or__null(obj, "phaseSince")) {
    const _bind$14 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(obj, "phaseSince");
    if (_bind$14.$tag === 1) {
      const _Some = _bind$14;
      const _n = _Some._0;
      if (_M0FP37xmatrix8hub__mbt12agent__ports29is__safe__nonneg__int__double(_n)) {
        has_phase_since = true;
        phase_since = _n;
      } else {
        return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
      }
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
    }
  }
  let edit_mode;
  if (_M0FP37xmatrix8hub__mbt12agent__ports26json__is__absent__or__null(obj, "editMode")) {
    edit_mode = undefined;
  } else {
    _L: {
      _L$2: {
        const _bind$14 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "editMode");
        if (_edit_message_id === undefined) {
          break _L$2;
        } else {
          if (_bind$14 === undefined) {
            break _L$2;
          } else {
            const _Some = _bind$14;
            const _m = _Some;
            if (_m === "replace" || _m === "append") {
              edit_mode = _m;
            } else {
              return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
            }
          }
        }
        break _L;
      }
      return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
    }
  }
  let tool_detail;
  if (_M0FP37xmatrix8hub__mbt12agent__ports26json__is__absent__or__null(obj, "toolDetail")) {
    tool_detail = undefined;
  } else {
    const _bind$14 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "toolDetail");
    if (_bind$14 === undefined) {
      return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
    } else {
      const _Some = _bind$14;
      const _s = _Some;
      if (state === "tool" && _M0FP37xmatrix8hub__mbt12agent__ports26bounded__single__line__str(_s, input.toolDetailMaxChars)) {
        tool_detail = _s;
      } else {
        return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
      }
    }
  }
  let tool_diff;
  if (_M0FP37xmatrix8hub__mbt12agent__ports26json__is__absent__or__null(obj, "toolDiff")) {
    tool_diff = undefined;
  } else {
    const _bind$14 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "toolDiff");
    if (_bind$14 === undefined) {
      return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
    } else {
      const _Some = _bind$14;
      const _s = _Some;
      if (state === "tool" && _M0FP37xmatrix8hub__mbt12agent__ports33is__bounded__multiline__diff__str(_s, input.toolDiffMaxChars)) {
        tool_diff = _s;
      } else {
        return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
      }
    }
  }
  let has_reply_abandoned = false;
  let reply_abandoned = false;
  if (!_M0FP37xmatrix8hub__mbt12agent__ports26json__is__absent__or__null(obj, "replyAbandoned")) {
    const _bind$14 = _M0FP37xmatrix8hub__mbt12agent__ports15json__get__bool(obj, "replyAbandoned");
    if (_bind$14 === -1) {
      return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
    } else {
      const _Some = _bind$14;
      const _b = _Some;
      has_reply_abandoned = true;
      reply_abandoned = _b;
    }
  }
  const _bind$14 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$14, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "seq", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(seq));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "segmentId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(segment_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "state", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(state));
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "append", append_opt);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "toolName", _tool_name);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "toolDetail", tool_detail);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "toolDiff", tool_diff);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "workMessageId", _work_message_id);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "anchorMessageId", _anchor_message_id);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__num(out, "phaseSince", has_phase_since, phase_since);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "replyMessageId", _reply_message_id);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "replyToMessageId", _reply_to_message_id);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "replyAfterMessageId", _reply_after_message_id);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "replyUnderMessageId", _reply_under_message_id);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "editMessageId", _edit_message_id);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__str(out, "editMode", edit_mode);
  _M0FP37xmatrix8hub__mbt12agent__ports19map__set__opt__bool(out, "replyAbandoned", has_reply_abandoned, reply_abandoned);
  if (input.hasWorkingPresence) {
    const _bind$15 = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(input.workingPresenceJson);
    if (_bind$15 === undefined) {
      return _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__jsonN7invalidS5576;
    } else {
      const _Some = _bind$15;
      const _wp = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "workingPresence", _wp);
    }
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports24MbtParsedLiveOutputFrame(true, _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out)), channel_id, state, _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_edit_message_id, ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_reply_message_id, ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_anchor_message_id, ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_work_message_id, ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_reply_to_message_id, ""), has_phase_since, phase_since);
}
function _M0FP37xmatrix8hub__mbt12agent__ports20live__output__create() {
  const _bind = [];
  const _tmp = _M0MPB3Map3MapGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(new _M0TPB9ArrayViewGUsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const _tmp$2 = _M0MPB3Map3MapGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(new _M0TPB9ArrayViewGUsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEEE(_bind$2, 0, 0), undefined);
  const _bind$3 = [];
  const _tmp$3 = _M0MPB3Map3MapGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(new _M0TPB9ArrayViewGUsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEEE(_bind$3, 0, 0), undefined);
  const _bind$4 = [];
  const _tmp$4 = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$4, 0, 0), undefined);
  const _bind$5 = [];
  return new _M0TP37xmatrix8hub__mbt12agent__ports16LiveOutputEngine(_tmp, _tmp$2, _tmp$3, _tmp$4, _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryEE(_bind$5, 0, 0), undefined), 0, 0, 0);
}
function _M0FP37xmatrix8hub__mbt12agent__ports34live__output__forget__block__state(engine, channel_id, block_id) {
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(engine.block_states, channel_id);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _blocks = _Some;
    const existed = _M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(_blocks, block_id);
    _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(_blocks, block_id);
    if (_blocks.size === 0) {
      _M0MPB3Map6removeGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(engine.block_states, channel_id);
    }
    return existed;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports33live__output__probe__block__state(engine, channel_id, block_id) {
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(engine.block_states, channel_id);
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports33live__output__probe__block__stateN6recordS5665;
  } else {
    const _Some = _bind;
    const _blocks = _Some;
    const _bind$2 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(_blocks, block_id);
    if (_bind$2 === undefined) {
      return _M0FP37xmatrix8hub__mbt12agent__ports33live__output__probe__block__stateN6recordS5666;
    } else {
      const _Some$2 = _bind$2;
      const _existing = _Some$2;
      return new _M0TP37xmatrix8hub__mbt12agent__ports18MbtBlockStateProbe(true, _existing.entity_version, _existing.live_rev, _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(_existing.body).length > 0);
    }
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports35build__block__state__snapshot__json(channel_id, block_id, entity_version, live_rev, body, from_json, placement_json, has_since, since) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "type", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("channel_block_state"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "blockId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(block_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "entityVersion", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(entity_version));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "liveRev", _M0FP37xmatrix8hub__mbt12agent__ports9json__int(live_rev));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("streaming"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "body", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(body));
  if (from_json.length > 0) {
    const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(from_json);
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _v = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "from", _v);
    }
  }
  if (placement_json.length > 0) {
    const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports17parse__json__safe(placement_json);
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _v = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "placement", _v);
    }
  }
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__num(out, "since", has_since, since);
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports39live__output__apply__block__state__json(engine, watches, frame_json, merge_action, had_visible_text, now_ms, extra_recipients) {
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(frame_json);
  const _bind = [];
  const f = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const channel_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(f, "channelId"), "");
  const block_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(f, "blockId"), "");
  const status = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(f, "status"), "");
  const entity_version = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(f, "entityVersion"), 0));
  const live_rev = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(f, "liveRev"), 0));
  let has_body;
  let body_in;
  _L: {
    const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(f, "body");
    if (_bind$2 === undefined) {
      has_body = false;
      body_in = "";
      break _L;
    } else {
      const _Some = _bind$2;
      const _s = _Some;
      has_body = true;
      body_in = _s;
      break _L;
    }
  }
  const append_text = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(f, "append"), "");
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(f, "from");
  let from_in;
  if (_bind$2 === undefined) {
    from_in = "";
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _m = _Object._0;
      from_in = _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(_m));
    } else {
      from_in = "";
    }
  }
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(f, "placement");
  let placement_in;
  if (_bind$3 === undefined) {
    placement_in = "";
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _m = _Object._0;
      placement_in = _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(_m));
    } else {
      placement_in = "";
    }
  }
  let has_since_in;
  let since_in;
  _L$2: {
    const _bind$4 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(f, "since");
    if (_bind$4.$tag === 1) {
      const _Some = _bind$4;
      const _n = _Some._0;
      has_since_in = true;
      since_in = _n;
      break _L$2;
    } else {
      has_since_in = false;
      since_in = 0;
      break _L$2;
    }
  }
  let has_visible_text = false;
  const _p = "streaming";
  if (!(status === _p)) {
    _M0FP37xmatrix8hub__mbt12agent__ports34live__output__forget__block__state(engine, channel_id, block_id);
  } else {
    const _bind$4 = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(engine.block_states, channel_id);
    let target_opt;
    if (_bind$4 === undefined) {
      const _p$2 = engine.block_states;
      if (_p$2.size < 256) {
        const _bind$5 = [];
        const created = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(_bind$5, 0, 0), undefined);
        _M0MPB3Map3setGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(engine.block_states, channel_id, created);
        target_opt = created;
      } else {
        target_opt = undefined;
      }
    } else {
      const _Some = _bind$4;
      const _m = _Some;
      target_opt = _m;
    }
    if (target_opt === undefined) {
      const raw = has_body ? body_in : append_text;
      has_visible_text = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(raw).length > 0;
    } else {
      const _Some = target_opt;
      const _target = _Some;
      const existing_opt = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(_target, block_id);
      if (merge_action === "apply_full") {
        if (_M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(_target, block_id) || _target.size < 64) {
          const body = has_body ? body_in : "";
          let from_json;
          if (from_in.length > 0) {
            from_json = from_in;
          } else {
            if (existing_opt === undefined) {
              from_json = "";
            } else {
              const _Some$2 = existing_opt;
              const _ex = _Some$2;
              from_json = _ex.from_json;
            }
          }
          let placement_json;
          if (placement_in.length > 0) {
            placement_json = placement_in;
          } else {
            if (existing_opt === undefined) {
              placement_json = "";
            } else {
              const _Some$2 = existing_opt;
              const _ex = _Some$2;
              placement_json = _ex.placement_json;
            }
          }
          let has_since;
          let since;
          _L$3: {
            if (has_since_in) {
              has_since = true;
              since = since_in;
              break _L$3;
            } else {
              if (existing_opt === undefined) {
                has_since = false;
                since = 0;
                break _L$3;
              } else {
                const _Some$2 = existing_opt;
                const _ex = _Some$2;
                has_since = _ex.has_since;
                since = _ex.since;
                break _L$3;
              }
            }
          }
          const snap_json = _M0FP37xmatrix8hub__mbt12agent__ports35build__block__state__snapshot__json(channel_id, block_id, entity_version, live_rev, body, from_json, placement_json, has_since, since);
          _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(_target, block_id, new _M0TP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntry(snap_json, entity_version, live_rev, body, from_json, placement_json, has_since, since));
          has_visible_text = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(body).length > 0;
        }
      } else {
        if (merge_action === "apply_delta") {
          if (existing_opt === undefined) {
          } else {
            const _Some$2 = existing_opt;
            const _existing = _Some$2;
            const next_body = `${_existing.body}${append_text}`;
            const snap_json = _M0FP37xmatrix8hub__mbt12agent__ports35build__block__state__snapshot__json(channel_id, block_id, entity_version, live_rev, next_body, _existing.from_json, _existing.placement_json, _existing.has_since, _existing.since);
            _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryE(_target, block_id, new _M0TP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntry(snap_json, entity_version, live_rev, next_body, _existing.from_json, _existing.placement_json, _existing.has_since, _existing.since));
            has_visible_text = _M0FP37xmatrix8hub__mbt12agent__ports8trim__js(next_body).length > 0;
          }
        }
      }
    }
  }
  const base_watchers = _M0FP37xmatrix8hub__mbt12agent__ports23live__watches__watchers(watches, channel_id, now_ms);
  const recipients = _M0FP37xmatrix8hub__mbt12agent__ports22merge__unique__strings(base_watchers, extra_recipients);
  const first_visible = status === "streaming" && (!had_visible_text && has_visible_text);
  let immediate;
  const _p$2 = "streaming";
  if (!(status === _p$2)) {
    immediate = true;
  } else {
    immediate = first_visible;
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports26MbtBlockStatePublishEffect(recipients, immediate);
}
function _M0FP37xmatrix8hub__mbt12agent__ports43live__output__block__state__snapshots__json(engine, channel_id) {
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports19HeldBlockStateEntryEE(engine.block_states, channel_id);
  if (_bind === undefined) {
    return [];
  } else {
    const _Some = _bind;
    const _blocks = _Some;
    const out = new _M0TPB5ArrayGsE([], 0);
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_blocks);
    while (true) {
      const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$2;
        const _x = _Some$2;
        const _entry = _x._1;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, _entry.frame_json);
        continue;
      }
    }
    return _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(out);
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports36prune__human__presence__for__channel(engine, channel_id, now_ms) {
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(engine.human_presence, channel_id);
  if (_bind === undefined) {
    return new _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE([], 0);
  } else {
    const _Some = _bind;
    const _records = _Some;
    const expired = new _M0TPB5ArrayGsE([], 0);
    const active = new _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE([], 0);
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_records);
    while (true) {
      const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$2;
        const _x = _Some$2;
        const _key = _x._0;
        const _held = _x._1;
        if (_held.has_expires_at && _held.expires_at <= now_ms) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(expired, _key);
        } else {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(active, _held);
        }
        continue;
      }
    }
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < expired.len) {
        if (i < 0 || i >= expired.len) {
          $panic();
        }
        _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(_records, expired.buf[i]);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (_records.size === 0) {
      _M0MPB3Map6removeGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(engine.human_presence, channel_id);
    }
    return active;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports43live__output__active__human__presence__json(engine, channel_id, now_ms) {
  const active = _M0FP37xmatrix8hub__mbt12agent__ports36prune__human__presence__for__channel(engine, channel_id, now_ms);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < active.len) {
      if (i < 0 || i >= active.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, active.buf[i].record_json);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(out);
}
function _M0FP37xmatrix8hub__mbt12agent__ports39live__output__list__drafts__for__expiry(engine, channel_id) {
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id);
  if (_bind === undefined) {
    return [];
  } else {
    const _Some = _bind;
    const _drafts = _Some;
    const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports19MbtDraftExpiryProbeE([], 0);
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_drafts);
    while (true) {
      const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$2;
        const _x = _Some$2;
        const _key = _x._0;
        const _held = _x._1;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, new _M0TP37xmatrix8hub__mbt12agent__ports19MbtDraftExpiryProbe(_key, _held.updated_at, _held.expires_at));
        continue;
      }
    }
    return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt12agent__ports19MbtDraftExpiryProbeE(out.buf, 0, out.len));
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports32prune__expired__drafts__by__keys(engine, channel_id, expired_keys) {
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id);
  if (_bind === undefined) {
    return new _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE([], 0);
  } else {
    const _Some = _bind;
    const _drafts = _Some;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < expired_keys.length) {
        _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(_drafts, i >>> 0 < expired_keys.length ? expired_keys[i] : $oob());
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const active = new _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE([], 0);
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_drafts);
    while (true) {
      const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$2;
        const _x = _Some$2;
        const _held = _x._1;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(active, _held);
        continue;
      }
    }
    if (_drafts.size === 0) {
      _M0MPB3Map6removeGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id);
    }
    return active;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports34live__output__active__drafts__json(engine, channel_id, expired_keys) {
  const active = _M0FP37xmatrix8hub__mbt12agent__ports32prune__expired__drafts__by__keys(engine, channel_id, expired_keys);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < active.len) {
      if (i < 0 || i >= active.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, active.buf[i].record_json);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(out);
}
function _M0FP37xmatrix8hub__mbt12agent__ports48live__output__active__human__editing__block__ids(engine, channel_id, now_ms, expired_draft_keys) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  const active_drafts = _M0FP37xmatrix8hub__mbt12agent__ports32prune__expired__drafts__by__keys(engine, channel_id, expired_draft_keys);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < active_drafts.len) {
      if (i < 0 || i >= active_drafts.len) {
        $panic();
      }
      const d = active_drafts.buf[i];
      if (d.active && (d.mode === "edit" && (d.block_id.length > 0 && !_M0MPB3Map8containsGsbE(seen, d.block_id)))) {
        _M0MPB3Map3setGsbE(seen, d.block_id, true);
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, d.block_id);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const active_humans = _M0FP37xmatrix8hub__mbt12agent__ports36prune__human__presence__for__channel(engine, channel_id, now_ms);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < active_humans.len) {
      if (i < 0 || i >= active_humans.len) {
        $panic();
      }
      const h = active_humans.buf[i];
      if (h.verb === "editing" && (h.block_id.length > 0 && !_M0MPB3Map8containsGsbE(seen, h.block_id))) {
        _M0MPB3Map3setGsbE(seen, h.block_id, true);
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, h.block_id);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(out);
}
function _M0FP37xmatrix8hub__mbt12agent__ports42live__output__probe__prev__human__presence(engine, channel_id, actor_key) {
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(engine.human_presence, channel_id);
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports42live__output__probe__prev__human__presenceN6recordS5850;
  } else {
    const _Some = _bind;
    const _records = _Some;
    const _bind$2 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(_records, actor_key);
    if (_bind$2 === undefined) {
      return _M0FP37xmatrix8hub__mbt12agent__ports42live__output__probe__prev__human__presenceN6recordS5851;
    } else {
      const _Some$2 = _bind$2;
      const _prev = _Some$2;
      return new _M0TP37xmatrix8hub__mbt12agent__ports25MbtPrevHumanPresenceProbe(true, _prev.verb, _prev.has_object, _prev.object, _prev.since);
    }
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports25build__human__actor__json(user_id, user_name) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(m, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("user"));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(user_id));
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(m, "name", user_name);
  return _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(m);
}
function _M0FP37xmatrix8hub__mbt12agent__ports25build__agent__actor__json(instance_id, actor_name) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(m, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("agent"));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(m, "name", actor_name);
  return _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(m);
}
function _M0FP37xmatrix8hub__mbt12agent__ports42live__output__apply__human__presence__json(engine, watches, source_json, input_json, actor_key, resolved_since, ttl_ms, now_ms, extra_recipients) {
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(source_json);
  const _bind = [];
  const src = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _tmp$2 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(input_json);
  const _bind$2 = [];
  const inp = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const channel_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(src, "channelId"), "");
  const user_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(src, "userId"), "");
  const user_name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(src, "userName"), "");
  const verb = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(inp, "verb"), "idle");
  const block_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(inp, "blockId"), "");
  const object_str = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(inp, "object"), "");
  const active = _M0FP37xmatrix8hub__mbt12agent__ports25is__active__working__verb(verb);
  const _bind$3 = [];
  const rec = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(rec, "actor", _M0FP37xmatrix8hub__mbt12agent__ports25build__human__actor__json(user_id, user_name));
  _M0MPB3Map3setGsRPC14json4JsonE(rec, "verb", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(verb));
  _M0MPB3Map3setGsRPC14json4JsonE(rec, "since", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(resolved_since));
  if (active && block_id.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(rec, "blockId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(block_id));
  }
  if (active && object_str.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(rec, "object", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(object_str));
  }
  if (active && verb === "waiting") {
    const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(inp, "waitingOn");
    if (_bind$4 === undefined) {
    } else {
      const _Some = _bind$4;
      const _x = _Some;
      if (_x.$tag === 0) {
      } else {
        _M0MPB3Map3setGsRPC14json4JsonE(rec, "waitingOn", _x);
      }
    }
  }
  const record_json = _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(rec));
  if (!active) {
    const _bind$4 = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(engine.human_presence, channel_id);
    if (_bind$4 === undefined) {
    } else {
      const _Some = _bind$4;
      const _records = _Some;
      _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(_records, actor_key);
      if (_records.size === 0) {
        _M0MPB3Map6removeGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(engine.human_presence, channel_id);
      }
    }
  } else {
    const _bind$4 = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(engine.human_presence, channel_id);
    let channel_opt;
    if (_bind$4 === undefined) {
      const _p = engine.human_presence;
      if (_p.size < 256) {
        const _bind$5 = [];
        const created = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(_bind$5, 0, 0), undefined);
        _M0MPB3Map3setGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(engine.human_presence, channel_id, created);
        channel_opt = created;
      } else {
        channel_opt = undefined;
      }
    } else {
      const _Some = _bind$4;
      const _m = _Some;
      channel_opt = _m;
    }
    if (channel_opt === undefined) {
    } else {
      const _Some = channel_opt;
      const _records = _Some;
      if (_M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(_records, actor_key) || _records.size < 128) {
        _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(_records, actor_key, new _M0TP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntry(record_json, verb, object_str, object_str.length > 0, block_id, resolved_since, true, now_ms + ttl_ms));
      }
    }
  }
  const _bind$4 = [];
  const frame = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(frame, "type", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("working_presence"));
  _M0MPB3Map3setGsRPC14json4JsonE(frame, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(frame, "record", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(rec));
  const base_watchers = _M0FP37xmatrix8hub__mbt12agent__ports23live__watches__watchers(watches, channel_id, now_ms);
  const recipients = _M0FP37xmatrix8hub__mbt12agent__ports22merge__unique__strings(base_watchers, extra_recipients);
  return new _M0TP37xmatrix8hub__mbt12agent__ports27MbtHumanPresenceApplyEffect(record_json, _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(frame)), recipients);
}
function _M0FP37xmatrix8hub__mbt12agent__ports39live__output__apply__human__draft__json(engine, watches, source_json, input_json, draft_key, ttl_ms, now_ms, expired_draft_keys, extra_recipients) {
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(source_json);
  const _bind = [];
  const src = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const channel_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(src, "channelId"), "");
  const user_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(src, "userId"), "");
  const user_name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(src, "userName"), "");
  const _tmp$2 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(input_json);
  const _bind$2 = [];
  const rec = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const mode = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(rec, "mode"), "");
  const block_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(rec, "blockId"), "");
  const after_block_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(rec, "afterBlockId"), "");
  const under_block_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(rec, "underBlockId"), "");
  const active = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt12agent__ports15json__get__bool(rec, "active"), false);
  const _bind$3 = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id);
  let prev_opt;
  if (_bind$3 === undefined) {
    prev_opt = undefined;
  } else {
    const _Some = _bind$3;
    const _m = _Some;
    prev_opt = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(_m, draft_key);
  }
  let created_at;
  if (prev_opt === undefined) {
    created_at = now_ms;
  } else {
    const _Some = prev_opt;
    const _prev = _Some;
    created_at = _prev.created_at;
  }
  const expires_at = now_ms + ttl_ms;
  _M0MPB3Map3setGsRPC14json4JsonE(rec, "actor", _M0FP37xmatrix8hub__mbt12agent__ports25build__human__actor__json(user_id, user_name));
  _M0MPB3Map3setGsRPC14json4JsonE(rec, "createdAt", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(created_at));
  _M0MPB3Map3setGsRPC14json4JsonE(rec, "updatedAt", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(now_ms));
  if (active) {
    _M0MPB3Map3setGsRPC14json4JsonE(rec, "expiresAt", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(expires_at));
  } else {
    _M0MPB3Map6removeGsRPC14json4JsonE(rec, "expiresAt");
  }
  const record_json = _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(rec));
  if (!active) {
    const _bind$4 = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id);
    if (_bind$4 === undefined) {
    } else {
      const _Some = _bind$4;
      const _drafts = _Some;
      _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(_drafts, draft_key);
      if (_drafts.size === 0) {
        _M0MPB3Map6removeGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id);
      }
    }
  } else {
    let channel_opt = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id);
    const _bind$4 = channel_opt;
    if (_bind$4 === undefined) {
      const _p = engine.live_drafts;
      if (_p.size < 256) {
        const _bind$5 = [];
        const created = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(_bind$5, 0, 0), undefined);
        _M0MPB3Map3setGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id, created);
        channel_opt = created;
      }
    }
    const _bind$5 = channel_opt;
    if (_bind$5 === undefined) {
    } else {
      const _Some = _bind$5;
      const _drafts = _Some;
      let target = _drafts;
      let _tmp$3;
      if (!_M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(target, draft_key)) {
        const _p = target;
        _tmp$3 = _p.size >= 64;
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        _M0FP37xmatrix8hub__mbt12agent__ports32prune__expired__drafts__by__keys(engine, channel_id, expired_draft_keys);
        const _bind$6 = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id);
        if (_bind$6 === undefined) {
          const _bind$7 = [];
          const created = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(_bind$7, 0, 0), undefined);
          _M0MPB3Map3setGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id, created);
          target = created;
        } else {
          const _Some$2 = _bind$6;
          const _re = _Some$2;
          target = _re;
        }
      }
      let _tmp$4;
      if (_M0MPB3Map8containsGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(target, draft_key)) {
        _tmp$4 = true;
      } else {
        const _p = target;
        _tmp$4 = _p.size < 64;
      }
      if (_tmp$4) {
        _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(target, draft_key, new _M0TP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntry(record_json, user_id, user_name, mode, block_id, after_block_id, under_block_id, created_at, now_ms, expires_at, true));
      }
    }
  }
  const _bind$4 = [];
  const frame = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(frame, "type", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("channel_live_block_draft"));
  _M0MPB3Map3setGsRPC14json4JsonE(frame, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(frame, "draft", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(rec));
  const base_watchers = _M0FP37xmatrix8hub__mbt12agent__ports23live__watches__watchers(watches, channel_id, now_ms);
  const recipients = _M0FP37xmatrix8hub__mbt12agent__ports22merge__unique__strings(base_watchers, extra_recipients);
  let presence_action;
  let presence_block_id;
  _L: {
    if (active && (mode === "edit" && block_id.length > 0)) {
      presence_action = "set_editing";
      presence_block_id = block_id;
      break _L;
    } else {
      if (!active) {
        let released;
        if (block_id.length > 0) {
          released = block_id;
        } else {
          if (prev_opt === undefined) {
            released = "";
          } else {
            const _Some = prev_opt;
            const _prev = _Some;
            released = _prev.block_id;
          }
        }
        if (released.length > 0) {
          presence_action = "release_editing";
          presence_block_id = released;
          break _L;
        } else {
          presence_action = "none";
          presence_block_id = "";
          break _L;
        }
      } else {
        presence_action = "none";
        presence_block_id = "";
        break _L;
      }
    }
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports24MbtHumanDraftApplyEffect(record_json, _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(frame)), recipients, presence_action, presence_block_id);
}
function _M0FP37xmatrix8hub__mbt12agent__ports34build__cleared__draft__frame__json(channel_id, prior_record_json, now_ms) {
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(prior_record_json);
  const _bind = [];
  const rec = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  _M0MPB3Map6removeGsRPC14json4JsonE(rec, "expiresAt");
  _M0MPB3Map3setGsRPC14json4JsonE(rec, "active", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(false));
  _M0MPB3Map3setGsRPC14json4JsonE(rec, "updatedAt", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(now_ms));
  const _bind$2 = [];
  const frame = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(frame, "type", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("channel_live_block_draft"));
  _M0MPB3Map3setGsRPC14json4JsonE(frame, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(frame, "draft", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(rec));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(frame));
}
function _M0FP37xmatrix8hub__mbt12agent__ports34live__output__clear__human__drafts(engine, user_id, now_ms) {
  const prefix = `user:${user_id}:`;
  const channel_ids = new _M0TPB5ArrayGsE([], 0);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(engine.live_drafts);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _channel_id = _x._0;
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(channel_ids, _channel_id);
      continue;
    }
  }
  const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < channel_ids.len) {
      _L: {
        if (i < 0 || i >= channel_ids.len) {
          $panic();
        }
        const channel_id = channel_ids.buf[i];
        const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id);
        let drafts;
        if (_bind === undefined) {
          break _L;
        } else {
          const _Some = _bind;
          drafts = _Some;
        }
        const matched_keys = new _M0TPB5ArrayGsE([], 0);
        const frames = new _M0TPB5ArrayGsE([], 0);
        const block_ids = new _M0TPB5ArrayGsE([], 0);
        const user_names = new _M0TPB5ArrayGsE([], 0);
        const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(drafts);
        while (true) {
          const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
          if (_bind$2 === undefined) {
            break;
          } else {
            const _Some = _bind$2;
            const _x = _Some;
            const _key = _x._0;
            const _held = _x._1;
            if (_M0FP37xmatrix8hub__mbt12agent__ports17str__starts__with(_key, prefix)) {
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(matched_keys, _key);
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(frames, _M0FP37xmatrix8hub__mbt12agent__ports34build__cleared__draft__frame__json(channel_id, _held.record_json, now_ms));
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(block_ids, _held.block_id);
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(user_names, _held.actor_name);
            }
            continue;
          }
        }
        let _tmp$2 = 0;
        while (true) {
          const j = _tmp$2;
          if (j < matched_keys.len) {
            if (j < 0 || j >= matched_keys.len) {
              $panic();
            }
            _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(drafts, matched_keys.buf[j]);
            _tmp$2 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (drafts.size === 0) {
          _M0MPB3Map6removeGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id);
        }
        if (frames.len > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, new _M0TP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDrafts(channel_id, _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(frames), _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(block_ids), _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(user_names)));
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8hub__mbt12agent__ports46live__output__clear__human__draft__for__commit(engine, watches, channel_id, user_id, mode, block_id, after_block_id, under_block_id, now_ms, extra_recipients) {
  const empty = new _M0TP37xmatrix8hub__mbt12agent__ports25MbtCommitDraftClearEffect([], [], [], []);
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id);
  let drafts;
  if (_bind === undefined) {
    return empty;
  } else {
    const _Some = _bind;
    drafts = _Some;
  }
  const prefix = `user:${user_id}:`;
  const matched_keys = new _M0TPB5ArrayGsE([], 0);
  const frames = new _M0TPB5ArrayGsE([], 0);
  const block_ids = new _M0TPB5ArrayGsE([], 0);
  const user_names = new _M0TPB5ArrayGsE([], 0);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(drafts);
  while (true) {
    const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$2 === undefined) {
      break;
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      const _key = _x._0;
      const _held = _x._1;
      if (!_M0FP37xmatrix8hub__mbt12agent__ports17str__starts__with(_key, prefix)) {
        continue;
      }
      const matches = mode === "edit" ? _held.mode === "edit" && _held.block_id === block_id : _held.mode === "insert" && (_held.after_block_id === after_block_id && _held.under_block_id === under_block_id);
      if (matches) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(matched_keys, _key);
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(frames, _M0FP37xmatrix8hub__mbt12agent__ports34build__cleared__draft__frame__json(channel_id, _held.record_json, now_ms));
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(block_ids, _held.block_id);
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(user_names, _held.actor_name);
      }
      continue;
    }
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < matched_keys.len) {
      if (i < 0 || i >= matched_keys.len) {
        $panic();
      }
      _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryE(drafts, matched_keys.buf[i]);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (drafts.size === 0) {
    _M0MPB3Map6removeGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23HeldLiveBlockDraftEntryEE(engine.live_drafts, channel_id);
  }
  if (frames.len === 0) {
    return empty;
  }
  const base_watchers = _M0FP37xmatrix8hub__mbt12agent__ports23live__watches__watchers(watches, channel_id, now_ms);
  const recipients = _M0FP37xmatrix8hub__mbt12agent__ports22merge__unique__strings(base_watchers, extra_recipients);
  return new _M0TP37xmatrix8hub__mbt12agent__ports25MbtCommitDraftClearEffect(recipients, _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(frames), _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(block_ids), _M0FP37xmatrix8hub__mbt12agent__ports21to__fixed__str__array(user_names));
}
function _M0FP37xmatrix8hub__mbt12agent__ports38live__output__should__release__editing(engine, channel_id, user_id, actor_key, block_id, expired_draft_keys) {
  if (block_id.length === 0) {
    return false;
  }
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryEE(engine.human_presence, channel_id);
  let current;
  if (_bind === undefined) {
    current = undefined;
  } else {
    const _Some = _bind;
    const _records = _Some;
    current = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(_records, actor_key);
  }
  if (current === undefined) {
    return false;
  } else {
    const _Some = current;
    const _cur = _Some;
    let _tmp;
    const _p = _cur.verb;
    const _p$2 = "editing";
    if (!(_p === _p$2)) {
      _tmp = true;
    } else {
      const _p$3 = _cur.block_id;
      _tmp = !(_p$3 === block_id);
    }
    if (_tmp) {
      return false;
    }
  }
  const active = _M0FP37xmatrix8hub__mbt12agent__ports32prune__expired__drafts__by__keys(engine, channel_id, expired_draft_keys);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < active.len) {
      if (i < 0 || i >= active.len) {
        $panic();
      }
      const d = active.buf[i];
      if (d.actor_id === user_id && (d.mode === "edit" && d.block_id === block_id)) {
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
function _M0FP37xmatrix8hub__mbt12agent__ports39live__output__set__agent__host__channel(engine, instance_id, channel_id) {
  _M0MPB3Map3setGssE(engine.agent_host_channels, instance_id, channel_id);
}
function _M0FP37xmatrix8hub__mbt12agent__ports39live__output__get__agent__host__channel(engine, instance_id) {
  return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGssE(engine.agent_host_channels, instance_id), "");
}
function _M0FP37xmatrix8hub__mbt12agent__ports32live__output__sync__agent__locus(engine, instance_id, has_locus, container_kind, container_id, block_id, has_char_offset, char_offset, has_char_end, char_end) {
  if (!has_locus) {
    _M0MPB3Map6removeGssE(engine.agent_host_channels, instance_id);
    _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(engine.agent_anchors, instance_id);
    return;
  } else {
    if (container_kind === "channel" && block_id.length > 0) {
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(engine.agent_anchors, instance_id, new _M0TP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntry(container_id, block_id, has_char_offset, char_offset, has_char_end, char_end));
      return;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports32live__output__get__agent__anchor(engine, instance_id, filter_channel_id) {
  const _bind = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(engine.agent_anchors, instance_id);
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports32live__output__get__agent__anchorN6recordS6067;
  } else {
    const _Some = _bind;
    const _a = _Some;
    let _tmp;
    if (filter_channel_id.length > 0) {
      const _p = _a.channel_id;
      _tmp = !(_p === filter_channel_id);
    } else {
      _tmp = false;
    }
    if (_tmp) {
      return _M0FP37xmatrix8hub__mbt12agent__ports32live__output__get__agent__anchorN6recordS6068;
    } else {
      return new _M0TP37xmatrix8hub__mbt12agent__ports18MbtAgentAnchorView(true, _a.channel_id, _a.block_id, _a.has_char_offset, _a.char_offset, _a.has_char_end, _a.char_end);
    }
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports43live__output__route__attention__event__json(engine, watches, instance_id, event_json, has_latest, now_ms, extra_recipients) {
  const empty = new _M0TP37xmatrix8hub__mbt12agent__ports23MbtAttentionRouteEffect(false, [], "");
  const _bind = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(event_json);
  let ev;
  if (_bind === undefined) {
    return empty;
  } else {
    const _Some = _bind;
    ev = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(ev, "container");
  let container;
  if (_bind$2 === undefined) {
    return empty;
  } else {
    const _Some = _bind$2;
    container = _Some;
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(ev, "record");
  let rec;
  if (_bind$3 === undefined) {
    return empty;
  } else {
    const _Some = _bind$3;
    rec = _Some;
  }
  const kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(container, "kind"), "");
  const cid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(container, "id"), "");
  if (kind === "channel") {
    const recipients = _M0FP37xmatrix8hub__mbt12agent__ports22merge__unique__strings(_M0FP37xmatrix8hub__mbt12agent__ports23live__watches__watchers(watches, cid, now_ms), extra_recipients);
    if (recipients.length === 0) {
      return empty;
    }
    const _bind$4 = [];
    const frame = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(frame, "type", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("working_presence"));
    _M0MPB3Map3setGsRPC14json4JsonE(frame, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(cid));
    _M0MPB3Map3setGsRPC14json4JsonE(frame, "record", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(rec));
    return new _M0TP37xmatrix8hub__mbt12agent__ports23MbtAttentionRouteEffect(true, recipients, _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(frame)));
  }
  const host_channel_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGssE(engine.agent_host_channels, instance_id), "");
  if (host_channel_id.length === 0) {
    return empty;
  }
  const verb = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(rec, "verb"), "");
  if (verb === "idle" && has_latest) {
    return empty;
  }
  const recipients = _M0FP37xmatrix8hub__mbt12agent__ports22merge__unique__strings(_M0FP37xmatrix8hub__mbt12agent__ports23live__watches__watchers(watches, host_channel_id, now_ms), extra_recipients);
  if (recipients.length === 0) {
    return empty;
  }
  const _p = "idle";
  if (!(verb === _p)) {
    _M0MPB3Map3setGsRPC14json4JsonE(rec, "targetPageId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(cid));
  }
  const _bind$4 = [];
  const frame = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(frame, "type", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("working_presence"));
  _M0MPB3Map3setGsRPC14json4JsonE(frame, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(host_channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(frame, "record", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(rec));
  return new _M0TP37xmatrix8hub__mbt12agent__ports23MbtAttentionRouteEffect(true, recipients, _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(frame)));
}
function _M0FP37xmatrix8hub__mbt12agent__ports36live__output__pre__plan__frame__json(engine, source_json, frame_json, prev_locus_json) {
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(source_json);
  const _bind = [];
  const src = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _tmp$2 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(frame_json);
  const _bind$2 = [];
  const frm = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const prev_opt = prev_locus_json.length > 0 ? _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(prev_locus_json) : undefined;
  const instance_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(src, "instanceId"), "");
  const channel_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(src, "channelId"), "");
  const active_msg_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(src, "activeMessageId"), "");
  const state = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(frm, "state"), "");
  const edit_msg_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(frm, "editMessageId"), "");
  const reply_msg_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(frm, "replyMessageId"), "");
  const anchor_msg_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(frm, "anchorMessageId"), "");
  const work_msg_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(frm, "workMessageId"), "");
  const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(frm, "workingPresence");
  let wp_block_id;
  if (_bind$3 === undefined) {
    wp_block_id = "";
  } else {
    const _Some = _bind$3;
    const _wp = _Some;
    wp_block_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(_wp, "blockId"), "");
  }
  let prev_same_channel;
  let prev_block_id;
  _L: {
    if (prev_opt === undefined) {
      prev_same_channel = false;
      prev_block_id = "";
      break _L;
    } else {
      const _Some = prev_opt;
      const _prev = _Some;
      const _tmp$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(_prev, "container");
      const _bind$4 = [];
      const c = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$3, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined));
      const same = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(c, "kind"), "") === "channel" && _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(c, "id"), "") === channel_id;
      prev_same_channel = same;
      prev_block_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(_prev, "blockId"), "");
      break _L;
    }
  }
  const _bind$4 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(engine.agent_anchors, instance_id);
  let anchor_opt;
  if (_bind$4 === undefined) {
    anchor_opt = undefined;
  } else {
    const _Some = _bind$4;
    const _a = _Some;
    anchor_opt = _a.channel_id === channel_id ? _a : undefined;
  }
  let has_last_anchor;
  let last_anchor_block;
  let has_last_off;
  let last_off;
  let has_last_end;
  let last_end;
  _L$2: {
    if (anchor_opt === undefined) {
      has_last_anchor = false;
      last_anchor_block = "";
      has_last_off = false;
      last_off = 0;
      has_last_end = false;
      last_end = 0;
      break _L$2;
    } else {
      const _Some = anchor_opt;
      const _a = _Some;
      has_last_anchor = true;
      last_anchor_block = _a.block_id;
      has_last_off = _a.has_char_offset;
      last_off = _a.char_offset;
      has_last_end = _a.has_char_end;
      last_end = _a.char_end;
      break _L$2;
    }
  }
  const attention_anchor = prev_same_channel ? prev_block_id : last_anchor_block;
  const structural_target = edit_msg_id.length > 0 ? edit_msg_id : state === "writing" && reply_msg_id.length > 0 ? reply_msg_id : anchor_msg_id.length > 0 ? anchor_msg_id : reply_msg_id.length > 0 ? reply_msg_id : "";
  return new _M0TP37xmatrix8hub__mbt12agent__ports19MbtLiveFramePrePlan(prev_same_channel, attention_anchor, structural_target, structural_target.length > 0, wp_block_id.length > 0, attention_anchor.length > 0, wp_block_id.length > 0 && (work_msg_id.length > 0 && wp_block_id === work_msg_id), wp_block_id.length > 0 && (active_msg_id.length > 0 && wp_block_id === active_msg_id), state === "writing", has_last_anchor, last_anchor_block, has_last_off, last_off, has_last_end, last_end);
}
function _M0FP37xmatrix8hub__mbt12agent__ports35live__output__sanitize__frame__json(engine, source_json, frame_json, pre, target_mode, prev_verb) {
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(source_json);
  const _bind = [];
  const src = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _tmp$2 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(frame_json);
  const _bind$2 = [];
  const obj = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const instance_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(src, "instanceId"), "");
  const channel_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(src, "channelId"), "");
  const active_msg_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(src, "activeMessageId"), "");
  const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(obj, "workingPresence");
  let wp_block_id;
  if (_bind$3 === undefined) {
    wp_block_id = "";
  } else {
    const _Some = _bind$3;
    const _wp = _Some;
    wp_block_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(_wp, "blockId"), "");
  }
  const work_msg_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "workMessageId"), "");
  const reply_to_msg_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(obj, "replyToMessageId"), "");
  let has_phase_since;
  let phase_since;
  _L: {
    const _bind$4 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(obj, "phaseSince");
    if (_bind$4.$tag === 1) {
      const _Some = _bind$4;
      const _n = _Some._0;
      has_phase_since = true;
      phase_since = _n;
      break _L;
    } else {
      has_phase_since = false;
      phase_since = 0;
      break _L;
    }
  }
  const explicit_target = target_mode === "use_explicit" ? (pre.structuralTarget.length > 0 ? pre.structuralTarget : wp_block_id) : "";
  if (target_mode === "keep_attention_anchor") {
    const _bind$4 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(obj, "workingPresence");
    if (_bind$4 === undefined) {
    } else {
      const _Some = _bind$4;
      const _wp = _Some;
      if (pre.attentionAnchor.length > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(_wp, "blockId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(pre.attentionAnchor));
      } else {
        _M0MPB3Map6removeGsRPC14json4JsonE(_wp, "blockId");
      }
      _M0MPB3Map3setGsRPC14json4JsonE(obj, "workingPresence", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(_wp));
    }
  }
  const has_explicit = explicit_target.length > 0 || reply_to_msg_id.length > 0;
  const inferred_anchor = !has_explicit ? (pre.attentionAnchor.length > 0 ? pre.attentionAnchor : active_msg_id) : "";
  if (inferred_anchor.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "anchorMessageId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(inferred_anchor));
  }
  const fallback_block_id = work_msg_id.length > 0 ? work_msg_id : reply_to_msg_id.length > 0 ? reply_to_msg_id : pre.lastAnchorBlockId.length > 0 ? pre.lastAnchorBlockId : active_msg_id;
  const restore_offsets = !pre.prevSameChannel && (explicit_target.length === 0 && pre.hasLastAnchor);
  const explicit_phase_since_ok = has_phase_since && (!pre.prevSameChannel || (prev_verb === "idle" || prev_verb === "reading"));
  _M0MPB3Map3setGssE(engine.agent_host_channels, instance_id, channel_id);
  return new _M0TP37xmatrix8hub__mbt12agent__ports21MbtLiveFrameSanitized(_M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(obj)), explicit_target, fallback_block_id, restore_offsets && pre.hasLastCharOffset, restore_offsets && pre.hasLastCharOffset ? pre.lastCharOffset : 0, restore_offsets && pre.hasLastCharEnd, restore_offsets && pre.hasLastCharEnd ? pre.lastCharEnd : 0, explicit_phase_since_ok, explicit_phase_since_ok ? phase_since : 0);
}
function _M0FP37xmatrix8hub__mbt12agent__ports37live__output__build__frame__attention(preserve_waiting, prev_same_channel, prev_verb, channel_id, sanitized, derived_json, now_ms) {
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(derived_json);
  const _bind = [];
  const derived = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const verb = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(derived, "verb"), "idle");
  const keep_waiting = preserve_waiting && (verb === "idle" && (prev_same_channel && prev_verb === "waiting"));
  if (keep_waiting) {
    return _M0FP37xmatrix8hub__mbt12agent__ports37live__output__build__frame__attentionN6recordS6180;
  }
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("focus"));
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(derived, "actor");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _actor = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "actor", _actor);
  }
  const _bind$4 = [];
  const container = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(container, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("channel"));
  _M0MPB3Map3setGsRPC14json4JsonE(container, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "container", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(container));
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "blockId", sanitized.explicitTarget);
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "fallbackBlockId", sanitized.fallbackBlockId);
  const _bind$5 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(derived, "charOffset");
  if (_bind$5.$tag === 1) {
    const _Some = _bind$5;
    const _n = _Some._0;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "charOffset", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_n));
  } else {
    _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(out, "charOffset", sanitized.hasRestoredCharOffset, sanitized.restoredCharOffset);
  }
  const _bind$6 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(derived, "charEnd");
  if (_bind$6.$tag === 1) {
    const _Some = _bind$6;
    const _n = _Some._0;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "charEnd", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_n));
  } else {
    _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(out, "charEnd", sanitized.hasRestoredCharEnd, sanitized.restoredCharEnd);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "verb", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(verb));
  const _bind$7 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(derived, "object");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _s = _Some;
    _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "object", _s);
  }
  const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(derived, "waitingOn");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _x = _Some;
    if (_x.$tag === 0) {
    } else {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "waitingOn", _x);
    }
  }
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__num(out, "explicitSince", sanitized.hasExplicitPhaseSince, sanitized.explicitPhaseSince);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "at", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(now_ms));
  return new _M0TP37xmatrix8hub__mbt12agent__ports29MbtLiveFrameAttentionDecision(false, _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out)));
}
function _M0FP37xmatrix8hub__mbt12agent__ports41live__output__build__instance__live__json(effective_frame_json, instance_id, actor_name, has_current_verb, current_verb, current_since) {
  const _tmp = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(effective_frame_json);
  const _bind = [];
  const out = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "type", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("instance_live"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(instance_id));
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "actorName", actor_name);
  if (has_current_verb && _M0FP37xmatrix8hub__mbt12agent__ports25is__active__working__verb(current_verb)) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "phaseSince", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(current_since));
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports33live__output__plan__seed__resting(engine, instance_id, channel_id, actor_name, default_block_id, has_existing_stream, now_ms) {
  _M0MPB3Map3setGssE(engine.agent_host_channels, instance_id, channel_id);
  if (has_existing_stream) {
    return _M0FP37xmatrix8hub__mbt12agent__ports33live__output__plan__seed__restingN6recordS6219;
  }
  const _bind = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(engine.agent_anchors, instance_id);
  let matching;
  if (_bind === undefined) {
    matching = undefined;
  } else {
    const _Some = _bind;
    const _a = _Some;
    matching = _a.channel_id === channel_id ? _a : undefined;
  }
  let block_id;
  if (matching === undefined) {
    block_id = default_block_id;
  } else {
    const _Some = matching;
    const _a = _Some;
    block_id = _a.block_id;
  }
  if (block_id.length === 0) {
    return _M0FP37xmatrix8hub__mbt12agent__ports33live__output__plan__seed__restingN6recordS6220;
  }
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("rest"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "actor", _M0FP37xmatrix8hub__mbt12agent__ports25build__agent__actor__json(instance_id, actor_name));
  const _bind$3 = [];
  const container = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(container, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("channel"));
  _M0MPB3Map3setGsRPC14json4JsonE(container, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "container", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(container));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "blockId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(block_id));
  if (matching === undefined) {
  } else {
    const _Some = matching;
    const _a = _Some;
    _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(out, "charOffset", _a.has_char_offset, _a.char_offset);
    _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(out, "charEnd", _a.has_char_end, _a.char_end);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "at", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(now_ms));
  return new _M0TP37xmatrix8hub__mbt12agent__ports16MbtAgentRestPlan(true, _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out)));
}
function _M0FP37xmatrix8hub__mbt12agent__ports32live__output__plan__clear__agent(engine, instance_id, channel_id, preserve_resting, has_prev_locus, prev_container_kind, prev_container_id, now_ms) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const container = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(container, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("channel"));
  _M0MPB3Map3setGsRPC14json4JsonE(container, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "container", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(container));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "at", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(now_ms));
  if (!preserve_resting) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("leave"));
    return new _M0TP37xmatrix8hub__mbt12agent__ports16MbtAgentRestPlan(true, _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out)));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("rest"));
  const returning_from_host_page = has_prev_locus && (prev_container_kind === "page" && _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGssE(engine.agent_host_channels, instance_id), "") === channel_id);
  if (returning_from_host_page) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "allowCrossContainerReturn", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(true));
  }
  const prev_same_channel = has_prev_locus && (prev_container_kind === "channel" && prev_container_id === channel_id);
  if (!prev_same_channel) {
    const _bind$3 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports20HeldAgentAnchorEntryE(engine.agent_anchors, instance_id);
    if (_bind$3 === undefined) {
    } else {
      const _Some = _bind$3;
      const _a = _Some;
      if (_a.channel_id === channel_id) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "blockId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(_a.block_id));
        _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(out, "charOffset", _a.has_char_offset, _a.char_offset);
        _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(out, "charEnd", _a.has_char_end, _a.char_end);
      }
    }
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports16MbtAgentRestPlan(true, _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out)));
}
function _M0FP37xmatrix8hub__mbt12agent__ports38live__output__plan__hydrate__attention(entries_json, parsed_records_json, has_live_filter, live_instance_ids) {
  const items = new _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports23MbtHydrateAttentionItemE([], 0);
  let pruned = false;
  let restored = 0;
  const _bind = [];
  const live_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  if (has_live_filter) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < live_instance_ids.length) {
        _M0MPB3Map3setGsbE(live_set, i >>> 0 < live_instance_ids.length ? live_instance_ids[i] : $oob(), true);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const count = entries_json.length < parsed_records_json.length ? entries_json.length : parsed_records_json.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < count) {
      _L: {
        if (restored >= 128) {
          pruned = true;
          break;
        }
        const _bind$2 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(i >>> 0 < entries_json.length ? entries_json[i] : $oob());
        let entry_obj;
        if (_bind$2 === undefined) {
          pruned = true;
          break _L;
        } else {
          const _Some = _bind$2;
          entry_obj = _Some;
        }
        const _bind$3 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(entry_obj, "container");
        let container_obj;
        if (_bind$3 === undefined) {
          pruned = true;
          break _L;
        } else {
          const _Some = _bind$3;
          container_obj = _Some;
        }
        const kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(container_obj, "kind"), "");
        const container_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(container_obj, "id"), "");
        let _tmp$2;
        let _tmp$3;
        const _p = "channel";
        if (!(kind === _p)) {
          const _p$2 = "page";
          _tmp$3 = !(kind === _p$2);
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          _tmp$2 = true;
        } else {
          _tmp$2 = !_M0FP37xmatrix8hub__mbt12agent__ports18bounded__text__str(container_id, 180);
        }
        if (_tmp$2) {
          pruned = true;
          break _L;
        }
        const _bind$4 = _M0FP37xmatrix8hub__mbt12agent__ports16parse__json__obj(i >>> 0 < parsed_records_json.length ? parsed_records_json[i] : $oob());
        let rec_obj;
        if (_bind$4 === undefined) {
          pruned = true;
          break _L;
        } else {
          const _Some = _bind$4;
          rec_obj = _Some;
        }
        const _bind$5 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__obj(rec_obj, "actor");
        let actor_obj;
        if (_bind$5 === undefined) {
          pruned = true;
          break _L;
        } else {
          const _Some = _bind$5;
          actor_obj = _Some;
        }
        const actor_kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(actor_obj, "kind"), "");
        const actor_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(actor_obj, "id"), "");
        let _tmp$4;
        const _p$2 = "agent";
        if (!(actor_kind === _p$2)) {
          _tmp$4 = true;
        } else {
          _tmp$4 = actor_id.length === 0;
        }
        if (_tmp$4) {
          pruned = true;
          break _L;
        }
        if (has_live_filter && !_M0MPB3Map8containsGsbE(live_set, actor_id)) {
          pruned = true;
          break _L;
        }
        const verb = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(rec_obj, "verb"), "idle");
        const block_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(rec_obj, "blockId"), "");
        const since = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(rec_obj, "since"), 0);
        if (verb === "idle" && block_id.length === 0) {
          pruned = true;
          break _L;
        }
        const _bind$6 = [];
        const inp = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(inp, "actor", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(actor_obj));
        const _bind$7 = [];
        const container = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(container, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(kind));
        _M0MPB3Map3setGsRPC14json4JsonE(container, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(container_id));
        _M0MPB3Map3setGsRPC14json4JsonE(inp, "container", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(container));
        const _bind$8 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(rec_obj, "charOffset");
        if (_bind$8.$tag === 1) {
          const _Some = _bind$8;
          const _n = _Some._0;
          _M0MPB3Map3setGsRPC14json4JsonE(inp, "charOffset", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_n));
        }
        const _bind$9 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__num(rec_obj, "charEnd");
        if (_bind$9.$tag === 1) {
          const _Some = _bind$9;
          const _n = _Some._0;
          _M0MPB3Map3setGsRPC14json4JsonE(inp, "charEnd", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(_n));
        }
        _M0MPB3Map3setGsRPC14json4JsonE(inp, "at", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(since));
        if (verb === "idle") {
          _M0MPB3Map3setGsRPC14json4JsonE(inp, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("rest"));
          _M0MPB3Map3setGsRPC14json4JsonE(inp, "blockId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(block_id));
        } else {
          _M0MPB3Map3setGsRPC14json4JsonE(inp, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("focus"));
          _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(inp, "blockId", block_id);
          _M0MPB3Map3setGsRPC14json4JsonE(inp, "verb", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(verb));
          const _bind$10 = _M0FP37xmatrix8hub__mbt12agent__ports14json__get__str(rec_obj, "object");
          if (_bind$10 === undefined) {
          } else {
            const _Some = _bind$10;
            const _s = _Some;
            _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(inp, "object", _s);
          }
          const _bind$11 = _M0MPB3Map3getGsRPC14json4JsonE(rec_obj, "waitingOn");
          if (_bind$11 === undefined) {
          } else {
            const _Some = _bind$11;
            const _x = _Some;
            if (_x.$tag === 0) {
            } else {
              _M0MPB3Map3setGsRPC14json4JsonE(inp, "waitingOn", _x);
            }
          }
          _M0MPB3Map3setGsRPC14json4JsonE(inp, "explicitSince", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(since));
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(items, new _M0TP37xmatrix8hub__mbt12agent__ports23MbtHydrateAttentionItem(actor_id, kind === "channel" ? container_id : "", _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(inp))));
        restored = restored + 1 | 0;
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports23MbtHydrateAttentionPlan(pruned, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt12agent__ports23MbtHydrateAttentionItemE(items.buf, 0, items.len)));
}
function _M0FP37xmatrix8hub__mbt12agent__ports26live__output__record__drop(engine, reason, now_ms) {
  if (reason === "wrongChannel") {
    engine.dropped_wrong_channel = engine.dropped_wrong_channel + 1 | 0;
  } else {
    engine.dropped_invalid = engine.dropped_invalid + 1 | 0;
  }
  if (now_ms - engine.drops_reported_at < 60000) {
    return _M0FP37xmatrix8hub__mbt12agent__ports26live__output__record__dropN6recordS6308;
  }
  engine.drops_reported_at = now_ms;
  const wrong_channel = engine.dropped_wrong_channel;
  const invalid = engine.dropped_invalid;
  engine.dropped_wrong_channel = 0;
  engine.dropped_invalid = 0;
  return new _M0TP37xmatrix8hub__mbt12agent__ports19MbtDropReportEffect(true, wrong_channel, invalid);
}
function _M0FP37xmatrix8hub__mbt12agent__ports39live__output__build__agent__focus__json(engine, instance_id, actor_name, container_kind, container_id, host_channel_id, block_id, has_char_offset, char_offset, has_char_end, char_end, verb, object_str, now_ms) {
  if (container_id.length === 0) {
    return "";
  }
  if (host_channel_id.length > 0) {
    _M0MPB3Map3setGssE(engine.agent_host_channels, instance_id, host_channel_id);
  }
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("focus"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "actor", _M0FP37xmatrix8hub__mbt12agent__ports25build__agent__actor__json(instance_id, actor_name));
  const _bind$2 = [];
  const container = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(container, "kind", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(container_kind.length > 0 ? container_kind : "channel"));
  _M0MPB3Map3setGsRPC14json4JsonE(container, "id", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(container_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "container", _M0FP37xmatrix8hub__mbt12agent__ports9json__obj(container));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "blockId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(block_id));
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(out, "charOffset", has_char_offset, char_offset);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(out, "charEnd", has_char_end, char_end);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "verb", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(verb));
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "object", object_str);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "softRead", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(verb === "reading"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "at", _M0FP37xmatrix8hub__mbt12agent__ports9json__num(now_ms));
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
function _M0FP37xmatrix8hub__mbt12agent__ports31live__output__merge__recipients(watchers, extra) {
  return _M0FP37xmatrix8hub__mbt12agent__ports22merge__unique__strings(watchers, extra);
}
function _M0FP37xmatrix8hub__mbt12agent__ports31block__stream__registry__create() {
  const _bind = [];
  const _tmp = _M0MPB3Map3MapGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(new _M0TPB9ArrayViewGUsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  return new _M0TP37xmatrix8hub__mbt12agent__ports19BlockStreamRegistry(_tmp, _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$2, 0, 0), undefined), new _M0TPB5ArrayGsE([], 0));
}
function _M0FP37xmatrix8hub__mbt12agent__ports27record__live__rev__internal(reg, block_id, live_rev) {
  if (live_rev < 1) {
    return undefined;
  }
  const prev = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(reg.last_live_revs, block_id), 0);
  if (live_rev <= prev) {
    return undefined;
  }
  const is_new = !_M0MPB3Map8containsGsiE(reg.last_live_revs, block_id);
  let _tmp;
  if (is_new) {
    let _tmp$2;
    const _p = reg.last_live_revs;
    if (_p.size >= 512) {
      _tmp$2 = reg.live_rev_order.len > 0;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    const oldest = _M0MPC15array5Array6removeGsE(reg.live_rev_order, 0);
    _M0MPB3Map6removeGsiE(reg.last_live_revs, oldest);
  }
  _M0MPB3Map3setGsiE(reg.last_live_revs, block_id, live_rev);
  if (is_new) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(reg.live_rev_order, block_id);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports32block__stream__record__live__rev(reg, block_id, live_rev) {
  _M0FP37xmatrix8hub__mbt12agent__ports27record__live__rev__internal(reg, block_id, live_rev);
}
function _M0FP37xmatrix8hub__mbt12agent__ports26block__stream__has__active(reg, instance_id) {
  return _M0MPB3Map8containsGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(reg.active, instance_id);
}
function _M0FP37xmatrix8hub__mbt12agent__ports27block__stream__commit__open(reg, input) {
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(reg.active, input.instanceId);
  let streams;
  if (_bind === undefined) {
    const _bind$2 = [];
    const created = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(_bind$2, 0, 0), undefined);
    _M0MPB3Map3setGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(reg.active, input.instanceId, created);
    streams = created;
  } else {
    const _Some = _bind;
    streams = _Some;
  }
  const live_rev = input.hasStateFrameLiveRev ? input.stateFrameLiveRev : input.minLiveRev + 1 | 0;
  _M0MPB3Map3setGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(streams, input.blockId, new _M0TP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntry(input.channelId, input.blockId, input.mode, input.authorLabel, input.placementJson, input.fromJson, input.hasSince, input.since, input.hasBaseBody, input.baseBody, input.hasExpectedEntityVersion, input.expectedEntityVersion, input.principalJson, input.initialText, 0, live_rev, _M0FP37xmatrix8hub__mbt12agent__ports18utf8__byte__length(input.initialText) <= input.maxBodyBytes));
  _M0FP37xmatrix8hub__mbt12agent__ports27record__live__rev__internal(reg, input.blockId, live_rev);
}
function _M0FP37xmatrix8hub__mbt12agent__ports20empty__delta__effect(action) {
  return new _M0TP37xmatrix8hub__mbt12agent__ports25MbtBlockStreamDeltaEffect(action, "", "", "", "", "", 0, false, "", false, 0, "", "", false, 0, 0, "");
}
function _M0FP37xmatrix8hub__mbt12agent__ports36block__stream__handle__delta__result(reg, input) {
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(reg.active, input.instanceId);
  let tracked_opt;
  if (_bind === undefined) {
    tracked_opt = undefined;
  } else {
    const _Some = _bind;
    const _m = _Some;
    tracked_opt = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(_m, input.blockId);
  }
  if (input.resOk && (!input.resDuplicate && input.hasStateFrame)) {
    if (tracked_opt === undefined) {
    } else {
      const _Some = tracked_opt;
      const _tracked = _Some;
      if (input.seq > _tracked.last_seq) {
        _tracked.last_seq = input.seq;
        if (_tracked.mirror_complete) {
          const next_text = `${_tracked.streamed_text}${input.appendText}`;
          if (_M0FP37xmatrix8hub__mbt12agent__ports18utf8__byte__length(next_text) <= input.maxBodyBytes) {
            _tracked.streamed_text = next_text;
          } else {
            _tracked.mirror_complete = false;
          }
        }
        if (input.stateFrameLiveRev > _tracked.last_live_rev) {
          _tracked.last_live_rev = input.stateFrameLiveRev;
        }
      }
    }
    _M0FP37xmatrix8hub__mbt12agent__ports27record__live__rev__internal(reg, input.blockId, input.stateFrameLiveRev);
    return _M0FP37xmatrix8hub__mbt12agent__ports20empty__delta__effect("publish");
  }
  if (!input.resOk && input.resCode === "block_stream_not_open") {
    if (tracked_opt === undefined) {
    } else {
      const _Some = tracked_opt;
      const _tracked = _Some;
      if (_tracked.channel_id === input.channelId && (_tracked.mirror_complete && input.seq === (_tracked.last_seq + 1 | 0))) {
        const next_text = `${_tracked.streamed_text}${input.appendText}`;
        if (_M0FP37xmatrix8hub__mbt12agent__ports18utf8__byte__length(next_text) <= input.maxBodyBytes) {
          const last_rev = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(reg.last_live_revs, input.blockId), 0);
          const min_rev = _tracked.last_live_rev > last_rev ? _tracked.last_live_rev : last_rev;
          return new _M0TP37xmatrix8hub__mbt12agent__ports25MbtBlockStreamDeltaEffect("reopen", _tracked.channel_id, _tracked.block_id, _tracked.author_label, _tracked.mode, next_text, input.seq, _tracked.has_base_body, _tracked.base_body, _tracked.has_expected_entity_version, _tracked.expected_entity_version, _tracked.placement_json, _tracked.from_json, _tracked.has_since, _tracked.since, min_rev, _tracked.principal_json);
        }
      }
    }
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports20empty__delta__effect("none");
}
function _M0FP37xmatrix8hub__mbt12agent__ports36block__stream__commit__delta__reopen(reg, instance_id, block_id, next_text, seq, has_live_rev, live_rev, min_live_rev) {
  const next_rev = has_live_rev ? live_rev : min_live_rev + 1 | 0;
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(reg.active, instance_id);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _m = _Some;
    const _bind$2 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(_m, block_id);
    if (_bind$2 === undefined) {
    } else {
      const _Some$2 = _bind$2;
      const _tracked = _Some$2;
      _tracked.streamed_text = next_text;
      _tracked.last_seq = seq;
      if (next_rev > _tracked.last_live_rev) {
        _tracked.last_live_rev = next_rev;
      }
    }
  }
  _M0FP37xmatrix8hub__mbt12agent__ports27record__live__rev__internal(reg, block_id, next_rev);
}
function _M0FP37xmatrix8hub__mbt12agent__ports35block__stream__check__close__guards(has_final_body, has_raw_say_marker, launch_is_true, summon_mention_count) {
  if (has_final_body && has_raw_say_marker) {
    return _M0FP37xmatrix8hub__mbt12agent__ports35block__stream__check__close__guardsN6recordS6385;
  }
  if (!launch_is_true && (has_final_body && summon_mention_count > 0)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports35block__stream__check__close__guardsN6recordS6386;
  }
  return _M0FP37xmatrix8hub__mbt12agent__ports35block__stream__check__close__guardsN6recordS6387;
}
function _M0FP37xmatrix8hub__mbt12agent__ports39block__stream__prepare__close__recovery(reg, instance_id, block_id, channel_id, res_ok, res_code, has_final_body, final_body, max_body_bytes) {
  let _tmp;
  if (res_ok) {
    _tmp = true;
  } else {
    const _p = "block_stream_not_open";
    _tmp = !(res_code === _p);
  }
  if (_tmp) {
    return _M0FP37xmatrix8hub__mbt12agent__ports39block__stream__prepare__close__recoveryN9none__resS6392;
  }
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(reg.active, instance_id);
  let tracked;
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt12agent__ports39block__stream__prepare__close__recoveryN9none__resS6392;
  } else {
    const _Some = _bind;
    const _m = _Some;
    const _bind$2 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(_m, block_id);
    if (_bind$2 === undefined) {
      return _M0FP37xmatrix8hub__mbt12agent__ports39block__stream__prepare__close__recoveryN9none__resS6392;
    } else {
      const _Some$2 = _bind$2;
      tracked = _Some$2;
    }
  }
  const _p = tracked.channel_id;
  if (!(_p === channel_id)) {
    return _M0FP37xmatrix8hub__mbt12agent__ports39block__stream__prepare__close__recoveryN9none__resS6392;
  }
  let recovery_body;
  if (has_final_body) {
    recovery_body = final_body;
  } else {
    if (tracked.mirror_complete) {
      recovery_body = tracked.streamed_text;
    } else {
      return _M0FP37xmatrix8hub__mbt12agent__ports39block__stream__prepare__close__recoveryN9none__resS6392;
    }
  }
  if (_M0FP37xmatrix8hub__mbt12agent__ports18utf8__byte__length(recovery_body) > max_body_bytes) {
    return _M0FP37xmatrix8hub__mbt12agent__ports39block__stream__prepare__close__recoveryN9none__resS6392;
  }
  const last_rev = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(reg.last_live_revs, block_id), 0);
  const min_rev = tracked.last_live_rev > last_rev ? tracked.last_live_rev : last_rev;
  return new _M0TP37xmatrix8hub__mbt12agent__ports27MbtBlockStreamCloseRecovery(true, tracked.channel_id, tracked.block_id, tracked.author_label, tracked.mode, recovery_body, tracked.has_base_body, tracked.base_body, tracked.has_expected_entity_version, tracked.expected_entity_version, tracked.placement_json, tracked.from_json, tracked.has_since, tracked.since, min_rev, tracked.principal_json);
}
function _M0FP37xmatrix8hub__mbt12agent__ports22block__stream__untrack(reg, instance_id, block_id) {
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(reg.active, instance_id);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _streams = _Some;
    _M0MPB3Map6removeGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryE(_streams, block_id);
    if (_streams.size === 0) {
      _M0MPB3Map6removeGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(reg.active, instance_id);
      return true;
    } else {
      return false;
    }
  }
}
function _M0FP37xmatrix8hub__mbt12agent__ports28block__stream__finish__close(reg, instance_id, block_id, ok, code, has_state_frame, state_frame_live_rev) {
  let cancel_abort;
  const _p = "block_stream_prefix_mismatch";
  if (!(code === _p)) {
    cancel_abort = _M0FP37xmatrix8hub__mbt12agent__ports22block__stream__untrack(reg, instance_id, block_id);
  } else {
    cancel_abort = false;
  }
  if (ok) {
    _M0MPB3Map6removeGsiE(reg.last_live_revs, block_id);
  } else {
    if (has_state_frame) {
      _M0FP37xmatrix8hub__mbt12agent__ports27record__live__rev__internal(reg, block_id, state_frame_live_rev);
    }
  }
  return new _M0TP37xmatrix8hub__mbt12agent__ports25MbtBlockStreamCloseFinish(cancel_abort, ok, has_state_frame);
}
function _M0FP37xmatrix8hub__mbt12agent__ports39block__stream__take__all__for__instance(reg, instance_id) {
  const _bind = _M0MPB3Map3getGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(reg.active, instance_id);
  let streams;
  if (_bind === undefined) {
    return [];
  } else {
    const _Some = _bind;
    streams = _Some;
  }
  _M0MPB3Map6removeGsRPB3MapGsRP37xmatrix8hub__mbt12agent__ports23TrackedBlockStreamEntryEE(reg.active, instance_id);
  const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt12agent__ports19MbtTrackedStreamRefE([], 0);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(streams);
  while (true) {
    const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$2 === undefined) {
      break;
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      const _tracked = _x._1;
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt12agent__ports22HeldHumanPresenceEntryE(out, new _M0TP37xmatrix8hub__mbt12agent__ports19MbtTrackedStreamRef(_tracked.channel_id, _tracked.block_id));
      continue;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8hub__mbt12agent__ports23MbtClearedChannelDraftsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt12agent__ports19MbtTrackedStreamRefE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8hub__mbt12agent__ports34build__block__stream__result__json(input) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "type", _M0FP37xmatrix8hub__mbt12agent__ports9json__str("block_stream_result"));
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "requestId", input.requestId);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.channelId));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "blockId", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.blockId));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "action", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.action));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "ok", _M0FP37xmatrix8hub__mbt12agent__ports10json__bool(input.ok));
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(out, "entityVersion", input.hasEntityVersion, input.entityVersion);
  _M0FP37xmatrix8hub__mbt12agent__ports18map__set__opt__int(out, "sequence", input.hasSequence, input.sequence);
  if (input.hasBody) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "body", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.body));
  }
  if (input.hasNotice) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "notice", _M0FP37xmatrix8hub__mbt12agent__ports9json__str(input.notice));
  }
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "code", input.code);
  _M0FP37xmatrix8hub__mbt12agent__ports23map__set__nonempty__str(out, "error", input.error);
  return _M0FP37xmatrix8hub__mbt12agent__ports15json__stringify(_M0FP37xmatrix8hub__mbt12agent__ports9json__obj(out));
}
export { _M0FP37xmatrix8hub__mbt12agent__ports27edit__wake__tracker__create as editWakeTrackerCreate, _M0FP37xmatrix8hub__mbt12agent__ports27edit__wake__tracker__accept as editWakeTrackerAccept, _M0FP37xmatrix8hub__mbt12agent__ports26plan__catchup__edit__dedup as planCatchupEditDedup, _M0FP37xmatrix8hub__mbt12agent__ports30classify__inbound__frame__lane as classifyInboundFrameLane, _M0FP37xmatrix8hub__mbt12agent__ports31should__ignore__dispatch__frame as shouldIgnoreDispatchFrame, _M0FP37xmatrix8hub__mbt12agent__ports39agent__instance__has__live__replacement as agentInstanceHasLiveReplacement, _M0FP37xmatrix8hub__mbt12agent__ports22has__newer__connection as hasNewerConnection, _M0FP37xmatrix8hub__mbt12agent__ports26same__trace__host__session as sameTraceHostSession, _M0FP37xmatrix8hub__mbt12agent__ports32agent__instance__mention__target as agentInstanceMentionTarget, _M0FP37xmatrix8hub__mbt12agent__ports22validate__run__binding as validateRunBinding, _M0FP37xmatrix8hub__mbt12agent__ports28validate__run__binding__json as validateRunBindingJson, _M0FP37xmatrix8hub__mbt12agent__ports34deduplicate__catchup__output__json as deduplicateCatchupOutputJson, _M0FP37xmatrix8hub__mbt12agent__ports25validate__same__principal as validateSamePrincipal, _M0FP37xmatrix8hub__mbt12agent__ports27delivery__was__authored__by as deliveryWasAuthoredBy, _M0FP37xmatrix8hub__mbt12agent__ports34plan__document__window__recipients as planDocumentWindowRecipients, _M0FP37xmatrix8hub__mbt12agent__ports30plan__channel__message__fanout as planChannelMessageFanout, _M0FP37xmatrix8hub__mbt12agent__ports32normalize__message__sender__json as normalizeMessageSenderJson, _M0FP37xmatrix8hub__mbt12agent__ports34parse__inline__join__channel__json as parseInlineJoinChannelJson, _M0FP37xmatrix8hub__mbt12agent__ports23trace__registry__create as traceRegistryCreate, _M0FP37xmatrix8hub__mbt12agent__ports35trace__registry__remember__terminal as traceRegistryRememberTerminal, _M0FP37xmatrix8hub__mbt12agent__ports33trace__registry__forget__terminal as traceRegistryForgetTerminal, _M0FP37xmatrix8hub__mbt12agent__ports29trace__registry__is__terminal as traceRegistryIsTerminal, _M0FP37xmatrix8hub__mbt12agent__ports30trace__registry__plan__request as traceRegistryPlanRequest, _M0FP37xmatrix8hub__mbt12agent__ports34trace__registry__register__pending as traceRegistryRegisterPending, _M0FP37xmatrix8hub__mbt12agent__ports32trace__registry__finish__pending as traceRegistryFinishPending, _M0FP37xmatrix8hub__mbt12agent__ports37trace__registry__validate__completion as traceRegistryValidateCompletion, _M0FP37xmatrix8hub__mbt12agent__ports35trace__registry__find__oldest__wait as traceRegistryFindOldestWait, _M0FP37xmatrix8hub__mbt12agent__ports44trace__registry__find__requests__for__socket as traceRegistryFindRequestsForSocket, _M0FP37xmatrix8hub__mbt12agent__ports30match__control__switch__target as matchControlSwitchTarget, _M0FP37xmatrix8hub__mbt12agent__ports32resolve__control__switch__option as resolveControlSwitchOption, _M0FP37xmatrix8hub__mbt12agent__ports39evaluate__control__switch__result__json as evaluateControlSwitchResultJson, _M0FP37xmatrix8hub__mbt12agent__ports30plan__turn__interrupt__targets as planTurnInterruptTargets, _M0FP37xmatrix8hub__mbt12agent__ports41format__turn__interrupt__timeout__message as formatTurnInterruptTimeoutMessage, _M0FP37xmatrix8hub__mbt12agent__ports33evaluate__turn__interrupt__result as evaluateTurnInterruptResult, _M0FP37xmatrix8hub__mbt12agent__ports33find__unique__turn__retry__target as findUniqueTurnRetryTarget, _M0FP37xmatrix8hub__mbt12agent__ports42find__unique__switch__continuation__target as findUniqueSwitchContinuationTarget, _M0FP37xmatrix8hub__mbt12agent__ports26find__inbox__wake__targets as findInboxWakeTargets, _M0FP37xmatrix8hub__mbt12agent__ports33find__want__live__output__targets as findWantLiveOutputTargets, _M0FP37xmatrix8hub__mbt12agent__ports33build__trace__request__wire__json as buildTraceRequestWireJson, _M0FP37xmatrix8hub__mbt12agent__ports23plan__rehydrate__action as planRehydrateAction, _M0FP37xmatrix8hub__mbt12agent__ports28agent__stream__author__label as agentStreamAuthorLabel, _M0FP37xmatrix8hub__mbt12agent__ports28block__stream__prepare__open as blockStreamPrepareOpen, _M0FP37xmatrix8hub__mbt12agent__ports34build__agent__stream__sender__json as buildAgentStreamSenderJson, _M0FP37xmatrix8hub__mbt12agent__ports38build__block__stream__open__plan__json as buildBlockStreamOpenPlanJson, _M0FP37xmatrix8hub__mbt12agent__ports43build__block__stream__reopen__request__json as buildBlockStreamReopenRequestJson, _M0FP37xmatrix8hub__mbt12agent__ports42build__block__stream__close__payload__json as buildBlockStreamClosePayloadJson, _M0FP37xmatrix8hub__mbt12agent__ports37build__append__as__run__command__json as buildAppendAsRunCommandJson, _M0FP37xmatrix8hub__mbt12agent__ports36build__stall__notice__payloads__json as buildStallNoticePayloadsJson, _M0FP37xmatrix8hub__mbt12agent__ports42postgres__port__state__take__stall__notice as postgresPortStateTakeStallNotice, _M0FP37xmatrix8hub__mbt12agent__ports37build__stall__recovery__command__json as buildStallRecoveryCommandJson, _M0FP37xmatrix8hub__mbt12agent__ports39build__activity__append__payloads__json as buildActivityAppendPayloadsJson, _M0FP37xmatrix8hub__mbt12agent__ports32validate__live__instance__status as validateLiveInstanceStatus, _M0FP37xmatrix8hub__mbt12agent__ports27validate__live__run__status as validateLiveRunStatus, _M0FP37xmatrix8hub__mbt12agent__ports31build__auth__run__binding__json as buildAuthRunBindingJson, _M0FP37xmatrix8hub__mbt12agent__ports39build__history__observable__event__json as buildHistoryObservableEventJson, _M0FP37xmatrix8hub__mbt12agent__ports46build__parameter__control__result__entry__json as buildParameterControlResultEntryJson, _M0FP37xmatrix8hub__mbt12agent__ports40build__withdraw__question__command__json as buildWithdrawQuestionCommandJson, _M0FP37xmatrix8hub__mbt12agent__ports35build__unregister__transition__json as buildUnregisterTransitionJson, _M0FP37xmatrix8hub__mbt12agent__ports29postgres__port__state__create as postgresPortStateCreate, _M0FP37xmatrix8hub__mbt12agent__ports37postgres__port__state__check__resting as postgresPortStateCheckResting, _M0FP37xmatrix8hub__mbt12agent__ports37postgres__port__state__clear__resting as postgresPortStateClearResting, _M0FP37xmatrix8hub__mbt12agent__ports39postgres__port__state__forget__instance as postgresPortStateForgetInstance, _M0FP37xmatrix8hub__mbt12agent__ports41postgres__port__state__get__stall__notice as postgresPortStateGetStallNotice, _M0FP37xmatrix8hub__mbt12agent__ports41postgres__port__state__set__stall__notice as postgresPortStateSetStallNotice, _M0FP37xmatrix8hub__mbt12agent__ports50postgres__port__state__plan__presentation__persist as postgresPortStatePlanPresentationPersist, _M0FP37xmatrix8hub__mbt12agent__ports51postgres__port__state__commit__presentation__digest as postgresPortStateCommitPresentationDigest, _M0FP37xmatrix8hub__mbt12agent__ports41should__observe__quota__from__usage__json as shouldObserveQuotaFromUsageJson, _M0FP37xmatrix8hub__mbt12agent__ports36should__clear__active__stall__notice as shouldClearActiveStallNotice, _M0FP37xmatrix8hub__mbt12agent__ports35classify__transport__offline__error as classifyTransportOfflineError, _M0FP37xmatrix8hub__mbt12agent__ports24validate__refresh__claim as validateRefreshClaim, _M0FP37xmatrix8hub__mbt12agent__ports31should__claim__connect__version as shouldClaimConnectVersion, _M0FP37xmatrix8hub__mbt12agent__ports36classify__connect__transition__error as classifyConnectTransitionError, _M0FP37xmatrix8hub__mbt12agent__ports34evaluate__connect__error__recovery as evaluateConnectErrorRecovery, _M0FP37xmatrix8hub__mbt12agent__ports29build__connected__agent__json as buildConnectedAgentJson, _M0FP37xmatrix8hub__mbt12agent__ports24validate__bound__channel as validateBoundChannel, _M0FP37xmatrix8hub__mbt12agent__ports39validate__agent__append__envelope__keys as validateAgentAppendEnvelopeKeys, _M0FP37xmatrix8hub__mbt12agent__ports37validate__channel__activity__envelope as validateChannelActivityEnvelope, _M0FP37xmatrix8hub__mbt12agent__ports25plan__activity__placement as planActivityPlacement, _M0FP37xmatrix8hub__mbt12agent__ports32validate__withdraw__question__id as validateWithdrawQuestionId, _M0FP37xmatrix8hub__mbt12agent__ports32validate__settle__queued__switch as validateSettleQueuedSwitch, _M0FP37xmatrix8hub__mbt12agent__ports35validate__parameter__control__input as validateParameterControlInput, _M0FP37xmatrix8hub__mbt12agent__ports27validate__inbox__ack__input as validateInboxAckInput, _M0FP37xmatrix8hub__mbt12agent__ports24plan__usage__limit__hold as planUsageLimitHold, _M0FP37xmatrix8hub__mbt12agent__ports33plan__turn__failure__post__commit as planTurnFailurePostCommit, _M0FP37xmatrix8hub__mbt12agent__ports37should__check__repeat__before__append as shouldCheckRepeatBeforeAppend, _M0FP37xmatrix8hub__mbt12agent__ports34format__parameter__control__notice as formatParameterControlNotice, _M0FP37xmatrix8hub__mbt12agent__ports32plan__join__birth__metrics__json as planJoinBirthMetricsJson, _M0FP37xmatrix8hub__mbt12agent__ports26plan__replay__metric__json as planReplayMetricJson, _M0FP37xmatrix8hub__mbt12agent__ports21live__watches__create as liveWatchesCreate, _M0FP37xmatrix8hub__mbt12agent__ports28live__watches__hydrate__json as liveWatchesHydrateJson, _M0FP37xmatrix8hub__mbt12agent__ports20live__watches__grant as liveWatchesGrant, _M0FP37xmatrix8hub__mbt12agent__ports18live__watches__has as liveWatchesHas, _M0FP37xmatrix8hub__mbt12agent__ports25live__watches__can__write as liveWatchesCanWrite, _M0FP37xmatrix8hub__mbt12agent__ports34live__watches__can__renew__locally as liveWatchesCanRenewLocally, _M0FP37xmatrix8hub__mbt12agent__ports23live__watches__watchers as liveWatchesWatchers, _M0FP37xmatrix8hub__mbt12agent__ports28live__watches__remaining__ms as liveWatchesRemainingMs, _M0FP37xmatrix8hub__mbt12agent__ports28live__watches__forget__space as liveWatchesForgetSpace, _M0FP37xmatrix8hub__mbt12agent__ports20bounded__text__check as boundedTextCheck, _M0FP37xmatrix8hub__mbt12agent__ports33parse__channel__live__watch__json as parseChannelLiveWatchJson, _M0FP37xmatrix8hub__mbt12agent__ports32parse__live__output__frame__json as parseLiveOutputFrameJson, _M0FP37xmatrix8hub__mbt12agent__ports20live__output__create as liveOutputCreate, _M0FP37xmatrix8hub__mbt12agent__ports34live__output__forget__block__state as liveOutputForgetBlockState, _M0FP37xmatrix8hub__mbt12agent__ports33live__output__probe__block__state as liveOutputProbeBlockState, _M0FP37xmatrix8hub__mbt12agent__ports39live__output__apply__block__state__json as liveOutputApplyBlockStateJson, _M0FP37xmatrix8hub__mbt12agent__ports43live__output__block__state__snapshots__json as liveOutputBlockStateSnapshotsJson, _M0FP37xmatrix8hub__mbt12agent__ports43live__output__active__human__presence__json as liveOutputActiveHumanPresenceJson, _M0FP37xmatrix8hub__mbt12agent__ports39live__output__list__drafts__for__expiry as liveOutputListDraftsForExpiry, _M0FP37xmatrix8hub__mbt12agent__ports34live__output__active__drafts__json as liveOutputActiveDraftsJson, _M0FP37xmatrix8hub__mbt12agent__ports48live__output__active__human__editing__block__ids as liveOutputActiveHumanEditingBlockIds, _M0FP37xmatrix8hub__mbt12agent__ports42live__output__probe__prev__human__presence as liveOutputProbePrevHumanPresence, _M0FP37xmatrix8hub__mbt12agent__ports42live__output__apply__human__presence__json as liveOutputApplyHumanPresenceJson, _M0FP37xmatrix8hub__mbt12agent__ports39live__output__apply__human__draft__json as liveOutputApplyHumanDraftJson, _M0FP37xmatrix8hub__mbt12agent__ports34live__output__clear__human__drafts as liveOutputClearHumanDrafts, _M0FP37xmatrix8hub__mbt12agent__ports46live__output__clear__human__draft__for__commit as liveOutputClearHumanDraftForCommit, _M0FP37xmatrix8hub__mbt12agent__ports38live__output__should__release__editing as liveOutputShouldReleaseEditing, _M0FP37xmatrix8hub__mbt12agent__ports39live__output__set__agent__host__channel as liveOutputSetAgentHostChannel, _M0FP37xmatrix8hub__mbt12agent__ports39live__output__get__agent__host__channel as liveOutputGetAgentHostChannel, _M0FP37xmatrix8hub__mbt12agent__ports32live__output__sync__agent__locus as liveOutputSyncAgentLocus, _M0FP37xmatrix8hub__mbt12agent__ports32live__output__get__agent__anchor as liveOutputGetAgentAnchor, _M0FP37xmatrix8hub__mbt12agent__ports43live__output__route__attention__event__json as liveOutputRouteAttentionEventJson, _M0FP37xmatrix8hub__mbt12agent__ports36live__output__pre__plan__frame__json as liveOutputPrePlanFrameJson, _M0FP37xmatrix8hub__mbt12agent__ports35live__output__sanitize__frame__json as liveOutputSanitizeFrameJson, _M0FP37xmatrix8hub__mbt12agent__ports37live__output__build__frame__attention as liveOutputBuildFrameAttention, _M0FP37xmatrix8hub__mbt12agent__ports41live__output__build__instance__live__json as liveOutputBuildInstanceLiveJson, _M0FP37xmatrix8hub__mbt12agent__ports33live__output__plan__seed__resting as liveOutputPlanSeedResting, _M0FP37xmatrix8hub__mbt12agent__ports32live__output__plan__clear__agent as liveOutputPlanClearAgent, _M0FP37xmatrix8hub__mbt12agent__ports38live__output__plan__hydrate__attention as liveOutputPlanHydrateAttention, _M0FP37xmatrix8hub__mbt12agent__ports26live__output__record__drop as liveOutputRecordDrop, _M0FP37xmatrix8hub__mbt12agent__ports39live__output__build__agent__focus__json as liveOutputBuildAgentFocusJson, _M0FP37xmatrix8hub__mbt12agent__ports31live__output__merge__recipients as liveOutputMergeRecipients, _M0FP37xmatrix8hub__mbt12agent__ports31block__stream__registry__create as blockStreamRegistryCreate, _M0FP37xmatrix8hub__mbt12agent__ports32block__stream__record__live__rev as blockStreamRecordLiveRev, _M0FP37xmatrix8hub__mbt12agent__ports26block__stream__has__active as blockStreamHasActive, _M0FP37xmatrix8hub__mbt12agent__ports27block__stream__commit__open as blockStreamCommitOpen, _M0FP37xmatrix8hub__mbt12agent__ports36block__stream__handle__delta__result as blockStreamHandleDeltaResult, _M0FP37xmatrix8hub__mbt12agent__ports36block__stream__commit__delta__reopen as blockStreamCommitDeltaReopen, _M0FP37xmatrix8hub__mbt12agent__ports35block__stream__check__close__guards as blockStreamCheckCloseGuards, _M0FP37xmatrix8hub__mbt12agent__ports39block__stream__prepare__close__recovery as blockStreamPrepareCloseRecovery, _M0FP37xmatrix8hub__mbt12agent__ports22block__stream__untrack as blockStreamUntrack, _M0FP37xmatrix8hub__mbt12agent__ports28block__stream__finish__close as blockStreamFinishClose, _M0FP37xmatrix8hub__mbt12agent__ports39block__stream__take__all__for__instance as blockStreamTakeAllForInstance, _M0FP37xmatrix8hub__mbt12agent__ports34build__block__stream__result__json as buildBlockStreamResultJson }
//# sourceMappingURL=agent_ports.js.map
