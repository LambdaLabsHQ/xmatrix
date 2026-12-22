// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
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
function _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry(param0, param1, param2) {
  this.code = param0;
  this.en = param1;
  this.zh = param2;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry(param0, param1) {
  this.code = param0;
  this.text = param1;
}
function _M0DTPC16option6OptionGdE4None() {}
_M0DTPC16option6OptionGdE4None.prototype.$tag = 0;
var _M0DTPC16option6OptionGdE4None__ = new _M0DTPC16option6OptionGdE4None();
function _M0DTPC16option6OptionGdE4Some(param0) {
  this._0 = param0;
}
_M0DTPC16option6OptionGdE4Some.prototype.$tag = 1;
function _M0TP37xmatrix13protocol__mbt15collab__routing18MbtBirthplaceDelta(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.identityChanged = param0;
  this.configChanged = param1;
  this.modelChanged = param2;
  this.modelCleared = param3;
  this.effortChanged = param4;
  this.effortCleared = param5;
  this.goalChanged = param6;
  this.goalCleared = param7;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing21MbtBlockFlushDecision(param0, param1, param2, param3) {
  this.action = param0;
  this.useCurrentBody = param1;
  this.holdsCommands = param2;
  this.allowAutoSummon = param3;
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
function $compare_int(a, b) {
  return (a >= b) - (a <= b);
}
function _M0TPB5ArrayGRPC14json4JsonE(param0, param1) {
  this.buf = param0;
  this.len = param1;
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
function _M0TPB3MapGssE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB5EntryGsiE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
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
function _M0TP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResult(param0, param1, param2, param3, param4, param5, param6) {
  this.ok = param0;
  this.isValidationError = param1;
  this.errorReason = param2;
  this.errorMessage = param3;
  this.hasFutureObservedMs = param4;
  this.futureObservedMs = param5;
  this.valueJson = param6;
}
function $i64_trunc_f64(a) {
  if (Number.isNaN(a)) return 0n;
  if (a >= 9223372036854775807) return 9223372036854775807n;
  if (a <= -9223372036854775808) return 9223372036854775808n;
  return BigInt.asUintN(64, BigInt(Math.trunc(a)));
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing24MbtRefusalCandidateInputE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing28MbtRefusalAttributionSummary(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11) {
  this.wantedUnresolved = param0;
  this.candidateCount = param1;
  this.usedUpCount = param2;
  this.hasAccountUsedUp = param3;
  this.distinctUsedUpScopes = param4;
  this.soleCandidateIsAccount = param5;
  this.soleCandidateIndex = param6;
  this.soleCandidateScope = param7;
  this.firstUsedUpIsAccount = param8;
  this.firstUsedUpIndex = param9;
  this.firstUsedUpScope = param10;
  this.accountUsedUpIndex = param11;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing20MbtMergeWindowResult(param0, param1) {
  this.usedPercent = param0;
  this.refused = param1;
}
function _M0DTPB6ResultGUssERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGUssERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGUssERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGUssERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE2Ok.prototype.$tag = 1;
function _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE2Ok.prototype.$tag = 1;
function _M0TPB5ArrayGUssEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequest(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10) {
  this.requestId = param0;
  this.connectionEpoch = param1;
  this.targets = param2;
  this.windowLabels = param3;
  this.quotaAccount = param4;
  this.fresh = param5;
  this.accountBalance = param6;
  this.accountVerdictOnly = param7;
  this.scopedQuotaUsages = param8;
  this.accessGrants = param9;
  this.resetCredits = param10;
}
function _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE2Ok.prototype.$tag = 1;
function _M0TPB9ArrayViewGsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE2Ok.prototype.$tag = 1;
function _M0TP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccount(param0, param1, param2, param3, param4) {
  this.json = param0;
  this.allowed = param1;
  this.hasBalance = param2;
  this.balance = param3;
  this.unlimited = param4;
}
function _M0TPB9ArrayViewGUssEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing15MbtProblemWords(param0, param1, param2) {
  this.title = param0;
  this.explanation = param1;
  this.steps = param2;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing18MbtProblemRowEntry(param0, param1, param2) {
  this.code = param0;
  this.en = param1;
  this.zh = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntryE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing22MbtStoredFailureReason(param0, param1, param2, param3, param4, param5, param6) {
  this.code = param0;
  this.detail = param1;
  this.hasColonDetail = param2;
  this.allTokenChars = param3;
  this.hasSeparator = param4;
  this.isUpperCode = param5;
  this.isLowerWord = param6;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing19TokenizeAttrsResult(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.machine = param0;
  this.model = param1;
  this.effort = param2;
  this.repo = param3;
  this.pwd = param4;
  this.goal = param5;
  this.parameters = param6;
  this.attrKeys = param7;
  this.error = param8;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing19MbtCollabParamEntryE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing19MbtCollabParseError(param0, param1, param2) {
  this.line = param0;
  this.text = param1;
  this.message = param2;
}
function _M0TPB8MutLocalGOsE(param0) {
  this.val = param0;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing19MbtCollabParamEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing19MbtCollabParamEntry(param0, param1) {
  this.key = param0;
  this.value = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing13MbtCollabFactE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing19MbtCollabParseErrorE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing13MbtCollabFact(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12) {
  this.agent = param0;
  this.hasOrdinal = param1;
  this.ordinal = param2;
  this.instanceId = param3;
  this.machine = param4;
  this.model = param5;
  this.effort = param6;
  this.repo = param7;
  this.pwd = param8;
  this.goal = param9;
  this.parameters = param10;
  this.hasSourceLine = param11;
  this.sourceLine = param12;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing20MbtCollabParseResult(param0, param1) {
  this.facts = param0;
  this.errors = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing13MbtCollabFactE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing19MbtCollabParseErrorE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing24MbtCollabSelfParseResult(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.isSelf = param0;
  this.machine = param1;
  this.model = param2;
  this.effort = param3;
  this.repo = param4;
  this.pwd = param5;
  this.goal = param6;
  this.errors = param7;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing18MbtCollabSlotDelta(param0, param1, param2, param3, param4, param5, param6) {
  this.identityChanged = param0;
  this.configChanged = param1;
  this.modelChanged = param2;
  this.modelCleared = param3;
  this.effortChanged = param4;
  this.effortCleared = param5;
  this.goalChanged = param6;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing13MbtSpanOffsetE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing13MbtSpanOffset(param0, param1) {
  this.start = param0;
  this.end = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing13MbtSpanOffsetE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing17MbtWrittenCommandE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing17MbtWrittenCommandE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing23MbtBlockCommandDiffCore(param0, param1, param2, param3, param4, param5, param6) {
  this.pending = param0;
  this.deleted = param1;
  this.hasPending = param2;
  this.hasDeleted = param3;
  this.projectedRaw = param4;
  this.needsTrimEnd = param5;
  this.needsIncompleteCheck = param6;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing21MbtAgentInboxWakeSpec(param0, param1, param2) {
  this.wakeKind = param0;
  this.targetInstanceId = param1;
  this.sourceBlockId = param2;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing26MbtNormalizeActivityResult(param0, param1, param2, param3) {
  this.ok = param0;
  this.errorReason = param1;
  this.diffStepLens = param2;
  this.valueJson = param3;
}
function _M0TPB9ArrayViewGiE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGUsssRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing24MbtDefaultCatalogIndices(param0, param1) {
  this.explicitDefaultIndex = param0;
  this.paramModelIndex = param1;
}
function _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing22MbtRoutingDecisionCopy(param0, param1) {
  this.verdict = param0;
  this.rule = param1;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing23MbtJsonValidationResult(param0, param1, param2) {
  this.ok = param0;
  this.errorMessage = param1;
  this.valueJson = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing17MbtRawQuotaWindowE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing17MbtRawQuotaWindow(param0, param1, param2) {
  this.percent = param0;
  this.hasResetMs = param1;
  this.resetMs = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing17MbtRawQuotaWindowE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing23MbtProviderUsageExtract(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11) {
  this.ok = param0;
  this.hasRawObserved = param1;
  this.rawObservedMs = param2;
  this.hasScopedObserved = param3;
  this.rawScopedObservedMs = param4;
  this.hasAllowed = param5;
  this.allowed = param6;
  this.hasQuotaUsagesNonEmpty = param7;
  this.accountWindows = param8;
  this.scopedWindows = param9;
  this.allNamedScopedWindows = param10;
  this.holds = param11;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReading(param0, param1) {
  this.remaining = param0;
  this.expires = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB8MutLocalGbE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGdE(param0) {
  this.val = param0;
}
function _M0TP37xmatrix13protocol__mbt15collab__routing21MbtQuotaExpirySummary(param0, param1, param2, param3, param4, param5) {
  this.hasAccount = param0;
  this.accountMinBp = param1;
  this.hasScoped = param2;
  this.scopedMinBp = param3;
  this.hasHold = param4;
  this.expires = param5;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS550GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4nextN6constrS551GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4IterN6constrS560GUsRPC14json4JsonEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1408 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1409 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1410 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1411 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1412 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1413 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1414 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1415 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1416 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1417 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1418 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1419 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1420 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1421 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1422 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1423 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1424 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1425 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1426 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1427 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1428 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1429 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1430 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1431 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1432 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1433 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1434 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1435 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1436 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1437 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1438 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1439 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1440 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1441 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1442 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1443 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1444 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1445 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1446 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1447 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1448 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1449 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1450 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1451 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1452 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1453 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1454 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1455 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1456 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1457 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1458 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1459 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1460 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1461 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1462 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1463 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1464 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1465 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1466 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1467 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1468 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS1408, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1409, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1410, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1411, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1412, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1413, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1414, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1415, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1416, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1417, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1418, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1419, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1420, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1421, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1422, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1423, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1424, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1425, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1426, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1427, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1428, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1429, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1430, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1431, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1432, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1433, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1434, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1435, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1436, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1437, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1438, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1439, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1440, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1441, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1442, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1443, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1444, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1445, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1446, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1447, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1448, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1449, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1450, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1451, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1452, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1453, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1454, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1455, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1456, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1457, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1458, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1459, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1460, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1461, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1462, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1463, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1464, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1465, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1466, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1467, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1468];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS1634 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS1915 = 0n;
var _M0FP37xmatrix13protocol__mbt15collab__routing14json__as__boolN6constrS2562 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing14json__as__boolN6constrS2563 = false;
var _M0FP37xmatrix13protocol__mbt15collab__routing28wake__extra__causes__entriesN6recordS3245 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("instance_not_found", "This Agent Instance is gone.", "这个 Agent 实例已经不在了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing28wake__extra__causes__entriesN6recordS3246 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("registration_reborn_unregistered", "This Agent is no longer registered, so it can't wake.", "这个 Agent 已经取消登记，没法唤醒。");
var _M0FP37xmatrix13protocol__mbt15collab__routing28wake__extra__causes__entriesN6recordS3247 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("registration_reborn_not_registered", "This Agent is not registered, so it can't wake.", "这个 Agent 没有登记，没法唤醒。");
var _M0FP37xmatrix13protocol__mbt15collab__routing28wake__extra__causes__entriesN6recordS3248 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("registration_reborn_repo_pool_invalid", "This Agent's repository pool is invalid, so it can't wake.", "这个 Agent 的仓库池无效，没法唤醒。");
var _M0FP37xmatrix13protocol__mbt15collab__routing28wake__extra__causes__entriesN6recordS3249 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("handoff_source_transferred", "This Instance was already handed off.", "这个实例已经交接出去了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3250 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("reborn_source_changed", "原来的实例绑定变了（Run、频道编号、电脑、工作目录或会话）。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3251 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("reborn_source_fenced", "原来的实例已被删除、转移或取消。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3252 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("reborn_expired", "在原来的停止与恢复完成前，恢复已超时。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3253 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("forbidden", "当前权限不允许这次恢复。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3254 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("not_found", "原来的恢复目标已经不可用。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3255 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("channel_not_found", "频道不可用，或访问已被移除。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3256 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("channel_archived", "频道已归档。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3257 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("invalid_runtime_request", "恢复请求与所需的执行绑定不一致。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3258 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("reborn_stop_rejected", "后台拒绝了停止原执行的请求。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3259 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("reborn_stop_status_rejected", "无权读取原停止结果。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3260 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("reborn_stop_failed", "停止原执行失败了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3261 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("reborn_spawn_rejected", "xMatrix 或后台拒绝了恢复原会话的请求。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3262 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("reborn_spawn_status_rejected", "无权读取恢复结果。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3263 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("reborn_spawn_failed", "恢复原会话失败了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3264 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("reborn_internal_error", "xMatrix 没法记录后继，再试也会同样失败。");
var _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3265 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("reborn_failed", "恢复没能完成。");
var _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3266 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("timeout", "xMatrix did not answer within the decision budget.", "xMatrix 在判定时限内没有响应。");
var _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3267 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("jev_aborted", "xMatrix did not answer within the decision budget.", "xMatrix 在判定时限内没有响应。");
var _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3268 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("jev_invalid_input", "xMatrix rejected the decision input.", "xMatrix 拒绝了这次判定请求。");
var _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3269 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("jev_customer_verification_required", "The routing model account requires customer verification.", "路由模型的服务商账号需要先完成验证。");
var _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3270 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("jev_auth_failed", "Routing model authentication failed.", "路由模型的服务商认证失败。");
var _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3271 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("jev_permission_denied", "xMatrix denied permission for this decision.", "xMatrix 拒绝了这次判定权限。");
var _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3272 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("jev_rate_limited", "xMatrix rate-limited the decision.", "这次判定被服务商限流了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3273 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("jev_evaluation_failed", "xMatrix reported an evaluation failure.", "xMatrix 在路由评估时失败了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3274 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("invalid_answer", "xMatrix returned an answer that did not name a listed environment.", "xMatrix 返回的结果不在候选运行环境中。");
var _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3275 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("evaluator_unconfigured", "No routing model is configured on this Hub.", "当前 Hub 没有配置路由模型。");
var _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3276 = new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtBilingualEntry("internal_error", "The Hub failed while preparing or reading the decision.", "Hub 在准备或读取判定结果时出错了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing32activity__resolve__message__kindN6constrS4090 = "xmatrix.activity";
var _M0FP37xmatrix13protocol__mbt15collab__routing32activity__resolve__message__kindN6constrS4091 = "xmatrix.quiet";
var _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5031 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("timeout", "xMatrix did not answer within the decision budget.");
var _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5032 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("jev_aborted", "xMatrix did not answer within the decision budget.");
var _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5033 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("jev_invalid_input", "xMatrix rejected the decision input.");
var _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5034 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("jev_customer_verification_required", "The routing model account requires customer verification.");
var _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5035 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("jev_auth_failed", "Routing model authentication failed.");
var _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5036 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("jev_permission_denied", "xMatrix denied permission for this decision.");
var _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5037 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("jev_rate_limited", "xMatrix rate-limited the decision.");
var _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5038 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("jev_evaluation_failed", "xMatrix reported an evaluation failure.");
var _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5039 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("invalid_answer", "xMatrix returned an answer that did not name a listed environment.");
var _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5040 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("evaluator_unconfigured", "No routing model is configured on this Hub.");
var _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5041 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("internal_error", "The Hub failed while preparing or reading the decision.");
var _M0FPC28internal7strconv17parse__scientificN8exp__numS1506 = 0n;
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FP37xmatrix13protocol__mbt15collab__routing25read__quota__windows__arrN6constrS2667 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2839 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2840 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2841 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2842 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2843 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2844 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2845 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2846 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__account__valN6constrS2949 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__account__valN6constrS2950 = false;
var _M0FP37xmatrix13protocol__mbt15collab__routing35quota__probe__parse__response__jsonN6constrS3011 = "provider_api";
var _M0FP37xmatrix13protocol__mbt15collab__routing35quota__probe__parse__response__jsonN6constrS3012 = false;
var _M0FP37xmatrix13protocol__mbt15collab__routing35quota__probe__parse__response__jsonN6constrS3013 = new _M0DTPC16option6OptionGdE4Some(0);
var _M0FP37xmatrix13protocol__mbt15collab__routing35quota__probe__parse__response__jsonN6constrS3014 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3138 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_parameter_unavailable", "没有哪个可用的运行程序支持你指定的参数和取值。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3139 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_selection_failed", "xMatrix 没能选出运行环境。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3140 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_selection_failed", "选择启动参数失败了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3141 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_constraints_invalid", "你指定的参数和选中的运行环境对不上。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3142 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_models_empty", "按选中的环境和你指定的参数，没有剩下可用的模型或推理强度。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3143 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_workspaces_empty", "按选中的环境和你指定的参数，没有剩下获准使用的仓库或目录。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3144 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_catalog_invalid", "启动参数清单无效，或者超出了上限。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3145 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_catalog_unavailable", "读不到选中环境的启动参数清单。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3146 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_invalid_answer", "xMatrix 在选择启动参数时返回了无效结果。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3147 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_jev_aborted", "xMatrix 选择启动参数超时了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3148 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_jev_invalid_input", "xMatrix 拒绝了这次启动参数请求。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3149 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_jev_customer_verification_required", "路由模型的服务商需要先完成账号验证。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3150 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_jev_auth_failed", "路由模型的服务商认证失败。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3151 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_jev_permission_denied", "路由模型的服务商拒绝了这次请求。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3152 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_jev_rate_limited", "路由模型的服务商限流了这次请求。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3153 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_parameter_jev_evaluation_failed", "路由模型的服务商在选择启动参数时出错了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3154 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_evidence_unavailable", "没能保存这次判断的记录。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3155 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_evidence_unavailable", "没能保存这次判断的记录。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3156 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_context_unavailable", "读不到这个对话的内容，还没开始选择。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3157 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_environment_selection_failed", "xMatrix 没能选出一台已接入的电脑。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3158 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_parameter_selection_failed", "已经选好电脑，但选择启动参数失败了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3159 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_selection_failed", "选择电脑或启动参数失败了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3160 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_selection_unconfigured", "这里还没有为已接入的电脑配置路由。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3161 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_selection_invalid", "xMatrix 的选择已经和你获准使用的资源对不上了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3162 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_not_found", "没有哪台已接入的电脑能用获准的模型和工作目录运行这次调用。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3163 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_candidates_limit", "匹配这次调用的电脑太多了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3164 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_machine_unavailable", "你指定的电脑上没有这个 Agent。可以在 Agents 页面或用 xmatrix agent list 查看每台电脑能跑哪些 Agent。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3165 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_machine_ambiguous", "不止一个人有同名的电脑；请通过电脑主人的 Agent 来指定。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3166 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_harness_unavailable", "没有哪台电脑能在其余条件下运行你指定的程序。可以在 Agents 页面或用 xmatrix agent list 查看每台电脑能跑哪些 Agent。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3167 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_harness_refused", "出于隐私与凭证边界原因，xMatrix 明确拒绝运行该程序（详见 https://xmatrix.page/docs/agents#unsupported-harnesses）。请改用其他受支持的 Agent。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3168 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_model_unavailable", "没有哪台电脑能在其余条件下提供你指定的模型。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3169 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_effort_unavailable", "没有哪台电脑能在其余条件下提供你指定的推理强度。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3170 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_directory_unavailable", "你指定的目录没有对任何符合其余条件的电脑开放。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3171 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_quota_exhausted", "能运行它的 Agent 都用完了服务商额度。换一个 Agent，或者等额度重置后再发一次消息。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3172 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_machine_not_auto_assigned", "只有主人设为「不自动分配」的电脑能运行它；用 machine:<名字> 指定一台（xmatrix agent list 会标出这些电脑）。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3173 = { _0: "invalid_answer", _1: "返回了无效的结果" };
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3174 = { _0: "jev_aborted", _1: "超时了" };
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3175 = { _0: "jev_invalid_input", _1: "拒绝了这次判断请求" };
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3176 = { _0: "jev_customer_verification_required", _1: "需要先完成服务商账号验证" };
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3177 = { _0: "jev_auth_failed", _1: "服务商认证失败" };
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3178 = { _0: "jev_permission_denied", _1: "被服务商拒绝了" };
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3179 = { _0: "jev_rate_limited", _1: "被服务商限流了" };
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3180 = { _0: "jev_evaluation_failed", _1: "在服务商那边失败了" };
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3181 = { _0: "environment", _1: "选择电脑" };
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3182 = { _0: "parameter", _1: "选择启动参数" };
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3183 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_runtime_unknown", "这个 Agent 没有声明启动命令，它的程序也没有 Hub 预设的运行方式。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3184 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_launch_rejected", "按当前的配置或权限，这次调用没法启动。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3185 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_workspace_or_daemon_unavailable", "选中电脑上的 xMatrix 后台或工作目录现在不可用。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3186 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_daemon_offline", "运行这个 Agent 的电脑离线了。打开那台电脑并启动 xMatrix，再发一次消息。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3187 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_harness_outdated", "那台电脑上的 Agent 程序版本太旧，xMatrix 用不了。在那台电脑上更新后再试。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3188 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_workspace_not_configured", "选中的 Agent 没有为这次启动配置工作目录。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3189 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_workspace_constraint_mismatch", "选中的工作目录不符合这次调用要求的仓库或目录。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3190 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_workspaces_limit", "匹配这次调用的工作目录太多了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3191 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_invocation_target_mismatch", "选中的 Agent 和你 @ 的不是同一个。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3192 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_source_changed", "启动还没准备好时，原消息被改过了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3193 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_environment_changed", "启动还没准备好时，选中的电脑变了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3194 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_launch_changed", "这次召唤的配置和正在启动的那次不一致。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3195 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_launch_aborted", "启动在准备好之前被中止了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3196 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_launch_recovery_unavailable", "这次调用之前的启动没法恢复。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3197 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("invalid_registration_launch", "这次启动请求无效。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3198 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("invalid_registration_repository", "仓库地址无效。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3199 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_repo_route_unavailable", "选中的电脑上没有唯一一个在线、能克隆并启动这个仓库的 xMatrix 后台。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3200 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_managed_route_unavailable", "选中的电脑上没有唯一一个在线、能运行托管目录的 xMatrix 后台。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3201 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_environment_ineligible", "选中的电脑已停用、不在可用时段，或者没有开放所选的模型或能力。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3202 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_environment_missing", "选中的 Agent 没有声明在哪台电脑上运行。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3203 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_not_granted", "这个 Agent 的主人没有允许这个 Space 或对话使用它。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3204 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_disabled", "这个 Agent 在当前 Space 已停用，在 Space 设置里重新启用或改用其他 Agent。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3205 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_revoked", "这个 Agent 的主人已收回当前 Space 的使用权限，请联系主人重新授权或改用其他 Agent。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3206 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_membership", "这个 Agent 的主人已不在当前 Space 中，请改用其他 Agent。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3207 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_caller", "你当前在这个 Space 里的角色不能启动这个 Agent。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3208 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_resources", "这个 Agent 当前的权限范围不再允许它所需的工作目录或模型。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3209 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("space_policy_exceeds_owner_grant", "Space 的策略要求的比 Agent 主人允许的更多。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3210 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("registration_resource_not_admitted", "你要的工作目录、模型、密钥或能力没有对这个 Agent 开放。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3211 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_no_eligible", "没有符合这次调用的运行环境。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3212 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_selection_unconfigured", "这个部署没有配置运行环境的选择。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3213 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_quota_refresh_failed", "刷新运行环境的可用情况失败了。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3214 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_candidates_failed", "读不到运行环境列表。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3215 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("routing_syntax_invalid", "这次调用的参数没法解析。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3216 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("agent_execution_config_invalid", "这个 Agent 的运行配置需要先修好才能启动。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3217 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("machine_route_incomplete", "这个 Agent 的电脑配置不完整。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3218 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("machine_route_ambiguous", "这个 Agent 该用哪台电脑不明确。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3219 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("workspace_required", "请为这次调用选择一个绝对路径的工作目录或一个仓库。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3220 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("workspace_syntax_invalid", "请使用绝对路径的工作目录或仓库地址；路径里有空格要加引号。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3221 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("workspace_ambiguous", "这个目录匹配了不止一个工作目录。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3222 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("workspace_unavailable", "选中的 Agent 用不了这个工作目录。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3223 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("workspace_not_found", "这个目录没有为选中的 Agent 登记。请选一个可用的工作目录。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3224 = new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry("idempotency_mismatch", "这次调用和它最初的请求对不上了，没有再启动第二个 Agent。");
var _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN17mention__only__zhS3225 = "这条消息只是提到了这个 Agent，没有让它开始干活。Agent 要用 `⟦say launch⟧` 才会启动一个。";
var _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN6constrS3340 = "lifecycle_source_not_found";
var _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN6constrS3341 = "lifecycle_source_invalid";
var _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN15handoff__prefixS3342 = "xMatrix could not hand off ";
var _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN14reborn__prefixS3343 = "Reborn failed [";
var _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN18not__found__prefixS3344 = "xMatrix could not find ";
var _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbtN6constrS3593 = "fast";
var _M0FP37xmatrix13protocol__mbt15collab__routing33collab__birthplace__delta__fieldsN6recordS3839 = new _M0TP37xmatrix13protocol__mbt15collab__routing18MbtBirthplaceDelta(false, false, false, false, false, false, false, false);
var _M0FP37xmatrix13protocol__mbt15collab__routing39collab__resolve__block__flush__decisionN6recordS4069 = new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtBlockFlushDecision("reject_incomplete", false, false, false);
var _M0FP37xmatrix13protocol__mbt15collab__routing39collab__resolve__block__flush__decisionN6recordS4070 = new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtBlockFlushDecision("commit", true, false, true);
var _M0FP37xmatrix13protocol__mbt15collab__routing39collab__resolve__block__flush__decisionN6recordS4071 = new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtBlockFlushDecision("hold", false, false, false);
var _M0FP37xmatrix13protocol__mbt15collab__routing39collab__resolve__block__flush__decisionN6recordS4072 = new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtBlockFlushDecision("hold", false, false, false);
var _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__jsonN6constrS4095 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__jsonN6constrS4096 = "system_fact";
var _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__jsonN6constrS4097 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__jsonN6constrS4098 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__jsonN6constrS4099 = "issued";
var _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__jsonN6constrS4100 = new _M0DTPC16option6OptionGdE4Some(1);
var _M0FP37xmatrix13protocol__mbt15collab__routing25has__norn__answered__bodyN6needleS4124 = "The program finished:";
var _M0FP37xmatrix13protocol__mbt15collab__routing47activity__is__settled__system__transition__jsonN6constrS4143 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing47activity__is__settled__system__transition__jsonN6constrS4144 = "machine_stop_result";
var _M0FP37xmatrix13protocol__mbt15collab__routing47activity__is__settled__system__transition__jsonN6constrS4145 = "completed";
var _M0FP37xmatrix13protocol__mbt15collab__routing47activity__is__settled__system__transition__jsonN6constrS4146 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing47activity__is__settled__system__transition__jsonN6constrS4147 = "xmatrix.questionnaire.withdrawn";
var _M0FP37xmatrix13protocol__mbt15collab__routing42activity__extract__inbox__wake__spec__jsonN6constrS4181 = "xmatrix.questionnaire_answer.v1";
var _M0FP37xmatrix13protocol__mbt15collab__routing42activity__extract__inbox__wake__spec__jsonN6constrS4182 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing25parse__pull__request__urlN6prefixS4241 = "https://github.com/";
var _M0FP37xmatrix13protocol__mbt15collab__routing25parse__pull__request__urlN12pull__prefixS4242 = "/pull/";
var _M0FP37xmatrix13protocol__mbt15collab__routing28activity__format__line__jsonN6constrS4378 = "pull_request";
var _M0FP37xmatrix13protocol__mbt15collab__routing31parse__connector__receipt__jsonN6constrS4566 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing38activity__merge__command__result__jsonN6constrS4602 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__options__jsonN6constrS4834 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__options__jsonN6constrS4835 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4903 = { _0: "cpuLogicalCount", _1: 1 };
var _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4904 = { _0: "memoryTotalBytes", _1: 1 };
var _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4905 = { _0: "memoryAvailableBytes", _1: 0 };
var _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4906 = { _0: "swapTotalBytes", _1: 1 };
var _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4907 = { _0: "swapFreeBytes", _1: 0 };
var _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4908 = { _0: "diskTotalBytes", _1: 1 };
var _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4909 = { _0: "diskAvailableBytes", _1: 0 };
var _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4910 = { _0: "memoryAvailableBytes", _1: "memoryTotalBytes" };
var _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4911 = { _0: "swapFreeBytes", _1: "swapTotalBytes" };
var _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4912 = { _0: "diskAvailableBytes", _1: "diskTotalBytes" };
var _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN6constrS4913 = "laptop";
var _M0FP37xmatrix13protocol__mbt15collab__routing29routing__decision__copy__jsonN6constrS5053 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing29routing__decision__copy__jsonN6constrS5054 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing41routing__parse__presented__decision__jsonN6constrS5104 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing41routing__parse__presented__decision__jsonN6constrS5105 = true;
var _M0FP37xmatrix13protocol__mbt15collab__routing33routing__parse__declaration__jsonN6constrS5268 = new _M0DTPC16option6OptionGdE4Some(1);
var _M0FP37xmatrix13protocol__mbt15collab__routing39routing__extract__provider__usage__jsonN6constrS5484 = "provider_api";
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGUsssRPC14json4JsonEEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGUsssRPC14json4JsonEEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(dst, dst_offset, src, src_offset, blit_len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPC14byte4Byte7to__hexN14to__hex__digitS503(i) {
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
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS503((b / 16 | 0) & 255));
  if (16 === 0) {
    $panic();
  }
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS503((b % 16 | 0) & 255));
  const _p = _self;
  return _p.val;
}
function _M0IP016_24default__implPB2Eq10not__equalGOsE(x, y) {
  return !_M0IPC16option6OptionPB2Eq5equalGsE(x, y);
}
function _M0IP016_24default__implPB2Eq10not__equalGOdE(x, y) {
  return !_M0IPC16option6OptionPB2Eq5equalGdE(x, y);
}
function _M0IP016_24default__implPB2Eq10not__equalGObE(x, y) {
  return !_M0IPC16option6OptionPB2Eq5equalGbE(x, y);
}
function _M0IP016_24default__implPB7Compare2ltGsE(x, y) {
  return _M0IPC16string6StringPB7Compare7compare(x, y) < 0;
}
function _M0IP016_24default__implPB7Compare2gtGsE(x, y) {
  return _M0IPC16string6StringPB7Compare7compare(x, y) > 0;
}
function _M0IP016_24default__implPB7Compare2geGsE(x, y) {
  return _M0IPC16string6StringPB7Compare7compare(x, y) >= 0;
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
    self.size_hint = _M0MPB4Iter4nextN6constrS551GUsRPC14json4JsonEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS550GUsRPC14json4JsonEE;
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
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS560GUsRPC14json4JsonEE;
  }
  return new _M0TPB4IterGUsRPC14json4JsonEE(f, size_hint$2);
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
function _M0MPC15array5Array8capacityGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array7reallocGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(self, self.len + 1 | 0);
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
function _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(array) {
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
function _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(len) {
  return new _M0TPB5ArrayGRPC14json4JsonE(new Array(len), len);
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
function _M0IPC16option6OptionPB2Eq5equalGdE(self, other) {
  if (self.$tag === 0) {
    if (other.$tag === 0) {
      return true;
    } else {
      return false;
    }
  } else {
    const _Some = self;
    const _x = _Some._0;
    if (other.$tag === 1) {
      const _Some$2 = other;
      const _y = _Some$2._0;
      return _x === _y;
    } else {
      return false;
    }
  }
}
function _M0IPC16option6OptionPB2Eq5equalGbE(self, other) {
  if (self === -1) {
    return other === -1;
  } else {
    const _Some = self;
    const _x = _Some;
    if (other === -1) {
      return false;
    } else {
      const _Some$2 = other;
      const _y = _Some$2;
      return _x === _y;
    }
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
function _M0FPB8new__mapGsiE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsiE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGssE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGssE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0MPB3Map3setGsiE(self, key, value) {
  _M0MPB3Map15set__with__hashGsiE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGssE(self, key, value) {
  _M0MPB3Map15set__with__hashGssE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPC14json4JsonE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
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
function _M0MPB3Map6removeGssE(self, key) {
  _M0MPB3Map18remove__with__hashGssE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS1506, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS1634;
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
    return _M0FPC14json12checked__mulN6constrS1915;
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
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(_vec, value$2);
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
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(vec, value);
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
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(cache, "\n");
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
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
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
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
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
function _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(c) {
  return c === 32 || (c >= 9 && c <= 13 || (c === 160 || (c === 5760 || (c >= 8192 && c <= 8202 || (c === 8232 || (c === 8233 || (c === 8239 || (c === 8287 || (c === 12288 || c === 65279)))))))));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(s, start, end) {
  const len = s.length;
  const a = start < 0 ? 0 : start > len ? len : start;
  const b = end < a ? a : end > len ? len : end;
  return a === 0 && b === len ? s : s.substring(a, b);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
      _tmp = _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(s, start, end);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing15utf8__byte__len(s) {
  const len = s.length;
  let bytes = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (c < 128) {
        bytes = bytes + 1 | 0;
        i = i + 1 | 0;
      } else {
        if (c < 2048) {
          bytes = bytes + 2 | 0;
          i = i + 1 | 0;
        } else {
          if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < len)) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing22probe__is__valid__text(value, max_bytes) {
  const trimmed = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(value);
  return trimmed.length > 0 && (trimmed === value && _M0FP37xmatrix13protocol__mbt15collab__routing15utf8__byte__len(value) <= max_bytes);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing26probe__is__valid__currency(value) {
  if (value.length === 3) {
    let _tmp;
    const _p = 0 >>> 0 < value.length ? value.charCodeAt(0) : $oob();
    if (_p >= 65 && _p <= 90) {
      let _tmp$2;
      const _p$2 = 1 >>> 0 < value.length ? value.charCodeAt(1) : $oob();
      if (_p$2 >= 65 && _p$2 <= 90) {
        const _p$3 = 2 >>> 0 < value.length ? value.charCodeAt(2) : $oob();
        _tmp$2 = _p$3 >= 65 && _p$3 <= 90;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    return _tmp;
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing9probe__ok(value_json) {
  return new _M0TP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResult(true, false, "", "", false, 0 / 0, value_json);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err(reason, msg) {
  return new _M0TP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResult(false, true, reason, msg, false, 0 / 0, "");
}
function _M0FP37xmatrix13protocol__mbt15collab__routing15probe__obs__err(reason, msg, parsed_ms) {
  let _tmp;
  if (parsed_ms.$tag === 1) {
    _tmp = true;
  } else {
    _tmp = false;
  }
  const _tmp$2 = _tmp;
  let _tmp$3;
  if (parsed_ms.$tag === 1) {
    const _Some = parsed_ms;
    _tmp$3 = _Some._0;
  } else {
    _tmp$3 = 0 / 0;
  }
  return new _M0TP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResult(false, true, reason, msg, _tmp$2, _tmp$3, "");
}
function _M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err(msg) {
  return new _M0TP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResult(false, false, "", msg, false, 0 / 0, "");
}
function _M0FP37xmatrix13protocol__mbt15collab__routing19json__sentinel__tag(j) {
  if (j.$tag === 6) {
    const _Object = j;
    const _m = _Object._0;
    if (_m.size === 1) {
      _L: {
        const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, "\u0000$xm");
        if (_bind === undefined) {
          break _L;
        } else {
          const _Some = _bind;
          const _x = _Some;
          if (_x.$tag === 4) {
            const _String = _x;
            const _tag = _String._0;
            return _tag;
          } else {
            break _L;
          }
        }
      }
      return undefined;
    } else {
      return undefined;
    }
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing23json__is__plain__object(j) {
  if (j.$tag === 6) {
    const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing19json__sentinel__tag(j);
    return _bind === undefined;
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(j) {
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing23json__is__plain__object(j)) {
    return undefined;
  }
  if (j.$tag === 6) {
    const _Object = j;
    const _m = _Object._0;
    return _m;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__arr(j) {
  if (j.$tag === 5) {
    const _Array = j;
    const _a = _Array._0;
    return _a;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing19json__is__undefined(j) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing19json__sentinel__tag(j);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x === "u") {
      return true;
    } else {
      return false;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(m, key) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _M0FP37xmatrix13protocol__mbt15collab__routing19json__is__undefined(_v) ? undefined : _v;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(m, key) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(m, key);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__arr(_v);
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__str(j) {
  if (j.$tag === 4) {
    const _String = j;
    const _s = _String._0;
    return _s;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(m, key) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(m, key);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__str(_v);
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing19json__obj__has__key(m, key) {
  return _M0MPB3Map8containsGsRPC14json4JsonE(m, key);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(raw) {
  if (raw.length === 0) {
    return undefined;
  }
  let parsed;
  let _try_err;
  _L: {
    _L$2: {
      const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(raw, 0, raw.length), 128, false, false);
      if (_bind.$tag === 1) {
        const _ok = _bind;
        parsed = _ok._0;
      } else {
        const _err = _bind;
        _try_err = _err._0;
        break _L$2;
      }
      break _L;
    }
    return undefined;
  }
  if (parsed.$tag === 6) {
    const _Object = parsed;
    const _m = _Object._0;
    return _M0MPB3Map3getGsRPC14json4JsonE(_m, "v");
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing44quota__probe__from__pre__scope__cursor__json(usage_json, harness) {
  const _p = "cursor";
  if (!(harness === _p)) {
    return undefined;
  }
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(usage_json);
  let row;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$2 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$2;
      row = _Some$2;
    }
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing19json__obj__has__key(row, "scopedQuotaUsages")) {
    return undefined;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(row, "quotaUsages");
  let usages;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    usages = _Some;
  }
  const pools = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < usages.len) {
      if (i < 0 || i >= usages.len) {
        $panic();
      }
      const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(usages.buf[i]);
      if (_bind$3 === undefined) {
      } else {
        const _Some = _bind$3;
        const _w = _Some;
        _L: {
          _L$2: {
            const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_w, "label");
            if (_bind$4 === undefined) {
            } else {
              const _Some$2 = _bind$4;
              const _x = _Some$2;
              switch (_x) {
                case "Auto": {
                  break _L$2;
                }
                case "API": {
                  break _L$2;
                }
              }
            }
            break _L;
          }
          const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_w, "label");
          let lbl;
          if (_p$2 === undefined) {
            lbl = "";
          } else {
            const _p$3 = _p$2;
            lbl = _p$3;
          }
          const _bind$4 = [];
          const copy = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
          const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_w);
          while (true) {
            const _bind$5 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
            if (_bind$5 === undefined) {
              break;
            } else {
              const _Some$2 = _bind$5;
              const _x = _Some$2;
              const _k = _x._0;
              const _v = _x._1;
              if (!_M0FP37xmatrix13protocol__mbt15collab__routing19json__is__undefined(_v)) {
                _M0MPB3Map3setGsRPC14json4JsonE(copy, _k, _v);
              }
              continue;
            }
          }
          _M0MPB3Map3setGsRPC14json4JsonE(copy, "scope", new _M0DTPC14json4Json6String(lbl));
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(pools, new _M0DTPC14json4Json6Object(copy));
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (pools.len === 0) {
    return undefined;
  }
  const _bind$3 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(row);
  while (true) {
    const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$4 === undefined) {
      break;
    } else {
      const _Some = _bind$4;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      if (!_M0FP37xmatrix13protocol__mbt15collab__routing19json__is__undefined(_v)) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _v);
      }
      continue;
    }
  }
  const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "quotaUsages", new _M0DTPC14json4Json5Array(_p$2));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "scopedQuotaUsages", new _M0DTPC14json4Json5Array(pools));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing17civil__from__days(z_in) {
  const z = z_in + 719468 | 0;
  let era;
  if (z >= 0) {
    if (146097 === 0) {
      $panic();
    }
    era = z / 146097 | 0;
  } else {
    if (146097 === 0) {
      $panic();
    }
    era = (z - 146096 | 0) / 146097 | 0;
  }
  const doe = z - (Math.imul(era, 146097) | 0) | 0;
  if (1460 === 0) {
    $panic();
  }
  const _tmp = doe - (doe / 1460 | 0) | 0;
  if (36524 === 0) {
    $panic();
  }
  const _tmp$2 = _tmp + (doe / 36524 | 0) | 0;
  if (146096 === 0) {
    $panic();
  }
  if (365 === 0) {
    $panic();
  }
  const yoe = (_tmp$2 - (doe / 146096 | 0) | 0) / 365 | 0;
  const y = yoe + (Math.imul(era, 400) | 0) | 0;
  const _tmp$3 = Math.imul(365, yoe) | 0;
  if (4 === 0) {
    $panic();
  }
  const _tmp$4 = _tmp$3 + (yoe / 4 | 0) | 0;
  if (100 === 0) {
    $panic();
  }
  const doy = doe - (_tmp$4 - (yoe / 100 | 0) | 0) | 0;
  if (153 === 0) {
    $panic();
  }
  const mp = ((Math.imul(5, doy) | 0) + 2 | 0) / 153 | 0;
  if (5 === 0) {
    $panic();
  }
  const d = (doy - (((Math.imul(153, mp) | 0) + 2 | 0) / 5 | 0) | 0) + 1 | 0;
  const m = mp < 10 ? mp + 3 | 0 : mp - 9 | 0;
  const year = m <= 2 ? y + 1 | 0 : y;
  return { _0: year, _1: m, _2: d };
}
function _M0FP37xmatrix13protocol__mbt15collab__routing11pad__digits(n, width) {
  const raw = _M0MPC13int3Int18to__string_2einner(n, 10);
  if (raw.length >= width) {
    return raw;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = raw.length;
  while (true) {
    const _i = _tmp;
    if (_i < width) {
      _M0IPB13StringBuilderPB6Logger11write__char(buf, 48);
      _tmp = _i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  buf.val = `${buf.val}${raw}`;
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing15format__iso__ms(ms) {
  const floored = $i64_trunc_f64(_M0MPC16double6Double5floor(ms));
  let total_sec;
  if (BigInt.asIntN(64, floored) >= BigInt.asIntN(64, 0n)) {
    if (1000n === 0n) {
      $panic();
    }
    total_sec = BigInt.asUintN(64, BigInt.asIntN(64, floored) / BigInt.asIntN(64, 1000n));
  } else {
    if (1000n === 0n) {
      $panic();
    }
    total_sec = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, floored - 999n)) / BigInt.asIntN(64, 1000n));
  }
  const rem_ms = Number(BigInt.asIntN(32, BigInt.asUintN(64, floored - BigInt.asUintN(64, total_sec * 1000n)))) | 0;
  let days;
  if (BigInt.asIntN(64, total_sec) >= BigInt.asIntN(64, 0n)) {
    if (86400n === 0n) {
      $panic();
    }
    days = BigInt.asUintN(64, BigInt.asIntN(64, total_sec) / BigInt.asIntN(64, 86400n));
  } else {
    if (86400n === 0n) {
      $panic();
    }
    days = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, total_sec - 86399n)) / BigInt.asIntN(64, 86400n));
  }
  const rem_sec = Number(BigInt.asIntN(32, BigInt.asUintN(64, total_sec - BigInt.asUintN(64, days * 86400n)))) | 0;
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing17civil__from__days(Number(BigInt.asIntN(32, days)) | 0);
  const _year = _bind._0;
  const _month = _bind._1;
  const _day = _bind._2;
  if (3600 === 0) {
    $panic();
  }
  const hour = rem_sec / 3600 | 0;
  if (3600 === 0) {
    $panic();
  }
  if (60 === 0) {
    $panic();
  }
  const minute = (rem_sec % 3600 | 0) / 60 | 0;
  if (60 === 0) {
    $panic();
  }
  const second = rem_sec % 60 | 0;
  const year_str = _year >= 0 && _year <= 9999 ? _M0FP37xmatrix13protocol__mbt15collab__routing11pad__digits(_year, 4) : _year < 0 ? `-${_M0FP37xmatrix13protocol__mbt15collab__routing11pad__digits(-_year | 0, 6)}` : `+${_M0FP37xmatrix13protocol__mbt15collab__routing11pad__digits(_year, 6)}`;
  return `${year_str}-${_M0FP37xmatrix13protocol__mbt15collab__routing11pad__digits(_month, 2)}-${_M0FP37xmatrix13protocol__mbt15collab__routing11pad__digits(_day, 2)}T${_M0FP37xmatrix13protocol__mbt15collab__routing11pad__digits(hour, 2)}:${_M0FP37xmatrix13protocol__mbt15collab__routing11pad__digits(minute, 2)}:${_M0FP37xmatrix13protocol__mbt15collab__routing11pad__digits(second, 2)}.${_M0FP37xmatrix13protocol__mbt15collab__routing11pad__digits(rem_ms, 3)}Z`;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(x) {
  return x === x && (x !== 1 / 0 && x !== -1 / 0);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing14json__as__bool(j) {
  switch (j.$tag) {
    case 1: {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__as__boolN6constrS2562;
    }
    case 2: {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__as__boolN6constrS2563;
    }
    default: {
      return -1;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(m, key) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(m, key);
  if (_bind === undefined) {
    return -1;
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _M0FP37xmatrix13protocol__mbt15collab__routing14json__as__bool(_v);
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__num(j) {
  if (j.$tag === 3) {
    const _Number = j;
    const _n = _Number._0;
    return new _M0DTPC16option6OptionGdE4Some(_n);
  } else {
    return _M0DTPC16option6OptionGdE4None__;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(m, key) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(m, key);
  if (_bind === undefined) {
    return _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__num(_v);
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing17days__from__civil(year, month, day) {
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
  const mp = month > 2 ? month - 3 | 0 : month + 9 | 0;
  if (5 === 0) {
    $panic();
  }
  const doy = ((((Math.imul(153, mp) | 0) + 2 | 0) / 5 | 0) + day | 0) - 1 | 0;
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
function _M0FP37xmatrix13protocol__mbt15collab__routing14is__leap__year(year) {
  let _tmp;
  if (4 === 0) {
    $panic();
  }
  if ((year % 4 | 0) === 0) {
    if (100 === 0) {
      $panic();
    }
    _tmp = (year % 100 | 0) !== 0;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return true;
  } else {
    if (400 === 0) {
      $panic();
    }
    return (year % 400 | 0) === 0;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing15days__in__month(year, month) {
  switch (month) {
    case 1: {
      return 31;
    }
    case 3: {
      return 31;
    }
    case 5: {
      return 31;
    }
    case 7: {
      return 31;
    }
    case 8: {
      return 31;
    }
    case 10: {
      return 31;
    }
    case 12: {
      return 31;
    }
    case 4: {
      return 30;
    }
    case 6: {
      return 30;
    }
    case 9: {
      return 30;
    }
    case 11: {
      return 30;
    }
    case 2: {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14is__leap__year(year) ? 29 : 28;
    }
    default: {
      return 0;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, start, count) {
  if (start < 0 || (start + count | 0) > s.length) {
    return undefined;
  }
  let acc = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < count) {
      const _tmp$2 = start + i | 0;
      const c = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
      if (!(c >= 48 && c <= 57)) {
        return undefined;
      }
      acc = (Math.imul(acc, 10) | 0) + (c - 48 | 0) | 0;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return acc;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(raw) {
  const s = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(raw);
  const len = s.length;
  if (len < 4) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  let pos = 0;
  let year_sign = 1;
  const first = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  let year_digits;
  if (first === 43 || first === 45) {
    if (first === 45) {
      year_sign = -1;
    }
    pos = 1;
    year_digits = 6;
  } else {
    year_digits = 4;
  }
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, pos, year_digits);
  let raw_year;
  if (_bind === undefined) {
    return _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind;
    raw_year = _Some;
  }
  if (year_sign === -1 && raw_year === 0) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  const year = Math.imul(raw_year, year_sign) | 0;
  pos = pos + year_digits | 0;
  let month = 1;
  let day = 1;
  let _tmp;
  if (pos < len) {
    const _tmp$2 = pos;
    _tmp = (_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) === 45;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    pos = pos + 1 | 0;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, pos, 2);
    let _tmp$2;
    if (_bind$2 === undefined) {
      return _M0DTPC16option6OptionGdE4None__;
    } else {
      const _Some = _bind$2;
      _tmp$2 = _Some;
    }
    month = _tmp$2;
    if (month < 1 || month > 12) {
      return _M0DTPC16option6OptionGdE4None__;
    }
    pos = pos + 2 | 0;
    let _tmp$3;
    if (pos < len) {
      const _tmp$4 = pos;
      _tmp$3 = (_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) === 45;
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      pos = pos + 1 | 0;
      const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, pos, 2);
      let _tmp$4;
      if (_bind$3 === undefined) {
        return _M0DTPC16option6OptionGdE4None__;
      } else {
        const _Some = _bind$3;
        _tmp$4 = _Some;
      }
      day = _tmp$4;
      if (day < 1 || day > _M0FP37xmatrix13protocol__mbt15collab__routing15days__in__month(year, month)) {
        return _M0DTPC16option6OptionGdE4None__;
      }
      pos = pos + 2 | 0;
    }
  }
  let hour = 0;
  let minute = 0;
  let second = 0;
  let millis = 0;
  let offset_minutes = 0;
  if (pos < len) {
    const _tmp$2 = pos;
    const sep = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
    if (sep !== 84 && (sep !== 116 && sep !== 32)) {
      return _M0DTPC16option6OptionGdE4None__;
    }
    pos = pos + 1 | 0;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, pos, 2);
    let _tmp$3;
    if (_bind$2 === undefined) {
      return _M0DTPC16option6OptionGdE4None__;
    } else {
      const _Some = _bind$2;
      _tmp$3 = _Some;
    }
    hour = _tmp$3;
    pos = pos + 2 | 0;
    let _tmp$4;
    if (pos >= len) {
      _tmp$4 = true;
    } else {
      const _tmp$5 = pos;
      _tmp$4 = (_tmp$5 >>> 0 < s.length ? s.charCodeAt(_tmp$5) : $oob()) !== 58;
    }
    if (_tmp$4) {
      return _M0DTPC16option6OptionGdE4None__;
    }
    pos = pos + 1 | 0;
    const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, pos, 2);
    let _tmp$5;
    if (_bind$3 === undefined) {
      return _M0DTPC16option6OptionGdE4None__;
    } else {
      const _Some = _bind$3;
      _tmp$5 = _Some;
    }
    minute = _tmp$5;
    pos = pos + 2 | 0;
    if (minute > 59) {
      return _M0DTPC16option6OptionGdE4None__;
    }
    let _tmp$6;
    if (pos < len) {
      const _tmp$7 = pos;
      _tmp$6 = (_tmp$7 >>> 0 < s.length ? s.charCodeAt(_tmp$7) : $oob()) === 58;
    } else {
      _tmp$6 = false;
    }
    if (_tmp$6) {
      pos = pos + 1 | 0;
      const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, pos, 2);
      let _tmp$7;
      if (_bind$4 === undefined) {
        return _M0DTPC16option6OptionGdE4None__;
      } else {
        const _Some = _bind$4;
        _tmp$7 = _Some;
      }
      second = _tmp$7;
      if (second > 59) {
        return _M0DTPC16option6OptionGdE4None__;
      }
      pos = pos + 2 | 0;
      let _tmp$8;
      if (pos < len) {
        let _tmp$9;
        const _tmp$10 = pos;
        if ((_tmp$10 >>> 0 < s.length ? s.charCodeAt(_tmp$10) : $oob()) === 46) {
          _tmp$9 = true;
        } else {
          const _tmp$11 = pos;
          _tmp$9 = (_tmp$11 >>> 0 < s.length ? s.charCodeAt(_tmp$11) : $oob()) === 44;
        }
        _tmp$8 = _tmp$9;
      } else {
        _tmp$8 = false;
      }
      if (_tmp$8) {
        pos = pos + 1 | 0;
        const frac_start = pos;
        while (true) {
          let _tmp$9;
          if (pos < len) {
            const _tmp$10 = pos;
            const _p = _tmp$10 >>> 0 < s.length ? s.charCodeAt(_tmp$10) : $oob();
            _tmp$9 = _p >= 48 && _p <= 57;
          } else {
            _tmp$9 = false;
          }
          if (_tmp$9) {
            pos = pos + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (pos === frac_start) {
          return _M0DTPC16option6OptionGdE4None__;
        }
        const d0 = (frac_start >>> 0 < s.length ? s.charCodeAt(frac_start) : $oob()) - 48 | 0;
        let d1;
        if ((frac_start + 1 | 0) < pos) {
          const _tmp$9 = frac_start + 1 | 0;
          d1 = (_tmp$9 >>> 0 < s.length ? s.charCodeAt(_tmp$9) : $oob()) - 48 | 0;
        } else {
          d1 = 0;
        }
        let d2;
        if ((frac_start + 2 | 0) < pos) {
          const _tmp$9 = frac_start + 2 | 0;
          d2 = (_tmp$9 >>> 0 < s.length ? s.charCodeAt(_tmp$9) : $oob()) - 48 | 0;
        } else {
          d2 = 0;
        }
        millis = ((Math.imul(d0, 100) | 0) + (Math.imul(d1, 10) | 0) | 0) + d2 | 0;
      }
    }
    if (hour > 24 || hour === 24 && (minute !== 0 || (second !== 0 || millis !== 0))) {
      return _M0DTPC16option6OptionGdE4None__;
    }
    if (pos < len) {
      const _tmp$7 = pos;
      const tz = _tmp$7 >>> 0 < s.length ? s.charCodeAt(_tmp$7) : $oob();
      if (tz === 90 || tz === 122) {
        pos = pos + 1 | 0;
      } else {
        if (tz === 43 || tz === 45) {
          const tz_sign = tz === 43 ? 1 : -1;
          pos = pos + 1 | 0;
          const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, pos, 2);
          let oh;
          if (_bind$4 === undefined) {
            return _M0DTPC16option6OptionGdE4None__;
          } else {
            const _Some = _bind$4;
            oh = _Some;
          }
          pos = pos + 2 | 0;
          if (oh > 23) {
            return _M0DTPC16option6OptionGdE4None__;
          }
          let om = 0;
          let _tmp$8;
          if (pos < len) {
            const _tmp$9 = pos;
            _tmp$8 = (_tmp$9 >>> 0 < s.length ? s.charCodeAt(_tmp$9) : $oob()) === 58;
          } else {
            _tmp$8 = false;
          }
          if (_tmp$8) {
            pos = pos + 1 | 0;
            const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, pos, 2);
            let _tmp$9;
            if (_bind$5 === undefined) {
              return _M0DTPC16option6OptionGdE4None__;
            } else {
              const _Some = _bind$5;
              _tmp$9 = _Some;
            }
            om = _tmp$9;
            pos = pos + 2 | 0;
          } else {
            if ((pos + 2 | 0) <= len) {
              const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, pos, 2);
              let _tmp$9;
              if (_bind$5 === undefined) {
                return _M0DTPC16option6OptionGdE4None__;
              } else {
                const _Some = _bind$5;
                _tmp$9 = _Some;
              }
              om = _tmp$9;
              pos = pos + 2 | 0;
            }
          }
          if (om > 59) {
            return _M0DTPC16option6OptionGdE4None__;
          }
          offset_minutes = Math.imul(tz_sign, (Math.imul(oh, 60) | 0) + om | 0) | 0;
        } else {
          return _M0DTPC16option6OptionGdE4None__;
        }
      }
    }
  }
  if (pos !== len) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  const days = _M0FP37xmatrix13protocol__mbt15collab__routing17days__from__civil(year, month, day);
  const day_ms = (days + 0) * 86400000;
  const time_ms = ((Math.imul(((Math.imul(hour, 3600) | 0) + (Math.imul(minute, 60) | 0) | 0) + second | 0, 1000) | 0) + millis | 0) + 0;
  const total_ms = day_ms + time_ms - (offset_minutes + 0) * 60000;
  return Math.abs(total_ms) > 8.64e+15 ? _M0DTPC16option6OptionGdE4None__ : new _M0DTPC16option6OptionGdE4Some(total_ms);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing30parse__numeric__string__double(raw) {
  const s = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(raw);
  const len = s.length;
  if (len === 0) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  let i = 0;
  let neg = false;
  if ((0 >>> 0 < s.length ? s.charCodeAt(0) : $oob()) === 45) {
    neg = true;
    i = 1;
  } else {
    if ((0 >>> 0 < s.length ? s.charCodeAt(0) : $oob()) === 43) {
      i = 1;
    }
  }
  if (i >= len) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  let acc = 0;
  let digits = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      const _tmp$2 = i;
      const _p = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
      _tmp = _p >= 48 && _p <= 57;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      const _tmp$2 = acc * 10;
      const _tmp$3 = i;
      acc = _tmp$2 + (((_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob()) - 48 | 0) + 0);
      digits = digits + 1 | 0;
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp;
  if (i < len) {
    const _tmp$2 = i;
    _tmp = (_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) === 46;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    i = i + 1 | 0;
    let scale = 0.1;
    while (true) {
      let _tmp$2;
      if (i < len) {
        const _tmp$3 = i;
        const _p = _tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob();
        _tmp$2 = _p >= 48 && _p <= 57;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        const _tmp$3 = acc;
        const _tmp$4 = i;
        acc = _tmp$3 + (((_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) - 48 | 0) + 0) * scale;
        scale = scale * 0.1;
        digits = digits + 1 | 0;
        i = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  if (digits === 0 || i !== len) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  return new _M0DTPC16option6OptionGdE4Some(neg ? -acc : acc);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing36parse__quota__reset__time__json__val(v) {
  switch (v.$tag) {
    case 3: {
      const _Number = v;
      const _n = _Number._0;
      return _M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(_n) && _n > 0 ? new _M0DTPC16option6OptionGdE4Some(_n * 1000) : _M0DTPC16option6OptionGdE4None__;
    }
    case 4: {
      const _String = v;
      const _s = _String._0;
      const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing30parse__numeric__string__double(_s);
      if (_bind.$tag === 1) {
        const _Some = _bind;
        const _n$2 = _Some._0;
        return _M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(_n$2) && _n$2 > 0 ? new _M0DTPC16option6OptionGdE4Some(_n$2 * 1000) : _M0DTPC16option6OptionGdE4None__;
      } else {
        const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(_s);
        if (_bind$2.$tag === 1) {
          const _Some = _bind$2;
          const _ms = _Some._0;
          return _ms > 0 ? new _M0DTPC16option6OptionGdE4Some(_ms) : _M0DTPC16option6OptionGdE4None__;
        } else {
          return _M0DTPC16option6OptionGdE4None__;
        }
      }
    }
    default: {
      return _M0DTPC16option6OptionGdE4None__;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing25read__quota__windows__arr(items, now, stored) {
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < items.len) {
      _L: {
        if (out.len >= 8) {
          break;
        }
        if (i < 0 || i >= items.len) {
          $panic();
        }
        const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(items.buf[i]);
        let item;
        if (_bind === undefined) {
          break _L;
        } else {
          const _Some = _bind;
          item = _Some;
        }
        const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(item, "usedPercent");
        let used;
        if (_bind$2.$tag === 1) {
          const _Some = _bind$2;
          const _u = _Some._0;
          if (_M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(_u) && (_u >= 0 && _u <= 100)) {
            used = _u;
          } else {
            break _L;
          }
        } else {
          break _L;
        }
        const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(item, "resetAt");
        let reset_ms;
        if (_bind$3 === undefined) {
          reset_ms = _M0DTPC16option6OptionGdE4None__;
        } else {
          const _Some = _bind$3;
          const _v = _Some;
          reset_ms = _M0FP37xmatrix13protocol__mbt15collab__routing36parse__quota__reset__time__json__val(_v);
        }
        if (reset_ms.$tag === 1) {
          const _Some = reset_ms;
          const _ms = _Some._0;
          if (_ms <= now) {
            break _L;
          }
        }
        const _p = undefined;
        const _bind$4 = [{ _0: "usedPercent", _1: new _M0DTPC14json4Json6Number(used, _p) }];
        const w = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 1), undefined);
        const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(item, "label");
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _l = _Some;
          if (_l.length > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(w, "label", new _M0DTPC14json4Json6String(_l));
          }
        }
        if (stored && (_M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(item, "refused"), _M0FP37xmatrix13protocol__mbt15collab__routing25read__quota__windows__arrN6constrS2667) && used === 100)) {
          _M0MPB3Map3setGsRPC14json4JsonE(w, "refused", _M0DTPC14json4Json4True__);
        }
        if (reset_ms.$tag === 1) {
          const _Some = reset_ms;
          const _ms = _Some._0;
          const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing15format__iso__ms(_ms);
          _M0MPB3Map3setGsRPC14json4JsonE(w, "resetAt", new _M0DTPC14json4Json6String(_p$2));
        }
        const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(item, "scope");
        if (_bind$6 === undefined) {
        } else {
          const _Some = _bind$6;
          const _sc = _Some;
          if (_sc.length > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(w, "scope", new _M0DTPC14json4Json6String(_sc));
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(out, new _M0DTPC14json4Json6Object(w));
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing33quota__probe__read__windows__json(value_json, now, stored) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(value_json);
  let items;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__arr(_v);
    if (_bind$2 === undefined) {
      return "[]";
    } else {
      const _Some$2 = _bind$2;
      items = _Some$2;
    }
  }
  const _p = _M0FP37xmatrix13protocol__mbt15collab__routing25read__quota__windows__arr(items, now, stored);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(_p), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let changed = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 65 && c <= 90) {
        changed = true;
        _M0IPB13StringBuilderPB6Logger11write__char(buf, c + 32 | 0);
      } else {
        const _p = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(s, i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return changed ? buf.val : s;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing32quota__probe__window__length__ms(label) {
  let _tmp;
  if (label === undefined) {
    _tmp = "";
  } else {
    const _p = label;
    _tmp = _p;
  }
  const s = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp));
  const len = s.length;
  if (len < 2) {
    return -1;
  }
  let i = 0;
  while (true) {
    let _tmp$2;
    if (i < len) {
      const _tmp$3 = i;
      const _p = _tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob();
      _tmp$2 = _p >= 48 && _p <= 57;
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
  if (i === 0 || i >= len) {
    return -1;
  }
  let num = 0;
  let _tmp$2 = 0;
  while (true) {
    const k = _tmp$2;
    if (k < i) {
      num = num * 10 + (((k >>> 0 < s.length ? s.charCodeAt(k) : $oob()) - 48 | 0) + 0);
      _tmp$2 = k + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const unit = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(s, i, len);
  let unit_ms;
  if (unit === "m") {
    unit_ms = 60000;
  } else {
    if (unit === "h") {
      unit_ms = 3600000;
    } else {
      if (unit === "d") {
        unit_ms = 86400000;
      } else {
        if (unit === "w") {
          unit_ms = 604800000;
        } else {
          if (unit === "mo") {
            unit_ms = 2592000000;
          } else {
            return -1;
          }
        }
      }
    }
  }
  return num * unit_ms;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing24quota__probe__pace__json(remaining_percent, windows_json, now, has_scopes, scopes) {
  if (!(remaining_percent > 0)) {
    return 0;
  }
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(windows_json);
  let raw_windows;
  if (_bind === undefined) {
    raw_windows = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__arr(_v);
    if (_bind$2 === undefined) {
      raw_windows = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    } else {
      const _Some$2 = _bind$2;
      raw_windows = _Some$2;
    }
  }
  const current = _M0FP37xmatrix13protocol__mbt15collab__routing25read__quota__windows__arr(raw_windows, now, false);
  const allowed_scopes = new _M0TPB5ArrayGsE([], 0);
  if (has_scopes) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < scopes.length) {
        const s = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(i >>> 0 < scopes.length ? scopes[i] : $oob()));
        if (s.length > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(allowed_scopes, s);
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const use_filter = allowed_scopes.len > 0;
  let has_pace = false;
  let min_pace = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < current.len) {
      _L: {
        if (i < 0 || i >= current.len) {
          $panic();
        }
        const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(current.buf[i]);
        let w;
        if (_bind$2 === undefined) {
          break _L;
        } else {
          const _Some = _bind$2;
          w = _Some;
        }
        const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(w, "scope");
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _sc = _Some;
          if (_sc.length > 0) {
            if (!use_filter) {
              break _L;
            }
            const norm = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_sc));
            let ok = false;
            let _tmp$2 = 0;
            while (true) {
              const k = _tmp$2;
              if (k < allowed_scopes.len) {
                if (k < 0 || k >= allowed_scopes.len) {
                  $panic();
                }
                if (allowed_scopes.buf[k] === norm) {
                  ok = true;
                  break;
                }
                _tmp$2 = k + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (!ok) {
              break _L;
            }
          }
        }
        const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(w, "usedPercent");
        let used;
        if (_bind$4.$tag === 1) {
          const _Some = _bind$4;
          used = _Some._0;
        } else {
          break _L;
        }
        const remaining = (100 - used) / 100;
        const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(w, "resetAt");
        let reset_ms;
        if (_bind$5 === undefined) {
          reset_ms = _M0DTPC16option6OptionGdE4None__;
        } else {
          const _Some = _bind$5;
          const _s = _Some;
          reset_ms = _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(_s);
        }
        const length_ms = _M0FP37xmatrix13protocol__mbt15collab__routing32quota__probe__window__length__ms(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(w, "label"));
        let pace;
        if (reset_ms.$tag === 1) {
          const _Some = reset_ms;
          const _rms = _Some._0;
          if (length_ms < 0) {
            pace = remaining;
          } else {
            const share = (_rms - now) / length_ms;
            pace = remaining / (share < 1 ? share : 1);
          }
        } else {
          pace = remaining;
        }
        if (!has_pace || pace < min_pace) {
          has_pace = true;
          min_pace = pace;
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return !has_pace || min_pace === 0 ? remaining_percent / 100 : min_pace;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing42quota__probe__analyze__refusal__candidates(items, wanted_scope) {
  let _tmp;
  if (wanted_scope === undefined) {
    _tmp = "";
  } else {
    const _p = wanted_scope;
    _tmp = _p;
  }
  const wanted = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp);
  const has_wanted = wanted.length > 0;
  const wanted_lower = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(wanted);
  const wanted_unresolved = has_wanted && wanted === "unresolved";
  const candidates = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing24MbtRefusalCandidateInputE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < items.length) {
      _L: {
        const item = i >>> 0 < items.length ? items[i] : $oob();
        if (!item.resetMatches) {
          break _L;
        }
        if (!item.isAccount && _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(item.scope).length === 0) {
          break _L;
        }
        const scope_ok = !has_wanted ? true : wanted === "account" ? item.isAccount : !item.isAccount && _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(item.scope) === wanted_lower;
        if (scope_ok) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(candidates, item);
        }
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const used_up = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing24MbtRefusalCandidateInputE([], 0);
  let account_used_up_idx = -1;
  const distinct_scopes = new _M0TPB5ArrayGsE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < candidates.len) {
      if (i < 0 || i >= candidates.len) {
        $panic();
      }
      const c = candidates.buf[i];
      if (c.usedPercent >= 100) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(used_up, c);
        if (c.isAccount && account_used_up_idx === -1) {
          account_used_up_idx = c.index;
        }
        const sc_key = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(c.scope);
        let seen = false;
        let _tmp$4 = 0;
        while (true) {
          const k = _tmp$4;
          if (k < distinct_scopes.len) {
            if (k < 0 || k >= distinct_scopes.len) {
              $panic();
            }
            if (distinct_scopes.buf[k] === sc_key) {
              seen = true;
              break;
            }
            _tmp$4 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (!seen) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(distinct_scopes, sc_key);
        }
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _tmp$4 = candidates.len;
  const _tmp$5 = used_up.len;
  const _tmp$6 = account_used_up_idx !== -1;
  const _tmp$7 = distinct_scopes.len;
  let _tmp$8;
  if (candidates.len > 0) {
    if (0 >= candidates.len) {
      $panic();
    }
    _tmp$8 = candidates.buf[0].isAccount;
  } else {
    _tmp$8 = false;
  }
  const _tmp$9 = _tmp$8;
  let _tmp$10;
  if (candidates.len > 0) {
    if (0 >= candidates.len) {
      $panic();
    }
    _tmp$10 = candidates.buf[0].index;
  } else {
    _tmp$10 = -1;
  }
  const _tmp$11 = _tmp$10;
  let _tmp$12;
  if (candidates.len > 0) {
    if (0 >= candidates.len) {
      $panic();
    }
    _tmp$12 = candidates.buf[0].scope;
  } else {
    _tmp$12 = "";
  }
  const _tmp$13 = _tmp$12;
  let _tmp$14;
  if (used_up.len > 0) {
    if (0 >= used_up.len) {
      $panic();
    }
    _tmp$14 = used_up.buf[0].isAccount;
  } else {
    _tmp$14 = false;
  }
  const _tmp$15 = _tmp$14;
  let _tmp$16;
  if (used_up.len > 0) {
    if (0 >= used_up.len) {
      $panic();
    }
    _tmp$16 = used_up.buf[0].index;
  } else {
    _tmp$16 = -1;
  }
  const _tmp$17 = _tmp$16;
  let _tmp$18;
  if (used_up.len > 0) {
    if (0 >= used_up.len) {
      $panic();
    }
    _tmp$18 = used_up.buf[0].scope;
  } else {
    _tmp$18 = "";
  }
  return new _M0TP37xmatrix13protocol__mbt15collab__routing28MbtRefusalAttributionSummary(wanted_unresolved, _tmp$4, _tmp$5, _tmp$6, _tmp$7, _tmp$9, _tmp$11, _tmp$13, _tmp$15, _tmp$17, _tmp$18, account_used_up_idx);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing40quota__probe__merge__window__high__water(incoming_percent, incoming_refused, previous) {
  let best_percent = incoming_percent;
  let any_refused = false;
  let any_preserved = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < previous.length) {
      _L: {
        if (!(i >>> 0 < previous.length ? previous[i] : $oob()).preserve) {
          break _L;
        }
        any_preserved = true;
        if ((i >>> 0 < previous.length ? previous[i] : $oob()).usedPercent > best_percent) {
          best_percent = (i >>> 0 < previous.length ? previous[i] : $oob()).usedPercent;
        }
        if ((i >>> 0 < previous.length ? previous[i] : $oob()).refused) {
          any_refused = true;
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return !any_preserved ? new _M0TP37xmatrix13protocol__mbt15collab__routing20MbtMergeWindowResult(incoming_percent, incoming_refused) : new _M0TP37xmatrix13protocol__mbt15collab__routing20MbtMergeWindowResult(best_percent, any_refused);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing41quota__probe__window__match__same__bucket(old_label, new_label, old_scope, new_scope) {
  let same_label;
  if (old_label === undefined) {
    same_label = new_label === undefined;
  } else {
    const _Some = old_label;
    const _a = _Some;
    if (new_label === undefined) {
      same_label = false;
    } else {
      const _Some$2 = new_label;
      const _b = _Some$2;
      same_label = _a === _b;
    }
  }
  if (!same_label) {
    return false;
  }
  if (old_scope === undefined) {
    return new_scope === undefined;
  } else {
    const _Some = old_scope;
    const _a = _Some;
    if (new_scope === undefined) {
      return false;
    } else {
      const _Some$2 = new_scope;
      const _b = _Some$2;
      return _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_a)) === _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_b));
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing9is__hex64(s) {
  if (s.length !== 64) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 64) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(c >= 48 && c <= 57 || c >= 97 && c <= 102)) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing25parse__probe__target__obj(row) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "targetId");
  let tid;
  if (_bind === undefined) {
    return new _M0DTPB6ResultGUssERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("target_id", "Invalid quota probe text"));
  } else {
    const _Some = _bind;
    const _s = _Some;
    if (_M0FP37xmatrix13protocol__mbt15collab__routing22probe__is__valid__text(_s, 300)) {
      tid = _s;
    } else {
      return new _M0DTPB6ResultGUssERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("target_id", "Invalid quota probe text"));
    }
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "configurationDigest");
  let dig;
  if (_bind$2 === undefined) {
    return new _M0DTPB6ResultGUssERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("configuration_digest", "Invalid quota probe configuration digest"));
  } else {
    const _Some = _bind$2;
    const _s = _Some;
    if (_M0FP37xmatrix13protocol__mbt15collab__routing9is__hex64(_s)) {
      dig = _s;
    } else {
      return new _M0DTPB6ResultGUssERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("configuration_digest", "Invalid quota probe configuration digest"));
    }
  }
  return new _M0DTPB6ResultGUssERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE2Ok({ _0: tid, _1: dig });
}
function _M0FP37xmatrix13protocol__mbt15collab__routing21is__safe__int__double(x) {
  if (x !== x || (x > 9007199254740991 || x < -9007199254740991)) {
    return false;
  }
  return _M0MPC16double6Double5floor(x) === x;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing20array__contains__str(items, target) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < items.length) {
      if ((i >>> 0 < items.length ? items[i] : $oob()) === target) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(m, allowed) {
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(m);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _k = _x._0;
      if (!_M0FP37xmatrix13protocol__mbt15collab__routing20array__contains__str(allowed, _k)) {
        return false;
      }
      continue;
    }
  }
  return true;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__val(val) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(val);
  let row;
  if (_bind === undefined) {
    return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("issued_request", "Invalid quota probe object"));
  } else {
    const _Some = _bind;
    row = _Some;
  }
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(row, ["requestId", "connectionEpoch", "targets", "windowLabels", "quotaAccount", "fresh", "accountBalance", "accountVerdictOnly", "scopedQuotaUsages", "accessGrants", "resetCredits"])) {
    return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("issued_request", "Unexpected quota probe field"));
  }
  const qa_true = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(row, "quotaAccount"), _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2839);
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "accountVerdictOnly");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 1) {
      if (!qa_true) {
        return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe verdict request"));
      }
    } else {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe verdict request"));
    }
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "accountBalance");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 1) {
      if (!qa_true) {
        return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe balance request"));
      }
    } else {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe balance request"));
    }
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "resetCredits");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    if (_x.$tag === 1) {
      if (!qa_true) {
        return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe reset credits request"));
      }
    } else {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe reset credits request"));
    }
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "windowLabels");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    if (_x.$tag === 1) {
    } else {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe window labels"));
    }
  }
  const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "quotaAccount");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _x = _Some;
    if (_x.$tag === 1) {
    } else {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe account request"));
    }
  }
  const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "fresh");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _x = _Some;
    if (_x.$tag === 1) {
    } else {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe freshness"));
    }
  }
  const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "accessGrants");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _x = _Some;
    if (_x.$tag === 1) {
    } else {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe grants request"));
    }
  }
  const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "scopedQuotaUsages");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _x = _Some;
    if (_x.$tag === 1) {
    } else {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe scoped windows request"));
    }
  }
  const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "requestId");
  let request_id;
  if (_bind$10 === undefined) {
    return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("request_id", "Invalid quota probe text"));
  } else {
    const _Some = _bind$10;
    const _s = _Some;
    if (_M0FP37xmatrix13protocol__mbt15collab__routing22probe__is__valid__text(_s, 200)) {
      request_id = _s;
    } else {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("request_id", "Invalid quota probe text"));
    }
  }
  const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(row, "connectionEpoch");
  let epoch;
  if (_bind$11.$tag === 1) {
    const _Some = _bind$11;
    const _n = _Some._0;
    if (_M0FP37xmatrix13protocol__mbt15collab__routing21is__safe__int__double(_n) && _n >= 1) {
      epoch = _n;
    } else {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe epoch"));
    }
  } else {
    return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe epoch"));
  }
  const _bind$12 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(row, "targets");
  let raw_targets;
  if (_bind$12 === undefined) {
    return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe target count"));
  } else {
    const _Some = _bind$12;
    const _a = _Some;
    if (_a.len >= 1 && _a.len <= 32) {
      raw_targets = _a;
    } else {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Invalid quota probe target count"));
    }
  }
  const targets = new _M0TPB5ArrayGUssEE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < raw_targets.len) {
      if (i < 0 || i >= raw_targets.len) {
        $panic();
      }
      const _bind$13 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(raw_targets.buf[i]);
      let t_row;
      if (_bind$13 === undefined) {
        return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("issued_request", "Invalid quota probe object"));
      } else {
        const _Some = _bind$13;
        t_row = _Some;
      }
      if (!_M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(t_row, ["targetId", "configurationDigest"])) {
        return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("issued_request", "Unexpected quota probe field"));
      }
      const _bind$14 = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__probe__target__obj(t_row);
      let pair;
      if (_bind$14.$tag === 1) {
        const _Ok = _bind$14;
        pair = _Ok._0;
      } else {
        const _Err = _bind$14;
        const _e = _Err._0;
        return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_e);
      }
      let _tmp$2 = 0;
      while (true) {
        const j = _tmp$2;
        if (j < targets.len) {
          if (j < 0 || j >= targets.len) {
            $panic();
          }
          if (targets.buf[j]._0 === pair._0) {
            return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing17probe__plain__err("Duplicate quota probe target"));
          }
          _tmp$2 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(targets, pair);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequestRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE2Ok(new _M0TP37xmatrix13protocol__mbt15collab__routing18ParsedProbeRequest(request_id, epoch, targets, _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(row, "windowLabels"), _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2840), qa_true, _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(row, "fresh"), _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2841), _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(row, "accountBalance"), _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2842), _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(row, "accountVerdictOnly"), _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2843), _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(row, "scopedQuotaUsages"), _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2844), _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(row, "accessGrants"), _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2845), _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(row, "resetCredits"), _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__valN6constrS2846)));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing34quota__probe__parse__request__json(value_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(value_json);
  let val;
  if (_bind === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("issued_request", "Invalid quota probe object");
  } else {
    const _Some = _bind;
    val = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__val(val);
  let req;
  if (_bind$2.$tag === 1) {
    const _Ok = _bind$2;
    req = _Ok._0;
  } else {
    const _Err = _bind$2;
    const _e = _Err._0;
    return _e;
  }
  const _p = req.targets;
  const _p$2 = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(_p.len);
  const _p$3 = _p.len;
  const _p$4 = _p.buf;
  let _tmp = 0;
  while (true) {
    const _p$5 = _tmp;
    if (_p$5 < _p$3) {
      const _p$6 = _p$4[_p$5];
      const _p$7 = _p$6._0;
      const _tmp$2 = { _0: "targetId", _1: new _M0DTPC14json4Json6String(_p$7) };
      const _p$8 = _p$6._1;
      const _p$9 = [_tmp$2, { _0: "configurationDigest", _1: new _M0DTPC14json4Json6String(_p$8) }];
      const _p$10 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_p$9, 0, 2), undefined);
      const _p$11 = new _M0DTPC14json4Json6Object(_p$10);
      _p$2.buf[_p$5] = _p$11;
      _tmp = _p$5 + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const targets_json = _p$2;
  const _p$5 = req.requestId;
  const _tmp$2 = { _0: "requestId", _1: new _M0DTPC14json4Json6String(_p$5) };
  const _p$6 = req.connectionEpoch;
  const _p$7 = undefined;
  const _bind$3 = [_tmp$2, { _0: "connectionEpoch", _1: new _M0DTPC14json4Json6Number(_p$6, _p$7) }, { _0: "targets", _1: new _M0DTPC14json4Json5Array(targets_json) }];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 3), undefined);
  if (req.windowLabels) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "windowLabels", _M0DTPC14json4Json4True__);
  }
  if (req.quotaAccount) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "quotaAccount", _M0DTPC14json4Json4True__);
  }
  if (req.fresh) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "fresh", _M0DTPC14json4Json4True__);
  }
  if (req.accountBalance) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "accountBalance", _M0DTPC14json4Json4True__);
  }
  if (req.accountVerdictOnly) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "accountVerdictOnly", _M0DTPC14json4Json4True__);
  }
  if (req.scopedQuotaUsages) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "scopedQuotaUsages", _M0DTPC14json4Json4True__);
  }
  if (req.accessGrants) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "accessGrants", _M0DTPC14json4Json4True__);
  }
  if (req.resetCredits) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "resetCredits", _M0DTPC14json4Json4True__);
  }
  return _M0FP37xmatrix13protocol__mbt15collab__routing9probe__ok(_M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__windows__val(val, labels, scoped) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__arr(val);
  let items;
  if (_bind === undefined) {
    return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window_count", "Invalid quota probe window count"));
  } else {
    const _Some = _bind;
    const _a = _Some;
    if (_a.len <= 8) {
      items = _a;
    } else {
      return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window_count", "Invalid quota probe window count"));
    }
  }
  const allowed = new _M0TPB5ArrayGsE(["percent", "resetAt"], 2);
  if (labels || scoped) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(allowed, "label");
  }
  if (scoped) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(allowed, "scope");
  }
  const allowed_fixed = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGsE(allowed.buf, 0, allowed.len));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < items.len) {
      if (i < 0 || i >= items.len) {
        $panic();
      }
      const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(items.buf[i]);
      let w;
      if (_bind$2 === undefined) {
        return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window", "Invalid quota probe object"));
      } else {
        const _Some = _bind$2;
        w = _Some;
      }
      if (!_M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(w, allowed_fixed)) {
        return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window", "Unexpected quota probe field"));
      }
      const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(w, "percent");
      let pct;
      if (_bind$3.$tag === 1) {
        const _Some = _bind$3;
        const _n = _Some._0;
        if (_M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(_n) && (_n >= 0 && _n <= 100)) {
          pct = _n;
        } else {
          return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window_percent", "Invalid quota probe percentage"));
        }
      } else {
        return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window_percent", "Invalid quota probe percentage"));
      }
      const _p = undefined;
      const _bind$4 = [{ _0: "percent", _1: new _M0DTPC14json4Json6Number(pct, _p) }];
      const w_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 1), undefined);
      const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(w, "resetAt");
      if (_bind$5 === undefined) {
      } else {
        const _Some = _bind$5;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _s = _String._0;
          if (_M0FP37xmatrix13protocol__mbt15collab__routing22probe__is__valid__text(_s, 40)) {
            _M0MPB3Map3setGsRPC14json4JsonE(w_obj, "resetAt", new _M0DTPC14json4Json6String(_s));
          } else {
            return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window_reset", "Invalid quota probe text"));
          }
        } else {
          return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window_reset", "Invalid quota probe text"));
        }
      }
      const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(w, "label");
      if (_bind$6 === undefined) {
      } else {
        const _Some = _bind$6;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _s = _String._0;
          if (_M0FP37xmatrix13protocol__mbt15collab__routing22probe__is__valid__text(_s, 24)) {
            _M0MPB3Map3setGsRPC14json4JsonE(w_obj, "label", new _M0DTPC14json4Json6String(_s));
          } else {
            return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window_label", "Invalid quota probe text"));
          }
        } else {
          return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window_label", "Invalid quota probe text"));
        }
      }
      if (scoped) {
        const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(w, "scope");
        if (_bind$7 === undefined) {
          return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window_scope", "Invalid quota probe text"));
        } else {
          const _Some = _bind$7;
          const _s = _Some;
          if (_M0FP37xmatrix13protocol__mbt15collab__routing22probe__is__valid__text(_s, 64)) {
            _M0MPB3Map3setGsRPC14json4JsonE(w_obj, "scope", new _M0DTPC14json4Json6String(_s));
          } else {
            return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window_scope", "Invalid quota probe text"));
          }
        }
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(out, new _M0DTPC14json4Json6Object(w_obj));
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE2Ok(out);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__account__val(val, money, reset_credits) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(val);
  let row;
  if (_bind === undefined) {
    return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("account", "Invalid quota probe object"));
  } else {
    const _Some = _bind;
    row = _Some;
  }
  const allowed_keys = reset_credits ? ["allowed", "credits", "resetCredits"] : ["allowed", "credits"];
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(row, allowed_keys)) {
    return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("account", "Unexpected quota probe field"));
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "allowed");
  let allowed;
  if (_bind$2 === undefined) {
    allowed = -1;
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    switch (_x.$tag) {
      case 1: {
        allowed = _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__account__valN6constrS2949;
        break;
      }
      case 2: {
        allowed = _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__account__valN6constrS2950;
        break;
      }
      default: {
        return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("account", "Invalid quota probe account"));
      }
    }
  }
  const _bind$3 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  if (allowed === -1) {
  } else {
    const _Some = allowed;
    const _b = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "allowed", _b ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  }
  let has_money_balance = false;
  let parsed_balance = _M0DTPC16option6OptionGdE4None__;
  let is_unlimited = false;
  const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "credits");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _cv = _Some;
    const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_cv);
    let credits;
    if (_bind$5 === undefined) {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("credits", "Invalid quota probe object"));
    } else {
      const _Some$2 = _bind$5;
      credits = _Some$2;
    }
    const c_keys = money ? ["balance", "unlimited", "currency"] : ["balance", "unlimited"];
    if (!_M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(credits, c_keys)) {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("credits", "Unexpected quota probe field"));
    }
    const _bind$6 = [];
    const c_out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
    const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(credits, "currency");
    if (_bind$7 === undefined) {
    } else {
      const _Some$2 = _bind$7;
      const _x = _Some$2;
      if (_x.$tag === 4) {
        const _String = _x;
        const _cur = _String._0;
        if (_M0FP37xmatrix13protocol__mbt15collab__routing26probe__is__valid__currency(_cur)) {
          _M0MPB3Map3setGsRPC14json4JsonE(c_out, "currency", new _M0DTPC14json4Json6String(_cur));
        } else {
          return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("credits", "Invalid quota probe credits"));
        }
      } else {
        return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("credits", "Invalid quota probe credits"));
      }
    }
    const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(credits, "balance");
    if (_bind$8 === undefined) {
    } else {
      const _Some$2 = _bind$8;
      const _x = _Some$2;
      if (_x.$tag === 3) {
        const _Number = _x;
        const _b = _Number._0;
        if (_M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(_b) && _b >= 0) {
          parsed_balance = new _M0DTPC16option6OptionGdE4Some(_b);
          const _p = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(c_out, "balance", new _M0DTPC14json4Json6Number(_b, _p));
        } else {
          return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("credits", "Invalid quota probe credits"));
        }
      } else {
        return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("credits", "Invalid quota probe credits"));
      }
    }
    const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(credits, "unlimited");
    if (_bind$9 === undefined) {
    } else {
      const _Some$2 = _bind$9;
      const _x = _Some$2;
      switch (_x.$tag) {
        case 1: {
          is_unlimited = true;
          _M0MPB3Map3setGsRPC14json4JsonE(c_out, "unlimited", _M0DTPC14json4Json4True__);
          break;
        }
        case 2: {
          break;
        }
        default: {
          return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("credits", "Invalid quota probe credits"));
        }
      }
    }
    const _bind$10 = parsed_balance;
    if (_bind$10.$tag === 1) {
      const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(c_out, "currency");
      if (_bind$11 === undefined) {
      } else {
        has_money_balance = true;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "credits", new _M0DTPC14json4Json6Object(c_out));
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "resetCredits");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _rv = _Some;
    const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_rv);
    let rc;
    if (_bind$6 === undefined) {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("account", "Invalid quota probe object"));
    } else {
      const _Some$2 = _bind$6;
      rc = _Some$2;
    }
    if (!_M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(rc, ["availableCount", "nextExpiresAt"])) {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("account", "Unexpected quota probe field"));
    }
    const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(rc, "availableCount");
    let avail;
    if (_bind$7.$tag === 1) {
      const _Some$2 = _bind$7;
      const _n = _Some$2._0;
      if (_M0FP37xmatrix13protocol__mbt15collab__routing21is__safe__int__double(_n) && _n >= 0) {
        avail = _n;
      } else {
        return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("account", "Invalid quota probe reset credits"));
      }
    } else {
      return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("account", "Invalid quota probe reset credits"));
    }
    const _p = undefined;
    const _bind$8 = [{ _0: "availableCount", _1: new _M0DTPC14json4Json6Number(avail, _p) }];
    const r_out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 1), undefined);
    const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(rc, "nextExpiresAt");
    if (_bind$9 === undefined) {
    } else {
      const _Some$2 = _bind$9;
      const _x = _Some$2;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        if (!_M0FP37xmatrix13protocol__mbt15collab__routing22probe__is__valid__text(_s, 40)) {
          return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("account", "Invalid quota probe text"));
        }
        const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(_s);
        if (_bind$10.$tag === 0) {
          return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("account", "Invalid quota probe reset credits expiration"));
        }
        _M0MPB3Map3setGsRPC14json4JsonE(r_out, "nextExpiresAt", new _M0DTPC14json4Json6String(_s));
      } else {
        return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE3Err(_M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("account", "Invalid quota probe text"));
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "resetCredits", new _M0DTPC14json4Json6Object(r_out));
  }
  return new _M0DTPB6ResultGRP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccountRP37xmatrix13protocol__mbt15collab__routing19MbtProbeParseResultE2Ok(new _M0TP37xmatrix13protocol__mbt15collab__routing18ParsedProbeAccount(out.size > 0 ? new _M0DTPC14json4Json6Object(out) : undefined, allowed, has_money_balance, parsed_balance, is_unlimited));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing35quota__probe__parse__response__json(value_json, expected_json, now) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(expected_json);
  let exp_val;
  if (_bind === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("issued_request", "Invalid quota probe object");
  } else {
    const _Some = _bind;
    exp_val = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__request__val(exp_val);
  let req;
  if (_bind$2.$tag === 1) {
    const _Ok = _bind$2;
    req = _Ok._0;
  } else {
    const _Err = _bind$2;
    const _e = _Err._0;
    return _e;
  }
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(now)) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("clock", "Invalid quota probe clock");
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(value_json);
  let row;
  if (_bind$3 === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("response", "Invalid quota probe object");
  } else {
    const _Some = _bind$3;
    const _v = _Some;
    const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$4 === undefined) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("response", "Invalid quota probe object");
    } else {
      const _Some$2 = _bind$4;
      row = _Some$2;
    }
  }
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(row, ["requestId", "connectionEpoch", "results"])) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("response", "Unexpected quota probe field");
  }
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "requestId"), req.requestId)) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("request_id", "Quota probe request or epoch mismatch");
  }
  if (_M0IP016_24default__implPB2Eq10not__equalGOdE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(row, "connectionEpoch"), new _M0DTPC16option6OptionGdE4Some(req.connectionEpoch))) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("connection_epoch", "Quota probe request or epoch mismatch");
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(row, "results");
  let raw_results;
  if (_bind$4 === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("result_count", "Incomplete quota probe response");
  } else {
    const _Some = _bind$4;
    const _a = _Some;
    if (_a.len === req.targets.len) {
      raw_results = _a;
    } else {
      return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("result_count", "Incomplete quota probe response");
    }
  }
  const _bind$5 = [];
  const unseen = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$5, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < req.targets.len) {
      const _bind$6 = req.targets;
      if (i < 0 || i >= _bind$6.len) {
        $panic();
      }
      const _tmp$2 = _bind$6.buf[i]._0;
      const _bind$7 = req.targets;
      if (i < 0 || i >= _bind$7.len) {
        $panic();
      }
      _M0MPB3Map3setGssE(unseen, _tmp$2, _bind$7.buf[i]._1);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const res_allowed_arr = new _M0TPB5ArrayGsE(["targetId", "configurationDigest", "status", "reason", "quotaSource", "quotaObservedAt", "quotaUsages"], 7);
  if (req.quotaAccount) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(res_allowed_arr, "quotaAccount");
  }
  if (req.scopedQuotaUsages) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(res_allowed_arr, "scopedQuotaUsages");
  }
  const res_allowed = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGsE(res_allowed_arr.buf, 0, res_allowed_arr.len));
  const out_results = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < raw_results.len) {
      _L: {
        if (i < 0 || i >= raw_results.len) {
          $panic();
        }
        const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(raw_results.buf[i]);
        let result;
        if (_bind$6 === undefined) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("result", "Invalid quota probe object");
        } else {
          const _Some = _bind$6;
          result = _Some;
        }
        if (!_M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(result, res_allowed)) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("result", "Unexpected quota probe field");
        }
        const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__probe__target__obj(result);
        let _bind$8;
        if (_bind$7.$tag === 1) {
          const _Ok = _bind$7;
          _bind$8 = _Ok._0;
        } else {
          const _Err = _bind$7;
          const _e = _Err._0;
          return _e;
        }
        const _tid = _bind$8._0;
        const _dig = _bind$8._1;
        const _bind$9 = _M0MPB3Map3getGssE(unseen, _tid);
        if (_bind$9 === undefined) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("target_id", "Quota probe target mismatch");
        } else {
          const _Some = _bind$9;
          const _expected_dig = _Some;
          if (!(_expected_dig === _dig)) {
            return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("configuration_digest", "Quota probe target mismatch");
          }
        }
        _M0MPB3Map6removeGssE(unseen, _tid);
        const _p = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(result, "status");
        let status;
        if (_p === undefined) {
          status = "";
        } else {
          const _p$2 = _p;
          status = _p$2;
        }
        if (status === "unavailable") {
          const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(result, "reason");
          let reason;
          if (_p$2 === undefined) {
            reason = "";
          } else {
            const _p$3 = _p$2;
            reason = _p$3;
          }
          const reason_ok = reason === "unsupported" || (reason === "configuration_unavailable" || (reason === "provider_unavailable" || (reason === "timeout" || req.accessGrants && reason === "not_granted")));
          if (!reason_ok || (_M0FP37xmatrix13protocol__mbt15collab__routing19json__obj__has__key(result, "quotaSource") || (_M0FP37xmatrix13protocol__mbt15collab__routing19json__obj__has__key(result, "quotaObservedAt") || (_M0FP37xmatrix13protocol__mbt15collab__routing19json__obj__has__key(result, "quotaUsages") || (_M0FP37xmatrix13protocol__mbt15collab__routing19json__obj__has__key(result, "quotaAccount") || _M0FP37xmatrix13protocol__mbt15collab__routing19json__obj__has__key(result, "scopedQuotaUsages")))))) {
            return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("unavailable", "Invalid unavailable quota probe result");
          }
          const _tmp$3 = { _0: "targetId", _1: new _M0DTPC14json4Json6String(_tid) };
          const _tmp$4 = { _0: "configurationDigest", _1: new _M0DTPC14json4Json6String(_dig) };
          const _p$3 = "unavailable";
          const _bind$10 = [_tmp$3, _tmp$4, { _0: "status", _1: new _M0DTPC14json4Json6String(_p$3) }, { _0: "reason", _1: new _M0DTPC14json4Json6String(reason) }];
          const _p$4 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 4), undefined);
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(out_results, new _M0DTPC14json4Json6Object(_p$4));
          break _L;
        }
        let _tmp$3;
        const _p$2 = "observed";
        if (!(status === _p$2)) {
          _tmp$3 = true;
        } else {
          _tmp$3 = _M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(result, "quotaSource"), _M0FP37xmatrix13protocol__mbt15collab__routing35quota__probe__parse__response__jsonN6constrS3011) || _M0FP37xmatrix13protocol__mbt15collab__routing19json__obj__has__key(result, "reason");
        }
        if (_tmp$3) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("source", "Invalid quota probe source");
        }
        const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(result, "quotaObservedAt");
        let raw_obs_str;
        if (_bind$10 === undefined) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("observation_time", "Invalid quota probe text");
        } else {
          const _Some = _bind$10;
          const _s = _Some;
          if (_M0FP37xmatrix13protocol__mbt15collab__routing22probe__is__valid__text(_s, 40)) {
            raw_obs_str = _s;
          } else {
            return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("observation_time", "Invalid quota probe text");
          }
        }
        const parsed_obs = _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(raw_obs_str);
        let obs_ms;
        if (parsed_obs.$tag === 1) {
          const _Some = parsed_obs;
          const _ms = _Some._0;
          if (_ms > now + 300000) {
            return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__obs__err("observation_in_future", "Invalid quota probe observation time", new _M0DTPC16option6OptionGdE4Some(_ms));
          } else {
            obs_ms = _ms > now ? now : _ms;
          }
        } else {
          return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__obs__err("observation_time", "Invalid quota probe observation time", _M0DTPC16option6OptionGdE4None__);
        }
        let quota_obs_at;
        if (parsed_obs.$tag === 1) {
          const _Some = parsed_obs;
          const _pms = _Some._0;
          quota_obs_at = obs_ms < _pms ? _M0FP37xmatrix13protocol__mbt15collab__routing15format__iso__ms(obs_ms) : raw_obs_str;
        } else {
          quota_obs_at = raw_obs_str;
        }
        const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(result, "quotaAccount");
        let qa;
        if (_bind$11 === undefined) {
          qa = undefined;
        } else {
          const _Some = _bind$11;
          const _v = _Some;
          const _bind$12 = _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__account__val(_v, req.accountBalance, req.resetCredits);
          if (_bind$12.$tag === 1) {
            const _Ok = _bind$12;
            const _a = _Ok._0;
            qa = _a;
          } else {
            const _Err = _bind$12;
            const _e = _Err._0;
            return _e;
          }
        }
        const _bind$12 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(result, "quotaUsages");
        const has_quota_usages_field = !(_bind$12 === undefined);
        const _bind$13 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(result, "quotaUsages");
        let quota_usages;
        if (_bind$13 === undefined) {
          quota_usages = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        } else {
          const _Some = _bind$13;
          const _v = _Some;
          const _bind$14 = _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__windows__val(_v, req.windowLabels, false);
          if (_bind$14.$tag === 1) {
            const _Ok = _bind$14;
            quota_usages = _Ok._0;
          } else {
            const _Err = _bind$14;
            const _e = _Err._0;
            return _e;
          }
        }
        const _bind$14 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(result, "scopedQuotaUsages");
        let scoped_usages;
        if (_bind$14 === undefined) {
          scoped_usages = undefined;
        } else {
          const _Some = _bind$14;
          const _v = _Some;
          const _bind$15 = _M0FP37xmatrix13protocol__mbt15collab__routing26parse__probe__windows__val(_v, true, true);
          if (_bind$15.$tag === 1) {
            const _Ok = _bind$15;
            const _ws = _Ok._0;
            scoped_usages = _ws;
          } else {
            const _Err = _bind$15;
            const _e = _Err._0;
            return _e;
          }
        }
        let qa_exhausted_unitless;
        if (qa === undefined) {
          qa_exhausted_unitless = false;
        } else {
          const _Some = qa;
          const _a = _Some;
          qa_exhausted_unitless = _M0IPC16option6OptionPB2Eq5equalGbE(_a.allowed, _M0FP37xmatrix13protocol__mbt15collab__routing35quota__probe__parse__response__jsonN6constrS3012) && (!_a.unlimited && _M0IPC16option6OptionPB2Eq5equalGdE(_a.balance, _M0FP37xmatrix13protocol__mbt15collab__routing35quota__probe__parse__response__jsonN6constrS3013));
        }
        let qa_allowed_true;
        if (qa === undefined) {
          qa_allowed_true = false;
        } else {
          const _Some = qa;
          const _a = _Some;
          qa_allowed_true = _M0IPC16option6OptionPB2Eq5equalGbE(_a.allowed, _M0FP37xmatrix13protocol__mbt15collab__routing35quota__probe__parse__response__jsonN6constrS3014);
        }
        let qa_has_balance;
        if (qa === undefined) {
          qa_has_balance = false;
        } else {
          const _Some = qa;
          const _a = _Some;
          qa_has_balance = _a.hasBalance;
        }
        const verdict_only = req.accountVerdictOnly && (qa_allowed_true || qa_exhausted_unitless);
        let scoped_nonempty;
        if (scoped_usages === undefined) {
          scoped_nonempty = false;
        } else {
          const _Some = scoped_usages;
          const _s = _Some;
          scoped_nonempty = _s.len > 0;
        }
        if (has_quota_usages_field) {
          if (quota_usages.len === 0) {
            return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window_count", "Invalid quota probe window count");
          }
        } else {
          if (!scoped_nonempty && (!qa_has_balance && !verdict_only)) {
            return _M0FP37xmatrix13protocol__mbt15collab__routing15probe__val__err("window_count", "Invalid quota probe window count");
          }
        }
        const _tmp$4 = { _0: "targetId", _1: new _M0DTPC14json4Json6String(_tid) };
        const _tmp$5 = { _0: "configurationDigest", _1: new _M0DTPC14json4Json6String(_dig) };
        const _p$3 = "observed";
        const _tmp$6 = { _0: "status", _1: new _M0DTPC14json4Json6String(_p$3) };
        const _p$4 = "provider_api";
        const _bind$15 = [_tmp$4, _tmp$5, _tmp$6, { _0: "quotaSource", _1: new _M0DTPC14json4Json6String(_p$4) }, { _0: "quotaObservedAt", _1: new _M0DTPC14json4Json6String(quota_obs_at) }, { _0: "quotaUsages", _1: new _M0DTPC14json4Json5Array(quota_usages) }];
        const r_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$15, 0, 6), undefined);
        if (scoped_usages === undefined) {
        } else {
          const _Some = scoped_usages;
          const _su = _Some;
          _M0MPB3Map3setGsRPC14json4JsonE(r_obj, "scopedQuotaUsages", new _M0DTPC14json4Json5Array(_su));
        }
        if (qa === undefined) {
        } else {
          const _Some = qa;
          const _a = _Some;
          const _bind$16 = _a.json;
          if (_bind$16 === undefined) {
          } else {
            const _Some$2 = _bind$16;
            const _aj = _Some$2;
            _M0MPB3Map3setGsRPC14json4JsonE(r_obj, "quotaAccount", _aj);
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(out_results, new _M0DTPC14json4Json6Object(r_obj));
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p = req.requestId;
  const _tmp$3 = { _0: "requestId", _1: new _M0DTPC14json4Json6String(_p) };
  const _p$2 = req.connectionEpoch;
  const _p$3 = undefined;
  const _bind$6 = [_tmp$3, { _0: "connectionEpoch", _1: new _M0DTPC14json4Json6Number(_p$2, _p$3) }, { _0: "results", _1: new _M0DTPC14json4Json5Array(out_results) }];
  const resp = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 3), undefined);
  return _M0FP37xmatrix13protocol__mbt15collab__routing9probe__ok(_M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(resp), false, 0, undefined));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing9mk__words(title, explanation, steps) {
  return new _M0TP37xmatrix13protocol__mbt15collab__routing15MbtProblemWords(title, explanation, steps);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row(code, en_title, en_exp, en_steps, zh_title, zh_exp, zh_steps) {
  return new _M0TP37xmatrix13protocol__mbt15collab__routing18MbtProblemRowEntry(code, _M0FP37xmatrix13protocol__mbt15collab__routing9mk__words(en_title, en_exp, en_steps), _M0FP37xmatrix13protocol__mbt15collab__routing9mk__words(zh_title, zh_exp, zh_steps));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing22handoff__refusal__rows() {
  return [_M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("registration_quota_exhausted", "{successor} couldn't take over {source}: out of quota", "{source} has stopped and its work is kept, but every {successor} that could continue it has used up its provider quota, so no new Agent started.", ["Hand it to another Agent: send {other}. xMatrix picks one that still has quota.", "Or wait until {successor}'s quota resets, then send the same handoff again."], "{successor} 额度用完了，没能接手 {source}", "{source} 已经停下，工作都保留着；但所有能接手的 {successor} 都用完了服务商额度，所以没有新的 Agent 启动。", ["换一个 Agent 接手：发送 {other}，xMatrix 会挑一个还有额度的。", "或者等 {successor} 的额度重置后，再发一次同样的交接。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("no_machine", "No machine here can run {successor}", "{source} has stopped and its work is kept, but none of the machines this conversation can use runs {successor}, so no new Agent started.", ["Hand it to another Agent: send {other}.", "Or connect a machine that runs {successor}, then send the same handoff again."], "这里没有能运行 {successor} 的电脑", "{source} 已经停下，工作都保留着；但这个对话能用的电脑上都没有 {successor}，所以没有新的 Agent 启动。", ["换一个 Agent 接手：发送 {other}。", "或者接入一台装了 {successor} 的电脑，再发一次同样的交接。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("registration_daemon_offline", "The computer that runs {successor} is offline", "{source} has stopped and its work is kept, but xMatrix can't reach the computer {successor} runs on, so no new Agent started.", ["Turn that computer on and open xMatrix there, then send the same handoff again.", "Or hand it to another Agent: send {other}."], "运行 {successor} 的电脑离线了", "{source} 已经停下，工作都保留着；但xMatrix 连不上运行 {successor} 的电脑，所以没有新的 Agent 启动。", ["打开那台电脑并启动 xMatrix，再发一次同样的交接。", "或者换一个 Agent 接手：发送 {other}。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("launch_failed", "{successor} didn't start after {source} stopped", "{source} has stopped and its work is kept, but {successor} could not be started.", ["Hand it to another Agent: send {other}.", "Or send the same handoff again."], "{source} 停下后，{successor} 没有启动", "{source} 已经停下，工作都保留着；但{successor} 没能启动。", ["换一个 Agent 接手：发送 {other}。", "或者再发一次同样的交接。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("handoff_kept_quota_exhausted", "{successor} couldn't take over {source}: out of quota", "Every {successor} that could take over currently reads as out of provider quota. {source} keeps running while xMatrix verifies fresh quota and will hand off automatically if headroom is confirmed within a minute.", ["Hand it to another Agent: send {other}. xMatrix picks one that still has quota.", "Or wait until {successor}'s quota resets, then send the same handoff again."], "{successor} 额度用完了，没能接手 {source}", "所有能接手的 {successor} 当前读数均显示服务商额度已用完。{source} 会继续运行；xMatrix 正在实时复核额度，若 1 分钟内确认有余量将自动完成交接。", ["换一个 Agent 接手：发送 {other}，xMatrix 会挑一个还有额度的。", "或者等 {successor} 的额度重置后，再发一次同样的交接。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("handoff_kept_placement_quota_exhausted", "{successor} couldn't take over {source} on that machine: out of quota", "This handoff is pinned to one machine (by machine: or {source}'s registered directory), and {successor} there currently reads as out of provider quota. {source} keeps running while xMatrix verifies fresh quota and will hand off automatically if headroom is confirmed within a minute.", ["Name another machine: add machine:<name> after {successor}. A registered directory stays on its machine.", "Or hand it to another Agent: send {other}."], "{successor} 在那台电脑上额度用完了，没能接手 {source}", "这次交接被限定在一台电脑上（交接里写了 machine:，或者 {source} 用的是注册目录），而那里的 {successor} 当前读数显示服务商额度已用完。{source} 会继续运行；xMatrix 正在实时复核额度，若 1 分钟内确认有余量将自动完成交接。", ["换一台电脑：在 {successor} 后面写 machine:<名字>。注册目录只能留在它所在的电脑上。", "或者换一个 Agent 接手：发送 {other}。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("handoff_kept_placement", "{successor} can't take over {source} on that machine", "This handoff is held to one machine, by its machine: condition or by {source}'s registered directory, and no {successor} there can start now (offline, unavailable, or not installed). {source} keeps running; nothing was stopped or started.", ["Name another machine: add machine:<name> after {successor}. A registered directory stays on its machine.", "Or hand it to another Agent: send {other}."], "{successor} 没法在那台电脑上接手 {source}", "这次交接被限定在一台电脑上（交接里写了 machine:，或者 {source} 用的是注册目录），而那里的 {successor} 现在启动不了（离线、不可用或没装）。{source} 继续运行，什么都没停、什么都没启动。", ["换一台电脑：在 {successor} 后面写 machine:<名字>。注册目录只能留在它所在的电脑上。", "或者换一个 Agent 接手：发送 {other}。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("handoff_kept_unavailable", "{successor} can't take over {source} now", "No machine this conversation can use can start {successor} with these conditions. {source} keeps running; nothing was stopped or started.", ["Hand it to another Agent: send {other}.", "Or change the conditions, then send the handoff again."], "{successor} 现在没法接手 {source}", "这个对话能用的电脑都没法按这些条件启动 {successor}。{source} 继续运行，什么都没停、什么都没启动。", ["换一个 Agent 接手：发送 {other}。", "或者改一下条件，再发一次交接。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("handoff_source_stop_pending", "{source} is still stopping", "A handoff stops {source} before {successor} starts. Its computer hasn't confirmed the stop yet, so {successor} hasn't started.", ["Wait until {source} shows Stopped, then send the same handoff again."], "{source} 还在停止中", "交接会先停下 {source} 再启动 {successor}。它的电脑还没确认已经停下，所以 {successor} 还没启动。", ["等 {source} 显示 Stopped 后，再发一次同样的交接。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("handoff_source_stop_unavailable", "{source} couldn't be stopped for the handoff", "A handoff stops {source} before {successor} starts, and that stop didn't go through. {source} keeps its work; nothing new started.", ["Check that the computer {source} runs on is online, then send the same handoff again."], "没能停下 {source} 来交接", "交接会先停下 {source} 再启动 {successor}，这一步没有成功。{source} 的工作都还在，没有启动新的 Agent。", ["确认运行 {source} 的电脑在线，再发一次同样的交接。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("handoff_location_conflict", "{successor} has to continue where {source} worked", "A handoff keeps {source}'s repository or directory. This one asked for a different repo: or pwd:, so nothing was stopped or started.", ["Remove the repo: or pwd: condition and send the handoff again."], "{successor} 只能在 {source} 原来的位置接着做", "交接会沿用 {source} 的仓库或目录，这次却指定了别的 repo: 或 pwd:，所以什么都没停、什么都没启动。", ["去掉 repo: 或 pwd: 条件，再发一次交接。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("handoff_source_not_transferable", "{source} can't be handed off", "{source} works for this Space's management or a direct conversation, and stays where it is. Nothing was stopped or started.", ["Start {successor} on its own instead."], "{source} 不能交接", "{source} 负责这个 Space 的管理或私聊对话，会一直留在原处。什么都没停、什么都没启动。", ["需要的话，直接单独启动 {successor}。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("lifecycle_source_not_found", "{source} isn't in this conversation", "xMatrix found no {source} here to hand off. Nothing was stopped or started.", ["Check the number after the Agent's name in the member list, then send the handoff again."], "这个对话里没有 {source}", "xMatrix 在这里找不到要交接的 {source}，什么都没停、什么都没启动。", ["在成员列表里核对 Agent 名字后面的编号，再发一次交接。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("lifecycle_source_invalid", "{source} belongs to another conversation", "A handoff only moves an Agent of this conversation. Nothing was stopped or started.", ["Send the handoff in the conversation {source} works in."], "{source} 属于别的对话", "交接只能移交这个对话里的 Agent，什么都没停、什么都没启动。", ["到 {source} 所在的对话里发送交接。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("invalid_registration_launch", "This handoff couldn't be read", "Nothing was stopped or started.", ["Write it as {source}:handoff:@<agent>, for example {source}:handoff:@auto."], "这条交接没法识别", "什么都没停、什么都没启动。", ["写成 {source}:handoff:@<agent>，比如 {source}:handoff:@auto。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("registration_handoff_failed", "{source} wasn't handed off to {successor}", "xMatrix could not finish the handoff.", ["Check whether {source} is still running, then send the handoff again, or send {other}."], "{source} 没有交接给 {successor}", "xMatrix 没能完成这次交接。", ["先看看 {source} 是否还在运行，再发一次交接，或者发送 {other}。"])];
}
function _M0FP37xmatrix13protocol__mbt15collab__routing21reborn__refusal__rows() {
  return [_M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("lifecycle_source_not_found", "{source} isn't in this conversation", "xMatrix found no {source} here to restart. Nothing was started.", ["Check the number after the Agent's name in the member list, then send the reborn again."], "这个对话里没有 {source}", "xMatrix 在这里找不到要重启的 {source}，什么都没有启动。", ["在成员列表里核对 Agent 名字后面的编号，再发一次 reborn。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("lifecycle_source_invalid", "{source} belongs to another conversation", "A reborn only restarts an Agent of this conversation. Nothing was started.", ["Send the reborn in the conversation {source} works in."], "{source} 属于别的对话", "reborn 只能重启这个对话里的 Agent，什么都没有启动。", ["到 {source} 所在的对话里发送 reborn。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("reborn_target_lookup_failed", "xMatrix couldn't read {source}", "{source} could not be read, or you don't have access to it. Nothing was started.", ["Check that you can still see {source} in this conversation, then send the reborn again."], "xMatrix 读不到 {source}", "读取 {source} 失败，或者你没有它的权限，什么都没有启动。", ["确认你在这个对话里还能看到 {source}，再发一次 reborn。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("registration_quota_exhausted", "{source} can't restart: out of quota", "Every machine that runs {source}'s Agent has used up its provider quota. Nothing was started.", ["Wait for the quota to reset, then send the reborn again.", "Or hand the work to another Agent: send {source}:handoff:@auto."], "{source} 额度用完了，没法重启", "能运行 {source} 的电脑都用完了服务商额度，什么都没有启动。", ["等额度重置后，再发一次 reborn。", "或者交给别的 Agent：发送 {source}:handoff:@auto。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("registration_daemon_offline", "The computer that runs {source} is offline", "xMatrix can't reach the computer {source} runs on. Nothing was started.", ["Turn that computer on and open xMatrix there, then send the reborn again.", "Or hand the work to another Agent: send {source}:handoff:@auto."], "运行 {source} 的电脑离线了", "xMatrix 连不上运行 {source} 的电脑，什么都没有启动。", ["打开那台电脑并启动 xMatrix，再发一次 reborn。", "或者交给别的 Agent：发送 {source}:handoff:@auto。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("registration_reborn_failed", "{source} couldn't be restarted", "xMatrix could not prepare the restart. Nothing was started.", ["Check that {source}'s Agent is still connected to this Space, then send the reborn again."], "{source} 没能重启", "xMatrix 没能准备好这次重启，什么都没有启动。", ["确认 {source} 的 Agent 还接在这个 Space 上，再发一次 reborn。"])];
}
function _M0FP37xmatrix13protocol__mbt15collab__routing22startup__failure__rows() {
  return [_M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("startup_failed", "{agent} couldn't start on {machine}", "Nothing is running. The machine reported:", ["Send your message again.", "If it fails the same way, address another Agent."], "{agent} 没能在 {machine} 上启动", "现在没有任何东西在运行。那台电脑报告：", ["再发一次消息。", "如果还是同样失败，换一个 Agent。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("repository_access_unavailable", "{agent} couldn't reach the repository", "This Space's GitHub connection can't access it, so {agent} didn't start on {machine}. GitHub said:", ["Check that the repository is in the GitHub app's installation for this Space.", "Then send your message again."], "{agent} 访问不到这个仓库", "这个 Space 的 GitHub 连接访问不了它，所以 {agent} 没有在 {machine} 上启动。GitHub 的原话：", ["确认这个仓库在这个 Space 的 GitHub 应用授权范围里。", "然后再发一次消息。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("machine_not_answering", "{machine} didn't answer", "{machine} is connected but never answered the start command for {agent}. Nothing was started.", ["Restart xMatrix on {machine}.", "Then send your message again."], "{machine} 没有响应", "{machine} 连着，但一直没有响应启动 {agent} 的指令，什么都没有启动。", ["在 {machine} 上重启 xMatrix。", "然后再发一次消息。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("harness_refused", "{agent}'s harness is explicitly refused by xMatrix", "xMatrix refuses to run this harness for privacy and credential-boundary reasons:", ["Address another supported Agent instead.", "See https://xmatrix.page/docs/agents#unsupported-harnesses for details."], "xMatrix 明确拒绝运行 {agent} 对应的程序", "出于隐私与凭证边界原因，xMatrix 明确拒绝运行该程序：", ["请改用其他受支持的 Agent。", "详见 https://xmatrix.page/docs/agents#unsupported-harnesses 。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("harness_missing", "{agent}'s program isn't installed on {machine}", "The machine couldn't find the program that runs {agent}:", ["Install it on {machine}, or open a new terminal there if you just installed it.", "Then send your message again."], "{machine} 上没有装 {agent} 的程序", "那台电脑找不到运行 {agent} 的程序：", ["在 {machine} 上安装它；刚装好的话，在那台电脑上开一个新终端。", "然后再发一次消息。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("harness_session_in_use", "{agent}'s session is open somewhere else", "Another program on {machine} still holds {agent}'s session, so it can't resume here:", ["Close the other program using this session on {machine}.", "Then send your message again."], "{agent} 的会话在别处开着", "{machine} 上还有别的程序占着 {agent} 的会话，所以没法在这里接着用：", ["在 {machine} 上关掉占用这个会话的程序。", "然后再发一次消息。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("repository_base_unresolved", "{agent} couldn't find the repository's default branch", "{machine} couldn't work out which branch to start {agent} from:", ["Check that the repository has a default branch on GitHub.", "Then send your message again."], "{agent} 找不到仓库的默认分支", "{machine} 没法确定从哪个分支启动 {agent}：", ["确认这个仓库在 GitHub 上有默认分支。", "然后再发一次消息。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("machine_disk_full", "{machine} is out of disk space", "{agent} couldn't start because {machine} has no space left:", ["Free up disk space on {machine}.", "Then send your message again."], "{machine} 磁盘满了", "{machine} 没有剩余空间，{agent} 没能启动：", ["清理 {machine} 的磁盘空间。", "然后再发一次消息。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("repository_fetch_failed", "{machine} couldn't fetch the repository", "{agent} needs the latest code, and fetching it failed:", ["Check {machine}'s network and its access to GitHub.", "Then send your message again."], "{machine} 拉不下来仓库", "{agent} 需要最新的代码，拉取失败了：", ["检查 {machine} 的网络，以及它能不能访问 GitHub。", "然后再发一次消息。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("remote_repo_fetch", "Fetching the repository on {machine} timed out", "{agent} didn't start because getting the code took too long:", ["Check {machine}'s network and proxy.", "Then send your message again; a second fetch is usually faster."], "{machine} 拉取仓库超时了", "获取代码太慢，{agent} 没有启动：", ["检查 {machine} 的网络和代理。", "然后再发一次消息，第二次拉取一般会快一些。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("remote_repo_access", "{machine} can't access the repository", "{agent} didn't start because the repository refused {machine}:", ["Check that the repository exists and this Space's GitHub connection can reach it.", "Then send your message again."], "{machine} 访问不了这个仓库", "仓库拒绝了 {machine}，{agent} 没有启动：", ["确认仓库存在，并且这个 Space 的 GitHub 连接能访问它。", "然后再发一次消息。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("machine_unavailable", "{machine} isn't reachable", "xMatrix couldn't hand {agent} to {machine}:", ["Make sure {machine} is on and xMatrix is open there.", "Then send your message again, or address another Agent."], "连不上 {machine}", "xMatrix 没法把 {agent} 交给 {machine}：", ["确认 {machine} 已开机，并且打开了 xMatrix。", "然后再发一次消息，或者换一个 Agent。"])];
}
function _M0FP37xmatrix13protocol__mbt15collab__routing32launch__rejection__problem__rows() {
  return [_M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("registration_launch_changed", "This summon's setup changed while it was starting", "An earlier start for the same message already used different settings, so no new Agent was started.", ["Send the message again with the setup you want now.", "If you edited a message that was already launching, wait for that start to finish, or address another Agent."], "这次召唤的配置和正在启动的那次不一致", "同一条消息先前的启动已经用了另一套配置，所以没有再启动新的 Agent。", ["按你现在想要的配置再发一次消息。", "如果是改了正在启动的消息，等先发出去的那次完成，或者换一个 Agent。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("registration_source_changed", "The message changed before the Agent could start", "The summon's text was edited while xMatrix was still preparing the launch, so nothing started.", ["Send the message again once you're done editing.", "Or address another Agent if you want a fresh start."], "启动还没准备好时，原消息被改过了", "xMatrix 还在准备启动时消息被改了，所以什么都没有启动。", ["改完后再发一次消息。", "或者换一个 Agent 重新开始。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("registration_environment_changed", "The chosen computer changed before the Agent could start", "The selected machine changed while xMatrix was still preparing the launch, so nothing started.", ["Send the message again with the computer you want.", "Or leave the machine out and let xMatrix pick one."], "启动还没准备好时，选中的电脑变了", "xMatrix 还在准备启动时选中的电脑变了，所以什么都没有启动。", ["按你想用的电脑再发一次消息。", "或者不指定电脑，让 xMatrix 自己选。"]), _M0FP37xmatrix13protocol__mbt15collab__routing7mk__row("idempotency_mismatch", "This summon no longer matches its original request", "xMatrix refused a second start that did not match the first request, so no second Agent was started.", ["Send a new message with the setup you want.", "Or address another Agent."], "这次召唤和它最初的请求对不上了", "xMatrix 拒绝了与第一次请求不一致的第二次启动，所以没有再启动第二个 Agent。", ["用你想要的配置发一条新消息。", "或者换一个 Agent。"])];
}
function _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entries() {
  const entries = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntryE([_M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3138, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3139, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3140, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3141, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3142, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3143, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3144, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3145, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3146, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3147, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3148, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3149, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3150, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3151, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3152, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3153, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3154, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3155, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3156, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3157, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3158, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3159, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3160, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3161, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3162, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3163, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3164, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3165, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3166, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3167, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3168, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3169, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3170, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3171, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3172], 35);
  const jev_reasons = [_M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3173, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3174, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3175, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3176, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3177, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3178, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3179, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3180];
  const phases = [_M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3181, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN5tupleS3182];
  let _tmp = 0;
  while (true) {
    const p = _tmp;
    if (p < phases.length) {
      const _bind = p >>> 0 < phases.length ? phases[p] : $oob();
      const _phase_key = _bind._0;
      const _phase_zh = _bind._1;
      let _tmp$2 = 0;
      while (true) {
        const r = _tmp$2;
        if (r < jev_reasons.length) {
          const _bind$2 = r >>> 0 < jev_reasons.length ? jev_reasons[r] : $oob();
          const _reason = _bind$2._0;
          const _desc = _bind$2._1;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(entries, new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry(`registration_${_phase_key}_${_reason}`, `xMatrix 在${_phase_zh}时${_desc}。`));
          _tmp$2 = r + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const mention_codes = ["launch_not_requested", "summon_intent_reference", "summon_intent_explanation", "summon_intent_example"];
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < mention_codes.length) {
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(entries, new _M0TP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntry(i >>> 0 < mention_codes.length ? mention_codes[i] : $oob(), _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN17mention__only__zhS3225));
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const tail = [_M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3183, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3184, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3185, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3186, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3187, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3188, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3189, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3190, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3191, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3192, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3193, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3194, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3195, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3196, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3197, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3198, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3199, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3200, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3201, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3202, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3203, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3204, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3205, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3206, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3207, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3208, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3209, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3210, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3211, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3212, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3213, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3214, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3215, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3216, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3217, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3218, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3219, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3220, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3221, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3222, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3223, _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entriesN6recordS3224];
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < tail.length) {
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(entries, i >>> 0 < tail.length ? tail[i] : $oob());
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing14MbtLocaleEntryE(entries.buf, 0, entries.len));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing28wake__extra__causes__entries() {
  return [_M0FP37xmatrix13protocol__mbt15collab__routing28wake__extra__causes__entriesN6recordS3245, _M0FP37xmatrix13protocol__mbt15collab__routing28wake__extra__causes__entriesN6recordS3246, _M0FP37xmatrix13protocol__mbt15collab__routing28wake__extra__causes__entriesN6recordS3247, _M0FP37xmatrix13protocol__mbt15collab__routing28wake__extra__causes__entriesN6recordS3248, _M0FP37xmatrix13protocol__mbt15collab__routing28wake__extra__causes__entriesN6recordS3249];
}
function _M0FP37xmatrix13protocol__mbt15collab__routing37permanent__wake__refusal__codes__list() {
  return ["instance_not_found", "registration_not_found", "registration_reborn_unregistered", "registration_reborn_not_registered", "registration_environment_missing", "registration_reborn_repo_pool_invalid", "reborn_source_fenced", "handoff_source_transferred", "forbidden", "registration_not_granted", "registration_revoked", "registration_disabled", "registration_membership", "registration_caller", "registration_resources"];
}
function _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entries() {
  return [_M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3250, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3251, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3252, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3253, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3254, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3255, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3256, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3257, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3258, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3259, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3260, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3261, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3262, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3263, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3264, _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entriesN6recordS3265];
}
function _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entries() {
  return [_M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3266, _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3267, _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3268, _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3269, _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3270, _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3271, _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3272, _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3273, _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3274, _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3275, _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entriesN6recordS3276];
}
function _M0FP37xmatrix13protocol__mbt15collab__routing26problem__handoff__refusals() {
  return _M0FP37xmatrix13protocol__mbt15collab__routing22handoff__refusal__rows();
}
function _M0FP37xmatrix13protocol__mbt15collab__routing25problem__reborn__refusals() {
  return _M0FP37xmatrix13protocol__mbt15collab__routing21reborn__refusal__rows();
}
function _M0FP37xmatrix13protocol__mbt15collab__routing26problem__startup__failures() {
  return _M0FP37xmatrix13protocol__mbt15collab__routing22startup__failure__rows();
}
function _M0FP37xmatrix13protocol__mbt15collab__routing38problem__launch__rejection__causes__zh() {
  return _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entries();
}
function _M0FP37xmatrix13protocol__mbt15collab__routing28problem__wake__extra__causes() {
  return _M0FP37xmatrix13protocol__mbt15collab__routing28wake__extra__causes__entries();
}
function _M0FP37xmatrix13protocol__mbt15collab__routing40problem__permanent__wake__refusal__codes() {
  return _M0FP37xmatrix13protocol__mbt15collab__routing37permanent__wake__refusal__codes__list();
}
function _M0FP37xmatrix13protocol__mbt15collab__routing36problem__reborn__failure__causes__zh() {
  return _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entries();
}
function _M0FP37xmatrix13protocol__mbt15collab__routing33problem__routing__failure__causes() {
  return _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entries();
}
function _M0FP37xmatrix13protocol__mbt15collab__routing23problem__fill__template(template, keys, values) {
  const len = template.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      if ((_tmp >>> 0 < template.length ? template.charCodeAt(_tmp) : $oob()) === 123) {
        let j = i + 1 | 0;
        while (true) {
          let _tmp$2;
          if (j < len) {
            const _tmp$3 = j;
            const _p = _tmp$3 >>> 0 < template.length ? template.charCodeAt(_tmp$3) : $oob();
            _tmp$2 = _p >= 97 && _p <= 122;
          } else {
            _tmp$2 = false;
          }
          if (_tmp$2) {
            j = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$2;
        if (j > (i + 1 | 0)) {
          let _tmp$3;
          if (j < len) {
            const _tmp$4 = j;
            _tmp$3 = (_tmp$4 >>> 0 < template.length ? template.charCodeAt(_tmp$4) : $oob()) === 125;
          } else {
            _tmp$3 = false;
          }
          _tmp$2 = _tmp$3;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          const name = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(template, i + 1 | 0, j);
          let found = false;
          const limit = keys.length < values.length ? keys.length : values.length;
          let _tmp$3 = 0;
          while (true) {
            const k = _tmp$3;
            if (k < limit) {
              if ((k >>> 0 < keys.length ? keys[k] : $oob()) === name) {
                const _p = k >>> 0 < values.length ? values[k] : $oob();
                buf.val = `${buf.val}${_p}`;
                found = true;
                break;
              }
              _tmp$3 = k + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (!found) {
            const _p = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(template, i, j + 1 | 0);
            buf.val = `${buf.val}${_p}`;
          }
          i = j + 1 | 0;
          continue;
        }
      }
      const _p = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(template, i, i + 1 | 0);
      buf.val = `${buf.val}${_p}`;
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing11fill__words(words, keys, values) {
  const steps = _M0MPC15array10FixedArray5makeiGsE(words.steps.length, (i) => {
    const _tmp = words.steps;
    return _M0FP37xmatrix13protocol__mbt15collab__routing23problem__fill__template(i >>> 0 < _tmp.length ? _tmp[i] : $oob(), keys, values);
  });
  return new _M0TP37xmatrix13protocol__mbt15collab__routing15MbtProblemWords(_M0FP37xmatrix13protocol__mbt15collab__routing23problem__fill__template(words.title, keys, values), _M0FP37xmatrix13protocol__mbt15collab__routing23problem__fill__template(words.explanation, keys, values), steps);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing19find__row__by__code(rows, code) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < rows.length) {
      if ((i >>> 0 < rows.length ? rows[i] : $oob()).code === code) {
        return i >>> 0 < rows.length ? rows[i] : $oob();
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(s, prefix) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing37problem__lifecycle__refusal__row__key(kind, code) {
  if (kind === "handoff") {
    const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing19find__row__by__code(_M0FP37xmatrix13protocol__mbt15collab__routing22handoff__refusal__rows(), code);
    if (_bind === undefined) {
      if (code === "registration_not_found" || (code === "registration_harness_unavailable" || code === "registration_machine_unavailable")) {
        return "no_machine";
      } else {
        let _tmp;
        if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(code, "registration_")) {
          const _p = "registration_handoff_failed";
          _tmp = !(code === _p);
        } else {
          _tmp = false;
        }
        if (_tmp) {
          return "launch_failed";
        } else {
          return "registration_handoff_failed";
        }
      }
    } else {
      return code;
    }
  } else {
    const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing19find__row__by__code(_M0FP37xmatrix13protocol__mbt15collab__routing21reborn__refusal__rows(), code);
    return _bind === undefined ? "registration_reborn_failed" : code;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing23problem__other__handoff(source, successor) {
  let _tmp;
  if (successor === undefined) {
    _tmp = "";
  } else {
    const _p = successor;
    _tmp = _p;
  }
  const trimmed = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp));
  return trimmed === "@auto" ? `${source}:handoff:@<agent>` : `${source}:handoff:@auto`;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing34problem__lifecycle__refusal__words(kind, code, locale, source, successor) {
  const row_key = _M0FP37xmatrix13protocol__mbt15collab__routing37problem__lifecycle__refusal__row__key(kind, code);
  const rows = kind === "handoff" ? _M0FP37xmatrix13protocol__mbt15collab__routing22handoff__refusal__rows() : _M0FP37xmatrix13protocol__mbt15collab__routing21reborn__refusal__rows();
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing19find__row__by__code(rows, row_key);
  let row;
  if (_bind === undefined) {
    const _tmp = rows.length - 1 | 0;
    row = _tmp >>> 0 < rows.length ? rows[_tmp] : $oob();
  } else {
    const _Some = _bind;
    row = _Some;
  }
  let succ;
  if (successor === undefined) {
    succ = locale === "zh" ? "新的 Agent" : "the new Agent";
  } else {
    const _Some = successor;
    succ = _Some;
  }
  const other = _M0FP37xmatrix13protocol__mbt15collab__routing23problem__other__handoff(source, successor);
  return _M0FP37xmatrix13protocol__mbt15collab__routing11fill__words(locale === "zh" ? row.zh : row.en, ["source", "successor", "other"], [source, succ, other]);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing15index__of__char(s, target, from) {
  const len = s.length;
  let i = from < 0 ? 0 : from;
  while (true) {
    if (i < len) {
      const _tmp = i;
      if ((_tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob()) === target) {
        return i;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing22is__lower__snake__code(s, max_len) {
  const len = s.length;
  if (len === 0 || len > max_len) {
    return false;
  }
  const _p = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (!(_p >= 97 && _p <= 122)) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(c >= 97 && c <= 122 || (c >= 48 && c <= 57 || c === 95))) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__code(code, body) {
  if (code === undefined) {
  } else {
    const _Some = code;
    const _c = _Some;
    if (_c.length > 0) {
      return _c;
    }
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(body, _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN15handoff__prefixS3342)) {
    const len = body.length;
    let i = _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN15handoff__prefixS3342.length;
    const src_start = i;
    while (true) {
      let _tmp;
      if (i < len) {
        const _tmp$2 = i;
        _tmp = !_M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$2 >>> 0 < body.length ? body.charCodeAt(_tmp$2) : $oob());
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
    if (i > src_start && _M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(_M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(body, i, len), " to ")) {
      const after_to = i + 4 | 0;
      let p = after_to + 1 | 0;
      while (true) {
        if (p < len) {
          let _tmp;
          const _tmp$2 = p - 1 | 0;
          if ((_tmp$2 >>> 0 < body.length ? body.charCodeAt(_tmp$2) : $oob()) === 32) {
            const _tmp$3 = p;
            _tmp = (_tmp$3 >>> 0 < body.length ? body.charCodeAt(_tmp$3) : $oob()) === 40;
          } else {
            _tmp = false;
          }
          if (_tmp) {
            const close = _M0FP37xmatrix13protocol__mbt15collab__routing15index__of__char(body, 41, p + 1 | 0);
            let _tmp$3;
            if (close > (p + 1 | 0)) {
              let _tmp$4;
              if ((close + 1 | 0) < len) {
                const _tmp$5 = close + 1 | 0;
                _tmp$4 = (_tmp$5 >>> 0 < body.length ? body.charCodeAt(_tmp$5) : $oob()) === 46;
              } else {
                _tmp$4 = false;
              }
              _tmp$3 = _tmp$4;
            } else {
              _tmp$3 = false;
            }
            if (_tmp$3) {
              const candidate = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(body, p + 1 | 0, close);
              if (_M0FP37xmatrix13protocol__mbt15collab__routing22is__lower__snake__code(candidate, 80)) {
                let has_nl = false;
                let _tmp$4 = after_to;
                while (true) {
                  const k = _tmp$4;
                  if (k < (p - 1 | 0)) {
                    const c = k >>> 0 < body.length ? body.charCodeAt(k) : $oob();
                    if (c === 10 || c === 13) {
                      has_nl = true;
                      break;
                    }
                    _tmp$4 = k + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                if (!has_nl) {
                  return candidate;
                }
              }
            }
          }
          p = p + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(body, _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN14reborn__prefixS3343)) {
    const close = _M0FP37xmatrix13protocol__mbt15collab__routing15index__of__char(body, 93, _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN14reborn__prefixS3343.length);
    if (close > _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN14reborn__prefixS3343.length && _M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(_M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(body, close, body.length), "] for ")) {
      const candidate = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(body, _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN14reborn__prefixS3343.length, close);
      if (_M0FP37xmatrix13protocol__mbt15collab__routing22is__lower__snake__code(candidate, 80)) {
        return candidate;
      }
    }
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(body, _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN18not__found__prefixS3344)) {
    let i = _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN18not__found__prefixS3344.length;
    const len = body.length;
    while (true) {
      let _tmp;
      if (i < len) {
        const _tmp$2 = i;
        _tmp = !_M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$2 >>> 0 < body.length ? body.charCodeAt(_tmp$2) : $oob());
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
    if (i > _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN18not__found__prefixS3344.length) {
      const rest = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(body, i, len);
      if (rest === " to hand off." || rest === " to reborn.") {
        return _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN6constrS3340;
      }
    }
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(body, "xMatrix refused an invalid handoff source for ") || _M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(body, "xMatrix refused an invalid reborn target for ")) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__codeN6constrS3341;
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing32problem__startup__failure__words(code, locale, agent, machine) {
  const rows = _M0FP37xmatrix13protocol__mbt15collab__routing22startup__failure__rows();
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing19find__row__by__code(rows, code);
  let row;
  if (_bind === undefined) {
    row = 0 >>> 0 < rows.length ? rows[0] : $oob();
  } else {
    const _Some = _bind;
    row = _Some;
  }
  let _tmp;
  if (machine === undefined) {
    _tmp = "";
  } else {
    const _p = machine;
    _tmp = _p;
  }
  const m_trimmed = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp);
  const machine_val = m_trimmed.length > 0 ? m_trimmed : locale === "zh" ? "那台电脑" : "its computer";
  return _M0FP37xmatrix13protocol__mbt15collab__routing11fill__words(locale === "zh" ? row.zh : row.en, ["agent", "machine"], [agent, machine_val]);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing37problem__launch__rejection__cause__zh(code) {
  const entries = _M0FP37xmatrix13protocol__mbt15collab__routing38launch__rejection__causes__zh__entries();
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.length) {
      if ((i >>> 0 < entries.length ? entries[i] : $oob()).code === code) {
        return (i >>> 0 < entries.length ? entries[i] : $oob()).text;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing27strip__trailing__period__ws(s) {
  let end = s.length;
  while (true) {
    let _tmp;
    if (end > 0) {
      const _tmp$2 = end - 1 | 0;
      _tmp = _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  let _tmp;
  if (end > 0) {
    const _tmp$2 = end - 1 | 0;
    _tmp = (_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) === 46;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(s, 0, end - 1 | 0);
  } else {
    return s;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing33problem__launch__rejection__words(code, locale, fallback_cause) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing19find__row__by__code(_M0FP37xmatrix13protocol__mbt15collab__routing32launch__rejection__problem__rows(), code);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _row = _Some;
    return locale === "zh" ? _row.zh : _row.en;
  }
  let title;
  if (fallback_cause === undefined) {
    title = locale === "zh" ? "没法启动这个 Agent" : "Couldn't start this Agent";
  } else {
    const _Some = fallback_cause;
    const _c = _Some;
    title = _M0FP37xmatrix13protocol__mbt15collab__routing27strip__trailing__period__ws(_c);
  }
  return locale === "zh" ? _M0FP37xmatrix13protocol__mbt15collab__routing9mk__words(title, "所以没有启动 Agent。", ["再发一次消息。", "如果还是同样失败，换一个 Agent。"]) : _M0FP37xmatrix13protocol__mbt15collab__routing9mk__words(title, "So no Agent was started.", ["Send your message again.", "If it fails the same way, address another Agent."]);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing17is__ascii__letter(c) {
  return c >= 65 && c <= 90 || c >= 97 && c <= 122;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing16is__ascii__alnum(c) {
  return _M0FP37xmatrix13protocol__mbt15collab__routing17is__ascii__letter(c) || c >= 48 && c <= 57;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing16is__token__chars(s) {
  const len = s.length;
  if (len < 2 || len > 80) {
    return false;
  }
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing17is__ascii__letter(0 >>> 0 < s.length ? s.charCodeAt(0) : $oob())) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(_M0FP37xmatrix13protocol__mbt15collab__routing16is__ascii__alnum(c) || (c === 95 || (c === 46 || c === 45)))) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing22is__upper__code__token(s) {
  const len = s.length;
  if (len < 3 || len > 80) {
    return false;
  }
  const _p = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (!(_p >= 65 && _p <= 90)) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(c >= 65 && c <= 90 || c >= 48 && c <= 57)) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing22is__lower__word__token(s) {
  const len = s.length;
  if (len < 2 || len > 80) {
    return false;
  }
  const _p = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (!(_p >= 97 && _p <= 122)) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(c >= 97 && c <= 122 || c >= 48 && c <= 57)) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing14has__code__sep(s) {
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c === 46 || (c === 95 || c === 45)) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing39problem__parse__stored__failure__reason(raw) {
  const trimmed = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(raw);
  if (trimmed.length === 0) {
    return new _M0TP37xmatrix13protocol__mbt15collab__routing22MbtStoredFailureReason("", undefined, false, false, false, false, false);
  }
  const colon = _M0FP37xmatrix13protocol__mbt15collab__routing15index__of__char(trimmed, 58, 0);
  let code;
  let detail;
  let has_colon;
  _L: {
    if (colon <= 0) {
      code = trimmed;
      detail = undefined;
      has_colon = false;
      break _L;
    } else {
      const c = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(trimmed, 0, colon));
      const d = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(trimmed, colon + 1 | 0, trimmed.length));
      code = c;
      detail = d.length > 0 ? d : undefined;
      has_colon = true;
      break _L;
    }
  }
  return new _M0TP37xmatrix13protocol__mbt15collab__routing22MbtStoredFailureReason(code, detail, has_colon, _M0FP37xmatrix13protocol__mbt15collab__routing16is__token__chars(code), _M0FP37xmatrix13protocol__mbt15collab__routing14has__code__sep(code), _M0FP37xmatrix13protocol__mbt15collab__routing22is__upper__code__token(code), _M0FP37xmatrix13protocol__mbt15collab__routing22is__lower__word__token(code));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing27problem__wake__extra__cause(code, locale) {
  const entries = _M0FP37xmatrix13protocol__mbt15collab__routing28wake__extra__causes__entries();
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.length) {
      if ((i >>> 0 < entries.length ? entries[i] : $oob()).code === code) {
        return locale === "zh" ? (i >>> 0 < entries.length ? entries[i] : $oob()).zh : (i >>> 0 < entries.length ? entries[i] : $oob()).en;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing23problem__startup__cause(code, locale) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing19find__row__by__code(_M0FP37xmatrix13protocol__mbt15collab__routing22startup__failure__rows(), code);
  if (_bind === undefined) {
    return undefined;
  } else {
    const agent = locale === "zh" ? "这个 Agent" : "This Agent";
    return _M0FP37xmatrix13protocol__mbt15collab__routing32problem__startup__failure__words(code, locale, agent, undefined).title;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing26problem__reborn__cause__zh(code) {
  const entries = _M0FP37xmatrix13protocol__mbt15collab__routing36reborn__failure__causes__zh__entries();
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.length) {
      if ((i >>> 0 < entries.length ? entries[i] : $oob()).code === code) {
        return (i >>> 0 < entries.length ? entries[i] : $oob()).text;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing23problem__routing__cause(code, locale) {
  const entries = _M0FP37xmatrix13protocol__mbt15collab__routing33routing__failure__causes__entries();
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.length) {
      if ((i >>> 0 < entries.length ? entries[i] : $oob()).code === code) {
        return locale === "zh" ? (i >>> 0 < entries.length ? entries[i] : $oob()).zh : (i >>> 0 < entries.length ? entries[i] : $oob()).en;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing23problem__generic__cause(family, locale) {
  return family === "launch" ? (locale === "zh" ? "没法启动这个 Agent。换一个，或再试一次。" : "Couldn't start this Agent. Choose another, or try again.") : family === "reborn" ? (locale === "zh" ? "恢复没能完成。" : "Recovery could not complete.") : family === "routing" ? (locale === "zh" ? "环境选择服务返回了未预期的错误。" : "The environment selection service returned an unexpected error.") : family === "routing_unrecorded" ? (locale === "zh" ? "未记录原因。" : "Cause: not recorded.") : locale === "zh" ? "这个 Agent 没法唤醒。发送 reborn，或换一个 Agent。" : "This Agent couldn't wake. Send a reborn, or choose another Agent.";
}
function _M0FP37xmatrix13protocol__mbt15collab__routing17is__control__char(c) {
  return c >= 0 && c <= 31 || c >= 127 && c <= 159;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing35is__disallowed__diff__control__char(c) {
  return c >= 0 && c <= 8 || (c >= 11 && c <= 31 || c >= 127 && c <= 159);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing18has__control__char(s) {
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (_M0FP37xmatrix13protocol__mbt15collab__routing17is__control__char(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing23replace__control__chars(s, replacement) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let changed = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix13protocol__mbt15collab__routing17is__control__char(c)) {
        changed = true;
        buf.val = `${buf.val}${replacement}`;
      } else {
        const _p = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(s, i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return changed ? buf.val : s;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing13trim__end__js(s) {
  let end = s.length;
  while (true) {
    let _tmp;
    if (end > 0) {
      const _tmp$2 = end - 1 | 0;
      _tmp = _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(s, 0, end);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing8same__ci(a, b) {
  return _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(a)) === _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(b));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing18split__lines__crlf(text) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = text.length;
  let start = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < text.length ? text.charCodeAt(_tmp) : $oob();
      if (c === 10) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(out, _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(text, start, i));
        start = i + 1 | 0;
        i = i + 1 | 0;
      } else {
        if (c === 13) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(out, _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(text, start, i));
          let _tmp$2;
          if ((i + 1 | 0) < len) {
            const _tmp$3 = i + 1 | 0;
            _tmp$2 = (_tmp$3 >>> 0 < text.length ? text.charCodeAt(_tmp$3) : $oob()) === 10;
          } else {
            _tmp$2 = false;
          }
          if (_tmp$2) {
            start = i + 2 | 0;
            i = i + 2 | 0;
          } else {
            start = i + 1 | 0;
            i = i + 1 | 0;
          }
        } else {
          i = i + 1 | 0;
        }
      }
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(out, _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(text, start, len));
  return out;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing13join__strings(items, sep) {
  const len = items.len;
  if (len === 0) {
    return "";
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (i > 0) {
        buf.val = `${buf.val}${sep}`;
      }
      if (i < 0 || i >= items.len) {
        $panic();
      }
      const _p = items.buf[i];
      buf.val = `${buf.val}${_p}`;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing16codepoint__count(s) {
  const len = s.length;
  let count = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < len)) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing22is__positive__int__str(s, max_digits) {
  const len = s.length;
  if (len === 0 || len > max_digits) {
    return false;
  }
  const first = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (first < 49 || first > 57) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const _p = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(_p >= 48 && _p <= 57)) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing28parse__positive__int__digits(s, max_digits) {
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing22is__positive__int__str(s, max_digits)) {
    return -1;
  }
  let acc = 0;
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      acc = (Math.imul(acc, 10) | 0) + ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) - 48 | 0) | 0;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return acc;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing27is__lower__underscore__only(s, max_len) {
  const len = s.length;
  if (len === 0 || len > max_len) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(c >= 97 && c <= 122 || c === 95)) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing25is__utc__timestamp__shape(s) {
  const len = s.length;
  if (len < 12 || len > 40) {
    return false;
  }
  const _tmp = len - 1 | 0;
  if ((_tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob()) !== 90) {
    return false;
  }
  const _p = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (_p >= 48 && _p <= 57) {
    let _tmp$2;
    const _p$2 = 1 >>> 0 < s.length ? s.charCodeAt(1) : $oob();
    if (_p$2 >= 48 && _p$2 <= 57) {
      let _tmp$3;
      const _p$3 = 2 >>> 0 < s.length ? s.charCodeAt(2) : $oob();
      if (_p$3 >= 48 && _p$3 <= 57) {
        let _tmp$4;
        const _p$4 = 3 >>> 0 < s.length ? s.charCodeAt(3) : $oob();
        if (_p$4 >= 48 && _p$4 <= 57) {
          let _tmp$5;
          if ((4 >>> 0 < s.length ? s.charCodeAt(4) : $oob()) === 45) {
            let _tmp$6;
            const _p$5 = 5 >>> 0 < s.length ? s.charCodeAt(5) : $oob();
            if (_p$5 >= 48 && _p$5 <= 57) {
              let _tmp$7;
              const _p$6 = 6 >>> 0 < s.length ? s.charCodeAt(6) : $oob();
              if (_p$6 >= 48 && _p$6 <= 57) {
                let _tmp$8;
                if ((7 >>> 0 < s.length ? s.charCodeAt(7) : $oob()) === 45) {
                  let _tmp$9;
                  const _p$7 = 8 >>> 0 < s.length ? s.charCodeAt(8) : $oob();
                  if (_p$7 >= 48 && _p$7 <= 57) {
                    let _tmp$10;
                    const _p$8 = 9 >>> 0 < s.length ? s.charCodeAt(9) : $oob();
                    if (_p$8 >= 48 && _p$8 <= 57) {
                      _tmp$10 = (10 >>> 0 < s.length ? s.charCodeAt(10) : $oob()) === 84;
                    } else {
                      _tmp$10 = false;
                    }
                    _tmp$9 = _tmp$10;
                  } else {
                    _tmp$9 = false;
                  }
                  _tmp$8 = _tmp$9;
                } else {
                  _tmp$8 = false;
                }
                _tmp$7 = _tmp$8;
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
    return _tmp$2;
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing22sort__strings__inplace(arr) {
  const n = arr.len;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if (i < 0 || i >= arr.len) {
        $panic();
      }
      const key = arr.buf[i];
      let j = i - 1 | 0;
      while (true) {
        let _tmp$2;
        if (j >= 0) {
          const _bind = j;
          if (_bind < 0 || _bind >= arr.len) {
            $panic();
          }
          _tmp$2 = _M0IP016_24default__implPB7Compare2gtGsE(arr.buf[_bind], key);
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          const _bind = j + 1 | 0;
          const _bind$2 = j;
          if (_bind$2 < 0 || _bind$2 >= arr.len) {
            $panic();
          }
          const _bind$3 = arr.buf[_bind$2];
          if (_bind < 0 || _bind >= arr.len) {
            $panic();
          }
          arr.buf[_bind] = _bind$3;
          j = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind = j + 1 | 0;
      if (_bind < 0 || _bind >= arr.len) {
        $panic();
      }
      arr.buf[_bind] = key;
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing22dedup__sorted__strings(items) {
  _M0FP37xmatrix13protocol__mbt15collab__routing22sort__strings__inplace(items);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < items.len) {
      let _tmp$2;
      if (i === 0) {
        _tmp$2 = true;
      } else {
        if (i < 0 || i >= items.len) {
          $panic();
        }
        const _p = items.buf[i];
        const _bind = i - 1 | 0;
        if (_bind < 0 || _bind >= items.len) {
          $panic();
        }
        const _p$2 = items.buf[_bind];
        _tmp$2 = !(_p === _p$2);
      }
      if (_tmp$2) {
        if (i < 0 || i >= items.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(out, items.buf[i]);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing24array__contains__str__ci(items, target) {
  const wanted = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(target));
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < items.length) {
      if (_M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(i >>> 0 < items.length ? items[i] : $oob())) === wanted) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing27is__harness__param__id__mbt(id) {
  const len = id.length;
  if (len === 0 || len > 64) {
    return false;
  }
  const _p = 0 >>> 0 < id.length ? id.charCodeAt(0) : $oob();
  if (!(_p >= 97 && _p <= 122)) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < id.length ? id.charCodeAt(i) : $oob();
      if (!(c >= 97 && c <= 122 || (c >= 48 && c <= 57 || (c === 95 || c === 45)))) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__obj(m, key) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(m, key);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing16json__str__array(items) {
  const _p = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(items.len);
  const _p$2 = items.len;
  const _p$3 = items.buf;
  let _tmp = 0;
  while (true) {
    const _p$4 = _tmp;
    if (_p$4 < _p$2) {
      const _p$5 = _p$3[_p$4];
      const _p$6 = new _M0DTPC14json4Json6String(_p$5);
      _p.buf[_p$4] = _p$6;
      _tmp = _p$4 + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p$4 = _p;
  return new _M0DTPC14json4Json5Array(_p$4);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing23parse__rfc3339__instant(s) {
  const len = s.length;
  let _tmp;
  if (len < 20) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (len > 64) {
      _tmp$2 = true;
    } else {
      const _p = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(s);
      _tmp$2 = !(_p === s);
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return undefined;
  }
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, 0, 4);
  let year;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    year = _Some;
  }
  if ((4 >>> 0 < s.length ? s.charCodeAt(4) : $oob()) !== 45) {
    return undefined;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, 5, 2);
  let month;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    month = _Some;
  }
  if ((7 >>> 0 < s.length ? s.charCodeAt(7) : $oob()) !== 45) {
    return undefined;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, 8, 2);
  let day;
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    day = _Some;
  }
  const sep = 10 >>> 0 < s.length ? s.charCodeAt(10) : $oob();
  if (sep !== 84 && sep !== 116) {
    return undefined;
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, 11, 2);
  let hour;
  if (_bind$4 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$4;
    hour = _Some;
  }
  if ((13 >>> 0 < s.length ? s.charCodeAt(13) : $oob()) !== 58) {
    return undefined;
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, 14, 2);
  let minute;
  if (_bind$5 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$5;
    minute = _Some;
  }
  if ((16 >>> 0 < s.length ? s.charCodeAt(16) : $oob()) !== 58) {
    return undefined;
  }
  const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, 17, 2);
  let second;
  if (_bind$6 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$6;
    second = _Some;
  }
  if (month < 1 || (month > 12 || (day < 1 || (day > _M0FP37xmatrix13protocol__mbt15collab__routing15days__in__month(year, month) || (hour > 23 || (minute > 59 || second > 59)))))) {
    return undefined;
  }
  let pos = 19;
  let frac_ns = 0;
  let _tmp$2;
  if (pos < len) {
    const _tmp$3 = pos;
    _tmp$2 = (_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob()) === 46;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    pos = pos + 1 | 0;
    const fstart = pos;
    while (true) {
      let _tmp$3;
      if (pos < len) {
        const _tmp$4 = pos;
        const _p = _tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob();
        _tmp$3 = _p >= 48 && _p <= 57;
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        pos = pos + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const fcount = pos - fstart | 0;
    if (fcount < 1 || fcount > 9) {
      return undefined;
    }
    let scale = 100000000;
    let _tmp$3 = 0;
    while (true) {
      const i = _tmp$3;
      if (i < fcount) {
        const _tmp$4 = frac_ns;
        const _tmp$5 = fstart + i | 0;
        frac_ns = _tmp$4 + (Math.imul((_tmp$5 >>> 0 < s.length ? s.charCodeAt(_tmp$5) : $oob()) - 48 | 0, scale) | 0) | 0;
        if (10 === 0) {
          $panic();
        }
        scale = scale / 10 | 0;
        _tmp$3 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  if (pos >= len) {
    return undefined;
  }
  const _tmp$3 = pos;
  const tz = _tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob();
  let offset_min = 0;
  if (tz === 90 || tz === 122) {
    pos = pos + 1 | 0;
  } else {
    if (tz === 43 || tz === 45) {
      const sign = tz === 45 ? -1 : 1;
      pos = pos + 1 | 0;
      const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, pos, 2);
      let oh;
      if (_bind$7 === undefined) {
        return undefined;
      } else {
        const _Some = _bind$7;
        oh = _Some;
      }
      pos = pos + 2 | 0;
      let _tmp$4;
      if (pos >= len) {
        _tmp$4 = true;
      } else {
        const _tmp$5 = pos;
        _tmp$4 = (_tmp$5 >>> 0 < s.length ? s.charCodeAt(_tmp$5) : $oob()) !== 58;
      }
      if (_tmp$4) {
        return undefined;
      }
      pos = pos + 1 | 0;
      const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing20parse__fixed__digits(s, pos, 2);
      let om;
      if (_bind$8 === undefined) {
        return undefined;
      } else {
        const _Some = _bind$8;
        om = _Some;
      }
      pos = pos + 2 | 0;
      if (oh > 23 || om > 59) {
        return undefined;
      }
      offset_min = Math.imul(sign, (Math.imul(oh, 60) | 0) + om | 0) | 0;
    } else {
      return undefined;
    }
  }
  if (pos !== len) {
    return undefined;
  }
  const days = _M0FP37xmatrix13protocol__mbt15collab__routing17days__from__civil(year, month, day);
  const epoch_ms = (days + 0) * 86400000 + ((((Math.imul(hour, 3600) | 0) + (Math.imul(minute, 60) | 0) | 0) + second | 0) + 0) * 1000 - (offset_min + 0) * 60000;
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing21is__safe__int__double(epoch_ms)) {
    return undefined;
  }
  const total_sec = $i64_trunc_f64(_M0MPC16double6Double5floor(epoch_ms / 1000));
  let utc_days;
  if (BigInt.asIntN(64, total_sec) >= BigInt.asIntN(64, 0n)) {
    if (86400n === 0n) {
      $panic();
    }
    utc_days = BigInt.asUintN(64, BigInt.asIntN(64, total_sec) / BigInt.asIntN(64, 86400n));
  } else {
    if (86400n === 0n) {
      $panic();
    }
    utc_days = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, total_sec - 86399n)) / BigInt.asIntN(64, 86400n));
  }
  const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing17civil__from__days(Number(BigInt.asIntN(32, utc_days)) | 0);
  const _utc_year = _bind$7._0;
  if (_utc_year < -9999 || _utc_year > 9999) {
    return undefined;
  }
  return { _0: epoch_ms, _1: frac_ns };
}
function _M0FP37xmatrix13protocol__mbt15collab__routing12cmp__rfc3339(a, b) {
  return a._0 < b._0 ? -1 : a._0 > b._0 ? 1 : a._1 < b._1 ? -1 : a._1 > b._1 ? 1 : 0;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing21is__agent__name__char(c) {
  return _M0FP37xmatrix13protocol__mbt15collab__routing16is__ascii__alnum(c) || (c === 46 || (c === 95 || c === 45));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing22is__valid__agent__name(s) {
  const len = s.length;
  if (len === 0 || len > 64) {
    return false;
  }
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing16is__ascii__alnum(0 >>> 0 < s.length ? s.charCodeAt(0) : $oob())) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (!_M0FP37xmatrix13protocol__mbt15collab__routing21is__agent__name__char(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing21is__field__name__char(c) {
  return _M0FP37xmatrix13protocol__mbt15collab__routing16is__ascii__alnum(c) || (c === 95 || (c === 45 || c === 46));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing26is__allowed__collab__field(key) {
  return key === "machine" || (key === "model" || (key === "effort" || (key === "repo" || (key === "pwd" || key === "goal"))));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbtN7mk__errS3592(_env, msg) {
  const attr_keys = _env._9;
  const pwd = _env._8;
  const model = _env._7;
  const line_number = _env._6;
  const raw_line = _env._5;
  const effort = _env._4;
  const goal = _env._3;
  const repo = _env._2;
  const machine = _env._1;
  const params = _env._0;
  return new _M0TP37xmatrix13protocol__mbt15collab__routing19TokenizeAttrsResult(machine.val, model.val, effort.val, repo.val, pwd.val, goal.val, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing19MbtCollabParamEntryE(params.buf, 0, params.len)), attr_keys, new _M0TP37xmatrix13protocol__mbt15collab__routing19MbtCollabParseError(line_number, raw_line, msg));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbt(rest, line_number, raw_line) {
  const machine = new _M0TPB8MutLocalGOsE(undefined);
  const model = new _M0TPB8MutLocalGOsE(undefined);
  const effort = new _M0TPB8MutLocalGOsE(undefined);
  const repo = new _M0TPB8MutLocalGOsE(undefined);
  const pwd = new _M0TPB8MutLocalGOsE(undefined);
  const goal = new _M0TPB8MutLocalGOsE(undefined);
  const params = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing19MbtCollabParamEntryE([], 0);
  const attr_keys = new _M0TPB5ArrayGsE([], 0);
  const len = rest.length;
  let index = 0;
  const _env = { _0: params, _1: machine, _2: repo, _3: goal, _4: effort, _5: raw_line, _6: line_number, _7: model, _8: pwd, _9: attr_keys };
  while (true) {
    if (index < len) {
      while (true) {
        let _tmp;
        if (index < len) {
          const _tmp$2 = index;
          _tmp = _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$2 >>> 0 < rest.length ? rest.charCodeAt(_tmp$2) : $oob());
        } else {
          _tmp = false;
        }
        if (_tmp) {
          index = index + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (index >= len) {
        break;
      }
      const key_start = index;
      while (true) {
        let _tmp;
        if (index < len) {
          const _tmp$2 = index;
          _tmp = _M0FP37xmatrix13protocol__mbt15collab__routing21is__field__name__char(_tmp$2 >>> 0 < rest.length ? rest.charCodeAt(_tmp$2) : $oob());
        } else {
          _tmp = false;
        }
        if (_tmp) {
          index = index + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let _tmp;
      if (index === key_start) {
        _tmp = true;
      } else {
        let _tmp$2;
        if (index >= len) {
          _tmp$2 = true;
        } else {
          const _tmp$3 = index;
          _tmp$2 = (_tmp$3 >>> 0 < rest.length ? rest.charCodeAt(_tmp$3) : $oob()) !== 58;
        }
        _tmp = _tmp$2;
      }
      if (_tmp) {
        const end_preview = (key_start + 24 | 0) < len ? key_start + 24 | 0 : len;
        return _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbtN7mk__errS3592(_env, `Expected key:value attribute near \"${_M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(rest, key_start, end_preview)}\"`);
      }
      const raw_key = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(rest, key_start, index);
      const key = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(raw_key);
      const param_id = key === "fast" ? _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbtN6constrS3593 : _M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(key, "param.") ? _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(raw_key, 6, raw_key.length) : undefined;
      if (param_id === undefined) {
        if (!_M0FP37xmatrix13protocol__mbt15collab__routing26is__allowed__collab__field(key)) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbtN7mk__errS3592(_env, `Unknown collaborator attribute \"${key}\" (allowed: machine, model, effort, repo, pwd, goal, fast, param.<id>)`);
        }
        let dup;
        if (key === "machine") {
          const _bind = machine.val;
          dup = !(_bind === undefined);
        } else {
          if (key === "model") {
            const _bind = model.val;
            dup = !(_bind === undefined);
          } else {
            if (key === "effort") {
              const _bind = effort.val;
              dup = !(_bind === undefined);
            } else {
              if (key === "repo") {
                const _bind = repo.val;
                dup = !(_bind === undefined);
              } else {
                if (key === "pwd") {
                  const _bind = pwd.val;
                  dup = !(_bind === undefined);
                } else {
                  const _bind = goal.val;
                  dup = !(_bind === undefined);
                }
              }
            }
          }
        }
        if (dup) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbtN7mk__errS3592(_env, `Duplicate attribute \"${key}\" on line ${_M0MPC13int3Int18to__string_2einner(line_number, 10)}`);
        }
      } else {
        const _Some = param_id;
        const _pid = _Some;
        if (!_M0FP37xmatrix13protocol__mbt15collab__routing27is__harness__param__id__mbt(_pid)) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbtN7mk__errS3592(_env, `Invalid collaborator parameter \"${raw_key}\"`);
        }
        let _tmp$2 = 0;
        while (true) {
          const k = _tmp$2;
          if (k < params.len) {
            if (k < 0 || k >= params.len) {
              $panic();
            }
            if (params.buf[k].key === _pid) {
              return _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbtN7mk__errS3592(_env, `Duplicate attribute \"${raw_key}\" on line ${_M0MPC13int3Int18to__string_2einner(line_number, 10)}`);
            }
            _tmp$2 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      index = index + 1 | 0;
      let _tmp$2;
      if (index >= len) {
        _tmp$2 = true;
      } else {
        const _tmp$3 = index;
        _tmp$2 = _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$3 >>> 0 < rest.length ? rest.charCodeAt(_tmp$3) : $oob());
      }
      if (_tmp$2) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbtN7mk__errS3592(_env, `Missing value for \"${raw_key}:\"`);
      }
      const _tmp$3 = index;
      const q = _tmp$3 >>> 0 < rest.length ? rest.charCodeAt(_tmp$3) : $oob();
      let val;
      if (q === 34 || q === 39) {
        index = index + 1 | 0;
        const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        let closed = false;
        while (true) {
          if (index < len) {
            const _tmp$4 = index;
            const ch = _tmp$4 >>> 0 < rest.length ? rest.charCodeAt(_tmp$4) : $oob();
            if (ch === 92 && (index + 1 | 0) < len) {
              const _tmp$5 = index + 1 | 0;
              const next_ch = _tmp$5 >>> 0 < rest.length ? rest.charCodeAt(_tmp$5) : $oob();
              if (next_ch === q || next_ch === 92) {
                const _p = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(rest, index + 1 | 0, index + 2 | 0);
                buf.val = `${buf.val}${_p}`;
                index = index + 2 | 0;
                continue;
              }
            }
            let _tmp$5;
            if (q === 34) {
              let _tmp$6;
              if (ch === 34) {
                let _tmp$7;
                if ((index + 1 | 0) < len) {
                  const _tmp$8 = index + 1 | 0;
                  _tmp$7 = (_tmp$8 >>> 0 < rest.length ? rest.charCodeAt(_tmp$8) : $oob()) === 34;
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
              _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
              index = index + 2 | 0;
              continue;
            }
            if (ch === q) {
              index = index + 1 | 0;
              closed = true;
              break;
            }
            const _p = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(rest, index, index + 1 | 0);
            buf.val = `${buf.val}${_p}`;
            index = index + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (!closed) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbtN7mk__errS3592(_env, `Unclosed quote in \"${raw_key}:\"`);
        }
        let _tmp$4;
        if (index < len) {
          const _tmp$5 = index;
          _tmp$4 = !_M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$5 >>> 0 < rest.length ? rest.charCodeAt(_tmp$5) : $oob());
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbtN7mk__errS3592(_env, `Expected whitespace after closing quote for \"${raw_key}:\"`);
        }
        val = buf.val;
      } else {
        const val_start = index;
        while (true) {
          let _tmp$4;
          if (index < len) {
            const _tmp$5 = index;
            _tmp$4 = !_M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$5 >>> 0 < rest.length ? rest.charCodeAt(_tmp$5) : $oob());
          } else {
            _tmp$4 = false;
          }
          if (_tmp$4) {
            index = index + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        val = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(rest, val_start, index);
      }
      const trimmed_val = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(val);
      if (trimmed_val.length === 0) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbtN7mk__errS3592(_env, `Empty value for \"${raw_key}:\"`);
      }
      if (param_id === undefined) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(attr_keys, key);
        if (key === "machine") {
          machine.val = trimmed_val;
        } else {
          if (key === "model") {
            model.val = trimmed_val;
          } else {
            if (key === "effort") {
              effort.val = trimmed_val;
            } else {
              if (key === "repo") {
                repo.val = trimmed_val;
              } else {
                if (key === "pwd") {
                  pwd.val = trimmed_val;
                } else {
                  goal.val = trimmed_val;
                }
              }
            }
          }
        }
      } else {
        const _Some = param_id;
        const _pid = _Some;
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(params, new _M0TP37xmatrix13protocol__mbt15collab__routing19MbtCollabParamEntry(_pid, trimmed_val));
      }
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix13protocol__mbt15collab__routing19TokenizeAttrsResult(machine.val, model.val, effort.val, repo.val, pwd.val, goal.val, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing19MbtCollabParamEntryE(params.buf, 0, params.len)), attr_keys, undefined);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing14is__word__char(c) {
  return _M0FP37xmatrix13protocol__mbt15collab__routing16is__ascii__alnum(c) || c === 95;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing19is__slash__word__at(lower, pos, word) {
  if ((pos + word.length | 0) > lower.length) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < word.length) {
      const _tmp$2 = pos + i | 0;
      if ((_tmp$2 >>> 0 < lower.length ? lower.charCodeAt(_tmp$2) : $oob()) !== (i >>> 0 < word.length ? word.charCodeAt(i) : $oob())) {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const end = pos + word.length | 0;
  return end === lower.length || !_M0FP37xmatrix13protocol__mbt15collab__routing14is__word__char(end >>> 0 < lower.length ? lower.charCodeAt(end) : $oob());
}
function _M0FP37xmatrix13protocol__mbt15collab__routing19has__slash__command(lower, word) {
  const len = lower.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      let _tmp$2;
      if ((i >>> 0 < lower.length ? lower.charCodeAt(i) : $oob()) === 47) {
        let _tmp$3;
        let _tmp$4;
        if (i === 0) {
          _tmp$4 = true;
        } else {
          const _tmp$5 = i - 1 | 0;
          _tmp$4 = _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$5 >>> 0 < lower.length ? lower.charCodeAt(_tmp$5) : $oob());
        }
        if (_tmp$4) {
          _tmp$3 = _M0FP37xmatrix13protocol__mbt15collab__routing19is__slash__word__at(lower, i + 1 | 0, word);
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing24has__at__ordinal__action(lower, suffix, require_boundary) {
  const len = lower.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      _L: {
        const c = i >>> 0 < lower.length ? lower.charCodeAt(i) : $oob();
        let _tmp$2;
        if (c === 64 || c === 65312) {
          let _tmp$3;
          if (i === 0) {
            _tmp$3 = true;
          } else {
            const _tmp$4 = i - 1 | 0;
            _tmp$3 = _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$4 >>> 0 < lower.length ? lower.charCodeAt(_tmp$4) : $oob());
          }
          _tmp$2 = _tmp$3;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          let j = i + 1 | 0;
          while (true) {
            let _tmp$3;
            if (j < len) {
              let _tmp$4;
              const _tmp$5 = j;
              if (!_M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$5 >>> 0 < lower.length ? lower.charCodeAt(_tmp$5) : $oob())) {
                const _tmp$6 = j;
                _tmp$4 = (_tmp$6 >>> 0 < lower.length ? lower.charCodeAt(_tmp$6) : $oob()) !== 58;
              } else {
                _tmp$4 = false;
              }
              _tmp$3 = _tmp$4;
            } else {
              _tmp$3 = false;
            }
            if (_tmp$3) {
              j = j + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          let _tmp$3;
          if (j === (i + 1 | 0)) {
            _tmp$3 = true;
          } else {
            let _tmp$4;
            if (j >= len) {
              _tmp$4 = true;
            } else {
              const _tmp$5 = j;
              _tmp$4 = (_tmp$5 >>> 0 < lower.length ? lower.charCodeAt(_tmp$5) : $oob()) !== 58;
            }
            _tmp$3 = _tmp$4;
          }
          if (_tmp$3) {
            break _L;
          }
          j = j + 1 | 0;
          if (j >= len) {
            break _L;
          }
          const _tmp$4 = j;
          const d0 = _tmp$4 >>> 0 < lower.length ? lower.charCodeAt(_tmp$4) : $oob();
          if (d0 < 49 || d0 > 57) {
            break _L;
          }
          j = j + 1 | 0;
          while (true) {
            let _tmp$5;
            if (j < len) {
              const _tmp$6 = j;
              const _p = _tmp$6 >>> 0 < lower.length ? lower.charCodeAt(_tmp$6) : $oob();
              _tmp$5 = _p >= 48 && _p <= 57;
            } else {
              _tmp$5 = false;
            }
            if (_tmp$5) {
              j = j + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          let _tmp$5;
          if (j >= len) {
            _tmp$5 = true;
          } else {
            const _tmp$6 = j;
            _tmp$5 = (_tmp$6 >>> 0 < lower.length ? lower.charCodeAt(_tmp$6) : $oob()) !== 58;
          }
          if (_tmp$5) {
            break _L;
          }
          j = j + 1 | 0;
          if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(_M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(lower, j, len), suffix)) {
            if (!require_boundary) {
              return true;
            }
            const end = j + suffix.length | 0;
            if (end === len || !_M0FP37xmatrix13protocol__mbt15collab__routing14is__word__char(end >>> 0 < lower.length ? lower.charCodeAt(end) : $oob())) {
              return true;
            }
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
  return false;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing36detect__retired__chat__control__kind(line) {
  const lower = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(line));
  if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(lower, "/") && _M0FP37xmatrix13protocol__mbt15collab__routing19is__slash__word__at(lower, 1, "stop") || _M0FP37xmatrix13protocol__mbt15collab__routing24has__at__ordinal__action(lower, "stop", true)) {
    return "stop";
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(lower, "/") && _M0FP37xmatrix13protocol__mbt15collab__routing19is__slash__word__at(lower, 1, "kill")) {
    return "kill";
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing24has__at__ordinal__action(lower, "reborn", true)) {
    return "reborn";
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing24has__at__ordinal__action(lower, "handoff:", false)) {
    return "handoff";
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(lower, "/") && _M0FP37xmatrix13protocol__mbt15collab__routing19is__slash__word__at(lower, 1, "interrupt") || _M0FP37xmatrix13protocol__mbt15collab__routing24has__at__ordinal__action(lower, "interrupt", true)) {
    return "interrupt";
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing19has__slash__command(lower, "model")) {
    return "model";
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing19has__slash__command(lower, "effort")) {
    return "effort";
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing19has__slash__command(lower, "reasoning")) {
    return "reasoning";
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing19has__slash__command(lower, "goal")) {
    return "goal";
  }
  return "none";
}
function _M0FP37xmatrix13protocol__mbt15collab__routing26collab__parse__declaration(text) {
  const facts = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing13MbtCollabFactE([], 0);
  const errors = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing19MbtCollabParseErrorE([], 0);
  const seen_ordinals = new _M0TPB5ArrayGiE([], 0);
  const lines = _M0FP37xmatrix13protocol__mbt15collab__routing18split__lines__crlf(text);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < lines.len) {
      _L: {
        const line_number = i + 1 | 0;
        if (i < 0 || i >= lines.len) {
          $panic();
        }
        const raw_line = lines.buf[i];
        const trimmed = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(raw_line);
        if (trimmed.length === 0 || (0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob()) === 35) {
          break _L;
        }
        const retired = _M0FP37xmatrix13protocol__mbt15collab__routing36detect__retired__chat__control__kind(trimmed);
        const _p = "none";
        if (!(retired === _p)) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(errors, new _M0TP37xmatrix13protocol__mbt15collab__routing19MbtCollabParseError(line_number, raw_line, `Imperative control \"${retired}\" is retired in declarative collaborator blocks; edit slot attributes directly`));
          break _L;
        }
        const first_ch = 0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob();
        if (first_ch !== 64 && first_ch !== 65312) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(errors, new _M0TP37xmatrix13protocol__mbt15collab__routing19MbtCollabParseError(line_number, raw_line, "Each collaborator slot must start with @agent or @agent:N"));
          break _L;
        }
        let space_idx = -1;
        let _tmp$2 = 0;
        while (true) {
          const k = _tmp$2;
          if (k < trimmed.length) {
            if (_M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(k >>> 0 < trimmed.length ? trimmed.charCodeAt(k) : $oob())) {
              space_idx = k;
              break;
            }
            _tmp$2 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const head_token = space_idx === -1 ? trimmed : _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(trimmed, 0, space_idx);
        const attr_segment = space_idx === -1 ? "" : _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(trimmed, space_idx + 1 | 0, trimmed.length);
        const without_at = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(head_token, 1, head_token.length);
        const colon_idx = _M0FP37xmatrix13protocol__mbt15collab__routing15index__of__char(without_at, 58, 0);
        const agent_raw = colon_idx === -1 ? without_at : _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(without_at, 0, colon_idx);
        if (!_M0FP37xmatrix13protocol__mbt15collab__routing22is__valid__agent__name(agent_raw)) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(errors, new _M0TP37xmatrix13protocol__mbt15collab__routing19MbtCollabParseError(line_number, raw_line, `Invalid collaborator name \"${head_token}\"`));
          break _L;
        }
        let has_ordinal = false;
        let ordinal = 0;
        if (colon_idx !== -1) {
          const ord_raw = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(without_at, colon_idx + 1 | 0, without_at.length);
          const parsed_ord = _M0FP37xmatrix13protocol__mbt15collab__routing28parse__positive__int__digits(ord_raw, 9);
          if (parsed_ord <= 0) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(errors, new _M0TP37xmatrix13protocol__mbt15collab__routing19MbtCollabParseError(line_number, raw_line, `Invalid instance ordinal \":${ord_raw}\" (expected positive integer)`));
            break _L;
          }
          let dup_ord = false;
          let _tmp$3 = 0;
          while (true) {
            const k = _tmp$3;
            if (k < seen_ordinals.len) {
              if (k < 0 || k >= seen_ordinals.len) {
                $panic();
              }
              if (seen_ordinals.buf[k] === parsed_ord) {
                dup_ord = true;
                break;
              }
              _tmp$3 = k + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (dup_ord) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(errors, new _M0TP37xmatrix13protocol__mbt15collab__routing19MbtCollabParseError(line_number, raw_line, `Duplicate instance slot :${_M0MPC13int3Int18to__string_2einner(parsed_ord, 10)} in declaration`));
            break _L;
          }
          _M0MPC15array5Array4pushGiE(seen_ordinals, parsed_ord);
          has_ordinal = true;
          ordinal = parsed_ord;
        }
        const tok = _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbt(attr_segment, line_number, raw_line);
        const _bind = tok.error;
        if (_bind === undefined) {
        } else {
          const _Some = _bind;
          const _err = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(errors, _err);
          break _L;
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(facts, new _M0TP37xmatrix13protocol__mbt15collab__routing13MbtCollabFact(agent_raw, has_ordinal, ordinal, undefined, tok.machine, tok.model, tok.effort, tok.repo, tok.pwd, tok.goal, tok.parameters, true, line_number));
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix13protocol__mbt15collab__routing20MbtCollabParseResult(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing13MbtCollabFactE(facts.buf, 0, facts.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing19MbtCollabParseErrorE(errors.buf, 0, errors.len)));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing30collab__parse__self__reconcile(text, scope, allowed_fields) {
  const line = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(text);
  let first_end = line.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < line.length) {
      if (_M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(i >>> 0 < line.length ? line.charCodeAt(i) : $oob())) {
        first_end = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const first_word = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(line, 0, first_end);
  if (!(first_word === scope)) {
    return new _M0TP37xmatrix13protocol__mbt15collab__routing24MbtCollabSelfParseResult(false, undefined, undefined, undefined, undefined, undefined, undefined, []);
  }
  const tok = _M0FP37xmatrix13protocol__mbt15collab__routing25tokenize__attributes__mbt(_M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(line, scope.length, line.length), 1, line);
  let has_nl = false;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < line.length) {
      const c = i >>> 0 < line.length ? line.charCodeAt(i) : $oob();
      if (c === 10 || c === 13) {
        has_nl = true;
        break;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let has_disallowed_key = false;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < tok.attrKeys.len) {
      const _bind = tok.attrKeys;
      if (i < 0 || i >= _bind.len) {
        $panic();
      }
      if (!_M0FP37xmatrix13protocol__mbt15collab__routing20array__contains__str(allowed_fields, _bind.buf[i])) {
        has_disallowed_key = true;
        break;
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const invalid = has_nl || (tok.parameters.length > 0 || (tok.attrKeys.len === 0 || has_disallowed_key));
  const _bind = tok.error;
  let errors;
  if (_bind === undefined) {
    if (invalid) {
      const fields_joined = new _M0TPB5ArrayGsE([], 0);
      let _tmp$4 = 0;
      while (true) {
        const i = _tmp$4;
        if (i < allowed_fields.length) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(fields_joined, i >>> 0 < allowed_fields.length ? allowed_fields[i] : $oob());
          _tmp$4 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      errors = [new _M0TP37xmatrix13protocol__mbt15collab__routing19MbtCollabParseError(1, line, `Use one ${scope} line with only ${_M0FP37xmatrix13protocol__mbt15collab__routing13join__strings(fields_joined, " or ")} settings`)];
    } else {
      errors = [];
    }
  } else {
    const _Some = _bind;
    const _e = _Some;
    errors = [_e];
  }
  return new _M0TP37xmatrix13protocol__mbt15collab__routing24MbtCollabSelfParseResult(true, tok.machine, tok.model, tok.effort, tok.repo, tok.pwd, tok.goal, errors);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing19format__attr__value(value) {
  const len = value.length;
  let needs_quote = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < value.length ? value.charCodeAt(i) : $oob();
      if (c === 34 || (c === 39 || _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(c))) {
        needs_quote = true;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!needs_quote) {
    return value;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < value.length ? value.charCodeAt(i) : $oob();
      if (c === 92) {
        const _p = "\\\\";
        buf.val = `${buf.val}${_p}`;
      } else {
        if (c === 34) {
          const _p = "\\\"";
          buf.val = `${buf.val}${_p}`;
        } else {
          const _p = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(value, i, i + 1 | 0);
          buf.val = `${buf.val}${_p}`;
        }
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing20compare__fact__order(a, b) {
  if (a.hasOrdinal && !b.hasOrdinal) {
    return -1;
  }
  if (!a.hasOrdinal && b.hasOrdinal) {
    return 1;
  }
  if (a.hasOrdinal && (b.hasOrdinal && a.ordinal !== b.ordinal)) {
    return a.ordinal < b.ordinal ? -1 : 1;
  }
  const la = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(a.agent);
  const lb = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(b.agent);
  return _M0IP016_24default__implPB7Compare2ltGsE(la, lb) ? -1 : _M0IP016_24default__implPB7Compare2gtGsE(la, lb) ? 1 : _M0IP016_24default__implPB7Compare2ltGsE(a.agent, b.agent) ? -1 : _M0IP016_24default__implPB7Compare2gtGsE(a.agent, b.agent) ? 1 : 0;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing17format__one__factN11push__fieldS3749(parts, name, opt) {
  if (opt === undefined) {
    return;
  } else {
    const _Some = opt;
    const _v = _Some;
    const t = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_v);
    if (t.length > 0) {
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(parts, `${name}:${_M0FP37xmatrix13protocol__mbt15collab__routing19format__attr__value(t)}`);
      return;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing17format__one__fact(fact) {
  const head = fact.hasOrdinal ? `@${fact.agent}:${_M0MPC13int3Int18to__string_2einner(fact.ordinal, 10)}` : `@${fact.agent}`;
  const parts = new _M0TPB5ArrayGsE([head], 1);
  _M0FP37xmatrix13protocol__mbt15collab__routing17format__one__factN11push__fieldS3749(parts, "machine", fact.machine);
  _M0FP37xmatrix13protocol__mbt15collab__routing17format__one__factN11push__fieldS3749(parts, "model", fact.model);
  _M0FP37xmatrix13protocol__mbt15collab__routing17format__one__factN11push__fieldS3749(parts, "effort", fact.effort);
  _M0FP37xmatrix13protocol__mbt15collab__routing17format__one__factN11push__fieldS3749(parts, "repo", fact.repo);
  _M0FP37xmatrix13protocol__mbt15collab__routing17format__one__factN11push__fieldS3749(parts, "pwd", fact.pwd);
  _M0FP37xmatrix13protocol__mbt15collab__routing17format__one__factN11push__fieldS3749(parts, "goal", fact.goal);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < fact.parameters.length) {
      const _tmp$2 = fact.parameters;
      const p = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
      const t = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(p.value);
      if (t.length > 0) {
        const key = p.key === "fast" ? "fast" : `param.${p.key}`;
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(parts, `${key}:${_M0FP37xmatrix13protocol__mbt15collab__routing19format__attr__value(t)}`);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt15collab__routing13join__strings(parts, "  ");
}
function _M0FP37xmatrix13protocol__mbt15collab__routing27collab__format__declaration(facts) {
  const n = facts.length;
  if (n === 0) {
    return "";
  }
  const arr = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing13MbtCollabFactE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(arr, i >>> 0 < facts.length ? facts[i] : $oob());
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 1;
  while (true) {
    const i = _tmp$2;
    if (i < n) {
      if (i < 0 || i >= arr.len) {
        $panic();
      }
      const key = arr.buf[i];
      let j = i - 1 | 0;
      while (true) {
        let _tmp$3;
        if (j >= 0) {
          const _bind = j;
          if (_bind < 0 || _bind >= arr.len) {
            $panic();
          }
          _tmp$3 = _M0FP37xmatrix13protocol__mbt15collab__routing20compare__fact__order(arr.buf[_bind], key) > 0;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          const _bind = j + 1 | 0;
          const _bind$2 = j;
          if (_bind$2 < 0 || _bind$2 >= arr.len) {
            $panic();
          }
          const _bind$3 = arr.buf[_bind$2];
          if (_bind < 0 || _bind >= arr.len) {
            $panic();
          }
          arr.buf[_bind] = _bind$3;
          j = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind = j + 1 | 0;
      if (_bind < 0 || _bind >= arr.len) {
        $panic();
      }
      arr.buf[_bind] = key;
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const lines = new _M0TPB5ArrayGsE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < n) {
      if (i < 0 || i >= arr.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(lines, _M0FP37xmatrix13protocol__mbt15collab__routing17format__one__fact(arr.buf[i]));
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt15collab__routing13join__strings(lines, "\n");
}
function _M0FP37xmatrix13protocol__mbt15collab__routing24collab__spawn__signature(fact) {
  const no_ord = new _M0TP37xmatrix13protocol__mbt15collab__routing13MbtCollabFact(fact.agent, false, 0, undefined, fact.machine, fact.model, fact.effort, fact.repo, fact.pwd, fact.goal, fact.parameters, false, 0);
  return _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing17format__one__fact(no_ord));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing37collab__is__collaborator__fence__info(info) {
  const lower = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(info);
  if (lower === "collaborators") {
    return true;
  }
  const len = lower.length;
  let _tmp;
  if (len === 0) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (_M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(0 >>> 0 < lower.length ? lower.charCodeAt(0) : $oob())) {
      _tmp$2 = true;
    } else {
      const _tmp$3 = len - 1 | 0;
      _tmp$2 = _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$3 >>> 0 < lower.length ? lower.charCodeAt(_tmp$3) : $oob());
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return false;
  }
  const words = new _M0TPB5ArrayGsE([], 0);
  let i = 0;
  while (true) {
    if (i < len) {
      const start = i;
      while (true) {
        let _tmp$2;
        if (i < len) {
          const _tmp$3 = i;
          _tmp$2 = !_M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$3 >>> 0 < lower.length ? lower.charCodeAt(_tmp$3) : $oob());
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
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(words, _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(lower, start, i));
      while (true) {
        let _tmp$2;
        if (i < len) {
          const _tmp$3 = i;
          _tmp$2 = _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$3 >>> 0 < lower.length ? lower.charCodeAt(_tmp$3) : $oob());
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
      continue;
    } else {
      break;
    }
  }
  if (words.len === 3) {
    if (0 >= words.len) {
      $panic();
    }
    if (words.buf[0] === "norn") {
      let _tmp$2;
      if (1 >= words.len) {
        $panic();
      }
      if (words.buf[1] === "facts") {
        if (2 >= words.len) {
          $panic();
        }
        _tmp$2 = words.buf[2] === "collaborators";
      } else {
        _tmp$2 = false;
      }
      return _tmp$2;
    } else {
      return false;
    }
  } else {
    if (words.len === 4) {
      if (0 >= words.len) {
        $panic();
      }
      if (words.buf[0] === "norn") {
        let _tmp$2;
        if (1 >= words.len) {
          $panic();
        }
        if (words.buf[1] === "1") {
          let _tmp$3;
          if (2 >= words.len) {
            $panic();
          }
          if (words.buf[2] === "facts") {
            if (3 >= words.len) {
              $panic();
            }
            _tmp$3 = words.buf[3] === "collaborators";
          } else {
            _tmp$3 = false;
          }
          _tmp$2 = _tmp$3;
        } else {
          _tmp$2 = false;
        }
        return _tmp$2;
      } else {
        return false;
      }
    } else {
      return false;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing29collab__is__norn__fence__info(info) {
  const lower = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(info);
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(lower, "norn")) {
    return false;
  }
  return lower.length === 4 || _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(4 >>> 0 < lower.length ? lower.charCodeAt(4) : $oob());
}
function _M0FP37xmatrix13protocol__mbt15collab__routing27collab__strip__fence__spans(lines, spans) {
  const kept = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < lines.length) {
      let inside = false;
      let _tmp$2 = 0;
      while (true) {
        const s = _tmp$2;
        if (s < spans.length) {
          if (i >= (s >>> 0 < spans.length ? spans[s] : $oob()).startLine && i <= (s >>> 0 < spans.length ? spans[s] : $oob()).endLine) {
            inside = true;
            break;
          }
          _tmp$2 = s + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (!inside) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(kept, i >>> 0 < lines.length ? lines[i] : $oob());
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt15collab__routing13join__strings(kept, "\n");
}
function _M0FP37xmatrix13protocol__mbt15collab__routing30collab__extract__fence__blocks(lines, spans) {
  return _M0MPC15array10FixedArray5makeiGsE(spans.length, (s) => {
    const span = s >>> 0 < spans.length ? spans[s] : $oob();
    const chunk = new _M0TPB5ArrayGsE([], 0);
    let _tmp = span.startLine + 1 | 0;
    while (true) {
      const i = _tmp;
      if (i < span.endLine && i < lines.length) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(chunk, i >>> 0 < lines.length ? lines[i] : $oob());
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0FP37xmatrix13protocol__mbt15collab__routing13join__strings(chunk, "\n");
  });
}
function _M0FP37xmatrix13protocol__mbt15collab__routing16same__exact__opt(a, b) {
  let _tmp;
  if (a === undefined) {
    _tmp = "";
  } else {
    const _p = a;
    _tmp = _p;
  }
  const _tmp$2 = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp);
  let _tmp$3;
  if (b === undefined) {
    _tmp$3 = "";
  } else {
    const _p = b;
    _tmp$3 = _p;
  }
  return _tmp$2 === _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$3);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(a, b) {
  let _tmp;
  if (a === undefined) {
    _tmp = "";
  } else {
    const _p = a;
    _tmp = _p;
  }
  const _tmp$2 = _tmp;
  let _tmp$3;
  if (b === undefined) {
    _tmp$3 = "";
  } else {
    const _p = b;
    _tmp$3 = _p;
  }
  return _M0FP37xmatrix13protocol__mbt15collab__routing8same__ci(_tmp$2, _tmp$3);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(s) {
  if (s === undefined) {
    return false;
  } else {
    const _Some = s;
    const _v = _Some;
    return _v.length > 0;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing27collab__slot__delta__fields(prev_agent, prev_machine, prev_model, prev_effort, prev_repo, prev_pwd, prev_goal, next_agent, next_machine, next_model, next_effort, next_repo, next_pwd, next_goal, prev_decl_model, prev_decl_effort) {
  const identity_changed = !_M0FP37xmatrix13protocol__mbt15collab__routing8same__ci(prev_agent, next_agent) || (_M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_machine) && !_M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(prev_machine, next_machine) || (_M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_repo) && !_M0FP37xmatrix13protocol__mbt15collab__routing16same__exact__opt(prev_repo, next_repo) || _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_pwd) && !_M0FP37xmatrix13protocol__mbt15collab__routing16same__exact__opt(prev_pwd, next_pwd)));
  const model_cleared = _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(prev_decl_model) && !_M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_model);
  const effort_cleared = _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(prev_decl_effort) && !_M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_effort);
  const model_changed = model_cleared || _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_model) && !_M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(prev_model, next_model);
  const effort_changed = effort_cleared || _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_effort) && !_M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(prev_effort, next_effort);
  const goal_changed = !_M0FP37xmatrix13protocol__mbt15collab__routing16same__exact__opt(prev_goal, next_goal);
  return new _M0TP37xmatrix13protocol__mbt15collab__routing18MbtCollabSlotDelta(identity_changed, model_changed || (effort_changed || goal_changed), model_changed, model_cleared, effort_changed, effort_cleared, goal_changed);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing33collab__birthplace__delta__fields(summon_removed, inst_agent, inst_machine, inst_model, inst_effort, inst_repo, inst_pwd, inst_goal, prev_harness, prev_machine, prev_model, prev_effort, prev_repo, prev_pwd, prev_goal, next_harness, next_machine, next_model, next_effort, next_repo, next_pwd, next_goal) {
  if (summon_removed) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing33collab__birthplace__delta__fieldsN6recordS3839;
  }
  const harness_changed = _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_harness) && (!_M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(prev_harness, next_harness) && !_M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(inst_agent, next_harness));
  const machine_changed = _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_machine) && (!_M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(prev_machine, next_machine) && !_M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(inst_machine, next_machine));
  const repo_changed = _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_repo) && (!_M0FP37xmatrix13protocol__mbt15collab__routing16same__exact__opt(prev_repo, next_repo) && !_M0FP37xmatrix13protocol__mbt15collab__routing16same__exact__opt(inst_repo, next_repo));
  const pwd_changed = _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_pwd) && (!_M0FP37xmatrix13protocol__mbt15collab__routing16same__exact__opt(prev_pwd, next_pwd) && !_M0FP37xmatrix13protocol__mbt15collab__routing16same__exact__opt(inst_pwd, next_pwd));
  const model_cleared = _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(prev_model) && !_M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_model);
  const effort_cleared = _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(prev_effort) && !_M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_effort);
  const goal_cleared = _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(prev_goal) && !_M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_goal);
  const model_changed = model_cleared || _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_model) && (!_M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(prev_model, next_model) && !_M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(inst_model, next_model));
  const effort_changed = effort_cleared || _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_effort) && (!_M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(prev_effort, next_effort) && !_M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(inst_effort, next_effort));
  const goal_changed = goal_cleared || _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(next_goal) && (!_M0FP37xmatrix13protocol__mbt15collab__routing16same__exact__opt(prev_goal, next_goal) && !_M0FP37xmatrix13protocol__mbt15collab__routing16same__exact__opt(inst_goal, next_goal));
  return new _M0TP37xmatrix13protocol__mbt15collab__routing18MbtBirthplaceDelta(harness_changed || (machine_changed || (repo_changed || pwd_changed)), model_changed || (effort_changed || goal_changed), model_changed, model_cleared, effort_changed, effort_cleared, goal_changed, goal_cleared);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing32collab__parse__positive__ordinal(raw) {
  if (raw === undefined) {
    return -1;
  } else {
    const _Some = raw;
    const _s = _Some;
    return _M0FP37xmatrix13protocol__mbt15collab__routing28parse__positive__int__digits(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_s), 9);
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing23is__valid__ordinal__str(s) {
  const len = s.length;
  if (len === 0) {
    return false;
  }
  const first = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (first < 49 || first > 57) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const _p = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(_p >= 48 && _p <= 57)) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing30collab__normalize__agent__name(raw) {
  const t = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(raw);
  const len = t.length;
  if (len === 0) {
    return "agent";
  }
  let colon = -1;
  let _tmp = len - 1 | 0;
  while (true) {
    const i = _tmp;
    if (i >= 0) {
      if ((i >>> 0 < t.length ? t.charCodeAt(i) : $oob()) === 58) {
        colon = i;
        break;
      }
      _tmp = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let cleaned;
  if (colon >= 0 && (colon + 1 | 0) < len) {
    const tail = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(t, colon + 1 | 0, len);
    cleaned = _M0FP37xmatrix13protocol__mbt15collab__routing23is__valid__ordinal__str(tail) ? _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(t, 0, colon) : t;
  } else {
    cleaned = t;
  }
  return cleaned.length === 0 ? "agent" : cleaned;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing20span__matches__agent(span, agent_name) {
  if (agent_name === undefined) {
    return true;
  } else {
    const _Some = agent_name;
    const _name = _Some;
    return _name.length === 0 ? true : _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(span.harness) ? _M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(span.harness, _name) : _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(span.tagHarness) ? _M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(span.tagHarness, _name) : span.isAuto || span.isCondition;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing41collab__locate__unbound__birthplace__span(spans, has_selection_index, selection_index, agent_name) {
  if (has_selection_index && (selection_index >= 0 && selection_index < spans.length)) {
    if (_M0FP37xmatrix13protocol__mbt15collab__routing20span__matches__agent(selection_index >>> 0 < spans.length ? spans[selection_index] : $oob(), agent_name)) {
      return selection_index;
    }
  }
  if (agent_name === undefined) {
    return spans.length === 1 ? 0 : -1;
  } else {
    const _Some = agent_name;
    const _name = _Some;
    if (_name.length === 0) {
      return spans.length === 1 ? 0 : -1;
    } else {
      let exact_count = 0;
      let exact_idx = -1;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < spans.length) {
          const s = i >>> 0 < spans.length ? spans[i] : $oob();
          const matches = _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(s.harness) && _M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(s.harness, _name) || _M0FP37xmatrix13protocol__mbt15collab__routing13nonempty__opt(s.tagHarness) && _M0FP37xmatrix13protocol__mbt15collab__routing13same__ci__opt(s.tagHarness, _name);
          if (matches) {
            exact_count = exact_count + 1 | 0;
            exact_idx = i;
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (exact_count === 1) {
        return exact_idx;
      }
      if (spans.length === 1 && _M0FP37xmatrix13protocol__mbt15collab__routing20span__matches__agent(0 >>> 0 < spans.length ? spans[0] : $oob(), _name)) {
        return 0;
      }
      return -1;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing44collab__is__condition__summon__prefix__field(field) {
  if (field === "repo" || (field === "pwd" || (field === "machine" || (field === "model" || (field === "effort" || (field === "harness" || (field === "fast" || (field === "param" || (field === "goal" || field === "reuse"))))))))) {
    return true;
  }
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(field, "param.")) {
    return false;
  }
  let _tmp = 6;
  while (true) {
    const i = _tmp;
    if (i < field.length) {
      const c = i >>> 0 < field.length ? field.charCodeAt(i) : $oob();
      if (!(_M0FP37xmatrix13protocol__mbt15collab__routing16is__ascii__alnum(c) || (c === 95 || c === 45))) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing39collab__is__launch__field__prefix__word(word, auto_launch_fields) {
  const lower = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(word);
  if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(lower, "param.") || (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with("param", lower) || _M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with("fast", lower))) {
    return true;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < auto_launch_fields.length) {
      const key = i >>> 0 < auto_launch_fields.length ? auto_launch_fields[i] : $oob();
      let _tmp$2;
      const _p = "parameters";
      if (!(key === _p)) {
        _tmp$2 = _M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(key, lower);
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing21is__ws__or__line__end(c) {
  return c === 32 || (c === 9 || (c === 10 || (c === 13 || c === 12288)));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing43collab__scan__incomplete__field__token__end(markdown, field_start) {
  const len = markdown.length;
  if (field_start < 0 || (field_start >= len || !_M0FP37xmatrix13protocol__mbt15collab__routing17is__ascii__letter(field_start >>> 0 < markdown.length ? markdown.charCodeAt(field_start) : $oob()))) {
    return -1;
  }
  let i = field_start + 1 | 0;
  while (true) {
    let _tmp;
    if (i < len) {
      const _tmp$2 = i;
      _tmp = _M0FP37xmatrix13protocol__mbt15collab__routing21is__field__name__char(_tmp$2 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$2) : $oob());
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
  if (i >= len) {
    _tmp = true;
  } else {
    const _tmp$2 = i;
    _tmp = (_tmp$2 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$2) : $oob()) !== 58;
  }
  if (_tmp) {
    return -1;
  }
  const field = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(markdown, field_start, i));
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing44collab__is__condition__summon__prefix__field(field)) {
    return -1;
  }
  const after_colon = i + 1 | 0;
  if (after_colon >= len || _M0FP37xmatrix13protocol__mbt15collab__routing21is__ws__or__line__end(after_colon >>> 0 < markdown.length ? markdown.charCodeAt(after_colon) : $oob())) {
    return after_colon;
  }
  if ((after_colon >>> 0 < markdown.length ? markdown.charCodeAt(after_colon) : $oob()) === 34) {
    let q = after_colon + 1 | 0;
    while (true) {
      if (q < len) {
        const _tmp$2 = q;
        const ch = _tmp$2 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$2) : $oob();
        if (ch === 10 || ch === 13) {
          return q;
        }
        if (ch === 34) {
          let _tmp$3;
          if ((q + 1 | 0) < len) {
            const _tmp$4 = q + 1 | 0;
            _tmp$3 = (_tmp$4 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$4) : $oob()) === 34;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            q = q + 2 | 0;
            continue;
          }
          return -1;
        }
        q = q + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return len;
  }
  return -1;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing50collab__scan__immediate__incomplete__field__length(markdown, after_offset) {
  const len = markdown.length;
  let i = after_offset;
  while (true) {
    let _tmp;
    if (i < len) {
      const _tmp$2 = i;
      const _p = _tmp$2 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$2) : $oob();
      _tmp = _p === 32 || _p === 9;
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
  if (i === after_offset || i >= len) {
    return 0;
  }
  const end = _M0FP37xmatrix13protocol__mbt15collab__routing43collab__scan__incomplete__field__token__end(markdown, i);
  return end > i ? end - after_offset | 0 : 0;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing47collab__scan__incomplete__condition__candidates(markdown) {
  const len = markdown.length;
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing13MbtSpanOffsetE([], 0);
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const ch = _tmp >>> 0 < markdown.length ? markdown.charCodeAt(_tmp) : $oob();
      if (ch === 64 || ch === 65312) {
        const end = _M0FP37xmatrix13protocol__mbt15collab__routing43collab__scan__incomplete__field__token__end(markdown, i + 1 | 0);
        if (end > (i + 1 | 0)) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(out, new _M0TP37xmatrix13protocol__mbt15collab__routing13MbtSpanOffset(i, end));
          i = end;
          continue;
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing13MbtSpanOffsetE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing37collab__scan__trailing__error__fields(markdown, after_offset, auto_launch_fields) {
  let cursor = after_offset;
  const len = markdown.length;
  while (true) {
    if (cursor < len) {
      let i = cursor;
      while (true) {
        let _tmp;
        if (i < len) {
          const _tmp$2 = i;
          const _p = _tmp$2 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$2) : $oob();
          _tmp = _p === 32 || _p === 9;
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
      if (i === cursor || i >= len) {
        break;
      }
      let key_end = i;
      while (true) {
        let _tmp;
        if (key_end < len) {
          const _tmp$2 = key_end;
          _tmp = _M0FP37xmatrix13protocol__mbt15collab__routing21is__field__name__char(_tmp$2 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$2) : $oob());
        } else {
          _tmp = false;
        }
        if (_tmp) {
          key_end = key_end + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let _tmp;
      if (key_end === i) {
        _tmp = true;
      } else {
        let _tmp$2;
        if (key_end >= len) {
          _tmp$2 = true;
        } else {
          const _tmp$3 = key_end;
          _tmp$2 = (_tmp$3 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$3) : $oob()) !== 58;
        }
        _tmp = _tmp$2;
      }
      if (_tmp) {
        break;
      }
      const key = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(markdown, i, key_end));
      if (!_M0FP37xmatrix13protocol__mbt15collab__routing39collab__is__launch__field__prefix__word(key, auto_launch_fields)) {
        break;
      }
      let val_end = key_end + 1 | 0;
      let _tmp$2;
      if (val_end < len) {
        const _tmp$3 = val_end;
        _tmp$2 = (_tmp$3 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$3) : $oob()) === 34;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        val_end = val_end + 1 | 0;
        while (true) {
          if (val_end < len) {
            const _tmp$3 = val_end;
            const ch = _tmp$3 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$3) : $oob();
            if (ch === 10 || ch === 13) {
              break;
            }
            if (ch === 34) {
              let _tmp$4;
              if ((val_end + 1 | 0) < len) {
                const _tmp$5 = val_end + 1 | 0;
                _tmp$4 = (_tmp$5 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$5) : $oob()) === 34;
              } else {
                _tmp$4 = false;
              }
              if (_tmp$4) {
                val_end = val_end + 2 | 0;
                continue;
              }
              val_end = val_end + 1 | 0;
              break;
            }
            val_end = val_end + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      } else {
        while (true) {
          if (val_end < len) {
            const _tmp$3 = val_end;
            const ch = _tmp$3 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$3) : $oob();
            if (ch === 32 || ch === 9 || (ch === 10 || ch === 13)) {
              break;
            }
            val_end = val_end + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      cursor = val_end;
      continue;
    } else {
      break;
    }
  }
  return cursor;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing30trailing__partial__field__name(tail) {
  const len = tail.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      const _tmp$2 = i;
      const _p = _tmp$2 >>> 0 < tail.length ? tail.charCodeAt(_tmp$2) : $oob();
      _tmp = _p === 32 || _p === 9;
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
  if (i === 0) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (i >= len) {
      _tmp$2 = true;
    } else {
      const _tmp$3 = i;
      _tmp$2 = !_M0FP37xmatrix13protocol__mbt15collab__routing17is__ascii__letter(_tmp$3 >>> 0 < tail.length ? tail.charCodeAt(_tmp$3) : $oob());
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return undefined;
  }
  const name_start = i;
  i = i + 1 | 0;
  while (true) {
    let _tmp$2;
    if (i < len) {
      const _tmp$3 = i;
      _tmp$2 = _M0FP37xmatrix13protocol__mbt15collab__routing21is__field__name__char(_tmp$3 >>> 0 < tail.length ? tail.charCodeAt(_tmp$3) : $oob());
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
  let _tmp$2;
  if (i >= len) {
    _tmp$2 = true;
  } else {
    const _tmp$3 = i;
    _tmp$2 = (_tmp$3 >>> 0 < tail.length ? tail.charCodeAt(_tmp$3) : $oob()) !== 58;
  }
  if (_tmp$2) {
    return undefined;
  }
  const name = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(tail, name_start, i);
  const after_colon = i + 1 | 0;
  if (after_colon === len) {
    return name;
  }
  if ((after_colon >>> 0 < tail.length ? tail.charCodeAt(after_colon) : $oob()) !== 34) {
    return undefined;
  }
  let _tmp$3 = after_colon + 1 | 0;
  while (true) {
    const k = _tmp$3;
    if (k < len) {
      if ((k >>> 0 < tail.length ? tail.charCodeAt(k) : $oob()) === 34) {
        return undefined;
      }
      _tmp$3 = k + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return name;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing36collab__compute__typed__command__end(markdown, end, has_error, has_trailing_prefix_word, auto_launch_fields) {
  const base_end = has_error ? _M0FP37xmatrix13protocol__mbt15collab__routing37collab__scan__trailing__error__fields(markdown, end, auto_launch_fields) : end;
  const immediate_len = _M0FP37xmatrix13protocol__mbt15collab__routing50collab__scan__immediate__incomplete__field__length(markdown, base_end);
  if (immediate_len > 0) {
    return base_end + immediate_len | 0;
  }
  const tail = _M0FP37xmatrix13protocol__mbt15collab__routing13trim__end__js(_M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(markdown, base_end, markdown.length));
  if (tail.length === 0) {
    return base_end;
  }
  if (has_trailing_prefix_word) {
    return base_end + tail.length | 0;
  }
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing30trailing__partial__field__name(tail);
  if (_bind === undefined) {
    return base_end;
  } else {
    const _Some = _bind;
    const _field_name = _Some;
    return _M0FP37xmatrix13protocol__mbt15collab__routing39collab__is__launch__field__prefix__word(_field_name, auto_launch_fields) ? base_end + tail.length | 0 : base_end;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing28collab__line__start__offsets(markdown, lines) {
  const n = lines.length;
  const offsets = $make_array_len_and_init(n, 0);
  const mlen = markdown.length;
  let offset = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if (i >>> 0 < offsets.length) {
        offsets[i] = offset;
      } else {
        $oob();
      }
      offset = offset + (i >>> 0 < lines.length ? lines[i] : $oob()).length | 0;
      let _tmp$2;
      if (offset < mlen) {
        const _tmp$3 = offset;
        _tmp$2 = (_tmp$3 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$3) : $oob()) === 13;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        offset = offset + 1 | 0;
      }
      let _tmp$3;
      if (offset < mlen) {
        const _tmp$4 = offset;
        _tmp$3 = (_tmp$4 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$4) : $oob()) === 10;
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        offset = offset + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return offsets;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing33collab__sort__commands__by__start(commands) {
  const n = commands.length;
  const arr = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing17MbtWrittenCommandE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(arr, i >>> 0 < commands.length ? commands[i] : $oob());
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 1;
  while (true) {
    const i = _tmp$2;
    if (i < n) {
      if (i < 0 || i >= arr.len) {
        $panic();
      }
      const key = arr.buf[i];
      let j = i - 1 | 0;
      while (true) {
        let _tmp$3;
        if (j >= 0) {
          const _bind = j;
          if (_bind < 0 || _bind >= arr.len) {
            $panic();
          }
          _tmp$3 = arr.buf[_bind].start > key.start;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          const _bind = j + 1 | 0;
          const _bind$2 = j;
          if (_bind$2 < 0 || _bind$2 >= arr.len) {
            $panic();
          }
          const _bind$3 = arr.buf[_bind$2];
          if (_bind < 0 || _bind >= arr.len) {
            $panic();
          }
          arr.buf[_bind] = _bind$3;
          j = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind = j + 1 | 0;
      if (_bind < 0 || _bind >= arr.len) {
        $panic();
      }
      arr.buf[_bind] = key;
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing17MbtWrittenCommandE(arr.buf, 0, arr.len));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing32collab__pending__block__commands(landed, current) {
  if (current.length === 0) {
    return [];
  }
  const _bind = [];
  const counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < landed.length) {
      const k = (i >>> 0 < landed.length ? landed[i] : $oob()).key;
      const _bind$2 = _M0MPB3Map3getGsiE(counts, k);
      let prev;
      if (_bind$2 === undefined) {
        prev = 0;
      } else {
        const _Some = _bind$2;
        prev = _Some;
      }
      _M0MPB3Map3setGsiE(counts, k, prev + 1 | 0);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing17MbtWrittenCommandE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < current.length) {
      const cmd = i >>> 0 < current.length ? current[i] : $oob();
      const _bind$2 = _M0MPB3Map3getGsiE(counts, cmd.key);
      let rem;
      if (_bind$2 === undefined) {
        rem = 0;
      } else {
        const _Some = _bind$2;
        rem = _Some;
      }
      if (rem === 0) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(out, cmd);
      } else {
        _M0MPB3Map3setGsiE(counts, cmd.key, rem - 1 | 0);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing17MbtWrittenCommandE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing35collab__diff__block__commands__coreN13append__chunkS4015(_env, chunk) {
  const last2 = _env._3;
  const last1 = _env._2;
  const out = _env._1;
  const out_len = _env._0;
  const clen = chunk.length;
  if (clen === 0) {
    return undefined;
  }
  out.val = `${out.val}${chunk}`;
  if (clen >= 2) {
    const _tmp = clen - 2 | 0;
    last2.val = _tmp >>> 0 < chunk.length ? chunk.charCodeAt(_tmp) : $oob();
    const _tmp$2 = clen - 1 | 0;
    last1.val = _tmp$2 >>> 0 < chunk.length ? chunk.charCodeAt(_tmp$2) : $oob();
  } else {
    last2.val = last1.val;
    last1.val = 0 >>> 0 < chunk.length ? chunk.charCodeAt(0) : $oob();
  }
  out_len.val = out_len.val + clen | 0;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing35collab__diff__block__commands__core(landed_markdown, current_markdown, landed, current) {
  const _bind = [];
  const unmatched_current = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < current.length) {
      const k = (i >>> 0 < current.length ? current[i] : $oob()).key;
      const _bind$2 = _M0MPB3Map3getGsiE(unmatched_current, k);
      let prev;
      if (_bind$2 === undefined) {
        prev = 0;
      } else {
        const _Some = _bind$2;
        prev = _Some;
      }
      _M0MPB3Map3setGsiE(unmatched_current, k, prev + 1 | 0);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const replaced = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing17MbtWrittenCommandE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < landed.length) {
      const cmd = i >>> 0 < landed.length ? landed[i] : $oob();
      const _bind$2 = _M0MPB3Map3getGsiE(unmatched_current, cmd.key);
      let rem;
      if (_bind$2 === undefined) {
        rem = 0;
      } else {
        const _Some = _bind$2;
        rem = _Some;
      }
      if (rem > 0) {
        _M0MPB3Map3setGsiE(unmatched_current, cmd.key, rem - 1 | 0);
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(replaced, cmd);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const pending = _M0FP37xmatrix13protocol__mbt15collab__routing32collab__pending__block__commands(landed, current);
  const used_replaced = $make_array_len_and_init(replaced.len, false);
  const out = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const out_len = new _M0TPB8MutLocalGiE(0);
  const last1 = new _M0TPB8MutLocalGiE(-1);
  const last2 = new _M0TPB8MutLocalGiE(-1);
  const _env = { _0: out_len, _1: out, _2: last1, _3: last2 };
  const cur_len = current_markdown.length;
  let cursor = 0;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < pending.length) {
      _L: {
        const cmd = i >>> 0 < pending.length ? pending[i] : $oob();
        if (cmd.start < cursor) {
          break _L;
        }
        let pair_idx = -1;
        let _tmp$4 = 0;
        while (true) {
          const r = _tmp$4;
          if (r < replaced.len) {
            let _tmp$5;
            if (!(r >>> 0 < used_replaced.length ? used_replaced[r] : $oob())) {
              if (r < 0 || r >= replaced.len) {
                $panic();
              }
              _tmp$5 = replaced.buf[r].kind === cmd.kind;
            } else {
              _tmp$5 = false;
            }
            if (_tmp$5) {
              pair_idx = r;
              if (r >>> 0 < used_replaced.length) {
                used_replaced[r] = true;
              } else {
                $oob();
              }
              break;
            }
            _tmp$4 = r + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0FP37xmatrix13protocol__mbt15collab__routing35collab__diff__block__commands__coreN13append__chunkS4015(_env, _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(current_markdown, cursor, cmd.start));
        cursor = cmd.end;
        if (pair_idx >= 0) {
          const _bind$2 = pair_idx;
          if (_bind$2 < 0 || _bind$2 >= replaced.len) {
            $panic();
          }
          const pair = replaced.buf[_bind$2];
          _M0FP37xmatrix13protocol__mbt15collab__routing35collab__diff__block__commands__coreN13append__chunkS4015(_env, _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(landed_markdown, pair.start, pair.end));
          break _L;
        }
        let before;
        if (cmd.start === 0) {
          before = 10;
        } else {
          const _tmp$5 = cmd.start - 1 | 0;
          before = _tmp$5 >>> 0 < current_markdown.length ? current_markdown.charCodeAt(_tmp$5) : $oob();
        }
        let _tmp$5;
        if (_M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(before)) {
          let _tmp$6;
          if (cursor < cur_len) {
            const _tmp$7 = cursor;
            const _p = _tmp$7 >>> 0 < current_markdown.length ? current_markdown.charCodeAt(_tmp$7) : $oob();
            _tmp$6 = _p === 32 || _p === 9;
          } else {
            _tmp$6 = false;
          }
          _tmp$5 = _tmp$6;
        } else {
          _tmp$5 = false;
        }
        if (_tmp$5) {
          cursor = cursor + 1 | 0;
        }
        if (out_len.val === 0 || last2.val === 10 && last1.val === 10) {
          while (true) {
            let _tmp$6;
            if (cursor < cur_len) {
              const _tmp$7 = cursor;
              _tmp$6 = (_tmp$7 >>> 0 < current_markdown.length ? current_markdown.charCodeAt(_tmp$7) : $oob()) === 10;
            } else {
              _tmp$6 = false;
            }
            if (_tmp$6) {
              cursor = cursor + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        } else {
          let _tmp$6;
          if (last1.val === 10) {
            let _tmp$7;
            if (cursor < cur_len) {
              const _tmp$8 = cursor;
              _tmp$7 = (_tmp$8 >>> 0 < current_markdown.length ? current_markdown.charCodeAt(_tmp$8) : $oob()) === 10;
            } else {
              _tmp$7 = false;
            }
            _tmp$6 = _tmp$7;
          } else {
            _tmp$6 = false;
          }
          if (_tmp$6) {
            cursor = cursor + 1 | 0;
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
  const deleted = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing17MbtWrittenCommandE([], 0);
  let _tmp$4 = 0;
  while (true) {
    const r = _tmp$4;
    if (r < replaced.len) {
      if (!(r >>> 0 < used_replaced.length ? used_replaced[r] : $oob())) {
        if (r < 0 || r >= replaced.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(deleted, replaced.buf[r]);
      }
      _tmp$4 = r + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const has_deleted = deleted.len > 0;
  const has_pending = pending.length > 0;
  let projected_raw;
  if (has_deleted || !has_pending) {
    projected_raw = "";
  } else {
    _M0FP37xmatrix13protocol__mbt15collab__routing35collab__diff__block__commands__coreN13append__chunkS4015(_env, _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(current_markdown, cursor, cur_len));
    projected_raw = out.val;
  }
  let ends_with_ws;
  if (cur_len > 0) {
    const _tmp$5 = cur_len - 1 | 0;
    ends_with_ws = _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$5 >>> 0 < current_markdown.length ? current_markdown.charCodeAt(_tmp$5) : $oob());
  } else {
    ends_with_ws = false;
  }
  return new _M0TP37xmatrix13protocol__mbt15collab__routing23MbtBlockCommandDiffCore(pending, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing17MbtWrittenCommandE(deleted.buf, 0, deleted.len)), has_pending, has_deleted, projected_raw, !has_deleted && (has_pending && !ends_with_ws), !has_deleted && has_pending);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing39collab__resolve__block__flush__decision(reason, current_markdown, has_incomplete, has_draft_changes, has_non_shortcut_body, non_shortcut_body) {
  if (reason === "shortcut") {
    if (has_incomplete) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing39collab__resolve__block__flush__decisionN6recordS4069;
    }
    return _M0FP37xmatrix13protocol__mbt15collab__routing39collab__resolve__block__flush__decisionN6recordS4070;
  }
  if (!has_non_shortcut_body) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing39collab__resolve__block__flush__decisionN6recordS4071;
  }
  const holds_commands = !(non_shortcut_body === current_markdown);
  if (holds_commands && _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(non_shortcut_body).length === 0) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing39collab__resolve__block__flush__decisionN6recordS4072;
  }
  return new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtBlockFlushDecision("commit", false, holds_commands, !holds_commands && !has_draft_changes);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing34collab__commands__signature__equal(prev_keys, next_keys) {
  if (prev_keys.length !== next_keys.length) {
    return false;
  }
  if (prev_keys.length === 0) {
    return true;
  }
  const a = new _M0TPB5ArrayGsE([], 0);
  const b = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < prev_keys.length) {
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(a, i >>> 0 < prev_keys.length ? prev_keys[i] : $oob());
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(b, i >>> 0 < next_keys.length ? next_keys[i] : $oob());
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0FP37xmatrix13protocol__mbt15collab__routing22sort__strings__inplace(a);
  _M0FP37xmatrix13protocol__mbt15collab__routing22sort__strings__inplace(b);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < a.len) {
      if (i < 0 || i >= a.len) {
        $panic();
      }
      const _p = a.buf[i];
      if (i < 0 || i >= b.len) {
        $panic();
      }
      const _p$2 = b.buf[i];
      if (!(_p === _p$2)) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing30activity__harness__program__id(card_id) {
  const full = `norn-harness:${card_id}`;
  return full.length > 240 ? _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(full, 0, 240) : full;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing32activity__resolve__message__kind(requested, is_activity, is_quiet) {
  return is_activity ? _M0FP37xmatrix13protocol__mbt15collab__routing32activity__resolve__message__kindN6constrS4090 : is_quiet ? _M0FP37xmatrix13protocol__mbt15collab__routing32activity__resolve__message__kindN6constrS4091 : requested;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__json(metadata_json, has_voice_handoff) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(metadata_json);
  let meta;
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$2 === undefined) {
      return false;
    } else {
      const _Some$2 = _bind$2;
      meta = _Some$2;
    }
  }
  if (has_voice_handoff) {
    return true;
  }
  if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(meta, "xmatrixCollaboratorGoalSync"), _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__jsonN6constrS4095)) {
    return true;
  }
  const is_sys_fact = _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "xmatrixProvenance"), _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__jsonN6constrS4096);
  if (is_sys_fact) {
    _L: {
      _L$2: {
        const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixConnectorReceiptWake");
        if (_bind$2 === undefined) {
          const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixDocumentCommentWake");
          if (_bind$3 === undefined) {
          } else {
            break _L$2;
          }
        } else {
          break _L$2;
        }
        break _L;
      }
      return true;
    }
  }
  const sys_notice = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(meta, "xmatrixSystemNotice"), _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__jsonN6constrS4097);
  const quiet = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(meta, "xmatrixQuiet"), _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__jsonN6constrS4098);
  _L: {
    _L$2: {
      if (sys_notice) {
        break _L$2;
      } else {
        if (quiet) {
          break _L$2;
        }
      }
      break _L;
    }
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixSettingsReady");
    if (_bind$2 === undefined) {
    } else {
      return true;
    }
  }
  if (!sys_notice) {
    return false;
  }
  _L$2: {
    _L$3: {
      const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixSwitchContinuation");
      if (_bind$2 === undefined) {
        const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixPageCoWrite");
        if (_bind$3 === undefined) {
          const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixNornEndWake");
          if (_bind$4 === undefined) {
          } else {
            break _L$3;
          }
        } else {
          break _L$3;
        }
      } else {
        break _L$3;
      }
      break _L$2;
    }
    return true;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__obj(meta, "xmatrixTurnRetry");
  if (_bind$2 === undefined) {
    return false;
  } else {
    const _Some = _bind$2;
    const _retry = _Some;
    return _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_retry, "state"), _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__jsonN6constrS4099) && _M0IPC16option6OptionPB2Eq5equalGdE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(_retry, "version"), _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__jsonN6constrS4100);
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing25has__norn__answered__body(body) {
  const nlen = _M0FP37xmatrix13protocol__mbt15collab__routing25has__norn__answered__bodyN6needleS4124.length;
  const blen = body.length;
  if (blen < (nlen + 9 | 0)) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i <= (blen - nlen | 0)) {
      _L: {
        let _tmp$2;
        if (i > 0) {
          const _tmp$3 = i - 1 | 0;
          _tmp$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14is__word__char(_tmp$3 >>> 0 < body.length ? body.charCodeAt(_tmp$3) : $oob());
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          break _L;
        }
        let matched = true;
        let _tmp$3 = 0;
        while (true) {
          const k = _tmp$3;
          if (k < nlen) {
            const _tmp$4 = i + k | 0;
            if ((_tmp$4 >>> 0 < body.length ? body.charCodeAt(_tmp$4) : $oob()) !== (k >>> 0 < _M0FP37xmatrix13protocol__mbt15collab__routing25has__norn__answered__bodyN6needleS4124.length ? _M0FP37xmatrix13protocol__mbt15collab__routing25has__norn__answered__bodyN6needleS4124.charCodeAt(k) : $oob())) {
              matched = false;
              break;
            }
            _tmp$3 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (matched) {
          let j = i + nlen | 0;
          while (true) {
            let _tmp$4;
            if (j < blen) {
              const _tmp$5 = j;
              _tmp$4 = _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(_tmp$5 >>> 0 < body.length ? body.charCodeAt(_tmp$5) : $oob());
            } else {
              _tmp$4 = false;
            }
            if (_tmp$4) {
              j = j + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(_M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(body, j, blen), "Answered(")) {
            return true;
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
  return false;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing15json__is__falsy(j) {
  if (j === undefined) {
    return true;
  } else {
    const _Some = j;
    const _x = _Some;
    switch (_x.$tag) {
      case 0: {
        return true;
      }
      case 2: {
        return true;
      }
      case 4: {
        const _String = _x;
        const _s = _String._0;
        return _s.length === 0;
      }
      case 3: {
        const _Number = _x;
        const _n = _Number._0;
        return _n === 0 || _n !== _n;
      }
      default: {
        return false;
      }
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing47activity__is__settled__system__transition__json(entry_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(entry_json);
  let entry;
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$2 === undefined) {
      return false;
    } else {
      const _Some$2 = _bind$2;
      entry = _Some$2;
    }
  }
  const _p = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(entry, "messageId");
  let message_id;
  if (_p === undefined) {
    message_id = "";
  } else {
    const _p$2 = _p;
    message_id = _p$2;
  }
  const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(entry, "body");
  let body;
  if (_p$2 === undefined) {
    body = "";
  } else {
    const _p$3 = _p$2;
    body = _p$3;
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(message_id, "norn-end:") && _M0FP37xmatrix13protocol__mbt15collab__routing25has__norn__answered__body(body)) {
    return true;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__obj(entry, "metadata");
  let meta;
  if (_bind$2 === undefined) {
    return false;
  } else {
    const _Some = _bind$2;
    meta = _Some;
  }
  if (_M0IP016_24default__implPB2Eq10not__equalGObE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(meta, "xmatrixSystemNotice"), _M0FP37xmatrix13protocol__mbt15collab__routing47activity__is__settled__system__transition__jsonN6constrS4143)) {
    return false;
  }
  if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "source"), _M0FP37xmatrix13protocol__mbt15collab__routing47activity__is__settled__system__transition__jsonN6constrS4144) && (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "stopOutcome"), _M0FP37xmatrix13protocol__mbt15collab__routing47activity__is__settled__system__transition__jsonN6constrS4145) && (_M0IP016_24default__implPB2Eq10not__equalGObE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(meta, "startupFailed"), _M0FP37xmatrix13protocol__mbt15collab__routing47activity__is__settled__system__transition__jsonN6constrS4146) && _M0FP37xmatrix13protocol__mbt15collab__routing15json__is__falsy(_M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "stopCause"))))) {
    return true;
  }
  _L: {
    _L$2: {
      const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixSettingsReady");
      if (_bind$3 === undefined) {
        if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(message_id, "settings-ready:")) {
          break _L$2;
        } else {
          const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixSwitchContinuation");
          if (_bind$4 === undefined) {
            const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixTurnRetry");
            if (_bind$5 === undefined) {
              const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixStallRecoveredAt");
              if (_bind$6 === undefined) {
                const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixQuestionnaireState");
                if (_bind$7 === undefined) {
                  if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "kind"), _M0FP37xmatrix13protocol__mbt15collab__routing47activity__is__settled__system__transition__jsonN6constrS4147)) {
                    break _L$2;
                  } else {
                    if (_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(message_id, "questionnaire-withdrawn:")) {
                      break _L$2;
                    }
                  }
                } else {
                  break _L$2;
                }
              } else {
                break _L$2;
              }
            } else {
              break _L$2;
            }
          } else {
            break _L$2;
          }
        }
      } else {
        break _L$2;
      }
      break _L;
    }
    return true;
  }
  return false;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing35activity__classify__record__surface(is_agent_instruction, is_questionnaire_answer, is_norn_ask_program, is_settled_transition, is_retired_plan, has_channel_activity) {
  return is_agent_instruction || (is_questionnaire_answer || is_norn_ask_program) ? "agent_inbox_wake" : is_settled_transition || is_retired_plan ? "settled_transition" : has_channel_activity ? "execution_activity" : "document_block";
}
function _M0FP37xmatrix13protocol__mbt15collab__routing19trim__opt__nonempty(v) {
  if (v === undefined) {
    return undefined;
  } else {
    const _Some = v;
    const _s = _Some;
    const t = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_s);
    return t.length > 0 ? t : undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing15first__nonempty(a, b) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing19trim__opt__nonempty(a);
  if (_bind === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing19trim__opt__nonempty(b);
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _v;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing42activity__extract__inbox__wake__spec__json(input_json, is_agent_instruction) {
  if (!is_agent_instruction) {
    return undefined;
  }
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(input_json);
  let input;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$2 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$2;
      input = _Some$2;
    }
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__obj(input, "metadata");
  let meta;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    meta = _Some;
  }
  if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "kind"), _M0FP37xmatrix13protocol__mbt15collab__routing42activity__extract__inbox__wake__spec__jsonN6constrS4181)) {
    return undefined;
  }
  const reply_to = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(input, "replyToMessageId");
  const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixSwitchContinuation");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _v = _Some;
    const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    let inst_id;
    if (_bind$4 === undefined) {
      inst_id = undefined;
    } else {
      const _Some$2 = _bind$4;
      const _o = _Some$2;
      inst_id = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_o, "instanceId");
    }
    return new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtAgentInboxWakeSpec("switch-continuation", _M0FP37xmatrix13protocol__mbt15collab__routing19trim__opt__nonempty(inst_id), _M0FP37xmatrix13protocol__mbt15collab__routing15first__nonempty(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "sourceMessageId"), reply_to));
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixTurnRetry");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _v = _Some;
    const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    let inst_id;
    if (_bind$5 === undefined) {
      inst_id = undefined;
    } else {
      const _Some$2 = _bind$5;
      const _o = _Some$2;
      inst_id = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_o, "instanceId");
    }
    return new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtAgentInboxWakeSpec("capacity-retry", _M0FP37xmatrix13protocol__mbt15collab__routing19trim__opt__nonempty(inst_id), _M0FP37xmatrix13protocol__mbt15collab__routing19trim__opt__nonempty(reply_to));
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixPageCoWrite");
  if (_bind$5 === undefined) {
  } else {
    return new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtAgentInboxWakeSpec("page-co-write", _M0FP37xmatrix13protocol__mbt15collab__routing19trim__opt__nonempty(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "xmatrixRequesterInstanceId")), _M0FP37xmatrix13protocol__mbt15collab__routing19trim__opt__nonempty(reply_to));
  }
  const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixNornEndWake");
  if (_bind$6 === undefined) {
  } else {
    return new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtAgentInboxWakeSpec("norn-end-wake", _M0FP37xmatrix13protocol__mbt15collab__routing15first__nonempty(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "xmatrixOnlyInstanceId"), _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "xmatrixRequesterInstanceId")), _M0FP37xmatrix13protocol__mbt15collab__routing19trim__opt__nonempty(reply_to));
  }
  const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixConnectorReceiptWake");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _v = _Some;
    const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    let cmd_id;
    if (_bind$8 === undefined) {
      cmd_id = undefined;
    } else {
      const _Some$2 = _bind$8;
      const _o = _Some$2;
      cmd_id = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_o, "commandMessageId");
    }
    return new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtAgentInboxWakeSpec("connector-receipt-wake", _M0FP37xmatrix13protocol__mbt15collab__routing19trim__opt__nonempty(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "xmatrixConnectorRequesterInstanceId")), _M0FP37xmatrix13protocol__mbt15collab__routing15first__nonempty(cmd_id, reply_to));
  }
  const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixSettingsReady");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _v = _Some;
    const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    let card_id;
    if (_bind$9 === undefined) {
      card_id = undefined;
    } else {
      const _Some$2 = _bind$9;
      const _o = _Some$2;
      card_id = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_o, "cardMessageId");
    }
    return new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtAgentInboxWakeSpec("settings-ready", _M0FP37xmatrix13protocol__mbt15collab__routing15first__nonempty(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "xmatrixRequesterInstanceId"), _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "xmatrixConnectorRequesterInstanceId")), _M0FP37xmatrix13protocol__mbt15collab__routing15first__nonempty(card_id, reply_to));
  }
  const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(meta, "xmatrixDocumentCommentWake");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _v = _Some;
    let target_id;
    let anchor_id;
    _L: {
      const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
      if (_bind$10 === undefined) {
        target_id = undefined;
        anchor_id = undefined;
        break _L;
      } else {
        const _Some$2 = _bind$10;
        const _o = _Some$2;
        target_id = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_o, "targetInstanceId");
        anchor_id = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_o, "anchorBlockId");
        break _L;
      }
    }
    return new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtAgentInboxWakeSpec("document-comment", _M0FP37xmatrix13protocol__mbt15collab__routing15first__nonempty(target_id, _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "xmatrixRequesterInstanceId")), _M0FP37xmatrix13protocol__mbt15collab__routing15first__nonempty(anchor_id, reply_to));
  }
  if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(meta, "xmatrixCollaboratorGoalSync"), _M0FP37xmatrix13protocol__mbt15collab__routing42activity__extract__inbox__wake__spec__jsonN6constrS4182)) {
    return new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtAgentInboxWakeSpec("collaborator-goal-sync", _M0FP37xmatrix13protocol__mbt15collab__routing19trim__opt__nonempty(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(meta, "xmatrixRequesterInstanceId")), _M0FP37xmatrix13protocol__mbt15collab__routing19trim__opt__nonempty(reply_to));
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing28validate__single__line__text(value, max_chars) {
  let _tmp;
  if (value.length === 0) {
    _tmp = true;
  } else {
    const _p = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(value);
    _tmp = !(_p === value);
  }
  if (_tmp) {
    return false;
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing18has__control__char(value)) {
    return false;
  }
  return _M0FP37xmatrix13protocol__mbt15collab__routing16codepoint__count(value) <= max_chars;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing40activity__is__bounded__multi__line__diff(value, max_chars) {
  if (_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(value).length === 0) {
    return false;
  }
  const len = value.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (_M0FP37xmatrix13protocol__mbt15collab__routing35is__disallowed__diff__control__char(i >>> 0 < value.length ? value.charCodeAt(i) : $oob())) {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt15collab__routing16codepoint__count(value) <= max_chars;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing25parse__pull__request__url(url) {
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(url, _M0FP37xmatrix13protocol__mbt15collab__routing25parse__pull__request__urlN6prefixS4241)) {
    return undefined;
  }
  const len = url.length;
  const owner_start = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__pull__request__urlN6prefixS4241.length;
  const slash1 = _M0FP37xmatrix13protocol__mbt15collab__routing15index__of__char(url, 47, owner_start);
  if (slash1 <= owner_start) {
    return undefined;
  }
  const owner = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(url, owner_start, slash1);
  if (owner.length < 1 || owner.length > 39) {
    return undefined;
  }
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing16is__ascii__alnum(0 >>> 0 < owner.length ? owner.charCodeAt(0) : $oob())) {
    return undefined;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < owner.length) {
      const c = i >>> 0 < owner.length ? owner.charCodeAt(i) : $oob();
      if (!(_M0FP37xmatrix13protocol__mbt15collab__routing16is__ascii__alnum(c) || c === 45)) {
        return undefined;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const repo_start = slash1 + 1 | 0;
  const slash2 = _M0FP37xmatrix13protocol__mbt15collab__routing15index__of__char(url, 47, repo_start);
  if (slash2 <= repo_start) {
    return undefined;
  }
  const repo = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(url, repo_start, slash2);
  if (repo.length < 1 || repo.length > 100) {
    return undefined;
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < repo.length) {
      const c = i >>> 0 < repo.length ? repo.charCodeAt(i) : $oob();
      if (!(_M0FP37xmatrix13protocol__mbt15collab__routing16is__ascii__alnum(c) || (c === 46 || (c === 95 || c === 45)))) {
        return undefined;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing17str__starts__with(_M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(url, slash2, len), _M0FP37xmatrix13protocol__mbt15collab__routing25parse__pull__request__urlN12pull__prefixS4242)) {
    return undefined;
  }
  const num_str = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(url, slash2 + _M0FP37xmatrix13protocol__mbt15collab__routing25parse__pull__request__urlN12pull__prefixS4242.length | 0, len);
  const num = _M0FP37xmatrix13protocol__mbt15collab__routing28parse__positive__int__digits(num_str, 9);
  if (num <= 0) {
    return undefined;
  }
  return { _0: `${owner}/${repo}`, _1: num };
}
function _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err(reason) {
  return new _M0TP37xmatrix13protocol__mbt15collab__routing26MbtNormalizeActivityResult(false, reason, [], "");
}
function _M0FP37xmatrix13protocol__mbt15collab__routing25activity__normalize__json(value_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(value_json);
  let input;
  if (_bind === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("activity");
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$2 === undefined) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("activity");
    } else {
      const _Some$2 = _bind$2;
      input = _Some$2;
    }
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(input, "kind");
  let kind;
  if (_bind$2 === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("kind");
  } else {
    const _Some = _bind$2;
    kind = _Some;
  }
  if (kind === "plan") {
    return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("plan_retired");
  }
  if (kind === "pull_request") {
    if (!_M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(input, ["kind", "repository", "number", "url"])) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("pull_request_fields");
    }
    const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(input, "url");
    let url;
    if (_bind$3 === undefined) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("pull_request_url");
    } else {
      const _Some = _bind$3;
      url = _Some;
    }
    const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__pull__request__url(url);
    let _bind$5;
    if (_bind$4 === undefined) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("pull_request_url");
    } else {
      const _Some = _bind$4;
      _bind$5 = _Some;
    }
    const _repo = _bind$5._0;
    const _num = _bind$5._1;
    const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(input, "repository");
    if (_bind$6 === undefined) {
    } else {
      const _Some = _bind$6;
      const _r = _Some;
      if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix13protocol__mbt15collab__routing13json__as__str(_r), _repo)) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("pull_request_mismatch");
      }
    }
    const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(input, "number");
    if (_bind$7 === undefined) {
    } else {
      const _Some = _bind$7;
      const _n = _Some;
      if (_M0IP016_24default__implPB2Eq10not__equalGOdE(_M0FP37xmatrix13protocol__mbt15collab__routing13json__as__num(_n), new _M0DTPC16option6OptionGdE4Some(_num + 0))) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("pull_request_mismatch");
      }
    }
    const _p = "pull_request";
    const _tmp = { _0: "kind", _1: new _M0DTPC14json4Json6String(_p) };
    const _tmp$2 = { _0: "repository", _1: new _M0DTPC14json4Json6String(_repo) };
    const _p$2 = _num + 0;
    const _p$3 = undefined;
    const _bind$8 = [_tmp, _tmp$2, { _0: "number", _1: new _M0DTPC14json4Json6Number(_p$2, _p$3) }, { _0: "url", _1: new _M0DTPC14json4Json6String(url) }];
    const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 4), undefined);
    return new _M0TP37xmatrix13protocol__mbt15collab__routing26MbtNormalizeActivityResult(true, "", [], _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined));
  }
  if (kind === "work") {
    if (!_M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(input, ["kind", "startedAt", "endedAt", "steps", "inProgress", "evaluationId", "turnId", "subjectBlockId"])) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_fields");
    }
    const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(input, "inProgress");
    let in_progress;
    if (_bind$3 === undefined) {
      in_progress = false;
    } else {
      const _Some = _bind$3;
      const _x = _Some;
      if (_x.$tag === 1) {
        in_progress = true;
      } else {
        return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_in_progress");
      }
    }
    const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(input, "evaluationId");
    let eval_id;
    if (_bind$4 === undefined) {
      eval_id = undefined;
    } else {
      const _Some = _bind$4;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        if (_M0FP37xmatrix13protocol__mbt15collab__routing28validate__single__line__text(_s, 300)) {
          eval_id = _s;
        } else {
          return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_evaluation_id");
        }
      } else {
        return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_evaluation_id");
      }
    }
    const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(input, "turnId");
    let turn_id;
    if (_bind$5 === undefined) {
      turn_id = undefined;
    } else {
      const _Some = _bind$5;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        if (_M0FP37xmatrix13protocol__mbt15collab__routing28validate__single__line__text(_s, 300)) {
          turn_id = _s;
        } else {
          return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_turn_id");
        }
      } else {
        return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_turn_id");
      }
    }
    const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(input, "subjectBlockId");
    let subj_id;
    if (_bind$6 === undefined) {
      subj_id = undefined;
    } else {
      const _Some = _bind$6;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        if (_M0FP37xmatrix13protocol__mbt15collab__routing28validate__single__line__text(_s, 300)) {
          subj_id = _s;
        } else {
          return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_subject_block_id");
        }
      } else {
        return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_subject_block_id");
      }
    }
    const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(input, "startedAt");
    let started_str;
    if (_bind$7 === undefined) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_timestamps");
    } else {
      const _Some = _bind$7;
      started_str = _Some;
    }
    const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(input, "endedAt");
    let ended_str;
    if (_bind$8 === undefined) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_timestamps");
    } else {
      const _Some = _bind$8;
      ended_str = _Some;
    }
    const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing23parse__rfc3339__instant(started_str);
    let started_t;
    if (_bind$9 === undefined) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_timestamps");
    } else {
      const _Some = _bind$9;
      started_t = _Some;
    }
    const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing23parse__rfc3339__instant(ended_str);
    let ended_t;
    if (_bind$10 === undefined) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_timestamps");
    } else {
      const _Some = _bind$10;
      ended_t = _Some;
    }
    if (_M0FP37xmatrix13protocol__mbt15collab__routing12cmp__rfc3339(ended_t, started_t) < 0) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_timestamps");
    }
    const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(input, "steps");
    let raw_steps;
    if (_bind$11 === undefined) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_steps");
    } else {
      const _Some = _bind$11;
      const _a = _Some;
      if (_a.len <= 50) {
        raw_steps = _a;
      } else {
        return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_steps");
      }
    }
    const clean_steps = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const diff_lens = new _M0TPB5ArrayGiE([], 0);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < raw_steps.len) {
        if (i < 0 || i >= raw_steps.len) {
          $panic();
        }
        const _bind$12 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(raw_steps.buf[i]);
        let step;
        if (_bind$12 === undefined) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_step");
        } else {
          const _Some = _bind$12;
          step = _Some;
        }
        if (!_M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(step, ["tool", "detail", "diff", "at"])) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_step_fields");
        }
        const _bind$13 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(step, "tool");
        let tool;
        if (_bind$13 === undefined) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_step_tool");
        } else {
          const _Some = _bind$13;
          const _t = _Some;
          if (_M0FP37xmatrix13protocol__mbt15collab__routing28validate__single__line__text(_t, 80)) {
            tool = _t;
          } else {
            return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_step_tool");
          }
        }
        const _bind$14 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(step, "detail");
        let detail;
        if (_bind$14 === undefined) {
          detail = undefined;
        } else {
          const _Some = _bind$14;
          const _x = _Some;
          if (_x.$tag === 4) {
            const _String = _x;
            const _d = _String._0;
            if (_M0FP37xmatrix13protocol__mbt15collab__routing28validate__single__line__text(_d, 160)) {
              detail = _d;
            } else {
              return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_step_detail");
            }
          } else {
            return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_step_detail");
          }
        }
        const _bind$15 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(step, "diff");
        let diff;
        if (_bind$15 === undefined) {
          diff = undefined;
        } else {
          const _Some = _bind$15;
          const _x = _Some;
          if (_x.$tag === 4) {
            const _String = _x;
            const _d = _String._0;
            if (_M0FP37xmatrix13protocol__mbt15collab__routing40activity__is__bounded__multi__line__diff(_d, 4000)) {
              _M0MPC15array5Array4pushGiE(diff_lens, _M0FP37xmatrix13protocol__mbt15collab__routing16codepoint__count(_d));
              diff = _d;
            } else {
              return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_step_diff");
            }
          } else {
            return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_step_diff");
          }
        }
        const _bind$16 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(step, "at");
        let at_str;
        if (_bind$16 === undefined) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_step_at");
        } else {
          const _Some = _bind$16;
          const _a = _Some;
          const _bind$17 = _M0FP37xmatrix13protocol__mbt15collab__routing23parse__rfc3339__instant(_a);
          if (_bind$17 === undefined) {
            return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("work_step_at");
          } else {
            at_str = _a;
          }
        }
        const _bind$17 = [{ _0: "tool", _1: new _M0DTPC14json4Json6String(tool) }];
        const step_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$17, 0, 1), undefined);
        if (detail === undefined) {
        } else {
          const _Some = detail;
          const _d = _Some;
          _M0MPB3Map3setGsRPC14json4JsonE(step_obj, "detail", new _M0DTPC14json4Json6String(_d));
        }
        if (diff === undefined) {
        } else {
          const _Some = diff;
          const _d = _Some;
          _M0MPB3Map3setGsRPC14json4JsonE(step_obj, "diff", new _M0DTPC14json4Json6String(_d));
        }
        _M0MPB3Map3setGsRPC14json4JsonE(step_obj, "at", new _M0DTPC14json4Json6String(at_str));
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(clean_steps, new _M0DTPC14json4Json6Object(step_obj));
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _p = "work";
    const _bind$12 = [{ _0: "kind", _1: new _M0DTPC14json4Json6String(_p) }, { _0: "startedAt", _1: new _M0DTPC14json4Json6String(started_str) }, { _0: "endedAt", _1: new _M0DTPC14json4Json6String(ended_str) }, { _0: "steps", _1: new _M0DTPC14json4Json5Array(clean_steps) }];
    const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$12, 0, 4), undefined);
    if (in_progress) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "inProgress", _M0DTPC14json4Json4True__);
    }
    if (eval_id === undefined) {
    } else {
      const _Some = eval_id;
      const _v = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "evaluationId", new _M0DTPC14json4Json6String(_v));
    }
    if (turn_id === undefined) {
    } else {
      const _Some = turn_id;
      const _v = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "turnId", new _M0DTPC14json4Json6String(_v));
    }
    if (subj_id === undefined) {
    } else {
      const _Some = subj_id;
      const _v = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "subjectBlockId", new _M0DTPC14json4Json6String(_v));
    }
    return new _M0TP37xmatrix13protocol__mbt15collab__routing26MbtNormalizeActivityResult(true, "", _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(diff_lens.buf, 0, diff_lens.len)), _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined));
  }
  return _M0FP37xmatrix13protocol__mbt15collab__routing19norm__activity__err("kind");
}
function _M0FP37xmatrix13protocol__mbt15collab__routing16strip__at__signs(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let changed = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c === 64 || c === 65312) {
        changed = true;
      } else {
        const _p = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(s, i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return changed ? buf.val : s;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing26format__work__duration__ms(diff_ms) {
  if (diff_ms <= 0) {
    return "1s";
  }
  const rounded = _M0MPC16double6Double7to__int(_M0MPC16double6Double5floor(diff_ms / 1000 + 0.5));
  const total_seconds = rounded < 1 ? 1 : rounded;
  if (total_seconds < 60) {
    return `${_M0MPC13int3Int18to__string_2einner(total_seconds, 10)}s`;
  }
  if (60 === 0) {
    $panic();
  }
  const minutes = total_seconds / 60 | 0;
  if (60 === 0) {
    $panic();
  }
  const seconds = total_seconds % 60 | 0;
  return seconds === 0 ? `${_M0MPC13int3Int18to__string_2einner(minutes, 10)}m` : `${_M0MPC13int3Int18to__string_2einner(minutes, 10)}m ${_M0MPC13int3Int18to__string_2einner(seconds, 10)}s`;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing28activity__format__line__json(activity_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(activity_json);
  let obj;
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$2 === undefined) {
      return "";
    } else {
      const _Some$2 = _bind$2;
      obj = _Some$2;
    }
  }
  if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(obj, "kind"), _M0FP37xmatrix13protocol__mbt15collab__routing28activity__format__line__jsonN6constrS4378)) {
    const _p = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(obj, "repository");
    let repo;
    if (_p === undefined) {
      repo = "";
    } else {
      const _p$2 = _p;
      repo = _p$2;
    }
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(obj, "number");
    let num;
    if (_bind$2.$tag === 1) {
      const _Some = _bind$2;
      const _n = _Some._0;
      num = _M0MPC16double6Double7to__int(_n);
    } else {
      num = 0;
    }
    return _M0FP37xmatrix13protocol__mbt15collab__routing16strip__at__signs(`↗ Opened pull request ${repo}#${_M0MPC13int3Int18to__string_2einner(num, 10)}`);
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(obj, "startedAt");
  let started;
  if (_bind$2 === undefined) {
    started = undefined;
  } else {
    const _Some = _bind$2;
    const _s = _Some;
    started = _M0FP37xmatrix13protocol__mbt15collab__routing23parse__rfc3339__instant(_s);
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(obj, "endedAt");
  let ended;
  if (_bind$3 === undefined) {
    ended = undefined;
  } else {
    const _Some = _bind$3;
    const _s = _Some;
    ended = _M0FP37xmatrix13protocol__mbt15collab__routing23parse__rfc3339__instant(_s);
  }
  let diff_ms;
  if (started === undefined) {
    diff_ms = 0;
  } else {
    const _Some = started;
    const _s = _Some;
    if (ended === undefined) {
      diff_ms = 0;
    } else {
      const _Some$2 = ended;
      const _e = _Some$2;
      if (_M0FP37xmatrix13protocol__mbt15collab__routing12cmp__rfc3339(_e, _s) > 0) {
        if (1000000 === 0) {
          $panic();
        }
        const frac_diff_ms = ((_e._1 - _s._1 | 0) / 1000000 | 0) + 0;
        diff_ms = _e._0 - _s._0 + frac_diff_ms;
      } else {
        diff_ms = 0;
      }
    }
  }
  const duration = _M0FP37xmatrix13protocol__mbt15collab__routing26format__work__duration__ms(diff_ms);
  const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(obj, "steps");
  let steps;
  if (_bind$4 === undefined) {
    steps = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind$4;
    steps = _Some;
  }
  const count = steps.len;
  if (count === 0) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing16strip__at__signs(`Worked for ${duration}`);
  }
  const paths = new _M0TPB5ArrayGsE([], 0);
  let unnamed = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < count) {
      _L: {
        if (i < 0 || i >= steps.len) {
          $panic();
        }
        const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(steps.buf[i]);
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _step = _Some;
          const _p = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_step, "diff");
          let diff;
          if (_p === undefined) {
            diff = "";
          } else {
            const _p$2 = _p;
            diff = _p$2;
          }
          if (diff.length === 0) {
            break _L;
          }
          const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_step, "detail");
          let detail;
          if (_p$2 === undefined) {
            detail = "";
          } else {
            const _p$3 = _p$2;
            detail = _p$3;
          }
          if (detail.length > 0) {
            let seen = false;
            let _tmp$2 = 0;
            while (true) {
              const k = _tmp$2;
              if (k < paths.len) {
                if (k < 0 || k >= paths.len) {
                  $panic();
                }
                if (paths.buf[k] === detail) {
                  seen = true;
                  break;
                }
                _tmp$2 = k + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (!seen) {
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(paths, detail);
            }
          } else {
            unnamed = unnamed + 1 | 0;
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
  const files = paths.len + unnamed | 0;
  const action_word = count === 1 ? "action" : "actions";
  let file_part;
  if (files > 0) {
    const file_word = files === 1 ? "file" : "files";
    file_part = ` · ${_M0MPC13int3Int18to__string_2einner(files, 10)} ${file_word}`;
  } else {
    file_part = "";
  }
  return _M0FP37xmatrix13protocol__mbt15collab__routing16strip__at__signs(`Worked for ${duration} · ${_M0MPC13int3Int18to__string_2einner(count, 10)} ${action_word}${file_part}`);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing37activity__is__reserved__metadata__key(key) {
  if (key === "crossChannelReply" || (key === "appMentions" || key === "nornRequest")) {
    return true;
  }
  if (key.length < 7) {
    return false;
  }
  return _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(key, 0, 7)) === "xmatrix";
}
function _M0FP37xmatrix13protocol__mbt15collab__routing25merge__keyed__json__arrayN6ingestS4428(_env, arr) {
  const combined = _env._1;
  const key_fn = _env._0;
  if (arr === undefined) {
    return;
  } else {
    const _Some = arr;
    const _items = _Some;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _items.len) {
        if (i < 0 || i >= _items.len) {
          $panic();
        }
        const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_items.buf[i]);
        if (_bind === undefined) {
        } else {
          const _Some$2 = _bind;
          const _obj = _Some$2;
          const _bind$2 = key_fn(_obj);
          const _k = _bind$2._0;
          const _at = _bind$2._1;
          const _tie = _bind$2._2;
          let found = -1;
          let _tmp$2 = 0;
          while (true) {
            const j = _tmp$2;
            if (j < combined.len) {
              if (j < 0 || j >= combined.len) {
                $panic();
              }
              if (combined.buf[j]._0 === _k) {
                found = j;
                break;
              }
              _tmp$2 = j + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (found === -1) {
            if (i < 0 || i >= _items.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(combined, { _0: _k, _1: _at, _2: _tie, _3: _items.buf[i] });
          } else {
            const _bind$3 = found;
            if (_bind$3 < 0 || _bind$3 >= combined.len) {
              $panic();
            }
            if (_M0IP016_24default__implPB7Compare2geGsE(_at, combined.buf[_bind$3]._1)) {
              const _bind$4 = found;
              if (i < 0 || i >= _items.len) {
                $panic();
              }
              const _bind$5 = { _0: _k, _1: _at, _2: _tie, _3: _items.buf[i] };
              if (_bind$4 < 0 || _bind$4 >= combined.len) {
                $panic();
              }
              combined.buf[_bind$4] = _bind$5;
            }
          }
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing25merge__keyed__json__array(held_arr, inc_arr, key_fn) {
  const combined = new _M0TPB5ArrayGUsssRPC14json4JsonEE([], 0);
  const _env = { _0: key_fn, _1: combined };
  _M0FP37xmatrix13protocol__mbt15collab__routing25merge__keyed__json__arrayN6ingestS4428(_env, held_arr);
  _M0FP37xmatrix13protocol__mbt15collab__routing25merge__keyed__json__arrayN6ingestS4428(_env, inc_arr);
  const n = combined.len;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if (i < 0 || i >= combined.len) {
        $panic();
      }
      const cur = combined.buf[i];
      let j = i - 1 | 0;
      while (true) {
        let _tmp$2;
        if (j >= 0) {
          let _tmp$3;
          const _bind = j;
          if (_bind < 0 || _bind >= combined.len) {
            $panic();
          }
          if (_M0IP016_24default__implPB7Compare2gtGsE(combined.buf[_bind]._1, cur._1)) {
            _tmp$3 = true;
          } else {
            let _tmp$4;
            const _bind$2 = j;
            if (_bind$2 < 0 || _bind$2 >= combined.len) {
              $panic();
            }
            if (combined.buf[_bind$2]._1 === cur._1) {
              const _bind$3 = j;
              if (_bind$3 < 0 || _bind$3 >= combined.len) {
                $panic();
              }
              _tmp$4 = _M0IP016_24default__implPB7Compare2gtGsE(combined.buf[_bind$3]._2, cur._2);
            } else {
              _tmp$4 = false;
            }
            _tmp$3 = _tmp$4;
          }
          _tmp$2 = _tmp$3;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          const _bind = j + 1 | 0;
          const _bind$2 = j;
          if (_bind$2 < 0 || _bind$2 >= combined.len) {
            $panic();
          }
          const _bind$3 = combined.buf[_bind$2];
          if (_bind < 0 || _bind >= combined.len) {
            $panic();
          }
          combined.buf[_bind] = _bind$3;
          j = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind = j + 1 | 0;
      if (_bind < 0 || _bind >= combined.len) {
        $panic();
      }
      combined.buf[_bind] = cur;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(combined.len);
  const _p$2 = combined.len;
  const _p$3 = combined.buf;
  let _tmp$2 = 0;
  while (true) {
    const _p$4 = _tmp$2;
    if (_p$4 < _p$2) {
      const _p$5 = _p$3[_p$4];
      const _p$6 = _p$5._3;
      _p.buf[_p$4] = _p$6;
      _tmp$2 = _p$4 + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p$4 = _p;
  return new _M0DTPC14json4Json5Array(_p$4);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing29merge__command__results__maps(held, incoming) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  if (held === undefined) {
  } else {
    const _Some = held;
    const _h = _Some;
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_h);
    while (true) {
      const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$2;
        const _x = _Some$2;
        const _k = _x._0;
        const _v = _x._1;
        if (!_M0FP37xmatrix13protocol__mbt15collab__routing19json__is__undefined(_v)) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _v);
        }
        continue;
      }
    }
  }
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(incoming);
  while (true) {
    const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$2 === undefined) {
      break;
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      if (!_M0FP37xmatrix13protocol__mbt15collab__routing19json__is__undefined(_v)) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _v);
      }
      continue;
    }
  }
  let held_prob;
  if (held === undefined) {
    held_prob = undefined;
  } else {
    const _Some = held;
    const _h = _Some;
    held_prob = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__obj(_h, "problem");
  }
  const inc_prob = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__obj(incoming, "problem");
  if (held_prob === undefined) {
  } else {
    const _Some = held_prob;
    const _hp = _Some;
    if (inc_prob === undefined) {
    } else {
      const _Some$2 = inc_prob;
      const _ip = _Some$2;
      const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(_hp, "count");
      let hc;
      if (_bind$2.$tag === 1) {
        const _Some$3 = _bind$2;
        hc = _Some$3._0;
      } else {
        hc = 0;
      }
      const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(_ip, "count");
      let ic;
      if (_bind$3.$tag === 1) {
        const _Some$3 = _bind$3;
        ic = _Some$3._0;
      } else {
        ic = 0;
      }
      const later = ic >= hc ? _ip : _hp;
      const _bind$4 = [];
      const merged = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
      const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(later);
      while (true) {
        const _bind$5 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
        if (_bind$5 === undefined) {
          break;
        } else {
          const _Some$3 = _bind$5;
          const _x = _Some$3;
          const _k = _x._0;
          const _v = _x._1;
          if (!_M0FP37xmatrix13protocol__mbt15collab__routing19json__is__undefined(_v)) {
            _M0MPB3Map3setGsRPC14json4JsonE(merged, _k, _v);
          }
          continue;
        }
      }
      const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_hp, "retryId");
      let retry_id;
      if (_bind$5 === undefined) {
        retry_id = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_ip, "retryId");
      } else {
        const _Some$3 = _bind$5;
        const _r = _Some$3;
        retry_id = _r.length > 0 ? _r : _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_ip, "retryId");
      }
      if (retry_id === undefined) {
      } else {
        const _Some$3 = retry_id;
        const _r = _Some$3;
        if (_r.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(merged, "retryId", new _M0DTPC14json4Json6String(_r));
        }
      }
      _M0MPB3Map3setGsRPC14json4JsonE(out, "problem", new _M0DTPC14json4Json6Object(merged));
    }
  }
  let held_notes;
  if (held === undefined) {
    held_notes = undefined;
  } else {
    const _Some = held;
    const _h = _Some;
    held_notes = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(_h, "notes");
  }
  const inc_notes = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(incoming, "notes");
  _L: {
    _L$2: {
      if (held_notes === undefined) {
        if (inc_notes === undefined) {
        } else {
          break _L$2;
        }
      } else {
        break _L$2;
      }
      break _L;
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "notes", _M0FP37xmatrix13protocol__mbt15collab__routing25merge__keyed__json__array(held_notes, inc_notes, (o) => {
      const _p = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(o, "id");
      let id;
      if (_p === undefined) {
        id = "";
      } else {
        const _p$2 = _p;
        id = _p$2;
      }
      const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(o, "at");
      let at;
      if (_p$2 === undefined) {
        at = "";
      } else {
        const _p$3 = _p$2;
        at = _p$3;
      }
      return { _0: id, _1: at, _2: id };
    }));
  }
  let held_int;
  if (held === undefined) {
    held_int = undefined;
  } else {
    const _Some = held;
    const _h = _Some;
    held_int = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(_h, "interrupts");
  }
  const inc_int = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(incoming, "interrupts");
  _L$2: {
    _L$3: {
      if (held_int === undefined) {
        if (inc_int === undefined) {
        } else {
          break _L$3;
        }
      } else {
        break _L$3;
      }
      break _L$2;
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "interrupts", _M0FP37xmatrix13protocol__mbt15collab__routing25merge__keyed__json__array(held_int, inc_int, (o) => {
      const _p = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(o, "instanceId");
      let id;
      if (_p === undefined) {
        id = "";
      } else {
        const _p$2 = _p;
        id = _p$2;
      }
      const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(o, "at");
      let at;
      if (_p$2 === undefined) {
        at = "";
      } else {
        const _p$3 = _p$2;
        at = _p$3;
      }
      return { _0: id, _1: at, _2: id };
    }));
  }
  let held_rec;
  if (held === undefined) {
    held_rec = undefined;
  } else {
    const _Some = held;
    const _h = _Some;
    held_rec = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(_h, "connectorReceipts");
  }
  const inc_rec = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(incoming, "connectorReceipts");
  _L$3: {
    _L$4: {
      if (held_rec === undefined) {
        if (inc_rec === undefined) {
        } else {
          break _L$4;
        }
      } else {
        break _L$4;
      }
      break _L$3;
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "connectorReceipts", _M0FP37xmatrix13protocol__mbt15collab__routing25merge__keyed__json__array(held_rec, inc_rec, (o) => {
      const _p = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(o, "id");
      let id;
      if (_p === undefined) {
        id = "";
      } else {
        const _p$2 = _p;
        id = _p$2;
      }
      const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(o, "at");
      let at;
      if (_p$2 === undefined) {
        at = "";
      } else {
        const _p$3 = _p$2;
        at = _p$3;
      }
      return { _0: id, _1: at, _2: id };
    }));
  }
  let held_reu;
  if (held === undefined) {
    held_reu = undefined;
  } else {
    const _Some = held;
    const _h = _Some;
    held_reu = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(_h, "reusedInstances");
  }
  const inc_reu = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(incoming, "reusedInstances");
  _L$4: {
    _L$5: {
      if (held_reu === undefined) {
        if (inc_reu === undefined) {
        } else {
          break _L$5;
        }
      } else {
        break _L$5;
      }
      break _L$4;
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "reusedInstances", _M0FP37xmatrix13protocol__mbt15collab__routing25merge__keyed__json__array(held_reu, inc_reu, (o) => {
      const _p = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(o, "sourceMention");
      let sm;
      if (_p === undefined) {
        sm = "";
      } else {
        const _p$2 = _p;
        sm = _p$2;
      }
      const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(o, "instanceId");
      let id;
      if (_p$2 === undefined) {
        id = "";
      } else {
        const _p$3 = _p$2;
        id = _p$3;
      }
      const _p$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(o, "at");
      let at;
      if (_p$3 === undefined) {
        at = "";
      } else {
        const _p$4 = _p$3;
        at = _p$4;
      }
      return { _0: `${sm}\u0000${id}`, _1: at, _2: id };
    }));
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing39activity__merge__command__results__json(held_json, incoming_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(held_json);
  let held;
  if (_bind === undefined) {
    held = undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    held = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(incoming_json);
  let incoming;
  if (_bind$2 === undefined) {
    const _bind$3 = [];
    incoming = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  } else {
    const _Some = _bind$2;
    const _v = _Some;
    const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$3 === undefined) {
      const _bind$4 = [];
      incoming = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
    } else {
      const _Some$2 = _bind$3;
      incoming = _Some$2;
    }
  }
  const _p = _M0FP37xmatrix13protocol__mbt15collab__routing29merge__command__results__maps(held, incoming);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing31parse__connector__receipt__json(raw, fixes_override) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(raw);
  let entry;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    entry = _Some;
  }
  const _p = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(entry, "id");
  let _tmp;
  if (_p === undefined) {
    _tmp = "";
  } else {
    const _p$2 = _p;
    _tmp = _p$2;
  }
  const id = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp);
  const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(entry, "appId");
  let _tmp$2;
  if (_p$2 === undefined) {
    _tmp$2 = "";
  } else {
    const _p$3 = _p$2;
    _tmp$2 = _p$3;
  }
  const app_id = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$2);
  const _p$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(entry, "appName");
  let _tmp$3;
  if (_p$3 === undefined) {
    _tmp$3 = "";
  } else {
    const _p$4 = _p$3;
    _tmp$3 = _p$4;
  }
  const app_name = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$3);
  const _p$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(entry, "body");
  let body;
  if (_p$4 === undefined) {
    body = "";
  } else {
    const _p$5 = _p$4;
    body = _p$5;
  }
  const _p$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(entry, "at");
  let _tmp$4;
  if (_p$5 === undefined) {
    _tmp$4 = "";
  } else {
    const _p$6 = _p$5;
    _tmp$4 = _p$6;
  }
  const at = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$4);
  if (id.length === 0 || (id.length > 240 || (app_id.length === 0 || (app_id.length > 80 || (app_name.length === 0 || (app_name.length > 160 || (body.length === 0 || at.length === 0))))))) {
    return undefined;
  }
  const _bind$2 = [{ _0: "id", _1: new _M0DTPC14json4Json6String(id) }, { _0: "appId", _1: new _M0DTPC14json4Json6String(app_id) }, { _0: "appName", _1: new _M0DTPC14json4Json6String(app_name) }, { _0: "body", _1: new _M0DTPC14json4Json6String(body) }];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 4), undefined);
  const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(entry, "entries");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _items = _Some;
    const clean_entries = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    let _tmp$5 = 0;
    while (true) {
      const i = _tmp$5;
      if (i < _items.len) {
        if (i < 0 || i >= _items.len) {
          $panic();
        }
        const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_items.buf[i]);
        if (_bind$4 === undefined) {
        } else {
          const _Some$2 = _bind$4;
          const _item = _Some$2;
          const _p$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_item, "subject");
          let subj_raw;
          if (_p$6 === undefined) {
            subj_raw = "";
          } else {
            const _p$7 = _p$6;
            subj_raw = _p$7;
          }
          const subj = subj_raw.length > 240 ? _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(subj_raw, 0, 240) : subj_raw;
          const _p$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_item, "detail");
          let det_raw;
          if (_p$7 === undefined) {
            det_raw = "";
          } else {
            const _p$8 = _p$7;
            det_raw = _p$8;
          }
          const det = det_raw.length > 16000 ? _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(det_raw, 0, 16000) : det_raw;
          const _bind$5 = [{ _0: "subject", _1: new _M0DTPC14json4Json6String(subj) }];
          const e_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 1), undefined);
          const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_item, "status");
          if (_bind$6 === undefined) {
          } else {
            const _Some$3 = _bind$6;
            const _s = _Some$3;
            if (_s === "completed" || (_s === "failed" || (_s === "blocked" || (_s === "denied" || (_s === "queued" || _s === "ignored"))))) {
              _M0MPB3Map3setGsRPC14json4JsonE(e_obj, "status", new _M0DTPC14json4Json6String(_s));
            }
          }
          _M0MPB3Map3setGsRPC14json4JsonE(e_obj, "detail", new _M0DTPC14json4Json6String(det));
          const _p$8 = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(_item, "private"), _M0FP37xmatrix13protocol__mbt15collab__routing31parse__connector__receipt__jsonN6constrS4566);
          _M0MPB3Map3setGsRPC14json4JsonE(e_obj, "private", _p$8 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(clean_entries, new _M0DTPC14json4Json6Object(e_obj));
        }
        _tmp$5 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (clean_entries.len > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "entries", new _M0DTPC14json4Json5Array(clean_entries));
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "at", new _M0DTPC14json4Json6String(at));
  const _p$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(entry, "privateOwnerUserId");
  let _tmp$5;
  if (_p$6 === undefined) {
    _tmp$5 = "";
  } else {
    const _p$7 = _p$6;
    _tmp$5 = _p$7;
  }
  const priv_owner = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$5);
  if (priv_owner.length > 0 && priv_owner.length <= 200) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "privateOwnerUserId", new _M0DTPC14json4Json6String(priv_owner));
  }
  if (fixes_override === undefined) {
  } else {
    const _Some = fixes_override;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      if (_arr.len > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "fixes", new _M0DTPC14json4Json5Array(_arr));
      }
    }
  }
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing38activity__merge__command__result__json(result_json, annotation_id, payload_json, norn_resolution_json, single_fixes_json, list_fixes_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(result_json);
  let held;
  if (_bind === undefined) {
    held = undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    held = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(payload_json);
  let value;
  if (_bind$2 === undefined) {
    const _bind$3 = [];
    value = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  } else {
    const _Some = _bind$2;
    const _v = _Some;
    const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$3 === undefined) {
      const _bind$4 = [];
      value = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
    } else {
      const _Some$2 = _bind$3;
      value = _Some$2;
    }
  }
  const _bind$3 = [];
  const next = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__obj(value, "problem");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _prob = _Some;
    const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(_prob, "count");
    if (_bind$5.$tag === 1) {
      const _Some$2 = _bind$5;
      const _c = _Some$2._0;
      if (_M0FP37xmatrix13protocol__mbt15collab__routing21is__safe__int__double(_c) && _c > 0) {
        const _p = undefined;
        const _bind$6 = [{ _0: "count", _1: new _M0DTPC14json4Json6Number(_c, _p) }];
        const p_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 1), undefined);
        const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(_prob, "references");
        if (_bind$7 === undefined) {
        } else {
          const _Some$3 = _bind$7;
          const _refs = _Some$3;
          const start = _refs.len > 16 ? _refs.len - 16 | 0 : 0;
          const kept = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          let _tmp = start;
          while (true) {
            const i = _tmp;
            if (i < _refs.len) {
              if (i < 0 || i >= _refs.len) {
                $panic();
              }
              const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__str(_refs.buf[i]);
              if (_bind$8 === undefined) {
              } else {
                const _Some$4 = _bind$8;
                const _s = _Some$4;
                if (_s.length <= 200) {
                  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(kept, new _M0DTPC14json4Json6String(_s));
                }
              }
              _tmp = i + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          _M0MPB3Map3setGsRPC14json4JsonE(p_obj, "references", new _M0DTPC14json4Json5Array(kept));
        }
        const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_prob, "retryId");
        if (_bind$8 === undefined) {
        } else {
          const _Some$3 = _bind$8;
          const _r = _Some$3;
          if (_M0FP37xmatrix13protocol__mbt15collab__routing9is__hex64(_r)) {
            _M0MPB3Map3setGsRPC14json4JsonE(p_obj, "retryId", new _M0DTPC14json4Json6String(_r));
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(next, "problem", new _M0DTPC14json4Json6Object(p_obj));
      }
    }
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(value, "controls");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _ctrls = _Some;
    let all_ok = true;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _ctrls.len) {
        if (i < 0 || i >= _ctrls.len) {
          $panic();
        }
        const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_ctrls.buf[i]);
        if (_bind$6 === undefined) {
          all_ok = false;
          break;
        } else {
          const _Some$2 = _bind$6;
          const _item = _Some$2;
          const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_item, "status");
          if (_bind$7 === undefined) {
            all_ok = false;
            break;
          }
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (all_ok) {
      _M0MPB3Map3setGsRPC14json4JsonE(next, "controls", new _M0DTPC14json4Json5Array(_ctrls));
    }
  }
  const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__obj(value, "note");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _note = _Some;
    const at = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_note, "at");
    const text = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_note, "text");
    const cleared = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(_note, "cleared"), _M0FP37xmatrix13protocol__mbt15collab__routing38activity__merge__command__result__jsonN6constrS4602);
    let has_text;
    if (text === undefined) {
      has_text = false;
    } else {
      const _Some$2 = text;
      const _t = _Some$2;
      has_text = _t.length > 0;
    }
    if (annotation_id.length > 0) {
      if (at === undefined) {
      } else {
        const _Some$2 = at;
        const _at_str = _Some$2;
        _L: {
          _L$2: {
            if (has_text) {
              break _L$2;
            } else {
              if (cleared) {
                break _L$2;
              }
            }
            break _L;
          }
          const _tmp = { _0: "id", _1: new _M0DTPC14json4Json6String(annotation_id) };
          let _p;
          if (cleared) {
            _p = "";
          } else {
            if (text === undefined) {
              _p = "";
            } else {
              const _p$2 = text;
              _p = _p$2;
            }
          }
          const _bind$7 = [_tmp, { _0: "text", _1: new _M0DTPC14json4Json6String(_p) }, { _0: "at", _1: new _M0DTPC14json4Json6String(_at_str) }];
          const n_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 3), undefined);
          const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_note, "stopOutcome");
          if (_bind$8 === undefined) {
          } else {
            const _Some$3 = _bind$8;
            const _x = _Some$3;
            switch (_x) {
              case "stopped": {
                const _p$2 = "stopped";
                _M0MPB3Map3setGsRPC14json4JsonE(n_obj, "stopOutcome", new _M0DTPC14json4Json6String(_p$2));
                break;
              }
              case "not_stopped": {
                const _p$3 = "not_stopped";
                _M0MPB3Map3setGsRPC14json4JsonE(n_obj, "stopOutcome", new _M0DTPC14json4Json6String(_p$3));
                break;
              }
            }
          }
          const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(_note, "outcomes");
          if (_bind$9 === undefined) {
          } else {
            const _Some$3 = _bind$9;
            const _raw_outcomes = _Some$3;
            const parsed_outcomes = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
            let _tmp$2 = 0;
            while (true) {
              const i = _tmp$2;
              if (i < _raw_outcomes.len) {
                if (i < 0 || i >= _raw_outcomes.len) {
                  $panic();
                }
                const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_raw_outcomes.buf[i]);
                if (_bind$10 === undefined) {
                } else {
                  const _Some$4 = _bind$10;
                  const _entry = _Some$4;
                  const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_entry, "status");
                  if (_bind$11 === undefined) {
                  } else {
                    const _Some$5 = _bind$11;
                    const _st = _Some$5;
                    if (_st === "interrupted" || (_st === "idle" || (_st === "unsupported" || (_st === "error" || _st === "no_instance")))) {
                      const _bind$12 = [{ _0: "status", _1: new _M0DTPC14json4Json6String(_st) }];
                      const o_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$12, 0, 1), undefined);
                      const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_entry, "instanceId");
                      let _tmp$3;
                      if (_p$2 === undefined) {
                        _tmp$3 = "";
                      } else {
                        const _p$3 = _p$2;
                        _tmp$3 = _p$3;
                      }
                      const iid = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$3);
                      if (iid.length > 0 && iid.length <= 200) {
                        _M0MPB3Map3setGsRPC14json4JsonE(o_obj, "instanceId", new _M0DTPC14json4Json6String(iid));
                      }
                      const _p$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_entry, "mentionTarget");
                      let _tmp$4;
                      if (_p$3 === undefined) {
                        _tmp$4 = "";
                      } else {
                        const _p$4 = _p$3;
                        _tmp$4 = _p$4;
                      }
                      const mt = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$4);
                      if (mt.length > 0 && mt.length <= 200) {
                        _M0MPB3Map3setGsRPC14json4JsonE(o_obj, "mentionTarget", new _M0DTPC14json4Json6String(mt));
                      }
                      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(parsed_outcomes, new _M0DTPC14json4Json6Object(o_obj));
                    }
                  }
                }
                _tmp$2 = i + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (parsed_outcomes.len > 0) {
              _M0MPB3Map3setGsRPC14json4JsonE(n_obj, "outcomes", new _M0DTPC14json4Json5Array(parsed_outcomes));
            }
          }
          const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_note, "runId");
          if (_bind$10 === undefined) {
          } else {
            const _Some$3 = _bind$10;
            const _rid = _Some$3;
            if (_rid.length > 0 && _rid.length <= 200) {
              _M0MPB3Map3setGsRPC14json4JsonE(n_obj, "runId", new _M0DTPC14json4Json6String(_rid));
            }
          }
          const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_note, "code");
          if (_bind$11 === undefined) {
          } else {
            const _Some$3 = _bind$11;
            const _c = _Some$3;
            if (_M0FP37xmatrix13protocol__mbt15collab__routing22is__lower__snake__code(_c, 80)) {
              _M0MPB3Map3setGsRPC14json4JsonE(n_obj, "code", new _M0DTPC14json4Json6String(_c));
            }
          }
          if (norn_resolution_json === undefined) {
          } else {
            const _Some$3 = norn_resolution_json;
            const _nr_raw = _Some$3;
            const _bind$12 = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(_nr_raw);
            if (_bind$12 === undefined) {
            } else {
              const _Some$4 = _bind$12;
              const _nr_val = _Some$4;
              if (!_M0FP37xmatrix13protocol__mbt15collab__routing19json__is__undefined(_nr_val)) {
                _M0MPB3Map3setGsRPC14json4JsonE(n_obj, "nornResolution", _nr_val);
              }
            }
          }
          if (cleared) {
            _M0MPB3Map3setGsRPC14json4JsonE(n_obj, "cleared", _M0DTPC14json4Json4True__);
          }
          const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(n_obj)], 1);
          _M0MPB3Map3setGsRPC14json4JsonE(next, "notes", new _M0DTPC14json4Json5Array(_p$2));
        }
      }
    }
  }
  const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(value, "interrupts");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _raw_ints = _Some;
    const parsed = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _raw_ints.len) {
        _L: {
          if (i < 0 || i >= _raw_ints.len) {
            $panic();
          }
          const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_raw_ints.buf[i]);
          if (_bind$8 === undefined) {
          } else {
            const _Some$2 = _bind$8;
            const _entry = _Some$2;
            const _p = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_entry, "instanceId");
            let _tmp$2;
            if (_p === undefined) {
              _tmp$2 = "";
            } else {
              const _p$2 = _p;
              _tmp$2 = _p$2;
            }
            const iid = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$2);
            const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_entry, "agentName");
            let _tmp$3;
            if (_p$2 === undefined) {
              _tmp$3 = "";
            } else {
              const _p$3 = _p$2;
              _tmp$3 = _p$3;
            }
            const aname = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$3);
            const _p$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_entry, "at");
            let _tmp$4;
            if (_p$3 === undefined) {
              _tmp$4 = "";
            } else {
              const _p$4 = _p$3;
              _tmp$4 = _p$4;
            }
            const at = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$4);
            if (iid.length === 0 || (iid.length > 200 || (aname.length === 0 || (aname.length > 160 || at.length === 0)))) {
              break _L;
            }
            const _bind$9 = [{ _0: "instanceId", _1: new _M0DTPC14json4Json6String(iid) }, { _0: "agentName", _1: new _M0DTPC14json4Json6String(aname) }];
            const o = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 2), undefined);
            const _p$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_entry, "channelInstanceId");
            let _tmp$5;
            if (_p$4 === undefined) {
              _tmp$5 = "";
            } else {
              const _p$5 = _p$4;
              _tmp$5 = _p$5;
            }
            const ord = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$5);
            if (_M0FP37xmatrix13protocol__mbt15collab__routing23is__valid__ordinal__str(ord)) {
              _M0MPB3Map3setGsRPC14json4JsonE(o, "channelInstanceId", new _M0DTPC14json4Json6String(ord));
            }
            _M0MPB3Map3setGsRPC14json4JsonE(o, "at", new _M0DTPC14json4Json6String(at));
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(parsed, new _M0DTPC14json4Json6Object(o));
          }
          break _L;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (parsed.len > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(next, "interrupts", new _M0DTPC14json4Json5Array(parsed));
    }
  }
  const combined_receipts = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let single_fixes;
  if (single_fixes_json === undefined) {
    single_fixes = undefined;
  } else {
    const _Some = single_fixes_json;
    const _s = _Some;
    single_fixes = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(_s);
  }
  const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(value, "connectorReceipt");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _raw_rec = _Some;
    const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing31parse__connector__receipt__json(_raw_rec, single_fixes);
    if (_bind$9 === undefined) {
    } else {
      const _Some$2 = _bind$9;
      const _r = _Some$2;
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(combined_receipts, _r);
    }
  }
  let list_fixes;
  if (list_fixes_json === undefined) {
    list_fixes = undefined;
  } else {
    const _Some = list_fixes_json;
    const _s = _Some;
    _L: {
      _L$2: {
        const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(_s);
        if (_bind$9 === undefined) {
          break _L$2;
        } else {
          const _Some$2 = _bind$9;
          const _x = _Some$2;
          if (_x.$tag === 5) {
            const _Array = _x;
            const _a = _Array._0;
            list_fixes = _a;
          } else {
            break _L$2;
          }
        }
        break _L;
      }
      list_fixes = undefined;
    }
  }
  const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(value, "connectorReceipts");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _raw_list = _Some;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _raw_list.len) {
        let fx;
        if (list_fixes === undefined) {
          fx = undefined;
        } else {
          const _Some$2 = list_fixes;
          const _a = _Some$2;
          if (i < _a.len) {
            if (i < 0 || i >= _a.len) {
              $panic();
            }
            fx = _a.buf[i];
          } else {
            fx = undefined;
          }
        }
        if (i < 0 || i >= _raw_list.len) {
          $panic();
        }
        const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing31parse__connector__receipt__json(_raw_list.buf[i], fx);
        if (_bind$10 === undefined) {
        } else {
          const _Some$2 = _bind$10;
          const _r = _Some$2;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(combined_receipts, _r);
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  if (combined_receipts.len > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(next, "connectorReceipts", new _M0DTPC14json4Json5Array(combined_receipts));
  }
  const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(value, "reusedInstances");
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _raw_reused = _Some;
    const parsed = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _raw_reused.len) {
        _L: {
          if (i < 0 || i >= _raw_reused.len) {
            $panic();
          }
          const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_raw_reused.buf[i]);
          if (_bind$11 === undefined) {
          } else {
            const _Some$2 = _bind$11;
            const _entry = _Some$2;
            const _p = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_entry, "sourceMention");
            let _tmp$2;
            if (_p === undefined) {
              _tmp$2 = "";
            } else {
              const _p$2 = _p;
              _tmp$2 = _p$2;
            }
            const sm = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$2);
            const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_entry, "instanceId");
            let _tmp$3;
            if (_p$2 === undefined) {
              _tmp$3 = "";
            } else {
              const _p$3 = _p$2;
              _tmp$3 = _p$3;
            }
            const iid = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$3);
            const _p$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_entry, "agentName");
            let _tmp$4;
            if (_p$3 === undefined) {
              _tmp$4 = "";
            } else {
              const _p$4 = _p$3;
              _tmp$4 = _p$4;
            }
            const aname = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$4);
            const _p$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_entry, "at");
            let _tmp$5;
            if (_p$4 === undefined) {
              _tmp$5 = "";
            } else {
              const _p$5 = _p$4;
              _tmp$5 = _p$5;
            }
            const at = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$5);
            const _p$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_entry, "mode");
            let mode;
            if (_p$5 === undefined) {
              mode = "";
            } else {
              const _p$6 = _p$5;
              mode = _p$6;
            }
            let _tmp$6;
            if (sm.length === 0) {
              _tmp$6 = true;
            } else {
              let _tmp$7;
              if (sm.length > 400) {
                _tmp$7 = true;
              } else {
                let _tmp$8;
                if (iid.length === 0) {
                  _tmp$8 = true;
                } else {
                  let _tmp$9;
                  if (iid.length > 200) {
                    _tmp$9 = true;
                  } else {
                    let _tmp$10;
                    if (aname.length === 0) {
                      _tmp$10 = true;
                    } else {
                      let _tmp$11;
                      if (aname.length > 160) {
                        _tmp$11 = true;
                      } else {
                        let _tmp$12;
                        if (at.length === 0) {
                          _tmp$12 = true;
                        } else {
                          let _tmp$13;
                          const _p$6 = "live";
                          if (!(mode === _p$6)) {
                            const _p$7 = "resting";
                            _tmp$13 = !(mode === _p$7);
                          } else {
                            _tmp$13 = false;
                          }
                          _tmp$12 = _tmp$13;
                        }
                        _tmp$11 = _tmp$12;
                      }
                      _tmp$10 = _tmp$11;
                    }
                    _tmp$9 = _tmp$10;
                  }
                  _tmp$8 = _tmp$9;
                }
                _tmp$7 = _tmp$8;
              }
              _tmp$6 = _tmp$7;
            }
            if (_tmp$6) {
              break _L;
            }
            const _bind$12 = [{ _0: "sourceMention", _1: new _M0DTPC14json4Json6String(sm) }, { _0: "instanceId", _1: new _M0DTPC14json4Json6String(iid) }, { _0: "agentName", _1: new _M0DTPC14json4Json6String(aname) }];
            const o = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$12, 0, 3), undefined);
            const _p$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_entry, "harness");
            let _tmp$7;
            if (_p$6 === undefined) {
              _tmp$7 = "";
            } else {
              const _p$7 = _p$6;
              _tmp$7 = _p$7;
            }
            const h = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$7);
            if (h.length > 0 && h.length <= 80) {
              _M0MPB3Map3setGsRPC14json4JsonE(o, "harness", new _M0DTPC14json4Json6String(h));
            }
            const _bind$13 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(_entry, "channelInstanceId");
            let ord;
            if (_bind$13 === undefined) {
              ord = "";
            } else {
              const _Some$3 = _bind$13;
              const _x = _Some$3;
              switch (_x.$tag) {
                case 4: {
                  const _String = _x;
                  const _s = _String._0;
                  ord = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_s);
                  break;
                }
                case 3: {
                  const _Number = _x;
                  const _n = _Number._0;
                  ord = _M0FP37xmatrix13protocol__mbt15collab__routing21is__safe__int__double(_n) && _n >= 1 ? _M0MPC13int3Int18to__string_2einner(_M0MPC16double6Double7to__int(_n), 10) : "";
                  break;
                }
                default: {
                  ord = "";
                }
              }
            }
            if (_M0FP37xmatrix13protocol__mbt15collab__routing23is__valid__ordinal__str(ord)) {
              _M0MPB3Map3setGsRPC14json4JsonE(o, "channelInstanceId", new _M0DTPC14json4Json6String(ord));
            }
            _M0MPB3Map3setGsRPC14json4JsonE(o, "mode", new _M0DTPC14json4Json6String(mode));
            _M0MPB3Map3setGsRPC14json4JsonE(o, "at", new _M0DTPC14json4Json6String(at));
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(parsed, new _M0DTPC14json4Json6Object(o));
          }
          break _L;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (parsed.len > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(next, "reusedInstances", new _M0DTPC14json4Json5Array(parsed));
    }
  }
  const _p = _M0FP37xmatrix13protocol__mbt15collab__routing29merge__command__results__maps(held, next);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__option__named(model, names, written) {
  const wanted = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(written));
  if (wanted.length === 0) {
    return false;
  }
  if (_M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(model) === wanted) {
    return true;
  }
  if (names === undefined) {
    return false;
  } else {
    const _Some = names;
    const _list = _Some;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _list.length) {
        if (_M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(i >>> 0 < _list.length ? _list[i] : $oob()) === wanted) {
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
}
function _M0FP37xmatrix13protocol__mbt15collab__routing31routing__model__effort__options(catalog, current_model) {
  if (catalog.length === 0) {
    return [];
  }
  let _tmp;
  if (current_model === undefined) {
    _tmp = "";
  } else {
    const _p = current_model;
    _tmp = _p;
  }
  const current = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp);
  let scoped_idx = -1;
  if (current.length > 0) {
    const wanted = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(current);
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < catalog.length) {
        if (_M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower((i >>> 0 < catalog.length ? catalog[i] : $oob()).model) === wanted) {
          scoped_idx = i;
          break;
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (scoped_idx === -1) {
      let _tmp$3 = 0;
      while (true) {
        const i = _tmp$3;
        if (i < catalog.length) {
          if (_M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__option__named((i >>> 0 < catalog.length ? catalog[i] : $oob()).model, (i >>> 0 < catalog.length ? catalog[i] : $oob()).names, current)) {
            scoped_idx = i;
            break;
          }
          _tmp$3 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  if (scoped_idx === -1) {
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < catalog.length) {
        if ((i >>> 0 < catalog.length ? catalog[i] : $oob()).isDefault) {
          scoped_idx = i;
          break;
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  if (scoped_idx === -1) {
    scoped_idx = 0;
  }
  const _tmp$2 = scoped_idx;
  const scoped = _tmp$2 >>> 0 < catalog.length ? catalog[_tmp$2] : $oob();
  const seen = new _M0TPB5ArrayGsE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < scoped.efforts.length) {
      const _tmp$4 = scoped.efforts;
      const v = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js((i >>> 0 < _tmp$4.length ? _tmp$4[i] : $oob()).value);
      if (v.length > 0) {
        let dup = false;
        let _tmp$5 = 0;
        while (true) {
          const k = _tmp$5;
          if (k < seen.len) {
            if (k < 0 || k >= seen.len) {
              $panic();
            }
            if (seen.buf[k] === v) {
              dup = true;
              break;
            }
            _tmp$5 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (!dup) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(seen, v);
        }
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (seen.len === 0) {
    const _p = scoped.defaultEffort;
    let _tmp$4;
    if (_p === undefined) {
      _tmp$4 = "";
    } else {
      const _p$2 = _p;
      _tmp$4 = _p$2;
    }
    const def = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp$4);
    if (def.length > 0) {
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(seen, def);
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGsE(seen.buf, 0, seen.len));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing18has__ws__or__quote(s) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < s.length) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c === 34 || _M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(c)) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing7has__ws(s) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < s.length) {
      if (_M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__written__name(option, catalog) {
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing18has__ws__or__quote(option.model)) {
    return option.model;
  }
  const _bind = option.names;
  let names;
  if (_bind === undefined) {
    return option.model;
  } else {
    const _Some = _bind;
    names = _Some;
  }
  const own = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < names.length) {
      _L: {
        const name = i >>> 0 < names.length ? names[i] : $oob();
        if (_M0FP37xmatrix13protocol__mbt15collab__routing15index__of__char(name, 34, 0) !== -1) {
          break _L;
        }
        let matches = 0;
        let _tmp$2 = 0;
        while (true) {
          const j = _tmp$2;
          if (j < catalog.length) {
            if (_M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__option__named((j >>> 0 < catalog.length ? catalog[j] : $oob()).model, (j >>> 0 < catalog.length ? catalog[j] : $oob()).names, name)) {
              matches = matches + 1 | 0;
            }
            _tmp$2 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (matches === 1) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(own, name);
        }
        break _L;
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
    if (i < own.len) {
      if (i < 0 || i >= own.len) {
        $panic();
      }
      if (!_M0FP37xmatrix13protocol__mbt15collab__routing7has__ws(own.buf[i])) {
        if (i < 0 || i >= own.len) {
          $panic();
        }
        return own.buf[i];
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (own.len > 0) {
    if (0 >= own.len) {
      $panic();
    }
    return own.buf[0];
  } else {
    return option.model;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing34routing__default__catalog__indices(catalog, parameter_model) {
  let explicit_idx = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < catalog.length) {
      if ((i >>> 0 < catalog.length ? catalog[i] : $oob()).isDefault) {
        explicit_idx = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let param_idx = -1;
  if (parameter_model === undefined) {
  } else {
    const _Some = parameter_model;
    const _pm = _Some;
    if (_pm.length > 0) {
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < catalog.length) {
          if (_M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__option__named((i >>> 0 < catalog.length ? catalog[i] : $oob()).model, (i >>> 0 < catalog.length ? catalog[i] : $oob()).names, _pm)) {
            param_idx = i;
            break;
          }
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  return new _M0TP37xmatrix13protocol__mbt15collab__routing24MbtDefaultCatalogIndices(explicit_idx, param_idx);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing20plain__routing__text(text) {
  if (text === undefined) {
    return "";
  } else {
    const _Some = text;
    const _t = _Some;
    return _t.length > 0 && !_M0FP37xmatrix13protocol__mbt15collab__routing18has__control__char(_t) ? _t : "";
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__options__jsonN10push__nameS4833(_env, cand) {
  const model = _env._1;
  const names_arr = _env._0;
  if (cand === undefined) {
    return;
  } else {
    const _Some = cand;
    const _n = _Some;
    if (_n.length > 0 && !(_n === model)) {
      let dup = false;
      let _tmp = 0;
      while (true) {
        const k = _tmp;
        if (k < names_arr.len) {
          if (k < 0 || k >= names_arr.len) {
            $panic();
          }
          if (names_arr.buf[k] === _n) {
            dup = true;
            break;
          }
          _tmp = k + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (!dup) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(names_arr, _n);
        return;
      } else {
        return;
      }
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__options__json(cleaned_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(cleaned_json);
  let entries;
  if (_bind === undefined) {
    entries = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__arr(_v);
    if (_bind$2 === undefined) {
      entries = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    } else {
      const _Some$2 = _bind$2;
      entries = _Some$2;
    }
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.len) {
      _L: {
        if (i < 0 || i >= entries.len) {
          $panic();
        }
        const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(entries.buf[i]);
        let entry;
        if (_bind$2 === undefined) {
          break _L;
        } else {
          const _Some = _bind$2;
          entry = _Some;
        }
        if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(entry, "hidden"), _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__options__jsonN6constrS4834)) {
          break _L;
        }
        const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(entry, "model");
        let model;
        if (_bind$3 === undefined) {
          break _L;
        } else {
          const _Some = _bind$3;
          model = _Some;
        }
        const names_arr = new _M0TPB5ArrayGsE([], 0);
        const _env = { _0: names_arr, _1: model };
        _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__options__jsonN10push__nameS4833(_env, _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(entry, "id"));
        _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__options__jsonN10push__nameS4833(_env, _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(entry, "displayName"));
        const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(entry, "aliases");
        if (_bind$4 === undefined) {
        } else {
          const _Some = _bind$4;
          const _als = _Some;
          let _tmp$2 = 0;
          while (true) {
            const j = _tmp$2;
            if (j < _als.len) {
              if (j < 0 || j >= _als.len) {
                $panic();
              }
              _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__options__jsonN10push__nameS4833(_env, _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__str(_als.buf[j]));
              _tmp$2 = j + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const efforts_arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const seen_efforts = new _M0TPB5ArrayGsE([], 0);
        const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(entry, "supportedReasoningEfforts");
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _effs = _Some;
          let _tmp$2 = 0;
          while (true) {
            const j = _tmp$2;
            if (j < _effs.len) {
              if (j < 0 || j >= _effs.len) {
                $panic();
              }
              const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_effs.buf[j]);
              if (_bind$6 === undefined) {
              } else {
                const _Some$2 = _bind$6;
                const _e = _Some$2;
                const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_e, "reasoningEffort");
                if (_bind$7 === undefined) {
                } else {
                  const _Some$3 = _bind$7;
                  const _ev = _Some$3;
                  let dup = false;
                  let _tmp$3 = 0;
                  while (true) {
                    const k = _tmp$3;
                    if (k < seen_efforts.len) {
                      if (k < 0 || k >= seen_efforts.len) {
                        $panic();
                      }
                      if (seen_efforts.buf[k] === _ev) {
                        dup = true;
                        break;
                      }
                      _tmp$3 = k + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  if (!dup) {
                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(seen_efforts, _ev);
                    const _tmp$4 = { _0: "value", _1: new _M0DTPC14json4Json6String(_ev) };
                    const _p = _M0FP37xmatrix13protocol__mbt15collab__routing20plain__routing__text(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_e, "description"));
                    const _bind$8 = [_tmp$4, { _0: "description", _1: new _M0DTPC14json4Json6String(_p) }];
                    const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 2), undefined);
                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(efforts_arr, new _M0DTPC14json4Json6Object(_p$2));
                  }
                }
              }
              _tmp$2 = j + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const _tmp$2 = { _0: "model", _1: new _M0DTPC14json4Json6String(model) };
        const _p = _M0FP37xmatrix13protocol__mbt15collab__routing20plain__routing__text(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(entry, "description"));
        const _bind$6 = [_tmp$2, { _0: "description", _1: new _M0DTPC14json4Json6String(_p) }, { _0: "efforts", _1: new _M0DTPC14json4Json5Array(efforts_arr) }];
        const m_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 3), undefined);
        const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(entry, "defaultReasoningEffort");
        if (_bind$7 === undefined) {
        } else {
          const _Some = _bind$7;
          const _de = _Some;
          if (_de.length > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(m_obj, "defaultEffort", new _M0DTPC14json4Json6String(_de));
          }
        }
        if (names_arr.len > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(m_obj, "names", _M0FP37xmatrix13protocol__mbt15collab__routing16json__str__array(names_arr));
        }
        if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(entry, "isDefault"), _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__options__jsonN6constrS4835)) {
          _M0MPB3Map3setGsRPC14json4JsonE(m_obj, "isDefault", _M0DTPC14json4Json4True__);
        }
        const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(entry, "quotaScopes");
        if (_bind$8 === undefined) {
        } else {
          const _Some = _bind$8;
          const _qs = _Some;
          if (_qs.len > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(m_obj, "quotaScopes", new _M0DTPC14json4Json5Array(_qs));
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(out, new _M0DTPC14json4Json6Object(m_obj));
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing37routing__host__observed__requirements(required) {
  const kept = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < required.length) {
      if ((i >>> 0 < required.length ? required[i] : $oob()) === "github") {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(kept, i >>> 0 < required.length ? required[i] : $oob());
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt15collab__routing22dedup__sorted__strings(kept);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing27is__valid__host__capability(s) {
  const len = s.length;
  let _tmp;
  if (len === 0) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (len > 32) {
      _tmp$2 = true;
    } else {
      const _p = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
      _tmp$2 = !(_p >= 97 && _p <= 122);
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return false;
  }
  let _tmp$2 = 1;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(c >= 97 && c <= 122 || (c >= 48 && c <= 57 || c === 45))) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__obj(row, now, has_network) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "observedAt");
  let obs_str;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    obs_str = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(obs_str);
  let observed;
  if (_bind$2.$tag === 1) {
    const _Some = _bind$2;
    observed = _Some._0;
  } else {
    return undefined;
  }
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(now) || observed > now) {
    return undefined;
  }
  const _p = _M0FP37xmatrix13protocol__mbt15collab__routing15format__iso__ms(observed);
  const _bind$3 = [{ _0: "observedAt", _1: new _M0DTPC14json4Json6String(_p) }];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 1), undefined);
  let field_count = has_network ? 1 : 0;
  const int_keys = [_M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4903, _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4904, _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4905, _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4906, _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4907, _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4908, _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4909];
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < int_keys.length) {
      const _bind$4 = i >>> 0 < int_keys.length ? int_keys[i] : $oob();
      const _k = _bind$4._0;
      const _min_v = _bind$4._1;
      const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(row, _k);
      if (_bind$5.$tag === 1) {
        const _Some = _bind$5;
        const _n = _Some._0;
        if (_M0FP37xmatrix13protocol__mbt15collab__routing21is__safe__int__double(_n) && _n >= _min_v) {
          const _p$2 = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(out, _k, new _M0DTPC14json4Json6Number(_n, _p$2));
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(row, "cpuUsagePercent");
  if (_bind$4.$tag === 1) {
    const _Some = _bind$4;
    const _n = _Some._0;
    if (_M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(_n) && (_n >= 0 && _n <= 100)) {
      const _p$2 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "cpuUsagePercent", new _M0DTPC14json4Json6Number(_n, _p$2));
    }
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(row, "loadAverage");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _load = _Some;
    if (_load.len === 3) {
      if (0 >= _load.len) {
        $panic();
      }
      const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__num(_load.buf[0]);
      if (1 >= _load.len) {
        $panic();
      }
      const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__num(_load.buf[1]);
      if (2 >= _load.len) {
        $panic();
      }
      const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__num(_load.buf[2]);
      if (_bind$6.$tag === 1) {
        const _Some$2 = _bind$6;
        const _a = _Some$2._0;
        if (_bind$7.$tag === 1) {
          const _Some$3 = _bind$7;
          const _b = _Some$3._0;
          if (_bind$8.$tag === 1) {
            const _Some$4 = _bind$8;
            const _c = _Some$4._0;
            if (_M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(_a) && (_a >= 0 && (_a <= 1000000 && (_M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(_b) && (_b >= 0 && (_b <= 1000000 && (_M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(_c) && (_c >= 0 && _c <= 1000000)))))))) {
              const _p$2 = undefined;
              const _tmp$2 = new _M0DTPC14json4Json6Number(_a, _p$2);
              const _p$3 = undefined;
              const _tmp$3 = new _M0DTPC14json4Json6Number(_b, _p$3);
              const _p$4 = undefined;
              const _p$5 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$2, _tmp$3, new _M0DTPC14json4Json6Number(_c, _p$4)], 3);
              _M0MPB3Map3setGsRPC14json4JsonE(out, "loadAverage", new _M0DTPC14json4Json5Array(_p$5));
            }
          }
        }
      }
    }
  }
  const pairs = [_M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4910, _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4911, _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN5tupleS4912];
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < pairs.length) {
      const _bind$6 = i >>> 0 < pairs.length ? pairs[i] : $oob();
      const _free_k = _bind$6._0;
      const _tot_k = _bind$6._1;
      const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(out, _free_k);
      const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(out, _tot_k);
      if (_bind$7.$tag === 1) {
        const _Some = _bind$7;
        const _f = _Some._0;
        if (_bind$8.$tag === 1) {
          const _Some$2 = _bind$8;
          const _t = _Some$2._0;
          if (_f > _t) {
            _M0MPB3Map6removeGsRPC14json4JsonE(out, _free_k);
          }
        }
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(row, "hostCapabilities");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _raw_caps = _Some;
    if (_raw_caps.len <= 16) {
      const caps = new _M0TPB5ArrayGsE([], 0);
      let ok = true;
      let _tmp$3 = 0;
      while (true) {
        const i = _tmp$3;
        if (i < _raw_caps.len) {
          if (i < 0 || i >= _raw_caps.len) {
            $panic();
          }
          const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__str(_raw_caps.buf[i]);
          if (_bind$7 === undefined) {
            ok = false;
            break;
          } else {
            const _Some$2 = _bind$7;
            const _s = _Some$2;
            if (_M0FP37xmatrix13protocol__mbt15collab__routing27is__valid__host__capability(_s)) {
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(caps, _s);
            } else {
              ok = false;
              break;
            }
          }
          _tmp$3 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (ok) {
        const deduped = _M0FP37xmatrix13protocol__mbt15collab__routing22dedup__sorted__strings(caps);
        const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        let _tmp$4 = 0;
        while (true) {
          const i = _tmp$4;
          if (i < deduped.length) {
            const _p$2 = i >>> 0 < deduped.length ? deduped[i] : $oob();
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(arr, new _M0DTPC14json4Json6String(_p$2));
            _tmp$4 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(out, "hostCapabilities", new _M0DTPC14json4Json5Array(arr));
      }
    }
  }
  if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "formFactor"), _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__objN6constrS4913)) {
    const _p$2 = "laptop";
    _M0MPB3Map3setGsRPC14json4JsonE(out, "formFactor", new _M0DTPC14json4Json6String(_p$2));
  }
  field_count = field_count + (out.size - 1 | 0) | 0;
  return field_count > 0 ? out : undefined;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing40routing__parse__machine__resources__json(value_json, now, has_network) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(value_json);
  let row;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$2 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$2;
      row = _Some$2;
    }
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__obj(row, now, has_network);
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    const _m = _Some;
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_m), false, 0, undefined);
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing23routing__bounded__label(value) {
  const replaced = _M0FP37xmatrix13protocol__mbt15collab__routing23replace__control__chars(value, " ");
  const len = replaced.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let in_ws = true;
  let written = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < replaced.length ? replaced.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix13protocol__mbt15collab__routing10is__js__ws(c)) {
        if (!in_ws) {
          in_ws = true;
        }
      } else {
        if (in_ws && written > 0) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
          written = written + 1 | 0;
        }
        in_ws = false;
        const _p = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(replaced, i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
        written = written + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const text = buf.val;
  return text.length === 0 ? undefined : text.length > 80 ? _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(text, 0, 80) : text;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing23routing__harness__label(harness, known) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < known.length) {
      if ((i >>> 0 < known.length ? known[i] : $oob()).key === harness) {
        return (i >>> 0 < known.length ? known[i] : $oob()).label;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const len = harness.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let in_sep = false;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < harness.length ? harness.charCodeAt(i) : $oob();
      if (c === 95 || c === 45) {
        if (!in_sep) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
          in_sep = true;
        }
      } else {
        in_sep = false;
        const _p = _M0FP37xmatrix13protocol__mbt15collab__routing10slice__str(harness, i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing21exclusion__label__for(reason) {
  return reason === "machine_unreachable" ? "machine daemon unreachable" : reason === "disabled" ? "turned off" : reason === "wrong_space" ? "different space" : reason === "model_unsupported" ? "model not declared" : reason === "harness_mismatch" ? "different harness" : reason === "machine_mismatch" ? "different machine" : reason === "effort_unsupported" ? "effort not supported" : reason === "unattended_unavailable" ? "needs someone present" : reason === "availability_window" ? "outside its available hours" : reason === "capability_unavailable" ? "missing a required capability" : reason === "execution_unsupported" ? "harness cannot be started" : reason;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing20is__valid__exclusion(reason) {
  return reason === "disabled" || (reason === "wrong_space" || (reason === "model_unsupported" || (reason === "harness_mismatch" || (reason === "machine_mismatch" || (reason === "effort_unsupported" || (reason === "machine_unreachable" || (reason === "unattended_unavailable" || (reason === "availability_window" || (reason === "capability_unavailable" || reason === "execution_unsupported")))))))));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing24routing__exclusion__text(reasons) {
  const parts = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < reasons.length) {
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(parts, _M0FP37xmatrix13protocol__mbt15collab__routing21exclusion__label__for(i >>> 0 < reasons.length ? reasons[i] : $oob()));
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt15collab__routing13join__strings(parts, ", ");
}
function _M0FP37xmatrix13protocol__mbt15collab__routing25routing__choice__identity(label, harness, machine_label, machine_id, owner_label, known_harnesses) {
  const h = _M0FP37xmatrix13protocol__mbt15collab__routing23routing__harness__label(harness, known_harnesses);
  let lbl;
  if (label === undefined) {
    lbl = "";
  } else {
    const _p = label;
    lbl = _p;
  }
  const name = lbl.length > 0 ? `${lbl} · ${h}` : h;
  let ml;
  if (machine_label === undefined) {
    ml = "";
  } else {
    const _p = machine_label;
    ml = _p;
  }
  const machine = ml.length > 0 ? ml : machine_id;
  let ol;
  if (owner_label === undefined) {
    ol = "";
  } else {
    const _p = owner_label;
    ol = _p;
  }
  const owner = ol.length > 0 && !(ol === lbl) ? ol : "";
  const parts = new _M0TPB5ArrayGsE([], 0);
  if (name.length > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(parts, name);
  }
  if (machine.length > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(parts, machine);
  }
  if (owner.length > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(parts, owner);
  }
  return _M0FP37xmatrix13protocol__mbt15collab__routing13join__strings(parts, " · ");
}
function _M0FP37xmatrix13protocol__mbt15collab__routing20routing__quota__text(has_remaining, remaining, quota_assumed) {
  return !has_remaining || quota_assumed ? "Quota unknown" : `${String(remaining)}% left`;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entries() {
  return [_M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5031, _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5032, _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5033, _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5034, _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5035, _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5036, _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5037, _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5038, _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5039, _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5040, _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entriesN6recordS5041];
}
function _M0FP37xmatrix13protocol__mbt15collab__routing30routing__lookup__failure__text(code) {
  const entries = _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entries();
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.length) {
      if ((i >>> 0 < entries.length ? entries[i] : $oob()).code === code) {
        return (i >>> 0 < entries.length ? entries[i] : $oob()).text;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing22routing__failure__text(code) {
  if (code === undefined) {
    return "Cause: not recorded.";
  } else {
    const _Some = code;
    const _c = _Some;
    if (_c.length === 0) {
      return "Cause: not recorded.";
    } else {
      const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing30routing__lookup__failure__text(_c);
      if (_bind === undefined) {
        return "Cause: The environment selection service returned an unexpected error.";
      } else {
        const _Some$2 = _bind;
        const _msg = _Some$2;
        return `Cause: ${_msg}`;
      }
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing40routing__is__valid__failure__code__shape(value) {
  return _M0FP37xmatrix13protocol__mbt15collab__routing27is__lower__underscore__only(value, 64);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing29routing__decision__copy__json(source, rows_json, failure_code, known_harnesses) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(rows_json);
  let raw_rows;
  if (_bind === undefined) {
    raw_rows = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__arr(_v);
    if (_bind$2 === undefined) {
      raw_rows = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    } else {
      const _Some$2 = _bind$2;
      raw_rows = _Some$2;
    }
  }
  const visible = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < raw_rows.len) {
      if (i < 0 || i >= raw_rows.len) {
        $panic();
      }
      const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(raw_rows.buf[i]);
      if (_bind$2 === undefined) {
      } else {
        const _Some = _bind$2;
        const _r = _Some;
        let hidden = false;
        const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(_r, "excluded");
        if (_bind$3 === undefined) {
        } else {
          const _Some$2 = _bind$3;
          const _ex = _Some$2;
          let _tmp$2 = 0;
          while (true) {
            const j = _tmp$2;
            if (j < _ex.len) {
              _L: {
                _L$2: {
                  if (j < 0 || j >= _ex.len) {
                    $panic();
                  }
                  const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__str(_ex.buf[j]);
                  if (_bind$4 === undefined) {
                  } else {
                    const _Some$3 = _bind$4;
                    const _x = _Some$3;
                    switch (_x) {
                      case "machine_mismatch": {
                        break _L$2;
                      }
                      case "harness_mismatch": {
                        break _L$2;
                      }
                    }
                  }
                  break _L;
                }
                hidden = true;
                break;
              }
              _tmp$2 = j + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        if (!hidden) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(visible, _r);
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const rule = source === "jev" ? "xMatrix chose what suits the work; the matching environment with the most measured headroom runs it. Process startup is confirmed separately in the timeline. Only environments matching the explicit identity constraints are shown." : "This snapshot records candidates and constraint checks. Selection and process startup are recorded separately. Only environments matching the explicit identity constraints are shown.";
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < visible.len) {
      if (i < 0 || i >= visible.len) {
        $panic();
      }
      const sel = visible.buf[i];
      if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(sel, "selected"), _M0FP37xmatrix13protocol__mbt15collab__routing29routing__decision__copy__jsonN6constrS5053)) {
        const rem = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(sel, "remainingQuota");
        const assumed = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(sel, "quotaAssumed"), _M0FP37xmatrix13protocol__mbt15collab__routing29routing__decision__copy__jsonN6constrS5054);
        let quota;
        if (rem.$tag === 1) {
          const _Some = rem;
          const _q = _Some._0;
          quota = !assumed ? `${String(_q)}% of its provider quota was left.` : "Provider quota was not measured.";
        } else {
          quota = "Provider quota was not measured.";
        }
        const _tmp$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(sel, "label");
        const _p = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(sel, "harness");
        let _tmp$4;
        if (_p === undefined) {
          _tmp$4 = "";
        } else {
          const _p$2 = _p;
          _tmp$4 = _p$2;
        }
        const _tmp$5 = _tmp$4;
        const _tmp$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(sel, "machineLabel");
        const _p$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(sel, "machineId");
        let _tmp$7;
        if (_p$2 === undefined) {
          _tmp$7 = "";
        } else {
          const _p$3 = _p$2;
          _tmp$7 = _p$3;
        }
        const who = _M0FP37xmatrix13protocol__mbt15collab__routing25routing__choice__identity(_tmp$3, _tmp$5, _tmp$6, _tmp$7, _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(sel, "ownerLabel"), known_harnesses);
        const verdict = source === "jev" ? `xMatrix chose ${who}. ${quota}` : `Recorded selection: ${who}. ${quota}`;
        return new _M0TP37xmatrix13protocol__mbt15collab__routing22MbtRoutingDecisionCopy(verdict, rule);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const n = visible.len;
  const checked = `${_M0MPC13int3Int18to__string_2einner(n, 10)} environment${n === 1 ? " was" : "s were"} checked.`;
  const verdict = source === "jev-unavailable" ? `The environment selection service failed. No Agent was started. ${_M0FP37xmatrix13protocol__mbt15collab__routing22routing__failure__text(failure_code)} ${checked}` : source === "jev-abstained" ? `xMatrix did not return a usable choice. No Agent was started. ${checked}` : `No eligible environment matched this summon. No Agent was started. ${checked}`;
  return new _M0TP37xmatrix13protocol__mbt15collab__routing22MbtRoutingDecisionCopy(verdict, rule);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing18clean__machine__id(raw) {
  const cleaned = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_M0FP37xmatrix13protocol__mbt15collab__routing23replace__control__chars(raw, ""));
  return cleaned.length === 0 || cleaned.length > 300 ? undefined : cleaned;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing13presented__ts(row, key) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, key);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _s = _Some;
    _L: {
      if (_s.length <= 40) {
        const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(_s);
        if (_bind$2.$tag === 1) {
          return _s;
        } else {
          break _L;
        }
      } else {
        break _L;
      }
    }
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing41routing__parse__presented__decision__json(value_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(value_json);
  let evidence;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$2 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$2;
      evidence = _Some$2;
    }
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(evidence, "source");
  let source;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    const _s = _Some;
    if (_s === "deterministic" || (_s === "jev" || (_s === "jev-abstained" || _s === "jev-unavailable"))) {
      source = _s;
    } else {
      return undefined;
    }
  }
  const evaluated_at = _M0FP37xmatrix13protocol__mbt15collab__routing13presented__ts(evidence, "evaluatedAt");
  let eval_ms;
  if (evaluated_at === undefined) {
    eval_ms = _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = evaluated_at;
    const _s = _Some;
    eval_ms = _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(_s);
  }
  const _bind$3 = [{ _0: "source", _1: new _M0DTPC14json4Json6String(source) }];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 1), undefined);
  if (evaluated_at === undefined) {
  } else {
    const _Some = evaluated_at;
    const _ts = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "evaluatedAt", new _M0DTPC14json4Json6String(_ts));
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(evidence, "candidateCount");
  if (_bind$4.$tag === 1) {
    const _Some = _bind$4;
    const _n = _Some._0;
    if (_M0FP37xmatrix13protocol__mbt15collab__routing21is__safe__int__double(_n) && (_n >= 0 && _n <= 100)) {
      const _p = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "candidateCount", new _M0DTPC14json4Json6Number(_n, _p));
    }
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(evidence, "fallbackReason");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    switch (_x) {
      case "jev-abstained": {
        const _p = "jev-abstained";
        _M0MPB3Map3setGsRPC14json4JsonE(out, "fallbackReason", new _M0DTPC14json4Json6String(_p));
        break;
      }
      case "jev-unavailable": {
        const _p$2 = "jev-unavailable";
        _M0MPB3Map3setGsRPC14json4JsonE(out, "fallbackReason", new _M0DTPC14json4Json6String(_p$2));
        break;
      }
    }
  }
  const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(evidence, "failureCode");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _fc = _Some;
    if (_M0FP37xmatrix13protocol__mbt15collab__routing40routing__is__valid__failure__code__shape(_fc)) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "failureCode", new _M0DTPC14json4Json6String(_fc));
    }
  }
  const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__obj(evidence, "machine");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _m = _Some;
    const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_m, "id");
    if (_bind$8 === undefined) {
    } else {
      const _Some$2 = _bind$8;
      const _raw_id = _Some$2;
      const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing18clean__machine__id(_raw_id);
      if (_bind$9 === undefined) {
      } else {
        const _Some$3 = _bind$9;
        const _id = _Some$3;
        const _bind$10 = [{ _0: "id", _1: new _M0DTPC14json4Json6String(_id) }];
        const m_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 1), undefined);
        const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_m, "name");
        if (_bind$11 === undefined) {
        } else {
          const _Some$4 = _bind$11;
          const _raw_name = _Some$4;
          const _bind$12 = _M0FP37xmatrix13protocol__mbt15collab__routing23routing__bounded__label(_raw_name);
          if (_bind$12 === undefined) {
          } else {
            const _Some$5 = _bind$12;
            const _n = _Some$5;
            _M0MPB3Map3setGsRPC14json4JsonE(m_obj, "name", new _M0DTPC14json4Json6String(_n));
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(out, "machine", new _M0DTPC14json4Json6Object(m_obj));
      }
    }
  }
  const clean_rows = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(evidence, "rows");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _raw_rows = _Some;
    const limit = _raw_rows.len < 100 ? _raw_rows.len : 100;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < limit) {
        _L: {
          if (i < 0 || i >= _raw_rows.len) {
            $panic();
          }
          const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_raw_rows.buf[i]);
          let row;
          if (_bind$9 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$9;
            row = _Some$2;
          }
          const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "harness");
          let harness;
          if (_bind$10 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$10;
            const _h = _Some$2;
            const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing23routing__bounded__label(_h);
            if (_bind$11 === undefined) {
              break _L;
            } else {
              const _Some$3 = _bind$11;
              harness = _Some$3;
            }
          }
          const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "machineId");
          let machine_id;
          if (_bind$11 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$11;
            const _mid = _Some$2;
            const _bind$12 = _M0FP37xmatrix13protocol__mbt15collab__routing18clean__machine__id(_mid);
            if (_bind$12 === undefined) {
              break _L;
            } else {
              const _Some$3 = _bind$12;
              machine_id = _Some$3;
            }
          }
          let active_runs;
          _L$2: {
            _L$3: {
              const _bind$12 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "activeRuns");
              if (_bind$12 === undefined) {
                break _L$3;
              } else {
                const _Some$2 = _bind$12;
                const _x = _Some$2;
                switch (_x.$tag) {
                  case 3: {
                    const _Number = _x;
                    const _n = _Number._0;
                    if (_M0FP37xmatrix13protocol__mbt15collab__routing21is__safe__int__double(_n) && _n >= 0) {
                      active_runs = _n;
                    } else {
                      break _L;
                    }
                    break;
                  }
                  case 4: {
                    const _String = _x;
                    const _s = _String._0;
                    const trimmed = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_s);
                    if (trimmed.length === 0) {
                      active_runs = 0;
                    } else {
                      const parsed = _M0FP37xmatrix13protocol__mbt15collab__routing28parse__positive__int__digits(trimmed, 15);
                      if (parsed > 0) {
                        active_runs = parsed + 0;
                      } else {
                        if (trimmed === "0") {
                          active_runs = 0;
                        } else {
                          break _L;
                        }
                      }
                    }
                    break;
                  }
                  case 2: {
                    active_runs = 0;
                    break;
                  }
                  case 1: {
                    active_runs = 1;
                    break;
                  }
                  case 0: {
                    active_runs = 0;
                    break;
                  }
                  default: {
                    break _L$3;
                  }
                }
              }
              break _L$2;
            }
            break _L;
          }
          const _tmp$2 = { _0: "harness", _1: new _M0DTPC14json4Json6String(harness) };
          const _tmp$3 = { _0: "machineId", _1: new _M0DTPC14json4Json6String(machine_id) };
          const _p = undefined;
          const _tmp$4 = { _0: "activeRuns", _1: new _M0DTPC14json4Json6Number(active_runs, _p) };
          const _p$2 = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(row, "selected"), _M0FP37xmatrix13protocol__mbt15collab__routing41routing__parse__presented__decision__jsonN6constrS5104);
          const _bind$12 = [_tmp$2, _tmp$3, _tmp$4, { _0: "selected", _1: _p$2 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__ }];
          const r_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$12, 0, 4), undefined);
          const _bind$13 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "label");
          if (_bind$13 === undefined) {
          } else {
            const _Some$2 = _bind$13;
            const _v = _Some$2;
            const _bind$14 = _M0FP37xmatrix13protocol__mbt15collab__routing23routing__bounded__label(_v);
            if (_bind$14 === undefined) {
            } else {
              const _Some$3 = _bind$14;
              const _l = _Some$3;
              _M0MPB3Map3setGsRPC14json4JsonE(r_obj, "label", new _M0DTPC14json4Json6String(_l));
            }
          }
          const _bind$14 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "machineLabel");
          if (_bind$14 === undefined) {
          } else {
            const _Some$2 = _bind$14;
            const _v = _Some$2;
            const _bind$15 = _M0FP37xmatrix13protocol__mbt15collab__routing23routing__bounded__label(_v);
            if (_bind$15 === undefined) {
            } else {
              const _Some$3 = _bind$15;
              const _l = _Some$3;
              _M0MPB3Map3setGsRPC14json4JsonE(r_obj, "machineLabel", new _M0DTPC14json4Json6String(_l));
            }
          }
          const _bind$15 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "ownerLabel");
          if (_bind$15 === undefined) {
          } else {
            const _Some$2 = _bind$15;
            const _v = _Some$2;
            const _bind$16 = _M0FP37xmatrix13protocol__mbt15collab__routing23routing__bounded__label(_v);
            if (_bind$16 === undefined) {
            } else {
              const _Some$3 = _bind$16;
              const _l = _Some$3;
              _M0MPB3Map3setGsRPC14json4JsonE(r_obj, "ownerLabel", new _M0DTPC14json4Json6String(_l));
            }
          }
          let rem_is_100 = false;
          const _bind$16 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(row, "remainingQuota");
          if (_bind$16.$tag === 1) {
            const _Some$2 = _bind$16;
            const _q = _Some$2._0;
            if (_M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(_q) && (_q >= 0 && _q <= 100)) {
              const _p$3 = undefined;
              _M0MPB3Map3setGsRPC14json4JsonE(r_obj, "remainingQuota", new _M0DTPC14json4Json6Number(_q, _p$3));
              if (_q === 100) {
                rem_is_100 = true;
              }
            }
          }
          if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(row, "quotaAssumed"), _M0FP37xmatrix13protocol__mbt15collab__routing41routing__parse__presented__decision__jsonN6constrS5105) && rem_is_100) {
            _M0MPB3Map3setGsRPC14json4JsonE(r_obj, "quotaAssumed", _M0DTPC14json4Json4True__);
          }
          const _bind$17 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(row, "machineActiveRuns");
          if (_bind$17.$tag === 1) {
            const _Some$2 = _bind$17;
            const _n = _Some$2._0;
            if (_M0FP37xmatrix13protocol__mbt15collab__routing21is__safe__int__double(_n) && _n >= 0) {
              const _p$3 = undefined;
              _M0MPB3Map3setGsRPC14json4JsonE(r_obj, "machineActiveRuns", new _M0DTPC14json4Json6Number(_n, _p$3));
            }
          }
          if (eval_ms.$tag === 1) {
            const _Some$2 = eval_ms;
            const _ems = _Some$2._0;
            const _bind$18 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__obj(row, "machineResources");
            if (_bind$18 === undefined) {
            } else {
              const _Some$3 = _bind$18;
              const _mr = _Some$3;
              const _bind$19 = _M0FP37xmatrix13protocol__mbt15collab__routing33normalize__machine__resource__obj(_mr, _ems, false);
              if (_bind$19 === undefined) {
              } else {
                const _Some$4 = _bind$19;
                const _norm_mr = _Some$4;
                _M0MPB3Map3setGsRPC14json4JsonE(r_obj, "machineResources", new _M0DTPC14json4Json6Object(_norm_mr));
              }
            }
            const _bind$19 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "lastSpawnFailureAt");
            if (_bind$19 === undefined) {
            } else {
              const _Some$3 = _bind$19;
              const _lsf = _Some$3;
              const _bind$20 = _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(_lsf);
              if (_bind$20.$tag === 1) {
                const _Some$4 = _bind$20;
                const _lms = _Some$4._0;
                if (_lms <= _ems) {
                  const _p$3 = _M0FP37xmatrix13protocol__mbt15collab__routing15format__iso__ms(_lms);
                  _M0MPB3Map3setGsRPC14json4JsonE(r_obj, "lastSpawnFailureAt", new _M0DTPC14json4Json6String(_p$3));
                }
              }
            }
          }
          const _bind$18 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__obj(row, "quotaObservation");
          if (_bind$18 === undefined) {
          } else {
            const _Some$2 = _bind$18;
            const _obs = _Some$2;
            const _bind$19 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_obs, "status");
            if (_bind$19 === undefined) {
            } else {
              const _Some$3 = _bind$19;
              const _st = _Some$3;
              if (_st === "fresh" || (_st === "stale" || _st === "unknown")) {
                const _bind$20 = [{ _0: "status", _1: new _M0DTPC14json4Json6String(_st) }];
                const qo = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$20, 0, 1), undefined);
                const _bind$21 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_obs, "source");
                if (_bind$21 === undefined) {
                } else {
                  const _Some$4 = _bind$21;
                  const _src = _Some$4;
                  if (_src === "daemon" || (_src === "provider" || _src === "launch-authority")) {
                    _M0MPB3Map3setGsRPC14json4JsonE(qo, "source", new _M0DTPC14json4Json6String(_src));
                  }
                }
                const _bind$22 = _M0FP37xmatrix13protocol__mbt15collab__routing13presented__ts(_obs, "observedAt");
                if (_bind$22 === undefined) {
                } else {
                  const _Some$4 = _bind$22;
                  const _ts = _Some$4;
                  _M0MPB3Map3setGsRPC14json4JsonE(qo, "observedAt", new _M0DTPC14json4Json6String(_ts));
                }
                const _bind$23 = _M0FP37xmatrix13protocol__mbt15collab__routing13presented__ts(_obs, "expiresAt");
                if (_bind$23 === undefined) {
                } else {
                  const _Some$4 = _bind$23;
                  const _ts = _Some$4;
                  _M0MPB3Map3setGsRPC14json4JsonE(qo, "expiresAt", new _M0DTPC14json4Json6String(_ts));
                }
                _M0MPB3Map3setGsRPC14json4JsonE(r_obj, "quotaObservation", new _M0DTPC14json4Json6Object(qo));
              }
            }
          }
          const _bind$19 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(row, "excluded");
          if (_bind$19 === undefined) {
          } else {
            const _Some$2 = _bind$19;
            const _ex = _Some$2;
            const kept = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
            let _tmp$5 = 0;
            while (true) {
              const j = _tmp$5;
              if (j < _ex.len) {
                if (j < 0 || j >= _ex.len) {
                  $panic();
                }
                const _bind$20 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__str(_ex.buf[j]);
                if (_bind$20 === undefined) {
                } else {
                  const _Some$3 = _bind$20;
                  const _reason = _Some$3;
                  if (_M0FP37xmatrix13protocol__mbt15collab__routing20is__valid__exclusion(_reason)) {
                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(kept, new _M0DTPC14json4Json6String(_reason));
                  }
                }
                _tmp$5 = j + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (kept.len > 0) {
              _M0MPB3Map3setGsRPC14json4JsonE(r_obj, "excluded", new _M0DTPC14json4Json5Array(kept));
            }
          }
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(clean_rows, new _M0DTPC14json4Json6Object(r_obj));
          break _L;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "rows", new _M0DTPC14json4Json5Array(clean_rows));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt15collab__routing26is__valid__capability__key(s) {
  const len = s.length;
  if (len === 0 || len > 80) {
    return false;
  }
  const first = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (!(first >= 97 && first <= 122 || first >= 48 && first <= 57)) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(c >= 97 && c <= 122 || (c >= 48 && c <= 57 || (c === 46 || (c === 95 || (c === 58 || c === 45)))))) {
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
function _M0FP37xmatrix13protocol__mbt15collab__routing22bounded__routing__text(value, maximum) {
  const trimmed = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(value);
  return trimmed.length === 0 || value.length > maximum ? undefined : trimmed;
}
function _M0FP37xmatrix13protocol__mbt15collab__routing22validate__utc__ts__str(value) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing22bounded__routing__text(value, 40);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _t = _Some;
    _L: {
      if (_M0FP37xmatrix13protocol__mbt15collab__routing25is__utc__timestamp__shape(_t)) {
        const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(_t);
        if (_bind$2.$tag === 1) {
          return _t;
        } else {
          break _L;
        }
      } else {
        break _L;
      }
    }
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err(msg) {
  return new _M0TP37xmatrix13protocol__mbt15collab__routing23MbtJsonValidationResult(false, msg, "");
}
function _M0FP37xmatrix13protocol__mbt15collab__routing33routing__parse__declaration__json(row_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(row_json);
  let row;
  if (_bind === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing declaration");
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$2 === undefined) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing declaration");
    } else {
      const _Some$2 = _bind$2;
      row = _Some$2;
    }
  }
  const sv_ok = _M0IPC16option6OptionPB2Eq5equalGdE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(row, "schemaVersion"), _M0FP37xmatrix13protocol__mbt15collab__routing33routing__parse__declaration__jsonN6constrS5268);
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(row, "enabled");
  let enabled;
  if (_bind$2 === -1) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing declaration");
  } else {
    enabled = _bind$2;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "availability");
  let avail;
  if (_bind$3 === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing declaration");
  } else {
    const _Some = _bind$3;
    const _a = _Some;
    if (_a === "interactive" || (_a === "unattended" || _a === "unknown")) {
      avail = _a;
    } else {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing declaration");
    }
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(row, "models");
  let raw_models;
  if (_bind$4 === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing declaration");
  } else {
    const _Some = _bind$4;
    raw_models = _Some;
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(row, "capabilities");
  let raw_caps;
  if (_bind$5 === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing declaration");
  } else {
    const _Some = _bind$5;
    raw_caps = _Some;
  }
  if (!sv_ok || (raw_models.len > 32 || raw_caps.len > 32)) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing declaration");
  }
  const models = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < raw_models.len) {
      if (i < 0 || i >= raw_models.len) {
        $panic();
      }
      const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__str(raw_models.buf[i]);
      if (_bind$6 === undefined) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
      } else {
        const _Some = _bind$6;
        const _s = _Some;
        const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing22bounded__routing__text(_s, 160);
        if (_bind$7 === undefined) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
        } else {
          const _Some$2 = _bind$7;
          const _m = _Some$2;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(models, _m);
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const model_fixed = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGsE(models.buf, 0, models.len));
  const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "modelAliases");
  let aliases_out;
  if (_bind$6 === undefined) {
    aliases_out = undefined;
  } else {
    const _Some = _bind$6;
    const _v = _Some;
    const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    let obj;
    if (_bind$7 === undefined) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing object");
    } else {
      const _Some$2 = _bind$7;
      obj = _Some$2;
    }
    const _bind$8 = [];
    const clean = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(obj);
    while (true) {
      const _bind$9 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$9 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$9;
        const _x = _Some$2;
        const _k = _x._0;
        const _val = _x._1;
        if (!_M0FP37xmatrix13protocol__mbt15collab__routing20array__contains__str(model_fixed, _k)) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Model alias must refer to a declared model");
        }
        const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__str(_val);
        if (_bind$10 === undefined) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
        } else {
          const _Some$3 = _bind$10;
          const _s = _Some$3;
          const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing22bounded__routing__text(_s, 160);
          if (_bind$11 === undefined) {
            return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
          } else {
            const _Some$4 = _bind$11;
            const _tv = _Some$4;
            _M0MPB3Map3setGsRPC14json4JsonE(clean, _k, new _M0DTPC14json4Json6String(_tv));
          }
        }
        continue;
      }
    }
    aliases_out = clean;
  }
  const cap_keys = new _M0TPB5ArrayGsE([], 0);
  const caps_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < raw_caps.len) {
      if (i < 0 || i >= raw_caps.len) {
        $panic();
      }
      const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(raw_caps.buf[i]);
      let cap;
      if (_bind$7 === undefined) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing object");
      } else {
        const _Some = _bind$7;
        cap = _Some;
      }
      if (!_M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(cap, ["key", "description", "expiresAt"])) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Unknown routing field");
      }
      const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(cap, "key");
      let key;
      if (_bind$8 === undefined) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
      } else {
        const _Some = _bind$8;
        const _s = _Some;
        const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing22bounded__routing__text(_s, 80);
        if (_bind$9 === undefined) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
        } else {
          const _Some$2 = _bind$9;
          key = _Some$2;
        }
      }
      if (!_M0FP37xmatrix13protocol__mbt15collab__routing26is__valid__capability__key(key)) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing capability key");
      }
      const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(cap, "description");
      let desc;
      if (_bind$9 === undefined) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
      } else {
        const _Some = _bind$9;
        const _s = _Some;
        const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing22bounded__routing__text(_s, 300);
        if (_bind$10 === undefined) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
        } else {
          const _Some$2 = _bind$10;
          desc = _Some$2;
        }
      }
      const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(cap, "expiresAt");
      let exp;
      if (_bind$10 === undefined) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
      } else {
        const _Some = _bind$10;
        const _s = _Some;
        const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing22validate__utc__ts__str(_s);
        if (_bind$11 === undefined) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Routing timestamps must be UTC");
        } else {
          const _Some$2 = _bind$11;
          exp = _Some$2;
        }
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(cap_keys, key);
      const _bind$11 = [{ _0: "key", _1: new _M0DTPC14json4Json6String(key) }, { _0: "description", _1: new _M0DTPC14json4Json6String(desc) }, { _0: "expiresAt", _1: new _M0DTPC14json4Json6String(exp) }];
      const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 3), undefined);
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(caps_out, new _M0DTPC14json4Json6Object(_p));
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < models.len) {
      let _tmp$4 = i + 1 | 0;
      while (true) {
        const j = _tmp$4;
        if (j < models.len) {
          if (i < 0 || i >= models.len) {
            $panic();
          }
          const _tmp$5 = models.buf[i];
          if (j < 0 || j >= models.len) {
            $panic();
          }
          if (_tmp$5 === models.buf[j]) {
            return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Duplicate routing entry");
          }
          _tmp$4 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < cap_keys.len) {
      let _tmp$5 = i + 1 | 0;
      while (true) {
        const j = _tmp$5;
        if (j < cap_keys.len) {
          if (i < 0 || i >= cap_keys.len) {
            $panic();
          }
          const _tmp$6 = cap_keys.buf[i];
          if (j < 0 || j >= cap_keys.len) {
            $panic();
          }
          if (_tmp$6 === cap_keys.buf[j]) {
            return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Duplicate routing entry");
          }
          _tmp$5 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "description");
  let desc;
  if (_bind$7 === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing description");
  } else {
    const _Some = _bind$7;
    const _d = _Some;
    if (_d.length <= 1000) {
      desc = _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_d);
    } else {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing description");
    }
  }
  const _p = undefined;
  const _bind$8 = [{ _0: "schemaVersion", _1: new _M0DTPC14json4Json6Number(1, _p) }, { _0: "enabled", _1: enabled ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__ }, { _0: "models", _1: _M0FP37xmatrix13protocol__mbt15collab__routing16json__str__array(models) }, { _0: "description", _1: new _M0DTPC14json4Json6String(desc) }, { _0: "availability", _1: new _M0DTPC14json4Json6String(avail) }, { _0: "capabilities", _1: new _M0DTPC14json4Json5Array(caps_out) }];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 6), undefined);
  if (aliases_out === undefined) {
  } else {
    const _Some = aliases_out;
    const _a = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "modelAliases", new _M0DTPC14json4Json6Object(_a));
  }
  const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "availableUntil");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing22validate__utc__ts__str(_s);
      if (_bind$10 === undefined) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Routing timestamps must be UTC");
      } else {
        const _Some$2 = _bind$10;
        const _ts = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "availableUntil", new _M0DTPC14json4Json6String(_ts));
      }
    } else {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
    }
  }
  const _bind$10 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "defaultWorkspace");
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing22bounded__routing__text(_s, 4000);
      if (_bind$11 === undefined) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
      } else {
        const _Some$2 = _bind$11;
        const _ws = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "defaultWorkspace", new _M0DTPC14json4Json6String(_ws));
      }
    } else {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
    }
  }
  const _bind$11 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "quotaPoolId");
  if (_bind$11 === undefined) {
  } else {
    const _Some = _bind$11;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      const _bind$12 = _M0FP37xmatrix13protocol__mbt15collab__routing22bounded__routing__text(_s, 300);
      if (_bind$12 === undefined) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
      } else {
        const _Some$2 = _bind$12;
        const _p$2 = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "quotaPoolId", new _M0DTPC14json4Json6String(_p$2));
      }
    } else {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
    }
  }
  return new _M0TP37xmatrix13protocol__mbt15collab__routing23MbtJsonValidationResult(true, "", _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing34routing__parse__requirements__json(value_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(value_json);
  let row;
  if (_bind === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing object");
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$2 === undefined) {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing object");
    } else {
      const _Some$2 = _bind$2;
      row = _Some$2;
    }
  }
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing21json__obj__only__keys(row, ["model", "harness", "machineId", "effort", "parameters", "unattended", "requiredCapabilities", "availableThrough"])) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Unknown routing field");
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(row, "unattended");
  let unattended;
  if (_bind$2 === -1) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing requirements");
  } else {
    unattended = _bind$2;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(row, "requiredCapabilities");
  let raw_caps;
  if (_bind$3 === undefined) {
    return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing requirements");
  } else {
    const _Some = _bind$3;
    const _a = _Some;
    if (_a.len <= 32) {
      raw_caps = _a;
    } else {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing requirements");
    }
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "model");
  let model;
  if (_bind$4 === undefined) {
    model = "";
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    switch (_x.$tag) {
      case 0: {
        model = "";
        break;
      }
      case 2: {
        model = "";
        break;
      }
      case 4: {
        const _String = _x;
        const _s = _String._0;
        if (_s.length === 0) {
          model = "";
        } else {
          const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing22bounded__routing__text(_s, 160);
          if (_bind$5 === undefined) {
            return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
          } else {
            const _Some$2 = _bind$5;
            model = _Some$2;
          }
        }
        break;
      }
      default: {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
      }
    }
  }
  const _bind$5 = [{ _0: "model", _1: new _M0DTPC14json4Json6String(model) }, { _0: "unattended", _1: unattended ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__ }];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 2), undefined);
  const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "machineId");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing22bounded__routing__text(_s, 160);
      if (_bind$7 === undefined) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
      } else {
        const _Some$2 = _bind$7;
        const _m = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "machineId", new _M0DTPC14json4Json6String(_m));
      }
    } else {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
    }
  }
  const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "effort");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing22bounded__routing__text(_s, 80);
      if (_bind$8 === undefined) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
      } else {
        const _Some$2 = _bind$8;
        const _e = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "effort", new _M0DTPC14json4Json6String(_e));
      }
    } else {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
    }
  }
  const caps = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < raw_caps.len) {
      if (i < 0 || i >= raw_caps.len) {
        $panic();
      }
      const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__str(raw_caps.buf[i]);
      if (_bind$8 === undefined) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
      } else {
        const _Some = _bind$8;
        const _s = _Some;
        const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing22bounded__routing__text(_s, 80);
        if (_bind$9 === undefined) {
          return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
        } else {
          const _Some$2 = _bind$9;
          const _c = _Some$2;
          let dup = false;
          let _tmp$2 = 0;
          while (true) {
            const k = _tmp$2;
            if (k < caps.len) {
              if (k < 0 || k >= caps.len) {
                $panic();
              }
              if (caps.buf[k] === _c) {
                dup = true;
                break;
              }
              _tmp$2 = k + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (!dup) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(caps, _c);
          }
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "requiredCapabilities", _M0FP37xmatrix13protocol__mbt15collab__routing16json__str__array(caps));
  const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(row, "availableThrough");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing22validate__utc__ts__str(_s);
      if (_bind$9 === undefined) {
        return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Routing timestamps must be UTC");
      } else {
        const _Some$2 = _bind$9;
        const _ts = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "availableThrough", new _M0DTPC14json4Json6String(_ts));
      }
    } else {
      return _M0FP37xmatrix13protocol__mbt15collab__routing14json__val__err("Invalid routing text");
    }
  }
  return new _M0TP37xmatrix13protocol__mbt15collab__routing23MbtJsonValidationResult(true, "", _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing33routing__quota__reset__time__json(value_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(value_json);
  if (_bind === undefined) {
    return 0 / 0;
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing36parse__quota__reset__time__json__val(_v);
    if (_bind$2.$tag === 1) {
      const _Some$2 = _bind$2;
      return _Some$2._0;
    } else {
      return 0 / 0;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing33routing__quota__scope__constrains(scope, model_quota_scopes) {
  let _tmp;
  if (scope === undefined) {
    _tmp = "";
  } else {
    const _p = scope;
    _tmp = _p;
  }
  const wanted = _M0FP37xmatrix13protocol__mbt15collab__routing16to__ascii__lower(_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp));
  if (wanted.length === 0) {
    return false;
  }
  if (model_quota_scopes === undefined) {
    return false;
  } else {
    const _Some = model_quota_scopes;
    const _scopes = _Some;
    return _M0FP37xmatrix13protocol__mbt15collab__routing24array__contains__str__ci(_scopes, wanted);
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing21extract__raw__windows(arr, filter_fn) {
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing17MbtRawQuotaWindowE([], 0);
  if (arr === undefined) {
  } else {
    const _Some = arr;
    const _items = _Some;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _items.len) {
        if (i < 0 || i >= _items.len) {
          $panic();
        }
        const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_items.buf[i]);
        if (_bind === undefined) {
        } else {
          const _Some$2 = _bind;
          const _w = _Some$2;
          const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__num(_w, "percent");
          if (_bind$2.$tag === 1) {
            const _Some$3 = _bind$2;
            const _p = _Some$3._0;
            if (_M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(_p) && (_p >= 0 && (_p <= 100 && filter_fn(_w)))) {
              const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(_w, "resetAt");
              let reset_val;
              if (_bind$3 === undefined) {
                reset_val = _M0FP37xmatrix13protocol__mbt15collab__routing14json__obj__get(_w, "reset_at");
              } else {
                const _Some$4 = _bind$3;
                const _v = _Some$4;
                reset_val = _v;
              }
              let has_r;
              let r_ms;
              _L: {
                if (reset_val === undefined) {
                  has_r = false;
                  r_ms = 0 / 0;
                  break _L;
                } else {
                  const _Some$4 = reset_val;
                  const _rv = _Some$4;
                  const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing36parse__quota__reset__time__json__val(_rv);
                  if (_bind$4.$tag === 1) {
                    const _Some$5 = _bind$4;
                    const _ms = _Some$5._0;
                    has_r = true;
                    r_ms = _ms;
                    break _L;
                  } else {
                    has_r = false;
                    r_ms = 0 / 0;
                    break _L;
                  }
                }
              }
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(out, new _M0TP37xmatrix13protocol__mbt15collab__routing17MbtRawQuotaWindow(_p, has_r, r_ms));
            }
          }
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing17MbtRawQuotaWindowE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing39routing__extract__provider__usage__json(usage_json, now, has_model_scopes, model_scopes, ignore_billing_holds) {
  const empty = new _M0TP37xmatrix13protocol__mbt15collab__routing23MbtProviderUsageExtract(false, false, 0 / 0, false, 0 / 0, false, false, false, [], [], [], []);
  if (!_M0FP37xmatrix13protocol__mbt15collab__routing18is__finite__double(now)) {
    return empty;
  }
  const _bind = _M0FP37xmatrix13protocol__mbt15collab__routing25parse__sentinel__envelope(usage_json);
  let row;
  if (_bind === undefined) {
    return empty;
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_v);
    if (_bind$2 === undefined) {
      return empty;
    } else {
      const _Some$2 = _bind$2;
      row = _Some$2;
    }
  }
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "quotaSource"), _M0FP37xmatrix13protocol__mbt15collab__routing39routing__extract__provider__usage__jsonN6constrS5484)) {
    return empty;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "quotaObservedAt");
  let raw_obs;
  if (_bind$2 === undefined) {
    raw_obs = _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind$2;
    const _s = _Some;
    raw_obs = _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(_s);
  }
  let has_scoped_obs;
  let raw_scoped_obs;
  _L: {
    const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(row, "scopedQuotaObservedAt");
    if (_bind$3 === undefined) {
      has_scoped_obs = false;
      raw_scoped_obs = 0 / 0;
      break _L;
    } else {
      const _Some = _bind$3;
      const _s = _Some;
      const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(_s);
      let _tmp;
      if (_bind$4.$tag === 1) {
        const _Some$2 = _bind$4;
        _tmp = _Some$2._0;
      } else {
        _tmp = 0 / 0;
      }
      has_scoped_obs = true;
      raw_scoped_obs = _tmp;
      break _L;
    }
  }
  let has_allowed;
  let allowed;
  _L$2: {
    const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__obj(row, "quotaAccount");
    if (_bind$3 === undefined) {
      has_allowed = false;
      allowed = false;
      break _L$2;
    } else {
      const _Some = _bind$3;
      const _qa = _Some;
      const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing15json__get__bool(_qa, "allowed");
      if (_bind$4 === -1) {
        has_allowed = false;
        allowed = false;
        break _L$2;
      } else {
        const _Some$2 = _bind$4;
        const _b = _Some$2;
        has_allowed = true;
        allowed = _b;
        break _L$2;
      }
    }
  }
  const quota_usages = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(row, "quotaUsages");
  const scoped_usages = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(row, "scopedQuotaUsages");
  const account_windows = _M0FP37xmatrix13protocol__mbt15collab__routing21extract__raw__windows(quota_usages, (_discard_) => true);
  const opt_scopes = has_model_scopes ? model_scopes : undefined;
  const scoped_windows = _M0FP37xmatrix13protocol__mbt15collab__routing21extract__raw__windows(scoped_usages, (w) => _M0FP37xmatrix13protocol__mbt15collab__routing33routing__quota__scope__constrains(_M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(w, "scope"), opt_scopes));
  const all_named_scoped = _M0FP37xmatrix13protocol__mbt15collab__routing21extract__raw__windows(scoped_usages, (w) => {
    const _p = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(w, "scope");
    let _tmp;
    if (_p === undefined) {
      _tmp = "";
    } else {
      const _p$2 = _p;
      _tmp = _p$2;
    }
    return _M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_tmp).length > 0;
  });
  const holds_arr = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE([], 0);
  if (!ignore_billing_holds) {
    const _bind$3 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__obj(row, "billingHolds");
    if (_bind$3 === undefined) {
    } else {
      const _Some = _bind$3;
      const _bh = _Some;
      const _bind$4 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_bh, "accountUntil");
      if (_bind$4 === undefined) {
      } else {
        const _Some$2 = _bind$4;
        const _au = _Some$2;
        const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(_au);
        if (_bind$5.$tag === 1) {
          const _Some$3 = _bind$5;
          const _ms = _Some$3._0;
          if (_ms > now) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(holds_arr, new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReading(0, _ms));
          }
        }
      }
      if (has_model_scopes) {
        const _bind$5 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__arr(_bh, "scopes");
        if (_bind$5 === undefined) {
        } else {
          const _Some$2 = _bind$5;
          const _sc_list = _Some$2;
          let _tmp = 0;
          while (true) {
            const i = _tmp;
            if (i < _sc_list.len) {
              if (i < 0 || i >= _sc_list.len) {
                $panic();
              }
              const _bind$6 = _M0FP37xmatrix13protocol__mbt15collab__routing13json__as__obj(_sc_list.buf[i]);
              if (_bind$6 === undefined) {
              } else {
                const _Some$3 = _bind$6;
                const _item = _Some$3;
                const _bind$7 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_item, "scope");
                const _bind$8 = _M0FP37xmatrix13protocol__mbt15collab__routing14json__get__str(_item, "until");
                if (_bind$7 === undefined) {
                } else {
                  const _Some$4 = _bind$7;
                  const _sc = _Some$4;
                  if (_bind$8 === undefined) {
                  } else {
                    const _Some$5 = _bind$8;
                    const _until = _Some$5;
                    if (_M0FP37xmatrix13protocol__mbt15collab__routing8trim__js(_sc).length > 0) {
                      const _bind$9 = _M0FP37xmatrix13protocol__mbt15collab__routing14parse__iso__ms(_until);
                      if (_bind$9.$tag === 1) {
                        const _Some$6 = _bind$9;
                        const _ms = _Some$6._0;
                        if (_ms > now && _M0FP37xmatrix13protocol__mbt15collab__routing33routing__quota__scope__constrains(_sc, opt_scopes)) {
                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(holds_arr, new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReading(0, _ms));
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
        }
      }
    }
  }
  let has_qu_nonempty;
  if (quota_usages === undefined) {
    has_qu_nonempty = false;
  } else {
    const _Some = quota_usages;
    const _a = _Some;
    has_qu_nonempty = _a.len > 0;
  }
  let _tmp;
  if (raw_obs.$tag === 1) {
    _tmp = true;
  } else {
    _tmp = false;
  }
  const _tmp$2 = _tmp;
  let _tmp$3;
  if (raw_obs.$tag === 1) {
    const _Some = raw_obs;
    _tmp$3 = _Some._0;
  } else {
    _tmp$3 = 0 / 0;
  }
  return new _M0TP37xmatrix13protocol__mbt15collab__routing23MbtProviderUsageExtract(true, _tmp$2, _tmp$3, has_scoped_obs, raw_scoped_obs, has_allowed, allowed, has_qu_nonempty, account_windows, scoped_windows, all_named_scoped, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt15collab__routing21MbtQuotaWindowReadingE(holds_arr.buf, 0, holds_arr.len)));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing13round__to__bp(remaining) {
  return _M0MPC16double6Double7to__int(_M0MPC16double6Double5floor(remaining * 100 + 0.5));
}
function _M0FP37xmatrix13protocol__mbt15collab__routing40routing__compute__quota__expiry__summaryN16check__exhaustedS5559(_env, arr) {
  const has_exhausted = _env._1;
  const max_exhausted_exp = _env._0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < arr.length) {
      if ((i >>> 0 < arr.length ? arr[i] : $oob()).remaining === 0) {
        if (!has_exhausted.val || (i >>> 0 < arr.length ? arr[i] : $oob()).expires > max_exhausted_exp.val) {
          has_exhausted.val = true;
          max_exhausted_exp.val = (i >>> 0 < arr.length ? arr[i] : $oob()).expires;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing40routing__compute__quota__expiry__summaryN11update__minS5560(_env, arr) {
  const has_min = _env._1;
  const min_exp = _env._0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < arr.length) {
      if (!has_min.val || (i >>> 0 < arr.length ? arr[i] : $oob()).expires < min_exp.val) {
        has_min.val = true;
        min_exp.val = (i >>> 0 < arr.length ? arr[i] : $oob()).expires;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt15collab__routing40routing__compute__quota__expiry__summary(allowed_is_true, account, scoped, holds) {
  const has_account = account.length > 0;
  const has_scoped = scoped.length > 0;
  const has_hold = holds.length > 0;
  let account_min = 100;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < account.length) {
      if ((i >>> 0 < account.length ? account[i] : $oob()).remaining < account_min) {
        account_min = (i >>> 0 < account.length ? account[i] : $oob()).remaining;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let scoped_min = 100;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < scoped.length) {
      if ((i >>> 0 < scoped.length ? scoped[i] : $oob()).remaining < scoped_min) {
        scoped_min = (i >>> 0 < scoped.length ? scoped[i] : $oob()).remaining;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const has_exhausted = new _M0TPB8MutLocalGbE(false);
  const max_exhausted_exp = new _M0TPB8MutLocalGdE(0);
  const _env = { _0: max_exhausted_exp, _1: has_exhausted };
  if (!allowed_is_true) {
    _M0FP37xmatrix13protocol__mbt15collab__routing40routing__compute__quota__expiry__summaryN16check__exhaustedS5559(_env, account);
  }
  _M0FP37xmatrix13protocol__mbt15collab__routing40routing__compute__quota__expiry__summaryN16check__exhaustedS5559(_env, scoped);
  _M0FP37xmatrix13protocol__mbt15collab__routing40routing__compute__quota__expiry__summaryN16check__exhaustedS5559(_env, holds);
  let expires;
  if (has_exhausted.val) {
    expires = max_exhausted_exp.val;
  } else {
    const has_min = new _M0TPB8MutLocalGbE(false);
    const min_exp = new _M0TPB8MutLocalGdE(0);
    const _env$2 = { _0: min_exp, _1: has_min };
    _M0FP37xmatrix13protocol__mbt15collab__routing40routing__compute__quota__expiry__summaryN11update__minS5560(_env$2, account);
    _M0FP37xmatrix13protocol__mbt15collab__routing40routing__compute__quota__expiry__summaryN11update__minS5560(_env$2, scoped);
    _M0FP37xmatrix13protocol__mbt15collab__routing40routing__compute__quota__expiry__summaryN11update__minS5560(_env$2, holds);
    expires = min_exp.val;
  }
  return new _M0TP37xmatrix13protocol__mbt15collab__routing21MbtQuotaExpirySummary(has_account, has_account ? _M0FP37xmatrix13protocol__mbt15collab__routing13round__to__bp(account_min) : 10000, has_scoped, has_scoped ? _M0FP37xmatrix13protocol__mbt15collab__routing13round__to__bp(scoped_min) : 10000, has_hold, expires);
}
export { _M0FP37xmatrix13protocol__mbt15collab__routing44quota__probe__from__pre__scope__cursor__json as quotaProbeFromPreScopeCursorJson, _M0FP37xmatrix13protocol__mbt15collab__routing33quota__probe__read__windows__json as quotaProbeReadWindowsJson, _M0FP37xmatrix13protocol__mbt15collab__routing32quota__probe__window__length__ms as quotaProbeWindowLengthMs, _M0FP37xmatrix13protocol__mbt15collab__routing24quota__probe__pace__json as quotaProbePaceJson, _M0FP37xmatrix13protocol__mbt15collab__routing42quota__probe__analyze__refusal__candidates as quotaProbeAnalyzeRefusalCandidates, _M0FP37xmatrix13protocol__mbt15collab__routing40quota__probe__merge__window__high__water as quotaProbeMergeWindowHighWater, _M0FP37xmatrix13protocol__mbt15collab__routing41quota__probe__window__match__same__bucket as quotaProbeWindowMatchSameBucket, _M0FP37xmatrix13protocol__mbt15collab__routing34quota__probe__parse__request__json as quotaProbeParseRequestJson, _M0FP37xmatrix13protocol__mbt15collab__routing35quota__probe__parse__response__json as quotaProbeParseResponseJson, _M0FP37xmatrix13protocol__mbt15collab__routing26problem__handoff__refusals as problemHandoffRefusals, _M0FP37xmatrix13protocol__mbt15collab__routing25problem__reborn__refusals as problemRebornRefusals, _M0FP37xmatrix13protocol__mbt15collab__routing26problem__startup__failures as problemStartupFailures, _M0FP37xmatrix13protocol__mbt15collab__routing38problem__launch__rejection__causes__zh as problemLaunchRejectionCausesZh, _M0FP37xmatrix13protocol__mbt15collab__routing28problem__wake__extra__causes as problemWakeExtraCauses, _M0FP37xmatrix13protocol__mbt15collab__routing40problem__permanent__wake__refusal__codes as problemPermanentWakeRefusalCodes, _M0FP37xmatrix13protocol__mbt15collab__routing36problem__reborn__failure__causes__zh as problemRebornFailureCausesZh, _M0FP37xmatrix13protocol__mbt15collab__routing33problem__routing__failure__causes as problemRoutingFailureCauses, _M0FP37xmatrix13protocol__mbt15collab__routing23problem__fill__template as problemFillTemplate, _M0FP37xmatrix13protocol__mbt15collab__routing37problem__lifecycle__refusal__row__key as problemLifecycleRefusalRowKey, _M0FP37xmatrix13protocol__mbt15collab__routing23problem__other__handoff as problemOtherHandoff, _M0FP37xmatrix13protocol__mbt15collab__routing34problem__lifecycle__refusal__words as problemLifecycleRefusalWords, _M0FP37xmatrix13protocol__mbt15collab__routing33problem__lifecycle__refusal__code as problemLifecycleRefusalCode, _M0FP37xmatrix13protocol__mbt15collab__routing32problem__startup__failure__words as problemStartupFailureWords, _M0FP37xmatrix13protocol__mbt15collab__routing37problem__launch__rejection__cause__zh as problemLaunchRejectionCauseZh, _M0FP37xmatrix13protocol__mbt15collab__routing33problem__launch__rejection__words as problemLaunchRejectionWords, _M0FP37xmatrix13protocol__mbt15collab__routing39problem__parse__stored__failure__reason as problemParseStoredFailureReason, _M0FP37xmatrix13protocol__mbt15collab__routing27problem__wake__extra__cause as problemWakeExtraCause, _M0FP37xmatrix13protocol__mbt15collab__routing23problem__startup__cause as problemStartupCause, _M0FP37xmatrix13protocol__mbt15collab__routing26problem__reborn__cause__zh as problemRebornCauseZh, _M0FP37xmatrix13protocol__mbt15collab__routing23problem__routing__cause as problemRoutingCause, _M0FP37xmatrix13protocol__mbt15collab__routing23problem__generic__cause as problemGenericCause, _M0FP37xmatrix13protocol__mbt15collab__routing26collab__parse__declaration as collabParseDeclaration, _M0FP37xmatrix13protocol__mbt15collab__routing30collab__parse__self__reconcile as collabParseSelfReconcile, _M0FP37xmatrix13protocol__mbt15collab__routing27collab__format__declaration as collabFormatDeclaration, _M0FP37xmatrix13protocol__mbt15collab__routing24collab__spawn__signature as collabSpawnSignature, _M0FP37xmatrix13protocol__mbt15collab__routing37collab__is__collaborator__fence__info as collabIsCollaboratorFenceInfo, _M0FP37xmatrix13protocol__mbt15collab__routing29collab__is__norn__fence__info as collabIsNornFenceInfo, _M0FP37xmatrix13protocol__mbt15collab__routing27collab__strip__fence__spans as collabStripFenceSpans, _M0FP37xmatrix13protocol__mbt15collab__routing30collab__extract__fence__blocks as collabExtractFenceBlocks, _M0FP37xmatrix13protocol__mbt15collab__routing27collab__slot__delta__fields as collabSlotDeltaFields, _M0FP37xmatrix13protocol__mbt15collab__routing33collab__birthplace__delta__fields as collabBirthplaceDeltaFields, _M0FP37xmatrix13protocol__mbt15collab__routing32collab__parse__positive__ordinal as collabParsePositiveOrdinal, _M0FP37xmatrix13protocol__mbt15collab__routing30collab__normalize__agent__name as collabNormalizeAgentName, _M0FP37xmatrix13protocol__mbt15collab__routing41collab__locate__unbound__birthplace__span as collabLocateUnboundBirthplaceSpan, _M0FP37xmatrix13protocol__mbt15collab__routing44collab__is__condition__summon__prefix__field as collabIsConditionSummonPrefixField, _M0FP37xmatrix13protocol__mbt15collab__routing39collab__is__launch__field__prefix__word as collabIsLaunchFieldPrefixWord, _M0FP37xmatrix13protocol__mbt15collab__routing43collab__scan__incomplete__field__token__end as collabScanIncompleteFieldTokenEnd, _M0FP37xmatrix13protocol__mbt15collab__routing50collab__scan__immediate__incomplete__field__length as collabScanImmediateIncompleteFieldLength, _M0FP37xmatrix13protocol__mbt15collab__routing47collab__scan__incomplete__condition__candidates as collabScanIncompleteConditionCandidates, _M0FP37xmatrix13protocol__mbt15collab__routing37collab__scan__trailing__error__fields as collabScanTrailingErrorFields, _M0FP37xmatrix13protocol__mbt15collab__routing36collab__compute__typed__command__end as collabComputeTypedCommandEnd, _M0FP37xmatrix13protocol__mbt15collab__routing28collab__line__start__offsets as collabLineStartOffsets, _M0FP37xmatrix13protocol__mbt15collab__routing33collab__sort__commands__by__start as collabSortCommandsByStart, _M0FP37xmatrix13protocol__mbt15collab__routing32collab__pending__block__commands as collabPendingBlockCommands, _M0FP37xmatrix13protocol__mbt15collab__routing35collab__diff__block__commands__core as collabDiffBlockCommandsCore, _M0FP37xmatrix13protocol__mbt15collab__routing39collab__resolve__block__flush__decision as collabResolveBlockFlushDecision, _M0FP37xmatrix13protocol__mbt15collab__routing34collab__commands__signature__equal as collabCommandsSignatureEqual, _M0FP37xmatrix13protocol__mbt15collab__routing30activity__harness__program__id as activityHarnessProgramId, _M0FP37xmatrix13protocol__mbt15collab__routing32activity__resolve__message__kind as activityResolveMessageKind, _M0FP37xmatrix13protocol__mbt15collab__routing38activity__is__agent__instruction__json as activityIsAgentInstructionJson, _M0FP37xmatrix13protocol__mbt15collab__routing47activity__is__settled__system__transition__json as activityIsSettledSystemTransitionJson, _M0FP37xmatrix13protocol__mbt15collab__routing35activity__classify__record__surface as activityClassifyRecordSurface, _M0FP37xmatrix13protocol__mbt15collab__routing42activity__extract__inbox__wake__spec__json as activityExtractInboxWakeSpecJson, _M0FP37xmatrix13protocol__mbt15collab__routing40activity__is__bounded__multi__line__diff as activityIsBoundedMultiLineDiff, _M0FP37xmatrix13protocol__mbt15collab__routing25activity__normalize__json as activityNormalizeJson, _M0FP37xmatrix13protocol__mbt15collab__routing28activity__format__line__json as activityFormatLineJson, _M0FP37xmatrix13protocol__mbt15collab__routing37activity__is__reserved__metadata__key as activityIsReservedMetadataKey, _M0FP37xmatrix13protocol__mbt15collab__routing39activity__merge__command__results__json as activityMergeCommandResultsJson, _M0FP37xmatrix13protocol__mbt15collab__routing38activity__merge__command__result__json as activityMergeCommandResultJson, _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__option__named as routingModelOptionNamed, _M0FP37xmatrix13protocol__mbt15collab__routing31routing__model__effort__options as routingModelEffortOptions, _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__written__name as routingModelWrittenName, _M0FP37xmatrix13protocol__mbt15collab__routing34routing__default__catalog__indices as routingDefaultCatalogIndices, _M0FP37xmatrix13protocol__mbt15collab__routing29routing__model__options__json as routingModelOptionsJson, _M0FP37xmatrix13protocol__mbt15collab__routing37routing__host__observed__requirements as routingHostObservedRequirements, _M0FP37xmatrix13protocol__mbt15collab__routing40routing__parse__machine__resources__json as routingParseMachineResourcesJson, _M0FP37xmatrix13protocol__mbt15collab__routing23routing__bounded__label as routingBoundedLabel, _M0FP37xmatrix13protocol__mbt15collab__routing23routing__harness__label as routingHarnessLabel, _M0FP37xmatrix13protocol__mbt15collab__routing24routing__exclusion__text as routingExclusionText, _M0FP37xmatrix13protocol__mbt15collab__routing25routing__choice__identity as routingChoiceIdentity, _M0FP37xmatrix13protocol__mbt15collab__routing20routing__quota__text as routingQuotaText, _M0FP37xmatrix13protocol__mbt15collab__routing31routing__failure__text__entries as routingFailureTextEntries, _M0FP37xmatrix13protocol__mbt15collab__routing30routing__lookup__failure__text as routingLookupFailureText, _M0FP37xmatrix13protocol__mbt15collab__routing22routing__failure__text as routingFailureText, _M0FP37xmatrix13protocol__mbt15collab__routing40routing__is__valid__failure__code__shape as routingIsValidFailureCodeShape, _M0FP37xmatrix13protocol__mbt15collab__routing29routing__decision__copy__json as routingDecisionCopyJson, _M0FP37xmatrix13protocol__mbt15collab__routing41routing__parse__presented__decision__json as routingParsePresentedDecisionJson, _M0FP37xmatrix13protocol__mbt15collab__routing33routing__parse__declaration__json as routingParseDeclarationJson, _M0FP37xmatrix13protocol__mbt15collab__routing34routing__parse__requirements__json as routingParseRequirementsJson, _M0FP37xmatrix13protocol__mbt15collab__routing33routing__quota__reset__time__json as routingQuotaResetTimeJson, _M0FP37xmatrix13protocol__mbt15collab__routing33routing__quota__scope__constrains as routingQuotaScopeConstrains, _M0FP37xmatrix13protocol__mbt15collab__routing39routing__extract__provider__usage__json as routingExtractProviderUsageJson, _M0FP37xmatrix13protocol__mbt15collab__routing40routing__compute__quota__expiry__summary as routingComputeQuotaExpirySummary }
//# sourceMappingURL=collab_routing.js.map
