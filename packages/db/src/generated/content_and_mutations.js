// Generated from packages/db/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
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
function _M0TP37xmatrix7db__mbt23content__and__mutations9GateError(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.code = param1;
  this.status = param2;
  this.message = param3;
  this.retryable = param4;
}
function _M0TP37xmatrix7db__mbt23content__and__mutations26MutableMessageAuthDecision(param0, param1, param2, param3) {
  this.decision = param0;
  this.code = param1;
  this.status = param2;
  this.message = param3;
}
function _M0TP37xmatrix7db__mbt23content__and__mutations17PagePrimaryAuthor(param0, param1) {
  this.kind = param0;
  this.id = param1;
}
function _M0TP37xmatrix7db__mbt23content__and__mutations25CrossChannelAgentDecision(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.code = param1;
  this.status = param2;
  this.message = param3;
  this.detail = param4;
}
function _M0TP37xmatrix7db__mbt23content__and__mutations22CutoverConfirmDecision(param0, param1) {
  this.confirmed = param0;
  this.content_revision = param1;
}
function _M0TP37xmatrix7db__mbt23content__and__mutations17ContentBasicScope(param0, param1, param2) {
  this.ok = param0;
  this.kind = param1;
  this.target_id = param2;
}
function _M0TP37xmatrix7db__mbt23content__and__mutations21MultipartPartDecision(param0, param1, param2, param3, param4, param5) {
  this.ok = param0;
  this.noop = param1;
  this.code = param2;
  this.status = param3;
  this.message = param4;
  this.retryable = param5;
}
function _M0TP37xmatrix7db__mbt23content__and__mutations21ClaimDecisionKeyParts(param0, param1, param2) {
  this.ok = param0;
  this.encoded_scope = param1;
  this.checksum = param2;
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
var _M0FPB21int64__to__string__js = (num, radix) => BigInt.asIntN(64, num).toString(radix);
function _M0TPB4IterGUsRPB5ArrayGRPC14json4JsonEEE(param0, param1) {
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
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRPC14json4JsonE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGbE(param0, param1) {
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
function _M0TPB3MapGsbE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB5EntryGsRPB5ArrayGiEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRPB5ArrayGRPC14json4JsonEE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGibE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRPB3MapGsRPC14json4JsonEE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB12MutArrayViewGUsdEE(param0, param1, param2) {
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
function _M0TP37xmatrix7db__mbt23content__and__mutations14JsonGateResult(param0, param1, param2, param3, param4, param5) {
  this.ok = param0;
  this.json = param1;
  this.code = param2;
  this.status = param3;
  this.message = param4;
  this.retryable = param5;
}
function _M0DTPB6ResultGsRP37xmatrix7db__mbt23content__and__mutations14JsonGateResultE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGsRP37xmatrix7db__mbt23content__and__mutations14JsonGateResultE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGsRP37xmatrix7db__mbt23content__and__mutations14JsonGateResultE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGsRP37xmatrix7db__mbt23content__and__mutations14JsonGateResultE2Ok.prototype.$tag = 1;
function $i64_trunc_f64(a) {
  if (Number.isNaN(a)) return 0n;
  if (a >= 9223372036854775807) return 9223372036854775807n;
  if (a <= -9223372036854775808) return 9223372036854775808n;
  return BigInt.asUintN(64, BigInt(Math.trunc(a)));
}
function _M0TPB5ArrayGUsdEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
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
function _M0TPB5ArrayGUiiEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGiEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUibEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGRPC14json4JsonEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix7db__mbt23content__and__mutations12BilledAuthor(param0, param1) {
  this.owner_user_id = param0;
  this.name = param1;
}
function _M0TPB9ArrayViewGUssEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix7db__mbt23content__and__mutations21AgentAppendMembership(param0, param1) {
  this.owner_is_member = param0;
  this.caller_may_launch = param1;
}
function _M0TPB5ArrayGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRange(param0, param1) {
  this.start = param0;
  this.end = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix7db__mbt23content__and__mutations22DocumentBlocksReadPlan(param0, param1, param2, param3) {
  this.mode = param0;
  this.query_name = param1;
  this.forward = param2;
  this.fetch_limit = param3;
}
function _M0TP37xmatrix7db__mbt23content__and__mutations23ConnectorEventRoutePlan(param0, param1, param2, param3, param4, param5, param6) {
  this.ok = param0;
  this.code = param1;
  this.status = param2;
  this.message = param3;
  this.room_provider = param4;
  this.bounded = param5;
  this.has_chat = param6;
}
function _M0TP37xmatrix7db__mbt23content__and__mutations17SpaceFeedRefsPlan(param0, param1) {
  this.refs = param0;
  this.limit = param1;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS283GUsRPB5ArrayGRPC14json4JsonEEE = 0;
var _M0MPB4Iter4nextN6constrS284GUsRPB5ArrayGRPC14json4JsonEEE = 0;
var _M0MPB4Iter4IterN6constrS303GUsRPB5ArrayGRPC14json4JsonEEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1688 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1689 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1690 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1691 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1692 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1693 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1694 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1695 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1696 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1697 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1698 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1699 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1700 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1701 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1702 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1703 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1704 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1705 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1706 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1707 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1708 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1709 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1710 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1711 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1712 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1713 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1714 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1715 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1716 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1717 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1718 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1719 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1720 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1721 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1722 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1723 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1724 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1725 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1726 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1727 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1728 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1729 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1730 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1731 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1732 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1733 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1734 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1735 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1736 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1737 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1738 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1739 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1740 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1741 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1742 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1743 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1744 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1745 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1746 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1747 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1748 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS1688, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1689, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1690, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1691, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1692, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1693, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1694, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1695, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1696, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1697, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1698, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1699, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1700, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1701, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1702, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1703, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1704, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1705, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1706, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1707, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1708, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1709, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1710, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1711, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1712, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1713, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1714, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1715, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1716, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1717, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1718, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1719, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1720, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1721, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1722, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1723, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1724, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1725, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1726, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1727, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1728, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1729, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1730, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1731, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1732, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1733, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1734, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1735, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1736, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1737, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1738, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1739, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1740, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1741, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1742, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1743, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1744, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1745, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1746, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1747, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1748];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS1914 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS2213 = 0n;
var _M0FP37xmatrix7db__mbt23content__and__mutations24mbt__json__sentinel__key = "\u0000$xm";
var _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743 = new _M0TP37xmatrix7db__mbt23content__and__mutations9GateError(true, "", 200, "", false);
var _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN6recordS4216 = new _M0TP37xmatrix7db__mbt23content__and__mutations26MutableMessageAuthDecision("allow", "", 200, "");
var _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN6recordS4217 = new _M0TP37xmatrix7db__mbt23content__and__mutations26MutableMessageAuthDecision("need_admin", "message_not_editable", 409, "System and app blocks cannot be removed collaboratively");
var _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN6recordS4218 = new _M0TP37xmatrix7db__mbt23content__and__mutations26MutableMessageAuthDecision("need_admin", "forbidden", 403, "Principal cannot mutate this message");
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FPC28internal7strconv17parse__scientificN8exp__numS1786 = 0n;
var _M0FP37xmatrix7db__mbt23content__and__mutations36plan__resume__model__selection__jsonN6constrS2940 = "";
var _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__strN6constrS2994 = "true";
var _M0FP37xmatrix7db__mbt23content__and__mutations31classify__switch__target__stateN6constrS3159 = "sleeping";
var _M0FP37xmatrix7db__mbt23content__and__mutations31classify__switch__target__stateN6constrS3160 = "interrupted";
var _M0FP37xmatrix7db__mbt23content__and__mutations37parse__pending__switch__receipt__jsonN6constrS3165 = "effort";
var _M0FP37xmatrix7db__mbt23content__and__mutations26is__candidate__signed__outN6constrS3184 = "signed_in";
var _M0FP37xmatrix7db__mbt23content__and__mutations26is__candidate__signed__outN6constrS3185 = "signed_out";
var _M0FP37xmatrix7db__mbt23content__and__mutations27check__page__blocks__limitsN6constrS3325 = "block_body_exceeds_safety_limit";
var _M0FP37xmatrix7db__mbt23content__and__mutations36resolve__primary__page__author__jsonN6recordS3663 = new _M0TP37xmatrix7db__mbt23content__and__mutations17PagePrimaryAuthor("user", "system");
var _M0FP37xmatrix7db__mbt23content__and__mutations34project__norn__channel__work__jsonN6constrS3868 = "running";
var _M0FP37xmatrix7db__mbt23content__and__mutations38project__norn__holding__programs__jsonN6constrS4092 = "hold";
var _M0FP37xmatrix7db__mbt23content__and__mutations34build__replier__presentation__jsonN6constrS4403 = "agent";
var _M0FP37xmatrix7db__mbt23content__and__mutations28check__sequence__reservationN6constrS4470 = "committed";
var _M0FP37xmatrix7db__mbt23content__and__mutations39validate__cross__channel__agent__appendN6recordS4494 = new _M0TP37xmatrix7db__mbt23content__and__mutations25CrossChannelAgentDecision(false, "agent_run_forbidden", 403, "agent_run_forbidden", "cross_space");
var _M0FP37xmatrix7db__mbt23content__and__mutations39validate__cross__channel__agent__appendN6recordS4495 = new _M0TP37xmatrix7db__mbt23content__and__mutations25CrossChannelAgentDecision(false, "agent_run_forbidden", 403, "agent_run_forbidden", "execution_cancelled");
var _M0FP37xmatrix7db__mbt23content__and__mutations39validate__cross__channel__agent__appendN6recordS4496 = new _M0TP37xmatrix7db__mbt23content__and__mutations25CrossChannelAgentDecision(false, "channel_not_found", 404, "channel_not_found", "");
var _M0FP37xmatrix7db__mbt23content__and__mutations39validate__cross__channel__agent__appendN6recordS4497 = new _M0TP37xmatrix7db__mbt23content__and__mutations25CrossChannelAgentDecision(true, "", 200, "", "");
var _M0FP37xmatrix7db__mbt23content__and__mutations24decide__cutover__confirmN6recordS4654 = new _M0TP37xmatrix7db__mbt23content__and__mutations22CutoverConfirmDecision(false, 0);
var _M0FP37xmatrix7db__mbt23content__and__mutations24decide__cutover__confirmN6recordS4655 = new _M0TP37xmatrix7db__mbt23content__and__mutations22CutoverConfirmDecision(false, 0);
var _M0FP37xmatrix7db__mbt23content__and__mutations33map__document__comment__row__jsonN6constrS4668 = "document";
var _M0FP37xmatrix7db__mbt23content__and__mutations28parse__content__basic__scopeN6recordS4794 = new _M0TP37xmatrix7db__mbt23content__and__mutations17ContentBasicScope(false, "", "");
var _M0FP37xmatrix7db__mbt23content__and__mutations33decide__multipart__part__parallelN6recordS4887 = new _M0TP37xmatrix7db__mbt23content__and__mutations21MultipartPartDecision(false, false, "multipart_upload_conflict", 409, "the intent's multipart upload changed", false);
var _M0FP37xmatrix7db__mbt23content__and__mutations35decide__multipart__part__sequentialN6recordS4907 = new _M0TP37xmatrix7db__mbt23content__and__mutations21MultipartPartDecision(false, false, "multipart_upload_conflict", 409, "the intent's multipart upload changed", false);
var _M0FP37xmatrix7db__mbt23content__and__mutations35decide__multipart__part__sequentialN6recordS4908 = new _M0TP37xmatrix7db__mbt23content__and__mutations21MultipartPartDecision(true, true, "", 200, "", false);
var _M0FP37xmatrix7db__mbt23content__and__mutations35decide__multipart__part__sequentialN6recordS4909 = new _M0TP37xmatrix7db__mbt23content__and__mutations21MultipartPartDecision(true, false, "", 200, "", false);
var _M0FP37xmatrix7db__mbt23content__and__mutations35parse__claim__decision__object__keyN6recordS4943 = new _M0TP37xmatrix7db__mbt23content__and__mutations21ClaimDecisionKeyParts(false, "", "");
var _M0FP37xmatrix7db__mbt23content__and__mutations35parse__claim__decision__object__keyN6recordS4944 = new _M0TP37xmatrix7db__mbt23content__and__mutations21ClaimDecisionKeyParts(false, "", "");
var _M0FP37xmatrix7db__mbt23content__and__mutations35parse__claim__decision__object__keyN6recordS4945 = new _M0TP37xmatrix7db__mbt23content__and__mutations21ClaimDecisionKeyParts(false, "", "");
var _M0FP37xmatrix7db__mbt23content__and__mutations35parse__claim__decision__object__keyN6recordS4946 = new _M0TP37xmatrix7db__mbt23content__and__mutations21ClaimDecisionKeyParts(false, "", "");
var _M0FP37xmatrix7db__mbt23content__and__mutations45project__app__oauth__event__connections__jsonN6constrS5673 = "configured";
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGUsdEEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGUsdEEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(dst, dst_offset, src, src_offset, blit_len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPC14byte4Byte7to__hexN14to__hex__digitS242(i) {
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
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS242((b / 16 | 0) & 255));
  if (16 === 0) {
    $panic();
  }
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS242((b % 16 | 0) & 255));
  const _p = _self;
  return _p.val;
}
function _M0IP016_24default__implPB2Eq10not__equalGOsE(x, y) {
  return !_M0IPC16option6OptionPB2Eq5equalGsE(x, y);
}
function _M0IP016_24default__implPB7Compare2ltGsE(x, y) {
  return _M0IPC16string6StringPB7Compare7compare(x, y) < 0;
}
function _M0IP016_24default__implPB7Compare2gtGsE(x, y) {
  return _M0IPC16string6StringPB7Compare7compare(x, y) > 0;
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
function _M0MPB4Iter4nextGUsRPB5ArrayGRPC14json4JsonEEE(self) {
  const _func = self.f;
  const result = _func();
  const _bind = self.size_hint;
  if (result === undefined) {
    self.size_hint = _M0MPB4Iter4nextN6constrS284GUsRPB5ArrayGRPC14json4JsonEEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS283GUsRPB5ArrayGRPC14json4JsonEEE;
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
function _M0MPB4Iter4IterGUsRPB5ArrayGRPC14json4JsonEEE(f, size_hint) {
  let size_hint$2;
  if (size_hint === undefined) {
    size_hint$2 = undefined;
  } else {
    const _Some = size_hint;
    const _n = _Some;
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS303GUsRPB5ArrayGRPC14json4JsonEEE;
  }
  return new _M0TPB4IterGUsRPB5ArrayGRPC14json4JsonEEE(f, size_hint$2);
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
function _M0MPC15array5Array8capacityGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array7reallocGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(self, self.len + 1 | 0);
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
function _M0MPC15array10FixedArray11from__arrayGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(array) {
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
function _M0MPC15array5Array20unsafe__make__uninitGiE(len) {
  return new _M0TPB5ArrayGiE(new Array(len), len);
}
function _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(len) {
  return new _M0TPB5ArrayGRPC14json4JsonE(new Array(len), len);
}
function _M0MPC15array5Array20unsafe__make__uninitGbE(len) {
  return new _M0TPB5ArrayGbE(new Array(len), len);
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
function _M0FPB8new__mapGsbE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsbE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGibE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGibE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0MPB3Map15set__with__hashGsRPB5ArrayGiEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB5ArrayGiEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB5ArrayGiEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRPB5ArrayGRPC14json4JsonEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB5ArrayGRPC14json4JsonEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB5ArrayGRPC14json4JsonEE(_bind$2, _bind$3, psl, hash, key, value);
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
function _M0MPB3Map15set__with__hashGsRPB3MapGsRPC14json4JsonEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB3MapGsRPC14json4JsonEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB3MapGsRPC14json4JsonEE(_bind$2, _bind$3, psl, hash, key, value);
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
function _M0MPB3Map3setGsRPB5ArrayGiEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGiEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGRPC14json4JsonEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGRPC14json4JsonEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGibE(self, key, value) {
  _M0MPB3Map15set__with__hashGibE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB3MapGsRPC14json4JsonEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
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
  const m = _M0FPB8new__mapGssE(capacity$2);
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
function _M0MPB3Map3MapGsRPB5ArrayGRPC14json4JsonEE(arr, capacity) {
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
      _M0MPB3Map3setGsRPB5ArrayGRPC14json4JsonEE(m, e._0, e._1);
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
function _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(arr, capacity) {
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
      _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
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
function _M0MPB3Map3getGsRPB5ArrayGRPC14json4JsonEE(self, key) {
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
function _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(self, key) {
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
function _M0MPB3Map8containsGssE(self, key) {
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
function _M0MPB3Map8containsGibE(self, key) {
  const hash = _M0IPC13int3IntPB4Hash4hash(key);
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
function _M0MPB3Map6removeGsRPC14json4JsonE(self, key) {
  _M0MPB3Map18remove__with__hashGsRPC14json4JsonE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map4iterGsRPC14json4JsonE(self) {
  const curr_entry = new _M0TPB8MutLocalGORPB5EntryGsRPC14json4JsonEE(self.head);
  const len = self.size;
  const remaining = new _M0TPB8MutLocalGiE(len);
  return _M0MPB4Iter4IterGUsRPB5ArrayGRPC14json4JsonEEE(() => {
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
  return _M0MPB4Iter4nextGUsRPB5ArrayGRPC14json4JsonEEE(self);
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
function _M0IPC16double6DoublePB4Show10to__string(self) {
  return String(self);
}
function _M0MPC15array12MutArrayView4swapGUsdEE(arr, i, j) {
  const temp = arr.buf[arr.start + i | 0];
  arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
  arr.buf[arr.start + j | 0] = temp;
}
function _M0MPC15array12MutArrayView5sliceGUsdEE(arr, start, end) {
  const _bind = arr.end - arr.start | 0;
  if (start < 0 || (start > end || end > _bind)) {
    $panic();
  }
  return new _M0TPB12MutArrayViewGUsdEE(arr.buf, start + arr.start | 0, end + arr.start | 0);
}
function _M0MPC15array12MutArrayView14rev__in__placeGUsdEE(arr) {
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
function _M0FPB23fixed__bubble__sort__byGUsdEE(arr, cmp) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGUsdEE(arr, j, j - 1 | 0);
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
function _M0FPB24fixed__choose__pivot__byN7sort__2S1463GUsdEE(_env, a, b) {
  const swaps = _env._2;
  const cmp = _env._1;
  const arr = _env._0;
  if (cmp(arr.buf[arr.start + a | 0], arr.buf[arr.start + b | 0]) > 0) {
    _M0MPC15array12MutArrayView4swapGUsdEE(arr, a, b);
    swaps.val = swaps.val + 1 | 0;
    return;
  } else {
    return;
  }
}
function _M0FPB24fixed__choose__pivot__byN7sort__3S1464GUsdEE(_env, a, b, c) {
  _M0FPB24fixed__choose__pivot__byN7sort__2S1463GUsdEE(_env, a, b);
  _M0FPB24fixed__choose__pivot__byN7sort__2S1463GUsdEE(_env, b, c);
  _M0FPB24fixed__choose__pivot__byN7sort__2S1463GUsdEE(_env, a, b);
}
function _M0FPB24fixed__choose__pivot__byGUsdEE(arr, cmp) {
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
      _M0FPB24fixed__choose__pivot__byN7sort__3S1464GUsdEE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S1464GUsdEE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S1464GUsdEE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB24fixed__choose__pivot__byN7sort__3S1464GUsdEE(_env, a, b, c);
  }
  if (swaps.val === 12) {
    _M0MPC15array12MutArrayView14rev__in__placeGUsdEE(arr);
    return { _0: (len - b | 0) - 1 | 0, _1: true };
  } else {
    return { _0: b, _1: swaps.val === 0 };
  }
}
function _M0FPB21fixed__sift__down__byGUsdEE(arr, index, cmp) {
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
      _M0MPC15array12MutArrayView4swapGUsdEE(arr, index$2, child$2);
      _tmp = child$2;
      _tmp$2 = (Math.imul(child$2, 2) | 0) + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB21fixed__heap__sort__byGUsdEE(arr, cmp) {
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
      _M0FPB21fixed__sift__down__byGUsdEE(arr, i, cmp);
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
      _M0MPC15array12MutArrayView4swapGUsdEE(arr, 0, i);
      _M0FPB21fixed__sift__down__byGUsdEE(_M0MPC15array12MutArrayView5sliceGUsdEE(arr, 0, i), 0, cmp);
      _tmp$3 = i - 1 | 0;
      _tmp$4 = i > 1;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB20fixed__partition__byGUsdEE(arr, cmp, pivot_index) {
  _M0MPC15array12MutArrayView4swapGUsdEE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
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
          _M0MPC15array12MutArrayView4swapGUsdEE(arr, i, j);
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
      _M0MPC15array12MutArrayView4swapGUsdEE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
      return { _0: i, _1: partitioned };
    }
  }
}
function _M0FPB28fixed__try__bubble__sort__byGUsdEE(arr, cmp) {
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
          _M0MPC15array12MutArrayView4swapGUsdEE(arr, j, j - 1 | 0);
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
function _M0FPB22fixed__quick__sort__byGUsdEE(arr, cmp, pred, limit) {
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
        _M0FPB23fixed__bubble__sort__byGUsdEE(arr$2, cmp);
      }
      return undefined;
    }
    if (limit$2 === 0) {
      _M0FPB21fixed__heap__sort__byGUsdEE(arr$2, cmp);
      return undefined;
    }
    const _bind = _M0FPB24fixed__choose__pivot__byGUsdEE(arr$2, cmp);
    const _pivot_index = _bind._0;
    const _likely_sorted = _bind._1;
    if (was_partitioned && (balanced && _likely_sorted)) {
      if (_M0FPB28fixed__try__bubble__sort__byGUsdEE(arr$2, cmp)) {
        return undefined;
      }
    }
    const _bind$2 = _M0FPB20fixed__partition__byGUsdEE(arr$2, cmp, _pivot_index);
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
        _tmp$2 = _M0MPC15array12MutArrayView5sliceGUsdEE(arr$2, i, len);
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
    const left = _M0MPC15array12MutArrayView5sliceGUsdEE(arr$2, 0, _pivot);
    const right = _M0MPC15array12MutArrayView5sliceGUsdEE(arr$2, _pivot + 1 | 0, len);
    if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
      _M0FPB22fixed__quick__sort__byGUsdEE(left, cmp, pred$2, limit$3);
      _tmp = limit$3;
      _tmp$2 = right;
      _tmp$3 = arr$2.buf[arr$2.start + _pivot | 0];
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    } else {
      _M0FPB22fixed__quick__sort__byGUsdEE(right, cmp, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
      _tmp = limit$3;
      _tmp$2 = left;
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    }
  }
}
function _M0MPC15array12MutArrayView8sort__byGUsdEE(self, cmp) {
  _M0FPB22fixed__quick__sort__byGUsdEE(self, cmp, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
}
function _M0MPC15array5Array8sort__byGUsdEE(self, cmp) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView8sort__byGUsdEE(new _M0TPB12MutArrayViewGUsdEE(self.buf, 0, _bind), cmp);
}
function _M0MPC15array5Array4makeGiE(len, elem) {
  const arr = _M0MPC15array5Array20unsafe__make__uninitGiE(len);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      arr.buf[i] = elem;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return arr;
}
function _M0MPC15array5Array4makeGbE(len, elem) {
  const arr = _M0MPC15array5Array20unsafe__make__uninitGbE(len);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      arr.buf[i] = elem;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return arr;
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS1786, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS1914;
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
    return _M0FPC14json12checked__mulN6constrS2213;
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
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(_vec, value$2);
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
    _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(vec, value);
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
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(cache, "\n");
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
          const _bind$2 = _M0MPB4Iter4nextGUsRPB5ArrayGRPC14json4JsonEEE(_iterator);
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
            _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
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
            _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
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
function _M0FP37xmatrix7db__mbt23content__and__mutations16is__ascii__alpha(c) {
  return c >= 65 && c <= 90 || c >= 97 && c <= 122;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations16is__ascii__alnum(c) {
  return c >= 48 && c <= 57 || _M0FP37xmatrix7db__mbt23content__and__mutations16is__ascii__alpha(c);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations15is__ident__char(c) {
  return _M0FP37xmatrix7db__mbt23content__and__mutations16is__ascii__alnum(c) || (c === 95 || c === 45);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations27is__valid__managed__ws__key(s) {
  const len = s.length;
  if (len < 1 || len > 128) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!_M0FP37xmatrix7db__mbt23content__and__mutations15is__ident__char(c) && c !== 58) {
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
function _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner(code, status, message, retryable) {
  return new _M0TP37xmatrix7db__mbt23content__and__mutations14JsonGateResult(false, "", code, status, message, retryable);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations10is__js__ws(c) {
  return c === 32 || (c === 9 || (c === 10 || (c === 13 || (c === 11 || (c === 12 || (c === 160 || (c === 5760 || (c === 8232 || (c === 8233 || (c === 8239 || (c === 8287 || (c === 12288 || (c === 65279 || c >= 8192 && c <= 8202)))))))))))));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(s, start, end) {
  const len = s.length;
  const a = start < 0 ? 0 : start > len ? len : start;
  const b = end < a ? a : end > len ? len : end;
  return a === 0 && b === len ? s : s.substring(a, b);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
      _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(s, start, end);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations22validate__reborn__text(v, code) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        let _tmp;
        if (_s.length === 0) {
          _tmp = true;
        } else {
          let _tmp$2;
          const _p = _M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(_s);
          if (!(_s === _p)) {
            _tmp$2 = true;
          } else {
            _tmp$2 = _s.length > 300;
          }
          _tmp = _tmp$2;
        }
        if (_tmp) {
          return new _M0DTPB6ResultGsRP37xmatrix7db__mbt23content__and__mutations14JsonGateResultE3Err(_M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner(code, 400, code, false));
        } else {
          return new _M0DTPB6ResultGsRP37xmatrix7db__mbt23content__and__mutations14JsonGateResultE2Ok(_s);
        }
      } else {
        break _L;
      }
    }
  }
  return new _M0DTPB6ResultGsRP37xmatrix7db__mbt23content__and__mutations14JsonGateResultE3Err(_M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner(code, 400, code, false));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner(code, status, message, retryable) {
  return new _M0TP37xmatrix7db__mbt23content__and__mutations9GateError(false, code, status, message, retryable);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations31validate__reborn__bounded__text(value, code) {
  if (value === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner(code, 400, code, false);
  } else {
    const _Some = value;
    const _s = _Some;
    return _s.length > 0 && (_s === _M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(_s) && _s.length <= 300) ? _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743 : _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner(code, 400, code, false);
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations18has__control__char(s) {
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c <= 31 || c === 127) {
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
function _M0FP37xmatrix7db__mbt23content__and__mutations21is__ascii__hex__lower(c) {
  return c >= 48 && c <= 57 || c >= 97 && c <= 102;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations17is__hex__lower__n(s, n) {
  if (s.length !== n) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if (!_M0FP37xmatrix7db__mbt23content__and__mutations21is__ascii__hex__lower(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(json) {
  return new _M0TP37xmatrix7db__mbt23content__and__mutations14JsonGateResult(true, json, "", 200, "", false);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(m) {
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(m, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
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
function _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(s) {
  return new _M0DTPC14json4Json6String(s);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations17is__sentinel__obj(m) {
  return m.size === 1 && _M0MPB3Map8containsGsRPC14json4JsonE(m, _M0FP37xmatrix7db__mbt23content__and__mutations24mbt__json__sentinel__key);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(a) {
  return new _M0DTPC14json4Json5Array(a);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations21clean__sentinel__json(v) {
  switch (v.$tag) {
    case 6: {
      const _Object = v;
      const _m = _Object._0;
      if (_M0FP37xmatrix7db__mbt23content__and__mutations17is__sentinel__obj(_m)) {
        return v;
      }
      const _bind = [];
      const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
      while (true) {
        const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$2 === undefined) {
          break;
        } else {
          const _Some = _bind$2;
          const _x = _Some;
          const _k = _x._0;
          const _val = _x._1;
          if (_val.$tag === 6) {
            const _Object$2 = _val;
            const _sub = _Object$2._0;
            if (_sub.size === 1 && _M0IPC16option6OptionPB2Eq5equalGRPC14json4JsonE(_M0MPB3Map3getGsRPC14json4JsonE(_sub, _M0FP37xmatrix7db__mbt23content__and__mutations24mbt__json__sentinel__key), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("u"))) {
              continue;
            } else {
              _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _M0FP37xmatrix7db__mbt23content__and__mutations21clean__sentinel__json(_val));
            }
          } else {
            _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _M0FP37xmatrix7db__mbt23content__and__mutations21clean__sentinel__json(_val));
          }
          continue;
        }
      }
      return _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out);
    }
    case 5: {
      const _Array = v;
      const _a = _Array._0;
      const _p = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(_a.len);
      const _p$2 = _a.len;
      const _p$3 = _a.buf;
      let _tmp = 0;
      while (true) {
        const _p$4 = _tmp;
        if (_p$4 < _p$2) {
          const _p$5 = _p$3[_p$4];
          const _p$6 = _M0FP37xmatrix7db__mbt23content__and__mutations21clean__sentinel__json(_p$5);
          _p.buf[_p$4] = _p$6;
          _tmp = _p$4 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_p);
    }
    default: {
      return v;
    }
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__any(raw) {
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
  let unwrapped;
  if (parsed.$tag === 6) {
    const _Object = parsed;
    const _env = _Object._0;
    if (_env.size === 1) {
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_env, "v");
      if (_bind === undefined) {
        unwrapped = parsed;
      } else {
        const _Some = _bind;
        unwrapped = _Some;
      }
    } else {
      unwrapped = parsed;
    }
  } else {
    unwrapped = parsed;
  }
  if (unwrapped.$tag === 6) {
    const _Object = unwrapped;
    const _m = _Object._0;
    return _M0FP37xmatrix7db__mbt23content__and__mutations17is__sentinel__obj(_m) ? undefined : _M0FP37xmatrix7db__mbt23content__and__mutations21clean__sentinel__json(unwrapped);
  } else {
    return _M0FP37xmatrix7db__mbt23content__and__mutations21clean__sentinel__json(unwrapped);
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(raw) {
  _L: {
    const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__any(raw);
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
function _M0FP37xmatrix7db__mbt23content__and__mutations36validate__retained__repo__pool__json(metadata_json) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(metadata_json);
  let metadata;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok("null");
  } else {
    const _Some = _bind;
    metadata = _Some;
  }
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(metadata, "repoPool");
  if (_bind$2 === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok("null");
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _pool = _Object._0;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_pool);
      while (true) {
        const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$3 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$3;
          const _x$2 = _Some$2;
          const _k = _x$2._0;
          let _tmp;
          const _p = "repoIdentity";
          if (!(_k === _p)) {
            let _tmp$2;
            const _p$2 = "repoKeyId";
            if (!(_k === _p$2)) {
              const _p$3 = "slotId";
              _tmp$2 = !(_k === _p$3);
            } else {
              _tmp$2 = false;
            }
            _tmp = _tmp$2;
          } else {
            _tmp = false;
          }
          if (_tmp) {
            return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("registration_reborn_repo_pool_invalid", 409, "registration_reborn_repo_pool_invalid", false);
          }
          continue;
        }
      }
      const _bind$3 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_pool, "repoIdentity");
      let repo_identity;
      if (_bind$3 === undefined) {
        return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("registration_reborn_repo_pool_invalid", 409, "registration_reborn_repo_pool_invalid", false);
      } else {
        const _Some$2 = _bind$3;
        repo_identity = _Some$2;
      }
      const trimmed = _M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(repo_identity);
      const repo_key_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_pool, "repoKeyId"), "");
      const slot_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_pool, "slotId"), "");
      if (trimmed.length === 0 || (repo_identity.length > 1000 || (_M0FP37xmatrix7db__mbt23content__and__mutations18has__control__char(repo_identity) || (!_M0FP37xmatrix7db__mbt23content__and__mutations17is__hex__lower__n(repo_key_id, 64) || !_M0FP37xmatrix7db__mbt23content__and__mutations17is__hex__lower__n(slot_id, 32))))) {
        return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("registration_reborn_repo_pool_invalid", 409, "registration_reborn_repo_pool_invalid", false);
      }
      const _bind$4 = [];
      const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "repoIdentity", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(trimmed));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "repoKeyId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(repo_key_id));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "slotId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(slot_id));
      return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
    } else {
      return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("registration_reborn_repo_pool_invalid", 409, "registration_reborn_repo_pool_invalid", false);
    }
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations35validate__continuation__input__json(raw_json) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(raw_json);
  let raw;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_registration_reborn", 400, "invalid_registration_reborn", false);
  } else {
    const _Some = _bind;
    raw = _Some;
  }
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(raw, "preferredRuntimeModel");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _p = _String._0;
      let _tmp;
      const _p$2 = _M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(_p);
      if (!(_p === _p$2)) {
        _tmp = true;
      } else {
        _tmp = _p.length > 160 || _M0FP37xmatrix7db__mbt23content__and__mutations18has__control__char(_p);
      }
      if (_tmp) {
        return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_registration_reborn", 400, "invalid_registration_reborn", false);
      }
    } else {
      return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_registration_reborn", 400, "invalid_registration_reborn", false);
    }
  }
  const _bind$3 = _M0FP37xmatrix7db__mbt23content__and__mutations22validate__reborn__text(_M0MPB3Map3getGsRPC14json4JsonE(raw, "commandId"), "invalid_registration_reborn");
  let command_id;
  if (_bind$3.$tag === 1) {
    const _Ok = _bind$3;
    command_id = _Ok._0;
  } else {
    const _Err = _bind$3;
    const _e = _Err._0;
    return _e;
  }
  const _bind$4 = _M0FP37xmatrix7db__mbt23content__and__mutations22validate__reborn__text(_M0MPB3Map3getGsRPC14json4JsonE(raw, "actorUserId"), "invalid_registration_reborn");
  let actor_user_id;
  if (_bind$4.$tag === 1) {
    const _Ok = _bind$4;
    actor_user_id = _Ok._0;
  } else {
    const _Err = _bind$4;
    const _e = _Err._0;
    return _e;
  }
  const _bind$5 = _M0FP37xmatrix7db__mbt23content__and__mutations22validate__reborn__text(_M0MPB3Map3getGsRPC14json4JsonE(raw, "channelId"), "invalid_registration_reborn");
  let channel_id;
  if (_bind$5.$tag === 1) {
    const _Ok = _bind$5;
    channel_id = _Ok._0;
  } else {
    const _Err = _bind$5;
    const _e = _Err._0;
    return _e;
  }
  const _bind$6 = _M0FP37xmatrix7db__mbt23content__and__mutations22validate__reborn__text(_M0MPB3Map3getGsRPC14json4JsonE(raw, "sourceMessageId"), "invalid_registration_reborn");
  let source_message_id;
  if (_bind$6.$tag === 1) {
    const _Ok = _bind$6;
    source_message_id = _Ok._0;
  } else {
    const _Err = _bind$6;
    const _e = _Err._0;
    return _e;
  }
  const _bind$7 = _M0FP37xmatrix7db__mbt23content__and__mutations22validate__reborn__text(_M0MPB3Map3getGsRPC14json4JsonE(raw, "sourceInstanceId"), "invalid_registration_reborn");
  let source_instance_id;
  if (_bind$7.$tag === 1) {
    const _Ok = _bind$7;
    source_instance_id = _Ok._0;
  } else {
    const _Err = _bind$7;
    const _e = _Err._0;
    return _e;
  }
  const _bind$8 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "commandId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(command_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "actorUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(actor_user_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "sourceMessageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(source_message_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "sourceInstanceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(source_instance_id));
  const _bind$9 = _M0MPB3Map3getGsRPC14json4JsonE(raw, "declarationRequestId");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _v = _Some;
    const _bind$10 = _M0FP37xmatrix7db__mbt23content__and__mutations22validate__reborn__text(_v, "invalid_registration_reborn");
    if (_bind$10.$tag === 1) {
      const _Ok = _bind$10;
      const _s = _Ok._0;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "declarationRequestId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
    } else {
      const _Err = _bind$10;
      const _e = _Err._0;
      return _e;
    }
  }
  const _bind$10 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(raw, "sourceMention");
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "sourceMention", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  const _bind$11 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(raw, "prompt");
  let prompt;
  if (_bind$11 === undefined) {
    prompt = "";
  } else {
    const _Some = _bind$11;
    const _s = _Some;
    prompt = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(_s, 0, 65536);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "prompt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(prompt));
  const _bind$12 = _M0MPB3Map3getGsRPC14json4JsonE(raw, "quotaRetry");
  if (_bind$12 === undefined) {
  } else {
    const _Some = _bind$12;
    const _x = _Some;
    if (_x.$tag === 0) {
    } else {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "quotaRetry", _x);
    }
  }
  const _bind$13 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(raw, "preferredRuntimeModel");
  if (_bind$13 === undefined) {
  } else {
    const _Some = _bind$13;
    const _p = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "preferredRuntimeModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_p));
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(v) {
  return v === v && (v >= -9007199254740991 && (v <= 9007199254740991 && _M0MPC16double6Double5floor(v) === v));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(v) {
  if (v === undefined) {
    return "";
  } else {
    const _Some = v;
    const _x = _Some;
    switch (_x.$tag) {
      case 4: {
        const _String = _x;
        return _String._0;
      }
      case 3: {
        const _Number = _x;
        const _n = _Number._0;
        return _M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(_n) ? _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10) : String(_n);
      }
      case 1: {
        return "true";
      }
      case 2: {
        return "false";
      }
      default: {
        return "";
      }
    }
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(m, key) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 1) {
      return true;
    } else {
      return false;
    }
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__num(m, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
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
function _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(raw) {
  _L: {
    const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__any(raw);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _a = _Array._0;
        return _a;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations37auto__handoff__successor__order__json(candidates_json) {
  const candidates = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(candidates_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const filtered = new _M0TPB5ArrayGUsdEE([], 0);
  const _bind = candidates.len;
  const _bind$2 = candidates.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      _L: {
        let m;
        if (item.$tag === 6) {
          const _Object = item;
          m = _Object._0;
        } else {
          break _L;
        }
        if (_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(m, "sharesSourcePool")) {
          break _L;
        }
        const pace = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__num(m, "quotaPace"), 1);
        if (pace > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(filtered, { _0: _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(m, "harness")), _1: pace });
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGUsdEE(filtered, (a, b) => b._1 > a._1 ? 1 : b._1 < a._1 ? -1 : _M0IP016_24default__implPB7Compare2ltGsE(a._0, b._0) ? -1 : _M0IP016_24default__implPB7Compare2gtGsE(a._0, b._0) ? 1 : 0);
  const _p = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(filtered.len);
  const _p$2 = filtered.len;
  const _p$3 = filtered.buf;
  let _tmp$2 = 0;
  while (true) {
    const _p$4 = _tmp$2;
    if (_p$4 < _p$2) {
      const _p$5 = _p$3[_p$4];
      const _p$6 = _p$5._0;
      _p.buf[_p$4] = _p$6;
      _tmp$2 = _p$4 + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = _p;
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(new _M0TPB9ArrayViewGsE(_bind$3.buf, 0, _bind$3.len));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(s, prefix) {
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
function _M0FP37xmatrix7db__mbt23content__and__mutations32validate__handoff__preconditions(same_harness, routed_as) {
  if (same_harness) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("handoff_same_agent", 409, "handoff_same_agent", false);
  }
  if (routed_as === undefined) {
  } else {
    const _Some = routed_as;
    const _r = _Some;
    if (_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(_r, "management_") || _r === "direct_conversation") {
      return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("handoff_source_not_transferable", 409, "handoff_source_not_transferable", false);
    }
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations35validate__managed__workspace__route(managed_key, canonical_cwd) {
  const expected_cwd = `.xmatrix-management/${managed_key}`;
  return !_M0FP37xmatrix7db__mbt23content__and__mutations27is__valid__managed__ws__key(managed_key) || _M0IP016_24default__implPB2Eq10not__equalGOsE(canonical_cwd, expected_cwd) ? _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("reborn_source_changed", 409, "reborn_source_changed", false) : _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations36plan__resume__model__selection__json(use_runtime_default, requested_runtime_model, model_resource, preferred_runtime_model, original_runtime_model, switched, returning, model_aliases_json, has_managed, managed_key, source_managed_key, source_canonical_cwd, has_remote_repo) {
  const declared = use_runtime_default ? "" : _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(requested_runtime_model, "");
  if (declared.length > 0 && _M0IPC16option6OptionPB2Eq5equalGsE(switched, _M0FP37xmatrix7db__mbt23content__and__mutations36plan__resume__model__selection__jsonN6constrS2940)) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("registration_model_unavailable", 409, "registration_model_unavailable", false);
  }
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(model_aliases_json);
  const _bind = [];
  const aliases = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  let model;
  if (switched === undefined) {
    model = declared;
  } else {
    const _Some = switched;
    const _sw = _Some;
    model = declared.length > 0 && _sw.length > 0 ? _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(aliases, _sw), _sw) : declared;
  }
  let resolved_model_resource;
  if (model.length > 0) {
    if (switched === undefined) {
      if (model_resource === undefined) {
        resolved_model_resource = model;
      } else {
        const _Some = model_resource;
        const _mr = _Some;
        resolved_model_resource = _mr;
      }
    } else {
      const _Some = switched;
      const _sw = _Some;
      if (declared.length > 0 && _sw.length > 0) {
        resolved_model_resource = _sw;
      } else {
        if (model_resource === undefined) {
          resolved_model_resource = model;
        } else {
          const _Some$2 = model_resource;
          const _mr = _Some$2;
          resolved_model_resource = _mr;
        }
      }
    }
  } else {
    resolved_model_resource = undefined;
  }
  let resolved_preferred;
  if (model.length > 0) {
    resolved_preferred = undefined;
  } else {
    if (switched === undefined) {
      resolved_preferred = preferred_runtime_model;
    } else {
      const _Some = switched;
      const _sw = _Some;
      resolved_preferred = _sw.length > 0 ? _sw : undefined;
    }
  }
  let moved;
  if (switched === undefined) {
    moved = original_runtime_model;
  } else {
    if (returning) {
      moved = undefined;
    } else {
      if (original_runtime_model === undefined) {
        if (declared.length > 0) {
          if (model_resource === undefined) {
            moved = declared;
          } else {
            const _Some = model_resource;
            const _mr = _Some;
            moved = _mr;
          }
        } else {
          moved = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(preferred_runtime_model, "");
        }
      } else {
        const _Some = original_runtime_model;
        const _orig = _Some;
        moved = _orig;
      }
    }
  }
  const resolved_original = _M0IPC16option6OptionPB2Eq5equalGsE(moved, switched) ? undefined : moved;
  if (has_managed) {
    const mk = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(managed_key, "");
    if (_M0IP016_24default__implPB2Eq10not__equalGOsE(source_managed_key, mk) || (_M0IP016_24default__implPB2Eq10not__equalGOsE(source_canonical_cwd, `.xmatrix-management/${mk}`) || has_remote_repo)) {
      return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("reborn_source_changed", 409, "reborn_source_changed", false);
    }
  }
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "model", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(model));
  if (resolved_model_resource === undefined) {
  } else {
    const _Some = resolved_model_resource;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "modelResource", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  if (resolved_preferred === undefined) {
  } else {
    const _Some = resolved_preferred;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "preferredRuntimeModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  if (resolved_original === undefined) {
  } else {
    const _Some = resolved_original;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "originalRuntimeModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(v) {
  return v ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(m, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _o = _Object._0;
        return _o;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(v) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
      const _x = _Some;
      switch (_x.$tag) {
        case 4: {
          const _String = _x;
          const _s = _String._0;
          return _s.length > 0 ? _s : undefined;
        }
        case 3: {
          const _Number = _x;
          const _n = _Number._0;
          return _n !== 0 && _n === _n ? _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(v) : undefined;
        }
        case 1: {
          return _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__strN6constrS2994;
        }
        default: {
          break _L;
        }
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations43build__continuation__spawn__workspace__json(source_json, owner_user_id, machine_id, host_id, has_managed, managed_key, workspace_display_name, at) {
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(source_json);
  const _bind = [];
  const source = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _bind$3 = [];
  const ws = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(ws, "ownerUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(owner_user_id));
  _M0MPB3Map3setGsRPC14json4JsonE(ws, "machineId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(machine_id));
  if (host_id.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(ws, "hostname", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(host_id));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(ws, "hostId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(host_id));
  _M0MPB3Map3setGsRPC14json4JsonE(ws, "visibility", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("private"));
  _M0MPB3Map3setGsRPC14json4JsonE(ws, "createdAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(at));
  _M0MPB3Map3setGsRPC14json4JsonE(ws, "updatedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(at));
  _M0MPB3Map3setGsRPC14json4JsonE(ws, "lastSeenAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(at));
  if (has_managed) {
    const mk = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(managed_key, "");
    _M0MPB3Map3setGsRPC14json4JsonE(out, "managementSpaceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(mk));
    _M0MPB3Map3setGsRPC14json4JsonE(ws, "managedKey", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(mk));
    const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(source, "canonicalCwd");
    if (_bind$4 === undefined) {
    } else {
      const _Some = _bind$4;
      const _v = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(ws, "canonicalCwd", _v);
    }
    _M0MPB3Map3setGsRPC14json4JsonE(ws, "displayName", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("xMatrix"));
    const _bind$5 = [];
    const meta = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(meta, "managedWorkspaceKey", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(mk));
    _M0MPB3Map3setGsRPC14json4JsonE(meta, "syntheticManagedWorkspace", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(true));
    _M0MPB3Map3setGsRPC14json4JsonE(ws, "metadata", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(meta));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "workspace", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(ws));
    return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
  }
  const _bind$4 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(source, "remoteRepo"));
  if (_bind$4 === undefined) {
    const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(source, "canonicalCwd");
    if (_bind$5 === undefined) {
    } else {
      const _Some = _bind$5;
      const _v = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(ws, "canonicalCwd", _v);
    }
    _M0MPB3Map3setGsRPC14json4JsonE(ws, "displayName", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(workspace_display_name, "Workspace")));
  } else {
    const _Some = _bind$4;
    const _repo = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "remoteRepo", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_repo));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "runWorktree", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(true));
    const _bind$5 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(source, "repoPool");
    if (_bind$5 === undefined) {
    } else {
      const _Some$2 = _bind$5;
      const _pool = _Some$2;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_pool);
      while (true) {
        const _bind$6 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$6 === undefined) {
          break;
        } else {
          const _Some$3 = _bind$6;
          const _x = _Some$3;
          const _k = _x._0;
          const _v = _x._1;
          _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _v);
          continue;
        }
      }
    }
    const mk = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(source, "managedWorkspaceKey"));
    const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(source, "managedWorkspaceKey");
    if (_bind$6 === undefined) {
    } else {
      const _Some$2 = _bind$6;
      const _v = _Some$2;
      _M0MPB3Map3setGsRPC14json4JsonE(ws, "managedKey", _v);
    }
    _M0MPB3Map3setGsRPC14json4JsonE(ws, "canonicalCwd", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(`.xmatrix-management/${mk}`));
    _M0MPB3Map3setGsRPC14json4JsonE(ws, "displayName", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_repo));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "workspace", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(ws));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(v) {
  const _p = undefined;
  return new _M0DTPC14json4Json6Number(v, _p);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations20parse__double__ascii(s) {
  const len = s.length;
  if (len === 0) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  let idx = 0;
  let neg = false;
  const first = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (first === 45) {
    neg = true;
    idx = 1;
  } else {
    if (first === 43) {
      idx = 1;
    }
  }
  if (idx >= len) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  let val = 0;
  let digits = 0;
  while (true) {
    if (idx < len) {
      const _tmp = idx;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (!(c >= 48 && c <= 57)) {
        return _M0DTPC16option6OptionGdE4None__;
      }
      val = val * 10 + ((c - 48 | 0) + 0);
      digits = digits + 1 | 0;
      idx = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return digits === 0 ? _M0DTPC16option6OptionGdE4None__ : neg ? new _M0DTPC16option6OptionGdE4Some(-val) : new _M0DTPC16option6OptionGdE4Some(val);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(v) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
      const _x = _Some;
      switch (_x.$tag) {
        case 3: {
          const _Number = _x;
          const _n = _Number._0;
          return new _M0DTPC16option6OptionGdE4Some(_n);
        }
        case 4: {
          const _String = _x;
          const _s = _String._0;
          return _M0FP37xmatrix7db__mbt23content__and__mutations20parse__double__ascii(_M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(_s));
        }
        default: {
          break _L;
        }
      }
    }
  }
  return _M0DTPC16option6OptionGdE4None__;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(m, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _a = _Array._0;
        return _a;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations28json__get__nonempty__trimmed(m, key) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(m, key);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _s = _Some;
    const t = _M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(_s);
    return t.length > 0 ? t : undefined;
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations31project__predecessor__row__json(row_json, placement_space_id, channel_id, instance_id) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(row_json);
  let row;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("instance_not_found", 404, "instance_not_found", false);
  } else {
    const _Some = _bind;
    row = _Some;
  }
  const b_space = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "b_space"));
  if (!(b_space === placement_space_id)) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("registration_reborn_unregistered", 409, "registration_reborn_unregistered", false);
  }
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(row, "metadata_json");
  const _bind$2 = [];
  const metadata = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const pool_res = _M0FP37xmatrix7db__mbt23content__and__mutations36validate__retained__repo__pool__json(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(metadata), false, 0, undefined));
  if (!pool_res.ok) {
    return pool_res;
  }
  const _bind$3 = [];
  const key = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(key, "spaceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(b_space));
  _M0MPB3Map3setGsRPC14json4JsonE(key, "ownerUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "b_owner"))));
  _M0MPB3Map3setGsRPC14json4JsonE(key, "machineId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "b_machine"))));
  _M0MPB3Map3setGsRPC14json4JsonE(key, "harness", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "b_harness"))));
  const owner_user_id = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "owner_user_id"));
  const _bind$4 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(metadata, "resumeSessionKey");
  let resume_session_key;
  if (_bind$4 === undefined) {
    resume_session_key = `resume:${owner_user_id}:${channel_id}:${instance_id}`;
  } else {
    const _Some = _bind$4;
    resume_session_key = _Some;
  }
  const use_default = _M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(metadata, "useRuntimeDefaultModel");
  const _bind$5 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "key", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(key));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "runId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "run_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelInstanceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "channel_instance_id")), 0)));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "resumeSessionKey", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(resume_session_key));
  const _bind$6 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "workspace_canonical_cwd"));
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "canonicalCwd", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  const _bind$7 = _M0FP37xmatrix7db__mbt23content__and__mutations28json__get__nonempty__trimmed(row, "instance_model");
  if (_bind$7 === undefined) {
  } else {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(row, "instance_model"), "")));
  }
  const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(row, "instance_models");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceModels", _v);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "useRuntimeDefaultModel", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(use_default));
  const _bind$9 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(metadata, "requestedRuntimeModel");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "requestedRuntimeModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  if (use_default) {
    const _bind$10 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(metadata, "preferredRuntimeModel");
    if (_bind$10 === undefined) {
    } else {
      const _Some = _bind$10;
      const _s = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "preferredRuntimeModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
    }
  }
  const _bind$10 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(metadata, "originalRuntimeModel");
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "originalRuntimeModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  const _bind$11 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(metadata, "wakeRuntimeModel"));
  if (_bind$11 === undefined) {
  } else {
    const _Some = _bind$11;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "wakeRuntimeModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  const _bind$12 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(metadata, "wakeRuntimeEffort"));
  if (_bind$12 === undefined) {
  } else {
    const _Some = _bind$12;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "wakeRuntimeEffort", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  const _bind$13 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(metadata, "modelResource");
  if (_bind$13 === undefined) {
  } else {
    const _Some = _bind$13;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "modelResource", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  const _bind$14 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(metadata, "hostname");
  if (_bind$14 === undefined) {
  } else {
    const _Some = _bind$14;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "hostname", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  const _bind$15 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(metadata, "hostId");
  if (_bind$15 === undefined) {
  } else {
    const _Some = _bind$15;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "hostId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  const _bind$16 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(metadata, "managedWorkspaceKey");
  if (_bind$16 === undefined) {
  } else {
    const _Some = _bind$16;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "managedWorkspaceKey", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  const checked_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$17 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(metadata, "checkedOutRepos");
  if (_bind$17 === undefined) {
  } else {
    const _Some = _bind$17;
    const _arr = _Some;
    const _bind$18 = _arr.len;
    const _bind$19 = _arr.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$18) {
        const entry = _bind$19[_];
        if (checked_out.len >= 32) {
          break;
        }
        if (entry.$tag === 4) {
          const _String = entry;
          const _s = _String._0;
          if (_M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(_s).length > 0 && _s.length <= 300) {
            _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(checked_out, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
          }
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "checkedOutRepos", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(checked_out));
  const _bind$18 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(metadata, "remoteRepo");
  if (_bind$18 === undefined) {
  } else {
    const _Some = _bind$18;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "remoteRepo", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  const _bind$19 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(metadata, "routedAs");
  if (_bind$19 === undefined) {
  } else {
    const _Some = _bind$19;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "routedAs", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  const _bind$20 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(metadata, "agentName");
  if (_bind$20 === undefined) {
  } else {
    const _Some = _bind$20;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "agentName", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  const handed_off = _M0MPB3Map8containsGsRPC14json4JsonE(metadata, "instanceHandoff") || _M0MPB3Map8containsGsRPC14json4JsonE(metadata, "instanceDeletion");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "handedOff", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(handed_off));
  const _bind$21 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(metadata, "instanceHandoff");
  if (_bind$21 === undefined) {
  } else {
    const _Some = _bind$21;
    const _ih = _Some;
    const _bind$22 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_ih, "successorInstanceId");
    if (_bind$22 === undefined) {
    } else {
      const _Some$2 = _bind$22;
      const _s = _Some$2;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "handoffSuccessorInstanceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
    }
  }
  const _p = pool_res.json;
  const _p$2 = "null";
  if (!(_p === _p$2)) {
    const _bind$22 = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(pool_res.json);
    if (_bind$22 === undefined) {
    } else {
      const _Some = _bind$22;
      const _p$3 = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "repoPool", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(_p$3));
    }
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations31classify__switch__target__state(run_status, rest_state) {
  return run_status === "starting" ? "starting" : run_status === "running" || run_status === "stopping" ? "running" : _M0IPC16option6OptionPB2Eq5equalGsE(rest_state, _M0FP37xmatrix7db__mbt23content__and__mutations31classify__switch__target__stateN6constrS3159) || _M0IPC16option6OptionPB2Eq5equalGsE(rest_state, _M0FP37xmatrix7db__mbt23content__and__mutations31classify__switch__target__stateN6constrS3160) ? "asleep" : "stopped";
}
function _M0FP37xmatrix7db__mbt23content__and__mutations29validate__wake__effort__value(effort) {
  const trimmed = _M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(effort);
  return trimmed.length === 0 || (trimmed.length > 80 || _M0FP37xmatrix7db__mbt23content__and__mutations18has__control__char(trimmed)) ? _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_registration_reborn", 400, "invalid_registration_reborn", false) : _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations37parse__pending__switch__receipt__json(entry_json, fallback_selected) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(entry_json);
  let entry;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    entry = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(entry, "sourceMessageId");
  let source_msg;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    source_msg = _Some;
  }
  const _bind$3 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(entry, "target");
  let target;
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    target = _Some;
  }
  const kind = _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(entry, "kind"), _M0FP37xmatrix7db__mbt23content__and__mutations37parse__pending__switch__receipt__jsonN6constrS3165) ? "effort" : "model";
  const selected = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(entry, "selected"), fallback_selected);
  const _bind$4 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "sourceMessageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(source_msg));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "target", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(target));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(kind));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "selected", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(selected));
  const _bind$5 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(entry, "previousValue");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _pv = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "previousValue", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_pv));
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations26is__candidate__signed__out(harness_login, run_signed_out, has_run_signed_out_ms, run_signed_out_ms, has_item_observed_ms, item_observed_ms) {
  const signed_in_after_failure = _M0IPC16option6OptionPB2Eq5equalGsE(harness_login, _M0FP37xmatrix7db__mbt23content__and__mutations26is__candidate__signed__outN6constrS3184) && (has_item_observed_ms && (!has_run_signed_out_ms || item_observed_ms >= run_signed_out_ms));
  return _M0IPC16option6OptionPB2Eq5equalGsE(harness_login, _M0FP37xmatrix7db__mbt23content__and__mutations26is__candidate__signed__outN6constrS3185) || run_signed_out && !signed_in_after_failure;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations23dedupe__preserve__order(items) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = items.len;
  const _bind$3 = items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      if (!_M0MPB3Map8containsGsbE(seen, item)) {
        _M0MPB3Map3setGsbE(seen, item, true);
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, item);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations36build__wake__refused__identity__json(ordinal, display_name, harness, agent_name, instance_id) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  if (_M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(ordinal) && ordinal > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "channelInstanceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(ordinal));
  }
  const raw_names = new _M0TPB5ArrayGsE([], 0);
  let _bind_buf = [display_name, harness, agent_name, instance_id];
  let _bind_len = 4;
  const _bind$2 = _bind_len;
  const _bind$3 = _bind_buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const opt = _bind$3[_];
      if (opt === undefined) {
      } else {
        const _Some = opt;
        const _s = _Some;
        if (_M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(_s).length > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(raw_names, _s);
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const names = _M0FP37xmatrix7db__mbt23content__and__mutations23dedupe__preserve__order(raw_names);
  if (names.len > 0) {
    const _p = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(names.len);
    const _p$2 = names.len;
    const _p$3 = names.buf;
    let _tmp$2 = 0;
    while (true) {
      const _p$4 = _tmp$2;
      if (_p$4 < _p$2) {
        const _p$5 = _p$3[_p$4];
        const _p$6 = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_p$5);
        _p.buf[_p$4] = _p$6;
        _tmp$2 = _p$4 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "names", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_p));
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations36build__active__pending__choice__json(kind, selected, source_message_id, has_receipt, switch_request_id, receipt_source_msg_id, receipt_target, receipt_previous_value) {
  const sel = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(_M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(selected), 0, 160);
  if (sel.length === 0 || _M0FP37xmatrix7db__mbt23content__and__mutations18has__control__char(sel)) {
    return undefined;
  }
  const _bind = [];
  const choice = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  if (kind === "model") {
    _M0MPB3Map3setGsRPC14json4JsonE(choice, "wakeRuntimeModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(sel));
    if (source_message_id === undefined) {
    } else {
      const _Some = source_message_id;
      const _s = _Some;
      if (_s.length > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(choice, "wakeRuntimeModelSource", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(_s, 0, 200)));
      }
    }
  } else {
    _M0MPB3Map3setGsRPC14json4JsonE(choice, "wakeRuntimeEffort", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(sel));
  }
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "choice", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(choice));
  if (has_receipt) {
    const req_id = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(switch_request_id, ""), 0, 200);
    const _bind$3 = [];
    const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(entry, "sourceMessageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(receipt_source_msg_id, ""), 0, 200)));
    _M0MPB3Map3setGsRPC14json4JsonE(entry, "target", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(receipt_target, ""), 0, 160)));
    _M0MPB3Map3setGsRPC14json4JsonE(entry, "kind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(kind));
    _M0MPB3Map3setGsRPC14json4JsonE(entry, "selected", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(sel));
    if (receipt_previous_value === undefined) {
    } else {
      const _Some = receipt_previous_value;
      const _pv = _Some;
      if (_pv.length > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "previousValue", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(_pv, 0, 160)));
      }
    }
    const _bind$4 = [];
    const patch = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(patch, req_id, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(entry));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "receiptPatch", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(patch));
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations5jnull() {
  return _M0DTPC14json4Json4Null__;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations40build__resume__successor__metadata__json(input_json) {
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(input_json);
  const _bind = [];
  const root = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const model = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(root, "model"), "");
  const host_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(root, "hostId"), "");
  const _bind$2 = [];
  const meta = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "machineId", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(root, "machineId"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
  if (host_id.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(meta, "hostname", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(host_id));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "hostId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(host_id));
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "executionKey", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(root, "executionKey"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(root, "resumeSessionKey");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      _M0MPB3Map3setGsRPC14json4JsonE(meta, "resumeSessionKey", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "spawnControlId", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(root, "spawnControlId"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "resumeInstanceId", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(root, "sourceInstanceId"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "identityKind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("instance"));
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "agentName", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(root, "displayName"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "summonedByUserId", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(root, "actorUserId"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "sourceMessageId", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(root, "sourceMessageId"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "useRuntimeDefaultModel", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(model.length === 0));
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "requestedRuntimeModel", model.length > 0 ? _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(model) : _M0FP37xmatrix7db__mbt23content__and__mutations5jnull());
  const _bind$4 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(root, "modelResource");
  let _tmp$2;
  if (_bind$4 === undefined) {
    _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
  } else {
    const _Some = _bind$4;
    const _v = _Some;
    _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "modelResource", _tmp$2);
  const _bind$5 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(root, "preferredRuntimeModel"));
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(meta, "preferredRuntimeModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  const _bind$6 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(root, "originalRuntimeModel");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(meta, "originalRuntimeModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  if (_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(root, "handedOff")) {
    _M0MPB3Map3setGsRPC14json4JsonE(meta, "resumeAfterHandoff", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(true));
  }
  const mk = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(root, "managedWorkspaceKey"));
  const remote_repo = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(root, "remoteRepo"));
  if (mk === undefined) {
  } else {
    const _Some = mk;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(meta, "managedWorkspaceKey", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
    if (remote_repo === undefined) {
      const repos = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(root, "checkedOutRepos"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
      if (repos.len > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(meta, "checkedOutRepos", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(repos));
      }
    }
  }
  if (remote_repo === undefined) {
  } else {
    const _Some = remote_repo;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(meta, "remoteRepo", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
    _M0MPB3Map3setGsRPC14json4JsonE(meta, "runWorktree", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(true));
  }
  const _bind$7 = [];
  const ctx = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
  if (model.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(ctx, "requestedModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(model));
  } else {
    const _bind$8 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(root, "preferredRuntimeModel"));
    if (_bind$8 === undefined) {
    } else {
      const _Some = _bind$8;
      const _v = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(ctx, "preferredModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
    }
  }
  const _bind$8 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(root, "wakeRuntimeEffort"));
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(ctx, "requestedEffort", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  const _bind$9 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "runMetadata", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(meta));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "context", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(ctx));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations38merge__successor__spawn__payload__json(current_payload_json, registration_binding_json, runtime_model) {
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(current_payload_json);
  const _bind = [];
  const cur = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(cur);
  while (true) {
    const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$3 === undefined) {
      break;
    } else {
      const _Some = _bind$3;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _v);
      continue;
    }
  }
  const _bind$3 = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__any(registration_binding_json);
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _reg = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "registration", _reg);
  }
  const _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(cur, "context");
  const _bind$4 = [];
  const cur_ctx = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined));
  const _bind$5 = [];
  const ctx = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(cur_ctx);
  while (true) {
    const _bind$6 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
    if (_bind$6 === undefined) {
      break;
    } else {
      const _Some = _bind$6;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(ctx, _k, _v);
      continue;
    }
  }
  const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(cur_ctx, "requestedModel");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _x = _Some;
    if (_x.$tag === 4) {
      if (runtime_model === undefined) {
        _M0MPB3Map6removeGsRPC14json4JsonE(ctx, "requestedModel");
      } else {
        const _Some$2 = runtime_model;
        const _rm = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(ctx, "requestedModel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_rm));
      }
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "context", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(ctx));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations22map__page__block__kind(node_type, has_norn_kind) {
  return node_type === "heading" ? "heading" : has_norn_kind ? "program" : "prose";
}
function _M0FP37xmatrix7db__mbt23content__and__mutations26bound__page__heading__slug(slug) {
  if (slug === undefined) {
    return undefined;
  } else {
    const _Some = slug;
    const _s = _Some;
    return _s.length === 0 ? undefined : _s.length <= 200 ? _s : _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(_s, 0, 200);
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations15utf8__byte__len(s) {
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
function _M0FP37xmatrix7db__mbt23content__and__mutations27check__page__blocks__limits(block_count, max_blocks, bodies, max_bytes) {
  if (block_count > max_blocks) {
    return `page_block_count_exceeds_${_M0MPC13int3Int18to__string_2einner(max_blocks, 10)}`;
  }
  const cap = max_bytes;
  const _bind = bodies.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const body = bodies[_];
      if (_M0FP37xmatrix7db__mbt23content__and__mutations15utf8__byte__len(body) > cap) {
        return _M0FP37xmatrix7db__mbt23content__and__mutations27check__page__blocks__limitsN6constrS3325;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations18lcs__match__hashes(old_hashes, new_hashes) {
  const n = old_hashes.len;
  const m = new_hashes.len;
  if (n === 0 || m === 0) {
    return new _M0TPB5ArrayGUiiEE([], 0);
  }
  let prefix = 0;
  while (true) {
    let _tmp;
    if (prefix < n) {
      let _tmp$2;
      if (prefix < m) {
        const _bind = prefix;
        if (_bind < 0 || _bind >= old_hashes.len) {
          $panic();
        }
        const _tmp$3 = old_hashes.buf[_bind];
        const _bind$2 = prefix;
        if (_bind$2 < 0 || _bind$2 >= new_hashes.len) {
          $panic();
        }
        _tmp$2 = _tmp$3 === new_hashes.buf[_bind$2];
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      prefix = prefix + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let suffix = 0;
  while (true) {
    let _tmp;
    if (suffix < (n - prefix | 0)) {
      let _tmp$2;
      if (suffix < (m - prefix | 0)) {
        const _bind = (n - 1 | 0) - suffix | 0;
        if (_bind < 0 || _bind >= old_hashes.len) {
          $panic();
        }
        const _tmp$3 = old_hashes.buf[_bind];
        const _bind$2 = (m - 1 | 0) - suffix | 0;
        if (_bind$2 < 0 || _bind$2 >= new_hashes.len) {
          $panic();
        }
        _tmp$2 = _tmp$3 === new_hashes.buf[_bind$2];
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      suffix = suffix + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const pairs = new _M0TPB5ArrayGUiiEE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < prefix) {
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(pairs, { _0: i, _1: i });
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const mid_n = (n - prefix | 0) - suffix | 0;
  const mid_m = (m - prefix | 0) - suffix | 0;
  if (mid_n > 0 && mid_m > 0) {
    if ((Math.imul(mid_n, mid_m) | 0) <= 250000) {
      const stride = mid_m + 1 | 0;
      const dp = _M0MPC15array5Array4makeGiE(Math.imul(mid_n + 1 | 0, stride) | 0, 0);
      let _tmp$2 = mid_n - 1 | 0;
      while (true) {
        const i = _tmp$2;
        if (i >= 0) {
          const _bind = prefix + i | 0;
          if (_bind < 0 || _bind >= old_hashes.len) {
            $panic();
          }
          const old_h = old_hashes.buf[_bind];
          let _tmp$3 = mid_m - 1 | 0;
          while (true) {
            const j = _tmp$3;
            if (j >= 0) {
              const _bind$2 = prefix + j | 0;
              if (_bind$2 < 0 || _bind$2 >= new_hashes.len) {
                $panic();
              }
              if (old_h === new_hashes.buf[_bind$2]) {
                const _bind$3 = (Math.imul(i, stride) | 0) + j | 0;
                const _bind$4 = (Math.imul(i + 1 | 0, stride) | 0) + (j + 1 | 0) | 0;
                if (_bind$4 < 0 || _bind$4 >= dp.len) {
                  $panic();
                }
                const _bind$5 = dp.buf[_bind$4] + 1 | 0;
                if (_bind$3 < 0 || _bind$3 >= dp.len) {
                  $panic();
                }
                dp.buf[_bind$3] = _bind$5;
              } else {
                const _bind$3 = (Math.imul(i + 1 | 0, stride) | 0) + j | 0;
                if (_bind$3 < 0 || _bind$3 >= dp.len) {
                  $panic();
                }
                const down = dp.buf[_bind$3];
                const _bind$4 = (Math.imul(i, stride) | 0) + (j + 1 | 0) | 0;
                if (_bind$4 < 0 || _bind$4 >= dp.len) {
                  $panic();
                }
                const right = dp.buf[_bind$4];
                const _bind$5 = (Math.imul(i, stride) | 0) + j | 0;
                const _bind$6 = down >= right ? down : right;
                if (_bind$5 < 0 || _bind$5 >= dp.len) {
                  $panic();
                }
                dp.buf[_bind$5] = _bind$6;
              }
              _tmp$3 = j - 1 | 0;
              continue;
            } else {
              break;
            }
          }
          _tmp$2 = i - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let i = 0;
      let j = 0;
      while (true) {
        if (i < mid_n && j < mid_m) {
          const _bind = prefix + i | 0;
          if (_bind < 0 || _bind >= old_hashes.len) {
            $panic();
          }
          const _tmp$3 = old_hashes.buf[_bind];
          const _bind$2 = prefix + j | 0;
          if (_bind$2 < 0 || _bind$2 >= new_hashes.len) {
            $panic();
          }
          if (_tmp$3 === new_hashes.buf[_bind$2]) {
            _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(pairs, { _0: prefix + i | 0, _1: prefix + j | 0 });
            i = i + 1 | 0;
            j = j + 1 | 0;
          } else {
            const _bind$3 = (Math.imul(i + 1 | 0, stride) | 0) + j | 0;
            if (_bind$3 < 0 || _bind$3 >= dp.len) {
              $panic();
            }
            const _tmp$4 = dp.buf[_bind$3];
            const _bind$4 = (Math.imul(i, stride) | 0) + (j + 1 | 0) | 0;
            if (_bind$4 < 0 || _bind$4 >= dp.len) {
              $panic();
            }
            if (_tmp$4 >= dp.buf[_bind$4]) {
              i = i + 1 | 0;
            } else {
              j = j + 1 | 0;
            }
          }
          continue;
        } else {
          break;
        }
      }
    } else {
      const _bind = [];
      const queues = _M0MPB3Map3MapGsRPB5ArrayGiEE(new _M0TPB9ArrayViewGUsRPB5ArrayGiEEE(_bind, 0, 0), undefined);
      const _bind$2 = [];
      const heads = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$2, 0, 0), undefined);
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < mid_n) {
          const _bind$3 = prefix + i | 0;
          if (_bind$3 < 0 || _bind$3 >= old_hashes.len) {
            $panic();
          }
          const h = old_hashes.buf[_bind$3];
          const _bind$4 = _M0MPB3Map3getGsRPB5ArrayGiEE(queues, h);
          if (_bind$4 === undefined) {
            _M0MPB3Map3setGsRPB5ArrayGiEE(queues, h, new _M0TPB5ArrayGiE([prefix + i | 0], 1));
            _M0MPB3Map3setGsiE(heads, h, 0);
          } else {
            const _Some = _bind$4;
            const _q = _Some;
            _M0MPC15array5Array4pushGiE(_q, prefix + i | 0);
          }
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let last_old = prefix - 1 | 0;
      let _tmp$3 = 0;
      while (true) {
        const j = _tmp$3;
        if (j < mid_m) {
          _L: {
            const _bind$3 = prefix + j | 0;
            if (_bind$3 < 0 || _bind$3 >= new_hashes.len) {
              $panic();
            }
            const h = new_hashes.buf[_bind$3];
            const _bind$4 = _M0MPB3Map3getGsRPB5ArrayGiEE(queues, h);
            if (_bind$4 === undefined) {
              break _L;
            } else {
              const _Some = _bind$4;
              const _q = _Some;
              let head = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(heads, h), 0);
              while (true) {
                let _tmp$4;
                if (head < _q.len) {
                  const _bind$5 = head;
                  if (_bind$5 < 0 || _bind$5 >= _q.len) {
                    $panic();
                  }
                  _tmp$4 = _q.buf[_bind$5] <= last_old;
                } else {
                  _tmp$4 = false;
                }
                if (_tmp$4) {
                  head = head + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              if (head < _q.len) {
                const _bind$5 = head;
                if (_bind$5 < 0 || _bind$5 >= _q.len) {
                  $panic();
                }
                const matched_old = _q.buf[_bind$5];
                _M0MPB3Map3setGsiE(heads, h, head + 1 | 0);
                _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(pairs, { _0: matched_old, _1: prefix + j | 0 });
                last_old = matched_old;
              } else {
                _M0MPB3Map3setGsiE(heads, h, head);
              }
            }
            break _L;
          }
          _tmp$3 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const k = _tmp$2;
    if (k < suffix) {
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(pairs, { _0: (n - suffix | 0) + k | 0, _1: (m - suffix | 0) + k | 0 });
      _tmp$2 = k + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return pairs;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations18pair__gap__indices(old_slugs, old_kinds, new_slugs, new_kinds, old_start, old_end, new_start, new_end) {
  if (old_start >= old_end || new_start >= new_end) {
    return new _M0TPB5ArrayGUiiEE([], 0);
  }
  const _bind = [];
  const paired_old = _M0MPB3Map3MapGibE(new _M0TPB9ArrayViewGUibEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const paired_new = _M0MPB3Map3MapGibE(new _M0TPB9ArrayViewGUibEE(_bind$2, 0, 0), undefined);
  const pairs = new _M0TPB5ArrayGUiiEE([], 0);
  let _tmp = new_start;
  while (true) {
    const j = _tmp;
    if (j < new_end) {
      _L: {
        if (j < 0 || j >= new_slugs.len) {
          $panic();
        }
        const slug = new_slugs.buf[j];
        if (slug.length === 0) {
          break _L;
        }
        let _tmp$2 = old_start;
        while (true) {
          const i = _tmp$2;
          if (i < old_end) {
            let _tmp$3;
            if (!_M0MPB3Map8containsGibE(paired_old, i)) {
              if (i < 0 || i >= old_slugs.len) {
                $panic();
              }
              _tmp$3 = old_slugs.buf[i] === slug;
            } else {
              _tmp$3 = false;
            }
            if (_tmp$3) {
              _M0MPB3Map3setGibE(paired_old, i, true);
              _M0MPB3Map3setGibE(paired_new, j, true);
              _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(pairs, { _0: i, _1: j });
              break;
            }
            _tmp$2 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        break _L;
      }
      _tmp = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = new_start;
  while (true) {
    const j = _tmp$2;
    if (j < new_end) {
      _L: {
        if (_M0MPB3Map8containsGibE(paired_new, j)) {
          break _L;
        }
        if (j < 0 || j >= new_kinds.len) {
          $panic();
        }
        const kind = new_kinds.buf[j];
        let _tmp$3 = old_start;
        while (true) {
          const i = _tmp$3;
          if (i < old_end) {
            let _tmp$4;
            if (!_M0MPB3Map8containsGibE(paired_old, i)) {
              if (i < 0 || i >= old_kinds.len) {
                $panic();
              }
              _tmp$4 = old_kinds.buf[i] === kind;
            } else {
              _tmp$4 = false;
            }
            if (_tmp$4) {
              _M0MPB3Map3setGibE(paired_old, i, true);
              _M0MPB3Map3setGibE(paired_new, j, true);
              _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(pairs, { _0: i, _1: j });
              break;
            }
            _tmp$3 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        break _L;
      }
      _tmp$2 = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const rem_old = new _M0TPB5ArrayGiE([], 0);
  let _tmp$3 = old_start;
  while (true) {
    const i = _tmp$3;
    if (i < old_end) {
      if (!_M0MPB3Map8containsGibE(paired_old, i)) {
        _M0MPC15array5Array4pushGiE(rem_old, i);
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const rem_new = new _M0TPB5ArrayGiE([], 0);
  let _tmp$4 = new_start;
  while (true) {
    const j = _tmp$4;
    if (j < new_end) {
      if (!_M0MPB3Map8containsGibE(paired_new, j)) {
        _M0MPC15array5Array4pushGiE(rem_new, j);
      }
      _tmp$4 = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const count = rem_old.len < rem_new.len ? rem_old.len : rem_new.len;
  let _tmp$5 = 0;
  while (true) {
    const k = _tmp$5;
    if (k < count) {
      if (k < 0 || k >= rem_old.len) {
        $panic();
      }
      const _tmp$6 = rem_old.buf[k];
      if (k < 0 || k >= rem_new.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(pairs, { _0: _tmp$6, _1: rem_new.buf[k] });
      _tmp$5 = k + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return pairs;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations33plan__page__block__matching__json(existing_json, incoming_json) {
  const existing = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(existing_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const incoming = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(incoming_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const old_hashes = new _M0TPB5ArrayGsE([], 0);
  const old_slugs = new _M0TPB5ArrayGsE([], 0);
  const old_kinds = new _M0TPB5ArrayGsE([], 0);
  const old_positions = new _M0TPB5ArrayGsE([], 0);
  const _bind = existing.len;
  const _bind$2 = existing.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      let m;
      if (item.$tag === 6) {
        const _Object = item;
        m = _Object._0;
      } else {
        const _bind$3 = [];
        m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
      }
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(old_hashes, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(m, "contentHash")));
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(old_slugs, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(m, "headingSlug")));
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(old_kinds, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(m, "blockKind")));
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(old_positions, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(m, "position")));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const new_hashes = new _M0TPB5ArrayGsE([], 0);
  const new_slugs = new _M0TPB5ArrayGsE([], 0);
  const new_kinds = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = incoming.len;
  const _bind$4 = incoming.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const item = _bind$4[_];
      let m;
      if (item.$tag === 6) {
        const _Object = item;
        m = _Object._0;
      } else {
        const _bind$5 = [];
        m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
      }
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(new_hashes, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(m, "contentHash")));
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(new_slugs, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(m, "headingSlug")));
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(new_kinds, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(m, "blockKind")));
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const lcs = _M0FP37xmatrix7db__mbt23content__and__mutations18lcs__match__hashes(old_hashes, new_hashes);
  const matched_old = _M0MPC15array5Array4makeGiE(incoming.len, -1);
  const matched_unchanged = _M0MPC15array5Array4makeGbE(incoming.len, false);
  const _bind$5 = [];
  const used_old = _M0MPB3Map3MapGibE(new _M0TPB9ArrayViewGUibEE(_bind$5, 0, 0), undefined);
  let prev_old = 0;
  let prev_new = 0;
  const _bind$6 = lcs.len;
  const _bind$7 = lcs.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$6) {
      const pair = _bind$7[_];
      const _old_idx = pair._0;
      const _new_idx = pair._1;
      const gap = _M0FP37xmatrix7db__mbt23content__and__mutations18pair__gap__indices(old_slugs, old_kinds, new_slugs, new_kinds, prev_old, _old_idx, prev_new, _new_idx);
      const _bind$8 = gap.len;
      const _bind$9 = gap.buf;
      let _tmp$4 = 0;
      while (true) {
        const _$2 = _tmp$4;
        if (_$2 < _bind$8) {
          const gp = _bind$9[_$2];
          const _bind$10 = gp._1;
          const _bind$11 = gp._0;
          if (_bind$10 < 0 || _bind$10 >= matched_old.len) {
            $panic();
          }
          matched_old.buf[_bind$10] = _bind$11;
          const _bind$12 = gp._1;
          if (_bind$12 < 0 || _bind$12 >= matched_unchanged.len) {
            $panic();
          }
          matched_unchanged.buf[_bind$12] = false;
          _M0MPB3Map3setGibE(used_old, gp._0, true);
          _tmp$4 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (_new_idx < 0 || _new_idx >= matched_old.len) {
        $panic();
      }
      matched_old.buf[_new_idx] = _old_idx;
      if (_new_idx < 0 || _new_idx >= matched_unchanged.len) {
        $panic();
      }
      matched_unchanged.buf[_new_idx] = true;
      _M0MPB3Map3setGibE(used_old, _old_idx, true);
      prev_old = _old_idx + 1 | 0;
      prev_new = _new_idx + 1 | 0;
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const tail_gap = _M0FP37xmatrix7db__mbt23content__and__mutations18pair__gap__indices(old_slugs, old_kinds, new_slugs, new_kinds, prev_old, existing.len, prev_new, incoming.len);
  const _bind$8 = tail_gap.len;
  const _bind$9 = tail_gap.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$8) {
      const gp = _bind$9[_];
      const _bind$10 = gp._1;
      const _bind$11 = gp._0;
      if (_bind$10 < 0 || _bind$10 >= matched_old.len) {
        $panic();
      }
      matched_old.buf[_bind$10] = _bind$11;
      const _bind$12 = gp._1;
      if (_bind$12 < 0 || _bind$12 >= matched_unchanged.len) {
        $panic();
      }
      matched_unchanged.buf[_bind$12] = false;
      _M0MPB3Map3setGibE(used_old, gp._0, true);
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const n = incoming.len;
  const anchors = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let last_kept = "";
  let _tmp$5 = 0;
  while (true) {
    const i = _tmp$5;
    if (i < n) {
      if (i < 0 || i >= matched_old.len) {
        $panic();
      }
      const old_idx = matched_old.buf[i];
      if (old_idx >= 0) {
        if (old_idx < 0 || old_idx >= old_positions.len) {
          $panic();
        }
        const pos = old_positions.buf[old_idx];
        if (pos.length > 0 && (last_kept.length === 0 || _M0IP016_24default__implPB7Compare2gtGsE(pos, last_kept))) {
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(anchors, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(pos));
          last_kept = pos;
        } else {
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(anchors, _M0FP37xmatrix7db__mbt23content__and__mutations5jnull());
        }
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(anchors, _M0FP37xmatrix7db__mbt23content__and__mutations5jnull());
      }
      _tmp$5 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const matches_json = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$6 = 0;
  while (true) {
    const i = _tmp$6;
    if (i < n) {
      const _bind$10 = [];
      const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
      if (i < 0 || i >= matched_old.len) {
        $panic();
      }
      _M0MPB3Map3setGsRPC14json4JsonE(entry, "oldIndex", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(matched_old.buf[i] + 0));
      if (i < 0 || i >= matched_unchanged.len) {
        $panic();
      }
      _M0MPB3Map3setGsRPC14json4JsonE(entry, "unchanged", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(matched_unchanged.buf[i]));
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(matches_json, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(entry));
      _tmp$6 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const removed = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$7 = 0;
  while (true) {
    const old_idx = _tmp$7;
    if (old_idx < existing.len) {
      if (!_M0MPB3Map8containsGibE(used_old, old_idx)) {
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(removed, _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(old_idx + 0));
      }
      _tmp$7 = old_idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$10 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "anchors", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(anchors));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "matches", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(matches_json));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "removedIndices", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(removed));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations33finalize__page__block__diff__json(existing_json, incoming_json, matching_json, positions, allocated_ids) {
  const existing = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(existing_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const incoming = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(incoming_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(matching_json);
  const _bind = [];
  const matching = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const matches = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(matching, "matches"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const removed_indices = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(matching, "removedIndices"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const created = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const edited = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const placement_updates = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const ordered_blocks = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const changed_block_ids = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let alloc_cursor = 0;
  let _tmp$2 = 0;
  while (true) {
    const new_idx = _tmp$2;
    if (new_idx < incoming.len) {
      _L: {
        if (new_idx < 0 || new_idx >= incoming.len) {
          $panic();
        }
        const _bind$2 = incoming.buf[new_idx];
        let next_block;
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          next_block = _Object._0;
        } else {
          const _bind$3 = [];
          next_block = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        }
        const pos = new_idx >>> 0 < positions.length ? positions[new_idx] : $oob();
        if (new_idx < 0 || new_idx >= matches.len) {
          $panic();
        }
        const _bind$3 = matches.buf[new_idx];
        let m;
        if (_bind$3.$tag === 6) {
          const _Object = _bind$3;
          m = _Object._0;
        } else {
          const _bind$4 = [];
          m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
        }
        const old_idx = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__num(m, "oldIndex"), -1));
        const unchanged = _M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(m, "unchanged");
        if (old_idx < 0) {
          const _tmp$3 = alloc_cursor;
          const block_id = _tmp$3 >>> 0 < allocated_ids.length ? allocated_ids[_tmp$3] : $oob();
          alloc_cursor = alloc_cursor + 1 | 0;
          const _bind$4 = [];
          const c = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(c, "blockId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(block_id));
          _M0MPB3Map3setGsRPC14json4JsonE(c, "body", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(next_block, "body"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
          _M0MPB3Map3setGsRPC14json4JsonE(c, "contentHash", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(next_block, "contentHash"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
          _M0MPB3Map3setGsRPC14json4JsonE(c, "blockKind", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(next_block, "blockKind"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("prose")));
          _M0MPB3Map3setGsRPC14json4JsonE(c, "position", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(pos));
          _M0MPB3Map3setGsRPC14json4JsonE(c, "headingSlug", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(next_block, "headingSlug"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(created, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(c));
          const _bind$5 = [];
          const ob = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(ob, "blockId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(block_id));
          _M0MPB3Map3setGsRPC14json4JsonE(ob, "revision", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(1));
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(ordered_blocks, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(ob));
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(changed_block_ids, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(block_id));
          break _L;
        }
        if (old_idx < 0 || old_idx >= existing.len) {
          $panic();
        }
        const _bind$4 = existing.buf[old_idx];
        let old_block;
        if (_bind$4.$tag === 6) {
          const _Object = _bind$4;
          old_block = _Object._0;
        } else {
          const _bind$5 = [];
          old_block = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
        }
        const old_id = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(old_block, "blockId"));
        const old_pos = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(old_block, "position"));
        const old_slug = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(old_block, "headingSlug"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull());
        const new_slug = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(next_block, "headingSlug"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull());
        const old_ver = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(old_block, "entityVersion")), 1);
        let placement_changed;
        if (!(old_pos === pos)) {
          placement_changed = true;
        } else {
          const _p = _M0MPC14json4Json17stringify_2einner(old_slug, false, 0, undefined);
          const _p$2 = _M0MPC14json4Json17stringify_2einner(new_slug, false, 0, undefined);
          placement_changed = !(_p === _p$2);
        }
        if (unchanged) {
          if (placement_changed) {
            const _bind$5 = [];
            const pu = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
            _M0MPB3Map3setGsRPC14json4JsonE(pu, "blockId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(old_id));
            _M0MPB3Map3setGsRPC14json4JsonE(pu, "position", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(pos));
            _M0MPB3Map3setGsRPC14json4JsonE(pu, "headingSlug", new_slug);
            _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(placement_updates, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(pu));
            _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(changed_block_ids, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(old_id));
          }
          const _bind$5 = [];
          const ob = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(ob, "blockId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(old_id));
          _M0MPB3Map3setGsRPC14json4JsonE(ob, "revision", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(old_ver));
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(ordered_blocks, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(ob));
        } else {
          const next_ver = old_ver + 1;
          const _bind$5 = [];
          const ed = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(ed, "blockId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(old_id));
          _M0MPB3Map3setGsRPC14json4JsonE(ed, "nextVersion", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(next_ver));
          _M0MPB3Map3setGsRPC14json4JsonE(ed, "body", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(next_block, "body"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
          _M0MPB3Map3setGsRPC14json4JsonE(ed, "contentHash", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(next_block, "contentHash"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
          _M0MPB3Map3setGsRPC14json4JsonE(ed, "blockKind", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(next_block, "blockKind"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("prose")));
          _M0MPB3Map3setGsRPC14json4JsonE(ed, "position", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(pos));
          _M0MPB3Map3setGsRPC14json4JsonE(ed, "headingSlug", new_slug);
          _M0MPB3Map3setGsRPC14json4JsonE(ed, "placementChanged", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(placement_changed));
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(edited, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(ed));
          const _bind$6 = [];
          const ob = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(ob, "blockId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(old_id));
          _M0MPB3Map3setGsRPC14json4JsonE(ob, "revision", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(next_ver));
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(ordered_blocks, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(ob));
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(changed_block_ids, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(old_id));
        }
        break _L;
      }
      _tmp$2 = new_idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const removed_ids = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = removed_indices.len;
  const _bind$3 = removed_indices.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$2) {
      const idx_val = _bind$3[_];
      const old_idx = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(idx_val), -1));
      if (old_idx >= 0 && old_idx < existing.len) {
        if (old_idx < 0 || old_idx >= existing.len) {
          $panic();
        }
        const _bind$4 = existing.buf[old_idx];
        let old_block;
        if (_bind$4.$tag === 6) {
          const _Object = _bind$4;
          old_block = _Object._0;
        } else {
          const _bind$5 = [];
          old_block = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
        }
        const id = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(old_block, "blockId"));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(removed_ids, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(id));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(changed_block_ids, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(id));
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "created", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(created));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "edited", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(edited));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "placementUpdates", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(placement_updates));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "removedBlockIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(removed_ids));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "orderedBlocks", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(ordered_blocks));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "changedBlockIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(changed_block_ids));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations40build__active__blocks__after__diff__json(existing_json, plan_json, next_local_seq) {
  const existing = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(existing_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(plan_json);
  const _bind = [];
  const plan = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = [];
  const existing_by_id = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind$2, 0, 0), undefined);
  const _bind$3 = existing.len;
  const _bind$4 = existing.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const item = _bind$4[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _o = _Object._0;
        _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(existing_by_id, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(_o, "blockId")), _o);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$5 = [];
  const created_by_id = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind$5, 0, 0), undefined);
  const created = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(plan, "created"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  let _tmp$3 = 0;
  while (true) {
    const idx = _tmp$3;
    if (idx < created.len) {
      if (idx < 0 || idx >= created.len) {
        $panic();
      }
      const _bind$6 = created.buf[idx];
      if (_bind$6.$tag === 6) {
        const _Object = _bind$6;
        const _b = _Object._0;
        const id = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(_b, "blockId"));
        const _bind$7 = [];
        const stored = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(stored, "blockId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(id));
        _M0MPB3Map3setGsRPC14json4JsonE(stored, "position", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_b, "position"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
        _M0MPB3Map3setGsRPC14json4JsonE(stored, "localSequence", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(next_local_seq + (idx + 0)));
        _M0MPB3Map3setGsRPC14json4JsonE(stored, "headingSlug", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_b, "headingSlug"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        _M0MPB3Map3setGsRPC14json4JsonE(stored, "entityVersion", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(1));
        _M0MPB3Map3setGsRPC14json4JsonE(stored, "blockKind", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_b, "blockKind"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("prose")));
        _M0MPB3Map3setGsRPC14json4JsonE(stored, "contentHash", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_b, "contentHash"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
        _M0MPB3Map3setGsRPC14json4JsonE(stored, "body", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_b, "body"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
        _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(created_by_id, id, stored);
      }
      _tmp$3 = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = [];
  const edited_by_id = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind$6, 0, 0), undefined);
  const _bind$7 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(plan, "edited"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$8 = _bind$7.len;
  const _bind$9 = _bind$7.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$8) {
      const item = _bind$9[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _b = _Object._0;
        _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(edited_by_id, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(_b, "blockId")), _b);
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$10 = [];
  const placement_by_id = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind$10, 0, 0), undefined);
  const _bind$11 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(plan, "placementUpdates"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$12 = _bind$11.len;
  const _bind$13 = _bind$11.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$12) {
      const item = _bind$13[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _u = _Object._0;
        _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(placement_by_id, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(_u, "blockId")), _u);
      }
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const active = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$14 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(plan, "orderedBlocks"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$15 = _bind$14.len;
  const _bind$16 = _bind$14.buf;
  let _tmp$6 = 0;
  while (true) {
    const _ = _tmp$6;
    if (_ < _bind$15) {
      const entry_val = _bind$16[_];
      _L: {
        let entry;
        if (entry_val.$tag === 6) {
          const _Object = entry_val;
          entry = _Object._0;
        } else {
          break _L;
        }
        const id = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(entry, "blockId"));
        const _bind$17 = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(created_by_id, id);
        if (_bind$17 === undefined) {
        } else {
          const _Some = _bind$17;
          const _c = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(active, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(_c));
          break _L;
        }
        const _bind$18 = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(existing_by_id, id);
        let ex;
        if (_bind$18 === undefined) {
          break _L;
        } else {
          const _Some = _bind$18;
          ex = _Some;
        }
        const _bind$19 = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(edited_by_id, id);
        if (_bind$19 === undefined) {
        } else {
          const _Some = _bind$19;
          const _ed = _Some;
          const _bind$20 = [];
          const updated = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$20, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(updated, "blockId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(id));
          _M0MPB3Map3setGsRPC14json4JsonE(updated, "position", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_ed, "position"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
          _M0MPB3Map3setGsRPC14json4JsonE(updated, "localSequence", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(ex, "localSequence"), _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(0)));
          _M0MPB3Map3setGsRPC14json4JsonE(updated, "headingSlug", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_ed, "headingSlug"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
          _M0MPB3Map3setGsRPC14json4JsonE(updated, "entityVersion", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_ed, "nextVersion"), _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(1)));
          _M0MPB3Map3setGsRPC14json4JsonE(updated, "blockKind", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_ed, "blockKind"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("prose")));
          _M0MPB3Map3setGsRPC14json4JsonE(updated, "contentHash", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_ed, "contentHash"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
          _M0MPB3Map3setGsRPC14json4JsonE(updated, "body", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_ed, "body"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(active, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(updated));
          break _L;
        }
        const _bind$20 = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(placement_by_id, id);
        if (_bind$20 === undefined) {
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(active, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(ex));
        } else {
          const _Some = _bind$20;
          const _pu = _Some;
          const _bind$21 = [];
          const updated = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$21, 0, 0), undefined);
          const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(ex);
          while (true) {
            const _bind$22 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
            if (_bind$22 === undefined) {
              break;
            } else {
              const _Some$2 = _bind$22;
              const _x = _Some$2;
              const _k = _x._0;
              const _v = _x._1;
              _M0MPB3Map3setGsRPC14json4JsonE(updated, _k, _v);
              continue;
            }
          }
          _M0MPB3Map3setGsRPC14json4JsonE(updated, "position", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_pu, "position"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
          _M0MPB3Map3setGsRPC14json4JsonE(updated, "headingSlug", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_pu, "headingSlug"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(active, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(updated));
        }
        break _L;
      }
      _tmp$6 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(active), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations36resolve__primary__page__author__json(authors_json) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(authors_json);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _arr = _Some;
    if (_arr.len > 0) {
      if (0 >= _arr.len) {
        $panic();
      }
      const _bind$2 = _arr.buf[0];
      if (_bind$2.$tag === 6) {
        const _Object = _bind$2;
        const _first = _Object._0;
        const kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_first, "kind"), "");
        const id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_first, "id"), "");
        if ((kind === "user" || kind === "agent") && id.length > 0) {
          return new _M0TP37xmatrix7db__mbt23content__and__mutations17PagePrimaryAuthor(kind, id);
        }
      }
    }
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations36resolve__primary__page__author__jsonN6recordS3663;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations33build__page__block__preview__json(body) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "bodyPreview", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(body, 0, 500)));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations36extract__page__manifest__pairs__json(order_json, revisions_json) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(order_json);
  let order;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    order = _Some;
  }
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(revisions_json);
  const _bind$2 = [];
  const rev_map = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const pairs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$3 = order.len;
  const _bind$4 = order.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const item = _bind$4[_];
      if (item.$tag === 4) {
        const _String = item;
        const _id = _String._0;
        const _bind$5 = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(rev_map, _id));
        if (_bind$5.$tag === 1) {
          const _Some = _bind$5;
          const _rev = _Some._0;
          if (_M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(_rev) && _rev >= 1) {
            _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(pairs, _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_id), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_rev), 10))], 2)));
          }
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(pairs), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations36map__stored__page__block__rows__json(rows_json) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const row_val = _bind$2[_];
      _L: {
        let row;
        if (row_val.$tag === 6) {
          const _Object = row_val;
          row = _Object._0;
        } else {
          break _L;
        }
        const kind_raw = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(row, "block_kind"), "");
        const kind = kind_raw === "heading" || kind_raw === "program" ? kind_raw : "prose";
        const _bind$3 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "blockId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "block_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "position", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "position"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "localSequence", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "local_sequence")), 0)));
        let _tmp$2;
        _L$2: {
          _L$3: {
            const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(row, "heading_slug");
            if (_bind$4 === undefined) {
              break _L$3;
            } else {
              const _Some = _bind$4;
              const _x = _Some;
              if (_x.$tag === 4) {
                const _String = _x;
                const _s = _String._0;
                _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s);
              } else {
                break _L$3;
              }
            }
            break _L$2;
          }
          _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "headingSlug", _tmp$2);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "entityVersion", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "entity_version")), 1)));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "blockKind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(kind));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "contentHash", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "content_hash"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "body", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(row, "body"), "")));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations35build__page__created__columns__json(created_json, next_timeline_seq, next_local_seq) {
  const created = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(created_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const block_ids = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const timeline_seqs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const local_seqs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const content_hashes = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const payload_refs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const rank_seqs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const block_kinds = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const previews = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const bodies = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const positions = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const slugs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < created.len) {
      _L: {
        if (i < 0 || i >= created.len) {
          $panic();
        }
        const _bind = created.buf[i];
        let b;
        if (_bind.$tag === 6) {
          const _Object = _bind;
          b = _Object._0;
        } else {
          break _L;
        }
        const bid = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(b, "blockId"));
        const hash = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(b, "contentHash"));
        const body = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(b, "body"));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(block_ids, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(bid));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(timeline_seqs, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(next_timeline_seq + (i + 0)), 10)));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(local_seqs, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(next_local_seq + (i + 0)), 10)));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(content_hashes, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(hash));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(payload_refs, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(`inline:${hash}`));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(rank_seqs, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(`pblk:${bid}`));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(block_kinds, _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(b, "blockKind"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("prose")));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(previews, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations33build__page__block__preview__json(body)));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(bodies, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(body));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(positions, _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(b, "position"), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("")));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(slugs, _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(b, "headingSlug"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "blockIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(block_ids));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "timelineSeqs", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(timeline_seqs));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "localSeqs", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(local_seqs));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "contentHashes", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(content_hashes));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "payloadRefs", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(payload_refs));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "rankSeqs", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(rank_seqs));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "blockKinds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(block_kinds));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "previews", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(previews));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "bodies", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(bodies));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "positions", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(positions));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "slugs", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(slugs));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations38build__page__container__manifest__json(ordered_blocks_json, changed_block_ids, max_blocks) {
  const ordered = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(ordered_blocks_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const order = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = [];
  const block_revisions = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _bind$2 = ordered.len;
  const _bind$3 = ordered.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const val = _bind$3[_];
      _L: {
        let item;
        if (val.$tag === 6) {
          const _Object = val;
          item = _Object._0;
        } else {
          break _L;
        }
        const bid = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(item, "blockId"));
        const rev = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(item, "revision")), 1);
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(order, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(bid));
        _M0MPB3Map3setGsRPC14json4JsonE(block_revisions, bid, _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(rev));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const cap = changed_block_ids.length > max_blocks ? max_blocks : changed_block_ids.length;
  const changed = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < cap) {
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(changed, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(i >>> 0 < changed_block_ids.length ? changed_block_ids[i] : $oob()));
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "order", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(order));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "blockRevisions", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(block_revisions));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "changedBlockIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(changed));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations27norn__delivery__message__id(request_ref, epoch) {
  return `norn:${request_ref}:${_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(epoch), 10)}`;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations34clamp__norn__reschedule__delay__ms(delay_ms) {
  const v = delay_ms === delay_ms ? _M0MPC16double6Double7to__int(_M0MPC16double6Double5trunc(delay_ms)) : 100;
  return v < 100 ? 100 : v > 300000 ? 300000 : v;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations27clamp__norn__waiting__limit(limit) {
  const v = limit === limit ? _M0MPC16double6Double7to__int(_M0MPC16double6Double5trunc(limit)) : 200;
  return v < 1 ? 1 : v > 1000 ? 1000 : v;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations32normalize__norn__person__mention(label) {
  if (label === undefined) {
    return undefined;
  } else {
    const _Some = label;
    const _raw = _Some;
    const trimmed = _M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(_raw);
    let start = 0;
    while (true) {
      let _tmp;
      if (start < trimmed.length) {
        const _tmp$2 = start;
        _tmp = (_tmp$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$2) : $oob()) === 64;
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
    const clean = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(trimmed, start, trimmed.length);
    if (clean.length === 0) {
      return undefined;
    }
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < clean.length) {
        const c = i >>> 0 < clean.length ? clean.charCodeAt(i) : $oob();
        if (_M0FP37xmatrix7db__mbt23content__and__mutations10is__js__ws(c) || (c === 58 || (c === 40 || c === 41))) {
          return undefined;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return `@${clean}`;
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(m, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 0) {
        break _L;
      } else {
        return _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_x));
      }
    }
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
}
function _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(m, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        return _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s);
      } else {
        break _L;
      }
    }
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
}
function _M0FP37xmatrix7db__mbt23content__and__mutations24norn__branch__meta__into(row, out) {
  _M0MPB3Map3setGsRPC14json4JsonE(out, "programChannelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_channel_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "pageId", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "page_id"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "pageName", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "page_name"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "authorityUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "authority_user_id"))));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations34project__norn__request__rows__json(rows_json) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const row_val = _bind$2[_];
      _L: {
        let row;
        if (row_val.$tag === 6) {
          const _Object = row_val;
          row = _Object._0;
        } else {
          break _L;
        }
        _L$2: {
          _L$3: {
            const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(row, "request_id");
            if (_bind$3 === undefined) {
              break _L$3;
            } else {
              const _Some = _bind$3;
              const _x = _Some;
              if (_x.$tag === 0) {
                break _L$3;
              }
            }
            break _L$2;
          }
          break _L;
        }
        const _bind$3 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "requestId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "request_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "requestRef", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "request_ref"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "epoch", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "epoch")), 0)));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "holder", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "holder"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "deliveryMessageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "delivery_message_id"))));
        const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(row, "delivered_at");
        let _tmp$2;
        if (_bind$4 === undefined) {
          _tmp$2 = false;
        } else {
          const _Some = _bind$4;
          const _x = _Some;
          if (_x.$tag === 0) {
            _tmp$2 = false;
          } else {
            _tmp$2 = true;
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "delivered", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_tmp$2));
        const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(row, "settled_at");
        let _tmp$3;
        if (_bind$5 === undefined) {
          _tmp$3 = false;
        } else {
          const _Some = _bind$5;
          const _x = _Some;
          if (_x.$tag === 0) {
            _tmp$3 = false;
          } else {
            _tmp$3 = true;
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "settled", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_tmp$3));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "abandoned", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "abandoned")));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "brokeOff", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "broke_off")));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations32prepare__norn__pass__write__json(write_json, existing_request_ids) {
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(write_json);
  const _bind = [];
  const write = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const state = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(write, "state"));
  const delegated_ids = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const request_entries = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = [];
  const written_ids = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const _bind$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(write, "requests"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const req_val = _bind$5[_];
      _L: {
        let req;
        if (req_val.$tag === 6) {
          const _Object = req_val;
          req = _Object._0;
        } else {
          break _L;
        }
        const req_id = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(req, "requestId"));
        const req_ref = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(req, "requestRef"));
        const epoch = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(req, "epoch")), 0);
        _M0MPB3Map3setGsbE(written_ids, req_id, true);
        if (_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(req, "delegated")) {
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(delegated_ids, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(req_id));
        }
        const _bind$6 = [];
        const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "request_id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(req_id));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "request_ref", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(req_ref));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "epoch", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(epoch));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "holder", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(req, "holder"))));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "delivery_message_id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations27norn__delivery__message__id(req_ref, epoch)));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "settled", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(req, "settled")));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "channel_id", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(req, "channelId"));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(request_entries, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(entry));
        break _L;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const notice_entries = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$6 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(write, "notices"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$7 = _bind$6.len;
  const _bind$8 = _bind$6.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$7) {
      const n_val = _bind$8[_];
      _L: {
        let n;
        if (n_val.$tag === 6) {
          const _Object = n_val;
          n = _Object._0;
        } else {
          break _L;
        }
        const _bind$9 = [];
        const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "notice_id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(n, "noticeId"))));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "recipient", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(n, "recipient"))));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "body", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(n, "body"))));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(notice_entries, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(entry));
        break _L;
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let needs_cleanup = false;
  const _bind$9 = existing_request_ids.length;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$9) {
      const ex_id = existing_request_ids[_];
      if (!_M0MPB3Map8containsGsbE(written_ids, ex_id)) {
        needs_cleanup = true;
        break;
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const waits = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(write, "waits"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$10 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "delegatedIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(delegated_ids));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "requestEntries", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(request_entries));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "noticeEntries", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(notice_entries));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "needsDelegatorCleanup", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(needs_cleanup));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "waitsJson", state === "running" && waits.len > 0 ? _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(waits), false, 0, undefined)) : _M0FP37xmatrix7db__mbt23content__and__mutations5jnull());
  _M0MPB3Map3setGsRPC14json4JsonE(out, "stopReason", state === "running" ? _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(write, "stopReason") : _M0FP37xmatrix7db__mbt23content__and__mutations5jnull());
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations27project__norn__release__row(row) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "requestId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "request_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "authorityUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "authority_user_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "runId", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "run_id"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "mention", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "mention"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "holder", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "holder"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "requestRef", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "request_ref"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "deliveryMessageId", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "delivery_message_id"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "source", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "source"));
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(row, "reply_json");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "reply", _v);
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations34project__norn__channel__work__json(input_json) {
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(input_json);
  const _bind = [];
  const root = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const event_deliveries = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(root, "eventDeliveries"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const val = _bind$5[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const _bind$6 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "spaceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "space_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "eventId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "event_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "payload", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "payload_json"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "attempts", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "attempts")), 0)));
        let running;
        if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(row, "state"), _M0FP37xmatrix7db__mbt23content__and__mutations34project__norn__channel__work__jsonN6constrS3868)) {
          const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(row, "stop_reason");
          let _tmp$3;
          if (_bind$7 === undefined) {
            _tmp$3 = true;
          } else {
            const _Some = _bind$7;
            const _x = _Some;
            if (_x.$tag === 0) {
              _tmp$3 = true;
            } else {
              _tmp$3 = false;
            }
          }
          running = _tmp$3;
        } else {
          running = false;
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "running", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(running));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorityUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "authority_user_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "pageId", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "page_id"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "pageName", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "page_name"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorityAllowed", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "authority_allowed")));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(event_deliveries, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "eventDeliveries", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(event_deliveries));
  const closings = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$6 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(root, "closings"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$7 = _bind$6.len;
  const _bind$8 = _bind$6.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$7) {
      const val = _bind$8[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const _bind$9 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "requestId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "request_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "holder", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "holder"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "holderUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "holder_user_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "deliveryMessageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "delivery_message_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "source", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "source"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "reply", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "reply_json"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(closings, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "closings", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(closings));
  const notices = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$9 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(root, "notices"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$10 = _bind$9.len;
  const _bind$11 = _bind$9.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$10) {
      const val = _bind$11[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const _bind$12 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$12, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "noticeId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "notice_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "recipient", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "recipient"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "body", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "body"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorityUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "authority_user_id"))));
        const _bind$13 = _M0MPB3Map3getGsRPC14json4JsonE(row, "page_id");
        let _tmp$5;
        if (_bind$13 === undefined) {
          _tmp$5 = false;
        } else {
          const _Some = _bind$13;
          const _x = _Some;
          if (_x.$tag === 0) {
            _tmp$5 = false;
          } else {
            _tmp$5 = true;
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "onPage", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_tmp$5));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(notices, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "notices", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(notices));
  const releases = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$12 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(root, "releases"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$13 = _bind$12.len;
  const _bind$14 = _bind$12.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$13) {
      const val = _bind$14[_];
      if (val.$tag === 6) {
        const _Object = val;
        const _o = _Object._0;
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(releases, _M0FP37xmatrix7db__mbt23content__and__mutations27project__norn__release__row(_o));
      }
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "releases", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(releases));
  const delegated_away = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$15 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(root, "delegatedAway"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$16 = _bind$15.len;
  const _bind$17 = _bind$15.buf;
  let _tmp$6 = 0;
  while (true) {
    const _ = _tmp$6;
    if (_ < _bind$16) {
      const val = _bind$17[_];
      if (val.$tag === 6) {
        const _Object = val;
        const _o = _Object._0;
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(delegated_away, _M0FP37xmatrix7db__mbt23content__and__mutations27project__norn__release__row(_o));
      }
      _tmp$6 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "delegatedAway", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(delegated_away));
  const passes = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const pass_meta = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$18 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(root, "passes"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$19 = _bind$18.len;
  const _bind$20 = _bind$18.buf;
  let _tmp$7 = 0;
  while (true) {
    const _ = _tmp$7;
    if (_ < _bind$19) {
      const val = _bind$20[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const pid = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(passes, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(pid));
        const _bind$21 = [];
        const pm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$21, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(pm, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(pid));
        _M0MPB3Map3setGsRPC14json4JsonE(pm, "programChannelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "channel_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(pm, "pageId", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "page_id"));
        _M0MPB3Map3setGsRPC14json4JsonE(pm, "pageName", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "page_name"));
        _M0MPB3Map3setGsRPC14json4JsonE(pm, "authorityUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "authority_user_id"))));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(pass_meta, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(pm));
        break _L;
      }
      _tmp$7 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "passes", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(passes));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "passMeta", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(pass_meta));
  const deliveries = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$21 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(root, "deliveries"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$22 = _bind$21.len;
  const _bind$23 = _bind$21.buf;
  let _tmp$8 = 0;
  while (true) {
    const _ = _tmp$8;
    if (_ < _bind$22) {
      const val = _bind$23[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const _bind$24 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$24, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "requestId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "request_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "requestRef", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "request_ref"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "epoch", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "epoch")), 0)));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "holder", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "holder"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "deliveryMessageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "delivery_message_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorityUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "authority_user_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "programChannelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_channel_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "pageId", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "page_id"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "pageName", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "page_name"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "source", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "source"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorMention", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "author_mention"));
        const _bind$25 = _M0MPB3Map3getGsRPC14json4JsonE(row, "page_id");
        let _tmp$9;
        if (_bind$25 === undefined) {
          _tmp$9 = false;
        } else {
          const _Some = _bind$25;
          const _x = _Some;
          if (_x.$tag === 0) {
            _tmp$9 = false;
          } else {
            _tmp$9 = true;
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "onPage", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_tmp$9));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "handedOn", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "handed_on")));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "withPerson", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "with_person")));
        let _tmp$10;
        _L$2: {
          _L$3: {
            const _bind$26 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(row, "there_instance_id");
            const _bind$27 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(row, "there_mention");
            if (_bind$26 === undefined) {
              break _L$3;
            } else {
              const _Some = _bind$26;
              const _iid = _Some;
              if (_bind$27 === undefined) {
                break _L$3;
              } else {
                const _Some$2 = _bind$27;
                const _men = _Some$2;
                const _bind$28 = [];
                const t = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$28, 0, 0), undefined);
                _M0MPB3Map3setGsRPC14json4JsonE(t, "instanceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_iid));
                _M0MPB3Map3setGsRPC14json4JsonE(t, "mention", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_men));
                _tmp$10 = _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(t);
              }
            }
            break _L$2;
          }
          _tmp$10 = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "there", _tmp$10);
        let _tmp$11;
        _L$3: {
          _L$4: {
            const _bind$26 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(row, "addressed_instance_id");
            const _bind$27 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(row, "addressed_mention");
            if (_bind$26 === undefined) {
              break _L$4;
            } else {
              const _Some = _bind$26;
              const _iid = _Some;
              if (_bind$27 === undefined) {
                break _L$4;
              } else {
                const _Some$2 = _bind$27;
                const _men = _Some$2;
                const _bind$28 = [];
                const t = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$28, 0, 0), undefined);
                _M0MPB3Map3setGsRPC14json4JsonE(t, "instanceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_iid));
                _M0MPB3Map3setGsRPC14json4JsonE(t, "mention", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_men));
                _tmp$11 = _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(t);
              }
            }
            break _L$3;
          }
          _tmp$11 = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "addressed", _tmp$11);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "delegation", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "delegation_json"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "request", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "request_json"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(deliveries, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp$8 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "deliveries", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(deliveries));
  const reports = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$24 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(root, "reports"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$25 = _bind$24.len;
  const _bind$26 = _bind$24.buf;
  let _tmp$9 = 0;
  while (true) {
    const _ = _tmp$9;
    if (_ < _bind$25) {
      const val = _bind$26[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const _bind$27 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$27, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "state", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "state"))));
        const _bind$28 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(row, "harness_source");
        if (_bind$28 === undefined) {
        } else {
          const _Some = _bind$28;
          const _hs = _Some;
          _M0MPB3Map3setGsRPC14json4JsonE(item, "harnessSource", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_hs));
          const _bind$29 = _M0MPB3Map3getGsRPC14json4JsonE(row, "harness_answers");
          if (_bind$29 === undefined) {
          } else {
            const _Some$2 = _bind$29;
            const _x = _Some$2;
            if (_x.$tag === 0) {
            } else {
              _M0MPB3Map3setGsRPC14json4JsonE(item, "harnessAnswers", _x);
            }
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorMention", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "author_mention"));
        const _bind$29 = _M0MPB3Map3getGsRPC14json4JsonE(row, "page_id");
        let _tmp$10;
        if (_bind$29 === undefined) {
          _tmp$10 = false;
        } else {
          const _Some = _bind$29;
          const _x = _Some;
          if (_x.$tag === 0) {
            _tmp$10 = false;
          } else {
            _tmp$10 = true;
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "onPage", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_tmp$10));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorInstanceId", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "author_instance_id"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "name", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "page_name"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorityUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "authority_user_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "ended", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "ended_json"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "requests", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "requests_json"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        const app_refs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind$30 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(row, "app_refs_json"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$31 = _bind$30.len;
        const _bind$32 = _bind$30.buf;
        let _tmp$11 = 0;
        while (true) {
          const _$2 = _tmp$11;
          if (_$2 < _bind$31) {
            const r = _bind$32[_$2];
            if (r.$tag === 4) {
              const _String = r;
              const _s = _String._0;
              _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(app_refs, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
            }
            _tmp$11 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "appRefs", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(app_refs));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorityName", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "authority_name"));
        const people = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind$33 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(row, "people_json"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$34 = _bind$33.len;
        const _bind$35 = _bind$33.buf;
        let _tmp$12 = 0;
        while (true) {
          const _$2 = _tmp$12;
          if (_$2 < _bind$34) {
            const p = _bind$35[_$2];
            if (p.$tag === 6) {
              const _Object = p;
              const _po = _Object._0;
              const _bind$36 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_po, "userId");
              const _bind$37 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_po, "name");
              if (_bind$36 === undefined) {
              } else {
                const _Some = _bind$36;
                const _uid = _Some;
                if (_bind$37 === undefined) {
                } else {
                  const _Some$2 = _bind$37;
                  const _nm = _Some$2;
                  const _bind$38 = [];
                  const pe = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$38, 0, 0), undefined);
                  _M0MPB3Map3setGsRPC14json4JsonE(pe, "userId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_uid));
                  _M0MPB3Map3setGsRPC14json4JsonE(pe, "name", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_nm));
                  _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(people, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(pe));
                }
              }
            }
            _tmp$12 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "people", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(people));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(reports, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp$9 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "reports", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(reports));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations34project__norn__held__request__json(row_json, has_row) {
  if (!has_row) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("norn_request_unavailable", 404, "No such request", false);
  }
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(row_json);
  let row;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("norn_request_unavailable", 404, "No such request", false);
  } else {
    const _Some = _bind;
    row = _Some;
  }
  if (!_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "held")) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("norn_request_not_held", 403, "This request is not yours to answer", false);
  }
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(row, "settled_at");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 0) {
    } else {
      return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("norn_request_ended", 409, "The request has already ended", false);
    }
  }
  const _bind$3 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "requestId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "request_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "epoch", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "epoch")), 0)));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "holder", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "holder"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "deliveryMessageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "delivery_message_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "source", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "source"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "startedFor", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "started_for")));
  _M0FP37xmatrix7db__mbt23content__and__mutations24norn__branch__meta__into(row, out);
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations24collapse__ws__slice__120(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(len < 120 ? len : 120);
  let in_ws = true;
  let out_len = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix7db__mbt23content__and__mutations10is__js__ws(c)) {
        if (!in_ws) {
          in_ws = true;
        }
      } else {
        if (in_ws && out_len > 0) {
          if (out_len >= 120) {
            break;
          }
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
          out_len = out_len + 1 | 0;
        }
        if (out_len >= 120) {
          break;
        }
        in_ws = false;
        const _p = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(s, i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
        out_len = out_len + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations40group__norn__open__question__cards__json(rows_json) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind = [];
  const by_asker = _M0MPB3Map3MapGsRPB5ArrayGRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB5ArrayGRPC14json4JsonEEE(_bind, 0, 0), undefined);
  const _bind$2 = rows.len;
  const _bind$3 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const val = _bind$3[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const _bind$4 = _M0FP37xmatrix7db__mbt23content__and__mutations28json__get__nonempty__trimmed(row, "asker_instance_id");
        let asker;
        if (_bind$4 === undefined) {
          break _L;
        } else {
          const _Some = _bind$4;
          asker = _Some;
        }
        const _bind$5 = _M0FP37xmatrix7db__mbt23content__and__mutations28json__get__nonempty__trimmed(row, "request_ref");
        let req_ref;
        if (_bind$5 === undefined) {
          break _L;
        } else {
          const _Some = _bind$5;
          req_ref = _Some;
        }
        const _bind$6 = _M0MPB3Map3getGsRPB5ArrayGRPC14json4JsonEE(by_asker, asker);
        let list;
        if (_bind$6 === undefined) {
          const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          _M0MPB3Map3setGsRPB5ArrayGRPC14json4JsonEE(by_asker, asker, arr);
          list = arr;
        } else {
          const _Some = _bind$6;
          list = _Some;
        }
        if (list.len < 5) {
          const _bind$7 = [];
          const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(item, "requestRef", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(req_ref));
          _M0MPB3Map3setGsRPC14json4JsonE(item, "text", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations24collapse__ws__slice__120(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "text")))));
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(list, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(by_asker);
  while (true) {
    const _bind$5 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$5 === undefined) {
      break;
    } else {
      const _Some = _bind$5;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_v));
      continue;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations47prepare__norn__event__deliveries__enqueue__json(deliveries_json) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(deliveries_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const cap = rows.len > 200 ? 200 : rows.len;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < cap) {
      _L: {
        if (i < 0 || i >= rows.len) {
          $panic();
        }
        const _bind = rows.buf[i];
        let row;
        if (_bind.$tag === 6) {
          const _Object = _bind;
          row = _Object._0;
        } else {
          break _L;
        }
        const _bind$2 = [];
        const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "space_id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "spaceId"))));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "channel_id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "channelId"))));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "program_id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "programId"))));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "event_id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "eventId"))));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "payload_json", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "payload"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(entry));
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations38project__norn__holding__programs__json(rows_json, source_prefix) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const val = _bind$2[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const hold_kinds = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(row, "waits_json"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$4 = _bind$3.len;
        const _bind$5 = _bind$3.buf;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$4) {
            const w = _bind$5[_$2];
            if (w.$tag === 6) {
              const _Object = w;
              const _wo = _Object._0;
              if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_wo, "type"), _M0FP37xmatrix7db__mbt23content__and__mutations38project__norn__holding__programs__jsonN6constrS4092)) {
                const _bind$6 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_wo, "kind");
                if (_bind$6 === undefined) {
                } else {
                  const _Some = _bind$6;
                  const _k = _Some;
                  if (_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(_k, source_prefix)) {
                    _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(hold_kinds, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_k));
                  }
                }
              }
            }
            _tmp$2 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$6 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "channel_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "pageId", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "page_id"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "pageName", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "page_name"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorityUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "authority_user_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "holdKinds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(hold_kinds));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations35project__norn__page__programs__json(rows_json) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const val = _bind$2[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const _bind$3 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "name", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "page_name"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "channel_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "source", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "source"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "state", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "state"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "stopReason", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "stop_reason"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "retiredFromPageAt", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "retired_from_page_at"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "runs", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "runs")), 0)));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "ledger", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "ledger_json"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations38project__norn__waiting__programs__json(rows_json) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const val = _bind$2[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const _bind$3 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "spaceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "space_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "channel_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "pageId", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "page_id"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "pageName", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "page_name"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorityUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "authority_user_id"))));
        let _tmp$2;
        _L$2: {
          _L$3: {
            const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(row, "waits_json");
            if (_bind$4 === undefined) {
              break _L$3;
            } else {
              const _Some = _bind$4;
              const _x = _Some;
              if (_x.$tag === 5) {
                const _Array = _x;
                const _a = _Array._0;
                _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_a);
              } else {
                break _L$3;
              }
            }
            break _L$2;
          }
          _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "waits", _tmp$2);
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations46project__norn__retirable__page__programs__json(rows_json) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const val = _bind$2[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const _bind$3 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "spaceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "space_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "pageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "page_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "pageName", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "page_name"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "channel_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "source", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "source"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorityUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "authority_user_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "updatedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "updated_at"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "stopReason", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "stop_reason"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "endedError", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "ended_error"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "governance", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "is_governance")));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "agentSuggestOnly", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "agent_suggest_only")));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations37project__norn__person__requests__json(rows_json) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const val = _bind$2[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const _bind$3 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "requestRef", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "request_ref"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "channel_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "deliveryMessageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "delivery_message_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "deliveredAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "delivered_at"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "pageId", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "page_id"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "pageName", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "page_name"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "source", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "source"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorMention", _M0FP37xmatrix7db__mbt23content__and__mutations15norn__str__only(row, "author_mention"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "request", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "request_json"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations35project__norn__open__requests__json(rows_json) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const val = _bind$2[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const held = _M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "held");
        const asked = _M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "asked");
        if (!held && !asked) {
          break _L;
        }
        const _bind$3 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "requestRef", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "request_ref"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "holder", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "holder"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "programId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "program_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "text", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "text"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "by", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "by_iso"));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "held", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(held));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "asked", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(asked));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations29compute__billed__author__json(sender_kind, sender_id, snapshot_json, run_owner_user_id) {
  if (sender_kind === "user") {
    return new _M0TP37xmatrix7db__mbt23content__and__mutations12BilledAuthor(sender_id, "");
  }
  if (sender_kind === "agent") {
    const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(snapshot_json);
    const _bind = [];
    const snap = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
    let owner;
    if (run_owner_user_id === undefined) {
      owner = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(snap, "userId"), "");
    } else {
      const _Some = run_owner_user_id;
      owner = _Some;
    }
    const agent_name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(snap, "agentName"), "");
    let name_str;
    if (agent_name.length > 0) {
      name_str = agent_name;
    } else {
      const n = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(snap, "name"), "");
      name_str = n.length > 0 ? n : sender_id;
    }
    return new _M0TP37xmatrix7db__mbt23content__and__mutations12BilledAuthor(_M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(owner, 0, 300), _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(name_str, 0, 200));
  }
  return new _M0TP37xmatrix7db__mbt23content__and__mutations12BilledAuthor("", _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(sender_id, 0, 200));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations27is__billable__message__kind(sender_kind, message_kind, onboarding_kind) {
  const _p = "system";
  if (!(sender_kind === _p)) {
    return !_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(message_kind, "xmatrix.system.") && !(message_kind === onboarding_kind);
  } else {
    return false;
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations30decide__placement__target__ids(has_after, has_under, require_one) {
  if (has_after && has_under) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_command", 400, "afterMessageId and underMessageId cannot both be set", false);
  }
  if (require_one && (!has_after && !has_under)) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_command", 400, "Exactly one of afterMessageId or underMessageId is required", false);
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations27check__recall__undo__author(is_recalled, author_kind, author_id, principal_kind, principal_id) {
  return is_recalled && (!(author_kind === principal_kind) || !(author_id === principal_id)) ? _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("forbidden", 403, "Only the original author can undo a recalled block", false) : _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN4denyS4215(code, status, message) {
  return new _M0TP37xmatrix7db__mbt23content__and__mutations26MutableMessageAuthDecision("deny", code, status, message);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorization(access, principal_kind, principal_id, author_kind, author_id, message_kind, is_human_read_only, is_dismissible_problem) {
  if (access === "participant") {
    return _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN6recordS4216;
  }
  if (principal_kind === "user" && is_human_read_only) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN4denyS4215("message_not_editable", 409, "This system guide is read-only");
  }
  if (author_kind === principal_kind && author_id === principal_id) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN6recordS4216;
  }
  const is_collaborative_prose = (author_kind === "user" || author_kind === "agent") && message_kind === "xmatrix.message.text";
  if (access === "coedit") {
    if (principal_kind === "user" || principal_kind === "agent") {
      if (is_collaborative_prose) {
        return _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN6recordS4216;
      }
      return _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN4denyS4215("message_not_editable", 409, "System and app blocks cannot be edited collaboratively");
    }
    return _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN4denyS4215("forbidden", 403, "Principal cannot mutate this message");
  }
  if (access === "coedit_or_admin" && ((principal_kind === "user" || principal_kind === "agent") && is_collaborative_prose || principal_kind === "user" && is_dismissible_problem)) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN6recordS4216;
  }
  if (principal_kind === "user") {
    if (access === "coedit_or_admin") {
      return _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN6recordS4217;
    }
    return _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN6recordS4218;
  }
  if (access === "coedit_or_admin") {
    return _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN4denyS4215("message_not_editable", 409, "System and app blocks cannot be removed collaboratively");
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorizationN4denyS4215("forbidden", 403, "Principal cannot mutate this message");
}
function _M0FP37xmatrix7db__mbt23content__and__mutations37build__put__message__annotation__json(has_previous, previous_version, previous_created_at, annotation_id, namespace_str, message_id, author_user_id, author_label, payload_json, now) {
  const _bind = [];
  const target = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(target, "kind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("message"));
  _M0MPB3Map3setGsRPC14json4JsonE(target, "messageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(message_id));
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(annotation_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "namespace", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(namespace_str));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "target", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(target));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "authorUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(author_user_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "authorLabel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(author_label));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "payload", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__any(payload_json), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "version", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(has_previous ? previous_version + 1 : 1));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "createdAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(previous_created_at, now)));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "updatedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(now));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations32parse__live__audience__row__json(recipient_count, recipient_user_ids_json, instance_owner_user_ids_json) {
  if (recipient_count > 10000) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("live_recipient_limit_exceeded", 503, "Live recipients exceed 10000", false);
  }
  const recipients = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(recipient_user_ids_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(recipients, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(item)));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const owners = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$4 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(instance_owner_user_ids_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$5 = _bind$4.len;
  const _bind$6 = _bind$4.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$5) {
      const item = _bind$6[_];
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(owners, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(item)));
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (owners.len > 512) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("live_recipient_limit_exceeded", 503, "Active Run owners exceed 512", false);
  }
  const _bind$7 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "recipientUserIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(recipients));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceOwnerUserIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(owners));
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations35project__remaining__attention__json(channel_id, unread_count, message_id, kind, timeline_sequence, created_at_iso, kinds) {
  if (unread_count <= 0) {
    return undefined;
  }
  let msg_id;
  if (message_id === undefined) {
    return undefined;
  } else {
    const _Some = message_id;
    const _s = _Some;
    if (_s.length > 0) {
      msg_id = _s;
    } else {
      return undefined;
    }
  }
  let at;
  if (created_at_iso === undefined) {
    return undefined;
  } else {
    const _Some = created_at_iso;
    const _s = _Some;
    if (_s.length > 0) {
      at = _s;
    } else {
      return undefined;
    }
  }
  const _bind = [];
  const kind_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = kinds.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const k = kinds[_];
      _M0MPB3Map3setGsbE(kind_set, k, true);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const triggers = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _bind_buf = ["broadcast", "mention", "reply"];
  let _bind_len = 3;
  const _bind$3 = _bind_len;
  const _bind$4 = _bind_buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const tk = _bind$4[_];
      if (_M0MPB3Map8containsGsbE(kind_set, tk)) {
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(triggers, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(tk));
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$5 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "unreadAttentionCount", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(unread_count));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "lastAttentionAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(at));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "lastMessageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(msg_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "lastMessageSequence", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(timeline_sequence));
  let _tmp$3;
  if (kind === undefined) {
    _tmp$3 = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
  } else {
    const _Some = kind;
    const _s = _Some;
    _tmp$3 = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "primaryTriggerKind", _tmp$3);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "triggerKinds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(triggers));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "updatedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(at));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations35build__message__live__routing__json(channel_id, audience_json, attention_json, summaries_json, open_questions_json, has_open_questions) {
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(audience_json);
  const _bind = [];
  const aud = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const recipient_ids = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(aud, "recipientUserIds"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const owner_ids = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(aud, "instanceOwnerUserIds"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$2 = [];
  const recipient_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const _bind$3 = recipient_ids.len;
  const _bind$4 = recipient_ids.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const item = _bind$4[_];
      _M0MPB3Map3setGsbE(recipient_set, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(item), true);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$5 = [];
  const summary_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  const _bind$6 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(summaries_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$7 = _bind$6.len;
  const _bind$8 = _bind$6.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$7) {
      const val = _bind$8[_];
      _L: {
        let s;
        if (val.$tag === 6) {
          const _Object = val;
          s = _Object._0;
        } else {
          break _L;
        }
        const subj = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(s, "subject_id"));
        const at = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(s, "created_at"));
        const _bind$9 = [];
        const kind_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$9, 0, 0), undefined);
        const _bind$10 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(s, "kinds"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$11 = _bind$10.len;
        const _bind$12 = _bind$10.buf;
        let _tmp$4 = 0;
        while (true) {
          const _$2 = _tmp$4;
          if (_$2 < _bind$11) {
            const kv = _bind$12[_$2];
            _M0MPB3Map3setGsbE(kind_set, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(kv), true);
            _tmp$4 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const triggers = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        let _bind_buf = ["broadcast", "mention", "reply"];
        let _bind_len = 3;
        const _bind$13 = _bind_len;
        const _bind$14 = _bind_buf;
        let _tmp$5 = 0;
        while (true) {
          const _$2 = _tmp$5;
          if (_$2 < _bind$13) {
            const tk = _bind$14[_$2];
            if (_M0MPB3Map8containsGsbE(kind_set, tk)) {
              _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(triggers, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(tk));
            }
            _tmp$5 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$15 = [];
        const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$15, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(channel_id));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "unreadAttentionCount", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(s, "unread_count")), 0)));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "lastAttentionAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(at));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "lastMessageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(s, "message_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "lastMessageSequence", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(s, "timeline_sequence")), 0)));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "primaryTriggerKind", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(s, "kind"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "triggerKinds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(triggers));
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "updatedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(at));
        _M0MPB3Map3setGsRPC14json4JsonE(summary_map, subj, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(entry));
        break _L;
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$9 = [];
  const notif_by_user = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
  const user_order = new _M0TPB5ArrayGsE([], 0);
  const _bind$10 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(attention_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$11 = _bind$10.len;
  const _bind$12 = _bind$10.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$11) {
      const val = _bind$12[_];
      _L: {
        let item;
        if (val.$tag === 6) {
          const _Object = val;
          item = _Object._0;
        } else {
          break _L;
        }
        const subj = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(item, "subject_id"));
        if (!_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(subj, "user:")) {
          break _L;
        }
        const uid = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(subj, 5, subj.length);
        if (!_M0MPB3Map8containsGsbE(recipient_set, uid)) {
          break _L;
        }
        if (!_M0MPB3Map8containsGsRPC14json4JsonE(notif_by_user, uid)) {
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(user_order, uid);
        }
        const _bind$13 = [];
        const notif = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$13, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(notif, "reason", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(item, "kind"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        const _bind$14 = _M0MPB3Map3getGsRPC14json4JsonE(summary_map, subj);
        if (_bind$14 === undefined) {
        } else {
          const _Some = _bind$14;
          const _att_sum = _Some;
          _M0MPB3Map3setGsRPC14json4JsonE(notif, "attention", _att_sum);
        }
        const _bind$15 = [];
        const rec = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$15, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(rec, "userId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(uid));
        _M0MPB3Map3setGsRPC14json4JsonE(rec, "notification", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(notif));
        _M0MPB3Map3setGsRPC14json4JsonE(notif_by_user, uid, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(rec));
        break _L;
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const notifications = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$13 = user_order.len;
  const _bind$14 = user_order.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$13) {
      const uid = _bind$14[_];
      const _bind$15 = _M0MPB3Map3getGsRPC14json4JsonE(notif_by_user, uid);
      if (_bind$15 === undefined) {
      } else {
        const _Some = _bind$15;
        const _v = _Some;
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(notifications, _v);
      }
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$15 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$15, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "recipientUserIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(recipient_ids));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "recipientNotifications", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(notifications));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceOwnerUserIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(owner_ids));
  if (has_open_questions && owner_ids.len > 0) {
    const grouped = _M0FP37xmatrix7db__mbt23content__and__mutations40group__norn__open__question__cards__json(open_questions_json);
    const _bind$16 = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(grouped);
    if (_bind$16 === undefined) {
    } else {
      const _Some = _bind$16;
      const _g = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "openQuestionsByInstance", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(_g));
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations32extract__attachment__names__json(value_json) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(value_json);
  let arr;
  if (_bind === undefined) {
    const _bind$2 = [];
    return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(new _M0TPB9ArrayViewGsE(_bind$2, 0, 0));
  } else {
    const _Some = _bind;
    arr = _Some;
  }
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = arr.len;
  const _bind$3 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _o = _Object._0;
        const _bind$4 = _M0FP37xmatrix7db__mbt23content__and__mutations28json__get__nonempty__trimmed(_o, "name");
        if (_bind$4 === undefined) {
        } else {
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_o, "name"), ""));
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations36validate__active__message__placement(space_id, placement_space_id, state, shard_id) {
  let has_shard;
  if (shard_id === undefined) {
    has_shard = false;
  } else {
    const _Some = shard_id;
    const _s = _Some;
    has_shard = _s.length > 0;
  }
  let _tmp;
  if (!(placement_space_id === space_id)) {
    _tmp = true;
  } else {
    let _tmp$2;
    const _p = "active";
    if (!(state === _p)) {
      _tmp$2 = true;
    } else {
      _tmp$2 = !has_shard;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("space_placement_unavailable", 503, "Space placement is unavailable", true);
  } else {
    return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations38validate__supplied__message__placement(space_id, supplied_space_id, placement_epoch) {
  return !(supplied_space_id === space_id) || (!_M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(placement_epoch) || placement_epoch < 1) ? _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("space_placement_unavailable", 503, "Space placement is unavailable", true) : _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations34build__replier__presentation__json(snapshot_json, has_registration, registration_json) {
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(snapshot_json);
  const _bind = [];
  const snap = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const is_agent = _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(snap, "kind"), _M0FP37xmatrix7db__mbt23content__and__mutations34build__replier__presentation__jsonN6constrS4403);
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  if (is_agent && has_registration) {
    const _bind$3 = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__any(registration_json);
    if (_bind$3 === undefined) {
    } else {
      const _Some = _bind$3;
      const _r = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "registration", _r);
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(is_agent ? "agent" : "user"));
  const _bind$3 = _M0FP37xmatrix7db__mbt23content__and__mutations28json__get__nonempty__trimmed(snap, "label");
  let label;
  if (_bind$3 === undefined) {
    const _bind$4 = _M0FP37xmatrix7db__mbt23content__and__mutations28json__get__nonempty__trimmed(snap, "name");
    if (_bind$4 === undefined) {
      const _bind$5 = _M0FP37xmatrix7db__mbt23content__and__mutations28json__get__nonempty__trimmed(snap, "agentName");
      label = _bind$5 === undefined ? "Someone" : _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(snap, "agentName"), "Someone");
    } else {
      label = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(snap, "name"), "Someone");
    }
  } else {
    label = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(snap, "label"), "Someone");
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "label", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(label));
  const _bind$4 = _M0FP37xmatrix7db__mbt23content__and__mutations28json__get__nonempty__trimmed(snap, "avatarUrl");
  if (_bind$4 === undefined) {
  } else {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "avatarUrl", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(snap, "avatarUrl"), "")));
  }
  if (is_agent) {
    const _bind$5 = _M0FP37xmatrix7db__mbt23content__and__mutations28json__get__nonempty__trimmed(snap, "agentId");
    const _bind$6 = _M0FP37xmatrix7db__mbt23content__and__mutations28json__get__nonempty__trimmed(snap, "instanceId");
    if (_bind$5 === undefined) {
    } else {
      if (_bind$6 === undefined) {
      } else {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "agentId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(snap, "agentId"), "")));
        _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(snap, "instanceId"), "")));
      }
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations19is__uuid__lower__36(s) {
  if (s.length !== 36) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 36) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (i === 8 || (i === 13 || (i === 18 || i === 23))) {
        if (c !== 45) {
          return false;
        }
      } else {
        if (!_M0FP37xmatrix7db__mbt23content__and__mutations21is__ascii__hex__lower(c)) {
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
function _M0FP37xmatrix7db__mbt23content__and__mutations43validate__append__sender__and__final__reply(sender_kind, sender_id, principal_kind, principal_id, has_run_proof, final_reply_exec_id) {
  let _tmp;
  const _p = "user";
  if (!(sender_kind === _p)) {
    let _tmp$2;
    const _p$2 = "agent";
    if (!(sender_kind === _p$2)) {
      let _tmp$3;
      const _p$3 = "app";
      if (!(sender_kind === _p$3)) {
        const _p$4 = "system";
        _tmp$3 = !(sender_kind === _p$4);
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
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_command", 400, "senderKind is invalid", false);
  }
  if (final_reply_exec_id === undefined) {
  } else {
    const _Some = final_reply_exec_id;
    const _fid = _Some;
    if (!_M0FP37xmatrix7db__mbt23content__and__mutations19is__uuid__lower__36(_fid)) {
      return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_final_reply", 400, "Final reply requires a canonical execution UUID", false);
    }
    let _tmp$2;
    if (!has_run_proof) {
      _tmp$2 = true;
    } else {
      let _tmp$3;
      const _p$2 = "agent";
      if (!(principal_kind === _p$2)) {
        _tmp$3 = true;
      } else {
        let _tmp$4;
        const _p$3 = "agent";
        if (!(sender_kind === _p$3)) {
          _tmp$4 = true;
        } else {
          _tmp$4 = !(sender_id === principal_id);
        }
        _tmp$3 = _tmp$4;
      }
      _tmp$2 = _tmp$3;
    }
    if (_tmp$2) {
      return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("final_reply_requires_run", 403, "Final reply requires its authenticated Agent Run", false);
    }
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations42validate__append__attention__targets__json(targets_json, max_targets) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(targets_json);
  let arr;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok("[]");
  } else {
    const _Some = _bind;
    arr = _Some;
  }
  const _bind$2 = [];
  const seen = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$2, 0, 0), undefined);
  const order = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = arr.len;
  const _bind$4 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const item = _bind$4[_];
      let m;
      if (item.$tag === 6) {
        const _Object = item;
        m = _Object._0;
      } else {
        return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_attention_target", 400, "Attention target is invalid", false);
      }
      const subj = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(m, "subjectId"), "");
      const kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(m, "kind"), "");
      const valid_prefix = _M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(subj, "user:") && subj.length > 5 || _M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(subj, "agent:") && subj.length > 6;
      let _tmp$2;
      if (!valid_prefix) {
        _tmp$2 = true;
      } else {
        let _tmp$3;
        const _p = "mention";
        if (!(kind === _p)) {
          const _p$2 = "broadcast";
          _tmp$3 = !(kind === _p$2);
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      }
      if (_tmp$2) {
        return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_attention_target", 400, "Attention target is invalid", false);
      }
      if (!_M0MPB3Map8containsGssE(seen, subj)) {
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(order, subj);
      }
      _M0MPB3Map3setGssE(seen, subj, kind);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (order.len > max_targets) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("attention_target_limit_exceeded", 400, "Attention targets exceed 1000", false);
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$5 = order.len;
  const _bind$6 = order.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$5) {
      const subj = _bind$6[_];
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix7db__mbt23content__and__mutations4jstr(subj), _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGssE(seen, subj), "mention"))], 2)));
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations34validate__dingtalk__effect__append(principal_kind, sender_kind, sender_id, has_run_proof, has_final_reply, has_invocation_selections, has_attachments, has_reply_to, has_attention_targets, message_kind, message_id, command_id) {
  let _tmp;
  const _p = "user";
  if (!(principal_kind === _p)) {
    _tmp = true;
  } else {
    let _tmp$2;
    const _p$2 = "app";
    if (!(sender_kind === _p$2)) {
      _tmp$2 = true;
    } else {
      let _tmp$3;
      const _p$3 = "dingtalk";
      if (!(sender_id === _p$3)) {
        _tmp$3 = true;
      } else {
        let _tmp$4;
        if (has_run_proof) {
          _tmp$4 = true;
        } else {
          let _tmp$5;
          if (has_final_reply) {
            _tmp$5 = true;
          } else {
            let _tmp$6;
            if (has_invocation_selections) {
              _tmp$6 = true;
            } else {
              let _tmp$7;
              if (has_attachments) {
                _tmp$7 = true;
              } else {
                let _tmp$8;
                if (has_reply_to) {
                  _tmp$8 = true;
                } else {
                  let _tmp$9;
                  if (has_attention_targets) {
                    _tmp$9 = true;
                  } else {
                    let _tmp$10;
                    const _p$4 = "xmatrix.message.text";
                    if (!(message_kind === _p$4)) {
                      _tmp$10 = true;
                    } else {
                      _tmp$10 = !(message_id === command_id);
                    }
                    _tmp$9 = _tmp$10;
                  }
                  _tmp$8 = _tmp$9;
                }
                _tmp$7 = _tmp$8;
              }
              _tmp$6 = _tmp$7;
            }
            _tmp$5 = _tmp$6;
          }
          _tmp$4 = _tmp$5;
        }
        _tmp$3 = _tmp$4;
      }
      _tmp$2 = _tmp$3;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_command", 400, "Invalid DingTalk effect message", false);
  } else {
    return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations28check__sequence__reservation(channel_id, res_channel_id, res_sequence, expected_sequence, res_state, res_fact_digest, expected_record_digest) {
  return _M0IP016_24default__implPB2Eq10not__equalGOsE(res_channel_id, channel_id) || (res_sequence !== expected_sequence || _M0IPC16option6OptionPB2Eq5equalGsE(res_state, _M0FP37xmatrix7db__mbt23content__and__mutations28check__sequence__reservationN6constrS4470) && _M0IP016_24default__implPB2Eq10not__equalGOsE(res_fact_digest, expected_record_digest)) ? _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("message_sequence_reservation_invalid", 409, "Message sequence reservation is unavailable", false) : _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations41evaluate__agent__append__membership__json(members_json, owner_user_id, actor_user_id) {
  const members = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(members_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  let owner_is_member = false;
  let caller_may_launch = false;
  const _bind = members.len;
  const _bind$2 = members.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      _L: {
        let m;
        if (item.$tag === 6) {
          const _Object = item;
          m = _Object._0;
        } else {
          break _L;
        }
        const uid = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(m, "user_id"));
        const role = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(m, "role"));
        if (uid === owner_user_id) {
          owner_is_member = true;
        }
        if (uid === actor_user_id && (role === "owner" || (role === "admin" || (role === "member" || role === "participant" && actor_user_id === owner_user_id)))) {
          caller_may_launch = true;
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix7db__mbt23content__and__mutations21AgentAppendMembership(owner_is_member, caller_may_launch);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations39validate__cross__channel__agent__append(key_space_id, space_id, has_execution_cancellation, source_agent_ok, source_owner_ok, target_agent_ok, target_owner_ok) {
  if (!(key_space_id === space_id)) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations39validate__cross__channel__agent__appendN6recordS4494;
  }
  if (has_execution_cancellation) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations39validate__cross__channel__agent__appendN6recordS4495;
  }
  if (!source_agent_ok || (!source_owner_ok || (!target_agent_ok || !target_owner_ok))) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations39validate__cross__channel__agent__appendN6recordS4496;
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations39validate__cross__channel__agent__appendN6recordS4497;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations26can__certify__message__ask(certify, sender_kind, message_kind, principal_kind, principal_id, sender_id, has_attention_body, attention_body, has_invocation_targets, has_user_attention, has_attachments) {
  return certify && (sender_kind === "user" && (message_kind === "xmatrix.message.text" && (principal_kind === "user" && (principal_id === sender_id && (has_attention_body && (!has_invocation_targets && (!has_user_attention && (_M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(attention_body).length > 0 || has_attachments))))))));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations36project__sender__identity__row__json(kind, row_json, has_row) {
  if (!has_row) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("message_sender_unavailable", 409, "Message sender is unavailable", false);
  }
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(row_json);
  let row;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("message_sender_unavailable", 409, "Message sender is unavailable", false);
  } else {
    const _Some = _bind;
    row = _Some;
  }
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  if (kind === "user") {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("user"));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "user_id"))));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "email", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "email"));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "displayName", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "display_name"));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "avatarUrl", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "avatar_url"));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "version", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "version")), 0)));
  } else {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("agent"));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "instance_id"))));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "name", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "name"))));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "runtime", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "runtime"))));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "ownerUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "owner_user_id"))));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "ownerEmail", _M0FP37xmatrix7db__mbt23content__and__mutations14norn__opt__str(row, "owner_email"));
    let _tmp;
    _L: {
      _L$2: {
        const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(row, "metadata_json");
        if (_bind$3 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$3;
          const _x = _Some;
          if (_x.$tag === 6) {
            const _Object = _x;
            const _m = _Object._0;
            _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(_m);
          } else {
            break _L$2;
          }
        }
        break _L;
      }
      const _bind$3 = [];
      _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(_M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "metadata", _tmp);
    _M0MPB3Map3setGsRPC14json4JsonE(out, "version", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "version")), 0)));
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations32project__thread__root__row__jsonN7unavailS4531() {
  return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("thread_root_unavailable", 409, "Thread root is no longer a live supported message in the parent Channel", false);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations32project__thread__root__row__json(row_json, has_row, sent_at, edited_at) {
  if (!has_row) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations32project__thread__root__row__jsonN7unavailS4531();
  }
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(row_json);
  let row;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations32project__thread__root__row__jsonN7unavailS4531();
  } else {
    const _Some = _bind;
    row = _Some;
  }
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(row, "recalled_at");
  let recalled;
  if (_bind$2 === undefined) {
    recalled = false;
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 0) {
      recalled = false;
    } else {
      recalled = true;
    }
  }
  const author_kind = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "author_kind"));
  const msg_kind = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "message_kind"));
  _L: {
    _L$2: {
      if (recalled) {
        break _L$2;
      } else {
        _L$3: {
          const _p = "user";
          if (!(author_kind === _p)) {
            const _p$2 = "agent";
            if (!(author_kind === _p$2)) {
              break _L$2;
            } else {
              break _L$3;
            }
          } else {
            break _L$3;
          }
        }
        if (msg_kind === undefined) {
          break _L$2;
        }
      }
      break _L;
    }
    return _M0FP37xmatrix7db__mbt23content__and__mutations32project__thread__root__row__jsonN7unavailS4531();
  }
  const _bind$3 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "messageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "message_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "channel_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "sequence", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "timeline_sequence")), 0)));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "authorKind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(author_kind));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "authorId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "author_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "messageKind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(msg_kind, "")));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "entityVersion", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "entity_version")), 0)));
  let _tmp;
  if (sent_at === undefined) {
    _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
  } else {
    const _Some = sent_at;
    const _s = _Some;
    _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "sentAt", _tmp);
  if (edited_at === undefined) {
  } else {
    const _Some = edited_at;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "editedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "payloadKind", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "payload_kind"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "payloadSchemaVersion", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "payload_schema_version"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "bodyHash", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "body_hash"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "senderSnapshotDigest", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "sender_snapshot_digest"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "recordDigest", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "record_digest"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  let _tmp$2;
  _L$2: {
    _L$3: {
      const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(row, "record_encoded_bytes");
      if (_bind$4 === undefined) {
        break _L$3;
      } else {
        const _Some = _bind$4;
        const _x = _Some;
        if (_x.$tag === 0) {
          break _L$3;
        } else {
          _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_x), 0));
        }
      }
      break _L$2;
    }
    _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "recordEncodedBytes", _tmp$2);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "searchRankSeq", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "search_rank_sequence"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  const _bind$4 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "payload_bundle_base64"));
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _b = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "payloadBundleBase64", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_b));
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations37validate__http__append__receipt__jsonN18base__with__statusS4560(_env, status) {
  const message_id = _env._2;
  const channel_id = _env._1;
  const observed_at = _env._0;
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "schemaVersion", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(1));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "messageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(message_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "observedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(observed_at));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(status));
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations37validate__http__append__receipt__json(row_json, space_id, channel_id, message_id, principal_id, has_run_proof, run_proof_instance_id, expected_body_hash, observed_at) {
  const _env = { _0: observed_at, _1: channel_id, _2: message_id };
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(row_json);
  let row;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("receipt_unavailable", 503, "Message receipt could not be read", true);
  } else {
    const _Some = _bind;
    row = _Some;
  }
  let receipt;
  _L: {
    _L$2: {
      const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(row, "receipt");
      if (_bind$2 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        switch (_x.$tag) {
          case 0: {
            break _L$2;
          }
          case 6: {
            const _Object = _x;
            receipt = _Object._0;
            break;
          }
          default: {
            return _M0FP37xmatrix7db__mbt23content__and__mutations37validate__http__append__receipt__jsonN18base__with__statusS4560(_env, "receipt_unavailable");
          }
        }
      }
      break _L;
    }
    return _M0FP37xmatrix7db__mbt23content__and__mutations37validate__http__append__receipt__jsonN18base__with__statusS4560(_env, _M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "message_exists") ? "receipt_unavailable" : "not_found");
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(row, "publication");
  let publication;
  if (_bind$2 === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations37validate__http__append__receipt__jsonN18base__with__statusS4560(_env, "receipt_unavailable");
  } else {
    const _Some = _bind$2;
    publication = _Some;
  }
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(receipt, "senderSnapshot");
  const _bind$3 = [];
  const sender = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
  const sender_kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(sender, "kind"), "");
  let sender_id;
  if (sender_kind === "agent") {
    const _bind$4 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(sender, "agentId");
    if (_bind$4 === undefined) {
      sender_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(sender, "identityId"), "");
    } else {
      const _Some = _bind$4;
      sender_id = _Some;
    }
  } else {
    sender_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(sender, "userId"), "");
  }
  const sender_instance_id = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(sender, "instanceId");
  let _tmp$2;
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(receipt, "channelId"), channel_id)) {
    _tmp$2 = true;
  } else {
    let _tmp$3;
    if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(receipt, "messageId"), message_id)) {
      _tmp$3 = true;
    } else {
      let _tmp$4;
      if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(receipt, "spaceId"), space_id)) {
        _tmp$4 = true;
      } else {
        let _tmp$5;
        if (has_run_proof) {
          let _tmp$6;
          const _p = "agent";
          if (!(sender_kind === _p)) {
            _tmp$6 = true;
          } else {
            _tmp$6 = !(sender_id === principal_id) || _M0IP016_24default__implPB2Eq10not__equalGOsE(sender_instance_id, run_proof_instance_id);
          }
          _tmp$5 = _tmp$6;
        } else {
          _tmp$5 = false;
        }
        _tmp$4 = _tmp$5;
      }
      _tmp$3 = _tmp$4;
    }
    _tmp$2 = _tmp$3;
  }
  if (_tmp$2) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations37validate__http__append__receipt__jsonN18base__with__statusS4560(_env, "receipt_unavailable");
  }
  const body_hash = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(receipt, "bodyHash"), "");
  const seq = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__num(receipt, "sequence"), 0);
  const pub_seq = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(publication, "sequence")), -1);
  let _tmp$3;
  let _tmp$4;
  const _p = "user";
  if (!(sender_kind === _p)) {
    const _p$2 = "agent";
    _tmp$4 = !(sender_kind === _p$2);
  } else {
    _tmp$4 = false;
  }
  if (_tmp$4) {
    _tmp$3 = true;
  } else {
    _tmp$3 = sender_id.length === 0 || (!_M0FP37xmatrix7db__mbt23content__and__mutations17is__hex__lower__n(body_hash, 64) || (!_M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(seq) || (seq < 1 || (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(publication, "bodyHash"), body_hash) || (pub_seq !== seq || (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(publication, "senderKind"), sender_kind) || _M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(publication, "senderId"), sender_id)))))));
  }
  if (_tmp$3) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations37validate__http__append__receipt__jsonN18base__with__statusS4560(_env, "receipt_unavailable");
  }
  if (expected_body_hash === undefined) {
  } else {
    const _Some = expected_body_hash;
    const _ebh = _Some;
    if (!(_ebh === body_hash)) {
      return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("idempotency_conflict", 409, "This message id was committed with different content", false);
    }
  }
  const _bind$4 = [];
  const sender_out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(sender_out, "kind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(sender_kind));
  _M0MPB3Map3setGsRPC14json4JsonE(sender_out, "id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(sender_id));
  if (sender_instance_id === undefined) {
  } else {
    const _Some = sender_instance_id;
    const _iid = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(sender_out, "instanceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_iid));
  }
  const _bind$5 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "schemaVersion", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(1));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "messageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(message_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "observedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(observed_at));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("committed"));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "sequence", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(seq));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "bodyHash", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(body_hash));
  const _bind$6 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(receipt, "agentSendFingerprint");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _fp = _Some;
    if (_M0FP37xmatrix7db__mbt23content__and__mutations17is__hex__lower__n(_fp, 64)) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "agentSendFingerprint", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_fp));
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "sender", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(sender_out));
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations32decide__move__message__prechecks(message_id, target_id, mode, child_ids, has_resolved_parent) {
  if (target_id === message_id) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_position_target", 400, "Cannot move a block relative to itself", false);
  }
  const _bind = child_ids.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const cid = child_ids[_];
      if (cid === target_id) {
        return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_position_target", 400, "Cannot move a block relative to one of its own child blocks", false);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (mode === "under" && child_ids.length > 0) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("cannot_nest_parent_block", 400, "Cannot move a block that has child blocks under another block (nesting is capped at one level); move it with after:<targetId> instead", false);
  }
  if (child_ids.length > 0 && has_resolved_parent) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("cannot_nest_parent_block", 400, "Cannot move a block that has child blocks inside another block's children (nesting is capped at one level); move it with after:<topLevelBlockId> instead", false);
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations33clamp__message__move__list__limit(limit, has_limit) {
  const raw = has_limit && limit === limit ? _M0MPC16double6Double7to__int(_M0MPC16double6Double5trunc(limit)) : 50;
  return raw < 1 ? 1 : raw > 200 ? 200 : raw;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations31compute__cutover__chunk__ranges(item_byte_lengths, max_rows, max_bytes) {
  const ranges = new _M0TPB5ArrayGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE([], 0);
  const n = item_byte_lengths.length;
  let start = 0;
  let count = 0;
  let current_bytes = 2;
  const row_cap = max_rows;
  const byte_cap = max_bytes;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const item_bytes = (i >>> 0 < item_byte_lengths.length ? item_byte_lengths[i] : $oob()) + 1 | 0;
      if (count > 0 && (count >= row_cap || (current_bytes + item_bytes | 0) > byte_cap)) {
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(ranges, new _M0TP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRange(start, i));
        start = i;
        count = 0;
        current_bytes = 2;
      }
      count = count + 1 | 0;
      current_bytes = current_bytes + item_bytes | 0;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (count > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(ranges, new _M0TP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRange(start, n));
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(new _M0TPB9ArrayViewGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(ranges.buf, 0, ranges.len));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations29compute__cutover__cursor__pos(position, timeline_sequence) {
  if (position === undefined) {
  } else {
    const _Some = position;
    const _p = _Some;
    if (_p.length > 0) {
      return _p;
    }
  }
  const len = timeline_sequence.length;
  if (len >= 19) {
    return timeline_sequence;
  } else {
    const buf = _M0MPB13StringBuilder21StringBuilder_2einner(19);
    let _tmp = 0;
    while (true) {
      const _i = _tmp;
      if (_i < (19 - len | 0)) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 48);
        _tmp = _i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    buf.val = `${buf.val}${timeline_sequence}`;
    return buf.val;
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations36select__document__blocks__read__plan(limit, has_endpoints, has_before_sequence, has_before_position, has_before_block_id, has_after_position, has_after_block_id) {
  const trunc_limit = limit === limit ? _M0MPC16double6Double7to__int(_M0MPC16double6Double5trunc(limit)) : 1;
  const clamped = trunc_limit < 1 ? 1 : trunc_limit > 200 ? 200 : trunc_limit;
  const fetch_limit = clamped + 1 | 0;
  return has_endpoints ? new _M0TP37xmatrix7db__mbt23content__and__mutations22DocumentBlocksReadPlan("endpoints", "channel_document_blocks_read_endpoints_v2", false, fetch_limit) : has_before_sequence ? new _M0TP37xmatrix7db__mbt23content__and__mutations22DocumentBlocksReadPlan("before_seq", "channel_document_blocks_read_before_seq_v2", false, fetch_limit) : has_before_position && has_before_block_id ? new _M0TP37xmatrix7db__mbt23content__and__mutations22DocumentBlocksReadPlan("before_pair", "channel_document_blocks_read_before_pair_v3", false, fetch_limit) : has_before_position ? new _M0TP37xmatrix7db__mbt23content__and__mutations22DocumentBlocksReadPlan("before_pos", "channel_document_blocks_read_before_pos_v3", false, fetch_limit) : has_after_position && has_after_block_id ? new _M0TP37xmatrix7db__mbt23content__and__mutations22DocumentBlocksReadPlan("after_pair", "channel_document_blocks_read_after_pair_v2", true, fetch_limit) : has_after_position ? new _M0TP37xmatrix7db__mbt23content__and__mutations22DocumentBlocksReadPlan("after_pos", "channel_document_blocks_read_after_pos_v2", true, fetch_limit) : new _M0TP37xmatrix7db__mbt23content__and__mutations22DocumentBlocksReadPlan("tail", "channel_document_blocks_read_tail_v3", false, fetch_limit);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations24decide__cutover__confirm(has_row, storage_mode, has_content_revision, content_revision, has_cutover_revision, cutover_revision, current_xmin, expected_xmin, expected_revision) {
  let _tmp;
  if (!has_row) {
    _tmp = true;
  } else {
    const _p = "document";
    _tmp = !(storage_mode === _p);
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations24decide__cutover__confirmN6recordS4654;
  }
  const cur_rev = has_content_revision ? content_revision : expected_revision;
  const xmin_match = expected_xmin.length > 0 && current_xmin === expected_xmin;
  const rev_match = has_cutover_revision && cutover_revision === expected_revision;
  return xmin_match || (rev_match || cur_rev >= expected_revision) ? new _M0TP37xmatrix7db__mbt23content__and__mutations22CutoverConfirmDecision(true, cur_rev) : _M0FP37xmatrix7db__mbt23content__and__mutations24decide__cutover__confirmN6recordS4655;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations33map__document__comment__row__json(row_json, created_at, updated_at) {
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(row_json);
  const _bind = [];
  const row = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "commentId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "comment_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "channel_id"))));
  const _bind$3 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "anchor_block_id"));
  let _tmp$2;
  if (_bind$3 === undefined) {
    _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
  } else {
    const _Some = _bind$3;
    const _s = _Some;
    _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "anchorBlockId", _tmp$2);
  const _bind$4 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "end_block_id"));
  let _tmp$3;
  if (_bind$4 === undefined) {
    _tmp$3 = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
  } else {
    const _Some = _bind$4;
    const _s = _Some;
    _tmp$3 = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "endBlockId", _tmp$3);
  const cross_source = _M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "cross_source");
  const _bind$5 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(row, "payload_json");
  let payload_anchor_doc;
  if (_bind$5 === undefined) {
    payload_anchor_doc = false;
  } else {
    const _Some = _bind$5;
    const _p = _Some;
    payload_anchor_doc = _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_p, "anchorKind"), _M0FP37xmatrix7db__mbt23content__and__mutations33map__document__comment__row__jsonN6constrS4668);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "native", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(cross_source || payload_anchor_doc));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "crossSource", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(cross_source));
  let _tmp$4;
  _L: {
    _L$2: {
      const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(row, "source_spans_json");
      if (_bind$6 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$6;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          const _a = _Array._0;
          _tmp$4 = _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_a);
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    _tmp$4 = _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "sourceSpans", _tmp$4);
  const restricted = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(row, "restricted_page_ids");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _a = _Array._0;
      const _bind$7 = _a.len;
      const _bind$8 = _a.buf;
      let _tmp$5 = 0;
      while (true) {
        const _ = _tmp$5;
        if (_ < _bind$7) {
          const item = _bind$8[_];
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(restricted, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(item)));
          _tmp$5 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "restrictedPageIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(restricted));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "payload", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "payload_json"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  const status_raw = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(row, "status"), "");
  const status = status_raw === "resolved" ? "resolved" : status_raw === "resolving" ? "resolving" : "open";
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(status));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "authorUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "author_user_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "authorLabel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "author_label"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "version", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "version")), 0)));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "createdAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(created_at));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "updatedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(updated_at));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations31map__document__block__row__json(row_json, archived_at, created_at, updated_at) {
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(row_json);
  const _bind = [];
  const row = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "blockId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "block_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "position", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "position"))));
  const _bind$3 = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "legacy_sequence"));
  let _tmp$2;
  if (_bind$3.$tag === 1) {
    const _Some = _bind$3;
    const _n = _Some._0;
    _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_n);
  } else {
    _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "legacySequence", _tmp$2);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "blockKind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "block_kind"))));
  const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(row, "annotations");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _a = _Array._0;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "annotations", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_a));
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "body", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "body"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "entityVersion", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "entity_version")), 0)));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "authorKind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "author_kind"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "authorId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "author_id"))));
  let _tmp$3;
  _L: {
    _L$2: {
      const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(row, "attachments_json");
      if (_bind$5 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$5;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          const _a = _Array._0;
          _tmp$3 = _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_a);
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    _tmp$3 = _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "attachments", _tmp$3);
  let _tmp$4;
  _L$2: {
    _L$3: {
      const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(row, "metadata_json");
      if (_bind$5 === undefined) {
        break _L$3;
      } else {
        const _Some = _bind$5;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          const _m = _Object._0;
          _tmp$4 = _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(_m);
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    const _bind$5 = [];
    _tmp$4 = _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(_M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "metadata", _tmp$4);
  let _tmp$5;
  if (archived_at === undefined) {
    _tmp$5 = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
  } else {
    const _Some = archived_at;
    const _s = _Some;
    _tmp$5 = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "archivedAt", _tmp$5);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "createdAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(created_at));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "updatedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(updated_at));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations49extract__attachment__presentation__residual__json(att_json) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(att_json);
  let att;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    att = _Some;
  }
  let keys_buf = ["durationMs", "width", "height", "transcodingStatus"];
  let keys_len = 4;
  const _bind$2 = [];
  const residual = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _bind$3 = keys_len;
  const _bind$4 = keys_buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const key = _bind$4[_];
      const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(att, key);
      if (_bind$5 === undefined) {
      } else {
        const _Some = _bind$5;
        const _v = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(residual, key, _v);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return residual.size === 0 ? undefined : _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(residual), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations41prepare__document__comment__payload__json(payload_json, native_doc) {
  if (!native_doc) {
    return payload_json;
  }
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(payload_json);
  if (_bind === undefined) {
    return payload_json;
  } else {
    const _Some = _bind;
    const _m = _Some;
    const _bind$2 = [];
    const copy = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
    while (true) {
      const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$3 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$3;
        const _x = _Some$2;
        const _k = _x._0;
        const _v = _x._1;
        _M0MPB3Map3setGsRPC14json4JsonE(copy, _k, _v);
        continue;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(copy, "anchorKind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("document"));
    return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(copy), false, 0, undefined);
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations36validate__cutover__head__and__parity(has_head, storage_mode, head_revision, expected_revision, drifted_count, orphan_count) {
  let _tmp;
  if (!has_head) {
    _tmp = true;
  } else {
    let _tmp$2;
    const _p = "document";
    if (!(storage_mode === _p)) {
      _tmp$2 = true;
    } else {
      _tmp$2 = head_revision !== expected_revision;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("revision_conflict", 409, "Channel document head revision did not match locked cutover revision.", false);
  }
  if (drifted_count !== 0 || orphan_count !== 0) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("cutover_parity_mismatch", 500, `Channel cutover parity mismatch: drifted=${_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(drifted_count), 10)}, orphans=${_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(orphan_count), 10)}`, false);
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations39build__flow__comment__move__batch__json(changes_json) {
  const changes = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(changes_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const comment_ids = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const block_ids = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const end_block_ids = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const anchor_jsons = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const expected_versions = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = changes.len;
  const _bind$2 = changes.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const val = _bind$2[_];
      _L: {
        let c;
        if (val.$tag === 6) {
          const _Object = val;
          c = _Object._0;
        } else {
          break _L;
        }
        const bid = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(c, "blockId"));
        const _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(c, "anchor");
        const _bind$3 = [];
        const anchor = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
        const end_bid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(anchor, "endChunkId"), bid);
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(comment_ids, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(c, "id"))));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(block_ids, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(bid));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(end_block_ids, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(end_bid));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(anchor_jsons, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(anchor), false, 0, undefined)));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(expected_versions, _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(c, "expectedVersion")), 0)));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "commentIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(comment_ids));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "blockIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(block_ids));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "endBlockIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(end_block_ids));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "anchorJsons", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(anchor_jsons));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "expectedVersions", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(expected_versions));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations28parse__content__basic__scope(scope_id) {
  return _M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(scope_id, "space:") && scope_id.length > 6 ? new _M0TP37xmatrix7db__mbt23content__and__mutations17ContentBasicScope(true, "space", _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(scope_id, 6, scope_id.length)) : _M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(scope_id, "channel:") && scope_id.length > 8 ? new _M0TP37xmatrix7db__mbt23content__and__mutations17ContentBasicScope(true, "channel", _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(scope_id, 8, scope_id.length)) : _M0FP37xmatrix7db__mbt23content__and__mutations28parse__content__basic__scopeN6recordS4794;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations41validate__create__content__intent__window(expires_ms, now_ms, max_ttl_ms, purpose, has_reader_user) {
  if (expires_ms <= now_ms || expires_ms > now_ms + max_ttl_ms) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_blob_intent", 400, "blob expiry is invalid", false);
  }
  if (purpose === undefined) {
  } else {
    const _Some = purpose;
    const _p = _Some;
    let _tmp;
    let _tmp$2;
    const _p$2 = "summon_decision";
    if (!(_p === _p$2)) {
      const _p$3 = "connector_result";
      _tmp$2 = !(_p === _p$3);
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      _tmp = true;
    } else {
      _tmp = !has_reader_user;
    }
    if (_tmp) {
      return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_decision_scope", 400, "Private record upload requires a restricted scope", false);
    }
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations39check__existing__content__intent__match(row_space_id, expected_space_id, row_scope_id, expected_scope_id, row_content_hash, expected_content_hash, row_object_key, expected_object_key, row_purpose, expected_purpose, row_encoded_bytes, expected_encoded_bytes, row_status, row_expires_iso, expected_expires_iso) {
  let _tmp;
  if (!(row_space_id === expected_space_id)) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (!(row_scope_id === expected_scope_id)) {
      _tmp$2 = true;
    } else {
      let _tmp$3;
      if (!(row_content_hash === expected_content_hash)) {
        _tmp$3 = true;
      } else {
        let _tmp$4;
        if (!(row_object_key === expected_object_key)) {
          _tmp$4 = true;
        } else {
          let _tmp$5;
          if (_M0IP016_24default__implPB2Eq10not__equalGOsE(row_purpose, expected_purpose)) {
            _tmp$5 = true;
          } else {
            let _tmp$6;
            if (row_encoded_bytes !== expected_encoded_bytes) {
              _tmp$6 = true;
            } else {
              let _tmp$7;
              const _p = "pending";
              if (!(row_status === _p)) {
                _tmp$7 = true;
              } else {
                _tmp$7 = !(row_expires_iso === expected_expires_iso);
              }
              _tmp$6 = _tmp$7;
            }
            _tmp$5 = _tmp$6;
          }
          _tmp$4 = _tmp$5;
        }
        _tmp$3 = _tmp$4;
      }
      _tmp$2 = _tmp$3;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("blob_intent_conflict", 409, "intentId was reused with another payload", false);
  } else {
    return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations32serialize__content__intent__json(row_json, created_at, expires_at, sha256_hex) {
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(row_json);
  const _bind = [];
  const row = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "intentId", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "intent_id"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "scopeId", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "scope_id"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "contentHash", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "content_hash"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "objectKey", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "object_key"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "encodedBytes", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "encoded_bytes")), 0)));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "checksum", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "checksum"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "state", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "status"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "version", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "version")), 0)));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "createdAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(created_at));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "expiresAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(expires_at));
  const _bind$3 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "multipart_upload_id"));
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _upload_id = _Some;
    const _bind$4 = [];
    const mp = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(mp, "uploadId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_upload_id));
    _M0MPB3Map3setGsRPC14json4JsonE(mp, "partBytes", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "multipart_part_bytes")), 0)));
    let _tmp$2;
    _L: {
      _L$2: {
        const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(row, "multipart_etags");
        if (_bind$5 === undefined) {
          break _L$2;
        } else {
          const _Some$2 = _bind$5;
          const _x = _Some$2;
          if (_x.$tag === 5) {
            const _Array = _x;
            const _a = _Array._0;
            _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_a);
          } else {
            break _L$2;
          }
        }
        break _L;
      }
      _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    }
    _M0MPB3Map3setGsRPC14json4JsonE(mp, "etags", _tmp$2);
    let _tmp$3;
    if (sha256_hex === undefined) {
      _tmp$3 = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
    } else {
      const _Some$2 = sha256_hex;
      const _h = _Some$2;
      _tmp$3 = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_h);
    }
    _M0MPB3Map3setGsRPC14json4JsonE(mp, "sha256State", _tmp$3);
    const _bind$5 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(row, "multipart_parts");
    if (_bind$5 === undefined) {
    } else {
      const _Some$2 = _bind$5;
      const _raw_parts = _Some$2;
      const _bind$6 = [];
      const parts = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_raw_parts);
      while (true) {
        const _bind$7 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$7 === undefined) {
          break;
        } else {
          const _Some$3 = _bind$7;
          const _x = _Some$3;
          const _k = _x._0;
          const _v = _x._1;
          if (_v.$tag === 6) {
            const _Object = _v;
            const _pv = _Object._0;
            const _bind$8 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_pv, "etag");
            const _bind$9 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_pv, "in");
            const _bind$10 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_pv, "out");
            if (_bind$8 === undefined) {
            } else {
              const _Some$4 = _bind$8;
              const _etag = _Some$4;
              if (_bind$9 === undefined) {
              } else {
                const _Some$5 = _bind$9;
                const _in_s = _Some$5;
                if (_bind$10 === undefined) {
                } else {
                  const _Some$6 = _bind$10;
                  const _out_s = _Some$6;
                  const _bind$11 = [];
                  const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
                  _M0MPB3Map3setGsRPC14json4JsonE(entry, "etag", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_etag));
                  _M0MPB3Map3setGsRPC14json4JsonE(entry, "inState", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_in_s));
                  _M0MPB3Map3setGsRPC14json4JsonE(entry, "outState", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_out_s));
                  _M0MPB3Map3setGsRPC14json4JsonE(parts, _k, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(entry));
                }
              }
            }
          }
          continue;
        }
      }
      if (!(parts.size === 0)) {
        _M0MPB3Map3setGsRPC14json4JsonE(mp, "parts", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(parts));
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "multipart", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(mp));
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations29serialize__content__ref__json(row_json, created_at) {
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(row_json);
  const _bind = [];
  const row = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "refId", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "ref_id"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "scopeId", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "root_set_id"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "ownerKind", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "owner_kind"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "ownerId", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "owner_id"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "contentHash", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "checksum"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "objectKey", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "storage_key"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "encodedBytes", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "byte_length")), 0)));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "checksum", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "checksum"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "version", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(1));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "createdAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(created_at));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations29check__held__owner__ref__json(row_count, row_json, created_at, expected_scope_id, expected_object_key, expected_checksum, expected_bytes) {
  if (row_count !== 1) {
    const msg = row_count > 1 ? "owner already holds this object more than once" : "blob reference changed during commit";
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("blob_ref_conflict", 409, msg, false);
  }
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(row_json);
  const _bind = [];
  const row = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  let _tmp$2;
  const _p = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "root_set_id"));
  if (!(_p === expected_scope_id)) {
    _tmp$2 = true;
  } else {
    let _tmp$3;
    const _p$2 = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "storage_key"));
    if (!(_p$2 === expected_object_key)) {
      _tmp$3 = true;
    } else {
      let _tmp$4;
      const _p$3 = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "checksum"));
      if (!(_p$3 === expected_checksum)) {
        _tmp$4 = true;
      } else {
        _tmp$4 = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "byte_length")), -1) !== expected_bytes;
      }
      _tmp$3 = _tmp$4;
    }
    _tmp$2 = _tmp$3;
  }
  if (_tmp$2) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("blob_ref_conflict", 409, "owner already holds this object differently", false);
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0FP37xmatrix7db__mbt23content__and__mutations29serialize__content__ref__json(row_json, created_at));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations30check__private__record__access(kind, is_intent) {
  if (is_intent) {
    if (kind === "summon_decision") {
      return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("decision_writer_required", 403, "Private records require their internal writer", false);
    }
    if (kind === "connector_result") {
      return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("private_record_writer_required", 403, "Private records require their internal writer", false);
    }
  } else {
    if (kind === "summon_decision") {
      return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("decision_reader_required", 403, "Private records require their dedicated reader", false);
    }
    if (kind === "connector_result" || kind === "document_comment") {
      return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("private_record_reader_required", 403, "Private records require their dedicated reader", false);
    }
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations26validate__multipart__begin(part_bytes, min_part_bytes, encoded_bytes, max_parts) {
  let _tmp;
  if (part_bytes < min_part_bytes) {
    _tmp = true;
  } else {
    if (64n === 0n) {
      $panic();
    }
    _tmp = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, $i64_trunc_f64(part_bytes)) % BigInt.asIntN(64, 64n))) !== BigInt.asUintN(64, 0n);
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_command", 400, "partBytes is invalid", false);
  }
  const needed = _M0MPC16double6Double4ceil(encoded_bytes / part_bytes);
  if (needed > max_parts) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_command", 400, "the upload needs more parts than storage takes", false);
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations33decide__multipart__part__parallel(row_upload_id, upload_id, encoded_bytes, part_bytes, part_number, existing_parts_json, etag, in_state, sha256_state) {
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(row_upload_id, upload_id)) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations33decide__multipart__part__parallelN6recordS4887;
  }
  const raw_max = _M0MPC16double6Double4ceil(encoded_bytes / part_bytes);
  const max_parts = raw_max < 1 ? 1 : raw_max;
  if (part_number > max_parts) {
    return new _M0TP37xmatrix7db__mbt23content__and__mutations21MultipartPartDecision(false, false, "invalid_command", 400, `partNumber must be from 1 to ${_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(max_parts), 10)}`, false);
  }
  const key = _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(part_number), 10);
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(existing_parts_json);
  let is_noop;
  if (_bind === undefined) {
    is_noop = false;
  } else {
    const _Some = _bind;
    const _parts = _Some;
    const _bind$2 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(_parts, key);
    if (_bind$2 === undefined) {
      is_noop = false;
    } else {
      const _Some$2 = _bind$2;
      const _ex = _Some$2;
      is_noop = _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_ex, "etag"), etag) && (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_ex, "in"), in_state) && _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_ex, "out"), sha256_state));
    }
  }
  return new _M0TP37xmatrix7db__mbt23content__and__mutations21MultipartPartDecision(true, is_noop, "", 200, "", false);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations35decide__multipart__part__sequential(row_upload_id, upload_id, etags, part_number, etag) {
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(row_upload_id, upload_id)) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations35decide__multipart__part__sequentialN6recordS4907;
  }
  const pn = _M0MPC16double6Double7to__int(part_number);
  const len = etags.length;
  let _tmp;
  if (len >= pn) {
    const _tmp$2 = pn - 1 | 0;
    _tmp = (_tmp$2 >>> 0 < etags.length ? etags[_tmp$2] : $oob()) === etag;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations35decide__multipart__part__sequentialN6recordS4908;
  }
  if (len !== (pn - 1 | 0)) {
    return new _M0TP37xmatrix7db__mbt23content__and__mutations21MultipartPartDecision(false, false, "multipart_part_conflict", 409, `part ${_M0MPC13int3Int18to__string_2einner(pn, 10)} is out of order; ${_M0MPC13int3Int18to__string_2einner(len, 10)} parts are recorded`, true);
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations35decide__multipart__part__sequentialN6recordS4909;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations32validate__commit__ref__preflight(verified_ms, now_ms, object_key, canonical_key) {
  if (verified_ms > now_ms + 60000 || verified_ms < now_ms - 300000) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("stale_blob_verification", 409, "gateway verification is stale", false);
  }
  if (!(object_key === canonical_key)) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("blob_object_mismatch", 409, "verified object metadata is not canonical", false);
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations42validate__commit__ref__intent__and__object(has_intent, intent_status, intent_expires_ms, now_ms, intent_version, expected_intent_version, scope_covers, intent_object_key, expected_object_key, intent_checksum, expected_checksum, intent_bytes, expected_bytes) {
  let _tmp;
  if (!has_intent) {
    _tmp = true;
  } else {
    let _tmp$2;
    const _p = "pending";
    if (!(intent_status === _p)) {
      _tmp$2 = true;
    } else {
      _tmp$2 = intent_expires_ms <= now_ms;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("blob_intent_unavailable", 409, "live pending upload intent is required", false);
  }
  if (intent_version !== expected_intent_version) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("blob_intent_version_conflict", 409, "upload intent version changed", false);
  }
  if (!scope_covers || (!(intent_object_key === expected_object_key) || (!(intent_checksum === expected_checksum) || intent_bytes !== expected_bytes))) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("blob_object_mismatch", 409, "verified object metadata does not match intent", false);
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations39validate__content__object__immutability(has_row, object_kind, storage_key, expected_key, checksum, expected_checksum, byte_length, expected_bytes, direct_child_count) {
  let _tmp;
  if (!has_row) {
    _tmp = true;
  } else {
    let _tmp$2;
    const _p = "xmatrix.blob.v1";
    if (!(object_kind === _p)) {
      _tmp$2 = true;
    } else {
      _tmp$2 = !(storage_key === expected_key) || (!(checksum === expected_checksum) || (byte_length !== expected_bytes || direct_child_count !== 0));
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("blob_object_mismatch", 409, "content object identity is immutable", false);
  } else {
    return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations35parse__claim__decision__object__key(object_key) {
  if (!_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(object_key, "restricted/")) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations35parse__claim__decision__object__keyN6recordS4943;
  }
  const rest = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(object_key, 11, object_key.length);
  let slash = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < rest.length) {
      if ((i >>> 0 < rest.length ? rest.charCodeAt(i) : $oob()) === 47) {
        slash = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (slash <= 0) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations35parse__claim__decision__object__keyN6recordS4944;
  }
  const encoded_scope = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(rest, 0, slash);
  const after = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(rest, slash + 1 | 0, rest.length);
  if (!_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(after, "objects/")) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations35parse__claim__decision__object__keyN6recordS4945;
  }
  const checksum = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(after, 8, after.length);
  if (!_M0FP37xmatrix7db__mbt23content__and__mutations17is__hex__lower__n(checksum, 64)) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations35parse__claim__decision__object__keyN6recordS4946;
  }
  return new _M0TP37xmatrix7db__mbt23content__and__mutations21ClaimDecisionKeyParts(true, encoded_scope, checksum);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations28compute__gc__not__before__ms(requested_ms, now_ms, gc_safety_ms, row_gc_not_before_ms) {
  const safety = now_ms + gc_safety_ms;
  const m1 = requested_ms > safety ? requested_ms : safety;
  return row_gc_not_before_ms > m1 ? row_gc_not_before_ms : m1;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations39compute__next__app__results__expiry__ms(now_ms, cutoff_ms, oldest_ms) {
  const due = oldest_ms + (now_ms - cutoff_ms);
  return due > now_ms ? due : now_ms;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations26classify__attachment__kind(mime_type) {
  return _M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(mime_type, "image/") ? "image" : _M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(mime_type, "video/") ? "video" : _M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(mime_type, "audio/") ? "audio" : "file";
}
function _M0FP37xmatrix7db__mbt23content__and__mutations46validate__sealed__attachment__descriptor__json(existing_json, attachment_id, channel_id, message_id, actor_user_id, name, mime_type) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(existing_json);
  let existing;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("attachment_authority_conflict", 409, "Attachment ownership descriptor is invalid", false);
  } else {
    const _Some = _bind;
    existing = _Some;
  }
  return _M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(existing, "attachmentId"), attachment_id) || (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(existing, "channelId"), channel_id) || (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(existing, "messageId"), message_id) || (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(existing, "ownerUserId"), actor_user_id) || (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(existing, "name"), name) || _M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(existing, "mimeType"), mime_type))))) ? _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("attachment_authority_conflict", 409, "Attachment ownership is already bound differently", false) : _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations36validate__existing__ref__for__commit(row_count, row_root_set_id, expected_scope_id, row_owner_kind, expected_owner_kind, row_owner_id, expected_owner_id, row_storage_key, expected_object_key, row_checksum, expected_checksum, row_bytes, expected_bytes) {
  if (row_count > 1) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("blob_ref_conflict", 409, "refId is ambiguous", false);
  }
  if (row_count === 1 && (!(row_root_set_id === expected_scope_id) || (!(row_owner_kind === expected_owner_kind) || (!(row_owner_id === expected_owner_id) || (!(row_storage_key === expected_object_key) || (!(row_checksum === expected_checksum) || row_bytes !== expected_bytes)))))) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("blob_ref_conflict", 409, "refId was reused with another object", false);
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations46build__expire__restricted__refs__targets__json(rows_json, now_iso, now_ms, gc_safety_ms, is_decision) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const val = _bind$2[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const _bind$3 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "root_set_id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "root_set_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "ref_id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "ref_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "child_object_id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "child_object_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "storage_key", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "storage_key"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "checksum", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "checksum"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "byte_length", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "byte_length")), 0)));
        if (is_decision) {
          const row_gc_ms = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "gc_not_before_ms")), 0);
          const safety = now_ms + gc_safety_ms;
          _M0MPB3Map3setGsRPC14json4JsonE(item, "not_before_ms", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(row_gc_ms > safety ? row_gc_ms : safety));
        } else {
          _M0MPB3Map3setGsRPC14json4JsonE(item, "not_before", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(now_iso));
        }
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations14is__word__char(c) {
  return _M0FP37xmatrix7db__mbt23content__and__mutations16is__ascii__alnum(c) || c === 95;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations16ascii__to__lower(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(len);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 65 && c <= 90) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, c + 32 | 0);
      } else {
        const _p = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix7db__mbt23content__and__mutations15str__ends__with(s, suffix) {
  const slen = suffix.length;
  const len = s.length;
  if (len < slen) {
    return false;
  }
  const offset = len - slen | 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < slen) {
      const _tmp$2 = offset + i | 0;
      if ((_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) !== (i >>> 0 < suffix.length ? suffix.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix7db__mbt23content__and__mutations20is__pos__int__digits(s, max_len) {
  const len = s.length;
  if (len < 1 || len > max_len) {
    return false;
  }
  const c0 = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (c0 < 49 || c0 > 57) {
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
function _M0FP37xmatrix7db__mbt23content__and__mutations18sort__strings__asc(arr) {
  _M0MPC15array5Array8sort__byGUsdEE(arr, (a, b) => _M0IP016_24default__implPB7Compare2ltGsE(a, b) ? -1 : _M0IP016_24default__implPB7Compare2gtGsE(a, b) ? 1 : 0);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations23dedupe__sorted__strings(items) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = items.len;
  const _bind$3 = items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      if (!_M0MPB3Map8containsGsbE(seen, item)) {
        _M0MPB3Map3setGsbE(seen, item, true);
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, item);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0FP37xmatrix7db__mbt23content__and__mutations18sort__strings__asc(out);
  return out;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations24is__valid__vercel__scope(s) {
  let rest;
  if (_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(s, "team_")) {
    rest = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(s, 5, s.length);
  } else {
    if (_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(s, "user_")) {
      rest = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(s, 5, s.length);
    } else {
      return false;
    }
  }
  const len = rest.length;
  if (len < 1 || len > 80) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (!_M0FP37xmatrix7db__mbt23content__and__mutations15is__ident__char(i >>> 0 < rest.length ? rest.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix7db__mbt23content__and__mutations31is__valid__vercel__installation(s) {
  if (!_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(s, "icfg_")) {
    return false;
  }
  const rest = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(s, 5, s.length);
  const len = rest.length;
  if (len < 1 || len > 80) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (!_M0FP37xmatrix7db__mbt23content__and__mutations16is__ascii__alnum(i >>> 0 < rest.length ? rest.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix7db__mbt23content__and__mutations30is__valid__slack__installation(s) {
  const len = s.length;
  if (len < 1 || len > 128) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (!_M0FP37xmatrix7db__mbt23content__and__mutations15is__ident__char(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix7db__mbt23content__and__mutations22is__valid__chat__space(room_provider, chat_space) {
  if (room_provider === "teams") {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(chat_space, "room-") && _M0FP37xmatrix7db__mbt23content__and__mutations17is__hex__lower__n(_M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(chat_space, 5, chat_space.length), 64);
  } else {
    if (room_provider === "telegram") {
      if (!_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(chat_space, "-")) {
        return false;
      }
      const digits = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(chat_space, 1, chat_space.length);
      if (!_M0FP37xmatrix7db__mbt23content__and__mutations20is__pos__int__digits(digits, 16)) {
        return false;
      }
      const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations20parse__double__ascii(chat_space);
      if (_bind.$tag === 1) {
        const _Some = _bind;
        const _n = _Some._0;
        return _M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(_n);
      } else {
        return false;
      }
    } else {
      if (room_provider === "feishu") {
        let slash = -1;
        const len = chat_space.length;
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < len) {
            if ((i >>> 0 < chat_space.length ? chat_space.charCodeAt(i) : $oob()) === 47) {
              if (slash >= 0) {
                return false;
              }
              slash = i;
            }
            _tmp = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (slash < 1 || slash > 64) {
          return false;
        }
        let _tmp$2 = 0;
        while (true) {
          const i = _tmp$2;
          if (i < slash) {
            if (!_M0FP37xmatrix7db__mbt23content__and__mutations15is__ident__char(i >>> 0 < chat_space.length ? chat_space.charCodeAt(i) : $oob())) {
              return false;
            }
            _tmp$2 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const right = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(chat_space, slash + 1 | 0, len);
        if (!_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(right, "oc_")) {
          return false;
        }
        const tail = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(right, 3, right.length);
        const tlen = tail.length;
        if (tlen < 4 || tlen > 64) {
          return false;
        }
        let _tmp$3 = 0;
        while (true) {
          const i = _tmp$3;
          if (i < tlen) {
            if (!_M0FP37xmatrix7db__mbt23content__and__mutations16is__ascii__alnum(i >>> 0 < tail.length ? tail.charCodeAt(i) : $oob())) {
              return false;
            }
            _tmp$3 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return true;
      } else {
        if (!_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(chat_space, "spaces/")) {
          return false;
        }
        const rest = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(chat_space, 7, chat_space.length);
        const len = rest.length;
        if (len < 1 || len > 128) {
          return false;
        }
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < len) {
            if (!_M0FP37xmatrix7db__mbt23content__and__mutations15is__ident__char(i >>> 0 < rest.length ? rest.charCodeAt(i) : $oob())) {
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
    }
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations31is__valid__wecom__app__identity(s) {
  if (!_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(s, "wecom|")) {
    return false;
  }
  const rest = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(s, 6, s.length);
  let bar = -1;
  const rlen = rest.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < rlen) {
      if ((i >>> 0 < rest.length ? rest.charCodeAt(i) : $oob()) === 124) {
        if (bar >= 0) {
          return false;
        }
        bar = i;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (bar < 10) {
    return false;
  }
  const corp = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(rest, 0, bar);
  if (!_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(corp, "ww") && !_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(corp, "wx")) {
    return false;
  }
  const ctail = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(corp, 2, corp.length);
  if (ctail.length < 8 || ctail.length > 64) {
    return false;
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < ctail.length) {
      if (!_M0FP37xmatrix7db__mbt23content__and__mutations16is__ascii__alnum(i >>> 0 < ctail.length ? ctail.charCodeAt(i) : $oob())) {
        return false;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations17is__hex__lower__n(_M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(rest, bar + 1 | 0, rlen), 64);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations22is__valid__app__remedy(s) {
  if (s === "reconnect") {
    return true;
  }
  if (!_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(s, "credential:")) {
    return false;
  }
  const rest = _M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(s, 11, s.length);
  if (rest.length < 1 || rest.length > 80) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < rest.length) {
      if (!_M0FP37xmatrix7db__mbt23content__and__mutations14is__word__char(i >>> 0 < rest.length ? rest.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix7db__mbt23content__and__mutations35normalize__app__string__array__json(raw_json, has_value, field, fallback_json) {
  if (!has_value) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(fallback_json);
  }
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(raw_json);
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, `${field} is invalid`, false);
  } else {
    const _Some = _bind;
    const _arr = _Some;
    if (_arr.len > 200) {
      return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, `${field} is invalid`, false);
    }
    const items = new _M0TPB5ArrayGsE([], 0);
    const _bind$2 = _arr.len;
    const _bind$3 = _arr.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const item = _bind$3[_];
        if (item.$tag === 4) {
          const _String = item;
          const _s = _String._0;
          const trimmed = _M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(_s);
          if (trimmed.length === 0 || _s.length > 300) {
            return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, `${field} is invalid`, false);
          }
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(items, trimmed);
        } else {
          return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, `${field} is invalid`, false);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const sorted = _M0FP37xmatrix7db__mbt23content__and__mutations23dedupe__sorted__strings(items);
    const _p = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(sorted.len);
    const _p$2 = sorted.len;
    const _p$3 = sorted.buf;
    let _tmp$2 = 0;
    while (true) {
      const _p$4 = _tmp$2;
      if (_p$4 < _p$2) {
        const _p$5 = _p$3[_p$4];
        const _p$6 = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_p$5);
        _p.buf[_p$4] = _p$6;
        _tmp$2 = _p$4 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_p), false, 0, undefined));
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations34append__app__metadata__lists__json(metadata_json, append_json, has_append) {
  if (!has_append) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(metadata_json);
  }
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(metadata_json);
  let base;
  if (_bind === undefined) {
    const _bind$2 = [];
    base = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    base = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(append_json);
  let append;
  if (_bind$2 === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "metadataAppend is invalid", false);
  } else {
    const _Some = _bind$2;
    append = _Some;
  }
  const _bind$3 = [];
  const merged = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(base);
  while (true) {
    const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$4 === undefined) {
      break;
    } else {
      const _Some = _bind$4;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(merged, _k, _v);
      continue;
    }
  }
  const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(append);
  while (true) {
    const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
    if (_bind$4 === undefined) {
      break;
    } else {
      const _Some = _bind$4;
      const _x = _Some;
      const _field = _x._0;
      const _raw = _x._1;
      let val;
      if (_raw.$tag === 4) {
        const _String = _raw;
        const _s = _String._0;
        val = _M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(_s);
      } else {
        val = "";
      }
      if (val.length === 0 || val.length > 300) {
        return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "metadataAppend is invalid", false);
      }
      const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(merged, _field);
      let list;
      if (_bind$5 === undefined) {
        list = new _M0TPB5ArrayGsE([], 0);
      } else {
        const _Some$2 = _bind$5;
        const _x$2 = _Some$2;
        if (_x$2.$tag === 5) {
          const _Array = _x$2;
          const _existing = _Array._0;
          const out = new _M0TPB5ArrayGsE([], 0);
          const _bind$6 = _existing.len;
          const _bind$7 = _existing.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind$6) {
              const entry = _bind$7[_];
              if (entry.$tag === 4) {
                const _String = entry;
                const _s = _String._0;
                _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _s);
              }
              _tmp = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          list = out;
        } else {
          return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "metadataAppend field is not a list", false);
        }
      }
      let exists = false;
      const _bind$6 = list.len;
      const _bind$7 = list.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$6) {
          const s = _bind$7[_];
          if (s === val) {
            exists = true;
            break;
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (!exists) {
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(list, val);
        const _p = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(list.len);
        const _p$2 = list.len;
        const _p$3 = list.buf;
        let _tmp$2 = 0;
        while (true) {
          const _p$4 = _tmp$2;
          if (_p$4 < _p$2) {
            const _p$5 = _p$3[_p$4];
            const _p$6 = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_p$5);
            _p.buf[_p$4] = _p$6;
            _tmp$2 = _p$4 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(merged, _field, _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_p));
      }
      continue;
    }
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(merged), false, 0, undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations24parse__app__page__cursor(raw, arity) {
  if (raw === undefined) {
    return undefined;
  } else {
    const _Some = raw;
    const _s = _Some;
    if (_s.length === 0) {
      return undefined;
    }
    const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(_s);
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind;
      const _arr = _Some$2;
      if (_arr.len !== arity) {
        return undefined;
      }
      const out = new _M0TPB5ArrayGsE([], 0);
      const _bind$2 = _arr.len;
      const _bind$3 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$2) {
          const item = _bind$3[_];
          if (item.$tag === 4) {
            const _String = item;
            const _str = _String._0;
            _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _str);
          } else {
            return undefined;
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
    }
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations23check__app__space__role(role, write, use_app) {
  if (role === undefined) {
    return false;
  } else {
    const _Some = role;
    const _r = _Some;
    let _tmp;
    if (write) {
      let _tmp$2;
      const _p = "owner";
      if (!(_r === _p)) {
        const _p$2 = "admin";
        _tmp$2 = !(_r === _p$2);
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      return false;
    }
    if (use_app && (_r === "viewer" || _r === "participant")) {
      return false;
    }
    return true;
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations31normalize__github__source__kind(kind) {
  if (kind === undefined) {
    return "repository";
  } else {
    const _Some = kind;
    const _x = _Some;
    switch (_x) {
      case "issue": {
        return "issue";
      }
      case "workflow_run": {
        return "workflow_run";
      }
      default: {
        return "repository";
      }
    }
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations20validate__app__limit(limit, max_limit) {
  return !_M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(limit) || (limit < 1 || limit > max_limit + 0) ? _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_app_request", 400, "limit is invalid", false) : _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations44validate__app__github__catalog__invalidation(installation_id, limit) {
  return !_M0FP37xmatrix7db__mbt23content__and__mutations20is__pos__int__digits(installation_id, 20) || (!_M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(limit) || (limit < 1 || limit > 1000)) ? _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_app_request", 400, "Invalid GitHub catalog invalidation", false) : _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations36validate__app__github__links__record(github_user_id, installation_ids_json) {
  if (!_M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(github_user_id) || github_user_id < 1) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "Invalid GitHub installation link record", false);
  }
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(installation_ids_json);
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "Invalid GitHub installation link record", false);
  } else {
    const _Some = _bind;
    const _arr = _Some;
    if (_arr.len > 100) {
      return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "Invalid GitHub installation link record", false);
    }
    const out = new _M0TPB5ArrayGsE([], 0);
    const _bind$2 = _arr.len;
    const _bind$3 = _arr.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const item = _bind$3[_];
        if (item.$tag === 4) {
          const _String = item;
          const _s = _String._0;
          if (!_M0FP37xmatrix7db__mbt23content__and__mutations20is__pos__int__digits(_s, 20)) {
            return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "Invalid GitHub installation link record", false);
          } else {
            _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _s);
          }
        } else {
          return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "Invalid GitHub installation link record", false);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _p = _M0FP37xmatrix7db__mbt23content__and__mutations23dedupe__preserve__order(out);
    const _p$2 = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(_p.len);
    const _p$3 = _p.len;
    const _p$4 = _p.buf;
    let _tmp$2 = 0;
    while (true) {
      const _p$5 = _tmp$2;
      if (_p$5 < _p$3) {
        const _p$6 = _p$4[_p$5];
        const _p$7 = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_p$6);
        _p$2.buf[_p$5] = _p$7;
        _tmp$2 = _p$5 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_p$2), false, 0, undefined));
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations40extract__github__installation__ids__json(metadata_json) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(metadata_json);
  if (_bind === undefined) {
    const _bind$2 = [];
    return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(new _M0TPB9ArrayViewGsE(_bind$2, 0, 0));
  } else {
    const _Some = _bind;
    const _meta = _Some;
    const out = new _M0TPB5ArrayGsE([], 0);
    const _bind$2 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_meta, "installationId");
    if (_bind$2 === undefined) {
    } else {
      const _Some$2 = _bind$2;
      const _s = _Some$2;
      if (_s.length > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _s);
      }
    }
    const _bind$3 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(_meta, "installationIds");
    if (_bind$3 === undefined) {
    } else {
      const _Some$2 = _bind$3;
      const _arr = _Some$2;
      const _bind$4 = _arr.len;
      const _bind$5 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$4) {
          const item = _bind$5[_];
          if (item.$tag === 4) {
            const _String = item;
            const _s = _String._0;
            if (_s.length > 0) {
              _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _s);
            }
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
    return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations39collect__github__installations__touched(provider_id, metadata_jsons) {
  const _p = "github";
  if (!(provider_id === _p)) {
    const _bind = [];
    return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(new _M0TPB9ArrayViewGsE(_bind, 0, 0));
  }
  const all = new _M0TPB5ArrayGsE([], 0);
  const _bind = metadata_jsons.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const raw = metadata_jsons[_];
      const ids = _M0FP37xmatrix7db__mbt23content__and__mutations40extract__github__installation__ids__json(raw);
      const _bind$2 = ids.length;
      let _tmp$2 = 0;
      while (true) {
        const _$2 = _tmp$2;
        if (_$2 < _bind$2) {
          const id = ids[_$2];
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(all, id);
          _tmp$2 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt23content__and__mutations23dedupe__preserve__order(all);
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(new _M0TPB9ArrayViewGsE(_bind$2.buf, 0, _bind$2.len));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations34validate__app__oauth__event__route(provider_id, limit) {
  let _tmp;
  let _tmp$2;
  const _p = "slack";
  if (!(provider_id === _p)) {
    const _p$2 = "linear";
    _tmp$2 = !(provider_id === _p$2);
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    _tmp = true;
  } else {
    _tmp = !_M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(limit) || (limit < 1 || limit > 100);
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_app_request", 400, "Invalid OAuth event route", false);
  } else {
    return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations35validate__app__vercel__event__route(scope, limit) {
  return !_M0FP37xmatrix7db__mbt23content__and__mutations24is__valid__vercel__scope(scope) || (!_M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(limit) || (limit < 1 || limit > 100)) ? _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_app_request", 400, "Invalid Vercel event route", false) : _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations25validate__app__retirement(kind, installation_id, limit, event_scope_id) {
  const within_limit = _M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(limit) && (limit >= 1 && limit <= 100);
  if (kind === "vercel") {
    let scope_ok;
    if (event_scope_id === undefined) {
      scope_ok = false;
    } else {
      const _Some = event_scope_id;
      const _s = _Some;
      scope_ok = _M0FP37xmatrix7db__mbt23content__and__mutations24is__valid__vercel__scope(_s);
    }
    if (!_M0FP37xmatrix7db__mbt23content__and__mutations31is__valid__vercel__installation(installation_id) || (!within_limit || !scope_ok)) {
      return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_app_request", 400, "Invalid Vercel retirement", false);
    }
    return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
  } else {
    if (!_M0FP37xmatrix7db__mbt23content__and__mutations30is__valid__slack__installation(installation_id) || !within_limit) {
      return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_app_request", 400, "Invalid Slack retirement", false);
    }
    return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
  }
}
function _M0FP37xmatrix7db__mbt23content__and__mutations44validate__app__connector__event__route__jsonN4failS5240(msg) {
  return new _M0TP37xmatrix7db__mbt23content__and__mutations23ConnectorEventRoutePlan(false, "invalid_app_request", 400, msg, "googlechat", false, false);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations44validate__app__connector__event__route__json(connection_id, bindings_json) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(bindings_json);
  let root;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations44validate__app__connector__event__route__jsonN4failS5240("Invalid connector route bindings");
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const oauth = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(root, "oauthBinding");
  const gchat = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(root, "googleChatBinding");
  const feishu = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(root, "feishuBinding");
  const teams = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(root, "teamsBinding");
  const telegram = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(root, "telegramBinding");
  const wecom = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(root, "wecomBinding");
  let chat_count = 0;
  if (gchat === undefined) {
  } else {
    chat_count = chat_count + 1 | 0;
  }
  if (feishu === undefined) {
  } else {
    chat_count = chat_count + 1 | 0;
  }
  if (teams === undefined) {
  } else {
    chat_count = chat_count + 1 | 0;
  }
  if (telegram === undefined) {
  } else {
    chat_count = chat_count + 1 | 0;
  }
  const room_provider = teams === undefined ? (telegram === undefined ? (feishu === undefined ? "googlechat" : "feishu") : "telegram") : "teams";
  let chat;
  if (teams === undefined) {
    if (gchat === undefined) {
      if (feishu === undefined) {
        chat = telegram;
      } else {
        const _Some = feishu;
        const _c = _Some;
        chat = _c;
      }
    } else {
      const _Some = gchat;
      const _c = _Some;
      chat = _c;
    }
  } else {
    const _Some = teams;
    const _c = _Some;
    chat = _c;
  }
  if (chat === undefined) {
  } else {
    const _Some = chat;
    const _c = _Some;
    const app_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_c, "appIdentity"), "");
    const chat_space = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_c, "chatSpace"), "");
    const grant_gen = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_c, "grantGeneration"), "");
    _L: {
      _L$2: {
        if (oauth === undefined) {
          if (chat_count > 1) {
            break _L$2;
          } else {
            if (!_M0FP37xmatrix7db__mbt23content__and__mutations15str__ends__with(connection_id, `:${room_provider}`)) {
              break _L$2;
            } else {
              if (app_id.length > 600) {
                break _L$2;
              } else {
                if (!_M0FP37xmatrix7db__mbt23content__and__mutations22is__valid__chat__space(room_provider, chat_space)) {
                  break _L$2;
                } else {
                  if (!_M0FP37xmatrix7db__mbt23content__and__mutations19is__uuid__lower__36(grant_gen)) {
                    break _L$2;
                  }
                }
              }
            }
          }
        } else {
          break _L$2;
        }
        break _L;
      }
      return _M0FP37xmatrix7db__mbt23content__and__mutations44validate__app__connector__event__route__jsonN4failS5240("Invalid bot room route grant");
    }
  }
  if (wecom === undefined) {
  } else {
    const _Some = wecom;
    const _w = _Some;
    const app_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_w, "appIdentity"), "");
    const digest = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_w, "companyDigest"), "");
    const grant_gen = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_w, "grantGeneration"), "");
    _L: {
      _L$2: {
        if (chat === undefined) {
          if (oauth === undefined) {
            if (!_M0FP37xmatrix7db__mbt23content__and__mutations15str__ends__with(connection_id, ":wecom")) {
              break _L$2;
            } else {
              if (!_M0FP37xmatrix7db__mbt23content__and__mutations31is__valid__wecom__app__identity(app_id)) {
                break _L$2;
              } else {
                if (!_M0FP37xmatrix7db__mbt23content__and__mutations17is__hex__lower__n(digest, 64)) {
                  break _L$2;
                } else {
                  if (!_M0FP37xmatrix7db__mbt23content__and__mutations19is__uuid__lower__36(grant_gen)) {
                    break _L$2;
                  }
                }
              }
            }
          } else {
            break _L$2;
          }
        } else {
          break _L$2;
        }
        break _L;
      }
      return _M0FP37xmatrix7db__mbt23content__and__mutations44validate__app__connector__event__route__jsonN4failS5240("Invalid WeCom company route grant");
    }
  }
  let oauth_bounded = false;
  if (oauth === undefined) {
  } else {
    const _Some = oauth;
    const _b = _Some;
    const pid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_b, "providerId"), "");
    const grant_gen = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_b, "grantGeneration"), "");
    const cred_ver = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__num(_b, "credentialVersion");
    let cred_ver_ok;
    if (cred_ver.$tag === 1) {
      const _Some$2 = cred_ver;
      const _v = _Some$2._0;
      cred_ver_ok = _M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(_v) && _v >= 1;
    } else {
      cred_ver_ok = false;
    }
    if (pid === "stripe") {
      oauth_bounded = true;
      if (!_M0FP37xmatrix7db__mbt23content__and__mutations19is__uuid__lower__36(grant_gen)) {
        return _M0FP37xmatrix7db__mbt23content__and__mutations44validate__app__connector__event__route__jsonN4failS5240("Stripe route requires its grant generation");
      }
    } else {
      if (pid === "vercel") {
        if (!cred_ver_ok) {
          return _M0FP37xmatrix7db__mbt23content__and__mutations44validate__app__connector__event__route__jsonN4failS5240("Vercel route requires its credential version");
        }
      } else {
        if (pid === "sentry") {
          oauth_bounded = true;
          if (!cred_ver_ok || !_M0FP37xmatrix7db__mbt23content__and__mutations19is__uuid__lower__36(grant_gen)) {
            return _M0FP37xmatrix7db__mbt23content__and__mutations44validate__app__connector__event__route__jsonN4failS5240("Sentry route requires its current grant generation and version");
          }
        }
      }
    }
  }
  const bounded = oauth_bounded || (chat === undefined ? !(wecom === undefined) : true);
  return new _M0TP37xmatrix7db__mbt23content__and__mutations23ConnectorEventRoutePlan(true, "", 200, "", room_provider, bounded, !(chat === undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations33normalize__app__space__feed__refs(refs, limit) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind = refs.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const r = refs[_];
      const t = _M0FP37xmatrix7db__mbt23content__and__mutations16ascii__to__lower(_M0FP37xmatrix7db__mbt23content__and__mutations8trim__js(r));
      if (t.length > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, t);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const deduped = _M0FP37xmatrix7db__mbt23content__and__mutations23dedupe__preserve__order(out);
  const raw_limit = limit === limit && limit !== 0 ? _M0MPC16double6Double7to__int(_M0MPC16double6Double5trunc(limit)) : 50;
  const clamped = raw_limit < 1 ? 1 : raw_limit > 200 ? 200 : raw_limit;
  return new _M0TP37xmatrix7db__mbt23content__and__mutations17SpaceFeedRefsPlan(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(new _M0TPB9ArrayViewGsE(deduped.buf, 0, deduped.len)), clamped);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations23plan__app__upsert__json(provider_json, body_json, current_json, has_current) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(provider_json);
  let provider;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "provider is invalid", false);
  } else {
    const _Some = _bind;
    provider = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(body_json);
  let body;
  if (_bind$2 === undefined) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "body is invalid", false);
  } else {
    const _Some = _bind$2;
    body = _Some;
  }
  const current = has_current ? _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(current_json) : undefined;
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(body, "initializeOnly");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    switch (_x.$tag) {
      case 1: {
        if (current === undefined) {
        } else {
          const _bind$4 = [];
          const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(out, "returnCurrent", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(true));
          return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
        }
        break;
      }
      case 2: {
        break;
      }
      default: {
        return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "initializeOnly is invalid", false);
      }
    }
  }
  let current_status;
  if (current === undefined) {
    current_status = "configured";
  } else {
    const _Some = current;
    const _c = _Some;
    current_status = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(_c, "status"));
  }
  const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(body, "status");
  let status;
  if (_bind$4 === undefined) {
    status = current_status.length > 0 ? current_status : "configured";
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      status = _String._0;
    } else {
      return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "status is invalid", false);
    }
  }
  let _tmp;
  const _p = "configured";
  if (!(status === _p)) {
    let _tmp$2;
    const _p$2 = "disconnected";
    if (!(status === _p$2)) {
      const _p$3 = "error";
      _tmp$2 = !(status === _p$3);
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "status is invalid", false);
  }
  const provider_auth_mode = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(provider, "authMode"), "");
  let current_auth_mode;
  if (current === undefined) {
    current_auth_mode = provider_auth_mode;
  } else {
    const _Some = current;
    const _c = _Some;
    const s = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(_c, "auth_mode"));
    current_auth_mode = s.length > 0 ? s : provider_auth_mode;
  }
  const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(body, "authMode");
  let auth_mode;
  if (_bind$5 === undefined) {
    auth_mode = current_auth_mode;
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      auth_mode = _String._0;
    } else {
      return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, `authMode must be ${provider_auth_mode}`, false);
    }
  }
  if (!(auth_mode === provider_auth_mode)) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, `authMode must be ${provider_auth_mode}`, false);
  }
  let current_scopes_json;
  if (current === undefined) {
    current_scopes_json = "[]";
  } else {
    const _Some = current;
    const _c = _Some;
    const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(_c, "scopes_json");
    if (_bind$6 === undefined) {
      current_scopes_json = "[]";
    } else {
      const _Some$2 = _bind$6;
      const _x = _Some$2;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _a = _Array._0;
        current_scopes_json = _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_a), false, 0, undefined);
      } else {
        current_scopes_json = "[]";
      }
    }
  }
  const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(body, "scopes");
  let scopes_res;
  if (_bind$6 === undefined) {
    scopes_res = _M0FP37xmatrix7db__mbt23content__and__mutations35normalize__app__string__array__json("", false, "scopes", current_scopes_json);
  } else {
    const _Some = _bind$6;
    const _v = _Some;
    scopes_res = _M0FP37xmatrix7db__mbt23content__and__mutations35normalize__app__string__array__json(_M0MPC14json4Json17stringify_2einner(_v, false, 0, undefined), true, "scopes", current_scopes_json);
  }
  if (!scopes_res.ok) {
    return scopes_res;
  }
  const scopes = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(scopes_res.json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$7 = [];
  const allowed_scopes = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$7, 0, 0), undefined);
  const _bind$8 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(provider, "scopes"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$9 = _bind$8.len;
  const _bind$10 = _bind$8.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$9) {
      const item = _bind$10[_];
      if (item.$tag === 4) {
        const _String = item;
        const _s = _String._0;
        _M0MPB3Map3setGsbE(allowed_scopes, _s, true);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$11 = [];
  const scope_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$11, 0, 0), undefined);
  const _bind$12 = scopes.len;
  const _bind$13 = scopes.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$12) {
      const item = _bind$13[_];
      const s = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(item);
      if (!_M0MPB3Map8containsGsbE(allowed_scopes, s)) {
        return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "Unsupported connector scope", false);
      }
      _M0MPB3Map3setGsbE(scope_set, s, true);
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let current_secrets_json;
  if (current === undefined) {
    current_secrets_json = "[]";
  } else {
    const _Some = current;
    const _c = _Some;
    const _bind$14 = _M0MPB3Map3getGsRPC14json4JsonE(_c, "secret_refs_json");
    if (_bind$14 === undefined) {
      current_secrets_json = "[]";
    } else {
      const _Some$2 = _bind$14;
      const _x = _Some$2;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _a = _Array._0;
        current_secrets_json = _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_a), false, 0, undefined);
      } else {
        current_secrets_json = "[]";
      }
    }
  }
  const _bind$14 = _M0MPB3Map3getGsRPC14json4JsonE(body, "secretRefs");
  let secrets_res;
  if (_bind$14 === undefined) {
    secrets_res = _M0FP37xmatrix7db__mbt23content__and__mutations35normalize__app__string__array__json("", false, "secretRefs", current_secrets_json);
  } else {
    const _Some = _bind$14;
    const _v = _Some;
    secrets_res = _M0FP37xmatrix7db__mbt23content__and__mutations35normalize__app__string__array__json(_M0MPC14json4Json17stringify_2einner(_v, false, 0, undefined), true, "secretRefs", current_secrets_json);
  }
  if (!secrets_res.ok) {
    return secrets_res;
  }
  const secret_refs = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(secrets_res.json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$15 = [];
  const allowed_secrets = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$15, 0, 0), undefined);
  const _bind$16 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(provider, "secretRefs"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$17 = _bind$16.len;
  const _bind$18 = _bind$16.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$17) {
      const item = _bind$18[_];
      if (item.$tag === 4) {
        const _String = item;
        const _s = _String._0;
        _M0MPB3Map3setGsbE(allowed_secrets, _s, true);
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$19 = secret_refs.len;
  const _bind$20 = secret_refs.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$19) {
      const item = _bind$20[_];
      if (!_M0MPB3Map8containsGsbE(allowed_secrets, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(item))) {
        return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "Unsupported connector secret ref", false);
      }
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$21 = [];
  const allowed_caps = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$21, 0, 0), undefined);
  const derived_caps = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$22 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(provider, "capabilities"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$23 = _bind$22.len;
  const _bind$24 = _bind$22.buf;
  let _tmp$6 = 0;
  while (true) {
    const _ = _tmp$6;
    if (_ < _bind$23) {
      const cap_val = _bind$24[_];
      if (cap_val.$tag === 6) {
        const _Object = cap_val;
        const _cap = _Object._0;
        const cap_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(_cap, "id"), "");
        _M0MPB3Map3setGsbE(allowed_caps, cap_id, true);
        let all_present = true;
        const _bind$25 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(_cap, "scopes"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$26 = _bind$25.len;
        const _bind$27 = _bind$25.buf;
        let _tmp$7 = 0;
        while (true) {
          const _$2 = _tmp$7;
          if (_$2 < _bind$26) {
            const req_scope = _bind$27[_$2];
            if (!_M0MPB3Map8containsGsbE(scope_set, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(req_scope))) {
              all_present = false;
              break;
            }
            _tmp$7 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (all_present) {
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(derived_caps, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(cap_id));
        }
      }
      _tmp$6 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let current_caps_json;
  if (current === undefined) {
    current_caps_json = _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(derived_caps), false, 0, undefined);
  } else {
    const _Some = current;
    const _c = _Some;
    _L: {
      _L$2: {
        const _bind$25 = _M0MPB3Map3getGsRPC14json4JsonE(_c, "capabilities_json");
        if (_bind$25 === undefined) {
          break _L$2;
        } else {
          const _Some$2 = _bind$25;
          const _x = _Some$2;
          if (_x.$tag === 5) {
            const _Array = _x;
            const _a = _Array._0;
            current_caps_json = _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_a), false, 0, undefined);
          } else {
            break _L$2;
          }
        }
        break _L;
      }
      current_caps_json = _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(derived_caps), false, 0, undefined);
    }
  }
  const _bind$25 = _M0MPB3Map3getGsRPC14json4JsonE(body, "capabilities");
  let caps_res;
  if (_bind$25 === undefined) {
    caps_res = _M0FP37xmatrix7db__mbt23content__and__mutations35normalize__app__string__array__json("", false, "capabilities", current_caps_json);
  } else {
    const _Some = _bind$25;
    const _v = _Some;
    caps_res = _M0FP37xmatrix7db__mbt23content__and__mutations35normalize__app__string__array__json(_M0MPC14json4Json17stringify_2einner(_v, false, 0, undefined), true, "capabilities", current_caps_json);
  }
  if (!caps_res.ok) {
    return caps_res;
  }
  const capabilities = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(caps_res.json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$26 = capabilities.len;
  const _bind$27 = capabilities.buf;
  let _tmp$7 = 0;
  while (true) {
    const _ = _tmp$7;
    if (_ < _bind$26) {
      const item = _bind$27[_];
      if (!_M0MPB3Map8containsGsbE(allowed_caps, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(item))) {
        return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "Unsupported connector capability", false);
      }
      _tmp$7 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let stored_meta;
  if (current === undefined) {
    const _bind$28 = [];
    stored_meta = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$28, 0, 0), undefined);
  } else {
    const _Some = current;
    const _c = _Some;
    const _tmp$8 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(_c, "metadata_json");
    const _bind$28 = [];
    stored_meta = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$8, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$28, 0, 0), undefined));
  }
  const _bind$28 = _M0MPB3Map3getGsRPC14json4JsonE(body, "metadata");
  let sent_meta;
  if (_bind$28 === undefined) {
    sent_meta = stored_meta;
  } else {
    const _Some = _bind$28;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      sent_meta = _Object._0;
    } else {
      return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "metadata is invalid", false);
    }
  }
  const _bind$29 = [];
  const base_meta = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$29, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(sent_meta);
  while (true) {
    const _bind$30 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$30 === undefined) {
      break;
    } else {
      const _Some = _bind$30;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      const _p$2 = "connectedAccount";
      if (!(_k === _p$2)) {
        _M0MPB3Map3setGsRPC14json4JsonE(base_meta, _k, _v);
      }
      continue;
    }
  }
  const _bind$30 = _M0MPB3Map3getGsRPC14json4JsonE(stored_meta, "connectedAccount");
  if (_bind$30 === undefined) {
  } else {
    const _Some = _bind$30;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _acc = _String._0;
      _M0MPB3Map3setGsRPC14json4JsonE(base_meta, "connectedAccount", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_acc));
    }
  }
  const _bind$31 = _M0MPB3Map3getGsRPC14json4JsonE(body, "metadataAppend");
  let merged_meta_res;
  if (_bind$31 === undefined) {
    merged_meta_res = _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(base_meta), false, 0, undefined));
  } else {
    const _Some = _bind$31;
    const _v = _Some;
    merged_meta_res = _M0FP37xmatrix7db__mbt23content__and__mutations34append__app__metadata__lists__json(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(base_meta), false, 0, undefined), _M0MPC14json4Json17stringify_2einner(_v, false, 0, undefined), true);
  }
  if (!merged_meta_res.ok) {
    return merged_meta_res;
  }
  const _tmp$8 = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(merged_meta_res.json);
  const _bind$32 = [];
  const merged_meta = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$8, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$32, 0, 0), undefined));
  const _bind$33 = [];
  const allowed_meta = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$33, 0, 0), undefined);
  const _bind$34 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(provider, "metadataFields"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$35 = _bind$34.len;
  const _bind$36 = _bind$34.buf;
  let _tmp$9 = 0;
  while (true) {
    const _ = _tmp$9;
    if (_ < _bind$35) {
      const item = _bind$36[_];
      if (item.$tag === 4) {
        const _String = item;
        const _s = _String._0;
        _M0MPB3Map3setGsbE(allowed_meta, _s, true);
      }
      _tmp$9 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(merged_meta);
  while (true) {
    const _bind$37 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
    if (_bind$37 === undefined) {
      break;
    } else {
      const _Some = _bind$37;
      const _x = _Some;
      const _k = _x._0;
      let _tmp$10;
      const _p$2 = "connectedAccount";
      if (!(_k === _p$2)) {
        _tmp$10 = !_M0MPB3Map8containsGsbE(allowed_meta, _k);
      } else {
        _tmp$10 = false;
      }
      if (_tmp$10) {
        return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "Connector metadata contains an unsupported field", false);
      }
      continue;
    }
  }
  const _bind$37 = _M0MPB3Map3getGsRPC14json4JsonE(body, "agentId");
  if (_bind$37 === undefined) {
  } else {
    const _Some = _bind$37;
    const _x = _Some;
    if (_x.$tag === 0) {
    } else {
      return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "Connector connections are not bound to an Agent", false);
    }
  }
  let cur_ver;
  if (current === undefined) {
    cur_ver = 0;
  } else {
    const _Some = current;
    const _c = _Some;
    cur_ver = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(_c, "version")), 0);
  }
  let err_val;
  if (status === "error") {
    _L: {
      _L$2: {
        const _bind$38 = _M0MPB3Map3getGsRPC14json4JsonE(body, "error");
        if (_bind$38 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$38;
          const _x = _Some;
          if (_x.$tag === 4) {
            const _String = _x;
            const _s = _String._0;
            err_val = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(_s, 0, 240));
          } else {
            break _L$2;
          }
        }
        break _L;
      }
      err_val = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
    }
  } else {
    err_val = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
  }
  const _bind$38 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$38, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "returnCurrent", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(false));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(status));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "authMode", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(auth_mode));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "scopes", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(scopes));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "secretRefs", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(secret_refs));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "capabilities", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(capabilities));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "metadata", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(merged_meta));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "version", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(cur_ver + 1));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "error", err_val);
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations30plan__app__put__relation__json(connection_id, channel_id, source_kind, source_ref, features_json, has_features, existing_relation_id, existing_features_json, existing_version) {
  let _tmp;
  const _p = "repository";
  if (!(source_kind === _p)) {
    let _tmp$2;
    const _p$2 = "issue";
    if (!(source_kind === _p$2)) {
      const _p$3 = "workflow_run";
      _tmp$2 = !(source_kind === _p$3);
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "sourceKind is invalid", false);
  }
  const feat_res = _M0FP37xmatrix7db__mbt23content__and__mutations35normalize__app__string__array__json(features_json, has_features, "features", "[]");
  if (!feat_res.ok) {
    return feat_res;
  }
  let relation_id;
  if (existing_relation_id === undefined) {
    relation_id = `${connection_id}:${channel_id}:${source_kind}:${source_ref}`;
  } else {
    const _Some = existing_relation_id;
    relation_id = _Some;
  }
  if (relation_id.length > 300) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations18jgate__err_2einner("invalid_app_request", 400, "relation identity is too large", false);
  }
  const features = new _M0TPB5ArrayGsE([], 0);
  const _bind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(feat_res.json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(features, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(item));
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (source_kind === "issue" || source_kind === "workflow_run") {
    const preserved = new _M0TPB5ArrayGsE([], 0);
    const _bind$4 = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(existing_features_json);
    if (_bind$4 === undefined) {
    } else {
      const _Some = _bind$4;
      const _arr = _Some;
      const _bind$5 = _arr.len;
      const _bind$6 = _arr.buf;
      let _tmp$3 = 0;
      while (true) {
        const _ = _tmp$3;
        if (_ < _bind$5) {
          const item = _bind$6[_];
          if (item.$tag === 4) {
            const _String = item;
            const _s = _String._0;
            if (_M0FP37xmatrix7db__mbt23content__and__mutations17str__starts__with(_s, "subscriber:")) {
              _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(preserved, _s);
            }
          }
          _tmp$3 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
    if (preserved.len > 0) {
      const _bind$5 = preserved.len;
      const _bind$6 = preserved.buf;
      let _tmp$3 = 0;
      while (true) {
        const _ = _tmp$3;
        if (_ < _bind$5) {
          const p = _bind$6[_];
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(features, p);
          _tmp$3 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const merged = _M0FP37xmatrix7db__mbt23content__and__mutations23dedupe__sorted__strings(features);
      const capped = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const cap = merged.len > 200 ? 200 : merged.len;
      let _tmp$4 = 0;
      while (true) {
        const i = _tmp$4;
        if (i < cap) {
          if (i < 0 || i >= merged.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(capped, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(merged.buf[i]));
          _tmp$4 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind$7 = [];
      const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "relationId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(relation_id));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "features", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(capped));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "version", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(existing_version + 1));
      return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
    }
  }
  const _bind$4 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "relationId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(relation_id));
  const _p$2 = _M0MPC15array5Array20unsafe__make__uninitGRPC14json4JsonE(features.len);
  const _p$3 = features.len;
  const _p$4 = features.buf;
  let _tmp$3 = 0;
  while (true) {
    const _p$5 = _tmp$3;
    if (_p$5 < _p$3) {
      const _p$6 = _p$4[_p$5];
      const _p$7 = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_p$6);
      _p$2.buf[_p$5] = _p$7;
      _tmp$3 = _p$5 + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "features", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(_p$2));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "version", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(existing_version + 1));
  return _M0FP37xmatrix7db__mbt23content__and__mutations9jgate__ok(_M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined));
}
function _M0FP37xmatrix7db__mbt23content__and__mutations34validate__app__finalize__execution(expected_version, current_version, dispatch_state, status, remedy) {
  let _tmp;
  if (!_M0FP37xmatrix7db__mbt23content__and__mutations13is__safe__int(expected_version)) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (current_version !== expected_version) {
      _tmp$2 = true;
    } else {
      const _p = "pending";
      _tmp$2 = !(dispatch_state === _p);
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("version_conflict", 409, "App execution changed during provider I/O", true);
  }
  let _tmp$2;
  const _p = "completed";
  if (!(status === _p)) {
    let _tmp$3;
    const _p$2 = "failed";
    if (!(status === _p$2)) {
      let _tmp$4;
      const _p$3 = "blocked";
      if (!(status === _p$3)) {
        const _p$4 = "planned";
        _tmp$4 = !(status === _p$4);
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
    return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_app_request", 400, "terminal execution status is invalid", false);
  }
  if (remedy === undefined) {
  } else {
    const _Some = remedy;
    const _r = _Some;
    if (!_M0FP37xmatrix7db__mbt23content__and__mutations22is__valid__app__remedy(_r)) {
      return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_app_request", 400, "execution remedy is invalid", false);
    }
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
}
function _M0FP37xmatrix7db__mbt23content__and__mutations36validate__app__execution__visibility(value) {
  _L: {
    _L$2: {
      if (value === undefined) {
        break _L;
      } else {
        const _Some = value;
        const _x = _Some;
        switch (_x) {
          case "public": {
            break _L$2;
          }
          case "private": {
            break _L$2;
          }
          default: {
            break _L;
          }
        }
      }
    }
    return _M0FP37xmatrix7db__mbt23content__and__mutations8gate__okN6recordS2743;
  }
  return _M0FP37xmatrix7db__mbt23content__and__mutations17gate__err_2einner("invalid_app_request", 400, "execution result visibility is invalid", false);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations35project__app__execution__view__json(row_json, id, created_at, updated_at) {
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(row_json);
  const _bind = [];
  const row = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "spaceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "space_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "channel_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "messageId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "message_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "providerId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "provider_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "providerName", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "provider_name"))));
  const _bind$3 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "action_id"));
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "actionId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  const _bind$4 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "action_label"));
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "actionLabel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "status"))));
  const _bind$5 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "reason"));
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "reason", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  const _bind$6 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "connection_id"));
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "connectionId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  const _bind$7 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "result_channel_id"));
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "resultChannelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  const _bind$8 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "result_summary"));
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "resultSummary", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "requestedBy", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "requested_by"))));
  const _bind$9 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "requested_by_label"));
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "requestedByLabel", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  const _bind$10 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "requested_by_agent"));
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "requestedByAgent", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  const _bind$11 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "requested_by_harness"));
  if (_bind$11 === undefined) {
  } else {
    const _Some = _bind$11;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "requestedByAgentHarness", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  const _bind$12 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "remedy"));
  if (_bind$12 === undefined) {
  } else {
    const _Some = _bind$12;
    const _code = _Some;
    const _bind$13 = [];
    const rem = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$13, 0, 0), undefined);
    if (_code === "reconnect") {
      _M0MPB3Map3setGsRPC14json4JsonE(rem, "kind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("reconnect"));
    } else {
      _M0MPB3Map3setGsRPC14json4JsonE(rem, "kind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr("credential"));
      _M0MPB3Map3setGsRPC14json4JsonE(rem, "field", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations10slice__str(_code, 11, _code.length)));
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "remedy", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(rem));
  }
  const _bind$13 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "retry_command"));
  if (_bind$13 === undefined) {
  } else {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "retryable", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(true));
  }
  const _bind$14 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "result_visibility"));
  if (_bind$14 === undefined) {
  } else {
    const _Some = _bind$14;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "resultVisibility", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "version", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "version")), 0)));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "createdAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(created_at));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "updatedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(updated_at));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations37project__app__connection__views__json(input_json) {
  const _bind = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(input_json);
  let root;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(root, "rows"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(root, "subscriptions");
  const _bind$2 = [];
  const subs_map = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(root, "credentialMeta");
  const _bind$3 = [];
  const cred_meta_map = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
  const _bind$4 = [];
  const native_stripe_ids = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$4, 0, 0), undefined);
  const _bind$5 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(root, "nativeStripeIds"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$6 = _bind$5.len;
  const _bind$7 = _bind$5.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$6) {
      const item = _bind$7[_];
      _M0MPB3Map3setGsbE(native_stripe_ids, _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(item), true);
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _tmp$4 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(root, "githubLinks");
  const _bind$8 = [];
  const gh_links_map = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$4, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined));
  const channel_id = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(root, "channelId");
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$9 = rows.len;
  const _bind$10 = rows.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$9) {
      const row_val = _bind$10[_];
      _L: {
        let row;
        if (row_val.$tag === 6) {
          const _Object = row_val;
          row = _Object._0;
        } else {
          break _L;
        }
        const id = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "connection_id"));
        const provider_id = _M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "provider_id"));
        const _bind$11 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(id));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "spaceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "space_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "providerId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(provider_id));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "providerName", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "provider_name"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "status", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "status"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authMode", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "auth_mode"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "scopes", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "scopes_json"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "secretRefs", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "secret_refs_json"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "capabilities", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "capabilities_json"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "channelIds", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
        const cred_meta = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__obj(cred_meta_map, id);
        if (_M0MPB3Map8containsGsbE(native_stripe_ids, id)) {
          _M0MPB3Map3setGsRPC14json4JsonE(item, "credentialFields", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix7db__mbt23content__and__mutations4jstr("stripeAccounts")], 1)));
        } else {
          if (cred_meta === undefined) {
            _M0MPB3Map3setGsRPC14json4JsonE(item, "credentialFields", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
          } else {
            const _Some = cred_meta;
            const _cm = _Some;
            _M0MPB3Map3setGsRPC14json4JsonE(item, "credentialFields", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_cm, "fields"), _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(new _M0TPB5ArrayGRPC14json4JsonE([], 0))));
          }
        }
        if (cred_meta === undefined) {
        } else {
          const _Some = cred_meta;
          const _cm = _Some;
          const _bind$12 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(_cm, "updatedAt"));
          if (_bind$12 === undefined) {
          } else {
            const _Some$2 = _bind$12;
            const _u = _Some$2;
            _M0MPB3Map3setGsRPC14json4JsonE(item, "credentialUpdatedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_u));
          }
          const _bind$13 = _M0FP37xmatrix7db__mbt23content__and__mutations14json__get__num(_cm, "version");
          if (_bind$13.$tag === 1) {
            const _Some$2 = _bind$13;
            const _v = _Some$2._0;
            _M0MPB3Map3setGsRPC14json4JsonE(item, "credentialVersion", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_v));
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "createdBy", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "created_by"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "createdAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "created_at"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "updatedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "updated_at"))));
        const _bind$12 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "last_checked_at"));
        if (_bind$12 === undefined) {
        } else {
          const _Some = _bind$12;
          const _v = _Some;
          _M0MPB3Map3setGsRPC14json4JsonE(item, "lastCheckedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
        }
        const _bind$13 = _M0FP37xmatrix7db__mbt23content__and__mutations21json__is__truthy__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "error"));
        if (_bind$13 === undefined) {
        } else {
          const _Some = _bind$13;
          const _v = _Some;
          _M0MPB3Map3setGsRPC14json4JsonE(item, "error", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_v));
        }
        const _bind$14 = _M0MPB3Map3getGsRPC14json4JsonE(row, "metadata_json");
        if (_bind$14 === undefined) {
        } else {
          const _Some = _bind$14;
          const _x = _Some;
          if (_x.$tag === 0) {
          } else {
            _M0MPB3Map3setGsRPC14json4JsonE(item, "metadata", _x);
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "version", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "version")), 0)));
        if (provider_id === "github") {
          _M0MPB3Map3setGsRPC14json4JsonE(item, "githubLinks", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(gh_links_map, id), _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(new _M0TPB5ArrayGRPC14json4JsonE([], 0))));
        }
        if (channel_id === undefined) {
        } else {
          const _Some = channel_id;
          const _cid = _Some;
          const subscribed = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(subs_map, id), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
          const _bind$15 = [];
          const cs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$15, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(cs, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_cid));
          _M0MPB3Map3setGsRPC14json4JsonE(cs, "enabled", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(true));
          _M0MPB3Map3setGsRPC14json4JsonE(cs, "bound", _M0FP37xmatrix7db__mbt23content__and__mutations5jbool(subscribed.len > 0));
          _M0MPB3Map3setGsRPC14json4JsonE(cs, "subscriptions", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(subscribed));
          _M0MPB3Map3setGsRPC14json4JsonE(item, "channelState", _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(cs));
        }
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations28project__app__relation__json(row_json, created_at, updated_at) {
  const _tmp = _M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__obj(row_json);
  const _bind = [];
  const row = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "id", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "relation_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "connectionId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "connection_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "spaceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "space_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "channel_id"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "source_kind"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "source", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "source_ref"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "features", _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(row, "features_json"), _M0FP37xmatrix7db__mbt23content__and__mutations5jnull()));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "version", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "version")), 0)));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "createdBy", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "created_by"))));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "createdAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(created_at));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "updatedAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(updated_at));
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jobj(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations48project__app__github__subscription__routes__json(rows_json, installation_id) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const val = _bind$2[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const feats = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(row, "features_json"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$4 = _bind$3.len;
        const _bind$5 = _bind$3.buf;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$4) {
            const f = _bind$5[_$2];
            _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(feats, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(f)));
            _tmp$2 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$6 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "relationId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "relation_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "installationId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(installation_id));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "sourceRef", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "source_ref"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "sourceKind", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations31normalize__github__source__kind(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(row, "source_kind"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "createdAt", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "created_at"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "spaceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "space_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "channel_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "connectionId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "connection_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorityRootUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "created_by"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "features", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(feats));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations45project__app__oauth__event__connections__json(rows_json) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const val = _bind$2[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        if (!_M0FP37xmatrix7db__mbt23content__and__mutations15json__get__bool(row, "owned") || _M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__str(row, "status"), _M0FP37xmatrix7db__mbt23content__and__mutations45project__app__oauth__event__connections__jsonN6constrS5673)) {
          break _L;
        }
        const _bind$3 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "connectionId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "connection_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "spaceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "space_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "credentialVersion", _M0FP37xmatrix7db__mbt23content__and__mutations4jnum(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__num(_M0MPB3Map3getGsRPC14json4JsonE(row, "credential_version")), 0)));
        let _tmp$2;
        _L$2: {
          _L$3: {
            const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(row, "grant_generation");
            if (_bind$4 === undefined) {
              break _L$3;
            } else {
              const _Some = _bind$4;
              const _x = _Some;
              if (_x.$tag === 0) {
                break _L$3;
              } else {
                _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_x));
              }
            }
            break _L$2;
          }
          _tmp$2 = _M0FP37xmatrix7db__mbt23content__and__mutations5jnull();
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "grantGeneration", _tmp$2);
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt23content__and__mutations44project__app__connector__event__routes__json(rows_json) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const val = _bind$2[_];
      _L: {
        let row;
        if (val.$tag === 6) {
          const _Object = val;
          row = _Object._0;
        } else {
          break _L;
        }
        const feats = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt23content__and__mutations14json__get__arr(row, "features_json"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$4 = _bind$3.len;
        const _bind$5 = _bind$3.buf;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$4) {
            const f = _bind$5[_$2];
            _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(feats, _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(f)));
            _tmp$2 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$6 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "spaceId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "space_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "channelId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "channel_id"))));
        _M0MPB3Map3setGsRPC14json4JsonE(item, "authorityRootUserId", _M0FP37xmatrix7db__mbt23content__and__mutations4jstr(_M0FP37xmatrix7db__mbt23content__and__mutations13json__as__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "created_by"))));
        let _tmp$3;
        _L$2: {
          _L$3: {
            const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(row, "space_metadata_json");
            if (_bind$7 === undefined) {
              break _L$3;
            } else {
              const _Some = _bind$7;
              const _x = _Some;
              if (_x.$tag === 6) {
                const _Object = _x;
                const _m = _Object._0;
                _tmp$3 = _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(_m);
              } else {
                break _L$3;
              }
            }
            break _L$2;
          }
          const _bind$7 = [];
          _tmp$3 = _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(_M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined));
        }
        _M0MPB3Map3setGsRPC14json4JsonE(item, "spaceMetadata", _tmp$3);
        _M0MPB3Map3setGsRPC14json4JsonE(item, "features", _M0FP37xmatrix7db__mbt23content__and__mutations4jarr(feats));
        _M0MPC15array5Array4pushGRP37xmatrix7db__mbt23content__and__mutations17CutoverChunkRangeE(out, _M0FP37xmatrix7db__mbt23content__and__mutations4jobj(item));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix7db__mbt23content__and__mutations4jarr(out), false, 0, undefined);
}
export { _M0FP37xmatrix7db__mbt23content__and__mutations31validate__reborn__bounded__text as validateRebornBoundedText, _M0FP37xmatrix7db__mbt23content__and__mutations36validate__retained__repo__pool__json as validateRetainedRepoPoolJson, _M0FP37xmatrix7db__mbt23content__and__mutations35validate__continuation__input__json as validateContinuationInputJson, _M0FP37xmatrix7db__mbt23content__and__mutations37auto__handoff__successor__order__json as autoHandoffSuccessorOrderJson, _M0FP37xmatrix7db__mbt23content__and__mutations32validate__handoff__preconditions as validateHandoffPreconditions, _M0FP37xmatrix7db__mbt23content__and__mutations35validate__managed__workspace__route as validateManagedWorkspaceRoute, _M0FP37xmatrix7db__mbt23content__and__mutations36plan__resume__model__selection__json as planResumeModelSelectionJson, _M0FP37xmatrix7db__mbt23content__and__mutations43build__continuation__spawn__workspace__json as buildContinuationSpawnWorkspaceJson, _M0FP37xmatrix7db__mbt23content__and__mutations31project__predecessor__row__json as projectPredecessorRowJson, _M0FP37xmatrix7db__mbt23content__and__mutations31classify__switch__target__state as classifySwitchTargetState, _M0FP37xmatrix7db__mbt23content__and__mutations29validate__wake__effort__value as validateWakeEffortValue, _M0FP37xmatrix7db__mbt23content__and__mutations37parse__pending__switch__receipt__json as parsePendingSwitchReceiptJson, _M0FP37xmatrix7db__mbt23content__and__mutations26is__candidate__signed__out as isCandidateSignedOut, _M0FP37xmatrix7db__mbt23content__and__mutations36build__wake__refused__identity__json as buildWakeRefusedIdentityJson, _M0FP37xmatrix7db__mbt23content__and__mutations36build__active__pending__choice__json as buildActivePendingChoiceJson, _M0FP37xmatrix7db__mbt23content__and__mutations40build__resume__successor__metadata__json as buildResumeSuccessorMetadataJson, _M0FP37xmatrix7db__mbt23content__and__mutations38merge__successor__spawn__payload__json as mergeSuccessorSpawnPayloadJson, _M0FP37xmatrix7db__mbt23content__and__mutations22map__page__block__kind as mapPageBlockKind, _M0FP37xmatrix7db__mbt23content__and__mutations26bound__page__heading__slug as boundPageHeadingSlug, _M0FP37xmatrix7db__mbt23content__and__mutations27check__page__blocks__limits as checkPageBlocksLimits, _M0FP37xmatrix7db__mbt23content__and__mutations33plan__page__block__matching__json as planPageBlockMatchingJson, _M0FP37xmatrix7db__mbt23content__and__mutations33finalize__page__block__diff__json as finalizePageBlockDiffJson, _M0FP37xmatrix7db__mbt23content__and__mutations40build__active__blocks__after__diff__json as buildActiveBlocksAfterDiffJson, _M0FP37xmatrix7db__mbt23content__and__mutations36resolve__primary__page__author__json as resolvePrimaryPageAuthorJson, _M0FP37xmatrix7db__mbt23content__and__mutations33build__page__block__preview__json as buildPageBlockPreviewJson, _M0FP37xmatrix7db__mbt23content__and__mutations36extract__page__manifest__pairs__json as extractPageManifestPairsJson, _M0FP37xmatrix7db__mbt23content__and__mutations36map__stored__page__block__rows__json as mapStoredPageBlockRowsJson, _M0FP37xmatrix7db__mbt23content__and__mutations35build__page__created__columns__json as buildPageCreatedColumnsJson, _M0FP37xmatrix7db__mbt23content__and__mutations38build__page__container__manifest__json as buildPageContainerManifestJson, _M0FP37xmatrix7db__mbt23content__and__mutations27norn__delivery__message__id as nornDeliveryMessageId, _M0FP37xmatrix7db__mbt23content__and__mutations34clamp__norn__reschedule__delay__ms as clampNornRescheduleDelayMs, _M0FP37xmatrix7db__mbt23content__and__mutations27clamp__norn__waiting__limit as clampNornWaitingLimit, _M0FP37xmatrix7db__mbt23content__and__mutations32normalize__norn__person__mention as normalizeNornPersonMention, _M0FP37xmatrix7db__mbt23content__and__mutations34project__norn__request__rows__json as projectNornRequestRowsJson, _M0FP37xmatrix7db__mbt23content__and__mutations32prepare__norn__pass__write__json as prepareNornPassWriteJson, _M0FP37xmatrix7db__mbt23content__and__mutations34project__norn__channel__work__json as projectNornChannelWorkJson, _M0FP37xmatrix7db__mbt23content__and__mutations34project__norn__held__request__json as projectNornHeldRequestJson, _M0FP37xmatrix7db__mbt23content__and__mutations40group__norn__open__question__cards__json as groupNornOpenQuestionCardsJson, _M0FP37xmatrix7db__mbt23content__and__mutations47prepare__norn__event__deliveries__enqueue__json as prepareNornEventDeliveriesEnqueueJson, _M0FP37xmatrix7db__mbt23content__and__mutations38project__norn__holding__programs__json as projectNornHoldingProgramsJson, _M0FP37xmatrix7db__mbt23content__and__mutations35project__norn__page__programs__json as projectNornPageProgramsJson, _M0FP37xmatrix7db__mbt23content__and__mutations38project__norn__waiting__programs__json as projectNornWaitingProgramsJson, _M0FP37xmatrix7db__mbt23content__and__mutations46project__norn__retirable__page__programs__json as projectNornRetirablePageProgramsJson, _M0FP37xmatrix7db__mbt23content__and__mutations37project__norn__person__requests__json as projectNornPersonRequestsJson, _M0FP37xmatrix7db__mbt23content__and__mutations35project__norn__open__requests__json as projectNornOpenRequestsJson, _M0FP37xmatrix7db__mbt23content__and__mutations29compute__billed__author__json as computeBilledAuthorJson, _M0FP37xmatrix7db__mbt23content__and__mutations27is__billable__message__kind as isBillableMessageKind, _M0FP37xmatrix7db__mbt23content__and__mutations30decide__placement__target__ids as decidePlacementTargetIds, _M0FP37xmatrix7db__mbt23content__and__mutations27check__recall__undo__author as checkRecallUndoAuthor, _M0FP37xmatrix7db__mbt23content__and__mutations39decide__mutable__message__authorization as decideMutableMessageAuthorization, _M0FP37xmatrix7db__mbt23content__and__mutations37build__put__message__annotation__json as buildPutMessageAnnotationJson, _M0FP37xmatrix7db__mbt23content__and__mutations32parse__live__audience__row__json as parseLiveAudienceRowJson, _M0FP37xmatrix7db__mbt23content__and__mutations35project__remaining__attention__json as projectRemainingAttentionJson, _M0FP37xmatrix7db__mbt23content__and__mutations35build__message__live__routing__json as buildMessageLiveRoutingJson, _M0FP37xmatrix7db__mbt23content__and__mutations32extract__attachment__names__json as extractAttachmentNamesJson, _M0FP37xmatrix7db__mbt23content__and__mutations36validate__active__message__placement as validateActiveMessagePlacement, _M0FP37xmatrix7db__mbt23content__and__mutations38validate__supplied__message__placement as validateSuppliedMessagePlacement, _M0FP37xmatrix7db__mbt23content__and__mutations34build__replier__presentation__json as buildReplierPresentationJson, _M0FP37xmatrix7db__mbt23content__and__mutations43validate__append__sender__and__final__reply as validateAppendSenderAndFinalReply, _M0FP37xmatrix7db__mbt23content__and__mutations42validate__append__attention__targets__json as validateAppendAttentionTargetsJson, _M0FP37xmatrix7db__mbt23content__and__mutations34validate__dingtalk__effect__append as validateDingtalkEffectAppend, _M0FP37xmatrix7db__mbt23content__and__mutations28check__sequence__reservation as checkSequenceReservation, _M0FP37xmatrix7db__mbt23content__and__mutations41evaluate__agent__append__membership__json as evaluateAgentAppendMembershipJson, _M0FP37xmatrix7db__mbt23content__and__mutations39validate__cross__channel__agent__append as validateCrossChannelAgentAppend, _M0FP37xmatrix7db__mbt23content__and__mutations26can__certify__message__ask as canCertifyMessageAsk, _M0FP37xmatrix7db__mbt23content__and__mutations36project__sender__identity__row__json as projectSenderIdentityRowJson, _M0FP37xmatrix7db__mbt23content__and__mutations32project__thread__root__row__json as projectThreadRootRowJson, _M0FP37xmatrix7db__mbt23content__and__mutations37validate__http__append__receipt__json as validateHttpAppendReceiptJson, _M0FP37xmatrix7db__mbt23content__and__mutations32decide__move__message__prechecks as decideMoveMessagePrechecks, _M0FP37xmatrix7db__mbt23content__and__mutations33clamp__message__move__list__limit as clampMessageMoveListLimit, _M0FP37xmatrix7db__mbt23content__and__mutations31compute__cutover__chunk__ranges as computeCutoverChunkRanges, _M0FP37xmatrix7db__mbt23content__and__mutations29compute__cutover__cursor__pos as computeCutoverCursorPos, _M0FP37xmatrix7db__mbt23content__and__mutations36select__document__blocks__read__plan as selectDocumentBlocksReadPlan, _M0FP37xmatrix7db__mbt23content__and__mutations24decide__cutover__confirm as decideCutoverConfirm, _M0FP37xmatrix7db__mbt23content__and__mutations33map__document__comment__row__json as mapDocumentCommentRowJson, _M0FP37xmatrix7db__mbt23content__and__mutations31map__document__block__row__json as mapDocumentBlockRowJson, _M0FP37xmatrix7db__mbt23content__and__mutations49extract__attachment__presentation__residual__json as extractAttachmentPresentationResidualJson, _M0FP37xmatrix7db__mbt23content__and__mutations41prepare__document__comment__payload__json as prepareDocumentCommentPayloadJson, _M0FP37xmatrix7db__mbt23content__and__mutations36validate__cutover__head__and__parity as validateCutoverHeadAndParity, _M0FP37xmatrix7db__mbt23content__and__mutations39build__flow__comment__move__batch__json as buildFlowCommentMoveBatchJson, _M0FP37xmatrix7db__mbt23content__and__mutations28parse__content__basic__scope as parseContentBasicScope, _M0FP37xmatrix7db__mbt23content__and__mutations41validate__create__content__intent__window as validateCreateContentIntentWindow, _M0FP37xmatrix7db__mbt23content__and__mutations39check__existing__content__intent__match as checkExistingContentIntentMatch, _M0FP37xmatrix7db__mbt23content__and__mutations32serialize__content__intent__json as serializeContentIntentJson, _M0FP37xmatrix7db__mbt23content__and__mutations29serialize__content__ref__json as serializeContentRefJson, _M0FP37xmatrix7db__mbt23content__and__mutations29check__held__owner__ref__json as checkHeldOwnerRefJson, _M0FP37xmatrix7db__mbt23content__and__mutations30check__private__record__access as checkPrivateRecordAccess, _M0FP37xmatrix7db__mbt23content__and__mutations26validate__multipart__begin as validateMultipartBegin, _M0FP37xmatrix7db__mbt23content__and__mutations33decide__multipart__part__parallel as decideMultipartPartParallel, _M0FP37xmatrix7db__mbt23content__and__mutations35decide__multipart__part__sequential as decideMultipartPartSequential, _M0FP37xmatrix7db__mbt23content__and__mutations32validate__commit__ref__preflight as validateCommitRefPreflight, _M0FP37xmatrix7db__mbt23content__and__mutations42validate__commit__ref__intent__and__object as validateCommitRefIntentAndObject, _M0FP37xmatrix7db__mbt23content__and__mutations39validate__content__object__immutability as validateContentObjectImmutability, _M0FP37xmatrix7db__mbt23content__and__mutations35parse__claim__decision__object__key as parseClaimDecisionObjectKey, _M0FP37xmatrix7db__mbt23content__and__mutations28compute__gc__not__before__ms as computeGcNotBeforeMs, _M0FP37xmatrix7db__mbt23content__and__mutations39compute__next__app__results__expiry__ms as computeNextAppResultsExpiryMs, _M0FP37xmatrix7db__mbt23content__and__mutations26classify__attachment__kind as classifyAttachmentKind, _M0FP37xmatrix7db__mbt23content__and__mutations46validate__sealed__attachment__descriptor__json as validateSealedAttachmentDescriptorJson, _M0FP37xmatrix7db__mbt23content__and__mutations36validate__existing__ref__for__commit as validateExistingRefForCommit, _M0FP37xmatrix7db__mbt23content__and__mutations46build__expire__restricted__refs__targets__json as buildExpireRestrictedRefsTargetsJson, _M0FP37xmatrix7db__mbt23content__and__mutations35normalize__app__string__array__json as normalizeAppStringArrayJson, _M0FP37xmatrix7db__mbt23content__and__mutations34append__app__metadata__lists__json as appendAppMetadataListsJson, _M0FP37xmatrix7db__mbt23content__and__mutations24parse__app__page__cursor as parseAppPageCursor, _M0FP37xmatrix7db__mbt23content__and__mutations23check__app__space__role as checkAppSpaceRole, _M0FP37xmatrix7db__mbt23content__and__mutations31normalize__github__source__kind as normalizeGithubSourceKind, _M0FP37xmatrix7db__mbt23content__and__mutations20validate__app__limit as validateAppLimit, _M0FP37xmatrix7db__mbt23content__and__mutations44validate__app__github__catalog__invalidation as validateAppGithubCatalogInvalidation, _M0FP37xmatrix7db__mbt23content__and__mutations36validate__app__github__links__record as validateAppGithubLinksRecord, _M0FP37xmatrix7db__mbt23content__and__mutations40extract__github__installation__ids__json as extractGithubInstallationIdsJson, _M0FP37xmatrix7db__mbt23content__and__mutations39collect__github__installations__touched as collectGithubInstallationsTouched, _M0FP37xmatrix7db__mbt23content__and__mutations34validate__app__oauth__event__route as validateAppOauthEventRoute, _M0FP37xmatrix7db__mbt23content__and__mutations35validate__app__vercel__event__route as validateAppVercelEventRoute, _M0FP37xmatrix7db__mbt23content__and__mutations25validate__app__retirement as validateAppRetirement, _M0FP37xmatrix7db__mbt23content__and__mutations44validate__app__connector__event__route__json as validateAppConnectorEventRouteJson, _M0FP37xmatrix7db__mbt23content__and__mutations33normalize__app__space__feed__refs as normalizeAppSpaceFeedRefs, _M0FP37xmatrix7db__mbt23content__and__mutations23plan__app__upsert__json as planAppUpsertJson, _M0FP37xmatrix7db__mbt23content__and__mutations30plan__app__put__relation__json as planAppPutRelationJson, _M0FP37xmatrix7db__mbt23content__and__mutations34validate__app__finalize__execution as validateAppFinalizeExecution, _M0FP37xmatrix7db__mbt23content__and__mutations36validate__app__execution__visibility as validateAppExecutionVisibility, _M0FP37xmatrix7db__mbt23content__and__mutations35project__app__execution__view__json as projectAppExecutionViewJson, _M0FP37xmatrix7db__mbt23content__and__mutations37project__app__connection__views__json as projectAppConnectionViewsJson, _M0FP37xmatrix7db__mbt23content__and__mutations28project__app__relation__json as projectAppRelationJson, _M0FP37xmatrix7db__mbt23content__and__mutations48project__app__github__subscription__routes__json as projectAppGithubSubscriptionRoutesJson, _M0FP37xmatrix7db__mbt23content__and__mutations45project__app__oauth__event__connections__json as projectAppOauthEventConnectionsJson, _M0FP37xmatrix7db__mbt23content__and__mutations44project__app__connector__event__routes__json as projectAppConnectorEventRoutesJson }
//# sourceMappingURL=content_and_mutations.js.map
