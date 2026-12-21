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
var $bytes_literal$0 = new Uint8Array([83,81,76,105,116,101,32,102,111,114,109,97,116,32,51,0]);
function _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Null() {}
_M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Null.prototype.$tag = 0;
var _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Null__ = new _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Null();
function _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal3Int(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal3Int.prototype.$tag = 1;
function _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal5Float(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal5Float.prototype.$tag = 2;
function _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Text(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Text.prototype.$tag = 3;
function _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Blob() {}
_M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Blob.prototype.$tag = 4;
var _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Blob__ = new _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Blob();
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
function _M0TPB4IterGUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(param0, param1) {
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
function _M0TPB3MapGsRPC14json4JsonE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB3MapGlbE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGsbE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGlbE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGszE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRPB5ArrayGRPB3MapGsRPC14json4JsonEEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB8MutLocalGORPB5EntryGssEE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGiE(param0) {
  this.val = param0;
}
var $bytes_literal$1 = new Uint8Array();
function _M0TPB12MutArrayViewGUssEE(param0, param1, param2) {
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
function _M0TPC15bytes9BytesView(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
var _M0FPC28encoding4utf823decode__utf8__lossy__js = ((preserveBOMDecoder, dropBOMDecoder) => function(bytes, start, len, preserveBOM) {
   const end = start + len;
   const slice = bytes.subarray(start, end);
   const decoder = preserveBOM ? preserveBOMDecoder : dropBOMDecoder;
   return decoder.decode(slice);
 })(
   new TextDecoder("utf-8", { ignoreBOM: true }),
   new TextDecoder("utf-8", { ignoreBOM: false }),
 );
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGsE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUssEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGsEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import11AssetLookup(param0, param1, param2) {
  this.asset_paths = param0;
  this.by_lower_path = param1;
  this.by_lower_base = param2;
}
function $i64_trunc_f64(a) {
  if (Number.isNaN(a)) return 0n;
  if (a >= 9223372036854775807) return 9223372036854775807n;
  if (a <= -9223372036854775808) return 9223372036854775808n;
  return BigInt.asUintN(64, BigInt(Math.trunc(a)));
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPage(param0, param1, param2, param3, param4, param5, param6) {
  this.sourceKey = param0;
  this.parentSourceKey = param1;
  this.exportPath = param2;
  this.title = param3;
  this.rawBody = param4;
  this.sourceKind = param5;
  this.aliasPaths = param6;
}
function _M0TPB9ArrayViewGsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import24MbtWorkspaceImportResult(param0, param1, param2, param3, param4) {
  this.workspaceName = param0;
  this.pages = param1;
  this.assetPaths = param2;
  this.extractedBinaries = param3;
  this.warnings = param4;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(param0, param1, param2, param3, param4, param5, param6) {
  this.source_key = param0;
  this.parent_source_key = param1;
  this.export_path = param2;
  this.title = param3;
  this.raw_body = param4;
  this.source_kind = param5;
  this.alias_paths = param6;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import19MbtMarkdownH1Result(param0, param1) {
  this.title = param0;
  this.withoutLine = param1;
}
function _M0TPB5ArrayGUssEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0DTPB6ResultGRPC14json4JsonuE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonuE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRPC14json4JsonuE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonuE2Ok.prototype.$tag = 1;
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import19ParsedJsonFileEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import19ParsedJsonFileEntry(param0, param1, param2) {
  this.clean = param0;
  this.dir = param1;
  this.parsed_items = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0DTPB6ResultGduE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGduE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGduE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGduE2Ok.prototype.$tag = 1;
function _M0TP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessage(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.id = param0;
  this.author = param1;
  this.text = param2;
  this.timestamp_ms = param3;
  this.timestamp_label = param4;
  this.parent_id = param5;
  this.attachments = param6;
  this.order_index = param7;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import9DraftPageE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import25MbtWorkspaceImportRawFileE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import25MbtWorkspaceImportRawFile(param0, param1, param2) {
  this.path = param0;
  this.text = param1;
  this.bytes = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import16SlackChannelMeta(param0, param1, param2, param3) {
  this.id = param0;
  this.name = param1;
  this.topic = param2;
  this.purpose = param3;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucket(param0, param1) {
  this.dir = param0;
  this.files = param1;
}
function _M0TPB9ArrayViewGUsUssEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGUsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucket(param0, param1, param2, param3, param4) {
  this.dir = param0;
  this.container_id = param1;
  this.container_title = param2;
  this.raw_messages = param3;
  this.paginated = param4;
}
function _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucket(param0, param1) {
  this.title = param0;
  this.msgs = param1;
}
function _M0TPB5ArrayGRPB5ArrayGsEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucket(param0, param1, param2, param3, param4, param5) {
  this.id = param0;
  this.title = param1;
  this.project_id = param2;
  this.project_name = param3;
  this.messages = param4;
  this.seen_message_ids = param5;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import12SqliteVarint(param0, param1) {
  this.value = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import9SqliteValE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGlE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUlbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGyE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import14SqliteBtreeRow(param0, param1) {
  this.rowid = param0;
  this.values = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import14SqliteBtreeRowE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGRPB3MapGsRPC14json4JsonEEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGUszEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17workspace__import24MbtWorkspaceImportBinaryE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import10ListTagTokE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import10ListTagTok(param0, param1, param2, param3, param4, param5) {
  this.kind = param0;
  this.is_close = param1;
  this.valid = param2;
  this.start = param3;
  this.inner_start = param4;
  this.end = param5;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import24MbtWorkspaceImportBinaryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGyE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUszEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17workspace__import24MbtWorkspaceImportBinary(param0, param1) {
  this.path = param0;
  this.bytes = param1;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS594GUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE = 0;
var _M0MPB4Iter4nextN6constrS595GUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE = 0;
var _M0MPB4Iter4IterN6constrS662GUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3187 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3188 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3189 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3190 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3191 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3192 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3193 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3194 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3195 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3196 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3197 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3198 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3199 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3200 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3201 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3202 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3203 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3204 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3205 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3206 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3207 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3208 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3209 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3210 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3211 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3212 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3213 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3214 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3215 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3216 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3217 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3218 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3219 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3220 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3221 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3222 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3223 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3224 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3225 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3226 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3227 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3228 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3229 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3230 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3231 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3232 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3233 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3234 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3235 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3236 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3237 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3238 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3239 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3240 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3241 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3242 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3243 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3244 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3245 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3246 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3247 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS3187, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3188, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3189, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3190, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3191, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3192, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3193, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3194, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3195, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3196, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3197, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3198, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3199, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3200, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3201, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3202, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3203, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3204, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3205, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3206, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3207, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3208, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3209, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3210, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3211, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3212, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3213, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3214, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3215, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3216, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3217, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3218, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3219, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3220, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3221, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3222, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3223, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3224, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3225, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3226, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3227, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3228, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3229, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3230, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3231, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3232, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3233, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3234, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3235, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3236, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3237, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3238, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3239, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3240, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3241, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3242, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3243, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3244, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3245, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3246, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3247];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS3413 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS3692 = 0n;
var _M0FP37xmatrix13protocol__mbt17workspace__import18has__sqlite__magicN5magicS5850 = $bytes_literal$0;
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FPC28internal7strconv17parse__scientificN8exp__numS3285 = 0n;
var _M0FP37xmatrix13protocol__mbt17workspace__import22decode__sqlite__recordN6constrS5950 = new _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal3Int(0n);
var _M0FP37xmatrix13protocol__mbt17workspace__import22decode__sqlite__recordN6constrS5951 = new _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal3Int(1n);
var _M0FP37xmatrix13protocol__mbt17workspace__import19write__u32__le__hexN10hex__charsS7356 = "0123456789abcdef";
var _M0FP37xmatrix13protocol__mbt17workspace__import35parse__docx__xml__to__markdown__mbtN12open__needleS7517 = "<w:hyperlink";
var _M0FP37xmatrix13protocol__mbt17workspace__import35parse__docx__xml__to__markdown__mbtN13close__needleS7518 = "</w:hyperlink>";
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix13protocol__mbt17workspace__import10ListTagTokEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGyEE(dst, dst_offset, src, src_offset, len) {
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
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix13protocol__mbt17workspace__import10ListTagTokEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGyE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGyEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGlE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGlE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGyE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Uint8Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGyE(dst, dst_offset, src, src_offset, blit_len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGyE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGyE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0IP016_24default__implPB4Show6outputGlE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC15int645Int64PB4Show10to__string(self));
}
function _M0IP016_24default__implPB4Show6outputGiE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC13int3IntPB4Show10to__string(self));
}
function _M0IP016_24default__implPB4Show6outputGsE(self, logger) {
  logger.method_table.method_0(logger.self, self);
}
function _M0MPB4Iter4nextGUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(self) {
  const _func = self.f;
  const result = _func();
  const _bind = self.size_hint;
  if (result === undefined) {
    self.size_hint = _M0MPB4Iter4nextN6constrS595GUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS594GUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE;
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
function _M0MPB4Iter4IterGUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(f, size_hint) {
  let size_hint$2;
  if (size_hint === undefined) {
    size_hint$2 = undefined;
  } else {
    const _Some = size_hint;
    const _n = _Some;
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS662GUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE;
  }
  return new _M0TPB4IterGUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(f, size_hint$2);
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
function _M0MPC15array5Array8capacityGyE(self) {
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
function _M0MPC15array5Array14resize__bufferGyE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = new Uint8Array([]);
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGyE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array7reallocGlE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGlE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGlE(self, new_cap);
}
function _M0MPC15array5Array7reallocGyE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGyE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGyE(self, new_cap);
}
function _M0MPC15array5Array4pushGlE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGlE(self, self.len + 1 | 0);
  }
  const length = self.len;
  self.buf[length] = value;
  self.len = length + 1 | 0;
}
function _M0MPC15array5Array4pushGyE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGyE(self, self.len + 1 | 0);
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
function _M0IPC15int645Int64PB4Show10to__string(self) {
  return _M0MPC15int645Int6418to__string_2einner(self, 10);
}
function _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(array) {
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
function _M0FPB8new__mapGlbE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGlbE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0MPB3Map20add__entry__to__tailGlbE(self, idx, entry) {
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
function _M0MPB3Map10set__entryGlbE(self, entry, new_idx) {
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
function _M0MPB3Map10push__awayGlbE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGlbE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGlbE(self, entry$2, idx$2);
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
function _M0MPB3Map20rehash__place__entryGlbE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGlbE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGlbE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGlbE(self, idx, outer);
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
function _M0MPB3Map4growGlbE(self) {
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
      _M0MPB3Map20rehash__place__entryGlbE(self, _e);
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
function _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(_bind$2, _bind$3, psl, hash, key, value);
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
function _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGlbE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGlbE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGlbE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGlbE(self, idx, entry);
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
          _M0MPB3Map4growGlbE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGlbE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGlbE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGlbE(self, idx, entry);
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
function _M0MPB3Map15set__with__hashGszE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGszE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGszE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRPB5ArrayGRPB3MapGsRPC14json4JsonEEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB5ArrayGRPB3MapGsRPC14json4JsonEEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB5ArrayGRPB3MapGsRPC14json4JsonEEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE(_bind$2, _bind$3, psl, hash, key, value);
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
function _M0MPB3Map3setGsiE(self, key, value) {
  _M0MPB3Map15set__with__hashGsiE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGssE(self, key, value) {
  _M0MPB3Map15set__with__hashGssE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGsEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGsEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGlbE(self, key, value) {
  _M0MPB3Map15set__with__hashGlbE(self, key, value, _M0IPC15int645Int64PB4Hash4hash(key));
}
function _M0MPB3Map3setGsUssEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsUssEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGszE(self, key, value) {
  _M0MPB3Map15set__with__hashGszE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGRPB3MapGsRPC14json4JsonEEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGRPB3MapGsRPC14json4JsonEEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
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
function _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(arr, capacity) {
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
      _M0MPB3Map3setGsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(m, e._0, e._1);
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
function _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGlbE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGlbE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGlbE(m, e._0, e._1);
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
function _M0MPB3Map3MapGszE(arr, capacity) {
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
      _M0MPB3Map3setGszE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRPB5ArrayGRPB3MapGsRPC14json4JsonEEE(arr, capacity) {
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
      _M0MPB3Map3setGsRPB5ArrayGRPB3MapGsRPC14json4JsonEEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE(m, e._0, e._1);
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
function _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketE(self, key) {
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
function _M0MPB3Map3getGsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaE(self, key) {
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
function _M0MPB3Map3getGsRPB5ArrayGRPB3MapGsRPC14json4JsonEEE(self, key) {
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
function _M0MPB3Map8containsGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(self, key) {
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
function _M0MPB3Map8containsGlbE(self, key) {
  const hash = _M0IPC15int645Int64PB4Hash4hash(key);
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
      if (_entry.hash === hash && BigInt.asUintN(64, _entry.key) === BigInt.asUintN(64, key)) {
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
function _M0MPB3Map8containsGszE(self, key) {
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
function _M0MPB3Map8containsGsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE(self, key) {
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
function _M0MPB3Map4iterGssE(self) {
  const curr_entry = new _M0TPB8MutLocalGORPB5EntryGssEE(self.head);
  const len = self.size;
  const remaining = new _M0TPB8MutLocalGiE(len);
  return _M0MPB4Iter4IterGUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(() => {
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
function _M0MPB3Map5iter2GssE(self) {
  return _M0MPB3Map4iterGssE(self);
}
function _M0MPB5Iter24nextGssE(self) {
  return _M0MPB4Iter4nextGUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(self);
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
function _M0MPC16double6Double5trunc(_tmp) {
  return Math.trunc(_tmp);
}
function _M0MPC15bytes5Bytes24unsafe__read__uint16__le(bytes, index) {
  const _p = bytes[index];
  const _p$2 = bytes[index + 1 | 0];
  const _p$3 = _p$2 << 8 & 65535;
  return (_p | _p$3) & 65535;
}
function _M0MPC15bytes5Bytes24unsafe__read__uint16__be(bytes, index) {
  const _p = bytes[index];
  const _p$2 = _p << 8 & 65535;
  const _p$3 = bytes[index + 1 | 0];
  return (_p$2 | _p$3) & 65535;
}
function _M0MPC15bytes5Bytes11from__array(arr) {
  const len = arr.end - arr.start | 0;
  if (len === 0) {
    return $bytes_literal$1;
  }
  const result = _M0MPB18UninitializedArray23unsafe__make__and__blitGyE(arr.buf, len, arr.start, 0, len);
  return result;
}
function _M0MPC15array12MutArrayView4swapGUssEE(arr, i, j) {
  const temp = arr.buf[arr.start + i | 0];
  arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
  arr.buf[arr.start + j | 0] = temp;
}
function _M0MPC15array12MutArrayView5sliceGUssEE(arr, start, end) {
  const _bind = arr.end - arr.start | 0;
  if (start < 0 || (start > end || end > _bind)) {
    $panic();
  }
  return new _M0TPB12MutArrayViewGUssEE(arr.buf, start + arr.start | 0, end + arr.start | 0);
}
function _M0MPC15array12MutArrayView14rev__in__placeGUssEE(arr) {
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
function _M0FPB19fixed__bubble__sortGsE(arr) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j > 0 && _M0IP016_24default__implPB7Compare2gtGsE(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0])) {
          _M0MPC15array12MutArrayView4swapGUssEE(arr, j, j - 1 | 0);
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
function _M0FPB20fixed__choose__pivotN7sort__2S2719GsE(_env, a, b) {
  const arr = _env._1;
  const swaps = _env._0;
  if (_M0IP016_24default__implPB7Compare2gtGsE(arr.buf[arr.start + a | 0], arr.buf[arr.start + b | 0])) {
    _M0MPC15array12MutArrayView4swapGUssEE(arr, a, b);
    swaps.val = swaps.val + 1 | 0;
    return;
  } else {
    return;
  }
}
function _M0FPB20fixed__choose__pivotN7sort__3S2720GsE(_env, a, b, c) {
  _M0FPB20fixed__choose__pivotN7sort__2S2719GsE(_env, a, b);
  _M0FPB20fixed__choose__pivotN7sort__2S2719GsE(_env, b, c);
  _M0FPB20fixed__choose__pivotN7sort__2S2719GsE(_env, a, b);
}
function _M0FPB20fixed__choose__pivotGsE(arr) {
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
      _M0FPB20fixed__choose__pivotN7sort__3S2720GsE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB20fixed__choose__pivotN7sort__3S2720GsE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB20fixed__choose__pivotN7sort__3S2720GsE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB20fixed__choose__pivotN7sort__3S2720GsE(_env, a, b, c);
  }
  if (swaps.val === 12) {
    _M0MPC15array12MutArrayView14rev__in__placeGUssEE(arr);
    return { _0: (len - b | 0) - 1 | 0, _1: true };
  } else {
    return { _0: b, _1: swaps.val === 0 };
  }
}
function _M0FPB17fixed__sift__downGsE(arr, index) {
  const len = arr.end - arr.start | 0;
  let _tmp = index;
  let _tmp$2 = (Math.imul(index, 2) | 0) + 1 | 0;
  while (true) {
    const index$2 = _tmp;
    const child = _tmp$2;
    if (child < len) {
      const child$2 = (child + 1 | 0) < len && _M0IP016_24default__implPB7Compare2ltGsE(arr.buf[arr.start + child | 0], arr.buf[arr.start + (child + 1 | 0) | 0]) ? child + 1 | 0 : child;
      if (_M0IP016_24default__implPB7Compare2geGsE(arr.buf[arr.start + index$2 | 0], arr.buf[arr.start + child$2 | 0])) {
        return undefined;
      }
      _M0MPC15array12MutArrayView4swapGUssEE(arr, index$2, child$2);
      _tmp = child$2;
      _tmp$2 = (Math.imul(child$2, 2) | 0) + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB17fixed__heap__sortGsE(arr) {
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
      _M0FPB17fixed__sift__downGsE(arr, i);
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
      _M0MPC15array12MutArrayView4swapGUssEE(arr, 0, i);
      _M0FPB17fixed__sift__downGsE(_M0MPC15array12MutArrayView5sliceGUssEE(arr, 0, i), 0);
      _tmp$3 = i - 1 | 0;
      _tmp$4 = i > 1;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB16fixed__partitionGsE(arr, pivot_index) {
  _M0MPC15array12MutArrayView4swapGUssEE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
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
      if (_M0IP016_24default__implPB7Compare2ltGsE(arr.buf[arr.start + j | 0], pivot)) {
        if (i !== j) {
          _M0MPC15array12MutArrayView4swapGUssEE(arr, i, j);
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
      _M0MPC15array12MutArrayView4swapGUssEE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
      return { _0: i, _1: partitioned };
    }
  }
}
function _M0FPB24fixed__try__bubble__sortGsE(arr) {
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
        if (j > 0 && _M0IP016_24default__implPB7Compare2gtGsE(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0])) {
          _M0MPC15array12MutArrayView4swapGUssEE(arr, j, j - 1 | 0);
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
function _M0FPB18fixed__quick__sortGsE(arr, pred, limit) {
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
        _M0FPB19fixed__bubble__sortGsE(arr$2);
      }
      return undefined;
    }
    if (limit$2 === 0) {
      _M0FPB17fixed__heap__sortGsE(arr$2);
      return undefined;
    }
    const _bind = _M0FPB20fixed__choose__pivotGsE(arr$2);
    const _pivot_index = _bind._0;
    const _likely_sorted = _bind._1;
    if (was_partitioned && (balanced && _likely_sorted)) {
      if (_M0FPB24fixed__try__bubble__sortGsE(arr$2)) {
        return undefined;
      }
    }
    const _bind$2 = _M0FPB16fixed__partitionGsE(arr$2, _pivot_index);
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
        _tmp$2 = _M0MPC15array12MutArrayView5sliceGUssEE(arr$2, i, len);
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
    const left = _M0MPC15array12MutArrayView5sliceGUssEE(arr$2, 0, _pivot);
    const right = _M0MPC15array12MutArrayView5sliceGUssEE(arr$2, _pivot + 1 | 0, len);
    if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
      _M0FPB18fixed__quick__sortGsE(left, pred$2, limit$3);
      _tmp = limit$3;
      _tmp$2 = right;
      _tmp$3 = arr$2.buf[arr$2.start + _pivot | 0];
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    } else {
      _M0FPB18fixed__quick__sortGsE(right, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
      _tmp = limit$3;
      _tmp$2 = left;
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    }
  }
}
function _M0MPC15array12MutArrayView4sortGsE(self) {
  _M0FPB18fixed__quick__sortGsE(self, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
}
function _M0FPB23fixed__bubble__sort__byGUssEE(arr, cmp) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGUssEE(arr, j, j - 1 | 0);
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
function _M0FPB24fixed__choose__pivot__byN7sort__2S2825GUssEE(_env, a, b) {
  const swaps = _env._2;
  const cmp = _env._1;
  const arr = _env._0;
  if (cmp(arr.buf[arr.start + a | 0], arr.buf[arr.start + b | 0]) > 0) {
    _M0MPC15array12MutArrayView4swapGUssEE(arr, a, b);
    swaps.val = swaps.val + 1 | 0;
    return;
  } else {
    return;
  }
}
function _M0FPB24fixed__choose__pivot__byN7sort__3S2826GUssEE(_env, a, b, c) {
  _M0FPB24fixed__choose__pivot__byN7sort__2S2825GUssEE(_env, a, b);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2825GUssEE(_env, b, c);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2825GUssEE(_env, a, b);
}
function _M0FPB24fixed__choose__pivot__byGUssEE(arr, cmp) {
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
      _M0FPB24fixed__choose__pivot__byN7sort__3S2826GUssEE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2826GUssEE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2826GUssEE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB24fixed__choose__pivot__byN7sort__3S2826GUssEE(_env, a, b, c);
  }
  if (swaps.val === 12) {
    _M0MPC15array12MutArrayView14rev__in__placeGUssEE(arr);
    return { _0: (len - b | 0) - 1 | 0, _1: true };
  } else {
    return { _0: b, _1: swaps.val === 0 };
  }
}
function _M0FPB21fixed__sift__down__byGUssEE(arr, index, cmp) {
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
      _M0MPC15array12MutArrayView4swapGUssEE(arr, index$2, child$2);
      _tmp = child$2;
      _tmp$2 = (Math.imul(child$2, 2) | 0) + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB21fixed__heap__sort__byGUssEE(arr, cmp) {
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
      _M0FPB21fixed__sift__down__byGUssEE(arr, i, cmp);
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
      _M0MPC15array12MutArrayView4swapGUssEE(arr, 0, i);
      _M0FPB21fixed__sift__down__byGUssEE(_M0MPC15array12MutArrayView5sliceGUssEE(arr, 0, i), 0, cmp);
      _tmp$3 = i - 1 | 0;
      _tmp$4 = i > 1;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB20fixed__partition__byGUssEE(arr, cmp, pivot_index) {
  _M0MPC15array12MutArrayView4swapGUssEE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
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
          _M0MPC15array12MutArrayView4swapGUssEE(arr, i, j);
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
      _M0MPC15array12MutArrayView4swapGUssEE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
      return { _0: i, _1: partitioned };
    }
  }
}
function _M0FPB28fixed__try__bubble__sort__byGUssEE(arr, cmp) {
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
          _M0MPC15array12MutArrayView4swapGUssEE(arr, j, j - 1 | 0);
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
function _M0FPB22fixed__quick__sort__byGUssEE(arr, cmp, pred, limit) {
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
        _M0FPB23fixed__bubble__sort__byGUssEE(arr$2, cmp);
      }
      return undefined;
    }
    if (limit$2 === 0) {
      _M0FPB21fixed__heap__sort__byGUssEE(arr$2, cmp);
      return undefined;
    }
    const _bind = _M0FPB24fixed__choose__pivot__byGUssEE(arr$2, cmp);
    const _pivot_index = _bind._0;
    const _likely_sorted = _bind._1;
    if (was_partitioned && (balanced && _likely_sorted)) {
      if (_M0FPB28fixed__try__bubble__sort__byGUssEE(arr$2, cmp)) {
        return undefined;
      }
    }
    const _bind$2 = _M0FPB20fixed__partition__byGUssEE(arr$2, cmp, _pivot_index);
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
        _tmp$2 = _M0MPC15array12MutArrayView5sliceGUssEE(arr$2, i, len);
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
    const left = _M0MPC15array12MutArrayView5sliceGUssEE(arr$2, 0, _pivot);
    const right = _M0MPC15array12MutArrayView5sliceGUssEE(arr$2, _pivot + 1 | 0, len);
    if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
      _M0FPB22fixed__quick__sort__byGUssEE(left, cmp, pred$2, limit$3);
      _tmp = limit$3;
      _tmp$2 = right;
      _tmp$3 = arr$2.buf[arr$2.start + _pivot | 0];
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    } else {
      _M0FPB22fixed__quick__sort__byGUssEE(right, cmp, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
      _tmp = limit$3;
      _tmp$2 = left;
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    }
  }
}
function _M0MPC15array12MutArrayView8sort__byGUssEE(self, cmp) {
  _M0FPB22fixed__quick__sort__byGUssEE(self, cmp, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
}
function _M0MPC15array5Array4sortGsE(self) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView4sortGsE(new _M0TPB12MutArrayViewGsE(self.buf, 0, _bind));
}
function _M0MPC15array5Array8sort__byGUssEE(self, cmp) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView8sort__byGUssEE(new _M0TPB12MutArrayViewGUssEE(self.buf, 0, _bind), cmp);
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS3285, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS3413;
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
    return _M0FPC14json12checked__mulN6constrS3692;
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
function _M0FPC28encoding5utf1616drop__utf16__bom(bytes, ignore_bom, endianness) {
  if (ignore_bom) {
    _L: {
      if (endianness === 0) {
        _L$2: {
          if ((bytes.end - bytes.start | 0) >= 2) {
            const _x = bytes.buf[bytes.start];
            if (_x === 255) {
              const _x$2 = bytes.buf[bytes.start + 1 | 0];
              if (_x$2 === 254) {
                return new _M0TPC15bytes9BytesView(bytes.buf, bytes.start + 2 | 0, bytes.end);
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
        break _L;
      } else {
        break _L;
      }
    }
    _L$2: {
      if (endianness === 1) {
        _L$3: {
          if ((bytes.end - bytes.start | 0) >= 2) {
            const _x = bytes.buf[bytes.start];
            if (_x === 254) {
              const _x$2 = bytes.buf[bytes.start + 1 | 0];
              if (_x$2 === 255) {
                return new _M0TPC15bytes9BytesView(bytes.buf, bytes.start + 2 | 0, bytes.end);
              } else {
                break _L$3;
              }
            } else {
              break _L$3;
            }
          } else {
            break _L$3;
          }
        }
        break _L$2;
      } else {
        break _L$2;
      }
    }
    return bytes;
  } else {
    return bytes;
  }
}
function _M0FPC28encoding5utf1621decode__lossy_2einner(bytes, ignore_bom, endianness) {
  const bytes$2 = _M0FPC28encoding5utf1616drop__utf16__bom(bytes, ignore_bom, endianness);
  if (2 === 0) {
    $panic();
  }
  const _tmp = (bytes$2.end - bytes$2.start | 0) / 2 | 0;
  if (2 === 0) {
    $panic();
  }
  const builder = _M0MPB13StringBuilder21StringBuilder_2einner(_tmp + ((bytes$2.end - bytes$2.start | 0) % 2 | 0) | 0);
  if (endianness === 0) {
    let _tmp$2 = bytes$2.buf;
    let _tmp$3 = bytes$2.start;
    let _tmp$4 = bytes$2.end;
    while (true) {
      const x_buf = _tmp$2;
      const x_start = _tmp$3;
      const x_end = _tmp$4;
      let rest;
      let ch;
      _L: {
        let rest$2;
        _L$2: {
          if ((x_end - x_start | 0) === 0) {
            break;
          } else {
            if ((x_end - x_start | 0) >= 4) {
              const _x = _M0MPC15bytes5Bytes24unsafe__read__uint16__le(x_buf, x_start);
              if (_x >>> 0 >= 55296 >>> 0 && _x >>> 0 <= 56319 >>> 0) {
                const _x$2 = _M0MPC15bytes5Bytes24unsafe__read__uint16__le(x_buf, x_start + 2 | 0);
                if (_x$2 >>> 0 >= 56320 >>> 0 && _x$2 >>> 0 <= 57343 >>> 0) {
                  const _bind = x_start + 4 | 0;
                  const ch$2 = ((_x - 55296 << 10) + (_x$2 - 56320 | 0) | 0) + 65536 | 0;
                  if (ch$2 > 1114111) {
                    _M0IPB13StringBuilderPB6Logger11write__char(builder, 65533);
                  } else {
                    _M0IPB13StringBuilderPB6Logger11write__char(builder, ch$2);
                  }
                  _tmp$3 = _bind;
                  continue;
                } else {
                  const _x$3 = new _M0TPC15bytes9BytesView(x_buf, x_start + 2 | 0, x_end);
                  rest$2 = _x$3;
                  break _L$2;
                }
              } else {
                if (_x >>> 0 >= 55296 >>> 0 && _x >>> 0 <= 57343 >>> 0) {
                  const _x$2 = new _M0TPC15bytes9BytesView(x_buf, x_start + 2 | 0, x_end);
                  rest$2 = _x$2;
                  break _L$2;
                } else {
                  const _x$2 = new _M0TPC15bytes9BytesView(x_buf, x_start + 2 | 0, x_end);
                  rest = _x$2;
                  ch = _x;
                  break _L;
                }
              }
            } else {
              if ((x_end - x_start | 0) >= 2) {
                const _x = _M0MPC15bytes5Bytes24unsafe__read__uint16__le(x_buf, x_start);
                if (_x >>> 0 >= 55296 >>> 0 && _x >>> 0 <= 57343 >>> 0) {
                  const _x$2 = new _M0TPC15bytes9BytesView(x_buf, x_start + 2 | 0, x_end);
                  rest$2 = _x$2;
                  break _L$2;
                } else {
                  const _x$2 = new _M0TPC15bytes9BytesView(x_buf, x_start + 2 | 0, x_end);
                  rest = _x$2;
                  ch = _x;
                  break _L;
                }
              } else {
                _M0IPB13StringBuilderPB6Logger11write__char(builder, 65533);
                break;
              }
            }
          }
        }
        _M0IPB13StringBuilderPB6Logger11write__char(builder, 65533);
        _tmp$2 = rest$2.buf;
        _tmp$3 = rest$2.start;
        _tmp$4 = rest$2.end;
        continue;
      }
      _M0IPB13StringBuilderPB6Logger11write__char(builder, ch);
      _tmp$2 = rest.buf;
      _tmp$3 = rest.start;
      _tmp$4 = rest.end;
      continue;
    }
  } else {
    let _tmp$2 = bytes$2.buf;
    let _tmp$3 = bytes$2.start;
    let _tmp$4 = bytes$2.end;
    while (true) {
      const x_buf = _tmp$2;
      const x_start = _tmp$3;
      const x_end = _tmp$4;
      let rest;
      let ch;
      _L: {
        let rest$2;
        _L$2: {
          if ((x_end - x_start | 0) === 0) {
            break;
          } else {
            if ((x_end - x_start | 0) >= 4) {
              const _x = _M0MPC15bytes5Bytes24unsafe__read__uint16__be(x_buf, x_start);
              if (_x >>> 0 >= 55296 >>> 0 && _x >>> 0 <= 56319 >>> 0) {
                const _x$2 = _M0MPC15bytes5Bytes24unsafe__read__uint16__be(x_buf, x_start + 2 | 0);
                if (_x$2 >>> 0 >= 56320 >>> 0 && _x$2 >>> 0 <= 57343 >>> 0) {
                  const _bind = x_start + 4 | 0;
                  const ch$2 = ((_x - 55296 << 10) + (_x$2 - 56320 | 0) | 0) + 65536 | 0;
                  if (ch$2 > 1114111) {
                    _M0IPB13StringBuilderPB6Logger11write__char(builder, 65533);
                  } else {
                    _M0IPB13StringBuilderPB6Logger11write__char(builder, ch$2);
                  }
                  _tmp$3 = _bind;
                  continue;
                } else {
                  const _x$3 = new _M0TPC15bytes9BytesView(x_buf, x_start + 2 | 0, x_end);
                  rest$2 = _x$3;
                  break _L$2;
                }
              } else {
                if (_x >>> 0 >= 55296 >>> 0 && _x >>> 0 <= 57343 >>> 0) {
                  const _x$2 = new _M0TPC15bytes9BytesView(x_buf, x_start + 2 | 0, x_end);
                  rest$2 = _x$2;
                  break _L$2;
                } else {
                  const _x$2 = new _M0TPC15bytes9BytesView(x_buf, x_start + 2 | 0, x_end);
                  rest = _x$2;
                  ch = _x;
                  break _L;
                }
              }
            } else {
              if ((x_end - x_start | 0) >= 2) {
                const _x = _M0MPC15bytes5Bytes24unsafe__read__uint16__be(x_buf, x_start);
                if (_x >>> 0 >= 55296 >>> 0 && _x >>> 0 <= 57343 >>> 0) {
                  const _x$2 = new _M0TPC15bytes9BytesView(x_buf, x_start + 2 | 0, x_end);
                  rest$2 = _x$2;
                  break _L$2;
                } else {
                  const _x$2 = new _M0TPC15bytes9BytesView(x_buf, x_start + 2 | 0, x_end);
                  rest = _x$2;
                  ch = _x;
                  break _L;
                }
              } else {
                _M0IPB13StringBuilderPB6Logger11write__char(builder, 65533);
                break;
              }
            }
          }
        }
        _M0IPB13StringBuilderPB6Logger11write__char(builder, 65533);
        _tmp$2 = rest$2.buf;
        _tmp$3 = rest$2.start;
        _tmp$4 = rest$2.end;
        continue;
      }
      _M0IPB13StringBuilderPB6Logger11write__char(builder, ch);
      _tmp$2 = rest.buf;
      _tmp$3 = rest.start;
      _tmp$4 = rest.end;
      continue;
    }
  }
  return builder.val;
}
function _M0FPC28encoding4utf821decode__lossy_2einner(bytes, ignore_bom) {
  return _M0FPC28encoding4utf823decode__utf8__lossy__js(bytes.buf, bytes.start, bytes.end - bytes.start | 0, !ignore_bom);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import17lower__code__unit(c) {
  return c >= 65 && c <= 90 || (c >= 192 && c <= 214 || c >= 216 && c <= 222) ? c + 32 | 0 : c;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(s, lower_needle, pos) {
  const nlen = lower_needle.length;
  if (pos < 0 || (pos + nlen | 0) > s.length) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < nlen) {
      const _p = pos + i | 0;
      if (_M0FP37xmatrix13protocol__mbt17workspace__import17lower__code__unit(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) !== (i >>> 0 < lower_needle.length ? lower_needle.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(s, lower_suffix) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(s, lower_suffix, s.length - lower_suffix.length | 0);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import31is__non__binary__workspace__ext(path) {
  let _bind_buf = [".sqlite-wal", ".sqlite-shm", ".markdown", ".sqlite3", ".ndjson", ".sqlite", ".jsonl", ".json", ".csv", ".tsv", ".txt", ".md", ".db"];
  let _bind_len = 13;
  const _bind = _bind_len;
  const _bind$2 = _bind_buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const ext = _bind$2[_];
      if (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ext)) {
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
function _M0FP37xmatrix13protocol__mbt17workspace__import23is__binary__asset__file(file) {
  const _bind = file.bytes;
  return _bind === undefined ? false : !_M0FP37xmatrix13protocol__mbt17workspace__import31is__non__binary__workspace__ext(file.path);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import25is__workspace__image__ext(path) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".png") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".jpg") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".jpeg") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".gif") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".webp") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".svg") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".bmp") || _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".avif")))))));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import13is__json__ext(path) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".json") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".jsonl") || _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".ndjson"));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, start, end) {
  const len = s.length;
  const a = start < 0 ? 0 : start > len ? len : start;
  const b = end < a ? a : end > len ? len : end;
  return a === 0 && b === len ? s : a === b ? "" : s.substring(a, b);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import16strip__json__ext(path) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".ndjson") ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(path, 0, path.length - 7 | 0) : _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".jsonl") ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(path, 0, path.length - 6 | 0) : _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".json") ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(path, 0, path.length - 5 | 0) : path;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import21last__index__of__char(s, target) {
  let i = s.length - 1 | 0;
  while (true) {
    if (i >= 0) {
      const _p = i;
      if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === target) {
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
function _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(s, start) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, start, s.length);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(path) {
  const idx = _M0FP37xmatrix13protocol__mbt17workspace__import21last__index__of__char(path, 47);
  return idx < 0 ? path : _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(path, idx + 1 | 0);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import22dedup__preserve__order(items) {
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
        _M0MPC15array5Array4pushGlE(out, item);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import13dedup__sorted(items) {
  const unique = _M0FP37xmatrix13protocol__mbt17workspace__import22dedup__preserve__order(items);
  _M0MPC15array5Array4sortGsE(unique);
  return unique;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(parts, sep) {
  const n = parts.len;
  if (n === 0) {
    return "";
  }
  if (n === 1) {
    if (0 >= parts.len) {
      $panic();
    }
    return parts.buf[0];
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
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
function _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(s, target, from) {
  const len = s.length;
  const start = from < 0 ? 0 : from;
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
function _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(hay, needle, from) {
  const hlen = hay.length;
  const nlen = needle.length;
  const start = from < 0 ? 0 : from;
  if (nlen === 0) {
    return start <= hlen ? start : -1;
  }
  if ((start + nlen | 0) > hlen) {
    return -1;
  }
  const first = 0 >>> 0 < needle.length ? needle.charCodeAt(0) : $oob();
  if (nlen === 1) {
    return _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(hay, first, start);
  }
  const _p = nlen - 1 | 0;
  const last = _p >>> 0 < needle.length ? needle.charCodeAt(_p) : $oob();
  const last_off = nlen - 1 | 0;
  const limit = hlen - nlen | 0;
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i <= limit) {
      let _tmp$2;
      const _p$2 = i + last_off | 0;
      if ((_p$2 >>> 0 < hay.length ? hay.charCodeAt(_p$2) : $oob()) === last) {
        _tmp$2 = (i >>> 0 < hay.length ? hay.charCodeAt(i) : $oob()) === first;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        let ok = true;
        let _tmp$3 = 1;
        while (true) {
          const j = _tmp$3;
          if (j < last_off) {
            const _p$3 = i + j | 0;
            if ((_p$3 >>> 0 < hay.length ? hay.charCodeAt(_p$3) : $oob()) !== (j >>> 0 < needle.length ? needle.charCodeAt(j) : $oob())) {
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
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import17replace__all__str(s, old, new_s) {
  const olen = old.length;
  if (olen === 0) {
    return s;
  }
  const first_hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(s, old, 0);
  if (first_hit < 0) {
    return s;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let hit = first_hit;
  while (true) {
    if (hit >= 0) {
      if (hit > cursor) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, cursor, hit);
        buf.val = `${buf.val}${_p}`;
      }
      buf.val = `${buf.val}${new_s}`;
      cursor = hit + olen | 0;
      hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(s, old, cursor);
      continue;
    } else {
      break;
    }
  }
  if (cursor < s.length) {
    const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(s, cursor);
    buf.val = `${buf.val}${_p}`;
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import11split__char(s, delim) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let start = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === delim) {
        _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, start, i));
        start = i + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, start, len));
  return out;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(path) {
  const normalized = _M0FP37xmatrix13protocol__mbt17workspace__import17replace__all__str(path, "\\", "/");
  const raw_parts = _M0FP37xmatrix13protocol__mbt17workspace__import11split__char(normalized, 47);
  const stack = new _M0TPB5ArrayGsE([], 0);
  const _bind = raw_parts.len;
  const _bind$2 = raw_parts.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const seg = _bind$2[_];
      _L: {
        if (seg.length === 0 || seg === ".") {
          break _L;
        }
        if (seg === "..") {
          if (stack.len > 0) {
            _M0MPC15array5Array3popGsE(stack);
          }
        } else {
          _M0MPC15array5Array4pushGlE(stack, seg);
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(stack, "/");
}
function _M0FP37xmatrix13protocol__mbt17workspace__import19append__utf16__unit(buf, unit) {
  if (unit >= 55296 && unit <= 57343) {
    _M0IPB13StringBuilderPB6Logger11write__char(buf, 65533);
    return;
  } else {
    _M0IPB13StringBuilderPB6Logger11write__char(buf, unit);
    return;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(s) {
  const len = s.length;
  let changed = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix13protocol__mbt17workspace__import17lower__code__unit(c) !== c) {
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
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let run_start = 0;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      const lc = _M0FP37xmatrix13protocol__mbt17workspace__import17lower__code__unit(c);
      if (lc !== c) {
        if (i > run_start) {
          const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, run_start, i);
          buf.val = `${buf.val}${_p}`;
        }
        _M0FP37xmatrix13protocol__mbt17workspace__import19append__utf16__unit(buf, lc);
        run_start = i + 1 | 0;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (run_start < len) {
    const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, run_start, len);
    buf.val = `${buf.val}${_p}`;
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import20build__asset__lookup(files) {
  const raw_paths = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const by_lower_path = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const by_lower_base = _M0MPB3Map3MapGsRPB5ArrayGsEE(new _M0TPB9ArrayViewGUsRPB5ArrayGsEEE(_bind$2, 0, 0), undefined);
  const _bind$3 = files.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const file = files[_];
      _L: {
        if (!_M0FP37xmatrix13protocol__mbt17workspace__import23is__binary__asset__file(file)) {
          break _L;
        }
        const clean = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(file.path);
        if (clean.length === 0) {
          break _L;
        }
        _M0MPC15array5Array4pushGlE(raw_paths, clean);
        _M0MPB3Map3setGssE(by_lower_path, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(clean), clean);
        const base = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(clean));
        const _bind$4 = _M0MPB3Map3getGsRPB5ArrayGsEE(by_lower_base, base);
        if (_bind$4 === undefined) {
          _M0MPB3Map3setGsRPB5ArrayGsEE(by_lower_base, base, new _M0TPB5ArrayGsE([clean], 1));
        } else {
          const _Some = _bind$4;
          const _list = _Some;
          _M0MPC15array5Array4pushGlE(_list, clean);
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix13protocol__mbt17workspace__import11AssetLookup(_M0FP37xmatrix13protocol__mbt17workspace__import13dedup__sorted(raw_paths), by_lower_path, by_lower_base);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(hay, needle) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(hay, needle, 0) >= 0;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(s, needle, pos) {
  const nlen = needle.length;
  if (pos < 0 || (pos + nlen | 0) > s.length) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < nlen) {
      const _p = pos + i | 0;
      if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) !== (i >>> 0 < needle.length ? needle.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix13protocol__mbt17workspace__import15ends__with__str(s, suffix) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(s, suffix, s.length - suffix.length | 0);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import27resolve__local__asset__path(hint, lookup, preferred_dir) {
  const without_scheme = _M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(hint, "file://", 0) ? _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(hint, 7) : hint;
  const cleaned = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(without_scheme);
  if (cleaned.length === 0) {
    return undefined;
  }
  const lower_cleaned = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(cleaned);
  const _bind = _M0MPB3Map3getGssE(lookup.by_lower_path, lower_cleaned);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _direct = _Some;
    return _direct;
  }
  if (preferred_dir.length > 0) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, preferred_dir);
    const _p = "/";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, cleaned);
    const combined = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(_string_builder.val);
    const _bind$2 = _M0MPB3Map3getGssE(lookup.by_lower_path, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(combined));
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _rel_hit = _Some;
      return _rel_hit;
    }
  }
  const base = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(cleaned));
  const _bind$2 = _M0MPB3Map3getGsRPB5ArrayGsEE(lookup.by_lower_base, base);
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    const _matches = _Some;
    if (_matches.len === 0) {
      return undefined;
    } else {
      if (_matches.len === 1) {
        if (0 >= _matches.len) {
          $panic();
        }
        return _matches.buf[0];
      } else {
        if (_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(cleaned, "/")) {
          const suffix = `/${lower_cleaned}`;
          const suffix_matches = new _M0TPB5ArrayGsE([], 0);
          const _bind$3 = _matches.len;
          const _bind$4 = _matches.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind$3) {
              const candidate = _bind$4[_];
              if (_M0FP37xmatrix13protocol__mbt17workspace__import15ends__with__str(_M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(candidate), suffix)) {
                _M0MPC15array5Array4pushGlE(suffix_matches, candidate);
              }
              _tmp = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (suffix_matches.len === 1) {
            if (0 >= suffix_matches.len) {
              $panic();
            }
            return suffix_matches.buf[0];
          } else {
            return undefined;
          }
        } else {
          return undefined;
        }
      }
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(s, prefix) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(s, prefix, 0);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import28resolve__asset__by__id__hint(id_hint, name, lookup) {
  const id_lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(id_hint);
  const base_lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(name));
  const exact_segment = new _M0TPB5ArrayGsE([], 0);
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _p = "/";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, id_lower);
  const _p$2 = "/";
  _string_builder.val = `${_string_builder.val}${_p$2}`;
  const mid_seg = _string_builder.val;
  const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, id_lower);
  const _p$3 = "/";
  _string_builder$2.val = `${_string_builder$2.val}${_p$3}`;
  const start_seg = _string_builder$2.val;
  const _bind = lookup.asset_paths;
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const candidate = _bind$3[_];
      const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(candidate);
      if (_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(lower, mid_seg) || (_M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(lower, start_seg) || _M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(_M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(lower), id_lower))) {
        _M0MPC15array5Array4pushGlE(exact_segment, candidate);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let pool;
  if (exact_segment.len > 0) {
    pool = exact_segment;
  } else {
    const fallback = new _M0TPB5ArrayGsE([], 0);
    const _bind$4 = lookup.asset_paths;
    const _bind$5 = _bind$4.len;
    const _bind$6 = _bind$4.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$5) {
        const candidate = _bind$6[_];
        if (_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(_M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(candidate), id_lower)) {
          _M0MPC15array5Array4pushGlE(fallback, candidate);
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    pool = fallback;
  }
  if (pool.len === 1) {
    if (0 >= pool.len) {
      $panic();
    }
    return pool.buf[0];
  }
  if (pool.len > 1 && base_lower.length > 0) {
    const named = new _M0TPB5ArrayGsE([], 0);
    const _bind$4 = pool.len;
    const _bind$5 = pool.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$4) {
        const candidate = _bind$5[_];
        if (_M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(candidate)) === base_lower) {
          _M0MPC15array5Array4pushGlE(named, candidate);
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (named.len === 1) {
      if (0 >= named.len) {
        $panic();
      }
      return named.buf[0];
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(val) {
  if (val.$tag === 5) {
    const _Array = val;
    const _arr = _Array._0;
    return _arr;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import20format__json__number(n) {
  return n === _M0MPC16double6Double5trunc(n) && (n >= -9007199254740991 && n <= 9007199254740991) ? _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(n), 10) : String(n);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import10is__js__ws(c) {
  return c === 32 || (c === 9 || (c === 10 || (c === 13 || (c === 11 || (c === 12 || (c === 160 || (c === 5760 || (c >= 8192 && c <= 8202 || (c === 8232 || (c === 8233 || (c === 8239 || (c === 8287 || (c === 12288 || c === 65279)))))))))))));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(s) {
  const len = s.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      const _p = i;
      _tmp = _M0FP37xmatrix13protocol__mbt17workspace__import10is__js__ws(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
  let j = len;
  while (true) {
    let _tmp;
    if (j > i) {
      const _p = j - 1 | 0;
      _tmp = _M0FP37xmatrix13protocol__mbt17workspace__import10is__js__ws(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      j = j - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return i === 0 && j === len ? s : _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, i, j);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(obj, keys) {
  if (obj === undefined) {
    return "";
  } else {
    const _Some = obj;
    const _m = _Some;
    const _bind = keys.len;
    const _bind$2 = keys.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const key = _bind$2[_];
        const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(_m, key);
        if (_bind$3 === undefined) {
        } else {
          const _Some$2 = _bind$3;
          const _x = _Some$2;
          switch (_x.$tag) {
            case 4: {
              const _String = _x;
              const _s = _String._0;
              const trimmed = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_s);
              if (trimmed.length > 0) {
                return trimmed;
              }
              break;
            }
            case 3: {
              const _Number = _x;
              const _n = _Number._0;
              if (!(_n !== _n) && !(_n > _M0FPB18double__max__value || _n < _M0FPB18double__min__value)) {
                return _M0FP37xmatrix13protocol__mbt17workspace__import20format__json__number(_n);
              }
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
    return "";
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import26non__empty__path__segments(path) {
  if (path.length === 0) {
    return new _M0TPB5ArrayGsE([], 0);
  }
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import11split__char(path, 47);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const seg = _bind$3[_];
      if (seg.length > 0) {
        _M0MPC15array5Array4pushGlE(out, seg);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import23relative__posix__or__to(from_dir, to_path) {
  const from_parts = _M0FP37xmatrix13protocol__mbt17workspace__import26non__empty__path__segments(from_dir);
  const to_parts = _M0FP37xmatrix13protocol__mbt17workspace__import26non__empty__path__segments(to_path);
  let common = 0;
  while (true) {
    let _tmp;
    if (common < from_parts.len) {
      let _tmp$2;
      if (common < to_parts.len) {
        const _bind = common;
        if (_bind < 0 || _bind >= from_parts.len) {
          $panic();
        }
        const _tmp$3 = from_parts.buf[_bind];
        const _bind$2 = common;
        if (_bind$2 < 0 || _bind$2 >= to_parts.len) {
          $panic();
        }
        _tmp$2 = _tmp$3 === to_parts.buf[_bind$2];
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      common = common + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const rel_parts = new _M0TPB5ArrayGsE([], 0);
  let _tmp = common;
  while (true) {
    const i = _tmp;
    if (i < from_parts.len) {
      _M0MPC15array5Array4pushGlE(rel_parts, "..");
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = common;
  while (true) {
    const i = _tmp$2;
    if (i < to_parts.len) {
      if (i < 0 || i >= to_parts.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGlE(rel_parts, to_parts.buf[i]);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const rel = _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(rel_parts, "/");
  return rel.length > 0 ? rel : to_path;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import28format__attachment__markdown(raw, page_dir, lookup) {
  const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(raw);
  let list;
  if (_bind === undefined) {
    return new _M0TPB5ArrayGsE([], 0);
  } else {
    const _Some = _bind;
    list = _Some;
  }
  const lines = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = list.len;
  const _bind$3 = list.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      switch (item.$tag) {
        case 4: {
          const _String = item;
          const _s = _String._0;
          const local_opt = _M0FP37xmatrix13protocol__mbt17workspace__import27resolve__local__asset__path(_s, lookup, page_dir);
          let target;
          if (local_opt === undefined) {
            target = _s;
          } else {
            const _Some = local_opt;
            const _loc = _Some;
            target = _M0FP37xmatrix13protocol__mbt17workspace__import23relative__posix__or__to(page_dir, _loc);
          }
          let _tmp$2;
          if (local_opt === undefined) {
            _tmp$2 = _s;
          } else {
            const _Some = local_opt;
            _tmp$2 = _Some;
          }
          const raw_name = _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(_tmp$2);
          const name = raw_name.length > 0 ? raw_name : "attachment";
          const is_img = _M0FP37xmatrix13protocol__mbt17workspace__import25is__workspace__image__ext(name);
          let _tmp$3;
          if (is_img) {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "![";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
            const _p$2 = "](";
            _string_builder.val = `${_string_builder.val}${_p$2}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, target);
            const _p$3 = ")";
            _string_builder.val = `${_string_builder.val}${_p$3}`;
            _tmp$3 = _string_builder.val;
          } else {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "[";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
            const _p$2 = "](";
            _string_builder.val = `${_string_builder.val}${_p$2}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, target);
            const _p$3 = ")";
            _string_builder.val = `${_string_builder.val}${_p$3}`;
            _tmp$3 = _string_builder.val;
          }
          _M0MPC15array5Array4pushGlE(lines, _tmp$3);
          break;
        }
        case 6: {
          const _Object = item;
          const _rec = _Object._0;
          const raw_name$2 = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_rec, new _M0TPB5ArrayGsE(["name", "title", "filename", "fileName", "original_name"], 5));
          const name$2 = raw_name$2.length > 0 ? raw_name$2 : "attachment";
          const path_hint = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_rec, new _M0TPB5ArrayGsE(["local_path", "localPath", "path", "file_path", "filePath", "storagePath", "relativePath"], 7));
          const id_hint = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_rec, new _M0TPB5ArrayGsE(["id", "file_id", "attachmentId"], 3));
          const url = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_rec, new _M0TPB5ArrayGsE(["url_private_download", "url_private", "permalink", "url", "href"], 5));
          let local_opt$2;
          if (path_hint.length > 0) {
            const _bind$4 = _M0FP37xmatrix13protocol__mbt17workspace__import27resolve__local__asset__path(path_hint, lookup, page_dir);
            if (_bind$4 === undefined) {
              if (id_hint.length > 0) {
                const _bind$5 = _M0FP37xmatrix13protocol__mbt17workspace__import28resolve__asset__by__id__hint(id_hint, name$2, lookup);
                if (_bind$5 === undefined) {
                  local_opt$2 = _M0FP37xmatrix13protocol__mbt17workspace__import27resolve__local__asset__path(name$2, lookup, page_dir);
                } else {
                  const _Some = _bind$5;
                  const _h = _Some;
                  local_opt$2 = _h;
                }
              } else {
                local_opt$2 = _M0FP37xmatrix13protocol__mbt17workspace__import27resolve__local__asset__path(name$2, lookup, page_dir);
              }
            } else {
              const _Some = _bind$4;
              const _h = _Some;
              local_opt$2 = _h;
            }
          } else {
            if (id_hint.length > 0) {
              const _bind$4 = _M0FP37xmatrix13protocol__mbt17workspace__import28resolve__asset__by__id__hint(id_hint, name$2, lookup);
              if (_bind$4 === undefined) {
                local_opt$2 = _M0FP37xmatrix13protocol__mbt17workspace__import27resolve__local__asset__path(name$2, lookup, page_dir);
              } else {
                const _Some = _bind$4;
                const _h = _Some;
                local_opt$2 = _h;
              }
            } else {
              local_opt$2 = _M0FP37xmatrix13protocol__mbt17workspace__import27resolve__local__asset__path(name$2, lookup, page_dir);
            }
          }
          let target$2;
          if (local_opt$2 === undefined) {
            target$2 = url;
          } else {
            const _Some = local_opt$2;
            const _loc = _Some;
            target$2 = _M0FP37xmatrix13protocol__mbt17workspace__import23relative__posix__or__to(page_dir, _loc);
          }
          let ext_check;
          if (local_opt$2 === undefined) {
            ext_check = name$2;
          } else {
            const _Some = local_opt$2;
            ext_check = _Some;
          }
          const is_img$2 = _M0FP37xmatrix13protocol__mbt17workspace__import25is__workspace__image__ext(ext_check);
          if (target$2.length > 0) {
            let _tmp$4;
            _L: {
              _L$2: {
                if (is_img$2) {
                  if (local_opt$2 === undefined) {
                    break _L$2;
                  } else {
                    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                    const _p = "![";
                    _string_builder.val = `${_string_builder.val}${_p}`;
                    _M0MPB13StringBuilder13write__objectGsE(_string_builder, name$2);
                    const _p$2 = "](";
                    _string_builder.val = `${_string_builder.val}${_p$2}`;
                    _M0MPB13StringBuilder13write__objectGsE(_string_builder, target$2);
                    const _p$3 = ")";
                    _string_builder.val = `${_string_builder.val}${_p$3}`;
                    _tmp$4 = _string_builder.val;
                  }
                } else {
                  break _L$2;
                }
                break _L;
              }
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p = "[";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, name$2);
              const _p$2 = "](";
              _string_builder.val = `${_string_builder.val}${_p$2}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, target$2);
              const _p$3 = ")";
              _string_builder.val = `${_string_builder.val}${_p$3}`;
              _tmp$4 = _string_builder.val;
            }
            _M0MPC15array5Array4pushGlE(lines, _tmp$4);
          } else {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "Attachment: ";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, name$2);
            _M0MPC15array5Array4pushGlE(lines, _string_builder.val);
          }
          break;
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return lines;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import18claim__source__key(used, base) {
  let key = base;
  let suffix = 2;
  while (true) {
    if (_M0MPB3Map8containsGsbE(used, key)) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, base);
      const _p = "#";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, suffix);
      key = _string_builder.val;
      suffix = suffix + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsbE(used, key, true);
  return key;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import25collapse__js__ws__trimmed(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let in_ws = true;
  let has_any = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix13protocol__mbt17workspace__import10is__js__ws(c)) {
        in_ws = true;
      } else {
        if (in_ws && has_any) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
        }
        in_ws = false;
        has_any = true;
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, i, i + 1 | 0);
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
function _M0FP37xmatrix13protocol__mbt17workspace__import35strip__markdown__images__for__title(text) {
  if (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(text, "![")) {
    return text;
  }
  const len = text.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let emit_from = 0;
  let scan = 0;
  let close_b = -1;
  let close_p = -1;
  while (true) {
    if (scan < len) {
      const hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(text, "![", scan);
      if (hit < 0) {
        break;
      }
      const label_start = hit + 2 | 0;
      const next_b = close_b < label_start ? _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(text, 93, label_start) : close_b;
      if (next_b < 0) {
        break;
      }
      close_b = next_b;
      let _tmp;
      if ((next_b + 1 | 0) < len) {
        const _p = next_b + 1 | 0;
        _tmp = (_p >>> 0 < text.length ? text.charCodeAt(_p) : $oob()) === 40;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        const url_start = next_b + 2 | 0;
        const next_p = close_p < url_start ? _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(text, 41, url_start) : close_p;
        if (next_p < 0) {
          break;
        }
        close_p = next_p;
        if (next_p > url_start) {
          if (hit > emit_from) {
            const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, emit_from, hit);
            buf.val = `${buf.val}${_p}`;
          }
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
          emit_from = next_p + 1 | 0;
          scan = emit_from;
          continue;
        }
      }
      scan = label_start;
      continue;
    } else {
      break;
    }
  }
  if (emit_from === 0) {
    return text;
  } else {
    if (emit_from < len) {
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(text, emit_from);
      buf.val = `${buf.val}${_p}`;
    }
    return buf.val;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import21sanitize__page__title(raw) {
  const stripped = _M0FP37xmatrix13protocol__mbt17workspace__import35strip__markdown__images__for__title(raw);
  const cleaned = !(stripped === raw) ? _M0FP37xmatrix13protocol__mbt17workspace__import25collapse__js__ws__trimmed(stripped) : _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(raw);
  return cleaned.length > 0 ? cleaned : undefined;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import11safe__title(raw, fallback) {
  const cleaned = _M0FP37xmatrix13protocol__mbt17workspace__import25collapse__js__ws__trimmed(raw);
  const candidate = cleaned.length > 0 ? cleaned : fallback;
  const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import21sanitize__page__title(candidate);
  if (_bind === undefined) {
    return fallback;
  } else {
    const _Some = _bind;
    return _Some;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import27finalize__workspace__import(source_id, workspace_name, drafts, asset_paths, warnings) {
  const _bind = [];
  const used_keys = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const pages = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE([], 0);
  const _bind$2 = drafts.len;
  const _bind$3 = drafts.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const draft = _bind$3[_];
      const source_key = _M0FP37xmatrix13protocol__mbt17workspace__import18claim__source__key(used_keys, draft.source_key);
      const lower_aliases = new _M0TPB5ArrayGsE([], 0);
      const _bind$4 = draft.alias_paths;
      const _bind$5 = _bind$4.len;
      const _bind$6 = _bind$4.buf;
      let _tmp$2 = 0;
      while (true) {
        const _$2 = _tmp$2;
        if (_$2 < _bind$5) {
          const a = _bind$6[_$2];
          _M0MPC15array5Array4pushGlE(lower_aliases, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(a));
          _tmp$2 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _tmp$3 = draft.parent_source_key;
      const _tmp$4 = draft.export_path;
      const _tmp$5 = _M0FP37xmatrix13protocol__mbt17workspace__import11safe__title(draft.title, "Untitled");
      const _tmp$6 = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(draft.raw_body);
      const _tmp$7 = draft.source_kind;
      const _bind$7 = _M0FP37xmatrix13protocol__mbt17workspace__import22dedup__preserve__order(lower_aliases);
      _M0MPC15array5Array4pushGlE(pages, new _M0TP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPage(source_key, _tmp$3, _tmp$4, _tmp$5, _tmp$6, _tmp$7, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(new _M0TPB9ArrayViewGsE(_bind$7.buf, 0, _bind$7.len))));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, source_id);
  const _p = " Workspace";
  _string_builder.val = `${_string_builder.val}${_p}`;
  const _tmp$2 = _M0FP37xmatrix13protocol__mbt17workspace__import11safe__title(workspace_name, _string_builder.val);
  const _tmp$3 = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(pages.buf, 0, pages.len));
  const _bind$4 = _M0FP37xmatrix13protocol__mbt17workspace__import13dedup__sorted(asset_paths);
  return new _M0TP37xmatrix13protocol__mbt17workspace__import24MbtWorkspaceImportResult(_tmp$2, _tmp$3, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(new _M0TPB9ArrayViewGsE(_bind$4.buf, 0, _bind$4.len)), [], _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(new _M0TPB9ArrayViewGsE(warnings.buf, 0, warnings.len)));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(path) {
  const idx = _M0FP37xmatrix13protocol__mbt17workspace__import21last__index__of__char(path, 47);
  return idx < 0 ? "" : _M0FP37xmatrix13protocol__mbt17workspace__import6substr(path, 0, idx);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import25ensure__workspace__folder(prefix, by_lower, drafts, folder_path) {
  const clean = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(folder_path);
  if (clean.length === 0) {
    return undefined;
  }
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(clean);
  const _bind = _M0MPB3Map3getGssE(by_lower, lower);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _existing = _Some;
    return _existing;
  }
  const parent_key = _M0FP37xmatrix13protocol__mbt17workspace__import25ensure__workspace__folder(prefix, by_lower, drafts, _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(clean));
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, prefix);
  const _p = ":folder:";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, lower);
  const source_key = _string_builder.val;
  _M0MPB3Map3setGssE(by_lower, lower, source_key);
  const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, clean);
  const _p$2 = "/index.md";
  _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
  _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(source_key, parent_key, _string_builder$2.val, _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(clean), "", "folder", new _M0TPB5ArrayGsE([clean], 1)));
  return source_key;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24ensure__workspace__group(prefix, group_keys, drafts, group_name, parent_key) {
  const clean = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(group_name);
  if (clean.length === 0) {
    return parent_key;
  }
  let p_str;
  if (parent_key === undefined) {
    p_str = "";
  } else {
    const _Some = parent_key;
    p_str = _Some;
  }
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, p_str);
  const _p = ":";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(clean));
  const key = _string_builder.val;
  const _bind = _M0MPB3Map3getGssE(group_keys, key);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _existing = _Some;
    return _existing;
  }
  const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, prefix);
  const _p$2 = ":group:";
  _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, key);
  const source_key = _string_builder$2.val;
  _M0MPB3Map3setGssE(group_keys, key, source_key);
  const _string_builder$3 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, clean);
  const _p$3 = "/index.md";
  _string_builder$3.val = `${_string_builder$3.val}${_p$3}`;
  _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(source_key, parent_key, _string_builder$3.val, clean, "", "folder", new _M0TPB5ArrayGsE([], 0)));
  return source_key;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import33parse__workspace__md__frontmatter(body) {
  const yaml_start = _M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(body, "---\r\n") ? 5 : _M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(body, "---\n") ? 4 : -1;
  if (yaml_start < 0) {
    return { _0: false, _1: "", _2: body };
  }
  const hit = _M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(_M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(body, yaml_start), "\r\n---") ? yaml_start + 1 | 0 : _M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(_M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(body, yaml_start), "\n---") ? yaml_start : _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(body, "\n---", yaml_start);
  if (hit < 0) {
    return { _0: false, _1: "", _2: body };
  }
  let yaml_end;
  let _tmp;
  if (hit > yaml_start) {
    const _p = hit - 1 | 0;
    _tmp = (_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 13;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    yaml_end = hit - 1 | 0;
  } else {
    yaml_end = hit;
  }
  const yaml = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(body, yaml_start, yaml_end);
  let rest_pos = hit + 4 | 0;
  let _tmp$2;
  if (rest_pos < body.length) {
    const _p = rest_pos;
    _tmp$2 = (_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 13;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    rest_pos = rest_pos + 1 | 0;
  }
  let _tmp$3;
  if (rest_pos < body.length) {
    const _p = rest_pos;
    _tmp$3 = (_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 10;
  } else {
    _tmp$3 = false;
  }
  if (_tmp$3) {
    rest_pos = rest_pos + 1 | 0;
  }
  return { _0: true, _1: yaml, _2: _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(body, rest_pos) };
}
function _M0FP37xmatrix13protocol__mbt17workspace__import21compare__locale__like(a, b) {
  const alen = a.length;
  const blen = b.length;
  const min_len = alen < blen ? alen : blen;
  let case_diff = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < min_len) {
      const ca = i >>> 0 < a.length ? a.charCodeAt(i) : $oob();
      const cb = i >>> 0 < b.length ? b.charCodeAt(i) : $oob();
      if (ca !== cb) {
        const la = _M0FP37xmatrix13protocol__mbt17workspace__import17lower__code__unit(ca);
        const lb = _M0FP37xmatrix13protocol__mbt17workspace__import17lower__code__unit(cb);
        if (la !== lb) {
          return la < lb ? -1 : 1;
        }
        if (case_diff === 0) {
          case_diff = ca > cb ? -1 : 1;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (alen !== blen) {
    return alen < blen ? -1 : 1;
  }
  return case_diff;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import33extract__first__markdown__h1__opt(markdown) {
  const len = markdown.length;
  let offset = 0;
  while (true) {
    if (offset <= len) {
      const nl = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(markdown, 10, offset);
      const line_end = nl < 0 ? len : nl;
      let raw_line;
      let _tmp;
      if (line_end > offset) {
        const _p = line_end - 1 | 0;
        _tmp = (_p >>> 0 < markdown.length ? markdown.charCodeAt(_p) : $oob()) === 13;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        raw_line = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(markdown, offset, line_end - 1 | 0);
      } else {
        raw_line = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(markdown, offset, line_end);
      }
      if (raw_line.length >= 2 && ((0 >>> 0 < raw_line.length ? raw_line.charCodeAt(0) : $oob()) === 35 && ((1 >>> 0 < raw_line.length ? raw_line.charCodeAt(1) : $oob()) === 32 || (1 >>> 0 < raw_line.length ? raw_line.charCodeAt(1) : $oob()) === 9))) {
        const title = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(raw_line, 1));
        if (title.length > 0) {
          const next_offset = nl < 0 ? len : nl + 1 | 0;
          const without_line = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(`${_M0FP37xmatrix13protocol__mbt17workspace__import6substr(markdown, 0, offset)}${_M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(markdown, next_offset)}`);
          return new _M0TP37xmatrix13protocol__mbt17workspace__import19MbtMarkdownH1Result(title, without_line);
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
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import12split__lines(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let start = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c === 10) {
        _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, start, i));
        i = i + 1 | 0;
        start = i;
      } else {
        if (c === 13) {
          _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, start, i));
          let _tmp;
          if ((i + 1 | 0) < len) {
            const _p$2 = i + 1 | 0;
            _tmp = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 10;
          } else {
            _tmp = false;
          }
          if (_tmp) {
            i = i + 2 | 0;
          } else {
            i = i + 1 | 0;
          }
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
  _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, start, len));
  return out;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import32extract__frontmatter__title__opt(yaml) {
  const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import12split__lines(yaml);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const raw_line = _bind$3[_];
      if (raw_line.length >= 6 && _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import6substr(raw_line, 0, 6)) === "title:") {
        let value = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(raw_line, 6));
        const vlen = value.length;
        let _tmp$2;
        if (vlen >= 2) {
          let _tmp$3;
          let _tmp$4;
          const _p = value;
          if ((0 >>> 0 < _p.length ? _p.charCodeAt(0) : $oob()) === 34) {
            const _p$2 = value;
            const _p$3 = vlen - 1 | 0;
            _tmp$4 = (_p$3 >>> 0 < _p$2.length ? _p$2.charCodeAt(_p$3) : $oob()) === 34;
          } else {
            _tmp$4 = false;
          }
          if (_tmp$4) {
            _tmp$3 = true;
          } else {
            let _tmp$5;
            const _p$2 = value;
            if ((0 >>> 0 < _p$2.length ? _p$2.charCodeAt(0) : $oob()) === 39) {
              const _p$3 = value;
              const _p$4 = vlen - 1 | 0;
              _tmp$5 = (_p$4 >>> 0 < _p$3.length ? _p$3.charCodeAt(_p$4) : $oob()) === 39;
            } else {
              _tmp$5 = false;
            }
            _tmp$3 = _tmp$5;
          }
          _tmp$2 = _tmp$3;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          value = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import6substr(value, 1, vlen - 1 | 0));
        } else {
          let _tmp$3;
          if (vlen >= 1) {
            let _tmp$4;
            const _p = value;
            if ((0 >>> 0 < _p.length ? _p.charCodeAt(0) : $oob()) === 34) {
              _tmp$4 = true;
            } else {
              const _p$2 = value;
              _tmp$4 = (0 >>> 0 < _p$2.length ? _p$2.charCodeAt(0) : $oob()) === 39;
            }
            _tmp$3 = _tmp$4;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            value = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(value, 1));
          } else {
            let _tmp$4;
            if (vlen >= 1) {
              let _tmp$5;
              const _p = value;
              const _p$2 = vlen - 1 | 0;
              if ((_p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob()) === 34) {
                _tmp$5 = true;
              } else {
                const _p$3 = value;
                const _p$4 = vlen - 1 | 0;
                _tmp$5 = (_p$4 >>> 0 < _p$3.length ? _p$3.charCodeAt(_p$4) : $oob()) === 39;
              }
              _tmp$4 = _tmp$5;
            } else {
              _tmp$4 = false;
            }
            if (_tmp$4) {
              value = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import6substr(value, 0, vlen - 1 | 0));
            }
          }
        }
        if (value.length > 0) {
          return value;
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import12is__md__path(path) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".md") || _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".markdown");
}
function _M0FP37xmatrix13protocol__mbt17workspace__import14strip__md__ext(path) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".markdown") ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(path, 0, path.length - 9 | 0) : _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".md") ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(path, 0, path.length - 3 | 0) : path;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import34append__markdown__files__as__pages(prefix, files, drafts, folder_by_lower) {
  const md_files = new _M0TPB5ArrayGUssEE([], 0);
  const _bind = files.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const f = files[_];
      if (_M0FP37xmatrix13protocol__mbt17workspace__import12is__md__path(f.path)) {
        const _bind$2 = f.text;
        if (_bind$2 === undefined) {
        } else {
          const _Some = _bind$2;
          const _t = _Some;
          _M0MPC15array5Array4pushGlE(md_files, { _0: f.path, _1: _t });
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGUssEE(md_files, (a, b) => _M0FP37xmatrix13protocol__mbt17workspace__import21compare__locale__like(a._0, b._0));
  const _bind$2 = md_files.len;
  const _bind$3 = md_files.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$2) {
      const entry = _bind$3[_];
      const _raw_path = entry._0;
      const _raw_text = entry._1;
      const clean = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(_raw_path);
      const dir = _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(clean);
      const parent_source_key = _M0FP37xmatrix13protocol__mbt17workspace__import25ensure__workspace__folder(prefix, folder_by_lower, drafts, dir);
      let body = _raw_text.length > 0 && (0 >>> 0 < _raw_text.length ? _raw_text.charCodeAt(0) : $oob()) === 65279 ? _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(_raw_text, 1) : _raw_text;
      let title = _M0FP37xmatrix13protocol__mbt17workspace__import14strip__md__ext(_M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(clean));
      const _bind$4 = _M0FP37xmatrix13protocol__mbt17workspace__import33parse__workspace__md__frontmatter(body);
      const _has_fm = _bind$4._0;
      const _yaml = _bind$4._1;
      const _after_fm = _bind$4._2;
      if (_has_fm) {
        const _bind$5 = _M0FP37xmatrix13protocol__mbt17workspace__import32extract__frontmatter__title__opt(_yaml);
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _fm_title = _Some;
          title = _fm_title;
        }
        body = _after_fm;
      } else {
        const _bind$5 = _M0FP37xmatrix13protocol__mbt17workspace__import33extract__first__markdown__h1__opt(body);
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _h1 = _Some;
          title = _h1.title;
          body = _h1.withoutLine;
        }
      }
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, prefix);
      const _p = ":md:";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(clean));
      _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_string_builder.val, parent_source_key, clean, title, _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(body), "page", new _M0TPB5ArrayGsE([clean], 1)));
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import25sorted__json__text__files(files) {
  const out = new _M0TPB5ArrayGUssEE([], 0);
  const _bind = files.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const f = files[_];
      if (_M0FP37xmatrix13protocol__mbt17workspace__import13is__json__ext(f.path)) {
        const _bind$2 = f.text;
        if (_bind$2 === undefined) {
        } else {
          const _Some = _bind$2;
          const _t = _Some;
          _M0MPC15array5Array4pushGlE(out, { _0: f.path, _1: _t });
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGUssEE(out, (a, b) => _M0FP37xmatrix13protocol__mbt17workspace__import21compare__locale__like(a._0, b._0));
  return out;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24sorted__csv__text__files(files) {
  const out = new _M0TPB5ArrayGUssEE([], 0);
  const _bind = files.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const f = files[_];
      if (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(f.path, ".csv")) {
        const _bind$2 = f.text;
        if (_bind$2 === undefined) {
        } else {
          const _Some = _bind$2;
          const _t = _Some;
          _M0MPC15array5Array4pushGlE(out, { _0: f.path, _1: _t });
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGUssEE(out, (a, b) => _M0FP37xmatrix13protocol__mbt17workspace__import21compare__locale__like(a._0, b._0));
  return out;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import17safe__json__parse(text) {
  let res;
  let _try_err;
  _L: {
    _L$2: {
      const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(text, 0, text.length), 128, false, false);
      let _tmp;
      if (_bind.$tag === 1) {
        const _ok = _bind;
        _tmp = _ok._0;
      } else {
        const _err = _bind;
        _try_err = _err._0;
        break _L$2;
      }
      res = new _M0DTPB6ResultGRPC14json4JsonuE2Ok(_tmp);
      break _L;
    }
    res = new _M0DTPB6ResultGRPC14json4JsonuE3Err(undefined);
  }
  if (res.$tag === 1) {
    const _Ok = res;
    const _j = _Ok._0;
    return _j;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import22parse__json__or__jsonl(text) {
  const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import17safe__json__parse(text);
  if (_bind === undefined) {
    const rows = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$2 = _M0FP37xmatrix13protocol__mbt17workspace__import12split__lines(text);
    const _bind$3 = _bind$2.len;
    const _bind$4 = _bind$2.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const line = _bind$4[_];
        _L: {
          const trimmed = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(line);
          if (trimmed.length === 0) {
            break _L;
          }
          const _bind$5 = _M0FP37xmatrix13protocol__mbt17workspace__import17safe__json__parse(trimmed);
          if (_bind$5 === undefined) {
          } else {
            const _Some = _bind$5;
            const _parsed = _Some;
            _M0MPC15array5Array4pushGlE(rows, _parsed);
          }
          break _L;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return rows;
  } else {
    const _Some = _bind;
    const _whole = _Some;
    if (_whole.$tag === 5) {
      const _Array = _whole;
      return _Array._0;
    } else {
      return new _M0TPB5ArrayGRPC14json4JsonE([_whole], 1);
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import19parsed__json__files(files) {
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import19ParsedJsonFileEntryE([], 0);
  const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import25sorted__json__text__files(files);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const pair = _bind$3[_];
      const clean = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(pair._0);
      _M0MPC15array5Array4pushGlE(out, new _M0TP37xmatrix13protocol__mbt17workspace__import19ParsedJsonFileEntry(clean, _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(clean), _M0FP37xmatrix13protocol__mbt17workspace__import22parse__json__or__jsonl(pair._1)));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import23compare__chat__messages(a, b) {
  return a.timestamp_ms < b.timestamp_ms ? -1 : a.timestamp_ms > b.timestamp_ms ? 1 : a.order_index < b.order_index ? -1 : a.order_index > b.order_index ? 1 : 0;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import23emit__threaded__message(msg, quote_prefix, replies_by_parent, sections) {
  let header;
  if (msg.timestamp_label.length > 0) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "**";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, msg.author);
    const _p$2 = "** (";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, msg.timestamp_label);
    const _p$3 = ")";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    header = _string_builder.val;
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "**";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, msg.author);
    const _p$2 = "**";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    header = _string_builder.val;
  }
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, quote_prefix);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, header);
  const lines = new _M0TPB5ArrayGsE([_string_builder.val], 1);
  if (msg.text.length > 0) {
    const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import12split__lines(msg.text);
    const _bind$2 = _bind.len;
    const _bind$3 = _bind.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const line = _bind$3[_];
        const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, quote_prefix);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, line);
        _M0MPC15array5Array4pushGlE(lines, _string_builder$2.val);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind = msg.attachments;
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const att = _bind$3[_];
      const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, quote_prefix);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, att);
      _M0MPC15array5Array4pushGlE(lines, _string_builder$2.val);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGlE(sections, _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(lines, "\n"));
  if (msg.id.length > 0) {
    const _bind$4 = _M0MPB3Map3getGsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(replies_by_parent, msg.id);
    if (_bind$4 === undefined) {
      return;
    } else {
      const _Some = _bind$4;
      const _children = _Some;
      if (_children.len > 0) {
        _M0MPC15array5Array8sort__byGUssEE(_children, _M0FP37xmatrix13protocol__mbt17workspace__import23compare__chat__messages);
        let next_prefix;
        if (quote_prefix.length > 0) {
          const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, quote_prefix);
          const _p = "> ";
          _string_builder$2.val = `${_string_builder$2.val}${_p}`;
          next_prefix = _string_builder$2.val;
        } else {
          next_prefix = "> ";
        }
        const _bind$5 = _children.len;
        const _bind$6 = _children.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$5) {
            const child = _bind$6[_];
            _M0FP37xmatrix13protocol__mbt17workspace__import23emit__threaded__message(child, next_prefix, replies_by_parent, sections);
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            return;
          }
        }
      } else {
        return;
      }
    }
  } else {
    return;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import36render__threaded__timeline__markdown(messages) {
  const ordered = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE([], 0);
  const _bind = messages.len;
  const _bind$2 = messages.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const m = _bind$2[_];
      _M0MPC15array5Array4pushGlE(ordered, m);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGUssEE(ordered, _M0FP37xmatrix13protocol__mbt17workspace__import23compare__chat__messages);
  const _bind$3 = [];
  const by_id = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const _bind$4 = ordered.len;
  const _bind$5 = ordered.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const msg = _bind$5[_];
      if (msg.id.length > 0) {
        _M0MPB3Map3setGsbE(by_id, msg.id, true);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = [];
  const replies_by_parent = _M0MPB3Map3MapGsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(new _M0TPB9ArrayViewGUsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEEE(_bind$6, 0, 0), undefined);
  const roots = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE([], 0);
  const _bind$7 = ordered.len;
  const _bind$8 = ordered.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$7) {
      const msg = _bind$8[_];
      const _bind$9 = msg.parent_id;
      if (_bind$9 === undefined) {
        _M0MPC15array5Array4pushGlE(roots, msg);
      } else {
        const _Some = _bind$9;
        const _pid = _Some;
        let _tmp$4;
        if (_pid.length > 0) {
          let _tmp$5;
          const _p = msg.id;
          if (!(_pid === _p)) {
            _tmp$5 = _M0MPB3Map8containsGsbE(by_id, _pid);
          } else {
            _tmp$5 = false;
          }
          _tmp$4 = _tmp$5;
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          const _bind$10 = _M0MPB3Map3getGsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(replies_by_parent, _pid);
          if (_bind$10 === undefined) {
            _M0MPB3Map3setGsRPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(replies_by_parent, _pid, new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE([msg], 1));
          } else {
            const _Some$2 = _bind$10;
            const _bucket = _Some$2;
            _M0MPC15array5Array4pushGlE(_bucket, msg);
          }
        } else {
          _M0MPC15array5Array4pushGlE(roots, msg);
        }
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const sections = new _M0TPB5ArrayGsE([], 0);
  const _bind$9 = roots.len;
  const _bind$10 = roots.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$9) {
      const root = _bind$10[_];
      _M0FP37xmatrix13protocol__mbt17workspace__import23emit__threaded__message(root, "", replies_by_parent, sections);
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(sections, "\n\n");
}
function _M0FP37xmatrix13protocol__mbt17workspace__import21is__upper__alnum__str(s) {
  if (s.length === 0) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < s.length) {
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
function _M0FP37xmatrix13protocol__mbt17workspace__import37decode__slack__entities__single__pass(text) {
  if (_M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(text, 38, 0) < 0) {
    return text;
  }
  const len = text.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      if ((_p >>> 0 < text.length ? text.charCodeAt(_p) : $oob()) === 38) {
        if (_M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(text, "amp;", i + 1 | 0)) {
          if (i > cursor) {
            const _p$2 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, cursor, i);
            buf.val = `${buf.val}${_p$2}`;
          }
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 38);
          cursor = i + 5 | 0;
          i = cursor;
          continue;
        } else {
          if (_M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(text, "lt;", i + 1 | 0)) {
            if (i > cursor) {
              const _p$2 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, cursor, i);
              buf.val = `${buf.val}${_p$2}`;
            }
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 60);
            cursor = i + 4 | 0;
            i = cursor;
            continue;
          } else {
            if (_M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(text, "gt;", i + 1 | 0)) {
              if (i > cursor) {
                const _p$2 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, cursor, i);
                buf.val = `${buf.val}${_p$2}`;
              }
              _M0IPB13StringBuilderPB6Logger11write__char(buf, 62);
              cursor = i + 4 | 0;
              i = cursor;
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
  if (cursor === 0) {
    return text;
  } else {
    if (cursor < len) {
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(text, cursor);
      buf.val = `${buf.val}${_p}`;
    }
    return buf.val;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import21format__slack__mrkdwn(text, user_name_by_id, channel_link_by_id) {
  let replaced_angles;
  if (_M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(text, 60, 0) < 0) {
    replaced_angles = text;
  } else {
    const len = text.length;
    const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    let cursor = 0;
    let i = 0;
    while (true) {
      if (i < len) {
        const lt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(text, 60, i);
        if (lt < 0) {
          break;
        }
        const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(text, 62, lt + 1 | 0);
        if (gt < 0) {
          break;
        }
        const inner = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, lt + 1 | 0, gt);
        const nested_lt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(inner, 60, 0);
        if (nested_lt >= 0) {
          i = (lt + 1 | 0) + nested_lt | 0;
          continue;
        }
        let repl_opt = undefined;
        if (_M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(inner, "!")) {
          const pipe = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(inner, 124, 1);
          const tag = pipe >= 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(inner, 1, pipe) : _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(inner, 1);
          if ((tag === "here" || (tag === "channel" || tag === "everyone")) && (pipe < 0 || (pipe + 1 | 0) < inner.length)) {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "@";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, tag);
            repl_opt = _string_builder.val;
          }
        } else {
          if (_M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(inner, "@")) {
            const pipe = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(inner, 124, 1);
            const id = pipe >= 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(inner, 1, pipe) : _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(inner, 1);
            const label = pipe >= 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(inner, pipe + 1 | 0) : "";
            if (_M0FP37xmatrix13protocol__mbt17workspace__import21is__upper__alnum__str(id) && (pipe < 0 || label.length > 0)) {
              const _bind = _M0MPB3Map3getGssE(user_name_by_id, id);
              let resolved;
              if (_bind === undefined) {
                resolved = label.length > 0 ? label : id;
              } else {
                const _Some = _bind;
                const _u = _Some;
                resolved = _u.length > 0 ? _u : label.length > 0 ? label : id;
              }
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p = "@";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, resolved);
              repl_opt = _string_builder.val;
            }
          } else {
            if (_M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(inner, "#")) {
              const pipe = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(inner, 124, 1);
              const id = pipe >= 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(inner, 1, pipe) : _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(inner, 1);
              const label = pipe >= 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(inner, pipe + 1 | 0) : "";
              if (_M0FP37xmatrix13protocol__mbt17workspace__import21is__upper__alnum__str(id) && (pipe < 0 || label.length > 0)) {
                const _bind = _M0MPB3Map3getGsUssEE(channel_link_by_id, id);
                if (_bind === undefined) {
                  const disp = label.length > 0 ? label : id;
                  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                  const _p = "#";
                  _string_builder.val = `${_string_builder.val}${_p}`;
                  _M0MPB13StringBuilder13write__objectGsE(_string_builder, disp);
                  repl_opt = _string_builder.val;
                } else {
                  const _Some = _bind;
                  const _x = _Some;
                  const _ch_name = _x._0;
                  const _rel_path = _x._1;
                  const disp = label.length > 0 ? label : _ch_name;
                  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                  const _p = "[#";
                  _string_builder.val = `${_string_builder.val}${_p}`;
                  _M0MPB13StringBuilder13write__objectGsE(_string_builder, disp);
                  const _p$2 = "](";
                  _string_builder.val = `${_string_builder.val}${_p$2}`;
                  _M0MPB13StringBuilder13write__objectGsE(_string_builder, _rel_path);
                  const _p$3 = ")";
                  _string_builder.val = `${_string_builder.val}${_p$3}`;
                  repl_opt = _string_builder.val;
                }
              }
            } else {
              if (_M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(inner, "http://") || _M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(inner, "https://")) {
                const pipe = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(inner, 124, 0);
                if (pipe >= 0) {
                  const url = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(inner, 0, pipe);
                  const label = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(inner, pipe + 1 | 0);
                  if (label.length > 0 && url.length > 8) {
                    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                    const _p = "[";
                    _string_builder.val = `${_string_builder.val}${_p}`;
                    _M0MPB13StringBuilder13write__objectGsE(_string_builder, label);
                    const _p$2 = "](";
                    _string_builder.val = `${_string_builder.val}${_p$2}`;
                    _M0MPB13StringBuilder13write__objectGsE(_string_builder, url);
                    const _p$3 = ")";
                    _string_builder.val = `${_string_builder.val}${_p$3}`;
                    repl_opt = _string_builder.val;
                  }
                } else {
                  if (inner.length > 8) {
                    repl_opt = inner;
                  }
                }
              }
            }
          }
        }
        const _bind = repl_opt;
        if (_bind === undefined) {
          i = lt + 1 | 0;
        } else {
          const _Some = _bind;
          const _repl = _Some;
          if (lt > cursor) {
            const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, cursor, lt);
            buf.val = `${buf.val}${_p}`;
          }
          buf.val = `${buf.val}${_repl}`;
          cursor = gt + 1 | 0;
          i = cursor;
        }
        continue;
      } else {
        break;
      }
    }
    if (cursor === 0) {
      replaced_angles = text;
    } else {
      if (cursor < len) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(text, cursor);
        buf.val = `${buf.val}${_p}`;
      }
      replaced_angles = buf.val;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import37decode__slack__entities__single__pass(replaced_angles);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(val) {
  if (val.$tag === 6) {
    const _Object = val;
    const _m = _Object._0;
    return _m;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(val) {
  switch (val.$tag) {
    case 0: {
      return false;
    }
    case 2: {
      return false;
    }
    case 1: {
      return true;
    }
    case 3: {
      const _Number = val;
      const _n = _Number._0;
      return _n !== 0 && !(_n !== _n);
    }
    case 4: {
      const _String = val;
      const _s = _String._0;
      return _s.length > 0;
    }
    case 5: {
      return true;
    }
    default: {
      return true;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import22extract__text__content(val) {
  switch (val.$tag) {
    case 4: {
      const _String = val;
      return _String._0;
    }
    case 5: {
      const _Array = val;
      const _items = _Array._0;
      const parts = new _M0TPB5ArrayGsE([], 0);
      const _bind = _items.len;
      const _bind$2 = _items.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const item = _bind$2[_];
          switch (item.$tag) {
            case 4: {
              const _String$2 = item;
              const _s = _String$2._0;
              _M0MPC15array5Array4pushGlE(parts, _s);
              break;
            }
            case 6: {
              const _Object = item;
              const _rec = _Object._0;
              const text = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_rec, new _M0TPB5ArrayGsE(["text", "content", "value", "markdown", "body"], 5));
              if (text.length > 0) {
                _M0MPC15array5Array4pushGlE(parts, text);
              } else {
                const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(_rec, "content");
                if (_bind$3 === undefined) {
                } else {
                  const _Some = _bind$3;
                  const _nested_val = _Some;
                  if (_M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_nested_val)) {
                    const nested = _M0FP37xmatrix13protocol__mbt17workspace__import22extract__text__content(_nested_val);
                    if (nested.length > 0) {
                      _M0MPC15array5Array4pushGlE(parts, nested);
                    }
                  }
                }
              }
              break;
            }
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(parts, "\n"));
    }
    case 6: {
      const _Object = val;
      const _rec = _Object._0;
      let _bind_buf = ["text", "content", "markdown", "body", "message", "delta"];
      let _bind_len = 6;
      const _bind$3 = _bind_len;
      const _bind$4 = _bind_buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$3) {
          const key = _bind$4[_];
          const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(_rec, key);
          if (_bind$5 === undefined) {
          } else {
            const _Some = _bind$5;
            const _sub = _Some;
            const extracted = _M0FP37xmatrix13protocol__mbt17workspace__import22extract__text__content(_sub);
            if (extracted.length > 0) {
              return extracted;
            }
          }
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(_rec, "parts");
      if (_bind$5 === undefined) {
      } else {
        const _Some = _bind$5;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array$2 = _x;
          const _parts_arr = _Array$2._0;
          const extracted = _M0FP37xmatrix13protocol__mbt17workspace__import22extract__text__content(new _M0DTPC14json4Json5Array(_parts_arr));
          if (extracted.length > 0) {
            return extracted;
          }
        }
      }
      return "";
    }
    default: {
      return "";
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import4pad2(n) {
  if (BigInt.asIntN(64, n) < BigInt.asIntN(64, 10n)) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "0";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGlE(_string_builder, n);
    return _string_builder.val;
  } else {
    return _M0MPC15int645Int6418to__string_2einner(n, 10);
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import4pad4(n) {
  if (BigInt.asIntN(64, n) < BigInt.asIntN(64, 0n)) {
    return `-${_M0FP37xmatrix13protocol__mbt17workspace__import4pad4(BigInt.asUintN(64, -n))}`;
  } else {
    if (BigInt.asIntN(64, n) < BigInt.asIntN(64, 10n)) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "000";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGlE(_string_builder, n);
      return _string_builder.val;
    } else {
      if (BigInt.asIntN(64, n) < BigInt.asIntN(64, 100n)) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "00";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGlE(_string_builder, n);
        return _string_builder.val;
      } else {
        if (BigInt.asIntN(64, n) < BigInt.asIntN(64, 1000n)) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "0";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGlE(_string_builder, n);
          return _string_builder.val;
        } else {
          return _M0MPC15int645Int6418to__string_2einner(n, 10);
        }
      }
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import22format__epoch__ms__utc(ms) {
  if (ms <= 0 || (ms !== ms || (ms > _M0FPB18double__max__value || ms < _M0FPB18double__min__value || ms > 8.64e+15))) {
    return "";
  }
  const ms_i64 = $i64_trunc_f64(ms);
  if (1000n === 0n) {
    $panic();
  }
  const total_sec = BigInt.asUintN(64, BigInt.asIntN(64, ms_i64) / BigInt.asIntN(64, 1000n));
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
  const sec_of_day = BigInt.asUintN(64, total_sec - BigInt.asUintN(64, days * 86400n));
  if (3600n === 0n) {
    $panic();
  }
  const hh = BigInt.asUintN(64, BigInt.asIntN(64, sec_of_day) / BigInt.asIntN(64, 3600n));
  if (3600n === 0n) {
    $panic();
  }
  if (60n === 0n) {
    $panic();
  }
  const mm = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asIntN(64, sec_of_day) % BigInt.asIntN(64, 3600n))) / BigInt.asIntN(64, 60n));
  if (60n === 0n) {
    $panic();
  }
  const ss = BigInt.asUintN(64, BigInt.asIntN(64, sec_of_day) % BigInt.asIntN(64, 60n));
  const z_shift = BigInt.asUintN(64, days + 719468n);
  let era;
  if (BigInt.asIntN(64, z_shift) >= BigInt.asIntN(64, 0n)) {
    if (146097n === 0n) {
      $panic();
    }
    era = BigInt.asUintN(64, BigInt.asIntN(64, z_shift) / BigInt.asIntN(64, 146097n));
  } else {
    if (146097n === 0n) {
      $panic();
    }
    era = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, z_shift - 146096n)) / BigInt.asIntN(64, 146097n));
  }
  const doe = BigInt.asUintN(64, z_shift - BigInt.asUintN(64, era * 146097n));
  if (1460n === 0n) {
    $panic();
  }
  const _tmp = BigInt.asUintN(64, doe - BigInt.asUintN(64, BigInt.asIntN(64, doe) / BigInt.asIntN(64, 1460n)));
  if (36524n === 0n) {
    $panic();
  }
  const _tmp$2 = BigInt.asUintN(64, _tmp + BigInt.asUintN(64, BigInt.asIntN(64, doe) / BigInt.asIntN(64, 36524n)));
  if (146096n === 0n) {
    $panic();
  }
  if (365n === 0n) {
    $panic();
  }
  const yoe = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, _tmp$2 - BigInt.asUintN(64, BigInt.asIntN(64, doe) / BigInt.asIntN(64, 146096n)))) / BigInt.asIntN(64, 365n));
  const y = BigInt.asUintN(64, yoe + BigInt.asUintN(64, era * 400n));
  const _tmp$3 = BigInt.asUintN(64, 365n * yoe);
  if (4n === 0n) {
    $panic();
  }
  const _tmp$4 = BigInt.asUintN(64, _tmp$3 + BigInt.asUintN(64, BigInt.asIntN(64, yoe) / BigInt.asIntN(64, 4n)));
  if (100n === 0n) {
    $panic();
  }
  const doy = BigInt.asUintN(64, doe - BigInt.asUintN(64, _tmp$4 - BigInt.asUintN(64, BigInt.asIntN(64, yoe) / BigInt.asIntN(64, 100n))));
  if (153n === 0n) {
    $panic();
  }
  const mp = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asUintN(64, 5n * doy) + 2n)) / BigInt.asIntN(64, 153n));
  if (5n === 0n) {
    $panic();
  }
  const d = BigInt.asUintN(64, BigInt.asUintN(64, doy - BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asUintN(64, 153n * mp) + 2n)) / BigInt.asIntN(64, 5n))) + 1n);
  const m = BigInt.asIntN(64, mp) < BigInt.asIntN(64, 10n) ? BigInt.asUintN(64, mp + 3n) : BigInt.asUintN(64, mp - 9n);
  const year = BigInt.asIntN(64, m) <= BigInt.asIntN(64, 2n) ? BigInt.asUintN(64, y + 1n) : y;
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix13protocol__mbt17workspace__import4pad4(year));
  const _p = "-";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix13protocol__mbt17workspace__import4pad2(m));
  const _p$2 = "-";
  _string_builder.val = `${_string_builder.val}${_p$2}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix13protocol__mbt17workspace__import4pad2(d));
  const _p$3 = " ";
  _string_builder.val = `${_string_builder.val}${_p$3}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix13protocol__mbt17workspace__import4pad2(hh));
  const _p$4 = ":";
  _string_builder.val = `${_string_builder.val}${_p$4}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix13protocol__mbt17workspace__import4pad2(mm));
  const _p$5 = ":";
  _string_builder.val = `${_string_builder.val}${_p$5}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix13protocol__mbt17workspace__import4pad2(ss));
  const _p$6 = " UTC";
  _string_builder.val = `${_string_builder.val}${_p$6}`;
  return _string_builder.val;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24normalize__epoch__number(n) {
  return n !== n || (n > _M0FPB18double__max__value || n < _M0FPB18double__min__value) ? 0 : n > 1e+12 ? n : n * 1000;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import17days__from__civil(y, m, d) {
  const yr = BigInt.asIntN(64, m) <= BigInt.asIntN(64, 2n) ? BigInt.asUintN(64, y - 1n) : y;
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
  if (5n === 0n) {
    $panic();
  }
  const doy = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asUintN(64, 153n * (BigInt.asIntN(64, m) > BigInt.asIntN(64, 2n) ? BigInt.asUintN(64, m - 3n) : BigInt.asUintN(64, m + 9n))) + 2n)) / BigInt.asIntN(64, 5n)) + d) - 1n);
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
function _M0FP37xmatrix13protocol__mbt17workspace__import20parse__fixed__digits(s, pos, count) {
  if (pos < 0 || (pos + count | 0) > s.length) {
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
function _M0FP37xmatrix13protocol__mbt17workspace__import25parse__iso__timestamp__ms(s) {
  const len = s.length;
  if (len < 10 || ((4 >>> 0 < s.length ? s.charCodeAt(4) : $oob()) !== 45 || (7 >>> 0 < s.length ? s.charCodeAt(7) : $oob()) !== 45)) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import20parse__fixed__digits(s, 0, 4);
  let year;
  if (_bind === undefined) {
    return _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind;
    year = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17workspace__import20parse__fixed__digits(s, 5, 2);
  let month;
  if (_bind$2 === undefined) {
    return _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind$2;
    month = _Some;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17workspace__import20parse__fixed__digits(s, 8, 2);
  let day;
  if (_bind$3 === undefined) {
    return _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind$3;
    day = _Some;
  }
  if (month < 1 || (month > 12 || (day < 1 || day > 31))) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  const days = _M0FP37xmatrix13protocol__mbt17workspace__import17days__from__civil(BigInt.asUintN(64, BigInt(year)), BigInt.asUintN(64, BigInt(month)), BigInt.asUintN(64, BigInt(day)));
  if (len === 10) {
    return new _M0DTPC16option6OptionGdE4Some($f64_convert_i64(BigInt.asIntN(64, BigInt.asUintN(64, days * 86400000n))));
  }
  const sep = 10 >>> 0 < s.length ? s.charCodeAt(10) : $oob();
  if (sep !== 84 && (sep !== 116 && sep !== 32)) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt17workspace__import20parse__fixed__digits(s, 11, 2);
  let hh;
  if (_bind$4 === undefined) {
    return _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind$4;
    hh = _Some;
  }
  if (len < 16 || (13 >>> 0 < s.length ? s.charCodeAt(13) : $oob()) !== 58) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt17workspace__import20parse__fixed__digits(s, 14, 2);
  let mm;
  if (_bind$5 === undefined) {
    return _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind$5;
    mm = _Some;
  }
  if (hh > 24 || mm > 59) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  let cursor = 16;
  let ss = 0;
  let ms = 0;
  let _tmp;
  if (cursor < len) {
    const _p = cursor;
    _tmp = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 58;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    const _bind$6 = _M0FP37xmatrix13protocol__mbt17workspace__import20parse__fixed__digits(s, cursor + 1 | 0, 2);
    let _tmp$2;
    if (_bind$6 === undefined) {
      return _M0DTPC16option6OptionGdE4None__;
    } else {
      const _Some = _bind$6;
      _tmp$2 = _Some;
    }
    ss = _tmp$2;
    if (ss > 60) {
      return _M0DTPC16option6OptionGdE4None__;
    }
    cursor = cursor + 3 | 0;
    let _tmp$3;
    if (cursor < len) {
      const _p = cursor;
      _tmp$3 = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 46;
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      cursor = cursor + 1 | 0;
      const frac_start = cursor;
      let scale = 100;
      while (true) {
        if (cursor < len) {
          const _p = cursor;
          const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
          if (c < 48 || c > 57) {
            break;
          }
          if (scale >= 1) {
            ms = ms + (Math.imul(c - 48 | 0, scale) | 0) | 0;
            if (10 === 0) {
              $panic();
            }
            scale = scale / 10 | 0;
          }
          cursor = cursor + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (cursor === frac_start) {
        return _M0DTPC16option6OptionGdE4None__;
      }
    }
  }
  while (true) {
    let _tmp$2;
    if (cursor < len) {
      const _p = cursor;
      _tmp$2 = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 32;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      cursor = cursor + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let tz_offset_ms = 0n;
  if (cursor < len) {
    const _p = cursor;
    const tz_ch = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
    if (tz_ch === 90 || tz_ch === 122) {
      cursor = cursor + 1 | 0;
    } else {
      if (_M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(s, "utc", cursor)) {
        cursor = cursor + 3 | 0;
      } else {
        if (tz_ch === 43 || tz_ch === 45) {
          const sign = tz_ch === 43 ? 1n : 18446744073709551615n;
          const _bind$6 = _M0FP37xmatrix13protocol__mbt17workspace__import20parse__fixed__digits(s, cursor + 1 | 0, 2);
          let tz_h;
          if (_bind$6 === undefined) {
            return _M0DTPC16option6OptionGdE4None__;
          } else {
            const _Some = _bind$6;
            tz_h = _Some;
          }
          cursor = cursor + 3 | 0;
          let tz_m = 0;
          let _tmp$2;
          if (cursor < len) {
            const _p$2 = cursor;
            _tmp$2 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 58;
          } else {
            _tmp$2 = false;
          }
          if (_tmp$2) {
            const _bind$7 = _M0FP37xmatrix13protocol__mbt17workspace__import20parse__fixed__digits(s, cursor + 1 | 0, 2);
            let _tmp$3;
            if (_bind$7 === undefined) {
              return _M0DTPC16option6OptionGdE4None__;
            } else {
              const _Some = _bind$7;
              _tmp$3 = _Some;
            }
            tz_m = _tmp$3;
            cursor = cursor + 3 | 0;
          } else {
            if ((cursor + 2 | 0) <= len) {
              const _bind$7 = _M0FP37xmatrix13protocol__mbt17workspace__import20parse__fixed__digits(s, cursor, 2);
              if (_bind$7 === undefined) {
              } else {
                const _Some = _bind$7;
                const _v = _Some;
                tz_m = _v;
                cursor = cursor + 2 | 0;
              }
            }
          }
          tz_offset_ms = BigInt.asUintN(64, sign * BigInt.asUintN(64, BigInt.asUintN(64, BigInt((Math.imul(tz_h, 3600) | 0) + (Math.imul(tz_m, 60) | 0) | 0)) * 1000n));
        } else {
          return _M0DTPC16option6OptionGdE4None__;
        }
      }
    }
  }
  if (cursor !== len) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  const total_ms = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, days * 86400000n) + BigInt.asUintN(64, BigInt.asUintN(64, BigInt(((Math.imul(hh, 3600) | 0) + (Math.imul(mm, 60) | 0) | 0) + ss | 0)) * 1000n)) + BigInt.asUintN(64, BigInt(ms))) - tz_offset_ms);
  return new _M0DTPC16option6OptionGdE4Some($f64_convert_i64(BigInt.asIntN(64, total_ms)));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import25parse__timestamp__ms__str(raw) {
  const trimmed = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(raw);
  if (trimmed.length === 0) {
    return 0;
  }
  let parsed_num;
  let _try_err;
  _L: {
    _L$2: {
      const _bind = _M0FPC28internal7strconv13parse__double(new _M0TPC16string10StringView(trimmed, 0, trimmed.length));
      let _tmp;
      if (_bind.$tag === 1) {
        const _ok = _bind;
        _tmp = _ok._0;
      } else {
        const _err = _bind;
        _try_err = _err._0;
        break _L$2;
      }
      parsed_num = new _M0DTPB6ResultGduE2Ok(_tmp);
      break _L;
    }
    parsed_num = new _M0DTPB6ResultGduE3Err(undefined);
  }
  if (parsed_num.$tag === 1) {
    const _Ok = parsed_num;
    const _n = _Ok._0;
    if (!(_n !== _n) && !(_n > _M0FPB18double__max__value || _n < _M0FPB18double__min__value)) {
      return _M0FP37xmatrix13protocol__mbt17workspace__import24normalize__epoch__number(_n);
    }
  }
  const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import25parse__iso__timestamp__ms(trimmed);
  if (_bind.$tag === 1) {
    const _Some = _bind;
    return _Some._0;
  } else {
    return 0;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import26parse__timestamp__ms__json(val) {
  switch (val.$tag) {
    case 3: {
      const _Number = val;
      const _n = _Number._0;
      return _M0FP37xmatrix13protocol__mbt17workspace__import24normalize__epoch__number(_n);
    }
    case 4: {
      const _String = val;
      const _s = _String._0;
      return _M0FP37xmatrix13protocol__mbt17workspace__import25parse__timestamp__ms__str(_s);
    }
    default: {
      return 0;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import28format__utc__timestamp__json(val) {
  const ms = _M0FP37xmatrix13protocol__mbt17workspace__import26parse__timestamp__ms__json(val);
  if (ms <= 0) {
    if (val.$tag === 4) {
      const _String = val;
      const _s = _String._0;
      return _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_s);
    } else {
      return "";
    }
  } else {
    return _M0FP37xmatrix13protocol__mbt17workspace__import22format__epoch__ms__utc(ms);
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(obj, keys) {
  if (obj === undefined) {
    return _M0FPC14json4null;
  } else {
    const _Some = obj;
    const _m = _Some;
    const _bind = keys.len;
    const _bind$2 = keys.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const k = _bind$2[_];
        const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(_m, k);
        if (_bind$3 === undefined) {
        } else {
          const _Some$2 = _bind$3;
          const _x = _Some$2;
          if (_x.$tag === 0) {
          } else {
            return _x;
          }
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0FPC14json4null;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import9json__get(obj, key) {
  if (obj === undefined) {
    return _M0FPC14json4null;
  } else {
    const _Some = obj;
    const _m = _Some;
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, key);
    if (_bind === undefined) {
      return _M0FPC14json4null;
    } else {
      const _Some$2 = _bind;
      return _Some$2;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import25normalize__raft__messages(rows, page_dir, lookup) {
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE([], 0);
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let idx = 0;
  const _bind$2 = rows.len;
  const _bind$3 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const raw = _bind$3[_];
      _L: {
        const _bind$4 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(raw);
        let rec;
        if (_bind$4 === undefined) {
          break _L;
        } else {
          const _Some = _bind$4;
          rec = _Some;
        }
        const _bind$5 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "sender"));
        let sender_rec;
        if (_bind$5 === undefined) {
          sender_rec = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "author"));
        } else {
          const _Some = _bind$5;
          const _s = _Some;
          sender_rec = _s;
        }
        let author = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(sender_rec, new _M0TPB5ArrayGsE(["name", "displayName", "handle"], 3));
        if (author.length === 0) {
          author = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["senderName", "sender_name", "authorName"], 3));
        }
        if (author.length === 0) {
          author = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(sender_rec, new _M0TPB5ArrayGsE(["id"], 1));
        }
        if (author.length === 0) {
          author = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["sender", "author", "role"], 3));
        }
        if (author.length === 0) {
          author = "Unknown";
        }
        const text = _M0FP37xmatrix13protocol__mbt17workspace__import22extract__text__content(_M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(rec, new _M0TPB5ArrayGsE(["text", "content", "body", "markdown"], 4)));
        const id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["id", "messageId", "message_id"], 3));
        const thread_rec = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "thread"));
        let pid_str = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["replyTo", "reply_to", "parentId", "parent_id", "parentMessageId"], 5));
        if (pid_str.length === 0) {
          pid_str = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(thread_rec, new _M0TPB5ArrayGsE(["parentMessageId", "rootMessageId"], 2));
        }
        const parent_id = pid_str.length > 0 ? pid_str : undefined;
        const ts_raw = _M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(rec, new _M0TPB5ArrayGsE(["createdAt", "created_at", "timestamp", "ts"], 4));
        const attachments = _M0FP37xmatrix13protocol__mbt17workspace__import28format__attachment__markdown(_M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(rec, new _M0TPB5ArrayGsE(["attachments", "files"], 2)), page_dir, lookup);
        if (text.length === 0 && attachments.len === 0) {
          break _L;
        }
        if (id.length > 0) {
          if (_M0MPB3Map8containsGsbE(seen, id)) {
            break _L;
          }
          _M0MPB3Map3setGsbE(seen, id, true);
        }
        _M0MPC15array5Array4pushGlE(out, new _M0TP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessage(id, author, text, _M0FP37xmatrix13protocol__mbt17workspace__import26parse__timestamp__ms__json(ts_raw), _M0FP37xmatrix13protocol__mbt17workspace__import28format__utc__timestamp__json(ts_raw), parent_id, attachments, idx));
        idx = idx + 1 | 0;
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
function _M0FP37xmatrix13protocol__mbt17workspace__import27format__utc__timestamp__str(raw) {
  const ms = _M0FP37xmatrix13protocol__mbt17workspace__import25parse__timestamp__ms__str(raw);
  return ms <= 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(raw) : _M0FP37xmatrix13protocol__mbt17workspace__import22format__epoch__ms__utc(ms);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import25parse__slack__export__mbt(files, default_workspace_name) {
  const warnings = new _M0TPB5ArrayGsE([], 0);
  const lookup = _M0FP37xmatrix13protocol__mbt17workspace__import20build__asset__lookup(files);
  const drafts = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import9DraftPageE([], 0);
  const normalized = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import25MbtWorkspaceImportRawFileE([], 0);
  const _bind = [];
  const top_dirs = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let sole_top = "";
  let all_have_slash = true;
  const _bind$2 = files.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const f = files[_];
      _L: {
        const clean = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(f.path);
        if (clean.length === 0) {
          break _L;
        }
        const _bind$3 = _M0FP37xmatrix13protocol__mbt17workspace__import11split__char(clean, 47);
        if (0 >= _bind$3.len) {
          $panic();
        }
        const first_seg = _bind$3.buf[0];
        if (!_M0MPB3Map8containsGsbE(top_dirs, first_seg)) {
          _M0MPB3Map3setGsbE(top_dirs, first_seg, true);
          sole_top = first_seg;
        }
        if (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(clean, "/")) {
          all_have_slash = false;
        }
        _M0MPC15array5Array4pushGlE(normalized, new _M0TP37xmatrix13protocol__mbt17workspace__import25MbtWorkspaceImportRawFile(clean, f.text, f.bytes));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const strip_root = top_dirs.size === 1 && (normalized.len > 0 && all_have_slash);
  const root_name = strip_root ? sole_top : "";
  const workspace_name = root_name.length > 0 && !_M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(root_name, "slack", 0) ? root_name : default_workspace_name;
  const _bind$3 = [];
  const user_name_by_id = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$3, 0, 0), undefined);
  const _bind$4 = [];
  const channel_meta_by_name = _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaE(new _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaEE(_bind$4, 0, 0), undefined);
  const _bind$5 = [];
  const daily_files_by_channel = _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(new _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketEE(_bind$5, 0, 0), undefined);
  const _bind$6 = normalized.len;
  const _bind$7 = normalized.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$6) {
      const file = _bind$7[_];
      _L: {
        if (!_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(file.path, ".json")) {
          break _L;
        }
        const _bind$8 = file.text;
        let file_text;
        if (_bind$8 === undefined) {
          break _L;
        } else {
          const _Some = _bind$8;
          file_text = _Some;
        }
        const rel = strip_root ? _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(file.path, root_name.length + 1 | 0) : file.path;
        const lower_rel = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(rel);
        const parsed_opt = _M0FP37xmatrix13protocol__mbt17workspace__import17safe__json__parse(file_text);
        let parsed_arr_opt;
        if (parsed_opt === undefined) {
          parsed_arr_opt = undefined;
        } else {
          const _Some = parsed_opt;
          const _j = _Some;
          parsed_arr_opt = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_j);
        }
        if (parsed_arr_opt === undefined) {
          break _L;
        } else {
          const _Some = parsed_arr_opt;
          const _arr = _Some;
          if (lower_rel === "users.json") {
            const _bind$9 = _arr.len;
            const _bind$10 = _arr.buf;
            let _tmp$3 = 0;
            while (true) {
              const _$2 = _tmp$3;
              if (_$2 < _bind$9) {
                const entry = _bind$10[_$2];
                const _bind$11 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(entry);
                if (_bind$11 === undefined) {
                } else {
                  const _Some$2 = _bind$11;
                  const _rec = _Some$2;
                  const id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_rec, new _M0TPB5ArrayGsE(["id"], 1));
                  if (id.length > 0) {
                    const profile = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(_rec, "profile"));
                    let name = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(profile, new _M0TPB5ArrayGsE(["display_name", "real_name"], 2));
                    if (name.length === 0) {
                      name = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_rec, new _M0TPB5ArrayGsE(["real_name", "name"], 2));
                    }
                    if (name.length === 0) {
                      name = id;
                    }
                    _M0MPB3Map3setGssE(user_name_by_id, id, name);
                  }
                }
                _tmp$3 = _$2 + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            break _L;
          }
          if (lower_rel === "channels.json" || (lower_rel === "groups.json" || (lower_rel === "dms.json" || lower_rel === "mpims.json"))) {
            const _bind$9 = _arr.len;
            const _bind$10 = _arr.buf;
            let _tmp$3 = 0;
            while (true) {
              const _$2 = _tmp$3;
              if (_$2 < _bind$9) {
                const entry = _bind$10[_$2];
                const _bind$11 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(entry);
                if (_bind$11 === undefined) {
                } else {
                  const _Some$2 = _bind$11;
                  const _rec = _Some$2;
                  const id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_rec, new _M0TPB5ArrayGsE(["id"], 1));
                  const raw_name = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_rec, new _M0TPB5ArrayGsE(["name"], 1));
                  const name = raw_name.length > 0 ? raw_name : id;
                  if (name.length > 0) {
                    const topic = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(_rec, "topic")), new _M0TPB5ArrayGsE(["value"], 1));
                    const purpose = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(_rec, "purpose")), new _M0TPB5ArrayGsE(["value"], 1));
                    const meta_id = id.length > 0 ? id : name;
                    _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaE(channel_meta_by_name, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(name), new _M0TP37xmatrix13protocol__mbt17workspace__import16SlackChannelMeta(meta_id, name, topic, purpose));
                  }
                }
                _tmp$3 = _$2 + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            break _L;
          }
          const slash_idx = _M0FP37xmatrix13protocol__mbt17workspace__import21last__index__of__char(rel, 47);
          if (slash_idx > 0) {
            const channel_dir = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(rel, 0, slash_idx);
            const key = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(channel_dir);
            const _bind$9 = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(daily_files_by_channel, key);
            if (_bind$9 === undefined) {
              _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(daily_files_by_channel, key, new _M0TP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucket(channel_dir, new _M0TPB5ArrayGUssEE([{ _0: file.path, _1: file_text }], 1)));
            } else {
              const _Some$2 = _bind$9;
              const _b = _Some$2;
              _M0MPC15array5Array4pushGlE(_b.files, { _0: file.path, _1: file_text });
            }
          } else {
            if (slash_idx < 0) {
              const base = _M0FP37xmatrix13protocol__mbt17workspace__import16strip__json__ext(rel);
              const key = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(base);
              const _bind$9 = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(daily_files_by_channel, key);
              if (_bind$9 === undefined) {
                _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketE(daily_files_by_channel, key, new _M0TP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucket(base, new _M0TPB5ArrayGUssEE([{ _0: file.path, _1: file_text }], 1)));
              } else {
                const _Some$2 = _bind$9;
                const _b = _Some$2;
                _M0MPC15array5Array4pushGlE(_b.files, { _0: file.path, _1: file_text });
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
  const _bind$8 = [];
  const channel_link_by_id = _M0MPB3Map3MapGsUssEE(new _M0TPB9ArrayViewGUsUssEEE(_bind$8, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GssE(daily_files_by_channel);
  while (true) {
    const _bind$9 = _M0MPB5Iter24nextGssE(_it);
    if (_bind$9 === undefined) {
      break;
    } else {
      const _Some = _bind$9;
      const _x = _Some;
      const _bucket = _x._1;
      const channel_name = _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(_bucket.dir);
      const _bind$10 = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaE(channel_meta_by_name, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(channel_name));
      if (_bind$10 === undefined) {
      } else {
        const _Some$2 = _bind$10;
        const _meta = _Some$2;
        if (_meta.id.length > 0) {
          const _tmp$3 = _meta.id;
          const _tmp$4 = _meta.name;
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, _bucket.dir);
          const _p = ".md";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB3Map3setGsUssEE(channel_link_by_id, _tmp$3, { _0: _tmp$4, _1: _string_builder.val });
        }
      }
      continue;
    }
  }
  const sorted_channels = new _M0TPB5ArrayGUsRP37xmatrix13protocol__mbt17workspace__import18SlackChannelBucketEE([], 0);
  const _it$2 = _M0MPB3Map5iter2GssE(daily_files_by_channel);
  while (true) {
    const _bind$9 = _M0MPB5Iter24nextGssE(_it$2);
    if (_bind$9 === undefined) {
      break;
    } else {
      const _Some = _bind$9;
      const _x = _Some;
      const _k = _x._0;
      const _b = _x._1;
      _M0MPC15array5Array4pushGlE(sorted_channels, { _0: _k, _1: _b });
      continue;
    }
  }
  _M0MPC15array5Array8sort__byGUssEE(sorted_channels, (a, b) => _M0FP37xmatrix13protocol__mbt17workspace__import21compare__locale__like(a._0, b._0));
  const _bind$9 = sorted_channels.len;
  const _bind$10 = sorted_channels.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$9) {
      const pair = _bind$10[_];
      const bucket = pair._1;
      const channel_name = _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(bucket.dir);
      const meta_opt = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import16SlackChannelMetaE(channel_meta_by_name, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(channel_name));
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, bucket.dir);
      const _p = ".md";
      _string_builder.val = `${_string_builder.val}${_p}`;
      const page_export_path = _string_builder.val;
      const page_dir = _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(page_export_path);
      const _bind$11 = [];
      const by_ts = _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE(new _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageEE(_bind$11, 0, 0), undefined);
      let order_counter = 0;
      const sorted_days = new _M0TPB5ArrayGUssEE([], 0);
      const _bind$12 = bucket.files;
      const _bind$13 = _bind$12.len;
      const _bind$14 = _bind$12.buf;
      let _tmp$4 = 0;
      while (true) {
        const _$2 = _tmp$4;
        if (_$2 < _bind$13) {
          const df = _bind$14[_$2];
          _M0MPC15array5Array4pushGlE(sorted_days, df);
          _tmp$4 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPC15array5Array8sort__byGUssEE(sorted_days, (a, b) => _M0FP37xmatrix13protocol__mbt17workspace__import21compare__locale__like(a._0, b._0));
      const _bind$15 = sorted_days.len;
      const _bind$16 = sorted_days.buf;
      let _tmp$5 = 0;
      while (true) {
        const _$2 = _tmp$5;
        if (_$2 < _bind$15) {
          const day_file = _bind$16[_$2];
          _L: {
            let rows;
            _L$2: {
              _L$3: {
                const _bind$17 = _M0FP37xmatrix13protocol__mbt17workspace__import17safe__json__parse(day_file._1);
                if (_bind$17 === undefined) {
                  break _L$3;
                } else {
                  const _Some = _bind$17;
                  const _x = _Some;
                  if (_x.$tag === 5) {
                    const _Array = _x;
                    rows = _Array._0;
                  } else {
                    break _L$3;
                  }
                }
                break _L$2;
              }
              break _L;
            }
            const _bind$17 = rows.len;
            const _bind$18 = rows.buf;
            let _tmp$6 = 0;
            while (true) {
              const _$3 = _tmp$6;
              if (_$3 < _bind$17) {
                const raw_msg = _bind$18[_$3];
                _L$3: {
                  const _bind$19 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(raw_msg);
                  let msg;
                  if (_bind$19 === undefined) {
                    break _L$3;
                  } else {
                    const _Some = _bind$19;
                    msg = _Some;
                  }
                  const ts = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(msg, new _M0TPB5ArrayGsE(["ts", "client_msg_id"], 2));
                  if (ts.length === 0) {
                    break _L$3;
                  }
                  const user_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(msg, new _M0TPB5ArrayGsE(["user", "bot_id"], 2));
                  const user_profile = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(msg, "user_profile"));
                  let author;
                  if (user_id.length > 0) {
                    const _bind$20 = _M0MPB3Map3getGssE(user_name_by_id, user_id);
                    if (_bind$20 === undefined) {
                      author = "";
                    } else {
                      const _Some = _bind$20;
                      author = _Some;
                    }
                  } else {
                    author = "";
                  }
                  if (author.length === 0) {
                    author = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(user_profile, new _M0TPB5ArrayGsE(["display_name", "real_name", "name"], 3));
                  }
                  if (author.length === 0) {
                    author = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(msg, new _M0TPB5ArrayGsE(["username"], 1));
                  }
                  if (author.length === 0) {
                    author = user_id.length > 0 ? user_id : "Unknown";
                  }
                  const raw_text = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(msg, new _M0TPB5ArrayGsE(["text"], 1));
                  const formatted_text = raw_text.length > 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import21format__slack__mrkdwn(raw_text, user_name_by_id, channel_link_by_id) : "";
                  const thread_ts = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(msg, new _M0TPB5ArrayGsE(["thread_ts"], 1));
                  const parent_id = thread_ts.length > 0 && !(thread_ts === ts) ? thread_ts : undefined;
                  const attachments = _M0FP37xmatrix13protocol__mbt17workspace__import28format__attachment__markdown(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(msg, "files"), page_dir, lookup);
                  if (formatted_text.length === 0 && attachments.len === 0) {
                    break _L$3;
                  }
                  const cur_order = order_counter;
                  order_counter = order_counter + 1 | 0;
                  if (!_M0MPB3Map8containsGsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE(by_ts, ts)) {
                    _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE(by_ts, ts, new _M0TP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessage(ts, author, formatted_text, _M0FP37xmatrix13protocol__mbt17workspace__import25parse__timestamp__ms__str(ts), _M0FP37xmatrix13protocol__mbt17workspace__import27format__utc__timestamp__str(ts), parent_id, attachments, cur_order));
                  }
                  break _L$3;
                }
                _tmp$6 = _$3 + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            break _L;
          }
          _tmp$5 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const body_parts = new _M0TPB5ArrayGsE([], 0);
      if (meta_opt === undefined) {
      } else {
        const _Some = meta_opt;
        const _meta = _Some;
        if (_meta.purpose.length > 0) {
          const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p$2 = "> ";
          _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _meta.purpose);
          _M0MPC15array5Array4pushGlE(body_parts, _string_builder$2.val);
        }
        let _tmp$6;
        if (_meta.topic.length > 0) {
          const _p$2 = _meta.topic;
          const _p$3 = _meta.purpose;
          _tmp$6 = !(_p$2 === _p$3);
        } else {
          _tmp$6 = false;
        }
        if (_tmp$6) {
          const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p$2 = "Topic: ";
          _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _meta.topic);
          _M0MPC15array5Array4pushGlE(body_parts, _string_builder$2.val);
        }
      }
      const msg_list = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE([], 0);
      const _it$3 = _M0MPB3Map5iter2GssE(by_ts);
      while (true) {
        const _bind$17 = _M0MPB5Iter24nextGssE(_it$3);
        if (_bind$17 === undefined) {
          break;
        } else {
          const _Some = _bind$17;
          const _x = _Some;
          const _m = _x._1;
          _M0MPC15array5Array4pushGlE(msg_list, _m);
          continue;
        }
      }
      const timeline_md = _M0FP37xmatrix13protocol__mbt17workspace__import36render__threaded__timeline__markdown(msg_list);
      if (timeline_md.length > 0) {
        _M0MPC15array5Array4pushGlE(body_parts, timeline_md);
      }
      let ch_key_id;
      if (meta_opt === undefined) {
        ch_key_id = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(bucket.dir);
      } else {
        const _Some = meta_opt;
        const _meta = _Some;
        ch_key_id = _meta.id.length > 0 ? _meta.id : _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(bucket.dir);
      }
      let ch_display;
      if (meta_opt === undefined) {
        ch_display = channel_name;
      } else {
        const _Some = meta_opt;
        const _meta = _Some;
        ch_display = _meta.name.length > 0 ? _meta.name : channel_name;
      }
      const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p$2 = "slack:channel:";
      _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, ch_key_id);
      const _tmp$6 = _string_builder$2.val;
      const _string_builder$3 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p$3 = "#";
      _string_builder$3.val = `${_string_builder$3.val}${_p$3}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, ch_display);
      const _tmp$7 = _string_builder$3.val;
      const _tmp$8 = _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(body_parts, "\n\n");
      const _string_builder$4 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder$4, channel_name);
      const _p$4 = ".md";
      _string_builder$4.val = `${_string_builder$4.val}${_p$4}`;
      _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_tmp$6, undefined, page_export_path, _tmp$7, _tmp$8, "page", new _M0TPB5ArrayGsE([page_export_path, _string_builder$4.val], 2)));
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import27finalize__workspace__import("slack", workspace_name, drafts, lookup.asset_paths, warnings);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import15json__is__false(val) {
  if (val.$tag === 2) {
    return true;
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import14json__is__true(val) {
  if (val.$tag === 1) {
    return true;
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24parse__raft__export__mbt(files, default_workspace_name) {
  const warnings = new _M0TPB5ArrayGsE([], 0);
  const lookup = _M0FP37xmatrix13protocol__mbt17workspace__import20build__asset__lookup(files);
  const drafts = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import9DraftPageE([], 0);
  const _bind = [];
  const folder_by_lower = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  let workspace_name = default_workspace_name;
  const _bind$2 = [];
  const histories = _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketE(new _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketEE(_bind$2, 0, 0), undefined);
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17workspace__import19parsed__json__files(files);
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$4) {
      const entry = _bind$5[_];
      const clean = entry.clean;
      const dir = entry.dir;
      const file_title = _M0FP37xmatrix13protocol__mbt17workspace__import16strip__json__ext(_M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(clean));
      const _bind$6 = entry.parsed_items;
      const _bind$7 = _bind$6.len;
      const _bind$8 = _bind$6.buf;
      let _tmp$2 = 0;
      while (true) {
        const _$2 = _tmp$2;
        if (_$2 < _bind$7) {
          const item = _bind$8[_$2];
          _L: {
            const _bind$9 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(item);
            let rec;
            if (_bind$9 === undefined) {
              break _L;
            } else {
              const _Some = _bind$9;
              rec = _Some;
            }
            if (_M0FP37xmatrix13protocol__mbt17workspace__import15json__is__false(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "ok"))) {
              let err_msg = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "error")), new _M0TPB5ArrayGsE(["message"], 1));
              if (err_msg.length === 0) {
                err_msg = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["error"], 1));
              }
              if (err_msg.length > 0) {
                const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p = "Skipped failed Raft output in \"";
                _string_builder.val = `${_string_builder.val}${_p}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder, clean);
                const _p$2 = "\": ";
                _string_builder.val = `${_string_builder.val}${_p$2}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder, err_msg);
                _M0MPC15array5Array4pushGlE(warnings, _string_builder.val);
              }
              break _L;
            }
            const next_kind = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "next")), new _M0TPB5ArrayGsE(["kind"], 1));
            const _bind$10 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "data"));
            if (_bind$10 === undefined) {
            } else {
              const _Some = _bind$10;
              const _data_rec = _Some;
              const _bind$11 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(_data_rec, "messages"));
              let has_envelope_payload;
              if (_bind$11 === undefined) {
                if (_M0MPB3Map8containsGsRPC14json4JsonE(_data_rec, "target")) {
                  has_envelope_payload = true;
                } else {
                  const _bind$12 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(_data_rec, "channels"));
                  let _tmp$3;
                  if (_bind$12 === undefined) {
                    const _bind$13 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(_data_rec, "notes"));
                    if (_bind$13 === undefined) {
                      const _bind$14 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(_data_rec, "memories"));
                      if (_bind$14 === undefined) {
                        const _bind$15 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(_data_rec, "memory"));
                        _tmp$3 = !(_bind$15 === undefined);
                      } else {
                        _tmp$3 = true;
                      }
                    } else {
                      _tmp$3 = true;
                    }
                  } else {
                    _tmp$3 = true;
                  }
                  has_envelope_payload = _tmp$3;
                }
              } else {
                has_envelope_payload = true;
              }
              if (has_envelope_payload) {
                rec = _data_rec;
              }
            }
            let ws = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "workspace")), new _M0TPB5ArrayGsE(["name"], 1));
            if (ws.length === 0) {
              ws = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["workspaceName", "spaceName"], 2));
            }
            if (ws.length > 0) {
              workspace_name = ws;
            }
            const target_val = _M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "target");
            const target_rec = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(target_val);
            let target_name = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(target_rec, new _M0TPB5ArrayGsE(["name", "title", "slug"], 3));
            if (target_name.length === 0) {
              if (target_val.$tag === 4) {
                const _String = target_val;
                const _s = _String._0;
                target_name = _s;
              }
            }
            let target_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(target_rec, new _M0TPB5ArrayGsE(["id", "slug"], 2));
            if (target_id.length === 0) {
              target_id = target_name;
            }
            let handled_container = false;
            let dir_prefix;
            if (dir.length > 0) {
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, dir);
              const _p = "/";
              _string_builder.val = `${_string_builder.val}${_p}`;
              dir_prefix = _string_builder.val;
            } else {
              dir_prefix = "";
            }
            const _bind$11 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "channels"));
            if (_bind$11 === undefined) {
            } else {
              const _Some = _bind$11;
              const _channels_arr = _Some;
              handled_container = true;
              const _bind$12 = _channels_arr.len;
              const _bind$13 = _channels_arr.buf;
              let _tmp$3 = 0;
              while (true) {
                const _$3 = _tmp$3;
                if (_$3 < _bind$12) {
                  const ch_raw = _bind$13[_$3];
                  _L$2: {
                    const _bind$14 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(ch_raw);
                    let ch;
                    if (_bind$14 === undefined) {
                      break _L$2;
                    } else {
                      const _Some$2 = _bind$14;
                      ch = _Some$2;
                    }
                    const raw_ch_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(ch, new _M0TPB5ArrayGsE(["id", "slug", "name"], 3));
                    let ch_id;
                    if (raw_ch_id.length > 0) {
                      ch_id = raw_ch_id;
                    } else {
                      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                      const _p = "channel-";
                      _string_builder.val = `${_string_builder.val}${_p}`;
                      _M0MPB13StringBuilder13write__objectGiE(_string_builder, drafts.len + 1 | 0);
                      ch_id = _string_builder.val;
                    }
                    const raw_ch_name = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(ch, new _M0TPB5ArrayGsE(["name", "title"], 2));
                    const ch_name = raw_ch_name.length > 0 ? raw_ch_name : ch_id;
                    const _bind$15 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(ch, "messages"));
                    let msgs;
                    if (_bind$15 === undefined) {
                      msgs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
                    } else {
                      const _Some$2 = _bind$15;
                      msgs = _Some$2;
                    }
                    const normalized_msgs = _M0FP37xmatrix13protocol__mbt17workspace__import25normalize__raft__messages(msgs, dir, lookup);
                    const parent_key = _M0FP37xmatrix13protocol__mbt17workspace__import25ensure__workspace__folder("raft", folder_by_lower, drafts, dir);
                    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                    _M0MPB13StringBuilder13write__objectGsE(_string_builder, dir_prefix);
                    _M0MPB13StringBuilder13write__objectGsE(_string_builder, ch_name);
                    const _p = ".md";
                    _string_builder.val = `${_string_builder.val}${_p}`;
                    const exp_path = _string_builder.val;
                    const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                    const _p$2 = "raft:channel:";
                    _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
                    _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, ch_id);
                    _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_string_builder$2.val, parent_key, exp_path, ch_name, _M0FP37xmatrix13protocol__mbt17workspace__import36render__threaded__timeline__markdown(normalized_msgs), "page", new _M0TPB5ArrayGsE([exp_path], 1)));
                    break _L$2;
                  }
                  _tmp$3 = _$3 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            }
            let _bind_buf = [{ _0: "note", _1: _M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "notes") }, { _0: "memory", _1: _M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(rec, new _M0TPB5ArrayGsE(["memories", "memory"], 2)) }];
            let _bind_len = 2;
            const _bind$12 = _bind_len;
            const _bind$13 = _bind_buf;
            let _tmp$3 = 0;
            while (true) {
              const _$3 = _tmp$3;
              if (_$3 < _bind$12) {
                const doc_spec = _bind$13[_$3];
                const _kind = doc_spec._0;
                const _list_val = doc_spec._1;
                const _bind$14 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_list_val);
                if (_bind$14 === undefined) {
                } else {
                  const _Some = _bind$14;
                  const _doc_list = _Some;
                  handled_container = true;
                  const _bind$15 = _doc_list.len;
                  const _bind$16 = _doc_list.buf;
                  let _tmp$4 = 0;
                  while (true) {
                    const _$4 = _tmp$4;
                    if (_$4 < _bind$15) {
                      const doc_raw = _bind$16[_$4];
                      _L$2: {
                        const _bind$17 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(doc_raw);
                        let doc;
                        if (_bind$17 === undefined) {
                          break _L$2;
                        } else {
                          const _Some$2 = _bind$17;
                          doc = _Some$2;
                        }
                        const raw_doc_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(doc, new _M0TPB5ArrayGsE(["id", "slug"], 2));
                        let doc_id;
                        if (raw_doc_id.length > 0) {
                          doc_id = raw_doc_id;
                        } else {
                          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                          _M0MPB13StringBuilder13write__objectGsE(_string_builder, _kind);
                          const _p = "-";
                          _string_builder.val = `${_string_builder.val}${_p}`;
                          _M0MPB13StringBuilder13write__objectGiE(_string_builder, drafts.len + 1 | 0);
                          doc_id = _string_builder.val;
                        }
                        const raw_doc_title = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(doc, new _M0TPB5ArrayGsE(["title", "name", "key"], 3));
                        const doc_title = raw_doc_title.length > 0 ? raw_doc_title : _kind === "memory" ? "Memory" : "Untitled Note";
                        const doc_body = _M0FP37xmatrix13protocol__mbt17workspace__import22extract__text__content(_M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(doc, new _M0TPB5ArrayGsE(["content", "body", "markdown", "text", "summary"], 5)));
                        const parent_key = _M0FP37xmatrix13protocol__mbt17workspace__import25ensure__workspace__folder("raft", folder_by_lower, drafts, dir);
                        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                        const _p = "raft:";
                        _string_builder.val = `${_string_builder.val}${_p}`;
                        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _kind);
                        const _p$2 = ":";
                        _string_builder.val = `${_string_builder.val}${_p$2}`;
                        _M0MPB13StringBuilder13write__objectGsE(_string_builder, doc_id);
                        const _tmp$5 = _string_builder.val;
                        const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                        _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, dir_prefix);
                        _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, doc_id);
                        const _p$3 = ".md";
                        _string_builder$2.val = `${_string_builder$2.val}${_p$3}`;
                        _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_tmp$5, parent_key, _string_builder$2.val, doc_title, doc_body, "page", new _M0TPB5ArrayGsE([], 0)));
                        break _L$2;
                      }
                      _tmp$4 = _$4 + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                }
                _tmp$3 = _$3 + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            const messages_opt = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "messages"));
            const is_flat_msg = _M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "sender")) || (_M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "text")) || (_M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "content")) || _M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "body"))));
            if (messages_opt === undefined) {
              if (handled_container) {
                break _L;
              } else {
                if (!is_flat_msg) {
                  break _L;
                }
              }
            }
            let container_id;
            _L$2: {
              _L$3: {
                if (messages_opt === undefined) {
                  break _L$3;
                } else {
                  if (target_id.length > 0) {
                    container_id = target_id;
                  } else {
                    break _L$3;
                  }
                }
                break _L$2;
              }
              container_id = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(clean);
            }
            const ws_id_raw = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "workspace")), new _M0TPB5ArrayGsE(["id"], 1));
            const ws_key = ws_id_raw.length > 0 ? ws_id_raw : ws;
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            _M0MPB13StringBuilder13write__objectGiE(_string_builder, dir.length);
            const _p = ":";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, dir);
            const _p$2 = "|";
            _string_builder.val = `${_string_builder.val}${_p$2}`;
            _M0MPB13StringBuilder13write__objectGiE(_string_builder, ws_key.length);
            const _p$3 = ":";
            _string_builder.val = `${_string_builder.val}${_p$3}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, ws_key);
            const _p$4 = "|";
            _string_builder.val = `${_string_builder.val}${_p$4}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, container_id);
            const hist_key = _string_builder.val;
            const _bind$14 = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketE(histories, hist_key);
            let history;
            if (_bind$14 === undefined) {
              const h = new _M0TP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucket(dir, container_id, target_name.length > 0 ? target_name : file_title, new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0), false);
              _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import17RaftHistoryBucketE(histories, hist_key, h);
              history = h;
            } else {
              const _Some = _bind$14;
              history = _Some;
            }
            if (messages_opt === undefined) {
              _M0MPC15array5Array4pushGlE(history.raw_messages, rec);
            } else {
              const _Some = messages_opt;
              const _messages = _Some;
              if (_M0FP37xmatrix13protocol__mbt17workspace__import14json__is__true(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "hasOlder")) || (_M0FP37xmatrix13protocol__mbt17workspace__import14json__is__true(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "hasNewer")) || (_M0FP37xmatrix13protocol__mbt17workspace__import14json__is__true(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "has_older")) || (_M0FP37xmatrix13protocol__mbt17workspace__import14json__is__true(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "has_newer")) || (next_kind === "read_older" || next_kind === "read_newer"))))) {
                history.paginated = true;
              }
              const _bind$15 = _messages.len;
              const _bind$16 = _messages.buf;
              let _tmp$4 = 0;
              while (true) {
                const _$3 = _tmp$4;
                if (_$3 < _bind$15) {
                  const message = _bind$16[_$3];
                  const _bind$17 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(message);
                  if (_bind$17 === undefined) {
                  } else {
                    const _Some$2 = _bind$17;
                    const _row = _Some$2;
                    _M0MPC15array5Array4pushGlE(history.raw_messages, _row);
                  }
                  _tmp$4 = _$3 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            }
            break _L;
          }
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
  const _bind$6 = [];
  const target_keys = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$6, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GssE(histories);
  while (true) {
    const _bind$7 = _M0MPB5Iter24nextGssE(_it);
    if (_bind$7 === undefined) {
      break;
    } else {
      const _Some = _bind$7;
      const _x = _Some;
      const _history = _x._1;
      if (_history.paginated) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "Raft returned a page of history for \"";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _history.container_title);
        const _p$2 = "\". Only messages in the selected files will be imported.";
        _string_builder.val = `${_string_builder.val}${_p$2}`;
        _M0MPC15array5Array4pushGlE(warnings, _string_builder.val);
      }
      if (_history.raw_messages.len > 0) {
        const dir = _history.dir;
        let dir_prefix;
        if (dir.length > 0) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, dir);
          const _p = "/";
          _string_builder.val = `${_string_builder.val}${_p}`;
          dir_prefix = _string_builder.val;
        } else {
          dir_prefix = "";
        }
        const parent_source_key = _M0FP37xmatrix13protocol__mbt17workspace__import25ensure__workspace__folder("raft", folder_by_lower, drafts, dir);
        const _bind$8 = [];
        const by_thread = _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketE(new _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketEE(_bind$8, 0, 0), undefined);
        const channel_root_msgs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind$9 = _history.raw_messages;
        const _bind$10 = _bind$9.len;
        const _bind$11 = _bind$9.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$10) {
            const msg = _bind$11[_];
            const thread_rec = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(msg, "thread"));
            let thread_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(thread_rec, new _M0TPB5ArrayGsE(["id"], 1));
            if (thread_id.length === 0) {
              thread_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(msg, new _M0TPB5ArrayGsE(["threadId", "thread_id"], 2));
            }
            const thread_title = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(thread_rec, new _M0TPB5ArrayGsE(["title", "name"], 2));
            if (thread_id.length > 0) {
              const _bind$12 = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketE(by_thread, thread_id);
              let bucket;
              if (_bind$12 === undefined) {
                let _tmp$3;
                if (thread_title.length > 0) {
                  _tmp$3 = thread_title;
                } else {
                  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                  const _p = "Thread ";
                  _string_builder.val = `${_string_builder.val}${_p}`;
                  _M0MPB13StringBuilder13write__objectGsE(_string_builder, thread_id);
                  _tmp$3 = _string_builder.val;
                }
                const b = new _M0TP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucket(_tmp$3, new _M0TPB5ArrayGRPC14json4JsonE([], 0));
                _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import16RaftThreadBucketE(by_thread, thread_id, b);
                bucket = b;
              } else {
                const _Some$2 = _bind$12;
                bucket = _Some$2;
              }
              if (thread_title.length > 0 && _M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(bucket.title, "Thread ")) {
                bucket.title = thread_title;
              }
              _M0MPC15array5Array4pushGlE(bucket.msgs, new _M0DTPC14json4Json6Object(msg));
            } else {
              _M0MPC15array5Array4pushGlE(channel_root_msgs, new _M0DTPC14json4Json6Object(msg));
            }
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, dir_prefix);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _history.container_title);
        const _p = ".md";
        _string_builder.val = `${_string_builder.val}${_p}`;
        const export_path = _string_builder.val;
        const normalized_root = _M0FP37xmatrix13protocol__mbt17workspace__import25normalize__raft__messages(channel_root_msgs, dir, lookup);
        if (by_thread.size === 1 && normalized_root.len === 0) {
          const _it$2 = _M0MPB3Map5iter2GssE(by_thread);
          while (true) {
            const _bind$12 = _M0MPB5Iter24nextGssE(_it$2);
            if (_bind$12 === undefined) {
              break;
            } else {
              const _Some$2 = _bind$12;
              const _x$2 = _Some$2;
              const _only_id = _x$2._0;
              const _only_thread = _x$2._1;
              const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p$2 = "raft:thread:";
              _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _history.container_id);
              const _p$3 = ":";
              _string_builder$2.val = `${_string_builder$2.val}${_p$3}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _only_id);
              const _tmp$3 = _string_builder$2.val;
              let _tmp$4;
              const _p$4 = _history.container_title;
              const _p$5 = "messages";
              if (!(_p$4 === _p$5)) {
                _tmp$4 = _history.container_title;
              } else {
                _tmp$4 = _only_thread.title;
              }
              _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_tmp$3, parent_source_key, export_path, _tmp$4, _M0FP37xmatrix13protocol__mbt17workspace__import36render__threaded__timeline__markdown(_M0FP37xmatrix13protocol__mbt17workspace__import25normalize__raft__messages(_only_thread.msgs, dir, lookup)), "page", new _M0TPB5ArrayGsE([export_path], 1)));
              continue;
            }
          }
        } else {
          const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p$2 = "raft:target:";
          _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _history.container_id);
          const channel_key = _M0FP37xmatrix13protocol__mbt17workspace__import18claim__source__key(target_keys, _string_builder$2.val);
          _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(channel_key, parent_source_key, export_path, _history.container_title, _M0FP37xmatrix13protocol__mbt17workspace__import36render__threaded__timeline__markdown(normalized_root), by_thread.size > 0 && normalized_root.len === 0 ? "folder" : "page", new _M0TPB5ArrayGsE([export_path], 1)));
          const _it$2 = _M0MPB3Map5iter2GssE(by_thread);
          while (true) {
            const _bind$12 = _M0MPB5Iter24nextGssE(_it$2);
            if (_bind$12 === undefined) {
              break;
            } else {
              const _Some$2 = _bind$12;
              const _x$2 = _Some$2;
              const _thread_id = _x$2._0;
              const _bucket = _x$2._1;
              const _string_builder$3 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, dir_prefix);
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _history.container_title);
              const _p$3 = "/";
              _string_builder$3.val = `${_string_builder$3.val}${_p$3}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _thread_id);
              const _p$4 = ".md";
              _string_builder$3.val = `${_string_builder$3.val}${_p$4}`;
              const thread_export_path = _string_builder$3.val;
              const _string_builder$4 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p$5 = "raft:thread:";
              _string_builder$4.val = `${_string_builder$4.val}${_p$5}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$4, _history.container_id);
              const _p$6 = ":";
              _string_builder$4.val = `${_string_builder$4.val}${_p$6}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$4, _thread_id);
              _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_string_builder$4.val, channel_key, thread_export_path, _bucket.title, _M0FP37xmatrix13protocol__mbt17workspace__import36render__threaded__timeline__markdown(_M0FP37xmatrix13protocol__mbt17workspace__import25normalize__raft__messages(_bucket.msgs, _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(thread_export_path), lookup)), "page", new _M0TPB5ArrayGsE([thread_export_path], 1)));
              continue;
            }
          }
        }
      }
      continue;
    }
  }
  _M0FP37xmatrix13protocol__mbt17workspace__import34append__markdown__files__as__pages("raft", files, drafts, folder_by_lower);
  return _M0FP37xmatrix13protocol__mbt17workspace__import27finalize__workspace__import("raft", workspace_name, drafts, lookup.asset_paths, warnings);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, names) {
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < headers.len) {
      if (idx < 0 || idx >= headers.len) {
        $panic();
      }
      const h = headers.buf[idx];
      const _bind = names.len;
      const _bind$2 = names.buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind) {
          const name = _bind$2[_];
          if (h === name) {
            return idx;
          }
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, col) {
  if (col >= 0 && col < row.len) {
    if (col < 0 || col >= row.len) {
      $panic();
    }
    return _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(row.buf[col]);
  } else {
    return "";
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import27escape__notion__table__cell(value) {
  const no_crlf = _M0FP37xmatrix13protocol__mbt17workspace__import17replace__all__str(_M0FP37xmatrix13protocol__mbt17workspace__import17replace__all__str(value, "\r\n", "<br>"), "\n", "<br>");
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = no_crlf.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < no_crlf.length ? no_crlf.charCodeAt(i) : $oob();
      if (c === 92 || c === 124) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 92);
      }
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(no_crlf, i, i + 1 | 0);
      buf.val = `${buf.val}${_p}`;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(buf.val);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import16parse__csv__rows(input) {
  const text = input.length > 0 && (0 >>> 0 < input.length ? input.charCodeAt(0) : $oob()) === 65279 ? _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(input, 1) : input;
  const rows = new _M0TPB5ArrayGRPB5ArrayGsEE([], 0);
  let row = new _M0TPB5ArrayGsE([], 0);
  let cell = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cell_len = 0;
  let in_quotes = false;
  const len = text.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const ch = _p >>> 0 < text.length ? text.charCodeAt(_p) : $oob();
      if (in_quotes) {
        if (ch === 34) {
          let _tmp;
          if ((i + 1 | 0) < len) {
            const _p$2 = i + 1 | 0;
            _tmp = (_p$2 >>> 0 < text.length ? text.charCodeAt(_p$2) : $oob()) === 34;
          } else {
            _tmp = false;
          }
          if (_tmp) {
            _M0IPB13StringBuilderPB6Logger11write__char(cell, 34);
            cell_len = cell_len + 1 | 0;
            i = i + 2 | 0;
            continue;
          } else {
            in_quotes = false;
            i = i + 1 | 0;
            continue;
          }
        } else {
          const _p$2 = cell;
          const _p$3 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, i, i + 1 | 0);
          _p$2.val = `${_p$2.val}${_p$3}`;
          cell_len = cell_len + 1 | 0;
          i = i + 1 | 0;
          continue;
        }
      }
      if (ch === 34 && cell_len === 0) {
        in_quotes = true;
        i = i + 1 | 0;
      } else {
        if (ch === 44) {
          const _tmp = row;
          const _p$2 = cell;
          _M0MPC15array5Array4pushGlE(_tmp, _p$2.val);
          cell = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          cell_len = 0;
          i = i + 1 | 0;
        } else {
          if (ch === 13 || ch === 10) {
            let _tmp;
            if (ch === 13) {
              let _tmp$2;
              if ((i + 1 | 0) < len) {
                const _p$2 = i + 1 | 0;
                _tmp$2 = (_p$2 >>> 0 < text.length ? text.charCodeAt(_p$2) : $oob()) === 10;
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
            const _tmp$2 = row;
            const _p$2 = cell;
            _M0MPC15array5Array4pushGlE(_tmp$2, _p$2.val);
            cell = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            cell_len = 0;
            let has_non_empty = false;
            const _bind = row;
            const _bind$2 = _bind.len;
            const _bind$3 = _bind.buf;
            let _tmp$3 = 0;
            while (true) {
              const _ = _tmp$3;
              if (_ < _bind$2) {
                const v = _bind$3[_];
                if (v.length > 0) {
                  has_non_empty = true;
                  break;
                }
                _tmp$3 = _ + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (has_non_empty) {
              _M0MPC15array5Array4pushGlE(rows, row);
            }
            row = new _M0TPB5ArrayGsE([], 0);
          } else {
            const _p$2 = cell;
            const _p$3 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, i, i + 1 | 0);
            _p$2.val = `${_p$2.val}${_p$3}`;
            cell_len = cell_len + 1 | 0;
            i = i + 1 | 0;
          }
        }
      }
      continue;
    } else {
      break;
    }
  }
  if (cell_len > 0 || row.len > 0) {
    const _tmp = row;
    const _p = cell;
    _M0MPC15array5Array4pushGlE(_tmp, _p.val);
    let has_non_empty = false;
    const _bind = row;
    const _bind$2 = _bind.len;
    const _bind$3 = _bind.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$2) {
        const v = _bind$3[_];
        if (v.length > 0) {
          has_non_empty = true;
          break;
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (has_non_empty) {
      _M0MPC15array5Array4pushGlE(rows, row);
    }
  }
  return rows;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24csv__to__markdown__table(csv) {
  const rows = _M0FP37xmatrix13protocol__mbt17workspace__import16parse__csv__rows(csv);
  if (rows.len === 0) {
    return "_(Empty database)_";
  }
  const headers = new _M0TPB5ArrayGsE([], 0);
  if (0 >= rows.len) {
    $panic();
  }
  const raw_headers = rows.buf[0];
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < raw_headers.len) {
      if (idx < 0 || idx >= raw_headers.len) {
        $panic();
      }
      const esc = _M0FP37xmatrix13protocol__mbt17workspace__import27escape__notion__table__cell(raw_headers.buf[idx]);
      let _tmp$2;
      if (esc.length > 0) {
        _tmp$2 = esc;
      } else {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "Column ";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGiE(_string_builder, idx + 1 | 0);
        _tmp$2 = _string_builder.val;
      }
      _M0MPC15array5Array4pushGlE(headers, _tmp$2);
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const col_count = headers.len;
  const total_data_rows = rows.len - 1 | 0;
  const shown_count = total_data_rows > 500 ? 500 : total_data_rows;
  const seps = new _M0TPB5ArrayGsE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < col_count) {
      _M0MPC15array5Array4pushGlE(seps, "---");
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const lines = new _M0TPB5ArrayGsE([`| ${_M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(headers, " | ")} |`, `| ${_M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(seps, " | ")} |`], 2);
  let _tmp$3 = 0;
  while (true) {
    const r = _tmp$3;
    if (r < shown_count) {
      const _bind = r + 1 | 0;
      if (_bind < 0 || _bind >= rows.len) {
        $panic();
      }
      const raw_row = rows.buf[_bind];
      const cells = new _M0TPB5ArrayGsE([], 0);
      let _tmp$4 = 0;
      while (true) {
        const col = _tmp$4;
        if (col < col_count) {
          let raw;
          if (col < raw_row.len) {
            if (col < 0 || col >= raw_row.len) {
              $panic();
            }
            raw = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(raw_row.buf[col]);
          } else {
            raw = "";
          }
          _M0MPC15array5Array4pushGlE(cells, _M0FP37xmatrix13protocol__mbt17workspace__import27escape__notion__table__cell(raw));
          _tmp$4 = col + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPC15array5Array4pushGlE(lines, `| ${_M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(cells, " | ")} |`);
      _tmp$3 = r + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (total_data_rows > shown_count) {
    _M0MPC15array5Array4pushGlE(lines, "");
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "_Showing ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, shown_count);
    const _p$2 = " of ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, total_data_rows);
    const _p$3 = " rows._";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPC15array5Array4pushGlE(lines, _string_builder.val);
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(lines, "\n");
}
function _M0FP37xmatrix13protocol__mbt17workspace__import27parse__multica__export__mbt(files, default_workspace_name) {
  const warnings = new _M0TPB5ArrayGsE([], 0);
  const lookup = _M0FP37xmatrix13protocol__mbt17workspace__import20build__asset__lookup(files);
  const drafts = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import9DraftPageE([], 0);
  const _bind = [];
  const folder_by_lower = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const group_keys = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$2, 0, 0), undefined);
  let workspace_name = default_workspace_name;
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17workspace__import24sorted__csv__text__files(files);
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$4) {
      const csv_pair = _bind$5[_];
      _L: {
        const clean = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(csv_pair._0);
        const dir = _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(clean);
        let dir_prefix;
        if (dir.length > 0) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, dir);
          const _p = "/";
          _string_builder.val = `${_string_builder.val}${_p}`;
          dir_prefix = _string_builder.val;
        } else {
          dir_prefix = "";
        }
        const rows = _M0FP37xmatrix13protocol__mbt17workspace__import16parse__csv__rows(csv_pair._1);
        if (rows.len === 0) {
          break _L;
        }
        const headers = new _M0TPB5ArrayGsE([], 0);
        if (0 >= rows.len) {
          $panic();
        }
        const _bind$6 = rows.buf[0];
        const _bind$7 = _bind$6.len;
        const _bind$8 = _bind$6.buf;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$7) {
            const h = _bind$8[_$2];
            _M0MPC15array5Array4pushGlE(headers, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(h)));
            _tmp$2 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const id_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["id", "identifier", "key", "issue_id", "number"], 5));
        const title_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["title", "name", "subject", "summary"], 4));
        const desc_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["description", "body", "content", "details"], 4));
        const status_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["status", "state"], 2));
        const priority_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["priority"], 1));
        const project_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["project", "project_name", "team", "workspace"], 4));
        const assignee_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["assignee", "assignee_name", "owner"], 3));
        const labels_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["labels", "tags"], 2));
        const created_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["created_at", "created", "createdat"], 3));
        const raw_base = _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(clean);
        const base_title = _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(raw_base, ".csv") ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(raw_base, 0, raw_base.length - 4 | 0) : raw_base;
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "multica:csv-index:";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(clean));
        const table_key = _string_builder.val;
        const table_export = _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(clean, ".csv") ? `${_M0FP37xmatrix13protocol__mbt17workspace__import6substr(clean, 0, clean.length - 4 | 0)}.md` : clean;
        _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(table_key, _M0FP37xmatrix13protocol__mbt17workspace__import25ensure__workspace__folder("multica", folder_by_lower, drafts, dir), table_export, base_title, _M0FP37xmatrix13protocol__mbt17workspace__import24csv__to__markdown__table(csv_pair._1), "page", new _M0TPB5ArrayGsE([clean], 1)));
        if (title_col < 0) {
          break _L;
        }
        let _tmp$3 = 1;
        while (true) {
          const r = _tmp$3;
          if (r < rows.len) {
            _L$2: {
              if (r < 0 || r >= rows.len) {
                $panic();
              }
              const row = rows.buf[r];
              const raw_title = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, title_col);
              const raw_id = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, id_col);
              let issue_id;
              if (raw_id.length > 0) {
                issue_id = raw_id;
              } else {
                const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p$2 = "row-";
                _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
                _M0MPB13StringBuilder13write__objectGiE(_string_builder$2, r);
                issue_id = _string_builder$2.val;
              }
              if (raw_title.length === 0 && issue_id.length === 0) {
                break _L$2;
              }
              const project = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, project_col);
              const parent_source_key = project.length > 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import24ensure__workspace__group("multica", group_keys, drafts, project, table_key) : table_key;
              const meta_lines = new _M0TPB5ArrayGsE([], 0);
              if (raw_id.length > 0) {
                const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p$2 = "- **ID**: ";
                _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, raw_id);
                _M0MPC15array5Array4pushGlE(meta_lines, _string_builder$2.val);
              }
              const st = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, status_col);
              if (st.length > 0) {
                const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p$2 = "- **Status**: ";
                _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, st);
                _M0MPC15array5Array4pushGlE(meta_lines, _string_builder$2.val);
              }
              const pr = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, priority_col);
              if (pr.length > 0) {
                const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p$2 = "- **Priority**: ";
                _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, pr);
                _M0MPC15array5Array4pushGlE(meta_lines, _string_builder$2.val);
              }
              const asg = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, assignee_col);
              if (asg.length > 0) {
                const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p$2 = "- **Assignee**: ";
                _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, asg);
                _M0MPC15array5Array4pushGlE(meta_lines, _string_builder$2.val);
              }
              const lbl = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, labels_col);
              if (lbl.length > 0) {
                const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p$2 = "- **Labels**: ";
                _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, lbl);
                _M0MPC15array5Array4pushGlE(meta_lines, _string_builder$2.val);
              }
              const cr = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, created_col);
              if (cr.length > 0) {
                const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p$2 = "- **Created**: ";
                _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _M0FP37xmatrix13protocol__mbt17workspace__import27format__utc__timestamp__str(cr));
                _M0MPC15array5Array4pushGlE(meta_lines, _string_builder$2.val);
              }
              const desc = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, desc_col);
              const body_parts = new _M0TPB5ArrayGsE([], 0);
              const meta_joined = _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(meta_lines, "\n");
              if (meta_joined.length > 0) {
                _M0MPC15array5Array4pushGlE(body_parts, meta_joined);
              }
              if (desc.length > 0) {
                _M0MPC15array5Array4pushGlE(body_parts, desc);
              }
              const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p$2 = "multica:issue:";
              _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(clean));
              const _p$3 = ":";
              _string_builder$2.val = `${_string_builder$2.val}${_p$3}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, issue_id);
              const _p$4 = ":";
              _string_builder$2.val = `${_string_builder$2.val}${_p$4}`;
              _M0MPB13StringBuilder13write__objectGiE(_string_builder$2, r);
              const _tmp$4 = _string_builder$2.val;
              const _string_builder$3 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, dir_prefix);
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, issue_id);
              const _p$5 = ".md";
              _string_builder$3.val = `${_string_builder$3.val}${_p$5}`;
              _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_tmp$4, parent_source_key, _string_builder$3.val, raw_title.length > 0 ? raw_title : issue_id, _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(body_parts, "\n\n"), "page", new _M0TPB5ArrayGsE([], 0)));
              break _L$2;
            }
            _tmp$3 = r + 1 | 0;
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
  const _bind$6 = [];
  const projects_by_id = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$6, 0, 0), undefined);
  const parsed_multica_json = _M0FP37xmatrix13protocol__mbt17workspace__import19parsed__json__files(files);
  const _bind$7 = parsed_multica_json.len;
  const _bind$8 = parsed_multica_json.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$7) {
      const entry = _bind$8[_];
      const _bind$9 = entry.parsed_items;
      const _bind$10 = _bind$9.len;
      const _bind$11 = _bind$9.buf;
      let _tmp$3 = 0;
      while (true) {
        const _$2 = _tmp$3;
        if (_$2 < _bind$10) {
          const item = _bind$11[_$2];
          _L: {
            const _bind$12 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(item);
            let rec;
            if (_bind$12 === undefined) {
              break _L;
            } else {
              const _Some = _bind$12;
              rec = _Some;
            }
            const _bind$13 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "projects"));
            if (_bind$13 === undefined) {
            } else {
              const _Some = _bind$13;
              const _projs = _Some;
              const _bind$14 = _projs.len;
              const _bind$15 = _projs.buf;
              let _tmp$4 = 0;
              while (true) {
                const _$3 = _tmp$4;
                if (_$3 < _bind$14) {
                  const proj_raw = _bind$15[_$3];
                  const _bind$16 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(proj_raw);
                  if (_bind$16 === undefined) {
                  } else {
                    const _Some$2 = _bind$16;
                    const _proj = _Some$2;
                    const pid = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_proj, new _M0TPB5ArrayGsE(["id", "project_id", "projectId", "slug"], 4));
                    const pname = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_proj, new _M0TPB5ArrayGsE(["name", "title"], 2));
                    if (pid.length > 0 && (pname.length > 0 && !_M0MPB3Map8containsGssE(projects_by_id, pid))) {
                      _M0MPB3Map3setGssE(projects_by_id, pid, pname);
                    }
                  }
                  _tmp$4 = _$3 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            }
            break _L;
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
  const _bind$9 = parsed_multica_json.len;
  const _bind$10 = parsed_multica_json.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$9) {
      const entry = _bind$10[_];
      const clean = entry.clean;
      const dir = entry.dir;
      let dir_prefix;
      if (dir.length > 0) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, dir);
        const _p = "/";
        _string_builder.val = `${_string_builder.val}${_p}`;
        dir_prefix = _string_builder.val;
      } else {
        dir_prefix = "";
      }
      const items = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
      const _bind$11 = entry.parsed_items;
      const _bind$12 = _bind$11.len;
      const _bind$13 = _bind$11.buf;
      let _tmp$4 = 0;
      while (true) {
        const _$2 = _tmp$4;
        if (_$2 < _bind$12) {
          const item = _bind$13[_$2];
          _L: {
            const _bind$14 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(item);
            let rec;
            if (_bind$14 === undefined) {
              break _L;
            } else {
              const _Some = _bind$14;
              rec = _Some;
            }
            let ws = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "workspace")), new _M0TPB5ArrayGsE(["name"], 1));
            if (ws.length === 0) {
              ws = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["workspaceName"], 1));
            }
            if (ws.length > 0) {
              workspace_name = ws;
            }
            const _bind$15 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "projects"));
            let handled_container = !(_bind$15 === undefined);
            const _bind$16 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "issues"));
            if (_bind$16 === undefined) {
            } else {
              const _Some = _bind$16;
              const _arr = _Some;
              handled_container = true;
              const _bind$17 = _arr.len;
              const _bind$18 = _arr.buf;
              let _tmp$5 = 0;
              while (true) {
                const _$3 = _tmp$5;
                if (_$3 < _bind$17) {
                  const row = _bind$18[_$3];
                  const _bind$19 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(row);
                  if (_bind$19 === undefined) {
                  } else {
                    const _Some$2 = _bind$19;
                    const _r = _Some$2;
                    _M0MPC15array5Array4pushGlE(items, _r);
                  }
                  _tmp$5 = _$3 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            }
            const _bind$17 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "items"));
            if (_bind$17 === undefined) {
            } else {
              const _Some = _bind$17;
              const _arr = _Some;
              handled_container = true;
              const _bind$18 = _arr.len;
              const _bind$19 = _arr.buf;
              let _tmp$5 = 0;
              while (true) {
                const _$3 = _tmp$5;
                if (_$3 < _bind$18) {
                  const row = _bind$19[_$3];
                  const _bind$20 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(row);
                  if (_bind$20 === undefined) {
                  } else {
                    const _Some$2 = _bind$20;
                    const _r = _Some$2;
                    _M0MPC15array5Array4pushGlE(items, _r);
                  }
                  _tmp$5 = _$3 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            }
            const _bind$18 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "agents"));
            if (_bind$18 === undefined) {
            } else {
              const _Some = _bind$18;
              const _arr = _Some;
              handled_container = true;
              const agent_lines = new _M0TPB5ArrayGsE([], 0);
              const _bind$19 = _arr.len;
              const _bind$20 = _arr.buf;
              let _tmp$5 = 0;
              while (true) {
                const _$3 = _tmp$5;
                if (_$3 < _bind$19) {
                  const a_raw = _bind$20[_$3];
                  const _bind$21 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(a_raw);
                  if (_bind$21 === undefined) {
                  } else {
                    const _Some$2 = _bind$21;
                    const _a = _Some$2;
                    const raw_aname = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_a, new _M0TPB5ArrayGsE(["name", "id"], 2));
                    const aname = raw_aname.length > 0 ? raw_aname : "Agent";
                    const raw_arole = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_a, new _M0TPB5ArrayGsE(["role", "model", "status"], 3));
                    const arole = raw_arole.length > 0 ? raw_arole : "agent";
                    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                    const _p = "- **";
                    _string_builder.val = `${_string_builder.val}${_p}`;
                    _M0MPB13StringBuilder13write__objectGsE(_string_builder, aname);
                    const _p$2 = "** (";
                    _string_builder.val = `${_string_builder.val}${_p$2}`;
                    _M0MPB13StringBuilder13write__objectGsE(_string_builder, arole);
                    const _p$3 = ")";
                    _string_builder.val = `${_string_builder.val}${_p$3}`;
                    _M0MPC15array5Array4pushGlE(agent_lines, _string_builder.val);
                  }
                  _tmp$5 = _$3 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              if (agent_lines.len > 0) {
                const agent_exp = _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(clean, ".json") ? `${_M0FP37xmatrix13protocol__mbt17workspace__import6substr(clean, 0, clean.length - 5 | 0)}.md` : clean;
                const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p = "multica:agents:";
                _string_builder.val = `${_string_builder.val}${_p}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(clean));
                _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_string_builder.val, _M0FP37xmatrix13protocol__mbt17workspace__import25ensure__workspace__folder("multica", folder_by_lower, drafts, dir), agent_exp, "Agents", _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(agent_lines, "\n"), "page", new _M0TPB5ArrayGsE([], 0)));
              }
            }
            if (!handled_container) {
              _M0MPC15array5Array4pushGlE(items, rec);
            }
            break _L;
          }
          _tmp$4 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let _tmp$5 = 0;
      while (true) {
        const i = _tmp$5;
        if (i < items.len) {
          if (i < 0 || i >= items.len) {
            $panic();
          }
          const rec = items.buf[i];
          const raw_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["id", "identifier", "key"], 3));
          let id;
          if (raw_id.length > 0) {
            id = raw_id;
          } else {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, clean);
            const _p = "-";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGiE(_string_builder, i + 1 | 0);
            id = _string_builder.val;
          }
          const raw_title = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["title", "name", "subject"], 3));
          const title = raw_title.length > 0 ? raw_title : id;
          const project_val = _M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "project");
          const project_rec = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(project_val);
          let project_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(project_rec, new _M0TPB5ArrayGsE(["id", "project_id", "projectId"], 3));
          if (project_id.length === 0) {
            project_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["project_id", "projectId"], 2));
          }
          let raw_project_field;
          if (project_val.$tag === 4) {
            const _String = project_val;
            const _s = _String._0;
            raw_project_field = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_s);
          } else {
            raw_project_field = "";
          }
          let project = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(project_rec, new _M0TPB5ArrayGsE(["name", "title"], 2));
          if (project.length === 0) {
            project = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["projectName", "project_name"], 2));
          }
          if (project.length === 0 && project_id.length > 0) {
            const _bind$14 = _M0MPB3Map3getGssE(projects_by_id, project_id);
            let _tmp$6;
            if (_bind$14 === undefined) {
              _tmp$6 = "";
            } else {
              const _Some = _bind$14;
              _tmp$6 = _Some;
            }
            project = _tmp$6;
          }
          if (project.length === 0 && raw_project_field.length > 0) {
            const _bind$14 = _M0MPB3Map3getGssE(projects_by_id, raw_project_field);
            let _tmp$6;
            if (_bind$14 === undefined) {
              _tmp$6 = raw_project_field;
            } else {
              const _Some = _bind$14;
              _tmp$6 = _Some;
            }
            project = _tmp$6;
          }
          if (project.length === 0) {
            project = project_id;
          }
          const dir_parent = _M0FP37xmatrix13protocol__mbt17workspace__import25ensure__workspace__folder("multica", folder_by_lower, drafts, dir);
          const parent_source_key = _M0FP37xmatrix13protocol__mbt17workspace__import24ensure__workspace__group("multica", group_keys, drafts, project, dir_parent);
          const meta = new _M0TPB5ArrayGsE([], 0);
          const status = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["status", "state"], 2));
          const priority = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["priority"], 1));
          let assignee = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "assignee")), new _M0TPB5ArrayGsE(["name"], 1));
          if (assignee.length === 0) {
            assignee = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["assignee"], 1));
          }
          if (status.length > 0) {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "- **Status**: ";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, status);
            _M0MPC15array5Array4pushGlE(meta, _string_builder.val);
          }
          if (priority.length > 0) {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "- **Priority**: ";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, priority);
            _M0MPC15array5Array4pushGlE(meta, _string_builder.val);
          }
          if (assignee.length > 0) {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "- **Assignee**: ";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, assignee);
            _M0MPC15array5Array4pushGlE(meta, _string_builder.val);
          }
          const desc = _M0FP37xmatrix13protocol__mbt17workspace__import22extract__text__content(_M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(rec, new _M0TPB5ArrayGsE(["description", "body", "content", "markdown"], 4)));
          const attachments = _M0FP37xmatrix13protocol__mbt17workspace__import28format__attachment__markdown(_M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(rec, new _M0TPB5ArrayGsE(["attachments", "files"], 2)), dir, lookup);
          const _bind$14 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "comments"));
          let comments_raw;
          if (_bind$14 === undefined) {
            const _bind$15 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "messages"));
            if (_bind$15 === undefined) {
              comments_raw = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
            } else {
              const _Some = _bind$15;
              comments_raw = _Some;
            }
          } else {
            const _Some = _bind$14;
            comments_raw = _Some;
          }
          const comments_md = comments_raw.len > 0 ? `## Comments\n\n${_M0FP37xmatrix13protocol__mbt17workspace__import36render__threaded__timeline__markdown(_M0FP37xmatrix13protocol__mbt17workspace__import25normalize__raft__messages(comments_raw, dir, lookup))}` : "";
          const body_parts = new _M0TPB5ArrayGsE([], 0);
          const meta_s = _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(meta, "\n");
          const att_s = _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(attachments, "\n");
          if (meta_s.length > 0) {
            _M0MPC15array5Array4pushGlE(body_parts, meta_s);
          }
          if (desc.length > 0) {
            _M0MPC15array5Array4pushGlE(body_parts, desc);
          }
          if (att_s.length > 0) {
            _M0MPC15array5Array4pushGlE(body_parts, att_s);
          }
          if (comments_md.length > 0) {
            _M0MPC15array5Array4pushGlE(body_parts, comments_md);
          }
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "multica:json:";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, id);
          const _p$2 = ":";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, i);
          const _tmp$6 = _string_builder.val;
          const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, dir_prefix);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, id);
          const _p$3 = ".md";
          _string_builder$2.val = `${_string_builder$2.val}${_p$3}`;
          _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_tmp$6, parent_source_key, _string_builder$2.val, title, _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(body_parts, "\n\n"), "page", new _M0TPB5ArrayGsE([], 0)));
          _tmp$5 = i + 1 | 0;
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
  _M0FP37xmatrix13protocol__mbt17workspace__import34append__markdown__files__as__pages("multica", files, drafts, folder_by_lower);
  return _M0FP37xmatrix13protocol__mbt17workspace__import27finalize__workspace__import("multica", workspace_name, drafts, lookup.asset_paths, warnings);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import19is__sqlite__db__ext(path) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".sqlite") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".sqlite3") || _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".db"));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import35get__first__nonempty__sqlite__table(tables, candidates) {
  const _bind = candidates.len;
  const _bind$2 = candidates.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const name = _bind$2[_];
      const _bind$3 = _M0MPB3Map3getGsRPB5ArrayGRPB3MapGsRPC14json4JsonEEE(tables, name);
      if (_bind$3 === undefined) {
      } else {
        const _Some = _bind$3;
        const _hit = _Some;
        if (_hit.len > 0) {
          return _hit;
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import21parse__row__json__col(row, col_name) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(row, col_name);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        const _bind$2 = _M0FP37xmatrix13protocol__mbt17workspace__import17safe__json__parse(_s);
        if (_bind$2 === undefined) {
          return undefined;
        } else {
          const _Some$2 = _bind$2;
          const _j = _Some$2;
          return _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_j);
        }
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import32extract__order__index__from__row(row, fallback_idx) {
  let _bind_buf = ["sequence", "turn_index", "_rowid"];
  let _bind_len = 3;
  const _bind = _bind_len;
  const _bind$2 = _bind_buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const key = _bind$2[_];
      const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(row, key);
      if (_bind$3 === undefined) {
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        switch (_x.$tag) {
          case 3: {
            const _Number = _x;
            const _n = _Number._0;
            if (!(_n !== _n) && !(_n > _M0FPB18double__max__value || _n < _M0FPB18double__min__value)) {
              return { _0: _M0MPC16double6Double7to__int(_n), _1: fallback_idx };
            }
            break;
          }
          case 4: {
            const _String = _x;
            const _s = _String._0;
            let parsed;
            let _try_err;
            _L: {
              _L$2: {
                const _bind$4 = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_s);
                const _bind$5 = _M0FPC28internal7strconv13parse__double(new _M0TPC16string10StringView(_bind$4, 0, _bind$4.length));
                let _tmp$2;
                if (_bind$5.$tag === 1) {
                  const _ok = _bind$5;
                  _tmp$2 = _ok._0;
                } else {
                  const _err = _bind$5;
                  _try_err = _err._0;
                  break _L$2;
                }
                parsed = new _M0DTPB6ResultGduE2Ok(_tmp$2);
                break _L;
              }
              parsed = new _M0DTPB6ResultGduE3Err(undefined);
            }
            if (parsed.$tag === 1) {
              const _Ok = parsed;
              const _n$2 = _Ok._0;
              if (!(_n$2 !== _n$2) && !(_n$2 > _M0FPB18double__max__value || _n$2 < _M0FPB18double__min__value)) {
                return { _0: _M0MPC16double6Double7to__int(_n$2), _1: fallback_idx };
              }
            }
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
  return { _0: fallback_idx, _1: fallback_idx + 1 | 0 };
}
function _M0FP37xmatrix13protocol__mbt17workspace__import17upper__code__unit(c) {
  return c >= 97 && c <= 122 || (c >= 224 && c <= 246 || c >= 248 && c <= 254) ? c - 32 | 0 : c;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import17capitalize__first(s) {
  if (s.length === 0) {
    return "";
  }
  const c0 = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  const u0 = _M0FP37xmatrix13protocol__mbt17workspace__import17upper__code__unit(c0);
  if (u0 === c0) {
    return s;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0FP37xmatrix13protocol__mbt17workspace__import19append__utf16__unit(buf, u0);
  if (s.length > 1) {
    const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(s, 1);
    buf.val = `${buf.val}${_p}`;
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__storeN16ingest__projectsS5704(projects_by_id, rows) {
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const row = _bind$2[_];
      const payload = _M0FP37xmatrix13protocol__mbt17workspace__import21parse__row__json__col(row, "payload_json");
      let id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(row, new _M0TPB5ArrayGsE(["project_id", "id"], 2));
      if (id.length === 0) {
        id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(payload, new _M0TPB5ArrayGsE(["projectId", "project_id", "id"], 3));
      }
      let name = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(row, new _M0TPB5ArrayGsE(["title", "name", "workspace_name"], 3));
      if (name.length === 0) {
        name = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(payload, new _M0TPB5ArrayGsE(["title", "name", "workspaceName"], 3));
      }
      if (name.length === 0) {
        let root_p = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(row, new _M0TPB5ArrayGsE(["workspace_root", "cwd", "path"], 3));
        if (root_p.length === 0) {
          root_p = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(payload, new _M0TPB5ArrayGsE(["workspaceRoot", "cwd", "path"], 3));
        }
        name = _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(root_p);
      }
      if (id.length > 0 && (name.length > 0 && !_M0MPB3Map8containsGssE(projects_by_id, id))) {
        _M0MPB3Map3setGssE(projects_by_id, id, name);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__storeN15ingest__threadsS5705(_env, rows, skip_existing) {
  const projects_by_id = _env._1;
  const threads_by_id = _env._0;
  const _bind = [];
  const added = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = rows.len;
  const _bind$3 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const row = _bind$3[_];
      _L: {
        const payload = _M0FP37xmatrix13protocol__mbt17workspace__import21parse__row__json__col(row, "payload_json");
        let id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(row, new _M0TPB5ArrayGsE(["thread_id", "id"], 2));
        if (id.length === 0) {
          id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(payload, new _M0TPB5ArrayGsE(["threadId", "thread_id", "id"], 3));
        }
        if (id.length === 0) {
          break _L;
        }
        if (skip_existing && _M0MPB3Map8containsGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(threads_by_id, id)) {
          break _L;
        }
        let title = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(row, new _M0TPB5ArrayGsE(["title", "name"], 2));
        if (title.length === 0) {
          title = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(payload, new _M0TPB5ArrayGsE(["title", "name"], 2));
        }
        if (title.length === 0) {
          title = "Untitled Thread";
        }
        let proj_id_s = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(row, new _M0TPB5ArrayGsE(["project_id"], 1));
        if (proj_id_s.length === 0) {
          proj_id_s = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(payload, new _M0TPB5ArrayGsE(["projectId", "project_id"], 2));
        }
        const project_id = proj_id_s.length > 0 ? proj_id_s : undefined;
        let proj_name_s;
        if (proj_id_s.length > 0) {
          const _bind$4 = _M0MPB3Map3getGssE(projects_by_id, proj_id_s);
          if (_bind$4 === undefined) {
            proj_name_s = "";
          } else {
            const _Some = _bind$4;
            proj_name_s = _Some;
          }
        } else {
          proj_name_s = "";
        }
        if (proj_name_s.length === 0) {
          proj_name_s = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(row, new _M0TPB5ArrayGsE(["project_title", "project_name"], 2));
        }
        if (proj_name_s.length === 0) {
          proj_name_s = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(payload, new _M0TPB5ArrayGsE(["projectTitle", "projectName"], 2));
        }
        const project_name = proj_name_s.length > 0 ? proj_name_s : undefined;
        if (!_M0MPB3Map8containsGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(threads_by_id, id)) {
          const _tmp$2 = id;
          const _tmp$3 = id;
          const _tmp$4 = title;
          const _tmp$5 = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE([], 0);
          const _bind$4 = [];
          _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(threads_by_id, _tmp$2, new _M0TP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucket(_tmp$3, _tmp$4, project_id, project_name, _tmp$5, _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$4, 0, 0), undefined)));
          _M0MPB3Map3setGsbE(added, id, true);
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return added;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__storeN16ingest__messagesS5706(_env, rows, allowed_thread_ids) {
  const lookup = _env._1;
  const threads_by_id = _env._0;
  let idx = 0;
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const row = _bind$2[_];
      _L: {
        const _bind$3 = _M0FP37xmatrix13protocol__mbt17workspace__import21parse__row__json__col(row, "payload_json");
        let payload;
        if (_bind$3 === undefined) {
          payload = _M0FP37xmatrix13protocol__mbt17workspace__import21parse__row__json__col(row, "data_json");
        } else {
          const _Some = _bind$3;
          const _p = _Some;
          payload = _p;
        }
        let thread_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(row, new _M0TPB5ArrayGsE(["thread_id"], 1));
        if (thread_id.length === 0) {
          thread_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(payload, new _M0TPB5ArrayGsE(["threadId", "thread_id"], 2));
        }
        if (thread_id.length === 0) {
          thread_id = "default";
        }
        if (allowed_thread_ids === undefined) {
        } else {
          const _Some = allowed_thread_ids;
          const _allowed = _Some;
          if (!_M0MPB3Map8containsGsbE(_allowed, thread_id)) {
            break _L;
          }
        }
        const _bind$4 = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(threads_by_id, thread_id);
        let bucket;
        if (_bind$4 === undefined) {
          const raw_tt = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(payload, new _M0TPB5ArrayGsE(["threadTitle"], 1));
          const _tmp$2 = thread_id;
          let _tmp$3;
          if (raw_tt.length > 0) {
            _tmp$3 = raw_tt;
          } else {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "Thread ";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, thread_id);
            _tmp$3 = _string_builder.val;
          }
          const _tmp$4 = _tmp$3;
          const _tmp$5 = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE([], 0);
          const _bind$5 = [];
          const b = new _M0TP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucket(_tmp$2, _tmp$4, undefined, undefined, _tmp$5, _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$5, 0, 0), undefined));
          _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(threads_by_id, thread_id, b);
          bucket = b;
        } else {
          const _Some = _bind$4;
          bucket = _Some;
        }
        let raw_kind = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(row, new _M0TPB5ArrayGsE(["kind", "type", "item_type"], 3));
        if (raw_kind.length === 0) {
          raw_kind = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(payload, new _M0TPB5ArrayGsE(["kind", "type"], 2));
        }
        const kind = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(raw_kind);
        const has_role = _M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(row, "role")) || _M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(payload, "role"));
        if (kind.length > 0 && (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(kind, "message") && (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(kind, "user") && (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(kind, "assistant") && (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(kind, "prompt") && (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(kind, "response") && !has_role)))))) {
          break _L;
        }
        let role_raw = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(row, new _M0TPB5ArrayGsE(["role", "sender", "author"], 3));
        if (role_raw.length === 0) {
          role_raw = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(payload, new _M0TPB5ArrayGsE(["role", "sender", "author"], 3));
        }
        if (role_raw.length === 0) {
          role_raw = _M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(kind, "user") || _M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(kind, "prompt") ? "user" : _M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(kind, "assistant") || _M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(kind, "response") ? "assistant" : "message";
        }
        let text = _M0FP37xmatrix13protocol__mbt17workspace__import22extract__text__content(_M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(row, new _M0TPB5ArrayGsE(["text", "content", "body"], 3)));
        if (text.length === 0) {
          text = _M0FP37xmatrix13protocol__mbt17workspace__import22extract__text__content(_M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(payload, new _M0TPB5ArrayGsE(["text", "content", "message", "body", "parts"], 5)));
        }
        const _bind$5 = _M0FP37xmatrix13protocol__mbt17workspace__import9json__get(payload, "attachments");
        let att_json;
        if (_bind$5.$tag === 0) {
          _L$2: {
            _L$3: {
              const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(row, "attachments_json");
              if (_bind$6 === undefined) {
                break _L$3;
              } else {
                const _Some = _bind$6;
                const _x = _Some;
                if (_x.$tag === 4) {
                  const _String = _x;
                  const _s = _String._0;
                  const _bind$7 = _M0FP37xmatrix13protocol__mbt17workspace__import17safe__json__parse(_s);
                  if (_bind$7 === undefined) {
                    att_json = _M0FPC14json4null;
                  } else {
                    const _Some$2 = _bind$7;
                    att_json = _Some$2;
                  }
                } else {
                  break _L$3;
                }
              }
              break _L$2;
            }
            att_json = _M0FPC14json4null;
          }
        } else {
          att_json = _bind$5;
        }
        const attachments = _M0FP37xmatrix13protocol__mbt17workspace__import28format__attachment__markdown(att_json, "", lookup);
        if (text.length === 0 && attachments.len === 0) {
          break _L;
        }
        let msg_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(row, new _M0TPB5ArrayGsE(["message_id", "item_id", "id"], 3));
        if (msg_id.length === 0) {
          msg_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(payload, new _M0TPB5ArrayGsE(["messageId", "itemId", "id"], 3));
        }
        if (msg_id.length === 0) {
          const rowid_s = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(row, new _M0TPB5ArrayGsE(["_rowid"], 1));
          let _tmp$2;
          if (rowid_s.length > 0) {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "row-";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, rowid_s);
            _tmp$2 = _string_builder.val;
          } else {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "row-";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGiE(_string_builder, idx);
            _tmp$2 = _string_builder.val;
          }
          msg_id = _tmp$2;
        }
        if (_M0MPB3Map8containsGsbE(bucket.seen_message_ids, msg_id)) {
          break _L;
        }
        _M0MPB3Map3setGsbE(bucket.seen_message_ids, msg_id, true);
        const row_ts = _M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(row, new _M0TPB5ArrayGsE(["created_at", "occurred_at", "timestamp"], 3));
        let ts_raw;
        if (row_ts.$tag === 0) {
          ts_raw = _M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(payload, new _M0TPB5ArrayGsE(["createdAt", "created_at", "occurredAt", "timestamp"], 4));
        } else {
          ts_raw = row_ts;
        }
        let parent_s = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(row, new _M0TPB5ArrayGsE(["parent_id", "reply_to"], 2));
        if (parent_s.length === 0) {
          parent_s = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(payload, new _M0TPB5ArrayGsE(["parentId", "replyTo"], 2));
        }
        const parent_id = parent_s.length > 0 ? parent_s : undefined;
        const _bind$6 = _M0FP37xmatrix13protocol__mbt17workspace__import32extract__order__index__from__row(row, idx);
        const _order_idx = _bind$6._0;
        const _next_idx = _bind$6._1;
        idx = _next_idx;
        _M0MPC15array5Array4pushGlE(bucket.messages, new _M0TP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessage(msg_id, _M0FP37xmatrix13protocol__mbt17workspace__import17capitalize__first(role_raw), text, _M0FP37xmatrix13protocol__mbt17workspace__import26parse__timestamp__ms__json(ts_raw), _M0FP37xmatrix13protocol__mbt17workspace__import28format__utc__timestamp__json(ts_raw), parent_id, attachments, _order_idx));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__store(tables, projects_by_id, threads_by_id, lookup) {
  const v2_project_rows = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const v2_thread_rows = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const v2_message_rows = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _it = _M0MPB3Map5iter2GssE(tables);
  while (true) {
    const _bind = _M0MPB5Iter24nextGssE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _name = _x._0;
      const _rows = _x._1;
      if (_M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(_name, "orchestration_v2_projection_")) {
        if (_M0FP37xmatrix13protocol__mbt17workspace__import15ends__with__str(_name, "_projects")) {
          const _bind$2 = _rows.len;
          const _bind$3 = _rows.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind$2) {
              const r = _bind$3[_];
              _M0MPC15array5Array4pushGlE(v2_project_rows, r);
              _tmp = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        if (_M0FP37xmatrix13protocol__mbt17workspace__import15ends__with__str(_name, "_threads") || _name === "orchestration_v2_projection_threads") {
          const _bind$2 = _rows.len;
          const _bind$3 = _rows.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind$2) {
              const r = _bind$3[_];
              _M0MPC15array5Array4pushGlE(v2_thread_rows, r);
              _tmp = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        if (_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(_name, "message") || _M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(_name, "turn_item")) {
          const _bind$2 = _rows.len;
          const _bind$3 = _rows.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind$2) {
              const r = _bind$3[_];
              _M0MPC15array5Array4pushGlE(v2_message_rows, r);
              _tmp = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
      }
      continue;
    }
  }
  const v1_project_rows = _M0FP37xmatrix13protocol__mbt17workspace__import35get__first__nonempty__sqlite__table(tables, new _M0TPB5ArrayGsE(["projection_projects", "projects"], 2));
  const v1_thread_rows = _M0FP37xmatrix13protocol__mbt17workspace__import35get__first__nonempty__sqlite__table(tables, new _M0TPB5ArrayGsE(["projection_threads", "threads"], 2));
  const v1_message_rows = _M0FP37xmatrix13protocol__mbt17workspace__import35get__first__nonempty__sqlite__table(tables, new _M0TPB5ArrayGsE(["projection_thread_messages", "thread_messages", "messages"], 3));
  const _env = { _0: threads_by_id, _1: projects_by_id };
  const _env$2 = { _0: threads_by_id, _1: lookup };
  const prev_count = threads_by_id.size;
  const has_v2 = v2_thread_rows.len > 0 || v2_message_rows.len > 0;
  _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__storeN16ingest__projectsS5704(projects_by_id, v2_project_rows);
  _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__storeN16ingest__projectsS5704(projects_by_id, v1_project_rows);
  if (has_v2) {
    const added_v2_threads = _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__storeN15ingest__threadsS5705(_env, v2_thread_rows, true);
    const v2_allowed = prev_count > 0 ? added_v2_threads : undefined;
    _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__storeN16ingest__messagesS5706(_env$2, v2_message_rows, v2_allowed);
    const extra_v1_threads = _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__storeN15ingest__threadsS5705(_env, v1_thread_rows, true);
    if (extra_v1_threads.size > 0) {
      _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__storeN16ingest__messagesS5706(_env$2, v1_message_rows, extra_v1_threads);
      return;
    } else {
      if (v2_message_rows.len === 0 && (v1_message_rows.len > 0 && added_v2_threads.size > 0)) {
        _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__storeN16ingest__messagesS5706(_env$2, v1_message_rows, added_v2_threads);
        return;
      } else {
        return;
      }
    }
  } else {
    const added_v1_threads = _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__storeN15ingest__threadsS5705(_env, v1_thread_rows, true);
    if (prev_count === 0) {
      _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__storeN16ingest__messagesS5706(_env$2, v1_message_rows, undefined);
      return;
    } else {
      if (added_v1_threads.size > 0) {
        _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__storeN16ingest__messagesS5706(_env$2, v1_message_rows, added_v1_threads);
        return;
      } else {
        return;
      }
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import37append__t3__json__message__to__bucket(bucket, m, fallback_id, order_index, lookup) {
  const raw_role = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(m, new _M0TPB5ArrayGsE(["role", "author", "sender"], 3));
  const role = raw_role.length > 0 ? raw_role : "message";
  const text = _M0FP37xmatrix13protocol__mbt17workspace__import22extract__text__content(_M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(m, new _M0TPB5ArrayGsE(["text", "content", "body", "parts"], 4)));
  const attachments = _M0FP37xmatrix13protocol__mbt17workspace__import28format__attachment__markdown(_M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(m, new _M0TPB5ArrayGsE(["attachments", "files"], 2)), "", lookup);
  if (text.length === 0 && attachments.len === 0) {
    return undefined;
  }
  const raw_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(m, new _M0TPB5ArrayGsE(["id", "message_id", "messageId"], 3));
  const msg_id = raw_id.length > 0 ? raw_id : fallback_id;
  if (_M0MPB3Map8containsGsbE(bucket.seen_message_ids, msg_id)) {
    return undefined;
  }
  _M0MPB3Map3setGsbE(bucket.seen_message_ids, msg_id, true);
  const ts_raw = _M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(m, new _M0TPB5ArrayGsE(["created_at", "createdAt", "timestamp"], 3));
  const parent_s = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(m, new _M0TPB5ArrayGsE(["parent_id", "parentId", "reply_to", "replyTo"], 4));
  const parent_id = parent_s.length > 0 ? parent_s : undefined;
  _M0MPC15array5Array4pushGlE(bucket.messages, new _M0TP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessage(msg_id, _M0FP37xmatrix13protocol__mbt17workspace__import17capitalize__first(role), text, _M0FP37xmatrix13protocol__mbt17workspace__import26parse__timestamp__ms__json(ts_raw), _M0FP37xmatrix13protocol__mbt17workspace__import28format__utc__timestamp__json(ts_raw), parent_id, attachments, order_index));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, idx) {
  return idx >= 0 && idx < bytes.length ? (idx >>> 0 < bytes.length ? bytes[idx] : $oob()) : 0;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import18has__sqlite__magic(bytes) {
  if (bytes.length < 100) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 16) {
      if ((i >>> 0 < bytes.length ? bytes[i] : $oob()) !== (i >>> 0 < _M0FP37xmatrix13protocol__mbt17workspace__import18has__sqlite__magicN5magicS5850.length ? _M0FP37xmatrix13protocol__mbt17workspace__import18has__sqlite__magicN5magicS5850[i] : $oob())) {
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
function _M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(c) {
  return c >= 65 && c <= 90 || (c >= 97 && c <= 122 || (c >= 48 && c <= 57 || c === 95));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import27extract__sql__column__ident(trimmed) {
  if (trimmed.length === 0) {
    return "";
  }
  const c0 = 0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob();
  if (c0 === 34 || (c0 === 96 || c0 === 91)) {
    const close = c0 === 91 ? 93 : c0;
    const end = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(trimmed, close, 1);
    if (end > 1) {
      return _M0FP37xmatrix13protocol__mbt17workspace__import6substr(trimmed, 1, end);
    }
    return "";
  }
  if (c0 >= 65 && c0 <= 90 || (c0 >= 97 && c0 <= 122 || c0 === 95)) {
    let end = 1;
    while (true) {
      let _tmp;
      if (end < trimmed.length) {
        const _p = end;
        _tmp = _M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob());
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
    return _M0FP37xmatrix13protocol__mbt17workspace__import6substr(trimmed, 0, end);
  }
  return "";
}
function _M0FP37xmatrix13protocol__mbt17workspace__import30is__sql__table__constraint__kw(trimmed) {
  let _bind_buf = ["primary", "foreign", "unique", "check", "constraint"];
  let _bind_len = 5;
  const _bind = _bind_len;
  const _bind$2 = _bind_buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const kw = _bind$2[_];
      const klen = kw.length;
      if (_M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(trimmed, kw, 0) && (trimmed.length === klen || !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(klen >>> 0 < trimmed.length ? trimmed.charCodeAt(klen) : $oob()))) {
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
function _M0FP37xmatrix13protocol__mbt17workspace__import26strip__sql__line__comments(s) {
  const first = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(s, "--", 0);
  if (first < 0) {
    return s;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let hit = first;
  const len = s.length;
  while (true) {
    if (hit >= 0) {
      if (hit > cursor) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, cursor, hit);
        buf.val = `${buf.val}${_p}`;
      }
      const nl = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(s, 10, hit + 2 | 0);
      if (nl < 0) {
        cursor = len;
        break;
      }
      cursor = nl;
      hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(s, "--", cursor);
      continue;
    } else {
      break;
    }
  }
  if (cursor < len) {
    const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(s, cursor);
    buf.val = `${buf.val}${_p}`;
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import29parse__create__table__columns(sql) {
  const open_idx = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(sql, 40, 0);
  const close_idx = _M0FP37xmatrix13protocol__mbt17workspace__import21last__index__of__char(sql, 41);
  if (open_idx < 0 || close_idx <= open_idx) {
    return new _M0TPB5ArrayGsE([], 0);
  }
  const inner = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(sql, open_idx + 1 | 0, close_idx);
  const defs = new _M0TPB5ArrayGsE([], 0);
  let depth = 0;
  let quote = 0;
  let start = 0;
  const len = inner.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      _L: {
        const ch = i >>> 0 < inner.length ? inner.charCodeAt(i) : $oob();
        if (quote !== 0) {
          if (ch === quote) {
            quote = 0;
          }
          break _L;
        }
        if (ch === 39 || (ch === 34 || ch === 96)) {
          quote = ch;
        } else {
          if (ch === 40) {
            depth = depth + 1 | 0;
          } else {
            if (ch === 41) {
              if (depth > 0) {
                depth = depth - 1 | 0;
              }
            } else {
              if (ch === 44 && depth === 0) {
                _M0MPC15array5Array4pushGlE(defs, _M0FP37xmatrix13protocol__mbt17workspace__import6substr(inner, start, i));
                start = i + 1 | 0;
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
  _M0MPC15array5Array4pushGlE(defs, _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(inner, start));
  const cols = new _M0TPB5ArrayGsE([], 0);
  const _bind = defs.len;
  const _bind$2 = defs.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind) {
      const raw_def = _bind$2[_];
      _L: {
        const trimmed = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import26strip__sql__line__comments(raw_def));
        if (trimmed.length === 0 || _M0FP37xmatrix13protocol__mbt17workspace__import30is__sql__table__constraint__kw(trimmed)) {
          break _L;
        }
        const col = _M0FP37xmatrix13protocol__mbt17workspace__import27extract__sql__column__ident(trimmed);
        if (col.length > 0) {
          _M0MPC15array5Array4pushGlE(cols, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(col));
        }
        break _L;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return cols;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import13read__u16__be(bytes, offset) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset) << 8 | _M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset + 1 | 0);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import18read__u32__be__i64(bytes, offset) {
  const b0 = BigInt.asUintN(64, BigInt(_M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset)));
  const b1 = BigInt.asUintN(64, BigInt(_M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset + 1 | 0)));
  const b2 = BigInt.asUintN(64, BigInt(_M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset + 2 | 0)));
  const b3 = BigInt.asUintN(64, BigInt(_M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset + 3 | 0)));
  return BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, b0 << BigInt(24 & 63)) | BigInt.asUintN(64, b1 << BigInt(16 & 63))) | BigInt.asUintN(64, b2 << BigInt(8 & 63))) | b3);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import21sqlite__val__to__json(v) {
  _L: {
    switch (v.$tag) {
      case 0: {
        break _L;
      }
      case 4: {
        break _L;
      }
      case 1: {
        const _Int = v;
        const _i = _Int._0;
        const _p = $f64_convert_i64(BigInt.asIntN(64, _i));
        const _p$2 = undefined;
        return new _M0DTPC14json4Json6Number(_p, _p$2);
      }
      case 2: {
        const _Float = v;
        const _f = _Float._0;
        if (_f !== _f || (_f > _M0FPB18double__max__value || _f < _M0FPB18double__min__value)) {
          return _M0FPC14json4null;
        } else {
          const _p$3 = undefined;
          return new _M0DTPC14json4Json6Number(_f, _p$3);
        }
      }
      default: {
        const _Text = v;
        const _s = _Text._0;
        return new _M0DTPC14json4Json6String(_s);
      }
    }
  }
  return _M0FPC14json4null;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import20decode__sqlite__text(bytes, start, len, encoding) {
  const total = bytes.length;
  const s = start < 0 ? 0 : start > total ? total : start;
  const end = (s + len | 0) > total ? total : len < 0 ? s : s + len | 0;
  const _bind = bytes.length;
  const _bind$2 = s < 0 ? 0 : s > _bind ? _bind : s;
  const _bind$3 = end < 0 ? 0 : end > _bind ? _bind : end;
  const view = new _M0TPC15bytes9BytesView(bytes, _bind$2, _bind$3 > _bind$2 ? _bind$3 : _bind$2);
  return encoding === 2 ? _M0FPC28encoding5utf1621decode__lossy_2einner(view, false, 0) : encoding === 3 ? _M0FPC28encoding5utf1621decode__lossy_2einner(view, false, 1) : _M0FPC28encoding4utf821decode__lossy_2einner(view, false);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import13read__f64__be(bytes, offset) {
  let u = 0n;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 8) {
      const _tmp$2 = BigInt.asUintN(64, u << BigInt(8 & 63));
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset + i | 0);
      u = BigInt.asUintN(64, _tmp$2 | BigInt.asUintN(64, BigInt(_p)));
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return $i64_reinterpret_f64(u);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import21read__signed__int__be(bytes, offset, width) {
  if (width === 8) {
    let u = 0n;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < 8) {
        const _tmp$2 = BigInt.asUintN(64, u << BigInt(8 & 63));
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset + i | 0);
        u = BigInt.asUintN(64, _tmp$2 | BigInt.asUintN(64, BigInt(_p)));
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return u;
  }
  let acc = 0n;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < width) {
      acc = BigInt.asUintN(64, BigInt.asUintN(64, acc << BigInt(8 & 63)) | BigInt.asUintN(64, BigInt(_M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset + i | 0))));
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const bits = Math.imul(width, 8) | 0;
  const sign_bit = BigInt.asUintN(64, 1n << BigInt(bits - 1 & 63));
  return BigInt.asUintN(64, BigInt.asUintN(64, acc & sign_bit)) !== BigInt.asUintN(64, 0n) ? BigInt.asUintN(64, acc - BigInt.asUintN(64, 1n << BigInt(bits & 63))) : acc;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import20read__sqlite__varint(bytes, offset) {
  let acc = 0n;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 8) {
      const b = _M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset + i | 0);
      acc = BigInt.asUintN(64, BigInt.asUintN(64, acc << BigInt(7 & 63)) | BigInt.asUintN(64, BigInt(b & 127)));
      if ((b & 128) === 0) {
        return new _M0TP37xmatrix13protocol__mbt17workspace__import12SqliteVarint(acc, i + 1 | 0);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const last = _M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset + 8 | 0);
  acc = BigInt.asUintN(64, BigInt.asUintN(64, acc << BigInt(8 & 63)) | BigInt.asUintN(64, BigInt(last)));
  return new _M0TP37xmatrix13protocol__mbt17workspace__import12SqliteVarint(acc, 9);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import22decode__sqlite__record(payload, encoding) {
  const plen = payload.length;
  if (plen === 0) {
    return new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import9SqliteValE([], 0);
  }
  const header_len_var = _M0FP37xmatrix13protocol__mbt17workspace__import20read__sqlite__varint(payload, 0);
  let header_pos = header_len_var.len;
  const header_end = Number(BigInt.asIntN(32, header_len_var.value)) | 0;
  const serial_types = new _M0TPB5ArrayGlE([], 0);
  while (true) {
    if (header_pos < header_end && header_pos < plen) {
      const st = _M0FP37xmatrix13protocol__mbt17workspace__import20read__sqlite__varint(payload, header_pos);
      _M0MPC15array5Array4pushGlE(serial_types, st.value);
      header_pos = header_pos + st.len | 0;
      continue;
    } else {
      break;
    }
  }
  let body_pos = header_end;
  const values = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import9SqliteValE([], 0);
  const _bind = serial_types.len;
  const _bind$2 = serial_types.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const st = _bind$2[_];
      if (BigInt.asUintN(64, st) === BigInt.asUintN(64, 0n)) {
        _M0MPC15array5Array4pushGlE(values, _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Null__);
      } else {
        if (BigInt.asUintN(64, st) === BigInt.asUintN(64, 1n)) {
          _M0MPC15array5Array4pushGlE(values, new _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal3Int(_M0FP37xmatrix13protocol__mbt17workspace__import21read__signed__int__be(payload, body_pos, 1)));
          body_pos = body_pos + 1 | 0;
        } else {
          if (BigInt.asUintN(64, st) === BigInt.asUintN(64, 2n)) {
            _M0MPC15array5Array4pushGlE(values, new _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal3Int(_M0FP37xmatrix13protocol__mbt17workspace__import21read__signed__int__be(payload, body_pos, 2)));
            body_pos = body_pos + 2 | 0;
          } else {
            if (BigInt.asUintN(64, st) === BigInt.asUintN(64, 3n)) {
              _M0MPC15array5Array4pushGlE(values, new _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal3Int(_M0FP37xmatrix13protocol__mbt17workspace__import21read__signed__int__be(payload, body_pos, 3)));
              body_pos = body_pos + 3 | 0;
            } else {
              if (BigInt.asUintN(64, st) === BigInt.asUintN(64, 4n)) {
                _M0MPC15array5Array4pushGlE(values, new _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal3Int(_M0FP37xmatrix13protocol__mbt17workspace__import21read__signed__int__be(payload, body_pos, 4)));
                body_pos = body_pos + 4 | 0;
              } else {
                if (BigInt.asUintN(64, st) === BigInt.asUintN(64, 5n)) {
                  _M0MPC15array5Array4pushGlE(values, new _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal3Int(_M0FP37xmatrix13protocol__mbt17workspace__import21read__signed__int__be(payload, body_pos, 6)));
                  body_pos = body_pos + 6 | 0;
                } else {
                  if (BigInt.asUintN(64, st) === BigInt.asUintN(64, 6n)) {
                    _M0MPC15array5Array4pushGlE(values, new _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal3Int(_M0FP37xmatrix13protocol__mbt17workspace__import21read__signed__int__be(payload, body_pos, 8)));
                    body_pos = body_pos + 8 | 0;
                  } else {
                    if (BigInt.asUintN(64, st) === BigInt.asUintN(64, 7n)) {
                      _M0MPC15array5Array4pushGlE(values, new _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal5Float(_M0FP37xmatrix13protocol__mbt17workspace__import13read__f64__be(payload, body_pos)));
                      body_pos = body_pos + 8 | 0;
                    } else {
                      if (BigInt.asUintN(64, st) === BigInt.asUintN(64, 8n)) {
                        _M0MPC15array5Array4pushGlE(values, _M0FP37xmatrix13protocol__mbt17workspace__import22decode__sqlite__recordN6constrS5950);
                      } else {
                        if (BigInt.asUintN(64, st) === BigInt.asUintN(64, 9n)) {
                          _M0MPC15array5Array4pushGlE(values, _M0FP37xmatrix13protocol__mbt17workspace__import22decode__sqlite__recordN6constrS5951);
                        } else {
                          let _tmp$2;
                          if (BigInt.asIntN(64, st) >= BigInt.asIntN(64, 12n)) {
                            if (2n === 0n) {
                              $panic();
                            }
                            _tmp$2 = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, st) % BigInt.asIntN(64, 2n))) === BigInt.asUintN(64, 0n);
                          } else {
                            _tmp$2 = false;
                          }
                          if (_tmp$2) {
                            if (2n === 0n) {
                              $panic();
                            }
                            const len = Number(BigInt.asIntN(32, BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, st - 12n)) / BigInt.asIntN(64, 2n)))) | 0;
                            _M0MPC15array5Array4pushGlE(values, _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Blob__);
                            body_pos = body_pos + len | 0;
                          } else {
                            let _tmp$3;
                            if (BigInt.asIntN(64, st) >= BigInt.asIntN(64, 13n)) {
                              if (2n === 0n) {
                                $panic();
                              }
                              _tmp$3 = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, st) % BigInt.asIntN(64, 2n))) === BigInt.asUintN(64, 1n);
                            } else {
                              _tmp$3 = false;
                            }
                            if (_tmp$3) {
                              if (2n === 0n) {
                                $panic();
                              }
                              const len = Number(BigInt.asIntN(32, BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, st - 13n)) / BigInt.asIntN(64, 2n)))) | 0;
                              _M0MPC15array5Array4pushGlE(values, new _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Text(_M0FP37xmatrix13protocol__mbt17workspace__import20decode__sqlite__text(payload, body_pos, len, encoding)));
                              body_pos = body_pos + len | 0;
                            } else {
                              _M0MPC15array5Array4pushGlE(values, _M0DTP37xmatrix13protocol__mbt17workspace__import9SqliteVal4Null__);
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
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return values;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import18slice__bytes__copy(bytes, start, len) {
  const total = bytes.length;
  const s = start < 0 ? 0 : start > total ? total : start;
  const avail = total - s | 0;
  const n = len < 0 ? 0 : len > avail ? avail : len;
  if (n <= 0) {
    return $bytes_literal$1;
  }
  const _tmp = s + 0 | 0;
  const _p = $makebytes(n, _tmp >>> 0 < bytes.length ? bytes[_tmp] : $oob());
  let _tmp$2 = 1;
  while (true) {
    const _p$2 = _tmp$2;
    if (_p$2 < n) {
      const _tmp$3 = s + _p$2 | 0;
      if (_p$2 >>> 0 < _p.length) {
        _p[_p$2] = _tmp$3 >>> 0 < bytes.length ? bytes[_tmp$3] : $oob();
      } else {
        $oob();
      }
      _tmp$2 = _p$2 + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _p;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import19read__cell__payload(bytes, page_size, usable_size, payload_start, payload_size) {
  if (payload_size <= 0) {
    return $bytes_literal$1;
  }
  const max_local = usable_size - 35 | 0;
  if (payload_size <= max_local) {
    return _M0FP37xmatrix13protocol__mbt17workspace__import18slice__bytes__copy(bytes, payload_start, payload_size);
  }
  if (255 === 0) {
    $panic();
  }
  const min_local = ((Math.imul(usable_size - 12 | 0, 32) | 0) / 255 | 0) - 23 | 0;
  const denom = usable_size - 4 | 0;
  let k;
  if (denom > 0) {
    if (denom === 0) {
      $panic();
    }
    k = min_local + ((payload_size - min_local | 0) % denom | 0) | 0;
  } else {
    k = min_local;
  }
  const local_size = k <= max_local ? k : min_local;
  const out = $makebytes(payload_size, 0);
  const total_len = bytes.length;
  const first_copy = (payload_start + local_size | 0) <= total_len ? local_size : payload_start < total_len ? total_len - payload_start | 0 : 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < first_copy) {
      const _tmp$2 = payload_start + i | 0;
      if (i >>> 0 < out.length) {
        out[i] = _tmp$2 >>> 0 < bytes.length ? bytes[_tmp$2] : $oob();
      } else {
        $oob();
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let written = local_size;
  let overflow_page = _M0FP37xmatrix13protocol__mbt17workspace__import18read__u32__be__i64(bytes, payload_start + local_size | 0);
  const _bind = [];
  const visited = _M0MPB3Map3MapGlbE(new _M0TPB9ArrayViewGUlbEE(_bind, 0, 0), undefined);
  while (true) {
    if (BigInt.asIntN(64, overflow_page) > BigInt.asIntN(64, 0n) && (written < payload_size && !_M0MPB3Map8containsGlbE(visited, overflow_page))) {
      _M0MPB3Map3setGlbE(visited, overflow_page, true);
      const page_start_i64 = BigInt.asUintN(64, BigInt.asUintN(64, overflow_page - 1n) * BigInt.asUintN(64, BigInt(page_size)));
      if (BigInt.asIntN(64, page_start_i64) < BigInt.asIntN(64, 0n) || BigInt.asIntN(64, BigInt.asUintN(64, page_start_i64 + 4n)) > BigInt.asIntN(64, BigInt.asUintN(64, BigInt(total_len)))) {
        break;
      }
      const page_start = Number(BigInt.asIntN(32, page_start_i64)) | 0;
      const next_page = _M0FP37xmatrix13protocol__mbt17workspace__import18read__u32__be__i64(bytes, page_start);
      const rem = payload_size - written | 0;
      const max_chunk = usable_size - 4 | 0;
      const chunk_len = rem < max_chunk ? rem : max_chunk;
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < chunk_len) {
          const src_idx = (page_start + 4 | 0) + i | 0;
          if (src_idx < total_len && (written + i | 0) < payload_size) {
            const _tmp$3 = written + i | 0;
            if (_tmp$3 >>> 0 < out.length) {
              out[_tmp$3] = src_idx >>> 0 < bytes.length ? bytes[src_idx] : $oob();
            } else {
              $oob();
            }
          }
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      written = written + chunk_len | 0;
      overflow_page = next_page;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15bytes5Bytes11from__array(new _M0TPB9ArrayViewGyE(out, 0, out.length));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import18walk__table__btree(bytes, page_size, usable_size, encoding, page_num, visited, out) {
  let _tmp = page_num;
  _L: while (true) {
    const page_num$2 = _tmp;
    if (BigInt.asIntN(64, page_num$2) < BigInt.asIntN(64, 1n) || _M0MPB3Map8containsGlbE(visited, page_num$2)) {
      return undefined;
    }
    _M0MPB3Map3setGlbE(visited, page_num$2, true);
    const total_len = BigInt.asUintN(64, BigInt(bytes.length));
    const page_start_i64 = BigInt.asUintN(64, BigInt.asUintN(64, page_num$2 - 1n) * BigInt.asUintN(64, BigInt(page_size)));
    if (BigInt.asIntN(64, page_start_i64) < BigInt.asIntN(64, 0n) || BigInt.asIntN(64, BigInt.asUintN(64, page_start_i64 + 12n)) > BigInt.asIntN(64, total_len)) {
      return undefined;
    }
    const page_start = Number(BigInt.asIntN(32, page_start_i64)) | 0;
    const header_offset = BigInt.asUintN(64, page_num$2) === BigInt.asUintN(64, 1n) ? page_start + 100 | 0 : page_start;
    if ((header_offset + 8 | 0) > bytes.length) {
      return undefined;
    }
    const page_type = _M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, header_offset);
    const cell_count = _M0FP37xmatrix13protocol__mbt17workspace__import13read__u16__be(bytes, header_offset + 3 | 0);
    if (page_type === 5) {
      if ((header_offset + 12 | 0) > bytes.length) {
        return undefined;
      }
      const ptr_start = header_offset + 12 | 0;
      const right_most = _M0FP37xmatrix13protocol__mbt17workspace__import18read__u32__be__i64(bytes, header_offset + 8 | 0);
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < cell_count) {
          const ptr_pos = ptr_start + (Math.imul(i, 2) | 0) | 0;
          if ((ptr_pos + 2 | 0) > bytes.length) {
            break;
          }
          const cell_offset = page_start + _M0FP37xmatrix13protocol__mbt17workspace__import13read__u16__be(bytes, ptr_pos) | 0;
          if ((cell_offset + 4 | 0) <= bytes.length) {
            const left_child = _M0FP37xmatrix13protocol__mbt17workspace__import18read__u32__be__i64(bytes, cell_offset);
            _M0FP37xmatrix13protocol__mbt17workspace__import18walk__table__btree(bytes, page_size, usable_size, encoding, left_child, visited, out);
          }
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = right_most;
      continue;
    } else {
      if (page_type === 13) {
        const ptr_start = header_offset + 8 | 0;
        let _tmp$2 = 0;
        while (true) {
          const i = _tmp$2;
          if (i < cell_count) {
            _L$2: {
              const ptr_pos = ptr_start + (Math.imul(i, 2) | 0) | 0;
              if ((ptr_pos + 2 | 0) > bytes.length) {
                return;
              }
              const cell_offset = page_start + _M0FP37xmatrix13protocol__mbt17workspace__import13read__u16__be(bytes, ptr_pos) | 0;
              if (cell_offset >= bytes.length) {
                break _L$2;
              }
              const payload_len_var = _M0FP37xmatrix13protocol__mbt17workspace__import20read__sqlite__varint(bytes, cell_offset);
              const rowid_var = _M0FP37xmatrix13protocol__mbt17workspace__import20read__sqlite__varint(bytes, cell_offset + payload_len_var.len | 0);
              const payload_start = (cell_offset + payload_len_var.len | 0) + rowid_var.len | 0;
              const payload_size = Number(BigInt.asIntN(32, payload_len_var.value)) | 0;
              if (payload_size < 0) {
                break _L$2;
              }
              const payload = _M0FP37xmatrix13protocol__mbt17workspace__import19read__cell__payload(bytes, page_size, usable_size, payload_start, payload_size);
              _M0MPC15array5Array4pushGlE(out, new _M0TP37xmatrix13protocol__mbt17workspace__import14SqliteBtreeRow(rowid_var.value, _M0FP37xmatrix13protocol__mbt17workspace__import22decode__sqlite__record(payload, encoding)));
              break _L$2;
            }
            _tmp$2 = i + 1 | 0;
            continue;
          } else {
            return;
          }
        }
      } else {
        return;
      }
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import30read__sqlite__database__tables(bytes) {
  if (!_M0FP37xmatrix13protocol__mbt17workspace__import18has__sqlite__magic(bytes)) {
    return undefined;
  }
  const raw_page_size = _M0FP37xmatrix13protocol__mbt17workspace__import13read__u16__be(bytes, 16);
  const page_size = raw_page_size === 1 ? 65536 : raw_page_size;
  const reserved = _M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, 20);
  const usable_size = page_size - reserved | 0;
  const raw_enc = Number(BigInt.asIntN(32, _M0FP37xmatrix13protocol__mbt17workspace__import18read__u32__be__i64(bytes, 56))) | 0;
  const encoding = raw_enc === 0 ? 1 : raw_enc;
  if (page_size < 512 || usable_size < 480) {
    return undefined;
  }
  const master_rows = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import14SqliteBtreeRowE([], 0);
  const _bind = [];
  _M0FP37xmatrix13protocol__mbt17workspace__import18walk__table__btree(bytes, page_size, usable_size, encoding, 1n, _M0MPB3Map3MapGlbE(new _M0TPB9ArrayViewGUlbEE(_bind, 0, 0), undefined), master_rows);
  const _bind$2 = [];
  const tables = _M0MPB3Map3MapGsRPB5ArrayGRPB3MapGsRPC14json4JsonEEE(new _M0TPB9ArrayViewGUsRPB5ArrayGRPB3MapGsRPC14json4JsonEEEE(_bind$2, 0, 0), undefined);
  const _bind$3 = master_rows.len;
  const _bind$4 = master_rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const row = _bind$4[_];
      _L: {
        if (row.values.len < 5) {
          break _L;
        }
        const _bind$5 = row.values;
        if (0 >= _bind$5.len) {
          $panic();
        }
        const _bind$6 = _bind$5.buf[0];
        let entry_kind;
        if (_bind$6.$tag === 3) {
          const _Text = _bind$6;
          entry_kind = _Text._0;
        } else {
          entry_kind = "";
        }
        const _bind$7 = row.values;
        if (1 >= _bind$7.len) {
          $panic();
        }
        const _bind$8 = _bind$7.buf[1];
        let name;
        if (_bind$8.$tag === 3) {
          const _Text = _bind$8;
          name = _Text._0;
        } else {
          name = "";
        }
        const _bind$9 = row.values;
        if (3 >= _bind$9.len) {
          $panic();
        }
        const _bind$10 = _bind$9.buf[3];
        let root_page;
        if (_bind$10.$tag === 1) {
          const _Int = _bind$10;
          root_page = _Int._0;
        } else {
          root_page = 18446744073709551615n;
        }
        const _bind$11 = row.values;
        if (4 >= _bind$11.len) {
          $panic();
        }
        const _bind$12 = _bind$11.buf[4];
        let sql;
        if (_bind$12.$tag === 3) {
          const _Text = _bind$12;
          sql = _Text._0;
        } else {
          sql = "";
        }
        let _tmp$2;
        const _p = "table";
        if (!(entry_kind === _p)) {
          _tmp$2 = true;
        } else {
          _tmp$2 = name.length === 0 || (BigInt.asIntN(64, root_page) <= BigInt.asIntN(64, 0n) || sql.length === 0);
        }
        if (_tmp$2) {
          break _L;
        }
        const cols = _M0FP37xmatrix13protocol__mbt17workspace__import29parse__create__table__columns(sql);
        const data_rows = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import14SqliteBtreeRowE([], 0);
        const _bind$13 = [];
        _M0FP37xmatrix13protocol__mbt17workspace__import18walk__table__btree(bytes, page_size, usable_size, encoding, root_page, _M0MPB3Map3MapGlbE(new _M0TPB9ArrayViewGUlbEE(_bind$13, 0, 0), undefined), data_rows);
        const records = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
        const _bind$14 = data_rows.len;
        const _bind$15 = data_rows.buf;
        let _tmp$3 = 0;
        while (true) {
          const _$2 = _tmp$3;
          if (_$2 < _bind$14) {
            const data_row = _bind$15[_$2];
            const _bind$16 = [];
            const rec = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$16, 0, 0), undefined);
            const _p$2 = $f64_convert_i64(BigInt.asIntN(64, data_row.rowid));
            const _p$3 = undefined;
            _M0MPB3Map3setGsRPC14json4JsonE(rec, "_rowid", new _M0DTPC14json4Json6Number(_p$2, _p$3));
            let _tmp$4 = 0;
            while (true) {
              const c = _tmp$4;
              if (c < cols.len) {
                let cell_val;
                if (c < data_row.values.len) {
                  const _bind$17 = data_row.values;
                  if (c < 0 || c >= _bind$17.len) {
                    $panic();
                  }
                  cell_val = _M0FP37xmatrix13protocol__mbt17workspace__import21sqlite__val__to__json(_bind$17.buf[c]);
                } else {
                  cell_val = _M0FPC14json4null;
                }
                if (c < 0 || c >= cols.len) {
                  $panic();
                }
                _M0MPB3Map3setGsRPC14json4JsonE(rec, cols.buf[c], cell_val);
                _tmp$4 = c + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            _M0MPC15array5Array4pushGlE(records, rec);
            _tmp$3 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPB3Map3setGsRPB5ArrayGRPB3MapGsRPC14json4JsonEEE(tables, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(name), records);
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return tables;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import22parse__t3__export__mbt(files, default_workspace_name) {
  const warnings = new _M0TPB5ArrayGsE([], 0);
  const lookup = _M0FP37xmatrix13protocol__mbt17workspace__import20build__asset__lookup(files);
  const drafts = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import9DraftPageE([], 0);
  const _bind = [];
  const folder_by_lower = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const group_keys = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$2, 0, 0), undefined);
  const _bind$3 = [];
  const projects_by_id = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$3, 0, 0), undefined);
  const _bind$4 = [];
  const threads_by_id = _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(new _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketEE(_bind$4, 0, 0), undefined);
  const sqlite_files = new _M0TPB5ArrayGUszEE([], 0);
  const _bind$5 = files.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$5) {
      const f = files[_];
      if (_M0FP37xmatrix13protocol__mbt17workspace__import19is__sqlite__db__ext(f.path)) {
        const _bind$6 = f.bytes;
        if (_bind$6 === undefined) {
        } else {
          const _Some = _bind$6;
          const _b = _Some;
          _M0MPC15array5Array4pushGlE(sqlite_files, { _0: f.path, _1: _b });
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGUssEE(sqlite_files, (a, b) => {
    const a_v2 = _M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(_M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(a._0), "statev2.") ? 0 : 1;
    const b_v2 = _M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(_M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(b._0), "statev2.") ? 0 : 1;
    return a_v2 !== b_v2 ? a_v2 - b_v2 | 0 : _M0FP37xmatrix13protocol__mbt17workspace__import21compare__locale__like(a._0, b._0);
  });
  const _bind$6 = sqlite_files.len;
  const _bind$7 = sqlite_files.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$6) {
      const db_entry = _bind$7[_];
      const _db_path = db_entry._0;
      const _db_bytes = db_entry._1;
      const _bind$8 = _M0FP37xmatrix13protocol__mbt17workspace__import30read__sqlite__database__tables(_db_bytes);
      if (_bind$8 === undefined) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "Skipped invalid SQLite file \"";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _db_path);
        const _p$2 = "\"";
        _string_builder.val = `${_string_builder.val}${_p$2}`;
        _M0MPC15array5Array4pushGlE(warnings, _string_builder.val);
      } else {
        const _Some = _bind$8;
        const _tables = _Some;
        _M0FP37xmatrix13protocol__mbt17workspace__import32extract__t3__tables__into__store(_tables, projects_by_id, threads_by_id, lookup);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$8 = _M0FP37xmatrix13protocol__mbt17workspace__import25sorted__json__text__files(files);
  const _bind$9 = _bind$8.len;
  const _bind$10 = _bind$8.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$9) {
      const json_pair = _bind$10[_];
      const _file_path = json_pair._0;
      const _file_text = json_pair._1;
      const parsed_items = _M0FP37xmatrix13protocol__mbt17workspace__import22parse__json__or__jsonl(_file_text);
      const flat_messages = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
      const _bind$11 = parsed_items.len;
      const _bind$12 = parsed_items.buf;
      let _tmp$4 = 0;
      while (true) {
        const _$2 = _tmp$4;
        if (_$2 < _bind$11) {
          const item = _bind$12[_$2];
          _L: {
            const _bind$13 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(item);
            let rec;
            if (_bind$13 === undefined) {
              break _L;
            } else {
              const _Some = _bind$13;
              rec = _Some;
            }
            let handled_container = false;
            const _bind$14 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "projects"));
            if (_bind$14 === undefined) {
            } else {
              const _Some = _bind$14;
              const _projs = _Some;
              handled_container = true;
              const _bind$15 = _projs.len;
              const _bind$16 = _projs.buf;
              let _tmp$5 = 0;
              while (true) {
                const _$3 = _tmp$5;
                if (_$3 < _bind$15) {
                  const p_raw = _bind$16[_$3];
                  const p = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(p_raw);
                  const pid = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(p, new _M0TPB5ArrayGsE(["id", "project_id", "projectId"], 3));
                  const pname = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(p, new _M0TPB5ArrayGsE(["name", "title"], 2));
                  if (pid.length > 0 && (pname.length > 0 && !_M0MPB3Map8containsGssE(projects_by_id, pid))) {
                    _M0MPB3Map3setGssE(projects_by_id, pid, pname);
                  }
                  _tmp$5 = _$3 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            }
            const _bind$15 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "threads"));
            if (_bind$15 === undefined) {
            } else {
              const _Some = _bind$15;
              const _threads_arr = _Some;
              handled_container = true;
              let _tmp$5 = 0;
              while (true) {
                const t = _tmp$5;
                if (t < _threads_arr.len) {
                  _L$2: {
                    if (t < 0 || t >= _threads_arr.len) {
                      $panic();
                    }
                    const _bind$16 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_threads_arr.buf[t]);
                    let thr;
                    if (_bind$16 === undefined) {
                      break _L$2;
                    } else {
                      const _Some$2 = _bind$16;
                      thr = _Some$2;
                    }
                    const raw_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(thr, new _M0TPB5ArrayGsE(["id", "thread_id", "threadId"], 3));
                    let id;
                    if (raw_id.length > 0) {
                      id = raw_id;
                    } else {
                      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                      _M0MPB13StringBuilder13write__objectGsE(_string_builder, _file_path);
                      const _p = "#";
                      _string_builder.val = `${_string_builder.val}${_p}`;
                      _M0MPB13StringBuilder13write__objectGiE(_string_builder, t + 1 | 0);
                      id = _string_builder.val;
                    }
                    const _bind$17 = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(threads_by_id, id);
                    let bucket;
                    if (_bind$17 === undefined) {
                      const pid_s = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(thr, new _M0TPB5ArrayGsE(["project_id", "projectId"], 2));
                      const project_id = pid_s.length > 0 ? pid_s : undefined;
                      let pname_s;
                      if (pid_s.length > 0) {
                        const _bind$18 = _M0MPB3Map3getGssE(projects_by_id, pid_s);
                        if (_bind$18 === undefined) {
                          pname_s = "";
                        } else {
                          const _Some$2 = _bind$18;
                          pname_s = _Some$2;
                        }
                      } else {
                        pname_s = "";
                      }
                      if (pname_s.length === 0) {
                        pname_s = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(thr, new _M0TPB5ArrayGsE(["project", "projectName"], 2));
                      }
                      const project_name = pname_s.length > 0 ? pname_s : undefined;
                      const raw_tt = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(thr, new _M0TPB5ArrayGsE(["title", "name"], 2));
                      let _tmp$6;
                      if (raw_tt.length > 0) {
                        _tmp$6 = raw_tt;
                      } else {
                        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                        const _p = "Thread ";
                        _string_builder.val = `${_string_builder.val}${_p}`;
                        _M0MPB13StringBuilder13write__objectGiE(_string_builder, t + 1 | 0);
                        _tmp$6 = _string_builder.val;
                      }
                      const _tmp$7 = _tmp$6;
                      const _tmp$8 = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE([], 0);
                      const _bind$18 = [];
                      const b = new _M0TP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucket(id, _tmp$7, project_id, project_name, _tmp$8, _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$18, 0, 0), undefined));
                      _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(threads_by_id, id, b);
                      bucket = b;
                    } else {
                      const _Some$2 = _bind$17;
                      bucket = _Some$2;
                    }
                    const _bind$18 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(thr, "messages"));
                    let msgs;
                    if (_bind$18 === undefined) {
                      msgs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
                    } else {
                      const _Some$2 = _bind$18;
                      msgs = _Some$2;
                    }
                    let _tmp$6 = 0;
                    while (true) {
                      const m_idx = _tmp$6;
                      if (m_idx < msgs.len) {
                        if (m_idx < 0 || m_idx >= msgs.len) {
                          $panic();
                        }
                        const _bind$19 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(msgs.buf[m_idx]);
                        if (_bind$19 === undefined) {
                        } else {
                          const _Some$2 = _bind$19;
                          const _m = _Some$2;
                          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                          _M0MPB13StringBuilder13write__objectGsE(_string_builder, id);
                          const _p = "-m-";
                          _string_builder.val = `${_string_builder.val}${_p}`;
                          _M0MPB13StringBuilder13write__objectGiE(_string_builder, m_idx);
                          _M0FP37xmatrix13protocol__mbt17workspace__import37append__t3__json__message__to__bucket(bucket, _m, _string_builder.val, bucket.messages.len, lookup);
                        }
                        _tmp$6 = m_idx + 1 | 0;
                        continue;
                      } else {
                        break;
                      }
                    }
                    break _L$2;
                  }
                  _tmp$5 = t + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            }
            const _bind$16 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "messages"));
            if (_bind$16 === undefined) {
              if (!handled_container && (_M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "role")) || (_M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "text")) || _M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "content"))))) {
                _M0MPC15array5Array4pushGlE(flat_messages, rec);
              }
            } else {
              const _Some = _bind$16;
              const _msgs_arr = _Some;
              handled_container = true;
              const _bind$17 = _msgs_arr.len;
              const _bind$18 = _msgs_arr.buf;
              let _tmp$5 = 0;
              while (true) {
                const _$3 = _tmp$5;
                if (_$3 < _bind$17) {
                  const m_raw = _bind$18[_$3];
                  const _bind$19 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(m_raw);
                  if (_bind$19 === undefined) {
                  } else {
                    const _Some$2 = _bind$19;
                    const _m = _Some$2;
                    _M0MPC15array5Array4pushGlE(flat_messages, _m);
                  }
                  _tmp$5 = _$3 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            }
            break _L;
          }
          _tmp$4 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (flat_messages.len > 0) {
        let idx = 0;
        const default_tid = _M0FP37xmatrix13protocol__mbt17workspace__import16strip__json__ext(_M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(_file_path));
        const _bind$13 = flat_messages.len;
        const _bind$14 = flat_messages.buf;
        let _tmp$5 = 0;
        while (true) {
          const _$2 = _tmp$5;
          if (_$2 < _bind$13) {
            const m = _bind$14[_$2];
            const raw_tid = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(m, new _M0TPB5ArrayGsE(["thread_id", "threadId", "conversation_id", "conversationId"], 4));
            const tid = raw_tid.length > 0 ? raw_tid : default_tid;
            const _bind$15 = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(threads_by_id, tid);
            let bucket;
            if (_bind$15 === undefined) {
              const raw_tt = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(m, new _M0TPB5ArrayGsE(["thread_title", "title"], 2));
              const pid_s = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(m, new _M0TPB5ArrayGsE(["project_id", "projectId"], 2));
              const pname_s = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(m, new _M0TPB5ArrayGsE(["project", "project_name"], 2));
              const _tmp$6 = raw_tt.length > 0 ? raw_tt : tid;
              const _tmp$7 = pid_s.length > 0 ? pid_s : undefined;
              const _tmp$8 = pname_s.length > 0 ? pname_s : undefined;
              const _tmp$9 = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE([], 0);
              const _bind$16 = [];
              const b = new _M0TP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucket(tid, _tmp$6, _tmp$7, _tmp$8, _tmp$9, _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$16, 0, 0), undefined));
              _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(threads_by_id, tid, b);
              bucket = b;
            } else {
              const _Some = _bind$15;
              bucket = _Some;
            }
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, tid);
            const _p = "-";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGiE(_string_builder, idx);
            _M0FP37xmatrix13protocol__mbt17workspace__import37append__t3__json__message__to__bucket(bucket, m, _string_builder.val, bucket.messages.len, lookup);
            idx = idx + 1 | 0;
            _tmp$5 = _$2 + 1 | 0;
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
  const _bind$11 = _M0FP37xmatrix13protocol__mbt17workspace__import24sorted__csv__text__files(files);
  const _bind$12 = _bind$11.len;
  const _bind$13 = _bind$11.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$12) {
      const csv_pair = _bind$13[_];
      _L: {
        const _file_path = csv_pair._0;
        const _file_text = csv_pair._1;
        const rows = _M0FP37xmatrix13protocol__mbt17workspace__import16parse__csv__rows(_file_text);
        if (rows.len < 2) {
          break _L;
        }
        const headers = new _M0TPB5ArrayGsE([], 0);
        if (0 >= rows.len) {
          $panic();
        }
        const _bind$14 = rows.buf[0];
        const _bind$15 = _bind$14.len;
        const _bind$16 = _bind$14.buf;
        let _tmp$5 = 0;
        while (true) {
          const _$2 = _tmp$5;
          if (_$2 < _bind$15) {
            const h = _bind$16[_$2];
            _M0MPC15array5Array4pushGlE(headers, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(h)));
            _tmp$5 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const role_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["role", "sender", "author"], 3));
        const text_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["text", "content", "body", "message"], 4));
        const created_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["created_at", "createdat", "timestamp"], 3));
        const thread_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["thread_id", "threadid"], 2));
        const title_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["title", "thread_title"], 2));
        const project_col = _M0FP37xmatrix13protocol__mbt17workspace__import19find__csv__col__idx(headers, new _M0TPB5ArrayGsE(["project", "project_name"], 2));
        if (text_col < 0) {
          break _L;
        }
        const raw_base = _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(_file_path);
        const default_tid = _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(raw_base, ".csv") ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(raw_base, 0, raw_base.length - 4 | 0) : raw_base;
        let _tmp$6 = 1;
        while (true) {
          const r = _tmp$6;
          if (r < rows.len) {
            _L$2: {
              if (r < 0 || r >= rows.len) {
                $panic();
              }
              const row = rows.buf[r];
              const text = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, text_col);
              if (text.length === 0) {
                break _L$2;
              }
              const raw_tid = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, thread_col);
              const tid = raw_tid.length > 0 ? raw_tid : default_tid;
              const _bind$17 = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(threads_by_id, tid);
              let bucket;
              if (_bind$17 === undefined) {
                const raw_tt = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, title_col);
                const raw_proj = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, project_col);
                const _tmp$7 = raw_tt.length > 0 ? raw_tt : tid;
                const _tmp$8 = raw_proj.length > 0 ? raw_proj : undefined;
                const _tmp$9 = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessageE([], 0);
                const _bind$18 = [];
                const b = new _M0TP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucket(tid, _tmp$7, undefined, _tmp$8, _tmp$9, _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$18, 0, 0), undefined));
                _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17workspace__import14T3ThreadBucketE(threads_by_id, tid, b);
                bucket = b;
              } else {
                const _Some = _bind$17;
                bucket = _Some;
              }
              const raw_role = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, role_col);
              const role = raw_role.length > 0 ? raw_role : "message";
              const ts_raw = _M0FP37xmatrix13protocol__mbt17workspace__import18csv__cell__trimmed(row, created_col);
              const _tmp$7 = bucket.messages;
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, tid);
              const _p = "-csv-";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGiE(_string_builder, r);
              _M0MPC15array5Array4pushGlE(_tmp$7, new _M0TP37xmatrix13protocol__mbt17workspace__import21NormalizedChatMessage(_string_builder.val, _M0FP37xmatrix13protocol__mbt17workspace__import17capitalize__first(role), text, _M0FP37xmatrix13protocol__mbt17workspace__import25parse__timestamp__ms__str(ts_raw), _M0FP37xmatrix13protocol__mbt17workspace__import27format__utc__timestamp__str(ts_raw), undefined, new _M0TPB5ArrayGsE([], 0), r));
              break _L$2;
            }
            _tmp$6 = r + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        break _L;
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _it = _M0MPB3Map5iter2GssE(threads_by_id);
  while (true) {
    const _bind$14 = _M0MPB5Iter24nextGssE(_it);
    if (_bind$14 === undefined) {
      break;
    } else {
      const _Some = _bind$14;
      const _x = _Some;
      const _bucket = _x._1;
      const _bind$15 = _bucket.project_name;
      let project_name;
      if (_bind$15 === undefined) {
        const _bind$16 = _bucket.project_id;
        if (_bind$16 === undefined) {
          project_name = "";
        } else {
          const _Some$2 = _bind$16;
          const _pid = _Some$2;
          const _bind$17 = _M0MPB3Map3getGssE(projects_by_id, _pid);
          if (_bind$17 === undefined) {
            project_name = "";
          } else {
            const _Some$3 = _bind$17;
            project_name = _Some$3;
          }
        }
      } else {
        const _Some$2 = _bind$15;
        const _pn = _Some$2;
        project_name = _pn.length > 0 ? _pn : "";
      }
      const parent_source_key = _M0FP37xmatrix13protocol__mbt17workspace__import24ensure__workspace__group("t3", group_keys, drafts, project_name, undefined);
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, _bucket.id);
      const _p = ".md";
      _string_builder.val = `${_string_builder.val}${_p}`;
      const export_path = _string_builder.val;
      const aliases = new _M0TPB5ArrayGsE([export_path], 1);
      if (project_name.length > 0) {
        const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, project_name);
        const _p$2 = "/";
        _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _bucket.id);
        const _p$3 = ".md";
        _string_builder$2.val = `${_string_builder$2.val}${_p$3}`;
        _M0MPC15array5Array4pushGlE(aliases, _string_builder$2.val);
      }
      const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p$2 = "t3:thread:";
      _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _bucket.id);
      _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_string_builder$2.val, parent_source_key, export_path, _bucket.title, _M0FP37xmatrix13protocol__mbt17workspace__import36render__threaded__timeline__markdown(_bucket.messages), "page", aliases));
      continue;
    }
  }
  _M0FP37xmatrix13protocol__mbt17workspace__import34append__markdown__files__as__pages("t3", files, drafts, folder_by_lower);
  return _M0FP37xmatrix13protocol__mbt17workspace__import27finalize__workspace__import("t3", default_workspace_name, drafts, lookup.asset_paths, warnings);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import30render__orca__ordered__entries(entries, limited, dir, lookup) {
  const blocks = new _M0TPB5ArrayGsE([], 0);
  const _bind = entries.len;
  const _bind$2 = entries.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const entry_raw = _bind$2[_];
      _L: {
        const _bind$3 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(entry_raw);
        let entry;
        if (_bind$3 === undefined) {
          break _L;
        } else {
          const _Some = _bind$3;
          entry = _Some;
        }
        const raw_role = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(entry, new _M0TPB5ArrayGsE(["role", "author", "sender", "kind", "type"], 5));
        const role = raw_role.length > 0 ? raw_role : "entry";
        const text = _M0FP37xmatrix13protocol__mbt17workspace__import22extract__text__content(_M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(entry, new _M0TPB5ArrayGsE(["text", "content", "body", "output", "message"], 5)));
        const attachments = _M0FP37xmatrix13protocol__mbt17workspace__import28format__attachment__markdown(_M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(entry, new _M0TPB5ArrayGsE(["attachments", "files"], 2)), dir, lookup);
        if (text.length === 0 && attachments.len === 0) {
          break _L;
        }
        const ts_raw = _M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(entry, new _M0TPB5ArrayGsE(["timestamp", "createdAt", "created_at"], 3));
        const ts_label = _M0FP37xmatrix13protocol__mbt17workspace__import28format__utc__timestamp__json(ts_raw);
        let header;
        if (ts_label.length > 0) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "**";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, role);
          const _p$2 = "** (";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, ts_label);
          const _p$3 = ")";
          _string_builder.val = `${_string_builder.val}${_p$3}`;
          header = _string_builder.val;
        } else {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "**";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, role);
          const _p$2 = "**";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          header = _string_builder.val;
        }
        const lines = new _M0TPB5ArrayGsE([header], 1);
        if (text.length > 0) {
          _M0MPC15array5Array4pushGlE(lines, text);
        }
        const _bind$4 = attachments.len;
        const _bind$5 = attachments.buf;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$4) {
            const att = _bind$5[_$2];
            _M0MPC15array5Array4pushGlE(lines, att);
            _tmp$2 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGlE(blocks, _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(lines, "\n"));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (limited) {
    _M0MPC15array5Array4pushGlE(blocks, "> Note: Source Orca export was truncated (`limited: true`); only partial entries are included.");
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(blocks, "\n\n");
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24parse__orca__export__mbtN27ingest__agent__read__resultS6311(_env, read_rec, fallback_idx, fallback_project) {
  const drafts = _env._7;
  const lookup = _env._6;
  const warnings = _env._5;
  const group_keys = _env._4;
  const clean = _env._3;
  const dir = _env._2;
  const dir_prefix = _env._1;
  const folder_by_lower = _env._0;
  const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(read_rec, "entries"));
  let entries;
  if (_bind === undefined) {
    entries = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind;
    entries = _Some;
  }
  const raw_sess_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(read_rec, new _M0TPB5ArrayGsE(["orcaSessionId", "sessionId", "session_id", "conversationId", "id"], 5));
  let session_id;
  if (raw_sess_id.length > 0) {
    session_id = raw_sess_id;
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, clean);
    const _p = "-entries-";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, fallback_idx);
    session_id = _string_builder.val;
  }
  let title = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(read_rec, new _M0TPB5ArrayGsE(["title", "name", "sessionName", "summary", "agentName", "agent"], 6));
  if (title.length === 0) {
    title = _M0FP37xmatrix13protocol__mbt17workspace__import16strip__json__ext(_M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(clean));
  }
  if (title.length === 0) {
    title = session_id;
  }
  const wt_obj = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(read_rec, "worktree"));
  let group = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(read_rec, "project")), new _M0TPB5ArrayGsE(["name"], 1));
  if (group.length === 0) {
    group = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(wt_obj, new _M0TPB5ArrayGsE(["repoName", "repo", "project", "name", "branch"], 5));
  }
  if (group.length === 0) {
    group = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(read_rec, new _M0TPB5ArrayGsE(["project", "repoName", "repo", "repository", "worktree"], 5));
  }
  if (group.length === 0) {
    group = fallback_project;
  }
  const limited = _M0FP37xmatrix13protocol__mbt17workspace__import14json__is__true(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(read_rec, "limited"));
  if (limited) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "Orca session \"";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, title);
    const _p$2 = "\" (";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, session_id);
    const _p$3 = ") was truncated in the source export (limited: true); only partial entries are included.";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPC15array5Array4pushGlE(warnings, _string_builder.val);
  }
  const dir_parent = _M0FP37xmatrix13protocol__mbt17workspace__import25ensure__workspace__folder("orca", folder_by_lower, drafts, dir);
  const parent_source_key = _M0FP37xmatrix13protocol__mbt17workspace__import24ensure__workspace__group("orca", group_keys, drafts, group, dir_parent);
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _p = "orca:session:";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, session_id);
  const _tmp = _string_builder.val;
  const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, dir_prefix);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, session_id);
  const _p$2 = ".md";
  _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
  _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_tmp, parent_source_key, _string_builder$2.val, title, _M0FP37xmatrix13protocol__mbt17workspace__import30render__orca__ordered__entries(entries, limited, dir, lookup), "page", new _M0TPB5ArrayGsE([], 0)));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24parse__orca__export__mbtN26ingest__conversation__listS6312(_env, list, container_project, key_suffix) {
  const drafts = _env._7;
  const lookup = _env._6;
  const group_keys = _env._5;
  const clean = _env._4;
  const dir = _env._3;
  const dir_prefix = _env._2;
  const folder_by_lower = _env._1;
  const _env$2 = _env._0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < list.len) {
      _L: {
        if (i < 0 || i >= list.len) {
          $panic();
        }
        const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(list.buf[i]);
        let conv;
        if (_bind === undefined) {
          break _L;
        } else {
          const _Some = _bind;
          conv = _Some;
        }
        const _bind$2 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(conv, "entries"));
        if (_bind$2 === undefined) {
        } else {
          _M0FP37xmatrix13protocol__mbt17workspace__import24parse__orca__export__mbtN27ingest__agent__read__resultS6311(_env$2, conv, i, container_project);
          break _L;
        }
        const raw_cid = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(conv, new _M0TPB5ArrayGsE(["orcaSessionId", "id", "sessionId", "session_id", "conversationId"], 5));
        let conv_id;
        if (raw_cid.length > 0) {
          conv_id = raw_cid;
        } else {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, clean);
          const _p = "-";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, key_suffix);
          const _p$2 = "-";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, i + 1 | 0);
          conv_id = _string_builder.val;
        }
        const raw_ctitle = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(conv, new _M0TPB5ArrayGsE(["title", "name", "summary"], 3));
        let conv_title;
        if (raw_ctitle.length > 0) {
          conv_title = raw_ctitle;
        } else {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "Conversation ";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, i + 1 | 0);
          conv_title = _string_builder.val;
        }
        let group = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(conv, "project")), new _M0TPB5ArrayGsE(["name"], 1));
        if (group.length === 0) {
          group = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(conv, new _M0TPB5ArrayGsE(["project", "repoName", "repo", "worktree", "branch"], 5));
        }
        if (group.length === 0) {
          group = container_project;
        }
        const dir_parent = _M0FP37xmatrix13protocol__mbt17workspace__import25ensure__workspace__folder("orca", folder_by_lower, drafts, dir);
        const parent_source_key = _M0FP37xmatrix13protocol__mbt17workspace__import24ensure__workspace__group("orca", group_keys, drafts, group, dir_parent);
        const _bind$3 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(conv, "messages"));
        let msgs;
        if (_bind$3 === undefined) {
          const _bind$4 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(conv, "turns"));
          if (_bind$4 === undefined) {
            msgs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          } else {
            const _Some = _bind$4;
            msgs = _Some;
          }
        } else {
          const _Some = _bind$3;
          msgs = _Some;
        }
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "orca:conv:";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, conv_id);
        const _tmp$2 = _string_builder.val;
        const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, dir_prefix);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, conv_id);
        const _p$2 = ".md";
        _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
        _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_tmp$2, parent_source_key, _string_builder$2.val, conv_title, _M0FP37xmatrix13protocol__mbt17workspace__import36render__threaded__timeline__markdown(_M0FP37xmatrix13protocol__mbt17workspace__import25normalize__raft__messages(msgs, dir, lookup)), "page", new _M0TPB5ArrayGsE([], 0)));
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24parse__orca__export__mbtN16ingest__worktreeS6313(_env, wt_rec, wt_idx, fallback_project) {
  const drafts = _env._7;
  const lookup = _env._6;
  const group_keys = _env._5;
  const clean = _env._4;
  const dir = _env._3;
  const dir_prefix = _env._2;
  const folder_by_lower = _env._1;
  const _env$2 = _env._0;
  const raw_wt_id = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(wt_rec, new _M0TPB5ArrayGsE(["worktreeId", "id", "name", "displayName", "branch"], 5));
  let base_no_json;
  if (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(_M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(clean), ".json")) {
    const b = _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(clean);
    base_no_json = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(b, 0, b.length - 5 | 0);
  } else {
    base_no_json = _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(clean);
  }
  let wt_id;
  if (raw_wt_id.length > 0) {
    wt_id = raw_wt_id;
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, base_no_json);
    const _p = "-";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, wt_idx);
    wt_id = _string_builder.val;
  }
  const raw_wt_title = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(wt_rec, new _M0TPB5ArrayGsE(["title", "displayName", "name", "branch"], 4));
  const wt_title = raw_wt_title.length > 0 ? raw_wt_title : wt_id;
  let project = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(wt_rec, "project")), new _M0TPB5ArrayGsE(["name"], 1));
  if (project.length === 0) {
    project = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(wt_rec, new _M0TPB5ArrayGsE(["repoName", "repo", "project", "repository"], 4));
  }
  if (project.length === 0) {
    project = fallback_project;
  }
  const dir_parent = _M0FP37xmatrix13protocol__mbt17workspace__import25ensure__workspace__folder("orca", folder_by_lower, drafts, dir);
  const parent_source_key = _M0FP37xmatrix13protocol__mbt17workspace__import24ensure__workspace__group("orca", group_keys, drafts, project, dir_parent);
  const sections = new _M0TPB5ArrayGsE([], 0);
  const meta = new _M0TPB5ArrayGsE([], 0);
  const branch = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(wt_rec, new _M0TPB5ArrayGsE(["branch"], 1));
  const base_branch = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(wt_rec, new _M0TPB5ArrayGsE(["baseBranch", "base_branch"], 2));
  const wt_path = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(wt_rec, new _M0TPB5ArrayGsE(["path", "worktreePath", "rootPath"], 3));
  const status = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(wt_rec, new _M0TPB5ArrayGsE(["status", "state"], 2));
  let pr_url = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(wt_rec, new _M0TPB5ArrayGsE(["prUrl", "pr_url"], 2));
  if (pr_url.length === 0) {
    pr_url = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(wt_rec, "pr")), new _M0TPB5ArrayGsE(["url"], 1));
  }
  if (branch.length > 0) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "- **Branch**: `";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, branch);
    const _p$2 = "`";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPC15array5Array4pushGlE(meta, _string_builder.val);
  }
  if (base_branch.length > 0) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "- **Base branch**: `";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, base_branch);
    const _p$2 = "`";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPC15array5Array4pushGlE(meta, _string_builder.val);
  }
  if (wt_path.length > 0) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "- **Path**: `";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, wt_path);
    const _p$2 = "`";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPC15array5Array4pushGlE(meta, _string_builder.val);
  }
  if (status.length > 0) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "- **Status**: ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, status);
    _M0MPC15array5Array4pushGlE(meta, _string_builder.val);
  }
  if (pr_url.length > 0) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "- **PR**: ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, pr_url);
    _M0MPC15array5Array4pushGlE(meta, _string_builder.val);
  }
  if (meta.len > 0) {
    _M0MPC15array5Array4pushGlE(sections, _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(meta, "\n"));
  }
  const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(wt_rec, "diffComments"));
  let review_comments;
  if (_bind === undefined) {
    const _bind$2 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(wt_rec, "reviewComments"));
    if (_bind$2 === undefined) {
      const _bind$3 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(wt_rec, "comments"));
      if (_bind$3 === undefined) {
        review_comments = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      } else {
        const _Some = _bind$3;
        review_comments = _Some;
      }
    } else {
      const _Some = _bind$2;
      review_comments = _Some;
    }
  } else {
    const _Some = _bind;
    review_comments = _Some;
  }
  if (review_comments.len > 0) {
    const comment_blocks = new _M0TPB5ArrayGsE(["## Review notes"], 1);
    const _bind$2 = review_comments.len;
    const _bind$3 = review_comments.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const c_raw = _bind$3[_];
        _L: {
          const _bind$4 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(c_raw);
          let c;
          if (_bind$4 === undefined) {
            break _L;
          } else {
            const _Some = _bind$4;
            c = _Some;
          }
          const file_ref = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(c, new _M0TPB5ArrayGsE(["file", "path", "filePath"], 3));
          const line_ref = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(c, new _M0TPB5ArrayGsE(["line", "lineRange", "startLine"], 3));
          let author = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(c, "author")), new _M0TPB5ArrayGsE(["name"], 1));
          if (author.length === 0) {
            author = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(c, new _M0TPB5ArrayGsE(["author", "sender"], 2));
          }
          if (author.length === 0) {
            author = "Reviewer";
          }
          const body = _M0FP37xmatrix13protocol__mbt17workspace__import22extract__text__content(_M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(c, new _M0TPB5ArrayGsE(["body", "comment", "text", "content"], 4)));
          let loc;
          if (file_ref.length > 0) {
            if (line_ref.length > 0) {
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p = " `";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, file_ref);
              const _p$2 = ":";
              _string_builder.val = `${_string_builder.val}${_p$2}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, line_ref);
              const _p$3 = "`";
              _string_builder.val = `${_string_builder.val}${_p$3}`;
              loc = _string_builder.val;
            } else {
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p = " `";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, file_ref);
              const _p$2 = "`";
              _string_builder.val = `${_string_builder.val}${_p$2}`;
              loc = _string_builder.val;
            }
          } else {
            loc = "";
          }
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "- **";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, author);
          const _p$2 = "**";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, loc);
          const _p$3 = ": ";
          _string_builder.val = `${_string_builder.val}${_p$3}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, body);
          _M0MPC15array5Array4pushGlE(comment_blocks, _string_builder.val);
          const _bind$5 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(c, "replies"));
          if (_bind$5 === undefined) {
          } else {
            const _Some = _bind$5;
            const _replies = _Some;
            const _bind$6 = _replies.len;
            const _bind$7 = _replies.buf;
            let _tmp$2 = 0;
            while (true) {
              const _$2 = _tmp$2;
              if (_$2 < _bind$6) {
                const r_raw = _bind$7[_$2];
                const _bind$8 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(r_raw);
                if (_bind$8 === undefined) {
                } else {
                  const _Some$2 = _bind$8;
                  const _r = _Some$2;
                  let r_author = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(_r, "author")), new _M0TPB5ArrayGsE(["name"], 1));
                  if (r_author.length === 0) {
                    r_author = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_r, new _M0TPB5ArrayGsE(["author", "sender"], 2));
                  }
                  if (r_author.length === 0) {
                    r_author = "Reply";
                  }
                  const r_body = _M0FP37xmatrix13protocol__mbt17workspace__import22extract__text__content(_M0FP37xmatrix13protocol__mbt17workspace__import20json__first__present(_r, new _M0TPB5ArrayGsE(["body", "text", "content"], 3)));
                  const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                  const _p$4 = "  - **";
                  _string_builder$2.val = `${_string_builder$2.val}${_p$4}`;
                  _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, r_author);
                  const _p$5 = "**: ";
                  _string_builder$2.val = `${_string_builder$2.val}${_p$5}`;
                  _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, r_body);
                  _M0MPC15array5Array4pushGlE(comment_blocks, _string_builder$2.val);
                }
                _tmp$2 = _$2 + 1 | 0;
                continue;
              } else {
                break;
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
    _M0MPC15array5Array4pushGlE(sections, _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(comment_blocks, "\n"));
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(wt_rec, "messages"));
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _msgs = _Some;
    if (_msgs.len > 0) {
      _M0MPC15array5Array4pushGlE(sections, `## Conversation\n\n${_M0FP37xmatrix13protocol__mbt17workspace__import36render__threaded__timeline__markdown(_M0FP37xmatrix13protocol__mbt17workspace__import25normalize__raft__messages(_msgs, dir, lookup))}`);
    }
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(wt_rec, "entries"));
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _ents = _Some;
    if (_ents.len > 0) {
      _M0MPC15array5Array4pushGlE(sections, `## Entries\n\n${_M0FP37xmatrix13protocol__mbt17workspace__import30render__orca__ordered__entries(_ents, _M0FP37xmatrix13protocol__mbt17workspace__import14json__is__true(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(wt_rec, "limited")), dir, lookup)}`);
    }
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(wt_rec, "conversations"));
  let nested_convs;
  if (_bind$4 === undefined) {
    const _bind$5 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(wt_rec, "sessions"));
    if (_bind$5 === undefined) {
      nested_convs = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(wt_rec, "threads"));
    } else {
      const _Some = _bind$5;
      const _arr = _Some;
      nested_convs = _arr;
    }
  } else {
    const _Some = _bind$4;
    const _arr = _Some;
    nested_convs = _arr;
  }
  _L: {
    _L$2: {
      if (sections.len > 0) {
        break _L$2;
      } else {
        if (nested_convs === undefined) {
          break _L$2;
        }
      }
      break _L;
    }
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "orca:worktree:";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, wt_id);
    const _p$2 = ":";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, wt_idx);
    const _tmp = _string_builder.val;
    const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, dir_prefix);
    _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, wt_id);
    const _p$3 = ".md";
    _string_builder$2.val = `${_string_builder$2.val}${_p$3}`;
    _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_tmp, parent_source_key, _string_builder$2.val, wt_title, _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(sections, "\n\n"), "page", new _M0TPB5ArrayGsE([], 0)));
  }
  if (nested_convs === undefined) {
    return;
  } else {
    const _Some = nested_convs;
    const _convs = _Some;
    const nested_proj = project.length > 0 ? project : wt_title;
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "wt-";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, wt_idx);
    _M0FP37xmatrix13protocol__mbt17workspace__import24parse__orca__export__mbtN26ingest__conversation__listS6312(_env$2, _convs, nested_proj, _string_builder.val);
    return;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24parse__orca__export__mbt(files, default_workspace_name) {
  const warnings = new _M0TPB5ArrayGsE([], 0);
  const lookup = _M0FP37xmatrix13protocol__mbt17workspace__import20build__asset__lookup(files);
  const drafts = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import9DraftPageE([], 0);
  const _bind = [];
  const folder_by_lower = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const group_keys = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$2, 0, 0), undefined);
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17workspace__import25sorted__json__text__files(files);
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$4) {
      const json_pair = _bind$5[_];
      const clean = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(json_pair._0);
      const dir = _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(clean);
      let dir_prefix;
      if (dir.length > 0) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, dir);
        const _p = "/";
        _string_builder.val = `${_string_builder.val}${_p}`;
        dir_prefix = _string_builder.val;
      } else {
        dir_prefix = "";
      }
      const parsed_items = _M0FP37xmatrix13protocol__mbt17workspace__import22parse__json__or__jsonl(json_pair._1);
      const _env = { _0: folder_by_lower, _1: dir_prefix, _2: dir, _3: clean, _4: group_keys, _5: warnings, _6: lookup, _7: drafts };
      const _env$2 = { _0: _env, _1: folder_by_lower, _2: dir_prefix, _3: dir, _4: clean, _5: group_keys, _6: lookup, _7: drafts };
      const _env$3 = { _0: _env$2, _1: folder_by_lower, _2: dir_prefix, _3: dir, _4: clean, _5: group_keys, _6: lookup, _7: drafts };
      const unwrapped_items = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
      const _bind$6 = parsed_items.len;
      const _bind$7 = parsed_items.buf;
      let _tmp$2 = 0;
      while (true) {
        const _$2 = _tmp$2;
        if (_$2 < _bind$6) {
          const raw_item = _bind$7[_$2];
          _L: {
            const _bind$8 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(raw_item);
            let item_rec;
            if (_bind$8 === undefined) {
              break _L;
            } else {
              const _Some = _bind$8;
              item_rec = _Some;
            }
            if (_M0FP37xmatrix13protocol__mbt17workspace__import15json__is__false(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(item_rec, "ok"))) {
              let err_msg = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(item_rec, "error")), new _M0TPB5ArrayGsE(["message"], 1));
              if (err_msg.length === 0) {
                err_msg = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(item_rec, new _M0TPB5ArrayGsE(["error"], 1));
              }
              if (err_msg.length > 0) {
                const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p = "Skipped failed Orca command output in \"";
                _string_builder.val = `${_string_builder.val}${_p}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder, clean);
                const _p$2 = "\": ";
                _string_builder.val = `${_string_builder.val}${_p$2}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder, err_msg);
                _M0MPC15array5Array4pushGlE(warnings, _string_builder.val);
              }
              break _L;
            }
            if (_M0FP37xmatrix13protocol__mbt17workspace__import14json__is__true(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(item_rec, "ok")) && _M0MPB3Map8containsGsRPC14json4JsonE(item_rec, "result")) {
              const res_val = _M0FP37xmatrix13protocol__mbt17workspace__import9json__get(item_rec, "result");
              const _bind$9 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(res_val);
              if (_bind$9 === undefined) {
                const _bind$10 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(res_val);
                if (_bind$10 === undefined) {
                } else {
                  const _Some = _bind$10;
                  const _res_rec = _Some;
                  _M0MPC15array5Array4pushGlE(unwrapped_items, _res_rec);
                }
              } else {
                const _Some = _bind$9;
                const _sub_arr = _Some;
                const _bind$10 = _sub_arr.len;
                const _bind$11 = _sub_arr.buf;
                let _tmp$3 = 0;
                while (true) {
                  const _$3 = _tmp$3;
                  if (_$3 < _bind$10) {
                    const sub = _bind$11[_$3];
                    const _bind$12 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(sub);
                    if (_bind$12 === undefined) {
                    } else {
                      const _Some$2 = _bind$12;
                      const _sub_rec = _Some$2;
                      _M0MPC15array5Array4pushGlE(unwrapped_items, _sub_rec);
                    }
                    _tmp$3 = _$3 + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
              }
              break _L;
            }
            _M0MPC15array5Array4pushGlE(unwrapped_items, item_rec);
            break _L;
          }
          _tmp$2 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let _tmp$3 = 0;
      while (true) {
        const idx = _tmp$3;
        if (idx < unwrapped_items.len) {
          if (idx < 0 || idx >= unwrapped_items.len) {
            $panic();
          }
          const rec = unwrapped_items.buf[idx];
          let handled = false;
          let container_project = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(_M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "project")), new _M0TPB5ArrayGsE(["name"], 1));
          if (container_project.length === 0) {
            container_project = _M0FP37xmatrix13protocol__mbt17workspace__import13first__string(rec, new _M0TPB5ArrayGsE(["project", "repoName", "repo", "repository", "worktree"], 5));
          }
          const _bind$8 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "entries"));
          if (_bind$8 === undefined) {
          } else {
            handled = true;
            _M0FP37xmatrix13protocol__mbt17workspace__import24parse__orca__export__mbtN27ingest__agent__read__resultS6311(_env, rec, idx, container_project);
          }
          const _bind$9 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "worktrees"));
          if (_bind$9 === undefined) {
          } else {
            const _Some = _bind$9;
            const _wts = _Some;
            handled = true;
            let _tmp$4 = 0;
            while (true) {
              const w = _tmp$4;
              if (w < _wts.len) {
                if (w < 0 || w >= _wts.len) {
                  $panic();
                }
                const _bind$10 = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_wts.buf[w]);
                if (_bind$10 === undefined) {
                } else {
                  const _Some$2 = _bind$10;
                  const _wt = _Some$2;
                  _M0FP37xmatrix13protocol__mbt17workspace__import24parse__orca__export__mbtN16ingest__worktreeS6313(_env$3, _wt, (Math.imul(idx, 100) | 0) + w | 0, container_project);
                }
                _tmp$4 = w + 1 | 0;
                continue;
              } else {
                break;
              }
            }
          }
          const explicit_wt = _M0FP37xmatrix13protocol__mbt17workspace__import16as__json__object(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "worktree"));
          let is_top_level_wt;
          if (explicit_wt === undefined) {
            const _bind$10 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "worktrees"));
            if (_bind$10 === undefined) {
              const _bind$11 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "entries"));
              is_top_level_wt = _bind$11 === undefined ? _M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "branch")) || (_M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "diffComments")) || (_M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "reviewComments")) || (_M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "worktreePath")) || _M0FP37xmatrix13protocol__mbt17workspace__import16json__is__truthy(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "rootPath"))))) : false;
            } else {
              is_top_level_wt = false;
            }
          } else {
            is_top_level_wt = false;
          }
          if (explicit_wt === undefined) {
            if (is_top_level_wt) {
              handled = true;
              _M0FP37xmatrix13protocol__mbt17workspace__import24parse__orca__export__mbtN16ingest__worktreeS6313(_env$3, rec, idx, container_project);
            }
          } else {
            const _Some = explicit_wt;
            const _ewt = _Some;
            handled = true;
            _M0FP37xmatrix13protocol__mbt17workspace__import24parse__orca__export__mbtN16ingest__worktreeS6313(_env$3, _ewt, idx, container_project);
          }
          if (!is_top_level_wt) {
            const _bind$10 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "conversations"));
            let list_opt;
            if (_bind$10 === undefined) {
              const _bind$11 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "sessions"));
              if (_bind$11 === undefined) {
                list_opt = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "threads"));
              } else {
                const _Some = _bind$11;
                const _arr = _Some;
                list_opt = _arr;
              }
            } else {
              const _Some = _bind$10;
              const _arr = _Some;
              list_opt = _arr;
            }
            if (list_opt === undefined) {
            } else {
              const _Some = list_opt;
              const _list = _Some;
              handled = true;
              const _tmp$4 = container_project;
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p = "c-";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGiE(_string_builder, idx);
              _M0FP37xmatrix13protocol__mbt17workspace__import24parse__orca__export__mbtN26ingest__conversation__listS6312(_env$2, _list, _tmp$4, _string_builder.val);
            }
          }
          if (!handled) {
            _L: {
              _L$2: {
                const _bind$10 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "messages"));
                if (_bind$10 === undefined) {
                  const _bind$11 = _M0FP37xmatrix13protocol__mbt17workspace__import15as__json__array(_M0FP37xmatrix13protocol__mbt17workspace__import9json__get(rec, "turns"));
                  if (_bind$11 === undefined) {
                  } else {
                    break _L$2;
                  }
                } else {
                  break _L$2;
                }
                break _L;
              }
              const _tmp$4 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(rec)], 1);
              const _tmp$5 = container_project;
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p = "single-";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGiE(_string_builder, idx);
              _M0FP37xmatrix13protocol__mbt17workspace__import24parse__orca__export__mbtN26ingest__conversation__listS6312(_env$2, _tmp$4, _tmp$5, _string_builder.val);
            }
          }
          _tmp$3 = idx + 1 | 0;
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
  _M0FP37xmatrix13protocol__mbt17workspace__import34append__markdown__files__as__pages("orca", files, drafts, folder_by_lower);
  return _M0FP37xmatrix13protocol__mbt17workspace__import27finalize__workspace__import("orca", default_workspace_name, drafts, lookup.asset_paths, warnings);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24is__knowledge__skip__dir(seg) {
  return seg === ".obsidian" || (seg === ".trash" || (seg === ".git" || (seg === "__MACOSX" || (seg === "node_modules" || seg === ".DS_Store"))));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import25visible__knowledge__files(files) {
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import25MbtWorkspaceImportRawFileE([], 0);
  const _bind = files.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const f = files[_];
      _L: {
        const clean = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(f.path);
        if (clean.length === 0) {
          break _L;
        }
        let skip = false;
        const _bind$2 = _M0FP37xmatrix13protocol__mbt17workspace__import11split__char(clean, 47);
        const _bind$3 = _bind$2.len;
        const _bind$4 = _bind$2.buf;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$3) {
            const seg = _bind$4[_$2];
            if (_M0FP37xmatrix13protocol__mbt17workspace__import24is__knowledge__skip__dir(seg)) {
              skip = true;
              break;
            }
            _tmp$2 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (!skip) {
          _M0MPC15array5Array4pushGlE(out, new _M0TP37xmatrix13protocol__mbt17workspace__import25MbtWorkspaceImportRawFile(clean, f.text, f.bytes));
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
function _M0FP37xmatrix13protocol__mbt17workspace__import33extract__markdown__image__targets(body) {
  const targets = new _M0TPB5ArrayGsE([], 0);
  const len = body.length;
  let cursor = 0;
  while (true) {
    if (cursor < len) {
      const start = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(body, "![", cursor);
      if (start < 0) {
        break;
      }
      let alt_pos = start + 2 | 0;
      let close_bracket = -1;
      while (true) {
        if (alt_pos < len) {
          const _p = alt_pos;
          const ch = _p >>> 0 < body.length ? body.charCodeAt(_p) : $oob();
          if (ch === 93) {
            close_bracket = alt_pos;
            break;
          }
          if (ch === 91) {
            break;
          }
          alt_pos = alt_pos + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (close_bracket < 0) {
        cursor = alt_pos < len ? alt_pos : len;
        continue;
      }
      let _tmp;
      if ((close_bracket + 1 | 0) >= len) {
        _tmp = true;
      } else {
        const _p = close_bracket + 1 | 0;
        _tmp = (_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) !== 40;
      }
      if (_tmp) {
        cursor = close_bracket + 1 | 0;
        continue;
      }
      const url_start = close_bracket + 2 | 0;
      let url_end = url_start;
      while (true) {
        if (url_end < len) {
          const _p = url_end;
          const ch = _p >>> 0 < body.length ? body.charCodeAt(_p) : $oob();
          if (ch === 41 || (ch === 32 || (ch === 9 || (ch === 10 || (ch === 13 || ch === 12))))) {
            break;
          }
          url_end = url_end + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let _tmp$2;
      if (url_end > url_start) {
        let _tmp$3;
        if (url_end < len) {
          const _p = url_end;
          _tmp$3 = (_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 41;
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        _M0MPC15array5Array4pushGlE(targets, _M0FP37xmatrix13protocol__mbt17workspace__import6substr(body, url_start, url_end));
        cursor = url_end + 1 | 0;
      } else {
        cursor = url_end > url_start ? url_end : url_start;
      }
      continue;
    } else {
      break;
    }
  }
  return targets;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import25finish__knowledge__import(workspace_name, drafts, asset_paths, binaries, warnings) {
  const pages = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE([], 0);
  const _bind = drafts.len;
  const _bind$2 = drafts.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const page = _bind$2[_];
      const lower_aliases = new _M0TPB5ArrayGsE([], 0);
      const _bind$3 = page.alias_paths;
      const _bind$4 = _bind$3.len;
      const _bind$5 = _bind$3.buf;
      let _tmp$2 = 0;
      while (true) {
        const _$2 = _tmp$2;
        if (_$2 < _bind$4) {
          const a = _bind$5[_$2];
          _M0MPC15array5Array4pushGlE(lower_aliases, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(a));
          _tmp$2 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _tmp$3 = page.source_key;
      const _tmp$4 = page.parent_source_key;
      const _tmp$5 = page.export_path;
      const _tmp$6 = page.title;
      const _tmp$7 = page.raw_body;
      const _tmp$8 = page.source_kind;
      const _bind$6 = _M0FP37xmatrix13protocol__mbt17workspace__import22dedup__preserve__order(lower_aliases);
      _M0MPC15array5Array4pushGlE(pages, new _M0TP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPage(_tmp$3, _tmp$4, _tmp$5, _tmp$6, _tmp$7, _tmp$8, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(new _M0TPB9ArrayViewGsE(_bind$6.buf, 0, _bind$6.len))));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const trimmed_ws = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(workspace_name);
  const _tmp$2 = trimmed_ws.length > 0 ? trimmed_ws : "Imported workspace";
  const _tmp$3 = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(pages.buf, 0, pages.len));
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17workspace__import22dedup__preserve__order(asset_paths);
  return new _M0TP37xmatrix13protocol__mbt17workspace__import24MbtWorkspaceImportResult(_tmp$2, _tmp$3, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(new _M0TPB9ArrayViewGsE(_bind$3.buf, 0, _bind$3.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17workspace__import24MbtWorkspaceImportBinaryE(binaries.buf, 0, binaries.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(new _M0TPB9ArrayViewGsE(warnings.buf, 0, warnings.len)));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import29parse__frontmatter__knowledge(text) {
  if (!_M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(text, "---\n") && !_M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(text, "---\r\n")) {
    return { _0: undefined, _1: text };
  }
  const end = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(text, "\n---", 3);
  if (end < 0) {
    return { _0: undefined, _1: text };
  }
  const yaml = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, 4, end);
  const title = _M0FP37xmatrix13protocol__mbt17workspace__import32extract__frontmatter__title__opt(yaml);
  let rest = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(text, end + 4 | 0);
  if (_M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(rest, "\r\n")) {
    rest = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(rest, 2);
  } else {
    if (_M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(rest, "\n")) {
      rest = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(rest, 1);
    }
  }
  return { _0: title, _1: rest };
}
function _M0FP37xmatrix13protocol__mbt17workspace__import15trim__start__js(s) {
  const len = s.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      const _p = i;
      _tmp = _M0FP37xmatrix13protocol__mbt17workspace__import10is__js__ws(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
  return i === 0 ? s : _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, i, len);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import26prefer__frontmatter__title(title, body) {
  let fm_title;
  if (title === undefined) {
    return body;
  } else {
    const _Some = title;
    const _t = _Some;
    if (_t.length > 0) {
      fm_title = _t;
    } else {
      return body;
    }
  }
  const trimmed = _M0FP37xmatrix13protocol__mbt17workspace__import15trim__start__js(body);
  if (trimmed.length < 2 || ((0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob()) !== 35 || (1 >>> 0 < trimmed.length ? trimmed.charCodeAt(1) : $oob()) !== 32 && (1 >>> 0 < trimmed.length ? trimmed.charCodeAt(1) : $oob()) !== 9)) {
    return body;
  }
  const nl = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(trimmed, 10, 0);
  let first_line = nl < 0 ? trimmed : _M0FP37xmatrix13protocol__mbt17workspace__import6substr(trimmed, 0, nl);
  if (_M0FP37xmatrix13protocol__mbt17workspace__import15ends__with__str(first_line, "\r")) {
    first_line = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(first_line, 0, first_line.length - 1 | 0);
  }
  const h1_text = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(first_line, 1));
  if (h1_text.length === 0 || h1_text === _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(fm_title)) {
    return body;
  }
  const rest = nl < 0 ? "" : _M0FP37xmatrix13protocol__mbt17workspace__import15trim__start__js(_M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(trimmed, nl + 1 | 0));
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _p = "## ";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, h1_text);
  const _p$2 = "\n\n";
  _string_builder.val = `${_string_builder.val}${_p$2}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, rest);
  return _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_string_builder.val);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import30strip__last__ext__in__basename(path) {
  const slash = _M0FP37xmatrix13protocol__mbt17workspace__import21last__index__of__char(path, 47);
  const dot = _M0FP37xmatrix13protocol__mbt17workspace__import21last__index__of__char(path, 46);
  return dot > slash && (dot + 1 | 0) < path.length ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(path, 0, dot) : path;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import11stem__title(path) {
  const base = _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(path);
  const dot = _M0FP37xmatrix13protocol__mbt17workspace__import21last__index__of__char(base, 46);
  const stripped = dot >= 0 && (dot + 1 | 0) < base.length ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(base, 0, dot) : base;
  return _M0FP37xmatrix13protocol__mbt17workspace__import17replace__all__str(stripped, "+", " ");
}
function _M0FP37xmatrix13protocol__mbt17workspace__import21slash__segment__count(path) {
  let count = 1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < path.length) {
      if ((i >>> 0 < path.length ? path.charCodeAt(i) : $oob()) === 47) {
        count = count + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return count;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import14remember__path(index, key, path) {
  const _bind = _M0MPB3Map3getGssE(index, key);
  if (_bind === undefined) {
    _M0MPB3Map3setGssE(index, key, path);
    return;
  } else {
    const _Some = _bind;
    const _current = _Some;
    const p_segs = _M0FP37xmatrix13protocol__mbt17workspace__import21slash__segment__count(path);
    const c_segs = _M0FP37xmatrix13protocol__mbt17workspace__import21slash__segment__count(_current);
    if (p_segs < c_segs || p_segs === c_segs && _M0IP016_24default__implPB7Compare2ltGsE(path, _current)) {
      _M0MPB3Map3setGssE(index, key, path);
      return;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import19resolve__by__suffix(index, key) {
  const suffix = `/${key}`;
  let best = undefined;
  const _it = _M0MPB3Map5iter2GssE(index);
  while (true) {
    const _bind = _M0MPB5Iter24nextGssE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _candidate = _x._0;
      const _path = _x._1;
      if (!(_candidate === key) && !_M0FP37xmatrix13protocol__mbt17workspace__import15ends__with__str(_candidate, suffix)) {
        continue;
      }
      const _bind$2 = best;
      if (_bind$2 === undefined) {
        best = _path;
      } else {
        const _Some$2 = _bind$2;
        const _b = _Some$2;
        if (_M0FP37xmatrix13protocol__mbt17workspace__import21slash__segment__count(_path) < _M0FP37xmatrix13protocol__mbt17workspace__import21slash__segment__count(_b)) {
          best = _path;
        }
      }
      continue;
    }
  }
  return best;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import21resolve__local__first(index, from_dir, key) {
  let dir = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(from_dir);
  while (true) {
    if (dir.length > 0) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, dir);
      const _p = "/";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, key);
      const _bind = _M0MPB3Map3getGssE(index, _string_builder.val);
      if (_bind === undefined) {
      } else {
        const _Some = _bind;
        const _hit = _Some;
        return _hit;
      }
      const slash = _M0FP37xmatrix13protocol__mbt17workspace__import21last__index__of__char(dir, 47);
      dir = slash >= 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(dir, 0, slash) : "";
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import22is__all__ascii__digits(s) {
  if (s.length === 0) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < s.length) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c < 48 || c > 57) {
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
function _M0FP37xmatrix13protocol__mbt17workspace__import25is__knowledge__image__ext(path) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".png") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".jpg") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".jpeg") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".gif") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".webp") || _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".svg")))));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import17relative__to__dot(from_dir, target_path) {
  const from_parts = from_dir.length > 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import11split__char(from_dir, 47) : new _M0TPB5ArrayGsE([], 0);
  const to_parts = _M0FP37xmatrix13protocol__mbt17workspace__import26non__empty__path__segments(target_path);
  let shared = 0;
  while (true) {
    let _tmp;
    if (shared < from_parts.len) {
      let _tmp$2;
      if (shared < to_parts.len) {
        const _bind = shared;
        if (_bind < 0 || _bind >= from_parts.len) {
          $panic();
        }
        const _tmp$3 = from_parts.buf[_bind];
        const _bind$2 = shared;
        if (_bind$2 < 0 || _bind$2 >= to_parts.len) {
          $panic();
        }
        _tmp$2 = _tmp$3 === to_parts.buf[_bind$2];
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      shared = shared + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const rel_parts = new _M0TPB5ArrayGsE([], 0);
  let _tmp = shared;
  while (true) {
    const i = _tmp;
    if (i < from_parts.len) {
      _M0MPC15array5Array4pushGlE(rel_parts, "..");
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = shared;
  while (true) {
    const i = _tmp$2;
    if (i < to_parts.len) {
      if (i < 0 || i >= to_parts.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGlE(rel_parts, to_parts.buf[i]);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const rel = _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(rel_parts, "/");
  return rel.length > 0 ? rel : ".";
}
function _M0FP37xmatrix13protocol__mbt17workspace__import18rewrite__wikilinks(body, note_by_stem, from_file) {
  if (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(body, "[[")) {
    return body;
  }
  const from_dir = _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(from_file);
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  const len = body.length;
  while (true) {
    if (cursor < len) {
      const open = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(body, "[[", cursor);
      if (open < 0) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(body, cursor);
        buf.val = `${buf.val}${_p}`;
        break;
      }
      let is_embed;
      if (open > cursor) {
        const _p = open - 1 | 0;
        is_embed = (_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 33;
      } else {
        is_embed = false;
      }
      const token_start = is_embed ? open - 1 | 0 : open;
      const first_close = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(body, 93, open + 2 | 0);
      if (first_close < 0) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(body, cursor);
        buf.val = `${buf.val}${_p}`;
        break;
      }
      let _tmp;
      if ((first_close + 1 | 0) >= len) {
        _tmp = true;
      } else {
        const _p = first_close + 1 | 0;
        _tmp = (_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) !== 93;
      }
      if (_tmp) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(body, cursor, first_close + 1 | 0);
        buf.val = `${buf.val}${_p}`;
        cursor = first_close + 1 | 0;
        continue;
      }
      const inner = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(body, open + 2 | 0, first_close);
      const pipe_idx = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(inner, 124, 0);
      const target_and_heading = pipe_idx >= 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(inner, 0, pipe_idx) : inner;
      const alias_opt = pipe_idx >= 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(inner, pipe_idx + 1 | 0) : undefined;
      const hash_idx = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(target_and_heading, 35, 0);
      const target = hash_idx >= 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(target_and_heading, 0, hash_idx) : target_and_heading;
      const heading_opt = hash_idx >= 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(target_and_heading, hash_idx + 1 | 0) : undefined;
      if (target.length === 0) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(body, cursor, first_close + 2 | 0);
        buf.val = `${buf.val}${_p}`;
        cursor = first_close + 2 | 0;
        continue;
      }
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(body, cursor, token_start);
      buf.val = `${buf.val}${_p}`;
      const raw = _M0FP37xmatrix13protocol__mbt17workspace__import17replace__all__str(_M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(target), "\\", "/");
      let sized;
      if (alias_opt === undefined) {
        sized = false;
      } else {
        const _Some = alias_opt;
        const _a = _Some;
        sized = is_embed && _M0FP37xmatrix13protocol__mbt17workspace__import22is__all__ascii__digits(_M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_a));
      }
      const file_label = _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(raw);
      let label;
      if (sized) {
        label = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(file_label);
      } else {
        if (alias_opt === undefined) {
          label = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(file_label);
        } else {
          const _Some = alias_opt;
          const _a = _Some;
          const ta = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_a);
          label = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(ta.length > 0 ? ta : file_label);
        }
      }
      const key = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(raw);
      const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import21resolve__local__first(note_by_stem, from_dir, key);
      let resolved_opt;
      if (_bind === undefined) {
        const _bind$2 = _M0MPB3Map3getGssE(note_by_stem, key);
        if (_bind$2 === undefined) {
          const _bind$3 = _M0FP37xmatrix13protocol__mbt17workspace__import19resolve__by__suffix(note_by_stem, key);
          if (_bind$3 === undefined) {
            resolved_opt = _M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(raw, "/") ? undefined : _M0MPB3Map3getGssE(note_by_stem, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import11stem__title(key)));
          } else {
            const _Some = _bind$3;
            const _h = _Some;
            resolved_opt = _h;
          }
        } else {
          const _Some = _bind$2;
          const _h = _Some;
          resolved_opt = _h;
        }
      } else {
        const _Some = _bind;
        const _h = _Some;
        resolved_opt = _h;
      }
      let path;
      if (resolved_opt === undefined) {
        path = raw;
      } else {
        const _Some = resolved_opt;
        const _abs_p = _Some;
        path = _M0FP37xmatrix13protocol__mbt17workspace__import17relative__to__dot(from_dir, _abs_p);
      }
      let anchor;
      if (heading_opt === undefined) {
        anchor = "";
      } else {
        const _Some = heading_opt;
        const _h = _Some;
        const th = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_h);
        anchor = th.length > 0 ? `#${_M0FP37xmatrix13protocol__mbt17workspace__import17replace__all__str(th, " ", "%20")}` : "";
      }
      if (is_embed && _M0FP37xmatrix13protocol__mbt17workspace__import25is__knowledge__image__ext(raw)) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p$2 = "![";
        _string_builder.val = `${_string_builder.val}${_p$2}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, label);
        const _p$3 = "](";
        _string_builder.val = `${_string_builder.val}${_p$3}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, path);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, anchor);
        const _p$4 = ")";
        _string_builder.val = `${_string_builder.val}${_p$4}`;
        const _p$5 = _string_builder.val;
        buf.val = `${buf.val}${_p$5}`;
      } else {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p$2 = "[";
        _string_builder.val = `${_string_builder.val}${_p$2}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, label);
        const _p$3 = "](";
        _string_builder.val = `${_string_builder.val}${_p$3}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, path);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, anchor);
        const _p$4 = ")";
        _string_builder.val = `${_string_builder.val}${_p$4}`;
        const _p$5 = _string_builder.val;
        buf.val = `${buf.val}${_p$5}`;
      }
      cursor = first_close + 2 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import26ensure__knowledge__folders(prefix, drafts, by_path, dir) {
  if (dir.length === 0) {
    return undefined;
  }
  const lower_dir = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(dir);
  const _bind = _M0MPB3Map3getGssE(by_path, lower_dir);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _existing = _Some;
    return _existing;
  }
  const parent = _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(dir);
  const parent_key = parent.length > 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import26ensure__knowledge__folders(prefix, drafts, by_path, parent) : undefined;
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, prefix);
  const _p = "folder:";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, dir);
  const source_key = _string_builder.val;
  _M0MPB3Map3setGssE(by_path, lower_dir, source_key);
  _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(source_key, parent_key, dir, _M0FP37xmatrix13protocol__mbt17workspace__import11stem__title(dir), "", "folder", new _M0TPB5ArrayGsE([dir], 1)));
  return source_key;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import15hex__digit__val(c) {
  return c >= 48 && c <= 57 ? c - 48 | 0 : c >= 65 && c <= 70 ? (c - 65 | 0) + 10 | 0 : c >= 97 && c <= 102 ? (c - 97 | 0) + 10 | 0 : -1;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import23write__codepoint__utf16(buf, code) {
  if (code >= 55296 && code <= 57343) {
    _M0IPB13StringBuilderPB6Logger11write__char(buf, 65533);
    return;
  } else {
    if (code >= 0 && code <= 1114111) {
      _M0IPB13StringBuilderPB6Logger11write__char(buf, code);
      return;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(text) {
  if (_M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(text, 38, 0) < 0) {
    return text;
  }
  const len = text.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      if ((_p >>> 0 < text.length ? text.charCodeAt(_p) : $oob()) !== 38) {
        i = i + 1 | 0;
        continue;
      }
      if ((i + 2 | 0) >= len) {
        break;
      }
      const _p$2 = i + 1 | 0;
      const c1 = _p$2 >>> 0 < text.length ? text.charCodeAt(_p$2) : $oob();
      if (c1 === 35) {
        const _p$3 = i + 2 | 0;
        const c2 = _p$3 >>> 0 < text.length ? text.charCodeAt(_p$3) : $oob();
        if ((c2 === 120 || c2 === 88) && (i + 3 | 0) < len) {
          let p = i + 3 | 0;
          let acc = 0;
          let digits = 0;
          while (true) {
            if (p < len) {
              const _p$4 = p;
              const hv = _M0FP37xmatrix13protocol__mbt17workspace__import15hex__digit__val(_p$4 >>> 0 < text.length ? text.charCodeAt(_p$4) : $oob());
              if (hv < 0) {
                break;
              }
              acc = acc > 1114112 ? 1114113 : (Math.imul(acc, 16) | 0) + hv | 0;
              digits = digits + 1 | 0;
              p = p + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          let _tmp;
          if (digits > 0) {
            let _tmp$2;
            if (p < len) {
              const _p$4 = p;
              _tmp$2 = (_p$4 >>> 0 < text.length ? text.charCodeAt(_p$4) : $oob()) === 59;
            } else {
              _tmp$2 = false;
            }
            _tmp = _tmp$2;
          } else {
            _tmp = false;
          }
          if (_tmp) {
            if (i > cursor) {
              const _p$4 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, cursor, i);
              buf.val = `${buf.val}${_p$4}`;
            }
            if (acc <= 1114111) {
              _M0FP37xmatrix13protocol__mbt17workspace__import23write__codepoint__utf16(buf, acc);
            } else {
              const _p$4 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, i, p + 1 | 0);
              buf.val = `${buf.val}${_p$4}`;
            }
            cursor = p + 1 | 0;
            i = cursor;
            continue;
          }
        } else {
          let p = i + 2 | 0;
          let acc = 0;
          let digits = 0;
          while (true) {
            if (p < len) {
              const _p$4 = p;
              const dc = _p$4 >>> 0 < text.length ? text.charCodeAt(_p$4) : $oob();
              if (dc < 48 || dc > 57) {
                break;
              }
              acc = acc > 1114112 ? 1114113 : (Math.imul(acc, 10) | 0) + (dc - 48 | 0) | 0;
              digits = digits + 1 | 0;
              p = p + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          let _tmp;
          if (digits > 0) {
            let _tmp$2;
            if (p < len) {
              const _p$4 = p;
              _tmp$2 = (_p$4 >>> 0 < text.length ? text.charCodeAt(_p$4) : $oob()) === 59;
            } else {
              _tmp$2 = false;
            }
            _tmp = _tmp$2;
          } else {
            _tmp = false;
          }
          if (_tmp) {
            if (i > cursor) {
              const _p$4 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, cursor, i);
              buf.val = `${buf.val}${_p$4}`;
            }
            if (acc <= 1114111) {
              _M0FP37xmatrix13protocol__mbt17workspace__import23write__codepoint__utf16(buf, acc);
            } else {
              const _p$4 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, i, p + 1 | 0);
              buf.val = `${buf.val}${_p$4}`;
            }
            cursor = p + 1 | 0;
            i = cursor;
            continue;
          }
        }
      } else {
        let matched_len = 0;
        let repl = "";
        if (_M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(text, "nbsp;", i + 1 | 0)) {
          matched_len = 6;
          repl = " ";
        } else {
          if (_M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(text, "amp;", i + 1 | 0)) {
            matched_len = 5;
            repl = "&";
          } else {
            if (_M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(text, "lt;", i + 1 | 0)) {
              matched_len = 4;
              repl = "<";
            } else {
              if (_M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(text, "gt;", i + 1 | 0)) {
                matched_len = 4;
                repl = ">";
              } else {
                if (_M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(text, "quot;", i + 1 | 0)) {
                  matched_len = 6;
                  repl = "\"";
                } else {
                  if (_M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(text, "apos;", i + 1 | 0)) {
                    matched_len = 6;
                    repl = "'";
                  }
                }
              }
            }
          }
        }
        if (matched_len > 0) {
          if (i > cursor) {
            const _p$3 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, cursor, i);
            buf.val = `${buf.val}${_p$3}`;
          }
          const _p$3 = repl;
          buf.val = `${buf.val}${_p$3}`;
          cursor = i + matched_len | 0;
          i = cursor;
          continue;
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (cursor === 0) {
    return text;
  } else {
    if (cursor < len) {
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(text, cursor);
      buf.val = `${buf.val}${_p}`;
    }
    return buf.val;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import27is__tag__name__boundary__at(s, idx) {
  if (idx < 0 || idx >= s.length) {
    return false;
  }
  const c = idx >>> 0 < s.length ? s.charCodeAt(idx) : $oob();
  return c === 62 || (c === 47 || (c === 32 || (c === 9 || (c === 10 || (c === 13 || c === 12)))));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import18find__closing__tag(lower, tag_name, from) {
  const close_needle = `</${tag_name}`;
  let search_from = from;
  const len = lower.length;
  while (true) {
    if (search_from < len) {
      const hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, close_needle, search_from);
      if (hit < 0) {
        return undefined;
      }
      const after_close = hit + close_needle.length | 0;
      if (_M0FP37xmatrix13protocol__mbt17workspace__import27is__tag__name__boundary__at(lower, after_close)) {
        const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(lower, 62, after_close);
        if (gt >= 0) {
          return { _0: hit, _1: gt };
        }
      }
      search_from = after_close;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import27extract__xml__tag__contents(xml, tag_name) {
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(xml);
  const lower_tag = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(tag_name);
  const open_needle = `<${lower_tag}`;
  const results = new _M0TPB5ArrayGsE([], 0);
  let cursor = 0;
  const len = xml.length;
  while (true) {
    if (cursor < len) {
      const open_start = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, open_needle, cursor);
      if (open_start < 0) {
        break;
      }
      const after_name = open_start + open_needle.length | 0;
      if (!_M0FP37xmatrix13protocol__mbt17workspace__import27is__tag__name__boundary__at(lower, after_name)) {
        cursor = after_name;
        continue;
      }
      const open_end = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(lower, 62, after_name);
      if (open_end < 0) {
        break;
      }
      const _p = open_end - 1 | 0;
      if ((_p >>> 0 < xml.length ? xml.charCodeAt(_p) : $oob()) === 47) {
        cursor = open_end + 1 | 0;
        continue;
      }
      const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import18find__closing__tag(lower, lower_tag, open_end + 1 | 0);
      if (_bind === undefined) {
        break;
      } else {
        const _Some = _bind;
        const _x = _Some;
        const _close_start = _x._0;
        const _close_end = _x._1;
        _M0MPC15array5Array4pushGlE(results, _M0FP37xmatrix13protocol__mbt17workspace__import6substr(xml, open_end + 1 | 0, _close_start));
        cursor = _close_end + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  return results;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import12strip__cdata(text) {
  if (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(text, "<![CDATA[")) {
    return text;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  const len = text.length;
  while (true) {
    if (cursor < len) {
      const start = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(text, "<![CDATA[", cursor);
      if (start < 0) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(text, cursor);
        buf.val = `${buf.val}${_p}`;
        break;
      }
      const end = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(text, "]]>", start + 9 | 0);
      if (end < 0) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(text, cursor);
        buf.val = `${buf.val}${_p}`;
        break;
      }
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, cursor, start);
      buf.val = `${buf.val}${_p}`;
      const _p$2 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, start + 9 | 0, end);
      buf.val = `${buf.val}${_p$2}`;
      cursor = end + 3 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import9tag__text(xml, tag) {
  const found = _M0FP37xmatrix13protocol__mbt17workspace__import27extract__xml__tag__contents(xml, tag);
  if (found.len > 0) {
    if (0 >= found.len) {
      $panic();
    }
    return _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(_M0FP37xmatrix13protocol__mbt17workspace__import12strip__cdata(found.buf[0])));
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import22extract__enex__content(note) {
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(note);
  const open_start = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "<content", 0);
  if (open_start < 0) {
    return "";
  }
  const open_end = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(note, 62, open_start);
  if (open_end < 0) {
    return "";
  }
  const close_start = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "</content>", open_end + 1 | 0);
  if (close_start < 0) {
    return "";
  }
  const inner = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import6substr(note, open_end + 1 | 0, close_start));
  return _M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(inner, "<![CDATA[") && _M0FP37xmatrix13protocol__mbt17workspace__import15ends__with__str(inner, "]]>") ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(inner, 9, inner.length - 3 | 0) : _M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(inner);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import13extract__attr(tag, name) {
  const lower_name = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(name);
  const nlen = lower_name.length;
  const tlen = tag.length;
  if (nlen === 0 || tlen < (nlen + 2 | 0)) {
    return "";
  }
  let i = 0;
  while (true) {
    if ((i + nlen | 0) < tlen) {
      let _tmp;
      let _tmp$2;
      if (i === 0) {
        _tmp$2 = true;
      } else {
        const _p = i - 1 | 0;
        _tmp$2 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p >>> 0 < tag.length ? tag.charCodeAt(_p) : $oob());
      }
      if (_tmp$2) {
        _tmp = _M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(tag, lower_name, i);
      } else {
        _tmp = false;
      }
      if (_tmp) {
        let p = i + nlen | 0;
        while (true) {
          let _tmp$3;
          if (p < tlen) {
            const _p = p;
            _tmp$3 = _M0FP37xmatrix13protocol__mbt17workspace__import10is__js__ws(_p >>> 0 < tag.length ? tag.charCodeAt(_p) : $oob());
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
        if (p < tlen) {
          const _p = p;
          _tmp$3 = (_p >>> 0 < tag.length ? tag.charCodeAt(_p) : $oob()) === 61;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          p = p + 1 | 0;
          while (true) {
            let _tmp$4;
            if (p < tlen) {
              const _p = p;
              _tmp$4 = _M0FP37xmatrix13protocol__mbt17workspace__import10is__js__ws(_p >>> 0 < tag.length ? tag.charCodeAt(_p) : $oob());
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
          if (p < tlen) {
            const _p = p;
            const q = _p >>> 0 < tag.length ? tag.charCodeAt(_p) : $oob();
            if (q === 34 || q === 39) {
              const close_q = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(tag, q, p + 1 | 0);
              if (close_q >= 0) {
                return _M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(_M0FP37xmatrix13protocol__mbt17workspace__import6substr(tag, p + 1 | 0, close_q));
              }
            } else {
              const val_start = p;
              while (true) {
                let _tmp$4;
                if (p < tlen) {
                  let _tmp$5;
                  const _p$2 = p;
                  if (!_M0FP37xmatrix13protocol__mbt17workspace__import10is__js__ws(_p$2 >>> 0 < tag.length ? tag.charCodeAt(_p$2) : $oob())) {
                    const _p$3 = p;
                    _tmp$5 = (_p$3 >>> 0 < tag.length ? tag.charCodeAt(_p$3) : $oob()) !== 62;
                  } else {
                    _tmp$5 = false;
                  }
                  _tmp$4 = _tmp$5;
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
              if (p > val_start) {
                return _M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(_M0FP37xmatrix13protocol__mbt17workspace__import6substr(tag, val_start, p));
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
  return "";
}
function _M0FP37xmatrix13protocol__mbt17workspace__import29extract__en__export__notebook(xml) {
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(xml);
  const hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "<en-export", 0);
  if (hit < 0) {
    return undefined;
  }
  const after = hit + 10 | 0;
  if (after >= xml.length || _M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(after >>> 0 < lower.length ? lower.charCodeAt(after) : $oob())) {
    return undefined;
  }
  const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(xml, 62, after);
  if (gt < 0) {
    return undefined;
  }
  const val = _M0FP37xmatrix13protocol__mbt17workspace__import13extract__attr(_M0FP37xmatrix13protocol__mbt17workspace__import6substr(xml, hit, gt + 1 | 0), "exported-from");
  return val.length > 0 ? val : undefined;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import17strip__html__tags(text) {
  if (_M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(text, 60, 0) < 0) {
    return text;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  const len = text.length;
  while (true) {
    if (cursor < len) {
      const lt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(text, 60, cursor);
      if (lt < 0) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(text, cursor);
        buf.val = `${buf.val}${_p}`;
        break;
      }
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, cursor, lt);
      buf.val = `${buf.val}${_p}`;
      const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(text, 62, lt + 1 | 0);
      if (gt < 0) {
        break;
      }
      cursor = gt + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import20xml__text__collapsed(node) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import25collapse__js__ws__trimmed(_M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(_M0FP37xmatrix13protocol__mbt17workspace__import17strip__html__tags(node)));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import32collect__paired__tag__inners__ci(src, lower_tag) {
  const open_needle = `<${lower_tag}`;
  const close_needle = `</${lower_tag}>`;
  const olen = open_needle.length;
  const clen = close_needle.length;
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(src);
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = src.length;
  let hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, open_needle, 0);
  while (true) {
    if (hit >= 0) {
      const after_name = hit + olen | 0;
      if (after_name < len && !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(after_name >>> 0 < lower.length ? lower.charCodeAt(after_name) : $oob())) {
        const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(src, 62, after_name);
        if (gt < 0) {
          break;
        }
        const close_pos = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, close_needle, gt + 1 | 0);
        if (close_pos < 0) {
          break;
        }
        _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, gt + 1 | 0, close_pos));
        hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, open_needle, close_pos + clen | 0);
      } else {
        hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, open_needle, after_name);
      }
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import17plain__runs__docx(xml) {
  const parts = new _M0TPB5ArrayGsE([], 0);
  const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import32collect__paired__tag__inners__ci(xml, "w:t");
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const inner = _bind$3[_];
      _M0MPC15array5Array4pushGlE(parts, _M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(inner));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(parts, "");
}
function _M0FP37xmatrix13protocol__mbt17workspace__import17docx__media__href(target, prefix, page_dir) {
  let cleaned = _M0FP37xmatrix13protocol__mbt17workspace__import17replace__all__str(target, "\\", "/");
  if (_M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(cleaned, "/")) {
    cleaned = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(cleaned, 1);
  }
  const already_placed = _M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(cleaned, `${prefix}/`) || _M0FP37xmatrix13protocol__mbt17workspace__import21slash__segment__count(cleaned) > 2;
  let absolute;
  if (already_placed) {
    absolute = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(cleaned);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, prefix);
    const _p = "/";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, cleaned);
    absolute = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(_string_builder.val);
  }
  return page_dir.length > 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import17relative__to__dot(page_dir, absolute) : absolute;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24replace__paired__tag__ci(src, lower_tag, on_pair) {
  const open_needle = `<${lower_tag}`;
  const close_needle = `</${lower_tag}>`;
  const olen = open_needle.length;
  const clen = close_needle.length;
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(src);
  const first = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, open_needle, 0);
  if (first < 0) {
    return src;
  }
  const len = src.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let hit = first;
  while (true) {
    if (hit >= 0) {
      const after_name = hit + olen | 0;
      if (after_name < len && !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(after_name >>> 0 < lower.length ? lower.charCodeAt(after_name) : $oob())) {
        const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(src, 62, after_name);
        if (gt < 0) {
          break;
        }
        const close_pos = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, close_needle, gt + 1 | 0);
        if (close_pos < 0) {
          break;
        }
        if (hit > cursor) {
          const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, cursor, hit);
          buf.val = `${buf.val}${_p}`;
        }
        const open_tag = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, hit, gt + 1 | 0);
        const attrs = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, after_name, gt);
        const inner = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, gt + 1 | 0, close_pos);
        const _p = on_pair(open_tag, attrs, inner);
        buf.val = `${buf.val}${_p}`;
        cursor = close_pos + clen | 0;
        hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, open_needle, cursor);
      } else {
        hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, open_needle, after_name);
      }
      continue;
    } else {
      break;
    }
  }
  if (cursor === 0) {
    return src;
  } else {
    if (cursor < len) {
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(src, cursor);
      buf.val = `${buf.val}${_p}`;
    }
    return buf.val;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24remove__paired__tags__ci(src, lower_tag) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import24replace__paired__tag__ci(src, lower_tag, (_o, _a, _i) => "");
}
function _M0FP37xmatrix13protocol__mbt17workspace__import21extract__docx__pstyle(paragraph) {
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(paragraph);
  const hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "<w:pstyle", 0);
  if (hit < 0) {
    return "";
  }
  const after = hit + 9 | 0;
  if (after >= paragraph.length || _M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(after >>> 0 < lower.length ? lower.charCodeAt(after) : $oob())) {
    return "";
  }
  const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(paragraph, 62, after);
  if (gt < 0) {
    return "";
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import13extract__attr(_M0FP37xmatrix13protocol__mbt17workspace__import6substr(paragraph, hit, gt + 1 | 0), "w:val");
}
function _M0FP37xmatrix13protocol__mbt17workspace__import28parse__heading__style__level(style) {
  if (style.length === 8 && _M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(style, "heading", 0)) {
    const d = 7 >>> 0 < style.length ? style.charCodeAt(7) : $oob();
    if (d >= 48 && d <= 57) {
      return d - 48 | 0;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import18has__tag__open__ci(xml, lower_tag) {
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(xml);
  const needle = `<${lower_tag}`;
  const nlen = needle.length;
  let hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, needle, 0);
  while (true) {
    if (hit >= 0) {
      const after = hit + nlen | 0;
      if (after === lower.length || !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(after >>> 0 < lower.length ? lower.charCodeAt(after) : $oob())) {
        return true;
      }
      hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, needle, after);
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import13read__u16__le(bytes, offset) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset) | _M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset + 1 | 0) << 8;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import18read__u32__le__i64(bytes, offset) {
  const b0 = BigInt.asUintN(64, BigInt(_M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset)));
  const b1 = BigInt.asUintN(64, BigInt(_M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset + 1 | 0)));
  const b2 = BigInt.asUintN(64, BigInt(_M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset + 2 | 0)));
  const b3 = BigInt.asUintN(64, BigInt(_M0FP37xmatrix13protocol__mbt17workspace__import18byte__at__or__zero(bytes, offset + 3 | 0)));
  return BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, b0 | BigInt.asUintN(64, b1 << BigInt(8 & 63))) | BigInt.asUintN(64, b2 << BigInt(16 & 63))) | BigInt.asUintN(64, b3 << BigInt(24 & 63)));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import17read__zip__stored(bytes) {
  const files = new _M0TPB5ArrayGUszEE([], 0);
  const _bind = [];
  const by_index = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  const total = bytes.length;
  let offset = 0;
  while (true) {
    if ((offset + 30 | 0) <= total) {
      const sig = _M0FP37xmatrix13protocol__mbt17workspace__import18read__u32__le__i64(bytes, offset);
      if (BigInt.asUintN(64, sig) !== BigInt.asUintN(64, 67324752n)) {
        break;
      }
      const comp_method = _M0FP37xmatrix13protocol__mbt17workspace__import13read__u16__le(bytes, offset + 8 | 0);
      const comp_size_i64 = _M0FP37xmatrix13protocol__mbt17workspace__import18read__u32__le__i64(bytes, offset + 18 | 0);
      const name_len = _M0FP37xmatrix13protocol__mbt17workspace__import13read__u16__le(bytes, offset + 26 | 0);
      const extra_len = _M0FP37xmatrix13protocol__mbt17workspace__import13read__u16__le(bytes, offset + 28 | 0);
      if (comp_method !== 0) {
        return undefined;
      }
      const data_start = ((offset + 30 | 0) + name_len | 0) + extra_len | 0;
      if (BigInt.asIntN(64, comp_size_i64) < BigInt.asIntN(64, 0n) || (((offset + 30 | 0) + name_len | 0) > total || BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt(data_start)) + comp_size_i64)) > BigInt.asIntN(64, BigInt.asUintN(64, BigInt(total))))) {
        break;
      }
      const comp_size = Number(BigInt.asIntN(32, comp_size_i64)) | 0;
      const _bind$2 = offset + 30 | 0;
      const _bind$3 = (offset + 30 | 0) + name_len | 0;
      const _bind$4 = bytes.length;
      const _bind$5 = _bind$2 < 0 ? 0 : _bind$2 > _bind$4 ? _bind$4 : _bind$2;
      const _bind$6 = _bind$3 < 0 ? 0 : _bind$3 > _bind$4 ? _bind$4 : _bind$3;
      const name = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(_M0FPC28encoding4utf821decode__lossy_2einner(new _M0TPC15bytes9BytesView(bytes, _bind$5, _bind$6 > _bind$5 ? _bind$6 : _bind$5), false));
      const data = _M0FP37xmatrix13protocol__mbt17workspace__import18slice__bytes__copy(bytes, data_start, comp_size);
      const _bind$7 = _M0MPB3Map3getGsiE(by_index, name);
      if (_bind$7 === undefined) {
        _M0MPB3Map3setGsiE(by_index, name, files.len);
        _M0MPC15array5Array4pushGlE(files, { _0: name, _1: data });
      } else {
        const _Some = _bind$7;
        const _idx = _Some;
        const _bind$8 = { _0: name, _1: data };
        if (_idx < 0 || _idx >= files.len) {
          $panic();
        }
        files.buf[_idx] = _bind$8;
      }
      offset = data_start + comp_size | 0;
      continue;
    } else {
      break;
    }
  }
  return files.len > 0 ? files : undefined;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import23escape__docs__csv__cell(cell) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = cell.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < cell.length ? cell.charCodeAt(_p) : $oob();
      if (c === 92 || c === 124) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 92);
        const _p$2 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(cell, i, i + 1 | 0);
        buf.val = `${buf.val}${_p$2}`;
        i = i + 1 | 0;
      } else {
        if (c === 13 || c === 10) {
          while (true) {
            let _tmp;
            if (i < len) {
              let _tmp$2;
              const _p$2 = i;
              if ((_p$2 >>> 0 < cell.length ? cell.charCodeAt(_p$2) : $oob()) === 13) {
                _tmp$2 = true;
              } else {
                const _p$3 = i;
                _tmp$2 = (_p$3 >>> 0 < cell.length ? cell.charCodeAt(_p$3) : $oob()) === 10;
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
          const _p$2 = "<br>";
          buf.val = `${buf.val}${_p$2}`;
        } else {
          const _p$2 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(cell, i, i + 1 | 0);
          buf.val = `${buf.val}${_p$2}`;
          i = i + 1 | 0;
        }
      }
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import27extract__frontmatter__title(yaml) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import32extract__frontmatter__title__opt(yaml);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import28extract__first__markdown__h1(markdown) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import33extract__first__markdown__h1__opt(markdown);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import34attr__equals__ci__optional__quotes(attrs, lower_name, lower_val) {
  const nlen = lower_name.length;
  const alen = attrs.length;
  let i = 0;
  while (true) {
    if ((i + nlen | 0) < alen) {
      let _tmp;
      let _tmp$2;
      if (i === 0) {
        _tmp$2 = true;
      } else {
        const _p = i - 1 | 0;
        _tmp$2 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p >>> 0 < attrs.length ? attrs.charCodeAt(_p) : $oob());
      }
      if (_tmp$2) {
        _tmp = _M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(attrs, lower_name, i);
      } else {
        _tmp = false;
      }
      if (_tmp) {
        let p = i + nlen | 0;
        while (true) {
          let _tmp$3;
          if (p < alen) {
            const _p = p;
            _tmp$3 = _M0FP37xmatrix13protocol__mbt17workspace__import10is__js__ws(_p >>> 0 < attrs.length ? attrs.charCodeAt(_p) : $oob());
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
        if (p < alen) {
          const _p = p;
          _tmp$3 = (_p >>> 0 < attrs.length ? attrs.charCodeAt(_p) : $oob()) === 61;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          p = p + 1 | 0;
          while (true) {
            let _tmp$4;
            if (p < alen) {
              const _p = p;
              _tmp$4 = _M0FP37xmatrix13protocol__mbt17workspace__import10is__js__ws(_p >>> 0 < attrs.length ? attrs.charCodeAt(_p) : $oob());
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
          if (p < alen) {
            let _tmp$5;
            const _p = p;
            if ((_p >>> 0 < attrs.length ? attrs.charCodeAt(_p) : $oob()) === 34) {
              _tmp$5 = true;
            } else {
              const _p$2 = p;
              _tmp$5 = (_p$2 >>> 0 < attrs.length ? attrs.charCodeAt(_p$2) : $oob()) === 39;
            }
            _tmp$4 = _tmp$5;
          } else {
            _tmp$4 = false;
          }
          if (_tmp$4) {
            p = p + 1 | 0;
          }
          if (_M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(attrs, lower_val, p)) {
            return true;
          }
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24clean__markdown__spacing(text) {
  const raw_lines = _M0FP37xmatrix13protocol__mbt17workspace__import11split__char(text, 10);
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let consec_newlines = 0;
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < raw_lines.len) {
      if (idx < 0 || idx >= raw_lines.len) {
        $panic();
      }
      const line = raw_lines.buf[idx];
      let end = line.length;
      while (true) {
        if (end > 0) {
          const _p = end - 1 | 0;
          const c = _p >>> 0 < line.length ? line.charCodeAt(_p) : $oob();
          if (c === 32 || c === 9) {
            end = end - 1 | 0;
          } else {
            break;
          }
          continue;
        } else {
          break;
        }
      }
      const cleaned_line = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(line, 0, end);
      if (idx > 0) {
        consec_newlines = consec_newlines + 1 | 0;
        if (consec_newlines <= 2) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 10);
        }
      }
      if (cleaned_line.length > 0) {
        consec_newlines = 0;
        buf.val = `${buf.val}${cleaned_line}`;
      }
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(buf.val);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import13has__word__ci(s, lower_word) {
  const wlen = lower_word.length;
  const slen = s.length;
  if (wlen === 0 || slen < wlen) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i <= (slen - wlen | 0)) {
      let _tmp$2;
      let _tmp$3;
      if (i === 0) {
        _tmp$3 = true;
      } else {
        const _p = i - 1 | 0;
        _tmp$3 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
      }
      if (_tmp$3) {
        let _tmp$4;
        if (_M0FP37xmatrix13protocol__mbt17workspace__import20starts__with__ci__at(s, lower_word, i)) {
          let _tmp$5;
          if ((i + wlen | 0) === slen) {
            _tmp$5 = true;
          } else {
            const _p = i + wlen | 0;
            _tmp$5 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
          }
          _tmp$4 = _tmp$5;
        } else {
          _tmp$4 = false;
        }
        _tmp$2 = _tmp$4;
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
function _M0FP37xmatrix13protocol__mbt17workspace__import24replace__single__tag__ci(src, lower_tag, on_tag) {
  const needle = `<${lower_tag}`;
  const nlen = needle.length;
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(src);
  const first = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, needle, 0);
  if (first < 0) {
    return src;
  }
  const len = src.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let hit = first;
  while (true) {
    if (hit >= 0) {
      const after_name = hit + nlen | 0;
      if (after_name < len && !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(after_name >>> 0 < lower.length ? lower.charCodeAt(after_name) : $oob())) {
        const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(src, 62, after_name);
        if (gt < 0) {
          break;
        }
        if (hit > cursor) {
          const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, cursor, hit);
          buf.val = `${buf.val}${_p}`;
        }
        const full = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, hit, gt + 1 | 0);
        const attrs = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, after_name, gt);
        const _p = on_tag(full, attrs);
        buf.val = `${buf.val}${_p}`;
        cursor = gt + 1 | 0;
        hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, needle, cursor);
      } else {
        hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, needle, after_name);
      }
      continue;
    } else {
      break;
    }
  }
  if (cursor === 0) {
    return src;
  } else {
    if (cursor < len) {
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(src, cursor);
      buf.val = `${buf.val}${_p}`;
    }
    return buf.val;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import20inline__html__to__md(html) {
  if (_M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(html, 60, 0) < 0 || _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(html, 62, 0) < 0) {
    return html;
  }
  let src = html;
  src = _M0FP37xmatrix13protocol__mbt17workspace__import24replace__paired__tag__ci(src, "code", (_open, _attrs, inner) => `\`${_M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(_M0FP37xmatrix13protocol__mbt17workspace__import17strip__html__tags(inner))}\``);
  src = _M0FP37xmatrix13protocol__mbt17workspace__import30replace__dual__inline__tag__ci(src, "strong", "b", "**");
  src = _M0FP37xmatrix13protocol__mbt17workspace__import30replace__dual__inline__tag__ci(src, "em", "i", "*");
  src = _M0FP37xmatrix13protocol__mbt17workspace__import24replace__paired__tag__ci(src, "a", (open_tag, _attrs, inner) => {
    const href = _M0FP37xmatrix13protocol__mbt17workspace__import13extract__attr(open_tag, "href");
    const raw_label = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import20inline__html__to__md(inner));
    const label = raw_label.length > 0 ? raw_label : href;
    if (href.length > 0) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "[";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, label);
      const _p$2 = "](";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, href);
      const _p$3 = ")";
      _string_builder.val = `${_string_builder.val}${_p$3}`;
      return _string_builder.val;
    } else {
      return label;
    }
  });
  src = _M0FP37xmatrix13protocol__mbt17workspace__import24replace__single__tag__ci(src, "img", (full_tag, _attrs) => {
    const src_attr = _M0FP37xmatrix13protocol__mbt17workspace__import13extract__attr(full_tag, "src");
    const raw_alt = _M0FP37xmatrix13protocol__mbt17workspace__import13extract__attr(full_tag, "alt");
    const alt = raw_alt.length > 0 ? raw_alt : "image";
    if (src_attr.length > 0) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "![";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, alt);
      const _p$2 = "](";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, src_attr);
      const _p$3 = ")";
      _string_builder.val = `${_string_builder.val}${_p$3}`;
      return _string_builder.val;
    } else {
      return "";
    }
  });
  return src;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import30replace__dual__inline__tag__ci(src, tag_a, tag_b, wrap) {
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(src);
  if (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(lower, `<${tag_a}`) && !_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(lower, `<${tag_b}`)) {
    return src;
  }
  let no_close_a = false;
  let no_close_b = false;
  const len = src.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const lt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(lower, 60, i);
      if (lt < 0) {
        break;
      }
      let matched = "";
      let _tmp;
      if (!no_close_a) {
        let _tmp$2;
        if (_M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(lower, tag_a, lt + 1 | 0)) {
          let _tmp$3;
          if (((lt + 1 | 0) + tag_a.length | 0) < len) {
            const _p = (lt + 1 | 0) + tag_a.length | 0;
            _tmp$3 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p >>> 0 < lower.length ? lower.charCodeAt(_p) : $oob());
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
        matched = tag_a;
      } else {
        let _tmp$2;
        if (!no_close_b) {
          let _tmp$3;
          if (_M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(lower, tag_b, lt + 1 | 0)) {
            let _tmp$4;
            if (((lt + 1 | 0) + tag_b.length | 0) < len) {
              const _p = (lt + 1 | 0) + tag_b.length | 0;
              _tmp$4 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p >>> 0 < lower.length ? lower.charCodeAt(_p) : $oob());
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
          matched = tag_b;
        }
      }
      if (matched.length === 0) {
        i = lt + 1 | 0;
        continue;
      }
      const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(src, 62, (lt + 1 | 0) + matched.length | 0);
      if (gt < 0) {
        break;
      }
      const close_needle = `</${matched}>`;
      const close_pos = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, close_needle, gt + 1 | 0);
      if (close_pos < 0) {
        if (matched === tag_a) {
          no_close_a = true;
        } else {
          no_close_b = true;
        }
        i = (lt + 1 | 0) + matched.length | 0;
        continue;
      }
      if (lt > cursor) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, cursor, lt);
        buf.val = `${buf.val}${_p}`;
      }
      const inner = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, gt + 1 | 0, close_pos);
      const _p = `${wrap}${_M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import20inline__html__to__md(inner))}${wrap}`;
      buf.val = `${buf.val}${_p}`;
      cursor = close_pos + close_needle.length | 0;
      i = cursor;
      continue;
    } else {
      break;
    }
  }
  if (cursor === 0) {
    return src;
  } else {
    if (cursor < len) {
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(src, cursor);
      buf.val = `${buf.val}${_p}`;
    }
    return buf.val;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import13normalize__lf(s) {
  const len = s.length;
  if (_M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(s, 13, 0) < 0) {
    return s;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let run_start = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 13) {
        if (i > run_start) {
          const _p$2 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, run_start, i);
          buf.val = `${buf.val}${_p$2}`;
        }
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 10);
        let _tmp;
        if ((i + 1 | 0) < len) {
          const _p$2 = i + 1 | 0;
          _tmp = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 10;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          i = i + 2 | 0;
        } else {
          i = i + 1 | 0;
        }
        run_start = i;
      } else {
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  if (run_start < len) {
    const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(s, run_start, len);
    buf.val = `${buf.val}${_p}`;
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import23open__tag__letter__mask(src) {
  const len = src.length;
  let mask = 0;
  let i = 0;
  while (true) {
    if ((i + 1 | 0) < len) {
      const lt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(src, 60, i);
      if (lt < 0 || (lt + 1 | 0) >= len) {
        break;
      }
      const _p = lt + 1 | 0;
      const ch = _M0FP37xmatrix13protocol__mbt17workspace__import17lower__code__unit(_p >>> 0 < src.length ? src.charCodeAt(_p) : $oob());
      if (ch >= 97 && ch <= 122) {
        mask = mask | 1 << (ch - 97 | 0);
      }
      i = lt + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return mask;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import23replace__br__or__hr__ci(src, lower_tag, replacement) {
  const needle = `<${lower_tag}`;
  const nlen = needle.length;
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(src);
  const first = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, needle, 0);
  if (first < 0) {
    return src;
  }
  const len = src.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let hit = first;
  while (true) {
    if (hit >= 0) {
      let p = hit + nlen | 0;
      while (true) {
        let _tmp;
        if (p < len) {
          const _p = p;
          _tmp = _M0FP37xmatrix13protocol__mbt17workspace__import10is__js__ws(_p >>> 0 < src.length ? src.charCodeAt(_p) : $oob());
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
      if (p < len) {
        const _p = p;
        _tmp = (_p >>> 0 < src.length ? src.charCodeAt(_p) : $oob()) === 47;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        p = p + 1 | 0;
      }
      let _tmp$2;
      if (p < len) {
        const _p = p;
        _tmp$2 = (_p >>> 0 < src.length ? src.charCodeAt(_p) : $oob()) === 62;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        if (hit > cursor) {
          const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, cursor, hit);
          buf.val = `${buf.val}${_p}`;
        }
        buf.val = `${buf.val}${replacement}`;
        cursor = p + 1 | 0;
        hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, needle, cursor);
      } else {
        hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, needle, hit + nlen | 0);
      }
      continue;
    } else {
      break;
    }
  }
  if (cursor === 0) {
    return src;
  } else {
    if (cursor < len) {
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(src, cursor);
      buf.val = `${buf.val}${_p}`;
    }
    return buf.val;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import11repeat__str(s, count) {
  if (count <= 0 || s.length === 0) {
    return "";
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < count) {
      buf.val = `${buf.val}${s}`;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import23replace__headings__html(src) {
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(src);
  if (_M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "<h", 0) < 0) {
    return src;
  }
  const no_close = $make_array_len_and_init(7, false);
  const len = src.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "<h", 0);
  while (true) {
    if (hit >= 0) {
      if ((hit + 3 | 0) < len) {
        const _p = hit + 2 | 0;
        const d = _p >>> 0 < lower.length ? lower.charCodeAt(_p) : $oob();
        let _tmp;
        if (d >= 49) {
          let _tmp$2;
          if (d <= 54) {
            const _p$2 = hit + 3 | 0;
            _tmp$2 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p$2 >>> 0 < lower.length ? lower.charCodeAt(_p$2) : $oob());
          } else {
            _tmp$2 = false;
          }
          _tmp = _tmp$2;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          const level = d - 48 | 0;
          if (!(level >>> 0 < no_close.length ? no_close[level] : $oob())) {
            const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(src, 62, hit + 3 | 0);
            if (gt < 0) {
              break;
            }
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p$2 = "</h";
            _string_builder.val = `${_string_builder.val}${_p$2}`;
            _M0MPB13StringBuilder13write__objectGiE(_string_builder, level);
            const _p$3 = ">";
            _string_builder.val = `${_string_builder.val}${_p$3}`;
            const close_tag = _string_builder.val;
            const close_pos = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, close_tag, gt + 1 | 0);
            if (close_pos < 0) {
              if (level >>> 0 < no_close.length) {
                no_close[level] = true;
              } else {
                $oob();
              }
              hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "<h", hit + 3 | 0);
              continue;
            }
            if (hit > cursor) {
              const _p$4 = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, cursor, hit);
              buf.val = `${buf.val}${_p$4}`;
            }
            const inner = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, gt + 1 | 0, close_pos);
            const text = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import20inline__html__to__md(inner));
            const _p$4 = `\n\n${_M0FP37xmatrix13protocol__mbt17workspace__import11repeat__str("#", level)} ${text}\n\n`;
            buf.val = `${buf.val}${_p$4}`;
            cursor = close_pos + 5 | 0;
            hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "<h", cursor);
            continue;
          }
        }
      }
      hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "<h", hit + 2 | 0);
      continue;
    } else {
      break;
    }
  }
  if (cursor === 0) {
    return src;
  } else {
    if (cursor < len) {
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(src, cursor);
      buf.val = `${buf.val}${_p}`;
    }
    return buf.val;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import18list__to__markdown(inner, ordered, depth) {
  const items = new _M0TPB5ArrayGsE([], 0);
  const pad = _M0FP37xmatrix13protocol__mbt17workspace__import11repeat__str("  ", depth);
  const li_bodies = _M0FP37xmatrix13protocol__mbt17workspace__import32collect__paired__tag__inners__ci(inner, "li");
  let index = 1;
  const _bind = li_bodies.len;
  const _bind$2 = li_bodies.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const body = _bind$2[_];
      let marker;
      if (ordered) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGiE(_string_builder, index);
        const _p = ".";
        _string_builder.val = `${_string_builder.val}${_p}`;
        marker = _string_builder.val;
      } else {
        marker = "-";
      }
      const text = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import17strip__html__tags(_M0FP37xmatrix13protocol__mbt17workspace__import20inline__html__to__md(body)));
      const lines = _M0FP37xmatrix13protocol__mbt17workspace__import11split__char(text, 10);
      let first;
      if (lines.len > 0) {
        if (0 >= lines.len) {
          $panic();
        }
        first = lines.buf[0];
      } else {
        first = "";
      }
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, pad);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, marker);
      const _p = " ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, first);
      _M0MPC15array5Array4pushGlE(items, _string_builder.val);
      let _tmp$2 = 1;
      while (true) {
        const k = _tmp$2;
        if (k < lines.len) {
          if (k < 0 || k >= lines.len) {
            $panic();
          }
          const trimmed = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(lines.buf[k]);
          if (trimmed.length > 0) {
            const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, pad);
            const _p$2 = "  ";
            _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, trimmed);
            _M0MPC15array5Array4pushGlE(items, _string_builder$2.val);
          }
          _tmp$2 = k + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      index = index + 1 | 0;
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(items, "\n");
}
function _M0FP37xmatrix13protocol__mbt17workspace__import31replace__innermost__lists__pass(src) {
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(src);
  if (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(lower, "<ul") && !_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(lower, "<ol")) {
    return { _0: src, _1: false };
  }
  const toks = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import10ListTagTokE([], 0);
  const len = src.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const lt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(lower, 60, i);
      if (lt < 0) {
        break;
      }
      let _tmp;
      if ((lt + 3 | 0) < len) {
        const _p = lt + 1 | 0;
        _tmp = (_p >>> 0 < lower.length ? lower.charCodeAt(_p) : $oob()) === 47;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        const kind = _M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(lower, "ul", lt + 2 | 0) ? "ul" : _M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(lower, "ol", lt + 2 | 0) ? "ol" : "";
        let _tmp$2;
        if (kind.length > 0) {
          let _tmp$3;
          if ((lt + 4 | 0) === len) {
            _tmp$3 = true;
          } else {
            const _p = lt + 4 | 0;
            _tmp$3 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p >>> 0 < lower.length ? lower.charCodeAt(_p) : $oob());
          }
          _tmp$2 = _tmp$3;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          let _tmp$3;
          if ((lt + 4 | 0) < len) {
            const _p = lt + 4 | 0;
            _tmp$3 = (_p >>> 0 < lower.length ? lower.charCodeAt(_p) : $oob()) === 62;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            _M0MPC15array5Array4pushGlE(toks, new _M0TP37xmatrix13protocol__mbt17workspace__import10ListTagTok(kind, true, true, lt, lt, lt + 5 | 0));
            i = lt + 5 | 0;
            continue;
          } else {
            _M0MPC15array5Array4pushGlE(toks, new _M0TP37xmatrix13protocol__mbt17workspace__import10ListTagTok(kind, true, false, lt, lt, lt + 4 | 0));
            i = lt + 4 | 0;
            continue;
          }
        }
      } else {
        if ((lt + 2 | 0) < len) {
          const kind = _M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(lower, "ul", lt + 1 | 0) ? "ul" : _M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(lower, "ol", lt + 1 | 0) ? "ol" : "";
          let _tmp$2;
          if (kind.length > 0) {
            let _tmp$3;
            if ((lt + 3 | 0) === len) {
              _tmp$3 = true;
            } else {
              const _p = lt + 3 | 0;
              _tmp$3 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p >>> 0 < lower.length ? lower.charCodeAt(_p) : $oob());
            }
            _tmp$2 = _tmp$3;
          } else {
            _tmp$2 = false;
          }
          if (_tmp$2) {
            const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(src, 62, lt + 3 | 0);
            if (gt >= 0) {
              _M0MPC15array5Array4pushGlE(toks, new _M0TP37xmatrix13protocol__mbt17workspace__import10ListTagTok(kind, false, true, lt, gt + 1 | 0, gt + 1 | 0));
            } else {
              _M0MPC15array5Array4pushGlE(toks, new _M0TP37xmatrix13protocol__mbt17workspace__import10ListTagTok(kind, false, false, lt, lt + 3 | 0, lt + 3 | 0));
            }
            i = lt + 3 | 0;
            continue;
          }
        }
      }
      i = lt + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let replaced = false;
  let t = 0;
  while (true) {
    if ((t + 1 | 0) < toks.len) {
      const _bind = t;
      if (_bind < 0 || _bind >= toks.len) {
        $panic();
      }
      const a = toks.buf[_bind];
      const _bind$2 = t + 1 | 0;
      if (_bind$2 < 0 || _bind$2 >= toks.len) {
        $panic();
      }
      const b = toks.buf[_bind$2];
      if (!a.is_close && (a.valid && (b.is_close && (b.valid && (a.kind === b.kind && a.inner_start <= b.start))))) {
        if (a.start > cursor) {
          const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, cursor, a.start);
          buf.val = `${buf.val}${_p}`;
        }
        const inner = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, a.inner_start, b.start);
        const _p = `\n${_M0FP37xmatrix13protocol__mbt17workspace__import18list__to__markdown(inner, a.kind === "ol", 0)}\n`;
        buf.val = `${buf.val}${_p}`;
        cursor = b.end;
        replaced = true;
        t = t + 2 | 0;
      } else {
        t = t + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  if (!replaced) {
    return { _0: src, _1: false };
  }
  if (cursor < len) {
    const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(src, cursor);
    buf.val = `${buf.val}${_p}`;
  }
  return { _0: buf.val, _1: true };
}
function _M0FP37xmatrix13protocol__mbt17workspace__import25replace__innermost__lists(html) {
  let src = html;
  let _tmp = 0;
  while (true) {
    const guard_idx = _tmp;
    if (guard_idx < 20) {
      const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import31replace__innermost__lists__pass(src);
      const _next = _bind._0;
      const _changed = _bind._1;
      if (!_changed) {
        break;
      }
      src = _next;
      _tmp = guard_idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return src;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import16is__panel__attrs(attrs) {
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(attrs);
  if (_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(lower, "ac:name=\"info\"") || _M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(lower, "ac:name='info'")) {
    return true;
  }
  let pos = 0;
  while (true) {
    if (pos < lower.length) {
      const hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "class=", pos);
      if (hit < 0) {
        break;
      }
      const q_pos = hit + 6 | 0;
      if (q_pos < lower.length) {
        const q = q_pos >>> 0 < lower.length ? lower.charCodeAt(q_pos) : $oob();
        if (q === 34 || q === 39) {
          const end_q = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(lower, q, q_pos + 1 | 0);
          if (end_q >= 0) {
            if (_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(_M0FP37xmatrix13protocol__mbt17workspace__import6substr(lower, q_pos + 1 | 0, end_q), "panel")) {
              return true;
            }
            pos = end_q + 1 | 0;
            continue;
          }
        }
      }
      pos = hit + 6 | 0;
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import15replace__panels(src) {
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(src);
  if (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(lower, "panel") && !_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(lower, "ac:structured-macro")) {
    return src;
  }
  const len = src.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const lt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(lower, 60, i);
      if (lt < 0) {
        break;
      }
      let tag_len = 0;
      let _tmp;
      if (_M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(lower, "ac:structured-macro", lt + 1 | 0)) {
        let _tmp$2;
        if ((lt + 20 | 0) < len) {
          const _p = lt + 20 | 0;
          _tmp$2 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p >>> 0 < lower.length ? lower.charCodeAt(_p) : $oob());
        } else {
          _tmp$2 = false;
        }
        _tmp = _tmp$2;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        tag_len = 19;
      } else {
        let _tmp$2;
        if (_M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(lower, "div", lt + 1 | 0)) {
          let _tmp$3;
          if ((lt + 4 | 0) < len) {
            const _p = lt + 4 | 0;
            _tmp$3 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p >>> 0 < lower.length ? lower.charCodeAt(_p) : $oob());
          } else {
            _tmp$3 = false;
          }
          _tmp$2 = _tmp$3;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          tag_len = 3;
        }
      }
      if (tag_len === 0) {
        i = lt + 1 | 0;
        continue;
      }
      const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(src, 62, (lt + 1 | 0) + tag_len | 0);
      if (gt < 0) {
        break;
      }
      const attrs = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, (lt + 1 | 0) + tag_len | 0, gt);
      if (!_M0FP37xmatrix13protocol__mbt17workspace__import16is__panel__attrs(attrs)) {
        i = (lt + 1 | 0) + tag_len | 0;
        continue;
      }
      const close_div = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "</div>", gt + 1 | 0);
      const close_ac = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "</ac:structured-macro>", gt + 1 | 0);
      let close_pos;
      let close_len;
      _L: {
        if (close_div >= 0 && (close_ac < 0 || close_div < close_ac)) {
          close_pos = close_div;
          close_len = 6;
          break _L;
        } else {
          if (close_ac >= 0) {
            close_pos = close_ac;
            close_len = 22;
            break _L;
          } else {
            close_pos = -1;
            close_len = 0;
            break _L;
          }
        }
      }
      if (close_pos < 0) {
        break;
      }
      if (lt > cursor) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, cursor, lt);
        buf.val = `${buf.val}${_p}`;
      }
      const inner = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, gt + 1 | 0, close_pos);
      const formatted = _M0FP37xmatrix13protocol__mbt17workspace__import17replace__all__str(_M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import20inline__html__to__md(inner)), "\n", "\n> ");
      const _p = `\n\n> ${formatted}\n\n`;
      buf.val = `${buf.val}${_p}`;
      cursor = close_pos + close_len | 0;
      i = cursor;
      continue;
    } else {
      break;
    }
  }
  if (cursor === 0) {
    return src;
  } else {
    if (cursor < len) {
      const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(src, cursor);
      buf.val = `${buf.val}${_p}`;
    }
    return buf.val;
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import22strip__dangerous__pass(html) {
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(html);
  if (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(lower, "<head") && (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(lower, "<script") && !_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(lower, "<style"))) {
    return html;
  }
  let tags_buf = ["head", "script", "style"];
  let tags_len = 3;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let copy_from = 0;
  let search_from = 0;
  const len = html.length;
  while (true) {
    if (search_from < len) {
      const lt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(lower, 60, search_from);
      if (lt < 0) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(html, copy_from);
        buf.val = `${buf.val}${_p}`;
        copy_from = len;
        break;
      }
      let matched_tag = "";
      const _bind = tags_len;
      const _bind$2 = tags_buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const tag = _bind$2[_];
          if (_M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(lower, tag, lt + 1 | 0) && _M0FP37xmatrix13protocol__mbt17workspace__import27is__tag__name__boundary__at(lower, (lt + 1 | 0) + tag.length | 0)) {
            matched_tag = tag;
            break;
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (matched_tag.length === 0) {
        search_from = lt + 1 | 0;
        continue;
      }
      if (lt > copy_from) {
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(html, copy_from, lt);
        buf.val = `${buf.val}${_p}`;
      }
      const open_end = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(lower, 62, (lt + 1 | 0) + matched_tag.length | 0);
      if (open_end < 0) {
        copy_from = len;
        break;
      }
      const _bind$3 = _M0FP37xmatrix13protocol__mbt17workspace__import18find__closing__tag(lower, matched_tag, open_end + 1 | 0);
      if (_bind$3 === undefined) {
        copy_from = len;
        break;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        const _close_end = _x._1;
        copy_from = _close_end + 1 | 0;
        search_from = copy_from;
      }
      continue;
    } else {
      break;
    }
  }
  if (copy_from < len) {
    const _p = _M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(html, copy_from);
    buf.val = `${buf.val}${_p}`;
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import16strip__dangerous(html) {
  let current = html;
  let _tmp = 0;
  while (true) {
    const pass = _tmp;
    if (pass < 16) {
      const next = _M0FP37xmatrix13protocol__mbt17workspace__import22strip__dangerous__pass(current);
      if (next === current) {
        return current;
      }
      current = next;
      _tmp = pass + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return current;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import27collect__th__or__td__inners(row_html) {
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(row_html);
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = row_html.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const lt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(lower, 60, i);
      if (lt < 0) {
        break;
      }
      let _tmp;
      if ((lt + 3 | 0) < len) {
        const _p = lt + 1 | 0;
        _tmp = (_p >>> 0 < lower.length ? lower.charCodeAt(_p) : $oob()) === 116;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        const _p = lt + 2 | 0;
        const c2 = _p >>> 0 < lower.length ? lower.charCodeAt(_p) : $oob();
        let _tmp$2;
        if (c2 === 104 || c2 === 100) {
          const _p$2 = lt + 3 | 0;
          _tmp$2 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p$2 >>> 0 < lower.length ? lower.charCodeAt(_p$2) : $oob());
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(row_html, 62, lt + 3 | 0);
          if (gt < 0) {
            break;
          }
          const close_th = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "</th>", gt + 1 | 0);
          const close_td = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, "</td>", gt + 1 | 0);
          const close_pos = close_th >= 0 && (close_td < 0 || close_th < close_td) ? close_th : close_td;
          if (close_pos < 0) {
            break;
          }
          _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix13protocol__mbt17workspace__import6substr(row_html, gt + 1 | 0, close_pos));
          i = close_pos + 5 | 0;
          continue;
        }
      }
      i = lt + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import25escape__html__table__cell(text) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = text.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < text.length ? text.charCodeAt(i) : $oob();
      if (c === 92 || c === 124) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 92);
        const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
      } else {
        if (c === 10) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
        } else {
          const _p = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(text, i, i + 1 | 0);
          buf.val = `${buf.val}${_p}`;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(buf.val);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import25format__padded__md__table(rows) {
  if (rows.len === 0) {
    return "";
  }
  let width = 0;
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const r = _bind$2[_];
      if (r.len > width) {
        width = r.len;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (width === 0) {
    return "";
  }
  const norm = new _M0TPB5ArrayGRPB5ArrayGsEE([], 0);
  const _bind$3 = rows.len;
  const _bind$4 = rows.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const r = _bind$4[_];
      const padded = new _M0TPB5ArrayGsE([], 0);
      let _tmp$3 = 0;
      while (true) {
        const c = _tmp$3;
        if (c < width) {
          let _tmp$4;
          if (c < r.len) {
            if (c < 0 || c >= r.len) {
              $panic();
            }
            _tmp$4 = r.buf[c];
          } else {
            _tmp$4 = "";
          }
          _M0MPC15array5Array4pushGlE(padded, _tmp$4);
          _tmp$3 = c + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPC15array5Array4pushGlE(norm, padded);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const seps = new _M0TPB5ArrayGsE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const c = _tmp$3;
    if (c < width) {
      _M0MPC15array5Array4pushGlE(seps, "---");
      _tmp$3 = c + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (0 >= norm.len) {
    $panic();
  }
  const lines = new _M0TPB5ArrayGsE([`| ${_M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(norm.buf[0], " | ")} |`, `| ${_M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(seps, " | ")} |`], 2);
  let _tmp$4 = 1;
  while (true) {
    const r = _tmp$4;
    if (r < norm.len) {
      if (r < 0 || r >= norm.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGlE(lines, `| ${_M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(norm.buf[r], " | ")} |`);
      _tmp$4 = r + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(lines, "\n");
}
function _M0FP37xmatrix13protocol__mbt17workspace__import19table__to__markdown(inner) {
  const rows = new _M0TPB5ArrayGRPB5ArrayGsEE([], 0);
  const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import32collect__paired__tag__inners__ci(inner, "tr");
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const tr_inner = _bind$3[_];
      const cells = new _M0TPB5ArrayGsE([], 0);
      const _bind$4 = _M0FP37xmatrix13protocol__mbt17workspace__import27collect__th__or__td__inners(tr_inner);
      const _bind$5 = _bind$4.len;
      const _bind$6 = _bind$4.buf;
      let _tmp$2 = 0;
      while (true) {
        const _$2 = _tmp$2;
        if (_$2 < _bind$5) {
          const cell_inner = _bind$6[_$2];
          _M0MPC15array5Array4pushGlE(cells, _M0FP37xmatrix13protocol__mbt17workspace__import25escape__html__table__cell(_M0FP37xmatrix13protocol__mbt17workspace__import17strip__html__tags(_M0FP37xmatrix13protocol__mbt17workspace__import20inline__html__to__md(cell_inner))));
          _tmp$2 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (cells.len > 0) {
        _M0MPC15array5Array4pushGlE(rows, cells);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import25format__padded__md__table(rows);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import27convert__html__to__markdown(html) {
  const raw_mask = _M0FP37xmatrix13protocol__mbt17workspace__import23open__tag__letter__mask(html);
  const stripped = (raw_mask & 128) !== 0 || (raw_mask & 262144) !== 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import16strip__dangerous(html) : html;
  let src = _M0FP37xmatrix13protocol__mbt17workspace__import13normalize__lf(stripped);
  if (_M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(src, 60, 0) < 0 || _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(src, 62, 0) < 0) {
    return _M0FP37xmatrix13protocol__mbt17workspace__import24clean__markdown__spacing(_M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(_M0FP37xmatrix13protocol__mbt17workspace__import17strip__html__tags(src)));
  }
  let mask = stripped === html ? raw_mask : _M0FP37xmatrix13protocol__mbt17workspace__import23open__tag__letter__mask(src);
  const _p = mask;
  if ((_p & 16) !== 0) {
    src = _M0FP37xmatrix13protocol__mbt17workspace__import24replace__single__tag__ci(src, "en-todo", (_full, attrs) => {
      const checked = _M0FP37xmatrix13protocol__mbt17workspace__import34attr__equals__ci__optional__quotes(attrs, "checked", "true");
      return checked ? "\n- [x] " : "\n- [ ] ";
    });
  }
  const _p$2 = mask;
  if ((_p$2 & 256) !== 0) {
    src = _M0FP37xmatrix13protocol__mbt17workspace__import24replace__single__tag__ci(src, "input", (_full, attrs) => {
      if (!_M0FP37xmatrix13protocol__mbt17workspace__import34attr__equals__ci__optional__quotes(attrs, "type", "checkbox")) {
        return "";
      }
      return _M0FP37xmatrix13protocol__mbt17workspace__import13has__word__ci(attrs, "checked") ? "\n- [x] " : "\n- [ ] ";
    });
  }
  const _p$3 = mask;
  if ((_p$3 & 2) !== 0) {
    src = _M0FP37xmatrix13protocol__mbt17workspace__import23replace__br__or__hr__ci(src, "br", "\n");
  }
  const _p$4 = mask;
  if ((_p$4 & 128) !== 0) {
    src = _M0FP37xmatrix13protocol__mbt17workspace__import23replace__br__or__hr__ci(src, "hr", "\n\n---\n\n");
    src = _M0FP37xmatrix13protocol__mbt17workspace__import23replace__headings__html(src);
  }
  let _tmp;
  const _p$5 = mask;
  if ((_p$5 & 1) !== 0) {
    _tmp = true;
  } else {
    const _p$6 = mask;
    _tmp = (_p$6 & 8) !== 0;
  }
  if (_tmp) {
    src = _M0FP37xmatrix13protocol__mbt17workspace__import15replace__panels(src);
  }
  const _p$6 = mask;
  if ((_p$6 & 2) !== 0) {
    src = _M0FP37xmatrix13protocol__mbt17workspace__import24replace__paired__tag__ci(src, "blockquote", (_open, _attrs, inner) => {
      const text = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import27convert__html__to__markdown(inner));
      const quoted = new _M0TPB5ArrayGsE([], 0);
      const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import11split__char(text, 10);
      const _bind$2 = _bind.len;
      const _bind$3 = _bind.buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$2) {
          const line = _bind$3[_];
          _M0MPC15array5Array4pushGlE(quoted, `> ${line}`);
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return `\n\n${_M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(quoted, "\n")}\n\n`;
    });
  }
  const _p$7 = mask;
  if ((_p$7 & 32768) !== 0) {
    src = _M0FP37xmatrix13protocol__mbt17workspace__import24replace__paired__tag__ci(src, "pre", (_open, _attrs, inner) => {
      const raw_code = _M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(_M0FP37xmatrix13protocol__mbt17workspace__import17strip__html__tags(inner));
      const code = _M0FP37xmatrix13protocol__mbt17workspace__import15ends__with__str(raw_code, "\n") ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(raw_code, 0, raw_code.length - 1 | 0) : raw_code;
      return `\n\n\`\`\`\n${code}\n\`\`\`\n\n`;
    });
  }
  const _p$8 = mask;
  if ((_p$8 & 524288) !== 0) {
    src = _M0FP37xmatrix13protocol__mbt17workspace__import24replace__paired__tag__ci(src, "table", (_open, _attrs, inner) => `\n\n${_M0FP37xmatrix13protocol__mbt17workspace__import19table__to__markdown(inner)}\n\n`);
  }
  let _tmp$2;
  const _p$9 = mask;
  if ((_p$9 & 1048576) !== 0) {
    _tmp$2 = true;
  } else {
    const _p$10 = mask;
    _tmp$2 = (_p$10 & 16384) !== 0;
  }
  if (_tmp$2) {
    src = _M0FP37xmatrix13protocol__mbt17workspace__import25replace__innermost__lists(src);
  }
  mask = _M0FP37xmatrix13protocol__mbt17workspace__import23open__tag__letter__mask(src);
  const _p$10 = mask;
  if ((_p$10 & 32768) !== 0) {
    src = _M0FP37xmatrix13protocol__mbt17workspace__import24replace__paired__tag__ci(src, "p", (_open, _attrs, inner) => `\n\n${_M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import20inline__html__to__md(inner))}\n\n`);
  }
  const _p$11 = mask;
  if ((_p$11 & 8) !== 0) {
    src = _M0FP37xmatrix13protocol__mbt17workspace__import24replace__paired__tag__ci(src, "div", (_open, _attrs, inner) => `\n${_M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import20inline__html__to__md(inner))}\n`);
  }
  const _p$12 = mask;
  if ((_p$12 & 2048) !== 0) {
    src = _M0FP37xmatrix13protocol__mbt17workspace__import24replace__paired__tag__ci(src, "li", (_open, _attrs, inner) => `\n- ${_M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import20inline__html__to__md(inner))}\n`);
  }
  const text = _M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(_M0FP37xmatrix13protocol__mbt17workspace__import17strip__html__tags(_M0FP37xmatrix13protocol__mbt17workspace__import20inline__html__to__md(src)));
  return _M0FP37xmatrix13protocol__mbt17workspace__import24clean__markdown__spacing(text);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import18html__to__markdown(html) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import27convert__html__to__markdown(html);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import28parse__obsidian__export__mbt(files, default_workspace_name) {
  const entries = _M0FP37xmatrix13protocol__mbt17workspace__import25visible__knowledge__files(files);
  const notes = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import25MbtWorkspaceImportRawFileE([], 0);
  const assets = new _M0TPB5ArrayGsE([], 0);
  const _bind = entries.len;
  const _bind$2 = entries.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const file = _bind$2[_];
      if (_M0FP37xmatrix13protocol__mbt17workspace__import12is__md__path(file.path)) {
        const _bind$3 = file.text;
        if (_bind$3 === undefined) {
        } else {
          _M0MPC15array5Array4pushGlE(notes, file);
        }
      } else {
        _M0MPC15array5Array4pushGlE(assets, file.path);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = [];
  const note_by_stem = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$3, 0, 0), undefined);
  const _bind$4 = notes.len;
  const _bind$5 = notes.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const note = _bind$5[_];
      _M0FP37xmatrix13protocol__mbt17workspace__import14remember__path(note_by_stem, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(note.path), note.path);
      _M0FP37xmatrix13protocol__mbt17workspace__import14remember__path(note_by_stem, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import14strip__md__ext(note.path)), note.path);
      _M0FP37xmatrix13protocol__mbt17workspace__import14remember__path(note_by_stem, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import11stem__title(note.path)), note.path);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = entries.len;
  const _bind$7 = entries.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$6) {
      const asset = _bind$7[_];
      _L: {
        if (_M0FP37xmatrix13protocol__mbt17workspace__import12is__md__path(asset.path)) {
          break _L;
        }
        _M0FP37xmatrix13protocol__mbt17workspace__import14remember__path(note_by_stem, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(asset.path), asset.path);
        _M0FP37xmatrix13protocol__mbt17workspace__import14remember__path(note_by_stem, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import30strip__last__ext__in__basename(asset.path)), asset.path);
        _M0FP37xmatrix13protocol__mbt17workspace__import14remember__path(note_by_stem, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import11stem__title(asset.path)), asset.path);
        break _L;
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const drafts = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import9DraftPageE([], 0);
  const _bind$8 = [];
  const by_path = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$8, 0, 0), undefined);
  const _bind$9 = [];
  const titles = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$9, 0, 0), undefined);
  const _bind$10 = notes.len;
  const _bind$11 = notes.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$10) {
      const note = _bind$11[_];
      const dir = _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(note.path);
      const parent = _M0FP37xmatrix13protocol__mbt17workspace__import26ensure__knowledge__folders("obsidian:", drafts, by_path, dir);
      const _bind$12 = note.text;
      let raw_text;
      if (_bind$12 === undefined) {
        raw_text = "";
      } else {
        const _Some = _bind$12;
        raw_text = _Some;
      }
      const _bind$13 = _M0FP37xmatrix13protocol__mbt17workspace__import29parse__frontmatter__knowledge(raw_text);
      const _fm_title = _bind$13._0;
      const _fm_body = _bind$13._1;
      let base_title;
      if (_fm_title === undefined) {
        base_title = _M0FP37xmatrix13protocol__mbt17workspace__import11stem__title(note.path);
      } else {
        const _Some = _fm_title;
        const _t = _Some;
        base_title = _t.length > 0 ? _t : _M0FP37xmatrix13protocol__mbt17workspace__import11stem__title(note.path);
      }
      const title_key = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(base_title);
      const _bind$14 = _M0MPB3Map3getGsiE(titles, title_key);
      let seen;
      if (_bind$14 === undefined) {
        seen = 0;
      } else {
        const _Some = _bind$14;
        seen = _Some;
      }
      _M0MPB3Map3setGsiE(titles, title_key, seen + 1 | 0);
      let title;
      if (seen === 0) {
        title = base_title;
      } else {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, base_title);
        const _p = " (";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGiE(_string_builder, seen + 1 | 0);
        const _p$2 = ")";
        _string_builder.val = `${_string_builder.val}${_p$2}`;
        title = _string_builder.val;
      }
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "obsidian:";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, note.path);
      const source_key = _string_builder.val;
      _M0MPB3Map3setGssE(by_path, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(note.path), source_key);
      const rewritten = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import18rewrite__wikilinks(_fm_body, note_by_stem, note.path));
      _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(source_key, parent, note.path, title, _M0FP37xmatrix13protocol__mbt17workspace__import26prefer__frontmatter__title(_fm_title, rewritten), "page", new _M0TPB5ArrayGsE([note.path, _M0FP37xmatrix13protocol__mbt17workspace__import14strip__md__ext(note.path)], 2)));
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let workspace_name;
  if (notes.len > 0) {
    if (0 >= notes.len) {
      $panic();
    }
    const _bind$12 = _M0FP37xmatrix13protocol__mbt17workspace__import11split__char(notes.buf[0].path, 47);
    if (0 >= _bind$12.len) {
      $panic();
    }
    const first_seg = _bind$12.buf[0];
    const prefix = `${first_seg}/`;
    let all_under = first_seg.length > 0 && !_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(first_seg, ".");
    if (all_under) {
      const _bind$13 = notes.len;
      const _bind$14 = notes.buf;
      let _tmp$5 = 0;
      while (true) {
        const _ = _tmp$5;
        if (_ < _bind$13) {
          const n = _bind$14[_];
          if (!_M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(n.path, prefix)) {
            all_under = false;
            break;
          }
          _tmp$5 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
    workspace_name = all_under ? first_seg : default_workspace_name;
  } else {
    workspace_name = default_workspace_name;
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import25finish__knowledge__import(workspace_name, drafts, assets, new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import24MbtWorkspaceImportBinaryE([], 0), new _M0TPB5ArrayGsE([], 0));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import8b64__val(c) {
  return c >= 65 && c <= 90 ? c - 65 | 0 : c >= 97 && c <= 122 ? (c - 97 | 0) + 26 | 0 : c >= 48 && c <= 57 ? (c - 48 | 0) + 52 | 0 : c === 43 ? 62 : c === 47 ? 63 : -1;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import14decode__base64(data) {
  const out = new _M0TPB5ArrayGyE(new Uint8Array([]), 0);
  let buffer = 0;
  let bits = 0;
  const len = data.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      _L: {
        const c = i >>> 0 < data.length ? data.charCodeAt(i) : $oob();
        if (_M0FP37xmatrix13protocol__mbt17workspace__import10is__js__ws(c)) {
          break _L;
        }
        if (c === 61) {
          break;
        }
        const v = _M0FP37xmatrix13protocol__mbt17workspace__import8b64__val(c);
        if (v < 0) {
          break _L;
        }
        buffer = buffer << 6 | v;
        bits = bits + 6 | 0;
        if (bits >= 8) {
          bits = bits - 8 | 0;
          _M0MPC15array5Array4pushGyE(out, buffer >> bits & 255);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15bytes5Bytes11from__array(new _M0TPB9ArrayViewGyE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import19write__u32__le__hex(buf, word) {
  let _tmp = 0;
  while (true) {
    const b_idx = _tmp;
    if (b_idx < 4) {
      const byte_val = word >>> (Math.imul(b_idx, 8) | 0) & 255;
      const hi = byte_val >> 4 & 15;
      const lo = byte_val & 15;
      _M0IPB13StringBuilderPB6Logger11write__char(buf, hi >>> 0 < _M0FP37xmatrix13protocol__mbt17workspace__import19write__u32__le__hexN10hex__charsS7356.length ? _M0FP37xmatrix13protocol__mbt17workspace__import19write__u32__le__hexN10hex__charsS7356.charCodeAt(hi) : $oob());
      _M0IPB13StringBuilderPB6Logger11write__char(buf, lo >>> 0 < _M0FP37xmatrix13protocol__mbt17workspace__import19write__u32__le__hexN10hex__charsS7356.length ? _M0FP37xmatrix13protocol__mbt17workspace__import19write__u32__le__hexN10hex__charsS7356.charCodeAt(lo) : $oob());
      _tmp = b_idx + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17workspace__import8md5__hex(bytes) {
  const s = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
  const k = [-680876936, -389564586, 606105819, -1044525330, -176418897, 1200080426, -1473231341, -45705983, 1770035416, -1958414417, -42063, -1990404162, 1804603682, -40341101, -1502002290, 1236535329, -165796510, -1069501632, 643717713, -373897302, -701558691, 38016083, -660478335, -405537848, 568446438, -1019803690, -187363961, 1163531501, -1444681467, -51403784, 1735328473, -1926607734, -378558, -2022574463, 1839030562, -35309556, -1530992060, 1272893353, -155497632, -1094730640, 681279174, -358537222, -722521979, 76029189, -640364487, -421815835, 530742520, -995338651, -198630844, 1126891415, -1416354905, -57434055, 1700485571, -1894986606, -1051523, -2054922799, 1873313359, -30611744, -1560198380, 1309151649, -145523070, -1120210379, 718787259, -343485551];
  const raw_len = bytes.length;
  const bit_len = BigInt.asUintN(64, BigInt.asUintN(64, BigInt(raw_len)) * 8n);
  const padded_len = (raw_len + 9 | 0) + 63 >> 6 << 6;
  const padded = $makebytes(padded_len, 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < raw_len) {
      if (i >>> 0 < padded.length) {
        padded[i] = i >>> 0 < bytes.length ? bytes[i] : $oob();
      } else {
        $oob();
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (raw_len >>> 0 < padded.length) {
    padded[raw_len] = 128;
  } else {
    $oob();
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < 8) {
      const _tmp$3 = (padded_len - 8 | 0) + i | 0;
      const _p = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, bit_len) >> BigInt(Math.imul(i, 8) & 63)) & 255n);
      if (_tmp$3 >>> 0 < padded.length) {
        padded[_tmp$3] = (Number(BigInt.asIntN(32, _p)) | 0) & 255;
      } else {
        $oob();
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let a0 = 1732584193;
  let b0 = -271733879;
  let c0 = -1732584194;
  let d0 = 271733878;
  const m = $make_array_len_and_init(16, 0);
  let offset = 0;
  while (true) {
    if (offset < padded_len) {
      let _tmp$3 = 0;
      while (true) {
        const i = _tmp$3;
        if (i < 16) {
          const base = offset + (Math.imul(i, 4) | 0) | 0;
          const w0 = base >>> 0 < padded.length ? padded[base] : $oob();
          const _tmp$4 = base + 1 | 0;
          const w1 = _tmp$4 >>> 0 < padded.length ? padded[_tmp$4] : $oob();
          const _tmp$5 = base + 2 | 0;
          const w2 = _tmp$5 >>> 0 < padded.length ? padded[_tmp$5] : $oob();
          const _tmp$6 = base + 3 | 0;
          const w3 = _tmp$6 >>> 0 < padded.length ? padded[_tmp$6] : $oob();
          if (i >>> 0 < m.length) {
            m[i] = w0 | w1 << 8 | w2 << 16 | w3 << 24;
          } else {
            $oob();
          }
          _tmp$3 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let a = a0;
      let b = b0;
      let c = c0;
      let d = d0;
      let _tmp$4 = 0;
      while (true) {
        const i = _tmp$4;
        if (i < 64) {
          let f = 0;
          let g = 0;
          if (i < 16) {
            f = b & c | ~b & d;
            g = i;
          } else {
            if (i < 32) {
              f = d & b | ~d & c;
              if (16 === 0) {
                $panic();
              }
              g = ((Math.imul(5, i) | 0) + 1 | 0) % 16 | 0;
            } else {
              if (i < 48) {
                f = b ^ c ^ d;
                if (16 === 0) {
                  $panic();
                }
                g = ((Math.imul(3, i) | 0) + 5 | 0) % 16 | 0;
              } else {
                f = c ^ (b | ~d);
                if (16 === 0) {
                  $panic();
                }
                g = (Math.imul(7, i) | 0) % 16 | 0;
              }
            }
          }
          const _tmp$5 = (((f >>> 0) + (a >>> 0) | 0) >>> 0) + ((i >>> 0 < k.length ? k[i] : $oob()) >>> 0) | 0;
          const _tmp$6 = g;
          f = (_tmp$5 >>> 0) + ((_tmp$6 >>> 0 < m.length ? m[_tmp$6] : $oob()) >>> 0) | 0;
          a = d;
          d = c;
          c = b;
          const _tmp$7 = b;
          const _p = f;
          const _p$2 = i >>> 0 < s.length ? s[i] : $oob();
          b = (_tmp$7 >>> 0) + ((_p << _p$2 | (_p >>> (32 - _p$2 | 0) | 0)) >>> 0) | 0;
          _tmp$4 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      a0 = (a0 >>> 0) + (a >>> 0) | 0;
      b0 = (b0 >>> 0) + (b >>> 0) | 0;
      c0 = (c0 >>> 0) + (c >>> 0) | 0;
      d0 = (d0 >>> 0) + (d >>> 0) | 0;
      offset = offset + 64 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0FP37xmatrix13protocol__mbt17workspace__import19write__u32__le__hex(out, a0);
  _M0FP37xmatrix13protocol__mbt17workspace__import19write__u32__le__hex(out, b0);
  _M0FP37xmatrix13protocol__mbt17workspace__import19write__u32__le__hex(out, c0);
  _M0FP37xmatrix13protocol__mbt17workspace__import19write__u32__le__hex(out, d0);
  return out.val;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import28parse__evernote__export__mbt(files, default_workspace_name) {
  const enex = new _M0TPB5ArrayGUssEE([], 0);
  const _bind = _M0FP37xmatrix13protocol__mbt17workspace__import25visible__knowledge__files(files);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const file = _bind$3[_];
      if (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(file.path, ".enex")) {
        const _bind$4 = file.text;
        if (_bind$4 === undefined) {
        } else {
          const _Some = _bind$4;
          const _t = _Some;
          if (_t.length > 0) {
            _M0MPC15array5Array4pushGlE(enex, { _0: file.path, _1: _t });
          }
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const drafts = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import9DraftPageE([], 0);
  const _bind$4 = [];
  const binaries_map = _M0MPB3Map3MapGszE(new _M0TPB9ArrayViewGUszEE(_bind$4, 0, 0), undefined);
  const assets = new _M0TPB5ArrayGsE([], 0);
  const warnings = new _M0TPB5ArrayGsE([], 0);
  const _bind$5 = [];
  const title_counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$5, 0, 0), undefined);
  let workspace = default_workspace_name;
  const _bind$6 = enex.len;
  const _bind$7 = enex.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$6) {
      const entry = _bind$7[_];
      const _file_path = entry._0;
      const _file_text = entry._1;
      const _bind$8 = _M0FP37xmatrix13protocol__mbt17workspace__import29extract__en__export__notebook(_file_text);
      if (_bind$8 === undefined) {
        if (enex.len === 1) {
          workspace = _M0FP37xmatrix13protocol__mbt17workspace__import11stem__title(_file_path);
        }
      } else {
        const _Some = _bind$8;
        const _nb = _Some;
        if (workspace === default_workspace_name) {
          workspace = _nb;
        } else {
          if (enex.len === 1) {
            workspace = _M0FP37xmatrix13protocol__mbt17workspace__import11stem__title(_file_path);
          }
        }
      }
      const notes = _M0FP37xmatrix13protocol__mbt17workspace__import27extract__xml__tag__contents(_file_text, "note");
      const file_dir = _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(_file_path);
      const _bind$9 = notes.len;
      const _bind$10 = notes.buf;
      let _tmp$3 = 0;
      while (true) {
        const _$2 = _tmp$3;
        if (_$2 < _bind$9) {
          const note = _bind$10[_$2];
          const _bind$11 = _M0FP37xmatrix13protocol__mbt17workspace__import9tag__text(note, "title");
          let title_raw;
          if (_bind$11 === undefined) {
            title_raw = "Untitled";
          } else {
            const _Some = _bind$11;
            const _t = _Some;
            title_raw = _t.length > 0 ? _t : "Untitled";
          }
          const title_key = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(title_raw);
          const _bind$12 = _M0MPB3Map3getGsiE(title_counts, title_key);
          let seen;
          if (_bind$12 === undefined) {
            seen = 0;
          } else {
            const _Some = _bind$12;
            seen = _Some;
          }
          _M0MPB3Map3setGsiE(title_counts, title_key, seen + 1 | 0);
          let title;
          if (seen === 0) {
            title = title_raw;
          } else {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, title_raw);
            const _p = " (";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGiE(_string_builder, seen + 1 | 0);
            const _p$2 = ")";
            _string_builder.val = `${_string_builder.val}${_p$2}`;
            title = _string_builder.val;
          }
          const content = _M0FP37xmatrix13protocol__mbt17workspace__import22extract__enex__content(note);
          const tags = new _M0TPB5ArrayGsE([], 0);
          const _bind$13 = _M0FP37xmatrix13protocol__mbt17workspace__import27extract__xml__tag__contents(note, "tag");
          const _bind$14 = _bind$13.len;
          const _bind$15 = _bind$13.buf;
          let _tmp$4 = 0;
          while (true) {
            const _$3 = _tmp$4;
            if (_$3 < _bind$14) {
              const raw_tag = _bind$15[_$3];
              _M0MPC15array5Array4pushGlE(tags, _M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(_M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(raw_tag)));
              _tmp$4 = _$3 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const resources = _M0FP37xmatrix13protocol__mbt17workspace__import27extract__xml__tag__contents(note, "resource");
          const _bind$16 = [];
          const by_hash = _M0MPB3Map3MapGsUssEE(new _M0TPB9ArrayViewGUsUssEEE(_bind$16, 0, 0), undefined);
          let _tmp$5 = 0;
          while (true) {
            const idx = _tmp$5;
            if (idx < resources.len) {
              if (idx < 0 || idx >= resources.len) {
                $panic();
              }
              const resource = resources.buf[idx];
              const data_arr = _M0FP37xmatrix13protocol__mbt17workspace__import27extract__xml__tag__contents(resource, "data");
              let data_str;
              if (data_arr.len > 0) {
                if (0 >= data_arr.len) {
                  $panic();
                }
                data_str = data_arr.buf[0];
              } else {
                data_str = "";
              }
              const bytes = _M0FP37xmatrix13protocol__mbt17workspace__import14decode__base64(data_str);
              const hash = _M0FP37xmatrix13protocol__mbt17workspace__import8md5__hex(bytes);
              const _bind$17 = _M0FP37xmatrix13protocol__mbt17workspace__import9tag__text(resource, "mime");
              let mime;
              if (_bind$17 === undefined) {
                mime = "application/octet-stream";
              } else {
                const _Some = _bind$17;
                mime = _Some;
              }
              const _bind$18 = _M0FP37xmatrix13protocol__mbt17workspace__import9tag__text(resource, "file-name");
              let file_name;
              if (_bind$18 === undefined) {
                const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p = "resource-";
                _string_builder.val = `${_string_builder.val}${_p}`;
                _M0MPB13StringBuilder13write__objectGiE(_string_builder, idx + 1 | 0);
                file_name = _string_builder.val;
              } else {
                const _Some = _bind$18;
                const _fn_raw = _Some;
                if (_fn_raw.length > 0) {
                  file_name = _fn_raw;
                } else {
                  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                  const _p = "resource-";
                  _string_builder.val = `${_string_builder.val}${_p}`;
                  _M0MPB13StringBuilder13write__objectGiE(_string_builder, idx + 1 | 0);
                  file_name = _string_builder.val;
                }
              }
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, file_dir);
              const _p = "/";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix13protocol__mbt17workspace__import6substr(hash, 0, 12));
              const _p$2 = "/";
              _string_builder.val = `${_string_builder.val}${_p$2}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, file_name);
              const res_path = _M0FP37xmatrix13protocol__mbt17workspace__import22normalize__posix__path(_string_builder.val);
              _M0MPB3Map3setGszE(binaries_map, res_path, bytes);
              _M0MPC15array5Array4pushGlE(assets, res_path);
              _M0MPB3Map3setGsUssEE(by_hash, hash, { _0: res_path, _1: mime });
              _tmp$5 = idx + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const media_replaced = _M0FP37xmatrix13protocol__mbt17workspace__import24replace__single__tag__ci(content, "en-media", (full_tag, _attrs) => {
            const hash = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import13extract__attr(full_tag, "hash"));
            const _bind$17 = _M0MPB3Map3getGsUssEE(by_hash, hash);
            if (_bind$17 === undefined) {
              return "";
            } else {
              const _Some = _bind$17;
              const _x = _Some;
              const _res_path = _x._0;
              const _res_mime = _x._1;
              const is_img = _M0FP37xmatrix13protocol__mbt17workspace__import17starts__with__str(_res_mime, "image/");
              const raw_name = _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(_res_path);
              const name = raw_name.length > 0 ? raw_name : "file";
              const href = _M0FP37xmatrix13protocol__mbt17workspace__import17relative__to__dot(file_dir, _res_path);
              if (is_img) {
                const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p = "![";
                _string_builder.val = `${_string_builder.val}${_p}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
                const _p$2 = "](";
                _string_builder.val = `${_string_builder.val}${_p$2}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder, href);
                const _p$3 = ")";
                _string_builder.val = `${_string_builder.val}${_p$3}`;
                return _string_builder.val;
              } else {
                const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p = "[";
                _string_builder.val = `${_string_builder.val}${_p}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
                const _p$2 = "](";
                _string_builder.val = `${_string_builder.val}${_p$2}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder, href);
                const _p$3 = ")";
                _string_builder.val = `${_string_builder.val}${_p$3}`;
                return _string_builder.val;
              }
            }
          });
          let body = _M0FP37xmatrix13protocol__mbt17workspace__import27convert__html__to__markdown(media_replaced);
          if (tags.len > 0) {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, body);
            const _p = "\n\nTags: ";
            _string_builder.val = `${_string_builder.val}${_p}`;
            body = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(`${_string_builder.val}${_M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(tags, ", ")}`);
          }
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, _file_path);
          const _p = "#";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, title);
          const export_path = _string_builder.val;
          const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p$2 = "evernote:";
          _string_builder$2.val = `${_string_builder$2.val}${_p$2}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _file_path);
          const _p$3 = ":";
          _string_builder$2.val = `${_string_builder$2.val}${_p$3}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, title);
          _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_string_builder$2.val, undefined, export_path, title, body, "page", new _M0TPB5ArrayGsE([_M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(export_path), title], 2)));
          _tmp$3 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (notes.len === 0) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "No notes in ";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _file_path);
        _M0MPC15array5Array4pushGlE(warnings, _string_builder.val);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const binaries = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import24MbtWorkspaceImportBinaryE([], 0);
  const _it = _M0MPB3Map5iter2GssE(binaries_map);
  while (true) {
    const _bind$8 = _M0MPB5Iter24nextGssE(_it);
    if (_bind$8 === undefined) {
      break;
    } else {
      const _Some = _bind$8;
      const _x = _Some;
      const _p = _x._0;
      const _b = _x._1;
      _M0MPC15array5Array4pushGlE(binaries, new _M0TP37xmatrix13protocol__mbt17workspace__import24MbtWorkspaceImportBinary(_p, _b));
      continue;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import25finish__knowledge__import(workspace, drafts, assets, binaries, warnings);
}
function _M0FP37xmatrix13protocol__mbt17workspace__import25collect__paired__tags__ci(src, lower_tag) {
  const open_needle = `<${lower_tag}`;
  const close_needle = `</${lower_tag}>`;
  const olen = open_needle.length;
  const clen = close_needle.length;
  const lower = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(src);
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = src.length;
  let hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, open_needle, 0);
  while (true) {
    if (hit >= 0) {
      const after_name = hit + olen | 0;
      if (after_name < len && !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(after_name >>> 0 < lower.length ? lower.charCodeAt(after_name) : $oob())) {
        const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(src, 62, after_name);
        if (gt < 0) {
          break;
        }
        const close_pos = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, close_needle, gt + 1 | 0);
        if (close_pos < 0) {
          break;
        }
        _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix13protocol__mbt17workspace__import6substr(src, hit, close_pos + clen | 0));
        hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, open_needle, close_pos + clen | 0);
      } else {
        hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower, open_needle, after_name);
      }
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import35parse__docx__xml__to__markdown__mbt(document_xml, rels_xml, media_prefix, page_dir, media_paths) {
  const _bind = [];
  const rels = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  if (rels_xml.length > 0) {
    _M0FP37xmatrix13protocol__mbt17workspace__import24replace__single__tag__ci(rels_xml, "relationship", (full_tag, _a) => {
      const id = _M0FP37xmatrix13protocol__mbt17workspace__import13extract__attr(full_tag, "Id");
      const target = _M0FP37xmatrix13protocol__mbt17workspace__import13extract__attr(full_tag, "Target");
      if (id.length > 0 && target.length > 0) {
        _M0MPB3Map3setGssE(rels, id, target);
      }
      return "";
    });
  }
  const prefix = media_prefix.length > 0 ? media_prefix : "word";
  const tables = _M0FP37xmatrix13protocol__mbt17workspace__import25collect__paired__tags__ci(document_xml, "w:tbl");
  const without_tables = _M0FP37xmatrix13protocol__mbt17workspace__import24remove__paired__tags__ci(document_xml, "w:tbl");
  const paragraphs = _M0FP37xmatrix13protocol__mbt17workspace__import25collect__paired__tags__ci(without_tables, "w:p");
  const lines = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = paragraphs.len;
  const _bind$3 = paragraphs.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const paragraph = _bind$3[_];
      _L: {
        const style = _M0FP37xmatrix13protocol__mbt17workspace__import21extract__docx__pstyle(paragraph);
        const heading_opt = _M0FP37xmatrix13protocol__mbt17workspace__import28parse__heading__style__level(style);
        const chunks = new _M0TPB5ArrayGsE([], 0);
        if (_M0FP37xmatrix13protocol__mbt17workspace__import18has__tag__open__ci(paragraph, "w:hyperlink")) {
          const lower_p = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(paragraph);
          let cursor = 0;
          let hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower_p, _M0FP37xmatrix13protocol__mbt17workspace__import35parse__docx__xml__to__markdown__mbtN12open__needleS7517, 0);
          const parts = new _M0TPB5ArrayGsE([], 0);
          const plen = paragraph.length;
          while (true) {
            if (hit >= 0) {
              const after = hit + _M0FP37xmatrix13protocol__mbt17workspace__import35parse__docx__xml__to__markdown__mbtN12open__needleS7517.length | 0;
              if (after < plen && !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(after >>> 0 < lower_p.length ? lower_p.charCodeAt(after) : $oob())) {
                const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(paragraph, 62, after);
                if (gt < 0) {
                  break;
                }
                const close_pos = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower_p, _M0FP37xmatrix13protocol__mbt17workspace__import35parse__docx__xml__to__markdown__mbtN13close__needleS7518, gt + 1 | 0);
                if (close_pos < 0) {
                  break;
                }
                _M0MPC15array5Array4pushGlE(parts, _M0FP37xmatrix13protocol__mbt17workspace__import17plain__runs__docx(_M0FP37xmatrix13protocol__mbt17workspace__import6substr(paragraph, cursor, hit)));
                const open_tag = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(paragraph, hit, gt + 1 | 0);
                const r_id = _M0FP37xmatrix13protocol__mbt17workspace__import13extract__attr(open_tag, "r:id");
                const id = r_id.length > 0 ? r_id : _M0FP37xmatrix13protocol__mbt17workspace__import13extract__attr(open_tag, "id");
                const _bind$4 = _M0MPB3Map3getGssE(rels, id);
                let href;
                if (_bind$4 === undefined) {
                  href = id;
                } else {
                  const _Some = _bind$4;
                  href = _Some;
                }
                const run_label = _M0FP37xmatrix13protocol__mbt17workspace__import17plain__runs__docx(_M0FP37xmatrix13protocol__mbt17workspace__import6substr(paragraph, gt + 1 | 0, close_pos));
                const label = run_label.length > 0 ? run_label : href;
                let _tmp$2;
                if (href.length > 0) {
                  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                  const _p = "[";
                  _string_builder.val = `${_string_builder.val}${_p}`;
                  _M0MPB13StringBuilder13write__objectGsE(_string_builder, label);
                  const _p$2 = "](";
                  _string_builder.val = `${_string_builder.val}${_p$2}`;
                  _M0MPB13StringBuilder13write__objectGsE(_string_builder, href);
                  const _p$3 = ")";
                  _string_builder.val = `${_string_builder.val}${_p$3}`;
                  _tmp$2 = _string_builder.val;
                } else {
                  _tmp$2 = label;
                }
                _M0MPC15array5Array4pushGlE(parts, _tmp$2);
                cursor = close_pos + _M0FP37xmatrix13protocol__mbt17workspace__import35parse__docx__xml__to__markdown__mbtN13close__needleS7518.length | 0;
                hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower_p, _M0FP37xmatrix13protocol__mbt17workspace__import35parse__docx__xml__to__markdown__mbtN12open__needleS7517, cursor);
              } else {
                hit = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower_p, _M0FP37xmatrix13protocol__mbt17workspace__import35parse__docx__xml__to__markdown__mbtN12open__needleS7517, after);
              }
              continue;
            } else {
              break;
            }
          }
          _M0MPC15array5Array4pushGlE(parts, _M0FP37xmatrix13protocol__mbt17workspace__import17plain__runs__docx(_M0FP37xmatrix13protocol__mbt17workspace__import11slice__from(paragraph, cursor)));
          _M0MPC15array5Array4pushGlE(chunks, _M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(parts, ""));
        } else {
          const lower_p = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(paragraph);
          const plen = paragraph.length;
          let i = 0;
          while (true) {
            if (i < plen) {
              const lt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(lower_p, 60, i);
              if (lt < 0) {
                break;
              }
              let _tmp$2;
              if (_M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(lower_p, "a:blip", lt + 1 | 0)) {
                let _tmp$3;
                if ((lt + 7 | 0) < plen) {
                  const _p = lt + 7 | 0;
                  _tmp$3 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p >>> 0 < lower_p.length ? lower_p.charCodeAt(_p) : $oob());
                } else {
                  _tmp$3 = false;
                }
                _tmp$2 = _tmp$3;
              } else {
                _tmp$2 = false;
              }
              if (_tmp$2) {
                const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(paragraph, 62, lt + 7 | 0);
                if (gt < 0) {
                  break;
                }
                const open_tag = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(paragraph, lt, gt + 1 | 0);
                const id = _M0FP37xmatrix13protocol__mbt17workspace__import13extract__attr(open_tag, "r:embed");
                const _bind$4 = _M0MPB3Map3getGssE(rels, id);
                let rel;
                if (_bind$4 === undefined) {
                  rel = "";
                } else {
                  const _Some = _bind$4;
                  rel = _Some;
                }
                const file_name = _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(rel);
                let listed = "";
                if (id.length > 0) {
                  const _bind$5 = media_paths.length;
                  let _tmp$3 = 0;
                  while (true) {
                    const _$2 = _tmp$3;
                    if (_$2 < _bind$5) {
                      const item = media_paths[_$2];
                      if (_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(item, id)) {
                        listed = item;
                        break;
                      }
                      _tmp$3 = _$2 + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                }
                if (listed.length === 0 && file_name.length > 0) {
                  const slash_fn = `/${file_name}`;
                  const _bind$5 = media_paths.length;
                  let _tmp$3 = 0;
                  while (true) {
                    const _$2 = _tmp$3;
                    if (_$2 < _bind$5) {
                      const item = media_paths[_$2];
                      if (_M0FP37xmatrix13protocol__mbt17workspace__import15ends__with__str(item, slash_fn) || _M0FP37xmatrix13protocol__mbt17workspace__import15ends__with__str(item, file_name)) {
                        listed = item;
                        break;
                      }
                      _tmp$3 = _$2 + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                }
                const target = listed.length > 0 ? listed : rel;
                const path = target.length > 0 ? _M0FP37xmatrix13protocol__mbt17workspace__import17docx__media__href(target, prefix, page_dir) : "";
                const raw_name = _M0FP37xmatrix13protocol__mbt17workspace__import15basename__posix(path);
                const name = raw_name.length > 0 ? raw_name : "image";
                let _tmp$3;
                if (path.length > 0) {
                  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                  const _p = "![";
                  _string_builder.val = `${_string_builder.val}${_p}`;
                  _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
                  const _p$2 = "](";
                  _string_builder.val = `${_string_builder.val}${_p$2}`;
                  _M0MPB13StringBuilder13write__objectGsE(_string_builder, path);
                  const _p$3 = ")";
                  _string_builder.val = `${_string_builder.val}${_p$3}`;
                  _tmp$3 = _string_builder.val;
                } else {
                  _tmp$3 = "";
                }
                _M0MPC15array5Array4pushGlE(chunks, _tmp$3);
                i = gt + 1 | 0;
                continue;
              } else {
                let _tmp$3;
                if (_M0FP37xmatrix13protocol__mbt17workspace__import16starts__with__at(lower_p, "w:t", lt + 1 | 0)) {
                  let _tmp$4;
                  if ((lt + 4 | 0) < plen) {
                    const _p = lt + 4 | 0;
                    _tmp$4 = !_M0FP37xmatrix13protocol__mbt17workspace__import15is__ascii__word(_p >>> 0 < lower_p.length ? lower_p.charCodeAt(_p) : $oob());
                  } else {
                    _tmp$4 = false;
                  }
                  _tmp$3 = _tmp$4;
                } else {
                  _tmp$3 = false;
                }
                if (_tmp$3) {
                  const gt = _M0FP37xmatrix13protocol__mbt17workspace__import21index__of__char__from(paragraph, 62, lt + 4 | 0);
                  if (gt < 0) {
                    break;
                  }
                  const close_pos = _M0FP37xmatrix13protocol__mbt17workspace__import15index__of__from(lower_p, "</w:t>", gt + 1 | 0);
                  if (close_pos < 0) {
                    break;
                  }
                  _M0MPC15array5Array4pushGlE(chunks, _M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(_M0FP37xmatrix13protocol__mbt17workspace__import6substr(paragraph, gt + 1 | 0, close_pos)));
                  i = close_pos + 6 | 0;
                  continue;
                }
              }
              i = lt + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        let line = _M0FP37xmatrix13protocol__mbt17workspace__import25collapse__js__ws__trimmed(_M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(chunks, ""));
        if (line.length === 0) {
          break _L;
        }
        const is_num = _M0FP37xmatrix13protocol__mbt17workspace__import18has__tag__open__ci(paragraph, "w:numpr");
        if (heading_opt === undefined) {
          if (is_num) {
            line = `- ${line}`;
          }
        } else {
          const _Some = heading_opt;
          const _lvl = _Some;
          line = `${_M0FP37xmatrix13protocol__mbt17workspace__import11repeat__str("#", _lvl)} ${line}`;
        }
        _M0MPC15array5Array4pushGlE(lines, line);
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = tables.len;
  const _bind$5 = tables.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const table = _bind$5[_];
      _L: {
        const rows = new _M0TPB5ArrayGRPB5ArrayGsEE([], 0);
        const _bind$6 = _M0FP37xmatrix13protocol__mbt17workspace__import32collect__paired__tag__inners__ci(table, "w:tr");
        const _bind$7 = _bind$6.len;
        const _bind$8 = _bind$6.buf;
        let _tmp$3 = 0;
        while (true) {
          const _$2 = _tmp$3;
          if (_$2 < _bind$7) {
            const tr_inner = _bind$8[_$2];
            const row_cells = new _M0TPB5ArrayGsE([], 0);
            const _bind$9 = _M0FP37xmatrix13protocol__mbt17workspace__import32collect__paired__tag__inners__ci(tr_inner, "w:tc");
            const _bind$10 = _bind$9.len;
            const _bind$11 = _bind$9.buf;
            let _tmp$4 = 0;
            while (true) {
              const _$3 = _tmp$4;
              if (_$3 < _bind$10) {
                const tc_inner = _bind$11[_$3];
                _M0MPC15array5Array4pushGlE(row_cells, _M0FP37xmatrix13protocol__mbt17workspace__import20xml__text__collapsed(tc_inner));
                _tmp$4 = _$3 + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            _M0MPC15array5Array4pushGlE(rows, row_cells);
            _tmp$3 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (rows.len === 0) {
          break _L;
        }
        const table_md = _M0FP37xmatrix13protocol__mbt17workspace__import25format__padded__md__table(rows);
        if (table_md.length > 0) {
          _M0MPC15array5Array4pushGlE(lines, table_md);
        }
        break _L;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import10join__strs(lines, "\n\n"));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import21is__generic__doc__ext(path) {
  return _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".md") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".markdown") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".txt") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".html") || (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".htm") || _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ".csv")))));
}
function _M0FP37xmatrix13protocol__mbt17workspace__import24strip__generic__doc__ext(path) {
  let _bind_buf = [".markdown", ".docx", ".html", ".csv", ".txt", ".htm", ".md"];
  let _bind_len = 7;
  const _bind = _bind_len;
  const _bind$2 = _bind_buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const ext = _bind$2[_];
      if (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(path, ext)) {
        return _M0FP37xmatrix13protocol__mbt17workspace__import6substr(path, 0, path.length - ext.length | 0);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return path;
}
function _M0FP37xmatrix13protocol__mbt17workspace__import33parse__generic__docs__export__mbt(files, default_workspace_name) {
  const entries = _M0FP37xmatrix13protocol__mbt17workspace__import25visible__knowledge__files(files);
  const expanded = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import25MbtWorkspaceImportRawFileE([], 0);
  const _bind = [];
  const binaries_map = _M0MPB3Map3MapGszE(new _M0TPB9ArrayViewGUszEE(_bind, 0, 0), undefined);
  const warnings = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = entries.len;
  const _bind$3 = entries.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const file = _bind$3[_];
      _L: {
        if (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(file.path, ".docx")) {
          const _bind$4 = file.text;
          if (_bind$4 === undefined) {
            const _bind$5 = file.bytes;
            if (_bind$5 === undefined) {
            } else {
              const _Some = _bind$5;
              const _raw_bytes = _Some;
              const _bind$6 = _M0FP37xmatrix13protocol__mbt17workspace__import17read__zip__stored(_raw_bytes);
              if (_bind$6 === undefined) {
                const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                _M0MPB13StringBuilder13write__objectGsE(_string_builder, file.path);
                const _p = " is a compressed .docx; pass word/document.xml or an uncompressed zip";
                _string_builder.val = `${_string_builder.val}${_p}`;
                _M0MPC15array5Array4pushGlE(warnings, _string_builder.val);
                break _L;
              } else {
                const _Some$2 = _bind$6;
                const _unzipped = _Some$2;
                const base = _M0FP37xmatrix13protocol__mbt17workspace__import6substr(file.path, 0, file.path.length - 5 | 0);
                const _bind$7 = _unzipped.len;
                const _bind$8 = _unzipped.buf;
                let _tmp$2 = 0;
                while (true) {
                  const _$2 = _tmp$2;
                  if (_$2 < _bind$7) {
                    const pair = _bind$8[_$2];
                    const _name = pair._0;
                    const _entry_bytes = pair._1;
                    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                    _M0MPB13StringBuilder13write__objectGsE(_string_builder, base);
                    const _p = "/";
                    _string_builder.val = `${_string_builder.val}${_p}`;
                    _M0MPB13StringBuilder13write__objectGsE(_string_builder, _name);
                    const path = _string_builder.val;
                    if (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(_name, ".xml") || _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(_name, ".rels")) {
                      _M0MPC15array5Array4pushGlE(expanded, new _M0TP37xmatrix13protocol__mbt17workspace__import25MbtWorkspaceImportRawFile(path, _M0FPC28encoding4utf821decode__lossy_2einner(new _M0TPC15bytes9BytesView(_entry_bytes, 0, _entry_bytes.length), false), undefined));
                    } else {
                      if (!_M0FP37xmatrix13protocol__mbt17workspace__import15ends__with__str(_name, "/")) {
                        _M0MPB3Map3setGszE(binaries_map, path, _entry_bytes);
                        _M0MPC15array5Array4pushGlE(expanded, new _M0TP37xmatrix13protocol__mbt17workspace__import25MbtWorkspaceImportRawFile(path, undefined, _entry_bytes));
                      }
                    }
                    _tmp$2 = _$2 + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                break _L;
              }
            }
          }
        }
        _M0MPC15array5Array4pushGlE(expanded, file);
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const drafts = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import9DraftPageE([], 0);
  const _bind$4 = [];
  const by_path = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$4, 0, 0), undefined);
  const assets = new _M0TPB5ArrayGsE([], 0);
  const _it = _M0MPB3Map5iter2GssE(binaries_map);
  while (true) {
    const _bind$5 = _M0MPB5Iter24nextGssE(_it);
    if (_bind$5 === undefined) {
      break;
    } else {
      const _Some = _bind$5;
      const _x = _Some;
      const _k = _x._0;
      _M0MPC15array5Array4pushGlE(assets, _k);
      continue;
    }
  }
  const _bind$5 = [];
  const title_counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$5, 0, 0), undefined);
  const doc_files = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import25MbtWorkspaceImportRawFileE([], 0);
  const is_doc_idx = $make_array_len_and_init(expanded.len, false);
  let _tmp$2 = 0;
  while (true) {
    const idx = _tmp$2;
    if (idx < expanded.len) {
      if (idx < 0 || idx >= expanded.len) {
        $panic();
      }
      const file = expanded.buf[idx];
      let ok;
      if (_M0FP37xmatrix13protocol__mbt17workspace__import21is__generic__doc__ext(file.path)) {
        ok = true;
      } else {
        let _tmp$3;
        _L: {
          _L$2: {
            if (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(file.path, ".docx")) {
              const _bind$6 = file.text;
              if (_bind$6 === undefined) {
                break _L$2;
              } else {
                _tmp$3 = true;
              }
            } else {
              break _L$2;
            }
            break _L;
          }
          _tmp$3 = _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(file.path, "word/document.xml");
        }
        ok = _tmp$3;
      }
      if (ok) {
        if (idx >>> 0 < is_doc_idx.length) {
          is_doc_idx[idx] = true;
        } else {
          $oob();
        }
        _M0MPC15array5Array4pushGlE(doc_files, file);
      }
      _tmp$2 = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = [];
  const stems = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$6, 0, 0), undefined);
  const _bind$7 = doc_files.len;
  const _bind$8 = doc_files.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$7) {
      const file = _bind$8[_];
      _M0FP37xmatrix13protocol__mbt17workspace__import14remember__path(stems, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import11stem__title(file.path)), file.path);
      _M0FP37xmatrix13protocol__mbt17workspace__import14remember__path(stems, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(file.path), file.path);
      _M0FP37xmatrix13protocol__mbt17workspace__import14remember__path(stems, _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(_M0FP37xmatrix13protocol__mbt17workspace__import24strip__generic__doc__ext(file.path)), file.path);
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$9 = doc_files.len;
  const _bind$10 = doc_files.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$9) {
      const file = _bind$10[_];
      const _bind$11 = file.text;
      let body;
      if (_bind$11 === undefined) {
        body = "";
      } else {
        const _Some = _bind$11;
        body = _Some;
      }
      let title = _M0FP37xmatrix13protocol__mbt17workspace__import11stem__title(file.path);
      if (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(file.path, ".csv")) {
        const raw_rows = _M0FP37xmatrix13protocol__mbt17workspace__import16parse__csv__rows(body);
        const rows = new _M0TPB5ArrayGRPB5ArrayGsEE([], 0);
        const _bind$12 = raw_rows.len;
        const _bind$13 = raw_rows.buf;
        let _tmp$5 = 0;
        while (true) {
          const _$2 = _tmp$5;
          if (_$2 < _bind$12) {
            const row = _bind$13[_$2];
            const escaped_row = new _M0TPB5ArrayGsE([], 0);
            const _bind$14 = row.len;
            const _bind$15 = row.buf;
            let _tmp$6 = 0;
            while (true) {
              const _$3 = _tmp$6;
              if (_$3 < _bind$14) {
                const cell = _bind$15[_$3];
                _M0MPC15array5Array4pushGlE(escaped_row, _M0FP37xmatrix13protocol__mbt17workspace__import23escape__docs__csv__cell(cell));
                _tmp$6 = _$3 + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            _M0MPC15array5Array4pushGlE(rows, escaped_row);
            _tmp$5 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (rows.len > 0) {
          body = _M0FP37xmatrix13protocol__mbt17workspace__import25format__padded__md__table(rows);
        }
      } else {
        if (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(file.path, ".html") || _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(file.path, ".htm")) {
          const h1s = _M0FP37xmatrix13protocol__mbt17workspace__import27extract__xml__tag__contents(body, "h1");
          if (h1s.len > 0) {
            if (0 >= h1s.len) {
              $panic();
            }
            const h1_text = _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(_M0FP37xmatrix13protocol__mbt17workspace__import16decode__entities(_M0FP37xmatrix13protocol__mbt17workspace__import17strip__html__tags(h1s.buf[0])));
            if (h1_text.length > 0) {
              title = h1_text;
            }
          }
          body = _M0FP37xmatrix13protocol__mbt17workspace__import27convert__html__to__markdown(body);
        } else {
          if (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(file.path, "document.xml")) {
            let rels_text = "";
            const _bind$12 = expanded.len;
            const _bind$13 = expanded.buf;
            let _tmp$5 = 0;
            while (true) {
              const _$2 = _tmp$5;
              if (_$2 < _bind$12) {
                const item = _bind$13[_$2];
                if (_M0FP37xmatrix13protocol__mbt17workspace__import15ends__with__str(item.path, "word/_rels/document.xml.rels")) {
                  const _bind$14 = item.text;
                  if (_bind$14 === undefined) {
                  } else {
                    const _Some = _bind$14;
                    const _t = _Some;
                    rels_text = _t;
                    break;
                  }
                }
                _tmp$5 = _$2 + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            const media = new _M0TPB5ArrayGsE([], 0);
            const _it$2 = _M0MPB3Map5iter2GssE(binaries_map);
            while (true) {
              const _bind$14 = _M0MPB5Iter24nextGssE(_it$2);
              if (_bind$14 === undefined) {
                break;
              } else {
                const _Some = _bind$14;
                const _x = _Some;
                const _p = _x._0;
                if (_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(_p, "/word/media/")) {
                  _M0MPC15array5Array4pushGlE(media, _p);
                }
                continue;
              }
            }
            const docx_page = _M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(file.path, "/word/document.xml") ? `${_M0FP37xmatrix13protocol__mbt17workspace__import6substr(file.path, 0, file.path.length - 18 | 0)}.docx` : file.path;
            body = _M0FP37xmatrix13protocol__mbt17workspace__import35parse__docx__xml__to__markdown__mbt(body, rels_text, _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(file.path), _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(docx_page), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17workspace__import22MbtWorkspaceImportPageE(new _M0TPB9ArrayViewGsE(media.buf, 0, media.len)));
            const _bind$14 = _M0FP37xmatrix13protocol__mbt17workspace__import33extract__first__markdown__h1__opt(body);
            if (_bind$14 === undefined) {
            } else {
              const _Some = _bind$14;
              const _h = _Some;
              title = _h.title;
            }
          } else {
            if (_M0FP37xmatrix13protocol__mbt17workspace__import14ends__with__ci(file.path, ".docx")) {
              const _bind$12 = _M0FP37xmatrix13protocol__mbt17workspace__import33extract__first__markdown__h1__opt(body);
              if (_bind$12 === undefined) {
              } else {
                const _Some = _bind$12;
                const _h = _Some;
                title = _h.title;
              }
            } else {
              if (_M0FP37xmatrix13protocol__mbt17workspace__import12is__md__path(file.path)) {
                const _bind$12 = _M0FP37xmatrix13protocol__mbt17workspace__import29parse__frontmatter__knowledge(body);
                const _fm_title = _bind$12._0;
                const _fm_body = _bind$12._1;
                if (_fm_title === undefined) {
                } else {
                  const _Some = _fm_title;
                  const _t = _Some;
                  if (_t.length > 0) {
                    title = _t;
                  }
                }
                body = _M0FP37xmatrix13protocol__mbt17workspace__import26prefer__frontmatter__title(_fm_title, _M0FP37xmatrix13protocol__mbt17workspace__import18rewrite__wikilinks(_fm_body, stems, file.path));
              }
            }
          }
        }
      }
      const raw_dir = _M0FP37xmatrix13protocol__mbt17workspace__import14dirname__posix(file.path);
      const clean_dir = _M0FP37xmatrix13protocol__mbt17workspace__import15ends__with__str(raw_dir, "/word") ? _M0FP37xmatrix13protocol__mbt17workspace__import6substr(raw_dir, 0, raw_dir.length - 5 | 0) : raw_dir;
      const parent = _M0FP37xmatrix13protocol__mbt17workspace__import26ensure__knowledge__folders("docs:", drafts, by_path, clean_dir);
      const title_key = _M0FP37xmatrix13protocol__mbt17workspace__import14to__lower__str(title);
      const _bind$12 = _M0MPB3Map3getGsiE(title_counts, title_key);
      let seen;
      if (_bind$12 === undefined) {
        seen = 0;
      } else {
        const _Some = _bind$12;
        seen = _Some;
      }
      _M0MPB3Map3setGsiE(title_counts, title_key, seen + 1 | 0);
      let unique_title;
      if (seen === 0) {
        unique_title = title;
      } else {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, title);
        const _p = " (";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGiE(_string_builder, seen + 1 | 0);
        const _p$2 = ")";
        _string_builder.val = `${_string_builder.val}${_p$2}`;
        unique_title = _string_builder.val;
      }
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "docs:";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, file.path);
      _M0MPC15array5Array4pushGlE(drafts, new _M0TP37xmatrix13protocol__mbt17workspace__import9DraftPage(_string_builder.val, parent, file.path, unique_title, _M0FP37xmatrix13protocol__mbt17workspace__import8trim__js(body), "page", new _M0TPB5ArrayGsE([file.path, _M0FP37xmatrix13protocol__mbt17workspace__import11stem__title(file.path)], 2)));
      const _bind$13 = _M0FP37xmatrix13protocol__mbt17workspace__import33extract__markdown__image__targets(body);
      const _bind$14 = _bind$13.len;
      const _bind$15 = _bind$13.buf;
      let _tmp$5 = 0;
      while (true) {
        const _$2 = _tmp$5;
        if (_$2 < _bind$14) {
          const img_target = _bind$15[_$2];
          if (!_M0FP37xmatrix13protocol__mbt17workspace__import13contains__str(img_target, "://")) {
            _M0MPC15array5Array4pushGlE(assets, img_target);
          }
          _tmp$5 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$5 = 0;
  while (true) {
    const idx = _tmp$5;
    if (idx < expanded.len) {
      if (idx < 0 || idx >= expanded.len) {
        $panic();
      }
      const file = expanded.buf[idx];
      const _bind$11 = file.bytes;
      if (_bind$11 === undefined) {
      } else {
        if (!_M0MPB3Map8containsGszE(binaries_map, file.path)) {
          if (!(idx >>> 0 < is_doc_idx.length ? is_doc_idx[idx] : $oob())) {
            _M0MPC15array5Array4pushGlE(assets, file.path);
          }
        }
      }
      _tmp$5 = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const binaries = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17workspace__import24MbtWorkspaceImportBinaryE([], 0);
  const _it$2 = _M0MPB3Map5iter2GssE(binaries_map);
  while (true) {
    const _bind$11 = _M0MPB5Iter24nextGssE(_it$2);
    if (_bind$11 === undefined) {
      break;
    } else {
      const _Some = _bind$11;
      const _x = _Some;
      const _p = _x._0;
      const _b = _x._1;
      _M0MPC15array5Array4pushGlE(binaries, new _M0TP37xmatrix13protocol__mbt17workspace__import24MbtWorkspaceImportBinary(_p, _b));
      continue;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17workspace__import25finish__knowledge__import(default_workspace_name, drafts, assets, binaries, warnings);
}
export { _M0FP37xmatrix13protocol__mbt17workspace__import25parse__slack__export__mbt as parseSlackExportMbt, _M0FP37xmatrix13protocol__mbt17workspace__import24parse__raft__export__mbt as parseRaftExportMbt, _M0FP37xmatrix13protocol__mbt17workspace__import27parse__multica__export__mbt as parseMulticaExportMbt, _M0FP37xmatrix13protocol__mbt17workspace__import22parse__t3__export__mbt as parseT3ExportMbt, _M0FP37xmatrix13protocol__mbt17workspace__import24parse__orca__export__mbt as parseOrcaExportMbt, _M0FP37xmatrix13protocol__mbt17workspace__import27extract__frontmatter__title as extractFrontmatterTitle, _M0FP37xmatrix13protocol__mbt17workspace__import28extract__first__markdown__h1 as extractFirstMarkdownH1, _M0FP37xmatrix13protocol__mbt17workspace__import18html__to__markdown as htmlToMarkdown, _M0FP37xmatrix13protocol__mbt17workspace__import28parse__obsidian__export__mbt as parseObsidianExportMbt, _M0FP37xmatrix13protocol__mbt17workspace__import28parse__evernote__export__mbt as parseEvernoteExportMbt, _M0FP37xmatrix13protocol__mbt17workspace__import35parse__docx__xml__to__markdown__mbt as parseDocxXmlToMarkdownMbt, _M0FP37xmatrix13protocol__mbt17workspace__import33parse__generic__docs__export__mbt as parseGenericDocsExportMbt }
//# sourceMappingURL=workspace_import.js.map
