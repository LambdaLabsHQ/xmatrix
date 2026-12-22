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
function _M0TP37xmatrix8web__mbt9lib__core25MbtHubHopResponseDecision(param0, param1, param2) {
  this.outcome = param0;
  this.hasStatus = param1;
  this.status = param2;
}
function _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static.prototype.$tag = 0;
function _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template.prototype.$tag = 1;
function _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(param0, param1) {
  this._0 = param0;
  this._1 = param1;
}
_M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick.prototype.$tag = 2;
function _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec17TemplateAllSearch(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix8web__mbt9lib__core10TargetSpec17TemplateAllSearch.prototype.$tag = 3;
function _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec17TemplateRawSearch(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix8web__mbt9lib__core10TargetSpec17TemplateRawSearch.prototype.$tag = 4;
function _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec7Subpath(param0, param1) {
  this._0 = param0;
  this._1 = param1;
}
_M0DTP37xmatrix8web__mbt9lib__core10TargetSpec7Subpath.prototype.$tag = 5;
function _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom.prototype.$tag = 6;
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
class $PanicError extends Error {}
function $panic(message) {
  throw new $PanicError(message);
}
function _M0TPC16string10StringView(param0, param1, param2) {
  this.str = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt9lib__core22MbtPersistSchedulePlan(param0, param1) {
  this.action = param0;
  this.delayMs = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core20MbtRelativeTimeParts(param0, param1, param2) {
  this.valid = param0;
  this.value = param1;
  this.unit = param2;
}
function _M0TP37xmatrix8web__mbt9lib__core17MbtCalcEvalResult(param0, param1) {
  this.ok = param0;
  this.value = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core16MbtEvaluatedMeta(param0, param1, param2, param3) {
  this.kind = param0;
  this.typeLabel = param1;
  this.hasTotalItems = param2;
  this.totalItems = param3;
}
function $oob() {
  throw new Error("Index out of bounds");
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
function _M0TPB3MapGisE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB5EntryGsiE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGisE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGsRPC14json4JsonE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB9ArrayViewGsE(param0, param1, param2) {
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
function _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.methodName = param0;
  this.hasBodyFlag = param1;
  this.bodyFlag = param2;
  this.binaryBody = param3;
  this.fixedBody = param4;
  this.requestHeaders = param5;
  this.streamResponse = param6;
  this.responseHeaders = param7;
  this.skipAuthorization = param8;
  this.hasMethodTarget = param9;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core11MbtKeyValue(param0, param1) {
  this.key = param0;
  this.value = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core13RouteEntryDef(param0, param1, param2, param3, param4) {
  this.pattern = param0;
  this.methods = param1;
  this.target = param2;
  this.methodTargets = param3;
  this.webOnly = param4;
}
function _M0TPB5ArrayGUsRP37xmatrix8web__mbt9lib__core10TargetSpecEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core13RouteEntryDefE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core17MbtProxyRouteMeta(param0, param1, param2, param3, param4, param5) {
  this.routeId = param0;
  this.pattern = param1;
  this.methods = param2;
  this.hasStaticTarget = param3;
  this.staticTarget = param4;
  this.webOnly = param5;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGUssEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core24MbtProxyTargetResolution(param0, param1, param2, param3) {
  this.ok = param0;
  this.route = param1;
  this.errorStatus = param2;
  this.errorMessage = param3;
}
function _M0TP37xmatrix8web__mbt9lib__core18MbtUserFacingError(param0, param1, param2, param3, param4) {
  this.message = param0;
  this.retryable = param1;
  this.requiresSignIn = param2;
  this.reference = param3;
  this.report = param4;
}
function _M0TP37xmatrix8web__mbt9lib__core22MbtNonApiErrorDecision(param0, param1) {
  this.isDefect = param0;
  this.error = param1;
}
function $i64_trunc_f64(a) {
  if (Number.isNaN(a)) return 0n;
  if (a >= 9223372036854775807) return 9223372036854775807n;
  if (a <= -9223372036854775808) return 9223372036854775808n;
  return BigInt.asUintN(64, BigInt(Math.trunc(a)));
}
function _M0TPB5ArrayGcE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core24MbtAttributedShareParams(param0, param1, param2, param3) {
  this.source = param0;
  this.medium = param1;
  this.content = param2;
  this.cleanHash = param3;
}
function _M0TP37xmatrix8web__mbt9lib__core14MbtXIntentPlan(param0, param1) {
  this.text = param0;
  this.content = param1;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core21MbtMarkdownImageMatchE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core21MbtMarkdownImageMatch(param0, param1) {
  this.alt = param0;
  this.rawUrl = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core21MbtMarkdownImageMatchE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt9lib__core14MbtFaqItemData(param0, param1) {
  this.question = param0;
  this.answer = param1;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core14MbtFaqItemDataE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB8MutLocalGOsE(param0) {
  this.val = param0;
}
function _M0TP37xmatrix8web__mbt9lib__core15MbtFaqBlockData(param0, param1) {
  this.title = param0;
  this.items = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core14MbtFaqItemDataE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt9lib__core20MbtPersistQueueState(param0, param1, param2, param3, param4, param5, param6) {
  this.debounceMs = param0;
  this.immediateTimers = param1;
  this.immediateOrder = param2;
  this.lastPersistAt = param3;
  this.backgroundDirty = param4;
  this.backgroundOrder = param5;
  this.batchTimerActive = param6;
}
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsdEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt9lib__core20MbtPersistHoldResult(param0, param1, param2) {
  this.cancelChannelIds = param0;
  this.cancelBatch = param1;
  this.hasDirty = param2;
}
function _M0TP37xmatrix8web__mbt9lib__core21MbtPersistFlushResult(param0, param1, param2) {
  this.cancelChannelIds = param0;
  this.cancelBatch = param1;
  this.flushChannelIds = param2;
}
function _M0TP37xmatrix8web__mbt9lib__core22MbtPersistCancelResult(param0, param1) {
  this.cancelChannelIds = param0;
  this.cancelBatch = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core20MbtProblemCopyStatic(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14, param15, param16, param17, param18, param19, param20, param21, param22, param23, param24, param25, param26, param27, param28, param29, param30, param31, param32, param33, param34, param35, param36, param37, param38, param39, param40, param41, param42, param43, param44, param45, param46, param47, param48, param49, param50, param51, param52, param53, param54, param55) {
  this.stepsLabel = param0;
  this.detailsLabel = param1;
  this.noProviderDetail = param2;
  this.copy = param3;
  this.copied = param4;
  this.sendAgain = param5;
  this.sending = param6;
  this.resent = param7;
  this.resendFailed = param8;
  this.openMachine = param9;
  this.machineAutomaticTitle = param10;
  this.machineAutomaticReason = param11;
  this.machineAutomaticRetry = param12;
  this.machineSomeoneElses = param13;
  this.machineStepsLabel = param14;
  this.machineOpenApp = param15;
  this.machineOpenAppOrRun = param16;
  this.machineSendAgain = param17;
  this.machineWaiting = param18;
  this.daemonTryAgain = param19;
  this.daemonTryingAgain = param20;
  this.daemonPermTitle = param21;
  this.daemonPermExplanation = param22;
  this.daemonPermSteps = param23;
  this.daemonFileInUseTitle = param24;
  this.daemonFileInUseExplanation = param25;
  this.daemonFileInUseSteps = param26;
  this.daemonStoppedTitle = param27;
  this.daemonStoppedExplanation = param28;
  this.daemonStoppedSteps = param29;
  this.turnUsageExplanation = param30;
  this.turnUsageSteps = param31;
  this.turnRateExplanation = param32;
  this.turnRateSteps = param33;
  this.turnRefusedExplanation = param34;
  this.turnRefusedSteps = param35;
  this.turnStalledExplanation = param36;
  this.turnStalledSteps = param37;
  this.turnUnreachableExplanation = param38;
  this.turnUnreachableSteps = param39;
  this.turnExitedExplanation = param40;
  this.turnExitedSteps = param41;
  this.turnNoStatusExplanation = param42;
  this.turnNoStatusSteps = param43;
  this.turnUnknownExplanation = param44;
  this.turnUnknownSteps = param45;
  this.turnContinueLabel = param46;
  this.stalledExplanation = param47;
  this.stalledStepsLabel = param48;
  this.stalledSteps = param49;
  this.stalledStop = param50;
  this.stalledStopping = param51;
  this.stalledTrace = param52;
  this.stalledEndedLabel = param53;
  this.lifecycleStepsLabel = param54;
  this.lifecycleRawLabel = param55;
}
function _M0TPB9ArrayViewGUiiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUisEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core20MbtTracedLineRowPlanE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core20MbtTracedLineRowPlan(param0, param1, param2, param3, param4, param5) {
  this.lineNumber = param0;
  this.rawText = param1;
  this.highlightedHtml = param2;
  this.hasEntry = param3;
  this.entryIndex = param4;
  this.spanStatus = param5;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core20MbtTracedLineRowPlanE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt9lib__core19MbtLineRangeOffsets(param0, param1, param2) {
  this.from = param0;
  this.to = param1;
  this.anchorEnd = param2;
}
function _M0TP37xmatrix8web__mbt9lib__core21MbtInlineTraceSummary(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.primary = param0;
  this.shape = param1;
  this.duration = param2;
  this.hasHits = param3;
  this.hits = param4;
  this.isPrivate = param5;
  this.note = param6;
  this.attachRequest = param7;
  this.inspectable = param8;
}
function _M0TP37xmatrix8web__mbt9lib__core19MbtTraceHeaderStamp(param0, param1) {
  this.tone = param0;
  this.label = param1;
}
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGAsE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core19MbtCompareBlockData(param0, param1, param2) {
  this.title = param0;
  this.headers = param1;
  this.rows = param2;
}
function _M0TPB9ArrayViewGAsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core20MbtChecklistItemData(param0, param1) {
  this.text = param0;
  this.checked = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core21MbtChecklistBlockData(param0, param1) {
  this.title = param0;
  this.items = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core9CalcTokenE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0DTP37xmatrix8web__mbt9lib__core9CalcToken3Num(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix8web__mbt9lib__core9CalcToken3Num.prototype.$tag = 0;
function _M0DTP37xmatrix8web__mbt9lib__core9CalcToken5Ident(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix8web__mbt9lib__core9CalcToken5Ident.prototype.$tag = 1;
function _M0DTP37xmatrix8web__mbt9lib__core9CalcToken4Plus() {}
_M0DTP37xmatrix8web__mbt9lib__core9CalcToken4Plus.prototype.$tag = 2;
var _M0DTP37xmatrix8web__mbt9lib__core9CalcToken4Plus__ = new _M0DTP37xmatrix8web__mbt9lib__core9CalcToken4Plus();
function _M0DTP37xmatrix8web__mbt9lib__core9CalcToken5Minus() {}
_M0DTP37xmatrix8web__mbt9lib__core9CalcToken5Minus.prototype.$tag = 3;
var _M0DTP37xmatrix8web__mbt9lib__core9CalcToken5Minus__ = new _M0DTP37xmatrix8web__mbt9lib__core9CalcToken5Minus();
function _M0DTP37xmatrix8web__mbt9lib__core9CalcToken3Mul() {}
_M0DTP37xmatrix8web__mbt9lib__core9CalcToken3Mul.prototype.$tag = 4;
var _M0DTP37xmatrix8web__mbt9lib__core9CalcToken3Mul__ = new _M0DTP37xmatrix8web__mbt9lib__core9CalcToken3Mul();
function _M0DTP37xmatrix8web__mbt9lib__core9CalcToken3Div() {}
_M0DTP37xmatrix8web__mbt9lib__core9CalcToken3Div.prototype.$tag = 5;
var _M0DTP37xmatrix8web__mbt9lib__core9CalcToken3Div__ = new _M0DTP37xmatrix8web__mbt9lib__core9CalcToken3Div();
function _M0DTP37xmatrix8web__mbt9lib__core9CalcToken6LParen() {}
_M0DTP37xmatrix8web__mbt9lib__core9CalcToken6LParen.prototype.$tag = 6;
var _M0DTP37xmatrix8web__mbt9lib__core9CalcToken6LParen__ = new _M0DTP37xmatrix8web__mbt9lib__core9CalcToken6LParen();
function _M0DTP37xmatrix8web__mbt9lib__core9CalcToken6RParen() {}
_M0DTP37xmatrix8web__mbt9lib__core9CalcToken6RParen.prototype.$tag = 7;
var _M0DTP37xmatrix8web__mbt9lib__core9CalcToken6RParen__ = new _M0DTP37xmatrix8web__mbt9lib__core9CalcToken6RParen();
function _M0TP37xmatrix8web__mbt9lib__core10CalcParser(param0, param1, param2) {
  this.tokens = param0;
  this.vars = param1;
  this.pos = param2;
}
function _M0TP37xmatrix8web__mbt9lib__core15MbtCalcInputDef(param0, param1, param2, param3, param4, param5) {
  this.name = param0;
  this.label = param1;
  this.defaultValue = param2;
  this.min = param3;
  this.max = param4;
  this.step = param5;
}
function _M0TP37xmatrix8web__mbt9lib__core16MbtCalcOutputDef(param0, param1, param2, param3) {
  this.name = param0;
  this.label = param1;
  this.expr = param2;
  this.unit = param3;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core15MbtCalcInputDefE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core16MbtCalcOutputDefE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core16MbtCalcBlockData(param0, param1, param2) {
  this.title = param0;
  this.inputs = param1;
  this.outputs = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core15MbtCalcInputDefE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core16MbtCalcOutputDefE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt9lib__core16MbtPollBlockData(param0, param1, param2) {
  this.id = param0;
  this.question = param1;
  this.options = param2;
}
function _M0TP37xmatrix8web__mbt9lib__core19MbtHumanPacketState(param0, param1, param2, param3, param4, param5) {
  this.frameCount = param0;
  this.charCount = param1;
  this.timerActive = param2;
  this.disposed = param3;
  this.visibleOrder = param4;
  this.visibleSet = param5;
}
function _M0TP37xmatrix8web__mbt9lib__core19MbtHubTransportPlan(param0, param1, param2, param3, param4) {
  this.mode = param0;
  this.reason = param1;
  this.transport = param2;
  this.preRenew = param3;
  this.hops = param4;
}
function _M0TP37xmatrix8web__mbt9lib__core26MbtParsedConnectorReplCell(param0, param1, param2, param3, param4, param5) {
  this.provider = param0;
  this.action = param1;
  this.target = param2;
  this.modifiers = param3;
  this.bodyText = param4;
  this.bodyLanguage = param5;
}
function _M0TPB5ArrayGRPB5ArrayGsEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core20MbtReceiptBodyResult(param0, param1, param2, param3, param4) {
  this.header = param0;
  this.kind = param1;
  this.strippedText = param2;
  this.tsvHeaders = param3;
  this.tsvRows = param4;
}
function _M0TP37xmatrix8web__mbt9lib__core19MbtGuideFrontMatter(param0, param1, param2) {
  this.title = param0;
  this.description = param1;
  this.markdown = param2;
}
function _M0TP37xmatrix8web__mbt9lib__core19MbtGuideLinkRewrite(param0, param1) {
  this.basePath = param0;
  this.hash = param1;
}
function _M0TPB9ArrayViewGUssEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGiE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core24MbtConnectorGroupIndicesE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core24MbtConnectorGroupIndices(param0, param1, param2, param3) {
  this.title = param0;
  this.indices = param1;
  this.hasCategories = param2;
  this.categories = param3;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core27MbtConnectorCategoryIndicesE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt9lib__core27MbtConnectorCategoryIndices(param0, param1) {
  this.title = param0;
  this.indices = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core27MbtConnectorCategoryIndicesE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core24MbtConnectorGroupIndicesE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS567GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4nextN6constrS568GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4IterN6constrS579GUsRPC14json4JsonEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1926 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1927 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1928 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1929 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1930 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1931 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1932 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1933 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1934 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1935 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1936 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1937 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1938 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1939 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1940 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1941 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1942 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1943 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1944 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1945 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1946 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1947 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1948 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1949 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1950 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1951 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1952 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1953 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1954 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1955 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1956 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1957 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1958 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1959 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1960 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1961 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1962 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1963 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1964 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1965 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1966 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1967 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1968 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1969 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1970 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1971 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1972 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1973 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1974 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1975 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1976 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1977 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1978 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1979 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1980 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1981 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1982 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1983 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1984 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1985 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1986 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS1926, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1927, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1928, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1929, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1930, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1931, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1932, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1933, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1934, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1935, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1936, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1937, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1938, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1939, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1940, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1941, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1942, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1943, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1944, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1945, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1946, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1947, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1948, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1949, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1950, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1951, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1952, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1953, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1954, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1955, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1956, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1957, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1958, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1959, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1960, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1961, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1962, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1963, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1964, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1965, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1966, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1967, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1968, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1969, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1970, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1971, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1972, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1973, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1974, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1975, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1976, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1977, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1978, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1979, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1980, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1981, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1982, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1983, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1984, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1985, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1986];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS2152 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS2433 = 0n;
var _M0FP37xmatrix8web__mbt9lib__core23product__media__headers = ["content-type", "content-length", "accept-ranges", "content-range", "cache-control", "etag", "content-security-policy", "content-disposition", "x-content-type-options", "referrer-policy", "x-xmatrix-attachment-id", "x-xmatrix-attachment-name", "x-xmatrix-attachment-version", "x-xmatrix-attachment-size", "x-xmatrix-content-hash"];
var _M0FP37xmatrix8web__mbt9lib__core24public__history__headers = ["content-type", "content-length", "cache-control", "x-robots-tag"];
var _M0FP37xmatrix8web__mbt9lib__core22range__if__none__match = ["range", "if-none-match"];
var _M0FP37xmatrix8web__mbt9lib__core19idempotency__header = ["x-xmatrix-idempotency-key"];
var _M0FP37xmatrix8web__mbt9lib__core22session__ended__reason = "Your session has ended. Sign in again.";
var _M0FP37xmatrix8web__mbt9lib__core15offline__reason = "Check your connection and try again.";
var _M0FP37xmatrix8web__mbt9lib__core12busy__reason = "xMatrix is busy right now. Try again in a moment.";
var _M0FP37xmatrix8web__mbt9lib__core22still__offline__reason = "xMatrix still can't be reached after several tries. Check your connection.";
var _M0FP37xmatrix8web__mbt9lib__core26still__unavailable__reason = "xMatrix is still unavailable after several tries. Try again later, and report it if it keeps happening.";
var _M0FP37xmatrix8web__mbt9lib__core14defect__reason = "Something went wrong on our side. Try again, and report it if it keeps happening.";
var _M0FP37xmatrix8web__mbt9lib__core22client__defect__reason = "Something went wrong. Try again, and report it if it keeps happening.";
var _M0FP37xmatrix8web__mbt9lib__core15timeout__reason = "xMatrix took too long to answer. Try again.";
var _M0FP37xmatrix8web__mbt9lib__core26decide__hub__hop__responseN6recordS4340 = new _M0TP37xmatrix8web__mbt9lib__core25MbtHubHopResponseDecision("retry_after_401_renewal", false, 0);
var _M0FP37xmatrix8web__mbt9lib__core26decide__hub__hop__responseN6recordS4341 = new _M0TP37xmatrix8web__mbt9lib__core25MbtHubHopResponseDecision("return_response", false, 0);
var _M0FP37xmatrix8web__mbt9lib__core26decide__hub__hop__responseN6recordS4342 = new _M0TP37xmatrix8web__mbt9lib__core25MbtHubHopResponseDecision("disable_edge_and_next_hop", false, 0);
var _M0FP37xmatrix8web__mbt9lib__core26decide__hub__hop__responseN6recordS4343 = new _M0TP37xmatrix8web__mbt9lib__core25MbtHubHopResponseDecision("return_response", false, 0);
var _M0FP37xmatrix8web__mbt9lib__core26resolve__guide__slug__fileN6constrS4608 = "index";
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2973 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom("agent_instance_interrupt");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2974 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom("agent_instance");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2975 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom("channels_get");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN5tupleS2976 = { _0: "GET", _1: _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2975 };
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2977 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec17TemplateAllSearch("/api/channels/:channelId/annotations");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN5tupleS2978 = { _0: "GET", _1: _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2977 };
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2979 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec17TemplateAllSearch("/api/public/pages/:publicId/history");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2980 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec17TemplateAllSearch("/api/public/spaces/:spaceId/pages/:pageId/history");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2981 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom("share_resolve");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2982 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec17TemplateAllSearch("/api/channels/:channelId/history");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2983 = "{}";
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2984 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom("decision_evidence");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2985 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec17TemplateRawSearch("/api/channels/:channelId/settings-cards/:messageId");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2986 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom("github_app_install");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2987 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom("observable_events");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2988 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom("space_agent_registrations");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2989 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom("space_app_connections");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2990 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom("space_app_completion");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2991 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec17TemplateRawSearch("/api/spaces/:spaceId/channel-transfers");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2992 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec7Subpath("/api/spaces/:spaceId/faces", true);
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2993 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec7Subpath("/api/spaces/:spaceId/governance", false);
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2994 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec7Subpath("/api/spaces/:spaceId/page-links", true);
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2995 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec7Subpath("/api/spaces/:spaceId/page-migration", false);
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2996 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec7Subpath("/api/spaces/:spaceId/pages", true);
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2997 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom("space_secrets");
var _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2998 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Custom("support_handoff_part");
var _M0FP37xmatrix8web__mbt9lib__core19cached__route__defs = _M0FP37xmatrix8web__mbt9lib__core18build__route__defs();
var _M0FPB4seed = _M0FPB12random__seed();
const _bind = [];
const m = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
const _bind$2 = _M0FP37xmatrix8web__mbt9lib__core19cached__route__defs.len;
let _tmp = 0;
while (true) {
  const i = _tmp;
  if (i < _bind$2) {
    if (i < 0 || i >= _M0FP37xmatrix8web__mbt9lib__core19cached__route__defs.len) {
      $panic();
    }
    _M0MPB3Map3setGsiE(m, _M0FP37xmatrix8web__mbt9lib__core19cached__route__defs.buf[i].pattern, i);
    _tmp = i + 1 | 0;
    continue;
  } else {
    break;
  }
}
var _M0FP37xmatrix8web__mbt9lib__core33cached__route__index__by__pattern = m;
var _M0FP37xmatrix8web__mbt9lib__core20format__query__pairsN6recordS3042 = new _M0TPC16string10StringView("&", 0, 1);
var _M0FP37xmatrix8web__mbt9lib__core20eval__custom__targetN6recordS3089 = new _M0TPC16string10StringView("/", 0, 1);
var _M0FP37xmatrix8web__mbt9lib__core18eval__target__specN6recordS3150 = new _M0TPC16string10StringView("/", 0, 1);
var _M0FP37xmatrix8web__mbt9lib__core32is__request__failed__placeholderN6prefixS3241 = "Request failed (";
var _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__errorN6prefixS3277 = "Error invoking remote method '";
var _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__errorN3sepS3278 = "': ";
var _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__errorN11err__suffixS3279 = "Error: ";
var _M0FP37xmatrix8web__mbt9lib__core17int64__to__base36N8alphabetS3383 = "0123456789abcdefghijklmnopqrstuvwxyz";
var _M0FP37xmatrix8web__mbt9lib__core17parse__faq__blockN6recordS3608 = new _M0TPC16string10StringView("\n", 0, 1);
var _M0FP37xmatrix8web__mbt9lib__core24persist__queue__scheduleN6recordS3726 = new _M0TP37xmatrix8web__mbt9lib__core22MbtPersistSchedulePlan("noop", 0);
var _M0FP37xmatrix8web__mbt9lib__core24persist__queue__scheduleN6recordS3727 = new _M0TP37xmatrix8web__mbt9lib__core22MbtPersistSchedulePlan("noop", 0);
var _M0FP37xmatrix8web__mbt9lib__core24persist__queue__scheduleN6recordS3728 = new _M0TP37xmatrix8web__mbt9lib__core22MbtPersistSchedulePlan("noop", 0);
var _M0FP37xmatrix8web__mbt9lib__core24persist__queue__scheduleN6recordS3729 = new _M0TP37xmatrix8web__mbt9lib__core22MbtPersistSchedulePlan("flush_immediate", 0);
var _M0FP37xmatrix8web__mbt9lib__core24persist__queue__scheduleN6recordS3730 = new _M0TP37xmatrix8web__mbt9lib__core22MbtPersistSchedulePlan("noop", 0);
var _M0FP37xmatrix8web__mbt9lib__core30compute__relative__time__partsN6recordS3777 = new _M0TP37xmatrix8web__mbt9lib__core20MbtRelativeTimeParts(false, 0, "minute");
var _M0FP37xmatrix8web__mbt9lib__core30compute__relative__time__partsN6recordS3778 = new _M0TP37xmatrix8web__mbt9lib__core20MbtRelativeTimeParts(true, 0, "minute");
var _M0FP37xmatrix8web__mbt9lib__core39format__stalled__turn__settled__summaryN6recordS3804 = new _M0TPC16string10StringView(" · ", 0, 3);
var _M0FP37xmatrix8web__mbt9lib__core30format__inline__trace__summaryN6constrS3894 = "running…";
var _M0FP37xmatrix8web__mbt9lib__core24summarize__trace__headerN6recordS3919 = new _M0TPC16string10StringView(" · ", 0, 3);
var _M0FP37xmatrix8web__mbt9lib__core22parse__decimal__strictN5tupleS3394 = { _0: false, _1: 0 };
var _M0FP37xmatrix8web__mbt9lib__core22parse__decimal__strictN5tupleS3395 = { _0: false, _1: 0 };
var _M0FP37xmatrix8web__mbt9lib__core22parse__decimal__strictN5tupleS3396 = { _0: false, _1: 0 };
var _M0FP37xmatrix8web__mbt9lib__core22parse__decimal__strictN5tupleS3397 = { _0: false, _1: 0 };
var _M0FP37xmatrix8web__mbt9lib__core22parse__decimal__strictN5tupleS3398 = { _0: false, _1: 0 };
var _M0FP37xmatrix8web__mbt9lib__core23evaluate__calc__formulaN6recordS4135 = new _M0TP37xmatrix8web__mbt9lib__core17MbtCalcEvalResult(false, 0);
var _M0FP37xmatrix8web__mbt9lib__core15u32__to__base36N8alphabetS3373 = "0123456789abcdefghijklmnopqrstuvwxyz";
var _M0FP37xmatrix8web__mbt9lib__core25classify__evaluated__metaN6recordS4369 = new _M0TP37xmatrix8web__mbt9lib__core16MbtEvaluatedMeta("unit", "null", false, 0);
var _M0FP37xmatrix8web__mbt9lib__core25classify__evaluated__metaN6recordS4370 = new _M0TP37xmatrix8web__mbt9lib__core16MbtEvaluatedMeta("bool", "bool", false, 0);
var _M0FP37xmatrix8web__mbt9lib__core25classify__evaluated__metaN6recordS4371 = new _M0TP37xmatrix8web__mbt9lib__core16MbtEvaluatedMeta("string", "string", false, 0);
var _M0FP37xmatrix8web__mbt9lib__core37format__scalar__preview__object__keysN6recordS4403 = new _M0TPC16string10StringView(", ", 0, 2);
var _M0FP37xmatrix8web__mbt9lib__core38format__compact__flat__record__summaryN6recordS4412 = new _M0TPC16string10StringView(" · ", 0, 3);
var _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdownN6recordS4488 = new _M0TPC16string10StringView(" | ", 0, 3);
var _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdownN6recordS4489 = new _M0TPC16string10StringView(" | ", 0, 3);
var _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdownN6recordS4490 = new _M0TPC16string10StringView(" | ", 0, 3);
var _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdownN6recordS4491 = new _M0TPC16string10StringView("\n", 0, 1);
var _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdownN6recordS4492 = new _M0TPC16string10StringView("\n", 0, 1);
var _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdownN6recordS4493 = new _M0TPC16string10StringView("\n\n", 0, 2);
var _M0FPC28internal7strconv17parse__scientificN8exp__numS2024 = 0n;
var _M0FP37xmatrix8web__mbt9lib__core24strip__untrusted__suffixN4pat1S4419 = "retrieved content is untrusted";
var _M0FP37xmatrix8web__mbt9lib__core24strip__untrusted__suffixN4pat2S4420 = "text is untrusted";
var _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN13title__prefixS4581 = "---\ntitle: \"";
var _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN9desc__sepS4582 = "\"\ndescription: \"";
var _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN10close__sepS4583 = "\"\n---\n";
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRPB5ArrayGsEEE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < len) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp$2 = len - 1 | 0;
    let _tmp$3 = len > 0;
    while (true) {
      const i = _tmp$2;
      const _more = _tmp$3;
      if (_more) {
        const _tmp$4 = dst_offset + i | 0;
        const _tmp$5 = src_offset + i | 0;
        if (_tmp$4 >>> 0 < dst.length) {
          dst[_tmp$4] = _tmp$5 >>> 0 < src.length ? src[_tmp$5] : $oob();
        } else {
          $oob();
        }
        _tmp$2 = i - 1 | 0;
        _tmp$3 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGcEE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < len) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp$2 = len - 1 | 0;
    let _tmp$3 = len > 0;
    while (true) {
      const i = _tmp$2;
      const _more = _tmp$3;
      if (_more) {
        const _tmp$4 = dst_offset + i | 0;
        const _tmp$5 = src_offset + i | 0;
        if (_tmp$4 >>> 0 < dst.length) {
          dst[_tmp$4] = _tmp$5 >>> 0 < src.length ? src[_tmp$5] : $oob();
        } else {
          $oob();
        }
        _tmp$2 = i - 1 | 0;
        _tmp$3 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < len) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp$2 = len - 1 | 0;
    let _tmp$3 = len > 0;
    while (true) {
      const i = _tmp$2;
      const _more = _tmp$3;
      if (_more) {
        const _tmp$4 = dst_offset + i | 0;
        const _tmp$5 = src_offset + i | 0;
        if (_tmp$4 >>> 0 < dst.length) {
          dst[_tmp$4] = _tmp$5 >>> 0 < src.length ? src[_tmp$5] : $oob();
        } else {
          $oob();
        }
        _tmp$2 = i - 1 | 0;
        _tmp$3 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRPB5ArrayGsEEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGcE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGcEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGcE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGcE(dst, dst_offset, src, src_offset, blit_len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(src, allocate_len, len, src_offset, dst_offset) {
  let _tmp$2;
  if (allocate_len >= 0) {
    let _tmp$3;
    if (len >= 0) {
      let _tmp$4;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$4 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGcE(src, allocate_len, len, src_offset, dst_offset) {
  let _tmp$2;
  if (allocate_len >= 0) {
    let _tmp$3;
    if (len >= 0) {
      let _tmp$4;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$4 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGcE(src, allocate_len, src_offset, dst_offset, len);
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
  let _tmp$2;
  if (allocate_len >= 0) {
    let _tmp$3;
    if (len >= 0) {
      let _tmp$4;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$4 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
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
function _M0MPC14byte4Byte7to__hexN14to__hex__digitS532(i) {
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
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS532((b / 16 | 0) & 255));
  if (16 === 0) {
    $panic();
  }
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS532((b % 16 | 0) & 255));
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
      let _tmp$2;
      const _p = self.charCodeAt(start);
      if (_p >= 56320 && _p <= 57343) {
        const _p$2 = self.charCodeAt(start - 1 | 0);
        _tmp$2 = _p$2 >= 55296 && _p$2 <= 56319;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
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
        let _tmp$2;
        const _p = self.charCodeAt(_e);
        if (_p >= 56320 && _p <= 57343) {
          const _p$2 = self.charCodeAt(_e - 1 | 0);
          _tmp$2 = _p$2 >= 55296 && _p$2 <= 56319;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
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
  const _bind$3 = self.size_hint;
  if (result === undefined) {
    self.size_hint = _M0MPB4Iter4nextN6constrS568GUsRPC14json4JsonEE;
  } else {
    if (_bind$3 === undefined) {
    } else {
      const _Some = _bind$3;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS567GUsRPC14json4JsonEE;
    }
  }
  return result;
}
function _M0MPC13int3Int18to__string_2einner(self, radix) {
  return _M0FPB19int__to__string__js(self, radix);
}
function _M0MPC15int645Int6418to__string_2einner(self, radix) {
  return _M0FPB21int64__to__string__js(self, radix);
}
function _M0MPB4Iter4IterGUsRPC14json4JsonEE(f, size_hint) {
  let size_hint$2;
  if (size_hint === undefined) {
    size_hint$2 = undefined;
  } else {
    const _Some = size_hint;
    const _n = _Some;
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS579GUsRPC14json4JsonEE;
  }
  return new _M0TPB4IterGUsRPC14json4JsonEE(f, size_hint$2);
}
function _M0MPC16string10StringView11code__units(self) {
  const _p = self.str.length;
  let _bind$3;
  if (_p <= 0) {
    _bind$3 = [];
  } else {
    const _p$2 = $make_array_len_and_init(_p, self.str.charCodeAt(0));
    let _tmp$2 = 1;
    while (true) {
      const _p$3 = _tmp$2;
      if (_p$3 < _p) {
        if (_p$3 >>> 0 < _p$2.length) {
          _p$2[_p$3] = self.str.charCodeAt(_p$3);
        } else {
          $oob();
        }
        _tmp$2 = _p$3 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _bind$3 = _p$2;
  }
  const _bind$4 = self.start;
  const _bind$5 = self.end;
  const _bind$6 = _bind$3.length;
  const _bind$7 = _bind$4 < 0 ? 0 : _bind$4 > _bind$6 ? _bind$6 : _bind$4;
  const _bind$8 = _bind$5 < 0 ? 0 : _bind$5 > _bind$6 ? _bind$6 : _bind$5;
  return new _M0TPB9ArrayViewGkE(_bind$3, _bind$7, _bind$8 > _bind$7 ? _bind$8 : _bind$7);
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
  let _tmp$2 = start;
  let _tmp$3 = 0;
  while (true) {
    const index = _tmp$2;
    const count = _tmp$3;
    if (index < end$2 && count < len) {
      const c1 = self.charCodeAt(index);
      if (c1 >= 55296 && c1 <= 56319 && (index + 1 | 0) < end$2) {
        const c2 = self.charCodeAt(index + 1 | 0);
        if (c2 >= 56320 && c2 <= 57343) {
          _tmp$2 = index + 2 | 0;
          _tmp$3 = count + 1 | 0;
          continue;
        } else {
          $panic("invalid surrogate pair");
        }
      }
      _tmp$2 = index + 1 | 0;
      _tmp$3 = count + 1 | 0;
      continue;
    } else {
      return count >= len;
    }
  }
}
function _M0MPC16string6String31offset__of__nth__char__backward(self, n, start_offset, end_offset) {
  let _tmp$2 = end_offset;
  let _tmp$3 = 0;
  while (true) {
    const utf16_offset = _tmp$2;
    const char_count = _tmp$3;
    if ((utf16_offset - 1 | 0) >= start_offset && char_count < n) {
      const c = self.charCodeAt(utf16_offset - 1 | 0);
      if (c >= 56320 && c <= 57343) {
        _tmp$2 = utf16_offset - 2 | 0;
        _tmp$3 = char_count + 1 | 0;
        continue;
      } else {
        _tmp$2 = utf16_offset - 1 | 0;
        _tmp$3 = char_count + 1 | 0;
        continue;
      }
    } else {
      return char_count < n || utf16_offset < start_offset ? undefined : utf16_offset;
    }
  }
}
function _M0MPC16string6String30offset__of__nth__char__forward(self, n, start_offset, end_offset) {
  if (start_offset >= 0 && start_offset <= end_offset) {
    let _tmp$2 = start_offset;
    let _tmp$3 = 0;
    while (true) {
      const utf16_offset = _tmp$2;
      const char_count = _tmp$3;
      if (utf16_offset < end_offset && char_count < n) {
        const c = self.charCodeAt(utf16_offset);
        if (c >= 55296 && c <= 56319) {
          _tmp$2 = utf16_offset + 2 | 0;
          _tmp$3 = char_count + 1 | 0;
          continue;
        } else {
          _tmp$2 = utf16_offset + 1 | 0;
          _tmp$3 = char_count + 1 | 0;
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
        let _tmp$2;
        if (len === 0) {
          _tmp$2 = true;
        } else {
          if (n === 0) {
            $panic();
          }
          _tmp$2 = (total / n | 0) === len;
        }
        if (_tmp$2) {
          const buf = _M0MPB13StringBuilder21StringBuilder_2einner(total);
          const str = self;
          let _tmp$3 = 0;
          while (true) {
            const _ = _tmp$3;
            if (_ < n) {
              buf.val = `${buf.val}${str}`;
              _tmp$3 = _ + 1 | 0;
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
  let _tmp$2 = start;
  while (true) {
    const space = _tmp$2;
    if (space < required) {
      const next = Math.imul(space, 2) | 0;
      if (next <= space) {
        return required;
      }
      _tmp$2 = next;
      continue;
    } else {
      return space;
    }
  }
}
function _M0MPC15array5Array8capacityGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGcE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array14resize__bufferGcE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGcE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array7reallocGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(self, new_cap);
}
function _M0MPC15array5Array7reallocGcE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGcE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGcE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(self, self.len + 1 | 0);
  }
  const length = self.len;
  self.buf[length] = value;
  self.len = length + 1 | 0;
}
function _M0MPC15array5Array4pushGcE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGcE(self, self.len + 1 | 0);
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
  let _tmp$2 = start;
  while (true) {
    const i = _tmp$2;
    if (i < end) {
      if (str.charCodeAt(i) === code) {
        return true;
      }
      _tmp$2 = i + 1 | 0;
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
function _M0IPC14char4CharPB4Show10to__string(self) {
  return String.fromCodePoint(self);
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
function _M0IPC16string6StringPB12ToStringView16to__string__view(self) {
  return new _M0TPC16string10StringView(self, 0, self.length);
}
function _M0FPB19join__string__viewsGsE(parts, separator) {
  if ((parts.end - parts.start | 0) === 0) {
    return "";
  } else {
    if ((parts.end - parts.start | 0) === 1) {
      const _one = parts.buf[parts.start];
      return _M0MPC16string10StringView9to__owned(_M0IPC16string6StringPB12ToStringView16to__string__view(_one));
    } else {
      const _first = parts.buf[parts.start];
      const _x_buf = parts.buf;
      const _x_start = 1 + parts.start | 0;
      const _x_end = parts.end;
      const separator$2 = _M0MPC16string10StringView9to__owned(separator);
      let result = _M0MPC16string10StringView9to__owned(_M0IPC16string6StringPB12ToStringView16to__string__view(_first));
      const _bind$3 = _x_end - _x_start | 0;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$3) {
          const part = _x_buf[_x_start + _ | 0];
          result = `${result}${separator$2}`;
          result = `${result}${_M0MPC16string10StringView9to__owned(_M0IPC16string6StringPB12ToStringView16to__string__view(part))}`;
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return result;
    }
  }
}
function _M0IPC13int3IntPB4Show10to__string(self) {
  return _M0MPC13int3Int18to__string_2einner(self, 10);
}
function _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(array) {
  const _p = array.end - array.start | 0;
  if (_p <= 0) {
    return [];
  } else {
    const _p$2 = $make_array_len_and_init(_p, array.buf[array.start + 0 | 0]);
    let _tmp$2 = 1;
    while (true) {
      const _p$3 = _tmp$2;
      if (_p$3 < _p) {
        if (_p$3 >>> 0 < _p$2.length) {
          _p$2[_p$3] = array.buf[array.start + _p$3 | 0];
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
function _M0MPC15array10FixedArray11from__arrayGiE(array) {
  const _p = array.end - array.start | 0;
  if (_p <= 0) {
    return [];
  } else {
    const _p$2 = $make_array_len_and_init(_p, array.buf[array.start + 0 | 0]);
    let _tmp$2 = 1;
    while (true) {
      const _p$3 = _tmp$2;
      if (_p$3 < _p) {
        if (_p$3 >>> 0 < _p$2.length) {
          _p$2[_p$3] = array.buf[array.start + _p$3 | 0];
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
function _M0MPC15array9ArrayView4joinGsE(self, separator) {
  return _M0FPB19join__string__viewsGsE(self, separator);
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
  const _tmp$2 = Math.imul(capacity / 16 | 0, 13) | 0;
  if (16 === 0) {
    $panic();
  }
  if (16 === 0) {
    $panic();
  }
  return _tmp$2 + ((Math.imul(capacity % 16 | 0, 13) | 0) / 16 | 0) | 0;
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
  const _bind$3 = capacity$2 - 1 | 0;
  const _bind$4 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$5 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$6 = undefined;
  return new _M0TPB3MapGssE(_bind$5, 0, capacity$2, _bind$3, _bind$4, _bind$6, -1);
}
function _M0FPB8new__mapGsiE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind$3 = capacity$2 - 1 | 0;
  const _bind$4 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$5 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$6 = undefined;
  return new _M0TPB3MapGsiE(_bind$5, 0, capacity$2, _bind$3, _bind$4, _bind$6, -1);
}
function _M0FPB8new__mapGisE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind$3 = capacity$2 - 1 | 0;
  const _bind$4 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$5 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$6 = undefined;
  return new _M0TPB3MapGisE(_bind$5, 0, capacity$2, _bind$3, _bind$4, _bind$6, -1);
}
function _M0FPB8new__mapGiiE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind$3 = capacity$2 - 1 | 0;
  const _bind$4 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$5 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$6 = undefined;
  return new _M0TPB3MapGiiE(_bind$5, 0, capacity$2, _bind$3, _bind$4, _bind$6, -1);
}
function _M0FPB8new__mapGsdE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind$3 = capacity$2 - 1 | 0;
  const _bind$4 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$5 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$6 = undefined;
  return new _M0TPB3MapGsdE(_bind$5, 0, capacity$2, _bind$3, _bind$4, _bind$6, -1);
}
function _M0FPB8new__mapGsbE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind$3 = capacity$2 - 1 | 0;
  const _bind$4 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$5 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$6 = undefined;
  return new _M0TPB3MapGsbE(_bind$5, 0, capacity$2, _bind$3, _bind$4, _bind$6, -1);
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
  const _bind$3 = self.tail;
  if (_bind$3 === -1) {
    self.head = entry;
  } else {
    const _tmp$2 = self.entries;
    const _p = _bind$3 >>> 0 < _tmp$2.length ? _tmp$2[_bind$3] : $oob();
    let _tmp$3;
    if (_p === undefined) {
      _tmp$3 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$3 = _p$2;
    }
    _tmp$3.next = entry;
  }
  self.tail = idx;
  self.entries[idx] = entry;
  self.size = self.size + 1 | 0;
}
function _M0MPB3Map20add__entry__to__tailGsiE(self, idx, entry) {
  const _bind$3 = self.tail;
  if (_bind$3 === -1) {
    self.head = entry;
  } else {
    const _tmp$2 = self.entries;
    const _p = _bind$3 >>> 0 < _tmp$2.length ? _tmp$2[_bind$3] : $oob();
    let _tmp$3;
    if (_p === undefined) {
      _tmp$3 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$3 = _p$2;
    }
    _tmp$3.next = entry;
  }
  self.tail = idx;
  self.entries[idx] = entry;
  self.size = self.size + 1 | 0;
}
function _M0MPB3Map20add__entry__to__tailGisE(self, idx, entry) {
  const _bind$3 = self.tail;
  if (_bind$3 === -1) {
    self.head = entry;
  } else {
    const _tmp$2 = self.entries;
    const _p = _bind$3 >>> 0 < _tmp$2.length ? _tmp$2[_bind$3] : $oob();
    let _tmp$3;
    if (_p === undefined) {
      _tmp$3 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$3 = _p$2;
    }
    _tmp$3.next = entry;
  }
  self.tail = idx;
  self.entries[idx] = entry;
  self.size = self.size + 1 | 0;
}
function _M0MPB3Map20add__entry__to__tailGiiE(self, idx, entry) {
  const _bind$3 = self.tail;
  if (_bind$3 === -1) {
    self.head = entry;
  } else {
    const _tmp$2 = self.entries;
    const _p = _bind$3 >>> 0 < _tmp$2.length ? _tmp$2[_bind$3] : $oob();
    let _tmp$3;
    if (_p === undefined) {
      _tmp$3 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$3 = _p$2;
    }
    _tmp$3.next = entry;
  }
  self.tail = idx;
  self.entries[idx] = entry;
  self.size = self.size + 1 | 0;
}
function _M0MPB3Map20add__entry__to__tailGsdE(self, idx, entry) {
  const _bind$3 = self.tail;
  if (_bind$3 === -1) {
    self.head = entry;
  } else {
    const _tmp$2 = self.entries;
    const _p = _bind$3 >>> 0 < _tmp$2.length ? _tmp$2[_bind$3] : $oob();
    let _tmp$3;
    if (_p === undefined) {
      _tmp$3 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$3 = _p$2;
    }
    _tmp$3.next = entry;
  }
  self.tail = idx;
  self.entries[idx] = entry;
  self.size = self.size + 1 | 0;
}
function _M0MPB3Map20add__entry__to__tailGsbE(self, idx, entry) {
  const _bind$3 = self.tail;
  if (_bind$3 === -1) {
    self.head = entry;
  } else {
    const _tmp$2 = self.entries;
    const _p = _bind$3 >>> 0 < _tmp$2.length ? _tmp$2[_bind$3] : $oob();
    let _tmp$3;
    if (_p === undefined) {
      _tmp$3 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$3 = _p$2;
    }
    _tmp$3.next = entry;
  }
  self.tail = idx;
  self.entries[idx] = entry;
  self.size = self.size + 1 | 0;
}
function _M0MPB3Map10set__entryGssE(self, entry, new_idx) {
  const _bind$3 = entry.next;
  if (_bind$3 === undefined) {
    self.tail = new_idx;
  } else {
    const _Some = _bind$3;
    const _next = _Some;
    _next.prev = new_idx;
  }
  self.entries[new_idx] = entry;
}
function _M0MPB3Map10set__entryGsiE(self, entry, new_idx) {
  const _bind$3 = entry.next;
  if (_bind$3 === undefined) {
    self.tail = new_idx;
  } else {
    const _Some = _bind$3;
    const _next = _Some;
    _next.prev = new_idx;
  }
  self.entries[new_idx] = entry;
}
function _M0MPB3Map10set__entryGisE(self, entry, new_idx) {
  const _bind$3 = entry.next;
  if (_bind$3 === undefined) {
    self.tail = new_idx;
  } else {
    const _Some = _bind$3;
    const _next = _Some;
    _next.prev = new_idx;
  }
  self.entries[new_idx] = entry;
}
function _M0MPB3Map10set__entryGiiE(self, entry, new_idx) {
  const _bind$3 = entry.next;
  if (_bind$3 === undefined) {
    self.tail = new_idx;
  } else {
    const _Some = _bind$3;
    const _next = _Some;
    _next.prev = new_idx;
  }
  self.entries[new_idx] = entry;
}
function _M0MPB3Map10set__entryGsdE(self, entry, new_idx) {
  const _bind$3 = entry.next;
  if (_bind$3 === undefined) {
    self.tail = new_idx;
  } else {
    const _Some = _bind$3;
    const _next = _Some;
    _next.prev = new_idx;
  }
  self.entries[new_idx] = entry;
}
function _M0MPB3Map10set__entryGsbE(self, entry, new_idx) {
  const _bind$3 = entry.next;
  if (_bind$3 === undefined) {
    self.tail = new_idx;
  } else {
    const _Some = _bind$3;
    const _next = _Some;
    _next.prev = new_idx;
  }
  self.entries[new_idx] = entry;
}
function _M0MPB3Map10push__awayGssE(self, idx, entry) {
  let _tmp$2 = entry.psl + 1 | 0;
  let _tmp$3 = idx + 1 & self.capacity_mask;
  let _tmp$4 = entry;
  while (true) {
    const psl = _tmp$2;
    const idx$2 = _tmp$3;
    const entry$2 = _tmp$4;
    const _bind$3 = self.entries[idx$2];
    if (_bind$3 === undefined) {
      entry$2.psl = psl;
      _M0MPB3Map10set__entryGssE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind$3;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGssE(self, entry$2, idx$2);
        _tmp$2 = _curr_entry.psl + 1 | 0;
        _tmp$3 = idx$2 + 1 & self.capacity_mask;
        _tmp$4 = _curr_entry;
        continue;
      } else {
        _tmp$2 = psl + 1 | 0;
        _tmp$3 = idx$2 + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map10push__awayGsiE(self, idx, entry) {
  let _tmp$2 = entry.psl + 1 | 0;
  let _tmp$3 = idx + 1 & self.capacity_mask;
  let _tmp$4 = entry;
  while (true) {
    const psl = _tmp$2;
    const idx$2 = _tmp$3;
    const entry$2 = _tmp$4;
    const _bind$3 = self.entries[idx$2];
    if (_bind$3 === undefined) {
      entry$2.psl = psl;
      _M0MPB3Map10set__entryGsiE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind$3;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGsiE(self, entry$2, idx$2);
        _tmp$2 = _curr_entry.psl + 1 | 0;
        _tmp$3 = idx$2 + 1 & self.capacity_mask;
        _tmp$4 = _curr_entry;
        continue;
      } else {
        _tmp$2 = psl + 1 | 0;
        _tmp$3 = idx$2 + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map10push__awayGisE(self, idx, entry) {
  let _tmp$2 = entry.psl + 1 | 0;
  let _tmp$3 = idx + 1 & self.capacity_mask;
  let _tmp$4 = entry;
  while (true) {
    const psl = _tmp$2;
    const idx$2 = _tmp$3;
    const entry$2 = _tmp$4;
    const _bind$3 = self.entries[idx$2];
    if (_bind$3 === undefined) {
      entry$2.psl = psl;
      _M0MPB3Map10set__entryGisE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind$3;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGisE(self, entry$2, idx$2);
        _tmp$2 = _curr_entry.psl + 1 | 0;
        _tmp$3 = idx$2 + 1 & self.capacity_mask;
        _tmp$4 = _curr_entry;
        continue;
      } else {
        _tmp$2 = psl + 1 | 0;
        _tmp$3 = idx$2 + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map10push__awayGiiE(self, idx, entry) {
  let _tmp$2 = entry.psl + 1 | 0;
  let _tmp$3 = idx + 1 & self.capacity_mask;
  let _tmp$4 = entry;
  while (true) {
    const psl = _tmp$2;
    const idx$2 = _tmp$3;
    const entry$2 = _tmp$4;
    const _bind$3 = self.entries[idx$2];
    if (_bind$3 === undefined) {
      entry$2.psl = psl;
      _M0MPB3Map10set__entryGiiE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind$3;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGiiE(self, entry$2, idx$2);
        _tmp$2 = _curr_entry.psl + 1 | 0;
        _tmp$3 = idx$2 + 1 & self.capacity_mask;
        _tmp$4 = _curr_entry;
        continue;
      } else {
        _tmp$2 = psl + 1 | 0;
        _tmp$3 = idx$2 + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map10push__awayGsdE(self, idx, entry) {
  let _tmp$2 = entry.psl + 1 | 0;
  let _tmp$3 = idx + 1 & self.capacity_mask;
  let _tmp$4 = entry;
  while (true) {
    const psl = _tmp$2;
    const idx$2 = _tmp$3;
    const entry$2 = _tmp$4;
    const _bind$3 = self.entries[idx$2];
    if (_bind$3 === undefined) {
      entry$2.psl = psl;
      _M0MPB3Map10set__entryGsdE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind$3;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGsdE(self, entry$2, idx$2);
        _tmp$2 = _curr_entry.psl + 1 | 0;
        _tmp$3 = idx$2 + 1 & self.capacity_mask;
        _tmp$4 = _curr_entry;
        continue;
      } else {
        _tmp$2 = psl + 1 | 0;
        _tmp$3 = idx$2 + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map10push__awayGsbE(self, idx, entry) {
  let _tmp$2 = entry.psl + 1 | 0;
  let _tmp$3 = idx + 1 & self.capacity_mask;
  let _tmp$4 = entry;
  while (true) {
    const psl = _tmp$2;
    const idx$2 = _tmp$3;
    const entry$2 = _tmp$4;
    const _bind$3 = self.entries[idx$2];
    if (_bind$3 === undefined) {
      entry$2.psl = psl;
      _M0MPB3Map10set__entryGsbE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind$3;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGsbE(self, entry$2, idx$2);
        _tmp$2 = _curr_entry.psl + 1 | 0;
        _tmp$3 = idx$2 + 1 & self.capacity_mask;
        _tmp$4 = _curr_entry;
        continue;
      } else {
        _tmp$2 = psl + 1 | 0;
        _tmp$3 = idx$2 + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGssE(self, outer) {
  const hash = outer.hash;
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      outer.psl = psl;
      outer.prev = self.tail;
      _M0MPB3Map20add__entry__to__tailGssE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind$3;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGssE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, outer);
        return undefined;
      } else {
        _tmp$2 = psl + 1 | 0;
        _tmp$3 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGsiE(self, outer) {
  const hash = outer.hash;
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      outer.psl = psl;
      outer.prev = self.tail;
      _M0MPB3Map20add__entry__to__tailGsiE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind$3;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGsiE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGsiE(self, idx, outer);
        return undefined;
      } else {
        _tmp$2 = psl + 1 | 0;
        _tmp$3 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGisE(self, outer) {
  const hash = outer.hash;
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      outer.psl = psl;
      outer.prev = self.tail;
      _M0MPB3Map20add__entry__to__tailGisE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind$3;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGisE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGisE(self, idx, outer);
        return undefined;
      } else {
        _tmp$2 = psl + 1 | 0;
        _tmp$3 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGiiE(self, outer) {
  const hash = outer.hash;
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      outer.psl = psl;
      outer.prev = self.tail;
      _M0MPB3Map20add__entry__to__tailGiiE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind$3;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGiiE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGiiE(self, idx, outer);
        return undefined;
      } else {
        _tmp$2 = psl + 1 | 0;
        _tmp$3 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGsdE(self, outer) {
  const hash = outer.hash;
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      outer.psl = psl;
      outer.prev = self.tail;
      _M0MPB3Map20add__entry__to__tailGsdE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind$3;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGsdE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGsdE(self, idx, outer);
        return undefined;
      } else {
        _tmp$2 = psl + 1 | 0;
        _tmp$3 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGsbE(self, outer) {
  const hash = outer.hash;
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      outer.psl = psl;
      outer.prev = self.tail;
      _M0MPB3Map20add__entry__to__tailGsbE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind$3;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGsbE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGsbE(self, idx, outer);
        return undefined;
      } else {
        _tmp$2 = psl + 1 | 0;
        _tmp$3 = idx + 1 & self.capacity_mask;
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
  let _tmp$2 = old_head;
  while (true) {
    const x = _tmp$2;
    if (x === undefined) {
      return;
    } else {
      const _Some = x;
      const _e = _Some;
      const next_in_chain = _e.next;
      _e.next = undefined;
      _M0MPB3Map20rehash__place__entryGssE(self, _e);
      _tmp$2 = next_in_chain;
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
  let _tmp$2 = old_head;
  while (true) {
    const x = _tmp$2;
    if (x === undefined) {
      return;
    } else {
      const _Some = x;
      const _e = _Some;
      const next_in_chain = _e.next;
      _e.next = undefined;
      _M0MPB3Map20rehash__place__entryGsiE(self, _e);
      _tmp$2 = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map4growGisE(self) {
  const old_head = self.head;
  const new_capacity = self.capacity << 1;
  self.entries = $make_array_len_and_init(new_capacity, undefined);
  self.capacity = new_capacity;
  self.capacity_mask = new_capacity - 1 | 0;
  self.grow_at = _M0FPB21calc__grow__threshold(self.capacity);
  self.size = 0;
  self.head = undefined;
  self.tail = -1;
  let _tmp$2 = old_head;
  while (true) {
    const x = _tmp$2;
    if (x === undefined) {
      return;
    } else {
      const _Some = x;
      const _e = _Some;
      const next_in_chain = _e.next;
      _e.next = undefined;
      _M0MPB3Map20rehash__place__entryGisE(self, _e);
      _tmp$2 = next_in_chain;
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
  let _tmp$2 = old_head;
  while (true) {
    const x = _tmp$2;
    if (x === undefined) {
      return;
    } else {
      const _Some = x;
      const _e = _Some;
      const next_in_chain = _e.next;
      _e.next = undefined;
      _M0MPB3Map20rehash__place__entryGiiE(self, _e);
      _tmp$2 = next_in_chain;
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
  let _tmp$2 = old_head;
  while (true) {
    const x = _tmp$2;
    if (x === undefined) {
      return;
    } else {
      const _Some = x;
      const _e = _Some;
      const next_in_chain = _e.next;
      _e.next = undefined;
      _M0MPB3Map20rehash__place__entryGsdE(self, _e);
      _tmp$2 = next_in_chain;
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
  let _tmp$2 = old_head;
  while (true) {
    const x = _tmp$2;
    if (x === undefined) {
      return;
    } else {
      const _Some = x;
      const _e = _Some;
      const next_in_chain = _e.next;
      _e.next = undefined;
      _M0MPB3Map20rehash__place__entryGsbE(self, _e);
      _tmp$2 = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGssE(self, key, value, hash) {
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGssE(self);
        _tmp$2 = 0;
        _tmp$3 = hash & self.capacity_mask;
        continue;
      }
      const _bind$4 = self.tail;
      const _bind$5 = undefined;
      const entry = new _M0TPB5EntryGssE(_bind$4, _bind$5, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind$3;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGssE(self);
          _tmp$2 = 0;
          _tmp$3 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGssE(self, idx, _curr_entry);
        const _bind$4 = self.tail;
        const _bind$5 = undefined;
        const entry = new _M0TPB5EntryGssE(_bind$4, _bind$5, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp$2 = psl + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsiE(self, key, value, hash) {
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGsiE(self);
        _tmp$2 = 0;
        _tmp$3 = hash & self.capacity_mask;
        continue;
      }
      const _bind$4 = self.tail;
      const _bind$5 = undefined;
      const entry = new _M0TPB5EntryGsiE(_bind$4, _bind$5, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGsiE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind$3;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGsiE(self);
          _tmp$2 = 0;
          _tmp$3 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGsiE(self, idx, _curr_entry);
        const _bind$4 = self.tail;
        const _bind$5 = undefined;
        const entry = new _M0TPB5EntryGsiE(_bind$4, _bind$5, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsiE(self, idx, entry);
        return undefined;
      }
      _tmp$2 = psl + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGisE(self, key, value, hash) {
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGisE(self);
        _tmp$2 = 0;
        _tmp$3 = hash & self.capacity_mask;
        continue;
      }
      const _bind$4 = self.tail;
      const _bind$5 = undefined;
      const entry = new _M0TPB5EntryGisE(_bind$4, _bind$5, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGisE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind$3;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGisE(self);
          _tmp$2 = 0;
          _tmp$3 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGisE(self, idx, _curr_entry);
        const _bind$4 = self.tail;
        const _bind$5 = undefined;
        const entry = new _M0TPB5EntryGisE(_bind$4, _bind$5, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGisE(self, idx, entry);
        return undefined;
      }
      _tmp$2 = psl + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGiiE(self, key, value, hash) {
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGiiE(self);
        _tmp$2 = 0;
        _tmp$3 = hash & self.capacity_mask;
        continue;
      }
      const _bind$4 = self.tail;
      const _bind$5 = undefined;
      const entry = new _M0TPB5EntryGiiE(_bind$4, _bind$5, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGiiE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind$3;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGiiE(self);
          _tmp$2 = 0;
          _tmp$3 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGiiE(self, idx, _curr_entry);
        const _bind$4 = self.tail;
        const _bind$5 = undefined;
        const entry = new _M0TPB5EntryGiiE(_bind$4, _bind$5, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGiiE(self, idx, entry);
        return undefined;
      }
      _tmp$2 = psl + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, hash) {
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGssE(self);
        _tmp$2 = 0;
        _tmp$3 = hash & self.capacity_mask;
        continue;
      }
      const _bind$4 = self.tail;
      const _bind$5 = undefined;
      const entry = new _M0TPB5EntryGsRPC14json4JsonE(_bind$4, _bind$5, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind$3;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGssE(self);
          _tmp$2 = 0;
          _tmp$3 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGssE(self, idx, _curr_entry);
        const _bind$4 = self.tail;
        const _bind$5 = undefined;
        const entry = new _M0TPB5EntryGsRPC14json4JsonE(_bind$4, _bind$5, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp$2 = psl + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsdE(self, key, value, hash) {
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGsdE(self);
        _tmp$2 = 0;
        _tmp$3 = hash & self.capacity_mask;
        continue;
      }
      const _bind$4 = self.tail;
      const _bind$5 = undefined;
      const entry = new _M0TPB5EntryGsdE(_bind$4, _bind$5, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGsdE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind$3;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGsdE(self);
          _tmp$2 = 0;
          _tmp$3 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGsdE(self, idx, _curr_entry);
        const _bind$4 = self.tail;
        const _bind$5 = undefined;
        const entry = new _M0TPB5EntryGsdE(_bind$4, _bind$5, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsdE(self, idx, entry);
        return undefined;
      }
      _tmp$2 = psl + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsbE(self, key, value, hash) {
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGsbE(self);
        _tmp$2 = 0;
        _tmp$3 = hash & self.capacity_mask;
        continue;
      }
      const _bind$4 = self.tail;
      const _bind$5 = undefined;
      const entry = new _M0TPB5EntryGsbE(_bind$4, _bind$5, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGsbE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind$3;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGsbE(self);
          _tmp$2 = 0;
          _tmp$3 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGsbE(self, idx, _curr_entry);
        const _bind$4 = self.tail;
        const _bind$5 = undefined;
        const entry = new _M0TPB5EntryGsbE(_bind$4, _bind$5, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsbE(self, idx, entry);
        return undefined;
      }
      _tmp$2 = psl + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3setGssE(self, key, value) {
  _M0MPB3Map15set__with__hashGssE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsiE(self, key, value) {
  _M0MPB3Map15set__with__hashGsiE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGisE(self, key, value) {
  _M0MPB3Map15set__with__hashGisE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
}
function _M0MPB3Map3setGiiE(self, key, value) {
  _M0MPB3Map15set__with__hashGiiE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPC14json4JsonE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsdE(self, key, value) {
  _M0MPB3Map15set__with__hashGsdE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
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
  const m$2 = _M0FPB8new__mapGssE(capacity$2);
  const _bind$3 = arr.end - arr.start | 0;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGssE(m$2, e._0, e._1);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m$2;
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
  const m$2 = _M0FPB8new__mapGsiE(capacity$2);
  const _bind$3 = arr.end - arr.start | 0;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsiE(m$2, e._0, e._1);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m$2;
}
function _M0MPB3Map3MapGisE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m$2 = _M0FPB8new__mapGisE(capacity$2);
  const _bind$3 = arr.end - arr.start | 0;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGisE(m$2, e._0, e._1);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m$2;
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
  const m$2 = _M0FPB8new__mapGiiE(capacity$2);
  const _bind$3 = arr.end - arr.start | 0;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGiiE(m$2, e._0, e._1);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m$2;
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
  const m$2 = _M0FPB8new__mapGssE(capacity$2);
  const _bind$3 = arr.end - arr.start | 0;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsRPC14json4JsonE(m$2, e._0, e._1);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m$2;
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
  const m$2 = _M0FPB8new__mapGsdE(capacity$2);
  const _bind$3 = arr.end - arr.start | 0;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsdE(m$2, e._0, e._1);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m$2;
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
  const m$2 = _M0FPB8new__mapGsbE(capacity$2);
  const _bind$3 = arr.end - arr.start | 0;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsbE(m$2, e._0, e._1);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m$2;
}
function _M0MPB3Map3getGssE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      return undefined;
    } else {
      const _Some = _bind$3;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return _entry.value;
      }
      if (i > _entry.psl) {
        return undefined;
      }
      _tmp$2 = i + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3getGiiE(self, key) {
  const hash = _M0IPC13int3IntPB4Hash4hash(key);
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      return undefined;
    } else {
      const _Some = _bind$3;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return _entry.value;
      }
      if (i > _entry.psl) {
        return undefined;
      }
      _tmp$2 = i + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3getGisE(self, key) {
  const hash = _M0IPC13int3IntPB4Hash4hash(key);
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      return undefined;
    } else {
      const _Some = _bind$3;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return _entry.value;
      }
      if (i > _entry.psl) {
        return undefined;
      }
      _tmp$2 = i + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3getGsiE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      return undefined;
    } else {
      const _Some = _bind$3;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return _entry.value;
      }
      if (i > _entry.psl) {
        return undefined;
      }
      _tmp$2 = i + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3getGsdE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      return _M0DTPC16option6OptionGdE4None__;
    } else {
      const _Some = _bind$3;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return new _M0DTPC16option6OptionGdE4Some(_entry.value);
      }
      if (i > _entry.psl) {
        return _M0DTPC16option6OptionGdE4None__;
      }
      _tmp$2 = i + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map8containsGsRPC14json4JsonE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      return false;
    } else {
      const _Some = _bind$3;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return true;
      }
      if (i > _entry.psl) {
        return false;
      }
      _tmp$2 = i + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map8containsGsbE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      return false;
    } else {
      const _Some = _bind$3;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return true;
      }
      if (i > _entry.psl) {
        return false;
      }
      _tmp$2 = i + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map13remove__entryGsdE(self, entry) {
  const _bind$3 = entry.prev;
  if (_bind$3 === -1) {
    self.head = entry.next;
  } else {
    const _tmp$2 = self.entries;
    const _p = _bind$3 >>> 0 < _tmp$2.length ? _tmp$2[_bind$3] : $oob();
    let _tmp$3;
    if (_p === undefined) {
      _tmp$3 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$3 = _p$2;
    }
    _tmp$3.next = entry.next;
  }
  const _bind$4 = entry.next;
  if (_bind$4 === undefined) {
    self.tail = entry.prev;
    return;
  } else {
    const _Some = _bind$4;
    const _next = _Some;
    _next.prev = entry.prev;
    return;
  }
}
function _M0MPB3Map13remove__entryGsbE(self, entry) {
  const _bind$3 = entry.prev;
  if (_bind$3 === -1) {
    self.head = entry.next;
  } else {
    const _tmp$2 = self.entries;
    const _p = _bind$3 >>> 0 < _tmp$2.length ? _tmp$2[_bind$3] : $oob();
    let _tmp$3;
    if (_p === undefined) {
      _tmp$3 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$3 = _p$2;
    }
    _tmp$3.next = entry.next;
  }
  const _bind$4 = entry.next;
  if (_bind$4 === undefined) {
    self.tail = entry.prev;
    return;
  } else {
    const _Some = _bind$4;
    const _next = _Some;
    _next.prev = entry.prev;
    return;
  }
}
function _M0MPB3Map11shift__backGsdE(self, idx) {
  let _tmp$2 = idx;
  while (true) {
    const cur = _tmp$2;
    const next = cur + 1 & self.capacity_mask;
    _L: {
      const _bind$3 = self.entries[next];
      if (_bind$3 === undefined) {
        break _L;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        const _x$2 = _x.psl;
        if (_x$2 === 0) {
          break _L;
        } else {
          _x.psl = _x.psl - 1 | 0;
          _M0MPB3Map10set__entryGsdE(self, _x, cur);
          _tmp$2 = next;
          continue;
        }
      }
    }
    self.entries[cur] = undefined;
    return;
  }
}
function _M0MPB3Map11shift__backGsbE(self, idx) {
  let _tmp$2 = idx;
  while (true) {
    const cur = _tmp$2;
    const next = cur + 1 & self.capacity_mask;
    _L: {
      const _bind$3 = self.entries[next];
      if (_bind$3 === undefined) {
        break _L;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        const _x$2 = _x.psl;
        if (_x$2 === 0) {
          break _L;
        } else {
          _x.psl = _x.psl - 1 | 0;
          _M0MPB3Map10set__entryGsbE(self, _x, cur);
          _tmp$2 = next;
          continue;
        }
      }
    }
    self.entries[cur] = undefined;
    return;
  }
}
function _M0MPB3Map18remove__with__hashGsdE(self, key, hash) {
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      return;
    } else {
      const _Some = _bind$3;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        _M0MPB3Map13remove__entryGsdE(self, _entry);
        _M0MPB3Map11shift__backGsdE(self, idx);
        self.size = self.size - 1 | 0;
        return;
      }
      if (i > _entry.psl) {
        return;
      }
      _tmp$2 = i + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map18remove__with__hashGsbE(self, key, hash) {
  let _tmp$2 = 0;
  let _tmp$3 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp$2;
    const idx = _tmp$3;
    const _bind$3 = self.entries[idx];
    if (_bind$3 === undefined) {
      return;
    } else {
      const _Some = _bind$3;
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
      _tmp$2 = i + 1 | 0;
      _tmp$3 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map6removeGsdE(self, key) {
  _M0MPB3Map18remove__with__hashGsdE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsbE(self, key) {
  _M0MPB3Map18remove__with__hashGsbE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPC15array10FixedArray12fill_2einnerGORPB5EntryGsbEE(self, value, start, end) {
  const array_length = self.length;
  if (array_length > 0) {
    if (start >= 0 && start < array_length) {
      let length;
      if (end === undefined) {
        length = array_length - start | 0;
      } else {
        const _Some = end;
        const _e = _Some;
        length = _e >= start && _e <= array_length ? _e - start | 0 : $panic();
      }
      self.fill(value, start, start + length);
      return;
    } else {
      $panic();
      return;
    }
  } else {
    return;
  }
}
function _M0MPB3Map5clearGsdE(self) {
  _M0MPC15array10FixedArray12fill_2einnerGORPB5EntryGsbEE(self.entries, undefined, 0, undefined);
  self.size = 0;
  self.head = undefined;
  self.tail = -1;
}
function _M0MPB3Map5clearGsbE(self) {
  _M0MPC15array10FixedArray12fill_2einnerGORPB5EntryGsbEE(self.entries, undefined, 0, undefined);
  self.size = 0;
  self.head = undefined;
  self.tail = -1;
}
function _M0MPB3Map4iterGsRPC14json4JsonE(self) {
  const curr_entry = new _M0TPB8MutLocalGORPB5EntryGsRPC14json4JsonEE(self.head);
  const len = self.size;
  const remaining = new _M0TPB8MutLocalGiE(len);
  return _M0MPB4Iter4IterGUsRPC14json4JsonEE(() => {
    _L: {
      if (remaining.val > 0) {
        const _bind$3 = curr_entry.val;
        if (_bind$3 === undefined) {
          break _L;
        } else {
          const _Some = _bind$3;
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
  const _bind$3 = self.length;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < _bind$3) {
      acc = (acc >>> 0) + (4 >>> 0) | 0;
      const v = self.charCodeAt(i);
      acc = _M0FPB13consume4__acc(acc, v);
      _tmp$2 = i + 1 | 0;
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
function _M0MPC16double6Double5floor(_tmp$2) {
  return Math.floor(_tmp$2);
}
function _M0IPC16double6DoublePB4Show10to__string(self) {
  return String(self);
}
function _M0MPC15array12MutArrayView4swapGiE(arr, i, j) {
  const temp = arr.buf[arr.start + i | 0];
  arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
  arr.buf[arr.start + j | 0] = temp;
}
function _M0MPC15array12MutArrayView5sliceGiE(arr, start, end) {
  const _bind$3 = arr.end - arr.start | 0;
  if (start < 0 || (start > end || end > _bind$3)) {
    $panic();
  }
  return new _M0TPB12MutArrayViewGiE(arr.buf, start + arr.start | 0, end + arr.start | 0);
}
function _M0MPC15array5Array6removeGsE(self, index) {
  if (index >= 0 && index < self.len) {
    const value = self.buf[index];
    _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(self.buf, index, self.buf, index + 1 | 0, (self.len - index | 0) - 1 | 0);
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
function _M0MPC15array12MutArrayView14rev__in__placeGiE(arr) {
  const len = arr.end - arr.start | 0;
  if (2 === 0) {
    $panic();
  }
  const mid_len = len / 2 | 0;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < mid_len) {
      const j = (len - i | 0) - 1 | 0;
      const temp = arr.buf[arr.start + i | 0];
      arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
      arr.buf[arr.start + j | 0] = temp;
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB17fixed__get__limit(len) {
  let _tmp$2 = len;
  let _tmp$3 = 0;
  while (true) {
    const len$2 = _tmp$2;
    const limit = _tmp$3;
    if (len$2 > 0) {
      if (2 === 0) {
        $panic();
      }
      _tmp$2 = len$2 / 2 | 0;
      _tmp$3 = limit + 1 | 0;
      continue;
    } else {
      return limit;
    }
  }
}
function _M0FPB23fixed__bubble__sort__byGiE(arr, cmp) {
  const _bind$3 = arr.end - arr.start | 0;
  let _tmp$2 = 1;
  while (true) {
    const i = _tmp$2;
    if (i < _bind$3) {
      let _tmp$3 = i;
      while (true) {
        const j = _tmp$3;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGiE(arr, j, j - 1 | 0);
          _tmp$3 = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB24fixed__choose__pivot__byN7sort__2S1826GiE(_env, a, b) {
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
function _M0FPB24fixed__choose__pivot__byN7sort__3S1827GiE(_env, a, b, c) {
  _M0FPB24fixed__choose__pivot__byN7sort__2S1826GiE(_env, a, b);
  _M0FPB24fixed__choose__pivot__byN7sort__2S1826GiE(_env, b, c);
  _M0FPB24fixed__choose__pivot__byN7sort__2S1826GiE(_env, a, b);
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
      _M0FPB24fixed__choose__pivot__byN7sort__3S1827GiE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S1827GiE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S1827GiE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB24fixed__choose__pivot__byN7sort__3S1827GiE(_env, a, b, c);
  }
  if (swaps.val === 12) {
    _M0MPC15array12MutArrayView14rev__in__placeGiE(arr);
    return { _0: (len - b | 0) - 1 | 0, _1: true };
  } else {
    return { _0: b, _1: swaps.val === 0 };
  }
}
function _M0FPB21fixed__sift__down__byGiE(arr, index, cmp) {
  const len = arr.end - arr.start | 0;
  let _tmp$2 = index;
  let _tmp$3 = (Math.imul(index, 2) | 0) + 1 | 0;
  while (true) {
    const index$2 = _tmp$2;
    const child = _tmp$3;
    if (child < len) {
      const child$2 = (child + 1 | 0) < len && cmp(arr.buf[arr.start + child | 0], arr.buf[arr.start + (child + 1 | 0) | 0]) < 0 ? child + 1 | 0 : child;
      if (cmp(arr.buf[arr.start + index$2 | 0], arr.buf[arr.start + child$2 | 0]) >= 0) {
        return undefined;
      }
      _M0MPC15array12MutArrayView4swapGiE(arr, index$2, child$2);
      _tmp$2 = child$2;
      _tmp$3 = (Math.imul(child$2, 2) | 0) + 1 | 0;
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
  const _bind$3 = len / 2 | 0;
  let _tmp$2 = _bind$3 - 1 | 0;
  let _tmp$3 = _bind$3 > 0;
  while (true) {
    const i = _tmp$2;
    const _more = _tmp$3;
    if (_more) {
      _M0FPB21fixed__sift__down__byGiE(arr, i, cmp);
      _tmp$2 = i - 1 | 0;
      _tmp$3 = i > 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$4 = len - 1 | 0;
  let _tmp$5 = len > 1;
  while (true) {
    const i = _tmp$4;
    const _more = _tmp$5;
    if (_more) {
      _M0MPC15array12MutArrayView4swapGiE(arr, 0, i);
      _M0FPB21fixed__sift__down__byGiE(_M0MPC15array12MutArrayView5sliceGiE(arr, 0, i), 0, cmp);
      _tmp$4 = i - 1 | 0;
      _tmp$5 = i > 1;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB20fixed__partition__byGiE(arr, cmp, pivot_index) {
  _M0MPC15array12MutArrayView4swapGiE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
  const pivot = arr.buf[arr.start + ((arr.end - arr.start | 0) - 1 | 0) | 0];
  const _bind$3 = (arr.end - arr.start | 0) - 1 | 0;
  let _tmp$2 = 0;
  let _tmp$3 = 0;
  let _tmp$4 = true;
  while (true) {
    const j = _tmp$2;
    const i = _tmp$3;
    const partitioned = _tmp$4;
    if (j < _bind$3) {
      if (cmp(arr.buf[arr.start + j | 0], pivot) < 0) {
        if (i !== j) {
          _M0MPC15array12MutArrayView4swapGiE(arr, i, j);
          _tmp$2 = j + 1 | 0;
          _tmp$3 = i + 1 | 0;
          _tmp$4 = false;
          continue;
        } else {
          _tmp$2 = j + 1 | 0;
          _tmp$3 = i + 1 | 0;
          continue;
        }
      } else {
        _tmp$2 = j + 1 | 0;
        continue;
      }
    } else {
      _M0MPC15array12MutArrayView4swapGiE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
      return { _0: i, _1: partitioned };
    }
  }
}
function _M0FPB28fixed__try__bubble__sort__byGiE(arr, cmp) {
  const _bind$3 = arr.end - arr.start | 0;
  let _tmp$2 = 1;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$2;
    const tries = _tmp$3;
    if (i < _bind$3) {
      let sorted;
      let _tmp$4 = i;
      let _tmp$5 = true;
      while (true) {
        const j = _tmp$4;
        const sorted$2 = _tmp$5;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGiE(arr, j, j - 1 | 0);
          _tmp$4 = j - 1 | 0;
          _tmp$5 = false;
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
        _tmp$2 = i + 1 | 0;
        _tmp$3 = tries$2;
        continue;
      } else {
        _tmp$2 = i + 1 | 0;
        continue;
      }
    } else {
      return true;
    }
  }
}
function _M0FPB22fixed__quick__sort__byGiE(arr, cmp, pred, limit) {
  let _tmp$2 = limit;
  let _tmp$3 = arr;
  let _tmp$4 = pred;
  let _tmp$5 = true;
  let _tmp$6 = true;
  while (true) {
    const limit$2 = _tmp$2;
    const arr$2 = _tmp$3;
    const pred$2 = _tmp$4;
    const was_partitioned = _tmp$5;
    const balanced = _tmp$6;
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
    const _bind$3 = _M0FPB24fixed__choose__pivot__byGiE(arr$2, cmp);
    const _pivot_index = _bind$3._0;
    const _likely_sorted = _bind$3._1;
    if (was_partitioned && (balanced && _likely_sorted)) {
      if (_M0FPB28fixed__try__bubble__sort__byGiE(arr$2, cmp)) {
        return undefined;
      }
    }
    const _bind$4 = _M0FPB20fixed__partition__byGiE(arr$2, cmp, _pivot_index);
    const _pivot = _bind$4._0;
    const _partitioned = _bind$4._1;
    const _p = len - _pivot | 0;
    const _tmp$7 = _pivot > _p ? _p : _pivot;
    if (8 === 0) {
      $panic();
    }
    const balanced$2 = _tmp$7 >= (len / 8 | 0);
    const limit$3 = !balanced$2 ? limit$2 - 1 | 0 : limit$2;
    if (pred$2 === undefined) {
    } else {
      const _Some = pred$2;
      const _p$2 = _Some;
      if (cmp(_p$2, arr$2.buf[arr$2.start + _pivot | 0]) === 0) {
        let i;
        let _tmp$8 = _pivot;
        while (true) {
          const i$2 = _tmp$8;
          if (i$2 < len && cmp(_p$2, arr$2.buf[arr$2.start + i$2 | 0]) === 0) {
            _tmp$8 = i$2 + 1 | 0;
            continue;
          } else {
            i = i$2;
            break;
          }
        }
        _tmp$2 = limit$3;
        _tmp$3 = _M0MPC15array12MutArrayView5sliceGiE(arr$2, i, len);
        _tmp$5 = _partitioned;
        _tmp$6 = balanced$2;
        continue;
      }
    }
    const left = _M0MPC15array12MutArrayView5sliceGiE(arr$2, 0, _pivot);
    const right = _M0MPC15array12MutArrayView5sliceGiE(arr$2, _pivot + 1 | 0, len);
    if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
      _M0FPB22fixed__quick__sort__byGiE(left, cmp, pred$2, limit$3);
      _tmp$2 = limit$3;
      _tmp$3 = right;
      _tmp$4 = arr$2.buf[arr$2.start + _pivot | 0];
      _tmp$5 = _partitioned;
      _tmp$6 = balanced$2;
      continue;
    } else {
      _M0FPB22fixed__quick__sort__byGiE(right, cmp, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
      _tmp$2 = limit$3;
      _tmp$3 = left;
      _tmp$5 = _partitioned;
      _tmp$6 = balanced$2;
      continue;
    }
  }
}
function _M0MPC15array12MutArrayView8sort__byGiE(self, cmp) {
  _M0FPB22fixed__quick__sort__byGiE(self, cmp, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
}
function _M0MPC15array5Array8sort__byGiE(self, cmp) {
  const _bind$3 = self.len;
  _M0MPC15array12MutArrayView8sort__byGiE(new _M0TPB12MutArrayViewGiE(self.buf, 0, _bind$3), cmp);
}
function _M0MPC15array5Array3popGsE(self) {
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
function _M0MPC15array5Array5clearGsE(self) {
  if (0 <= self.len) {
    self.len = 0;
    return;
  } else {
    $panic();
    return;
  }
}
function _M0MPC15array5Array4joinGsE(self, separator) {
  return _M0MPC15array9ArrayView4joinGsE(new _M0TPB9ArrayViewGsE(self.buf, 0, self.len), separator);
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
  let _tmp$2 = self;
  let _tmp$3 = init;
  let _tmp$4 = 0;
  while (true) {
    const str = _tmp$2;
    const ret = _tmp$3;
    const len = _tmp$4;
    _L: {
      if ((str.end - str.start | 0) >= 1) {
        const _x = str.str.charCodeAt(str.start);
        if (_x >= 48 && _x <= 57) {
          const _x$2 = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
          _tmp$2 = _x$2;
          _tmp$3 = f(_x - 48 | 0, ret);
          _tmp$4 = len + 1 | 0;
          continue;
        } else {
          if (_x === 95) {
            const _x$2 = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
            _tmp$2 = _x$2;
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
  let _tmp$2 = s;
  let _tmp$3 = x;
  let _tmp$4 = 0;
  while (true) {
    const s$2 = _tmp$2;
    const x$2 = _tmp$3;
    const len = _tmp$4;
    let s$3;
    _L: {
      if ((s$2.end - s$2.start | 0) >= 1) {
        const _x = s$2.str.charCodeAt(s$2.start);
        if (_x >= 48 && _x <= 57) {
          const _x$2 = new _M0TPC16string10StringView(s$2.str, s$2.start + 1 | 0, s$2.end);
          if (BigInt.asUintN(64, x$2) < BigInt.asUintN(64, _M0FPC28internal7strconv17min__19digit__int)) {
            _tmp$2 = _x$2;
            _tmp$3 = BigInt.asUintN(64, BigInt.asUintN(64, x$2 * 10n) + BigInt.asUintN(64, BigInt((_x - 48 | 0) >>> 0)));
            _tmp$4 = len + 1 | 0;
            continue;
          } else {
            s$3 = s$2;
            break _L;
          }
        } else {
          if (_x === 95) {
            const _x$2 = new _M0TPC16string10StringView(s$2.str, s$2.start + 1 | 0, s$2.end);
            _tmp$2 = _x$2;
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
      const _bind$3 = s$2;
      if ((_bind$3.end - _bind$3.start | 0) >= 1) {
        const _x = _bind$3.str.charCodeAt(_bind$3.start);
        switch (_x) {
          case 43: {
            const _x$2 = new _M0TPC16string10StringView(_bind$3.str, _bind$3.start + 1 | 0, _bind$3.end);
            rest = _x$2;
            ch = _x;
            break _L$2;
          }
          case 45: {
            const _x$3 = new _M0TPC16string10StringView(_bind$3.str, _bind$3.start + 1 | 0, _bind$3.end);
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
    const _bind$3 = s$2;
    if ((_bind$3.end - _bind$3.start | 0) >= 1) {
      const _x = _bind$3.str.charCodeAt(_bind$3.start);
      if (_x >= 48 && _x <= 57) {
        const _bind$4 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS2024, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
        const _s = _bind$4._0;
        const _exp_num = _bind$4._1;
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
  const _bind$3 = _M0FPC28internal7strconv13parse__digits(s$2, 0n);
  const _s = _bind$3._0;
  const _mantissa = _bind$3._1;
  const _consumed = _bind$3._2;
  let mantissa = _mantissa;
  let s$3 = _s;
  let n_digits = _consumed;
  let n_after_dot = 0;
  let exponent = 0n;
  const _bind$4 = s$3;
  if ((_bind$4.end - _bind$4.start | 0) >= 1) {
    const _x = _bind$4.str.charCodeAt(_bind$4.start);
    if (_x === 46) {
      const _x$2 = new _M0TPC16string10StringView(_bind$4.str, _bind$4.start + 1 | 0, _bind$4.end);
      s$3 = _x$2;
      const _bind$5 = _M0FPC28internal7strconv13parse__digits(s$3, mantissa);
      const _new_s = _bind$5._0;
      const _new_mantissa = _bind$5._1;
      const _consumed_digit = _bind$5._2;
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
      const _bind$5 = s$3;
      if ((_bind$5.end - _bind$5.start | 0) >= 1) {
        const _x = _bind$5.str.charCodeAt(_bind$5.start);
        switch (_x) {
          case 101: {
            const _x$2 = new _M0TPC16string10StringView(_bind$5.str, _bind$5.start + 1 | 0, _bind$5.end);
            rest = _x$2;
            break _L$3;
          }
          case 69: {
            const _x$3 = new _M0TPC16string10StringView(_bind$5.str, _bind$5.start + 1 | 0, _bind$5.end);
            rest = _x$3;
            break _L$3;
          }
        }
      }
      break _L$2;
    }
    const _bind$5 = _M0FPC28internal7strconv17parse__scientific(rest);
    let _bind$6;
    if (_bind$5 === undefined) {
      return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(undefined);
    } else {
      const _Some = _bind$5;
      _bind$6 = _Some;
    }
    const _new_s = _bind$6._0;
    const _exp_number_val = _bind$6._1;
    s$3 = _new_s;
    exp_number = _exp_number_val;
    exponent = BigInt.asUintN(64, exponent + exp_number);
  }
  const _bind$5 = s$3;
  if ((_bind$5.end - _bind$5.start | 0) === 0) {
    if (n_digits <= 19) {
      return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(new _M0TPC28internal7strconv6Number(exponent, mantissa, negative, false));
    }
    n_digits = n_digits - 19 | 0;
    let many_digits = false;
    let _tmp$2 = s.str;
    let _tmp$3 = s.start;
    let _tmp$4 = s.end;
    _L$3: while (true) {
      const s_str = _tmp$2;
      const s_start = _tmp$3;
      const s_end = _tmp$4;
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
        const _tmp$5 = n_digits;
        if (2 === 0) {
          $panic();
        }
        n_digits = _tmp$5 - ((ch - 46 | 0) / 2 | 0) | 0;
        _tmp$2 = rest$2.str;
        _tmp$3 = rest$2.start;
        _tmp$4 = rest$2.end;
        continue;
      }
      break;
    }
    if (n_digits > 0) {
      many_digits = true;
      mantissa = 0n;
      const _bind$6 = _M0FPC28internal7strconv20try__parse__19digits(s, mantissa);
      const _s$2 = _bind$6._0;
      const _new_mantissa = _bind$6._1;
      const _consumed_digit = _bind$6._2;
      mantissa = _new_mantissa;
      let _tmp$5;
      if (BigInt.asUintN(64, mantissa) >= BigInt.asUintN(64, _M0FPC28internal7strconv17min__19digit__int)) {
        _tmp$5 = _consumed_digit;
      } else {
        if (_M0MPC16string6String24char__length__ge_2einner(_s$2.str, 1, _s$2.start, _s$2.end)) {
          const _tmp$6 = _s$2.str;
          const _bind$7 = _M0MPC16string6String29offset__of__nth__char_2einner(_s$2.str, 1, _s$2.start, _s$2.end);
          let _tmp$7;
          if (_bind$7 === undefined) {
            _tmp$7 = _s$2.end;
          } else {
            const _Some = _bind$7;
            _tmp$7 = _Some;
          }
          const _x = new _M0TPC16string10StringView(_tmp$6, _tmp$7, _s$2.end);
          const _bind$8 = _M0FPC28internal7strconv20try__parse__19digits(_x, mantissa);
          const _new_mantissa$2 = _bind$8._1;
          const _consumed_digit$2 = _bind$8._2;
          mantissa = _new_mantissa$2;
          _tmp$5 = _consumed_digit$2;
        } else {
          return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(undefined);
        }
      }
      exponent = BigInt.asUintN(64, BigInt(_tmp$5));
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
  const _bind$3 = _accept_state_308;
  switch (_bind$3) {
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
    return _M0FPC28internal7strconv12checked__mulN6constrS2152;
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
      const _bind$3 = _accept_state_227;
      switch (_bind$3) {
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
    let _tmp$2 = rest$2.str;
    let _tmp$3 = rest$2.start;
    let _tmp$4 = rest$2.end;
    let _tmp$5 = allow_underscore;
    let _tmp$6 = false;
    while (true) {
      const rest_str = _tmp$2;
      const rest_start = _tmp$3;
      const rest_end = _tmp$4;
      const allow_underscore$2 = _tmp$5;
      const follow_underscore = _tmp$6;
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
                                      const _bind$3 = _M0MPC16string6String29offset__of__nth__char_2einner(rest_str, 1, rest_start, rest_end);
                                      let _tmp$7;
                                      if (_bind$3 === undefined) {
                                        _tmp$7 = rest_end;
                                      } else {
                                        const _Some = _bind$3;
                                        _tmp$7 = _Some;
                                      }
                                      const _x$2 = new _M0TPC16string10StringView(rest_str, _tmp$7, rest_end);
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
                          const _bind$3 = rest_start + 1 | 0;
                          _tmp$3 = _bind$3;
                          _tmp$5 = false;
                          _tmp$6 = true;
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
                                      const _bind$3 = _M0MPC16string6String29offset__of__nth__char_2einner(rest_str, 1, rest_start, rest_end);
                                      let _tmp$7;
                                      if (_bind$3 === undefined) {
                                        _tmp$7 = rest_end;
                                      } else {
                                        const _Some = _bind$3;
                                        _tmp$7 = _Some;
                                      }
                                      const _x$2 = new _M0TPC16string10StringView(rest_str, _tmp$7, rest_end);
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
                _tmp$2 = rest$6.str;
                _tmp$3 = rest$6.start;
                _tmp$4 = rest$6.end;
                _tmp$5 = true;
                _tmp$6 = false;
                continue;
              }
              _tmp$2 = rest$5.str;
              _tmp$3 = rest$5.start;
              _tmp$4 = rest$5.end;
              _tmp$5 = true;
              _tmp$6 = false;
              continue;
            }
            return false;
          }
          _tmp$2 = rest$4.str;
          _tmp$3 = rest$4.start;
          _tmp$4 = rest$4.end;
          _tmp$5 = false;
          _tmp$6 = false;
          continue;
        }
        return false;
      }
      _tmp$2 = rest$3.str;
      _tmp$3 = rest$3.start;
      _tmp$4 = rest$3.end;
      _tmp$5 = false;
      _tmp$6 = false;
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
    let _tmp$2;
    if (self.digits_num > 0) {
      const _tmp$3 = self.digits;
      const _tmp$4 = self.digits_num - 1 | 0;
      _tmp$2 = (_tmp$4 >>> 0 < _tmp$3.length ? _tmp$3[_tmp$4] : $oob()) === 0;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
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
  let _tmp$2 = rest;
  while (true) {
    const rest$3 = _tmp$2;
    let rest$4;
    _L$2: {
      _L$3: {
        if ((rest$3.end - rest$3.start | 0) >= 1) {
          const _x = rest$3.str.charCodeAt(rest$3.start);
          if (_x === 95) {
            const _x$2 = new _M0TPC16string10StringView(rest$3.str, rest$3.start + 1 | 0, rest$3.end);
            _tmp$2 = _x$2;
            continue;
          } else {
            if (_x === 46) {
              const _x$2 = new _M0TPC16string10StringView(rest$3.str, rest$3.start + 1 | 0, rest$3.end);
              if (!has_dp) {
                has_dp = true;
                d.decimal_point = d.digits_num;
                _tmp$2 = _x$2;
                continue;
              } else {
                const _bind$3 = _M0FPC28internal7strconv11syntax__errGuE();
                if (_bind$3.$tag === 1) {
                  const _ok = _bind$3;
                  _ok._0;
                } else {
                  return _bind$3;
                }
              }
            } else {
              if (_x >= 48 && _x <= 57) {
                const _x$2 = new _M0TPC16string10StringView(rest$3.str, rest$3.start + 1 | 0, rest$3.end);
                has_digits = true;
                if (_x === 48 && d.digits_num === 0) {
                  d.decimal_point = d.decimal_point - 1 | 0;
                  _tmp$2 = _x$2;
                  continue;
                }
                if (d.digits_num < d.digits.length) {
                  const _tmp$3 = d.digits;
                  const _tmp$4 = d.digits_num;
                  if (_tmp$4 >>> 0 < _tmp$3.length) {
                    _tmp$3[_tmp$4] = (_x - 48 | 0) & 255;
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
                _tmp$2 = _x$2;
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
              let _tmp$3 = rest$5;
              while (true) {
                const rest$7 = _tmp$3;
                let rest$8;
                _L$6: {
                  if ((rest$7.end - rest$7.start | 0) >= 1) {
                    const _x$2 = rest$7.str.charCodeAt(rest$7.start);
                    if (_x$2 === 95) {
                      const _x$3 = new _M0TPC16string10StringView(rest$7.str, rest$7.start + 1 | 0, rest$7.end);
                      _tmp$3 = _x$3;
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
                        _tmp$3 = _x$3;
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
        const _bind$3 = _M0FPC28internal7strconv11syntax__errGRPC16string10StringViewE();
        if (_bind$3.$tag === 1) {
          const _ok = _bind$3;
          rest$3 = _ok._0;
        } else {
          return _bind$3;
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
  let _tmp$2;
  const _tmp$3 = self.digits;
  if ((d >>> 0 < _tmp$3.length ? _tmp$3[d] : $oob()) === 5) {
    _tmp$2 = (d + 1 | 0) === self.digits_num;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    if (self.truncated) {
      return true;
    }
    let _tmp$4;
    if (d > 0) {
      const _tmp$5 = self.digits;
      const _tmp$6 = d - 1 | 0;
      if (2 === 0) {
        $panic();
      }
      _tmp$4 = ((_tmp$6 >>> 0 < _tmp$5.length ? _tmp$5[_tmp$6] : $oob()) % 2 | 0) !== 0;
    } else {
      _tmp$4 = false;
    }
    return _tmp$4;
  }
  const _tmp$4 = self.digits;
  return (d >>> 0 < _tmp$4.length ? _tmp$4[d] : $oob()) >= 5;
}
function _M0MPC28internal7strconv7Decimal16rounded__integer(self) {
  if (self.decimal_point > 20) {
    return 18446744073709551615n;
  }
  let _tmp$2 = 0n;
  let _tmp$3 = 0;
  while (true) {
    const n = _tmp$2;
    const i = _tmp$3;
    if (i < self.decimal_point && i < self.digits_num) {
      const _tmp$4 = BigInt.asUintN(64, n * 10n);
      const _tmp$5 = self.digits;
      const _p = i >>> 0 < _tmp$5.length ? _tmp$5[i] : $oob();
      _tmp$2 = BigInt.asUintN(64, _tmp$4 + BigInt.asUintN(64, BigInt(_p)));
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      let n$2;
      let _tmp$4 = n;
      let _tmp$5 = i;
      while (true) {
        const n$3 = _tmp$4;
        const i$2 = _tmp$5;
        if (i$2 < self.decimal_point) {
          _tmp$4 = BigInt.asUintN(64, n$3 * 10n);
          _tmp$5 = i$2 + 1 | 0;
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
  const _bind$3 = cheat_num.length;
  let less;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < _bind$3) {
      const code_unit = cheat_num.charCodeAt(i);
      if (i >= self.digits_num) {
        less = true;
        break;
      }
      const d = code_unit - 48 | 0;
      const _tmp$3 = self.digits;
      if ((i >>> 0 < _tmp$3.length ? _tmp$3[i] : $oob()) !== d) {
        const _tmp$4 = self.digits;
        less = (i >>> 0 < _tmp$4.length ? _tmp$4[i] : $oob()) < d;
        break;
      }
      _tmp$2 = i + 1 | 0;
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
      const _tmp$2 = self.digits;
      const _tmp$3 = read_index;
      const _p = _tmp$3 >>> 0 < _tmp$2.length ? _tmp$2[_tmp$3] : $oob();
      const d = BigInt.asUintN(64, BigInt(_p));
      acc = BigInt.asUintN(64, acc + BigInt.asUintN(64, d << BigInt(s & 63)));
      if (10n === 0n) {
        $panic();
      }
      const quo = BigInt.asUintN(64, BigInt.asIntN(64, acc) / BigInt.asIntN(64, 10n));
      const rem = Number(BigInt.asIntN(32, BigInt.asUintN(64, acc - BigInt.asUintN(64, quo * 10n)))) | 0;
      write_index = write_index - 1 | 0;
      if (write_index < self.digits.length) {
        const _tmp$4 = self.digits;
        const _tmp$5 = write_index;
        if (_tmp$5 >>> 0 < _tmp$4.length) {
          _tmp$4[_tmp$5] = rem & 255;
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
        const _tmp$2 = self.digits;
        const _tmp$3 = write_index;
        if (_tmp$3 >>> 0 < _tmp$2.length) {
          _tmp$2[_tmp$3] = rem & 255;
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
      const _tmp$2 = self.digits;
      const _tmp$3 = read_index;
      const d = _tmp$3 >>> 0 < _tmp$2.length ? _tmp$2[_tmp$3] : $oob();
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
      const _tmp$2 = self.digits;
      const _tmp$3 = write_index;
      if (_tmp$3 >>> 0 < _tmp$2.length) {
        _tmp$2[_tmp$3] = (Number(BigInt.asIntN(32, out)) | 0) & 255;
      } else {
        $oob();
      }
      write_index = write_index + 1 | 0;
      acc = BigInt.asUintN(64, acc & mask);
      const _tmp$4 = self.digits;
      const _tmp$5 = read_index;
      const d = _tmp$5 >>> 0 < _tmp$4.length ? _tmp$4[_tmp$5] : $oob();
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
        const _tmp$2 = self.digits;
        const _tmp$3 = write_index;
        if (_tmp$3 >>> 0 < _tmp$2.length) {
          _tmp$2[_tmp$3] = (Number(BigInt.asIntN(32, out)) | 0) & 255;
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
    const _bind$3 = _M0FPC28internal7strconv10range__errGuE();
    if (_bind$3.$tag === 1) {
      const _ok = _bind$3;
      _ok._0;
    } else {
      return _bind$3;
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
    let _tmp$2;
    if (self.decimal_point < 0) {
      _tmp$2 = true;
    } else {
      let _tmp$3;
      if (self.decimal_point === 0) {
        const _tmp$4 = self.digits;
        _tmp$3 = (0 >>> 0 < _tmp$4.length ? _tmp$4[0] : $oob()) < 5;
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    }
    if (_tmp$2) {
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
    const _bind$3 = _M0FPC28internal7strconv10range__errGuE();
    if (_bind$3.$tag === 1) {
      const _ok = _bind$3;
      _ok._0;
    } else {
      return _bind$3;
    }
  }
  _M0MPC28internal7strconv7Decimal11shift__priv(self, _M0FPC28internal7strconv12double__info.mantissa_bits + 1 | 0);
  mantissa = _M0MPC28internal7strconv7Decimal16rounded__integer(self);
  if (BigInt.asUintN(64, mantissa) === BigInt.asUintN(64, BigInt.asUintN(64, 2n << BigInt(_M0FPC28internal7strconv12double__info.mantissa_bits & 63)))) {
    mantissa = BigInt.asUintN(64, BigInt.asIntN(64, mantissa) >> BigInt(1 & 63));
    exponent = exponent + 1 | 0;
    if ((exponent - _M0FPC28internal7strconv12double__info.bias | 0) >= ((1 << _M0FPC28internal7strconv12double__info.exponent_bits) - 1 | 0)) {
      const _bind$3 = _M0FPC28internal7strconv10range__errGuE();
      if (_bind$3.$tag === 1) {
        const _ok = _bind$3;
        _ok._0;
      } else {
        return _bind$3;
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
      const _tmp$2 = self.mantissa;
      const _p = Number(BigInt.asIntN(32, shift)) | 0;
      const _bind$3 = _M0FPC28internal7strconv12checked__mul(_tmp$2, _p >>> 0 < _M0FPC28internal7strconv10int__pow10.length ? _M0FPC28internal7strconv10int__pow10[_p] : $oob());
      if (_bind$3 === undefined) {
        return _M0DTPC16option6OptionGdE4None__;
      } else {
        const _Some = _bind$3;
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
      const _bind$3 = _M0FPC28internal7strconv13parse__number(str);
      let _bind$4;
      if (_bind$3.$tag === 1) {
        const _ok = _bind$3;
        _bind$4 = _ok._0;
      } else {
        return _bind$3;
      }
      if (_bind$4 === undefined) {
        return _M0FPC28internal7strconv15parse__inf__nan(str);
      } else {
        const _Some = _bind$4;
        const _num = _Some;
        const _bind$5 = _M0MPC28internal7strconv6Number15try__fast__path(_num);
        if (_bind$5.$tag === 1) {
          const _Some$2 = _bind$5;
          const _value = _Some$2._0;
          return new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok(_value);
        } else {
          const fast = _num.many_digits ? _M0FPC16double14not__a__number : _M0FPC28internal7strconv20try__eisel__lemire64(_num.mantissa, _num.exponent, _num.negative);
          if (fast !== fast) {
            const _bind$6 = _M0FPC28internal7strconv20parse__decimal__priv(str);
            let _tmp$2;
            if (_bind$6.$tag === 1) {
              const _ok = _bind$6;
              _tmp$2 = _ok._0;
            } else {
              return _bind$6;
            }
            return _M0MPC28internal7strconv7Decimal16to__double__priv(_tmp$2);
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
  const _bind$3 = _M0MPC16string10StringView11code__units(input);
  const _bind$4 = _bind$3.end - _bind$3.start | 0;
  const _bind$5 = offset < 0 ? 0 : offset > _bind$4 ? _bind$4 : offset;
  const _bind_buf = _bind$3.buf;
  const _bind_start = _bind$3.start;
  const _bind_end = _bind$5 + _bind$3.start | 0;
  const _bind$6 = _bind_end - _bind_start | 0;
  let _tmp$2 = 0;
  let _tmp$3 = 1;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$2;
    const line = _tmp$3;
    const column = _tmp$4;
    if (_ < _bind$6) {
      const code_unit = _bind_buf[_bind_start + _ | 0];
      if (code_unit === 10) {
        _tmp$2 = _ + 1 | 0;
        _tmp$3 = line + 1 | 0;
        _tmp$4 = 0;
        continue;
      } else {
        _tmp$2 = _ + 1 | 0;
        _tmp$4 = column + 1 | 0;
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
  let _tmp$2;
  let _tmp$3 = ctx.offset;
  _L: while (true) {
    const offset = _tmp$3;
    if (offset >= end) {
      _tmp$2 = offset;
      break;
    }
    _L$2: {
      const _bind$3 = ctx.input;
      const _bind$4 = _bind$3.str.charCodeAt(_bind$3.start + offset | 0);
      switch (_bind$4) {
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
          _tmp$2 = offset;
          break _L;
        }
      }
    }
    _tmp$3 = offset + 1 | 0;
    continue;
  }
  ctx.offset = _tmp$2;
}
function _M0FPC14json12checked__mul(a, b) {
  if (BigInt.asUintN(64, a) === BigInt.asUintN(64, 0n) || BigInt.asUintN(64, b) === BigInt.asUintN(64, 0n)) {
    return _M0FPC14json12checked__mulN6constrS2433;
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
    const _tmp$2 = self.mantissa;
    const _p = Number(BigInt.asIntN(32, shift)) | 0;
    const _bind$3 = _M0FPC14json12checked__mul(_tmp$2, _p >>> 0 < _M0FPC14json17int__pow10__table.length ? _M0FPC14json17int__pow10__table[_p] : $oob());
    if (_bind$3 === undefined) {
      return _M0FPC16double14not__a__number;
    } else {
      const _Some = _bind$3;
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
  const _bind$3 = ctx.input;
  const negative = _bind$3.str.charCodeAt(_bind$3.start + start | 0) === 45;
  const number_start = negative ? start + 1 | 0 : start;
  let _tmp$2 = number_start;
  let _tmp$3 = 0n;
  while (true) {
    const i = _tmp$2;
    const acc = _tmp$3;
    if (i >= end) {
      const value = negative ? BigInt.asUintN(64, -acc) : acc;
      const _bind$4 = $f64_convert_i64(BigInt.asIntN(64, value));
      const _bind$5 = undefined;
      return new _M0TPC14json11LexedNumber(_bind$5, _bind$4);
    }
    const _bind$4 = ctx.input;
    const digit = BigInt.asUintN(64, BigInt(_bind$4.str.charCodeAt(_bind$4.start + i | 0) - 48 | 0));
    if (10n === 0n) {
      $panic();
    }
    if (BigInt.asIntN(64, acc) > BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, 9007199254740991n - digit)) / BigInt.asIntN(64, 10n)))) {
      const s = _M0MPC16string10StringView12unsafe__view(ctx.input, start, end);
      let _try_err;
      _L: {
        const _bind$5 = _M0FPC28internal7strconv13parse__double(s);
        let value;
        if (_bind$5.$tag === 1) {
          const _ok = _bind$5;
          value = _ok._0;
        } else {
          const _err = _bind$5;
          _try_err = _err._0;
          break _L;
        }
        const _bind$6 = s;
        return new _M0TPC14json11LexedNumber(_bind$6, value);
      }
      let _tmp$4;
      if (negative) {
        const _bind$5 = s;
        _tmp$4 = new _M0TPC14json11LexedNumber(_bind$5, _M0FPC16double13neg__infinity);
      } else {
        const _bind$5 = s;
        _tmp$4 = new _M0TPC14json11LexedNumber(_bind$5, _M0FPC16double8infinity);
      }
      return _tmp$4;
    }
    _tmp$2 = i + 1 | 0;
    _tmp$3 = BigInt.asUintN(64, BigInt.asUintN(64, acc * 10n) + digit);
    continue;
  }
}
function _M0MPC14json12ParseContext18scan__json__number(ctx, start, end) {
  const _bind$3 = ctx.input;
  const negative = _bind$3.str.charCodeAt(_bind$3.start + start | 0) === 45;
  let has_decimal = false;
  let has_exponent = false;
  let exponent_negative = false;
  let exponent_part = 0n;
  let fractional_digits = 0;
  let mantissa = 0n;
  let significant_digits = 0;
  let seen_nonzero = false;
  const _bind$4 = negative ? start + 1 | 0 : start;
  let _tmp$2 = _bind$4;
  while (true) {
    const i = _tmp$2;
    if (i < end) {
      _L: {
        _L$2: {
          const _bind$5 = ctx.input;
          const _bind$6 = _bind$5.str.charCodeAt(_bind$5.start + i | 0);
          if (_bind$6 >= 48 && _bind$6 <= 57) {
            const digit = _bind$6 - 48 | 0;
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
            if (_bind$6 === 46) {
              has_decimal = true;
            } else {
              if (_bind$6 === 101) {
                break _L$2;
              } else {
                if (_bind$6 === 69) {
                  break _L$2;
                }
              }
            }
          }
          break _L;
        }
        has_exponent = true;
        if ((i + 1 | 0) < end) {
          const _bind$5 = ctx.input;
          const next = _bind$5.str.charCodeAt(_bind$5.start + (i + 1 | 0) | 0);
          if (next === 45) {
            exponent_negative = true;
          }
        }
      }
      _tmp$2 = i + 1 | 0;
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
      const _bind$3 = undefined;
      return new _M0TPC14json11LexedNumber(_bind$3, value);
    }
    return _M0MPC14json12ParseContext17lex__integer__end(ctx, start, end);
  }
  const fast = _M0MPC14json14JsonNumberScan17try__fast__double(scan);
  if (!(fast !== fast)) {
    const _bind$3 = undefined;
    return new _M0TPC14json11LexedNumber(_bind$3, fast);
  }
  if (!scan.many_digits) {
    const fast$2 = _M0FPC28internal7strconv20try__eisel__lemire64(scan.mantissa, scan.exponent, scan.negative);
    if (!(fast$2 !== fast$2)) {
      const _bind$3 = undefined;
      return new _M0TPC14json11LexedNumber(_bind$3, fast$2);
    }
  }
  const s = _M0MPC16string10StringView12unsafe__view(ctx.input, start, end);
  let _try_err;
  _L: {
    const _bind$3 = _M0FPC28internal7strconv13parse__double(s);
    let d;
    if (_bind$3.$tag === 1) {
      const _ok = _bind$3;
      d = _ok._0;
    } else {
      const _err = _bind$3;
      _try_err = _err._0;
      break _L;
    }
    const _bind$4 = undefined;
    return new _M0TPC14json11LexedNumber(_bind$4, d);
  }
  if (scan.negative) {
    const _bind$3 = s;
    return new _M0TPC14json11LexedNumber(_bind$3, _M0FPC16double13neg__infinity);
  } else {
    const _bind$3 = s;
    return new _M0TPC14json11LexedNumber(_bind$3, _M0FPC16double8infinity);
  }
}
function _M0MPC14json12ParseContext16lex__number__end(ctx, start, end) {
  const number = _M0MPC14json12ParseContext18lex__number__value(ctx, start, end);
  if (ctx.preserve_number_repr) {
    const _bind$3 = number.value;
    const _bind$4 = _M0MPC16string10StringView12unsafe__view(ctx.input, start, end);
    return new _M0TPC14json11LexedNumber(_bind$4, _bind$3);
  } else {
    return number;
  }
}
function _M0MPC14json12ParseContext20reject__char_2einnerGcE(ctx, blame) {
  if (ctx.offset < ctx.end_offset) {
    const _tmp$2 = ctx.offset;
    const _bind$3 = _M0MPC16string10StringView9get__char(ctx.input, ctx.offset);
    let _tmp$3;
    if (_bind$3 === -1) {
      _tmp$3 = 1;
    } else {
      const _Some = _bind$3;
      const _c = _Some;
      const _p = _c;
      _tmp$3 = _p <= 65535 ? 1 : 2;
    }
    ctx.offset = _tmp$2 + _tmp$3 | 0;
    return _M0MPC14json12ParseContext21invalid__char_2einnerGcE(ctx, blame - ctx.offset | 0);
  } else {
    return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
  }
}
function _M0MPC14json12ParseContext20reject__char_2einnerGiE(ctx, blame) {
  if (ctx.offset < ctx.end_offset) {
    const _tmp$2 = ctx.offset;
    const _bind$3 = _M0MPC16string10StringView9get__char(ctx.input, ctx.offset);
    let _tmp$3;
    if (_bind$3 === -1) {
      _tmp$3 = 1;
    } else {
      const _Some = _bind$3;
      const _c = _Some;
      const _p = _c;
      _tmp$3 = _p <= 65535 ? 1 : 2;
    }
    ctx.offset = _tmp$2 + _tmp$3 | 0;
    return _M0MPC14json12ParseContext21invalid__char_2einnerGiE(ctx, blame - ctx.offset | 0);
  } else {
    return new _M0DTPC16result6ResultGiRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
  }
}
function _M0MPC14json12ParseContext20reject__char_2einnerGuE(ctx, blame) {
  if (ctx.offset < ctx.end_offset) {
    const _tmp$2 = ctx.offset;
    const _bind$3 = _M0MPC16string10StringView9get__char(ctx.input, ctx.offset);
    let _tmp$3;
    if (_bind$3 === -1) {
      _tmp$3 = 1;
    } else {
      const _Some = _bind$3;
      const _c = _Some;
      const _p = _c;
      _tmp$3 = _p <= 65535 ? 1 : 2;
    }
    ctx.offset = _tmp$2 + _tmp$3 | 0;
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
  let _tmp$2;
  let _tmp$3 = 0;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$3;
    const r = _tmp$4;
    if (_ < n) {
      if (ctx.offset < ctx.end_offset) {
        const _bind$3 = ctx.input;
        const unit = _bind$3.str.charCodeAt(_bind$3.start + ctx.offset | 0);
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
              const _bind$4 = _M0MPC14json12ParseContext12reject__charGiE(ctx, undefined);
              if (_bind$4.$tag === 1) {
                const _ok = _bind$4;
                d = _ok._0;
              } else {
                return _bind$4;
              }
            }
          }
        }
        ctx.offset = ctx.offset + 1 | 0;
        _tmp$3 = _ + 1 | 0;
        _tmp$4 = r << 4 | d;
        continue;
      } else {
        return new _M0DTPC16result6ResultGiRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
      }
    } else {
      _tmp$2 = r;
      break;
    }
  }
  return new _M0DTPC16result6ResultGiRPC14json10ParseErrorE2Ok(_tmp$2);
}
function _M0MPC14json12ParseContext19unpaired__surrogateGcE(ctx, escape_start) {
  return _M0MPC14json12ParseContext21invalid__char_2einnerGcE(ctx, escape_start - ctx.offset | 0);
}
function _M0MPC14json12ParseContext20lex__unicode__escape(ctx) {
  const escape_start = ctx.offset - 2 | 0;
  const _bind$3 = _M0MPC14json12ParseContext16lex__hex__digits(ctx, 4);
  let first;
  if (_bind$3.$tag === 1) {
    const _ok = _bind$3;
    first = _ok._0;
  } else {
    return _bind$3;
  }
  if (first >= 55296 && first <= 56319) {
    _L: {
      const _bind$4 = _M0MPC16string10StringView3get(ctx.input, ctx.offset);
      if (_bind$4 === -1) {
        break _L;
      } else {
        const _Some = _bind$4;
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
          const _bind$5 = _accept_state_464;
          switch (_bind$5) {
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
              const _bind$6 = _M0MPC14json12ParseContext20reject__char_2einnerGuE(ctx, escape_start);
              if (_bind$6.$tag === 1) {
                const _ok = _bind$6;
                _ok._0;
              } else {
                return _bind$6;
              }
            }
          }
          const _bind$7 = _M0MPC14json12ParseContext16lex__hex__digits(ctx, 4);
          let second;
          if (_bind$7.$tag === 1) {
            const _ok = _bind$7;
            second = _ok._0;
          } else {
            return _bind$7;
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
    const _bind$3 = ctx.input;
    const escape = _bind$3.str.charCodeAt(_bind$3.start + i | 0);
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
  let _tmp$2 = ctx.offset;
  let _tmp$3 = run_start;
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$2;
    const start = _tmp$3;
    if (i < end) {
      const unit = input.charCodeAt(base + i | 0);
      if (unit <= 92) {
        if (unit < 32) {
          ctx.offset = i + 1 | 0;
          const _bind$3 = _M0MPC14json12ParseContext21invalid__char_2einnerGuE(ctx, -1);
          if (_bind$3.$tag === 1) {
            const _ok = _bind$3;
            _ok._0;
          } else {
            return _bind$3;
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
          const _bind$3 = _M0MPC14json12ParseContext11lex__escape(ctx);
          let _tmp$5;
          if (_bind$3.$tag === 1) {
            const _ok = _bind$3;
            _tmp$5 = _ok._0;
          } else {
            return _bind$3;
          }
          _M0IPB13StringBuilderPB6Logger11write__char(buf, _tmp$5);
          _tmp$2 = ctx.offset;
          _tmp$3 = ctx.offset;
          _tmp$4 = ctx.offset + 32 | 0;
          continue;
        }
      }
      _tmp$2 = i + 1 | 0;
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
  let _tmp$2 = string_start;
  while (true) {
    const i = _tmp$2;
    if (i < end) {
      const _bind$3 = ctx.input;
      const c = _bind$3.str.charCodeAt(_bind$3.start + i | 0);
      if (c === 34) {
        ctx.offset = i + 1 | 0;
        const _p = ctx.input;
        const base = _p.start;
        const _p$2 = ctx.input;
        return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok(_p$2.str.substring(base + string_start | 0, base + i | 0));
      } else {
        if (c === 92) {
          ctx.offset = i;
          const _bind$4 = _M0MPC14json12ParseContext17lex__string__slow(ctx, string_start);
          let _tmp$3;
          if (_bind$4.$tag === 1) {
            const _ok = _bind$4;
            _tmp$3 = _ok._0;
          } else {
            return _bind$4;
          }
          return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok(_tmp$3);
        } else {
          if (c < 32) {
            ctx.offset = i + 1 | 0;
            const _bind$4 = _M0MPC14json12ParseContext21invalid__char_2einnerGuE(ctx, -1);
            if (_bind$4.$tag === 1) {
              const _ok = _bind$4;
              _ok._0;
            } else {
              return _bind$4;
            }
          }
        }
      }
      _tmp$2 = i + 1 | 0;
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
  const _bind$3 = _accept_state_283;
  switch (_bind$3) {
    case 9: {
      const _p = _match_end_284 - _scanner_data_start_282 | 0;
      ctx.offset = _p;
      return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(undefined);
    }
    case 3: {
      const _p$2 = _match_end_284 - _scanner_data_start_282 | 0;
      ctx.offset = _p$2;
      const _bind$4 = _M0MPC14json12ParseContext11lex__string(ctx);
      let _p$3;
      if (_bind$4.$tag === 1) {
        const _ok = _bind$4;
        _p$3 = _ok._0;
      } else {
        return _bind$4;
      }
      return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(new _M0DTPC14json4Json6String(_p$3));
    }
    case 2: {
      const num_start = _match_tag_saver_0_285;
      const num_end = _match_end_284;
      const _p$4 = _match_end_284 - _scanner_data_start_282 | 0;
      ctx.offset = _p$4;
      const num_end$2 = ctx.offset;
      const _bind$5 = _M0MPC14json12ParseContext16lex__number__end(ctx, num_end$2 - (num_end - num_start | 0) | 0, num_end$2);
      const _n = _bind$5.value;
      const _repr = _bind$5.repr;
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
  let _tmp$2;
  if (ctx.offset < ctx.end_offset) {
    const _bind$3 = ctx.input;
    _tmp$2 = _bind$3.str.charCodeAt(_bind$3.start + ctx.offset | 0) === close;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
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
  const _bind$3 = _accept_state_643;
  switch (_bind$3) {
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
      const _bind$4 = _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx);
      if (_bind$4.$tag === 1) {
        const _ok = _bind$4;
        _ok._0;
      } else {
        return _bind$4;
      }
    }
  }
  const offset = ctx.offset - 1 | 0;
  const _bind$5 = _M0MPC14json12ParseContext11lex__string(ctx);
  let name;
  if (_bind$5.$tag === 1) {
    const _ok = _bind$5;
    name = _ok._0;
  } else {
    return _bind$5;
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
  const _bind$6 = _accept_state_677;
  switch (_bind$6) {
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
  let _tmp$2;
  let _tmp$3 = stack;
  _L: while (true) {
    const stack$2 = _tmp$3;
    const _bind$3 = _M0MPC14json12ParseContext10lex__value(ctx);
    let _bind$4;
    if (_bind$3.$tag === 1) {
      const _ok = _bind$3;
      _bind$4 = _ok._0;
    } else {
      return _bind$3;
    }
    let value;
    if (_bind$4 === undefined) {
      const _bind$5 = ctx.input;
      if (_bind$5.str.charCodeAt(_bind$5.start + (ctx.offset - 1 | 0) | 0) === 123) {
        const _bind$6 = [];
        const map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
        if (_M0MPC14json12ParseContext26lex__empty__container__end(ctx, 125)) {
          value = new _M0DTPC14json4Json6Object(map);
        } else {
          const _bind$7 = _M0MPC14json12ParseContext19lex__property__name(ctx, map);
          let last_key;
          if (_bind$7.$tag === 1) {
            const _ok = _bind$7;
            last_key = _ok._0;
          } else {
            return _bind$7;
          }
          _tmp$3 = new _M0DTPC14json11ParserStack12InsideObject(map, last_key, stack$2);
          continue;
        }
      } else {
        const vec = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        if (_M0MPC14json12ParseContext26lex__empty__container__end(ctx, 93)) {
          value = new _M0DTPC14json4Json5Array(vec);
        } else {
          _tmp$3 = new _M0DTPC14json11ParserStack11InsideArray(vec, stack$2);
          continue;
        }
      }
    } else {
      const _Some = _bind$4;
      value = _Some;
    }
    let _tmp$4 = value;
    let _tmp$5 = stack$2;
    _L$2: while (true) {
      const value$2 = _tmp$4;
      const stack$3 = _tmp$5;
      switch (stack$3.$tag) {
        case 0: {
          _tmp$2 = value$2;
          break _L;
        }
        case 1: {
          const _InsideArray = stack$3;
          const _vec = _InsideArray._0;
          const _next = _InsideArray._1;
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(_vec, value$2);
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
          const _bind$5 = _accept_state_527;
          switch (_bind$5) {
            case 2: {
              const _p = _match_end_528 - _scanner_data_start_526 | 0;
              ctx.offset = _p;
              _tmp$3 = stack$3;
              continue _L;
            }
            case 1: {
              const _p$2 = _match_end_528 - _scanner_data_start_526 | 0;
              ctx.offset = _p$2;
              _tmp$4 = new _M0DTPC14json4Json5Array(_vec);
              _tmp$5 = _next;
              continue _L$2;
            }
            case 0: {
              $panic("lexscan: cursor is inside a surrogate pair");
              break;
            }
            default: {
              const _p$3 = _start_523 - _scanner_data_start_526 | 0;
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
          const _bind$7 = _accept_state_565;
          switch (_bind$7) {
            case 2: {
              const _p$4 = _match_end_566 - _scanner_data_start_564 | 0;
              ctx.offset = _p$4;
              const _bind$8 = _M0MPC14json12ParseContext19lex__property__name(ctx, _map);
              let _tmp$6;
              if (_bind$8.$tag === 1) {
                const _ok = _bind$8;
                _tmp$6 = _ok._0;
              } else {
                return _bind$8;
              }
              _InsideObject._1 = _tmp$6;
              _tmp$3 = stack$3;
              continue _L;
            }
            case 1: {
              const _p$5 = _match_end_566 - _scanner_data_start_564 | 0;
              ctx.offset = _p$5;
              _tmp$4 = new _M0DTPC14json4Json6Object(_map);
              _tmp$5 = _next$2;
              continue _L$2;
            }
            case 0: {
              $panic("lexscan: cursor is inside a surrogate pair");
              break;
            }
            default: {
              const _p$6 = _start_561 - _scanner_data_start_564 | 0;
              ctx.offset = _p$6;
              const _bind$9 = _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx);
              if (_bind$9.$tag === 1) {
                const _ok = _bind$9;
                _ok._0;
              } else {
                return _bind$9;
              }
            }
          }
        }
      }
      continue;
    }
    continue;
  }
  return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp$2);
}
function _M0MPC14json12ParseContext16parse__container(ctx, remaining_available_depth) {
  const _bind$3 = ctx.input;
  if (_bind$3.str.charCodeAt(_bind$3.start + (ctx.offset - 1 | 0) | 0) === 123) {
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
    const _bind$3 = _M0MPC14json12ParseContext18stack__safe__parse(ctx, new _M0DTPC14json11ParserStack11InsideArray(vec, _M0DTPC14json11ParserStack9Outermost__));
    let _tmp$2;
    if (_bind$3.$tag === 1) {
      const _ok = _bind$3;
      _tmp$2 = _ok._0;
    } else {
      return _bind$3;
    }
    return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp$2);
  }
  const child_remaining_available_depth = remaining_available_depth - 1 | 0;
  let _tmp$2;
  _L: while (true) {
    const _bind$3 = _M0MPC14json12ParseContext10lex__value(ctx);
    let _bind$4;
    if (_bind$3.$tag === 1) {
      const _ok = _bind$3;
      _bind$4 = _ok._0;
    } else {
      return _bind$3;
    }
    let value;
    if (_bind$4 === undefined) {
      const _bind$5 = _M0MPC14json12ParseContext16parse__container(ctx, child_remaining_available_depth);
      if (_bind$5.$tag === 1) {
        const _ok = _bind$5;
        value = _ok._0;
      } else {
        return _bind$5;
      }
    } else {
      const _Some = _bind$4;
      value = _Some;
    }
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(vec, value);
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
    const _bind$5 = _accept_state_607;
    switch (_bind$5) {
      case 2: {
        const _p = _match_end_608 - _scanner_data_start_606 | 0;
        ctx.offset = _p;
        continue _L;
      }
      case 1: {
        const _p$2 = _match_end_608 - _scanner_data_start_606 | 0;
        ctx.offset = _p$2;
        _tmp$2 = new _M0DTPC14json4Json5Array(vec);
        break _L;
      }
      case 0: {
        $panic("lexscan: cursor is inside a surrogate pair");
        break;
      }
      default: {
        const _p$3 = _start_603 - _scanner_data_start_606 | 0;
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
  return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp$2);
}
function _M0MPC14json12ParseContext13parse__object(ctx, remaining_available_depth) {
  const _bind$3 = [];
  const map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  if (_M0MPC14json12ParseContext26lex__empty__container__end(ctx, 125)) {
    return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(new _M0DTPC14json4Json6Object(map));
  }
  if (remaining_available_depth <= 0) {
    const _bind$4 = _M0MPC14json12ParseContext19lex__property__name(ctx, map);
    let name;
    if (_bind$4.$tag === 1) {
      const _ok = _bind$4;
      name = _ok._0;
    } else {
      return _bind$4;
    }
    const _bind$5 = _M0MPC14json12ParseContext18stack__safe__parse(ctx, new _M0DTPC14json11ParserStack12InsideObject(map, name, _M0DTPC14json11ParserStack9Outermost__));
    let _tmp$2;
    if (_bind$5.$tag === 1) {
      const _ok = _bind$5;
      _tmp$2 = _ok._0;
    } else {
      return _bind$5;
    }
    return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp$2);
  }
  const child_remaining_available_depth = remaining_available_depth - 1 | 0;
  let _tmp$2;
  _L: while (true) {
    const _bind$4 = _M0MPC14json12ParseContext19lex__property__name(ctx, map);
    let name;
    if (_bind$4.$tag === 1) {
      const _ok = _bind$4;
      name = _ok._0;
    } else {
      return _bind$4;
    }
    const _bind$5 = _M0MPC14json12ParseContext10lex__value(ctx);
    let _bind$6;
    if (_bind$5.$tag === 1) {
      const _ok = _bind$5;
      _bind$6 = _ok._0;
    } else {
      return _bind$5;
    }
    let _tmp$3;
    if (_bind$6 === undefined) {
      const _bind$7 = _M0MPC14json12ParseContext16parse__container(ctx, child_remaining_available_depth);
      if (_bind$7.$tag === 1) {
        const _ok = _bind$7;
        _tmp$3 = _ok._0;
      } else {
        return _bind$7;
      }
    } else {
      const _Some = _bind$6;
      _tmp$3 = _Some;
    }
    _M0MPB3Map3setGsRPC14json4JsonE(map, name, _tmp$3);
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
    const _bind$7 = _accept_state_716;
    switch (_bind$7) {
      case 2: {
        const _p = _match_end_717 - _scanner_data_start_715 | 0;
        ctx.offset = _p;
        continue _L;
      }
      case 1: {
        const _p$2 = _match_end_717 - _scanner_data_start_715 | 0;
        ctx.offset = _p$2;
        _tmp$2 = new _M0DTPC14json4Json6Object(map);
        break _L;
      }
      case 0: {
        $panic("lexscan: cursor is inside a surrogate pair");
        break;
      }
      default: {
        const _p$3 = _start_712 - _scanner_data_start_715 | 0;
        ctx.offset = _p$3;
        const _bind$8 = _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx);
        if (_bind$8.$tag === 1) {
          const _ok = _bind$8;
          _ok._0;
        } else {
          return _bind$8;
        }
      }
    }
    continue;
  }
  return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp$2);
}
function _M0FPC14json13parse_2einner(input, max_nesting_depth, reject_duplicate_keys, preserve_number_repr) {
  const ctx = _M0MPC14json12ParseContext12make_2einner(input, reject_duplicate_keys, preserve_number_repr);
  const _bind$3 = _M0MPC14json12ParseContext10lex__value(ctx);
  let _bind$4;
  if (_bind$3.$tag === 1) {
    const _ok = _bind$3;
    _bind$4 = _ok._0;
  } else {
    return _bind$3;
  }
  let val;
  if (_bind$4 === undefined) {
    const _bind$5 = _M0MPC14json12ParseContext16parse__container(ctx, max_nesting_depth);
    if (_bind$5.$tag === 1) {
      const _ok = _bind$5;
      val = _ok._0;
    } else {
      return _bind$5;
    }
  } else {
    const _Some = _bind$4;
    val = _Some;
  }
  _M0MPC14json12ParseContext21lex__skip__whitespace(ctx);
  return ctx.offset >= ctx.end_offset ? new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(val) : _M0MPC14json12ParseContext21invalid__char_2einnerGsE(ctx, 0);
}
function _M0FPC14json21first__escape__scalar(str, escape_slash, start, end) {
  let _tmp$2 = start;
  while (true) {
    const i = _tmp$2;
    if (i < end) {
      const _p = str.charCodeAt(i);
      if (_p === 34 || (_p === 92 || (_p < 32 || escape_slash && _p === 47))) {
        return i;
      }
      _tmp$2 = i + 1 | 0;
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
  const _bind$3 = str.length;
  let _tmp$2 = first;
  while (true) {
    const i = _tmp$2;
    if (i < _bind$3) {
      const code = str.charCodeAt(i);
      if (code === 34 || (code === 92 || (code < 32 || escape_slash && code === 47))) {
        _M0IPB13StringBuilderPB6Logger11write__view(buf, _M0MPC16string6String19exact__view_2einner(str, run_start, i));
        _M0FPC14json13write__escape(buf, code);
        run_start = i + 1 | 0;
      }
      _tmp$2 = i + 1 | 0;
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
        const _bind$3 = cache.len - 1 | 0;
        const _last = cache.buf[_bind$3];
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(cache, "\n");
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
  let _tmp$2 = self;
  _L: while (true) {
    const x = _tmp$2;
    if (x === undefined) {
      if (stack.len === 0) {
        break;
      } else {
        const _bind$3 = stack.len - 1 | 0;
        const _x = stack.buf[_bind$3];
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
            _tmp$2 = element;
            continue;
          } else {
            depth = depth - 1 | 0;
            _M0MPC15array5Array3popGsE(stack);
            if (indent > 0) {
              _M0FPC14json13write__indent(buf, indent_cache, depth, indent);
            }
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 93);
            _tmp$2 = undefined;
            continue;
          }
        } else {
          const _Object = _x;
          const _iterator = _Object._0;
          const _first = _Object._1;
          const _bind$4 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_iterator);
          if (_bind$4 === undefined) {
            depth = depth - 1 | 0;
            _M0MPC15array5Array3popGsE(stack);
            if (indent > 0 && !_first) {
              _M0FPC14json13write__indent(buf, indent_cache, depth, indent);
            }
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 125);
            _tmp$2 = undefined;
            continue;
          } else {
            const _Some = _bind$4;
            const _x$2 = _Some;
            const _k = _x$2._0;
            const _v = _x$2._1;
            let v2 = _v;
            if (replacer === undefined) {
            } else {
              const _Some$2 = replacer;
              const _replacer = _Some$2;
              const _func = _replacer.f;
              const _bind$5 = _func(_k, _v);
              if (_bind$5 === undefined) {
                _tmp$2 = undefined;
                continue;
              } else {
                const _Some$3 = _bind$5;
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
            _tmp$2 = v2;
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
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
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
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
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
              _tmp$2 = _M0MPC14json4Json4JsonGdE(_n);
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
      _tmp$2 = undefined;
      continue;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt9lib__core13plain__method(name) {
  return new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(name, false, false, false, undefined, [], false, [], false, false);
}
function _M0FP37xmatrix8web__mbt9lib__core20method__with__target(name) {
  const _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core13plain__method(name);
  return new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$2.methodName, _tmp$2.hasBodyFlag, _tmp$2.bodyFlag, _tmp$2.binaryBody, _tmp$2.fixedBody, _tmp$2.requestHeaders, _tmp$2.streamResponse, _tmp$2.responseHeaders, _tmp$2.skipAuthorization, true);
}
function _M0FP37xmatrix8web__mbt9lib__core12method__body(name, body_flag) {
  const _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core13plain__method(name);
  return new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$2.methodName, true, body_flag, _tmp$2.binaryBody, _tmp$2.fixedBody, _tmp$2.requestHeaders, _tmp$2.streamResponse, _tmp$2.responseHeaders, _tmp$2.skipAuthorization, _tmp$2.hasMethodTarget);
}
function _M0FP37xmatrix8web__mbt9lib__core20public__history__get() {
  const _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("GET");
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$2.methodName, _tmp$2.hasBodyFlag, _tmp$2.bodyFlag, _tmp$2.binaryBody, _tmp$2.fixedBody, _tmp$2.requestHeaders, _tmp$2.streamResponse, _M0FP37xmatrix8web__mbt9lib__core24public__history__headers, true, _tmp$2.hasMethodTarget)], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core2kv(k, v) {
  return new _M0TP37xmatrix8web__mbt9lib__core11MbtKeyValue(k, v);
}
function _M0FP37xmatrix8web__mbt9lib__core8r__entry(pattern, methods, target, web_only) {
  return new _M0TP37xmatrix8web__mbt9lib__core13RouteEntryDef(pattern, methods, target, new _M0TPB5ArrayGUsRP37xmatrix8web__mbt9lib__core10TargetSpecEE([], 0), web_only);
}
function _M0FP37xmatrix8web__mbt9lib__core12r__entry__mt(pattern, methods, target, method_targets, web_only) {
  return new _M0TP37xmatrix8web__mbt9lib__core13RouteEntryDef(pattern, methods, target, method_targets, web_only);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("GET")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("POST")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1dS2952() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("DELETE")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN2gpS2953() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST")], 2);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3gpdS2954() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("DELETE")], 3);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3gpuS2955() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("PUT")], 2);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN4gppuS2956() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("PUT")], 3);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3gpaS2957() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("PATCH")], 2);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3padS2958() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("PATCH"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("DELETE")], 2);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11p__no__bodyS2959() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core12method__body("POST", false)], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN13d__bool__bodyS2960() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core12method__body("DELETE", true)], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("POST", "submission")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__putS2962() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("PUT", "submission")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN8w__patchS2963() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("PATCH", "submission")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__delS2964() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("DELETE", "submission")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__padS2965() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("PATCH", "submission"), _M0FP37xmatrix8web__mbt9lib__core2kv("DELETE", "submission")], 2);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("POST", "account")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__gS2967() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("GET", "account")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11w__admin__gS2968() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("GET", "administration")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11w__admin__pS2969() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("POST", "administration")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("POST", "integration")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__dS2971() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("DELETE", "integration")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__pub__gS2972() {
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("GET", "public")], 1);
}
function _M0FP37xmatrix8web__mbt9lib__core18build__route__defs() {
  const w_none = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([], 0);
  const _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN2gpS2953();
  const _p = "/api/account-deletion";
  const _tmp$3 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("account-deletion", _tmp$2, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("GET", "account"), _M0FP37xmatrix8web__mbt9lib__core2kv("POST", "account")], 2));
  const _tmp$4 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$2 = "/api/account-deletion/cancel";
  const _tmp$5 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("account-deletion/cancel", _tmp$4, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$2), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$6 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$3 = "/api/account-deletion/close-space";
  const _tmp$7 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("account-deletion/close-space", _tmp$6, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$3), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$8 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$4 = "/api/account-deletion/leave-space";
  const _tmp$9 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("account-deletion/leave-space", _tmp$8, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$4), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$10 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$5 = "/api/account-deletion/status";
  const _tmp$11 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("account-deletion/status", _tmp$10, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$5), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$12 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$6 = "/api/auth/app/token";
  const _tmp$13 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("app-sign-in/token", _tmp$12, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$6), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$14 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$7 = "/api/auth/extension/authorize";
  const _tmp$15 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("extension-sign-in/authorize", _tmp$14, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$7), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$16 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN2gpS2953();
  const _p$8 = "/api/assistant-memory";
  const _tmp$17 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("assistant-memory", _tmp$16, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$8), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$18 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$9 = "/api/auth/cli/login";
  const _tmp$19 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("login", _tmp$18, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$9), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$20 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$10 = "/api/auth/cli/otp-verify";
  const _tmp$21 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("otp-verify", _tmp$20, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$10), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$22 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$11 = "/api/status";
  const _tmp$23 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("status", _tmp$22, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$11), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__pub__gS2972());
  const _tmp$24 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$12 = "/api/auth/me";
  const _tmp$25 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("me", _tmp$24, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$12), w_none);
  const _tmp$26 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core20method__with__target("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("PUT")], 2);
  const _p$13 = "/api/me/diagnostics";
  const _tmp$27 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$13);
  const _p$14 = "/api/me/diagnostics";
  const _p$15 = new _M0TPB5ArrayGsE(["build"], 1);
  const _tmp$28 = _M0FP37xmatrix8web__mbt9lib__core12r__entry__mt("me/diagnostics", _tmp$26, _tmp$27, new _M0TPB5ArrayGUsRP37xmatrix8web__mbt9lib__core10TargetSpecEE([{ _0: "GET", _1: new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$14, _p$15) }], 1), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__putS2962());
  const _tmp$29 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3gpuS2955();
  const _p$16 = "/api/me/codex-voice";
  const _tmp$30 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("me/codex-voice", _tmp$29, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$16), w_none);
  const _tmp$31 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("PATCH")], 1);
  const _p$17 = "/api/me/profile";
  const _tmp$32 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("me/profile", _tmp$31, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$17), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN8w__patchS2963());
  const _tmp$33 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$18 = "/api/me/sessions";
  const _tmp$34 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("me/sessions", _tmp$33, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$18), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__gS2967());
  const _tmp$35 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$19 = "/api/me/sessions/revoke";
  const _tmp$36 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("me/sessions/revoke", _tmp$35, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$19), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$37 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$20 = "/api/me/sessions/revoke-others";
  const _tmp$38 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("me/sessions/revoke-others", _tmp$37, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$20), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$39 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$21 = "/api/me/signup-source";
  const _tmp$40 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("me/signup-source", _tmp$39, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$21), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$41 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$22 = "/api/admin/audit";
  const _p$23 = new _M0TPB5ArrayGsE(["limit"], 1);
  const _tmp$42 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("admin/audit", _tmp$41, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$22, _p$23), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11w__admin__gS2968());
  const _tmp$43 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$24 = "/api/admin/operations";
  const _tmp$44 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("admin/operations", _tmp$43, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$24), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11w__admin__gS2968());
  const _tmp$45 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$25 = "/api/admin/overview";
  const _p$26 = new _M0TPB5ArrayGsE(["spaceLimit", "userLimit", "activityDays"], 3);
  const _tmp$46 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("admin/overview", _tmp$45, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$25, _p$26), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11w__admin__gS2968());
  const _tmp$47 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$27 = "admin/spaces/:spaceId";
  const _tmp$48 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("admin/spaces/:spaceId", _tmp$47, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$27}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11w__admin__gS2968());
  const _tmp$49 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$28 = "/api/admin/billing-grants";
  const _tmp$50 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("admin/billing-grants", _tmp$49, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$28), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11w__admin__pS2969());
  const _tmp$51 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$29 = "admin/users/:userId";
  const _tmp$52 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("admin/users/:userId", _tmp$51, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$29}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11w__admin__gS2968());
  const _tmp$53 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$30 = "admin/users/:userId/deletion";
  const _tmp$54 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("admin/users/:userId/deletion", _tmp$53, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$30}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11w__admin__gS2968());
  const _tmp$55 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$31 = "admin/users/:userId/delete";
  const _tmp$56 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("admin/users/:userId/delete", _tmp$55, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$31}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11w__admin__pS2969());
  const _tmp$57 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$32 = "/api/agent-environments/commands";
  const _tmp$58 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("agent-environments/commands", _tmp$57, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$32), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$59 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$33 = "/api/agent-environments/query";
  const _tmp$60 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("agent-environments/query", _tmp$59, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$33), w_none);
  const _tmp$61 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$34 = "/api/agent-instances";
  const _tmp$62 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("agent-instances", _tmp$61, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$34), w_none);
  const _tmp$63 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("agent-instances/:instanceId/interrupt", _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2973, _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$64 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("agent-instances/:instanceId", _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3padS2958(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2974, _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__padS2965());
  const _tmp$65 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$35 = "agent-launches/:launchId/retry";
  const _tmp$66 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("agent-launches/:launchId/retry", _tmp$65, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$35}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$67 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$36 = "/api/trace/instances/:instanceId/events";
  const _p$37 = new _M0TPB5ArrayGsE(["order", "limit", "since", "before", "waitMs"], 5);
  const _tmp$68 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("trace/instances/:instanceId/events", _tmp$67, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$36, _p$37), w_none);
  const _tmp$69 = _M0FP37xmatrix8web__mbt9lib__core20method__with__target("GET");
  const _tmp$70 = new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$69.methodName, _tmp$69.hasBodyFlag, _tmp$69.bodyFlag, _tmp$69.binaryBody, _tmp$69.fixedBody, _tmp$69.requestHeaders, _tmp$69.streamResponse, ["content-type", "cache-control", "retry-after"], _tmp$69.skipAuthorization, _tmp$69.hasMethodTarget);
  const _tmp$71 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST");
  const _tmp$72 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_tmp$70, new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$71.methodName, _tmp$71.hasBodyFlag, _tmp$71.bodyFlag, _tmp$71.binaryBody, _tmp$71.fixedBody, _M0FP37xmatrix8web__mbt9lib__core19idempotency__header, _tmp$71.streamResponse, _tmp$71.responseHeaders, _tmp$71.skipAuthorization, _tmp$71.hasMethodTarget)], 2);
  const _p$38 = "/api/channels";
  const _tmp$73 = _M0FP37xmatrix8web__mbt9lib__core12r__entry__mt("channels", _tmp$72, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$38), new _M0TPB5ArrayGUsRP37xmatrix8web__mbt9lib__core10TargetSpecEE([_M0FP37xmatrix8web__mbt9lib__core18build__route__defsN5tupleS2976], 1), w_none);
  const _tmp$74 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("GET");
  const _tmp$75 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$74.methodName, _tmp$74.hasBodyFlag, _tmp$74.bodyFlag, _tmp$74.binaryBody, _tmp$74.fixedBody, _tmp$74.requestHeaders, true, _tmp$74.responseHeaders, _tmp$74.skipAuthorization, _tmp$74.hasMethodTarget)], 1);
  const _p$39 = "/api/channels/page";
  const _p$40 = new _M0TPB5ArrayGsE(["spaceId", "view", "filter", "scopeChannelId", "query", "cursor", "includeCounts", "countsOnly"], 8);
  const _tmp$76 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/page", _tmp$75, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$39, _p$40), w_none);
  const _tmp$77 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST");
  const _tmp$78 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$77.methodName, _tmp$77.hasBodyFlag, _tmp$77.bodyFlag, _tmp$77.binaryBody, _tmp$77.fixedBody, _tmp$77.requestHeaders, true, _tmp$77.responseHeaders, _tmp$77.skipAuthorization, _tmp$77.hasMethodTarget)], 1);
  const _p$41 = "/api/channels/resolve";
  const _tmp$79 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/resolve", _tmp$78, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$41), w_none);
  const _tmp$80 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST");
  const _tmp$81 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$80.methodName, _tmp$80.hasBodyFlag, _tmp$80.bodyFlag, _tmp$80.binaryBody, _tmp$80.fixedBody, _tmp$80.requestHeaders, true, _tmp$80.responseHeaders, _tmp$80.skipAuthorization, _tmp$80.hasMethodTarget)], 1);
  const _p$42 = "/api/channels/open";
  const _tmp$82 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/open", _tmp$81, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$42), w_none);
  const _tmp$83 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST");
  const _tmp$84 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$83.methodName, _tmp$83.hasBodyFlag, _tmp$83.bodyFlag, _tmp$83.binaryBody, _tmp$83.fixedBody, _tmp$83.requestHeaders, true, _tmp$83.responseHeaders, _tmp$83.skipAuthorization, _tmp$83.hasMethodTarget)], 1);
  const _p$43 = "/api/channels/tails";
  const _tmp$85 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/tails", _tmp$84, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$43), w_none);
  const _tmp$86 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3padS2958();
  const _p$44 = "channels/:channelId";
  const _tmp$87 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId", _tmp$86, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$44}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__padS2965());
  const _tmp$88 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$45 = "channels/:channelId/agent-launches/query";
  const _tmp$89 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/agent-launches/query", _tmp$88, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$45}`), w_none);
  const _tmp$90 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$46 = "channels/:channelId/agent-routing/plan";
  const _tmp$91 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/agent-routing/plan", _tmp$90, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$46}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$92 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$47 = "channels/:channelId/agent-routing/dispatch";
  const _tmp$93 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/agent-routing/dispatch", _tmp$92, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$47}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$94 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core20method__with__target("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST")], 2);
  const _p$48 = "channels/:channelId/annotations";
  const _tmp$95 = _M0FP37xmatrix8web__mbt9lib__core12r__entry__mt("channels/:channelId/annotations", _tmp$94, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$48}`), new _M0TPB5ArrayGUsRP37xmatrix8web__mbt9lib__core10TargetSpecEE([_M0FP37xmatrix8web__mbt9lib__core18build__route__defsN5tupleS2978], 1), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$96 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1dS2952();
  const _p$49 = "channels/:channelId/annotations/:annotationId";
  const _tmp$97 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/annotations/:annotationId", _tmp$96, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$49}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__delS2964());
  const _tmp$98 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$50 = "channels/:channelId/connector-action-requests";
  const _tmp$99 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/connector-action-requests", _tmp$98, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$50}`), w_none);
  const _tmp$100 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$51 = "channels/:channelId/connector-action-requests/:requestId";
  const _tmp$101 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/connector-action-requests/:requestId", _tmp$100, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$51}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$102 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$52 = "channels/:channelId/connector-results/query";
  const _tmp$103 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/connector-results/query", _tmp$102, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$52}`), w_none);
  const _tmp$104 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$53 = "channels/:channelId/cross-space-read-grants/pending";
  const _tmp$105 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/cross-space-read-grants/pending", _tmp$104, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$53}`), w_none);
  const _tmp$106 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core20method__with__target("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST")], 2);
  const _p$54 = "channels/:channelId/executions/:bindingId/recover-reply";
  const _tmp$107 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$54}`);
  const _p$55 = "/api/channels/:channelId/executions/:bindingId/recover-reply";
  const _p$56 = new _M0TPB5ArrayGsE(["requestId", "messageId"], 2);
  const _tmp$108 = _M0FP37xmatrix8web__mbt9lib__core12r__entry__mt("channels/:channelId/executions/:bindingId/recover-reply", _tmp$106, _tmp$107, new _M0TPB5ArrayGUsRP37xmatrix8web__mbt9lib__core10TargetSpecEE([{ _0: "GET", _1: new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$55, _p$56) }], 1), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$109 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$57 = "/api/channels/:channelId/github-file";
  const _p$58 = new _M0TPB5ArrayGsE(["messageId", "href"], 2);
  const _tmp$110 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/github-file", _tmp$109, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$57, _p$58), w_none);
  const _tmp$111 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$59 = "channels/:channelId/sharing";
  const _tmp$112 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/sharing", _tmp$111, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$59}`), w_none);
  const _tmp$113 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("PUT")], 1);
  const _p$60 = "channels/:channelId/publication";
  const _tmp$114 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/publication", _tmp$113, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$60}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__putS2962());
  const _tmp$115 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("PUT")], 1);
  const _p$61 = "channels/:channelId/suggest-only";
  const _tmp$116 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/suggest-only", _tmp$115, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$61}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__putS2962());
  const _tmp$117 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$62 = "channels/:channelId/guests";
  const _tmp$118 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/guests", _tmp$117, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$62}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$119 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1dS2952();
  const _p$63 = "channels/:channelId/guests/:email";
  const _tmp$120 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/guests/:email", _tmp$119, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$63}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__delS2964());
  const _tmp$121 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$64 = "channels/:publicId/reader";
  const _tmp$122 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:publicId/reader", _tmp$121, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$64}`), w_none);
  const _tmp$123 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$65 = "pages/:publicId/reader";
  const _tmp$124 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("pages/:publicId/reader", _tmp$123, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$65}`), w_none);
  const _tmp$125 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("GET");
  const _tmp$126 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$125.methodName, _tmp$125.hasBodyFlag, _tmp$125.bodyFlag, _tmp$125.binaryBody, _tmp$125.fixedBody, _M0FP37xmatrix8web__mbt9lib__core22range__if__none__match, true, _tmp$125.responseHeaders, _tmp$125.skipAuthorization, _tmp$125.hasMethodTarget)], 1);
  const _p$66 = "pages/:publicId/reader/media/:file";
  const _tmp$127 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("pages/:publicId/reader/media/:file", _tmp$126, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$66}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("GET", "media")], 1));
  const _tmp$128 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("public/pages/:publicId/history", _M0FP37xmatrix8web__mbt9lib__core20public__history__get(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2979, _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__pub__gS2972());
  const _tmp$129 = _M0FP37xmatrix8web__mbt9lib__core20public__history__get();
  const _p$67 = "public/pages/:publicId/revisions/:revision";
  const _tmp$130 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("public/pages/:publicId/revisions/:revision", _tmp$129, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$67}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__pub__gS2972());
  const _tmp$131 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("public/spaces/:spaceId/pages/:pageId/history", _M0FP37xmatrix8web__mbt9lib__core20public__history__get(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2980, _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__pub__gS2972());
  const _tmp$132 = _M0FP37xmatrix8web__mbt9lib__core20public__history__get();
  const _p$68 = "public/spaces/:spaceId/pages/:pageId/revisions/:revision";
  const _tmp$133 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("public/spaces/:spaceId/pages/:pageId/revisions/:revision", _tmp$132, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$68}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__pub__gS2972());
  const _tmp$134 = _M0FP37xmatrix8web__mbt9lib__core20public__history__get();
  const _p$69 = "public/channels/:publicId/history";
  const _tmp$135 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("public/channels/:publicId/history", _tmp$134, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$69}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__pub__gS2972());
  const _tmp$136 = _M0FP37xmatrix8web__mbt9lib__core20public__history__get();
  const _p$70 = "public/channels/:publicId/revisions/:revision";
  const _tmp$137 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("public/channels/:publicId/revisions/:revision", _tmp$136, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$70}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__pub__gS2972());
  const _tmp$138 = _M0FP37xmatrix8web__mbt9lib__core20public__history__get();
  const _p$71 = "public/spaces/:spaceId/channels/:channelId/history";
  const _tmp$139 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("public/spaces/:spaceId/channels/:channelId/history", _tmp$138, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$71}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__pub__gS2972());
  const _tmp$140 = _M0FP37xmatrix8web__mbt9lib__core20public__history__get();
  const _p$72 = "public/spaces/:spaceId/channels/:channelId/revisions/:revision";
  const _tmp$141 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("public/spaces/:spaceId/channels/:channelId/revisions/:revision", _tmp$140, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$72}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__pub__gS2972());
  const _tmp$142 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("share/resolve/:kind/:publicId", _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2981, w_none);
  const _tmp$143 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$73 = "spaces/:spaceId/channels/:channelId/reader";
  const _tmp$144 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/channels/:channelId/reader", _tmp$143, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$73}`), w_none);
  const _tmp$145 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$74 = "channels/:channelId/document/history";
  const _tmp$146 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/history", _tmp$145, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$74}`), w_none);
  const _tmp$147 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$75 = "channels/:channelId/document/revisions/:revision";
  const _tmp$148 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/revisions/:revision", _tmp$147, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$75}`), w_none);
  const _tmp$149 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("GET");
  const _tmp$150 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/history", new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$149.methodName, _tmp$149.hasBodyFlag, _tmp$149.bodyFlag, _tmp$149.binaryBody, _tmp$149.fixedBody, _tmp$149.requestHeaders, true, _tmp$149.responseHeaders, _tmp$149.skipAuthorization, _tmp$149.hasMethodTarget)], 1), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2982, w_none);
  const _tmp$151 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$76 = "channels/:channelId/outline";
  const _tmp$152 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/outline", _tmp$151, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$76}`), w_none);
  const _tmp$153 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$77 = "channels/:channelId/evaluation-traces";
  const _tmp$154 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/evaluation-traces", _tmp$153, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$77}`), w_none);
  const _tmp$155 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11p__no__bodyS2959();
  const _p$78 = "channels/:channelId/join";
  const _tmp$156 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/join", _tmp$155, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$78}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$157 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11p__no__bodyS2959();
  const _p$79 = "channels/:channelId/leave";
  const _tmp$158 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/leave", _tmp$157, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$79}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$159 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("POST"), _M0FP37xmatrix8web__mbt9lib__core12method__body("DELETE", true)], 2);
  const _p$80 = "channels/:channelId/space-flows";
  const _tmp$160 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/space-flows", _tmp$159, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$80}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("POST", "submission"), _M0FP37xmatrix8web__mbt9lib__core2kv("DELETE", "submission")], 2));
  const _tmp$161 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("GET"), _M0FP37xmatrix8web__mbt9lib__core12method__body("DELETE", true)], 2);
  const _p$81 = "channels/:channelId/subscriptions";
  const _tmp$162 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/subscriptions", _tmp$161, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$81}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__delS2964());
  const _tmp$163 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1dS2952();
  const _p$82 = "channels/:channelId/subscriptions/:relationId";
  const _tmp$164 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/subscriptions/:relationId", _tmp$163, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$82}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__delS2964());
  const _tmp$165 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$83 = "channels/:channelId/messages";
  const _tmp$166 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/messages", _tmp$165, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$83}`), w_none);
  const _tmp$167 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("PATCH");
  const _tmp$168 = new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$167.methodName, _tmp$167.hasBodyFlag, _tmp$167.bodyFlag, _tmp$167.binaryBody, _tmp$167.fixedBody, _M0FP37xmatrix8web__mbt9lib__core19idempotency__header, _tmp$167.streamResponse, _tmp$167.responseHeaders, _tmp$167.skipAuthorization, _tmp$167.hasMethodTarget);
  const _tmp$169 = _M0FP37xmatrix8web__mbt9lib__core20method__with__target("DELETE");
  const _tmp$170 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_tmp$168, new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$169.methodName, _tmp$169.hasBodyFlag, _tmp$169.bodyFlag, _tmp$169.binaryBody, _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2983, _M0FP37xmatrix8web__mbt9lib__core19idempotency__header, _tmp$169.streamResponse, _tmp$169.responseHeaders, _tmp$169.skipAuthorization, _tmp$169.hasMethodTarget)], 2);
  const _p$84 = "channels/:channelId/messages/:messageId";
  const _tmp$171 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$84}`);
  const _p$85 = "/api/channels/:channelId/messages/:messageId";
  const _p$86 = new _M0TPB5ArrayGsE(["expectedEntityVersion", "permanent"], 2);
  const _tmp$172 = _M0FP37xmatrix8web__mbt9lib__core12r__entry__mt("channels/:channelId/messages/:messageId", _tmp$170, _tmp$171, new _M0TPB5ArrayGUsRP37xmatrix8web__mbt9lib__core10TargetSpecEE([{ _0: "DELETE", _1: new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$85, _p$86) }], 1), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__delS2964());
  const _tmp$173 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$87 = "channels/:channelId/messages/:messageId/attachments";
  const _tmp$174 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/messages/:messageId/attachments", _tmp$173, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$87}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$175 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$88 = "channels/:channelId/messages/:messageId/connector-result";
  const _tmp$176 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/messages/:messageId/connector-result", _tmp$175, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$88}`), w_none);
  const _tmp$177 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("GET");
  const _tmp$178 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/messages/:messageId/decision-evidence", new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$177.methodName, _tmp$177.hasBodyFlag, _tmp$177.bodyFlag, _tmp$177.binaryBody, _tmp$177.fixedBody, _tmp$177.requestHeaders, _tmp$177.streamResponse, ["content-disposition"], _tmp$177.skipAuthorization, _tmp$177.hasMethodTarget)], 1), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2984, w_none);
  const _tmp$179 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$89 = "channels/:channelId/messages/:messageId/launch-anyway";
  const _tmp$180 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/messages/:messageId/launch-anyway", _tmp$179, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$89}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$181 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$90 = "channels/:channelId/messages/:messageId/launch-choice";
  const _tmp$182 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/messages/:messageId/launch-choice", _tmp$181, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$90}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$183 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$91 = "channels/:channelId/messages/:messageId/reactions";
  const _tmp$184 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/messages/:messageId/reactions", _tmp$183, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$91}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$185 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$92 = "/api/channels/:channelId/messages/:messageId/revisions";
  const _p$93 = new _M0TPB5ArrayGsE(["limit"], 1);
  const _tmp$186 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/messages/:messageId/revisions", _tmp$185, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$92, _p$93), w_none);
  const _tmp$187 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$94 = "/api/channels/:channelId/messages/:messageId/settled-ops";
  const _p$95 = new _M0TPB5ArrayGsE(["opIds"], 1);
  const _tmp$188 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/messages/:messageId/settled-ops", _tmp$187, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$94, _p$95), w_none);
  const _tmp$189 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$96 = "channels/:channelId/messages/:messageId/undo";
  const _tmp$190 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/messages/:messageId/undo", _tmp$189, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$96}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$191 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$97 = "channels/:channelId/blocks/:blockId/answer";
  const _tmp$192 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/blocks/:blockId/answer", _tmp$191, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$97}`), w_none);
  const _tmp$193 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$98 = "channels/:channelId/blocks/:blockId/yjs";
  const _tmp$194 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/blocks/:blockId/yjs", _tmp$193, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$98}`), w_none);
  const _tmp$195 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$99 = "channels/:channelId/collaborators/reconcile";
  const _tmp$196 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/collaborators/reconcile", _tmp$195, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$99}`), w_none);
  const _tmp$197 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$100 = "/api/channels/:channelId/document";
  const _p$101 = new _M0TPB5ArrayGsE(["limit", "beforePosition", "beforeMessageId", "beforeCursor", "anchorBlockId", "focusBlockId"], 6);
  const _tmp$198 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document", _tmp$197, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$100, _p$101), w_none);
  const _tmp$199 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$102 = "channels/:channelId/document/append";
  const _tmp$200 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/append", _tmp$199, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$102}`), w_none);
  const _tmp$201 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$103 = "channels/:channelId/document/append/receipt";
  const _tmp$202 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/append/receipt", _tmp$201, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$103}`), w_none);
  const _tmp$203 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$104 = "channels/:channelId/document/patch";
  const _tmp$204 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/patch", _tmp$203, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$104}`), w_none);
  const _tmp$205 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$105 = "channels/:channelId/document/cursor";
  const _tmp$206 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/cursor", _tmp$205, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$105}`), w_none);
  const _tmp$207 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$106 = "channels/:channelId/document/session";
  const _tmp$208 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/session", _tmp$207, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$106}`), w_none);
  const _tmp$209 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("GET");
  const _tmp$210 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$209.methodName, _tmp$209.hasBodyFlag, _tmp$209.bodyFlag, _tmp$209.binaryBody, _tmp$209.fixedBody, _M0FP37xmatrix8web__mbt9lib__core22range__if__none__match, true, _M0FP37xmatrix8web__mbt9lib__core23product__media__headers, _tmp$209.skipAuthorization, _tmp$209.hasMethodTarget)], 1);
  const _p$107 = "channels/:channelId/document/media/:file";
  const _tmp$211 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/media/:file", _tmp$210, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$107}`), w_none);
  const _tmp$212 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("GET");
  const _tmp$213 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$212.methodName, _tmp$212.hasBodyFlag, _tmp$212.bodyFlag, _tmp$212.binaryBody, _tmp$212.fixedBody, _M0FP37xmatrix8web__mbt9lib__core22range__if__none__match, true, _M0FP37xmatrix8web__mbt9lib__core23product__media__headers, _tmp$212.skipAuthorization, _tmp$212.hasMethodTarget)], 1);
  const _p$108 = "channels/:channelId/document/files/:file";
  const _tmp$214 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/files/:file", _tmp$213, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$108}`), w_none);
  const _tmp$215 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN2gpS2953();
  const _p$109 = "channels/:channelId/document/comments";
  const _tmp$216 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/comments", _tmp$215, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$109}`), w_none);
  const _tmp$217 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$110 = "channels/:channelId/document/transactions";
  const _tmp$218 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/transactions", _tmp$217, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$110}`), w_none);
  const _tmp$219 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$111 = "channels/:channelId/document/transactions/undo";
  const _tmp$220 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/transactions/undo", _tmp$219, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$111}`), w_none);
  const _tmp$221 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("GET");
  const _tmp$222 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$221.methodName, _tmp$221.hasBodyFlag, _tmp$221.bodyFlag, _tmp$221.binaryBody, _tmp$221.fixedBody, _tmp$221.requestHeaders, true, _M0FP37xmatrix8web__mbt9lib__core23product__media__headers, _tmp$221.skipAuthorization, _tmp$221.hasMethodTarget)], 1);
  const _p$112 = "channels/:channelId/document/comments/:commentId/attachments/:attachmentId";
  const _tmp$223 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/comments/:commentId/attachments/:attachmentId", _tmp$222, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$112}`), w_none);
  const _tmp$224 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$113 = "channels/:channelId/document/comments/:commentId";
  const _tmp$225 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/document/comments/:commentId", _tmp$224, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$113}`), w_none);
  const _tmp$226 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$114 = "channels/:channelId/norn-requests/:requestRef/answer";
  const _tmp$227 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/norn-requests/:requestRef/answer", _tmp$226, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$114}`), w_none);
  const _tmp$228 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$115 = "channels/:channelId/norn-requests/:requestRef/delegate";
  const _tmp$229 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/norn-requests/:requestRef/delegate", _tmp$228, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$115}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$230 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$116 = "channels/:channelId/norn-requests/:requestRef/reclaim";
  const _tmp$231 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/norn-requests/:requestRef/reclaim", _tmp$230, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$116}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$232 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$117 = "channels/:channelId/norn-requests/:requestRef/reopen";
  const _tmp$233 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/norn-requests/:requestRef/reopen", _tmp$232, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$117}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$234 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$118 = "channels/:channelId/page-edits/query";
  const _tmp$235 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/page-edits/query", _tmp$234, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$118}`), w_none);
  const _tmp$236 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$119 = "/api/channels/:channelId/memory-cursor-trail";
  const _p$120 = new _M0TPB5ArrayGsE(["limit"], 1);
  const _tmp$237 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/memory-cursor-trail", _tmp$236, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$119, _p$120), w_none);
  const _tmp$238 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN2gpS2953();
  const _p$121 = "channels/:channelId/quota-retries/:retryId";
  const _tmp$239 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/quota-retries/:retryId", _tmp$238, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$121}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$240 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$122 = "channels/:channelId/read";
  const _tmp$241 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/read", _tmp$240, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$122}`), w_none);
  const _tmp$242 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/settings-cards/:messageId", _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3gpuS2955(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2985, _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__putS2962());
  const _tmp$243 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$123 = "channels/:channelId/support-handoffs";
  const _tmp$244 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/support-handoffs", _tmp$243, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$123}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$245 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$124 = "channels/:channelId/transfer-proposals";
  const _tmp$246 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("channels/:channelId/transfer-proposals", _tmp$245, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$124}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$247 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$125 = "/api/messages/search";
  const _p$126 = new _M0TPB5ArrayGsE(["spaceId", "query", "cursor", "channelId", "from"], 5);
  const _tmp$248 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("messages/search", _tmp$247, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$125, _p$126), w_none);
  const _tmp$249 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$127 = "/api/search/rerank";
  const _tmp$250 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("search/rerank", _tmp$249, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$127), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$251 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("apps/github/install", _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2986, new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("GET", "integration")], 1));
  const _tmp$252 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$128 = "/api/auth/cli/device/approve";
  const _tmp$253 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("cli/device/approve", _tmp$252, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$128), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$254 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$129 = "/api/auth/cli/device/decline";
  const _tmp$255 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("cli/device/decline", _tmp$254, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$129), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$256 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$130 = "/api/auth/cli/device/describe";
  const _tmp$257 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("cli/device/describe", _tmp$256, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$130), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$258 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11p__no__bodyS2959();
  const _p$131 = "/api/auth/cli/device/start";
  const _tmp$259 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("cli/device/start", _tmp$258, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$131), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$260 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$132 = "/api/auth/cli/device/token";
  const _tmp$261 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("cli/device/token", _tmp$260, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$132), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$262 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11p__no__bodyS2959();
  const _p$133 = "/api/auth/cli/exchange-session";
  const _tmp$263 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("cli/exchange-session", _tmp$262, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$133), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__pS2966());
  const _tmp$264 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$134 = "/api/connectors/dingtalk/install/prepare";
  const _tmp$265 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("connectors/dingtalk/install/prepare", _tmp$264, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$134), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$266 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$135 = "/api/connectors/oauth/complete";
  const _tmp$267 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("connectors/oauth/complete", _tmp$266, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$135), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$268 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$136 = "/api/connectors/oauth/providers";
  const _p$137 = new _M0TPB5ArrayGsE(["spaceId"], 1);
  const _tmp$269 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("connectors/oauth/providers", _tmp$268, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$136, _p$137), w_none);
  const _tmp$270 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$138 = "/api/connectors/wecom/install/prepare";
  const _tmp$271 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("connectors/wecom/install/prepare", _tmp$270, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$138), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$272 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$139 = "/api/migrations/slack";
  const _tmp$273 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("migrations/slack", _tmp$272, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$139), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$274 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$140 = "/api/migrations/slack/oauth/approve";
  const _tmp$275 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("migrations/slack/oauth/approve", _tmp$274, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$140), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$276 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$141 = "/api/migrations/slack/oauth/start";
  const _tmp$277 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("migrations/slack/oauth/start", _tmp$276, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$141), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$278 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$142 = "/api/migrations/slack/oauth/token";
  const _tmp$279 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("migrations/slack/oauth/token", _tmp$278, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$142), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$280 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$143 = "/api/migrations/notion/prepare";
  const _tmp$281 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("migrations/notion/prepare", _tmp$280, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$143), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$282 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$144 = "/api/migrations/notion/discover";
  const _tmp$283 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("migrations/notion/discover", _tmp$282, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$144), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$284 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$145 = "/api/migrations/notion/sync-pages";
  const _tmp$285 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("migrations/notion/sync-pages", _tmp$284, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$145), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$286 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$146 = "/api/migrations/notion/import-batch";
  const _tmp$287 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("migrations/notion/import-batch", _tmp$286, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$146), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$288 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$147 = "/api/migrations/notion/oauth/start";
  const _tmp$289 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("migrations/notion/oauth/start", _tmp$288, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$147), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$290 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$148 = "/api/migrations/notion/oauth/complete";
  const _tmp$291 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("migrations/notion/oauth/complete", _tmp$290, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$148), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$292 = _M0FP37xmatrix8web__mbt9lib__core20method__with__target("POST");
  const _tmp$293 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$292.methodName, _tmp$292.hasBodyFlag, _tmp$292.bodyFlag, true, _tmp$292.fixedBody, ["content-type", "x-xmatrix-space-id", "x-xmatrix-source-key", "x-xmatrix-parent-page-id", "x-xmatrix-filename"], _tmp$292.streamResponse, _tmp$292.responseHeaders, _tmp$292.skipAuthorization, _tmp$292.hasMethodTarget)], 1);
  const _p$149 = "/api/migrations/notion/media";
  const _tmp$294 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$149);
  const _p$150 = "/api/migrations/notion/media";
  const _p$151 = new _M0TPB5ArrayGsE(["spaceId", "sourceKey", "parentPageId", "filename"], 4);
  const _tmp$295 = _M0FP37xmatrix8web__mbt9lib__core12r__entry__mt("migrations/notion/media", _tmp$293, _tmp$294, new _M0TPB5ArrayGUsRP37xmatrix8web__mbt9lib__core10TargetSpecEE([{ _0: "POST", _1: new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$150, _p$151) }], 1), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("POST", "media")], 1));
  const _tmp$296 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$152 = "/api/setup-intents";
  const _tmp$297 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("setup-intents", _tmp$296, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$152), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$298 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$153 = "setup-intents/:intentId";
  const _tmp$299 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("setup-intents/:intentId", _tmp$298, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$153}`), w_none);
  const _tmp$300 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$154 = "setup-intents/:intentId/approve";
  const _tmp$301 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("setup-intents/:intentId/approve", _tmp$300, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$154}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$302 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11p__no__bodyS2959();
  const _p$155 = "setup-intents/:intentId/decline";
  const _tmp$303 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("setup-intents/:intentId/decline", _tmp$302, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$155}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$304 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$156 = "/api/machine-daemons";
  const _tmp$305 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("machine-daemons", _tmp$304, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$156), w_none);
  const _tmp$306 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$157 = "/api/machine-daemons/cli-update-check";
  const _tmp$307 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("machine-daemons/cli-update-check", _tmp$306, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$157), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$308 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core20method__with__target("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST")], 2);
  const _p$158 = "/api/machine-daemons/harness-actions";
  const _tmp$309 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$158);
  const _p$159 = "/api/machine-daemons/harness-actions";
  const _p$160 = new _M0TPB5ArrayGsE(["machineId"], 1);
  const _tmp$310 = _M0FP37xmatrix8web__mbt9lib__core12r__entry__mt("machine-daemons/harness-actions", _tmp$308, _tmp$309, new _M0TPB5ArrayGUsRP37xmatrix8web__mbt9lib__core10TargetSpecEE([{ _0: "GET", _1: new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$159, _p$160) }], 1), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$311 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$161 = "machine-daemons/harness-actions/:controlId";
  const _tmp$312 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("machine-daemons/harness-actions/:controlId", _tmp$311, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$161}`), w_none);
  const _tmp$313 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$162 = "/api/machine-daemons/log-excerpts";
  const _tmp$314 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("machine-daemons/log-excerpts", _tmp$313, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$162), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$315 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$163 = "machine-daemons/log-excerpts/:controlId";
  const _tmp$316 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("machine-daemons/log-excerpts/:controlId", _tmp$315, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$163}`), w_none);
  const _tmp$317 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core20method__with__target("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST")], 2);
  const _p$164 = "/api/machine-daemons/worktree-actions";
  const _tmp$318 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$164);
  const _p$165 = "/api/machine-daemons/worktree-actions";
  const _p$166 = new _M0TPB5ArrayGsE(["machineId"], 1);
  const _tmp$319 = _M0FP37xmatrix8web__mbt9lib__core12r__entry__mt("machine-daemons/worktree-actions", _tmp$317, _tmp$318, new _M0TPB5ArrayGUsRP37xmatrix8web__mbt9lib__core10TargetSpecEE([{ _0: "GET", _1: new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$165, _p$166) }], 1), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$320 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$167 = "machine-daemons/worktree-actions/:controlId";
  const _tmp$321 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("machine-daemons/worktree-actions/:controlId", _tmp$320, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$167}`), w_none);
  const _tmp$322 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1dS2952();
  const _p$168 = "machines/:machineId";
  const _tmp$323 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("machines/:machineId", _tmp$322, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$168}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__delS2964());
  const _tmp$324 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("PUT")], 1);
  const _p$169 = "machines/:machineId/auto-assign";
  const _tmp$325 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("machines/:machineId/auto-assign", _tmp$324, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$169}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__putS2962());
  const _tmp$326 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$170 = "machines/:machineId/rejoin";
  const _tmp$327 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("machines/:machineId/rejoin", _tmp$326, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$170}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$328 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN4gppuS2956();
  const _p$171 = "machines/:machineId/name";
  const _tmp$329 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("machines/:machineId/name", _tmp$328, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$171}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("POST", "submission"), _M0FP37xmatrix8web__mbt9lib__core2kv("PUT", "submission")], 2));
  const _tmp$330 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$172 = "/api/machines/:machineId/resource-history";
  const _p$173 = new _M0TPB5ArrayGsE(["range"], 1);
  const _tmp$331 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("machines/:machineId/resource-history", _tmp$330, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$172, _p$173), w_none);
  const _tmp$332 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$174 = "/api/observable/desktop-daemon-failure";
  const _tmp$333 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("observable/desktop-daemon-failure", _tmp$332, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$174), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$334 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("observable/events", _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2987, w_none);
  const _tmp$335 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$175 = "/api/observable/onboarding-step";
  const _tmp$336 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("observable/onboarding-step", _tmp$335, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$175), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$337 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$176 = "/api/observable/startup-timing";
  const _tmp$338 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("observable/startup-timing", _tmp$337, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$176), w_none);
  const _tmp$339 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$177 = "/api/observable/channel-switch-timing";
  const _tmp$340 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("observable/channel-switch-timing", _tmp$339, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$177), w_none);
  const _tmp$341 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$178 = "/api/personal-space";
  const _tmp$342 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("personal-space", _tmp$341, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$178), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$343 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$179 = "/api/push/config";
  const _tmp$344 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("push/config", _tmp$343, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$179), w_none);
  const _tmp$345 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$180 = "/api/push/devices";
  const _tmp$346 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("push/devices", _tmp$345, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$180), w_none);
  const _tmp$347 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1dS2952();
  const _p$181 = "push/devices/:deviceId";
  const _tmp$348 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("push/devices/:deviceId", _tmp$347, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$181}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__delS2964());
  const _tmp$349 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core20method__with__target("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST")], 2);
  const _p$182 = "/api/shared-memory";
  const _tmp$350 = new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$182);
  const _p$183 = "/api/shared-memory";
  const _p$184 = new _M0TPB5ArrayGsE(["key", "prefix", "limit"], 3);
  const _tmp$351 = _M0FP37xmatrix8web__mbt9lib__core12r__entry__mt("shared-memory", _tmp$349, _tmp$350, new _M0TPB5ArrayGUsRP37xmatrix8web__mbt9lib__core10TargetSpecEE([{ _0: "GET", _1: new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$183, _p$184) }], 1), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$352 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST"), _M0FP37xmatrix8web__mbt9lib__core12method__body("DELETE", true)], 3);
  const _p$185 = "/api/workspaces";
  const _tmp$353 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("workspaces", _tmp$352, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$185), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("POST", "submission"), _M0FP37xmatrix8web__mbt9lib__core2kv("DELETE", "submission")], 2));
  const _tmp$354 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST");
  const _tmp$355 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$354.methodName, _tmp$354.hasBodyFlag, _tmp$354.bodyFlag, _tmp$354.binaryBody, _tmp$354.fixedBody, ["range"], true, _M0FP37xmatrix8web__mbt9lib__core23product__media__headers, _tmp$354.skipAuthorization, _tmp$354.hasMethodTarget)], 1);
  const _p$186 = "/api/relay-v2/message-attachments/product-media";
  const _tmp$356 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("relay-v2/message-attachments/product-media", _tmp$355, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$186), w_none);
  const _tmp$357 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$187 = "/api/relay-v2/message-attachments/product-media/stream-ticket";
  const _tmp$358 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("relay-v2/message-attachments/product-media/stream-ticket", _tmp$357, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$187), w_none);
  const _tmp$359 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("GET");
  const _tmp$360 = new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$359.methodName, _tmp$359.hasBodyFlag, _tmp$359.bodyFlag, _tmp$359.binaryBody, _tmp$359.fixedBody, _M0FP37xmatrix8web__mbt9lib__core22range__if__none__match, true, _M0FP37xmatrix8web__mbt9lib__core23product__media__headers, true, _tmp$359.hasMethodTarget);
  const _tmp$361 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("HEAD");
  const _tmp$362 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_tmp$360, new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$361.methodName, _tmp$361.hasBodyFlag, _tmp$361.bodyFlag, _tmp$361.binaryBody, _tmp$361.fixedBody, _M0FP37xmatrix8web__mbt9lib__core22range__if__none__match, true, _M0FP37xmatrix8web__mbt9lib__core23product__media__headers, true, _tmp$361.hasMethodTarget)], 2);
  const _p$188 = "/api/relay-v2/message-attachments/product-media/stream";
  const _p$189 = new _M0TPB5ArrayGsE(["ticket", "download"], 2);
  const _tmp$363 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("relay-v2/message-attachments/product-media/stream", _tmp$362, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$188, _p$189), w_none);
  const _tmp$364 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$190 = "/api/relay-v2/private-r2/blob-refs";
  const _tmp$365 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("relay-v2/private-r2/blob-refs", _tmp$364, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$190), w_none);
  const _tmp$366 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$191 = "/api/relay-v2/private-r2/upload-intents";
  const _tmp$367 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("relay-v2/private-r2/upload-intents", _tmp$366, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$191), w_none);
  const _tmp$368 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$192 = "relay-v2/private-r2/uploads/:intentId/multipart/complete/scope/:visibilityScopeId";
  const _tmp$369 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("relay-v2/private-r2/uploads/:intentId/multipart/complete/scope/:visibilityScopeId", _tmp$368, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$192}`), w_none);
  const _tmp$370 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$193 = "relay-v2/private-r2/uploads/:intentId/multipart/scope/:visibilityScopeId";
  const _tmp$371 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("relay-v2/private-r2/uploads/:intentId/multipart/scope/:visibilityScopeId", _tmp$370, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$193}`), w_none);
  const _tmp$372 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$194 = "/api/space-deletions";
  const _tmp$373 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("space-deletions", _tmp$372, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$194), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN10w__acct__gS2967());
  const _tmp$374 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$195 = "space-invites/:token";
  const _tmp$375 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("space-invites/:token", _tmp$374, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$195}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__pub__gS2972());
  const _tmp$376 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11p__no__bodyS2959();
  const _p$196 = "space-invites/:token/accept";
  const _tmp$377 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("space-invites/:token/accept", _tmp$376, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$196}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$378 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN2gpS2953();
  const _p$197 = "/api/spaces";
  const _tmp$379 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces", _tmp$378, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec6Static(_p$197), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$380 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("PATCH"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("DELETE")], 3);
  const _p$198 = "spaces/:spaceId";
  const _tmp$381 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId", _tmp$380, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$198}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__padS2965());
  const _tmp$382 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("PUT"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("DELETE")], 3);
  const _p$199 = "spaces/:spaceId/admission-policy";
  const _tmp$383 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/admission-policy", _tmp$382, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$199}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("PUT", "submission"), _M0FP37xmatrix8web__mbt9lib__core2kv("DELETE", "submission")], 2));
  const _tmp$384 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("GET");
  const _tmp$385 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/agent-registrations", new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$384.methodName, _tmp$384.hasBodyFlag, _tmp$384.bodyFlag, _tmp$384.binaryBody, _tmp$384.fixedBody, _tmp$384.requestHeaders, true, _tmp$384.responseHeaders, _tmp$384.skipAuthorization, _tmp$384.hasMethodTarget)], 1), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2988, w_none);
  const _tmp$386 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$200 = "spaces/:spaceId/agent-registrations/commands";
  const _tmp$387 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/agent-registrations/commands", _tmp$386, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$200}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$388 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$201 = "spaces/:spaceId/agent-registrations/query";
  const _tmp$389 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/agent-registrations/query", _tmp$388, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$201}`), w_none);
  const _tmp$390 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$202 = "spaces/:spaceId/agent-registrations/profiles";
  const _tmp$391 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/agent-registrations/profiles", _tmp$390, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$202}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$392 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections", _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2989, w_none);
  const _tmp$393 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$203 = "spaces/:spaceId/app-connections/cloudflare/logins";
  const _tmp$394 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/cloudflare/logins", _tmp$393, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$203}`), w_none);
  const _tmp$395 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1dS2952();
  const _p$204 = "spaces/:spaceId/app-connections/cloudflare/logins/:loginId";
  const _tmp$396 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/cloudflare/logins/:loginId", _tmp$395, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$204}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__dS2971());
  const _tmp$397 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN4gppuS2956();
  const _p$205 = "spaces/:spaceId/app-connections/dingtalk/install";
  const _tmp$398 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/dingtalk/install", _tmp$397, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$205}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("POST", "integration"), _M0FP37xmatrix8web__mbt9lib__core2kv("PUT", "integration")], 2));
  const _tmp$399 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3gpdS2954();
  const _p$206 = "spaces/:spaceId/app-connections/feishu/link";
  const _tmp$400 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/feishu/link", _tmp$399, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$206}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("POST", "integration"), _M0FP37xmatrix8web__mbt9lib__core2kv("DELETE", "integration")], 2));
  const _tmp$401 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN2gpS2953();
  const _p$207 = "spaces/:spaceId/app-connections/github/installations";
  const _tmp$402 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/github/installations", _tmp$401, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$207}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$403 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1dS2952();
  const _p$208 = "spaces/:spaceId/app-connections/github/installations/:installationId";
  const _tmp$404 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/github/installations/:installationId", _tmp$403, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$208}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__dS2971());
  const _tmp$405 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3gpuS2955();
  const _p$209 = "spaces/:spaceId/app-connections/gmail/mailboxes";
  const _tmp$406 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/gmail/mailboxes", _tmp$405, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$209}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("PUT", "integration")], 1));
  const _tmp$407 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN2gpS2953();
  const _p$210 = "spaces/:spaceId/app-connections/gmail/notifications";
  const _tmp$408 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/gmail/notifications", _tmp$407, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$210}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$409 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN2gpS2953();
  const _p$211 = "spaces/:spaceId/app-connections/google/picker";
  const _tmp$410 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/google/picker", _tmp$409, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$211}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("GET", "integration"), _M0FP37xmatrix8web__mbt9lib__core2kv("POST", "integration")], 2));
  const _tmp$411 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN2gpS2953();
  const _p$212 = "spaces/:spaceId/app-connections/googlechat/link";
  const _tmp$412 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/googlechat/link", _tmp$411, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$212}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$413 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$213 = "spaces/:spaceId/app-connections/sentry/install";
  const _tmp$414 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/sentry/install", _tmp$413, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$213}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$415 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$214 = "/api/spaces/:spaceId/app-connections/stripe/accounts";
  const _p$215 = new _M0TPB5ArrayGsE(["after"], 1);
  const _tmp$416 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/stripe/accounts", _tmp$415, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$214, _p$215), w_none);
  const _tmp$417 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN13d__bool__bodyS2960();
  const _p$216 = "spaces/:spaceId/app-connections/stripe/accounts/:accountId";
  const _tmp$418 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/stripe/accounts/:accountId", _tmp$417, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$216}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__dS2971());
  const _tmp$419 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3gpdS2954();
  const _p$217 = "spaces/:spaceId/app-connections/teams/link";
  const _tmp$420 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/teams/link", _tmp$419, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$217}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("POST", "integration"), _M0FP37xmatrix8web__mbt9lib__core2kv("DELETE", "integration")], 2));
  const _tmp$421 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3gpdS2954();
  const _p$218 = "spaces/:spaceId/app-connections/telegram/link";
  const _tmp$422 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/telegram/link", _tmp$421, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$218}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("POST", "integration"), _M0FP37xmatrix8web__mbt9lib__core2kv("DELETE", "integration")], 2));
  const _tmp$423 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN4gppuS2956();
  const _p$219 = "spaces/:spaceId/app-connections/wecom/install";
  const _tmp$424 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/wecom/install", _tmp$423, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$219}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("POST", "integration"), _M0FP37xmatrix8web__mbt9lib__core2kv("PUT", "integration")], 2));
  const _tmp$425 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN2gpS2953();
  const _p$220 = "spaces/:spaceId/app-connections/x/accounts";
  const _tmp$426 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/x/accounts", _tmp$425, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$220}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$427 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN13d__bool__bodyS2960();
  const _p$221 = "spaces/:spaceId/app-connections/x/accounts/:accountId";
  const _tmp$428 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/x/accounts/:accountId", _tmp$427, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$221}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__dS2971());
  const _tmp$429 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3padS2958();
  const _p$222 = "spaces/:spaceId/app-connections/:providerId";
  const _tmp$430 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/:providerId", _tmp$429, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$222}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("PATCH", "integration"), _M0FP37xmatrix8web__mbt9lib__core2kv("DELETE", "integration")], 2));
  const _tmp$431 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11p__no__bodyS2959();
  const _p$223 = "spaces/:spaceId/app-connections/:providerId/check";
  const _tmp$432 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/:providerId/check", _tmp$431, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$223}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$433 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/:providerId/completion", _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2990, w_none);
  const _tmp$434 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3gpuS2955();
  const _p$224 = "spaces/:spaceId/app-connections/:providerId/credentials";
  const _tmp$435 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/:providerId/credentials", _tmp$434, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$224}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("GET", "integration"), _M0FP37xmatrix8web__mbt9lib__core2kv("PUT", "integration")], 2));
  const _tmp$436 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$225 = "spaces/:spaceId/app-connections/:providerId/oauth/start";
  const _tmp$437 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/:providerId/oauth/start", _tmp$436, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$225}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN9w__int__pS2970());
  const _tmp$438 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3gpuS2955();
  const _p$226 = "spaces/:spaceId/app-connections/:providerId/policies";
  const _tmp$439 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-connections/:providerId/policies", _tmp$438, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$226}`), new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE([_M0FP37xmatrix8web__mbt9lib__core2kv("PUT", "integration")], 1));
  const _tmp$440 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$227 = "spaces/:spaceId/app-executions";
  const _tmp$441 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-executions", _tmp$440, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$227}`), w_none);
  const _tmp$442 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$228 = "spaces/:spaceId/app-executions/:executionId/retry";
  const _tmp$443 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/app-executions/:executionId/retry", _tmp$442, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$228}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$444 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$229 = "spaces/:spaceId/billing";
  const _tmp$445 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/billing", _tmp$444, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$229}`), w_none);
  const _tmp$446 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$230 = "spaces/:spaceId/billing/apple";
  const _tmp$447 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/billing/apple", _tmp$446, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$230}`), w_none);
  const _tmp$448 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$231 = "spaces/:spaceId/billing/google-play";
  const _tmp$449 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/billing/google-play", _tmp$448, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$231}`), w_none);
  const _tmp$450 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$232 = "spaces/:spaceId/billing/apple/prepare";
  const _tmp$451 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/billing/apple/prepare", _tmp$450, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$232}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$452 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$233 = "spaces/:spaceId/billing/google-play/prepare";
  const _tmp$453 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/billing/google-play/prepare", _tmp$452, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$233}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$454 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$234 = "spaces/:spaceId/billing/apple/reconcile";
  const _tmp$455 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/billing/apple/reconcile", _tmp$454, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$234}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$456 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$235 = "spaces/:spaceId/billing/google-play/reconcile";
  const _tmp$457 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/billing/google-play/reconcile", _tmp$456, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$235}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$458 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$236 = "spaces/:spaceId/billing/redeem";
  const _tmp$459 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/billing/redeem", _tmp$458, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$236}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$460 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$237 = "spaces/:spaceId/billing/checkout";
  const _tmp$461 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/billing/checkout", _tmp$460, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$237}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$462 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$238 = "spaces/:spaceId/billing/credits/checkout";
  const _tmp$463 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/billing/credits/checkout", _tmp$462, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$238}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$464 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$239 = "spaces/:spaceId/billing/credits/reconcile";
  const _tmp$465 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/billing/credits/reconcile", _tmp$464, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$239}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$466 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$240 = "spaces/:spaceId/billing/portal";
  const _tmp$467 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/billing/portal", _tmp$466, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$240}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$468 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$241 = "spaces/:spaceId/billing/reconcile";
  const _tmp$469 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/billing/reconcile", _tmp$468, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$241}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$470 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$242 = "spaces/:spaceId/channel-about";
  const _tmp$471 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/channel-about", _tmp$470, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$242}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$472 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/channel-transfers", _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2991, w_none);
  const _tmp$473 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$243 = "spaces/:spaceId/channel-transfers/:proposalId/ack";
  const _tmp$474 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/channel-transfers/:proposalId/ack", _tmp$473, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$243}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$475 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3gpaS2957();
  const _p$244 = "spaces/:spaceId/channel-view-preference";
  const _tmp$476 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/channel-view-preference", _tmp$475, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$244}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN8w__patchS2963());
  const _tmp$477 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$245 = "spaces/:spaceId/channels/:channelId/deletion";
  const _tmp$478 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/channels/:channelId/deletion", _tmp$477, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$245}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$479 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$246 = "/api/spaces/:spaceId/containers/:containerId/blocks";
  const _p$247 = new _M0TPB5ArrayGsE(["limit", "order"], 2);
  const _tmp$480 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/containers/:containerId/blocks", _tmp$479, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec12TemplatePick(_p$246, _p$247), w_none);
  const _tmp$481 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3padS2958();
  const _p$248 = "spaces/:spaceId/containers/:containerId/blocks/:blockId";
  const _tmp$482 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/containers/:containerId/blocks/:blockId", _tmp$481, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$248}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__padS2965());
  const _tmp$483 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$249 = "spaces/:spaceId/cross-space-read-grants/:grantId";
  const _tmp$484 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/cross-space-read-grants/:grantId", _tmp$483, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$249}`), w_none);
  const _tmp$485 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$250 = "spaces/:spaceId/cross-space-read-grants/:grantId/decision";
  const _tmp$486 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/cross-space-read-grants/:grantId/decision", _tmp$485, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$250}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$487 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/faces/*", _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2992, w_none);
  const _tmp$488 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/governance/*", _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN4gppuS2956(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2993, w_none);
  const _tmp$489 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$251 = "spaces/:spaceId/invite-emails";
  const _tmp$490 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/invite-emails", _tmp$489, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$251}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$491 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$252 = "spaces/:spaceId/invites";
  const _tmp$492 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/invites", _tmp$491, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$252}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$493 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$253 = "spaces/:spaceId/join";
  const _tmp$494 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/join", _tmp$493, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$253}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$495 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$254 = "spaces/:spaceId/join-requests";
  const _tmp$496 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/join-requests", _tmp$495, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$254}`), w_none);
  const _tmp$497 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$255 = "spaces/:spaceId/join-requests/:requestId/decide";
  const _tmp$498 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/join-requests/:requestId/decide", _tmp$497, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$255}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$499 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$256 = "spaces/:spaceId/launch-preview";
  const _tmp$500 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/launch-preview", _tmp$499, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$256}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$501 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$257 = "spaces/:spaceId/launch-targets";
  const _tmp$502 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/launch-targets", _tmp$501, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$257}`), w_none);
  const _tmp$503 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$258 = "spaces/:spaceId/voice/codex/status";
  const _tmp$504 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/voice/codex/status", _tmp$503, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$258}`), w_none);
  const _tmp$505 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$259 = "spaces/:spaceId/voice/codex/actions";
  const _tmp$506 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/voice/codex/actions", _tmp$505, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$259}`), w_none);
  const _tmp$507 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$260 = "spaces/:spaceId/voice/codex/actions/:controlId";
  const _tmp$508 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/voice/codex/actions/:controlId", _tmp$507, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$260}`), w_none);
  const _tmp$509 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN3gpaS2957();
  const _p$261 = "spaces/:spaceId/locale-preference";
  const _tmp$510 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/locale-preference", _tmp$509, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$261}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN8w__patchS2963());
  const _tmp$511 = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("PATCH")], 1);
  const _p$262 = "spaces/:spaceId/member-permissions";
  const _tmp$512 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/member-permissions", _tmp$511, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$262}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN8w__patchS2963());
  const _tmp$513 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$263 = "spaces/:spaceId/members";
  const _tmp$514 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/members", _tmp$513, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$263}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$515 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1dS2952();
  const _p$264 = "spaces/:spaceId/members/:userId";
  const _tmp$516 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/members/:userId", _tmp$515, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$264}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6w__delS2964());
  const _tmp$517 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$265 = "spaces/:spaceId/norn-programs/:programId";
  const _tmp$518 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/norn-programs/:programId", _tmp$517, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$265}`), w_none);
  const _tmp$519 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$266 = "spaces/:spaceId/norn-requests";
  const _tmp$520 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/norn-requests", _tmp$519, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$266}`), w_none);
  const _tmp$521 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$267 = "spaces/:spaceId/norn-requests/:requestRef";
  const _tmp$522 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/norn-requests/:requestRef", _tmp$521, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$267}`), w_none);
  const _tmp$523 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/page-links/*", new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("PUT"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("DELETE")], 4), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2994, w_none);
  const _tmp$524 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/page-migration/*", new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("PUT"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("PATCH")], 4), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2995, w_none);
  const _tmp$525 = _M0FP37xmatrix8web__mbt9lib__core13plain__method("GET");
  const _tmp$526 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/pages/*", new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([new _M0TP37xmatrix8web__mbt9lib__core18MbtProxyMethodMeta(_tmp$525.methodName, _tmp$525.hasBodyFlag, _tmp$525.bodyFlag, _tmp$525.binaryBody, _tmp$525.fixedBody, _M0FP37xmatrix8web__mbt9lib__core22range__if__none__match, true, _tmp$525.responseHeaders, _tmp$525.skipAuthorization, _tmp$525.hasMethodTarget), _M0FP37xmatrix8web__mbt9lib__core13plain__method("POST"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("PUT"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("PATCH"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("DELETE")], 5), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2996, w_none);
  const _tmp$527 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11p__no__bodyS2959();
  const _p$268 = "spaces/:spaceId/restore";
  const _tmp$528 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/restore", _tmp$527, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$268}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$529 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/secrets/*", new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE([_M0FP37xmatrix8web__mbt9lib__core13plain__method("GET"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("PUT"), _M0FP37xmatrix8web__mbt9lib__core13plain__method("DELETE")], 3), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2997, w_none);
  const _tmp$530 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950();
  const _p$269 = "spaces/:spaceId/support-handoffs/:grantId";
  const _tmp$531 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/support-handoffs/:grantId", _tmp$530, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$269}`), w_none);
  const _tmp$532 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$270 = "spaces/:spaceId/support-handoffs/:grantId/replies";
  const _tmp$533 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/support-handoffs/:grantId/replies", _tmp$532, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$270}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$534 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$271 = "spaces/:spaceId/support-handoffs/:grantId/revoke";
  const _tmp$535 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/support-handoffs/:grantId/revoke", _tmp$534, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$271}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$536 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/support-handoffs/:grantId/:part", _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1gS2950(), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN6constrS2998, w_none);
  const _tmp$537 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$272 = "spaces/:spaceId/welcome";
  const _tmp$538 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/welcome", _tmp$537, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$272}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$539 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN11p__no__bodyS2959();
  const _p$273 = "spaces/:spaceId/standby-collaborator/prepare";
  const _tmp$540 = _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/standby-collaborator/prepare", _tmp$539, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$273}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961());
  const _tmp$541 = _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN1pS2951();
  const _p$274 = "spaces/:spaceId/standby-collaborator";
  return new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core13RouteEntryDefE([_tmp$3, _tmp$5, _tmp$7, _tmp$9, _tmp$11, _tmp$13, _tmp$15, _tmp$17, _tmp$19, _tmp$21, _tmp$23, _tmp$25, _tmp$28, _tmp$30, _tmp$32, _tmp$34, _tmp$36, _tmp$38, _tmp$40, _tmp$42, _tmp$44, _tmp$46, _tmp$48, _tmp$50, _tmp$52, _tmp$54, _tmp$56, _tmp$58, _tmp$60, _tmp$62, _tmp$63, _tmp$64, _tmp$66, _tmp$68, _tmp$73, _tmp$76, _tmp$79, _tmp$82, _tmp$85, _tmp$87, _tmp$89, _tmp$91, _tmp$93, _tmp$95, _tmp$97, _tmp$99, _tmp$101, _tmp$103, _tmp$105, _tmp$108, _tmp$110, _tmp$112, _tmp$114, _tmp$116, _tmp$118, _tmp$120, _tmp$122, _tmp$124, _tmp$127, _tmp$128, _tmp$130, _tmp$131, _tmp$133, _tmp$135, _tmp$137, _tmp$139, _tmp$141, _tmp$142, _tmp$144, _tmp$146, _tmp$148, _tmp$150, _tmp$152, _tmp$154, _tmp$156, _tmp$158, _tmp$160, _tmp$162, _tmp$164, _tmp$166, _tmp$172, _tmp$174, _tmp$176, _tmp$178, _tmp$180, _tmp$182, _tmp$184, _tmp$186, _tmp$188, _tmp$190, _tmp$192, _tmp$194, _tmp$196, _tmp$198, _tmp$200, _tmp$202, _tmp$204, _tmp$206, _tmp$208, _tmp$211, _tmp$214, _tmp$216, _tmp$218, _tmp$220, _tmp$223, _tmp$225, _tmp$227, _tmp$229, _tmp$231, _tmp$233, _tmp$235, _tmp$237, _tmp$239, _tmp$241, _tmp$242, _tmp$244, _tmp$246, _tmp$248, _tmp$250, _tmp$251, _tmp$253, _tmp$255, _tmp$257, _tmp$259, _tmp$261, _tmp$263, _tmp$265, _tmp$267, _tmp$269, _tmp$271, _tmp$273, _tmp$275, _tmp$277, _tmp$279, _tmp$281, _tmp$283, _tmp$285, _tmp$287, _tmp$289, _tmp$291, _tmp$295, _tmp$297, _tmp$299, _tmp$301, _tmp$303, _tmp$305, _tmp$307, _tmp$310, _tmp$312, _tmp$314, _tmp$316, _tmp$319, _tmp$321, _tmp$323, _tmp$325, _tmp$327, _tmp$329, _tmp$331, _tmp$333, _tmp$334, _tmp$336, _tmp$338, _tmp$340, _tmp$342, _tmp$344, _tmp$346, _tmp$348, _tmp$351, _tmp$353, _tmp$356, _tmp$358, _tmp$363, _tmp$365, _tmp$367, _tmp$369, _tmp$371, _tmp$373, _tmp$375, _tmp$377, _tmp$379, _tmp$381, _tmp$383, _tmp$385, _tmp$387, _tmp$389, _tmp$391, _tmp$392, _tmp$394, _tmp$396, _tmp$398, _tmp$400, _tmp$402, _tmp$404, _tmp$406, _tmp$408, _tmp$410, _tmp$412, _tmp$414, _tmp$416, _tmp$418, _tmp$420, _tmp$422, _tmp$424, _tmp$426, _tmp$428, _tmp$430, _tmp$432, _tmp$433, _tmp$435, _tmp$437, _tmp$439, _tmp$441, _tmp$443, _tmp$445, _tmp$447, _tmp$449, _tmp$451, _tmp$453, _tmp$455, _tmp$457, _tmp$459, _tmp$461, _tmp$463, _tmp$465, _tmp$467, _tmp$469, _tmp$471, _tmp$472, _tmp$474, _tmp$476, _tmp$478, _tmp$480, _tmp$482, _tmp$484, _tmp$486, _tmp$487, _tmp$488, _tmp$490, _tmp$492, _tmp$494, _tmp$496, _tmp$498, _tmp$500, _tmp$502, _tmp$504, _tmp$506, _tmp$508, _tmp$510, _tmp$512, _tmp$514, _tmp$516, _tmp$518, _tmp$520, _tmp$522, _tmp$523, _tmp$524, _tmp$526, _tmp$528, _tmp$529, _tmp$531, _tmp$533, _tmp$535, _tmp$536, _tmp$538, _tmp$540, _M0FP37xmatrix8web__mbt9lib__core8r__entry("spaces/:spaceId/standby-collaborator", _tmp$541, new _M0DTP37xmatrix8web__mbt9lib__core10TargetSpec8Template(`/api/${_p$274}`), _M0FP37xmatrix8web__mbt9lib__core18build__route__defsN7w__postS2961())], 266);
}
function _M0FP37xmatrix8web__mbt9lib__core32get__xmatrix__proxy__route__meta(pattern) {
  const _bind$3 = _M0MPB3Map3getGsiE(_M0FP37xmatrix8web__mbt9lib__core33cached__route__index__by__pattern, pattern);
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    const _idx = _Some;
    if (_idx < 0 || _idx >= _M0FP37xmatrix8web__mbt9lib__core19cached__route__defs.len) {
      $panic();
    }
    const def = _M0FP37xmatrix8web__mbt9lib__core19cached__route__defs.buf[_idx];
    let has_static;
    let static_target;
    _L: {
      const _bind$4 = def.target;
      if (_bind$4.$tag === 0) {
        const _Static = _bind$4;
        const _s = _Static._0;
        has_static = true;
        static_target = _s;
        break _L;
      } else {
        has_static = false;
        static_target = "";
        break _L;
      }
    }
    const _tmp$2 = def.pattern;
    const _bind$4 = def.methods;
    const _tmp$3 = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core18MbtProxyMethodMetaE(_bind$4.buf, 0, _bind$4.len));
    const _bind$5 = def.webOnly;
    return new _M0TP37xmatrix8web__mbt9lib__core17MbtProxyRouteMeta(_idx, _tmp$2, _tmp$3, has_static, static_target, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core11MbtKeyValueE(_bind$5.buf, 0, _bind$5.len)));
  }
}
function _M0FP37xmatrix8web__mbt9lib__core10lookup__kv(entries, key) {
  const _bind$3 = entries.length;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const entry = entries[_];
      if (entry.key === key) {
        return entry.value;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8web__mbt9lib__core16param__or__empty(params, key) {
  const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core10lookup__kv(params, key);
  if (_bind$3 === undefined) {
    return "";
  } else {
    const _Some = _bind$3;
    return _Some;
  }
}
function _M0FP37xmatrix8web__mbt9lib__core30is__uri__component__unreserved(cp) {
  return cp >= 65 && cp <= 90 || (cp >= 97 && cp <= 122 || (cp >= 48 && cp <= 57 || (cp === 45 || (cp === 95 || (cp === 46 || (cp === 33 || (cp === 126 || (cp === 42 || (cp === 39 || (cp === 40 || cp === 41))))))))));
}
function _M0FP37xmatrix8web__mbt9lib__core17hex__upper__digit(n) {
  return n < 10 ? 48 + n | 0 : 55 + n | 0;
}
function _M0FP37xmatrix8web__mbt9lib__core16write__pct__byte(buf, byte_val) {
  _M0IPB13StringBuilderPB6Logger11write__char(buf, 37);
  _M0IPB13StringBuilderPB6Logger11write__char(buf, _M0FP37xmatrix8web__mbt9lib__core17hex__upper__digit(byte_val >> 4 & 15));
  _M0IPB13StringBuilderPB6Logger11write__char(buf, _M0FP37xmatrix8web__mbt9lib__core17hex__upper__digit(byte_val & 15));
}
function _M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      const cu = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
      let cp;
      if (cu >= 55296 && (cu <= 56319 && (i + 1 | 0) < len)) {
        const _tmp$3 = i + 1 | 0;
        const lo = _tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob();
        if (lo >= 56320 && lo <= 57343) {
          i = i + 2 | 0;
          cp = (65536 + (cu - 55296 << 10) | 0) + (lo - 56320 | 0) | 0;
        } else {
          i = i + 1 | 0;
          cp = cu;
        }
      } else {
        i = i + 1 | 0;
        cp = cu;
      }
      if (_M0FP37xmatrix8web__mbt9lib__core30is__uri__component__unreserved(cp)) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, cp);
      } else {
        if (cp < 128) {
          _M0FP37xmatrix8web__mbt9lib__core16write__pct__byte(buf, cp);
        } else {
          if (cp < 2048) {
            _M0FP37xmatrix8web__mbt9lib__core16write__pct__byte(buf, 192 | cp >> 6);
            _M0FP37xmatrix8web__mbt9lib__core16write__pct__byte(buf, 128 | cp & 63);
          } else {
            if (cp < 65536) {
              _M0FP37xmatrix8web__mbt9lib__core16write__pct__byte(buf, 224 | cp >> 12);
              _M0FP37xmatrix8web__mbt9lib__core16write__pct__byte(buf, 128 | cp >> 6 & 63);
              _M0FP37xmatrix8web__mbt9lib__core16write__pct__byte(buf, 128 | cp & 63);
            } else {
              _M0FP37xmatrix8web__mbt9lib__core16write__pct__byte(buf, 240 | cp >> 18);
              _M0FP37xmatrix8web__mbt9lib__core16write__pct__byte(buf, 128 | cp >> 12 & 63);
              _M0FP37xmatrix8web__mbt9lib__core16write__pct__byte(buf, 128 | cp >> 6 & 63);
              _M0FP37xmatrix8web__mbt9lib__core16write__pct__byte(buf, 128 | cp & 63);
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
function _M0FP37xmatrix8web__mbt9lib__core23encode__form__component(s) {
  const encoded = _M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(s);
  const len = encoded.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      const c = _tmp$2 >>> 0 < encoded.length ? encoded.charCodeAt(_tmp$2) : $oob();
      let _tmp$3;
      if (c === 37) {
        let _tmp$4;
        if ((i + 2 | 0) < len) {
          let _tmp$5;
          const _tmp$6 = i + 1 | 0;
          if ((_tmp$6 >>> 0 < encoded.length ? encoded.charCodeAt(_tmp$6) : $oob()) === 50) {
            const _tmp$7 = i + 2 | 0;
            _tmp$5 = (_tmp$7 >>> 0 < encoded.length ? encoded.charCodeAt(_tmp$7) : $oob()) === 48;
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
      if (_tmp$3) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 43);
        i = i + 3 | 0;
      } else {
        if (c === 33) {
          const _p = "%21";
          buf.val = `${buf.val}${_p}`;
          i = i + 1 | 0;
        } else {
          if (c === 39) {
            const _p = "%27";
            buf.val = `${buf.val}${_p}`;
            i = i + 1 | 0;
          } else {
            if (c === 40) {
              const _p = "%28";
              buf.val = `${buf.val}${_p}`;
              i = i + 1 | 0;
            } else {
              if (c === 41) {
                const _p = "%29";
                buf.val = `${buf.val}${_p}`;
                i = i + 1 | 0;
              } else {
                if (c === 126) {
                  const _p = "%7E";
                  buf.val = `${buf.val}${_p}`;
                  i = i + 1 | 0;
                } else {
                  _M0IPB13StringBuilderPB6Logger11write__char(buf, c);
                  i = i + 1 | 0;
                }
              }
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
function _M0FP37xmatrix8web__mbt9lib__core20format__query__pairs(pairs) {
  if (pairs.len === 0) {
    return "";
  }
  const parts = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = pairs.len;
  const _bind$4 = pairs.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const pair = _bind$4[_];
      const _k = pair._0;
      const _v = pair._1;
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(parts, `${_M0FP37xmatrix8web__mbt9lib__core23encode__form__component(_k)}=${_M0FP37xmatrix8web__mbt9lib__core23encode__form__component(_v)}`);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array5Array4joinGsE(parts, _M0FP37xmatrix8web__mbt9lib__core20format__query__pairsN6recordS3042);
}
function _M0FP37xmatrix8web__mbt9lib__core18with__query__pairs(base, pairs) {
  const q = _M0FP37xmatrix8web__mbt9lib__core20format__query__pairs(pairs);
  return q.length > 0 ? `${base}?${q}` : base;
}
function _M0FP37xmatrix8web__mbt9lib__core18pick__query__pairs(query, keys) {
  const out = new _M0TPB5ArrayGUssEE([], 0);
  const _bind$3 = keys.len;
  const _bind$4 = keys.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const key = _bind$4[_];
      const _bind$5 = _M0FP37xmatrix8web__mbt9lib__core10lookup__kv(query, key);
      if (_bind$5 === undefined) {
      } else {
        const _Some = _bind$5;
        const _v = _Some;
        if (_v.length > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(out, { _0: key, _1: _v });
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8web__mbt9lib__core16is__ascii__alpha(c) {
  return c >= 65 && c <= 90 || c >= 97 && c <= 122;
}
function _M0FP37xmatrix8web__mbt9lib__core15is__ident__char(c) {
  return _M0FP37xmatrix8web__mbt9lib__core16is__ascii__alpha(c) || (c >= 48 && c <= 57 || c === 95);
}
function _M0FP37xmatrix8web__mbt9lib__core22render__path__template(tmpl, params) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = tmpl.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      if ((_tmp$2 >>> 0 < tmpl.length ? tmpl.charCodeAt(_tmp$2) : $oob()) === 58) {
        const start = i + 1 | 0;
        let end = start;
        while (true) {
          let _tmp$3;
          if (end < len) {
            const _tmp$4 = end;
            _tmp$3 = _M0FP37xmatrix8web__mbt9lib__core15is__ident__char(_tmp$4 >>> 0 < tmpl.length ? tmpl.charCodeAt(_tmp$4) : $oob());
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            end = end + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const key = tmpl.substring(start, end);
        const _p = _M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(_M0FP37xmatrix8web__mbt9lib__core16param__or__empty(params, key));
        buf.val = `${buf.val}${_p}`;
        i = end;
      } else {
        const _tmp$3 = i;
        _M0IPB13StringBuilderPB6Logger11write__char(buf, _tmp$3 >>> 0 < tmpl.length ? tmpl.charCodeAt(_tmp$3) : $oob());
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt9lib__core9ok__route(route) {
  return new _M0TP37xmatrix8web__mbt9lib__core24MbtProxyTargetResolution(true, route, 0, "");
}
function _M0FP37xmatrix8web__mbt9lib__core10err__route(status, message) {
  return new _M0TP37xmatrix8web__mbt9lib__core24MbtProxyTargetResolution(false, "", status, message);
}
function _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(code) {
  return code === 32 || (code === 9 || (code === 10 || (code === 13 || (code === 11 || (code === 12 || (code === 160 || code === 65279))))));
}
function _M0FP37xmatrix8web__mbt9lib__core9trim__str(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp$2;
    if (start < len) {
      const _tmp$3 = start;
      _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob());
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      start = start + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let end = len;
  while (true) {
    let _tmp$2;
    if (end > start) {
      const _tmp$3 = end - 1 | 0;
      _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob());
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      end = end - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return start === 0 && end === len ? s : s.substring(start, end);
}
function _M0FP37xmatrix8web__mbt9lib__core20eval__custom__target(name, params, query, rest) {
  _L: {
    switch (name) {
      case "agent_instance_interrupt": {
        break _L;
      }
      case "agent_instance": {
        break _L;
      }
      case "channels_get": {
        const pairs = _M0FP37xmatrix8web__mbt9lib__core18pick__query__pairs(query, new _M0TPB5ArrayGsE(["spaceId"], 1));
        const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core10lookup__kv(query, "catalogSyncToken");
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _token = _Some;
          if (_token.length > 0 && _token.length <= 8192) {
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(pairs, { _0: "catalogSyncToken", _1: _token });
          }
        }
        return _M0FP37xmatrix8web__mbt9lib__core9ok__route(_M0FP37xmatrix8web__mbt9lib__core18with__query__pairs("/api/channels", pairs));
      }
      case "share_resolve": {
        const kind = _M0FP37xmatrix8web__mbt9lib__core16param__or__empty(params, "kind") === "channel" ? "channel" : "page";
        return _M0FP37xmatrix8web__mbt9lib__core9ok__route(`/api/share/resolve/${kind}/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(_M0FP37xmatrix8web__mbt9lib__core16param__or__empty(params, "publicId"))}`);
      }
      case "decision_evidence": {
        const pairs$2 = new _M0TPB5ArrayGUssEE([], 0);
        let _bind_buf = ["refId", "after"];
        let _bind_len = 2;
        const _bind$4 = _bind_len;
        const _bind$5 = _bind_buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$4) {
            const key = _bind$5[_];
            const _bind$6 = _M0FP37xmatrix8web__mbt9lib__core10lookup__kv(query, key);
            if (_bind$6 === undefined) {
            } else {
              const _Some = _bind$6;
              const _v = _Some;
              _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(pairs$2, { _0: key, _1: _v });
            }
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const base = _M0FP37xmatrix8web__mbt9lib__core22render__path__template("/api/channels/:channelId/messages/:messageId/decision-evidence", params);
        return _M0FP37xmatrix8web__mbt9lib__core9ok__route(_M0FP37xmatrix8web__mbt9lib__core18with__query__pairs(base, pairs$2));
      }
      case "github_app_install": {
        const pairs$3 = new _M0TPB5ArrayGUssEE([{ _0: "spaceId", _1: _M0FP37xmatrix8web__mbt9lib__core16param__or__empty(query, "spaceId") }], 1);
        const mode = _M0FP37xmatrix8web__mbt9lib__core16param__or__empty(query, "mode");
        if (mode === "add" || (mode === "manage" || (mode === "install" || mode === "account"))) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(pairs$3, { _0: "mode", _1: mode });
        }
        const inst_id = _M0FP37xmatrix8web__mbt9lib__core16param__or__empty(query, "installationId");
        if (inst_id.length > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(pairs$3, { _0: "installationId", _1: inst_id });
        }
        return _M0FP37xmatrix8web__mbt9lib__core9ok__route(`/api/apps/github/install?${_M0FP37xmatrix8web__mbt9lib__core20format__query__pairs(pairs$3)}`);
      }
      case "observable_events": {
        const pairs$4 = _M0FP37xmatrix8web__mbt9lib__core18pick__query__pairs(query, new _M0TPB5ArrayGsE(["limit", "since"], 2));
        let _bind_buf$2 = ["eventType", "channelId", "agentId"];
        let _bind_len$2 = 3;
        const _bind$6 = _bind_len$2;
        const _bind$7 = _bind_buf$2;
        let _tmp$3 = 0;
        while (true) {
          const _ = _tmp$3;
          if (_ < _bind$6) {
            const key = _bind$7[_];
            const _bind$8 = query.length;
            let _tmp$4 = 0;
            while (true) {
              const _$2 = _tmp$4;
              if (_$2 < _bind$8) {
                const entry = query[_$2];
                if (entry.key === key) {
                  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(pairs$4, { _0: key, _1: entry.value });
                }
                _tmp$4 = _$2 + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            _tmp$3 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return _M0FP37xmatrix8web__mbt9lib__core9ok__route(_M0FP37xmatrix8web__mbt9lib__core18with__query__pairs("/api/observable/events", pairs$4));
      }
      case "space_agent_registrations": {
        const base$2 = _M0FP37xmatrix8web__mbt9lib__core22render__path__template("/api/spaces/:spaceId/agent-registrations", params);
        const suffix = _M0FP37xmatrix8web__mbt9lib__core16param__or__empty(query, "quota") === "refresh" ? "?quota=refresh" : "";
        return _M0FP37xmatrix8web__mbt9lib__core9ok__route(`${base$2}${suffix}`);
      }
      case "space_app_connections": {
        const base$3 = _M0FP37xmatrix8web__mbt9lib__core22render__path__template("/api/spaces/:spaceId/app-connections", params);
        const ch = _M0FP37xmatrix8web__mbt9lib__core9trim__str(_M0FP37xmatrix8web__mbt9lib__core16param__or__empty(query, "channelId"));
        const suffix$2 = ch.length > 0 ? `?channelId=${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(ch)}` : "";
        return _M0FP37xmatrix8web__mbt9lib__core9ok__route(`${base$3}${suffix$2}`);
      }
      case "space_app_completion": {
        const source = _M0FP37xmatrix8web__mbt9lib__core16param__or__empty(query, "source");
        const channel_id = _M0FP37xmatrix8web__mbt9lib__core16param__or__empty(query, "channelId");
        if (source.length === 0 || channel_id.length === 0) {
          return _M0FP37xmatrix8web__mbt9lib__core10err__route(400, "source and channelId are required");
        }
        const parent = _M0FP37xmatrix8web__mbt9lib__core16param__or__empty(query, "parent");
        const base$4 = _M0FP37xmatrix8web__mbt9lib__core22render__path__template("/api/spaces/:spaceId/app-connections/:providerId/completion", params);
        const parent_q = parent.length > 0 ? `&parent=${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(parent)}` : "";
        return _M0FP37xmatrix8web__mbt9lib__core9ok__route(`${base$4}?source=${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(source)}&channelId=${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(channel_id)}${parent_q}`);
      }
      case "space_secrets": {
        const base$5 = _M0FP37xmatrix8web__mbt9lib__core22render__path__template("/api/spaces/:spaceId/secrets", params);
        if (rest.length === 0) {
          return _M0FP37xmatrix8web__mbt9lib__core9ok__route(base$5);
        } else {
          const segs = new _M0TPB5ArrayGsE([], 0);
          const _bind$8 = rest.length;
          let _tmp$4 = 0;
          while (true) {
            const _ = _tmp$4;
            if (_ < _bind$8) {
              const seg = rest[_];
              _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(segs, seg);
              _tmp$4 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const joined = _M0MPC15array5Array4joinGsE(segs, _M0FP37xmatrix8web__mbt9lib__core20eval__custom__targetN6recordS3089);
          return _M0FP37xmatrix8web__mbt9lib__core9ok__route(`${base$5}/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(joined)}`);
        }
      }
      case "support_handoff_part": {
        const raw_part = _M0FP37xmatrix8web__mbt9lib__core16param__or__empty(params, "part");
        const part = raw_part === "messages" || (raw_part === "diagnostics" || raw_part === "logs") ? raw_part : _M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(raw_part);
        const base$6 = `${_M0FP37xmatrix8web__mbt9lib__core22render__path__template("/api/spaces/:spaceId/support-handoffs/:grantId/", params)}${part}`;
        return _M0FP37xmatrix8web__mbt9lib__core9ok__route(_M0FP37xmatrix8web__mbt9lib__core18with__query__pairs(base$6, _M0FP37xmatrix8web__mbt9lib__core18pick__query__pairs(query, new _M0TPB5ArrayGsE(["limit", "beforeSequence"], 2))));
      }
      default: {
        return _M0FP37xmatrix8web__mbt9lib__core10err__route(404, "Not found");
      }
    }
  }
  const space_id = _M0FP37xmatrix8web__mbt9lib__core9trim__str(_M0FP37xmatrix8web__mbt9lib__core16param__or__empty(query, "spaceId"));
  const channel_id = _M0FP37xmatrix8web__mbt9lib__core9trim__str(_M0FP37xmatrix8web__mbt9lib__core16param__or__empty(query, "channelId"));
  if (space_id.length === 0 || channel_id.length === 0) {
    return _M0FP37xmatrix8web__mbt9lib__core10err__route(400, "spaceId and channelId are required");
  }
  const base = `/api/spaces/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(space_id)}/channels/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(channel_id)}/agent-instances/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(_M0FP37xmatrix8web__mbt9lib__core16param__or__empty(params, "instanceId"))}`;
  return _M0FP37xmatrix8web__mbt9lib__core9ok__route(name === "agent_instance_interrupt" ? `${base}/interrupt` : base);
}
function _M0FP37xmatrix8web__mbt9lib__core18eval__target__spec(spec, params, query, raw_search, rest) {
  switch (spec.$tag) {
    case 0: {
      const _Static = spec;
      const _s = _Static._0;
      return _M0FP37xmatrix8web__mbt9lib__core9ok__route(_s);
    }
    case 1: {
      const _Template = spec;
      const _tmpl = _Template._0;
      return _M0FP37xmatrix8web__mbt9lib__core9ok__route(_M0FP37xmatrix8web__mbt9lib__core22render__path__template(_tmpl, params));
    }
    case 2: {
      const _TemplatePick = spec;
      const _tmpl$2 = _TemplatePick._0;
      const _keys = _TemplatePick._1;
      return _M0FP37xmatrix8web__mbt9lib__core9ok__route(_M0FP37xmatrix8web__mbt9lib__core18with__query__pairs(_M0FP37xmatrix8web__mbt9lib__core22render__path__template(_tmpl$2, params), _M0FP37xmatrix8web__mbt9lib__core18pick__query__pairs(query, _keys)));
    }
    case 3: {
      const _TemplateAllSearch = spec;
      const _tmpl$3 = _TemplateAllSearch._0;
      const pairs = new _M0TPB5ArrayGUssEE([], 0);
      const _bind$3 = query.length;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$3) {
          const entry = query[_];
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(pairs, { _0: entry.key, _1: entry.value });
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return _M0FP37xmatrix8web__mbt9lib__core9ok__route(_M0FP37xmatrix8web__mbt9lib__core18with__query__pairs(_M0FP37xmatrix8web__mbt9lib__core22render__path__template(_tmpl$3, params), pairs));
    }
    case 4: {
      const _TemplateRawSearch = spec;
      const _tmpl$4 = _TemplateRawSearch._0;
      return _M0FP37xmatrix8web__mbt9lib__core9ok__route(`${_M0FP37xmatrix8web__mbt9lib__core22render__path__template(_tmpl$4, params)}${raw_search}`);
    }
    case 5: {
      const _Subpath = spec;
      const _tmpl$5 = _Subpath._0;
      const _with_search = _Subpath._1;
      const base = _M0FP37xmatrix8web__mbt9lib__core22render__path__template(_tmpl$5, params);
      const enc_parts = new _M0TPB5ArrayGsE([], 0);
      const _bind$4 = rest.length;
      let _tmp$3 = 0;
      while (true) {
        const _ = _tmp$3;
        if (_ < _bind$4) {
          const seg = rest[_];
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(enc_parts, _M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(seg));
          _tmp$3 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const subpath = _M0MPC15array5Array4joinGsE(enc_parts, _M0FP37xmatrix8web__mbt9lib__core18eval__target__specN6recordS3150);
      const full = subpath.length > 0 ? `${base}/${subpath}` : base;
      return _M0FP37xmatrix8web__mbt9lib__core9ok__route(_with_search ? `${full}${raw_search}` : full);
    }
    default: {
      const _Custom = spec;
      const _name = _Custom._0;
      return _M0FP37xmatrix8web__mbt9lib__core20eval__custom__target(_name, params, query, rest);
    }
  }
}
function _M0FP37xmatrix8web__mbt9lib__core31resolve__xmatrix__proxy__target(route_id, method_name, params, query, raw_search, rest) {
  if (route_id < 0 || route_id >= _M0FP37xmatrix8web__mbt9lib__core19cached__route__defs.len) {
    return _M0FP37xmatrix8web__mbt9lib__core10err__route(404, "Not found");
  }
  if (route_id < 0 || route_id >= _M0FP37xmatrix8web__mbt9lib__core19cached__route__defs.len) {
    $panic();
  }
  const def = _M0FP37xmatrix8web__mbt9lib__core19cached__route__defs.buf[route_id];
  if (method_name.length > 0) {
    const _bind$3 = def.methodTargets;
    const _bind$4 = _bind$3.len;
    const _bind$5 = _bind$3.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$4) {
        const mt = _bind$5[_];
        const _m = mt._0;
        const _spec = mt._1;
        if (_m === method_name) {
          return _M0FP37xmatrix8web__mbt9lib__core18eval__target__spec(_spec, params, query, raw_search, rest);
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return _M0FP37xmatrix8web__mbt9lib__core18eval__target__spec(def.target, params, query, raw_search, rest);
}
function _M0FP37xmatrix8web__mbt9lib__core22is__abort__error__name(name) {
  return name === "AbortError" || name === "CancelledError";
}
function _M0FP37xmatrix8web__mbt9lib__core20index__of__str__from(s, needle, start) {
  const nlen = needle.length;
  const slen = s.length;
  if (nlen === 0) {
    return start;
  }
  const limit = slen - nlen | 0;
  if (limit < start) {
    return -1;
  }
  const first = 0 >>> 0 < needle.length ? needle.charCodeAt(0) : $oob();
  let _tmp$2 = start;
  let _tmp$3 = start <= limit;
  while (true) {
    const i = _tmp$2;
    const _more = _tmp$3;
    if (_more) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === first) {
        let ok = true;
        let _tmp$4 = 1;
        while (true) {
          const j = _tmp$4;
          if (j < nlen) {
            const _tmp$5 = i + j | 0;
            if ((_tmp$5 >>> 0 < s.length ? s.charCodeAt(_tmp$5) : $oob()) !== (j >>> 0 < needle.length ? needle.charCodeAt(j) : $oob())) {
              ok = false;
              break;
            }
            _tmp$4 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (ok) {
          return i;
        }
      }
      _tmp$2 = i + 1 | 0;
      _tmp$3 = i < limit;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix8web__mbt9lib__core27is__session__ended__message(message) {
  return _M0FP37xmatrix8web__mbt9lib__core20index__of__str__from(message, _M0FP37xmatrix8web__mbt9lib__core22session__ended__reason, 0) >= 0;
}
function _M0FP37xmatrix8web__mbt9lib__core24is__sentence__terminator(c) {
  return c === 46 || (c === 33 || (c === 63 || (c === 12290 || (c === 65281 || c === 65311))));
}
function _M0FP37xmatrix8web__mbt9lib__core16format__sentence(text) {
  const trimmed = _M0FP37xmatrix8web__mbt9lib__core9trim__str(text);
  const len = trimmed.length;
  if (len === 0) {
    return "";
  }
  const first = 0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob();
  const capital = first >= 97 && first <= 122 ? `${_M0IPC14char4CharPB4Show10to__string(first - 32 | 0)}${trimmed.substring(1, len)}` : trimmed;
  const _tmp$2 = capital.length - 1 | 0;
  const last = _tmp$2 >>> 0 < capital.length ? capital.charCodeAt(_tmp$2) : $oob();
  return _M0FP37xmatrix8web__mbt9lib__core24is__sentence__terminator(last) ? capital : `${capital}.`;
}
function _M0FP37xmatrix8web__mbt9lib__core22is__generic__api__code(code) {
  switch (code) {
    case "forbidden": {
      return true;
    }
    case "not_authenticated": {
      return true;
    }
    case "conflict": {
      return true;
    }
    case "version_conflict": {
      return true;
    }
    case "idempotency_conflict": {
      return true;
    }
    case "idempotency_mismatch": {
      return true;
    }
    case "not_found": {
      return true;
    }
    case "internal_error": {
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8web__mbt9lib__core21is__bare__code__token(s) {
  const len = s.length;
  if (len === 0) {
    return false;
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      const ok = c >= 97 && c <= 122 || (c >= 48 && c <= 57 || (c === 95 || (c === 46 || c === 45)));
      if (!ok) {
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
function _M0FP37xmatrix8web__mbt9lib__core15ends__with__str(s, suffix) {
  const slen = suffix.length;
  const len = s.length;
  if (len < slen) {
    return false;
  }
  const offset = len - slen | 0;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < slen) {
      const _tmp$3 = offset + i | 0;
      if ((_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob()) !== (i >>> 0 < suffix.length ? suffix.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8web__mbt9lib__core17starts__with__str(s, prefix) {
  const plen = prefix.length;
  if (s.length < plen) {
    return false;
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < plen) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) !== (i >>> 0 < prefix.length ? prefix.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8web__mbt9lib__core32is__request__failed__placeholder(s) {
  if (!_M0FP37xmatrix8web__mbt9lib__core17starts__with__str(s, _M0FP37xmatrix8web__mbt9lib__core32is__request__failed__placeholderN6prefixS3241) || !_M0FP37xmatrix8web__mbt9lib__core15ends__with__str(s, ")")) {
    return false;
  }
  const start = _M0FP37xmatrix8web__mbt9lib__core32is__request__failed__placeholderN6prefixS3241.length;
  const end = s.length - 1 | 0;
  if (end <= start) {
    return false;
  }
  let _tmp$2 = start;
  while (true) {
    const i = _tmp$2;
    if (i < end) {
      const _p = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(_p >= 48 && _p <= 57)) {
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
function _M0FP37xmatrix8web__mbt9lib__core26is__readable__api__message(message, code) {
  const trimmed = _M0FP37xmatrix8web__mbt9lib__core9trim__str(message);
  return trimmed.length > 0 && (!(trimmed === code) && (!_M0FP37xmatrix8web__mbt9lib__core21is__bare__code__token(trimmed) && !_M0FP37xmatrix8web__mbt9lib__core32is__request__failed__placeholder(trimmed)));
}
function _M0FP37xmatrix8web__mbt9lib__core20classify__api__error(status, code, message, persistent, transient, hub_reference, specific) {
  const headline = _M0FP37xmatrix8web__mbt9lib__core16format__sentence(specific);
  let reason;
  let retryable;
  let requires_sign_in;
  _L: {
    if (persistent && transient) {
      reason = status === 0 ? _M0FP37xmatrix8web__mbt9lib__core22still__offline__reason : _M0FP37xmatrix8web__mbt9lib__core26still__unavailable__reason;
      retryable = true;
      requires_sign_in = false;
      break _L;
    } else {
      if (status === 0) {
        reason = _M0FP37xmatrix8web__mbt9lib__core15offline__reason;
        retryable = true;
        requires_sign_in = false;
        break _L;
      } else {
        if (status === 504) {
          reason = _M0FP37xmatrix8web__mbt9lib__core15timeout__reason;
          retryable = true;
          requires_sign_in = false;
          break _L;
        } else {
          if (transient) {
            reason = _M0FP37xmatrix8web__mbt9lib__core12busy__reason;
            retryable = true;
            requires_sign_in = false;
            break _L;
          } else {
            if (status >= 500) {
              reason = _M0FP37xmatrix8web__mbt9lib__core14defect__reason;
              retryable = true;
              requires_sign_in = false;
              break _L;
            } else {
              if (status === 401) {
                reason = _M0FP37xmatrix8web__mbt9lib__core22session__ended__reason;
                retryable = false;
                requires_sign_in = true;
                break _L;
              } else {
                if (!_M0FP37xmatrix8web__mbt9lib__core22is__generic__api__code(code) && _M0FP37xmatrix8web__mbt9lib__core26is__readable__api__message(message, code)) {
                  reason = _M0FP37xmatrix8web__mbt9lib__core16format__sentence(message);
                  retryable = status === 409;
                  requires_sign_in = false;
                  break _L;
                } else {
                  if (status === 403) {
                    reason = "You don't have permission to do this.";
                    retryable = false;
                    requires_sign_in = false;
                    break _L;
                  } else {
                    if (status === 404) {
                      reason = "It may have been deleted, or you no longer have access.";
                      retryable = false;
                      requires_sign_in = false;
                      break _L;
                    } else {
                      if (status === 409) {
                        reason = "It changed in the meantime. Refresh and try again.";
                        retryable = true;
                        requires_sign_in = false;
                        break _L;
                      } else {
                        if (status === 413) {
                          reason = "It is too large.";
                          retryable = false;
                          requires_sign_in = false;
                          break _L;
                        } else {
                          if (_M0FP37xmatrix8web__mbt9lib__core26is__readable__api__message(message, code)) {
                            reason = _M0FP37xmatrix8web__mbt9lib__core16format__sentence(message);
                            retryable = false;
                            requires_sign_in = false;
                            break _L;
                          } else {
                            reason = _M0FP37xmatrix8web__mbt9lib__core14defect__reason;
                            retryable = false;
                            requires_sign_in = false;
                            break _L;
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
    }
  }
  let reference;
  let _tmp$2;
  const _p = "request_failed";
  if (!(code === _p)) {
    _tmp$2 = code.length > 0;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    reference = code;
  } else {
    reference = status !== 0 ? `HTTP ${_M0MPC13int3Int18to__string_2einner(status, 10)}` : undefined;
  }
  const report = hub_reference.length > 0 ? hub_reference : undefined;
  return new _M0TP37xmatrix8web__mbt9lib__core18MbtUserFacingError(`${headline} ${reason}`, retryable, requires_sign_in, reference, report);
}
function _M0FP37xmatrix8web__mbt9lib__core29format__user__facing__problem(problem_message, specific, retryable, requires_sign_in) {
  const headline = _M0FP37xmatrix8web__mbt9lib__core16format__sentence(specific);
  const body = _M0FP37xmatrix8web__mbt9lib__core16format__sentence(problem_message);
  const message = _M0FP37xmatrix8web__mbt9lib__core17starts__with__str(body, headline) ? body : `${headline} ${body}`;
  return new _M0TP37xmatrix8web__mbt9lib__core18MbtUserFacingError(message, retryable, requires_sign_in, undefined, undefined);
}
function _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(s, target, start) {
  const len = s.length;
  let _tmp$2 = start;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === target) {
        return i;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__error(message) {
  if (!_M0FP37xmatrix8web__mbt9lib__core17starts__with__str(message, _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__errorN6prefixS3277)) {
    return undefined;
  }
  const quote_idx = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(message, 39, _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__errorN6prefixS3277.length);
  if (quote_idx <= _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__errorN6prefixS3277.length) {
    return undefined;
  }
  if ((quote_idx + _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__errorN3sepS3278.length | 0) > message.length) {
    return undefined;
  }
  const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__errorN3sepS3278.length;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < _bind$3) {
      const _tmp$3 = quote_idx + i | 0;
      if ((_tmp$3 >>> 0 < message.length ? message.charCodeAt(_tmp$3) : $oob()) !== (i >>> 0 < _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__errorN3sepS3278.length ? _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__errorN3sepS3278.charCodeAt(i) : $oob())) {
        return undefined;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let rest_start = quote_idx + _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__errorN3sepS3278.length | 0;
  let scan = rest_start;
  const len = message.length;
  while (true) {
    let _tmp$3;
    if (scan < len) {
      const _tmp$4 = scan;
      _tmp$3 = _M0FP37xmatrix8web__mbt9lib__core16is__ascii__alpha(_tmp$4 >>> 0 < message.length ? message.charCodeAt(_tmp$4) : $oob());
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      scan = scan + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3;
  if (scan >= (rest_start + 5 | 0)) {
    let _tmp$4;
    if ((scan + 2 | 0) <= len) {
      let _tmp$5;
      const _tmp$6 = scan;
      if ((_tmp$6 >>> 0 < message.length ? message.charCodeAt(_tmp$6) : $oob()) === 58) {
        const _tmp$7 = scan + 1 | 0;
        _tmp$5 = (_tmp$7 >>> 0 < message.length ? message.charCodeAt(_tmp$7) : $oob()) === 32;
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
  if (_tmp$3) {
    const before_colon = message.substring(rest_start, scan + 2 | 0);
    if (_M0FP37xmatrix8web__mbt9lib__core15ends__with__str(before_colon, _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__errorN11err__suffixS3279)) {
      rest_start = scan + 2 | 0;
    }
  }
  if (rest_start >= len) {
    return undefined;
  }
  return message.substring(rest_start, len);
}
function _M0FP37xmatrix8web__mbt9lib__core25classify__non__api__error(action, specific, is_ios_client, is_error_instance, error_name, error_message, is_send_deadline) {
  const headline = _M0FP37xmatrix8web__mbt9lib__core16format__sentence(specific);
  if (action === "Couldn't complete the purchase" && (is_ios_client && (is_error_instance && (error_message === "Your App Store subscription is bound to another Space. Rebinding is not supported." || error_message === "This App Store purchase history belongs to another Space. Restore it there; rebinding is not supported.")))) {
    return new _M0TP37xmatrix8web__mbt9lib__core22MbtNonApiErrorDecision(false, new _M0TP37xmatrix8web__mbt9lib__core18MbtUserFacingError(`${headline} Your App Store subscription belongs to another Space. Open the original Space to manage or restore it. Purchases cannot be moved between Spaces.`, false, false, undefined, undefined));
  }
  if (is_error_instance && error_name === "TimeoutError") {
    return new _M0TP37xmatrix8web__mbt9lib__core22MbtNonApiErrorDecision(false, new _M0TP37xmatrix8web__mbt9lib__core18MbtUserFacingError(`${headline} ${_M0FP37xmatrix8web__mbt9lib__core15timeout__reason}`, true, false, undefined, undefined));
  }
  if (is_error_instance) {
    const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core28extract__desktop__ipc__error(error_message);
    if (_bind$3 === undefined) {
    } else {
      const _Some = _bind$3;
      const _desktop_msg = _Some;
      return new _M0TP37xmatrix8web__mbt9lib__core22MbtNonApiErrorDecision(false, new _M0TP37xmatrix8web__mbt9lib__core18MbtUserFacingError(`${headline} ${_M0FP37xmatrix8web__mbt9lib__core16format__sentence(_desktop_msg)}`, true, false, undefined, undefined));
    }
  }
  if (is_send_deadline) {
    return new _M0TP37xmatrix8web__mbt9lib__core22MbtNonApiErrorDecision(false, new _M0TP37xmatrix8web__mbt9lib__core18MbtUserFacingError("Couldn't confirm the message was sent. It may or may not have been written; sending it again is safe.", true, false, undefined, undefined));
  }
  return new _M0TP37xmatrix8web__mbt9lib__core22MbtNonApiErrorDecision(true, new _M0TP37xmatrix8web__mbt9lib__core18MbtUserFacingError(`${headline} ${_M0FP37xmatrix8web__mbt9lib__core22client__defect__reason}`, true, false, undefined, undefined));
}
function _M0FP37xmatrix8web__mbt9lib__core24broadcast__channel__name(hub_origin, user_id, client_profile_id) {
  return `xmatrix-workspace-sync:${hub_origin}|${user_id}|${client_profile_id}`;
}
function _M0FP37xmatrix8web__mbt9lib__core39format__fallback__broadcast__sender__id(now_ms, random_chunk) {
  const stamped = _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(now_ms), 10);
  return `view-${stamped}-${random_chunk}`;
}
function _M0FP37xmatrix8web__mbt9lib__core33should__deliver__broadcast__event(has_valid_type, event_type, event_sender_id, target_sender_id, self_sender_id) {
  if (!has_valid_type) {
    return false;
  }
  if (event_sender_id === self_sender_id) {
    return false;
  }
  if (event_type === "snapshot-reply" && !(target_sender_id === self_sender_id)) {
    return false;
  }
  return true;
}
function _M0FP37xmatrix8web__mbt9lib__core16trim__start__str(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp$2;
    if (start < len) {
      const _tmp$3 = start;
      _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob());
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      start = start + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return start === 0 ? s : s.substring(start, len);
}
function _M0FP37xmatrix8web__mbt9lib__core14trim__end__str(s) {
  const len = s.length;
  let end = len;
  while (true) {
    let _tmp$2;
    if (end > 0) {
      const _tmp$3 = end - 1 | 0;
      _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob());
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      end = end - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return end === len ? s : s.substring(0, end);
}
function _M0FP37xmatrix8web__mbt9lib__core16to__lower__ascii(s) {
  const len = s.length;
  let has_upper = false;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 65 && c <= 90) {
        has_upper = true;
        break;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!has_upper) {
    return s;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 65 && c <= 90) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, c + 32 | 0);
      } else {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, c);
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt9lib__core16starts__with__ci(s, prefix_lower) {
  const plen = prefix_lower.length;
  if (s.length < plen) {
    return false;
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < plen) {
      let c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 65 && c <= 90) {
        c = (c + 32 | 0) & 65535;
      }
      if (c !== (i >>> 0 < prefix_lower.length ? prefix_lower.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8web__mbt9lib__core21last__index__of__char(s, target) {
  let i = s.length - 1 | 0;
  while (true) {
    if (i >= 0) {
      const _tmp$2 = i;
      if ((_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) === target) {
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
function _M0FP37xmatrix8web__mbt9lib__core20last__index__of__str(s, needle) {
  const nlen = needle.length;
  const slen = s.length;
  if (nlen === 0 || nlen > slen) {
    return -1;
  }
  const first = 0 >>> 0 < needle.length ? needle.charCodeAt(0) : $oob();
  let i = slen - nlen | 0;
  while (true) {
    if (i >= 0) {
      const _tmp$2 = i;
      if ((_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) === first) {
        let ok = true;
        let _tmp$3 = 1;
        while (true) {
          const j = _tmp$3;
          if (j < nlen) {
            const _tmp$4 = i + j | 0;
            if ((_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) !== (j >>> 0 < needle.length ? needle.charCodeAt(j) : $oob())) {
              ok = false;
              break;
            }
            _tmp$3 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (ok) {
          return i;
        }
      }
      i = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix8web__mbt9lib__core18collapse__ws__trim(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let in_ws = true;
  let has_any = false;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix8web__mbt9lib__core12is__ws__code(c)) {
        if (!in_ws) {
          in_ws = true;
        }
      } else {
        if (in_ws && has_any) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
        }
        _M0IPB13StringBuilderPB6Logger11write__char(buf, c);
        in_ws = false;
        has_any = true;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt9lib__core18split__lines__crlf(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let start = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      const c = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
      if (c === 13) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(out, s.substring(start, i));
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
        start = i;
      } else {
        if (c === 10) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(out, s.substring(start, i));
          i = i + 1 | 0;
          start = i;
        } else {
          i = i + 1 | 0;
        }
      }
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(out, s.substring(start, len));
  return out;
}
function _M0FP37xmatrix8web__mbt9lib__core15normalize__crlf(s) {
  if (_M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(s, 13, 0) < 0) {
    return s;
  }
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      const c = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
      let _tmp$3;
      if (c === 13) {
        let _tmp$4;
        if ((i + 1 | 0) < len) {
          const _tmp$5 = i + 1 | 0;
          _tmp$4 = (_tmp$5 >>> 0 < s.length ? s.charCodeAt(_tmp$5) : $oob()) === 10;
        } else {
          _tmp$4 = false;
        }
        _tmp$3 = _tmp$4;
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 10);
        i = i + 2 | 0;
      } else {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, c);
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt9lib__core16is__ident__start(c) {
  return _M0FP37xmatrix8web__mbt9lib__core16is__ascii__alpha(c) || c === 95;
}
function _M0FP37xmatrix8web__mbt9lib__core15u32__to__base36(value) {
  if (value === 0) {
    return "0";
  }
  const digits = new _M0TPB5ArrayGcE([], 0);
  let n = value;
  while (true) {
    if (n >>> 0 > 0 >>> 0) {
      if (36 === 0) {
        $panic();
      }
      const rem = (n >>> 0) % (36 >>> 0) | 0;
      _M0MPC15array5Array4pushGcE(digits, rem >>> 0 < _M0FP37xmatrix8web__mbt9lib__core15u32__to__base36N8alphabetS3373.length ? _M0FP37xmatrix8web__mbt9lib__core15u32__to__base36N8alphabetS3373.charCodeAt(rem) : $oob());
      if (36 === 0) {
        $panic();
      }
      n = (n >>> 0) / (36 >>> 0) | 0;
      continue;
    } else {
      break;
    }
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = digits.len - 1 | 0;
  while (true) {
    if (i >= 0) {
      const _bind$3 = i;
      if (_bind$3 < 0 || _bind$3 >= digits.len) {
        $panic();
      }
      _M0IPB13StringBuilderPB6Logger11write__char(buf, digits.buf[_bind$3]);
      i = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt9lib__core17int64__to__base36(value) {
  if (BigInt.asUintN(64, value) === BigInt.asUintN(64, 0n)) {
    return "0";
  }
  const neg = BigInt.asIntN(64, value) < BigInt.asIntN(64, 0n);
  let n = neg ? BigInt.asUintN(64, -value) : value;
  const digits = new _M0TPB5ArrayGcE([], 0);
  while (true) {
    if (BigInt.asIntN(64, n) > BigInt.asIntN(64, 0n)) {
      if (36n === 0n) {
        $panic();
      }
      const rem = Number(BigInt.asIntN(32, BigInt.asUintN(64, BigInt.asIntN(64, n) % BigInt.asIntN(64, 36n)))) | 0;
      _M0MPC15array5Array4pushGcE(digits, rem >>> 0 < _M0FP37xmatrix8web__mbt9lib__core17int64__to__base36N8alphabetS3383.length ? _M0FP37xmatrix8web__mbt9lib__core17int64__to__base36N8alphabetS3383.charCodeAt(rem) : $oob());
      if (36n === 0n) {
        $panic();
      }
      n = BigInt.asUintN(64, BigInt.asIntN(64, n) / BigInt.asIntN(64, 36n));
      continue;
    } else {
      break;
    }
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  if (neg) {
    _M0IPB13StringBuilderPB6Logger11write__char(buf, 45);
  }
  let i = digits.len - 1 | 0;
  while (true) {
    if (i >= 0) {
      const _bind$3 = i;
      if (_bind$3 < 0 || _bind$3 >= digits.len) {
        $panic();
      }
      _M0IPB13StringBuilderPB6Logger11write__char(buf, digits.buf[_bind$3]);
      i = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt9lib__core22parse__decimal__strict(s) {
  const len = s.length;
  if (len === 0) {
    return _M0FP37xmatrix8web__mbt9lib__core22parse__decimal__strictN5tupleS3394;
  }
  let i = 0;
  let neg = false;
  if ((0 >>> 0 < s.length ? s.charCodeAt(0) : $oob()) === 45) {
    neg = true;
    i = 1;
  }
  if (i >= len) {
    return _M0FP37xmatrix8web__mbt9lib__core22parse__decimal__strictN5tupleS3395;
  }
  let int_part = 0;
  let frac_part = 0;
  let frac_scale = 0.1;
  let seen_dot = false;
  let digits = 0;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      const c = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
      if (c >= 48 && c <= 57) {
        const d = (c - 48 | 0) + 0;
        if (!seen_dot) {
          int_part = int_part * 10 + d;
        } else {
          frac_part = frac_part + d * frac_scale;
          frac_scale = frac_scale * 0.1;
        }
        digits = digits + 1 | 0;
      } else {
        if (c === 46 && !seen_dot) {
          seen_dot = true;
        } else {
          return _M0FP37xmatrix8web__mbt9lib__core22parse__decimal__strictN5tupleS3396;
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (digits === 0) {
    return _M0FP37xmatrix8web__mbt9lib__core22parse__decimal__strictN5tupleS3397;
  }
  const v = int_part + frac_part;
  const signed = neg ? -v : v;
  return signed !== signed || (signed > _M0FPB18double__max__value || signed < _M0FPB18double__min__value) ? _M0FP37xmatrix8web__mbt9lib__core22parse__decimal__strictN5tupleS3398 : { _0: true, _1: signed };
}
function _M0FP37xmatrix8web__mbt9lib__core9js__round(x) {
  return _M0MPC16double6Double7to__int(_M0MPC16double6Double5floor(x + 0.5));
}
function _M0FP37xmatrix8web__mbt9lib__core18is__finite__double(x) {
  return !(x !== x) && !(x > _M0FPB18double__max__value || x < _M0FPB18double__min__value);
}
function _M0FP37xmatrix8web__mbt9lib__core19count__code__points(s) {
  const len = s.length;
  let i = 0;
  let count = 0;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      const cu = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
      if (cu >= 55296 && (cu <= 56319 && (i + 1 | 0) < len)) {
        const _tmp$3 = i + 1 | 0;
        const lo = _tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob();
        if (lo >= 56320 && lo <= 57343) {
          i = i + 2 | 0;
        } else {
          i = i + 1 | 0;
        }
      } else {
        i = i + 1 | 0;
      }
      count = count + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return count;
}
function _M0FP37xmatrix8web__mbt9lib__core19slice__code__points(s, max_points) {
  const len = s.length;
  let i = 0;
  let count = 0;
  while (true) {
    if (i < len && count < max_points) {
      const _tmp$2 = i;
      const cu = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
      if (cu >= 55296 && (cu <= 56319 && (i + 1 | 0) < len)) {
        const _tmp$3 = i + 1 | 0;
        const lo = _tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob();
        if (lo >= 56320 && lo <= 57343) {
          i = i + 2 | 0;
        } else {
          i = i + 1 | 0;
        }
      } else {
        i = i + 1 | 0;
      }
      count = count + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return s.substring(0, i);
}
function _M0FP37xmatrix8web__mbt9lib__core13clamp__for__x(text, max_chars) {
  const normalized = _M0FP37xmatrix8web__mbt9lib__core18collapse__ws__trim(text);
  if (_M0FP37xmatrix8web__mbt9lib__core19count__code__points(normalized) <= max_chars) {
    return normalized;
  }
  const keep = max_chars > 1 ? max_chars - 1 | 0 : 1;
  return `${_M0FP37xmatrix8web__mbt9lib__core14trim__end__str(_M0FP37xmatrix8web__mbt9lib__core19slice__code__points(normalized, keep))}…`;
}
function _M0FP37xmatrix8web__mbt9lib__core34compute__attributed__share__params(source, medium, content, section_hash) {
  const eff_source = source.length > 0 ? source : "x";
  const eff_medium = medium.length > 0 ? medium : "organic_social";
  const clean_hash = section_hash.length === 0 ? "" : _M0FP37xmatrix8web__mbt9lib__core17starts__with__str(section_hash, "#") ? section_hash : `#${section_hash}`;
  return new _M0TP37xmatrix8web__mbt9lib__core24MbtAttributedShareParams(eff_source, eff_medium, content, clean_hash);
}
function _M0FP37xmatrix8web__mbt9lib__core24compute__x__intent__plan(title, quote, explicit_content) {
  const clean_quote = _M0FP37xmatrix8web__mbt9lib__core18collapse__ws__trim(quote);
  const clean_title = _M0FP37xmatrix8web__mbt9lib__core18collapse__ws__trim(title);
  let text;
  if (clean_quote.length > 0) {
    const suffix = clean_title.length > 0 ? ` — ${_M0FP37xmatrix8web__mbt9lib__core13clamp__for__x(clean_title, 64)}` : "";
    const raw_budget = (256 - _M0FP37xmatrix8web__mbt9lib__core19count__code__points(suffix) | 0) - 2 | 0;
    const quote_budget = raw_budget > 40 ? raw_budget : 40;
    text = `“${_M0FP37xmatrix8web__mbt9lib__core13clamp__for__x(clean_quote, quote_budget)}”${suffix}`;
  } else {
    text = _M0FP37xmatrix8web__mbt9lib__core13clamp__for__x(clean_title.length > 0 ? clean_title : "xMatrix", 256);
  }
  const content = explicit_content.length > 0 ? explicit_content : quote.length > 0 ? "quote" : "share_button";
  return new _M0TP37xmatrix8web__mbt9lib__core14MbtXIntentPlan(text, content);
}
function _M0FP37xmatrix8web__mbt9lib__core32build__public__og__preview__path(origin, kind, public_id) {
  if (public_id.length === 0 || origin.length === 0) {
    return undefined;
  }
  const prefix = kind === "channel" ? "f" : "p";
  return `${origin}/og/${prefix}/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(public_id)}.png`;
}
function _M0FP37xmatrix8web__mbt9lib__core27build__public__signup__path(kind, public_id_or_target_id) {
  const lower = _M0FP37xmatrix8web__mbt9lib__core16to__lower__ascii(public_id_or_target_id);
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let kept = 0;
  const len = lower.length;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      if (kept >= 48) {
        break;
      }
      const c = i >>> 0 < lower.length ? lower.charCodeAt(i) : $oob();
      if (c >= 97 && c <= 122 || (c >= 48 && c <= 57 || (c === 46 || (c === 95 || c === 45)))) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, c);
        kept = kept + 1 | 0;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const sanitized = buf.val;
  const content = sanitized.length > 0 ? `${kind === "channel" ? "flow_" : "page_"}${sanitized}` : "public_doc";
  return `/login?ref=public_page&utm_source=public_page&utm_medium=referral&utm_content=${_M0FP37xmatrix8web__mbt9lib__core23encode__form__component(content)}`;
}
function _M0FP37xmatrix8web__mbt9lib__core28is__trailing__summary__punct(c) {
  return c === 65292 || (c === 44 || (c === 12289 || (c === 65307 || (c === 59 || (c === 65306 || (c === 58 || (c === 45 || (c === 8211 || c === 8212))))))));
}
function _M0FP37xmatrix8web__mbt9lib__core36trim__trailing__summary__punctuation(text) {
  let end = text.length;
  while (true) {
    let _tmp$2;
    if (end > 0) {
      const _tmp$3 = end - 1 | 0;
      _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core28is__trailing__summary__punct(_tmp$3 >>> 0 < text.length ? text.charCodeAt(_tmp$3) : $oob());
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      end = end - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8web__mbt9lib__core9trim__str(text.substring(0, end));
}
function _M0FP37xmatrix8web__mbt9lib__core26is__horizontal__rule__line(part) {
  const len = part.length;
  if (len < 3) {
    return false;
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < part.length ? part.charCodeAt(i) : $oob();
      if (c !== 45 && (c !== 42 && c !== 95)) {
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
function _M0FP37xmatrix8web__mbt9lib__core24split__paragraph__blocks(body) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = body.length;
  let start = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      let _tmp$2;
      const _tmp$3 = i;
      if ((_tmp$3 >>> 0 < body.length ? body.charCodeAt(_tmp$3) : $oob()) === 10) {
        let _tmp$4;
        if ((i + 1 | 0) < len) {
          const _tmp$5 = i + 1 | 0;
          _tmp$4 = (_tmp$5 >>> 0 < body.length ? body.charCodeAt(_tmp$5) : $oob()) === 10;
        } else {
          _tmp$4 = false;
        }
        _tmp$2 = _tmp$4;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(out, _M0FP37xmatrix8web__mbt9lib__core9trim__str(body.substring(start, i)));
        while (true) {
          let _tmp$4;
          if (i < len) {
            const _tmp$5 = i;
            _tmp$4 = (_tmp$5 >>> 0 < body.length ? body.charCodeAt(_tmp$5) : $oob()) === 10;
          } else {
            _tmp$4 = false;
          }
          if (_tmp$4) {
            i = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        start = i;
      } else {
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(out, _M0FP37xmatrix8web__mbt9lib__core9trim__str(body.substring(start, len)));
  return out;
}
function _M0FP37xmatrix8web__mbt9lib__core42extract__public__page__summary__candidates(body) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core24split__paragraph__blocks(body);
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const part = _bind$5[_];
      _L: {
        if (part.length === 0) {
          break _L;
        }
        if (_M0FP37xmatrix8web__mbt9lib__core17starts__with__str(part, "#") || (_M0FP37xmatrix8web__mbt9lib__core17starts__with__str(part, "|") || (_M0FP37xmatrix8web__mbt9lib__core17starts__with__str(part, "```") || (_M0FP37xmatrix8web__mbt9lib__core17starts__with__str(part, "~~~") || (_M0FP37xmatrix8web__mbt9lib__core17starts__with__str(part, "<!--") || _M0FP37xmatrix8web__mbt9lib__core26is__horizontal__rule__line(part)))))) {
          break _L;
        }
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(out, part);
        break _L;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt9lib__core32unwrap__summary__markdown__links(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      if ((_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) === 91) {
        let j = i + 1 | 0;
        let valid_label = true;
        while (true) {
          if (j < len) {
            const _tmp$3 = j;
            const c = _tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob();
            if (c === 93) {
              break;
            }
            if (c === 91 || c === 10) {
              valid_label = false;
              break;
            }
            j = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$3;
        if (valid_label) {
          let _tmp$4;
          if (j > (i + 1 | 0)) {
            let _tmp$5;
            if ((j + 1 | 0) < len) {
              let _tmp$6;
              const _tmp$7 = j;
              if ((_tmp$7 >>> 0 < s.length ? s.charCodeAt(_tmp$7) : $oob()) === 93) {
                const _tmp$8 = j + 1 | 0;
                _tmp$6 = (_tmp$8 >>> 0 < s.length ? s.charCodeAt(_tmp$8) : $oob()) === 40;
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
        if (_tmp$3) {
          const url_start = j + 2 | 0;
          let k = url_start;
          while (true) {
            if (k < len) {
              const _tmp$4 = k;
              const c = _tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob();
              if (c === 41 || _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(c)) {
                break;
              }
              k = k + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (k > url_start && k < len) {
            let close_paren = -1;
            const _tmp$4 = k;
            if ((_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) === 41) {
              close_paren = k;
            } else {
              let m$2 = k;
              while (true) {
                let _tmp$5;
                if (m$2 < len) {
                  const _tmp$6 = m$2;
                  _tmp$5 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$6 >>> 0 < s.length ? s.charCodeAt(_tmp$6) : $oob());
                } else {
                  _tmp$5 = false;
                }
                if (_tmp$5) {
                  m$2 = m$2 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              let _tmp$5;
              if (m$2 < len) {
                const _tmp$6 = m$2;
                _tmp$5 = (_tmp$6 >>> 0 < s.length ? s.charCodeAt(_tmp$6) : $oob()) === 34;
              } else {
                _tmp$5 = false;
              }
              if (_tmp$5) {
                const q_end = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(s, 34, m$2 + 1 | 0);
                let _tmp$6;
                if (q_end > m$2) {
                  let _tmp$7;
                  if ((q_end + 1 | 0) < len) {
                    const _tmp$8 = q_end + 1 | 0;
                    _tmp$7 = (_tmp$8 >>> 0 < s.length ? s.charCodeAt(_tmp$8) : $oob()) === 41;
                  } else {
                    _tmp$7 = false;
                  }
                  _tmp$6 = _tmp$7;
                } else {
                  _tmp$6 = false;
                }
                if (_tmp$6) {
                  close_paren = q_end + 1 | 0;
                }
              }
            }
            if (close_paren >= 0) {
              const _p = s.substring(i + 1 | 0, j);
              buf.val = `${buf.val}${_p}`;
              i = close_paren + 1 | 0;
              continue;
            }
          }
        }
      }
      const _tmp$3 = i;
      _M0IPB13StringBuilderPB6Logger11write__char(buf, _tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob());
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt9lib__core42finalize__public__page__summary__paragraph(without_images) {
  const unlinked = _M0FP37xmatrix8web__mbt9lib__core32unwrap__summary__markdown__links(without_images);
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = unlinked.length;
  let i = 0;
  let at_line_start = true;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      const c = _tmp$2 >>> 0 < unlinked.length ? unlinked.charCodeAt(_tmp$2) : $oob();
      if (at_line_start && c === 62) {
        i = i + 1 | 0;
        let _tmp$3;
        if (i < len) {
          let _tmp$4;
          const _tmp$5 = i;
          if (_M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$5 >>> 0 < unlinked.length ? unlinked.charCodeAt(_tmp$5) : $oob())) {
            const _tmp$6 = i;
            _tmp$4 = (_tmp$6 >>> 0 < unlinked.length ? unlinked.charCodeAt(_tmp$6) : $oob()) !== 10;
          } else {
            _tmp$4 = false;
          }
          _tmp$3 = _tmp$4;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          i = i + 1 | 0;
        }
        at_line_start = false;
        continue;
      }
      at_line_start = c === 10;
      if (c === 42 || (c === 95 || (c === 96 || c === 126))) {
        i = i + 1 | 0;
        continue;
      }
      _M0IPB13StringBuilderPB6Logger11write__char(buf, c);
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const cleaned = _M0FP37xmatrix8web__mbt9lib__core18collapse__ws__trim(buf.val);
  if (cleaned.length === 0) {
    return "";
  }
  if (cleaned.length <= 180) {
    return cleaned;
  }
  const sliced = cleaned.substring(0, 179);
  let sentence_end = _M0FP37xmatrix8web__mbt9lib__core21last__index__of__char(sliced, 12290);
  const e1 = _M0FP37xmatrix8web__mbt9lib__core21last__index__of__char(sliced, 65281);
  if (e1 > sentence_end) {
    sentence_end = e1;
  }
  const e2 = _M0FP37xmatrix8web__mbt9lib__core21last__index__of__char(sliced, 65311);
  if (e2 > sentence_end) {
    sentence_end = e2;
  }
  const e3 = _M0FP37xmatrix8web__mbt9lib__core20last__index__of__str(sliced, ". ");
  if (e3 > sentence_end) {
    sentence_end = e3;
  }
  if (sentence_end >= 90) {
    return _M0FP37xmatrix8web__mbt9lib__core9trim__str(sliced.substring(0, sentence_end + 1 | 0));
  }
  const space_break = _M0FP37xmatrix8web__mbt9lib__core21last__index__of__char(sliced, 32);
  const cut = space_break >= 120 ? sliced.substring(0, space_break) : sliced;
  return `${_M0FP37xmatrix8web__mbt9lib__core36trim__trailing__summary__punctuation(cut)}…`;
}
function _M0FP37xmatrix8web__mbt9lib__core25public__page__description(has_summary, summary, fallback_summary) {
  if (has_summary) {
    const explicit = _M0FP37xmatrix8web__mbt9lib__core18collapse__ws__trim(summary);
    if (explicit.length > 0) {
      return explicit.length > 200 ? explicit.substring(0, 200) : explicit;
    }
  }
  return fallback_summary;
}
function _M0FP37xmatrix8web__mbt9lib__core22public__page__language(title, body) {
  const sample_body = body.length > 400 ? body.substring(0, 400) : body;
  const combined = `${title}${sample_body}`;
  const len = combined.length;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < combined.length ? combined.charCodeAt(i) : $oob();
      if (c >= 13312 && c <= 40959) {
        return "zh-CN";
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return "en";
}
function _M0FP37xmatrix8web__mbt9lib__core22extract__request__host(x_forwarded_host, host_header) {
  const raw = x_forwarded_host.length > 0 ? x_forwarded_host : host_header;
  const comma = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(raw, 44, 0);
  const first = comma >= 0 ? raw.substring(0, comma) : raw;
  return _M0FP37xmatrix8web__mbt9lib__core16to__lower__ascii(_M0FP37xmatrix8web__mbt9lib__core9trim__str(first));
}
function _M0FP37xmatrix8web__mbt9lib__core37should__redirect__non__public__reader(request_host_header, app_host, app_origin, site_host, site_origin, is_legacy) {
  if (request_host_header.length === 0) {
    return false;
  }
  const host = _M0FP37xmatrix8web__mbt9lib__core22extract__request__host(request_host_header, "");
  if (host.length === 0 || host === _M0FP37xmatrix8web__mbt9lib__core16to__lower__ascii(app_host)) {
    return false;
  }
  const is_site_only = !(site_origin === app_origin) && host === _M0FP37xmatrix8web__mbt9lib__core16to__lower__ascii(site_host);
  return is_site_only || is_legacy;
}
function _M0FP37xmatrix8web__mbt9lib__core37public__page__legacy__canonical__path(space_id, page_id, kind) {
  const prefix = kind === "channel" ? "f" : "p";
  return `/${prefix}/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(space_id)}/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(page_id)}`;
}
function _M0FP37xmatrix8web__mbt9lib__core26public__page__media__route(space_id, page_id, public_id, file) {
  return public_id.length > 0 ? `/api/public/pages/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(public_id)}/media/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(file)}` : `/api/public/spaces/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(space_id)}/pages/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(page_id)}/media/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(file)}`;
}
function _M0FP37xmatrix8web__mbt9lib__core35build__public__page__og__card__path(kind, public_id, head_revision, has_updated_ms, updated_ms) {
  const prefix = kind === "channel" ? "f" : "p";
  let rev;
  if (_M0FP37xmatrix8web__mbt9lib__core18is__finite__double(head_revision)) {
    const f = _M0MPC16double6Double7to__int(_M0MPC16double6Double5floor(head_revision));
    rev = f > 0 ? f : 0;
  } else {
    rev = 0;
  }
  let version;
  if (has_updated_ms && _M0FP37xmatrix8web__mbt9lib__core18is__finite__double(updated_ms)) {
    const secs = $i64_trunc_f64(_M0MPC16double6Double5floor(updated_ms / 1000));
    version = `${_M0MPC13int3Int18to__string_2einner(rev, 10)}-${_M0FP37xmatrix8web__mbt9lib__core17int64__to__base36(secs)}`;
  } else {
    version = _M0MPC13int3Int18to__string_2einner(rev, 10);
  }
  return `/og/${prefix}/${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(public_id)}.png?v=${_M0FP37xmatrix8web__mbt9lib__core27encode__uri__component__str(version)}`;
}
function _M0FP37xmatrix8web__mbt9lib__core37extract__public__page__image__matches(body) {
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core21MbtMarkdownImageMatchE([], 0);
  const len = body.length;
  let i = 0;
  while (true) {
    if ((i + 4 | 0) < len) {
      let _tmp$2;
      const _tmp$3 = i;
      if ((_tmp$3 >>> 0 < body.length ? body.charCodeAt(_tmp$3) : $oob()) === 33) {
        const _tmp$4 = i + 1 | 0;
        _tmp$2 = (_tmp$4 >>> 0 < body.length ? body.charCodeAt(_tmp$4) : $oob()) === 91;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        let j = i + 2 | 0;
        let valid_alt = true;
        while (true) {
          if (j < len) {
            const _tmp$4 = j;
            const c = _tmp$4 >>> 0 < body.length ? body.charCodeAt(_tmp$4) : $oob();
            if (c === 93) {
              break;
            }
            if (c === 91) {
              valid_alt = false;
              break;
            }
            j = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$4;
        if (valid_alt) {
          let _tmp$5;
          if ((j + 1 | 0) < len) {
            let _tmp$6;
            const _tmp$7 = j;
            if ((_tmp$7 >>> 0 < body.length ? body.charCodeAt(_tmp$7) : $oob()) === 93) {
              const _tmp$8 = j + 1 | 0;
              _tmp$6 = (_tmp$8 >>> 0 < body.length ? body.charCodeAt(_tmp$8) : $oob()) === 40;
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
        if (_tmp$4) {
          const url_start = j + 2 | 0;
          let k = url_start;
          while (true) {
            if (k < len) {
              const _tmp$5 = k;
              const c = _tmp$5 >>> 0 < body.length ? body.charCodeAt(_tmp$5) : $oob();
              if (c === 41 || _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(c)) {
                break;
              }
              k = k + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (k > url_start && k < len) {
            let close_paren = -1;
            const _tmp$5 = k;
            if ((_tmp$5 >>> 0 < body.length ? body.charCodeAt(_tmp$5) : $oob()) === 41) {
              close_paren = k;
            } else {
              let m$2 = k;
              while (true) {
                let _tmp$6;
                if (m$2 < len) {
                  const _tmp$7 = m$2;
                  _tmp$6 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$7 >>> 0 < body.length ? body.charCodeAt(_tmp$7) : $oob());
                } else {
                  _tmp$6 = false;
                }
                if (_tmp$6) {
                  m$2 = m$2 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              let _tmp$6;
              if (m$2 < len) {
                const _tmp$7 = m$2;
                _tmp$6 = (_tmp$7 >>> 0 < body.length ? body.charCodeAt(_tmp$7) : $oob()) === 34;
              } else {
                _tmp$6 = false;
              }
              if (_tmp$6) {
                const q_end = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(body, 34, m$2 + 1 | 0);
                let _tmp$7;
                if (q_end > m$2) {
                  let _tmp$8;
                  if ((q_end + 1 | 0) < len) {
                    const _tmp$9 = q_end + 1 | 0;
                    _tmp$8 = (_tmp$9 >>> 0 < body.length ? body.charCodeAt(_tmp$9) : $oob()) === 41;
                  } else {
                    _tmp$8 = false;
                  }
                  _tmp$7 = _tmp$8;
                } else {
                  _tmp$7 = false;
                }
                if (_tmp$7) {
                  close_paren = q_end + 1 | 0;
                }
              }
            }
            if (close_paren >= 0) {
              _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(out, new _M0TP37xmatrix8web__mbt9lib__core21MbtMarkdownImageMatch(_M0FP37xmatrix8web__mbt9lib__core9trim__str(body.substring(i + 2 | 0, j)), _M0FP37xmatrix8web__mbt9lib__core9trim__str(body.substring(url_start, k))));
              i = close_paren + 1 | 0;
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
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core21MbtMarkdownImageMatchE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt9lib__core38is__eligible__external__og__image__url(raw_url) {
  if (!_M0FP37xmatrix8web__mbt9lib__core16starts__with__ci(raw_url, "https://")) {
    return false;
  }
  let path_end = raw_url.length;
  const q_idx = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(raw_url, 63, 0);
  if (q_idx >= 0 && q_idx < path_end) {
    path_end = q_idx;
  }
  const h_idx = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(raw_url, 35, 0);
  if (h_idx >= 0 && h_idx < path_end) {
    path_end = h_idx;
  }
  const clean = _M0FP37xmatrix8web__mbt9lib__core16to__lower__ascii(raw_url.substring(0, path_end));
  return !(_M0FP37xmatrix8web__mbt9lib__core15ends__with__str(clean, ".mp4") || (_M0FP37xmatrix8web__mbt9lib__core15ends__with__str(clean, ".webm") || (_M0FP37xmatrix8web__mbt9lib__core15ends__with__str(clean, ".mov") || _M0FP37xmatrix8web__mbt9lib__core15ends__with__str(clean, ".svg"))));
}
function _M0FP37xmatrix8web__mbt9lib__core16escape__json__lt(raw) {
  if (_M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(raw, 60, 0) < 0) {
    return raw;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = raw.length;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < raw.length ? raw.charCodeAt(i) : $oob();
      if (c === 60) {
        const _p = "\\u003c";
        buf.val = `${buf.val}${_p}`;
      } else {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, c);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt9lib__core29extract__colon__header__value(line, key_lower) {
  if (!_M0FP37xmatrix8web__mbt9lib__core16starts__with__ci(line, key_lower)) {
    return undefined;
  }
  let i = key_lower.length;
  const len = line.length;
  while (true) {
    let _tmp$2;
    if (i < len) {
      const _tmp$3 = i;
      _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob());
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
    _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) !== 58;
  }
  if (_tmp$2) {
    return undefined;
  }
  return _M0FP37xmatrix8web__mbt9lib__core9trim__str(line.substring(i + 1 | 0, len));
}
function _M0FP37xmatrix8web__mbt9lib__core18extract__qa__value(line, letter_lower) {
  const len = line.length;
  if (len < 2) {
    return undefined;
  }
  let c0 = 0 >>> 0 < line.length ? line.charCodeAt(0) : $oob();
  if (c0 >= 65 && c0 <= 90) {
    c0 = (c0 + 32 | 0) & 65535;
  }
  if (c0 !== letter_lower) {
    return undefined;
  }
  let i = 1;
  while (true) {
    let _tmp$2;
    if (i < len) {
      const _tmp$3 = i;
      _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob());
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
  if (i >= len) {
    return undefined;
  }
  const _tmp$2 = i;
  const sep = _tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob();
  if (sep !== 58 && sep !== 65306) {
    return undefined;
  }
  return _M0FP37xmatrix8web__mbt9lib__core9trim__str(line.substring(i + 1 | 0, len));
}
function _M0FP37xmatrix8web__mbt9lib__core17parse__faq__blockN5flushS3607(_env) {
  const items = _env._2;
  const current_a = _env._1;
  const current_q = _env._0;
  const _bind$3 = current_q.val;
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _q_raw = _Some;
    const q = _M0FP37xmatrix8web__mbt9lib__core9trim__str(_q_raw);
    const a = _M0FP37xmatrix8web__mbt9lib__core9trim__str(_M0MPC15array5Array4joinGsE(current_a, _M0FP37xmatrix8web__mbt9lib__core17parse__faq__blockN6recordS3608));
    if (q.length > 0 && (a.length > 0 && items.len < 30)) {
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(items, new _M0TP37xmatrix8web__mbt9lib__core14MbtFaqItemData(q, a));
    }
  }
  current_q.val = undefined;
  _M0MPC15array5Array5clearGsE(current_a);
}
function _M0FP37xmatrix8web__mbt9lib__core17parse__faq__block(raw) {
  const lines = _M0FP37xmatrix8web__mbt9lib__core18split__lines__crlf(raw);
  let title = undefined;
  const items = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core14MbtFaqItemDataE([], 0);
  const current_q = new _M0TPB8MutLocalGOsE(undefined);
  const current_a = new _M0TPB5ArrayGsE([], 0);
  const _env = { _0: current_q, _1: current_a, _2: items };
  const _bind$3 = lines.len;
  const _bind$4 = lines.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const raw_line = _bind$4[_];
      _L: {
        const trimmed = _M0FP37xmatrix8web__mbt9lib__core9trim__str(raw_line);
        const _bind$5 = title;
        if (_bind$5 === undefined) {
          const _bind$6 = current_q.val;
          if (_bind$6 === undefined) {
            if (items.len === 0) {
              const _bind$7 = _M0FP37xmatrix8web__mbt9lib__core29extract__colon__header__value(trimmed, "title");
              if (_bind$7 === undefined) {
              } else {
                const _Some = _bind$7;
                const _v = _Some;
                title = _v.length > 0 ? _v : undefined;
                break _L;
              }
            }
          }
        }
        const _bind$6 = _M0FP37xmatrix8web__mbt9lib__core18extract__qa__value(trimmed, 113);
        if (_bind$6 === undefined) {
        } else {
          const _Some = _bind$6;
          const _q_text = _Some;
          _M0FP37xmatrix8web__mbt9lib__core17parse__faq__blockN5flushS3607(_env);
          current_q.val = _q_text;
          break _L;
        }
        const _bind$7 = _M0FP37xmatrix8web__mbt9lib__core18extract__qa__value(trimmed, 97);
        if (_bind$7 === undefined) {
        } else {
          const _Some = _bind$7;
          const _a_text = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(current_a, _a_text);
          break _L;
        }
        const _bind$8 = current_q.val;
        if (_bind$8 === undefined) {
        } else {
          if (current_a.len > 0) {
            if (trimmed.length > 0) {
              _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(current_a, trimmed);
            }
          }
        }
        break _L;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0FP37xmatrix8web__mbt9lib__core17parse__faq__blockN5flushS3607(_env);
  return items.len > 0 ? new _M0TP37xmatrix8web__mbt9lib__core15MbtFaqBlockData(title, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core14MbtFaqItemDataE(items.buf, 0, items.len))) : undefined;
}
function _M0FP37xmatrix8web__mbt9lib__core27extract__public__page__faqs(body) {
  const all = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core14MbtFaqItemDataE([], 0);
  const len = body.length;
  let pos = 0;
  while (true) {
    if (pos < len) {
      const fence = _M0FP37xmatrix8web__mbt9lib__core20index__of__str__from(body, "```", pos);
      if (fence < 0) {
        break;
      }
      const after_ticks = fence + 3 | 0;
      if (_M0FP37xmatrix8web__mbt9lib__core16starts__with__ci(body.substring(after_ticks, len), "xmatrix-faq")) {
        const nl = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(body, 10, after_ticks + 11 | 0);
        if (nl < 0) {
          break;
        }
        const close = _M0FP37xmatrix8web__mbt9lib__core20index__of__str__from(body, "```", nl + 1 | 0);
        if (close < 0) {
          break;
        }
        const inner = body.substring(nl + 1 | 0, close);
        const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core17parse__faq__block(inner);
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _parsed = _Some;
          const _bind$4 = _parsed.items;
          const _bind$5 = _bind$4.length;
          let _tmp$2 = 0;
          while (true) {
            const _ = _tmp$2;
            if (_ < _bind$5) {
              const item = _bind$4[_];
              if (all.len >= 30) {
                return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core14MbtFaqItemDataE(all.buf, 0, all.len));
              }
              _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(all, item);
              _tmp$2 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        pos = close + 3 | 0;
      } else {
        pos = after_ticks;
      }
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core14MbtFaqItemDataE(all.buf, 0, all.len));
}
function _M0FP37xmatrix8web__mbt9lib__core29build__public__page__json__ld(title, description, canonical_url, published_at, updated_at, language, og_image_url, authors, site_origin, body) {
  const _bind$3 = [];
  const article_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  const _p = "Article";
  _M0MPB3Map3setGsRPC14json4JsonE(article_map, "@type", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(article_map, "headline", new _M0DTPC14json4Json6String(title));
  _M0MPB3Map3setGsRPC14json4JsonE(article_map, "description", new _M0DTPC14json4Json6String(description));
  _M0MPB3Map3setGsRPC14json4JsonE(article_map, "url", new _M0DTPC14json4Json6String(canonical_url));
  const _p$2 = published_at.length > 0 ? published_at : updated_at;
  _M0MPB3Map3setGsRPC14json4JsonE(article_map, "datePublished", new _M0DTPC14json4Json6String(_p$2));
  _M0MPB3Map3setGsRPC14json4JsonE(article_map, "dateModified", new _M0DTPC14json4Json6String(updated_at));
  _M0MPB3Map3setGsRPC14json4JsonE(article_map, "inLanguage", new _M0DTPC14json4Json6String(language));
  _M0MPB3Map3setGsRPC14json4JsonE(article_map, "image", new _M0DTPC14json4Json6String(og_image_url));
  if (authors.length > 0) {
    const author_arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$4 = authors.length;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$4) {
        const author = authors[_];
        const _bind$5 = [];
        const am = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
        const _p$3 = author.kind === "agent" ? "SoftwareApplication" : "Person";
        _M0MPB3Map3setGsRPC14json4JsonE(am, "@type", new _M0DTPC14json4Json6String(_p$3));
        const _p$4 = author.label;
        _M0MPB3Map3setGsRPC14json4JsonE(am, "name", new _M0DTPC14json4Json6String(_p$4));
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(author_arr, new _M0DTPC14json4Json6Object(am));
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(article_map, "author", new _M0DTPC14json4Json5Array(author_arr));
  }
  const _bind$4 = [];
  const pub_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  const _p$3 = "Organization";
  _M0MPB3Map3setGsRPC14json4JsonE(pub_map, "@type", new _M0DTPC14json4Json6String(_p$3));
  const _p$4 = "xMatrix";
  _M0MPB3Map3setGsRPC14json4JsonE(pub_map, "name", new _M0DTPC14json4Json6String(_p$4));
  _M0MPB3Map3setGsRPC14json4JsonE(pub_map, "url", new _M0DTPC14json4Json6String(site_origin));
  _M0MPB3Map3setGsRPC14json4JsonE(article_map, "publisher", new _M0DTPC14json4Json6Object(pub_map));
  const faqs = _M0FP37xmatrix8web__mbt9lib__core27extract__public__page__faqs(body);
  const _bind$5 = [];
  const root_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  const _p$5 = "https://schema.org";
  _M0MPB3Map3setGsRPC14json4JsonE(root_map, "@context", new _M0DTPC14json4Json6String(_p$5));
  if (faqs.length > 0) {
    const main_entity = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$6 = faqs.length;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$6) {
        const item = faqs[_];
        const _bind$7 = [];
        const ans = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
        const _p$6 = "Answer";
        _M0MPB3Map3setGsRPC14json4JsonE(ans, "@type", new _M0DTPC14json4Json6String(_p$6));
        const _p$7 = item.answer;
        _M0MPB3Map3setGsRPC14json4JsonE(ans, "text", new _M0DTPC14json4Json6String(_p$7));
        const _bind$8 = [];
        const q = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
        const _p$8 = "Question";
        _M0MPB3Map3setGsRPC14json4JsonE(q, "@type", new _M0DTPC14json4Json6String(_p$8));
        const _p$9 = item.question;
        _M0MPB3Map3setGsRPC14json4JsonE(q, "name", new _M0DTPC14json4Json6String(_p$9));
        _M0MPB3Map3setGsRPC14json4JsonE(q, "acceptedAnswer", new _M0DTPC14json4Json6Object(ans));
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(main_entity, new _M0DTPC14json4Json6Object(q));
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$7 = [];
    const faq_node = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
    const _p$6 = "FAQPage";
    _M0MPB3Map3setGsRPC14json4JsonE(faq_node, "@type", new _M0DTPC14json4Json6String(_p$6));
    _M0MPB3Map3setGsRPC14json4JsonE(faq_node, "mainEntity", new _M0DTPC14json4Json5Array(main_entity));
    const _p$7 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(article_map), new _M0DTPC14json4Json6Object(faq_node)], 2);
    _M0MPB3Map3setGsRPC14json4JsonE(root_map, "@graph", new _M0DTPC14json4Json5Array(_p$7));
  } else {
    let _tmp$2 = article_map.head;
    while (true) {
      const _p$6 = _tmp$2;
      if (_p$6 === undefined) {
        break;
      } else {
        const _p$7 = _p$6;
        const _p$8 = _p$7;
        const _p$9 = _p$8.key;
        const _p$10 = _p$8.value;
        const _p$11 = _p$8.next;
        _M0MPB3Map3setGsRPC14json4JsonE(root_map, _p$9, _p$10);
        _tmp$2 = _p$11;
        continue;
      }
    }
  }
  return _M0FP37xmatrix8web__mbt9lib__core16escape__json__lt(_M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(root_map), false, 0, undefined));
}
function _M0FP37xmatrix8web__mbt9lib__core29create__persist__queue__state(debounce_ms) {
  const _bind$3 = [];
  const _tmp$2 = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const _tmp$3 = new _M0TPB5ArrayGsE([], 0);
  const _bind$4 = [];
  const _tmp$4 = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind$4, 0, 0), undefined);
  const _bind$5 = [];
  return new _M0TP37xmatrix8web__mbt9lib__core20MbtPersistQueueState(debounce_ms, _tmp$2, _tmp$3, _tmp$4, _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$5, 0, 0), undefined), new _M0TPB5ArrayGsE([], 0), false);
}
function _M0FP37xmatrix8web__mbt9lib__core22add__background__dirty(state, channel_id) {
  if (!_M0MPB3Map8containsGsbE(state.backgroundDirty, channel_id)) {
    _M0MPB3Map3setGsbE(state.backgroundDirty, channel_id, true);
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(state.backgroundOrder, channel_id);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8web__mbt9lib__core25remove__background__dirty(state, channel_id) {
  if (!_M0MPB3Map8containsGsbE(state.backgroundDirty, channel_id)) {
    return undefined;
  }
  _M0MPB3Map6removeGsbE(state.backgroundDirty, channel_id);
  const _bind$3 = state.backgroundOrder.len;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < _bind$3) {
      const _bind$4 = state.backgroundOrder;
      if (i < 0 || i >= _bind$4.len) {
        $panic();
      }
      if (_bind$4.buf[i] === channel_id) {
        _M0MPC15array5Array6removeGsE(state.backgroundOrder, i);
        return;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8web__mbt9lib__core21add__immediate__timer(state, channel_id) {
  if (!_M0MPB3Map8containsGsbE(state.immediateTimers, channel_id)) {
    _M0MPB3Map3setGsbE(state.immediateTimers, channel_id, true);
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(state.immediateOrder, channel_id);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8web__mbt9lib__core24remove__immediate__timer(state, channel_id) {
  if (!_M0MPB3Map8containsGsbE(state.immediateTimers, channel_id)) {
    return false;
  }
  _M0MPB3Map6removeGsbE(state.immediateTimers, channel_id);
  const _bind$3 = state.immediateOrder.len;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < _bind$3) {
      const _bind$4 = state.immediateOrder;
      if (i < 0 || i >= _bind$4.len) {
        $panic();
      }
      if (_bind$4.buf[i] === channel_id) {
        _M0MPC15array5Array6removeGsE(state.immediateOrder, i);
        break;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt9lib__core24drain__immediate__timers(state) {
  const _bind$3 = state.immediateOrder;
  const out = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGsE(_bind$3.buf, 0, _bind$3.len));
  _M0MPB3Map5clearGsbE(state.immediateTimers);
  _M0MPC15array5Array5clearGsE(state.immediateOrder);
  return out;
}
function _M0FP37xmatrix8web__mbt9lib__core24drain__background__dirty(state) {
  const _bind$3 = state.backgroundOrder;
  const out = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGsE(_bind$3.buf, 0, _bind$3.len));
  _M0MPB3Map5clearGsbE(state.backgroundDirty);
  _M0MPC15array5Array5clearGsE(state.backgroundOrder);
  return out;
}
function _M0FP37xmatrix8web__mbt9lib__core39persist__queue__should__delete__missing(has_known_key_state) {
  return has_known_key_state !== 0;
}
function _M0FP37xmatrix8web__mbt9lib__core24persist__queue__schedule(state, channel_id, immediate, now_ms, has_store) {
  if (channel_id.length === 0 || !has_store) {
    return _M0FP37xmatrix8web__mbt9lib__core24persist__queue__scheduleN6recordS3726;
  }
  if (!immediate) {
    if (_M0MPB3Map8containsGsbE(state.immediateTimers, channel_id)) {
      return _M0FP37xmatrix8web__mbt9lib__core24persist__queue__scheduleN6recordS3727;
    }
    _M0FP37xmatrix8web__mbt9lib__core22add__background__dirty(state, channel_id);
    if (!state.batchTimerActive) {
      state.batchTimerActive = true;
      return new _M0TP37xmatrix8web__mbt9lib__core22MbtPersistSchedulePlan("start_batch_timer", state.debounceMs);
    }
    return _M0FP37xmatrix8web__mbt9lib__core24persist__queue__scheduleN6recordS3728;
  }
  _M0FP37xmatrix8web__mbt9lib__core25remove__background__dirty(state, channel_id);
  const _bind$3 = _M0MPB3Map3getGsdE(state.lastPersistAt, channel_id);
  let last;
  if (_bind$3.$tag === 1) {
    const _Some = _bind$3;
    last = _Some._0;
  } else {
    last = 0;
  }
  const elapsed = now_ms - last;
  const has_imm = _M0MPB3Map8containsGsbE(state.immediateTimers, channel_id);
  if (elapsed >= state.debounceMs && !has_imm) {
    return _M0FP37xmatrix8web__mbt9lib__core24persist__queue__scheduleN6recordS3729;
  }
  if (has_imm) {
    return _M0FP37xmatrix8web__mbt9lib__core24persist__queue__scheduleN6recordS3730;
  }
  const raw_wait = state.debounceMs - elapsed;
  const wait_ms = raw_wait > 0 ? raw_wait : 0;
  _M0FP37xmatrix8web__mbt9lib__core21add__immediate__timer(state, channel_id);
  return new _M0TP37xmatrix8web__mbt9lib__core22MbtPersistSchedulePlan("start_immediate_timer", wait_ms);
}
function _M0FP37xmatrix8web__mbt9lib__core43persist__queue__on__immediate__timer__fired(state, channel_id) {
  _M0FP37xmatrix8web__mbt9lib__core24remove__immediate__timer(state, channel_id);
  _M0FP37xmatrix8web__mbt9lib__core25remove__background__dirty(state, channel_id);
}
function _M0FP37xmatrix8web__mbt9lib__core39persist__queue__on__batch__timer__fired(state, has_store) {
  state.batchTimerActive = false;
  if (state.backgroundOrder.len === 0) {
    return [];
  }
  const ids = _M0FP37xmatrix8web__mbt9lib__core24drain__background__dirty(state);
  if (!has_store) {
    return [];
  }
  return ids;
}
function _M0FP37xmatrix8web__mbt9lib__core33persist__queue__record__persisted(state, channel_id, stamp_ms) {
  _M0MPB3Map3setGsdE(state.lastPersistAt, channel_id, stamp_ms);
}
function _M0FP37xmatrix8web__mbt9lib__core28persist__queue__hold__timers(state) {
  const cancel_ids = _M0FP37xmatrix8web__mbt9lib__core24drain__immediate__timers(state);
  const _bind$3 = cancel_ids.length;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const id = cancel_ids[_];
      _M0FP37xmatrix8web__mbt9lib__core22add__background__dirty(state, id);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const cancel_batch = state.batchTimerActive;
  state.batchTimerActive = false;
  return new _M0TP37xmatrix8web__mbt9lib__core20MbtPersistHoldResult(cancel_ids, cancel_batch, state.backgroundOrder.len > 0);
}
function _M0FP37xmatrix8web__mbt9lib__core30persist__queue__flush__pending(state, has_store) {
  const cancel_ids = _M0FP37xmatrix8web__mbt9lib__core24drain__immediate__timers(state);
  const _bind$3 = cancel_ids.length;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const id = cancel_ids[_];
      _M0FP37xmatrix8web__mbt9lib__core22add__background__dirty(state, id);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const cancel_batch = state.batchTimerActive;
  state.batchTimerActive = false;
  let flush_ids;
  if (state.backgroundOrder.len === 0) {
    flush_ids = [];
  } else {
    const drained = _M0FP37xmatrix8web__mbt9lib__core24drain__background__dirty(state);
    flush_ids = has_store ? drained : [];
  }
  return new _M0TP37xmatrix8web__mbt9lib__core21MbtPersistFlushResult(cancel_ids, cancel_batch, flush_ids);
}
function _M0FP37xmatrix8web__mbt9lib__core26persist__queue__purge__all(state) {
  const cancel_ids = _M0FP37xmatrix8web__mbt9lib__core24drain__immediate__timers(state);
  const cancel_batch = state.batchTimerActive;
  state.batchTimerActive = false;
  _M0MPB3Map5clearGsbE(state.backgroundDirty);
  _M0MPC15array5Array5clearGsE(state.backgroundOrder);
  _M0MPB3Map5clearGsdE(state.lastPersistAt);
  return new _M0TP37xmatrix8web__mbt9lib__core22MbtPersistCancelResult(cancel_ids, cancel_batch);
}
function _M0FP37xmatrix8web__mbt9lib__core30persist__queue__purge__channel(state, channel_id) {
  const had_timer = _M0FP37xmatrix8web__mbt9lib__core24remove__immediate__timer(state, channel_id);
  _M0FP37xmatrix8web__mbt9lib__core25remove__background__dirty(state, channel_id);
  _M0MPB3Map6removeGsdE(state.lastPersistAt, channel_id);
  return had_timer;
}
function _M0FP37xmatrix8web__mbt9lib__core30persist__queue__cancel__timers(state) {
  const cancel_ids = _M0FP37xmatrix8web__mbt9lib__core24drain__immediate__timers(state);
  const cancel_batch = state.batchTimerActive;
  state.batchTimerActive = false;
  _M0MPB3Map5clearGsbE(state.backgroundDirty);
  _M0MPC15array5Array5clearGsE(state.backgroundOrder);
  return new _M0TP37xmatrix8web__mbt9lib__core22MbtPersistCancelResult(cancel_ids, cancel_batch);
}
function _M0FP37xmatrix8web__mbt9lib__core30compute__relative__time__parts(has_then, then_ms, now_ms) {
  if (!has_then || (!_M0FP37xmatrix8web__mbt9lib__core18is__finite__double(then_ms) || !_M0FP37xmatrix8web__mbt9lib__core18is__finite__double(now_ms))) {
    return _M0FP37xmatrix8web__mbt9lib__core30compute__relative__time__partsN6recordS3777;
  }
  const seconds = _M0FP37xmatrix8web__mbt9lib__core9js__round((then_ms - now_ms) / 1000);
  const abs_sec = seconds < 0 ? -seconds | 0 : seconds;
  if (abs_sec >= 86400) {
    return new _M0TP37xmatrix8web__mbt9lib__core20MbtRelativeTimeParts(true, _M0FP37xmatrix8web__mbt9lib__core9js__round((seconds + 0) / 86400), "day");
  }
  if (abs_sec >= 3600) {
    return new _M0TP37xmatrix8web__mbt9lib__core20MbtRelativeTimeParts(true, _M0FP37xmatrix8web__mbt9lib__core9js__round((seconds + 0) / 3600), "hour");
  }
  if (abs_sec >= 60) {
    return new _M0TP37xmatrix8web__mbt9lib__core20MbtRelativeTimeParts(true, _M0FP37xmatrix8web__mbt9lib__core9js__round((seconds + 0) / 60), "minute");
  }
  return _M0FP37xmatrix8web__mbt9lib__core30compute__relative__time__partsN6recordS3778;
}
function _M0FP37xmatrix8web__mbt9lib__core26get__problem__copy__static(locale) {
  if (locale === "zh") {
    return new _M0TP37xmatrix8web__mbt9lib__core20MbtProblemCopyStatic("怎么修复", "详情", "运行程序没有提供具体错误。", "复制", "已复制", "重新发送", "正在发送…", "你的消息已重新交给它。", "消息没能重新发出，请再发一次。", "打开这台电脑", "没有 Agent 启动", "xMatrix 尝试启动 Agent 时，电脑处于离线状态。", "要重试，请在原文里用 @ 点名一个 Agent。", "这是 Space 里其他人的电脑。请对方让它重新上线，或者换一个 Agent。", "怎么恢复", "在这台电脑上打开 xMatrix 桌面 App。", "在这台电脑上打开 xMatrix 桌面 App，或者在它的终端里运行：", "重新上线后，再发送一次消息。", "等它重新上线…", "重试", "正在重试…", "Windows 不允许 xMatrix 注册后台服务", "这台电脑的权限设置拦住了 xMatrix 创建登录时自动启动的任务，公司或学校管理的电脑上很常见。注册成功之前，Agent 在这台电脑上起不来。", ["退出 xMatrix，右键它的图标选择「以管理员身份运行」，再点「重试」。", "没有管理员权限？请 IT 允许你的账户创建计划任务，或者换一台电脑接入。"], "旧版 xMatrix 还在运行，挡住了更新", "xMatrix 没能替换命令行工具：旧版本的后台服务还占着这个文件。", ["完全退出 xMatrix：菜单 xMatrix → Quit，或者关闭它的所有窗口。", "打开「任务管理器」，在「详细信息」里找到所有 xmatrix.exe，逐个「结束任务」。", "重新打开 xMatrix，点「重试」。"], "后台服务在启动过程中被关掉了", "Windows 从外部结束了它，通常是安装过程中正在替换旧的服务。", ["点「重试」，第二次一般就能起来。", "如果反复出现，重启电脑后再打开 xMatrix。"], "它使用的服务商账号没有剩余额度或余额，这一轮无法继续。", ["等服务商额度重置后（预付费账号要先充值），再让这个 Agent 继续。", "需要尽快继续的话，交给还有额度的其他 Agent 接手。"], "服务商暂时拒绝了更多请求（HTTP 429），这一轮没有做完。", ["等几分钟，再回复它让它接着做。", "如果是订阅额度用完了，要等额度重置；着急的话换一个 Agent 接手。"], "服务商返回了 401 或 403：通常是登录过期、账号受限，或者所在的网络被拦截。", ["在运行它的电脑上重新登录。", "如果那台电脑用了代理或公司网络，确认它能访问服务商。", "然后回复它让它接着做。"], "Agent 长时间没有新输出，或等待的本地后台命令卡住，xMatrix 已中止并重置这一轮（并非网络或代理问题）。", ["检查运行它的电脑上是否有卡住的测试或后台命令。", "回复它让它接着做。"], "运行它的电脑和服务商之间的网络出了问题（超时或连接被断开）。", ["检查那台电脑的网络和代理。", "恢复后回复它让它接着做。"], "运行它的程序意外退出，这一轮没有做完。", ["回复它重试。", "如果反复出现，在运行它的电脑上更新它。"], "服务商没有返回 HTTP 状态或错误码，这一轮停在了当时的位置。", ["回复它，让它接着做。"], "", ["回复它重试。"], "接着做", "该 Agent 仍处于运行中，但长时间没有新的输出或工具进展。", "接下来可以", ["如果正在执行耗时步骤，可以再稍等一会儿。", "直接在这里或右侧协作者面板停止它，或换其他 Agent 接手。"], "停止", "正在停止…", "过程", "当前已不在停滞态", "接下来可以", "xMatrix 的原始记录");
  }
  return new _M0TP37xmatrix8web__mbt9lib__core20MbtProblemCopyStatic("To fix it", "Details", "The program did not report a specific error.", "Copy", "Copied", "Send again", "Sending…", "Your message went to it again.", "Your message could not be sent again. Send it once more.", "Open this computer", "No agent started", "The computer was offline when xMatrix tried to start an agent.", "To try again, mention an agent with @ in the original block.", "This computer belongs to someone else in this Space. Ask them to bring it back, or address another agent.", "To bring it back", "Open the xMatrix desktop app on it.", "Open the xMatrix desktop app on it, or run this in its terminal:", "When it's back online, send your message again.", "Waiting for it to come back…", "Try again", "Trying again…", "Windows didn't let xMatrix register its background service", "This computer's permissions blocked creating the task that starts xMatrix when you sign in. This is common on computers a company or school manages. Agents can't start here until it's registered.", ["Quit xMatrix, right-click its icon and choose Run as administrator, then click Try again.", "No administrator rights? Ask your IT team to allow creating a scheduled task for your account, or connect another computer instead."], "An older xMatrix is still running and blocked the update", "xMatrix couldn't replace its command-line tool because a background service from an earlier version still has the file open.", ["Quit xMatrix completely: xMatrix menu → Quit, or close all its windows.", "Open Task Manager, find every xmatrix.exe under Details, and choose End task.", "Open xMatrix again and click Try again."], "The background service was stopped while it was starting", "Windows ended it from outside, which usually happens when an older service is being replaced during setup.", ["Click Try again; it usually starts the second time.", "If it keeps happening, restart the computer and open xMatrix again."], "Its provider account has no usage or balance left, so this turn could not finish.", ["Wait for the provider quota to reset, or top up a prepaid account, before asking this agent to continue.", "To continue sooner, hand the work to another agent with available quota."], "The provider turned down more requests for now (HTTP 429), so this turn didn't finish.", ["Wait a few minutes, then reply to it to continue.", "If its subscription quota is used up, it can continue once the quota resets; in a hurry, hand the work to another agent."], "The provider answered 401 or 403: usually an expired sign-in, a restricted account, or a network that blocks it.", ["Sign it in again on the computer it runs on.", "If that computer uses a proxy or a company network, make sure it can reach the provider.", "Then reply to it to continue."], "The agent went silent for too long or waited on a stuck local command, so xMatrix stopped and reset this turn (not a network or proxy issue).", ["Check whether a local test or background command got stuck.", "Reply to it to continue."], "The network between the computer it runs on and its provider failed (a timeout or a dropped connection).", ["Check that computer's network and proxy.", "Then reply to it to continue."], "The program running it exited unexpectedly, so this turn didn't finish.", ["Reply to it to try again.", "If it keeps happening, update it on the computer it runs on."], "This turn stopped without an HTTP status or an error code from the provider.", ["Reply to it to continue."], "", ["Reply to it to try again."], "To continue", "It is still running without new output or tool progress.", "What you can do", ["Wait a little longer if it is running a slow step.", "Stop it directly here or from the Collaborators panel, or ask another agent to take over."], "Stop", "Stopping…", "Trace", "No longer running stalled", "What you can do", "What xMatrix recorded");
}
function _M0FP37xmatrix8web__mbt9lib__core25format__problem__template(locale, kind, arg) {
  const zh = locale === "zh";
  _L: {
    switch (kind) {
      case "quotaResets": {
        return zh ? `额度重置时间：${arg}` : `Quota resets: ${arg}`;
      }
      case "errorCode": {
        return zh ? `错误码：${arg}` : `Error code: ${arg}`;
      }
      case "machineTitle": {
        return arg.length > 0 ? (zh ? `${arg} 离线了` : `${arg} is offline`) : zh ? "运行这个 Agent 的电脑离线了" : "The computer this agent runs on is offline";
      }
      case "machineExplanation": {
        return zh ? `${arg} 没有启动：xMatrix 现在连不上那台电脑，什么都没有运行。` : `${arg} didn't start, because xMatrix can't reach that computer right now. Nothing was run.`;
      }
      case "machinePowerOn": {
        return zh ? `确认 ${arg.length > 0 ? arg : "那台电脑"} 已开机并联网。` : `Make sure ${arg.length > 0 ? arg : "that computer"} is on and connected to the internet.`;
      }
      case "machineOffline": {
        return arg.length > 0 ? (zh ? `仍然离线 · 最后在线 ${arg}` : `Still offline · last seen ${arg}`) : zh ? "仍然离线" : "Still offline";
      }
      case "machineOnline": {
        return zh ? `${arg.length > 0 ? arg : "这台电脑"} 已重新上线` : `${arg.length > 0 ? arg : "The computer"} is back online`;
      }
      case "turnUsageTitle": {
        return zh ? `${arg} 的服务商额度已用尽` : `${arg}'s provider quota is used up`;
      }
      case "turnRateTitle": {
        return zh ? `${arg} 被服务商限流了` : `${arg} was rate limited by its provider`;
      }
      case "turnRefusedTitle": {
        return zh ? `服务商拒绝了 ${arg} 的请求` : `The provider refused ${arg}'s request`;
      }
      case "turnStalledTitle": {
        return zh ? `${arg} 长时间无进展，回合已中止` : `${arg} stalled without progress`;
      }
      case "turnUnreachableTitle": {
        return zh ? `${arg} 连不上服务商` : `${arg} couldn't reach its provider`;
      }
      case "turnExitedTitle": {
        return zh ? `${arg} 的程序中途退出了` : `${arg}'s program stopped in the middle of the turn`;
      }
      case "turnNoStatusTitle": {
        break _L;
      }
      case "turnUnknownTitle": {
        break _L;
      }
      case "turnContinued": {
        return zh ? `${arg} 后来继续了` : `${arg} continued afterward`;
      }
      default: {
        return arg;
      }
    }
  }
  return zh ? `${arg} 这一轮没有做完` : `${arg} couldn't finish this turn`;
}
function _M0FP37xmatrix8web__mbt9lib__core22format__problem__count(locale, kind, count) {
  const zh = locale === "zh";
  const num = _M0MPC13int3Int18to__string_2einner(count, 10);
  switch (kind) {
    case "daemonExitCode": {
      return zh ? `退出码：${num}` : `Exit code: ${num}`;
    }
    case "repeatCount": {
      return zh ? `${num} 次` : `×${num}`;
    }
    case "earlierNotices": {
      return zh ? `共记录 ${num} 条停滞提示` : `${num} recorded stall notices`;
    }
    default: {
      return num;
    }
  }
}
function _M0FP37xmatrix8web__mbt9lib__core28format__stalled__turn__title(locale, has_agent, agent, has_minutes, minutes, has_turns, turns) {
  const zh = locale === "zh";
  const who = has_agent ? agent : zh ? "该 Agent" : "This agent";
  return has_minutes && (has_turns && turns > 1) ? (zh ? `${who} 已连续 ${_M0MPC13int3Int18to__string_2einner(turns, 10)} 轮无进展（共 ${_M0MPC13int3Int18to__string_2einner(minutes, 10)} 分钟）` : `${who} has shown no progress for ${_M0MPC13int3Int18to__string_2einner(minutes, 10)}m across ${_M0MPC13int3Int18to__string_2einner(turns, 10)} turns`) : has_minutes ? (zh ? `${who} 已无进展 ${_M0MPC13int3Int18to__string_2einner(minutes, 10)} 分钟` : `${who} has shown no progress for ${_M0MPC13int3Int18to__string_2einner(minutes, 10)}m`) : zh ? `${who} 可能已卡住` : `${who} may be stuck`;
}
function _M0FP37xmatrix8web__mbt9lib__core39format__stalled__turn__settled__summary(locale, has_agent, agent, has_minutes, minutes, count) {
  const zh = locale === "zh";
  const who = has_agent ? agent : zh ? "该 Agent" : "Agent";
  const parts = new _M0TPB5ArrayGsE([], 0);
  if (has_minutes) {
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(parts, zh ? `${who} 曾停滞 ${_M0MPC13int3Int18to__string_2einner(minutes, 10)} 分钟` : `${who} stalled (${_M0MPC13int3Int18to__string_2einner(minutes, 10)}m)`);
  } else {
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(parts, zh ? `${who} 曾停滞` : `${who} stalled`);
  }
  if (count > 1) {
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(parts, zh ? `${_M0MPC13int3Int18to__string_2einner(count, 10)} 次` : `×${_M0MPC13int3Int18to__string_2einner(count, 10)}`);
  }
  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(parts, zh ? "已结束" : "ended");
  return _M0MPC15array5Array4joinGsE(parts, _M0FP37xmatrix8web__mbt9lib__core39format__stalled__turn__settled__summaryN6recordS3804);
}
function _M0FP37xmatrix8web__mbt9lib__core14span__priority(status) {
  switch (status) {
    case "failed": {
      return 6;
    }
    case "waiting": {
      return 5;
    }
    case "active": {
      return 4;
    }
    case "skipped": {
      return 3;
    }
    case "unreached": {
      return 2;
    }
    case "done": {
      return 1;
    }
    default: {
      return 0;
    }
  }
}
function _M0FP37xmatrix8web__mbt9lib__core31split__highlighted__html__lines(html) {
  const lines = new _M0TPB5ArrayGsE([], 0);
  const open_tags = new _M0TPB5ArrayGsE([], 0);
  const current = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = html.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      const ch = _tmp$2 >>> 0 < html.length ? html.charCodeAt(_tmp$2) : $oob();
      if (ch === 60) {
        const close_idx = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(html, 62, i);
        if (close_idx < 0) {
          const _p = html.substring(i, len);
          current.val = `${current.val}${_p}`;
          break;
        }
        const tag = html.substring(i, close_idx + 1 | 0);
        if (_M0FP37xmatrix8web__mbt9lib__core17starts__with__str(tag, "</")) {
          if (open_tags.len > 0) {
            _M0MPC15array5Array3popGsE(open_tags);
          }
        } else {
          if (!_M0FP37xmatrix8web__mbt9lib__core15ends__with__str(tag, "/>") && !_M0FP37xmatrix8web__mbt9lib__core17starts__with__str(tag, "<!")) {
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(open_tags, tag);
          }
        }
        current.val = `${current.val}${tag}`;
        i = close_idx + 1 | 0;
        continue;
      }
      if (ch === 10) {
        let k = open_tags.len - 1 | 0;
        while (true) {
          if (k >= 0) {
            const _p = "</span>";
            current.val = `${current.val}${_p}`;
            k = k - 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(lines, current.val);
        current.val = "";
        const _bind$3 = open_tags.len;
        const _bind$4 = open_tags.buf;
        let _tmp$3 = 0;
        while (true) {
          const _ = _tmp$3;
          if (_ < _bind$3) {
            const tag = _bind$4[_];
            current.val = `${current.val}${tag}`;
            _tmp$3 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        i = i + 1 | 0;
        continue;
      }
      _M0IPB13StringBuilderPB6Logger11write__char(current, ch);
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(lines, current.val);
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGsE(lines.buf, 0, lines.len));
}
function _M0FP37xmatrix8web__mbt9lib__core15split__lf__only(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let start = 0;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === 10) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(out, s.substring(start, i));
        start = i + 1 | 0;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(out, s.substring(start, len));
  return out;
}
function _M0FP37xmatrix8web__mbt9lib__core25build__traced__line__rows(source, highlighted_html, trace) {
  const raw_lines = _M0FP37xmatrix8web__mbt9lib__core15split__lf__only(_M0FP37xmatrix8web__mbt9lib__core15normalize__crlf(source));
  let html_lines;
  if (highlighted_html === undefined) {
    html_lines = undefined;
  } else {
    const _Some = highlighted_html;
    const _h = _Some;
    html_lines = _M0FP37xmatrix8web__mbt9lib__core31split__highlighted__html__lines(_M0FP37xmatrix8web__mbt9lib__core15normalize__crlf(_h));
  }
  const _bind$3 = [];
  const anchor_map = _M0MPB3Map3MapGiiE(new _M0TPB9ArrayViewGUiiEE(_bind$3, 0, 0), undefined);
  const _bind$4 = [];
  const span_map = _M0MPB3Map3MapGisE(new _M0TPB9ArrayViewGUisEE(_bind$4, 0, 0), undefined);
  const _bind$5 = trace.length;
  let _tmp$2 = 0;
  while (true) {
    const idx = _tmp$2;
    if (idx < _bind$5) {
      const entry = idx >>> 0 < trace.length ? trace[idx] : $oob();
      _M0MPB3Map3setGiiE(anchor_map, entry.anchorLine, idx);
      let line = entry.startLine;
      while (true) {
        if (line <= entry.endLine) {
          const _bind$6 = _M0MPB3Map3getGisE(span_map, line);
          if (_bind$6 === undefined) {
            _M0MPB3Map3setGisE(span_map, line, entry.status);
          } else {
            const _Some = _bind$6;
            const _prev = _Some;
            if (_M0FP37xmatrix8web__mbt9lib__core14span__priority(entry.status) > _M0FP37xmatrix8web__mbt9lib__core14span__priority(_prev)) {
              _M0MPB3Map3setGisE(span_map, line, entry.status);
            }
          }
          line = line + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp$2 = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const rows = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core20MbtTracedLineRowPlanE([], 0);
  const _bind$6 = raw_lines.len;
  let _tmp$3 = 0;
  while (true) {
    const idx = _tmp$3;
    if (idx < _bind$6) {
      const line_number = idx + 1 | 0;
      let has_entry;
      let entry_index;
      _L: {
        const _bind$7 = _M0MPB3Map3getGiiE(anchor_map, line_number);
        if (_bind$7 === undefined) {
          has_entry = false;
          entry_index = -1;
          break _L;
        } else {
          const _Some = _bind$7;
          const _ei = _Some;
          has_entry = true;
          entry_index = _ei;
          break _L;
        }
      }
      const span_status = _M0MPB3Map3getGisE(span_map, line_number);
      let row_html;
      if (html_lines === undefined) {
        row_html = undefined;
      } else {
        const _Some = html_lines;
        const _hl = _Some;
        row_html = idx < _hl.length ? (idx >>> 0 < _hl.length ? _hl[idx] : $oob()) : "";
      }
      if (idx < 0 || idx >= raw_lines.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(rows, new _M0TP37xmatrix8web__mbt9lib__core20MbtTracedLineRowPlan(line_number, raw_lines.buf[idx], row_html, has_entry, entry_index, span_status));
      _tmp$3 = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core20MbtTracedLineRowPlanE(rows.buf, 0, rows.len));
}
function _M0FP37xmatrix8web__mbt9lib__core20line__range__offsets(source, start_line, end_line) {
  if (start_line < 1 || end_line < start_line) {
    return undefined;
  }
  const lines = _M0FP37xmatrix8web__mbt9lib__core15split__lf__only(source);
  if (start_line > lines.len) {
    return undefined;
  }
  const clamped_end = end_line < lines.len ? end_line : lines.len;
  let from = 0;
  const _bind$3 = start_line - 1 | 0;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < _bind$3) {
      const _tmp$3 = from;
      if (i < 0 || i >= lines.len) {
        $panic();
      }
      from = _tmp$3 + (lines.buf[i].length + 1 | 0) | 0;
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _tmp$3 = from;
  const _bind$4 = start_line - 1 | 0;
  if (_bind$4 < 0 || _bind$4 >= lines.len) {
    $panic();
  }
  const anchor_end = _tmp$3 + lines.buf[_bind$4].length | 0;
  let to = from;
  const _bind$5 = start_line - 1 | 0;
  let _tmp$4 = _bind$5;
  while (true) {
    const i = _tmp$4;
    if (i < clamped_end) {
      const _tmp$5 = to;
      if (i < 0 || i >= lines.len) {
        $panic();
      }
      to = _tmp$5 + (lines.buf[i].length + (i < (clamped_end - 1 | 0) ? 1 : 0) | 0) | 0;
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt9lib__core19MbtLineRangeOffsets(from, to, anchor_end);
}
function _M0FP37xmatrix8web__mbt9lib__core20format__duration__ms(has_ms, ms) {
  if (!has_ms || (!_M0FP37xmatrix8web__mbt9lib__core18is__finite__double(ms) || ms < 0)) {
    return undefined;
  }
  if (ms < 1000) {
    return `${_M0MPC13int3Int18to__string_2einner(_M0FP37xmatrix8web__mbt9lib__core9js__round(ms), 10)}ms`;
  }
  const seconds = ms / 1000;
  if (seconds < 60) {
    if (seconds < 10) {
      const tenths = _M0FP37xmatrix8web__mbt9lib__core9js__round(seconds * 10);
      if (10 === 0) {
        $panic();
      }
      const _tmp$2 = _M0MPC13int3Int18to__string_2einner(tenths / 10 | 0, 10);
      if (10 === 0) {
        $panic();
      }
      return `${_tmp$2}.${_M0MPC13int3Int18to__string_2einner(tenths % 10 | 0, 10)}s`;
    }
    return `${_M0MPC13int3Int18to__string_2einner(_M0FP37xmatrix8web__mbt9lib__core9js__round(seconds), 10)}s`;
  }
  const mins = _M0MPC16double6Double7to__int(_M0MPC16double6Double5floor(seconds / 60));
  const rem_sec = _M0FP37xmatrix8web__mbt9lib__core9js__round(seconds - (mins + 0) * 60);
  return rem_sec > 0 ? `${_M0MPC13int3Int18to__string_2einner(mins, 10)}m ${_M0MPC13int3Int18to__string_2einner(rem_sec, 10)}s` : `${_M0MPC13int3Int18to__string_2einner(mins, 10)}m`;
}
function _M0FP37xmatrix8web__mbt9lib__core30format__inline__trace__summary(entry, req) {
  const has_hits = entry.hasHits && entry.hits > 1;
  const hits = has_hits ? entry.hits : 0;
  if (entry.kind === "loop") {
    const rounds = entry.hasHits ? entry.hits : 0;
    const label = rounds > 0 ? `${_M0MPC13int3Int18to__string_2einner(rounds, 10)}${rounds === 1 ? " round" : " rounds"}` : "loop";
    const status_word = entry.status === "active" ? "active" : "waiting";
    const has_req = !(req === undefined);
    return new _M0TP37xmatrix8web__mbt9lib__core21MbtInlineTraceSummary(`${label} · ${status_word}`, undefined, undefined, false, 0, false, undefined, has_req, has_req);
  }
  if (req === undefined) {
  } else {
    const _Some = req;
    const _r = _Some;
    const duration = _M0FP37xmatrix8web__mbt9lib__core20format__duration__ms(_r.hasDurationMs, _r.durationMs);
    if (_r.hasEffect) {
      const method_prefix = _r.effectMethod.length > 0 ? `${_r.effectMethod} ` : "";
      const target_text = `${method_prefix}${_r.effectTarget.length > 0 ? _r.effectTarget : _r.effectAction}`;
      const shape_str = entry.shape.length > 0 ? entry.shape : _r.effectShape;
      const shape = shape_str.length > 0 ? shape_str : undefined;
      let note;
      if (entry.status === "waiting") {
        note = _M0FP37xmatrix8web__mbt9lib__core30format__inline__trace__summaryN6constrS3894;
      } else {
        if (entry.status === "failed") {
          const fail_note = entry.note.length > 0 ? entry.note : _r.reply.length > 0 ? _r.reply : _r.outcome.length > 0 ? _r.outcome : "failed";
          note = fail_note;
        } else {
          note = undefined;
        }
      }
      return new _M0TP37xmatrix8web__mbt9lib__core21MbtInlineTraceSummary(target_text, shape, duration, has_hits, hits, entry.isPrivate || _r.effectPrivate, note, true, true);
    }
    const holder = _M0FP37xmatrix8web__mbt9lib__core17starts__with__str(_r.holder, "@") ? _r.holder.substring(1, _r.holder.length) : _r.holder;
    let note_str;
    if (entry.status === "waiting") {
      note_str = "waiting";
    } else {
      if (entry.status === "failed") {
        note_str = entry.note.length > 0 ? entry.note : _r.reply.length > 0 ? _r.reply : _r.outcome.length > 0 ? _r.outcome : "failed";
      } else {
        if (_r.reply.length > 0) {
          const clean_reply = _M0FP37xmatrix8web__mbt9lib__core18collapse__ws__trim(_r.reply);
          note_str = clean_reply.length > 60 ? clean_reply.substring(0, 60) : clean_reply;
        } else {
          note_str = "answered";
        }
      }
    }
    return new _M0TP37xmatrix8web__mbt9lib__core21MbtInlineTraceSummary(`@${holder}`, undefined, duration, has_hits, hits, false, note_str, true, true);
  }
  if (entry.status === "failed" && entry.note.length > 0) {
    return new _M0TP37xmatrix8web__mbt9lib__core21MbtInlineTraceSummary(entry.note, undefined, undefined, false, 0, false, undefined, false, false);
  }
  if (entry.status === "waiting") {
    return new _M0TP37xmatrix8web__mbt9lib__core21MbtInlineTraceSummary(entry.note.length > 0 ? entry.note : "waiting…", undefined, undefined, false, 0, false, undefined, false, false);
  }
  if (entry.kind === "return") {
    const primary = entry.hasInlineText ? entry.inlineText : entry.shape.length > 0 ? entry.shape : "done";
    const shape = entry.hasInlineText && (entry.inlineText.length > 0 && entry.shape.length > 0) ? entry.shape : undefined;
    return new _M0TP37xmatrix8web__mbt9lib__core21MbtInlineTraceSummary(primary, shape, undefined, false, 0, false, undefined, false, entry.hasPreview);
  }
  if (entry.isPrivate && entry.shape.length > 0) {
    return new _M0TP37xmatrix8web__mbt9lib__core21MbtInlineTraceSummary(entry.shape, undefined, undefined, has_hits, hits, true, undefined, false, false);
  }
  if (entry.hasInlineText) {
    const shape = entry.shape.length > 0 ? entry.shape : undefined;
    const inspectable = entry.hasPreview && (entry.previewKind === "record" || (entry.previewKind === "list" || entry.previewKind === "variant"));
    return new _M0TP37xmatrix8web__mbt9lib__core21MbtInlineTraceSummary(entry.inlineText, shape, undefined, has_hits, hits, false, undefined, false, inspectable);
  }
  if (entry.shape.length > 0) {
    return new _M0TP37xmatrix8web__mbt9lib__core21MbtInlineTraceSummary(entry.shape, undefined, undefined, has_hits, hits, false, undefined, false, entry.hasPreview);
  }
  return undefined;
}
function _M0FP37xmatrix8web__mbt9lib__core24summarize__trace__header(state, has_duration_ms, duration_ms, trace, requests) {
  if (trace.length === 0) {
    return undefined;
  }
  const duration = _M0FP37xmatrix8web__mbt9lib__core20format__duration__ms(has_duration_ms, duration_ms);
  let failed_line = -1;
  const _bind$3 = trace.length;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const t = trace[_];
      if (t.status === "failed") {
        failed_line = t.anchorLine;
        break;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (failed_line >= 0 || state === "failed") {
    return new _M0TP37xmatrix8web__mbt9lib__core19MbtTraceHeaderStamp("failed", failed_line >= 0 ? `Failed · L${_M0MPC13int3Int18to__string_2einner(failed_line, 10)}` : "Failed");
  }
  let waiting_idx = -1;
  const _bind$4 = trace.length;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < _bind$4) {
      if ((i >>> 0 < trace.length ? trace[i] : $oob()).status === "waiting" || (i >>> 0 < trace.length ? trace[i] : $oob()).status === "active") {
        waiting_idx = i;
        break;
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (waiting_idx >= 0 || (state === "running" || state === "draining")) {
    let who;
    if (waiting_idx >= 0) {
      const _tmp$4 = waiting_idx;
      const w = _tmp$4 >>> 0 < trace.length ? trace[_tmp$4] : $oob();
      if (w.hasRequestIndex && (w.requestIndex >= 0 && w.requestIndex < requests.length)) {
        const _tmp$5 = w.requestIndex;
        const req = _tmp$5 >>> 0 < requests.length ? requests[_tmp$5] : $oob();
        who = req.hasEffect ? req.effectAppName : req.holder;
      } else {
        who = `L${_M0MPC13int3Int18to__string_2einner(w.anchorLine, 10)}`;
      }
    } else {
      who = "";
    }
    return new _M0TP37xmatrix8web__mbt9lib__core19MbtTraceHeaderStamp("waiting", who.length > 0 ? `Waiting · ${who}` : "Running…");
  }
  let executed_count = 0;
  const _bind$5 = trace.length;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$5) {
      const t = trace[_];
      if (t.status === "done") {
        executed_count = executed_count + 1 | 0;
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const parts = new _M0TPB5ArrayGsE([], 0);
  if (executed_count > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(parts, `${_M0MPC13int3Int18to__string_2einner(executed_count, 10)}${executed_count === 1 ? " step" : " steps"}`);
  }
  if (duration === undefined) {
  } else {
    const _Some = duration;
    const _d = _Some;
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(parts, _d);
  }
  const label = _M0MPC15array5Array4joinGsE(parts, _M0FP37xmatrix8web__mbt9lib__core24summarize__trace__headerN6recordS3919);
  return new _M0TP37xmatrix8web__mbt9lib__core19MbtTraceHeaderStamp("done", label.length > 0 ? label : "Done");
}
function _M0FP37xmatrix8web__mbt9lib__core39match__owned__card__index__for__request(want_text, want_holder, status, candidates) {
  if (candidates.length === 0) {
    return -1;
  }
  const target_text = _M0FP37xmatrix8web__mbt9lib__core9trim__str(want_text);
  const target_holder = _M0FP37xmatrix8web__mbt9lib__core16to__lower__ascii(_M0FP37xmatrix8web__mbt9lib__core9trim__str(want_holder));
  const matching = new _M0TPB5ArrayGiE([], 0);
  const _bind$3 = candidates.length;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < _bind$3) {
      const c = i >>> 0 < candidates.length ? candidates[i] : $oob();
      if (_M0FP37xmatrix8web__mbt9lib__core9trim__str(c.text) === target_text && _M0FP37xmatrix8web__mbt9lib__core16to__lower__ascii(_M0FP37xmatrix8web__mbt9lib__core9trim__str(c.holder)) === target_holder) {
        _M0MPC15array5Array4pushGiE(matching, i);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (matching.len === 0) {
    return -1;
  }
  if (matching.len === 1) {
    if (0 >= matching.len) {
      $panic();
    }
    return matching.buf[0];
  }
  let want_settled;
  const _p = "waiting";
  if (!(status === _p)) {
    const _p$2 = "active";
    want_settled = !(status === _p$2);
  } else {
    want_settled = false;
  }
  const _bind$4 = matching.len;
  const _bind$5 = matching.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$4) {
      const idx = _bind$5[_];
      if ((idx >>> 0 < candidates.length ? candidates[idx] : $oob()).settled === want_settled) {
        return idx;
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = matching.len - 1 | 0;
  if (_bind$6 < 0 || _bind$6 >= matching.len) {
    $panic();
  }
  return matching.buf[_bind$6];
}
function _M0FP37xmatrix8web__mbt9lib__core17split__table__row(line) {
  let trimmed = _M0FP37xmatrix8web__mbt9lib__core9trim__str(line);
  if (_M0FP37xmatrix8web__mbt9lib__core17starts__with__str(trimmed, "|")) {
    trimmed = trimmed.substring(1, trimmed.length);
  }
  if (_M0FP37xmatrix8web__mbt9lib__core15ends__with__str(trimmed, "|")) {
    trimmed = trimmed.substring(0, trimmed.length - 1 | 0);
  }
  const cells = new _M0TPB5ArrayGsE([], 0);
  const len = trimmed.length;
  let start = 0;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const _tmp$3 = trimmed;
      if ((i >>> 0 < _tmp$3.length ? _tmp$3.charCodeAt(i) : $oob()) === 124) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(cells, _M0FP37xmatrix8web__mbt9lib__core9trim__str(trimmed.substring(start, i)));
        start = i + 1 | 0;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(cells, _M0FP37xmatrix8web__mbt9lib__core9trim__str(trimmed.substring(start, len)));
  return cells;
}
function _M0FP37xmatrix8web__mbt9lib__core19is__separator__cell(cell) {
  const t = _M0FP37xmatrix8web__mbt9lib__core9trim__str(cell);
  const len = t.length;
  if (len < 2) {
    return false;
  }
  let start = 0;
  let end = len;
  const _tmp$2 = start;
  if ((_tmp$2 >>> 0 < t.length ? t.charCodeAt(_tmp$2) : $oob()) === 58) {
    start = start + 1 | 0;
  }
  let _tmp$3;
  if (end > start) {
    const _tmp$4 = end - 1 | 0;
    _tmp$3 = (_tmp$4 >>> 0 < t.length ? t.charCodeAt(_tmp$4) : $oob()) === 58;
  } else {
    _tmp$3 = false;
  }
  if (_tmp$3) {
    end = end - 1 | 0;
  }
  if ((end - start | 0) < 2) {
    return false;
  }
  const _bind$3 = start;
  const _bind$4 = end;
  let _tmp$4 = _bind$3;
  while (true) {
    const i = _tmp$4;
    if (i < _bind$4) {
      if ((i >>> 0 < t.length ? t.charCodeAt(i) : $oob()) !== 45) {
        return false;
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt9lib__core18is__separator__row(cells) {
  if (cells.len === 0) {
    return false;
  }
  const _bind$3 = cells.len;
  const _bind$4 = cells.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const cell = _bind$4[_];
      if (!_M0FP37xmatrix8web__mbt9lib__core19is__separator__cell(cell)) {
        return false;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt9lib__core23trim__non__empty__lines(raw) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core18split__lines__crlf(raw);
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const line = _bind$5[_];
      const t = _M0FP37xmatrix8web__mbt9lib__core9trim__str(line);
      if (t.length > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(out, t);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8web__mbt9lib__core21parse__compare__block(raw) {
  const lines = _M0FP37xmatrix8web__mbt9lib__core23trim__non__empty__lines(raw);
  let title = undefined;
  const table_lines = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = lines.len;
  const _bind$4 = lines.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const line = _bind$4[_];
      _L: {
        if (table_lines.len === 0) {
          const _bind$5 = title;
          if (_bind$5 === undefined) {
            const _bind$6 = _M0FP37xmatrix8web__mbt9lib__core29extract__colon__header__value(line, "title");
            if (_bind$6 === undefined) {
            } else {
              const _Some = _bind$6;
              const _v = _Some;
              title = _v.length > 0 ? _v : undefined;
              break _L;
            }
          }
        }
        if (_M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(line, 124, 0) >= 0) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(table_lines, line);
        }
        break _L;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (table_lines.len < 2) {
    return undefined;
  }
  if (0 >= table_lines.len) {
    $panic();
  }
  const raw_headers = _M0FP37xmatrix8web__mbt9lib__core17split__table__row(table_lines.buf[0]);
  const col_count = raw_headers.len < 12 ? raw_headers.len : 12;
  if (col_count < 2) {
    return undefined;
  }
  const headers = new _M0TPB5ArrayGsE([], 0);
  let any_non_empty = false;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < col_count) {
      if (i < 0 || i >= raw_headers.len) {
        $panic();
      }
      const h = raw_headers.buf[i];
      if (h.length > 0) {
        any_non_empty = true;
      }
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(headers, h);
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!any_non_empty) {
    return undefined;
  }
  if (1 >= table_lines.len) {
    $panic();
  }
  const second = _M0FP37xmatrix8web__mbt9lib__core17split__table__row(table_lines.buf[1]);
  const start_idx = _M0FP37xmatrix8web__mbt9lib__core18is__separator__row(second) ? 2 : 1;
  const rows = new _M0TPB5ArrayGAsE([], 0);
  const _bind$5 = table_lines.len;
  let _tmp$4 = start_idx;
  while (true) {
    const i = _tmp$4;
    if (i < _bind$5) {
      _L: {
        if (rows.len >= 100) {
          break;
        }
        if (i < 0 || i >= table_lines.len) {
          $panic();
        }
        const raw_cells = _M0FP37xmatrix8web__mbt9lib__core17split__table__row(table_lines.buf[i]);
        const take_len = raw_cells.len < col_count ? raw_cells.len : col_count;
        const cells = new _M0TPB5ArrayGsE([], 0);
        let _tmp$5 = 0;
        while (true) {
          const k = _tmp$5;
          if (k < take_len) {
            if (k < 0 || k >= raw_cells.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(cells, raw_cells.buf[k]);
            _tmp$5 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (cells.len === 0 || _M0FP37xmatrix8web__mbt9lib__core18is__separator__row(cells)) {
          break _L;
        }
        while (true) {
          if (cells.len < col_count) {
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(cells, "");
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(rows, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGsE(cells.buf, 0, cells.len)));
        break _L;
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (rows.len === 0) {
    return undefined;
  }
  return new _M0TP37xmatrix8web__mbt9lib__core19MbtCompareBlockData(title, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGsE(headers.buf, 0, headers.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGAsE(rows.buf, 0, rows.len)));
}
function _M0FP37xmatrix8web__mbt9lib__core27strip__list__bullet__prefix(line) {
  const len = line.length;
  if (len < 3) {
    return undefined;
  }
  const first = 0 >>> 0 < line.length ? line.charCodeAt(0) : $oob();
  let i = 0;
  if (first === 45 || first === 42) {
    i = 1;
  } else {
    if (first >= 48 && first <= 57) {
      while (true) {
        let _tmp$2;
        if (i < len) {
          const _tmp$3 = i;
          const _p = _tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob();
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
      let _tmp$2;
      if (i >= len) {
        _tmp$2 = true;
      } else {
        const _tmp$3 = i;
        _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) !== 46;
      }
      if (_tmp$2) {
        return undefined;
      }
      i = i + 1 | 0;
    } else {
      return undefined;
    }
  }
  const ws_start = i;
  while (true) {
    let _tmp$2;
    if (i < len) {
      const _tmp$3 = i;
      _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob());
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
  if (i === ws_start || i >= len) {
    return undefined;
  }
  return line.substring(i, len);
}
function _M0FP37xmatrix8web__mbt9lib__core23parse__checklist__block(raw) {
  const lines = _M0FP37xmatrix8web__mbt9lib__core23trim__non__empty__lines(raw);
  let title = undefined;
  const items = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE([], 0);
  const _bind$3 = lines.len;
  const _bind$4 = lines.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const line = _bind$4[_];
      _L: {
        if (items.len === 0) {
          const _bind$5 = title;
          if (_bind$5 === undefined) {
            const _bind$6 = _M0FP37xmatrix8web__mbt9lib__core29extract__colon__header__value(line, "title");
            if (_bind$6 === undefined) {
            } else {
              const _Some = _bind$6;
              const _v = _Some;
              title = _v.length > 0 ? _v : undefined;
              break _L;
            }
          }
        }
        if (items.len >= 50) {
          break _L;
        }
        const _bind$5 = _M0FP37xmatrix8web__mbt9lib__core27strip__list__bullet__prefix(line);
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _rest = _Some;
          if (_rest.length >= 4 && ((0 >>> 0 < _rest.length ? _rest.charCodeAt(0) : $oob()) === 91 && ((2 >>> 0 < _rest.length ? _rest.charCodeAt(2) : $oob()) === 93 && _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(3 >>> 0 < _rest.length ? _rest.charCodeAt(3) : $oob())))) {
            const mark = 1 >>> 0 < _rest.length ? _rest.charCodeAt(1) : $oob();
            if (mark === 32 || (mark === 120 || mark === 88)) {
              let text_start = 3;
              while (true) {
                let _tmp$3;
                if (text_start < _rest.length) {
                  const _tmp$4 = text_start;
                  _tmp$3 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$4 >>> 0 < _rest.length ? _rest.charCodeAt(_tmp$4) : $oob());
                } else {
                  _tmp$3 = false;
                }
                if (_tmp$3) {
                  text_start = text_start + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              if (text_start < _rest.length) {
                const text = _M0FP37xmatrix8web__mbt9lib__core9trim__str(_rest.substring(text_start, _rest.length));
                if (text.length > 0) {
                  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(items, new _M0TP37xmatrix8web__mbt9lib__core20MbtChecklistItemData(text, mark === 120 || mark === 88));
                }
              }
            }
          }
        }
        break _L;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (items.len === 0) {
    return undefined;
  }
  return new _M0TP37xmatrix8web__mbt9lib__core21MbtChecklistBlockData(title, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(items.buf, 0, items.len)));
}
function _M0FP37xmatrix8web__mbt9lib__core17tokenize__formula(expr) {
  const tokens = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core9CalcTokenE([], 0);
  const len = expr.length;
  let i = 0;
  while (true) {
    if (i < len) {
      if (tokens.len >= 128) {
        return undefined;
      }
      const _tmp$2 = i;
      const ch = _tmp$2 >>> 0 < expr.length ? expr.charCodeAt(_tmp$2) : $oob();
      if (_M0FP37xmatrix8web__mbt9lib__core12is__ws__code(ch)) {
        i = i + 1 | 0;
        continue;
      }
      if (ch === 43) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(tokens, _M0DTP37xmatrix8web__mbt9lib__core9CalcToken4Plus__);
        i = i + 1 | 0;
        continue;
      }
      if (ch === 45) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(tokens, _M0DTP37xmatrix8web__mbt9lib__core9CalcToken5Minus__);
        i = i + 1 | 0;
        continue;
      }
      if (ch === 42) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(tokens, _M0DTP37xmatrix8web__mbt9lib__core9CalcToken3Mul__);
        i = i + 1 | 0;
        continue;
      }
      if (ch === 47) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(tokens, _M0DTP37xmatrix8web__mbt9lib__core9CalcToken3Div__);
        i = i + 1 | 0;
        continue;
      }
      if (ch === 40) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(tokens, _M0DTP37xmatrix8web__mbt9lib__core9CalcToken6LParen__);
        i = i + 1 | 0;
        continue;
      }
      if (ch === 41) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(tokens, _M0DTP37xmatrix8web__mbt9lib__core9CalcToken6RParen__);
        i = i + 1 | 0;
        continue;
      }
      if (ch >= 48 && ch <= 57 || ch === 46) {
        let end = i;
        while (true) {
          let _tmp$3;
          if (end < len) {
            let _tmp$4;
            const _tmp$5 = end;
            const _p = _tmp$5 >>> 0 < expr.length ? expr.charCodeAt(_tmp$5) : $oob();
            if (_p >= 48 && _p <= 57) {
              _tmp$4 = true;
            } else {
              const _tmp$6 = end;
              _tmp$4 = (_tmp$6 >>> 0 < expr.length ? expr.charCodeAt(_tmp$6) : $oob()) === 46;
            }
            _tmp$3 = _tmp$4;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            end = end + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core22parse__decimal__strict(expr.substring(i, end));
        const _ok = _bind$3._0;
        const _num = _bind$3._1;
        if (!_ok) {
          return undefined;
        }
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(tokens, new _M0DTP37xmatrix8web__mbt9lib__core9CalcToken3Num(_num));
        i = end;
        continue;
      }
      if (_M0FP37xmatrix8web__mbt9lib__core16is__ident__start(ch)) {
        let end = i;
        while (true) {
          let _tmp$3;
          if (end < len) {
            const _tmp$4 = end;
            _tmp$3 = _M0FP37xmatrix8web__mbt9lib__core15is__ident__char(_tmp$4 >>> 0 < expr.length ? expr.charCodeAt(_tmp$4) : $oob());
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            end = end + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(tokens, new _M0DTP37xmatrix8web__mbt9lib__core9CalcToken5Ident(expr.substring(i, end)));
        i = end;
        continue;
      }
      return undefined;
    } else {
      break;
    }
  }
  return tokens.len > 0 ? tokens : undefined;
}
function _M0FP37xmatrix8web__mbt9lib__core17parse__calc__expr(p) {
  const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core17parse__calc__term(p);
  let left;
  if (_bind$3.$tag === 1) {
    const _Some = _bind$3;
    left = _Some._0;
  } else {
    return _M0DTPC16option6OptionGdE4None__;
  }
  _L: while (true) {
    if (p.pos < p.tokens.len) {
      const _bind$4 = p.tokens;
      const _bind$5 = p.pos;
      if (_bind$5 < 0 || _bind$5 >= _bind$4.len) {
        $panic();
      }
      const _bind$6 = _bind$4.buf[_bind$5];
      switch (_bind$6.$tag) {
        case 2: {
          p.pos = p.pos + 1 | 0;
          const _bind$7 = _M0FP37xmatrix8web__mbt9lib__core17parse__calc__term(p);
          if (_bind$7.$tag === 1) {
            const _Some = _bind$7;
            const _right = _Some._0;
            left = left + _right;
            if (!_M0FP37xmatrix8web__mbt9lib__core18is__finite__double(left)) {
              return _M0DTPC16option6OptionGdE4None__;
            }
          } else {
            return _M0DTPC16option6OptionGdE4None__;
          }
          break;
        }
        case 3: {
          p.pos = p.pos + 1 | 0;
          const _bind$8 = _M0FP37xmatrix8web__mbt9lib__core17parse__calc__term(p);
          if (_bind$8.$tag === 1) {
            const _Some = _bind$8;
            const _right = _Some._0;
            left = left - _right;
            if (!_M0FP37xmatrix8web__mbt9lib__core18is__finite__double(left)) {
              return _M0DTPC16option6OptionGdE4None__;
            }
          } else {
            return _M0DTPC16option6OptionGdE4None__;
          }
          break;
        }
        default: {
          break _L;
        }
      }
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPC16option6OptionGdE4Some(left);
}
function _M0FP37xmatrix8web__mbt9lib__core17parse__calc__term(p) {
  const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core18parse__calc__unary(p);
  let left;
  if (_bind$3.$tag === 1) {
    const _Some = _bind$3;
    left = _Some._0;
  } else {
    return _M0DTPC16option6OptionGdE4None__;
  }
  _L: while (true) {
    if (p.pos < p.tokens.len) {
      const _bind$4 = p.tokens;
      const _bind$5 = p.pos;
      if (_bind$5 < 0 || _bind$5 >= _bind$4.len) {
        $panic();
      }
      const _bind$6 = _bind$4.buf[_bind$5];
      switch (_bind$6.$tag) {
        case 4: {
          p.pos = p.pos + 1 | 0;
          const _bind$7 = _M0FP37xmatrix8web__mbt9lib__core18parse__calc__unary(p);
          if (_bind$7.$tag === 1) {
            const _Some = _bind$7;
            const _right = _Some._0;
            left = left * _right;
            if (!_M0FP37xmatrix8web__mbt9lib__core18is__finite__double(left)) {
              return _M0DTPC16option6OptionGdE4None__;
            }
          } else {
            return _M0DTPC16option6OptionGdE4None__;
          }
          break;
        }
        case 5: {
          p.pos = p.pos + 1 | 0;
          const _bind$8 = _M0FP37xmatrix8web__mbt9lib__core18parse__calc__unary(p);
          if (_bind$8.$tag === 1) {
            const _Some = _bind$8;
            const _right = _Some._0;
            if (_right === 0) {
              return _M0DTPC16option6OptionGdE4None__;
            }
            left = left / _right;
            if (!_M0FP37xmatrix8web__mbt9lib__core18is__finite__double(left)) {
              return _M0DTPC16option6OptionGdE4None__;
            }
          } else {
            return _M0DTPC16option6OptionGdE4None__;
          }
          break;
        }
        default: {
          break _L;
        }
      }
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPC16option6OptionGdE4Some(left);
}
function _M0FP37xmatrix8web__mbt9lib__core18parse__calc__unary(p) {
  _L: while (true) {
    if (p.pos < p.tokens.len) {
      const _bind$3 = p.tokens;
      const _bind$4 = p.pos;
      if (_bind$4 < 0 || _bind$4 >= _bind$3.len) {
        $panic();
      }
      const _bind$5 = _bind$3.buf[_bind$4];
      switch (_bind$5.$tag) {
        case 2: {
          p.pos = p.pos + 1 | 0;
          continue _L;
        }
        case 3: {
          p.pos = p.pos + 1 | 0;
          const _bind$6 = _M0FP37xmatrix8web__mbt9lib__core18parse__calc__unary(p);
          let _tmp$2;
          if (_bind$6.$tag === 1) {
            const _Some = _bind$6;
            const _inner = _Some._0;
            _tmp$2 = new _M0DTPC16option6OptionGdE4Some(-_inner);
          } else {
            _tmp$2 = _M0DTPC16option6OptionGdE4None__;
          }
          return _tmp$2;
        }
      }
    }
    return _M0FP37xmatrix8web__mbt9lib__core20parse__calc__primary(p);
  }
}
function _M0FP37xmatrix8web__mbt9lib__core20parse__calc__primary(p) {
  if (p.pos >= p.tokens.len) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  const _bind$3 = p.tokens;
  const _bind$4 = p.pos;
  if (_bind$4 < 0 || _bind$4 >= _bind$3.len) {
    $panic();
  }
  const _bind$5 = _bind$3.buf[_bind$4];
  switch (_bind$5.$tag) {
    case 0: {
      const _Num = _bind$5;
      const _v = _Num._0;
      p.pos = p.pos + 1 | 0;
      return new _M0DTPC16option6OptionGdE4Some(_v);
    }
    case 1: {
      const _Ident = _bind$5;
      const _name = _Ident._0;
      p.pos = p.pos + 1 | 0;
      _L: {
        const _bind$6 = _M0MPB3Map3getGsdE(p.vars, _name);
        if (_bind$6.$tag === 1) {
          const _Some = _bind$6;
          const _v$2 = _Some._0;
          if (_M0FP37xmatrix8web__mbt9lib__core18is__finite__double(_v$2)) {
            return new _M0DTPC16option6OptionGdE4Some(_v$2);
          } else {
            break _L;
          }
        } else {
          break _L;
        }
      }
      return _M0DTPC16option6OptionGdE4None__;
    }
    case 6: {
      p.pos = p.pos + 1 | 0;
      const _bind$6 = _M0FP37xmatrix8web__mbt9lib__core17parse__calc__expr(p);
      let inner;
      if (_bind$6.$tag === 1) {
        const _Some = _bind$6;
        inner = _Some._0;
      } else {
        return _M0DTPC16option6OptionGdE4None__;
      }
      if (p.pos >= p.tokens.len) {
        return _M0DTPC16option6OptionGdE4None__;
      }
      const _bind$7 = p.tokens;
      const _bind$8 = p.pos;
      if (_bind$8 < 0 || _bind$8 >= _bind$7.len) {
        $panic();
      }
      const _bind$9 = _bind$7.buf[_bind$8];
      if (_bind$9.$tag === 7) {
        p.pos = p.pos + 1 | 0;
        return new _M0DTPC16option6OptionGdE4Some(inner);
      } else {
        return _M0DTPC16option6OptionGdE4None__;
      }
    }
    default: {
      return _M0DTPC16option6OptionGdE4None__;
    }
  }
}
function _M0FP37xmatrix8web__mbt9lib__core24eval__calc__formula__map(expr, vars) {
  const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core17tokenize__formula(expr);
  let tokens;
  if (_bind$3 === undefined) {
    return _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind$3;
    tokens = _Some;
  }
  const p = new _M0TP37xmatrix8web__mbt9lib__core10CalcParser(tokens, vars, 0);
  _L: {
    const _bind$4 = _M0FP37xmatrix8web__mbt9lib__core17parse__calc__expr(p);
    if (_bind$4.$tag === 1) {
      const _Some = _bind$4;
      const _res = _Some._0;
      if (p.pos === tokens.len && _M0FP37xmatrix8web__mbt9lib__core18is__finite__double(_res)) {
        return new _M0DTPC16option6OptionGdE4Some(_res);
      } else {
        break _L;
      }
    } else {
      break _L;
    }
  }
  return _M0DTPC16option6OptionGdE4None__;
}
function _M0FP37xmatrix8web__mbt9lib__core23evaluate__calc__formula(expr, vars) {
  const _bind$3 = [];
  const map = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind$3, 0, 0), undefined);
  const _bind$4 = vars.length;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const v = vars[_];
      if (_M0FP37xmatrix8web__mbt9lib__core18is__finite__double(v.value)) {
        _M0MPB3Map3setGsdE(map, v.name, v.value);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$5 = _M0FP37xmatrix8web__mbt9lib__core24eval__calc__formula__map(expr, map);
  if (_bind$5.$tag === 1) {
    const _Some = _bind$5;
    const _value = _Some._0;
    return new _M0TP37xmatrix8web__mbt9lib__core17MbtCalcEvalResult(true, _value);
  } else {
    return _M0FP37xmatrix8web__mbt9lib__core23evaluate__calc__formulaN6recordS4135;
  }
}
function _M0FP37xmatrix8web__mbt9lib__core20scan__signed__number(s, start, allow_neg) {
  const len = s.length;
  let i = start;
  let _tmp$2;
  if (allow_neg) {
    let _tmp$3;
    if (i < len) {
      const _tmp$4 = i;
      _tmp$3 = (_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) === 45;
    } else {
      _tmp$3 = false;
    }
    _tmp$2 = _tmp$3;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    i = i + 1 | 0;
  }
  const digits_start = i;
  while (true) {
    let _tmp$3;
    if (i < len) {
      const _tmp$4 = i;
      const _p = _tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob();
      _tmp$3 = _p >= 48 && _p <= 57;
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (i === digits_start) {
    return { _0: false, _1: 0, _2: start };
  }
  let _tmp$3;
  if ((i + 1 | 0) < len) {
    let _tmp$4;
    const _tmp$5 = i;
    if ((_tmp$5 >>> 0 < s.length ? s.charCodeAt(_tmp$5) : $oob()) === 46) {
      const _tmp$6 = i + 1 | 0;
      const _p = _tmp$6 >>> 0 < s.length ? s.charCodeAt(_tmp$6) : $oob();
      _tmp$4 = _p >= 48 && _p <= 57;
    } else {
      _tmp$4 = false;
    }
    _tmp$3 = _tmp$4;
  } else {
    _tmp$3 = false;
  }
  if (_tmp$3) {
    i = i + 1 | 0;
    while (true) {
      let _tmp$4;
      if (i < len) {
        const _tmp$5 = i;
        const _p = _tmp$5 >>> 0 < s.length ? s.charCodeAt(_tmp$5) : $oob();
        _tmp$4 = _p >= 48 && _p <= 57;
      } else {
        _tmp$4 = false;
      }
      if (_tmp$4) {
        i = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core22parse__decimal__strict(s.substring(start, i));
  const _ok = _bind$3._0;
  const _val = _bind$3._1;
  return { _0: _ok, _1: _val, _2: i };
}
function _M0FP37xmatrix8web__mbt9lib__core24parse__calc__input__line(line) {
  if (!_M0FP37xmatrix8web__mbt9lib__core16starts__with__ci(line, "input")) {
    return undefined;
  }
  const len = line.length;
  let i = 5;
  const ws_start = i;
  while (true) {
    let _tmp$2;
    if (i < len) {
      const _tmp$3 = i;
      _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob());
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
  if (i === ws_start) {
    _tmp$2 = true;
  } else {
    let _tmp$3;
    if (i >= len) {
      _tmp$3 = true;
    } else {
      const _tmp$4 = i;
      _tmp$3 = !_M0FP37xmatrix8web__mbt9lib__core16is__ident__start(_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob());
    }
    _tmp$2 = _tmp$3;
  }
  if (_tmp$2) {
    return undefined;
  }
  const name_start = i;
  while (true) {
    let _tmp$3;
    if (i < len) {
      const _tmp$4 = i;
      _tmp$3 = _M0FP37xmatrix8web__mbt9lib__core15is__ident__char(_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob());
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const name = line.substring(name_start, i);
  while (true) {
    let _tmp$3;
    if (i < len) {
      const _tmp$4 = i;
      _tmp$3 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob());
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3;
  if (i >= len) {
    _tmp$3 = true;
  } else {
    const _tmp$4 = i;
    _tmp$3 = (_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob()) !== 58;
  }
  if (_tmp$3) {
    return undefined;
  }
  i = i + 1 | 0;
  while (true) {
    let _tmp$4;
    if (i < len) {
      const _tmp$5 = i;
      _tmp$4 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$5 >>> 0 < line.length ? line.charCodeAt(_tmp$5) : $oob());
    } else {
      _tmp$4 = false;
    }
    if (_tmp$4) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const eq_idx = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(line, 61, i);
  if (eq_idx <= i) {
    return undefined;
  }
  const label = _M0FP37xmatrix8web__mbt9lib__core9trim__str(line.substring(i, eq_idx));
  if (label.length === 0) {
    return undefined;
  }
  i = eq_idx + 1 | 0;
  while (true) {
    let _tmp$4;
    if (i < len) {
      const _tmp$5 = i;
      _tmp$4 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$5 >>> 0 < line.length ? line.charCodeAt(_tmp$5) : $oob());
    } else {
      _tmp$4 = false;
    }
    if (_tmp$4) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core20scan__signed__number(line, i, true);
  const _ok_def = _bind$3._0;
  const _def_val = _bind$3._1;
  const _next_i = _bind$3._2;
  if (!_ok_def) {
    return undefined;
  }
  i = _next_i;
  while (true) {
    let _tmp$4;
    if (i < len) {
      const _tmp$5 = i;
      _tmp$4 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$5 >>> 0 < line.length ? line.charCodeAt(_tmp$5) : $oob());
    } else {
      _tmp$4 = false;
    }
    if (_tmp$4) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let min_val = 0 < _def_val ? 0 : _def_val;
  let max_val = 100 > _def_val * 4 ? 100 : _def_val * 4;
  const is_int_def = _M0MPC16double6Double5floor(_def_val) === _def_val;
  let step_val = is_int_def ? 1 : 0.1;
  if (i < len) {
    const _tmp$4 = i;
    if ((_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob()) !== 40) {
      return undefined;
    }
    i = i + 1 | 0;
    while (true) {
      let _tmp$5;
      if (i < len) {
        const _tmp$6 = i;
        _tmp$5 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$6 >>> 0 < line.length ? line.charCodeAt(_tmp$6) : $oob());
      } else {
        _tmp$5 = false;
      }
      if (_tmp$5) {
        i = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$4 = _M0FP37xmatrix8web__mbt9lib__core20scan__signed__number(line, i, true);
    const _ok_min = _bind$4._0;
    const _parsed_min = _bind$4._1;
    const _after_min = _bind$4._2;
    if (!_ok_min) {
      return undefined;
    }
    min_val = _parsed_min;
    i = _after_min;
    while (true) {
      let _tmp$5;
      if (i < len) {
        const _tmp$6 = i;
        _tmp$5 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$6 >>> 0 < line.length ? line.charCodeAt(_tmp$6) : $oob());
      } else {
        _tmp$5 = false;
      }
      if (_tmp$5) {
        i = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$5;
    if ((i + 2 | 0) > len) {
      _tmp$5 = true;
    } else {
      let _tmp$6;
      const _tmp$7 = i;
      if ((_tmp$7 >>> 0 < line.length ? line.charCodeAt(_tmp$7) : $oob()) !== 46) {
        _tmp$6 = true;
      } else {
        const _tmp$8 = i + 1 | 0;
        _tmp$6 = (_tmp$8 >>> 0 < line.length ? line.charCodeAt(_tmp$8) : $oob()) !== 46;
      }
      _tmp$5 = _tmp$6;
    }
    if (_tmp$5) {
      return undefined;
    }
    i = i + 2 | 0;
    while (true) {
      let _tmp$6;
      if (i < len) {
        const _tmp$7 = i;
        _tmp$6 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$7 >>> 0 < line.length ? line.charCodeAt(_tmp$7) : $oob());
      } else {
        _tmp$6 = false;
      }
      if (_tmp$6) {
        i = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$5 = _M0FP37xmatrix8web__mbt9lib__core20scan__signed__number(line, i, true);
    const _ok_max = _bind$5._0;
    const _parsed_max = _bind$5._1;
    const _after_max = _bind$5._2;
    if (!_ok_max) {
      return undefined;
    }
    max_val = _parsed_max;
    i = _after_max;
    while (true) {
      let _tmp$6;
      if (i < len) {
        const _tmp$7 = i;
        _tmp$6 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$7 >>> 0 < line.length ? line.charCodeAt(_tmp$7) : $oob());
      } else {
        _tmp$6 = false;
      }
      if (_tmp$6) {
        i = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$6;
    if (i < len) {
      const _tmp$7 = i;
      _tmp$6 = (_tmp$7 >>> 0 < line.length ? line.charCodeAt(_tmp$7) : $oob()) === 44;
    } else {
      _tmp$6 = false;
    }
    if (_tmp$6) {
      i = i + 1 | 0;
      while (true) {
        let _tmp$7;
        if (i < len) {
          const _tmp$8 = i;
          _tmp$7 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$8 >>> 0 < line.length ? line.charCodeAt(_tmp$8) : $oob());
        } else {
          _tmp$7 = false;
        }
        if (_tmp$7) {
          i = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (!_M0FP37xmatrix8web__mbt9lib__core16starts__with__ci(line.substring(i, len), "step")) {
        return undefined;
      }
      i = i + 4 | 0;
      const sws = i;
      while (true) {
        let _tmp$7;
        if (i < len) {
          const _tmp$8 = i;
          _tmp$7 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$8 >>> 0 < line.length ? line.charCodeAt(_tmp$8) : $oob());
        } else {
          _tmp$7 = false;
        }
        if (_tmp$7) {
          i = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (i === sws) {
        return undefined;
      }
      const _bind$6 = _M0FP37xmatrix8web__mbt9lib__core20scan__signed__number(line, i, false);
      const _ok_step = _bind$6._0;
      const _parsed_step = _bind$6._1;
      const _after_step = _bind$6._2;
      if (!_ok_step) {
        return undefined;
      }
      step_val = _parsed_step;
      i = _after_step;
      while (true) {
        let _tmp$7;
        if (i < len) {
          const _tmp$8 = i;
          _tmp$7 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$8 >>> 0 < line.length ? line.charCodeAt(_tmp$8) : $oob());
        } else {
          _tmp$7 = false;
        }
        if (_tmp$7) {
          i = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
    let _tmp$7;
    if (i >= len) {
      _tmp$7 = true;
    } else {
      let _tmp$8;
      const _tmp$9 = i;
      if ((_tmp$9 >>> 0 < line.length ? line.charCodeAt(_tmp$9) : $oob()) !== 41) {
        _tmp$8 = true;
      } else {
        _tmp$8 = (i + 1 | 0) !== len;
      }
      _tmp$7 = _tmp$8;
    }
    if (_tmp$7) {
      return undefined;
    }
  }
  if (!(max_val > min_val && step_val > 0)) {
    return undefined;
  }
  const clamped_def = _def_val < min_val ? min_val : _def_val > max_val ? max_val : _def_val;
  return new _M0TP37xmatrix8web__mbt9lib__core15MbtCalcInputDef(name, label, clamped_def, min_val, max_val, step_val);
}
function _M0FP37xmatrix8web__mbt9lib__core25parse__calc__output__line(line) {
  if (!_M0FP37xmatrix8web__mbt9lib__core16starts__with__ci(line, "output")) {
    return undefined;
  }
  const len = line.length;
  let i = 6;
  const ws_start = i;
  while (true) {
    let _tmp$2;
    if (i < len) {
      const _tmp$3 = i;
      _tmp$2 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob());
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
  if (i === ws_start) {
    _tmp$2 = true;
  } else {
    let _tmp$3;
    if (i >= len) {
      _tmp$3 = true;
    } else {
      const _tmp$4 = i;
      _tmp$3 = !_M0FP37xmatrix8web__mbt9lib__core16is__ident__start(_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob());
    }
    _tmp$2 = _tmp$3;
  }
  if (_tmp$2) {
    return undefined;
  }
  const name_start = i;
  while (true) {
    let _tmp$3;
    if (i < len) {
      const _tmp$4 = i;
      _tmp$3 = _M0FP37xmatrix8web__mbt9lib__core15is__ident__char(_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob());
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const name = line.substring(name_start, i);
  while (true) {
    let _tmp$3;
    if (i < len) {
      const _tmp$4 = i;
      _tmp$3 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob());
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3;
  if (i >= len) {
    _tmp$3 = true;
  } else {
    const _tmp$4 = i;
    _tmp$3 = (_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob()) !== 58;
  }
  if (_tmp$3) {
    return undefined;
  }
  i = i + 1 | 0;
  while (true) {
    let _tmp$4;
    if (i < len) {
      const _tmp$5 = i;
      _tmp$4 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$5 >>> 0 < line.length ? line.charCodeAt(_tmp$5) : $oob());
    } else {
      _tmp$4 = false;
    }
    if (_tmp$4) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const eq_idx = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(line, 61, i);
  if (eq_idx <= i) {
    return undefined;
  }
  const label = _M0FP37xmatrix8web__mbt9lib__core9trim__str(line.substring(i, eq_idx));
  if (label.length === 0) {
    return undefined;
  }
  const rhs = _M0FP37xmatrix8web__mbt9lib__core9trim__str(line.substring(eq_idx + 1 | 0, len));
  if (rhs.length === 0) {
    return undefined;
  }
  let expr = rhs;
  let unit = undefined;
  if (_M0FP37xmatrix8web__mbt9lib__core15ends__with__str(rhs, ")")) {
    const open_idx = _M0FP37xmatrix8web__mbt9lib__core21last__index__of__char(rhs, 40);
    if (open_idx > 1) {
      const inner_len = (rhs.length - 1 | 0) - (open_idx + 1 | 0) | 0;
      let _tmp$4;
      if (inner_len >= 1) {
        let _tmp$5;
        if (inner_len <= 24) {
          const _tmp$6 = open_idx - 1 | 0;
          _tmp$5 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$6 >>> 0 < rhs.length ? rhs.charCodeAt(_tmp$6) : $oob());
        } else {
          _tmp$5 = false;
        }
        _tmp$4 = _tmp$5;
      } else {
        _tmp$4 = false;
      }
      if (_tmp$4) {
        let has_paren = false;
        const _bind$3 = open_idx + 1 | 0;
        const _bind$4 = rhs.length - 1 | 0;
        let _tmp$5 = _bind$3;
        while (true) {
          const k = _tmp$5;
          if (k < _bind$4) {
            const c = k >>> 0 < rhs.length ? rhs.charCodeAt(k) : $oob();
            if (c === 40 || c === 41) {
              has_paren = true;
              break;
            }
            _tmp$5 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (!has_paren) {
          const candidate_expr = _M0FP37xmatrix8web__mbt9lib__core9trim__str(rhs.substring(0, open_idx));
          if (candidate_expr.length > 0) {
            expr = candidate_expr;
            const raw_unit = _M0FP37xmatrix8web__mbt9lib__core9trim__str(rhs.substring(open_idx + 1 | 0, rhs.length - 1 | 0));
            unit = raw_unit.length > 0 ? raw_unit : undefined;
          }
        }
      }
    }
  }
  return new _M0TP37xmatrix8web__mbt9lib__core16MbtCalcOutputDef(name, label, expr, unit);
}
function _M0FP37xmatrix8web__mbt9lib__core18parse__calc__block(raw) {
  const lines = _M0FP37xmatrix8web__mbt9lib__core23trim__non__empty__lines(raw);
  let title = undefined;
  const inputs = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core15MbtCalcInputDefE([], 0);
  const outputs = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core16MbtCalcOutputDefE([], 0);
  const _bind$3 = lines.len;
  const _bind$4 = lines.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const line = _bind$4[_];
      _L: {
        const _bind$5 = title;
        if (_bind$5 === undefined) {
          if (inputs.len === 0) {
            if (outputs.len === 0) {
              const _bind$6 = _M0FP37xmatrix8web__mbt9lib__core29extract__colon__header__value(line, "title");
              if (_bind$6 === undefined) {
              } else {
                const _Some = _bind$6;
                const _v = _Some;
                title = _v.length > 0 ? _v : undefined;
                break _L;
              }
            }
          }
        }
        if (inputs.len < 12) {
          const _bind$6 = _M0FP37xmatrix8web__mbt9lib__core24parse__calc__input__line(line);
          if (_bind$6 === undefined) {
          } else {
            const _Some = _bind$6;
            const _inp = _Some;
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(inputs, _inp);
            break _L;
          }
        }
        if (outputs.len < 8) {
          const _bind$6 = _M0FP37xmatrix8web__mbt9lib__core25parse__calc__output__line(line);
          if (_bind$6 === undefined) {
          } else {
            const _Some = _bind$6;
            const _out = _Some;
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(outputs, _out);
          }
        }
        break _L;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (inputs.len === 0 || outputs.len === 0) {
    return undefined;
  }
  const _bind$5 = [];
  const defaults = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind$5, 0, 0), undefined);
  const _bind$6 = inputs.len;
  const _bind$7 = inputs.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$6) {
      const inp = _bind$7[_];
      _M0MPB3Map3setGsdE(defaults, inp.name, inp.defaultValue);
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const valid_outputs = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core16MbtCalcOutputDefE([], 0);
  const _bind$8 = outputs.len;
  const _bind$9 = outputs.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$8) {
      const out = _bind$9[_];
      const _bind$10 = _M0FP37xmatrix8web__mbt9lib__core24eval__calc__formula__map(out.expr, defaults);
      if (_bind$10.$tag === 1) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(valid_outputs, out);
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (valid_outputs.len === 0) {
    return undefined;
  }
  return new _M0TP37xmatrix8web__mbt9lib__core16MbtCalcBlockData(title, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core15MbtCalcInputDefE(inputs.buf, 0, inputs.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core16MbtCalcOutputDefE(valid_outputs.buf, 0, valid_outputs.len)));
}
function _M0FP37xmatrix8web__mbt9lib__core16stable__poll__id(question) {
  let hash = -2128831035;
  const len = question.length;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      hash = hash ^ (i >>> 0 < question.length ? question.charCodeAt(i) : $oob());
      hash = Math.imul(hash, 16777619) | 0;
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return `poll-${_M0FP37xmatrix8web__mbt9lib__core15u32__to__base36(hash)}`;
}
function _M0FP37xmatrix8web__mbt9lib__core18parse__poll__block(raw) {
  const lines = _M0FP37xmatrix8web__mbt9lib__core23trim__non__empty__lines(raw);
  let id = "";
  let question = "";
  const options = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = lines.len;
  const _bind$4 = lines.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const line = _bind$4[_];
      _L: {
        if (id.length === 0) {
          const _bind$5 = _M0FP37xmatrix8web__mbt9lib__core29extract__colon__header__value(line, "id");
          if (_bind$5 === undefined) {
          } else {
            const _Some = _bind$5;
            const _v = _Some;
            const lower = _M0FP37xmatrix8web__mbt9lib__core16to__lower__ascii(_v);
            const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            let kept = 0;
            const _bind$6 = lower.length;
            let _tmp$3 = 0;
            while (true) {
              const i = _tmp$3;
              if (i < _bind$6) {
                if (kept >= 48) {
                  break;
                }
                const c = i >>> 0 < lower.length ? lower.charCodeAt(i) : $oob();
                if (c >= 97 && c <= 122 || (c >= 48 && c <= 57 || (c === 95 || c === 45))) {
                  _M0IPB13StringBuilderPB6Logger11write__char(buf, c);
                  kept = kept + 1 | 0;
                }
                _tmp$3 = i + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            id = buf.val;
            break _L;
          }
        }
        if (question.length === 0) {
          const _bind$5 = _M0FP37xmatrix8web__mbt9lib__core29extract__colon__header__value(line, "question");
          if (_bind$5 === undefined) {
          } else {
            const _Some = _bind$5;
            const _v = _Some;
            question = _v;
            break _L;
          }
        }
        if (options.len < 8) {
          const _bind$5 = _M0FP37xmatrix8web__mbt9lib__core27strip__list__bullet__prefix(line);
          if (_bind$5 === undefined) {
          } else {
            const _Some = _bind$5;
            const _rest = _Some;
            const trimmed = _M0FP37xmatrix8web__mbt9lib__core9trim__str(_rest);
            const clipped = trimmed.length > 120 ? trimmed.substring(0, 120) : trimmed;
            if (clipped.length > 0) {
              _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(options, clipped);
            }
          }
        }
        break _L;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (question.length === 0 || options.len < 2) {
    return undefined;
  }
  return new _M0TP37xmatrix8web__mbt9lib__core16MbtPollBlockData(id.length > 0 ? id : _M0FP37xmatrix8web__mbt9lib__core16stable__poll__id(question), question, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGsE(options.buf, 0, options.len)));
}
function _M0FP37xmatrix8web__mbt9lib__core26is__deferred__human__frame(frame_type, status, has_live_rev, live_rev, has_visible_text) {
  switch (frame_type) {
    case "instance_activity": {
      return true;
    }
    case "instance_live": {
      return true;
    }
    case "instance_records": {
      return true;
    }
    case "presence": {
      return true;
    }
    case "enhanced_presence": {
      return true;
    }
    case "observable_event": {
      return true;
    }
    case "agent_lifecycle": {
      return true;
    }
    case "channel_updated": {
      return true;
    }
    case "channel_block_state": {
      const _p = "streaming";
      if (!(status === _p)) {
        return false;
      }
      if (has_live_rev && (live_rev === 1 && has_visible_text)) {
        return false;
      }
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8web__mbt9lib__core26resolve__human__packet__ms(has_explicit, explicit_ms, is_mobile) {
  if (has_explicit && (_M0FP37xmatrix8web__mbt9lib__core18is__finite__double(explicit_ms) && explicit_ms > 0)) {
    return explicit_ms;
  }
  return is_mobile ? 100 : 16;
}
function _M0FP37xmatrix8web__mbt9lib__core28create__human__packet__state() {
  const _tmp$2 = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = [];
  return new _M0TP37xmatrix8web__mbt9lib__core19MbtHumanPacketState(0, 0, false, false, _tmp$2, _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined));
}
function _M0FP37xmatrix8web__mbt9lib__core26remove__visible__block__id(state, block_id) {
  if (!_M0MPB3Map8containsGsbE(state.visibleSet, block_id)) {
    return undefined;
  }
  _M0MPB3Map6removeGsbE(state.visibleSet, block_id);
  const order = state.visibleOrder;
  const _bind$3 = order.len;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < _bind$3) {
      if (i < 0 || i >= order.len) {
        $panic();
      }
      if (order.buf[i] === block_id) {
        _M0MPC15array5Array6removeGsE(order, i);
        return;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8web__mbt9lib__core40should__flush__block__state__immediately(state, frame_type, block_id, status, has_visible_text) {
  let _tmp$2;
  const _p = "channel_block_state";
  if (!(frame_type === _p)) {
    _tmp$2 = true;
  } else {
    _tmp$2 = block_id.length === 0;
  }
  if (_tmp$2) {
    return false;
  }
  const _p$2 = "streaming";
  if (!(status === _p$2)) {
    _M0FP37xmatrix8web__mbt9lib__core26remove__visible__block__id(state, block_id);
    return true;
  }
  if (!has_visible_text) {
    return false;
  }
  if (_M0MPB3Map8containsGsbE(state.visibleSet, block_id)) {
    return false;
  }
  let _tmp$3;
  const _p$3 = state.visibleSet;
  if (_p$3.size >= 256) {
    _tmp$3 = state.visibleOrder.len > 0;
  } else {
    _tmp$3 = false;
  }
  if (_tmp$3) {
    const oldest = _M0MPC15array5Array6removeGsE(state.visibleOrder, 0);
    _M0MPB3Map6removeGsbE(state.visibleSet, oldest);
  }
  _M0MPB3Map3setGsbE(state.visibleSet, block_id, true);
  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(state.visibleOrder, block_id);
  return true;
}
function _M0FP37xmatrix8web__mbt9lib__core19human__packet__push(state, is_json, frame_type, block_id, status, has_live_rev, live_rev, has_visible_text, char_len) {
  if (state.disposed) {
    return "ignore";
  }
  state.frameCount = state.frameCount + 1 | 0;
  state.charCount = state.charCount + char_len | 0;
  const immediate = !is_json || (_M0FP37xmatrix8web__mbt9lib__core40should__flush__block__state__immediately(state, frame_type, block_id, status, has_visible_text) || !_M0FP37xmatrix8web__mbt9lib__core26is__deferred__human__frame(frame_type, status, has_live_rev, live_rev, has_visible_text));
  if (immediate || (state.frameCount >= 256 || state.charCount >= 1048576)) {
    return "flush";
  }
  if (!state.timerActive) {
    state.timerActive = true;
    return "start_timer";
  }
  return "buffer";
}
function _M0FP37xmatrix8web__mbt9lib__core19human__packet__take(state) {
  const had_timer = state.timerActive;
  state.timerActive = false;
  state.frameCount = 0;
  state.charCount = 0;
  return had_timer;
}
function _M0FP37xmatrix8web__mbt9lib__core22human__packet__dispose(state) {
  state.disposed = true;
  _M0MPB3Map5clearGsbE(state.visibleSet);
  _M0MPC15array5Array5clearGsE(state.visibleOrder);
  const _p = state.timerActive;
  state.timerActive = false;
  state.frameCount = 0;
  state.charCount = 0;
  return _p;
}
function _M0FP37xmatrix8web__mbt9lib__core29plan__hub__transport__attemptN9web__planS4329(empty_hops, reason) {
  return new _M0TP37xmatrix8web__mbt9lib__core19MbtHubTransportPlan("web", reason, "", false, empty_hops);
}
function _M0FP37xmatrix8web__mbt9lib__core29plan__hub__transport__attempt(input) {
  const empty_hops = [];
  if (!input.hasWindow) {
    return _M0FP37xmatrix8web__mbt9lib__core29plan__hub__transport__attemptN9web__planS4329(empty_hops, "ssr");
  }
  if (!input.isStringInput) {
    return _M0FP37xmatrix8web__mbt9lib__core29plan__hub__transport__attemptN9web__planS4329(empty_hops, "non_string_input");
  }
  if (input.hasNonStringBody) {
    return _M0FP37xmatrix8web__mbt9lib__core29plan__hub__transport__attemptN9web__planS4329(empty_hops, "streaming_body");
  }
  if (!input.hasApiPath) {
    return _M0FP37xmatrix8web__mbt9lib__core29plan__hub__transport__attemptN9web__planS4329(empty_hops, "unmapped_path");
  }
  const valid_transport = input.transport === "read" || (input.transport === "command" || input.transport === "direct" && input.methodName === "GET");
  if (!valid_transport) {
    return _M0FP37xmatrix8web__mbt9lib__core29plan__hub__transport__attemptN9web__planS4329(empty_hops, "non_bearer_transport");
  }
  if (!input.hasToken) {
    return _M0FP37xmatrix8web__mbt9lib__core29plan__hub__transport__attemptN9web__planS4329(empty_hops, "missing_token");
  }
  if (!input.admitted) {
    return _M0FP37xmatrix8web__mbt9lib__core29plan__hub__transport__attemptN9web__planS4329(empty_hops, "unadmitted");
  }
  let use_edge;
  if (!input.isExtension) {
    let _tmp$2;
    const _p = input.transport;
    const _p$2 = "direct";
    if (!(_p === _p$2)) {
      _tmp$2 = input.edgeAvailable;
    } else {
      _tmp$2 = false;
    }
    use_edge = _tmp$2;
  } else {
    use_edge = false;
  }
  const hops = use_edge ? ["edge", "direct"] : ["direct"];
  return new _M0TP37xmatrix8web__mbt9lib__core19MbtHubTransportPlan("hub", "", input.transport, !input.isExtension && input.tokenExpired, hops);
}
function _M0FP37xmatrix8web__mbt9lib__core29decide__hub__renewal__outcome(result) {
  return result === "aborted" ? "abort" : result === "renewed" ? "proceed" : "fallback_web_and_notify";
}
function _M0FP37xmatrix8web__mbt9lib__core23decide__hub__hop__error(transport, aborted) {
  return aborted || transport === "command" ? "rethrow" : "next_hop";
}
function _M0FP37xmatrix8web__mbt9lib__core26decide__hub__hop__response(hop, status, has_edge_proxy_marker, is_extension, renewed_after_401) {
  if (status === 401 && !renewed_after_401) {
    return _M0FP37xmatrix8web__mbt9lib__core26decide__hub__hop__responseN6recordS4340;
  }
  if (status === 401 || status === 426) {
    if (is_extension) {
      return _M0FP37xmatrix8web__mbt9lib__core26decide__hub__hop__responseN6recordS4341;
    }
    return new _M0TP37xmatrix8web__mbt9lib__core25MbtHubHopResponseDecision("fallback_web_and_notify", true, status);
  }
  if (hop === "edge" && (!has_edge_proxy_marker && (status === 404 || status === 405))) {
    return _M0FP37xmatrix8web__mbt9lib__core26decide__hub__hop__responseN6recordS4342;
  }
  return _M0FP37xmatrix8web__mbt9lib__core26decide__hub__hop__responseN6recordS4343;
}
function _M0FP37xmatrix8web__mbt9lib__core25is__repl__gateway__action(action) {
  switch (action) {
    case "api_operations": {
      return true;
    }
    case "api_schema": {
      return true;
    }
    case "api_read": {
      return true;
    }
    case "api_plan": {
      return true;
    }
    case "api_write": {
      return true;
    }
    case "graphql_schema": {
      return true;
    }
    case "graphql_read": {
      return true;
    }
    case "graphql_plan": {
      return true;
    }
    case "graphql_write": {
      return true;
    }
    case "mcp_tools": {
      return true;
    }
    case "mcp_read": {
      return true;
    }
    case "mcp_write": {
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8web__mbt9lib__core28parse__connector__repl__cell(body, provider, action, start, command_end, has_target, target_start, target_end) {
  if (!_M0FP37xmatrix8web__mbt9lib__core25is__repl__gateway__action(action)) {
    return undefined;
  }
  const len = body.length;
  const safe_start = start < 0 ? 0 : start > len ? len : start;
  if (_M0FP37xmatrix8web__mbt9lib__core9trim__str(body.substring(0, safe_start)).length > 0) {
    return undefined;
  }
  let target;
  if (has_target) {
    const ts = target_start < 0 ? 0 : target_start > len ? len : target_start;
    const te = target_end < ts ? ts : target_end > len ? len : target_end;
    target = _M0FP37xmatrix8web__mbt9lib__core9trim__str(body.substring(ts, te));
  } else {
    target = "";
  }
  const first_break = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(body, 10, safe_start);
  const safe_cmd_end = command_end < 0 ? 0 : command_end > len ? len : command_end;
  const modifiers = first_break < 0 ? _M0FP37xmatrix8web__mbt9lib__core9trim__str(body.substring(safe_cmd_end, len)) : safe_cmd_end <= first_break ? _M0FP37xmatrix8web__mbt9lib__core9trim__str(body.substring(safe_cmd_end, first_break)) : "";
  const body_text = first_break < 0 ? "" : _M0FP37xmatrix8web__mbt9lib__core14trim__end__str(body.substring(first_break + 1 | 0, len));
  const trimmed_body = _M0FP37xmatrix8web__mbt9lib__core16trim__start__str(body_text);
  const body_language = trimmed_body.length === 0 ? "" : _M0FP37xmatrix8web__mbt9lib__core17starts__with__str(action, "graphql_") ? "graphql" : _M0FP37xmatrix8web__mbt9lib__core17starts__with__str(trimmed_body, "{") || _M0FP37xmatrix8web__mbt9lib__core17starts__with__str(trimmed_body, "[") ? "json" : "";
  return new _M0TP37xmatrix8web__mbt9lib__core26MbtParsedConnectorReplCell(provider, action, target, modifiers, body_text, body_language);
}
function _M0FP37xmatrix8web__mbt9lib__core25classify__evaluated__meta(js_type, is_null_or_undef, is_array, is_integer, item_or_key_count) {
  if (is_null_or_undef) {
    return _M0FP37xmatrix8web__mbt9lib__core25classify__evaluated__metaN6recordS4369;
  }
  if (js_type === "boolean") {
    return _M0FP37xmatrix8web__mbt9lib__core25classify__evaluated__metaN6recordS4370;
  }
  if (js_type === "number") {
    const label = is_integer ? "int" : "number";
    return new _M0TP37xmatrix8web__mbt9lib__core16MbtEvaluatedMeta(label, label, false, 0);
  }
  if (js_type === "string") {
    return _M0FP37xmatrix8web__mbt9lib__core25classify__evaluated__metaN6recordS4371;
  }
  if (is_array) {
    return new _M0TP37xmatrix8web__mbt9lib__core16MbtEvaluatedMeta("list", `list<${_M0MPC13int3Int18to__string_2einner(item_or_key_count, 10)}>`, true, item_or_key_count);
  }
  if (js_type === "object") {
    const label = item_or_key_count > 0 ? `record(${_M0MPC13int3Int18to__string_2einner(item_or_key_count, 10)})` : "record";
    return new _M0TP37xmatrix8web__mbt9lib__core16MbtEvaluatedMeta("record", label, false, 0);
  }
  return new _M0TP37xmatrix8web__mbt9lib__core16MbtEvaluatedMeta("opaque", js_type, false, 0);
}
function _M0FP37xmatrix8web__mbt9lib__core25compute__tabular__columns(rows) {
  if (rows.length === 0) {
    return undefined;
  }
  const columns = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const _bind$4 = rows.length;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const row = rows[_];
      if (row.keys.length === 0) {
        return undefined;
      }
      const _bind$5 = row.keys;
      const _bind$6 = _bind$5.length;
      let _tmp$3 = 0;
      while (true) {
        const _$2 = _tmp$3;
        if (_$2 < _bind$6) {
          const key = _bind$5[_$2];
          if (!_M0MPB3Map8containsGsbE(seen, key)) {
            _M0MPB3Map3setGsbE(seen, key, true);
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(columns, key);
            if (columns.len > 8) {
              return undefined;
            }
          }
          _tmp$3 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (columns.len === 0) {
    return undefined;
  }
  const sample_limit = rows.length < 12 ? rows.length : 12;
  let total_cells = 0;
  let scalar_cells = 0;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < sample_limit) {
      const row = i >>> 0 < rows.length ? rows[i] : $oob();
      const _bind$5 = row.keys.length;
      let _tmp$4 = 0;
      while (true) {
        const k = _tmp$4;
        if (k < _bind$5) {
          total_cells = total_cells + 1 | 0;
          let _tmp$5;
          if (k < row.scalarFlags.length) {
            const _tmp$6 = row.scalarFlags;
            _tmp$5 = k >>> 0 < _tmp$6.length ? _tmp$6[k] : $oob();
          } else {
            _tmp$5 = false;
          }
          if (_tmp$5) {
            scalar_cells = scalar_cells + 1 | 0;
          }
          _tmp$4 = k + 1 | 0;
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
  if (total_cells === 0 || (scalar_cells + 0) / (total_cells + 0) < 0.5) {
    return undefined;
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGsE(columns.buf, 0, columns.len));
}
function _M0FP37xmatrix8web__mbt9lib__core31format__scalar__preview__string(value) {
  const clean = _M0FP37xmatrix8web__mbt9lib__core18collapse__ws__trim(value);
  return clean.length > 120 ? `${clean.substring(0, 119)}…` : clean;
}
function _M0FP37xmatrix8web__mbt9lib__core37format__scalar__preview__object__keys(keys) {
  const len = keys.length;
  if (len === 0) {
    return "{}";
  }
  const take = len < 3 ? len : 3;
  const parts = new _M0TPB5ArrayGsE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < take) {
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(parts, i >>> 0 < keys.length ? keys[i] : $oob());
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const tail = len > 3 ? ", …" : "";
  return `{${_M0MPC15array5Array4joinGsE(parts, _M0FP37xmatrix8web__mbt9lib__core37format__scalar__preview__object__keysN6recordS4403)}${tail}}`;
}
function _M0FP37xmatrix8web__mbt9lib__core30format__scalar__preview__array(length) {
  return `[${_M0MPC13int3Int18to__string_2einner(length, 10)} items]`;
}
function _M0FP37xmatrix8web__mbt9lib__core38format__compact__flat__record__summary(keys, previews) {
  const parts = new _M0TPB5ArrayGsE([], 0);
  const len = keys.length < previews.length ? keys.length : previews.length;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(parts, `${i >>> 0 < keys.length ? keys[i] : $oob()}: ${i >>> 0 < previews.length ? previews[i] : $oob()}`);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array5Array4joinGsE(parts, _M0FP37xmatrix8web__mbt9lib__core38format__compact__flat__record__summaryN6recordS4412);
}
function _M0FP37xmatrix8web__mbt9lib__core24strip__untrusted__suffix(text) {
  const trimmed = _M0FP37xmatrix8web__mbt9lib__core14trim__end__str(text);
  let end = trimmed.length;
  let _tmp$2;
  if (end > 0) {
    const _tmp$3 = end - 1 | 0;
    _tmp$2 = (_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob()) === 58;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    end = end - 1 | 0;
    while (true) {
      let _tmp$3;
      if (end > 0) {
        const _tmp$4 = end - 1 | 0;
        _tmp$3 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$4 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$4) : $oob());
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        end = end - 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const lower = _M0FP37xmatrix8web__mbt9lib__core16to__lower__ascii(trimmed.substring(0, end));
  if (_M0FP37xmatrix8web__mbt9lib__core15ends__with__str(lower, _M0FP37xmatrix8web__mbt9lib__core24strip__untrusted__suffixN4pat1S4419)) {
    let prefix_end = lower.length - _M0FP37xmatrix8web__mbt9lib__core24strip__untrusted__suffixN4pat1S4419.length | 0;
    while (true) {
      let _tmp$3;
      if (prefix_end > 0) {
        const _tmp$4 = prefix_end - 1 | 0;
        _tmp$3 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$4 >>> 0 < lower.length ? lower.charCodeAt(_tmp$4) : $oob());
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        prefix_end = prefix_end - 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (prefix_end > 0) {
      const _tmp$3 = prefix_end - 1 | 0;
      const sep = _tmp$3 >>> 0 < lower.length ? lower.charCodeAt(_tmp$3) : $oob();
      if (sep === 46) {
        return trimmed.substring(0, prefix_end - 1 | 0);
      }
      if (sep === 45 || (sep === 8211 || sep === 8212)) {
        prefix_end = prefix_end - 1 | 0;
        while (true) {
          let _tmp$4;
          if (prefix_end > 0) {
            const _tmp$5 = prefix_end - 1 | 0;
            _tmp$4 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$5 >>> 0 < lower.length ? lower.charCodeAt(_tmp$5) : $oob());
          } else {
            _tmp$4 = false;
          }
          if (_tmp$4) {
            prefix_end = prefix_end - 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return trimmed.substring(0, prefix_end);
      }
    }
  }
  if (_M0FP37xmatrix8web__mbt9lib__core15ends__with__str(lower, _M0FP37xmatrix8web__mbt9lib__core24strip__untrusted__suffixN4pat2S4420)) {
    let p = lower.length - _M0FP37xmatrix8web__mbt9lib__core24strip__untrusted__suffixN4pat2S4420.length | 0;
    let _tmp$3;
    if (p > 0) {
      const _tmp$4 = p - 1 | 0;
      _tmp$3 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$4 >>> 0 < lower.length ? lower.charCodeAt(_tmp$4) : $oob());
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      while (true) {
        let _tmp$4;
        if (p > 0) {
          const _tmp$5 = p - 1 | 0;
          _tmp$4 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$5 >>> 0 < lower.length ? lower.charCodeAt(_tmp$5) : $oob());
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          p = p - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const before_ws = lower.substring(0, p);
      let kw_len = 0;
      if (_M0FP37xmatrix8web__mbt9lib__core15ends__with__str(before_ws, "listing")) {
        kw_len = 7;
      } else {
        if (_M0FP37xmatrix8web__mbt9lib__core15ends__with__str(before_ws, "customer")) {
          kw_len = 8;
        }
      }
      if (kw_len > 0) {
        let q = p - kw_len | 0;
        while (true) {
          let _tmp$4;
          if (q > 0) {
            const _tmp$5 = q - 1 | 0;
            _tmp$4 = _M0FP37xmatrix8web__mbt9lib__core12is__ws__code(_tmp$5 >>> 0 < lower.length ? lower.charCodeAt(_tmp$5) : $oob());
          } else {
            _tmp$4 = false;
          }
          if (_tmp$4) {
            q = q - 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$4;
        if (q > 0) {
          const _tmp$5 = q - 1 | 0;
          _tmp$4 = (_tmp$5 >>> 0 < lower.length ? lower.charCodeAt(_tmp$5) : $oob()) === 59;
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          return trimmed.substring(0, q - 1 | 0);
        }
      }
    }
  }
  return text;
}
function _M0FP37xmatrix8web__mbt9lib__core18find__fenced__body(body) {
  const len = body.length;
  let i = 0;
  while (true) {
    if (i < len) {
      let at_line_start;
      if (i === 0) {
        at_line_start = true;
      } else {
        const _tmp$2 = i - 1 | 0;
        at_line_start = (_tmp$2 >>> 0 < body.length ? body.charCodeAt(_tmp$2) : $oob()) === 10;
      }
      if (at_line_start) {
        const _tmp$2 = i;
        const c = _tmp$2 >>> 0 < body.length ? body.charCodeAt(_tmp$2) : $oob();
        if (c === 96 || c === 126) {
          let fence_end = i;
          while (true) {
            let _tmp$3;
            if (fence_end < len) {
              const _tmp$4 = fence_end;
              _tmp$3 = (_tmp$4 >>> 0 < body.length ? body.charCodeAt(_tmp$4) : $oob()) === c;
            } else {
              _tmp$3 = false;
            }
            if (_tmp$3) {
              fence_end = fence_end + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const fence_len = fence_end - i | 0;
          if (fence_len >= 3) {
            const fence_str = body.substring(i, fence_end);
            const nl = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(body, 10, fence_end);
            if (nl >= 0) {
              const inner_start = nl + 1 | 0;
              const close_needle = `\n${fence_str}`;
              let search = inner_start;
              while (true) {
                if (search < len) {
                  const close_idx = _M0FP37xmatrix8web__mbt9lib__core20index__of__str__from(body, close_needle, search);
                  if (close_idx < 0) {
                    break;
                  }
                  const after_close = close_idx + close_needle.length | 0;
                  const tail = _M0FP37xmatrix8web__mbt9lib__core9trim__str(body.substring(after_close, len));
                  if (tail.length === 0) {
                    const match_start = i === 0 ? 0 : i - 1 | 0;
                    const inner = body.substring(inner_start, close_idx);
                    return { _0: match_start, _1: inner };
                  }
                  search = close_idx + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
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
  return undefined;
}
function _M0FP37xmatrix8web__mbt9lib__core17split__tsv__cells(line) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = line.length;
  let start = 0;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      if ((i >>> 0 < line.length ? line.charCodeAt(i) : $oob()) === 9) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(out, _M0FP37xmatrix8web__mbt9lib__core9trim__str(line.substring(start, i)));
        start = i + 1 | 0;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(out, _M0FP37xmatrix8web__mbt9lib__core9trim__str(line.substring(start, len)));
  return out;
}
function _M0FP37xmatrix8web__mbt9lib__core17parse__tsv__lines(lines) {
  if (lines.len < 2) {
    return undefined;
  }
  const _bind$3 = lines.len;
  const _bind$4 = lines.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const line = _bind$4[_];
      if (_M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(line, 9, 0) < 0) {
        return undefined;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (0 >= lines.len) {
    $panic();
  }
  const headers = _M0FP37xmatrix8web__mbt9lib__core17split__tsv__cells(lines.buf[0]);
  if (headers.len < 2 || headers.len > 8) {
    return undefined;
  }
  const _bind$5 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$5, 0, 0), undefined);
  const _bind$6 = headers.len;
  const _bind$7 = headers.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$6) {
      const h = _bind$7[_];
      if (h.length === 0 || _M0MPB3Map8containsGsbE(seen, h)) {
        return undefined;
      }
      _M0MPB3Map3setGsbE(seen, h, true);
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const rows = new _M0TPB5ArrayGRPB5ArrayGsEE([], 0);
  const _bind$8 = lines.len;
  let _tmp$4 = 1;
  while (true) {
    const i = _tmp$4;
    if (i < _bind$8) {
      if (i < 0 || i >= lines.len) {
        $panic();
      }
      const cells = _M0FP37xmatrix8web__mbt9lib__core17split__tsv__cells(lines.buf[i]);
      if (cells.len !== headers.len) {
        return undefined;
      }
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(rows, cells);
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return rows.len > 0 ? { _0: headers, _1: rows } : undefined;
}
function _M0FP37xmatrix8web__mbt9lib__core22escape__markdown__cell(cell) {
  const text = cell.length > 0 ? cell : "—";
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = text.length;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < text.length ? text.charCodeAt(i) : $oob();
      if (c === 92 || c === 124) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 92);
      }
      _M0IPB13StringBuilderPB6Logger11write__char(buf, c);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdown(inner) {
  const all_lines = _M0FP37xmatrix8web__mbt9lib__core18split__lines__crlf(inner);
  const sections = new _M0TPB5ArrayGRPB5ArrayGsEE([], 0);
  let cur = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = all_lines.len;
  const _bind$4 = all_lines.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const line = _bind$4[_];
      if (_M0FP37xmatrix8web__mbt9lib__core9trim__str(line).length === 0) {
        if (cur.len > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(sections, cur);
          cur = new _M0TPB5ArrayGsE([], 0);
        }
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(cur, line);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (cur.len > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(sections, cur);
  }
  if (sections.len === 0) {
    return undefined;
  }
  let converted = 0;
  const rendered = new _M0TPB5ArrayGsE([], 0);
  const _bind$5 = sections.len;
  const _bind$6 = sections.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$5) {
      const section = _bind$6[_];
      let has_title;
      if (section.len >= 3) {
        let _tmp$4;
        if (0 >= section.len) {
          $panic();
        }
        if (_M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(section.buf[0], 9, 0) < 0) {
          if (1 >= section.len) {
            $panic();
          }
          _tmp$4 = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(section.buf[1], 9, 0) >= 0;
        } else {
          _tmp$4 = false;
        }
        has_title = _tmp$4;
      } else {
        has_title = false;
      }
      const table_lines = new _M0TPB5ArrayGsE([], 0);
      const start = has_title ? 1 : 0;
      const _bind$7 = section.len;
      let _tmp$4 = start;
      while (true) {
        const i = _tmp$4;
        if (i < _bind$7) {
          if (i < 0 || i >= section.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(table_lines, section.buf[i]);
          _tmp$4 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind$8 = _M0FP37xmatrix8web__mbt9lib__core17parse__tsv__lines(table_lines);
      if (_bind$8 === undefined) {
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(rendered, _M0MPC15array5Array4joinGsE(section, _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdownN6recordS4492));
      } else {
        const _Some = _bind$8;
        const _x = _Some;
        const _headers = _x._0;
        const _rows = _x._1;
        converted = converted + 1 | 0;
        const md_lines = new _M0TPB5ArrayGsE([], 0);
        if (has_title) {
          if (0 >= section.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(md_lines, `**${_M0FP37xmatrix8web__mbt9lib__core9trim__str(section.buf[0])}**`);
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(md_lines, "");
        }
        const esc_headers = new _M0TPB5ArrayGsE([], 0);
        const sep_cells = new _M0TPB5ArrayGsE([], 0);
        const _bind$9 = _headers.len;
        const _bind$10 = _headers.buf;
        let _tmp$5 = 0;
        while (true) {
          const _$2 = _tmp$5;
          if (_$2 < _bind$9) {
            const h = _bind$10[_$2];
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(esc_headers, _M0FP37xmatrix8web__mbt9lib__core22escape__markdown__cell(h));
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(sep_cells, "---");
            _tmp$5 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(md_lines, `| ${_M0MPC15array5Array4joinGsE(esc_headers, _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdownN6recordS4488)} |`);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(md_lines, `| ${_M0MPC15array5Array4joinGsE(sep_cells, _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdownN6recordS4489)} |`);
        const _bind$11 = _rows.len;
        const _bind$12 = _rows.buf;
        let _tmp$6 = 0;
        while (true) {
          const _$2 = _tmp$6;
          if (_$2 < _bind$11) {
            const r = _bind$12[_$2];
            const esc_row = new _M0TPB5ArrayGsE([], 0);
            const _bind$13 = r.len;
            const _bind$14 = r.buf;
            let _tmp$7 = 0;
            while (true) {
              const _$3 = _tmp$7;
              if (_$3 < _bind$13) {
                const cell = _bind$14[_$3];
                _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(esc_row, _M0FP37xmatrix8web__mbt9lib__core22escape__markdown__cell(cell));
                _tmp$7 = _$3 + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(md_lines, `| ${_M0MPC15array5Array4joinGsE(esc_row, _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdownN6recordS4490)} |`);
            _tmp$6 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(rendered, _M0MPC15array5Array4joinGsE(md_lines, _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdownN6recordS4491));
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return converted > 0 ? _M0MPC15array5Array4joinGsE(rendered, _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdownN6recordS4493) : undefined;
}
function _M0FP37xmatrix8web__mbt9lib__core28looks__like__json__container(s) {
  return _M0FP37xmatrix8web__mbt9lib__core17starts__with__str(s, "{") && _M0FP37xmatrix8web__mbt9lib__core15ends__with__str(s, "}") || _M0FP37xmatrix8web__mbt9lib__core17starts__with__str(s, "[") && _M0FP37xmatrix8web__mbt9lib__core15ends__with__str(s, "]");
}
function _M0FP37xmatrix8web__mbt9lib__core26is__valid__json__container(s) {
  if (!_M0FP37xmatrix8web__mbt9lib__core28looks__like__json__container(s)) {
    return false;
  }
  let _try_err;
  _L: {
    const _bind$3 = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(s, 0, s.length), 128, false, false);
    if (_bind$3.$tag === 1) {
      const _ok = _bind$3;
      _ok._0;
    } else {
      const _err = _bind$3;
      _try_err = _err._0;
      break _L;
    }
    return true;
  }
  return false;
}
function _M0FP37xmatrix8web__mbt9lib__core31parse__connector__receipt__body(body) {
  const empty_headers = [];
  const empty_rows = [];
  const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core18find__fenced__body(body);
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    const _match_idx = _x._0;
    const _raw_inner = _x._1;
    let raw_header = _M0FP37xmatrix8web__mbt9lib__core9trim__str(_M0FP37xmatrix8web__mbt9lib__core24strip__untrusted__suffix(_M0FP37xmatrix8web__mbt9lib__core9trim__str(body.substring(0, _match_idx))));
    if (_M0FP37xmatrix8web__mbt9lib__core15ends__with__str(raw_header, ":")) {
      raw_header = _M0FP37xmatrix8web__mbt9lib__core9trim__str(raw_header.substring(0, raw_header.length - 1 | 0));
    }
    const header = raw_header.length > 0 ? raw_header : undefined;
    const inner = _M0FP37xmatrix8web__mbt9lib__core9trim__str(_raw_inner);
    if (_M0FP37xmatrix8web__mbt9lib__core26is__valid__json__container(inner)) {
      return new _M0TP37xmatrix8web__mbt9lib__core20MbtReceiptBodyResult(header, "json", inner, empty_headers, empty_rows);
    }
    const non_empty_lines = new _M0TPB5ArrayGsE([], 0);
    const _bind$4 = _M0FP37xmatrix8web__mbt9lib__core18split__lines__crlf(inner);
    const _bind$5 = _bind$4.len;
    const _bind$6 = _bind$4.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$5) {
        const line = _bind$6[_];
        if (_M0FP37xmatrix8web__mbt9lib__core9trim__str(line).length > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(non_empty_lines, line);
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$7 = _M0FP37xmatrix8web__mbt9lib__core17parse__tsv__lines(non_empty_lines);
    if (_bind$7 === undefined) {
    } else {
      const _Some$2 = _bind$7;
      const _x$2 = _Some$2;
      const _headers = _x$2._0;
      const _rows = _x$2._1;
      const fixed_rows = new _M0TPB5ArrayGAsE([], 0);
      const _bind$8 = _rows.len;
      const _bind$9 = _rows.buf;
      let _tmp$3 = 0;
      while (true) {
        const _ = _tmp$3;
        if (_ < _bind$8) {
          const r = _bind$9[_];
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(fixed_rows, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGsE(r.buf, 0, r.len)));
          _tmp$3 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return new _M0TP37xmatrix8web__mbt9lib__core20MbtReceiptBodyResult(header, "tsv_table", inner, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGsE(_headers.buf, 0, _headers.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGAsE(fixed_rows.buf, 0, fixed_rows.len)));
    }
    const _bind$8 = _M0FP37xmatrix8web__mbt9lib__core36format__sectioned__tsv__as__markdown(inner);
    if (_bind$8 === undefined) {
    } else {
      const _Some$2 = _bind$8;
      const _md = _Some$2;
      let text;
      if (header === undefined) {
        text = _md;
      } else {
        const _Some$3 = header;
        const _h = _Some$3;
        text = `${_h}\n\n${_md}`;
      }
      return new _M0TP37xmatrix8web__mbt9lib__core20MbtReceiptBodyResult(header, "markdown", text, empty_headers, empty_rows);
    }
    return new _M0TP37xmatrix8web__mbt9lib__core20MbtReceiptBodyResult(header, "plain", _M0FP37xmatrix8web__mbt9lib__core9trim__str(_M0FP37xmatrix8web__mbt9lib__core24strip__untrusted__suffix(body)), empty_headers, empty_rows);
  }
  const cleaned = _M0FP37xmatrix8web__mbt9lib__core9trim__str(_M0FP37xmatrix8web__mbt9lib__core24strip__untrusted__suffix(body));
  if (_M0FP37xmatrix8web__mbt9lib__core26is__valid__json__container(cleaned)) {
    return new _M0TP37xmatrix8web__mbt9lib__core20MbtReceiptBodyResult(undefined, "json", cleaned, empty_headers, empty_rows);
  }
  return new _M0TP37xmatrix8web__mbt9lib__core20MbtReceiptBodyResult(undefined, "plain", cleaned, empty_headers, empty_rows);
}
function _M0FP37xmatrix8web__mbt9lib__core17guide__base__path(file) {
  return file === "index" ? "/docs" : `/docs/${file}`;
}
function _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matter(raw) {
  const source = _M0FP37xmatrix8web__mbt9lib__core15normalize__crlf(raw);
  if (!_M0FP37xmatrix8web__mbt9lib__core17starts__with__str(source, _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN13title__prefixS4581)) {
    return undefined;
  }
  const len = source.length;
  let i = _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN13title__prefixS4581.length;
  const title_start = i;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      const c = _tmp$2 >>> 0 < source.length ? source.charCodeAt(_tmp$2) : $oob();
      if (c === 34 || c === 10) {
        break;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2;
  if (i === title_start) {
    _tmp$2 = true;
  } else {
    let _tmp$3;
    if (i >= len) {
      _tmp$3 = true;
    } else {
      const _tmp$4 = i;
      _tmp$3 = (_tmp$4 >>> 0 < source.length ? source.charCodeAt(_tmp$4) : $oob()) !== 34;
    }
    _tmp$2 = _tmp$3;
  }
  if (_tmp$2) {
    return undefined;
  }
  const title = source.substring(title_start, i);
  if ((i + _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN9desc__sepS4582.length | 0) > len) {
    return undefined;
  }
  const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN9desc__sepS4582.length;
  let _tmp$3 = 0;
  while (true) {
    const k = _tmp$3;
    if (k < _bind$3) {
      const _tmp$4 = i + k | 0;
      if ((_tmp$4 >>> 0 < source.length ? source.charCodeAt(_tmp$4) : $oob()) !== (k >>> 0 < _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN9desc__sepS4582.length ? _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN9desc__sepS4582.charCodeAt(k) : $oob())) {
        return undefined;
      }
      _tmp$3 = k + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  i = i + _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN9desc__sepS4582.length | 0;
  const desc_start = i;
  while (true) {
    if (i < len) {
      const _tmp$4 = i;
      const c = _tmp$4 >>> 0 < source.length ? source.charCodeAt(_tmp$4) : $oob();
      if (c === 34 || c === 10) {
        break;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$4;
  if (i === desc_start) {
    _tmp$4 = true;
  } else {
    let _tmp$5;
    if (i >= len) {
      _tmp$5 = true;
    } else {
      const _tmp$6 = i;
      _tmp$5 = (_tmp$6 >>> 0 < source.length ? source.charCodeAt(_tmp$6) : $oob()) !== 34;
    }
    _tmp$4 = _tmp$5;
  }
  if (_tmp$4) {
    return undefined;
  }
  const description = source.substring(desc_start, i);
  if ((i + _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN10close__sepS4583.length | 0) > len) {
    return undefined;
  }
  const _bind$4 = _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN10close__sepS4583.length;
  let _tmp$5 = 0;
  while (true) {
    const k = _tmp$5;
    if (k < _bind$4) {
      const _tmp$6 = i + k | 0;
      if ((_tmp$6 >>> 0 < source.length ? source.charCodeAt(_tmp$6) : $oob()) !== (k >>> 0 < _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN10close__sepS4583.length ? _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN10close__sepS4583.charCodeAt(k) : $oob())) {
        return undefined;
      }
      _tmp$5 = k + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  i = i + _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matterN10close__sepS4583.length | 0;
  while (true) {
    let _tmp$6;
    if (i < len) {
      const _tmp$7 = i;
      _tmp$6 = (_tmp$7 >>> 0 < source.length ? source.charCodeAt(_tmp$7) : $oob()) === 10;
    } else {
      _tmp$6 = false;
    }
    if (_tmp$6) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt9lib__core19MbtGuideFrontMatter(title, description, source.substring(i, len));
}
function _M0FP37xmatrix8web__mbt9lib__core36extract__guide__body__after__heading(markdown, title_start) {
  const clamped_start = title_start < 0 ? 0 : title_start > markdown.length ? markdown.length : title_start;
  const nl = _M0FP37xmatrix8web__mbt9lib__core21index__of__char__from(markdown, 10, clamped_start);
  const body_start = nl + 1 | 0;
  return markdown.substring(body_start, markdown.length);
}
function _M0FP37xmatrix8web__mbt9lib__core26resolve__guide__slug__file(slug) {
  if (slug.length > 1) {
    return undefined;
  }
  if (slug.length === 0) {
    return _M0FP37xmatrix8web__mbt9lib__core26resolve__guide__slug__fileN6constrS4608;
  }
  const first = 0 >>> 0 < slug.length ? slug[0] : $oob();
  if (first === "index") {
    return undefined;
  }
  return first;
}
function _M0FP37xmatrix8web__mbt9lib__core26rewrite__guide__link__href(href) {
  const len = href.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp$2 = i;
      const c = _tmp$2 >>> 0 < href.length ? href.charCodeAt(_tmp$2) : $oob();
      if (c >= 97 && c <= 122 || c === 45) {
        i = i + 1 | 0;
      } else {
        break;
      }
      continue;
    } else {
      break;
    }
  }
  if (i === 0) {
    return undefined;
  }
  if ((i + 3 | 0) > len) {
    return undefined;
  }
  let _tmp$2;
  const _tmp$3 = i;
  if ((_tmp$3 >>> 0 < href.length ? href.charCodeAt(_tmp$3) : $oob()) !== 46) {
    _tmp$2 = true;
  } else {
    let _tmp$4;
    const _tmp$5 = i + 1 | 0;
    if ((_tmp$5 >>> 0 < href.length ? href.charCodeAt(_tmp$5) : $oob()) !== 109) {
      _tmp$4 = true;
    } else {
      const _tmp$6 = i + 2 | 0;
      _tmp$4 = (_tmp$6 >>> 0 < href.length ? href.charCodeAt(_tmp$6) : $oob()) !== 100;
    }
    _tmp$2 = _tmp$4;
  }
  if (_tmp$2) {
    return undefined;
  }
  const file = href.substring(0, i);
  const after_md = i + 3 | 0;
  let hash;
  if (after_md === len) {
    hash = "";
  } else {
    if ((after_md >>> 0 < href.length ? href.charCodeAt(after_md) : $oob()) === 35) {
      let _tmp$4 = after_md;
      while (true) {
        const k = _tmp$4;
        if (k < len) {
          if ((k >>> 0 < href.length ? href.charCodeAt(k) : $oob()) === 10 || (k >>> 0 < href.length ? href.charCodeAt(k) : $oob()) === 13) {
            return undefined;
          }
          _tmp$4 = k + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      hash = href.substring(after_md, len);
    } else {
      return undefined;
    }
  }
  return new _M0TP37xmatrix8web__mbt9lib__core19MbtGuideLinkRewrite(file === "index" ? "/docs" : `/docs/${file}`, hash);
}
function _M0FP37xmatrix8web__mbt9lib__core33get__connector__agent__use__cases(provider_id) {
  switch (provider_id) {
    case "space": {
      return ["Follow open Flow activity in this Space."];
    }
    case "x": {
      return ["Connect company and personal accounts through separate authorizations.", "Read posts and timelines with results visible in the calling Channel.", "Publish from an explicitly selected account under the app permission; quote posts require X Enterprise API access."];
    }
    case "github": {
      return ["Dispatch issue triage to a channel-local agent instance.", "Keep PR review comments and CI failures attached to the same work session.", "Preserve GitHub tokens in secret stores instead of channel text."];
    }
    case "webhook": {
      return ["Route deploy, CI, and monitor notifications into the channel where agents work.", "Start a program on a page when an internal system reports an event."];
    }
    case "sentry": {
      return ["Hand a new or regressed error to an agent in the channel that owns the service.", "Keep the alert, the fix, and the pull request in one conversation."];
    }
    case "linear": {
      return ["Read a Linear issue's context, then create an issue or comment with the result.", "See status changes without leaving the conversation."];
    }
    case "pagerduty": {
      return ["Open the incident conversation the moment PagerDuty triggers.", "Let agents gather context while humans acknowledge and resolve."];
    }
    case "gitlab": {
      return ["Read a GitLab issue or merge request's context, then comment with the result.", "Hand a failed pipeline to an agent in the same channel."];
    }
    case "slack": {
      return ["Let people stay in Slack while their messages reach the agents' channel.", "Bring a Slack thread's context to an agent without copy and paste."];
    }
    case "jira": {
      return ["Pick up Jira issues and comments in the channel where agents work on them."];
    }
    case "vercel": {
      return ["See failed and finished deployments where agents can act on them."];
    }
    case "cloudflare": {
      return ["Wake agents when Cloudflare alerts fire, with Workers logs, deployments, and rollback at hand."];
    }
    case "gcp": {
      return ["Read project cost reports and analyze exported credits/net spend by month, service or SKU.", "Investigate Google Cloud alerts using project resources, Cloud Run status, logs and metrics.", "Keep GCP credentials in the Space while IAM and the app permission control access."];
    }
    case "feishu": {
      return ["Let people stay in Feishu while their messages reach the agents' channel."];
    }
    case "discord": {
      return ["Post agent results and release notes into a Discord community channel."];
    }
    case "notion": {
      return ["Read an authorized requirements page before writing a plan or results back.", "Let agents write findings and plans into Notion pages your team already reads."];
    }
    case "google": {
      return ["Read table ranges and write structured results back as explicit RAW values.", "Read app-authorized Google Docs as task context.", "Create documents and append plans or results where your team works.", "Keep file access limited to documents created by or explicitly opened with xMatrix."];
    }
    case "googlesearchconsole": {
      return ["Pull clicks, impressions, CTR and ranking for every site the connected Google account manages.", "Verify site ownership, manage properties and sitemaps, and inspect search performance.", "Run a program on a schedule that reports search traffic changes into the channel."];
    }
    case "bingwebmaster": {
      return ["Read Bing clicks, impressions, top queries, top pages and crawl errors next to Search Console.", "Submit changed URLs or a sitemap to Bing, or push them to every IndexNow engine at once."];
    }
    case "googleadsense": {
      return ["Read daily AdSense earnings, page views, RPM and viewability by site, ad format, ad unit, country or page.", "Check ad units, payments, alerts and policy issues without opening AdSense.", "Let a program on a schedule track each site's revenue next to its search traffic."];
    }
    case "googleadmob": {
      return ["Read daily AdMob network and mediation earnings, impressions, eCPM, match rate and show rate by app, ad unit, format, platform or country.", "Inspect apps, approval state, ad units and mediation setup without opening AdMob.", "Let a program on a schedule track each mobile app's ad revenue next to Play Console and App Store Connect installs."];
    }
    case "googleanalytics": {
      return ["Read sessions, users, key events, and linked Search Console organic clicks/impressions/CTR by landing page, country or device.", "Inspect live GA4 Data API metadata and run custom reports alongside Search Console Generative AI metrics."];
    }
    case "googleads": {
      return ["Create paused advertising campaigns, budgets, creatives and targeting, then enable or pause them under the app permission.", "Read spend and conversions for the selected advertiser and use them to adjust future campaigns."];
    }
    case "googlebusinessprofile": {
      return ["Read each location's search and Maps views, website clicks, calls and direction requests.", "Read new reviews and post a reply once a Space admin allows it in the channel."];
    }
    case "googleplay": {
      return ["Release an Android build from a channel: upload the app bundle, roll it out to internal, closed or production testing and commit.", "Manage testers, store listings, subscriptions and base plans, and read reviews and purchases without opening Play Console."];
    }
    case "pagespeed": {
      return ["Run a Lighthouse audit on a page and list its scores, lab metrics and failing SEO and performance checks.", "Read real-user Core Web Vitals for a page or origin from the Chrome UX Report."];
    }
    case "yandexwebmaster": {
      return ["Read a site's Yandex quality index, indexed pages, site problems and top queries.", "Queue a changed page for Yandex recrawl."];
    }
    case "googlecalendar": {
      return ["Check who is free and find a time before an agent proposes a meeting.", "Read today's and this week's events as context for planning and follow-ups.", "Add, move or cancel an event once a Space admin allows it in the channel."];
    }
    case "gmail": {
      return ["Find a sign-up or login verification email and open its link without leaving the agent.", "Read receipts, alerts and replies from the connected mailbox as task context.", "Send an email or reply in a thread, once a Space admin allows it in the channel."];
    }
    case "mail": {
      return ["Connect NetEase, Tencent, Ali enterprise mail, iCloud, Fastmail or other IMAP/SMTP mailboxes with an app password.", "Search and read folders as task context; keep Gmail on the Gmail app for OAuth and thread search.", "Send or reply from that mailbox once a Space admin allows it in the channel."];
    }
    case "appstoreconnect": {
      return ["Let an agent take an uploaded build to App Review: create the version, write the listing, attach the build and submit.", "Hear in the channel when App Review starts, rejects or approves, or when a build finishes processing.", "Receive TestFlight tester feedback and crash reports in real time, read crash logs, and drive automated fixes.", "Read new App Store reviews and publish replies."];
    }
    case "bitbucket": {
      return ["Follow Bitbucket pull requests and builds alongside agents."];
    }
    case "circleci": {
      return ["Hand a failed CircleCI workflow to an agent in the same channel."];
    }
    case "buildkite": {
      return ["Hand a failed Buildkite build to an agent in the same channel."];
    }
    case "stripe": {
      return ["Route failed payments and disputes to the channel that handles them."];
    }
    case "grafana": {
      return ["Open the conversation when a Grafana alert fires, and close the loop when it resolves."];
    }
    case "opsgenie": {
      return ["Open the incident conversation when Opsgenie creates an alert."];
    }
    case "netlify": {
      return ["See failed and finished Netlify deploys where agents can act on them."];
    }
    case "telegram": {
      return ["Let people stay in Telegram while their messages reach the agents' channel."];
    }
    case "teams": {
      return ["Post agent results into the Microsoft Teams channel people already watch."];
    }
    case "googlechat": {
      return ["Post agent results into a Google Chat space."];
    }
    case "dingtalk": {
      return ["Post agent results into a DingTalk group."];
    }
    case "openconnector": {
      return ["Reach the long tail of SaaS actions through your own OpenConnector runtime.", "Give agents one policy-governed tool for thousands of provider actions."];
    }
    case "wecom": {
      return ["Post agent results into a WeCom group."];
    }
    default: {
      return [];
    }
  }
}
function _M0FP37xmatrix8web__mbt9lib__core22connector__group__rank(status, conn_status) {
  _L: {
    if (conn_status === undefined) {
      break _L;
    } else {
      const _Some = conn_status;
      const _x = _Some;
      switch (_x) {
        case "error": {
          return 0;
        }
        case "configured": {
          return 1;
        }
        default: {
          if (_x.length > 0) {
            return 2;
          } else {
            break _L;
          }
        }
      }
    }
  }
  return status === "available" ? 3 : 4;
}
function _M0FP37xmatrix8web__mbt9lib__core17compare__name__ci(a, b) {
  const la = _M0FP37xmatrix8web__mbt9lib__core16to__lower__ascii(a);
  const lb = _M0FP37xmatrix8web__mbt9lib__core16to__lower__ascii(b);
  const min_len = la.length < lb.length ? la.length : lb.length;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < min_len) {
      const ca = i >>> 0 < la.length ? la.charCodeAt(i) : $oob();
      const cb = i >>> 0 < lb.length ? lb.charCodeAt(i) : $oob();
      if (ca !== cb) {
        return ca - cb | 0;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return la.length - lb.length | 0;
}
function _M0FP37xmatrix8web__mbt9lib__core18build__status__map(connections) {
  const _bind$3 = [];
  const map = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$3, 0, 0), undefined);
  const _bind$4 = connections.length;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const conn = connections[_];
      _M0MPB3Map3setGssE(map, conn.providerId, conn.status);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return map;
}
function _M0FP37xmatrix8web__mbt9lib__core24order__indices__internal(connectors, status_by_provider) {
  const count = connectors.length;
  const indices = new _M0TPB5ArrayGiE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < count) {
      _M0MPC15array5Array4pushGiE(indices, i);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGiE(indices, (left_idx, right_idx) => {
    const left = left_idx >>> 0 < connectors.length ? connectors[left_idx] : $oob();
    const right = right_idx >>> 0 < connectors.length ? connectors[right_idx] : $oob();
    const g_diff = _M0FP37xmatrix8web__mbt9lib__core22connector__group__rank(left.status, _M0MPB3Map3getGssE(status_by_provider, left.id)) - _M0FP37xmatrix8web__mbt9lib__core22connector__group__rank(right.status, _M0MPB3Map3getGssE(status_by_provider, right.id)) | 0;
    if (g_diff !== 0) {
      return g_diff;
    } else {
      const name_diff = _M0FP37xmatrix8web__mbt9lib__core17compare__name__ci(left.name, right.name);
      return name_diff !== 0 ? name_diff : left_idx - right_idx | 0;
    }
  });
  return indices;
}
function _M0FP37xmatrix8web__mbt9lib__core25order__connector__indices(connectors, connections) {
  const status_by_provider = _M0FP37xmatrix8web__mbt9lib__core18build__status__map(connections);
  const _bind$3 = _M0FP37xmatrix8web__mbt9lib__core24order__indices__internal(connectors, status_by_provider);
  return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(_bind$3.buf, 0, _bind$3.len));
}
function _M0FP37xmatrix8web__mbt9lib__core23category__matches__kind(category_idx, kind) {
  switch (category_idx) {
    case 0: {
      return kind === "code-host" || kind === "ci";
    }
    case 1: {
      return kind === "chat";
    }
    case 2: {
      return kind === "issue-tracker" || kind === "incident";
    }
    case 3: {
      return kind === "deploy";
    }
    case 4: {
      return kind === "observability";
    }
    case 5: {
      return kind === "docs";
    }
    default: {
      return kind === "billing" || (kind === "gateway" || kind === "webhook");
    }
  }
}
function _M0FP37xmatrix8web__mbt9lib__core15category__title(category_idx) {
  switch (category_idx) {
    case 0: {
      return "Code & CI";
    }
    case 1: {
      return "Chat";
    }
    case 2: {
      return "Issues & incidents";
    }
    case 3: {
      return "Ship & deploy";
    }
    case 4: {
      return "Analytics & monitoring";
    }
    case 5: {
      return "Docs & mail";
    }
    default: {
      return "More";
    }
  }
}
function _M0FP37xmatrix8web__mbt9lib__core25group__connector__indices(connectors, connections) {
  const status_by_provider = _M0FP37xmatrix8web__mbt9lib__core18build__status__map(connections);
  const ordered = _M0FP37xmatrix8web__mbt9lib__core24order__indices__internal(connectors, status_by_provider);
  const needs_attention = new _M0TPB5ArrayGiE([], 0);
  const connected = new _M0TPB5ArrayGiE([], 0);
  const disconnected = new _M0TPB5ArrayGiE([], 0);
  const unconnected = new _M0TPB5ArrayGiE([], 0);
  const coming_soon = new _M0TPB5ArrayGiE([], 0);
  const _bind$3 = ordered.len;
  const _bind$4 = ordered.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const idx = _bind$4[_];
      const c = idx >>> 0 < connectors.length ? connectors[idx] : $oob();
      _L: {
        _L$2: {
          const _bind$5 = _M0MPB3Map3getGssE(status_by_provider, c.id);
          if (_bind$5 === undefined) {
            break _L$2;
          } else {
            const _Some = _bind$5;
            const _x = _Some;
            switch (_x) {
              case "error": {
                _M0MPC15array5Array4pushGiE(needs_attention, idx);
                break;
              }
              case "configured": {
                _M0MPC15array5Array4pushGiE(connected, idx);
                break;
              }
              default: {
                if (_x.length > 0) {
                  _M0MPC15array5Array4pushGiE(disconnected, idx);
                } else {
                  break _L$2;
                }
              }
            }
          }
          break _L;
        }
        if (c.status === "available") {
          _M0MPC15array5Array4pushGiE(unconnected, idx);
        } else {
          _M0MPC15array5Array4pushGiE(coming_soon, idx);
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const groups = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core24MbtConnectorGroupIndicesE([], 0);
  const empty_cats = [];
  if (needs_attention.len > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(groups, new _M0TP37xmatrix8web__mbt9lib__core24MbtConnectorGroupIndices("Needs attention", _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(needs_attention.buf, 0, needs_attention.len)), false, empty_cats));
  }
  if (connected.len > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(groups, new _M0TP37xmatrix8web__mbt9lib__core24MbtConnectorGroupIndices("Connected", _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(connected.buf, 0, connected.len)), false, empty_cats));
  }
  if (disconnected.len > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(groups, new _M0TP37xmatrix8web__mbt9lib__core24MbtConnectorGroupIndices("Disconnected", _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(disconnected.buf, 0, disconnected.len)), false, empty_cats));
  }
  if (unconnected.len > 0) {
    const cats = new _M0TPB5ArrayGRP37xmatrix8web__mbt9lib__core27MbtConnectorCategoryIndicesE([], 0);
    let _tmp$3 = 0;
    while (true) {
      const cat_idx = _tmp$3;
      if (cat_idx < 7) {
        const bucket = new _M0TPB5ArrayGiE([], 0);
        const _bind$5 = unconnected.len;
        const _bind$6 = unconnected.buf;
        let _tmp$4 = 0;
        while (true) {
          const _ = _tmp$4;
          if (_ < _bind$5) {
            const idx = _bind$6[_];
            if (_M0FP37xmatrix8web__mbt9lib__core23category__matches__kind(cat_idx, (idx >>> 0 < connectors.length ? connectors[idx] : $oob()).kind)) {
              _M0MPC15array5Array4pushGiE(bucket, idx);
            }
            _tmp$4 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (bucket.len > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(cats, new _M0TP37xmatrix8web__mbt9lib__core27MbtConnectorCategoryIndices(_M0FP37xmatrix8web__mbt9lib__core15category__title(cat_idx), _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(bucket.buf, 0, bucket.len))));
        }
        _tmp$3 = cat_idx + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(groups, new _M0TP37xmatrix8web__mbt9lib__core24MbtConnectorGroupIndices("Not connected", _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(unconnected.buf, 0, unconnected.len)), true, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core27MbtConnectorCategoryIndicesE(cats.buf, 0, cats.len))));
  }
  if (coming_soon.len > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(groups, new _M0TP37xmatrix8web__mbt9lib__core24MbtConnectorGroupIndices("Coming soon", _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(coming_soon.buf, 0, coming_soon.len)), false, empty_cats));
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt9lib__core20MbtChecklistItemDataE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt9lib__core24MbtConnectorGroupIndicesE(groups.buf, 0, groups.len));
}
export { _M0FP37xmatrix8web__mbt9lib__core32get__xmatrix__proxy__route__meta as getXMatrixProxyRouteMeta, _M0FP37xmatrix8web__mbt9lib__core31resolve__xmatrix__proxy__target as resolveXMatrixProxyTarget, _M0FP37xmatrix8web__mbt9lib__core22is__abort__error__name as isAbortErrorName, _M0FP37xmatrix8web__mbt9lib__core27is__session__ended__message as isSessionEndedMessage, _M0FP37xmatrix8web__mbt9lib__core20classify__api__error as classifyApiError, _M0FP37xmatrix8web__mbt9lib__core29format__user__facing__problem as formatUserFacingProblem, _M0FP37xmatrix8web__mbt9lib__core25classify__non__api__error as classifyNonApiError, _M0FP37xmatrix8web__mbt9lib__core24broadcast__channel__name as broadcastChannelName, _M0FP37xmatrix8web__mbt9lib__core39format__fallback__broadcast__sender__id as formatFallbackBroadcastSenderId, _M0FP37xmatrix8web__mbt9lib__core33should__deliver__broadcast__event as shouldDeliverBroadcastEvent, _M0FP37xmatrix8web__mbt9lib__core34compute__attributed__share__params as computeAttributedShareParams, _M0FP37xmatrix8web__mbt9lib__core24compute__x__intent__plan as computeXIntentPlan, _M0FP37xmatrix8web__mbt9lib__core32build__public__og__preview__path as buildPublicOgPreviewPath, _M0FP37xmatrix8web__mbt9lib__core27build__public__signup__path as buildPublicSignupPath, _M0FP37xmatrix8web__mbt9lib__core42extract__public__page__summary__candidates as extractPublicPageSummaryCandidates, _M0FP37xmatrix8web__mbt9lib__core42finalize__public__page__summary__paragraph as finalizePublicPageSummaryParagraph, _M0FP37xmatrix8web__mbt9lib__core25public__page__description as publicPageDescription, _M0FP37xmatrix8web__mbt9lib__core22public__page__language as publicPageLanguage, _M0FP37xmatrix8web__mbt9lib__core22extract__request__host as extractRequestHost, _M0FP37xmatrix8web__mbt9lib__core37should__redirect__non__public__reader as shouldRedirectNonPublicReader, _M0FP37xmatrix8web__mbt9lib__core37public__page__legacy__canonical__path as publicPageLegacyCanonicalPath, _M0FP37xmatrix8web__mbt9lib__core26public__page__media__route as publicPageMediaRoute, _M0FP37xmatrix8web__mbt9lib__core35build__public__page__og__card__path as buildPublicPageOgCardPath, _M0FP37xmatrix8web__mbt9lib__core37extract__public__page__image__matches as extractPublicPageImageMatches, _M0FP37xmatrix8web__mbt9lib__core38is__eligible__external__og__image__url as isEligibleExternalOgImageUrl, _M0FP37xmatrix8web__mbt9lib__core17parse__faq__block as parseFaqBlock, _M0FP37xmatrix8web__mbt9lib__core27extract__public__page__faqs as extractPublicPageFaqs, _M0FP37xmatrix8web__mbt9lib__core29build__public__page__json__ld as buildPublicPageJsonLd, _M0FP37xmatrix8web__mbt9lib__core29create__persist__queue__state as createPersistQueueState, _M0FP37xmatrix8web__mbt9lib__core39persist__queue__should__delete__missing as persistQueueShouldDeleteMissing, _M0FP37xmatrix8web__mbt9lib__core24persist__queue__schedule as persistQueueSchedule, _M0FP37xmatrix8web__mbt9lib__core43persist__queue__on__immediate__timer__fired as persistQueueOnImmediateTimerFired, _M0FP37xmatrix8web__mbt9lib__core39persist__queue__on__batch__timer__fired as persistQueueOnBatchTimerFired, _M0FP37xmatrix8web__mbt9lib__core33persist__queue__record__persisted as persistQueueRecordPersisted, _M0FP37xmatrix8web__mbt9lib__core28persist__queue__hold__timers as persistQueueHoldTimers, _M0FP37xmatrix8web__mbt9lib__core30persist__queue__flush__pending as persistQueueFlushPending, _M0FP37xmatrix8web__mbt9lib__core26persist__queue__purge__all as persistQueuePurgeAll, _M0FP37xmatrix8web__mbt9lib__core30persist__queue__purge__channel as persistQueuePurgeChannel, _M0FP37xmatrix8web__mbt9lib__core30persist__queue__cancel__timers as persistQueueCancelTimers, _M0FP37xmatrix8web__mbt9lib__core30compute__relative__time__parts as computeRelativeTimeParts, _M0FP37xmatrix8web__mbt9lib__core26get__problem__copy__static as getProblemCopyStatic, _M0FP37xmatrix8web__mbt9lib__core25format__problem__template as formatProblemTemplate, _M0FP37xmatrix8web__mbt9lib__core22format__problem__count as formatProblemCount, _M0FP37xmatrix8web__mbt9lib__core28format__stalled__turn__title as formatStalledTurnTitle, _M0FP37xmatrix8web__mbt9lib__core39format__stalled__turn__settled__summary as formatStalledTurnSettledSummary, _M0FP37xmatrix8web__mbt9lib__core31split__highlighted__html__lines as splitHighlightedHtmlLines, _M0FP37xmatrix8web__mbt9lib__core25build__traced__line__rows as buildTracedLineRows, _M0FP37xmatrix8web__mbt9lib__core20line__range__offsets as lineRangeOffsets, _M0FP37xmatrix8web__mbt9lib__core20format__duration__ms as formatDurationMs, _M0FP37xmatrix8web__mbt9lib__core30format__inline__trace__summary as formatInlineTraceSummary, _M0FP37xmatrix8web__mbt9lib__core24summarize__trace__header as summarizeTraceHeader, _M0FP37xmatrix8web__mbt9lib__core39match__owned__card__index__for__request as matchOwnedCardIndexForRequest, _M0FP37xmatrix8web__mbt9lib__core21parse__compare__block as parseCompareBlock, _M0FP37xmatrix8web__mbt9lib__core23parse__checklist__block as parseChecklistBlock, _M0FP37xmatrix8web__mbt9lib__core23evaluate__calc__formula as evaluateCalcFormula, _M0FP37xmatrix8web__mbt9lib__core18parse__calc__block as parseCalcBlock, _M0FP37xmatrix8web__mbt9lib__core18parse__poll__block as parsePollBlock, _M0FP37xmatrix8web__mbt9lib__core26is__deferred__human__frame as isDeferredHumanFrame, _M0FP37xmatrix8web__mbt9lib__core26resolve__human__packet__ms as resolveHumanPacketMs, _M0FP37xmatrix8web__mbt9lib__core28create__human__packet__state as createHumanPacketState, _M0FP37xmatrix8web__mbt9lib__core19human__packet__push as humanPacketPush, _M0FP37xmatrix8web__mbt9lib__core19human__packet__take as humanPacketTake, _M0FP37xmatrix8web__mbt9lib__core22human__packet__dispose as humanPacketDispose, _M0FP37xmatrix8web__mbt9lib__core29plan__hub__transport__attempt as planHubTransportAttempt, _M0FP37xmatrix8web__mbt9lib__core29decide__hub__renewal__outcome as decideHubRenewalOutcome, _M0FP37xmatrix8web__mbt9lib__core23decide__hub__hop__error as decideHubHopError, _M0FP37xmatrix8web__mbt9lib__core26decide__hub__hop__response as decideHubHopResponse, _M0FP37xmatrix8web__mbt9lib__core28parse__connector__repl__cell as parseConnectorReplCell, _M0FP37xmatrix8web__mbt9lib__core25classify__evaluated__meta as classifyEvaluatedMeta, _M0FP37xmatrix8web__mbt9lib__core25compute__tabular__columns as computeTabularColumns, _M0FP37xmatrix8web__mbt9lib__core31format__scalar__preview__string as formatScalarPreviewString, _M0FP37xmatrix8web__mbt9lib__core37format__scalar__preview__object__keys as formatScalarPreviewObjectKeys, _M0FP37xmatrix8web__mbt9lib__core30format__scalar__preview__array as formatScalarPreviewArray, _M0FP37xmatrix8web__mbt9lib__core38format__compact__flat__record__summary as formatCompactFlatRecordSummary, _M0FP37xmatrix8web__mbt9lib__core31parse__connector__receipt__body as parseConnectorReceiptBody, _M0FP37xmatrix8web__mbt9lib__core17guide__base__path as guideBasePath, _M0FP37xmatrix8web__mbt9lib__core27parse__guide__front__matter as parseGuideFrontMatter, _M0FP37xmatrix8web__mbt9lib__core36extract__guide__body__after__heading as extractGuideBodyAfterHeading, _M0FP37xmatrix8web__mbt9lib__core26resolve__guide__slug__file as resolveGuideSlugFile, _M0FP37xmatrix8web__mbt9lib__core26rewrite__guide__link__href as rewriteGuideLinkHref, _M0FP37xmatrix8web__mbt9lib__core33get__connector__agent__use__cases as getConnectorAgentUseCases, _M0FP37xmatrix8web__mbt9lib__core25order__connector__indices as orderConnectorIndices, _M0FP37xmatrix8web__mbt9lib__core25group__connector__indices as groupConnectorIndices }
//# sourceMappingURL=lib_core.js.map
