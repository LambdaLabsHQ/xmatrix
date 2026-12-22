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
function _M0TPB4IterGUllEE(param0, param1) {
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
function _M0TPB5ArrayGbE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB3MapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB5EntryGllE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix8hub__mbt13session__core13YataCharEntryE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB8MutLocalGORPB5EntryGllEE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGiE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGORPB5EntryGibEE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGORPB5EntryGsbEE(param0) {
  this.val = param0;
}
function _M0TPB12MutArrayViewGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(param0, param1, param2) {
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
function _M0TPC13ref3RefGbE(param0) {
  this.val = param0;
}
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function $i64_trunc_f64(a) {
  if (Number.isNaN(a)) return 0n;
  if (a >= 9223372036854775807) return 9223372036854775807n;
  if (a <= -9223372036854775808) return 9223372036854775808n;
  return BigInt.asUintN(64, BigInt(Math.trunc(a)));
}
function _M0TPB9ArrayViewGUllEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGUiiRPB3MapGsRPC14json4JsonEEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGlE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt13session__core12ClockOverlap(param0, param1) {
  this.clock = param0;
  this.length = param1;
}
function $compare_int64(a, b) {
  const c = BigInt.asIntN(64, a);
  const d = BigInt.asIntN(64, b);
  if (c < d) return -1;
  if (c > d) return 1;
  return 0;
}
function _M0TP37xmatrix8hub__mbt13session__core17SavedTextSliceHit(param0, param1, param2) {
  this.str = param0;
  this.attrs = param1;
  this.attr_mark_ids = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core13YataCharEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode3Del(param0, param1, param2, param3, param4) {
  this._0 = param0;
  this._1 = param1;
  this._2 = param2;
  this._3 = param3;
  this._4 = param4;
}
_M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode3Del.prototype.$tag = 0;
function _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode4Text(param0, param1, param2, param3, param4, param5) {
  this._0 = param0;
  this._1 = param1;
  this._2 = param2;
  this._3 = param3;
  this._4 = param4;
  this._5 = param5;
}
_M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode4Text.prototype.$tag = 1;
function _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode2El(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this._0 = param0;
  this._1 = param1;
  this._2 = param2;
  this._3 = param3;
  this._4 = param4;
  this._5 = param5;
  this._6 = param6;
  this._7 = param7;
  this._8 = param8;
  this._9 = param9;
}
_M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode2El.prototype.$tag = 2;
function _M0TP37xmatrix8hub__mbt13session__core11MarkIdTuple(param0, param1) {
  this.client = param0;
  this.clock = param1;
}
function _M0TP37xmatrix8hub__mbt13session__core12YataAttrNode(param0, param1, param2, param3, param4, param5, param6) {
  this.key = param0;
  this.client = param1;
  this.clock = param2;
  this.deleted = param3;
  this.val = param4;
  this.origin_key = param5;
  this.right_origin_key = param6;
}
function _M0TP37xmatrix8hub__mbt13session__core13YataCharEntry(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11) {
  this.key = param0;
  this.client = param1;
  this.clock = param2;
  this.ch = param3;
  this.deleted = param4;
  this.fmt = param5;
  this.attrs = param6;
  this.attr_mark_ids = param7;
  this.is_new = param8;
  this.has_explicit_origins = param9;
  this.origin_key = param10;
  this.right_origin_key = param11;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core11MarkIdTupleEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core13YataCharEntryEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17SerializedTextRunE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt13session__core17SerializedTextRun(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11) {
  this.str = param0;
  this.attrs = param1;
  this.has_id = param2;
  this.client = param3;
  this.clock = param4;
  this.attr_mark_ids = param5;
  this.has_tombstone_len = param6;
  this.tombstone_len = param7;
  this.has_origins = param8;
  this.origin = param9;
  this.right_origin = param10;
  this.format_op = param11;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core12YataAttrNodeE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt13session__core14DeletedIdTuple(param0, param1, param2) {
  this.client = param0;
  this.clock = param1;
  this.len = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt13session__core19SerializedAttrEntry(param0, param1, param2, param3, param4, param5) {
  this.client = param0;
  this.clock = param1;
  this.deleted = param2;
  this.value = param3;
  this.origin = param4;
  this.right_origin = param5;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core21SavedPreSyncTextRangeE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt13session__core21SavedPreSyncTextRange(param0, param1, param2, param3, param4, param5) {
  this.client = param0;
  this.start_clock = param1;
  this.end_clock = param2;
  this.str = param3;
  this.attrs = param4;
  this.attr_mark_ids = param5;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core13IdentityRangeE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt13session__core13IdentityRange(param0, param1, param2) {
  this.client = param0;
  this.min_clock = param1;
  this.max_clock = param2;
}
function _M0TP37xmatrix8hub__mbt13session__core17DeletedChildTuple(param0, param1, param2, param3, param4) {
  this.item_client = param0;
  this.item_clock = param1;
  this.max_local_client = param2;
  this.max_local_clock = param3;
  this.node = param4;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt13session__core21DeletedTextSliceTuple(param0, param1, param2, param3, param4) {
  this.client = param0;
  this.clock = param1;
  this.len = param2;
  this.str = param3;
  this.attrs = param4;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core21DeletedTextSliceTupleE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt13session__core22ElementAttrChangeTuple(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.client = param0;
  this.clock = param1;
  this.key = param2;
  this.after_present = param3;
  this.after_val = param4;
  this.has_before = param5;
  this.before_present = param6;
  this.before_val = param7;
  this.before_mark_id = param8;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core22ElementAttrChangeTupleE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt13session__core17FormatChangeTuple(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.client = param0;
  this.clock = param1;
  this.len = param2;
  this.key = param3;
  this.after_val = param4;
  this.has_before = param5;
  this.before_val = param6;
  this.before_mark_id = param7;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17FormatChangeTupleE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt13session__core21RevokedRestoreContext(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12) {
  this.has_work = param0;
  this.has_legacy_anchor = param1;
  this.explicit_deleted_ranges = param2;
  this.explicit_deleted_text_slices = param3;
  this.deleted_children_by_id = param4;
  this.explicit_format_changes = param5;
  this.explicit_attr_changes = param6;
  this.legacy_identity_ranges = param7;
  this.created_identity_ranges = param8;
  this.legacy_format_created_ranges = param9;
  this.legacy_format_deleted_ranges = param10;
  this.legacy_attr_created_ranges = param11;
  this.legacy_attr_deleted_ranges = param12;
}
function _M0TPB5ArrayGUiiEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRPB5ArrayGRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt13session__core16DecodedStructDep(param0, param1, param2, param3, param4, param5) {
  this.client = param0;
  this.clock = param1;
  this.length = param2;
  this.origin = param3;
  this.right_origin = param4;
  this.parent = param5;
}
function _M0TPB5ArrayGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUibEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt13session__core15ClientClockItem(param0, param1, param2) {
  this.clock = param0;
  this.length = param1;
  this.entry_idx = param2;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS830GUllEE = 0;
var _M0MPB4Iter4nextN6constrS831GUllEE = 0;
var _M0MPB4Iter4IterN6constrS898GUllEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3570 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3571 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3572 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3573 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3574 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3575 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3576 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3577 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3578 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3579 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3580 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3581 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3582 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3583 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3584 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3585 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3586 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3587 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3588 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3589 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3590 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3591 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3592 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3593 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3594 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3595 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3596 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3597 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3598 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3599 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3600 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3601 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3602 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3603 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3604 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3605 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3606 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3607 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3608 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3609 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3610 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3611 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3612 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3613 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3614 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3615 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3616 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3617 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3618 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3619 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3620 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3621 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3622 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3623 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3624 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3625 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3626 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3627 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3628 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3629 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3630 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS3570, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3571, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3572, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3573, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3574, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3575, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3576, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3577, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3578, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3579, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3580, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3581, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3582, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3583, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3584, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3585, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3586, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3587, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3588, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3589, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3590, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3591, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3592, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3593, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3594, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3595, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3596, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3597, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3598, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3599, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3600, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3601, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3602, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3603, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3604, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3605, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3606, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3607, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3608, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3609, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3610, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3611, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3612, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3613, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3614, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3615, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3616, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3617, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3618, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3619, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3620, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3621, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3622, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3623, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3624, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3625, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3626, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3627, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3628, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3629, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3630];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS3796 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS4077 = 0n;
var _M0FP37xmatrix8hub__mbt13session__core7j__boolN6constrS5484 = true;
var _M0FP37xmatrix8hub__mbt13session__core7j__boolN6constrS5485 = false;
var _M0FP37xmatrix8hub__mbt13session__core19u32__to__lower__hexN6digitsS4582 = "0123456789abcdef";
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FPC28internal7strconv17parse__scientificN8exp__numS3668 = 0n;
var _M0FP37xmatrix8hub__mbt13session__core12j__get__boolN6constrS4724 = true;
var _M0FP37xmatrix8hub__mbt13session__core12j__get__boolN6constrS4725 = false;
var _M0FP37xmatrix8hub__mbt13session__core37filter__persisted__page__agents__jsonN6constrS4803 = "agent";
var _M0FP37xmatrix8hub__mbt13session__core37filter__persisted__page__agents__jsonN8rest__msS4804 = 86400000n;
var _M0FP37xmatrix8hub__mbt13session__core31update__seen__co__writers__jsonN8rest__msS5104 = 86400000n;
var _M0FP37xmatrix8hub__mbt13session__core25plan__renew__agents__jsonN8rest__msS5150 = 86400000n;
var _M0FP37xmatrix8hub__mbt13session__core28compute__page__present__jsonN6constrS5321 = "agent";
var _M0FP37xmatrix8hub__mbt13session__core28compute__page__present__jsonN11present__msS5322 = 30000n;
var _M0FP37xmatrix8hub__mbt13session__core26filter__page__people__jsonN6constrS5425 = "agent";
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix8hub__mbt13session__core12ClockOverlapEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPB18UninitializedArray12unsafe__blitGlE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix8hub__mbt13session__core12ClockOverlapEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGbE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGbEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGlE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGlE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGiE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(dst, dst_offset, src, src_offset, blit_len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGlE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGlE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPC14byte4Byte7to__hexN14to__hex__digitS793(i) {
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
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS793((b / 16 | 0) & 255));
  if (16 === 0) {
    $panic();
  }
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS793((b % 16 | 0) & 255));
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
function _M0MPB4Iter4nextGUllEE(self) {
  const _func = self.f;
  const result = _func();
  const _bind = self.size_hint;
  if (result === undefined) {
    self.size_hint = _M0MPB4Iter4nextN6constrS831GUllEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS830GUllEE;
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
function _M0MPB4Iter4IterGUllEE(f, size_hint) {
  let size_hint$2;
  if (size_hint === undefined) {
    size_hint$2 = undefined;
  } else {
    const _Some = size_hint;
    const _n = _Some;
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS898GUllEE;
  }
  return new _M0TPB4IterGUllEE(f, size_hint$2);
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
function _M0MPC15array5Array8capacityGlE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGbE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGlE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGlE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array14resize__bufferGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array7reallocGlE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGlE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGlE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array7reallocGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(self, new_cap);
}
function _M0MPC15array5Array7reallocGbE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGbE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGbE(self, new_cap);
}
function _M0MPC15array5Array4pushGlE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGlE(self, self.len + 1 | 0);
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
function _M0MPC15array5Array4pushGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(self, self.len + 1 | 0);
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
function _M0MPC15array5Array20unsafe__make__uninitGbE(len) {
  return new _M0TPB5ArrayGbE(new Array(len), len);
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
function _M0MPC16option6Option10unwrap__orGlE(self, default$$) {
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
function _M0FPB8new__mapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry) {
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
function _M0MPB3Map10set__entryGllE(self, entry, new_idx) {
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
function _M0MPB3Map10push__awayGllE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGllE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGllE(self, entry$2, idx$2);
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
function _M0MPB3Map20rehash__place__entryGllE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGllE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGllE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGllE(self, idx, outer);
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
function _M0MPB3Map4growGllE(self) {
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
      _M0MPB3Map20rehash__place__entryGllE(self, _e);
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
function _M0MPB3Map15set__with__hashGllE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGllE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGllE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && BigInt.asUintN(64, _curr_entry.key) === BigInt.asUintN(64, key)) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGllE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGllE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGllE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGllE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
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
          _M0MPB3Map4growGllE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGllE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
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
        _M0MPB3Map4growGllE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsRPC14json4JsonE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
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
          _M0MPB3Map4growGllE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGllE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsRPC14json4JsonE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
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
function _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGllE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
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
          _M0MPB3Map4growGllE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGllE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGllE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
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
          _M0MPB3Map4growGllE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGllE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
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
        _M0MPB3Map4growGllE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsRPB3MapGsRPC14json4JsonEE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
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
          _M0MPB3Map4growGllE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGllE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsRPB3MapGsRPC14json4JsonEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGllE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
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
          _M0MPB3Map4growGllE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGllE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt13session__core13YataCharEntryE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGllE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt13session__core13YataCharEntryE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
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
          _M0MPB3Map4growGllE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGllE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt13session__core13YataCharEntryE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGllE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && BigInt.asUintN(64, _curr_entry.key) === BigInt.asUintN(64, key)) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGllE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGllE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGllE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3setGllE(self, key, value) {
  _M0MPB3Map15set__with__hashGllE(self, key, value, _M0IPC15int645Int64PB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPC14json4JsonE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGibE(self, key, value) {
  _M0MPB3Map15set__with__hashGibE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB3MapGsRPC14json4JsonEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core13YataCharEntryE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt13session__core13YataCharEntryE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEE(self, key, value) {
  _M0MPB3Map15set__with__hashGlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEE(self, key, value, _M0IPC15int645Int64PB4Hash4hash(key));
}
function _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(m, e._0, e._1);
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
  const m = _M0FPB8new__mapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(capacity$2);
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
function _M0MPB3Map3MapGllE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGllE(m, e._0, e._1);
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
function _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(m, e._0, e._1);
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
  const m = _M0FPB8new__mapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(capacity$2);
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
function _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core13YataCharEntryE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core13YataCharEntryE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3getGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(self, key) {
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
function _M0MPB3Map3getGllE(self, key) {
  const hash = _M0IPC15int645Int64PB4Hash4hash(key);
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
      if (_entry.hash === hash && BigInt.asUintN(64, _entry.key) === BigInt.asUintN(64, key)) {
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
function _M0MPB3Map3getGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(self, key) {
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
function _M0MPB3Map3getGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix8hub__mbt13session__core13YataCharEntryE(self, key) {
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
function _M0MPB3Map3getGlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEE(self, key) {
  const hash = _M0IPC15int645Int64PB4Hash4hash(key);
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
      if (_entry.hash === hash && BigInt.asUintN(64, _entry.key) === BigInt.asUintN(64, key)) {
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
function _M0MPB3Map13remove__entryGibE(self, entry) {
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
          _M0MPB3Map10set__entryGllE(self, _x, cur);
          _tmp = next;
          continue;
        }
      }
    }
    self.entries[cur] = undefined;
    return;
  }
}
function _M0MPB3Map11shift__backGibE(self, idx) {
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
          _M0MPB3Map10set__entryGibE(self, _x, cur);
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
function _M0MPB3Map18remove__with__hashGibE(self, key, hash) {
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
        _M0MPB3Map13remove__entryGibE(self, _entry);
        _M0MPB3Map11shift__backGibE(self, idx);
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
function _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(self, key, hash) {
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
function _M0MPB3Map6removeGibE(self, key) {
  _M0MPB3Map18remove__with__hashGibE(self, key, _M0IPC13int3IntPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsbE(self, key) {
  _M0MPB3Map18remove__with__hashGsbE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map6removeGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(self, key) {
  _M0MPB3Map18remove__with__hashGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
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
function _M0MPB3Map5clearGsbE(self) {
  _M0MPC15array10FixedArray12fill_2einnerGORPB5EntryGsbEE(self.entries, undefined, 0, undefined);
  self.size = 0;
  self.head = undefined;
  self.tail = -1;
}
function _M0MPB3Map4iterGllE(self) {
  const curr_entry = new _M0TPB8MutLocalGORPB5EntryGllEE(self.head);
  const len = self.size;
  const remaining = new _M0TPB8MutLocalGiE(len);
  return _M0MPB4Iter4IterGUllEE(() => {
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
  return _M0MPB4Iter4IterGUllEE(() => {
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
  return _M0MPB4Iter4IterGUllEE(() => {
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
function _M0MPB3Map5iter2GllE(self) {
  return _M0MPB3Map4iterGllE(self);
}
function _M0MPB3Map5iter2GibE(self) {
  return _M0MPB3Map4iterGibE(self);
}
function _M0MPB3Map5iter2GsbE(self) {
  return _M0MPB3Map4iterGsbE(self);
}
function _M0MPB5Iter24nextGllE(self) {
  return _M0MPB4Iter4nextGUllEE(self);
}
function _M0MPB5Iter24nextGibE(self) {
  return _M0MPB4Iter4nextGUllEE(self);
}
function _M0MPB5Iter24nextGsbE(self) {
  return _M0MPB4Iter4nextGUllEE(self);
}
function _M0IPC15int645Int64PB4Hash4hash(self) {
  return _M0IPC16uint646UInt64PB4Hash4hash(self);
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
function _M0IPC16uint646UInt64PB4Hash4hash(self) {
  const acc = (((_M0FPB4seed >>> 0) + (374761393 >>> 0) | 0) >>> 0) + (8 >>> 0) | 0;
  const low = Number(BigInt.asUintN(32, BigInt.asUintN(64, self & 4294967295n))) | 0;
  const high = Number(BigInt.asUintN(32, BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, self) >> BigInt(32 & 63)) & 4294967295n))) | 0;
  const acc$2 = _M0FPB13consume4__acc(acc, low);
  const acc$3 = _M0FPB13consume4__acc(acc$2, high);
  return _M0FPB13finalize__acc(acc$3);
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
function _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, i, j) {
  const temp = arr.buf[arr.start + i | 0];
  arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
  arr.buf[arr.start + j | 0] = temp;
}
function _M0MPC15array12MutArrayView5sliceGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, start, end) {
  const _bind = arr.end - arr.start | 0;
  if (start < 0 || (start > end || end > _bind)) {
    $panic();
  }
  return new _M0TPB12MutArrayViewGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr.buf, start + arr.start | 0, end + arr.start | 0);
}
function _M0MPC15array5Array6removeGRP37xmatrix8hub__mbt13session__core13YataCharEntryE(self, index) {
  if (index >= 0 && index < self.len) {
    const value = self.buf[index];
    _M0MPB18UninitializedArray12unsafe__blitGlE(self.buf, index, self.buf, index + 1 | 0, (self.len - index | 0) - 1 | 0);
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
function _M0MPC15array12MutArrayView14rev__in__placeGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr) {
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
function _M0FPB23fixed__bubble__sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, cmp) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, j, j - 1 | 0);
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
function _M0FPB24fixed__choose__pivot__byN7sort__2S2923GRP37xmatrix8hub__mbt13session__core12ClockOverlapE(_env, a, b) {
  const swaps = _env._2;
  const cmp = _env._1;
  const arr = _env._0;
  if (cmp(arr.buf[arr.start + a | 0], arr.buf[arr.start + b | 0]) > 0) {
    _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, a, b);
    swaps.val = swaps.val + 1 | 0;
    return;
  } else {
    return;
  }
}
function _M0FPB24fixed__choose__pivot__byN7sort__3S2924GRP37xmatrix8hub__mbt13session__core12ClockOverlapE(_env, a, b, c) {
  _M0FPB24fixed__choose__pivot__byN7sort__2S2923GRP37xmatrix8hub__mbt13session__core12ClockOverlapE(_env, a, b);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2923GRP37xmatrix8hub__mbt13session__core12ClockOverlapE(_env, b, c);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2923GRP37xmatrix8hub__mbt13session__core12ClockOverlapE(_env, a, b);
}
function _M0FPB24fixed__choose__pivot__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, cmp) {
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
      _M0FPB24fixed__choose__pivot__byN7sort__3S2924GRP37xmatrix8hub__mbt13session__core12ClockOverlapE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2924GRP37xmatrix8hub__mbt13session__core12ClockOverlapE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2924GRP37xmatrix8hub__mbt13session__core12ClockOverlapE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB24fixed__choose__pivot__byN7sort__3S2924GRP37xmatrix8hub__mbt13session__core12ClockOverlapE(_env, a, b, c);
  }
  if (swaps.val === 12) {
    _M0MPC15array12MutArrayView14rev__in__placeGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr);
    return { _0: (len - b | 0) - 1 | 0, _1: true };
  } else {
    return { _0: b, _1: swaps.val === 0 };
  }
}
function _M0FPB21fixed__sift__down__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, index, cmp) {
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
      _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, index$2, child$2);
      _tmp = child$2;
      _tmp$2 = (Math.imul(child$2, 2) | 0) + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB21fixed__heap__sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, cmp) {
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
      _M0FPB21fixed__sift__down__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, i, cmp);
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
      _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, 0, i);
      _M0FPB21fixed__sift__down__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(_M0MPC15array12MutArrayView5sliceGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, 0, i), 0, cmp);
      _tmp$3 = i - 1 | 0;
      _tmp$4 = i > 1;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB20fixed__partition__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, cmp, pivot_index) {
  _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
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
          _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, i, j);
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
      _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
      return { _0: i, _1: partitioned };
    }
  }
}
function _M0FPB28fixed__try__bubble__sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, cmp) {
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
          _M0MPC15array12MutArrayView4swapGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, j, j - 1 | 0);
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
function _M0FPB22fixed__quick__sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr, cmp, pred, limit) {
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
        _M0FPB23fixed__bubble__sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr$2, cmp);
      }
      return undefined;
    }
    if (limit$2 === 0) {
      _M0FPB21fixed__heap__sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr$2, cmp);
      return undefined;
    }
    const _bind = _M0FPB24fixed__choose__pivot__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr$2, cmp);
    const _pivot_index = _bind._0;
    const _likely_sorted = _bind._1;
    if (was_partitioned && (balanced && _likely_sorted)) {
      if (_M0FPB28fixed__try__bubble__sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr$2, cmp)) {
        return undefined;
      }
    }
    const _bind$2 = _M0FPB20fixed__partition__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr$2, cmp, _pivot_index);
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
        _tmp$2 = _M0MPC15array12MutArrayView5sliceGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr$2, i, len);
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
    const left = _M0MPC15array12MutArrayView5sliceGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr$2, 0, _pivot);
    const right = _M0MPC15array12MutArrayView5sliceGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(arr$2, _pivot + 1 | 0, len);
    if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
      _M0FPB22fixed__quick__sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(left, cmp, pred$2, limit$3);
      _tmp = limit$3;
      _tmp$2 = right;
      _tmp$3 = arr$2.buf[arr$2.start + _pivot | 0];
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    } else {
      _M0FPB22fixed__quick__sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(right, cmp, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
      _tmp = limit$3;
      _tmp$2 = left;
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    }
  }
}
function _M0MPC15array12MutArrayView8sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(self, cmp) {
  _M0FPB22fixed__quick__sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(self, cmp, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
}
function _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(self, cmp) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView8sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(new _M0TPB12MutArrayViewGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(self.buf, 0, _bind), cmp);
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
function _M0MPC15array5Array6insertGRP37xmatrix8hub__mbt13session__core13YataCharEntryE(self, index, value) {
  if (index >= 0 && index <= self.len) {
    if (self.len === self.buf.length) {
      _M0MPC15array5Array7reallocGlE(self, self.len + 1 | 0);
    }
    _M0MPB18UninitializedArray12unsafe__blitGlE(self.buf, index + 1 | 0, self.buf, index, self.len - index | 0);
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS3668, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS3796;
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
    return _M0FPC14json12checked__mulN6constrS4077;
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
          _M0MPC15array5Array4pushGlE(_vec, value$2);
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
    _M0MPC15array5Array4pushGlE(vec, value);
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
        _M0MPC15array5Array4pushGlE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGlE(cache, "\n");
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
          const _bind$2 = _M0MPB4Iter4nextGUllEE(_iterator);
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
            _M0MPC15array5Array4pushGlE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGllE(_members), true));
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
            _M0MPC15array5Array4pushGlE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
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
function _M0MPC13ref3Ref3RefGbE(x) {
  return new _M0TPC13ref3RefGbE(x);
}
function _M0FP37xmatrix8hub__mbt13session__core20page__principal__key(kind, id) {
  return `${kind}:${id}`;
}
function _M0FP37xmatrix8hub__mbt13session__core26page__co__writer__run__key(kind, id, has_run_proof, run_id, execution_key, has_conversation_id, conversation_id) {
  const _p = "agent";
  if (!(kind === _p)) {
    return "";
  }
  if (has_run_proof) {
    return `${id}:${run_id}:${execution_key}`;
  }
  if (has_conversation_id && conversation_id.length > 0) {
    return `${id}:${conversation_id}`;
  }
  return "";
}
function _M0FP37xmatrix8hub__mbt13session__core19u32__to__lower__hex(v) {
  if (v === 0) {
    return "0";
  }
  const buf = new _M0TPB5ArrayGiE([], 0);
  let n = v;
  while (true) {
    if (n >>> 0 > 0 >>> 0) {
      const d = n & 15;
      _M0MPC15array5Array4pushGiE(buf, d >>> 0 < _M0FP37xmatrix8hub__mbt13session__core19u32__to__lower__hexN6digitsS4582.length ? _M0FP37xmatrix8hub__mbt13session__core19u32__to__lower__hexN6digitsS4582.charCodeAt(d) : $oob());
      n = n >>> 4 | 0;
      continue;
    } else {
      break;
    }
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = buf.len - 1 | 0;
  while (true) {
    const i = _tmp;
    if (i >= 0) {
      if (i < 0 || i >= buf.len) {
        $panic();
      }
      _M0IPB13StringBuilderPB6Logger11write__char(sb, buf.buf[i]);
      _tmp = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt13session__core27page__markdown__fingerprint(text) {
  let h1 = -2128831035;
  let h2 = 16777619;
  const len = text.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const code = i >>> 0 < text.length ? text.charCodeAt(i) : $oob();
      h1 = Math.imul(h1 ^ code, 16777619) | 0;
      h2 = Math.imul(h2 ^ (code + i | 0), -2048144789) | 0;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return `${_M0MPC13int3Int18to__string_2einner(len, 10)}:${_M0FP37xmatrix8hub__mbt13session__core19u32__to__lower__hex(h1)}:${_M0FP37xmatrix8hub__mbt13session__core19u32__to__lower__hex(h2)}`;
}
function _M0FP37xmatrix8hub__mbt13session__core23page__agent__client__id(key) {
  let hash = -2128831035;
  const len = key.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const cu = _p >>> 0 < key.length ? key.charCodeAt(_p) : $oob();
      hash = Math.imul(hash ^ cu, 16777619) | 0;
      if (cu >= 55296 && (cu <= 56319 && (i + 1 | 0) < len)) {
        const _p$2 = i + 1 | 0;
        const lo = _p$2 >>> 0 < key.length ? key.charCodeAt(_p$2) : $oob();
        if (lo >= 56320 && lo <= 57343) {
          i = i + 2 | 0;
          continue;
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return hash & 1073741823 | 1073741824;
}
function _M0FP37xmatrix8hub__mbt13session__core24sv__has__positive__clock(sv) {
  const _it = _M0MPB3Map5iter2GllE(sv);
  while (true) {
    const _bind = _M0MPB5Iter24nextGllE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _clock = _x._1;
      if (BigInt.asIntN(64, _clock) > BigInt.asIntN(64, 0n)) {
        return true;
      }
      continue;
    }
  }
  return false;
}
function _M0FP37xmatrix8hub__mbt13session__core18sv__shares__client(client_sv, server_sv) {
  const _it = _M0MPB3Map5iter2GllE(client_sv);
  while (true) {
    const _bind = _M0MPB5Iter24nextGllE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _client_id = _x._0;
      const _clock = _x._1;
      if (BigInt.asIntN(64, _clock) > BigInt.asIntN(64, 0n) && BigInt.asIntN(64, _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGllE(server_sv, _client_id), 0n)) > BigInt.asIntN(64, 0n)) {
        return true;
      }
      continue;
    }
  }
  return false;
}
function _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(m, key) {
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
function _M0FP37xmatrix8hub__mbt13session__core11j__get__int(m, key) {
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
        return _M0MPC16double6Double7to__int(_n);
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core6j__i64(val) {
  if (val.$tag === 3) {
    const _Number = val;
    const _n = _Number._0;
    return $i64_trunc_f64(_n);
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core16parse__json__opt(raw) {
  let _try_err;
  _L: {
    const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(raw, 0, raw.length), 128, false, false);
    if (_bind.$tag === 1) {
      const _ok = _bind;
      return _ok._0;
    } else {
      const _err = _bind;
      _try_err = _err._0;
      break _L;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(raw) {
  _L: {
    const _bind = _M0FP37xmatrix8hub__mbt13session__core16parse__json__opt(raw);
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
function _M0FP37xmatrix8hub__mbt13session__core15parse__i64__str(s) {
  const len = s.length;
  if (len === 0) {
    return undefined;
  }
  let i = 0;
  let neg = false;
  if ((0 >>> 0 < s.length ? s.charCodeAt(0) : $oob()) === 45) {
    neg = true;
    i = 1;
    if (len === 1) {
      return undefined;
    }
  }
  let acc = 0n;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c < 48 || c > 57) {
        return undefined;
      }
      acc = BigInt.asUintN(64, BigInt.asUintN(64, acc * 10n) + BigInt.asUintN(64, BigInt(c - 48 | 0)));
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return neg ? BigInt.asUintN(64, -acc) : acc;
}
function _M0FP37xmatrix8hub__mbt13session__core25parse__state__vector__map(val) {
  _L: {
    if (val === undefined) {
      break _L;
    } else {
      const _Some = val;
      const _x = _Some;
      switch (_x.$tag) {
        case 5: {
          const _Array = _x;
          const _pairs = _Array._0;
          const _bind = [];
          const out = _M0MPB3Map3MapGllE(new _M0TPB9ArrayViewGUllEE(_bind, 0, 0), undefined);
          const _bind$2 = _pairs.len;
          const _bind$3 = _pairs.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind$2) {
              const item = _bind$3[_];
              if (item.$tag === 5) {
                const _Array$2 = item;
                const _pair = _Array$2._0;
                if (_pair.len === 2) {
                  if (0 >= _pair.len) {
                    $panic();
                  }
                  const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_pair.buf[0]);
                  if (1 >= _pair.len) {
                    $panic();
                  }
                  const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_pair.buf[1]);
                  if (_bind$4 === undefined) {
                  } else {
                    const _Some$2 = _bind$4;
                    const _c = _Some$2;
                    if (_bind$5 === undefined) {
                    } else {
                      const _Some$3 = _bind$5;
                      const _k = _Some$3;
                      _M0MPB3Map3setGllE(out, _c, _k);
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
          return out;
        }
        case 6: {
          const _Object = _x;
          const _obj = _Object._0;
          const _bind$4 = [];
          const out$2 = _M0MPB3Map3MapGllE(new _M0TPB9ArrayViewGUllEE(_bind$4, 0, 0), undefined);
          const _it = _M0MPB3Map5iter2GllE(_obj);
          while (true) {
            const _bind$5 = _M0MPB5Iter24nextGllE(_it);
            if (_bind$5 === undefined) {
              break;
            } else {
              const _Some$2 = _bind$5;
              const _x$2 = _Some$2;
              const _ks = _x$2._0;
              const _v = _x$2._1;
              const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core15parse__i64__str(_ks);
              const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_v);
              if (_bind$6 === undefined) {
              } else {
                const _Some$3 = _bind$6;
                const _c = _Some$3;
                if (_bind$7 === undefined) {
                } else {
                  const _Some$4 = _bind$7;
                  const _k = _Some$4;
                  _M0MPB3Map3setGllE(out$2, _c, _k);
                }
              }
              continue;
            }
          }
          return out$2;
        }
        default: {
          break _L;
        }
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core31classify__page__update__lineage(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "empty";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const struct_count = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "structCount"), 0);
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "dsClients");
  let ds_clients;
  if (_bind$2 === undefined) {
    ds_clients = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind$2;
    ds_clients = _Some;
  }
  if (struct_count === 0 && ds_clients.len === 0) {
    return "empty";
  }
  const _tmp = _M0FP37xmatrix8hub__mbt13session__core25parse__state__vector__map(_M0MPB3Map3getGsRPC14json4JsonE(root, "serverSv"));
  const _bind$3 = [];
  const server_sv = _M0MPC16option6Option10unwrap__orGlE(_tmp, _M0MPB3Map3MapGllE(new _M0TPB9ArrayViewGUllEE(_bind$3, 0, 0), undefined));
  const _bind$4 = ds_clients.len;
  const _bind$5 = ds_clients.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const raw_c = _bind$5[_];
      const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(raw_c);
      if (_bind$6 === undefined) {
      } else {
        const _Some = _bind$6;
        const _c = _Some;
        if (BigInt.asIntN(64, _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGllE(server_sv, _c), 0n)) > BigInt.asIntN(64, 0n)) {
          return "shared";
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "structRefs");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _refs = _Some;
    const _bind$7 = _refs.len;
    const _bind$8 = _refs.buf;
    let _tmp$3 = 0;
    while (true) {
      const _ = _tmp$3;
      if (_ < _bind$7) {
        const raw_c = _bind$8[_];
        const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(raw_c);
        if (_bind$9 === undefined) {
        } else {
          const _Some$2 = _bind$9;
          const _c = _Some$2;
          if (BigInt.asIntN(64, _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGllE(server_sv, _c), 0n)) > BigInt.asIntN(64, 0n)) {
            return "shared";
          }
        }
        _tmp$3 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return "foreign";
}
function _M0FP37xmatrix8hub__mbt13session__core12j__get__bool(m, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      switch (_x.$tag) {
        case 1: {
          return _M0FP37xmatrix8hub__mbt13session__core12j__get__boolN6constrS4724;
        }
        case 2: {
          return _M0FP37xmatrix8hub__mbt13session__core12j__get__boolN6constrS4725;
        }
        default: {
          break _L;
        }
      }
    }
  }
  return -1;
}
function _M0FP37xmatrix8hub__mbt13session__core11j__get__str(m, key) {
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
function _M0FP37xmatrix8hub__mbt13session__core11j__int__val(v) {
  const _p = v + 0;
  const _p$2 = undefined;
  return new _M0DTPC14json4Json6Number(_p, _p$2);
}
function _M0FP37xmatrix8hub__mbt13session__core31plan__page__sync__receive__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"action\":\"ignore\",\"nextLineage\":\"pending\"}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const lineage = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "lineage"), "pending");
  if (lineage === "rejected") {
    return "{\"action\":\"ignore\",\"nextLineage\":\"rejected\"}";
  }
  const can_edit = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "canEdit"), false);
  const is_step1 = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "isSyncStep1"), false);
  if (!can_edit && !is_step1) {
    const _bind$2 = [];
    const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    const _p = "ignore";
    _M0MPB3Map3setGsRPC14json4JsonE(res, "action", new _M0DTPC14json4Json6String(_p));
    _M0MPB3Map3setGsRPC14json4JsonE(res, "nextLineage", new _M0DTPC14json4Json6String(lineage));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
  }
  let next_lineage = lineage;
  if (lineage === "pending") {
    const frag_non_empty = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "fragmentHasContent"), false);
    const is_update = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "isUpdateOrStep2"), false);
    if (is_step1) {
      const _tmp = _M0FP37xmatrix8hub__mbt13session__core25parse__state__vector__map(_M0MPB3Map3getGsRPC14json4JsonE(root, "clientSv"));
      const _bind$2 = [];
      const client_sv = _M0MPC16option6Option10unwrap__orGlE(_tmp, _M0MPB3Map3MapGllE(new _M0TPB9ArrayViewGUllEE(_bind$2, 0, 0), undefined));
      if (_M0FP37xmatrix8hub__mbt13session__core24sv__has__positive__clock(client_sv) && frag_non_empty) {
        const _tmp$2 = _M0FP37xmatrix8hub__mbt13session__core25parse__state__vector__map(_M0MPB3Map3getGsRPC14json4JsonE(root, "serverSv"));
        const _bind$3 = [];
        const server_sv = _M0MPC16option6Option10unwrap__orGlE(_tmp$2, _M0MPB3Map3MapGllE(new _M0TPB9ArrayViewGUllEE(_bind$3, 0, 0), undefined));
        if (!_M0FP37xmatrix8hub__mbt13session__core18sv__shares__client(client_sv, server_sv)) {
          return "{\"action\":\"reject_foreign\",\"nextLineage\":\"rejected\"}";
        }
      }
      next_lineage = "verified";
    } else {
      if (is_update) {
        if (frag_non_empty) {
          const _bind$2 = [];
          const sub = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
          const _tmp = _M0MPB3Map3getGsRPC14json4JsonE(root, "serverSv");
          const _p = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          _M0MPB3Map3setGsRPC14json4JsonE(sub, "serverSv", _M0MPC16option6Option10unwrap__orGlE(_tmp, new _M0DTPC14json4Json5Array(_p)));
          _M0MPB3Map3setGsRPC14json4JsonE(sub, "structCount", _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(root, "updateStructCount"), _M0FP37xmatrix8hub__mbt13session__core11j__int__val(0)));
          const _tmp$2 = _M0MPB3Map3getGsRPC14json4JsonE(root, "updateDsClients");
          const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          _M0MPB3Map3setGsRPC14json4JsonE(sub, "dsClients", _M0MPC16option6Option10unwrap__orGlE(_tmp$2, new _M0DTPC14json4Json5Array(_p$2)));
          const _tmp$3 = _M0MPB3Map3getGsRPC14json4JsonE(root, "updateStructRefs");
          const _p$3 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          _M0MPB3Map3setGsRPC14json4JsonE(sub, "structRefs", _M0MPC16option6Option10unwrap__orGlE(_tmp$3, new _M0DTPC14json4Json5Array(_p$3)));
          const cls = _M0FP37xmatrix8hub__mbt13session__core31classify__page__update__lineage(_M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(sub), false, 0, undefined));
          if (cls === "foreign") {
            return "{\"action\":\"reject_foreign\",\"nextLineage\":\"rejected\"}";
          }
          if (cls === "shared") {
            next_lineage = "verified";
          }
        } else {
          next_lineage = "verified";
        }
      }
    }
  }
  const _bind$2 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _p = "apply";
  _M0MPB3Map3setGsRPC14json4JsonE(res, "action", new _M0DTPC14json4Json6String(_p));
  const _p$2 = next_lineage;
  _M0MPB3Map3setGsRPC14json4JsonE(res, "nextLineage", new _M0DTPC14json4Json6String(_p$2));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core35plan__page__persist__chunking__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"chunkBaseBody\":false,\"chunkUpdate\":false,\"clearUpdateForShards\":false,\"chunkManifest\":false}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const base_bytes = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "baseBodyBytes"), 0);
  const raw_update_bytes = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "rawUpdateBytes"), 0);
  const limit = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "limit"), 65536);
  const has_load_base = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasLoadBaseBodyChunks"), false);
  const has_load_doc = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasLoadDocChunks"), false);
  const sharding_active = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "shardingActive"), false);
  const has_load_manifest = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasLoadBlockManifestChunks"), false);
  const manifest_bytes = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "manifestBytes"), 0);
  const max_inline_manifest = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "maxInlineManifestBytes"), 32768);
  const combined_exceeds = (base_bytes + raw_update_bytes | 0) > limit;
  const chunk_base = has_load_base && (base_bytes > limit || combined_exceeds && base_bytes >= raw_update_bytes);
  const inline_base_bytes = chunk_base ? 0 : base_bytes;
  const update_exceeds = raw_update_bytes > limit || (inline_base_bytes + raw_update_bytes | 0) > limit;
  const chunk_update = update_exceeds && has_load_doc;
  const clear_update_for_shards = update_exceeds && (!has_load_doc && sharding_active);
  const chunk_manifest = sharding_active && (has_load_manifest && manifest_bytes > max_inline_manifest);
  const _bind$2 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "chunkBaseBody", chunk_base ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "chunkUpdate", chunk_update ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "clearUpdateForShards", clear_update_for_shards ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "chunkManifest", chunk_manifest ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(m, key) {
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
        return $i64_trunc_f64(_n);
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(m, key) {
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
function _M0FP37xmatrix8hub__mbt13session__core6j__obj(val) {
  if (val.$tag === 6) {
    const _Object = val;
    const _m = _Object._0;
    return _m;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core37filter__persisted__page__agents__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"validAgents\":[],\"validCoWriters\":[],\"droppedInvalidAgent\":false}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const now_ms = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "nowMs"), 0n);
  const valid_agents = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let dropped_invalid = false;
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "agents");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _agents = _Some;
    const _bind$3 = _agents.len;
    const _bind$4 = _agents.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const raw_a = _bind$4[_];
        _L: {
          const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_a);
          let a;
          if (_bind$5 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$5;
            a = _Some$2;
          }
          const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(a, "state");
          let is_agent_kind;
          if (_bind$6 === undefined) {
            is_agent_kind = false;
          } else {
            const _Some$2 = _bind$6;
            const _st = _Some$2;
            const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(_st, "user");
            if (_bind$7 === undefined) {
              is_agent_kind = false;
            } else {
              const _Some$3 = _bind$7;
              const _u = _Some$3;
              is_agent_kind = _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(_u, "kind"), _M0FP37xmatrix8hub__mbt13session__core37filter__persisted__page__agents__jsonN6constrS4803);
            }
          }
          if (!is_agent_kind) {
            dropped_invalid = true;
            break _L;
          }
          const at = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(a, "at"), 0n);
          if (BigInt.asIntN(64, BigInt.asUintN(64, now_ms - at)) < BigInt.asIntN(64, _M0FP37xmatrix8hub__mbt13session__core37filter__persisted__page__agents__jsonN8rest__msS4804)) {
            _M0MPC15array5Array4pushGlE(valid_agents, raw_a);
          }
          break _L;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const valid_co_writers = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "coWriters");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _cws = _Some;
    const _bind$4 = _cws.len;
    const _bind$5 = _cws.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$4) {
        const raw_c = _bind$5[_];
        _L: {
          const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_c);
          let c;
          if (_bind$6 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$6;
            c = _Some$2;
          }
          const at = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(c, "at"), 0n);
          if (BigInt.asIntN(64, BigInt.asUintN(64, now_ms - at)) < BigInt.asIntN(64, _M0FP37xmatrix8hub__mbt13session__core37filter__persisted__page__agents__jsonN8rest__msS4804)) {
            _M0MPC15array5Array4pushGlE(valid_co_writers, raw_c);
          }
          break _L;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$4 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "validAgents", new _M0DTPC14json4Json5Array(valid_agents));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "validCoWriters", new _M0DTPC14json4Json5Array(valid_co_writers));
  const _p = dropped_invalid;
  _M0MPB3Map3setGsRPC14json4JsonE(res, "droppedInvalidAgent", _p ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core30plan__page__restore__migration(has_legacy_markdown, has_typing, has_writing, editors_count, live_equals_base) {
  if (has_legacy_markdown) {
    return "convert_legacy";
  }
  if (has_typing) {
    return "finish_typing";
  }
  if (has_writing) {
    return "merge_writing";
  }
  if (editors_count === 0 && !live_equals_base) {
    return "reset_orphan";
  }
  return "none";
}
function _M0FP37xmatrix8hub__mbt13session__core31plan__page__pg__head__reconcile(has_pg_meta, principal_id, pg_revision, base_revision, pg_agent_suggest_only, base_agent_suggest_only) {
  if (!has_pg_meta || principal_id === "system:page-session-rehydrate") {
    return "noop";
  }
  if (pg_revision > base_revision) {
    return "adopt_fresh_head";
  }
  if (!(pg_agent_suggest_only === base_agent_suggest_only)) {
    return "update_suggest_only";
  }
  return "noop";
}
function _M0FP37xmatrix8hub__mbt13session__core32plan__page__shard__restore__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"docSource\":\"load_fresh_head\",\"activateSharding\":false,\"syncShardsFromLive\":false,\"rollbackStaleShards\":false,\"seedShardsFromFreshHead\":false,\"needsPersist\":true}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const shard_mode_blocks = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "persistedShardModeBlocks"), false);
  const has_manifest = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasBlockManifest"), false);
  const has_update = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasPersistedUpdate"), false);
  const restored_shards = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "restoredFromShards"), false);
  const wants_shards = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "wantsBlockShards"), false);
  let doc_source = "persisted_update";
  let activate_sharding = false;
  let sync_shards_from_live = false;
  let rollback_stale = false;
  let seed_from_fresh = false;
  let needs_persist = false;
  if (shard_mode_blocks && has_manifest) {
    if (has_update) {
      doc_source = "persisted_update";
    } else {
      if (restored_shards) {
        doc_source = "rebuild_shards";
        needs_persist = true;
      } else {
        doc_source = "load_fresh_head";
        needs_persist = true;
      }
    }
    if (wants_shards && (restored_shards || !has_update && !restored_shards)) {
      activate_sharding = restored_shards;
      if (has_update && restored_shards) {
        sync_shards_from_live = true;
      }
    }
    if (!wants_shards || !restored_shards && has_update) {
      activate_sharding = false;
      rollback_stale = true;
      needs_persist = true;
    }
  } else {
    if (has_update) {
      doc_source = "persisted_update";
    } else {
      doc_source = "load_fresh_head";
      needs_persist = true;
    }
    if (wants_shards) {
      seed_from_fresh = true;
    }
  }
  const _bind$2 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _p = doc_source;
  _M0MPB3Map3setGsRPC14json4JsonE(res, "docSource", new _M0DTPC14json4Json6String(_p));
  const _p$2 = activate_sharding;
  _M0MPB3Map3setGsRPC14json4JsonE(res, "activateSharding", _p$2 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  const _p$3 = sync_shards_from_live;
  _M0MPB3Map3setGsRPC14json4JsonE(res, "syncShardsFromLive", _p$3 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  const _p$4 = rollback_stale;
  _M0MPB3Map3setGsRPC14json4JsonE(res, "rollbackStaleShards", _p$4 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  const _p$5 = seed_from_fresh;
  _M0MPB3Map3setGsRPC14json4JsonE(res, "seedShardsFromFreshHead", _p$5 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  const _p$6 = needs_persist;
  _M0MPB3Map3setGsRPC14json4JsonE(res, "needsPersist", _p$6 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core17starts__with__str(s, prefix) {
  const plen = prefix.length;
  if (plen > s.length) {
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
function _M0FP37xmatrix8hub__mbt13session__core37principal__subject__to__write__budget(kind, label) {
  if (kind === "agent") {
    return true;
  }
  return _M0FP37xmatrix8hub__mbt13session__core17starts__with__str(label, "Memory Organizer");
}
function _M0FP37xmatrix8hub__mbt13session__core13join__strings(parts, sep) {
  const len = parts.len;
  if (len === 0) {
    return "";
  }
  if (len === 1) {
    if (0 >= parts.len) {
      $panic();
    }
    return parts.buf[0];
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (i > 0) {
        sb.val = `${sb.val}${sep}`;
      }
      if (i < 0 || i >= parts.len) {
        $panic();
      }
      const _p = parts.buf[i];
      sb.val = `${sb.val}${_p}`;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt13session__core37format__program__guard__message__json(violations_json) {
  let arr;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt13session__core16parse__json__opt(violations_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          arr = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "Edit refused: .";
  }
  const removed_names = new _M0TPB5ArrayGsE([], 0);
  const removed_flags = new _M0TPB5ArrayGsE([], 0);
  const broken_items = new _M0TPB5ArrayGsE([], 0);
  const _bind = arr.len;
  const _bind$2 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const raw = _bind$2[_];
      _L$2: {
        const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw);
        let v;
        if (_bind$3 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$3;
          v = _Some;
        }
        const reason = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(v, "reason"), "");
        const name = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(v, "name"), "");
        if (reason === "removed") {
          _M0MPC15array5Array4pushGlE(removed_names, `\`${name}\``);
          _M0MPC15array5Array4pushGlE(removed_flags, `--remove-program ${name}`);
        } else {
          if (reason === "broken") {
            const detail = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(v, "detail"), "");
            _M0MPC15array5Array4pushGlE(broken_items, `\`${name}\`: ${detail}`);
          }
        }
        break _L$2;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const parts = new _M0TPB5ArrayGsE([], 0);
  if (removed_names.len > 0) {
    const plural = removed_names.len > 1;
    const names_s = _M0FP37xmatrix8hub__mbt13session__core13join__strings(removed_names, ", ");
    const flags_s = _M0FP37xmatrix8hub__mbt13session__core13join__strings(removed_flags, " ");
    const s_suffix = plural ? "s" : "";
    const pronoun = plural ? "them" : "it";
    _M0MPC15array5Array4pushGlE(parts, `running program${s_suffix} ${names_s} would be removed from the page (keep the \`norn run\` block${s_suffix}, or pass ${flags_s} to stop ${pronoun} explicitly)`);
  }
  if (broken_items.len > 0) {
    const s_suffix = broken_items.len > 1 ? "s" : "";
    _M0MPC15array5Array4pushGlE(parts, `running program${s_suffix} would no longer check (${_M0FP37xmatrix8hub__mbt13session__core13join__strings(broken_items, "; ")})`);
  }
  return `Edit refused: ${_M0FP37xmatrix8hub__mbt13session__core13join__strings(parts, "; ")}.`;
}
function _M0FP37xmatrix8hub__mbt13session__core43format__bloat__growth__error__message__json(detail_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(detail_json);
  let obj;
  if (_bind === undefined) {
    return "Memory write budget blocked agent growth (page 0→0 prose chars). Rewrite the overweight section in place to current truth only, or split into a child page; shrink/flat edits always pass.";
  } else {
    const _Some = _bind;
    obj = _Some;
  }
  const before_chars = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(obj, "beforeChars"), 0);
  const after_chars = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(obj, "afterChars"), 0);
  const page_before = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(obj, "pageBeforeChars"), 0);
  const page_after = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(obj, "pageAfterChars"), 0);
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(obj, "sectionTitle");
  let section_desc;
  if (_bind$2 === undefined) {
    section_desc = `page ${_M0MPC13int3Int18to__string_2einner(page_before, 10)}→${_M0MPC13int3Int18to__string_2einner(page_after, 10)} prose chars`;
  } else {
    const _Some = _bind$2;
    const _title = _Some;
    section_desc = _title.length > 0 ? `section \"${_title}\" ${_M0MPC13int3Int18to__string_2einner(before_chars, 10)}→${_M0MPC13int3Int18to__string_2einner(after_chars, 10)} prose chars` : `page ${_M0MPC13int3Int18to__string_2einner(page_before, 10)}→${_M0MPC13int3Int18to__string_2einner(page_after, 10)} prose chars`;
  }
  return `Memory write budget blocked agent growth (${section_desc}). Rewrite the overweight section in place to current truth only, or split into a child page; shrink/flat edits always pass.`;
}
function _M0FP37xmatrix8hub__mbt13session__core13j__str__array(items) {
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = items.len;
  const _bind$2 = items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      _M0MPC15array5Array4pushGlE(out, new _M0DTPC14json4Json6String(item));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPC14json4Json5Array(out);
}
function _M0FP37xmatrix8hub__mbt13session__core37build__bloat__hygiene__warnings__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const section_soft = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "sectionSoftBudget"), 0);
  const page_soft = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "pageSoftBudget"), 0);
  const warnings = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "softSections");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _secs = _Some;
    const _bind$3 = _secs.len;
    const _bind$4 = _secs.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const raw = _bind$4[_];
        _L: {
          const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw);
          let s;
          if (_bind$5 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$5;
            s = _Some$2;
          }
          const title = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(s, "title"), "");
          const chars = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(s, "chars"), 0);
          _M0MPC15array5Array4pushGlE(warnings, `Section \"${title}\" is ${_M0MPC13int3Int18to__string_2einner(chars, 10)} prose chars (soft budget ${_M0MPC13int3Int18to__string_2einner(section_soft, 10)}); rewrite in place instead of appending.`);
          break _L;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const page_net_grew = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "pageNetGrew"), false);
  const after_page = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "afterPageChars"), 0);
  if (page_net_grew && after_page > page_soft) {
    _M0MPC15array5Array4pushGlE(warnings, `Page is ${_M0MPC13int3Int18to__string_2einner(after_page, 10)} prose chars (soft budget ${_M0MPC13int3Int18to__string_2einner(page_soft, 10)}); keep current truth only.`);
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix8hub__mbt13session__core13j__str__array(warnings), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core18utf8__byte__length(s) {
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
          if (cu >= 55296 && (cu <= 56319 && (i + 1 | 0) < len)) {
            const _p$2 = i + 1 | 0;
            const next = _p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob();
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
function _M0FP37xmatrix8hub__mbt13session__core37plan__page__commit__attribution__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"action\":\"settled_unchanged\"}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const snapshot = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "snapshot"), "");
  const base_body = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "baseBody"), "");
  if (snapshot === base_body) {
    return "{\"action\":\"settled_unchanged\"}";
  }
  const max_bytes = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "maxBytes"), 1048576);
  if (_M0FP37xmatrix8hub__mbt13session__core18utf8__byte__length(snapshot) > max_bytes) {
    return "{\"action\":\"too_large\"}";
  }
  const snapshot_seq = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "snapshotSeq"), 0);
  const raw_editors = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "editors"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const eligible = new _M0TPB5ArrayGUiiRPB3MapGsRPC14json4JsonEEE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < raw_editors.len) {
      if (i < 0 || i >= raw_editors.len) {
        $panic();
      }
      const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_editors.buf[i]);
      if (_bind$2 === undefined) {
      } else {
        const _Some = _bind$2;
        const _ed = _Some;
        const seq = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(_ed, "seq"), 0);
        if (seq <= snapshot_seq) {
          const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(_ed, "principal");
          if (_bind$3 === undefined) {
          } else {
            const _Some$2 = _bind$3;
            const _p = _Some$2;
            _M0MPC15array5Array4pushGlE(eligible, { _0: i, _1: seq, _2: _p });
          }
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (eligible.len === 0) {
    return "{\"action\":\"no_author\"}";
  }
  _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(eligible, (a, b) => $compare_int(a._1, b._1));
  const _bind$2 = eligible.len - 1 | 0;
  if (_bind$2 < 0 || _bind$2 >= eligible.len) {
    $panic();
  }
  const _bind$3 = eligible.buf[_bind$2];
  const _author_orig_idx = _bind$3._0;
  const _author_p = _bind$3._2;
  const _p = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(_author_p, "kind"), "user");
  const _p$2 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(_author_p, "id"), "");
  const author_key = `${_p}:${_p$2}`;
  const _bind$4 = [];
  const conv_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$4, 0, 0), undefined);
  const conv_ids = new _M0TPB5ArrayGsE([], 0);
  const co_authors = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$5 = eligible.len;
  const _bind$6 = eligible.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$5) {
      const entry = _bind$6[_];
      const p = entry._2;
      const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(p, "conversationId");
      if (_bind$7 === undefined) {
      } else {
        const _Some = _bind$7;
        const _cid = _Some;
        if (_cid.length > 0 && !_M0MPB3Map8containsGsbE(conv_seen, _cid)) {
          _M0MPB3Map3setGsbE(conv_seen, _cid, true);
          _M0MPC15array5Array4pushGlE(conv_ids, _cid);
        }
      }
      const _p$3 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(p, "kind"), "user");
      const _p$4 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(p, "id"), "");
      const pk = `${_p$3}:${_p$4}`;
      if (!(pk === author_key)) {
        const _bind$8 = [];
        const ca = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
        const _p$5 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(p, "kind"), "user");
        _M0MPB3Map3setGsRPC14json4JsonE(ca, "kind", new _M0DTPC14json4Json6String(_p$5));
        const _p$6 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(p, "id"), "");
        _M0MPB3Map3setGsRPC14json4JsonE(ca, "id", new _M0DTPC14json4Json6String(_p$6));
        const _p$7 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(p, "label"), "");
        _M0MPB3Map3setGsRPC14json4JsonE(ca, "label", new _M0DTPC14json4Json6String(_p$7));
        const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(p, "ownerUserId");
        if (_bind$9 === undefined) {
        } else {
          const _Some = _bind$9;
          const _oid = _Some;
          if (_oid.length > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(ca, "ownerUserId", new _M0DTPC14json4Json6String(_oid));
          }
        }
        _M0MPC15array5Array4pushGlE(co_authors, new _M0DTPC14json4Json6Object(ca));
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$7 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
  const _p$3 = "commit";
  _M0MPB3Map3setGsRPC14json4JsonE(res, "action", new _M0DTPC14json4Json6String(_p$3));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "authorIndex", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(_author_orig_idx));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "authorKey", new _M0DTPC14json4Json6String(author_key));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "conversationIds", _M0FP37xmatrix8hub__mbt13session__core13j__str__array(conv_ids));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "coAuthors", new _M0DTPC14json4Json5Array(co_authors));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core8sub__str(s, start, end) {
  const len = s.length;
  const a = start < 0 ? 0 : start > len ? len : start;
  const b = end < a ? a : end > len ? len : end;
  return a === 0 && b === len ? s : b <= a ? "" : s.substring(a, b);
}
function _M0FP37xmatrix8hub__mbt13session__core17replace__all__str(s, needle, replacement) {
  const nlen = needle.length;
  if (nlen === 0) {
    return s;
  }
  const slen = s.length;
  if (nlen > slen) {
    return s;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  let changed = false;
  while (true) {
    if (i <= (slen - nlen | 0)) {
      let matched = true;
      let _tmp = 0;
      while (true) {
        const j = _tmp;
        if (j < nlen) {
          const _p = i + j | 0;
          if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) !== (j >>> 0 < needle.length ? needle.charCodeAt(j) : $oob())) {
            matched = false;
            break;
          }
          _tmp = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (matched) {
        sb.val = `${sb.val}${replacement}`;
        i = i + nlen | 0;
        changed = true;
      } else {
        const _p = _M0FP37xmatrix8hub__mbt13session__core8sub__str(s, i, i + 1 | 0);
        sb.val = `${sb.val}${_p}`;
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  if (!changed) {
    return s;
  }
  if (i < slen) {
    const _p = _M0FP37xmatrix8hub__mbt13session__core8sub__str(s, i, slen);
    sb.val = `${sb.val}${_p}`;
  }
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt13session__core24plan__page__reload__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"mode\":\"noop\",\"scrubbedChanged\":false,\"scrubbedMarkdown\":\"\"}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  if (!_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "loaded"), false)) {
    return "{\"mode\":\"noop\",\"scrubbedChanged\":false,\"scrubbedMarkdown\":\"\"}";
  }
  const has_redact = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasRedact"), false);
  const needle = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "needle"), "");
  if (has_redact && needle.length > 0) {
    const current = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "currentMarkdown"), "");
    const replacement = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "replacement"), "");
    const scrubbed = _M0FP37xmatrix8hub__mbt13session__core17replace__all__str(current, needle, replacement);
    const _bind$2 = [];
    const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    const _p = "redact";
    _M0MPB3Map3setGsRPC14json4JsonE(res, "mode", new _M0DTPC14json4Json6String(_p));
    const _p$2 = !(scrubbed === current);
    _M0MPB3Map3setGsRPC14json4JsonE(res, "scrubbedChanged", _p$2 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
    _M0MPB3Map3setGsRPC14json4JsonE(res, "scrubbedMarkdown", new _M0DTPC14json4Json6String(scrubbed));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
  }
  const is_replace = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "replace"), false);
  const mode = is_replace ? "replace" : "rebase";
  const _bind$2 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "mode", new _M0DTPC14json4Json6String(mode));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "scrubbedChanged", _M0DTPC14json4Json5False__);
  const _p = "";
  _M0MPB3Map3setGsRPC14json4JsonE(res, "scrubbedMarkdown", new _M0DTPC14json4Json6String(_p));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core37build__page__schedule__problems__json(schedules_json) {
  let arr;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt13session__core16parse__json__opt(schedules_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          arr = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "[]";
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = arr.len;
  const _bind$2 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const raw = _bind$2[_];
      _L$2: {
        const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw);
        let item;
        if (_bind$3 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$3;
          item = _Some;
        }
        if (_M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(item, "status"), "") === "done") {
          break _L$2;
        }
        const _bind$4 = [];
        const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
        const _p = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(item, "source"), "");
        _M0MPB3Map3setGsRPC14json4JsonE(m, "source", new _M0DTPC14json4Json6String(_p));
        const _p$2 = "Schedule lines no longer run. Write this as a program: a code block tagged `norn run <name>` (https://xmatrix.page/docs/programs)";
        _M0MPB3Map3setGsRPC14json4JsonE(m, "problem", new _M0DTPC14json4Json6String(_p$2));
        _M0MPC15array5Array4pushGlE(out, new _M0DTPC14json4Json6Object(m));
        break _L$2;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core25build__page__notice__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const kind = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "type"), "");
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "type", new _M0DTPC14json4Json6String(kind));
  switch (kind) {
    case "session": {
      const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "headRevision");
      let _tmp;
      if (_bind$3 === undefined) {
        _tmp = _M0DTPC14json4Json4Null__;
      } else {
        const _Some = _bind$3;
        const _r = _Some;
        _tmp = _M0FP37xmatrix8hub__mbt13session__core11j__int__val(_r);
      }
      _M0MPB3Map3setGsRPC14json4JsonE(out, "headRevision", _tmp);
      const _p = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "canEdit"), false);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "canEdit", _p ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
      const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "docEpoch");
      if (_bind$4 === undefined) {
      } else {
        const _Some = _bind$4;
        const _e = _Some;
        if (_e.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "docEpoch", new _M0DTPC14json4Json6String(_e));
        }
      }
      break;
    }
    case "session-reset": {
      const _p$2 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "reason"), "crdt_lineage_mismatch");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "reason", new _M0DTPC14json4Json6String(_p$2));
      const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "docEpoch");
      if (_bind$5 === undefined) {
      } else {
        const _Some = _bind$5;
        const _e = _Some;
        if (_e.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "docEpoch", new _M0DTPC14json4Json6String(_e));
        }
      }
      break;
    }
    case "access": {
      const _p$3 = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "canEdit"), false);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "canEdit", _p$3 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
      break;
    }
    case "committed": {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "revision", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(_M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "revision"), 0)));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "headRevision", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(_M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "headRevision"), 0)));
      const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "author");
      if (_bind$6 === undefined) {
      } else {
        const _Some = _bind$6;
        const _a = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "author", new _M0DTPC14json4Json6String(_a));
      }
      break;
    }
    case "suggestion": {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "revision", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(_M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "revision"), 0)));
      const _p$4 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "author"), "");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "author", new _M0DTPC14json4Json6String(_p$4));
      break;
    }
    case "error": {
      const _p$5 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "code"), "error");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "code", new _M0DTPC14json4Json6String(_p$5));
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core37plan__page__submit__edit__bloat__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"action\":\"allow\"}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const decision = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "decision"), "allow");
  const before_page = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "beforePageChars"), 0);
  const after_page = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "afterPageChars"), 0);
  if (decision === "block_growth") {
    const _bind$2 = [];
    const detail = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "hardSection");
    if (_bind$3 === undefined) {
      _M0MPB3Map3setGsRPC14json4JsonE(detail, "beforeChars", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(before_page));
      _M0MPB3Map3setGsRPC14json4JsonE(detail, "afterChars", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(after_page));
    } else {
      const _Some = _bind$3;
      const _hs = _Some;
      const _tmp = _M0MPB3Map3getGsRPC14json4JsonE(_hs, "id");
      const _p = "";
      _M0MPB3Map3setGsRPC14json4JsonE(detail, "sectionId", _M0MPC16option6Option10unwrap__orGlE(_tmp, new _M0DTPC14json4Json6String(_p)));
      const _tmp$2 = _M0MPB3Map3getGsRPC14json4JsonE(_hs, "title");
      const _p$2 = "";
      _M0MPB3Map3setGsRPC14json4JsonE(detail, "sectionTitle", _M0MPC16option6Option10unwrap__orGlE(_tmp$2, new _M0DTPC14json4Json6String(_p$2)));
      _M0MPB3Map3setGsRPC14json4JsonE(detail, "beforeChars", _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(_hs, "before"), _M0FP37xmatrix8hub__mbt13session__core11j__int__val(0)));
      _M0MPB3Map3setGsRPC14json4JsonE(detail, "afterChars", _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(_hs, "after"), _M0FP37xmatrix8hub__mbt13session__core11j__int__val(0)));
    }
    _M0MPB3Map3setGsRPC14json4JsonE(detail, "pageBeforeChars", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(before_page));
    _M0MPB3Map3setGsRPC14json4JsonE(detail, "pageAfterChars", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(after_page));
    const _bind$4 = [];
    const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
    const _p = "block";
    _M0MPB3Map3setGsRPC14json4JsonE(res, "action", new _M0DTPC14json4Json6String(_p));
    _M0MPB3Map3setGsRPC14json4JsonE(res, "detail", new _M0DTPC14json4Json6Object(detail));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
  }
  if (decision === "allow_with_warning") {
    const warnings_json = _M0FP37xmatrix8hub__mbt13session__core37build__bloat__hygiene__warnings__json(input_json);
    const _tmp = _M0FP37xmatrix8hub__mbt13session__core16parse__json__opt(warnings_json);
    const _p = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const warnings = _M0MPC16option6Option10unwrap__orGlE(_tmp, new _M0DTPC14json4Json5Array(_p));
    const _bind$2 = [];
    const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    const _p$2 = "warn";
    _M0MPB3Map3setGsRPC14json4JsonE(res, "action", new _M0DTPC14json4Json6String(_p$2));
    _M0MPB3Map3setGsRPC14json4JsonE(res, "warnings", warnings);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
  }
  return "{\"action\":\"allow\"}";
}
function _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(v) {
  const _p = $f64_convert_i64(BigInt.asIntN(64, v));
  const _p$2 = undefined;
  return new _M0DTPC14json4Json6Number(_p, _p$2);
}
function _M0FP37xmatrix8hub__mbt13session__core31update__seen__co__writers__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"entries\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const key = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "key"), "");
  if (key.length === 0) {
    return "{\"entries\":[]}";
  }
  const markdown = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "markdown"), "");
  const now_ms = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "nowMs"), 0n);
  const kept = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "entries");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _entries = _Some;
    const _bind$3 = _entries.len;
    const _bind$4 = _entries.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const raw_e = _bind$4[_];
        _L: {
          const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_e);
          let e;
          if (_bind$5 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$5;
            e = _Some$2;
          }
          const ek = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(e, "key"), "");
          const at = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(e, "at"), 0n);
          if (!(ek === key) && BigInt.asIntN(64, BigInt.asUintN(64, now_ms - at)) < BigInt.asIntN(64, _M0FP37xmatrix8hub__mbt13session__core31update__seen__co__writers__jsonN8rest__msS5104)) {
            _M0MPC15array5Array4pushGlE(kept, raw_e);
          }
          break _L;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$3 = [];
  const fresh = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(fresh, "key", new _M0DTPC14json4Json6String(key));
  const _p = _M0FP37xmatrix8hub__mbt13session__core27page__markdown__fingerprint(markdown);
  _M0MPB3Map3setGsRPC14json4JsonE(fresh, "bodyHash", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(fresh, "at", _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(now_ms));
  _M0MPC15array5Array4pushGlE(kept, new _M0DTPC14json4Json6Object(fresh));
  const start = kept.len > 64 ? kept.len - 64 | 0 : 0;
  const trimmed = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i < kept.len) {
      if (i < 0 || i >= kept.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGlE(trimmed, kept.buf[i]);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "entries", new _M0DTPC14json4Json5Array(trimmed));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core34is__cowriter__unchanged__reconnect(has_seen, seen_at_ms, seen_body_hash, now_ms, current_markdown) {
  if (!has_seen) {
    return false;
  }
  if (now_ms - seen_at_ms >= 86400000 + 0) {
    return false;
  }
  return seen_body_hash === _M0FP37xmatrix8hub__mbt13session__core27page__markdown__fingerprint(current_markdown);
}
function _M0FP37xmatrix8hub__mbt13session__core29next__agent__awareness__clock(prev_clock, now_ms) {
  const next_from_prev = prev_clock + 1;
  return next_from_prev > now_ms ? next_from_prev : now_ms;
}
function _M0FP37xmatrix8hub__mbt13session__core13j__i64__array(items) {
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = items.len;
  const _bind$2 = items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(item));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPC14json4Json5Array(out);
}
function _M0FP37xmatrix8hub__mbt13session__core25plan__renew__agents__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"expiredClientIds\":[],\"renewClientIds\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const now_ms = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "nowMs"), 0n);
  const stale_ms = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "staleMs"), 0n);
  const expired = new _M0TPB5ArrayGlE([], 0);
  const renew = new _M0TPB5ArrayGlE([], 0);
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "resting");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _items = _Some;
    const _bind$3 = _items.len;
    const _bind$4 = _items.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const raw = _bind$4[_];
        _L: {
          const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw);
          let r;
          if (_bind$5 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$5;
            r = _Some$2;
          }
          const cid = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(r, "clientId"), 0n);
          const at = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(r, "at"), 0n);
          if (BigInt.asIntN(64, BigInt.asUintN(64, now_ms - at)) >= BigInt.asIntN(64, _M0FP37xmatrix8hub__mbt13session__core25plan__renew__agents__jsonN8rest__msS5150)) {
            _M0MPC15array5Array4pushGlE(expired, cid);
            break _L;
          }
          const in_awareness = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(r, "inAwareness"), false);
          const has_meta = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(r, "hasMeta"), false);
          const last_updated = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(r, "lastUpdated"), 0n);
          if (in_awareness && (has_meta && BigInt.asIntN(64, BigInt.asUintN(64, now_ms - last_updated)) < BigInt.asIntN(64, stale_ms))) {
            break _L;
          }
          _M0MPC15array5Array4pushGlE(renew, cid);
          break _L;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$3 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "expiredClientIds", _M0FP37xmatrix8hub__mbt13session__core13j__i64__array(expired));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "renewClientIds", _M0FP37xmatrix8hub__mbt13session__core13j__i64__array(renew));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core37plan__drop__outdated__awareness__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"outdatedClientIds\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const now_ms = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "nowMs"), 0n);
  const timeout_ms = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "outdatedTimeoutMs"), 30000n);
  const outdated = new _M0TPB5ArrayGlE([], 0);
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "entries");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _items = _Some;
    const _bind$3 = _items.len;
    const _bind$4 = _items.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const raw = _bind$4[_];
        _L: {
          const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw);
          let e;
          if (_bind$5 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$5;
            e = _Some$2;
          }
          const in_states = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(e, "inStates"), false);
          const last_updated = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(e, "lastUpdated"), 0n);
          if (in_states && BigInt.asIntN(64, BigInt.asUintN(64, now_ms - last_updated)) >= BigInt.asIntN(64, timeout_ms)) {
            _M0MPC15array5Array4pushGlE(outdated, _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(e, "clientId"), 0n));
          }
          break _L;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$3 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "outdatedClientIds", _M0FP37xmatrix8hub__mbt13session__core13j__i64__array(outdated));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core12j__copy__obj(src) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GllE(src);
  while (true) {
    const _bind$2 = _M0MPB5Iter24nextGllE(_it);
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
function _M0FP37xmatrix8hub__mbt13session__core11j__has__key(m, key) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
  return !(_bind === undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core36merge__agent__awareness__state__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "null";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "state");
  let state;
  if (_bind$2 === undefined) {
    return "null";
  } else {
    const _Some = _bind$2;
    state = _Some;
  }
  const out = _M0FP37xmatrix8hub__mbt13session__core12j__copy__obj(state);
  const now_ms = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "nowMs"), 0n);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "updatedAt", _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(now_ms));
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "restingState");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _resting = _Some;
    if (!_M0FP37xmatrix8hub__mbt13session__core11j__has__key(out, "cursor")) {
      const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(_resting, "cursor");
      if (_bind$4 === undefined) {
      } else {
        const _Some$2 = _bind$4;
        const _x = _Some$2;
        if (_x.$tag === 0) {
        } else {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "cursor", _x);
        }
      }
    }
    if (!_M0FP37xmatrix8hub__mbt13session__core11j__has__key(out, "wrote")) {
      const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(_resting, "wrote");
      if (_bind$4 === undefined) {
      } else {
        const _Some$2 = _bind$4;
        const _x = _Some$2;
        if (_x.$tag === 0) {
        } else {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "wrote", _x);
        }
      }
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core43plan__cowriter__disconnect__awareness__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"keepWatching\":false,\"nextState\":null}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "restingState");
  let resting;
  if (_bind$2 === undefined) {
    return "{\"keepWatching\":false,\"nextState\":null}";
  } else {
    const _Some = _bind$2;
    resting = _Some;
  }
  const now_ms = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "nowMs"), 0n);
  const ink_ms = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "inkMs"), 30000n);
  let fresh = false;
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(resting, "wrote");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _wrote = _Some;
    const _bind$4 = _wrote.len;
    const _bind$5 = _wrote.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$4) {
        const raw = _bind$5[_];
        const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw);
        if (_bind$6 === undefined) {
        } else {
          const _Some$2 = _bind$6;
          const _item = _Some$2;
          const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(_item, "at");
          if (_bind$7 === undefined) {
          } else {
            const _Some$3 = _bind$7;
            const _at = _Some$3;
            if (BigInt.asIntN(64, BigInt.asUintN(64, now_ms - _at)) < BigInt.asIntN(64, ink_ms)) {
              fresh = true;
              break;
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
  if (!fresh) {
    return "{\"keepWatching\":false,\"nextState\":null}";
  }
  const _bind$4 = [];
  const next = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GllE(resting);
  while (true) {
    const _bind$5 = _M0MPB5Iter24nextGllE(_it);
    if (_bind$5 === undefined) {
      break;
    } else {
      const _Some = _bind$5;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      let _tmp;
      const _p = "undo";
      if (!(_k === _p)) {
        const _p$2 = "say";
        _tmp = !(_k === _p$2);
      } else {
        _tmp = false;
      }
      if (_tmp) {
        _M0MPB3Map3setGsRPC14json4JsonE(next, _k, _v);
      }
      continue;
    }
  }
  const _p = "watching";
  _M0MPB3Map3setGsRPC14json4JsonE(next, "activity", new _M0DTPC14json4Json6String(_p));
  const _bind$5 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "keepWatching", _M0DTPC14json4Json4True__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "nextState", new _M0DTPC14json4Json6Object(next));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core13is__js__space(cu) {
  return cu === 32 || (cu >= 9 && cu <= 13 || (cu === 160 || (cu === 5760 || (cu >= 8192 && cu <= 8202 || (cu === 8232 || (cu === 8233 || (cu === 8239 || (cu === 8287 || (cu === 12288 || cu === 65279)))))))));
}
function _M0FP37xmatrix8hub__mbt13session__core8js__trim(s) {
  const len = s.length;
  let a = 0;
  while (true) {
    let _tmp;
    if (a < len) {
      const _p = a;
      _tmp = _M0FP37xmatrix8hub__mbt13session__core13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
      _tmp = _M0FP37xmatrix8hub__mbt13session__core13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
  return _M0FP37xmatrix8hub__mbt13session__core8sub__str(s, a, b);
}
function _M0FP37xmatrix8hub__mbt13session__core38build__agent__awareness__payload__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = [];
  const user = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _p = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "id"), "");
  _M0MPB3Map3setGsRPC14json4JsonE(user, "id", new _M0DTPC14json4Json6String(_p));
  const _p$2 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "label"), "");
  _M0MPB3Map3setGsRPC14json4JsonE(user, "name", new _M0DTPC14json4Json6String(_p$2));
  const _p$3 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "color"), "");
  _M0MPB3Map3setGsRPC14json4JsonE(user, "color", new _M0DTPC14json4Json6String(_p$3));
  const _p$4 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "kind"), "agent");
  _M0MPB3Map3setGsRPC14json4JsonE(user, "kind", new _M0DTPC14json4Json6String(_p$4));
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "harness");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _h = _Some;
    if (_h.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(user, "harness", new _M0DTPC14json4Json6String(_h));
    }
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "conversationId");
  let _tmp;
  if (_bind$4 === undefined) {
    _tmp = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$4;
    const _c = _Some;
    _tmp = _c.length > 0 ? new _M0DTPC14json4Json6String(_c) : _M0DTPC14json4Json4Null__;
  }
  _M0MPB3Map3setGsRPC14json4JsonE(user, "conversationId", _tmp);
  const _bind$5 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "user", new _M0DTPC14json4Json6Object(user));
  const raw_act = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "activity"), "viewing");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "activity", new _M0DTPC14json4Json6String(raw_act));
  const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "block");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _b = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "block", new _M0DTPC14json4Json6String(_b));
  }
  const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(root, "since");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _x = _Some;
    if (_x.$tag === 0) {
    } else {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "since", _x);
    }
  }
  if (_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "stalled"), false)) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "stalled", _M0DTPC14json4Json4True__);
  }
  const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(root, "cursorAt");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _x = _Some;
    if (_x.$tag === 0) {
    } else {
      const _bind$9 = [];
      const cur = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(cur, "anchor", _x);
      _M0MPB3Map3setGsRPC14json4JsonE(cur, "head", _x);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "cursor", new _M0DTPC14json4Json6Object(cur));
    }
  }
  const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "say");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "say", new _M0DTPC14json4Json6String(_s));
    }
  }
  if (_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "undoable"), false)) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "undo", _M0DTPC14json4Json4True__);
  }
  const _bind$10 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "commentId");
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _cid = _Some;
    const t = _M0FP37xmatrix8hub__mbt13session__core8js__trim(_cid);
    if (t.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "commentId", new _M0DTPC14json4Json6String(t));
    }
  }
  const _bind$11 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "wrote");
  if (_bind$11 === undefined) {
    const _bind$12 = _M0MPB3Map3getGsRPC14json4JsonE(root, "wroteFrom");
    const _bind$13 = _M0MPB3Map3getGsRPC14json4JsonE(root, "wroteTo");
    const _bind$14 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "wroteAt");
    if (_bind$12 === undefined) {
    } else {
      const _Some = _bind$12;
      const _wf = _Some;
      if (_bind$13 === undefined) {
      } else {
        const _Some$2 = _bind$13;
        const _wt = _Some$2;
        if (_bind$14 === undefined) {
        } else {
          const _Some$3 = _bind$14;
          const _wat = _Some$3;
          if (_wf.$tag === 0) {
          } else {
            if (_wt.$tag === 0) {
            } else {
              const _bind$15 = [];
              const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$15, 0, 0), undefined);
              _M0MPB3Map3setGsRPC14json4JsonE(item, "from", _wf);
              _M0MPB3Map3setGsRPC14json4JsonE(item, "to", _wt);
              _M0MPB3Map3setGsRPC14json4JsonE(item, "at", _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(_wat));
              const _p$5 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(item)], 1);
              _M0MPB3Map3setGsRPC14json4JsonE(out, "wrote", new _M0DTPC14json4Json5Array(_p$5));
            }
          }
        }
      }
    }
  } else {
    const _Some = _bind$11;
    const _w = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "wrote", new _M0DTPC14json4Json5Array(_w));
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core28compute__page__present__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const now_ms = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "nowMs"), 0n);
  const _bind$2 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "states");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _items = _Some;
    const _bind$4 = _items.len;
    const _bind$5 = _items.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$4) {
        const raw = _bind$5[_];
        _L: {
          const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw);
          let entry;
          if (_bind$6 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$6;
            entry = _Some$2;
          }
          const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(entry, "state");
          let state;
          if (_bind$7 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$7;
            state = _Some$2;
          }
          const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(state, "user");
          let user;
          if (_bind$8 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$8;
            user = _Some$2;
          }
          const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(user, "name");
          let name;
          if (_bind$9 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$9;
            name = _Some$2;
          }
          const _bind$10 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(user, "color");
          let color;
          if (_bind$10 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$10;
            color = _Some$2;
          }
          const kind = _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(user, "kind"), _M0FP37xmatrix8hub__mbt13session__core28compute__page__present__jsonN6constrS5321) ? "agent" : "user";
          const has_rest = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(entry, "hasResting"), false);
          const rest_at = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(entry, "restingAt"), 0n);
          if (has_rest && BigInt.asIntN(64, BigInt.asUintN(64, now_ms - rest_at)) > BigInt.asIntN(64, _M0FP37xmatrix8hub__mbt13session__core28compute__page__present__jsonN11present__msS5322)) {
            break _L;
          }
          const conv_id_opt = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(user, "conversationId");
          let who;
          if (kind === "agent") {
            if (conv_id_opt === undefined) {
              who = `agent:${name}`;
            } else {
              const _Some$2 = conv_id_opt;
              const _cid = _Some$2;
              who = `agent:${name}:${_cid}`;
            }
          } else {
            who = `user:${name}`;
          }
          if (_M0MPB3Map8containsGsbE(seen, who)) {
            break _L;
          }
          _M0MPB3Map3setGsbE(seen, who, true);
          const _bind$11 = [];
          const row = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(row, "name", new _M0DTPC14json4Json6String(name));
          _M0MPB3Map3setGsRPC14json4JsonE(row, "color", new _M0DTPC14json4Json6String(color));
          _M0MPB3Map3setGsRPC14json4JsonE(row, "kind", new _M0DTPC14json4Json6String(kind));
          const _bind$12 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(state, "activity");
          let _tmp$2;
          if (_bind$12 === undefined) {
            _tmp$2 = _M0DTPC14json4Json4Null__;
          } else {
            const _Some$2 = _bind$12;
            const _a = _Some$2;
            _tmp$2 = new _M0DTPC14json4Json6String(_a);
          }
          _M0MPB3Map3setGsRPC14json4JsonE(row, "activity", _tmp$2);
          const _bind$13 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(state, "block");
          let _tmp$3;
          if (_bind$13 === undefined) {
            _tmp$3 = _M0DTPC14json4Json4Null__;
          } else {
            const _Some$2 = _bind$13;
            const _b = _Some$2;
            _tmp$3 = new _M0DTPC14json4Json6String(_b);
          }
          _M0MPB3Map3setGsRPC14json4JsonE(row, "blockId", _tmp$3);
          let _tmp$4;
          if (kind === "agent") {
            if (conv_id_opt === undefined) {
              _tmp$4 = _M0DTPC14json4Json4Null__;
            } else {
              const _Some$2 = conv_id_opt;
              const _cid = _Some$2;
              _tmp$4 = new _M0DTPC14json4Json6String(_cid);
            }
          } else {
            _tmp$4 = _M0DTPC14json4Json4Null__;
          }
          _M0MPB3Map3setGsRPC14json4JsonE(row, "conversationId", _tmp$4);
          _M0MPC15array5Array4pushGlE(out, new _M0DTPC14json4Json6Object(row));
          break _L;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core34plan__page__output__precheck__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"authorized\":false,\"expired\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const ended = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "ended"), true);
  const loaded = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "loaded"), false);
  const kind = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "principalKind"), "");
  const has_proof = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasRunProof"), false);
  const suggest_only = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "agentSuggestOnly"), true);
  let _tmp;
  if (ended) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (!loaded) {
      _tmp$2 = true;
    } else {
      let _tmp$3;
      const _p = "agent";
      if (!(kind === _p)) {
        _tmp$3 = true;
      } else {
        _tmp$3 = !has_proof || suggest_only;
      }
      _tmp$2 = _tmp$3;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return "{\"authorized\":false,\"expired\":[]}";
  }
  const now_ms = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "nowMs"), 0n);
  const expired = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "outputConnections");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _conns = _Some;
    const _bind$3 = _conns.len;
    const _bind$4 = _conns.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$3) {
        const raw = _bind$4[_];
        _L: {
          const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw);
          let c;
          if (_bind$5 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$5;
            c = _Some$2;
          }
          const exp_at = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(c, "expiresAt"), 0n);
          if (BigInt.asIntN(64, exp_at) <= BigInt.asIntN(64, now_ms)) {
            _M0MPC15array5Array4pushGlE(expired, raw);
          }
          break _L;
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$3 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "authorized", _M0DTPC14json4Json4True__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "expired", new _M0DTPC14json4Json5Array(expired));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core36is__native__output__connection__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    root = _Some;
  }
  if (!_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasWriteSession"), false)) {
    return false;
  }
  if (!_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "connExists"), false)) {
    return false;
  }
  if (!_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "connAcknowledged"), false)) {
    return false;
  }
  if (_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "connStreams"), true)) {
    return false;
  }
  if (!_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "connCanCoWrite"), false)) {
    return false;
  }
  const _p = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "connPrincipalKind"), "");
  const _p$2 = "agent";
  if (!(_p === _p$2)) {
    return false;
  }
  const _p$3 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "connPrincipalId"), "");
  const _p$4 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "principalId"), "");
  if (!(_p$3 === _p$4)) {
    return false;
  }
  const _p$5 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "connRunId"), "");
  const _p$6 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "runId"), "");
  if (!(_p$5 === _p$6)) {
    return false;
  }
  const _p$7 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "connInstanceId"), "");
  const _p$8 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "instanceId"), "");
  if (!(_p$7 === _p$8)) {
    return false;
  }
  return _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "connExecutionKey"), "") === _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "executionKey"), "");
}
function _M0FP37xmatrix8hub__mbt13session__core26plan__cowriter__send__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"bufferNotice\":false,\"sendSocket\":false,\"clearInitialInput\":false,\"outboundRequest\":null}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "request");
  let req;
  if (_bind$2 === undefined) {
    return "{\"bufferNotice\":false,\"sendSocket\":false,\"clearInitialInput\":false,\"outboundRequest\":null}";
  } else {
    const _Some = _bind$2;
    req = _Some;
  }
  const req_type = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(req, "type"), "");
  const req_turn = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(req, "turn"), -1);
  const has_output = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasOutput"), false);
  const output_turn = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "outputTurn"), -2);
  const output_virtual = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "outputVirtual"), false);
  const notices_len = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "outputNoticesLen"), 0);
  let buffer_notice;
  if (has_output) {
    let _tmp;
    const _p = "turn";
    if (!(req_type === _p)) {
      _tmp = req_turn === output_turn && notices_len < 32;
    } else {
      _tmp = false;
    }
    buffer_notice = _tmp;
  } else {
    buffer_notice = false;
  }
  const send_socket = !(has_output && output_virtual);
  let clear_initial = false;
  const outbound = _M0FP37xmatrix8hub__mbt13session__core12j__copy__obj(req);
  if (send_socket && (req_type === "turn" && _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "acknowledged"), false))) {
    const _p = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "connectionId"), "");
    _M0MPB3Map3setGsRPC14json4JsonE(outbound, "outputSession", new _M0DTPC14json4Json6String(_p));
    if (_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasInitialInput"), false)) {
      const init_text = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "initialInput"), "");
      const req_text = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(req, "text"), "");
      _M0MPB3Map3setGsRPC14json4JsonE(outbound, "initial", _M0DTPC14json4Json4True__);
      const _p$2 = `${init_text}\n\n${req_text}`;
      _M0MPB3Map3setGsRPC14json4JsonE(outbound, "text", new _M0DTPC14json4Json6String(_p$2));
      clear_initial = true;
    }
  }
  const _bind$3 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "bufferNotice", buffer_notice ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "sendSocket", send_socket ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  const _p = clear_initial;
  _M0MPB3Map3setGsRPC14json4JsonE(res, "clearInitialInput", _p ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "outboundRequest", new _M0DTPC14json4Json6Object(outbound));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core41should__dispatch__cowriter__socket__reply(acknowledged, reply_type) {
  return acknowledged ? reply_type === "started" : true;
}
function _M0FP37xmatrix8hub__mbt13session__core26filter__page__people__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "states");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _items = _Some;
    const _bind$3 = _items.len;
    const _bind$4 = _items.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const raw = _bind$4[_];
        _L: {
          const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw);
          let entry;
          if (_bind$5 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$5;
            entry = _Some$2;
          }
          if (_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(entry, "isResting"), false)) {
            break _L;
          }
          const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(entry, "state");
          let state;
          if (_bind$6 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$6;
            state = _Some$2;
          }
          const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(state, "user");
          let user;
          if (_bind$7 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$7;
            user = _Some$2;
          }
          const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(user, "name");
          let name;
          if (_bind$8 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$8;
            name = _Some$2;
          }
          if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(user, "kind"), _M0FP37xmatrix8hub__mbt13session__core26filter__page__people__jsonN6constrS5425)) {
            break _L;
          }
          const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(state, "cursor");
          let head;
          if (_bind$9 === undefined) {
            head = _M0DTPC14json4Json4Null__;
          } else {
            const _Some$2 = _bind$9;
            const _cur = _Some$2;
            head = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(_cur, "head"), _M0DTPC14json4Json4Null__);
          }
          const _bind$10 = [];
          const row = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(row, "name", new _M0DTPC14json4Json6String(name));
          _M0MPB3Map3setGsRPC14json4JsonE(row, "cursorHead", head);
          _M0MPC15array5Array4pushGlE(out, new _M0DTPC14json4Json6Object(row));
          break _L;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core36plan__page__output__apply__pre__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"action\":\"dispatch\",\"shouldCancelWriter\":false,\"registerVirtual\":false}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const reply_type = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "replyType"), "");
  const native = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "native"), false);
  const output_virtual = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "outputVirtual"), false);
  if (reply_type === "cancel") {
    const _bind$2 = [];
    const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    const _p = "cancel";
    _M0MPB3Map3setGsRPC14json4JsonE(res, "action", new _M0DTPC14json4Json6String(_p));
    const _p$2 = native || output_virtual;
    _M0MPB3Map3setGsRPC14json4JsonE(res, "shouldCancelWriter", _p$2 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
    _M0MPB3Map3setGsRPC14json4JsonE(res, "registerVirtual", _M0DTPC14json4Json5False__);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
  }
  const first = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "first"), false);
  const has_session = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasWriteSession"), false);
  if (first) {
    const accepts_turn = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "writerAcceptsTurn"), false);
    const has_linked = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasLinkedOutput"), false);
    const linked_turn = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "linkedOutputTurn"), -1);
    const reply_turn = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "replyTurn"), -2);
    let _tmp;
    if (has_session) {
      let _tmp$2;
      if (!native) {
        _tmp$2 = true;
      } else {
        let _tmp$3;
        const _p = "answer";
        if (!(reply_type === _p)) {
          _tmp$3 = true;
        } else {
          _tmp$3 = !accepts_turn || has_linked && linked_turn === reply_turn;
        }
        _tmp$2 = _tmp$3;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      return "{\"action\":\"interrupt_immediate\",\"shouldCancelWriter\":false,\"registerVirtual\":false}";
    }
    const _bind$2 = [];
    const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    const _p = "register_and_dispatch";
    _M0MPB3Map3setGsRPC14json4JsonE(res, "action", new _M0DTPC14json4Json6String(_p));
    _M0MPB3Map3setGsRPC14json4JsonE(res, "shouldCancelWriter", _M0DTPC14json4Json5False__);
    const _p$2 = !has_session;
    _M0MPB3Map3setGsRPC14json4JsonE(res, "registerVirtual", _p$2 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
  }
  return "{\"action\":\"dispatch\",\"shouldCancelWriter\":false,\"registerVirtual\":false}";
}
function _M0FP37xmatrix8hub__mbt13session__core13js__trim__end(s) {
  let b = s.length;
  while (true) {
    let _tmp;
    if (b > 0) {
      const _p = b - 1 | 0;
      _tmp = _M0FP37xmatrix8hub__mbt13session__core13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
  return _M0FP37xmatrix8hub__mbt13session__core8sub__str(s, 0, b);
}
function _M0FP37xmatrix8hub__mbt13session__core6j__arr(val) {
  if (val.$tag === 5) {
    const _Array = val;
    const _a = _Array._0;
    return _a;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core6j__str(val) {
  if (val.$tag === 4) {
    const _String = val;
    const _s = _String._0;
    return _s;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core7j__bool(val) {
  switch (val.$tag) {
    case 1: {
      return _M0FP37xmatrix8hub__mbt13session__core7j__boolN6constrS5484;
    }
    case 2: {
      return _M0FP37xmatrix8hub__mbt13session__core7j__boolN6constrS5485;
    }
    default: {
      return -1;
    }
  }
}
function _M0FP37xmatrix8hub__mbt13session__core12j__safe__i64(val) {
  if (val.$tag === 3) {
    const _Number = val;
    const _n = _Number._0;
    return _M0MPC16double6Double5floor(_n) === _n && (_n >= -9007199254740991 && _n <= 9007199254740991) ? $i64_trunc_f64(_n) : undefined;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core6j__int(val) {
  if (val.$tag === 3) {
    const _Number = val;
    const _n = _Number._0;
    return _M0MPC16double6Double7to__int(_n);
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core17j__get__safe__i64(m, key) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _M0FP37xmatrix8hub__mbt13session__core12j__safe__i64(_v);
  }
}
function _M0FP37xmatrix8hub__mbt13session__core13j__int__array(items) {
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = items.len;
  const _bind$2 = items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix8hub__mbt13session__core11j__int__val(item));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPC14json4Json5Array(out);
}
function _M0FP37xmatrix8hub__mbt13session__core22json__stringify__equal(a, b) {
  return _M0MPC14json4Json17stringify_2einner(a, false, 0, undefined) === _M0MPC14json4Json17stringify_2einner(b, false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core20sorted__string__keys(m) {
  const keys = new _M0TPB5ArrayGsE([], 0);
  const _it = _M0MPB3Map5iter2GllE(m);
  while (true) {
    const _bind = _M0MPB5Iter24nextGllE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _k = _x._0;
      _M0MPC15array5Array4pushGlE(keys, _k);
      continue;
    }
  }
  _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(keys, (a, b) => _M0IPC16string6StringPB7Compare7compare(a, b));
  return keys;
}
function _M0FP37xmatrix8hub__mbt13session__core19sorted__attrs__json(m) {
  if (m.size === 0) {
    return _M0DTPC14json4Json4Null__;
  }
  const keys = _M0FP37xmatrix8hub__mbt13session__core20sorted__string__keys(m);
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _bind$2 = keys.len;
  const _bind$3 = keys.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const k = _bind$3[_];
      const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(m, k);
      if (_bind$4 === undefined) {
      } else {
        const _Some = _bind$4;
        const _v = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(out, k, _v);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(client, clock) {
  return `${_M0MPC15int645Int6418to__string_2einner(client, 10)}:${_M0MPC15int645Int6418to__string_2einner(clock, 10)}`;
}
function _M0FP37xmatrix8hub__mbt13session__core25parse__string__array__opt(val) {
  const out = new _M0TPB5ArrayGsE([], 0);
  if (val === undefined) {
  } else {
    const _Some = val;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _items = _Array._0;
      const _bind = _items.len;
      const _bind$2 = _items.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const item = _bind$2[_];
          if (item.$tag === 4) {
            const _String = item;
            const _s = _String._0;
            _M0MPC15array5Array4pushGlE(out, _s);
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt13session__core23parse__string__set__opt(val) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  if (val === undefined) {
  } else {
    const _Some = val;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _items = _Array._0;
      const _bind$2 = _items.len;
      const _bind$3 = _items.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$2) {
          const item = _bind$3[_];
          if (item.$tag === 4) {
            const _String = item;
            const _s = _String._0;
            _M0MPB3Map3setGsbE(out, _s, true);
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt13session__core46intersect__deleted__slice__with__explicit__ids(client, clock, length, explicit_deleted_ranges) {
  const item_end = BigInt.asUintN(64, BigInt.asUintN(64, clock + length) - 1n);
  const overlaps = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core12ClockOverlapE([], 0);
  const _bind = explicit_deleted_ranges.len;
  const _bind$2 = explicit_deleted_ranges.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const r = _bind$2[_];
      _L: {
        if (BigInt.asUintN(64, r.client) !== BigInt.asUintN(64, client)) {
          break _L;
        }
        const _p = r.clock;
        const ov_start = BigInt.asIntN(64, clock) > BigInt.asIntN(64, _p) ? clock : _p;
        const _p$2 = BigInt.asUintN(64, BigInt.asUintN(64, r.clock + r.len) - 1n);
        const ov_end = BigInt.asIntN(64, item_end) < BigInt.asIntN(64, _p$2) ? item_end : _p$2;
        if (BigInt.asIntN(64, ov_start) <= BigInt.asIntN(64, ov_end)) {
          _M0MPC15array5Array4pushGlE(overlaps, new _M0TP37xmatrix8hub__mbt13session__core12ClockOverlap(ov_start, BigInt.asUintN(64, BigInt.asUintN(64, ov_end - ov_start) + 1n)));
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(overlaps, (a, b) => $compare_int64(a.clock, b.clock));
  return overlaps;
}
function _M0FP37xmatrix8hub__mbt13session__core31item__matches__identity__ranges(client, clock, length, ranges) {
  const item_end = BigInt.asUintN(64, BigInt.asUintN(64, clock + length) - 1n);
  const _bind = ranges.len;
  const _bind$2 = ranges.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const r = _bind$2[_];
      if (BigInt.asUintN(64, client) === BigInt.asUintN(64, r.client) && (BigInt.asIntN(64, clock) <= BigInt.asIntN(64, r.max_clock) && BigInt.asIntN(64, item_end) >= BigInt.asIntN(64, r.min_clock))) {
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
function _M0FP37xmatrix8hub__mbt13session__core37is__mark__created__in__current__frame(mark_id, before_sv) {
  if (mark_id === undefined) {
    return false;
  } else {
    const _Some = mark_id;
    const _m = _Some;
    if (before_sv === undefined) {
      return false;
    } else {
      const _Some$2 = before_sv;
      const _sv = _Some$2;
      const prev = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGllE(_sv, _m.client), 0n);
      return BigInt.asIntN(64, _m.clock) >= BigInt.asIntN(64, prev);
    }
  }
}
function _M0FP37xmatrix8hub__mbt13session__core47was__mark__deleted__by__non__revoked__frame__tx(mark_id, frame_deleted_ids, explicit_deleted_ranges) {
  if (frame_deleted_ids.len === 0 || explicit_deleted_ranges.len === 0) {
    return false;
  }
  if (mark_id === undefined) {
    return false;
  } else {
    const _Some = mark_id;
    const _m = _Some;
    return _M0FP37xmatrix8hub__mbt13session__core46intersect__deleted__slice__with__explicit__ids(_m.client, _m.clock, 1n, frame_deleted_ids).len > 0 && _M0FP37xmatrix8hub__mbt13session__core46intersect__deleted__slice__with__explicit__ids(_m.client, _m.clock, 1n, explicit_deleted_ranges).len === 0;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core29lookup__saved__deleted__slice(ranges, client, clock, length) {
  const _bind = ranges.len;
  const _bind$2 = ranges.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const r = _bind$2[_];
      _L: {
        if (BigInt.asUintN(64, r.client) !== BigInt.asUintN(64, client)) {
          break _L;
        }
        if (BigInt.asIntN(64, clock) >= BigInt.asIntN(64, r.start_clock) && BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asUintN(64, clock + length) - 1n)) <= BigInt.asIntN(64, r.end_clock)) {
          const start_idx = Number(BigInt.asIntN(32, BigInt.asUintN(64, clock - r.start_clock))) | 0;
          const end_idx = start_idx + (Number(BigInt.asIntN(32, length)) | 0) | 0;
          return new _M0TP37xmatrix8hub__mbt13session__core17SavedTextSliceHit(_M0FP37xmatrix8hub__mbt13session__core8sub__str(r.str, start_idx, end_idx), r.attrs, r.attr_mark_ids);
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core36lookup__anchor__deleted__text__slice(slices, client, clock, length) {
  const _bind = slices.len;
  const _bind$2 = slices.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const sl = _bind$2[_];
      _L: {
        if (BigInt.asUintN(64, sl.client) !== BigInt.asUintN(64, client)) {
          break _L;
        }
        if (BigInt.asIntN(64, clock) >= BigInt.asIntN(64, sl.clock) && BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asUintN(64, clock + length) - 1n)) <= BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asUintN(64, sl.clock + sl.len) - 1n))) {
          const start_idx = Number(BigInt.asIntN(32, BigInt.asUintN(64, clock - sl.clock))) | 0;
          const end_idx = start_idx + (Number(BigInt.asIntN(32, length)) | 0) | 0;
          return new _M0TP37xmatrix8hub__mbt13session__core17SavedTextSliceHit(_M0FP37xmatrix8hub__mbt13session__core8sub__str(sl.str, start_idx, end_idx), sl.attrs, undefined);
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core26merge__restore__attributes(saved_attrs, live_active_attrs) {
  let out;
  if (saved_attrs === undefined) {
    const _bind = [];
    out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  } else {
    const _Some = saved_attrs;
    const _m = _Some;
    out = _M0FP37xmatrix8hub__mbt13session__core12j__copy__obj(_m);
  }
  const _it = _M0MPB3Map5iter2GllE(live_active_attrs);
  while (true) {
    const _bind = _M0MPB5Iter24nextGllE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _k = _x._0;
      let in_saved;
      if (saved_attrs === undefined) {
        in_saved = false;
      } else {
        const _Some$2 = saved_attrs;
        const _m = _Some$2;
        in_saved = _M0MPB3Map8containsGsRPC14json4JsonE(_m, _k);
      }
      if (!in_saved) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _M0DTPC14json4Json4Null__);
      }
      continue;
    }
  }
  return out.size > 0 ? out : undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core21mark__tuple__opt__key(id) {
  if (id === undefined) {
    return undefined;
  } else {
    const _Some = id;
    const _m = _Some;
    return _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(_m.client, _m.clock);
  }
}
function _M0FP37xmatrix8hub__mbt13session__core22integrate__yata__entryGRP37xmatrix8hub__mbt13session__core13YataCharEntryE(merged, item, item_client, item_origin_key, item_right_origin_key, get_key, get_client, get_origin_key, get_right_origin_key) {
  const len = merged.len;
  let prev_idx = -1;
  if (item_origin_key === undefined) {
  } else {
    const _Some = item_origin_key;
    const _ok = _Some;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        if (i < 0 || i >= merged.len) {
          $panic();
        }
        if (_M0IPC16option6OptionPB2Eq5equalGsE(get_key(merged.buf[i]), _ok)) {
          prev_idx = i;
          break;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  let found_right = -1;
  if (item_right_origin_key === undefined) {
  } else {
    const _Some = item_right_origin_key;
    const _rk = _Some;
    let _tmp = prev_idx + 1 | 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        if (i < 0 || i >= merged.len) {
          $panic();
        }
        if (_M0IPC16option6OptionPB2Eq5equalGsE(get_key(merged.buf[i]), _rk)) {
          found_right = i;
          break;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const bound_right = found_right === -1 ? len : found_right;
  let insert_at = prev_idx + 1 | 0;
  const _bind = [];
  const items_before_origin = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const conflicting_items = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  let _tmp = prev_idx + 1 | 0;
  while (true) {
    const scan = _tmp;
    if (scan < bound_right) {
      if (scan < 0 || scan >= merged.len) {
        $panic();
      }
      const o = merged.buf[scan];
      const _bind$3 = get_key(o);
      if (_bind$3 === undefined) {
      } else {
        const _Some = _bind$3;
        const _o_key = _Some;
        _M0MPB3Map3setGsbE(items_before_origin, _o_key, true);
        _M0MPB3Map3setGsbE(conflicting_items, _o_key, true);
      }
      const o_origin = get_origin_key(o);
      const o_client = get_client(o);
      if (_M0IPC16option6OptionPB2Eq5equalGsE(o_origin, item_origin_key)) {
        if (o_client === undefined) {
          if (_M0IPC16option6OptionPB2Eq5equalGsE(get_right_origin_key(o), item_right_origin_key)) {
            break;
          }
        } else {
          const _Some = o_client;
          const _oc = _Some;
          if (BigInt.asIntN(64, _oc) < BigInt.asIntN(64, item_client)) {
            insert_at = scan + 1 | 0;
            _M0MPB3Map5clearGsbE(conflicting_items);
          } else {
            if (_M0IPC16option6OptionPB2Eq5equalGsE(get_right_origin_key(o), item_right_origin_key)) {
              break;
            }
          }
        }
      } else {
        if (o_origin === undefined) {
          break;
        } else {
          const _Some = o_origin;
          const _oo = _Some;
          if (_M0MPB3Map8containsGsbE(items_before_origin, _oo)) {
            if (!_M0MPB3Map8containsGsbE(conflicting_items, _oo)) {
              insert_at = scan + 1 | 0;
              _M0MPB3Map5clearGsbE(conflicting_items);
            }
          } else {
            break;
          }
        }
      }
      _tmp = scan + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array6insertGRP37xmatrix8hub__mbt13session__core13YataCharEntryE(merged, insert_at, item);
}
function _M0FP37xmatrix8hub__mbt13session__core33integrate__pending__yata__entriesGRP37xmatrix8hub__mbt13session__core13YataCharEntryE(merged, pending_input, existing_keys, get_key, get_client, get_clock, get_origin_key, get_right_origin_key) {
  const pending = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core13YataCharEntryE([], 0);
  const _bind = pending_input.len;
  const _bind$2 = pending_input.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const p = _bind$2[_];
      _M0MPC15array5Array4pushGlE(pending, p);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(pending, (a, b) => {
    const ca = _M0MPC16option6Option10unwrap__orGlE(get_client(a), 0n);
    const cb = _M0MPC16option6Option10unwrap__orGlE(get_client(b), 0n);
    const c_cmp = $compare_int64(ca, cb);
    return c_cmp !== 0 ? c_cmp : $compare_int64(get_clock(a), get_clock(b));
  });
  const _bind$3 = [];
  const pending_keys = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const _bind$4 = pending.len;
  const _bind$5 = pending.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const p = _bind$5[_];
      const _bind$6 = get_key(p);
      if (_bind$6 === undefined) {
      } else {
        const _Some = _bind$6;
        const _k = _Some;
        _M0MPB3Map3setGsbE(pending_keys, _k, true);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  while (true) {
    if (pending.len > 0) {
      let idx = -1;
      let _tmp$3 = 0;
      while (true) {
        const i = _tmp$3;
        if (i < pending.len) {
          if (i < 0 || i >= pending.len) {
            $panic();
          }
          const p = pending.buf[i];
          const _bind$6 = get_origin_key(p);
          let orig_ok;
          if (_bind$6 === undefined) {
            orig_ok = true;
          } else {
            const _Some = _bind$6;
            const _k = _Some;
            orig_ok = !_M0MPB3Map8containsGsbE(pending_keys, _k);
          }
          const _bind$7 = get_right_origin_key(p);
          let rorig_ok;
          if (_bind$7 === undefined) {
            rorig_ok = true;
          } else {
            const _Some = _bind$7;
            const _k = _Some;
            rorig_ok = !_M0MPB3Map8containsGsbE(pending_keys, _k);
          }
          if (orig_ok && rorig_ok) {
            idx = i;
            break;
          }
          _tmp$3 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (idx === -1) {
        idx = 0;
      }
      const entry = _M0MPC15array5Array6removeGRP37xmatrix8hub__mbt13session__core13YataCharEntryE(pending, idx);
      const key = get_key(entry);
      if (key === undefined) {
      } else {
        const _Some = key;
        const _k = _Some;
        _M0MPB3Map6removeGsbE(pending_keys, _k);
        if (_M0MPB3Map8containsGsbE(existing_keys, _k)) {
          continue;
        }
      }
      const _bind$6 = get_client(entry);
      let client;
      if (_bind$6 === undefined) {
        continue;
      } else {
        const _Some = _bind$6;
        client = _Some;
      }
      _M0FP37xmatrix8hub__mbt13session__core22integrate__yata__entryGRP37xmatrix8hub__mbt13session__core13YataCharEntryE(merged, entry, client, get_origin_key(entry), get_right_origin_key(entry), get_key, get_client, get_origin_key, get_right_origin_key);
      if (key === undefined) {
      } else {
        const _Some = key;
        const _k = _Some;
        _M0MPB3Map3setGsbE(existing_keys, _k, true);
      }
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt13session__core13xml__node__id(node) {
  switch (node.$tag) {
    case 0: {
      const _Del = node;
      const _id = _Del._0;
      return _id;
    }
    case 1: {
      const _Text = node;
      return _Text._0;
    }
    default: {
      const _El = node;
      return _El._0;
    }
  }
}
function _M0FP37xmatrix8hub__mbt13session__core17xml__node__origin(node) {
  switch (node.$tag) {
    case 0: {
      const _Del = node;
      return _Del._2;
    }
    case 1: {
      const _Text = node;
      return _Text._2;
    }
    default: {
      const _El = node;
      return _El._2;
    }
  }
}
function _M0FP37xmatrix8hub__mbt13session__core24xml__node__right__origin(node) {
  switch (node.$tag) {
    case 0: {
      const _Del = node;
      return _Del._4;
    }
    case 1: {
      const _Text = node;
      return _Text._4;
    }
    default: {
      const _El = node;
      return _El._4;
    }
  }
}
function _M0FP37xmatrix8hub__mbt13session__core33xml__node__has__explicit__origins(node) {
  switch (node.$tag) {
    case 0: {
      const _Del = node;
      const _has_origin = _Del._1;
      const _has_right_origin = _Del._3;
      return _has_origin || _has_right_origin;
    }
    case 1: {
      const _Text = node;
      const _has_origin$2 = _Text._1;
      const _has_right_origin$2 = _Text._3;
      return _has_origin$2 || _has_right_origin$2;
    }
    default: {
      const _El = node;
      const _has_origin$3 = _El._1;
      const _has_right_origin$3 = _El._3;
      return _has_origin$3 || _has_right_origin$3;
    }
  }
}
function _M0FP37xmatrix8hub__mbt13session__core24xml__node__with__origins(node, has_origin, origin, has_right_origin, right_origin) {
  switch (node.$tag) {
    case 0: {
      const _Del = node;
      const _id = _Del._0;
      return new _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode3Del(_id, has_origin, origin, has_right_origin, right_origin);
    }
    case 1: {
      const _Text = node;
      const _id$2 = _Text._0;
      const _runs = _Text._5;
      return new _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode4Text(_id$2, has_origin, origin, has_right_origin, right_origin, _runs);
    }
    default: {
      const _El = node;
      const _id$3 = _El._0;
      const _name = _El._5;
      const _attrs = _El._6;
      const _attr_mark_ids = _El._7;
      const _attr_history = _El._8;
      const _children = _El._9;
      return new _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode2El(_id$3, has_origin, origin, has_right_origin, right_origin, _name, _attrs, _attr_mark_ids, _attr_history, _children);
    }
  }
}
function _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN16deleted__by__tx1S5949(_env, client, clock) {
  const explicit_deleted_ranges = _env._1;
  const frame_deleted_ids = _env._0;
  return _M0FP37xmatrix8hub__mbt13session__core47was__mark__deleted__by__non__revoked__frame__tx(new _M0TP37xmatrix8hub__mbt13session__core11MarkIdTuple(client, clock), frame_deleted_ids, explicit_deleted_ranges);
}
function _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN14to__attr__nodeS5950(_env, e, mark_del) {
  return new _M0TP37xmatrix8hub__mbt13session__core12YataAttrNode(_M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(e.client, e.clock), e.client, e.clock, e.deleted || mark_del && _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN16deleted__by__tx1S5949(_env, e.client, e.clock), e.value, _M0FP37xmatrix8hub__mbt13session__core21mark__tuple__opt__key(e.origin), _M0FP37xmatrix8hub__mbt13session__core21mark__tuple__opt__key(e.right_origin));
}
function _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN10child__keyS5951(n) {
  return _M0FP37xmatrix8hub__mbt13session__core21mark__tuple__opt__key(_M0FP37xmatrix8hub__mbt13session__core13xml__node__id(n));
}
function _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN12expand__runsS5952(_env, runs, mark_tx1_deleted) {
  const before_sv = _env._2;
  const _env$2 = _env._1;
  const recorded = _env._0;
  const chars = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core13YataCharEntryE([], 0);
  const _bind = runs.len;
  const _bind$2 = runs.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const run = _bind$2[_];
      _L: {
        if (!run.has_id) {
          break _L;
        }
        const run_origin_key = _M0FP37xmatrix8hub__mbt13session__core21mark__tuple__opt__key(run.origin);
        const run_right_origin_key = _M0FP37xmatrix8hub__mbt13session__core21mark__tuple__opt__key(run.right_origin);
        if (run.str.length === 0) {
          const _bind$3 = run.format_op;
          if (_bind$3 === undefined) {
          } else {
            const _Some = _bind$3;
            const _fmt_op = _Some;
            const _tmp$2 = _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(run.client, run.clock);
            const _tmp$3 = run.client;
            const _tmp$4 = run.clock;
            const _tmp$5 = mark_tx1_deleted && _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN16deleted__by__tx1S5949(_env$2, run.client, run.clock);
            const _bind$4 = [];
            const _tmp$6 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
            const _bind$5 = [];
            _M0MPC15array5Array4pushGlE(chars, new _M0TP37xmatrix8hub__mbt13session__core13YataCharEntry(_tmp$2, _tmp$3, _tmp$4, "", _tmp$5, _fmt_op, _tmp$6, _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core11MarkIdTupleEE(_bind$5, 0, 0), undefined), _M0FP37xmatrix8hub__mbt13session__core37is__mark__created__in__current__frame(new _M0TP37xmatrix8hub__mbt13session__core11MarkIdTuple(run.client, run.clock), before_sv), run.has_origins, run_origin_key, run_right_origin_key));
            break _L;
          }
          if (run.has_tombstone_len && BigInt.asIntN(64, run.tombstone_len) > BigInt.asIntN(64, 0n)) {
            const tlen = Number(BigInt.asIntN(32, run.tombstone_len)) | 0;
            let _tmp$2 = 0;
            while (true) {
              const i = _tmp$2;
              if (i < tlen) {
                const ch_clock = BigInt.asUintN(64, run.clock + BigInt.asUintN(64, BigInt(i)));
                const _tmp$3 = _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(run.client, ch_clock);
                const _tmp$4 = run.client;
                const _bind$4 = [];
                const _tmp$5 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
                const _bind$5 = [];
                _M0MPC15array5Array4pushGlE(chars, new _M0TP37xmatrix8hub__mbt13session__core13YataCharEntry(_tmp$3, _tmp$4, ch_clock, "", true, undefined, _tmp$5, _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core11MarkIdTupleEE(_bind$5, 0, 0), undefined), _M0FP37xmatrix8hub__mbt13session__core37is__mark__created__in__current__frame(new _M0TP37xmatrix8hub__mbt13session__core11MarkIdTuple(run.client, ch_clock), before_sv), run.has_origins, i === 0 ? run_origin_key : _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(run.client, BigInt.asUintN(64, ch_clock - 1n)), run_right_origin_key));
                _tmp$2 = i + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            break _L;
          }
        }
        const slen = run.str.length;
        let _tmp$2 = 0;
        while (true) {
          const i = _tmp$2;
          if (i < slen) {
            const ch_clock = BigInt.asUintN(64, run.clock + BigInt.asUintN(64, BigInt(i)));
            const is_del = mark_tx1_deleted && _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN16deleted__by__tx1S5949(_env$2, run.client, ch_clock);
            const _bind$3 = run.attrs;
            let next_attrs;
            if (_bind$3 === undefined) {
              const _bind$4 = [];
              next_attrs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
            } else {
              const _Some = _bind$3;
              const _m = _Some;
              next_attrs = _M0FP37xmatrix8hub__mbt13session__core12j__copy__obj(_m);
            }
            const _bind$4 = [];
            const next_marks = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core11MarkIdTupleEE(_bind$4, 0, 0), undefined);
            const _bind$5 = run.attr_mark_ids;
            if (_bind$5 === undefined) {
            } else {
              const _Some = _bind$5;
              const _mm = _Some;
              const _it = _M0MPB3Map5iter2GllE(_mm);
              while (true) {
                const _bind$6 = _M0MPB5Iter24nextGllE(_it);
                if (_bind$6 === undefined) {
                  break;
                } else {
                  const _Some$2 = _bind$6;
                  const _x = _Some$2;
                  const _mk = _x._0;
                  const _mv = _x._1;
                  _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(next_marks, _mk, _mv);
                  continue;
                }
              }
            }
            if (mark_tx1_deleted) {
              if (recorded === undefined) {
                if (!is_del) {
                  const to_remove = new _M0TPB5ArrayGsE([], 0);
                  const _it = _M0MPB3Map5iter2GllE(next_marks);
                  while (true) {
                    const _bind$6 = _M0MPB5Iter24nextGllE(_it);
                    if (_bind$6 === undefined) {
                      break;
                    } else {
                      const _Some = _bind$6;
                      const _x = _Some;
                      const _mk = _x._0;
                      const _mv = _x._1;
                      if (_M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN16deleted__by__tx1S5949(_env$2, _mv.client, _mv.clock)) {
                        _M0MPC15array5Array4pushGlE(to_remove, _mk);
                      }
                      continue;
                    }
                  }
                  const _bind$6 = to_remove.len;
                  const _bind$7 = to_remove.buf;
                  let _tmp$3 = 0;
                  while (true) {
                    const _$2 = _tmp$3;
                    if (_$2 < _bind$6) {
                      const rk = _bind$7[_$2];
                      _M0MPB3Map6removeGsRPC14json4JsonE(next_attrs, rk);
                      _M0MPB3Map6removeGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(next_marks, rk);
                      _tmp$3 = _$2 + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                }
              }
            }
            _M0MPC15array5Array4pushGlE(chars, new _M0TP37xmatrix8hub__mbt13session__core13YataCharEntry(_M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(run.client, ch_clock), run.client, ch_clock, _M0FP37xmatrix8hub__mbt13session__core8sub__str(run.str, i, i + 1 | 0), is_del, undefined, next_attrs, next_marks, _M0FP37xmatrix8hub__mbt13session__core37is__mark__created__in__current__frame(new _M0TP37xmatrix8hub__mbt13session__core11MarkIdTuple(run.client, ch_clock), before_sv), run.has_origins, i === 0 ? run_origin_key : _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(run.client, BigInt.asUintN(64, ch_clock - 1n)), run_right_origin_key));
            _tmp$2 = i + 1 | 0;
            continue;
          } else {
            break;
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
  return chars;
}
function _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__node(saved, recorded, before_sv, frame_deleted_ids, explicit_deleted_ranges) {
  const _env = { _0: frame_deleted_ids, _1: explicit_deleted_ranges };
  _L: {
    let saved_children;
    let saved_attr_marks;
    let saved_name;
    let saved_id;
    let saved_attrs;
    let saved_attr_hist;
    _L$2: {
      let saved_runs;
      let saved_id$2;
      _L$3: {
        switch (saved.$tag) {
          case 1: {
            const _Text = saved;
            const _saved_id = _Text._0;
            const _saved_runs = _Text._5;
            if (recorded === undefined) {
              saved_runs = _saved_runs;
              saved_id$2 = _saved_id;
              break _L$3;
            } else {
              const _Some = recorded;
              const _x = _Some;
              if (_x.$tag === 1) {
                saved_runs = _saved_runs;
                saved_id$2 = _saved_id;
                break _L$3;
              } else {
                break _L;
              }
            }
          }
          case 2: {
            const _El = saved;
            const _saved_id$2 = _El._0;
            const _saved_name = _El._5;
            const _saved_attrs = _El._6;
            const _saved_attr_marks = _El._7;
            const _saved_attr_hist = _El._8;
            const _saved_children = _El._9;
            if (recorded === undefined) {
              saved_children = _saved_children;
              saved_attr_marks = _saved_attr_marks;
              saved_name = _saved_name;
              saved_id = _saved_id$2;
              saved_attrs = _saved_attrs;
              saved_attr_hist = _saved_attr_hist;
              break _L$2;
            } else {
              const _Some = recorded;
              const _x = _Some;
              if (_x.$tag === 2) {
                saved_children = _saved_children;
                saved_attr_marks = _saved_attr_marks;
                saved_name = _saved_name;
                saved_id = _saved_id$2;
                saved_attrs = _saved_attrs;
                saved_attr_hist = _saved_attr_hist;
                break _L$2;
              } else {
                break _L;
              }
            }
          }
          default: {
            break _L;
          }
        }
      }
      let rec_runs_opt;
      _L$4: {
        _L$5: {
          if (recorded === undefined) {
            break _L$5;
          } else {
            const _Some = recorded;
            const _x = _Some;
            if (_x.$tag === 1) {
              const _Text = _x;
              const _runs = _Text._5;
              rec_runs_opt = _runs;
            } else {
              break _L$5;
            }
          }
          break _L$4;
        }
        rec_runs_opt = undefined;
      }
      if (rec_runs_opt === undefined) {
      } else {
        const _Some = rec_runs_opt;
        const _rec_runs = _Some;
        const _bind = _rec_runs.len;
        const _bind$2 = _rec_runs.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind) {
            const r = _bind$2[_];
            if (!r.has_id) {
              let _tmp$2;
              if (recorded === undefined) {
                _tmp$2 = $panic();
              } else {
                const _p = recorded;
                _tmp$2 = _p;
              }
              return _tmp$2;
            }
            _tmp = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      const _env$2 = { _0: recorded, _1: _env, _2: before_sv };
      let all_saved_origins = true;
      const _bind = saved_runs.len;
      const _bind$2 = saved_runs.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const r = _bind$2[_];
          if (!r.has_origins) {
            all_saved_origins = false;
            break;
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let all_rec_origins = true;
      if (rec_runs_opt === undefined) {
      } else {
        const _Some = rec_runs_opt;
        const _rr = _Some;
        const _bind$3 = _rr.len;
        const _bind$4 = _rr.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$3) {
            const r = _bind$4[_];
            if (!r.has_origins) {
              all_rec_origins = false;
              break;
            }
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      const use_format_stream = all_saved_origins && all_rec_origins;
      const merged_chars = _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN12expand__runsS5952(_env$2, saved_runs, true);
      if (rec_runs_opt === undefined) {
      } else {
        const _Some = rec_runs_opt;
        const _rec_runs = _Some;
        const recorded_chars = _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN12expand__runsS5952(_env$2, _rec_runs, false);
        if (!use_format_stream) {
          const _bind$3 = [];
          const rec_pre_map = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core13YataCharEntryE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core13YataCharEntryEE(_bind$3, 0, 0), undefined);
          const _bind$4 = recorded_chars.len;
          const _bind$5 = recorded_chars.buf;
          let _tmp$2 = 0;
          while (true) {
            const _ = _tmp$2;
            if (_ < _bind$4) {
              const rc = _bind$5[_];
              if (!rc.is_new && !rc.deleted) {
                _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core13YataCharEntryE(rec_pre_map, rc.key, rc);
              }
              _tmp$2 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const _bind$6 = merged_chars.len;
          const _bind$7 = merged_chars.buf;
          let _tmp$3 = 0;
          while (true) {
            const _ = _tmp$3;
            if (_ < _bind$6) {
              const mc = _bind$7[_];
              _L$5: {
                if (mc.deleted) {
                  break _L$5;
                }
                const _bind$8 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt13session__core13YataCharEntryE(rec_pre_map, mc.key);
                if (_bind$8 === undefined) {
                } else {
                  const _Some$2 = _bind$8;
                  const _rec = _Some$2;
                  const drop_keys = new _M0TPB5ArrayGsE([], 0);
                  const _it = _M0MPB3Map5iter2GllE(mc.attr_mark_ids);
                  while (true) {
                    const _bind$9 = _M0MPB5Iter24nextGllE(_it);
                    if (_bind$9 === undefined) {
                      break;
                    } else {
                      const _Some$3 = _bind$9;
                      const _x = _Some$3;
                      const _k = _x._0;
                      const _mid = _x._1;
                      if (!_M0MPB3Map8containsGsRPC14json4JsonE(_rec.attrs, _k) && _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN16deleted__by__tx1S5949(_env, _mid.client, _mid.clock)) {
                        _M0MPC15array5Array4pushGlE(drop_keys, _k);
                      }
                      continue;
                    }
                  }
                  const _bind$9 = drop_keys.len;
                  const _bind$10 = drop_keys.buf;
                  let _tmp$4 = 0;
                  while (true) {
                    const _$2 = _tmp$4;
                    if (_$2 < _bind$9) {
                      const dk = _bind$10[_$2];
                      _M0MPB3Map6removeGsRPC14json4JsonE(mc.attrs, dk);
                      _M0MPB3Map6removeGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(mc.attr_mark_ids, dk);
                      _tmp$4 = _$2 + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  const _it$2 = _M0MPB3Map5iter2GllE(_rec.attrs);
                  while (true) {
                    const _bind$11 = _M0MPB5Iter24nextGllE(_it$2);
                    if (_bind$11 === undefined) {
                      break;
                    } else {
                      const _Some$3 = _bind$11;
                      const _x = _Some$3;
                      const _k = _x._0;
                      const _v = _x._1;
                      const rec_mark = _M0MPB3Map3getGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(_rec.attr_mark_ids, _k);
                      if (_M0FP37xmatrix8hub__mbt13session__core37is__mark__created__in__current__frame(rec_mark, before_sv)) {
                        _M0MPB3Map3setGsRPC14json4JsonE(mc.attrs, _k, _v);
                        if (rec_mark === undefined) {
                        } else {
                          const _Some$4 = rec_mark;
                          const _rm = _Some$4;
                          _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(mc.attr_mark_ids, _k, _rm);
                        }
                      }
                      continue;
                    }
                  }
                }
                break _L$5;
              }
              _tmp$3 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const _bind$3 = [];
        const existing_keys = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
        const _bind$4 = merged_chars.len;
        const _bind$5 = merged_chars.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$4) {
            const m = _bind$5[_];
            _M0MPB3Map3setGsbE(existing_keys, m.key, true);
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const new_with_origins = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core13YataCharEntryE([], 0);
        let _tmp$3 = 0;
        while (true) {
          const i = _tmp$3;
          if (i < recorded_chars.len) {
            _L$5: {
              if (i < 0 || i >= recorded_chars.len) {
                $panic();
              }
              const rc = recorded_chars.buf[i];
              if (!rc.is_new || _M0MPB3Map8containsGsbE(existing_keys, rc.key)) {
                break _L$5;
              }
              if (rc.has_explicit_origins) {
                _M0MPC15array5Array4pushGlE(new_with_origins, rc);
              } else {
                let prev_key;
                if (i > 0) {
                  const _bind$6 = i - 1 | 0;
                  if (_bind$6 < 0 || _bind$6 >= recorded_chars.len) {
                    $panic();
                  }
                  prev_key = recorded_chars.buf[_bind$6].key;
                } else {
                  prev_key = undefined;
                }
                let next_key = undefined;
                let _tmp$4 = i + 1 | 0;
                while (true) {
                  const f = _tmp$4;
                  if (f < recorded_chars.len) {
                    if (f < 0 || f >= recorded_chars.len) {
                      $panic();
                    }
                    if (!recorded_chars.buf[f].is_new) {
                      if (f < 0 || f >= recorded_chars.len) {
                        $panic();
                      }
                      next_key = recorded_chars.buf[f].key;
                      break;
                    }
                    _tmp$4 = f + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                _M0MPC15array5Array4pushGlE(new_with_origins, new _M0TP37xmatrix8hub__mbt13session__core13YataCharEntry(rc.key, rc.client, rc.clock, rc.ch, rc.deleted, rc.fmt, rc.attrs, rc.attr_mark_ids, rc.is_new, rc.has_explicit_origins, prev_key, next_key));
              }
              break _L$5;
            }
            _tmp$3 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0FP37xmatrix8hub__mbt13session__core33integrate__pending__yata__entriesGRP37xmatrix8hub__mbt13session__core13YataCharEntryE(merged_chars, new_with_origins, existing_keys, (c) => c.key, (c) => c.client, (c) => c.clock, (c) => c.origin_key, (c) => c.right_origin_key);
      }
      const merged_runs = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17SerializedTextRunE([], 0);
      const merged_run_attr_keys = new _M0TPB5ArrayGsE([], 0);
      const _bind$3 = [];
      const active_attrs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
      const _bind$4 = merged_chars.len;
      const _bind$5 = merged_chars.buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$4) {
          const mc = _bind$5[_];
          _L$5: {
            if (mc.deleted) {
              break _L$5;
            }
            if (use_format_stream) {
              const _bind$6 = mc.fmt;
              if (_bind$6 === undefined) {
              } else {
                const _Some = _bind$6;
                const _x = _Some;
                const _fk = _x._0;
                const _fv = _x._1;
                if (_fv.$tag === 0) {
                  _M0MPB3Map6removeGsRPC14json4JsonE(active_attrs, _fk);
                } else {
                  _M0MPB3Map3setGsRPC14json4JsonE(active_attrs, _fk, _fv);
                }
                break _L$5;
              }
            }
            if (mc.ch.length === 0) {
              break _L$5;
            }
            const raw_attrs = use_format_stream ? active_attrs : mc.attrs;
            const sorted_j = _M0FP37xmatrix8hub__mbt13session__core19sorted__attrs__json(raw_attrs);
            const attrs_sig = _M0MPC14json4Json17stringify_2einner(sorted_j, false, 0, undefined);
            let attrs_map;
            if (sorted_j.$tag === 6) {
              const _Object = sorted_j;
              const _m = _Object._0;
              attrs_map = _m;
            } else {
              attrs_map = undefined;
            }
            const rlen = merged_runs.len;
            let _tmp$3;
            if (rlen > 0) {
              const _bind$6 = rlen - 1 | 0;
              if (_bind$6 < 0 || _bind$6 >= merged_run_attr_keys.len) {
                $panic();
              }
              _tmp$3 = merged_run_attr_keys.buf[_bind$6] === attrs_sig;
            } else {
              _tmp$3 = false;
            }
            if (_tmp$3) {
              const _bind$6 = rlen - 1 | 0;
              if (_bind$6 < 0 || _bind$6 >= merged_runs.len) {
                $panic();
              }
              const prev = merged_runs.buf[_bind$6];
              const _bind$7 = rlen - 1 | 0;
              const _bind$8 = new _M0TP37xmatrix8hub__mbt13session__core17SerializedTextRun(`${prev.str}${mc.ch}`, prev.attrs, prev.has_id, prev.client, prev.clock, prev.attr_mark_ids, prev.has_tombstone_len, prev.tombstone_len, prev.has_origins, prev.origin, prev.right_origin, prev.format_op);
              if (_bind$7 < 0 || _bind$7 >= merged_runs.len) {
                $panic();
              }
              merged_runs.buf[_bind$7] = _bind$8;
            } else {
              _M0MPC15array5Array4pushGlE(merged_runs, new _M0TP37xmatrix8hub__mbt13session__core17SerializedTextRun(mc.ch, attrs_map, false, 0n, 0n, undefined, false, 0n, false, undefined, undefined, undefined));
              _M0MPC15array5Array4pushGlE(merged_run_attr_keys, attrs_sig);
            }
            break _L$5;
          }
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return new _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode4Text(saved_id$2, false, undefined, false, undefined, merged_runs);
    }
    let rec_el_opt;
    _L$3: {
      _L$4: {
        if (recorded === undefined) {
          break _L$4;
        } else {
          const _Some = recorded;
          const _x = _Some;
          if (_x.$tag === 2) {
            const _El = _x;
            const _ra = _El._6;
            const _ram = _El._7;
            const _rah = _El._8;
            const _rc = _El._9;
            rec_el_opt = { _0: _ra, _1: _ram, _2: _rah, _3: _rc };
          } else {
            break _L$4;
          }
        }
        break _L$3;
      }
      rec_el_opt = undefined;
    }
    if (rec_el_opt === undefined) {
    } else {
      const _Some = rec_el_opt;
      const _x = _Some;
      const _rec_children = _x._3;
      const _bind = _rec_children.len;
      const _bind$2 = _rec_children.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const c = _bind$2[_];
          const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core13xml__node__id(c);
          if (_bind$3 === undefined) {
            let _tmp$2;
            if (recorded === undefined) {
              _tmp$2 = $panic();
            } else {
              const _p = recorded;
              _tmp$2 = _p;
            }
            return _tmp$2;
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
    const _bind = [];
    const merged_attrs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
    let use_attr_history;
    if (saved_attr_hist === undefined) {
      use_attr_history = false;
    } else {
      if (rec_el_opt === undefined) {
        use_attr_history = true;
      } else {
        const _Some = rec_el_opt;
        const _x = _Some;
        const _x$2 = _x._2;
        use_attr_history = !(_x$2 === undefined);
      }
    }
    if (use_attr_history) {
      let sh;
      if (saved_attr_hist === undefined) {
        sh = $panic();
      } else {
        const _p = saved_attr_hist;
        sh = _p;
      }
      let rh_opt;
      if (rec_el_opt === undefined) {
        rh_opt = undefined;
      } else {
        const _Some = rec_el_opt;
        const _x = _Some;
        rh_opt = _x._2;
      }
      const _bind$2 = [];
      const attr_key_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
      const attr_keys = new _M0TPB5ArrayGsE([], 0);
      const _it = _M0MPB3Map5iter2GllE(sh);
      while (true) {
        const _bind$3 = _M0MPB5Iter24nextGllE(_it);
        if (_bind$3 === undefined) {
          break;
        } else {
          const _Some = _bind$3;
          const _x = _Some;
          const _k = _x._0;
          if (!_M0MPB3Map8containsGsbE(attr_key_set, _k)) {
            _M0MPB3Map3setGsbE(attr_key_set, _k, true);
            _M0MPC15array5Array4pushGlE(attr_keys, _k);
          }
          continue;
        }
      }
      if (rh_opt === undefined) {
      } else {
        const _Some = rh_opt;
        const _rh = _Some;
        const _it$2 = _M0MPB3Map5iter2GllE(_rh);
        while (true) {
          const _bind$3 = _M0MPB5Iter24nextGllE(_it$2);
          if (_bind$3 === undefined) {
            break;
          } else {
            const _Some$2 = _bind$3;
            const _x = _Some$2;
            const _k = _x._0;
            if (!_M0MPB3Map8containsGsbE(attr_key_set, _k)) {
              _M0MPB3Map3setGsbE(attr_key_set, _k, true);
              _M0MPC15array5Array4pushGlE(attr_keys, _k);
            }
            continue;
          }
        }
      }
      const _bind$3 = attr_keys.len;
      const _bind$4 = attr_keys.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$3) {
          const k = _bind$4[_];
          const merged_chain = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core12YataAttrNodeE([], 0);
          const _bind$5 = _M0MPB3Map3getGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(sh, k);
          if (_bind$5 === undefined) {
          } else {
            const _Some = _bind$5;
            const _chain = _Some;
            const _bind$6 = _chain.len;
            const _bind$7 = _chain.buf;
            let _tmp$2 = 0;
            while (true) {
              const _$2 = _tmp$2;
              if (_$2 < _bind$6) {
                const e = _bind$7[_$2];
                _M0MPC15array5Array4pushGlE(merged_chain, _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN14to__attr__nodeS5950(_env, e, true));
                _tmp$2 = _$2 + 1 | 0;
                continue;
              } else {
                break;
              }
            }
          }
          const _bind$6 = [];
          const existing_ak = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$6, 0, 0), undefined);
          const _bind$7 = merged_chain.len;
          const _bind$8 = merged_chain.buf;
          let _tmp$2 = 0;
          while (true) {
            const _$2 = _tmp$2;
            if (_$2 < _bind$7) {
              const a = _bind$8[_$2];
              _M0MPB3Map3setGsbE(existing_ak, a.key, true);
              _tmp$2 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (rh_opt === undefined) {
          } else {
            const _Some = rh_opt;
            const _rh = _Some;
            const _bind$9 = _M0MPB3Map3getGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(_rh, k);
            if (_bind$9 === undefined) {
            } else {
              const _Some$2 = _bind$9;
              const _rec_chain = _Some$2;
              const pending_attrs = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core12YataAttrNodeE([], 0);
              const _bind$10 = _rec_chain.len;
              const _bind$11 = _rec_chain.buf;
              let _tmp$3 = 0;
              while (true) {
                const _$2 = _tmp$3;
                if (_$2 < _bind$10) {
                  const e = _bind$11[_$2];
                  const ek = _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(e.client, e.clock);
                  if (_M0FP37xmatrix8hub__mbt13session__core37is__mark__created__in__current__frame(new _M0TP37xmatrix8hub__mbt13session__core11MarkIdTuple(e.client, e.clock), before_sv) && !_M0MPB3Map8containsGsbE(existing_ak, ek)) {
                    _M0MPC15array5Array4pushGlE(pending_attrs, _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN14to__attr__nodeS5950(_env, e, false));
                  }
                  _tmp$3 = _$2 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              _M0FP37xmatrix8hub__mbt13session__core33integrate__pending__yata__entriesGRP37xmatrix8hub__mbt13session__core13YataCharEntryE(merged_chain, pending_attrs, existing_ak, (a) => a.key, (a) => a.client, (a) => a.clock, (a) => a.origin_key, (a) => a.right_origin_key);
            }
          }
          if (merged_chain.len > 0) {
            const _bind$9 = merged_chain.len - 1 | 0;
            if (_bind$9 < 0 || _bind$9 >= merged_chain.len) {
              $panic();
            }
            const winner = merged_chain.buf[_bind$9];
            if (!winner.deleted) {
              _M0MPB3Map3setGsRPC14json4JsonE(merged_attrs, k, winner.val);
            }
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    } else {
      if (saved_attrs === undefined) {
      } else {
        const _Some = saved_attrs;
        const _sa = _Some;
        const _it = _M0MPB3Map5iter2GllE(_sa);
        while (true) {
          const _bind$2 = _M0MPB5Iter24nextGllE(_it);
          if (_bind$2 === undefined) {
            break;
          } else {
            const _Some$2 = _bind$2;
            const _x = _Some$2;
            const _k = _x._0;
            const _v = _x._1;
            _M0MPB3Map3setGsRPC14json4JsonE(merged_attrs, _k, _v);
            continue;
          }
        }
      }
      let rec_attrs_opt;
      if (rec_el_opt === undefined) {
        rec_attrs_opt = undefined;
      } else {
        const _Some = rec_el_opt;
        const _x = _Some;
        rec_attrs_opt = _x._0;
      }
      let rec_marks_opt;
      if (rec_el_opt === undefined) {
        rec_marks_opt = undefined;
      } else {
        const _Some = rec_el_opt;
        const _x = _Some;
        rec_marks_opt = _x._1;
      }
      if (saved_attr_marks === undefined) {
      } else {
        const _Some = saved_attr_marks;
        const _sam = _Some;
        const _it = _M0MPB3Map5iter2GllE(_sam);
        while (true) {
          const _bind$2 = _M0MPB5Iter24nextGllE(_it);
          if (_bind$2 === undefined) {
            break;
          } else {
            const _Some$2 = _bind$2;
            const _x = _Some$2;
            const _k = _x._0;
            const _mid = _x._1;
            let present_in_rec;
            if (rec_attrs_opt === undefined) {
              present_in_rec = false;
            } else {
              const _Some$3 = rec_attrs_opt;
              const _ra = _Some$3;
              present_in_rec = _M0MPB3Map8containsGsRPC14json4JsonE(_ra, _k);
            }
            if (!present_in_rec && _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN16deleted__by__tx1S5949(_env, _mid.client, _mid.clock)) {
              _M0MPB3Map6removeGsRPC14json4JsonE(merged_attrs, _k);
            }
            continue;
          }
        }
      }
      if (rec_attrs_opt === undefined) {
      } else {
        const _Some = rec_attrs_opt;
        const _ra = _Some;
        const _it = _M0MPB3Map5iter2GllE(_ra);
        while (true) {
          const _bind$2 = _M0MPB5Iter24nextGllE(_it);
          if (_bind$2 === undefined) {
            break;
          } else {
            const _Some$2 = _bind$2;
            const _x = _Some$2;
            const _k = _x._0;
            const _v = _x._1;
            let rec_mark;
            if (rec_marks_opt === undefined) {
              rec_mark = undefined;
            } else {
              const _Some$3 = rec_marks_opt;
              const _ram = _Some$3;
              rec_mark = _M0MPB3Map3getGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(_ram, _k);
            }
            if (_M0FP37xmatrix8hub__mbt13session__core37is__mark__created__in__current__frame(rec_mark, before_sv)) {
              _M0MPB3Map3setGsRPC14json4JsonE(merged_attrs, _k, _v);
            }
            continue;
          }
        }
      }
    }
    const _bind$2 = [];
    const recorded_by_id = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeEE(_bind$2, 0, 0), undefined);
    if (rec_el_opt === undefined) {
    } else {
      const _Some = rec_el_opt;
      const _x = _Some;
      const _rec_children = _x._3;
      const _bind$3 = _rec_children.len;
      const _bind$4 = _rec_children.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$3) {
          const rc = _bind$4[_];
          if (rc.$tag === 0) {
          } else {
            const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core13xml__node__id(rc);
            if (_bind$5 === undefined) {
            } else {
              const _Some$2 = _bind$5;
              const _id = _Some$2;
              _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(recorded_by_id, _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(_id.client, _id.clock), rc);
            }
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
    const merged_children = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE([], 0);
    const _bind$3 = saved_children.len;
    const _bind$4 = saved_children.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const sc = _bind$4[_];
        _L$4: {
          if (sc.$tag === 0) {
            _M0MPC15array5Array4pushGlE(merged_children, sc);
            break _L$4;
          }
          let sc_has_orig;
          switch (sc.$tag) {
            case 1: {
              const _Text = sc;
              sc_has_orig = _Text._1;
              break;
            }
            case 2: {
              const _El = sc;
              sc_has_orig = _El._1;
              break;
            }
            default: {
              const _Del = sc;
              sc_has_orig = _Del._1;
            }
          }
          const sc_orig = _M0FP37xmatrix8hub__mbt13session__core17xml__node__origin(sc);
          let sc_has_rorig;
          switch (sc.$tag) {
            case 1: {
              const _Text$2 = sc;
              sc_has_rorig = _Text$2._3;
              break;
            }
            case 2: {
              const _El$2 = sc;
              sc_has_rorig = _El$2._3;
              break;
            }
            default: {
              const _Del$2 = sc;
              sc_has_rorig = _Del$2._3;
            }
          }
          const sc_rorig = _M0FP37xmatrix8hub__mbt13session__core24xml__node__right__origin(sc);
          const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core13xml__node__id(sc);
          if (_bind$5 === undefined) {
          } else {
            const _Some = _bind$5;
            const _id = _Some;
            if (_M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN16deleted__by__tx1S5949(_env, _id.client, _id.clock)) {
              _M0MPC15array5Array4pushGlE(merged_children, new _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode3Del(_id, sc_has_orig, sc_orig, sc_has_rorig, sc_rorig));
              break _L$4;
            }
          }
          const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core13xml__node__id(sc);
          let rc_opt;
          if (_bind$6 === undefined) {
            rc_opt = undefined;
          } else {
            const _Some = _bind$6;
            const _id = _Some;
            rc_opt = _M0MPB3Map3getGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(recorded_by_id, _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(_id.client, _id.clock));
          }
          let merged_child;
          if (rc_opt === undefined) {
            merged_child = recorded === undefined ? _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__node(sc, undefined, before_sv, frame_deleted_ids, explicit_deleted_ranges) : sc;
          } else {
            const _Some = rc_opt;
            const _rc = _Some;
            merged_child = _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__node(sc, _rc, before_sv, frame_deleted_ids, explicit_deleted_ranges);
          }
          _M0MPC15array5Array4pushGlE(merged_children, _M0FP37xmatrix8hub__mbt13session__core24xml__node__with__origins(merged_child, sc_has_orig, sc_orig, sc_has_rorig, sc_rorig));
          break _L$4;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (rec_el_opt === undefined) {
    } else {
      const _Some = rec_el_opt;
      const _x = _Some;
      const _rec_children = _x._3;
      const _bind$5 = [];
      const existing_ck = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$5, 0, 0), undefined);
      const _bind$6 = merged_children.len;
      const _bind$7 = merged_children.buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$6) {
          const m = _bind$7[_];
          const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN10child__keyS5951(m);
          if (_bind$8 === undefined) {
          } else {
            const _Some$2 = _bind$8;
            const _k = _Some$2;
            _M0MPB3Map3setGsbE(existing_ck, _k, true);
          }
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const new_children = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE([], 0);
      let _tmp$3 = 0;
      while (true) {
        const i = _tmp$3;
        if (i < _rec_children.len) {
          _L$4: {
            if (i < 0 || i >= _rec_children.len) {
              $panic();
            }
            const rc = _rec_children.buf[i];
            const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core13xml__node__id(rc);
            let rc_id;
            if (_bind$8 === undefined) {
              break _L$4;
            } else {
              const _Some$2 = _bind$8;
              rc_id = _Some$2;
            }
            if (!_M0FP37xmatrix8hub__mbt13session__core37is__mark__created__in__current__frame(rc_id, before_sv)) {
              break _L$4;
            }
            const rc_key = _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(rc_id.client, rc_id.clock);
            if (_M0MPB3Map8containsGsbE(existing_ck, rc_key)) {
              break _L$4;
            }
            if (_M0FP37xmatrix8hub__mbt13session__core33xml__node__has__explicit__origins(rc)) {
              _M0MPC15array5Array4pushGlE(new_children, rc);
            } else {
              let prev_id;
              if (i > 0) {
                const _bind$9 = i - 1 | 0;
                if (_bind$9 < 0 || _bind$9 >= _rec_children.len) {
                  $panic();
                }
                prev_id = _M0FP37xmatrix8hub__mbt13session__core13xml__node__id(_rec_children.buf[_bind$9]);
              } else {
                prev_id = undefined;
              }
              let next_id = undefined;
              let _tmp$4 = i + 1 | 0;
              while (true) {
                const f = _tmp$4;
                if (f < _rec_children.len) {
                  if (f < 0 || f >= _rec_children.len) {
                    $panic();
                  }
                  const nxt = _rec_children.buf[f];
                  const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core13xml__node__id(nxt);
                  if (_bind$9 === undefined) {
                  } else {
                    const _Some$2 = _bind$9;
                    const _nid = _Some$2;
                    if (!_M0FP37xmatrix8hub__mbt13session__core37is__mark__created__in__current__frame(_nid, before_sv)) {
                      next_id = _nid;
                      break;
                    }
                  }
                  _tmp$4 = f + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              _M0MPC15array5Array4pushGlE(new_children, _M0FP37xmatrix8hub__mbt13session__core24xml__node__with__origins(rc, true, prev_id, true, next_id));
            }
            break _L$4;
          }
          _tmp$3 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0FP37xmatrix8hub__mbt13session__core33integrate__pending__yata__entriesGRP37xmatrix8hub__mbt13session__core13YataCharEntryE(merged_children, new_children, existing_ck, _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__nodeN10child__keyS5951, (n) => {
        const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core13xml__node__id(n);
        if (_bind$8 === undefined) {
          return undefined;
        } else {
          const _Some$2 = _bind$8;
          const _id = _Some$2;
          return _id.client;
        }
      }, (n) => {
        const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core13xml__node__id(n);
        if (_bind$8 === undefined) {
          return 0n;
        } else {
          const _Some$2 = _bind$8;
          const _id = _Some$2;
          return _id.clock;
        }
      }, (n) => _M0FP37xmatrix8hub__mbt13session__core21mark__tuple__opt__key(_M0FP37xmatrix8hub__mbt13session__core17xml__node__origin(n)), (n) => _M0FP37xmatrix8hub__mbt13session__core21mark__tuple__opt__key(_M0FP37xmatrix8hub__mbt13session__core24xml__node__right__origin(n)));
    }
    const live_children = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE([], 0);
    const _bind$5 = merged_children.len;
    const _bind$6 = merged_children.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$5) {
        const c = _bind$6[_];
        if (c.$tag === 0) {
        } else {
          _M0MPC15array5Array4pushGlE(live_children, c);
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode2El(saved_id, false, undefined, false, undefined, saved_name, merged_attrs.size > 0 ? merged_attrs : undefined, undefined, undefined, live_children);
  }
  if (recorded === undefined) {
    return saved;
  } else {
    const _Some = recorded;
    return _Some;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core24parse__single__id__tuple(raw) {
  if (raw.$tag === 5) {
    const _Array = raw;
    const _arr = _Array._0;
    if (_arr.len === 3) {
      _L: {
        if (0 >= _arr.len) {
          $panic();
        }
        const _bind = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_arr.buf[0]);
        if (1 >= _arr.len) {
          $panic();
        }
        const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_arr.buf[1]);
        if (2 >= _arr.len) {
          $panic();
        }
        const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_arr.buf[2]);
        if (_bind === undefined) {
          break _L;
        } else {
          const _Some = _bind;
          const _c = _Some;
          if (_bind$2 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$2;
            const _k = _Some$2;
            if (_bind$3 === undefined) {
              break _L;
            } else {
              const _Some$3 = _bind$3;
              const _l = _Some$3;
              return BigInt.asIntN(64, _l) > BigInt.asIntN(64, 0n) ? new _M0TP37xmatrix8hub__mbt13session__core14DeletedIdTuple(_c, _k, _l) : undefined;
            }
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
function _M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(raw) {
  _L: {
    if (raw === undefined) {
      break _L;
    } else {
      const _Some = raw;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _items = _Array._0;
        const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0);
        const _bind = _items.len;
        const _bind$2 = _items.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind) {
            const item = _bind$2[_];
            const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core24parse__single__id__tuple(item);
            if (_bind$3 === undefined) {
            } else {
              const _Some$2 = _bind$3;
              const _t = _Some$2;
              _M0MPC15array5Array4pushGlE(out, _t);
            }
            _tmp = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return out;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(raw) {
  if (raw.$tag === 5) {
    const _Array = raw;
    const _arr = _Array._0;
    if (_arr.len === 2) {
      _L: {
        if (0 >= _arr.len) {
          $panic();
        }
        const _bind = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_arr.buf[0]);
        if (1 >= _arr.len) {
          $panic();
        }
        const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_arr.buf[1]);
        if (_bind === undefined) {
          break _L;
        } else {
          const _Some = _bind;
          const _c = _Some;
          if (_bind$2 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$2;
            const _k = _Some$2;
            return new _M0TP37xmatrix8hub__mbt13session__core11MarkIdTuple(_c, _k);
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
function _M0FP37xmatrix8hub__mbt13session__core25parse__attr__history__map(raw) {
  _L: {
    if (raw === undefined) {
      break _L;
    } else {
      const _Some = raw;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _m = _Object._0;
        const _bind = [];
        const out = _M0MPB3Map3MapGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(new _M0TPB9ArrayViewGUsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEEE(_bind, 0, 0), undefined);
        const _it = _M0MPB3Map5iter2GllE(_m);
        while (true) {
          const _bind$2 = _M0MPB5Iter24nextGllE(_it);
          if (_bind$2 === undefined) {
            break;
          } else {
            const _Some$2 = _bind$2;
            const _x$2 = _Some$2;
            const _k = _x$2._0;
            const _v = _x$2._1;
            if (_v.$tag === 5) {
              const _Array = _v;
              const _raw_chain = _Array._0;
              const chain = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryE([], 0);
              const _bind$3 = _raw_chain.len;
              const _bind$4 = _raw_chain.buf;
              let _tmp = 0;
              while (true) {
                const _ = _tmp;
                if (_ < _bind$3) {
                  const e = _bind$4[_];
                  if (e.$tag === 5) {
                    const _Array$2 = e;
                    const _arr = _Array$2._0;
                    if (_arr.len === 6) {
                      if (0 >= _arr.len) {
                        $panic();
                      }
                      const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_arr.buf[0]);
                      if (1 >= _arr.len) {
                        $panic();
                      }
                      const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_arr.buf[1]);
                      if (2 >= _arr.len) {
                        $panic();
                      }
                      const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core7j__bool(_arr.buf[2]);
                      if (_bind$5 === undefined) {
                      } else {
                        const _Some$3 = _bind$5;
                        const _client = _Some$3;
                        if (_bind$6 === undefined) {
                        } else {
                          const _Some$4 = _bind$6;
                          const _clock = _Some$4;
                          if (_bind$7 === -1) {
                          } else {
                            const _Some$5 = _bind$7;
                            const _deleted = _Some$5;
                            if (3 >= _arr.len) {
                              $panic();
                            }
                            const _tmp$2 = _arr.buf[3];
                            if (4 >= _arr.len) {
                              $panic();
                            }
                            const _tmp$3 = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_arr.buf[4]);
                            if (5 >= _arr.len) {
                              $panic();
                            }
                            _M0MPC15array5Array4pushGlE(chain, new _M0TP37xmatrix8hub__mbt13session__core19SerializedAttrEntry(_client, _clock, _deleted, _tmp$2, _tmp$3, _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_arr.buf[5])));
                          }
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
              if (chain.len > 0) {
                _M0MPB3Map3setGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(out, _k, chain);
              }
            }
            continue;
          }
        }
        return out;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core26parse__attr__mark__id__map(raw) {
  _L: {
    if (raw === undefined) {
      break _L;
    } else {
      const _Some = raw;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _m = _Object._0;
        const _bind = [];
        const out = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core11MarkIdTupleEE(_bind, 0, 0), undefined);
        const _it = _M0MPB3Map5iter2GllE(_m);
        while (true) {
          const _bind$2 = _M0MPB5Iter24nextGllE(_it);
          if (_bind$2 === undefined) {
            break;
          } else {
            const _Some$2 = _bind$2;
            const _x$2 = _Some$2;
            const _k = _x$2._0;
            const _v = _x$2._1;
            const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
            if (_bind$3 === undefined) {
            } else {
              const _Some$3 = _bind$3;
              const _t = _Some$3;
              _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(out, _k, _t);
            }
            continue;
          }
        }
        return out.size > 0 ? out : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core28parse__serialized__text__run(raw) {
  if (raw.$tag === 5) {
    const _Array = raw;
    const _r = _Array._0;
    const n = _r.len;
    if (n !== 2 && (n !== 5 && (n !== 6 && (n !== 8 && n !== 9)))) {
      return undefined;
    }
    if (0 >= _r.len) {
      $panic();
    }
    const _bind = _M0FP37xmatrix8hub__mbt13session__core6j__str(_r.buf[0]);
    let str;
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some = _bind;
      str = _Some;
    }
    if (1 >= _r.len) {
      $panic();
    }
    const _bind$2 = _r.buf[1];
    let attrs;
    if (_bind$2.$tag === 6) {
      const _Object = _bind$2;
      const _m = _Object._0;
      attrs = _m;
    } else {
      attrs = undefined;
    }
    if (n >= 5) {
      if (2 >= _r.len) {
        $panic();
      }
      const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_r.buf[2]);
      if (3 >= _r.len) {
        $panic();
      }
      const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_r.buf[3]);
      if (_bind$3 === undefined) {
      } else {
        const _Some = _bind$3;
        const _client = _Some;
        if (_bind$4 === undefined) {
        } else {
          const _Some$2 = _bind$4;
          const _clock = _Some$2;
          if (4 >= _r.len) {
            $panic();
          }
          const mark_ids = _M0FP37xmatrix8hub__mbt13session__core26parse__attr__mark__id__map(_r.buf[4]);
          let has_tomb = false;
          let tomb_len = 0n;
          if (n >= 6) {
            if (5 >= _r.len) {
              $panic();
            }
            const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_r.buf[5]);
            if (_bind$5 === undefined) {
            } else {
              const _Some$3 = _bind$5;
              const _tl = _Some$3;
              if (BigInt.asIntN(64, _tl) > BigInt.asIntN(64, 0n)) {
                has_tomb = true;
                tomb_len = _tl;
              }
            }
          }
          if (n === 9) {
            if (8 >= _r.len) {
              $panic();
            }
            const _bind$5 = _r.buf[8];
            let fmt_op;
            if (_bind$5.$tag === 5) {
              const _Array$2 = _bind$5;
              const _fa = _Array$2._0;
              if (_fa.len === 2) {
                if (0 >= _fa.len) {
                  $panic();
                }
                const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core6j__str(_fa.buf[0]);
                if (_bind$6 === undefined) {
                  fmt_op = undefined;
                } else {
                  const _Some$3 = _bind$6;
                  const _fk = _Some$3;
                  if (_fk.length > 0) {
                    if (1 >= _fa.len) {
                      $panic();
                    }
                    fmt_op = { _0: _fk, _1: _fa.buf[1] };
                  } else {
                    fmt_op = undefined;
                  }
                }
              } else {
                fmt_op = undefined;
              }
            } else {
              fmt_op = undefined;
            }
            const _tmp = has_tomb;
            const _tmp$2 = tomb_len;
            if (6 >= _r.len) {
              $panic();
            }
            const _tmp$3 = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_r.buf[6]);
            if (7 >= _r.len) {
              $panic();
            }
            return new _M0TP37xmatrix8hub__mbt13session__core17SerializedTextRun(str, attrs, true, _client, _clock, mark_ids, _tmp, _tmp$2, true, _tmp$3, _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_r.buf[7]), fmt_op);
          }
          if (n >= 8) {
            const _tmp = has_tomb;
            const _tmp$2 = tomb_len;
            if (6 >= _r.len) {
              $panic();
            }
            const _tmp$3 = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_r.buf[6]);
            if (7 >= _r.len) {
              $panic();
            }
            return new _M0TP37xmatrix8hub__mbt13session__core17SerializedTextRun(str, attrs, true, _client, _clock, mark_ids, _tmp, _tmp$2, true, _tmp$3, _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_r.buf[7]), undefined);
          }
          return new _M0TP37xmatrix8hub__mbt13session__core17SerializedTextRun(str, attrs, true, _client, _clock, mark_ids, has_tomb, tomb_len, false, undefined, undefined, undefined);
        }
      }
    }
    return new _M0TP37xmatrix8hub__mbt13session__core17SerializedTextRun(str, attrs, false, 0n, 0n, undefined, false, 0n, false, undefined, undefined, undefined);
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core28parse__serialized__xml__node(raw, depth) {
  if (depth > 32) {
    return undefined;
  }
  const _bind = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw);
  let obj;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    obj = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(obj, "t");
  let tag;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    tag = _Some;
  }
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "id");
  let node_id;
  if (_bind$3 === undefined) {
    node_id = undefined;
  } else {
    const _Some = _bind$3;
    const _v = _Some;
    node_id = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
  }
  const has_origin = _M0FP37xmatrix8hub__mbt13session__core11j__has__key(obj, "origin");
  const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "origin");
  let origin;
  if (_bind$4 === undefined) {
    origin = undefined;
  } else {
    const _Some = _bind$4;
    const _v = _Some;
    origin = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
  }
  const has_right_origin = _M0FP37xmatrix8hub__mbt13session__core11j__has__key(obj, "rightOrigin");
  const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "rightOrigin");
  let right_origin;
  if (_bind$5 === undefined) {
    right_origin = undefined;
  } else {
    const _Some = _bind$5;
    const _v = _Some;
    right_origin = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
  }
  if (tag === "del") {
    let _tmp;
    if (node_id === undefined) {
      _tmp = undefined;
    } else {
      const _Some = node_id;
      const _id = _Some;
      _tmp = new _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode3Del(_id, has_origin, origin, has_right_origin, right_origin);
    }
    return _tmp;
  }
  if (tag === "text") {
    const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(obj, "runs");
    let raw_runs;
    if (_bind$6 === undefined) {
      return undefined;
    } else {
      const _Some = _bind$6;
      raw_runs = _Some;
    }
    const runs = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17SerializedTextRunE([], 0);
    const _bind$7 = raw_runs.len;
    const _bind$8 = raw_runs.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$7) {
        const r = _bind$8[_];
        const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core28parse__serialized__text__run(r);
        if (_bind$9 === undefined) {
          return undefined;
        } else {
          const _Some = _bind$9;
          const _parsed = _Some;
          _M0MPC15array5Array4pushGlE(runs, _parsed);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode4Text(node_id, has_origin, origin, has_right_origin, right_origin, runs);
  }
  if (tag === "el") {
    const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(obj, "name");
    let name;
    if (_bind$6 === undefined) {
      return undefined;
    } else {
      const _Some = _bind$6;
      const _s = _Some;
      if (_s.length > 0) {
        name = _s;
      } else {
        return undefined;
      }
    }
    const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(obj, "children");
    let raw_children;
    if (_bind$7 === undefined) {
      return undefined;
    } else {
      const _Some = _bind$7;
      raw_children = _Some;
    }
    let attrs;
    _L: {
      _L$2: {
        const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "attrs");
        if (_bind$8 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$8;
          const _x = _Some;
          if (_x.$tag === 6) {
            const _Object = _x;
            const _m = _Object._0;
            attrs = _m;
          } else {
            break _L$2;
          }
        }
        break _L;
      }
      attrs = undefined;
    }
    const attr_mark_ids = _M0FP37xmatrix8hub__mbt13session__core26parse__attr__mark__id__map(_M0MPB3Map3getGsRPC14json4JsonE(obj, "attrMarkIds"));
    const attr_history = _M0FP37xmatrix8hub__mbt13session__core25parse__attr__history__map(_M0MPB3Map3getGsRPC14json4JsonE(obj, "attrHistory"));
    const children = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE([], 0);
    const _bind$8 = raw_children.len;
    const _bind$9 = raw_children.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$8) {
        const c = _bind$9[_];
        const _bind$10 = _M0FP37xmatrix8hub__mbt13session__core28parse__serialized__xml__node(c, depth + 1 | 0);
        if (_bind$10 === undefined) {
          return undefined;
        } else {
          const _Some = _bind$10;
          const _parsed = _Some;
          _M0MPC15array5Array4pushGlE(children, _parsed);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode2El(node_id, has_origin, origin, has_right_origin, right_origin, name, attrs, attr_mark_ids, attr_history, children);
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core25mark__id__tuple__to__json(m) {
  const _p = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt13session__core11j__i64__val(m.client), _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(m.clock)], 2);
  return new _M0DTPC14json4Json5Array(_p);
}
function _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(m) {
  if (m === undefined) {
    return _M0DTPC14json4Json4Null__;
  } else {
    const _Some = m;
    const _v = _Some;
    return _M0FP37xmatrix8hub__mbt13session__core25mark__id__tuple__to__json(_v);
  }
}
function _M0FP37xmatrix8hub__mbt13session__core28attr__history__map__to__json(m) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GllE(m);
  while (true) {
    const _bind$2 = _M0MPB5Iter24nextGllE(_it);
    if (_bind$2 === undefined) {
      break;
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      const _k = _x._0;
      const _chain = _x._1;
      const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _bind$3 = _chain.len;
      const _bind$4 = _chain.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$3) {
          const e = _bind$4[_];
          const _tmp$2 = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(e.client);
          const _tmp$3 = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(e.clock);
          const _p = e.deleted;
          const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$2, _tmp$3, _p ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__, e.value, _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(e.origin), _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(e.right_origin)], 6);
          _M0MPC15array5Array4pushGlE(arr, new _M0DTPC14json4Json5Array(_p$2));
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPB3Map3setGsRPC14json4JsonE(out, _k, new _M0DTPC14json4Json5Array(arr));
      continue;
    }
  }
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix8hub__mbt13session__core29attr__mark__id__map__to__json(m) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GllE(m);
  while (true) {
    const _bind$2 = _M0MPB5Iter24nextGllE(_it);
    if (_bind$2 === undefined) {
      break;
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _M0FP37xmatrix8hub__mbt13session__core25mark__id__tuple__to__json(_v));
      continue;
    }
  }
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix8hub__mbt13session__core31serialized__text__run__to__json(r) {
  const _bind = r.attrs;
  let attrs_j;
  if (_bind === undefined) {
    attrs_j = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind;
    const _m = _Some;
    attrs_j = new _M0DTPC14json4Json6Object(_m);
  }
  if (!r.has_id) {
    const _p = r.str;
    const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6String(_p), attrs_j], 2);
    return new _M0DTPC14json4Json5Array(_p$2);
  }
  const _bind$2 = r.attr_mark_ids;
  let marks_j;
  if (_bind$2 === undefined) {
    marks_j = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$2;
    const _m = _Some;
    marks_j = _M0FP37xmatrix8hub__mbt13session__core29attr__mark__id__map__to__json(_m);
  }
  const tomb_j = r.has_tombstone_len ? _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(r.tombstone_len) : _M0DTPC14json4Json4Null__;
  const _bind$3 = r.format_op;
  if (_bind$3 === undefined) {
    if (r.has_origins) {
      const _p = r.str;
      const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6String(_p), attrs_j, _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(r.client), _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(r.clock), marks_j, tomb_j, _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(r.origin), _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(r.right_origin)], 8);
      return new _M0DTPC14json4Json5Array(_p$2);
    } else {
      if (r.has_tombstone_len) {
        const _p = r.str;
        const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6String(_p), attrs_j, _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(r.client), _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(r.clock), marks_j, tomb_j], 6);
        return new _M0DTPC14json4Json5Array(_p$2);
      } else {
        const _p = r.str;
        const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6String(_p), attrs_j, _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(r.client), _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(r.clock), marks_j], 5);
        return new _M0DTPC14json4Json5Array(_p$2);
      }
    }
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    const _fk = _x._0;
    const _fv = _x._1;
    const _p = r.str;
    const _tmp = new _M0DTPC14json4Json6String(_p);
    const _tmp$2 = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(r.client);
    const _tmp$3 = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(r.clock);
    const _tmp$4 = _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(r.origin);
    const _tmp$5 = _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(r.right_origin);
    const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6String(_fk), _fv], 2);
    const _p$3 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp, attrs_j, _tmp$2, _tmp$3, marks_j, tomb_j, _tmp$4, _tmp$5, new _M0DTPC14json4Json5Array(_p$2)], 9);
    return new _M0DTPC14json4Json5Array(_p$3);
  }
}
function _M0FP37xmatrix8hub__mbt13session__core31serialized__xml__node__to__json(node) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  switch (node.$tag) {
    case 0: {
      const _Del = node;
      const _id = _Del._0;
      const _has_origin = _Del._1;
      const _origin = _Del._2;
      const _has_right_origin = _Del._3;
      const _right_origin = _Del._4;
      const _p = "del";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "t", new _M0DTPC14json4Json6String(_p));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "id", _M0FP37xmatrix8hub__mbt13session__core25mark__id__tuple__to__json(_id));
      if (_has_origin) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "origin", _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(_origin));
      }
      if (_has_right_origin) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "rightOrigin", _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(_right_origin));
      }
      break;
    }
    case 1: {
      const _Text = node;
      const _id$2 = _Text._0;
      const _has_origin$2 = _Text._1;
      const _origin$2 = _Text._2;
      const _has_right_origin$2 = _Text._3;
      const _right_origin$2 = _Text._4;
      const _runs = _Text._5;
      const _p$2 = "text";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "t", new _M0DTPC14json4Json6String(_p$2));
      if (_id$2 === undefined) {
      } else {
        const _Some = _id$2;
        const _v = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "id", _M0FP37xmatrix8hub__mbt13session__core25mark__id__tuple__to__json(_v));
      }
      if (_has_origin$2) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "origin", _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(_origin$2));
      }
      if (_has_right_origin$2) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "rightOrigin", _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(_right_origin$2));
      }
      const runs_j = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _bind$2 = _runs.len;
      const _bind$3 = _runs.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$2) {
          const r = _bind$3[_];
          _M0MPC15array5Array4pushGlE(runs_j, _M0FP37xmatrix8hub__mbt13session__core31serialized__text__run__to__json(r));
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPB3Map3setGsRPC14json4JsonE(out, "runs", new _M0DTPC14json4Json5Array(runs_j));
      break;
    }
    default: {
      const _El = node;
      const _id$3 = _El._0;
      const _has_origin$3 = _El._1;
      const _origin$3 = _El._2;
      const _has_right_origin$3 = _El._3;
      const _right_origin$3 = _El._4;
      const _name = _El._5;
      const _attrs = _El._6;
      const _attr_mark_ids = _El._7;
      const _attr_history = _El._8;
      const _children = _El._9;
      const _p$3 = "el";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "t", new _M0DTPC14json4Json6String(_p$3));
      if (_id$3 === undefined) {
      } else {
        const _Some = _id$3;
        const _v = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "id", _M0FP37xmatrix8hub__mbt13session__core25mark__id__tuple__to__json(_v));
      }
      if (_has_origin$3) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "origin", _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(_origin$3));
      }
      if (_has_right_origin$3) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "rightOrigin", _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(_right_origin$3));
      }
      _M0MPB3Map3setGsRPC14json4JsonE(out, "name", new _M0DTPC14json4Json6String(_name));
      let _tmp$2;
      if (_attrs === undefined) {
        _tmp$2 = _M0DTPC14json4Json4Null__;
      } else {
        const _Some = _attrs;
        const _m = _Some;
        _tmp$2 = new _M0DTPC14json4Json6Object(_m);
      }
      _M0MPB3Map3setGsRPC14json4JsonE(out, "attrs", _tmp$2);
      if (_attr_mark_ids === undefined) {
      } else {
        const _Some = _attr_mark_ids;
        const _m = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "attrMarkIds", _M0FP37xmatrix8hub__mbt13session__core29attr__mark__id__map__to__json(_m));
      }
      if (_attr_history === undefined) {
      } else {
        const _Some = _attr_history;
        const _m = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "attrHistory", _M0FP37xmatrix8hub__mbt13session__core28attr__history__map__to__json(_m));
      }
      const ch_j = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _bind$4 = _children.len;
      const _bind$5 = _children.buf;
      let _tmp$3 = 0;
      while (true) {
        const _ = _tmp$3;
        if (_ < _bind$4) {
          const c = _bind$5[_];
          _M0MPC15array5Array4pushGlE(ch_j, _M0FP37xmatrix8hub__mbt13session__core31serialized__xml__node__to__json(c));
          _tmp$3 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPB3Map3setGsRPC14json4JsonE(out, "children", new _M0DTPC14json4Json5Array(ch_j));
    }
  }
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix8hub__mbt13session__core45merge__saved__with__recorded__xml__node__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "null";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(root, "saved");
  let saved;
  if (_bind$2 === undefined) {
    return "null";
  } else {
    const _Some = _bind$2;
    const _v = _Some;
    const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core28parse__serialized__xml__node(_v, 0);
    if (_bind$3 === undefined) {
      return "null";
    } else {
      const _Some$2 = _bind$3;
      saved = _Some$2;
    }
  }
  let recorded;
  _L: {
    _L$2: {
      const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(root, "recorded");
      if (_bind$3 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        if (_x.$tag === 0) {
          break _L$2;
        } else {
          recorded = _M0FP37xmatrix8hub__mbt13session__core28parse__serialized__xml__node(_x, 0);
        }
      }
      break _L;
    }
    recorded = undefined;
  }
  const before_sv = _M0FP37xmatrix8hub__mbt13session__core25parse__state__vector__map(_M0MPB3Map3getGsRPC14json4JsonE(root, "beforeStateVector"));
  const frame_deleted_ids = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "frameDeletedIds")), new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0));
  const explicit_deleted_ranges = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "explicitDeletedRanges")), new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0));
  const merged = _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__node(saved, recorded, before_sv, frame_deleted_ids, explicit_deleted_ranges);
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix8hub__mbt13session__core31serialized__xml__node__to__json(merged), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core28block__stream__keyframe__due(since_keyframe_ms, revs_since_keyframe) {
  return since_keyframe_ms >= 1000 || revs_since_keyframe >= 24;
}
function _M0FP37xmatrix8hub__mbt13session__core27is__permanent__flush__error(is_fail_closed_conflict, has_retryable, retryable, has_status, status) {
  if (is_fail_closed_conflict) {
    return true;
  }
  if (has_retryable) {
    return !retryable;
  }
  if (has_status) {
    return status >= 400 && (status < 500 && (status !== 408 && status !== 429));
  }
  return false;
}
function _M0FP37xmatrix8hub__mbt13session__core28combine__agent__stream__body(mode, base_body, streamed_text) {
  if (mode === "append") {
    const base_non_empty = _M0FP37xmatrix8hub__mbt13session__core8js__trim(base_body).length > 0;
    const stream_non_empty = _M0FP37xmatrix8hub__mbt13session__core8js__trim(streamed_text).length > 0;
    return base_non_empty && stream_non_empty ? `${base_body}\n\n${streamed_text}` : base_non_empty ? base_body : streamed_text;
  } else {
    return streamed_text;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core26is__agent__stream__expired(now_ms, last_activity_at) {
  return now_ms - last_activity_at >= 90000 + 0;
}
function _M0FP37xmatrix8hub__mbt13session__core36evaluate__agent__stream__guard__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"decision\":\"reject\",\"code\":\"session_inactive\",\"error\":\"Block session is not loaded\"}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  if (!_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "loaded"), false)) {
    return "{\"decision\":\"reject\",\"code\":\"session_inactive\",\"error\":\"Block session is not loaded\"}";
  }
  const plan = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "plan"), "apply");
  if (plan === "reject_conflict") {
    return "{\"decision\":\"reject\",\"code\":\"block_stream_conflict\",\"error\":\"Another writer is currently streaming to this block\"}";
  }
  if (plan === "reject_not_open") {
    return "{\"decision\":\"reject\",\"code\":\"block_stream_not_open\",\"error\":\"No active stream is open on this block\"}";
  }
  if (plan === "ignore_duplicate_seq") {
    return "{\"decision\":\"duplicate\"}";
  }
  return "{\"decision\":\"apply\"}";
}
function _M0FP37xmatrix8hub__mbt13session__core24build__state__frame__obj(channel_id, block_id, entity_version, live_rev, status, body_opt, base_live_rev_opt, append_opt, from_opt, placement_opt, since_opt) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = "channel_block_state";
  _M0MPB3Map3setGsRPC14json4JsonE(m, "type", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "channelId", new _M0DTPC14json4Json6String(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "blockId", new _M0DTPC14json4Json6String(block_id));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "entityVersion", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(entity_version));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "liveRev", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(live_rev));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "status", new _M0DTPC14json4Json6String(status));
  if (body_opt === undefined) {
  } else {
    const _Some = body_opt;
    const _b = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "body", new _M0DTPC14json4Json6String(_b));
  }
  if (base_live_rev_opt === undefined) {
  } else {
    const _Some = base_live_rev_opt;
    const _blr = _Some;
    if (append_opt === undefined) {
    } else {
      const _Some$2 = append_opt;
      const _ap = _Some$2;
      _M0MPB3Map3setGsRPC14json4JsonE(m, "baseLiveRev", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(_blr));
      _M0MPB3Map3setGsRPC14json4JsonE(m, "append", new _M0DTPC14json4Json6String(_ap));
    }
  }
  if (status === "streaming" && entity_version === 0) {
    if (from_opt === undefined) {
    } else {
      const _Some = from_opt;
      const _x = _Some;
      if (_x.$tag === 0) {
      } else {
        _M0MPB3Map3setGsRPC14json4JsonE(m, "from", _x);
      }
    }
    if (placement_opt === undefined) {
    } else {
      const _Some = placement_opt;
      const _x = _Some;
      if (_x.$tag === 0) {
      } else {
        _M0MPB3Map3setGsRPC14json4JsonE(m, "placement", _x);
      }
    }
    if (since_opt === undefined) {
    } else {
      const _Some = since_opt;
      const _s = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(m, "since", _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(_s));
    }
  }
  return m;
}
function _M0FP37xmatrix8hub__mbt13session__core31plan__agent__stream__open__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"ok\":false,\"code\":\"invalid_input\",\"error\":\"Invalid open input\"}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const has_active = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasActive"), false);
  const mode = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "mode"), "replace");
  const initial_text = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "initialText"), "");
  if (has_active) {
    const active_mode = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "activeMode"), "");
    const active_text = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "activeStreamedText"), "");
    if (!(active_mode === mode) || !_M0FP37xmatrix8hub__mbt13session__core17starts__with__str(initial_text, active_text)) {
      return "{\"ok\":false,\"resetLastSeq\":true,\"code\":\"block_stream_prefix_mismatch\",\"error\":\"Reopen with the full current draft\"}";
    }
  }
  const cur_ver = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "currentEntityVersion"), 0);
  const has_base_body = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasBaseBody"), false);
  let _tmp;
  if (!has_active) {
    let _tmp$2;
    const _p = "create";
    if (!(mode === _p)) {
      _tmp$2 = cur_ver > 0;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core17j__get__safe__i64(root, "expectedEntityVersion");
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _exp_ver = _Some;
      const cur_v64 = BigInt.asUintN(64, BigInt(cur_ver));
      if (BigInt.asIntN(64, _exp_ver) >= BigInt.asIntN(64, 1n) && (BigInt.asIntN(64, _exp_ver) > BigInt.asIntN(64, cur_v64) || BigInt.asIntN(64, _exp_ver) < BigInt.asIntN(64, cur_v64) && !has_base_body)) {
        const err = `Block version conflict (expected v${_M0MPC15int645Int6418to__string_2einner(_exp_ver, 10)}, current v${_M0MPC13int3Int18to__string_2einner(cur_ver, 10)})`;
        const _bind$3 = [];
        const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(res, "ok", _M0DTPC14json4Json5False__);
        const _p = "block_stream_version_conflict";
        _M0MPB3Map3setGsRPC14json4JsonE(res, "code", new _M0DTPC14json4Json6String(_p));
        _M0MPB3Map3setGsRPC14json4JsonE(res, "error", new _M0DTPC14json4Json6String(err));
        return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
      }
    }
  }
  const cur_live_rev = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "currentLiveRev"), 0);
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core17j__get__safe__i64(root, "minLiveRev");
  let min_live_rev;
  if (_bind$2 === undefined) {
    min_live_rev = 0;
  } else {
    const _Some = _bind$2;
    const _v = _Some;
    min_live_rev = BigInt.asIntN(64, _v) >= BigInt.asIntN(64, 0n) ? Number(BigInt.asIntN(32, _v)) | 0 : 0;
  }
  const live_rev_seed = cur_live_rev > min_live_rev ? cur_live_rev : min_live_rev;
  const stream_ver = has_active ? _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "activeEntityVersion"), cur_ver) : cur_ver;
  const now_ms = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "nowMs"), 0n);
  const since = has_active ? _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "activeSince"), now_ms) : _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "since"), now_ms);
  const author_label_raw = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "authorLabel"), "");
  const author_label = author_label_raw.length > 0 ? author_label_raw : "agent";
  const base_body_source = has_active ? "active" : mode === "create" ? "empty" : has_base_body ? "input" : "committed";
  const initial_seq = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "initialSeq"), 0);
  const _bind$3 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "ok", _M0DTPC14json4Json4True__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "liveRevSeed", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(live_rev_seed));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "streamEntityVersion", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(stream_ver));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "since", _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(since));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "authorLabel", new _M0DTPC14json4Json6String(author_label));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "baseBodySource", new _M0DTPC14json4Json6String(base_body_source));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "lastSeq", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(initial_seq));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core32plan__agent__stream__delta__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"ok\":false,\"code\":\"block_stream_gap\",\"error\":\"Missing stream prefix\"}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const has_last_seq = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasLastSeq"), false);
  const last_seq = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "lastSeq"), 0);
  const incoming_seq = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "incomingSeq"), 0);
  if (!has_last_seq || incoming_seq !== (last_seq + 1 | 0)) {
    return "{\"ok\":false,\"code\":\"block_stream_gap\",\"error\":\"Missing stream prefix\"}";
  }
  const channel_id = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "channelId"), "");
  const block_id = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "blockId"), "");
  const entity_version = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "entityVersion"), 0);
  const prev_live_rev = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "prevLiveRev"), 0);
  const next_live_rev = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "nextLiveRev"), 1);
  const prev_body = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "prevAgentBody"), "");
  const next_body = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "nextAgentBody"), "");
  const last_kf_at = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "lastKeyframeAt"), 0n);
  const last_kf_rev = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "lastKeyframeLiveRev"), 0);
  const now_ms = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "nowMs"), 0n);
  const is_pure_suffix = _M0FP37xmatrix8hub__mbt13session__core17starts__with__str(next_body, prev_body) && next_body.length > prev_body.length;
  const since_kf_ms = Number(BigInt.asIntN(32, BigInt.asUintN(64, now_ms - last_kf_at))) | 0;
  const revs_since_kf = next_live_rev - last_kf_rev | 0;
  const keyframe_due = is_pure_suffix && (since_kf_ms >= 1000 || revs_since_kf >= 24);
  const send_full = !is_pure_suffix || keyframe_due;
  let frame;
  if (send_full) {
    frame = _M0FP37xmatrix8hub__mbt13session__core24build__state__frame__obj(channel_id, block_id, entity_version, next_live_rev, "streaming", next_body, undefined, undefined, _M0MPB3Map3getGsRPC14json4JsonE(root, "from"), _M0MPB3Map3getGsRPC14json4JsonE(root, "placement"), _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "since"));
  } else {
    const suffix = _M0FP37xmatrix8hub__mbt13session__core8sub__str(next_body, prev_body.length, next_body.length);
    frame = _M0FP37xmatrix8hub__mbt13session__core24build__state__frame__obj(channel_id, block_id, entity_version, next_live_rev, "streaming", undefined, prev_live_rev, suffix, _M0MPB3Map3getGsRPC14json4JsonE(root, "from"), _M0MPB3Map3getGsRPC14json4JsonE(root, "placement"), _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "since"));
  }
  const _bind$2 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "ok", _M0DTPC14json4Json4True__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "updateKeyframe", send_full ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "stateFrame", new _M0DTPC14json4Json6Object(frame));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core36build__streaming__state__frame__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const frame = _M0FP37xmatrix8hub__mbt13session__core24build__state__frame__obj(_M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "channelId"), ""), _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "blockId"), ""), _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "entityVersion"), 0), _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "liveRev"), 0), _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "status"), "streaming"), _M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "body"), _M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "baseLiveRev"), _M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "append"), _M0MPB3Map3getGsRPC14json4JsonE(root, "from"), _M0MPB3Map3getGsRPC14json4JsonE(root, "placement"), _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "since"));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(frame), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core37plan__agent__stream__close__pre__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"ok\":false,\"code\":\"invalid_input\",\"error\":\"Invalid close input\"}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const has_last_seq = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasLastSeq"), true);
  const streamed_text = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "streamedText"), "");
  const has_final_body = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasFinalBody"), false);
  const final_body = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "finalBody"), "");
  if (!has_last_seq && (!has_final_body || !_M0FP37xmatrix8hub__mbt13session__core17starts__with__str(final_body, _M0FP37xmatrix8hub__mbt13session__core13js__trim__end(streamed_text)))) {
    return "{\"ok\":false,\"code\":\"block_stream_prefix_mismatch\",\"error\":\"Reopen with the full current draft\"}";
  }
  const final_streamed = has_final_body ? final_body : streamed_text;
  const is_create = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "isCreate"), false);
  const stream_mode = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "streamMode"), "replace");
  const stream_base = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "streamBaseBody"), "");
  const canonical_base = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "canonicalStreamBase"), stream_base);
  const safe_local = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "safeLocalForCommit"), "");
  const human_moved = !is_create && (!(safe_local === stream_base) && !(safe_local === canonical_base));
  const merge_strategy = !human_moved ? "target" : stream_mode === "append" ? "append_local" : "three_way_merge";
  const _bind$2 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "ok", _M0DTPC14json4Json4True__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "finalStreamedText", new _M0DTPC14json4Json6String(final_streamed));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "humanMovedPastBase", human_moved ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "mergeStrategy", new _M0DTPC14json4Json6String(merge_strategy));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core35plan__agent__stream__rollback__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"nextLiveRev\":0,\"shouldHibernate\":false,\"stateFrame\":{}}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const channel_id = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "channelId"), "");
  const block_id = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "blockId"), "");
  const unpersisted = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "unpersisted"), false);
  const clients_count = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "clientsCount"), 0);
  const cur_ver = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "currentEntityVersion"), 0);
  const stream_ver = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "streamEntityVersion"), 0);
  const next_live_rev = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "nextLiveRev"), 1);
  const committed_body = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "committedBody"), "");
  if (unpersisted) {
    const frame = _M0FP37xmatrix8hub__mbt13session__core24build__state__frame__obj(channel_id, block_id, 0, next_live_rev, "abandoned", undefined, undefined, undefined, undefined, undefined, undefined);
    const _bind$2 = [];
    const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(res, "nextLiveRev", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(next_live_rev));
    const _p = clients_count === 0;
    _M0MPB3Map3setGsRPC14json4JsonE(res, "shouldHibernate", _p ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
    _M0MPB3Map3setGsRPC14json4JsonE(res, "stateFrame", new _M0DTPC14json4Json6Object(frame));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
  }
  const rollback_live_rev = cur_ver > stream_ver ? 0 : next_live_rev;
  const frame = _M0FP37xmatrix8hub__mbt13session__core24build__state__frame__obj(channel_id, block_id, cur_ver, rollback_live_rev, "persisted", committed_body, undefined, undefined, undefined, undefined, undefined);
  const _bind$2 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "nextLiveRev", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(rollback_live_rev));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "shouldHibernate", _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "stateFrame", new _M0DTPC14json4Json6Object(frame));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core25plan__flush__policy__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"commitReason\":\"pause\",\"allowTombstoneEmpty\":false,\"deferEmptyWhileEditing\":true}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const reason = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "reason"), "pause");
  const has_attachments = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasAttachments"), false);
  const has_tombstone_port = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasTombstonePort"), false);
  const allow_tombstone = !has_attachments && (has_tombstone_port && (reason === "blur" || (reason === "shortcut" || (reason === "navigate" || reason === "disconnect"))));
  const defer_empty = reason === "pause" || reason === "idle";
  const commit_reason = reason === "pause" || (reason === "blur" || reason === "shortcut") ? reason : reason === "disconnect" ? "blur" : "pause";
  const _bind$2 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "commitReason", new _M0DTPC14json4Json6String(commit_reason));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "allowTombstoneEmpty", allow_tombstone ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "deferEmptyWhileEditing", defer_empty ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core32plan__flush__commit__error__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"outcome\":\"transient_error\",\"isFailClosedConflict\":false,\"advanceEntityVersion\":false,\"nextEntityVersion\":0,\"clearSettledOpIds\":[],\"shouldRollbackDoc\":false,\"rollbackTarget\":\"\",\"errorNotice\":{\"type\":\"error\",\"code\":\"commit_failed\",\"message\":\"Failed to save block edit\"},\"delivery\":\"broadcast\",\"targetConnectionId\":\"\"}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const code_raw = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "code"), "");
  const code = code_raw.length > 0 ? code_raw : "commit_failed";
  const msg_raw = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "message"), "");
  const message = msg_raw.length > 0 ? msg_raw : "Failed to save block edit";
  const has_retryable = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasRetryable"), false);
  const retryable = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "retryable"), false);
  const has_status = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasStatus"), false);
  const status = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "status"), 0);
  const settled_ids = _M0FP37xmatrix8hub__mbt13session__core25parse__string__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "settledIds"));
  const effective_ids = _M0FP37xmatrix8hub__mbt13session__core25parse__string__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "effectiveRecoveryOpIds"));
  const is_fail_closed = code === "recovery_op_already_settled" || code === "edit_conflict_unmerged";
  const is_permanent = _M0FP37xmatrix8hub__mbt13session__core27is__permanent__flush__error(is_fail_closed, has_retryable, retryable, has_status, status);
  const outcome = is_permanent ? "permanent_error" : "transient_error";
  const has_cur_ver = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasCurrentEntityVersion"), false);
  const cur_ver = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "currentEntityVersion"), 0);
  const advance_ver = is_fail_closed && has_cur_ver;
  const clear_ids = is_fail_closed && code === "recovery_op_already_settled" ? (settled_ids.len > 0 ? settled_ids : effective_ids) : new _M0TPB5ArrayGsE([], 0);
  const epoch_unchanged = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "epochUnchanged"), false);
  const should_rollback = is_fail_closed && epoch_unchanged;
  const body = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "body"), "");
  const pre_conflict_base = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "preConflictBaseBody"), "");
  const server_current = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "serverCurrentBody"), pre_conflict_base);
  const _bind$2 = [];
  const notice = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _p = "error";
  _M0MPB3Map3setGsRPC14json4JsonE(notice, "type", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(notice, "code", new _M0DTPC14json4Json6String(code));
  _M0MPB3Map3setGsRPC14json4JsonE(notice, "message", new _M0DTPC14json4Json6String(message));
  if (settled_ids.len > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(notice, "settledRecoveryOpIds", _M0FP37xmatrix8hub__mbt13session__core13j__str__array(settled_ids));
  }
  if (is_fail_closed) {
    _M0MPB3Map3setGsRPC14json4JsonE(notice, "rejectedIncomingBody", new _M0DTPC14json4Json6String(body));
    _M0MPB3Map3setGsRPC14json4JsonE(notice, "baseBody", new _M0DTPC14json4Json6String(pre_conflict_base));
    _M0MPB3Map3setGsRPC14json4JsonE(notice, "currentBody", new _M0DTPC14json4Json6String(server_current));
  }
  const init_conn = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "initiatorConnectionId"), "");
  const last_conn = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "lastEditorConnectionId"), "");
  const target_conn = init_conn.length > 0 ? init_conn : last_conn;
  const delivery = target_conn.length > 0 ? "unicast" : !is_fail_closed ? "broadcast" : "none";
  const _bind$3 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "outcome", new _M0DTPC14json4Json6String(outcome));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "isFailClosedConflict", is_fail_closed ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "advanceEntityVersion", advance_ver ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "nextEntityVersion", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(cur_ver));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "clearSettledOpIds", _M0FP37xmatrix8hub__mbt13session__core13j__str__array(clear_ids));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "shouldRollbackDoc", should_rollback ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "rollbackTarget", new _M0DTPC14json4Json6String(server_current));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "errorNotice", new _M0DTPC14json4Json6Object(notice));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "delivery", new _M0DTPC14json4Json6String(delivery));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "targetConnectionId", new _M0DTPC14json4Json6String(target_conn));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core32should__hibernate__after__settle(clients_count, has_active_agent_stream, last_flush_outcome, dirty, unnotified_commit, after_flush) {
  if (clients_count !== 0 || has_active_agent_stream) {
    return false;
  }
  if (after_flush) {
    const still_needs_retry = last_flush_outcome === "transient_error" && (dirty || unnotified_commit);
    return !still_needs_retry;
  } else {
    return !dirty && !unnotified_commit;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core35build__channel__block__notice__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const kind = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "type"), "");
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "type", new _M0DTPC14json4Json6String(kind));
  switch (kind) {
    case "session": {
      const _p = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "channelId"), "");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", new _M0DTPC14json4Json6String(_p));
      const _p$2 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "blockId"), "");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "blockId", new _M0DTPC14json4Json6String(_p$2));
      const _p$3 = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "canEdit"), false);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "canEdit", _p$3 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "entityVersion", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(_M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "entityVersion"), 0)));
      const _p$4 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "crdtEpoch"), "");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "crdtEpoch", new _M0DTPC14json4Json6String(_p$4));
      break;
    }
    case "external_sync": {
      const _p$5 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "blockId"), "");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "blockId", new _M0DTPC14json4Json6String(_p$5));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "entityVersion", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(_M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "entityVersion"), 0)));
      const raw_author = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "authorLabel"), "");
      const _p$6 = raw_author.length > 0 ? raw_author : "external";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "authorLabel", new _M0DTPC14json4Json6String(_p$6));
      const _p$7 = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hadConflict"), false);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "hadConflict", _p$7 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
      break;
    }
    case "committed": {
      const _p$8 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "blockId"), "");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "blockId", new _M0DTPC14json4Json6String(_p$8));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "entityVersion", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(_M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "entityVersion"), 0)));
      const _p$9 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "body"), "");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "body", new _M0DTPC14json4Json6String(_p$9));
      const _p$10 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "editedAt"), "");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "editedAt", new _M0DTPC14json4Json6String(_p$10));
      const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "editedBy");
      if (_bind$3 === undefined) {
      } else {
        const _Some = _bind$3;
        const _eb = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "editedBy", new _M0DTPC14json4Json6Object(_eb));
      }
      const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "wokenInstanceIds");
      if (_bind$4 === undefined) {
      } else {
        const _Some = _bind$4;
        const _arr = _Some;
        if (_arr.len > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "wokenInstanceIds", new _M0DTPC14json4Json5Array(_arr));
        }
      }
      const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "settledRecoveryOpIds");
      if (_bind$5 === undefined) {
      } else {
        const _Some = _bind$5;
        const _arr = _Some;
        if (_arr.len > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "settledRecoveryOpIds", new _M0DTPC14json4Json5Array(_arr));
        }
      }
      break;
    }
    case "closed": {
      const _p$11 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "reason"), "deleted");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "reason", new _M0DTPC14json4Json6String(_p$11));
      break;
    }
    case "error": {
      const _p$12 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "code"), "error");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "code", new _M0DTPC14json4Json6String(_p$12));
      const _p$13 = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "message"), "");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "message", new _M0DTPC14json4Json6String(_p$13));
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core30plan__external__metadata__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"changed\":false,\"advanceVersion\":false,\"nextEntityVersion\":0,\"updateAttachments\":false,\"nextHasAttachments\":false}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const cur_ver = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "currentEntityVersion"), 0);
  const cur_att = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "currentHasAttachments"), false);
  const has_in_ver = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasInputVersion"), false);
  const in_ver = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "inputVersion"), 0);
  const has_in_att = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasInputAttachments"), false);
  const in_att = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "inputAttachments"), false);
  const adv = has_in_ver && in_ver > cur_ver;
  const upd_att = has_in_att && !(in_att === cur_att);
  const _bind$2 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _p = adv || upd_att;
  _M0MPB3Map3setGsRPC14json4JsonE(res, "changed", _p ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "advanceVersion", adv ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "nextEntityVersion", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(adv ? in_ver : cur_ver));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "updateAttachments", upd_att ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  const _p$2 = upd_att ? in_att : cur_att;
  _M0MPB3Map3setGsRPC14json4JsonE(res, "nextHasAttachments", _p$2 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core31parse__saved__pre__sync__ranges(raw) {
  const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core21SavedPreSyncTextRangeE([], 0);
  if (raw === undefined) {
  } else {
    const _Some = raw;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _items = _Array._0;
      const _bind = _items.len;
      const _bind$2 = _items.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const item = _bind$2[_];
          _L: {
            const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(item);
            let obj;
            if (_bind$3 === undefined) {
              break _L;
            } else {
              const _Some$2 = _bind$3;
              obj = _Some$2;
            }
            const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(obj, "client");
            const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(obj, "startClock");
            const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(obj, "endClock");
            const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(obj, "str");
            if (_bind$4 === undefined) {
            } else {
              const _Some$2 = _bind$4;
              const _client = _Some$2;
              if (_bind$5 === undefined) {
              } else {
                const _Some$3 = _bind$5;
                const _start_clock = _Some$3;
                if (_bind$6 === undefined) {
                } else {
                  const _Some$4 = _bind$6;
                  const _end_clock = _Some$4;
                  if (_bind$7 === undefined) {
                  } else {
                    const _Some$5 = _bind$7;
                    const _str = _Some$5;
                    _M0MPC15array5Array4pushGlE(out, new _M0TP37xmatrix8hub__mbt13session__core21SavedPreSyncTextRange(_client, _start_clock, _end_clock, _str, _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(obj, "attrs"), _M0FP37xmatrix8hub__mbt13session__core26parse__attr__mark__id__map(_M0MPB3Map3getGsRPC14json4JsonE(obj, "attrMarkIds"))));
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
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt13session__core23parse__identity__ranges(raw) {
  const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core13IdentityRangeE([], 0);
  if (raw === undefined) {
  } else {
    const _Some = raw;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _items = _Array._0;
      const _bind = _items.len;
      const _bind$2 = _items.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const item = _bind$2[_];
          _L: {
            const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(item);
            let obj;
            if (_bind$3 === undefined) {
              break _L;
            } else {
              const _Some$2 = _bind$3;
              obj = _Some$2;
            }
            const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(obj, "client");
            const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(obj, "minClock");
            const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(obj, "maxClock");
            if (_bind$4 === undefined) {
            } else {
              const _Some$2 = _bind$4;
              const _client = _Some$2;
              if (_bind$5 === undefined) {
              } else {
                const _Some$3 = _bind$5;
                const _min_clock = _Some$3;
                if (_bind$6 === undefined) {
                } else {
                  const _Some$4 = _bind$6;
                  const _max_clock = _Some$4;
                  _M0MPC15array5Array4pushGlE(out, new _M0TP37xmatrix8hub__mbt13session__core13IdentityRange(_client, _min_clock, _max_clock));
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
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt13session__core26identity__ranges__to__json(ranges) {
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = ranges.len;
  const _bind$2 = ranges.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const r = _bind$2[_];
      const _bind$3 = [];
      const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(m, "client", _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(r.client));
      _M0MPB3Map3setGsRPC14json4JsonE(m, "minClock", _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(r.min_clock));
      _M0MPB3Map3setGsRPC14json4JsonE(m, "maxClock", _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(r.max_clock));
      _M0MPC15array5Array4pushGlE(out, new _M0DTPC14json4Json6Object(m));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPC14json4Json5Array(out);
}
function _M0FP37xmatrix8hub__mbt13session__core28parse__deleted__child__tuple(raw) {
  if (raw.$tag === 5) {
    const _Array = raw;
    const _e = _Array._0;
    if (_e.len !== 5) {
      return undefined;
    }
    _L: {
      if (0 >= _e.len) {
        $panic();
      }
      const _bind = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_e.buf[0]);
      if (1 >= _e.len) {
        $panic();
      }
      const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_e.buf[1]);
      if (2 >= _e.len) {
        $panic();
      }
      const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_e.buf[2]);
      if (3 >= _e.len) {
        $panic();
      }
      const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_e.buf[3]);
      if (_bind === undefined) {
        break _L;
      } else {
        const _Some = _bind;
        const _ic = _Some;
        if (_bind$2 === undefined) {
          break _L;
        } else {
          const _Some$2 = _bind$2;
          const _ik = _Some$2;
          if (_bind$3 === undefined) {
            break _L;
          } else {
            const _Some$3 = _bind$3;
            const _lc = _Some$3;
            if (_bind$4 === undefined) {
              break _L;
            } else {
              const _Some$4 = _bind$4;
              const _lk = _Some$4;
              if (4 >= _e.len) {
                $panic();
              }
              const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core28parse__serialized__xml__node(_e.buf[4], 0);
              if (_bind$5 === undefined) {
                return undefined;
              } else {
                const _Some$5 = _bind$5;
                const _node = _Some$5;
                return new _M0TP37xmatrix8hub__mbt13session__core17DeletedChildTuple(_ic, _ik, _lc, _lk, _node);
              }
            }
          }
        }
      }
    }
    return undefined;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core34parse__deleted__child__tuples__opt(raw) {
  _L: {
    if (raw === undefined) {
      break _L;
    } else {
      const _Some = raw;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _items = _Array._0;
        const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE([], 0);
        const _bind = _items.len;
        const _bind$2 = _items.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind) {
            const item = _bind$2[_];
            const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core28parse__deleted__child__tuple(item);
            if (_bind$3 === undefined) {
            } else {
              const _Some$2 = _bind$3;
              const _t = _Some$2;
              _M0MPC15array5Array4pushGlE(out, _t);
            }
            _tmp = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return out;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core34parse__deleted__text__slice__tuple(raw) {
  if (raw.$tag === 5) {
    const _Array = raw;
    const _e = _Array._0;
    if (_e.len !== 5) {
      return undefined;
    }
    _L: {
      if (0 >= _e.len) {
        $panic();
      }
      const _bind = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_e.buf[0]);
      if (1 >= _e.len) {
        $panic();
      }
      const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_e.buf[1]);
      if (2 >= _e.len) {
        $panic();
      }
      const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_e.buf[2]);
      if (3 >= _e.len) {
        $panic();
      }
      const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core6j__str(_e.buf[3]);
      if (_bind === undefined) {
        break _L;
      } else {
        const _Some = _bind;
        const _client = _Some;
        if (_bind$2 === undefined) {
          break _L;
        } else {
          const _Some$2 = _bind$2;
          const _clock = _Some$2;
          if (_bind$3 === undefined) {
            break _L;
          } else {
            const _Some$3 = _bind$3;
            const _len = _Some$3;
            if (_bind$4 === undefined) {
              break _L;
            } else {
              const _Some$4 = _bind$4;
              const _str = _Some$4;
              if (BigInt.asIntN(64, _len) <= BigInt.asIntN(64, 0n) || _str.length === 0) {
                return undefined;
              } else {
                if (4 >= _e.len) {
                  $panic();
                }
                const _bind$5 = _e.buf[4];
                let attrs;
                if (_bind$5.$tag === 6) {
                  const _Object = _bind$5;
                  const _m = _Object._0;
                  attrs = _m;
                } else {
                  attrs = undefined;
                }
                return new _M0TP37xmatrix8hub__mbt13session__core21DeletedTextSliceTuple(_client, _clock, _len, _str, attrs);
              }
            }
          }
        }
      }
    }
    return undefined;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core40parse__deleted__text__slice__tuples__opt(raw) {
  _L: {
    if (raw === undefined) {
      break _L;
    } else {
      const _Some = raw;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _items = _Array._0;
        const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core21DeletedTextSliceTupleE([], 0);
        const _bind = _items.len;
        const _bind$2 = _items.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind) {
            const item = _bind$2[_];
            const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core34parse__deleted__text__slice__tuple(item);
            if (_bind$3 === undefined) {
            } else {
              const _Some$2 = _bind$3;
              const _t = _Some$2;
              _M0MPC15array5Array4pushGlE(out, _t);
            }
            _tmp = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return out;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core35parse__element__attr__change__tuple(raw) {
  if (raw.$tag === 5) {
    const _Array = raw;
    const _e = _Array._0;
    const n = _e.len;
    if (n !== 5 && n !== 8) {
      return undefined;
    }
    _L: {
      if (0 >= _e.len) {
        $panic();
      }
      const _bind = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_e.buf[0]);
      if (1 >= _e.len) {
        $panic();
      }
      const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_e.buf[1]);
      if (2 >= _e.len) {
        $panic();
      }
      const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core6j__str(_e.buf[2]);
      if (3 >= _e.len) {
        $panic();
      }
      const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core7j__bool(_e.buf[3]);
      if (_bind === undefined) {
        break _L;
      } else {
        const _Some = _bind;
        const _client = _Some;
        if (_bind$2 === undefined) {
          break _L;
        } else {
          const _Some$2 = _bind$2;
          const _clock = _Some$2;
          if (_bind$3 === undefined) {
            break _L;
          } else {
            const _Some$3 = _bind$3;
            const _key = _Some$3;
            if (_bind$4 === -1) {
              break _L;
            } else {
              const _Some$4 = _bind$4;
              const _present = _Some$4;
              if (_key.length === 0) {
                return undefined;
              } else {
                if (n === 8) {
                  if (5 >= _e.len) {
                    $panic();
                  }
                  const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core7j__bool(_e.buf[5]);
                  if (_bind$5 === -1) {
                    return undefined;
                  } else {
                    const _Some$5 = _bind$5;
                    const _before_present = _Some$5;
                    if (4 >= _e.len) {
                      $panic();
                    }
                    const _tmp = _e.buf[4];
                    if (6 >= _e.len) {
                      $panic();
                    }
                    const _tmp$2 = _e.buf[6];
                    if (7 >= _e.len) {
                      $panic();
                    }
                    return new _M0TP37xmatrix8hub__mbt13session__core22ElementAttrChangeTuple(_client, _clock, _key, _present, _tmp, true, _before_present, _tmp$2, _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_e.buf[7]));
                  }
                } else {
                  if (4 >= _e.len) {
                    $panic();
                  }
                  return new _M0TP37xmatrix8hub__mbt13session__core22ElementAttrChangeTuple(_client, _clock, _key, _present, _e.buf[4], false, false, _M0DTPC14json4Json4Null__, undefined);
                }
              }
            }
          }
        }
      }
    }
    return undefined;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core41parse__element__attr__change__tuples__opt(raw) {
  _L: {
    if (raw === undefined) {
      break _L;
    } else {
      const _Some = raw;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _items = _Array._0;
        const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core22ElementAttrChangeTupleE([], 0);
        const _bind = _items.len;
        const _bind$2 = _items.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind) {
            const item = _bind$2[_];
            const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core35parse__element__attr__change__tuple(item);
            if (_bind$3 === undefined) {
            } else {
              const _Some$2 = _bind$3;
              const _t = _Some$2;
              _M0MPC15array5Array4pushGlE(out, _t);
            }
            _tmp = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return out;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core28parse__format__change__tuple(raw) {
  if (raw.$tag === 5) {
    const _Array = raw;
    const _e = _Array._0;
    const n = _e.len;
    if (n !== 5 && n !== 7) {
      return undefined;
    }
    _L: {
      if (0 >= _e.len) {
        $panic();
      }
      const _bind = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_e.buf[0]);
      if (1 >= _e.len) {
        $panic();
      }
      const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_e.buf[1]);
      if (2 >= _e.len) {
        $panic();
      }
      const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core6j__i64(_e.buf[2]);
      if (3 >= _e.len) {
        $panic();
      }
      const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core6j__str(_e.buf[3]);
      if (_bind === undefined) {
        break _L;
      } else {
        const _Some = _bind;
        const _client = _Some;
        if (_bind$2 === undefined) {
          break _L;
        } else {
          const _Some$2 = _bind$2;
          const _clock = _Some$2;
          if (_bind$3 === undefined) {
            break _L;
          } else {
            const _Some$3 = _bind$3;
            const _len = _Some$3;
            if (_bind$4 === undefined) {
              break _L;
            } else {
              const _Some$4 = _bind$4;
              const _key = _Some$4;
              if (BigInt.asIntN(64, _len) <= BigInt.asIntN(64, 0n) || _key.length === 0) {
                return undefined;
              } else {
                if (n === 7) {
                  if (4 >= _e.len) {
                    $panic();
                  }
                  const _tmp = _e.buf[4];
                  if (5 >= _e.len) {
                    $panic();
                  }
                  const _tmp$2 = _e.buf[5];
                  if (6 >= _e.len) {
                    $panic();
                  }
                  return new _M0TP37xmatrix8hub__mbt13session__core17FormatChangeTuple(_client, _clock, _len, _key, _tmp, true, _tmp$2, _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_e.buf[6]));
                } else {
                  if (4 >= _e.len) {
                    $panic();
                  }
                  return new _M0TP37xmatrix8hub__mbt13session__core17FormatChangeTuple(_client, _clock, _len, _key, _e.buf[4], false, _M0DTPC14json4Json4Null__, undefined);
                }
              }
            }
          }
        }
      }
    }
    return undefined;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core34parse__format__change__tuples__opt(raw) {
  _L: {
    if (raw === undefined) {
      break _L;
    } else {
      const _Some = raw;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _items = _Array._0;
        const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17FormatChangeTupleE([], 0);
        const _bind = _items.len;
        const _bind$2 = _items.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind) {
            const item = _bind$2[_];
            const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core28parse__format__change__tuple(item);
            if (_bind$3 === undefined) {
            } else {
              const _Some$2 = _bind$3;
              const _t = _Some$2;
              _M0MPC15array5Array4pushGlE(out, _t);
            }
            _tmp = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return out;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core32build__revoked__restore__context(anchors_arr) {
  const explicit_deleted_ranges = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0);
  const explicit_deleted_text_slices = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core21DeletedTextSliceTupleE([], 0);
  const _bind = [];
  const deleted_children_by_id = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleEE(_bind, 0, 0), undefined);
  const explicit_format_changes = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17FormatChangeTupleE([], 0);
  const explicit_attr_changes = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core22ElementAttrChangeTupleE([], 0);
  const legacy_identity_ranges = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core13IdentityRangeE([], 0);
  const created_identity_ranges = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core13IdentityRangeE([], 0);
  const legacy_format_created_ranges = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core13IdentityRangeE([], 0);
  const legacy_format_deleted_ranges = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0);
  const legacy_attr_created_ranges = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core13IdentityRangeE([], 0);
  const legacy_attr_deleted_ranges = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0);
  let has_legacy_anchor = false;
  const _bind$2 = anchors_arr.len;
  const _bind$3 = anchors_arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const raw_a = _bind$3[_];
      _L: {
        const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_a);
        let a;
        if (_bind$4 === undefined) {
          break _L;
        } else {
          const _Some = _bind$4;
          a = _Some;
        }
        const anchor_client = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(a, "anchorClient"), 0n);
        const anchor_clock = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(a, "anchorClock"), 0n);
        const format_changes = _M0FP37xmatrix8hub__mbt13session__core34parse__format__change__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(a, "formatChanges"));
        const attr_changes = _M0FP37xmatrix8hub__mbt13session__core41parse__element__attr__change__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(a, "attrChanges"));
        let has_explicit_format;
        if (format_changes === undefined) {
          has_explicit_format = false;
        } else {
          const _Some = format_changes;
          const _fc = _Some;
          has_explicit_format = _fc.len > 0;
        }
        let has_explicit_attr;
        if (attr_changes === undefined) {
          has_explicit_attr = false;
        } else {
          const _Some = attr_changes;
          const _ac = _Some;
          has_explicit_attr = _ac.len > 0;
        }
        if (format_changes === undefined) {
        } else {
          const _Some = format_changes;
          const _fc_arr = _Some;
          const _bind$5 = _fc_arr.len;
          const _bind$6 = _fc_arr.buf;
          let _tmp$2 = 0;
          while (true) {
            const _$2 = _tmp$2;
            if (_$2 < _bind$5) {
              const fc = _bind$6[_$2];
              _M0MPC15array5Array4pushGlE(explicit_format_changes, fc);
              _tmp$2 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        if (attr_changes === undefined) {
        } else {
          const _Some = attr_changes;
          const _ac_arr = _Some;
          const _bind$5 = _ac_arr.len;
          const _bind$6 = _ac_arr.buf;
          let _tmp$2 = 0;
          while (true) {
            const _$2 = _tmp$2;
            if (_$2 < _bind$5) {
              const ac = _bind$6[_$2];
              _M0MPC15array5Array4pushGlE(explicit_attr_changes, ac);
              _tmp$2 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core40parse__deleted__text__slice__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(a, "deletedTextSlices"));
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _sl_arr = _Some;
          const _bind$6 = _sl_arr.len;
          const _bind$7 = _sl_arr.buf;
          let _tmp$2 = 0;
          while (true) {
            const _$2 = _tmp$2;
            if (_$2 < _bind$6) {
              const sl = _bind$7[_$2];
              _M0MPC15array5Array4pushGlE(explicit_deleted_text_slices, sl);
              _tmp$2 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core34parse__deleted__child__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(a, "deletedChildren"));
        if (_bind$6 === undefined) {
        } else {
          const _Some = _bind$6;
          const _dc_arr = _Some;
          const _bind$7 = _dc_arr.len;
          const _bind$8 = _dc_arr.buf;
          let _tmp$2 = 0;
          while (true) {
            const _$2 = _tmp$2;
            if (_$2 < _bind$7) {
              const dc = _bind$8[_$2];
              _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(deleted_children_by_id, _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(dc.item_client, dc.item_clock), dc);
              _tmp$2 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(a, "createdRange");
        let created_range;
        if (_bind$7 === undefined) {
          created_range = undefined;
        } else {
          const _Some = _bind$7;
          const _v = _Some;
          created_range = _M0FP37xmatrix8hub__mbt13session__core24parse__single__id__tuple(_v);
        }
        if (created_range === undefined) {
        } else {
          const _Some = created_range;
          const _cr = _Some;
          const range = new _M0TP37xmatrix8hub__mbt13session__core13IdentityRange(_cr.client, _cr.clock, BigInt.asUintN(64, BigInt.asUintN(64, _cr.clock + _cr.len) - 1n));
          _M0MPC15array5Array4pushGlE(created_identity_ranges, range);
          if (!has_explicit_format) {
            _M0MPC15array5Array4pushGlE(legacy_format_created_ranges, range);
          }
          if (!has_explicit_attr) {
            _M0MPC15array5Array4pushGlE(legacy_attr_created_ranges, range);
          }
        }
        const deleted_ids = _M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(a, "deletedIds"));
        if (deleted_ids === undefined) {
          has_legacy_anchor = true;
        } else {
          const _Some = deleted_ids;
          const _di_arr = _Some;
          const _bind$8 = _di_arr.len;
          const _bind$9 = _di_arr.buf;
          let _tmp$2 = 0;
          while (true) {
            const _$2 = _tmp$2;
            if (_$2 < _bind$8) {
              const d = _bind$9[_$2];
              _M0MPC15array5Array4pushGlE(explicit_deleted_ranges, d);
              if (!has_explicit_format) {
                _M0MPC15array5Array4pushGlE(legacy_format_deleted_ranges, d);
              }
              if (!has_explicit_attr) {
                _M0MPC15array5Array4pushGlE(legacy_attr_deleted_ranges, d);
              }
              _tmp$2 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(a, "startItem");
        let start_item;
        if (_bind$8 === undefined) {
          start_item = undefined;
        } else {
          const _Some = _bind$8;
          const _v = _Some;
          start_item = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
        }
        const _bind$9 = _M0MPB3Map3getGsRPC14json4JsonE(a, "endItem");
        let end_item;
        if (_bind$9 === undefined) {
          end_item = undefined;
        } else {
          const _Some = _bind$9;
          const _v = _Some;
          end_item = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
        }
        if (start_item === undefined) {
        } else {
          const _Some = start_item;
          const _si = _Some;
          if (end_item === undefined) {
          } else {
            const _Some$2 = end_item;
            const _ei = _Some$2;
            if (BigInt.asUintN(64, _si.client) === BigInt.asUintN(64, _ei.client) && BigInt.asIntN(64, _ei.clock) >= BigInt.asIntN(64, _si.clock)) {
              if (deleted_ids === undefined) {
                _M0MPC15array5Array4pushGlE(legacy_identity_ranges, new _M0TP37xmatrix8hub__mbt13session__core13IdentityRange(_si.client, _si.clock, _ei.clock));
              }
              if (created_range === undefined) {
                if (BigInt.asUintN(64, anchor_client) === BigInt.asUintN(64, _si.client)) {
                  const upper_clock = BigInt.asIntN(64, anchor_clock) > BigInt.asIntN(64, _ei.clock) ? BigInt.asUintN(64, anchor_clock - 1n) : _ei.clock;
                  const range = new _M0TP37xmatrix8hub__mbt13session__core13IdentityRange(_si.client, _si.clock, upper_clock);
                  _M0MPC15array5Array4pushGlE(created_identity_ranges, range);
                  if (!has_explicit_format) {
                    _M0MPC15array5Array4pushGlE(legacy_format_created_ranges, range);
                  }
                  if (!has_explicit_attr) {
                    _M0MPC15array5Array4pushGlE(legacy_attr_created_ranges, range);
                  }
                } else {
                  if (BigInt.asIntN(64, anchor_clock) > BigInt.asIntN(64, 0n)) {
                    const range = new _M0TP37xmatrix8hub__mbt13session__core13IdentityRange(anchor_client, 0n, BigInt.asUintN(64, anchor_clock - 1n));
                    _M0MPC15array5Array4pushGlE(created_identity_ranges, range);
                    if (!has_explicit_format) {
                      _M0MPC15array5Array4pushGlE(legacy_format_created_ranges, range);
                    }
                    if (!has_explicit_attr) {
                      _M0MPC15array5Array4pushGlE(legacy_attr_created_ranges, range);
                    }
                  }
                }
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
  const has_work = explicit_deleted_ranges.len > 0 || (explicit_format_changes.len > 0 || (explicit_attr_changes.len > 0 || (has_legacy_anchor || created_identity_ranges.len > 0)));
  return new _M0TP37xmatrix8hub__mbt13session__core21RevokedRestoreContext(has_work, has_legacy_anchor, explicit_deleted_ranges, explicit_deleted_text_slices, deleted_children_by_id, explicit_format_changes, explicit_attr_changes, legacy_identity_ranges, created_identity_ranges, legacy_format_created_ranges, legacy_format_deleted_ranges, legacy_attr_created_ranges, legacy_attr_deleted_ranges);
}
function _M0FP37xmatrix8hub__mbt13session__core28parse__restore__context__obj(obj) {
  const _bind = [];
  const deleted_children_by_id = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(obj, "deletedChildrenById");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _m = _Some;
    const _it = _M0MPB3Map5iter2GllE(_m);
    while (true) {
      const _bind$3 = _M0MPB5Iter24nextGllE(_it);
      if (_bind$3 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$3;
        const _x = _Some$2;
        const _k = _x._0;
        const _v = _x._1;
        const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core28parse__deleted__child__tuple(_v);
        if (_bind$4 === undefined) {
        } else {
          const _Some$3 = _bind$4;
          const _dc = _Some$3;
          _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(deleted_children_by_id, _k, _dc);
        }
        continue;
      }
    }
  }
  return new _M0TP37xmatrix8hub__mbt13session__core21RevokedRestoreContext(_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(obj, "hasWork"), false), _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(obj, "hasLegacyAnchor"), false), _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(obj, "explicitDeletedRanges")), new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0)), _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core40parse__deleted__text__slice__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(obj, "explicitDeletedTextSlices")), new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core21DeletedTextSliceTupleE([], 0)), deleted_children_by_id, _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core34parse__format__change__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(obj, "explicitFormatChanges")), new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17FormatChangeTupleE([], 0)), _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core41parse__element__attr__change__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(obj, "explicitAttrChanges")), new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core22ElementAttrChangeTupleE([], 0)), _M0FP37xmatrix8hub__mbt13session__core23parse__identity__ranges(_M0MPB3Map3getGsRPC14json4JsonE(obj, "legacyIdentityRanges")), _M0FP37xmatrix8hub__mbt13session__core23parse__identity__ranges(_M0MPB3Map3getGsRPC14json4JsonE(obj, "createdIdentityRanges")), _M0FP37xmatrix8hub__mbt13session__core23parse__identity__ranges(_M0MPB3Map3getGsRPC14json4JsonE(obj, "legacyFormatCreatedRanges")), _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(obj, "legacyFormatDeletedRanges")), new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0)), _M0FP37xmatrix8hub__mbt13session__core23parse__identity__ranges(_M0MPB3Map3getGsRPC14json4JsonE(obj, "legacyAttrCreatedRanges")), _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(obj, "legacyAttrDeletedRanges")), new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0)));
}
function _M0FP37xmatrix8hub__mbt13session__core31deleted__child__tuple__to__json(dc) {
  const _p = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt13session__core11j__i64__val(dc.item_client), _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(dc.item_clock), _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(dc.max_local_client), _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(dc.max_local_clock), _M0FP37xmatrix8hub__mbt13session__core31serialized__xml__node__to__json(dc.node)], 5);
  return new _M0DTPC14json4Json5Array(_p);
}
function _M0FP37xmatrix8hub__mbt13session__core28deleted__id__tuple__to__json(t) {
  const _p = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt13session__core11j__i64__val(t.client), _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(t.clock), _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(t.len)], 3);
  return new _M0DTPC14json4Json5Array(_p);
}
function _M0FP37xmatrix8hub__mbt13session__core37deleted__text__slice__tuple__to__json(sl) {
  const _tmp = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(sl.client);
  const _tmp$2 = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(sl.clock);
  const _tmp$3 = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(sl.len);
  const _p = sl.str;
  const _tmp$4 = new _M0DTPC14json4Json6String(_p);
  const _bind = sl.attrs;
  let _tmp$5;
  if (_bind === undefined) {
    _tmp$5 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind;
    const _m = _Some;
    _tmp$5 = new _M0DTPC14json4Json6Object(_m);
  }
  const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp, _tmp$2, _tmp$3, _tmp$4, _tmp$5], 5);
  return new _M0DTPC14json4Json5Array(_p$2);
}
function _M0FP37xmatrix8hub__mbt13session__core38element__attr__change__tuple__to__json(ac) {
  if (ac.has_before) {
    const _tmp = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(ac.client);
    const _tmp$2 = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(ac.clock);
    const _p = ac.key;
    const _tmp$3 = new _M0DTPC14json4Json6String(_p);
    const _p$2 = ac.after_present;
    const _tmp$4 = _p$2 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__;
    const _tmp$5 = ac.after_val;
    const _p$3 = ac.before_present;
    const _p$4 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp, _tmp$2, _tmp$3, _tmp$4, _tmp$5, _p$3 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__, ac.before_val, _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(ac.before_mark_id)], 8);
    return new _M0DTPC14json4Json5Array(_p$4);
  } else {
    const _tmp = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(ac.client);
    const _tmp$2 = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(ac.clock);
    const _p = ac.key;
    const _tmp$3 = new _M0DTPC14json4Json6String(_p);
    const _p$2 = ac.after_present;
    const _p$3 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp, _tmp$2, _tmp$3, _p$2 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__, ac.after_val], 5);
    return new _M0DTPC14json4Json5Array(_p$3);
  }
}
function _M0FP37xmatrix8hub__mbt13session__core31format__change__tuple__to__json(fc) {
  if (fc.has_before) {
    const _tmp = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(fc.client);
    const _tmp$2 = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(fc.clock);
    const _tmp$3 = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(fc.len);
    const _p = fc.key;
    const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp, _tmp$2, _tmp$3, new _M0DTPC14json4Json6String(_p), fc.after_val, fc.before_val, _M0FP37xmatrix8hub__mbt13session__core23mark__id__opt__to__json(fc.before_mark_id)], 7);
    return new _M0DTPC14json4Json5Array(_p$2);
  } else {
    const _tmp = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(fc.client);
    const _tmp$2 = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(fc.clock);
    const _tmp$3 = _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(fc.len);
    const _p = fc.key;
    const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp, _tmp$2, _tmp$3, new _M0DTPC14json4Json6String(_p), fc.after_val], 5);
    return new _M0DTPC14json4Json5Array(_p$2);
  }
}
function _M0FP37xmatrix8hub__mbt13session__core38build__revoked__restore__context__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"hasWork\":false}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "anchors");
  let anchors;
  if (_bind$2 === undefined) {
    return "{\"hasWork\":false}";
  } else {
    const _Some = _bind$2;
    anchors = _Some;
  }
  const ctx = _M0FP37xmatrix8hub__mbt13session__core32build__revoked__restore__context(anchors);
  const _bind$3 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  const _p = ctx.has_work;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "hasWork", _p ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  const _p$2 = ctx.has_legacy_anchor;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "hasLegacyAnchor", _p$2 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  const edr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$4 = ctx.explicit_deleted_ranges;
  const _bind$5 = _bind$4.len;
  const _bind$6 = _bind$4.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$5) {
      const d = _bind$6[_];
      _M0MPC15array5Array4pushGlE(edr, _M0FP37xmatrix8hub__mbt13session__core28deleted__id__tuple__to__json(d));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "explicitDeletedRanges", new _M0DTPC14json4Json5Array(edr));
  const edts = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$7 = ctx.explicit_deleted_text_slices;
  const _bind$8 = _bind$7.len;
  const _bind$9 = _bind$7.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$8) {
      const sl = _bind$9[_];
      _M0MPC15array5Array4pushGlE(edts, _M0FP37xmatrix8hub__mbt13session__core37deleted__text__slice__tuple__to__json(sl));
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "explicitDeletedTextSlices", new _M0DTPC14json4Json5Array(edts));
  const _bind$10 = [];
  const dcm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GllE(ctx.deleted_children_by_id);
  while (true) {
    const _bind$11 = _M0MPB5Iter24nextGllE(_it);
    if (_bind$11 === undefined) {
      break;
    } else {
      const _Some = _bind$11;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(dcm, _k, _M0FP37xmatrix8hub__mbt13session__core31deleted__child__tuple__to__json(_v));
      continue;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "deletedChildrenById", new _M0DTPC14json4Json6Object(dcm));
  const efc = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$11 = ctx.explicit_format_changes;
  const _bind$12 = _bind$11.len;
  const _bind$13 = _bind$11.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$12) {
      const fc = _bind$13[_];
      _M0MPC15array5Array4pushGlE(efc, _M0FP37xmatrix8hub__mbt13session__core31format__change__tuple__to__json(fc));
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "explicitFormatChanges", new _M0DTPC14json4Json5Array(efc));
  const eac = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$14 = ctx.explicit_attr_changes;
  const _bind$15 = _bind$14.len;
  const _bind$16 = _bind$14.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$15) {
      const ac = _bind$16[_];
      _M0MPC15array5Array4pushGlE(eac, _M0FP37xmatrix8hub__mbt13session__core38element__attr__change__tuple__to__json(ac));
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "explicitAttrChanges", new _M0DTPC14json4Json5Array(eac));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "legacyIdentityRanges", _M0FP37xmatrix8hub__mbt13session__core26identity__ranges__to__json(ctx.legacy_identity_ranges));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "createdIdentityRanges", _M0FP37xmatrix8hub__mbt13session__core26identity__ranges__to__json(ctx.created_identity_ranges));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "legacyFormatCreatedRanges", _M0FP37xmatrix8hub__mbt13session__core26identity__ranges__to__json(ctx.legacy_format_created_ranges));
  const lfdr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$17 = ctx.legacy_format_deleted_ranges;
  const _bind$18 = _bind$17.len;
  const _bind$19 = _bind$17.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$18) {
      const d = _bind$19[_];
      _M0MPC15array5Array4pushGlE(lfdr, _M0FP37xmatrix8hub__mbt13session__core28deleted__id__tuple__to__json(d));
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "legacyFormatDeletedRanges", new _M0DTPC14json4Json5Array(lfdr));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "legacyAttrCreatedRanges", _M0FP37xmatrix8hub__mbt13session__core26identity__ranges__to__json(ctx.legacy_attr_created_ranges));
  const ladr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$20 = ctx.legacy_attr_deleted_ranges;
  const _bind$21 = _bind$20.len;
  const _bind$22 = _bind$20.buf;
  let _tmp$6 = 0;
  while (true) {
    const _ = _tmp$6;
    if (_ < _bind$21) {
      const d = _bind$22[_];
      _M0MPC15array5Array4pushGlE(ladr, _M0FP37xmatrix8hub__mbt13session__core28deleted__id__tuple__to__json(d));
      _tmp$6 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "legacyAttrDeletedRanges", new _M0DTPC14json4Json5Array(ladr));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core30plan__excise__yjs__items__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"excisedCount\":0,\"nodeDeletes\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "targetClient");
  let target_client;
  if (_bind$2 === undefined) {
    return "{\"excisedCount\":0,\"nodeDeletes\":[]}";
  } else {
    const _Some = _bind$2;
    target_client = _Some;
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "minClock");
  let min_clock;
  if (_bind$3 === undefined) {
    return "{\"excisedCount\":0,\"nodeDeletes\":[]}";
  } else {
    const _Some = _bind$3;
    min_clock = _Some;
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(root, "maxClock");
  let max_clock;
  if (_bind$4 === undefined) {
    return "{\"excisedCount\":0,\"nodeDeletes\":[]}";
  } else {
    const _Some = _bind$4;
    max_clock = _Some;
  }
  const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "nodes");
  let nodes;
  if (_bind$5 === undefined) {
    return "{\"excisedCount\":0,\"nodeDeletes\":[]}";
  } else {
    const _Some = _bind$5;
    nodes = _Some;
  }
  let excised_count = 0;
  const node_deletes = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const node_idx = _tmp;
    if (node_idx < nodes.len) {
      _L: {
        if (node_idx < 0 || node_idx >= nodes.len) {
          $panic();
        }
        const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(nodes.buf[node_idx]);
        let node_obj;
        if (_bind$6 === undefined) {
          break _L;
        } else {
          const _Some = _bind$6;
          node_obj = _Some;
        }
        const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(node_obj, "items");
        let items;
        if (_bind$7 === undefined) {
          break _L;
        } else {
          const _Some = _bind$7;
          items = _Some;
        }
        const pre_ranges = _M0FP37xmatrix8hub__mbt13session__core31parse__saved__pre__sync__ranges(_M0MPB3Map3getGsRPC14json4JsonE(node_obj, "preRanges"));
        const has_pre = pre_ranges.len > 0;
        const spans = new _M0TPB5ArrayGUiiEE([], 0);
        let offset = 0;
        const _bind$8 = items.len;
        const _bind$9 = items.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$8) {
            const raw_it = _bind$9[_];
            _L$2: {
              const _bind$10 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_it);
              let it;
              if (_bind$10 === undefined) {
                break _L$2;
              } else {
                const _Some = _bind$10;
                it = _Some;
              }
              const deleted = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "deleted"), false);
              const countable = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "countable"), false);
              const length = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "length"), 0n);
              if (!deleted && countable) {
                const client = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "client"), 0n);
                const clock = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "clock"), 0n);
                if (BigInt.asUintN(64, client) === BigInt.asUintN(64, target_client) && BigInt.asIntN(64, length) > BigInt.asIntN(64, 0n)) {
                  const item_end = BigInt.asUintN(64, BigInt.asUintN(64, clock + length) - 1n);
                  const ov_start = BigInt.asIntN(64, clock) > BigInt.asIntN(64, min_clock) ? clock : min_clock;
                  const ov_end = BigInt.asIntN(64, item_end) < BigInt.asIntN(64, max_clock) ? item_end : max_clock;
                  if (BigInt.asIntN(64, ov_start) <= BigInt.asIntN(64, ov_end)) {
                    const slice_len = BigInt.asUintN(64, BigInt.asUintN(64, ov_end - ov_start) + 1n);
                    let is_pre_existing;
                    if (has_pre) {
                      const _bind$11 = _M0FP37xmatrix8hub__mbt13session__core29lookup__saved__deleted__slice(pre_ranges, client, ov_start, slice_len);
                      is_pre_existing = !(_bind$11 === undefined);
                    } else {
                      is_pre_existing = false;
                    }
                    if (!is_pre_existing) {
                      const span_offset = offset + (Number(BigInt.asIntN(32, BigInt.asUintN(64, ov_start - clock))) | 0) | 0;
                      const span_len = Number(BigInt.asIntN(32, slice_len)) | 0;
                      _M0MPC15array5Array4pushGlE(spans, { _0: span_offset, _1: span_len });
                      excised_count = excised_count + span_len | 0;
                    }
                  }
                }
                offset = offset + (Number(BigInt.asIntN(32, length)) | 0) | 0;
              }
              break _L$2;
            }
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (spans.len > 0) {
          const rev_spans = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          let _tmp$3 = spans.len - 1 | 0;
          while (true) {
            const i = _tmp$3;
            if (i >= 0) {
              if (i < 0 || i >= spans.len) {
                $panic();
              }
              const _bind$10 = spans.buf[i];
              const _so = _bind$10._0;
              const _sl = _bind$10._1;
              const _bind$11 = [];
              const sm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
              _M0MPB3Map3setGsRPC14json4JsonE(sm, "offset", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(_so));
              _M0MPB3Map3setGsRPC14json4JsonE(sm, "length", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(_sl));
              _M0MPC15array5Array4pushGlE(rev_spans, new _M0DTPC14json4Json6Object(sm));
              _tmp$3 = i - 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const _bind$10 = [];
          const nd = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(nd, "nodeIndex", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(node_idx));
          _M0MPB3Map3setGsRPC14json4JsonE(nd, "spans", new _M0DTPC14json4Json5Array(rev_spans));
          _M0MPC15array5Array4pushGlE(node_deletes, new _M0DTPC14json4Json6Object(nd));
        }
        break _L;
      }
      _tmp = node_idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "excisedCount", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(excised_count));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "nodeDeletes", new _M0DTPC14json4Json5Array(node_deletes));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core41subtree__belongs__solely__to__revoked__opN5checkS7350(_env, node, item_c, item_k, item_l) {
  const saw_revoked = _env._1;
  const created_ranges = _env._0;
  const kind = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(node, "kind"), "");
  if (kind === "text") {
    if (_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(node, "isExcised"), false)) {
      saw_revoked.val = true;
    }
    return _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(node, "textLen"), 1) === 0;
  }
  if (kind === "el") {
    const children = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__arr(node, "children"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    if (children.len === 0) {
      let ic;
      if (item_c === undefined) {
        ic = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(node, "itemClient");
      } else {
        const _Some = item_c;
        const _v = _Some;
        ic = _v;
      }
      let ik;
      if (item_k === undefined) {
        ik = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(node, "itemClock");
      } else {
        const _Some = item_k;
        const _v = _Some;
        ik = _v;
      }
      let il;
      if (item_l === undefined) {
        il = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(node, "itemLength"), 1n);
      } else {
        const _Some = item_l;
        il = _Some;
      }
      _L: {
        if (ic === undefined) {
          break _L;
        } else {
          const _Some = ic;
          const _c = _Some;
          if (ik === undefined) {
            break _L;
          } else {
            const _Some$2 = ik;
            const _k = _Some$2;
            if (_M0FP37xmatrix8hub__mbt13session__core31item__matches__identity__ranges(_c, _k, il, created_ranges)) {
              saw_revoked.val = true;
              return true;
            } else {
              return false;
            }
          }
        }
      }
      return false;
    }
    const _bind = children.len;
    const _bind$2 = children.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const raw_c = _bind$2[_];
        const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_c);
        let cm;
        if (_bind$3 === undefined) {
          return false;
        } else {
          const _Some = _bind$3;
          cm = _Some;
        }
        if (!_M0FP37xmatrix8hub__mbt13session__core41subtree__belongs__solely__to__revoked__opN5checkS7350(_env, cm, _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(cm, "itemClient"), _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(cm, "itemClock"), _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(cm, "itemLength"))) {
          return false;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return true;
  }
  return false;
}
function _M0FP37xmatrix8hub__mbt13session__core41subtree__belongs__solely__to__revoked__op(tree_obj, root_client, root_clock, root_length, created_ranges) {
  const saw_revoked = _M0MPC13ref3Ref3RefGbE(_M0FP37xmatrix8hub__mbt13session__core31item__matches__identity__ranges(root_client, root_clock, root_length, created_ranges));
  const _env = { _0: created_ranges, _1: saw_revoked };
  return _M0FP37xmatrix8hub__mbt13session__core41subtree__belongs__solely__to__revoked__opN5checkS7350(_env, tree_obj, root_client, root_clock, root_length) && saw_revoked.val;
}
function _M0FP37xmatrix8hub__mbt13session__core38plan__restore__dropped__children__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"insertions\":[],\"shellLiveIndices\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "context");
  let ctx_obj;
  if (_bind$2 === undefined) {
    return "{\"insertions\":[],\"shellLiveIndices\":[]}";
  } else {
    const _Some = _bind$2;
    ctx_obj = _Some;
  }
  const ctx = _M0FP37xmatrix8hub__mbt13session__core28parse__restore__context__obj(ctx_obj);
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "items");
  let raw_items;
  if (_bind$3 === undefined) {
    return "{\"insertions\":[],\"shellLiveIndices\":[]}";
  } else {
    const _Some = _bind$3;
    raw_items = _Some;
  }
  const saved_keys = _M0FP37xmatrix8hub__mbt13session__core23parse__string__set__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "savedChildKeys"));
  const _bind$4 = [];
  const saved_specs = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeEE(_bind$4, 0, 0), undefined);
  const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "savedChildSpecs");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _m = _Some;
    const _it = _M0MPB3Map5iter2GllE(_m);
    while (true) {
      const _bind$6 = _M0MPB5Iter24nextGllE(_it);
      if (_bind$6 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$6;
        const _x = _Some$2;
        const _k = _x._0;
        const _v = _x._1;
        const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core28parse__serialized__xml__node(_v, 0);
        if (_bind$7 === undefined) {
        } else {
          const _Some$3 = _bind$7;
          const _n = _Some$3;
          _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(saved_specs, _k, _n);
        }
        continue;
      }
    }
  }
  const before_sv = _M0FP37xmatrix8hub__mbt13session__core25parse__state__vector__map(_M0MPB3Map3getGsRPC14json4JsonE(root, "beforeStateVector"));
  const frame_deleted_ids = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "frameDeletedIds")), new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0));
  const item_clients = new _M0TPB5ArrayGlE([], 0);
  const item_clocks = new _M0TPB5ArrayGlE([], 0);
  const item_deleted = new _M0TPB5ArrayGbE([], 0);
  const item_is_shell = new _M0TPB5ArrayGbE([], 0);
  const live_indices = new _M0TPB5ArrayGiE([], 0);
  const shell_live_indices = new _M0TPB5ArrayGiE([], 0);
  let live_idx = 0;
  const _bind$6 = raw_items.len;
  const _bind$7 = raw_items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$6) {
      const raw_it = _bind$7[_];
      _L: {
        const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_it);
        let it;
        if (_bind$8 === undefined) {
          break _L;
        } else {
          const _Some = _bind$8;
          it = _Some;
        }
        const client = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "client"), 0n);
        const clock = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "clock"), 0n);
        const length = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "length"), 1n);
        const deleted = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "deleted"), false);
        const countable = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "countable"), false);
        let is_shell = false;
        _M0MPC15array5Array4pushGlE(item_clients, client);
        _M0MPC15array5Array4pushGlE(item_clocks, clock);
        _M0MPC15array5Array4pushGbE(item_deleted, deleted);
        _M0MPC15array5Array4pushGiE(live_indices, live_idx);
        if (!deleted && countable) {
          const key = _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(client, clock);
          const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(it, "subtree");
          if (_bind$9 === undefined) {
          } else {
            const _Some = _bind$9;
            const _sub = _Some;
            if (!_M0MPB3Map8containsGsbE(saved_keys, key) && _M0FP37xmatrix8hub__mbt13session__core41subtree__belongs__solely__to__revoked__op(_sub, client, clock, length, ctx.created_identity_ranges)) {
              is_shell = true;
              _M0MPC15array5Array4pushGiE(shell_live_indices, live_idx);
            }
          }
          live_idx = live_idx + 1 | 0;
        }
        _M0MPC15array5Array4pushGbE(item_is_shell, is_shell);
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const n = item_clients.len;
  const legacy_adj = _M0MPC15array5Array4makeGbE(n, false);
  if (ctx.has_legacy_anchor && shell_live_indices.len > 0) {
    let run_start = 0;
    while (true) {
      if (run_start < n) {
        let _tmp$2;
        const _bind$8 = run_start;
        if (_bind$8 < 0 || _bind$8 >= item_deleted.len) {
          $panic();
        }
        if (!item_deleted.buf[_bind$8]) {
          const _bind$9 = run_start;
          if (_bind$9 < 0 || _bind$9 >= item_is_shell.len) {
            $panic();
          }
          _tmp$2 = !item_is_shell.buf[_bind$9];
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          run_start = run_start + 1 | 0;
          continue;
        }
        let run_end = run_start;
        let touches_shell = false;
        while (true) {
          let _tmp$3;
          if (run_end < n) {
            let _tmp$4;
            const _bind$9 = run_end;
            if (_bind$9 < 0 || _bind$9 >= item_deleted.len) {
              $panic();
            }
            if (item_deleted.buf[_bind$9]) {
              _tmp$4 = true;
            } else {
              const _bind$10 = run_end;
              if (_bind$10 < 0 || _bind$10 >= item_is_shell.len) {
                $panic();
              }
              _tmp$4 = item_is_shell.buf[_bind$10];
            }
            _tmp$3 = _tmp$4;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            const _bind$9 = run_end;
            if (_bind$9 < 0 || _bind$9 >= item_is_shell.len) {
              $panic();
            }
            if (item_is_shell.buf[_bind$9]) {
              touches_shell = true;
            }
            run_end = run_end + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (touches_shell) {
          let _tmp$3 = run_start;
          while (true) {
            const k = _tmp$3;
            if (k < run_end) {
              if (k < 0 || k >= legacy_adj.len) {
                $panic();
              }
              legacy_adj.buf[k] = true;
              _tmp$3 = k + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        run_start = run_end;
        continue;
      } else {
        break;
      }
    }
  }
  const insertions = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < n) {
      _L: {
        if (i < 0 || i >= item_deleted.len) {
          $panic();
        }
        if (!item_deleted.buf[i]) {
          break _L;
        }
        if (i < 0 || i >= item_clients.len) {
          $panic();
        }
        const client = item_clients.buf[i];
        if (i < 0 || i >= item_clocks.len) {
          $panic();
        }
        const clock = item_clocks.buf[i];
        const key = _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(client, clock);
        const has_saved = _M0MPB3Map8containsGsbE(saved_keys, key);
        const saved_spec = _M0MPB3Map3getGsRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE(saved_specs, key);
        const recorded = _M0MPB3Map3getGsRP37xmatrix8hub__mbt13session__core17DeletedChildTupleE(ctx.deleted_children_by_id, key);
        let has_newer_local;
        if (recorded === undefined) {
          has_newer_local = false;
        } else {
          const _Some = recorded;
          const _rec = _Some;
          has_newer_local = !has_saved || _M0FP37xmatrix8hub__mbt13session__core37is__mark__created__in__current__frame(new _M0TP37xmatrix8hub__mbt13session__core11MarkIdTuple(_rec.max_local_client, _rec.max_local_clock), before_sv);
        }
        const matched_explicit = ctx.explicit_deleted_ranges.len > 0 && _M0FP37xmatrix8hub__mbt13session__core46intersect__deleted__slice__with__explicit__ids(client, clock, 1n, ctx.explicit_deleted_ranges).len > 0;
        if (i < 0 || i >= legacy_adj.len) {
          $panic();
        }
        const matched_legacy = legacy_adj.buf[i];
        if (matched_explicit || matched_legacy) {
          if (has_newer_local) {
            if (recorded === undefined) {
            } else {
              const _Some = recorded;
              const _rec = _Some;
              let merged_spec;
              if (saved_spec === undefined) {
                merged_spec = _rec.node;
              } else {
                const _Some$2 = saved_spec;
                const _ss = _Some$2;
                merged_spec = _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__node(_ss, _rec.node, before_sv, frame_deleted_ids, ctx.explicit_deleted_ranges);
              }
              const _bind$8 = [];
              const ins = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
              if (i < 0 || i >= live_indices.len) {
                $panic();
              }
              _M0MPB3Map3setGsRPC14json4JsonE(ins, "index", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(live_indices.buf[i]));
              const _p = "materialize";
              _M0MPB3Map3setGsRPC14json4JsonE(ins, "kind", new _M0DTPC14json4Json6String(_p));
              _M0MPB3Map3setGsRPC14json4JsonE(ins, "spec", _M0FP37xmatrix8hub__mbt13session__core31serialized__xml__node__to__json(merged_spec));
              _M0MPC15array5Array4pushGlE(insertions, new _M0DTPC14json4Json6Object(ins));
            }
          } else {
            _L$2: {
              _L$3: {
                if (saved_spec === undefined) {
                  break _L$3;
                } else {
                  if (frame_deleted_ids.len > 0) {
                    if (ctx.explicit_deleted_ranges.len > 0) {
                      let _tmp$3;
                      if (saved_spec === undefined) {
                        _tmp$3 = $panic();
                      } else {
                        const _p = saved_spec;
                        _tmp$3 = _p;
                      }
                      const merged_spec = _M0FP37xmatrix8hub__mbt13session__core39merge__saved__with__recorded__xml__node(_tmp$3, undefined, before_sv, frame_deleted_ids, ctx.explicit_deleted_ranges);
                      const _bind$8 = [];
                      const ins = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
                      if (i < 0 || i >= live_indices.len) {
                        $panic();
                      }
                      _M0MPB3Map3setGsRPC14json4JsonE(ins, "index", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(live_indices.buf[i]));
                      const _p = "materialize";
                      _M0MPB3Map3setGsRPC14json4JsonE(ins, "kind", new _M0DTPC14json4Json6String(_p));
                      _M0MPB3Map3setGsRPC14json4JsonE(ins, "spec", _M0FP37xmatrix8hub__mbt13session__core31serialized__xml__node__to__json(merged_spec));
                      _M0MPC15array5Array4pushGlE(insertions, new _M0DTPC14json4Json6Object(ins));
                    } else {
                      break _L$3;
                    }
                  } else {
                    break _L$3;
                  }
                }
                break _L$2;
              }
              if (has_saved) {
                const _bind$8 = [];
                const ins = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
                if (i < 0 || i >= live_indices.len) {
                  $panic();
                }
                _M0MPB3Map3setGsRPC14json4JsonE(ins, "index", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(live_indices.buf[i]));
                const _p = "clone";
                _M0MPB3Map3setGsRPC14json4JsonE(ins, "kind", new _M0DTPC14json4Json6String(_p));
                _M0MPB3Map3setGsRPC14json4JsonE(ins, "savedKey", new _M0DTPC14json4Json6String(key));
                _M0MPC15array5Array4pushGlE(insertions, new _M0DTPC14json4Json6Object(ins));
              }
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
  const rev_ins = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$3 = insertions.len - 1 | 0;
  while (true) {
    const i = _tmp$3;
    if (i >= 0) {
      if (i < 0 || i >= insertions.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGlE(rev_ins, insertions.buf[i]);
      _tmp$3 = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$8 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "insertions", new _M0DTPC14json4Json5Array(rev_ins));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "shellLiveIndices", _M0FP37xmatrix8hub__mbt13session__core13j__int__array(shell_live_indices));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core35plan__restore__element__attrs__jsonN13apply__targetS7490(_env, key, target_present, target_val) {
  const live_val = _env._4;
  const live_present = _env._3;
  const ops = _env._2;
  const el_idx = _env._1;
  const reverted_keys = _env._0;
  const cur_p = _M0MPC16option6Option10unwrap__orGbE(_M0MPB3Map3getGsbE(live_present, key), false);
  const cur_v = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(live_val, key), _M0DTPC14json4Json4Null__);
  if (target_present) {
    if (!cur_p || !_M0FP37xmatrix8hub__mbt13session__core22json__stringify__equal(cur_v, target_val)) {
      const _bind = [];
      const op = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(op, "elementIndex", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(el_idx));
      const _p = "set";
      _M0MPB3Map3setGsRPC14json4JsonE(op, "op", new _M0DTPC14json4Json6String(_p));
      _M0MPB3Map3setGsRPC14json4JsonE(op, "key", new _M0DTPC14json4Json6String(key));
      _M0MPB3Map3setGsRPC14json4JsonE(op, "value", target_val);
      _M0MPC15array5Array4pushGlE(ops, new _M0DTPC14json4Json6Object(op));
      _M0MPB3Map3setGsbE(live_present, key, true);
      _M0MPB3Map3setGsRPC14json4JsonE(live_val, key, target_val);
    }
  } else {
    if (cur_p) {
      const _bind = [];
      const op = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(op, "elementIndex", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(el_idx));
      const _p = "remove";
      _M0MPB3Map3setGsRPC14json4JsonE(op, "op", new _M0DTPC14json4Json6String(_p));
      _M0MPB3Map3setGsRPC14json4JsonE(op, "key", new _M0DTPC14json4Json6String(key));
      _M0MPC15array5Array4pushGlE(ops, new _M0DTPC14json4Json6Object(op));
      _M0MPB3Map3setGsbE(live_present, key, false);
      _M0MPB3Map3setGsRPC14json4JsonE(live_val, key, _M0DTPC14json4Json4Null__);
    }
  }
  _M0MPB3Map3setGsbE(reverted_keys, key, true);
}
function _M0FP37xmatrix8hub__mbt13session__core35plan__restore__element__attrs__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"ops\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "context");
  let ctx_obj;
  if (_bind$2 === undefined) {
    return "{\"ops\":[]}";
  } else {
    const _Some = _bind$2;
    ctx_obj = _Some;
  }
  const ctx = _M0FP37xmatrix8hub__mbt13session__core28parse__restore__context__obj(ctx_obj);
  if (ctx.explicit_attr_changes.len === 0 && (ctx.legacy_attr_created_ranges.len === 0 && ctx.legacy_attr_deleted_ranges.len === 0)) {
    return "{\"ops\":[]}";
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "elements");
  let elements;
  if (_bind$3 === undefined) {
    return "{\"ops\":[]}";
  } else {
    const _Some = _bind$3;
    elements = _Some;
  }
  const before_sv = _M0FP37xmatrix8hub__mbt13session__core25parse__state__vector__map(_M0MPB3Map3getGsRPC14json4JsonE(root, "beforeStateVector"));
  const frame_deleted_ids = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "frameDeletedIds")), new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0));
  const ops = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const el_idx = _tmp;
    if (el_idx < elements.len) {
      _L: {
        if (el_idx < 0 || el_idx >= elements.len) {
          $panic();
        }
        const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(elements.buf[el_idx]);
        let el;
        if (_bind$4 === undefined) {
          break _L;
        } else {
          const _Some = _bind$4;
          el = _Some;
        }
        const has_item = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(el, "hasItem"), false);
        const item_client = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(el, "itemClient"), 0n);
        const item_clock = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(el, "itemClock"), 0n);
        const has_saved = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(el, "hasSavedAttrs"), false);
        const _tmp$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(el, "savedAttrs");
        const _bind$5 = [];
        const saved_map = _M0MPC16option6Option10unwrap__orGlE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined));
        const _tmp$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(el, "currentAttrs");
        const _bind$6 = [];
        const cur_map = _M0MPC16option6Option10unwrap__orGlE(_tmp$3, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined));
        const _bind$7 = [];
        const live_present = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$7, 0, 0), undefined);
        const _bind$8 = [];
        const live_val = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
        const _it = _M0MPB3Map5iter2GllE(cur_map);
        while (true) {
          const _bind$9 = _M0MPB5Iter24nextGllE(_it);
          if (_bind$9 === undefined) {
            break;
          } else {
            const _Some = _bind$9;
            const _x = _Some;
            const _k = _x._0;
            const _v = _x._1;
            const _bind$10 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(_v);
            if (_bind$10 === undefined) {
            } else {
              const _Some$2 = _bind$10;
              const _cm = _Some$2;
              _M0MPB3Map3setGsbE(live_present, _k, _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(_cm, "present"), false));
              _M0MPB3Map3setGsRPC14json4JsonE(live_val, _k, _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(_cm, "value"), _M0DTPC14json4Json4Null__));
            }
            continue;
          }
        }
        const _bind$9 = [];
        const reverted_keys = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$9, 0, 0), undefined);
        const _env = { _0: reverted_keys, _1: el_idx, _2: ops, _3: live_present, _4: live_val };
        if (ctx.explicit_attr_changes.len > 0 && has_item) {
          const _bind$10 = ctx.explicit_attr_changes;
          const _bind$11 = _bind$10.len;
          const _bind$12 = _bind$10.buf;
          let _tmp$4 = 0;
          while (true) {
            const _ = _tmp$4;
            if (_ < _bind$11) {
              const ac = _bind$12[_];
              _L$2: {
                if (BigInt.asUintN(64, ac.client) !== BigInt.asUintN(64, item_client) || BigInt.asUintN(64, ac.clock) !== BigInt.asUintN(64, item_clock)) {
                  break _L$2;
                }
                const cur_p = _M0MPC16option6Option10unwrap__orGbE(_M0MPB3Map3getGsbE(live_present, ac.key), false);
                const cur_v = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(live_val, ac.key), _M0DTPC14json4Json4Null__);
                let _tmp$5;
                const _p = ac.after_present;
                if (!(cur_p === _p)) {
                  _tmp$5 = true;
                } else {
                  _tmp$5 = !_M0FP37xmatrix8hub__mbt13session__core22json__stringify__equal(cur_v, ac.after_val);
                }
                if (_tmp$5) {
                  break _L$2;
                }
                const saved_entry = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(saved_map, ac.key);
                let saved_mark;
                if (saved_entry === undefined) {
                  saved_mark = undefined;
                } else {
                  const _Some = saved_entry;
                  const _se = _Some;
                  _L$3: {
                    _L$4: {
                      const _bind$13 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(_se, "markClient");
                      const _bind$14 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(_se, "markClock");
                      if (_bind$13 === undefined) {
                        break _L$4;
                      } else {
                        const _Some$2 = _bind$13;
                        const _mc = _Some$2;
                        if (_bind$14 === undefined) {
                          break _L$4;
                        } else {
                          const _Some$3 = _bind$14;
                          const _mk = _Some$3;
                          saved_mark = new _M0TP37xmatrix8hub__mbt13session__core11MarkIdTuple(_mc, _mk);
                        }
                      }
                      break _L$3;
                    }
                    saved_mark = undefined;
                  }
                }
                const use_recorded_before = ac.has_before && (!has_saved || (_M0FP37xmatrix8hub__mbt13session__core37is__mark__created__in__current__frame(ac.before_mark_id, before_sv) || !ac.before_present && (saved_entry === undefined ? false : _M0FP37xmatrix8hub__mbt13session__core47was__mark__deleted__by__non__revoked__frame__tx(saved_mark, frame_deleted_ids, ctx.explicit_deleted_ranges))));
                if (use_recorded_before) {
                  _M0FP37xmatrix8hub__mbt13session__core35plan__restore__element__attrs__jsonN13apply__targetS7490(_env, ac.key, ac.before_present, ac.before_val);
                } else {
                  if (saved_entry === undefined) {
                    _M0FP37xmatrix8hub__mbt13session__core35plan__restore__element__attrs__jsonN13apply__targetS7490(_env, ac.key, false, _M0DTPC14json4Json4Null__);
                  } else {
                    const _Some = saved_entry;
                    const _se = _Some;
                    _M0FP37xmatrix8hub__mbt13session__core35plan__restore__element__attrs__jsonN13apply__targetS7490(_env, ac.key, true, _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(_se, "value"), _M0DTPC14json4Json4Null__));
                  }
                }
                break _L$2;
              }
              _tmp$4 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        if (has_saved && (ctx.legacy_attr_created_ranges.len > 0 || ctx.legacy_attr_deleted_ranges.len > 0)) {
          const _bind$10 = [];
          const cand_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$10, 0, 0), undefined);
          const cand_keys = new _M0TPB5ArrayGsE([], 0);
          const _it$2 = _M0MPB3Map5iter2GllE(saved_map);
          while (true) {
            const _bind$11 = _M0MPB5Iter24nextGllE(_it$2);
            if (_bind$11 === undefined) {
              break;
            } else {
              const _Some = _bind$11;
              const _x = _Some;
              const _k = _x._0;
              if (!_M0MPB3Map8containsGsbE(cand_set, _k)) {
                _M0MPB3Map3setGsbE(cand_set, _k, true);
                _M0MPC15array5Array4pushGlE(cand_keys, _k);
              }
              continue;
            }
          }
          const _it$3 = _M0MPB3Map5iter2GllE(cur_map);
          while (true) {
            const _bind$11 = _M0MPB5Iter24nextGllE(_it$3);
            if (_bind$11 === undefined) {
              break;
            } else {
              const _Some = _bind$11;
              const _x = _Some;
              const _k = _x._0;
              if (!_M0MPB3Map8containsGsbE(cand_set, _k)) {
                _M0MPB3Map3setGsbE(cand_set, _k, true);
                _M0MPC15array5Array4pushGlE(cand_keys, _k);
              }
              continue;
            }
          }
          const _bind$11 = cand_keys.len;
          const _bind$12 = cand_keys.buf;
          let _tmp$4 = 0;
          while (true) {
            const _ = _tmp$4;
            if (_ < _bind$11) {
              const key = _bind$12[_];
              _L$2: {
                if (_M0MPB3Map8containsGsbE(reverted_keys, key)) {
                  break _L$2;
                }
                const cur_obj = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(cur_map, key);
                const cur_p = _M0MPC16option6Option10unwrap__orGbE(_M0MPB3Map3getGsbE(live_present, key), false);
                const saved_entry = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(saved_map, key);
                let head_matched = false;
                if (cur_obj === undefined) {
                } else {
                  const _Some = cur_obj;
                  const _co = _Some;
                  if (_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(_co, "hasHead"), false) && !_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(_co, "headDeleted"), false)) {
                    const hc = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(_co, "headClient"), 0n);
                    const hk = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(_co, "headClock"), 0n);
                    const hl = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(_co, "headLength"), 1n);
                    if (_M0FP37xmatrix8hub__mbt13session__core31item__matches__identity__ranges(hc, hk, hl, ctx.legacy_attr_created_ranges)) {
                      head_matched = true;
                      if (saved_entry === undefined) {
                        _M0FP37xmatrix8hub__mbt13session__core35plan__restore__element__attrs__jsonN13apply__targetS7490(_env, key, false, _M0DTPC14json4Json4Null__);
                      } else {
                        const _Some$2 = saved_entry;
                        const _se = _Some$2;
                        _M0FP37xmatrix8hub__mbt13session__core35plan__restore__element__attrs__jsonN13apply__targetS7490(_env, key, true, _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(_se, "value"), _M0DTPC14json4Json4Null__));
                      }
                    }
                  }
                }
                if (head_matched) {
                  break _L$2;
                }
                if (!cur_p && ctx.legacy_attr_deleted_ranges.len > 0) {
                  if (saved_entry === undefined) {
                  } else {
                    const _Some = saved_entry;
                    const _se = _Some;
                    const _bind$13 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(_se, "markClient");
                    const _bind$14 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(_se, "markClock");
                    if (_bind$13 === undefined) {
                    } else {
                      const _Some$2 = _bind$13;
                      const _mc = _Some$2;
                      if (_bind$14 === undefined) {
                      } else {
                        const _Some$3 = _bind$14;
                        const _mk = _Some$3;
                        if (_M0FP37xmatrix8hub__mbt13session__core46intersect__deleted__slice__with__explicit__ids(_mc, _mk, 1n, ctx.legacy_attr_deleted_ranges).len > 0) {
                          _M0FP37xmatrix8hub__mbt13session__core35plan__restore__element__attrs__jsonN13apply__targetS7490(_env, key, true, _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(_se, "value"), _M0DTPC14json4Json4Null__));
                        }
                      }
                    }
                  }
                }
                break _L$2;
              }
              _tmp$4 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        break _L;
      }
      _tmp = el_idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "ops", new _M0DTPC14json4Json5Array(ops));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core37plan__restore__text__insertions__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"insertions\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "context");
  let ctx_obj;
  if (_bind$2 === undefined) {
    return "{\"insertions\":[]}";
  } else {
    const _Some = _bind$2;
    ctx_obj = _Some;
  }
  const ctx = _M0FP37xmatrix8hub__mbt13session__core28parse__restore__context__obj(ctx_obj);
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "items");
  let raw_items;
  if (_bind$3 === undefined) {
    return "{\"insertions\":[]}";
  } else {
    const _Some = _bind$3;
    raw_items = _Some;
  }
  const saved_ranges = _M0FP37xmatrix8hub__mbt13session__core31parse__saved__pre__sync__ranges(_M0MPB3Map3getGsRPC14json4JsonE(root, "savedRanges"));
  const has_pre = saved_ranges.len > 0;
  if (!has_pre && ctx.explicit_deleted_text_slices.len === 0) {
    return "{\"insertions\":[]}";
  }
  const clients = new _M0TPB5ArrayGlE([], 0);
  const clocks = new _M0TPB5ArrayGlE([], 0);
  const lengths = new _M0TPB5ArrayGlE([], 0);
  const deleted_arr = new _M0TPB5ArrayGbE([], 0);
  const offsets = new _M0TPB5ArrayGiE([], 0);
  const attrs_at_item = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind$4 = [];
  const live_active = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  let offset = 0;
  const _bind$5 = raw_items.len;
  const _bind$6 = raw_items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$5) {
      const raw_it = _bind$6[_];
      _L: {
        const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_it);
        let it;
        if (_bind$7 === undefined) {
          break _L;
        } else {
          const _Some = _bind$7;
          it = _Some;
        }
        const client = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "client"), 0n);
        const clock = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "clock"), 0n);
        const length = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "length"), 0n);
        const deleted = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "deleted"), false);
        const countable = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "countable"), false);
        if (!deleted && !countable) {
          const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(it, "fmtKey");
          if (_bind$8 === undefined) {
          } else {
            const _Some = _bind$8;
            const _fk = _Some;
            const fv = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(it, "fmtVal"), _M0DTPC14json4Json4Null__);
            if (fv.$tag === 0) {
              _M0MPB3Map6removeGsRPC14json4JsonE(live_active, _fk);
            } else {
              _M0MPB3Map3setGsRPC14json4JsonE(live_active, _fk, fv);
            }
          }
        }
        _M0MPC15array5Array4pushGlE(clients, client);
        _M0MPC15array5Array4pushGlE(clocks, clock);
        _M0MPC15array5Array4pushGlE(lengths, length);
        _M0MPC15array5Array4pushGbE(deleted_arr, deleted);
        _M0MPC15array5Array4pushGiE(offsets, offset);
        _M0MPC15array5Array4pushGlE(attrs_at_item, _M0FP37xmatrix8hub__mbt13session__core12j__copy__obj(live_active));
        if (!deleted && countable) {
          offset = offset + (Number(BigInt.asIntN(32, length)) | 0) | 0;
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const count = clients.len;
  const legacy_adj = _M0MPC15array5Array4makeGbE(count, false);
  if (has_pre && ctx.legacy_identity_ranges.len > 0) {
    let run_start = 0;
    while (true) {
      if (run_start < count) {
        const _bind$7 = run_start;
        if (_bind$7 < 0 || _bind$7 >= deleted_arr.len) {
          $panic();
        }
        if (!deleted_arr.buf[_bind$7]) {
          run_start = run_start + 1 | 0;
          continue;
        }
        let run_end = run_start;
        let touches_excised = false;
        while (true) {
          let _tmp$2;
          if (run_end < count) {
            const _bind$8 = run_end;
            if (_bind$8 < 0 || _bind$8 >= deleted_arr.len) {
              $panic();
            }
            _tmp$2 = deleted_arr.buf[_bind$8];
          } else {
            _tmp$2 = false;
          }
          if (_tmp$2) {
            const _bind$8 = run_end;
            if (_bind$8 < 0 || _bind$8 >= clients.len) {
              $panic();
            }
            const _tmp$3 = clients.buf[_bind$8];
            const _bind$9 = run_end;
            if (_bind$9 < 0 || _bind$9 >= clocks.len) {
              $panic();
            }
            const _tmp$4 = clocks.buf[_bind$9];
            const _bind$10 = run_end;
            if (_bind$10 < 0 || _bind$10 >= lengths.len) {
              $panic();
            }
            if (_M0FP37xmatrix8hub__mbt13session__core31item__matches__identity__ranges(_tmp$3, _tmp$4, lengths.buf[_bind$10], ctx.legacy_identity_ranges)) {
              touches_excised = true;
            }
            run_end = run_end + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (touches_excised) {
          let _tmp$2 = run_start;
          while (true) {
            const k = _tmp$2;
            if (k < run_end) {
              if (k < 0 || k >= legacy_adj.len) {
                $panic();
              }
              legacy_adj.buf[k] = true;
              _tmp$2 = k + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        run_start = run_end;
        continue;
      } else {
        break;
      }
    }
  }
  const insertions = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < count) {
      _L: {
        if (i < 0 || i >= deleted_arr.len) {
          $panic();
        }
        if (!deleted_arr.buf[i]) {
          break _L;
        }
        if (ctx.explicit_deleted_ranges.len > 0) {
          if (i < 0 || i >= clients.len) {
            $panic();
          }
          const _tmp$3 = clients.buf[i];
          if (i < 0 || i >= clocks.len) {
            $panic();
          }
          const _tmp$4 = clocks.buf[i];
          if (i < 0 || i >= lengths.len) {
            $panic();
          }
          const overlaps = _M0FP37xmatrix8hub__mbt13session__core46intersect__deleted__slice__with__explicit__ids(_tmp$3, _tmp$4, lengths.buf[i], ctx.explicit_deleted_ranges);
          const _bind$7 = overlaps.len;
          const _bind$8 = overlaps.buf;
          let _tmp$5 = 0;
          while (true) {
            const _ = _tmp$5;
            if (_ < _bind$7) {
              const ov = _bind$8[_];
              let _bind$9;
              if (has_pre) {
                if (i < 0 || i >= clients.len) {
                  $panic();
                }
                _bind$9 = _M0FP37xmatrix8hub__mbt13session__core29lookup__saved__deleted__slice(saved_ranges, clients.buf[i], ov.clock, ov.length);
              } else {
                _bind$9 = undefined;
              }
              let hit;
              if (_bind$9 === undefined) {
                if (ctx.explicit_deleted_text_slices.len > 0) {
                  const _tmp$6 = ctx.explicit_deleted_text_slices;
                  if (i < 0 || i >= clients.len) {
                    $panic();
                  }
                  hit = _M0FP37xmatrix8hub__mbt13session__core36lookup__anchor__deleted__text__slice(_tmp$6, clients.buf[i], ov.clock, ov.length);
                } else {
                  hit = undefined;
                }
              } else {
                const _Some = _bind$9;
                const _s = _Some;
                hit = _s;
              }
              if (hit === undefined) {
              } else {
                const _Some = hit;
                const _sl = _Some;
                if (_sl.str.length > 0) {
                  const _tmp$6 = _sl.attrs;
                  if (i < 0 || i >= attrs_at_item.len) {
                    $panic();
                  }
                  const merged_attrs = _M0FP37xmatrix8hub__mbt13session__core26merge__restore__attributes(_tmp$6, attrs_at_item.buf[i]);
                  const _bind$10 = [];
                  const ins = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
                  if (i < 0 || i >= offsets.len) {
                    $panic();
                  }
                  _M0MPB3Map3setGsRPC14json4JsonE(ins, "offset", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(offsets.buf[i]));
                  const _p = _sl.str;
                  _M0MPB3Map3setGsRPC14json4JsonE(ins, "str", new _M0DTPC14json4Json6String(_p));
                  if (merged_attrs === undefined) {
                  } else {
                    const _Some$2 = merged_attrs;
                    const _m = _Some$2;
                    _M0MPB3Map3setGsRPC14json4JsonE(ins, "attrs", new _M0DTPC14json4Json6Object(_m));
                  }
                  _M0MPC15array5Array4pushGlE(insertions, new _M0DTPC14json4Json6Object(ins));
                }
              }
              _tmp$5 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        } else {
          if (i < 0 || i >= legacy_adj.len) {
            $panic();
          }
          if (legacy_adj.buf[i]) {
            if (i < 0 || i >= clients.len) {
              $panic();
            }
            const _tmp$3 = clients.buf[i];
            if (i < 0 || i >= clocks.len) {
              $panic();
            }
            const _tmp$4 = clocks.buf[i];
            if (i < 0 || i >= lengths.len) {
              $panic();
            }
            const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core29lookup__saved__deleted__slice(saved_ranges, _tmp$3, _tmp$4, lengths.buf[i]);
            if (_bind$7 === undefined) {
            } else {
              const _Some = _bind$7;
              const _sl = _Some;
              if (_sl.str.length > 0) {
                const _tmp$5 = _sl.attrs;
                if (i < 0 || i >= attrs_at_item.len) {
                  $panic();
                }
                const merged_attrs = _M0FP37xmatrix8hub__mbt13session__core26merge__restore__attributes(_tmp$5, attrs_at_item.buf[i]);
                const _bind$8 = [];
                const ins = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
                if (i < 0 || i >= offsets.len) {
                  $panic();
                }
                _M0MPB3Map3setGsRPC14json4JsonE(ins, "offset", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(offsets.buf[i]));
                const _p = _sl.str;
                _M0MPB3Map3setGsRPC14json4JsonE(ins, "str", new _M0DTPC14json4Json6String(_p));
                if (merged_attrs === undefined) {
                } else {
                  const _Some$2 = merged_attrs;
                  const _m = _Some$2;
                  _M0MPB3Map3setGsRPC14json4JsonE(ins, "attrs", new _M0DTPC14json4Json6Object(_m));
                }
                _M0MPC15array5Array4pushGlE(insertions, new _M0DTPC14json4Json6Object(ins));
              }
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
  const rev_ins = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$3 = insertions.len - 1 | 0;
  while (true) {
    const i = _tmp$3;
    if (i >= 0) {
      if (i < 0 || i >= insertions.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGlE(rev_ins, insertions.buf[i]);
      _tmp$3 = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$7 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "insertions", new _M0DTPC14json4Json5Array(rev_ins));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core34plan__restore__text__formats__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"formatReverts\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "context");
  let ctx_obj;
  if (_bind$2 === undefined) {
    return "{\"formatReverts\":[]}";
  } else {
    const _Some = _bind$2;
    ctx_obj = _Some;
  }
  const ctx = _M0FP37xmatrix8hub__mbt13session__core28parse__restore__context__obj(ctx_obj);
  const saved_ranges = _M0FP37xmatrix8hub__mbt13session__core31parse__saved__pre__sync__ranges(_M0MPB3Map3getGsRPC14json4JsonE(root, "savedRanges"));
  const has_pre = saved_ranges.len > 0;
  if (ctx.explicit_format_changes.len === 0 && !(has_pre && (ctx.legacy_format_created_ranges.len > 0 || ctx.legacy_format_deleted_ranges.len > 0))) {
    return "{\"formatReverts\":[]}";
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "items");
  let raw_items;
  if (_bind$3 === undefined) {
    return "{\"formatReverts\":[]}";
  } else {
    const _Some = _bind$3;
    raw_items = _Some;
  }
  const before_sv = _M0FP37xmatrix8hub__mbt13session__core25parse__state__vector__map(_M0MPB3Map3getGsRPC14json4JsonE(root, "beforeStateVector"));
  const frame_deleted_ids = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "frameDeletedIds")), new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0));
  const format_reverts = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$4 = [];
  const post_active_attrs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  const _bind$5 = [];
  const active_format_from_revoked = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$5, 0, 0), undefined);
  let post_offset = 0;
  const _bind$6 = raw_items.len;
  const _bind$7 = raw_items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$6) {
      const raw_it = _bind$7[_];
      _L: {
        const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_it);
        let it;
        if (_bind$8 === undefined) {
          break _L;
        } else {
          const _Some = _bind$8;
          it = _Some;
        }
        const client = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "client"), 0n);
        const clock = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "clock"), 0n);
        const length = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "length"), 0n);
        const deleted = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "deleted"), false);
        const countable = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "countable"), false);
        if (!deleted && !countable) {
          const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(it, "fmtKey");
          if (_bind$9 === undefined) {
          } else {
            const _Some = _bind$9;
            const _key = _Some;
            const is_revoked_mark = _M0FP37xmatrix8hub__mbt13session__core31item__matches__identity__ranges(client, clock, length, ctx.legacy_format_created_ranges);
            const fv = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(it, "fmtVal"), _M0DTPC14json4Json4Null__);
            if (fv.$tag === 0) {
              _M0MPB3Map6removeGsRPC14json4JsonE(post_active_attrs, _key);
            } else {
              _M0MPB3Map3setGsRPC14json4JsonE(post_active_attrs, _key, fv);
            }
            _M0MPB3Map3setGsbE(active_format_from_revoked, _key, is_revoked_mark);
          }
        } else {
          if (deleted && !countable) {
            const is_revoked_boundary = _M0FP37xmatrix8hub__mbt13session__core31item__matches__identity__ranges(client, clock, length, ctx.legacy_format_created_ranges) || ctx.legacy_format_deleted_ranges.len > 0 && _M0FP37xmatrix8hub__mbt13session__core46intersect__deleted__slice__with__explicit__ids(client, clock, 1n, ctx.legacy_format_deleted_ranges).len > 0;
            if (is_revoked_boundary) {
              _M0MPB3Map5clearGsbE(active_format_from_revoked);
            }
          } else {
            if (!deleted && countable) {
              if (ctx.explicit_format_changes.len > 0) {
                const item_end = BigInt.asUintN(64, BigInt.asUintN(64, clock + length) - 1n);
                const _bind$9 = ctx.explicit_format_changes;
                const _bind$10 = _bind$9.len;
                const _bind$11 = _bind$9.buf;
                let _tmp$2 = 0;
                while (true) {
                  const _$2 = _tmp$2;
                  if (_$2 < _bind$10) {
                    const fc = _bind$11[_$2];
                    _L$2: {
                      if (BigInt.asUintN(64, fc.client) !== BigInt.asUintN(64, client)) {
                        break _L$2;
                      }
                      const _p = fc.clock;
                      const ov_start = BigInt.asIntN(64, clock) > BigInt.asIntN(64, _p) ? clock : _p;
                      const _p$2 = BigInt.asUintN(64, BigInt.asUintN(64, fc.clock + fc.len) - 1n);
                      const ov_end = BigInt.asIntN(64, item_end) < BigInt.asIntN(64, _p$2) ? item_end : _p$2;
                      if (BigInt.asIntN(64, ov_start) > BigInt.asIntN(64, ov_end)) {
                        break _L$2;
                      }
                      const sub_len = BigInt.asUintN(64, BigInt.asUintN(64, ov_end - ov_start) + 1n);
                      const pre_slice = has_pre ? _M0FP37xmatrix8hub__mbt13session__core29lookup__saved__deleted__slice(saved_ranges, client, ov_start, sub_len) : undefined;
                      let pre_mark;
                      if (pre_slice === undefined) {
                        pre_mark = undefined;
                      } else {
                        const _Some = pre_slice;
                        const _ps = _Some;
                        const _bind$12 = _ps.attr_mark_ids;
                        if (_bind$12 === undefined) {
                          pre_mark = undefined;
                        } else {
                          const _Some$2 = _bind$12;
                          const _m = _Some$2;
                          pre_mark = _M0MPB3Map3getGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(_m, fc.key);
                        }
                      }
                      const _bind$12 = fc.before_val;
                      let is_recorded_null;
                      if (_bind$12.$tag === 0) {
                        is_recorded_null = true;
                      } else {
                        is_recorded_null = false;
                      }
                      let target_before_opt;
                      _L$3: {
                        _L$4: {
                          if (fc.has_before) {
                            _L$5: {
                              if (pre_slice === undefined) {
                                break _L$5;
                              } else {
                                if (_M0FP37xmatrix8hub__mbt13session__core37is__mark__created__in__current__frame(fc.before_mark_id, before_sv)) {
                                  break _L$5;
                                } else {
                                  if (is_recorded_null) {
                                    if (_M0FP37xmatrix8hub__mbt13session__core47was__mark__deleted__by__non__revoked__frame__tx(pre_mark, frame_deleted_ids, ctx.explicit_deleted_ranges)) {
                                      break _L$5;
                                    } else {
                                      break _L$4;
                                    }
                                  } else {
                                    break _L$4;
                                  }
                                }
                              }
                            }
                            target_before_opt = fc.before_val;
                          } else {
                            break _L$4;
                          }
                          break _L$3;
                        }
                        if (pre_slice === undefined) {
                          target_before_opt = undefined;
                        } else {
                          const _Some = pre_slice;
                          const _ps = _Some;
                          const _bind$13 = _ps.attrs;
                          if (_bind$13 === undefined) {
                            target_before_opt = _M0DTPC14json4Json4Null__;
                          } else {
                            const _Some$2 = _bind$13;
                            const _am = _Some$2;
                            target_before_opt = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(_am, fc.key), _M0DTPC14json4Json4Null__);
                          }
                        }
                      }
                      if (target_before_opt === undefined) {
                      } else {
                        const _Some = target_before_opt;
                        const _target_before = _Some;
                        const current_val = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(post_active_attrs, fc.key), _M0DTPC14json4Json4Null__);
                        if (_M0FP37xmatrix8hub__mbt13session__core22json__stringify__equal(current_val, fc.after_val) && !_M0FP37xmatrix8hub__mbt13session__core22json__stringify__equal(_target_before, current_val)) {
                          const _bind$13 = [];
                          const am = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$13, 0, 0), undefined);
                          _M0MPB3Map3setGsRPC14json4JsonE(am, fc.key, _target_before);
                          const _bind$14 = [];
                          const rev = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$14, 0, 0), undefined);
                          _M0MPB3Map3setGsRPC14json4JsonE(rev, "offset", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(post_offset + (Number(BigInt.asIntN(32, BigInt.asUintN(64, ov_start - clock))) | 0) | 0));
                          _M0MPB3Map3setGsRPC14json4JsonE(rev, "length", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(Number(BigInt.asIntN(32, sub_len)) | 0));
                          _M0MPB3Map3setGsRPC14json4JsonE(rev, "attrs", new _M0DTPC14json4Json6Object(am));
                          _M0MPC15array5Array4pushGlE(format_reverts, new _M0DTPC14json4Json6Object(rev));
                        }
                      }
                      break _L$2;
                    }
                    _tmp$2 = _$2 + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
              }
              if (has_pre && (ctx.legacy_format_created_ranges.len > 0 || ctx.legacy_format_deleted_ranges.len > 0)) {
                const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core29lookup__saved__deleted__slice(saved_ranges, client, clock, length);
                if (_bind$9 === undefined) {
                } else {
                  const _Some = _bind$9;
                  const _pre_slice = _Some;
                  const _bind$10 = [];
                  const patch_attrs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
                  let needs_revert = false;
                  const _it = _M0MPB3Map5iter2GsbE(active_format_from_revoked);
                  while (true) {
                    const _bind$11 = _M0MPB5Iter24nextGsbE(_it);
                    if (_bind$11 === undefined) {
                      break;
                    } else {
                      const _Some$2 = _bind$11;
                      const _x = _Some$2;
                      const _key = _x._0;
                      const _owned_by_revoked = _x._1;
                      if (!_owned_by_revoked) {
                        continue;
                      }
                      const _bind$12 = _pre_slice.attrs;
                      let before_val;
                      if (_bind$12 === undefined) {
                        before_val = _M0DTPC14json4Json4Null__;
                      } else {
                        const _Some$3 = _bind$12;
                        const _am = _Some$3;
                        before_val = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(_am, _key), _M0DTPC14json4Json4Null__);
                      }
                      const after_val = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(post_active_attrs, _key), _M0DTPC14json4Json4Null__);
                      if (!_M0FP37xmatrix8hub__mbt13session__core22json__stringify__equal(before_val, after_val)) {
                        _M0MPB3Map3setGsRPC14json4JsonE(patch_attrs, _key, before_val);
                        needs_revert = true;
                      }
                      continue;
                    }
                  }
                  if (ctx.legacy_format_deleted_ranges.len > 0) {
                    const _bind$11 = _pre_slice.attr_mark_ids;
                    if (_bind$11 === undefined) {
                    } else {
                      const _Some$2 = _bind$11;
                      const _mark_ids = _Some$2;
                      const _it$2 = _M0MPB3Map5iter2GllE(_mark_ids);
                      while (true) {
                        const _bind$12 = _M0MPB5Iter24nextGllE(_it$2);
                        if (_bind$12 === undefined) {
                          break;
                        } else {
                          const _Some$3 = _bind$12;
                          const _x = _Some$3;
                          const _key = _x._0;
                          const _mid = _x._1;
                          if (_M0MPB3Map8containsGsRPC14json4JsonE(patch_attrs, _key)) {
                            continue;
                          }
                          if (_M0FP37xmatrix8hub__mbt13session__core46intersect__deleted__slice__with__explicit__ids(_mid.client, _mid.clock, 1n, ctx.legacy_format_deleted_ranges).len === 0) {
                            continue;
                          }
                          const _bind$13 = _pre_slice.attrs;
                          let before_val;
                          if (_bind$13 === undefined) {
                            before_val = _M0DTPC14json4Json4Null__;
                          } else {
                            const _Some$4 = _bind$13;
                            const _am = _Some$4;
                            before_val = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(_am, _key), _M0DTPC14json4Json4Null__);
                          }
                          const after_val = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(post_active_attrs, _key), _M0DTPC14json4Json4Null__);
                          if (!_M0FP37xmatrix8hub__mbt13session__core22json__stringify__equal(before_val, after_val)) {
                            _M0MPB3Map3setGsRPC14json4JsonE(patch_attrs, _key, before_val);
                            needs_revert = true;
                          }
                          continue;
                        }
                      }
                    }
                  }
                  if (needs_revert) {
                    const _bind$11 = [];
                    const rev = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
                    _M0MPB3Map3setGsRPC14json4JsonE(rev, "offset", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(post_offset));
                    _M0MPB3Map3setGsRPC14json4JsonE(rev, "length", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(Number(BigInt.asIntN(32, length)) | 0));
                    _M0MPB3Map3setGsRPC14json4JsonE(rev, "attrs", new _M0DTPC14json4Json6Object(patch_attrs));
                    _M0MPC15array5Array4pushGlE(format_reverts, new _M0DTPC14json4Json6Object(rev));
                  }
                }
              }
              post_offset = post_offset + (Number(BigInt.asIntN(32, length)) | 0) | 0;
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
  const _bind$8 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "formatReverts", new _M0DTPC14json4Json5Array(format_reverts));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core26has__live__item__in__range(live_item_ranges, range) {
  const min_clock = range.clock;
  const max_clock = BigInt.asUintN(64, BigInt.asUintN(64, range.clock + range.len) - 1n);
  const _bind = live_item_ranges.len;
  const _bind$2 = live_item_ranges.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      const item_end = BigInt.asUintN(64, BigInt.asUintN(64, item.clock + item.len) - 1n);
      if (BigInt.asUintN(64, item.client) === BigInt.asUintN(64, range.client) && (BigInt.asIntN(64, item.clock) <= BigInt.asIntN(64, max_clock) && BigInt.asIntN(64, item_end) >= BigInt.asIntN(64, min_clock))) {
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
function _M0FP37xmatrix8hub__mbt13session__core37has__live__format__changes__in__nodes(text_nodes, format_changes) {
  if (format_changes.len === 0) {
    return false;
  }
  const _bind = format_changes.len;
  const _bind$2 = format_changes.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const fc = _bind$2[_];
      const target_json = _M0MPC14json4Json17stringify_2einner(fc.after_val, false, 0, undefined);
      const fc_end = BigInt.asUintN(64, BigInt.asUintN(64, fc.clock + fc.len) - 1n);
      let matched_chars = 0n;
      const _bind$3 = text_nodes.len;
      const _bind$4 = text_nodes.buf;
      let _tmp$2 = 0;
      while (true) {
        const _$2 = _tmp$2;
        if (_$2 < _bind$3) {
          const items = _bind$4[_$2];
          const _bind$5 = [];
          const active_attrs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
          const _bind$6 = items.len;
          const _bind$7 = items.buf;
          let _tmp$3 = 0;
          while (true) {
            const _$3 = _tmp$3;
            if (_$3 < _bind$6) {
              const raw_it = _bind$7[_$3];
              _L: {
                const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_it);
                let it;
                if (_bind$8 === undefined) {
                  break _L;
                } else {
                  const _Some = _bind$8;
                  it = _Some;
                }
                const deleted = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "deleted"), false);
                const countable = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "countable"), false);
                if (!deleted && !countable) {
                  const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(it, "fmtKey");
                  if (_bind$9 === undefined) {
                  } else {
                    const _Some = _bind$9;
                    const _fk = _Some;
                    const fv = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(it, "fmtVal"), _M0DTPC14json4Json4Null__);
                    if (fv.$tag === 0) {
                      _M0MPB3Map6removeGsRPC14json4JsonE(active_attrs, _fk);
                    } else {
                      _M0MPB3Map3setGsRPC14json4JsonE(active_attrs, _fk, fv);
                    }
                  }
                }
                if (!deleted && countable) {
                  const client = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "client"), 0n);
                  const clock = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "clock"), 0n);
                  const length = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "length"), 0n);
                  if (BigInt.asUintN(64, client) === BigInt.asUintN(64, fc.client) && BigInt.asIntN(64, length) > BigInt.asIntN(64, 0n)) {
                    const _p = fc.clock;
                    const ov_start = BigInt.asIntN(64, clock) > BigInt.asIntN(64, _p) ? clock : _p;
                    const _p$2 = BigInt.asUintN(64, BigInt.asUintN(64, clock + length) - 1n);
                    const ov_end = BigInt.asIntN(64, _p$2) < BigInt.asIntN(64, fc_end) ? _p$2 : fc_end;
                    if (BigInt.asIntN(64, ov_start) <= BigInt.asIntN(64, ov_end)) {
                      const cur_val = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(active_attrs, fc.key), _M0DTPC14json4Json4Null__);
                      const _p$3 = _M0MPC14json4Json17stringify_2einner(cur_val, false, 0, undefined);
                      if (!(_p$3 === target_json)) {
                        return false;
                      }
                      matched_chars = BigInt.asUintN(64, matched_chars + BigInt.asUintN(64, BigInt.asUintN(64, ov_end - ov_start) + 1n));
                    }
                  }
                }
                break _L;
              }
              _tmp$3 = _$3 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          _tmp$2 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (BigInt.asIntN(64, matched_chars) < BigInt.asIntN(64, fc.len)) {
        return false;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8hub__mbt13session__core42has__live__element__attr__changes__in__map(elements_by_id, attr_changes) {
  if (attr_changes.len === 0) {
    return false;
  }
  const _bind = attr_changes.len;
  const _bind$2 = attr_changes.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const ac = _bind$2[_];
      _L: {
        const _bind$3 = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(elements_by_id, _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(ac.client, ac.clock));
        let el_attrs;
        if (_bind$3 === undefined) {
          return false;
        } else {
          const _Some = _bind$3;
          el_attrs = _Some;
        }
        const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(el_attrs, ac.key);
        let cur;
        if (_bind$4 === undefined) {
          if (ac.after_present) {
            return false;
          }
          if (!_M0FP37xmatrix8hub__mbt13session__core22json__stringify__equal(_M0DTPC14json4Json4Null__, ac.after_val)) {
            return false;
          }
          break _L;
        } else {
          const _Some = _bind$4;
          cur = _Some;
        }
        const cur_present = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(cur, "present"), false);
        const cur_val = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(cur, "value"), _M0DTPC14json4Json4Null__);
        let _tmp$2;
        const _p = ac.after_present;
        if (!(cur_present === _p)) {
          _tmp$2 = true;
        } else {
          _tmp$2 = !_M0FP37xmatrix8hub__mbt13session__core22json__stringify__equal(cur_val, ac.after_val);
        }
        if (_tmp$2) {
          return false;
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8hub__mbt13session__core34classify__yjs__recovery__ops__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"live\":[],\"invalidated\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "entries");
  let entries;
  if (_bind$2 === undefined) {
    return "{\"live\":[],\"invalidated\":[]}";
  } else {
    const _Some = _bind$2;
    entries = _Some;
  }
  const live_container_items = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "liveContainerItems")), new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0));
  const live_text_nodes = new _M0TPB5ArrayGRPB5ArrayGRPC14json4JsonEE([], 0);
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "liveTextNodes");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _nodes = _Some;
    const _bind$4 = _nodes.len;
    const _bind$5 = _nodes.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$4) {
        const n = _bind$5[_];
        const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core6j__arr(n);
        if (_bind$6 === undefined) {
        } else {
          const _Some$2 = _bind$6;
          const _items = _Some$2;
          _M0MPC15array5Array4pushGlE(live_text_nodes, _items);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$4 = [];
  const live_elements = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind$4, 0, 0), undefined);
  const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "liveElementAttrs");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _m = _Some;
    const _it = _M0MPB3Map5iter2GllE(_m);
    while (true) {
      const _bind$6 = _M0MPB5Iter24nextGllE(_it);
      if (_bind$6 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$6;
        const _x = _Some$2;
        const _k = _x._0;
        const _v = _x._1;
        const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(_v);
        if (_bind$7 === undefined) {
        } else {
          const _Some$3 = _bind$7;
          const _attrs = _Some$3;
          _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(live_elements, _k, _attrs);
        }
        continue;
      }
    }
  }
  const live = new _M0TPB5ArrayGsE([], 0);
  const invalidated = new _M0TPB5ArrayGsE([], 0);
  const _bind$6 = entries.len;
  const _bind$7 = entries.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$6) {
      const raw_e = _bind$7[_];
      _L: {
        const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_e);
        let e;
        if (_bind$8 === undefined) {
          break _L;
        } else {
          const _Some = _bind$8;
          e = _Some;
        }
        const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(e, "opId");
        let op_id;
        if (_bind$9 === undefined) {
          break _L;
        } else {
          const _Some = _bind$9;
          const _s = _Some;
          if (_s.length > 0) {
            op_id = _s;
          } else {
            break _L;
          }
        }
        if (_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(e, "revoked"), false)) {
          _M0MPC15array5Array4pushGlE(invalidated, op_id);
          break _L;
        }
        const _bind$10 = _M0MPB3Map3getGsRPC14json4JsonE(e, "createdRange");
        let created_range;
        if (_bind$10 === undefined) {
          created_range = undefined;
        } else {
          const _Some = _bind$10;
          const _v = _Some;
          created_range = _M0FP37xmatrix8hub__mbt13session__core24parse__single__id__tuple(_v);
        }
        const format_changes = _M0FP37xmatrix8hub__mbt13session__core34parse__format__change__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(e, "formatChanges"));
        const attr_changes = _M0FP37xmatrix8hub__mbt13session__core41parse__element__attr__change__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(e, "attrChanges"));
        const text = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(e, "text"), "");
        if (text.length === 0) {
          let ok_created;
          if (created_range === undefined) {
            ok_created = false;
          } else {
            const _Some = created_range;
            const _cr = _Some;
            ok_created = _M0FP37xmatrix8hub__mbt13session__core26has__live__item__in__range(live_container_items, _cr);
          }
          let ok_fmt;
          if (format_changes === undefined) {
            ok_fmt = false;
          } else {
            const _Some = format_changes;
            const _fc = _Some;
            ok_fmt = _fc.len > 0 && _M0FP37xmatrix8hub__mbt13session__core37has__live__format__changes__in__nodes(live_text_nodes, _fc);
          }
          let ok_attr;
          if (attr_changes === undefined) {
            ok_attr = false;
          } else {
            const _Some = attr_changes;
            const _ac = _Some;
            ok_attr = _ac.len > 0 && _M0FP37xmatrix8hub__mbt13session__core42has__live__element__attr__changes__in__map(live_elements, _ac);
          }
          if (ok_created || (ok_fmt || ok_attr)) {
            _M0MPC15array5Array4pushGlE(live, op_id);
          } else {
            _M0MPC15array5Array4pushGlE(invalidated, op_id);
          }
          break _L;
        }
        if (!_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(e, "hasAnchors"), false)) {
          _M0MPC15array5Array4pushGlE(invalidated, op_id);
          break _L;
        }
        const _bind$11 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(e, "liveText");
        if (_bind$11 === undefined) {
          _M0MPC15array5Array4pushGlE(invalidated, op_id);
        } else {
          const _Some = _bind$11;
          const _live_text = _Some;
          let fmt_ok;
          if (format_changes === undefined) {
            fmt_ok = true;
          } else {
            const _Some$2 = format_changes;
            const _fc = _Some$2;
            fmt_ok = _fc.len === 0 || _M0FP37xmatrix8hub__mbt13session__core37has__live__format__changes__in__nodes(live_text_nodes, _fc);
          }
          let attr_ok;
          if (attr_changes === undefined) {
            attr_ok = true;
          } else {
            const _Some$2 = attr_changes;
            const _ac = _Some$2;
            attr_ok = _ac.len === 0 || _M0FP37xmatrix8hub__mbt13session__core42has__live__element__attr__changes__in__map(live_elements, _ac);
          }
          if (_live_text === text && (fmt_ok && attr_ok)) {
            _M0MPC15array5Array4pushGlE(live, op_id);
          } else {
            _M0MPC15array5Array4pushGlE(invalidated, op_id);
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
  const _bind$8 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "live", _M0FP37xmatrix8hub__mbt13session__core13j__str__array(live));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "invalidated", _M0FP37xmatrix8hub__mbt13session__core13j__str__array(invalidated));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core38collect__live__recovery__op__ids__jsonN11add__mergedS7958(_env, id) {
  const merged_seen = _env._2;
  const merged = _env._1;
  const blocked = _env._0;
  if (!_M0MPB3Map8containsGsbE(blocked, id) && !_M0MPB3Map8containsGsbE(merged_seen, id)) {
    _M0MPB3Map3setGsbE(merged_seen, id, true);
    _M0MPC15array5Array4pushGlE(merged, id);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core38collect__live__recovery__op__ids__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"opIds\":[],\"pendingFlushRecoveryOps\":null}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const body = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(root, "body"), "");
  const _bind$2 = [];
  const blocked = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core25parse__string__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "invalidatedYjsOpIds"));
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$4) {
      const id = _bind$5[_];
      _M0MPB3Map3setGsbE(blocked, id, true);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core25parse__string__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "revokedYjsOpIds"));
  const _bind$7 = _bind$6.len;
  const _bind$8 = _bind$6.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$7) {
      const id = _bind$8[_];
      _M0MPB3Map3setGsbE(blocked, id, true);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$9 = [];
  const merged_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$9, 0, 0), undefined);
  const merged = new _M0TPB5ArrayGsE([], 0);
  const _env = { _0: blocked, _1: merged, _2: merged_seen };
  const _bind$10 = _M0FP37xmatrix8hub__mbt13session__core25parse__string__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "liveYjsOpIds"));
  const _bind$11 = _bind$10.len;
  const _bind$12 = _bind$10.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$11) {
      const id = _bind$12[_];
      _M0FP37xmatrix8hub__mbt13session__core38collect__live__recovery__op__ids__jsonN11add__mergedS7958(_env, id);
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const has_explicit = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasExplicit"), false);
  let next_pending;
  if (has_explicit) {
    const _bind$13 = [];
    const norm_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$13, 0, 0), undefined);
    const norm = new _M0TPB5ArrayGsE([], 0);
    const _bind$14 = _M0FP37xmatrix8hub__mbt13session__core25parse__string__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "explicitRecoveryOpIds"));
    const _bind$15 = _bind$14.len;
    const _bind$16 = _bind$14.buf;
    let _tmp$4 = 0;
    while (true) {
      const _ = _tmp$4;
      if (_ < _bind$15) {
        const raw_id = _bind$16[_];
        const trimmed = _M0FP37xmatrix8hub__mbt13session__core8js__trim(raw_id);
        if (trimmed.length > 0 && !_M0MPB3Map8containsGsbE(blocked, trimmed)) {
          _M0FP37xmatrix8hub__mbt13session__core38collect__live__recovery__op__ids__jsonN11add__mergedS7958(_env, trimmed);
          if (!_M0MPB3Map8containsGsbE(norm_seen, trimmed)) {
            _M0MPB3Map3setGsbE(norm_seen, trimmed, true);
            _M0MPC15array5Array4pushGlE(norm, trimmed);
          }
        }
        _tmp$4 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (norm.len > 0) {
      const _bind$17 = [];
      const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$17, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(m, "body", new _M0DTPC14json4Json6String(body));
      _M0MPB3Map3setGsRPC14json4JsonE(m, "opIds", _M0FP37xmatrix8hub__mbt13session__core13j__str__array(norm));
      next_pending = new _M0DTPC14json4Json6Object(m);
    } else {
      next_pending = _M0DTPC14json4Json4Null__;
    }
  } else {
    const _bind$13 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "pendingFlushRecoveryOps");
    if (_bind$13 === undefined) {
      next_pending = _M0DTPC14json4Json4Null__;
    } else {
      const _Some = _bind$13;
      const _po = _Some;
      if (_M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(_po, "body"), "") === body) {
        const _bind$14 = _M0FP37xmatrix8hub__mbt13session__core25parse__string__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(_po, "opIds"));
        const _bind$15 = _bind$14.len;
        const _bind$16 = _bind$14.buf;
        let _tmp$4 = 0;
        while (true) {
          const _ = _tmp$4;
          if (_ < _bind$15) {
            const id = _bind$16[_];
            _M0FP37xmatrix8hub__mbt13session__core38collect__live__recovery__op__ids__jsonN11add__mergedS7958(_env, id);
            _tmp$4 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      next_pending = new _M0DTPC14json4Json6Object(_po);
    }
  }
  const _bind$13 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$13, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "opIds", _M0FP37xmatrix8hub__mbt13session__core13j__str__array(merged));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "pendingFlushRecoveryOps", next_pending);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core39clear__settled__recovery__op__ids__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"pendingFlushRecoveryOps\":null}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const settled = _M0FP37xmatrix8hub__mbt13session__core23parse__string__set__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "settledIds"));
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "pendingFlushRecoveryOps");
  let next_pending;
  if (_bind$2 === undefined) {
    next_pending = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$2;
    const _po = _Some;
    const remaining = new _M0TPB5ArrayGsE([], 0);
    const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core25parse__string__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(_po, "opIds"));
    const _bind$4 = _bind$3.len;
    const _bind$5 = _bind$3.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$4) {
        const id = _bind$5[_];
        if (!_M0MPB3Map8containsGsbE(settled, id)) {
          _M0MPC15array5Array4pushGlE(remaining, id);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (remaining.len > 0) {
      const _bind$6 = [];
      const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
      const _tmp$2 = _M0MPB3Map3getGsRPC14json4JsonE(_po, "body");
      const _p = "";
      _M0MPB3Map3setGsRPC14json4JsonE(m, "body", _M0MPC16option6Option10unwrap__orGlE(_tmp$2, new _M0DTPC14json4Json6String(_p)));
      _M0MPB3Map3setGsRPC14json4JsonE(m, "opIds", _M0FP37xmatrix8hub__mbt13session__core13j__str__array(remaining));
      next_pending = new _M0DTPC14json4Json6Object(m);
    } else {
      next_pending = _M0DTPC14json4Json4Null__;
    }
  }
  const _bind$3 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "pendingFlushRecoveryOps", next_pending);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core28read__yjs__range__text__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"found\":false,\"text\":\"\"}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const texts = _M0FP37xmatrix8hub__mbt13session__core25parse__string__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "nodeTexts"));
  const start_node = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "startNodeIdx"), -1);
  const end_node = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "endNodeIdx"), -1);
  const start_idx = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "startIndex"), 0);
  const end_idx = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "endIndex"), 0);
  const same_node = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "sameNode"), false);
  if (same_node) {
    if (start_node < 0 || (start_node >= texts.len || end_idx < start_idx)) {
      return "{\"found\":false,\"text\":\"\"}";
    }
    const _bind$2 = [];
    const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(res, "found", _M0DTPC14json4Json4True__);
    if (start_node < 0 || start_node >= texts.len) {
      $panic();
    }
    const _p = _M0FP37xmatrix8hub__mbt13session__core8sub__str(texts.buf[start_node], start_idx, end_idx);
    _M0MPB3Map3setGsRPC14json4JsonE(res, "text", new _M0DTPC14json4Json6String(_p));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
  }
  let collecting = false;
  const parts = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < texts.len) {
      _L: {
        if (i < 0 || i >= texts.len) {
          $panic();
        }
        const raw = texts.buf[i];
        if (i === start_node) {
          collecting = true;
          _M0MPC15array5Array4pushGlE(parts, _M0FP37xmatrix8hub__mbt13session__core8sub__str(raw, start_idx, raw.length));
          break _L;
        }
        if (!collecting) {
          break _L;
        }
        if (i === end_node) {
          _M0MPC15array5Array4pushGlE(parts, _M0FP37xmatrix8hub__mbt13session__core8sub__str(raw, 0, end_idx));
          const _bind$2 = [];
          const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(res, "found", _M0DTPC14json4Json4True__);
          const _p = _M0FP37xmatrix8hub__mbt13session__core13join__strings(parts, "");
          _M0MPB3Map3setGsRPC14json4JsonE(res, "text", new _M0DTPC14json4Json6String(_p));
          return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
        }
        _M0MPC15array5Array4pushGlE(parts, raw);
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return "{\"found\":false,\"text\":\"\"}";
}
function _M0FP37xmatrix8hub__mbt13session__core30plan__delete__yjs__range__jsonN8push__opS8058(ops, ni, off, ln) {
  if (ln > 0) {
    const _bind = [];
    const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(m, "nodeIndex", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(ni));
    _M0MPB3Map3setGsRPC14json4JsonE(m, "offset", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(off));
    _M0MPB3Map3setGsRPC14json4JsonE(m, "length", _M0FP37xmatrix8hub__mbt13session__core11j__int__val(ln));
    _M0MPC15array5Array4pushGlE(ops, new _M0DTPC14json4Json6Object(m));
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix8hub__mbt13session__core30plan__delete__yjs__range__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"ops\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const lens_raw = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "nodeLengths"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const lens = new _M0TPB5ArrayGiE([], 0);
  const _bind$2 = lens_raw.len;
  const _bind$3 = lens_raw.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const v = _bind$3[_];
      _M0MPC15array5Array4pushGiE(lens, _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core6j__int(v), 0));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const start_node = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "startNodeIdx"), -1);
  const end_node = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "endNodeIdx"), -1);
  const start_idx = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "startIndex"), 0);
  const end_idx = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "endIndex"), 0);
  const same_node = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "sameNode"), false);
  const ops = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  if (same_node) {
    if (start_node >= 0 && (start_node < lens.len && end_idx > start_idx)) {
      _M0FP37xmatrix8hub__mbt13session__core30plan__delete__yjs__range__jsonN8push__opS8058(ops, start_node, start_idx, end_idx - start_idx | 0);
    }
  } else {
    let deleting = false;
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < lens.len) {
        _L: {
          if (i < 0 || i >= lens.len) {
            $panic();
          }
          const ln = lens.buf[i];
          if (i === start_node) {
            deleting = true;
            if (ln > start_idx) {
              _M0FP37xmatrix8hub__mbt13session__core30plan__delete__yjs__range__jsonN8push__opS8058(ops, i, start_idx, ln - start_idx | 0);
            }
            break _L;
          }
          if (!deleting) {
            break _L;
          }
          if (i === end_node) {
            if (end_idx > 0) {
              _M0FP37xmatrix8hub__mbt13session__core30plan__delete__yjs__range__jsonN8push__opS8058(ops, i, 0, end_idx);
            }
            break;
          }
          if (ln > 0) {
            _M0FP37xmatrix8hub__mbt13session__core30plan__delete__yjs__range__jsonN8push__opS8058(ops, i, 0, ln);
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
  const _bind$4 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "ops", new _M0DTPC14json4Json5Array(ops));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core40should__delete__legacy__fallback__anchor(excised_by_identity, has_created_range, has_pre_existing_on_start, start_item_differs_from_anchor, has_live_text, live_text, anchor_text) {
  if (excised_by_identity || (has_created_range || !has_live_text)) {
    return false;
  }
  if (has_pre_existing_on_start && start_item_differs_from_anchor) {
    return false;
  }
  return live_text === anchor_text;
}
function _M0FP37xmatrix8hub__mbt13session__core23parse__byte__array__opt(raw) {
  _L: {
    if (raw === undefined) {
      break _L;
    } else {
      const _Some = raw;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _items = _Array._0;
        const out = new _M0TPB5ArrayGiE([], 0);
        const _bind = _items.len;
        const _bind$2 = _items.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind) {
            const item = _bind$2[_];
            const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core6j__int(item);
            if (_bind$3 === undefined) {
              return undefined;
            } else {
              const _Some$2 = _bind$3;
              const _b = _Some$2;
              _M0MPC15array5Array4pushGiE(out, _b);
            }
            _tmp = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return out;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core22build__candidate__json(id_key, client, clock, direct_op_id, start_bytes, end_bytes, text, deleted_ids, created_range, format_changes, attr_changes, deleted_text_slices, deleted_children) {
  const _bind = [];
  const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "idKey", new _M0DTPC14json4Json6String(id_key));
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "client", _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(client));
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "clock", _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(clock));
  let _tmp;
  if (direct_op_id === undefined) {
    _tmp = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = direct_op_id;
    const _s = _Some;
    _tmp = new _M0DTPC14json4Json6String(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "directOpId", _tmp);
  let _tmp$2;
  if (start_bytes === undefined) {
    _tmp$2 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = start_bytes;
    const _bs = _Some;
    _tmp$2 = _M0FP37xmatrix8hub__mbt13session__core13j__int__array(_bs);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "startBytes", _tmp$2);
  let _tmp$3;
  if (end_bytes === undefined) {
    _tmp$3 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = end_bytes;
    const _bs = _Some;
    _tmp$3 = _M0FP37xmatrix8hub__mbt13session__core13j__int__array(_bs);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "endBytes", _tmp$3);
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "text", new _M0DTPC14json4Json6String(text));
  if (deleted_ids === undefined) {
  } else {
    const _Some = deleted_ids;
    const _arr = _Some;
    const ja = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$2 = _arr.len;
    const _bind$3 = _arr.buf;
    let _tmp$4 = 0;
    while (true) {
      const _ = _tmp$4;
      if (_ < _bind$2) {
        const d = _bind$3[_];
        _M0MPC15array5Array4pushGlE(ja, _M0FP37xmatrix8hub__mbt13session__core28deleted__id__tuple__to__json(d));
        _tmp$4 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "deletedIds", new _M0DTPC14json4Json5Array(ja));
  }
  if (created_range === undefined) {
  } else {
    const _Some = created_range;
    const _cr = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "createdRange", _M0FP37xmatrix8hub__mbt13session__core28deleted__id__tuple__to__json(_cr));
  }
  if (format_changes === undefined) {
  } else {
    const _Some = format_changes;
    const _arr = _Some;
    const ja = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$2 = _arr.len;
    const _bind$3 = _arr.buf;
    let _tmp$4 = 0;
    while (true) {
      const _ = _tmp$4;
      if (_ < _bind$2) {
        const f = _bind$3[_];
        _M0MPC15array5Array4pushGlE(ja, _M0FP37xmatrix8hub__mbt13session__core31format__change__tuple__to__json(f));
        _tmp$4 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "formatChanges", new _M0DTPC14json4Json5Array(ja));
  }
  if (attr_changes === undefined) {
  } else {
    const _Some = attr_changes;
    const _arr = _Some;
    const ja = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$2 = _arr.len;
    const _bind$3 = _arr.buf;
    let _tmp$4 = 0;
    while (true) {
      const _ = _tmp$4;
      if (_ < _bind$2) {
        const a = _bind$3[_];
        _M0MPC15array5Array4pushGlE(ja, _M0FP37xmatrix8hub__mbt13session__core38element__attr__change__tuple__to__json(a));
        _tmp$4 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "attrChanges", new _M0DTPC14json4Json5Array(ja));
  }
  if (deleted_text_slices === undefined) {
  } else {
    const _Some = deleted_text_slices;
    const _arr = _Some;
    const ja = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$2 = _arr.len;
    const _bind$3 = _arr.buf;
    let _tmp$4 = 0;
    while (true) {
      const _ = _tmp$4;
      if (_ < _bind$2) {
        const s = _bind$3[_];
        _M0MPC15array5Array4pushGlE(ja, _M0FP37xmatrix8hub__mbt13session__core37deleted__text__slice__tuple__to__json(s));
        _tmp$4 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "deletedTextSlices", new _M0DTPC14json4Json5Array(ja));
  }
  if (deleted_children === undefined) {
  } else {
    const _Some = deleted_children;
    const _arr = _Some;
    const ja = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$2 = _arr.len;
    const _bind$3 = _arr.buf;
    let _tmp$4 = 0;
    while (true) {
      const _ = _tmp$4;
      if (_ < _bind$2) {
        const dc = _bind$3[_];
        _M0MPC15array5Array4pushGlE(ja, _M0FP37xmatrix8hub__mbt13session__core31deleted__child__tuple__to__json(dc));
        _tmp$4 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "deletedChildren", new _M0DTPC14json4Json5Array(ja));
  }
  return new _M0DTPC14json4Json6Object(obj);
}
function _M0FP37xmatrix8hub__mbt13session__core42decode__recovery__anchor__candidates__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "structs");
  let structs;
  if (_bind$2 === undefined) {
    return "[]";
  } else {
    const _Some = _bind$2;
    structs = _Some;
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$3 = structs.len;
  const _bind$4 = structs.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const raw_s = _bind$4[_];
      _L: {
        const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_s);
        let s;
        if (_bind$5 === undefined) {
          break _L;
        } else {
          const _Some = _bind$5;
          s = _Some;
        }
        const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(s, "client");
        let client;
        if (_bind$6 === undefined) {
          break _L;
        } else {
          const _Some = _bind$6;
          client = _Some;
        }
        const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(s, "clock");
        let clock;
        if (_bind$7 === undefined) {
          break _L;
        } else {
          const _Some = _bind$7;
          clock = _Some;
        }
        const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(s, "values");
        let values;
        if (_bind$8 === undefined) {
          break _L;
        } else {
          const _Some = _bind$8;
          values = _Some;
        }
        const is_rec_map = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(s, "parentIsRecoveryMap"), false);
        const direct_op_id = is_rec_map ? _M0FP37xmatrix8hub__mbt13session__core11j__get__str(s, "parentSub") : undefined;
        const id_key = _M0FP37xmatrix8hub__mbt13session__core14mark__key__i64(client, clock);
        const _bind$9 = values.len;
        const _bind$10 = values.buf;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$9) {
            const raw_v = _bind$10[_$2];
            _L$2: {
              const _bind$11 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_v);
              let rec;
              if (_bind$11 === undefined) {
                break _L$2;
              } else {
                const _Some = _bind$11;
                rec = _Some;
              }
              if (_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(rec, "revoked"), false)) {
                break _L$2;
              }
              const start_bytes = _M0FP37xmatrix8hub__mbt13session__core23parse__byte__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(rec, "startRel"));
              const end_bytes = _M0FP37xmatrix8hub__mbt13session__core23parse__byte__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(rec, "endRel"));
              const deleted_ids = _M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(rec, "deletedIds"));
              const _bind$12 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "createdRange");
              let created_range;
              if (_bind$12 === undefined) {
                created_range = undefined;
              } else {
                const _Some = _bind$12;
                const _v = _Some;
                created_range = _M0FP37xmatrix8hub__mbt13session__core24parse__single__id__tuple(_v);
              }
              const format_changes = _M0FP37xmatrix8hub__mbt13session__core34parse__format__change__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(rec, "formatChanges"));
              const attr_changes = _M0FP37xmatrix8hub__mbt13session__core41parse__element__attr__change__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(rec, "attrChanges"));
              const deleted_text_slices = _M0FP37xmatrix8hub__mbt13session__core40parse__deleted__text__slice__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(rec, "deletedTextSlices"));
              const deleted_children = _M0FP37xmatrix8hub__mbt13session__core34parse__deleted__child__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(rec, "deletedChildren"));
              const text = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(rec, "text"), "");
              const has_text_anchor = text.length > 0 && (start_bytes === undefined ? false : !(end_bytes === undefined));
              let has_fmt;
              if (format_changes === undefined) {
                has_fmt = false;
              } else {
                const _Some = format_changes;
                const _a = _Some;
                has_fmt = _a.len > 0;
              }
              let has_attr;
              if (attr_changes === undefined) {
                has_attr = false;
              } else {
                const _Some = attr_changes;
                const _a = _Some;
                has_attr = _a.len > 0;
              }
              let has_del;
              if (deleted_ids === undefined) {
                has_del = false;
              } else {
                const _Some = deleted_ids;
                const _a = _Some;
                has_del = _a.len > 0;
              }
              const has_delta_identity = has_fmt || (has_attr || has_del);
              if (!has_text_anchor) {
                if (created_range === undefined) {
                  if (!has_delta_identity) {
                    break _L$2;
                  }
                }
              }
              _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix8hub__mbt13session__core22build__candidate__json(id_key, client, clock, direct_op_id, has_text_anchor ? start_bytes : undefined, has_text_anchor ? end_bytes : undefined, text, deleted_ids, created_range, format_changes, attr_changes, deleted_text_slices, deleted_children));
              break _L$2;
            }
            _tmp$2 = _$2 + 1 | 0;
            continue;
          } else {
            break;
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
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core41hydrate__persisted__recovery__state__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"pendingFlushRecoveryOps\":null,\"revokedRecoveryOpIds\":[],\"pendingRevokedAnchorCandidates\":[],\"pendingOutOfOrderUpdates\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "pendingFlushRecoveryOps");
  let pending_flush_j;
  if (_bind$2 === undefined) {
    pending_flush_j = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$2;
    const _po = _Some;
    _L: {
      _L$2: {
        const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(_po, "body");
        const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(_po, "opIds");
        if (_bind$3 === undefined) {
          break _L$2;
        } else {
          const _Some$2 = _bind$3;
          const _body = _Some$2;
          if (_bind$4 === undefined) {
            break _L$2;
          } else {
            const _Some$3 = _bind$4;
            const _raw_ids = _Some$3;
            const _bind$5 = [];
            const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$5, 0, 0), undefined);
            const clean_ids = new _M0TPB5ArrayGsE([], 0);
            const _bind$6 = _raw_ids.len;
            const _bind$7 = _raw_ids.buf;
            let _tmp = 0;
            while (true) {
              const _ = _tmp;
              if (_ < _bind$6) {
                const item = _bind$7[_];
                const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core6j__str(item);
                if (_bind$8 === undefined) {
                } else {
                  const _Some$4 = _bind$8;
                  const _s = _Some$4;
                  if (_M0FP37xmatrix8hub__mbt13session__core8js__trim(_s).length > 0 && !_M0MPB3Map8containsGsbE(seen, _s)) {
                    _M0MPB3Map3setGsbE(seen, _s, true);
                    _M0MPC15array5Array4pushGlE(clean_ids, _s);
                  }
                }
                _tmp = _ + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (clean_ids.len > 0) {
              const _bind$8 = [];
              const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
              _M0MPB3Map3setGsRPC14json4JsonE(m, "body", new _M0DTPC14json4Json6String(_body));
              _M0MPB3Map3setGsRPC14json4JsonE(m, "opIds", _M0FP37xmatrix8hub__mbt13session__core13j__str__array(clean_ids));
              pending_flush_j = new _M0DTPC14json4Json6Object(m);
            } else {
              pending_flush_j = _M0DTPC14json4Json4Null__;
            }
          }
        }
        break _L;
      }
      pending_flush_j = _M0DTPC14json4Json4Null__;
    }
  }
  const _bind$3 = [];
  const revoked_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const revoked_ids = new _M0TPB5ArrayGsE([], 0);
  const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "revokedRecoveryOpIds");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _arr = _Some;
    const _bind$5 = _arr.len;
    const _bind$6 = _arr.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$5) {
        const item = _bind$6[_];
        const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core6j__str(item);
        if (_bind$7 === undefined) {
        } else {
          const _Some$2 = _bind$7;
          const _s = _Some$2;
          const t = _M0FP37xmatrix8hub__mbt13session__core8js__trim(_s);
          if (t.length > 0 && !_M0MPB3Map8containsGsbE(revoked_seen, t)) {
            _M0MPB3Map3setGsbE(revoked_seen, t, true);
            _M0MPC15array5Array4pushGlE(revoked_ids, t);
          }
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const candidates_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "pendingRevokedAnchorCandidates");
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
        const raw_c = _bind$7[_];
        _L: {
          const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_c);
          let c;
          if (_bind$8 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$8;
            c = _Some$2;
          }
          const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(c, "idKey");
          const _bind$10 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(c, "client");
          const _bind$11 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(c, "clock");
          const _bind$12 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(c, "text");
          if (_bind$9 === undefined) {
          } else {
            const _Some$2 = _bind$9;
            const _id_key = _Some$2;
            if (_bind$10 === undefined) {
            } else {
              const _Some$3 = _bind$10;
              const _client = _Some$3;
              if (_bind$11 === undefined) {
              } else {
                const _Some$4 = _bind$11;
                const _clock = _Some$4;
                if (_bind$12 === undefined) {
                } else {
                  const _Some$5 = _bind$12;
                  const _text = _Some$5;
                  const start_bytes = _M0FP37xmatrix8hub__mbt13session__core23parse__byte__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(c, "startBytes"));
                  const end_bytes = _M0FP37xmatrix8hub__mbt13session__core23parse__byte__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(c, "endBytes"));
                  const deleted_ids = _M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(c, "deletedIds"));
                  const _bind$13 = _M0MPB3Map3getGsRPC14json4JsonE(c, "createdRange");
                  let created_range;
                  if (_bind$13 === undefined) {
                    created_range = undefined;
                  } else {
                    const _Some$6 = _bind$13;
                    const _v = _Some$6;
                    created_range = _M0FP37xmatrix8hub__mbt13session__core24parse__single__id__tuple(_v);
                  }
                  const format_changes = _M0FP37xmatrix8hub__mbt13session__core34parse__format__change__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(c, "formatChanges"));
                  const attr_changes = _M0FP37xmatrix8hub__mbt13session__core41parse__element__attr__change__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(c, "attrChanges"));
                  const deleted_text_slices = _M0FP37xmatrix8hub__mbt13session__core40parse__deleted__text__slice__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(c, "deletedTextSlices"));
                  const deleted_children = _M0FP37xmatrix8hub__mbt13session__core34parse__deleted__child__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(c, "deletedChildren"));
                  let has_fmt;
                  if (format_changes === undefined) {
                    has_fmt = false;
                  } else {
                    const _Some$6 = format_changes;
                    const _a = _Some$6;
                    has_fmt = _a.len > 0;
                  }
                  let has_attr;
                  if (attr_changes === undefined) {
                    has_attr = false;
                  } else {
                    const _Some$6 = attr_changes;
                    const _a = _Some$6;
                    has_attr = _a.len > 0;
                  }
                  let has_del;
                  if (deleted_ids === undefined) {
                    has_del = false;
                  } else {
                    const _Some$6 = deleted_ids;
                    const _a = _Some$6;
                    has_del = _a.len > 0;
                  }
                  const has_delta_identity = has_fmt || (has_attr || has_del);
                  const has_text = start_bytes === undefined ? false : end_bytes === undefined ? false : _text.length > 0;
                  _L$2: {
                    _L$3: {
                      if (has_text) {
                        break _L$3;
                      } else {
                        if (created_range === undefined) {
                          if (has_delta_identity) {
                            break _L$3;
                          }
                        } else {
                          break _L$3;
                        }
                      }
                      break _L$2;
                    }
                    _M0MPC15array5Array4pushGlE(candidates_out, _M0FP37xmatrix8hub__mbt13session__core22build__candidate__json(_id_key, _client, _clock, _M0FP37xmatrix8hub__mbt13session__core11j__get__str(c, "directOpId"), start_bytes, end_bytes, _text, deleted_ids, created_range, format_changes, attr_changes, deleted_text_slices, deleted_children));
                  }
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
  }
  const ooo_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "pendingOutOfOrderUpdates");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _arr = _Some;
    const _bind$7 = _arr.len;
    const _bind$8 = _arr.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$7) {
        const raw_q = _bind$8[_];
        _L: {
          const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_q);
          let q;
          if (_bind$9 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$9;
            q = _Some$2;
          }
          const _bind$10 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(q, "clientId");
          const _bind$11 = _M0FP37xmatrix8hub__mbt13session__core23parse__byte__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(q, "update"));
          if (_bind$10 === undefined) {
          } else {
            const _Some$2 = _bind$10;
            const _client_id = _Some$2;
            if (_bind$11 === undefined) {
            } else {
              const _Some$3 = _bind$11;
              const _bytes = _Some$3;
              if (_bytes.len > 2) {
                const _bind$12 = [];
                const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$12, 0, 0), undefined);
                _M0MPB3Map3setGsRPC14json4JsonE(item, "clientId", new _M0DTPC14json4Json6String(_client_id));
                _M0MPB3Map3setGsRPC14json4JsonE(item, "update", _M0FP37xmatrix8hub__mbt13session__core13j__int__array(_bytes));
                _M0MPC15array5Array4pushGlE(ooo_out, new _M0DTPC14json4Json6Object(item));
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
  }
  const _bind$7 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "pendingFlushRecoveryOps", pending_flush_j);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "revokedRecoveryOpIds", _M0FP37xmatrix8hub__mbt13session__core13j__str__array(revoked_ids));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "pendingRevokedAnchorCandidates", new _M0DTPC14json4Json5Array(candidates_out));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "pendingOutOfOrderUpdates", new _M0DTPC14json4Json5Array(ooo_out));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core49resolve__incoming__revoked__anchor__matches__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "candidates");
  let candidates;
  if (_bind$2 === undefined) {
    return "[]";
  } else {
    const _Some = _bind$2;
    candidates = _Some;
  }
  const revoked_list = _M0FP37xmatrix8hub__mbt13session__core25parse__string__array__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "revokedOpIds"));
  if (candidates.len === 0 || revoked_list.len === 0) {
    return "[]";
  }
  const _bind$3 = [];
  const revoked_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const _bind$4 = revoked_list.len;
  const _bind$5 = revoked_list.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$4) {
      const r = _bind$5[_];
      _M0MPB3Map3setGsbE(revoked_set, r, true);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const matches = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$6 = [];
  const unresolved = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$6, 0, 0), undefined);
  const _bind$7 = candidates.len;
  const _bind$8 = candidates.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$7) {
      const raw_c = _bind$8[_];
      _L: {
        const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_c);
        let c;
        if (_bind$9 === undefined) {
          break _L;
        } else {
          const _Some = _bind$9;
          c = _Some;
        }
        const _bind$10 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(c, "idKey");
        let id_key;
        if (_bind$10 === undefined) {
          break _L;
        } else {
          const _Some = _bind$10;
          id_key = _Some;
        }
        const _bind$11 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(c, "directOpId");
        if (_bind$11 === undefined) {
          _M0MPB3Map3setGsbE(unresolved, id_key, true);
        } else {
          const _Some = _bind$11;
          const _op_id = _Some;
          if (_M0MPB3Map8containsGsbE(revoked_set, _op_id)) {
            const _bind$12 = [];
            const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$12, 0, 0), undefined);
            _M0MPB3Map3setGsRPC14json4JsonE(m, "opId", new _M0DTPC14json4Json6String(_op_id));
            _M0MPB3Map3setGsRPC14json4JsonE(m, "idKey", new _M0DTPC14json4Json6String(id_key));
            _M0MPC15array5Array4pushGlE(matches, new _M0DTPC14json4Json6Object(m));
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
  if (unresolved.size > 0) {
    const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "mapHistory");
    if (_bind$9 === undefined) {
    } else {
      const _Some = _bind$9;
      const _hist = _Some;
      const _bind$10 = revoked_list.len;
      const _bind$11 = revoked_list.buf;
      let _tmp$3 = 0;
      while (true) {
        const _ = _tmp$3;
        if (_ < _bind$10) {
          const revoked_id = _bind$11[_];
          const _bind$12 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(_hist, revoked_id);
          if (_bind$12 === undefined) {
          } else {
            const _Some$2 = _bind$12;
            const _keys = _Some$2;
            const _bind$13 = _keys.len;
            const _bind$14 = _keys.buf;
            let _tmp$4 = 0;
            while (true) {
              const _$2 = _tmp$4;
              if (_$2 < _bind$13) {
                const raw_k = _bind$14[_$2];
                const _bind$15 = _M0FP37xmatrix8hub__mbt13session__core6j__str(raw_k);
                if (_bind$15 === undefined) {
                } else {
                  const _Some$3 = _bind$15;
                  const _id_key = _Some$3;
                  if (_M0MPB3Map8containsGsbE(unresolved, _id_key)) {
                    const _bind$16 = [];
                    const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$16, 0, 0), undefined);
                    _M0MPB3Map3setGsRPC14json4JsonE(m, "opId", new _M0DTPC14json4Json6String(revoked_id));
                    _M0MPB3Map3setGsRPC14json4JsonE(m, "idKey", new _M0DTPC14json4Json6String(_id_key));
                    _M0MPC15array5Array4pushGlE(matches, new _M0DTPC14json4Json6Object(m));
                    _M0MPB3Map6removeGsbE(unresolved, _id_key);
                  }
                }
                _tmp$4 = _$2 + 1 | 0;
                continue;
              } else {
                break;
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
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(matches), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core27is__in__deleted__id__tuples(client, clock, ranges) {
  const _bind = ranges.len;
  const _bind$2 = ranges.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const r = _bind$2[_];
      if (BigInt.asUintN(64, r.client) === BigInt.asUintN(64, client) && (BigInt.asIntN(64, clock) >= BigInt.asIntN(64, r.clock) && BigInt.asIntN(64, clock) <= BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asUintN(64, r.clock + r.len) - 1n)))) {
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
function _M0FP37xmatrix8hub__mbt13session__core36build__presync__xml__node__from__rawN8is__liveS8413(_env, deleted, client, clock) {
  const has_revoked_ranges = _env._1;
  const revoked_deleted_ranges = _env._0;
  return !deleted || has_revoked_ranges && _M0FP37xmatrix8hub__mbt13session__core27is__in__deleted__id__tuples(client, clock, revoked_deleted_ranges);
}
function _M0FP37xmatrix8hub__mbt13session__core36build__presync__xml__node__from__raw(raw, revoked_deleted_ranges) {
  const has_revoked_ranges = revoked_deleted_ranges.len > 0;
  const _env = { _0: revoked_deleted_ranges, _1: has_revoked_ranges };
  const kind = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(raw, "kind"), "");
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(raw, "id");
  let node_id;
  if (_bind === undefined) {
    node_id = undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    node_id = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
  }
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(raw, "origin");
  let node_origin;
  if (_bind$2 === undefined) {
    node_origin = undefined;
  } else {
    const _Some = _bind$2;
    const _v = _Some;
    node_origin = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
  }
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(raw, "rightOrigin");
  let node_right_origin;
  if (_bind$3 === undefined) {
    node_right_origin = undefined;
  } else {
    const _Some = _bind$3;
    const _v = _Some;
    node_right_origin = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
  }
  if (kind === "text") {
    const runs = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17SerializedTextRunE([], 0);
    const _bind$4 = [];
    const active_attrs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
    const _bind$5 = [];
    const active_marks = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core11MarkIdTupleEE(_bind$5, 0, 0), undefined);
    const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(raw, "items");
    if (_bind$6 === undefined) {
    } else {
      const _Some = _bind$6;
      const _items = _Some;
      const _bind$7 = _items.len;
      const _bind$8 = _items.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$7) {
          const raw_it = _bind$8[_];
          _L: {
            const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_it);
            let it;
            if (_bind$9 === undefined) {
              break _L;
            } else {
              const _Some$2 = _bind$9;
              it = _Some$2;
            }
            const client = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "client"), 0n);
            const clock = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "clock"), 0n);
            const length = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "length"), 0n);
            const deleted = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "deleted"), false);
            const countable = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "countable"), false);
            const _bind$10 = _M0MPB3Map3getGsRPC14json4JsonE(it, "origin");
            let orig;
            if (_bind$10 === undefined) {
              orig = undefined;
            } else {
              const _Some$2 = _bind$10;
              const _v = _Some$2;
              orig = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
            }
            const _bind$11 = _M0MPB3Map3getGsRPC14json4JsonE(it, "rightOrigin");
            let rorig;
            if (_bind$11 === undefined) {
              rorig = undefined;
            } else {
              const _Some$2 = _bind$11;
              const _v = _Some$2;
              rorig = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
            }
            const live = _M0FP37xmatrix8hub__mbt13session__core36build__presync__xml__node__from__rawN8is__liveS8413(_env, deleted, client, clock);
            if (live && !countable) {
              const _bind$12 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(it, "fmtKey");
              if (_bind$12 === undefined) {
              } else {
                const _Some$2 = _bind$12;
                const _fk = _Some$2;
                const fv = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(it, "fmtVal"), _M0DTPC14json4Json4Null__);
                if (fv.$tag === 0) {
                  _M0MPB3Map6removeGsRPC14json4JsonE(active_attrs, _fk);
                  _M0MPB3Map6removeGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(active_marks, _fk);
                } else {
                  _M0MPB3Map3setGsRPC14json4JsonE(active_attrs, _fk, fv);
                  _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(active_marks, _fk, new _M0TP37xmatrix8hub__mbt13session__core11MarkIdTuple(client, clock));
                }
                _M0MPC15array5Array4pushGlE(runs, new _M0TP37xmatrix8hub__mbt13session__core17SerializedTextRun("", undefined, true, client, clock, undefined, BigInt.asIntN(64, length) > BigInt.asIntN(64, 0n), length, true, orig, rorig, { _0: _fk, _1: fv }));
                break _L;
              }
            }
            if (live && (countable && BigInt.asIntN(64, length) > BigInt.asIntN(64, 0n))) {
              const _bind$12 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(it, "str");
              if (_bind$12 === undefined) {
              } else {
                const _Some$2 = _bind$12;
                const _s = _Some$2;
                const has_a = active_attrs.size > 0;
                let marks_copy;
                if (has_a) {
                  const _bind$13 = [];
                  const mc = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core11MarkIdTupleEE(_bind$13, 0, 0), undefined);
                  const _it = _M0MPB3Map5iter2GllE(active_marks);
                  while (true) {
                    const _bind$14 = _M0MPB5Iter24nextGllE(_it);
                    if (_bind$14 === undefined) {
                      break;
                    } else {
                      const _Some$3 = _bind$14;
                      const _x = _Some$3;
                      const _mk = _x._0;
                      const _mv = _x._1;
                      _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(mc, _mk, _mv);
                      continue;
                    }
                  }
                  marks_copy = mc;
                } else {
                  marks_copy = undefined;
                }
                _M0MPC15array5Array4pushGlE(runs, new _M0TP37xmatrix8hub__mbt13session__core17SerializedTextRun(_s, has_a ? _M0FP37xmatrix8hub__mbt13session__core12j__copy__obj(active_attrs) : undefined, true, client, clock, marks_copy, false, 0n, true, orig, rorig, undefined));
                break _L;
              }
            }
            if (BigInt.asIntN(64, length) > BigInt.asIntN(64, 0n)) {
              _M0MPC15array5Array4pushGlE(runs, new _M0TP37xmatrix8hub__mbt13session__core17SerializedTextRun("", undefined, true, client, clock, undefined, true, length, true, orig, rorig, undefined));
            }
            break _L;
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
    return new _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode4Text(node_id, true, node_origin, true, node_right_origin, runs);
  }
  if (kind === "el") {
    const name = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__str(raw, "name"), "");
    const _bind$4 = [];
    const attrs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
    const _bind$5 = [];
    const attr_marks = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core11MarkIdTupleEE(_bind$5, 0, 0), undefined);
    const _bind$6 = [];
    const attr_history = _M0MPB3Map3MapGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(new _M0TPB9ArrayViewGUsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEEE(_bind$6, 0, 0), undefined);
    const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(raw, "attrChains");
    if (_bind$7 === undefined) {
    } else {
      const _Some = _bind$7;
      const _chains_map = _Some;
      const _it = _M0MPB3Map5iter2GllE(_chains_map);
      while (true) {
        const _bind$8 = _M0MPB5Iter24nextGllE(_it);
        if (_bind$8 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$8;
          const _x = _Some$2;
          const _key = _x._0;
          const _raw_chain = _x._1;
          const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core6j__arr(_raw_chain);
          if (_bind$9 === undefined) {
          } else {
            const _Some$3 = _bind$9;
            const _entries = _Some$3;
            const chain = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryE([], 0);
            let found_live = false;
            const _bind$10 = _entries.len;
            const _bind$11 = _entries.buf;
            let _tmp = 0;
            while (true) {
              const _ = _tmp;
              if (_ < _bind$10) {
                const raw_e = _bind$11[_];
                _L: {
                  const _bind$12 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_e);
                  let e;
                  if (_bind$12 === undefined) {
                    break _L;
                  } else {
                    const _Some$4 = _bind$12;
                    e = _Some$4;
                  }
                  const client = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(e, "client"), 0n);
                  const clock = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(e, "clock"), 0n);
                  const deleted = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(e, "deleted"), false);
                  const live = _M0FP37xmatrix8hub__mbt13session__core36build__presync__xml__node__from__rawN8is__liveS8413(_env, deleted, client, clock);
                  const has_arr = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(e, "hasVal"), false);
                  const val = live && has_arr ? _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(e, "val"), _M0DTPC14json4Json4Null__) : _M0DTPC14json4Json4Null__;
                  if (live && (has_arr && !found_live)) {
                    _M0MPB3Map3setGsRPC14json4JsonE(attrs, _key, val);
                    _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(attr_marks, _key, new _M0TP37xmatrix8hub__mbt13session__core11MarkIdTuple(client, clock));
                    found_live = true;
                  }
                  const _tmp$2 = !live;
                  const _bind$13 = _M0MPB3Map3getGsRPC14json4JsonE(e, "origin");
                  let _tmp$3;
                  if (_bind$13 === undefined) {
                    _tmp$3 = undefined;
                  } else {
                    const _Some$4 = _bind$13;
                    const _v = _Some$4;
                    _tmp$3 = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
                  }
                  const _tmp$4 = _tmp$3;
                  const _bind$14 = _M0MPB3Map3getGsRPC14json4JsonE(e, "rightOrigin");
                  let _tmp$5;
                  if (_bind$14 === undefined) {
                    _tmp$5 = undefined;
                  } else {
                    const _Some$4 = _bind$14;
                    const _v = _Some$4;
                    _tmp$5 = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
                  }
                  _M0MPC15array5Array4pushGlE(chain, new _M0TP37xmatrix8hub__mbt13session__core19SerializedAttrEntry(client, clock, _tmp$2, val, _tmp$4, _tmp$5));
                  break _L;
                }
                _tmp = _ + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (chain.len > 0) {
              const rev = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryE([], 0);
              let _tmp$2 = chain.len - 1 | 0;
              while (true) {
                const i = _tmp$2;
                if (i >= 0) {
                  if (i < 0 || i >= chain.len) {
                    $panic();
                  }
                  _M0MPC15array5Array4pushGlE(rev, chain.buf[i]);
                  _tmp$2 = i - 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              _M0MPB3Map3setGsRPB5ArrayGRP37xmatrix8hub__mbt13session__core19SerializedAttrEntryEE(attr_history, _key, rev);
            }
          }
          continue;
        }
      }
    }
    const children = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core17SerializedXmlNodeE([], 0);
    const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(raw, "children");
    if (_bind$8 === undefined) {
    } else {
      const _Some = _bind$8;
      const _raw_children = _Some;
      const _bind$9 = _raw_children.len;
      const _bind$10 = _raw_children.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$9) {
          const raw_c = _bind$10[_];
          _L: {
            const _bind$11 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_c);
            let c;
            if (_bind$11 === undefined) {
              break _L;
            } else {
              const _Some$2 = _bind$11;
              c = _Some$2;
            }
            const c_client = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(c, "client"), 0n);
            const c_clock = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(c, "clock"), 0n);
            const c_deleted = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(c, "deleted"), false);
            const c_countable = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(c, "countable"), false);
            const _bind$12 = _M0MPB3Map3getGsRPC14json4JsonE(c, "origin");
            let c_orig;
            if (_bind$12 === undefined) {
              c_orig = undefined;
            } else {
              const _Some$2 = _bind$12;
              const _v = _Some$2;
              c_orig = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
            }
            const _bind$13 = _M0MPB3Map3getGsRPC14json4JsonE(c, "rightOrigin");
            let c_rorig;
            if (_bind$13 === undefined) {
              c_rorig = undefined;
            } else {
              const _Some$2 = _bind$13;
              const _v = _Some$2;
              c_rorig = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
            }
            if (_M0FP37xmatrix8hub__mbt13session__core36build__presync__xml__node__from__rawN8is__liveS8413(_env, c_deleted, c_client, c_clock) && c_countable) {
              const _bind$14 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(c, "node");
              if (_bind$14 === undefined) {
              } else {
                const _Some$2 = _bind$14;
                const _sub = _Some$2;
                const _bind$15 = _M0FP37xmatrix8hub__mbt13session__core36build__presync__xml__node__from__raw(_sub, revoked_deleted_ranges);
                if (_bind$15 === undefined) {
                } else {
                  const _Some$3 = _bind$15;
                  const _built = _Some$3;
                  _M0MPC15array5Array4pushGlE(children, _built);
                }
              }
            } else {
              _M0MPC15array5Array4pushGlE(children, new _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode3Del(new _M0TP37xmatrix8hub__mbt13session__core11MarkIdTuple(c_client, c_clock), true, c_orig, true, c_rorig));
            }
            break _L;
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
    const has_attrs = attrs.size > 0;
    return new _M0DTP37xmatrix8hub__mbt13session__core17SerializedXmlNode2El(node_id, true, node_origin, true, node_right_origin, name, has_attrs ? attrs : undefined, has_attrs ? attr_marks : undefined, attr_history, children);
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt13session__core31build__presync__xml__node__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "null";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__obj(root, "node");
  let raw_node;
  if (_bind$2 === undefined) {
    return "null";
  } else {
    const _Some = _bind$2;
    raw_node = _Some;
  }
  const revoked_ranges = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "revokedDeletedRanges")), new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core14DeletedIdTupleE([], 0));
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core36build__presync__xml__node__from__raw(raw_node, revoked_ranges);
  if (_bind$3 === undefined) {
    return "null";
  } else {
    const _Some = _bind$3;
    const _built = _Some;
    return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix8hub__mbt13session__core31serialized__xml__node__to__json(_built), false, 0, undefined);
  }
}
function _M0FP37xmatrix8hub__mbt13session__core34build__presync__text__ranges__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "items");
  let items;
  if (_bind$2 === undefined) {
    return "[]";
  } else {
    const _Some = _bind$2;
    items = _Some;
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$3 = [];
  const active_attrs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  const _bind$4 = [];
  const active_marks = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt13session__core11MarkIdTupleEE(_bind$4, 0, 0), undefined);
  const _bind$5 = items.len;
  const _bind$6 = items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$5) {
      const raw_it = _bind$6[_];
      _L: {
        const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_it);
        let it;
        if (_bind$7 === undefined) {
          break _L;
        } else {
          const _Some = _bind$7;
          it = _Some;
        }
        const deleted = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "deleted"), false);
        const countable = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(it, "countable"), false);
        const client = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "client"), 0n);
        const clock = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "clock"), 0n);
        const length = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(it, "length"), 0n);
        if (!deleted && !countable) {
          const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(it, "fmtKey");
          if (_bind$8 === undefined) {
          } else {
            const _Some = _bind$8;
            const _fk = _Some;
            const fv = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGsRPC14json4JsonE(it, "fmtVal"), _M0DTPC14json4Json4Null__);
            if (fv.$tag === 0) {
              _M0MPB3Map6removeGsRPC14json4JsonE(active_attrs, _fk);
              _M0MPB3Map6removeGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(active_marks, _fk);
            } else {
              _M0MPB3Map3setGsRPC14json4JsonE(active_attrs, _fk, fv);
              _M0MPB3Map3setGsRP37xmatrix8hub__mbt13session__core11MarkIdTupleE(active_marks, _fk, new _M0TP37xmatrix8hub__mbt13session__core11MarkIdTuple(client, clock));
            }
          }
        }
        if (!deleted && (countable && BigInt.asIntN(64, length) > BigInt.asIntN(64, 0n))) {
          const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(it, "str");
          if (_bind$8 === undefined) {
          } else {
            const _Some = _bind$8;
            const _s = _Some;
            const _bind$9 = [];
            const r = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
            _M0MPB3Map3setGsRPC14json4JsonE(r, "client", _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(client));
            _M0MPB3Map3setGsRPC14json4JsonE(r, "startClock", _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(clock));
            _M0MPB3Map3setGsRPC14json4JsonE(r, "endClock", _M0FP37xmatrix8hub__mbt13session__core11j__i64__val(BigInt.asUintN(64, BigInt.asUintN(64, clock + length) - 1n)));
            _M0MPB3Map3setGsRPC14json4JsonE(r, "str", new _M0DTPC14json4Json6String(_s));
            if (active_attrs.size > 0) {
              const _p = _M0FP37xmatrix8hub__mbt13session__core12j__copy__obj(active_attrs);
              _M0MPB3Map3setGsRPC14json4JsonE(r, "attrs", new _M0DTPC14json4Json6Object(_p));
              _M0MPB3Map3setGsRPC14json4JsonE(r, "attrMarkIds", _M0FP37xmatrix8hub__mbt13session__core29attr__mark__id__map__to__json(active_marks));
            }
            _M0MPC15array5Array4pushGlE(out, new _M0DTPC14json4Json6Object(r));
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
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core39partition__integrated__candidates__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"newlyIntegratedKeys\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _tmp = _M0FP37xmatrix8hub__mbt13session__core25parse__state__vector__map(_M0MPB3Map3getGsRPC14json4JsonE(root, "stateVector"));
  const _bind$2 = [];
  const sv = _M0MPC16option6Option10unwrap__orGlE(_tmp, _M0MPB3Map3MapGllE(new _M0TPB9ArrayViewGUllEE(_bind$2, 0, 0), undefined));
  const integrated = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "candidates");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _arr = _Some;
    const _bind$4 = _arr.len;
    const _bind$5 = _arr.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$4) {
        const raw = _bind$5[_];
        _L: {
          const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw);
          let c;
          if (_bind$6 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$6;
            c = _Some$2;
          }
          const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(c, "idKey");
          const _bind$8 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(c, "client");
          const _bind$9 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(c, "clock");
          if (_bind$7 === undefined) {
          } else {
            const _Some$2 = _bind$7;
            const _id_key = _Some$2;
            if (_bind$8 === undefined) {
            } else {
              const _Some$3 = _bind$8;
              const _client = _Some$3;
              if (_bind$9 === undefined) {
              } else {
                const _Some$4 = _bind$9;
                const _clock = _Some$4;
                if (BigInt.asIntN(64, _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGllE(sv, _client), 0n)) > BigInt.asIntN(64, _clock)) {
                  _M0MPC15array5Array4pushGlE(integrated, _id_key);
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
  }
  const _bind$4 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "newlyIntegratedKeys", _M0FP37xmatrix8hub__mbt13session__core13j__str__array(integrated));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core38filter__revoked__deleted__ranges__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const revoked = _M0FP37xmatrix8hub__mbt13session__core23parse__string__set__opt(_M0MPB3Map3getGsRPC14json4JsonE(root, "revokedOpIds"));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "candidates");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _arr = _Some;
    const _bind$3 = _arr.len;
    const _bind$4 = _arr.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const raw = _bind$4[_];
        _L: {
          const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw);
          let c;
          if (_bind$5 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$5;
            c = _Some$2;
          }
          const _bind$6 = _M0FP37xmatrix8hub__mbt13session__core11j__get__str(c, "directOpId");
          let allowed;
          if (_bind$6 === undefined) {
            allowed = true;
          } else {
            const _Some$2 = _bind$6;
            const _op_id = _Some$2;
            allowed = _M0MPB3Map8containsGsbE(revoked, _op_id);
          }
          if (allowed) {
            const _bind$7 = _M0FP37xmatrix8hub__mbt13session__core31parse__deleted__id__tuples__opt(_M0MPB3Map3getGsRPC14json4JsonE(c, "deletedIds"));
            if (_bind$7 === undefined) {
            } else {
              const _Some$2 = _bind$7;
              const _dels = _Some$2;
              const _bind$8 = _dels.len;
              const _bind$9 = _dels.buf;
              let _tmp$2 = 0;
              while (true) {
                const _$2 = _tmp$2;
                if (_$2 < _bind$8) {
                  const d = _bind$9[_$2];
                  _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix8hub__mbt13session__core28deleted__id__tuple__to__json(d));
                  _tmp$2 = _$2 + 1 | 0;
                  continue;
                } else {
                  break;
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
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core25parse__struct__deps__list(raw) {
  switch (raw.$tag) {
    case 0: {
      return undefined;
    }
    case 5: {
      const _Array = raw;
      const _items = _Array._0;
      const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepE([], 0);
      const _bind = _items.len;
      const _bind$2 = _items.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const raw_s = _bind$2[_];
          _L: {
            const _bind$3 = _M0FP37xmatrix8hub__mbt13session__core6j__obj(raw_s);
            let s;
            if (_bind$3 === undefined) {
              break _L;
            } else {
              const _Some = _bind$3;
              s = _Some;
            }
            const _bind$4 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(s, "client");
            const _bind$5 = _M0FP37xmatrix8hub__mbt13session__core11j__get__i64(s, "clock");
            if (_bind$4 === undefined) {
            } else {
              const _Some = _bind$4;
              const _client = _Some;
              if (_bind$5 === undefined) {
              } else {
                const _Some$2 = _bind$5;
                const _clock = _Some$2;
                const raw_len = _M0MPC16option6Option10unwrap__orGlE(_M0FP37xmatrix8hub__mbt13session__core11j__get__i64(s, "length"), 1n);
                const length = BigInt.asIntN(64, raw_len) > BigInt.asIntN(64, 0n) ? raw_len : 1n;
                const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(s, "origin");
                let _tmp$2;
                if (_bind$6 === undefined) {
                  _tmp$2 = undefined;
                } else {
                  const _Some$3 = _bind$6;
                  const _v = _Some$3;
                  _tmp$2 = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
                }
                const _tmp$3 = _tmp$2;
                const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(s, "rightOrigin");
                let _tmp$4;
                if (_bind$7 === undefined) {
                  _tmp$4 = undefined;
                } else {
                  const _Some$3 = _bind$7;
                  const _v = _Some$3;
                  _tmp$4 = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
                }
                const _tmp$5 = _tmp$4;
                const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(s, "parent");
                let _tmp$6;
                if (_bind$8 === undefined) {
                  _tmp$6 = undefined;
                } else {
                  const _Some$3 = _bind$8;
                  const _v = _Some$3;
                  _tmp$6 = _M0FP37xmatrix8hub__mbt13session__core22parse__mark__id__tuple(_v);
                }
                _M0MPC15array5Array4pushGlE(out, new _M0TP37xmatrix8hub__mbt13session__core16DecodedStructDep(_client, _clock, length, _tmp$3, _tmp$5, _tmp$6));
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
      return out;
    }
    default: {
      return undefined;
    }
  }
}
function _M0FP37xmatrix8hub__mbt13session__core43extract__unlockable__pending__indices__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"unlockedIndices\":[],\"remainingIndices\":[]}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt13session__core11j__get__arr(root, "entries");
  let raw_entries;
  if (_bind$2 === undefined) {
    return "{\"unlockedIndices\":[],\"remainingIndices\":[]}";
  } else {
    const _Some = _bind$2;
    raw_entries = _Some;
  }
  const n = raw_entries.len;
  if (n === 0) {
    return "{\"unlockedIndices\":[],\"remainingIndices\":[]}";
  }
  const _tmp = _M0FP37xmatrix8hub__mbt13session__core25parse__state__vector__map(_M0MPB3Map3getGsRPC14json4JsonE(root, "stateVector"));
  const _bind$3 = [];
  const sv = _M0MPC16option6Option10unwrap__orGlE(_tmp, _M0MPB3Map3MapGllE(new _M0TPB9ArrayViewGUllEE(_bind$3, 0, 0), undefined));
  const decoded = new _M0TPB5ArrayGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE([], 0);
  const _bind$4 = [];
  const active = _M0MPB3Map3MapGibE(new _M0TPB9ArrayViewGUibEE(_bind$4, 0, 0), undefined);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < n) {
      if (i < 0 || i >= raw_entries.len) {
        $panic();
      }
      const d = _M0FP37xmatrix8hub__mbt13session__core25parse__struct__deps__list(raw_entries.buf[i]);
      if (d === undefined) {
      } else {
        _M0MPB3Map3setGibE(active, i, true);
      }
      _M0MPC15array5Array4pushGORPB5ArrayGRP37xmatrix8hub__mbt13session__core16DecodedStructDepEE(decoded, d);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let changed = true;
  while (true) {
    if (changed && active.size > 0) {
      changed = false;
      const _bind$5 = [];
      const by_client = _M0MPB3Map3MapGlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEE(new _M0TPB9ArrayViewGUlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEEE(_bind$5, 0, 0), undefined);
      const _it = _M0MPB3Map5iter2GibE(active);
      while (true) {
        const _bind$6 = _M0MPB5Iter24nextGibE(_it);
        if (_bind$6 === undefined) {
          break;
        } else {
          const _Some = _bind$6;
          const _x = _Some;
          const _idx = _x._0;
          if (_idx < 0 || _idx >= decoded.len) {
            $panic();
          }
          const _bind$7 = decoded.buf[_idx];
          if (_bind$7 === undefined) {
          } else {
            const _Some$2 = _bind$7;
            const _structs = _Some$2;
            const _bind$8 = _structs.len;
            const _bind$9 = _structs.buf;
            let _tmp$3 = 0;
            while (true) {
              const _ = _tmp$3;
              if (_ < _bind$8) {
                const s = _bind$9[_];
                const _bind$10 = _M0MPB3Map3getGlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEE(by_client, s.client);
                let list;
                if (_bind$10 === undefined) {
                  const l = new _M0TPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemE([], 0);
                  _M0MPB3Map3setGlRPB5ArrayGRP37xmatrix8hub__mbt13session__core15ClientClockItemEE(by_client, s.client, l);
                  list = l;
                } else {
                  const _Some$3 = _bind$10;
                  list = _Some$3;
                }
                _M0MPC15array5Array4pushGlE(list, new _M0TP37xmatrix8hub__mbt13session__core15ClientClockItem(s.clock, s.length, _idx));
                _tmp$3 = _ + 1 | 0;
                continue;
              } else {
                break;
              }
            }
          }
          continue;
        }
      }
      const _bind$6 = [];
      const projected = _M0MPB3Map3MapGllE(new _M0TPB9ArrayViewGUllEE(_bind$6, 0, 0), undefined);
      const _it$2 = _M0MPB3Map5iter2GllE(sv);
      while (true) {
        const _bind$7 = _M0MPB5Iter24nextGllE(_it$2);
        if (_bind$7 === undefined) {
          break;
        } else {
          const _Some = _bind$7;
          const _x = _Some;
          const _c = _x._0;
          const _k = _x._1;
          _M0MPB3Map3setGllE(projected, _c, _k);
          continue;
        }
      }
      const _bind$7 = [];
      const blocked = _M0MPB3Map3MapGibE(new _M0TPB9ArrayViewGUibEE(_bind$7, 0, 0), undefined);
      const _it$3 = _M0MPB3Map5iter2GllE(by_client);
      while (true) {
        const _bind$8 = _M0MPB5Iter24nextGllE(_it$3);
        if (_bind$8 === undefined) {
          break;
        } else {
          const _Some = _bind$8;
          const _x = _Some;
          const _client = _x._0;
          const _items = _x._1;
          _M0MPC15array5Array8sort__byGRP37xmatrix8hub__mbt13session__core12ClockOverlapE(_items, (a, b) => $compare_int64(a.clock, b.clock));
          let cursor = _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGllE(projected, _client), 0n);
          const _bind$9 = _items.len;
          const _bind$10 = _items.buf;
          let _tmp$3 = 0;
          while (true) {
            const _ = _tmp$3;
            if (_ < _bind$9) {
              const it = _bind$10[_];
              _L: {
                if (BigInt.asIntN(64, it.clock) > BigInt.asIntN(64, cursor)) {
                  _M0MPB3Map3setGibE(blocked, it.entry_idx, true);
                  break _L;
                }
                const end = BigInt.asUintN(64, it.clock + it.length);
                if (BigInt.asIntN(64, end) > BigInt.asIntN(64, cursor)) {
                  cursor = end;
                }
                break _L;
              }
              _tmp$3 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          _M0MPB3Map3setGllE(projected, _client, cursor);
          continue;
        }
      }
      const _it$4 = _M0MPB3Map5iter2GibE(active);
      while (true) {
        const _bind$8 = _M0MPB5Iter24nextGibE(_it$4);
        if (_bind$8 === undefined) {
          break;
        } else {
          const _Some = _bind$8;
          const _x = _Some;
          const _idx = _x._0;
          if (_M0MPB3Map8containsGibE(blocked, _idx)) {
            continue;
          }
          if (_idx < 0 || _idx >= decoded.len) {
            $panic();
          }
          const _bind$9 = decoded.buf[_idx];
          if (_bind$9 === undefined) {
          } else {
            const _Some$2 = _bind$9;
            const _structs = _Some$2;
            const _bind$10 = _structs.len;
            const _bind$11 = _structs.buf;
            let _tmp$3 = 0;
            while (true) {
              const _ = _tmp$3;
              if (_ < _bind$10) {
                const s = _bind$11[_];
                const _bind$12 = s.origin;
                let orig_missing;
                if (_bind$12 === undefined) {
                  orig_missing = false;
                } else {
                  const _Some$3 = _bind$12;
                  const _o = _Some$3;
                  orig_missing = BigInt.asIntN(64, _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGllE(projected, _o.client), 0n)) <= BigInt.asIntN(64, _o.clock);
                }
                const _bind$13 = s.right_origin;
                let rorig_missing;
                if (_bind$13 === undefined) {
                  rorig_missing = false;
                } else {
                  const _Some$3 = _bind$13;
                  const _ro = _Some$3;
                  rorig_missing = BigInt.asIntN(64, _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGllE(projected, _ro.client), 0n)) <= BigInt.asIntN(64, _ro.clock);
                }
                const _bind$14 = s.parent;
                let parent_missing;
                if (_bind$14 === undefined) {
                  parent_missing = false;
                } else {
                  const _Some$3 = _bind$14;
                  const _p = _Some$3;
                  parent_missing = BigInt.asIntN(64, _M0MPC16option6Option10unwrap__orGlE(_M0MPB3Map3getGllE(projected, _p.client), 0n)) <= BigInt.asIntN(64, _p.clock);
                }
                if (orig_missing || (rorig_missing || parent_missing)) {
                  _M0MPB3Map3setGibE(blocked, _idx, true);
                  break;
                }
                _tmp$3 = _ + 1 | 0;
                continue;
              } else {
                break;
              }
            }
          }
          continue;
        }
      }
      if (blocked.size > 0) {
        const _it$5 = _M0MPB3Map5iter2GibE(blocked);
        while (true) {
          const _bind$8 = _M0MPB5Iter24nextGibE(_it$5);
          if (_bind$8 === undefined) {
            break;
          } else {
            const _Some = _bind$8;
            const _x = _Some;
            const _idx = _x._0;
            _M0MPB3Map6removeGibE(active, _idx);
            continue;
          }
        }
        changed = true;
      }
      continue;
    } else {
      break;
    }
  }
  const unlocked = new _M0TPB5ArrayGiE([], 0);
  const remaining = new _M0TPB5ArrayGiE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < n) {
      if (_M0MPB3Map8containsGibE(active, i)) {
        _M0MPC15array5Array4pushGiE(unlocked, i);
      } else {
        _M0MPC15array5Array4pushGiE(remaining, i);
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$5 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "unlockedIndices", _M0FP37xmatrix8hub__mbt13session__core13j__int__array(unlocked));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "remainingIndices", _M0FP37xmatrix8hub__mbt13session__core13j__int__array(remaining));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core33plan__ooo__queue__admission__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"action\":\"noop\",\"mutated\":false}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  if (_M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "isDuplicate"), false)) {
    return "{\"action\":\"noop\",\"mutated\":false}";
  }
  const existing_idx = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "existingClientIdx"), -1);
  const existing_bytes = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "existingClientBytes"), 0);
  const queue_len = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "queueLen"), 0);
  const total_bytes = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "totalBytes"), 0);
  const incoming_bytes = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "incomingBytes"), 0);
  const merged_bytes = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "mergedBytes"), 0);
  let action;
  let mutated;
  _L: {
    if (existing_idx !== -1) {
      if (((total_bytes - existing_bytes | 0) + merged_bytes | 0) <= 1048576) {
        action = "compact_in_place";
        mutated = true;
        break _L;
      } else {
        action = "resync_cap";
        mutated = false;
        break _L;
      }
    } else {
      if (queue_len < 64 && (total_bytes + incoming_bytes | 0) <= 1048576) {
        action = "push_new";
        mutated = true;
        break _L;
      } else {
        action = "resync_cap";
        mutated = false;
        break _L;
      }
    }
  }
  const _bind$2 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "action", new _M0DTPC14json4Json6String(action));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "mutated", mutated ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core41plan__post__sync__write__transition__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"action\":\"noop\"}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const is_write = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "isWriteUpdate"), false);
  if (!is_write) {
    return "{\"action\":\"noop\"}";
  }
  const has_diff = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasDiff"), false);
  const matches_committed = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "matchesCommitted"), true);
  const dirty = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "dirty"), false);
  const revoked_grew = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "revokedGrew"), false);
  const candidates_changed = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "candidatesChanged"), false);
  const ooo_changed = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "oooChanged"), false);
  const action = has_diff ? (!matches_committed ? "mark_dirty" : dirty || (revoked_grew || (candidates_changed || ooo_changed)) ? "clear_dirty_and_persist" : "noop") : candidates_changed || ooo_changed ? "persist_meta_only" : "noop";
  const _bind$2 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "action", new _M0DTPC14json4Json6String(action));
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt13session__core30plan__sync__frame__flags__json(input_json) {
  const _bind = _M0FP37xmatrix8hub__mbt13session__core21parse__json__obj__opt(input_json);
  let root;
  if (_bind === undefined) {
    return "{\"checkOooDefer\":false,\"bufferForRevocation\":false,\"persistDeferred\":false,\"atomicBroadcast\":false,\"resyncPendingClients\":false}";
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const is_write = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "isWriteUpdate"), false);
  const has_raw = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasRawUpdate"), false);
  const frame_candidates = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "frameCandidatesLen"), 0);
  const frame_deleted = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "frameDeletedLen"), 0);
  const ooo_len = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "oooLen"), 0);
  const revoked_len = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "revokedLen"), 0);
  const pending_cands_len = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "pendingCandidatesLen"), 0);
  const has_unlocked = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "hasUnlockedMerged"), false);
  const cands_before = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "pendingCandidatesBefore"), 0);
  const ooo_before = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "oooBefore"), 0);
  const ooo_mutated = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "oooMutated"), false);
  const excised_any = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "excisedAny"), false);
  const drained_any = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt13session__core12j__get__bool(root, "drainedAny"), false);
  const resync_count = _M0MPC16option6Option10unwrap__orGiE(_M0FP37xmatrix8hub__mbt13session__core11j__get__int(root, "resyncClientsCount"), 0);
  const check_ooo = has_raw && (frame_candidates > 0 || (frame_deleted > 0 || ooo_len > 0));
  const buffer_for_rev = is_write && (revoked_len > 0 || (pending_cands_len > 0 || (ooo_len > 0 || has_unlocked)));
  const persist_deferred = pending_cands_len !== cands_before || (ooo_len !== ooo_before || ooo_mutated);
  const atomic_broadcast = excised_any || drained_any;
  const resync_pending = resync_count > 0 && (drained_any || ooo_len === 0);
  const _bind$2 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "checkOooDefer", check_ooo ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "bufferForRevocation", buffer_for_rev ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "persistDeferred", persist_deferred ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "atomicBroadcast", atomic_broadcast ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "resyncPendingClients", resync_pending ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(res), false, 0, undefined);
}
export { _M0FP37xmatrix8hub__mbt13session__core20page__principal__key as pagePrincipalKey, _M0FP37xmatrix8hub__mbt13session__core26page__co__writer__run__key as pageCoWriterRunKey, _M0FP37xmatrix8hub__mbt13session__core27page__markdown__fingerprint as pageMarkdownFingerprint, _M0FP37xmatrix8hub__mbt13session__core23page__agent__client__id as pageAgentClientId, _M0FP37xmatrix8hub__mbt13session__core31classify__page__update__lineage as classifyPageUpdateLineage, _M0FP37xmatrix8hub__mbt13session__core31plan__page__sync__receive__json as planPageSyncReceiveJson, _M0FP37xmatrix8hub__mbt13session__core35plan__page__persist__chunking__json as planPagePersistChunkingJson, _M0FP37xmatrix8hub__mbt13session__core37filter__persisted__page__agents__json as filterPersistedPageAgentsJson, _M0FP37xmatrix8hub__mbt13session__core30plan__page__restore__migration as planPageRestoreMigration, _M0FP37xmatrix8hub__mbt13session__core31plan__page__pg__head__reconcile as planPagePgHeadReconcile, _M0FP37xmatrix8hub__mbt13session__core32plan__page__shard__restore__json as planPageShardRestoreJson, _M0FP37xmatrix8hub__mbt13session__core37principal__subject__to__write__budget as principalSubjectToWriteBudget, _M0FP37xmatrix8hub__mbt13session__core37format__program__guard__message__json as formatProgramGuardMessageJson, _M0FP37xmatrix8hub__mbt13session__core43format__bloat__growth__error__message__json as formatBloatGrowthErrorMessageJson, _M0FP37xmatrix8hub__mbt13session__core37build__bloat__hygiene__warnings__json as buildBloatHygieneWarningsJson, _M0FP37xmatrix8hub__mbt13session__core37plan__page__commit__attribution__json as planPageCommitAttributionJson, _M0FP37xmatrix8hub__mbt13session__core24plan__page__reload__json as planPageReloadJson, _M0FP37xmatrix8hub__mbt13session__core37build__page__schedule__problems__json as buildPageScheduleProblemsJson, _M0FP37xmatrix8hub__mbt13session__core25build__page__notice__json as buildPageNoticeJson, _M0FP37xmatrix8hub__mbt13session__core37plan__page__submit__edit__bloat__json as planPageSubmitEditBloatJson, _M0FP37xmatrix8hub__mbt13session__core31update__seen__co__writers__json as updateSeenCoWritersJson, _M0FP37xmatrix8hub__mbt13session__core34is__cowriter__unchanged__reconnect as isCoWriterUnchangedReconnect, _M0FP37xmatrix8hub__mbt13session__core29next__agent__awareness__clock as nextAgentAwarenessClock, _M0FP37xmatrix8hub__mbt13session__core25plan__renew__agents__json as planRenewAgentsJson, _M0FP37xmatrix8hub__mbt13session__core37plan__drop__outdated__awareness__json as planDropOutdatedAwarenessJson, _M0FP37xmatrix8hub__mbt13session__core36merge__agent__awareness__state__json as mergeAgentAwarenessStateJson, _M0FP37xmatrix8hub__mbt13session__core43plan__cowriter__disconnect__awareness__json as planCoWriterDisconnectAwarenessJson, _M0FP37xmatrix8hub__mbt13session__core38build__agent__awareness__payload__json as buildAgentAwarenessPayloadJson, _M0FP37xmatrix8hub__mbt13session__core28compute__page__present__json as computePagePresentJson, _M0FP37xmatrix8hub__mbt13session__core34plan__page__output__precheck__json as planPageOutputPrecheckJson, _M0FP37xmatrix8hub__mbt13session__core36is__native__output__connection__json as isNativeOutputConnectionJson, _M0FP37xmatrix8hub__mbt13session__core26plan__cowriter__send__json as planCoWriterSendJson, _M0FP37xmatrix8hub__mbt13session__core41should__dispatch__cowriter__socket__reply as shouldDispatchCoWriterSocketReply, _M0FP37xmatrix8hub__mbt13session__core26filter__page__people__json as filterPagePeopleJson, _M0FP37xmatrix8hub__mbt13session__core36plan__page__output__apply__pre__json as planPageOutputApplyPreJson, _M0FP37xmatrix8hub__mbt13session__core45merge__saved__with__recorded__xml__node__json as mergeSavedWithRecordedXmlNodeJson, _M0FP37xmatrix8hub__mbt13session__core28block__stream__keyframe__due as blockStreamKeyframeDue, _M0FP37xmatrix8hub__mbt13session__core27is__permanent__flush__error as isPermanentFlushError, _M0FP37xmatrix8hub__mbt13session__core28combine__agent__stream__body as combineAgentStreamBody, _M0FP37xmatrix8hub__mbt13session__core26is__agent__stream__expired as isAgentStreamExpired, _M0FP37xmatrix8hub__mbt13session__core36evaluate__agent__stream__guard__json as evaluateAgentStreamGuardJson, _M0FP37xmatrix8hub__mbt13session__core31plan__agent__stream__open__json as planAgentStreamOpenJson, _M0FP37xmatrix8hub__mbt13session__core32plan__agent__stream__delta__json as planAgentStreamDeltaJson, _M0FP37xmatrix8hub__mbt13session__core36build__streaming__state__frame__json as buildStreamingStateFrameJson, _M0FP37xmatrix8hub__mbt13session__core37plan__agent__stream__close__pre__json as planAgentStreamClosePreJson, _M0FP37xmatrix8hub__mbt13session__core35plan__agent__stream__rollback__json as planAgentStreamRollbackJson, _M0FP37xmatrix8hub__mbt13session__core25plan__flush__policy__json as planFlushPolicyJson, _M0FP37xmatrix8hub__mbt13session__core32plan__flush__commit__error__json as planFlushCommitErrorJson, _M0FP37xmatrix8hub__mbt13session__core32should__hibernate__after__settle as shouldHibernateAfterSettle, _M0FP37xmatrix8hub__mbt13session__core35build__channel__block__notice__json as buildChannelBlockNoticeJson, _M0FP37xmatrix8hub__mbt13session__core30plan__external__metadata__json as planExternalMetadataJson, _M0FP37xmatrix8hub__mbt13session__core38build__revoked__restore__context__json as buildRevokedRestoreContextJson, _M0FP37xmatrix8hub__mbt13session__core30plan__excise__yjs__items__json as planExciseYjsItemsJson, _M0FP37xmatrix8hub__mbt13session__core38plan__restore__dropped__children__json as planRestoreDroppedChildrenJson, _M0FP37xmatrix8hub__mbt13session__core35plan__restore__element__attrs__json as planRestoreElementAttrsJson, _M0FP37xmatrix8hub__mbt13session__core37plan__restore__text__insertions__json as planRestoreTextInsertionsJson, _M0FP37xmatrix8hub__mbt13session__core34plan__restore__text__formats__json as planRestoreTextFormatsJson, _M0FP37xmatrix8hub__mbt13session__core34classify__yjs__recovery__ops__json as classifyYjsRecoveryOpsJson, _M0FP37xmatrix8hub__mbt13session__core38collect__live__recovery__op__ids__json as collectLiveRecoveryOpIdsJson, _M0FP37xmatrix8hub__mbt13session__core39clear__settled__recovery__op__ids__json as clearSettledRecoveryOpIdsJson, _M0FP37xmatrix8hub__mbt13session__core28read__yjs__range__text__json as readYjsRangeTextJson, _M0FP37xmatrix8hub__mbt13session__core30plan__delete__yjs__range__json as planDeleteYjsRangeJson, _M0FP37xmatrix8hub__mbt13session__core40should__delete__legacy__fallback__anchor as shouldDeleteLegacyFallbackAnchor, _M0FP37xmatrix8hub__mbt13session__core42decode__recovery__anchor__candidates__json as decodeRecoveryAnchorCandidatesJson, _M0FP37xmatrix8hub__mbt13session__core41hydrate__persisted__recovery__state__json as hydratePersistedRecoveryStateJson, _M0FP37xmatrix8hub__mbt13session__core49resolve__incoming__revoked__anchor__matches__json as resolveIncomingRevokedAnchorMatchesJson, _M0FP37xmatrix8hub__mbt13session__core31build__presync__xml__node__json as buildPreSyncXmlNodeJson, _M0FP37xmatrix8hub__mbt13session__core34build__presync__text__ranges__json as buildPreSyncTextRangesJson, _M0FP37xmatrix8hub__mbt13session__core39partition__integrated__candidates__json as partitionIntegratedCandidatesJson, _M0FP37xmatrix8hub__mbt13session__core38filter__revoked__deleted__ranges__json as filterRevokedDeletedRangesJson, _M0FP37xmatrix8hub__mbt13session__core43extract__unlockable__pending__indices__json as extractUnlockablePendingIndicesJson, _M0FP37xmatrix8hub__mbt13session__core33plan__ooo__queue__admission__json as planOooQueueAdmissionJson, _M0FP37xmatrix8hub__mbt13session__core41plan__post__sync__write__transition__json as planPostSyncWriteTransitionJson, _M0FP37xmatrix8hub__mbt13session__core30plan__sync__frame__flags__json as planSyncFrameFlagsJson }
//# sourceMappingURL=session_core.js.map
