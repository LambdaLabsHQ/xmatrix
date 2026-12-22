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
function _M0TP37xmatrix8hub__mbt16domain__policies19MbtEditMentionScope(param0, param1, param2) {
  this.body = param0;
  this.hasBroadcast = param1;
  this.hasExact = param2;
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
function _M0TPB5ArrayGbE(param0, param1) {
  this.buf = param0;
  this.len = param1;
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
function _M0TPB3MapGsRPC14json4JsonE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB5EntryGsbE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsUssEE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB8MutLocalGORPB5EntryGsbEE(param0) {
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
function _M0TP37xmatrix8hub__mbt16domain__policies7XEntity(param0, param1, param2, param3) {
  this.key = param0;
  this.entity_type = param1;
  this.mutability = param2;
  this.data_json = param3;
}
function _M0TP37xmatrix8hub__mbt16domain__policies12XInlineStyle(param0, param1, param2) {
  this.offset = param0;
  this.length = param1;
  this.style = param2;
}
function _M0TP37xmatrix8hub__mbt16domain__policies12XEntityRange(param0, param1, param2) {
  this.offset = param0;
  this.length = param1;
  this.key = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies12XInlineStyleE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt16domain__policies24MbtCompileXArticleResult(param0, param1, param2, param3) {
  this.payloadJson = param0;
  this.referencedMediaKeys = param1;
  this.referencedMediaSchemes = param2;
  this.error = param3;
}
function _M0TPB9ArrayViewGsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt16domain__policies6XBlock(param0, param1, param2, param3) {
  this.text = param0;
  this.block_type = param1;
  this.styles = param2;
  this.entities = param3;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies6XBlockE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies7XEntityE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUssEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsUssEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGdE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt16domain__policies29MbtPostgresObservabilityPoint(param0, param1) {
  this.blobs = param0;
  this.doubles = param1;
}
function _M0TPB9ArrayViewGdE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function $i64_trunc_f64(a) {
  if (Number.isNaN(a)) return 0n;
  if (a >= 9223372036854775807) return 9223372036854775807n;
  if (a <= -9223372036854775808) return 9223372036854775808n;
  return BigInt.asUintN(64, BigInt(Math.trunc(a)));
}
function _M0TP37xmatrix8hub__mbt16domain__policies31MbtParsedMemoryOrganizerRequest(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.channelId = param0;
  this.spaceId = param1;
  this.throughSequence = param2;
  this.throughContentRevision = param3;
  this.phase = param4;
  this.targetPageId = param5;
  this.nonce = param6;
  this.retried = param7;
}
function _M0TP37xmatrix8hub__mbt16domain__policies23MbtPreparedTriageAnswer(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.action = param0;
  this.pageId = param1;
  this.title = param2;
  this.body = param3;
  this.summary = param4;
  this.reason = param5;
  this.parentPageId = param6;
  this.hasTargetPage = param7;
  this.hasTitle = param8;
  this.hasNonEmptyBody = param9;
}
function _M0TP37xmatrix8hub__mbt16domain__policies22MbtMemorySectionUpdate(param0, param1, param2) {
  this.sectionId = param0;
  this.remove = param1;
  this.body = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies22MbtMemorySectionUpdateE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt16domain__policies26MbtPreparedReconcileAnswer(param0, param1, param2, param3, param4, param5) {
  this.action = param0;
  this.updates = param1;
  this.hasSectionUpdates = param2;
  this.hasNonEmptyBody = param3;
  this.reason = param4;
  this.summary = param5;
}
function _M0TPB9ArrayViewGRP37xmatrix8hub__mbt16domain__policies22MbtMemorySectionUpdateE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt16domain__policies22MbtPreparedCreateCheck(param0, param1, param2, param3, param4) {
  this.hasParentId = param0;
  this.parentValidAndCompatible = param1;
  this.spaceHasHierarchy = param2;
  this.hasDuplicatePage = param3;
  this.duplicatePageId = param4;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGiEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt16domain__policies22MbtMatchedSectionBlock(param0, param1) {
  this.id = param0;
  this.depth = param1;
}
function _M0TP37xmatrix8hub__mbt16domain__policies21MbtFlowActivityWindow(param0, param1) {
  this.firstActivityAtMs = param0;
  this.lastActivityAtMs = param1;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies22MbtHumanDevicePresenceE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt16domain__policies22MbtHumanDevicePresence(param0, param1, param2, param3, param4, param5, param6) {
  this.id = param0;
  this.status = param1;
  this.label = param2;
  this.hostName = param3;
  this.connectedAt = param4;
  this.lastSeenAt = param5;
  this.platform = param6;
}
function _M0TP37xmatrix8hub__mbt16domain__policies22MbtHumanMemberPresence(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.memberId = param0;
  this.userId = param1;
  this.status = param2;
  this.focused = param3;
  this.label = param4;
  this.email = param5;
  this.avatarUrl = param6;
  this.lastSeenAt = param7;
  this.devices = param8;
  this.focusedChannelIds = param9;
}
function _M0TPB9ArrayViewGRP37xmatrix8hub__mbt16domain__policies22MbtHumanDevicePresenceE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies22MbtHumanMemberPresenceE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8hub__mbt16domain__policies22MbtHumanMemberPresenceE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt16domain__policies21MbtGitHubRepoIdentity(param0, param1, param2, param3) {
  this.owner = param0;
  this.repo = param1;
  this.sourceRef = param2;
  this.url = param3;
}
function _M0TP37xmatrix8hub__mbt16domain__policies30MbtGitHubSubscriptionSelection(param0, param1) {
  this.features = param0;
  this.exceptions = param1;
}
function _M0TP37xmatrix8hub__mbt16domain__policies27MbtGitHubSubscriptionAnchor(param0, param1) {
  this.underMessageId = param0;
  this.afterMessageId = param1;
}
function _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt16domain__policies25MbtGitHubWebhookEventSpec(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.body = param0;
  this.providerLabel = param1;
  this.feature = param2;
  this.title = param3;
  this.url = param4;
  this.details = param5;
  this.excerpt = param6;
  this.factKey = param7;
  this.hasFactRank = param8;
  this.factRank = param9;
}
function _M0TP37xmatrix8hub__mbt16domain__policies19MbtPrTransitionPrep(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10) {
  this.kind = param0;
  this.priorState = param1;
  this.priorReviewState = param2;
  this.isFailure = param3;
  this.sameSha = param4;
  this.merged = param5;
  this.pendingCount = param6;
  this.explicitReviewState = param7;
  this.hasPendingReviewsUpdate = param8;
  this.sha = param9;
  this.draftFactJson = param10;
}
function _M0TP37xmatrix8hub__mbt16domain__policies20MbtWorkflowGroupPrep(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.accepted = param0;
  this.activeCount = param1;
  this.runningCount = param2;
  this.failedCount = param3;
  this.passedCount = param4;
  this.effectiveStatus = param5;
  this.failureKey = param6;
  this.sameKey = param7;
  this.draftFactJson = param8;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt16domain__policies29MbtChannelMessageFieldsResult(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14, param15, param16) {
  this.channelId = param0;
  this.messageId = param1;
  this.sentAt = param2;
  this.sequence = param3;
  this.position = param4;
  this.parentMessageId = param5;
  this.afterMessageId = param6;
  this.replyToMessageId = param7;
  this.hasEntityVersion = param8;
  this.entityVersion = param9;
  this.editedAt = param10;
  this.keepPreviousBody = param11;
  this.hasValidEditStart = param12;
  this.editStart = param13;
  this.movedAt = param14;
  this.recalledAt = param15;
  this.deletedAt = param16;
}
function _M0TPB5ArrayGUiiEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies18AttachmentRefMatchE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt16domain__policies18AttachmentRefMatch(param0, param1, param2, param3, param4) {
  this.start = param0;
  this.end = param1;
  this.alt = param2;
  this.ref_id = param3;
  this.is_canonical = param4;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGsEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGUssEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies15TextReplacementE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt16domain__policies15TextReplacement(param0, param1, param2) {
  this.start = param0;
  this.end = param1;
  this.text = param2;
}
function _M0TPB9ArrayViewGUiiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt16domain__policies26MbtParsedLegacyTraceCursor(param0, param1) {
  this.timestamp = param0;
  this.id = param1;
}
function _M0TP37xmatrix8hub__mbt16domain__policies22MbtTraceSanitizeResult(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.valid = param0;
  this.availability = param1;
  this.complete = param2;
  this.selectedIndices = param3;
  this.hasNextCursor = param4;
  this.nextCursor = param5;
  this.useOldestEventCursor = param6;
  this.oldestSelectedIndex = param7;
  this.reason = param8;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies22MbtTraceCandidateInputE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGiE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS628GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4nextN6constrS629GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4IterN6constrS648GUsRPC14json4JsonEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2048 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2049 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2050 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2051 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2052 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2053 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2054 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2055 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2056 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2057 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2058 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2059 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2060 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2061 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2062 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2063 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2064 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2065 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2066 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2067 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2068 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2069 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2070 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2071 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2072 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2073 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2074 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2075 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2076 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2077 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2078 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2079 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2080 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2081 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2082 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2083 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2084 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2085 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2086 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2087 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2088 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2089 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2090 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2091 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2092 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2093 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2094 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2095 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2096 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2097 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2098 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2099 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2100 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2101 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2102 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2103 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2104 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2105 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2106 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2107 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2108 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS2048, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2049, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2050, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2051, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2052, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2053, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2054, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2055, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2056, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2057, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2058, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2059, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2060, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2061, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2062, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2063, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2064, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2065, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2066, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2067, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2068, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2069, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2070, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2071, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2072, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2073, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2074, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2075, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2076, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2077, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2078, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2079, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2080, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2081, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2082, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2083, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2084, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2085, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2086, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2087, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2088, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2089, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2090, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2091, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2092, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2093, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2094, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2095, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2096, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2097, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2098, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2099, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2100, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2101, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2102, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2103, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2104, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2105, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2106, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2107, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2108];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS2274 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS2555 = 0n;
var _M0FP37xmatrix8hub__mbt16domain__policies21x__expected__categoryN6constrS3048 = "tweet_image";
var _M0FP37xmatrix8hub__mbt16domain__policies21x__expected__categoryN6constrS3049 = "tweet_gif";
var _M0FP37xmatrix8hub__mbt16domain__policies21x__expected__categoryN6constrS3050 = "tweet_video";
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FP37xmatrix8hub__mbt16domain__policies16x__parse__inlineN6constrS3191 = "bold";
var _M0FP37xmatrix8hub__mbt16domain__policies16x__parse__inlineN6constrS3192 = "strikethrough";
var _M0FP37xmatrix8hub__mbt16domain__policies16x__parse__inlineN6constrS3193 = "italic";
var _M0FP37xmatrix8hub__mbt16domain__policies13pg__retentionN5tupleS3612 = { _0: "error", _1: 1 };
var _M0FP37xmatrix8hub__mbt16domain__policies13pg__retentionN6constrS3613 = _M0FP37xmatrix8hub__mbt16domain__policies13pg__retentionN5tupleS3612;
var _M0FP37xmatrix8hub__mbt16domain__policies13pg__retentionN5tupleS3614 = { _0: "slow", _1: 1 };
var _M0FP37xmatrix8hub__mbt16domain__policies13pg__retentionN6constrS3615 = _M0FP37xmatrix8hub__mbt16domain__policies13pg__retentionN5tupleS3614;
var _M0FP37xmatrix8hub__mbt16domain__policies13pg__retentionN5tupleS3616 = { _0: "all", _1: 1 };
var _M0FP37xmatrix8hub__mbt16domain__policies13pg__retentionN6constrS3617 = _M0FP37xmatrix8hub__mbt16domain__policies13pg__retentionN5tupleS3616;
var _M0FP37xmatrix8hub__mbt16domain__policies31build__postgres__session__pointN5tupleS3639 = { _0: "nested", _1: 1 };
var _M0FPC28internal7strconv17parse__scientificN8exp__numS2146 = 0n;
var _M0FP37xmatrix8hub__mbt16domain__policies31format__memory__organizer__treeN9root__keyS3937 = "\u0000__root__";
var _M0FP37xmatrix8hub__mbt16domain__policies29gh__find__repo__command__tailN11sub__prefixS4263 = "github:subscribe:";
var _M0FP37xmatrix8hub__mbt16domain__policies29gh__find__repo__command__tailN13unsub__prefixS4264 = "github:unsubscribe:";
var _M0FP37xmatrix8hub__mbt16domain__policies34gh__find__issue__unsubscribe__tailN6prefixS4307 = "github:unsubscribe:";
var _M0FP37xmatrix8hub__mbt16domain__policies34gh__find__issue__unsubscribe__tailN7gh__urlS4308 = "https://github.com/";
var _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4479 = "commits";
var _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4480 = "status";
var _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4481 = "checks";
var _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4482 = "reviews";
var _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4483 = "comments";
var _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4484 = "commits";
var _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4485 = "issues";
var _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4486 = "pulls";
var _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4487 = "releases";
var _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4488 = "code-scanning";
var _M0FP37xmatrix8hub__mbt16domain__policies14json__num__optN5tupleS4734 = { _0: false, _1: 0 };
var _M0FP37xmatrix8hub__mbt16domain__policies31prepare__pr__status__transitionN6constrS4824 = "changes_requested";
var _M0FP37xmatrix8hub__mbt16domain__policies31prepare__pr__status__transitionN6constrS4825 = "approved";
var _M0FP37xmatrix8hub__mbt16domain__policies31effective__edit__mention__scopeN6recordS5170 = new _M0TP37xmatrix8hub__mbt16domain__policies19MbtEditMentionScope("", false, false);
var _M0FP37xmatrix8hub__mbt16domain__policies18match__fence__openN5tupleS5287 = { _0: 0, _1: 0, _2: 0 };
var _M0FP37xmatrix8hub__mbt16domain__policies18match__fence__openN5tupleS5288 = { _0: 0, _1: 0, _2: 0 };
var _M0FP37xmatrix8hub__mbt16domain__policies18match__fence__openN5tupleS5289 = { _0: 0, _1: 0, _2: 0 };
var _M0FP37xmatrix8hub__mbt16domain__policies18match__fence__openN5tupleS5290 = { _0: 0, _1: 0, _2: 0 };
var _M0FP37xmatrix8hub__mbt16domain__policies30find__attachment__ref__matchesN6prefixS5330 = "](attachment:";
var _M0FP37xmatrix8hub__mbt16domain__policies37sanitize__agent__host__trace__historyN6constrS5543 = "host_expired";
var _M0FP37xmatrix8hub__mbt16domain__policies37sanitize__agent__host__trace__historyN6constrS5544 = "host_offline";
var _M0FP37xmatrix8hub__mbt16domain__policies37sanitize__agent__host__trace__historyN6constrS5545 = "host_paging_unsupported";
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix8hub__mbt16domain__policies7XEntityEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGdEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix8hub__mbt16domain__policies7XEntityEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGdE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGdEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGiE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGdE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGdE(dst, dst_offset, src, src_offset, blit_len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGdE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGdE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPC14byte4Byte7to__hexN14to__hex__digitS591(i) {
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
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS591((b / 16 | 0) & 255));
  if (16 === 0) {
    $panic();
  }
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS591((b % 16 | 0) & 255));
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
    self.size_hint = _M0MPB4Iter4nextN6constrS629GUsRPC14json4JsonEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS628GUsRPC14json4JsonEE;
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
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS648GUsRPC14json4JsonEE;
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
function _M0MPC16string6String8find__by(self, pred) {
  const _p = new _M0TPC16string10StringView(self, 0, self.length);
  const _p$2 = _p.str;
  const _p$3 = _p.start;
  const _p$4 = _p.end;
  let _tmp = _p$3;
  let _tmp$2 = 0;
  while (true) {
    const _p$5 = _tmp;
    const _p$6 = _tmp$2;
    if (_p$5 < _p$4) {
      let _p$7;
      let _p$8;
      _L: {
        const _p$9 = _p$2.charCodeAt(_p$5);
        if (_p$9 >= 55296 && _p$9 <= 56319 && (_p$5 + 1 | 0) < _p$4) {
          const _p$10 = _p$2.charCodeAt(_p$5 + 1 | 0);
          if (_p$10 >= 56320 && _p$10 <= 57343) {
            const _tmp$3 = _p$5 + 2 | 0;
            const _p$11 = (((Math.imul(_p$9 - 55296 | 0, 1024) | 0) + _p$10 | 0) - 56320 | 0) + 65536 | 0;
            _p$7 = _tmp$3;
            _p$8 = _p$11;
            break _L;
          } else {
            const _tmp$3 = _p$5 + 1 | 0;
            const _p$11 = _p$9;
            _p$7 = _tmp$3;
            _p$8 = _p$11;
            break _L;
          }
        } else {
          const _tmp$3 = _p$5 + 1 | 0;
          const _p$10 = _p$9;
          _p$7 = _tmp$3;
          _p$8 = _p$10;
          break _L;
        }
      }
      if (pred(_p$8)) {
        return _p$6;
      }
      _tmp = _p$7;
      const _p$9 = _p$8;
      _tmp$2 = _p$6 + (_p$9 <= 65535 ? 1 : 2) | 0;
      continue;
    } else {
      return undefined;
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
function _M0MPC15array5Array8capacityGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGdE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array14resize__bufferGdE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGdE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array7reallocGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array7reallocGdE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGdE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGdE(self, new_cap);
}
function _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(self, self.len + 1 | 0);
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
function _M0MPC15array5Array4pushGdE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGdE(self, self.len + 1 | 0);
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
function _M0MPC14char4Char20is__ascii__uppercase(self) {
  return self >= 65 && self <= 90;
}
function _M0MPC16string6String9to__lower(self) {
  const _bind = _M0MPC16string6String8find__by(self, (c) => _M0MPC14char4Char20is__ascii__uppercase(c));
  if (_bind === undefined) {
    return self;
  } else {
    const _Some = _bind;
    const _idx = _Some;
    const buf = _M0MPB13StringBuilder21StringBuilder_2einner(self.length);
    const head = new _M0TPC16string10StringView(self, 0, _idx);
    _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE(buf, head.str, head.start, _idx);
    const _bind_end = self.length;
    let _tmp = _idx;
    while (true) {
      const _string_index = _tmp;
      if (_string_index < _bind_end) {
        let _decoded_next_string_index;
        let _decoded_char;
        _L: {
          const _bind$2 = self.charCodeAt(_string_index);
          if (_bind$2 >= 55296 && _bind$2 <= 56319 && (_string_index + 1 | 0) < _bind_end) {
            const _bind$3 = self.charCodeAt(_string_index + 1 | 0);
            if (_bind$3 >= 56320 && _bind$3 <= 57343) {
              const _tmp$2 = _string_index + 2 | 0;
              const _p = (((Math.imul(_bind$2 - 55296 | 0, 1024) | 0) + _bind$3 | 0) - 56320 | 0) + 65536 | 0;
              _decoded_next_string_index = _tmp$2;
              _decoded_char = _p;
              break _L;
            } else {
              const _tmp$2 = _string_index + 1 | 0;
              const _p = _bind$2;
              _decoded_next_string_index = _tmp$2;
              _decoded_char = _p;
              break _L;
            }
          } else {
            const _tmp$2 = _string_index + 1 | 0;
            const _p = _bind$2;
            _decoded_next_string_index = _tmp$2;
            _decoded_char = _p;
            break _L;
          }
        }
        if (_M0MPC14char4Char20is__ascii__uppercase(_decoded_char)) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, _decoded_char + 32 | 0);
        } else {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, _decoded_char);
        }
        _tmp = _decoded_next_string_index;
        continue;
      } else {
        break;
      }
    }
    return buf.val;
  }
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
function _M0MPC15array10FixedArray11from__arrayGsE(array) {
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
function _M0MPC15array10FixedArray11from__arrayGdE(array) {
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
function _M0MPC15array5Array20unsafe__make__uninitGbE(len) {
  return new _M0TPB5ArrayGbE(new Array(len), len);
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
function _M0MPC16option6Option10unwrap__orGsE(self, default$$) {
  if (self === undefined) {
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
function _M0FPB8new__mapGsRPC14json4JsonE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsRPC14json4JsonE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0MPB3Map15set__with__hashGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsUssEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsUssEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsUssEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3setGiiE(self, key, value) {
  _M0MPB3Map15set__with__hashGiiE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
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
function _M0MPB3Map3setGsRPB5ArrayGsEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGsEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGiEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGiEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsUssEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsUssEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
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
function _M0MPB3Map3MapGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(arr, capacity) {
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
      _M0MPB3Map3setGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsUssEE(arr, capacity) {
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
      _M0MPB3Map3setGsUssEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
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
function _M0MPB3Map3getGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(self, key) {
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
function _M0MPB3Map3getGsUssEE(self, key) {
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
function _M0MPB3Map6removeGsRPC14json4JsonE(self, key) {
  _M0MPB3Map18remove__with__hashGsRPC14json4JsonE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsbE(self, key) {
  _M0MPB3Map18remove__with__hashGsbE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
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
function _M0MPB3Map4iterGsbE(self) {
  const curr_entry = new _M0TPB8MutLocalGORPB5EntryGsbEE(self.head);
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
function _M0MPB3Map5iter2GsbE(self) {
  return _M0MPB3Map4iterGsbE(self);
}
function _M0MPB5Iter24nextGsRPC14json4JsonE(self) {
  return _M0MPB4Iter4nextGUsRPC14json4JsonEE(self);
}
function _M0MPB5Iter24nextGsbE(self) {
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS2146, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS2274;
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
    return _M0FPC14json12checked__mulN6constrS2555;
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
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(_vec, value$2);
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
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(vec, value);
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
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(cache, "\n");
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
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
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
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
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
function _M0FP37xmatrix8hub__mbt16domain__policies21x__expected__category(scheme) {
  return scheme === "image" ? _M0FP37xmatrix8hub__mbt16domain__policies21x__expected__categoryN6constrS3048 : scheme === "gif" ? _M0FP37xmatrix8hub__mbt16domain__policies21x__expected__categoryN6constrS3049 : scheme === "video" ? _M0FP37xmatrix8hub__mbt16domain__policies21x__expected__categoryN6constrS3050 : undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies24x__placeholder__category(scheme) {
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies21x__expected__category(scheme);
  if (_bind === undefined) {
    return "tweet_image";
  } else {
    const _Some = _bind;
    return _Some;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies23x__is__escapable__punct(c) {
  return c === 92 || (c === 96 || (c === 42 || (c === 95 || (c === 123 || (c === 125 || (c === 91 || (c === 93 || (c === 40 || (c === 41 || (c === 35 || (c === 43 || (c === 45 || (c === 46 || (c === 33 || c === 126))))))))))))));
}
function _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(c) {
  return c === 32 || (c === 9 || (c === 10 || (c === 13 || (c === 11 || (c === 12 || (c === 160 || (c === 65279 || (c === 8232 || (c === 8233 || (c >= 8192 && c <= 8202 || c === 12288))))))))));
}
function _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(s, prefix) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies16x__is__http__url(s) {
  const lower = _M0MPC16string6String9to__lower(s);
  let prefix_len;
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(lower, "https://")) {
    prefix_len = 8;
  } else {
    if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(lower, "http://")) {
      prefix_len = 7;
    } else {
      return false;
    }
  }
  if (s.length <= prefix_len) {
    return false;
  }
  let _tmp = prefix_len;
  while (true) {
    const i = _tmp;
    if (i < s.length) {
      if (_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(s, target, from_idx) {
  const len = s.length;
  const start = from_idx < 0 ? 0 : from_idx;
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === target) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, start, end) {
  const len = s.length;
  const a = start < 0 ? 0 : start > len ? len : start;
  const b = end < a ? a : end > len ? len : end;
  return a === 0 && b === len ? s : s.substring(a, b);
}
function _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
      _tmp = _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, start, end);
}
function _M0FP37xmatrix8hub__mbt16domain__policies17x__is__table__row(line) {
  const t = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(line);
  return _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(t, 124, 0) >= 0 && !_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(t, "```");
}
function _M0FP37xmatrix8hub__mbt16domain__policies17x__is__table__sep(trimmed) {
  const len = trimmed.length;
  if (len < 3) {
    return false;
  }
  let pos = 0;
  const _tmp = pos;
  if ((_tmp >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp) : $oob()) === 124) {
    pos = pos + 1 | 0;
  }
  let pipe_count = 0;
  let has_tail_cell = false;
  while (true) {
    if (pos <= len) {
      const cell_start = pos;
      const pipe = _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(trimmed, 124, pos);
      const cell_end = pipe >= 0 ? pipe : len;
      const cell = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(trimmed, cell_start, cell_end));
      if (pipe < 0 && cell.length === 0) {
        break;
      }
      const clen = cell.length;
      let a = 0;
      let b = clen;
      let _tmp$2;
      if (a < b) {
        const _tmp$3 = a;
        _tmp$2 = (_tmp$3 >>> 0 < cell.length ? cell.charCodeAt(_tmp$3) : $oob()) === 58;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        a = a + 1 | 0;
      }
      let _tmp$3;
      if (b > a) {
        const _tmp$4 = b - 1 | 0;
        _tmp$3 = (_tmp$4 >>> 0 < cell.length ? cell.charCodeAt(_tmp$4) : $oob()) === 58;
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        b = b - 1 | 0;
      }
      if ((b - a | 0) < 3) {
        return false;
      }
      let _tmp$4 = a;
      while (true) {
        const k = _tmp$4;
        if (k < b) {
          if ((k >>> 0 < cell.length ? cell.charCodeAt(k) : $oob()) !== 45) {
            return false;
          }
          _tmp$4 = k + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (pipe >= 0) {
        pipe_count = pipe_count + 1 | 0;
        pos = pipe + 1 | 0;
      } else {
        has_tail_cell = true;
        break;
      }
      continue;
    } else {
      break;
    }
  }
  return has_tail_cell ? pipe_count >= 1 : pipe_count >= 2;
}
function _M0FP37xmatrix8hub__mbt16domain__policies16is__ascii__alpha(c) {
  return c >= 97 && c <= 122 || c >= 65 && c <= 90;
}
function _M0FP37xmatrix8hub__mbt16domain__policies16is__ascii__alnum(c) {
  return _M0FP37xmatrix8hub__mbt16domain__policies16is__ascii__alpha(c) || c >= 48 && c <= 57;
}
function _M0FP37xmatrix8hub__mbt16domain__policies18x__is__fence__open(trimmed) {
  if (!_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(trimmed, "```")) {
    return false;
  }
  let _tmp = 3;
  while (true) {
    const i = _tmp;
    if (i < trimmed.length) {
      const c = i >>> 0 < trimmed.length ? trimmed.charCodeAt(i) : $oob();
      if (!_M0FP37xmatrix8hub__mbt16domain__policies16is__ascii__alnum(c) && (c !== 95 && (c !== 43 && c !== 45))) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies20x__is__divider__line(trimmed) {
  const len = trimmed.length;
  if (len < 3) {
    return false;
  }
  const first = 0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob();
  if (first !== 45 && (first !== 42 && first !== 95)) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < trimmed.length ? trimmed.charCodeAt(i) : $oob()) !== first) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies15str__ends__with(s, suffix) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies23x__match__latex__single(trimmed) {
  return trimmed.length > 4 && (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(trimmed, "$$") && _M0FP37xmatrix8hub__mbt16domain__policies15str__ends__with(trimmed, "$$")) ? _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(trimmed, 2, trimmed.length - 2 | 0) : undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies22x__match__media__embed(trimmed) {
  const len = trimmed.length;
  let _tmp;
  if (len < 10) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (!_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(trimmed, "![")) {
      _tmp$2 = true;
    } else {
      const _tmp$3 = len - 1 | 0;
      _tmp$2 = (_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob()) !== 41;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return undefined;
  }
  const close_br = _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(trimmed, 93, 2);
  let _tmp$2;
  if (close_br < 2) {
    _tmp$2 = true;
  } else {
    let _tmp$3;
    if ((close_br + 2 | 0) >= len) {
      _tmp$3 = true;
    } else {
      const _tmp$4 = close_br + 1 | 0;
      _tmp$3 = (_tmp$4 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$4) : $oob()) !== 40;
    }
    _tmp$2 = _tmp$3;
  }
  if (_tmp$2) {
    return undefined;
  }
  const target = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(trimmed, close_br + 2 | 0, len - 1 | 0);
  const colon = _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(target, 58, 0);
  if (colon <= 0) {
    return undefined;
  }
  const scheme = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(target, 0, colon);
  let _tmp$3;
  const _p = "image";
  if (!(scheme === _p)) {
    let _tmp$4;
    const _p$2 = "gif";
    if (!(scheme === _p$2)) {
      let _tmp$5;
      const _p$3 = "video";
      if (!(scheme === _p$3)) {
        const _p$4 = "media";
        _tmp$5 = !(scheme === _p$4);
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
    return undefined;
  }
  const key = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(target, colon + 1 | 0, target.length);
  if (key.length < 1 || key.length > 64) {
    return undefined;
  }
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < key.length) {
      const c = i >>> 0 < key.length ? key.charCodeAt(i) : $oob();
      if (!_M0FP37xmatrix8hub__mbt16domain__policies16is__ascii__alnum(c) && (c !== 95 && c !== 45)) {
        return undefined;
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(trimmed, 2, close_br)), _1: scheme, _2: key };
}
function _M0FP37xmatrix8hub__mbt16domain__policies21x__match__post__embed(trimmed) {
  const len = trimmed.length;
  let _tmp;
  if (len < 10) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (!_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(trimmed, "![")) {
      _tmp$2 = true;
    } else {
      const _tmp$3 = len - 1 | 0;
      _tmp$2 = (_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob()) !== 41;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return undefined;
  }
  const close_br = _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(trimmed, 93, 2);
  let _tmp$2;
  if (close_br < 2) {
    _tmp$2 = true;
  } else {
    let _tmp$3;
    if ((close_br + 2 | 0) >= len) {
      _tmp$3 = true;
    } else {
      const _tmp$4 = close_br + 1 | 0;
      _tmp$3 = (_tmp$4 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$4) : $oob()) !== 40;
    }
    _tmp$2 = _tmp$3;
  }
  if (_tmp$2) {
    return undefined;
  }
  const target = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(trimmed, close_br + 2 | 0, len - 1 | 0);
  if (!_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(target, "post:")) {
    return undefined;
  }
  const post_id = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(target, 5, target.length);
  if (post_id.length < 1 || post_id.length > 19) {
    return undefined;
  }
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < post_id.length) {
      const _p = i >>> 0 < post_id.length ? post_id.charCodeAt(i) : $oob();
      if (!(_p >= 48 && _p <= 57)) {
        return undefined;
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return post_id;
}
function _M0FP37xmatrix8hub__mbt16domain__policies28x__is__external__image__line(trimmed) {
  const len = trimmed.length;
  let _tmp;
  if (len < 6) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (!_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(trimmed, "![")) {
      _tmp$2 = true;
    } else {
      const _tmp$3 = len - 1 | 0;
      _tmp$2 = (_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob()) !== 41;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return false;
  }
  const close_br = _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(trimmed, 93, 2);
  let _tmp$2;
  if (close_br < 2) {
    _tmp$2 = true;
  } else {
    let _tmp$3;
    if ((close_br + 2 | 0) >= len) {
      _tmp$3 = true;
    } else {
      const _tmp$4 = close_br + 1 | 0;
      _tmp$3 = (_tmp$4 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$4) : $oob()) !== 40;
    }
    _tmp$2 = _tmp$3;
  }
  if (_tmp$2) {
    return false;
  }
  const inner = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(trimmed, close_br + 2 | 0, len - 1 | 0);
  return inner.length > 0 && _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(inner, 41, 0) < 0;
}
function _M0FP37xmatrix8hub__mbt16domain__policies17x__match__heading(trimmed) {
  const len = trimmed.length;
  let hashes = 0;
  while (true) {
    let _tmp;
    if (hashes < len) {
      let _tmp$2;
      if (hashes < 6) {
        const _tmp$3 = hashes;
        _tmp$2 = (_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob()) === 35;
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
  let _tmp;
  if (hashes === 0) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (hashes >= len) {
      _tmp$2 = true;
    } else {
      const _tmp$3 = hashes;
      _tmp$2 = !_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob());
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return undefined;
  }
  let p = hashes;
  while (true) {
    let _tmp$2;
    if (p < len) {
      const _tmp$3 = p;
      _tmp$2 = _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob());
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (p >= len) {
    return undefined;
  }
  return { _0: hashes, _1: _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(trimmed, p, len) };
}
function _M0FP37xmatrix8hub__mbt16domain__policies19x__match__unordered(trimmed) {
  const len = trimmed.length;
  if (len < 3) {
    return undefined;
  }
  const c = 0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob();
  if (c !== 45 && (c !== 42 && c !== 43) || !_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(1 >>> 0 < trimmed.length ? trimmed.charCodeAt(1) : $oob())) {
    return undefined;
  }
  let p = 1;
  while (true) {
    let _tmp;
    if (p < len) {
      const _tmp$2 = p;
      _tmp = _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$2) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return p >= len ? undefined : _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(trimmed, p, len);
}
function _M0FP37xmatrix8hub__mbt16domain__policies17x__match__ordered(trimmed) {
  const len = trimmed.length;
  let p = 0;
  while (true) {
    let _tmp;
    if (p < len) {
      const _tmp$2 = p;
      const _p = _tmp$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$2) : $oob();
      _tmp = _p >= 48 && _p <= 57;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp;
  if (p === 0) {
    _tmp = true;
  } else {
    let _tmp$2;
    if ((p + 2 | 0) >= len) {
      _tmp$2 = true;
    } else {
      let _tmp$3;
      const _tmp$4 = p;
      if ((_tmp$4 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$4) : $oob()) !== 46) {
        _tmp$3 = true;
      } else {
        const _tmp$5 = p + 1 | 0;
        _tmp$3 = !_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$5 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$5) : $oob());
      }
      _tmp$2 = _tmp$3;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return undefined;
  }
  let q = p + 1 | 0;
  while (true) {
    let _tmp$2;
    if (q < len) {
      const _tmp$3 = q;
      _tmp$2 = _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob());
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      q = q + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return q >= len ? undefined : _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(trimmed, q, len);
}
function _M0FP37xmatrix8hub__mbt16domain__policies15x__match__quote(trimmed) {
  if (trimmed.length === 0 || (0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob()) !== 62) {
    return undefined;
  }
  const start = trimmed.length > 1 && _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(1 >>> 0 < trimmed.length ? trimmed.charCodeAt(1) : $oob()) ? 2 : 1;
  return _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(trimmed, start, trimmed.length));
}
function _M0FP37xmatrix8hub__mbt16domain__policies14x__add__entity(entities, entity_type, mutability, data_json) {
  const key = entities.len;
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(entities, new _M0TP37xmatrix8hub__mbt16domain__policies7XEntity(_M0MPC13int3Int18to__string_2einner(key, 10), entity_type, mutability, data_json));
  return key;
}
function _M0FP37xmatrix8hub__mbt16domain__policies20str__index__of__from(s, needle, from_idx) {
  const slen = s.length;
  const nlen = needle.length;
  if (nlen === 0) {
    return from_idx < 0 ? 0 : from_idx > slen ? slen : from_idx;
  }
  if (nlen > slen) {
    return -1;
  }
  const start = from_idx < 0 ? 0 : from_idx;
  const limit = slen - nlen | 0;
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i <= limit) {
      let matched = true;
      let _tmp$2 = 0;
      while (true) {
        const j = _tmp$2;
        if (j < nlen) {
          const _tmp$3 = i + j | 0;
          if ((_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob()) !== (j >>> 0 < needle.length ? needle.charCodeAt(j) : $oob())) {
            matched = false;
            break;
          }
          _tmp$2 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (matched) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies17hex__digit__lower(n) {
  return n < 10 ? 48 + n | 0 : 97 + (n - 10 | 0) | 0;
}
function _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(buf, s) {
  _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
  const len = s.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (c === 34) {
        const _p = "\\\"";
        buf.val = `${buf.val}${_p}`;
        i = i + 1 | 0;
      } else {
        if (c === 92) {
          const _p = "\\\\";
          buf.val = `${buf.val}${_p}`;
          i = i + 1 | 0;
        } else {
          if (c === 8) {
            const _p = "\\b";
            buf.val = `${buf.val}${_p}`;
            i = i + 1 | 0;
          } else {
            if (c === 12) {
              const _p = "\\f";
              buf.val = `${buf.val}${_p}`;
              i = i + 1 | 0;
            } else {
              if (c === 10) {
                const _p = "\\n";
                buf.val = `${buf.val}${_p}`;
                i = i + 1 | 0;
              } else {
                if (c === 13) {
                  const _p = "\\r";
                  buf.val = `${buf.val}${_p}`;
                  i = i + 1 | 0;
                } else {
                  if (c === 9) {
                    const _p = "\\t";
                    buf.val = `${buf.val}${_p}`;
                    i = i + 1 | 0;
                  } else {
                    if (c < 32) {
                      const _p = "\\u00";
                      buf.val = `${buf.val}${_p}`;
                      _M0IPB13StringBuilderPB6Logger11write__char(buf, _M0FP37xmatrix8hub__mbt16domain__policies17hex__digit__lower(c >> 4 & 15));
                      _M0IPB13StringBuilderPB6Logger11write__char(buf, _M0FP37xmatrix8hub__mbt16domain__policies17hex__digit__lower(c & 15));
                      i = i + 1 | 0;
                    } else {
                      if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < len)) {
                        const _tmp$2 = i + 1 | 0;
                        const next = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
                        if (next >= 56320 && next <= 57343) {
                          const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, i, i + 2 | 0);
                          buf.val = `${buf.val}${_p}`;
                          i = i + 2 | 0;
                        } else {
                          const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, i, i + 1 | 0);
                          buf.val = `${buf.val}${_p}`;
                          i = i + 1 | 0;
                        }
                      } else {
                        const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, i, i + 1 | 0);
                        buf.val = `${buf.val}${_p}`;
                        i = i + 1 | 0;
                      }
                    }
                  }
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
  _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
}
function _M0FP37xmatrix8hub__mbt16domain__policies16x__parse__inlineN12append__spanS3190(_env, slice, style, link_url) {
  const out_len = _env._4;
  const entities_out = _env._3;
  const out = _env._2;
  const styles = _env._1;
  const entities = _env._0;
  const start = out_len.val;
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies16x__parse__inline(slice, entities_out);
  const _inner_text = _bind._0;
  const _inner_styles = _bind._1;
  const _inner_entities = _bind._2;
  out.val = `${out.val}${_inner_text}`;
  out_len.val = out_len.val + _inner_text.length | 0;
  let _tmp = 0;
  while (true) {
    const k = _tmp;
    if (k < _inner_styles.len) {
      if (k < 0 || k >= _inner_styles.len) {
        $panic();
      }
      const s = _inner_styles.buf[k];
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(styles, new _M0TP37xmatrix8hub__mbt16domain__policies12XInlineStyle(start + s.offset | 0, s.length, s.style));
      _tmp = k + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const k = _tmp$2;
    if (k < _inner_entities.len) {
      if (k < 0 || k >= _inner_entities.len) {
        $panic();
      }
      const e = _inner_entities.buf[k];
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(entities, new _M0TP37xmatrix8hub__mbt16domain__policies12XEntityRange(start + e.offset | 0, e.length, e.key));
      _tmp$2 = k + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (_inner_text.length > 0) {
    if (style === undefined) {
    } else {
      const _Some = style;
      const _st = _Some;
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(styles, new _M0TP37xmatrix8hub__mbt16domain__policies12XInlineStyle(start, _inner_text.length, _st));
    }
    if (link_url === undefined) {
      return;
    } else {
      const _Some = link_url;
      const _url = _Some;
      const dbuf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "{\"url\":";
      dbuf.val = `${dbuf.val}${_p}`;
      _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(dbuf, _url);
      _M0IPB13StringBuilderPB6Logger11write__char(dbuf, 125);
      const key = _M0FP37xmatrix8hub__mbt16domain__policies14x__add__entity(entities_out, "link", "mutable", dbuf.val);
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(entities, new _M0TP37xmatrix8hub__mbt16domain__policies12XEntityRange(start, _inner_text.length, key));
      return;
    }
  } else {
    return;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies16x__parse__inline(raw, entities_out) {
  const out = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const out_len = new _M0TPB8MutLocalGiE(0);
  const styles = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies12XInlineStyleE([], 0);
  const entities = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE([], 0);
  const len = raw.length;
  let i = 0;
  const _env = { _0: entities, _1: styles, _2: out, _3: entities_out, _4: out_len };
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < raw.length ? raw.charCodeAt(_tmp) : $oob();
      let _tmp$2;
      if (c === 92) {
        let _tmp$3;
        if ((i + 1 | 0) < len) {
          const _tmp$4 = i + 1 | 0;
          _tmp$3 = _M0FP37xmatrix8hub__mbt16domain__policies23x__is__escapable__punct(_tmp$4 >>> 0 < raw.length ? raw.charCodeAt(_tmp$4) : $oob());
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, i + 1 | 0, i + 2 | 0);
        out.val = `${out.val}${_p}`;
        out_len.val = out_len.val + 1 | 0;
        i = i + 2 | 0;
        continue;
      }
      if (c === 91) {
        const close_br = _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(raw, 93, i + 1 | 0);
        let _tmp$3;
        if (close_br > (i + 1 | 0)) {
          let _tmp$4;
          if ((close_br + 1 | 0) < len) {
            const _tmp$5 = close_br + 1 | 0;
            _tmp$4 = (_tmp$5 >>> 0 < raw.length ? raw.charCodeAt(_tmp$5) : $oob()) === 40;
          } else {
            _tmp$4 = false;
          }
          _tmp$3 = _tmp$4;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          const close_paren = _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(raw, 41, close_br + 2 | 0);
          if (close_paren > (close_br + 2 | 0)) {
            const url = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, close_br + 2 | 0, close_paren));
            if (_M0FP37xmatrix8hub__mbt16domain__policies16x__is__http__url(url)) {
              _M0FP37xmatrix8hub__mbt16domain__policies16x__parse__inlineN12append__spanS3190(_env, _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, i + 1 | 0, close_br), undefined, url);
              i = close_paren + 1 | 0;
              continue;
            }
          }
        }
      }
      if (c === 96) {
        const close = _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(raw, 96, i + 1 | 0);
        if (close > (i + 1 | 0)) {
          const code_text = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, i + 1 | 0, close);
          out.val = `${out.val}${code_text}`;
          out_len.val = out_len.val + code_text.length | 0;
          i = close + 1 | 0;
          continue;
        }
      }
      let two_style;
      if ((i + 1 | 0) < len) {
        const _tmp$3 = i + 1 | 0;
        const c2 = _tmp$3 >>> 0 < raw.length ? raw.charCodeAt(_tmp$3) : $oob();
        two_style = c === 42 && c2 === 42 || c === 95 && c2 === 95 ? _M0FP37xmatrix8hub__mbt16domain__policies16x__parse__inlineN6constrS3191 : c === 126 && c2 === 126 ? _M0FP37xmatrix8hub__mbt16domain__policies16x__parse__inlineN6constrS3192 : undefined;
      } else {
        two_style = undefined;
      }
      if (two_style === undefined) {
      } else {
        const _Some = two_style;
        const _st = _Some;
        const marker = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, i, i + 2 | 0);
        const close = _M0FP37xmatrix8hub__mbt16domain__policies20str__index__of__from(raw, marker, i + 2 | 0);
        if (close > (i + 2 | 0)) {
          _M0FP37xmatrix8hub__mbt16domain__policies16x__parse__inlineN12append__spanS3190(_env, _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, i + 2 | 0, close), _st, undefined);
          i = close + 2 | 0;
          continue;
        }
      }
      if (c === 42 && (i + 1 | 0) < len) {
        const _tmp$3 = i + 1 | 0;
        const next = _tmp$3 >>> 0 < raw.length ? raw.charCodeAt(_tmp$3) : $oob();
        if (next !== 42 && next !== 32) {
          const close = _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(raw, 42, i + 1 | 0);
          let _tmp$4;
          if (close > (i + 1 | 0)) {
            const _tmp$5 = close - 1 | 0;
            _tmp$4 = (_tmp$5 >>> 0 < raw.length ? raw.charCodeAt(_tmp$5) : $oob()) !== 32;
          } else {
            _tmp$4 = false;
          }
          if (_tmp$4) {
            _M0FP37xmatrix8hub__mbt16domain__policies16x__parse__inlineN12append__spanS3190(_env, _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, i + 1 | 0, close), _M0FP37xmatrix8hub__mbt16domain__policies16x__parse__inlineN6constrS3193, undefined);
            i = close + 1 | 0;
            continue;
          }
        }
      }
      const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, i, i + 1 | 0);
      out.val = `${out.val}${_p}`;
      out_len.val = out_len.val + 1 | 0;
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: out.val, _1: styles, _2: entities };
}
function _M0FP37xmatrix8hub__mbt16domain__policies22x__normalize__newlines(s) {
  const lines = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let start = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (c === 13) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(lines, _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, start, i));
        let _tmp$2;
        if ((i + 1 | 0) < len) {
          const _tmp$3 = i + 1 | 0;
          _tmp$2 = (_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob()) === 10;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          i = i + 2 | 0;
        } else {
          i = i + 1 | 0;
        }
        start = i;
      } else {
        if (c === 10) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(lines, _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, start, i));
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
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(lines, _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, start, len));
  return lines;
}
function _M0FP37xmatrix8hub__mbt16domain__policies6x__err(msg) {
  return new _M0TP37xmatrix8hub__mbt16domain__policies24MbtCompileXArticleResult(undefined, [], [], msg);
}
function _M0FP37xmatrix8hub__mbt16domain__policies21x__is__block__starter(lines, idx) {
  if (idx < 0 || idx >= lines.len) {
    $panic();
  }
  const current = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(lines.buf[idx]);
  _L: {
    _L$2: {
      if (current.length === 0) {
        break _L$2;
      } else {
        if (_M0FP37xmatrix8hub__mbt16domain__policies18x__is__fence__open(current)) {
          break _L$2;
        } else {
          if (current === "$$") {
            break _L$2;
          } else {
            const _bind = _M0FP37xmatrix8hub__mbt16domain__policies23x__match__latex__single(current);
            if (_bind === undefined) {
              if (_M0FP37xmatrix8hub__mbt16domain__policies20x__is__divider__line(current)) {
                break _L$2;
              } else {
                const _bind$2 = _M0FP37xmatrix8hub__mbt16domain__policies17x__match__heading(current);
                if (_bind$2 === undefined) {
                  const _bind$3 = _M0FP37xmatrix8hub__mbt16domain__policies19x__match__unordered(current);
                  if (_bind$3 === undefined) {
                    const _bind$4 = _M0FP37xmatrix8hub__mbt16domain__policies17x__match__ordered(current);
                    if (_bind$4 === undefined) {
                      const _bind$5 = _M0FP37xmatrix8hub__mbt16domain__policies15x__match__quote(current);
                      if (_bind$5 === undefined) {
                        const _bind$6 = _M0FP37xmatrix8hub__mbt16domain__policies22x__match__media__embed(current);
                        if (_bind$6 === undefined) {
                          const _bind$7 = _M0FP37xmatrix8hub__mbt16domain__policies21x__match__post__embed(current);
                          if (_bind$7 === undefined) {
                            if (_M0FP37xmatrix8hub__mbt16domain__policies28x__is__external__image__line(current)) {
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
          }
        }
      }
      break _L;
    }
    return true;
  }
  if ((idx + 1 | 0) < lines.len) {
    let _tmp;
    if (idx < 0 || idx >= lines.len) {
      $panic();
    }
    if (_M0FP37xmatrix8hub__mbt16domain__policies17x__is__table__row(lines.buf[idx])) {
      const _bind = idx + 1 | 0;
      if (_bind < 0 || _bind >= lines.len) {
        $panic();
      }
      _tmp = _M0FP37xmatrix8hub__mbt16domain__policies17x__is__table__sep(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(lines.buf[_bind]));
    } else {
      _tmp = false;
    }
    return _tmp;
  } else {
    return false;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies10join__strs(parts, sep) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < parts.len) {
      if (i > 0) {
        buf.val = `${buf.val}${sep}`;
      }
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
function _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(arr) {
  return _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(arr.buf, 0, arr.len));
}
function _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdownN17push__text__blockS3270(_env, block_type, raw) {
  const blocks = _env._1;
  const entities = _env._0;
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies16x__parse__inline(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(raw), entities);
  const _text = _bind._0;
  const _styles = _bind._1;
  const _ent_ranges = _bind._2;
  if (_text.length === 0) {
    return undefined;
  }
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(blocks, new _M0TP37xmatrix8hub__mbt16domain__policies6XBlock(_text, block_type, _styles, _ent_ranges));
}
function _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdownN12push__atomicS3271(_env, entity_type, mutability, data_json, text) {
  const blocks = _env._1;
  const entities = _env._0;
  const key = _M0FP37xmatrix8hub__mbt16domain__policies14x__add__entity(entities, entity_type, mutability, data_json);
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(blocks, new _M0TP37xmatrix8hub__mbt16domain__policies6XBlock(text, "atomic", new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies12XInlineStyleE([], 0), new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE([new _M0TP37xmatrix8hub__mbt16domain__policies12XEntityRange(0, text.length, key)], 1)));
}
function _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdown(input) {
  const title = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(input.title);
  if (title.length === 0 || title.length > 200) {
    return _M0FP37xmatrix8hub__mbt16domain__policies6x__err("article title must be 1 to 200 characters");
  }
  const lines = _M0FP37xmatrix8hub__mbt16domain__policies22x__normalize__newlines(input.markdown);
  const blocks = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies6XBlockE([], 0);
  const entities = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies7XEntityE([], 0);
  const _bind = [];
  const image_ids_map = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const img_pair_len = input.imageMediaKeys.length < input.imageMediaIds.length ? input.imageMediaKeys.length : input.imageMediaIds.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < img_pair_len) {
      const _tmp$2 = input.imageMediaKeys;
      const _tmp$3 = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
      const _tmp$4 = input.imageMediaIds;
      _M0MPB3Map3setGssE(image_ids_map, _tmp$3, i >>> 0 < _tmp$4.length ? _tmp$4[i] : $oob());
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const media_items_map = _M0MPB3Map3MapGsUssEE(new _M0TPB9ArrayViewGUsUssEEE(_bind$2, 0, 0), undefined);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < input.mediaItems.length) {
      const _tmp$3 = input.mediaItems;
      const item = i >>> 0 < _tmp$3.length ? _tmp$3[i] : $oob();
      _M0MPB3Map3setGsUssEE(media_items_map, item.key, { _0: item.mediaId, _1: item.mediaCategory });
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = [];
  const declared_images = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  if (input.hasDeclaredImageKeys) {
    let _tmp$3 = 0;
    while (true) {
      const i = _tmp$3;
      if (i < input.declaredImageKeys.length) {
        const _tmp$4 = input.declaredImageKeys;
        _M0MPB3Map3setGsbE(declared_images, i >>> 0 < _tmp$4.length ? _tmp$4[i] : $oob(), true);
        _tmp$3 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  } else {
    let _tmp$3 = 0;
    while (true) {
      const i = _tmp$3;
      if (i < img_pair_len) {
        const _tmp$4 = input.imageMediaKeys;
        _M0MPB3Map3setGsbE(declared_images, i >>> 0 < _tmp$4.length ? _tmp$4[i] : $oob(), true);
        _tmp$3 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$4 = [];
  const declared_all = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$4, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsbE(declared_images);
  while (true) {
    const _bind$5 = _M0MPB5Iter24nextGsbE(_it);
    if (_bind$5 === undefined) {
      break;
    } else {
      const _Some = _bind$5;
      const _x = _Some;
      const _k = _x._0;
      _M0MPB3Map3setGsbE(declared_all, _k, true);
      continue;
    }
  }
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < input.declaredMediaKeys.length) {
      const _tmp$4 = input.declaredMediaKeys;
      _M0MPB3Map3setGsbE(declared_all, i >>> 0 < _tmp$4.length ? _tmp$4[i] : $oob(), true);
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < input.mediaItems.length) {
      const _tmp$5 = input.mediaItems;
      _M0MPB3Map3setGsbE(declared_all, (i >>> 0 < _tmp$5.length ? _tmp$5[i] : $oob()).key, true);
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const ref_keys = new _M0TPB5ArrayGsE([], 0);
  const _bind$5 = [];
  const ref_schemes = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$5, 0, 0), undefined);
  let markdown_entity_chars = 0;
  const _env = { _0: entities, _1: blocks };
  const _env$2 = { _0: entities, _1: blocks };
  let i = 0;
  while (true) {
    if (i < lines.len) {
      const _bind$6 = i;
      if (_bind$6 < 0 || _bind$6 >= lines.len) {
        $panic();
      }
      const line = lines.buf[_bind$6];
      const trimmed = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(line);
      if (trimmed.length === 0) {
        i = i + 1 | 0;
        continue;
      }
      if (_M0FP37xmatrix8hub__mbt16domain__policies18x__is__fence__open(trimmed)) {
        const start = i;
        i = i + 1 | 0;
        while (true) {
          let _tmp$5;
          if (i < lines.len) {
            const _bind$7 = i;
            if (_bind$7 < 0 || _bind$7 >= lines.len) {
              $panic();
            }
            const _p = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(lines.buf[_bind$7]);
            const _p$2 = "```";
            _tmp$5 = !(_p === _p$2);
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
        if (i >= lines.len) {
          return _M0FP37xmatrix8hub__mbt16domain__policies6x__err("unclosed fenced code block in article markdown");
        }
        const fenced_parts = new _M0TPB5ArrayGsE([], 0);
        let _tmp$5 = start;
        while (true) {
          const k = _tmp$5;
          if (k <= i) {
            if (k < 0 || k >= lines.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(fenced_parts, lines.buf[k]);
            _tmp$5 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const fenced = _M0FP37xmatrix8hub__mbt16domain__policies10join__strs(fenced_parts, "\n");
        markdown_entity_chars = markdown_entity_chars + fenced.length | 0;
        if (markdown_entity_chars > 10000) {
          return _M0FP37xmatrix8hub__mbt16domain__policies6x__err("code blocks and tables exceed X Articles' 10,000-character markdown entity limit");
        }
        const dbuf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "{\"markdown\":";
        dbuf.val = `${dbuf.val}${_p}`;
        _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(dbuf, fenced);
        _M0IPB13StringBuilderPB6Logger11write__char(dbuf, 125);
        _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdownN12push__atomicS3271(_env$2, "markdown", "mutable", dbuf.val, " ");
        i = i + 1 | 0;
        continue;
      }
      const is_latex_fence = trimmed === "$$";
      const single_latex = is_latex_fence ? undefined : _M0FP37xmatrix8hub__mbt16domain__policies23x__match__latex__single(trimmed);
      _L: {
        _L$2: {
          if (is_latex_fence) {
            break _L$2;
          } else {
            if (single_latex === undefined) {
            } else {
              break _L$2;
            }
          }
          break _L;
        }
        let raw_tex;
        if (single_latex === undefined) {
          const start = i + 1 | 0;
          i = i + 1 | 0;
          while (true) {
            let _tmp$5;
            if (i < lines.len) {
              const _bind$7 = i;
              if (_bind$7 < 0 || _bind$7 >= lines.len) {
                $panic();
              }
              const _p = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(lines.buf[_bind$7]);
              const _p$2 = "$$";
              _tmp$5 = !(_p === _p$2);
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
          if (i >= lines.len) {
            return _M0FP37xmatrix8hub__mbt16domain__policies6x__err("unclosed LaTeX block in article markdown");
          }
          const parts = new _M0TPB5ArrayGsE([], 0);
          let _tmp$5 = start;
          while (true) {
            const k = _tmp$5;
            if (k < i) {
              if (k < 0 || k >= lines.len) {
                $panic();
              }
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(parts, lines.buf[k]);
              _tmp$5 = k + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          raw_tex = _M0FP37xmatrix8hub__mbt16domain__policies10join__strs(parts, "\n");
        } else {
          const _Some = single_latex;
          raw_tex = _Some;
        }
        const tex = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(raw_tex);
        if (tex.length === 0) {
          return _M0FP37xmatrix8hub__mbt16domain__policies6x__err("LaTeX block in article markdown must be nonempty");
        }
        _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdownN12push__atomicS3271(_env$2, "latex", "immutable", "{}", tex);
        i = i + 1 | 0;
        continue;
      }
      let _tmp$5;
      if ((i + 1 | 0) < lines.len) {
        let _tmp$6;
        if (_M0FP37xmatrix8hub__mbt16domain__policies17x__is__table__row(line)) {
          const _bind$7 = i + 1 | 0;
          if (_bind$7 < 0 || _bind$7 >= lines.len) {
            $panic();
          }
          _tmp$6 = _M0FP37xmatrix8hub__mbt16domain__policies17x__is__table__sep(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(lines.buf[_bind$7]));
        } else {
          _tmp$6 = false;
        }
        _tmp$5 = _tmp$6;
      } else {
        _tmp$5 = false;
      }
      if (_tmp$5) {
        const start = i;
        i = i + 2 | 0;
        while (true) {
          let _tmp$6;
          if (i < lines.len) {
            let _tmp$7;
            const _bind$7 = i;
            if (_bind$7 < 0 || _bind$7 >= lines.len) {
              $panic();
            }
            if (_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(lines.buf[_bind$7]).length > 0) {
              const _bind$8 = i;
              if (_bind$8 < 0 || _bind$8 >= lines.len) {
                $panic();
              }
              _tmp$7 = _M0FP37xmatrix8hub__mbt16domain__policies17x__is__table__row(lines.buf[_bind$8]);
            } else {
              _tmp$7 = false;
            }
            _tmp$6 = _tmp$7;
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
        const parts = new _M0TPB5ArrayGsE([], 0);
        let _tmp$6 = start;
        while (true) {
          const k = _tmp$6;
          if (k < i) {
            if (k < 0 || k >= lines.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(parts, lines.buf[k]);
            _tmp$6 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const table = _M0FP37xmatrix8hub__mbt16domain__policies10join__strs(parts, "\n");
        markdown_entity_chars = markdown_entity_chars + table.length | 0;
        if (markdown_entity_chars > 10000) {
          return _M0FP37xmatrix8hub__mbt16domain__policies6x__err("code blocks and tables exceed X Articles' 10,000-character markdown entity limit");
        }
        const dbuf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "{\"markdown\":";
        dbuf.val = `${dbuf.val}${_p}`;
        _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(dbuf, table);
        _M0IPB13StringBuilderPB6Logger11write__char(dbuf, 125);
        _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdownN12push__atomicS3271(_env$2, "markdown", "mutable", dbuf.val, " ");
        continue;
      }
      if (_M0FP37xmatrix8hub__mbt16domain__policies20x__is__divider__line(trimmed)) {
        _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdownN12push__atomicS3271(_env$2, "divider", "immutable", "{}", " ");
        i = i + 1 | 0;
        continue;
      }
      const _bind$7 = _M0FP37xmatrix8hub__mbt16domain__policies22x__match__media__embed(trimmed);
      if (_bind$7 === undefined) {
      } else {
        const _Some = _bind$7;
        const _x = _Some;
        const _caption = _x._0;
        const _scheme = _x._1;
        const _media_key = _x._2;
        if (!_M0MPB3Map8containsGsbE(declared_all, _media_key)) {
          if (_scheme === "image") {
            return _M0FP37xmatrix8hub__mbt16domain__policies6x__err(`article references undeclared image:${_media_key}; declare it in images or media`);
          }
          return _M0FP37xmatrix8hub__mbt16domain__policies6x__err(`article references undeclared ${_scheme}:${_media_key}; declare it in media`);
        }
        if (_M0MPB3Map8containsGsbE(declared_images, _media_key) && (_scheme === "video" || _scheme === "gif")) {
          return _M0FP37xmatrix8hub__mbt16domain__policies6x__err(`article references ${_scheme}:${_media_key}, but \"${_media_key}\" is declared in images; declare GIFs and videos in media`);
        }
        const _bind$8 = _M0MPB3Map3getGssE(ref_schemes, _media_key);
        if (_bind$8 === undefined) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(ref_keys, _media_key);
          _M0MPB3Map3setGssE(ref_schemes, _media_key, _scheme);
        } else {
          const _Some$2 = _bind$8;
          const _prev_scheme = _Some$2;
          if (_prev_scheme === "media") {
            _M0MPB3Map3setGssE(ref_schemes, _media_key, _scheme);
          } else {
            let _tmp$6;
            const _p = "media";
            if (!(_scheme === _p)) {
              _tmp$6 = !(_scheme === _prev_scheme);
            } else {
              _tmp$6 = false;
            }
            if (_tmp$6) {
              return _M0FP37xmatrix8hub__mbt16domain__policies6x__err(`article references \"${_media_key}\" as both ${_prev_scheme}: and ${_scheme}:`);
            }
          }
        }
        const _bind$9 = _M0MPB3Map3getGsUssEE(media_items_map, _media_key);
        let resolved;
        if (_bind$9 === undefined) {
          const _bind$10 = _M0MPB3Map3getGssE(image_ids_map, _media_key);
          if (_bind$10 === undefined) {
            resolved = undefined;
          } else {
            const _Some$2 = _bind$10;
            const _id = _Some$2;
            resolved = _id.length > 0 ? { _0: _id, _1: "tweet_image" } : undefined;
          }
        } else {
          const _Some$2 = _bind$9;
          const _pair = _Some$2;
          resolved = _pair;
        }
        const _bind$10 = _M0FP37xmatrix8hub__mbt16domain__policies21x__expected__category(_scheme);
        if (resolved === undefined) {
        } else {
          const _Some$2 = resolved;
          const _x$2 = _Some$2;
          const _resolved_cat = _x$2._1;
          if (_bind$10 === undefined) {
          } else {
            const _Some$3 = _bind$10;
            const _expected_cat = _Some$3;
            if (!(_resolved_cat === _expected_cat)) {
              return _M0FP37xmatrix8hub__mbt16domain__policies6x__err(`article references ${_scheme}:${_media_key}, but \"${_media_key}\" has category ${_resolved_cat} (expected ${_expected_cat})`);
            }
          }
        }
        let media_id;
        let media_cat;
        _L$2: {
          if (resolved === undefined) {
            media_id = "0";
            media_cat = _M0FP37xmatrix8hub__mbt16domain__policies24x__placeholder__category(_scheme);
            break _L$2;
          } else {
            const _Some$2 = resolved;
            const _x$2 = _Some$2;
            const _id = _x$2._0;
            const _cat = _x$2._1;
            media_id = _id;
            media_cat = _cat;
            break _L$2;
          }
        }
        const dbuf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "{\"media_items\":[{\"media_category\":";
        dbuf.val = `${dbuf.val}${_p}`;
        _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(dbuf, media_cat);
        const _p$2 = ",\"media_id\":";
        dbuf.val = `${dbuf.val}${_p$2}`;
        _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(dbuf, media_id);
        const _p$3 = "}]";
        dbuf.val = `${dbuf.val}${_p$3}`;
        if (_caption.length > 0) {
          const _p$4 = ",\"caption\":";
          dbuf.val = `${dbuf.val}${_p$4}`;
          _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(dbuf, _caption);
        }
        _M0IPB13StringBuilderPB6Logger11write__char(dbuf, 125);
        _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdownN12push__atomicS3271(_env$2, "image", "immutable", dbuf.val, " ");
        i = i + 1 | 0;
        continue;
      }
      const _bind$8 = _M0FP37xmatrix8hub__mbt16domain__policies21x__match__post__embed(trimmed);
      if (_bind$8 === undefined) {
      } else {
        const _Some = _bind$8;
        const _post_id = _Some;
        const dbuf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "{\"post_id\":";
        dbuf.val = `${dbuf.val}${_p}`;
        _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(dbuf, _post_id);
        _M0IPB13StringBuilderPB6Logger11write__char(dbuf, 125);
        _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdownN12push__atomicS3271(_env$2, "post", "immutable", dbuf.val, " ");
        i = i + 1 | 0;
        continue;
      }
      if (_M0FP37xmatrix8hub__mbt16domain__policies28x__is__external__image__line(trimmed)) {
        return _M0FP37xmatrix8hub__mbt16domain__policies6x__err("article media must reference declared Channel attachments or receipts as ![caption](image|gif|video|media:<key>), not external URLs");
      }
      const _bind$9 = _M0FP37xmatrix8hub__mbt16domain__policies17x__match__heading(trimmed);
      if (_bind$9 === undefined) {
      } else {
        const _Some = _bind$9;
        const _x = _Some;
        const _level = _x._0;
        const _content = _x._1;
        _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdownN17push__text__blockS3270(_env, _level === 1 ? "header-one" : "header-two", _content);
        i = i + 1 | 0;
        continue;
      }
      const _bind$10 = _M0FP37xmatrix8hub__mbt16domain__policies19x__match__unordered(trimmed);
      if (_bind$10 === undefined) {
      } else {
        const _Some = _bind$10;
        const _content = _Some;
        _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdownN17push__text__blockS3270(_env, "unordered-list-item", _content);
        i = i + 1 | 0;
        continue;
      }
      const _bind$11 = _M0FP37xmatrix8hub__mbt16domain__policies17x__match__ordered(trimmed);
      if (_bind$11 === undefined) {
      } else {
        const _Some = _bind$11;
        const _content = _Some;
        _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdownN17push__text__blockS3270(_env, "ordered-list-item", _content);
        i = i + 1 | 0;
        continue;
      }
      const _bind$12 = _M0FP37xmatrix8hub__mbt16domain__policies15x__match__quote(trimmed);
      if (_bind$12 === undefined) {
      } else {
        const parts = new _M0TPB5ArrayGsE([], 0);
        while (true) {
          if (i < lines.len) {
            const _bind$13 = i;
            if (_bind$13 < 0 || _bind$13 >= lines.len) {
              $panic();
            }
            const _bind$14 = _M0FP37xmatrix8hub__mbt16domain__policies15x__match__quote(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(lines.buf[_bind$13]));
            if (_bind$14 === undefined) {
              break;
            } else {
              const _Some = _bind$14;
              const _qtext = _Some;
              if (_qtext.length > 0) {
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(parts, _qtext);
              }
              i = i + 1 | 0;
            }
            continue;
          } else {
            break;
          }
        }
        if (parts.len > 0) {
          _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdownN17push__text__blockS3270(_env, "blockquote", _M0FP37xmatrix8hub__mbt16domain__policies10join__strs(parts, " "));
        }
        continue;
      }
      const para = new _M0TPB5ArrayGsE([], 0);
      while (true) {
        if (i < lines.len) {
          if (_M0FP37xmatrix8hub__mbt16domain__policies21x__is__block__starter(lines, i)) {
            break;
          }
          const _bind$13 = i;
          if (_bind$13 < 0 || _bind$13 >= lines.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(para, _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(lines.buf[_bind$13]));
          i = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (para.len > 0) {
        _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdownN17push__text__blockS3270(_env, "unstyled", _M0FP37xmatrix8hub__mbt16domain__policies10join__strs(para, " "));
      }
      continue;
    } else {
      break;
    }
  }
  if (blocks.len === 0) {
    return _M0FP37xmatrix8hub__mbt16domain__policies6x__err("article markdown must contain at least one content block");
  }
  const out = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _p = "{\"title\":";
  out.val = `${out.val}${_p}`;
  _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(out, title);
  const _p$2 = ",\"content_state\":{\"blocks\":[";
  out.val = `${out.val}${_p$2}`;
  let _tmp$5 = 0;
  while (true) {
    const b = _tmp$5;
    if (b < blocks.len) {
      if (b > 0) {
        _M0IPB13StringBuilderPB6Logger11write__char(out, 44);
      }
      if (b < 0 || b >= blocks.len) {
        $panic();
      }
      const blk = blocks.buf[b];
      const _p$3 = "{\"text\":";
      out.val = `${out.val}${_p$3}`;
      _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(out, blk.text);
      const _p$4 = ",\"type\":";
      out.val = `${out.val}${_p$4}`;
      _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(out, blk.block_type);
      if (blk.styles.len > 0) {
        const _p$5 = ",\"inline_style_ranges\":[";
        out.val = `${out.val}${_p$5}`;
        let _tmp$6 = 0;
        while (true) {
          const s = _tmp$6;
          if (s < blk.styles.len) {
            if (s > 0) {
              _M0IPB13StringBuilderPB6Logger11write__char(out, 44);
            }
            const _bind$6 = blk.styles;
            if (s < 0 || s >= _bind$6.len) {
              $panic();
            }
            const st = _bind$6.buf[s];
            const _p$6 = "{\"offset\":";
            out.val = `${out.val}${_p$6}`;
            const _p$7 = _M0MPC13int3Int18to__string_2einner(st.offset, 10);
            out.val = `${out.val}${_p$7}`;
            const _p$8 = ",\"length\":";
            out.val = `${out.val}${_p$8}`;
            const _p$9 = _M0MPC13int3Int18to__string_2einner(st.length, 10);
            out.val = `${out.val}${_p$9}`;
            const _p$10 = ",\"style\":";
            out.val = `${out.val}${_p$10}`;
            _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(out, st.style);
            _M0IPB13StringBuilderPB6Logger11write__char(out, 125);
            _tmp$6 = s + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0IPB13StringBuilderPB6Logger11write__char(out, 93);
      }
      if (blk.entities.len > 0) {
        const _p$5 = ",\"entity_ranges\":[";
        out.val = `${out.val}${_p$5}`;
        let _tmp$6 = 0;
        while (true) {
          const e = _tmp$6;
          if (e < blk.entities.len) {
            if (e > 0) {
              _M0IPB13StringBuilderPB6Logger11write__char(out, 44);
            }
            const _bind$6 = blk.entities;
            if (e < 0 || e >= _bind$6.len) {
              $panic();
            }
            const er = _bind$6.buf[e];
            const _p$6 = "{\"offset\":";
            out.val = `${out.val}${_p$6}`;
            const _p$7 = _M0MPC13int3Int18to__string_2einner(er.offset, 10);
            out.val = `${out.val}${_p$7}`;
            const _p$8 = ",\"length\":";
            out.val = `${out.val}${_p$8}`;
            const _p$9 = _M0MPC13int3Int18to__string_2einner(er.length, 10);
            out.val = `${out.val}${_p$9}`;
            const _p$10 = ",\"key\":";
            out.val = `${out.val}${_p$10}`;
            const _p$11 = _M0MPC13int3Int18to__string_2einner(er.key, 10);
            out.val = `${out.val}${_p$11}`;
            _M0IPB13StringBuilderPB6Logger11write__char(out, 125);
            _tmp$6 = e + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0IPB13StringBuilderPB6Logger11write__char(out, 93);
      }
      _M0IPB13StringBuilderPB6Logger11write__char(out, 125);
      _tmp$5 = b + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p$3 = "],\"entities\":[";
  out.val = `${out.val}${_p$3}`;
  let _tmp$6 = 0;
  while (true) {
    const e = _tmp$6;
    if (e < entities.len) {
      if (e > 0) {
        _M0IPB13StringBuilderPB6Logger11write__char(out, 44);
      }
      if (e < 0 || e >= entities.len) {
        $panic();
      }
      const ent = entities.buf[e];
      const _p$4 = "{\"key\":";
      out.val = `${out.val}${_p$4}`;
      _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(out, ent.key);
      const _p$5 = ",\"value\":{\"type\":";
      out.val = `${out.val}${_p$5}`;
      _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(out, ent.entity_type);
      const _p$6 = ",\"mutability\":";
      out.val = `${out.val}${_p$6}`;
      _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(out, ent.mutability);
      const _p$7 = ",\"data\":";
      out.val = `${out.val}${_p$7}`;
      const _p$8 = ent.data_json;
      out.val = `${out.val}${_p$8}`;
      const _p$9 = "}}";
      out.val = `${out.val}${_p$9}`;
      _tmp$6 = e + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p$4 = "]}";
  out.val = `${out.val}${_p$4}`;
  if (input.hasCover) {
    const _p$5 = ",\"cover_media\":{\"media_category\":";
    out.val = `${out.val}${_p$5}`;
    _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(out, input.coverMediaCategory);
    const _p$6 = ",\"media_id\":";
    out.val = `${out.val}${_p$6}`;
    _M0FP37xmatrix8hub__mbt16domain__policies19write__json__string(out, input.coverMediaId);
    _M0IPB13StringBuilderPB6Logger11write__char(out, 125);
  }
  _M0IPB13StringBuilderPB6Logger11write__char(out, 125);
  const schemes_arr = new _M0TPB5ArrayGsE([], 0);
  let _tmp$7 = 0;
  while (true) {
    const k = _tmp$7;
    if (k < ref_keys.len) {
      if (k < 0 || k >= ref_keys.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(schemes_arr, _M0MPC16option6Option10unwrap__orGsE(_M0MPB3Map3getGssE(ref_schemes, ref_keys.buf[k]), "media"));
      _tmp$7 = k + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8hub__mbt16domain__policies24MbtCompileXArticleResult(out.val, _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(ref_keys), _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(schemes_arr), undefined);
}
function _M0FP37xmatrix8hub__mbt16domain__policies13is__hex__char(c) {
  return c >= 48 && c <= 57 || (c >= 97 && c <= 102 || c >= 65 && c <= 70);
}
function _M0FP37xmatrix8hub__mbt16domain__policies15trim__start__js(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, start, len);
}
function _M0FP37xmatrix8hub__mbt16domain__policies13trim__end__js(s) {
  let end = s.length;
  while (true) {
    let _tmp;
    if (end > 0) {
      const _tmp$2 = end - 1 | 0;
      _tmp = _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, 0, end);
}
function _M0FP37xmatrix8hub__mbt16domain__policies26str__last__index__of__char(s, target) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies13str__contains(s, needle) {
  return _M0FP37xmatrix8hub__mbt16domain__policies20str__index__of__from(s, needle, 0) >= 0;
}
function _M0FP37xmatrix8hub__mbt16domain__policies11split__char(s, sep) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let start = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === sep) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, start, i));
        start = i + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, start, len));
  return out;
}
function _M0FP37xmatrix8hub__mbt16domain__policies18utf8__byte__length(s) {
  const len = s.length;
  let bytes = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (c <= 127) {
        bytes = bytes + 1 | 0;
        i = i + 1 | 0;
      } else {
        if (c <= 2047) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies18clip__code__points(s, max_cp) {
  const len = s.length;
  let cp = 0;
  let i = 0;
  let cut = -1;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      let step;
      if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < len)) {
        const _tmp$2 = i + 1 | 0;
        const n = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
        step = n >= 56320 && n <= 57343 ? 2 : 1;
      } else {
        step = 1;
      }
      if (cp === max_cp) {
        cut = i;
      }
      cp = cp + 1 | 0;
      i = i + step | 0;
      continue;
    } else {
      break;
    }
  }
  return cut >= 0 ? { _0: _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, 0, cut), _1: cp - max_cp | 0 } : { _0: s, _1: 0 };
}
function _M0FP37xmatrix8hub__mbt16domain__policies18parse__nonneg__int(s) {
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
      if (!(c >= 48 && c <= 57)) {
        return -1;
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
function _M0FP37xmatrix8hub__mbt16domain__policies20parse__nonneg__int64(s) {
  const len = s.length;
  if (len === 0 || len > 15) {
    return 18446744073709551615n;
  }
  let acc = 0n;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(c >= 48 && c <= 57)) {
        return 18446744073709551615n;
      }
      acc = BigInt.asUintN(64, BigInt.asUintN(64, acc * 10n) + BigInt.asUintN(64, BigInt(c - 48 | 0)));
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return acc;
}
function _M0FP37xmatrix8hub__mbt16domain__policies18is__finite__double(v) {
  return v === v && (v !== 1 / 0 && v !== -1 / 0);
}
function _M0FP37xmatrix8hub__mbt16domain__policies29is__safe__nonneg__int__double(v) {
  return _M0FP37xmatrix8hub__mbt16domain__policies18is__finite__double(v) && (v >= 0 && (v <= 9007199254740991 && _M0MPC16double6Double5floor(v) === v));
}
function _M0FP37xmatrix8hub__mbt16domain__policies16ascii__to__upper(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 97 && c <= 122) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, c - 32 | 0);
      } else {
        const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix8hub__mbt16domain__policies34replace__underscores__with__spaces(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c === 95) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
      } else {
        const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix8hub__mbt16domain__policies15first__line__of(s) {
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c === 10 || c === 13) {
        return _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, 0, i);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return s;
}
function _M0FP37xmatrix8hub__mbt16domain__policies21compare__strings__lex(a, b) {
  const alen = a.length;
  const blen = b.length;
  const limit = alen < blen ? alen : blen;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < limit) {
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
  return alen < blen ? -1 : alen > blen ? 1 : 0;
}
function _M0FP37xmatrix8hub__mbt16domain__policies18sort__strings__lex(items) {
  const n = items.len;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if (i < 0 || i >= items.len) {
        $panic();
      }
      const key = items.buf[i];
      let j = i - 1 | 0;
      while (true) {
        let _tmp$2;
        if (j >= 0) {
          const _bind = j;
          if (_bind < 0 || _bind >= items.len) {
            $panic();
          }
          _tmp$2 = _M0FP37xmatrix8hub__mbt16domain__policies21compare__strings__lex(items.buf[_bind], key) > 0;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          const _bind = j + 1 | 0;
          const _bind$2 = j;
          if (_bind$2 < 0 || _bind$2 >= items.len) {
            $panic();
          }
          const _bind$3 = items.buf[_bind$2];
          if (_bind < 0 || _bind >= items.len) {
            $panic();
          }
          items.buf[_bind] = _bind$3;
          j = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind = j + 1 | 0;
      if (_bind < 0 || _bind >= items.len) {
        $panic();
      }
      items.buf[_bind] = key;
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies17days__from__civil(y, m, d) {
  const yr = BigInt.asUintN(64, BigInt(m <= 2 ? y - 1 | 0 : y));
  let era;
  if (BigInt.asIntN(64, yr) >= BigInt.asIntN(64, 0n)) {
    if (400n === 0n) {
      $panic();
    }
    era = BigInt.asUintN(64, BigInt.asIntN(64, yr) / BigInt.asIntN(64, 400n));
  } else {
    if (400n === 0n) {
      $panic();
    }
    era = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, yr - 399n)) / BigInt.asIntN(64, 400n));
  }
  const yoe = BigInt.asUintN(64, yr - BigInt.asUintN(64, era * 400n));
  const mp = BigInt.asUintN(64, BigInt(m > 2 ? m - 3 | 0 : m + 9 | 0));
  if (5n === 0n) {
    $panic();
  }
  const doy = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asUintN(64, 153n * mp) + 2n)) / BigInt.asIntN(64, 5n)) + BigInt.asUintN(64, BigInt(d - 1 | 0)));
  const _tmp = BigInt.asUintN(64, yoe * 365n);
  if (4n === 0n) {
    $panic();
  }
  const _tmp$2 = BigInt.asUintN(64, _tmp + BigInt.asUintN(64, BigInt.asIntN(64, yoe) / BigInt.asIntN(64, 4n)));
  if (100n === 0n) {
    $panic();
  }
  const doe = BigInt.asUintN(64, BigInt.asUintN(64, _tmp$2 - BigInt.asUintN(64, BigInt.asIntN(64, yoe) / BigInt.asIntN(64, 100n))) + doy);
  return BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, era * 146097n) + doe) - 719468n);
}
function _M0FP37xmatrix8hub__mbt16domain__policies15days__in__month(y, m) {
  if (m === 2) {
    let leap;
    let _tmp;
    if (4 === 0) {
      $panic();
    }
    if ((y % 4 | 0) === 0) {
      if (100 === 0) {
        $panic();
      }
      _tmp = (y % 100 | 0) !== 0;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      leap = true;
    } else {
      if (400 === 0) {
        $panic();
      }
      leap = (y % 400 | 0) === 0;
    }
    return leap ? 29 : 28;
  } else {
    return m === 4 || (m === 6 || (m === 9 || m === 11)) ? 30 : 31;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies25parse__iso__timestamp__ms(raw) {
  const s = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(raw);
  const len = s.length;
  if (len < 10) {
    return 0 / 0;
  }
  if ((4 >>> 0 < s.length ? s.charCodeAt(4) : $oob()) !== 45 || (7 >>> 0 < s.length ? s.charCodeAt(7) : $oob()) !== 45) {
    return 0 / 0;
  }
  const year = _M0FP37xmatrix8hub__mbt16domain__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, 0, 4));
  const month = _M0FP37xmatrix8hub__mbt16domain__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, 5, 7));
  const day = _M0FP37xmatrix8hub__mbt16domain__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, 8, 10));
  if (year < 0 || (month < 1 || (month > 12 || (day < 1 || day > _M0FP37xmatrix8hub__mbt16domain__policies15days__in__month(year, month))))) {
    return 0 / 0;
  }
  if (len === 10) {
    return $f64_convert_i64(BigInt.asIntN(64, BigInt.asUintN(64, _M0FP37xmatrix8hub__mbt16domain__policies17days__from__civil(year, month, day) * 86400000n)));
  }
  const sep = 10 >>> 0 < s.length ? s.charCodeAt(10) : $oob();
  if (sep !== 84 && (sep !== 116 && sep !== 32)) {
    return 0 / 0;
  }
  if (len < 16 || (13 >>> 0 < s.length ? s.charCodeAt(13) : $oob()) !== 58) {
    return 0 / 0;
  }
  const hour = _M0FP37xmatrix8hub__mbt16domain__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, 11, 13));
  const minute = _M0FP37xmatrix8hub__mbt16domain__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, 14, 16));
  if (hour < 0 || (hour > 23 || (minute < 0 || minute > 59))) {
    return 0 / 0;
  }
  let pos = 16;
  let second = 0;
  let ms = 0;
  let _tmp;
  if (pos < len) {
    const _tmp$2 = pos;
    _tmp = (_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) === 58;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    if ((pos + 3 | 0) > len) {
      return 0 / 0;
    }
    second = _M0FP37xmatrix8hub__mbt16domain__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, pos + 1 | 0, pos + 3 | 0));
    if (second < 0 || second > 59) {
      return 0 / 0;
    }
    pos = pos + 3 | 0;
    let _tmp$2;
    if (pos < len) {
      const _tmp$3 = pos;
      _tmp$2 = (_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob()) === 46;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      pos = pos + 1 | 0;
      const frac_start = pos;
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
      const frac_len = pos - frac_start | 0;
      if (frac_len === 0) {
        return 0 / 0;
      }
      const d0 = (frac_start >>> 0 < s.length ? s.charCodeAt(frac_start) : $oob()) - 48 | 0;
      let d1;
      if (frac_len >= 2) {
        const _tmp$3 = frac_start + 1 | 0;
        d1 = (_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob()) - 48 | 0;
      } else {
        d1 = 0;
      }
      let d2;
      if (frac_len >= 3) {
        const _tmp$3 = frac_start + 2 | 0;
        d2 = (_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob()) - 48 | 0;
      } else {
        d2 = 0;
      }
      ms = ((Math.imul(d0, 100) | 0) + (Math.imul(d1, 10) | 0) | 0) + d2 | 0;
    }
  }
  let tz_offset_ms = 0n;
  if (pos < len) {
    const _tmp$2 = pos;
    const tz = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
    if (tz === 90 || tz === 122) {
      if ((pos + 1 | 0) !== len) {
        return 0 / 0;
      }
    } else {
      if (tz === 43 || tz === 45) {
        const sign = tz === 43 ? 1n : 18446744073709551615n;
        let _tmp$3;
        if ((pos + 6 | 0) !== len) {
          _tmp$3 = true;
        } else {
          const _tmp$4 = pos + 3 | 0;
          _tmp$3 = (_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) !== 58;
        }
        if (_tmp$3) {
          return 0 / 0;
        }
        const tz_h = _M0FP37xmatrix8hub__mbt16domain__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, pos + 1 | 0, pos + 3 | 0));
        const tz_m = _M0FP37xmatrix8hub__mbt16domain__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, pos + 4 | 0, pos + 6 | 0));
        if (tz_h < 0 || (tz_h > 23 || (tz_m < 0 || tz_m > 59))) {
          return 0 / 0;
        }
        tz_offset_ms = BigInt.asUintN(64, sign * BigInt.asUintN(64, BigInt.asUintN(64, BigInt((Math.imul(tz_h, 60) | 0) + tz_m | 0)) * 60000n));
      } else {
        return 0 / 0;
      }
    }
  }
  const total_ms = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, _M0FP37xmatrix8hub__mbt16domain__policies17days__from__civil(year, month, day) * 86400000n) + BigInt.asUintN(64, BigInt.asUintN(64, BigInt(hour)) * 3600000n)) + BigInt.asUintN(64, BigInt.asUintN(64, BigInt(minute)) * 60000n)) + BigInt.asUintN(64, BigInt.asUintN(64, BigInt(second)) * 1000n)) + BigInt.asUintN(64, BigInt(ms))) - tz_offset_ms);
  return $f64_convert_i64(BigInt.asIntN(64, total_ms));
}
function _M0FP37xmatrix8hub__mbt16domain__policies25is__pg__operation__family(family) {
  switch (family) {
    case "account-deletion": {
      return true;
    }
    case "admin": {
      return true;
    }
    case "agent": {
      return true;
    }
    case "agent_inbox": {
      return true;
    }
    case "agent-profile": {
      return true;
    }
    case "app": {
      return true;
    }
    case "assistant-memory": {
      return true;
    }
    case "auth": {
      return true;
    }
    case "automation": {
      return true;
    }
    case "billing": {
      return true;
    }
    case "billing-checkout": {
      return true;
    }
    case "block_evaluation_trace": {
      return true;
    }
    case "channel": {
      return true;
    }
    case "channel-catalog": {
      return true;
    }
    case "channel-purge": {
      return true;
    }
    case "content": {
      return true;
    }
    case "cross-space-read": {
      return true;
    }
    case "decision": {
      return true;
    }
    case "document": {
      return true;
    }
    case "governance": {
      return true;
    }
    case "human-profile": {
      return true;
    }
    case "launch": {
      return true;
    }
    case "machine": {
      return true;
    }
    case "machine-control": {
      return true;
    }
    case "machine-lifecycle": {
      return true;
    }
    case "machine-request": {
      return true;
    }
    case "membership": {
      return true;
    }
    case "message": {
      return true;
    }
    case "norn": {
      return true;
    }
    case "page": {
      return true;
    }
    case "postgres": {
      return true;
    }
    case "preference-canary": {
      return true;
    }
    case "projection-recovery": {
      return true;
    }
    case "reborn": {
      return true;
    }
    case "registration": {
      return true;
    }
    case "reply-recovery": {
      return true;
    }
    case "role": {
      return true;
    }
    case "runtime": {
      return true;
    }
    case "scheduler": {
      return true;
    }
    case "secret-broker": {
      return true;
    }
    case "secret-value": {
      return true;
    }
    case "shared-memory": {
      return true;
    }
    case "slack-oauth": {
      return true;
    }
    case "space": {
      return true;
    }
    case "space-invite": {
      return true;
    }
    case "space-secret": {
      return true;
    }
    case "space-join": {
      return true;
    }
    case "space-join-request": {
      return true;
    }
    case "space-placement": {
      return true;
    }
    case "trace-access": {
      return true;
    }
    case "transfer": {
      return true;
    }
    case "user-preference": {
      return true;
    }
    case "wake": {
      return true;
    }
    case "workspace": {
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies24is__agent__launch__stage(stage) {
  switch (stage) {
    case "message_commit_to_interpret": {
      return true;
    }
    case "launch_resolve": {
      return true;
    }
    case "launch_context": {
      return true;
    }
    case "launch_decision": {
      return true;
    }
    case "launch_prepare": {
      return true;
    }
    case "directory_publish": {
      return true;
    }
    case "command_issue": {
      return true;
    }
    case "reverse_wake": {
      return true;
    }
    case "daemon_claim": {
      return true;
    }
    case "daemon_admit": {
      return true;
    }
    case "daemon_spawn": {
      return true;
    }
    case "instance_connect": {
      return true;
    }
    case "first_reply_append": {
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies19is__pg__query__name(s) {
  const len = s.length;
  let _tmp;
  if (len < 1) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (len > 96) {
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
      if (!(c >= 97 && c <= 122) && (!(c >= 48 && c <= 57) && c !== 95)) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies23is__pg__operation__name(s) {
  const len = s.length;
  let _tmp;
  if (len < 1) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (len > 120) {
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
      if (!(c >= 97 && c <= 122) && (!(c >= 48 && c <= 57) && (c !== 95 && (c !== 46 && (c !== 58 && c !== 45))))) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies17is__pg__shard__id(s) {
  const len = s.length;
  if (len < 1 || len > 80) {
    return false;
  }
  const c0 = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (!(c0 >= 97 && c0 <= 122) && !(c0 >= 48 && c0 <= 57)) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(c >= 97 && c <= 122) && (!(c >= 48 && c <= 57) && (c !== 95 && (c !== 46 && (c !== 58 && c !== 45))))) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies16is__pg__sqlstate(s) {
  if (s.length !== 5) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 5) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(c >= 48 && c <= 57) && !(c >= 65 && c <= 90)) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies21pg__safe__error__code(value, evidence_codes) {
  if (value === undefined) {
    return "DATABASE_ERROR";
  } else {
    const _Some = value;
    const _raw = _Some;
    const norm = _M0FP37xmatrix8hub__mbt16domain__policies16ascii__to__upper(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_raw));
    if (norm.length === 0) {
      return "DATABASE_ERROR";
    }
    if (_M0FP37xmatrix8hub__mbt16domain__policies16is__pg__sqlstate(norm)) {
      return norm;
    }
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < evidence_codes.length) {
        if ((i >>> 0 < evidence_codes.length ? evidence_codes[i] : $oob()) === norm) {
          return norm;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return "DATABASE_ERROR";
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies20pg__safe__row__count(v) {
  return _M0FP37xmatrix8hub__mbt16domain__policies29is__safe__nonneg__int__double(v) ? v : 0;
}
function _M0FP37xmatrix8hub__mbt16domain__policies18pg__safe__duration(v) {
  return _M0FP37xmatrix8hub__mbt16domain__policies18is__finite__double(v) && v >= 0 ? v : 0;
}
function _M0FP37xmatrix8hub__mbt16domain__policies23pg__first__dot__segment(s) {
  const dot = _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(s, 46, 0);
  return dot < 0 ? s : _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, 0, dot);
}
function _M0FP37xmatrix8hub__mbt16domain__policies20pg__operation__stage(value) {
  if (value === "postgres.readiness") {
    return "postgres.readiness";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "channel-catalog.page") || _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "channel-catalog.attention")) {
    return "postgres.catalog";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "channel-catalog.resolve")) {
    return "postgres.resolve";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "message.history")) {
    return "postgres.history";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "channel.direct-find")) {
    return "postgres.direct";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "message.")) {
    return "postgres.message";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "agent-profile.launch.") || (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "runtime.summon") || (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "runtime.agent-launch") || _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "launch.")))) {
    return "postgres.launch";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "runtime.instance_connect")) {
    return "postgres.instance-connect";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "runtime.machine-lifecycle")) {
    return "postgres.machine-lifecycle";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "runtime.")) {
    return "postgres.runtime";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "machine.") || _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(value, "machine-control.")) {
    return "postgres.machine";
  }
  const family = _M0FP37xmatrix8hub__mbt16domain__policies23pg__first__dot__segment(value);
  return _M0FP37xmatrix8hub__mbt16domain__policies25is__pg__operation__family(family) ? `postgres.${family}` : "other";
}
function _M0FP37xmatrix8hub__mbt16domain__policies16pg__query__stage(raw_op, op, qname) {
  if (op === "postgres.readiness" && qname === "postgres_health_v1") {
    return "postgres_health_v1";
  }
  switch (qname) {
    case "database_phase_pool_checkout_v1": {
      return "phase.pool_checkout";
    }
    case "database_phase_begin_v1": {
      return "phase.begin";
    }
    case "database_phase_configure_v1": {
      return "phase.configure";
    }
    case "database_phase_commit_v1": {
      return "phase.commit";
    }
    case "database_phase_rollback_v1": {
      return "phase.rollback";
    }
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(raw_op, "agent-profile.launch.")) {
    return "launch_resolve";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(raw_op, "runtime.summon")) {
    if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "runtime_summon_v2_profiles_exact_") || _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "runtime_summon_v2_workspaces_exact_")) {
      return "launch_resolve";
    }
    return "launch_prepare";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(raw_op, "launch.directory-publish") || _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(raw_op, "launch.directory_publish.")) {
    return "directory_publish";
  }
  if (raw_op === "machine-control.issue" || raw_op === "machine-control.issue_batch") {
    return "command_issue";
  }
  if (raw_op === "machine-control.claim") {
    return "daemon_claim";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(raw_op, "runtime.machine-lifecycle.machine_spawn_result")) {
    return "daemon_spawn";
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(raw_op, "runtime.instance_connect")) {
    return "instance_connect";
  }
  if (op === "postgres.catalog" && _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "channel_catalog_")) {
    return "catalog.sql";
  }
  if (op === "postgres.resolve" && _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "channel_catalog_")) {
    return "resolve.sql";
  }
  if (op === "postgres.history" && _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "message_")) {
    return "history.sql";
  }
  if (op === "postgres.message" && _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "message_")) {
    return "message.sql";
  }
  if (op === "postgres.direct" && _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "channel_direct_")) {
    return "direct.sql";
  }
  if (op === "postgres.launch" && (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "runtime_summon_") || (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "runtime_agent_launch_") || _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "agent_launch_")))) {
    return "launch.sql";
  }
  if (op === "postgres.instance-connect" && _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "runtime_instance_connect_")) {
    return "instance_connect.sql";
  }
  if (op === "postgres.machine-lifecycle" && _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "machine_lifecycle_")) {
    return "machine_lifecycle.sql";
  }
  if (op === "postgres.runtime" && _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "runtime_")) {
    return "runtime.sql";
  }
  if (op === "postgres.machine" && _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(qname, "machine_")) {
    return "machine.sql";
  }
  return op === "other" ? "other" : "sql";
}
function _M0FP37xmatrix8hub__mbt16domain__policies19pg__operation__name(value) {
  return _M0FP37xmatrix8hub__mbt16domain__policies23is__pg__operation__name(value) && _M0FP37xmatrix8hub__mbt16domain__policies25is__pg__operation__family(_M0FP37xmatrix8hub__mbt16domain__policies23pg__first__dot__segment(value)) ? value : "other";
}
function _M0FP37xmatrix8hub__mbt16domain__policies9pg__shard(value) {
  if (value === undefined) {
    return "other";
  } else {
    const _Some = value;
    const _v = _Some;
    return _M0FP37xmatrix8hub__mbt16domain__policies17is__pg__shard__id(_v) ? _v : "other";
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies11pg__version(raw) {
  const t = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(raw);
  return t.length === 0 ? "unknown" : _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(t, 0, 40);
}
function _M0FP37xmatrix8hub__mbt16domain__policies22postgres__sample__rate(raw, fallback) {
  if (raw === undefined) {
    return fallback;
  } else {
    const _Some = raw;
    const _s = _Some;
    const t = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_s);
    const parsed = _M0FP37xmatrix8hub__mbt16domain__policies18parse__nonneg__int(t);
    return parsed >= 1 && parsed <= 10000 ? parsed : fallback;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies13pg__retention(rate, outcome, slow, sampled) {
  const _p = "ok";
  if (!(outcome === _p)) {
    return _M0FP37xmatrix8hub__mbt16domain__policies13pg__retentionN6constrS3613;
  }
  if (slow) {
    return _M0FP37xmatrix8hub__mbt16domain__policies13pg__retentionN6constrS3615;
  }
  if (rate === 1) {
    return _M0FP37xmatrix8hub__mbt16domain__policies13pg__retentionN6constrS3617;
  }
  return sampled ? { _0: "sampled", _1: rate + 0 } : undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies29build__postgres__query__point(input) {
  const operation = _M0FP37xmatrix8hub__mbt16domain__policies20pg__operation__stage(input.operation);
  const stage = _M0FP37xmatrix8hub__mbt16domain__policies16pg__query__stage(input.operation, operation, input.queryName);
  const outcome = input.outcome === "ok" || (input.outcome === "error" || input.outcome === "row_limit") ? input.outcome : "error";
  const rate = _M0FP37xmatrix8hub__mbt16domain__policies22postgres__sample__rate(input.sampleRateRaw, 10);
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies13pg__retention(rate, outcome, input.slow, input.sampled);
  let _bind$2;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    _bind$2 = _Some;
  }
  const _reason = _bind$2._0;
  const _weight = _bind$2._1;
  const _bind$3 = input.errorCode;
  let err_code;
  if (_bind$3 === undefined) {
    err_code = "none";
  } else {
    const _Some = _bind$3;
    const _ec = _Some;
    err_code = _ec.length > 0 ? _M0FP37xmatrix8hub__mbt16domain__policies21pg__safe__error__code(_ec, input.evidenceCodes) : "none";
  }
  const blobs = new _M0TPB5ArrayGsE(["query", operation, stage, _M0FP37xmatrix8hub__mbt16domain__policies9pg__shard(input.shardId), outcome, err_code, _M0FP37xmatrix8hub__mbt16domain__policies11pg__version(input.version), "cache_disabled", _M0FP37xmatrix8hub__mbt16domain__policies19is__pg__query__name(input.queryName) ? input.queryName : "other", _reason, _M0FP37xmatrix8hub__mbt16domain__policies19pg__operation__name(input.operation)], 11);
  const doubles = new _M0TPB5ArrayGdE([_M0FP37xmatrix8hub__mbt16domain__policies18pg__safe__duration(input.durationMs), _M0FP37xmatrix8hub__mbt16domain__policies20pg__safe__row__count(input.rowCount), input.slow ? 1 : 0, _weight, _M0FP37xmatrix8hub__mbt16domain__policies20pg__safe__row__count(input.resultBytes)], 5);
  if (input.hasConnectivity) {
    const cstate = input.connState === "open" || input.connState === "half_open" ? input.connState : "other";
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(blobs, cstate);
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(blobs, _M0FP37xmatrix8hub__mbt16domain__policies21pg__safe__error__code(input.connFailureCode, input.evidenceCodes));
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(blobs, _M0FP37xmatrix8hub__mbt16domain__policies19pg__operation__name(input.connFailureOperation));
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(blobs, _M0FP37xmatrix8hub__mbt16domain__policies19is__pg__query__name(input.connFailureQuery) ? input.connFailureQuery : "other");
    _M0MPC15array5Array4pushGdE(doubles, _M0FP37xmatrix8hub__mbt16domain__policies18pg__safe__duration(input.connRetryAfterMs));
    _M0MPC15array5Array4pushGdE(doubles, _M0FP37xmatrix8hub__mbt16domain__policies18pg__safe__duration(input.connFailureAgeMs));
    _M0MPC15array5Array4pushGdE(doubles, _M0FP37xmatrix8hub__mbt16domain__policies20pg__safe__row__count(input.connFailureCount));
  }
  return new _M0TP37xmatrix8hub__mbt16domain__policies29MbtPostgresObservabilityPoint(_M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(blobs), _M0MPC15array10FixedArray11from__arrayGdE(new _M0TPB9ArrayViewGdE(doubles.buf, 0, doubles.len)));
}
function _M0FP37xmatrix8hub__mbt16domain__policies31build__postgres__session__point(input) {
  const wall_ms = _M0FP37xmatrix8hub__mbt16domain__policies18pg__safe__duration(input.wallMs);
  const slow = wall_ms >= 500;
  const outcome = input.outcome === "ok" || input.outcome === "rollback" ? input.outcome : "error";
  const _bind = input.nestedIn;
  let has_nested;
  if (_bind === undefined) {
    has_nested = false;
  } else {
    const _Some = _bind;
    const _n = _Some;
    has_nested = _n.length > 0;
  }
  let _bind$2;
  if (has_nested) {
    _bind$2 = _M0FP37xmatrix8hub__mbt16domain__policies31build__postgres__session__pointN5tupleS3639;
  } else {
    const rate = _M0FP37xmatrix8hub__mbt16domain__policies22postgres__sample__rate(input.sampleRateRaw, 1);
    const ret_outcome = outcome === "error" ? "error" : "ok";
    const _bind$3 = _M0FP37xmatrix8hub__mbt16domain__policies13pg__retention(rate, ret_outcome, slow, input.sampled);
    if (_bind$3 === undefined) {
      return undefined;
    } else {
      const _Some = _bind$3;
      _bind$2 = _Some;
    }
  }
  const _reason = _bind$2._0;
  const _weight = _bind$2._1;
  const _bind$3 = input.errorCode;
  let err_code;
  if (_bind$3 === undefined) {
    err_code = "none";
  } else {
    const _Some = _bind$3;
    const _ec = _Some;
    err_code = _ec.length > 0 ? _M0FP37xmatrix8hub__mbt16domain__policies21pg__safe__error__code(_ec, input.evidenceCodes) : "none";
  }
  const _bind$4 = input.nestedIn;
  let nested_blob;
  if (_bind$4 === undefined) {
    nested_blob = "none";
  } else {
    const _Some = _bind$4;
    const _n = _Some;
    nested_blob = _n.length > 0 ? _M0FP37xmatrix8hub__mbt16domain__policies19pg__operation__name(_n) : "none";
  }
  const blobs = new _M0TPB5ArrayGsE(["session", _M0FP37xmatrix8hub__mbt16domain__policies20pg__operation__stage(input.operation), "session", _M0FP37xmatrix8hub__mbt16domain__policies9pg__shard(input.shardId), outcome, err_code, _M0FP37xmatrix8hub__mbt16domain__policies11pg__version(input.version), "cache_disabled", "none", _reason, _M0FP37xmatrix8hub__mbt16domain__policies19pg__operation__name(input.operation), nested_blob], 12);
  const doubles = new _M0TPB5ArrayGdE([wall_ms, _M0FP37xmatrix8hub__mbt16domain__policies20pg__safe__row__count(input.rows), slow ? 1 : 0, _weight], 4);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < input.segments.length) {
      const _tmp$2 = input.segments;
      const val = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
      if (i >= 8 && i <= 11) {
        _M0MPC15array5Array4pushGdE(doubles, _M0FP37xmatrix8hub__mbt16domain__policies20pg__safe__row__count(val));
      } else {
        _M0MPC15array5Array4pushGdE(doubles, _M0FP37xmatrix8hub__mbt16domain__policies18pg__safe__duration(val));
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8hub__mbt16domain__policies29MbtPostgresObservabilityPoint(_M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(blobs), _M0MPC15array10FixedArray11from__arrayGdE(new _M0TPB9ArrayViewGdE(doubles.buf, 0, doubles.len)));
}
function _M0FP37xmatrix8hub__mbt16domain__policies33build__postgres__readiness__point(shardId, outcome, durationMs, errorCode, version, evidenceCodes) {
  let err_code;
  if (errorCode === undefined) {
    err_code = "none";
  } else {
    const _Some = errorCode;
    const _ec = _Some;
    err_code = _ec.length > 0 ? _M0FP37xmatrix8hub__mbt16domain__policies21pg__safe__error__code(_ec, evidenceCodes) : "none";
  }
  return new _M0TP37xmatrix8hub__mbt16domain__policies29MbtPostgresObservabilityPoint(["readiness", "postgres.readiness", "none", _M0FP37xmatrix8hub__mbt16domain__policies17is__pg__shard__id(shardId) ? shardId : "other", outcome, err_code, _M0FP37xmatrix8hub__mbt16domain__policies11pg__version(version), "cache_disabled", "none", "all", "none"], [_M0FP37xmatrix8hub__mbt16domain__policies18pg__safe__duration(durationMs), 0, 0, 1]);
}
function _M0FP37xmatrix8hub__mbt16domain__policies34build__agent__launch__stage__point(stage, outcome, durationMs, shardId, errorCode, version, evidenceCodes) {
  if (!_M0FP37xmatrix8hub__mbt16domain__policies24is__agent__launch__stage(stage)) {
    return undefined;
  }
  let err_code;
  if (errorCode === undefined) {
    err_code = "none";
  } else {
    const _Some = errorCode;
    const _ec = _Some;
    err_code = _ec.length > 0 ? _M0FP37xmatrix8hub__mbt16domain__policies21pg__safe__error__code(_ec, evidenceCodes) : "none";
  }
  return new _M0TP37xmatrix8hub__mbt16domain__policies29MbtPostgresObservabilityPoint(["agent_launch_stage", "postgres.launch", stage, _M0FP37xmatrix8hub__mbt16domain__policies9pg__shard(shardId), outcome, err_code, _M0FP37xmatrix8hub__mbt16domain__policies11pg__version(version), "cache_disabled", "none", "all", "none"], [_M0FP37xmatrix8hub__mbt16domain__policies18pg__safe__duration(durationMs), 0, 0, 1]);
}
function _M0FP37xmatrix8hub__mbt16domain__policies40is__memory__organizer__excluded__channel(createdBy, spaceDreamScope) {
  if (createdBy === undefined) {
  } else {
    const _Some = createdBy;
    const _c = _Some;
    if (_c === "space-dream" || _c === "page-import") {
      return true;
    }
  }
  if (spaceDreamScope === undefined) {
    return false;
  } else {
    const _Some = spaceDreamScope;
    const _s = _Some;
    return _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_s).length > 0;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies22strip__non__hex__lower(s) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const lower = _M0MPC16string6String9to__lower(s);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < lower.length) {
      const c = i >>> 0 < lower.length ? lower.charCodeAt(i) : $oob();
      if (c >= 48 && c <= 57 || c >= 97 && c <= 102) {
        const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(lower, i, i + 1 | 0);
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
function _M0FP37xmatrix8hub__mbt16domain__policies14strip__hyphens(s) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < s.length) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) !== 45) {
        const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix8hub__mbt16domain__policies25trunc__nonneg__int64__str(v) {
  if (!_M0FP37xmatrix8hub__mbt16domain__policies18is__finite__double(v) || v <= 0) {
    return "0";
  }
  return _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_M0MPC16double6Double5floor(v)), 10);
}
function _M0FP37xmatrix8hub__mbt16domain__policies37build__memory__organizer__request__id(channelId, spaceId, throughSequence, throughContentRevision, targetPageId, nonce, fallbackUuid, retry) {
  const seq = _M0FP37xmatrix8hub__mbt16domain__policies25trunc__nonneg__int64__str(throughSequence);
  const rev = _M0FP37xmatrix8hub__mbt16domain__policies25trunc__nonneg__int64__str(throughContentRevision);
  const suffix = retry ? ":retry" : "";
  if (targetPageId === undefined) {
  } else {
    const _Some = targetPageId;
    const _pid = _Some;
    if (_pid.length > 0) {
      let base_nonce;
      if (nonce === undefined) {
        base_nonce = fallbackUuid;
      } else {
        const _Some$2 = nonce;
        base_nonce = _Some$2;
      }
      const raw_hex = _M0FP37xmatrix8hub__mbt16domain__policies22strip__non__hex__lower(base_nonce);
      const clean_nonce = raw_hex.length >= 8 ? _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw_hex, 0, 12) : _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(_M0FP37xmatrix8hub__mbt16domain__policies14strip__hyphens(fallbackUuid), 0, 12);
      return `memory-organizer:${channelId}:${spaceId}:${seq}:r${rev}:p:${_pid}:${clean_nonce}${suffix}`;
    }
  }
  let n;
  if (nonce === undefined) {
    n = fallbackUuid;
  } else {
    const _Some = nonce;
    n = _Some;
  }
  return `memory-organizer:${channelId}:${spaceId}:${seq}:r${rev}:${n}${suffix}`;
}
function _M0FP37xmatrix8hub__mbt16domain__policies20is__valid__mo__nonce(s) {
  const len = s.length;
  if (len < 8 || len > 36) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(c >= 48 && c <= 57) && (!(c >= 97 && c <= 102) && c !== 45)) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies21is__valid__mo__digits(s) {
  const len = s.length;
  if (len < 1 || len > 12) {
    return false;
  }
  let _tmp = 0;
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
function _M0FP37xmatrix8hub__mbt16domain__policies26memory__organizer__request(requestId) {
  if (!_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(requestId, "memory-organizer:")) {
    return undefined;
  }
  const parts = _M0FP37xmatrix8hub__mbt16domain__policies11split__char(requestId, 58);
  let count = parts.len;
  let retried = false;
  let _tmp;
  if (count > 0) {
    const _bind = count - 1 | 0;
    if (_bind < 0 || _bind >= parts.len) {
      $panic();
    }
    _tmp = parts.buf[_bind] === "retry";
  } else {
    _tmp = false;
  }
  if (_tmp) {
    retried = true;
    count = count - 1 | 0;
  }
  if (count !== 6 && count !== 8) {
    return undefined;
  }
  if (1 >= parts.len) {
    $panic();
  }
  const channel_id = parts.buf[1];
  if (2 >= parts.len) {
    $panic();
  }
  const space_id = parts.buf[2];
  if (3 >= parts.len) {
    $panic();
  }
  const seq_str = parts.buf[3];
  if (4 >= parts.len) {
    $panic();
  }
  const rev_raw = parts.buf[4];
  if (channel_id.length < 1 || (channel_id.length > 100 || (space_id.length < 1 || (space_id.length > 100 || (!_M0FP37xmatrix8hub__mbt16domain__policies21is__valid__mo__digits(seq_str) || !_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(rev_raw, "r")))))) {
    return undefined;
  }
  const rev_str = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(rev_raw, 1, rev_raw.length);
  if (!_M0FP37xmatrix8hub__mbt16domain__policies21is__valid__mo__digits(rev_str)) {
    return undefined;
  }
  const seq_val = $f64_convert_i64(BigInt.asIntN(64, _M0FP37xmatrix8hub__mbt16domain__policies20parse__nonneg__int64(seq_str)));
  const rev_val = $f64_convert_i64(BigInt.asIntN(64, _M0FP37xmatrix8hub__mbt16domain__policies20parse__nonneg__int64(rev_str)));
  if (count === 8) {
    if (5 >= parts.len) {
      $panic();
    }
    const _p = parts.buf[5];
    const _p$2 = "p";
    if (!(_p === _p$2)) {
      return undefined;
    }
    if (6 >= parts.len) {
      $panic();
    }
    const target_page_id = parts.buf[6];
    if (7 >= parts.len) {
      $panic();
    }
    const nonce = parts.buf[7];
    if (target_page_id.length < 1 || (target_page_id.length > 64 || !_M0FP37xmatrix8hub__mbt16domain__policies20is__valid__mo__nonce(nonce))) {
      return undefined;
    }
    return new _M0TP37xmatrix8hub__mbt16domain__policies31MbtParsedMemoryOrganizerRequest(channel_id, space_id, seq_val, rev_val, "reconcile", target_page_id, nonce, retried);
  }
  if (5 >= parts.len) {
    $panic();
  }
  const nonce = parts.buf[5];
  if (!_M0FP37xmatrix8hub__mbt16domain__policies20is__valid__mo__nonce(nonce)) {
    return undefined;
  }
  return new _M0TP37xmatrix8hub__mbt16domain__policies31MbtParsedMemoryOrganizerRequest(channel_id, space_id, seq_val, rev_val, "triage", undefined, nonce, retried);
}
function _M0FP37xmatrix8hub__mbt16domain__policies29extract__json__object__string(raw) {
  const trimmed = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(raw);
  let candidate;
  if (trimmed.length >= 6 && (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(trimmed, "```") && _M0FP37xmatrix8hub__mbt16domain__policies15str__ends__with(trimmed, "```"))) {
    const after_fence = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(trimmed, 3, trimmed.length - 3 | 0);
    candidate = after_fence.length >= 4 && _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(after_fence, 0, 4)) === "json" ? _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(after_fence, 4, after_fence.length)) : _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(after_fence);
  } else {
    candidate = trimmed;
  }
  const start = _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(candidate, 123, 0);
  const end = _M0FP37xmatrix8hub__mbt16domain__policies26str__last__index__of__char(candidate, 125);
  if (start < 0 || end <= start) {
    return undefined;
  }
  const slice = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(candidate, start, end + 1 | 0);
  let _try_err;
  _L: {
    const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(slice, 0, slice.length), 128, false, false);
    let _bind$2;
    if (_bind.$tag === 1) {
      const _ok = _bind;
      _bind$2 = _ok._0;
    } else {
      const _err = _bind;
      _try_err = _err._0;
      break _L;
    }
    if (_bind$2.$tag === 6) {
      return slice;
    } else {
      return undefined;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies28mo__non__empty__json__string(j, max_len) {
  _L: {
    if (j === undefined) {
      break _L;
    } else {
      const _Some = j;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        const t = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_s);
        return t.length === 0 || t.length > max_len ? undefined : t;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies20mo__clean__page__ref(j) {
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies28mo__non__empty__json__string(j, 140);
  let raw;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    raw = _Some;
  }
  const cleaned = raw.length >= 5 && _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, 0, 5)) === "page:" ? _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, 5, raw.length)) : raw;
  const lower = _M0MPC16string6String9to__lower(cleaned);
  return cleaned.length === 0 || (lower === "root" || (lower === "null" || cleaned.length > 128)) ? undefined : cleaned;
}
function _M0FP37xmatrix8hub__mbt16domain__policies27parse__json__obj__or__empty(raw) {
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
    if (_bind$2.$tag === 6) {
      const _Object = _bind$2;
      return _Object._0;
    } else {
      const _bind$3 = [];
      return _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
    }
  }
  const _bind = [];
  return _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
}
function _M0FP37xmatrix8hub__mbt16domain__policies34prepare__memory__organizer__answer(raw) {
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies29extract__json__object__string(raw);
  let slice;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    slice = _Some;
  }
  const obj = _M0FP37xmatrix8hub__mbt16domain__policies27parse__json__obj__or__empty(slice);
  let raw_action;
  _L: {
    _L$2: {
      const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "action");
      if (_bind$2 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          raw_action = _String._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return undefined;
  }
  const action = raw_action === "update_section" ? "update_page" : raw_action;
  let _tmp;
  const _p = "skip";
  if (!(action === _p)) {
    let _tmp$2;
    const _p$2 = "update_page";
    if (!(action === _p$2)) {
      const _p$3 = "create_page";
      _tmp$2 = !(action === _p$3);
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
  const page_id = _M0FP37xmatrix8hub__mbt16domain__policies20mo__clean__page__ref(_M0MPB3Map3getGsRPC14json4JsonE(obj, "pageId"));
  const title = _M0FP37xmatrix8hub__mbt16domain__policies28mo__non__empty__json__string(_M0MPB3Map3getGsRPC14json4JsonE(obj, "title"), 160);
  const body = _M0FP37xmatrix8hub__mbt16domain__policies28mo__non__empty__json__string(_M0MPB3Map3getGsRPC14json4JsonE(obj, "body"), 32000);
  const summary = _M0FP37xmatrix8hub__mbt16domain__policies28mo__non__empty__json__string(_M0MPB3Map3getGsRPC14json4JsonE(obj, "summary"), 240);
  const reason = _M0FP37xmatrix8hub__mbt16domain__policies28mo__non__empty__json__string(_M0MPB3Map3getGsRPC14json4JsonE(obj, "reason"), 240);
  const parent_page_id = _M0FP37xmatrix8hub__mbt16domain__policies20mo__clean__page__ref(_M0MPB3Map3getGsRPC14json4JsonE(obj, "parentPageId"));
  return new _M0TP37xmatrix8hub__mbt16domain__policies23MbtPreparedTriageAnswer(action, page_id, title, body, summary, reason, parent_page_id, !(page_id === undefined), !(title === undefined), !(body === undefined));
}
function _M0FP37xmatrix8hub__mbt16domain__policies15json__bool__val(obj, key) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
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
function _M0FP37xmatrix8hub__mbt16domain__policies45prepare__memory__organizer__reconcile__answerN12push__updateS3801(_env, item) {
  const updates = _env._1;
  const seen = _env._0;
  if (updates.len >= 8) {
    return undefined;
  }
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies28mo__non__empty__json__string(_M0MPB3Map3getGsRPC14json4JsonE(item, "sectionId"), 128);
  let section_id;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    section_id = _Some;
  }
  const dedup_key = _M0MPC16string6String9to__lower(section_id);
  let _tmp;
  const _p = "new";
  if (!(dedup_key === _p)) {
    _tmp = _M0MPB3Map8containsGsbE(seen, dedup_key);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return undefined;
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies15json__bool__val(item, "remove")) {
    if (dedup_key === "new") {
      return undefined;
    }
    _M0MPB3Map3setGsbE(seen, dedup_key, true);
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(updates, new _M0TP37xmatrix8hub__mbt16domain__policies22MbtMemorySectionUpdate(section_id, true, ""));
    return undefined;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt16domain__policies28mo__non__empty__json__string(_M0MPB3Map3getGsRPC14json4JsonE(item, "body"), 24000);
  let body;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    body = _Some;
  }
  const _p$2 = "new";
  if (!(dedup_key === _p$2)) {
    _M0MPB3Map3setGsbE(seen, dedup_key, true);
  }
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(updates, new _M0TP37xmatrix8hub__mbt16domain__policies22MbtMemorySectionUpdate(section_id, false, body));
}
function _M0FP37xmatrix8hub__mbt16domain__policies45prepare__memory__organizer__reconcile__answer(raw) {
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies29extract__json__object__string(raw);
  let slice;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    slice = _Some;
  }
  const obj = _M0FP37xmatrix8hub__mbt16domain__policies27parse__json__obj__or__empty(slice);
  let raw_action;
  _L: {
    _L$2: {
      const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "action");
      if (_bind$2 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          raw_action = _String._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return undefined;
  }
  let _tmp;
  const _p = "skip";
  if (!(raw_action === _p)) {
    let _tmp$2;
    const _p$2 = "apply_sections";
    if (!(raw_action === _p$2)) {
      const _p$3 = "update_section";
      _tmp$2 = !(raw_action === _p$3);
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
  const reason = _M0FP37xmatrix8hub__mbt16domain__policies28mo__non__empty__json__string(_M0MPB3Map3getGsRPC14json4JsonE(obj, "reason"), 240);
  const summary = _M0FP37xmatrix8hub__mbt16domain__policies28mo__non__empty__json__string(_M0MPB3Map3getGsRPC14json4JsonE(obj, "summary"), 240);
  const updates = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies22MbtMemorySectionUpdateE([], 0);
  const _bind$2 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const _env = { _0: seen, _1: updates };
  if (raw_action === "apply_sections") {
    const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "updates");
    if (_bind$3 === undefined) {
    } else {
      const _Some = _bind$3;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _arr = _Array._0;
        let _tmp$2 = 0;
        while (true) {
          const i = _tmp$2;
          if (i < _arr.len) {
            if (i < 0 || i >= _arr.len) {
              $panic();
            }
            const _bind$4 = _arr.buf[i];
            if (_bind$4.$tag === 6) {
              const _Object = _bind$4;
              const _m = _Object._0;
              _M0FP37xmatrix8hub__mbt16domain__policies45prepare__memory__organizer__reconcile__answerN12push__updateS3801(_env, _m);
            }
            _tmp$2 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
    }
  } else {
    if (raw_action === "update_section") {
      _M0FP37xmatrix8hub__mbt16domain__policies45prepare__memory__organizer__reconcile__answerN12push__updateS3801(_env, obj);
    }
  }
  const has_updates = updates.len > 0;
  return new _M0TP37xmatrix8hub__mbt16domain__policies26MbtPreparedReconcileAnswer(raw_action === "skip" ? "skip" : "apply_sections", _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt16domain__policies22MbtMemorySectionUpdateE(updates.buf, 0, updates.len)), has_updates, has_updates, reason, summary);
}
function _M0FP37xmatrix8hub__mbt16domain__policies26is__mo__title__strip__char(c) {
  return _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(c) || (c === 45 || (c === 95 || (c === 8212 || (c === 8211 || (c === 58 || (c === 65306 || (c === 124 || (c === 65372 || (c === 47 || (c === 65295 || (c === 40 || (c === 41 || (c === 65288 || (c === 65289 || (c === 12304 || (c === 12305 || (c === 91 || (c === 93 || (c === 12300 || (c === 12301 || (c === 12302 || (c === 12303 || (c === 46 || (c === 44 || (c === 65292 || (c === 12290 || (c === 33 || (c === 63 || (c === 65281 || (c === 65311 || c === 35))))))))))))))))))))))))))))));
}
function _M0FP37xmatrix8hub__mbt16domain__policies35normalize__memory__organizer__title(title) {
  const lower = _M0MPC16string6String9to__lower(title);
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = lower.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < lower.length ? lower.charCodeAt(_tmp) : $oob();
      if (!_M0FP37xmatrix8hub__mbt16domain__policies26is__mo__title__strip__char(c)) {
        if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < len)) {
          const _tmp$2 = i + 1 | 0;
          const next = _tmp$2 >>> 0 < lower.length ? lower.charCodeAt(_tmp$2) : $oob();
          if (next >= 56320 && next <= 57343) {
            const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(lower, i, i + 2 | 0);
            buf.val = `${buf.val}${_p}`;
            i = i + 2 | 0;
            continue;
          }
        }
        const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(lower, i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(buf.val);
}
function _M0FP37xmatrix8hub__mbt16domain__policies27split__code__point__strings(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < len)) {
        const _tmp$2 = i + 1 | 0;
        const next = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
        if (next >= 56320 && next <= 57343) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, i, i + 2 | 0));
          i = i + 2 | 0;
          continue;
        }
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, i, i + 1 | 0));
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt16domain__policies25title__bigram__similarity(a, b) {
  if (a.length === 0 || b.length === 0) {
    return 0;
  }
  if (a === b) {
    return 1;
  }
  const ca = _M0FP37xmatrix8hub__mbt16domain__policies27split__code__point__strings(a);
  const cb = _M0FP37xmatrix8hub__mbt16domain__policies27split__code__point__strings(b);
  if (ca.len < 2 || cb.len < 2) {
    return 0;
  }
  const _bind = [];
  const set_a = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const set_b = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  let size_a = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < (ca.len - 1 | 0)) {
      if (i < 0 || i >= ca.len) {
        $panic();
      }
      const _tmp$2 = ca.buf[i];
      const _bind$3 = i + 1 | 0;
      if (_bind$3 < 0 || _bind$3 >= ca.len) {
        $panic();
      }
      const g = `${_tmp$2}${ca.buf[_bind$3]}`;
      if (!_M0MPB3Map8containsGsbE(set_a, g)) {
        _M0MPB3Map3setGsbE(set_a, g, true);
        size_a = size_a + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let size_b = 0;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < (cb.len - 1 | 0)) {
      if (i < 0 || i >= cb.len) {
        $panic();
      }
      const _tmp$3 = cb.buf[i];
      const _bind$3 = i + 1 | 0;
      if (_bind$3 < 0 || _bind$3 >= cb.len) {
        $panic();
      }
      const g = `${_tmp$3}${cb.buf[_bind$3]}`;
      if (!_M0MPB3Map8containsGsbE(set_b, g)) {
        _M0MPB3Map3setGsbE(set_b, g, true);
        size_b = size_b + 1 | 0;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let overlap = 0;
  const _it = _M0MPB3Map5iter2GsbE(set_a);
  while (true) {
    const _bind$3 = _M0MPB5Iter24nextGsbE(_it);
    if (_bind$3 === undefined) {
      break;
    } else {
      const _Some = _bind$3;
      const _x = _Some;
      const _g = _x._0;
      if (_M0MPB3Map8containsGsbE(set_b, _g)) {
        overlap = overlap + 1 | 0;
      }
      continue;
    }
  }
  const union = (size_a + size_b | 0) - overlap | 0;
  return union > 0 ? (overlap + 0) / (union + 0) : 0;
}
function _M0FP37xmatrix8hub__mbt16domain__policies34prepare__memory__organizer__create(flowMode, parentPageId, title, treePages, linkedPages, hasFlowFirstActivityMs, flowFirstActivityMs) {
  let space_has_hierarchy = false;
  let parent_valid = false;
  let flow_is_closed;
  if (flowMode === undefined) {
    flow_is_closed = false;
  } else {
    const _Some = flowMode;
    const _m = _Some;
    flow_is_closed = _m === "closed";
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < treePages.length) {
      const page = i >>> 0 < treePages.length ? treePages[i] : $oob();
      const _bind = page.parentPageId;
      if (_bind === undefined) {
      } else {
        space_has_hierarchy = true;
      }
      if (parentPageId === undefined) {
      } else {
        const _Some = parentPageId;
        const _pid = _Some;
        if (page.pageId === _pid) {
          let _tmp$2;
          if (page.canEdit) {
            let _tmp$3;
            if (flow_is_closed) {
              _tmp$3 = true;
            } else {
              const _p = page.accessMode;
              const _p$2 = "restricted";
              _tmp$3 = !(_p === _p$2);
            }
            _tmp$2 = _tmp$3;
          } else {
            _tmp$2 = false;
          }
          parent_valid = _tmp$2;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const norm_new = _M0FP37xmatrix8hub__mbt16domain__policies35normalize__memory__organizer__title(title);
  let duplicate_id = undefined;
  if (norm_new.length >= 2) {
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < treePages.length) {
        if (_M0FP37xmatrix8hub__mbt16domain__policies35normalize__memory__organizer__title((i >>> 0 < treePages.length ? treePages[i] : $oob()).title) === norm_new) {
          duplicate_id = (i >>> 0 < treePages.length ? treePages[i] : $oob()).pageId;
          break;
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind = duplicate_id;
  if (_bind === undefined) {
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < linkedPages.length) {
        _L: {
          const linked = i >>> 0 < linkedPages.length ? linkedPages[i] : $oob();
          if (linked.readOnly) {
            break _L;
          }
          const norm_linked = _M0FP37xmatrix8hub__mbt16domain__policies35normalize__memory__organizer__title(linked.title);
          if (norm_new.length >= 2 && norm_linked.length >= 2) {
            const min_len = norm_new.length < norm_linked.length ? norm_new.length : norm_linked.length;
            const contained = min_len >= 6 && (_M0FP37xmatrix8hub__mbt16domain__policies13str__contains(norm_new, norm_linked) || _M0FP37xmatrix8hub__mbt16domain__policies13str__contains(norm_linked, norm_new));
            if (contained || _M0FP37xmatrix8hub__mbt16domain__policies25title__bigram__similarity(norm_new, norm_linked) >= 0.6) {
              duplicate_id = linked.pageId;
              break;
            }
          }
          if (hasFlowFirstActivityMs && (linked.hasHeadRevision && linked.headRevision === 1)) {
            const _bind$2 = linked.updatedAt;
            if (_bind$2 === undefined) {
            } else {
              const _Some = _bind$2;
              const _ua = _Some;
              const upd_ms = _M0FP37xmatrix8hub__mbt16domain__policies25parse__iso__timestamp__ms(_ua);
              if (_M0FP37xmatrix8hub__mbt16domain__policies18is__finite__double(upd_ms) && upd_ms >= flowFirstActivityMs - 60000) {
                duplicate_id = linked.pageId;
                break;
              }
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
  }
  const _tmp$2 = !(parentPageId === undefined);
  const _tmp$3 = parent_valid;
  const _tmp$4 = space_has_hierarchy;
  const _bind$2 = duplicate_id;
  return new _M0TP37xmatrix8hub__mbt16domain__policies22MbtPreparedCreateCheck(_tmp$2, _tmp$3, _tmp$4, !(_bind$2 === undefined), duplicate_id);
}
function _M0FP37xmatrix8hub__mbt16domain__policies17mo__clip__summary(text) {
  let raw;
  if (text === undefined) {
    return "";
  } else {
    const _Some = text;
    raw = _Some;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let in_ws = false;
  let started = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < raw.length) {
      const c = i >>> 0 < raw.length ? raw.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(c)) {
        if (started) {
          in_ws = true;
        }
      } else {
        if (in_ws) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
          in_ws = false;
        }
        started = true;
        const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const compact = buf.val;
  if (compact.length === 0) {
    return "";
  }
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies18clip__code__points(compact, 72);
  const _clipped = _bind._0;
  const _rem = _bind._1;
  return _rem > 0 ? `${_clipped}…` : _clipped;
}
function _M0FP37xmatrix8hub__mbt16domain__policies19repeat__two__spaces(depth) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < depth) {
      const _p = "  ";
      buf.val = `${buf.val}${_p}`;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8hub__mbt16domain__policies31format__memory__organizer__treeN4walkS3935(_env, parent_key, depth) {
  const children_by_parent = _env._5;
  const limit = _env._4;
  const ordered_idx = _env._3;
  const visited = _env._2;
  const pages = _env._1;
  const ordered_depth = _env._0;
  const _bind = _M0MPB3Map3getGsRPB5ArrayGiEE(children_by_parent, parent_key);
  if (_bind === undefined) {
    return;
  } else {
    const _Some = _bind;
    const _children = _Some;
    let _tmp = 0;
    while (true) {
      const k = _tmp;
      if (k < _children.len) {
        _L: {
          if (k < 0 || k >= _children.len) {
            $panic();
          }
          const idx = _children.buf[k];
          const child = idx >>> 0 < pages.length ? pages[idx] : $oob();
          if (_M0MPB3Map8containsGsbE(visited, child.pageId)) {
            break _L;
          }
          _M0MPB3Map3setGsbE(visited, child.pageId, true);
          _M0MPC15array5Array4pushGiE(ordered_idx, idx);
          _M0MPC15array5Array4pushGiE(ordered_depth, depth);
          if (ordered_idx.len >= limit) {
            return undefined;
          }
          if (depth < 8) {
            _M0FP37xmatrix8hub__mbt16domain__policies31format__memory__organizer__treeN4walkS3935(_env, child.pageId, depth + 1 | 0);
          }
          if (ordered_idx.len >= limit) {
            return undefined;
          }
          break _L;
        }
        _tmp = k + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies31format__memory__organizer__treeN11render__allS3936(_env, with_summaries) {
  const ordered_idx = _env._2;
  const pages = _env._1;
  const ordered_depth = _env._0;
  const lines = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < ordered_idx.len) {
      if (i < 0 || i >= ordered_idx.len) {
        $panic();
      }
      const _tmp$2 = ordered_idx.buf[i];
      const page = _tmp$2 >>> 0 < pages.length ? pages[_tmp$2] : $oob();
      if (i < 0 || i >= ordered_depth.len) {
        $panic();
      }
      const indent = _M0FP37xmatrix8hub__mbt16domain__policies19repeat__two__spaces(ordered_depth.buf[i]);
      const summ = with_summaries ? _M0FP37xmatrix8hub__mbt16domain__policies17mo__clip__summary(page.summary) : "";
      const suffix = summ.length > 0 ? ` — ${summ}` : "";
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(lines, `${indent}- ${page.pageId} | ${page.accessMode} | ${page.title}${suffix}`);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies10join__strs(lines, "\n");
}
function _M0FP37xmatrix8hub__mbt16domain__policies31format__memory__organizer__tree(pages, maxBytes, maxPages) {
  if (pages.length === 0) {
    return "(no existing Memory pages)";
  }
  const limit = maxPages < pages.length ? maxPages : pages.length;
  const _bind = [];
  const by_id = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < pages.length) {
      _M0MPB3Map3setGsbE(by_id, (i >>> 0 < pages.length ? pages[i] : $oob()).pageId, true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const children_by_parent = _M0MPB3Map3MapGsRPB5ArrayGiEE(new _M0TPB9ArrayViewGUsRPB5ArrayGiEEE(_bind$2, 0, 0), undefined);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < pages.length) {
      const page = i >>> 0 < pages.length ? pages[i] : $oob();
      const _bind$3 = page.parentPageId;
      let pkey;
      if (_bind$3 === undefined) {
        pkey = _M0FP37xmatrix8hub__mbt16domain__policies31format__memory__organizer__treeN9root__keyS3937;
      } else {
        const _Some = _bind$3;
        const _pid = _Some;
        let _tmp$3;
        if (_pid.length > 0) {
          let _tmp$4;
          if (_M0MPB3Map8containsGsbE(by_id, _pid)) {
            const _p = page.pageId;
            _tmp$4 = !(_pid === _p);
          } else {
            _tmp$4 = false;
          }
          _tmp$3 = _tmp$4;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          pkey = _pid;
        } else {
          pkey = _M0FP37xmatrix8hub__mbt16domain__policies31format__memory__organizer__treeN9root__keyS3937;
        }
      }
      const _bind$4 = _M0MPB3Map3getGsRPB5ArrayGiEE(children_by_parent, pkey);
      if (_bind$4 === undefined) {
        _M0MPB3Map3setGsRPB5ArrayGiEE(children_by_parent, pkey, new _M0TPB5ArrayGiE([i], 1));
      } else {
        const _Some = _bind$4;
        const _list = _Some;
        _M0MPC15array5Array4pushGiE(_list, i);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const ordered_idx = new _M0TPB5ArrayGiE([], 0);
  const ordered_depth = new _M0TPB5ArrayGiE([], 0);
  const _bind$3 = [];
  const visited = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const _env = { _0: ordered_depth, _1: pages, _2: visited, _3: ordered_idx, _4: limit, _5: children_by_parent };
  _M0FP37xmatrix8hub__mbt16domain__policies31format__memory__organizer__treeN4walkS3935(_env, _M0FP37xmatrix8hub__mbt16domain__policies31format__memory__organizer__treeN9root__keyS3937, 0);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < pages.length) {
      if (ordered_idx.len >= limit) {
        break;
      }
      const page = i >>> 0 < pages.length ? pages[i] : $oob();
      if (!_M0MPB3Map8containsGsbE(visited, page.pageId)) {
        _M0MPB3Map3setGsbE(visited, page.pageId, true);
        _M0MPC15array5Array4pushGiE(ordered_idx, i);
        _M0MPC15array5Array4pushGiE(ordered_depth, 0);
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _env$2 = { _0: ordered_depth, _1: pages, _2: ordered_idx };
  const with_summaries = _M0FP37xmatrix8hub__mbt16domain__policies31format__memory__organizer__treeN11render__allS3936(_env$2, true);
  if (_M0FP37xmatrix8hub__mbt16domain__policies18utf8__byte__length(with_summaries) <= maxBytes) {
    return with_summaries;
  }
  const title_only = _M0FP37xmatrix8hub__mbt16domain__policies31format__memory__organizer__treeN11render__allS3936(_env$2, false);
  if (_M0FP37xmatrix8hub__mbt16domain__policies18utf8__byte__length(title_only) <= maxBytes) {
    return title_only;
  }
  const bfs_pos = new _M0TPB5ArrayGiE([], 0);
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < ordered_idx.len) {
      _M0MPC15array5Array4pushGiE(bfs_pos, i);
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$5 = 1;
  while (true) {
    const i = _tmp$5;
    if (i < bfs_pos.len) {
      if (i < 0 || i >= bfs_pos.len) {
        $panic();
      }
      const key_pos = bfs_pos.buf[i];
      if (key_pos < 0 || key_pos >= ordered_depth.len) {
        $panic();
      }
      const key_depth = ordered_depth.buf[key_pos];
      let j = i - 1 | 0;
      while (true) {
        let _tmp$6;
        if (j >= 0) {
          const _bind$4 = j;
          if (_bind$4 < 0 || _bind$4 >= bfs_pos.len) {
            $panic();
          }
          const _bind$5 = bfs_pos.buf[_bind$4];
          if (_bind$5 < 0 || _bind$5 >= ordered_depth.len) {
            $panic();
          }
          _tmp$6 = ordered_depth.buf[_bind$5] > key_depth;
        } else {
          _tmp$6 = false;
        }
        if (_tmp$6) {
          const _bind$4 = j + 1 | 0;
          const _bind$5 = j;
          if (_bind$5 < 0 || _bind$5 >= bfs_pos.len) {
            $panic();
          }
          const _bind$6 = bfs_pos.buf[_bind$5];
          if (_bind$4 < 0 || _bind$4 >= bfs_pos.len) {
            $panic();
          }
          bfs_pos.buf[_bind$4] = _bind$6;
          j = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind$4 = j + 1 | 0;
      if (_bind$4 < 0 || _bind$4 >= bfs_pos.len) {
        $panic();
      }
      bfs_pos.buf[_bind$4] = key_pos;
      _tmp$5 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const kept = new _M0TPB5ArrayGsE([], 0);
  let bytes = 0;
  let _tmp$6 = 0;
  while (true) {
    const i = _tmp$6;
    if (i < bfs_pos.len) {
      if (i < 0 || i >= bfs_pos.len) {
        $panic();
      }
      const pos = bfs_pos.buf[i];
      if (pos < 0 || pos >= ordered_idx.len) {
        $panic();
      }
      const _tmp$7 = ordered_idx.buf[pos];
      const page = _tmp$7 >>> 0 < pages.length ? pages[_tmp$7] : $oob();
      if (pos < 0 || pos >= ordered_depth.len) {
        $panic();
      }
      const line = `${_M0FP37xmatrix8hub__mbt16domain__policies19repeat__two__spaces(ordered_depth.buf[pos])}- ${page.pageId} | ${page.accessMode} | ${page.title}`;
      const size = _M0FP37xmatrix8hub__mbt16domain__policies18utf8__byte__length(line) + 1 | 0;
      if ((bytes + size | 0) > maxBytes && kept.len > 0) {
        break;
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(kept, line);
      bytes = bytes + size | 0;
      _tmp$6 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies10join__strs(kept, "\n");
}
function _M0FP37xmatrix8hub__mbt16domain__policies28format__page__for__reconcile(pageId, title, accessMode, body, outline, blocks, maxBytes) {
  const header_lines = new _M0TPB5ArrayGsE([`Target Memory page: ${pageId} | ${accessMode} | ${title}`, "Section outline (use exact sectionId when updating or removing):"], 2);
  if (outline.length > 0) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < outline.length) {
        const e = i >>> 0 < outline.length ? outline[i] : $oob();
        const eid = e.id.length > 0 ? e.id : "(preamble)";
        const etitle = e.title.length > 0 ? e.title : "(preamble)";
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(header_lines, `- id=\"${eid}\" | depth=${_M0MPC13int3Int18to__string_2einner(e.depth, 10)} | \"${etitle}\" (${_M0MPC13int3Int18to__string_2einner(e.chars, 10)} chars)`);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  } else {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(header_lines, "- (no headings yet)");
  }
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(header_lines, "");
  const header = _M0FP37xmatrix8hub__mbt16domain__policies10join__strs(header_lines, "\n");
  const full_doc = `${header}Current page markdown (complete):\n${body}`;
  if (_M0FP37xmatrix8hub__mbt16domain__policies18utf8__byte__length(full_doc) <= maxBytes) {
    return full_doc;
  }
  const raw_budget = (maxBytes - _M0FP37xmatrix8hub__mbt16domain__policies18utf8__byte__length(header) | 0) - 200 | 0;
  const budget = raw_budget > 2000 ? raw_budget : 2000;
  const denom = blocks.length > 1 ? blocks.length : 1;
  if (denom === 0) {
    $panic();
  }
  if (2 === 0) {
    $panic();
  }
  const raw_per = (budget / denom | 0) / 2 | 0;
  const per_section_chars = raw_per > 240 ? raw_per : 240;
  const excerpts = new _M0TPB5ArrayGsE([], 0);
  let used_bytes = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < blocks.length) {
      const blk = i >>> 0 < blocks.length ? blocks[i] : $oob();
      const raw = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(body, blk.start, blk.end));
      const _bind = _M0FP37xmatrix8hub__mbt16domain__policies18clip__code__points(raw, per_section_chars);
      const _clipped_str = _bind._0;
      const _truncated_cp = _bind._1;
      const clipped = _truncated_cp > 0 ? `${_clipped_str}\n… (truncated ${_M0MPC13int3Int18to__string_2einner(_truncated_cp, 10)} chars)` : _clipped_str;
      let child_note;
      if (blk.childIds.length > 0) {
        const c_arr = new _M0TPB5ArrayGsE([], 0);
        let _tmp$2 = 0;
        while (true) {
          const k = _tmp$2;
          if (k < blk.childIds.length) {
            const _tmp$3 = blk.childIds;
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(c_arr, k >>> 0 < _tmp$3.length ? _tmp$3[k] : $oob());
            _tmp$2 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        child_note = ` (subtree includes subsections: ${_M0FP37xmatrix8hub__mbt16domain__policies10join__strs(c_arr, ", ")})`;
      } else {
        child_note = "";
      }
      const bid = blk.id.length > 0 ? blk.id : "(preamble)";
      const entry = `[sectionId=\"${bid}\"${child_note}]\n${clipped}`;
      const size = _M0FP37xmatrix8hub__mbt16domain__policies18utf8__byte__length(entry) + 2 | 0;
      if ((used_bytes + size | 0) > budget && excerpts.len > 0) {
        break;
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(excerpts, entry);
      used_bytes = used_bytes + size | 0;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return `${header}Current page sections (bounded preview across all sections):\n${_M0FP37xmatrix8hub__mbt16domain__policies10join__strs(excerpts, "\n\n")}`;
}
function _M0FP37xmatrix8hub__mbt16domain__policies25mo__first__heading__title(section_body) {
  const first_line = _M0FP37xmatrix8hub__mbt16domain__policies15first__line__of(_M0FP37xmatrix8hub__mbt16domain__policies15trim__start__js(section_body));
  const len = first_line.length;
  let hashes = 0;
  while (true) {
    let _tmp;
    if (hashes < len) {
      let _tmp$2;
      if (hashes < 6) {
        const _tmp$3 = hashes;
        _tmp$2 = (_tmp$3 >>> 0 < first_line.length ? first_line.charCodeAt(_tmp$3) : $oob()) === 35;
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
  let _tmp;
  if (hashes < 2) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (hashes >= len) {
      _tmp$2 = true;
    } else {
      const _tmp$3 = hashes;
      _tmp$2 = !_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$3 >>> 0 < first_line.length ? first_line.charCodeAt(_tmp$3) : $oob());
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return undefined;
  }
  let p = hashes;
  while (true) {
    let _tmp$2;
    if (p < len) {
      const _tmp$3 = p;
      _tmp$2 = _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$3 >>> 0 < first_line.length ? first_line.charCodeAt(_tmp$3) : $oob());
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let end = len;
  while (true) {
    let _tmp$2;
    if (end > p) {
      const _tmp$3 = end - 1 | 0;
      _tmp$2 = (_tmp$3 >>> 0 < first_line.length ? first_line.charCodeAt(_tmp$3) : $oob()) === 35;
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
  const heading = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(first_line, p, end));
  return heading.length > 0 ? heading : undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies38find__matching__memory__section__block(blockIds, blockDepths, blockTitles, sectionId, sectionBody) {
  const n = blockIds.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if ((i >>> 0 < blockIds.length ? blockIds[i] : $oob()) === sectionId) {
        return new _M0TP37xmatrix8hub__mbt16domain__policies22MbtMatchedSectionBlock(i >>> 0 < blockIds.length ? blockIds[i] : $oob(), i >>> 0 < blockDepths.length ? blockDepths[i] : $oob());
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const norm_q = _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(sectionId));
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < n) {
      if (_M0MPC16string6String9to__lower(i >>> 0 < blockIds.length ? blockIds[i] : $oob()) === norm_q || _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(i >>> 0 < blockTitles.length ? blockTitles[i] : $oob())) === norm_q) {
        return new _M0TP37xmatrix8hub__mbt16domain__policies22MbtMatchedSectionBlock(i >>> 0 < blockIds.length ? blockIds[i] : $oob(), i >>> 0 < blockDepths.length ? blockDepths[i] : $oob());
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (sectionBody === undefined) {
  } else {
    const _Some = sectionBody;
    const _body = _Some;
    const _bind = _M0FP37xmatrix8hub__mbt16domain__policies25mo__first__heading__title(_body);
    if (_bind === undefined) {
    } else {
      const _Some$2 = _bind;
      const _heading = _Some$2;
      const norm_h = _M0FP37xmatrix8hub__mbt16domain__policies35normalize__memory__organizer__title(_heading);
      if (norm_h.length >= 2) {
        let _tmp$3 = 0;
        while (true) {
          const i = _tmp$3;
          if (i < n) {
            if ((i >>> 0 < blockDepths.length ? blockDepths[i] : $oob()) >= 2 && _M0FP37xmatrix8hub__mbt16domain__policies35normalize__memory__organizer__title(i >>> 0 < blockTitles.length ? blockTitles[i] : $oob()) === norm_h) {
              return new _M0TP37xmatrix8hub__mbt16domain__policies22MbtMatchedSectionBlock(i >>> 0 < blockIds.length ? blockIds[i] : $oob(), i >>> 0 < blockDepths.length ? blockDepths[i] : $oob());
            }
            _tmp$3 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies28remove__page__section__slice(markdown, start, end, depth) {
  if (depth <= 1) {
    return undefined;
  }
  const before = _M0FP37xmatrix8hub__mbt16domain__policies13trim__end__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(markdown, 0, start));
  const after = _M0FP37xmatrix8hub__mbt16domain__policies15trim__start__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(markdown, end, markdown.length));
  if (before.length === 0 && after.length === 0) {
    return undefined;
  }
  const joined = before.length > 0 && after.length > 0 ? `${before}\n\n${after}\n` : `${before.length > 0 ? before : after}\n`;
  return !(joined === markdown) ? joined : undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies22is__h1__markdown__body(body) {
  const s = _M0FP37xmatrix8hub__mbt16domain__policies15trim__start__js(body);
  const len = s.length;
  if (len < 3 || ((0 >>> 0 < s.length ? s.charCodeAt(0) : $oob()) !== 35 || !_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(1 >>> 0 < s.length ? s.charCodeAt(1) : $oob()))) {
    return false;
  }
  let p = 1;
  while (true) {
    let _tmp;
    if (p < len) {
      const _tmp$2 = p;
      _tmp = _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return p < len;
}
function _M0FP37xmatrix8hub__mbt16domain__policies27append__h2__memory__section(current, body) {
  const trimmed = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(body);
  const len = trimmed.length;
  if (len < 4 || ((0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob()) !== 35 || ((1 >>> 0 < trimmed.length ? trimmed.charCodeAt(1) : $oob()) !== 35 || !_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(2 >>> 0 < trimmed.length ? trimmed.charCodeAt(2) : $oob())))) {
    return undefined;
  }
  let p = 2;
  while (true) {
    let _tmp;
    if (p < len) {
      const _tmp$2 = p;
      _tmp = _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$2) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (p >= len) {
    return undefined;
  }
  const base = _M0FP37xmatrix8hub__mbt16domain__policies13trim__end__js(current);
  const appended = base.length > 0 ? `${base}\n\n${trimmed}\n` : `${trimmed}\n`;
  return !(appended === current) ? appended : undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies22flow__activity__window(sentAts, editedAts) {
  const n = sentAts.length;
  let first_ms = 0;
  let last_ms = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const s_raw = i >>> 0 < sentAts.length ? sentAts[i] : $oob();
      const e_raw = i < editedAts.length ? (i >>> 0 < editedAts.length ? editedAts[i] : $oob()) : "";
      const s_ms = s_raw.length > 0 ? _M0FP37xmatrix8hub__mbt16domain__policies25parse__iso__timestamp__ms(s_raw) : 0 / 0;
      const e_ms = e_raw.length > 0 ? _M0FP37xmatrix8hub__mbt16domain__policies25parse__iso__timestamp__ms(e_raw) : 0 / 0;
      const valid_s = _M0FP37xmatrix8hub__mbt16domain__policies18is__finite__double(s_ms) && s_ms > 0 ? s_ms : 0;
      const valid_e = _M0FP37xmatrix8hub__mbt16domain__policies18is__finite__double(e_ms) && e_ms > 0 ? e_ms : 0;
      const activity = valid_s > valid_e ? valid_s : valid_e;
      if (valid_s > 0 && (first_ms === 0 || valid_s < first_ms)) {
        first_ms = valid_s;
      }
      if (activity > last_ms) {
        last_ms = activity;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8hub__mbt16domain__policies21MbtFlowActivityWindow(first_ms, last_ms);
}
function _M0FP37xmatrix8hub__mbt16domain__policies15non__empty__opt(v) {
  if (v === undefined) {
    return undefined;
  } else {
    const _Some = v;
    const _s = _Some;
    return _s.length > 0 ? _s : undefined;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies19strip__user__prefix(raw) {
  return _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(raw, "user:") ? _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, 5, raw.length) : raw;
}
function _M0FP37xmatrix8hub__mbt16domain__policies25visible__human__user__ids(visibleHumanMemberIds) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < visibleHumanMemberIds.length) {
      _L: {
        const member_id = i >>> 0 < visibleHumanMemberIds.length ? visibleHumanMemberIds[i] : $oob();
        if (!_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(member_id, "user:")) {
          break _L;
        }
        const user_id = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(member_id, 5, member_id.length);
        if (user_id.length > 0 && !_M0MPB3Map8containsGsbE(seen, user_id)) {
          _M0MPB3Map3setGsbE(seen, user_id, true);
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, user_id);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(out);
}
function _M0FP37xmatrix8hub__mbt16domain__policies32filter__online__human__user__ids(memberIds, onlineUserIds) {
  if (onlineUserIds.length === 0 || memberIds.length === 0) {
    return [];
  }
  const _bind = [];
  const online_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < onlineUserIds.length) {
      _M0MPB3Map3setGsbE(online_set, i >>> 0 < onlineUserIds.length ? onlineUserIds[i] : $oob(), true);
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
    if (i < memberIds.length) {
      _L: {
        const member_id = i >>> 0 < memberIds.length ? memberIds[i] : $oob();
        if (!_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(member_id, "user:")) {
          break _L;
        }
        const user_id = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(member_id, 5, member_id.length);
        if (user_id.length > 0 && (!_M0MPB3Map8containsGsbE(seen, user_id) && _M0MPB3Map8containsGsbE(online_set, user_id))) {
          _M0MPB3Map3setGsbE(seen, user_id, true);
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, user_id);
        }
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(out);
}
function _M0FP37xmatrix8hub__mbt16domain__policies29build__human__presence__entry(user_id, user_sessions, channel_id) {
  if (0 >= user_sessions.len) {
    $panic();
  }
  let latest = user_sessions.buf[0];
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < user_sessions.len) {
      if (i < 0 || i >= user_sessions.len) {
        $panic();
      }
      const cand = user_sessions.buf[i];
      if (_M0FP37xmatrix8hub__mbt16domain__policies21compare__strings__lex(cand.lastSeenAt, latest.lastSeenAt) > 0) {
        latest = cand;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const devices = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies22MbtHumanDevicePresenceE([], 0);
  const focused_ids = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const focused_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let is_focused = false;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < user_sessions.len) {
      if (i < 0 || i >= user_sessions.len) {
        $panic();
      }
      const s = user_sessions.buf[i];
      const _bind$2 = s.focusedChannelId;
      if (_bind$2 === undefined) {
      } else {
        const _Some = _bind$2;
        const _fid = _Some;
        if (_fid.length > 0) {
          if (!_M0MPB3Map8containsGsbE(focused_seen, _fid)) {
            _M0MPB3Map3setGsbE(focused_seen, _fid, true);
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(focused_ids, _fid);
          }
          if (channel_id === undefined) {
          } else {
            const _Some$2 = channel_id;
            const _cid = _Some$2;
            if (_fid === _cid) {
              is_focused = true;
            }
          }
        }
      }
      const _bind$3 = s.deviceLabel;
      if (_bind$3 === undefined) {
      } else {
        const _Some = _bind$3;
        const _raw_label = _Some;
        const lbl = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_raw_label);
        if (lbl.length > 0) {
          const dev_idx = devices.len;
          const _bind$4 = _M0FP37xmatrix8hub__mbt16domain__policies15non__empty__opt(s.deviceClient);
          let client;
          if (_bind$4 === undefined) {
            client = "device";
          } else {
            const _Some$2 = _bind$4;
            client = _Some$2;
          }
          const _bind$5 = _M0FP37xmatrix8hub__mbt16domain__policies15non__empty__opt(s.deviceClient);
          let host_name;
          if (_bind$5 === undefined) {
            const _bind$6 = _M0FP37xmatrix8hub__mbt16domain__policies15non__empty__opt(s.platform);
            if (_bind$6 === undefined) {
              host_name = "web";
            } else {
              const _Some$2 = _bind$6;
              host_name = _Some$2;
            }
          } else {
            const _Some$2 = _bind$5;
            host_name = _Some$2;
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(devices, new _M0TP37xmatrix8hub__mbt16domain__policies22MbtHumanDevicePresence(`human:${user_id}:${client}:${_M0MPC13int3Int18to__string_2einner(dev_idx, 10)}`, "online", lbl, host_name, s.lastSeenAt, s.lastSeenAt, _M0FP37xmatrix8hub__mbt16domain__policies15non__empty__opt(s.platform)));
        }
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt16domain__policies15non__empty__opt(latest.name);
  let label;
  if (_bind$2 === undefined) {
    label = _M0FP37xmatrix8hub__mbt16domain__policies15non__empty__opt(latest.email);
  } else {
    const _Some = _bind$2;
    const _n = _Some;
    label = _n;
  }
  return new _M0TP37xmatrix8hub__mbt16domain__policies22MbtHumanMemberPresence(`user:${user_id}`, user_id, "online", is_focused, label, _M0FP37xmatrix8hub__mbt16domain__policies15non__empty__opt(latest.email), _M0FP37xmatrix8hub__mbt16domain__policies15non__empty__opt(latest.avatarUrl), latest.lastSeenAt.length > 0 ? latest.lastSeenAt : undefined, _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt16domain__policies22MbtHumanDevicePresenceE(devices.buf, 0, devices.len)), _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(focused_ids));
}
function _M0FP37xmatrix8hub__mbt16domain__policies25group__sessions__by__user(sessions) {
  const order = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const grouped = _M0MPB3Map3MapGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(new _M0TPB9ArrayViewGUsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < sessions.length) {
      const s = i >>> 0 < sessions.length ? sessions[i] : $oob();
      const uid = _M0FP37xmatrix8hub__mbt16domain__policies19strip__user__prefix(s.userId);
      const _bind$2 = _M0MPB3Map3getGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(grouped, uid);
      if (_bind$2 === undefined) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(order, uid);
        _M0MPB3Map3setGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(grouped, uid, new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionE([s], 1));
      } else {
        const _Some = _bind$2;
        const _list = _Some;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(_list, s);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: order, _1: grouped };
}
function _M0FP37xmatrix8hub__mbt16domain__policies44build__human__member__presence__for__channel(visibleHumanMemberIds, sessions, channelId) {
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies25group__sessions__by__user(sessions);
  const _grouped = _bind._1;
  const visible = _M0FP37xmatrix8hub__mbt16domain__policies25visible__human__user__ids(visibleHumanMemberIds);
  const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies22MbtHumanMemberPresenceE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < visible.length) {
      const uid = i >>> 0 < visible.length ? visible[i] : $oob();
      const _bind$2 = _M0MPB3Map3getGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(_grouped, uid);
      if (_bind$2 === undefined) {
      } else {
        const _Some = _bind$2;
        const _list = _Some;
        if (_list.len > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, _M0FP37xmatrix8hub__mbt16domain__policies29build__human__presence__entry(uid, _list, channelId));
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt16domain__policies22MbtHumanMemberPresenceE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8hub__mbt16domain__policies38build__encoded__human__presence__index(sessions) {
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies25group__sessions__by__user(sessions);
  const _order = _bind._0;
  const _grouped = _bind._1;
  const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies22MbtHumanMemberPresenceE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < _order.len) {
      if (i < 0 || i >= _order.len) {
        $panic();
      }
      const uid = _order.buf[i];
      const _bind$2 = _M0MPB3Map3getGsRPB5ArrayGRP37xmatrix8hub__mbt16domain__policies19MbtLiveHumanSessionEE(_grouped, uid);
      if (_bind$2 === undefined) {
      } else {
        const _Some = _bind$2;
        const _list = _Some;
        if (_list.len > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, _M0FP37xmatrix8hub__mbt16domain__policies29build__human__presence__entry(uid, _list, undefined));
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt16domain__policies22MbtHumanMemberPresenceE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8hub__mbt16domain__policies29gh__all__repository__features() {
  return new _M0TPB5ArrayGsE(["issues", "pulls", "comments", "reviews", "commits", "checks", "status", "releases", "code-scanning"], 9);
}
function _M0FP37xmatrix8hub__mbt16domain__policies27gh__is__repository__feature(s) {
  switch (s) {
    case "issues": {
      return true;
    }
    case "pulls": {
      return true;
    }
    case "comments": {
      return true;
    }
    case "reviews": {
      return true;
    }
    case "commits": {
      return true;
    }
    case "checks": {
      return true;
    }
    case "status": {
      return true;
    }
    case "releases": {
      return true;
    }
    case "code-scanning": {
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies24gh__is__repo__name__char(c) {
  return _M0FP37xmatrix8hub__mbt16domain__policies16is__ascii__alnum(c) || (c === 95 || (c === 46 || c === 45));
}
function _M0FP37xmatrix8hub__mbt16domain__policies18gh__is__word__char(c) {
  return _M0FP37xmatrix8hub__mbt16domain__policies16is__ascii__alnum(c) || c === 95;
}
function _M0FP37xmatrix8hub__mbt16domain__policies22gh__is__word__boundary(s, pos) {
  let left_word;
  if (pos > 0) {
    const _tmp = pos - 1 | 0;
    left_word = _M0FP37xmatrix8hub__mbt16domain__policies18gh__is__word__char(_tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob());
  } else {
    left_word = false;
  }
  const right_word = pos < s.length && _M0FP37xmatrix8hub__mbt16domain__policies18gh__is__word__char(pos >>> 0 < s.length ? s.charCodeAt(pos) : $oob());
  return !(left_word === right_word);
}
function _M0FP37xmatrix8hub__mbt16domain__policies34gh__is__zero__width__mention__char(c) {
  return c === 8203 || (c === 8204 || (c === 8205 || c === 65279));
}
function _M0FP37xmatrix8hub__mbt16domain__policies20gh__is__valid__login(login) {
  const base = _M0FP37xmatrix8hub__mbt16domain__policies15str__ends__with(login, "[bot]") ? _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(login, 0, login.length - 5 | 0) : login;
  const len = base.length;
  if (len < 1 || len > 39) {
    return false;
  }
  const c0 = 0 >>> 0 < base.length ? base.charCodeAt(0) : $oob();
  if (!(c0 >= 97 && c0 <= 122) && !(c0 >= 48 && c0 <= 57)) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < base.length ? base.charCodeAt(i) : $oob();
      if (!(c >= 97 && c <= 122) && (!(c >= 48 && c <= 57) && c !== 45)) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies27gh__parse__exception__token(token) {
  const t = _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(token));
  if (!_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(t, "except:")) {
    return undefined;
  }
  let rest = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(t, 7, t.length);
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(rest, "@")) {
    rest = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(rest, 1, rest.length);
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies20gh__is__valid__login(rest) ? rest : undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies24gh__split__ws__or__comma(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let i = 0;
  while (true) {
    if (i < len) {
      while (true) {
        if (i < len) {
          const _tmp = i;
          const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
          if (_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(c) || c === 44) {
            i = i + 1 | 0;
          } else {
            break;
          }
          continue;
        } else {
          break;
        }
      }
      const start = i;
      while (true) {
        if (i < len) {
          const _tmp = i;
          const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
          if (_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(c) || c === 44) {
            break;
          }
          i = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (i > start) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, start, i));
      }
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt16domain__policies26github__issue__source__ref(repository, number) {
  return _M0MPC16string6String9to__lower(`github:issue:${repository}#${_M0MPC13int3Int18to__string_2einner(number, 10)}`);
}
function _M0FP37xmatrix8hub__mbt16domain__policies30github__repository__is__public(hasPrivate, isPrivate, visibility) {
  const vis = _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(visibility));
  return hasPrivate && (!isPrivate && (vis.length === 0 || vis === "public"));
}
function _M0FP37xmatrix8hub__mbt16domain__policies37github__webhook__repository__identity(ownerLogin, ownerName, repoName, htmlUrl) {
  const ol = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(ownerLogin);
  const owner = ol.length > 0 ? ol : _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(ownerName);
  const repo = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(repoName);
  if (owner.length === 0 || repo.length === 0) {
    return undefined;
  }
  const u = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(htmlUrl);
  const url = u.length > 0 ? u : `https://github.com/${owner}/${repo}`;
  return new _M0TP37xmatrix8hub__mbt16domain__policies21MbtGitHubRepoIdentity(owner, repo, _M0MPC16string6String9to__lower(`github:repo:${owner}/${repo}`), url);
}
function _M0FP37xmatrix8hub__mbt16domain__policies29gh__find__repo__command__tail(body) {
  const lower = _M0MPC16string6String9to__lower(body);
  const len = lower.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      _L: {
        const c = i >>> 0 < lower.length ? lower.charCodeAt(i) : $oob();
        if (c !== 64 && c !== 65312) {
          break _L;
        }
        let _tmp$2;
        if (i > 0) {
          const _tmp$3 = i - 1 | 0;
          _tmp$2 = !_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$3 >>> 0 < lower.length ? lower.charCodeAt(_tmp$3) : $oob());
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          break _L;
        }
        let p = i + 1 | 0;
        while (true) {
          let _tmp$3;
          if (p < len) {
            const _tmp$4 = p;
            _tmp$3 = _M0FP37xmatrix8hub__mbt16domain__policies34gh__is__zero__width__mention__char(_tmp$4 >>> 0 < lower.length ? lower.charCodeAt(_tmp$4) : $oob());
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            p = p + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(lower, p, len), _M0FP37xmatrix8hub__mbt16domain__policies29gh__find__repo__command__tailN11sub__prefixS4263)) {
          p = p + _M0FP37xmatrix8hub__mbt16domain__policies29gh__find__repo__command__tailN11sub__prefixS4263.length | 0;
        } else {
          if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(lower, p, len), _M0FP37xmatrix8hub__mbt16domain__policies29gh__find__repo__command__tailN13unsub__prefixS4264)) {
            p = p + _M0FP37xmatrix8hub__mbt16domain__policies29gh__find__repo__command__tailN13unsub__prefixS4264.length | 0;
          } else {
            break _L;
          }
        }
        const owner_start = p;
        while (true) {
          let _tmp$3;
          if (p < len) {
            const _tmp$4 = p;
            _tmp$3 = _M0FP37xmatrix8hub__mbt16domain__policies24gh__is__repo__name__char(_tmp$4 >>> 0 < lower.length ? lower.charCodeAt(_tmp$4) : $oob());
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            p = p + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$3;
        if (p === owner_start) {
          _tmp$3 = true;
        } else {
          let _tmp$4;
          if (p >= len) {
            _tmp$4 = true;
          } else {
            const _tmp$5 = p;
            _tmp$4 = (_tmp$5 >>> 0 < lower.length ? lower.charCodeAt(_tmp$5) : $oob()) !== 47;
          }
          _tmp$3 = _tmp$4;
        }
        if (_tmp$3) {
          break _L;
        }
        p = p + 1 | 0;
        const repo_start = p;
        while (true) {
          let _tmp$4;
          if (p < len) {
            const _tmp$5 = p;
            _tmp$4 = _M0FP37xmatrix8hub__mbt16domain__policies24gh__is__repo__name__char(_tmp$5 >>> 0 < lower.length ? lower.charCodeAt(_tmp$5) : $oob());
          } else {
            _tmp$4 = false;
          }
          if (_tmp$4) {
            p = p + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let repo_end = p;
        while (true) {
          if (repo_end > repo_start && !_M0FP37xmatrix8hub__mbt16domain__policies22gh__is__word__boundary(lower, repo_end)) {
            repo_end = repo_end - 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (repo_end > repo_start) {
          return _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(body, repo_end, len);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return "";
}
function _M0FP37xmatrix8hub__mbt16domain__policies46github__subscription__selection__from__command(body) {
  const tail = _M0FP37xmatrix8hub__mbt16domain__policies29gh__find__repo__command__tail(body);
  const tokens = _M0FP37xmatrix8hub__mbt16domain__policies24gh__split__ws__or__comma(tail);
  const features = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const feat_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const exceptions = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = [];
  const exc_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < tokens.len) {
      _L: {
        if (i < 0 || i >= tokens.len) {
          $panic();
        }
        const norm = _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(tokens.buf[i]));
        if (norm.length === 0) {
          break _L;
        }
        if (norm === "all") {
          const all = _M0FP37xmatrix8hub__mbt16domain__policies29gh__all__repository__features();
          let _tmp$2 = 0;
          while (true) {
            const k = _tmp$2;
            if (k < all.len) {
              if (k < 0 || k >= all.len) {
                $panic();
              }
              const f = all.buf[k];
              if (!_M0MPB3Map8containsGsbE(feat_seen, f)) {
                _M0MPB3Map3setGsbE(feat_seen, f, true);
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(features, f);
              }
              _tmp$2 = k + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          break _L;
        }
        const _bind$3 = _M0FP37xmatrix8hub__mbt16domain__policies27gh__parse__exception__token(norm);
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _login = _Some;
          if (!_M0MPB3Map8containsGsbE(exc_seen, _login)) {
            _M0MPB3Map3setGsbE(exc_seen, _login, true);
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(exceptions, _login);
          }
          break _L;
        }
        if (!_M0FP37xmatrix8hub__mbt16domain__policies27gh__is__repository__feature(norm)) {
          break;
        }
        if (!_M0MPB3Map8containsGsbE(feat_seen, norm)) {
          _M0MPB3Map3setGsbE(feat_seen, norm, true);
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(features, norm);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0FP37xmatrix8hub__mbt16domain__policies18sort__strings__lex(exceptions);
  const final_features = features.len > 0 ? features : exceptions.len > 0 ? new _M0TPB5ArrayGsE([], 0) : new _M0TPB5ArrayGsE(["issues", "comments"], 2);
  return new _M0TP37xmatrix8hub__mbt16domain__policies30MbtGitHubSubscriptionSelection(_M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(final_features), _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(exceptions));
}
function _M0FP37xmatrix8hub__mbt16domain__policies28gh__match__positive__int__at(s, start) {
  const len = s.length;
  if (start >= len) {
    return -1;
  }
  const c0 = start >>> 0 < s.length ? s.charCodeAt(start) : $oob();
  if (c0 < 49 || c0 > 57) {
    return -1;
  }
  let p = start + 1 | 0;
  while (true) {
    let _tmp;
    if (p < len) {
      const _tmp$2 = p;
      const _p = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
      _tmp = _p >= 48 && _p <= 57;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies22gh__is__word__boundary(s, p) ? p : -1;
}
function _M0FP37xmatrix8hub__mbt16domain__policies34gh__find__issue__unsubscribe__tail(body) {
  const lower = _M0MPC16string6String9to__lower(body);
  const len = lower.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      _L: {
        const c = i >>> 0 < lower.length ? lower.charCodeAt(i) : $oob();
        if (c !== 64 && c !== 65312) {
          break _L;
        }
        let _tmp$2;
        if (i > 0) {
          const _tmp$3 = i - 1 | 0;
          _tmp$2 = !_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$3 >>> 0 < lower.length ? lower.charCodeAt(_tmp$3) : $oob());
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          break _L;
        }
        let p = i + 1 | 0;
        while (true) {
          let _tmp$3;
          if (p < len) {
            const _tmp$4 = p;
            _tmp$3 = _M0FP37xmatrix8hub__mbt16domain__policies34gh__is__zero__width__mention__char(_tmp$4 >>> 0 < lower.length ? lower.charCodeAt(_tmp$4) : $oob());
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            p = p + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (!_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(lower, p, len), _M0FP37xmatrix8hub__mbt16domain__policies34gh__find__issue__unsubscribe__tailN6prefixS4307)) {
          break _L;
        }
        p = p + _M0FP37xmatrix8hub__mbt16domain__policies34gh__find__issue__unsubscribe__tailN6prefixS4307.length | 0;
        const repo_start = p;
        while (true) {
          if (p < len) {
            const _tmp$3 = p;
            const ch = _tmp$3 >>> 0 < lower.length ? lower.charCodeAt(_tmp$3) : $oob();
            if (ch === 58 || _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(ch)) {
              break;
            }
            p = p + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$3;
        if (p === repo_start) {
          _tmp$3 = true;
        } else {
          let _tmp$4;
          if (p >= len) {
            _tmp$4 = true;
          } else {
            const _tmp$5 = p;
            _tmp$4 = (_tmp$5 >>> 0 < lower.length ? lower.charCodeAt(_tmp$5) : $oob()) !== 58;
          }
          _tmp$3 = _tmp$4;
        }
        if (_tmp$3) {
          break _L;
        }
        p = p + 1 | 0;
        let _tmp$4;
        if (p < len) {
          const _tmp$5 = p;
          _tmp$4 = (_tmp$5 >>> 0 < lower.length ? lower.charCodeAt(_tmp$5) : $oob()) === 35;
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          p = p + 1 | 0;
        }
        const num_end = _M0FP37xmatrix8hub__mbt16domain__policies28gh__match__positive__int__at(lower, p);
        if (num_end > 0) {
          return _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(body, num_end, len);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let search = 0;
  while (true) {
    if (search < len) {
      const idx = _M0FP37xmatrix8hub__mbt16domain__policies20str__index__of__from(lower, _M0FP37xmatrix8hub__mbt16domain__policies34gh__find__issue__unsubscribe__tailN7gh__urlS4308, search);
      if (idx < 0) {
        break;
      }
      let p = idx + _M0FP37xmatrix8hub__mbt16domain__policies34gh__find__issue__unsubscribe__tailN7gh__urlS4308.length | 0;
      const o_start = p;
      while (true) {
        let _tmp$2;
        if (p < len) {
          const _tmp$3 = p;
          _tmp$2 = _M0FP37xmatrix8hub__mbt16domain__policies24gh__is__repo__name__char(_tmp$3 >>> 0 < lower.length ? lower.charCodeAt(_tmp$3) : $oob());
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          p = p + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let _tmp$2;
      if (p > o_start) {
        let _tmp$3;
        if (p < len) {
          const _tmp$4 = p;
          _tmp$3 = (_tmp$4 >>> 0 < lower.length ? lower.charCodeAt(_tmp$4) : $oob()) === 47;
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        p = p + 1 | 0;
        const r_start = p;
        while (true) {
          let _tmp$3;
          if (p < len) {
            const _tmp$4 = p;
            _tmp$3 = _M0FP37xmatrix8hub__mbt16domain__policies24gh__is__repo__name__char(_tmp$4 >>> 0 < lower.length ? lower.charCodeAt(_tmp$4) : $oob());
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            p = p + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (p > r_start) {
          const rest = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(lower, p, len);
          const kind_len = _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(rest, "/issues/") ? 8 : _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(rest, "/pull/") ? 6 : 0;
          if (kind_len > 0) {
            const num_end = _M0FP37xmatrix8hub__mbt16domain__policies28gh__match__positive__int__at(lower, p + kind_len | 0);
            if (num_end > 0) {
              return _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(body, num_end, len);
            }
          }
        }
      }
      search = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      _L: {
        if (!_M0FP37xmatrix8hub__mbt16domain__policies24gh__is__repo__name__char(i >>> 0 < lower.length ? lower.charCodeAt(i) : $oob()) || !_M0FP37xmatrix8hub__mbt16domain__policies22gh__is__word__boundary(lower, i)) {
          break _L;
        }
        let p = i;
        while (true) {
          let _tmp$3;
          if (p < len) {
            const _tmp$4 = p;
            _tmp$3 = _M0FP37xmatrix8hub__mbt16domain__policies24gh__is__repo__name__char(_tmp$4 >>> 0 < lower.length ? lower.charCodeAt(_tmp$4) : $oob());
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            p = p + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$3;
        if (p > i) {
          let _tmp$4;
          if (p < len) {
            const _tmp$5 = p;
            _tmp$4 = (_tmp$5 >>> 0 < lower.length ? lower.charCodeAt(_tmp$5) : $oob()) === 47;
          } else {
            _tmp$4 = false;
          }
          _tmp$3 = _tmp$4;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          p = p + 1 | 0;
          const r_start = p;
          while (true) {
            let _tmp$4;
            if (p < len) {
              const _tmp$5 = p;
              _tmp$4 = _M0FP37xmatrix8hub__mbt16domain__policies24gh__is__repo__name__char(_tmp$5 >>> 0 < lower.length ? lower.charCodeAt(_tmp$5) : $oob());
            } else {
              _tmp$4 = false;
            }
            if (_tmp$4) {
              p = p + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          let _tmp$4;
          if (p > r_start) {
            let _tmp$5;
            if (p < len) {
              const _tmp$6 = p;
              _tmp$5 = (_tmp$6 >>> 0 < lower.length ? lower.charCodeAt(_tmp$6) : $oob()) === 35;
            } else {
              _tmp$5 = false;
            }
            _tmp$4 = _tmp$5;
          } else {
            _tmp$4 = false;
          }
          if (_tmp$4) {
            const num_end = _M0FP37xmatrix8hub__mbt16domain__policies28gh__match__positive__int__at(lower, p + 1 | 0);
            if (num_end > 0) {
              return _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(body, num_end, len);
            }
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
  return "";
}
function _M0FP37xmatrix8hub__mbt16domain__policies51github__issue__unsubscribe__features__from__command(body) {
  const after_target = _M0FP37xmatrix8hub__mbt16domain__policies34gh__find__issue__unsubscribe__tail(body);
  const tokens = _M0FP37xmatrix8hub__mbt16domain__policies24gh__split__ws__or__comma(after_target);
  const features = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < tokens.len) {
      _L: {
        if (i < 0 || i >= tokens.len) {
          $panic();
        }
        const norm = _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(tokens.buf[i]));
        if (norm.length === 0) {
          break _L;
        }
        if (norm === "all") {
          return _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(_M0FP37xmatrix8hub__mbt16domain__policies29gh__all__repository__features());
        }
        if (!_M0FP37xmatrix8hub__mbt16domain__policies27gh__is__repository__feature(norm)) {
          break;
        }
        if (!_M0MPB3Map8containsGsbE(seen, norm)) {
          _M0MPB3Map3setGsbE(seen, norm, true);
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(features, norm);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return features.len > 0 ? _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(features) : _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(_M0FP37xmatrix8hub__mbt16domain__policies29gh__all__repository__features());
}
function _M0FP37xmatrix8hub__mbt16domain__policies32github__subscription__exceptions(stored) {
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < stored.length) {
      const _bind = _M0FP37xmatrix8hub__mbt16domain__policies27gh__parse__exception__token(i >>> 0 < stored.length ? stored[i] : $oob());
      if (_bind === undefined) {
      } else {
        const _Some = _bind;
        const _login = _Some;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, _login);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(out);
}
function _M0FP37xmatrix8hub__mbt16domain__policies39github__subscription__subscriber__token(instanceId) {
  if (instanceId === undefined) {
    return undefined;
  } else {
    const _Some = instanceId;
    const _raw = _Some;
    const t = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_raw);
    return t.length === 0 || t.length > 200 ? undefined : `subscriber:${t}`;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies33github__subscription__subscribers(stored) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < stored.length) {
      _L: {
        const val = i >>> 0 < stored.length ? stored[i] : $oob();
        if (!_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(val, "subscriber:")) {
          break _L;
        }
        const id = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(val, 11, val.length));
        if (id.length > 0 && (id.length <= 200 && !_M0MPB3Map8containsGsbE(seen, id))) {
          _M0MPB3Map3setGsbE(seen, id, true);
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, id);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(out);
}
function _M0FP37xmatrix8hub__mbt16domain__policies39with__github__subscription__subscribers(features, instanceIds) {
  const tokens = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < instanceIds.length) {
      const _bind = _M0FP37xmatrix8hub__mbt16domain__policies39github__subscription__subscriber__token(i >>> 0 < instanceIds.length ? instanceIds[i] : $oob());
      if (_bind === undefined) {
      } else {
        const _Some = _bind;
        const _tok = _Some;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(tokens, _tok);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (tokens.len === 0) {
    return features;
  }
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < features.length) {
      const f = i >>> 0 < features.length ? features[i] : $oob();
      if (!_M0MPB3Map8containsGsbE(seen, f)) {
        _M0MPB3Map3setGsbE(seen, f, true);
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, f);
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
    if (i < tokens.len) {
      if (i < 0 || i >= tokens.len) {
        $panic();
      }
      const t = tokens.buf[i];
      if (!_M0MPB3Map8containsGsbE(seen, t)) {
        _M0MPB3Map3setGsbE(seen, t, true);
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, t);
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(out);
}
function _M0FP37xmatrix8hub__mbt16domain__policies35github__subscription__anchor__token(underMessageId, afterMessageId) {
  if (underMessageId === undefined) {
  } else {
    const _Some = underMessageId;
    const _u = _Some;
    const t = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_u);
    if (t.length > 0 && t.length <= 300) {
      return `anchor:under:${t}`;
    }
  }
  if (afterMessageId === undefined) {
  } else {
    const _Some = afterMessageId;
    const _a = _Some;
    const t = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_a);
    if (t.length > 0 && t.length <= 300) {
      return `anchor:after:${t}`;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies28github__subscription__anchor(stored) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < stored.length) {
      const val = i >>> 0 < stored.length ? stored[i] : $oob();
      if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(val, "anchor:under:")) {
        const id = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(val, 13, val.length));
        if (id.length > 0 && id.length <= 300) {
          return new _M0TP37xmatrix8hub__mbt16domain__policies27MbtGitHubSubscriptionAnchor(id, undefined);
        }
      } else {
        if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(val, "anchor:after:")) {
          const id = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(val, 13, val.length));
          if (id.length > 0 && id.length <= 300) {
            return new _M0TP37xmatrix8hub__mbt16domain__policies27MbtGitHubSubscriptionAnchor(undefined, id);
          }
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies34with__github__subscription__anchor(features, underMessageId, afterMessageId) {
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies35github__subscription__anchor__token(underMessageId, afterMessageId);
  let tok;
  if (_bind === undefined) {
    return features;
  } else {
    const _Some = _bind;
    tok = _Some;
  }
  const _bind$2 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < features.length) {
      _L: {
        const item = i >>> 0 < features.length ? features[i] : $oob();
        if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(item, "anchor:under:") || _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(item, "anchor:after:")) {
          break _L;
        }
        if (!_M0MPB3Map8containsGsbE(seen, item)) {
          _M0MPB3Map3setGsbE(seen, item, true);
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, item);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!_M0MPB3Map8containsGsbE(seen, tok)) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, tok);
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(out);
}
function _M0FP37xmatrix8hub__mbt16domain__policies34next__github__repository__features(current, requested, action, requestedExceptions) {
  const _bind = [];
  const existing = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const exceptions = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < current.length) {
      const v = i >>> 0 < current.length ? current[i] : $oob();
      if (_M0FP37xmatrix8hub__mbt16domain__policies27gh__is__repository__feature(v)) {
        _M0MPB3Map3setGsbE(existing, v, true);
      } else {
        const _bind$3 = _M0FP37xmatrix8hub__mbt16domain__policies27gh__parse__exception__token(v);
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _login = _Some;
          _M0MPB3Map3setGsbE(exceptions, _login, true);
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const is_sub = action === "subscribe";
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < requested.length) {
      const f = i >>> 0 < requested.length ? requested[i] : $oob();
      if (is_sub) {
        _M0MPB3Map3setGsbE(existing, f, true);
      } else {
        _M0MPB3Map6removeGsbE(existing, f);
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
    if (i < requestedExceptions.length) {
      const login = i >>> 0 < requestedExceptions.length ? requestedExceptions[i] : $oob();
      if (is_sub) {
        _M0MPB3Map3setGsbE(exceptions, login, true);
      } else {
        _M0MPB3Map6removeGsbE(exceptions, login);
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGsE([], 0);
  const ordered_all = _M0FP37xmatrix8hub__mbt16domain__policies29gh__all__repository__features();
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < ordered_all.len) {
      if (i < 0 || i >= ordered_all.len) {
        $panic();
      }
      const f = ordered_all.buf[i];
      if (_M0MPB3Map8containsGsbE(existing, f)) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, f);
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (out.len === 0) {
    return [];
  }
  const sorted_exc = new _M0TPB5ArrayGsE([], 0);
  const _it = _M0MPB3Map5iter2GsbE(exceptions);
  while (true) {
    const _bind$3 = _M0MPB5Iter24nextGsbE(_it);
    if (_bind$3 === undefined) {
      break;
    } else {
      const _Some = _bind$3;
      const _x = _Some;
      const _k = _x._0;
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(sorted_exc, _k);
      continue;
    }
  }
  _M0FP37xmatrix8hub__mbt16domain__policies18sort__strings__lex(sorted_exc);
  let _tmp$5 = 0;
  while (true) {
    const i = _tmp$5;
    if (i < sorted_exc.len) {
      if (i < 0 || i >= sorted_exc.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, `except:${sorted_exc.buf[i]}`);
      _tmp$5 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(out);
}
function _M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(obj, key) {
  return _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
}
function _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(j) {
  _L: {
    if (j === undefined) {
      break _L;
    } else {
      const _Some = j;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        return _Object._0;
      } else {
        break _L;
      }
    }
  }
  const _bind = [];
  return _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
}
function _M0FP37xmatrix8hub__mbt16domain__policies10json__text(j) {
  if (j === undefined) {
    return "";
  } else {
    const _Some = j;
    const _x = _Some;
    switch (_x.$tag) {
      case 4: {
        const _String = _x;
        const _s = _String._0;
        return _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_s);
      }
      case 3: {
        const _Number = _x;
        const _n = _Number._0;
        return _M0FP37xmatrix8hub__mbt16domain__policies29is__safe__nonneg__int__double(_n) && _n <= 2147483647 ? _M0MPC13int3Int18to__string_2einner(_M0MPC16double6Double7to__int(_n), 10) : String(_n);
      }
      default: {
        return "";
      }
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies23json__safe__nonneg__int(j) {
  if (j === undefined) {
    return -1;
  } else {
    const _Some = j;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      const _n = _Number._0;
      return _M0FP37xmatrix8hub__mbt16domain__policies29is__safe__nonneg__int__double(_n) && _n <= 2147483647 ? _M0MPC16double6Double7to__int(_n) : -1;
    } else {
      return -1;
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies26github__delivery__excepted(payloadJson, exceptions) {
  if (exceptions.length === 0) {
    return false;
  }
  const payload = _M0FP37xmatrix8hub__mbt16domain__policies27parse__json__obj__or__empty(payloadJson);
  const pull = _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "pull_request"));
  const subject = !(pull.size === 0) ? pull : _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "issue"));
  const actor = !(subject.size === 0) ? _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(_M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(subject, "user")), "login")) : _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(_M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "sender")), "login"));
  if (actor.length === 0) {
    return false;
  }
  const lower = _M0MPC16string6String9to__lower(actor);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < exceptions.length) {
      if ((i >>> 0 < exceptions.length ? exceptions[i] : $oob()) === lower) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__event(event, refType) {
  _L: {
    _L$2: {
      _L$3: {
        _L$4: {
          _L$5: {
            switch (event) {
              case "push": {
                return _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4484;
              }
              case "issues": {
                return _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4485;
              }
              case "pull_request": {
                return _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4486;
              }
              case "issue_comment": {
                break _L$5;
              }
              case "pull_request_review_comment": {
                break _L$5;
              }
              case "pull_request_review": {
                break _L$4;
              }
              case "pull_request_review_thread": {
                break _L$4;
              }
              case "check_run": {
                break _L$3;
              }
              case "check_suite": {
                break _L$3;
              }
              case "release": {
                return _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4487;
              }
              case "code_scanning_alert": {
                return _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4488;
              }
              case "status": {
                break _L$2;
              }
              case "workflow_run": {
                break _L$2;
              }
              case "deployment": {
                break _L$2;
              }
              case "deployment_status": {
                break _L$2;
              }
              case "create": {
                break _L;
              }
              case "delete": {
                break _L;
              }
              default: {
                return undefined;
              }
            }
          }
          return _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4483;
        }
        return _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4482;
      }
      return _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4481;
    }
    return _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4480;
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(refType) === "repository" ? undefined : _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__eventN6constrS4479;
}
function _M0FP37xmatrix8hub__mbt16domain__policies26gh__is__issue__like__event(event) {
  switch (event) {
    case "issues": {
      return true;
    }
    case "pull_request": {
      return true;
    }
    case "issue_comment": {
      return true;
    }
    case "pull_request_review": {
      return true;
    }
    case "pull_request_review_comment": {
      return true;
    }
    case "pull_request_review_thread": {
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies20gh__operational__obj(event, payload) {
  switch (event) {
    case "check_run": {
      return _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "check_run"));
    }
    case "check_suite": {
      return _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "check_suite"));
    }
    case "workflow_run": {
      return _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "workflow_run"));
    }
    case "deployment_status": {
      return _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "deployment_status"));
    }
    case "deployment": {
      return _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "deployment"));
    }
    case "release": {
      return _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "release"));
    }
    default: {
      return payload;
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies22gh__strip__ref__prefix(raw) {
  return _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(raw, "refs/heads/") ? _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, 11, raw.length) : _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(raw, "refs/tags/") ? _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw, 10, raw.length) : raw;
}
function _M0FP37xmatrix8hub__mbt16domain__policies24gh__code__scanning__rank(action) {
  switch (action) {
    case "created": {
      return 10;
    }
    case "appeared_in_branch": {
      return 10;
    }
    case "reopened": {
      return 20;
    }
    case "reopened_by_user": {
      return 20;
    }
    case "fixed": {
      return 30;
    }
    case "closed_by_user": {
      return 30;
    }
    default: {
      return -1;
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies25gh__release__action__rank(action) {
  switch (action) {
    case "created": {
      return 10;
    }
    case "prereleased": {
      return 20;
    }
    case "published": {
      return 30;
    }
    case "released": {
      return 30;
    }
    case "edited": {
      return 35;
    }
    case "unpublished": {
      return 40;
    }
    case "deleted": {
      return 50;
    }
    default: {
      return -1;
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies29gh__operational__status__rank(state) {
  switch (state) {
    case "created": {
      return 10;
    }
    case "requested": {
      return 10;
    }
    case "rerequested": {
      return 10;
    }
    case "queued": {
      return 10;
    }
    case "pending": {
      return 10;
    }
    case "waiting": {
      return 10;
    }
    case "in_progress": {
      return 20;
    }
    case "completed": {
      return 30;
    }
    case "success": {
      return 30;
    }
    case "failure": {
      return 30;
    }
    case "error": {
      return 30;
    }
    case "cancelled": {
      return 30;
    }
    case "canceled": {
      return 30;
    }
    case "timed_out": {
      return 30;
    }
    case "skipped": {
      return 30;
    }
    case "neutral": {
      return 30;
    }
    case "inactive": {
      return 30;
    }
    case "action_required": {
      return 30;
    }
    default: {
      return -1;
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies28gh__webhook__body__from__obj(event, payload, owner, repo, repo_url) {
  const repo_full = `${owner}/${repo}`;
  if (event === "code_scanning_alert") {
    const alert = _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "alert"));
    const num = _M0FP37xmatrix8hub__mbt16domain__policies23json__safe__nonneg__int(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(alert, "number"));
    const action = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "action"));
    if (num < 1 || _M0FP37xmatrix8hub__mbt16domain__policies24gh__code__scanning__rank(action) < 0) {
      return "";
    }
    const url = `${repo_url}/security/code-scanning/${_M0MPC13int3Int18to__string_2einner(num, 10)}`;
    return `GitHub code scanning alert [${repo_full}#${_M0MPC13int3Int18to__string_2einner(num, 10)}](${url}): ${action}.`;
  }
  if (event === "push") {
    const _p = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(_M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "pusher")), "name"));
    const _p$2 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(_M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "sender")), "login"));
    const _p$3 = _p$2.length > 0 ? _p$2 : owner;
    const sender = _p.length > 0 ? _p : _p$3;
    const stripped_ref = _M0FP37xmatrix8hub__mbt16domain__policies22gh__strip__ref__prefix(_M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "ref")));
    const ref_name = stripped_ref.length > 0 ? stripped_ref : "repository";
    const commits = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
    const _bind = _M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "commits");
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _arr = _Array._0;
        const lim = _arr.len < 8 ? _arr.len : 8;
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < lim) {
            if (i < 0 || i >= _arr.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(commits, _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_arr.buf[i]));
            _tmp = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
    }
    let count_field;
    _L: {
      _L$2: {
        const _bind$2 = _M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "distinct_size");
        if (_bind$2 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$2;
          const _x = _Some;
          if (_x.$tag === 0) {
            break _L$2;
          } else {
            count_field = _bind$2;
          }
        }
        break _L;
      }
      count_field = _M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "size");
    }
    const count = _M0FP37xmatrix8hub__mbt16domain__policies23json__safe__nonneg__int(count_field);
    const total = count >= 0 ? count : commits.len;
    const compare = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "compare"));
    const ref_link = compare.length > 0 ? `[${ref_name}](${compare})` : ref_name;
    const noun = total === 1 ? "commit" : "commits";
    const lines = new _M0TPB5ArrayGsE([`${sender} pushed ${_M0MPC13int3Int18to__string_2einner(total, 10)} ${noun} to ${ref_link} in [${repo_full}](${repo_url})`], 1);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < commits.len) {
        if (i < 0 || i >= commits.len) {
          $panic();
        }
        const c = commits.buf[i];
        const _p$4 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(c, "id"));
        const _p$5 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(c, "sha"));
        const _p$6 = "unknown";
        const _p$7 = _p$5.length > 0 ? _p$5 : _p$6;
        const id = _p$4.length > 0 ? _p$4 : _p$7;
        const _p$8 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(c, "message"));
        const _p$9 = "Commit";
        const msg_raw = _p$8.length > 0 ? _p$8 : _p$9;
        const msg = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(_M0FP37xmatrix8hub__mbt16domain__policies15first__line__of(msg_raw), 0, 300);
        const curl = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(c, "url"));
        const short_id = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(id, 0, 7);
        const id_part = curl.length > 0 ? `[${short_id}](${curl})` : short_id;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(lines, `- ${id_part} ${msg}`);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (total > commits.len) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(lines, `- ... ${_M0MPC13int3Int18to__string_2einner(total - commits.len | 0, 10)} more commits omitted`);
    }
    return _M0FP37xmatrix8hub__mbt16domain__policies10join__strs(lines, "\n");
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies26gh__is__issue__like__event(event)) {
    const issue = _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "issue"));
    const pull = _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "pull_request"));
    const is_pr = !(pull.size === 0);
    const subject = is_pr ? pull : issue;
    const num = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(subject, "number"));
    const num_suffix = num.length > 0 ? `#${num}` : "";
    const _p = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(subject, "title"));
    const _p$2 = `${repo_full}${num_suffix}`;
    const title = _p.length > 0 ? _p : _p$2;
    const _p$3 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(subject, "html_url"));
    const _p$4 = `https://github.com/${repo_full}`;
    const url = _p$3.length > 0 ? _p$3 : _p$4;
    const _p$5 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "action"));
    const _p$6 = "updated";
    const action = _p$5.length > 0 ? _p$5 : _p$6;
    const _p$7 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(_M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "sender")), "login"));
    const _p$8 = "GitHub";
    const sender = _p$7.length > 0 ? _p$7 : _p$8;
    const _p$9 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(_M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "comment")), "body"));
    const _p$10 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(_M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "review")), "body"));
    const comment_body = _p$9.length > 0 ? _p$9 : _p$10;
    const kind = is_pr || _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(event, "pull_request") ? "pull request" : "issue";
    const head = `${sender} ${action} ${kind} [${repo_full}${num_suffix}](${url}): ${title}`;
    return comment_body.length > 0 ? `${head}\n\n${comment_body}` : head;
  }
  const ev_obj = _M0FP37xmatrix8hub__mbt16domain__policies20gh__operational__obj(event, payload);
  const ev_spaced = _M0FP37xmatrix8hub__mbt16domain__policies34replace__underscores__with__spaces(event);
  const _p = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "name"));
  const _p$2 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "context"));
  const _p$3 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "tag_name"));
  const _p$4 = _p$3.length > 0 ? _p$3 : ev_spaced;
  const _p$5 = _p$2.length > 0 ? _p$2 : _p$4;
  const name = _p.length > 0 ? _p : _p$5;
  const _p$6 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "conclusion"));
  const _p$7 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "state"));
  const _p$8 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "status"));
  const _p$9 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "action"));
  const _p$10 = "updated";
  const _p$11 = _p$9.length > 0 ? _p$9 : _p$10;
  const _p$12 = _p$8.length > 0 ? _p$8 : _p$11;
  const _p$13 = _p$7.length > 0 ? _p$7 : _p$12;
  const state = _p$6.length > 0 ? _p$6 : _p$13;
  const _p$14 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "html_url"));
  const _p$15 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "target_url"));
  const _p$16 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "environment_url"));
  const _p$17 = _p$15.length > 0 ? _p$15 : _p$16;
  const url = _p$14.length > 0 ? _p$14 : _p$17;
  const tail = url.length > 0 ? ` ([details](${url}))` : "";
  return `GitHub ${ev_spaced} ${name} in [${repo_full}](${repo_url}): ${state}${tail}.`;
}
function _M0FP37xmatrix8hub__mbt16domain__policies30github__webhook__message__body(event, payloadJson, owner, repo, repoUrl) {
  const payload = _M0FP37xmatrix8hub__mbt16domain__policies27parse__json__obj__or__empty(payloadJson);
  return _M0FP37xmatrix8hub__mbt16domain__policies28gh__webhook__body__from__obj(event, payload, owner, repo, repoUrl);
}
function _M0FP37xmatrix8hub__mbt16domain__policies40github__repository__webhook__event__spec(event, payloadJson, owner, repo, repoUrl) {
  const payload = _M0FP37xmatrix8hub__mbt16domain__policies27parse__json__obj__or__empty(payloadJson);
  const body = _M0FP37xmatrix8hub__mbt16domain__policies28gh__webhook__body__from__obj(event, payload, owner, repo, repoUrl);
  if (body.length === 0) {
    return undefined;
  }
  const repo_full = `${owner}/${repo}`;
  const repo_key = _M0MPC16string6String9to__lower(repo_full);
  const provider_label = `GitHub · ${repo_full}`;
  const feature = _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__event(event, _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "ref_type")));
  if (event === "code_scanning_alert") {
    const alert = _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "alert"));
    const num = _M0FP37xmatrix8hub__mbt16domain__policies23json__safe__nonneg__int(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(alert, "number"));
    const action = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "action"));
    const url = `${repoUrl}/security/code-scanning/${_M0MPC13int3Int18to__string_2einner(num, 10)}`;
    const resolved = action === "fixed" || action === "closed_by_user";
    const rank = _M0FP37xmatrix8hub__mbt16domain__policies24gh__code__scanning__rank(action);
    return new _M0TP37xmatrix8hub__mbt16domain__policies25MbtGitHubWebhookEventSpec(body, provider_label, resolved ? "resolved" : "alert", `Code scanning alert #${_M0MPC13int3Int18to__string_2einner(num, 10)} · ${_M0FP37xmatrix8hub__mbt16domain__policies34replace__underscores__with__spaces(action)}`, url, [], undefined, `code_scanning_alert:${repo_key}:${_M0MPC13int3Int18to__string_2einner(num, 10)}`, rank >= 0, rank >= 0 ? rank : 0);
  }
  if (event === "release") {
    const rel = _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "release"));
    const rel_id = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(rel, "id"));
    const tag = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(rel, "tag_name"));
    const _p = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(rel, "name"));
    const _p$2 = "release";
    const _p$3 = tag.length > 0 ? tag : _p$2;
    const name = _p.length > 0 ? _p : _p$3;
    const _p$4 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "action"));
    const _p$5 = "updated";
    const action = _p$4.length > 0 ? _p$4 : _p$5;
    const _p$6 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(rel, "html_url"));
    const url = _p$6.length > 0 ? _p$6 : repoUrl;
    const stable_id = rel_id.length > 0 ? rel_id : tag.length > 0 && !_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(tag, "untagged-") ? _M0MPC16string6String9to__lower(tag) : _M0MPC16string6String9to__lower(name);
    const details = tag.length > 0 && (!_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(tag, "untagged-") && !(tag === name)) ? new _M0TPB5ArrayGsE([`Tag: ${tag}`], 1) : new _M0TPB5ArrayGsE([], 0);
    const rank = _M0FP37xmatrix8hub__mbt16domain__policies25gh__release__action__rank(_M0MPC16string6String9to__lower(action));
    return new _M0TP37xmatrix8hub__mbt16domain__policies25MbtGitHubWebhookEventSpec(body, provider_label, feature, `Release ${name} · ${_M0FP37xmatrix8hub__mbt16domain__policies34replace__underscores__with__spaces(action)}`, url, _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(details), undefined, stable_id.length > 0 ? `release:${repo_key}:${stable_id}` : undefined, rank >= 0, rank >= 0 ? rank : 0);
  }
  if (event === "push") {
    const _p = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(_M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "pusher")), "name"));
    const _p$2 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(_M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "sender")), "login"));
    const _p$3 = _p$2.length > 0 ? _p$2 : owner;
    const sender = _p.length > 0 ? _p : _p$3;
    const stripped_ref = _M0FP37xmatrix8hub__mbt16domain__policies22gh__strip__ref__prefix(_M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "ref")));
    const ref_name = stripped_ref.length > 0 ? stripped_ref : "repository";
    const commits = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
    const _bind = _M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "commits");
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _arr = _Array._0;
        const lim = _arr.len < 8 ? _arr.len : 8;
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < lim) {
            if (i < 0 || i >= _arr.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(commits, _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_arr.buf[i]));
            _tmp = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
    }
    let count_field;
    _L: {
      _L$2: {
        const _bind$2 = _M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "distinct_size");
        if (_bind$2 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$2;
          const _x = _Some;
          if (_x.$tag === 0) {
            break _L$2;
          } else {
            count_field = _bind$2;
          }
        }
        break _L;
      }
      count_field = _M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "size");
    }
    const count = _M0FP37xmatrix8hub__mbt16domain__policies23json__safe__nonneg__int(count_field);
    const total = count >= 0 ? count : commits.len;
    const compare = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "compare"));
    const details = new _M0TPB5ArrayGsE([], 0);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < commits.len) {
        if (i < 0 || i >= commits.len) {
          $panic();
        }
        const c = commits.buf[i];
        const _p$4 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(c, "id"));
        const _p$5 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(c, "sha"));
        const _p$6 = "unknown";
        const _p$7 = _p$5.length > 0 ? _p$5 : _p$6;
        const id = _p$4.length > 0 ? _p$4 : _p$7;
        const _p$8 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(c, "message"));
        const _p$9 = "Commit";
        const msg_raw = _p$8.length > 0 ? _p$8 : _p$9;
        const msg = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(_M0FP37xmatrix8hub__mbt16domain__policies15first__line__of(msg_raw), 0, 200);
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(details, `- ${_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(id, 0, 7)} ${msg}`);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (total > commits.len) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(details, `- ... ${_M0MPC13int3Int18to__string_2einner(total - commits.len | 0, 10)} more commits omitted`);
    }
    const noun = total === 1 ? "commit" : "commits";
    return new _M0TP37xmatrix8hub__mbt16domain__policies25MbtGitHubWebhookEventSpec(body, provider_label, feature, `${sender} pushed ${_M0MPC13int3Int18to__string_2einner(total, 10)} ${noun} to ${ref_name}`, compare.length > 0 ? compare : repoUrl, _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(details), undefined, undefined, false, 0);
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies26gh__is__issue__like__event(event)) {
    const issue = _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "issue"));
    const pull = _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "pull_request"));
    const is_pr = !(pull.size === 0);
    const subject = is_pr ? pull : issue;
    const num = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(subject, "number"));
    const num_suffix = num.length > 0 ? `#${num}` : "";
    const _p = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(subject, "title"));
    const _p$2 = `${repo_full}${num_suffix}`;
    const title = _p.length > 0 ? _p : _p$2;
    const _p$3 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(subject, "html_url"));
    const url = _p$3.length > 0 ? _p$3 : repoUrl;
    const _p$4 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "action"));
    const _p$5 = "updated";
    const action = _p$4.length > 0 ? _p$4 : _p$5;
    const _p$6 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(_M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "sender")), "login"));
    const _p$7 = "GitHub";
    const sender = _p$6.length > 0 ? _p$6 : _p$7;
    const _p$8 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(_M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "comment")), "body"));
    const _p$9 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(_M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "review")), "body"));
    const comment_body = _p$8.length > 0 ? _p$8 : _p$9;
    const kind = is_pr || _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(event, "pull_request") ? "pull request" : "issue";
    const plabel = num.length > 0 ? `GitHub · ${repo_full}#${num}` : provider_label;
    return new _M0TP37xmatrix8hub__mbt16domain__policies25MbtGitHubWebhookEventSpec(body, plabel, feature, `${sender} ${action} ${kind} — ${title}`, url, [], comment_body.length > 0 ? _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(comment_body, 0, 600) : undefined, undefined, false, 0);
  }
  const ev_obj = _M0FP37xmatrix8hub__mbt16domain__policies20gh__operational__obj(event, payload);
  const ev_spaced = _M0FP37xmatrix8hub__mbt16domain__policies34replace__underscores__with__spaces(event);
  const _p = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "name"));
  const _p$2 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "context"));
  const _p$3 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "tag_name"));
  const _p$4 = _p$3.length > 0 ? _p$3 : ev_spaced;
  const _p$5 = _p$2.length > 0 ? _p$2 : _p$4;
  const name = _p.length > 0 ? _p : _p$5;
  const _p$6 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "conclusion"));
  const _p$7 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "state"));
  const _p$8 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "status"));
  const _p$9 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "action"));
  const _p$10 = "updated";
  const _p$11 = _p$9.length > 0 ? _p$9 : _p$10;
  const _p$12 = _p$8.length > 0 ? _p$8 : _p$11;
  const _p$13 = _p$7.length > 0 ? _p$7 : _p$12;
  const state = _p$6.length > 0 ? _p$6 : _p$13;
  const _p$14 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "html_url"));
  const _p$15 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "target_url"));
  const _p$16 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "environment_url"));
  const _p$17 = _p$16.length > 0 ? _p$16 : repoUrl;
  const _p$18 = _p$15.length > 0 ? _p$15 : _p$17;
  const url = _p$14.length > 0 ? _p$14 : _p$18;
  let stateful_id;
  if (event === "deployment_status") {
    const _p$19 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(_M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(payload, "deployment")), "id"));
    const _p$20 = _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "id"));
    stateful_id = _p$19.length > 0 ? _p$19 : _p$20;
  } else {
    stateful_id = event === "workflow_run" || (event === "check_run" || (event === "check_suite" || event === "deployment")) ? _M0FP37xmatrix8hub__mbt16domain__policies10json__text(_M0FP37xmatrix8hub__mbt16domain__policies16json__obj__field(ev_obj, "id")) : "";
  }
  const fact_entity = event === "deployment_status" ? "deployment" : event;
  const fact_key = stateful_id.length > 0 ? `${fact_entity}:${repo_key}:${stateful_id}` : undefined;
  const rank = fact_key === undefined ? -1 : _M0FP37xmatrix8hub__mbt16domain__policies29gh__operational__status__rank(_M0MPC16string6String9to__lower(state));
  return new _M0TP37xmatrix8hub__mbt16domain__policies25MbtGitHubWebhookEventSpec(body, provider_label, feature, `${ev_spaced} ${name} · ${_M0FP37xmatrix8hub__mbt16domain__policies34replace__underscores__with__spaces(state)}`, url, [], undefined, fact_key, rank >= 0, rank >= 0 ? rank : 0);
}
function _M0FP37xmatrix8hub__mbt16domain__policies23is__hex__sha__7__to__40(s) {
  const len = s.length;
  if (len < 7 || len > 40) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (!_M0FP37xmatrix8hub__mbt16domain__policies13is__hex__char(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies20find__word__hex__sha(s) {
  const len = s.length;
  let i = 0;
  while (true) {
    if (i < len) {
      let _tmp;
      const _tmp$2 = i;
      if (_M0FP37xmatrix8hub__mbt16domain__policies13is__hex__char(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob())) {
        _tmp = _M0FP37xmatrix8hub__mbt16domain__policies22gh__is__word__boundary(s, i);
      } else {
        _tmp = false;
      }
      if (_tmp) {
        const start = i;
        while (true) {
          let _tmp$3;
          if (i < len) {
            const _tmp$4 = i;
            _tmp$3 = _M0FP37xmatrix8hub__mbt16domain__policies13is__hex__char(_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob());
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
        const run_len = i - start | 0;
        if (run_len >= 7 && (run_len <= 40 && _M0FP37xmatrix8hub__mbt16domain__policies22gh__is__word__boundary(s, i))) {
          return _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(s, start, start + 7 | 0));
        }
      } else {
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies22has__release__tag__ref(s) {
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      _L: {
        let ok_prefix;
        if (i === 0) {
          ok_prefix = true;
        } else {
          const _tmp$2 = i - 1 | 0;
          const prev = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
          ok_prefix = prev === 45 || prev === 47;
        }
        if (!ok_prefix) {
          break _L;
        }
        let p = i;
        if (p < len) {
          const _tmp$2 = p;
          const c = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
          if (c === 118 || c === 86) {
            p = p + 1 | 0;
          }
        }
        const d1 = p;
        while (true) {
          let _tmp$2;
          if (p < len) {
            const _tmp$3 = p;
            const _p = _tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob();
            _tmp$2 = _p >= 48 && _p <= 57;
          } else {
            _tmp$2 = false;
          }
          if (_tmp$2) {
            p = p + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$2;
        if (p === d1) {
          _tmp$2 = true;
        } else {
          let _tmp$3;
          if (p >= len) {
            _tmp$3 = true;
          } else {
            const _tmp$4 = p;
            _tmp$3 = (_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) !== 46;
          }
          _tmp$2 = _tmp$3;
        }
        if (_tmp$2) {
          break _L;
        }
        p = p + 1 | 0;
        const d2 = p;
        while (true) {
          let _tmp$3;
          if (p < len) {
            const _tmp$4 = p;
            const _p = _tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob();
            _tmp$3 = _p >= 48 && _p <= 57;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            p = p + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$3;
        if (p === d2) {
          _tmp$3 = true;
        } else {
          let _tmp$4;
          if (p >= len) {
            _tmp$4 = true;
          } else {
            const _tmp$5 = p;
            _tmp$4 = (_tmp$5 >>> 0 < s.length ? s.charCodeAt(_tmp$5) : $oob()) !== 46;
          }
          _tmp$3 = _tmp$4;
        }
        if (_tmp$3) {
          break _L;
        }
        p = p + 1 | 0;
        const d3 = p;
        while (true) {
          let _tmp$4;
          if (p < len) {
            const _tmp$5 = p;
            const _p = _tmp$5 >>> 0 < s.length ? s.charCodeAt(_tmp$5) : $oob();
            _tmp$4 = _p >= 48 && _p <= 57;
          } else {
            _tmp$4 = false;
          }
          if (_tmp$4) {
            p = p + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (p > d3) {
          return true;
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
function _M0FP37xmatrix8hub__mbt16domain__policies38commit__group__sha__for__workflow__run(headSha, headBranch, defaultBranch, displayTitle, event, hasPullRequests) {
  if (hasPullRequests) {
    return undefined;
  }
  let raw_sha;
  if (headSha === undefined) {
    raw_sha = "";
  } else {
    const _Some = headSha;
    const _s = _Some;
    raw_sha = _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_s));
  }
  if (!_M0FP37xmatrix8hub__mbt16domain__policies23is__hex__sha__7__to__40(raw_sha)) {
    return undefined;
  }
  const valid_sha = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(raw_sha, 0, 7);
  let ev;
  if (event === undefined) {
    ev = "";
  } else {
    const _Some = event;
    const _e = _Some;
    ev = _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_e));
  }
  if (ev === "push" || (ev === "release" || (ev === "deployment" || ev === "merge_group"))) {
    return valid_sha;
  }
  if (ev === "workflow_dispatch") {
    let title;
    if (displayTitle === undefined) {
      title = "";
    } else {
      const _Some = displayTitle;
      const _t = _Some;
      title = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_t);
    }
    const _bind = _M0FP37xmatrix8hub__mbt16domain__policies20find__word__hex__sha(title);
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _tsha = _Some;
      return _tsha;
    }
    let branch;
    if (headBranch === undefined) {
      branch = "";
    } else {
      const _Some = headBranch;
      const _b = _Some;
      branch = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_b);
    }
    let def_branch;
    if (defaultBranch === undefined) {
      def_branch = "main";
    } else {
      const _Some = defaultBranch;
      const _d = _Some;
      def_branch = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_d);
    }
    if (branch.length > 0 && (!(branch === def_branch) && _M0FP37xmatrix8hub__mbt16domain__policies22has__release__tag__ref(branch))) {
      return valid_sha;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies34github__subscription__block__token(messageId) {
  if (messageId === undefined) {
    return undefined;
  } else {
    const _Some = messageId;
    const _raw = _Some;
    const t = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_raw);
    return t.length === 0 || t.length > 200 ? undefined : `block:${t}`;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies40github__subscription__block__message__id(stored) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < stored.length) {
      const val = i >>> 0 < stored.length ? stored[i] : $oob();
      if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(val, "block:")) {
        const id = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies10slice__str(val, 6, val.length));
        if (id.length > 0 && id.length <= 200) {
          return id;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies33workflow__run__conclusion__status(conclusion) {
  const norm = _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(conclusion));
  return norm === "success" || (norm === "skipped" || norm === "neutral") ? "passed" : norm === "cancelled" ? "cancelled" : "failed";
}
function _M0FP37xmatrix8hub__mbt16domain__policies17earliest__iso__ts(a, b) {
  let a_ms;
  if (a === undefined) {
    a_ms = 0 / 0;
  } else {
    const _Some = a;
    const _s = _Some;
    a_ms = _M0FP37xmatrix8hub__mbt16domain__policies25parse__iso__timestamp__ms(_s);
  }
  let b_ms;
  if (b === undefined) {
    b_ms = 0 / 0;
  } else {
    const _Some = b;
    const _s = _Some;
    b_ms = _M0FP37xmatrix8hub__mbt16domain__policies25parse__iso__timestamp__ms(_s);
  }
  const a_ok = _M0FP37xmatrix8hub__mbt16domain__policies18is__finite__double(a_ms);
  const b_ok = _M0FP37xmatrix8hub__mbt16domain__policies18is__finite__double(b_ms);
  return a_ok && b_ok ? (a_ms <= b_ms ? a : b) : a_ok ? a : b_ok ? b : undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(obj, key) {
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
        return _s.length > 0 ? _s : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(obj, key) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      return _String._0;
    } else {
      return "";
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(obj, key) {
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
        return { _0: true, _1: _n };
      } else {
        break _L;
      }
    }
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies14json__num__optN5tupleS4734;
}
function _M0FP37xmatrix8hub__mbt16domain__policies15same__actor__ci(a, b) {
  return _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(a)) === _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(b));
}
function _M0FP37xmatrix8hub__mbt16domain__policies16clone__json__obj(m) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(m);
  while (true) {
    const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$2 === undefined) {
      break;
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _v);
      continue;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt16domain__policies29upsert__pending__review__json(existing, entry) {
  const e_id = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(entry, "id");
  const e_kind = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(entry, "kind");
  const e_actor = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(entry, "actor");
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(entry, "commentId");
  const _has_cid = _bind._0;
  const _e_cid = _bind._1;
  const e_tid = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(entry, "threadId");
  let match_idx = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < existing.len) {
      if (i < 0 || i >= existing.len) {
        $panic();
      }
      const item = existing.buf[i];
      const _bind$2 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(item, "commentId");
      const _ihas_cid = _bind$2._0;
      const _icid = _bind$2._1;
      const itid = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(item, "threadId");
      let matched;
      if (_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(item, "id") === e_id) {
        matched = true;
      } else {
        let _tmp$2;
        if (_has_cid && (_ihas_cid && _icid === _e_cid)) {
          _tmp$2 = true;
        } else {
          let _tmp$3;
          let _tmp$4;
          if (e_tid === undefined) {
            _tmp$4 = false;
          } else {
            const _Some = e_tid;
            const _a = _Some;
            if (itid === undefined) {
              _tmp$4 = false;
            } else {
              const _Some$2 = itid;
              const _b = _Some$2;
              _tmp$4 = _a === _b;
            }
          }
          if (_tmp$4) {
            _tmp$3 = true;
          } else {
            _tmp$3 = e_kind === "changes_requested" && (_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(item, "kind") === "changes_requested" && _M0FP37xmatrix8hub__mbt16domain__policies15same__actor__ci(_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(item, "actor"), e_actor));
          }
          _tmp$2 = _tmp$3;
        }
        matched = _tmp$2;
      }
      if (matched) {
        match_idx = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  if (match_idx >= 0) {
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < existing.len) {
        if (i === match_idx) {
          if (i < 0 || i >= existing.len) {
            $panic();
          }
          const merged = _M0FP37xmatrix8hub__mbt16domain__policies16clone__json__obj(existing.buf[i]);
          const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(entry);
          while (true) {
            const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
            if (_bind$2 === undefined) {
              break;
            } else {
              const _Some = _bind$2;
              const _x = _Some;
              const _k = _x._0;
              const _v = _x._1;
              _M0MPB3Map3setGsRPC14json4JsonE(merged, _k, _v);
              continue;
            }
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, merged);
        } else {
          if (i < 0 || i >= existing.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, existing.buf[i]);
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out;
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < existing.len) {
      if (i < 0 || i >= existing.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, existing.buf[i]);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, entry);
  if (out.len > 20) {
    const trimmed = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
    let _tmp$3 = out.len - 20 | 0;
    while (true) {
      const i = _tmp$3;
      if (i < out.len) {
        if (i < 0 || i >= out.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(trimmed, out.buf[i]);
        _tmp$3 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return trimmed;
  } else {
    return out;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies29build__review__comment__entry(id, upd, comment_id_key) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(m, "id", new _M0DTPC14json4Json6String(id));
  const _p = "review_comment";
  _M0MPB3Map3setGsRPC14json4JsonE(m, "kind", new _M0DTPC14json4Json6String(_p));
  const _p$2 = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "actor"));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "actor", new _M0DTPC14json4Json6String(_p$2));
  const summ = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "summary"));
  const _p$3 = summ.length > 0 ? summ : "行内审查意见";
  _M0MPB3Map3setGsRPC14json4JsonE(m, "summary", new _M0DTPC14json4Json6String(_p$3));
  const _bind$2 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(upd, comment_id_key);
  const _has_cid = _bind$2._0;
  const _cid = _bind$2._1;
  if (_has_cid) {
    const _p$4 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "commentId", new _M0DTPC14json4Json6Number(_cid, _p$4));
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(upd, "reviewId");
  const _has_rid = _bind$3._0;
  const _rid = _bind$3._1;
  if (_has_rid) {
    const _p$4 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "reviewId", new _M0DTPC14json4Json6Number(_rid, _p$4));
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "threadId");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "threadId", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$5 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "path");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "path", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$6 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(upd, "line");
  const _has_ln = _bind$6._0;
  const _ln = _bind$6._1;
  if (_has_ln) {
    const _p$4 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "line", new _M0DTPC14json4Json6Number(_ln, _p$4));
  }
  const _bind$7 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "commentUrl");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "url", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$8 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "createdAt");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "createdAt", new _M0DTPC14json4Json6String(_v));
  }
  return m;
}
function _M0FP37xmatrix8hub__mbt16domain__policies24pending__array__to__json(items) {
  const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < items.len) {
      if (i < 0 || i >= items.len) {
        $panic();
      }
      const _p = items.buf[i];
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(arr, new _M0DTPC14json4Json6Object(_p));
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPC14json4Json5Array(arr);
}
function _M0FP37xmatrix8hub__mbt16domain__policies31prepare__pr__status__transition(priorJson, updateJson) {
  let prior;
  if (priorJson === undefined) {
    const _bind = [];
    prior = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  } else {
    const _Some = priorJson;
    const _raw = _Some;
    prior = _M0FP37xmatrix8hub__mbt16domain__policies27parse__json__obj__or__empty(_raw);
  }
  const upd = _M0FP37xmatrix8hub__mbt16domain__policies27parse__json__obj__or__empty(updateJson);
  const kind = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "kind");
  const _p = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(prior, "state");
  const _p$2 = "open";
  const prior_state = _p.length > 0 ? _p : _p$2;
  const prior_review = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(prior, "reviewState");
  const upd_title = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "title"));
  const title = upd_title.length > 0 ? upd_title : _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(prior, "title");
  const _bind = [];
  const base = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p$3 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "repository");
  _M0MPB3Map3setGsRPC14json4JsonE(base, "repository", new _M0DTPC14json4Json6String(_p$3));
  const _bind$2 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(upd, "number");
  const _num_val = _bind$2._1;
  const _p$4 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(base, "number", new _M0DTPC14json4Json6Number(_num_val, _p$4));
  const _p$5 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "url");
  _M0MPB3Map3setGsRPC14json4JsonE(base, "url", new _M0DTPC14json4Json6String(_p$5));
  const _p$6 = "status";
  _M0MPB3Map3setGsRPC14json4JsonE(base, "event", new _M0DTPC14json4Json6String(_p$6));
  _M0MPB3Map3setGsRPC14json4JsonE(base, "state", new _M0DTPC14json4Json6String(prior_state));
  if (title === undefined) {
  } else {
    const _Some = title;
    const _t = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(base, "title", new _M0DTPC14json4Json6String(_t));
  }
  if (prior_review === undefined) {
  } else {
    const _Some = prior_review;
    const _r = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(base, "reviewState", new _M0DTPC14json4Json6String(_r));
  }
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(prior, "latestCi");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _ci = _Object._0;
      _M0MPB3Map3setGsRPC14json4JsonE(base, "latestCi", new _M0DTPC14json4Json6Object(_ci));
    }
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(prior, "mergeCommitSha");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(base, "mergeCommitSha", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$5 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(prior, "releaseLabel");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(base, "releaseLabel", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$6 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(prior, "lastAlertedCiSha");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(base, "lastAlertedCiSha", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$7 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(prior, "lastCiState");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(base, "lastCiState", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$8 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(prior, "actor");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(base, "actor", new _M0DTPC14json4Json6String(_v));
  }
  const prior_pending = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind$9 = _M0MPB3Map3getGsRPC14json4JsonE(prior, "pendingReviews");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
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
          const _bind$10 = _arr.buf[i];
          if (_bind$10.$tag === 6) {
            const _Object = _bind$10;
            const _m = _Object._0;
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(prior_pending, _m);
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  if (prior_pending.len > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(base, "pendingReviews", _M0FP37xmatrix8hub__mbt16domain__policies24pending__array__to__json(prior_pending));
  }
  const _bind$10 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(prior, "resolvedReviewCount");
  const _has_res = _bind$10._0;
  const _res_d = _bind$10._1;
  const prior_resolved = _has_res && _res_d > 0 ? _M0MPC16double6Double7to__int(_res_d) : 0;
  if (prior_resolved > 0) {
    const _p$7 = prior_resolved + 0;
    const _p$8 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(base, "resolvedReviewCount", new _M0DTPC14json4Json6Number(_p$7, _p$8));
  }
  let is_failure = false;
  let same_sha = false;
  let merged = false;
  let pending_count = prior_pending.len;
  let explicit_review = undefined;
  let has_pending_update = false;
  let sha_out = "";
  switch (kind) {
    case "subscribed": {
      break;
    }
    case "ci_running": {
      const sha = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "sha")), 0, 7);
      sha_out = sha;
      const prior_ci = _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0MPB3Map3getGsRPC14json4JsonE(base, "latestCi"));
      const prior_started = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(prior_ci, "sha") === sha && _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(prior_ci, "state") === "running" ? _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(prior_ci, "startedAt") : undefined;
      const started_at = _M0FP37xmatrix8hub__mbt16domain__policies17earliest__iso__ts(prior_started, _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "startedAt"));
      const _bind$11 = [];
      const ci = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(ci, "sha", new _M0DTPC14json4Json6String(sha));
      const _p$7 = "running";
      _M0MPB3Map3setGsRPC14json4JsonE(ci, "state", new _M0DTPC14json4Json6String(_p$7));
      if (started_at === undefined) {
      } else {
        const _Some = started_at;
        const _ts = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(ci, "startedAt", new _M0DTPC14json4Json6String(_ts));
      }
      _M0MPB3Map3setGsRPC14json4JsonE(base, "latestCi", new _M0DTPC14json4Json6Object(ci));
      break;
    }
    case "ci_settled": {
      const sha$2 = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "sha")), 0, 7);
      sha_out = sha$2;
      const verdict = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "verdict");
      is_failure = verdict === "failed";
      const _bind$12 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(base, "lastAlertedCiSha");
      let _tmp;
      if (_bind$12 === undefined) {
        _tmp = false;
      } else {
        const _Some = _bind$12;
        const _prev = _Some;
        _tmp = _prev === sha$2;
      }
      same_sha = _tmp;
      const prior_ci$2 = _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0MPB3Map3getGsRPC14json4JsonE(base, "latestCi"));
      const started_at$2 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(prior_ci$2, "sha") === sha$2 ? _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(prior_ci$2, "startedAt") : undefined;
      const _bind$13 = [];
      const ci$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$13, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(ci$2, "sha", new _M0DTPC14json4Json6String(sha$2));
      _M0MPB3Map3setGsRPC14json4JsonE(ci$2, "state", new _M0DTPC14json4Json6String(verdict));
      const _bind$14 = _M0MPB3Map3getGsRPC14json4JsonE(upd, "failed");
      if (_bind$14 === undefined) {
      } else {
        const _Some = _bind$14;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          const _arr = _Array._0;
          if (_arr.len > 0) {
            const lim = _arr.len < 10 ? _arr.len : 10;
            const clipped = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
            let _tmp$2 = 0;
            while (true) {
              const k = _tmp$2;
              if (k < lim) {
                if (k < 0 || k >= _arr.len) {
                  $panic();
                }
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(clipped, _arr.buf[k]);
                _tmp$2 = k + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            _M0MPB3Map3setGsRPC14json4JsonE(ci$2, "failed", new _M0DTPC14json4Json5Array(clipped));
          }
        }
      }
      const _bind$15 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(upd, "more");
      const _has_more = _bind$15._0;
      const _more_d = _bind$15._1;
      if (_has_more && _more_d > 0) {
        const _p$8 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(ci$2, "more", new _M0DTPC14json4Json6Number(_more_d, _p$8));
      }
      if (started_at$2 === undefined) {
      } else {
        const _Some = started_at$2;
        const _ts = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(ci$2, "startedAt", new _M0DTPC14json4Json6String(_ts));
      }
      const _bind$16 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "settledAt");
      if (_bind$16 === undefined) {
      } else {
        const _Some = _bind$16;
        const _ts = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(ci$2, "settledAt", new _M0DTPC14json4Json6String(_ts));
      }
      _M0MPB3Map3setGsRPC14json4JsonE(base, "latestCi", new _M0DTPC14json4Json6Object(ci$2));
      _M0MPB3Map3setGsRPC14json4JsonE(base, "lastCiState", new _M0DTPC14json4Json6String(verdict));
      break;
    }
    case "review": {
      has_pending_update = true;
      explicit_review = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "reviewState");
      break;
    }
    case "review_changes_requested": {
      const actor = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "actor"));
      const _bind$17 = [];
      const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$17, 0, 0), undefined);
      const _p$8 = `review:${_M0MPC16string6String9to__lower(actor)}`;
      _M0MPB3Map3setGsRPC14json4JsonE(entry, "id", new _M0DTPC14json4Json6String(_p$8));
      const _p$9 = "changes_requested";
      _M0MPB3Map3setGsRPC14json4JsonE(entry, "kind", new _M0DTPC14json4Json6String(_p$9));
      _M0MPB3Map3setGsRPC14json4JsonE(entry, "actor", new _M0DTPC14json4Json6String(actor));
      const summ = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "summary"));
      const _p$10 = summ.length > 0 ? summ : "请求修改";
      _M0MPB3Map3setGsRPC14json4JsonE(entry, "summary", new _M0DTPC14json4Json6String(_p$10));
      const _bind$18 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(upd, "reviewId");
      const _has_rid = _bind$18._0;
      const _rid = _bind$18._1;
      if (_has_rid) {
        const _p$11 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "reviewId", new _M0DTPC14json4Json6Number(_rid, _p$11));
      }
      const _bind$19 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "reviewUrl");
      if (_bind$19 === undefined) {
      } else {
        const _Some = _bind$19;
        const _u = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "url", new _M0DTPC14json4Json6String(_u));
      }
      const _bind$20 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "createdAt");
      if (_bind$20 === undefined) {
      } else {
        const _Some = _bind$20;
        const _ts = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(entry, "createdAt", new _M0DTPC14json4Json6String(_ts));
      }
      const updated = _M0FP37xmatrix8hub__mbt16domain__policies29upsert__pending__review__json(prior_pending, entry);
      _M0MPB3Map3setGsRPC14json4JsonE(base, "pendingReviews", _M0FP37xmatrix8hub__mbt16domain__policies24pending__array__to__json(updated));
      pending_count = updated.len;
      explicit_review = _M0FP37xmatrix8hub__mbt16domain__policies31prepare__pr__status__transitionN6constrS4824;
      has_pending_update = true;
      break;
    }
    case "review_approved": {
      const actor$2 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "actor");
      const remaining = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < prior_pending.len) {
          if (i < 0 || i >= prior_pending.len) {
            $panic();
          }
          if (!_M0FP37xmatrix8hub__mbt16domain__policies15same__actor__ci(_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(prior_pending.buf[i], "actor"), actor$2)) {
            if (i < 0 || i >= prior_pending.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(remaining, prior_pending.buf[i]);
          }
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const cleared = prior_pending.len - remaining.len | 0;
      _M0MPB3Map3setGsRPC14json4JsonE(base, "pendingReviews", _M0FP37xmatrix8hub__mbt16domain__policies24pending__array__to__json(remaining));
      const _p$11 = (prior_resolved + cleared | 0) + 0;
      const _p$12 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(base, "resolvedReviewCount", new _M0DTPC14json4Json6Number(_p$11, _p$12));
      pending_count = remaining.len;
      explicit_review = _M0FP37xmatrix8hub__mbt16domain__policies31prepare__pr__status__transitionN6constrS4825;
      has_pending_update = true;
      break;
    }
    case "review_dismissed": {
      const actor$3 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "actor");
      const _bind$21 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(upd, "reviewId");
      const _has_rid$2 = _bind$21._0;
      const _rid$2 = _bind$21._1;
      const remaining$2 = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
      let _tmp$3 = 0;
      while (true) {
        const i = _tmp$3;
        if (i < prior_pending.len) {
          _L: {
            if (i < 0 || i >= prior_pending.len) {
              $panic();
            }
            const item = prior_pending.buf[i];
            const _bind$22 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(item, "reviewId");
            const _ihas_rid = _bind$22._0;
            const _irid = _bind$22._1;
            if (_has_rid$2 && (_ihas_rid && _irid === _rid$2)) {
              break _L;
            }
            if (_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(item, "kind") === "changes_requested" && _M0FP37xmatrix8hub__mbt16domain__policies15same__actor__ci(_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(item, "actor"), actor$3)) {
              break _L;
            }
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(remaining$2, item);
            break _L;
          }
          _tmp$3 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const cleared$2 = prior_pending.len - remaining$2.len | 0;
      _M0MPB3Map3setGsRPC14json4JsonE(base, "pendingReviews", _M0FP37xmatrix8hub__mbt16domain__policies24pending__array__to__json(remaining$2));
      const _p$13 = (prior_resolved + cleared$2 | 0) + 0;
      const _p$14 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(base, "resolvedReviewCount", new _M0DTPC14json4Json6Number(_p$13, _p$14));
      pending_count = remaining$2.len;
      has_pending_update = true;
      break;
    }
    case "review_comment_opened": {
      const tid = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "threadId");
      const _bind$22 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(upd, "commentId");
      const _cid = _bind$22._1;
      let id;
      if (tid === undefined) {
        id = `comment:${_M0MPC13int3Int18to__string_2einner(_M0MPC16double6Double7to__int(_cid), 10)}`;
      } else {
        const _Some = tid;
        const _t = _Some;
        id = `thread:${_t}`;
      }
      const entry$2 = _M0FP37xmatrix8hub__mbt16domain__policies29build__review__comment__entry(id, upd, "commentId");
      const updated$2 = _M0FP37xmatrix8hub__mbt16domain__policies29upsert__pending__review__json(prior_pending, entry$2);
      _M0MPB3Map3setGsRPC14json4JsonE(base, "pendingReviews", _M0FP37xmatrix8hub__mbt16domain__policies24pending__array__to__json(updated$2));
      pending_count = updated$2.len;
      has_pending_update = true;
      break;
    }
    case "review_comment_edited": {
      const _bind$23 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(upd, "commentId");
      const _cid$2 = _bind$23._1;
      const new_summ = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "summary"));
      const updated$3 = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
      let _tmp$4 = 0;
      while (true) {
        const i = _tmp$4;
        if (i < prior_pending.len) {
          if (i < 0 || i >= prior_pending.len) {
            $panic();
          }
          const item = prior_pending.buf[i];
          const _bind$24 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(item, "commentId");
          const _ihas_cid = _bind$24._0;
          const _icid = _bind$24._1;
          if (_ihas_cid && _icid === _cid$2) {
            const copy = _M0FP37xmatrix8hub__mbt16domain__policies16clone__json__obj(item);
            if (new_summ.length > 0) {
              _M0MPB3Map3setGsRPC14json4JsonE(copy, "summary", new _M0DTPC14json4Json6String(new_summ));
            }
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(updated$3, copy);
          } else {
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(updated$3, item);
          }
          _tmp$4 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPB3Map3setGsRPC14json4JsonE(base, "pendingReviews", _M0FP37xmatrix8hub__mbt16domain__policies24pending__array__to__json(updated$3));
      pending_count = updated$3.len;
      has_pending_update = true;
      break;
    }
    case "review_comment_deleted": {
      const _bind$24 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(upd, "commentId");
      const _cid$3 = _bind$24._1;
      const remaining$3 = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
      let _tmp$5 = 0;
      while (true) {
        const i = _tmp$5;
        if (i < prior_pending.len) {
          if (i < 0 || i >= prior_pending.len) {
            $panic();
          }
          const _bind$25 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(prior_pending.buf[i], "commentId");
          const _ihas_cid = _bind$25._0;
          const _icid = _bind$25._1;
          if (!(_ihas_cid && _icid === _cid$3)) {
            if (i < 0 || i >= prior_pending.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(remaining$3, prior_pending.buf[i]);
          }
          _tmp$5 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const cleared$3 = prior_pending.len - remaining$3.len | 0;
      _M0MPB3Map3setGsRPC14json4JsonE(base, "pendingReviews", _M0FP37xmatrix8hub__mbt16domain__policies24pending__array__to__json(remaining$3));
      const _p$15 = (prior_resolved + cleared$3 | 0) + 0;
      const _p$16 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(base, "resolvedReviewCount", new _M0DTPC14json4Json6Number(_p$15, _p$16));
      pending_count = remaining$3.len;
      has_pending_update = true;
      break;
    }
    case "review_thread_resolved": {
      const tid$2 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "threadId");
      const _bind$25 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(upd, "rootCommentId");
      const _has_rcid = _bind$25._0;
      const _rcid = _bind$25._1;
      const remaining$4 = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
      let _tmp$6 = 0;
      while (true) {
        const i = _tmp$6;
        if (i < prior_pending.len) {
          if (i < 0 || i >= prior_pending.len) {
            $panic();
          }
          const item = prior_pending.buf[i];
          const iid = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(item, "id");
          const itid = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(item, "threadId");
          const _bind$26 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(item, "commentId");
          const _ihas_cid = _bind$26._0;
          const _icid = _bind$26._1;
          let drop_by_tid;
          if (tid$2 === undefined) {
            drop_by_tid = false;
          } else {
            const _Some = tid$2;
            const _t = _Some;
            let _tmp$7;
            if (itid === undefined) {
              _tmp$7 = false;
            } else {
              const _Some$2 = itid;
              const _it = _Some$2;
              _tmp$7 = _it === _t;
            }
            if (_tmp$7) {
              drop_by_tid = true;
            } else {
              drop_by_tid = iid === `thread:${_t}`;
            }
          }
          const drop_by_rcid = _has_rcid && (_ihas_cid && _icid === _rcid || iid === `comment:${_M0MPC13int3Int18to__string_2einner(_M0MPC16double6Double7to__int(_rcid), 10)}`);
          if (!drop_by_tid && !drop_by_rcid) {
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(remaining$4, item);
          }
          _tmp$6 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const cleared$4 = prior_pending.len - remaining$4.len | 0;
      _M0MPB3Map3setGsRPC14json4JsonE(base, "pendingReviews", _M0FP37xmatrix8hub__mbt16domain__policies24pending__array__to__json(remaining$4));
      const _p$17 = (prior_resolved + cleared$4 | 0) + 0;
      const _p$18 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(base, "resolvedReviewCount", new _M0DTPC14json4Json6Number(_p$17, _p$18));
      pending_count = remaining$4.len;
      has_pending_update = true;
      break;
    }
    case "review_thread_unresolved": {
      const tid$3 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "threadId");
      const _bind$26 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(upd, "rootCommentId");
      const _has_rcid$2 = _bind$26._0;
      const _rcid$2 = _bind$26._1;
      const actor$4 = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "actor"));
      let id$2;
      if (tid$3 === undefined) {
        id$2 = _has_rcid$2 ? `comment:${_M0MPC13int3Int18to__string_2einner(_M0MPC16double6Double7to__int(_rcid$2), 10)}` : `review:${_M0MPC16string6String9to__lower(actor$4)}`;
      } else {
        const _Some = tid$3;
        const _t = _Some;
        id$2 = `thread:${_t}`;
      }
      const entry$3 = _M0FP37xmatrix8hub__mbt16domain__policies29build__review__comment__entry(id$2, upd, "rootCommentId");
      const updated$4 = _M0FP37xmatrix8hub__mbt16domain__policies29upsert__pending__review__json(prior_pending, entry$3);
      _M0MPB3Map3setGsRPC14json4JsonE(base, "pendingReviews", _M0FP37xmatrix8hub__mbt16domain__policies24pending__array__to__json(updated$4));
      pending_count = updated$4.len;
      has_pending_update = true;
      break;
    }
    case "closed": {
      merged = _M0FP37xmatrix8hub__mbt16domain__policies15json__bool__val(upd, "merged");
      _M0MPB3Map6removeGsRPC14json4JsonE(base, "pendingReviews");
      const _bind$27 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "actor");
      if (_bind$27 === undefined) {
      } else {
        const _Some = _bind$27;
        const _a = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(base, "actor", new _M0DTPC14json4Json6String(_a));
      }
      const _bind$28 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "mergeCommitSha");
      if (_bind$28 === undefined) {
      } else {
        const _Some = _bind$28;
        const _s = _Some;
        const _p$19 = _M0MPC16string6String9to__lower(_M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_s));
        _M0MPB3Map3setGsRPC14json4JsonE(base, "mergeCommitSha", new _M0DTPC14json4Json6String(_p$19));
      }
      break;
    }
    case "released": {
      const label = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "releaseLabel");
      const _bind$29 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(base, "releaseLabel");
      let combined;
      if (_bind$29 === undefined) {
        combined = label;
      } else {
        const _Some = _bind$29;
        const _prev = _Some;
        combined = !_M0FP37xmatrix8hub__mbt16domain__policies13str__contains(_prev, label) ? `${_prev}, ${label}` : label;
      }
      _M0MPB3Map6removeGsRPC14json4JsonE(base, "pendingReviews");
      const _p$19 = "released";
      _M0MPB3Map3setGsRPC14json4JsonE(base, "state", new _M0DTPC14json4Json6String(_p$19));
      _M0MPB3Map3setGsRPC14json4JsonE(base, "releaseLabel", new _M0DTPC14json4Json6String(combined));
      break;
    }
  }
  return new _M0TP37xmatrix8hub__mbt16domain__policies19MbtPrTransitionPrep(kind, prior_state, prior_review, is_failure, same_sha, merged, pending_count, explicit_review, has_pending_update, sha_out, _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(base), false, 0, undefined));
}
function _M0FP37xmatrix8hub__mbt16domain__policies32finalize__pr__status__transition(draftFactJson, nextState, hasPendingReviewsUpdate, effectivePendingCount, nextReviewState, shouldAlertFailure, alertSha) {
  const fact = _M0FP37xmatrix8hub__mbt16domain__policies27parse__json__obj__or__empty(draftFactJson);
  if (nextState.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(fact, "state", new _M0DTPC14json4Json6String(nextState));
  }
  if (shouldAlertFailure && alertSha.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(fact, "lastAlertedCiSha", new _M0DTPC14json4Json6String(alertSha));
  }
  if (hasPendingReviewsUpdate) {
    _M0MPB3Map6removeGsRPC14json4JsonE(fact, "reviewState");
    if (nextReviewState === undefined) {
    } else {
      const _Some = nextReviewState;
      const _rs = _Some;
      if (_rs.length > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(fact, "reviewState", new _M0DTPC14json4Json6String(_rs));
      }
    }
    if (effectivePendingCount <= 0) {
      _M0MPB3Map6removeGsRPC14json4JsonE(fact, "pendingReviews");
    }
    const _bind = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(fact, "resolvedReviewCount");
    const _has_res = _bind._0;
    const _res_d = _bind._1;
    if (!_has_res || _res_d <= 0) {
      _M0MPB3Map6removeGsRPC14json4JsonE(fact, "resolvedReviewCount");
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(fact), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt16domain__policies27upsert__workflow__run__json(runs, entry) {
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(entry, "runId");
  const _entry_id = _bind._1;
  let idx = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < runs.len) {
      if (i < 0 || i >= runs.len) {
        $panic();
      }
      const _bind$2 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(runs.buf[i], "runId");
      const _cid = _bind$2._1;
      if (_cid === _entry_id) {
        idx = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(entry, "attempt");
  const _has_att = _bind$2._0;
  const _att_d = _bind$2._1;
  const attempt = _has_att ? _M0MPC16double6Double7to__int(_att_d) : 1;
  let prior_attempt;
  let prior_status;
  let prior_started;
  _L: {
    if (idx >= 0) {
      const _bind$3 = idx;
      if (_bind$3 < 0 || _bind$3 >= runs.len) {
        $panic();
      }
      const p = runs.buf[_bind$3];
      const _bind$4 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(p, "attempt");
      const _ph = _bind$4._0;
      const _pa = _bind$4._1;
      prior_attempt = _ph ? _M0MPC16double6Double7to__int(_pa) : 1;
      prior_status = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(p, "status");
      prior_started = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(p, "startedAt");
      break _L;
    } else {
      prior_attempt = 1;
      prior_status = "";
      prior_started = undefined;
      break _L;
    }
  }
  const same_attempt = idx >= 0 && prior_attempt === attempt;
  const entry_status = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(entry, "status");
  let _tmp$2;
  if (prior_attempt > attempt) {
    _tmp$2 = true;
  } else {
    let _tmp$3;
    if (same_attempt) {
      let _tmp$4;
      const _p = "running";
      if (!(prior_status === _p)) {
        _tmp$4 = entry_status === "running";
      } else {
        _tmp$4 = false;
      }
      _tmp$3 = _tmp$4;
    } else {
      _tmp$3 = false;
    }
    _tmp$2 = _tmp$3;
  }
  if (_tmp$2) {
    return undefined;
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(entry, "startedAt");
  let started_at;
  if (_bind$3 === undefined) {
    started_at = same_attempt ? prior_started : undefined;
  } else {
    const _Some = _bind$3;
    const _s = _Some;
    started_at = _M0FP37xmatrix8hub__mbt16domain__policies18is__finite__double(_M0FP37xmatrix8hub__mbt16domain__policies25parse__iso__timestamp__ms(_s)) ? _s : same_attempt ? prior_started : undefined;
  }
  const _bind$4 = [];
  const normalized = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  const _p = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(normalized, "runId", new _M0DTPC14json4Json6Number(_entry_id, _p));
  if (attempt > 1) {
    const _p$2 = attempt + 0;
    const _p$3 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(normalized, "attempt", new _M0DTPC14json4Json6Number(_p$2, _p$3));
  }
  const _p$2 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(entry, "name");
  _M0MPB3Map3setGsRPC14json4JsonE(normalized, "name", new _M0DTPC14json4Json6String(_p$2));
  const _bind$5 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(entry, "number");
  const _has_num = _bind$5._0;
  const _num_d = _bind$5._1;
  if (_has_num && _num_d > 0) {
    const _p$3 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(normalized, "number", new _M0DTPC14json4Json6Number(_num_d, _p$3));
  }
  const _p$3 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(entry, "url");
  _M0MPB3Map3setGsRPC14json4JsonE(normalized, "url", new _M0DTPC14json4Json6String(_p$3));
  _M0MPB3Map3setGsRPC14json4JsonE(normalized, "status", new _M0DTPC14json4Json6String(entry_status));
  const _bind$6 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(entry, "verdict");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(normalized, "verdict", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$7 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(entry, "replacedByRunId");
  const _has_rep = _bind$7._0;
  const _rep_d = _bind$7._1;
  if (_has_rep && _rep_d !== 0) {
    const _p$4 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(normalized, "replacedByRunId", new _M0DTPC14json4Json6Number(_rep_d, _p$4));
  }
  if (started_at === undefined) {
  } else {
    const _Some = started_at;
    const _ts = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(normalized, "startedAt", new _M0DTPC14json4Json6String(_ts));
  }
  const out = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  if (idx >= 0) {
    let _tmp$3 = 0;
    while (true) {
      const i = _tmp$3;
      if (i < runs.len) {
        let _tmp$4;
        if (i === idx) {
          _tmp$4 = normalized;
        } else {
          if (i < 0 || i >= runs.len) {
            $panic();
          }
          _tmp$4 = runs.buf[i];
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, _tmp$4);
        _tmp$3 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  } else {
    let _tmp$3 = 0;
    while (true) {
      const i = _tmp$3;
      if (i < runs.len) {
        if (i < 0 || i >= runs.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, runs.buf[i]);
        _tmp$3 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(out, normalized);
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt16domain__policies41prepare__workflow__run__group__transition(priorJson, updateJson) {
  let prior;
  if (priorJson === undefined) {
    const _bind = [];
    prior = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  } else {
    const _Some = priorJson;
    const _raw = _Some;
    prior = _M0FP37xmatrix8hub__mbt16domain__policies27parse__json__obj__or__empty(_raw);
  }
  const upd = _M0FP37xmatrix8hub__mbt16domain__policies27parse__json__obj__or__empty(updateJson);
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(upd, "commitSha");
  let commit_sha;
  if (_bind === undefined) {
    commit_sha = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(prior, "commitSha");
  } else {
    const _Some = _bind;
    const _s = _Some;
    commit_sha = _s;
  }
  const prev_runs = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(prior, "runs");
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
          if (_bind$3.$tag === 6) {
            const _Object = _bind$3;
            const _m = _Object._0;
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(prev_runs, _m);
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const run_obj = _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0MPB3Map3getGsRPC14json4JsonE(upd, "run"));
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(upd, "successor");
  let has_succ;
  if (_bind$3 === undefined) {
    has_succ = false;
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 6) {
      has_succ = true;
    } else {
      has_succ = false;
    }
  }
  const succ_obj = _M0FP37xmatrix8hub__mbt16domain__policies13json__as__obj(_M0MPB3Map3getGsRPC14json4JsonE(upd, "successor"));
  const main_res = _M0FP37xmatrix8hub__mbt16domain__policies27upsert__workflow__run__json(prev_runs, run_obj);
  let accepted_res;
  if (has_succ) {
    let base_runs;
    if (main_res === undefined) {
      base_runs = prev_runs;
    } else {
      const _Some = main_res;
      base_runs = _Some;
    }
    accepted_res = _M0FP37xmatrix8hub__mbt16domain__policies27upsert__workflow__run__json(base_runs, succ_obj);
  } else {
    accepted_res = main_res;
  }
  let has_ext;
  let ext_id;
  _L: {
    _L$2: {
      if (main_res === undefined) {
        break _L$2;
      } else {
        if (!has_succ) {
          const _bind$4 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(run_obj, "replacedByRunId");
          const _hr = _bind$4._0;
          const _rv = _bind$4._1;
          has_ext = _hr && _rv !== 0;
          ext_id = _rv;
          break _L;
        } else {
          break _L$2;
        }
      }
    }
    has_ext = false;
    ext_id = 0;
    break _L;
  }
  let updated_runs;
  if (accepted_res === undefined) {
    if (main_res === undefined) {
      updated_runs = prev_runs;
    } else {
      const _Some = main_res;
      updated_runs = _Some;
    }
  } else {
    const _Some = accepted_res;
    updated_runs = _Some;
  }
  const final_runs = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < updated_runs.len) {
      _L$2: {
        if (i < 0 || i >= updated_runs.len) {
          $panic();
        }
        const _bind$4 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(updated_runs.buf[i], "runId");
        const _cid = _bind$4._1;
        if (has_ext && _cid === ext_id) {
          break _L$2;
        }
        if (i < 0 || i >= updated_runs.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(final_runs, updated_runs.buf[i]);
        break _L$2;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let active_count = 0;
  let running_count = 0;
  let failed_count = 0;
  let passed_count = 0;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < final_runs.len) {
      _L$2: {
        if (i < 0 || i >= final_runs.len) {
          $panic();
        }
        const st = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(final_runs.buf[i], "status");
        if (st === "handed_off") {
          break _L$2;
        }
        active_count = active_count + 1 | 0;
        if (st === "running") {
          running_count = running_count + 1 | 0;
        } else {
          if (st === "failed") {
            failed_count = failed_count + 1 | 0;
          } else {
            if (st === "passed") {
              passed_count = passed_count + 1 | 0;
            }
          }
        }
        break _L$2;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const eff = has_succ ? succ_obj : run_obj;
  const _bind$4 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(eff, "runId");
  const _eff_id = _bind$4._1;
  const _bind$5 = _M0FP37xmatrix8hub__mbt16domain__policies14json__num__opt(eff, "attempt");
  const _has_eff_att = _bind$5._0;
  const _eff_att_d = _bind$5._1;
  const eff_att = _has_eff_att ? _M0MPC16double6Double7to__int(_eff_att_d) : 1;
  const failure_key = `${_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_eff_id), 10)}:${_M0MPC13int3Int18to__string_2einner(eff_att, 10)}`;
  const _bind$6 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(prior, "lastAlertedFailureKey");
  let same_key;
  if (_bind$6 === undefined) {
    same_key = false;
  } else {
    const _Some = _bind$6;
    const _prev_k = _Some;
    same_key = _prev_k === failure_key;
  }
  const _bind$7 = [];
  const draft = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
  const _p = "group";
  _M0MPB3Map3setGsRPC14json4JsonE(draft, "kind", new _M0DTPC14json4Json6String(_p));
  const _p$2 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(upd, "repository");
  _M0MPB3Map3setGsRPC14json4JsonE(draft, "repository", new _M0DTPC14json4Json6String(_p$2));
  if (commit_sha === undefined) {
  } else {
    const _Some = commit_sha;
    const _s = _Some;
    const _p$3 = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(_M0MPC16string6String9to__lower(_s), 0, 7);
    _M0MPB3Map3setGsRPC14json4JsonE(draft, "commitSha", new _M0DTPC14json4Json6String(_p$3));
  }
  const _p$3 = "running";
  _M0MPB3Map3setGsRPC14json4JsonE(draft, "state", new _M0DTPC14json4Json6String(_p$3));
  _M0MPB3Map3setGsRPC14json4JsonE(draft, "runs", _M0FP37xmatrix8hub__mbt16domain__policies24pending__array__to__json(final_runs));
  const _bind$8 = _M0FP37xmatrix8hub__mbt16domain__policies14json__str__opt(prior, "lastAlertedFailureKey");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _prev_k = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(draft, "lastAlertedFailureKey", new _M0DTPC14json4Json6String(_prev_k));
  }
  return new _M0TP37xmatrix8hub__mbt16domain__policies20MbtWorkflowGroupPrep(!(accepted_res === undefined), active_count, running_count, failed_count, passed_count, _M0FP37xmatrix8hub__mbt16domain__policies14json__str__raw(eff, "status"), failure_key, same_key, _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(draft), false, 0, undefined));
}
function _M0FP37xmatrix8hub__mbt16domain__policies42finalize__workflow__run__group__transition(draftFactJson, groupState, shouldAlertFailure, failureKey) {
  const fact = _M0FP37xmatrix8hub__mbt16domain__policies27parse__json__obj__or__empty(draftFactJson);
  _M0MPB3Map3setGsRPC14json4JsonE(fact, "state", new _M0DTPC14json4Json6String(groupState));
  if (shouldAlertFailure) {
    _M0MPB3Map3setGsRPC14json4JsonE(fact, "lastAlertedFailureKey", new _M0DTPC14json4Json6String(failureKey));
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(fact), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt16domain__policies16bounded__opt__id(v) {
  if (v === undefined) {
    return undefined;
  } else {
    const _Some = v;
    const _s = _Some;
    const t = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(_s);
    return t.length > 0 ? t : undefined;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies29work__target__metadata__value(mode, targetInstanceId) {
  if (mode === "all_live") {
    return "all_live";
  }
  if (targetInstanceId === undefined) {
    return "none";
  } else {
    const _Some = targetInstanceId;
    return _Some;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies30work__target__instance__id__of(raw) {
  return _M0FP37xmatrix8hub__mbt16domain__policies16bounded__opt__id(raw);
}
function _M0FP37xmatrix8hub__mbt16domain__policies31effective__edit__mention__scope(nextBody, hasPreviousBody, prevHasBroadcast, nextHasBroadcast, prevExactTokens, nextExactTokens, authorKind) {
  if (!hasPreviousBody) {
    return new _M0TP37xmatrix8hub__mbt16domain__policies19MbtEditMentionScope(nextBody, nextHasBroadcast, nextExactTokens.length > 0);
  }
  const added_broadcast = nextHasBroadcast && !prevHasBroadcast;
  const _bind = [];
  const prev_counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < prevExactTokens.length) {
      const tok = i >>> 0 < prevExactTokens.length ? prevExactTokens[i] : $oob();
      _M0MPB3Map3setGsiE(prev_counts, tok, _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(prev_counts, tok), 0) + 1 | 0);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const next_order = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = [];
  const next_counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$2, 0, 0), undefined);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < nextExactTokens.length) {
      const tok = i >>> 0 < nextExactTokens.length ? nextExactTokens[i] : $oob();
      if (!_M0MPB3Map8containsGsiE(next_counts, tok)) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(next_order, tok);
      }
      _M0MPB3Map3setGsiE(next_counts, tok, _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(next_counts, tok), 0) + 1 | 0);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const added_tokens = new _M0TPB5ArrayGsE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < next_order.len) {
      if (i < 0 || i >= next_order.len) {
        $panic();
      }
      const tok = next_order.buf[i];
      const nc = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(next_counts, tok), 0);
      const pc = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(prev_counts, tok), 0);
      if (nc > pc) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(added_tokens, `@${tok}`);
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (added_broadcast) {
    return new _M0TP37xmatrix8hub__mbt16domain__policies19MbtEditMentionScope("@all", true, added_tokens.len > 0);
  }
  if (added_tokens.len > 0) {
    return new _M0TP37xmatrix8hub__mbt16domain__policies19MbtEditMentionScope(_M0FP37xmatrix8hub__mbt16domain__policies10join__strs(added_tokens, " "), false, true);
  }
  if (authorKind === undefined) {
  } else {
    const _Some = authorKind;
    const _k = _Some;
    if (_k === "agent") {
      return _M0FP37xmatrix8hub__mbt16domain__policies31effective__edit__mention__scopeN6recordS5170;
    }
  }
  return new _M0TP37xmatrix8hub__mbt16domain__policies19MbtEditMentionScope(nextBody, nextHasBroadcast, nextExactTokens.length > 0);
}
function _M0FP37xmatrix8hub__mbt16domain__policies37canonical__edit__wake__mention__scope(hasBroadcast, hasExact, exactTokens) {
  if (hasBroadcast) {
    return "@all";
  }
  if (hasExact) {
    const _bind = [];
    const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
    const parts = new _M0TPB5ArrayGsE([], 0);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < exactTokens.length) {
        const tok = i >>> 0 < exactTokens.length ? exactTokens[i] : $oob();
        if (!_M0MPB3Map8containsGsbE(seen, tok)) {
          _M0MPB3Map3setGsbE(seen, tok, true);
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(parts, `@${tok}`);
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0FP37xmatrix8hub__mbt16domain__policies10join__strs(parts, " ");
  }
  return "";
}
function _M0FP37xmatrix8hub__mbt16domain__policies20added__summon__texts(previousSummons, nextSummons) {
  const _bind = [];
  const prev_counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < previousSummons.length) {
      _L: {
        const full = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(i >>> 0 < previousSummons.length ? previousSummons[i] : $oob());
        if (full.length === 0) {
          break _L;
        }
        const key = _M0MPC16string6String9to__lower(full);
        _M0MPB3Map3setGsiE(prev_counts, key, _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(prev_counts, key), 0) + 1 | 0);
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const added = new _M0TPB5ArrayGsE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < nextSummons.length) {
      _L: {
        const full = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(i >>> 0 < nextSummons.length ? nextSummons[i] : $oob());
        if (full.length === 0) {
          break _L;
        }
        const key = _M0MPC16string6String9to__lower(full);
        const prev = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(prev_counts, key), 0);
        if (prev > 0) {
          _M0MPB3Map3setGsiE(prev_counts, key, prev - 1 | 0);
        } else {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(added, full);
        }
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies16to__fixed__array(added);
}
function _M0FP37xmatrix8hub__mbt16domain__policies38should__resolve__default__work__target(input) {
  let _tmp;
  if (input.hasContainerKind) {
    const _p = input.containerKind;
    const _p$2 = "channel";
    _tmp = !(_p === _p$2);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return false;
  }
  let _tmp$2;
  const _p = input.senderKind;
  const _p$2 = "user";
  if (!(_p === _p$2)) {
    const _p$3 = input.senderKind;
    const _p$4 = "agent";
    _tmp$2 = !(_p$3 === _p$4);
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    return false;
  }
  let _tmp$3;
  const _p$3 = input.messageKind;
  const _p$4 = "xmatrix.message.text";
  if (!(_p$3 === _p$4)) {
    _tmp$3 = !input.isQuietWithVoiceHandoff;
  } else {
    _tmp$3 = false;
  }
  if (_tmp$3) {
    return false;
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(input.messageId, "thread-root:")) {
    return false;
  }
  if (input.isAgentContext || (input.hasConnectorResultVisibility || (input.isScheduledAutomation || (input.hasCrossChannelReplyRelay || (input.hasConnectorWakeTarget || (input.hasAutoLaunch || (input.hasStopCommand || (input.hasInterruptCommand || (input.hasControlCommands || (input.hasGoalCommands || (input.isOnlyCollaboratorDecl || (input.hasBlockRevisionCommand || (input.hasHandoffOrReborn || (input.hasBroadcast || (input.hasExact || input.hasHarnessCapability))))))))))))))) {
    return false;
  }
  return true;
}
function _M0FP37xmatrix8hub__mbt16domain__policies32is__structural__context__message(hasContainerKind, containerKind, messageId, hasConnectorResultVisibility, isAgentContext) {
  let _tmp;
  if (hasContainerKind) {
    const _p = "channel";
    _tmp = !(containerKind === _p);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return true;
  }
  if (_M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(messageId, "thread-root:")) {
    return true;
  }
  return hasConnectorResultVisibility || isAgentContext;
}
function _M0FP37xmatrix8hub__mbt16domain__policies34channel__message__delivery__intent(isStructuralContext, hasAutoLaunch, hasReuseHarness) {
  return isStructuralContext || (hasAutoLaunch || hasReuseHarness) ? "context" : "work";
}
function _M0FP37xmatrix8hub__mbt16domain__policies41agent__channel__message__delivery__intent(input) {
  if (input.senderKind === "app" || input.hasConnectorWakeTarget) {
    if (!input.hasConnectorWakeTarget) {
      return "context";
    }
    const _bind = input.connectorWakeTargetInstanceId;
    if (_bind === undefined) {
      return "work";
    } else {
      const _Some = _bind;
      const _tid = _Some;
      if (_tid.length === 0) {
        return "work";
      } else {
        const _bind$2 = input.recipientInstanceId;
        let _tmp;
        if (_bind$2 === undefined) {
          _tmp = "context";
        } else {
          const _Some$2 = _bind$2;
          const _rid = _Some$2;
          _tmp = _rid === _tid ? "work" : "context";
        }
        return _tmp;
      }
    }
  }
  if (input.isStructuralContext || input.isControlPlaneCommand) {
    return "context";
  }
  const addressed = input.hasExact && !input.hasBroadcast;
  if (input.hasBroadcast && !input.isScheduledAutomation) {
    return "work";
  }
  if (addressed) {
    return input.addressesRecipient ? "work" : "context";
  }
  if (input.channelIntentIsContext) {
    return "context";
  }
  if (!input.isScheduledAutomation) {
    const _bind = input.workTarget;
    if (_bind === undefined) {
      return "work";
    } else {
      const _Some = _bind;
      const _wt = _Some;
      if (_wt === "none") {
        return "context";
      }
      if (_wt === "all_live") {
        return "work";
      }
      const _bind$2 = input.recipientInstanceId;
      let _tmp;
      if (_bind$2 === undefined) {
        _tmp = "context";
      } else {
        const _Some$2 = _bind$2;
        const _rid = _Some$2;
        _tmp = _rid === _wt ? "work" : "context";
      }
      return _tmp;
    }
  }
  return input.addressesRecipient ? "work" : "context";
}
function _M0FP37xmatrix8hub__mbt16domain__policies44agent__channel__message__requests__interrupt(senderKind, deliveryIntent) {
  const _p = "app";
  if (!(senderKind === _p)) {
    return deliveryIntent === "work";
  } else {
    return false;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies35agent__channel__message__may__steer(requestsInterrupt, addressesRecipient) {
  return requestsInterrupt && !addressesRecipient;
}
function _M0FP37xmatrix8hub__mbt16domain__policies36agent__edited__message__should__wake(input) {
  if (input.senderKind === "app" || input.hasConnectorWakeTarget) {
    return false;
  }
  const _bind = input.editedByKind;
  const _bind$2 = input.editedByInstanceId;
  const _bind$3 = input.recipientInstanceId;
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _ek = _Some;
    if (_bind$2 === undefined) {
    } else {
      const _Some$2 = _bind$2;
      const _eid = _Some$2;
      if (_bind$3 === undefined) {
      } else {
        const _Some$3 = _bind$3;
        const _rid = _Some$3;
        if (_ek === "agent" && (_eid.length > 0 && (_rid.length > 0 && _eid === _rid))) {
          return false;
        }
      }
    }
  }
  if (input.isStructuralContext || input.isControlPlaneCommand) {
    return false;
  }
  if (input.scopeHasBroadcast && !input.isScheduledAutomation) {
    return true;
  }
  const addressed = input.scopeHasExact && !input.scopeHasBroadcast;
  if (addressed || input.isScheduledAutomation) {
    return input.scopeAddressesRecipient;
  }
  return true;
}
function _M0FP37xmatrix8hub__mbt16domain__policies34agent__edited__message__may__steer(senderKind, addressesRecipient) {
  const _p = "app";
  if (!(senderKind === _p)) {
    return !addressesRecipient;
  } else {
    return false;
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies35normalize__channel__message__fields(input) {
  const _bind = _M0FP37xmatrix8hub__mbt16domain__policies16bounded__opt__id(input.channelId);
  let channel_id;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    channel_id = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt16domain__policies16bounded__opt__id(input.messageId);
  let message_id;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    message_id = _Some;
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt16domain__policies16bounded__opt__id(input.sentAt);
  let sent_at;
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    sent_at = _Some;
  }
  if (!input.hasBody || (!input.hasFrom || (!input.hasSequence || (!_M0FP37xmatrix8hub__mbt16domain__policies29is__safe__nonneg__int__double(input.sequence) || input.sequence < 1)))) {
    return undefined;
  }
  const edited_at = _M0FP37xmatrix8hub__mbt16domain__policies16bounded__opt__id(input.editedAt);
  const recalled_at = _M0FP37xmatrix8hub__mbt16domain__policies16bounded__opt__id(input.recalledAt);
  const deleted_at = _M0FP37xmatrix8hub__mbt16domain__policies16bounded__opt__id(input.deletedAt);
  const has_edited_at = !(edited_at === undefined);
  const has_recalled_at = !(recalled_at === undefined);
  const has_deleted_at = !(deleted_at === undefined);
  const keep_prev = !has_recalled_at && (!has_deleted_at && (has_edited_at && (input.hasPreviousBody && (!input.previousBodySameAsBody && input.previousBodyLength <= 16384))));
  const valid_edit_start = input.hasEditStart && (_M0FP37xmatrix8hub__mbt16domain__policies29is__safe__nonneg__int__double(input.editStart) && (input.editStart <= input.bodyLength + 0 && (has_edited_at && (!has_recalled_at && !has_deleted_at))));
  const valid_ev = input.hasEntityVersion && (_M0FP37xmatrix8hub__mbt16domain__policies29is__safe__nonneg__int__double(input.entityVersion) && input.entityVersion > 0);
  return new _M0TP37xmatrix8hub__mbt16domain__policies29MbtChannelMessageFieldsResult(channel_id, message_id, sent_at, _M0MPC16double6Double7to__int(input.sequence), _M0FP37xmatrix8hub__mbt16domain__policies16bounded__opt__id(input.position), _M0FP37xmatrix8hub__mbt16domain__policies16bounded__opt__id(input.parentMessageId), _M0FP37xmatrix8hub__mbt16domain__policies16bounded__opt__id(input.afterMessageId), _M0FP37xmatrix8hub__mbt16domain__policies16bounded__opt__id(input.replyToMessageId), valid_ev, valid_ev ? _M0MPC16double6Double7to__int(input.entityVersion) : 0, edited_at, keep_prev, valid_edit_start, valid_edit_start ? _M0MPC16double6Double7to__int(input.editStart) : 0, _M0FP37xmatrix8hub__mbt16domain__policies16bounded__opt__id(input.movedAt), recalled_at, deleted_at);
}
function _M0FP37xmatrix8hub__mbt16domain__policies32is__canonical__attachment__place(s) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies18match__fence__open(line) {
  const len = line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      let _tmp$2;
      if (i < 3) {
        const _tmp$3 = i;
        _tmp$2 = _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob());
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
    return _M0FP37xmatrix8hub__mbt16domain__policies18match__fence__openN5tupleS5287;
  }
  const _tmp = i;
  const ch = _tmp >>> 0 < line.length ? line.charCodeAt(_tmp) : $oob();
  if (ch !== 96 && ch !== 126) {
    return _M0FP37xmatrix8hub__mbt16domain__policies18match__fence__openN5tupleS5288;
  }
  const start = i;
  while (true) {
    let _tmp$2;
    if (i < len) {
      const _tmp$3 = i;
      _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === ch;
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
  const count = i - start | 0;
  if (count < 3) {
    return _M0FP37xmatrix8hub__mbt16domain__policies18match__fence__openN5tupleS5289;
  }
  if (ch === 96 && _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(line, 96, i) >= 0) {
    return _M0FP37xmatrix8hub__mbt16domain__policies18match__fence__openN5tupleS5290;
  }
  return { _0: ch, _1: count, _2: i };
}
function _M0FP37xmatrix8hub__mbt16domain__policies16is__fence__close(line, fence_char, fence_len) {
  const len = line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      let _tmp$2;
      if (i < 3) {
        const _tmp$3 = i;
        _tmp$2 = _M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob());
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
  const start = i;
  while (true) {
    let _tmp;
    if (i < len) {
      const _tmp$2 = i;
      _tmp = (_tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob()) === fence_char;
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
  if ((i - start | 0) < fence_len) {
    return false;
  }
  while (true) {
    if (i < len) {
      const _tmp = i;
      if (!_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(_tmp >>> 0 < line.length ? line.charCodeAt(_tmp) : $oob())) {
        return false;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8hub__mbt16domain__policies25find__inline__code__spans(line) {
  const spans = new _M0TPB5ArrayGUiiEE([], 0);
  const len = line.length;
  let cursor = 0;
  while (true) {
    if (cursor < len) {
      const _tmp = cursor;
      if ((_tmp >>> 0 < line.length ? line.charCodeAt(_tmp) : $oob()) === 96) {
        let ticks = 1;
        while (true) {
          let _tmp$2;
          if ((cursor + ticks | 0) < len) {
            const _tmp$3 = cursor + ticks | 0;
            _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 96;
          } else {
            _tmp$2 = false;
          }
          if (_tmp$2) {
            ticks = ticks + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let search_from = cursor + ticks | 0;
        let closed_at = -1;
        while (true) {
          if (search_from <= (len - ticks | 0)) {
            let all_ticks = true;
            let _tmp$2 = 0;
            while (true) {
              const k = _tmp$2;
              if (k < ticks) {
                const _tmp$3 = search_from + k | 0;
                if ((_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) !== 96) {
                  all_ticks = false;
                  break;
                }
                _tmp$2 = k + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (all_ticks) {
              let prev_tick;
              if (search_from > 0) {
                const _tmp$3 = search_from - 1 | 0;
                prev_tick = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 96;
              } else {
                prev_tick = false;
              }
              let next_tick;
              if ((search_from + ticks | 0) < len) {
                const _tmp$3 = search_from + ticks | 0;
                next_tick = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 96;
              } else {
                next_tick = false;
              }
              if (!prev_tick && !next_tick) {
                closed_at = search_from + ticks | 0;
                break;
              }
            }
            search_from = search_from + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (closed_at > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(spans, { _0: cursor, _1: closed_at });
          cursor = closed_at;
        } else {
          cursor = cursor + ticks | 0;
        }
      } else {
        cursor = cursor + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  return spans;
}
function _M0FP37xmatrix8hub__mbt16domain__policies15in__code__spans(spans, idx) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < spans.len) {
      if (i < 0 || i >= spans.len) {
        $panic();
      }
      const _bind = spans.buf[i];
      const _from = _bind._0;
      const _to = _bind._1;
      if (idx >= _from && idx < _to) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies30find__attachment__ref__matches(markdown) {
  if (!_M0FP37xmatrix8hub__mbt16domain__policies13str__contains(markdown, "](attachment:")) {
    return new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies18AttachmentRefMatchE([], 0);
  }
  const matches = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies18AttachmentRefMatchE([], 0);
  const lines = _M0FP37xmatrix8hub__mbt16domain__policies11split__char(markdown, 10);
  let offset = 0;
  let fence_char = 0;
  let fence_len = 0;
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
        offset = (offset + line.length | 0) + 1 | 0;
        if (fence_len > 0) {
          if (_M0FP37xmatrix8hub__mbt16domain__policies16is__fence__close(line, fence_char, fence_len)) {
            fence_char = 0;
            fence_len = 0;
          }
          break _L;
        }
        const _bind = _M0FP37xmatrix8hub__mbt16domain__policies18match__fence__open(line);
        const _fc = _bind._0;
        const _fl = _bind._1;
        if (_fl > 0) {
          fence_char = _fc;
          fence_len = _fl;
          break _L;
        }
        if (!_M0FP37xmatrix8hub__mbt16domain__policies13str__contains(line, "](attachment:")) {
          break _L;
        }
        const code_spans = _M0FP37xmatrix8hub__mbt16domain__policies25find__inline__code__spans(line);
        const llen = line.length;
        let pos = 0;
        while (true) {
          if ((pos + 15 | 0) <= llen) {
            let _tmp$2;
            const _tmp$3 = pos;
            if ((_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 33) {
              let _tmp$4;
              if ((pos + 1 | 0) < llen) {
                const _tmp$5 = pos + 1 | 0;
                _tmp$4 = (_tmp$5 >>> 0 < line.length ? line.charCodeAt(_tmp$5) : $oob()) === 91;
              } else {
                _tmp$4 = false;
              }
              _tmp$2 = _tmp$4;
            } else {
              _tmp$2 = false;
            }
            if (_tmp$2) {
              let p = pos + 2 | 0;
              let ok_alt = true;
              while (true) {
                if (p < llen) {
                  const _tmp$4 = p;
                  const c = _tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob();
                  if (c === 93) {
                    break;
                  }
                  if (c === 92) {
                    if ((p + 1 | 0) >= llen) {
                      ok_alt = false;
                      break;
                    }
                    const _tmp$5 = p + 1 | 0;
                    const esc = _tmp$5 >>> 0 < line.length ? line.charCodeAt(_tmp$5) : $oob();
                    if (esc === 10 || (esc === 13 || (esc === 8232 || esc === 8233))) {
                      ok_alt = false;
                      break;
                    }
                    p = p + 2 | 0;
                  } else {
                    p = p + 1 | 0;
                  }
                  continue;
                } else {
                  break;
                }
              }
              let _tmp$4;
              if (ok_alt) {
                let _tmp$5;
                if (p < llen) {
                  const _tmp$6 = p;
                  _tmp$5 = (_tmp$6 >>> 0 < line.length ? line.charCodeAt(_tmp$6) : $oob()) === 93;
                } else {
                  _tmp$5 = false;
                }
                _tmp$4 = _tmp$5;
              } else {
                _tmp$4 = false;
              }
              if (_tmp$4) {
                if ((p + _M0FP37xmatrix8hub__mbt16domain__policies30find__attachment__ref__matchesN6prefixS5330.length | 0) < llen && _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(line, p, p + _M0FP37xmatrix8hub__mbt16domain__policies30find__attachment__ref__matchesN6prefixS5330.length | 0) === _M0FP37xmatrix8hub__mbt16domain__policies30find__attachment__ref__matchesN6prefixS5330) {
                  const ref_start = p + _M0FP37xmatrix8hub__mbt16domain__policies30find__attachment__ref__matchesN6prefixS5330.length | 0;
                  let r = ref_start;
                  while (true) {
                    if (r < llen) {
                      const _tmp$5 = r;
                      const c = _tmp$5 >>> 0 < line.length ? line.charCodeAt(_tmp$5) : $oob();
                      if (_M0FP37xmatrix8hub__mbt16domain__policies10is__js__ws(c) || (c === 40 || c === 41)) {
                        break;
                      }
                      r = r + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  let _tmp$5;
                  if (r > ref_start) {
                    let _tmp$6;
                    if (r < llen) {
                      const _tmp$7 = r;
                      _tmp$6 = (_tmp$7 >>> 0 < line.length ? line.charCodeAt(_tmp$7) : $oob()) === 41;
                    } else {
                      _tmp$6 = false;
                    }
                    _tmp$5 = _tmp$6;
                  } else {
                    _tmp$5 = false;
                  }
                  if (_tmp$5) {
                    const match_end = r + 1 | 0;
                    if (!_M0FP37xmatrix8hub__mbt16domain__policies15in__code__spans(code_spans, pos)) {
                      const alt = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(line, pos + 2 | 0, p);
                      const ref_id = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(line, ref_start, r);
                      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(matches, new _M0TP37xmatrix8hub__mbt16domain__policies18AttachmentRefMatch(line_start + pos | 0, line_start + match_end | 0, alt, ref_id, _M0FP37xmatrix8hub__mbt16domain__policies32is__canonical__attachment__place(ref_id)));
                    }
                    pos = match_end;
                    continue;
                  }
                }
              }
            }
            pos = pos + 1 | 0;
            continue;
          } else {
            break;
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
  return matches;
}
function _M0FP37xmatrix8hub__mbt16domain__policies19apply__replacements(markdown, replacements) {
  if (replacements.len === 0) {
    return markdown;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < replacements.len) {
      _L: {
        if (i < 0 || i >= replacements.len) {
          $panic();
        }
        const rep = replacements.buf[i];
        if (rep.start < cursor) {
          break _L;
        }
        const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(markdown, cursor, rep.start);
        buf.val = `${buf.val}${_p}`;
        const _p$2 = rep.text;
        buf.val = `${buf.val}${_p$2}`;
        cursor = rep.end;
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(markdown, cursor, markdown.length);
  buf.val = `${buf.val}${_p}`;
  return buf.val;
}
function _M0FP37xmatrix8hub__mbt16domain__policies29sort__replacements__by__start(reps) {
  const n = reps.len;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if (i < 0 || i >= reps.len) {
        $panic();
      }
      const key = reps.buf[i];
      let j = i - 1 | 0;
      while (true) {
        let _tmp$2;
        if (j >= 0) {
          const _bind = j;
          if (_bind < 0 || _bind >= reps.len) {
            $panic();
          }
          _tmp$2 = reps.buf[_bind].start > key.start;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          const _bind = j + 1 | 0;
          const _bind$2 = j;
          if (_bind$2 < 0 || _bind$2 >= reps.len) {
            $panic();
          }
          const _bind$3 = reps.buf[_bind$2];
          if (_bind < 0 || _bind >= reps.len) {
            $panic();
          }
          reps.buf[_bind] = _bind$3;
          j = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind = j + 1 | 0;
      if (_bind < 0 || _bind >= reps.len) {
        $panic();
      }
      reps.buf[_bind] = key;
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt16domain__policies37has__new__unresolved__attachment__ref(committedBody, liveBody) {
  if (!_M0FP37xmatrix8hub__mbt16domain__policies13str__contains(liveBody, "](attachment:")) {
    return false;
  }
  const _bind = [];
  const committed_unresolved = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const committed_matches = _M0FP37xmatrix8hub__mbt16domain__policies30find__attachment__ref__matches(committedBody);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < committed_matches.len) {
      if (i < 0 || i >= committed_matches.len) {
        $panic();
      }
      const m = committed_matches.buf[i];
      if (!m.is_canonical) {
        _M0MPB3Map3setGsbE(committed_unresolved, m.ref_id, true);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const live_matches = _M0FP37xmatrix8hub__mbt16domain__policies30find__attachment__ref__matches(liveBody);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < live_matches.len) {
      if (i < 0 || i >= live_matches.len) {
        $panic();
      }
      const m = live_matches.buf[i];
      if (!m.is_canonical && !_M0MPB3Map8containsGsbE(committed_unresolved, m.ref_id)) {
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
function _M0FP37xmatrix8hub__mbt16domain__policies39reconcile__unresolved__attachment__refs(baseBody, localBody, incomingBody) {
  if (!_M0FP37xmatrix8hub__mbt16domain__policies13str__contains(localBody, "](attachment:") || !_M0FP37xmatrix8hub__mbt16domain__policies13str__contains(incomingBody, "](attachment:")) {
    return localBody;
  }
  const base_matches = _M0FP37xmatrix8hub__mbt16domain__policies30find__attachment__ref__matches(baseBody);
  const _bind = [];
  const base_unresolved = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const base_canonical_counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$2, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < base_matches.len) {
      if (i < 0 || i >= base_matches.len) {
        $panic();
      }
      const m = base_matches.buf[i];
      if (!m.is_canonical) {
        _M0MPB3Map3setGsbE(base_unresolved, m.ref_id, true);
      } else {
        const key = `${m.alt}\u0000${m.ref_id}`;
        const prev = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(base_canonical_counts, key), 0);
        _M0MPB3Map3setGsiE(base_canonical_counts, key, prev + 1 | 0);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = [];
  const new_canonical_by_alt = _M0MPB3Map3MapGsRPB5ArrayGsEE(new _M0TPB9ArrayViewGUsRPB5ArrayGsEEE(_bind$3, 0, 0), undefined);
  const _bind$4 = [];
  const new_canonical_cursor = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$4, 0, 0), undefined);
  const new_canonical_all = new _M0TPB5ArrayGUssEE([], 0);
  const incoming_matches = _M0FP37xmatrix8hub__mbt16domain__policies30find__attachment__ref__matches(incomingBody);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < incoming_matches.len) {
      _L: {
        if (i < 0 || i >= incoming_matches.len) {
          $panic();
        }
        const m = incoming_matches.buf[i];
        if (!m.is_canonical) {
          break _L;
        }
        const key = `${m.alt}\u0000${m.ref_id}`;
        const existing = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(base_canonical_counts, key), 0);
        if (existing > 0) {
          _M0MPB3Map3setGsiE(base_canonical_counts, key, existing - 1 | 0);
          break _L;
        }
        const _bind$5 = _M0MPB3Map3getGsRPB5ArrayGsEE(new_canonical_by_alt, m.alt);
        if (_bind$5 === undefined) {
          _M0MPB3Map3setGsRPB5ArrayGsEE(new_canonical_by_alt, m.alt, new _M0TPB5ArrayGsE([m.ref_id], 1));
        } else {
          const _Some = _bind$5;
          const _q = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(_q, m.ref_id);
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(new_canonical_all, { _0: m.alt, _1: m.ref_id });
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (new_canonical_all.len === 0) {
    return localBody;
  }
  const local_matches = _M0FP37xmatrix8hub__mbt16domain__policies30find__attachment__ref__matches(localBody);
  const local_unresolved = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies18AttachmentRefMatchE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < local_matches.len) {
      if (i < 0 || i >= local_matches.len) {
        $panic();
      }
      const m = local_matches.buf[i];
      if (!m.is_canonical && !_M0MPB3Map8containsGsbE(base_unresolved, m.ref_id)) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(local_unresolved, m);
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (local_unresolved.len === 0) {
    return localBody;
  }
  const _bind$5 = [];
  const bound_ref = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$5, 0, 0), undefined);
  const replacements = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies15TextReplacementE([], 0);
  const remaining_unresolved = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies18AttachmentRefMatchE([], 0);
  const used_incoming = _M0MPC15array5Array4makeGbE(new_canonical_all.len, false);
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < local_unresolved.len) {
      _L: {
        if (i < 0 || i >= local_unresolved.len) {
          $panic();
        }
        const m = local_unresolved.buf[i];
        const _bind$6 = _M0MPB3Map3getGssE(bound_ref, m.ref_id);
        if (_bind$6 === undefined) {
        } else {
          const _Some = _bind$6;
          const _already = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(replacements, new _M0TP37xmatrix8hub__mbt16domain__policies15TextReplacement(m.start, m.end, `![${m.alt}](attachment:${_already})`));
          break _L;
        }
        let next_place = undefined;
        const _bind$7 = _M0MPB3Map3getGsRPB5ArrayGsEE(new_canonical_by_alt, m.alt);
        if (_bind$7 === undefined) {
        } else {
          const _Some = _bind$7;
          const _q = _Some;
          const cur = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(new_canonical_cursor, m.alt), 0);
          if (cur < _q.len) {
            if (cur < 0 || cur >= _q.len) {
              $panic();
            }
            next_place = _q.buf[cur];
            _M0MPB3Map3setGsiE(new_canonical_cursor, m.alt, cur + 1 | 0);
          }
        }
        const _bind$8 = next_place;
        if (_bind$8 === undefined) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(remaining_unresolved, m);
        } else {
          const _Some = _bind$8;
          const _place = _Some;
          _M0MPB3Map3setGssE(bound_ref, m.ref_id, _place);
          let _tmp$5 = 0;
          while (true) {
            const j = _tmp$5;
            if (j < new_canonical_all.len) {
              if (j < 0 || j >= new_canonical_all.len) {
                $panic();
              }
              const _bind$9 = new_canonical_all.buf[j];
              const _ealt = _bind$9._0;
              const _eref = _bind$9._1;
              let _tmp$6;
              if (j < 0 || j >= used_incoming.len) {
                $panic();
              }
              if (!used_incoming.buf[j]) {
                _tmp$6 = _ealt === m.alt && _eref === _place;
              } else {
                _tmp$6 = false;
              }
              if (_tmp$6) {
                if (j < 0 || j >= used_incoming.len) {
                  $panic();
                }
                used_incoming.buf[j] = true;
                break;
              }
              _tmp$5 = j + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(replacements, new _M0TP37xmatrix8hub__mbt16domain__policies15TextReplacement(m.start, m.end, `![${m.alt}](attachment:${_place})`));
        }
        break _L;
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const remaining_canonical = new _M0TPB5ArrayGsE([], 0);
  let _tmp$5 = 0;
  while (true) {
    const j = _tmp$5;
    if (j < new_canonical_all.len) {
      if (j < 0 || j >= used_incoming.len) {
        $panic();
      }
      if (!used_incoming.buf[j]) {
        if (j < 0 || j >= new_canonical_all.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(remaining_canonical, new_canonical_all.buf[j]._1);
      }
      _tmp$5 = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const ordered_remaining_refs = new _M0TPB5ArrayGsE([], 0);
  const _bind$6 = [];
  const seen_remaining = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$6, 0, 0), undefined);
  let _tmp$6 = 0;
  while (true) {
    const i = _tmp$6;
    if (i < remaining_unresolved.len) {
      if (i < 0 || i >= remaining_unresolved.len) {
        $panic();
      }
      const ref_id = remaining_unresolved.buf[i].ref_id;
      if (!_M0MPB3Map8containsGsbE(seen_remaining, ref_id)) {
        _M0MPB3Map3setGsbE(seen_remaining, ref_id, true);
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(ordered_remaining_refs, ref_id);
      }
      _tmp$6 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (ordered_remaining_refs.len > 0 && ordered_remaining_refs.len === remaining_canonical.len) {
    const _bind$7 = [];
    const fallback_by_ref = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$7, 0, 0), undefined);
    let _tmp$7 = 0;
    while (true) {
      const i = _tmp$7;
      if (i < ordered_remaining_refs.len) {
        if (i < 0 || i >= ordered_remaining_refs.len) {
          $panic();
        }
        const _tmp$8 = ordered_remaining_refs.buf[i];
        if (i < 0 || i >= remaining_canonical.len) {
          $panic();
        }
        _M0MPB3Map3setGssE(fallback_by_ref, _tmp$8, remaining_canonical.buf[i]);
        _tmp$7 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$8 = 0;
    while (true) {
      const i = _tmp$8;
      if (i < remaining_unresolved.len) {
        if (i < 0 || i >= remaining_unresolved.len) {
          $panic();
        }
        const m = remaining_unresolved.buf[i];
        const _bind$8 = _M0MPB3Map3getGssE(fallback_by_ref, m.ref_id);
        if (_bind$8 === undefined) {
        } else {
          const _Some = _bind$8;
          const _fp = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(replacements, new _M0TP37xmatrix8hub__mbt16domain__policies15TextReplacement(m.start, m.end, `![${m.alt}](attachment:${_fp})`));
        }
        _tmp$8 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  _M0FP37xmatrix8hub__mbt16domain__policies29sort__replacements__by__start(replacements);
  return _M0FP37xmatrix8hub__mbt16domain__policies19apply__replacements(localBody, replacements);
}
function _M0FP37xmatrix8hub__mbt16domain__policies40canonicalize__attachment__refs__by__list(body, attachmentIds) {
  if (!_M0FP37xmatrix8hub__mbt16domain__policies13str__contains(body, "](attachment:") || attachmentIds.length === 0) {
    return body;
  }
  const _bind = [];
  const place_by_id = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < attachmentIds.length) {
      const id = i >>> 0 < attachmentIds.length ? attachmentIds[i] : $oob();
      if (id.length > 0 && (!_M0FP37xmatrix8hub__mbt16domain__policies32is__canonical__attachment__place(id) && !_M0MPB3Map8containsGssE(place_by_id, id))) {
        _M0MPB3Map3setGssE(place_by_id, id, _M0MPC13int3Int18to__string_2einner(i + 1 | 0, 10));
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (place_by_id.size === 0) {
    return body;
  }
  const replacements = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies15TextReplacementE([], 0);
  const matches = _M0FP37xmatrix8hub__mbt16domain__policies30find__attachment__ref__matches(body);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < matches.len) {
      _L: {
        if (i < 0 || i >= matches.len) {
          $panic();
        }
        const m = matches.buf[i];
        if (m.is_canonical) {
          break _L;
        }
        const _bind$2 = _M0MPB3Map3getGssE(place_by_id, m.ref_id);
        if (_bind$2 === undefined) {
        } else {
          const _Some = _bind$2;
          const _place = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(replacements, new _M0TP37xmatrix8hub__mbt16domain__policies15TextReplacement(m.start, m.end, `![${m.alt}](attachment:${_place})`));
        }
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies19apply__replacements(body, replacements);
}
function _M0FP37xmatrix8hub__mbt16domain__policies29remap__attachment__slot__refs(body, oldSlots, newSlots, start, end) {
  const slice = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(body, start, end);
  const count = oldSlots.length < newSlots.length ? oldSlots.length : newSlots.length;
  if (!_M0FP37xmatrix8hub__mbt16domain__policies13str__contains(slice, "](attachment:") || count === 0) {
    return slice;
  }
  const _bind = [];
  const slot_map = _M0MPB3Map3MapGiiE(new _M0TPB9ArrayViewGUiiEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < count) {
      _M0MPB3Map3setGiiE(slot_map, i >>> 0 < oldSlots.length ? oldSlots[i] : $oob(), i >>> 0 < newSlots.length ? newSlots[i] : $oob());
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const replacements = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies15TextReplacementE([], 0);
  const matches = _M0FP37xmatrix8hub__mbt16domain__policies30find__attachment__ref__matches(body);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < matches.len) {
      _L: {
        if (i < 0 || i >= matches.len) {
          $panic();
        }
        const m = matches.buf[i];
        if (!m.is_canonical || (m.start < start || m.end > end)) {
          break _L;
        }
        const old_slot = _M0FP37xmatrix8hub__mbt16domain__policies18parse__nonneg__int(m.ref_id);
        if (old_slot < 0) {
          break _L;
        }
        const _bind$2 = _M0MPB3Map3getGiiE(slot_map, old_slot);
        if (_bind$2 === undefined) {
        } else {
          const _Some = _bind$2;
          const _new_slot = _Some;
          if (_new_slot !== old_slot) {
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(replacements, new _M0TP37xmatrix8hub__mbt16domain__policies15TextReplacement(m.start - start | 0, m.end - start | 0, `![${m.alt}](attachment:${_M0MPC13int3Int18to__string_2einner(_new_slot, 10)})`));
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
  return _M0FP37xmatrix8hub__mbt16domain__policies19apply__replacements(slice, replacements);
}
function _M0FP37xmatrix8hub__mbt16domain__policies28agent__host__trace__wait__ms(hasSince, hasBefore, hasWaitMs, waitMs) {
  if (!hasSince || (hasBefore || (!hasWaitMs || (!_M0FP37xmatrix8hub__mbt16domain__policies29is__safe__nonneg__int__double(waitMs) || waitMs <= 0)))) {
    return 0;
  }
  return waitMs >= 25000 ? 25000 : _M0MPC16double6Double7to__int(waitMs);
}
function _M0FP37xmatrix8hub__mbt16domain__policies38agent__host__trace__budget__can__start(requestExists, totalRequests, instanceRequests, totalWaiters) {
  return !requestExists && (totalRequests < 64 && (instanceRequests < 8 && totalWaiters < 256));
}
function _M0FP37xmatrix8hub__mbt16domain__policies37agent__host__trace__budget__can__join(requestExists, keyWaiters, totalWaiters) {
  return requestExists && (keyWaiters < 16 && totalWaiters < 256);
}
function _M0FP37xmatrix8hub__mbt16domain__policies41parse__agent__host__trace__legacy__cursor(value) {
  if (value.length > 240) {
    return undefined;
  }
  const sep = _M0FP37xmatrix8hub__mbt16domain__policies26str__index__of__char__from(value, 124, 0);
  if (sep < 0) {
    return undefined;
  }
  const ts = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(value, 0, sep);
  const id = _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(value, sep + 1 | 0, value.length);
  if (ts.length === 0 || (id.length === 0 || id.length > 160)) {
    return undefined;
  }
  return new _M0TP37xmatrix8hub__mbt16domain__policies26MbtParsedLegacyTraceCursor(ts, id);
}
function _M0FP37xmatrix8hub__mbt16domain__policies33compare__decimal__bigint__strings(a, b) {
  const a_neg = _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(a, "-");
  const b_neg = _M0FP37xmatrix8hub__mbt16domain__policies17str__starts__with(b, "-");
  if (!(a_neg === b_neg)) {
    return a_neg ? -1 : 1;
  }
  const aa = a_neg ? _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(a, 1, a.length) : a;
  const bb = b_neg ? _M0FP37xmatrix8hub__mbt16domain__policies10slice__str(b, 1, b.length) : b;
  const cmp = aa.length !== bb.length ? (aa.length < bb.length ? -1 : 1) : _M0FP37xmatrix8hub__mbt16domain__policies21compare__strings__lex(aa, bb);
  return a_neg ? -cmp | 0 : cmp;
}
function _M0FP37xmatrix8hub__mbt16domain__policies20compare__trace__keys(a_has_order, a_stream, a_seq, a_ns, a_id, b_has_order, b_stream, b_seq, b_ns, b_id) {
  if (a_has_order && b_has_order) {
    if (!(a_stream === b_stream)) {
      return 0;
    }
    return a_seq < b_seq ? -1 : a_seq > b_seq ? 1 : 0;
  }
  const ns_cmp = _M0FP37xmatrix8hub__mbt16domain__policies33compare__decimal__bigint__strings(a_ns, b_ns);
  if (ns_cmp !== 0) {
    return ns_cmp;
  }
  return _M0FP37xmatrix8hub__mbt16domain__policies21compare__strings__lex(a_id, b_id);
}
function _M0FP37xmatrix8hub__mbt16domain__policies22invalid__trace__result() {
  return new _M0TP37xmatrix8hub__mbt16domain__policies22MbtTraceSanitizeResult(false, "unavailable", false, [], false, "", false, -1, undefined);
}
function _M0FP37xmatrix8hub__mbt16domain__policies19trace__bounded__str(s, max_len) {
  const t = _M0FP37xmatrix8hub__mbt16domain__policies8trim__js(s);
  return t.length > 0 && t.length <= max_len ? t : "";
}
function _M0FP37xmatrix8hub__mbt16domain__policies37sanitize__agent__host__trace__history(input) {
  if (!input.instanceIdMatches || (!input.maxEventsValid || input.maxEvents < 1)) {
    return _M0FP37xmatrix8hub__mbt16domain__policies22invalid__trace__result();
  }
  if (input.hasSince && (!input.hasSinceOrder && input.sinceEpochNsStr.length === 0)) {
    return _M0FP37xmatrix8hub__mbt16domain__policies22invalid__trace__result();
  }
  if (input.hasBefore) {
    const before_valid = input.hasBeforeOrder ? input.receivedOrder : input.beforeEpochNsStr.length > 0 && input.beforeId.length > 0;
    if (!before_valid) {
      return _M0FP37xmatrix8hub__mbt16domain__policies22invalid__trace__result();
    }
  }
  const _p = input.availability;
  const _p$2 = "available";
  if (!(_p === _p$2)) {
    if (input.complete || input.rawEventCount !== 0) {
      return _M0FP37xmatrix8hub__mbt16domain__policies22invalid__trace__result();
    }
    if (input.availability === "expired") {
      return new _M0TP37xmatrix8hub__mbt16domain__policies22MbtTraceSanitizeResult(true, "expired", false, [], false, "", false, -1, _M0FP37xmatrix8hub__mbt16domain__policies37sanitize__agent__host__trace__historyN6constrS5543);
    }
    return new _M0TP37xmatrix8hub__mbt16domain__policies22MbtTraceSanitizeResult(true, "unavailable", false, [], false, "", false, -1, _M0FP37xmatrix8hub__mbt16domain__policies37sanitize__agent__host__trace__historyN6constrS5544);
  }
  if (input.hasBefore && !input.pagingHost) {
    return new _M0TP37xmatrix8hub__mbt16domain__policies22MbtTraceSanitizeResult(true, "available", false, [], false, "", false, -1, _M0FP37xmatrix8hub__mbt16domain__policies37sanitize__agent__host__trace__historyN6constrS5545);
  }
  if (input.hasHostNextCursor && !input.hostNextCursorValid) {
    return _M0FP37xmatrix8hub__mbt16domain__policies22invalid__trace__result();
  }
  if (input.rawEventCount > 500) {
    return _M0FP37xmatrix8hub__mbt16domain__policies22invalid__trace__result();
  }
  const _bind = [];
  const allowed = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < input.allowedChannelIds.length) {
      const _tmp$2 = input.allowedChannelIds;
      _M0MPB3Map3setGsbE(allowed, i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob(), true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const accepted = new _M0TPB5ArrayGRP37xmatrix8hub__mbt16domain__policies22MbtTraceCandidateInputE([], 0);
  const _bind$2 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  let any_ordered = false;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < input.candidates.length) {
      _L: {
        const _tmp$3 = input.candidates;
        const c = i >>> 0 < _tmp$3.length ? _tmp$3[i] : $oob();
        const id = _M0FP37xmatrix8hub__mbt16domain__policies19trace__bounded__str(c.id, 160);
        const ch = _M0FP37xmatrix8hub__mbt16domain__policies19trace__bounded__str(c.channelId, 180);
        if (id.length === 0 || (c.epochNsStr.length === 0 || (ch.length === 0 || _M0MPB3Map8containsGsbE(seen, id)))) {
          break _L;
        }
        _M0MPB3Map3setGsbE(seen, id, true);
        let _tmp$4;
        const _p$3 = c.eventType;
        const _p$4 = "event_published";
        if (!(_p$3 === _p$4)) {
          _tmp$4 = true;
        } else {
          _tmp$4 = !input.deferChannelAuthorization && !_M0MPB3Map8containsGsbE(allowed, ch);
        }
        if (_tmp$4) {
          break _L;
        }
        if (input.hasSince && !input.hasSinceOrder) {
          if (_M0FP37xmatrix8hub__mbt16domain__policies33compare__decimal__bigint__strings(c.epochNsStr, input.sinceEpochNsStr) < 0) {
            break _L;
          }
        }
        if (input.receivedOrder && (c.hasTraceOrderField && !c.hasValidTraceOrder)) {
          return _M0FP37xmatrix8hub__mbt16domain__policies22invalid__trace__result();
        }
        const has_ord = input.receivedOrder && c.hasValidTraceOrder;
        if (input.hasSinceOrder) {
          let _tmp$5;
          if (!has_ord) {
            _tmp$5 = true;
          } else {
            let _tmp$6;
            const _p$5 = c.traceOrderStreamId;
            const _p$6 = input.sinceOrderStreamId;
            if (!(_p$5 === _p$6)) {
              _tmp$6 = true;
            } else {
              _tmp$6 = c.traceOrderSequence < input.sinceOrderSequence;
            }
            _tmp$5 = _tmp$6;
          }
          if (_tmp$5) {
            return _M0FP37xmatrix8hub__mbt16domain__policies22invalid__trace__result();
          }
        }
        if (input.hasBeforeOrder) {
          let _tmp$5;
          if (!has_ord) {
            _tmp$5 = true;
          } else {
            const _p$5 = c.traceOrderStreamId;
            const _p$6 = input.beforeOrderStreamId;
            _tmp$5 = !(_p$5 === _p$6);
          }
          if (_tmp$5) {
            return _M0FP37xmatrix8hub__mbt16domain__policies22invalid__trace__result();
          }
        }
        if (input.hasBefore) {
          const cmp = _M0FP37xmatrix8hub__mbt16domain__policies20compare__trace__keys(has_ord, c.traceOrderStreamId, c.traceOrderSequence, c.epochNsStr, id, input.hasBeforeOrder, input.beforeOrderStreamId, input.beforeOrderSequence, input.beforeEpochNsStr, input.beforeId);
          if (cmp >= 0) {
            break _L;
          }
        }
        if (!c.isLlmTraceWithPayload) {
          break _L;
        }
        if (has_ord) {
          any_ordered = true;
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt16domain__policies12XEntityRangeE(accepted, c);
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (any_ordered) {
    if (0 >= accepted.len) {
      $panic();
    }
    const stream = accepted.buf[0].traceOrderStreamId;
    let _tmp$3 = 0;
    while (true) {
      const i = _tmp$3;
      if (i < accepted.len) {
        if (i < 0 || i >= accepted.len) {
          $panic();
        }
        const c = accepted.buf[i];
        let _tmp$4;
        if (!(input.receivedOrder && c.hasValidTraceOrder)) {
          _tmp$4 = true;
        } else {
          let _tmp$5;
          const _p$3 = c.traceOrderStreamId;
          if (!(_p$3 === stream)) {
            _tmp$5 = true;
          } else {
            let _tmp$6;
            if (i > 0) {
              const _tmp$7 = c.traceOrderSequence;
              const _bind$3 = i - 1 | 0;
              if (_bind$3 < 0 || _bind$3 >= accepted.len) {
                $panic();
              }
              _tmp$6 = _tmp$7 >= accepted.buf[_bind$3].traceOrderSequence;
            } else {
              _tmp$6 = false;
            }
            _tmp$5 = _tmp$6;
          }
          _tmp$4 = _tmp$5;
        }
        if (_tmp$4) {
          return _M0FP37xmatrix8hub__mbt16domain__policies22invalid__trace__result();
        }
        _tmp$3 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  } else {
    if (input.hasSinceOrder || input.hasBeforeOrder) {
      return _M0FP37xmatrix8hub__mbt16domain__policies22invalid__trace__result();
    }
    let _tmp$3 = 1;
    while (true) {
      const i = _tmp$3;
      if (i < accepted.len) {
        if (i < 0 || i >= accepted.len) {
          $panic();
        }
        const key = accepted.buf[i];
        const key_id = _M0FP37xmatrix8hub__mbt16domain__policies19trace__bounded__str(key.id, 160);
        let j = i - 1 | 0;
        while (true) {
          if (j >= 0) {
            const _bind$3 = j;
            if (_bind$3 < 0 || _bind$3 >= accepted.len) {
              $panic();
            }
            const cur = accepted.buf[_bind$3];
            const cur_id = _M0FP37xmatrix8hub__mbt16domain__policies19trace__bounded__str(cur.id, 160);
            const cmp = _M0FP37xmatrix8hub__mbt16domain__policies20compare__trace__keys(false, "", 0, key.epochNsStr, key_id, false, "", 0, cur.epochNsStr, cur_id);
            if (cmp > 0) {
              const _bind$4 = j + 1 | 0;
              const _bind$5 = j;
              if (_bind$5 < 0 || _bind$5 >= accepted.len) {
                $panic();
              }
              const _bind$6 = accepted.buf[_bind$5];
              if (_bind$4 < 0 || _bind$4 >= accepted.len) {
                $panic();
              }
              accepted.buf[_bind$4] = _bind$6;
              j = j - 1 | 0;
            } else {
              break;
            }
            continue;
          } else {
            break;
          }
        }
        const _bind$3 = j + 1 | 0;
        if (_bind$3 < 0 || _bind$3 >= accepted.len) {
          $panic();
        }
        accepted.buf[_bind$3] = key;
        _tmp$3 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const page_limit = input.maxEvents < 500 ? input.maxEvents : 500;
  const selected = new _M0TPB5ArrayGiE([], 0);
  let encoded_bytes = 0;
  let truncated = false;
  let skipped = false;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < accepted.len) {
      _L: {
        if (selected.len >= page_limit) {
          truncated = true;
          break;
        }
        if (i < 0 || i >= accepted.len) {
          $panic();
        }
        const size = accepted.buf[i].encodedBytes;
        if ((encoded_bytes + size | 0) > 921600) {
          if (selected.len === 0) {
            skipped = true;
            break _L;
          }
          truncated = true;
          break;
        }
        encoded_bytes = encoded_bytes + size | 0;
        if (i < 0 || i >= accepted.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGiE(selected, accepted.buf[i].index);
        break _L;
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const use_oldest = truncated && selected.len > 0;
  let oldest_idx;
  if (use_oldest) {
    const _bind$3 = selected.len - 1 | 0;
    if (_bind$3 < 0 || _bind$3 >= selected.len) {
      $panic();
    }
    oldest_idx = selected.buf[_bind$3];
  } else {
    oldest_idx = -1;
  }
  const is_complete = input.complete && (!truncated && (!skipped && (!input.hasHostNextCursor && selected.len === input.rawEventCount)));
  return new _M0TP37xmatrix8hub__mbt16domain__policies22MbtTraceSanitizeResult(true, "available", is_complete, _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(selected.buf, 0, selected.len)), !use_oldest && input.hasHostNextCursor, !use_oldest && input.hasHostNextCursor ? input.hostNextCursor : "", use_oldest, oldest_idx, undefined);
}
export { _M0FP37xmatrix8hub__mbt16domain__policies29compile__x__article__markdown as compileXArticleMarkdown, _M0FP37xmatrix8hub__mbt16domain__policies22postgres__sample__rate as postgresSampleRate, _M0FP37xmatrix8hub__mbt16domain__policies29build__postgres__query__point as buildPostgresQueryPoint, _M0FP37xmatrix8hub__mbt16domain__policies31build__postgres__session__point as buildPostgresSessionPoint, _M0FP37xmatrix8hub__mbt16domain__policies33build__postgres__readiness__point as buildPostgresReadinessPoint, _M0FP37xmatrix8hub__mbt16domain__policies34build__agent__launch__stage__point as buildAgentLaunchStagePoint, _M0FP37xmatrix8hub__mbt16domain__policies40is__memory__organizer__excluded__channel as isMemoryOrganizerExcludedChannel, _M0FP37xmatrix8hub__mbt16domain__policies37build__memory__organizer__request__id as buildMemoryOrganizerRequestId, _M0FP37xmatrix8hub__mbt16domain__policies26memory__organizer__request as memoryOrganizerRequest, _M0FP37xmatrix8hub__mbt16domain__policies29extract__json__object__string as extractJsonObjectString, _M0FP37xmatrix8hub__mbt16domain__policies34prepare__memory__organizer__answer as prepareMemoryOrganizerAnswer, _M0FP37xmatrix8hub__mbt16domain__policies45prepare__memory__organizer__reconcile__answer as prepareMemoryOrganizerReconcileAnswer, _M0FP37xmatrix8hub__mbt16domain__policies35normalize__memory__organizer__title as normalizeMemoryOrganizerTitle, _M0FP37xmatrix8hub__mbt16domain__policies34prepare__memory__organizer__create as prepareMemoryOrganizerCreate, _M0FP37xmatrix8hub__mbt16domain__policies31format__memory__organizer__tree as formatMemoryOrganizerTree, _M0FP37xmatrix8hub__mbt16domain__policies28format__page__for__reconcile as formatPageForReconcile, _M0FP37xmatrix8hub__mbt16domain__policies38find__matching__memory__section__block as findMatchingMemorySectionBlock, _M0FP37xmatrix8hub__mbt16domain__policies28remove__page__section__slice as removePageSectionSlice, _M0FP37xmatrix8hub__mbt16domain__policies22is__h1__markdown__body as isH1MarkdownBody, _M0FP37xmatrix8hub__mbt16domain__policies27append__h2__memory__section as appendH2MemorySection, _M0FP37xmatrix8hub__mbt16domain__policies22flow__activity__window as flowActivityWindow, _M0FP37xmatrix8hub__mbt16domain__policies25visible__human__user__ids as visibleHumanUserIds, _M0FP37xmatrix8hub__mbt16domain__policies32filter__online__human__user__ids as filterOnlineHumanUserIds, _M0FP37xmatrix8hub__mbt16domain__policies44build__human__member__presence__for__channel as buildHumanMemberPresenceForChannel, _M0FP37xmatrix8hub__mbt16domain__policies38build__encoded__human__presence__index as buildEncodedHumanPresenceIndex, _M0FP37xmatrix8hub__mbt16domain__policies26github__issue__source__ref as githubIssueSourceRef, _M0FP37xmatrix8hub__mbt16domain__policies30github__repository__is__public as githubRepositoryIsPublic, _M0FP37xmatrix8hub__mbt16domain__policies37github__webhook__repository__identity as githubWebhookRepositoryIdentity, _M0FP37xmatrix8hub__mbt16domain__policies46github__subscription__selection__from__command as githubSubscriptionSelectionFromCommand, _M0FP37xmatrix8hub__mbt16domain__policies51github__issue__unsubscribe__features__from__command as githubIssueUnsubscribeFeaturesFromCommand, _M0FP37xmatrix8hub__mbt16domain__policies32github__subscription__exceptions as githubSubscriptionExceptions, _M0FP37xmatrix8hub__mbt16domain__policies39github__subscription__subscriber__token as githubSubscriptionSubscriberToken, _M0FP37xmatrix8hub__mbt16domain__policies33github__subscription__subscribers as githubSubscriptionSubscribers, _M0FP37xmatrix8hub__mbt16domain__policies39with__github__subscription__subscribers as withGitHubSubscriptionSubscribers, _M0FP37xmatrix8hub__mbt16domain__policies35github__subscription__anchor__token as githubSubscriptionAnchorToken, _M0FP37xmatrix8hub__mbt16domain__policies28github__subscription__anchor as githubSubscriptionAnchor, _M0FP37xmatrix8hub__mbt16domain__policies34with__github__subscription__anchor as withGitHubSubscriptionAnchor, _M0FP37xmatrix8hub__mbt16domain__policies34next__github__repository__features as nextGitHubRepositoryFeatures, _M0FP37xmatrix8hub__mbt16domain__policies26github__delivery__excepted as githubDeliveryExcepted, _M0FP37xmatrix8hub__mbt16domain__policies36github__feature__for__webhook__event as githubFeatureForWebhookEvent, _M0FP37xmatrix8hub__mbt16domain__policies30github__webhook__message__body as githubWebhookMessageBody, _M0FP37xmatrix8hub__mbt16domain__policies40github__repository__webhook__event__spec as githubRepositoryWebhookEventSpec, _M0FP37xmatrix8hub__mbt16domain__policies38commit__group__sha__for__workflow__run as commitGroupShaForWorkflowRun, _M0FP37xmatrix8hub__mbt16domain__policies34github__subscription__block__token as githubSubscriptionBlockToken, _M0FP37xmatrix8hub__mbt16domain__policies40github__subscription__block__message__id as githubSubscriptionBlockMessageId, _M0FP37xmatrix8hub__mbt16domain__policies33workflow__run__conclusion__status as workflowRunConclusionStatus, _M0FP37xmatrix8hub__mbt16domain__policies31prepare__pr__status__transition as preparePrStatusTransition, _M0FP37xmatrix8hub__mbt16domain__policies32finalize__pr__status__transition as finalizePrStatusTransition, _M0FP37xmatrix8hub__mbt16domain__policies41prepare__workflow__run__group__transition as prepareWorkflowRunGroupTransition, _M0FP37xmatrix8hub__mbt16domain__policies42finalize__workflow__run__group__transition as finalizeWorkflowRunGroupTransition, _M0FP37xmatrix8hub__mbt16domain__policies29work__target__metadata__value as workTargetMetadataValue, _M0FP37xmatrix8hub__mbt16domain__policies30work__target__instance__id__of as workTargetInstanceIdOf, _M0FP37xmatrix8hub__mbt16domain__policies31effective__edit__mention__scope as effectiveEditMentionScope, _M0FP37xmatrix8hub__mbt16domain__policies37canonical__edit__wake__mention__scope as canonicalEditWakeMentionScope, _M0FP37xmatrix8hub__mbt16domain__policies20added__summon__texts as addedSummonTexts, _M0FP37xmatrix8hub__mbt16domain__policies38should__resolve__default__work__target as shouldResolveDefaultWorkTarget, _M0FP37xmatrix8hub__mbt16domain__policies32is__structural__context__message as isStructuralContextMessage, _M0FP37xmatrix8hub__mbt16domain__policies34channel__message__delivery__intent as channelMessageDeliveryIntent, _M0FP37xmatrix8hub__mbt16domain__policies41agent__channel__message__delivery__intent as agentChannelMessageDeliveryIntent, _M0FP37xmatrix8hub__mbt16domain__policies44agent__channel__message__requests__interrupt as agentChannelMessageRequestsInterrupt, _M0FP37xmatrix8hub__mbt16domain__policies35agent__channel__message__may__steer as agentChannelMessageMaySteer, _M0FP37xmatrix8hub__mbt16domain__policies36agent__edited__message__should__wake as agentEditedMessageShouldWake, _M0FP37xmatrix8hub__mbt16domain__policies34agent__edited__message__may__steer as agentEditedMessageMaySteer, _M0FP37xmatrix8hub__mbt16domain__policies35normalize__channel__message__fields as normalizeChannelMessageFields, _M0FP37xmatrix8hub__mbt16domain__policies37has__new__unresolved__attachment__ref as hasNewUnresolvedAttachmentRef, _M0FP37xmatrix8hub__mbt16domain__policies39reconcile__unresolved__attachment__refs as reconcileUnresolvedAttachmentRefs, _M0FP37xmatrix8hub__mbt16domain__policies40canonicalize__attachment__refs__by__list as canonicalizeAttachmentRefsByList, _M0FP37xmatrix8hub__mbt16domain__policies29remap__attachment__slot__refs as remapAttachmentSlotRefs, _M0FP37xmatrix8hub__mbt16domain__policies28agent__host__trace__wait__ms as agentHostTraceWaitMs, _M0FP37xmatrix8hub__mbt16domain__policies38agent__host__trace__budget__can__start as agentHostTraceBudgetCanStart, _M0FP37xmatrix8hub__mbt16domain__policies37agent__host__trace__budget__can__join as agentHostTraceBudgetCanJoin, _M0FP37xmatrix8hub__mbt16domain__policies41parse__agent__host__trace__legacy__cursor as parseAgentHostTraceLegacyCursor, _M0FP37xmatrix8hub__mbt16domain__policies37sanitize__agent__host__trace__history as sanitizeAgentHostTraceHistory }
//# sourceMappingURL=domain_policies.js.map
