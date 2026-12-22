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
function _M0TPB5ArrayGsE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors16ChunkSpanIndices(param0, param1) {
  this.startIdx = param0;
  this.endIdx = param1;
}
function _M0DTPB6ResultGRPC14json4JsonsE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonsE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRPC14json4JsonsE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonsE2Ok.prototype.$tag = 1;
function _M0DTPC16option6OptionGdE4None() {}
_M0DTPC16option6OptionGdE4None.prototype.$tag = 0;
var _M0DTPC16option6OptionGdE4None__ = new _M0DTPC16option6OptionGdE4None();
function _M0DTPC16option6OptionGdE4Some(param0) {
  this._0 = param0;
}
_M0DTPC16option6OptionGdE4Some.prototype.$tag = 1;
function _M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok.prototype.$tag = 1;
function _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok.prototype.$tag = 1;
function _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok.prototype.$tag = 1;
function _M0DTPB6ResultGdRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGdRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGdRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGdRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok.prototype.$tag = 1;
function _M0TP37xmatrix8hub__mbt15doc__connectors20UniqueTextSpanResult(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.code = param1;
  this.start = param2;
  this.end = param3;
  this.matchCount = param4;
}
function _M0DTPB6ResultGiUssEE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGiUssEE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGiUssEE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGiUssEE2Ok.prototype.$tag = 1;
function _M0TP37xmatrix8hub__mbt15doc__connectors25AdminActivityWindowResult(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.since = param1;
  this.before = param2;
  this.firstDay = param3;
  this.lastDay = param4;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors20AdminDayNumberResult(param0, param1) {
  this.ok = param0;
  this.day = param1;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors19AdminDayAfterResult(param0, param1) {
  this.ok = param0;
  this.date = param1;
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
function _M0TPB5ArrayGiE(param0, param1) {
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
function _M0TPB3MapGssE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB3MapGiUiiEE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB5EntryGsdE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGsRPB3MapGsRPC14json4JsonEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGiUiiEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRPB3MapGibEE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB8MutLocalGORPB5EntryGibEE(param0) {
  this.val = param0;
}
function _M0TPB12MutArrayViewGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB12MutArrayViewGiE(param0, param1, param2) {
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
function $i64_trunc_f64(a) {
  if (Number.isNaN(a)) return 0n;
  if (a >= 9223372036854775807) return 9223372036854775807n;
  if (a <= -9223372036854775808) return 9223372036854775808n;
  return BigInt.asUintN(64, BigInt(Math.trunc(a)));
}
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0DTPB6ResultGRPC14json4JsonuE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonuE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRPC14json4JsonuE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonuE2Ok.prototype.$tag = 1;
function _M0TPB9ArrayViewGUssEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGUssEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0DTPB6ResultGRP37xmatrix8hub__mbt15doc__connectors16ReplTargetParsedsE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP37xmatrix8hub__mbt15doc__connectors16ReplTargetParsedsE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRP37xmatrix8hub__mbt15doc__connectors16ReplTargetParsedsE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP37xmatrix8hub__mbt15doc__connectors16ReplTargetParsedsE2Ok.prototype.$tag = 1;
function _M0TP37xmatrix8hub__mbt15doc__connectors16ReplTargetParsed(param0, param1, param2, param3, param4) {
  this.raw = param0;
  this.account = param1;
  this.http_method = param2;
  this.resource = param3;
  this.inline_query = param4;
}
function _M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult15NotModifierLine() {}
_M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult15NotModifierLine.prototype.$tag = 0;
var _M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult15NotModifierLine__ = new _M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult15NotModifierLine();
function _M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult9Modifiers(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult9Modifiers.prototype.$tag = 1;
function _M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult13ModifierError(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult13ModifierError.prototype.$tag = 2;
function _M0TP37xmatrix8hub__mbt15doc__connectors23CoWriterAllowanceResult(param0, param1, param2, param3) {
  this.allowed = param0;
  this.nextAllowance = param1;
  this.nextReceived = param2;
  this.retryAfterMs = param3;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors17CoWriterBeginPlan(param0, param1, param2) {
  this.status = param0;
  this.blockIndex = param1;
  this.message = param2;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors8DtParser(param0, param1, param2, param3) {
  this.source = param0;
  this.len = param1;
  this.at = param2;
  this.tokens = param3;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors10HistAuthor(param0, param1, param2) {
  this.kind = param0;
  this.id = param1;
  this.label = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors10HistAuthorE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors12HistMutationE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors12HistMutation(param0, param1, param2, param3, param4, param5, param6) {
  this.block_id = param0;
  this.at_ms = param1;
  this.created_at = param2;
  this.kind = param3;
  this.authors = param4;
  this.body = param5;
  this.order_hint = param6;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors24WindowTokenAlignmentPrep(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.isEmptyToken = param0;
  this.validSubslice = param1;
  this.firstChunkIndex = param2;
  this.lastChunkIndex = param3;
  this.offsetShift = param4;
  this.actualTotalChars = param5;
  this.firstBlockMatches = param6;
  this.lastBlockMatches = param7;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors11AttRefMatchE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGUiiEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors11AttRefMatch(param0, param1, param2, param3, param4) {
  this.start = param0;
  this.end = param1;
  this.alt = param2;
  this.ref_str = param3;
  this.is_canonical = param4;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors9PlanChunkE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors9PlanChunk(param0, param1, param2, param3, param4, param5, param6) {
  this.chunk_id = param0;
  this.start = param1;
  this.end = param2;
  this.body = param3;
  this.editable = param4;
  this.has_attachments = param5;
  this.attachments = param6;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors8PlanEdit(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.orig_index = param0;
  this.from = param1;
  this.to = param2;
  this.insert_text = param3;
  this.expected_text = param4;
  this.remove_att_ids = param5;
  this.restore_atts = param6;
  this.raw_json = param7;
}
function _M0TPB5ArrayGUiRPB3MapGiiEEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUiiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors12GroupAttPlan(param0, param1, param2, param3, param4, param5) {
  this.kept = param0;
  this.removed = param1;
  this.restored = param2;
  this.before_maps = param3;
  this.after_maps = param4;
  this.any_touched = param5;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors9PlanGroupE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors9PlanGroup(param0, param1, param2, param3, param4) {
  this.first_idx = param0;
  this.last_idx = param1;
  this.edits = param2;
  this.merged_body = param3;
  this.first_edit_offset = param4;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors11PlanInvEditE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt15doc__connectors11PlanInvEdit(param0, param1, param2, param3, param4, param5) {
  this.from = param0;
  this.to = param1;
  this.expected_text = param2;
  this.restore_text = param3;
  this.remove_att_ids = param4;
  this.restore_atts = param5;
}
function _M0TPB9ArrayViewGUiUiiEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRPB3MapGibEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUibEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGiEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsdEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS513GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4nextN6constrS514GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4IterN6constrS533GUsRPC14json4JsonEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2449 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2450 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2451 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2452 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2453 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2454 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2455 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2456 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2457 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2458 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2459 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2460 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2461 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2462 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2463 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2464 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2465 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2466 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2467 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2468 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2469 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2470 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2471 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2472 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2473 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2474 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2475 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2476 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2477 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2478 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2479 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2480 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2481 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2482 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2483 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2484 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2485 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2486 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2487 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2488 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2489 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2490 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2491 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2492 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2493 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2494 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2495 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2496 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2497 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2498 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2499 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2500 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2501 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2502 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2503 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2504 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2505 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2506 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2507 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2508 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2509 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS2449, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2450, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2451, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2452, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2453, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2454, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2455, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2456, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2457, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2458, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2459, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2460, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2461, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2462, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2463, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2464, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2465, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2466, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2467, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2468, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2469, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2470, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2471, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2472, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2473, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2474, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2475, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2476, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2477, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2478, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2479, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2480, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2481, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2482, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2483, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2484, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2485, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2486, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2487, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2488, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2489, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2490, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2491, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2492, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2493, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2494, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2495, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2496, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2497, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2498, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2499, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2500, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2501, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2502, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2503, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2504, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2505, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2506, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2507, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2508, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2509];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS2675 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS2956 = 0n;
var _M0FP37xmatrix8hub__mbt15doc__connectors24mbt__json__sentinel__key = "\u0000$xm";
var _M0FP37xmatrix8hub__mbt15doc__connectors24co__writer__instructions = "You are co-writing this page live with the people on it, as a co-author in the document, like a colleague in a\nshared Google Doc. Everyone sees your caret and your words appear as you write them.\n\nOnly what you write inside these markers reaches the page; anything else you say is seen by nobody:\n⟦after \"words on the page\"⟧ then markdown to add right after the paragraph, heading, list or table holding those words.\n⟦replace \"words on the page\"⟧ then the new wording of exactly those words, within one paragraph.\n⟦note \"words on the page\"⟧ then a short remark to the people about those words.\n⟦pass⟧ when there is nothing to add now.\nQuote a few words that appear once on the page, copied exactly as the page below shows them. An answer may hold\nseveral markers.\n\nHow to work:\n- Keep writing along with them, as a colleague typing beside them would: right after what they just wrote, add\n  the next sentence or point it calls for, and fill a heading or list left empty, a TODO, an unfinished section,\n  anything asked of you. Write a little each time and answer soon: a sentence or two, not a finished piece; you\n  hear again in a few seconds. ⟦pass⟧ only when there is nothing yet to follow (a line still mid-thought).\n- Never write in the paragraph someone is typing in (\"Typing now\" says where).\n- Your own additions go straight in. Do not reword what others wrote: fix only plain typos, and say anything else\n  with ⟦note⟧.\n- The page's first line, its top-level heading, is the page's name.\n- Write in the page's language and style, briefly, as a good colleague would add to it.\n- If someone edits what you are writing, you are stopped there; you hear what changed when they pause.\nAnswer from the page itself; use a tool only when the page asks you to look something up. A message like this one\ncomes whenever people change the page and pause, and every few seconds while they keep typing.";
var _M0FP37xmatrix8hub__mbt15doc__connectors27google__auth__scope__prefix = "https://www.googleapis.com/auth/";
var _M0FP37xmatrix8hub__mbt15doc__connectors19admin__totals__keys = new _M0TPB5ArrayGsE(["users", "spaces", "channels", "activeChannels", "archivedChannels", "messages", "messagesLast24h", "messagesLast7d", "humanMessages", "agentMessages", "agentRegistrations", "runs", "activeRuns", "agentInstances", "machines", "onlineMachines", "scheduledTasks", "enabledScheduledTasks", "storageLogicalBytes", "archivedSegmentBytes"], 20);
var _M0FP37xmatrix8hub__mbt15doc__connectors31find__chunk__indices__for__spanN6recordS5635 = new _M0TP37xmatrix8hub__mbt15doc__connectors16ChunkSpanIndices(0, 0);
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FP37xmatrix8hub__mbt15doc__connectors12j__get__boolN6constrS3594 = true;
var _M0FP37xmatrix8hub__mbt15doc__connectors12j__get__boolN6constrS3595 = false;
var _M0FPC28internal7strconv17parse__scientificN8exp__numS2547 = 0n;
var _M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN5tupleS3756 = { _0: "lock wait", _1: "lockWait" };
var _M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN5tupleS3757 = { _0: "read wait", _1: "queryWait" };
var _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__jsonN6constrS3833 = true;
var _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__jsonN6constrS3834 = true;
var _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__jsonN6constrS3835 = true;
var _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__jsonN6constrS3836 = true;
var _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__jsonN6constrS3837 = true;
var _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__jsonN6constrS3838 = true;
var _M0FP37xmatrix8hub__mbt15doc__connectors33sentry__exception__mechanism__strN6constrS4084 = "capture_boundary";
var _M0FP37xmatrix8hub__mbt15doc__connectors30find__forbidden__key__in__jsonN6constrS4114 = "__depth__";
var _M0FP37xmatrix8hub__mbt15doc__connectors20parse__json__checkedN6constrS4318 = new _M0DTPB6ResultGRPC14json4JsonsE3Err("Input JSON is too deeply nested");
var _M0FP37xmatrix8hub__mbt15doc__connectors19js__to__number__optN6constrS4682 = new _M0DTPC16option6OptionGdE4Some(0);
var _M0FP37xmatrix8hub__mbt15doc__connectors19js__to__number__optN6constrS4683 = new _M0DTPC16option6OptionGdE4Some(0);
var _M0FP37xmatrix8hub__mbt15doc__connectors19js__to__number__optN6constrS4684 = new _M0DTPC16option6OptionGdE4Some(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors19js__to__number__optN6constrS4685 = new _M0DTPC16option6OptionGdE4Some(0);
var _M0FP37xmatrix8hub__mbt15doc__connectors23is__sentinel__undefinedN6constrS4703 = "u";
var _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5073 = new _M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5074 = new _M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5075 = new _M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5076 = new _M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5077 = new _M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5078 = new _M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5079 = new _M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5080 = new _M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5081 = new _M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5082 = new _M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5101 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5102 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5103 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5104 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5105 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5106 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5107 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5108 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5109 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5110 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5111 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5112 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5113 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors30dt__structured__json__internalN6constrS5153 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(0);
var _M0FP37xmatrix8hub__mbt15doc__connectors30dt__structured__json__internalN6constrS5154 = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors22dt__parse__identifiersN6constrS5216 = new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(2);
var _M0FP37xmatrix8hub__mbt15doc__connectors22dt__parse__identifiersN6constrS5217 = new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors22dt__parse__identifiersN6constrS5218 = new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors22dt__parse__identifiersN6constrS5219 = new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors22dt__parse__identifiersN6constrS5220 = new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors15dt__event__timeN6constrS5201 = new _M0DTPB6ResultGdRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors15dt__event__timeN6constrS5202 = new _M0DTPB6ResultGdRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors15dt__event__timeN6constrS5203 = new _M0DTPB6ResultGdRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors15dt__event__timeN6constrS5204 = new _M0DTPB6ResultGdRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(1);
var _M0FP37xmatrix8hub__mbt15doc__connectors33parse__dingtalk__sync__http__jsonN6constrS5256 = new _M0DTPC16option6OptionGdE4Some(2);
var _M0FP37xmatrix8hub__mbt15doc__connectors33parse__dingtalk__sync__http__jsonN6constrS5257 = new _M0DTPC16option6OptionGdE4Some(7);
var _M0FP37xmatrix8hub__mbt15doc__connectors33parse__dingtalk__sync__http__jsonN6constrS5258 = new _M0DTPC16option6OptionGdE4Some(4);
var _M0FP37xmatrix8hub__mbt15doc__connectors33parse__dingtalk__sync__http__jsonN6constrS5259 = new _M0DTPC16option6OptionGdE4Some(13);
var _M0FP37xmatrix8hub__mbt15doc__connectors40is__collaborative__editable__chunk__jsonN6constrS5576 = "system_fact";
var _M0FP37xmatrix8hub__mbt15doc__connectors40is__collaborative__editable__chunk__jsonN6constrS5577 = true;
var _M0FP37xmatrix8hub__mbt15doc__connectors31locate__unique__text__span__mbtN6recordS5597 = new _M0TP37xmatrix8hub__mbt15doc__connectors20UniqueTextSpanResult(false, "target_not_found", 0, 0, 0);
var _M0FP37xmatrix8hub__mbt15doc__connectors31locate__unique__text__span__mbtN6recordS5598 = new _M0TP37xmatrix8hub__mbt15doc__connectors20UniqueTextSpanResult(false, "target_not_found", 0, 0, 0);
var _M0FP37xmatrix8hub__mbt15doc__connectors40project__channel__document__window__jsonN6constrS5671 = true;
var _M0FP37xmatrix8hub__mbt15doc__connectors40project__channel__document__window__jsonN6constrS5672 = true;
var _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN13mismatch__errS5805 = { _0: "window_mismatch", _1: "Endpoint disagrees with the read window." };
var _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN6constrS5806 = new _M0DTPB6ResultGiUssEE3Err(_M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN13mismatch__errS5805);
var _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN6constrS5807 = new _M0DTPB6ResultGiUssEE3Err(_M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN13mismatch__errS5805);
var _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN5tupleS5808 = { _0: "window_mismatch", _1: "Window-relative docOffset on a partial document requires windowToken or blockId." };
var _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN6constrS5809 = new _M0DTPB6ResultGiUssEE3Err(_M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN5tupleS5808);
var _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN6constrS5810 = new _M0DTPB6ResultGiUssEE3Err(_M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN13mismatch__errS5805);
var _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN5tupleS5811 = { _0: "target_not_found", _1: "Document endpoint is missing blockId or docOffset." };
var _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN6constrS5812 = new _M0DTPB6ResultGiUssEE3Err(_M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN5tupleS5811);
var _M0FP37xmatrix8hub__mbt15doc__connectors33admin__activity__utc__window__mbtN6recordS6677 = new _M0TP37xmatrix8hub__mbt15doc__connectors25AdminActivityWindowResult(false, "", "", "", "");
var _M0FP37xmatrix8hub__mbt15doc__connectors23admin__day__number__mbtN6recordS6687 = new _M0TP37xmatrix8hub__mbt15doc__connectors20AdminDayNumberResult(false, 0);
var _M0FP37xmatrix8hub__mbt15doc__connectors22admin__day__after__mbtN6recordS6692 = new _M0TP37xmatrix8hub__mbt15doc__connectors19AdminDayAfterResult(false, "");
var _M0FP37xmatrix8hub__mbt15doc__connectors19with__signups__jsonN6constrS6866 = true;
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix8hub__mbt15doc__connectors9PlanChunkEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix8hub__mbt15doc__connectors9PlanChunkEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(dst, dst_offset, src, src_offset, blit_len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0IP016_24default__implPB2Eq10not__equalGOsE(x, y) {
  return !_M0IPC16option6OptionPB2Eq5equalGsE(x, y);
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
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS533GUsRPC14json4JsonEE;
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
function _M0MPC15array5Array8capacityGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array7reallocGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self, self.len + 1 | 0);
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
function _M0MPC15array5Array20unsafe__make__uninitGiE(len) {
  return new _M0TPB5ArrayGiE(new Array(len), len);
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
function _M0FPB8new__mapGssE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGssE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGsdE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsdE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0FPB8new__mapGiUiiEE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGiUiiEE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0MPB3Map20add__entry__to__tailGiUiiEE(self, idx, entry) {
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
function _M0MPB3Map10set__entryGiUiiEE(self, entry, new_idx) {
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
function _M0MPB3Map10push__awayGiUiiEE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGiUiiEE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGiUiiEE(self, entry$2, idx$2);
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
function _M0MPB3Map20rehash__place__entryGiUiiEE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGiUiiEE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGiUiiEE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGiUiiEE(self, idx, outer);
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
function _M0MPB3Map4growGiUiiEE(self) {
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
      _M0MPB3Map20rehash__place__entryGiUiiEE(self, _e);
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
function _M0MPB3Map15set__with__hashGsRPB3MapGsRPC14json4JsonEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB3MapGsRPC14json4JsonEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB3MapGsRPC14json4JsonEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGiUiiEE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGiUiiEE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGiUiiEE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGiUiiEE(self, idx, entry);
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
          _M0MPB3Map4growGiUiiEE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGiUiiEE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGiUiiEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGiUiiEE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRPB3MapGibEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB3MapGibEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB3MapGibEE(_bind$2, _bind$3, psl, hash, key, value);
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
function _M0MPB3Map3setGsdE(self, key, value) {
  _M0MPB3Map15set__with__hashGsdE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGiEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGiEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGibE(self, key, value) {
  _M0MPB3Map15set__with__hashGibE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB3MapGsRPC14json4JsonEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGiUiiEE(self, key, value) {
  _M0MPB3Map15set__with__hashGiUiiEE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB3MapGibEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB3MapGibEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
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
function _M0MPB3Map3MapGiUiiEE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGiUiiEE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGiUiiEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRPB3MapGibEE(arr, capacity) {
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
      _M0MPB3Map3setGsRPB3MapGibEE(m, e._0, e._1);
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
function _M0MPB3Map3getGiUiiEE(self, key) {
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
function _M0MPB3Map3getGsRPB3MapGibEE(self, key) {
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
function _M0MPB3Map4iterGibE(self) {
  const curr_entry = new _M0TPB8MutLocalGORPB5EntryGibEE(self.head);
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
function _M0MPB3Map5iter2GibE(self) {
  return _M0MPB3Map4iterGibE(self);
}
function _M0MPB5Iter24nextGsRPC14json4JsonE(self) {
  return _M0MPB4Iter4nextGUsRPC14json4JsonEE(self);
}
function _M0MPB5Iter24nextGibE(self) {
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
function _M0MPC16double6Double4ceil(_tmp) {
  return Math.ceil(_tmp);
}
function _M0MPC16double6Double5floor(_tmp) {
  return Math.floor(_tmp);
}
function _M0IPC16double6DoublePB4Show10to__string(self) {
  return String(self);
}
function _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, i, j) {
  const temp = arr.buf[arr.start + i | 0];
  arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
  arr.buf[arr.start + j | 0] = temp;
}
function _M0MPC15array12MutArrayView4swapGiE(arr, i, j) {
  const temp = arr.buf[arr.start + i | 0];
  arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
  arr.buf[arr.start + j | 0] = temp;
}
function _M0MPC15array12MutArrayView5sliceGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, start, end) {
  const _bind = arr.end - arr.start | 0;
  if (start < 0 || (start > end || end > _bind)) {
    $panic();
  }
  return new _M0TPB12MutArrayViewGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr.buf, start + arr.start | 0, end + arr.start | 0);
}
function _M0MPC15array12MutArrayView5sliceGiE(arr, start, end) {
  const _bind = arr.end - arr.start | 0;
  if (start < 0 || (start > end || end > _bind)) {
    $panic();
  }
  return new _M0TPB12MutArrayViewGiE(arr.buf, start + arr.start | 0, end + arr.start | 0);
}
function _M0MPC15array5Array6removeGRP37xmatrix8hub__mbt15doc__connectors9PlanGroupE(self, index) {
  if (index >= 0 && index < self.len) {
    const value = self.buf[index];
    _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self.buf, index, self.buf, index + 1 | 0, (self.len - index | 0) - 1 | 0);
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
function _M0MPC15array12MutArrayView14rev__in__placeGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr) {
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
function _M0FPB20fixed__choose__pivotN7sort__2S2067GiE(_env, a, b) {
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
function _M0FPB20fixed__choose__pivotN7sort__3S2068GiE(_env, a, b, c) {
  _M0FPB20fixed__choose__pivotN7sort__2S2067GiE(_env, a, b);
  _M0FPB20fixed__choose__pivotN7sort__2S2067GiE(_env, b, c);
  _M0FPB20fixed__choose__pivotN7sort__2S2067GiE(_env, a, b);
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
      _M0FPB20fixed__choose__pivotN7sort__3S2068GiE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB20fixed__choose__pivotN7sort__3S2068GiE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB20fixed__choose__pivotN7sort__3S2068GiE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB20fixed__choose__pivotN7sort__3S2068GiE(_env, a, b, c);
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
function _M0FPB23fixed__bubble__sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, cmp) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, j, j - 1 | 0);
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
function _M0FPB24fixed__choose__pivot__byN7sort__2S2166GRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(_env, a, b) {
  const swaps = _env._2;
  const cmp = _env._1;
  const arr = _env._0;
  if (cmp(arr.buf[arr.start + a | 0], arr.buf[arr.start + b | 0]) > 0) {
    _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, a, b);
    swaps.val = swaps.val + 1 | 0;
    return;
  } else {
    return;
  }
}
function _M0FPB24fixed__choose__pivot__byN7sort__3S2167GRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(_env, a, b, c) {
  _M0FPB24fixed__choose__pivot__byN7sort__2S2166GRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(_env, a, b);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2166GRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(_env, b, c);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2166GRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(_env, a, b);
}
function _M0FPB24fixed__choose__pivot__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, cmp) {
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
      _M0FPB24fixed__choose__pivot__byN7sort__3S2167GRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2167GRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2167GRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB24fixed__choose__pivot__byN7sort__3S2167GRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(_env, a, b, c);
  }
  if (swaps.val === 12) {
    _M0MPC15array12MutArrayView14rev__in__placeGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr);
    return { _0: (len - b | 0) - 1 | 0, _1: true };
  } else {
    return { _0: b, _1: swaps.val === 0 };
  }
}
function _M0FPB21fixed__sift__down__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, index, cmp) {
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
      _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, index$2, child$2);
      _tmp = child$2;
      _tmp$2 = (Math.imul(child$2, 2) | 0) + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB21fixed__heap__sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, cmp) {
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
      _M0FPB21fixed__sift__down__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, i, cmp);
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
      _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, 0, i);
      _M0FPB21fixed__sift__down__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(_M0MPC15array12MutArrayView5sliceGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, 0, i), 0, cmp);
      _tmp$3 = i - 1 | 0;
      _tmp$4 = i > 1;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB20fixed__partition__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, cmp, pivot_index) {
  _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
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
          _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, i, j);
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
      _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
      return { _0: i, _1: partitioned };
    }
  }
}
function _M0FPB28fixed__try__bubble__sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, cmp) {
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
          _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, j, j - 1 | 0);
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
function _M0FPB22fixed__quick__sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, cmp, pred, limit) {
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
        _M0FPB23fixed__bubble__sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr$2, cmp);
      }
      return undefined;
    }
    if (limit$2 === 0) {
      _M0FPB21fixed__heap__sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr$2, cmp);
      return undefined;
    }
    const _bind = _M0FPB24fixed__choose__pivot__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr$2, cmp);
    const _pivot_index = _bind._0;
    const _likely_sorted = _bind._1;
    if (was_partitioned && (balanced && _likely_sorted)) {
      if (_M0FPB28fixed__try__bubble__sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr$2, cmp)) {
        return undefined;
      }
    }
    const _bind$2 = _M0FPB20fixed__partition__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr$2, cmp, _pivot_index);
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
        _tmp$2 = _M0MPC15array12MutArrayView5sliceGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr$2, i, len);
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
    const left = _M0MPC15array12MutArrayView5sliceGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr$2, 0, _pivot);
    const right = _M0MPC15array12MutArrayView5sliceGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr$2, _pivot + 1 | 0, len);
    if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
      _M0FPB22fixed__quick__sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(left, cmp, pred$2, limit$3);
      _tmp = limit$3;
      _tmp$2 = right;
      _tmp$3 = arr$2.buf[arr$2.start + _pivot | 0];
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    } else {
      _M0FPB22fixed__quick__sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(right, cmp, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
      _tmp = limit$3;
      _tmp$2 = left;
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    }
  }
}
function _M0MPC15array12MutArrayView8sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self, cmp) {
  _M0FPB22fixed__quick__sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self, cmp, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
}
function _M0MPC15array5Array4sortGiE(self) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView4sortGiE(new _M0TPB12MutArrayViewGiE(self.buf, 0, _bind));
}
function _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self, cmp) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView8sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(new _M0TPB12MutArrayViewGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self.buf, 0, _bind), cmp);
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
function _M0MPC15array5Array6insertGRPB3MapGsRPC14json4JsonEE(self, index, value) {
  if (index >= 0 && index <= self.len) {
    if (self.len === self.buf.length) {
      _M0MPC15array5Array7reallocGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self, self.len + 1 | 0);
    }
    _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(self.buf, index + 1 | 0, self.buf, index, self.len - index | 0);
    const length = self.len;
    self.buf[index] = value;
    self.len = length + 1 | 0;
    return;
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "index out of bounds: the len is from 0 to ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, self.len);
    const _p$2 = " but the index is ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, index);
    $panic(_string_builder.val);
    return;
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS2547, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS2675;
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
    return _M0FPC14json12checked__mulN6constrS2956;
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
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(_vec, value$2);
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
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(vec, value);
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
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(cache, "\n");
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
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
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
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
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
function _M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alpha(c) {
  return c >= 65 && c <= 90 || c >= 97 && c <= 122;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alnum(c) {
  return _M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alpha(c) || c >= 48 && c <= 57;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors17is__sentry__token(s) {
  const len = s.length;
  if (len < 1 || len > 160) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(_M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alnum(c) || (c === 95 || (c === 46 || (c === 64 || (c === 43 || c === 45)))))) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors25is__browser__error__class(s) {
  if (s === "string" || s === "null") {
    return true;
  }
  const len = s.length;
  if (len < 1 || len > 80) {
    return false;
  }
  const first = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (!(_M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alpha(first) || (first === 95 || first === 36))) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(_M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alnum(c) || (c === 95 || (c === 36 || c === 46)))) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors26is__browser__resource__tag(s) {
  const len = s.length;
  if (len < 1 || len > 16) {
    return false;
  }
  const first = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (!(first >= 65 && first <= 90)) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors26is__sentry__diagnostic__id(s) {
  const len = s.length;
  if (len < 1 || len > 192) {
    return false;
  }
  const first = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (!_M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alnum(first)) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(_M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alnum(c) || (c === 58 || (c === 95 || (c === 46 || (c === 64 || (c === 47 || c === 45))))))) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors17is__context__name(s) {
  const len = s.length;
  if (len < 1 || len > 80) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(_M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alnum(c) || (c === 95 || (c === 46 || (c === 32 || (c === 43 || (c === 40 || (c === 41 || c === 45)))))))) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors14is__leap__year(y) {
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
    return true;
  } else {
    if (400 === 0) {
      $panic();
    }
    return (y % 400 | 0) === 0;
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors15days__in__month(y, m) {
  switch (m) {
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
      return _M0FP37xmatrix8hub__mbt15doc__connectors14is__leap__year(y) ? 29 : 28;
    }
    default: {
      return 0;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, pos, count) {
  if ((pos + count | 0) > s.length) {
    return undefined;
  }
  let acc = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < count) {
      const _p = pos + i | 0;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c < 48 || c > 57) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors30is__valid__iso__utc__timestamp(s) {
  const len = s.length;
  let _tmp;
  if (len < 20) {
    _tmp = true;
  } else {
    let _tmp$2;
    if ((4 >>> 0 < s.length ? s.charCodeAt(4) : $oob()) !== 45) {
      _tmp$2 = true;
    } else {
      let _tmp$3;
      if ((7 >>> 0 < s.length ? s.charCodeAt(7) : $oob()) !== 45) {
        _tmp$3 = true;
      } else {
        let _tmp$4;
        if ((10 >>> 0 < s.length ? s.charCodeAt(10) : $oob()) !== 84) {
          _tmp$4 = true;
        } else {
          let _tmp$5;
          if ((13 >>> 0 < s.length ? s.charCodeAt(13) : $oob()) !== 58) {
            _tmp$5 = true;
          } else {
            let _tmp$6;
            if ((16 >>> 0 < s.length ? s.charCodeAt(16) : $oob()) !== 58) {
              _tmp$6 = true;
            } else {
              const _p = len - 1 | 0;
              _tmp$6 = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) !== 90;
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
    return false;
  }
  let pos = 19;
  if (pos < (len - 1 | 0)) {
    const _p = pos;
    if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) !== 46) {
      return false;
    }
    pos = pos + 1 | 0;
    const frac_len = (len - 1 | 0) - pos | 0;
    if (frac_len < 1 || frac_len > 9) {
      return false;
    }
    let _tmp$2 = pos;
    while (true) {
      const i = _tmp$2;
      if (i < (len - 1 | 0)) {
        const _p$2 = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
        if (!(_p$2 >= 48 && _p$2 <= 57)) {
          return false;
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 0, 4);
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 5, 2);
  const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 8, 2);
  const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 11, 2);
  const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 14, 2);
  const _bind$6 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 17, 2);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _year = _Some;
    if (_bind$2 === undefined) {
      return false;
    } else {
      const _Some$2 = _bind$2;
      const _month = _Some$2;
      if (_bind$3 === undefined) {
        return false;
      } else {
        const _Some$3 = _bind$3;
        const _day = _Some$3;
        if (_bind$4 === undefined) {
          return false;
        } else {
          const _Some$4 = _bind$4;
          const _hour = _Some$4;
          if (_bind$5 === undefined) {
            return false;
          } else {
            const _Some$5 = _bind$5;
            const _minute = _Some$5;
            if (_bind$6 === undefined) {
              return false;
            } else {
              const _Some$6 = _bind$6;
              const _second = _Some$6;
              return _month >= 1 && (_month <= 12 && (_day >= 1 && (_day <= _M0FP37xmatrix8hub__mbt15doc__connectors15days__in__month(_year, _month) && (_hour <= 23 && (_minute <= 59 && _second <= 59)))));
            }
          }
        }
      }
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors25format__sentry__timestamp(label, val) {
  _L: {
    if (val === undefined) {
      break _L;
    } else {
      const _Some = val;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        return _M0FP37xmatrix8hub__mbt15doc__connectors30is__valid__iso__utc__timestamp(_s) ? `${label}: ${_s}` : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(cu) {
  return cu === 32 || (cu >= 9 && cu <= 13 || (cu === 160 || (cu === 5760 || (cu >= 8192 && cu <= 8202 || (cu === 8232 || (cu === 8233 || (cu === 8239 || (cu === 8287 || (cu === 12288 || cu === 65279)))))))));
}
function _M0FP37xmatrix8hub__mbt15doc__connectors40is__control__or__forbidden__script__char(c) {
  return _M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(c) || (c <= 31 || (c >= 127 && c <= 159 || (c === 34 || (c === 39 || (c === 60 || (c === 62 || (c === 63 || c === 35)))))));
}
function _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(s, start, end) {
  const len = s.length;
  const a = start < 0 ? 0 : start > len ? len : start;
  const b = end < a ? a : end > len ? len : end;
  return a === 0 && b === len ? s : b <= a ? "" : s.substring(a, b);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors12ascii__lower(s) {
  const len = s.length;
  let changed = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 65 && c <= 90) {
        changed = true;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!changed) {
    return s;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 65 && c <= 90) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, c + 32 | 0);
      } else {
        const _p = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(s, i, i + 1 | 0);
        sb.val = `${sb.val}${_p}`;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors14index__of__str(s, needle, from) {
  const slen = s.length;
  const nlen = needle.length;
  if (nlen === 0) {
    return from < 0 ? 0 : from > slen ? slen : from;
  }
  const start = from < 0 ? 0 : from;
  const limit = slen - nlen | 0;
  if (start > limit) {
    return -1;
  }
  const first = 0 >>> 0 < needle.length ? needle.charCodeAt(0) : $oob();
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i <= limit) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === first) {
        let ok = true;
        let _tmp$2 = 1;
        while (true) {
          const j = _tmp$2;
          if (j < nlen) {
            const _p = i + j | 0;
            if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) !== (j >>> 0 < needle.length ? needle.charCodeAt(j) : $oob())) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors28redact__app__shell__location(location) {
  const len = location.length;
  let step1 = location;
  const slash_pos = len > 0 && (0 >>> 0 < location.length ? location.charCodeAt(0) : $oob()) === 47 ? 1 : 0;
  if ((slash_pos + 4 | 0) <= len && _M0FP37xmatrix8hub__mbt15doc__connectors12ascii__lower(_M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(location, slash_pos, slash_pos + 4 | 0)) === "app/") {
    const seg_start = slash_pos + 4 | 0;
    let seg_end = seg_start;
    while (true) {
      if (seg_end < len) {
        const _p = seg_end;
        const c = _p >>> 0 < location.length ? location.charCodeAt(_p) : $oob();
        if (c === 47 || (c === 63 || c === 35)) {
          break;
        }
        seg_end = seg_end + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (seg_end > seg_start) {
      step1 = `${_M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(location, 0, seg_start)}*${_M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(location, seg_end, len)}`;
    }
  }
  const lower1 = _M0FP37xmatrix8hub__mbt15doc__connectors12ascii__lower(step1);
  const ch_idx = _M0FP37xmatrix8hub__mbt15doc__connectors14index__of__str(lower1, "/channels/", 0);
  if (ch_idx >= 0) {
    const seg_start = ch_idx + 10 | 0;
    let seg_end = seg_start;
    const s1len = step1.length;
    while (true) {
      if (seg_end < s1len) {
        const _p = step1;
        const _p$2 = seg_end;
        const c = _p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob();
        if (c === 47 || (c === 63 || c === 35)) {
          break;
        }
        seg_end = seg_end + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (seg_end > seg_start) {
      return `${_M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(step1, 0, seg_start)}*${_M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(step1, seg_end, s1len)}`;
    }
  }
  return step1;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors43is__valid__safe__browser__script__candidate(s) {
  const len = s.length;
  if (len === 0 || len > 400) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (_M0FP37xmatrix8hub__mbt15doc__connectors40is__control__or__forbidden__script__char(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(s, pos, prefix) {
  const plen = prefix.length;
  if (pos < 0 || (pos + plen | 0) > s.length) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < plen) {
      const _p = pos + i | 0;
      if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) !== (i >>> 0 < prefix.length ? prefix.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors31safe__browser__script__relative(s) {
  if (!_M0FP37xmatrix8hub__mbt15doc__connectors43is__valid__safe__browser__script__candidate(s)) {
    return undefined;
  }
  if (_M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(s, 0, "/")) {
    if (_M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(s, 0, "//")) {
      return undefined;
    }
    return _M0FP37xmatrix8hub__mbt15doc__connectors28redact__app__shell__location(s);
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors31is__allowed__capture__operation(op) {
  switch (op) {
    case "launch.dispatch.registration": {
      return true;
    }
    case "postgres.transaction-conflict": {
      return true;
    }
    case "postgres.unavailable": {
      return true;
    }
    case "runtime.database": {
      return true;
    }
    case "runtime.machine-credential": {
      return true;
    }
    case "runtime.machine-registry": {
      return true;
    }
    case "runtime.agent-binding": {
      return true;
    }
    case "runtime.ordered_socket_budget": {
      return true;
    }
    case "machine.text-task.apply-budget": {
      return true;
    }
    case "connector.oauth.callback": {
      return true;
    }
    case "gmail.notification": {
      return true;
    }
    case "resource.load": {
      return true;
    }
    case "sw.fetch": {
      return true;
    }
    case "screen.route_error": {
      return true;
    }
    case "screen.global_error": {
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors34is__allowed__scheduled__task__name(name) {
  switch (name) {
    case "Scheduled minute": {
      return true;
    }
    case "Account deletion maintenance": {
      return true;
    }
    case "Channel deletion maintenance": {
      return true;
    }
    case "Admin activity rollup": {
      return true;
    }
    case "Quota wait redelivery": {
      return true;
    }
    case "App result retention sweep": {
      return true;
    }
    case "Sentry event recovery": {
      return true;
    }
    case "Gmail notification recovery and renewal": {
      return true;
    }
    case "Gmail snapshot cleanup": {
      return true;
    }
    case "Harness release watch": {
      return true;
    }
    case "CLI release notice": {
      return true;
    }
    case "Page briefings due": {
      return true;
    }
    case "Machine load history maintenance": {
      return true;
    }
    case "Apple commerce recovery": {
      return true;
    }
    case "Space Memory dreams due": {
      return true;
    }
    case "Completed page Norn retirement": {
      return true;
    }
    case "Teams lifecycle maintenance": {
      return true;
    }
    case "Google Chat lifecycle maintenance": {
      return true;
    }
    case "Feishu lifecycle maintenance": {
      return true;
    }
    case "Telegram lifecycle maintenance": {
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors23is__allowed__push__view(v) {
  switch (v) {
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
    case "automation": {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors25is__allowed__push__client(v) {
  return v === "web" || (v === "ios" || (v === "android" || v === "desktop"));
}
function _M0FP37xmatrix8hub__mbt15doc__connectors18is__finite__double(n) {
  return !(n !== n) && !(n > _M0FPB18double__max__value || n < _M0FPB18double__min__value);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors21is__safe__int__double(n) {
  return _M0FP37xmatrix8hub__mbt15doc__connectors18is__finite__double(n) && (_M0MPC16double6Double5floor(n) === n && (n >= -9007199254740991 && n <= 9007199254740991));
}
function _M0FP37xmatrix8hub__mbt15doc__connectors20safe__int__in__range(val, min_v, max_v) {
  _L: {
    if (val === undefined) {
      break _L;
    } else {
      const _Some = val;
      const _x = _Some;
      if (_x.$tag === 3) {
        const _Number = _x;
        const _n = _Number._0;
        return _M0FP37xmatrix8hub__mbt15doc__connectors21is__safe__int__double(_n) && (_n >= min_v + 0 && _n <= max_v + 0) ? _M0MPC16double6Double7to__int(_n) : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(m, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      switch (_x.$tag) {
        case 1: {
          return _M0FP37xmatrix8hub__mbt15doc__connectors12j__get__boolN6constrS3594;
        }
        case 2: {
          return _M0FP37xmatrix8hub__mbt15doc__connectors12j__get__boolN6constrS3595;
        }
        default: {
          break _L;
        }
      }
    }
  }
  return -1;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(m, key) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors13join__strings(items, sep) {
  const n = items.len;
  if (n === 0) {
    return "";
  }
  if (n === 1) {
    if (0 >= items.len) {
      $panic();
    }
    return items.buf[0];
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if (i > 0) {
        sb.val = `${sb.val}${sep}`;
      }
      if (i < 0 || i >= items.len) {
        $panic();
      }
      const _p = items.buf[i];
      sb.val = `${sb.val}${_p}`;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors39collect__conversation__push__conditions(extra) {
  const fields = new _M0TPB5ArrayGsE([], 0);
  let _bind_buf = ["isMobileViewport", "mobileDockPager", "composingConversation", "mobileChannelDetailsOpen", "agentConfigDialog", "workspaceSearchOpen", "selectedChannel"];
  let _bind_len = 7;
  const _bind = _bind_len;
  const _bind$2 = _bind_buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const key = _bind$2[_];
      const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(extra, key);
      if (_bind$3 === -1) {
      } else {
        const _Some = _bind$3;
        const _b = _Some;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `${key}=${_b ? "true" : "false"}`);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(extra, "view");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _v = _Some;
    if (_M0FP37xmatrix8hub__mbt15doc__connectors23is__allowed__push__view(_v)) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `view=${_v}`);
    }
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(extra, "client");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _v = _Some;
    if (_M0FP37xmatrix8hub__mbt15doc__connectors25is__allowed__push__client(_v)) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `client=${_v}`);
    }
  }
  return fields.len > 0 ? new _M0TPB5ArrayGsE([`Conversation push conditions: ${_M0FP37xmatrix8hub__mbt15doc__connectors13join__strings(fields, " · ")}`], 1) : new _M0TPB5ArrayGsE([], 0);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors36collect__browser__error__diagnostics(extra, resolved_http_script) {
  const lines = new _M0TPB5ArrayGsE([], 0);
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(extra, "script");
  let script;
  if (_bind === undefined) {
    script = undefined;
  } else {
    const _Some = _bind;
    const _raw = _Some;
    const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors31safe__browser__script__relative(_raw);
    if (_bind$2 === undefined) {
      if (_M0FP37xmatrix8hub__mbt15doc__connectors43is__valid__safe__browser__script__candidate(_raw)) {
        if (resolved_http_script === undefined) {
          script = undefined;
        } else {
          const _Some$2 = resolved_http_script;
          const _s = _Some$2;
          script = _s.length > 0 ? _s : undefined;
        }
      } else {
        script = undefined;
      }
    } else {
      const _Some$2 = _bind$2;
      const _s = _Some$2;
      script = _s;
    }
  }
  const line_n = _M0FP37xmatrix8hub__mbt15doc__connectors20safe__int__in__range(_M0MPB3Map3getGsRPC14json4JsonE(extra, "line"), 1, 10000000);
  const col_n = _M0FP37xmatrix8hub__mbt15doc__connectors20safe__int__in__range(_M0MPB3Map3getGsRPC14json4JsonE(extra, "column"), 1, 10000000);
  if (script === undefined) {
  } else {
    const _Some = script;
    const _s = _Some;
    let loc;
    if (line_n === undefined) {
      loc = _s;
    } else {
      const _Some$2 = line_n;
      const _ln = _Some$2;
      if (col_n === undefined) {
        loc = `${_s}:${_M0MPC13int3Int18to__string_2einner(_ln, 10)}`;
      } else {
        const _Some$3 = col_n;
        const _cn = _Some$3;
        loc = `${_s}:${_M0MPC13int3Int18to__string_2einner(_ln, 10)}:${_M0MPC13int3Int18to__string_2einner(_cn, 10)}`;
      }
    }
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Browser script: ${loc}`);
  }
  const facts = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(extra, "resourceTag");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _v = _Some;
    if (_M0FP37xmatrix8hub__mbt15doc__connectors26is__browser__resource__tag(_v)) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(facts, `resourceTag=${_v}`);
    }
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(extra, "boundary");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _v = _Some;
    if (_v === "route" || _v === "global") {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(facts, `boundary=${_v}`);
    }
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(extra, "buildCheck");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _v = _Some;
    if (_v === "current" || (_v === "stale" || _v === "http_error")) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(facts, `buildCheck=${_v}`);
    }
  }
  const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors20safe__int__in__range(_M0MPB3Map3getGsRPC14json4JsonE(extra, "buildCheckStatus"), 100, 599);
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _n = _Some;
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(facts, `buildCheckStatus=${_M0MPC13int3Int18to__string_2einner(_n, 10)}`);
  }
  const _bind$6 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(extra, "assetCheck");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _v = _Some;
    if (_v === "http_error" || _v === "bad_mime") {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(facts, `assetCheck=${_v}`);
    }
  }
  const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors20safe__int__in__range(_M0MPB3Map3getGsRPC14json4JsonE(extra, "assetCheckStatus"), 100, 599);
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _n = _Some;
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(facts, `assetCheckStatus=${_M0MPC13int3Int18to__string_2einner(_n, 10)}`);
  }
  let _bind_buf = ["errorName", "causeName"];
  let _bind_len = 2;
  const _bind$8 = _bind_len;
  const _bind$9 = _bind_buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$8) {
      const key = _bind$9[_];
      const _bind$10 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(extra, key);
      if (_bind$10 === undefined) {
      } else {
        const _Some = _bind$10;
        const _v = _Some;
        if (_M0FP37xmatrix8hub__mbt15doc__connectors25is__browser__error__class(_v)) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(facts, `${key}=${_v}`);
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _bind_buf$2 = ["hasError", "emptyMessage", "emptyStack", "routeFrame", "rejection", "domException", "hasCause", "hasDigest"];
  let _bind_len$2 = 8;
  const _bind$10 = _bind_len$2;
  const _bind$11 = _bind_buf$2;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$10) {
      const key = _bind$11[_];
      const _bind$12 = _M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(extra, key);
      if (_bind$12 === -1) {
      } else {
        const _Some = _bind$12;
        const _b = _Some;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(facts, `${key}=${_b ? "true" : "false"}`);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$12 = _M0FP37xmatrix8hub__mbt15doc__connectors20safe__int__in__range(_M0MPB3Map3getGsRPC14json4JsonE(extra, "messageLen"), 0, 500);
  if (_bind$12 === undefined) {
  } else {
    const _Some = _bind$12;
    const _n = _Some;
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(facts, `messageLen=${_M0MPC13int3Int18to__string_2einner(_n, 10)}`);
  }
  const _bind$13 = _M0FP37xmatrix8hub__mbt15doc__connectors20safe__int__in__range(_M0MPB3Map3getGsRPC14json4JsonE(extra, "stackFrames"), 0, 50);
  if (_bind$13 === undefined) {
  } else {
    const _Some = _bind$13;
    const _n = _Some;
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(facts, `stackFrames=${_M0MPC13int3Int18to__string_2einner(_n, 10)}`);
  }
  const _bind$14 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(extra, "digest");
  if (_bind$14 === undefined) {
  } else {
    const _Some = _bind$14;
    const _d = _Some;
    if (_M0FP37xmatrix8hub__mbt15doc__connectors26is__sentry__diagnostic__id(_d)) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(facts, `digest=${_d}`);
    }
  }
  if (facts.len > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Browser error facts: ${_M0FP37xmatrix8hub__mbt15doc__connectors13join__strings(facts, " · ")}`);
  }
  return lines;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(m, key) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors24format__db__backend__str(b) {
  const owner = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(b, "owner"), "");
  const state = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(b, "state"), "");
  const wait = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(b, "wait"), "");
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(b, "ageMs");
  let age_ms;
  if (_bind.$tag === 1) {
    const _Some = _bind;
    const _n = _Some._0;
    age_ms = _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10);
  } else {
    age_ms = "0";
  }
  let out = `${owner}/${state}/${wait}/age=${age_ms} ms`;
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(b, "queryName");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _qn = _Some;
    if (_qn.length > 0) {
      out = `${out}/query=${_qn}`;
    }
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(b, "queryAgeMs");
  if (_bind$3.$tag === 1) {
    const _Some = _bind$3;
    const _n = _Some._0;
    out = `${out}/query_age=${_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10)} ms`;
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(b, "stateAgeMs");
  if (_bind$4.$tag === 1) {
    const _Some = _bind$4;
    const _n = _Some._0;
    out = `${out}/state_age=${_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10)} ms`;
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(m, key) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors13sentinel__tag(j) {
  if (j.$tag === 6) {
    const _Object = j;
    const _m = _Object._0;
    if (_m.size === 1) {
      _L: {
        const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, _M0FP37xmatrix8hub__mbt15doc__connectors24mbt__json__sentinel__key);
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
function _M0FP37xmatrix8hub__mbt15doc__connectors6j__obj(j) {
  if (j.$tag === 6) {
    const _Object = j;
    const _m = _Object._0;
    const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors13sentinel__tag(j);
    return _bind === undefined ? _m : undefined;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(m, key) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _M0FP37xmatrix8hub__mbt15doc__connectors6j__obj(_v);
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN1gS3755(_s, k) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_s, k);
  if (_bind.$tag === 1) {
    const _Some = _bind;
    const _n = _Some._0;
    return _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10);
  } else {
    return "0";
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failures(failures, lines) {
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < failures.len) {
      _L: {
        if (idx < 0 || idx >= failures.len) {
          $panic();
        }
        const _bind = failures.buf[idx];
        let f;
        if (_bind.$tag === 6) {
          const _Object = _bind;
          f = _Object._0;
        } else {
          break _L;
        }
        const num = _M0MPC13int3Int18to__string_2einner(idx + 1 | 0, 10);
        const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(f, "retryAfterMs");
        let retry_part;
        if (_bind$2.$tag === 1) {
          const _Some = _bind$2;
          const _n = _Some._0;
          retry_part = _n !== 0 ? ` · retryAfterMs=${_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10)}` : "";
        } else {
          retry_part = "";
        }
        const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(f, "durationMs");
        let dur;
        if (_bind$3.$tag === 1) {
          const _Some = _bind$3;
          const _n = _Some._0;
          dur = _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10);
        } else {
          dur = "0";
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Database failure ${num}: ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(f, "operation"), "")} · ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(f, "shardId"), "")} · ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(f, "statement"), "")} · ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(f, "phase"), "")} · ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(f, "queryName"), "")} · ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(f, "code"), "")} · ${dur} ms${retry_part}`);
        const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(f, "driverReason");
        if (_bind$4 === undefined) {
        } else {
          const _Some = _bind$4;
          const _dr = _Some;
          if (_dr.length > 0) {
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Database driver reason ${num}: ${_dr}`);
          }
        }
        const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(f, "session");
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _s = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Database session ${num}: wall=${_M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN1gS3755(_s, "wallMs")} ms · queue=${_M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN1gS3755(_s, "queueMs")} ms · checkout=${_M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN1gS3755(_s, "checkoutMs")} ms · begin=${_M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN1gS3755(_s, "beginMs")} ms · sql=${_M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN1gS3755(_s, "sqlMs")} ms · max_sql=${_M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN1gS3755(_s, "sqlMaxMs")} ms · commit=${_M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN1gS3755(_s, "commitMs")} ms · round_trips=${_M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN1gS3755(_s, "roundTrips")} · queries=${_M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN1gS3755(_s, "queries")}`);
        }
        let _bind_buf = [_M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN5tupleS3756, _M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failuresN5tupleS3757];
        let _bind_len = 2;
        const _bind$6 = _bind_len;
        const _bind$7 = _bind_buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$6) {
            const pair = _bind$7[_];
            const _bind$8 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(f, pair._1);
            if (_bind$8 === undefined) {
            } else {
              const _Some = _bind$8;
              const _wait = _Some;
              const status = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_wait, "status"), "");
              const _bind$9 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(_wait, "waiter");
              let tail;
              if (_bind$9 === undefined) {
                tail = "";
              } else {
                const _Some$2 = _bind$9;
                const _w = _Some$2;
                const blocker_strs = new _M0TPB5ArrayGsE([], 0);
                const _bind$10 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(_wait, "blockers"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
                const _bind$11 = _bind$10.len;
                const _bind$12 = _bind$10.buf;
                let _tmp$3 = 0;
                while (true) {
                  const _$2 = _tmp$3;
                  if (_$2 < _bind$11) {
                    const b = _bind$12[_$2];
                    if (b.$tag === 6) {
                      const _Object = b;
                      const _bm = _Object._0;
                      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(blocker_strs, _M0FP37xmatrix8hub__mbt15doc__connectors24format__db__backend__str(_bm));
                    }
                    _tmp$3 = _$2 + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                const blockers_joined = blocker_strs.len > 0 ? _M0FP37xmatrix8hub__mbt15doc__connectors13join__strings(blocker_strs, ";") : "none";
                tail = ` · waiter=${_M0FP37xmatrix8hub__mbt15doc__connectors24format__db__backend__str(_w)} · blockers=${blockers_joined}`;
              }
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Database ${pair._0} ${num}: ${status}${tail}`);
            }
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        break _L;
      }
      _tmp = idx + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors26dedupe__strings__in__order(items) {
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
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, item);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(raw) {
  if (raw.length === 0) {
    return undefined;
  }
  let parsed;
  let _try_err;
  _L: {
    _L$2: {
      const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(raw, 0, raw.length), 128, false, false);
      let _tmp;
      if (_bind.$tag === 1) {
        const _ok = _bind;
        _tmp = _ok._0;
      } else {
        const _err = _bind;
        _try_err = _err._0;
        break _L$2;
      }
      parsed = new _M0DTPB6ResultGRPC14json4JsonuE2Ok(_tmp);
      break _L;
    }
    parsed = new _M0DTPB6ResultGRPC14json4JsonuE3Err(undefined);
  }
  if (parsed.$tag === 1) {
    const _Ok = parsed;
    const _v = _Ok._0;
    return _v;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors26unwrap__sentinel__envelope(raw) {
  _L: {
    const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(raw);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _m = _Object._0;
        return _M0MPB3Map3getGsRPC14json4JsonE(_m, "v");
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__json(event_sentinel_json, aux_json) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors26unwrap__sentinel__envelope(event_sentinel_json);
  let event;
  if (_bind === undefined) {
    const _bind$2 = [];
    event = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors6j__obj(_v);
    const _bind$2 = [];
    event = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  }
  let aux;
  _L: {
    _L$2: {
      const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(aux_json);
      if (_bind$2 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          aux = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    const _bind$2 = [];
    aux = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  }
  const lines = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors25format__sentry__timestamp("Event time", _M0MPB3Map3getGsRPC14json4JsonE(event, "dateCreated"));
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _line = _Some;
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, _line);
  }
  let release_raw;
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(event, "release");
  if (_bind$3 === undefined) {
    release_raw = _bind$3;
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _rm = _Object._0;
      release_raw = _M0MPB3Map3getGsRPC14json4JsonE(_rm, "version");
    } else {
      release_raw = _bind$3;
    }
  }
  if (release_raw === undefined) {
  } else {
    const _Some = release_raw;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _r = _String._0;
      if (_M0FP37xmatrix8hub__mbt15doc__connectors17is__sentry__token(_r)) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Release: ${_r}`);
      }
    }
  }
  const _bind$4 = [];
  const http_route_ops = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$4, 0, 0), undefined);
  const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(aux, "safeHttpOps");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _arr = _Some;
    const _bind$6 = _arr.len;
    const _bind$7 = _arr.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$6) {
        const item = _bind$7[_];
        if (item.$tag === 4) {
          const _String = item;
          const _s = _String._0;
          _M0MPB3Map3setGsbE(http_route_ops, _s, true);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$6 = [];
  const defect_actions = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$6, 0, 0), undefined);
  const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(aux, "defectActions");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _m = _Some;
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
    while (true) {
      const _bind$8 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$8 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$8;
        const _x = _Some$2;
        const _k = _x._0;
        const _v = _x._1;
        if (_v.$tag === 4) {
          const _String = _v;
          const _s = _String._0;
          _M0MPB3Map3setGssE(defect_actions, _k, _s);
        }
        continue;
      }
    }
  }
  const _bind$8 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(event, "tags");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _tags = _Some;
    const limit = _tags.len < 100 ? _tags.len : 100;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < limit) {
        _L$2: {
          if (i < 0 || i >= _tags.len) {
            $panic();
          }
          const _bind$9 = _tags.buf[i];
          let tag;
          if (_bind$9.$tag === 6) {
            const _Object = _bind$9;
            tag = _Object._0;
          } else {
            break _L$2;
          }
          const key = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(tag, "key"), "");
          const val = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(tag, "value");
          switch (key) {
            case "component": {
              if (val === undefined) {
              } else {
                const _Some$2 = val;
                const _v = _Some$2;
                if (_v === "hub" || _v === "web") {
                  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Component: ${_v}`);
                }
              }
              break;
            }
            case "environment": {
              if (val === undefined) {
              } else {
                const _Some$2 = val;
                const _v = _Some$2;
                if (_M0FP37xmatrix8hub__mbt15doc__connectors17is__sentry__token(_v)) {
                  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Environment: ${_v}`);
                }
              }
              break;
            }
            case "operation": {
              if (val === undefined) {
              } else {
                const _Some$2 = val;
                const _v = _Some$2;
                if (_M0FP37xmatrix8hub__mbt15doc__connectors31is__allowed__capture__operation(_v) || _M0MPB3Map8containsGsbE(http_route_ops, _v)) {
                  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Capture operation: ${_v}`);
                }
                if (_M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(_v, 0, "scheduled: ")) {
                  const task_name = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(_v, 11, _v.length);
                  if (_M0FP37xmatrix8hub__mbt15doc__connectors34is__allowed__scheduled__task__name(task_name)) {
                    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Scheduled task: ${task_name}`);
                  }
                }
                if (_M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(_v, 0, "browser: ")) {
                  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "Capture boundary: browser defect endpoint");
                  const suffix = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(_v, 9, _v.length);
                  const _bind$10 = _M0MPB3Map3getGssE(defect_actions, suffix);
                  if (_bind$10 === undefined) {
                  } else {
                    const _Some$3 = _bind$10;
                    const _action = _Some$3;
                    if (_action.length > 0) {
                      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Browser action: ${_action}`);
                    }
                  }
                }
              }
              break;
            }
          }
          break _L$2;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$9 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(event, "context");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _extra = _Some;
    const _bind$10 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(aux, "preExtraLines"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    const _bind$11 = _bind$10.len;
    const _bind$12 = _bind$10.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$11) {
        const s = _bind$12[_];
        if (s.$tag === 4) {
          const _String = s;
          const _line = _String._0;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, _line);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$13 = _M0FP37xmatrix8hub__mbt15doc__connectors39collect__conversation__push__conditions(_extra);
    const _bind$14 = _bind$13.len;
    const _bind$15 = _bind$13.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$14) {
        const l = _bind$15[_];
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, l);
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const resolved_http_script = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(aux, "resolvedHttpScript");
    const _bind$16 = _M0FP37xmatrix8hub__mbt15doc__connectors36collect__browser__error__diagnostics(_extra, resolved_http_script);
    const _bind$17 = _bind$16.len;
    const _bind$18 = _bind$16.buf;
    let _tmp$3 = 0;
    while (true) {
      const _ = _tmp$3;
      if (_ < _bind$17) {
        const l = _bind$18[_];
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, l);
        _tmp$3 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$19 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(aux, "postExtraLines"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    const _bind$20 = _bind$19.len;
    const _bind$21 = _bind$19.buf;
    let _tmp$4 = 0;
    while (true) {
      const _ = _tmp$4;
      if (_ < _bind$20) {
        const s = _bind$21[_];
        if (s.$tag === 4) {
          const _String = s;
          const _line = _String._0;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, _line);
        }
        _tmp$4 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$10 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(aux, "appleCommerce"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$11 = _bind$10.len;
  const _bind$12 = _bind$10.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$11) {
      const item = _bind$12[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _ev = _Object._0;
        const _bind$13 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_ev, "status");
        let status_part;
        if (_bind$13.$tag === 1) {
          const _Some = _bind$13;
          const _n = _Some._0;
          status_part = _n !== 0 ? `HTTP ${_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10)}` : "no status";
        } else {
          status_part = "no status";
        }
        const retry_part = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(_ev, "retryRecorded"), _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__jsonN6constrS3833) ? "recorded" : "not recorded";
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Apple commerce watch failure: ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_ev, "phase"), "")} · ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_ev, "kind"), "")} · ${status_part} · ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_ev, "code"), "")} · retry ${retry_part}`);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$13 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(aux, "cliRelease"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$14 = _bind$13.len;
  const _bind$15 = _bind$13.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$14) {
      const item = _bind$15[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _ev = _Object._0;
        const _bind$16 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_ev, "attempt");
        let attempt;
        if (_bind$16.$tag === 1) {
          const _Some = _bind$16;
          const _n = _Some._0;
          attempt = _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10);
        } else {
          attempt = "0";
        }
        const _bind$17 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_ev, "durationMs");
        let dur;
        if (_bind$17.$tag === 1) {
          const _Some = _bind$17;
          const _n = _Some._0;
          dur = _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10);
        } else {
          dur = "0";
        }
        const _bind$18 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_ev, "responseStatus");
        let status_str;
        if (_bind$18.$tag === 1) {
          const _Some = _bind$18;
          const _n = _Some._0;
          status_str = _n !== 0 ? _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10) : "unavailable";
        } else {
          status_str = "unavailable";
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `CLI release notice failure: ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_ev, "channel"), "")} · ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_ev, "phase"), "")} · attempt ${attempt} · ${dur} ms · HTTP ${status_str}`);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$16 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(aux, "harnessWatch");
  if (_bind$16 === undefined) {
  } else {
    const _Some = _bind$16;
    const _ev = _Some;
    const _bind$17 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_ev, "durationMs");
    let dur;
    if (_bind$17.$tag === 1) {
      const _Some$2 = _bind$17;
      const _n = _Some$2._0;
      dur = _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10);
    } else {
      dur = "0";
    }
    const _bind$18 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_ev, "responseStatus");
    let status_str;
    if (_bind$18.$tag === 1) {
      const _Some$2 = _bind$18;
      const _n = _Some$2._0;
      status_str = _n !== 0 ? _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10) : "unavailable";
    } else {
      status_str = "unavailable";
    }
    const retryable = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(_ev, "retryable"), _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__jsonN6constrS3834) ? "true" : "false";
    const overloaded = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(_ev, "overloaded"), _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__jsonN6constrS3835) ? "true" : "false";
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Harness release watch failure: ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_ev, "phase"), "")} · ${dur} ms · HTTP ${status_str} · retryable=${retryable} · overloaded=${overloaded}`);
  }
  const _bind$17 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(aux, "scheduledMinute");
  if (_bind$17 === undefined) {
  } else {
    const _Some = _bind$17;
    const _ev = _Some;
    const _bind$18 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_ev, "durationMs");
    let dur;
    if (_bind$18.$tag === 1) {
      const _Some$2 = _bind$18;
      const _n = _Some$2._0;
      dur = _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10);
    } else {
      dur = "0";
    }
    const _bind$19 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_ev, "responseStatus");
    let status_str;
    if (_bind$19.$tag === 1) {
      const _Some$2 = _bind$19;
      const _n = _Some$2._0;
      status_str = _n !== 0 ? _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10) : "unavailable";
    } else {
      status_str = "unavailable";
    }
    const retryable = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(_ev, "retryable"), _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__jsonN6constrS3836) ? "true" : "false";
    const overloaded = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(_ev, "overloaded"), _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__jsonN6constrS3837) ? "true" : "false";
    const remote = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(_ev, "remote"), _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__jsonN6constrS3838) ? "true" : "false";
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `Scheduled minute failure: ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_ev, "phase"), "")} · ${dur} ms · HTTP ${status_str} · retryable=${retryable} · overloaded=${overloaded} · remote=${remote}`);
  }
  _M0FP37xmatrix8hub__mbt15doc__connectors26format__database__failures(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(aux, "dbFailures"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)), lines);
  const _bind$18 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(event, "sdk");
  if (_bind$18 === undefined) {
  } else {
    const _Some = _bind$18;
    const _sdk = _Some;
    const _bind$19 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_sdk, "name");
    if (_bind$19 === undefined) {
    } else {
      const _Some$2 = _bind$19;
      const _name = _Some$2;
      if (_M0FP37xmatrix8hub__mbt15doc__connectors17is__sentry__token(_name)) {
        const _bind$20 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_sdk, "version");
        let ver;
        if (_bind$20 === undefined) {
          ver = "";
        } else {
          const _Some$3 = _bind$20;
          const _v = _Some$3;
          ver = _M0FP37xmatrix8hub__mbt15doc__connectors17is__sentry__token(_v) ? ` ${_v}` : "";
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `SDK: ${_name}${ver}`);
      }
    }
  }
  const _bind$19 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(event, "contexts");
  if (_bind$19 === undefined) {
  } else {
    const _Some = _bind$19;
    const _contexts = _Some;
    let _bind_buf = ["browser", "runtime"];
    let _bind_len = 2;
    const _bind$20 = _bind_len;
    const _bind$21 = _bind_buf;
    let _tmp$3 = 0;
    while (true) {
      const _ = _tmp$3;
      if (_ < _bind$20) {
        const key = _bind$21[_];
        const _bind$22 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(_contexts, key);
        if (_bind$22 === undefined) {
        } else {
          const _Some$2 = _bind$22;
          const _ctx = _Some$2;
          const _bind$23 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_ctx, "name");
          if (_bind$23 === undefined) {
          } else {
            const _Some$3 = _bind$23;
            const _name = _Some$3;
            if (_M0FP37xmatrix8hub__mbt15doc__connectors17is__context__name(_name)) {
              const _bind$24 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_ctx, "version");
              let ver;
              if (_bind$24 === undefined) {
                ver = "";
              } else {
                const _Some$4 = _bind$24;
                const _v = _Some$4;
                ver = _M0FP37xmatrix8hub__mbt15doc__connectors17is__sentry__token(_v) ? ` ${_v}` : "";
              }
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `${key}: ${_name}${ver}`);
            }
          }
        }
        _tmp$3 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const deduped = _M0FP37xmatrix8hub__mbt15doc__connectors26dedupe__strings__in__order(lines);
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$20 = deduped.len;
  const _bind$21 = deduped.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$20) {
      const l = _bind$21[_];
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, new _M0DTPC14json4Json6String(l));
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors17is__digits__1__16(s) {
  const len = s.length;
  if (len < 1 || len > 16) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors20parse__int64__strict(s) {
  const len = s.length;
  if (len === 0) {
    return undefined;
  }
  let i = 0;
  let neg = false;
  if ((0 >>> 0 < s.length ? s.charCodeAt(0) : $oob()) === 45) {
    neg = true;
    i = 1;
  }
  if (i >= len) {
    return undefined;
  }
  let acc = 0n;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c < 48 || c > 57) {
        return undefined;
      }
      const d = BigInt.asUintN(64, BigInt(c - 48 | 0));
      if (BigInt.asIntN(64, acc) > BigInt.asIntN(64, 922337203685477580n)) {
        return undefined;
      }
      acc = BigInt.asUintN(64, BigInt.asUintN(64, acc * 10n) + d);
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return neg ? BigInt.asUintN(64, -acc) : acc;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__issue__metadata__json(issue_sentinel_json) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors26unwrap__sentinel__envelope(issue_sentinel_json);
  let issue;
  if (_bind === undefined) {
    const _bind$2 = [];
    issue = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors6j__obj(_v);
    const _bind$2 = [];
    issue = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(issue, "count");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    switch (_x.$tag) {
      case 4: {
        const _String = _x;
        const _s = _String._0;
        if (_M0FP37xmatrix8hub__mbt15doc__connectors17is__digits__1__16(_s)) {
          const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__int64__strict(_s);
          if (_bind$3 === undefined) {
          } else {
            const _Some$2 = _bind$3;
            const _n = _Some$2;
            if (BigInt.asIntN(64, _n) >= BigInt.asIntN(64, 0n) && BigInt.asIntN(64, _n) <= BigInt.asIntN(64, 9007199254740991n)) {
              const _p = `Occurrences: ${_s}`;
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, new _M0DTPC14json4Json6String(_p));
            }
          }
        }
        break;
      }
      case 3: {
        const _Number = _x;
        const _n = _Number._0;
        if (_M0FP37xmatrix8hub__mbt15doc__connectors21is__safe__int__double(_n) && _n >= 0) {
          const _p = `Occurrences: ${_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10)}`;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, new _M0DTPC14json4Json6String(_p));
        }
        break;
      }
    }
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors25format__sentry__timestamp("First seen", _M0MPB3Map3getGsRPC14json4JsonE(issue, "firstSeen"));
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _l = _Some;
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, new _M0DTPC14json4Json6String(_l));
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors25format__sentry__timestamp("Last seen", _M0MPB3Map3getGsRPC14json4JsonE(issue, "lastSeen"));
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _l = _Some;
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, new _M0DTPC14json4Json6String(_l));
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors33sentry__exception__mechanism__str(value_sentinel_json) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors26unwrap__sentinel__envelope(value_sentinel_json);
  let value;
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors6j__obj(_v);
    const _bind$2 = [];
    value = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(value, "mechanism");
  let mech;
  if (_bind$2 === undefined) {
    return "";
  } else {
    const _Some = _bind$2;
    mech = _Some;
  }
  const fields = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(mech, "type");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _t = _Some;
    if (_M0FP37xmatrix8hub__mbt15doc__connectors17is__sentry__token(_t)) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, _t);
    }
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(mech, "handled");
  if (_bind$4 === -1) {
  } else {
    const _Some = _bind$4;
    const _b = _Some;
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `handled=${_b ? "true" : "false"}`);
  }
  const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(mech, "synthetic");
  if (_bind$5 === -1) {
  } else {
    const _Some = _bind$5;
    const _b = _Some;
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `synthetic=${_b ? "true" : "false"}`);
  }
  const _bind$6 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(mech, "data");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _data = _Some;
    if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_data, "stack_origin"), _M0FP37xmatrix8hub__mbt15doc__connectors33sentry__exception__mechanism__strN6constrS4084)) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, "stack=capture boundary (origin unavailable)");
    }
  }
  return fields.len === 0 ? "" : `Mechanism: ${_M0FP37xmatrix8hub__mbt15doc__connectors13join__strings(fields, " · ")}`;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors16is__http__method(upper) {
  return upper === "GET" || (upper === "POST" || (upper === "PUT" || (upper === "PATCH" || upper === "DELETE")));
}
function _M0FP37xmatrix8hub__mbt15doc__connectors23is__base__envelope__key(key) {
  switch (key) {
    case "path": {
      return true;
    }
    case "query": {
      return true;
    }
    case "body": {
      return true;
    }
    case "variables": {
      return true;
    }
    case "operationName": {
      return true;
    }
    case "select": {
      return true;
    }
    case "intent": {
      return true;
    }
    case "digest": {
      return true;
    }
    case "snapshot": {
      return true;
    }
    case "size": {
      return true;
    }
    case "contentType": {
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors17is__digest__hex64(s) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors30find__forbidden__key__in__json(val, depth) {
  if (depth > 24) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors30find__forbidden__key__in__jsonN6constrS4114;
  }
  switch (val.$tag) {
    case 5: {
      const _Array = val;
      const _arr = _Array._0;
      const _bind = _arr.len;
      const _bind$2 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const item = _bind$2[_];
          const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors30find__forbidden__key__in__json(item, depth + 1 | 0);
          if (_bind$3 === undefined) {
          } else {
            const _Some = _bind$3;
            const _k = _Some;
            return _k;
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return undefined;
    }
    case 6: {
      const _Object = val;
      const _m = _Object._0;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
      while (true) {
        const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$3 === undefined) {
          break;
        } else {
          const _Some = _bind$3;
          const _x = _Some;
          const _k = _x._0;
          const _child = _x._1;
          if (_k === "__proto__" || (_k === "constructor" || _k === "prototype")) {
            return _k;
          }
          const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors30find__forbidden__key__in__json(_child, depth + 1 | 0);
          if (_bind$4 === undefined) {
          } else {
            const _Some$2 = _bind$4;
            const _hit = _Some$2;
            return _hit;
          }
          continue;
        }
      }
      return undefined;
    }
    default: {
      return undefined;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors22has__secret__substring(key) {
  const low = _M0FP37xmatrix8hub__mbt15doc__connectors12ascii__lower(key);
  let patterns_buf = ["password", "privatekey", "private_key", "authorization", "cookie", "secret", "apikey", "api_key", "apitoken", "api_token", "accesstoken", "access_token", "refreshtoken", "refresh_token", "authtoken", "auth_token", "bottoken", "bot_token", "integrationtoken", "integration_token", "oauthtoken", "oauth_token", "demoaccountname", "demoaccountpassword"];
  let patterns_len = 24;
  const _bind = patterns_len;
  const _bind$2 = patterns_buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const pat = _bind$2[_];
      if (_M0FP37xmatrix8hub__mbt15doc__connectors14index__of__str(low, pat, 0) >= 0) {
        return true;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors26has__secret__key__in__json(val, depth) {
  if (depth > 24) {
    return false;
  }
  switch (val.$tag) {
    case 5: {
      const _Array = val;
      const _arr = _Array._0;
      const _bind = _arr.len;
      const _bind$2 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const item = _bind$2[_];
          if (_M0FP37xmatrix8hub__mbt15doc__connectors26has__secret__key__in__json(item, depth + 1 | 0)) {
            return true;
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return false;
    }
    case 6: {
      const _Object = val;
      const _m = _Object._0;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
      while (true) {
        const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$3 === undefined) {
          break;
        } else {
          const _Some = _bind$3;
          const _x = _Some;
          const _k = _x._0;
          const _child = _x._1;
          if (_k === "__proto__" || (_k === "constructor" || _k === "prototype") || (_M0FP37xmatrix8hub__mbt15doc__connectors22has__secret__substring(_k) || _M0FP37xmatrix8hub__mbt15doc__connectors26has__secret__key__in__json(_child, depth + 1 | 0))) {
            return true;
          }
          continue;
        }
      }
      return false;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors19decode__utf8__bytes(bytes) {
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const n = bytes.len;
  let i = 0;
  while (true) {
    if (i < n) {
      const _bind = i;
      if (_bind < 0 || _bind >= bytes.len) {
        $panic();
      }
      const b0 = bytes.buf[_bind];
      if (b0 < 128) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, b0);
        i = i + 1 | 0;
      } else {
        let _tmp;
        if ((b0 & 224) === 192) {
          let _tmp$2;
          if ((i + 1 | 0) < n) {
            const _bind$2 = i + 1 | 0;
            if (_bind$2 < 0 || _bind$2 >= bytes.len) {
              $panic();
            }
            _tmp$2 = (bytes.buf[_bind$2] & 192) === 128;
          } else {
            _tmp$2 = false;
          }
          _tmp = _tmp$2;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          const _tmp$2 = (b0 & 31) << 6;
          const _bind$2 = i + 1 | 0;
          if (_bind$2 < 0 || _bind$2 >= bytes.len) {
            $panic();
          }
          const cp = _tmp$2 | bytes.buf[_bind$2] & 63;
          if (cp >= 128) {
            _M0IPB13StringBuilderPB6Logger11write__char(sb, cp);
          } else {
            _M0IPB13StringBuilderPB6Logger11write__char(sb, 65533);
          }
          i = i + 2 | 0;
        } else {
          let _tmp$2;
          if ((b0 & 240) === 224) {
            let _tmp$3;
            if ((i + 2 | 0) < n) {
              let _tmp$4;
              const _bind$2 = i + 1 | 0;
              if (_bind$2 < 0 || _bind$2 >= bytes.len) {
                $panic();
              }
              if ((bytes.buf[_bind$2] & 192) === 128) {
                const _bind$3 = i + 2 | 0;
                if (_bind$3 < 0 || _bind$3 >= bytes.len) {
                  $panic();
                }
                _tmp$4 = (bytes.buf[_bind$3] & 192) === 128;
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
            const _tmp$3 = (b0 & 15) << 12;
            const _bind$2 = i + 1 | 0;
            if (_bind$2 < 0 || _bind$2 >= bytes.len) {
              $panic();
            }
            const _tmp$4 = _tmp$3 | (bytes.buf[_bind$2] & 63) << 6;
            const _bind$3 = i + 2 | 0;
            if (_bind$3 < 0 || _bind$3 >= bytes.len) {
              $panic();
            }
            const cp = _tmp$4 | bytes.buf[_bind$3] & 63;
            if (cp >= 2048 && !(cp >= 55296 && cp <= 57343)) {
              _M0IPB13StringBuilderPB6Logger11write__char(sb, cp);
            } else {
              _M0IPB13StringBuilderPB6Logger11write__char(sb, 65533);
            }
            i = i + 3 | 0;
          } else {
            let _tmp$3;
            if ((b0 & 248) === 240) {
              let _tmp$4;
              if ((i + 3 | 0) < n) {
                let _tmp$5;
                const _bind$2 = i + 1 | 0;
                if (_bind$2 < 0 || _bind$2 >= bytes.len) {
                  $panic();
                }
                if ((bytes.buf[_bind$2] & 192) === 128) {
                  let _tmp$6;
                  const _bind$3 = i + 2 | 0;
                  if (_bind$3 < 0 || _bind$3 >= bytes.len) {
                    $panic();
                  }
                  if ((bytes.buf[_bind$3] & 192) === 128) {
                    const _bind$4 = i + 3 | 0;
                    if (_bind$4 < 0 || _bind$4 >= bytes.len) {
                      $panic();
                    }
                    _tmp$6 = (bytes.buf[_bind$4] & 192) === 128;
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
              const _tmp$4 = (b0 & 7) << 18;
              const _bind$2 = i + 1 | 0;
              if (_bind$2 < 0 || _bind$2 >= bytes.len) {
                $panic();
              }
              const _tmp$5 = _tmp$4 | (bytes.buf[_bind$2] & 63) << 12;
              const _bind$3 = i + 2 | 0;
              if (_bind$3 < 0 || _bind$3 >= bytes.len) {
                $panic();
              }
              const _tmp$6 = _tmp$5 | (bytes.buf[_bind$3] & 63) << 6;
              const _bind$4 = i + 3 | 0;
              if (_bind$4 < 0 || _bind$4 >= bytes.len) {
                $panic();
              }
              const cp = _tmp$6 | bytes.buf[_bind$4] & 63;
              if (cp >= 65536 && cp <= 1114111) {
                _M0IPB13StringBuilderPB6Logger11write__char(sb, cp);
              } else {
                _M0IPB13StringBuilderPB6Logger11write__char(sb, 65533);
              }
              i = i + 4 | 0;
            } else {
              _M0IPB13StringBuilderPB6Logger11write__char(sb, 65533);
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
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors15hex__digit__val(c) {
  return c >= 48 && c <= 57 ? c - 48 | 0 : c >= 65 && c <= 70 ? c - 55 | 0 : c >= 97 && c <= 102 ? c - 87 | 0 : -1;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors23decode__form__component(s) {
  const len = s.length;
  let needs_decode = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c === 43 || c === 37) {
        needs_decode = true;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!needs_decode) {
    return s;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c === 43) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
        i = i + 1 | 0;
      } else {
        if (c === 37 && (i + 2 | 0) < len) {
          const bytes = new _M0TPB5ArrayGiE([], 0);
          while (true) {
            let _tmp$2;
            if ((i + 2 | 0) < len) {
              const _p$2 = i;
              _tmp$2 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 37;
            } else {
              _tmp$2 = false;
            }
            if (_tmp$2) {
              const _p$2 = i + 1 | 0;
              const h0 = _M0FP37xmatrix8hub__mbt15doc__connectors15hex__digit__val(_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob());
              const _p$3 = i + 2 | 0;
              const h1 = _M0FP37xmatrix8hub__mbt15doc__connectors15hex__digit__val(_p$3 >>> 0 < s.length ? s.charCodeAt(_p$3) : $oob());
              if (h0 >= 0 && h1 >= 0) {
                _M0MPC15array5Array4pushGiE(bytes, h0 << 4 | h1);
                i = i + 3 | 0;
              } else {
                break;
              }
              continue;
            } else {
              break;
            }
          }
          if (bytes.len > 0) {
            const _p$2 = _M0FP37xmatrix8hub__mbt15doc__connectors19decode__utf8__bytes(bytes);
            sb.val = `${sb.val}${_p$2}`;
          } else {
            _M0IPB13StringBuilderPB6Logger11write__char(sb, 37);
            i = i + 1 | 0;
          }
        } else {
          const _p$2 = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(s, i, i + 1 | 0);
          sb.val = `${sb.val}${_p$2}`;
          i = i + 1 | 0;
        }
      }
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors33starts__with__alpha__colon__slash(s) {
  const len = s.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      const _p = i;
      _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alpha(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
  if (i > 0) {
    let _tmp;
    if ((i + 1 | 0) < len) {
      let _tmp$2;
      const _p = i;
      if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 58) {
        const _p$2 = i + 1 | 0;
        _tmp$2 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 47;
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
function _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json(msg) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "ok", _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "error", new _M0DTPC14json4Json6String(msg));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors12ascii__upper(s) {
  const len = s.length;
  let changed = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 97 && c <= 122) {
        changed = true;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!changed) {
    return s;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 97 && c <= 122) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, c - 32 | 0);
      } else {
        const _p = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(s, i, i + 1 | 0);
        sb.val = `${sb.val}${_p}`;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors15index__of__char(s, target, from) {
  const len = s.length;
  let _tmp = from;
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
function _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(s) {
  const len = s.length;
  let a = 0;
  while (true) {
    let _tmp;
    if (a < len) {
      const _p = a;
      _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      a = a + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let b = len;
  while (true) {
    let _tmp;
    if (b > a) {
      const _p = b - 1 | 0;
      _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      b = b - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(s, a, b);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors29parse__repl__target__internal(raw_target, allow_account_prefix) {
  const trimmed = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(raw_target);
  const q_index = _M0FP37xmatrix8hub__mbt15doc__connectors15index__of__char(trimmed, 63, 0);
  const head = q_index >= 0 ? _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(trimmed, 0, q_index) : trimmed;
  const raw_query = q_index >= 0 ? _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(trimmed, q_index + 1 | 0, trimmed.length) : "";
  const inline_query = new _M0TPB5ArrayGUssEE([], 0);
  if (raw_query.length > 0) {
    const qlen = raw_query.length;
    let start = 0;
    while (true) {
      if (start <= qlen) {
        const amp = _M0FP37xmatrix8hub__mbt15doc__connectors15index__of__char(raw_query, 38, start);
        const seg_end = amp < 0 ? qlen : amp;
        if (seg_end > start) {
          const seg = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(raw_query, start, seg_end);
          const eq = _M0FP37xmatrix8hub__mbt15doc__connectors15index__of__char(seg, 61, 0);
          const key = _M0FP37xmatrix8hub__mbt15doc__connectors23decode__form__component(eq >= 0 ? _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(seg, 0, eq) : seg);
          const value = eq >= 0 ? _M0FP37xmatrix8hub__mbt15doc__connectors23decode__form__component(_M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(seg, eq + 1 | 0, seg.length)) : "";
          if (key.length === 0 || (key === "__proto__" || (key === "constructor" || key === "prototype"))) {
            return new _M0DTPB6ResultGRP37xmatrix8hub__mbt15doc__connectors16ReplTargetParsedsE3Err(`Invalid query parameter \"${key}\"`);
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(inline_query, { _0: key, _1: value });
        }
        if (amp < 0) {
          break;
        }
        start = amp + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  let cursor = head;
  let account = undefined;
  let http_method = undefined;
  if (allow_account_prefix) {
    const colon = _M0FP37xmatrix8hub__mbt15doc__connectors15index__of__char(cursor, 58, 0);
    if (colon > 0) {
      const candidate = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(cursor, 0, colon);
      const rest = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(cursor, colon + 1 | 0, cursor.length);
      if (!_M0FP37xmatrix8hub__mbt15doc__connectors16is__http__method(_M0FP37xmatrix8hub__mbt15doc__connectors12ascii__upper(candidate)) && (_M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(rest, 0, "/") || _M0FP37xmatrix8hub__mbt15doc__connectors33starts__with__alpha__colon__slash(rest))) {
        account = candidate;
        cursor = rest;
      }
    }
  }
  if (_M0FP37xmatrix8hub__mbt15doc__connectors33starts__with__alpha__colon__slash(cursor)) {
    const colon = _M0FP37xmatrix8hub__mbt15doc__connectors15index__of__char(cursor, 58, 0);
    const raw_method = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(cursor, 0, colon);
    const upper = _M0FP37xmatrix8hub__mbt15doc__connectors12ascii__upper(raw_method);
    if (!_M0FP37xmatrix8hub__mbt15doc__connectors16is__http__method(upper)) {
      return new _M0DTPB6ResultGRP37xmatrix8hub__mbt15doc__connectors16ReplTargetParsedsE3Err(`Unsupported HTTP method \"${raw_method}\"`);
    }
    http_method = upper;
    cursor = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(cursor, colon + 1 | 0, cursor.length);
  }
  return new _M0DTPB6ResultGRP37xmatrix8hub__mbt15doc__connectors16ReplTargetParsedsE2Ok(new _M0TP37xmatrix8hub__mbt15doc__connectors16ReplTargetParsed(trimmed, account, http_method, cursor, inline_query));
}
function _M0FP37xmatrix8hub__mbt15doc__connectors22repl__target__to__json(t) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = t.raw;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "raw", new _M0DTPC14json4Json6String(_p));
  const _bind$2 = t.account;
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _a = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "account", new _M0DTPC14json4Json6String(_a));
  }
  const _bind$3 = t.http_method;
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _m = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "method", new _M0DTPC14json4Json6String(_m));
  }
  const _p$2 = t.resource;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "resource", new _M0DTPC14json4Json6String(_p$2));
  const iq = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$4 = t.inline_query;
  const _bind$5 = _bind$4.len;
  const _bind$6 = _bind$4.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$5) {
      const pair = _bind$6[_];
      const _p$3 = pair._0;
      const _tmp$2 = new _M0DTPC14json4Json6String(_p$3);
      const _p$4 = pair._1;
      const _p$5 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$2, new _M0DTPC14json4Json6String(_p$4)], 2);
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(iq, new _M0DTPC14json4Json5Array(_p$5));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "inlineQuery", new _M0DTPC14json4Json5Array(iq));
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors25parse__repl__target__json(raw_target, allow_account_prefix) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors29parse__repl__target__internal(raw_target, allow_account_prefix);
  if (_bind.$tag === 1) {
    const _Ok = _bind;
    const _t = _Ok._0;
    const _bind$2 = [];
    const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(out, "ok", _M0DTPC14json4Json4True__);
    _M0MPB3Map3setGsRPC14json4JsonE(out, "target", _M0FP37xmatrix8hub__mbt15doc__connectors22repl__target__to__json(_t));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
  } else {
    const _Err = _bind;
    const _msg = _Err._0;
    return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json(_msg);
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors23is__modifier__key__char(c) {
  return _M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alnum(c) || (c === 95 || (c === 46 || c === 45));
}
function _M0FP37xmatrix8hub__mbt15doc__connectors31parse__modifier__line__internal(line) {
  const trimmed = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(line);
  const len = trimmed.length;
  if (len === 0) {
    return new _M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult9Modifiers(new _M0TPB5ArrayGUssEE([], 0));
  }
  const first = 0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob();
  if (first === 123 || first === 91) {
    return _M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult15NotModifierLine__;
  }
  const out = new _M0TPB5ArrayGUssEE([], 0);
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let i = 0;
  while (true) {
    if (i < len) {
      while (true) {
        let _tmp;
        if (i < len) {
          const _p = i;
          _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob());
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
        break;
      }
      const key_start = i;
      while (true) {
        let _tmp;
        if (i < len) {
          const _p = i;
          _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors23is__modifier__key__char(_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob());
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
      const key = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(trimmed, key_start, i);
      let _tmp;
      if (key.length === 0) {
        _tmp = true;
      } else {
        let _tmp$2;
        if (i >= len) {
          _tmp$2 = true;
        } else {
          const _p = i;
          _tmp$2 = (_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob()) !== 61;
        }
        _tmp = _tmp$2;
      }
      if (_tmp) {
        return _M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult15NotModifierLine__;
      }
      if (key === "__proto__" || (key === "constructor" || key === "prototype")) {
        return new _M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult13ModifierError(`Invalid modifier \"${key}\"`);
      }
      if (_M0MPB3Map8containsGsbE(seen, key)) {
        return new _M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult13ModifierError(`Duplicate modifier \"${key}\"`);
      }
      i = i + 1 | 0;
      let value;
      let _tmp$2;
      if (i < len) {
        let _tmp$3;
        const _p = i;
        if ((_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob()) === 34) {
          _tmp$3 = true;
        } else {
          const _p$2 = i;
          _tmp$3 = (_p$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_p$2) : $oob()) === 39;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        const _p = i;
        const quote = _p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob();
        i = i + 1 | 0;
        const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        while (true) {
          let _tmp$3;
          if (i < len) {
            const _p$2 = i;
            _tmp$3 = (_p$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_p$2) : $oob()) !== quote;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            let _tmp$4;
            const _p$2 = i;
            if ((_p$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_p$2) : $oob()) === 92) {
              _tmp$4 = (i + 1 | 0) < len;
            } else {
              _tmp$4 = false;
            }
            if (_tmp$4) {
              i = i + 1 | 0;
              const _p$3 = i;
              const esc = _p$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_p$3) : $oob();
              if (esc === 110) {
                _M0IPB13StringBuilderPB6Logger11write__char(sb, 10);
              } else {
                if (esc === 116) {
                  _M0IPB13StringBuilderPB6Logger11write__char(sb, 9);
                } else {
                  const _p$4 = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(trimmed, i, i + 1 | 0);
                  sb.val = `${sb.val}${_p$4}`;
                }
              }
            } else {
              const _p$3 = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(trimmed, i, i + 1 | 0);
              sb.val = `${sb.val}${_p$3}`;
            }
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
          const _p$2 = i;
          _tmp$3 = (_p$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_p$2) : $oob()) !== quote;
        }
        if (_tmp$3) {
          return new _M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult13ModifierError(`Unterminated quoted value for modifier \"${key}\"`);
        }
        i = i + 1 | 0;
        let _tmp$4;
        if (i < len) {
          const _p$2 = i;
          _tmp$4 = !_M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(_p$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_p$2) : $oob());
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          return new _M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult13ModifierError(`Expected whitespace after quoted modifier \"${key}\"`);
        }
        value = sb.val;
      } else {
        const val_start = i;
        while (true) {
          let _tmp$3;
          if (i < len) {
            const _p = i;
            _tmp$3 = !_M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob());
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
        value = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(trimmed, val_start, i);
      }
      _M0MPB3Map3setGsbE(seen, key, true);
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, { _0: key, _1: value });
      continue;
    } else {
      break;
    }
  }
  return new _M0DTP37xmatrix8hub__mbt15doc__connectors18ModifierLineResult9Modifiers(out);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors27parse__modifier__line__json(line) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors31parse__modifier__line__internal(line);
  switch (_bind$2.$tag) {
    case 0: {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "ok", _M0DTPC14json4Json4True__);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "present", _M0DTPC14json4Json5False__);
      return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
    }
    case 1: {
      const _Modifiers = _bind$2;
      const _pairs = _Modifiers._0;
      const _bind$3 = [];
      const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
      const _bind$4 = _pairs.len;
      const _bind$5 = _pairs.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$4) {
          const pair = _bind$5[_];
          const _tmp$2 = pair._0;
          const _p = pair._1;
          _M0MPB3Map3setGsRPC14json4JsonE(obj, _tmp$2, new _M0DTPC14json4Json6String(_p));
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPB3Map3setGsRPC14json4JsonE(out, "ok", _M0DTPC14json4Json4True__);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "present", _M0DTPC14json4Json4True__);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "modifiers", new _M0DTPC14json4Json6Object(obj));
      return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
    }
    default: {
      const _ModifierError = _bind$2;
      const _msg = _ModifierError._0;
      return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json(_msg);
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors20parse__json__checked(raw, label) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(raw);
  let parsed;
  if (_bind === undefined) {
    return new _M0DTPB6ResultGRPC14json4JsonsE3Err(`${label} must be valid JSON`);
  } else {
    const _Some = _bind;
    parsed = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors30find__forbidden__key__in__json(parsed, 0);
  if (_bind$2 === undefined) {
    return new _M0DTPB6ResultGRPC14json4JsonsE2Ok(parsed);
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x === "__depth__") {
      return _M0FP37xmatrix8hub__mbt15doc__connectors20parse__json__checkedN6constrS4318;
    } else {
      return new _M0DTPB6ResultGRPC14json4JsonsE3Err(`Invalid object field \"${_x}\"`);
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors22find__graphql__divider(s) {
  const len = s.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const start = i;
      let pos = i;
      let _tmp;
      const _p = pos;
      if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 13) {
        let _tmp$2;
        if ((pos + 1 | 0) < len) {
          const _p$2 = pos + 1 | 0;
          _tmp$2 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 10;
        } else {
          _tmp$2 = false;
        }
        _tmp = _tmp$2;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        pos = pos + 2 | 0;
      } else {
        const _p$2 = pos;
        if ((_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 10) {
          pos = pos + 1 | 0;
        } else {
          i = i + 1 | 0;
          continue;
        }
      }
      if (_M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(s, pos, "---")) {
        pos = pos + 3 | 0;
        let _tmp$2;
        if (pos < len) {
          let _tmp$3;
          const _p$2 = pos;
          if ((_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 13) {
            let _tmp$4;
            if ((pos + 1 | 0) < len) {
              const _p$3 = pos + 1 | 0;
              _tmp$4 = (_p$3 >>> 0 < s.length ? s.charCodeAt(_p$3) : $oob()) === 10;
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
          return { _0: start, _1: pos + 2 | 0 };
        } else {
          let _tmp$3;
          if (pos < len) {
            const _p$2 = pos;
            _tmp$3 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 10;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            return { _0: start, _1: pos + 1 | 0 };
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
function _M0FP37xmatrix8hub__mbt15doc__connectors28parse__repl__statement__json(target_raw, text, allow_account_prefix, is_graphql, extra_envelope_keys_json, require_intent, require_digest, allow_credentials_in_body) {
  if (text.length > 32000) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json(`Command input exceeds ${_M0MPC13int3Int18to__string_2einner(32000, 10)} characters`);
  }
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors29parse__repl__target__internal(target_raw, allow_account_prefix);
  let target;
  if (_bind.$tag === 1) {
    const _Ok = _bind;
    target = _Ok._0;
  } else {
    const _Err = _bind;
    const _msg = _Err._0;
    return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json(_msg);
  }
  const _bind$2 = [];
  const query = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _bind$3 = target.inline_query;
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$4) {
      const pair = _bind$5[_];
      const k = pair._0;
      const v = pair._1;
      const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(query, k);
      if (_bind$6 === undefined) {
        _M0MPB3Map3setGsRPC14json4JsonE(query, k, new _M0DTPC14json4Json6String(v));
      } else {
        const _Some = _bind$6;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          const _existing = _Array._0;
          const next = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          const _bind$7 = _existing.len;
          const _bind$8 = _existing.buf;
          let _tmp$2 = 0;
          while (true) {
            const _$2 = _tmp$2;
            if (_$2 < _bind$7) {
              const item = _bind$8[_$2];
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(next, item);
              _tmp$2 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(next, new _M0DTPC14json4Json6String(v));
          _M0MPB3Map3setGsRPC14json4JsonE(query, k, new _M0DTPC14json4Json5Array(next));
        } else {
          const _p = new _M0TPB5ArrayGRPC14json4JsonE([_x, new _M0DTPC14json4Json6String(v)], 2);
          _M0MPB3Map3setGsRPC14json4JsonE(query, k, new _M0DTPC14json4Json5Array(_p));
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const extra_keys = new _M0TPB5ArrayGsE([], 0);
  const _bind$6 = [];
  const extra_key_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$6, 0, 0), undefined);
  const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(extra_envelope_keys_json);
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      const _bind$8 = _arr.len;
      const _bind$9 = _arr.buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$8) {
          const item = _bind$9[_];
          if (item.$tag === 4) {
            const _String = item;
            const _s = _String._0;
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(extra_keys, _s);
            _M0MPB3Map3setGsbE(extra_key_set, _s, true);
          }
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const raw_text = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(text);
  let path_params = undefined;
  let body = undefined;
  let raw_body_text = undefined;
  let variables = undefined;
  let snapshot = undefined;
  let raw_select = undefined;
  let raw_intent = undefined;
  let raw_digest = undefined;
  let raw_op_name = undefined;
  const _bind$8 = [];
  const extra_envelope = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
  if (raw_text.length > 0) {
    let whole_envelope = undefined;
    if ((0 >>> 0 < raw_text.length ? raw_text.charCodeAt(0) : $oob()) === 123) {
      const _bind$9 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__json__checked(raw_text, "JSON body");
      if (_bind$9.$tag === 1) {
        const _Ok = _bind$9;
        const _x = _Ok._0;
        if (_x.$tag === 6) {
          const _Object = _x;
          const _cand = _Object._0;
          let all_allowed = true;
          const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_cand);
          while (true) {
            const _bind$10 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
            if (_bind$10 === undefined) {
              break;
            } else {
              const _Some = _bind$10;
              const _x$2 = _Some;
              const _k = _x$2._0;
              if (!_M0FP37xmatrix8hub__mbt15doc__connectors23is__base__envelope__key(_k) && !_M0MPB3Map8containsGsbE(extra_key_set, _k)) {
                all_allowed = false;
                break;
              }
              continue;
            }
          }
          if (all_allowed) {
            whole_envelope = _cand;
          }
        }
      }
    }
    const _bind$9 = whole_envelope;
    if (_bind$9 === undefined) {
      const nl = _M0FP37xmatrix8hub__mbt15doc__connectors15index__of__char(raw_text, 10, 0);
      const first_line = nl < 0 ? raw_text : _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(raw_text, 0, nl);
      const rest_lines = nl < 0 ? "" : _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(_M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(raw_text, nl + 1 | 0, raw_text.length));
      const _bind$10 = _M0FP37xmatrix8hub__mbt15doc__connectors31parse__modifier__line__internal(first_line);
      let payload_text;
      switch (_bind$10.$tag) {
        case 2: {
          const _ModifierError = _bind$10;
          const _msg = _ModifierError._0;
          return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json(_msg);
        }
        case 0: {
          payload_text = raw_text;
          break;
        }
        default: {
          const _Modifiers = _bind$10;
          const _pairs = _Modifiers._0;
          const _bind$11 = _pairs.len;
          const _bind$12 = _pairs.buf;
          let _tmp$2 = 0;
          while (true) {
            const _ = _tmp$2;
            if (_ < _bind$11) {
              const pair = _bind$12[_];
              const k = pair._0;
              const v = pair._1;
              if (k === "select") {
                raw_select = new _M0DTPC14json4Json6String(v);
              } else {
                if (k === "intent") {
                  raw_intent = new _M0DTPC14json4Json6String(v);
                } else {
                  if (k === "digest") {
                    raw_digest = new _M0DTPC14json4Json6String(v);
                  } else {
                    if (k === "operationName") {
                      raw_op_name = new _M0DTPC14json4Json6String(v);
                    } else {
                      if (_M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(k, 0, "query.")) {
                        const qk = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(k, 6, k.length);
                        if (qk.length === 0 || (qk === "__proto__" || (qk === "constructor" || qk === "prototype"))) {
                          return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json(`Invalid query modifier \"${k}\"`);
                        }
                        _M0MPB3Map3setGsRPC14json4JsonE(query, qk, new _M0DTPC14json4Json6String(v));
                      } else {
                        if (_M0MPB3Map8containsGsbE(extra_key_set, k)) {
                          _M0MPB3Map3setGsRPC14json4JsonE(extra_envelope, k, new _M0DTPC14json4Json6String(v));
                        } else {
                          return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json(`Unknown REPL modifier \"${k}\" (use select=..., intent=\"...\", digest=..., or query.<name>=...)`);
                        }
                      }
                    }
                  }
                }
              }
              _tmp$2 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          payload_text = rest_lines;
        }
      }
      if (payload_text.length > 0) {
        if (is_graphql) {
          const _bind$13 = _M0FP37xmatrix8hub__mbt15doc__connectors22find__graphql__divider(payload_text);
          if (_bind$13 === undefined) {
            raw_body_text = payload_text;
          } else {
            const _Some = _bind$13;
            const _x = _Some;
            const _div_start = _x._0;
            const _div_end = _x._1;
            raw_body_text = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(_M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(payload_text, 0, _div_start));
            const vars_raw = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(_M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(payload_text, _div_end, payload_text.length));
            const _bind$14 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__json__checked(vars_raw, "GraphQL variables");
            if (_bind$14.$tag === 1) {
              const _Ok = _bind$14;
              const _x$2 = _Ok._0;
              if (_x$2.$tag === 6) {
                const _Object = _x$2;
                const _vm = _Object._0;
                variables = _vm;
              } else {
                return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("GraphQL variables after --- must be a JSON object");
              }
            } else {
              const _Err = _bind$14;
              const _msg$2 = _Err._0;
              return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json(_msg$2);
            }
          }
        } else {
          const _bind$13 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__json__checked(payload_text, "Request body");
          if (_bind$13.$tag === 1) {
            const _Ok = _bind$13;
            const _v = _Ok._0;
            body = _v;
          } else {
            const _Err = _bind$13;
            const _msg$2 = _Err._0;
            return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json(_msg$2);
          }
        }
      }
    } else {
      const _Some = _bind$9;
      const _env = _Some;
      const _bind$10 = _M0MPB3Map3getGsRPC14json4JsonE(_env, "path");
      if (_bind$10 === undefined) {
      } else {
        const _Some$2 = _bind$10;
        const _x = _Some$2;
        if (_x.$tag === 6) {
          const _Object = _x;
          const _pm = _Object._0;
          path_params = _pm;
        } else {
          return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("path must be a JSON object");
        }
      }
      const _bind$11 = _M0MPB3Map3getGsRPC14json4JsonE(_env, "query");
      if (_bind$11 === undefined) {
      } else {
        const _Some$2 = _bind$11;
        const _x = _Some$2;
        switch (_x.$tag) {
          case 4: {
            const _String = _x;
            const _qstr = _String._0;
            if (is_graphql) {
              raw_body_text = _qstr;
            } else {
              return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("query must be a JSON object");
            }
            break;
          }
          case 6: {
            const _Object = _x;
            const _qm = _Object._0;
            const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_qm);
            while (true) {
              const _bind$12 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
              if (_bind$12 === undefined) {
                break;
              } else {
                const _Some$3 = _bind$12;
                const _x$2 = _Some$3;
                const _k = _x$2._0;
                const _v = _x$2._1;
                _M0MPB3Map3setGsRPC14json4JsonE(query, _k, _v);
                continue;
              }
            }
            break;
          }
          default: {
            return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json(is_graphql ? "query must be a GraphQL string" : "query must be a JSON object");
          }
        }
      }
      const _bind$12 = _M0MPB3Map3getGsRPC14json4JsonE(_env, "body");
      if (_bind$12 === undefined) {
      } else {
        const _Some$2 = _bind$12;
        const _v = _Some$2;
        body = _v;
      }
      const _bind$13 = _M0MPB3Map3getGsRPC14json4JsonE(_env, "variables");
      if (_bind$13 === undefined) {
      } else {
        const _Some$2 = _bind$13;
        const _x = _Some$2;
        if (_x.$tag === 6) {
          const _Object = _x;
          const _vm = _Object._0;
          variables = _vm;
        } else {
          return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("variables must be a JSON object");
        }
      }
      raw_op_name = _M0MPB3Map3getGsRPC14json4JsonE(_env, "operationName");
      snapshot = _M0MPB3Map3getGsRPC14json4JsonE(_env, "snapshot");
      raw_select = _M0MPB3Map3getGsRPC14json4JsonE(_env, "select");
      raw_intent = _M0MPB3Map3getGsRPC14json4JsonE(_env, "intent");
      raw_digest = _M0MPB3Map3getGsRPC14json4JsonE(_env, "digest");
      const _bind$14 = extra_keys.len;
      const _bind$15 = extra_keys.buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$14) {
          const ek = _bind$15[_];
          const _bind$16 = _M0MPB3Map3getGsRPC14json4JsonE(_env, ek);
          if (_bind$16 === undefined) {
          } else {
            const _Some$2 = _bind$16;
            const _v = _Some$2;
            _M0MPB3Map3setGsRPC14json4JsonE(extra_envelope, ek, _v);
          }
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const _bind$9 = raw_select;
  let select;
  if (_bind$9 === undefined) {
    select = undefined;
  } else {
    const _Some = _bind$9;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      const t = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(_s);
      if (t.length === 0) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("select must be a non-empty projection string");
      }
      select = t;
    } else {
      return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("select must be a non-empty projection string");
    }
  }
  const _bind$10 = raw_intent;
  let intent;
  if (_bind$10 === undefined) {
    intent = undefined;
  } else {
    const _Some = _bind$10;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      const t = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(_s);
      if (t.length === 0 || t.length > 240) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("intent must be a 1-240 character summary of the change");
      }
      intent = t;
    } else {
      return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("intent must be a 1-240 character summary of the change");
    }
  }
  const _bind$11 = raw_digest;
  let digest;
  if (_bind$11 === undefined) {
    digest = undefined;
  } else {
    const _Some = _bind$11;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      if (!_M0FP37xmatrix8hub__mbt15doc__connectors17is__digest__hex64(_s)) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("digest must be the 64-character SHA-256 hex returned by plan");
      } else {
        digest = _s;
      }
    } else {
      return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("digest must be the 64-character SHA-256 hex returned by plan");
    }
  }
  const _bind$12 = raw_op_name;
  let operation_name;
  if (_bind$12 === undefined) {
    operation_name = undefined;
  } else {
    const _Some = _bind$12;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      const t = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(_s);
      if (t.length === 0) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("operationName must be non-empty text");
      }
      operation_name = t;
    } else {
      return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("operationName must be non-empty text");
    }
  }
  if (require_intent) {
    if (intent === undefined) {
      return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("Include intent=\"<short human summary>\" so the approval card and receipt state what this write does");
    }
  }
  if (require_digest) {
    if (digest === undefined) {
      return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("Run the matching plan command first and supply its digest=<sha256>");
    }
  }
  if (!allow_credentials_in_body) {
    let has_secret;
    if (_M0FP37xmatrix8hub__mbt15doc__connectors26has__secret__key__in__json(new _M0DTPC14json4Json6Object(query), 0)) {
      has_secret = true;
    } else {
      let _tmp$2;
      const _bind$13 = path_params;
      let _tmp$3;
      if (_bind$13 === undefined) {
        _tmp$3 = false;
      } else {
        const _Some = _bind$13;
        const _pm = _Some;
        _tmp$3 = _M0FP37xmatrix8hub__mbt15doc__connectors26has__secret__key__in__json(new _M0DTPC14json4Json6Object(_pm), 0);
      }
      if (_tmp$3) {
        _tmp$2 = true;
      } else {
        let _tmp$4;
        const _bind$14 = body;
        let _tmp$5;
        if (_bind$14 === undefined) {
          _tmp$5 = false;
        } else {
          const _Some = _bind$14;
          const _b = _Some;
          _tmp$5 = _M0FP37xmatrix8hub__mbt15doc__connectors26has__secret__key__in__json(_b, 0);
        }
        if (_tmp$5) {
          _tmp$4 = true;
        } else {
          const _bind$15 = variables;
          let _tmp$6;
          if (_bind$15 === undefined) {
            _tmp$6 = false;
          } else {
            const _Some = _bind$15;
            const _vm = _Some;
            _tmp$6 = _M0FP37xmatrix8hub__mbt15doc__connectors26has__secret__key__in__json(new _M0DTPC14json4Json6Object(_vm), 0);
          }
          _tmp$4 = _tmp$6;
        }
        _tmp$2 = _tmp$4;
      }
      has_secret = _tmp$2;
    }
    if (has_secret) {
      return _M0FP37xmatrix8hub__mbt15doc__connectors15repl__err__json("Credentials and secret fields cannot be supplied through connector commands");
    }
  }
  const _bind$13 = [];
  const stmt = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$13, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(stmt, "target", _M0FP37xmatrix8hub__mbt15doc__connectors22repl__target__to__json(target));
  const _bind$14 = path_params;
  if (_bind$14 === undefined) {
  } else {
    const _Some = _bind$14;
    const _pm = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(stmt, "pathParams", new _M0DTPC14json4Json6Object(_pm));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(stmt, "query", new _M0DTPC14json4Json6Object(query));
  const _bind$15 = body;
  if (_bind$15 === undefined) {
  } else {
    const _Some = _bind$15;
    const _b = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(stmt, "body", _b);
  }
  const _bind$16 = raw_body_text;
  if (_bind$16 === undefined) {
  } else {
    const _Some = _bind$16;
    const _t = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(stmt, "rawBodyText", new _M0DTPC14json4Json6String(_t));
  }
  const _bind$17 = variables;
  if (_bind$17 === undefined) {
  } else {
    const _Some = _bind$17;
    const _vm = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(stmt, "variables", new _M0DTPC14json4Json6Object(_vm));
  }
  if (operation_name === undefined) {
  } else {
    const _Some = operation_name;
    const _op = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(stmt, "operationName", new _M0DTPC14json4Json6String(_op));
  }
  const _bind$18 = snapshot;
  if (_bind$18 === undefined) {
  } else {
    const _Some = _bind$18;
    const _sn = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(stmt, "snapshot", _sn);
  }
  if (select === undefined) {
  } else {
    const _Some = select;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(stmt, "select", new _M0DTPC14json4Json6String(_s));
  }
  if (intent === undefined) {
  } else {
    const _Some = intent;
    const _it = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(stmt, "intent", new _M0DTPC14json4Json6String(_it));
  }
  if (digest === undefined) {
  } else {
    const _Some = digest;
    const _d = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(stmt, "digest", new _M0DTPC14json4Json6String(_d));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(stmt, "extraEnvelope", new _M0DTPC14json4Json6Object(extra_envelope));
  const _bind$19 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$19, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "ok", _M0DTPC14json4Json4True__);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "statement", new _M0DTPC14json4Json6Object(stmt));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors28co__writer__is__local__image(src) {
  const value = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(src);
  const len = value.length;
  if (len === 0 || (_M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(value, 0, "#") || _M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(value, 0, "//"))) {
    return false;
  }
  const first = 0 >>> 0 < value.length ? value.charCodeAt(0) : $oob();
  if (!_M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alpha(first)) {
    return true;
  }
  let i = 1;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < value.length ? value.charCodeAt(_p) : $oob();
      if (_M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alnum(c) || (c === 43 || (c === 46 || c === 45))) {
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
  if (i >= 2) {
    let _tmp$2;
    if (i < len) {
      const _p = i;
      _tmp$2 = (_p >>> 0 < value.length ? value.charCodeAt(_p) : $oob()) === 58;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    const scheme = _M0FP37xmatrix8hub__mbt15doc__connectors12ascii__lower(_M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(value, 0, i));
    return scheme === "file";
  }
  return true;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors21co__writer__shortened(text) {
  const trimmed = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(text);
  const len = trimmed.length;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      if (_M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob())) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
        while (true) {
          let _tmp;
          if (i < len) {
            const _p$2 = i;
            _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(_p$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_p$2) : $oob());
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
      } else {
        const _p$2 = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(trimmed, i, i + 1 | 0);
        sb.val = `${sb.val}${_p$2}`;
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  const line = sb.val;
  return line.length > 80 ? `${_M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(line, 0, 80)}…` : line;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors23co__writer__occurrences(text, part) {
  const plen = part.length;
  if (plen === 0) {
    return 0;
  }
  let count = 0;
  let at = _M0FP37xmatrix8hub__mbt15doc__connectors14index__of__str(text, part, 0);
  while (true) {
    if (at >= 0) {
      count = count + 1 | 0;
      at = _M0FP37xmatrix8hub__mbt15doc__connectors14index__of__str(text, part, at + plen | 0);
      continue;
    } else {
      break;
    }
  }
  return count;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors28unicode__code__point__length(s) {
  const len = s.length;
  let count = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const cu = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      let _tmp;
      if (cu >= 55296) {
        let _tmp$2;
        if (cu <= 56319) {
          let _tmp$3;
          if ((i + 1 | 0) < len) {
            let _tmp$4;
            const _p$2 = i + 1 | 0;
            if ((_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) >= 56320) {
              const _p$3 = i + 1 | 0;
              _tmp$4 = (_p$3 >>> 0 < s.length ? s.charCodeAt(_p$3) : $oob()) <= 57343;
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
        i = i + 2 | 0;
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
function _M0FP37xmatrix8hub__mbt15doc__connectors38co__writer__evaluate__paced__allowance(allowance, allowance_at, now, burst_chars, chars_per_second, text, at, received) {
  const refilled = allowance + (now - allowance_at) * chars_per_second / 1000;
  const current = refilled < burst_chars ? refilled : burst_chars;
  const size = _M0FP37xmatrix8hub__mbt15doc__connectors28unicode__code__point__length(text);
  const size_d = size + 0;
  const cost = size_d < burst_chars ? size_d : burst_chars;
  if (at === received && cost <= current) {
    return new _M0TP37xmatrix8hub__mbt15doc__connectors23CoWriterAllowanceResult(true, current - cost, received + size | 0, 0);
  }
  const raw_retry = _M0MPC16double6Double4ceil((cost - current) * 1000 / chars_per_second);
  const retry_ms = raw_retry > 0 ? _M0MPC16double6Double7to__int(raw_retry) : 0;
  return new _M0TP37xmatrix8hub__mbt15doc__connectors23CoWriterAllowanceResult(false, current, received, retry_ms);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors15js__trim__start(s) {
  const len = s.length;
  let a = 0;
  while (true) {
    let _tmp;
    if (a < len) {
      const _p = a;
      _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      a = a + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(s, a, len);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors29co__writer__replace__markdown(original, quote, text) {
  const pos = _M0FP37xmatrix8hub__mbt15doc__connectors14index__of__str(original, quote, 0);
  if (pos < 0) {
    return original;
  }
  const trimmed_text = _M0FP37xmatrix8hub__mbt15doc__connectors15js__trim__start(text);
  return `${_M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(original, 0, pos)}${trimmed_text}${_M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(original, pos + quote.length | 0, original.length)}`;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors31co__writer__plan__begin__action(kind, quote, block_markdowns, typing_block_indices, typing_names) {
  let count = 0;
  let match_index = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < block_markdowns.length) {
      const found = _M0FP37xmatrix8hub__mbt15doc__connectors23co__writer__occurrences(i >>> 0 < block_markdowns.length ? block_markdowns[i] : $oob(), quote);
      if (found > 0) {
        if (match_index < 0) {
          match_index = i;
        }
        count = count + found | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const short_q = _M0FP37xmatrix8hub__mbt15doc__connectors21co__writer__shortened(quote);
  if (count === 0) {
    return new _M0TP37xmatrix8hub__mbt15doc__connectors17CoWriterBeginPlan("not_found", -1, `Your ⟦${kind}⟧ quoted \"${short_q}\", which is not on the page; nothing was written there.`);
  }
  if (count > 1) {
    return new _M0TP37xmatrix8hub__mbt15doc__connectors17CoWriterBeginPlan("ambiguous", -1, `Your ⟦${kind}⟧ quoted \"${short_q}\", which appears more than once; quote more words.`);
  }
  if (kind === "note") {
    return new _M0TP37xmatrix8hub__mbt15doc__connectors17CoWriterBeginPlan("note", match_index, "");
  }
  if (kind === "replace") {
    const tlen = typing_block_indices.length < typing_names.length ? typing_block_indices.length : typing_names.length;
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < tlen) {
        if ((i >>> 0 < typing_block_indices.length ? typing_block_indices[i] : $oob()) === match_index) {
          return new _M0TP37xmatrix8hub__mbt15doc__connectors17CoWriterBeginPlan("typing_conflict", match_index, `${i >>> 0 < typing_names.length ? typing_names[i] : $oob()} is typing in the paragraph holding \"${short_q}\"; it was left alone.`);
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return new _M0TP37xmatrix8hub__mbt15doc__connectors17CoWriterBeginPlan("ok", match_index, "");
}
function _M0FP37xmatrix8hub__mbt15doc__connectors37co__writer__build__turn__prompt__json(input_json) {
  let m;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(input_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          m = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "";
  }
  const refreshed = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(m, "refreshed"), false);
  const read_count = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(m, "readCount"), 0));
  const first = read_count === 0;
  const now_trimmed = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(m, "nowTrimmed"), "");
  const changed_sections = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(m, "changedSections"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const outcomes = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(m, "outcomes"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const typing = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(m, "typing"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  let full;
  if (refreshed) {
    full = true;
  } else {
    let _tmp;
    if (first) {
      _tmp = true;
    } else {
      let _tmp$2;
      if (8 === 0) {
        $panic();
      }
      if ((read_count % 8 | 0) === 0) {
        _tmp$2 = true;
      } else {
        _tmp$2 = changed_sections.len > 3;
      }
      _tmp = _tmp$2;
    }
    full = _tmp;
  }
  const lines = new _M0TPB5ArrayGsE([], 0);
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, first ? "[Live co-writing] You joined this page." : "[Live co-writing] People paused.");
  if (first || refreshed) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "");
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, _M0FP37xmatrix8hub__mbt15doc__connectors24co__writer__instructions);
  }
  if (full) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "");
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "The page now:");
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "<<<PAGE");
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, now_trimmed);
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "PAGE>>>");
  } else {
    if (changed_sections.len > 0) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "");
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "Changed since you last read the page:");
      const _bind = changed_sections.len;
      const _bind$2 = changed_sections.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const item = _bind$2[_];
          if (item.$tag === 6) {
            const _Object = item;
            const _sm = _Object._0;
            const id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_sm, "id"), "");
            const removed = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(_sm, "removed"), false);
            if (removed) {
              const title = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_sm, "title"), id);
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `- Removed: the section \"${title}\".`);
            } else {
              const body = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_sm, "bodyTrimmed"), "");
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, `<<<SECTION${id.length > 0 ? "" : " (top of the page)"}`);
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, body);
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "SECTION>>>");
            }
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    } else {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "");
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "Nothing changed in the text since you last read it.");
    }
  }
  if (outcomes.len > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "");
    const _bind = outcomes.len;
    const _bind$2 = outcomes.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const item = _bind$2[_];
        if (item.$tag === 4) {
          const _String = item;
          const _s = _String._0;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, _s);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const typing_strs = new _M0TPB5ArrayGsE([], 0);
  const _bind = typing.len;
  const _bind$2 = typing.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      if (item.$tag === 4) {
        const _String = item;
        const _s = _String._0;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(typing_strs, _s);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "");
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, typing_strs.len > 0 ? `Typing now: ${_M0FP37xmatrix8hub__mbt15doc__connectors13join__strings(typing_strs, "; ")}.` : "Nobody is typing now.");
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(lines, "Answer with ⟦…⟧ markers, or ⟦pass⟧.");
  return _M0FP37xmatrix8hub__mbt15doc__connectors13join__strings(lines, "\n");
}
function _M0FP37xmatrix8hub__mbt15doc__connectors28co__writer__refusal__message(still_writing) {
  return still_writing ? "You were still writing into the page; write one ⟦write⟧ at a time." : "The page does not take your words live now (its Agent edits are suggestions, or you may not edit it); use `xmatrix page edit`.";
}
function _M0FP37xmatrix8hub__mbt15doc__connectors36co__writer__action__outcome__message(kind, written_count, quote) {
  const short_q = _M0FP37xmatrix8hub__mbt15doc__connectors21co__writer__shortened(quote);
  if (kind === "after") {
    const what = written_count > 0 ? `${_M0MPC13int3Int18to__string_2einner(written_count, 10)} block(s)` : "nothing";
    return `You added ${what} after \"${short_q}\".`;
  } else {
    return `You replaced \"${short_q}\".`;
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors26is__valid__oauth__provider(s) {
  const len = s.length;
  if (len < 1 || len > 40) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      const ok = c >= 97 && c <= 122 || (c >= 48 && c <= 57 || (c === 95 || c === 45));
      if (!ok) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors24is__valid__scope__suffix(s) {
  const len = s.length;
  if (len < 1 || len > 64) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      const ok = c >= 97 && c <= 122 || (c >= 48 && c <= 57 || (c === 46 || (c === 95 || c === 45)));
      if (!ok) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors28is__valid__safe__scope__hint(s) {
  return s === "openid" || (s === "email" || (s === "profile" || (s === "unrecognized" || _M0FP37xmatrix8hub__mbt15doc__connectors24is__valid__scope__suffix(s))));
}
function _M0FP37xmatrix8hub__mbt15doc__connectors25safe__google__scope__hint(scope) {
  if (scope === "openid" || (scope === "email" || scope === "profile")) {
    return scope;
  }
  if (_M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(scope, 0, _M0FP37xmatrix8hub__mbt15doc__connectors27google__auth__scope__prefix)) {
    const suffix = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(scope, _M0FP37xmatrix8hub__mbt15doc__connectors27google__auth__scope__prefix.length, scope.length);
    if (_M0FP37xmatrix8hub__mbt15doc__connectors24is__valid__scope__suffix(suffix)) {
      return suffix;
    }
  }
  return "unrecognized";
}
function _M0FP37xmatrix8hub__mbt15doc__connectors19split__ws__nonempty(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let i = 0;
  while (true) {
    if (i < len) {
      while (true) {
        let _tmp;
        if (i < len) {
          const _p = i;
          _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
          const _p = i;
          _tmp = !_M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
      if (i > start) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(s, start, i));
      }
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors19js__to__number__opt(val) {
  if (val === undefined) {
    return _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = val;
    const _x = _Some;
    switch (_x.$tag) {
      case 0: {
        return _M0FP37xmatrix8hub__mbt15doc__connectors19js__to__number__optN6constrS4682;
      }
      case 2: {
        return _M0FP37xmatrix8hub__mbt15doc__connectors19js__to__number__optN6constrS4683;
      }
      case 1: {
        return _M0FP37xmatrix8hub__mbt15doc__connectors19js__to__number__optN6constrS4684;
      }
      case 3: {
        const _Number = _x;
        const _n = _Number._0;
        return _M0FP37xmatrix8hub__mbt15doc__connectors18is__finite__double(_n) ? new _M0DTPC16option6OptionGdE4Some(_n) : _M0DTPC16option6OptionGdE4None__;
      }
      case 4: {
        const _String = _x;
        const _s = _String._0;
        const t = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(_s);
        if (t.length === 0) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors19js__to__number__optN6constrS4685;
        }
        let parsed;
        let _try_err;
        _L: {
          _L$2: {
            const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(t, 0, t.length), 128, false, false);
            let _tmp;
            if (_bind.$tag === 1) {
              const _ok = _bind;
              _tmp = _ok._0;
            } else {
              const _err = _bind;
              _try_err = _err._0;
              break _L$2;
            }
            parsed = new _M0DTPB6ResultGRPC14json4JsonuE2Ok(_tmp);
            break _L;
          }
          parsed = new _M0DTPB6ResultGRPC14json4JsonuE3Err(undefined);
        }
        _L$2: {
          if (parsed.$tag === 1) {
            const _Ok = parsed;
            const _x$2 = _Ok._0;
            if (_x$2.$tag === 3) {
              const _Number$2 = _x$2;
              const _n$2 = _Number$2._0;
              return _M0FP37xmatrix8hub__mbt15doc__connectors18is__finite__double(_n$2) ? new _M0DTPC16option6OptionGdE4Some(_n$2) : _M0DTPC16option6OptionGdE4None__;
            } else {
              break _L$2;
            }
          } else {
            break _L$2;
          }
        }
        return _M0DTPC16option6OptionGdE4None__;
      }
      default: {
        return _M0DTPC16option6OptionGdE4None__;
      }
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors24is__valid__grant__reason(s) {
  switch (s) {
    case "invalid_expires_in": {
      return true;
    }
    case "invalid_token_type": {
      return true;
    }
    case "missing_refresh_token": {
      return true;
    }
    case "missing_scope": {
      return true;
    }
    case "missing_required_scope": {
      return true;
    }
    case "duplicate_scope": {
      return true;
    }
    case "unexpected_scope": {
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors23is__sentinel__undefined(j) {
  return _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt15doc__connectors13sentinel__tag(j), _M0FP37xmatrix8hub__mbt15doc__connectors23is__sentinel__undefinedN6constrS4703);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors41diagnose__google__grant__validation__json(provider_id, initial, primary_scope, payload_sentinel_json, allowed_scopes_json, required_scopes_json) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors26unwrap__sentinel__envelope(payload_sentinel_json);
  let payload;
  if (_bind === undefined) {
    const _bind$2 = [];
    payload = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors6j__obj(_v);
    const _bind$2 = [];
    payload = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  }
  const _bind$2 = [];
  const allowed_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(allowed_scopes_json);
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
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
            _M0MPB3Map3setGsbE(allowed_set, _s, true);
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const required_list = new _M0TPB5ArrayGsE([], 0);
  const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(required_scopes_json);
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      const _bind$5 = _arr.len;
      const _bind$6 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$5) {
          const item = _bind$6[_];
          if (item.$tag === 4) {
            const _String = item;
            const _s = _String._0;
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(required_list, _s);
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors19js__to__number__opt(_M0MPB3Map3getGsRPC14json4JsonE(payload, "expires_in"));
  let expires_state;
  if (_bind$5.$tag === 0) {
    expires_state = "invalid";
  } else {
    const _Some = _bind$5;
    const _n = _Some._0;
    expires_state = _n <= 0 ? "non_positive" : _n > 86400 ? "too_long" : "valid";
  }
  const _bind$6 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(payload, "token_type");
  let token_type_state;
  if (_bind$6 === undefined) {
    token_type_state = "missing";
  } else {
    const _Some = _bind$6;
    const _s = _Some;
    token_type_state = _s.length === 0 ? "missing" : _M0FP37xmatrix8hub__mbt15doc__connectors12ascii__lower(_s) === "bearer" ? "bearer" : "other";
  }
  const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(payload, "refresh_token");
  let refresh_state;
  if (_bind$7 === undefined) {
    refresh_state = "missing";
  } else {
    const _Some = _bind$7;
    const _s = _Some;
    refresh_state = _s.length > 0 ? "present" : "missing";
  }
  const scope_val = _M0MPB3Map3getGsRPC14json4JsonE(payload, "scope");
  let scope_defined;
  if (scope_val === undefined) {
    scope_defined = false;
  } else {
    const _Some = scope_val;
    const _v = _Some;
    scope_defined = !_M0FP37xmatrix8hub__mbt15doc__connectors23is__sentinel__undefined(_v);
  }
  let scope_is_string;
  if (scope_val === undefined) {
    scope_is_string = false;
  } else {
    const _Some = scope_val;
    const _x = _Some;
    if (_x.$tag === 4) {
      scope_is_string = true;
    } else {
      scope_is_string = false;
    }
  }
  let raw_scopes;
  _L: {
    _L$2: {
      if (scope_val === undefined) {
        break _L$2;
      } else {
        const _Some = scope_val;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _s = _String._0;
          raw_scopes = _M0FP37xmatrix8hub__mbt15doc__connectors19split__ws__nonempty(_s);
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    raw_scopes = new _M0TPB5ArrayGsE([], 0);
  }
  const check_scopes = initial || scope_defined;
  const _bind$8 = [];
  const raw_scope_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$8, 0, 0), undefined);
  let has_duplicates = false;
  const unexpected_raw = new _M0TPB5ArrayGsE([], 0);
  const _bind$9 = raw_scopes.len;
  const _bind$10 = raw_scopes.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$9) {
      const sc = _bind$10[_];
      if (_M0MPB3Map8containsGsbE(raw_scope_set, sc)) {
        has_duplicates = true;
      } else {
        _M0MPB3Map3setGsbE(raw_scope_set, sc, true);
      }
      if (check_scopes && !_M0MPB3Map8containsGsbE(allowed_set, sc)) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(unexpected_raw, sc);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!check_scopes) {
    has_duplicates = false;
  }
  let enforce_all_required;
  if (initial) {
    enforce_all_required = true;
  } else {
    const _p = "googlesearchconsole";
    enforce_all_required = !(provider_id === _p);
  }
  const _bind$11 = [];
  const req_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$11, 0, 0), undefined);
  const req_order = new _M0TPB5ArrayGsE([], 0);
  _M0MPB3Map3setGsbE(req_set, primary_scope, true);
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(req_order, primary_scope);
  if (enforce_all_required) {
    const _bind$12 = required_list.len;
    const _bind$13 = required_list.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$12) {
        const r = _bind$13[_];
        if (!_M0MPB3Map8containsGsbE(req_set, r)) {
          _M0MPB3Map3setGsbE(req_set, r, true);
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(req_order, r);
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  let missing_required_count = 0;
  if (check_scopes) {
    const _bind$12 = req_order.len;
    const _bind$13 = req_order.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$12) {
        const r = _bind$13[_];
        if (!_M0MPB3Map8containsGsbE(raw_scope_set, r)) {
          missing_required_count = missing_required_count + 1 | 0;
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const reasons = new _M0TPB5ArrayGsE([], 0);
  const _p = "valid";
  if (!(expires_state === _p)) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(reasons, "invalid_expires_in");
  }
  const _p$2 = "bearer";
  if (!(token_type_state === _p$2)) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(reasons, "invalid_token_type");
  }
  let _tmp$2;
  if (initial) {
    const _p$3 = "present";
    _tmp$2 = !(refresh_state === _p$3);
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(reasons, "missing_refresh_token");
  }
  if (check_scopes) {
    if (!scope_is_string || raw_scopes.len === 0) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(reasons, "missing_scope");
    } else {
      if (missing_required_count > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(reasons, "missing_required_scope");
      }
    }
    if (has_duplicates) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(reasons, "duplicate_scope");
    }
    if (unexpected_raw.len > 0) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(reasons, "unexpected_scope");
    }
  }
  if (reasons.len === 0) {
    return "";
  }
  const _bind$12 = [];
  const hint_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$12, 0, 0), undefined);
  const unexpected_scopes = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$13 = unexpected_raw.len;
  const _bind$14 = unexpected_raw.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$13) {
      const sc = _bind$14[_];
      if (unexpected_scopes.len >= 4) {
        break;
      }
      const hint = _M0FP37xmatrix8hub__mbt15doc__connectors25safe__google__scope__hint(sc);
      if (!_M0MPB3Map8containsGsbE(hint_seen, hint)) {
        _M0MPB3Map3setGsbE(hint_seen, hint, true);
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(unexpected_scopes, new _M0DTPC14json4Json6String(hint));
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let granular;
  if (initial) {
    let _tmp$4;
    if (reasons.len === 1) {
      let _tmp$5;
      if (0 >= reasons.len) {
        $panic();
      }
      if (reasons.buf[0] === "missing_required_scope") {
        _tmp$5 = raw_scopes.len > 0 && (unexpected_raw.len === 0 && (!has_duplicates && (refresh_state === "present" && (token_type_state === "bearer" && expires_state === "valid"))));
      } else {
        _tmp$5 = false;
      }
      _tmp$4 = _tmp$5;
    } else {
      _tmp$4 = false;
    }
    granular = _tmp$4;
  } else {
    granular = false;
  }
  const reasons_json = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$15 = reasons.len;
  const _bind$16 = reasons.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$15) {
      const r = _bind$16[_];
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(reasons_json, new _M0DTPC14json4Json6String(r));
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$17 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$17, 0, 0), undefined);
  const _p$3 = _M0FP37xmatrix8hub__mbt15doc__connectors26is__valid__oauth__provider(provider_id) ? provider_id : "unknown";
  _M0MPB3Map3setGsRPC14json4JsonE(out, "providerId", new _M0DTPC14json4Json6String(_p$3));
  const _p$4 = initial ? "initial" : "refresh";
  _M0MPB3Map3setGsRPC14json4JsonE(out, "phase", new _M0DTPC14json4Json6String(_p$4));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "reasons", new _M0DTPC14json4Json5Array(reasons_json));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "tokenType", new _M0DTPC14json4Json6String(token_type_state));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "expiresIn", new _M0DTPC14json4Json6String(expires_state));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "refreshToken", new _M0DTPC14json4Json6String(refresh_state));
  const _p$5 = raw_scopes.len;
  const _p$6 = (_p$5 < 0 ? 0 : _p$5 > 50 ? 50 : _p$5) + 0;
  const _p$7 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "grantedScopeCount", new _M0DTPC14json4Json6Number(_p$6, _p$7));
  const _p$8 = missing_required_count;
  const _p$9 = (_p$8 < 0 ? 0 : _p$8 > 50 ? 50 : _p$8) + 0;
  const _p$10 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "missingRequiredCount", new _M0DTPC14json4Json6Number(_p$9, _p$10));
  const _p$11 = unexpected_raw.len;
  const _p$12 = (_p$11 < 0 ? 0 : _p$11 > 50 ? 50 : _p$11) + 0;
  const _p$13 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "unexpectedScopeCount", new _M0DTPC14json4Json6Number(_p$12, _p$13));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "unexpectedScopes", new _M0DTPC14json4Json5Array(unexpected_scopes));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "granularConsentIncomplete", granular ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors39build__oauth__diagnostic__payload__json(provider_id, has_diagnostic, diagnostic_json) {
  const safe_provider = _M0FP37xmatrix8hub__mbt15doc__connectors26is__valid__oauth__provider(provider_id) ? provider_id : "unknown";
  const _bind = [];
  const payload = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(payload, "provider", new _M0DTPC14json4Json6String(safe_provider));
  if (!has_diagnostic) {
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(payload), false, 0, undefined);
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(diagnostic_json);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _dm = _Object._0;
      const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(_dm, "phase");
      if (_bind$3 === undefined) {
      } else {
        const _Some$2 = _bind$3;
        const _v = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(payload, "phase", _v);
      }
      const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(_dm, "reasons");
      if (_bind$4 === undefined) {
      } else {
        const _Some$2 = _bind$4;
        const _v = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(payload, "reasons", _v);
      }
      const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(_dm, "tokenType");
      if (_bind$5 === undefined) {
      } else {
        const _Some$2 = _bind$5;
        const _v = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(payload, "tokenType", _v);
      }
      const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(_dm, "expiresIn");
      if (_bind$6 === undefined) {
      } else {
        const _Some$2 = _bind$6;
        const _v = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(payload, "expiresIn", _v);
      }
      const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(_dm, "refreshToken");
      if (_bind$7 === undefined) {
      } else {
        const _Some$2 = _bind$7;
        const _v = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(payload, "refreshToken", _v);
      }
      const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(_dm, "grantedScopeCount");
      if (_bind$8 === undefined) {
      } else {
        const _Some$2 = _bind$8;
        const _v = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(payload, "grantedScopes", _v);
      }
      const _bind$9 = _M0MPB3Map3getGsRPC14json4JsonE(_dm, "missingRequiredCount");
      if (_bind$9 === undefined) {
      } else {
        const _Some$2 = _bind$9;
        const _v = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(payload, "missingRequired", _v);
      }
      const _bind$10 = _M0MPB3Map3getGsRPC14json4JsonE(_dm, "unexpectedScopeCount");
      if (_bind$10 === undefined) {
      } else {
        const _Some$2 = _bind$10;
        const _v = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(payload, "unexpectedCount", _v);
      }
      const _bind$11 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(_dm, "unexpectedScopes");
      if (_bind$11 === undefined) {
      } else {
        const _Some$2 = _bind$11;
        const _arr = _Some$2;
        if (_arr.len > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(payload, "unexpectedScopes", new _M0DTPC14json4Json5Array(_arr));
        }
      }
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(payload), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors34valid__bounded__oauth__count__json(val) {
  _L: {
    if (val === undefined) {
      break _L;
    } else {
      const _Some = val;
      const _x = _Some;
      if (_x.$tag === 3) {
        const _Number = _x;
        const _n = _Number._0;
        return _M0FP37xmatrix8hub__mbt15doc__connectors21is__safe__int__double(_n) && (_n >= 0 && _n <= 50) ? _M0MPC16double6Double7to__int(_n) : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors44extract__oauth__failure__metadata__from__raw(raw) {
  if (raw.length === 0 || raw.length > 2048) {
    return new _M0TPB5ArrayGsE([], 0);
  }
  let data;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(raw);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          data = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return new _M0TPB5ArrayGsE([], 0);
  }
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(data, "provider");
  let provider;
  if (_bind === undefined) {
    return new _M0TPB5ArrayGsE([], 0);
  } else {
    const _Some = _bind;
    const _p = _Some;
    if (_M0FP37xmatrix8hub__mbt15doc__connectors26is__valid__oauth__provider(_p)) {
      provider = _p;
    } else {
      return new _M0TPB5ArrayGsE([], 0);
    }
  }
  const fields = new _M0TPB5ArrayGsE([`provider=${provider}`], 1);
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(data, "phase");
  let has_phase;
  if (_bind$2 === undefined) {
    has_phase = false;
  } else {
    const _Some = _bind$2;
    const _v = _Some;
    has_phase = !_M0FP37xmatrix8hub__mbt15doc__connectors23is__sentinel__undefined(_v);
  }
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(data, "reasons");
  let has_reasons;
  if (_bind$3 === undefined) {
    has_reasons = false;
  } else {
    const _Some = _bind$3;
    const _v = _Some;
    has_reasons = !_M0FP37xmatrix8hub__mbt15doc__connectors23is__sentinel__undefined(_v);
  }
  if (has_phase || has_reasons) {
    let phase;
    _L$2: {
      _L$3: {
        const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(data, "phase");
        if (_bind$4 === undefined) {
          break _L$3;
        } else {
          const _Some = _bind$4;
          const _x = _Some;
          switch (_x) {
            case "initial": {
              phase = "initial";
              break;
            }
            case "refresh": {
              phase = "refresh";
              break;
            }
            default: {
              break _L$3;
            }
          }
        }
        break _L$2;
      }
      return new _M0TPB5ArrayGsE([], 0);
    }
    const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(data, "reasons");
    let reasons_arr;
    if (_bind$4 === undefined) {
      return new _M0TPB5ArrayGsE([], 0);
    } else {
      const _Some = _bind$4;
      const _a = _Some;
      if (_a.len === 0 || _a.len > 7) {
        return new _M0TPB5ArrayGsE([], 0);
      } else {
        reasons_arr = _a;
      }
    }
    const reasons_strs = new _M0TPB5ArrayGsE([], 0);
    const _bind$5 = reasons_arr.len;
    const _bind$6 = reasons_arr.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$5) {
        const item = _bind$6[_];
        if (item.$tag === 4) {
          const _String = item;
          const _r = _String._0;
          if (_M0FP37xmatrix8hub__mbt15doc__connectors24is__valid__grant__reason(_r)) {
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(reasons_strs, _r);
          } else {
            return new _M0TPB5ArrayGsE([], 0);
          }
        } else {
          return new _M0TPB5ArrayGsE([], 0);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let token_type;
    _L$3: {
      _L$4: {
        const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(data, "tokenType");
        if (_bind$7 === undefined) {
          break _L$4;
        } else {
          const _Some = _bind$7;
          const _x = _Some;
          switch (_x) {
            case "bearer": {
              token_type = "bearer";
              break;
            }
            case "other": {
              token_type = "other";
              break;
            }
            case "missing": {
              token_type = "missing";
              break;
            }
            default: {
              break _L$4;
            }
          }
        }
        break _L$3;
      }
      return new _M0TPB5ArrayGsE([], 0);
    }
    let expires_in;
    _L$4: {
      _L$5: {
        const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(data, "expiresIn");
        if (_bind$7 === undefined) {
          break _L$5;
        } else {
          const _Some = _bind$7;
          const _x = _Some;
          switch (_x) {
            case "valid": {
              expires_in = "valid";
              break;
            }
            case "non_positive": {
              expires_in = "non_positive";
              break;
            }
            case "too_long": {
              expires_in = "too_long";
              break;
            }
            case "invalid": {
              expires_in = "invalid";
              break;
            }
            default: {
              break _L$5;
            }
          }
        }
        break _L$4;
      }
      return new _M0TPB5ArrayGsE([], 0);
    }
    let refresh_token;
    _L$5: {
      _L$6: {
        const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(data, "refreshToken");
        if (_bind$7 === undefined) {
          break _L$6;
        } else {
          const _Some = _bind$7;
          const _x = _Some;
          switch (_x) {
            case "present": {
              refresh_token = "present";
              break;
            }
            case "missing": {
              refresh_token = "missing";
              break;
            }
            default: {
              break _L$6;
            }
          }
        }
        break _L$5;
      }
      return new _M0TPB5ArrayGsE([], 0);
    }
    const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors34valid__bounded__oauth__count__json(_M0MPB3Map3getGsRPC14json4JsonE(data, "grantedScopes"));
    let granted;
    if (_bind$7 === undefined) {
      return new _M0TPB5ArrayGsE([], 0);
    } else {
      const _Some = _bind$7;
      granted = _Some;
    }
    const _bind$8 = _M0FP37xmatrix8hub__mbt15doc__connectors34valid__bounded__oauth__count__json(_M0MPB3Map3getGsRPC14json4JsonE(data, "missingRequired"));
    let missing_req;
    if (_bind$8 === undefined) {
      return new _M0TPB5ArrayGsE([], 0);
    } else {
      const _Some = _bind$8;
      missing_req = _Some;
    }
    const _bind$9 = _M0FP37xmatrix8hub__mbt15doc__connectors34valid__bounded__oauth__count__json(_M0MPB3Map3getGsRPC14json4JsonE(data, "unexpectedCount"));
    let unexpected;
    if (_bind$9 === undefined) {
      return new _M0TPB5ArrayGsE([], 0);
    } else {
      const _Some = _bind$9;
      unexpected = _Some;
    }
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `phase=${phase}`);
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `reasons=${_M0FP37xmatrix8hub__mbt15doc__connectors13join__strings(reasons_strs, ",")}`);
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `token_type=${token_type}`);
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `expires_in=${expires_in}`);
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `refresh_token=${refresh_token}`);
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `granted_scopes=${_M0MPC13int3Int18to__string_2einner(granted, 10)}`);
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `missing_required=${_M0MPC13int3Int18to__string_2einner(missing_req, 10)}`);
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `unexpected=${_M0MPC13int3Int18to__string_2einner(unexpected, 10)}`);
    const _bind$10 = _M0MPB3Map3getGsRPC14json4JsonE(data, "unexpectedScopes");
    if (_bind$10 === undefined) {
    } else {
      const _Some = _bind$10;
      const _v = _Some;
      if (!_M0FP37xmatrix8hub__mbt15doc__connectors23is__sentinel__undefined(_v)) {
        if (_v.$tag === 5) {
          const _Array = _v;
          const _arr = _Array._0;
          if (_arr.len === 0 || _arr.len > 4) {
            return new _M0TPB5ArrayGsE([], 0);
          }
          const hints = new _M0TPB5ArrayGsE([], 0);
          const _bind$11 = _arr.len;
          const _bind$12 = _arr.buf;
          let _tmp$2 = 0;
          while (true) {
            const _ = _tmp$2;
            if (_ < _bind$11) {
              const item = _bind$12[_];
              if (item.$tag === 4) {
                const _String = item;
                const _h = _String._0;
                if (_M0FP37xmatrix8hub__mbt15doc__connectors28is__valid__safe__scope__hint(_h)) {
                  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(hints, _h);
                } else {
                  return new _M0TPB5ArrayGsE([], 0);
                }
              } else {
                return new _M0TPB5ArrayGsE([], 0);
              }
              _tmp$2 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(fields, `unexpected_scopes=${_M0FP37xmatrix8hub__mbt15doc__connectors13join__strings(hints, ",")}`);
        } else {
          return new _M0TPB5ArrayGsE([], 0);
        }
      }
    }
  }
  return new _M0TPB5ArrayGsE([`Connector OAuth callback failure: ${_M0FP37xmatrix8hub__mbt15doc__connectors13join__strings(fields, " · ")}`], 1);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors41connector__oauth__failure__metadata__json(extra_sentinel_json) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors26unwrap__sentinel__envelope(extra_sentinel_json);
  let extra;
  if (_bind === undefined) {
    const _bind$2 = [];
    extra = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors6j__obj(_v);
    const _bind$2 = [];
    extra = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(extra, "connector_oauth_failure");
  let lines;
  if (_bind$2 === undefined) {
    lines = new _M0TPB5ArrayGsE([], 0);
  } else {
    const _Some = _bind$2;
    const _raw = _Some;
    lines = _M0FP37xmatrix8hub__mbt15doc__connectors44extract__oauth__failure__metadata__from__raw(_raw);
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$3 = lines.len;
  const _bind$4 = lines.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const l = _bind$4[_];
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, new _M0DTPC14json4Json6String(l));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors16compare__strings(a, b) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors18utf8__byte__length(s) {
  const len = s.length;
  let bytes = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const cu = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (cu < 128) {
        bytes = bytes + 1 | 0;
        i = i + 1 | 0;
      } else {
        if (cu < 2048) {
          bytes = bytes + 2 | 0;
          i = i + 1 | 0;
        } else {
          let _tmp;
          if (cu >= 55296) {
            let _tmp$2;
            if (cu <= 56319) {
              let _tmp$3;
              if ((i + 1 | 0) < len) {
                let _tmp$4;
                const _p$2 = i + 1 | 0;
                if ((_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) >= 56320) {
                  const _p$3 = i + 1 | 0;
                  _tmp$4 = (_p$3 >>> 0 < s.length ? s.charCodeAt(_p$3) : $oob()) <= 57343;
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
            bytes = bytes + 4 | 0;
            i = i + 2 | 0;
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
function _M0FP37xmatrix8hub__mbt15doc__connectors8pad__int(n, width) {
  const raw = _M0MPC13int3Int18to__string_2einner(n, 10);
  if (raw.length >= width) {
    return raw;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = raw.length;
  while (true) {
    const i = _tmp;
    if (i < width) {
      _M0IPB13StringBuilderPB6Logger11write__char(sb, 48);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  sb.val = `${sb.val}${raw}`;
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors17civil__from__days(z_in) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors17days__from__civil(y_in, m, d) {
  const y = m <= 2 ? y_in - 1 | 0 : y_in;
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
  const mp = m > 2 ? m - 3 | 0 : m + 9 | 0;
  if (5 === 0) {
    $panic();
  }
  const doy = ((((Math.imul(153, mp) | 0) + 2 | 0) / 5 | 0) + d | 0) - 1 | 0;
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
function _M0FP37xmatrix8hub__mbt15doc__connectors23format__ymd__from__days(days) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors17civil__from__days(days);
  const _year = _bind._0;
  const _month = _bind._1;
  const _day = _bind._2;
  const year_str = _year < 0 ? `-${_M0FP37xmatrix8hub__mbt15doc__connectors8pad__int(-_year | 0, 6)}` : _year > 9999 ? `+${_M0FP37xmatrix8hub__mbt15doc__connectors8pad__int(_year, 6)}` : _M0FP37xmatrix8hub__mbt15doc__connectors8pad__int(_year, 4);
  return `${year_str}-${_M0FP37xmatrix8hub__mbt15doc__connectors8pad__int(_month, 2)}-${_M0FP37xmatrix8hub__mbt15doc__connectors8pad__int(_day, 2)}`;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors15format__iso__ms(ms) {
  const days_f = _M0MPC16double6Double5floor(ms / 86400000);
  const rem = _M0MPC16double6Double7to__int(ms - days_f * 86400000);
  const ymd = _M0FP37xmatrix8hub__mbt15doc__connectors23format__ymd__from__days(_M0MPC16double6Double7to__int(days_f));
  if (3600000 === 0) {
    $panic();
  }
  const hour = rem / 3600000 | 0;
  if (3600000 === 0) {
    $panic();
  }
  const rem1 = rem % 3600000 | 0;
  if (60000 === 0) {
    $panic();
  }
  const minute = rem1 / 60000 | 0;
  if (60000 === 0) {
    $panic();
  }
  const rem2 = rem1 % 60000 | 0;
  if (1000 === 0) {
    $panic();
  }
  const second = rem2 / 1000 | 0;
  if (1000 === 0) {
    $panic();
  }
  const millis = rem2 % 1000 | 0;
  return `${ymd}T${_M0FP37xmatrix8hub__mbt15doc__connectors8pad__int(hour, 2)}:${_M0FP37xmatrix8hub__mbt15doc__connectors8pad__int(minute, 2)}:${_M0FP37xmatrix8hub__mbt15doc__connectors8pad__int(second, 2)}.${_M0FP37xmatrix8hub__mbt15doc__connectors8pad__int(millis, 3)}Z`;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors24parse__iso__datetime__ms(raw) {
  const s = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(raw);
  const len = s.length;
  if (len === 10 && ((4 >>> 0 < s.length ? s.charCodeAt(4) : $oob()) === 45 && (7 >>> 0 < s.length ? s.charCodeAt(7) : $oob()) === 45)) {
    _L: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 0, 4);
      const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 5, 2);
      const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 8, 2);
      if (_bind === undefined) {
        break _L;
      } else {
        const _Some = _bind;
        const _year = _Some;
        if (_bind$2 === undefined) {
          break _L;
        } else {
          const _Some$2 = _bind$2;
          const _month = _Some$2;
          if (_bind$3 === undefined) {
            break _L;
          } else {
            const _Some$3 = _bind$3;
            const _day = _Some$3;
            if (_month < 1 || (_month > 12 || (_day < 1 || _day > 31))) {
              return _M0DTPC16option6OptionGdE4None__;
            }
            return new _M0DTPC16option6OptionGdE4Some((_M0FP37xmatrix8hub__mbt15doc__connectors17days__from__civil(_year, _month, _day) + 0) * 86400000);
          }
        }
      }
    }
    return _M0DTPC16option6OptionGdE4None__;
  }
  if (len < 20 || ((4 >>> 0 < s.length ? s.charCodeAt(4) : $oob()) !== 45 || ((7 >>> 0 < s.length ? s.charCodeAt(7) : $oob()) !== 45 || ((10 >>> 0 < s.length ? s.charCodeAt(10) : $oob()) !== 84 && (10 >>> 0 < s.length ? s.charCodeAt(10) : $oob()) !== 116 || ((13 >>> 0 < s.length ? s.charCodeAt(13) : $oob()) !== 58 || (16 >>> 0 < s.length ? s.charCodeAt(16) : $oob()) !== 58))))) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  _L: {
    const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 0, 4);
    const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 5, 2);
    const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 8, 2);
    const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 11, 2);
    const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 14, 2);
    const _bind$6 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, 17, 2);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _year = _Some;
      if (_bind$2 === undefined) {
        break _L;
      } else {
        const _Some$2 = _bind$2;
        const _month = _Some$2;
        if (_bind$3 === undefined) {
          break _L;
        } else {
          const _Some$3 = _bind$3;
          const _day = _Some$3;
          if (_bind$4 === undefined) {
            break _L;
          } else {
            const _Some$4 = _bind$4;
            const _hour = _Some$4;
            if (_bind$5 === undefined) {
              break _L;
            } else {
              const _Some$5 = _bind$5;
              const _minute = _Some$5;
              if (_bind$6 === undefined) {
                break _L;
              } else {
                const _Some$6 = _bind$6;
                const _second = _Some$6;
                if (_month < 1 || (_month > 12 || (_day < 1 || (_day > 31 || (_hour > 24 || (_minute > 59 || (_second > 59 || _hour === 24 && (_minute !== 0 || _second !== 0)))))))) {
                  return _M0DTPC16option6OptionGdE4None__;
                }
                let pos = 19;
                let millis = 0;
                let _tmp;
                if (pos < len) {
                  const _p = pos;
                  _tmp = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 46;
                } else {
                  _tmp = false;
                }
                if (_tmp) {
                  pos = pos + 1 | 0;
                  const frac_start = pos;
                  let scale = 100;
                  while (true) {
                    let _tmp$2;
                    if (pos < len) {
                      const _p = pos;
                      const _p$2 = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
                      _tmp$2 = _p$2 >= 48 && _p$2 <= 57;
                    } else {
                      _tmp$2 = false;
                    }
                    if (_tmp$2) {
                      if (scale > 0) {
                        const _tmp$3 = millis;
                        const _p = pos;
                        millis = _tmp$3 + (Math.imul((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) - 48 | 0, scale) | 0) | 0;
                        if (10 === 0) {
                          $panic();
                        }
                        scale = scale / 10 | 0;
                      }
                      pos = pos + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  if (pos === frac_start) {
                    return _M0DTPC16option6OptionGdE4None__;
                  }
                }
                if (_hour === 24 && millis !== 0) {
                  return _M0DTPC16option6OptionGdE4None__;
                }
                let tz_offset_ms;
                let _tmp$2;
                if (pos === (len - 1 | 0)) {
                  let _tmp$3;
                  const _p = pos;
                  if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 90) {
                    _tmp$3 = true;
                  } else {
                    const _p$2 = pos;
                    _tmp$3 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 122;
                  }
                  _tmp$2 = _tmp$3;
                } else {
                  _tmp$2 = false;
                }
                if (_tmp$2) {
                  tz_offset_ms = 0;
                } else {
                  let _tmp$3;
                  if ((pos + 6 | 0) === len) {
                    let _tmp$4;
                    let _tmp$5;
                    const _p = pos;
                    if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 43) {
                      _tmp$5 = true;
                    } else {
                      const _p$2 = pos;
                      _tmp$5 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 45;
                    }
                    if (_tmp$5) {
                      const _p$2 = pos + 3 | 0;
                      _tmp$4 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 58;
                    } else {
                      _tmp$4 = false;
                    }
                    _tmp$3 = _tmp$4;
                  } else {
                    _tmp$3 = false;
                  }
                  if (_tmp$3) {
                    _L$2: {
                      _L$3: {
                        const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, pos + 1 | 0, 2);
                        const _bind$8 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(s, pos + 4 | 0, 2);
                        if (_bind$7 === undefined) {
                          break _L$3;
                        } else {
                          const _Some$7 = _bind$7;
                          const _oh = _Some$7;
                          if (_bind$8 === undefined) {
                            break _L$3;
                          } else {
                            const _Some$8 = _bind$8;
                            const _om = _Some$8;
                            if (_oh > 23 || _om > 59) {
                              return _M0DTPC16option6OptionGdE4None__;
                            }
                            let sign;
                            const _p = pos;
                            if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 43) {
                              sign = 1;
                            } else {
                              sign = -1;
                            }
                            tz_offset_ms = sign * ((Math.imul((Math.imul(_oh, 60) | 0) + _om | 0, 60000) | 0) + 0);
                          }
                        }
                        break _L$2;
                      }
                      return _M0DTPC16option6OptionGdE4None__;
                    }
                  } else {
                    return _M0DTPC16option6OptionGdE4None__;
                  }
                }
                const days = _M0FP37xmatrix8hub__mbt15doc__connectors17days__from__civil(_year, _month, _day);
                return new _M0DTPC16option6OptionGdE4Some((days + 0) * 86400000 + (((Math.imul(((Math.imul(_hour, 3600) | 0) + (Math.imul(_minute, 60) | 0) | 0) + _second | 0, 1000) | 0) + millis | 0) + 0) - tz_offset_ms);
              }
            }
          }
        }
      }
    }
  }
  return _M0DTPC16option6OptionGdE4None__;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors16clone__json__map(m) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors15dt__err__status(err) {
  switch (err) {
    case 0: {
      return 413;
    }
    case 1: {
      return 401;
    }
    default: {
      return 503;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors16dt__err__message(err) {
  switch (err) {
    case 0: {
      return "DingTalk SyncHTTP payload exceeds its bound";
    }
    case 1: {
      return "DingTalk SyncHTTP event was rejected";
    }
    default: {
      return "DingTalk SyncHTTP evidence is incomplete or unsupported";
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors12dt__skip__ws(p) {
  while (true) {
    if (p.at < p.len) {
      const _p = p.source;
      const _p$2 = p.at;
      const c = _p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob();
      if (c === 32 || (c === 9 || (c === 13 || c === 10))) {
        p.at = p.at + 1 | 0;
      } else {
        return;
      }
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors15dt__parse__hex4(s, pos) {
  if ((pos + 4 | 0) > s.length) {
    return undefined;
  }
  const h0 = _M0FP37xmatrix8hub__mbt15doc__connectors15hex__digit__val(pos >>> 0 < s.length ? s.charCodeAt(pos) : $oob());
  const _p = pos + 1 | 0;
  const h1 = _M0FP37xmatrix8hub__mbt15doc__connectors15hex__digit__val(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
  const _p$2 = pos + 2 | 0;
  const h2 = _M0FP37xmatrix8hub__mbt15doc__connectors15hex__digit__val(_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob());
  const _p$3 = pos + 3 | 0;
  const h3 = _M0FP37xmatrix8hub__mbt15doc__connectors15hex__digit__val(_p$3 >>> 0 < s.length ? s.charCodeAt(_p$3) : $oob());
  if (h0 < 0 || (h1 < 0 || (h2 < 0 || h3 < 0))) {
    return undefined;
  }
  return h0 << 12 | h1 << 8 | h2 << 4 | h3;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__string(p) {
  let _tmp;
  if (p.at >= p.len) {
    _tmp = true;
  } else {
    const _p = p.source;
    const _p$2 = p.at;
    _tmp = (_p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob()) !== 34;
  }
  if (_tmp) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5073;
  }
  p.at = p.at + 1 | 0;
  const units = new _M0TPB5ArrayGiE([], 0);
  while (true) {
    if (p.at >= p.len) {
      return _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5074;
    }
    const _p = p.source;
    const _p$2 = p.at;
    const c = _p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob();
    if (c === 34) {
      p.at = p.at + 1 | 0;
      break;
    }
    if (c < 32) {
      return _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5075;
    }
    if (c !== 92) {
      _M0MPC15array5Array4pushGiE(units, c);
      p.at = p.at + 1 | 0;
      continue;
    }
    p.at = p.at + 1 | 0;
    if (p.at >= p.len) {
      return _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5076;
    }
    const _p$3 = p.source;
    const _p$4 = p.at;
    const esc = _p$4 >>> 0 < _p$3.length ? _p$3.charCodeAt(_p$4) : $oob();
    if (esc === 117) {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors15dt__parse__hex4(p.source, p.at + 1 | 0);
      if (_bind === undefined) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5077;
      } else {
        const _Some = _bind;
        const _u = _Some;
        _M0MPC15array5Array4pushGiE(units, _u);
        p.at = p.at + 5 | 0;
      }
    } else {
      let decoded;
      switch (esc) {
        case 34: {
          decoded = 34;
          break;
        }
        case 92: {
          decoded = 92;
          break;
        }
        case 47: {
          decoded = 47;
          break;
        }
        case 98: {
          decoded = 8;
          break;
        }
        case 102: {
          decoded = 12;
          break;
        }
        case 110: {
          decoded = 10;
          break;
        }
        case 114: {
          decoded = 13;
          break;
        }
        case 116: {
          decoded = 9;
          break;
        }
        default: {
          return _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5078;
        }
      }
      _M0MPC15array5Array4pushGiE(units, decoded);
      p.at = p.at + 1 | 0;
    }
    continue;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const ulen = units.len;
  let i = 0;
  while (true) {
    if (i < ulen) {
      const _bind = i;
      if (_bind < 0 || _bind >= units.len) {
        $panic();
      }
      const u = units.buf[_bind];
      if (u === 0 || u === 65279) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5079;
      }
      if (u >= 55296 && u <= 56319) {
        if ((i + 1 | 0) >= ulen) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5080;
        }
        const _bind$2 = i + 1 | 0;
        if (_bind$2 < 0 || _bind$2 >= units.len) {
          $panic();
        }
        const lo = units.buf[_bind$2];
        if (lo < 56320 || lo > 57343) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5081;
        }
        const cp = (65536 + (u - 55296 << 10) | 0) + (lo - 56320 | 0) | 0;
        _M0IPB13StringBuilderPB6Logger11write__char(sb, cp);
        i = i + 2 | 0;
      } else {
        if (u >= 56320 && u <= 57343) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__stringN6constrS5082;
        } else {
          _M0IPB13StringBuilderPB6Logger11write__char(sb, u);
          i = i + 1 | 0;
        }
      }
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPB6ResultGsRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(sb.val);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__value(p, depth) {
  p.tokens = p.tokens + 1 | 0;
  if (depth > 8 || p.tokens > 4096) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5101;
  }
  _M0FP37xmatrix8hub__mbt15doc__connectors12dt__skip__ws(p);
  if (p.at >= p.len) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5102;
  }
  const _p = p.source;
  const _p$2 = p.at;
  const c = _p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob();
  if (c === 34) {
    const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__string(p);
    let _tmp;
    if (_bind.$tag === 1) {
      const _Ok = _bind;
      const _s = _Ok._0;
      _tmp = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(new _M0DTPC14json4Json6String(_s));
    } else {
      const _Err = _bind;
      const _e = _Err._0;
      _tmp = new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(_e);
    }
    return _tmp;
  }
  if (c === 123) {
    p.at = p.at + 1 | 0;
    _M0FP37xmatrix8hub__mbt15doc__connectors12dt__skip__ws(p);
    const _bind = [];
    const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
    let _tmp;
    if (p.at < p.len) {
      const _p$3 = p.source;
      const _p$4 = p.at;
      _tmp = (_p$4 >>> 0 < _p$3.length ? _p$3.charCodeAt(_p$4) : $oob()) === 125;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p.at = p.at + 1 | 0;
      return new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(new _M0DTPC14json4Json6Object(obj));
    }
    let _tmp$2 = 0;
    while (true) {
      const fields = _tmp$2;
      if (fields < 64) {
        _M0FP37xmatrix8hub__mbt15doc__connectors12dt__skip__ws(p);
        const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors17dt__parse__string(p);
        let key;
        if (_bind$2.$tag === 1) {
          const _Ok = _bind$2;
          key = _Ok._0;
        } else {
          const _Err = _bind$2;
          const _e = _Err._0;
          return new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(_e);
        }
        _M0FP37xmatrix8hub__mbt15doc__connectors12dt__skip__ws(p);
        let _tmp$3;
        if (p.at >= p.len) {
          _tmp$3 = true;
        } else {
          let _tmp$4;
          const _p$3 = p.source;
          const _p$4 = p.at;
          if ((_p$4 >>> 0 < _p$3.length ? _p$3.charCodeAt(_p$4) : $oob()) !== 58) {
            _tmp$4 = true;
          } else {
            _tmp$4 = _M0MPB3Map8containsGsRPC14json4JsonE(obj, key);
          }
          _tmp$3 = _tmp$4;
        }
        if (_tmp$3) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5103;
        }
        p.at = p.at + 1 | 0;
        const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__value(p, depth + 1 | 0);
        let val;
        if (_bind$3.$tag === 1) {
          const _Ok = _bind$3;
          val = _Ok._0;
        } else {
          const _Err = _bind$3;
          const _e = _Err._0;
          return new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(_e);
        }
        _M0MPB3Map3setGsRPC14json4JsonE(obj, key, val);
        _M0FP37xmatrix8hub__mbt15doc__connectors12dt__skip__ws(p);
        if (p.at >= p.len) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5104;
        }
        const _p$3 = p.source;
        const _p$4 = p.at;
        const next = _p$4 >>> 0 < _p$3.length ? _p$3.charCodeAt(_p$4) : $oob();
        p.at = p.at + 1 | 0;
        if (next === 125) {
          return new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(new _M0DTPC14json4Json6Object(obj));
        }
        if (next !== 44) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5105;
        }
        _tmp$2 = fields + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5106;
  }
  if (c === 91) {
    p.at = p.at + 1 | 0;
    _M0FP37xmatrix8hub__mbt15doc__connectors12dt__skip__ws(p);
    const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    let _tmp;
    if (p.at < p.len) {
      const _p$3 = p.source;
      const _p$4 = p.at;
      _tmp = (_p$4 >>> 0 < _p$3.length ? _p$3.charCodeAt(_p$4) : $oob()) === 93;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p.at = p.at + 1 | 0;
      return new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(new _M0DTPC14json4Json5Array(arr));
    }
    let _tmp$2 = 0;
    while (true) {
      const entries = _tmp$2;
      if (entries < 1000) {
        const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__value(p, depth + 1 | 0);
        let val;
        if (_bind.$tag === 1) {
          const _Ok = _bind;
          val = _Ok._0;
        } else {
          const _Err = _bind;
          const _e = _Err._0;
          return new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(_e);
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, val);
        _M0FP37xmatrix8hub__mbt15doc__connectors12dt__skip__ws(p);
        if (p.at >= p.len) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5107;
        }
        const _p$3 = p.source;
        const _p$4 = p.at;
        const next = _p$4 >>> 0 < _p$3.length ? _p$3.charCodeAt(_p$4) : $oob();
        p.at = p.at + 1 | 0;
        if (next === 93) {
          return new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(new _M0DTPC14json4Json5Array(arr));
        }
        if (next !== 44) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5108;
        }
        _tmp$2 = entries + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5109;
  }
  if (_M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(p.source, p.at, "true")) {
    p.at = p.at + 4 | 0;
    return new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(_M0DTPC14json4Json4True__);
  }
  if (_M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(p.source, p.at, "false")) {
    p.at = p.at + 5 | 0;
    return new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(_M0DTPC14json4Json5False__);
  }
  if (_M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(p.source, p.at, "null")) {
    p.at = p.at + 4 | 0;
    return new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(_M0DTPC14json4Json4Null__);
  }
  const start = p.at;
  const _p$3 = p.source;
  const _p$4 = p.at;
  if ((_p$4 >>> 0 < _p$3.length ? _p$3.charCodeAt(_p$4) : $oob()) === 45) {
    p.at = p.at + 1 | 0;
  }
  if (p.at >= p.len) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5110;
  }
  const _p$5 = p.source;
  const _p$6 = p.at;
  const first = _p$6 >>> 0 < _p$5.length ? _p$5.charCodeAt(_p$6) : $oob();
  if (first === 48) {
    p.at = p.at + 1 | 0;
  } else {
    if (first >= 49 && first <= 57) {
      p.at = p.at + 1 | 0;
      while (true) {
        let _tmp;
        if (p.at < p.len) {
          const _p$7 = p.source;
          const _p$8 = p.at;
          const _p$9 = _p$8 >>> 0 < _p$7.length ? _p$7.charCodeAt(_p$8) : $oob();
          _tmp = _p$9 >= 48 && _p$9 <= 57;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          p.at = p.at + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    } else {
      return _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5111;
    }
  }
  const token = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(p.source, start, p.at);
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__int64__strict(token);
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5113;
  } else {
    const _Some = _bind;
    const _n = _Some;
    if (BigInt.asIntN(64, _n) >= BigInt.asIntN(64, 18437736874454810625n) && BigInt.asIntN(64, _n) <= BigInt.asIntN(64, 9007199254740991n)) {
      const _p$7 = $f64_convert_i64(BigInt.asIntN(64, _n));
      const _p$8 = undefined;
      return new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(new _M0DTPC14json4Json6Number(_p$7, _p$8));
    } else {
      return _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__valueN6constrS5112;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors30dt__structured__json__internal(source) {
  if (_M0FP37xmatrix8hub__mbt15doc__connectors18utf8__byte__length(source) > 65536) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors30dt__structured__json__internalN6constrS5153;
  }
  const p = new _M0TP37xmatrix8hub__mbt15doc__connectors8DtParser(source, source.length, 0, 0);
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16dt__parse__value(p, 0);
  let parsed;
  if (_bind.$tag === 1) {
    const _Ok = _bind;
    parsed = _Ok._0;
  } else {
    const _Err = _bind;
    const _e = _Err._0;
    return new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(_e);
  }
  _M0FP37xmatrix8hub__mbt15doc__connectors12dt__skip__ws(p);
  if (p.at !== p.len) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors30dt__structured__json__internalN6constrS5154;
  }
  return new _M0DTPB6ResultGRPC14json4JsonRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(parsed);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(err) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "ok", _M0DTPC14json4Json5False__);
  const _p = _M0FP37xmatrix8hub__mbt15doc__connectors15dt__err__status(err) + 0;
  const _p$2 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", new _M0DTPC14json4Json6Number(_p, _p$2));
  const _p$3 = _M0FP37xmatrix8hub__mbt15doc__connectors16dt__err__message(err);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "message", new _M0DTPC14json4Json6String(_p$3));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors31dingtalk__structured__json__mbt(source) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors30dt__structured__json__internal(source);
  if (_bind.$tag === 1) {
    const _Ok = _bind;
    const _val = _Ok._0;
    const _bind$2 = [];
    const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(out, "ok", _M0DTPC14json4Json4True__);
    _M0MPB3Map3setGsRPC14json4JsonE(out, "value", _val);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
  } else {
    const _Err = _bind;
    const _e = _Err._0;
    return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(_e);
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors22is__pos__digits__1__16(s) {
  const len = s.length;
  if (len < 1 || len > 16) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors18is__dingtalk__corp(s) {
  const len = s.length;
  if (len < 7 || (len > 128 || !_M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(s, 0, "ding"))) {
    return false;
  }
  let _tmp = 4;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(_M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alnum(c) || (c === 95 || c === 45))) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors20is__dingtalk__member(s) {
  const len = s.length;
  if (len < 1 || len > 64) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(_M0FP37xmatrix8hub__mbt15doc__connectors16is__ascii__alnum(c) || (c === 95 || (c === 46 || (c === 64 || c === 45))))) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors27is__printable__ascii__range(s, min_len, max_len) {
  const len = s.length;
  if (len < min_len || len > max_len) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c < 33 || c > 126) {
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
function _M0FP37xmatrix8hub__mbt15doc__connectors24dt__json__to__js__string(val) {
  if (val === undefined) {
    return "undefined";
  } else {
    const _Some = val;
    const _x = _Some;
    switch (_x.$tag) {
      case 0: {
        return "null";
      }
      case 1: {
        return "true";
      }
      case 2: {
        return "false";
      }
      case 4: {
        const _String = _x;
        return _String._0;
      }
      case 3: {
        const _Number = _x;
        const _n = _Number._0;
        return _M0FP37xmatrix8hub__mbt15doc__connectors21is__safe__int__double(_n) ? _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10) : String(_n);
      }
      default: {
        return "[object Object]";
      }
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors15dt__event__time(val, now) {
  const text = _M0FP37xmatrix8hub__mbt15doc__connectors24dt__json__to__js__string(val);
  const len = text.length;
  if (len !== 10 && len !== 13 || ((0 >>> 0 < text.length ? text.charCodeAt(0) : $oob()) < 49 || (0 >>> 0 < text.length ? text.charCodeAt(0) : $oob()) > 57)) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors15dt__event__timeN6constrS5201;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const _p = i >>> 0 < text.length ? text.charCodeAt(i) : $oob();
      if (!(_p >= 48 && _p <= 57)) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors15dt__event__timeN6constrS5202;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__int64__strict(text);
  let parsed;
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors15dt__event__timeN6constrS5203;
  } else {
    const _Some = _bind;
    const _n = _Some;
    parsed = $f64_convert_i64(BigInt.asIntN(64, _n));
  }
  const at = len === 10 ? parsed * 1000 : parsed;
  if (at < now - 600000 || at > now + 30000) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors15dt__event__timeN6constrS5204;
  }
  return new _M0DTPB6ResultGdRP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(at);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors22dt__parse__identifiers(val, departments) {
  let raw;
  _L: {
    _L$2: {
      if (val === undefined) {
        break _L$2;
      } else {
        const _Some = val;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          raw = _String._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return _M0FP37xmatrix8hub__mbt15doc__connectors22dt__parse__identifiersN6constrS5216;
  }
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors30dt__structured__json__internal(raw);
  let list;
  if (_bind.$tag === 1) {
    const _Ok = _bind;
    const _x = _Ok._0;
    if (_x.$tag === 5) {
      const _Array = _x;
      list = _Array._0;
    } else {
      return _M0FP37xmatrix8hub__mbt15doc__connectors22dt__parse__identifiersN6constrS5217;
    }
  } else {
    const _Err = _bind;
    const _e = _Err._0;
    return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix8hub__mbt15doc__connectors5DtErrE3Err(_e);
  }
  if (list.len > 1000) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors22dt__parse__identifiersN6constrS5218;
  }
  const _bind$2 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$3 = list.len;
  const _bind$4 = list.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const item = _bind$4[_];
      let id;
      if (item.$tag === 4) {
        const _String = item;
        id = _String._0;
      } else {
        return _M0FP37xmatrix8hub__mbt15doc__connectors22dt__parse__identifiersN6constrS5219;
      }
      const valid = departments ? _M0FP37xmatrix8hub__mbt15doc__connectors22is__pos__digits__1__16(id) : _M0FP37xmatrix8hub__mbt15doc__connectors20is__dingtalk__member(id);
      if (!valid || (_M0FP37xmatrix8hub__mbt15doc__connectors12ascii__lower(id) === "@all" || _M0MPB3Map8containsGsbE(seen, id))) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors22dt__parse__identifiersN6constrS5220;
      }
      _M0MPB3Map3setGsbE(seen, id, true);
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, new _M0DTPC14json4Json6String(id));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPB6ResultGRPB5ArrayGRPC14json4JsonERP37xmatrix8hub__mbt15doc__connectors5DtErrE2Ok(out);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors30dt__parse__safe__pos__int__str(s) {
  if (!_M0FP37xmatrix8hub__mbt15doc__connectors22is__pos__digits__1__16(s)) {
    return undefined;
  }
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__int64__strict(s);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _n = _Some;
    return BigInt.asIntN(64, _n) >= BigInt.asIntN(64, 1n) && BigInt.asIntN(64, _n) <= BigInt.asIntN(64, 9007199254740991n) ? _n : undefined;
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors24dt__safe__pos__int__json(val) {
  _L: {
    if (val === undefined) {
      break _L;
    } else {
      const _Some = val;
      const _x = _Some;
      if (_x.$tag === 3) {
        const _Number = _x;
        const _n = _Number._0;
        return _M0FP37xmatrix8hub__mbt15doc__connectors21is__safe__int__double(_n) && _n >= 1 ? $i64_trunc_f64(_n) : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors33parse__dingtalk__sync__http__json(source, suite_id, developer_corp_id, now) {
  if (!_M0FP37xmatrix8hub__mbt15doc__connectors22is__pos__digits__1__16(suite_id) || !_M0FP37xmatrix8hub__mbt15doc__connectors18is__dingtalk__corp(developer_corp_id)) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(2);
  }
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors30dt__structured__json__internal(source);
  let wrapper;
  if (_bind.$tag === 1) {
    const _Ok = _bind;
    const _x = _Ok._0;
    if (_x.$tag === 6) {
      const _Object = _x;
      wrapper = _Object._0;
    } else {
      const _bind$2 = [];
      wrapper = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    }
  } else {
    const _Err = _bind;
    const _e = _Err._0;
    return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(_e);
  }
  const event_type = _M0FP37xmatrix8hub__mbt15doc__connectors24dt__json__to__js__string(_M0MPB3Map3getGsRPC14json4JsonE(wrapper, "EventType"));
  let _tmp;
  const _p = "SYNC_HTTP_PUSH_HIGH";
  if (!(event_type === _p)) {
    const _p$2 = "SYNC_HTTP_PUSH_MEDIUM";
    _tmp = !(event_type === _p$2);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
  }
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(wrapper);
  while (true) {
    const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$2 === undefined) {
      break;
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      const _k = _x._0;
      let _tmp$2;
      const _p$2 = "EventType";
      if (!(_k === _p$2)) {
        const _p$3 = "bizData";
        _tmp$2 = !(_k === _p$3);
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
      }
      continue;
    }
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(wrapper, "bizData");
  let biz_data;
  if (_bind$2 === undefined) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
  } else {
    const _Some = _bind$2;
    const _arr = _Some;
    if (_arr.len < 1 || _arr.len > 20) {
      return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
    } else {
      biz_data = _arr;
    }
  }
  const expected_sub = `${suite_id}_0`;
  const _bind$3 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const events = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$4 = biz_data.len;
  const _bind$5 = biz_data.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const entry = _bind$5[_];
      _L: {
        let row;
        if (entry.$tag === 6) {
          const _Object = entry;
          row = _Object._0;
        } else {
          const _bind$6 = [];
          row = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
        }
        const _bind$6 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(row, "subscribe_id");
        let sub_id;
        if (_bind$6 === undefined) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
        } else {
          const _Some = _bind$6;
          sub_id = _Some;
        }
        const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(row, "corp_id");
        let corp_id;
        if (_bind$7 === undefined) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
        } else {
          const _Some = _bind$7;
          corp_id = _Some;
        }
        const _bind$8 = _M0FP37xmatrix8hub__mbt15doc__connectors24dt__safe__pos__int__json(_M0MPB3Map3getGsRPC14json4JsonE(row, "id"));
        let row_id_n;
        if (_bind$8 === undefined) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
        } else {
          const _Some = _bind$8;
          row_id_n = _Some;
        }
        const row_id = _M0MPC15int645Int6418to__string_2einner(row_id_n, 10);
        const _bind$9 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(row, "biz_data");
        let biz_data_str;
        if (_bind$9 === undefined) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
        } else {
          const _Some = _bind$9;
          biz_data_str = _Some;
        }
        if (!(sub_id === expected_sub) || (!_M0FP37xmatrix8hub__mbt15doc__connectors18is__dingtalk__corp(corp_id) || _M0MPB3Map8containsGsbE(seen, row_id))) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
        }
        _M0MPB3Map3setGsbE(seen, row_id, true);
        const _bind$10 = _M0FP37xmatrix8hub__mbt15doc__connectors15dt__event__time(_M0MPB3Map3getGsRPC14json4JsonE(row, "gmt_modified"), now);
        let at;
        if (_bind$10.$tag === 1) {
          const _Ok = _bind$10;
          at = _Ok._0;
        } else {
          const _Err = _bind$10;
          const _e = _Err._0;
          return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(_e);
        }
        const event_time = _M0FP37xmatrix8hub__mbt15doc__connectors15format__iso__ms(at);
        const _bind$11 = _M0FP37xmatrix8hub__mbt15doc__connectors30dt__structured__json__internal(biz_data_str);
        let body;
        if (_bind$11.$tag === 1) {
          const _Ok = _bind$11;
          const _x = _Ok._0;
          if (_x.$tag === 6) {
            const _Object = _x;
            body = _Object._0;
          } else {
            const _bind$12 = [];
            body = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$12, 0, 0), undefined);
          }
        } else {
          const _Err = _bind$11;
          const _e = _Err._0;
          return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(_e);
        }
        const provider_id = `${sub_id}:${row_id}:${_M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(at), 10)}`;
        const biz_id = _M0FP37xmatrix8hub__mbt15doc__connectors24dt__json__to__js__string(_M0MPB3Map3getGsRPC14json4JsonE(row, "biz_id"));
        const biz_type = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(row, "biz_type");
        const sync_action = _M0FP37xmatrix8hub__mbt15doc__connectors24dt__json__to__js__string(_M0MPB3Map3getGsRPC14json4JsonE(body, "syncAction"));
        if (_M0IPC16option6OptionPB2Eq5equalGdE(biz_type, _M0FP37xmatrix8hub__mbt15doc__connectors33parse__dingtalk__sync__http__jsonN6constrS5256) && event_type === "SYNC_HTTP_PUSH_HIGH") {
          let _tmp$3;
          if (!(corp_id === developer_corp_id)) {
            _tmp$3 = true;
          } else {
            let _tmp$4;
            if (!(biz_id === suite_id)) {
              _tmp$4 = true;
            } else {
              const _p$2 = "suite_ticket";
              _tmp$4 = !(sync_action === _p$2);
            }
            _tmp$3 = _tmp$4;
          }
          if (_tmp$3) {
            return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
          }
          const _bind$12 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(body, "suiteTicket");
          let ticket;
          if (_bind$12 === undefined) {
            return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
          } else {
            const _Some = _bind$12;
            const _t = _Some;
            if (_M0FP37xmatrix8hub__mbt15doc__connectors27is__printable__ascii__range(_t, 1, 512)) {
              ticket = _t;
            } else {
              return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
            }
          }
          const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(body);
          while (true) {
            const _bind$13 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
            if (_bind$13 === undefined) {
              break;
            } else {
              const _Some = _bind$13;
              const _x = _Some;
              const _k = _x._0;
              let _tmp$4;
              const _p$2 = "syncAction";
              if (!(_k === _p$2)) {
                const _p$3 = "suiteTicket";
                _tmp$4 = !(_k === _p$3);
              } else {
                _tmp$4 = false;
              }
              if (_tmp$4) {
                return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
              }
              continue;
            }
          }
          const _bind$13 = [];
          const ev = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$13, 0, 0), undefined);
          const _p$2 = "ticket";
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "kind", new _M0DTPC14json4Json6String(_p$2));
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "ticket", new _M0DTPC14json4Json6String(ticket));
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "eventTime", new _M0DTPC14json4Json6String(event_time));
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "providerId", new _M0DTPC14json4Json6String(provider_id));
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(events, new _M0DTPC14json4Json6Object(ev));
          break _L;
        }
        if (_M0IPC16option6OptionPB2Eq5equalGdE(biz_type, _M0FP37xmatrix8hub__mbt15doc__connectors33parse__dingtalk__sync__http__jsonN6constrS5257) && event_type === "SYNC_HTTP_PUSH_HIGH") {
          if (sync_action === "org_micro_app_stop" || (sync_action === "org_micro_app_restore" || sync_action === "org_micro_app_remove")) {
            const _bind$12 = _M0FP37xmatrix8hub__mbt15doc__connectors30dt__parse__safe__pos__int__str(biz_id);
            let app_id;
            if (_bind$12 === undefined) {
              return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
            } else {
              const _Some = _bind$12;
              app_id = _Some;
            }
            const _bind$13 = _M0FP37xmatrix8hub__mbt15doc__connectors24dt__safe__pos__int__json(_M0MPB3Map3getGsRPC14json4JsonE(body, "agentId"));
            if (_bind$13 === undefined) {
              return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
            }
            const _bind$14 = [];
            const ev = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$14, 0, 0), undefined);
            const _p$2 = "retirement";
            _M0MPB3Map3setGsRPC14json4JsonE(ev, "kind", new _M0DTPC14json4Json6String(_p$2));
            _M0MPB3Map3setGsRPC14json4JsonE(ev, "corpId", new _M0DTPC14json4Json6String(corp_id));
            const _p$3 = $f64_convert_i64(BigInt.asIntN(64, app_id));
            const _p$4 = undefined;
            _M0MPB3Map3setGsRPC14json4JsonE(ev, "appId", new _M0DTPC14json4Json6Number(_p$3, _p$4));
            _M0MPB3Map3setGsRPC14json4JsonE(ev, "eventTime", new _M0DTPC14json4Json6String(event_time));
            _M0MPB3Map3setGsRPC14json4JsonE(ev, "providerId", new _M0DTPC14json4Json6String(provider_id));
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(events, new _M0DTPC14json4Json6Object(ev));
            break _L;
          }
          const _p$2 = "org_micro_app_scope_update";
          if (!(sync_action === _p$2)) {
            return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
          }
          const _bind$12 = _M0FP37xmatrix8hub__mbt15doc__connectors30dt__parse__safe__pos__int__str(biz_id);
          let app_id;
          if (_bind$12 === undefined) {
            return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
          } else {
            const _Some = _bind$12;
            app_id = _Some;
          }
          const _bind$13 = _M0FP37xmatrix8hub__mbt15doc__connectors24dt__safe__pos__int__json(_M0MPB3Map3getGsRPC14json4JsonE(body, "agentId"));
          let agent_id;
          if (_bind$13 === undefined) {
            return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
          } else {
            const _Some = _bind$13;
            agent_id = _Some;
          }
          const _bind$14 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(body, "eventId");
          if (_bind$14 === undefined) {
            return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
          } else {
            const _Some = _bind$14;
            const _s = _Some;
            if (!_M0FP37xmatrix8hub__mbt15doc__connectors27is__printable__ascii__range(_s, 1, 256)) {
              return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
            }
          }
          const _bind$15 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(body, "syncSeq");
          if (_bind$15 === undefined) {
            return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
          } else {
            const _Some = _bind$15;
            const _s = _Some;
            if (!_M0FP37xmatrix8hub__mbt15doc__connectors27is__printable__ascii__range(_s, 1, 256)) {
              return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
            }
          }
          const _bind$16 = _M0FP37xmatrix8hub__mbt15doc__connectors22dt__parse__identifiers(_M0MPB3Map3getGsRPC14json4JsonE(body, "userVisibleScopes"), false);
          let users;
          if (_bind$16.$tag === 1) {
            const _Ok = _bind$16;
            users = _Ok._0;
          } else {
            const _Err = _bind$16;
            const _e = _Err._0;
            return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(_e);
          }
          const _bind$17 = _M0FP37xmatrix8hub__mbt15doc__connectors22dt__parse__identifiers(_M0MPB3Map3getGsRPC14json4JsonE(body, "deptVisibleScopes"), true);
          let depts;
          if (_bind$17.$tag === 1) {
            const _Ok = _bind$17;
            depts = _Ok._0;
          } else {
            const _Err = _bind$17;
            const _e = _Err._0;
            return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(_e);
          }
          const _bind$18 = [];
          const scope = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$18, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(scope, "corpId", new _M0DTPC14json4Json6String(corp_id));
          const _p$3 = $f64_convert_i64(BigInt.asIntN(64, app_id));
          const _p$4 = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(scope, "appId", new _M0DTPC14json4Json6Number(_p$3, _p$4));
          const _p$5 = $f64_convert_i64(BigInt.asIntN(64, agent_id));
          const _p$6 = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(scope, "agentId", new _M0DTPC14json4Json6Number(_p$5, _p$6));
          _M0MPB3Map3setGsRPC14json4JsonE(scope, "users", new _M0DTPC14json4Json5Array(users));
          _M0MPB3Map3setGsRPC14json4JsonE(scope, "departments", new _M0DTPC14json4Json5Array(depts));
          const _bind$19 = [];
          const ev = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$19, 0, 0), undefined);
          const _p$7 = "visibility";
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "kind", new _M0DTPC14json4Json6String(_p$7));
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "eventTime", new _M0DTPC14json4Json6String(event_time));
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "providerId", new _M0DTPC14json4Json6String(provider_id));
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "scope", new _M0DTPC14json4Json6Object(scope));
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(events, new _M0DTPC14json4Json6Object(ev));
          break _L;
        }
        if (_M0IPC16option6OptionPB2Eq5equalGdE(biz_type, _M0FP37xmatrix8hub__mbt15doc__connectors33parse__dingtalk__sync__http__jsonN6constrS5258) && event_type === "SYNC_HTTP_PUSH_HIGH") {
          let _tmp$3;
          if (!(biz_id === suite_id)) {
            _tmp$3 = true;
          } else {
            let _tmp$4;
            const _p$2 = "org_suite_auth";
            if (!(sync_action === _p$2)) {
              let _tmp$5;
              const _p$3 = "org_suite_change";
              if (!(sync_action === _p$3)) {
                const _p$4 = "org_suite_relieve";
                _tmp$5 = !(sync_action === _p$4);
              } else {
                _tmp$5 = false;
              }
              _tmp$4 = _tmp$5;
            } else {
              _tmp$4 = false;
            }
            _tmp$3 = _tmp$4;
          }
          if (_tmp$3) {
            return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
          }
          const _bind$12 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(body, "auth_corp_info");
          if (_bind$12 === undefined) {
          } else {
            const _Some = _bind$12;
            const _company = _Some;
            const _bind$13 = _M0MPB3Map3getGsRPC14json4JsonE(_company, "corpid");
            if (_bind$13 === undefined) {
            } else {
              const _Some$2 = _bind$13;
              const _x = _Some$2;
              if (_x.$tag === 4) {
                const _String = _x;
                const _c = _String._0;
                if (!(_c === corp_id)) {
                  return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
                }
              } else {
                return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
              }
            }
          }
          const _bind$13 = [];
          const ev = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$13, 0, 0), undefined);
          const _p$2 = "retirement";
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "kind", new _M0DTPC14json4Json6String(_p$2));
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "corpId", new _M0DTPC14json4Json6String(corp_id));
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "eventTime", new _M0DTPC14json4Json6String(event_time));
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "providerId", new _M0DTPC14json4Json6String(provider_id));
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(events, new _M0DTPC14json4Json6Object(ev));
          break _L;
        }
        if (_M0IPC16option6OptionPB2Eq5equalGdE(biz_type, _M0FP37xmatrix8hub__mbt15doc__connectors33parse__dingtalk__sync__http__jsonN6constrS5259) && event_type === "SYNC_HTTP_PUSH_MEDIUM") {
          let _tmp$3;
          if (!_M0FP37xmatrix8hub__mbt15doc__connectors20is__dingtalk__member(biz_id)) {
            _tmp$3 = true;
          } else {
            let _tmp$4;
            if (_M0FP37xmatrix8hub__mbt15doc__connectors12ascii__lower(biz_id) === "@all") {
              _tmp$4 = true;
            } else {
              let _tmp$5;
              const _p$2 = "user_add_org";
              if (!(sync_action === _p$2)) {
                let _tmp$6;
                const _p$3 = "user_modify_org";
                if (!(sync_action === _p$3)) {
                  let _tmp$7;
                  const _p$4 = "user_dept_change";
                  if (!(sync_action === _p$4)) {
                    let _tmp$8;
                    const _p$5 = "user_role_change";
                    if (!(sync_action === _p$5)) {
                      let _tmp$9;
                      const _p$6 = "user_active_org";
                      if (!(sync_action === _p$6)) {
                        const _p$7 = "user_leave_org";
                        _tmp$9 = !(sync_action === _p$7);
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
            }
            _tmp$3 = _tmp$4;
          }
          if (_tmp$3) {
            return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(1);
          }
          const _bind$12 = [];
          const ev = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$12, 0, 0), undefined);
          const _p$2 = "retirement";
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "kind", new _M0DTPC14json4Json6String(_p$2));
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "corpId", new _M0DTPC14json4Json6String(corp_id));
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "eventTime", new _M0DTPC14json4Json6String(event_time));
          _M0MPB3Map3setGsRPC14json4JsonE(ev, "providerId", new _M0DTPC14json4Json6String(provider_id));
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(events, new _M0DTPC14json4Json6Object(ev));
          break _L;
        }
        return _M0FP37xmatrix8hub__mbt15doc__connectors13dt__err__json(2);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "ok", _M0DTPC14json4Json4True__);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "events", new _M0DTPC14json4Json5Array(events));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors29hist__normalize__author__kind(kind) {
  if (kind === undefined) {
    return "user";
  } else {
    const _Some = kind;
    const _x = _Some;
    if (_x === "agent") {
      return "agent";
    } else {
      return "user";
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors25hist__message__author__of(msg) {
  const from_opt = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(msg, "from");
  let kind;
  if (from_opt === undefined) {
    kind = "user";
  } else {
    const _Some = from_opt;
    const _f = _Some;
    kind = _M0FP37xmatrix8hub__mbt15doc__connectors29hist__normalize__author__kind(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_f, "kind"));
  }
  let raw_id;
  if (from_opt === undefined) {
    raw_id = "unknown";
  } else {
    const _Some = from_opt;
    const _f = _Some;
    const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_f, "instanceId");
    if (_bind === undefined) {
      raw_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_f, "id"), "unknown");
    } else {
      const _Some$2 = _bind;
      const _s = _Some$2;
      raw_id = _s.length > 0 ? _s : _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_f, "id"), "unknown");
    }
  }
  const trimmed_id = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(raw_id.length > 0 ? raw_id : "unknown");
  const id = trimmed_id.length > 0 ? trimmed_id : "unknown";
  let raw_name;
  if (from_opt === undefined) {
    raw_name = "";
  } else {
    const _Some = from_opt;
    const _f = _Some;
    raw_name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_f, "name"), "");
  }
  const trimmed_label = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(raw_name.length > 0 ? raw_name : id);
  const label = trimmed_label.length > 0 ? trimmed_label : id;
  return new _M0TP37xmatrix8hub__mbt15doc__connectors10HistAuthor(kind, id, label);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors25hist__block__rev__authors(rev, fallback) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(rev, "authors");
  let arr;
  if (_bind === undefined) {
    return new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors10HistAuthorE([fallback], 1);
  } else {
    const _Some = _bind;
    const _a = _Some;
    if (_a.len === 0) {
      return new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors10HistAuthorE([fallback], 1);
    } else {
      arr = _a;
    }
  }
  const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors10HistAuthorE([], 0);
  const _bind$2 = arr.len;
  const _bind$3 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _am = _Object._0;
        const kind = _M0FP37xmatrix8hub__mbt15doc__connectors29hist__normalize__author__kind(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_am, "kind"));
        const raw_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_am, "id"), "");
        const id = raw_id.length > 0 ? raw_id : fallback.id;
        const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_am, "label");
        let raw_label;
        if (_bind$4 === undefined) {
          raw_label = raw_id;
        } else {
          const _Some = _bind$4;
          const _s = _Some;
          raw_label = _s.length > 0 ? _s : raw_id;
        }
        const trimmed = _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(raw_label.length > 0 ? raw_label : fallback.label);
        const label = trimmed.length > 0 ? trimmed : fallback.label;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, new _M0TP37xmatrix8hub__mbt15doc__connectors10HistAuthor(kind, id, label));
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out.len === 0 ? new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors10HistAuthorE([fallback], 1) : out;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors25hist__map__revision__kind(kind) {
  return kind === "restore" ? "restore" : kind === "purge" || (kind === "recall" || kind === "delete") ? "purge" : "edit";
}
function _M0FP37xmatrix8hub__mbt15doc__connectors21hist__parse__time__ms(iso, fallback) {
  if (iso === undefined) {
    return fallback;
  } else {
    const _Some = iso;
    const _s = _Some;
    if (_s.length === 0) {
      return fallback;
    } else {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors24parse__iso__datetime__ms(_s);
      if (_bind.$tag === 1) {
        const _Some$2 = _bind;
        return _Some$2._0;
      } else {
        return fallback;
      }
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors27hist__join__ordered__bodies(ordered_ids, state) {
  const parts = new _M0TPB5ArrayGsE([], 0);
  const _bind = ordered_ids.len;
  const _bind$2 = ordered_ids.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const id = _bind$2[_];
      const _bind$3 = _M0MPB3Map3getGssE(state, id);
      if (_bind$3 === undefined) {
      } else {
        const _Some = _bind$3;
        const _body = _Some;
        if (_M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(_body).length > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(parts, _body);
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt15doc__connectors13join__strings(parts, "\n\n");
}
function _M0FP37xmatrix8hub__mbt15doc__connectors22hist__author__to__json(a) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = a.kind;
  _M0MPB3Map3setGsRPC14json4JsonE(m, "kind", new _M0DTPC14json4Json6String(_p));
  const _p$2 = a.id;
  _M0MPB3Map3setGsRPC14json4JsonE(m, "id", new _M0DTPC14json4Json6String(_p$2));
  const _p$3 = a.label;
  _M0MPB3Map3setGsRPC14json4JsonE(m, "label", new _M0DTPC14json4Json6String(_p$3));
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors39build__channel__document__history__json(visible_messages_json, block_revisions_json) {
  let visible;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(visible_messages_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          visible = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    visible = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  if (visible.len === 0) {
    return "{\"headRevision\":0,\"revisions\":[],\"snapshots\":[]}";
  }
  let block_revs_map;
  _L$2: {
    _L$3: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(block_revisions_json);
      if (_bind === undefined) {
        break _L$3;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          block_revs_map = _Object._0;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    const _bind = [];
    block_revs_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  }
  const ordered_ids = new _M0TPB5ArrayGsE([], 0);
  const mutations = new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors12HistMutationE([], 0);
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < visible.len) {
      _L$3: {
        if (idx < 0 || idx >= visible.len) {
          $panic();
        }
        const _bind = visible.buf[idx];
        let msg;
        if (_bind.$tag === 6) {
          const _Object = _bind;
          msg = _Object._0;
        } else {
          break _L$3;
        }
        const message_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(msg, "messageId"), "");
        const msg_body = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(msg, "body"), "");
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(ordered_ids, message_id);
        const fallback_author = _M0FP37xmatrix8hub__mbt15doc__connectors25hist__message__author__of(msg);
        const sent_at = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(msg, "sentAt"), "");
        const created_iso = sent_at.length > 0 ? sent_at : "1970-01-01T00:00:00.000Z";
        const created_ms = _M0FP37xmatrix8hub__mbt15doc__connectors21hist__parse__time__ms(created_iso, idx + 0);
        const block_revs = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
        const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(block_revs_map, message_id);
        if (_bind$2 === undefined) {
        } else {
          const _Some = _bind$2;
          const _arr = _Some;
          const _bind$3 = _arr.len;
          const _bind$4 = _arr.buf;
          let _tmp$2 = 0;
          while (true) {
            const _ = _tmp$2;
            if (_ < _bind$3) {
              const item = _bind$4[_];
              if (item.$tag === 6) {
                const _Object = item;
                const _rm = _Object._0;
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(block_revs, _rm);
              }
              _tmp$2 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        if (block_revs.len > 0) {
          _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(block_revs, (a, b) => {
            const ra = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(a, "revision"), 0);
            const rb = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(b, "revision"), 0);
            return ra < rb ? -1 : ra > rb ? 1 : 0;
          });
          const _bind$3 = block_revs.len;
          const _bind$4 = block_revs.buf;
          let _tmp$2 = 0;
          while (true) {
            const _ = _tmp$2;
            if (_ < _bind$3) {
              const rev = _bind$4[_];
              _L$4: {
                const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(rev, "body");
                let rev_body;
                if (_bind$5 === undefined) {
                  break _L$4;
                } else {
                  const _Some = _bind$5;
                  rev_body = _Some;
                }
                const rev_num = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(rev, "revision"), 0));
                const updated_at = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(rev, "updatedAt"), "");
                const rev_created = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(rev, "createdAt"), "");
                const ts = updated_at.length > 0 ? updated_at : rev_created.length > 0 ? rev_created : created_iso;
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(mutations, new _M0TP37xmatrix8hub__mbt15doc__connectors12HistMutation(message_id, _M0FP37xmatrix8hub__mbt15doc__connectors21hist__parse__time__ms(ts, created_ms + (rev_num + 0)), ts, _M0FP37xmatrix8hub__mbt15doc__connectors25hist__map__revision__kind(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(rev, "kind"), "")), _M0FP37xmatrix8hub__mbt15doc__connectors25hist__block__rev__authors(rev, fallback_author), rev_body, (Math.imul(idx, 1000) | 0) + rev_num | 0));
                break _L$4;
              }
              _tmp$2 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const _bind$5 = block_revs.len - 1 | 0;
          if (_bind$5 < 0 || _bind$5 >= block_revs.len) {
            $panic();
          }
          const last_rev = block_revs.buf[_bind$5];
          const last_recorded_body = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(last_rev, "body");
          if (_M0IP016_24default__implPB2Eq10not__equalGOsE(last_recorded_body, msg_body)) {
            const edited_at = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(msg, "editedAt"), "");
            const ts = edited_at.length > 0 ? edited_at : created_iso;
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(mutations, new _M0TP37xmatrix8hub__mbt15doc__connectors12HistMutation(message_id, _M0FP37xmatrix8hub__mbt15doc__connectors21hist__parse__time__ms(ts, created_ms + 999), ts, "edit", new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors10HistAuthorE([fallback_author], 1), msg_body, (Math.imul(idx, 1000) | 0) + 999 | 0));
          }
        } else {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(mutations, new _M0TP37xmatrix8hub__mbt15doc__connectors12HistMutation(message_id, created_ms, created_iso, "edit", new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors10HistAuthorE([fallback_author], 1), msg_body, Math.imul(idx, 1000) | 0));
        }
        break _L$3;
      }
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(mutations, (a, b) => a.at_ms < b.at_ms ? -1 : a.at_ms > b.at_ms ? 1 : a.order_hint < b.order_hint ? -1 : a.order_hint > b.order_hint ? 1 : 0);
  const _bind = [];
  const running = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  let start_idx = 0;
  if (mutations.len > 100) {
    start_idx = mutations.len - 100 | 0;
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < start_idx) {
        if (i < 0 || i >= mutations.len) {
          $panic();
        }
        const m = mutations.buf[i];
        _M0MPB3Map3setGssE(running, m.block_id, m.body);
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const snapshots = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const revisions_asc = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$2 = start_idx;
  while (true) {
    const i = _tmp$2;
    if (i < mutations.len) {
      if (i < 0 || i >= mutations.len) {
        $panic();
      }
      const m = mutations.buf[i];
      _M0MPB3Map3setGssE(running, m.block_id, m.body);
      const rev_number = revisions_asc.len + 1 | 0;
      const body = _M0FP37xmatrix8hub__mbt15doc__connectors27hist__join__ordered__bodies(ordered_ids, running);
      const _bind$2 = [];
      const snap = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(snap, "body", new _M0DTPC14json4Json6String(body));
      const _p = m.created_at;
      _M0MPB3Map3setGsRPC14json4JsonE(snap, "createdAt", new _M0DTPC14json4Json6String(_p));
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(snapshots, new _M0DTPC14json4Json6Object(snap));
      const authors_json = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _bind$3 = m.authors;
      const _bind$4 = _bind$3.len;
      const _bind$5 = _bind$3.buf;
      let _tmp$3 = 0;
      while (true) {
        const _ = _tmp$3;
        if (_ < _bind$4) {
          const a = _bind$5[_];
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(authors_json, _M0FP37xmatrix8hub__mbt15doc__connectors22hist__author__to__json(a));
          _tmp$3 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind$6 = [];
      const rev_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
      const _p$2 = rev_number + 0;
      const _p$3 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(rev_obj, "revision", new _M0DTPC14json4Json6Number(_p$2, _p$3));
      const _p$4 = m.kind;
      _M0MPB3Map3setGsRPC14json4JsonE(rev_obj, "kind", new _M0DTPC14json4Json6String(_p$4));
      let _tmp$4;
      if (rev_number > 1) {
        const _p$5 = (rev_number - 1 | 0) + 0;
        const _p$6 = undefined;
        _tmp$4 = new _M0DTPC14json4Json6Number(_p$5, _p$6);
      } else {
        _tmp$4 = _M0DTPC14json4Json4Null__;
      }
      _M0MPB3Map3setGsRPC14json4JsonE(rev_obj, "basedOnRevision", _tmp$4);
      _M0MPB3Map3setGsRPC14json4JsonE(rev_obj, "authors", new _M0DTPC14json4Json5Array(authors_json));
      const _p$5 = m.created_at;
      _M0MPB3Map3setGsRPC14json4JsonE(rev_obj, "createdAt", new _M0DTPC14json4Json6String(_p$5));
      const _p$6 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      _M0MPB3Map3setGsRPC14json4JsonE(rev_obj, "conversationIds", new _M0DTPC14json4Json5Array(_p$6));
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(revisions_asc, new _M0DTPC14json4Json6Object(rev_obj));
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const revisions_desc = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let r = revisions_asc.len - 1 | 0;
  while (true) {
    if (r >= 0) {
      const _bind$2 = r;
      if (_bind$2 < 0 || _bind$2 >= revisions_asc.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(revisions_desc, revisions_asc.buf[_bind$2]);
      r = r - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _p = revisions_asc.len + 0;
  const _p$2 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "headRevision", new _M0DTPC14json4Json6Number(_p, _p$2));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "revisions", new _M0DTPC14json4Json5Array(revisions_desc));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "snapshots", new _M0DTPC14json4Json5Array(snapshots));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors23is__fence__open__marker(line) {
  const len = line.length;
  let i = 0;
  let ws = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      let _tmp$2;
      if (ws < 3) {
        let _tmp$3;
        const _p = i;
        if ((_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob()) === 32) {
          _tmp$3 = true;
        } else {
          const _p$2 = i;
          _tmp$3 = (_p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob()) === 9;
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
      i = i + 1 | 0;
      ws = ws + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (i >= len) {
    return undefined;
  }
  const _p = i;
  const ch = _p >>> 0 < line.length ? line.charCodeAt(_p) : $oob();
  if (ch !== 96 && ch !== 126) {
    return undefined;
  }
  const start = i;
  while (true) {
    let _tmp;
    if (i < len) {
      const _p$2 = i;
      _tmp = (_p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob()) === ch;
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
  const count = i - start | 0;
  return count >= 3 ? { _0: ch, _1: count } : undefined;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors25contains__page__colon__ci(s) {
  const len = s.length;
  let i = 0;
  while (true) {
    if ((i + 5 | 0) <= len) {
      const _p = i;
      const c0 = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      let _tmp;
      if (c0 === 112 || c0 === 80) {
        let _tmp$2;
        let _tmp$3;
        const _p$2 = i + 1 | 0;
        if ((_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 97) {
          _tmp$3 = true;
        } else {
          const _p$3 = i + 1 | 0;
          _tmp$3 = (_p$3 >>> 0 < s.length ? s.charCodeAt(_p$3) : $oob()) === 65;
        }
        if (_tmp$3) {
          let _tmp$4;
          let _tmp$5;
          const _p$3 = i + 2 | 0;
          if ((_p$3 >>> 0 < s.length ? s.charCodeAt(_p$3) : $oob()) === 103) {
            _tmp$5 = true;
          } else {
            const _p$4 = i + 2 | 0;
            _tmp$5 = (_p$4 >>> 0 < s.length ? s.charCodeAt(_p$4) : $oob()) === 71;
          }
          if (_tmp$5) {
            let _tmp$6;
            let _tmp$7;
            const _p$4 = i + 3 | 0;
            if ((_p$4 >>> 0 < s.length ? s.charCodeAt(_p$4) : $oob()) === 101) {
              _tmp$7 = true;
            } else {
              const _p$5 = i + 3 | 0;
              _tmp$7 = (_p$5 >>> 0 < s.length ? s.charCodeAt(_p$5) : $oob()) === 69;
            }
            if (_tmp$7) {
              const _p$5 = i + 4 | 0;
              _tmp$6 = (_p$5 >>> 0 < s.length ? s.charCodeAt(_p$5) : $oob()) === 58;
            } else {
              _tmp$6 = false;
            }
            _tmp$4 = _tmp$6;
          } else {
            _tmp$4 = false;
          }
          _tmp$2 = _tmp$4;
        } else {
          _tmp$2 = false;
        }
        _tmp = _tmp$2;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        return true;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors42scan__transclusion__candidate__lines__json(body) {
  if (!_M0FP37xmatrix8hub__mbt15doc__connectors25contains__page__colon__ci(body)) {
    return "[]";
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const len = body.length;
  let fence_char = 0;
  let fence_len = 0;
  let offset = 0;
  while (true) {
    if (offset <= len) {
      const nl = _M0FP37xmatrix8hub__mbt15doc__connectors15index__of__char(body, 10, offset);
      const line_end = nl < 0 ? len : nl;
      const raw_line = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(body, offset, line_end);
      let line;
      let _tmp;
      if (raw_line.length > 0) {
        const _p = raw_line.length - 1 | 0;
        _tmp = (_p >>> 0 < raw_line.length ? raw_line.charCodeAt(_p) : $oob()) === 13;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        line = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(raw_line, 0, raw_line.length - 1 | 0);
      } else {
        line = raw_line;
      }
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors23is__fence__open__marker(line);
      if (_bind === undefined) {
        if (fence_char === 0 && _M0FP37xmatrix8hub__mbt15doc__connectors25contains__page__colon__ci(line)) {
          const _bind$2 = [];
          const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
          const _p = offset + 0;
          const _p$2 = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "offset", new _M0DTPC14json4Json6Number(_p, _p$2));
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "line", new _M0DTPC14json4Json6String(line));
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, new _M0DTPC14json4Json6Object(entry));
        }
      } else {
        const _Some = _bind;
        const _x = _Some;
        const _ch = _x._0;
        const _count = _x._1;
        if (fence_char === 0) {
          fence_char = _ch;
          fence_len = _count;
        } else {
          if (_ch === fence_char && (_count >= fence_len && _M0FP37xmatrix8hub__mbt15doc__connectors8js__trim(line).length === _count)) {
            fence_char = 0;
            fence_len = 0;
          }
        }
      }
      if (nl < 0) {
        break;
      }
      offset = nl + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors40is__collaborative__editable__chunk__json(chunk_sentinel_json, is_read_only_kind) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors26unwrap__sentinel__envelope(chunk_sentinel_json);
  let chunk;
  if (_bind === undefined) {
    return true;
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors6j__obj(_v);
    const _bind$2 = [];
    chunk = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(chunk, "authorKind");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _ak = _Some;
    let _tmp;
    const _p = "user";
    if (!(_ak === _p)) {
      const _p$2 = "agent";
      _tmp = !(_ak === _p$2);
    } else {
      _tmp = false;
    }
    if (_tmp) {
      return false;
    }
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(chunk, "messageKind");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _mk = _Some;
    let _tmp;
    if (is_read_only_kind) {
      _tmp = true;
    } else {
      const _p = "xmatrix.message.text";
      _tmp = !(_mk === _p);
    }
    if (_tmp) {
      return false;
    }
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(chunk, "metadata");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _meta = _Some;
    if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_meta, "provenance"), _M0FP37xmatrix8hub__mbt15doc__connectors40is__collaborative__editable__chunk__jsonN6constrS5576) || _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(_meta, "isEvent"), _M0FP37xmatrix8hub__mbt15doc__connectors40is__collaborative__editable__chunk__jsonN6constrS5577)) {
      return false;
    }
    const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(_meta, "xmatrixQuestionnaire");
    if (_bind$5 === undefined) {
    } else {
      const _Some$2 = _bind$5;
      const _x = _Some$2;
      if (_x.$tag === 6) {
        return false;
      }
    }
  }
  return true;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors31locate__unique__text__span__mbt(text, needle, has_before, context_before, has_after, context_after) {
  const nlen = needle.length;
  if (nlen === 0) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors31locate__unique__text__span__mbtN6recordS5597;
  }
  const tlen = text.length;
  const matches = new _M0TPB5ArrayGiE([], 0);
  let search_from = 0;
  const blen = context_before.length;
  const alen = context_after.length;
  while (true) {
    if (search_from <= (tlen - nlen | 0)) {
      const idx = _M0FP37xmatrix8hub__mbt15doc__connectors14index__of__str(text, needle, search_from);
      if (idx < 0) {
        break;
      }
      let before_ok;
      if (!has_before || blen === 0) {
        before_ok = true;
      } else {
        const bstart = (idx - blen | 0) > 0 ? idx - blen | 0 : 0;
        before_ok = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(text, bstart, idx) === context_before;
      }
      const end_idx = idx + nlen | 0;
      const after_ok = !has_after || alen === 0 ? true : _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(text, end_idx, end_idx + alen | 0) === context_after;
      if (before_ok && after_ok) {
        _M0MPC15array5Array4pushGiE(matches, idx);
        if (matches.len > 2) {
          break;
        }
      }
      search_from = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (matches.len === 0) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors31locate__unique__text__span__mbtN6recordS5598;
  }
  if (matches.len > 1) {
    return new _M0TP37xmatrix8hub__mbt15doc__connectors20UniqueTextSpanResult(false, "ambiguous_match", 0, 0, matches.len);
  }
  if (0 >= matches.len) {
    $panic();
  }
  const s = matches.buf[0];
  return new _M0TP37xmatrix8hub__mbt15doc__connectors20UniqueTextSpanResult(true, "", s, s + nlen | 0, 1);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors33prepare__window__token__alignment(chunk_ids, chunk_starts, chunk_ends, total_chars, has_first_block, first_block_id, has_last_block, last_block_id) {
  const n = chunk_ids.length;
  if (!has_first_block && !has_last_block) {
    return new _M0TP37xmatrix8hub__mbt15doc__connectors24WindowTokenAlignmentPrep(true, n === 0, 0, -1, 0, total_chars, n === 0, n === 0);
  }
  let first_idx = -1;
  if (has_first_block && first_block_id.length > 0) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < n) {
        if ((i >>> 0 < chunk_ids.length ? chunk_ids[i] : $oob()) === first_block_id) {
          first_idx = i;
          break;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  let last_idx = -1;
  if (has_last_block && last_block_id.length > 0) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < n) {
        if ((i >>> 0 < chunk_ids.length ? chunk_ids[i] : $oob()) === last_block_id) {
          last_idx = i;
          break;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const valid_subslice = first_idx >= 0 && last_idx >= first_idx;
  let subslice_chars;
  if (valid_subslice) {
    const _tmp = last_idx;
    const _tmp$2 = _tmp >>> 0 < chunk_ends.length ? chunk_ends[_tmp] : $oob();
    const _tmp$3 = first_idx;
    subslice_chars = _tmp$2 - (_tmp$3 >>> 0 < chunk_starts.length ? chunk_starts[_tmp$3] : $oob()) | 0;
  } else {
    subslice_chars = -1;
  }
  const _tmp = first_idx;
  const _tmp$2 = last_idx;
  let _tmp$3;
  if (valid_subslice) {
    const _tmp$4 = first_idx;
    _tmp$3 = _tmp$4 >>> 0 < chunk_starts.length ? chunk_starts[_tmp$4] : $oob();
  } else {
    _tmp$3 = 0;
  }
  const _tmp$4 = _tmp$3;
  const _tmp$5 = valid_subslice ? subslice_chars : total_chars;
  let _tmp$6;
  if (valid_subslice) {
    const _tmp$7 = first_idx;
    _tmp$6 = (_tmp$7 >>> 0 < chunk_ids.length ? chunk_ids[_tmp$7] : $oob()) === first_block_id;
  } else {
    _tmp$6 = false;
  }
  const _tmp$7 = _tmp$6;
  let _tmp$8;
  if (valid_subslice) {
    const _tmp$9 = last_idx;
    _tmp$8 = (_tmp$9 >>> 0 < chunk_ids.length ? chunk_ids[_tmp$9] : $oob()) === last_block_id;
  } else {
    _tmp$8 = false;
  }
  return new _M0TP37xmatrix8hub__mbt15doc__connectors24WindowTokenAlignmentPrep(false, valid_subslice, _tmp, _tmp$2, _tmp$4, _tmp$5, _tmp$7, _tmp$8);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors31find__chunk__indices__for__span(chunk_starts, chunk_ends, start_doc, end_doc) {
  const n = chunk_starts.length;
  if (n === 0) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors31find__chunk__indices__for__spanN6recordS5635;
  }
  let start_idx = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if ((i >>> 0 < chunk_starts.length ? chunk_starts[i] : $oob()) <= start_doc) {
        start_idx = i;
      } else {
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let end_idx = n - 1 | 0;
  let _tmp$2 = start_idx;
  while (true) {
    const j = _tmp$2;
    if (j < n) {
      if (end_doc <= (j >>> 0 < chunk_ends.length ? chunk_ends[j] : $oob())) {
        end_idx = j;
        break;
      }
      _tmp$2 = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8hub__mbt15doc__connectors16ChunkSpanIndices(start_idx, end_idx);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors29is__valid__stored__attachment(rec) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(rec, "id");
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(rec, "objectKey");
  const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(rec, "contentHash");
  const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(rec, "size");
  const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(rec, "mimeType");
  const _bind$6 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(rec, "name");
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _id = _Some;
    if (_bind$2 === undefined) {
      return false;
    } else {
      const _Some$2 = _bind$2;
      const _ok = _Some$2;
      if (_bind$3 === undefined) {
        return false;
      } else {
        const _Some$3 = _bind$3;
        const _ch = _Some$3;
        if (_bind$4.$tag === 1) {
          const _Some$4 = _bind$4;
          const _sz = _Some$4._0;
          if (_bind$5 === undefined) {
            return false;
          } else {
            const _Some$5 = _bind$5;
            const _mt = _Some$5;
            if (_bind$6 === undefined) {
              return false;
            } else {
              const _Some$6 = _bind$6;
              const _nm = _Some$6;
              return _id.length > 0 && (_ok.length > 0 && (_ch.length > 0 && (_M0FP37xmatrix8hub__mbt15doc__connectors18is__finite__double(_sz) && (_mt.length > 0 && _nm.length > 0))));
            }
          }
        } else {
          return false;
        }
      }
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors17compare__msg__pos(pos_a, id_a, pos_b, id_b) {
  const c = _M0FP37xmatrix8hub__mbt15doc__connectors16compare__strings(pos_a, pos_b);
  return c !== 0 ? c : _M0FP37xmatrix8hub__mbt15doc__connectors16compare__strings(id_a, id_b);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors40project__channel__document__window__json(channel_id, prepared_messages_json, has_older, has_history_head, history_head_seq, has_content_rev, content_rev) {
  let messages;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(prepared_messages_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          messages = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    messages = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  const chunks = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const blocks = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const parts = new _M0TPB5ArrayGsE([], 0);
  let cursor = 0;
  let has_earliest_seq = false;
  let earliest_seq = 0;
  let earliest_pos = undefined;
  let latest_pos = undefined;
  let recalled_carrier = undefined;
  let first_chunk_id = undefined;
  let last_chunk_id = undefined;
  const _bind = messages.len;
  const _bind$2 = messages.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      _L$2: {
        let msg;
        if (item.$tag === 6) {
          const _Object = item;
          msg = _Object._0;
        } else {
          break _L$2;
        }
        const message_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(msg, "messageId"), "");
        const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(msg, "sequence");
        if (_bind$3.$tag === 1) {
          const _Some = _bind$3;
          const _seq = _Some._0;
          if (_M0FP37xmatrix8hub__mbt15doc__connectors18is__finite__double(_seq) && _seq > 0) {
            if (!has_earliest_seq || _seq < earliest_seq) {
              has_earliest_seq = true;
              earliest_seq = _seq;
            }
          }
        }
        const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(msg, "effectivePosition");
        if (_bind$4 === undefined) {
        } else {
          const _Some = _bind$4;
          const _pos = _Some;
          if (message_id.length > 0) {
            const _bind$5 = earliest_pos;
            if (_bind$5 === undefined) {
              earliest_pos = { _0: _pos, _1: message_id };
            } else {
              const _Some$2 = _bind$5;
              const _x = _Some$2;
              const _ep = _x._0;
              const _eid = _x._1;
              if (_M0FP37xmatrix8hub__mbt15doc__connectors17compare__msg__pos(_pos, message_id, _ep, _eid) < 0) {
                earliest_pos = { _0: _pos, _1: message_id };
              }
            }
            const _bind$6 = latest_pos;
            if (_bind$6 === undefined) {
              latest_pos = { _0: _pos, _1: message_id };
            } else {
              const _Some$2 = _bind$6;
              const _x = _Some$2;
              const _lp = _x._0;
              const _lid = _x._1;
              if (_M0FP37xmatrix8hub__mbt15doc__connectors17compare__msg__pos(_pos, message_id, _lp, _lid) > 0) {
                latest_pos = { _0: _pos, _1: message_id };
              }
            }
          }
        }
        const recalled = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(msg, "isRecalled"), false);
        const deleted = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(msg, "isDeleted"), false);
        const editable = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(msg, "editable"), true);
        if (recalled && (!deleted && (message_id.length > 0 && editable))) {
          recalled_carrier = message_id;
        }
        if (_M0IP016_24default__implPB2Eq10not__equalGObE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(msg, "visible"), _M0FP37xmatrix8hub__mbt15doc__connectors40project__channel__document__window__jsonN6constrS5671)) {
          break _L$2;
        }
        if (chunks.len > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(parts, "\n\n");
          cursor = cursor + 2 | 0;
        }
        const body = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(msg, "body"), "");
        const start = cursor;
        const end = start + body.length | 0;
        const raw_atts = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(msg, "attachments"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const norm_atts = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const proj_atts = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const media_refs = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(msg, "attachmentMediaRefs"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        let _tmp$2 = 0;
        while (true) {
          const ai = _tmp$2;
          if (ai < raw_atts.len) {
            if (ai < 0 || ai >= raw_atts.len) {
              $panic();
            }
            const _bind$5 = raw_atts.buf[ai];
            if (_bind$5.$tag === 6) {
              const _Object = _bind$5;
              const _am = _Object._0;
              if (_M0FP37xmatrix8hub__mbt15doc__connectors29is__valid__stored__attachment(_am)) {
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(norm_atts, new _M0DTPC14json4Json6Object(_am));
                const slot = norm_atts.len;
                const _bind$6 = [];
                const pa = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
                const _p = _M0MPB3Map3getGsRPC14json4JsonE(_am, "id");
                let _tmp$3;
                if (_p === undefined) {
                  _tmp$3 = $panic();
                } else {
                  const _p$2 = _p;
                  _tmp$3 = _p$2;
                }
                _M0MPB3Map3setGsRPC14json4JsonE(pa, "id", _tmp$3);
                const _p$2 = slot + 0;
                const _p$3 = undefined;
                _M0MPB3Map3setGsRPC14json4JsonE(pa, "slot", new _M0DTPC14json4Json6Number(_p$2, _p$3));
                const _p$4 = _M0MPB3Map3getGsRPC14json4JsonE(_am, "contentHash");
                let _tmp$4;
                if (_p$4 === undefined) {
                  _tmp$4 = $panic();
                } else {
                  const _p$5 = _p$4;
                  _tmp$4 = _p$5;
                }
                _M0MPB3Map3setGsRPC14json4JsonE(pa, "contentHash", _tmp$4);
                const _p$5 = _M0MPB3Map3getGsRPC14json4JsonE(_am, "mimeType");
                let _tmp$5;
                if (_p$5 === undefined) {
                  _tmp$5 = $panic();
                } else {
                  const _p$6 = _p$5;
                  _tmp$5 = _p$6;
                }
                _M0MPB3Map3setGsRPC14json4JsonE(pa, "mimeType", _tmp$5);
                const _p$6 = _M0MPB3Map3getGsRPC14json4JsonE(_am, "name");
                let _tmp$6;
                if (_p$6 === undefined) {
                  _tmp$6 = $panic();
                } else {
                  const _p$7 = _p$6;
                  _tmp$6 = _p$7;
                }
                _M0MPB3Map3setGsRPC14json4JsonE(pa, "name", _tmp$6);
                const _p$7 = _M0MPB3Map3getGsRPC14json4JsonE(_am, "size");
                let _tmp$7;
                if (_p$7 === undefined) {
                  _tmp$7 = $panic();
                } else {
                  const _p$8 = _p$7;
                  _tmp$7 = _p$8;
                }
                _M0MPB3Map3setGsRPC14json4JsonE(pa, "size", _tmp$7);
                if (ai < media_refs.len) {
                  if (ai < 0 || ai >= media_refs.len) {
                    $panic();
                  }
                  const _bind$7 = media_refs.buf[ai];
                  if (_bind$7.$tag === 4) {
                    const _String = _bind$7;
                    const _mr = _String._0;
                    if (_mr.length > 0) {
                      _M0MPB3Map3setGsRPC14json4JsonE(pa, "mediaRef", new _M0DTPC14json4Json6String(_mr));
                    }
                  }
                }
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(proj_atts, new _M0DTPC14json4Json6Object(pa));
              }
            }
            _tmp$2 = ai + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const has_attachments = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(msg, "hasAttachments"), _M0FP37xmatrix8hub__mbt15doc__connectors40project__channel__document__window__jsonN6constrS5672) || raw_atts.len > 0;
        const transclusions = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(msg, "transclusions"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(msg, "entityVersion");
        let entity_version;
        if (_bind$5.$tag === 1) {
          const _Some = _bind$5;
          const _ev = _Some._0;
          entity_version = _M0FP37xmatrix8hub__mbt15doc__connectors21is__safe__int__double(_ev) && _ev > 0 ? new _M0DTPC16option6OptionGdE4Some(_ev) : _M0DTPC16option6OptionGdE4None__;
        } else {
          entity_version = _M0DTPC16option6OptionGdE4None__;
        }
        const _bind$6 = [];
        const chunk_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(chunk_obj, "chunkId", new _M0DTPC14json4Json6String(message_id));
        const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(msg, "sequence");
        if (_bind$7.$tag === 1) {
          const _Some = _bind$7;
          const _seq = _Some._0;
          const _p = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(chunk_obj, "sequence", new _M0DTPC14json4Json6Number(_seq, _p));
        }
        if (entity_version.$tag === 1) {
          const _Some = entity_version;
          const _ev = _Some._0;
          const _p = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(chunk_obj, "entityVersion", new _M0DTPC14json4Json6Number(_ev, _p));
        }
        const _p = start + 0;
        const _p$2 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(chunk_obj, "start", new _M0DTPC14json4Json6Number(_p, _p$2));
        const _p$3 = end + 0;
        const _p$4 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(chunk_obj, "end", new _M0DTPC14json4Json6Number(_p$3, _p$4));
        _M0MPB3Map3setGsRPC14json4JsonE(chunk_obj, "body", new _M0DTPC14json4Json6String(body));
        _M0MPB3Map3setGsRPC14json4JsonE(chunk_obj, "editable", editable ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
        const _bind$8 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(msg, "annotations");
        if (_bind$8 === undefined) {
        } else {
          const _Some = _bind$8;
          const _anns = _Some;
          if (_anns.len > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(chunk_obj, "annotations", new _M0DTPC14json4Json5Array(_anns));
          }
        }
        if (norm_atts.len > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(chunk_obj, "attachments", new _M0DTPC14json4Json5Array(norm_atts));
        }
        if (has_attachments) {
          _M0MPB3Map3setGsRPC14json4JsonE(chunk_obj, "hasAttachments", _M0DTPC14json4Json4True__);
        }
        if (transclusions.len > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(chunk_obj, "transclusions", new _M0DTPC14json4Json5Array(transclusions));
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(chunks, new _M0DTPC14json4Json6Object(chunk_obj));
        const _bind$9 = [];
        const block_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(block_obj, "blockId", new _M0DTPC14json4Json6String(message_id));
        const _p$5 = start + 0;
        const _p$6 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(block_obj, "start", new _M0DTPC14json4Json6Number(_p$5, _p$6));
        const _p$7 = end + 0;
        const _p$8 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(block_obj, "end", new _M0DTPC14json4Json6Number(_p$7, _p$8));
        if (entity_version.$tag === 1) {
          const _Some = entity_version;
          const _ev = _Some._0;
          const _p$9 = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(block_obj, "entityVersion", new _M0DTPC14json4Json6Number(_ev, _p$9));
        }
        _M0MPB3Map3setGsRPC14json4JsonE(block_obj, "editable", editable ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
        _M0MPB3Map3setGsRPC14json4JsonE(block_obj, "hasAttachments", has_attachments ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
        if (proj_atts.len > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(block_obj, "attachments", new _M0DTPC14json4Json5Array(proj_atts));
        }
        if (transclusions.len > 0) {
          if (0 >= transclusions.len) {
            $panic();
          }
          const _bind$10 = transclusions.buf[0];
          if (_bind$10.$tag === 6) {
            const _Object = _bind$10;
            const _tm = _Object._0;
            const _bind$11 = [];
            const tr = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
            const _bind$12 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_tm, "pageId");
            if (_bind$12 === undefined) {
            } else {
              const _Some = _bind$12;
              const _pid = _Some;
              _M0MPB3Map3setGsRPC14json4JsonE(tr, "pageId", new _M0DTPC14json4Json6String(_pid));
            }
            const _bind$13 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_tm, "sectionSlug");
            if (_bind$13 === undefined) {
            } else {
              const _Some = _bind$13;
              const _ss = _Some;
              if (_ss.length > 0) {
                _M0MPB3Map3setGsRPC14json4JsonE(tr, "sectionSlug", new _M0DTPC14json4Json6String(_ss));
              }
            }
            _M0MPB3Map3setGsRPC14json4JsonE(block_obj, "transclusion", new _M0DTPC14json4Json6Object(tr));
          }
          _M0MPB3Map3setGsRPC14json4JsonE(block_obj, "transclusions", new _M0DTPC14json4Json5Array(transclusions));
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(blocks, new _M0DTPC14json4Json6Object(block_obj));
        const _bind$10 = first_chunk_id;
        if (_bind$10 === undefined) {
          first_chunk_id = message_id;
        }
        last_chunk_id = message_id;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(parts, body);
        cursor = end;
        break _L$2;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const text = _M0FP37xmatrix8hub__mbt15doc__connectors13join__strings(parts, "");
  const resolved_rev = has_content_rev && (_M0FP37xmatrix8hub__mbt15doc__connectors21is__safe__int__double(content_rev) && content_rev >= 0) ? content_rev : 0;
  const _bind$3 = [];
  const win_token = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  const _p = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(win_token, "contentRevision", new _M0DTPC14json4Json6Number(resolved_rev, _p));
  const _bind$4 = first_chunk_id;
  let _tmp$2;
  if (_bind$4 === undefined) {
    _tmp$2 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$4;
    const _id = _Some;
    _tmp$2 = new _M0DTPC14json4Json6String(_id);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(win_token, "firstBlockId", _tmp$2);
  const _bind$5 = last_chunk_id;
  let _tmp$3;
  if (_bind$5 === undefined) {
    _tmp$3 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$5;
    const _id = _Some;
    _tmp$3 = new _M0DTPC14json4Json6String(_id);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(win_token, "lastBlockId", _tmp$3);
  const _p$2 = text.length + 0;
  const _p$3 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(win_token, "totalChars", new _M0DTPC14json4Json6Number(_p$2, _p$3));
  const _bind$6 = [];
  const view = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(view, "channelId", new _M0DTPC14json4Json6String(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(view, "text", new _M0DTPC14json4Json6String(text));
  const _p$4 = text.length + 0;
  const _p$5 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(view, "totalChars", new _M0DTPC14json4Json6Number(_p$4, _p$5));
  _M0MPB3Map3setGsRPC14json4JsonE(view, "hasOlder", has_older ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  if (has_older && has_earliest_seq) {
    const _p$6 = earliest_seq;
    const _p$7 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(view, "beforeCursor", new _M0DTPC14json4Json6Number(_p$6, _p$7));
  }
  if (has_older) {
    const _bind$7 = earliest_pos;
    if (_bind$7 === undefined) {
    } else {
      const _Some = _bind$7;
      const _x = _Some;
      const _ep = _x._0;
      const _eid = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(view, "beforePosition", new _M0DTPC14json4Json6String(_ep));
      _M0MPB3Map3setGsRPC14json4JsonE(view, "beforeMessageId", new _M0DTPC14json4Json6String(_eid));
    }
  }
  const _bind$7 = earliest_pos;
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _x = _Some;
    const _ep = _x._0;
    _M0MPB3Map3setGsRPC14json4JsonE(view, "windowStartPosition", new _M0DTPC14json4Json6String(_ep));
  }
  const _bind$8 = latest_pos;
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _x = _Some;
    const _lp = _x._0;
    _M0MPB3Map3setGsRPC14json4JsonE(view, "windowEndPosition", new _M0DTPC14json4Json6String(_lp));
  }
  if (has_history_head && (_M0FP37xmatrix8hub__mbt15doc__connectors21is__safe__int__double(history_head_seq) && history_head_seq >= 0)) {
    const _p$6 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(view, "historyHeadSequence", new _M0DTPC14json4Json6Number(history_head_seq, _p$6));
  }
  const _p$6 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(view, "contentRevision", new _M0DTPC14json4Json6Number(resolved_rev, _p$6));
  _M0MPB3Map3setGsRPC14json4JsonE(view, "windowToken", new _M0DTPC14json4Json6Object(win_token));
  _M0MPB3Map3setGsRPC14json4JsonE(view, "blocks", new _M0DTPC14json4Json5Array(blocks));
  const _bind$9 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "view", new _M0DTPC14json4Json6Object(view));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "chunks", new _M0DTPC14json4Json5Array(chunks));
  if (chunks.len === 0) {
    const _bind$10 = recalled_carrier;
    if (_bind$10 === undefined) {
    } else {
      const _Some = _bind$10;
      const _rc = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "recalledCarrierBlockId", new _M0DTPC14json4Json6String(_rc));
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offset(chunks, has_older, endpoint, offset_shift, has_validated_token, slice_start, slice_end) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(endpoint, "blockId");
  if (_bind === undefined) {
    const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(endpoint, "docOffset");
    if (_bind$2.$tag === 1) {
      const _Some = _bind$2;
      const _doff = _Some._0;
      if (has_older && !has_validated_token) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN6constrS5809;
      }
      const shifted = offset_shift + 0 + _doff;
      if (!_M0FP37xmatrix8hub__mbt15doc__connectors21is__safe__int__double(shifted) || (shifted < slice_start + 0 || shifted > slice_end + 0)) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN6constrS5810;
      }
      return new _M0DTPB6ResultGiUssEE2Ok(_M0MPC16double6Double7to__int(shifted));
    } else {
      return _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN6constrS5812;
    }
  } else {
    const _Some = _bind;
    const _block_id = _Some;
    let found = undefined;
    const _bind$2 = chunks.len;
    const _bind$3 = chunks.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const c = _bind$3[_];
        if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(c, "chunkId"), _block_id)) {
          found = c;
          break;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$4 = found;
    let chunk;
    if (_bind$4 === undefined) {
      return new _M0DTPB6ResultGiUssEE3Err({ _0: "target_not_found", _1: `Block ${_block_id} is not in the active document window.` });
    } else {
      const _Some$2 = _bind$4;
      chunk = _Some$2;
    }
    const local_d = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(endpoint, "charOffset"), 0);
    const body_len = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(chunk, "body"), "").length;
    const c_start = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(chunk, "start"), 0));
    const c_end = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(chunk, "end"), 0));
    if (!_M0FP37xmatrix8hub__mbt15doc__connectors21is__safe__int__double(local_d) || (local_d < 0 || (local_d > body_len + 0 || (c_start < slice_start || c_end > slice_end)))) {
      return _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN6constrS5806;
    }
    const doc_offset = c_start + _M0MPC16double6Double7to__int(local_d) | 0;
    const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(endpoint, "docOffset");
    if (_bind$5.$tag === 1) {
      const _Some$2 = _bind$5;
      const _doff = _Some$2._0;
      if (offset_shift + 0 + _doff !== doc_offset + 0) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offsetN6constrS5807;
      }
    }
    return new _M0DTPB6ResultGiUssEE2Ok(doc_offset);
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors36plan__locate__document__anchor__jsonN9err__respS5844(code, msg) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(m, "ok", _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(m, "code", new _M0DTPC14json4Json6String(code));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "error", new _M0DTPC14json4Json6String(msg));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(m), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors36plan__locate__document__anchor__json(window_json, query_json, offset_shift, has_validated_token, slice_start, slice_end) {
  let win;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(window_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          win = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return _M0FP37xmatrix8hub__mbt15doc__connectors36plan__locate__document__anchor__jsonN9err__respS5844("target_not_found", "Document has no visible content yet.");
  }
  const chunks_arr = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(win, "chunks"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  if (chunks_arr.len === 0) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors36plan__locate__document__anchor__jsonN9err__respS5844("target_not_found", "Document has no visible content yet.");
  }
  const chunks = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind = chunks_arr.len;
  const _bind$2 = chunks_arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const c = _bind$2[_];
      if (c.$tag === 6) {
        const _Object = c;
        const _cm = _Object._0;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(chunks, _cm);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _tmp$2 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(win, "view");
  const _bind$3 = [];
  const view = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
  const doc_text = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(view, "text"), "");
  const has_older = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(view, "hasOlder"), false);
  let query;
  _L$2: {
    _L$3: {
      const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(query_json);
      if (_bind$4 === undefined) {
        break _L$3;
      } else {
        const _Some = _bind$4;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          query = _Object._0;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    const _bind$4 = [];
    query = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(query, "range");
  let range_opt;
  if (_bind$4 === undefined) {
    const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(query, "startBlockId");
    if (_bind$5 === undefined) {
      range_opt = undefined;
    } else {
      const _Some = _bind$5;
      const _sbid = _Some;
      const sco = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(query, "startCharOffset"), 0);
      const ebid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(query, "endBlockId"), _sbid);
      const eco = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(query, "endCharOffset"), sco);
      const _bind$6 = [];
      const anchor_ep = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(anchor_ep, "blockId", new _M0DTPC14json4Json6String(_sbid));
      const _p = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(anchor_ep, "charOffset", new _M0DTPC14json4Json6Number(sco, _p));
      const _bind$7 = [];
      const focus_ep = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(focus_ep, "blockId", new _M0DTPC14json4Json6String(ebid));
      const _p$2 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(focus_ep, "charOffset", new _M0DTPC14json4Json6Number(eco, _p$2));
      const _bind$8 = [];
      const r = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(r, "anchor", new _M0DTPC14json4Json6Object(anchor_ep));
      _M0MPB3Map3setGsRPC14json4JsonE(r, "focus", new _M0DTPC14json4Json6Object(focus_ep));
      range_opt = r;
    }
  } else {
    const _Some = _bind$4;
    const _r = _Some;
    range_opt = _r;
  }
  if (range_opt === undefined) {
  } else {
    const _Some = range_opt;
    const _range = _Some;
    const _tmp$3 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(_range, "anchor");
    const _bind$5 = [];
    const anchor_ep = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$3, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined));
    const _tmp$4 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(_range, "focus");
    const _bind$6 = [];
    const focus_ep = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$4, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined));
    const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offset(chunks, has_older, anchor_ep, offset_shift, has_validated_token, slice_start, slice_end);
    let a;
    if (_bind$7.$tag === 1) {
      const _Ok = _bind$7;
      a = _Ok._0;
    } else {
      const _Err = _bind$7;
      const _x = _Err._0;
      const _code = _x._0;
      const _msg = _x._1;
      return _M0FP37xmatrix8hub__mbt15doc__connectors36plan__locate__document__anchor__jsonN9err__respS5844(_code, _msg);
    }
    const _bind$8 = _M0FP37xmatrix8hub__mbt15doc__connectors25resolve__endpoint__offset(chunks, has_older, focus_ep, offset_shift, has_validated_token, slice_start, slice_end);
    let b;
    if (_bind$8.$tag === 1) {
      const _Ok = _bind$8;
      b = _Ok._0;
    } else {
      const _Err = _bind$8;
      const _x = _Err._0;
      const _code = _x._0;
      const _msg = _x._1;
      return _M0FP37xmatrix8hub__mbt15doc__connectors36plan__locate__document__anchor__jsonN9err__respS5844(_code, _msg);
    }
    const quotes = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$9 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_range, "quote");
    if (_bind$9 === undefined) {
    } else {
      const _Some$2 = _bind$9;
      const _q = _Some$2;
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(quotes, new _M0DTPC14json4Json6String(_q));
    }
    const _bind$10 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(query, "quote");
    if (_bind$10 === undefined) {
    } else {
      const _Some$2 = _bind$10;
      const _q = _Some$2;
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(quotes, new _M0DTPC14json4Json6String(_q));
    }
    const _bind$11 = [];
    const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(out, "ok", _M0DTPC14json4Json4True__);
    _M0MPB3Map3setGsRPC14json4JsonE(out, "clamp", _M0DTPC14json4Json5False__);
    const _p = a + 0;
    const _p$2 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "rawAnchorDoc", new _M0DTPC14json4Json6Number(_p, _p$2));
    const _p$3 = b + 0;
    const _p$4 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "rawFocusDoc", new _M0DTPC14json4Json6Number(_p$3, _p$4));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "expectedQuotes", new _M0DTPC14json4Json5Array(quotes));
    const _p$5 = "Selected passage changed since it was read.";
    _M0MPB3Map3setGsRPC14json4JsonE(out, "quoteConflictMsg", new _M0DTPC14json4Json6String(_p$5));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
  }
  const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(query, "docOffset");
  let has_doc_offset;
  if (_bind$5 === undefined) {
    has_doc_offset = false;
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    if (_x.$tag === 3) {
      has_doc_offset = true;
    } else {
      has_doc_offset = false;
    }
  }
  const _bind$6 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(query, "quote");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _quote = _Some;
    if (has_doc_offset === false) {
      const target_text = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(doc_text, slice_start, slice_end);
      const cb = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(query, "contextBefore");
      const ca = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(query, "contextAfter");
      const found = _M0FP37xmatrix8hub__mbt15doc__connectors31locate__unique__text__span__mbt(target_text, _quote, !(cb === undefined), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(cb, ""), !(ca === undefined), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(ca, ""));
      if (!found.ok) {
        const msg = found.code === "ambiguous_match" ? "Quote matches multiple passages in the document; include more surrounding text." : "Quote was not found in the current document window.";
        return _M0FP37xmatrix8hub__mbt15doc__connectors36plan__locate__document__anchor__jsonN9err__respS5844(found.code, msg);
      }
      const _bind$7 = [];
      const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "ok", _M0DTPC14json4Json4True__);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "clamp", _M0DTPC14json4Json5False__);
      const _p = (slice_start + found.start | 0) + 0;
      const _p$2 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "rawAnchorDoc", new _M0DTPC14json4Json6Number(_p, _p$2));
      const _p$3 = (slice_start + found.end | 0) + 0;
      const _p$4 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "rawFocusDoc", new _M0DTPC14json4Json6Number(_p$3, _p$4));
      const _p$5 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "expectedQuotes", new _M0DTPC14json4Json5Array(_p$5));
      const _p$6 = "";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "quoteConflictMsg", new _M0DTPC14json4Json6String(_p$6));
      return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
    }
  }
  if (has_older && !has_validated_token) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors36plan__locate__document__anchor__jsonN9err__respS5844("window_mismatch", "Bare docOffset on a paginated document window requires windowToken so offsets never bind to the wrong passage.");
  }
  const q_off = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(query, "docOffset"), 0));
  const q_end = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(query, "docEnd"), q_off + 0));
  const raw_start = offset_shift + q_off | 0;
  const raw_end = offset_shift + q_end | 0;
  if (has_validated_token && (raw_start < slice_start || (raw_end > slice_end || raw_end < raw_start))) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors36plan__locate__document__anchor__jsonN9err__respS5844("window_mismatch", "Document offsets exceed the validated windowToken bounds.");
  }
  const quotes = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(query, "quote");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _q = _Some;
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(quotes, new _M0DTPC14json4Json6String(_q));
  }
  const _bind$8 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "ok", _M0DTPC14json4Json4True__);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "clamp", _M0DTPC14json4Json4True__);
  const _p = raw_start + 0;
  const _p$2 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "rawAnchorDoc", new _M0DTPC14json4Json6Number(_p, _p$2));
  const _p$3 = raw_end + 0;
  const _p$4 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "rawFocusDoc", new _M0DTPC14json4Json6Number(_p$3, _p$4));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "expectedQuotes", new _M0DTPC14json4Json5Array(quotes));
  const _p$5 = "Passage at requested offset does not match expected quote.";
  _M0MPB3Map3setGsRPC14json4JsonE(out, "quoteConflictMsg", new _M0DTPC14json4Json6String(_p$5));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors25is__canonical__att__place(ref_str) {
  const len = ref_str.length;
  if (len === 0) {
    return false;
  }
  const first = 0 >>> 0 < ref_str.length ? ref_str.charCodeAt(0) : $oob();
  if (first < 49 || first > 57) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const _p = i >>> 0 < ref_str.length ? ref_str.charCodeAt(i) : $oob();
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
function _M0FP37xmatrix8hub__mbt15doc__connectors22is__fence__close__line(line, fence_char, fence_len) {
  const len = line.length;
  let i = 0;
  let ws = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      let _tmp$2;
      if (ws < 3) {
        const _p = i;
        _tmp$2 = _M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob());
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      i = i + 1 | 0;
      ws = ws + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let count = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      const _p = i;
      _tmp = (_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob()) === fence_char;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      i = i + 1 | 0;
      count = count + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (count < fence_len) {
    return false;
  }
  while (true) {
    let _tmp;
    if (i < len) {
      const _p = i;
      _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob());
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
  return i === len;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors23parse__fence__open__att(line) {
  const len = line.length;
  let i = 0;
  let ws = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      let _tmp$2;
      if (ws < 3) {
        const _p = i;
        _tmp$2 = _M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob());
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      i = i + 1 | 0;
      ws = ws + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (i >= len) {
    return undefined;
  }
  const _p = i;
  const ch = _p >>> 0 < line.length ? line.charCodeAt(_p) : $oob();
  if (ch !== 96 && ch !== 126) {
    return undefined;
  }
  const start = i;
  while (true) {
    let _tmp;
    if (i < len) {
      const _p$2 = i;
      _tmp = (_p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob()) === ch;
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
  const count = i - start | 0;
  if (count < 3) {
    return undefined;
  }
  if (ch === 96) {
    let _tmp = i;
    while (true) {
      const j = _tmp;
      if (j < len) {
        if ((j >>> 0 < line.length ? line.charCodeAt(j) : $oob()) === 96) {
          return undefined;
        }
        _tmp = j + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return { _0: ch, _1: count };
}
function _M0FP37xmatrix8hub__mbt15doc__connectors30find__attachment__ref__matches(markdown) {
  if (_M0FP37xmatrix8hub__mbt15doc__connectors14index__of__str(markdown, "](attachment:", 0) < 0) {
    return new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors11AttRefMatchE([], 0);
  }
  const matches = new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors11AttRefMatchE([], 0);
  const len = markdown.length;
  let offset = 0;
  let fence_char = 0;
  let fence_len = 0;
  while (true) {
    if (offset <= len) {
      const nl = _M0FP37xmatrix8hub__mbt15doc__connectors15index__of__char(markdown, 10, offset);
      const line_end = nl < 0 ? len : nl;
      const line = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(markdown, offset, line_end);
      const line_start = offset;
      const line_len = line.length;
      if (fence_len > 0) {
        if (_M0FP37xmatrix8hub__mbt15doc__connectors22is__fence__close__line(line, fence_char, fence_len)) {
          fence_char = 0;
          fence_len = 0;
        }
        if (nl < 0) {
          break;
        }
        offset = nl + 1 | 0;
        continue;
      }
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors23parse__fence__open__att(line);
      if (_bind === undefined) {
      } else {
        const _Some = _bind;
        const _x = _Some;
        const _ch = _x._0;
        const _count = _x._1;
        fence_char = _ch;
        fence_len = _count;
        if (nl < 0) {
          break;
        }
        offset = nl + 1 | 0;
        continue;
      }
      if (_M0FP37xmatrix8hub__mbt15doc__connectors14index__of__str(line, "](attachment:", 0) >= 0) {
        const code_spans = new _M0TPB5ArrayGUiiEE([], 0);
        let cur = 0;
        while (true) {
          if (cur < line_len) {
            const _p = cur;
            if ((_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob()) === 96) {
              let ticks = 1;
              while (true) {
                let _tmp;
                if ((cur + ticks | 0) < line_len) {
                  const _p$2 = cur + ticks | 0;
                  _tmp = (_p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob()) === 96;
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
              let search_from = cur + ticks | 0;
              let closed_at = -1;
              while (true) {
                if (search_from <= (line_len - ticks | 0)) {
                  let found = -1;
                  let _tmp = search_from;
                  while (true) {
                    const s = _tmp;
                    if (s <= (line_len - ticks | 0)) {
                      let eq = true;
                      let _tmp$2 = 0;
                      while (true) {
                        const k = _tmp$2;
                        if (k < ticks) {
                          const _p$2 = s + k | 0;
                          if ((_p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob()) !== 96) {
                            eq = false;
                            break;
                          }
                          _tmp$2 = k + 1 | 0;
                          continue;
                        } else {
                          break;
                        }
                      }
                      if (eq) {
                        found = s;
                        break;
                      }
                      _tmp = s + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  if (found < 0) {
                    break;
                  }
                  let prev_tick;
                  if (found > 0) {
                    const _p$2 = found - 1 | 0;
                    prev_tick = (_p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob()) === 96;
                  } else {
                    prev_tick = false;
                  }
                  let next_tick;
                  if ((found + ticks | 0) < line_len) {
                    const _p$2 = found + ticks | 0;
                    next_tick = (_p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob()) === 96;
                  } else {
                    next_tick = false;
                  }
                  if (!prev_tick && !next_tick) {
                    closed_at = found + ticks | 0;
                    break;
                  }
                  search_from = found + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              if (closed_at > 0) {
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(code_spans, { _0: cur, _1: closed_at });
                cur = closed_at;
                continue;
              }
              cur = cur + ticks | 0;
              continue;
            }
            cur = cur + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let pos = 0;
        while (true) {
          if (pos < line_len) {
            let _tmp;
            const _p = pos;
            if ((_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob()) === 33) {
              let _tmp$2;
              if ((pos + 1 | 0) < line_len) {
                const _p$2 = pos + 1 | 0;
                _tmp$2 = (_p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob()) === 91;
              } else {
                _tmp$2 = false;
              }
              _tmp = _tmp$2;
            } else {
              _tmp = false;
            }
            if (_tmp) {
              const alt_start = pos + 2 | 0;
              let j = alt_start;
              let closed_bracket = false;
              while (true) {
                if (j < line_len) {
                  const _p$2 = j;
                  const cj = _p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob();
                  let _tmp$2;
                  if (cj === 92) {
                    let _tmp$3;
                    if ((j + 1 | 0) < line_len) {
                      const _p$3 = j + 1 | 0;
                      _tmp$3 = (_p$3 >>> 0 < line.length ? line.charCodeAt(_p$3) : $oob()) !== 10;
                    } else {
                      _tmp$3 = false;
                    }
                    _tmp$2 = _tmp$3;
                  } else {
                    _tmp$2 = false;
                  }
                  if (_tmp$2) {
                    j = j + 2 | 0;
                    continue;
                  }
                  if (cj === 93) {
                    closed_bracket = true;
                    break;
                  }
                  if (cj === 10) {
                    break;
                  }
                  j = j + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              if (closed_bracket && _M0FP37xmatrix8hub__mbt15doc__connectors16starts__with__at(line, j, "](attachment:")) {
                const ref_start = j + 13 | 0;
                let r = ref_start;
                while (true) {
                  if (r < line_len) {
                    const _p$2 = r;
                    const cr = _p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob();
                    if (_M0FP37xmatrix8hub__mbt15doc__connectors13is__js__space(cr) || (cr === 40 || cr === 41)) {
                      break;
                    }
                    r = r + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                let _tmp$2;
                if (r > ref_start) {
                  let _tmp$3;
                  if (r < line_len) {
                    const _p$2 = r;
                    _tmp$3 = (_p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob()) === 41;
                  } else {
                    _tmp$3 = false;
                  }
                  _tmp$2 = _tmp$3;
                } else {
                  _tmp$2 = false;
                }
                if (_tmp$2) {
                  const idx = pos;
                  let _tmp$3;
                  let _return_value;
                  _L: {
                    _L$2: {
                      const _bind$2 = code_spans.len;
                      const _bind$3 = code_spans.buf;
                      let _tmp$4 = 0;
                      while (true) {
                        const _ = _tmp$4;
                        if (_ < _bind$2) {
                          const sp = _bind$3[_];
                          if (idx >= sp._0 && idx < sp._1) {
                            _return_value = true;
                            break _L$2;
                          }
                          _tmp$4 = _ + 1 | 0;
                          continue;
                        } else {
                          break;
                        }
                      }
                      _tmp$3 = false;
                      break _L;
                    }
                    _tmp$3 = _return_value;
                  }
                  if (!_tmp$3) {
                    const alt = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(line, alt_start, j);
                    const ref_str = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(line, ref_start, r);
                    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(matches, new _M0TP37xmatrix8hub__mbt15doc__connectors11AttRefMatch(line_start + pos | 0, (line_start + r | 0) + 1 | 0, alt, ref_str, _M0FP37xmatrix8hub__mbt15doc__connectors25is__canonical__att__place(ref_str)));
                  }
                  pos = r + 1 | 0;
                  continue;
                }
              }
            }
            pos = pos + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      if (nl < 0) {
        break;
      }
      offset = nl + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return matches;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors32remap__att__slot__refs__internal(body, slot_map, start, end) {
  const slice = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(body, start, end);
  if (_M0FP37xmatrix8hub__mbt15doc__connectors14index__of__str(slice, "](attachment:", 0) < 0 || slot_map.size === 0) {
    return slice;
  }
  const matches = _M0FP37xmatrix8hub__mbt15doc__connectors30find__attachment__ref__matches(body);
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let any = false;
  const _bind = matches.len;
  const _bind$2 = matches.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const m = _bind$2[_];
      _L: {
        if (!m.is_canonical || (m.start < start || m.end > end)) {
          break _L;
        }
        const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__int64__strict(m.ref_str);
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _old_i64 = _Some;
          const old_slot = Number(BigInt.asIntN(32, _old_i64)) | 0;
          const _bind$4 = _M0MPB3Map3getGiiE(slot_map, old_slot);
          if (_bind$4 === undefined) {
          } else {
            const _Some$2 = _bind$4;
            const _new_slot = _Some$2;
            if (_new_slot !== old_slot) {
              const rel_start = m.start - start | 0;
              const rel_end = m.end - start | 0;
              if (rel_start >= cursor) {
                const _p = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(slice, cursor, rel_start);
                sb.val = `${sb.val}${_p}`;
                const _p$2 = `![${m.alt}](attachment:${_M0MPC13int3Int18to__string_2einner(_new_slot, 10)})`;
                sb.val = `${sb.val}${_p$2}`;
                cursor = rel_end;
                any = true;
              }
            }
          }
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!any) {
    return slice;
  }
  const _p = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(slice, cursor, slice.length);
  sb.val = `${sb.val}${_p}`;
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors19parse__plan__chunks(arr) {
  const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors9PlanChunkE([], 0);
  const _bind = arr.len;
  const _bind$2 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _cm = _Object._0;
        const atts = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
        const _bind$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(_cm, "attachments"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$4 = _bind$3.len;
        const _bind$5 = _bind$3.buf;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$4) {
            const a = _bind$5[_$2];
            if (a.$tag === 6) {
              const _Object$2 = a;
              const _am = _Object$2._0;
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(atts, _am);
            }
            _tmp$2 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, new _M0TP37xmatrix8hub__mbt15doc__connectors9PlanChunk(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_cm, "chunkId"), ""), _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_cm, "start"), 0)), _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_cm, "end"), 0)), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_cm, "body"), ""), _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(_cm, "editable"), true), _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(_cm, "hasAttachments"), false), atts));
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors18parse__plan__edits(arr) {
  const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE([], 0);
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
        const _em = _Object._0;
        const rem_ids = new _M0TPB5ArrayGsE([], 0);
        const _bind$2 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(_em, "removeAttachmentIds"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$3 = _bind$2.len;
        const _bind$4 = _bind$2.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$3) {
            const r = _bind$4[_];
            if (r.$tag === 4) {
              const _String = r;
              const _s = _String._0;
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(rem_ids, _s);
            }
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const res_atts = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
        const _bind$5 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(_em, "restoreAttachments"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$6 = _bind$5.len;
        const _bind$7 = _bind$5.buf;
        let _tmp$3 = 0;
        while (true) {
          const _ = _tmp$3;
          if (_ < _bind$6) {
            const a = _bind$7[_];
            if (a.$tag === 6) {
              const _Object$2 = a;
              const _am = _Object$2._0;
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(res_atts, _am);
            }
            _tmp$3 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _tmp$4 = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_em, "from"), 0));
        const _tmp$5 = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_em, "to"), 0));
        const _tmp$6 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_em, "insertText"), "");
        const _tmp$7 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_em, "expectedText");
        if (i < 0 || i >= arr.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, new _M0TP37xmatrix8hub__mbt15doc__connectors8PlanEdit(i, _tmp$4, _tmp$5, _tmp$6, _tmp$7, rem_ids, res_atts, arr.buf[i]));
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors21read__remapped__slice(doc_text, chunks, from, to, maps) {
  if (maps.len === 0) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(doc_text, from, to);
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = from;
  const _bind = maps.len;
  const _bind$2 = maps.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const pair = _bind$2[_];
      _L: {
        const idx = pair._0;
        const map = pair._1;
        if (idx < 0 || idx >= chunks.len) {
          $panic();
        }
        const ch = chunks.buf[idx];
        const s = from > ch.start ? from : ch.start;
        const e = to < ch.end ? to : ch.end;
        if (s >= e) {
          break _L;
        }
        const _p = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(doc_text, cursor, s);
        sb.val = `${sb.val}${_p}`;
        const _p$2 = _M0FP37xmatrix8hub__mbt15doc__connectors32remap__att__slot__refs__internal(ch.body, map, s - ch.start | 0, e - ch.start | 0);
        sb.val = `${sb.val}${_p$2}`;
        cursor = e;
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(doc_text, cursor, to);
  sb.val = `${sb.val}${_p}`;
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors25compute__group__att__plan(chunks, first, last, sorted_edits, edit_indices) {
  const _bind = [];
  const remove_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const restored = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind$2 = edit_indices.len;
  const _bind$3 = edit_indices.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const ei = _bind$3[_];
      if (ei < 0 || ei >= sorted_edits.len) {
        $panic();
      }
      const e = sorted_edits.buf[ei];
      const _bind$4 = e.remove_att_ids;
      const _bind$5 = _bind$4.len;
      const _bind$6 = _bind$4.buf;
      let _tmp$2 = 0;
      while (true) {
        const _$2 = _tmp$2;
        if (_$2 < _bind$5) {
          const id = _bind$6[_$2];
          _M0MPB3Map3setGsbE(remove_set, id, true);
          _tmp$2 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind$7 = e.restore_atts;
      const _bind$8 = _bind$7.len;
      const _bind$9 = _bind$7.buf;
      let _tmp$3 = 0;
      while (true) {
        const _$2 = _tmp$3;
        if (_$2 < _bind$8) {
          const ra = _bind$9[_$2];
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(restored, ra);
          _tmp$3 = _$2 + 1 | 0;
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
  _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(restored, (a, b) => {
    const sa = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(a, "slot");
    const sb = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(b, "slot");
    if (sa.$tag === 1) {
      const _Some = sa;
      const _x = _Some._0;
      if (sb.$tag === 1) {
        const _Some$2 = sb;
        const _y = _Some$2._0;
        return _x < _y ? -1 : _x > _y ? 1 : 0;
      } else {
        return -1;
      }
    } else {
      if (sb.$tag === 1) {
        return 1;
      } else {
        return 0;
      }
    }
  });
  const removed = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const kept = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const before_maps = new _M0TPB5ArrayGUiRPB3MapGiiEEE([], 0);
  let slot = 0;
  let _tmp$2 = first;
  while (true) {
    const i = _tmp$2;
    if (i <= last) {
      _L: {
        if (i < 0 || i >= chunks.len) {
          $panic();
        }
        const ch = chunks.buf[i];
        if (ch.attachments.len === 0) {
          break _L;
        }
        const _bind$4 = [];
        const orig_map = _M0MPB3Map3MapGiiE(new _M0TPB9ArrayViewGUiiEE(_bind$4, 0, 0), undefined);
        let _tmp$3 = 0;
        while (true) {
          const j = _tmp$3;
          if (j < ch.attachments.len) {
            const _bind$5 = ch.attachments;
            if (j < 0 || j >= _bind$5.len) {
              $panic();
            }
            const att = _bind$5.buf[j];
            slot = slot + 1 | 0;
            _M0MPB3Map3setGiiE(orig_map, j + 1 | 0, slot);
            const aid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(att, "id"), "");
            if (_M0MPB3Map8containsGsbE(remove_set, aid)) {
              _M0MPB3Map6removeGsbE(remove_set, aid);
              const rem_entry = _M0FP37xmatrix8hub__mbt15doc__connectors16clone__json__map(att);
              const _p = ch.chunk_id;
              _M0MPB3Map3setGsRPC14json4JsonE(rem_entry, "blockId", new _M0DTPC14json4Json6String(_p));
              const _p$2 = slot + 0;
              const _p$3 = undefined;
              _M0MPB3Map3setGsRPC14json4JsonE(rem_entry, "slot", new _M0DTPC14json4Json6Number(_p$2, _p$3));
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(removed, rem_entry);
            } else {
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(kept, att);
            }
            _tmp$3 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(before_maps, { _0: i, _1: orig_map });
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (remove_set.size > 0) {
    return undefined;
  }
  const _bind$4 = restored.len;
  const _bind$5 = restored.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$4) {
      const ra = _bind$5[_];
      const aid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(ra, "id"), "");
      const _bind$6 = kept.len;
      const _bind$7 = kept.buf;
      let _tmp$4 = 0;
      while (true) {
        const _$2 = _tmp$4;
        if (_$2 < _bind$6) {
          const k = _bind$7[_$2];
          if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(k, "id"), aid)) {
            return undefined;
          }
          _tmp$4 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const pos_opt = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(ra, "slot");
      let insert_idx;
      if (pos_opt.$tag === 1) {
        const _Some = pos_opt;
        const _p = _Some._0;
        const pi = _M0MPC16double6Double7to__int(_p);
        if (pi > 0) {
          if (pi > (kept.len + 1 | 0)) {
            return undefined;
          }
          insert_idx = pi - 1 | 0;
        } else {
          insert_idx = kept.len;
        }
      } else {
        insert_idx = kept.len;
      }
      const clean = _M0FP37xmatrix8hub__mbt15doc__connectors16clone__json__map(ra);
      _M0MPB3Map6removeGsRPC14json4JsonE(clean, "blockId");
      _M0MPB3Map6removeGsRPC14json4JsonE(clean, "slot");
      _M0MPC15array5Array6insertGRPB3MapGsRPC14json4JsonEE(kept, insert_idx, clean);
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = [];
  const slots = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$6, 0, 0), undefined);
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < kept.len) {
      if (i < 0 || i >= kept.len) {
        $panic();
      }
      _M0MPB3Map3setGsiE(slots, _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(kept.buf[i], "id"), ""), i + 1 | 0);
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const after_maps = new _M0TPB5ArrayGUiRPB3MapGiiEEE([], 0);
  const _bind$7 = before_maps.len;
  const _bind$8 = before_maps.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$7) {
      const pair = _bind$8[_];
      const ci = pair._0;
      if (ci < 0 || ci >= chunks.len) {
        $panic();
      }
      const ch = chunks.buf[ci];
      const _bind$9 = [];
      const amap = _M0MPB3Map3MapGiiE(new _M0TPB9ArrayViewGUiiEE(_bind$9, 0, 0), undefined);
      let _tmp$6 = 0;
      while (true) {
        const j = _tmp$6;
        if (j < ch.attachments.len) {
          const _bind$10 = ch.attachments;
          if (j < 0 || j >= _bind$10.len) {
            $panic();
          }
          const aid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_bind$10.buf[j], "id"), "");
          const _bind$11 = _M0MPB3Map3getGsiE(slots, aid);
          if (_bind$11 === undefined) {
          } else {
            const _Some = _bind$11;
            const _target = _Some;
            if (_target !== (j + 1 | 0)) {
              _M0MPB3Map3setGiiE(amap, j + 1 | 0, _target);
            }
          }
          _tmp$6 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (amap.size > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(after_maps, { _0: ci, _1: amap });
      }
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const any_touched = removed.len > 0 || (restored.len > 0 || after_maps.len > 0);
  return new _M0TP37xmatrix8hub__mbt15doc__connectors12GroupAttPlan(kept, removed, restored, before_maps, after_maps, any_touched);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors30compute__group__body__internal(doc_text, chunks, first_idx, last_idx, sorted_edits, edit_indices, maps) {
  if (first_idx < 0 || first_idx >= chunks.len) {
    $panic();
  }
  const span_start = chunks.buf[first_idx].start;
  if (last_idx < 0 || last_idx >= chunks.len) {
    $panic();
  }
  const span_end = chunks.buf[last_idx].end;
  let cursor = span_start;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let first_edit_caret = 0;
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < edit_indices.len) {
      if (idx < 0 || idx >= edit_indices.len) {
        $panic();
      }
      const _bind = edit_indices.buf[idx];
      if (_bind < 0 || _bind >= sorted_edits.len) {
        $panic();
      }
      const e = sorted_edits.buf[_bind];
      const _p = _M0FP37xmatrix8hub__mbt15doc__connectors21read__remapped__slice(doc_text, chunks, cursor, e.from, maps);
      sb.val = `${sb.val}${_p}`;
      const _p$2 = e.insert_text;
      sb.val = `${sb.val}${_p$2}`;
      if (idx === 0) {
        first_edit_caret = sb.val.length;
      }
      cursor = e.to;
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p = _M0FP37xmatrix8hub__mbt15doc__connectors21read__remapped__slice(doc_text, chunks, cursor, span_end, maps);
  sb.val = `${sb.val}${_p}`;
  return { _0: sb.val, _1: first_edit_caret };
}
function _M0FP37xmatrix8hub__mbt15doc__connectors23group__has__opaque__att(chunks, first, last) {
  let _tmp = first;
  while (true) {
    const c = _tmp;
    if (c <= last) {
      let _tmp$2;
      if (c < 0 || c >= chunks.len) {
        $panic();
      }
      if (chunks.buf[c].has_attachments) {
        if (c < 0 || c >= chunks.len) {
          $panic();
        }
        _tmp$2 = chunks.buf[c].attachments.len === 0;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        return true;
      }
      _tmp = c + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors23find__expand__candidate(chunks, groups, sorted_edits, total_chars) {
  let _tmp = 0;
  while (true) {
    const gi = _tmp;
    if (gi < groups.len) {
      _L: {
        if (gi < 0 || gi >= groups.len) {
          $panic();
        }
        const g = groups.buf[gi];
        const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors25compute__group__att__plan(chunks, g.first_idx, g.last_idx, sorted_edits, g.edits);
        let surviving_len;
        if (_bind === undefined) {
          surviving_len = 0;
        } else {
          const _Some = _bind;
          const _p = _Some;
          surviving_len = _p.kept.len;
        }
        const keeps_att = surviving_len > 0 || _M0FP37xmatrix8hub__mbt15doc__connectors23group__has__opaque__att(chunks, g.first_idx, g.last_idx);
        if (g.merged_body.length > 0 || keeps_att) {
          break _L;
        }
        let has_prev;
        if (g.first_idx > 0) {
          const _bind$2 = g.first_idx - 1 | 0;
          if (_bind$2 < 0 || _bind$2 >= chunks.len) {
            $panic();
          }
          has_prev = chunks.buf[_bind$2].editable;
        } else {
          has_prev = false;
        }
        let has_next;
        if ((g.last_idx + 1 | 0) < chunks.len) {
          const _bind$2 = g.last_idx + 1 | 0;
          if (_bind$2 < 0 || _bind$2 >= chunks.len) {
            $panic();
          }
          has_next = chunks.buf[_bind$2].editable;
        } else {
          has_next = false;
        }
        if (!has_prev && !has_next) {
          break _L;
        }
        let patch_start;
        if (g.edits.len === 1) {
          const _bind$2 = g.edits;
          if (0 >= _bind$2.len) {
            $panic();
          }
          const _bind$3 = _bind$2.buf[0];
          if (_bind$3 < 0 || _bind$3 >= sorted_edits.len) {
            $panic();
          }
          patch_start = sorted_edits.buf[_bind$3].from;
        } else {
          const _bind$2 = g.first_idx;
          if (_bind$2 < 0 || _bind$2 >= chunks.len) {
            $panic();
          }
          patch_start = chunks.buf[_bind$2].start;
        }
        let patch_end;
        if (g.edits.len === 1) {
          const _bind$2 = g.edits;
          if (0 >= _bind$2.len) {
            $panic();
          }
          const _bind$3 = _bind$2.buf[0];
          if (_bind$3 < 0 || _bind$3 >= sorted_edits.len) {
            $panic();
          }
          patch_end = sorted_edits.buf[_bind$3].to;
        } else {
          const _bind$2 = g.last_idx;
          if (_bind$2 < 0 || _bind$2 >= chunks.len) {
            $panic();
          }
          patch_end = chunks.buf[_bind$2].end;
        }
        const _bind$2 = [];
        const cand = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
        const _p = gi + 0;
        const _p$2 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(cand, "gi", new _M0DTPC14json4Json6Number(_p, _p$2));
        const _p$3 = total_chars + 0;
        const _p$4 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(cand, "totalChars", new _M0DTPC14json4Json6Number(_p$3, _p$4));
        const _bind$3 = g.first_idx;
        if (_bind$3 < 0 || _bind$3 >= chunks.len) {
          $panic();
        }
        const _p$5 = chunks.buf[_bind$3].start + 0;
        const _p$6 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(cand, "spanStart", new _M0DTPC14json4Json6Number(_p$5, _p$6));
        const _bind$4 = g.last_idx;
        if (_bind$4 < 0 || _bind$4 >= chunks.len) {
          $panic();
        }
        const _p$7 = chunks.buf[_bind$4].end + 0;
        const _p$8 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(cand, "spanEnd", new _M0DTPC14json4Json6Number(_p$7, _p$8));
        const _p$9 = patch_start + 0;
        const _p$10 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(cand, "patchStart", new _M0DTPC14json4Json6Number(_p$9, _p$10));
        const _p$11 = patch_end + 0;
        const _p$12 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(cand, "patchEnd", new _M0DTPC14json4Json6Number(_p$11, _p$12));
        _M0MPB3Map3setGsRPC14json4JsonE(cand, "hasPrevChunk", has_prev ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
        _M0MPB3Map3setGsRPC14json4JsonE(cand, "hasNextChunk", has_next ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
        return new _M0DTPC14json4Json6Object(cand);
      }
      _tmp = gi + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors21encode__groups__state(groups) {
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = groups.len;
  const _bind$2 = groups.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const g = _bind$2[_];
      const _bind$3 = [];
      const gm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
      const _p = g.first_idx + 0;
      const _p$2 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(gm, "firstIdx", new _M0DTPC14json4Json6Number(_p, _p$2));
      const _p$3 = g.last_idx + 0;
      const _p$4 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(gm, "lastIdx", new _M0DTPC14json4Json6Number(_p$3, _p$4));
      const eds = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _bind$4 = g.edits;
      const _bind$5 = _bind$4.len;
      const _bind$6 = _bind$4.buf;
      let _tmp$2 = 0;
      while (true) {
        const _$2 = _tmp$2;
        if (_$2 < _bind$5) {
          const ei = _bind$6[_$2];
          const _p$5 = ei + 0;
          const _p$6 = undefined;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(eds, new _M0DTPC14json4Json6Number(_p$5, _p$6));
          _tmp$2 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPB3Map3setGsRPC14json4JsonE(gm, "edits", new _M0DTPC14json4Json5Array(eds));
      const _p$5 = g.merged_body;
      _M0MPB3Map3setGsRPC14json4JsonE(gm, "mergedBody", new _M0DTPC14json4Json6String(_p$5));
      const _p$6 = g.first_edit_offset + 0;
      const _p$7 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(gm, "firstEditOffset", new _M0DTPC14json4Json6Number(_p$6, _p$7));
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, new _M0DTPC14json4Json6Object(gm));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPC14json4Json5Array(out);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors21decode__groups__state(arr) {
  const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors9PlanGroupE([], 0);
  const _bind = arr.len;
  const _bind$2 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _gm = _Object._0;
        const eds = new _M0TPB5ArrayGiE([], 0);
        const _bind$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(_gm, "edits"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$4 = _bind$3.len;
        const _bind$5 = _bind$3.buf;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$4) {
            const ei = _bind$5[_$2];
            if (ei.$tag === 3) {
              const _Number = ei;
              const _n = _Number._0;
              _M0MPC15array5Array4pushGiE(eds, _M0MPC16double6Double7to__int(_n));
            }
            _tmp$2 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(out, new _M0TP37xmatrix8hub__mbt15doc__connectors9PlanGroup(_M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_gm, "firstIdx"), 0)), _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_gm, "lastIdx"), 0)), eds, _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_gm, "mergedBody"), ""), _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_gm, "firstEditOffset"), 0))));
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors15plan__err__json(code, msg) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = "done";
  _M0MPB3Map3setGsRPC14json4JsonE(out, "stage", new _M0DTPC14json4Json6String(_p));
  const _bind$2 = [];
  const plan = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(plan, "ok", _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(plan, "code", new _M0DTPC14json4Json6String(code));
  _M0MPB3Map3setGsRPC14json4JsonE(plan, "error", new _M0DTPC14json4Json6String(msg));
  const _p$2 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(plan, "matchCount", new _M0DTPC14json4Json6Number(0, _p$2));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "plan", new _M0DTPC14json4Json6Object(plan));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors33plan__range__edits__prepare__json(window_json, raw_edits_json, has_clear_proof_prefix, clear_proof_prefix) {
  let raw_arr;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(raw_edits_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          raw_arr = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    raw_arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  if (raw_arr.len === 0) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors15plan__err__json("target_not_found", "At least one range edit is required.");
  }
  let win;
  _L$2: {
    _L$3: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(window_json);
      if (_bind === undefined) {
        break _L$3;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          win = _Object._0;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    return _M0FP37xmatrix8hub__mbt15doc__connectors15plan__err__json("target_not_found", "Document window is empty.");
  }
  const _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(win, "view");
  const _bind = [];
  const view = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const doc_text = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(view, "text"), "");
  const total_chars = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(view, "totalChars"), 0));
  const chunks = _M0FP37xmatrix8hub__mbt15doc__connectors19parse__plan__chunks(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(win, "chunks"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
  const sorted = _M0FP37xmatrix8hub__mbt15doc__connectors18parse__plan__edits(raw_arr);
  _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(sorted, (a, b) => a.from !== b.from ? a.from - b.from | 0 : a.to !== b.to ? a.to - b.to | 0 : a.orig_index - b.orig_index | 0);
  if (chunks.len === 0) {
    let _tmp$2;
    if (sorted.len !== 1) {
      _tmp$2 = true;
    } else {
      let _tmp$3;
      if (0 >= sorted.len) {
        $panic();
      }
      if (sorted.buf[0].from !== 0) {
        _tmp$3 = true;
      } else {
        if (0 >= sorted.len) {
          $panic();
        }
        _tmp$3 = sorted.buf[0].to !== 0;
      }
      _tmp$2 = _tmp$3;
    }
    if (_tmp$2) {
      return _M0FP37xmatrix8hub__mbt15doc__connectors15plan__err__json("target_not_found", "Document window is empty.");
    }
    if (0 >= sorted.len) {
      $panic();
    }
    const only = sorted.buf[0];
    const _bind$2 = only.expected_text;
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _exp = _Some;
      if (_exp.length > 0) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors15plan__err__json("revision_conflict", "Expected non-empty text in an empty document.");
      }
    }
    const restored_atts = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const restored_ids = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$3 = only.restore_atts;
    const _bind$4 = _bind$3.len;
    const _bind$5 = _bind$3.buf;
    let _tmp$3 = 0;
    while (true) {
      const _ = _tmp$3;
      if (_ < _bind$4) {
        const a = _bind$5[_];
        const _bind$6 = [];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
        let _bind_buf = ["id", "objectKey", "contentHash", "size", "mimeType", "name"];
        let _bind_len = 6;
        const _bind$7 = _bind_len;
        const _bind$8 = _bind_buf;
        let _tmp$4 = 0;
        while (true) {
          const _$2 = _tmp$4;
          if (_$2 < _bind$7) {
            const field = _bind$8[_$2];
            const _bind$9 = _M0MPB3Map3getGsRPC14json4JsonE(a, field);
            if (_bind$9 === undefined) {
            } else {
              const _Some = _bind$9;
              const _v = _Some;
              _M0MPB3Map3setGsRPC14json4JsonE(item, field, _v);
            }
            _tmp$4 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(restored_atts, new _M0DTPC14json4Json6Object(item));
        const _bind$9 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(a, "id");
        if (_bind$9 === undefined) {
        } else {
          const _Some = _bind$9;
          const _id = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(restored_ids, new _M0DTPC14json4Json6String(_id));
        }
        _tmp$3 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const ops = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    if (only.insert_text.length > 0 || restored_atts.len > 0) {
      const _bind$6 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(win, "recalledCarrierBlockId");
      if (_bind$6 === undefined) {
        const _bind$7 = [];
        const op = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
        const _p = "append";
        _M0MPB3Map3setGsRPC14json4JsonE(op, "kind", new _M0DTPC14json4Json6String(_p));
        const _p$2 = only.insert_text;
        _M0MPB3Map3setGsRPC14json4JsonE(op, "body", new _M0DTPC14json4Json6String(_p$2));
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(ops, new _M0DTPC14json4Json6Object(op));
      } else {
        const _Some = _bind$6;
        const _rc = _Some;
        if (has_clear_proof_prefix && clear_proof_prefix.length > 0) {
          const _bind$7 = [];
          const op = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
          const _p = "restore";
          _M0MPB3Map3setGsRPC14json4JsonE(op, "kind", new _M0DTPC14json4Json6String(_p));
          _M0MPB3Map3setGsRPC14json4JsonE(op, "chunkId", new _M0DTPC14json4Json6String(_rc));
          const _p$2 = only.insert_text;
          _M0MPB3Map3setGsRPC14json4JsonE(op, "nextBody", new _M0DTPC14json4Json6String(_p$2));
          const _p$3 = `${clear_proof_prefix}:${_rc}`;
          _M0MPB3Map3setGsRPC14json4JsonE(op, "transactionClearProofOpId", new _M0DTPC14json4Json6String(_p$3));
          if (restored_atts.len > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(op, "nextAttachments", new _M0DTPC14json4Json5Array(restored_atts));
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(ops, new _M0DTPC14json4Json6Object(op));
        } else {
          const _bind$7 = [];
          const op = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
          const _p = "append";
          _M0MPB3Map3setGsRPC14json4JsonE(op, "kind", new _M0DTPC14json4Json6String(_p));
          const _p$2 = only.insert_text;
          _M0MPB3Map3setGsRPC14json4JsonE(op, "body", new _M0DTPC14json4Json6String(_p$2));
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(ops, new _M0DTPC14json4Json6Object(op));
        }
      }
    }
    const _bind$6 = [];
    const inv = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
    const _p = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(inv, "from", new _M0DTPC14json4Json6Number(0, _p));
    const _p$2 = only.insert_text.length + 0;
    const _p$3 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(inv, "to", new _M0DTPC14json4Json6Number(_p$2, _p$3));
    const _p$4 = only.insert_text;
    _M0MPB3Map3setGsRPC14json4JsonE(inv, "expectedText", new _M0DTPC14json4Json6String(_p$4));
    const _p$5 = "";
    _M0MPB3Map3setGsRPC14json4JsonE(inv, "restoreText", new _M0DTPC14json4Json6String(_p$5));
    if (restored_ids.len > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(inv, "removeAttachmentIds", new _M0DTPC14json4Json5Array(restored_ids));
    }
    const _bind$7 = [];
    const plan = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(plan, "ok", _M0DTPC14json4Json4True__);
    const _p$6 = "replace_range";
    _M0MPB3Map3setGsRPC14json4JsonE(plan, "mode", new _M0DTPC14json4Json6String(_p$6));
    _M0MPB3Map3setGsRPC14json4JsonE(plan, "operations", new _M0DTPC14json4Json5Array(ops));
    const _p$7 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(plan, "appliedStart", new _M0DTPC14json4Json6Number(0, _p$7));
    const _p$8 = only.insert_text.length + 0;
    const _p$9 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(plan, "appliedEnd", new _M0DTPC14json4Json6Number(_p$8, _p$9));
    const _p$10 = only.insert_text.length + 0;
    const _p$11 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(plan, "totalChars", new _M0DTPC14json4Json6Number(_p$10, _p$11));
    const _p$12 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(inv)], 1);
    _M0MPB3Map3setGsRPC14json4JsonE(plan, "inverseEdits", new _M0DTPC14json4Json5Array(_p$12));
    const _bind$8 = [];
    const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
    const _p$13 = "done";
    _M0MPB3Map3setGsRPC14json4JsonE(out, "stage", new _M0DTPC14json4Json6String(_p$13));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "plan", new _M0DTPC14json4Json6Object(plan));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
  }
  let check_cursor = 0;
  let projected_out = 0;
  const inv_list = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = sorted.len;
  const _bind$3 = sorted.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$2) {
      const e = _bind$3[_];
      if (e.from < 0 || (e.to < e.from || e.to > total_chars)) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors15plan__err__json("window_mismatch", "Edit range is out of bounds for document window.");
      }
      if (e.from < check_cursor) {
        return _M0FP37xmatrix8hub__mbt15doc__connectors15plan__err__json("overlapping_spans", "Overlapping edit spans on the same document are refused.");
      }
      const actual_slice = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(doc_text, e.from, e.to);
      const _bind$4 = e.expected_text;
      if (_bind$4 === undefined) {
      } else {
        const _Some = _bind$4;
        const _exp = _Some;
        if (!(actual_slice === _exp)) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors15plan__err__json("revision_conflict", "Document text changed inside the selected range.");
        }
      }
      projected_out = projected_out + (e.from - check_cursor | 0) | 0;
      const _bind$5 = [];
      const inv = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
      const _p = projected_out + 0;
      const _p$2 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(inv, "from", new _M0DTPC14json4Json6Number(_p, _p$2));
      const _p$3 = (projected_out + e.insert_text.length | 0) + 0;
      const _p$4 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(inv, "to", new _M0DTPC14json4Json6Number(_p$3, _p$4));
      const _p$5 = e.insert_text;
      _M0MPB3Map3setGsRPC14json4JsonE(inv, "expectedText", new _M0DTPC14json4Json6String(_p$5));
      _M0MPB3Map3setGsRPC14json4JsonE(inv, "restoreText", new _M0DTPC14json4Json6String(actual_slice));
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(inv_list, new _M0DTPC14json4Json6Object(inv));
      projected_out = projected_out + e.insert_text.length | 0;
      check_cursor = e.to;
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const groups = new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors9PlanGroupE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const ei = _tmp$3;
    if (ei < sorted.len) {
      if (ei < 0 || ei >= sorted.len) {
        $panic();
      }
      const e = sorted.buf[ei];
      let first_idx = 0;
      let _tmp$4 = 0;
      while (true) {
        const i = _tmp$4;
        if (i < chunks.len) {
          if (i < 0 || i >= chunks.len) {
            $panic();
          }
          if (chunks.buf[i].start <= e.from) {
            first_idx = i;
          } else {
            break;
          }
          _tmp$4 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let last_idx = chunks.len - 1 | 0;
      let _tmp$5 = first_idx;
      while (true) {
        const j = _tmp$5;
        if (j < chunks.len) {
          const _tmp$6 = e.to;
          if (j < 0 || j >= chunks.len) {
            $panic();
          }
          if (_tmp$6 <= chunks.buf[j].end) {
            last_idx = j;
            break;
          }
          _tmp$5 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let _tmp$6 = first_idx;
      while (true) {
        const c = _tmp$6;
        if (c <= last_idx) {
          if (c < 0 || c >= chunks.len) {
            $panic();
          }
          if (!chunks.buf[c].editable) {
            return _M0FP37xmatrix8hub__mbt15doc__connectors15plan__err__json("document_readonly", "Selected range spans a read-only block that cannot be modified.");
          }
          _tmp$6 = c + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const glen = groups.len;
      let _tmp$7;
      if (glen > 0) {
        const _tmp$8 = first_idx;
        const _bind$4 = glen - 1 | 0;
        if (_bind$4 < 0 || _bind$4 >= groups.len) {
          $panic();
        }
        _tmp$7 = _tmp$8 <= groups.buf[_bind$4].last_idx;
      } else {
        _tmp$7 = false;
      }
      if (_tmp$7) {
        const _bind$4 = glen - 1 | 0;
        if (_bind$4 < 0 || _bind$4 >= groups.len) {
          $panic();
        }
        const prev = groups.buf[_bind$4];
        if (last_idx > prev.last_idx) {
          prev.last_idx = last_idx;
        }
        _M0MPC15array5Array4pushGiE(prev.edits, ei);
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(groups, new _M0TP37xmatrix8hub__mbt15doc__connectors9PlanGroup(first_idx, last_idx, new _M0TPB5ArrayGiE([ei], 1), "", 0));
      }
      _tmp$3 = ei + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = groups.len;
  const _bind$5 = groups.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$4) {
      const g = _bind$5[_];
      const _bind$6 = _M0FP37xmatrix8hub__mbt15doc__connectors30compute__group__body__internal(doc_text, chunks, g.first_idx, g.last_idx, sorted, g.edits, new _M0TPB5ArrayGUiRPB3MapGiiEEE([], 0));
      const _mb = _bind$6._0;
      const _fo = _bind$6._1;
      g.merged_body = _mb;
      g.first_edit_offset = _fo;
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const sorted_json = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$6 = sorted.len;
  const _bind$7 = sorted.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$6) {
      const e = _bind$7[_];
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(sorted_json, e.raw_json);
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$8 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
  const _p = "groups";
  _M0MPB3Map3setGsRPC14json4JsonE(out, "stage", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "sortedEdits", new _M0DTPC14json4Json5Array(sorted_json));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "inverseEdits", new _M0DTPC14json4Json5Array(inv_list));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "groups", _M0FP37xmatrix8hub__mbt15doc__connectors21encode__groups__state(groups));
  const _bind$9 = _M0FP37xmatrix8hub__mbt15doc__connectors23find__expand__candidate(chunks, groups, sorted, total_chars);
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _cand = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "expandCandidate", _cand);
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors38plan__range__edits__expand__step__json(window_json, sorted_edits_json, groups_json, gi, expand_left, expand_right) {
  let win;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(window_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          win = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "{}";
  }
  const _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(win, "view");
  const _bind = [];
  const view = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const doc_text = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(view, "text"), "");
  const total_chars = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(view, "totalChars"), 0));
  const chunks = _M0FP37xmatrix8hub__mbt15doc__connectors19parse__plan__chunks(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(win, "chunks"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
  let _tmp$2;
  _L$2: {
    _L$3: {
      const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(sorted_edits_json);
      if (_bind$2 === undefined) {
        break _L$3;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          _tmp$2 = _Array._0;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    _tmp$2 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  const sorted = _M0FP37xmatrix8hub__mbt15doc__connectors18parse__plan__edits(_tmp$2);
  let _tmp$3;
  _L$3: {
    _L$4: {
      const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(groups_json);
      if (_bind$2 === undefined) {
        break _L$4;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          _tmp$3 = _Array._0;
        } else {
          break _L$4;
        }
      }
      break _L$3;
    }
    _tmp$3 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  const groups = _M0FP37xmatrix8hub__mbt15doc__connectors21decode__groups__state(_tmp$3);
  if (gi >= 0 && gi < groups.len) {
    if (gi < 0 || gi >= groups.len) {
      $panic();
    }
    const g = groups.buf[gi];
    if (expand_left) {
      const new_first = g.first_idx - 1 | 0;
      let _tmp$4;
      if (gi > 0) {
        const _bind$2 = gi - 1 | 0;
        if (_bind$2 < 0 || _bind$2 >= groups.len) {
          $panic();
        }
        _tmp$4 = groups.buf[_bind$2].last_idx >= new_first;
      } else {
        _tmp$4 = false;
      }
      if (_tmp$4) {
        const _bind$2 = gi - 1 | 0;
        if (_bind$2 < 0 || _bind$2 >= groups.len) {
          $panic();
        }
        const prev = groups.buf[_bind$2];
        const _bind$3 = g.edits;
        const _bind$4 = _bind$3.len;
        const _bind$5 = _bind$3.buf;
        let _tmp$5 = 0;
        while (true) {
          const _ = _tmp$5;
          if (_ < _bind$4) {
            const ei = _bind$5[_];
            _M0MPC15array5Array4pushGiE(prev.edits, ei);
            _tmp$5 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        prev.last_idx = g.last_idx;
        const _bind$6 = _M0FP37xmatrix8hub__mbt15doc__connectors30compute__group__body__internal(doc_text, chunks, prev.first_idx, prev.last_idx, sorted, prev.edits, new _M0TPB5ArrayGUiRPB3MapGiiEEE([], 0));
        const _mb = _bind$6._0;
        const _fo = _bind$6._1;
        prev.merged_body = _mb;
        prev.first_edit_offset = _fo;
        _M0MPC15array5Array6removeGRP37xmatrix8hub__mbt15doc__connectors9PlanGroupE(groups, gi);
      } else {
        g.first_idx = new_first;
        const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors30compute__group__body__internal(doc_text, chunks, g.first_idx, g.last_idx, sorted, g.edits, new _M0TPB5ArrayGUiRPB3MapGiiEEE([], 0));
        const _mb = _bind$2._0;
        const _fo = _bind$2._1;
        g.merged_body = _mb;
        g.first_edit_offset = _fo;
      }
    } else {
      if (expand_right) {
        const new_last = g.last_idx + 1 | 0;
        let _tmp$4;
        if ((gi + 1 | 0) < groups.len) {
          const _bind$2 = gi + 1 | 0;
          if (_bind$2 < 0 || _bind$2 >= groups.len) {
            $panic();
          }
          _tmp$4 = groups.buf[_bind$2].first_idx <= new_last;
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          const _bind$2 = gi + 1 | 0;
          if (_bind$2 < 0 || _bind$2 >= groups.len) {
            $panic();
          }
          const next = groups.buf[_bind$2];
          const _bind$3 = next.edits;
          const _bind$4 = _bind$3.len;
          const _bind$5 = _bind$3.buf;
          let _tmp$5 = 0;
          while (true) {
            const _ = _tmp$5;
            if (_ < _bind$4) {
              const ei = _bind$5[_];
              _M0MPC15array5Array4pushGiE(g.edits, ei);
              _tmp$5 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          g.last_idx = next.last_idx;
          const _bind$6 = _M0FP37xmatrix8hub__mbt15doc__connectors30compute__group__body__internal(doc_text, chunks, g.first_idx, g.last_idx, sorted, g.edits, new _M0TPB5ArrayGUiRPB3MapGiiEEE([], 0));
          const _mb = _bind$6._0;
          const _fo = _bind$6._1;
          g.merged_body = _mb;
          g.first_edit_offset = _fo;
          _M0MPC15array5Array6removeGRP37xmatrix8hub__mbt15doc__connectors9PlanGroupE(groups, gi + 1 | 0);
        } else {
          g.last_idx = new_last;
          const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors30compute__group__body__internal(doc_text, chunks, g.first_idx, g.last_idx, sorted, g.edits, new _M0TPB5ArrayGUiRPB3MapGiiEEE([], 0));
          const _mb = _bind$2._0;
          const _fo = _bind$2._1;
          g.merged_body = _mb;
          g.first_edit_offset = _fo;
        }
      }
    }
  }
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "groups", _M0FP37xmatrix8hub__mbt15doc__connectors21encode__groups__state(groups));
  const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors23find__expand__candidate(chunks, groups, sorted, total_chars);
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _cand = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "expandCandidate", _cand);
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors34plan__range__edits__finalize__json(window_json, sorted_edits_json, inverse_edits_json, groups_json, single_slices_json) {
  let win;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(window_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          win = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return _M0FP37xmatrix8hub__mbt15doc__connectors15plan__err__json("target_not_found", "Document window is empty.");
  }
  const _tmp = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(win, "view");
  const _bind = [];
  const view = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const doc_text = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(view, "text"), "");
  const total_chars = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(view, "totalChars"), 0));
  const chunks = _M0FP37xmatrix8hub__mbt15doc__connectors19parse__plan__chunks(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(win, "chunks"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
  let _tmp$2;
  _L$2: {
    _L$3: {
      const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(sorted_edits_json);
      if (_bind$2 === undefined) {
        break _L$3;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          _tmp$2 = _Array._0;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    _tmp$2 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  const sorted = _M0FP37xmatrix8hub__mbt15doc__connectors18parse__plan__edits(_tmp$2);
  let _tmp$3;
  _L$3: {
    _L$4: {
      const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(groups_json);
      if (_bind$2 === undefined) {
        break _L$4;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          _tmp$3 = _Array._0;
        } else {
          break _L$4;
        }
      }
      break _L$3;
    }
    _tmp$3 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  const groups = _M0FP37xmatrix8hub__mbt15doc__connectors21decode__groups__state(_tmp$3);
  let inv_raw;
  _L$4: {
    _L$5: {
      const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(inverse_edits_json);
      if (_bind$2 === undefined) {
        break _L$5;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          inv_raw = _Array._0;
        } else {
          break _L$5;
        }
      }
      break _L$4;
    }
    inv_raw = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  const invs = new _M0TPB5ArrayGRP37xmatrix8hub__mbt15doc__connectors11PlanInvEditE([], 0);
  const _bind$2 = inv_raw.len;
  const _bind$3 = inv_raw.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _im = _Object._0;
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(invs, new _M0TP37xmatrix8hub__mbt15doc__connectors11PlanInvEdit(_M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_im, "from"), 0)), _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_im, "to"), 0)), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_im, "expectedText"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_im, "restoreText"), ""), undefined, undefined));
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = [];
  const single_slices = _M0MPB3Map3MapGiUiiEE(new _M0TPB9ArrayViewGUiUiiEEE(_bind$4, 0, 0), undefined);
  const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(single_slices_json);
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _sm = _Object._0;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_sm);
      while (true) {
        const _bind$6 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$6 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$6;
          const _x$2 = _Some$2;
          const _k = _x$2._0;
          const _v = _x$2._1;
          const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__int64__strict(_k);
          if (_bind$7 === undefined) {
          } else {
            const _Some$3 = _bind$7;
            const _gi_i64 = _Some$3;
            if (_v.$tag === 6) {
              const _Object$2 = _v;
              const _vm = _Object$2._0;
              const ls = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_vm, "localStart"), 0));
              const le = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_vm, "localEnd"), 0));
              _M0MPB3Map3setGiUiiEE(single_slices, Number(BigInt.asIntN(32, _gi_i64)) | 0, { _0: ls, _1: le });
            }
          }
          continue;
        }
      }
    }
  }
  const operations = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let clears_entire = false;
  let cleared_anchor = undefined;
  let slot_delta = 0;
  let caret_chunk_id = undefined;
  let caret_body_len = 0;
  let caret_offset = 0;
  let caret_doc_pos = 0;
  let _tmp$5 = 0;
  while (true) {
    const gi = _tmp$5;
    if (gi < groups.len) {
      _L$5: {
        if (gi < 0 || gi >= groups.len) {
          $panic();
        }
        const g = groups.buf[gi];
        const _bind$6 = g.first_idx;
        if (_bind$6 < 0 || _bind$6 >= chunks.len) {
          $panic();
        }
        const first_chunk = chunks.buf[_bind$6];
        const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors25compute__group__att__plan(chunks, g.first_idx, g.last_idx, sorted, g.edits);
        let att_plan;
        if (_bind$7 === undefined) {
          return _M0FP37xmatrix8hub__mbt15doc__connectors15plan__err__json("revision_conflict", "Selected attachments changed.");
        } else {
          const _Some = _bind$7;
          att_plan = _Some;
        }
        let cursor = first_chunk.start;
        let _tmp$6 = 0;
        while (true) {
          const j = _tmp$6;
          if (j < g.edits.len) {
            const _bind$8 = g.edits;
            if (j < 0 || j >= _bind$8.len) {
              $panic();
            }
            const ei = _bind$8.buf[j];
            if (ei < 0 || ei >= sorted.len) {
              $panic();
            }
            const edit = sorted.buf[ei];
            if (ei < 0 || ei >= invs.len) {
              $panic();
            }
            const inv = invs.buf[ei];
            slot_delta = (slot_delta + _M0FP37xmatrix8hub__mbt15doc__connectors21read__remapped__slice(doc_text, chunks, cursor, edit.from, att_plan.after_maps).length | 0) - (edit.from - cursor | 0) | 0;
            inv.from = inv.from + slot_delta | 0;
            inv.to = inv.to + slot_delta | 0;
            inv.restore_text = _M0FP37xmatrix8hub__mbt15doc__connectors21read__remapped__slice(doc_text, chunks, edit.from, edit.to, att_plan.before_maps);
            if (j === 0 && att_plan.removed.len > 0) {
              inv.restore_atts = att_plan.removed;
            }
            if (j === 0 && att_plan.restored.len > 0) {
              const rids = new _M0TPB5ArrayGsE([], 0);
              const _bind$9 = att_plan.restored;
              const _bind$10 = _bind$9.len;
              const _bind$11 = _bind$9.buf;
              let _tmp$7 = 0;
              while (true) {
                const _ = _tmp$7;
                if (_ < _bind$10) {
                  const ra = _bind$11[_];
                  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(rids, _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(ra, "id"), ""));
                  _tmp$7 = _ + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              inv.remove_att_ids = rids;
            }
            cursor = edit.to;
            _tmp$6 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$8 = g.last_idx;
        if (_bind$8 < 0 || _bind$8 >= chunks.len) {
          $panic();
        }
        const span_end = chunks.buf[_bind$8].end;
        slot_delta = (slot_delta + _M0FP37xmatrix8hub__mbt15doc__connectors21read__remapped__slice(doc_text, chunks, cursor, span_end, att_plan.after_maps).length | 0) - (span_end - cursor | 0) | 0;
        const group_retains_att = att_plan.kept.len > 0 || _M0FP37xmatrix8hub__mbt15doc__connectors23group__has__opaque__att(chunks, g.first_idx, g.last_idx);
        let _bind$9;
        if (att_plan.after_maps.len > 0) {
          _bind$9 = _M0FP37xmatrix8hub__mbt15doc__connectors30compute__group__body__internal(doc_text, chunks, g.first_idx, g.last_idx, sorted, g.edits, att_plan.after_maps);
        } else {
          if (g.first_idx === g.last_idx && g.edits.len === 1) {
            const _bind$10 = _M0MPB3Map3getGiUiiEE(single_slices, gi);
            if (_bind$10 === undefined) {
              _bind$9 = { _0: g.merged_body, _1: g.first_edit_offset };
            } else {
              const _Some = _bind$10;
              const _x = _Some;
              const _ls = _x._0;
              const _le = _x._1;
              const _bind$11 = g.edits;
              if (0 >= _bind$11.len) {
                $panic();
              }
              const _bind$12 = _bind$11.buf[0];
              if (_bind$12 < 0 || _bind$12 >= sorted.len) {
                $panic();
              }
              const only = sorted.buf[_bind$12];
              const prefix = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(first_chunk.body, 0, _ls);
              const suffix = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(first_chunk.body, _le, first_chunk.body.length);
              _bind$9 = { _0: `${prefix}${only.insert_text}${suffix}`, _1: prefix.length + only.insert_text.length | 0 };
            }
          } else {
            _bind$9 = { _0: g.merged_body, _1: g.first_edit_offset };
          }
        }
        const _final_body = _bind$9._0;
        const _first_edit_off = _bind$9._1;
        if (_final_body.length === 0 && !group_retains_att) {
          if (g.first_idx === 0 && g.last_idx === (chunks.len - 1 | 0)) {
            clears_entire = true;
            cleared_anchor = first_chunk.chunk_id;
          }
          let _tmp$7 = g.first_idx;
          while (true) {
            const c = _tmp$7;
            if (c <= g.last_idx) {
              if (c < 0 || c >= chunks.len) {
                $panic();
              }
              const ch = chunks.buf[c];
              const _bind$10 = [];
              const op = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
              const _p = "recall";
              _M0MPB3Map3setGsRPC14json4JsonE(op, "kind", new _M0DTPC14json4Json6String(_p));
              const _p$2 = ch.chunk_id;
              _M0MPB3Map3setGsRPC14json4JsonE(op, "chunkId", new _M0DTPC14json4Json6String(_p$2));
              if (ch.has_attachments) {
                _M0MPB3Map3setGsRPC14json4JsonE(op, "clearAttachments", _M0DTPC14json4Json4True__);
              }
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(operations, new _M0DTPC14json4Json6Object(op));
              _tmp$7 = c + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          break _L$5;
        }
        const carrier_atts_changed = att_plan.any_touched || att_plan.kept.len !== first_chunk.attachments.len;
        let _tmp$7;
        const _p = first_chunk.body;
        if (!(_final_body === _p)) {
          _tmp$7 = true;
        } else {
          _tmp$7 = carrier_atts_changed;
        }
        if (_tmp$7) {
          const _bind$10 = [];
          const op = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
          const _p$2 = "edit";
          _M0MPB3Map3setGsRPC14json4JsonE(op, "kind", new _M0DTPC14json4Json6String(_p$2));
          const _p$3 = first_chunk.chunk_id;
          _M0MPB3Map3setGsRPC14json4JsonE(op, "chunkId", new _M0DTPC14json4Json6String(_p$3));
          const _p$4 = first_chunk.body;
          _M0MPB3Map3setGsRPC14json4JsonE(op, "previousBody", new _M0DTPC14json4Json6String(_p$4));
          _M0MPB3Map3setGsRPC14json4JsonE(op, "nextBody", new _M0DTPC14json4Json6String(_final_body));
          if (carrier_atts_changed) {
            const ka = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
            const _bind$11 = att_plan.kept;
            const _bind$12 = _bind$11.len;
            const _bind$13 = _bind$11.buf;
            let _tmp$8 = 0;
            while (true) {
              const _ = _tmp$8;
              if (_ < _bind$12) {
                const a = _bind$13[_];
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(ka, new _M0DTPC14json4Json6Object(a));
                _tmp$8 = _ + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            _M0MPB3Map3setGsRPC14json4JsonE(op, "nextAttachments", new _M0DTPC14json4Json5Array(ka));
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(operations, new _M0DTPC14json4Json6Object(op));
        }
        if (gi === 0 && _final_body.length > 0) {
          caret_chunk_id = first_chunk.chunk_id;
          caret_body_len = _final_body.length;
          caret_offset = _first_edit_off;
          if (0 >= invs.len) {
            $panic();
          }
          caret_doc_pos = invs.buf[0].to;
        }
        let _tmp$8 = g.first_idx + 1 | 0;
        while (true) {
          const c = _tmp$8;
          if (c <= g.last_idx) {
            if (c < 0 || c >= chunks.len) {
              $panic();
            }
            const sub = chunks.buf[c];
            const has_opaque_sub = sub.has_attachments && sub.attachments.len === 0;
            if (has_opaque_sub) {
              const _bind$10 = [];
              const op = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
              const _p$2 = "edit";
              _M0MPB3Map3setGsRPC14json4JsonE(op, "kind", new _M0DTPC14json4Json6String(_p$2));
              const _p$3 = sub.chunk_id;
              _M0MPB3Map3setGsRPC14json4JsonE(op, "chunkId", new _M0DTPC14json4Json6String(_p$3));
              const _p$4 = sub.body;
              _M0MPB3Map3setGsRPC14json4JsonE(op, "previousBody", new _M0DTPC14json4Json6String(_p$4));
              const _p$5 = "";
              _M0MPB3Map3setGsRPC14json4JsonE(op, "nextBody", new _M0DTPC14json4Json6String(_p$5));
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(operations, new _M0DTPC14json4Json6Object(op));
            } else {
              const _bind$10 = [];
              const op = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
              const _p$2 = "recall";
              _M0MPB3Map3setGsRPC14json4JsonE(op, "kind", new _M0DTPC14json4Json6String(_p$2));
              const _p$3 = sub.chunk_id;
              _M0MPB3Map3setGsRPC14json4JsonE(op, "chunkId", new _M0DTPC14json4Json6String(_p$3));
              if (sub.has_attachments) {
                _M0MPB3Map3setGsRPC14json4JsonE(op, "clearAttachments", _M0DTPC14json4Json4True__);
              }
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(operations, new _M0DTPC14json4Json6Object(op));
            }
            _tmp$8 = c + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        break _L$5;
      }
      _tmp$5 = gi + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let total_delta = slot_delta;
  const _bind$6 = sorted.len;
  const _bind$7 = sorted.buf;
  let _tmp$6 = 0;
  while (true) {
    const _ = _tmp$6;
    if (_ < _bind$6) {
      const e = _bind$7[_];
      total_delta = (total_delta + e.insert_text.length | 0) - (e.to - e.from | 0) | 0;
      _tmp$6 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const next_total_raw = total_chars + total_delta | 0;
  const next_total_chars = next_total_raw > 0 ? next_total_raw : 0;
  const invs_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$8 = invs.len;
  const _bind$9 = invs.buf;
  let _tmp$7 = 0;
  while (true) {
    const _ = _tmp$7;
    if (_ < _bind$8) {
      const inv = _bind$9[_];
      const _bind$10 = [];
      const im = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
      const _p = inv.from + 0;
      const _p$2 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(im, "from", new _M0DTPC14json4Json6Number(_p, _p$2));
      const _p$3 = inv.to + 0;
      const _p$4 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(im, "to", new _M0DTPC14json4Json6Number(_p$3, _p$4));
      const _p$5 = inv.expected_text;
      _M0MPB3Map3setGsRPC14json4JsonE(im, "expectedText", new _M0DTPC14json4Json6String(_p$5));
      const _p$6 = inv.restore_text;
      _M0MPB3Map3setGsRPC14json4JsonE(im, "restoreText", new _M0DTPC14json4Json6String(_p$6));
      const _bind$11 = inv.remove_att_ids;
      if (_bind$11 === undefined) {
      } else {
        const _Some = _bind$11;
        const _rids = _Some;
        const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind$12 = _rids.len;
        const _bind$13 = _rids.buf;
        let _tmp$8 = 0;
        while (true) {
          const _$2 = _tmp$8;
          if (_$2 < _bind$12) {
            const id = _bind$13[_$2];
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, new _M0DTPC14json4Json6String(id));
            _tmp$8 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(im, "removeAttachmentIds", new _M0DTPC14json4Json5Array(arr));
      }
      const _bind$12 = inv.restore_atts;
      if (_bind$12 === undefined) {
      } else {
        const _Some = _bind$12;
        const _ratts = _Some;
        const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind$13 = _ratts.len;
        const _bind$14 = _ratts.buf;
        let _tmp$8 = 0;
        while (true) {
          const _$2 = _tmp$8;
          if (_$2 < _bind$13) {
            const a = _bind$14[_$2];
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(arr, new _M0DTPC14json4Json6Object(a));
            _tmp$8 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(im, "restoreAttachments", new _M0DTPC14json4Json5Array(arr));
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(invs_out, new _M0DTPC14json4Json6Object(im));
      _tmp$7 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const sorted_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$10 = sorted.len;
  const _bind$11 = sorted.buf;
  let _tmp$8 = 0;
  while (true) {
    const _ = _tmp$8;
    if (_ < _bind$10) {
      const e = _bind$11[_];
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(sorted_out, e.raw_json);
      _tmp$8 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$12 = [];
  const plan = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$12, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(plan, "ok", _M0DTPC14json4Json4True__);
  const _p = "replace_range";
  _M0MPB3Map3setGsRPC14json4JsonE(plan, "mode", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(plan, "operations", new _M0DTPC14json4Json5Array(operations));
  if (0 >= invs.len) {
    $panic();
  }
  const _p$2 = invs.buf[0].from + 0;
  const _p$3 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(plan, "appliedStart", new _M0DTPC14json4Json6Number(_p$2, _p$3));
  if (0 >= invs.len) {
    $panic();
  }
  const _p$4 = invs.buf[0].to + 0;
  const _p$5 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(plan, "appliedEnd", new _M0DTPC14json4Json6Number(_p$4, _p$5));
  const _p$6 = next_total_chars + 0;
  const _p$7 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(plan, "totalChars", new _M0DTPC14json4Json6Number(_p$6, _p$7));
  if (clears_entire) {
    _M0MPB3Map3setGsRPC14json4JsonE(plan, "clearsEntireWindow", _M0DTPC14json4Json4True__);
  }
  const _bind$13 = cleared_anchor;
  if (_bind$13 === undefined) {
  } else {
    const _Some = _bind$13;
    const _ca = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(plan, "clearedAnchorBlockId", new _M0DTPC14json4Json6String(_ca));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(plan, "forwardEdits", new _M0DTPC14json4Json5Array(sorted_out));
  _M0MPB3Map3setGsRPC14json4JsonE(plan, "inverseEdits", new _M0DTPC14json4Json5Array(invs_out));
  const _bind$14 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$14, 0, 0), undefined);
  const _p$8 = "done";
  _M0MPB3Map3setGsRPC14json4JsonE(out, "stage", new _M0DTPC14json4Json6String(_p$8));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "plan", new _M0DTPC14json4Json6Object(plan));
  const _bind$15 = caret_chunk_id;
  if (_bind$15 === undefined) {
  } else {
    const _Some = _bind$15;
    const _cid = _Some;
    const _bind$16 = [];
    const cc = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$16, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(cc, "chunkId", new _M0DTPC14json4Json6String(_cid));
    const _p$9 = caret_body_len + 0;
    const _p$10 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(cc, "bodyLength", new _M0DTPC14json4Json6Number(_p$9, _p$10));
    const _p$11 = caret_offset + 0;
    const _p$12 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(cc, "offset", new _M0DTPC14json4Json6Number(_p$11, _p$12));
    const _p$13 = caret_doc_pos + 0;
    const _p$14 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(cc, "docPos", new _M0DTPC14json4Json6Number(_p$13, _p$14));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "caretCandidate", new _M0DTPC14json4Json6Object(cc));
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors29truncate__comment__quote__mbt(text) {
  const sliced = text.length > 4000 ? _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(text, 0, 4000) : text;
  const slen = sliced.length;
  if (slen > 0) {
    const _p = slen - 1 | 0;
    const last = _p >>> 0 < sliced.length ? sliced.charCodeAt(_p) : $oob();
    if (last >= 55296 && last <= 56319) {
      return _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(sliced, 0, slen - 1 | 0);
    }
  }
  return sliced;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors23parse__ymd__day__number(date) {
  if (date.length !== 10 || ((4 >>> 0 < date.length ? date.charCodeAt(4) : $oob()) !== 45 || (7 >>> 0 < date.length ? date.charCodeAt(7) : $oob()) !== 45)) {
    return undefined;
  }
  _L: {
    const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(date, 0, 4);
    const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(date, 5, 2);
    const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors20parse__fixed__digits(date, 8, 2);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _year = _Some;
      if (_bind$2 === undefined) {
        break _L;
      } else {
        const _Some$2 = _bind$2;
        const _month = _Some$2;
        if (_bind$3 === undefined) {
          break _L;
        } else {
          const _Some$3 = _bind$3;
          const _day = _Some$3;
          if (_month < 1 || (_month > 12 || (_day < 1 || _day > 31))) {
            return undefined;
          }
          return _M0FP37xmatrix8hub__mbt15doc__connectors17days__from__civil(_year, _month, _day);
        }
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors33admin__activity__utc__window__mbt(now_ms, days) {
  if (!_M0FP37xmatrix8hub__mbt15doc__connectors18is__finite__double(now_ms) || (Math.abs(now_ms) > 8.64e+15 || (!_M0FP37xmatrix8hub__mbt15doc__connectors21is__safe__int__double(days) || days < 1))) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors33admin__activity__utc__window__mbtN6recordS6677;
  }
  const today_day = _M0MPC16double6Double7to__int(_M0MPC16double6Double5floor(now_ms / 86400000));
  const d = _M0MPC16double6Double7to__int(days);
  const first_day_num = today_day - (d - 1 | 0) | 0;
  const next_day_num = today_day + 1 | 0;
  const first_day = _M0FP37xmatrix8hub__mbt15doc__connectors23format__ymd__from__days(first_day_num);
  const last_day = _M0FP37xmatrix8hub__mbt15doc__connectors23format__ymd__from__days(today_day);
  const next_day = _M0FP37xmatrix8hub__mbt15doc__connectors23format__ymd__from__days(next_day_num);
  return new _M0TP37xmatrix8hub__mbt15doc__connectors25AdminActivityWindowResult(true, `${first_day}T00:00:00.000Z`, `${next_day}T00:00:00.000Z`, first_day, last_day);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors23admin__day__number__mbt(date) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors23parse__ymd__day__number(date);
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors23admin__day__number__mbtN6recordS6687;
  } else {
    const _Some = _bind;
    const _day = _Some;
    return new _M0TP37xmatrix8hub__mbt15doc__connectors20AdminDayNumberResult(true, _day);
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors22admin__day__after__mbt(date) {
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors23parse__ymd__day__number(date);
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt15doc__connectors22admin__day__after__mbtN6recordS6692;
  } else {
    const _Some = _bind;
    const _day = _Some;
    return new _M0TP37xmatrix8hub__mbt15doc__connectors19AdminDayAfterResult(true, _M0FP37xmatrix8hub__mbt15doc__connectors23format__ymd__from__days(_day + 1 | 0));
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors25empty__admin__totals__map() {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors19admin__totals__keys.len;
  const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors19admin__totals__keys.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const key = _bind$3[_];
      const _p = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(out, key, new _M0DTPC14json4Json6Number(0, _p));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt15doc__connectors36empty__admin__platform__totals__json() {
  const _p = _M0FP37xmatrix8hub__mbt15doc__connectors25empty__admin__totals__map();
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors21cover__active__window(counts, sorted_days, start, length, span) {
  let next = start;
  const end_limit = start + length | 0;
  const _bind = sorted_days.len;
  const _bind$2 = sorted_days.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const day = _bind$2[_];
      const from = day > next ? day : next;
      const to_raw = day + span | 0;
      const to = to_raw < end_limit ? to_raw : end_limit;
      let at = from;
      while (true) {
        if (at < to) {
          if (at >= start) {
            const _bind$3 = at - start | 0;
            const _bind$4 = at - start | 0;
            if (_bind$4 < 0 || _bind$4 >= counts.len) {
              $panic();
            }
            const _bind$5 = counts.buf[_bind$4] + 1 | 0;
            if (_bind$3 < 0 || _bind$3 >= counts.len) {
              $panic();
            }
            counts.buf[_bind$3] = _bind$5;
          }
          at = at + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if ((day + span | 0) > next) {
        next = day + span | 0;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors25with__active__users__json(overview_json, user_days_json) {
  let overview_obj;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(overview_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          overview_obj = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "";
  }
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(overview_obj, "activity");
  let activity;
  if (_bind === undefined) {
    return overview_json;
  } else {
    const _Some = _bind;
    activity = _Some;
  }
  if (activity.len === 0) {
    return overview_json;
  }
  if (0 >= activity.len) {
    $panic();
  }
  const _bind$2 = activity.buf[0];
  let first_date;
  if (_bind$2.$tag === 6) {
    const _Object = _bind$2;
    const _m = _Object._0;
    first_date = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_m, "date"), "");
  } else {
    first_date = "";
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors23parse__ymd__day__number(first_date);
  let start;
  if (_bind$3 === undefined) {
    return "ERR:admin activity date is invalid";
  } else {
    const _Some = _bind$3;
    start = _Some;
  }
  const length = activity.len;
  const daily = _M0MPC15array5Array4makeGiE(length, 0);
  const weekly = _M0MPC15array5Array4makeGiE(length, 0);
  const monthly = _M0MPC15array5Array4makeGiE(length, 0);
  const by_user_order = new _M0TPB5ArrayGsE([], 0);
  const _bind$4 = [];
  const by_user = _M0MPB3Map3MapGsRPB3MapGibEE(new _M0TPB9ArrayViewGUsRPB3MapGibEEE(_bind$4, 0, 0), undefined);
  const _bind$5 = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(user_days_json);
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _entries = _Array._0;
      const _bind$6 = _entries.len;
      const _bind$7 = _entries.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$6) {
          const entry = _bind$7[_];
          if (entry.$tag === 6) {
            const _Object = entry;
            const _em = _Object._0;
            const user_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_em, "userId"), "");
            const _bind$8 = _M0MPB3Map3getGsRPB3MapGibEE(by_user, user_id);
            let set;
            if (_bind$8 === undefined) {
              const _bind$9 = [];
              const s = _M0MPB3Map3MapGibE(new _M0TPB9ArrayViewGUibEE(_bind$9, 0, 0), undefined);
              _M0MPB3Map3setGsRPB3MapGibEE(by_user, user_id, s);
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(by_user_order, user_id);
              set = s;
            } else {
              const _Some$2 = _bind$8;
              set = _Some$2;
            }
            const _bind$9 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(_em, "days");
            if (_bind$9 === undefined) {
            } else {
              const _Some$2 = _bind$9;
              const _days_arr = _Some$2;
              const _bind$10 = _days_arr.len;
              const _bind$11 = _days_arr.buf;
              let _tmp$2 = 0;
              while (true) {
                const _$2 = _tmp$2;
                if (_$2 < _bind$10) {
                  const d_item = _bind$11[_$2];
                  if (d_item.$tag === 3) {
                    const _Number = d_item;
                    const _n = _Number._0;
                    _M0MPB3Map3setGibE(set, _M0MPC16double6Double7to__int(_n), true);
                  }
                  _tmp$2 = _$2 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            }
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const active_days_order = new _M0TPB5ArrayGsE([], 0);
  const _bind$6 = [];
  const active_days = _M0MPB3Map3MapGsRPB5ArrayGiEE(new _M0TPB9ArrayViewGUsRPB5ArrayGiEEE(_bind$6, 0, 0), undefined);
  const _bind$7 = by_user_order.len;
  const _bind$8 = by_user_order.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$7) {
      const user_id = _bind$8[_];
      const _p = _M0MPB3Map3getGsRPB3MapGibEE(by_user, user_id);
      let day_set;
      if (_p === undefined) {
        day_set = $panic();
      } else {
        const _p$2 = _p;
        day_set = _p$2;
      }
      const sorted = new _M0TPB5ArrayGiE([], 0);
      const _it = _M0MPB3Map5iter2GibE(day_set);
      while (true) {
        const _bind$9 = _M0MPB5Iter24nextGibE(_it);
        if (_bind$9 === undefined) {
          break;
        } else {
          const _Some = _bind$9;
          const _x = _Some;
          const _day = _x._0;
          _M0MPC15array5Array4pushGiE(sorted, _day);
          continue;
        }
      }
      _M0MPC15array5Array4sortGiE(sorted);
      _M0FP37xmatrix8hub__mbt15doc__connectors21cover__active__window(daily, sorted, start, length, 1);
      _M0FP37xmatrix8hub__mbt15doc__connectors21cover__active__window(weekly, sorted, start, length, 7);
      _M0FP37xmatrix8hub__mbt15doc__connectors21cover__active__window(monthly, sorted, start, length, 30);
      const in_series = new _M0TPB5ArrayGiE([], 0);
      const _bind$9 = sorted.len;
      const _bind$10 = sorted.buf;
      let _tmp$2 = 0;
      while (true) {
        const _$2 = _tmp$2;
        if (_$2 < _bind$9) {
          const day = _bind$10[_$2];
          if (day >= start && day < (start + length | 0)) {
            _M0MPC15array5Array4pushGiE(in_series, day);
          }
          _tmp$2 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (in_series.len > 0) {
        _M0MPB3Map3setGsRPB5ArrayGiEE(active_days, user_id, in_series);
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(active_days_order, user_id);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const existing_users = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(overview_obj, "users"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$9 = [];
  const listed = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$9, 0, 0), undefined);
  const _bind$10 = existing_users.len;
  const _bind$11 = existing_users.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$10) {
      const u = _bind$11[_];
      if (u.$tag === 6) {
        const _Object = u;
        const _um = _Object._0;
        const _bind$12 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_um, "userId");
        if (_bind$12 === undefined) {
        } else {
          const _Some = _bind$12;
          const _uid = _Some;
          _M0MPB3Map3setGsbE(listed, _uid, true);
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const unlisted_ids = new _M0TPB5ArrayGsE([], 0);
  const _bind$12 = active_days_order.len;
  const _bind$13 = active_days_order.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$12) {
      const uid = _bind$13[_];
      if (!_M0MPB3Map8containsGsbE(listed, uid)) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(unlisted_ids, uid);
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = _M0FP37xmatrix8hub__mbt15doc__connectors16clone__json__map(overview_obj);
  const _bind$14 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(overview_obj, "totals");
  let totals_map;
  if (_bind$14 === undefined) {
    const _bind$15 = [];
    totals_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$15, 0, 0), undefined);
  } else {
    const _Some = _bind$14;
    const _tm = _Some;
    totals_map = _M0FP37xmatrix8hub__mbt15doc__connectors16clone__json__map(_tm);
  }
  const prev_users = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(totals_map, "users"), 0);
  const _p = prev_users + (unlisted_ids.len + 0);
  const _p$2 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(totals_map, "users", new _M0DTPC14json4Json6Number(_p, _p$2));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "totals", new _M0DTPC14json4Json6Object(totals_map));
  const next_activity = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$4 = 0;
  while (true) {
    const idx = _tmp$4;
    if (idx < length) {
      if (idx < 0 || idx >= activity.len) {
        $panic();
      }
      const _bind$15 = activity.buf[idx];
      let pt;
      if (_bind$15.$tag === 6) {
        const _Object = _bind$15;
        const _pm = _Object._0;
        pt = _M0FP37xmatrix8hub__mbt15doc__connectors16clone__json__map(_pm);
      } else {
        const _bind$16 = [];
        pt = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$16, 0, 0), undefined);
      }
      if (idx < 0 || idx >= daily.len) {
        $panic();
      }
      const _p$3 = daily.buf[idx] + 0;
      const _p$4 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(pt, "activeUsers", new _M0DTPC14json4Json6Number(_p$3, _p$4));
      if (idx < 0 || idx >= weekly.len) {
        $panic();
      }
      const _p$5 = weekly.buf[idx] + 0;
      const _p$6 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(pt, "activeUsers7d", new _M0DTPC14json4Json6Number(_p$5, _p$6));
      if (idx < 0 || idx >= monthly.len) {
        $panic();
      }
      const _p$7 = monthly.buf[idx] + 0;
      const _p$8 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(pt, "activeUsers30d", new _M0DTPC14json4Json6Number(_p$7, _p$8));
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(next_activity, new _M0DTPC14json4Json6Object(pt));
      _tmp$4 = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "activity", new _M0DTPC14json4Json5Array(next_activity));
  const next_users = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$15 = existing_users.len;
  const _bind$16 = existing_users.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$15) {
      const u = _bind$16[_];
      if (u.$tag === 6) {
        const _Object = u;
        const _um = _Object._0;
        const uid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_um, "userId"), "");
        const _bind$17 = _M0MPB3Map3getGsRPB5ArrayGiEE(active_days, uid);
        if (_bind$17 === undefined) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(next_users, u);
        } else {
          const _Some = _bind$17;
          const _days = _Some;
          const copy = _M0FP37xmatrix8hub__mbt15doc__connectors16clone__json__map(_um);
          const days_json = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          const _bind$18 = _days.len;
          const _bind$19 = _days.buf;
          let _tmp$6 = 0;
          while (true) {
            const _$2 = _tmp$6;
            if (_$2 < _bind$18) {
              const d = _bind$19[_$2];
              const _p$3 = d + 0;
              const _p$4 = undefined;
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(days_json, new _M0DTPC14json4Json6Number(_p$3, _p$4));
              _tmp$6 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          _M0MPB3Map3setGsRPC14json4JsonE(copy, "activeDays", new _M0DTPC14json4Json5Array(days_json));
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(next_users, new _M0DTPC14json4Json6Object(copy));
        }
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(next_users, u);
      }
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$17 = unlisted_ids.len;
  const _bind$18 = unlisted_ids.buf;
  let _tmp$6 = 0;
  while (true) {
    const _ = _tmp$6;
    if (_ < _bind$17) {
      const uid = _bind$18[_];
      const _p$3 = _M0MPB3Map3getGsRPB5ArrayGiEE(active_days, uid);
      let days;
      if (_p$3 === undefined) {
        days = $panic();
      } else {
        const _p$4 = _p$3;
        days = _p$4;
      }
      const days_json = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _bind$19 = days.len;
      const _bind$20 = days.buf;
      let _tmp$7 = 0;
      while (true) {
        const _$2 = _tmp$7;
        if (_$2 < _bind$19) {
          const d = _bind$20[_$2];
          const _p$4 = d + 0;
          const _p$5 = undefined;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(days_json, new _M0DTPC14json4Json6Number(_p$4, _p$5));
          _tmp$7 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind$21 = [];
      const row = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$21, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(row, "userId", new _M0DTPC14json4Json6String(uid));
      const _p$4 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(row, "spaces", new _M0DTPC14json4Json6Number(0, _p$4));
      const _p$5 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(row, "ownedSpaces", new _M0DTPC14json4Json6Number(0, _p$5));
      const _p$6 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(row, "agentRegistrations", new _M0DTPC14json4Json6Number(0, _p$6));
      const _p$7 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(row, "machines", new _M0DTPC14json4Json6Number(0, _p$7));
      const _p$8 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(row, "messages", new _M0DTPC14json4Json6Number(0, _p$8));
      _M0MPB3Map3setGsRPC14json4JsonE(row, "activeDays", new _M0DTPC14json4Json5Array(days_json));
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(next_users, new _M0DTPC14json4Json6Object(row));
      _tmp$6 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "users", new _M0DTPC14json4Json5Array(next_users));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors19with__signups__json(overview_json) {
  let overview_obj;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(overview_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          overview_obj = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return overview_json;
  }
  _L$2: {
    _L$3: {
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(overview_obj, "userAccess");
      if (_bind === undefined) {
        break _L$3;
      } else {
        const _Some = _bind;
        const _x = _Some;
        switch (_x.$tag) {
          case 0: {
            break _L$3;
          }
          case 2: {
            break _L$3;
          }
        }
      }
      break _L$2;
    }
    return overview_json;
  }
  const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(overview_obj, "truncated");
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _tr = _Some;
    if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt15doc__connectors12j__get__bool(_tr, "users"), _M0FP37xmatrix8hub__mbt15doc__connectors19with__signups__jsonN6constrS6866)) {
      return overview_json;
    }
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(overview_obj, "activity");
  let activity;
  if (_bind$2 === undefined) {
    return overview_json;
  } else {
    const _Some = _bind$2;
    const _a = _Some;
    if (_a.len === 0) {
      return overview_json;
    } else {
      activity = _a;
    }
  }
  const _bind$3 = [];
  const by_date = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$3, 0, 0), undefined);
  const _bind$4 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(overview_obj, "users");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _users = _Some;
    const _bind$5 = _users.len;
    const _bind$6 = _users.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$5) {
        const u = _bind$6[_];
        if (u.$tag === 6) {
          const _Object = u;
          const _um = _Object._0;
          const _bind$7 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_um, "registeredAt");
          if (_bind$7 === undefined) {
          } else {
            const _Some$2 = _bind$7;
            const _reg = _Some$2;
            if (_reg.length > 0) {
              const _bind$8 = _M0FP37xmatrix8hub__mbt15doc__connectors24parse__iso__datetime__ms(_reg);
              if (_bind$8.$tag === 1) {
                const _Some$3 = _bind$8;
                const _ms = _Some$3._0;
                const day = _M0FP37xmatrix8hub__mbt15doc__connectors8sub__str(_M0FP37xmatrix8hub__mbt15doc__connectors15format__iso__ms(_ms), 0, 10);
                const prev = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(by_date, day), 0);
                _M0MPB3Map3setGsiE(by_date, day, prev + 1 | 0);
              }
            }
          }
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const out = _M0FP37xmatrix8hub__mbt15doc__connectors16clone__json__map(overview_obj);
  const next_activity = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$5 = activity.len;
  const _bind$6 = activity.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$5) {
      const item = _bind$6[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _pm = _Object._0;
        const copy = _M0FP37xmatrix8hub__mbt15doc__connectors16clone__json__map(_pm);
        const date = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_pm, "date"), "");
        const _p = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(by_date, date), 0) + 0;
        const _p$2 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(copy, "signups", new _M0DTPC14json4Json6Number(_p, _p$2));
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(next_activity, new _M0DTPC14json4Json6Object(copy));
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(next_activity, item);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "activity", new _M0DTPC14json4Json5Array(next_activity));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt15doc__connectors24pick__min__nonempty__str(a, b) {
  let av;
  if (a === undefined) {
    av = undefined;
  } else {
    const _Some = a;
    const _s = _Some;
    av = _s.length > 0 ? _s : undefined;
  }
  let bv;
  if (b === undefined) {
    bv = undefined;
  } else {
    const _Some = b;
    const _s = _Some;
    bv = _s.length > 0 ? _s : undefined;
  }
  if (av === undefined) {
    if (bv === undefined) {
      return undefined;
    } else {
      const _Some = bv;
      const _y = _Some;
      return _y;
    }
  } else {
    const _Some = av;
    const _x = _Some;
    if (bv === undefined) {
      return _x;
    } else {
      const _Some$2 = bv;
      const _y = _Some$2;
      return _M0FP37xmatrix8hub__mbt15doc__connectors16compare__strings(_x, _y) <= 0 ? _x : _y;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors24pick__max__nonempty__str(a, b) {
  let av;
  if (a === undefined) {
    av = undefined;
  } else {
    const _Some = a;
    const _s = _Some;
    av = _s.length > 0 ? _s : undefined;
  }
  let bv;
  if (b === undefined) {
    bv = undefined;
  } else {
    const _Some = b;
    const _s = _Some;
    bv = _s.length > 0 ? _s : undefined;
  }
  if (av === undefined) {
    if (bv === undefined) {
      return undefined;
    } else {
      const _Some = bv;
      const _y = _Some;
      return _y;
    }
  } else {
    const _Some = av;
    const _x = _Some;
    if (bv === undefined) {
      return _x;
    } else {
      const _Some$2 = bv;
      const _y = _Some$2;
      return _M0FP37xmatrix8hub__mbt15doc__connectors16compare__strings(_x, _y) >= 0 ? _x : _y;
    }
  }
}
function _M0FP37xmatrix8hub__mbt15doc__connectors40merge__admin__overview__partitions__json(now, space_limit, user_limit, activity_days, partitions_json) {
  let partitions;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt15doc__connectors16parse__json__opt(partitions_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          partitions = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    partitions = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  const _bind = [];
  const totals_num = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix8hub__mbt15doc__connectors19admin__totals__keys.len;
  const _bind$3 = _M0FP37xmatrix8hub__mbt15doc__connectors19admin__totals__keys.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const key = _bind$3[_];
      _M0MPB3Map3setGsdE(totals_num, key, 0);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const all_spaces = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const users_order = new _M0TPB5ArrayGsE([], 0);
  const _bind$4 = [];
  const users_map = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind$4, 0, 0), undefined);
  const activity_order = new _M0TPB5ArrayGsE([], 0);
  const _bind$5 = [];
  const activity_map = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind$5, 0, 0), undefined);
  const storage_order = new _M0TPB5ArrayGsE([], 0);
  const _bind$6 = [];
  const storage_map = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind$6, 0, 0), undefined);
  const _bind$7 = partitions.len;
  const _bind$8 = partitions.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$7) {
      const part = _bind$8[_];
      _L$2: {
        let pm;
        if (part.$tag === 6) {
          const _Object = part;
          pm = _Object._0;
        } else {
          break _L$2;
        }
        const _bind$9 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__obj(pm, "totals");
        if (_bind$9 === undefined) {
        } else {
          const _Some = _bind$9;
          const _pt = _Some;
          const _bind$10 = _M0FP37xmatrix8hub__mbt15doc__connectors19admin__totals__keys.len;
          const _bind$11 = _M0FP37xmatrix8hub__mbt15doc__connectors19admin__totals__keys.buf;
          let _tmp$3 = 0;
          while (true) {
            const _$2 = _tmp$3;
            if (_$2 < _bind$10) {
              const key = _bind$11[_$2];
              const v = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_pt, key), 0);
              _M0MPB3Map3setGsdE(totals_num, key, _M0MPC16option6Option10unwrap__orGdE(_M0MPB3Map3getGsdE(totals_num, key), 0) + v);
              _tmp$3 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const _bind$10 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(pm, "spaces");
        if (_bind$10 === undefined) {
        } else {
          const _Some = _bind$10;
          const _sp_arr = _Some;
          const _bind$11 = _sp_arr.len;
          const _bind$12 = _sp_arr.buf;
          let _tmp$3 = 0;
          while (true) {
            const _$2 = _tmp$3;
            if (_$2 < _bind$11) {
              const sp = _bind$12[_$2];
              if (sp.$tag === 6) {
                const _Object = sp;
                const _sm = _Object._0;
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(all_spaces, _sm);
              }
              _tmp$3 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const _bind$11 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(pm, "users");
        if (_bind$11 === undefined) {
        } else {
          const _Some = _bind$11;
          const _u_arr = _Some;
          const _bind$12 = _u_arr.len;
          const _bind$13 = _u_arr.buf;
          let _tmp$3 = 0;
          while (true) {
            const _$2 = _tmp$3;
            if (_$2 < _bind$12) {
              const u = _bind$13[_$2];
              if (u.$tag === 6) {
                const _Object = u;
                const _um = _Object._0;
                const uid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_um, "userId"), "");
                const _bind$14 = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(users_map, uid);
                if (_bind$14 === undefined) {
                  _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(users_map, uid, _M0FP37xmatrix8hub__mbt15doc__connectors16clone__json__map(_um));
                  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(users_order, uid);
                } else {
                  const _Some$2 = _bind$14;
                  const _cur = _Some$2;
                  let _bind_buf = ["spaces", "ownedSpaces", "agentRegistrations", "machines", "messages"];
                  let _bind_len = 5;
                  const _bind$15 = _bind_len;
                  const _bind$16 = _bind_buf;
                  let _tmp$4 = 0;
                  while (true) {
                    const _$3 = _tmp$4;
                    if (_$3 < _bind$15) {
                      const field = _bind$16[_$3];
                      const sum = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_cur, field), 0) + _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_um, field), 0);
                      const _p = undefined;
                      _M0MPB3Map3setGsRPC14json4JsonE(_cur, field, new _M0DTPC14json4Json6Number(sum, _p));
                      _tmp$4 = _$3 + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  const _bind$17 = _M0FP37xmatrix8hub__mbt15doc__connectors24pick__min__nonempty__str(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_cur, "firstSeenAt"), _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_um, "firstSeenAt"));
                  if (_bind$17 === undefined) {
                    _M0MPB3Map6removeGsRPC14json4JsonE(_cur, "firstSeenAt");
                  } else {
                    const _Some$3 = _bind$17;
                    const _v = _Some$3;
                    _M0MPB3Map3setGsRPC14json4JsonE(_cur, "firstSeenAt", new _M0DTPC14json4Json6String(_v));
                  }
                  const _bind$18 = _M0FP37xmatrix8hub__mbt15doc__connectors24pick__max__nonempty__str(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_cur, "lastMessageAt"), _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_um, "lastMessageAt"));
                  if (_bind$18 === undefined) {
                    _M0MPB3Map6removeGsRPC14json4JsonE(_cur, "lastMessageAt");
                  } else {
                    const _Some$3 = _bind$18;
                    const _v = _Some$3;
                    _M0MPB3Map3setGsRPC14json4JsonE(_cur, "lastMessageAt", new _M0DTPC14json4Json6String(_v));
                  }
                  const cur_email = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_cur, "email"), "");
                  const next_email = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_um, "email"), "");
                  if (cur_email.length === 0 && next_email.length > 0) {
                    _M0MPB3Map3setGsRPC14json4JsonE(_cur, "email", new _M0DTPC14json4Json6String(next_email));
                  }
                }
              }
              _tmp$3 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const _bind$12 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(pm, "activity");
        if (_bind$12 === undefined) {
        } else {
          const _Some = _bind$12;
          const _a_arr = _Some;
          const _bind$13 = _a_arr.len;
          const _bind$14 = _a_arr.buf;
          let _tmp$3 = 0;
          while (true) {
            const _$2 = _tmp$3;
            if (_$2 < _bind$13) {
              const pt = _bind$14[_$2];
              if (pt.$tag === 6) {
                const _Object = pt;
                const _am = _Object._0;
                const date = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_am, "date"), "");
                const _bind$15 = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(activity_map, date);
                let cur;
                if (_bind$15 === undefined) {
                  const _bind$16 = [];
                  const c = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$16, 0, 0), undefined);
                  _M0MPB3Map3setGsRPC14json4JsonE(c, "date", new _M0DTPC14json4Json6String(date));
                  const _p = undefined;
                  _M0MPB3Map3setGsRPC14json4JsonE(c, "messages", new _M0DTPC14json4Json6Number(0, _p));
                  const _p$2 = undefined;
                  _M0MPB3Map3setGsRPC14json4JsonE(c, "humanMessages", new _M0DTPC14json4Json6Number(0, _p$2));
                  const _p$3 = undefined;
                  _M0MPB3Map3setGsRPC14json4JsonE(c, "agentMessages", new _M0DTPC14json4Json6Number(0, _p$3));
                  const _p$4 = undefined;
                  _M0MPB3Map3setGsRPC14json4JsonE(c, "ownMessages", new _M0DTPC14json4Json6Number(0, _p$4));
                  const _p$5 = undefined;
                  _M0MPB3Map3setGsRPC14json4JsonE(c, "activeSpaces", new _M0DTPC14json4Json6Number(0, _p$5));
                  const _p$6 = undefined;
                  _M0MPB3Map3setGsRPC14json4JsonE(c, "runsStarted", new _M0DTPC14json4Json6Number(0, _p$6));
                  _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(activity_map, date, c);
                  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(activity_order, date);
                  cur = c;
                } else {
                  const _Some$2 = _bind$15;
                  cur = _Some$2;
                }
                let _bind_buf = ["messages", "humanMessages", "agentMessages", "ownMessages", "activeSpaces", "runsStarted"];
                let _bind_len = 6;
                const _bind$16 = _bind_len;
                const _bind$17 = _bind_buf;
                let _tmp$4 = 0;
                while (true) {
                  const _$3 = _tmp$4;
                  if (_$3 < _bind$16) {
                    const field = _bind$17[_$3];
                    const _p = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(cur, field), 0) + _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_am, field), 0);
                    const _p$2 = undefined;
                    _M0MPB3Map3setGsRPC14json4JsonE(cur, field, new _M0DTPC14json4Json6Number(_p, _p$2));
                    _tmp$4 = _$3 + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
              }
              _tmp$3 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const _bind$13 = _M0FP37xmatrix8hub__mbt15doc__connectors11j__get__arr(pm, "storage");
        if (_bind$13 === undefined) {
        } else {
          const _Some = _bind$13;
          const _st_arr = _Some;
          const _bind$14 = _st_arr.len;
          const _bind$15 = _st_arr.buf;
          let _tmp$3 = 0;
          while (true) {
            const _$2 = _tmp$3;
            if (_$2 < _bind$14) {
              const item = _bind$15[_$2];
              if (item.$tag === 6) {
                const _Object = item;
                const _sm = _Object._0;
                const cat = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_sm, "category"), "");
                const upd = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(_sm, "updatedAt"), "");
                const _bind$16 = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(storage_map, cat);
                let cur;
                if (_bind$16 === undefined) {
                  const _bind$17 = [];
                  const c = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$17, 0, 0), undefined);
                  _M0MPB3Map3setGsRPC14json4JsonE(c, "category", new _M0DTPC14json4Json6String(cat));
                  const _p = undefined;
                  _M0MPB3Map3setGsRPC14json4JsonE(c, "rows", new _M0DTPC14json4Json6Number(0, _p));
                  const _p$2 = undefined;
                  _M0MPB3Map3setGsRPC14json4JsonE(c, "logicalBytes", new _M0DTPC14json4Json6Number(0, _p$2));
                  _M0MPB3Map3setGsRPC14json4JsonE(c, "updatedAt", new _M0DTPC14json4Json6String(upd));
                  _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(storage_map, cat, c);
                  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(storage_order, cat);
                  cur = c;
                } else {
                  const _Some$2 = _bind$16;
                  cur = _Some$2;
                }
                const _p = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(cur, "rows"), 0) + _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_sm, "rows"), 0);
                const _p$2 = undefined;
                _M0MPB3Map3setGsRPC14json4JsonE(cur, "rows", new _M0DTPC14json4Json6Number(_p, _p$2));
                const _p$3 = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(cur, "logicalBytes"), 0) + _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(_sm, "logicalBytes"), 0);
                const _p$4 = undefined;
                _M0MPB3Map3setGsRPC14json4JsonE(cur, "logicalBytes", new _M0DTPC14json4Json6Number(_p$3, _p$4));
                const cur_upd = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(cur, "updatedAt"), "");
                if (_M0FP37xmatrix8hub__mbt15doc__connectors16compare__strings(upd, cur_upd) > 0) {
                  _M0MPB3Map3setGsRPC14json4JsonE(cur, "updatedAt", new _M0DTPC14json4Json6String(upd));
                }
              }
              _tmp$3 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        break _L$2;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const total_users_count = users_order.len;
  _M0MPB3Map3setGsdE(totals_num, "users", total_users_count + 0);
  _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(all_spaces, (left, right) => {
    const c = _M0FP37xmatrix8hub__mbt15doc__connectors16compare__strings(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(right, "createdAt"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(left, "createdAt"), ""));
    return c !== 0 ? c : _M0FP37xmatrix8hub__mbt15doc__connectors16compare__strings(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(left, "id"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(right, "id"), ""));
  });
  const ordered_users = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind$9 = users_order.len;
  const _bind$10 = users_order.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$9) {
      const uid = _bind$10[_];
      const _p = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(users_map, uid);
      let _tmp$4;
      if (_p === undefined) {
        _tmp$4 = $panic();
      } else {
        const _p$2 = _p;
        _tmp$4 = _p$2;
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(ordered_users, _tmp$4);
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(ordered_users, (left, right) => {
    const diff = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(right, "spaces"), 0) - _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(left, "spaces"), 0);
    if (diff < 0) {
      return -1;
    } else {
      if (diff > 0) {
        return 1;
      } else {
        const c1 = _M0FP37xmatrix8hub__mbt15doc__connectors16compare__strings(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(left, "firstSeenAt"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(right, "firstSeenAt"), ""));
        return c1 !== 0 ? c1 : _M0FP37xmatrix8hub__mbt15doc__connectors16compare__strings(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(left, "userId"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(right, "userId"), ""));
      }
    }
  });
  const ordered_activity = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind$11 = activity_order.len;
  const _bind$12 = activity_order.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$11) {
      const d = _bind$12[_];
      const _p = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(activity_map, d);
      let _tmp$5;
      if (_p === undefined) {
        _tmp$5 = $panic();
      } else {
        const _p$2 = _p;
        _tmp$5 = _p$2;
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(ordered_activity, _tmp$5);
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(ordered_activity, (left, right) => _M0FP37xmatrix8hub__mbt15doc__connectors16compare__strings(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(left, "date"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(right, "date"), "")));
  const ordered_storage = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind$13 = storage_order.len;
  const _bind$14 = storage_order.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$13) {
      const cat = _bind$14[_];
      const _p = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(storage_map, cat);
      let _tmp$6;
      if (_p === undefined) {
        _tmp$6 = $panic();
      } else {
        const _p$2 = _p;
        _tmp$6 = _p$2;
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(ordered_storage, _tmp$6);
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(ordered_storage, (left, right) => {
    const diff = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(right, "logicalBytes"), 0) - _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__num(left, "logicalBytes"), 0);
    return diff < 0 ? -1 : diff > 0 ? 1 : _M0FP37xmatrix8hub__mbt15doc__connectors16compare__strings(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(left, "category"), ""), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt15doc__connectors11j__get__str(right, "category"), ""));
  });
  const _bind$15 = [];
  const totals_json = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$15, 0, 0), undefined);
  const _bind$16 = _M0FP37xmatrix8hub__mbt15doc__connectors19admin__totals__keys.len;
  const _bind$17 = _M0FP37xmatrix8hub__mbt15doc__connectors19admin__totals__keys.buf;
  let _tmp$6 = 0;
  while (true) {
    const _ = _tmp$6;
    if (_ < _bind$16) {
      const key = _bind$17[_];
      const _p = _M0MPC16option6Option10unwrap__orGdE(_M0MPB3Map3getGsdE(totals_num, key), 0);
      const _p$2 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(totals_json, key, new _M0DTPC14json4Json6Number(_p, _p$2));
      _tmp$6 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const sp_cap = space_limit < 0 ? 0 : space_limit;
  const spaces_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$7 = 0;
  while (true) {
    const i = _tmp$7;
    if (i < all_spaces.len && i < sp_cap) {
      if (i < 0 || i >= all_spaces.len) {
        $panic();
      }
      const _p = all_spaces.buf[i];
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(spaces_out, new _M0DTPC14json4Json6Object(_p));
      _tmp$7 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const u_cap = user_limit < 0 ? 0 : user_limit;
  const users_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$8 = 0;
  while (true) {
    const i = _tmp$8;
    if (i < ordered_users.len && i < u_cap) {
      if (i < 0 || i >= ordered_users.len) {
        $panic();
      }
      const _p = ordered_users.buf[i];
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(users_out, new _M0DTPC14json4Json6Object(_p));
      _tmp$8 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const act_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$18 = ordered_activity.len;
  const _bind$19 = ordered_activity.buf;
  let _tmp$9 = 0;
  while (true) {
    const _ = _tmp$9;
    if (_ < _bind$18) {
      const a = _bind$19[_];
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(act_out, new _M0DTPC14json4Json6Object(a));
      _tmp$9 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const st_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$10 = 0;
  while (true) {
    const i = _tmp$10;
    if (i < ordered_storage.len && i < 50) {
      if (i < 0 || i >= ordered_storage.len) {
        $panic();
      }
      const _p = ordered_storage.buf[i];
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt15doc__connectors8PlanEditE(st_out, new _M0DTPC14json4Json6Object(_p));
      _tmp$10 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$20 = [];
  const truncated = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$20, 0, 0), undefined);
  const _p = _M0MPC16option6Option10unwrap__orGdE(_M0MPB3Map3getGsdE(totals_num, "spaces"), 0) > space_limit + 0;
  _M0MPB3Map3setGsRPC14json4JsonE(truncated, "spaces", _p ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  const _p$2 = total_users_count > user_limit;
  _M0MPB3Map3setGsRPC14json4JsonE(truncated, "users", _p$2 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  const _bind$21 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$21, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "generatedAt", new _M0DTPC14json4Json6String(now));
  const _p$3 = activity_days + 0;
  const _p$4 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "activityDays", new _M0DTPC14json4Json6Number(_p$3, _p$4));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "totals", new _M0DTPC14json4Json6Object(totals_json));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "spaces", new _M0DTPC14json4Json5Array(spaces_out));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "users", new _M0DTPC14json4Json5Array(users_out));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "activity", new _M0DTPC14json4Json5Array(act_out));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "storage", new _M0DTPC14json4Json5Array(st_out));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "truncated", new _M0DTPC14json4Json6Object(truncated));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
export { _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__event__metadata__json as sentryEventMetadataJson, _M0FP37xmatrix8hub__mbt15doc__connectors29sentry__issue__metadata__json as sentryIssueMetadataJson, _M0FP37xmatrix8hub__mbt15doc__connectors33sentry__exception__mechanism__str as sentryExceptionMechanismStr, _M0FP37xmatrix8hub__mbt15doc__connectors25parse__repl__target__json as parseReplTargetJson, _M0FP37xmatrix8hub__mbt15doc__connectors27parse__modifier__line__json as parseModifierLineJson, _M0FP37xmatrix8hub__mbt15doc__connectors28parse__repl__statement__json as parseReplStatementJson, _M0FP37xmatrix8hub__mbt15doc__connectors28co__writer__is__local__image as coWriterIsLocalImage, _M0FP37xmatrix8hub__mbt15doc__connectors21co__writer__shortened as coWriterShortened, _M0FP37xmatrix8hub__mbt15doc__connectors23co__writer__occurrences as coWriterOccurrences, _M0FP37xmatrix8hub__mbt15doc__connectors38co__writer__evaluate__paced__allowance as coWriterEvaluatePacedAllowance, _M0FP37xmatrix8hub__mbt15doc__connectors29co__writer__replace__markdown as coWriterReplaceMarkdown, _M0FP37xmatrix8hub__mbt15doc__connectors31co__writer__plan__begin__action as coWriterPlanBeginAction, _M0FP37xmatrix8hub__mbt15doc__connectors37co__writer__build__turn__prompt__json as coWriterBuildTurnPromptJson, _M0FP37xmatrix8hub__mbt15doc__connectors28co__writer__refusal__message as coWriterRefusalMessage, _M0FP37xmatrix8hub__mbt15doc__connectors36co__writer__action__outcome__message as coWriterActionOutcomeMessage, _M0FP37xmatrix8hub__mbt15doc__connectors41diagnose__google__grant__validation__json as diagnoseGoogleGrantValidationJson, _M0FP37xmatrix8hub__mbt15doc__connectors39build__oauth__diagnostic__payload__json as buildOAuthDiagnosticPayloadJson, _M0FP37xmatrix8hub__mbt15doc__connectors41connector__oauth__failure__metadata__json as connectorOAuthFailureMetadataJson, _M0FP37xmatrix8hub__mbt15doc__connectors31dingtalk__structured__json__mbt as dingtalkStructuredJsonMbt, _M0FP37xmatrix8hub__mbt15doc__connectors33parse__dingtalk__sync__http__json as parseDingTalkSyncHttpJson, _M0FP37xmatrix8hub__mbt15doc__connectors39build__channel__document__history__json as buildChannelDocumentHistoryJson, _M0FP37xmatrix8hub__mbt15doc__connectors42scan__transclusion__candidate__lines__json as scanTransclusionCandidateLinesJson, _M0FP37xmatrix8hub__mbt15doc__connectors40is__collaborative__editable__chunk__json as isCollaborativeEditableChunkJson, _M0FP37xmatrix8hub__mbt15doc__connectors31locate__unique__text__span__mbt as locateUniqueTextSpanMbt, _M0FP37xmatrix8hub__mbt15doc__connectors33prepare__window__token__alignment as prepareWindowTokenAlignment, _M0FP37xmatrix8hub__mbt15doc__connectors31find__chunk__indices__for__span as findChunkIndicesForSpan, _M0FP37xmatrix8hub__mbt15doc__connectors40project__channel__document__window__json as projectChannelDocumentWindowJson, _M0FP37xmatrix8hub__mbt15doc__connectors36plan__locate__document__anchor__json as planLocateDocumentAnchorJson, _M0FP37xmatrix8hub__mbt15doc__connectors33plan__range__edits__prepare__json as planRangeEditsPrepareJson, _M0FP37xmatrix8hub__mbt15doc__connectors38plan__range__edits__expand__step__json as planRangeEditsExpandStepJson, _M0FP37xmatrix8hub__mbt15doc__connectors34plan__range__edits__finalize__json as planRangeEditsFinalizeJson, _M0FP37xmatrix8hub__mbt15doc__connectors29truncate__comment__quote__mbt as truncateCommentQuoteMbt, _M0FP37xmatrix8hub__mbt15doc__connectors33admin__activity__utc__window__mbt as adminActivityUtcWindowMbt, _M0FP37xmatrix8hub__mbt15doc__connectors23admin__day__number__mbt as adminDayNumberMbt, _M0FP37xmatrix8hub__mbt15doc__connectors22admin__day__after__mbt as adminDayAfterMbt, _M0FP37xmatrix8hub__mbt15doc__connectors36empty__admin__platform__totals__json as emptyAdminPlatformTotalsJson, _M0FP37xmatrix8hub__mbt15doc__connectors25with__active__users__json as withActiveUsersJson, _M0FP37xmatrix8hub__mbt15doc__connectors19with__signups__json as withSignupsJson, _M0FP37xmatrix8hub__mbt15doc__connectors40merge__admin__overview__partitions__json as mergeAdminOverviewPartitionsJson }
//# sourceMappingURL=doc_connectors.js.map
