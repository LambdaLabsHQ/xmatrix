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
function _M0TP37xmatrix8web__mbt17memory__selection28MbtSpaceAgentCatalogSnapshot(param0, param1, param2, param3, param4) {
  this.kind = param0;
  this.registeredCount = param1;
  this.enabledCount = param2;
  this.onlineEnabledCount = param3;
  this.manualOnlyOnlineCount = param4;
}
function _M0TP37xmatrix8web__mbt17memory__selection18MbtAttachmentPlace(param0, param1, param2) {
  this.kind = param0;
  this.hashValue = param1;
  this.numValue = param2;
}
function _M0TP37xmatrix8web__mbt17memory__selection23MbtCompactPreviewResult(param0, param1) {
  this.text = param0;
  this.truncated = param1;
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
function _M0TPB5ArrayGRPC14json4JsonE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGiE(param0, param1) {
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
function _M0TPB3MapGsRPC14json4JsonE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB3MapGiRPB5ArrayGsEE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB3MapGibE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB3MapGsOsE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB3MapGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB5EntryGsRPC14json4JsonE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGiRPB5ArrayGsEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGibE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGsRPB5ArrayGsEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRPB5ArrayGiEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsOsE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0DTPC16option6OptionGOsE4None() {}
_M0DTPC16option6OptionGOsE4None.prototype.$tag = 0;
var _M0DTPC16option6OptionGOsE4None__ = new _M0DTPC16option6OptionGOsE4None();
function _M0DTPC16option6OptionGOsE4Some(param0) {
  this._0 = param0;
}
_M0DTPC16option6OptionGOsE4Some.prototype.$tag = 1;
function _M0TPB8MutLocalGORPB5EntryGsRPC14json4JsonEE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGiE(param0) {
  this.val = param0;
}
function _M0TPB12MutArrayViewGiE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB12MutArrayViewGsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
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
function _M0TP37xmatrix8web__mbt17memory__selection27MbtStabilizedStreamingLinks(param0, param1) {
  this.text = param0;
  this.stabilized = param1;
}
function _M0TP37xmatrix8web__mbt17memory__selection21MbtActiveSlashCommand(param0, param1, param2, param3, param4, param5, param6) {
  this.start = param0;
  this.end = param1;
  this.tokenEnd = param2;
  this.stage = param3;
  this.hasToken = param4;
  this.token = param5;
  this.query = param6;
}
function _M0TPB9ArrayViewGUssEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsOsEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGiEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt17memory__selection20MbtBuiltSlashCommand(param0, param1, param2, param3, param4, param5) {
  this.id = param0;
  this.token = param1;
  this.label = param2;
  this.description = param3;
  this.action = param4;
  this.targetIndices = param5;
}
function _M0TPB9ArrayViewGiE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt17memory__selection22MbtSlashCompletionEdit(param0, param1) {
  this.value = param0;
  this.cursor = param1;
}
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRPB5ArrayGRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt17memory__selection10PdhContext(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.allow_pending_streaming_link = param0;
  this.media_hashes = param1;
  this.valid_github_urls = param2;
  this.lone_ref_urls = param3;
  this.norn_run_infos = param4;
  this.pictured_numbers = param5;
  this.pictured_hashes = param6;
  this.norn_run_count = param7;
}
function _M0TP37xmatrix8web__mbt17memory__selection23MbtPageJsonToHastResult(param0, param1, param2, param3) {
  this.hastJson = param0;
  this.picturedNumbers = param1;
  this.picturedHashes = param2;
  this.nornRunCount = param3;
}
function _M0TPB9ArrayViewGsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt17memory__selection20MbtSectionProseBlock(param0, param1, param2) {
  this.start = param0;
  this.end = param1;
  this.text = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection20MbtSectionProseBlockE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt17memory__selection20MbtSectionProseBlockE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt17memory__selection12MbtTextRange(param0, param1) {
  this.start = param0;
  this.end = param1;
}
function _M0TP37xmatrix8web__mbt17memory__selection18MbtSliceWindowPrep(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.ready = param0;
  this.isEmptyBody = param1;
  this.emptySlice = param2;
  this.proseBlocks = param3;
  this.headingLine = param4;
  this.blockCount = param5;
  this.focusStart = param6;
  this.focusEnd = param7;
  this.contextBlocks = param8;
  this.maxBlocks = param9;
}
function _M0TP37xmatrix8web__mbt17memory__selection21MbtMemorySectionSlice(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13) {
  this.sectionId = param0;
  this.sectionTitle = param1;
  this.headingLine = param2;
  this.headingIncludedInEdit = param3;
  this.markdown = param4;
  this.editableMarkdown = param5;
  this.sectionStart = param6;
  this.sectionEnd = param7;
  this.sliceStart = param8;
  this.sliceEnd = param9;
  this.omittedBefore = param10;
  this.omittedAfter = param11;
  this.isPartialPage = param12;
  this.isEmptyBody = param13;
}
function _M0TP37xmatrix8web__mbt17memory__selection19MbtSliceSavePayload(param0, param1) {
  this.sectionId = param0;
  this.body = param1;
}
function _M0TP37xmatrix8web__mbt17memory__selection21MbtAdvanceSliceResult(param0, param1, param2) {
  this.payload = param0;
  this.nextPageBody = param1;
  this.nextSlice = param2;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGsEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt17memory__selection26MbtEditedMemorySliceTarget(param0, param1, param2, param3) {
  this.blockId = param0;
  this.sectionTitle = param1;
  this.focusTexts = param2;
  this.hasNonRemoval = param3;
}
function _M0TPB5ArrayGUiiEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGbE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRPB5ArrayGRPB3MapGsRPC14json4JsonEEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt17memory__selection24MbtCompactRichDiffResult(param0, param1) {
  this.docJson = param0;
  this.elidedChars = param1;
}
function _M0TP37xmatrix8web__mbt17memory__selection17MdmCompactOptions(param0, param1, param2, param3, param4) {
  this.min_line_chars = param0;
  this.lead_context = param1;
  this.tail_context = param2;
  this.bridge_side = param3;
  this.min_saved_chars = param4;
}
function _M0TP37xmatrix8web__mbt17memory__selection19MbtEarliestMsResult(param0, param1) {
  this.hasValue = param0;
  this.value = param1;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection25MbtTimedFlowMemoryMessageE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt17memory__selection19MbtFlowMemoryBucket(param0, param1) {
  this.messageId = param0;
  this.entryIndices = param1;
}
function _M0TP37xmatrix8web__mbt17memory__selection25MbtFlowMemoryAssignResult(param0, param1) {
  this.headerIndices = param0;
  this.buckets = param1;
}
function _M0TP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaborator(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.ownerUserId = param0;
  this.machineId = param1;
  this.harness = param2;
  this.agentName = param3;
  this.standbyState = param4;
  this.warmCapable = param5;
  this.spaceId = param6;
  this.machineName = param7;
  this.model = param8;
  this.effort = param9;
}
function _M0TP37xmatrix8web__mbt17memory__selection25MbtStandbyCollaboratorKey(param0, param1, param2) {
  this.ownerUserId = param0;
  this.machineId = param1;
  this.harness = param2;
}
function _M0TP37xmatrix8web__mbt17memory__selection24MbtParsedStandbyResponse(param0, param1, param2, param3) {
  this.ok = param0;
  this.kind = param1;
  this.collaborator = param2;
  this.candidates = param3;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt17memory__selection23MbtStandbyQuerySnapshot(param0, param1, param2) {
  this.kind = param0;
  this.collaborator = param1;
  this.candidates = param2;
}
function _M0TP37xmatrix8web__mbt17memory__selection26MbtStandbyCollaboratorHint(param0, param1, param2, param3, param4, param5) {
  this.ownerUserId = param0;
  this.machineId = param1;
  this.harness = param2;
  this.agentName = param3;
  this.model = param4;
  this.effort = param5;
}
function _M0TP37xmatrix8web__mbt17memory__selection25MbtDraftStandbyPanelState(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.kind = param0;
  this.collaborator = param1;
  this.candidates = param2;
  this.canSwitch = param3;
  this.manualOnlyOnlineCount = param4;
  this.offlineCount = param5;
  this.registeredCount = param6;
  this.enabledCount = param7;
}
function _M0TP37xmatrix8web__mbt17memory__selection28MbtDowngradedStandbySnapshot(param0, param1) {
  this.collaborator = param0;
  this.candidates = param1;
}
function _M0TP37xmatrix8web__mbt17memory__selection27MbtCommittedStandbySnapshot(param0, param1, param2, param3, param4) {
  this.collaborator = param0;
  this.candidates = param1;
  this.preferredKey = param2;
  this.hasReadyObservedAt = param3;
  this.readyObservedAt = param4;
}
function _M0TP37xmatrix8web__mbt17memory__selection25MbtOptimisticSwitchResult(param0, param1, param2) {
  this.nextKey = param0;
  this.collaborator = param1;
  this.candidates = param2;
}
function _M0TP37xmatrix8web__mbt17memory__selection23MbtDecodedStandbyCommit(param0, param1) {
  this.ok = param0;
  this.committed = param1;
}
function _M0TP37xmatrix8web__mbt17memory__selection20MbtScopedStandbyView(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.scopeKey = param0;
  this.collaborator = param1;
  this.candidates = param2;
  this.loading = param3;
  this.switching = param4;
  this.error = param5;
  this.switchError = param6;
  this.loaded = param7;
}
function _M0TP37xmatrix8web__mbt17memory__selection19MbtDesktopSetupStep(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.id = param0;
  this.state = param1;
  this.title = param2;
  this.detail = param3;
  this.hasActions = param4;
  this.actions = param5;
  this.failureDetail = param6;
  this.hasExitCode = param7;
  this.exitCode = param8;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection19MbtDesktopSetupStepE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt17memory__selection23MbtDesktopSetupProgress(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.steps = param0;
  this.inventoryReady = param1;
  this.noAgentsMachineName = param2;
  this.machineName = param3;
  this.shouldPollDaemons = param4;
  this.waitingForHubConnection = param5;
  this.ownerBusy = param6;
  this.ownerBusyActiveRuns = param7;
  this.shouldProbeSessionHandoff = param8;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt17memory__selection19MbtDesktopSetupStepE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection13CsMappedRangeE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt17memory__selection13CsMappedRange(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.start = param0;
  this.end = param1;
  this.color = param2;
  this.actor_id = param3;
  this.actor_kind = param4;
  this.label = param5;
  this.kind = param6;
  this.comment_id = param7;
  this.active = param8;
  this.fading = param9;
}
function _M0TPB9ArrayViewGUibEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB8MutLocalGRPB5ArrayGsEE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGRPB3MapGsbEE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGRPB5ArrayGRPC14json4JsonEE(param0) {
  this.val = param0;
}
function _M0TP37xmatrix8web__mbt17memory__selection21MbtWrapAndHostsResult(param0, param1, param2) {
  this.treeJson = param0;
  this.highlighted = param1;
  this.hostsJson = param2;
}
function _M0TPB9ArrayViewGUiRPB5ArrayGsEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt17memory__selection15CsHostSplitPlan(param0, param1, param2) {
  this.split_buckets = param0;
  this.sorted_offsets = param1;
  this.after_ids = param2;
}
function _M0TP37xmatrix8web__mbt17memory__selection20MbtActiveLaunchField(param0, param1, param2, param3) {
  this.start = param0;
  this.end = param1;
  this.tokenEnd = param2;
  this.query = param3;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection29MbtLaunchCandidateFilterInputE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt17memory__selection29MbtLaunchCandidateFilterInputE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt17memory__selection23MbtLaunchCompletionEdit(param0, param1) {
  this.value = param0;
  this.cursor = param1;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS513GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4nextN6constrS514GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4IterN6constrS523GUsRPC14json4JsonEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2278 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2279 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2280 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2281 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2282 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2283 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2284 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2285 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2286 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2287 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2288 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2289 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2290 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2291 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2292 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2293 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2294 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2295 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2296 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2297 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2298 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2299 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2300 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2301 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2302 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2303 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2304 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2305 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2306 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2307 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2308 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2309 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2310 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2311 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2312 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2313 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2314 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2315 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2316 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2317 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2318 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2319 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2320 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2321 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2322 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2323 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2324 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2325 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2326 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2327 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2328 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2329 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2330 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2331 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2332 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2333 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2334 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2335 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2336 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2337 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2338 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS2278, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2279, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2280, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2281, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2282, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2283, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2284, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2285, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2286, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2287, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2288, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2289, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2290, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2291, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2292, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2293, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2294, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2295, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2296, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2297, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2298, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2299, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2300, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2301, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2302, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2303, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2304, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2305, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2306, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2307, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2308, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2309, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2310, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2311, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2312, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2313, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2314, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2315, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2316, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2317, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2318, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2319, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2320, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2321, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2322, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2323, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2324, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2325, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2326, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2327, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2328, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2329, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2330, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2331, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2332, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2333, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2334, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2335, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2336, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2337, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2338];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS2504 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS2803 = 0n;
var _M0FP37xmatrix8web__mbt17memory__selection30streaming__pending__link__href = "xmatrix-streaming-link:pending";
var _M0FP37xmatrix8web__mbt17memory__selection35pdh__streaming__pending__link__href = "xmatrix-streaming-link:pending";
var _M0FP37xmatrix8web__mbt17memory__selection22pdh__diff__elided__tag = "xmatrix-diff-elided";
var _M0FP37xmatrix8web__mbt17memory__selection30cs__inline__comment__slot__tag = "xmatrix-comment-slot";
var _M0FP37xmatrix8web__mbt17memory__selection26sml__parse__opening__fenceN5tupleS3512 = { _0: 0, _1: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection26sml__parse__opening__fenceN5tupleS3513 = { _0: 0, _1: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection26sml__parse__opening__fenceN5tupleS3514 = { _0: 0, _1: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection26sml__parse__opening__fenceN5tupleS3515 = { _0: 0, _1: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection23msm__parse__fence__openN5tupleS4085 = { _0: 0, _1: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection23msm__parse__fence__openN5tupleS4086 = { _0: 0, _1: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection23msm__parse__fence__openN5tupleS4087 = { _0: 0, _1: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection29dss__summarize__registrationsN6recordS5093 = new _M0TP37xmatrix8web__mbt17memory__selection28MbtSpaceAgentCatalogSnapshot("error", 0, 0, 0, 0);
var _M0FP37xmatrix8web__mbt17memory__selection29dss__summarize__registrationsN6recordS5094 = new _M0TP37xmatrix8web__mbt17memory__selection28MbtSpaceAgentCatalogSnapshot("loading", 0, 0, 0, 0);
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FP37xmatrix8web__mbt17memory__selection33pdh__attachment__place__from__srcN6recordS3728 = new _M0TP37xmatrix8web__mbt17memory__selection18MbtAttachmentPlace("none", "", 0);
var _M0FPC28internal7strconv17parse__scientificN8exp__numS2376 = 0n;
var _M0FP37xmatrix8web__mbt17memory__selection22pdh__mark__to__elementN6constrS3848 = true;
var _M0FP37xmatrix8web__mbt17memory__selection22pdh__mark__to__elementN6constrS3849 = true;
var _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodesN6constrS3881 = true;
var _M0FP37xmatrix8web__mbt17memory__selection15json__get__boolN6constrS3411 = true;
var _M0FP37xmatrix8web__mbt17memory__selection15json__get__boolN6constrS3412 = false;
var _M0FP37xmatrix8web__mbt17memory__selection25pdh__convert__block__nodeN6constrS3978 = true;
var _M0FP37xmatrix8web__mbt17memory__selection30msm__find__focus__block__rangeN5tupleS4197 = { _0: false, _1: 0, _2: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection30msm__find__focus__block__rangeN5tupleS4198 = { _0: false, _1: 0, _2: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection28msm__prepare__section__sliceN5tupleS4257 = { _0: false, _1: 0, _2: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection28msm__prepare__section__sliceN5tupleS4258 = { _0: false, _1: 0, _2: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection27msm__compact__preview__textN6recordS4470 = new _M0TP37xmatrix8web__mbt17memory__selection23MbtCompactPreviewResult("", false);
var _M0FP37xmatrix8web__mbt17memory__selection20flm__assign__entriesN6constrS4955 = true;
var _M0FP37xmatrix8web__mbt17memory__selection20flm__assign__entriesN6constrS4956 = true;
var _M0FP37xmatrix8web__mbt17memory__selection20flm__assign__entriesN6constrS4957 = true;
var _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5193 = "running";
var _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5194 = "stopped";
var _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5195 = "missing";
var _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5196 = "error";
var _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5197 = "saving_session";
var _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5198 = "installing_cli";
var _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5199 = "checking_existing";
var _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5200 = "starting_service";
var _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5201 = "waiting_for_service";
var _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5202 = "spawning_daemon";
var _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5203 = "restarting";
var _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5204 = "starting_service";
var _M0FP37xmatrix8web__mbt17memory__selection28dsp__derive__setup__progressN6constrS5232 = "saving_session";
var _M0FP37xmatrix8web__mbt17memory__selection16cs__pos__offsetsN5tupleS5410 = { _0: false, _1: 0, _2: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection16cs__pos__offsetsN5tupleS5411 = { _0: false, _1: 0, _2: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection21cs__node__raw__boundsN5tupleS5676 = { _0: false, _1: 0, _2: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection30cs__tight__inline__raw__boundsN5tupleS5696 = { _0: false, _1: 0, _2: 0 };
var _M0FP37xmatrix8web__mbt17memory__selection25cs__collect__comment__idsN6constrS5652 = true;
var _M0FP37xmatrix8web__mbt17memory__selection15cs__wrap__visitN6constrS5605 = true;
var _M0FP37xmatrix8web__mbt17memory__selection15cs__wrap__visitN6constrS5606 = true;
var _M0FP37xmatrix8web__mbt17memory__selection38alc__launch__field__candidate__indicesN6constrS6386 = true;
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRPB5ArrayGRPC14json4JsonEEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGbEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPB18UninitializedArray12unsafe__blitGUiiEE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRPB5ArrayGRPC14json4JsonEEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGbE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGbEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGUiiEE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGUiiEE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGiE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGbE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGbE(dst, dst_offset, src, src_offset, blit_len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGUiiEE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGUiiEE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGbE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGbE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPC14byte4Byte7to__hexN14to__hex__digitS474(i) {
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
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS474((b / 16 | 0) & 255));
  if (16 === 0) {
    $panic();
  }
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS474((b % 16 | 0) & 255));
  const _p = _self;
  return _p.val;
}
function _M0IP016_24default__implPB2Eq10not__equalGObE(x, y) {
  return !_M0IPC16option6OptionPB2Eq5equalGbE(x, y);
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
    self.size_hint = _M0MPB4Iter4nextN6constrS514GUsRPC14json4JsonEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS513GUsRPC14json4JsonEE;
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
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS523GUsRPC14json4JsonEE;
  }
  return new _M0TPB4IterGUsRPC14json4JsonEE(f, size_hint$2);
}
function _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt17memory__selection26MbtEditedMemorySliceTargetE(length, value) {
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
function _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt17memory__selection19MbtFlowMemoryBucketE(length, value) {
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
function _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt17memory__selection20MbtBuiltSlashCommandE(length, value) {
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
function _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(length, value) {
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
function _M0MPC15array5Array8capacityGUiiEE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGbE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGUiiEE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGUiiEE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array14resize__bufferGbE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGbE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array7reallocGUiiEE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGUiiEE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGUiiEE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array7reallocGbE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGbE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGbE(self, new_cap);
}
function _M0MPC15array5Array4pushGUiiEE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGUiiEE(self, self.len + 1 | 0);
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
function _M0MPC15array5Array4pushGbE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGbE(self, self.len + 1 | 0);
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
function _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(array) {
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
function _M0MPC15array5Array20unsafe__make__uninitGiE(len) {
  return new _M0TPB5ArrayGiE(new Array(len), len);
}
function _M0IPC16option6OptionPB2Eq5equalGRPC14json4JsonE(self, other) {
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
      return _M0IPC14json4JsonPB2Eq5equal(_x, _y);
    }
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
function _M0MPC16option6Option6unwrapGOsE(self) {
  if (self.$tag === 0) {
    return $panic();
  } else {
    const _Some = self;
    return _Some._0;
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
function _M0FPB8new__mapGsiE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsiE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGsRPC14json4JsonE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsRPC14json4JsonE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGiRPB5ArrayGsEE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGiRPB5ArrayGsEE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGibE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGibE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGsbE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsbE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGsOsE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsOsE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0MPB3Map20add__entry__to__tailGiRPB5ArrayGsEE(self, idx, entry) {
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
function _M0MPB3Map20add__entry__to__tailGibE(self, idx, entry) {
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
function _M0MPB3Map20add__entry__to__tailGsOsE(self, idx, entry) {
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
function _M0MPB3Map20add__entry__to__tailGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, idx, entry) {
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
function _M0MPB3Map10set__entryGiRPB5ArrayGsEE(self, entry, new_idx) {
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
function _M0MPB3Map10set__entryGibE(self, entry, new_idx) {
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
function _M0MPB3Map10set__entryGsOsE(self, entry, new_idx) {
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
function _M0MPB3Map10set__entryGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, entry, new_idx) {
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
function _M0MPB3Map10push__awayGiRPB5ArrayGsEE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGiRPB5ArrayGsEE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGiRPB5ArrayGsEE(self, entry$2, idx$2);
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
function _M0MPB3Map10push__awayGibE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGibE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGibE(self, entry$2, idx$2);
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
function _M0MPB3Map10push__awayGsOsE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGsOsE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGsOsE(self, entry$2, idx$2);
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
function _M0MPB3Map10push__awayGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, entry$2, idx$2);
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
function _M0MPB3Map20rehash__place__entryGiRPB5ArrayGsEE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGiRPB5ArrayGsEE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGiRPB5ArrayGsEE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGiRPB5ArrayGsEE(self, idx, outer);
        return undefined;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGibE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGibE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGibE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGibE(self, idx, outer);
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
function _M0MPB3Map20rehash__place__entryGsOsE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGsOsE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGsOsE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGsOsE(self, idx, outer);
        return undefined;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, idx, outer);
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
function _M0MPB3Map4growGiRPB5ArrayGsEE(self) {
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
      _M0MPB3Map20rehash__place__entryGiRPB5ArrayGsEE(self, _e);
      _tmp = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map4growGibE(self) {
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
      _M0MPB3Map20rehash__place__entryGibE(self, _e);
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
function _M0MPB3Map4growGsOsE(self) {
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
      _M0MPB3Map20rehash__place__entryGsOsE(self, _e);
      _tmp = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map4growGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self) {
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
      _M0MPB3Map20rehash__place__entryGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, _e);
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
function _M0MPB3Map15set__with__hashGssE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGssE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGssE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGiRPB5ArrayGsEE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGiRPB5ArrayGsEE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGiRPB5ArrayGsEE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGiRPB5ArrayGsEE(self, idx, entry);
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
          _M0MPB3Map4growGiRPB5ArrayGsEE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGiRPB5ArrayGsEE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGiRPB5ArrayGsEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGiRPB5ArrayGsEE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGibE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGibE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGibE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGibE(self, idx, entry);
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
          _M0MPB3Map4growGibE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGibE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGibE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGibE(self, idx, entry);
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
function _M0MPB3Map15set__with__hashGsRPB5ArrayGsEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB5ArrayGsEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB5ArrayGsEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRPB5ArrayGiEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB5ArrayGiEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB5ArrayGiEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsOsE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGsOsE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsOsE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGsOsE(self, idx, entry);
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
          _M0MPB3Map4growGsOsE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGsOsE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsOsE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsOsE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, idx, entry);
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
          _M0MPB3Map4growGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, idx, entry);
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
function _M0MPB3Map3setGsRPC14json4JsonE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGssE(self, key, value) {
  _M0MPB3Map15set__with__hashGssE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGiRPB5ArrayGsEE(self, key, value) {
  _M0MPB3Map15set__with__hashGiRPB5ArrayGsEE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
}
function _M0MPB3Map3setGibE(self, key, value) {
  _M0MPB3Map15set__with__hashGibE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGsEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGsEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGiEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGiEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsOsE(self, key, value) {
  _M0MPB3Map15set__with__hashGsOsE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, key, value) {
  _M0MPB3Map15set__with__hashGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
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
  const m = _M0FPB8new__mapGsRPC14json4JsonE(capacity$2);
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
function _M0MPB3Map3MapGiRPB5ArrayGsEE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGiRPB5ArrayGsEE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGiRPB5ArrayGsEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGibE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGibE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGibE(m, e._0, e._1);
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
function _M0MPB3Map3MapGsRPB5ArrayGsEE(arr, capacity) {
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
      _M0MPB3Map3setGsRPB5ArrayGsEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRPB5ArrayGiEE(arr, capacity) {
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
      _M0MPB3Map3setGsRPB5ArrayGiEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsOsE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsOsE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsOsE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(m, e._0, e._1);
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
function _M0MPB3Map3getGiRPB5ArrayGsEE(self, key) {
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
function _M0MPB3Map3getGibE(self, key) {
  const hash = _M0IPC13int3IntPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return -1;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return _entry.value;
      }
      if (i > _entry.psl) {
        return -1;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3getGsbE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return -1;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return _entry.value;
      }
      if (i > _entry.psl) {
        return -1;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3getGsRPB5ArrayGsEE(self, key) {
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
function _M0MPB3Map3getGsRPB5ArrayGiEE(self, key) {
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
function _M0MPB3Map3getGsOsE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return _M0DTPC16option6OptionGOsE4None__;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return new _M0DTPC16option6OptionGOsE4Some(_entry.value);
      }
      if (i > _entry.psl) {
        return _M0DTPC16option6OptionGOsE4None__;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3getGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(self, key) {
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
function _M0MPB3Map12contains__kvGsRPC14json4JsonE(self, key, value) {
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
      if (_entry.hash === hash && (_entry.key === key && _M0IPC14json4JsonPB2Eq5equal(_entry.value, value))) {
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
function _M0IPB3MapPB2Eq5equalGsRPC14json4JsonE(self, that) {
  if (self.size === that.size) {
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(self);
    while (true) {
      const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind === undefined) {
        return true;
      } else {
        const _Some = _bind;
        const _x = _Some;
        const _k = _x._0;
        const _v = _x._1;
        if (_M0MPB3Map12contains__kvGsRPC14json4JsonE(that, _k, _v)) {
        } else {
          return false;
        }
        continue;
      }
    }
  } else {
    return false;
  }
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
function _M0IPC13int3IntPB4Hash4hash(self) {
  const acc = (((_M0FPB4seed >>> 0) + (374761393 >>> 0) | 0) >>> 0) + (4 >>> 0) | 0;
  return _M0FPB13finalize__acc(_M0FPB13consume4__acc(acc, self));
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
function _M0MPC15array12MutArrayView4swapGiE(arr, i, j) {
  const temp = arr.buf[arr.start + i | 0];
  arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
  arr.buf[arr.start + j | 0] = temp;
}
function _M0MPC15array12MutArrayView4swapGsE(arr, i, j) {
  const temp = arr.buf[arr.start + i | 0];
  arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
  arr.buf[arr.start + j | 0] = temp;
}
function _M0MPC15array12MutArrayView5sliceGiE(arr, start, end) {
  const _bind = arr.end - arr.start | 0;
  if (start < 0 || (start > end || end > _bind)) {
    $panic();
  }
  return new _M0TPB12MutArrayViewGiE(arr.buf, start + arr.start | 0, end + arr.start | 0);
}
function _M0MPC15array12MutArrayView5sliceGsE(arr, start, end) {
  const _bind = arr.end - arr.start | 0;
  if (start < 0 || (start > end || end > _bind)) {
    $panic();
  }
  return new _M0TPB12MutArrayViewGsE(arr.buf, start + arr.start | 0, end + arr.start | 0);
}
function _M0MPC15array12MutArrayView14rev__in__placeGiE(arr) {
  const len = arr.end - arr.start | 0;
  if (2 === 0) {
    $panic();
  }
  const mid_len = len / 2 | 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < mid_len) {
      const j = (len - i | 0) - 1 | 0;
      const temp = arr.buf[arr.start + i | 0];
      arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
      arr.buf[arr.start + j | 0] = temp;
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0MPC15array12MutArrayView14rev__in__placeGsE(arr) {
  const len = arr.end - arr.start | 0;
  if (2 === 0) {
    $panic();
  }
  const mid_len = len / 2 | 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < mid_len) {
      const j = (len - i | 0) - 1 | 0;
      const temp = arr.buf[arr.start + i | 0];
      arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
      arr.buf[arr.start + j | 0] = temp;
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB17fixed__get__limit(len) {
  let _tmp = len;
  let _tmp$2 = 0;
  while (true) {
    const len$2 = _tmp;
    const limit = _tmp$2;
    if (len$2 > 0) {
      if (2 === 0) {
        $panic();
      }
      _tmp = len$2 / 2 | 0;
      _tmp$2 = limit + 1 | 0;
      continue;
    } else {
      return limit;
    }
  }
}
function _M0FPB19fixed__bubble__sortGiE(arr) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j > 0 && arr.buf[arr.start + (j - 1 | 0) | 0] > arr.buf[arr.start + j | 0]) {
          _M0MPC15array12MutArrayView4swapGiE(arr, j, j - 1 | 0);
          _tmp$2 = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB20fixed__choose__pivotN7sort__2S1961GiE(_env, a, b) {
  const arr = _env._1;
  const swaps = _env._0;
  if (arr.buf[arr.start + a | 0] > arr.buf[arr.start + b | 0]) {
    _M0MPC15array12MutArrayView4swapGiE(arr, a, b);
    swaps.val = swaps.val + 1 | 0;
    return;
  } else {
    return;
  }
}
function _M0FPB20fixed__choose__pivotN7sort__3S1962GiE(_env, a, b, c) {
  _M0FPB20fixed__choose__pivotN7sort__2S1961GiE(_env, a, b);
  _M0FPB20fixed__choose__pivotN7sort__2S1961GiE(_env, b, c);
  _M0FPB20fixed__choose__pivotN7sort__2S1961GiE(_env, a, b);
}
function _M0FPB20fixed__choose__pivotGiE(arr) {
  const len = arr.end - arr.start | 0;
  const swaps = new _M0TPB8MutLocalGiE(0);
  if (4 === 0) {
    $panic();
  }
  const b = Math.imul(len / 4 | 0, 2) | 0;
  if (len >= 8) {
    if (4 === 0) {
      $panic();
    }
    const a = Math.imul(len / 4 | 0, 1) | 0;
    if (4 === 0) {
      $panic();
    }
    const c = Math.imul(len / 4 | 0, 3) | 0;
    const _env = { _0: swaps, _1: arr };
    if (len > 50) {
      _M0FPB20fixed__choose__pivotN7sort__3S1962GiE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB20fixed__choose__pivotN7sort__3S1962GiE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB20fixed__choose__pivotN7sort__3S1962GiE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB20fixed__choose__pivotN7sort__3S1962GiE(_env, a, b, c);
  }
  if (swaps.val === 12) {
    _M0MPC15array12MutArrayView14rev__in__placeGiE(arr);
    return { _0: (len - b | 0) - 1 | 0, _1: true };
  } else {
    return { _0: b, _1: swaps.val === 0 };
  }
}
function _M0FPB17fixed__sift__downGiE(arr, index) {
  const len = arr.end - arr.start | 0;
  let _tmp = index;
  let _tmp$2 = (Math.imul(index, 2) | 0) + 1 | 0;
  while (true) {
    const index$2 = _tmp;
    const child = _tmp$2;
    if (child < len) {
      const child$2 = (child + 1 | 0) < len && arr.buf[arr.start + child | 0] < arr.buf[arr.start + (child + 1 | 0) | 0] ? child + 1 | 0 : child;
      if (arr.buf[arr.start + index$2 | 0] >= arr.buf[arr.start + child$2 | 0]) {
        return undefined;
      }
      _M0MPC15array12MutArrayView4swapGiE(arr, index$2, child$2);
      _tmp = child$2;
      _tmp$2 = (Math.imul(child$2, 2) | 0) + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB17fixed__heap__sortGiE(arr) {
  const len = arr.end - arr.start | 0;
  if (2 === 0) {
    $panic();
  }
  const _bind = len / 2 | 0;
  let _tmp = _bind - 1 | 0;
  let _tmp$2 = _bind > 0;
  while (true) {
    const i = _tmp;
    const _more = _tmp$2;
    if (_more) {
      _M0FPB17fixed__sift__downGiE(arr, i);
      _tmp = i - 1 | 0;
      _tmp$2 = i > 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3 = len - 1 | 0;
  let _tmp$4 = len > 1;
  while (true) {
    const i = _tmp$3;
    const _more = _tmp$4;
    if (_more) {
      _M0MPC15array12MutArrayView4swapGiE(arr, 0, i);
      _M0FPB17fixed__sift__downGiE(_M0MPC15array12MutArrayView5sliceGiE(arr, 0, i), 0);
      _tmp$3 = i - 1 | 0;
      _tmp$4 = i > 1;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB16fixed__partitionGiE(arr, pivot_index) {
  _M0MPC15array12MutArrayView4swapGiE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
  const pivot = arr.buf[arr.start + ((arr.end - arr.start | 0) - 1 | 0) | 0];
  const _bind = (arr.end - arr.start | 0) - 1 | 0;
  let _tmp = 0;
  let _tmp$2 = 0;
  let _tmp$3 = true;
  while (true) {
    const j = _tmp;
    const i = _tmp$2;
    const partitioned = _tmp$3;
    if (j < _bind) {
      if (arr.buf[arr.start + j | 0] < pivot) {
        if (i !== j) {
          _M0MPC15array12MutArrayView4swapGiE(arr, i, j);
          _tmp = j + 1 | 0;
          _tmp$2 = i + 1 | 0;
          _tmp$3 = false;
          continue;
        } else {
          _tmp = j + 1 | 0;
          _tmp$2 = i + 1 | 0;
          continue;
        }
      } else {
        _tmp = j + 1 | 0;
        continue;
      }
    } else {
      _M0MPC15array12MutArrayView4swapGiE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
      return { _0: i, _1: partitioned };
    }
  }
}
function _M0FPB24fixed__try__bubble__sortGiE(arr) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp;
    const tries = _tmp$2;
    if (i < _bind) {
      let sorted;
      let _tmp$3 = i;
      let _tmp$4 = true;
      while (true) {
        const j = _tmp$3;
        const sorted$2 = _tmp$4;
        if (j > 0 && arr.buf[arr.start + (j - 1 | 0) | 0] > arr.buf[arr.start + j | 0]) {
          _M0MPC15array12MutArrayView4swapGiE(arr, j, j - 1 | 0);
          _tmp$3 = j - 1 | 0;
          _tmp$4 = false;
          continue;
        } else {
          sorted = sorted$2;
          break;
        }
      }
      if (!sorted) {
        const tries$2 = tries + 1 | 0;
        if (tries$2 > 8) {
          return false;
        }
        _tmp = i + 1 | 0;
        _tmp$2 = tries$2;
        continue;
      } else {
        _tmp = i + 1 | 0;
        continue;
      }
    } else {
      return true;
    }
  }
}
function _M0FPB18fixed__quick__sortGiE(arr, pred, limit) {
  let _tmp = limit;
  let _tmp$2 = arr;
  let _tmp$3 = pred;
  let _tmp$4 = true;
  let _tmp$5 = true;
  while (true) {
    const limit$2 = _tmp;
    const arr$2 = _tmp$2;
    const pred$2 = _tmp$3;
    const was_partitioned = _tmp$4;
    const balanced = _tmp$5;
    const len = arr$2.end - arr$2.start | 0;
    if (len <= 16) {
      if (len >= 2) {
        _M0FPB19fixed__bubble__sortGiE(arr$2);
      }
      return undefined;
    }
    if (limit$2 === 0) {
      _M0FPB17fixed__heap__sortGiE(arr$2);
      return undefined;
    }
    const _bind = _M0FPB20fixed__choose__pivotGiE(arr$2);
    const _pivot_index = _bind._0;
    const _likely_sorted = _bind._1;
    if (was_partitioned && (balanced && _likely_sorted)) {
      if (_M0FPB24fixed__try__bubble__sortGiE(arr$2)) {
        return undefined;
      }
    }
    const _bind$2 = _M0FPB16fixed__partitionGiE(arr$2, _pivot_index);
    const _pivot = _bind$2._0;
    const _partitioned = _bind$2._1;
    const _p = len - _pivot | 0;
    const _tmp$6 = _pivot > _p ? _p : _pivot;
    if (8 === 0) {
      $panic();
    }
    const balanced$2 = _tmp$6 >= (len / 8 | 0);
    const limit$3 = !balanced$2 ? limit$2 - 1 | 0 : limit$2;
    if (pred$2 === undefined) {
    } else {
      const _Some = pred$2;
      const _p$2 = _Some;
      if (_p$2 === arr$2.buf[arr$2.start + _pivot | 0]) {
        let i;
        let _tmp$7 = _pivot;
        while (true) {
          const i$2 = _tmp$7;
          if (i$2 < len && _p$2 === arr$2.buf[arr$2.start + i$2 | 0]) {
            _tmp$7 = i$2 + 1 | 0;
            continue;
          } else {
            i = i$2;
            break;
          }
        }
        _tmp = limit$3;
        _tmp$2 = _M0MPC15array12MutArrayView5sliceGiE(arr$2, i, len);
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
    const left = _M0MPC15array12MutArrayView5sliceGiE(arr$2, 0, _pivot);
    const right = _M0MPC15array12MutArrayView5sliceGiE(arr$2, _pivot + 1 | 0, len);
    if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
      _M0FPB18fixed__quick__sortGiE(left, pred$2, limit$3);
      _tmp = limit$3;
      _tmp$2 = right;
      _tmp$3 = arr$2.buf[arr$2.start + _pivot | 0];
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    } else {
      _M0FPB18fixed__quick__sortGiE(right, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
      _tmp = limit$3;
      _tmp$2 = left;
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    }
  }
}
function _M0MPC15array12MutArrayView4sortGiE(self) {
  _M0FPB18fixed__quick__sortGiE(self, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
}
function _M0FPB23fixed__bubble__sort__byGiE(arr, cmp) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGiE(arr, j, j - 1 | 0);
          _tmp$2 = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB23fixed__bubble__sort__byGsE(arr, cmp) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGsE(arr, j, j - 1 | 0);
          _tmp$2 = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB24fixed__choose__pivot__byN7sort__2S2053GiE(_env, a, b) {
  const swaps = _env._2;
  const cmp = _env._1;
  const arr = _env._0;
  if (cmp(arr.buf[arr.start + a | 0], arr.buf[arr.start + b | 0]) > 0) {
    _M0MPC15array12MutArrayView4swapGiE(arr, a, b);
    swaps.val = swaps.val + 1 | 0;
    return;
  } else {
    return;
  }
}
function _M0FPB24fixed__choose__pivot__byN7sort__3S2054GiE(_env, a, b, c) {
  _M0FPB24fixed__choose__pivot__byN7sort__2S2053GiE(_env, a, b);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2053GiE(_env, b, c);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2053GiE(_env, a, b);
}
function _M0FPB24fixed__choose__pivot__byN7sort__2S2073GsE(_env, a, b) {
  const swaps = _env._2;
  const cmp = _env._1;
  const arr = _env._0;
  if (cmp(arr.buf[arr.start + a | 0], arr.buf[arr.start + b | 0]) > 0) {
    _M0MPC15array12MutArrayView4swapGsE(arr, a, b);
    swaps.val = swaps.val + 1 | 0;
    return;
  } else {
    return;
  }
}
function _M0FPB24fixed__choose__pivot__byN7sort__3S2074GsE(_env, a, b, c) {
  _M0FPB24fixed__choose__pivot__byN7sort__2S2073GsE(_env, a, b);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2073GsE(_env, b, c);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2073GsE(_env, a, b);
}
function _M0FPB24fixed__choose__pivot__byGiE(arr, cmp) {
  const len = arr.end - arr.start | 0;
  const swaps = new _M0TPB8MutLocalGiE(0);
  if (4 === 0) {
    $panic();
  }
  const b = Math.imul(len / 4 | 0, 2) | 0;
  if (len >= 8) {
    if (4 === 0) {
      $panic();
    }
    const a = Math.imul(len / 4 | 0, 1) | 0;
    if (4 === 0) {
      $panic();
    }
    const c = Math.imul(len / 4 | 0, 3) | 0;
    const _env = { _0: arr, _1: cmp, _2: swaps };
    if (len > 50) {
      _M0FPB24fixed__choose__pivot__byN7sort__3S2054GiE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2054GiE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2054GiE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB24fixed__choose__pivot__byN7sort__3S2054GiE(_env, a, b, c);
  }
  if (swaps.val === 12) {
    _M0MPC15array12MutArrayView14rev__in__placeGiE(arr);
    return { _0: (len - b | 0) - 1 | 0, _1: true };
  } else {
    return { _0: b, _1: swaps.val === 0 };
  }
}
function _M0FPB24fixed__choose__pivot__byGsE(arr, cmp) {
  const len = arr.end - arr.start | 0;
  const swaps = new _M0TPB8MutLocalGiE(0);
  if (4 === 0) {
    $panic();
  }
  const b = Math.imul(len / 4 | 0, 2) | 0;
  if (len >= 8) {
    if (4 === 0) {
      $panic();
    }
    const a = Math.imul(len / 4 | 0, 1) | 0;
    if (4 === 0) {
      $panic();
    }
    const c = Math.imul(len / 4 | 0, 3) | 0;
    const _env = { _0: arr, _1: cmp, _2: swaps };
    if (len > 50) {
      _M0FPB24fixed__choose__pivot__byN7sort__3S2074GsE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2074GsE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2074GsE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB24fixed__choose__pivot__byN7sort__3S2074GsE(_env, a, b, c);
  }
  if (swaps.val === 12) {
    _M0MPC15array12MutArrayView14rev__in__placeGsE(arr);
    return { _0: (len - b | 0) - 1 | 0, _1: true };
  } else {
    return { _0: b, _1: swaps.val === 0 };
  }
}
function _M0FPB21fixed__sift__down__byGiE(arr, index, cmp) {
  const len = arr.end - arr.start | 0;
  let _tmp = index;
  let _tmp$2 = (Math.imul(index, 2) | 0) + 1 | 0;
  while (true) {
    const index$2 = _tmp;
    const child = _tmp$2;
    if (child < len) {
      const child$2 = (child + 1 | 0) < len && cmp(arr.buf[arr.start + child | 0], arr.buf[arr.start + (child + 1 | 0) | 0]) < 0 ? child + 1 | 0 : child;
      if (cmp(arr.buf[arr.start + index$2 | 0], arr.buf[arr.start + child$2 | 0]) >= 0) {
        return undefined;
      }
      _M0MPC15array12MutArrayView4swapGiE(arr, index$2, child$2);
      _tmp = child$2;
      _tmp$2 = (Math.imul(child$2, 2) | 0) + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB21fixed__sift__down__byGsE(arr, index, cmp) {
  const len = arr.end - arr.start | 0;
  let _tmp = index;
  let _tmp$2 = (Math.imul(index, 2) | 0) + 1 | 0;
  while (true) {
    const index$2 = _tmp;
    const child = _tmp$2;
    if (child < len) {
      const child$2 = (child + 1 | 0) < len && cmp(arr.buf[arr.start + child | 0], arr.buf[arr.start + (child + 1 | 0) | 0]) < 0 ? child + 1 | 0 : child;
      if (cmp(arr.buf[arr.start + index$2 | 0], arr.buf[arr.start + child$2 | 0]) >= 0) {
        return undefined;
      }
      _M0MPC15array12MutArrayView4swapGsE(arr, index$2, child$2);
      _tmp = child$2;
      _tmp$2 = (Math.imul(child$2, 2) | 0) + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB21fixed__heap__sort__byGiE(arr, cmp) {
  const len = arr.end - arr.start | 0;
  if (2 === 0) {
    $panic();
  }
  const _bind = len / 2 | 0;
  let _tmp = _bind - 1 | 0;
  let _tmp$2 = _bind > 0;
  while (true) {
    const i = _tmp;
    const _more = _tmp$2;
    if (_more) {
      _M0FPB21fixed__sift__down__byGiE(arr, i, cmp);
      _tmp = i - 1 | 0;
      _tmp$2 = i > 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3 = len - 1 | 0;
  let _tmp$4 = len > 1;
  while (true) {
    const i = _tmp$3;
    const _more = _tmp$4;
    if (_more) {
      _M0MPC15array12MutArrayView4swapGiE(arr, 0, i);
      _M0FPB21fixed__sift__down__byGiE(_M0MPC15array12MutArrayView5sliceGiE(arr, 0, i), 0, cmp);
      _tmp$3 = i - 1 | 0;
      _tmp$4 = i > 1;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB21fixed__heap__sort__byGsE(arr, cmp) {
  const len = arr.end - arr.start | 0;
  if (2 === 0) {
    $panic();
  }
  const _bind = len / 2 | 0;
  let _tmp = _bind - 1 | 0;
  let _tmp$2 = _bind > 0;
  while (true) {
    const i = _tmp;
    const _more = _tmp$2;
    if (_more) {
      _M0FPB21fixed__sift__down__byGsE(arr, i, cmp);
      _tmp = i - 1 | 0;
      _tmp$2 = i > 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3 = len - 1 | 0;
  let _tmp$4 = len > 1;
  while (true) {
    const i = _tmp$3;
    const _more = _tmp$4;
    if (_more) {
      _M0MPC15array12MutArrayView4swapGsE(arr, 0, i);
      _M0FPB21fixed__sift__down__byGsE(_M0MPC15array12MutArrayView5sliceGsE(arr, 0, i), 0, cmp);
      _tmp$3 = i - 1 | 0;
      _tmp$4 = i > 1;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB20fixed__partition__byGiE(arr, cmp, pivot_index) {
  _M0MPC15array12MutArrayView4swapGiE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
  const pivot = arr.buf[arr.start + ((arr.end - arr.start | 0) - 1 | 0) | 0];
  const _bind = (arr.end - arr.start | 0) - 1 | 0;
  let _tmp = 0;
  let _tmp$2 = 0;
  let _tmp$3 = true;
  while (true) {
    const j = _tmp;
    const i = _tmp$2;
    const partitioned = _tmp$3;
    if (j < _bind) {
      if (cmp(arr.buf[arr.start + j | 0], pivot) < 0) {
        if (i !== j) {
          _M0MPC15array12MutArrayView4swapGiE(arr, i, j);
          _tmp = j + 1 | 0;
          _tmp$2 = i + 1 | 0;
          _tmp$3 = false;
          continue;
        } else {
          _tmp = j + 1 | 0;
          _tmp$2 = i + 1 | 0;
          continue;
        }
      } else {
        _tmp = j + 1 | 0;
        continue;
      }
    } else {
      _M0MPC15array12MutArrayView4swapGiE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
      return { _0: i, _1: partitioned };
    }
  }
}
function _M0FPB20fixed__partition__byGsE(arr, cmp, pivot_index) {
  _M0MPC15array12MutArrayView4swapGsE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
  const pivot = arr.buf[arr.start + ((arr.end - arr.start | 0) - 1 | 0) | 0];
  const _bind = (arr.end - arr.start | 0) - 1 | 0;
  let _tmp = 0;
  let _tmp$2 = 0;
  let _tmp$3 = true;
  while (true) {
    const j = _tmp;
    const i = _tmp$2;
    const partitioned = _tmp$3;
    if (j < _bind) {
      if (cmp(arr.buf[arr.start + j | 0], pivot) < 0) {
        if (i !== j) {
          _M0MPC15array12MutArrayView4swapGsE(arr, i, j);
          _tmp = j + 1 | 0;
          _tmp$2 = i + 1 | 0;
          _tmp$3 = false;
          continue;
        } else {
          _tmp = j + 1 | 0;
          _tmp$2 = i + 1 | 0;
          continue;
        }
      } else {
        _tmp = j + 1 | 0;
        continue;
      }
    } else {
      _M0MPC15array12MutArrayView4swapGsE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
      return { _0: i, _1: partitioned };
    }
  }
}
function _M0FPB28fixed__try__bubble__sort__byGiE(arr, cmp) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp;
    const tries = _tmp$2;
    if (i < _bind) {
      let sorted;
      let _tmp$3 = i;
      let _tmp$4 = true;
      while (true) {
        const j = _tmp$3;
        const sorted$2 = _tmp$4;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGiE(arr, j, j - 1 | 0);
          _tmp$3 = j - 1 | 0;
          _tmp$4 = false;
          continue;
        } else {
          sorted = sorted$2;
          break;
        }
      }
      if (!sorted) {
        const tries$2 = tries + 1 | 0;
        if (tries$2 > 8) {
          return false;
        }
        _tmp = i + 1 | 0;
        _tmp$2 = tries$2;
        continue;
      } else {
        _tmp = i + 1 | 0;
        continue;
      }
    } else {
      return true;
    }
  }
}
function _M0FPB28fixed__try__bubble__sort__byGsE(arr, cmp) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp;
    const tries = _tmp$2;
    if (i < _bind) {
      let sorted;
      let _tmp$3 = i;
      let _tmp$4 = true;
      while (true) {
        const j = _tmp$3;
        const sorted$2 = _tmp$4;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGsE(arr, j, j - 1 | 0);
          _tmp$3 = j - 1 | 0;
          _tmp$4 = false;
          continue;
        } else {
          sorted = sorted$2;
          break;
        }
      }
      if (!sorted) {
        const tries$2 = tries + 1 | 0;
        if (tries$2 > 8) {
          return false;
        }
        _tmp = i + 1 | 0;
        _tmp$2 = tries$2;
        continue;
      } else {
        _tmp = i + 1 | 0;
        continue;
      }
    } else {
      return true;
    }
  }
}
function _M0FPB22fixed__quick__sort__byGiE(arr, cmp, pred, limit) {
  let _tmp = limit;
  let _tmp$2 = arr;
  let _tmp$3 = pred;
  let _tmp$4 = true;
  let _tmp$5 = true;
  while (true) {
    const limit$2 = _tmp;
    const arr$2 = _tmp$2;
    const pred$2 = _tmp$3;
    const was_partitioned = _tmp$4;
    const balanced = _tmp$5;
    const len = arr$2.end - arr$2.start | 0;
    if (len <= 16) {
      if (len >= 2) {
        _M0FPB23fixed__bubble__sort__byGiE(arr$2, cmp);
      }
      return undefined;
    }
    if (limit$2 === 0) {
      _M0FPB21fixed__heap__sort__byGiE(arr$2, cmp);
      return undefined;
    }
    const _bind = _M0FPB24fixed__choose__pivot__byGiE(arr$2, cmp);
    const _pivot_index = _bind._0;
    const _likely_sorted = _bind._1;
    if (was_partitioned && (balanced && _likely_sorted)) {
      if (_M0FPB28fixed__try__bubble__sort__byGiE(arr$2, cmp)) {
        return undefined;
      }
    }
    const _bind$2 = _M0FPB20fixed__partition__byGiE(arr$2, cmp, _pivot_index);
    const _pivot = _bind$2._0;
    const _partitioned = _bind$2._1;
    const _p = len - _pivot | 0;
    const _tmp$6 = _pivot > _p ? _p : _pivot;
    if (8 === 0) {
      $panic();
    }
    const balanced$2 = _tmp$6 >= (len / 8 | 0);
    const limit$3 = !balanced$2 ? limit$2 - 1 | 0 : limit$2;
    if (pred$2 === undefined) {
    } else {
      const _Some = pred$2;
      const _p$2 = _Some;
      if (cmp(_p$2, arr$2.buf[arr$2.start + _pivot | 0]) === 0) {
        let i;
        let _tmp$7 = _pivot;
        while (true) {
          const i$2 = _tmp$7;
          if (i$2 < len && cmp(_p$2, arr$2.buf[arr$2.start + i$2 | 0]) === 0) {
            _tmp$7 = i$2 + 1 | 0;
            continue;
          } else {
            i = i$2;
            break;
          }
        }
        _tmp = limit$3;
        _tmp$2 = _M0MPC15array12MutArrayView5sliceGiE(arr$2, i, len);
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
    const left = _M0MPC15array12MutArrayView5sliceGiE(arr$2, 0, _pivot);
    const right = _M0MPC15array12MutArrayView5sliceGiE(arr$2, _pivot + 1 | 0, len);
    if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
      _M0FPB22fixed__quick__sort__byGiE(left, cmp, pred$2, limit$3);
      _tmp = limit$3;
      _tmp$2 = right;
      _tmp$3 = arr$2.buf[arr$2.start + _pivot | 0];
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    } else {
      _M0FPB22fixed__quick__sort__byGiE(right, cmp, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
      _tmp = limit$3;
      _tmp$2 = left;
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    }
  }
}
function _M0FPB22fixed__quick__sort__byGsE(arr, cmp, pred, limit) {
  let _tmp = limit;
  let _tmp$2 = arr;
  let _tmp$3 = pred;
  let _tmp$4 = true;
  let _tmp$5 = true;
  while (true) {
    const limit$2 = _tmp;
    const arr$2 = _tmp$2;
    const pred$2 = _tmp$3;
    const was_partitioned = _tmp$4;
    const balanced = _tmp$5;
    const len = arr$2.end - arr$2.start | 0;
    if (len <= 16) {
      if (len >= 2) {
        _M0FPB23fixed__bubble__sort__byGsE(arr$2, cmp);
      }
      return undefined;
    }
    if (limit$2 === 0) {
      _M0FPB21fixed__heap__sort__byGsE(arr$2, cmp);
      return undefined;
    }
    const _bind = _M0FPB24fixed__choose__pivot__byGsE(arr$2, cmp);
    const _pivot_index = _bind._0;
    const _likely_sorted = _bind._1;
    if (was_partitioned && (balanced && _likely_sorted)) {
      if (_M0FPB28fixed__try__bubble__sort__byGsE(arr$2, cmp)) {
        return undefined;
      }
    }
    const _bind$2 = _M0FPB20fixed__partition__byGsE(arr$2, cmp, _pivot_index);
    const _pivot = _bind$2._0;
    const _partitioned = _bind$2._1;
    const _p = len - _pivot | 0;
    const _tmp$6 = _pivot > _p ? _p : _pivot;
    if (8 === 0) {
      $panic();
    }
    const balanced$2 = _tmp$6 >= (len / 8 | 0);
    const limit$3 = !balanced$2 ? limit$2 - 1 | 0 : limit$2;
    if (pred$2 === undefined) {
    } else {
      const _Some = pred$2;
      const _p$2 = _Some;
      if (cmp(_p$2, arr$2.buf[arr$2.start + _pivot | 0]) === 0) {
        let i;
        let _tmp$7 = _pivot;
        while (true) {
          const i$2 = _tmp$7;
          if (i$2 < len && cmp(_p$2, arr$2.buf[arr$2.start + i$2 | 0]) === 0) {
            _tmp$7 = i$2 + 1 | 0;
            continue;
          } else {
            i = i$2;
            break;
          }
        }
        _tmp = limit$3;
        _tmp$2 = _M0MPC15array12MutArrayView5sliceGsE(arr$2, i, len);
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
    const left = _M0MPC15array12MutArrayView5sliceGsE(arr$2, 0, _pivot);
    const right = _M0MPC15array12MutArrayView5sliceGsE(arr$2, _pivot + 1 | 0, len);
    if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
      _M0FPB22fixed__quick__sort__byGsE(left, cmp, pred$2, limit$3);
      _tmp = limit$3;
      _tmp$2 = right;
      _tmp$3 = arr$2.buf[arr$2.start + _pivot | 0];
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    } else {
      _M0FPB22fixed__quick__sort__byGsE(right, cmp, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
      _tmp = limit$3;
      _tmp$2 = left;
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    }
  }
}
function _M0MPC15array12MutArrayView8sort__byGiE(self, cmp) {
  _M0FPB22fixed__quick__sort__byGiE(self, cmp, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
}
function _M0MPC15array12MutArrayView8sort__byGsE(self, cmp) {
  _M0FPB22fixed__quick__sort__byGsE(self, cmp, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
}
function _M0MPC15array5Array4sortGiE(self) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView4sortGiE(new _M0TPB12MutArrayViewGiE(self.buf, 0, _bind));
}
function _M0MPC15array5Array8sort__byGiE(self, cmp) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView8sort__byGiE(new _M0TPB12MutArrayViewGiE(self.buf, 0, _bind), cmp);
}
function _M0MPC15array5Array8sort__byGsE(self, cmp) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView8sort__byGsE(new _M0TPB12MutArrayViewGsE(self.buf, 0, _bind), cmp);
}
function _M0MPC15array5Array3popGRPB3MapGsRPC14json4JsonEE(self) {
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
function _M0IPC15array5ArrayPB2Eq5equalGRPC14json4JsonE(self, other) {
  const self_len = self.len;
  const other_len = other.len;
  if (self_len === other_len) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < self_len) {
        if (_M0IPC14json4JsonPB2Eq5equal(self.buf[i], other.buf[i])) {
        } else {
          return false;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return true;
      }
    }
  } else {
    return false;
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS2376, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS2504;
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
function _M0IPC14json4JsonPB2Eq5equal(a, b) {
  switch (a.$tag) {
    case 0: {
      if (b.$tag === 0) {
        return true;
      } else {
        return false;
      }
    }
    case 1: {
      if (b.$tag === 1) {
        return true;
      } else {
        return false;
      }
    }
    case 2: {
      if (b.$tag === 2) {
        return true;
      } else {
        return false;
      }
    }
    case 3: {
      const _Number = a;
      const _a_num = _Number._0;
      if (b.$tag === 3) {
        const _Number$2 = b;
        const _b_num = _Number$2._0;
        return _a_num === _b_num;
      } else {
        return false;
      }
    }
    case 4: {
      const _String = a;
      const _a_str = _String._0;
      if (b.$tag === 4) {
        const _String$2 = b;
        const _b_str = _String$2._0;
        return _a_str === _b_str;
      } else {
        return false;
      }
    }
    case 5: {
      const _Array = a;
      const _a_arr = _Array._0;
      if (b.$tag === 5) {
        const _Array$2 = b;
        const _b_arr = _Array$2._0;
        return _M0IPC15array5ArrayPB2Eq5equalGRPC14json4JsonE(_a_arr, _b_arr);
      } else {
        return false;
      }
    }
    default: {
      const _Object = a;
      const _a_obj = _Object._0;
      if (b.$tag === 6) {
        const _Object$2 = b;
        const _b_obj = _Object$2._0;
        return _M0IPB3MapPB2Eq5equalGsRPC14json4JsonE(_a_obj, _b_obj);
      } else {
        return false;
      }
    }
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
    return _M0FPC14json12checked__mulN6constrS2803;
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
          _M0MPC15array5Array4pushGUiiEE(_vec, value$2);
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
    _M0MPC15array5Array4pushGUiiEE(vec, value);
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
        _M0MPC15array5Array4pushGUiiEE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGUiiEE(cache, "\n");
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
            _M0MPC15array5Array3popGRPB3MapGsRPC14json4JsonEE(stack);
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
            _M0MPC15array5Array3popGRPB3MapGsRPC14json4JsonEE(stack);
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
            _M0MPC15array5Array4pushGUiiEE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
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
            _M0MPC15array5Array4pushGUiiEE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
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
function _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(s) {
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
        if (cu >= 55296 && (cu <= 56319 && (i + 1 | 0) < len)) {
          const _tmp$2 = i + 1 | 0;
          const lo = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
          if (lo >= 56320 && lo <= 57343) {
            const cp = (65536 + (cu - 55296 << 10) | 0) + (lo - 56320 | 0) | 0;
            _M0IPB13StringBuilderPB6Logger11write__char(buf, cp);
            _tmp = i + 2 | 0;
            continue;
          } else {
            const _p = s.substring(i, i + 1 | 0);
            buf.val = `${buf.val}${_p}`;
          }
        } else {
          const _p = s.substring(i, i + 1 | 0);
          buf.val = `${buf.val}${_p}`;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu) {
  return cu === 32 || (cu === 9 || (cu === 10 || (cu === 13 || (cu === 11 || (cu === 12 || (cu === 160 || (cu === 65279 || (cu === 5760 || (cu >= 8192 && cu <= 8202 || (cu === 8232 || (cu === 8233 || (cu === 8239 || (cu === 8287 || cu === 12288)))))))))))));
}
function _M0FP37xmatrix8web__mbt17memory__selection25is__horizontal__space__cu(cu) {
  return cu === 9 || (cu === 32 || (cu === 160 || (cu === 5760 || (cu >= 8192 && cu <= 8202 || (cu === 8239 || (cu === 8287 || cu === 12288))))));
}
function _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
      _tmp = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return s.substring(start, end);
}
function _M0FP37xmatrix8web__mbt17memory__selection15trim__start__ws(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return s.substring(start, len);
}
function _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(s) {
  let end = s.length;
  while (true) {
    let _tmp;
    if (end > 0) {
      const _tmp$2 = end - 1 | 0;
      _tmp = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return s.substring(0, end);
}
function _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(haystack, needle, from) {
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
function _M0FP37xmatrix8web__mbt17memory__selection24str__last__index__of__cu(s, target, max_idx) {
  const limit = max_idx >= s.length ? s.length - 1 | 0 : max_idx;
  let _tmp = limit;
  while (true) {
    const i = _tmp;
    if (i >= 0) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === target) {
        return i;
      }
      _tmp = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(s, prefix, offset) {
  const plen = prefix.length;
  if (offset < 0 || (offset + plen | 0) > s.length) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < plen) {
      const _tmp$2 = offset + i | 0;
      if ((_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) !== (i >>> 0 < prefix.length ? prefix.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__ci(s, prefix) {
  const plen = prefix.length;
  if (plen > s.length) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < plen) {
      const _p = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      const _tmp$2 = _p >= 65 && _p <= 90 ? _p + 32 | 0 : _p;
      const _p$2 = i >>> 0 < prefix.length ? prefix.charCodeAt(i) : $oob();
      if (_tmp$2 !== (_p$2 >= 65 && _p$2 <= 90 ? _p$2 + 32 | 0 : _p$2)) {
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
function _M0FP37xmatrix8web__mbt17memory__selection13str__contains(haystack, needle) {
  return _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(haystack, needle, 0) >= 0;
}
function _M0FP37xmatrix8web__mbt17memory__selection17str__contains__ci(haystack, needle_lower) {
  return _M0FP37xmatrix8web__mbt17memory__selection13str__contains(_M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(haystack), needle_lower);
}
function _M0FP37xmatrix8web__mbt17memory__selection15normalize__crlf(s) {
  const len = s.length;
  let has_cr = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === 13) {
        has_cr = true;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!has_cr) {
    return s;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      const cu = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
      if (cu === 13) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 10);
        let _tmp$3;
        if ((i + 1 | 0) < len) {
          const _tmp$4 = i + 1 | 0;
          _tmp$3 = (_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) === 10;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          i = i + 2 | 0;
        } else {
          i = i + 1 | 0;
        }
      } else {
        const _p = s.substring(i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt17memory__selection21is__ascii__letter__cu(cu) {
  return cu >= 65 && cu <= 90 || cu >= 97 && cu <= 122;
}
function _M0FP37xmatrix8web__mbt17memory__selection20is__ascii__alnum__cu(cu) {
  return _M0FP37xmatrix8web__mbt17memory__selection21is__ascii__letter__cu(cu) || cu >= 48 && cu <= 57;
}
function _M0FP37xmatrix8web__mbt17memory__selection18is__ascii__hex__cu(cu) {
  return cu >= 48 && cu <= 57 || (cu >= 65 && cu <= 70 || cu >= 97 && cu <= 102);
}
function _M0FP37xmatrix8web__mbt17memory__selection19is__ascii__word__cu(cu) {
  return _M0FP37xmatrix8web__mbt17memory__selection20is__ascii__alnum__cu(cu) || cu === 95;
}
function _M0FP37xmatrix8web__mbt17memory__selection20is__ascii__punct__cu(cu) {
  return cu >= 33 && cu <= 47 || (cu >= 58 && cu <= 64 || (cu >= 91 && cu <= 96 || cu >= 123 && cu <= 126));
}
function _M0FP37xmatrix8web__mbt17memory__selection23is__undefined__sentinel(j) {
  if (j.$tag === 6) {
    const _Object = j;
    const _m = _Object._0;
    if (_m.size === 1) {
      const _tmp = _M0MPB3Map3getGsRPC14json4JsonE(_m, "\u0000$xm");
      const _p = "u";
      return _M0IPC16option6OptionPB2Eq5equalGRPC14json4JsonE(_tmp, new _M0DTPC14json4Json6String(_p));
    } else {
      return false;
    }
  } else {
    return false;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection27strip__undefined__sentinels(j) {
  switch (j.$tag) {
    case 6: {
      const _Object = j;
      const _m = _Object._0;
      const _bind = [];
      const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
      let _tmp = _m.head;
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
          if (!_M0FP37xmatrix8web__mbt17memory__selection23is__undefined__sentinel(_p$5)) {
            _M0MPB3Map3setGsRPC14json4JsonE(out, _p$4, _M0FP37xmatrix8web__mbt17memory__selection27strip__undefined__sentinels(_p$5));
          }
          _tmp = _p$6;
          continue;
        }
      }
      return new _M0DTPC14json4Json6Object(out);
    }
    case 5: {
      const _Array = j;
      const _arr = _Array._0;
      const out$2 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < _arr.len) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const item = _arr.buf[i];
          _M0MPC15array5Array4pushGUiiEE(out$2, _M0FP37xmatrix8web__mbt17memory__selection23is__undefined__sentinel(item) ? _M0DTPC14json4Json4Null__ : _M0FP37xmatrix8web__mbt17memory__selection27strip__undefined__sentinels(item));
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return new _M0DTPC14json4Json5Array(out$2);
    }
    default: {
      return j;
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(raw) {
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
  let unwrapped;
  _L$2: {
    _L$3: {
      if (parsed.$tag === 6) {
        const _Object = parsed;
        const _m = _Object._0;
        if (_m.size === 1) {
          const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, "v");
          if (_bind === undefined) {
            unwrapped = parsed;
          } else {
            const _Some = _bind;
            const _inner = _Some;
            if (_M0FP37xmatrix8web__mbt17memory__selection23is__undefined__sentinel(_inner)) {
              return undefined;
            } else {
              unwrapped = _inner;
            }
          }
        } else {
          break _L$3;
        }
      } else {
        break _L$3;
      }
      break _L$2;
    }
    unwrapped = parsed;
  }
  return _M0FP37xmatrix8web__mbt17memory__selection27strip__undefined__sentinels(unwrapped);
}
function _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(obj, key) {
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
function _M0FP37xmatrix8web__mbt17memory__selection17json__get__number(obj, key) {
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
        return new _M0DTPC16option6OptionGdE4Some(_n);
      } else {
        break _L;
      }
    }
  }
  return _M0DTPC16option6OptionGdE4None__;
}
function _M0FP37xmatrix8web__mbt17memory__selection15json__get__bool(obj, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      switch (_x.$tag) {
        case 1: {
          return _M0FP37xmatrix8web__mbt17memory__selection15json__get__boolN6constrS3411;
        }
        case 2: {
          return _M0FP37xmatrix8web__mbt17memory__selection15json__get__boolN6constrS3412;
        }
        default: {
          break _L;
        }
      }
    }
  }
  return -1;
}
function _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(obj, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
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
function _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(obj, key) {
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
function _M0FP37xmatrix8web__mbt17memory__selection16split__lines__lf(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let start = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === 10) {
        _M0MPC15array5Array4pushGUiiEE(out, s.substring(start, i));
        start = i + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGUiiEE(out, s.substring(start, len));
  return out;
}
function _M0FP37xmatrix8web__mbt17memory__selection17split__codepoints(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const cu = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (cu >= 55296 && (cu <= 56319 && (i + 1 | 0) < len)) {
        const _tmp$2 = i + 1 | 0;
        const lo = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
        if (lo >= 56320 && lo <= 57343) {
          _M0MPC15array5Array4pushGUiiEE(out, s.substring(i, i + 2 | 0));
          i = i + 2 | 0;
          continue;
        }
      }
      _M0MPC15array5Array4pushGUiiEE(out, s.substring(i, i + 1 | 0));
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8web__mbt17memory__selection13join__strings(parts, start, end) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i < end) {
      if (i < 0 || i >= parts.len) {
        $panic();
      }
      const _p = parts.buf[i];
      buf.val = `${buf.val}${_p}`;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt17memory__selection15cmp__ascii__lex(a, b) {
  const alen = a.length;
  const blen = b.length;
  const min_len = alen < blen ? alen : blen;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < min_len) {
      const ca = i >>> 0 < a.length ? a.charCodeAt(i) : $oob();
      const cb = i >>> 0 < b.length ? b.charCodeAt(i) : $oob();
      if (ca !== cb) {
        return ca - cb | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return alen - blen | 0;
}
function _M0FP37xmatrix8web__mbt17memory__selection34sml__is__followed__by__blank__line(text, newline_idx) {
  const len = text.length;
  let j = newline_idx + 1 | 0;
  while (true) {
    if (j < len) {
      const _tmp = j;
      const cu = _tmp >>> 0 < text.length ? text.charCodeAt(_tmp) : $oob();
      if (cu === 32 || (cu === 9 || cu === 13)) {
        j = j + 1 | 0;
      } else {
        break;
      }
      continue;
    } else {
      break;
    }
  }
  if (j < len) {
    const _tmp = j;
    return (_tmp >>> 0 < text.length ? text.charCodeAt(_tmp) : $oob()) === 10;
  } else {
    return false;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection20sml__find__line__end(text, from) {
  const len = text.length;
  let i = from;
  while (true) {
    if (i < len) {
      const _tmp = i;
      if ((_tmp >>> 0 < text.length ? text.charCodeAt(_tmp) : $oob()) === 10) {
        return i;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return len;
}
function _M0FP37xmatrix8web__mbt17memory__selection21sml__count__backticks(text, pos) {
  const len = text.length;
  let end = pos;
  while (true) {
    let _tmp;
    if (end < len) {
      const _tmp$2 = end;
      _tmp = (_tmp$2 >>> 0 < text.length ? text.charCodeAt(_tmp$2) : $oob()) === 96;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      end = end + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return end - pos | 0;
}
function _M0FP37xmatrix8web__mbt17memory__selection34sml__find__inline__code__span__end(text, start, tick_len) {
  const len = text.length;
  let i = start + tick_len | 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const ch = _tmp >>> 0 < text.length ? text.charCodeAt(_tmp) : $oob();
      if (ch === 10) {
        if (_M0FP37xmatrix8web__mbt17memory__selection34sml__is__followed__by__blank__line(text, i)) {
          return -1;
        }
        i = i + 1 | 0;
        continue;
      }
      if (ch === 96) {
        const run = _M0FP37xmatrix8web__mbt17memory__selection21sml__count__backticks(text, i);
        if (run === tick_len) {
          return i + run | 0;
        }
        i = i + run | 0;
        continue;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix8web__mbt17memory__selection38sml__is__preceded__by__unescaped__bang(text, open_bracket) {
  let _tmp;
  if (open_bracket <= 0) {
    _tmp = true;
  } else {
    const _tmp$2 = open_bracket - 1 | 0;
    _tmp = (_tmp$2 >>> 0 < text.length ? text.charCodeAt(_tmp$2) : $oob()) !== 33;
  }
  if (_tmp) {
    return false;
  }
  let slashes = 0;
  let i = open_bracket - 2 | 0;
  while (true) {
    let _tmp$2;
    if (i >= 0) {
      const _tmp$3 = i;
      _tmp$2 = (_tmp$3 >>> 0 < text.length ? text.charCodeAt(_tmp$3) : $oob()) === 92;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      slashes = slashes + 1 | 0;
      i = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (2 === 0) {
    $panic();
  }
  return (slashes % 2 | 0) === 0;
}
function _M0FP37xmatrix8web__mbt17memory__selection35sml__find__matching__close__bracket(text, open_bracket) {
  const len = text.length;
  let depth = 1;
  let i = open_bracket + 1 | 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const ch = _tmp >>> 0 < text.length ? text.charCodeAt(_tmp) : $oob();
      let _tmp$2;
      if (ch === 92) {
        let _tmp$3;
        if ((i + 1 | 0) < len) {
          const _tmp$4 = i + 1 | 0;
          _tmp$3 = _M0FP37xmatrix8web__mbt17memory__selection20is__ascii__punct__cu(_tmp$4 >>> 0 < text.length ? text.charCodeAt(_tmp$4) : $oob());
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        i = i + 2 | 0;
        continue;
      }
      if (ch === 96) {
        const run = _M0FP37xmatrix8web__mbt17memory__selection21sml__count__backticks(text, i);
        const span_end = _M0FP37xmatrix8web__mbt17memory__selection34sml__find__inline__code__span__end(text, i, run);
        i = span_end !== -1 ? span_end : i + run | 0;
        continue;
      }
      if (ch === 10) {
        if (_M0FP37xmatrix8web__mbt17memory__selection34sml__is__followed__by__blank__line(text, i)) {
          return -1;
        }
        i = i + 1 | 0;
        continue;
      }
      if (ch === 91) {
        depth = depth + 1 | 0;
      } else {
        if (ch === 93) {
          depth = depth - 1 | 0;
          if (depth === 0) {
            return i;
          }
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix8web__mbt17memory__selection23sml__is__closing__fence(line, fence_char_cu, fence_len) {
  const len = line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      let _tmp$2;
      if (i < 3) {
        const _tmp$3 = i;
        _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 32;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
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
  let count = 0;
  while (true) {
    let _tmp;
    if ((i + count | 0) < len) {
      const _tmp$2 = i + count | 0;
      _tmp = (_tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob()) === fence_char_cu;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      count = count + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (count < fence_len) {
    return false;
  }
  let _tmp = i + count | 0;
  while (true) {
    const j = _tmp;
    if (j < len) {
      const ch = j >>> 0 < line.length ? line.charCodeAt(j) : $oob();
      if (ch !== 32 && ch !== 9) {
        return false;
      }
      _tmp = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt17memory__selection26sml__parse__opening__fence(line) {
  const len = line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      let _tmp$2;
      if (i < 3) {
        const _tmp$3 = i;
        _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 32;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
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
  if (i >= len) {
    return _M0FP37xmatrix8web__mbt17memory__selection26sml__parse__opening__fenceN5tupleS3512;
  }
  const _tmp = i;
  const first = _tmp >>> 0 < line.length ? line.charCodeAt(_tmp) : $oob();
  if (first !== 96 && first !== 126) {
    return _M0FP37xmatrix8web__mbt17memory__selection26sml__parse__opening__fenceN5tupleS3513;
  }
  let count = 0;
  while (true) {
    let _tmp$2;
    if ((i + count | 0) < len) {
      const _tmp$3 = i + count | 0;
      _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === first;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      count = count + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (count < 3) {
    return _M0FP37xmatrix8web__mbt17memory__selection26sml__parse__opening__fenceN5tupleS3514;
  }
  if (first === 96) {
    let _tmp$2 = i + count | 0;
    while (true) {
      const j = _tmp$2;
      if (j < len) {
        if ((j >>> 0 < line.length ? line.charCodeAt(j) : $oob()) === 96) {
          return _M0FP37xmatrix8web__mbt17memory__selection26sml__parse__opening__fenceN5tupleS3515;
        }
        _tmp$2 = j + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return { _0: first, _1: count };
}
function _M0FP37xmatrix8web__mbt17memory__selection21sml__is__domain__like(token) {
  const len = token.length;
  let i = 0;
  let last_dot = -1;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const cu = _tmp >>> 0 < token.length ? token.charCodeAt(_tmp) : $oob();
      if (cu === 47) {
        break;
      }
      if (cu === 46) {
        last_dot = i;
        i = i + 1 | 0;
        continue;
      }
      if (_M0FP37xmatrix8web__mbt17memory__selection20is__ascii__alnum__cu(cu) || cu === 45) {
        i = i + 1 | 0;
        continue;
      }
      return false;
    } else {
      break;
    }
  }
  if (last_dot <= 0) {
    return false;
  }
  const tld_len = i - (last_dot + 1 | 0) | 0;
  if (tld_len < 2) {
    return false;
  }
  let _tmp = last_dot + 1 | 0;
  while (true) {
    const j = _tmp;
    if (j < i) {
      if (!_M0FP37xmatrix8web__mbt17memory__selection21is__ascii__letter__cu(j >>> 0 < token.length ? token.charCodeAt(j) : $oob())) {
        return false;
      }
      _tmp = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt17memory__selection43sml__looks__like__link__destination__prefix(token) {
  if (token.length === 0) {
    return false;
  }
  if (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__ci(token, "http:") || (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__ci(token, "https:") || (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__ci(token, "mailto:") || (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__ci(token, "irc:") || (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__ci(token, "ircs:") || (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__ci(token, "xmpp:") || (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__ci(token, "page:") || (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__ci(token, "channel:") || (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__ci(token, "xmatrix:") || _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__ci(token, "attachment:")))))))))) {
    return true;
  }
  const first = 0 >>> 0 < token.length ? token.charCodeAt(0) : $oob();
  if (first === 47 || (first === 35 || first === 63)) {
    return true;
  }
  if (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(token, "./", 0) || _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(token, "../", 0)) {
    return true;
  }
  if (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(token, "://")) {
    return true;
  }
  return _M0FP37xmatrix8web__mbt17memory__selection21sml__is__domain__like(token);
}
function _M0FP37xmatrix8web__mbt17memory__selection48sml__is__plausible__streaming__link__destination(raw_dest, at_end_of_text) {
  const len = raw_dest.length;
  if (len === 0) {
    return at_end_of_text;
  }
  if ((0 >>> 0 < raw_dest.length ? raw_dest.charCodeAt(0) : $oob()) === 60) {
    return true;
  }
  let space_idx = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const code = i >>> 0 < raw_dest.length ? raw_dest.charCodeAt(i) : $oob();
      if (code < 32 || code === 127) {
        return false;
      }
      if (code === 32 || code === 9) {
        space_idx = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (space_idx === -1) {
    return at_end_of_text || _M0FP37xmatrix8web__mbt17memory__selection43sml__looks__like__link__destination__prefix(raw_dest);
  }
  const url_part = raw_dest.substring(0, space_idx);
  if (!_M0FP37xmatrix8web__mbt17memory__selection43sml__looks__like__link__destination__prefix(url_part)) {
    return false;
  }
  const rest = _M0FP37xmatrix8web__mbt17memory__selection15trim__start__ws(raw_dest.substring(space_idx, len));
  if (rest.length === 0) {
    return true;
  }
  const c0 = 0 >>> 0 < rest.length ? rest.charCodeAt(0) : $oob();
  return c0 === 34 || c0 === 39;
}
function _M0FP37xmatrix8web__mbt17memory__selection37stabilize__streaming__markdown__links(markdown) {
  const len = markdown.length;
  if (len === 0 || (!_M0FP37xmatrix8web__mbt17memory__selection13str__contains(markdown, "](") || _M0FP37xmatrix8web__mbt17memory__selection13str__contains(markdown, _M0FP37xmatrix8web__mbt17memory__selection30streaming__pending__link__href))) {
    return new _M0TP37xmatrix8web__mbt17memory__selection27MbtStabilizedStreamingLinks(markdown, false);
  }
  const out = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let last_copy = 0;
  let stabilized = false;
  let fence_char = 0;
  let fence_len = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      let at_line_start;
      if (i === 0) {
        at_line_start = true;
      } else {
        const _tmp = i - 1 | 0;
        at_line_start = (_tmp >>> 0 < markdown.length ? markdown.charCodeAt(_tmp) : $oob()) === 10;
      }
      if (at_line_start) {
        const line_end = _M0FP37xmatrix8web__mbt17memory__selection20sml__find__line__end(markdown, i);
        let raw_end;
        let _tmp;
        if (line_end > i) {
          const _tmp$2 = line_end - 1 | 0;
          _tmp = (_tmp$2 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$2) : $oob()) === 13;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          raw_end = line_end - 1 | 0;
        } else {
          raw_end = line_end;
        }
        const raw_line = markdown.substring(i, raw_end);
        if (fence_char !== 0) {
          if (_M0FP37xmatrix8web__mbt17memory__selection23sml__is__closing__fence(raw_line, fence_char, fence_len)) {
            fence_char = 0;
            fence_len = 0;
          }
          i = line_end < len ? line_end + 1 | 0 : line_end;
          continue;
        }
        const _bind = _M0FP37xmatrix8web__mbt17memory__selection26sml__parse__opening__fence(raw_line);
        const _fc = _bind._0;
        const _fl = _bind._1;
        if (_fc !== 0) {
          fence_char = _fc;
          fence_len = _fl;
          i = line_end < len ? line_end + 1 | 0 : line_end;
          continue;
        }
      }
      const _tmp = i;
      const ch = _tmp >>> 0 < markdown.length ? markdown.charCodeAt(_tmp) : $oob();
      let _tmp$2;
      if (ch === 92) {
        let _tmp$3;
        if ((i + 1 | 0) < len) {
          const _tmp$4 = i + 1 | 0;
          _tmp$3 = _M0FP37xmatrix8web__mbt17memory__selection20is__ascii__punct__cu(_tmp$4 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$4) : $oob());
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        i = i + 2 | 0;
        continue;
      }
      if (ch === 96) {
        const run = _M0FP37xmatrix8web__mbt17memory__selection21sml__count__backticks(markdown, i);
        const span_end = _M0FP37xmatrix8web__mbt17memory__selection34sml__find__inline__code__span__end(markdown, i, run);
        i = span_end !== -1 ? span_end : i + run | 0;
        continue;
      }
      if (ch === 91) {
        if (_M0FP37xmatrix8web__mbt17memory__selection38sml__is__preceded__by__unescaped__bang(markdown, i)) {
          i = i + 1 | 0;
          continue;
        }
        const close_bracket = _M0FP37xmatrix8web__mbt17memory__selection35sml__find__matching__close__bracket(markdown, i);
        let _tmp$3;
        if (close_bracket === -1) {
          _tmp$3 = true;
        } else {
          let _tmp$4;
          if ((close_bracket + 1 | 0) >= len) {
            _tmp$4 = true;
          } else {
            const _tmp$5 = close_bracket + 1 | 0;
            _tmp$4 = (_tmp$5 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$5) : $oob()) !== 40;
          }
          _tmp$3 = _tmp$4;
        }
        if (_tmp$3) {
          i = i + 1 | 0;
          continue;
        }
        const dest_start = close_bracket + 2 | 0;
        let pos = dest_start;
        let paren_depth = 1;
        let in_angle = false;
        let quote_char = 0;
        let prev_was_space = false;
        while (true) {
          if (pos < len) {
            const _tmp$4 = pos;
            const c = _tmp$4 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$4) : $oob();
            if (c === 10 || c === 13) {
              break;
            }
            let _tmp$5;
            if (c === 92) {
              let _tmp$6;
              if ((pos + 1 | 0) < len) {
                const _tmp$7 = pos + 1 | 0;
                _tmp$6 = _M0FP37xmatrix8web__mbt17memory__selection20is__ascii__punct__cu(_tmp$7 >>> 0 < markdown.length ? markdown.charCodeAt(_tmp$7) : $oob());
              } else {
                _tmp$6 = false;
              }
              _tmp$5 = _tmp$6;
            } else {
              _tmp$5 = false;
            }
            if (_tmp$5) {
              pos = pos + 2 | 0;
              prev_was_space = false;
              continue;
            }
            if (pos === dest_start && c === 60) {
              in_angle = true;
              pos = pos + 1 | 0;
              prev_was_space = false;
              continue;
            }
            if (in_angle) {
              if (c === 62) {
                in_angle = false;
              }
              pos = pos + 1 | 0;
              prev_was_space = false;
              continue;
            }
            if (quote_char !== 0) {
              if (c === quote_char) {
                quote_char = 0;
              }
              pos = pos + 1 | 0;
              prev_was_space = false;
              continue;
            }
            if (prev_was_space && (c === 34 || c === 39)) {
              quote_char = c;
              pos = pos + 1 | 0;
              prev_was_space = false;
              continue;
            }
            if (c === 40) {
              paren_depth = paren_depth + 1 | 0;
            } else {
              if (c === 41) {
                paren_depth = paren_depth - 1 | 0;
                if (paren_depth === 0) {
                  break;
                }
              }
            }
            prev_was_space = c === 32 || c === 9;
            pos = pos + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (paren_depth === 0) {
          i = pos + 1 | 0;
          continue;
        }
        const label = markdown.substring(i + 1 | 0, close_bracket);
        const raw_dest = markdown.substring(dest_start, pos);
        const at_end_of_text = pos === len;
        if (_M0FP37xmatrix8web__mbt17memory__selection8trim__ws(label).length > 0 && _M0FP37xmatrix8web__mbt17memory__selection48sml__is__plausible__streaming__link__destination(raw_dest, at_end_of_text)) {
          const _p = markdown.substring(last_copy, dest_start);
          out.val = `${out.val}${_p}`;
          out.val = `${out.val}${_M0FP37xmatrix8web__mbt17memory__selection30streaming__pending__link__href}`;
          _M0IPB13StringBuilderPB6Logger11write__char(out, 41);
          last_copy = pos;
          stabilized = true;
          i = pos;
          continue;
        }
        i = dest_start;
        continue;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!stabilized) {
    return new _M0TP37xmatrix8web__mbt17memory__selection27MbtStabilizedStreamingLinks(markdown, false);
  }
  const _p = markdown.substring(last_copy, len);
  out.val = `${out.val}${_p}`;
  return new _M0TP37xmatrix8web__mbt17memory__selection27MbtStabilizedStreamingLinks(out.val, true);
}
function _M0FP37xmatrix8web__mbt17memory__selection27sc__normalize__slash__token(token) {
  const trimmed = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(token);
  const len = trimmed.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      const _tmp$2 = i;
      _tmp = (_tmp$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$2) : $oob()) === 47;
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
  return _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(trimmed.substring(i, len));
}
function _M0FP37xmatrix8web__mbt17memory__selection34sc__is__retired__imperative__token(id) {
  return id === "model" || (id === "effort" || (id === "reasoning" || (id === "goal" || (id === "stop" || (id === "kill" || (id === "interrupt" || id === "reborn"))))));
}
function _M0FP37xmatrix8web__mbt17memory__selection33sc__is__inside__open__code__fence(prefix) {
  const lines = _M0FP37xmatrix8web__mbt17memory__selection16split__lines__lf(prefix);
  let open_char = 0;
  let open_len = 0;
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < lines.len) {
      _L: {
        if (idx < 0 || idx >= lines.len) {
          $panic();
        }
        const line = lines.buf[idx];
        const len = line.length;
        let i = 0;
        while (true) {
          if (i < len && i < 3) {
            const _tmp$2 = i;
            const c = _tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob();
            if (c === 32 || c === 9) {
              i = i + 1 | 0;
            } else {
              break;
            }
            continue;
          } else {
            break;
          }
        }
        if (i >= len) {
          break _L;
        }
        const _tmp$2 = i;
        const ch = _tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob();
        if (ch !== 96 && ch !== 126) {
          break _L;
        }
        let run = 0;
        while (true) {
          let _tmp$3;
          if ((i + run | 0) < len) {
            const _tmp$4 = i + run | 0;
            _tmp$3 = (_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob()) === ch;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            run = run + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (run < 3) {
          break _L;
        }
        if (open_char === 0) {
          open_char = ch;
          open_len = run;
        } else {
          if (ch === open_char && run >= open_len) {
            let only_ws = true;
            let _tmp$3 = i + run | 0;
            while (true) {
              const j = _tmp$3;
              if (j < len) {
                const c = j >>> 0 < line.length ? line.charCodeAt(j) : $oob();
                if (c !== 32 && c !== 9) {
                  only_ws = false;
                  break;
                }
                _tmp$3 = j + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (only_ws) {
              open_char = 0;
              open_len = 0;
            }
          }
        }
        break _L;
      }
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return open_char !== 0;
}
function _M0FP37xmatrix8web__mbt17memory__selection19sc__expression__end(draft, cursor) {
  const len = draft.length;
  let end = cursor < 0 ? 0 : cursor;
  while (true) {
    if (end < len) {
      const _tmp = end;
      const cu = _tmp >>> 0 < draft.length ? draft.charCodeAt(_tmp) : $oob();
      if (_M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu) || (cu === 93 || (cu === 125 || cu === 41))) {
        break;
      }
      end = end + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return end;
}
function _M0FP37xmatrix8web__mbt17memory__selection32sc__find__active__slash__command(draft, cursor) {
  const clamped = cursor < 0 ? 0 : cursor > draft.length ? draft.length : cursor;
  const before_cursor = draft.substring(0, clamped);
  const last_nl = _M0FP37xmatrix8web__mbt17memory__selection24str__last__index__of__cu(before_cursor, 10, clamped - 1 | 0);
  const line_start = last_nl + 1 | 0;
  if (line_start > 0 && _M0FP37xmatrix8web__mbt17memory__selection33sc__is__inside__open__code__fence(before_cursor.substring(0, line_start - 1 | 0))) {
    return undefined;
  }
  const current_line = before_cursor.substring(line_start, clamped);
  const line_len = current_line.length;
  let local_slash = 0;
  while (true) {
    let _tmp;
    if (local_slash < line_len) {
      const _tmp$2 = local_slash;
      _tmp = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$2 >>> 0 < current_line.length ? current_line.charCodeAt(_tmp$2) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      local_slash = local_slash + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp;
  if (local_slash >= line_len) {
    _tmp = true;
  } else {
    const _tmp$2 = local_slash;
    _tmp = (_tmp$2 >>> 0 < current_line.length ? current_line.charCodeAt(_tmp$2) : $oob()) !== 47;
  }
  if (_tmp) {
    return undefined;
  }
  const slash_index = line_start + local_slash | 0;
  const after_slash = local_slash + 1 | 0;
  let cmd_end = after_slash;
  while (true) {
    let _tmp$2;
    if (cmd_end < line_len) {
      const _tmp$3 = cmd_end;
      _tmp$2 = !_M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$3 >>> 0 < current_line.length ? current_line.charCodeAt(_tmp$3) : $oob());
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      cmd_end = cmd_end + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (cmd_end > after_slash && cmd_end < line_len) {
    let ws_end = cmd_end;
    while (true) {
      let _tmp$2;
      if (ws_end < line_len) {
        const _tmp$3 = ws_end;
        _tmp$2 = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$3 >>> 0 < current_line.length ? current_line.charCodeAt(_tmp$3) : $oob());
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        ws_end = ws_end + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$2;
    if (ws_end > cmd_end) {
      let _tmp$3;
      if (ws_end < line_len) {
        const _tmp$4 = ws_end;
        _tmp$3 = (_tmp$4 >>> 0 < current_line.length ? current_line.charCodeAt(_tmp$4) : $oob()) === 64;
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      let q_end = ws_end + 1 | 0;
      let ok = true;
      while (true) {
        if (q_end < line_len) {
          const _tmp$3 = q_end;
          if (_M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$3 >>> 0 < current_line.length ? current_line.charCodeAt(_tmp$3) : $oob())) {
            ok = false;
            break;
          }
          q_end = q_end + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (ok) {
        const cmd_raw = current_line.substring(after_slash, cmd_end);
        const query = current_line.substring(ws_end + 1 | 0, line_len);
        return new _M0TP37xmatrix8web__mbt17memory__selection21MbtActiveSlashCommand(slash_index, clamped, _M0FP37xmatrix8web__mbt17memory__selection19sc__expression__end(draft, clamped), "target", true, `/${_M0FP37xmatrix8web__mbt17memory__selection27sc__normalize__slash__token(cmd_raw)}`, query);
      }
    }
  }
  let _tmp$2 = after_slash;
  while (true) {
    const i = _tmp$2;
    if (i < line_len) {
      const cu = i >>> 0 < current_line.length ? current_line.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu) || cu === 64) {
        return undefined;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const query = current_line.substring(after_slash, line_len);
  return new _M0TP37xmatrix8web__mbt17memory__selection21MbtActiveSlashCommand(slash_index, clamped, _M0FP37xmatrix8web__mbt17memory__selection19sc__expression__end(draft, clamped), "command", false, "", query);
}
function _M0FP37xmatrix8web__mbt17memory__selection22sc__cmp__ci__then__lex(a, b) {
  const c = _M0FP37xmatrix8web__mbt17memory__selection15cmp__ascii__lex(_M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(a), _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(b));
  return c !== 0 ? c : _M0FP37xmatrix8web__mbt17memory__selection15cmp__ascii__lex(a, b);
}
function _M0FP37xmatrix8web__mbt17memory__selection26sc__build__slash__commands(targets, options) {
  const ids = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const labels = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const descs = _M0MPB3Map3MapGsOsE(new _M0TPB9ArrayViewGUsOsEE(_bind$2, 0, 0), undefined);
  const _bind$3 = [];
  const actions = _M0MPB3Map3MapGsOsE(new _M0TPB9ArrayViewGUsOsEE(_bind$3, 0, 0), undefined);
  const _bind$4 = [];
  const target_lists = _M0MPB3Map3MapGsRPB5ArrayGiEE(new _M0TPB9ArrayViewGUsRPB5ArrayGiEEE(_bind$4, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < options.length) {
      _L: {
        const opt = i >>> 0 < options.length ? options[i] : $oob();
        const id = _M0FP37xmatrix8web__mbt17memory__selection27sc__normalize__slash__token(opt.token);
        if (id.length === 0 || _M0FP37xmatrix8web__mbt17memory__selection34sc__is__retired__imperative__token(id)) {
          break _L;
        }
        const tidx = opt.targetIndex;
        if (tidx < 0 || tidx >= targets.length) {
          break _L;
        }
        const _bind$5 = _M0MPB3Map3getGsRPB5ArrayGiEE(target_lists, id);
        if (_bind$5 === undefined) {
          _M0MPC15array5Array4pushGUiiEE(ids, id);
          const lbl = opt.label.length > 0 ? opt.label : `/${id}`;
          _M0MPB3Map3setGssE(labels, id, lbl);
          _M0MPB3Map3setGsOsE(descs, id, opt.description);
          _M0MPB3Map3setGsOsE(actions, id, opt.action);
          _M0MPB3Map3setGsRPB5ArrayGiEE(target_lists, id, new _M0TPB5ArrayGiE([tidx], 1));
        } else {
          const _Some = _bind$5;
          const _existing = _Some;
          const inst_id = (tidx >>> 0 < targets.length ? targets[tidx] : $oob()).instanceId;
          let found = false;
          let _tmp$2 = 0;
          while (true) {
            const j = _tmp$2;
            if (j < _existing.len) {
              if (j < 0 || j >= _existing.len) {
                $panic();
              }
              const _tmp$3 = _existing.buf[j];
              if ((_tmp$3 >>> 0 < targets.length ? targets[_tmp$3] : $oob()).instanceId === inst_id) {
                found = true;
                break;
              }
              _tmp$2 = j + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (!found) {
            _M0MPC15array5Array4pushGiE(_existing, tidx);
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
  _M0MPC15array5Array8sort__byGsE(ids, (a, b) => _M0FP37xmatrix8web__mbt17memory__selection22sc__cmp__ci__then__lex(`/${a}`, `/${b}`));
  return _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt17memory__selection20MbtBuiltSlashCommandE(ids.len, (i) => {
    if (i < 0 || i >= ids.len) {
      $panic();
    }
    const id = ids.buf[i];
    const _p = _M0MPB3Map3getGsRPB5ArrayGiEE(target_lists, id);
    let list;
    if (_p === undefined) {
      list = $panic();
    } else {
      const _p$2 = _p;
      list = _p$2;
    }
    _M0MPC15array5Array8sort__byGiE(list, (li, ri) => {
      const left = li >>> 0 < targets.length ? targets[li] : $oob();
      const right = ri >>> 0 < targets.length ? targets[ri] : $oob();
      const _p$2 = left.isLocal;
      const _p$3 = right.isLocal;
      if (!(_p$2 === _p$3)) {
        return left.isLocal ? -1 : 1;
      }
      const status_order = left.statusRank - right.statusRank | 0;
      if (status_order !== 0) {
        return status_order;
      }
      return _M0FP37xmatrix8web__mbt17memory__selection22sc__cmp__ci__then__lex(left.mention, right.mention);
    });
    const _tmp$2 = `/${id}`;
    const _p$2 = _M0MPB3Map3getGssE(labels, id);
    let _tmp$3;
    if (_p$2 === undefined) {
      _tmp$3 = $panic();
    } else {
      const _p$3 = _p$2;
      _tmp$3 = _p$3;
    }
    return new _M0TP37xmatrix8web__mbt17memory__selection20MbtBuiltSlashCommand(id, _tmp$2, _tmp$3, _M0MPC16option6Option6unwrapGOsE(_M0MPB3Map3getGsOsE(descs, id)), _M0MPC16option6Option6unwrapGOsE(_M0MPB3Map3getGsOsE(actions, id)), _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(list.buf, 0, list.len)));
  });
}
function _M0FP37xmatrix8web__mbt17memory__selection35sc__filter__slash__command__indices(commands, query) {
  const normalized = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(_M0FP37xmatrix8web__mbt17memory__selection8trim__ws(query));
  const out = new _M0TPB5ArrayGiE([], 0);
  if (normalized.length === 0) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < commands.length) {
        _M0MPC15array5Array4pushGiE(out, i);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < commands.length) {
      const cmd = i >>> 0 < commands.length ? commands[i] : $oob();
      const _bind = cmd.description;
      let matches_desc;
      if (_bind === undefined) {
        matches_desc = false;
      } else {
        const _Some = _bind;
        const _d = _Some;
        matches_desc = _M0FP37xmatrix8web__mbt17memory__selection17str__contains__ci(_d, normalized);
      }
      if (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(cmd.id, normalized) || (_M0FP37xmatrix8web__mbt17memory__selection17str__contains__ci(cmd.label, normalized) || matches_desc)) {
        _M0MPC15array5Array4pushGiE(out, i);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt17memory__selection34sc__filter__slash__target__indices(targets, query) {
  const trimmed = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(query);
  const stripped = trimmed.length > 0 && (0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob()) === 64 ? trimmed.substring(1, trimmed.length) : trimmed;
  const normalized = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(stripped);
  const out = new _M0TPB5ArrayGiE([], 0);
  if (normalized.length === 0) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < targets.length) {
        _M0MPC15array5Array4pushGiE(out, i);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < targets.length) {
      const target = i >>> 0 < targets.length ? targets[i] : $oob();
      if (_M0FP37xmatrix8web__mbt17memory__selection17str__contains__ci(target.mention, normalized) || (_M0FP37xmatrix8web__mbt17memory__selection17str__contains__ci(target.label, normalized) || target.isLocal && _M0FP37xmatrix8web__mbt17memory__selection13str__contains("this machine local", normalized))) {
        _M0MPC15array5Array4pushGiE(out, i);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt17memory__selection35sc__complete__slash__command__token(draft, cursor, token) {
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection32sc__find__active__slash__command(draft, cursor);
  if (_bind === undefined) {
    return new _M0TP37xmatrix8web__mbt17memory__selection22MbtSlashCompletionEdit(draft, cursor);
  } else {
    const _Some = _bind;
    const _active = _Some;
    const insert = `/${_M0FP37xmatrix8web__mbt17memory__selection27sc__normalize__slash__token(token)} @`;
    const value = `${draft.substring(0, _active.start)}${insert}${draft.substring(_active.tokenEnd, draft.length)}`;
    return new _M0TP37xmatrix8web__mbt17memory__selection22MbtSlashCompletionEdit(value, _active.start + insert.length | 0);
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection36sc__complete__slash__command__target(draft, cursor, token, mention) {
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection32sc__find__active__slash__command(draft, cursor);
  if (_bind === undefined) {
    return new _M0TP37xmatrix8web__mbt17memory__selection22MbtSlashCompletionEdit(draft, cursor);
  } else {
    const _Some = _bind;
    const _active = _Some;
    const suffix = draft.substring(_active.tokenEnd, draft.length);
    const trailing_space = suffix.length > 0 && _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(0 >>> 0 < suffix.length ? suffix.charCodeAt(0) : $oob()) ? "" : " ";
    const insert = `@${mention} /${_M0FP37xmatrix8web__mbt17memory__selection27sc__normalize__slash__token(token)}${trailing_space}`;
    const value = `${draft.substring(0, _active.start)}${insert}${suffix}`;
    return new _M0TP37xmatrix8web__mbt17memory__selection22MbtSlashCompletionEdit(value, _active.start + insert.length | 0);
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection34pdh__parse__attachment__place__num(src) {
  if (!_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(src, "attachment:", 0)) {
    return -1;
  }
  const len = src.length;
  if (len <= 11) {
    return -1;
  }
  const first = 11 >>> 0 < src.length ? src.charCodeAt(11) : $oob();
  if (first < 49 || first > 57) {
    return -1;
  }
  let n = first - 48 | 0;
  let _tmp = 12;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const cu = i >>> 0 < src.length ? src.charCodeAt(i) : $oob();
      if (!(cu >= 48 && cu <= 57)) {
        return -1;
      }
      n = (Math.imul(n, 10) | 0) + (cu - 48 | 0) | 0;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return n;
}
function _M0FP37xmatrix8web__mbt17memory__selection30pdh__is__connector__embed__url(url) {
  if (!_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__ci(url, "xmatrix:connector/")) {
    return false;
  }
  const rest_len = url.length - 18 | 0;
  if (rest_len < 1 || rest_len > 64) {
    return false;
  }
  if (!_M0FP37xmatrix8web__mbt17memory__selection20is__ascii__alnum__cu(18 >>> 0 < url.length ? url.charCodeAt(18) : $oob())) {
    return false;
  }
  let _tmp = 19;
  while (true) {
    const i = _tmp;
    if (i < url.length) {
      const cu = i >>> 0 < url.length ? url.charCodeAt(i) : $oob();
      if (!_M0FP37xmatrix8web__mbt17memory__selection20is__ascii__alnum__cu(cu) && (cu !== 95 && cu !== 45)) {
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
function _M0FP37xmatrix8web__mbt17memory__selection26pdh__is__safe__url__scheme(scheme) {
  const lower = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(scheme);
  return lower === "http" || (lower === "https" || (lower === "irc" || (lower === "ircs" || (lower === "mailto" || lower === "xmpp"))));
}
function _M0FP37xmatrix8web__mbt17memory__selection33pdh__attachment__place__from__src(src, media_hash) {
  if (media_hash === undefined) {
  } else {
    const _Some = media_hash;
    const _h = _Some;
    if (_h.length > 0) {
      return new _M0TP37xmatrix8web__mbt17memory__selection18MbtAttachmentPlace("hash", src, 0);
    }
  }
  const num = _M0FP37xmatrix8web__mbt17memory__selection34pdh__parse__attachment__place__num(src);
  return num > 0 ? new _M0TP37xmatrix8web__mbt17memory__selection18MbtAttachmentPlace("number", "", num) : _M0FP37xmatrix8web__mbt17memory__selection33pdh__attachment__place__from__srcN6recordS3728;
}
function _M0FP37xmatrix8web__mbt17memory__selection28pdh__message__url__transform(url, is_media_hash, is_valid_github_ref) {
  if (_M0FP37xmatrix8web__mbt17memory__selection34pdh__parse__attachment__place__num(url) > 0 || is_media_hash) {
    return url;
  }
  if (is_valid_github_ref) {
    return url;
  }
  if (_M0FP37xmatrix8web__mbt17memory__selection30pdh__is__connector__embed__url(url)) {
    return url;
  }
  const colon = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(url, ":", 0);
  if (colon < 0) {
    return url;
  }
  const slash = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(url, "/", 0);
  const question = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(url, "?", 0);
  const hash = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(url, "#", 0);
  if (slash >= 0 && slash < colon || (question >= 0 && question < colon || hash >= 0 && hash < colon)) {
    return url;
  }
  return _M0FP37xmatrix8web__mbt17memory__selection26pdh__is__safe__url__scheme(url.substring(0, colon)) ? url : "";
}
function _M0FP37xmatrix8web__mbt17memory__selection23pdh__parse__string__map(json_str) {
  const _bind = [];
  const out = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(json_str);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _m = _Object._0;
      let _tmp = _m.head;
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
          if (_p$5.$tag === 4) {
            const _p$7 = _p$5;
            const _p$8 = _p$7._0;
            _M0MPB3Map3setGssE(out, _p$4, _p$8);
          }
          _tmp = _p$6;
          continue;
        }
      }
    }
  }
  return out;
}
function _M0FP37xmatrix8web__mbt17memory__selection23pdh__parse__string__set(json_str) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(json_str);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind$3 = _arr.buf[i];
          if (_bind$3.$tag === 4) {
            const _String = _bind$3;
            const _s = _String._0;
            _M0MPB3Map3setGsbE(out, _s, true);
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  return out;
}
function _M0FP37xmatrix8web__mbt17memory__selection38pdh__is__attachment__picture__row__obj(node, media_hashes) {
  const _p = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "");
  const _p$2 = "paragraph";
  if (!(_p === _p$2)) {
    return false;
  }
  let content;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "content");
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _arr = _Some;
        if (_arr.len > 0) {
          content = _arr;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return false;
  }
  let pictures = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < content.len) {
      _L$2: {
        if (i < 0 || i >= content.len) {
          $panic();
        }
        const _bind = content.buf[i];
        let child;
        if (_bind.$tag === 6) {
          const _Object = _bind;
          child = _Object._0;
        } else {
          return false;
        }
        const ctype = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "type"), "");
        if (ctype === "image") {
          const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(child, "attrs");
          let src;
          if (_bind$2 === undefined) {
            src = undefined;
          } else {
            const _Some = _bind$2;
            const _attrs = _Some;
            src = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_attrs, "src");
          }
          if (src === undefined) {
            return false;
          } else {
            const _Some = src;
            const _s = _Some;
            const mh = _M0MPB3Map3getGssE(media_hashes, _s);
            const place = _M0FP37xmatrix8web__mbt17memory__selection33pdh__attachment__place__from__src(_s, mh);
            const _p$3 = place.kind;
            const _p$4 = "none";
            if (!(_p$3 === _p$4)) {
              pictures = pictures + 1 | 0;
              break _L$2;
            }
            return false;
          }
        } else {
          if (ctype === "hard_break") {
            break _L$2;
          } else {
            if (ctype === "text") {
              const txt = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "text"), "");
              if (_M0FP37xmatrix8web__mbt17memory__selection8trim__ws(txt).length === 0) {
                break _L$2;
              }
              return false;
            } else {
              return false;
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
  return pictures > 0;
}
function _M0FP37xmatrix8web__mbt17memory__selection39pdh__is__attachment__picture__row__json(node_json, media_hashes_json) {
  let node;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(node_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          node = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return false;
  }
  const media_hashes = _M0FP37xmatrix8web__mbt17memory__selection23pdh__parse__string__map(media_hashes_json);
  return _M0FP37xmatrix8web__mbt17memory__selection38pdh__is__attachment__picture__row__obj(node, media_hashes);
}
function _M0FP37xmatrix8web__mbt17memory__selection23pdh__to__position__json(node) {
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "sourceSpan");
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _span = _Some;
    _L: {
      const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__number(_span, "start");
      const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__number(_span, "end");
      if (_bind$2.$tag === 1) {
        const _Some$2 = _bind$2;
        const _st = _Some$2._0;
        if (_bind$3.$tag === 1) {
          const _Some$3 = _bind$3;
          const _en = _Some$3._0;
          const _bind$4 = [];
          const s_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
          const _p = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(s_obj, "offset", new _M0DTPC14json4Json6Number(_st, _p));
          const _bind$5 = [];
          const e_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
          const _p$2 = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(e_obj, "offset", new _M0DTPC14json4Json6Number(_en, _p$2));
          const _bind$6 = [];
          const pos = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(pos, "start", new _M0DTPC14json4Json6Object(s_obj));
          _M0MPB3Map3setGsRPC14json4JsonE(pos, "end", new _M0DTPC14json4Json6Object(e_obj));
          return new _M0DTPC14json4Json6Object(pos);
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
function _M0FP37xmatrix8web__mbt17memory__selection17pdh__marks__equal(a, b) {
  const ta = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(a, "type"), "");
  const tb = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(b, "type"), "");
  if (!(ta === tb)) {
    return false;
  }
  if (ta === "link") {
    const aa = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(a, "attrs");
    const ba = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(b, "attrs");
    let ah;
    if (aa === undefined) {
      ah = undefined;
    } else {
      const _Some = aa;
      const _m = _Some;
      ah = _M0MPB3Map3getGsRPC14json4JsonE(_m, "href");
    }
    let bh;
    if (ba === undefined) {
      bh = undefined;
    } else {
      const _Some = ba;
      const _m = _Some;
      bh = _M0MPB3Map3getGsRPC14json4JsonE(_m, "href");
    }
    let at;
    if (aa === undefined) {
      at = undefined;
    } else {
      const _Some = aa;
      const _m = _Some;
      at = _M0MPB3Map3getGsRPC14json4JsonE(_m, "title");
    }
    let bt;
    if (ba === undefined) {
      bt = undefined;
    } else {
      const _Some = ba;
      const _m = _Some;
      bt = _M0MPB3Map3getGsRPC14json4JsonE(_m, "title");
    }
    return _M0IPC16option6OptionPB2Eq5equalGRPC14json4JsonE(ah, bh) && _M0IPC16option6OptionPB2Eq5equalGRPC14json4JsonE(at, bt);
  }
  return true;
}
function _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element(tag, props, children, pos) {
  const _bind = [];
  const el = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = "element";
  _M0MPB3Map3setGsRPC14json4JsonE(el, "type", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(el, "tagName", new _M0DTPC14json4Json6String(tag));
  if (pos === undefined) {
  } else {
    const _Some = pos;
    const _p$2 = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(el, "position", _p$2);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(el, "properties", new _M0DTPC14json4Json6Object(props));
  _M0MPB3Map3setGsRPC14json4JsonE(el, "children", new _M0DTPC14json4Json5Array(children));
  return el;
}
function _M0FP37xmatrix8web__mbt17memory__selection15pdh__make__text(value, pos) {
  const _bind = [];
  const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = "text";
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "type", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "value", new _M0DTPC14json4Json6String(value));
  if (pos === undefined) {
  } else {
    const _Some = pos;
    const _p$2 = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "position", _p$2);
  }
  return new _M0DTPC14json4Json6Object(obj);
}
function _M0FP37xmatrix8web__mbt17memory__selection22pdh__mark__to__element(mark, ctx) {
  const mtype = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(mark, "type"), "");
  const children = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = [];
  const props = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  switch (mtype) {
    case "inserted": {
      return { _0: _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("ins", props, children, undefined), _1: children };
    }
    case "deleted": {
      return { _0: _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("del", props, children, undefined), _1: children };
    }
    case "link": {
      const attrs = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(mark, "attrs");
      let raw_href;
      if (attrs === undefined) {
        raw_href = "";
      } else {
        const _Some = attrs;
        const _a = _Some;
        raw_href = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_a, "href"), "");
      }
      if (ctx.allow_pending_streaming_link && raw_href === _M0FP37xmatrix8web__mbt17memory__selection35pdh__streaming__pending__link__href) {
        const _p = "pending";
        _M0MPB3Map3setGsRPC14json4JsonE(props, "dataStreamingLink", new _M0DTPC14json4Json6String(_p));
        return { _0: _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("a", props, children, undefined), _1: children };
      }
      let href;
      if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0MPB3Map3getGsbE(ctx.lone_ref_urls, raw_href), _M0FP37xmatrix8web__mbt17memory__selection22pdh__mark__to__elementN6constrS3848)) {
        href = raw_href;
      } else {
        const _bind$2 = _M0MPB3Map3getGssE(ctx.media_hashes, raw_href);
        href = _M0FP37xmatrix8web__mbt17memory__selection28pdh__message__url__transform(raw_href, !(_bind$2 === undefined), _M0IPC16option6OptionPB2Eq5equalGbE(_M0MPB3Map3getGsbE(ctx.valid_github_urls, raw_href), _M0FP37xmatrix8web__mbt17memory__selection22pdh__mark__to__elementN6constrS3849));
      }
      if (href.length > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(props, "href", new _M0DTPC14json4Json6String(href));
      }
      if (attrs === undefined) {
      } else {
        const _Some = attrs;
        const _a = _Some;
        const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_a, "title");
        if (_bind$2 === undefined) {
        } else {
          const _Some$2 = _bind$2;
          const _t = _Some$2;
          if (_t.length > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(props, "title", new _M0DTPC14json4Json6String(_t));
          }
        }
      }
      return { _0: _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("a", props, children, undefined), _1: children };
    }
    case "strong": {
      return { _0: _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("strong", props, children, undefined), _1: children };
    }
    case "em": {
      return { _0: _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("em", props, children, undefined), _1: children };
    }
    case "strike": {
      return { _0: _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("s", props, children, undefined), _1: children };
    }
    default: {
      return { _0: _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("code", props, children, undefined), _1: children };
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection22pdh__add__change__prop(node, props) {
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "attrs");
  if (_bind === undefined) {
    return;
  } else {
    const _Some = _bind;
    const _attrs = _Some;
    const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_attrs, "change");
    if (_bind$2 === undefined) {
      return;
    } else {
      const _Some$2 = _bind$2;
      const _chg = _Some$2;
      if (_chg.length > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(props, "dataChange", new _M0DTPC14json4Json6String(_chg));
        return;
      } else {
        return;
      }
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection29pdh__extract__language__token(raw_info) {
  const trimmed = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(raw_info);
  let end = 0;
  while (true) {
    if (end < trimmed.length) {
      const _tmp = end;
      const cu = _tmp >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp) : $oob();
      if (_M0FP37xmatrix8web__mbt17memory__selection20is__ascii__alnum__cu(cu) || (cu === 95 || (cu === 43 || cu === 45))) {
        end = end + 1 | 0;
      } else {
        break;
      }
      continue;
    } else {
      break;
    }
  }
  return trimmed.substring(0, end);
}
function _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodesN6appendS3880(_env, child) {
  const stack_children = _env._1;
  const out = _env._0;
  const slen = stack_children.len;
  if (slen > 0) {
    const _bind = slen - 1 | 0;
    if (_bind < 0 || _bind >= stack_children.len) {
      $panic();
    }
    _M0MPC15array5Array4pushGUiiEE(stack_children.buf[_bind], child);
    return;
  } else {
    _M0MPC15array5Array4pushGUiiEE(out, child);
    return;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodes(nodes_opt, ctx, in_blockquote) {
  let nodes;
  _L: {
    _L$2: {
      if (nodes_opt === undefined) {
        break _L$2;
      } else {
        const _Some = nodes_opt;
        const _arr = _Some;
        if (_arr.len > 0) {
          nodes = _arr;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const stack_marks = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const stack_children = new _M0TPB5ArrayGRPB5ArrayGRPC14json4JsonEE([], 0);
  const _env = { _0: out, _1: stack_children };
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < nodes.len) {
      _L$2: {
        if (i < 0 || i >= nodes.len) {
          $panic();
        }
        const _bind = nodes.buf[i];
        let node;
        if (_bind.$tag === 6) {
          const _Object = _bind;
          node = _Object._0;
        } else {
          break _L$2;
        }
        let has_code_mark = false;
        const outer_marks = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
        const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "marks");
        if (_bind$2 === undefined) {
        } else {
          const _Some = _bind$2;
          const _marr = _Some;
          let _tmp$2 = 0;
          while (true) {
            const m = _tmp$2;
            if (m < _marr.len) {
              if (m < 0 || m >= _marr.len) {
                $panic();
              }
              const _bind$3 = _marr.buf[m];
              if (_bind$3.$tag === 6) {
                const _Object = _bind$3;
                const _mk = _Object._0;
                if (_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_mk, "type"), "") === "code") {
                  has_code_mark = true;
                } else {
                  _M0MPC15array5Array4pushGUiiEE(outer_marks, _mk);
                }
              }
              _tmp$2 = m + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        let keep = 0;
        while (true) {
          let _tmp$2;
          if (keep < stack_marks.len) {
            let _tmp$3;
            if (keep < outer_marks.len) {
              const _bind$3 = keep;
              if (_bind$3 < 0 || _bind$3 >= stack_marks.len) {
                $panic();
              }
              const _tmp$4 = stack_marks.buf[_bind$3];
              const _bind$4 = keep;
              if (_bind$4 < 0 || _bind$4 >= outer_marks.len) {
                $panic();
              }
              _tmp$3 = _M0FP37xmatrix8web__mbt17memory__selection17pdh__marks__equal(_tmp$4, outer_marks.buf[_bind$4]);
            } else {
              _tmp$3 = false;
            }
            _tmp$2 = _tmp$3;
          } else {
            _tmp$2 = false;
          }
          if (_tmp$2) {
            keep = keep + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        while (true) {
          if (stack_marks.len > keep) {
            _M0MPC15array5Array3popGRPB3MapGsRPC14json4JsonEE(stack_marks);
            _M0MPC15array5Array3popGRPB3MapGsRPC14json4JsonEE(stack_children);
            continue;
          } else {
            break;
          }
        }
        while (true) {
          if (stack_marks.len < outer_marks.len) {
            const _bind$3 = stack_marks.len;
            if (_bind$3 < 0 || _bind$3 >= outer_marks.len) {
              $panic();
            }
            const mark = outer_marks.buf[_bind$3];
            const _bind$4 = _M0FP37xmatrix8web__mbt17memory__selection22pdh__mark__to__element(mark, ctx);
            const _el = _bind$4._0;
            const _el_children = _bind$4._1;
            _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodesN6appendS3880(_env, new _M0DTPC14json4Json6Object(_el));
            _M0MPC15array5Array4pushGUiiEE(stack_marks, mark);
            _M0MPC15array5Array4pushGUiiEE(stack_children, _el_children);
            continue;
          } else {
            break;
          }
        }
        const pos = _M0FP37xmatrix8web__mbt17memory__selection23pdh__to__position__json(node);
        const ntype = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "");
        if (ntype === "diff_elided") {
          const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "attrs");
          let chars;
          if (_bind$3 === undefined) {
            chars = "0";
          } else {
            const _Some = _bind$3;
            const _a = _Some;
            const _bind$4 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__number(_a, "chars");
            if (_bind$4.$tag === 1) {
              const _Some$2 = _bind$4;
              const _n = _Some$2._0;
              chars = _M0MPC13int3Int18to__string_2einner(_M0MPC16double6Double7to__int(_n), 10);
            } else {
              chars = "0";
            }
          }
          const _bind$4 = [];
          const props = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(props, "dataElidedChars", new _M0DTPC14json4Json6String(chars));
          const _p = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element(_M0FP37xmatrix8web__mbt17memory__selection22pdh__diff__elided__tag, props, new _M0TPB5ArrayGRPC14json4JsonE([], 0), undefined);
          _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodesN6appendS3880(_env, new _M0DTPC14json4Json6Object(_p));
          break _L$2;
        }
        if (ntype === "text") {
          const value = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "text"), "");
          if (has_code_mark) {
            const code_children = value.length > 0 ? new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8web__mbt17memory__selection15pdh__make__text(value, undefined)], 1) : new _M0TPB5ArrayGRPC14json4JsonE([], 0);
            const _bind$3 = [];
            const _p = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("code", _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined), code_children, pos);
            _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodesN6appendS3880(_env, new _M0DTPC14json4Json6Object(_p));
          } else {
            if (value.length > 0) {
              _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodesN6appendS3880(_env, _M0FP37xmatrix8web__mbt17memory__selection15pdh__make__text(value, pos));
            }
          }
          break _L$2;
        }
        if (ntype === "image") {
          const attrs = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "attrs");
          let raw_src;
          if (attrs === undefined) {
            raw_src = "";
          } else {
            const _Some = attrs;
            const _a = _Some;
            raw_src = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_a, "src"), "");
          }
          const _bind$3 = _M0MPB3Map3getGssE(ctx.media_hashes, raw_src);
          const transformed = _M0FP37xmatrix8web__mbt17memory__selection28pdh__message__url__transform(raw_src, !(_bind$3 === undefined), _M0IPC16option6OptionPB2Eq5equalGbE(_M0MPB3Map3getGsbE(ctx.valid_github_urls, raw_src), _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodesN6constrS3881));
          const place = _M0FP37xmatrix8web__mbt17memory__selection33pdh__attachment__place__from__src(transformed, _M0MPB3Map3getGssE(ctx.media_hashes, transformed));
          let alt;
          if (attrs === undefined) {
            alt = "";
          } else {
            const _Some = attrs;
            const _a = _Some;
            alt = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_a, "alt"), "");
          }
          let _tmp$2;
          if (in_blockquote) {
            const _p = place.kind;
            const _p$2 = "none";
            _tmp$2 = !(_p === _p$2);
          } else {
            _tmp$2 = false;
          }
          if (_tmp$2) {
            _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodesN6appendS3880(_env, _M0FP37xmatrix8web__mbt17memory__selection15pdh__make__text(`![${alt}](${raw_src})`, pos));
            break _L$2;
          }
          if (place.kind === "number") {
            _M0MPC15array5Array4pushGiE(ctx.pictured_numbers, place.numValue);
          } else {
            if (place.kind === "hash") {
              const _bind$4 = _M0MPB3Map3getGssE(ctx.media_hashes, place.hashValue);
              if (_bind$4 === undefined) {
              } else {
                const _Some = _bind$4;
                const _h = _Some;
                _M0MPC15array5Array4pushGUiiEE(ctx.pictured_hashes, _h);
              }
            }
          }
          const _bind$4 = [];
          const props = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(props, "src", new _M0DTPC14json4Json6String(transformed));
          _M0MPB3Map3setGsRPC14json4JsonE(props, "alt", new _M0DTPC14json4Json6String(alt));
          if (attrs === undefined) {
          } else {
            const _Some = attrs;
            const _a = _Some;
            const _bind$5 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_a, "title");
            if (_bind$5 === undefined) {
            } else {
              const _Some$2 = _bind$5;
              const _t = _Some$2;
              if (_t.length > 0) {
                _M0MPB3Map3setGsRPC14json4JsonE(props, "title", new _M0DTPC14json4Json6String(_t));
              }
            }
          }
          const _p = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("img", props, new _M0TPB5ArrayGRPC14json4JsonE([], 0), pos);
          _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodesN6appendS3880(_env, new _M0DTPC14json4Json6Object(_p));
          break _L$2;
        }
        if (ntype === "hard_break") {
          const _bind$3 = [];
          const _p = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("br", _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined), new _M0TPB5ArrayGRPC14json4JsonE([], 0), pos);
          _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodesN6appendS3880(_env, new _M0DTPC14json4Json6Object(_p));
          break _L$2;
        }
        if (ntype === "markdown_inline") {
          const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "attrs");
          let source;
          if (_bind$3 === undefined) {
            source = "";
          } else {
            const _Some = _bind$3;
            const _a = _Some;
            source = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_a, "source"), "");
          }
          const _bind$4 = [];
          const props = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
          const _p = "";
          _M0MPB3Map3setGsRPC14json4JsonE(props, "dataMarkdown", new _M0DTPC14json4Json6String(_p));
          const children = source.length > 0 ? new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8web__mbt17memory__selection15pdh__make__text(source, undefined)], 1) : new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          const _p$2 = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("code", props, children, pos);
          _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodesN6appendS3880(_env, new _M0DTPC14json4Json6Object(_p$2));
        }
        break _L$2;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8web__mbt17memory__selection25pdh__collect__child__text(node) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "content");
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _arr = _Some;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _arr.len) {
        if (i < 0 || i >= _arr.len) {
          $panic();
        }
        const _bind$2 = _arr.buf[i];
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          const _c = _Object._0;
          const _p = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_c, "text"), "");
          buf.val = `${buf.val}${_p}`;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt17memory__selection25pdh__convert__block__node(node, ctx, is_top_level, in_blockquote) {
  const pos = _M0FP37xmatrix8web__mbt17memory__selection23pdh__to__position__json(node);
  const _bind = [];
  const props = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0FP37xmatrix8web__mbt17memory__selection22pdh__add__change__prop(node, props);
  const ntype = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "");
  const content = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "content");
  _L: {
    _L$2: {
      switch (ntype) {
        case "paragraph": {
          if (!in_blockquote && _M0FP37xmatrix8web__mbt17memory__selection38pdh__is__attachment__picture__row__obj(node, ctx.media_hashes)) {
            const _p = "true";
            _M0MPB3Map3setGsRPC14json4JsonE(props, "dataPictureRow", new _M0DTPC14json4Json6String(_p));
          }
          const children = _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodes(content, ctx, in_blockquote);
          const _p = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("p", props, children, pos);
          return new _M0DTPC14json4Json6Object(_p);
        }
        case "heading": {
          const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "attrs");
          let raw_level;
          if (_bind$2 === undefined) {
            raw_level = 1;
          } else {
            const _Some = _bind$2;
            const _a = _Some;
            const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__number(_a, "level");
            if (_bind$3.$tag === 1) {
              const _Some$2 = _bind$3;
              const _n = _Some$2._0;
              raw_level = _M0MPC16double6Double7to__int(_n);
            } else {
              raw_level = 1;
            }
          }
          const level = raw_level >= 1 && raw_level <= 6 ? raw_level : 1;
          const children$2 = _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodes(content, ctx, in_blockquote);
          const _p$2 = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element(`h${_M0MPC13int3Int18to__string_2einner(level, 10)}`, props, children$2, pos);
          return new _M0DTPC14json4Json6Object(_p$2);
        }
        case "horizontal_rule": {
          const _p$3 = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("hr", props, new _M0TPB5ArrayGRPC14json4JsonE([], 0), pos);
          return new _M0DTPC14json4Json6Object(_p$3);
        }
        case "blockquote": {
          const children$3 = _M0FP37xmatrix8web__mbt17memory__selection26pdh__convert__block__nodes(content, ctx, false, true);
          const _p$4 = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("blockquote", props, children$3, pos);
          return new _M0DTPC14json4Json6Object(_p$4);
        }
        case "code_block": {
          const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "attrs");
          let raw_info;
          if (_bind$3 === undefined) {
            raw_info = "";
          } else {
            const _Some = _bind$3;
            const _a = _Some;
            raw_info = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_a, "language"), ""));
          }
          const language = _M0FP37xmatrix8web__mbt17memory__selection29pdh__extract__language__token(raw_info);
          const code_text = _M0FP37xmatrix8web__mbt17memory__selection25pdh__collect__child__text(node);
          if (language.length > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(props, "dataLanguage", new _M0DTPC14json4Json6String(language));
          }
          if (is_top_level && _M0IPC16option6OptionPB2Eq5equalGbE(_M0MPB3Map3getGsbE(ctx.norn_run_infos, raw_info), _M0FP37xmatrix8web__mbt17memory__selection25pdh__convert__block__nodeN6constrS3978)) {
            const idx = ctx.norn_run_count;
            ctx.norn_run_count = idx + 1 | 0;
            const _p$5 = _M0MPC13int3Int18to__string_2einner(idx, 10);
            _M0MPB3Map3setGsRPC14json4JsonE(props, "dataNornRunIndex", new _M0DTPC14json4Json6String(_p$5));
          }
          const code_children = code_text.length > 0 ? new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8web__mbt17memory__selection15pdh__make__text(code_text, undefined)], 1) : new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          const _bind$4 = [];
          const _p$5 = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("code", _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined), code_children, undefined);
          const code_el = new _M0DTPC14json4Json6Object(_p$5);
          const _p$6 = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("pre", props, new _M0TPB5ArrayGRPC14json4JsonE([code_el], 1), pos);
          return new _M0DTPC14json4Json6Object(_p$6);
        }
        case "bullet_list": {
          break _L$2;
        }
        case "table_row": {
          break _L$2;
        }
        case "ordered_list": {
          const _bind$5 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "attrs");
          let order;
          if (_bind$5 === undefined) {
            order = 1;
          } else {
            const _Some = _bind$5;
            const _a = _Some;
            const _bind$6 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__number(_a, "order");
            if (_bind$6.$tag === 1) {
              const _Some$2 = _bind$6;
              const _n = _Some$2._0;
              order = _M0MPC16double6Double7to__int(_n);
            } else {
              order = 1;
            }
          }
          if (order !== 1) {
            const _p$7 = order + 0;
            const _p$8 = undefined;
            _M0MPB3Map3setGsRPC14json4JsonE(props, "start", new _M0DTPC14json4Json6Number(_p$7, _p$8));
          }
          const children$4 = _M0FP37xmatrix8web__mbt17memory__selection26pdh__convert__block__nodes(content, ctx, false, in_blockquote);
          const _p$7 = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("ol", props, children$4, pos);
          return new _M0DTPC14json4Json6Object(_p$7);
        }
        case "list_item": {
          const _bind$6 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "attrs");
          if (_bind$6 === undefined) {
          } else {
            const _Some = _bind$6;
            const _a = _Some;
            const _bind$7 = _M0FP37xmatrix8web__mbt17memory__selection15json__get__bool(_a, "checked");
            if (_bind$7 === -1) {
            } else {
              const _Some$2 = _bind$7;
              const _x = _Some$2;
              if (_x === true) {
                const _p$8 = "true";
                _M0MPB3Map3setGsRPC14json4JsonE(props, "dataChecked", new _M0DTPC14json4Json6String(_p$8));
              } else {
                const _p$8 = "false";
                _M0MPB3Map3setGsRPC14json4JsonE(props, "dataChecked", new _M0DTPC14json4Json6String(_p$8));
              }
            }
          }
          const children$5 = _M0FP37xmatrix8web__mbt17memory__selection26pdh__convert__block__nodes(content, ctx, false, in_blockquote);
          const _p$8 = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("li", props, children$5, pos);
          return new _M0DTPC14json4Json6Object(_p$8);
        }
        case "table": {
          const rows = _M0FP37xmatrix8web__mbt17memory__selection26pdh__convert__block__nodes(content, ctx, false, in_blockquote);
          const _bind$7 = [];
          const _p$9 = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("tbody", _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined), rows, undefined);
          const tbody = new _M0DTPC14json4Json6Object(_p$9);
          const _p$10 = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("table", props, new _M0TPB5ArrayGRPC14json4JsonE([tbody], 1), pos);
          return new _M0DTPC14json4Json6Object(_p$10);
        }
        case "table_header": {
          break _L;
        }
        case "table_cell": {
          break _L;
        }
        case "markdown": {
          const text = _M0FP37xmatrix8web__mbt17memory__selection25pdh__collect__child__text(node);
          const _p$11 = "";
          _M0MPB3Map3setGsRPC14json4JsonE(props, "dataMarkdown", new _M0DTPC14json4Json6String(_p$11));
          const children$6 = text.length > 0 ? new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8web__mbt17memory__selection15pdh__make__text(text, undefined)], 1) : new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          const _p$12 = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element("pre", props, children$6, pos);
          return new _M0DTPC14json4Json6Object(_p$12);
        }
        default: {
          return undefined;
        }
      }
    }
    const tag = ntype === "bullet_list" ? "ul" : "tr";
    const children = _M0FP37xmatrix8web__mbt17memory__selection26pdh__convert__block__nodes(content, ctx, false, in_blockquote);
    const _p = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element(tag, props, children, pos);
    return new _M0DTPC14json4Json6Object(_p);
  }
  const tag = ntype === "table_header" ? "th" : "td";
  const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "attrs");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _a = _Some;
    const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_a, "align");
    if (_bind$3 === undefined) {
    } else {
      const _Some$2 = _bind$3;
      const _al = _Some$2;
      if (_al.length > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(props, "dataAlign", new _M0DTPC14json4Json6String(_al));
      }
    }
  }
  const children = _M0FP37xmatrix8web__mbt17memory__selection27pdh__convert__inline__nodes(content, ctx, in_blockquote);
  const _p = _M0FP37xmatrix8web__mbt17memory__selection18pdh__make__element(tag, props, children, pos);
  return new _M0DTPC14json4Json6Object(_p);
}
function _M0FP37xmatrix8web__mbt17memory__selection26pdh__convert__block__nodes(nodes_opt, ctx, is_top_level, in_blockquote) {
  let nodes;
  _L: {
    _L$2: {
      if (nodes_opt === undefined) {
        break _L$2;
      } else {
        const _Some = nodes_opt;
        const _arr = _Some;
        if (_arr.len > 0) {
          nodes = _arr;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < nodes.len) {
      if (i < 0 || i >= nodes.len) {
        $panic();
      }
      const _bind = nodes.buf[i];
      if (_bind.$tag === 6) {
        const _Object = _bind;
        const _m = _Object._0;
        const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection25pdh__convert__block__node(_m, ctx, is_top_level, in_blockquote);
        if (_bind$2 === undefined) {
        } else {
          const _Some = _bind$2;
          const _converted = _Some;
          _M0MPC15array5Array4pushGUiiEE(out, _converted);
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8web__mbt17memory__selection31pdh__page__json__to__hast__json(doc_json, allow_pending_streaming_link, initial_norn_run_count, media_hashes_json, valid_github_urls_json, lone_ref_urls_json, norn_run_infos_json) {
  const ctx = new _M0TP37xmatrix8web__mbt17memory__selection10PdhContext(allow_pending_streaming_link, _M0FP37xmatrix8web__mbt17memory__selection23pdh__parse__string__map(media_hashes_json), _M0FP37xmatrix8web__mbt17memory__selection23pdh__parse__string__set(valid_github_urls_json), _M0FP37xmatrix8web__mbt17memory__selection23pdh__parse__string__set(lone_ref_urls_json), _M0FP37xmatrix8web__mbt17memory__selection23pdh__parse__string__set(norn_run_infos_json), new _M0TPB5ArrayGiE([], 0), new _M0TPB5ArrayGsE([], 0), initial_norn_run_count);
  let content;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(doc_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          const _m = _Object._0;
          content = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(_m, "content");
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    content = undefined;
  }
  const children = _M0FP37xmatrix8web__mbt17memory__selection26pdh__convert__block__nodes(content, ctx, true, false);
  const _bind = [];
  const root = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = "root";
  _M0MPB3Map3setGsRPC14json4JsonE(root, "type", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(root, "children", new _M0DTPC14json4Json5Array(children));
  const _tmp = _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(root), false, 0, undefined);
  const _bind$2 = ctx.pictured_numbers;
  const _tmp$2 = _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(_bind$2.buf, 0, _bind$2.len));
  const _bind$3 = ctx.pictured_hashes;
  return new _M0TP37xmatrix8web__mbt17memory__selection23MbtPageJsonToHastResult(_tmp, _tmp$2, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(new _M0TPB9ArrayViewGsE(_bind$3.buf, 0, _bind$3.len)), ctx.norn_run_count);
}
function _M0FP37xmatrix8web__mbt17memory__selection22msm__is__heading__line(line) {
  const len = line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      let _tmp$2;
      if (i < 3) {
        const _tmp$3 = i;
        _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 32;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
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
  let hashes = 0;
  while (true) {
    let _tmp;
    if ((i + hashes | 0) < len) {
      let _tmp$2;
      if (hashes < 6) {
        const _tmp$3 = i + hashes | 0;
        _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 35;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      hashes = hashes + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (hashes === 0) {
    return false;
  }
  const after = i + hashes | 0;
  return after === len || ((after >>> 0 < line.length ? line.charCodeAt(after) : $oob()) === 32 || (after >>> 0 < line.length ? line.charCodeAt(after) : $oob()) === 9);
}
function _M0FP37xmatrix8web__mbt17memory__selection23msm__parse__fence__open(line) {
  const len = line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      let _tmp$2;
      if (i < 3) {
        const _tmp$3 = i;
        _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 32;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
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
  if (i >= len) {
    return _M0FP37xmatrix8web__mbt17memory__selection23msm__parse__fence__openN5tupleS4085;
  }
  const _tmp = i;
  const ch = _tmp >>> 0 < line.length ? line.charCodeAt(_tmp) : $oob();
  if (ch !== 96 && ch !== 126) {
    return _M0FP37xmatrix8web__mbt17memory__selection23msm__parse__fence__openN5tupleS4086;
  }
  let count = 0;
  while (true) {
    let _tmp$2;
    if ((i + count | 0) < len) {
      const _tmp$3 = i + count | 0;
      _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === ch;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      count = count + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return count >= 3 ? { _0: ch, _1: count } : _M0FP37xmatrix8web__mbt17memory__selection23msm__parse__fence__openN5tupleS4087;
}
function _M0FP37xmatrix8web__mbt17memory__selection21msm__is__fence__close(line, fchar, flen) {
  const len = line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      let _tmp$2;
      if (i < 3) {
        const _tmp$3 = i;
        _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 32;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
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
  let count = 0;
  while (true) {
    let _tmp;
    if ((i + count | 0) < len) {
      const _tmp$2 = i + count | 0;
      _tmp = (_tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob()) === fchar;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      count = count + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (count < flen) {
    return false;
  }
  let _tmp = i + count | 0;
  while (true) {
    const j = _tmp;
    if (j < len) {
      const cu = j >>> 0 < line.length ? line.charCodeAt(j) : $oob();
      if (cu !== 32 && cu !== 9) {
        return false;
      }
      _tmp = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt17memory__selection31msm__is__top__level__list__item(line) {
  const len = line.length;
  let i = 0;
  let _tmp;
  if (i < len) {
    const _tmp$2 = i;
    _tmp = (_tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob()) === 32;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    i = 1;
  }
  if (i >= len) {
    return false;
  }
  const _tmp$2 = i;
  const cu = _tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob();
  if (cu === 45 || (cu === 42 || cu === 43)) {
    const next = i + 1 | 0;
    return next < len && ((next >>> 0 < line.length ? line.charCodeAt(next) : $oob()) === 32 || (next >>> 0 < line.length ? line.charCodeAt(next) : $oob()) === 9);
  }
  if (cu >= 48 && cu <= 57) {
    let j = i;
    while (true) {
      let _tmp$3;
      if (j < len) {
        const _tmp$4 = j;
        const _p = _tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob();
        _tmp$3 = _p >= 48 && _p <= 57;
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
    if (j < len) {
      const _tmp$3 = j;
      const sep = _tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob();
      if ((sep === 46 || sep === 41) && (j + 1 | 0) < len) {
        const _tmp$4 = j + 1 | 0;
        const ws = _tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob();
        return ws === 32 || ws === 9;
      }
    }
  }
  return false;
}
function _M0FP37xmatrix8web__mbt17memory__selection19msm__is__table__row(line) {
  const len = line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      let _tmp$2;
      if (i < 3) {
        const _tmp$3 = i;
        _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 32;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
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
    _tmp = (_tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob()) !== 124;
  }
  if (_tmp) {
    return false;
  }
  let end = len;
  while (true) {
    if (end > i) {
      const _tmp$2 = end - 1 | 0;
      const cu = _tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob();
      if (cu === 32 || cu === 9) {
        end = end - 1 | 0;
      } else {
        break;
      }
      continue;
    } else {
      break;
    }
  }
  if (end > (i + 1 | 0)) {
    const _tmp$2 = end - 1 | 0;
    return (_tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob()) === 124;
  } else {
    return false;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection31msm__is__indented__continuation(line) {
  const len = line.length;
  if (len === 0) {
    return false;
  }
  const c0 = 0 >>> 0 < line.length ? line.charCodeAt(0) : $oob();
  if (c0 === 9) {
    return true;
  }
  return len >= 2 && ((c0 === 32 || c0 === 9) && ((1 >>> 0 < line.length ? line.charCodeAt(1) : $oob()) === 32 || (1 >>> 0 < line.length ? line.charCodeAt(1) : $oob()) === 9));
}
function _M0FP37xmatrix8web__mbt17memory__selection21msm__strip__md__links(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const cu = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      let bracket_pos;
      let _tmp$2;
      if (cu === 33) {
        let _tmp$3;
        if ((i + 1 | 0) < len) {
          const _tmp$4 = i + 1 | 0;
          _tmp$3 = (_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) === 91;
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        bracket_pos = i + 1 | 0;
      } else {
        bracket_pos = cu === 91 ? i : -1;
      }
      if (bracket_pos >= 0) {
        let close_b = bracket_pos + 1 | 0;
        let valid_label = false;
        while (true) {
          if (close_b < len) {
            const _tmp$3 = close_b;
            const c = _tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob();
            if (c === 91) {
              break;
            }
            if (c === 93) {
              valid_label = true;
              break;
            }
            close_b = close_b + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$3;
        if (valid_label) {
          let _tmp$4;
          if ((close_b + 1 | 0) < len) {
            const _tmp$5 = close_b + 1 | 0;
            _tmp$4 = (_tmp$5 >>> 0 < s.length ? s.charCodeAt(_tmp$5) : $oob()) === 40;
          } else {
            _tmp$4 = false;
          }
          _tmp$3 = _tmp$4;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          let close_p = close_b + 2 | 0;
          let valid_url = false;
          while (true) {
            if (close_p < len) {
              const _tmp$4 = close_p;
              const c = _tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob();
              if (c === 40) {
                break;
              }
              if (c === 41) {
                valid_url = true;
                break;
              }
              close_p = close_p + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (valid_url) {
            const _p = s.substring(bracket_pos + 1 | 0, close_b);
            buf.val = `${buf.val}${_p}`;
            i = close_p + 1 | 0;
            continue;
          }
        }
      }
      const _p = s.substring(i, i + 1 | 0);
      buf.val = `${buf.val}${_p}`;
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt17memory__selection31msm__strip__line__list__markers(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      let at_line_start;
      if (i === 0) {
        at_line_start = true;
      } else {
        const _tmp = i - 1 | 0;
        at_line_start = (_tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob()) === 10;
      }
      if (at_line_start) {
        let j = i;
        while (true) {
          let _tmp;
          if (j < len) {
            let _tmp$2;
            const _tmp$3 = j;
            if ((_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob()) === 32) {
              _tmp$2 = true;
            } else {
              const _tmp$4 = j;
              _tmp$2 = (_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) === 9;
            }
            _tmp = _tmp$2;
          } else {
            _tmp = false;
          }
          if (_tmp) {
            j = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let marker_end = -1;
        if (j < len) {
          const _tmp = j;
          const cu = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
          if (cu === 45 || (cu === 42 || cu === 43)) {
            marker_end = j + 1 | 0;
          } else {
            if (cu >= 48 && cu <= 57) {
              let d = j;
              while (true) {
                let _tmp$2;
                if (d < len) {
                  const _tmp$3 = d;
                  const _p = _tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob();
                  _tmp$2 = _p >= 48 && _p <= 57;
                } else {
                  _tmp$2 = false;
                }
                if (_tmp$2) {
                  d = d + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              let _tmp$2;
              if (d < len) {
                let _tmp$3;
                const _tmp$4 = d;
                if ((_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) === 46) {
                  _tmp$3 = true;
                } else {
                  const _tmp$5 = d;
                  _tmp$3 = (_tmp$5 >>> 0 < s.length ? s.charCodeAt(_tmp$5) : $oob()) === 41;
                }
                _tmp$2 = _tmp$3;
              } else {
                _tmp$2 = false;
              }
              if (_tmp$2) {
                marker_end = d + 1 | 0;
              }
            }
          }
        }
        if (marker_end > 0 && marker_end < len) {
          let ws_end = marker_end;
          while (true) {
            let _tmp;
            if (ws_end < len) {
              let _tmp$2;
              const _tmp$3 = ws_end;
              if ((_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob()) === 32) {
                _tmp$2 = true;
              } else {
                const _tmp$4 = ws_end;
                _tmp$2 = (_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) === 9;
              }
              _tmp = _tmp$2;
            } else {
              _tmp = false;
            }
            if (_tmp) {
              ws_end = ws_end + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (ws_end > marker_end) {
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
            i = ws_end;
            continue;
          }
        }
      }
      const _p = s.substring(i, i + 1 | 0);
      buf.val = `${buf.val}${_p}`;
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt17memory__selection35msm__normalize__memory__match__text(text) {
  const s1_buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < text.length) {
      if ((i >>> 0 < text.length ? text.charCodeAt(i) : $oob()) !== 96) {
        const _p = text.substring(i, i + 1 | 0);
        s1_buf.val = `${s1_buf.val}${_p}`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const s2 = _M0FP37xmatrix8web__mbt17memory__selection21msm__strip__md__links(s1_buf.val);
  const s3 = _M0FP37xmatrix8web__mbt17memory__selection31msm__strip__line__list__markers(s2);
  const out = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let in_ws = false;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < s3.length) {
      _L: {
        const cu = i >>> 0 < s3.length ? s3.charCodeAt(i) : $oob();
        if (cu === 42 || (cu === 95 || cu === 126)) {
          break _L;
        }
        if (cu === 62 || (cu === 35 || _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu))) {
          if (!in_ws) {
            _M0IPB13StringBuilderPB6Logger11write__char(out, 32);
            in_ws = true;
          }
        } else {
          const _p = s3.substring(i, i + 1 | 0);
          out.val = `${out.val}${_p}`;
          in_ws = false;
        }
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(_M0FP37xmatrix8web__mbt17memory__selection8trim__ws(out.val));
}
function _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocksN5flushS4166(_env) {
  const current_start = _env._4;
  const current_end = _env._3;
  const full_body = _env._2;
  const blocks = _env._1;
  const current_kind = _env._0;
  if (current_start.val >= 0 && current_end.val > current_start.val) {
    const text = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(full_body.substring(current_start.val, current_end.val));
    if (text.length > 0) {
      _M0MPC15array5Array4pushGUiiEE(blocks, new _M0TP37xmatrix8web__mbt17memory__selection20MbtSectionProseBlock(current_start.val, current_start.val + text.length | 0, text));
    }
  }
  current_start.val = -1;
  current_kind.val = 0;
}
function _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocks(full_body, body_start, body_end) {
  const clamped_start = body_start < 0 ? 0 : body_start;
  const clamped_end = body_end > full_body.length ? full_body.length : body_end;
  if (clamped_start >= clamped_end) {
    return [];
  }
  const blocks = new _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection20MbtSectionProseBlockE([], 0);
  let cursor = clamped_start;
  const current_start = new _M0TPB8MutLocalGiE(-1);
  const current_end = new _M0TPB8MutLocalGiE(clamped_start);
  const current_kind = new _M0TPB8MutLocalGiE(0);
  let fence_char = 0;
  let fence_len = 0;
  const _env = { _0: current_kind, _1: blocks, _2: full_body, _3: current_end, _4: current_start };
  while (true) {
    if (cursor < clamped_end) {
      const line_start = cursor;
      let line_end = cursor;
      while (true) {
        let _tmp;
        if (line_end < clamped_end) {
          const _tmp$2 = line_end;
          _tmp = (_tmp$2 >>> 0 < full_body.length ? full_body.charCodeAt(_tmp$2) : $oob()) !== 10;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          line_end = line_end + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (line_end < clamped_end) {
        line_end = line_end + 1 | 0;
      }
      cursor = line_end;
      let no_nl_end = line_end;
      let _tmp;
      if (no_nl_end > line_start) {
        const _tmp$2 = no_nl_end - 1 | 0;
        _tmp = (_tmp$2 >>> 0 < full_body.length ? full_body.charCodeAt(_tmp$2) : $oob()) === 10;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        no_nl_end = no_nl_end - 1 | 0;
      }
      let _tmp$2;
      if (no_nl_end > line_start) {
        const _tmp$3 = no_nl_end - 1 | 0;
        _tmp$2 = (_tmp$3 >>> 0 < full_body.length ? full_body.charCodeAt(_tmp$3) : $oob()) === 13;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        no_nl_end = no_nl_end - 1 | 0;
      }
      const line_no_nl = full_body.substring(line_start, no_nl_end);
      const trimmed = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(line_no_nl);
      if (current_kind.val === 4) {
        current_end.val = line_end;
        if (_M0FP37xmatrix8web__mbt17memory__selection21msm__is__fence__close(line_no_nl, fence_char, fence_len)) {
          _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocksN5flushS4166(_env);
        }
        continue;
      }
      if (trimmed.length === 0) {
        _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocksN5flushS4166(_env);
        continue;
      }
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection23msm__parse__fence__open(line_no_nl);
      const _fc = _bind._0;
      const _fl = _bind._1;
      if (_fc !== 0) {
        _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocksN5flushS4166(_env);
        current_start.val = line_start;
        current_end.val = line_end;
        current_kind.val = 4;
        fence_char = _fc;
        fence_len = _fl;
        continue;
      }
      if (_M0FP37xmatrix8web__mbt17memory__selection22msm__is__heading__line(line_no_nl)) {
        _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocksN5flushS4166(_env);
        current_start.val = line_start;
        current_end.val = line_end;
        current_kind.val = 1;
        _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocksN5flushS4166(_env);
        continue;
      }
      if (_M0FP37xmatrix8web__mbt17memory__selection19msm__is__table__row(line_no_nl)) {
        if (current_kind.val !== 3) {
          _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocksN5flushS4166(_env);
          current_start.val = line_start;
          current_kind.val = 3;
        }
        current_end.val = line_end;
        continue;
      }
      if (_M0FP37xmatrix8web__mbt17memory__selection31msm__is__top__level__list__item(line_no_nl)) {
        _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocksN5flushS4166(_env);
        current_start.val = line_start;
        current_end.val = line_end;
        current_kind.val = 2;
        continue;
      }
      if (current_kind.val === 2) {
        if (_M0FP37xmatrix8web__mbt17memory__selection31msm__is__indented__continuation(line_no_nl)) {
          current_end.val = line_end;
          continue;
        }
        _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocksN5flushS4166(_env);
      } else {
        if (current_kind.val === 3) {
          _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocksN5flushS4166(_env);
        }
      }
      if (current_start.val < 0) {
        current_start.val = line_start;
        current_kind.val = 1;
      }
      current_end.val = line_end;
      continue;
    } else {
      break;
    }
  }
  _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocksN5flushS4166(_env);
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt17memory__selection20MbtSectionProseBlockE(blocks.buf, 0, blocks.len));
}
function _M0FP37xmatrix8web__mbt17memory__selection30msm__find__focus__block__range(prose_blocks, focus_texts) {
  const needles = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < focus_texts.length) {
      const n = _M0FP37xmatrix8web__mbt17memory__selection35msm__normalize__memory__match__text(i >>> 0 < focus_texts.length ? focus_texts[i] : $oob());
      if (n.length >= 3) {
        _M0MPC15array5Array4pushGUiiEE(needles, n);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (needles.len === 0) {
    return _M0FP37xmatrix8web__mbt17memory__selection30msm__find__focus__block__rangeN5tupleS4197;
  }
  let first = -1;
  let last = -1;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < prose_blocks.length) {
      _L: {
        const haystack = _M0FP37xmatrix8web__mbt17memory__selection35msm__normalize__memory__match__text((i >>> 0 < prose_blocks.length ? prose_blocks[i] : $oob()).text);
        if (haystack.length === 0) {
          break _L;
        }
        let matched = false;
        let _tmp$3 = 0;
        while (true) {
          const j = _tmp$3;
          if (j < needles.len) {
            if (j < 0 || j >= needles.len) {
              $panic();
            }
            const needle = needles.buf[j];
            if (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(haystack, needle) || haystack.length >= 12 && _M0FP37xmatrix8web__mbt17memory__selection13str__contains(needle, haystack)) {
              matched = true;
              break;
            }
            _tmp$3 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (matched) {
          if (first < 0) {
            first = i;
          }
          last = i;
        }
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return first < 0 ? _M0FP37xmatrix8web__mbt17memory__selection30msm__find__focus__block__rangeN5tupleS4198 : { _0: true, _1: first, _2: last };
}
function _M0FP37xmatrix8web__mbt17memory__selection38msm__find__memory__prose__block__range(markdown, query_text) {
  const needle = _M0FP37xmatrix8web__mbt17memory__selection35msm__normalize__memory__match__text(query_text);
  if (markdown.length === 0 || needle.length < 2) {
    return undefined;
  }
  const prose_blocks = _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocks(markdown, 0, markdown.length);
  if (prose_blocks.length === 0) {
    return undefined;
  }
  let has_best = false;
  let best_start = 0;
  let best_end = 0;
  let best_score = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < prose_blocks.length) {
      _L: {
        const block = i >>> 0 < prose_blocks.length ? prose_blocks[i] : $oob();
        const haystack = _M0FP37xmatrix8web__mbt17memory__selection35msm__normalize__memory__match__text(block.text);
        if (haystack.length === 0) {
          break _L;
        }
        if (haystack === needle) {
          return new _M0TP37xmatrix8web__mbt17memory__selection12MbtTextRange(block.start, block.end);
        }
        let score = 0;
        if (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(haystack, needle)) {
          const denom = haystack.length > 1 ? haystack.length : 1;
          score = 100 + (needle.length + 0) / (denom + 0);
        } else {
          if (haystack.length >= 12 && _M0FP37xmatrix8web__mbt17memory__selection13str__contains(needle, haystack)) {
            const denom = needle.length > 1 ? needle.length : 1;
            score = 80 + (haystack.length + 0) / (denom + 0);
          }
        }
        if (score > 0 && (!has_best || score > best_score)) {
          has_best = true;
          best_start = block.start;
          best_end = block.end;
          best_score = score;
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return has_best ? new _M0TP37xmatrix8web__mbt17memory__selection12MbtTextRange(best_start, best_end) : undefined;
}
function _M0FP37xmatrix8web__mbt17memory__selection32msm__resolve__diff__focus__texts(entries, has_target_section, target_section_id, has_clicked_index, clicked_index) {
  if (has_clicked_index && (clicked_index >= 0 && clicked_index < entries.length)) {
    const clicked = clicked_index >>> 0 < entries.length ? entries[clicked_index] : $oob();
    const _p = clicked.kind;
    const _p$2 = "removed";
    if (!(_p === _p$2)) {
      const txt = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(clicked.plainText);
      if (txt.length > 0) {
        return [txt];
      }
    }
  }
  const expected = has_target_section ? target_section_id : "";
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.length) {
      const e = i >>> 0 < entries.length ? entries[i] : $oob();
      let _tmp$2;
      if (e.blockId === expected) {
        const _p = e.kind;
        const _p$2 = "removed";
        _tmp$2 = !(_p === _p$2);
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        const txt = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(e.plainText);
        if (txt.length > 0) {
          _M0MPC15array5Array4pushGUiiEE(out, txt);
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt17memory__selection39msm__cap__max__blocks__by__char__budget(prose_blocks, focus_start, focus_end, requested_max_blocks) {
  const focus_span = (focus_end - focus_start | 0) + 1 | 0;
  const min_cap = requested_max_blocks < focus_span ? requested_max_blocks : focus_span;
  const min_required = min_cap > 1 ? min_cap : 1;
  let total_chars = 0;
  let count = 0;
  let i = focus_start;
  while (true) {
    if (i < prose_blocks.length && count < requested_max_blocks) {
      const _tmp = i;
      const len = (_tmp >>> 0 < prose_blocks.length ? prose_blocks[_tmp] : $oob()).text.length;
      if (count >= min_required && (total_chars + len | 0) > 1600) {
        break;
      }
      total_chars = total_chars + len | 0;
      count = count + 1 | 0;
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const capped = requested_max_blocks < count ? requested_max_blocks : count;
  return capped > 1 ? capped : 1;
}
function _M0FP37xmatrix8web__mbt17memory__selection28msm__prepare__section__slice(body, is_preamble, block_id, block_title, block_depth, block_start, block_end, section_start, section_end, focus_texts, has_max_blocks, max_blocks, has_context_blocks, context_blocks) {
  const trimmed_full_len = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(body).length;
  if (is_preamble) {
    const prose_blocks = _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocks(body, block_start, block_end);
    if (prose_blocks.length === 0) {
      return new _M0TP37xmatrix8web__mbt17memory__selection18MbtSliceWindowPrep(false, false, undefined, [], undefined, 0, 0, 0, 0, 0);
    }
    const _bind = focus_texts.length > 0 ? _M0FP37xmatrix8web__mbt17memory__selection30msm__find__focus__block__range(prose_blocks, focus_texts) : _M0FP37xmatrix8web__mbt17memory__selection28msm__prepare__section__sliceN5tupleS4257;
    const _has_focus = _bind._0;
    const _f_start = _bind._1;
    const _f_end = _bind._2;
    const base_max = has_max_blocks ? max_blocks : _has_focus ? 5 : 6;
    const eff_max = _M0FP37xmatrix8web__mbt17memory__selection39msm__cap__max__blocks__by__char__budget(prose_blocks, _f_start, _f_end, base_max);
    const ctx_blocks = has_context_blocks ? context_blocks : _has_focus ? 1 : eff_max;
    return new _M0TP37xmatrix8web__mbt17memory__selection18MbtSliceWindowPrep(true, false, undefined, prose_blocks, undefined, prose_blocks.length, _f_start, _f_end, ctx_blocks, eff_max);
  }
  const raw_heading_block = body.substring(block_start, block_end);
  const nl_in_block = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(raw_heading_block, "\n", 0);
  const heading_line_end = nl_in_block >= 0 ? (block_start + nl_in_block | 0) + 1 | 0 : block_end;
  let first_end = heading_line_end;
  let _tmp;
  if (first_end > block_start) {
    const _tmp$2 = first_end - 1 | 0;
    _tmp = (_tmp$2 >>> 0 < body.length ? body.charCodeAt(_tmp$2) : $oob()) === 10;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    first_end = first_end - 1 | 0;
  }
  let _tmp$2;
  if (first_end > block_start) {
    const _tmp$3 = first_end - 1 | 0;
    _tmp$2 = (_tmp$3 >>> 0 < body.length ? body.charCodeAt(_tmp$3) : $oob()) === 13;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    first_end = first_end - 1 | 0;
  }
  const first_line = body.substring(block_start, first_end);
  const heading_line = _M0FP37xmatrix8web__mbt17memory__selection22msm__is__heading__line(first_line) ? first_line : undefined;
  let prose_blocks = _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocks(body, heading_line_end, block_end);
  if (prose_blocks.length === 0 && (block_depth >= 2 && (section_end > block_end && focus_texts.length === 0))) {
    prose_blocks = _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocks(body, heading_line_end, section_end);
  }
  if (prose_blocks.length === 0) {
    const heading_only = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(body.substring(block_start, block_end));
    const slice_end = block_start + heading_only.length | 0;
    return new _M0TP37xmatrix8web__mbt17memory__selection18MbtSliceWindowPrep(true, true, new _M0TP37xmatrix8web__mbt17memory__selection21MbtMemorySectionSlice(block_id, block_title, heading_line, true, heading_only, heading_only, section_start, section_end, block_start, slice_end, 0, 0, section_start > 0 || slice_end < trimmed_full_len, true), [], heading_line, 0, 0, 0, 0, 0);
  }
  const _bind = focus_texts.length > 0 ? _M0FP37xmatrix8web__mbt17memory__selection30msm__find__focus__block__range(prose_blocks, focus_texts) : _M0FP37xmatrix8web__mbt17memory__selection28msm__prepare__section__sliceN5tupleS4258;
  const _has_focus = _bind._0;
  const _f_start = _bind._1;
  const _f_end = _bind._2;
  const base_max = has_max_blocks ? max_blocks : _has_focus ? 5 : 6;
  const eff_max = _M0FP37xmatrix8web__mbt17memory__selection39msm__cap__max__blocks__by__char__budget(prose_blocks, _f_start, _f_end, base_max);
  const ctx_blocks = has_context_blocks ? context_blocks : _has_focus ? 1 : eff_max;
  return new _M0TP37xmatrix8web__mbt17memory__selection18MbtSliceWindowPrep(true, false, undefined, prose_blocks, heading_line, prose_blocks.length, _f_start, _f_end, ctx_blocks, eff_max);
}
function _M0FP37xmatrix8web__mbt17memory__selection29msm__finalize__section__slice(body, is_preamble, block_id, block_title, block_start, section_start, section_end, heading_line, prose_blocks, start_block, end_block, omitted_before, omitted_after) {
  const trimmed_full_len = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(body).length;
  if (is_preamble) {
    const slice_start = (start_block >>> 0 < prose_blocks.length ? prose_blocks[start_block] : $oob()).start;
    const slice_end = (end_block >>> 0 < prose_blocks.length ? prose_blocks[end_block] : $oob()).end;
    const slice_text = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(body.substring(slice_start, slice_end));
    return new _M0TP37xmatrix8web__mbt17memory__selection21MbtMemorySectionSlice(undefined, undefined, undefined, false, slice_text, slice_text, section_start, section_end, slice_start, slice_end, omitted_before, omitted_after, slice_start > 0 || slice_end < trimmed_full_len, false);
  }
  const heading_included = omitted_before === 0;
  const slice_start = heading_included ? block_start : (start_block >>> 0 < prose_blocks.length ? prose_blocks[start_block] : $oob()).start;
  const slice_end = (end_block >>> 0 < prose_blocks.length ? prose_blocks[end_block] : $oob()).end;
  const editable = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(body.substring(slice_start, slice_end));
  return new _M0TP37xmatrix8web__mbt17memory__selection21MbtMemorySectionSlice(block_id, block_title, heading_line, heading_included, editable, editable, section_start, section_end, slice_start, slice_end, omitted_before, omitted_after, section_start > 0 || (slice_end < trimmed_full_len || (omitted_before > 0 || omitted_after > 0)), false);
}
function _M0FP37xmatrix8web__mbt17memory__selection31msm__format__section__for__save(heading_line, edited_text) {
  const normalized = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(_M0FP37xmatrix8web__mbt17memory__selection15normalize__crlf(edited_text));
  let hline;
  _L: {
    _L$2: {
      if (heading_line === undefined) {
        break _L$2;
      } else {
        const _Some = heading_line;
        const _h = _Some;
        if (_h.length > 0) {
          hline = _h;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return `${normalized}\n`;
  }
  const trimmed_start = _M0FP37xmatrix8web__mbt17memory__selection15trim__start__ws(normalized);
  const nl = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(trimmed_start, "\n", 0);
  const first_line = nl >= 0 ? trimmed_start.substring(0, nl) : trimmed_start;
  if (_M0FP37xmatrix8web__mbt17memory__selection22msm__is__heading__line(first_line)) {
    return `${normalized}\n`;
  }
  return normalized.length > 0 ? `${hline}\n\n${normalized}\n` : `${hline}\n`;
}
function _M0FP37xmatrix8web__mbt17memory__selection25msm__build__save__payload(page_body, slice, edited_text) {
  const normalized = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(_M0FP37xmatrix8web__mbt17memory__selection15normalize__crlf(edited_text));
  const _bind = slice.sectionId;
  if (_bind === undefined) {
    const prefix = page_body.substring(0, slice.sliceStart);
    const suffix = page_body.substring(slice.sliceEnd, page_body.length);
    const combined = `${prefix}${normalized}${suffix}`;
    let body;
    let _tmp;
    if (combined.length > 0) {
      const _tmp$2 = combined.length - 1 | 0;
      _tmp = (_tmp$2 >>> 0 < combined.length ? combined.charCodeAt(_tmp$2) : $oob()) === 10;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      body = combined;
    } else {
      body = `${combined}\n`;
    }
    return new _M0TP37xmatrix8web__mbt17memory__selection19MbtSliceSavePayload(undefined, body);
  } else {
    const _Some = _bind;
    const _sec_id = _Some;
    if (slice.headingIncludedInEdit) {
      const replacement = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(_M0FP37xmatrix8web__mbt17memory__selection31msm__format__section__for__save(slice.headingLine, normalized));
      const suffix = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(page_body.substring(slice.sliceEnd, slice.sectionEnd));
      const next_section = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(suffix).length > 0 ? `${replacement}\n\n${_M0FP37xmatrix8web__mbt17memory__selection15trim__start__ws(suffix)}\n` : `${replacement}\n`;
      return new _M0TP37xmatrix8web__mbt17memory__selection19MbtSliceSavePayload(_sec_id, next_section);
    } else {
      const prefix = page_body.substring(slice.sectionStart, slice.sliceStart);
      const suffix = page_body.substring(slice.sliceEnd, slice.sectionEnd);
      const combined = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(`${prefix}${normalized}${suffix}`);
      return new _M0TP37xmatrix8web__mbt17memory__selection19MbtSliceSavePayload(_sec_id, `${combined}\n`);
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection32msm__advance__slice__after__save(page_body, slice, edited_text) {
  const payload = _M0FP37xmatrix8web__mbt17memory__selection25msm__build__save__payload(page_body, slice, edited_text);
  const normalized = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(_M0FP37xmatrix8web__mbt17memory__selection15normalize__crlf(edited_text));
  let replacement;
  _L: {
    _L$2: {
      const _bind = slice.sectionId;
      if (_bind === undefined) {
        break _L$2;
      } else {
        if (slice.headingIncludedInEdit) {
          replacement = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(_M0FP37xmatrix8web__mbt17memory__selection31msm__format__section__for__save(slice.headingLine, normalized));
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    replacement = normalized;
  }
  const delta = replacement.length - (slice.sliceEnd - slice.sliceStart | 0) | 0;
  const _bind = slice.sectionId;
  if (_bind === undefined) {
    return new _M0TP37xmatrix8web__mbt17memory__selection21MbtAdvanceSliceResult(payload, payload.body, new _M0TP37xmatrix8web__mbt17memory__selection21MbtMemorySectionSlice(undefined, slice.sectionTitle, slice.headingLine, slice.headingIncludedInEdit, replacement, replacement, slice.sectionStart, slice.sectionEnd + delta | 0, slice.sliceStart, slice.sliceStart + replacement.length | 0, slice.omittedBefore, slice.omittedAfter, slice.isPartialPage, slice.isEmptyBody));
  } else {
    const tail = page_body.substring(slice.sectionEnd, page_body.length);
    const tail_starts_nl = tail.length > 0 && (0 >>> 0 < tail.length ? tail.charCodeAt(0) : $oob()) === 10;
    let body_ends_2nl;
    if (payload.body.length >= 2) {
      let _tmp;
      const _tmp$2 = payload.body;
      const _tmp$3 = payload.body.length - 1 | 0;
      if ((_tmp$3 >>> 0 < _tmp$2.length ? _tmp$2.charCodeAt(_tmp$3) : $oob()) === 10) {
        const _tmp$4 = payload.body;
        const _tmp$5 = payload.body.length - 2 | 0;
        _tmp = (_tmp$5 >>> 0 < _tmp$4.length ? _tmp$4.charCodeAt(_tmp$5) : $oob()) === 10;
      } else {
        _tmp = false;
      }
      body_ends_2nl = _tmp;
    } else {
      body_ends_2nl = false;
    }
    const sep = tail.length > 0 && (!tail_starts_nl && !body_ends_2nl) ? "\n" : "";
    const next_page_body = `${page_body.substring(0, slice.sectionStart)}${payload.body}${sep}${tail}`;
    return new _M0TP37xmatrix8web__mbt17memory__selection21MbtAdvanceSliceResult(payload, next_page_body, new _M0TP37xmatrix8web__mbt17memory__selection21MbtMemorySectionSlice(slice.sectionId, slice.sectionTitle, slice.headingLine, slice.headingIncludedInEdit, replacement, replacement, slice.sectionStart, slice.sectionStart + payload.body.length | 0, slice.sliceStart, slice.sliceStart + replacement.length | 0, slice.omittedBefore, slice.omittedAfter, slice.isPartialPage, slice.isEmptyBody));
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection30msm__closest__substring__index(haystack, needle, preferred_offset) {
  if (needle.length === 0) {
    return -1;
  }
  let best = -1;
  let best_dist = 2147483647;
  let from = 0;
  while (true) {
    if (from <= (haystack.length - needle.length | 0)) {
      const idx = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(haystack, needle, from);
      if (idx < 0) {
        break;
      }
      const diff = idx - preferred_offset | 0;
      const dist = diff < 0 ? -diff | 0 : diff;
      if (dist < best_dist) {
        best = idx;
        best_dist = dist;
      }
      from = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return best;
}
function _M0FP37xmatrix8web__mbt17memory__selection33msm__find__first__heading__offset(body) {
  const len = body.length;
  let pos = 0;
  while (true) {
    if (pos < len) {
      let nl = pos;
      while (true) {
        let _tmp;
        if (nl < len) {
          const _tmp$2 = nl;
          _tmp = (_tmp$2 >>> 0 < body.length ? body.charCodeAt(_tmp$2) : $oob()) !== 10;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          nl = nl + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let line_end = nl;
      let _tmp;
      if (line_end > pos) {
        const _tmp$2 = line_end - 1 | 0;
        _tmp = (_tmp$2 >>> 0 < body.length ? body.charCodeAt(_tmp$2) : $oob()) === 13;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        line_end = line_end - 1 | 0;
      }
      if (_M0FP37xmatrix8web__mbt17memory__selection22msm__is__heading__line(body.substring(pos, line_end))) {
        return pos;
      }
      pos = nl + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix8web__mbt17memory__selection21msm__reconcile__slice(server_body, expected_page_body, next_slice, has_sec, sec_start, sec_end) {
  if (server_body === expected_page_body) {
    return next_slice;
  }
  const needle = next_slice.editableMarkdown;
  const _bind = next_slice.sectionId;
  if (_bind === undefined) {
    const idx = _M0FP37xmatrix8web__mbt17memory__selection30msm__closest__substring__index(server_body, needle, next_slice.sliceStart);
    if (idx < 0) {
      return undefined;
    }
    const first_heading = _M0FP37xmatrix8web__mbt17memory__selection33msm__find__first__heading__offset(server_body);
    const preamble_end = first_heading >= 0 ? first_heading : server_body.length;
    const slice_end = idx + needle.length | 0;
    const sec_end_val = preamble_end > slice_end ? preamble_end : slice_end;
    return new _M0TP37xmatrix8web__mbt17memory__selection21MbtMemorySectionSlice(undefined, next_slice.sectionTitle, next_slice.headingLine, next_slice.headingIncludedInEdit, next_slice.markdown, next_slice.editableMarkdown, 0, sec_end_val, idx, slice_end, next_slice.omittedBefore, next_slice.omittedAfter, next_slice.isPartialPage, next_slice.isEmptyBody);
  } else {
    if (!has_sec) {
      return undefined;
    }
    const sec_text = server_body.substring(sec_start, sec_end);
    const pref_diff = next_slice.sliceStart - next_slice.sectionStart | 0;
    const preferred_rel = pref_diff > 0 ? pref_diff : 0;
    const rel_idx = _M0FP37xmatrix8web__mbt17memory__selection30msm__closest__substring__index(sec_text, needle, preferred_rel);
    if (rel_idx < 0) {
      return undefined;
    }
    return new _M0TP37xmatrix8web__mbt17memory__selection21MbtMemorySectionSlice(next_slice.sectionId, next_slice.sectionTitle, next_slice.headingLine, next_slice.headingIncludedInEdit, next_slice.markdown, next_slice.editableMarkdown, sec_start, sec_end, sec_start + rel_idx | 0, (sec_start + rel_idx | 0) + needle.length | 0, next_slice.omittedBefore, next_slice.omittedAfter, next_slice.isPartialPage, next_slice.isEmptyBody);
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection28msm__extract__edited__slices(glimpses) {
  const order = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const titles = _M0MPB3Map3MapGsOsE(new _M0TPB9ArrayViewGUsOsEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const texts = _M0MPB3Map3MapGsRPB5ArrayGsEE(new _M0TPB9ArrayViewGUsRPB5ArrayGsEEE(_bind$2, 0, 0), undefined);
  const _bind$3 = [];
  const non_rem = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < glimpses.length) {
      const g = i >>> 0 < glimpses.length ? glimpses[i] : $oob();
      const key = g.blockId;
      const _bind$4 = _M0MPB3Map3getGsRPB5ArrayGsEE(texts, key);
      if (_bind$4 === undefined) {
        _M0MPC15array5Array4pushGUiiEE(order, key);
        _M0MPB3Map3setGsOsE(titles, key, g.section.length > 0 ? g.section : undefined);
        _M0MPB3Map3setGsRPB5ArrayGsEE(texts, key, new _M0TPB5ArrayGsE([], 0));
        _M0MPB3Map3setGsbE(non_rem, key, false);
      }
      const _p = g.kind;
      const _p$2 = "removed";
      if (!(_p === _p$2)) {
        _M0MPB3Map3setGsbE(non_rem, key, true);
        const trimmed = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(g.lineText);
        if (trimmed.length > 0) {
          const _p$3 = _M0MPB3Map3getGsRPB5ArrayGsEE(texts, key);
          let _tmp$2;
          if (_p$3 === undefined) {
            _tmp$2 = $panic();
          } else {
            const _p$4 = _p$3;
            _tmp$2 = _p$4;
          }
          _M0MPC15array5Array4pushGUiiEE(_tmp$2, trimmed);
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt17memory__selection26MbtEditedMemorySliceTargetE(order.len, (i) => {
    if (i < 0 || i >= order.len) {
      $panic();
    }
    const key = order.buf[i];
    const _tmp$2 = _M0MPC16option6Option6unwrapGOsE(_M0MPB3Map3getGsOsE(titles, key));
    const _p = _M0MPB3Map3getGsRPB5ArrayGsEE(texts, key);
    let _bind$4;
    if (_p === undefined) {
      _bind$4 = $panic();
    } else {
      const _p$2 = _p;
      _bind$4 = _p$2;
    }
    const _tmp$3 = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(new _M0TPB9ArrayViewGsE(_bind$4.buf, 0, _bind$4.len));
    const _p$2 = _M0MPB3Map3getGsbE(non_rem, key);
    return new _M0TP37xmatrix8web__mbt17memory__selection26MbtEditedMemorySliceTarget(key, _tmp$2, _tmp$3, _p$2 === -1 ? $panic() : _p$2);
  });
}
function _M0FP37xmatrix8web__mbt17memory__selection39msm__strip__redundant__leading__heading(markdown, page_title, section_title) {
  const no_bom = markdown.length > 0 && (0 >>> 0 < markdown.length ? markdown.charCodeAt(0) : $oob()) === 65279 ? markdown.substring(1, markdown.length) : markdown;
  const trimmed = _M0FP37xmatrix8web__mbt17memory__selection15trim__start__ws(no_bom);
  const len = trimmed.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      let _tmp$2;
      if (i < 3) {
        const _tmp$3 = i;
        _tmp$2 = (_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob()) === 32;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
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
  let level = 0;
  while (true) {
    let _tmp;
    if ((i + level | 0) < len) {
      let _tmp$2;
      if (level < 6) {
        const _tmp$3 = i + level | 0;
        _tmp$2 = (_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob()) === 35;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      level = level + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (level === 0) {
    return markdown;
  }
  const after_hash = i + level | 0;
  let ws_end = after_hash;
  while (true) {
    let _tmp;
    if (ws_end < len) {
      let _tmp$2;
      const _tmp$3 = ws_end;
      if ((_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob()) === 32) {
        _tmp$2 = true;
      } else {
        const _tmp$4 = ws_end;
        _tmp$2 = (_tmp$4 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$4) : $oob()) === 9;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      ws_end = ws_end + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (ws_end === after_hash) {
    return markdown;
  }
  let line_end = ws_end;
  while (true) {
    let _tmp;
    if (line_end < len) {
      const _tmp$2 = line_end;
      _tmp = (_tmp$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$2) : $oob()) !== 10;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      line_end = line_end + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let content_end = line_end;
  let _tmp;
  if (content_end > ws_end) {
    const _tmp$2 = content_end - 1 | 0;
    _tmp = (_tmp$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$2) : $oob()) === 13;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    content_end = content_end - 1 | 0;
  }
  let h_end = content_end;
  while (true) {
    let _tmp$2;
    if (h_end > ws_end) {
      let _tmp$3;
      const _tmp$4 = h_end - 1 | 0;
      if ((_tmp$4 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$4) : $oob()) === 32) {
        _tmp$3 = true;
      } else {
        const _tmp$5 = h_end - 1 | 0;
        _tmp$3 = (_tmp$5 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$5) : $oob()) === 9;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      h_end = h_end - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let trail_hash = h_end;
  while (true) {
    let _tmp$2;
    if (trail_hash > ws_end) {
      const _tmp$3 = trail_hash - 1 | 0;
      _tmp$2 = (_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob()) === 35;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      trail_hash = trail_hash - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2;
  if (trail_hash < h_end) {
    let _tmp$3;
    if (trail_hash > ws_end) {
      let _tmp$4;
      const _tmp$5 = trail_hash - 1 | 0;
      if ((_tmp$5 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$5) : $oob()) === 32) {
        _tmp$4 = true;
      } else {
        const _tmp$6 = trail_hash - 1 | 0;
        _tmp$4 = (_tmp$6 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$6) : $oob()) === 9;
      }
      _tmp$3 = _tmp$4;
    } else {
      _tmp$3 = false;
    }
    _tmp$2 = _tmp$3;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    content_end = trail_hash;
  }
  const heading_text = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(trimmed.substring(ws_end, content_end));
  if (heading_text.length === 0) {
    return markdown;
  }
  let expected;
  _L: {
    _L$2: {
      if (section_title === undefined) {
        break _L$2;
      } else {
        const _Some = section_title;
        const _st = _Some;
        if (_st.length > 0) {
          expected = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(_st);
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    expected = level === 1 ? _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(page_title) : "";
  }
  let _tmp$3;
  if (expected.length === 0) {
    _tmp$3 = true;
  } else {
    const _p = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(heading_text);
    const _p$2 = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(expected);
    _tmp$3 = !(_p === _p$2);
  }
  if (_tmp$3) {
    return markdown;
  }
  let rem_start = line_end < len ? line_end + 1 | 0 : len;
  while (true) {
    if (rem_start < len) {
      const _tmp$4 = rem_start;
      const cu = _tmp$4 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$4) : $oob();
      if (cu === 13 || cu === 10) {
        rem_start = rem_start + 1 | 0;
      } else {
        break;
      }
      continue;
    } else {
      break;
    }
  }
  return rem_start < len ? trimmed.substring(rem_start, len) : markdown;
}
function _M0FP37xmatrix8web__mbt17memory__selection28msm__is__table__divider__row(trimmed) {
  const len = trimmed.length;
  if (len === 0) {
    return false;
  }
  let i = (0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob()) === 124 ? 1 : 0;
  let end;
  let _tmp;
  if (len > 0) {
    const _tmp$2 = len - 1 | 0;
    _tmp = (_tmp$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$2) : $oob()) === 124;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    end = len - 1 | 0;
  } else {
    end = len;
  }
  let pipes = 0;
  let seg_len = 0;
  while (true) {
    if (i < end) {
      const _tmp$2 = i;
      const cu = _tmp$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$2) : $oob();
      if (cu === 124) {
        if (seg_len === 0) {
          return false;
        }
        pipes = pipes + 1 | 0;
        seg_len = 0;
      } else {
        if (_M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu) || (cu === 58 || cu === 45)) {
          seg_len = seg_len + 1 | 0;
        } else {
          return false;
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return pipes >= 1 && seg_len > 0;
}
function _M0FP37xmatrix8web__mbt17memory__selection25msm__strip__preview__line(trimmed) {
  let s = trimmed;
  let h = 0;
  while (true) {
    let _tmp;
    if (h < s.length) {
      let _tmp$2;
      if (h < 6) {
        const _tmp$3 = s;
        const _tmp$4 = h;
        _tmp$2 = (_tmp$4 >>> 0 < _tmp$3.length ? _tmp$3.charCodeAt(_tmp$4) : $oob()) === 35;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      h = h + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp;
  if (h > 0) {
    let _tmp$2;
    if (h < s.length) {
      const _tmp$3 = s;
      const _tmp$4 = h;
      _tmp$2 = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$4 >>> 0 < _tmp$3.length ? _tmp$3.charCodeAt(_tmp$4) : $oob());
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    let ws = h;
    while (true) {
      let _tmp$2;
      if (ws < s.length) {
        const _tmp$3 = s;
        const _tmp$4 = ws;
        _tmp$2 = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$4 >>> 0 < _tmp$3.length ? _tmp$3.charCodeAt(_tmp$4) : $oob());
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        ws = ws + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    s = s.substring(ws, s.length);
  }
  if (s.length > 0) {
    const _tmp$2 = s;
    const c0 = 0 >>> 0 < _tmp$2.length ? _tmp$2.charCodeAt(0) : $oob();
    let after_m = -1;
    if (c0 === 45 || (c0 === 42 || c0 === 43)) {
      after_m = 1;
    } else {
      if (c0 >= 48 && c0 <= 57) {
        let d = 0;
        while (true) {
          let _tmp$3;
          if (d < s.length) {
            const _tmp$4 = s;
            const _tmp$5 = d;
            const _p = _tmp$5 >>> 0 < _tmp$4.length ? _tmp$4.charCodeAt(_tmp$5) : $oob();
            _tmp$3 = _p >= 48 && _p <= 57;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            d = d + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$3;
        if (d < s.length) {
          let _tmp$4;
          const _tmp$5 = s;
          const _tmp$6 = d;
          if ((_tmp$6 >>> 0 < _tmp$5.length ? _tmp$5.charCodeAt(_tmp$6) : $oob()) === 46) {
            _tmp$4 = true;
          } else {
            const _tmp$7 = s;
            const _tmp$8 = d;
            _tmp$4 = (_tmp$8 >>> 0 < _tmp$7.length ? _tmp$7.charCodeAt(_tmp$8) : $oob()) === 41;
          }
          _tmp$3 = _tmp$4;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          after_m = d + 1 | 0;
        }
      }
    }
    let _tmp$3;
    if (after_m > 0) {
      let _tmp$4;
      if (after_m < s.length) {
        const _tmp$5 = s;
        const _tmp$6 = after_m;
        _tmp$4 = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$6 >>> 0 < _tmp$5.length ? _tmp$5.charCodeAt(_tmp$6) : $oob());
      } else {
        _tmp$4 = false;
      }
      _tmp$3 = _tmp$4;
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      let ws = after_m;
      while (true) {
        let _tmp$4;
        if (ws < s.length) {
          const _tmp$5 = s;
          const _tmp$6 = ws;
          _tmp$4 = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$6 >>> 0 < _tmp$5.length ? _tmp$5.charCodeAt(_tmp$6) : $oob());
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          ws = ws + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      s = s.substring(ws, s.length);
    }
  }
  let _tmp$2;
  if (s.length > 0) {
    const _tmp$3 = s;
    _tmp$2 = (0 >>> 0 < _tmp$3.length ? _tmp$3.charCodeAt(0) : $oob()) === 62;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    let start;
    let _tmp$3;
    if (s.length > 1) {
      const _tmp$4 = s;
      _tmp$3 = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(1 >>> 0 < _tmp$4.length ? _tmp$4.charCodeAt(1) : $oob());
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      start = 2;
    } else {
      start = 1;
    }
    s = s.substring(start, s.length);
  }
  s = _M0FP37xmatrix8web__mbt17memory__selection21msm__strip__md__links(s);
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let in_ws = false;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < s.length) {
      _L: {
        const _tmp$4 = s;
        const cu = i >>> 0 < _tmp$4.length ? _tmp$4.charCodeAt(i) : $oob();
        if (cu === 42 || (cu === 95 || (cu === 126 || cu === 96))) {
          break _L;
        }
        if (cu === 124) {
          if (!in_ws) {
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
          }
          const _p = "· ";
          buf.val = `${buf.val}${_p}`;
          in_ws = true;
          break _L;
        }
        if (_M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu)) {
          if (!in_ws) {
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
            in_ws = true;
          }
        } else {
          const _p = s.substring(i, i + 1 | 0);
          buf.val = `${buf.val}${_p}`;
          in_ws = false;
        }
        break _L;
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let clean = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(buf.val);
  while (true) {
    let _tmp$4;
    if (clean.length > 0) {
      const _tmp$5 = clean;
      _tmp$4 = (0 >>> 0 < _tmp$5.length ? _tmp$5.charCodeAt(0) : $oob()) === 183;
    } else {
      _tmp$4 = false;
    }
    if (_tmp$4) {
      clean = _M0FP37xmatrix8web__mbt17memory__selection15trim__start__ws(clean.substring(1, clean.length));
      continue;
    } else {
      break;
    }
  }
  while (true) {
    let _tmp$4;
    if (clean.length > 0) {
      const _tmp$5 = clean;
      const _tmp$6 = clean.length - 1 | 0;
      _tmp$4 = (_tmp$6 >>> 0 < _tmp$5.length ? _tmp$5.charCodeAt(_tmp$6) : $oob()) === 183;
    } else {
      _tmp$4 = false;
    }
    if (_tmp$4) {
      clean = _M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(clean.substring(0, clean.length - 1 | 0));
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(clean);
}
function _M0FP37xmatrix8web__mbt17memory__selection27msm__compact__preview__text(markdown) {
  const raw = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(_M0FP37xmatrix8web__mbt17memory__selection15normalize__crlf(markdown));
  if (raw.length === 0) {
    return _M0FP37xmatrix8web__mbt17memory__selection27msm__compact__preview__textN6recordS4470;
  }
  const raw_lines = _M0FP37xmatrix8web__mbt17memory__selection16split__lines__lf(raw);
  let has_block_structure = false;
  let non_empty_count = 0;
  const cleaned_lines = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < raw_lines.len) {
      _L: {
        if (i < 0 || i >= raw_lines.len) {
          $panic();
        }
        const line = raw_lines.buf[i];
        const _bind = _M0FP37xmatrix8web__mbt17memory__selection23msm__parse__fence__open(line);
        const _fc = _bind._0;
        if (_fc !== 0 || _M0FP37xmatrix8web__mbt17memory__selection19msm__is__table__row(line)) {
          has_block_structure = true;
        }
        const trimmed = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(line);
        if (trimmed.length > 0) {
          non_empty_count = non_empty_count + 1 | 0;
        } else {
          break _L;
        }
        if (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(trimmed, "```", 0) || _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(trimmed, "~~~", 0)) {
          break _L;
        }
        if (_M0FP37xmatrix8web__mbt17memory__selection28msm__is__table__divider__row(trimmed)) {
          break _L;
        }
        const stripped = _M0FP37xmatrix8web__mbt17memory__selection25msm__strip__preview__line(trimmed);
        if (stripped.length > 0) {
          _M0MPC15array5Array4pushGUiiEE(cleaned_lines, stripped);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const joined = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < cleaned_lines.len) {
      if (i > 0) {
        const _p = " · ";
        joined.val = `${joined.val}${_p}`;
      }
      if (i < 0 || i >= cleaned_lines.len) {
        $panic();
      }
      const _p = cleaned_lines.buf[i];
      joined.val = `${joined.val}${_p}`;
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const jstr = joined.val;
  const out = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let in_ws = false;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < jstr.length) {
      const cu = i >>> 0 < jstr.length ? jstr.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu)) {
        if (!in_ws) {
          _M0IPB13StringBuilderPB6Logger11write__char(out, 32);
          in_ws = true;
        }
      } else {
        const _p = jstr.substring(i, i + 1 | 0);
        out.val = `${out.val}${_p}`;
        in_ws = false;
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const text = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(out.val);
  const truncated = has_block_structure || (non_empty_count > 2 || text.length > 140);
  return new _M0TP37xmatrix8web__mbt17memory__selection23MbtCompactPreviewResult(text, truncated);
}
function _M0FP37xmatrix8web__mbt17memory__selection24mdm__is__textblock__type(node_type) {
  return node_type === "paragraph" || (node_type === "heading" || (node_type === "table_cell" || node_type === "table_header"));
}
function _M0FP37xmatrix8web__mbt17memory__selection19mdm__is__slug__char(s) {
  if (s.length === 0) {
    return false;
  }
  const cu = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  return cu < 128 ? _M0FP37xmatrix8web__mbt17memory__selection20is__ascii__alnum__cu(cu) || (cu === 95 || cu === 45) : !_M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu) && (cu !== 12289 && (cu !== 12290 && (cu !== 65292 && (cu !== 65306 && (cu !== 65307 && (cu !== 65281 && (cu !== 65311 && (cu !== 65288 && cu !== 65289))))))));
}
function _M0FP37xmatrix8web__mbt17memory__selection20mdm__match__uuid__at(chars, pos) {
  if ((pos + 36 | 0) > chars.len) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const k = _tmp;
    if (k < 36) {
      const _bind = pos + k | 0;
      if (_bind < 0 || _bind >= chars.len) {
        $panic();
      }
      const ch = chars.buf[_bind];
      if (ch.length !== 1) {
        return false;
      }
      const cu = 0 >>> 0 < ch.length ? ch.charCodeAt(0) : $oob();
      if (k === 8 || (k === 13 || (k === 18 || k === 23))) {
        if (cu !== 45) {
          return false;
        }
      } else {
        if (!_M0FP37xmatrix8web__mbt17memory__selection18is__ascii__hex__cu(cu)) {
          return false;
        }
      }
      _tmp = k + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt17memory__selection20mdm__match__ci__word(chars, pos, word) {
  const wlen = word.length;
  if ((pos + wlen | 0) > chars.len) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const k = _tmp;
    if (k < wlen) {
      const _bind = pos + k | 0;
      if (_bind < 0 || _bind >= chars.len) {
        $panic();
      }
      const ch = chars.buf[_bind];
      if (ch.length !== 1) {
        return false;
      }
      const _p = 0 >>> 0 < ch.length ? ch.charCodeAt(0) : $oob();
      if ((_p >= 65 && _p <= 90 ? _p + 32 | 0 : _p) !== (k >>> 0 < word.length ? word.charCodeAt(k) : $oob())) {
        return false;
      }
      _tmp = k + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt17memory__selection23mdm__entity__ref__spans(chars) {
  const spans = new _M0TPB5ArrayGUiiEE([], 0);
  const len = chars.len;
  let has_colon = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (i < 0 || i >= chars.len) {
        $panic();
      }
      if (chars.buf[i] === ":") {
        has_colon = true;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!has_colon) {
    return spans;
  }
  let i = 0;
  while (true) {
    if (i < len) {
      const prefix_len = _M0FP37xmatrix8web__mbt17memory__selection20mdm__match__ci__word(chars, i, "channel:") ? 8 : _M0FP37xmatrix8web__mbt17memory__selection20mdm__match__ci__word(chars, i, "page:") ? 5 : 0;
      if (prefix_len > 0 && _M0FP37xmatrix8web__mbt17memory__selection20mdm__match__uuid__at(chars, i + prefix_len | 0)) {
        let end = (i + prefix_len | 0) + 36 | 0;
        let _tmp$2;
        if (end < len) {
          const _bind = end;
          if (_bind < 0 || _bind >= chars.len) {
            $panic();
          }
          _tmp$2 = chars.buf[_bind] === "#";
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          let slug_end = end + 1 | 0;
          while (true) {
            let _tmp$3;
            if (slug_end < len) {
              const _bind = slug_end;
              if (_bind < 0 || _bind >= chars.len) {
                $panic();
              }
              _tmp$3 = _M0FP37xmatrix8web__mbt17memory__selection19mdm__is__slug__char(chars.buf[_bind]);
            } else {
              _tmp$3 = false;
            }
            if (_tmp$3) {
              slug_end = slug_end + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (slug_end > (end + 1 | 0)) {
            end = slug_end;
          }
        }
        _M0MPC15array5Array4pushGUiiEE(spans, { _0: i, _1: end });
        i = end;
        continue;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return spans;
}
function _M0FP37xmatrix8web__mbt17memory__selection26mdm__is__ascii__word__char(s) {
  return s.length === 1 && _M0FP37xmatrix8web__mbt17memory__selection19is__ascii__word__cu(0 >>> 0 < s.length ? s.charCodeAt(0) : $oob());
}
function _M0FP37xmatrix8web__mbt17memory__selection25mdm__slice__leading__tail(chars, keep) {
  const len = chars.len;
  let start = (len - keep | 0) > 0 ? len - keep | 0 : 0;
  const spans = _M0FP37xmatrix8web__mbt17memory__selection23mdm__entity__ref__spans(chars);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < spans.len) {
      if (i < 0 || i >= spans.len) {
        $panic();
      }
      const _bind = spans.buf[i];
      const _sp_start = _bind._0;
      const _sp_end = _bind._1;
      if (start > _sp_start && start < _sp_end) {
        start = _sp_end;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2;
  if (start > 0) {
    let _tmp$3;
    if (start < len) {
      let _tmp$4;
      const _bind = start - 1 | 0;
      if (_bind < 0 || _bind >= chars.len) {
        $panic();
      }
      if (_M0FP37xmatrix8web__mbt17memory__selection26mdm__is__ascii__word__char(chars.buf[_bind])) {
        const _bind$2 = start;
        if (_bind$2 < 0 || _bind$2 >= chars.len) {
          $panic();
        }
        _tmp$4 = _M0FP37xmatrix8web__mbt17memory__selection26mdm__is__ascii__word__char(chars.buf[_bind$2]);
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
  if (_tmp$2) {
    let forward = start;
    while (true) {
      let _tmp$3;
      if (forward < (len - 6 | 0)) {
        const _bind = forward;
        if (_bind < 0 || _bind >= chars.len) {
          $panic();
        }
        _tmp$3 = _M0FP37xmatrix8web__mbt17memory__selection26mdm__is__ascii__word__char(chars.buf[_bind]);
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        forward = forward + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (forward < (len - 6 | 0)) {
      start = forward;
    }
  }
  return { _0: _M0FP37xmatrix8web__mbt17memory__selection13join__strings(chars, start, len), _1: start };
}
function _M0FP37xmatrix8web__mbt17memory__selection26mdm__slice__trailing__head(chars, keep) {
  const len = chars.len;
  let end = keep < len ? keep : len;
  const spans = _M0FP37xmatrix8web__mbt17memory__selection23mdm__entity__ref__spans(chars);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < spans.len) {
      if (i < 0 || i >= spans.len) {
        $panic();
      }
      const _bind = spans.buf[i];
      const _sp_start = _bind._0;
      const _sp_end = _bind._1;
      if (end > _sp_start && end < _sp_end) {
        end = _sp_start;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2;
  if (end < len) {
    let _tmp$3;
    if (end > 6) {
      let _tmp$4;
      const _bind = end - 1 | 0;
      if (_bind < 0 || _bind >= chars.len) {
        $panic();
      }
      if (_M0FP37xmatrix8web__mbt17memory__selection26mdm__is__ascii__word__char(chars.buf[_bind])) {
        const _bind$2 = end;
        if (_bind$2 < 0 || _bind$2 >= chars.len) {
          $panic();
        }
        _tmp$4 = _M0FP37xmatrix8web__mbt17memory__selection26mdm__is__ascii__word__char(chars.buf[_bind$2]);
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
  if (_tmp$2) {
    let back = end;
    while (true) {
      let _tmp$3;
      if (back > 6) {
        const _bind = back - 1 | 0;
        if (_bind < 0 || _bind >= chars.len) {
          $panic();
        }
        _tmp$3 = _M0FP37xmatrix8web__mbt17memory__selection26mdm__is__ascii__word__char(chars.buf[_bind]);
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        back = back - 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (back > 6) {
      end = back;
    }
  }
  return { _0: _M0FP37xmatrix8web__mbt17memory__selection13join__strings(chars, 0, end), _1: len - end | 0 };
}
function _M0FP37xmatrix8web__mbt17memory__selection15mdm__node__type(node) {
  return _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "");
}
function _M0FP37xmatrix8web__mbt17memory__selection24mdm__is__changed__inline(node) {
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "marks");
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _marks = _Some;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _marks.len) {
        if (i < 0 || i >= _marks.len) {
          $panic();
        }
        const _bind$2 = _marks.buf[i];
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          const _m = _Object._0;
          const t = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_m, "type"), "");
          if (t === "inserted" || t === "deleted") {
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
}
function _M0FP37xmatrix8web__mbt17memory__selection23mdm__is__atomic__inline(node) {
  const _p = _M0FP37xmatrix8web__mbt17memory__selection15mdm__node__type(node);
  const _p$2 = "text";
  if (!(_p === _p$2)) {
    return true;
  }
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "marks");
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _marks = _Some;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _marks.len) {
        if (i < 0 || i >= _marks.len) {
          $panic();
        }
        const _bind$2 = _marks.buf[i];
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          const _m = _Object._0;
          const t = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_m, "type"), "");
          if (t === "code" || t === "link") {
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
}
function _M0FP37xmatrix8web__mbt17memory__selection28mdm__inline__node__char__len(node) {
  const nt = _M0FP37xmatrix8web__mbt17memory__selection15mdm__node__type(node);
  if (nt === "text") {
    return _M0FP37xmatrix8web__mbt17memory__selection17split__codepoints(_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "text"), "")).len;
  } else {
    if (nt === "markdown_inline") {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "attrs");
      let src;
      if (_bind === undefined) {
        src = "";
      } else {
        const _Some = _bind;
        const _attrs = _Some;
        src = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_attrs, "source"), "");
      }
      return _M0FP37xmatrix8web__mbt17memory__selection17split__codepoints(src).len;
    } else {
      return 1;
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection29mdm__inline__nodes__char__len(nodes) {
  let total = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < nodes.len) {
      const _tmp$2 = total;
      if (i < 0 || i >= nodes.len) {
        $panic();
      }
      total = _tmp$2 + _M0FP37xmatrix8web__mbt17memory__selection28mdm__inline__node__char__len(nodes.buf[i]) | 0;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return total;
}
function _M0FP37xmatrix8web__mbt17memory__selection22mdm__clone__with__text(node, new_text) {
  const _bind = [];
  const copy = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  let _tmp = node.head;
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
  _M0MPB3Map3setGsRPC14json4JsonE(copy, "text", new _M0DTPC14json4Json6String(new_text));
  return copy;
}
function _M0FP37xmatrix8web__mbt17memory__selection25mdm__clone__with__content(node, new_content) {
  const _bind = [];
  const copy = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  let _tmp = node.head;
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
  _M0MPB3Map3setGsRPC14json4JsonE(copy, "content", new _M0DTPC14json4Json5Array(new_content));
  return copy;
}
function _M0FP37xmatrix8web__mbt17memory__selection23mdm__make__elided__node(saved) {
  const _bind = [];
  const attrs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = saved + 0;
  const _p$2 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(attrs, "chars", new _M0DTPC14json4Json6Number(_p, _p$2));
  const _bind$2 = [];
  const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _p$3 = "diff_elided";
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "type", new _M0DTPC14json4Json6String(_p$3));
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "attrs", new _M0DTPC14json4Json6Object(attrs));
  return obj;
}
function _M0FP37xmatrix8web__mbt17memory__selection25mdm__take__inline__prefix(nodes, limit, allow_exact_topic_break) {
  const kept = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  let remaining = limit;
  let consumed = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < nodes.len) {
      _L: {
        if (remaining <= 0) {
          break;
        }
        if (i < 0 || i >= nodes.len) {
          $panic();
        }
        const node = nodes.buf[i];
        const len = _M0FP37xmatrix8web__mbt17memory__selection28mdm__inline__node__char__len(node);
        if (len <= remaining) {
          _M0MPC15array5Array4pushGUiiEE(kept, node);
          remaining = remaining - len | 0;
          consumed = consumed + len | 0;
          break _L;
        }
        if (_M0FP37xmatrix8web__mbt17memory__selection15mdm__node__type(node) === "text" && (!_M0FP37xmatrix8web__mbt17memory__selection23mdm__is__atomic__inline(node) || allow_exact_topic_break)) {
          const chars = _M0FP37xmatrix8web__mbt17memory__selection17split__codepoints(_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "text"), ""));
          let sliced;
          if (allow_exact_topic_break) {
            const take_n = remaining < chars.len ? remaining : chars.len;
            sliced = _M0FP37xmatrix8web__mbt17memory__selection13join__strings(chars, 0, take_n);
          } else {
            sliced = _M0FP37xmatrix8web__mbt17memory__selection26mdm__slice__trailing__head(chars, remaining)._0;
          }
          if (sliced.length > 0) {
            _M0MPC15array5Array4pushGUiiEE(kept, _M0FP37xmatrix8web__mbt17memory__selection22mdm__clone__with__text(node, sliced));
            consumed = consumed + _M0FP37xmatrix8web__mbt17memory__selection17split__codepoints(sliced).len | 0;
          }
          break;
        }
        if (consumed === 0 && len <= (remaining + 12 | 0)) {
          _M0MPC15array5Array4pushGUiiEE(kept, node);
          consumed = consumed + len | 0;
        }
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: kept, _1: consumed };
}
function _M0FP37xmatrix8web__mbt17memory__selection25mdm__take__inline__suffix(nodes, limit) {
  const rev = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  let remaining = limit;
  let consumed = 0;
  let _tmp = nodes.len - 1 | 0;
  while (true) {
    const i = _tmp;
    if (i >= 0) {
      _L: {
        if (remaining <= 0) {
          break;
        }
        if (i < 0 || i >= nodes.len) {
          $panic();
        }
        const node = nodes.buf[i];
        const len = _M0FP37xmatrix8web__mbt17memory__selection28mdm__inline__node__char__len(node);
        if (len <= remaining) {
          _M0MPC15array5Array4pushGUiiEE(rev, node);
          remaining = remaining - len | 0;
          consumed = consumed + len | 0;
          break _L;
        }
        if (_M0FP37xmatrix8web__mbt17memory__selection15mdm__node__type(node) === "text" && !_M0FP37xmatrix8web__mbt17memory__selection23mdm__is__atomic__inline(node)) {
          const chars = _M0FP37xmatrix8web__mbt17memory__selection17split__codepoints(_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "text"), ""));
          const sliced = _M0FP37xmatrix8web__mbt17memory__selection25mdm__slice__leading__tail(chars, remaining)._0;
          if (sliced.length > 0) {
            _M0MPC15array5Array4pushGUiiEE(rev, _M0FP37xmatrix8web__mbt17memory__selection22mdm__clone__with__text(node, sliced));
            consumed = consumed + _M0FP37xmatrix8web__mbt17memory__selection17split__codepoints(sliced).len | 0;
          }
          break;
        }
        if (consumed === 0 && len <= (remaining + 12 | 0)) {
          _M0MPC15array5Array4pushGUiiEE(rev, node);
          consumed = consumed + len | 0;
        }
        break;
      }
      _tmp = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  let _tmp$2 = rev.len - 1 | 0;
  while (true) {
    const i = _tmp$2;
    if (i >= 0) {
      if (i < 0 || i >= rev.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGUiiEE(out, rev.buf[i]);
      _tmp$2 = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: out, _1: consumed };
}
function _M0FP37xmatrix8web__mbt17memory__selection26mdm__topic__prefix__length(nodes) {
  let offset = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < nodes.len) {
      _L: {
        if (offset >= 28) {
          return 0;
        }
        if (i < 0 || i >= nodes.len) {
          $panic();
        }
        const node = nodes.buf[i];
        const _p = _M0FP37xmatrix8web__mbt17memory__selection15mdm__node__type(node);
        const _p$2 = "text";
        if (!(_p === _p$2)) {
          offset = offset + _M0FP37xmatrix8web__mbt17memory__selection28mdm__inline__node__char__len(node) | 0;
          break _L;
        }
        const chars = _M0FP37xmatrix8web__mbt17memory__selection17split__codepoints(_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "text"), ""));
        let _tmp$2 = 0;
        while (true) {
          const j = _tmp$2;
          if (j < chars.len && (offset + j | 0) < 28) {
            let _tmp$3;
            if ((offset + j | 0) >= 2) {
              let _tmp$4;
              if (j < 0 || j >= chars.len) {
                $panic();
              }
              if (chars.buf[j] === "：") {
                _tmp$4 = true;
              } else {
                if (j < 0 || j >= chars.len) {
                  $panic();
                }
                _tmp$4 = chars.buf[j] === ":";
              }
              _tmp$3 = _tmp$4;
            } else {
              _tmp$3 = false;
            }
            if (_tmp$3) {
              return (offset + j | 0) + 1 | 0;
            }
            _tmp$2 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        offset = offset + chars.len | 0;
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return 0;
}
function _M0FP37xmatrix8web__mbt17memory__selection24mdm__extract__node__objs(arr) {
  const out = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < arr.len) {
      if (i < 0 || i >= arr.len) {
        $panic();
      }
      const _bind = arr.buf[i];
      if (_bind.$tag === 6) {
        const _Object = _bind;
        const _m = _Object._0;
        _M0MPC15array5Array4pushGUiiEE(out, _m);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8web__mbt17memory__selection14mdm__push__all(dst, src) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < src.len) {
      if (i < 0 || i >= src.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGUiiEE(dst, src.buf[i]);
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection29mdm__compact__inline__content(nodes, opts) {
  let total_chars = 0;
  let has_changed = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < nodes.len) {
      const _tmp$2 = total_chars;
      if (i < 0 || i >= nodes.len) {
        $panic();
      }
      total_chars = _tmp$2 + _M0FP37xmatrix8web__mbt17memory__selection28mdm__inline__node__char__len(nodes.buf[i]) | 0;
      if (i < 0 || i >= nodes.len) {
        $panic();
      }
      if (_M0FP37xmatrix8web__mbt17memory__selection24mdm__is__changed__inline(nodes.buf[i])) {
        has_changed = true;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!has_changed || total_chars < opts.min_line_chars) {
    return { _0: nodes, _1: 0 };
  }
  const run_changed = new _M0TPB5ArrayGbE([], 0);
  const run_nodes = new _M0TPB5ArrayGRPB5ArrayGRPB3MapGsRPC14json4JsonEEE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < nodes.len) {
      if (i < 0 || i >= nodes.len) {
        $panic();
      }
      const chg = _M0FP37xmatrix8web__mbt17memory__selection24mdm__is__changed__inline(nodes.buf[i]);
      const rlen = run_changed.len;
      let _tmp$3;
      if (rlen > 0) {
        const _bind = rlen - 1 | 0;
        if (_bind < 0 || _bind >= run_changed.len) {
          $panic();
        }
        _tmp$3 = run_changed.buf[_bind] === chg;
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        const _bind = rlen - 1 | 0;
        if (_bind < 0 || _bind >= run_nodes.len) {
          $panic();
        }
        const _tmp$4 = run_nodes.buf[_bind];
        if (i < 0 || i >= nodes.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGUiiEE(_tmp$4, nodes.buf[i]);
      } else {
        _M0MPC15array5Array4pushGbE(run_changed, chg);
        if (i < 0 || i >= nodes.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGUiiEE(run_nodes, new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([nodes.buf[i]], 1));
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let first_changed = -1;
  let last_changed = -1;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < run_changed.len) {
      if (i < 0 || i >= run_changed.len) {
        $panic();
      }
      if (run_changed.buf[i]) {
        if (first_changed < 0) {
          first_changed = i;
        }
        last_changed = i;
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  let elided_chars = 0;
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < run_changed.len) {
      _L: {
        if (i < 0 || i >= run_nodes.len) {
          $panic();
        }
        const rnodes = run_nodes.buf[i];
        if (i < 0 || i >= run_changed.len) {
          $panic();
        }
        if (run_changed.buf[i]) {
          _M0FP37xmatrix8web__mbt17memory__selection14mdm__push__all(out, rnodes);
          break _L;
        }
        const run_len = _M0FP37xmatrix8web__mbt17memory__selection29mdm__inline__nodes__char__len(rnodes);
        if (i < first_changed) {
          const topic_len = _M0FP37xmatrix8web__mbt17memory__selection26mdm__topic__prefix__length(rnodes);
          const keep_topic = topic_len > 0 && ((run_len - topic_len | 0) - opts.lead_context | 0) >= opts.min_saved_chars;
          if (keep_topic) {
            const _bind = _M0FP37xmatrix8web__mbt17memory__selection25mdm__take__inline__prefix(rnodes, topic_len, true);
            const _topic_kept = _bind._0;
            const _topic_consumed = _bind._1;
            const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection25mdm__take__inline__suffix(rnodes, opts.lead_context);
            const _tail_kept = _bind$2._0;
            const _tail_consumed = _bind$2._1;
            const saved = (run_len - _topic_consumed | 0) - _tail_consumed | 0;
            if (saved >= opts.min_saved_chars) {
              _M0FP37xmatrix8web__mbt17memory__selection14mdm__push__all(out, _topic_kept);
              _M0MPC15array5Array4pushGUiiEE(out, _M0FP37xmatrix8web__mbt17memory__selection23mdm__make__elided__node(saved));
              _M0FP37xmatrix8web__mbt17memory__selection14mdm__push__all(out, _tail_kept);
              elided_chars = elided_chars + saved | 0;
              break _L;
            }
          } else {
            if (run_len > (opts.lead_context + opts.min_saved_chars | 0)) {
              const _bind = _M0FP37xmatrix8web__mbt17memory__selection25mdm__take__inline__suffix(rnodes, opts.lead_context);
              const _tail_kept = _bind._0;
              const _tail_consumed = _bind._1;
              const saved = run_len - _tail_consumed | 0;
              if (saved >= opts.min_saved_chars) {
                _M0MPC15array5Array4pushGUiiEE(out, _M0FP37xmatrix8web__mbt17memory__selection23mdm__make__elided__node(saved));
                _M0FP37xmatrix8web__mbt17memory__selection14mdm__push__all(out, _tail_kept);
                elided_chars = elided_chars + saved | 0;
                break _L;
              }
            }
          }
          _M0FP37xmatrix8web__mbt17memory__selection14mdm__push__all(out, rnodes);
        } else {
          if (i > last_changed) {
            if (run_len > (opts.tail_context + opts.min_saved_chars | 0)) {
              const _bind = _M0FP37xmatrix8web__mbt17memory__selection25mdm__take__inline__prefix(rnodes, opts.tail_context, false);
              const _head_kept = _bind._0;
              const _head_consumed = _bind._1;
              const saved = run_len - _head_consumed | 0;
              if (saved >= opts.min_saved_chars) {
                _M0FP37xmatrix8web__mbt17memory__selection14mdm__push__all(out, _head_kept);
                _M0MPC15array5Array4pushGUiiEE(out, _M0FP37xmatrix8web__mbt17memory__selection23mdm__make__elided__node(saved));
                elided_chars = elided_chars + saved | 0;
                break _L;
              }
            }
            _M0FP37xmatrix8web__mbt17memory__selection14mdm__push__all(out, rnodes);
          } else {
            if (run_len > ((Math.imul(opts.bridge_side, 2) | 0) + opts.min_saved_chars | 0)) {
              const _bind = _M0FP37xmatrix8web__mbt17memory__selection25mdm__take__inline__prefix(rnodes, opts.bridge_side, false);
              const _head_kept = _bind._0;
              const _head_consumed = _bind._1;
              const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection25mdm__take__inline__suffix(rnodes, opts.bridge_side);
              const _tail_kept = _bind$2._0;
              const _tail_consumed = _bind$2._1;
              const saved = (run_len - _head_consumed | 0) - _tail_consumed | 0;
              if (saved >= opts.min_saved_chars) {
                _M0FP37xmatrix8web__mbt17memory__selection14mdm__push__all(out, _head_kept);
                _M0MPC15array5Array4pushGUiiEE(out, _M0FP37xmatrix8web__mbt17memory__selection23mdm__make__elided__node(saved));
                _M0FP37xmatrix8web__mbt17memory__selection14mdm__push__all(out, _tail_kept);
                elided_chars = elided_chars + saved | 0;
                break _L;
              }
            }
            _M0FP37xmatrix8web__mbt17memory__selection14mdm__push__all(out, rnodes);
          }
        }
        break _L;
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: out, _1: elided_chars };
}
function _M0FP37xmatrix8web__mbt17memory__selection18mdm__walk__compact(node, opts) {
  let content;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "content");
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _arr = _Some;
        if (_arr.len > 0) {
          content = _arr;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return { _0: node, _1: 0 };
  }
  const nt = _M0FP37xmatrix8web__mbt17memory__selection15mdm__node__type(node);
  if (_M0FP37xmatrix8web__mbt17memory__selection24mdm__is__textblock__type(nt)) {
    const inline_objs = _M0FP37xmatrix8web__mbt17memory__selection24mdm__extract__node__objs(content);
    const _bind = _M0FP37xmatrix8web__mbt17memory__selection29mdm__compact__inline__content(inline_objs, opts);
    const _compacted = _bind._0;
    const _elided = _bind._1;
    if (_elided > 0) {
      const _p = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(_compacted.len);
      const _p$2 = _compacted.len;
      const _p$3 = _compacted.buf;
      let _tmp = 0;
      while (true) {
        const _p$4 = _tmp;
        if (_p$4 < _p$2) {
          const _p$5 = _p$3[_p$4];
          const _p$6 = new _M0DTPC14json4Json6Object(_p$5);
          _p.buf[_p$4] = _p$6;
          _tmp = _p$4 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const json_arr = _p;
      return { _0: _M0FP37xmatrix8web__mbt17memory__selection25mdm__clone__with__content(node, json_arr), _1: _elided };
    }
    return { _0: node, _1: 0 };
  }
  let total_elided = 0;
  const next_content = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let changed = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < content.len) {
      if (i < 0 || i >= content.len) {
        $panic();
      }
      const _bind = content.buf[i];
      if (_bind.$tag === 6) {
        const _Object = _bind;
        const _child = _Object._0;
        const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection18mdm__walk__compact(_child, opts);
        const _next_child = _bind$2._0;
        const _child_elided = _bind$2._1;
        if (_child_elided > 0) {
          total_elided = total_elided + _child_elided | 0;
          changed = true;
          _M0MPC15array5Array4pushGUiiEE(next_content, new _M0DTPC14json4Json6Object(_next_child));
        } else {
          if (i < 0 || i >= content.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGUiiEE(next_content, content.buf[i]);
        }
      } else {
        _M0MPC15array5Array4pushGUiiEE(next_content, _bind);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return changed ? { _0: _M0FP37xmatrix8web__mbt17memory__selection25mdm__clone__with__content(node, next_content), _1: total_elided } : { _0: node, _1: 0 };
}
function _M0FP37xmatrix8web__mbt17memory__selection35mdm__compact__rich__diff__doc__json(doc_json, min_line_chars, lead_context, tail_context, bridge_side, min_saved_chars) {
  let root;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(doc_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          root = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return new _M0TP37xmatrix8web__mbt17memory__selection24MbtCompactRichDiffResult(doc_json, 0);
  }
  const opts = new _M0TP37xmatrix8web__mbt17memory__selection17MdmCompactOptions(min_line_chars, lead_context, tail_context, bridge_side, min_saved_chars);
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection18mdm__walk__compact(root, opts);
  const _next_doc = _bind._0;
  const _total_elided = _bind._1;
  return new _M0TP37xmatrix8web__mbt17memory__selection24MbtCompactRichDiffResult(_M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_next_doc), false, 0, undefined), _total_elided);
}
function _M0FP37xmatrix8web__mbt17memory__selection34mdm__first__preview__inline__nodes(node) {
  const nt = _M0FP37xmatrix8web__mbt17memory__selection15mdm__node__type(node);
  const content = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "content");
  if (_M0FP37xmatrix8web__mbt17memory__selection24mdm__is__textblock__type(nt)) {
    if (content === undefined) {
    } else {
      const _Some = content;
      const _arr = _Some;
      if (_arr.len > 0) {
        return _M0FP37xmatrix8web__mbt17memory__selection24mdm__extract__node__objs(_arr);
      }
    }
  }
  if (nt === "code_block") {
    const raw_buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    if (content === undefined) {
    } else {
      const _Some = content;
      const _arr = _Some;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind = _arr.buf[i];
          if (_bind.$tag === 6) {
            const _Object = _bind;
            const _c = _Object._0;
            const _p = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_c, "text"), "");
            raw_buf.val = `${raw_buf.val}${_p}`;
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
    const lines = _M0FP37xmatrix8web__mbt17memory__selection16split__lines__lf(raw_buf.val);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < lines.len) {
        if (i < 0 || i >= lines.len) {
          $panic();
        }
        const trimmed = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(lines.buf[i]);
        if (trimmed.length > 0) {
          const _bind = [];
          const mark = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
          const _p = "code";
          _M0MPB3Map3setGsRPC14json4JsonE(mark, "type", new _M0DTPC14json4Json6String(_p));
          const _bind$2 = [];
          const tnode = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
          const _p$2 = "text";
          _M0MPB3Map3setGsRPC14json4JsonE(tnode, "type", new _M0DTPC14json4Json6String(_p$2));
          _M0MPB3Map3setGsRPC14json4JsonE(tnode, "text", new _M0DTPC14json4Json6String(trimmed));
          const _p$3 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(mark)], 1);
          _M0MPB3Map3setGsRPC14json4JsonE(tnode, "marks", new _M0DTPC14json4Json5Array(_p$3));
          return new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([tnode], 1);
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return undefined;
  }
  if (nt === "table") {
    let rows;
    if (content === undefined) {
      rows = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
    } else {
      const _Some = content;
      const _arr = _Some;
      rows = _M0FP37xmatrix8web__mbt17memory__selection24mdm__extract__node__objs(_arr);
    }
    if (rows.len === 0) {
      return undefined;
    }
    if (0 >= rows.len) {
      $panic();
    }
    let target_row = rows.buf[0];
    let _tmp = 1;
    while (true) {
      const r = _tmp;
      if (r < rows.len) {
        if (r < 0 || r >= rows.len) {
          $panic();
        }
        const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(rows.buf[r], "content");
        let cells;
        if (_bind === undefined) {
          cells = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
        } else {
          const _Some = _bind;
          const _arr = _Some;
          cells = _M0FP37xmatrix8web__mbt17memory__selection24mdm__extract__node__objs(_arr);
        }
        let row_changed = false;
        let _tmp$2 = 0;
        while (true) {
          const c = _tmp$2;
          if (c < cells.len) {
            if (c < 0 || c >= cells.len) {
              $panic();
            }
            const cell = cells.buf[c];
            const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(cell, "attrs");
            let has_attr_change;
            if (_bind$2 === undefined) {
              has_attr_change = false;
            } else {
              const _Some = _bind$2;
              const _attrs = _Some;
              const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(_attrs, "change");
              if (_bind$3 === undefined) {
                has_attr_change = false;
              } else {
                const _Some$2 = _bind$3;
                const _x = _Some$2;
                switch (_x.$tag) {
                  case 4: {
                    const _String = _x;
                    const _s = _String._0;
                    has_attr_change = _s.length > 0;
                    break;
                  }
                  case 1: {
                    has_attr_change = true;
                    break;
                  }
                  default: {
                    has_attr_change = false;
                  }
                }
              }
            }
            if (has_attr_change) {
              row_changed = true;
              break;
            }
            const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(cell, "content");
            if (_bind$3 === undefined) {
            } else {
              const _Some = _bind$3;
              const _cc = _Some;
              const cobjs = _M0FP37xmatrix8web__mbt17memory__selection24mdm__extract__node__objs(_cc);
              let _tmp$3 = 0;
              while (true) {
                const k = _tmp$3;
                if (k < cobjs.len) {
                  if (k < 0 || k >= cobjs.len) {
                    $panic();
                  }
                  if (_M0FP37xmatrix8web__mbt17memory__selection24mdm__is__changed__inline(cobjs.buf[k])) {
                    row_changed = true;
                    break;
                  }
                  _tmp$3 = k + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            }
            if (row_changed) {
              break;
            }
            _tmp$2 = c + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (row_changed) {
          if (r < 0 || r >= rows.len) {
            $panic();
          }
          target_row = rows.buf[r];
          break;
        }
        _tmp = r + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let cells;
    _L: {
      _L$2: {
        const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(target_row, "content");
        if (_bind === undefined) {
          break _L$2;
        } else {
          const _Some = _bind;
          const _arr = _Some;
          if (_arr.len > 0) {
            cells = _M0FP37xmatrix8web__mbt17memory__selection24mdm__extract__node__objs(_arr);
          } else {
            break _L$2;
          }
        }
        break _L;
      }
      return undefined;
    }
    const joined = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
    let _tmp$2 = 0;
    while (true) {
      const idx = _tmp$2;
      if (idx < cells.len) {
        _L$2: {
          let cell_content;
          _L$3: {
            _L$4: {
              if (idx < 0 || idx >= cells.len) {
                $panic();
              }
              const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(cells.buf[idx], "content");
              if (_bind === undefined) {
                break _L$4;
              } else {
                const _Some = _bind;
                const _arr = _Some;
                if (_arr.len > 0) {
                  cell_content = _M0FP37xmatrix8web__mbt17memory__selection24mdm__extract__node__objs(_arr);
                } else {
                  break _L$4;
                }
              }
              break _L$3;
            }
            break _L$2;
          }
          if (joined.len > 0 && idx > 0) {
            const _bind = [];
            const sep = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
            const _p = "text";
            _M0MPB3Map3setGsRPC14json4JsonE(sep, "type", new _M0DTPC14json4Json6String(_p));
            const _p$2 = " · ";
            _M0MPB3Map3setGsRPC14json4JsonE(sep, "text", new _M0DTPC14json4Json6String(_p$2));
            _M0MPC15array5Array4pushGUiiEE(joined, sep);
          }
          _M0FP37xmatrix8web__mbt17memory__selection14mdm__push__all(joined, cell_content);
          break _L$2;
        }
        _tmp$2 = idx + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return joined.len > 0 ? joined : undefined;
  }
  if (content === undefined) {
  } else {
    const _Some = content;
    const _arr = _Some;
    const children = _M0FP37xmatrix8web__mbt17memory__selection24mdm__extract__node__objs(_arr);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < children.len) {
        if (i < 0 || i >= children.len) {
          $panic();
        }
        const _bind = _M0FP37xmatrix8web__mbt17memory__selection34mdm__first__preview__inline__nodes(children.buf[i]);
        if (_bind === undefined) {
        } else {
          const _Some$2 = _bind;
          const _found = _Some$2;
          return _found;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8web__mbt17memory__selection29mdm__wrap__preview__paragraph(nodes) {
  const _bind = [];
  const p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = "paragraph";
  _M0MPB3Map3setGsRPC14json4JsonE(p, "type", new _M0DTPC14json4Json6String(_p));
  const _p$2 = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(nodes.len);
  const _p$3 = nodes.len;
  const _p$4 = nodes.buf;
  let _tmp = 0;
  while (true) {
    const _p$5 = _tmp;
    if (_p$5 < _p$3) {
      const _p$6 = _p$4[_p$5];
      const _p$7 = new _M0DTPC14json4Json6Object(_p$6);
      _p$2.buf[_p$5] = _p$7;
      _tmp = _p$5 + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p$5 = _p$2;
  _M0MPB3Map3setGsRPC14json4JsonE(p, "content", new _M0DTPC14json4Json5Array(_p$5));
  const _bind$2 = [];
  const doc = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _p$6 = "doc";
  _M0MPB3Map3setGsRPC14json4JsonE(doc, "type", new _M0DTPC14json4Json6String(_p$6));
  const _p$7 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(p)], 1);
  _M0MPB3Map3setGsRPC14json4JsonE(doc, "content", new _M0DTPC14json4Json5Array(_p$7));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(doc), false, 0, undefined);
}
function _M0FP37xmatrix8web__mbt17memory__selection41mdm__clip__rich__diff__preview__doc__json(doc_json, lead_chars) {
  let root;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(doc_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          root = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return _M0FP37xmatrix8web__mbt17memory__selection29mdm__wrap__preview__paragraph(new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0));
  }
  let raw;
  _L$2: {
    _L$3: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection34mdm__first__preview__inline__nodes(root);
      if (_bind === undefined) {
        break _L$3;
      } else {
        const _Some = _bind;
        const _nodes = _Some;
        if (_nodes.len > 0) {
          raw = _nodes;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    return _M0FP37xmatrix8web__mbt17memory__selection29mdm__wrap__preview__paragraph(new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0));
  }
  let first_change_idx = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < raw.len) {
      if (i < 0 || i >= raw.len) {
        $panic();
      }
      if (_M0FP37xmatrix8web__mbt17memory__selection24mdm__is__changed__inline(raw.buf[i])) {
        first_change_idx = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (first_change_idx <= 0) {
    return _M0FP37xmatrix8web__mbt17memory__selection29mdm__wrap__preview__paragraph(raw);
  }
  const leading = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < first_change_idx) {
      if (i < 0 || i >= raw.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGUiiEE(leading, raw.buf[i]);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (_M0FP37xmatrix8web__mbt17memory__selection29mdm__inline__nodes__char__len(leading) <= lead_chars) {
    return _M0FP37xmatrix8web__mbt17memory__selection29mdm__wrap__preview__paragraph(raw);
  }
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection25mdm__take__inline__suffix(leading, lead_chars);
  const _tail_kept = _bind._0;
  const out = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind$2 = [];
  const ell = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _p = "text";
  _M0MPB3Map3setGsRPC14json4JsonE(ell, "type", new _M0DTPC14json4Json6String(_p));
  const _p$2 = "…";
  _M0MPB3Map3setGsRPC14json4JsonE(ell, "text", new _M0DTPC14json4Json6String(_p$2));
  _M0MPC15array5Array4pushGUiiEE(out, ell);
  _M0FP37xmatrix8web__mbt17memory__selection14mdm__push__all(out, _tail_kept);
  let _tmp$3 = first_change_idx;
  while (true) {
    const i = _tmp$3;
    if (i < raw.len) {
      if (i < 0 || i >= raw.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGUiiEE(out, raw.buf[i]);
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8web__mbt17memory__selection29mdm__wrap__preview__paragraph(out);
}
function _M0FP37xmatrix8web__mbt17memory__selection38mdm__should__fold__removed__rich__diff(kind, plain_text) {
  const _p = "removed";
  if (!(kind === _p)) {
    return false;
  }
  return _M0FP37xmatrix8web__mbt17memory__selection17split__codepoints(plain_text).len >= 120;
}
function _M0FP37xmatrix8web__mbt17memory__selection34mdm__format__folded__text__preview(text, max_chars) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = text.length;
  let in_ws = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const cu = i >>> 0 < text.length ? text.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu)) {
        if (!in_ws) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
          in_ws = true;
        }
      } else {
        const _p = text.substring(i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
        in_ws = false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const clean = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(buf.val);
  const chars = _M0FP37xmatrix8web__mbt17memory__selection17split__codepoints(clean);
  if (chars.len <= max_chars) {
    return clean;
  }
  const limit = max_chars < 0 ? 0 : max_chars;
  return `${_M0FP37xmatrix8web__mbt17memory__selection13trim__end__ws(_M0FP37xmatrix8web__mbt17memory__selection13join__strings(chars, 0, limit))}…`;
}
function _M0FP37xmatrix8web__mbt17memory__selection37mdm__should__await__revision__summary(activity, has_doc, has_revision_result, summary_revision, head_revision, has_created_ms, created_ms, now_ms) {
  let _tmp;
  const _p = "updated";
  if (!(activity === _p)) {
    _tmp = true;
  } else {
    _tmp = !has_doc;
  }
  if (_tmp) {
    return false;
  }
  if (has_revision_result) {
    return false;
  }
  if (summary_revision >= head_revision) {
    return false;
  }
  if (!has_created_ms) {
    return false;
  }
  const age_ms = now_ms - created_ms;
  return age_ms >= -5000 && age_ms < 45000;
}
function _M0FP37xmatrix8web__mbt17memory__selection22flm__covers__timestamp(item, timestamp_ms) {
  if (!item.hasSentAtMs) {
    return false;
  }
  const end_ms = item.hasEditedAtMs && item.editedAtMs > item.sentAtMs ? item.editedAtMs : item.sentAtMs;
  return timestamp_ms >= item.sentAtMs - 5000 && timestamp_ms <= end_ms + 5000;
}
function _M0FP37xmatrix8web__mbt17memory__selection34flm__has__intervening__human__turn(timestamp_ms, candidate_sent_at_ms, timed) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < timed.length) {
      const other = i >>> 0 < timed.length ? timed[i] : $oob();
      if (!other.isAgent && (other.hasSentAtMs && (other.sentAtMs > timestamp_ms + 5000 && other.sentAtMs < candidate_sent_at_ms))) {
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
function _M0FP37xmatrix8web__mbt17memory__selection29flm__last__preceding__message(candidates, timestamp_ms) {
  let _tmp = candidates.len - 1 | 0;
  while (true) {
    const i = _tmp;
    if (i >= 0) {
      if (i < 0 || i >= candidates.len) {
        $panic();
      }
      const item = candidates.buf[i];
      if (item.hasSentAtMs && item.sentAtMs < timestamp_ms) {
        return item;
      }
      _tmp = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8web__mbt17memory__selection26flm__earliest__message__ms(timed) {
  let has_val = false;
  let earliest = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < timed.length) {
      const item = i >>> 0 < timed.length ? timed[i] : $oob();
      if (item.hasSentAtMs && (!has_val || item.sentAtMs < earliest)) {
        has_val = true;
        earliest = item.sentAtMs;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt17memory__selection19MbtEarliestMsResult(has_val, earliest);
}
function _M0FP37xmatrix8web__mbt17memory__selection32flm__resolve__owner__message__id(has_timestamp, timestamp_ms, timed, last_message_id, actor_kind, actor_id, has_older_messages, has_explicit_window_start, has_window_start_ms, window_start_ms) {
  let last_id;
  _L: {
    _L$2: {
      if (last_message_id === undefined) {
        break _L$2;
      } else {
        const _Some = last_message_id;
        const _s = _Some;
        if (_s.length > 0) {
          last_id = _s;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return undefined;
  }
  const owner_messages = new _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection25MbtTimedFlowMemoryMessageE([], 0);
  let last_id_in_owners = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < timed.length) {
      const item = i >>> 0 < timed.length ? timed[i] : $oob();
      if (item.canOwnMemory) {
        _M0MPC15array5Array4pushGUiiEE(owner_messages, item);
        if (item.id === last_id) {
          last_id_in_owners = true;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (owner_messages.len === 0) {
    return timed.length === 0 && !has_older_messages ? last_id : undefined;
  }
  let fallback_last_id;
  if (last_id_in_owners) {
    fallback_last_id = last_id;
  } else {
    const _bind = owner_messages.len - 1 | 0;
    if (_bind < 0 || _bind >= owner_messages.len) {
      $panic();
    }
    fallback_last_id = owner_messages.buf[_bind].id;
  }
  let eff_has_win;
  let eff_win_start;
  _L$2: {
    if (has_explicit_window_start) {
      eff_has_win = has_window_start_ms;
      eff_win_start = window_start_ms;
      break _L$2;
    } else {
      const e = _M0FP37xmatrix8web__mbt17memory__selection26flm__earliest__message__ms(timed);
      eff_has_win = e.hasValue;
      eff_win_start = e.value;
      break _L$2;
    }
  }
  const before_loaded_window = has_older_messages && (!has_timestamp || eff_has_win && timestamp_ms < eff_win_start - 5000);
  const trimmed_actor = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(actor_id);
  if (actor_kind === "agent" && trimmed_actor.length > 0) {
    const same_instance = new _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection25MbtTimedFlowMemoryMessageE([], 0);
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < owner_messages.len) {
        if (i < 0 || i >= owner_messages.len) {
          $panic();
        }
        const item = owner_messages.buf[i];
        if (item.isAgent && item.senderInstanceId === trimmed_actor) {
          _M0MPC15array5Array4pushGUiiEE(same_instance, item);
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (same_instance.len > 0) {
      if (has_timestamp) {
        let _tmp$3 = 0;
        while (true) {
          const i = _tmp$3;
          if (i < same_instance.len) {
            if (i < 0 || i >= same_instance.len) {
              $panic();
            }
            if (_M0FP37xmatrix8web__mbt17memory__selection22flm__covers__timestamp(same_instance.buf[i], timestamp_ms)) {
              if (i < 0 || i >= same_instance.len) {
                $panic();
              }
              return same_instance.buf[i].id;
            }
            _tmp$3 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (before_loaded_window) {
          return undefined;
        }
        let _tmp$4 = 0;
        while (true) {
          const i = _tmp$4;
          if (i < same_instance.len) {
            if (i < 0 || i >= same_instance.len) {
              $panic();
            }
            const item = same_instance.buf[i];
            if (item.hasSentAtMs && item.sentAtMs >= timestamp_ms - 5000) {
              const prior = _M0FP37xmatrix8web__mbt17memory__selection29flm__last__preceding__message(same_instance, timestamp_ms);
              if (_M0FP37xmatrix8web__mbt17memory__selection34flm__has__intervening__human__turn(timestamp_ms, item.sentAtMs, timed)) {
                if (prior === undefined) {
                  if (has_older_messages) {
                    return undefined;
                  }
                } else {
                  const _Some = prior;
                  const _p = _Some;
                  return _p.id;
                }
              }
              return item.id;
            }
            _tmp$4 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      if (before_loaded_window) {
        return undefined;
      }
      const _bind = same_instance.len - 1 | 0;
      if (_bind < 0 || _bind >= same_instance.len) {
        $panic();
      }
      return same_instance.buf[_bind].id;
    }
    if (has_older_messages) {
      return undefined;
    }
  }
  if (has_timestamp) {
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < owner_messages.len) {
        if (i < 0 || i >= owner_messages.len) {
          $panic();
        }
        const item = owner_messages.buf[i];
        if (item.isAgent && _M0FP37xmatrix8web__mbt17memory__selection22flm__covers__timestamp(item, timestamp_ms)) {
          return item.id;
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
      if (i < owner_messages.len) {
        if (i < 0 || i >= owner_messages.len) {
          $panic();
        }
        const item = owner_messages.buf[i];
        if (_M0FP37xmatrix8web__mbt17memory__selection22flm__covers__timestamp(item, timestamp_ms)) {
          return item.id;
        }
        _tmp$3 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (before_loaded_window) {
      return undefined;
    }
    const agent_messages = new _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection25MbtTimedFlowMemoryMessageE([], 0);
    let _tmp$4 = 0;
    while (true) {
      const i = _tmp$4;
      if (i < owner_messages.len) {
        if (i < 0 || i >= owner_messages.len) {
          $panic();
        }
        if (owner_messages.buf[i].isAgent) {
          if (i < 0 || i >= owner_messages.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGUiiEE(agent_messages, owner_messages.buf[i]);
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
      if (i < agent_messages.len) {
        if (i < 0 || i >= agent_messages.len) {
          $panic();
        }
        const item = agent_messages.buf[i];
        if (item.hasSentAtMs && item.sentAtMs >= timestamp_ms - 5000) {
          const prior = _M0FP37xmatrix8web__mbt17memory__selection29flm__last__preceding__message(agent_messages, timestamp_ms);
          if (_M0FP37xmatrix8web__mbt17memory__selection34flm__has__intervening__human__turn(timestamp_ms, item.sentAtMs, timed)) {
            if (prior === undefined) {
              if (has_older_messages) {
                return undefined;
              }
            } else {
              const _Some = prior;
              const _p = _Some;
              return _p.id;
            }
          }
          return item.id;
        }
        _tmp$5 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$6 = 0;
    while (true) {
      const i = _tmp$6;
      if (i < owner_messages.len) {
        if (i < 0 || i >= owner_messages.len) {
          $panic();
        }
        const item = owner_messages.buf[i];
        if (item.hasSentAtMs && item.sentAtMs >= timestamp_ms - 5000) {
          const prior = _M0FP37xmatrix8web__mbt17memory__selection29flm__last__preceding__message(agent_messages, timestamp_ms);
          if (prior === undefined) {
          } else {
            const _Some = prior;
            const _p = _Some;
            if (!item.isAgent && item.sentAtMs - timestamp_ms > 60000) {
              return _p.id;
            }
          }
          return item.id;
        }
        _tmp$6 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  if (before_loaded_window) {
    return undefined;
  }
  return fallback_last_id;
}
function _M0FP37xmatrix8web__mbt17memory__selection20flm__assign__entries(entries, timed, edited_page_ids, referenced_page_ids, embedded_section_keys, exclude_page_id, has_older_messages) {
  const _bind = [];
  const edited_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < edited_page_ids.length) {
      _M0MPB3Map3setGsbE(edited_set, i >>> 0 < edited_page_ids.length ? edited_page_ids[i] : $oob(), true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const referenced_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < referenced_page_ids.length) {
      _M0MPB3Map3setGsbE(referenced_set, i >>> 0 < referenced_page_ids.length ? referenced_page_ids[i] : $oob(), true);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = [];
  const embedded_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < embedded_section_keys.length) {
      _M0MPB3Map3setGsbE(embedded_set, i >>> 0 < embedded_section_keys.length ? embedded_section_keys[i] : $oob(), true);
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const earliest = _M0FP37xmatrix8web__mbt17memory__selection26flm__earliest__message__ms(timed);
  let has_first_msg_time = false;
  let first_msg_time = 0;
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < timed.length) {
      if ((i >>> 0 < timed.length ? timed[i] : $oob()).hasSentAtMs) {
        has_first_msg_time = true;
        first_msg_time = (i >>> 0 < timed.length ? timed[i] : $oob()).sentAtMs;
        break;
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let last_msg_id;
  if (timed.length > 0) {
    const _tmp$5 = timed.length - 1 | 0;
    last_msg_id = (_tmp$5 >>> 0 < timed.length ? timed[_tmp$5] : $oob()).id;
  } else {
    last_msg_id = undefined;
  }
  const header_indices = new _M0TPB5ArrayGiE([], 0);
  const bucket_order = new _M0TPB5ArrayGsE([], 0);
  const _bind$4 = [];
  const bucket_map = _M0MPB3Map3MapGsRPB5ArrayGiEE(new _M0TPB9ArrayViewGUsRPB5ArrayGiEEE(_bind$4, 0, 0), undefined);
  let _tmp$5 = 0;
  while (true) {
    const idx = _tmp$5;
    if (idx < entries.length) {
      _L: {
        const entry = idx >>> 0 < entries.length ? entries[idx] : $oob();
        if (entry.pageId.length === 0) {
          break _L;
        }
        if (exclude_page_id === undefined) {
        } else {
          const _Some = exclude_page_id;
          const _ex = _Some;
          if (entry.pageId === _ex) {
            break _L;
          }
        }
        if (!entry.hasQuote && _M0IPC16option6OptionPB2Eq5equalGbE(_M0MPB3Map3getGsbE(edited_set, entry.pageId), _M0FP37xmatrix8web__mbt17memory__selection20flm__assign__entriesN6constrS4955)) {
          break _L;
        }
        const trimmed_block = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(entry.blockId);
        if (!entry.hasQuote) {
          if (trimmed_block.length > 0) {
            if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0MPB3Map3getGsbE(embedded_set, entry.embeddedKey), _M0FP37xmatrix8web__mbt17memory__selection20flm__assign__entriesN6constrS4956)) {
              break _L;
            }
          } else {
            if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0MPB3Map3getGsbE(referenced_set, entry.pageId), _M0FP37xmatrix8web__mbt17memory__selection20flm__assign__entriesN6constrS4957)) {
              break _L;
            }
          }
        }
        if (last_msg_id === undefined) {
          _M0MPC15array5Array4pushGiE(header_indices, idx);
          break _L;
        }
        if (entry.hasQuote && (entry.hasLinkTimeMs && (has_first_msg_time && entry.linkTimeMs <= first_msg_time + 60000))) {
          _M0MPC15array5Array4pushGiE(header_indices, idx);
          break _L;
        }
        const _bind$5 = _M0FP37xmatrix8web__mbt17memory__selection32flm__resolve__owner__message__id(entry.hasLinkTimeMs, entry.linkTimeMs, timed, last_msg_id, "", "", has_older_messages, true, earliest.hasValue, earliest.value);
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _target_id = _Some;
          const _bind$6 = _M0MPB3Map3getGsRPB5ArrayGiEE(bucket_map, _target_id);
          if (_bind$6 === undefined) {
            _M0MPC15array5Array4pushGUiiEE(bucket_order, _target_id);
            _M0MPB3Map3setGsRPB5ArrayGiEE(bucket_map, _target_id, new _M0TPB5ArrayGiE([idx], 1));
          } else {
            const _Some$2 = _bind$6;
            const _arr = _Some$2;
            _M0MPC15array5Array4pushGiE(_arr, idx);
          }
        }
        break _L;
      }
      _tmp$5 = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const buckets = _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt17memory__selection19MbtFlowMemoryBucketE(bucket_order.len, (i) => {
    if (i < 0 || i >= bucket_order.len) {
      $panic();
    }
    const mid = bucket_order.buf[i];
    const _p = _M0MPB3Map3getGsRPB5ArrayGiEE(bucket_map, mid);
    let arr;
    if (_p === undefined) {
      arr = $panic();
    } else {
      const _p$2 = _p;
      arr = _p$2;
    }
    return new _M0TP37xmatrix8web__mbt17memory__selection19MbtFlowMemoryBucket(mid, _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(arr.buf, 0, arr.len)));
  });
  return new _M0TP37xmatrix8web__mbt17memory__selection25MbtFlowMemoryAssignResult(_M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(header_indices.buf, 0, header_indices.len)), buckets);
}
function _M0FP37xmatrix8web__mbt17memory__selection24dss__collab__key__equals(a, b) {
  const _p = a.ownerUserId;
  const _p$2 = a.machineId;
  const _p$3 = a.harness;
  const _p$4 = b.ownerUserId;
  const _p$5 = b.machineId;
  const _p$6 = b.harness;
  return _p === _p$4 && (_p$2 === _p$5 && _p$3 === _p$6);
}
function _M0FP37xmatrix8web__mbt17memory__selection28dss__parse__optional__string(obj, key) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
  if (_bind === undefined) {
    return { _0: true, _1: undefined };
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      return { _0: true, _1: _s };
    } else {
      return { _0: false, _1: undefined };
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection30dss__parse__collaborator__json(j) {
  let obj;
  if (j.$tag === 6) {
    const _Object = j;
    obj = _Object._0;
  } else {
    return undefined;
  }
  let owner;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(obj, "ownerUserId");
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _s = _Some;
        if (_M0FP37xmatrix8web__mbt17memory__selection8trim__ws(_s).length > 0) {
          owner = _s;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return undefined;
  }
  let machine;
  _L$2: {
    _L$3: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(obj, "machineId");
      if (_bind === undefined) {
        break _L$3;
      } else {
        const _Some = _bind;
        const _s = _Some;
        if (_M0FP37xmatrix8web__mbt17memory__selection8trim__ws(_s).length > 0) {
          machine = _s;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    return undefined;
  }
  let harness;
  _L$3: {
    _L$4: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(obj, "harness");
      if (_bind === undefined) {
        break _L$4;
      } else {
        const _Some = _bind;
        const _s = _Some;
        if (_M0FP37xmatrix8web__mbt17memory__selection8trim__ws(_s).length > 0) {
          harness = _s;
        } else {
          break _L$4;
        }
      }
      break _L$3;
    }
    return undefined;
  }
  let agent_name;
  _L$4: {
    _L$5: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(obj, "agentName");
      if (_bind === undefined) {
        break _L$5;
      } else {
        const _Some = _bind;
        const _s = _Some;
        if (_M0FP37xmatrix8web__mbt17memory__selection8trim__ws(_s).length > 0) {
          agent_name = _s;
        } else {
          break _L$5;
        }
      }
      break _L$4;
    }
    return undefined;
  }
  let standby_state;
  _L$5: {
    _L$6: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(obj, "standbyState");
      if (_bind === undefined) {
        break _L$6;
      } else {
        const _Some = _bind;
        const _s = _Some;
        if (_s === "ready" || (_s === "warming" || _s === "online")) {
          standby_state = _s;
        } else {
          break _L$6;
        }
      }
      break _L$5;
    }
    return undefined;
  }
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection15json__get__bool(obj, "warmCapable");
  let warm_capable;
  if (_bind === -1) {
    return undefined;
  } else {
    warm_capable = _bind;
  }
  const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection28dss__parse__optional__string(obj, "spaceId");
  const _ok_space = _bind$2._0;
  const _space_id = _bind$2._1;
  if (!_ok_space) {
    return undefined;
  }
  const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection28dss__parse__optional__string(obj, "machineName");
  const _ok_mname = _bind$3._0;
  const _machine_name = _bind$3._1;
  if (!_ok_mname) {
    return undefined;
  }
  const _bind$4 = _M0FP37xmatrix8web__mbt17memory__selection28dss__parse__optional__string(obj, "model");
  const _ok_model = _bind$4._0;
  const _model = _bind$4._1;
  if (!_ok_model) {
    return undefined;
  }
  const _bind$5 = _M0FP37xmatrix8web__mbt17memory__selection28dss__parse__optional__string(obj, "effort");
  const _ok_effort = _bind$5._0;
  const _effort = _bind$5._1;
  if (!_ok_effort) {
    return undefined;
  }
  return new _M0TP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaborator(owner, machine, harness, agent_name, standby_state, warm_capable, _space_id, _machine_name, _model, _effort);
}
function _M0FP37xmatrix8web__mbt17memory__selection34dss__normalize__active__candidates(collaborator, candidates) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < candidates.length) {
      if (_M0FP37xmatrix8web__mbt17memory__selection24dss__collab__key__equals(i >>> 0 < candidates.length ? candidates[i] : $oob(), collaborator)) {
        return candidates;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p = candidates.length + 1 | 0;
  if (_p <= 0) {
    return [];
  } else {
    const _p$2 = $make_array_len_and_init(_p, collaborator);
    let _tmp$2 = 1;
    while (true) {
      const _p$3 = _tmp$2;
      if (_p$3 < _p) {
        let _tmp$3;
        if (_p$3 === 0) {
          _tmp$3 = collaborator;
        } else {
          const _tmp$4 = _p$3 - 1 | 0;
          _tmp$3 = _tmp$4 >>> 0 < candidates.length ? candidates[_tmp$4] : $oob();
        }
        if (_p$3 >>> 0 < _p$2.length) {
          _p$2[_p$3] = _tmp$3;
        } else {
          $oob();
        }
        _tmp$2 = _p$3 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _p$2;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection26dss__collaborator__key__of(collaborator) {
  return new _M0TP37xmatrix8web__mbt17memory__selection25MbtStandbyCollaboratorKey(collaborator.ownerUserId, collaborator.machineId, collaborator.harness);
}
function _M0FP37xmatrix8web__mbt17memory__selection26dss__parse__response__json(raw_json) {
  const fail = new _M0TP37xmatrix8web__mbt17memory__selection24MbtParsedStandbyResponse(false, "", undefined, []);
  let record;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(raw_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          record = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return fail;
  }
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(record, "collaborator");
  let collab_json;
  if (_bind === undefined) {
    return fail;
  } else {
    const _Some = _bind;
    collab_json = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(record, "candidates");
  let cand_arr;
  if (_bind$2 === undefined) {
    return fail;
  } else {
    const _Some = _bind$2;
    cand_arr = _Some;
  }
  const parsed_cands = new _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < cand_arr.len) {
      if (i < 0 || i >= cand_arr.len) {
        $panic();
      }
      const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection30dss__parse__collaborator__json(cand_arr.buf[i]);
      if (_bind$3 === undefined) {
        return fail;
      } else {
        const _Some = _bind$3;
        const _c = _Some;
        _M0MPC15array5Array4pushGUiiEE(parsed_cands, _c);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (collab_json.$tag === 0) {
    return parsed_cands.len === 0 ? new _M0TP37xmatrix8web__mbt17memory__selection24MbtParsedStandbyResponse(true, "empty", undefined, []) : fail;
  } else {
    const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection30dss__parse__collaborator__json(collab_json);
    if (_bind$3 === undefined) {
      return fail;
    } else {
      const _Some = _bind$3;
      const _collab = _Some;
      const normalized = _M0FP37xmatrix8web__mbt17memory__selection34dss__normalize__active__candidates(_collab, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(parsed_cands.buf, 0, parsed_cands.len)));
      return new _M0TP37xmatrix8web__mbt17memory__selection24MbtParsedStandbyResponse(true, "active", _collab, normalized);
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection29dss__summarize__registrations(is_success, is_error, registrations) {
  if (is_error) {
    return _M0FP37xmatrix8web__mbt17memory__selection29dss__summarize__registrationsN6recordS5093;
  }
  if (!is_success) {
    return _M0FP37xmatrix8web__mbt17memory__selection29dss__summarize__registrationsN6recordS5094;
  }
  let registered = 0;
  let enabled = 0;
  let online_enabled = 0;
  let manual_only = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < registrations.length) {
      const r = i >>> 0 < registrations.length ? registrations[i] : $oob();
      const is_attached = r.state === "enabled" || r.state === "disabled";
      const is_enabled = r.state === "enabled";
      const is_online = is_enabled && r.machineOnline;
      const is_manual = is_online && r.hasAutoAssignFalse;
      if (is_attached) {
        registered = registered + 1 | 0;
      }
      if (is_enabled) {
        enabled = enabled + 1 | 0;
      }
      if (is_online) {
        online_enabled = online_enabled + 1 | 0;
      }
      if (is_manual) {
        manual_only = manual_only + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt17memory__selection28MbtSpaceAgentCatalogSnapshot("loaded", registered, enabled, online_enabled, manual_only);
}
function _M0FP37xmatrix8web__mbt17memory__selection36dss__build__standby__query__snapshot(collaborator, candidates, loading, error, loaded) {
  if (collaborator === undefined) {
    return loading ? new _M0TP37xmatrix8web__mbt17memory__selection23MbtStandbyQuerySnapshot("loading", undefined, []) : error ? new _M0TP37xmatrix8web__mbt17memory__selection23MbtStandbyQuerySnapshot("error", undefined, []) : !loaded ? new _M0TP37xmatrix8web__mbt17memory__selection23MbtStandbyQuerySnapshot("idle", undefined, []) : candidates.length > 0 ? new _M0TP37xmatrix8web__mbt17memory__selection23MbtStandbyQuerySnapshot("error", undefined, []) : new _M0TP37xmatrix8web__mbt17memory__selection23MbtStandbyQuerySnapshot("loaded_empty", undefined, []);
  } else {
    const _Some = collaborator;
    const _c = _Some;
    return new _M0TP37xmatrix8web__mbt17memory__selection23MbtStandbyQuerySnapshot("loaded_active", _c, _M0FP37xmatrix8web__mbt17memory__selection34dss__normalize__active__candidates(_c, candidates));
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection32dss__project__collaborator__hint(collaborator) {
  if (collaborator === undefined) {
    return undefined;
  } else {
    const _Some = collaborator;
    const _c = _Some;
    let model;
    _L: {
      _L$2: {
        const _bind = _c.model;
        if (_bind === undefined) {
          break _L$2;
        } else {
          const _Some$2 = _bind;
          const _m = _Some$2;
          if (_m.length > 0) {
            model = _m;
          } else {
            break _L$2;
          }
        }
        break _L;
      }
      model = undefined;
    }
    let effort;
    _L$2: {
      _L$3: {
        const _bind = _c.effort;
        if (_bind === undefined) {
          break _L$3;
        } else {
          const _Some$2 = _bind;
          const _e = _Some$2;
          if (_e.length > 0) {
            effort = _e;
          } else {
            break _L$3;
          }
        }
        break _L$2;
      }
      effort = undefined;
    }
    return new _M0TP37xmatrix8web__mbt17memory__selection26MbtStandbyCollaboratorHint(_c.ownerUserId, _c.machineId, _c.harness, _c.agentName, model, effort);
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection25dss__simple__panel__state(kind) {
  return new _M0TP37xmatrix8web__mbt17memory__selection25MbtDraftStandbyPanelState(kind, undefined, [], false, 0, 0, 0, 0);
}
function _M0FP37xmatrix8web__mbt17memory__selection26dss__resolve__panel__state(standby, catalog, allow_switch) {
  const _bind = standby.kind;
  switch (_bind) {
    case "idle": {
      return _M0FP37xmatrix8web__mbt17memory__selection25dss__simple__panel__state("hidden");
    }
    case "loading": {
      return _M0FP37xmatrix8web__mbt17memory__selection25dss__simple__panel__state("loading");
    }
    case "error": {
      return _M0FP37xmatrix8web__mbt17memory__selection25dss__simple__panel__state("error");
    }
    case "loaded_active": {
      return new _M0TP37xmatrix8web__mbt17memory__selection25MbtDraftStandbyPanelState("active", standby.collaborator, standby.candidates, allow_switch && standby.candidates.length > 1, 0, 0, 0, 0);
    }
    default: {
      const _bind$2 = catalog.kind;
      switch (_bind$2) {
        case "loading": {
          return _M0FP37xmatrix8web__mbt17memory__selection25dss__simple__panel__state("loading");
        }
        case "error": {
          return _M0FP37xmatrix8web__mbt17memory__selection25dss__simple__panel__state("error");
        }
        default: {
          if (catalog.registeredCount === 0) {
            return _M0FP37xmatrix8web__mbt17memory__selection25dss__simple__panel__state("unconnected");
          } else {
            if (catalog.enabledCount > 0 && (catalog.manualOnlyOnlineCount > 0 && catalog.manualOnlyOnlineCount === catalog.onlineEnabledCount)) {
              const offline = catalog.registeredCount - catalog.onlineEnabledCount | 0;
              return new _M0TP37xmatrix8web__mbt17memory__selection25MbtDraftStandbyPanelState("manual_mention_only", undefined, [], false, catalog.manualOnlyOnlineCount, offline > 0 ? offline : 0, 0, 0);
            } else {
              return new _M0TP37xmatrix8web__mbt17memory__selection25MbtDraftStandbyPanelState("registered_unavailable", undefined, [], false, 0, 0, catalog.registeredCount, catalog.enabledCount);
            }
          }
        }
      }
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection31dss__snapshot__has__ready__slot(collaborator, candidates) {
  if (collaborator === undefined) {
  } else {
    const _Some = collaborator;
    const _c = _Some;
    if (_c.standbyState === "ready") {
      return true;
    }
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < candidates.length) {
      if ((i >>> 0 < candidates.length ? candidates[i] : $oob()).standbyState === "ready") {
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
function _M0FP37xmatrix8web__mbt17memory__selection23dss__is__ready__expired(has_ready_observed_at, ready_observed_at, now_ms, ttl_ms) {
  return has_ready_observed_at && now_ms - ready_observed_at >= ttl_ms;
}
function _M0FP37xmatrix8web__mbt17memory__selection16dss__with__state(c, next_state) {
  return new _M0TP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaborator(c.ownerUserId, c.machineId, c.harness, c.agentName, next_state, c.warmCapable, c.spaceId, c.machineName, c.model, c.effort);
}
function _M0FP37xmatrix8web__mbt17memory__selection30dss__downgrade__expired__ready(collaborator, candidates) {
  let next_collab;
  if (collaborator === undefined) {
    next_collab = collaborator;
  } else {
    const _Some = collaborator;
    const _c = _Some;
    if (_c.standbyState === "ready") {
      next_collab = _M0FP37xmatrix8web__mbt17memory__selection16dss__with__state(_c, "online");
    } else {
      next_collab = collaborator;
    }
  }
  const next_cands = _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(candidates.length, (i) => {
    const entry = i >>> 0 < candidates.length ? candidates[i] : $oob();
    return entry.standbyState === "ready" ? _M0FP37xmatrix8web__mbt17memory__selection16dss__with__state(entry, "online") : entry;
  });
  return new _M0TP37xmatrix8web__mbt17memory__selection28MbtDowngradedStandbySnapshot(next_collab, next_cands);
}
function _M0FP37xmatrix8web__mbt17memory__selection33dss__resolve__committed__rollback(committed, now_ms, ttl_ms) {
  const _p = committed.hasReadyObservedAt;
  const _p$2 = committed.readyObservedAt;
  if (!(_p && now_ms - _p$2 >= ttl_ms)) {
    return committed;
  }
  const downgraded = _M0FP37xmatrix8web__mbt17memory__selection30dss__downgrade__expired__ready(committed.collaborator, committed.candidates);
  return new _M0TP37xmatrix8web__mbt17memory__selection27MbtCommittedStandbySnapshot(downgraded.collaborator, downgraded.candidates, committed.preferredKey, false, 0);
}
function _M0FP37xmatrix8web__mbt17memory__selection30dss__apply__optimistic__switch(candidate, candidates) {
  const next_key = _M0FP37xmatrix8web__mbt17memory__selection26dss__collaborator__key__of(candidate);
  const optimistic_state = candidate.standbyState === "ready" ? "ready" : candidate.warmCapable ? "warming" : "online";
  const collaborator = _M0FP37xmatrix8web__mbt17memory__selection16dss__with__state(candidate, optimistic_state);
  const next_cands = _M0MPC15array10FixedArray5makeiGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(candidates.length, (i) => {
    const entry = i >>> 0 < candidates.length ? candidates[i] : $oob();
    const _p = entry.ownerUserId;
    const _p$2 = entry.machineId;
    const _p$3 = entry.harness;
    const _p$4 = next_key.ownerUserId;
    const _p$5 = next_key.machineId;
    const _p$6 = next_key.harness;
    if (_p === _p$4 && (_p$2 === _p$5 && _p$3 === _p$6)) {
      return collaborator;
    } else {
      return entry;
    }
  });
  return new _M0TP37xmatrix8web__mbt17memory__selection25MbtOptimisticSwitchResult(next_key, collaborator, next_cands);
}
function _M0FP37xmatrix8web__mbt17memory__selection34dss__decode__standby__commit__json(raw_json, requested_preferred, now_ms) {
  const empty_committed = new _M0TP37xmatrix8web__mbt17memory__selection27MbtCommittedStandbySnapshot(undefined, [], undefined, false, 0);
  const parsed = _M0FP37xmatrix8web__mbt17memory__selection26dss__parse__response__json(raw_json);
  if (!parsed.ok) {
    return new _M0TP37xmatrix8web__mbt17memory__selection23MbtDecodedStandbyCommit(false, empty_committed);
  }
  const collaborator = parsed.kind === "active" ? parsed.collaborator : undefined;
  const candidates = parsed.kind === "active" ? parsed.candidates : [];
  let preferred_key;
  if (requested_preferred === undefined) {
    preferred_key = requested_preferred;
  } else {
    if (collaborator === undefined) {
      preferred_key = requested_preferred;
    } else {
      const _Some = collaborator;
      const _c = _Some;
      preferred_key = _M0FP37xmatrix8web__mbt17memory__selection26dss__collaborator__key__of(_c);
    }
  }
  const has_ready = _M0FP37xmatrix8web__mbt17memory__selection31dss__snapshot__has__ready__slot(collaborator, candidates);
  return new _M0TP37xmatrix8web__mbt17memory__selection23MbtDecodedStandbyCommit(true, new _M0TP37xmatrix8web__mbt17memory__selection27MbtCommittedStandbySnapshot(collaborator, candidates, preferred_key, has_ready, has_ready ? now_ms : 0));
}
function _M0FP37xmatrix8web__mbt17memory__selection32dss__create__empty__scoped__view(scope_key, loading) {
  return new _M0TP37xmatrix8web__mbt17memory__selection20MbtScopedStandbyView(scope_key, undefined, [], loading, false, false, false, false);
}
function _M0FP37xmatrix8web__mbt17memory__selection26dss__project__scoped__view(view, scope_key, will_fetch) {
  return view.scopeKey === scope_key ? view : _M0FP37xmatrix8web__mbt17memory__selection32dss__create__empty__scoped__view(scope_key, will_fetch);
}
function _M0FP37xmatrix8web__mbt17memory__selection27dsp__strip__version__prefix(version) {
  const trimmed = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(version);
  if (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__ci(trimmed, "xmatrix") && trimmed.length > 7) {
    let i = 7;
    while (true) {
      let _tmp;
      if (i < trimmed.length) {
        const _tmp$2 = i;
        _tmp = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$2) : $oob());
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
    if (i > 7) {
      return trimmed.substring(i, trimmed.length);
    }
  }
  return trimmed;
}
function _M0FP37xmatrix8web__mbt17memory__selection23dsp__poll__interval__ms(elapsed_ms) {
  return elapsed_ms >= 300000 ? 15000 : elapsed_ms >= 60000 ? 5000 : 2000;
}
function _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phase(has_status, phase, state, message) {
  if (!has_status) {
    return undefined;
  }
  if (phase.length > 0) {
    return phase;
  }
  if (state === "running") {
    return _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5193;
  }
  if (state === "stopped") {
    return _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5194;
  }
  if (state === "missing") {
    return _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5195;
  }
  if (state === "error") {
    return _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5196;
  }
  const msg = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(message);
  if (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(msg, "saving your sign-in")) {
    return _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5197;
  }
  if (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(msg, "installing the xmatrix cli")) {
    return _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5198;
  }
  if (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(msg, "checking for an existing")) {
    return _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5199;
  }
  if (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(msg, "launchagent") || (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(msg, "scheduled task") || _M0FP37xmatrix8web__mbt17memory__selection13str__contains(msg, "systemd"))) {
    return _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5200;
  }
  if (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(msg, "waiting for the background service")) {
    return _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5201;
  }
  if (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(msg, "starting xmatrix daemon from")) {
    return _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5202;
  }
  if (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(msg, "restarting") || _M0FP37xmatrix8web__mbt17memory__selection13str__contains(msg, "retrying")) {
    return _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5203;
  }
  return _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phaseN6constrS5204;
}
function _M0FP37xmatrix8web__mbt17memory__selection30dsp__starting__service__detail(daemon_message, phase, strings) {
  switch (phase) {
    case "installing_cli": {
      return strings.installingCli;
    }
    case "checking_existing": {
      return strings.checkingService;
    }
    case "waiting_for_service": {
      return strings.waitingForService;
    }
    case "spawning_daemon": {
      return strings.spawningDaemon;
    }
    case "restarting": {
      return strings.restartingService;
    }
    case "starting_service": {
      const msg = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(daemon_message);
      return _M0FP37xmatrix8web__mbt17memory__selection13str__contains(msg, "launchagent") ? strings.startingLaunchAgent : _M0FP37xmatrix8web__mbt17memory__selection13str__contains(msg, "scheduled task") ? strings.startingWindowsTask : _M0FP37xmatrix8web__mbt17memory__selection13str__contains(msg, "systemd") ? strings.startingSystemd : strings.startingService;
    }
    default: {
      return strings.startingService;
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection25dsp__match__local__daemon(daemons, user_id, machine_id, host_id) {
  if (user_id.length === 0 || daemons.length === 0) {
    return undefined;
  }
  const trimmed_machine = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(machine_id);
  if (trimmed_machine.length > 0) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < daemons.length) {
        const d = i >>> 0 < daemons.length ? daemons[i] : $oob();
        if (d.userId === user_id && d.machineId === trimmed_machine) {
          return d;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return undefined;
  }
  const trimmed_host = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(host_id);
  if (trimmed_host.length > 0) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < daemons.length) {
        const d = i >>> 0 < daemons.length ? daemons[i] : $oob();
        if (d.userId === user_id && d.hostId === trimmed_host) {
          return d;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step(id, state, title, detail, has_actions, actions) {
  return new _M0TP37xmatrix8web__mbt17memory__selection19MbtDesktopSetupStep(id, state, title, detail, has_actions, actions, undefined, false, 0);
}
function _M0FP37xmatrix8web__mbt17memory__selection28dsp__derive__setup__progress(input, strings) {
  const matched = _M0FP37xmatrix8web__mbt17memory__selection25dsp__match__local__daemon(input.daemons, input.userId, input.machineId, input.hostId);
  let online_daemon;
  _L: {
    _L$2: {
      if (matched === undefined) {
        break _L$2;
      } else {
        const _Some = matched;
        const _d = _Some;
        if (_d.status === "online") {
          online_daemon = _d;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    online_daemon = undefined;
  }
  const has_online = !(online_daemon === undefined);
  const host_label = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(input.hostLabel);
  let machine_name;
  if (online_daemon === undefined) {
    machine_name = host_label.length > 0 ? host_label : undefined;
  } else {
    const _Some = online_daemon;
    const _d = _Some;
    const mn = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(_d.machineName);
    if (mn.length > 0) {
      machine_name = mn;
    } else {
      const nm = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(_d.name);
      machine_name = nm.length > 0 ? nm : host_label.length > 0 ? host_label : undefined;
    }
  }
  let inventory_ready;
  if (online_daemon === undefined) {
    inventory_ready = false;
  } else {
    const _Some = online_daemon;
    const _d = _Some;
    inventory_ready = _d.hasInventory;
  }
  let installed_count;
  if (online_daemon === undefined) {
    installed_count = 0;
  } else {
    const _Some = online_daemon;
    const _d = _Some;
    installed_count = _d.hasInventory ? _d.installedCount : 0;
  }
  let no_agents_machine_name;
  if (inventory_ready && installed_count === 0) {
    if (machine_name === undefined) {
      no_agents_machine_name = strings.thisComputer;
    } else {
      const _Some = machine_name;
      const _mn = _Some;
      no_agents_machine_name = _mn;
    }
  } else {
    no_agents_machine_name = undefined;
  }
  const phase = _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phase(input.hasDaemonStatus, input.daemonPhase, input.daemonState, input.daemonMessage);
  const owner_busy = !has_online && (input.hasHandoff && input.handoffDaemon === "owner-busy");
  const owner_busy_active_runs = owner_busy ? input.handoffActiveRuns : 0;
  const owner_unconfirmed = !has_online && (!owner_busy && input.sessionSyncOwnerUnconfirmed);
  const switching_account = !has_online && (input.hasHandoff && input.handoffDaemon === "restarting");
  const machine_name_required = !has_online && (input.hasHandoff && input.handoffDaemon === "machine-name-required" || input.hasDaemonStatus && (input.daemonState === "stopped" && _M0FP37xmatrix8web__mbt17memory__selection17str__contains__ci(input.daemonMessage, "name this machine")));
  const saving_session = !has_online && (input.sessionSyncActive || (_M0IPC16option6OptionPB2Eq5equalGsE(phase, _M0FP37xmatrix8web__mbt17memory__selection28dsp__derive__setup__progressN6constrS5232) || (input.needsFirstSession || input.needsSessionSync)));
  const steps = new _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection19MbtDesktopSetupStepE([], 0);
  const has_recovery = input.daemonsLoaded && input.connectDelayed;
  const recovery_actions = has_recovery ? (input.canReconnect ? ["reconnect", "check_again"] : ["check_again"]) : [];
  let sign_in_done = true;
  if (owner_unconfirmed || (input.bridgeSupportsDaemonStatus || (input.sessionSyncActive || (input.sessionSyncError.length > 0 || input.hasHandoff)))) {
    let step;
    if (has_online) {
      step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("sign_in", "done", strings.signInTitle, undefined, false, []);
    } else {
      if (owner_busy) {
        const acts = input.canRestart && input.canReconnect ? ["switch_and_restart", "check_again"] : ["check_again"];
        step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("sign_in", "blocked", strings.signInTitle, strings.ownerBusyDetail, true, acts);
      } else {
        if (owner_unconfirmed) {
          const acts = input.canReconnect ? ["reconnect", "check_again"] : ["check_again"];
          step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("sign_in", "blocked", strings.signInTitle, strings.ownerUnconfirmed, true, acts);
        } else {
          if (machine_name_required) {
            const acts = input.canReconnect ? ["reconnect"] : ["check_again"];
            step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("sign_in", "blocked", strings.signInTitle, strings.machineNameRequired, true, acts);
          } else {
            if (switching_account) {
              const det = has_recovery ? strings.switchDelayed : strings.switchingAccount;
              step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("sign_in", "active", strings.signInTitle, det, has_recovery, recovery_actions);
            } else {
              if (saving_session) {
                step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("sign_in", "active", strings.signInTitle, strings.savingSession, false, []);
              } else {
                if (input.sessionSyncError.length > 0 && (!input.hasDaemonStatus || (input.daemonState === "error" || input.daemonState === "missing"))) {
                  const acts = input.canReconnect ? ["reconnect"] : ["check_again"];
                  step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("sign_in", "error", strings.signInTitle, input.sessionSyncError, true, acts);
                } else {
                  step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("sign_in", "done", strings.signInTitle, undefined, false, []);
                }
              }
            }
          }
        }
      }
    }
    sign_in_done = step.state === "done";
    _M0MPC15array5Array4pushGUiiEE(steps, step);
  }
  let service_done = true;
  if (input.bridgeSupportsDaemonStatus) {
    let step;
    if (has_online) {
      step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("service", "done", strings.serviceTitle, undefined, false, []);
    } else {
      if (!sign_in_done) {
        step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("service", "pending", strings.serviceTitle, undefined, false, []);
      } else {
        if (!input.hasDaemonStatus) {
          step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("service", "active", strings.serviceTitle, strings.checkingService, false, []);
        } else {
          if (input.daemonState === "running") {
            step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("service", "done", strings.serviceTitle, undefined, false, []);
          } else {
            if (input.daemonState === "starting") {
              let ph;
              if (phase === undefined) {
                ph = "starting_service";
              } else {
                const _Some = phase;
                ph = _Some;
              }
              step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("service", "active", strings.serviceTitle, _M0FP37xmatrix8web__mbt17memory__selection30dsp__starting__service__detail(input.daemonMessage, ph, strings), false, []);
            } else {
              if (input.daemonState === "error") {
                const acts = input.canStartDaemon ? ["start_daemon"] : ["check_again"];
                step = new _M0TP37xmatrix8web__mbt17memory__selection19MbtDesktopSetupStep("service", "error", strings.serviceTitle, input.daemonErrorDetail, true, acts, input.daemonFailureDetail, input.hasDaemonExitCode, input.daemonExitCode);
              } else {
                if (input.daemonState === "stopped") {
                  const acts = input.canStartDaemon ? ["start_daemon"] : ["check_again"];
                  step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("service", "blocked", strings.serviceTitle, strings.serviceStopped, true, acts);
                } else {
                  const acts = input.canStartDaemon ? ["start_daemon"] : [];
                  step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("service", "error", strings.serviceTitle, strings.cliMissing, true, acts);
                }
              }
            }
          }
        }
      }
    }
    service_done = step.state === "done";
    _M0MPC15array5Array4pushGUiiEE(steps, step);
  }
  let connect_step;
  if (has_online) {
    connect_step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("connect", "done", strings.connectTitle, undefined, false, []);
  } else {
    if (!sign_in_done || !service_done) {
      connect_step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("connect", "pending", strings.connectTitle, undefined, false, []);
    } else {
      const det = !input.daemonsLoaded ? strings.checkingConnection : input.connectDelayed ? strings.connectingDelayed : strings.connectingHost;
      connect_step = _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("connect", "active", strings.connectTitle, det, has_recovery, recovery_actions);
    }
  }
  _M0MPC15array5Array4pushGUiiEE(steps, connect_step);
  const scan_step = inventory_ready ? _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("scan", "done", strings.scanTitle, undefined, false, []) : !has_online ? _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("scan", "pending", strings.scanTitle, undefined, false, []) : _M0FP37xmatrix8web__mbt17memory__selection17dsp__simple__step("scan", "active", strings.scanTitle, strings.scanningHost, false, []);
  _M0MPC15array5Array4pushGUiiEE(steps, scan_step);
  let has_terminal_problem = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < steps.len) {
      if (i < 0 || i >= steps.len) {
        $panic();
      }
      const st = steps.buf[i].state;
      if (st === "error" || st === "blocked") {
        has_terminal_problem = true;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const should_poll_daemons = !inventory_ready && (!has_terminal_problem || owner_unconfirmed);
  const waiting_for_hub = (switching_account || connect_step.state === "active") && input.daemonsLoaded;
  const should_probe = waiting_for_hub && (input.supportsPreflight && (!input.hasHandoff && (!input.sessionSyncActive && (input.sessionSyncError.length === 0 && (input.canReconnect && (input.hasDaemonStatus && input.daemonState === "running"))))));
  return new _M0TP37xmatrix8web__mbt17memory__selection23MbtDesktopSetupProgress(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt17memory__selection19MbtDesktopSetupStepE(steps.buf, 0, steps.len)), inventory_ready, no_agents_machine_name, machine_name, should_poll_daemons, waiting_for_hub, owner_busy, owner_busy_active_runs, should_probe);
}
function _M0FP37xmatrix8web__mbt17memory__selection19cs__hex__digit__val(cu) {
  return cu >= 48 && cu <= 57 ? cu - 48 | 0 : cu >= 65 && cu <= 70 ? cu - 55 | 0 : cu >= 97 && cu <= 102 ? cu - 87 | 0 : -1;
}
function _M0FP37xmatrix8web__mbt17memory__selection25cs__selection__background(color, alpha) {
  const trimmed = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(color);
  if (trimmed.length > 0 && (0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob()) === 35) {
    const hex_len = trimmed.length - 1 | 0;
    if (hex_len === 3) {
      const d0 = _M0FP37xmatrix8web__mbt17memory__selection19cs__hex__digit__val(1 >>> 0 < trimmed.length ? trimmed.charCodeAt(1) : $oob());
      const d1 = _M0FP37xmatrix8web__mbt17memory__selection19cs__hex__digit__val(2 >>> 0 < trimmed.length ? trimmed.charCodeAt(2) : $oob());
      const d2 = _M0FP37xmatrix8web__mbt17memory__selection19cs__hex__digit__val(3 >>> 0 < trimmed.length ? trimmed.charCodeAt(3) : $oob());
      if (d0 >= 0 && (d1 >= 0 && d2 >= 0)) {
        const r = Math.imul(d0, 17) | 0;
        const g = Math.imul(d1, 17) | 0;
        const b = Math.imul(d2, 17) | 0;
        return `rgba(${_M0MPC13int3Int18to__string_2einner(r, 10)}, ${_M0MPC13int3Int18to__string_2einner(g, 10)}, ${_M0MPC13int3Int18to__string_2einner(b, 10)}, ${String(alpha)})`;
      }
    } else {
      if (hex_len === 6) {
        const d0 = _M0FP37xmatrix8web__mbt17memory__selection19cs__hex__digit__val(1 >>> 0 < trimmed.length ? trimmed.charCodeAt(1) : $oob());
        const d1 = _M0FP37xmatrix8web__mbt17memory__selection19cs__hex__digit__val(2 >>> 0 < trimmed.length ? trimmed.charCodeAt(2) : $oob());
        const d2 = _M0FP37xmatrix8web__mbt17memory__selection19cs__hex__digit__val(3 >>> 0 < trimmed.length ? trimmed.charCodeAt(3) : $oob());
        const d3 = _M0FP37xmatrix8web__mbt17memory__selection19cs__hex__digit__val(4 >>> 0 < trimmed.length ? trimmed.charCodeAt(4) : $oob());
        const d4 = _M0FP37xmatrix8web__mbt17memory__selection19cs__hex__digit__val(5 >>> 0 < trimmed.length ? trimmed.charCodeAt(5) : $oob());
        const d5 = _M0FP37xmatrix8web__mbt17memory__selection19cs__hex__digit__val(6 >>> 0 < trimmed.length ? trimmed.charCodeAt(6) : $oob());
        if (d0 >= 0 && (d1 >= 0 && (d2 >= 0 && (d3 >= 0 && (d4 >= 0 && d5 >= 0))))) {
          const r = (Math.imul(d0, 16) | 0) + d1 | 0;
          const g = (Math.imul(d2, 16) | 0) + d3 | 0;
          const b = (Math.imul(d4, 16) | 0) + d5 | 0;
          return `rgba(${_M0MPC13int3Int18to__string_2einner(r, 10)}, ${_M0MPC13int3Int18to__string_2einner(g, 10)}, ${_M0MPC13int3Int18to__string_2einner(b, 10)}, ${String(alpha)})`;
        }
      }
    }
  }
  const pct = _M0MPC16double6Double7to__int(_M0MPC16double6Double5floor(alpha * 100 + 0.5));
  const base = trimmed.length > 0 ? trimmed : "#888888";
  return `color-mix(in srgb, ${base} ${_M0MPC13int3Int18to__string_2einner(pct, 10)}%, transparent)`;
}
function _M0FP37xmatrix8web__mbt17memory__selection26cs__comment__anchor__style(color, active) {
  const bg = _M0FP37xmatrix8web__mbt17memory__selection25cs__selection__background(color, active ? 0.23 : 0.13);
  const underline = _M0FP37xmatrix8web__mbt17memory__selection25cs__selection__background(color, 0.64);
  return `background-color: ${bg}; border-bottom: 1px solid ${underline}; border-radius: 2px;`;
}
function _M0FP37xmatrix8web__mbt17memory__selection31cs__is__reading__lead__trim__cu(cu) {
  return _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu) || (cu === 42 || (cu === 96 || (cu === 95 || (cu === 126 || (cu === 35 || cu === 62)))));
}
function _M0FP37xmatrix8web__mbt17memory__selection31cs__is__reading__tail__trim__cu(cu) {
  return _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu) || (cu === 42 || (cu === 96 || (cu === 95 || cu === 126)));
}
function _M0FP37xmatrix8web__mbt17memory__selection23cs__trim__reading__span(body, raw_start, raw_end) {
  let start = raw_start > 0 ? raw_start : 0;
  let end = raw_end < body.length ? raw_end : body.length;
  while (true) {
    let _tmp;
    if (start < end) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix8web__mbt17memory__selection31cs__is__reading__lead__trim__cu(_tmp$2 >>> 0 < body.length ? body.charCodeAt(_tmp$2) : $oob());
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
  while (true) {
    let _tmp;
    if (end > start) {
      const _tmp$2 = end - 1 | 0;
      _tmp = _M0FP37xmatrix8web__mbt17memory__selection31cs__is__reading__tail__trim__cu(_tmp$2 >>> 0 < body.length ? body.charCodeAt(_tmp$2) : $oob());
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
  return start < end ? new _M0TP37xmatrix8web__mbt17memory__selection12MbtTextRange(start, end) : undefined;
}
function _M0FP37xmatrix8web__mbt17memory__selection25cs__is__clause__break__cu(cu) {
  return cu === 12290 || (cu === 65281 || (cu === 65311 || (cu === 46 || (cu === 33 || (cu === 63 || (cu === 59 || cu === 65307))))));
}
function _M0FP37xmatrix8web__mbt17memory__selection24cs__bound__reading__span(body, raw_start, raw_end, has_anchor, anchor_start, anchor_end) {
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection23cs__trim__reading__span(body, raw_start, raw_end);
  let trimmed;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    trimmed = _Some;
  }
  let start = trimmed.start;
  const end = trimmed.end;
  if ((end - start | 0) <= 72) {
    return trimmed;
  }
  if (has_anchor && (anchor_end - start | 0) > 72) {
    const cand = anchor_start - 24 | 0;
    if (cand > start) {
      start = cand;
    }
  }
  const limit = end < (start + 72 | 0) ? end : start + 72 | 0;
  const search_start = start + 18 | 0;
  let break_idx = -1;
  if (search_start < limit) {
    let _tmp = search_start;
    while (true) {
      const i = _tmp;
      if (i < limit) {
        if (_M0FP37xmatrix8web__mbt17memory__selection25cs__is__clause__break__cu(i >>> 0 < body.length ? body.charCodeAt(i) : $oob())) {
          break_idx = i - search_start | 0;
          break;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const cut = break_idx >= 0 && (!has_anchor || ((search_start + break_idx | 0) + 1 | 0) >= anchor_end) ? (search_start + break_idx | 0) + 1 | 0 : limit;
  return _M0FP37xmatrix8web__mbt17memory__selection23cs__trim__reading__span(body, start, cut);
}
function _M0FP37xmatrix8web__mbt17memory__selection28cs__is__table__divider__line(trimmed) {
  const len = trimmed.length;
  if (len === 0) {
    return false;
  }
  const start = (0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob()) === 124 ? 1 : 0;
  let end;
  const _tmp = len - 1 | 0;
  if ((_tmp >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp) : $oob()) === 124) {
    end = len - 1 | 0;
  } else {
    end = len;
  }
  if (start >= end) {
    return false;
  }
  let _tmp$2 = start;
  while (true) {
    const i = _tmp$2;
    if (i < end) {
      const cu = i >>> 0 < trimmed.length ? trimmed.charCodeAt(i) : $oob();
      if (cu !== 45 && (cu !== 58 && (cu !== 124 && !_M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu)))) {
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
function _M0FP37xmatrix8web__mbt17memory__selection30cs__reading__line__prefix__len(line) {
  const len = line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      const _tmp$2 = i;
      _tmp = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob());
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
  if (i >= len) {
    return 0;
  }
  const _tmp = i;
  const c0 = _tmp >>> 0 < line.length ? line.charCodeAt(_tmp) : $oob();
  if (c0 === 35) {
    let h = 0;
    while (true) {
      let _tmp$2;
      if ((i + h | 0) < len) {
        let _tmp$3;
        if (h < 6) {
          const _tmp$4 = i + h | 0;
          _tmp$3 = (_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob()) === 35;
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        h = h + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let ws = i + h | 0;
    while (true) {
      let _tmp$2;
      if (ws < len) {
        const _tmp$3 = ws;
        _tmp$2 = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob());
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        ws = ws + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (ws > (i + h | 0)) {
      return ws;
    }
  }
  if (c0 === 62) {
    let ws = i + 1 | 0;
    while (true) {
      let _tmp$2;
      if (ws < len) {
        const _tmp$3 = ws;
        _tmp$2 = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob());
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        ws = ws + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return ws;
  }
  if (c0 === 45 || (c0 === 42 || c0 === 43)) {
    let ws = i + 1 | 0;
    while (true) {
      let _tmp$2;
      if (ws < len) {
        const _tmp$3 = ws;
        _tmp$2 = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob());
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        ws = ws + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (ws > (i + 1 | 0)) {
      let _tmp$2;
      if ((ws + 2 | 0) < len) {
        let _tmp$3;
        const _tmp$4 = ws;
        if ((_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob()) === 91) {
          let _tmp$5;
          let _tmp$6;
          const _tmp$7 = ws + 1 | 0;
          if ((_tmp$7 >>> 0 < line.length ? line.charCodeAt(_tmp$7) : $oob()) === 32) {
            _tmp$6 = true;
          } else {
            let _tmp$8;
            const _tmp$9 = ws + 1 | 0;
            if ((_tmp$9 >>> 0 < line.length ? line.charCodeAt(_tmp$9) : $oob()) === 120) {
              _tmp$8 = true;
            } else {
              const _tmp$10 = ws + 1 | 0;
              _tmp$8 = (_tmp$10 >>> 0 < line.length ? line.charCodeAt(_tmp$10) : $oob()) === 88;
            }
            _tmp$6 = _tmp$8;
          }
          if (_tmp$6) {
            const _tmp$8 = ws + 2 | 0;
            _tmp$5 = (_tmp$8 >>> 0 < line.length ? line.charCodeAt(_tmp$8) : $oob()) === 93;
          } else {
            _tmp$5 = false;
          }
          _tmp$3 = _tmp$5;
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        let ws2 = ws + 3 | 0;
        while (true) {
          let _tmp$3;
          if (ws2 < len) {
            const _tmp$4 = ws2;
            _tmp$3 = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob());
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            ws2 = ws2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (ws2 > (ws + 3 | 0)) {
          return ws2;
        }
      }
      return ws;
    }
  }
  if (c0 >= 48 && c0 <= 57) {
    let d = i;
    while (true) {
      let _tmp$2;
      if (d < len) {
        const _tmp$3 = d;
        const _p = _tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob();
        _tmp$2 = _p >= 48 && _p <= 57;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        d = d + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$2;
    if (d < len) {
      const _tmp$3 = d;
      _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 46;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      let ws = d + 1 | 0;
      while (true) {
        let _tmp$3;
        if (ws < len) {
          const _tmp$4 = ws;
          _tmp$3 = _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob());
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          ws = ws + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (ws > (d + 1 | 0)) {
        return ws;
      }
    }
  }
  return 0;
}
function _M0FP37xmatrix8web__mbt17memory__selection34cs__extract__reading__focus__range(body, actor_name) {
  if (_M0FP37xmatrix8web__mbt17memory__selection8trim__ws(body).length === 0) {
    return undefined;
  }
  let clean_actor = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(actor_name);
  let at_end = 0;
  while (true) {
    let _tmp;
    if (at_end < clean_actor.length) {
      const _tmp$2 = clean_actor;
      const _tmp$3 = at_end;
      _tmp = (_tmp$3 >>> 0 < _tmp$2.length ? _tmp$2.charCodeAt(_tmp$3) : $oob()) === 64;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      at_end = at_end + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (at_end > 0) {
    clean_actor = clean_actor.substring(at_end, clean_actor.length);
  }
  if (clean_actor.length > 0) {
    const colon = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(clean_actor, ":", 0);
    const needles = new _M0TPB5ArrayGsE([`@${clean_actor}`], 1);
    if (colon > 0) {
      const base = clean_actor.substring(0, colon);
      const _p = clean_actor;
      if (!(base === _p)) {
        _M0MPC15array5Array4pushGUiiEE(needles, `@${base}`);
      }
    }
    const lower_body = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(body);
    let _tmp = 0;
    while (true) {
      const n = _tmp;
      if (n < needles.len) {
        _L: {
          if (n < 0 || n >= needles.len) {
            $panic();
          }
          const needle = needles.buf[n];
          const idx = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(lower_body, _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(needle), 0);
          if (idx < 0) {
            break _L;
          }
          const line_start = _M0FP37xmatrix8web__mbt17memory__selection24str__last__index__of__cu(body, 10, idx) + 1 | 0;
          const next_nl = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(body, "\n", idx + needle.length | 0);
          const line_end = next_nl < 0 ? body.length : next_nl;
          const _bind = _M0FP37xmatrix8web__mbt17memory__selection24cs__bound__reading__span(body, line_start, line_end, true, idx, idx + needle.length | 0);
          if (_bind === undefined) {
          } else {
            const _Some = _bind;
            const _span = _Some;
            return _span;
          }
          break _L;
        }
        _tmp = n + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const lines = _M0FP37xmatrix8web__mbt17memory__selection16split__lines__lf(body);
  let offset = 0;
  let in_fence = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < lines.len) {
      _L: {
        if (i < 0 || i >= lines.len) {
          $panic();
        }
        const line = lines.buf[i];
        const line_start = offset;
        const line_end = line_start + line.length | 0;
        offset = line_end + 1 | 0;
        const trimmed = _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(line);
        if (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(trimmed, "```", 0) || _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(trimmed, "~~~", 0)) {
          in_fence = !in_fence;
          break _L;
        }
        if (in_fence || (trimmed.length === 0 || _M0FP37xmatrix8web__mbt17memory__selection28cs__is__table__divider__line(trimmed))) {
          break _L;
        }
        const pref = _M0FP37xmatrix8web__mbt17memory__selection30cs__reading__line__prefix__len(line);
        const _bind = _M0FP37xmatrix8web__mbt17memory__selection24cs__bound__reading__span(body, line_start + pref | 0, line_end, false, 0, 0);
        if (_bind === undefined) {
        } else {
          const _Some = _bind;
          const _span = _Some;
          return _span;
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8web__mbt17memory__selection35cs__normalize__raw__offset__for__lf(raw, offset) {
  const clamped = offset < 0 ? 0 : offset > raw.length ? raw.length : offset;
  let crlf_count = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < clamped) {
      let _tmp$2;
      if ((i >>> 0 < raw.length ? raw.charCodeAt(i) : $oob()) === 13) {
        let _tmp$3;
        if ((i + 1 | 0) < raw.length) {
          const _tmp$4 = i + 1 | 0;
          _tmp$3 = (_tmp$4 >>> 0 < raw.length ? raw.charCodeAt(_tmp$4) : $oob()) === 10;
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        crlf_count = crlf_count + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return clamped - crlf_count | 0;
}
function _M0FP37xmatrix8web__mbt17memory__selection16cs__pos__offsets(node) {
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "position");
  let pos;
  if (_bind === undefined) {
    return _M0FP37xmatrix8web__mbt17memory__selection16cs__pos__offsetsN5tupleS5410;
  } else {
    const _Some = _bind;
    pos = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(pos, "start");
  let start_num;
  if (_bind$2 === undefined) {
    start_num = _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind$2;
    const _st = _Some;
    start_num = _M0FP37xmatrix8web__mbt17memory__selection17json__get__number(_st, "offset");
  }
  const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(pos, "end");
  let end_num;
  if (_bind$3 === undefined) {
    end_num = _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind$3;
    const _en = _Some;
    end_num = _M0FP37xmatrix8web__mbt17memory__selection17json__get__number(_en, "offset");
  }
  _L: {
    if (start_num.$tag === 1) {
      const _Some = start_num;
      const _s = _Some._0;
      if (end_num.$tag === 1) {
        const _Some$2 = end_num;
        const _e = _Some$2._0;
        return { _0: true, _1: _M0MPC16double6Double7to__int(_s), _2: _M0MPC16double6Double7to__int(_e) };
      } else {
        break _L;
      }
    } else {
      break _L;
    }
  }
  return _M0FP37xmatrix8web__mbt17memory__selection16cs__pos__offsetsN5tupleS5411;
}
function _M0FP37xmatrix8web__mbt17memory__selection26cs__slice__text__node__obj(node, text, from, to) {
  const value = text.substring(from, to);
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = "text";
  _M0MPB3Map3setGsRPC14json4JsonE(out, "type", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "value", new _M0DTPC14json4Json6String(value));
  const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection16cs__pos__offsets(node);
  const _has_pos = _bind$2._0;
  const _s_off = _bind$2._1;
  const _e_off = _bind$2._2;
  if (_has_pos && (_e_off - _s_off | 0) === text.length) {
    const _p$2 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "position");
    let pos;
    if (_p$2 === undefined) {
      pos = $panic();
    } else {
      const _p$3 = _p$2;
      pos = _p$3;
    }
    const _bind$3 = [];
    const next_start = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
    const _bind$4 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(pos, "start");
    if (_bind$4 === undefined) {
    } else {
      const _Some = _bind$4;
      const _st = _Some;
      let _tmp = _st.head;
      while (true) {
        const _p$3 = _tmp;
        if (_p$3 === undefined) {
          break;
        } else {
          const _p$4 = _p$3;
          const _p$5 = _p$4;
          const _p$6 = _p$5.key;
          const _p$7 = _p$5.value;
          const _p$8 = _p$5.next;
          _M0MPB3Map3setGsRPC14json4JsonE(next_start, _p$6, _p$7);
          _tmp = _p$8;
          continue;
        }
      }
    }
    const _p$3 = (_s_off + from | 0) + 0;
    const _p$4 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(next_start, "offset", new _M0DTPC14json4Json6Number(_p$3, _p$4));
    const _bind$5 = [];
    const next_end = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
    const _bind$6 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(pos, "end");
    if (_bind$6 === undefined) {
    } else {
      const _Some = _bind$6;
      const _en = _Some;
      let _tmp = _en.head;
      while (true) {
        const _p$5 = _tmp;
        if (_p$5 === undefined) {
          break;
        } else {
          const _p$6 = _p$5;
          const _p$7 = _p$6;
          const _p$8 = _p$7.key;
          const _p$9 = _p$7.value;
          const _p$10 = _p$7.next;
          _M0MPB3Map3setGsRPC14json4JsonE(next_end, _p$8, _p$9);
          _tmp = _p$10;
          continue;
        }
      }
    }
    const _p$5 = (_s_off + to | 0) + 0;
    const _p$6 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(next_end, "offset", new _M0DTPC14json4Json6Number(_p$5, _p$6));
    const _bind$7 = [];
    const next_pos = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(next_pos, "start", new _M0DTPC14json4Json6Object(next_start));
    _M0MPB3Map3setGsRPC14json4JsonE(next_pos, "end", new _M0DTPC14json4Json6Object(next_end));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "position", new _M0DTPC14json4Json6Object(next_pos));
  }
  return out;
}
function _M0FP37xmatrix8web__mbt17memory__selection33cs__slice__hast__text__node__json(node_json, text, from, to) {
  let node;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(node_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          node = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    const _bind = [];
    node = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  }
  const _p = _M0FP37xmatrix8web__mbt17memory__selection26cs__slice__text__node__obj(node, text, from, to);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
}
function _M0FP37xmatrix8web__mbt17memory__selection32cs__collect__visible__text__into(node, buf) {
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "children");
  if (_bind === undefined) {
    return;
  } else {
    const _Some = _bind;
    const _children = _Some;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _children.len) {
        if (i < 0 || i >= _children.len) {
          $panic();
        }
        const _bind$2 = _children.buf[i];
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          const _c = _Object._0;
          if (_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_c, "type"), "") === "text") {
            const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_c, "value");
            if (_bind$3 === undefined) {
            } else {
              const _Some$2 = _bind$3;
              const _v = _Some$2;
              buf.val = `${buf.val}${_v}`;
            }
          } else {
            _M0FP37xmatrix8web__mbt17memory__selection32cs__collect__visible__text__into(_c, buf);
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
function _M0FP37xmatrix8web__mbt17memory__selection38cs__collect__visible__hast__text__json(node_json) {
  let node;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(node_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          node = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "";
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0FP37xmatrix8web__mbt17memory__selection32cs__collect__visible__text__into(node, buf);
  return buf.val;
}
function _M0FP37xmatrix8web__mbt17memory__selection29cs__count__leading__backticks(raw_source, start, end) {
  let raw;
  if (raw_source === undefined) {
    return 1;
  } else {
    const _Some = raw_source;
    raw = _Some;
  }
  if (start < 0 || (end <= start || end > raw.length)) {
    return 1;
  }
  let ticks = 0;
  while (true) {
    let _tmp;
    if ((start + ticks | 0) < end) {
      const _tmp$2 = start + ticks | 0;
      _tmp = (_tmp$2 >>> 0 < raw.length ? raw.charCodeAt(_tmp$2) : $oob()) === 96;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      ticks = ticks + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return ticks;
}
function _M0FP37xmatrix8web__mbt17memory__selection22cs__collect__runs__rec(node, runs, code_elems, cursor, raw_source, inherited_code_id, inherited_has_raw, inherited_raw_start, inherited_raw_end) {
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "children");
  let children;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    children = _Some;
  }
  let next_code_id = inherited_code_id;
  let next_has_raw = inherited_has_raw;
  let next_raw_start = inherited_raw_start;
  let next_raw_end = inherited_raw_end;
  if (_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "") === "element") {
    const tag = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "tagName"), "");
    const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection16cs__pos__offsets(node);
    const _has_pos = _bind$2._0;
    const _el_start = _bind$2._1;
    const _el_end = _bind$2._2;
    if (tag === "pre" && (_has_pos && _el_end > _el_start)) {
      if (raw_source === undefined) {
      } else {
        const _Some = raw_source;
        const _raw = _Some;
        const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0FP37xmatrix8web__mbt17memory__selection32cs__collect__visible__text__into(node, buf);
        const code_text = buf.val;
        if (code_text.length > 0) {
          const idx = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(_raw, code_text, _el_start);
          next_code_id = -1;
          next_has_raw = true;
          if (idx >= _el_start && (idx + code_text.length | 0) <= _el_end) {
            next_raw_start = idx;
            next_raw_end = idx + code_text.length | 0;
          } else {
            next_raw_start = _el_start;
            next_raw_end = _el_end;
          }
        }
      }
    } else {
      if (tag === "code" && (_has_pos && _el_end > _el_start)) {
        const cid = code_elems.len;
        const ticks = _M0FP37xmatrix8web__mbt17memory__selection29cs__count__leading__backticks(raw_source, _el_start, _el_end);
        const _bind$3 = [];
        const cobj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        const _p = cid + 0;
        const _p$2 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(cobj, "id", new _M0DTPC14json4Json6Number(_p, _p$2));
        const _p$3 = _el_start + 0;
        const _p$4 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(cobj, "elStart", new _M0DTPC14json4Json6Number(_p$3, _p$4));
        const _p$5 = _el_end + 0;
        const _p$6 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(cobj, "elEnd", new _M0DTPC14json4Json6Number(_p$5, _p$6));
        const _p$7 = ticks + 0;
        const _p$8 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(cobj, "ticks", new _M0DTPC14json4Json6Number(_p$7, _p$8));
        _M0MPC15array5Array4pushGUiiEE(code_elems, new _M0DTPC14json4Json6Object(cobj));
        next_code_id = cid;
      }
    }
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < children.len) {
      _L: {
        if (i < 0 || i >= children.len) {
          $panic();
        }
        const _bind$2 = children.buf[i];
        let child;
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          child = _Object._0;
        } else {
          break _L;
        }
        if (_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "type"), "") === "text") {
          const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "value");
          if (_bind$3 === undefined) {
          } else {
            const _Some = _bind$3;
            const _v = _Some;
            if (0 >= cursor.len) {
              $panic();
            }
            const r_start = cursor.buf[0];
            const r_end = r_start + _v.length | 0;
            if (0 >= cursor.len) {
              $panic();
            }
            cursor.buf[0] = r_end;
            const _bind$4 = _M0FP37xmatrix8web__mbt17memory__selection16cs__pos__offsets(child);
            const _own_pos = _bind$4._0;
            const _own_start = _bind$4._1;
            const _own_end = _bind$4._2;
            const _bind$5 = [];
            const robj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
            const _p = r_start + 0;
            const _p$2 = undefined;
            _M0MPB3Map3setGsRPC14json4JsonE(robj, "renderedStart", new _M0DTPC14json4Json6Number(_p, _p$2));
            const _p$3 = r_end + 0;
            const _p$4 = undefined;
            _M0MPB3Map3setGsRPC14json4JsonE(robj, "renderedEnd", new _M0DTPC14json4Json6Number(_p$3, _p$4));
            _M0MPB3Map3setGsRPC14json4JsonE(robj, "hasOwnPos", _own_pos ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
            const _p$5 = _own_start + 0;
            const _p$6 = undefined;
            _M0MPB3Map3setGsRPC14json4JsonE(robj, "ownStart", new _M0DTPC14json4Json6Number(_p$5, _p$6));
            const _p$7 = _own_end + 0;
            const _p$8 = undefined;
            _M0MPB3Map3setGsRPC14json4JsonE(robj, "ownEnd", new _M0DTPC14json4Json6Number(_p$7, _p$8));
            const _p$9 = next_code_id + 0;
            const _p$10 = undefined;
            _M0MPB3Map3setGsRPC14json4JsonE(robj, "codeElemId", new _M0DTPC14json4Json6Number(_p$9, _p$10));
            const _p$11 = next_has_raw;
            _M0MPB3Map3setGsRPC14json4JsonE(robj, "hasInheritedRaw", _p$11 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
            const _p$12 = next_raw_start + 0;
            const _p$13 = undefined;
            _M0MPB3Map3setGsRPC14json4JsonE(robj, "inheritedStart", new _M0DTPC14json4Json6Number(_p$12, _p$13));
            const _p$14 = next_raw_end + 0;
            const _p$15 = undefined;
            _M0MPB3Map3setGsRPC14json4JsonE(robj, "inheritedEnd", new _M0DTPC14json4Json6Number(_p$14, _p$15));
            _M0MPC15array5Array4pushGUiiEE(runs, new _M0DTPC14json4Json6Object(robj));
          }
        } else {
          _M0FP37xmatrix8web__mbt17memory__selection22cs__collect__runs__rec(child, runs, code_elems, cursor, raw_source, next_code_id, next_has_raw, next_raw_start, next_raw_end);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection41cs__extract__runs__and__code__spans__json(tree_json, raw_source) {
  let root;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(tree_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          root = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    const _bind = [];
    const empty = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
    const _p = "";
    _M0MPB3Map3setGsRPC14json4JsonE(empty, "renderedText", new _M0DTPC14json4Json6String(_p));
    const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    _M0MPB3Map3setGsRPC14json4JsonE(empty, "runs", new _M0DTPC14json4Json5Array(_p$2));
    const _p$3 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    _M0MPB3Map3setGsRPC14json4JsonE(empty, "codeElems", new _M0DTPC14json4Json5Array(_p$3));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(empty), false, 0, undefined);
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0FP37xmatrix8web__mbt17memory__selection32cs__collect__visible__text__into(root, buf);
  const runs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const code_elems = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const cursor = new _M0TPB5ArrayGiE([0], 1);
  _M0FP37xmatrix8web__mbt17memory__selection22cs__collect__runs__rec(root, runs, code_elems, cursor, raw_source, -1, false, 0, 0);
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = buf.val;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "renderedText", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "runs", new _M0DTPC14json4Json5Array(runs));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "codeElems", new _M0DTPC14json4Json5Array(code_elems));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8web__mbt17memory__selection25cs__parse__mapped__ranges(json_str) {
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection13CsMappedRangeE([], 0);
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(json_str);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind$2 = _arr.buf[i];
          if (_bind$2.$tag === 6) {
            const _Object = _bind$2;
            const _m = _Object._0;
            const start = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__number(_m, "start"), 0));
            const end = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__number(_m, "end"), 0));
            const color = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_m, "color"), "");
            const actor_id = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_m, "actorId");
            const actor_kind = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_m, "actorKind");
            const label = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_m, "label");
            const kind = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_m, "kind"), "selection");
            const comment_id = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_m, "commentId");
            const active = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8web__mbt17memory__selection15json__get__bool(_m, "active"), false);
            const fading = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8web__mbt17memory__selection15json__get__bool(_m, "fading"), false);
            _M0MPC15array5Array4pushGUiiEE(out, new _M0TP37xmatrix8web__mbt17memory__selection13CsMappedRange(start, end, color, actor_id, actor_kind, label, kind, comment_id, active, fading));
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  return out;
}
function _M0FP37xmatrix8web__mbt17memory__selection21cs__wrap__range__span(inner, range) {
  const is_reading = range.kind === "reading";
  const is_coedit = range.kind === "coedit";
  const is_anchor = range.kind === "anchor";
  const bg = is_reading ? (range.fading ? "transparent" : _M0FP37xmatrix8web__mbt17memory__selection25cs__selection__background(range.color, 0.15)) : is_coedit ? _M0FP37xmatrix8web__mbt17memory__selection25cs__selection__background(range.color, 0.12) : _M0FP37xmatrix8web__mbt17memory__selection25cs__selection__background(range.color, 0.22);
  const style = is_reading ? `background-color: ${bg}; border-radius: 2px; transition: background-color ${_M0MPC13int3Int18to__string_2einner(650, 10)}ms ease-out;` : is_coedit ? `background-color: ${bg}; border-bottom: 1.5px solid ${_M0FP37xmatrix8web__mbt17memory__selection25cs__selection__background(range.color, 0.65)}; border-radius: 2px;` : is_anchor ? _M0FP37xmatrix8web__mbt17memory__selection26cs__comment__anchor__style(range.color, range.active) : `background-color: ${bg}; border-radius: 2px;`;
  const _p = "app-collaborative-selection";
  const cls = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6String(_p)], 1);
  if (is_coedit) {
    const _p$2 = "app-coedit-inline-trace";
    _M0MPC15array5Array4pushGUiiEE(cls, new _M0DTPC14json4Json6String(_p$2));
  } else {
    if (is_anchor) {
      const _p$2 = "app-reduction-anchor";
      _M0MPC15array5Array4pushGUiiEE(cls, new _M0DTPC14json4Json6String(_p$2));
    }
  }
  const _bind = [];
  const props = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(props, "className", new _M0DTPC14json4Json5Array(cls));
  const _p$2 = "true";
  _M0MPB3Map3setGsRPC14json4JsonE(props, "dataCollaborativeSelection", new _M0DTPC14json4Json6String(_p$2));
  if (is_reading) {
    const _p$3 = "true";
    _M0MPB3Map3setGsRPC14json4JsonE(props, "dataReadingSelection", new _M0DTPC14json4Json6String(_p$3));
  }
  if (is_coedit) {
    const _p$3 = "true";
    _M0MPB3Map3setGsRPC14json4JsonE(props, "dataCoeditTrace", new _M0DTPC14json4Json6String(_p$3));
  }
  if (is_anchor) {
    const _p$3 = "true";
    _M0MPB3Map3setGsRPC14json4JsonE(props, "dataReductionAnchor", new _M0DTPC14json4Json6String(_p$3));
    const _bind$2 = range.comment_id;
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _cid = _Some;
      if (_cid.length > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(props, "dataCommentId", new _M0DTPC14json4Json6String(_cid));
      }
    }
    if (range.active) {
      const _p$4 = "true";
      _M0MPB3Map3setGsRPC14json4JsonE(props, "dataCommentActive", new _M0DTPC14json4Json6String(_p$4));
    }
  }
  const _p$3 = range.color;
  _M0MPB3Map3setGsRPC14json4JsonE(props, "dataSelectionColor", new _M0DTPC14json4Json6String(_p$3));
  const _bind$2 = range.actor_id;
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _aid = _Some;
    if (_aid.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(props, "dataSelectionActorId", new _M0DTPC14json4Json6String(_aid));
    }
  }
  const _bind$3 = range.actor_kind;
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _ak = _Some;
    if (_ak.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(props, "dataSelectionActorKind", new _M0DTPC14json4Json6String(_ak));
    }
  }
  const _bind$4 = range.label;
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _lbl = _Some;
    if (_lbl.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(props, "dataSelectionLabel", new _M0DTPC14json4Json6String(_lbl));
      if (is_coedit) {
        const _p$4 = `Edited by ${_lbl}`;
        _M0MPB3Map3setGsRPC14json4JsonE(props, "title", new _M0DTPC14json4Json6String(_p$4));
      } else {
        if (is_anchor) {
          const _p$4 = `${_lbl} 的评论`;
          _M0MPB3Map3setGsRPC14json4JsonE(props, "title", new _M0DTPC14json4Json6String(_p$4));
        }
      }
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(props, "style", new _M0DTPC14json4Json6String(style));
  const _bind$5 = [];
  const el = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  const _p$4 = "element";
  _M0MPB3Map3setGsRPC14json4JsonE(el, "type", new _M0DTPC14json4Json6String(_p$4));
  const _p$5 = "span";
  _M0MPB3Map3setGsRPC14json4JsonE(el, "tagName", new _M0DTPC14json4Json6String(_p$5));
  _M0MPB3Map3setGsRPC14json4JsonE(el, "properties", new _M0DTPC14json4Json6Object(props));
  const _p$6 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(inner)], 1);
  _M0MPB3Map3setGsRPC14json4JsonE(el, "children", new _M0DTPC14json4Json5Array(_p$6));
  return el;
}
function _M0FP37xmatrix8web__mbt17memory__selection15cs__wrap__visit(node, mapped_ranges, state) {
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "children");
  let children;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    children = _Some;
  }
  const next_children = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < children.len) {
      _L: {
        if (idx < 0 || idx >= children.len) {
          $panic();
        }
        const _bind$2 = children.buf[idx];
        let child;
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          child = _Object._0;
        } else {
          _M0MPC15array5Array4pushGUiiEE(next_children, _bind$2);
          break _L;
        }
        if (_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "type"), "") === "text") {
          const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "value");
          if (_bind$3 === undefined) {
          } else {
            const _Some = _bind$3;
            const _text = _Some;
            if (0 >= state.len) {
              $panic();
            }
            const node_start = state.buf[0];
            const node_end = node_start + _text.length | 0;
            if (0 >= state.len) {
              $panic();
            }
            state.buf[0] = node_end;
            const overlapping = new _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection13CsMappedRangeE([], 0);
            let _tmp$2 = 0;
            while (true) {
              const r = _tmp$2;
              if (r < mapped_ranges.len) {
                if (r < 0 || r >= mapped_ranges.len) {
                  $panic();
                }
                const rg = mapped_ranges.buf[r];
                if (rg.start < node_end && rg.end > node_start) {
                  _M0MPC15array5Array4pushGUiiEE(overlapping, rg);
                }
                _tmp$2 = r + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (overlapping.len === 0) {
              if (idx < 0 || idx >= children.len) {
                $panic();
              }
              _M0MPC15array5Array4pushGUiiEE(next_children, children.buf[idx]);
              break _L;
            }
            const _bind$4 = [];
            const cut_set = _M0MPB3Map3MapGibE(new _M0TPB9ArrayViewGUibEE(_bind$4, 0, 0), undefined);
            _M0MPB3Map3setGibE(cut_set, node_start, true);
            _M0MPB3Map3setGibE(cut_set, node_end, true);
            const cuts = new _M0TPB5ArrayGiE([node_start, node_end], 2);
            let _tmp$3 = 0;
            while (true) {
              const r = _tmp$3;
              if (r < overlapping.len) {
                if (r < 0 || r >= overlapping.len) {
                  $panic();
                }
                const rg = overlapping.buf[r];
                if (rg.start > node_start && (rg.start < node_end && _M0IP016_24default__implPB2Eq10not__equalGObE(_M0MPB3Map3getGibE(cut_set, rg.start), _M0FP37xmatrix8web__mbt17memory__selection15cs__wrap__visitN6constrS5605))) {
                  _M0MPB3Map3setGibE(cut_set, rg.start, true);
                  _M0MPC15array5Array4pushGiE(cuts, rg.start);
                }
                if (rg.end > node_start && (rg.end < node_end && _M0IP016_24default__implPB2Eq10not__equalGObE(_M0MPB3Map3getGibE(cut_set, rg.end), _M0FP37xmatrix8web__mbt17memory__selection15cs__wrap__visitN6constrS5606))) {
                  _M0MPB3Map3setGibE(cut_set, rg.end, true);
                  _M0MPC15array5Array4pushGiE(cuts, rg.end);
                }
                _tmp$3 = r + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            _M0MPC15array5Array4sortGiE(cuts);
            let _tmp$4 = 0;
            while (true) {
              const c = _tmp$4;
              if (c < (cuts.len - 1 | 0)) {
                _L$2: {
                  if (c < 0 || c >= cuts.len) {
                    $panic();
                  }
                  const seg_start = cuts.buf[c];
                  const _bind$5 = c + 1 | 0;
                  if (_bind$5 < 0 || _bind$5 >= cuts.len) {
                    $panic();
                  }
                  const seg_end = cuts.buf[_bind$5];
                  if (seg_end <= seg_start) {
                    break _L$2;
                  }
                  const local_from = seg_start - node_start | 0;
                  const local_to = seg_end - node_start | 0;
                  const covering = new _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection13CsMappedRangeE([], 0);
                  let _tmp$5 = 0;
                  while (true) {
                    const r = _tmp$5;
                    if (r < overlapping.len) {
                      if (r < 0 || r >= overlapping.len) {
                        $panic();
                      }
                      const rg = overlapping.buf[r];
                      if (rg.start <= seg_start && rg.end >= seg_end) {
                        _M0MPC15array5Array4pushGUiiEE(covering, rg);
                      }
                      _tmp$5 = r + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  let wrapped = _M0FP37xmatrix8web__mbt17memory__selection26cs__slice__text__node__obj(child, _text, local_from, local_to);
                  if (covering.len === 0) {
                    const _p = wrapped;
                    _M0MPC15array5Array4pushGUiiEE(next_children, new _M0DTPC14json4Json6Object(_p));
                    break _L$2;
                  }
                  let _tmp$6 = 0;
                  while (true) {
                    const r = _tmp$6;
                    if (r < covering.len) {
                      const _tmp$7 = wrapped;
                      if (r < 0 || r >= covering.len) {
                        $panic();
                      }
                      wrapped = _M0FP37xmatrix8web__mbt17memory__selection21cs__wrap__range__span(_tmp$7, covering.buf[r]);
                      _tmp$6 = r + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  if (1 >= state.len) {
                    $panic();
                  }
                  state.buf[1] = 1;
                  const _p = wrapped;
                  _M0MPC15array5Array4pushGUiiEE(next_children, new _M0DTPC14json4Json6Object(_p));
                  break _L$2;
                }
                _tmp$4 = c + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            break _L;
          }
        }
        _M0FP37xmatrix8web__mbt17memory__selection15cs__wrap__visit(child, mapped_ranges, state);
        _M0MPC15array5Array4pushGUiiEE(next_children, new _M0DTPC14json4Json6Object(child));
        break _L;
      }
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(node, "children", new _M0DTPC14json4Json5Array(next_children));
}
function _M0FP37xmatrix8web__mbt17memory__selection28cs__is__leaf__comment__block(tag) {
  return tag === "p" || (tag === "h1" || (tag === "h2" || (tag === "h3" || (tag === "h4" || (tag === "h5" || (tag === "h6" || (tag === "pre" || tag === "tr")))))));
}
function _M0FP37xmatrix8web__mbt17memory__selection33cs__is__container__comment__block(tag) {
  return tag === "ul" || (tag === "ol" || (tag === "blockquote" || (tag === "div" || (tag === "section" || tag === "details"))));
}
function _M0FP37xmatrix8web__mbt17memory__selection25cs__collect__comment__ids(node, out, seen, skip_containers) {
  if (_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "") === "element") {
    const tag = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "tagName"), "");
    if (skip_containers && _M0FP37xmatrix8web__mbt17memory__selection33cs__is__container__comment__block(tag)) {
      return undefined;
    }
    const _bind = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "properties");
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _props = _Some;
      const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_props, "dataCommentId");
      if (_bind$2 === undefined) {
      } else {
        const _Some$2 = _bind$2;
        const _id = _Some$2;
        if (_id.length > 0) {
          if (_M0IP016_24default__implPB2Eq10not__equalGObE(_M0MPB3Map3getGsbE(seen, _id), _M0FP37xmatrix8web__mbt17memory__selection25cs__collect__comment__idsN6constrS5652)) {
            _M0MPB3Map3setGsbE(seen, _id, true);
            _M0MPC15array5Array4pushGUiiEE(out, _id);
          }
        }
      }
    }
  }
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "children");
  if (_bind === undefined) {
    return;
  } else {
    const _Some = _bind;
    const _children = _Some;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _children.len) {
        if (i < 0 || i >= _children.len) {
          $panic();
        }
        const _bind$2 = _children.buf[i];
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          const _c = _Object._0;
          _M0FP37xmatrix8web__mbt17memory__selection25cs__collect__comment__ids(_c, out, seen, skip_containers);
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection31cs__is__non__whitespace__inline(node) {
  if (_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "") === "text") {
    const _bind = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "value");
    if (_bind === undefined) {
      return false;
    } else {
      const _Some = _bind;
      const _v = _Some;
      return _M0FP37xmatrix8web__mbt17memory__selection8trim__ws(_v).length > 0;
    }
  } else {
    return true;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection21cs__node__raw__bounds(node) {
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection16cs__pos__offsets(node);
  const _has_pos = _bind._0;
  const _s = _bind._1;
  const _e = _bind._2;
  return _has_pos && _e > _s ? { _0: true, _1: _s, _2: _e } : _M0FP37xmatrix8web__mbt17memory__selection21cs__node__raw__boundsN5tupleS5676;
}
function _M0FP37xmatrix8web__mbt17memory__selection32cs__tight__inline__bounds__visit(node, state) {
  if (!_M0FP37xmatrix8web__mbt17memory__selection31cs__is__non__whitespace__inline(node)) {
    return undefined;
  }
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection21cs__node__raw__bounds(node);
  const _has_own = _bind._0;
  const _s = _bind._1;
  const _e = _bind._2;
  if (_has_own) {
    if (0 >= state.len) {
      $panic();
    }
    if (state.buf[0] === 0) {
      if (0 >= state.len) {
        $panic();
      }
      state.buf[0] = 1;
      if (1 >= state.len) {
        $panic();
      }
      state.buf[1] = _s;
      if (2 >= state.len) {
        $panic();
      }
      state.buf[2] = _e;
    } else {
      if (1 >= state.len) {
        $panic();
      }
      if (_s < state.buf[1]) {
        if (1 >= state.len) {
          $panic();
        }
        state.buf[1] = _s;
      }
      if (2 >= state.len) {
        $panic();
      }
      if (_e > state.buf[2]) {
        if (2 >= state.len) {
          $panic();
        }
        state.buf[2] = _e;
      }
    }
    return undefined;
  }
  const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "children");
  if (_bind$2 === undefined) {
    return;
  } else {
    const _Some = _bind$2;
    const _children = _Some;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _children.len) {
        if (i < 0 || i >= _children.len) {
          $panic();
        }
        const _bind$3 = _children.buf[i];
        if (_bind$3.$tag === 6) {
          const _Object = _bind$3;
          const _c = _Object._0;
          _M0FP37xmatrix8web__mbt17memory__selection32cs__tight__inline__bounds__visit(_c, state);
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection30cs__tight__inline__raw__bounds(nodes) {
  const state = new _M0TPB5ArrayGiE([0, 0, 0], 3);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < nodes.len) {
      if (i < 0 || i >= nodes.len) {
        $panic();
      }
      const _bind = nodes.buf[i];
      if (_bind.$tag === 6) {
        const _Object = _bind;
        const _m = _Object._0;
        _M0FP37xmatrix8web__mbt17memory__selection32cs__tight__inline__bounds__visit(_m, state);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2;
  if (0 >= state.len) {
    $panic();
  }
  if (state.buf[0] === 1) {
    if (2 >= state.len) {
      $panic();
    }
    const _tmp$3 = state.buf[2];
    if (1 >= state.len) {
      $panic();
    }
    _tmp$2 = _tmp$3 > state.buf[1];
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    if (1 >= state.len) {
      $panic();
    }
    const _tmp$3 = state.buf[1];
    if (2 >= state.len) {
      $panic();
    }
    return { _0: true, _1: _tmp$3, _2: state.buf[2] };
  } else {
    return _M0FP37xmatrix8web__mbt17memory__selection30cs__tight__inline__raw__boundsN5tupleS5696;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection20cs__make__host__json(index, ids, has_pos, start, end) {
  const _bind = [];
  const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = index + 0;
  const _p$2 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "index", new _M0DTPC14json4Json6Number(_p, _p$2));
  const _p$3 = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(ids.len);
  const _p$4 = ids.len;
  const _p$5 = ids.buf;
  let _tmp = 0;
  while (true) {
    const _p$6 = _tmp;
    if (_p$6 < _p$4) {
      const _p$7 = _p$5[_p$6];
      const _p$8 = new _M0DTPC14json4Json6String(_p$7);
      _p$3.buf[_p$6] = _p$8;
      _tmp = _p$6 + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p$6 = _p$3;
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "highlightedIds", new _M0DTPC14json4Json5Array(_p$6));
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "hasPos", has_pos ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  const _p$7 = start + 0;
  const _p$8 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "start", new _M0DTPC14json4Json6Number(_p$7, _p$8));
  const _p$9 = end + 0;
  const _p$10 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "end", new _M0DTPC14json4Json6Number(_p$9, _p$10));
  return new _M0DTPC14json4Json6Object(obj);
}
function _M0FP37xmatrix8web__mbt17memory__selection23cs__collect__hosts__recN5flushS5712(_env) {
  const own_buf = _env._3;
  const own_ids = _env._2;
  const own_seen = _env._1;
  const hosts = _env._0;
  if (own_buf.val.len === 0) {
    return undefined;
  }
  let has_vis = own_ids.val.len > 0;
  if (!has_vis) {
    let _tmp = 0;
    while (true) {
      const k = _tmp;
      if (k < own_buf.val.len) {
        const _bind = own_buf.val;
        if (k < 0 || k >= _bind.len) {
          $panic();
        }
        const _bind$2 = _bind.buf[k];
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          const _m = _Object._0;
          if (_M0FP37xmatrix8web__mbt17memory__selection31cs__is__non__whitespace__inline(_m)) {
            has_vis = true;
            break;
          }
        }
        _tmp = k + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  if (has_vis) {
    const _bind = _M0FP37xmatrix8web__mbt17memory__selection30cs__tight__inline__raw__bounds(own_buf.val);
    const _hp = _bind._0;
    const _st = _bind._1;
    const _en = _bind._2;
    _M0MPC15array5Array4pushGUiiEE(hosts, _M0FP37xmatrix8web__mbt17memory__selection20cs__make__host__json(hosts.len, own_ids.val, _hp, _st, _en));
  }
  own_ids.val = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  own_seen.val = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  own_buf.val = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
}
function _M0FP37xmatrix8web__mbt17memory__selection23cs__collect__hosts__rec(node, hosts) {
  let children;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "children");
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _arr = _Some;
        if (_arr.len > 0) {
          children = _arr;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return undefined;
  }
  const is_li = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "") === "element" && _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "tagName"), "") === "li";
  if (is_li) {
    const own_ids = new _M0TPB8MutLocalGRPB5ArrayGsEE(new _M0TPB5ArrayGsE([], 0));
    const _bind = [];
    const own_seen = new _M0TPB8MutLocalGRPB3MapGsbEE(_M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined));
    const own_buf = new _M0TPB8MutLocalGRPB5ArrayGRPC14json4JsonEE(new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    const _env = { _0: hosts, _1: own_seen, _2: own_ids, _3: own_buf };
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < children.len) {
        _L$2: {
          if (i < 0 || i >= children.len) {
            $panic();
          }
          const _bind$2 = children.buf[i];
          let child;
          if (_bind$2.$tag === 6) {
            const _Object = _bind$2;
            child = _Object._0;
          } else {
            const _tmp$2 = own_buf.val;
            if (i < 0 || i >= children.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGUiiEE(_tmp$2, children.buf[i]);
            break _L$2;
          }
          const ctype = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "type"), "");
          const ctag = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "tagName"), "");
          if (ctype === "element" && _M0FP37xmatrix8web__mbt17memory__selection28cs__is__leaf__comment__block(ctag)) {
            _M0FP37xmatrix8web__mbt17memory__selection23cs__collect__hosts__recN5flushS5712(_env);
            const cids = new _M0TPB5ArrayGsE([], 0);
            const _bind$3 = [];
            const cseen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
            _M0FP37xmatrix8web__mbt17memory__selection25cs__collect__comment__ids(child, cids, cseen, false);
            const _bind$4 = _M0FP37xmatrix8web__mbt17memory__selection21cs__node__raw__bounds(child);
            const _ohp = _bind$4._0;
            const _ost = _bind$4._1;
            const _oen = _bind$4._2;
            let _bind$5;
            let _tmp$2;
            if (_ohp) {
              _tmp$2 = true;
            } else {
              const _p = "tr";
              _tmp$2 = !(ctag === _p);
            }
            if (_tmp$2) {
              _bind$5 = { _0: _ohp, _1: _ost, _2: _oen };
            } else {
              _bind$5 = _M0FP37xmatrix8web__mbt17memory__selection30cs__tight__inline__raw__bounds(_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection16json__get__array(child, "children"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
            }
            const _hp = _bind$5._0;
            const _st = _bind$5._1;
            const _en = _bind$5._2;
            _M0MPC15array5Array4pushGUiiEE(hosts, _M0FP37xmatrix8web__mbt17memory__selection20cs__make__host__json(hosts.len, cids, _hp, _st, _en));
            break _L$2;
          }
          if (ctype === "element" && (_M0FP37xmatrix8web__mbt17memory__selection33cs__is__container__comment__block(ctag) || ctag === "table")) {
            _M0FP37xmatrix8web__mbt17memory__selection23cs__collect__hosts__recN5flushS5712(_env);
            _M0FP37xmatrix8web__mbt17memory__selection23cs__collect__hosts__rec(child, hosts);
            break _L$2;
          }
          _M0FP37xmatrix8web__mbt17memory__selection25cs__collect__comment__ids(child, own_ids.val, own_seen.val, true);
          const _tmp$2 = own_buf.val;
          if (i < 0 || i >= children.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGUiiEE(_tmp$2, children.buf[i]);
          break _L$2;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0FP37xmatrix8web__mbt17memory__selection23cs__collect__hosts__recN5flushS5712(_env);
    return undefined;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < children.len) {
      _L$2: {
        if (i < 0 || i >= children.len) {
          $panic();
        }
        const _bind = children.buf[i];
        let child;
        if (_bind.$tag === 6) {
          const _Object = _bind;
          child = _Object._0;
        } else {
          break _L$2;
        }
        const ctype = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "type"), "");
        const ctag = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "tagName"), "");
        if (ctype === "element" && _M0FP37xmatrix8web__mbt17memory__selection28cs__is__leaf__comment__block(ctag)) {
          const cids = new _M0TPB5ArrayGsE([], 0);
          const _bind$2 = [];
          const cseen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
          _M0FP37xmatrix8web__mbt17memory__selection25cs__collect__comment__ids(child, cids, cseen, false);
          const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection21cs__node__raw__bounds(child);
          const _ohp = _bind$3._0;
          const _ost = _bind$3._1;
          const _oen = _bind$3._2;
          let _bind$4;
          let _tmp$2;
          if (_ohp) {
            _tmp$2 = true;
          } else {
            const _p = "tr";
            _tmp$2 = !(ctag === _p);
          }
          if (_tmp$2) {
            _bind$4 = { _0: _ohp, _1: _ost, _2: _oen };
          } else {
            _bind$4 = _M0FP37xmatrix8web__mbt17memory__selection30cs__tight__inline__raw__bounds(_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection16json__get__array(child, "children"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
          }
          const _hp = _bind$4._0;
          const _st = _bind$4._1;
          const _en = _bind$4._2;
          _M0MPC15array5Array4pushGUiiEE(hosts, _M0FP37xmatrix8web__mbt17memory__selection20cs__make__host__json(hosts.len, cids, _hp, _st, _en));
          break _L$2;
        }
        _M0FP37xmatrix8web__mbt17memory__selection23cs__collect__hosts__rec(child, hosts);
        break _L$2;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection47cs__wrap__selections__and__collect__hosts__json(tree_json, mapped_ranges_json) {
  let root;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(tree_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          root = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return new _M0TP37xmatrix8web__mbt17memory__selection21MbtWrapAndHostsResult(tree_json, false, "[]");
  }
  const mapped_ranges = _M0FP37xmatrix8web__mbt17memory__selection25cs__parse__mapped__ranges(mapped_ranges_json);
  const state = new _M0TPB5ArrayGiE([0, 0], 2);
  if (mapped_ranges.len > 0) {
    _M0FP37xmatrix8web__mbt17memory__selection15cs__wrap__visit(root, mapped_ranges, state);
  }
  const hosts = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  _M0FP37xmatrix8web__mbt17memory__selection23cs__collect__hosts__rec(root, hosts);
  const _tmp = _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(root), false, 0, undefined);
  if (1 >= state.len) {
    $panic();
  }
  return new _M0TP37xmatrix8web__mbt17memory__selection21MbtWrapAndHostsResult(_tmp, state.buf[1] === 1, _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(hosts), false, 0, undefined));
}
function _M0FP37xmatrix8web__mbt17memory__selection33cs__collect__anchor__end__offsets(node, cursor, out, skip_containers) {
  if (_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "") === "text") {
    const _bind = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "value");
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _v = _Some;
      if (0 >= cursor.len) {
        $panic();
      }
      const _bind$2 = cursor.buf[0] + _v.length | 0;
      if (0 >= cursor.len) {
        $panic();
      }
      cursor.buf[0] = _bind$2;
    }
    return undefined;
  }
  const is_el = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "") === "element";
  if (is_el && (skip_containers && _M0FP37xmatrix8web__mbt17memory__selection33cs__is__container__comment__block(_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "tagName"), "")))) {
    return undefined;
  }
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "children");
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _children = _Some;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _children.len) {
        if (i < 0 || i >= _children.len) {
          $panic();
        }
        const _bind$2 = _children.buf[i];
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          const _c = _Object._0;
          _M0FP37xmatrix8web__mbt17memory__selection33cs__collect__anchor__end__offsets(_c, cursor, out, skip_containers);
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  if (is_el) {
    const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(node, "properties");
    if (_bind$2 === undefined) {
      return;
    } else {
      const _Some = _bind$2;
      const _props = _Some;
      const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_props, "dataCommentId");
      if (_bind$3 === undefined) {
        return;
      } else {
        const _Some$2 = _bind$3;
        const _id = _Some$2;
        if (_id.length > 0) {
          if (0 >= cursor.len) {
            $panic();
          }
          _M0MPB3Map3setGsiE(out, _id, cursor.buf[0]);
          return;
        } else {
          return;
        }
      }
    }
  } else {
    return;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection22cs__parse__int__simple(s) {
  let n = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < s.length) {
      const cu = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (cu >= 48 && cu <= 57) {
        n = (Math.imul(n, 10) | 0) + (cu - 48 | 0) | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return n;
}
function _M0FP37xmatrix8web__mbt17memory__selection24cs__parse__ids__by__host(json_str) {
  const _bind = [];
  const out = _M0MPB3Map3MapGiRPB5ArrayGsEE(new _M0TPB9ArrayViewGUiRPB5ArrayGsEEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(json_str);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _m = _Object._0;
      let _tmp = _m.head;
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
          const _p$7 = _M0FP37xmatrix8web__mbt17memory__selection22cs__parse__int__simple(_p$4);
          if (_p$5.$tag === 5) {
            const _p$8 = _p$5;
            const _p$9 = _p$8._0;
            const _p$10 = new _M0TPB5ArrayGsE([], 0);
            let _tmp$2 = 0;
            while (true) {
              const _p$11 = _tmp$2;
              if (_p$11 < _p$9.len) {
                if (_p$11 < 0 || _p$11 >= _p$9.len) {
                  $panic();
                }
                const _p$12 = _p$9.buf[_p$11];
                if (_p$12.$tag === 4) {
                  const _p$13 = _p$12;
                  const _p$14 = _p$13._0;
                  _M0MPC15array5Array4pushGUiiEE(_p$10, _p$14);
                }
                _tmp$2 = _p$11 + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            _M0MPB3Map3setGiRPB5ArrayGsEE(out, _p$7, _p$10);
          }
          _tmp = _p$6;
          continue;
        }
      }
    }
  }
  return out;
}
function _M0FP37xmatrix8web__mbt17memory__selection28cs__collect__splittable__recN5flushS5839(_env) {
  const own_buf = _env._5;
  const own_seen = _env._4;
  const own_ids = _env._3;
  const ids_by_host = _env._2;
  const cursor = _env._1;
  const out = _env._0;
  if (own_buf.val.len === 0) {
    return undefined;
  }
  let has_vis = own_ids.val.len > 0;
  if (!has_vis) {
    let _tmp = 0;
    while (true) {
      const k = _tmp;
      if (k < own_buf.val.len) {
        const _bind = own_buf.val;
        if (k < 0 || k >= _bind.len) {
          $panic();
        }
        const _bind$2 = _bind.buf[k];
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          const _m = _Object._0;
          if (_M0FP37xmatrix8web__mbt17memory__selection31cs__is__non__whitespace__inline(_m)) {
            has_vis = true;
            break;
          }
        }
        _tmp = k + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  if (has_vis) {
    if (0 >= cursor.len) {
      $panic();
    }
    const h_idx = cursor.buf[0];
    const _bind = h_idx + 1 | 0;
    if (0 >= cursor.len) {
      $panic();
    }
    cursor.buf[0] = _bind;
    const _bind$2 = _M0MPB3Map3getGiRPB5ArrayGsEE(ids_by_host, h_idx);
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _fresh = _Some;
      if (_fresh.len > 0) {
        const off = new _M0TPB5ArrayGiE([0], 1);
        const _bind$3 = [];
        const ends = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$3, 0, 0), undefined);
        let _tmp = 0;
        while (true) {
          const k = _tmp;
          if (k < own_buf.val.len) {
            const _bind$4 = own_buf.val;
            if (k < 0 || k >= _bind$4.len) {
              $panic();
            }
            const _bind$5 = _bind$4.buf[k];
            if (_bind$5.$tag === 6) {
              const _Object = _bind$5;
              const _m = _Object._0;
              _M0FP37xmatrix8web__mbt17memory__selection33cs__collect__anchor__end__offsets(_m, off, ends, true);
            }
            _tmp = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$4 = [];
        const ends_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
        let _tmp$2 = ends.head;
        while (true) {
          const _p = _tmp$2;
          if (_p === undefined) {
            break;
          } else {
            const _p$2 = _p;
            const _p$3 = _p$2;
            const _p$4 = _p$3.key;
            const _p$5 = _p$3.value;
            const _p$6 = _p$3.next;
            const _p$7 = _p$5 + 0;
            const _p$8 = undefined;
            _M0MPB3Map3setGsRPC14json4JsonE(ends_obj, _p$4, new _M0DTPC14json4Json6Number(_p$7, _p$8));
            _tmp$2 = _p$6;
            continue;
          }
        }
        const _bind$5 = [];
        const rec = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
        const _p = h_idx + 0;
        const _p$2 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(rec, "hostIndex", new _M0DTPC14json4Json6Number(_p, _p$2));
        if (0 >= off.len) {
          $panic();
        }
        const _p$3 = off.buf[0] + 0;
        const _p$4 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(rec, "totalLen", new _M0DTPC14json4Json6Number(_p$3, _p$4));
        _M0MPB3Map3setGsRPC14json4JsonE(rec, "anchorEnds", new _M0DTPC14json4Json6Object(ends_obj));
        _M0MPC15array5Array4pushGUiiEE(out, new _M0DTPC14json4Json6Object(rec));
      }
    }
  }
  own_ids.val = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  own_seen.val = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  own_buf.val = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
}
function _M0FP37xmatrix8web__mbt17memory__selection28cs__collect__splittable__rec(node, ids_by_host, cursor, out) {
  let children;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "children");
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _arr = _Some;
        if (_arr.len > 0) {
          children = _arr;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return undefined;
  }
  const is_li = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "") === "element" && _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "tagName"), "") === "li";
  if (is_li) {
    const own_ids = new _M0TPB8MutLocalGRPB5ArrayGsEE(new _M0TPB5ArrayGsE([], 0));
    const _bind = [];
    const own_seen = new _M0TPB8MutLocalGRPB3MapGsbEE(_M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined));
    const own_buf = new _M0TPB8MutLocalGRPB5ArrayGRPC14json4JsonEE(new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    const _env = { _0: out, _1: cursor, _2: ids_by_host, _3: own_ids, _4: own_seen, _5: own_buf };
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < children.len) {
        _L$2: {
          if (i < 0 || i >= children.len) {
            $panic();
          }
          const _bind$2 = children.buf[i];
          let child;
          if (_bind$2.$tag === 6) {
            const _Object = _bind$2;
            child = _Object._0;
          } else {
            const _tmp$2 = own_buf.val;
            if (i < 0 || i >= children.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGUiiEE(_tmp$2, children.buf[i]);
            break _L$2;
          }
          const ctype = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "type"), "");
          const ctag = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "tagName"), "");
          if (ctype === "element" && _M0FP37xmatrix8web__mbt17memory__selection28cs__is__leaf__comment__block(ctag)) {
            _M0FP37xmatrix8web__mbt17memory__selection28cs__collect__splittable__recN5flushS5839(_env);
            if (0 >= cursor.len) {
              $panic();
            }
            const h_idx = cursor.buf[0];
            const _bind$3 = h_idx + 1 | 0;
            if (0 >= cursor.len) {
              $panic();
            }
            cursor.buf[0] = _bind$3;
            if (ctag === "p") {
              const _bind$4 = _M0MPB3Map3getGiRPB5ArrayGsEE(ids_by_host, h_idx);
              if (_bind$4 === undefined) {
              } else {
                const _Some = _bind$4;
                const _fresh = _Some;
                if (_fresh.len > 0) {
                  const off = new _M0TPB5ArrayGiE([0], 1);
                  const _bind$5 = [];
                  const ends = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$5, 0, 0), undefined);
                  _M0FP37xmatrix8web__mbt17memory__selection33cs__collect__anchor__end__offsets(child, off, ends, false);
                  const _bind$6 = [];
                  const ends_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
                  let _tmp$2 = ends.head;
                  while (true) {
                    const _p = _tmp$2;
                    if (_p === undefined) {
                      break;
                    } else {
                      const _p$2 = _p;
                      const _p$3 = _p$2;
                      const _p$4 = _p$3.key;
                      const _p$5 = _p$3.value;
                      const _p$6 = _p$3.next;
                      const _p$7 = _p$5 + 0;
                      const _p$8 = undefined;
                      _M0MPB3Map3setGsRPC14json4JsonE(ends_obj, _p$4, new _M0DTPC14json4Json6Number(_p$7, _p$8));
                      _tmp$2 = _p$6;
                      continue;
                    }
                  }
                  const _bind$7 = [];
                  const rec = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
                  const _p = h_idx + 0;
                  const _p$2 = undefined;
                  _M0MPB3Map3setGsRPC14json4JsonE(rec, "hostIndex", new _M0DTPC14json4Json6Number(_p, _p$2));
                  if (0 >= off.len) {
                    $panic();
                  }
                  const _p$3 = off.buf[0] + 0;
                  const _p$4 = undefined;
                  _M0MPB3Map3setGsRPC14json4JsonE(rec, "totalLen", new _M0DTPC14json4Json6Number(_p$3, _p$4));
                  _M0MPB3Map3setGsRPC14json4JsonE(rec, "anchorEnds", new _M0DTPC14json4Json6Object(ends_obj));
                  _M0MPC15array5Array4pushGUiiEE(out, new _M0DTPC14json4Json6Object(rec));
                }
              }
            }
            break _L$2;
          }
          if (ctype === "element" && (_M0FP37xmatrix8web__mbt17memory__selection33cs__is__container__comment__block(ctag) || ctag === "table")) {
            _M0FP37xmatrix8web__mbt17memory__selection28cs__collect__splittable__recN5flushS5839(_env);
            _M0FP37xmatrix8web__mbt17memory__selection28cs__collect__splittable__rec(child, ids_by_host, cursor, out);
            break _L$2;
          }
          _M0FP37xmatrix8web__mbt17memory__selection25cs__collect__comment__ids(child, own_ids.val, own_seen.val, true);
          const _tmp$2 = own_buf.val;
          if (i < 0 || i >= children.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGUiiEE(_tmp$2, children.buf[i]);
          break _L$2;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0FP37xmatrix8web__mbt17memory__selection28cs__collect__splittable__recN5flushS5839(_env);
    return undefined;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < children.len) {
      _L$2: {
        if (i < 0 || i >= children.len) {
          $panic();
        }
        const _bind = children.buf[i];
        let child;
        if (_bind.$tag === 6) {
          const _Object = _bind;
          child = _Object._0;
        } else {
          break _L$2;
        }
        const ctype = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "type"), "");
        const ctag = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "tagName"), "");
        if (ctype === "element" && _M0FP37xmatrix8web__mbt17memory__selection28cs__is__leaf__comment__block(ctag)) {
          if (0 >= cursor.len) {
            $panic();
          }
          const h_idx = cursor.buf[0];
          const _bind$2 = h_idx + 1 | 0;
          if (0 >= cursor.len) {
            $panic();
          }
          cursor.buf[0] = _bind$2;
          if (ctag === "p") {
            const _bind$3 = _M0MPB3Map3getGiRPB5ArrayGsEE(ids_by_host, h_idx);
            if (_bind$3 === undefined) {
            } else {
              const _Some = _bind$3;
              const _fresh = _Some;
              if (_fresh.len > 0) {
                const off = new _M0TPB5ArrayGiE([0], 1);
                const _bind$4 = [];
                const ends = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$4, 0, 0), undefined);
                _M0FP37xmatrix8web__mbt17memory__selection33cs__collect__anchor__end__offsets(child, off, ends, false);
                const _bind$5 = [];
                const ends_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
                let _tmp$2 = ends.head;
                while (true) {
                  const _p = _tmp$2;
                  if (_p === undefined) {
                    break;
                  } else {
                    const _p$2 = _p;
                    const _p$3 = _p$2;
                    const _p$4 = _p$3.key;
                    const _p$5 = _p$3.value;
                    const _p$6 = _p$3.next;
                    const _p$7 = _p$5 + 0;
                    const _p$8 = undefined;
                    _M0MPB3Map3setGsRPC14json4JsonE(ends_obj, _p$4, new _M0DTPC14json4Json6Number(_p$7, _p$8));
                    _tmp$2 = _p$6;
                    continue;
                  }
                }
                const _bind$6 = [];
                const rec = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
                const _p = h_idx + 0;
                const _p$2 = undefined;
                _M0MPB3Map3setGsRPC14json4JsonE(rec, "hostIndex", new _M0DTPC14json4Json6Number(_p, _p$2));
                if (0 >= off.len) {
                  $panic();
                }
                const _p$3 = off.buf[0] + 0;
                const _p$4 = undefined;
                _M0MPB3Map3setGsRPC14json4JsonE(rec, "totalLen", new _M0DTPC14json4Json6Number(_p$3, _p$4));
                _M0MPB3Map3setGsRPC14json4JsonE(rec, "anchorEnds", new _M0DTPC14json4Json6Object(ends_obj));
                _M0MPC15array5Array4pushGUiiEE(out, new _M0DTPC14json4Json6Object(rec));
              }
            }
          }
          break _L$2;
        }
        _M0FP37xmatrix8web__mbt17memory__selection28cs__collect__splittable__rec(child, ids_by_host, cursor, out);
        break _L$2;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection49cs__collect__splittable__host__anchor__ends__json(tree_json, ids_by_host_json) {
  let root;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(tree_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          root = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "[]";
  }
  const ids_by_host = _M0FP37xmatrix8web__mbt17memory__selection24cs__parse__ids__by__host(ids_by_host_json);
  const cursor = new _M0TPB5ArrayGiE([0], 1);
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  _M0FP37xmatrix8web__mbt17memory__selection28cs__collect__splittable__rec(root, ids_by_host, cursor, out);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8web__mbt17memory__selection25cs__hast__visible__length(node) {
  if (_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "") === "text") {
    return _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "value"), "").length;
  }
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "children");
  if (_bind === undefined) {
    return 0;
  } else {
    const _Some = _bind;
    const _children = _Some;
    let total = 0;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _children.len) {
        if (i < 0 || i >= _children.len) {
          $panic();
        }
        const _bind$2 = _children.buf[i];
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          const _c = _Object._0;
          total = total + _M0FP37xmatrix8web__mbt17memory__selection25cs__hast__visible__length(_c) | 0;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return total;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection34cs__clone__shallow__with__children(node, new_children) {
  const _bind = [];
  const copy = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  let _tmp = node.head;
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
      if (_p$4 === "properties") {
        if (_p$5.$tag === 6) {
          const _p$7 = _p$5;
          const _p$8 = _p$7._0;
          const _p$9 = [];
          const _p$10 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_p$9, 0, 0), undefined);
          let _tmp$2 = _p$8.head;
          while (true) {
            const _p$11 = _tmp$2;
            if (_p$11 === undefined) {
              break;
            } else {
              const _p$12 = _p$11;
              const _p$13 = _p$12;
              const _p$14 = _p$13.key;
              const _p$15 = _p$13.value;
              const _p$16 = _p$13.next;
              _M0MPB3Map3setGsRPC14json4JsonE(_p$10, _p$14, _p$15);
              _tmp$2 = _p$16;
              continue;
            }
          }
          _M0MPB3Map3setGsRPC14json4JsonE(copy, "properties", new _M0DTPC14json4Json6Object(_p$10));
        } else {
          _M0MPB3Map3setGsRPC14json4JsonE(copy, _p$4, _p$5);
        }
      } else {
        _M0MPB3Map3setGsRPC14json4JsonE(copy, _p$4, _p$5);
      }
      _tmp = _p$6;
      continue;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(copy, "children", new _M0DTPC14json4Json5Array(new_children));
  return copy;
}
function _M0FP37xmatrix8web__mbt17memory__selection34cs__split__hast__nodes__at__offset(nodes, cut_offset) {
  const left = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const right = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let offset = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < nodes.len) {
      _L: {
        if (i < 0 || i >= nodes.len) {
          $panic();
        }
        const _bind = nodes.buf[i];
        let node;
        if (_bind.$tag === 6) {
          const _Object = _bind;
          node = _Object._0;
        } else {
          if (offset <= cut_offset) {
            _M0MPC15array5Array4pushGUiiEE(left, _bind);
          } else {
            _M0MPC15array5Array4pushGUiiEE(right, _bind);
          }
          break _L;
        }
        const len = _M0FP37xmatrix8web__mbt17memory__selection25cs__hast__visible__length(node);
        if (len === 0) {
          if (offset === cut_offset && (_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "") === "element" && _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "tagName"), "") === "br")) {
            break _L;
          }
          if (offset <= cut_offset) {
            if (i < 0 || i >= nodes.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGUiiEE(left, nodes.buf[i]);
          } else {
            if (i < 0 || i >= nodes.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGUiiEE(right, nodes.buf[i]);
          }
          break _L;
        }
        const end = offset + len | 0;
        if (end <= cut_offset) {
          if (i < 0 || i >= nodes.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGUiiEE(left, nodes.buf[i]);
        } else {
          if (offset >= cut_offset) {
            if (i < 0 || i >= nodes.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGUiiEE(right, nodes.buf[i]);
          } else {
            if (_M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "") === "text") {
              const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "value");
              if (_bind$2 === undefined) {
                if (i < 0 || i >= nodes.len) {
                  $panic();
                }
                _M0MPC15array5Array4pushGUiiEE(left, nodes.buf[i]);
              } else {
                const _Some = _bind$2;
                const _v = _Some;
                const local_cut = cut_offset - offset | 0;
                const _p = _M0FP37xmatrix8web__mbt17memory__selection26cs__slice__text__node__obj(node, _v, 0, local_cut);
                _M0MPC15array5Array4pushGUiiEE(left, new _M0DTPC14json4Json6Object(_p));
                const _p$2 = _M0FP37xmatrix8web__mbt17memory__selection26cs__slice__text__node__obj(node, _v, local_cut, _v.length);
                _M0MPC15array5Array4pushGUiiEE(right, new _M0DTPC14json4Json6Object(_p$2));
              }
            } else {
              const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "children");
              if (_bind$2 === undefined) {
                if (i < 0 || i >= nodes.len) {
                  $panic();
                }
                _M0MPC15array5Array4pushGUiiEE(left, nodes.buf[i]);
              } else {
                const _Some = _bind$2;
                const _ch = _Some;
                const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection34cs__split__hast__nodes__at__offset(_ch, cut_offset - offset | 0);
                const _sl = _bind$3._0;
                const _sr = _bind$3._1;
                if (_sl.len > 0) {
                  const _p = _M0FP37xmatrix8web__mbt17memory__selection34cs__clone__shallow__with__children(node, _sl);
                  _M0MPC15array5Array4pushGUiiEE(left, new _M0DTPC14json4Json6Object(_p));
                }
                if (_sr.len > 0) {
                  const _p = _M0FP37xmatrix8web__mbt17memory__selection34cs__clone__shallow__with__children(node, _sr);
                  _M0MPC15array5Array4pushGUiiEE(right, new _M0DTPC14json4Json6Object(_p));
                }
              }
            }
          }
        }
        offset = end;
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: left, _1: right };
}
function _M0FP37xmatrix8web__mbt17memory__selection35cs__split__hast__nodes__at__offsets(nodes, sorted_offsets) {
  const segments = new _M0TPB5ArrayGRPB5ArrayGRPC14json4JsonEE([], 0);
  let remaining = nodes;
  let consumed = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < sorted_offsets.len) {
      if (i < 0 || i >= sorted_offsets.len) {
        $panic();
      }
      const off = sorted_offsets.buf[i];
      const diff = off - consumed | 0;
      const local_cut = diff > 0 ? diff : 0;
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection34cs__split__hast__nodes__at__offset(remaining, local_cut);
      const _left = _bind._0;
      const _right = _bind._1;
      _M0MPC15array5Array4pushGUiiEE(segments, _left);
      remaining = _right;
      consumed = off;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGUiiEE(segments, remaining);
  return segments;
}
function _M0FP37xmatrix8web__mbt17memory__selection23cs__count__row__columns(row) {
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(row, "children");
  let children;
  if (_bind === undefined) {
    return 0;
  } else {
    const _Some = _bind;
    children = _Some;
  }
  let cols = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < children.len) {
      _L: {
        if (i < 0 || i >= children.len) {
          $panic();
        }
        const _bind$2 = children.buf[i];
        let cell;
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          cell = _Object._0;
        } else {
          break _L;
        }
        const _p = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(cell, "type"), "");
        const _p$2 = "element";
        if (!(_p === _p$2)) {
          break _L;
        }
        const tag = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(cell, "tagName"), "");
        let _tmp$2;
        const _p$3 = "th";
        if (!(tag === _p$3)) {
          const _p$4 = "td";
          _tmp$2 = !(tag === _p$4);
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          break _L;
        }
        const _bind$3 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(cell, "properties");
        let span;
        if (_bind$3 === undefined) {
          span = 1;
        } else {
          const _Some = _bind$3;
          const _props = _Some;
          const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(_props, "colSpan");
          let raw_opt;
          if (_bind$4 === undefined) {
            raw_opt = _M0MPB3Map3getGsRPC14json4JsonE(_props, "colspan");
          } else {
            const _Some$2 = _bind$4;
            const _v = _Some$2;
            raw_opt = _v;
          }
          if (raw_opt === undefined) {
            span = 1;
          } else {
            const _Some$2 = raw_opt;
            const _x = _Some$2;
            switch (_x.$tag) {
              case 3: {
                const _Number = _x;
                const _n = _Number._0;
                span = _n > 0 ? _M0MPC16double6Double7to__int(_M0MPC16double6Double5floor(_n)) : 1;
                break;
              }
              case 4: {
                const _String = _x;
                const _s = _String._0;
                const parsed = _M0FP37xmatrix8web__mbt17memory__selection22cs__parse__int__simple(_s);
                span = parsed > 0 ? parsed : 1;
                break;
              }
              default: {
                span = 1;
              }
            }
          }
        }
        cols = cols + span | 0;
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return cols;
}
function _M0FP37xmatrix8web__mbt17memory__selection30cs__count__table__columns__rec(node, max_cols) {
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "children");
  let children;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    children = _Some;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < children.len) {
      _L: {
        if (i < 0 || i >= children.len) {
          $panic();
        }
        const _bind$2 = children.buf[i];
        let child;
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          child = _Object._0;
        } else {
          break _L;
        }
        const _p = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "type"), "");
        const _p$2 = "element";
        if (!(_p === _p$2)) {
          break _L;
        }
        const tag = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "tagName"), "");
        if (tag === "tr") {
          const cols = _M0FP37xmatrix8web__mbt17memory__selection23cs__count__row__columns(child);
          if (0 >= max_cols.len) {
            $panic();
          }
          if (cols > max_cols.buf[0]) {
            if (0 >= max_cols.len) {
              $panic();
            }
            max_cols.buf[0] = cols;
          }
        } else {
          if (tag === "thead" || (tag === "tbody" || tag === "tfoot")) {
            _M0FP37xmatrix8web__mbt17memory__selection30cs__count__table__columns__rec(child, max_cols);
          }
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection25cs__count__table__columns(table) {
  const max_cols = new _M0TPB5ArrayGiE([0], 1);
  _M0FP37xmatrix8web__mbt17memory__selection30cs__count__table__columns__rec(table, max_cols);
  if (0 >= max_cols.len) {
    $panic();
  }
  if (max_cols.buf[0] > 1) {
    if (0 >= max_cols.len) {
      $panic();
    }
    return max_cols.buf[0];
  } else {
    return 1;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection29cs__make__comment__slot__node(ids, table_row_col_span) {
  const joined = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < ids.len) {
      if (i > 0) {
        _M0IPB13StringBuilderPB6Logger11write__char(joined, 44);
      }
      if (i < 0 || i >= ids.len) {
        $panic();
      }
      const _p = ids.buf[i];
      joined.val = `${joined.val}${_p}`;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind = [];
  const props = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = joined.val;
  _M0MPB3Map3setGsRPC14json4JsonE(props, "dataCommentIds", new _M0DTPC14json4Json6String(_p));
  if (table_row_col_span > 0) {
    const _p$2 = _M0MPC13int3Int18to__string_2einner(table_row_col_span, 10);
    _M0MPB3Map3setGsRPC14json4JsonE(props, "dataTableRowColspan", new _M0DTPC14json4Json6String(_p$2));
  }
  const _bind$2 = [];
  const el = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _p$2 = "element";
  _M0MPB3Map3setGsRPC14json4JsonE(el, "type", new _M0DTPC14json4Json6String(_p$2));
  _M0MPB3Map3setGsRPC14json4JsonE(el, "tagName", new _M0DTPC14json4Json6String(_M0FP37xmatrix8web__mbt17memory__selection30cs__inline__comment__slot__tag));
  _M0MPB3Map3setGsRPC14json4JsonE(el, "properties", new _M0DTPC14json4Json6Object(props));
  const _p$3 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  _M0MPB3Map3setGsRPC14json4JsonE(el, "children", new _M0DTPC14json4Json5Array(_p$3));
  return el;
}
function _M0FP37xmatrix8web__mbt17memory__selection23cs__parse__split__plans(json_str) {
  const _bind = [];
  const out = _M0MPB3Map3MapGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(new _M0TPB9ArrayViewGUiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(json_str);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _m = _Object._0;
      let _tmp = _m.head;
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
          const _p$7 = _M0FP37xmatrix8web__mbt17memory__selection22cs__parse__int__simple(_p$4);
          if (_p$5.$tag === 6) {
            const _p$8 = _p$5;
            const _p$9 = _p$8._0;
            const _p$10 = [];
            const _p$11 = _M0MPB3Map3MapGiRPB5ArrayGsEE(new _M0TPB9ArrayViewGUiRPB5ArrayGsEEE(_p$10, 0, 0), undefined);
            const _p$12 = new _M0TPB5ArrayGiE([], 0);
            const _p$13 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(_p$9, "splitBuckets");
            if (_p$13 === undefined) {
            } else {
              const _p$14 = _p$13;
              const _p$15 = _p$14;
              let _tmp$2 = _p$15.head;
              while (true) {
                const _p$16 = _tmp$2;
                if (_p$16 === undefined) {
                  break;
                } else {
                  const _p$17 = _p$16;
                  const _p$18 = _p$17;
                  const _p$19 = _p$18.key;
                  const _p$20 = _p$18.value;
                  const _p$21 = _p$18.next;
                  const _p$22 = _M0FP37xmatrix8web__mbt17memory__selection22cs__parse__int__simple(_p$19);
                  if (_p$20.$tag === 5) {
                    const _p$23 = _p$20;
                    const _p$24 = _p$23._0;
                    const _p$25 = new _M0TPB5ArrayGsE([], 0);
                    let _tmp$3 = 0;
                    while (true) {
                      const _p$26 = _tmp$3;
                      if (_p$26 < _p$24.len) {
                        if (_p$26 < 0 || _p$26 >= _p$24.len) {
                          $panic();
                        }
                        const _p$27 = _p$24.buf[_p$26];
                        if (_p$27.$tag === 4) {
                          const _p$28 = _p$27;
                          const _p$29 = _p$28._0;
                          _M0MPC15array5Array4pushGUiiEE(_p$25, _p$29);
                        }
                        _tmp$3 = _p$26 + 1 | 0;
                        continue;
                      } else {
                        break;
                      }
                    }
                    _M0MPB3Map3setGiRPB5ArrayGsEE(_p$11, _p$22, _p$25);
                    _M0MPC15array5Array4pushGiE(_p$12, _p$22);
                  }
                  _tmp$2 = _p$21;
                  continue;
                }
              }
            }
            _M0MPC15array5Array4sortGiE(_p$12);
            const _p$14 = new _M0TPB5ArrayGsE([], 0);
            const _p$15 = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(_p$9, "afterIds");
            if (_p$15 === undefined) {
            } else {
              const _p$16 = _p$15;
              const _p$17 = _p$16;
              let _tmp$2 = 0;
              while (true) {
                const _p$18 = _tmp$2;
                if (_p$18 < _p$17.len) {
                  if (_p$18 < 0 || _p$18 >= _p$17.len) {
                    $panic();
                  }
                  const _p$19 = _p$17.buf[_p$18];
                  if (_p$19.$tag === 4) {
                    const _p$20 = _p$19;
                    const _p$21 = _p$20._0;
                    _M0MPC15array5Array4pushGUiiEE(_p$14, _p$21);
                  }
                  _tmp$2 = _p$18 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            }
            _M0MPB3Map3setGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(out, _p$7, new _M0TP37xmatrix8web__mbt17memory__selection15CsHostSplitPlan(_p$11, _p$12, _p$14));
          }
          _tmp = _p$6;
          continue;
        }
      }
    }
  }
  return out;
}
function _M0FP37xmatrix8web__mbt17memory__selection28cs__emit__block__with__slots(block_node, fresh, host_idx, split_plans, split_group_seq, target, table_col_span) {
  if (fresh.len === 0) {
    _M0MPC15array5Array4pushGUiiEE(target, new _M0DTPC14json4Json6Object(block_node));
    return undefined;
  }
  const tag = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(block_node, "tagName"), "");
  let row_col_span;
  if (tag === "tr") {
    const rc = table_col_span > 0 ? table_col_span : _M0FP37xmatrix8web__mbt17memory__selection23cs__count__row__columns(block_node);
    row_col_span = rc > 1 ? rc : 1;
  } else {
    row_col_span = 0;
  }
  const _p = "p";
  if (!(tag === _p)) {
    _M0MPC15array5Array4pushGUiiEE(target, new _M0DTPC14json4Json6Object(block_node));
    const _p$2 = _M0FP37xmatrix8web__mbt17memory__selection29cs__make__comment__slot__node(fresh, row_col_span);
    _M0MPC15array5Array4pushGUiiEE(target, new _M0DTPC14json4Json6Object(_p$2));
    return undefined;
  }
  let plan;
  _L: {
    _L$2: {
      const _bind = _M0MPB3Map3getGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(split_plans, host_idx);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _p$2 = _Some;
        if (_p$2.sorted_offsets.len > 0) {
          plan = _p$2;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    _M0MPC15array5Array4pushGUiiEE(target, new _M0DTPC14json4Json6Object(block_node));
    const _p$2 = _M0FP37xmatrix8web__mbt17memory__selection29cs__make__comment__slot__node(fresh, 0);
    _M0MPC15array5Array4pushGUiiEE(target, new _M0DTPC14json4Json6Object(_p$2));
    return undefined;
  }
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(block_node, "children");
  let ch;
  if (_bind === undefined) {
    _M0MPC15array5Array4pushGUiiEE(target, new _M0DTPC14json4Json6Object(block_node));
    const _p$2 = _M0FP37xmatrix8web__mbt17memory__selection29cs__make__comment__slot__node(fresh, 0);
    _M0MPC15array5Array4pushGUiiEE(target, new _M0DTPC14json4Json6Object(_p$2));
    return undefined;
  } else {
    const _Some = _bind;
    ch = _Some;
  }
  if (0 >= split_group_seq.len) {
    $panic();
  }
  const group_id = `g${_M0MPC13int3Int18to__string_2einner(split_group_seq.buf[0], 10)}`;
  if (0 >= split_group_seq.len) {
    $panic();
  }
  const _bind$2 = split_group_seq.buf[0] + 1 | 0;
  if (0 >= split_group_seq.len) {
    $panic();
  }
  split_group_seq.buf[0] = _bind$2;
  const segments = _M0FP37xmatrix8web__mbt17memory__selection35cs__split__hast__nodes__at__offsets(ch, plan.sorted_offsets);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < segments.len) {
      if (i < 0 || i >= segments.len) {
        $panic();
      }
      if (segments.buf[i].len > 0) {
        if (i < 0 || i >= segments.len) {
          $panic();
        }
        const part = _M0FP37xmatrix8web__mbt17memory__selection34cs__clone__shallow__with__children(block_node, segments.buf[i]);
        const _bind$3 = [];
        const props = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        const _bind$4 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__object(part, "properties");
        if (_bind$4 === undefined) {
        } else {
          const _Some = _bind$4;
          const _pm = _Some;
          let _tmp$2 = _pm.head;
          while (true) {
            const _p$2 = _tmp$2;
            if (_p$2 === undefined) {
              break;
            } else {
              const _p$3 = _p$2;
              const _p$4 = _p$3;
              const _p$5 = _p$4.key;
              const _p$6 = _p$4.value;
              const _p$7 = _p$4.next;
              _M0MPB3Map3setGsRPC14json4JsonE(props, _p$5, _p$6);
              _tmp$2 = _p$7;
              continue;
            }
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(props, "dataCommentSplitGroup", new _M0DTPC14json4Json6String(group_id));
        const _p$2 = i === 0 ? "first" : "cont";
        _M0MPB3Map3setGsRPC14json4JsonE(props, "dataCommentSplitPart", new _M0DTPC14json4Json6String(_p$2));
        _M0MPB3Map3setGsRPC14json4JsonE(part, "properties", new _M0DTPC14json4Json6Object(props));
        _M0MPC15array5Array4pushGUiiEE(target, new _M0DTPC14json4Json6Object(part));
      }
      if (i < plan.sorted_offsets.len) {
        const _tmp$2 = plan.split_buckets;
        const _bind$3 = plan.sorted_offsets;
        if (i < 0 || i >= _bind$3.len) {
          $panic();
        }
        const _p$2 = _M0MPB3Map3getGiRPB5ArrayGsEE(_tmp$2, _bind$3.buf[i]);
        let ids;
        if (_p$2 === undefined) {
          ids = $panic();
        } else {
          const _p$3 = _p$2;
          ids = _p$3;
        }
        const _p$3 = _M0FP37xmatrix8web__mbt17memory__selection29cs__make__comment__slot__node(ids, 0);
        _M0MPC15array5Array4pushGUiiEE(target, new _M0DTPC14json4Json6Object(_p$3));
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (plan.after_ids.len > 0) {
    const _p$2 = _M0FP37xmatrix8web__mbt17memory__selection29cs__make__comment__slot__node(plan.after_ids, 0);
    _M0MPC15array5Array4pushGUiiEE(target, new _M0DTPC14json4Json6Object(_p$2));
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection32cs__emit__tight__li__with__slots(inline_nodes, fresh, host_idx, split_plans, target) {
  if (fresh.len === 0) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < inline_nodes.len) {
        if (i < 0 || i >= inline_nodes.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGUiiEE(target, inline_nodes.buf[i]);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return undefined;
  }
  let plan;
  _L: {
    _L$2: {
      const _bind = _M0MPB3Map3getGiRP37xmatrix8web__mbt17memory__selection15CsHostSplitPlanE(split_plans, host_idx);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _p = _Some;
        if (_p.sorted_offsets.len > 0 && inline_nodes.len > 0) {
          plan = _p;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < inline_nodes.len) {
        if (i < 0 || i >= inline_nodes.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGUiiEE(target, inline_nodes.buf[i]);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _p = _M0FP37xmatrix8web__mbt17memory__selection29cs__make__comment__slot__node(fresh, 0);
    _M0MPC15array5Array4pushGUiiEE(target, new _M0DTPC14json4Json6Object(_p));
    return undefined;
  }
  const segments = _M0FP37xmatrix8web__mbt17memory__selection35cs__split__hast__nodes__at__offsets(inline_nodes, plan.sorted_offsets);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < segments.len) {
      let _tmp$2 = 0;
      while (true) {
        const k = _tmp$2;
        if (i < 0 || i >= segments.len) {
          $panic();
        }
        if (k < segments.buf[i].len) {
          if (i < 0 || i >= segments.len) {
            $panic();
          }
          const _bind = segments.buf[i];
          if (k < 0 || k >= _bind.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGUiiEE(target, _bind.buf[k]);
          _tmp$2 = k + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (i < plan.sorted_offsets.len) {
        const _tmp$3 = plan.split_buckets;
        const _bind = plan.sorted_offsets;
        if (i < 0 || i >= _bind.len) {
          $panic();
        }
        const _p = _M0MPB3Map3getGiRPB5ArrayGsEE(_tmp$3, _bind.buf[i]);
        let ids;
        if (_p === undefined) {
          ids = $panic();
        } else {
          const _p$2 = _p;
          ids = _p$2;
        }
        const _p$2 = _M0FP37xmatrix8web__mbt17memory__selection29cs__make__comment__slot__node(ids, 0);
        _M0MPC15array5Array4pushGUiiEE(target, new _M0DTPC14json4Json6Object(_p$2));
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (plan.after_ids.len > 0) {
    const _p = _M0FP37xmatrix8web__mbt17memory__selection29cs__make__comment__slot__node(plan.after_ids, 0);
    _M0MPC15array5Array4pushGUiiEE(target, new _M0DTPC14json4Json6Object(_p));
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection21cs__emit__leaf__block(child, ids_by_host, split_plans, host_cursor, split_group_seq, target, table_col_span) {
  if (0 >= host_cursor.len) {
    $panic();
  }
  const h_idx = host_cursor.buf[0];
  const _bind = h_idx + 1 | 0;
  if (0 >= host_cursor.len) {
    $panic();
  }
  host_cursor.buf[0] = _bind;
  const ids = _M0MPC16option6Option10unwrap__orGsE(_M0MPB3Map3getGiRPB5ArrayGsEE(ids_by_host, h_idx), new _M0TPB5ArrayGsE([], 0));
  const ctag = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "tagName"), "");
  if (ctag === "p" && ids.len > 0) {
    const orig_json = new _M0DTPC14json4Json6Object(child);
    const _bind$2 = [];
    const copy = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    let _tmp = child.head;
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
    _M0MPB3Map3setGsRPC14json4JsonE(copy, "paragraphEnd", _M0DTPC14json4Json4Null__);
    _M0FP37xmatrix8web__mbt17memory__selection28cs__emit__block__with__slots(copy, ids, h_idx, split_plans, split_group_seq, target, table_col_span);
    if (target.len > 0) {
      const _bind$3 = target.len - 1 | 0;
      if (_bind$3 < 0 || _bind$3 >= target.len) {
        $panic();
      }
      const _bind$4 = target.buf[_bind$3];
      if (_bind$4.$tag === 6) {
        const _Object = _bind$4;
        const _last_m = _Object._0;
        _M0MPB3Map3setGsRPC14json4JsonE(_last_m, "paragraphEnd", orig_json);
        return;
      } else {
        return;
      }
    } else {
      return;
    }
  } else {
    _M0FP37xmatrix8web__mbt17memory__selection28cs__emit__block__with__slots(child, ids, h_idx, split_plans, split_group_seq, target, table_col_span);
    return;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection20cs__emit__slots__recN5flushS6168(_env) {
  const own_seen = _env._6;
  const own_ids = _env._5;
  const next_children = _env._4;
  const ids_by_host = _env._3;
  const own_buf = _env._2;
  const host_cursor = _env._1;
  const split_plans = _env._0;
  if (own_buf.val.len === 0) {
    return undefined;
  }
  let has_vis = own_ids.val.len > 0;
  if (!has_vis) {
    let _tmp = 0;
    while (true) {
      const k = _tmp;
      if (k < own_buf.val.len) {
        const _bind = own_buf.val;
        if (k < 0 || k >= _bind.len) {
          $panic();
        }
        const _bind$2 = _bind.buf[k];
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          const _m = _Object._0;
          if (_M0FP37xmatrix8web__mbt17memory__selection31cs__is__non__whitespace__inline(_m)) {
            has_vis = true;
            break;
          }
        }
        _tmp = k + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  if (has_vis) {
    if (0 >= host_cursor.len) {
      $panic();
    }
    const h_idx = host_cursor.buf[0];
    const _bind = h_idx + 1 | 0;
    if (0 >= host_cursor.len) {
      $panic();
    }
    host_cursor.buf[0] = _bind;
    const ids = _M0MPC16option6Option10unwrap__orGsE(_M0MPB3Map3getGiRPB5ArrayGsEE(ids_by_host, h_idx), new _M0TPB5ArrayGsE([], 0));
    _M0FP37xmatrix8web__mbt17memory__selection32cs__emit__tight__li__with__slots(own_buf.val, ids, h_idx, split_plans, next_children);
  } else {
    let _tmp = 0;
    while (true) {
      const k = _tmp;
      if (k < own_buf.val.len) {
        const _bind = own_buf.val;
        if (k < 0 || k >= _bind.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGUiiEE(next_children, _bind.buf[k]);
        _tmp = k + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  own_ids.val = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  own_seen.val = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  own_buf.val = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
}
function _M0FP37xmatrix8web__mbt17memory__selection20cs__emit__slots__rec(node, ids_by_host, split_plans, host_cursor, split_group_seq, enclosing_table_col_span) {
  let children;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(node, "children");
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _arr = _Some;
        if (_arr.len > 0) {
          children = _arr;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return undefined;
  }
  const ntype = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "type"), "");
  const ntag = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(node, "tagName"), "");
  const next_col_span = ntype === "element" && ntag === "table" ? _M0FP37xmatrix8web__mbt17memory__selection25cs__count__table__columns(node) : enclosing_table_col_span;
  const next_children = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  if (ntype === "element" && ntag === "li") {
    const own_ids = new _M0TPB8MutLocalGRPB5ArrayGsEE(new _M0TPB5ArrayGsE([], 0));
    const _bind = [];
    const own_seen = new _M0TPB8MutLocalGRPB3MapGsbEE(_M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined));
    const own_buf = new _M0TPB8MutLocalGRPB5ArrayGRPC14json4JsonEE(new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    const _env = { _0: split_plans, _1: host_cursor, _2: own_buf, _3: ids_by_host, _4: next_children, _5: own_ids, _6: own_seen };
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < children.len) {
        _L$2: {
          if (i < 0 || i >= children.len) {
            $panic();
          }
          const _bind$2 = children.buf[i];
          let child;
          if (_bind$2.$tag === 6) {
            const _Object = _bind$2;
            child = _Object._0;
          } else {
            const _tmp$2 = own_buf.val;
            if (i < 0 || i >= children.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGUiiEE(_tmp$2, children.buf[i]);
            break _L$2;
          }
          const ctype = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "type"), "");
          const ctag = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "tagName"), "");
          if (ctype === "element" && _M0FP37xmatrix8web__mbt17memory__selection28cs__is__leaf__comment__block(ctag)) {
            _M0FP37xmatrix8web__mbt17memory__selection20cs__emit__slots__recN5flushS6168(_env);
            _M0FP37xmatrix8web__mbt17memory__selection21cs__emit__leaf__block(child, ids_by_host, split_plans, host_cursor, split_group_seq, next_children, next_col_span);
            break _L$2;
          }
          if (ctype === "element" && _M0FP37xmatrix8web__mbt17memory__selection33cs__is__container__comment__block(ctag)) {
            _M0FP37xmatrix8web__mbt17memory__selection20cs__emit__slots__recN5flushS6168(_env);
            _M0FP37xmatrix8web__mbt17memory__selection20cs__emit__slots__rec(child, ids_by_host, split_plans, host_cursor, split_group_seq, next_col_span);
            _M0MPC15array5Array4pushGUiiEE(next_children, new _M0DTPC14json4Json6Object(child));
            break _L$2;
          }
          if (ctype === "element" && ctag === "table") {
            _M0FP37xmatrix8web__mbt17memory__selection20cs__emit__slots__recN5flushS6168(_env);
            _M0FP37xmatrix8web__mbt17memory__selection20cs__emit__slots__rec(child, ids_by_host, split_plans, host_cursor, split_group_seq, 0);
            _M0MPC15array5Array4pushGUiiEE(next_children, new _M0DTPC14json4Json6Object(child));
            break _L$2;
          }
          _M0FP37xmatrix8web__mbt17memory__selection25cs__collect__comment__ids(child, own_ids.val, own_seen.val, true);
          const _tmp$2 = own_buf.val;
          if (i < 0 || i >= children.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGUiiEE(_tmp$2, children.buf[i]);
          break _L$2;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0FP37xmatrix8web__mbt17memory__selection20cs__emit__slots__recN5flushS6168(_env);
    _M0MPB3Map3setGsRPC14json4JsonE(node, "children", new _M0DTPC14json4Json5Array(next_children));
    return undefined;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < children.len) {
      _L$2: {
        if (i < 0 || i >= children.len) {
          $panic();
        }
        const _bind = children.buf[i];
        let child;
        if (_bind.$tag === 6) {
          const _Object = _bind;
          child = _Object._0;
        } else {
          _M0MPC15array5Array4pushGUiiEE(next_children, _bind);
          break _L$2;
        }
        const ctype = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "type"), "");
        const ctag = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix8web__mbt17memory__selection17json__get__string(child, "tagName"), "");
        if (ctype === "element" && _M0FP37xmatrix8web__mbt17memory__selection28cs__is__leaf__comment__block(ctag)) {
          _M0FP37xmatrix8web__mbt17memory__selection21cs__emit__leaf__block(child, ids_by_host, split_plans, host_cursor, split_group_seq, next_children, next_col_span);
          break _L$2;
        }
        _M0FP37xmatrix8web__mbt17memory__selection20cs__emit__slots__rec(child, ids_by_host, split_plans, host_cursor, split_group_seq, next_col_span);
        _M0MPC15array5Array4pushGUiiEE(next_children, new _M0DTPC14json4Json6Object(child));
        break _L$2;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(node, "children", new _M0DTPC14json4Json5Array(next_children));
}
function _M0FP37xmatrix8web__mbt17memory__selection38cs__emit__inline__comment__slots__json(tree_json, ids_by_host_json, unowned_ids_json, split_plans_json) {
  let root;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(tree_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          root = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return tree_json;
  }
  const ids_by_host = _M0FP37xmatrix8web__mbt17memory__selection24cs__parse__ids__by__host(ids_by_host_json);
  const split_plans = _M0FP37xmatrix8web__mbt17memory__selection23cs__parse__split__plans(split_plans_json);
  const host_cursor = new _M0TPB5ArrayGiE([0], 1);
  const split_group_seq = new _M0TPB5ArrayGiE([0], 1);
  _M0FP37xmatrix8web__mbt17memory__selection20cs__emit__slots__rec(root, ids_by_host, split_plans, host_cursor, split_group_seq, 0);
  const unowned = new _M0TPB5ArrayGsE([], 0);
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(unowned_ids_json);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind$2 = _arr.buf[i];
          if (_bind$2.$tag === 4) {
            const _String = _bind$2;
            const _s = _String._0;
            _M0MPC15array5Array4pushGUiiEE(unowned, _s);
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  if (unowned.len > 0) {
    const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection16json__get__array(root, "children");
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _children = _Some;
      const next = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _children.len) {
          if (i < 0 || i >= _children.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGUiiEE(next, _children.buf[i]);
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _p = _M0FP37xmatrix8web__mbt17memory__selection29cs__make__comment__slot__node(unowned, 0);
      _M0MPC15array5Array4pushGUiiEE(next, new _M0DTPC14json4Json6Object(_p));
      _M0MPB3Map3setGsRPC14json4JsonE(root, "children", new _M0DTPC14json4Json5Array(next));
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(root), false, 0, undefined);
}
function _M0FP37xmatrix8web__mbt17memory__selection28alc__is__auto__launch__field(field) {
  return field === "repo" || (field === "pwd" || (field === "machine" || (field === "model" || (field === "effort" || (field === "harness" || (field === "launch" || (field === "parameters" || (field === "goal" || field === "reuse"))))))));
}
function _M0FP37xmatrix8web__mbt17memory__selection26alc__is__non__param__field(field) {
  if (_M0FP37xmatrix8web__mbt17memory__selection28alc__is__auto__launch__field(field)) {
    const _p = "parameters";
    return !(field === _p);
  } else {
    return false;
  }
}
function _M0FP37xmatrix8web__mbt17memory__selection23alc__is__word__char__cu(cu) {
  return cu < 128 ? _M0FP37xmatrix8web__mbt17memory__selection20is__ascii__alnum__cu(cu) : !_M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu) && (cu !== 12289 && (cu !== 12290 && (cu !== 65292 && (cu !== 65306 && (cu !== 65307 && (cu !== 65281 && (cu !== 65311 && (cu !== 65288 && (cu !== 65289 && (cu !== 65312 && cu !== 183))))))))));
}
function _M0FP37xmatrix8web__mbt17memory__selection31alc__is__field__ident__rest__cu(cu) {
  return _M0FP37xmatrix8web__mbt17memory__selection20is__ascii__alnum__cu(cu) || (cu === 95 || (cu === 46 || cu === 45));
}
function _M0FP37xmatrix8web__mbt17memory__selection34alc__is__mention__open__before__cu(cu) {
  return _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu) || (cu === 40 || (cu === 91 || (cu === 123 || (cu === 44 || (cu === 59 || (cu === 58 || (cu === 34 || (cu === 39 || cu === 96))))))));
}
function _M0FP37xmatrix8web__mbt17memory__selection36alc__has__leading__horizontal__space(text) {
  return text.length > 0 && _M0FP37xmatrix8web__mbt17memory__selection25is__horizontal__space__cu(0 >>> 0 < text.length ? text.charCodeAt(0) : $oob());
}
function _M0FP37xmatrix8web__mbt17memory__selection35alc__select__summon__at__completion(body, token_start, summons) {
  const _p = summons.length;
  let order;
  if (_p <= 0) {
    order = new _M0TPB5ArrayGiE([], 0);
  } else {
    const _p$2 = _M0MPC15array5Array20unsafe__make__uninitGiE(_p);
    let _tmp = 0;
    while (true) {
      const _p$3 = _tmp;
      if (_p$3 < _p) {
        const _p$4 = _p$3;
        _p$2.buf[_p$3] = _p$4;
        _tmp = _p$3 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    order = _p$2;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < order.len) {
      if (i < 0 || i >= order.len) {
        $panic();
      }
      const key = order.buf[i];
      const key_end = (key >>> 0 < summons.length ? summons[key] : $oob()).end;
      let j = i - 1 | 0;
      while (true) {
        let _tmp$2;
        if (j >= 0) {
          const _bind = j;
          if (_bind < 0 || _bind >= order.len) {
            $panic();
          }
          const _tmp$3 = order.buf[_bind];
          _tmp$2 = (_tmp$3 >>> 0 < summons.length ? summons[_tmp$3] : $oob()).end > key_end;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          const _bind = j + 1 | 0;
          const _bind$2 = j;
          if (_bind$2 < 0 || _bind$2 >= order.len) {
            $panic();
          }
          const _bind$3 = order.buf[_bind$2];
          if (_bind < 0 || _bind >= order.len) {
            $panic();
          }
          order.buf[_bind] = _bind$3;
          j = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind = j + 1 | 0;
      if (_bind < 0 || _bind >= order.len) {
        $panic();
      }
      order.buf[_bind] = key;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = order.len - 1 | 0;
  while (true) {
    const idx = _tmp$2;
    if (idx >= 0) {
      _L: {
        if (idx < 0 || idx >= order.len) {
          $panic();
        }
        const s_idx = order.buf[idx];
        const summon = s_idx >>> 0 < summons.length ? summons[s_idx] : $oob();
        if (summon.end > token_start) {
          break _L;
        }
        if (summon.hasError) {
          return -1;
        }
        const gap_start = summon.end < 0 ? 0 : summon.end;
        const gap_end = token_start > body.length ? body.length : token_start;
        let _tmp$3 = gap_start;
        while (true) {
          const k = _tmp$3;
          if (k < gap_end) {
            if (!_M0FP37xmatrix8web__mbt17memory__selection25is__horizontal__space__cu(k >>> 0 < body.length ? body.charCodeAt(k) : $oob())) {
              return -1;
            }
            _tmp$3 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return s_idx;
      }
      _tmp$2 = idx - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix8web__mbt17memory__selection35alc__match__field__or__bare__before(before) {
  const len = before.length;
  if (len === 0) {
    return undefined;
  }
  const starts = new _M0TPB5ArrayGiE([], 0);
  let _tmp = len - 1 | 0;
  while (true) {
    const i = _tmp;
    if (i >= 0) {
      const cu = i >>> 0 < before.length ? before.charCodeAt(i) : $oob();
      if (cu === 10 || cu === 13) {
        break;
      }
      if (_M0FP37xmatrix8web__mbt17memory__selection25is__horizontal__space__cu(cu)) {
        if ((i + 1 | 0) < len) {
          _M0MPC15array5Array4pushGiE(starts, i + 1 | 0);
        }
      } else {
        if (i === 0) {
          _M0MPC15array5Array4pushGiE(starts, 0);
        }
      }
      _tmp = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = starts.len - 1 | 0;
  while (true) {
    const s_i = _tmp$2;
    if (s_i >= 0) {
      _L: {
        if (s_i < 0 || s_i >= starts.len) {
          $panic();
        }
        const st = starts.buf[s_i];
        const c0 = st >>> 0 < before.length ? before.charCodeAt(st) : $oob();
        if (!_M0FP37xmatrix8web__mbt17memory__selection21is__ascii__letter__cu(c0)) {
          break _L;
        }
        let j = st + 1 | 0;
        while (true) {
          let _tmp$3;
          if (j < len) {
            const _tmp$4 = j;
            _tmp$3 = _M0FP37xmatrix8web__mbt17memory__selection31alc__is__field__ident__rest__cu(_tmp$4 >>> 0 < before.length ? before.charCodeAt(_tmp$4) : $oob());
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
        const field = before.substring(st, j);
        if (j === len) {
          return { _0: st, _1: field, _2: false };
        }
        const _tmp$3 = j;
        if ((_tmp$3 >>> 0 < before.length ? before.charCodeAt(_tmp$3) : $oob()) === 58) {
          const v_start = j + 1 | 0;
          if (v_start === len) {
            return { _0: st, _1: field, _2: true };
          }
          if ((v_start >>> 0 < before.length ? before.charCodeAt(v_start) : $oob()) === 34) {
            let q = v_start + 1 | 0;
            let closed = false;
            while (true) {
              if (q < len) {
                const _tmp$4 = q;
                if ((_tmp$4 >>> 0 < before.length ? before.charCodeAt(_tmp$4) : $oob()) === 34) {
                  let _tmp$5;
                  if ((q + 1 | 0) < len) {
                    const _tmp$6 = q + 1 | 0;
                    _tmp$5 = (_tmp$6 >>> 0 < before.length ? before.charCodeAt(_tmp$6) : $oob()) === 34;
                  } else {
                    _tmp$5 = false;
                  }
                  if (_tmp$5) {
                    q = q + 2 | 0;
                    continue;
                  }
                  q = q + 1 | 0;
                  closed = true;
                  break;
                }
                q = q + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (q === len || !closed && q === len) {
              return { _0: st, _1: field, _2: true };
            }
          } else {
            let ok = true;
            let _tmp$4 = v_start;
            while (true) {
              const k = _tmp$4;
              if (k < len) {
                if (_M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(k >>> 0 < before.length ? before.charCodeAt(k) : $oob())) {
                  ok = false;
                  break;
                }
                _tmp$4 = k + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (ok) {
              return { _0: st, _1: field, _2: true };
            }
          }
        }
        break _L;
      }
      _tmp$2 = s_i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (starts.len > 0) {
    if (0 >= starts.len) {
      $panic();
    }
    const st = starts.buf[0];
    let ok = true;
    let _tmp$3 = st;
    while (true) {
      const k = _tmp$3;
      if (k < len) {
        const cu = k >>> 0 < before.length ? before.charCodeAt(k) : $oob();
        if (_M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu) || (cu === 64 || (cu === 65312 || (cu === 58 || cu === 34)))) {
          ok = false;
          break;
        }
        _tmp$3 = k + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (ok) {
      return { _0: st, _1: before.substring(st, len), _2: false };
    }
  }
  return undefined;
}
function _M0FP37xmatrix8web__mbt17memory__selection36alc__match__launch__field__candidate(body, cursor) {
  if (cursor < 0) {
    return undefined;
  }
  const clamped = cursor > body.length ? body.length : cursor;
  const before = body.substring(0, clamped);
  const _bind = _M0FP37xmatrix8web__mbt17memory__selection35alc__match__field__or__bare__before(before);
  let _bind$2;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    _bind$2 = _Some;
  }
  const _start = _bind$2._0;
  const _field = _bind$2._1;
  const _has_colon = _bind$2._2;
  let _tmp;
  if (_has_colon) {
    let _tmp$2;
    if (!_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(_field, "param.", 0)) {
      let _tmp$3;
      const _p = "param";
      if (!(_field === _p)) {
        let _tmp$4;
        const _p$2 = "fast";
        if (!(_field === _p$2)) {
          _tmp$4 = !_M0FP37xmatrix8web__mbt17memory__selection26alc__is__non__param__field(_field);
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
    return undefined;
  }
  let token_end = clamped;
  let quoted = false;
  let idx = _start;
  while (true) {
    if (idx < body.length) {
      const _tmp$2 = idx;
      const cu = _tmp$2 >>> 0 < body.length ? body.charCodeAt(_tmp$2) : $oob();
      if (cu === 34) {
        let _tmp$3;
        if (quoted) {
          let _tmp$4;
          if ((idx + 1 | 0) < body.length) {
            const _tmp$5 = idx + 1 | 0;
            _tmp$4 = (_tmp$5 >>> 0 < body.length ? body.charCodeAt(_tmp$5) : $oob()) === 34;
          } else {
            _tmp$4 = false;
          }
          _tmp$3 = _tmp$4;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          idx = idx + 2 | 0;
          continue;
        }
        quoted = !quoted;
      }
      if (!quoted && _M0FP37xmatrix8web__mbt17memory__selection14is__js__ws__cu(cu)) {
        token_end = clamped > idx ? clamped : idx;
        break;
      }
      token_end = idx + 1 | 0;
      idx = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt17memory__selection20MbtActiveLaunchField(_start, clamped, token_end, before.substring(_start, clamped));
}
function _M0FP37xmatrix8web__mbt17memory__selection26alc__launch__field__prefix(word) {
  if (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(word, ":")) {
    return true;
  }
  const typed = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(word);
  if (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(typed, "param.", 0) || (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at("param", typed, 0) || _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at("fast", typed, 0))) {
    return true;
  }
  const fields = ["repo", "pwd", "machine", "model", "effort", "harness", "launch", "goal", "reuse"];
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < fields.length) {
      if (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(i >>> 0 < fields.length ? fields[i] : $oob(), typed, 0)) {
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
function _M0FP37xmatrix8web__mbt17memory__selection39alc__matches__value__at__word__boundary(value, typed) {
  if (typed.length === 0) {
    return false;
  }
  if (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(value, typed, 0)) {
    return true;
  }
  let _tmp = 1;
  while (true) {
    const idx = _tmp;
    if (idx < value.length) {
      const _tmp$2 = idx - 1 | 0;
      const prev_cu = _tmp$2 >>> 0 < value.length ? value.charCodeAt(_tmp$2) : $oob();
      const cur_cu = idx >>> 0 < value.length ? value.charCodeAt(idx) : $oob();
      if (!_M0FP37xmatrix8web__mbt17memory__selection23alc__is__word__char__cu(prev_cu) && (_M0FP37xmatrix8web__mbt17memory__selection23alc__is__word__char__cu(cur_cu) && _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(value, typed, idx))) {
        return true;
      }
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix8web__mbt17memory__selection23alc__strip__leading__at(name) {
  if (name.length > 0) {
    const cu = 0 >>> 0 < name.length ? name.charCodeAt(0) : $oob();
    if (cu === 64 || cu === 65312) {
      return name.substring(1, name.length);
    }
  }
  return name;
}
function _M0FP37xmatrix8web__mbt17memory__selection27alc__launch__value__matches(cand, typed) {
  const name = _M0FP37xmatrix8web__mbt17memory__selection23alc__strip__leading__at(cand.name);
  const sep = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(name, ":", 0);
  const val = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(sep >= 0 ? name.substring(sep + 1 | 0, name.length) : name);
  return _M0FP37xmatrix8web__mbt17memory__selection39alc__matches__value__at__word__boundary(val, typed);
}
function _M0FP37xmatrix8web__mbt17memory__selection32alc__launch__field__key__matches(cand, typed) {
  if (cand.launchField.length === 0) {
    return false;
  }
  const _p = cand.launchField;
  const _p$2 = "parameters";
  if (!(_p === _p$2)) {
    return _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(cand.launchField, typed, 0);
  }
  const colon = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(cand.name, ":", 0);
  const key = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(colon >= 0 ? cand.name.substring(0, colon) : cand.name);
  const param_id = _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(key, "param.", 0) ? key.substring(6, key.length) : key;
  return _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(key, typed, 0) || _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(param_id, typed, 0);
}
function _M0FP37xmatrix8web__mbt17memory__selection26alc__unquote__query__value(raw) {
  let s = raw;
  let _tmp;
  if (s.length > 0) {
    const _tmp$2 = s;
    _tmp = (0 >>> 0 < _tmp$2.length ? _tmp$2.charCodeAt(0) : $oob()) === 34;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    s = s.substring(1, s.length);
  }
  let _tmp$2;
  if (s.length > 0) {
    const _tmp$3 = s;
    const _tmp$4 = s.length - 1 | 0;
    _tmp$2 = (_tmp$4 >>> 0 < _tmp$3.length ? _tmp$3.charCodeAt(_tmp$4) : $oob()) === 34;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    s = s.substring(0, s.length - 1 | 0);
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < s.length) {
      let _tmp$3;
      const _tmp$4 = s;
      const _tmp$5 = i;
      if ((_tmp$5 >>> 0 < _tmp$4.length ? _tmp$4.charCodeAt(_tmp$5) : $oob()) === 34) {
        let _tmp$6;
        if ((i + 1 | 0) < s.length) {
          const _tmp$7 = s;
          const _tmp$8 = i + 1 | 0;
          _tmp$6 = (_tmp$8 >>> 0 < _tmp$7.length ? _tmp$7.charCodeAt(_tmp$8) : $oob()) === 34;
        } else {
          _tmp$6 = false;
        }
        _tmp$3 = _tmp$6;
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
        i = i + 2 | 0;
      } else {
        const _p = s.substring(i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(buf.val);
}
function _M0FP37xmatrix8web__mbt17memory__selection39alc__filter__launch__candidate__indices(candidates, query) {
  const sep = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(query, ":", 0);
  const out = new _M0TPB5ArrayGiE([], 0);
  if (sep >= 0) {
    const field = query.substring(0, sep);
    const raw_val = query.substring(sep + 1 | 0, query.length);
    if (_M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(field, "param.", 0) || field === "fast") {
      const id = field === "fast" ? "fast" : field.substring(6, field.length);
      const value = _M0FP37xmatrix8web__mbt17memory__selection26alc__unquote__query__value(raw_val);
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < candidates.length) {
          _L: {
            const pjson = (i >>> 0 < candidates.length ? candidates[i] : $oob()).paramValuesJson;
            if (pjson.length === 0) {
              break _L;
            }
            const _bind = _M0FP37xmatrix8web__mbt17memory__selection17parse__json__safe(pjson);
            if (_bind === undefined) {
            } else {
              const _Some = _bind;
              const _x = _Some;
              if (_x.$tag === 6) {
                const _Object = _x;
                const _m = _Object._0;
                const _bind$2 = _M0FP37xmatrix8web__mbt17memory__selection17json__get__string(_m, id);
                if (_bind$2 === undefined) {
                } else {
                  const _Some$2 = _bind$2;
                  const _selected = _Some$2;
                  if (_M0FP37xmatrix8web__mbt17memory__selection17str__contains__ci(_selected, value)) {
                    _M0MPC15array5Array4pushGiE(out, i);
                  }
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
      return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
    }
    if (_M0FP37xmatrix8web__mbt17memory__selection28alc__is__auto__launch__field(field)) {
      const value = _M0FP37xmatrix8web__mbt17memory__selection26alc__unquote__query__value(raw_val);
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < candidates.length) {
          const c = i >>> 0 < candidates.length ? candidates[i] : $oob();
          if (c.launchField === field && (c.hasTagValue && _M0FP37xmatrix8web__mbt17memory__selection17str__contains__ci(`${c.tagValue} ${c.name}`, value))) {
            _M0MPC15array5Array4pushGiE(out, i);
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
    }
  }
  const lower_q = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(query);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < candidates.length) {
      const c = i >>> 0 < candidates.length ? candidates[i] : $oob();
      if (_M0FP37xmatrix8web__mbt17memory__selection17str__contains__ci(`${c.name} ${c.description}`, lower_q)) {
        _M0MPC15array5Array4pushGiE(out, i);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt17memory__selection38alc__launch__field__candidate__indices(candidates, query) {
  if (query.length === 0 || _M0FP37xmatrix8web__mbt17memory__selection13str__contains(query, ":")) {
    return _M0FP37xmatrix8web__mbt17memory__selection39alc__filter__launch__candidate__indices(candidates, query);
  }
  const typed = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(query);
  const is_prefix = _M0FP37xmatrix8web__mbt17memory__selection26alc__launch__field__prefix(query);
  const by_primary = new _M0TPB5ArrayGiE([], 0);
  const by_param = new _M0TPB5ArrayGiE([], 0);
  const by_value = new _M0TPB5ArrayGiE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < candidates.length) {
      const c = i >>> 0 < candidates.length ? candidates[i] : $oob();
      let _tmp$2;
      if (is_prefix) {
        let _tmp$3;
        if (c.launchField.length > 0) {
          let _tmp$4;
          const _p = c.launchField;
          const _p$2 = "parameters";
          if (!(_p === _p$2)) {
            _tmp$4 = _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(c.launchField, typed, 0);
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
      if (_tmp$2) {
        _M0MPC15array5Array4pushGiE(by_primary, i);
      }
      if (c.launchField === "parameters" && _M0FP37xmatrix8web__mbt17memory__selection32alc__launch__field__key__matches(c, typed)) {
        _M0MPC15array5Array4pushGiE(by_param, i);
      }
      let _tmp$3;
      const _p = c.id;
      const _p$2 = "launch:auto";
      if (!(_p === _p$2)) {
        _tmp$3 = _M0FP37xmatrix8web__mbt17memory__selection27alc__launch__value__matches(c, typed);
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        _M0MPC15array5Array4pushGiE(by_value, i);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind = [];
  const seen = _M0MPB3Map3MapGibE(new _M0TPB9ArrayViewGUibEE(_bind, 0, 0), undefined);
  const ordered = new _M0TPB5ArrayGiE([], 0);
  const groups = [by_primary, by_param, by_value];
  let _tmp$2 = 0;
  while (true) {
    const g = _tmp$2;
    if (g < groups.length) {
      const grp = g >>> 0 < groups.length ? groups[g] : $oob();
      let _tmp$3 = 0;
      while (true) {
        const k = _tmp$3;
        if (k < grp.len) {
          if (k < 0 || k >= grp.len) {
            $panic();
          }
          const idx = grp.buf[k];
          if (_M0IP016_24default__implPB2Eq10not__equalGObE(_M0MPB3Map3getGibE(seen, idx), _M0FP37xmatrix8web__mbt17memory__selection38alc__launch__field__candidate__indicesN6constrS6386)) {
            _M0MPB3Map3setGibE(seen, idx, true);
            _M0MPC15array5Array4pushGiE(ordered, idx);
          }
          _tmp$3 = k + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp$2 = g + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(ordered.buf, 0, ordered.len));
}
function _M0FP37xmatrix8web__mbt17memory__selection31alc__interleave__field__indices(keys) {
  const group_order = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const groups = _M0MPB3Map3MapGsRPB5ArrayGiEE(new _M0TPB9ArrayViewGUsRPB5ArrayGiEEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < keys.length) {
      const key = i >>> 0 < keys.length ? keys[i] : $oob();
      const _bind$2 = _M0MPB3Map3getGsRPB5ArrayGiEE(groups, key);
      if (_bind$2 === undefined) {
        _M0MPC15array5Array4pushGUiiEE(group_order, key);
        _M0MPB3Map3setGsRPB5ArrayGiEE(groups, key, new _M0TPB5ArrayGiE([i], 1));
      } else {
        const _Some = _bind$2;
        const _arr = _Some;
        _M0MPC15array5Array4pushGiE(_arr, i);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(group_order.len);
  const _p$2 = group_order.len;
  const _p$3 = group_order.buf;
  let _tmp$2 = 0;
  while (true) {
    const _p$4 = _tmp$2;
    if (_p$4 < _p$2) {
      const _p$5 = _p$3[_p$4];
      const _p$6 = _M0MPB3Map3getGsRPB5ArrayGiEE(groups, _p$5);
      let _p$7;
      if (_p$6 === undefined) {
        _p$7 = $panic();
      } else {
        const _p$8 = _p$6;
        _p$7 = _p$8;
      }
      _p.buf[_p$4] = _p$7;
      _tmp$2 = _p$4 + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const lists = _p;
  const result = new _M0TPB5ArrayGiE([], 0);
  let round = 0;
  while (true) {
    if (result.len < keys.length) {
      let _tmp$3 = 0;
      while (true) {
        const i = _tmp$3;
        if (i < lists.len) {
          const _tmp$4 = round;
          if (i < 0 || i >= lists.len) {
            $panic();
          }
          if (_tmp$4 < lists.buf[i].len) {
            if (i < 0 || i >= lists.len) {
              $panic();
            }
            const _bind$2 = lists.buf[i];
            const _bind$3 = round;
            if (_bind$3 < 0 || _bind$3 >= _bind$2.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGiE(result, _bind$2.buf[_bind$3]);
          }
          _tmp$3 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      round = round + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(result.buf, 0, result.len));
}
function _M0FP37xmatrix8web__mbt17memory__selection27alc__summon__start__indices(candidates) {
  const out = new _M0TPB5ArrayGiE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < candidates.length) {
      const c = i >>> 0 < candidates.length ? candidates[i] : $oob();
      if (c.id === "launch:auto" || c.hasHarnessTag) {
        _M0MPC15array5Array4pushGiE(out, i);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt17memory__selection31alc__summon__condition__indices(candidates, query) {
  if (query.length === 0) {
    return [];
  }
  const cond_indices = new _M0TPB5ArrayGiE([], 0);
  const cond_inputs = new _M0TPB5ArrayGRP37xmatrix8web__mbt17memory__selection29MbtLaunchCandidateFilterInputE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < candidates.length) {
      const c = i >>> 0 < candidates.length ? candidates[i] : $oob();
      let _tmp$2;
      if (c.launchField.length > 0) {
        const _p = c.launchField;
        const _p$2 = "harness";
        _tmp$2 = !(_p === _p$2);
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        _M0MPC15array5Array4pushGiE(cond_indices, i);
        _M0MPC15array5Array4pushGUiiEE(cond_inputs, c);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (_M0FP37xmatrix8web__mbt17memory__selection13str__contains(query, ":")) {
    const filtered = _M0FP37xmatrix8web__mbt17memory__selection39alc__filter__launch__candidate__indices(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt17memory__selection22MbtStandbyCollaboratorE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt17memory__selection29MbtLaunchCandidateFilterInputE(cond_inputs.buf, 0, cond_inputs.len)), query);
    return _M0MPC15array10FixedArray5makeiGiE(filtered.length, (i) => {
      const _bind = i >>> 0 < filtered.length ? filtered[i] : $oob();
      if (_bind < 0 || _bind >= cond_indices.len) {
        $panic();
      }
      return cond_indices.buf[_bind];
    });
  }
  const typed = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(query);
  const out = new _M0TPB5ArrayGiE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < cond_inputs.len) {
      if (i < 0 || i >= cond_inputs.len) {
        $panic();
      }
      const c = cond_inputs.buf[i];
      const sep = _M0FP37xmatrix8web__mbt17memory__selection14str__index__of(c.name, ":", 0);
      const val = _M0FP37xmatrix8web__mbt17memory__selection16to__ascii__lower(sep >= 0 ? c.name.substring(sep + 1 | 0, c.name.length) : c.name);
      if (_M0FP37xmatrix8web__mbt17memory__selection32alc__launch__field__key__matches(c, typed) || _M0FP37xmatrix8web__mbt17memory__selection39alc__matches__value__at__word__boundary(val, typed)) {
        if (i < 0 || i >= cond_indices.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGiE(out, cond_indices.buf[i]);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt17memory__selection31alc__complete__launch__fragment(body, active_start, active_token_end, has_summon, summon_start, has_picked_harness, has_conditions, formatted_canonical) {
  const suffix = body.substring(active_token_end, body.length);
  const has_hws = _M0FP37xmatrix8web__mbt17memory__selection36alc__has__leading__horizontal__space(suffix);
  const trailing = has_hws ? "" : " ";
  const cursor_bump = has_hws ? 1 : 0;
  if (has_picked_harness) {
    const start = has_summon ? summon_start : active_start;
    let leading_space;
    let _tmp;
    if (!has_summon) {
      let _tmp$2;
      if (start > 0) {
        const _tmp$3 = start - 1 | 0;
        _tmp$2 = !_M0FP37xmatrix8web__mbt17memory__selection34alc__is__mention__open__before__cu(_tmp$3 >>> 0 < body.length ? body.charCodeAt(_tmp$3) : $oob());
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      leading_space = " ";
    } else {
      leading_space = "";
    }
    const inserted = `${leading_space}${formatted_canonical}${trailing}`;
    return new _M0TP37xmatrix8web__mbt17memory__selection23MbtLaunchCompletionEdit(`${body.substring(0, start)}${inserted}${suffix}`, (start + inserted.length | 0) + cursor_bump | 0);
  }
  const prefix = body.substring(0, active_start);
  let leading_space;
  let _tmp;
  if (!has_summon) {
    let _tmp$2;
    if (active_start > 0) {
      const _tmp$3 = active_start - 1 | 0;
      _tmp$2 = !_M0FP37xmatrix8web__mbt17memory__selection34alc__is__mention__open__before__cu(_tmp$3 >>> 0 < body.length ? body.charCodeAt(_tmp$3) : $oob());
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    leading_space = " ";
  } else {
    leading_space = "";
  }
  let fragment;
  if (!has_conditions) {
    fragment = formatted_canonical;
  } else {
    const after_auto = _M0FP37xmatrix8web__mbt17memory__selection21str__starts__with__at(formatted_canonical, "@auto ", 0) ? formatted_canonical.substring(6, formatted_canonical.length) : formatted_canonical;
    fragment = `${has_summon ? "" : "@"}${after_auto}`;
  }
  const inserted = `${leading_space}${fragment}${trailing}`;
  return new _M0TP37xmatrix8web__mbt17memory__selection23MbtLaunchCompletionEdit(`${prefix}${inserted}${suffix}`, (prefix.length + inserted.length | 0) + cursor_bump | 0);
}
function _M0FP37xmatrix8web__mbt17memory__selection32alc__is__summon__already__landed(summon_start, summon_end, pending_summons) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < pending_summons.length) {
      const cmd = i >>> 0 < pending_summons.length ? pending_summons[i] : $oob();
      if (cmd.start <= summon_start && cmd.end >= summon_end) {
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
export { _M0FP37xmatrix8web__mbt17memory__selection37stabilize__streaming__markdown__links as stabilizeStreamingMarkdownLinks, _M0FP37xmatrix8web__mbt17memory__selection27sc__normalize__slash__token as scNormalizeSlashToken, _M0FP37xmatrix8web__mbt17memory__selection32sc__find__active__slash__command as scFindActiveSlashCommand, _M0FP37xmatrix8web__mbt17memory__selection26sc__build__slash__commands as scBuildSlashCommands, _M0FP37xmatrix8web__mbt17memory__selection35sc__filter__slash__command__indices as scFilterSlashCommandIndices, _M0FP37xmatrix8web__mbt17memory__selection34sc__filter__slash__target__indices as scFilterSlashTargetIndices, _M0FP37xmatrix8web__mbt17memory__selection35sc__complete__slash__command__token as scCompleteSlashCommandToken, _M0FP37xmatrix8web__mbt17memory__selection36sc__complete__slash__command__target as scCompleteSlashCommandTarget, _M0FP37xmatrix8web__mbt17memory__selection33pdh__attachment__place__from__src as pdhAttachmentPlaceFromSrc, _M0FP37xmatrix8web__mbt17memory__selection28pdh__message__url__transform as pdhMessageUrlTransform, _M0FP37xmatrix8web__mbt17memory__selection39pdh__is__attachment__picture__row__json as pdhIsAttachmentPictureRowJson, _M0FP37xmatrix8web__mbt17memory__selection31pdh__page__json__to__hast__json as pdhPageJsonToHastJson, _M0FP37xmatrix8web__mbt17memory__selection35msm__normalize__memory__match__text as msmNormalizeMemoryMatchText, _M0FP37xmatrix8web__mbt17memory__selection34msm__split__section__prose__blocks as msmSplitSectionProseBlocks, _M0FP37xmatrix8web__mbt17memory__selection38msm__find__memory__prose__block__range as msmFindMemoryProseBlockRange, _M0FP37xmatrix8web__mbt17memory__selection32msm__resolve__diff__focus__texts as msmResolveDiffFocusTexts, _M0FP37xmatrix8web__mbt17memory__selection28msm__prepare__section__slice as msmPrepareSectionSlice, _M0FP37xmatrix8web__mbt17memory__selection29msm__finalize__section__slice as msmFinalizeSectionSlice, _M0FP37xmatrix8web__mbt17memory__selection31msm__format__section__for__save as msmFormatSectionForSave, _M0FP37xmatrix8web__mbt17memory__selection25msm__build__save__payload as msmBuildSavePayload, _M0FP37xmatrix8web__mbt17memory__selection32msm__advance__slice__after__save as msmAdvanceSliceAfterSave, _M0FP37xmatrix8web__mbt17memory__selection21msm__reconcile__slice as msmReconcileSlice, _M0FP37xmatrix8web__mbt17memory__selection28msm__extract__edited__slices as msmExtractEditedSlices, _M0FP37xmatrix8web__mbt17memory__selection39msm__strip__redundant__leading__heading as msmStripRedundantLeadingHeading, _M0FP37xmatrix8web__mbt17memory__selection27msm__compact__preview__text as msmCompactPreviewText, _M0FP37xmatrix8web__mbt17memory__selection35mdm__compact__rich__diff__doc__json as mdmCompactRichDiffDocJson, _M0FP37xmatrix8web__mbt17memory__selection41mdm__clip__rich__diff__preview__doc__json as mdmClipRichDiffPreviewDocJson, _M0FP37xmatrix8web__mbt17memory__selection38mdm__should__fold__removed__rich__diff as mdmShouldFoldRemovedRichDiff, _M0FP37xmatrix8web__mbt17memory__selection34mdm__format__folded__text__preview as mdmFormatFoldedTextPreview, _M0FP37xmatrix8web__mbt17memory__selection37mdm__should__await__revision__summary as mdmShouldAwaitRevisionSummary, _M0FP37xmatrix8web__mbt17memory__selection26flm__earliest__message__ms as flmEarliestMessageMs, _M0FP37xmatrix8web__mbt17memory__selection32flm__resolve__owner__message__id as flmResolveOwnerMessageId, _M0FP37xmatrix8web__mbt17memory__selection20flm__assign__entries as flmAssignEntries, _M0FP37xmatrix8web__mbt17memory__selection26dss__collaborator__key__of as dssCollaboratorKeyOf, _M0FP37xmatrix8web__mbt17memory__selection26dss__parse__response__json as dssParseResponseJson, _M0FP37xmatrix8web__mbt17memory__selection29dss__summarize__registrations as dssSummarizeRegistrations, _M0FP37xmatrix8web__mbt17memory__selection36dss__build__standby__query__snapshot as dssBuildStandbyQuerySnapshot, _M0FP37xmatrix8web__mbt17memory__selection32dss__project__collaborator__hint as dssProjectCollaboratorHint, _M0FP37xmatrix8web__mbt17memory__selection26dss__resolve__panel__state as dssResolvePanelState, _M0FP37xmatrix8web__mbt17memory__selection31dss__snapshot__has__ready__slot as dssSnapshotHasReadySlot, _M0FP37xmatrix8web__mbt17memory__selection23dss__is__ready__expired as dssIsReadyExpired, _M0FP37xmatrix8web__mbt17memory__selection30dss__downgrade__expired__ready as dssDowngradeExpiredReady, _M0FP37xmatrix8web__mbt17memory__selection33dss__resolve__committed__rollback as dssResolveCommittedRollback, _M0FP37xmatrix8web__mbt17memory__selection30dss__apply__optimistic__switch as dssApplyOptimisticSwitch, _M0FP37xmatrix8web__mbt17memory__selection34dss__decode__standby__commit__json as dssDecodeStandbyCommitJson, _M0FP37xmatrix8web__mbt17memory__selection32dss__create__empty__scoped__view as dssCreateEmptyScopedView, _M0FP37xmatrix8web__mbt17memory__selection26dss__project__scoped__view as dssProjectScopedView, _M0FP37xmatrix8web__mbt17memory__selection27dsp__strip__version__prefix as dspStripVersionPrefix, _M0FP37xmatrix8web__mbt17memory__selection23dsp__poll__interval__ms as dspPollIntervalMs, _M0FP37xmatrix8web__mbt17memory__selection25dsp__infer__daemon__phase as dspInferDaemonPhase, _M0FP37xmatrix8web__mbt17memory__selection28dsp__derive__setup__progress as dspDeriveSetupProgress, _M0FP37xmatrix8web__mbt17memory__selection25cs__selection__background as csSelectionBackground, _M0FP37xmatrix8web__mbt17memory__selection26cs__comment__anchor__style as csCommentAnchorStyle, _M0FP37xmatrix8web__mbt17memory__selection34cs__extract__reading__focus__range as csExtractReadingFocusRange, _M0FP37xmatrix8web__mbt17memory__selection35cs__normalize__raw__offset__for__lf as csNormalizeRawOffsetForLf, _M0FP37xmatrix8web__mbt17memory__selection33cs__slice__hast__text__node__json as csSliceHastTextNodeJson, _M0FP37xmatrix8web__mbt17memory__selection38cs__collect__visible__hast__text__json as csCollectVisibleHastTextJson, _M0FP37xmatrix8web__mbt17memory__selection41cs__extract__runs__and__code__spans__json as csExtractRunsAndCodeSpansJson, _M0FP37xmatrix8web__mbt17memory__selection47cs__wrap__selections__and__collect__hosts__json as csWrapSelectionsAndCollectHostsJson, _M0FP37xmatrix8web__mbt17memory__selection49cs__collect__splittable__host__anchor__ends__json as csCollectSplittableHostAnchorEndsJson, _M0FP37xmatrix8web__mbt17memory__selection38cs__emit__inline__comment__slots__json as csEmitInlineCommentSlotsJson, _M0FP37xmatrix8web__mbt17memory__selection36alc__has__leading__horizontal__space as alcHasLeadingHorizontalSpace, _M0FP37xmatrix8web__mbt17memory__selection35alc__select__summon__at__completion as alcSelectSummonAtCompletion, _M0FP37xmatrix8web__mbt17memory__selection36alc__match__launch__field__candidate as alcMatchLaunchFieldCandidate, _M0FP37xmatrix8web__mbt17memory__selection26alc__launch__field__prefix as alcLaunchFieldPrefix, _M0FP37xmatrix8web__mbt17memory__selection39alc__filter__launch__candidate__indices as alcFilterLaunchCandidateIndices, _M0FP37xmatrix8web__mbt17memory__selection38alc__launch__field__candidate__indices as alcLaunchFieldCandidateIndices, _M0FP37xmatrix8web__mbt17memory__selection31alc__interleave__field__indices as alcInterleaveFieldIndices, _M0FP37xmatrix8web__mbt17memory__selection27alc__summon__start__indices as alcSummonStartIndices, _M0FP37xmatrix8web__mbt17memory__selection31alc__summon__condition__indices as alcSummonConditionIndices, _M0FP37xmatrix8web__mbt17memory__selection31alc__complete__launch__fragment as alcCompleteLaunchFragment, _M0FP37xmatrix8web__mbt17memory__selection32alc__is__summon__already__landed as alcIsSummonAlreadyLanded }
//# sourceMappingURL=memory_selection.js.map
