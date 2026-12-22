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
function _M0TP37xmatrix13protocol__mbt17page__diff__cards19RawSharedWordsStats(param0, param1, param2, param3, param4) {
  this.is_matching_table_row = param0;
  this.shared = param1;
  this.min_len = param2;
  this.both = param3;
  this.same_worded_type = param4;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards15RawRichDiffPlan(param0, param1, param2) {
  this.plan_json = param0;
  this.remaining_count = param1;
  this.candidate_count = param2;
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
function _M0TPB4IterGUsiEE(param0, param1) {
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
function _M0TPB5ArrayGsE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGdE(param0, param1) {
  this.buf = param0;
  this.len = param1;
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
function _M0TPB3MapGiRPC14json4JsonE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB3MapGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB3MapGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB5EntryGiRPC14json4JsonE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB8MutLocalGORPB5EntryGsiEE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGiE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGORPB5EntryGsRPC14json4JsonEE(param0) {
  this.val = param0;
}
function _M0TPB12MutArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(param0, param1, param2) {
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
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards15RawMarkdownLineE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards15RawMarkdownLine(param0, param1, param2, param3) {
  this.line = param0;
  this.offset = param1;
  this.end = param2;
  this.prose = param3;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards15RawMarkdownLineE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards16RawPageTitleLine(param0, param1, param2) {
  this.title = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards12RawPageBlockE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards12RawPageBlock(param0, param1, param2, param3, param4) {
  this.id = param0;
  this.title = param1;
  this.depth = param2;
  this.start = param3;
  this.end = param4;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards12RawPageBlockE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards14RawPageSection(param0, param1, param2, param3) {
  this.start = param0;
  this.end = param1;
  this.title = param2;
  this.depth = param3;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPageOutlineEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards19RawPageOutlineEntry(param0, param1, param2, param3) {
  this.id = param0;
  this.title = param1;
  this.depth = param2;
  this.chars = param3;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards19RawPageOutlineEntryE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUssEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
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
function _M0TP37xmatrix13protocol__mbt17page__diff__cards7LcsNode(param0, param1, param2) {
  this.buffer1_index = param0;
  this.buffer2_index = param1;
  this.chain = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards7LcsNodeE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards13DiffIndexHunkE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards13DiffIndexHunk(param0, param1, param2, param3) {
  this.start1 = param0;
  this.len1 = param1;
  this.start2 = param2;
  this.len2 = param3;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards16Diff3MergeRegion(param0, param1, param2, param3, param4) {
  this.is_ok = param0;
  this.ok = param1;
  this.a = param2;
  this.o = param3;
  this.b = param4;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards9Diff3HunkE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards9Diff3Hunk(param0, param1, param2, param3, param4) {
  this.is_a = param0;
  this.o_start = param1;
  this.o_length = param2;
  this.ab_start = param3;
  this.ab_length = param4;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards16Diff3MergeRegionE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB8MutLocalGRPB5ArrayGsEE(param0) {
  this.val = param0;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageMergeResult(param0, param1, param2) {
  this.ok = param0;
  this.text = param1;
  this.conflicts = param2;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards28RawPageConvergingMergeResult(param0, param1) {
  this.text = param0;
  this.overlaps = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards12DiffCommPart(param0, param1, param2, param3) {
  this.is_common = param0;
  this.common = param1;
  this.buffer1 = param2;
  this.buffer2 = param3;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards12DiffCommPartE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards19RawPageLineDiffPart(param0, param1) {
  this.kind = param0;
  this.lines = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPageLineDiffPartE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards19RawPageLineDiffPartE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards17RawPageChangeGist(param0, param1) {
  this.block_id = param0;
  this.gist = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards17RawPageEditWindow(param0, param1) {
  this.prefix = param0;
  this.suffix = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegment(param0, param1) {
  this.text = param0;
  this.change = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegmentE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPair(param0, param1, param2, param3, param4) {
  this.was = param0;
  this.now = param1;
  this.lcs = param2;
  this.score = param3;
  this.distance = param4;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards15GlimpseHunkLineE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards15GlimpseHunkLineEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards15GlimpseHunkLine(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.uid = param0;
  this.hunk_index = param1;
  this.local_index = param2;
  this.offset = param3;
  this.text = param4;
  this.heading = param5;
  this.block_id = param6;
  this.section = param7;
  this.tokens = param8;
  this.topic = param9;
}
function _M0TPB9ArrayViewGUibEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditGlimpseE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditGlimpse(param0, param1, param2, param3, param4) {
  this.block_id = param0;
  this.section = param1;
  this.kind = param2;
  this.segments = param3;
  this.replaced_text = param4;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegmentE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditGlimpseE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards20RawPageReferenceSpanE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards20RawPageReferenceSpan(param0, param1, param2, param3, param4, param5, param6) {
  this.page_id = param0;
  this.block_id = param1;
  this.has_revision = param2;
  this.revision = param3;
  this.start = param4;
  this.end = param5;
  this.text = param6;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards20RawPageReferenceSpanE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards16RawGitHubFileRef(param0, param1, param2) {
  this.repository = param0;
  this.path = param1;
  this.ref_name = param2;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards21RawPageFileAttachment(param0, param1, param2) {
  this.file = param0;
  this.content_hash = param1;
  this.mime_type = param2;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards12RawPageMedia(param0, param1, param2, param3) {
  this.file = param0;
  this.content_hash = param1;
  this.mime_type = param2;
  this.video = param3;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards14RawDiffKeyHunkE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards14RawDiffKeyHunk(param0, param1, param2, param3) {
  this.start1 = param0;
  this.len1 = param1;
  this.start2 = param2;
  this.len2 = param3;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards14RawDiffKeyHunkE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards12RawAlignPairE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards12RawAlignPairE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards12RawAlignPair(param0, param1) {
  this.removed_index = param0;
  this.added_index = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards8DiffWord(param0, param1, param2) {
  this.key = param0;
  this.json = param1;
  this.text = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards12WordDiffSpanE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards12WordDiffSpan(param0, param1, param2, param3) {
  this.is_kept = param0;
  this.kept = param1;
  this.taken = param2;
  this.put = param3;
}
function _M0TPB9ArrayViewGbE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGiE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards20RawPreparedWordMerge(param0, param1, param2, param3, param4, param5) {
  this.old_middle_len = param0;
  this.new_middle_len = param1;
  this.span_is_kept = param2;
  this.span_kept_ink = param3;
  this.span_taken_ink = param4;
  this.span_put_ink = param5;
}
function _M0TPB5ArrayGbE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards21RawFinalizedWordMerge(param0, param1) {
  this.content_json = param0;
  this.alike = param1;
}
function _M0TPB9ArrayViewGdE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards21RawPageDocDiffSectionE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards21RawPageDocDiffSectionE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards21RawPageDocDiffSection(param0, param1) {
  this.title = param0;
  this.index = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards21RichDiffEntryInternal(param0, param1, param2, param3, param4, param5, param6) {
  this.block_id = param0;
  this.section = param1;
  this.kind = param2;
  this.doc = param3;
  this.replaced_doc = param4;
  this.plain_text = param5;
  this.replaced_plain_text = param6;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards21RichDiffEntryInternalE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB8MutLocalGbE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGsE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGRPC14json4JsonE(param0) {
  this.val = param0;
}
function _M0TPB9ArrayViewGUiRPC14json4JsonEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards20RawNornOptionLeading(param0, param1) {
  this.rest = param0;
  this.recommended = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawNornOptionSplit(param0, param1, param2, param3, param4) {
  this.value = param0;
  this.label = param1;
  this.has_eq = param2;
  this.description = param3;
  this.recommended = param4;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards13RawNornOption(param0, param1, param2, param3, param4, param5) {
  this.value = param0;
  this.label = param1;
  this.description = param2;
  this.preview = param3;
  this.recommended = param4;
  this.takes_words = param5;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGsEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntry(param0, param1, param2, param3, param4) {
  this.question_id = param0;
  this.values = param1;
  this.needs_multi_split = param2;
  this.raw_value = param3;
  this.allow_newline = param4;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards22RawParsedInlineComment(param0, param1, param2, param3, param4, param5, param6) {
  this.target_message_id = param0;
  this.quote = param1;
  this.has_range = param2;
  this.range_start = param3;
  this.range_end = param4;
  this.status = param5;
  this.content = param6;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards25RawCommentReplyOrderInput(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.a_has_seq = param0;
  this.a_seq = param1;
  this.a_has_time = param2;
  this.a_time_ms = param3;
  this.b_has_seq = param4;
  this.b_seq = param5;
  this.b_has_time = param6;
  this.b_time_ms = param7;
  this.id_cmp = param8;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards20RawResolverCandidateE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards14RawListedAgentE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards30RawClassifiedCrystallizeTarget(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.mode = param1;
  this.resolver_name = param2;
  this.is_auto = param3;
  this.error = param4;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawExplicitSubject(param0, param1) {
  this.id = param0;
  this.hard = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards16FoldProjectedRow(param0, param1, param2) {
  this.is_github_slip = param0;
  this.actor = param1;
  this.member_ids = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards16FoldProjectedRowE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards17FoldBufferedTraceE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB8MutLocalGOsE(param0) {
  this.val = param0;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards17FoldBufferedTrace(param0, param1, param2) {
  this.kind = param0;
  this.host_index = param1;
  this.entry = param2;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards22RawFoldSliceProjection(param0, param1) {
  this.base_row_count = param0;
  this.pending_traces = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTrace(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.trace_kind = param0;
  this.host_index = param1;
  this.actor = param2;
  this.has_explicit_subject = param3;
  this.has_next_same_actor = param4;
  this.has_next_fact = param5;
  this.has_prev_same_actor = param6;
  this.has_prev_fact = param7;
}
function _M0TPB9ArrayViewGUiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt17page__diff__cards19RawFoldWindowBounds(param0, param1, param2, param3, param4) {
  this.target_visible_blocks = param0;
  this.min_raw_rows = param1;
  this.max_raw_rows = param2;
  this.floor_index = param3;
  this.initial_start = param4;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS1012GUsiEE = 0;
var _M0MPB4Iter4nextN6constrS1013GUsiEE = 0;
var _M0MPB4Iter4IterN6constrS1030GUsiEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3099 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3100 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3101 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3102 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3103 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3104 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3105 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3106 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3107 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3108 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3109 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3110 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3111 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3112 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3113 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3114 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3115 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3116 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3117 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3118 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3119 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3120 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3121 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3122 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3123 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3124 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3125 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3126 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3127 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3128 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3129 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3130 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3131 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3132 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3133 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3134 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3135 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3136 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3137 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3138 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3139 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3140 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3141 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3142 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3143 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3144 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3145 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3146 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3147 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3148 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3149 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3150 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3151 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3152 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3153 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3154 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3155 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3156 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3157 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3158 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3159 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS3099, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3100, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3101, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3102, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3103, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3104, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3105, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3106, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3107, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3108, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3109, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3110, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3111, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3112, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3113, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3114, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3115, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3116, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3117, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3118, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3119, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3120, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3121, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3122, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3123, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3124, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3125, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3126, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3127, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3128, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3129, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3130, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3131, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3132, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3133, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3134, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3135, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3136, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3137, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3138, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3139, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3140, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3141, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3142, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3143, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3144, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3145, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3146, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3147, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3148, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3149, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3150, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3151, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3152, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3153, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3154, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3155, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3156, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3157, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3158, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS3159];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS3325 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS3624 = 0n;
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5508 = "application/pdf";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5509 = "text/plain";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5510 = "text/markdown";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5511 = "text/csv";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5512 = "application/json";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5513 = "application/zip";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5514 = "audio/mpeg";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5515 = "audio/mp4";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5516 = "audio/aac";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5517 = "audio/wav";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5518 = "audio/flac";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5519 = "audio/ogg";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5520 = "audio/webm";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5521 = "application/msword";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5522 = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5523 = "application/vnd.ms-excel";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5524 = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5525 = "application/vnd.ms-powerpoint";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5526 = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5527 = "application/octet-stream";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5529 = "pdf";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5530 = "txt";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5531 = "md";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5532 = "csv";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5533 = "json";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5534 = "zip";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5535 = "mp3";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5536 = "m4a";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5537 = "aac";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5538 = "wav";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5539 = "flac";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5540 = "ogg";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5541 = "weba";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5542 = "doc";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5543 = "docx";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5544 = "xls";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5545 = "xlsx";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5546 = "ppt";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5547 = "pptx";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5548 = "bin";
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FP37xmatrix13protocol__mbt17page__diff__cards24coalesce__edit__segmentsN6constrS5081 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards24coalesce__edit__segmentsN6constrS5082 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards24coalesce__edit__segmentsN6constrS5083 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards24coalesce__edit__segmentsN6constrS5084 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards24line__segments__internalN6constrS5144 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards24line__segments__internalN6constrS5145 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards24line__segments__internalN6constrS5146 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards24line__segments__internalN6constrS5147 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards25page__edit__glimpses__mbtN6constrS5266 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards25page__edit__glimpses__mbtN6constrS5267 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards25page__edit__glimpses__mbtN6constrS5268 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards38extract__github__file__raw__links__mbtN6schemeS5468 = "xmatrix:github-file/";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards26j__node__plain__text__walkN6constrS5864 = "removed";
var _M0FPC28internal7strconv17parse__scientificN8exp__numS3197 = 0n;
var _M0FP37xmatrix13protocol__mbt17page__diff__cards31shared__words__stats__json__mbtN6recordS5952 = new _M0TP37xmatrix13protocol__mbt17page__diff__cards19RawSharedWordsStats(false, 0, 0, 0, false);
var _M0FP37xmatrix13protocol__mbt17page__diff__cards31shared__words__stats__json__mbtN6recordS5953 = new _M0TP37xmatrix13protocol__mbt17page__diff__cards19RawSharedWordsStats(false, 0, 0, 0, false);
var _M0FP37xmatrix13protocol__mbt17page__diff__cards31shared__words__stats__json__mbtN6recordS5954 = new _M0TP37xmatrix13protocol__mbt17page__diff__cards19RawSharedWordsStats(true, 1, 1, 1, false);
var _M0FP37xmatrix13protocol__mbt17page__diff__cards34extract__diff__sections__json__mbtN6constrS6539 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6633 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6634 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6635 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6636 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6637 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6638 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6639 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6640 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6641 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6recordS6676 = new _M0TP37xmatrix13protocol__mbt17page__diff__cards15RawRichDiffPlan("[]", 0, 0);
var _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6677 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6678 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6679 = "edited";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6680 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6681 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6682 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6683 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6684 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6685 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6686 = "removed";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6687 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6688 = "added";
var _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__anchor__range__strN5tupleS7428 = { _0: false, _1: 0, _2: 0 };
var _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__anchor__range__strN5tupleS7429 = { _0: false, _1: 0, _2: 0 };
var _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__anchor__range__strN5tupleS7430 = { _0: false, _1: 0, _2: 0 };
var _M0FP37xmatrix13protocol__mbt17page__diff__cards16opt__bool__fieldN5tupleS7545 = { _0: true, _1: 0 };
var _M0FP37xmatrix13protocol__mbt17page__diff__cards16opt__bool__fieldN5tupleS7546 = { _0: true, _1: 0 };
var _M0FP37xmatrix13protocol__mbt17page__diff__cards16opt__bool__fieldN5tupleS7547 = { _0: true, _1: 1 };
var _M0FP37xmatrix13protocol__mbt17page__diff__cards16opt__bool__fieldN5tupleS7548 = { _0: true, _1: 2 };
var _M0FP37xmatrix13protocol__mbt17page__diff__cards16opt__bool__fieldN5tupleS7549 = { _0: false, _1: 0 };
var _M0FP37xmatrix13protocol__mbt17page__diff__cards38parse__crystallize__request__json__mbtN6constrS7783 = "{}";
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix13protocol__mbt17page__diff__cards16FoldProjectedRowEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix13protocol__mbt17page__diff__cards16FoldProjectedRowEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGbE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGbEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(dst, dst_offset, src, src_offset, blit_len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPC14byte4Byte7to__hexN14to__hex__digitS967(i) {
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
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS967((b / 16 | 0) & 255));
  if (16 === 0) {
    $panic();
  }
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS967((b % 16 | 0) & 255));
  const _p = _self;
  return _p.val;
}
function _M0IP016_24default__implPB2Eq10not__equalGORPC14json4JsonE(x, y) {
  return !_M0IPC16option6OptionPB2Eq5equalGRPC14json4JsonE(x, y);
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
function _M0MPB4Iter4nextGUsiEE(self) {
  const _func = self.f;
  const result = _func();
  const _bind = self.size_hint;
  if (result === undefined) {
    self.size_hint = _M0MPB4Iter4nextN6constrS1013GUsiEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS1012GUsiEE;
    }
  }
  return result;
}
function _M0MPC13int3Int18to__string_2einner(self, radix) {
  return _M0FPB19int__to__string__js(self, radix);
}
function _M0MPB4Iter4IterGUsiEE(f, size_hint) {
  let size_hint$2;
  if (size_hint === undefined) {
    size_hint$2 = undefined;
  } else {
    const _Some = size_hint;
    const _n = _Some;
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS1030GUsiEE;
  }
  return new _M0TPB4IterGUsiEE(f, size_hint$2);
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
function _M0MPC15array5Array8capacityGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGbE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array7reallocGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(self, new_cap);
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
function _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(self, self.len + 1 | 0);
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
function _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(array) {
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
function _M0MPC15array10FixedArray11from__arrayGbE(array) {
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
function _M0MPC15array5Array20unsafe__make__uninitGsE(len) {
  return new _M0TPB5ArrayGsE(new Array(len), len);
}
function _M0MPC15array5Array20unsafe__make__uninitGdE(len) {
  return new _M0TPB5ArrayGdE(new Array(len), len);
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
function _M0FPB8new__mapGiRPC14json4JsonE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGiRPC14json4JsonE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGsiE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsiE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0FPB8new__mapGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0MPB3Map20add__entry__to__tailGiRPC14json4JsonE(self, idx, entry) {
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
function _M0MPB3Map20add__entry__to__tailGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, idx, entry) {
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
function _M0MPB3Map20add__entry__to__tailGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, idx, entry) {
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
function _M0MPB3Map10set__entryGiRPC14json4JsonE(self, entry, new_idx) {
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
function _M0MPB3Map10set__entryGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, entry, new_idx) {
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
function _M0MPB3Map10set__entryGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, entry, new_idx) {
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
function _M0MPB3Map10push__awayGiRPC14json4JsonE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGiRPC14json4JsonE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGiRPC14json4JsonE(self, entry$2, idx$2);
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
function _M0MPB3Map10push__awayGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, entry$2, idx$2);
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
function _M0MPB3Map10push__awayGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, entry$2, idx$2);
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
function _M0MPB3Map20rehash__place__entryGiRPC14json4JsonE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGiRPC14json4JsonE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGiRPC14json4JsonE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGiRPC14json4JsonE(self, idx, outer);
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
function _M0MPB3Map20rehash__place__entryGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, idx, outer);
        return undefined;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, idx, outer);
        return undefined;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map4growGiRPC14json4JsonE(self) {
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
      _M0MPB3Map20rehash__place__entryGiRPC14json4JsonE(self, _e);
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
function _M0MPB3Map4growGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self) {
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
      _M0MPB3Map20rehash__place__entryGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, _e);
      _tmp = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map4growGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self) {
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
      _M0MPB3Map20rehash__place__entryGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, _e);
      _tmp = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGiRPC14json4JsonE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGiRPC14json4JsonE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGiRPC14json4JsonE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGiRPC14json4JsonE(self, idx, entry);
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
          _M0MPB3Map4growGiRPC14json4JsonE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGiRPC14json4JsonE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGiRPC14json4JsonE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGiRPC14json4JsonE(self, idx, entry);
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
function _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, idx, entry);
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
          _M0MPB3Map4growGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, idx, entry);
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
          _M0MPB3Map4growGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3setGiRPC14json4JsonE(self, key, value) {
  _M0MPB3Map15set__with__hashGiRPC14json4JsonE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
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
function _M0MPB3Map3setGsRPB5ArrayGsEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGsEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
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
function _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, key, value) {
  _M0MPB3Map15set__with__hashGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
}
function _M0MPB3Map3setGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, key, value) {
  _M0MPB3Map15set__with__hashGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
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
function _M0MPB3Map3MapGiRPC14json4JsonE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGiRPC14json4JsonE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGiRPC14json4JsonE(m, e._0, e._1);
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
function _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3getGiRPC14json4JsonE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(self, key) {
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
function _M0MPB3Map3getGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, key) {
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
function _M0MPB3Map3getGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(self, key) {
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
function _M0MPB3Map8containsGiRPC14json4JsonE(self, key) {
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
function _M0MPB3Map8containsGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(self, key) {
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
function _M0MPB3Map8containsGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, key) {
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
function _M0MPB3Map4iterGsiE(self) {
  const curr_entry = new _M0TPB8MutLocalGORPB5EntryGsiEE(self.head);
  const len = self.size;
  const remaining = new _M0TPB8MutLocalGiE(len);
  return _M0MPB4Iter4IterGUsiEE(() => {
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
function _M0MPB3Map4iterGsRPC14json4JsonE(self) {
  const curr_entry = new _M0TPB8MutLocalGORPB5EntryGsRPC14json4JsonEE(self.head);
  const len = self.size;
  const remaining = new _M0TPB8MutLocalGiE(len);
  return _M0MPB4Iter4IterGUsiEE(() => {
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
function _M0MPB3Map5iter2GsiE(self) {
  return _M0MPB3Map4iterGsiE(self);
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
function _M0MPB5Iter24nextGsiE(self) {
  return _M0MPB4Iter4nextGUsiEE(self);
}
function _M0MPB5Iter24nextGsRPC14json4JsonE(self) {
  return _M0MPB4Iter4nextGUsiEE(self);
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
function _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, i, j) {
  const temp = arr.buf[arr.start + i | 0];
  arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
  arr.buf[arr.start + j | 0] = temp;
}
function _M0MPC15array12MutArrayView5sliceGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, start, end) {
  const _bind = arr.end - arr.start | 0;
  if (start < 0 || (start > end || end > _bind)) {
    $panic();
  }
  return new _M0TPB12MutArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr.buf, start + arr.start | 0, end + arr.start | 0);
}
function _M0MPC15array12MutArrayView14rev__in__placeGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr) {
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
function _M0FPB23fixed__bubble__sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, cmp) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, j, j - 1 | 0);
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
function _M0FPB24fixed__choose__pivot__byN7sort__2S2897GRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(_env, a, b) {
  const swaps = _env._2;
  const cmp = _env._1;
  const arr = _env._0;
  if (cmp(arr.buf[arr.start + a | 0], arr.buf[arr.start + b | 0]) > 0) {
    _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, a, b);
    swaps.val = swaps.val + 1 | 0;
    return;
  } else {
    return;
  }
}
function _M0FPB24fixed__choose__pivot__byN7sort__3S2898GRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(_env, a, b, c) {
  _M0FPB24fixed__choose__pivot__byN7sort__2S2897GRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(_env, a, b);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2897GRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(_env, b, c);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2897GRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(_env, a, b);
}
function _M0FPB24fixed__choose__pivot__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, cmp) {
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
      _M0FPB24fixed__choose__pivot__byN7sort__3S2898GRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2898GRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2898GRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB24fixed__choose__pivot__byN7sort__3S2898GRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(_env, a, b, c);
  }
  if (swaps.val === 12) {
    _M0MPC15array12MutArrayView14rev__in__placeGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr);
    return { _0: (len - b | 0) - 1 | 0, _1: true };
  } else {
    return { _0: b, _1: swaps.val === 0 };
  }
}
function _M0FPB21fixed__sift__down__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, index, cmp) {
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
      _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, index$2, child$2);
      _tmp = child$2;
      _tmp$2 = (Math.imul(child$2, 2) | 0) + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB21fixed__heap__sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, cmp) {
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
      _M0FPB21fixed__sift__down__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, i, cmp);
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
      _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, 0, i);
      _M0FPB21fixed__sift__down__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(_M0MPC15array12MutArrayView5sliceGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, 0, i), 0, cmp);
      _tmp$3 = i - 1 | 0;
      _tmp$4 = i > 1;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB20fixed__partition__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, cmp, pivot_index) {
  _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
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
          _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, i, j);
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
      _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
      return { _0: i, _1: partitioned };
    }
  }
}
function _M0FPB28fixed__try__bubble__sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, cmp) {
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
          _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, j, j - 1 | 0);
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
function _M0FPB22fixed__quick__sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr, cmp, pred, limit) {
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
        _M0FPB23fixed__bubble__sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr$2, cmp);
      }
      return undefined;
    }
    if (limit$2 === 0) {
      _M0FPB21fixed__heap__sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr$2, cmp);
      return undefined;
    }
    const _bind = _M0FPB24fixed__choose__pivot__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr$2, cmp);
    const _pivot_index = _bind._0;
    const _likely_sorted = _bind._1;
    if (was_partitioned && (balanced && _likely_sorted)) {
      if (_M0FPB28fixed__try__bubble__sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr$2, cmp)) {
        return undefined;
      }
    }
    const _bind$2 = _M0FPB20fixed__partition__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr$2, cmp, _pivot_index);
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
        _tmp$2 = _M0MPC15array12MutArrayView5sliceGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr$2, i, len);
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
    const left = _M0MPC15array12MutArrayView5sliceGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr$2, 0, _pivot);
    const right = _M0MPC15array12MutArrayView5sliceGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(arr$2, _pivot + 1 | 0, len);
    if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
      _M0FPB22fixed__quick__sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(left, cmp, pred$2, limit$3);
      _tmp = limit$3;
      _tmp$2 = right;
      _tmp$3 = arr$2.buf[arr$2.start + _pivot | 0];
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    } else {
      _M0FPB22fixed__quick__sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(right, cmp, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
      _tmp = limit$3;
      _tmp$2 = left;
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    }
  }
}
function _M0MPC15array12MutArrayView8sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, cmp) {
  _M0FPB22fixed__quick__sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, cmp, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
}
function _M0MPC15array5Array8sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self, cmp) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView8sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(new _M0TPB12MutArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(self.buf, 0, _bind), cmp);
}
function _M0MPC15array5Array4makeGsE(len, elem) {
  const arr = _M0MPC15array5Array20unsafe__make__uninitGsE(len);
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
function _M0MPC15array5Array4makeGdE(len, elem) {
  const arr = _M0MPC15array5Array20unsafe__make__uninitGdE(len);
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
function _M0MPC15array5Array3popGiE(self) {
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS3197, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS3325;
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
    return _M0FPC14json12checked__mulN6constrS3624;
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
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(_vec, value$2);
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
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(vec, value);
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
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(cache, "\n");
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
          const _bind$2 = _M0MPB4Iter4nextGUsiEE(_iterator);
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
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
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
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(c) {
  return c >= 9 && c <= 13 || (c === 32 || (c === 160 || (c === 5760 || (c >= 8192 && c <= 8202 || (c === 8232 || (c === 8233 || (c === 8239 || (c === 8287 || (c === 12288 || c === 65279)))))))));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21is__ascii__lower__hex(c) {
  return c >= 48 && c <= 57 || c >= 97 && c <= 102;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards14is__ascii__hex(c) {
  return c >= 48 && c <= 57 || (c >= 65 && c <= 70 || c >= 97 && c <= 102);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards17is__ascii__letter(c) {
  return c >= 65 && c <= 90 || c >= 97 && c <= 122;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__ascii__alnum(c) {
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards17is__ascii__letter(c) || c >= 48 && c <= 57;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards15is__ascii__word(c) {
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__ascii__alnum(c) || c === 95;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(s, i) {
  const n = s.length;
  const cu = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
  if (cu >= 55296 && cu <= 56319 && (i + 1 | 0) < n) {
    const _tmp = i + 1 | 0;
    const lo = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
    if (lo >= 56320 && lo <= 57343) {
      const cp = (65536 + (cu - 55296 << 10) | 0) + (lo - 56320 | 0) | 0;
      return { _0: cp, _1: 2 };
    }
  }
  return { _0: cu, _1: 1 };
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards19count__code__points(s) {
  const n = s.length;
  let i = 0;
  let count = 0;
  while (true) {
    if (i < n) {
      const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(s, i);
      const _step = _bind._1;
      count = count + 1 | 0;
      i = i + _step | 0;
      continue;
    } else {
      break;
    }
  }
  return count;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards11is__cjk__cp(cp) {
  return cp >= 19968 && cp <= 40959 || (cp >= 13312 && cp <= 19903 || (cp >= 131072 && cp <= 173791 || (cp >= 173824 && cp <= 191471 || (cp >= 196608 && cp <= 201551 || (cp >= 63744 && cp <= 64255 || (cp >= 194560 && cp <= 195103 || (cp >= 11904 && cp <= 12255 || (cp === 12293 || (cp === 12295 || (cp >= 12321 && cp <= 12329 || (cp >= 12344 && cp <= 12347 || (cp >= 12353 && cp <= 12438 || (cp >= 12445 && cp <= 12447 || (cp >= 12449 && cp <= 12538 || (cp >= 12541 && cp <= 12543 || (cp >= 12784 && cp <= 12799 || (cp >= 65382 && cp <= 65391 || (cp >= 65393 && cp <= 65437 || (cp >= 44032 && cp <= 55203 || (cp >= 4352 && cp <= 4607 || (cp >= 12593 && cp <= 12686 || (cp >= 43360 && cp <= 43388 || cp >= 55216 && cp <= 55291))))))))))))))))))))));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23is__unicode__letter__cp(cp) {
  if (cp < 128) {
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards17is__ascii__letter(cp);
  }
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards11is__cjk__cp(cp)) {
    return true;
  }
  return cp === 170 || (cp === 181 || (cp === 186 || (cp >= 192 && cp <= 214 || (cp >= 216 && cp <= 246 || (cp >= 248 && cp <= 767 || (cp >= 880 && cp <= 887 || (cp >= 890 && cp <= 893 || (cp === 895 || (cp === 902 || (cp >= 904 && cp <= 906 || (cp === 908 || (cp >= 910 && cp <= 929 || (cp >= 931 && cp <= 1023 || (cp >= 1024 && cp <= 1153 || (cp >= 1162 && cp <= 1327 || (cp >= 1329 && cp <= 1415 || (cp >= 1488 && cp <= 1514 || (cp >= 1568 && cp <= 1610 || (cp >= 1646 && cp <= 1747 || (cp >= 2308 && cp <= 2361 || (cp >= 3585 && cp <= 3632 || (cp >= 3634 && cp <= 3635 || (cp >= 3648 && cp <= 3654 || (cp >= 7680 && cp <= 8191 || (cp >= 65313 && cp <= 65338 || cp >= 65345 && cp <= 65370)))))))))))))))))))))))));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23is__unicode__number__cp(cp) {
  if (cp < 128) {
    return cp >= 48 && cp <= 57;
  }
  return cp === 178 || (cp === 179 || (cp === 185 || (cp >= 188 && cp <= 190 || (cp >= 1632 && cp <= 1641 || (cp >= 1776 && cp <= 1785 || (cp >= 2406 && cp <= 2415 || (cp >= 8528 && cp <= 8585 || cp >= 65296 && cp <= 65305)))))));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21is__unicode__mark__cp(cp) {
  return cp >= 768 && cp <= 879 || (cp >= 1155 && cp <= 1161 || (cp >= 1425 && cp <= 1469 || (cp >= 1611 && cp <= 1631 || (cp >= 6832 && cp <= 6911 || (cp >= 7616 && cp <= 7679 || (cp >= 8400 && cp <= 8447 || cp >= 65056 && cp <= 65071))))));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards28to__lower__ascii__latin1__cp(cp) {
  return cp >= 65 && cp <= 90 ? cp + 32 | 0 : cp >= 192 && cp <= 214 || cp >= 216 && cp <= 222 ? cp + 32 | 0 : cp;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards14to__lower__str(s) {
  const n = s.length;
  let changed = false;
  let i = 0;
  while (true) {
    if (i < n) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards28to__lower__ascii__latin1__cp(c) !== c) {
        changed = true;
        break;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!changed) {
    return s;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let j = 0;
  while (true) {
    if (j < n) {
      const _tmp = j;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      const lc = _M0FP37xmatrix13protocol__mbt17page__diff__cards28to__lower__ascii__latin1__cp(c);
      if (lc !== c) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, lc);
      } else {
        const _p = s.substring(j, j + 1 | 0);
        sb.val = `${sb.val}${_p}`;
      }
      j = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards17trim__js__ws__end(s) {
  const n = s.length;
  let end = n;
  while (true) {
    let _tmp;
    if (end > 0) {
      const _tmp$2 = end - 1 | 0;
      _tmp = _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return end === n ? s : s.substring(0, end);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(s) {
  const n = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < n) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  let end = n;
  while (true) {
    let _tmp;
    if (end > start) {
      const _tmp$2 = end - 1 | 0;
      _tmp = _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return start === 0 && end === n ? s : s.substring(start, end);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards9is__blank(s) {
  const n = s.length;
  let i = 0;
  while (true) {
    if (i < n) {
      const _tmp = i;
      if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob())) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards20trim__end__char__set(s, chars) {
  let end = s.length;
  const clen = chars.length;
  while (true) {
    if (end > 0) {
      const _tmp = end - 1 | 0;
      const cu = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      let found = false;
      let _tmp$2 = 0;
      while (true) {
        const j = _tmp$2;
        if (j < clen) {
          if ((j >>> 0 < chars.length ? chars.charCodeAt(j) : $oob()) === cu) {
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
        break;
      }
      end = end - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return end === s.length ? s : s.substring(0, end);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards18trim__bounded__str(s, max_len) {
  const trimmed = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(s);
  return trimmed.length === 0 ? undefined : trimmed.length > max_len ? trimmed.substring(0, max_len) : trimmed;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23collapse__ws__and__trim(s) {
  const n = s.length;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  let pending_space = false;
  let wrote_any = false;
  while (true) {
    if (i < n) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(c)) {
        if (wrote_any) {
          pending_space = true;
        }
        i = i + 1 | 0;
      } else {
        if (pending_space) {
          _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
          pending_space = false;
        }
        const start = i;
        i = i + 1 | 0;
        while (true) {
          let _tmp$2;
          if (i < n) {
            const _tmp$3 = i;
            _tmp$2 = !_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob());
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
        const _p = s.substring(start, i);
        sb.val = `${sb.val}${_p}`;
        wrote_any = true;
      }
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(s, prefix, at) {
  const plen = prefix.length;
  if (at < 0 || (at + plen | 0) > s.length) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < plen) {
      const _tmp$2 = at + i | 0;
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards15ends__with__str(s, suffix) {
  const slen = suffix.length;
  const n = s.length;
  if (slen > n) {
    return false;
  }
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(s, suffix, n - slen | 0);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards14index__of__str(haystack, needle, from) {
  const hlen = haystack.length;
  const nlen = needle.length;
  if (nlen === 0) {
    return from < 0 ? 0 : from > hlen ? hlen : from;
  }
  const start = from < 0 ? 0 : from;
  if ((start + nlen | 0) > hlen) {
    return -1;
  }
  const first = 0 >>> 0 < needle.length ? needle.charCodeAt(0) : $oob();
  const limit = hlen - nlen | 0;
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i <= limit) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(s, target, from) {
  const n = s.length;
  const start = from < 0 ? 0 : from;
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i < n) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards16split__lines__lf(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const n = s.length;
  let start = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === 10) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, s.substring(start, i));
        start = i + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, s.substring(start, n));
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards18split__lines__crlf(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const n = s.length;
  let start = 0;
  let i = 0;
  while (true) {
    if (i < n) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (c === 10) {
        let end;
        let _tmp$2;
        if (i > start) {
          const _tmp$3 = i - 1 | 0;
          _tmp$2 = (_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob()) === 13;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          end = i - 1 | 0;
        } else {
          end = i;
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, s.substring(start, end));
        start = i + 1 | 0;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, s.substring(start, n));
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22split__lines__keep__lf(text) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const n = text.length;
  if (n === 0) {
    return out;
  }
  let start = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if ((i >>> 0 < text.length ? text.charCodeAt(i) : $oob()) === 10) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(start, i + 1 | 0));
        start = i + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (start < n) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(start, n));
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards17strip__html__tags(html) {
  const n = html.length;
  const first = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(html, 60, 0);
  if (first < 0) {
    return html;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let index = 0;
  while (true) {
    if (index < n) {
      const open = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(html, 60, index);
      if (open < 0) {
        break;
      }
      let end;
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(html, "<!--", open)) {
        const comment_end = _M0FP37xmatrix13protocol__mbt17page__diff__cards14index__of__str(html, "-->", open + 4 | 0);
        if (comment_end >= 0) {
          end = comment_end + 3 | 0;
        } else {
          const gt = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(html, 62, open + 1 | 0);
          end = gt >= 0 ? gt + 1 | 0 : 0;
        }
      } else {
        const gt = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(html, 62, open + 1 | 0);
        end = gt >= 0 ? gt + 1 | 0 : 0;
      }
      if (end === 0) {
        break;
      }
      if (open > index) {
        const _p = html.substring(index, open);
        sb.val = `${sb.val}${_p}`;
      }
      index = end;
      continue;
    } else {
      break;
    }
  }
  if (index < n) {
    const _p = html.substring(index, n);
    sb.val = `${sb.val}${_p}`;
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards40strip__html__tags__outside__inline__code(text) {
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(text, 96, 0) < 0) {
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards17strip__html__tags(text);
  }
  const n = text.length;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  let plain_start = 0;
  while (true) {
    if (i < n) {
      const _tmp = i;
      if ((_tmp >>> 0 < text.length ? text.charCodeAt(_tmp) : $oob()) !== 96) {
        i = i + 1 | 0;
        continue;
      }
      let tick_end = i;
      while (true) {
        let _tmp$2;
        if (tick_end < n) {
          const _tmp$3 = tick_end;
          _tmp$2 = (_tmp$3 >>> 0 < text.length ? text.charCodeAt(_tmp$3) : $oob()) === 96;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          tick_end = tick_end + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const ticks = text.substring(i, tick_end);
      const close = _M0FP37xmatrix13protocol__mbt17page__diff__cards14index__of__str(text, ticks, tick_end);
      if (close < 0) {
        i = tick_end;
        continue;
      }
      if (i > plain_start) {
        const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards17strip__html__tags(text.substring(plain_start, i));
        sb.val = `${sb.val}${_p}`;
      }
      const _p = text.substring(tick_end, close);
      sb.val = `${sb.val}${_p}`;
      i = close + ticks.length | 0;
      plain_start = i;
      continue;
    } else {
      break;
    }
  }
  if (plain_start < n) {
    const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards17strip__html__tags(text.substring(plain_start, n));
    sb.val = `${sb.val}${_p}`;
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23is__sentinel__undefined(v) {
  if (v.$tag === 6) {
    const _Object = v;
    const _m = _Object._0;
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, "\u0000$xm");
    if (_bind === undefined) {
      return false;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _x$2 = _String._0;
        if (_x$2 === "u") {
          return true;
        } else {
          return false;
        }
      } else {
        return false;
      }
    }
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__sentinel__envelope(raw_json) {
  if (raw_json.length === 0) {
    return undefined;
  }
  let parsed;
  let _try_err;
  _L: {
    _L$2: {
      const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(raw_json, 0, raw_json.length), 128, false, false);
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(v) {
  if (v.$tag === 6) {
    const _Object = v;
    const _m = _Object._0;
    return _M0MPB3Map8containsGsRPC14json4JsonE(_m, "\u0000$xm") ? undefined : _m;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards31parse__non__neg__safe__int__str(s) {
  const n = s.length;
  if (n === 0 || n > 9) {
    return undefined;
  }
  let acc = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25has__js__line__terminator(s, start) {
  const n = s.length;
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c === 10 || (c === 13 || (c === 8232 || c === 8233))) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards28next__fence__state__internal(fence, line) {
  const n = line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < n) {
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
  if (i >= n) {
    return { _0: fence, _1: false };
  }
  const _tmp = i;
  const ch = _tmp >>> 0 < line.length ? line.charCodeAt(_tmp) : $oob();
  if (ch !== 96 && ch !== 126) {
    return { _0: fence, _1: false };
  }
  const m_start = i;
  while (true) {
    let _tmp$2;
    if (i < n) {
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
  const m_len = i - m_start | 0;
  if (m_len < 3) {
    return { _0: fence, _1: false };
  }
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards25has__js__line__terminator(line, i)) {
    return { _0: fence, _1: false };
  }
  const marker = line.substring(m_start, i);
  const tail = line.substring(i, n);
  if (fence === undefined) {
    const opens = ch !== 96 || _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(tail, 96, 0) < 0;
    return { _0: opens ? marker : undefined, _1: true };
  } else {
    const _Some = fence;
    const _cur = _Some;
    const cur_ch = 0 >>> 0 < _cur.length ? _cur.charCodeAt(0) : $oob();
    return ch === cur_ch && (m_len >= _cur.length && _M0FP37xmatrix13protocol__mbt17page__diff__cards9is__blank(tail)) ? { _0: undefined, _1: true } : { _0: fence, _1: true };
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards20markdown__lines__arr(markdown) {
  const raw_lines = _M0FP37xmatrix13protocol__mbt17page__diff__cards16split__lines__lf(markdown);
  const count = raw_lines.len;
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards15RawMarkdownLineE([], 0);
  let offset = 0;
  let fence = undefined;
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < count) {
      if (idx < 0 || idx >= raw_lines.len) {
        $panic();
      }
      const line = raw_lines.buf[idx];
      const end = (offset + line.length | 0) + (idx < (count - 1 | 0) ? 1 : 0) | 0;
      const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards28next__fence__state__internal(fence, line);
      const _next_fence = _bind._0;
      const _is_fence = _bind._1;
      fence = _next_fence;
      const _bind$2 = fence;
      const prose = _bind$2 === undefined ? !_is_fence : false;
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, new _M0TP37xmatrix13protocol__mbt17page__diff__cards15RawMarkdownLine(line, offset, end, prose));
      offset = end;
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards20markdown__lines__mbt(markdown) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards20markdown__lines__arr(markdown);
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards15RawMarkdownLineE(_bind.buf, 0, _bind.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards20heading__text__clean(raw) {
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards17trim__js__ws__end(_M0FP37xmatrix13protocol__mbt17page__diff__cards20trim__end__char__set(_M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(raw), "#"));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards19match__atx__heading(line) {
  const n = line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < n) {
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
  const h_start = i;
  while (true) {
    let _tmp;
    if (i < n) {
      const _tmp$2 = i;
      _tmp = (_tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob()) === 35;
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
  const depth = i - h_start | 0;
  if (depth < 1 || depth > 6) {
    return undefined;
  }
  const ws_start = i;
  while (true) {
    let _tmp;
    if (i < n) {
      let _tmp$2;
      const _tmp$3 = i;
      if ((_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 32) {
        _tmp$2 = true;
      } else {
        const _tmp$4 = i;
        _tmp$2 = (_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob()) === 9;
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
  if (i === n) {
    return { _0: depth, _1: "" };
  }
  if (i === ws_start) {
    return undefined;
  }
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards25has__js__line__terminator(line, i)) {
    return undefined;
  }
  return { _0: depth, _1: line.substring(i, n) };
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards24match__setext__underline(line) {
  const n = line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < n) {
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
  if (i >= n) {
    return 0;
  }
  const _tmp = i;
  const ch = _tmp >>> 0 < line.length ? line.charCodeAt(_tmp) : $oob();
  if (ch !== 61 && ch !== 45) {
    return 0;
  }
  while (true) {
    let _tmp$2;
    if (i < n) {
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
  while (true) {
    let _tmp$2;
    if (i < n) {
      let _tmp$3;
      const _tmp$4 = i;
      if ((_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob()) === 32) {
        _tmp$3 = true;
      } else {
        const _tmp$5 = i;
        _tmp$3 = (_tmp$5 >>> 0 < line.length ? line.charCodeAt(_tmp$5) : $oob()) === 9;
      }
      _tmp$2 = _tmp$3;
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
  if (i !== n) {
    return 0;
  }
  return ch === 61 ? 1 : 2;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21is__non__setext__line(line) {
  const n = line.length;
  if (n === 0) {
    return false;
  }
  if ((0 >>> 0 < line.length ? line.charCodeAt(0) : $oob()) === 9) {
    return true;
  }
  let spaces = 0;
  while (true) {
    let _tmp;
    if (spaces < n) {
      const _tmp$2 = spaces;
      _tmp = (_tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob()) === 32;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      spaces = spaces + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (spaces >= 4) {
    return true;
  }
  if (spaces >= n) {
    return false;
  }
  const _tmp = spaces;
  const c = _tmp >>> 0 < line.length ? line.charCodeAt(_tmp) : $oob();
  if (c === 62) {
    return true;
  }
  if (c === 35) {
    let k = spaces;
    while (true) {
      let _tmp$2;
      if (k < n) {
        const _tmp$3 = k;
        _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) === 35;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        k = k + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const cnt = k - spaces | 0;
    if (cnt >= 1 && cnt <= 6) {
      let _tmp$2;
      if (k === n) {
        _tmp$2 = true;
      } else {
        let _tmp$3;
        const _tmp$4 = k;
        if ((_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob()) === 32) {
          _tmp$3 = true;
        } else {
          const _tmp$5 = k;
          _tmp$3 = (_tmp$5 >>> 0 < line.length ? line.charCodeAt(_tmp$5) : $oob()) === 9;
        }
        _tmp$2 = _tmp$3;
      }
      if (_tmp$2) {
        return true;
      }
    }
  }
  if ((c === 45 || (c === 43 || c === 42)) && (spaces + 1 | 0) < n) {
    const _tmp$2 = spaces + 1 | 0;
    const nc = _tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob();
    if (nc === 32 || nc === 9) {
      return true;
    }
  }
  if (c >= 48 && c <= 57) {
    let k = spaces;
    while (true) {
      let _tmp$2;
      if (k < n) {
        const _tmp$3 = k;
        const _p = _tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob();
        _tmp$2 = _p >= 48 && _p <= 57;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        k = k + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const dlen = k - spaces | 0;
    if (dlen >= 1 && (dlen <= 9 && (k + 1 | 0) < n)) {
      const _tmp$2 = k;
      const sep = _tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob();
      const _tmp$3 = k + 1 | 0;
      const ws = _tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob();
      if ((sep === 46 || sep === 41) && (ws === 32 || ws === 9)) {
        return true;
      }
    }
  }
  if (c === 42 || (c === 95 || c === 45)) {
    let k = spaces;
    let sym_count = 0;
    let valid = true;
    while (true) {
      if (k < n) {
        const _tmp$2 = k;
        const ch = _tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob();
        if (ch === 42 || (ch === 95 || ch === 45)) {
          sym_count = sym_count + 1 | 0;
          k = k + 1 | 0;
          while (true) {
            let _tmp$3;
            if (k < n) {
              let _tmp$4;
              const _tmp$5 = k;
              if ((_tmp$5 >>> 0 < line.length ? line.charCodeAt(_tmp$5) : $oob()) === 32) {
                _tmp$4 = true;
              } else {
                const _tmp$6 = k;
                _tmp$4 = (_tmp$6 >>> 0 < line.length ? line.charCodeAt(_tmp$6) : $oob()) === 9;
              }
              _tmp$3 = _tmp$4;
            } else {
              _tmp$3 = false;
            }
            if (_tmp$3) {
              k = k + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        } else {
          valid = false;
          break;
        }
        continue;
      } else {
        break;
      }
    }
    if (valid && sym_count >= 3) {
      return true;
    }
  }
  return false;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards24page__heading__slug__mbt(text) {
  const stripped = _M0FP37xmatrix13protocol__mbt17page__diff__cards17strip__html__tags(_M0FP37xmatrix13protocol__mbt17page__diff__cards14to__lower__str(_M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(text)));
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const n = stripped.length;
  let i = 0;
  let out_len = 0;
  while (true) {
    if (i < n && out_len < 180) {
      const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(stripped, i);
      const _cp = _bind._0;
      const _step = _bind._1;
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_cp)) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, 45);
        out_len = out_len + 1 | 0;
      } else {
        if (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__unicode__letter__cp(_cp) || (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__unicode__number__cp(_cp) || (_cp === 95 || _cp === 45))) {
          if ((out_len + _step | 0) <= 180) {
            const _p = stripped.substring(i, i + _step | 0);
            sb.val = `${sb.val}${_p}`;
            out_len = out_len + _step | 0;
          } else {
            break;
          }
        }
      }
      i = i + _step | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22page__title__line__mbt(markdown) {
  const entries = _M0FP37xmatrix13protocol__mbt17page__diff__cards20markdown__lines__arr(markdown);
  const _bind = entries.len;
  const _bind$2 = entries.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const entry = _bind$2[_];
      _L: {
        if (!entry.prose) {
          break _L;
        }
        const line = entry.line;
        const n = line.length;
        let i = 0;
        while (true) {
          let _tmp$2;
          if (i < n) {
            let _tmp$3;
            if (i < 3) {
              const _tmp$4 = i;
              _tmp$3 = (_tmp$4 >>> 0 < line.length ? line.charCodeAt(_tmp$4) : $oob()) === 32;
            } else {
              _tmp$3 = false;
            }
            _tmp$2 = _tmp$3;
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
        if (i >= n) {
          _tmp$2 = true;
        } else {
          const _tmp$3 = i;
          _tmp$2 = (_tmp$3 >>> 0 < line.length ? line.charCodeAt(_tmp$3) : $oob()) !== 35;
        }
        if (_tmp$2) {
          break _L;
        }
        const after_hash = i + 1 | 0;
        if (after_hash === n) {
          return new _M0TP37xmatrix13protocol__mbt17page__diff__cards16RawPageTitleLine("", entry.offset, entry.offset + n | 0);
        }
        const sep = after_hash >>> 0 < line.length ? line.charCodeAt(after_hash) : $oob();
        if (sep === 32 || sep === 9) {
          let t_start = after_hash + 1 | 0;
          while (true) {
            let _tmp$3;
            if (t_start < n) {
              let _tmp$4;
              const _tmp$5 = t_start;
              if ((_tmp$5 >>> 0 < line.length ? line.charCodeAt(_tmp$5) : $oob()) === 32) {
                _tmp$4 = true;
              } else {
                const _tmp$6 = t_start;
                _tmp$4 = (_tmp$6 >>> 0 < line.length ? line.charCodeAt(_tmp$6) : $oob()) === 9;
              }
              _tmp$3 = _tmp$4;
            } else {
              _tmp$3 = false;
            }
            if (_tmp$3) {
              t_start = t_start + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const title = _M0FP37xmatrix13protocol__mbt17page__diff__cards20trim__end__char__set(line.substring(t_start, n), " \t\r");
          return new _M0TP37xmatrix13protocol__mbt17page__diff__cards16RawPageTitleLine(title, entry.offset, entry.offset + n | 0);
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards26sanitize__page__title__mbt(raw, stripped) {
  const cleaned = !(stripped === raw) ? _M0FP37xmatrix13protocol__mbt17page__diff__cards23collapse__ws__and__trim(stripped) : _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(raw);
  return cleaned.length > 0 ? cleaned : undefined;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__arr(markdown) {
  const blocks = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards12RawPageBlockE([], 0);
  const _bind = [];
  const seen = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  const line_entries = _M0FP37xmatrix13protocol__mbt17page__diff__cards20markdown__lines__arr(markdown);
  let cur_idx = -1;
  let i = 0;
  while (true) {
    if (i < line_entries.len) {
      const _bind$2 = i;
      if (_bind$2 < 0 || _bind$2 >= line_entries.len) {
        $panic();
      }
      const entry = line_entries.buf[_bind$2];
      let matched_title = undefined;
      let matched_depth = 0;
      let matched_end = entry.end;
      if (entry.prose) {
        const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19match__atx__heading(entry.line);
        if (_bind$3 === undefined) {
          let _tmp;
          if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards9is__blank(entry.line)) {
            let _tmp$2;
            if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards21is__non__setext__line(entry.line)) {
              let _tmp$3;
              if ((i + 1 | 0) < line_entries.len) {
                const _bind$4 = i + 1 | 0;
                if (_bind$4 < 0 || _bind$4 >= line_entries.len) {
                  $panic();
                }
                _tmp$3 = line_entries.buf[_bind$4].prose;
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
            const _bind$4 = i + 1 | 0;
            if (_bind$4 < 0 || _bind$4 >= line_entries.len) {
              $panic();
            }
            const ul_depth = _M0FP37xmatrix13protocol__mbt17page__diff__cards24match__setext__underline(line_entries.buf[_bind$4].line);
            if (ul_depth > 0) {
              matched_title = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(entry.line);
              matched_depth = ul_depth;
              const _bind$5 = i + 1 | 0;
              if (_bind$5 < 0 || _bind$5 >= line_entries.len) {
                $panic();
              }
              matched_end = line_entries.buf[_bind$5].end;
              i = i + 1 | 0;
            }
          }
        } else {
          const _Some = _bind$3;
          const _x = _Some;
          const _d = _x._0;
          const _raw_t = _x._1;
          matched_title = _M0FP37xmatrix13protocol__mbt17page__diff__cards20heading__text__clean(_raw_t);
          matched_depth = _d;
        }
      }
      const _bind$3 = matched_title;
      if (_bind$3 === undefined) {
        if (cur_idx < 0 && !_M0FP37xmatrix13protocol__mbt17page__diff__cards9is__blank(entry.line)) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(blocks, new _M0TP37xmatrix13protocol__mbt17page__diff__cards12RawPageBlock("", "", 0, 0, entry.end));
          cur_idx = blocks.len - 1 | 0;
        }
      } else {
        const _Some = _bind$3;
        const _title = _Some;
        if (cur_idx >= 0) {
          const _bind$4 = cur_idx;
          if (_bind$4 < 0 || _bind$4 >= blocks.len) {
            $panic();
          }
          const prev = blocks.buf[_bind$4];
          const _bind$5 = cur_idx;
          const _bind$6 = new _M0TP37xmatrix13protocol__mbt17page__diff__cards12RawPageBlock(prev.id, prev.title, prev.depth, prev.start, entry.offset);
          if (_bind$5 < 0 || _bind$5 >= blocks.len) {
            $panic();
          }
          blocks.buf[_bind$5] = _bind$6;
        }
        const slug_raw = _M0FP37xmatrix13protocol__mbt17page__diff__cards24page__heading__slug__mbt(_title);
        const base = slug_raw.length > 0 ? slug_raw : "section";
        const _bind$4 = _M0MPB3Map3getGsiE(seen, base);
        let count;
        if (_bind$4 === undefined) {
          count = 0;
        } else {
          const _Some$2 = _bind$4;
          count = _Some$2;
        }
        _M0MPB3Map3setGsiE(seen, base, count + 1 | 0);
        const id = count > 0 ? `${base}-${_M0MPC13int3Int18to__string_2einner(count, 10)}` : base;
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(blocks, new _M0TP37xmatrix13protocol__mbt17page__diff__cards12RawPageBlock(id, _title, matched_depth, entry.offset, matched_end));
        cur_idx = blocks.len - 1 | 0;
      }
      if (cur_idx >= 0) {
        const _bind$4 = cur_idx;
        if (_bind$4 < 0 || _bind$4 >= blocks.len) {
          $panic();
        }
        const cur = blocks.buf[_bind$4];
        const _bind$5 = cur_idx;
        const _bind$6 = new _M0TP37xmatrix13protocol__mbt17page__diff__cards12RawPageBlock(cur.id, cur.title, cur.depth, cur.start, matched_end);
        if (_bind$5 < 0 || _bind$5 >= blocks.len) {
          $panic();
        }
        blocks.buf[_bind$5] = _bind$6;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return blocks;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__mbt(markdown) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__arr(markdown);
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards12RawPageBlockE(_bind.buf, 0, _bind.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards28page__removed__sections__mbt(before, after) {
  const _bind = [];
  const kept = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__arr(after);
  const _bind$3 = _bind$2.len;
  const _bind$4 = _bind$2.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const b = _bind$4[_];
      if (b.depth === 1 || b.depth === 2) {
        _M0MPB3Map3setGsbE(kept, _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(b.title), true);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind$5 = [];
  const emitted = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$5, 0, 0), undefined);
  const _bind$6 = _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__arr(before);
  const _bind$7 = _bind$6.len;
  const _bind$8 = _bind$6.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$7) {
      const b = _bind$8[_];
      if (b.depth === 1 || b.depth === 2) {
        const t = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(b.title);
        if (!_M0MPB3Map8containsGsbE(kept, t) && !_M0MPB3Map8containsGsbE(emitted, t)) {
          _M0MPB3Map3setGsbE(emitted, t, true);
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, t);
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards27page__section__from__blocks(blocks, markdown_len, index) {
  if (index < 0 || index >= blocks.len) {
    $panic();
  }
  const block = blocks.buf[index];
  let sec_end = markdown_len;
  let _tmp = index + 1 | 0;
  while (true) {
    const j = _tmp;
    if (j < blocks.len) {
      let _tmp$2;
      if (block.depth === 0) {
        _tmp$2 = true;
      } else {
        if (j < 0 || j >= blocks.len) {
          $panic();
        }
        _tmp$2 = blocks.buf[j].depth <= block.depth;
      }
      if (_tmp$2) {
        if (j < 0 || j >= blocks.len) {
          $panic();
        }
        sec_end = blocks.buf[j].start;
        break;
      }
      _tmp = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards14RawPageSection(block.start, sec_end, block.title, block.depth);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards18page__section__mbt(markdown, id) {
  const blocks = _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__arr(markdown);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < blocks.len) {
      if (i < 0 || i >= blocks.len) {
        $panic();
      }
      if (blocks.buf[i].id === id) {
        return _M0FP37xmatrix13protocol__mbt17page__diff__cards27page__section__from__blocks(blocks, markdown.length, i);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards18page__outline__mbt(markdown) {
  const blocks = _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__arr(markdown);
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPageOutlineEntryE([], 0);
  const mlen = markdown.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < blocks.len) {
      const sec = _M0FP37xmatrix13protocol__mbt17page__diff__cards27page__section__from__blocks(blocks, mlen, i);
      const slice = markdown.substring(sec.start, sec.end);
      if (i < 0 || i >= blocks.len) {
        $panic();
      }
      const _tmp$2 = blocks.buf[i].id;
      if (i < 0 || i >= blocks.len) {
        $panic();
      }
      const _tmp$3 = blocks.buf[i].title;
      if (i < 0 || i >= blocks.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, new _M0TP37xmatrix13protocol__mbt17page__diff__cards19RawPageOutlineEntry(_tmp$2, _tmp$3, blocks.buf[i].depth, _M0FP37xmatrix13protocol__mbt17page__diff__cards19count__code__points(slice)));
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards19RawPageOutlineEntryE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards31replace__page__section__at__mbt(markdown, sec_start, sec_end, tail_start_in_slice, text) {
  const tail = markdown.substring(sec_start + tail_start_in_slice | 0, sec_end);
  const written = _M0FP37xmatrix13protocol__mbt17page__diff__cards20trim__end__char__set(text, " \t\r\n");
  const sep = tail.length > 0 ? tail : sec_end < markdown.length ? "\n" : "";
  return `${markdown.substring(0, sec_start)}${written}${sep}${markdown.substring(sec_end, markdown.length)}`;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards20page__block__at__mbt(markdown, offset) {
  let id = "";
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__arr(markdown);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const block = _bind$3[_];
      if (block.start <= offset) {
        id = block.id;
      } else {
        break;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return id;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__changed__blocks__mbt(before, after) {
  const _bind = [];
  const a_map = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const a_order = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__arr(before);
  const _bind$3 = _bind$2.len;
  const _bind$4 = _bind$2.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const b = _bind$4[_];
      if (!_M0MPB3Map8containsGssE(a_map, b.id)) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(a_order, b.id);
      }
      _M0MPB3Map3setGssE(a_map, b.id, before.substring(b.start, b.end));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$5 = [];
  const b_map = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$5, 0, 0), undefined);
  const b_order = new _M0TPB5ArrayGsE([], 0);
  const _bind$6 = _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__arr(after);
  const _bind$7 = _bind$6.len;
  const _bind$8 = _bind$6.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$7) {
      const b = _bind$8[_];
      if (!_M0MPB3Map8containsGssE(b_map, b.id)) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(b_order, b.id);
      }
      _M0MPB3Map3setGssE(b_map, b.id, after.substring(b.start, b.end));
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const changed = new _M0TPB5ArrayGsE([], 0);
  const _bind$9 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$9, 0, 0), undefined);
  const _bind$10 = b_order.len;
  const _bind$11 = b_order.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$10) {
      const id = _bind$11[_];
      const a_val = _M0MPB3Map3getGssE(a_map, id);
      const b_val = _M0MPB3Map3getGssE(b_map, id);
      if (_M0IP016_24default__implPB2Eq10not__equalGOsE(a_val, b_val) && !_M0MPB3Map8containsGsbE(seen, id)) {
        _M0MPB3Map3setGsbE(seen, id, true);
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(changed, id);
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$12 = a_order.len;
  const _bind$13 = a_order.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$12) {
      const id = _bind$13[_];
      if (!_M0MPB3Map8containsGssE(b_map, id) && !_M0MPB3Map8containsGsbE(seen, id)) {
        _M0MPB3Map3setGsbE(seen, id, true);
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(changed, id);
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(changed.buf, 0, changed.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards12lcs__strings(buffer1, buffer2) {
  const _bind = [];
  const eq = _M0MPB3Map3MapGsRPB5ArrayGiEE(new _M0TPB9ArrayViewGUsRPB5ArrayGiEEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const j = _tmp;
    if (j < buffer2.len) {
      if (j < 0 || j >= buffer2.len) {
        $panic();
      }
      const item = buffer2.buf[j];
      const _bind$2 = _M0MPB3Map3getGsRPB5ArrayGiEE(eq, item);
      if (_bind$2 === undefined) {
        _M0MPB3Map3setGsRPB5ArrayGiEE(eq, item, new _M0TPB5ArrayGiE([j], 1));
      } else {
        const _Some = _bind$2;
        const _indices = _Some;
        _M0MPC15array5Array4pushGiE(_indices, j);
      }
      _tmp = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const null_result = new _M0TP37xmatrix13protocol__mbt17page__diff__cards7LcsNode(-1, -1, undefined);
  const candidates = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards7LcsNodeE([null_result], 1);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < buffer1.len) {
      _L: {
        if (i < 0 || i >= buffer1.len) {
          $panic();
        }
        const item = buffer1.buf[i];
        const _bind$2 = _M0MPB3Map3getGsRPB5ArrayGiEE(eq, item);
        if (_bind$2 === undefined) {
          break _L;
        } else {
          const _Some = _bind$2;
          const _buffer2_indices = _Some;
          let r = 0;
          if (0 >= candidates.len) {
            $panic();
          }
          let c = candidates.buf[0];
          let _tmp$3 = 0;
          while (true) {
            const idx = _tmp$3;
            if (idx < _buffer2_indices.len) {
              if (idx < 0 || idx >= _buffer2_indices.len) {
                $panic();
              }
              const j = _buffer2_indices.buf[idx];
              let s = r;
              while (true) {
                if (s < candidates.len) {
                  let _tmp$4;
                  const _bind$3 = s;
                  if (_bind$3 < 0 || _bind$3 >= candidates.len) {
                    $panic();
                  }
                  if (candidates.buf[_bind$3].buffer2_index < j) {
                    let _tmp$5;
                    if (s === (candidates.len - 1 | 0)) {
                      _tmp$5 = true;
                    } else {
                      const _bind$4 = s + 1 | 0;
                      if (_bind$4 < 0 || _bind$4 >= candidates.len) {
                        $panic();
                      }
                      _tmp$5 = candidates.buf[_bind$4].buffer2_index > j;
                    }
                    _tmp$4 = _tmp$5;
                  } else {
                    _tmp$4 = false;
                  }
                  if (_tmp$4) {
                    break;
                  }
                  s = s + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              if (s < candidates.len) {
                const _bind$3 = s;
                if (_bind$3 < 0 || _bind$3 >= candidates.len) {
                  $panic();
                }
                const new_cand = new _M0TP37xmatrix13protocol__mbt17page__diff__cards7LcsNode(i, j, candidates.buf[_bind$3]);
                if (r === candidates.len) {
                  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(candidates, c);
                } else {
                  const _bind$4 = r;
                  const _bind$5 = c;
                  if (_bind$4 < 0 || _bind$4 >= candidates.len) {
                    $panic();
                  }
                  candidates.buf[_bind$4] = _bind$5;
                }
                r = s + 1 | 0;
                c = new_cand;
                if (r === candidates.len) {
                  break;
                }
              }
              _tmp$3 = idx + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (r === candidates.len) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(candidates, c);
          } else {
            const _bind$3 = r;
            const _bind$4 = c;
            if (_bind$3 < 0 || _bind$3 >= candidates.len) {
              $panic();
            }
            candidates.buf[_bind$3] = _bind$4;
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
  const _bind$2 = candidates.len - 1 | 0;
  if (_bind$2 < 0 || _bind$2 >= candidates.len) {
    $panic();
  }
  return candidates.buf[_bind$2];
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22diff__indices__strings(buffer1, buffer2) {
  const lcs = _M0FP37xmatrix13protocol__mbt17page__diff__cards12lcs__strings(buffer1, buffer2);
  const rev_result = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards13DiffIndexHunkE([], 0);
  let tail1 = buffer1.len;
  let tail2 = buffer2.len;
  let cur = lcs;
  while (true) {
    const _bind = cur;
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _candidate = _Some;
      const mismatch1 = (tail1 - _candidate.buffer1_index | 0) - 1 | 0;
      const mismatch2 = (tail2 - _candidate.buffer2_index | 0) - 1 | 0;
      tail1 = _candidate.buffer1_index;
      tail2 = _candidate.buffer2_index;
      if (mismatch1 > 0 || mismatch2 > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(rev_result, new _M0TP37xmatrix13protocol__mbt17page__diff__cards13DiffIndexHunk(tail1 + 1 | 0, mismatch1, tail2 + 1 | 0, mismatch2));
      }
      cur = _candidate.chain;
    }
    continue;
  }
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards13DiffIndexHunkE([], 0);
  let i = rev_result.len - 1 | 0;
  while (true) {
    if (i >= 0) {
      const _bind = i;
      if (_bind < 0 || _bind >= rev_result.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, rev_result.buf[_bind]);
      i = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards14slice__strings(arr, start, end) {
  const s = start < 0 ? 0 : start > arr.len ? arr.len : start;
  const e = end < s ? s : end > arr.len ? arr.len : end;
  const len = e - s | 0;
  const out = _M0MPC15array5Array4makeGsE(len, "");
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const _bind = s + i | 0;
      if (_bind < 0 || _bind >= arr.len) {
        $panic();
      }
      const _bind$2 = arr.buf[_bind];
      if (i < 0 || i >= out.len) {
        $panic();
      }
      out.buf[i] = _bind$2;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21string__arrays__equal(a, b) {
  if (a.len !== b.len) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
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
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21diff3__merge__stringsN9flush__okS4595(_env) {
  const results = _env._1;
  const ok_buffer = _env._0;
  if (ok_buffer.val.len > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(results, new _M0TP37xmatrix13protocol__mbt17page__diff__cards16Diff3MergeRegion(true, ok_buffer.val, new _M0TPB5ArrayGsE([], 0), new _M0TPB5ArrayGsE([], 0), new _M0TPB5ArrayGsE([], 0)));
    ok_buffer.val = new _M0TPB5ArrayGsE([], 0);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21diff3__merge__stringsN15push__ok__sliceS4596(ok_buffer, arr, start, end) {
  const s = start < 0 ? 0 : start > arr.len ? arr.len : start;
  const e = end < s ? s : end > arr.len ? arr.len : end;
  let _tmp = s;
  while (true) {
    const idx = _tmp;
    if (idx < e) {
      const _tmp$2 = ok_buffer.val;
      if (idx < 0 || idx >= arr.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(_tmp$2, arr.buf[idx]);
      _tmp = idx + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21diff3__merge__strings(a, o, b) {
  const hunks = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards9Diff3HunkE([], 0);
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards22diff__indices__strings(o, a);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const h = _bind$3[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(hunks, new _M0TP37xmatrix13protocol__mbt17page__diff__cards9Diff3Hunk(true, h.start1, h.len1, h.start2, h.len2));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards22diff__indices__strings(o, b);
  const _bind$5 = _bind$4.len;
  const _bind$6 = _bind$4.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$5) {
      const h = _bind$6[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(hunks, new _M0TP37xmatrix13protocol__mbt17page__diff__cards9Diff3Hunk(false, h.start1, h.len1, h.start2, h.len2));
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(hunks, (x, y) => x.o_start - y.o_start | 0);
  const results = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards16Diff3MergeRegionE([], 0);
  const ok_buffer = new _M0TPB8MutLocalGRPB5ArrayGsEE(new _M0TPB5ArrayGsE([], 0));
  const _env = { _0: ok_buffer, _1: results };
  let curr_offset = 0;
  let hi = 0;
  while (true) {
    if (hi < hunks.len) {
      const _bind$7 = hi;
      if (_bind$7 < 0 || _bind$7 >= hunks.len) {
        $panic();
      }
      const hunk = hunks.buf[_bind$7];
      hi = hi + 1 | 0;
      const region_start = hunk.o_start;
      let region_end = hunk.o_start + hunk.o_length | 0;
      const region_hunks = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards9Diff3HunkE([hunk], 1);
      if (region_start > curr_offset) {
        _M0FP37xmatrix13protocol__mbt17page__diff__cards21diff3__merge__stringsN15push__ok__sliceS4596(ok_buffer, o, curr_offset, region_start);
        curr_offset = region_start;
      }
      while (true) {
        if (hi < hunks.len) {
          const _bind$8 = hi;
          if (_bind$8 < 0 || _bind$8 >= hunks.len) {
            $panic();
          }
          const next_hunk = hunks.buf[_bind$8];
          if (next_hunk.o_start > region_end) {
            break;
          }
          const _p = region_end;
          const _p$2 = next_hunk.o_start + next_hunk.o_length | 0;
          region_end = _p > _p$2 ? _p : _p$2;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(region_hunks, next_hunk);
          hi = hi + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (region_hunks.len === 1) {
        if (hunk.ab_length > 0) {
          const buf = hunk.is_a ? a : b;
          _M0FP37xmatrix13protocol__mbt17page__diff__cards21diff3__merge__stringsN15push__ok__sliceS4596(ok_buffer, buf, hunk.ab_start, hunk.ab_start + hunk.ab_length | 0);
        }
      } else {
        let a_min_ab = a.len;
        let a_max_ab = -1;
        let a_min_o = o.len;
        let a_max_o = -1;
        let b_min_ab = b.len;
        let b_max_ab = -1;
        let b_min_o = o.len;
        let b_max_o = -1;
        const _bind$8 = region_hunks.len;
        const _bind$9 = region_hunks.buf;
        let _tmp$3 = 0;
        while (true) {
          const _ = _tmp$3;
          if (_ < _bind$8) {
            const rh = _bind$9[_];
            const o_s = rh.o_start;
            const o_e = o_s + rh.o_length | 0;
            const ab_s = rh.ab_start;
            const ab_e = ab_s + rh.ab_length | 0;
            if (rh.is_a) {
              const _p = a_min_ab;
              a_min_ab = ab_s < _p ? ab_s : _p;
              const _p$2 = a_max_ab;
              a_max_ab = ab_e > _p$2 ? ab_e : _p$2;
              const _p$3 = a_min_o;
              a_min_o = o_s < _p$3 ? o_s : _p$3;
              const _p$4 = a_max_o;
              a_max_o = o_e > _p$4 ? o_e : _p$4;
            } else {
              const _p = b_min_ab;
              b_min_ab = ab_s < _p ? ab_s : _p;
              const _p$2 = b_max_ab;
              b_max_ab = ab_e > _p$2 ? ab_e : _p$2;
              const _p$3 = b_min_o;
              b_min_o = o_s < _p$3 ? o_s : _p$3;
              const _p$4 = b_max_o;
              b_max_o = o_e > _p$4 ? o_e : _p$4;
            }
            _tmp$3 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const a_start = a_min_ab + (region_start - a_min_o | 0) | 0;
        const a_end = a_max_ab + (region_end - a_max_o | 0) | 0;
        const b_start = b_min_ab + (region_start - b_min_o | 0) | 0;
        const b_end = b_max_ab + (region_end - b_max_o | 0) | 0;
        const a_content = _M0FP37xmatrix13protocol__mbt17page__diff__cards14slice__strings(a, a_start, a_end);
        const b_content = _M0FP37xmatrix13protocol__mbt17page__diff__cards14slice__strings(b, b_start, b_end);
        if (_M0FP37xmatrix13protocol__mbt17page__diff__cards21string__arrays__equal(a_content, b_content)) {
          const _bind$10 = a_content.len;
          const _bind$11 = a_content.buf;
          let _tmp$4 = 0;
          while (true) {
            const _ = _tmp$4;
            if (_ < _bind$10) {
              const item = _bind$11[_];
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(ok_buffer.val, item);
              _tmp$4 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        } else {
          _M0FP37xmatrix13protocol__mbt17page__diff__cards21diff3__merge__stringsN9flush__okS4595(_env);
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(results, new _M0TP37xmatrix13protocol__mbt17page__diff__cards16Diff3MergeRegion(false, new _M0TPB5ArrayGsE([], 0), a_content, _M0FP37xmatrix13protocol__mbt17page__diff__cards14slice__strings(o, region_start, region_end), b_content));
        }
      }
      curr_offset = region_end;
      continue;
    } else {
      break;
    }
  }
  if (o.len > curr_offset) {
    _M0FP37xmatrix13protocol__mbt17page__diff__cards21diff3__merge__stringsN15push__ok__sliceS4596(ok_buffer, o, curr_offset, o.len);
  }
  _M0FP37xmatrix13protocol__mbt17page__diff__cards21diff3__merge__stringsN9flush__okS4595(_env);
  return results;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22merge__page__text__mbt(base, ours, theirs) {
  if (ours === theirs || theirs === base) {
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageMergeResult(true, ours, 0);
  }
  if (ours === base) {
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageMergeResult(true, theirs, 0);
  }
  const regions = _M0FP37xmatrix13protocol__mbt17page__diff__cards21diff3__merge__strings(_M0FP37xmatrix13protocol__mbt17page__diff__cards22split__lines__keep__lf(ours), _M0FP37xmatrix13protocol__mbt17page__diff__cards22split__lines__keep__lf(base), _M0FP37xmatrix13protocol__mbt17page__diff__cards22split__lines__keep__lf(theirs));
  let conflicts = 0;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _bind = regions.len;
  const _bind$2 = regions.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const r = _bind$2[_];
      if (r.is_ok) {
        const _bind$3 = r.ok;
        const _bind$4 = _bind$3.len;
        const _bind$5 = _bind$3.buf;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$4) {
            const line = _bind$5[_$2];
            sb.val = `${sb.val}${line}`;
            _tmp$2 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      } else {
        conflicts = conflicts + 1 | 0;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return conflicts > 0 ? new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageMergeResult(false, "", conflicts) : new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageMergeResult(true, sb.val, 0);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards24is__merge__word__run__cp(cp) {
  return !_M0FP37xmatrix13protocol__mbt17page__diff__cards11is__cjk__cp(cp) && _M0FP37xmatrix13protocol__mbt17page__diff__cards23is__unicode__letter__cp(cp) || (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__unicode__number__cp(cp) || (_M0FP37xmatrix13protocol__mbt17page__diff__cards21is__unicode__mark__cp(cp) || cp === 95));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22tokenize__merge__words(text) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const n = text.length;
  let i = 0;
  while (true) {
    if (i < n) {
      const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(text, i);
      const _cp = _bind._0;
      const _step = _bind._1;
      if (_cp === 10) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, "\n");
        i = i + 1 | 0;
      } else {
        if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_cp)) {
          const start = i;
          i = i + _step | 0;
          while (true) {
            if (i < n) {
              const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(text, i);
              const _ncp = _bind$2._0;
              const _nstep = _bind$2._1;
              if (_ncp === 10 || !_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_ncp)) {
                break;
              }
              i = i + _nstep | 0;
              continue;
            } else {
              break;
            }
          }
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(start, i));
        } else {
          if (_M0FP37xmatrix13protocol__mbt17page__diff__cards11is__cjk__cp(_cp)) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(i, i + _step | 0));
            i = i + _step | 0;
          } else {
            if (_M0FP37xmatrix13protocol__mbt17page__diff__cards24is__merge__word__run__cp(_cp)) {
              const start = i;
              i = i + _step | 0;
              while (true) {
                if (i < n) {
                  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(text, i);
                  const _ncp = _bind$2._0;
                  const _nstep = _bind$2._1;
                  if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards24is__merge__word__run__cp(_ncp)) {
                    break;
                  }
                  i = i + _nstep | 0;
                  continue;
                } else {
                  break;
                }
              }
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(start, i));
            } else {
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(i, i + _step | 0));
              i = i + _step | 0;
            }
          }
        }
      }
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(arr) {
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _bind = arr.len;
  const _bind$2 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const s = _bind$2[_];
      sb.val = `${sb.val}${s}`;
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards19starts__with__words(words, prefix) {
  if (prefix.len > words.len) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < prefix.len) {
      if (i < 0 || i >= words.len) {
        $panic();
      }
      const _p = words.buf[i];
      if (i < 0 || i >= prefix.len) {
        $panic();
      }
      const _p$2 = prefix.buf[i];
      if (!(_p === _p$2)) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards17ends__with__words(words, suffix) {
  const offset = words.len - suffix.len | 0;
  if (offset < 0) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < suffix.len) {
      const _bind = offset + i | 0;
      if (_bind < 0 || _bind >= words.len) {
        $panic();
      }
      const _p = words.buf[_bind];
      if (i < 0 || i >= suffix.len) {
        $panic();
      }
      const _p$2 = suffix.buf[i];
      if (!(_p === _p$2)) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22common__prefix__len__3(a, b, c) {
  const _p = a.length;
  const _p$2 = b.length;
  const _p$3 = c.length;
  const _p$4 = _p$2 < _p$3 ? _p$2 : _p$3;
  const limit = _p < _p$4 ? _p : _p$4;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < limit) {
      let _tmp$2;
      const _tmp$3 = i;
      const _tmp$4 = _tmp$3 >>> 0 < a.length ? a.charCodeAt(_tmp$3) : $oob();
      const _tmp$5 = i;
      if (_tmp$4 === (_tmp$5 >>> 0 < b.length ? b.charCodeAt(_tmp$5) : $oob())) {
        const _tmp$6 = i;
        const _tmp$7 = _tmp$6 >>> 0 < b.length ? b.charCodeAt(_tmp$6) : $oob();
        const _tmp$8 = i;
        _tmp$2 = _tmp$7 === (_tmp$8 >>> 0 < c.length ? c.charCodeAt(_tmp$8) : $oob());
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
  if (i > 0) {
    const _tmp$2 = i - 1 | 0;
    const _p$5 = _tmp$2 >>> 0 < a.length ? a.charCodeAt(_tmp$2) : $oob();
    _tmp = _p$5 >= 55296 && _p$5 <= 56319;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    i = i - 1 | 0;
  }
  return i;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22common__suffix__len__3(a, b, c) {
  const _p = a.length;
  const _p$2 = b.length;
  const _p$3 = c.length;
  const _p$4 = _p$2 < _p$3 ? _p$2 : _p$3;
  const limit = _p < _p$4 ? _p : _p$4;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < limit) {
      let _tmp$2;
      const _tmp$3 = (a.length - 1 | 0) - i | 0;
      const _tmp$4 = _tmp$3 >>> 0 < a.length ? a.charCodeAt(_tmp$3) : $oob();
      const _tmp$5 = (b.length - 1 | 0) - i | 0;
      if (_tmp$4 === (_tmp$5 >>> 0 < b.length ? b.charCodeAt(_tmp$5) : $oob())) {
        const _tmp$6 = (b.length - 1 | 0) - i | 0;
        const _tmp$7 = _tmp$6 >>> 0 < b.length ? b.charCodeAt(_tmp$6) : $oob();
        const _tmp$8 = (c.length - 1 | 0) - i | 0;
        _tmp$2 = _tmp$7 === (_tmp$8 >>> 0 < c.length ? c.charCodeAt(_tmp$8) : $oob());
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
  if (i > 0) {
    const _tmp$2 = a.length - i | 0;
    const _p$5 = _tmp$2 >>> 0 < a.length ? a.charCodeAt(_tmp$2) : $oob();
    _tmp = _p$5 >= 56320 && _p$5 <= 57343;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    i = i - 1 | 0;
  }
  return i;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards24is__monotonic__extension(base, shorter, longer) {
  if (shorter.length === 0 || longer.length <= shorter.length) {
    return false;
  }
  if (base.length > 0 && (_M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(longer, base, 0) || _M0FP37xmatrix13protocol__mbt17page__diff__cards15ends__with__str(longer, base))) {
    return false;
  }
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(longer, shorter, 0) && !_M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(base, shorter, 0)) {
    return true;
  }
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards15ends__with__str(longer, shorter) && !_M0FP37xmatrix13protocol__mbt17page__diff__cards15ends__with__str(base, shorter)) {
    return true;
  }
  return false;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22is__token__subsequence(needle, haystack) {
  let j = 0;
  let i = 0;
  while (true) {
    if (i < haystack.len && j < needle.len) {
      const _bind = i;
      if (_bind < 0 || _bind >= haystack.len) {
        $panic();
      }
      const _tmp = haystack.buf[_bind];
      const _bind$2 = j;
      if (_bind$2 < 0 || _bind$2 >= needle.len) {
        $panic();
      }
      if (_tmp === needle.buf[_bind$2]) {
        j = j + 1 | 0;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return j === needle.len;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards31is__anchored__insertion__subseq(shorter, longer) {
  if (shorter.len === 0 || longer.len <= shorter.len) {
    return false;
  }
  let non_ws = 0;
  const _bind = shorter.len;
  const _bind$2 = shorter.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const tok = _bind$2[_];
      if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards9is__blank(tok)) {
        non_ws = non_ws + 1 | 0;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (non_ws < 2) {
    return false;
  }
  let has_anchor = false;
  let i = 0;
  while (true) {
    let _tmp$2;
    if (i < shorter.len) {
      const _bind$3 = i;
      if (_bind$3 < 0 || _bind$3 >= shorter.len) {
        $panic();
      }
      const _tmp$3 = shorter.buf[_bind$3];
      const _bind$4 = i;
      if (_bind$4 < 0 || _bind$4 >= longer.len) {
        $panic();
      }
      _tmp$2 = _tmp$3 === longer.buf[_bind$4];
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      const _bind$3 = i;
      if (_bind$3 < 0 || _bind$3 >= shorter.len) {
        $panic();
      }
      if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards9is__blank(shorter.buf[_bind$3])) {
        has_anchor = true;
        break;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!has_anchor) {
    let k = 0;
    while (true) {
      let _tmp$2;
      if (k < shorter.len) {
        const _bind$3 = (shorter.len - 1 | 0) - k | 0;
        if (_bind$3 < 0 || _bind$3 >= shorter.len) {
          $panic();
        }
        const _tmp$3 = shorter.buf[_bind$3];
        const _bind$4 = (longer.len - 1 | 0) - k | 0;
        if (_bind$4 < 0 || _bind$4 >= longer.len) {
          $panic();
        }
        _tmp$2 = _tmp$3 === longer.buf[_bind$4];
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        const _bind$3 = (shorter.len - 1 | 0) - k | 0;
        if (_bind$3 < 0 || _bind$3 >= shorter.len) {
          $panic();
        }
        if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards9is__blank(shorter.buf[_bind$3])) {
          has_anchor = true;
          break;
        }
        k = k + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return has_anchor && _M0FP37xmatrix13protocol__mbt17page__diff__cards22is__token__subsequence(shorter, longer);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards34resolve__monotonic__word__conflict(was, mine, other) {
  const was_str = _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(was);
  const mine_str = _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(mine);
  const other_str = _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(other);
  if (mine_str === other_str) {
    return mine_str;
  }
  if (mine_str.length === 0 || other_str.length === 0) {
    return undefined;
  }
  if (was_str.length > 0) {
    if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(was_str, mine_str, 0) && _M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(mine_str, other_str, 0)) {
      return other_str;
    }
    if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(was_str, other_str, 0) && _M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(other_str, mine_str, 0)) {
      return mine_str;
    }
    if (_M0FP37xmatrix13protocol__mbt17page__diff__cards15ends__with__str(was_str, mine_str) && _M0FP37xmatrix13protocol__mbt17page__diff__cards15ends__with__str(mine_str, other_str)) {
      return other_str;
    }
    if (_M0FP37xmatrix13protocol__mbt17page__diff__cards15ends__with__str(was_str, other_str) && _M0FP37xmatrix13protocol__mbt17page__diff__cards15ends__with__str(other_str, mine_str)) {
      return mine_str;
    }
  }
  const cp = _M0FP37xmatrix13protocol__mbt17page__diff__cards22common__prefix__len__3(was_str, mine_str, other_str);
  const w_mid = was_str.substring(cp, was_str.length);
  const m_mid = mine_str.substring(cp, mine_str.length);
  const t_mid = other_str.substring(cp, other_str.length);
  const cs = _M0FP37xmatrix13protocol__mbt17page__diff__cards22common__suffix__len__3(w_mid, m_mid, t_mid);
  const w = w_mid.substring(0, w_mid.length - cs | 0);
  const m = m_mid.substring(0, m_mid.length - cs | 0);
  const t = t_mid.substring(0, t_mid.length - cs | 0);
  const prefix = was_str.substring(0, cp);
  const suffix = cs > 0 ? was_str.substring(was_str.length - cs | 0, was_str.length) : "";
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards24is__monotonic__extension(w, m, t)) {
    return `${prefix}${t}${suffix}`;
  }
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards24is__monotonic__extension(w, t, m)) {
    return `${prefix}${m}${suffix}`;
  }
  if (w.length === 0) {
    const m_tokens = _M0FP37xmatrix13protocol__mbt17page__diff__cards22tokenize__merge__words(m);
    const t_tokens = _M0FP37xmatrix13protocol__mbt17page__diff__cards22tokenize__merge__words(t);
    if (_M0FP37xmatrix13protocol__mbt17page__diff__cards31is__anchored__insertion__subseq(m_tokens, t_tokens)) {
      return `${prefix}${t}${suffix}`;
    }
    if (_M0FP37xmatrix13protocol__mbt17page__diff__cards31is__anchored__insertion__subseq(t_tokens, m_tokens)) {
      return `${prefix}${m}${suffix}`;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards24merge__page__words__core(base, ours, theirs, prefer_mode) {
  if (ours === theirs || theirs === base) {
    return { _0: ours, _1: 0 };
  }
  if (ours === base) {
    return { _0: theirs, _1: 0 };
  }
  let conflicts = 0;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const line_regions = _M0FP37xmatrix13protocol__mbt17page__diff__cards21diff3__merge__strings(_M0FP37xmatrix13protocol__mbt17page__diff__cards22split__lines__keep__lf(ours), _M0FP37xmatrix13protocol__mbt17page__diff__cards22split__lines__keep__lf(base), _M0FP37xmatrix13protocol__mbt17page__diff__cards22split__lines__keep__lf(theirs));
  const _bind = line_regions.len;
  const _bind$2 = line_regions.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const region = _bind$2[_];
      _L: {
        if (region.is_ok) {
          const _bind$3 = region.ok;
          const _bind$4 = _bind$3.len;
          const _bind$5 = _bind$3.buf;
          let _tmp$2 = 0;
          while (true) {
            const _$2 = _tmp$2;
            if (_$2 < _bind$4) {
              const line = _bind$5[_$2];
              sb.val = `${sb.val}${line}`;
              _tmp$2 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          break _L;
        }
        const a_text = _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(region.a);
        const o_text = _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(region.o);
        const b_text = _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(region.b);
        if (((a_text.length + o_text.length | 0) + b_text.length | 0) > 24000) {
          conflicts = conflicts + 1 | 0;
          if (prefer_mode === 1) {
            sb.val = `${sb.val}${a_text}`;
          } else {
            if (prefer_mode === 2) {
              sb.val = `${sb.val}${b_text}`;
            }
          }
          break _L;
        }
        const a_words = _M0FP37xmatrix13protocol__mbt17page__diff__cards22tokenize__merge__words(a_text);
        const o_words = _M0FP37xmatrix13protocol__mbt17page__diff__cards22tokenize__merge__words(o_text);
        const b_words = _M0FP37xmatrix13protocol__mbt17page__diff__cards22tokenize__merge__words(b_text);
        if (((a_words.len + o_words.len | 0) + b_words.len | 0) > 4000) {
          conflicts = conflicts + 1 | 0;
          if (prefer_mode === 1) {
            sb.val = `${sb.val}${a_text}`;
          } else {
            if (prefer_mode === 2) {
              sb.val = `${sb.val}${b_text}`;
            }
          }
          break _L;
        }
        const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21diff3__merge__strings(a_words, o_words, b_words);
        const _bind$4 = _bind$3.len;
        const _bind$5 = _bind$3.buf;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$4) {
            const words = _bind$5[_$2];
            _L$2: {
              if (words.is_ok) {
                const _bind$6 = words.ok;
                const _bind$7 = _bind$6.len;
                const _bind$8 = _bind$6.buf;
                let _tmp$3 = 0;
                while (true) {
                  const _$3 = _tmp$3;
                  if (_$3 < _bind$7) {
                    const w = _bind$8[_$3];
                    sb.val = `${sb.val}${w}`;
                    _tmp$3 = _$3 + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                break _L$2;
              }
              const _bind$6 = _M0FP37xmatrix13protocol__mbt17page__diff__cards34resolve__monotonic__word__conflict(words.o, words.a, words.b);
              if (_bind$6 === undefined) {
              } else {
                const _Some = _bind$6;
                const _resolved = _Some;
                sb.val = `${sb.val}${_resolved}`;
                break _L$2;
              }
              conflicts = conflicts + 1 | 0;
              if (prefer_mode === 0) {
                break _L$2;
              }
              let kept;
              let added;
              _L$3: {
                if (prefer_mode === 1) {
                  kept = words.a;
                  added = words.b;
                  break _L$3;
                } else {
                  kept = words.b;
                  added = words.a;
                  break _L$3;
                }
              }
              if (kept.len > 0 && _M0FP37xmatrix13protocol__mbt17page__diff__cards19starts__with__words(added, words.o)) {
                const _bind$7 = kept.len;
                const _bind$8 = kept.buf;
                let _tmp$3 = 0;
                while (true) {
                  const _$3 = _tmp$3;
                  if (_$3 < _bind$7) {
                    const w = _bind$8[_$3];
                    sb.val = `${sb.val}${w}`;
                    _tmp$3 = _$3 + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                let _tmp$4 = words.o.len;
                while (true) {
                  const idx = _tmp$4;
                  if (idx < added.len) {
                    if (idx < 0 || idx >= added.len) {
                      $panic();
                    }
                    const _p = added.buf[idx];
                    sb.val = `${sb.val}${_p}`;
                    _tmp$4 = idx + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
              } else {
                if (kept.len > 0 && _M0FP37xmatrix13protocol__mbt17page__diff__cards17ends__with__words(added, words.o)) {
                  const stop = added.len - words.o.len | 0;
                  let _tmp$3 = 0;
                  while (true) {
                    const idx = _tmp$3;
                    if (idx < stop) {
                      if (idx < 0 || idx >= added.len) {
                        $panic();
                      }
                      const _p = added.buf[idx];
                      sb.val = `${sb.val}${_p}`;
                      _tmp$3 = idx + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  const _bind$7 = kept.len;
                  const _bind$8 = kept.buf;
                  let _tmp$4 = 0;
                  while (true) {
                    const _$3 = _tmp$4;
                    if (_$3 < _bind$7) {
                      const w = _bind$8[_$3];
                      sb.val = `${sb.val}${w}`;
                      _tmp$4 = _$3 + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                } else {
                  const _bind$7 = kept.len;
                  const _bind$8 = kept.buf;
                  let _tmp$3 = 0;
                  while (true) {
                    const _$3 = _tmp$3;
                    if (_$3 < _bind$7) {
                      const w = _bind$8[_$3];
                      sb.val = `${sb.val}${w}`;
                      _tmp$3 = _$3 + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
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
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: sb.val, _1: conflicts };
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23merge__page__words__mbt(base, ours, theirs, prefer_mode) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards24merge__page__words__core(base, ours, theirs, prefer_mode);
  const _text = _bind._0;
  const _conflicts = _bind._1;
  return prefer_mode === 0 && _conflicts > 0 ? new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageMergeResult(false, "", _conflicts) : new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageMergeResult(true, _text, 0);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21has__balanced__fences(text) {
  let fence = undefined;
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards16split__lines__lf(text);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const raw = _bind$3[_];
      const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards28next__fence__state__internal(fence, raw);
      const _next_fence = _bind$4._0;
      fence = _next_fence;
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = fence;
  return _bind$4 === undefined;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards28merge__page__converging__mbt(base, ours, theirs, prefer_ours) {
  const line_merge = _M0FP37xmatrix13protocol__mbt17page__diff__cards22merge__page__text__mbt(base, ours, theirs);
  if (line_merge.ok) {
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards28RawPageConvergingMergeResult(line_merge.text, 0);
  }
  const prefer_mode = prefer_ours ? 1 : 2;
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards24merge__page__words__core(base, ours, theirs, prefer_mode);
  const _merged_text = _bind._0;
  const _overlaps = _bind._1;
  const final_text = _M0FP37xmatrix13protocol__mbt17page__diff__cards21has__balanced__fences(ours) && (_M0FP37xmatrix13protocol__mbt17page__diff__cards21has__balanced__fences(theirs) && !_M0FP37xmatrix13protocol__mbt17page__diff__cards21has__balanced__fences(_merged_text)) ? (prefer_ours ? ours : theirs) : _merged_text;
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards28RawPageConvergingMergeResult(final_text, _overlaps);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards19strip__trailing__lf(s) {
  const n = s.length;
  let _tmp;
  if (n > 0) {
    const _tmp$2 = n - 1 | 0;
    _tmp = (_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) === 10;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return s.substring(0, n - 1 | 0);
  } else {
    return s;
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards16reverse__strings(arr) {
  const n = arr.len;
  const out = _M0MPC15array5Array4makeGsE(n, "");
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const _bind = (n - 1 | 0) - i | 0;
      if (_bind < 0 || _bind >= arr.len) {
        $panic();
      }
      const _bind$2 = arr.buf[_bind];
      if (i < 0 || i >= out.len) {
        $panic();
      }
      out.buf[i] = _bind$2;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards19diff__comm__stringsN13flush__commonS4882(_env) {
  const rev_result = _env._1;
  const common = _env._0;
  if (common.val.len > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(rev_result, new _M0TP37xmatrix13protocol__mbt17page__diff__cards12DiffCommPart(true, _M0FP37xmatrix13protocol__mbt17page__diff__cards16reverse__strings(common.val), new _M0TPB5ArrayGsE([], 0), new _M0TPB5ArrayGsE([], 0)));
    common.val = new _M0TPB5ArrayGsE([], 0);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards19diff__comm__strings(buffer1, buffer2) {
  const lcs = _M0FP37xmatrix13protocol__mbt17page__diff__cards12lcs__strings(buffer1, buffer2);
  const rev_result = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards12DiffCommPartE([], 0);
  let tail1 = buffer1.len;
  let tail2 = buffer2.len;
  const common = new _M0TPB8MutLocalGRPB5ArrayGsEE(new _M0TPB5ArrayGsE([], 0));
  const _env = { _0: common, _1: rev_result };
  let cur = lcs;
  while (true) {
    const _bind = cur;
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _candidate = _Some;
      const diff1 = new _M0TPB5ArrayGsE([], 0);
      const diff2 = new _M0TPB5ArrayGsE([], 0);
      while (true) {
        if ((tail1 - 1 | 0) > _candidate.buffer1_index) {
          tail1 = tail1 - 1 | 0;
          const _bind$2 = tail1;
          if (_bind$2 < 0 || _bind$2 >= buffer1.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(diff1, buffer1.buf[_bind$2]);
          continue;
        } else {
          break;
        }
      }
      tail1 = tail1 - 1 | 0;
      while (true) {
        if ((tail2 - 1 | 0) > _candidate.buffer2_index) {
          tail2 = tail2 - 1 | 0;
          const _bind$2 = tail2;
          if (_bind$2 < 0 || _bind$2 >= buffer2.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(diff2, buffer2.buf[_bind$2]);
          continue;
        } else {
          break;
        }
      }
      tail2 = tail2 - 1 | 0;
      if (diff1.len > 0 || diff2.len > 0) {
        _M0FP37xmatrix13protocol__mbt17page__diff__cards19diff__comm__stringsN13flush__commonS4882(_env);
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(rev_result, new _M0TP37xmatrix13protocol__mbt17page__diff__cards12DiffCommPart(false, new _M0TPB5ArrayGsE([], 0), _M0FP37xmatrix13protocol__mbt17page__diff__cards16reverse__strings(diff1), _M0FP37xmatrix13protocol__mbt17page__diff__cards16reverse__strings(diff2)));
      }
      if (tail1 >= 0) {
        const _tmp = common.val;
        const _bind$2 = tail1;
        if (_bind$2 < 0 || _bind$2 >= buffer1.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(_tmp, buffer1.buf[_bind$2]);
      }
      cur = _candidate.chain;
    }
    continue;
  }
  _M0FP37xmatrix13protocol__mbt17page__diff__cards19diff__comm__stringsN13flush__commonS4882(_env);
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards12DiffCommPartE([], 0);
  let i = rev_result.len - 1 | 0;
  while (true) {
    if (i >= 0) {
      const _bind = i;
      if (_bind < 0 || _bind >= rev_result.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, rev_result.buf[_bind]);
      i = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21page__line__diff__mbtN10push__partS4910(out, kind, arr) {
  if (arr.len > 0) {
    const cleaned = new _M0TPB5ArrayGsE([], 0);
    const _bind = arr.len;
    const _bind$2 = arr.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const line = _bind$2[_];
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(cleaned, _M0FP37xmatrix13protocol__mbt17page__diff__cards19strip__trailing__lf(line));
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, new _M0TP37xmatrix13protocol__mbt17page__diff__cards19RawPageLineDiffPart(kind, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(cleaned.buf, 0, cleaned.len))));
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21page__line__diff__mbt(before, after) {
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPageLineDiffPartE([], 0);
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards19diff__comm__strings(_M0FP37xmatrix13protocol__mbt17page__diff__cards22split__lines__keep__lf(before), _M0FP37xmatrix13protocol__mbt17page__diff__cards22split__lines__keep__lf(after));
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const part = _bind$3[_];
      if (part.is_common) {
        _M0FP37xmatrix13protocol__mbt17page__diff__cards21page__line__diff__mbtN10push__partS4910(out, "same", part.common);
      } else {
        _M0FP37xmatrix13protocol__mbt17page__diff__cards21page__line__diff__mbtN10push__partS4910(out, "removed", part.buffer1);
        _M0FP37xmatrix13protocol__mbt17page__diff__cards21page__line__diff__mbtN10push__partS4910(out, "added", part.buffer2);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards19RawPageLineDiffPartE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards26is__table__separator__line(trimmed) {
  const n = trimmed.length;
  if (n === 0) {
    return false;
  }
  let i = 0;
  const _tmp = i;
  if ((_tmp >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp) : $oob()) === 124) {
    i = i + 1 | 0;
  }
  let cells = 0;
  while (true) {
    if (i <= n) {
      while (true) {
        let _tmp$2;
        if (i < n) {
          const _tmp$3 = i;
          _tmp$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob());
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
      if (i === n) {
        return cells > 0;
      }
      const _tmp$2 = i;
      if ((_tmp$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$2) : $oob()) === 58) {
        i = i + 1 | 0;
      }
      const d_start = i;
      while (true) {
        let _tmp$3;
        if (i < n) {
          const _tmp$4 = i;
          _tmp$3 = (_tmp$4 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$4) : $oob()) === 45;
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
      if ((i - d_start | 0) < 3) {
        return false;
      }
      let _tmp$3;
      if (i < n) {
        const _tmp$4 = i;
        _tmp$3 = (_tmp$4 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$4) : $oob()) === 58;
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        i = i + 1 | 0;
      }
      while (true) {
        let _tmp$4;
        if (i < n) {
          const _tmp$5 = i;
          _tmp$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp$5 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$5) : $oob());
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
      cells = cells + 1 | 0;
      if (i === n) {
        return true;
      }
      const _tmp$4 = i;
      if ((_tmp$4 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$4) : $oob()) === 124) {
        i = i + 1 | 0;
        if (i === n) {
          return true;
        }
      } else {
        return false;
      }
      continue;
    } else {
      break;
    }
  }
  return cells > 0;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards27strip__leading__blockquotes(s) {
  const n = s.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < n) {
      const _tmp$2 = i;
      _tmp = (_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) === 62;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      i = i + 1 | 0;
      while (true) {
        let _tmp$2;
        if (i < n) {
          const _tmp$3 = i;
          _tmp$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob());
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
  return i === 0 ? s : s.substring(i, n);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards28strip__leading__list__marker(s) {
  const n = s.length;
  if (n === 0) {
    return s;
  }
  const c = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  let after_marker = -1;
  if (c === 45 || (c === 42 || c === 43)) {
    after_marker = 1;
  } else {
    if (c >= 48 && c <= 57) {
      let k = 0;
      while (true) {
        let _tmp;
        if (k < n) {
          const _tmp$2 = k;
          const _p = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
          _tmp = _p >= 48 && _p <= 57;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          k = k + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let _tmp;
      if (k < n) {
        let _tmp$2;
        const _tmp$3 = k;
        if ((_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob()) === 46) {
          _tmp$2 = true;
        } else {
          const _tmp$4 = k;
          _tmp$2 = (_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) === 41;
        }
        _tmp = _tmp$2;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        after_marker = k + 1 | 0;
      }
    }
  }
  if (after_marker < 0 || after_marker >= n) {
    return s;
  }
  const _tmp = after_marker;
  if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob())) {
    return s;
  }
  let i = after_marker;
  while (true) {
    let _tmp$2;
    if (i < n) {
      const _tmp$3 = i;
      _tmp$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp$3 >>> 0 < s.length ? s.charCodeAt(_tmp$3) : $oob());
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
  if ((i + 3 | 0) < n) {
    let _tmp$3;
    const _tmp$4 = i;
    if ((_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) === 91) {
      let _tmp$5;
      let _tmp$6;
      const _tmp$7 = i + 1 | 0;
      if ((_tmp$7 >>> 0 < s.length ? s.charCodeAt(_tmp$7) : $oob()) === 32) {
        _tmp$6 = true;
      } else {
        let _tmp$8;
        const _tmp$9 = i + 1 | 0;
        if ((_tmp$9 >>> 0 < s.length ? s.charCodeAt(_tmp$9) : $oob()) === 120) {
          _tmp$8 = true;
        } else {
          const _tmp$10 = i + 1 | 0;
          _tmp$8 = (_tmp$10 >>> 0 < s.length ? s.charCodeAt(_tmp$10) : $oob()) === 88;
        }
        _tmp$6 = _tmp$8;
      }
      if (_tmp$6) {
        let _tmp$8;
        const _tmp$9 = i + 2 | 0;
        if ((_tmp$9 >>> 0 < s.length ? s.charCodeAt(_tmp$9) : $oob()) === 93) {
          const _tmp$10 = i + 3 | 0;
          _tmp$8 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp$10 >>> 0 < s.length ? s.charCodeAt(_tmp$10) : $oob());
        } else {
          _tmp$8 = false;
        }
        _tmp$5 = _tmp$8;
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
    i = i + 3 | 0;
    while (true) {
      let _tmp$3;
      if (i < n) {
        const _tmp$4 = i;
        _tmp$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob());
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
  }
  return s.substring(i, n);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25unwrap__md__links__linear(s) {
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(s, 91, 0) < 0) {
    return s;
  }
  const n = s.length;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < n) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      let bracket_at;
      let _tmp$2;
      if (c === 33) {
        let _tmp$3;
        if ((i + 1 | 0) < n) {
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
        bracket_at = i + 1 | 0;
      } else {
        bracket_at = c === 91 ? i : -1;
      }
      if (bracket_at >= 0) {
        const close_b = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(s, 93, bracket_at + 1 | 0);
        let _tmp$3;
        if (close_b >= 0) {
          let _tmp$4;
          if ((close_b + 1 | 0) < n) {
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
          const close_p = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(s, 41, close_b + 2 | 0);
          if (close_p >= 0) {
            const _p = s.substring(bracket_at + 1 | 0, close_b);
            sb.val = `${sb.val}${_p}`;
            i = close_p + 1 | 0;
            continue;
          }
        }
      }
      const _p = s.substring(i, i + 1 | 0);
      sb.val = `${sb.val}${_p}`;
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23strip__emphasis__tokens(s) {
  const n = s.length;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < n) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (c === 42 || c === 96) {
        i = i + 1 | 0;
        continue;
      }
      let _tmp$2;
      if (c === 95 || c === 126) {
        let _tmp$3;
        if ((i + 1 | 0) < n) {
          const _tmp$4 = i + 1 | 0;
          _tmp$3 = (_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) === c;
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
      const _p = s.substring(i, i + 1 | 0);
      sb.val = `${sb.val}${_p}`;
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards17plain__page__line(line) {
  let text = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(line);
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards26is__table__separator__line(text)) {
    return "";
  }
  let _tmp;
  if (text.length > 0) {
    const _tmp$2 = text;
    _tmp = (0 >>> 0 < _tmp$2.length ? _tmp$2.charCodeAt(0) : $oob()) === 124;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    let end = text.length;
    let _tmp$2;
    if (end > 1) {
      const _tmp$3 = text;
      const _tmp$4 = end - 1 | 0;
      _tmp$2 = (_tmp$4 >>> 0 < _tmp$3.length ? _tmp$3.charCodeAt(_tmp$4) : $oob()) === 124;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      end = end - 1 | 0;
    }
    const inner = text.substring(1, end);
    const cells = new _M0TPB5ArrayGsE([], 0);
    let pos = 0;
    while (true) {
      if (pos <= inner.length) {
        const sep = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(inner, 124, pos);
        const cell_end = sep < 0 ? inner.length : sep;
        const cell = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(inner.substring(pos, cell_end));
        if (cell.length > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(cells, cell);
        }
        if (sep < 0) {
          break;
        }
        pos = sep + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    let _tmp$3 = 0;
    while (true) {
      const idx = _tmp$3;
      if (idx < cells.len) {
        if (idx > 0) {
          const _p = " · ";
          sb.val = `${sb.val}${_p}`;
        }
        if (idx < 0 || idx >= cells.len) {
          $panic();
        }
        const _p = cells.buf[idx];
        sb.val = `${sb.val}${_p}`;
        _tmp$3 = idx + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    text = sb.val;
  }
  const no_bq = _M0FP37xmatrix13protocol__mbt17page__diff__cards27strip__leading__blockquotes(text);
  const no_list = _M0FP37xmatrix13protocol__mbt17page__diff__cards28strip__leading__list__marker(no_bq);
  const unwrapped = _M0FP37xmatrix13protocol__mbt17page__diff__cards25unwrap__md__links__linear(no_list);
  const no_html = _M0FP37xmatrix13protocol__mbt17page__diff__cards40strip__html__tags__outside__inline__code(unwrapped);
  const no_emph = _M0FP37xmatrix13protocol__mbt17page__diff__cards23strip__emphasis__tokens(no_html);
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards23collapse__ws__and__trim(no_emph);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23page__change__gist__mbt(before, after) {
  const a = _M0FP37xmatrix13protocol__mbt17page__diff__cards22split__lines__keep__lf(before);
  const b = _M0FP37xmatrix13protocol__mbt17page__diff__cards22split__lines__keep__lf(after);
  const prose = _M0FP37xmatrix13protocol__mbt17page__diff__cards20markdown__lines__arr(after);
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards22diff__indices__strings(a, b);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const hunk = _bind$3[_];
      const stop = hunk.start2 + hunk.len2 | 0;
      let _tmp$2 = hunk.start2;
      while (true) {
        const idx = _tmp$2;
        if (idx < stop) {
          _L: {
            if (idx >= prose.len) {
              break _L;
            }
            if (idx < 0 || idx >= prose.len) {
              $panic();
            }
            const line = prose.buf[idx];
            if (!line.prose) {
              break _L;
            }
            const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19match__atx__heading(line.line);
            if (_bind$4 === undefined) {
            } else {
              break _L;
            }
            const gist = _M0FP37xmatrix13protocol__mbt17page__diff__cards17plain__page__line(line.line);
            if (gist.length > 0) {
              const bounded = gist.length > 160 ? gist.substring(0, 160) : gist;
              return new _M0TP37xmatrix13protocol__mbt17page__diff__cards17RawPageChangeGist(_M0FP37xmatrix13protocol__mbt17page__diff__cards20page__block__at__mbt(after, line.offset), bounded);
            }
            break _L;
          }
          _tmp$2 = idx + 1 | 0;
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
  const changed = _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__changed__blocks__mbt(before, after);
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards17RawPageChangeGist(changed.length > 0 ? (0 >>> 0 < changed.length ? changed[0] : $oob()) : undefined, undefined);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23is__edit__word__run__cp(cp) {
  return !_M0FP37xmatrix13protocol__mbt17page__diff__cards11is__cjk__cp(cp) && _M0FP37xmatrix13protocol__mbt17page__diff__cards23is__unicode__letter__cp(cp) || (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__unicode__number__cp(cp) || cp === 95);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22tokenize__edit__tokens(text) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const n = text.length;
  let i = 0;
  while (true) {
    if (i < n) {
      const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(text, i);
      const _cp = _bind._0;
      const _step = _bind._1;
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards11is__cjk__cp(_cp)) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(i, i + _step | 0));
        i = i + _step | 0;
      } else {
        if (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__edit__word__run__cp(_cp)) {
          const start = i;
          i = i + _step | 0;
          while (true) {
            if (i < n) {
              const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(text, i);
              const _ncp = _bind$2._0;
              const _nstep = _bind$2._1;
              if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__edit__word__run__cp(_ncp)) {
                break;
              }
              i = i + _nstep | 0;
              continue;
            } else {
              break;
            }
          }
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(start, i));
        } else {
          if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_cp)) {
            const start = i;
            i = i + _step | 0;
            while (true) {
              if (i < n) {
                const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(text, i);
                const _ncp = _bind$2._0;
                const _nstep = _bind$2._1;
                if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_ncp)) {
                  break;
                }
                i = i + _nstep | 0;
                continue;
              } else {
                break;
              }
            }
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(start, i));
          } else {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(i, i + _step | 0));
            i = i + _step | 0;
          }
        }
      }
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards20content__tokens__arr(text) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards22tokenize__edit__tokens(text);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const tok = _bind$3[_];
      if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards9is__blank(tok)) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, tok);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22edit__window__internal(a, b) {
  const _p = a.len;
  const _p$2 = b.len;
  const shorter = _p < _p$2 ? _p : _p$2;
  let prefix = 0;
  let suffix = 0;
  while (true) {
    let _tmp;
    if (prefix < shorter) {
      const _bind = prefix;
      if (_bind < 0 || _bind >= a.len) {
        $panic();
      }
      const _tmp$2 = a.buf[_bind];
      const _bind$2 = prefix;
      if (_bind$2 < 0 || _bind$2 >= b.len) {
        $panic();
      }
      _tmp = _tmp$2 === b.buf[_bind$2];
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
  while (true) {
    let _tmp;
    if ((prefix + suffix | 0) < shorter) {
      const _bind = (a.len - 1 | 0) - suffix | 0;
      if (_bind < 0 || _bind >= a.len) {
        $panic();
      }
      const _tmp$2 = a.buf[_bind];
      const _bind$2 = (b.len - 1 | 0) - suffix | 0;
      if (_bind$2 < 0 || _bind$2 >= b.len) {
        $panic();
      }
      _tmp = _tmp$2 === b.buf[_bind$2];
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
  return { _0: prefix, _1: suffix };
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23page__edit__window__mbt(a, b) {
  const _p = a.length;
  const _p$2 = b.length;
  const shorter = _p < _p$2 ? _p : _p$2;
  let prefix = 0;
  let suffix = 0;
  while (true) {
    let _tmp;
    if (prefix < shorter) {
      const _tmp$2 = prefix;
      const _tmp$3 = _tmp$2 >>> 0 < a.length ? a[_tmp$2] : $oob();
      const _tmp$4 = prefix;
      _tmp = _tmp$3 === (_tmp$4 >>> 0 < b.length ? b[_tmp$4] : $oob());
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
  while (true) {
    let _tmp;
    if ((prefix + suffix | 0) < shorter) {
      const _tmp$2 = (a.length - 1 | 0) - suffix | 0;
      const _tmp$3 = _tmp$2 >>> 0 < a.length ? a[_tmp$2] : $oob();
      const _tmp$4 = (b.length - 1 | 0) - suffix | 0;
      _tmp = _tmp$3 === (_tmp$4 >>> 0 < b.length ? b[_tmp$4] : $oob());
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
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards17RawPageEditWindow(prefix, suffix);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards29is__bridge__stop__punct__code(c) {
  return c === 12290 || (c === 65281 || (c === 65311 || (c === 65307 || (c === 46 || (c === 33 || (c === 63 || (c === 59 || (c === 58 || c === 10))))))));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards24has__bridge__stop__punct(s) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < s.length) {
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards29is__bridge__stop__punct__code(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards28count__non__ws__code__points(s) {
  const n = s.length;
  let i = 0;
  let count = 0;
  while (true) {
    if (i < n) {
      const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(s, i);
      const _cp = _bind._0;
      const _step = _bind._1;
      if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_cp)) {
        count = count + 1 | 0;
      }
      i = i + _step | 0;
      continue;
    } else {
      break;
    }
  }
  return count;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards30trim__common__boundary__spaces(removed, added) {
  let r = removed;
  let a = added;
  const lead_sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  while (true) {
    let _tmp;
    if (r.length > 0) {
      let _tmp$2;
      if (a.length > 0) {
        let _tmp$3;
        const _tmp$4 = r;
        if ((0 >>> 0 < _tmp$4.length ? _tmp$4.charCodeAt(0) : $oob()) === 32) {
          const _tmp$5 = a;
          _tmp$3 = (0 >>> 0 < _tmp$5.length ? _tmp$5.charCodeAt(0) : $oob()) === 32;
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
      _M0IPB13StringBuilderPB6Logger11write__char(lead_sb, 32);
      r = r.substring(1, r.length);
      a = a.substring(1, a.length);
      continue;
    } else {
      break;
    }
  }
  let trail_count = 0;
  while (true) {
    let _tmp;
    if (r.length > 0) {
      let _tmp$2;
      if (a.length > 0) {
        let _tmp$3;
        const _tmp$4 = r;
        const _tmp$5 = r.length - 1 | 0;
        if ((_tmp$5 >>> 0 < _tmp$4.length ? _tmp$4.charCodeAt(_tmp$5) : $oob()) === 32) {
          const _tmp$6 = a;
          const _tmp$7 = a.length - 1 | 0;
          _tmp$3 = (_tmp$7 >>> 0 < _tmp$6.length ? _tmp$6.charCodeAt(_tmp$7) : $oob()) === 32;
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
      trail_count = trail_count + 1 | 0;
      r = r.substring(0, r.length - 1 | 0);
      a = a.substring(0, a.length - 1 | 0);
      continue;
    } else {
      break;
    }
  }
  const trail_sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const _k = _tmp;
    if (_k < trail_count) {
      _M0IPB13StringBuilderPB6Logger11write__char(trail_sb, 32);
      _tmp = _k + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: lead_sb.val, _1: r, _2: a, _3: trail_sb.val };
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(out, text, change) {
  if (text.length === 0) {
    return undefined;
  }
  let _tmp;
  if (out.len > 0) {
    const _bind = out.len - 1 | 0;
    if (_bind < 0 || _bind >= out.len) {
      $panic();
    }
    _tmp = _M0IPC16option6OptionPB2Eq5equalGsE(out.buf[_bind].change, change);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    const _bind = out.len - 1 | 0;
    if (_bind < 0 || _bind >= out.len) {
      $panic();
    }
    const last = out.buf[_bind];
    const _bind$2 = out.len - 1 | 0;
    const _bind$3 = new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegment(`${last.text}${text}`, change);
    if (_bind$2 < 0 || _bind$2 >= out.len) {
      $panic();
    }
    out.buf[_bind$2] = _bind$3;
    return;
  } else {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegment(text, change));
    return;
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards24coalesce__edit__segments(raw) {
  if (raw.len < 3) {
    return raw;
  }
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegmentE([], 0);
  let i = 0;
  while (true) {
    if (i < raw.len) {
      const _bind = i;
      if (_bind < 0 || _bind >= raw.len) {
        $panic();
      }
      const seg = raw.buf[_bind];
      const _bind$2 = seg.change;
      if (_bind$2 === undefined) {
        _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(out, seg.text, undefined);
        i = i + 1 | 0;
        continue;
      }
      let end = i;
      while (true) {
        if (end < raw.len) {
          const _bind$3 = end;
          if (_bind$3 < 0 || _bind$3 >= raw.len) {
            $panic();
          }
          const _bind$4 = raw.buf[_bind$3].change;
          if (_bind$4 === undefined) {
            const index = end;
            let _tmp;
            let _return_value;
            _L: {
              _L$2: {
                if (index <= 0 || index >= (raw.len - 1 | 0)) {
                  _return_value = false;
                  break _L$2;
                }
                if (index < 0 || index >= raw.len) {
                  $panic();
                }
                const seg$2 = raw.buf[index];
                const _bind$5 = seg$2.change;
                if (_bind$5 === undefined) {
                } else {
                  _return_value = false;
                  break _L$2;
                }
                const _bind$6 = index - 1 | 0;
                if (_bind$6 < 0 || _bind$6 >= raw.len) {
                  $panic();
                }
                const prev = raw.buf[_bind$6];
                const _bind$7 = index + 1 | 0;
                if (_bind$7 < 0 || _bind$7 >= raw.len) {
                  $panic();
                }
                const next = raw.buf[_bind$7];
                const _bind$8 = prev.change;
                const _bind$9 = next.change;
                if (_bind$8 === undefined) {
                  _tmp = false;
                } else {
                  const _Some = _bind$8;
                  const _pc = _Some;
                  if (_bind$9 === undefined) {
                    _tmp = false;
                  } else {
                    const _Some$2 = _bind$9;
                    const _nc = _Some$2;
                    if (_M0FP37xmatrix13protocol__mbt17page__diff__cards24has__bridge__stop__punct(seg$2.text)) {
                      _return_value = false;
                      break _L$2;
                    }
                    const non_ws_len = _M0FP37xmatrix13protocol__mbt17page__diff__cards28count__non__ws__code__points(seg$2.text);
                    if (non_ws_len > 2 || _M0FP37xmatrix13protocol__mbt17page__diff__cards19count__code__points(seg$2.text) > 4) {
                      _return_value = false;
                      break _L$2;
                    }
                    if (non_ws_len === 0) {
                      let prev_has_pair;
                      if (index >= 2) {
                        const _bind$10 = index - 2 | 0;
                        if (_bind$10 < 0 || _bind$10 >= raw.len) {
                          $panic();
                        }
                        const _bind$11 = raw.buf[_bind$10].change;
                        let _tmp$2;
                        if (_bind$11 === undefined) {
                          _tmp$2 = false;
                        } else {
                          const _Some$3 = _bind$11;
                          const _p2 = _Some$3;
                          _tmp$2 = !(_p2 === _pc);
                        }
                        prev_has_pair = _tmp$2;
                      } else {
                        prev_has_pair = false;
                      }
                      let next_has_pair;
                      if ((index + 2 | 0) < raw.len) {
                        const _bind$10 = index + 2 | 0;
                        if (_bind$10 < 0 || _bind$10 >= raw.len) {
                          $panic();
                        }
                        const _bind$11 = raw.buf[_bind$10].change;
                        let _tmp$2;
                        if (_bind$11 === undefined) {
                          _tmp$2 = false;
                        } else {
                          const _Some$3 = _bind$11;
                          const _n2 = _Some$3;
                          _tmp$2 = !(_n2 === _nc);
                        }
                        next_has_pair = _tmp$2;
                      } else {
                        next_has_pair = false;
                      }
                      _return_value = _pc === _nc || (prev_has_pair || next_has_pair);
                      break _L$2;
                    }
                    _tmp = true;
                  }
                }
                break _L;
              }
              _tmp = _return_value;
            }
            if (_tmp) {
              end = end + 1 | 0;
              continue;
            } else {
              break;
            }
          } else {
            end = end + 1 | 0;
            continue;
          }
        } else {
          break;
        }
      }
      let has_bridge = false;
      let _tmp = i;
      while (true) {
        const k = _tmp;
        if (k < end) {
          if (k < 0 || k >= raw.len) {
            $panic();
          }
          const _bind$3 = raw.buf[k].change;
          if (_bind$3 === undefined) {
            has_bridge = true;
            break;
          }
          _tmp = k + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (!has_bridge) {
        let _tmp$2 = i;
        while (true) {
          const k = _tmp$2;
          if (k < end) {
            if (k < 0 || k >= raw.len) {
              $panic();
            }
            const _tmp$3 = raw.buf[k].text;
            if (k < 0 || k >= raw.len) {
              $panic();
            }
            _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(out, _tmp$3, raw.buf[k].change);
            _tmp$2 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      } else {
        const rem_sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const add_sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        let has_rem = false;
        let has_add = false;
        let _tmp$2 = i;
        while (true) {
          const k = _tmp$2;
          if (k < end) {
            if (k < 0 || k >= raw.len) {
              $panic();
            }
            const part = raw.buf[k];
            _L: {
              _L$2: {
                const _bind$3 = part.change;
                if (_bind$3 === undefined) {
                  break _L$2;
                } else {
                  const _Some = _bind$3;
                  const _x = _Some;
                  switch (_x) {
                    case "removed": {
                      const _p = part.text;
                      rem_sb.val = `${rem_sb.val}${_p}`;
                      has_rem = true;
                      break;
                    }
                    case "added": {
                      const _p$2 = part.text;
                      add_sb.val = `${add_sb.val}${_p$2}`;
                      has_add = true;
                      break;
                    }
                    default: {
                      break _L$2;
                    }
                  }
                }
                break _L;
              }
              const _p = part.text;
              rem_sb.val = `${rem_sb.val}${_p}`;
              const _p$2 = part.text;
              add_sb.val = `${add_sb.val}${_p$2}`;
            }
            _tmp$2 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (has_rem && has_add) {
          const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards30trim__common__boundary__spaces(rem_sb.val, add_sb.val);
          const _lead = _bind$3._0;
          const _rem = _bind$3._1;
          const _add = _bind$3._2;
          const _trail = _bind$3._3;
          _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(out, _lead, undefined);
          _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(out, _rem, _M0FP37xmatrix13protocol__mbt17page__diff__cards24coalesce__edit__segmentsN6constrS5081);
          _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(out, _add, _M0FP37xmatrix13protocol__mbt17page__diff__cards24coalesce__edit__segmentsN6constrS5082);
          _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(out, _trail, undefined);
        } else {
          if (has_rem) {
            _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(out, rem_sb.val, _M0FP37xmatrix13protocol__mbt17page__diff__cards24coalesce__edit__segmentsN6constrS5083);
          } else {
            if (has_add) {
              _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(out, add_sb.val, _M0FP37xmatrix13protocol__mbt17page__diff__cards24coalesce__edit__segmentsN6constrS5084);
            }
          }
        }
      }
      i = end;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards24line__segments__internal(before, after) {
  const a = _M0FP37xmatrix13protocol__mbt17page__diff__cards22tokenize__edit__tokens(before);
  const b = _M0FP37xmatrix13protocol__mbt17page__diff__cards22tokenize__edit__tokens(after);
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards22edit__window__internal(a, b);
  const _prefix = _bind._0;
  const _suffix = _bind._1;
  const old_mid = _M0FP37xmatrix13protocol__mbt17page__diff__cards14slice__strings(a, _prefix, a.len - _suffix | 0);
  const now_mid = _M0FP37xmatrix13protocol__mbt17page__diff__cards14slice__strings(b, _prefix, b.len - _suffix | 0);
  const _p = old_mid.len;
  const _p$2 = now_mid.len;
  const within_budget = (_p > _p$2 ? _p : _p$2) <= 600;
  const segments = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegmentE([], 0);
  _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(segments, _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(_M0FP37xmatrix13protocol__mbt17page__diff__cards14slice__strings(b, 0, _prefix)), undefined);
  if (within_budget) {
    const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19diff__comm__strings(old_mid, now_mid);
    const _bind$3 = _bind$2.len;
    const _bind$4 = _bind$2.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const part = _bind$4[_];
        if (part.is_common) {
          _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(segments, _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(part.common), undefined);
        } else {
          _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(segments, _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(part.buffer1), _M0FP37xmatrix13protocol__mbt17page__diff__cards24line__segments__internalN6constrS5144);
          _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(segments, _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(part.buffer2), _M0FP37xmatrix13protocol__mbt17page__diff__cards24line__segments__internalN6constrS5145);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  } else {
    _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(segments, _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(old_mid), _M0FP37xmatrix13protocol__mbt17page__diff__cards24line__segments__internalN6constrS5146);
    _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(segments, _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(now_mid), _M0FP37xmatrix13protocol__mbt17page__diff__cards24line__segments__internalN6constrS5147);
  }
  _M0FP37xmatrix13protocol__mbt17page__diff__cards15push__edit__seg(segments, _M0FP37xmatrix13protocol__mbt17page__diff__cards13join__strings(_M0FP37xmatrix13protocol__mbt17page__diff__cards14slice__strings(b, b.len - _suffix | 0, b.len)), undefined);
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards24coalesce__edit__segments(segments);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards15lcs__similarity(a, b) {
  if (a.len === 0 || b.len === 0) {
    return 0;
  }
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards22edit__window__internal(a, b);
  const _prefix = _bind._0;
  const _suffix = _bind._1;
  const _p = a.len;
  const _p$2 = b.len;
  const within_budget = (((_p > _p$2 ? _p : _p$2) - _prefix | 0) - _suffix | 0) <= 600;
  let kept = 0;
  if (within_budget) {
    const old_mid = _M0FP37xmatrix13protocol__mbt17page__diff__cards14slice__strings(a, _prefix, a.len - _suffix | 0);
    const now_mid = _M0FP37xmatrix13protocol__mbt17page__diff__cards14slice__strings(b, _prefix, b.len - _suffix | 0);
    const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19diff__comm__strings(old_mid, now_mid);
    const _bind$3 = _bind$2.len;
    const _bind$4 = _bind$2.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const part = _bind$4[_];
        if (part.is_common) {
          kept = kept + part.common.len | 0;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _tmp = ((_prefix + _suffix | 0) + kept | 0) + 0;
  const _p$3 = a.len;
  const _p$4 = b.len;
  return _tmp / ((_p$3 < _p$4 ? _p$3 : _p$4) + 0);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards15bag__similarity(a, b) {
  if (a.len === 0 || b.len === 0) {
    return 0;
  }
  if (a.len > 600 || b.len > 600) {
    return 0;
  }
  const _bind = [];
  const counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  const _bind$2 = a.len;
  const _bind$3 = a.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const tok = _bind$3[_];
      const _bind$4 = _M0MPB3Map3getGsiE(counts, tok);
      let c;
      if (_bind$4 === undefined) {
        c = 0;
      } else {
        const _Some = _bind$4;
        c = _Some;
      }
      _M0MPB3Map3setGsiE(counts, tok, c + 1 | 0);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let shared = 0;
  const _bind$4 = b.len;
  const _bind$5 = b.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const tok = _bind$5[_];
      const _bind$6 = _M0MPB3Map3getGsiE(counts, tok);
      if (_bind$6 === undefined) {
      } else {
        const _Some = _bind$6;
        const _left = _Some;
        if (_left > 0) {
          shared = shared + 1 | 0;
          _M0MPB3Map3setGsiE(counts, tok, _left - 1 | 0);
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _tmp$3 = shared + 0;
  const _p = a.len;
  const _p$2 = b.len;
  return _tmp$3 / ((_p < _p$2 ? _p : _p$2) + 0);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards16lead__topic__mbt(text) {
  const n = text.length;
  let colon = -1;
  const limit = n < 61 ? n : 61;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < limit) {
      const c = i >>> 0 < text.length ? text.charCodeAt(i) : $oob();
      if (c === 58 || c === 65306) {
        colon = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (colon <= 0 || colon > 60) {
    return "";
  }
  const head = text.substring(0, colon);
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const hlen = head.length;
  let i = 0;
  while (true) {
    if (i < hlen) {
      const _tmp$2 = i;
      const c = _tmp$2 >>> 0 < head.length ? head.charCodeAt(_tmp$2) : $oob();
      if (c === 40 || c === 65288) {
        let j = i + 1 | 0;
        while (true) {
          if (j < hlen) {
            const _tmp$3 = j;
            const jc = _tmp$3 >>> 0 < head.length ? head.charCodeAt(_tmp$3) : $oob();
            if (jc === 41 || jc === 65289) {
              break;
            }
            j = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (j < hlen) {
          i = j + 1 | 0;
          continue;
        }
      }
      const _p = head.substring(i, i + 1 | 0);
      sb.val = `${sb.val}${_p}`;
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const raw = _M0FP37xmatrix13protocol__mbt17page__diff__cards23collapse__ws__and__trim(sb.val);
  const len = _M0FP37xmatrix13protocol__mbt17page__diff__cards19count__code__points(raw);
  return len >= 3 && len <= 30 ? raw : "";
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards18topics__alike__mbt(a_topic, b_topic) {
  if (a_topic.length === 0 || b_topic.length === 0) {
    return false;
  }
  if (a_topic === b_topic) {
    return true;
  }
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(a_topic, b_topic, 0) || _M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(b_topic, a_topic, 0)) {
    return true;
  }
  const a_tokens = _M0FP37xmatrix13protocol__mbt17page__diff__cards20content__tokens__arr(a_topic);
  const b_tokens = _M0FP37xmatrix13protocol__mbt17page__diff__cards20content__tokens__arr(b_topic);
  const _p = a_tokens.len;
  const _p$2 = b_tokens.len;
  if ((_p < _p$2 ? _p : _p$2) >= 3) {
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards15bag__similarity(a_tokens, b_tokens) >= 0.55;
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22unchanged__char__ratio(segments) {
  let kept = 0;
  let total = 0;
  const _bind = segments.len;
  const _bind$2 = segments.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const seg = _bind$2[_];
      const len = _M0FP37xmatrix13protocol__mbt17page__diff__cards28count__non__ws__code__points(seg.text);
      total = total + len | 0;
      const _bind$3 = seg.change;
      if (_bind$3 === undefined) {
        kept = kept + len | 0;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return total === 0 ? 1 : (kept + 0) / (total + 0);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards12is__hr__line(line) {
  const t = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(line);
  const n = t.length;
  if (n < 3) {
    return false;
  }
  const ch = 0 >>> 0 < t.length ? t.charCodeAt(0) : $oob();
  if (ch !== 45 && (ch !== 42 && ch !== 95)) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if ((i >>> 0 < t.length ? t.charCodeAt(i) : $oob()) !== ch) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21shown__line__internal(line) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards19match__atx__heading(line);
  if (_bind === undefined) {
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards12is__hr__line(line) ? "" : _M0FP37xmatrix13protocol__mbt17page__diff__cards17plain__page__line(line);
  } else {
    const _Some = _bind;
    const _x = _Some;
    const _raw_t = _x._1;
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards20heading__text__clean(_raw_t);
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards19section__at__blocks(blocks, offset) {
  let bid = "";
  let sec = "";
  const _bind = blocks.len;
  const _bind$2 = blocks.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const b = _bind$2[_];
      if (b.start <= offset) {
        bid = b.id;
        sec = b.title;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: bid, _1: sec };
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25score__glimpse__candidate(was, now, allow_cross_hunk) {
  const _p = was.heading;
  const _p$2 = now.heading;
  if (!(_p === _p$2)) {
    return undefined;
  }
  if (was.text === now.text) {
    const _p$3 = was.local_index - now.local_index | 0;
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPair(was, now, 1, 2, _p$3 < 0 ? -_p$3 | 0 : _p$3);
  }
  const _p$3 = was.tokens.len;
  const _p$4 = now.tokens.len;
  const min_tokens = _p$3 < _p$4 ? _p$3 : _p$4;
  if (min_tokens === 0) {
    return undefined;
  }
  const lcs = _M0FP37xmatrix13protocol__mbt17page__diff__cards15lcs__similarity(was.tokens, now.tokens);
  const bag = _M0FP37xmatrix13protocol__mbt17page__diff__cards15bag__similarity(was.tokens, now.tokens);
  const same_topic = _M0FP37xmatrix13protocol__mbt17page__diff__cards18topics__alike__mbt(was.topic, now.topic);
  const matches_in_place = lcs >= 0.5;
  const matches_rewrite = !allow_cross_hunk ? min_tokens >= 8 && (bag >= 0.45 || same_topic && bag >= 0.32) : min_tokens >= 8 && (bag >= 0.52 || same_topic && bag >= 0.4);
  if (!matches_in_place && !matches_rewrite) {
    return undefined;
  }
  const base_score = lcs >= bag ? lcs : bag;
  const score = base_score + (same_topic ? 0.08 : 0);
  let distance;
  if (was.hunk_index === now.hunk_index) {
    const _p$5 = was.local_index - now.local_index | 0;
    distance = _p$5 < 0 ? -_p$5 | 0 : _p$5;
  } else {
    const _p$5 = was.offset - now.offset | 0;
    distance = _p$5 < 0 ? -_p$5 | 0 : _p$5;
  }
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPair(was, now, lcs, score, distance);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25page__edit__glimpses__mbtN12assign__bestS5265(_env, candidates) {
  const pair_by_added = _env._1;
  const paired_taken = _env._0;
  _M0MPC15array5Array8sort__byGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(candidates, (a, b) => b.score > a.score ? 1 : b.score < a.score ? -1 : a.distance - b.distance | 0);
  const _bind = candidates.len;
  const _bind$2 = candidates.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const pair = _bind$2[_];
      _L: {
        if (_M0MPB3Map8containsGibE(paired_taken, pair.was.uid) || _M0MPB3Map8containsGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(pair_by_added, pair.now.uid)) {
          break _L;
        }
        _M0MPB3Map3setGibE(paired_taken, pair.was.uid, true);
        _M0MPB3Map3setGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(pair_by_added, pair.now.uid, pair);
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25page__edit__glimpses__mbt(before, after) {
  const old_lines = _M0FP37xmatrix13protocol__mbt17page__diff__cards20markdown__lines__arr(before);
  const new_lines = _M0FP37xmatrix13protocol__mbt17page__diff__cards20markdown__lines__arr(after);
  const old_blocks = _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__arr(before);
  const new_blocks = _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__arr(after);
  const hunks = _M0FP37xmatrix13protocol__mbt17page__diff__cards22diff__indices__strings(_M0FP37xmatrix13protocol__mbt17page__diff__cards22split__lines__keep__lf(before), _M0FP37xmatrix13protocol__mbt17page__diff__cards22split__lines__keep__lf(after));
  const taken_all = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards15GlimpseHunkLineE([], 0);
  const added_all = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards15GlimpseHunkLineE([], 0);
  const hunk_taken = new _M0TPB5ArrayGRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards15GlimpseHunkLineEE([], 0);
  const hunk_added = new _M0TPB5ArrayGRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards15GlimpseHunkLineEE([], 0);
  let next_uid = 0;
  let _tmp = 0;
  while (true) {
    const hi = _tmp;
    if (hi < hunks.len) {
      if (hi < 0 || hi >= hunks.len) {
        $panic();
      }
      const h = hunks.buf[hi];
      const taken = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards15GlimpseHunkLineE([], 0);
      let local_idx = 0;
      let _tmp$2 = h.start1;
      while (true) {
        const idx = _tmp$2;
        if (idx < (h.start1 + h.len1 | 0) && idx < old_lines.len) {
          _L: {
            if (idx < 0 || idx >= old_lines.len) {
              $panic();
            }
            const ml = old_lines.buf[idx];
            if (!ml.prose) {
              break _L;
            }
            const txt = _M0FP37xmatrix13protocol__mbt17page__diff__cards21shown__line__internal(ml.line);
            if (txt.length === 0) {
              break _L;
            }
            const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards19section__at__blocks(old_blocks, ml.offset);
            const _bid = _bind._0;
            const _sec = _bind._1;
            const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19match__atx__heading(ml.line);
            const is_hdg = !(_bind$2 === undefined);
            const item = new _M0TP37xmatrix13protocol__mbt17page__diff__cards15GlimpseHunkLine(next_uid, hi, local_idx, ml.offset, txt, is_hdg, _bid, _sec, _M0FP37xmatrix13protocol__mbt17page__diff__cards20content__tokens__arr(txt), _M0FP37xmatrix13protocol__mbt17page__diff__cards16lead__topic__mbt(txt));
            next_uid = next_uid + 1 | 0;
            local_idx = local_idx + 1 | 0;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(taken, item);
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(taken_all, item);
            break _L;
          }
          _tmp$2 = idx + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const added = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards15GlimpseHunkLineE([], 0);
      local_idx = 0;
      let _tmp$3 = h.start2;
      while (true) {
        const idx = _tmp$3;
        if (idx < (h.start2 + h.len2 | 0) && idx < new_lines.len) {
          _L: {
            if (idx < 0 || idx >= new_lines.len) {
              $panic();
            }
            const ml = new_lines.buf[idx];
            if (!ml.prose) {
              break _L;
            }
            const txt = _M0FP37xmatrix13protocol__mbt17page__diff__cards21shown__line__internal(ml.line);
            if (txt.length === 0) {
              break _L;
            }
            const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards19section__at__blocks(new_blocks, ml.offset);
            const _bid = _bind._0;
            const _sec = _bind._1;
            const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19match__atx__heading(ml.line);
            const is_hdg = !(_bind$2 === undefined);
            const item = new _M0TP37xmatrix13protocol__mbt17page__diff__cards15GlimpseHunkLine(next_uid, hi, local_idx, ml.offset, txt, is_hdg, _bid, _sec, _M0FP37xmatrix13protocol__mbt17page__diff__cards20content__tokens__arr(txt), _M0FP37xmatrix13protocol__mbt17page__diff__cards16lead__topic__mbt(txt));
            next_uid = next_uid + 1 | 0;
            local_idx = local_idx + 1 | 0;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(added, item);
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(added_all, item);
            break _L;
          }
          _tmp$3 = idx + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(hunk_taken, taken);
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(hunk_added, added);
      _tmp = hi + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind = [];
  const paired_taken = _M0MPB3Map3MapGibE(new _M0TPB9ArrayViewGUibEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const pair_by_added = _M0MPB3Map3MapGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(new _M0TPB9ArrayViewGUiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairEE(_bind$2, 0, 0), undefined);
  const _env = { _0: paired_taken, _1: pair_by_added };
  let _tmp$2 = 0;
  while (true) {
    const hi = _tmp$2;
    if (hi < hunks.len) {
      const cands = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE([], 0);
      if (hi < 0 || hi >= hunk_taken.len) {
        $panic();
      }
      const _bind$3 = hunk_taken.buf[hi];
      const _bind$4 = _bind$3.len;
      const _bind$5 = _bind$3.buf;
      let _tmp$3 = 0;
      while (true) {
        const _ = _tmp$3;
        if (_ < _bind$4) {
          const was = _bind$5[_];
          if (hi < 0 || hi >= hunk_added.len) {
            $panic();
          }
          const _bind$6 = hunk_added.buf[hi];
          const _bind$7 = _bind$6.len;
          const _bind$8 = _bind$6.buf;
          let _tmp$4 = 0;
          while (true) {
            const _$2 = _tmp$4;
            if (_$2 < _bind$7) {
              const now = _bind$8[_$2];
              const _bind$9 = _M0FP37xmatrix13protocol__mbt17page__diff__cards25score__glimpse__candidate(was, now, false);
              if (_bind$9 === undefined) {
              } else {
                const _Some = _bind$9;
                const _m = _Some;
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(cands, _m);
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
      _M0FP37xmatrix13protocol__mbt17page__diff__cards25page__edit__glimpses__mbtN12assign__bestS5265(_env, cands);
      _tmp$2 = hi + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const cross_cands = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE([], 0);
  const _bind$3 = taken_all.len;
  const _bind$4 = taken_all.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$3) {
      const was = _bind$4[_];
      _L: {
        if (_M0MPB3Map8containsGibE(paired_taken, was.uid)) {
          break _L;
        }
        const _bind$5 = added_all.len;
        const _bind$6 = added_all.buf;
        let _tmp$4 = 0;
        while (true) {
          const _$2 = _tmp$4;
          if (_$2 < _bind$5) {
            const now = _bind$6[_$2];
            _L$2: {
              let _tmp$5;
              if (_M0MPB3Map8containsGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(pair_by_added, now.uid)) {
                _tmp$5 = true;
              } else {
                const _p = was.block_id;
                const _p$2 = now.block_id;
                _tmp$5 = !(_p === _p$2);
              }
              if (_tmp$5) {
                break _L$2;
              }
              const _bind$7 = _M0FP37xmatrix13protocol__mbt17page__diff__cards25score__glimpse__candidate(was, now, true);
              if (_bind$7 === undefined) {
              } else {
                const _Some = _bind$7;
                const _m = _Some;
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(cross_cands, _m);
              }
              break _L$2;
            }
            _tmp$4 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        break _L;
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0FP37xmatrix13protocol__mbt17page__diff__cards25page__edit__glimpses__mbtN12assign__bestS5265(_env, cross_cands);
  const glimpses = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditGlimpseE([], 0);
  let _tmp$4 = 0;
  while (true) {
    const hi = _tmp$4;
    if (hi < hunks.len) {
      if (hi < 0 || hi >= hunk_taken.len) {
        $panic();
      }
      const _bind$5 = hunk_taken.buf[hi];
      const _bind$6 = _bind$5.len;
      const _bind$7 = _bind$5.buf;
      let _tmp$5 = 0;
      while (true) {
        const _ = _tmp$5;
        if (_ < _bind$6) {
          const was = _bind$7[_];
          _L: {
            if (_M0MPB3Map8containsGibE(paired_taken, was.uid)) {
              break _L;
            }
            const _tmp$6 = was.block_id;
            const _tmp$7 = was.section;
            const _bind$8 = [new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegment(was.text, _M0FP37xmatrix13protocol__mbt17page__diff__cards25page__edit__glimpses__mbtN6constrS5266)];
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(glimpses, new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditGlimpse(_tmp$6, _tmp$7, "removed", _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegmentE(_bind$8, 0, 1)), undefined));
            break _L;
          }
          _tmp$5 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (hi < 0 || hi >= hunk_added.len) {
        $panic();
      }
      const _bind$8 = hunk_added.buf[hi];
      const _bind$9 = _bind$8.len;
      const _bind$10 = _bind$8.buf;
      let _tmp$6 = 0;
      while (true) {
        const _ = _tmp$6;
        if (_ < _bind$9) {
          const now = _bind$10[_];
          _L: {
            const _bind$11 = _M0MPB3Map3getGiRP37xmatrix13protocol__mbt17page__diff__cards16GlimpseMatchPairE(pair_by_added, now.uid);
            if (_bind$11 === undefined) {
              if (now.heading) {
                break _L;
              }
              const _tmp$7 = now.block_id;
              const _tmp$8 = now.section;
              const _bind$12 = [new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegment(now.text, _M0FP37xmatrix13protocol__mbt17page__diff__cards25page__edit__glimpses__mbtN6constrS5267)];
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(glimpses, new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditGlimpse(_tmp$7, _tmp$8, "added", _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegmentE(_bind$12, 0, 1)), undefined));
            } else {
              const _Some = _bind$11;
              const _pair = _Some;
              if (_pair.was.text === now.text) {
                break _L;
              }
              const segs = _M0FP37xmatrix13protocol__mbt17page__diff__cards24line__segments__internal(_pair.was.text, now.text);
              const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards19count__code__points(_pair.was.text);
              const _p$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19count__code__points(now.text);
              const max_len = _p > _p$2 ? _p : _p$2;
              const is_heavy = _pair.lcs < 0.5 || max_len >= 90 && _M0FP37xmatrix13protocol__mbt17page__diff__cards22unchanged__char__ratio(segs) < 0.45;
              if (is_heavy) {
                const _tmp$7 = now.block_id;
                const _tmp$8 = now.section;
                const _bind$12 = [new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegment(now.text, _M0FP37xmatrix13protocol__mbt17page__diff__cards25page__edit__glimpses__mbtN6constrS5268)];
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(glimpses, new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditGlimpse(_tmp$7, _tmp$8, "changed", _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegmentE(_bind$12, 0, 1)), _pair.was.text));
              } else {
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(glimpses, new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditGlimpse(now.block_id, now.section, "changed", _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditSegmentE(segs.buf, 0, segs.len)), undefined));
              }
            }
            break _L;
          }
          _tmp$6 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp$4 = hi + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards18RawPageEditGlimpseE(glimpses.buf, 0, glimpses.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards12is__uuid__at(s, pos) {
  if ((pos + 36 | 0) > s.length) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const k = _tmp;
    if (k < 36) {
      const _tmp$2 = pos + k | 0;
      const c = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
      if (k === 8 || (k === 13 || (k === 18 || k === 23))) {
        if (c !== 45) {
          return false;
        }
      } else {
        if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards14is__ascii__hex(c)) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23is__page__token__ci__at(s, pos) {
  if ((pos + 4 | 0) > s.length) {
    return false;
  }
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards28to__lower__ascii__latin1__cp(pos >>> 0 < s.length ? s.charCodeAt(pos) : $oob()) === 112) {
    let _tmp;
    const _tmp$2 = pos + 1 | 0;
    if (_M0FP37xmatrix13protocol__mbt17page__diff__cards28to__lower__ascii__latin1__cp(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) === 97) {
      let _tmp$3;
      const _tmp$4 = pos + 2 | 0;
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards28to__lower__ascii__latin1__cp(_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) === 103) {
        const _tmp$5 = pos + 3 | 0;
        _tmp$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards28to__lower__ascii__latin1__cp(_tmp$5 >>> 0 < s.length ? s.charCodeAt(_tmp$5) : $oob()) === 101;
      } else {
        _tmp$3 = false;
      }
      _tmp = _tmp$3;
    } else {
      _tmp = false;
    }
    return _tmp;
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25page__references__in__mbt(body) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const n = body.length;
  let i = 0;
  while (true) {
    if ((i + 41 | 0) <= n && out.len < 10) {
      const _tmp = i;
      const c = _tmp >>> 0 < body.length ? body.charCodeAt(_tmp) : $oob();
      let _tmp$2;
      if (c === 63 || c === 38) {
        let _tmp$3;
        if ((i + 42 | 0) <= n) {
          let _tmp$4;
          if (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__page__token__ci__at(body, i + 1 | 0)) {
            let _tmp$5;
            const _tmp$6 = i + 5 | 0;
            if ((_tmp$6 >>> 0 < body.length ? body.charCodeAt(_tmp$6) : $oob()) === 61) {
              _tmp$5 = _M0FP37xmatrix13protocol__mbt17page__diff__cards12is__uuid__at(body, i + 6 | 0);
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
      if (_tmp$2) {
        const id = _M0FP37xmatrix13protocol__mbt17page__diff__cards14to__lower__str(body.substring(i + 6 | 0, i + 42 | 0));
        if (!_M0MPB3Map8containsGsbE(seen, id)) {
          _M0MPB3Map3setGsbE(seen, id, true);
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, id);
        }
        i = i + 42 | 0;
        continue;
      }
      let _tmp$3;
      let _tmp$4;
      if (i === 0) {
        _tmp$4 = true;
      } else {
        const _tmp$5 = i - 1 | 0;
        _tmp$4 = !_M0FP37xmatrix13protocol__mbt17page__diff__cards15is__ascii__word(_tmp$5 >>> 0 < body.length ? body.charCodeAt(_tmp$5) : $oob());
      }
      if (_tmp$4) {
        let _tmp$5;
        if (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__page__token__ci__at(body, i)) {
          let _tmp$6;
          const _tmp$7 = i + 4 | 0;
          if ((_tmp$7 >>> 0 < body.length ? body.charCodeAt(_tmp$7) : $oob()) === 58) {
            _tmp$6 = _M0FP37xmatrix13protocol__mbt17page__diff__cards12is__uuid__at(body, i + 5 | 0);
          } else {
            _tmp$6 = false;
          }
          _tmp$5 = _tmp$6;
        } else {
          _tmp$5 = false;
        }
        _tmp$3 = _tmp$5;
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        const id = _M0FP37xmatrix13protocol__mbt17page__diff__cards14to__lower__str(body.substring(i + 5 | 0, i + 41 | 0));
        if (!_M0MPB3Map8containsGsbE(seen, id)) {
          _M0MPB3Map3setGsbE(seen, id, true);
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, id);
        }
        i = i + 41 | 0;
        continue;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__ref__token__internal(page_id, block_id) {
  const base = `page:${_M0FP37xmatrix13protocol__mbt17page__diff__cards14to__lower__str(page_id)}`;
  return block_id.length > 0 ? `${base}#${block_id}` : base;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards27page__reference__token__mbt(page_id, block_id) {
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__ref__token__internal(page_id, block_id);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards19is__block__slug__cp(cp) {
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards23is__unicode__letter__cp(cp) || (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__unicode__number__cp(cp) || (cp === 95 || cp === 45));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards27page__reference__spans__mbt(text) {
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards20RawPageReferenceSpanE([], 0);
  const n = text.length;
  let i = 0;
  while (true) {
    if ((i + 41 | 0) <= n) {
      let _tmp;
      let _tmp$2;
      if (i === 0) {
        _tmp$2 = true;
      } else {
        const _tmp$3 = i - 1 | 0;
        _tmp$2 = !_M0FP37xmatrix13protocol__mbt17page__diff__cards15is__ascii__word(_tmp$3 >>> 0 < text.length ? text.charCodeAt(_tmp$3) : $oob());
      }
      if (_tmp$2) {
        let _tmp$3;
        if (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__page__token__ci__at(text, i)) {
          let _tmp$4;
          const _tmp$5 = i + 4 | 0;
          if ((_tmp$5 >>> 0 < text.length ? text.charCodeAt(_tmp$5) : $oob()) === 58) {
            _tmp$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards12is__uuid__at(text, i + 5 | 0);
          } else {
            _tmp$4 = false;
          }
          _tmp$3 = _tmp$4;
        } else {
          _tmp$3 = false;
        }
        _tmp = _tmp$3;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        const start = i;
        const page_id = _M0FP37xmatrix13protocol__mbt17page__diff__cards14to__lower__str(text.substring(i + 5 | 0, i + 41 | 0));
        let pos = i + 41 | 0;
        let block_id = undefined;
        let _tmp$3;
        if (pos < n) {
          const _tmp$4 = pos;
          _tmp$3 = (_tmp$4 >>> 0 < text.length ? text.charCodeAt(_tmp$4) : $oob()) === 35;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          const slug_start = pos + 1 | 0;
          let slug_pos = slug_start;
          let slug_cps = 0;
          while (true) {
            if (slug_pos < n && slug_cps < 180) {
              const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(text, slug_pos);
              const _cp = _bind._0;
              const _step = _bind._1;
              if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards19is__block__slug__cp(_cp)) {
                break;
              }
              slug_pos = slug_pos + _step | 0;
              slug_cps = slug_cps + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (slug_pos > slug_start) {
            block_id = text.substring(slug_start, slug_pos);
            pos = slug_pos;
          }
        }
        let has_rev = false;
        let rev = 0;
        let rev_pos = pos;
        while (true) {
          let _tmp$4;
          if (rev_pos < n) {
            const _tmp$5 = rev_pos;
            _tmp$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp$5 >>> 0 < text.length ? text.charCodeAt(_tmp$5) : $oob());
          } else {
            _tmp$4 = false;
          }
          if (_tmp$4) {
            rev_pos = rev_pos + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$4;
        if ((rev_pos + 3 | 0) < n) {
          let _tmp$5;
          const _tmp$6 = rev_pos;
          if ((_tmp$6 >>> 0 < text.length ? text.charCodeAt(_tmp$6) : $oob()) === 40) {
            const _tmp$7 = rev_pos + 1 | 0;
            _tmp$5 = _M0FP37xmatrix13protocol__mbt17page__diff__cards28to__lower__ascii__latin1__cp(_tmp$7 >>> 0 < text.length ? text.charCodeAt(_tmp$7) : $oob()) === 114;
          } else {
            _tmp$5 = false;
          }
          _tmp$4 = _tmp$5;
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          const d_start = rev_pos + 2 | 0;
          let d_pos = d_start;
          while (true) {
            let _tmp$5;
            if (d_pos < n) {
              const _tmp$6 = d_pos;
              const _p = _tmp$6 >>> 0 < text.length ? text.charCodeAt(_tmp$6) : $oob();
              _tmp$5 = _p >= 48 && _p <= 57;
            } else {
              _tmp$5 = false;
            }
            if (_tmp$5) {
              d_pos = d_pos + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          let _tmp$5;
          if (d_pos > d_start) {
            let _tmp$6;
            if (d_pos < n) {
              const _tmp$7 = d_pos;
              _tmp$6 = (_tmp$7 >>> 0 < text.length ? text.charCodeAt(_tmp$7) : $oob()) === 41;
            } else {
              _tmp$6 = false;
            }
            _tmp$5 = _tmp$6;
          } else {
            _tmp$5 = false;
          }
          if (_tmp$5) {
            const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards31parse__non__neg__safe__int__str(text.substring(d_start, d_pos));
            if (_bind === undefined) {
            } else {
              const _Some = _bind;
              const _rnum = _Some;
              has_rev = true;
              rev = _rnum;
              pos = d_pos + 1 | 0;
            }
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, new _M0TP37xmatrix13protocol__mbt17page__diff__cards20RawPageReferenceSpan(page_id, block_id, has_rev, rev, start, pos, text.substring(start, pos)));
        i = pos;
        continue;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards20RawPageReferenceSpanE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards24is__valid__github__owner(s) {
  const n = s.length;
  if (n < 1 || n > 39) {
    return false;
  }
  if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__ascii__alnum(0 >>> 0 < s.length ? s.charCodeAt(0) : $oob())) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__ascii__alnum(c) && c !== 45) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23is__valid__github__repo(s) {
  const n = s.length;
  if (n < 1 || (n > 100 || (s === "." || s === ".."))) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__ascii__alnum(c) && (c !== 46 && (c !== 95 && c !== 45))) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22is__valid__github__ref(s) {
  const n = s.length;
  if (n < 1 || n > 250) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__ascii__alnum(c) && (c !== 46 && (c !== 95 && (c !== 47 && c !== 45)))) {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let pos = 0;
  while (true) {
    if (pos <= n) {
      const slash = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(s, 47, pos);
      const end = slash < 0 ? n : slash;
      const part = s.substring(pos, end);
      if (part.length === 0 || part === "..") {
        return false;
      }
      if (slash < 0) {
        break;
      }
      pos = slash + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards32validate__github__file__ref__mbt(owner, repo, path_parts, ref_name) {
  if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards24is__valid__github__owner(owner) || !_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__valid__github__repo(repo)) {
    return undefined;
  }
  if (path_parts.length === 0) {
    return undefined;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < path_parts.length) {
      const part = i >>> 0 < path_parts.length ? path_parts[i] : $oob();
      if (part.length === 0 || (part === "." || part === "..")) {
        return undefined;
      }
      let _tmp$2 = 0;
      while (true) {
        const j = _tmp$2;
        if (j < part.length) {
          if ((j >>> 0 < part.length ? part.charCodeAt(j) : $oob()) < 32) {
            return undefined;
          }
          _tmp$2 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (i > 0) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, 47);
      }
      sb.val = `${sb.val}${part}`;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const joined = sb.val;
  if (joined.length > 500) {
    return undefined;
  }
  if (ref_name === undefined) {
  } else {
    const _Some = ref_name;
    const _r = _Some;
    if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards22is__valid__github__ref(_r)) {
      return undefined;
    }
  }
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards16RawGitHubFileRef(`${owner}/${repo}`, joined, ref_name);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards38extract__github__file__raw__links__mbt(markdown) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards20markdown__lines__arr(markdown);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const entry = _bind$3[_];
      _L: {
        if (!entry.prose) {
          break _L;
        }
        const line = entry.line;
        const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const n = line.length;
        let i = 0;
        while (true) {
          if (i < n) {
            const _tmp$2 = i;
            if ((_tmp$2 >>> 0 < line.length ? line.charCodeAt(_tmp$2) : $oob()) === 96) {
              const close = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(line, 96, i + 1 | 0);
              if (close >= 0) {
                let _tmp$3 = i;
                while (true) {
                  const _k = _tmp$3;
                  if (_k <= close) {
                    _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
                    _tmp$3 = _k + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                i = close + 1 | 0;
                continue;
              }
            }
            const _p = line.substring(i, i + 1 | 0);
            sb.val = `${sb.val}${_p}`;
            i = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const masked = sb.val;
        const mlen = masked.length;
        let pos = 0;
        while (true) {
          if (pos < mlen) {
            const at = _M0FP37xmatrix13protocol__mbt17page__diff__cards14index__of__str(masked, `](${_M0FP37xmatrix13protocol__mbt17page__diff__cards38extract__github__file__raw__links__mbtN6schemeS5468}`, pos);
            if (at < 0) {
              break;
            }
            const url_start = at + 2 | 0;
            let url_end = url_start + _M0FP37xmatrix13protocol__mbt17page__diff__cards38extract__github__file__raw__links__mbtN6schemeS5468.length | 0;
            while (true) {
              if (url_end < mlen) {
                const _tmp$2 = url_end;
                const c = _tmp$2 >>> 0 < masked.length ? masked.charCodeAt(_tmp$2) : $oob();
                if (c === 41 || _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(c)) {
                  break;
                }
                url_end = url_end + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            let close_pos = url_end;
            let _tmp$2;
            if (close_pos < mlen) {
              const _tmp$3 = close_pos;
              _tmp$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp$3 >>> 0 < masked.length ? masked.charCodeAt(_tmp$3) : $oob());
            } else {
              _tmp$2 = false;
            }
            if (_tmp$2) {
              while (true) {
                let _tmp$3;
                if (close_pos < mlen) {
                  const _tmp$4 = close_pos;
                  _tmp$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_tmp$4 >>> 0 < masked.length ? masked.charCodeAt(_tmp$4) : $oob());
                } else {
                  _tmp$3 = false;
                }
                if (_tmp$3) {
                  close_pos = close_pos + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              let _tmp$3;
              if (close_pos < mlen) {
                const _tmp$4 = close_pos;
                _tmp$3 = (_tmp$4 >>> 0 < masked.length ? masked.charCodeAt(_tmp$4) : $oob()) === 34;
              } else {
                _tmp$3 = false;
              }
              if (_tmp$3) {
                const end_q = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(masked, 34, close_pos + 1 | 0);
                if (end_q >= 0) {
                  close_pos = end_q + 1 | 0;
                } else {
                  pos = url_end;
                  continue;
                }
              }
            }
            let _tmp$3;
            if (close_pos < mlen) {
              let _tmp$4;
              const _tmp$5 = close_pos;
              if ((_tmp$5 >>> 0 < masked.length ? masked.charCodeAt(_tmp$5) : $oob()) === 41) {
                _tmp$4 = url_end > (url_start + _M0FP37xmatrix13protocol__mbt17page__diff__cards38extract__github__file__raw__links__mbtN6schemeS5468.length | 0);
              } else {
                _tmp$4 = false;
              }
              _tmp$3 = _tmp$4;
            } else {
              _tmp$3 = false;
            }
            if (_tmp$3) {
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, masked.substring(url_start, url_end));
              pos = close_pos + 1 | 0;
            } else {
              pos = url_start + _M0FP37xmatrix13protocol__mbt17page__diff__cards38extract__github__file__raw__links__mbtN6schemeS5468.length | 0;
            }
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
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards15is__sha256__hex(s) {
  if (s.length !== 64) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 64) {
      if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards21is__ascii__lower__hex(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21parse__hash__dot__ext(file) {
  const n = file.length;
  if (n < 67 || (n > 70 || (64 >>> 0 < file.length ? file.charCodeAt(64) : $oob()) !== 46)) {
    return undefined;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 64) {
      if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards21is__ascii__lower__hex(i >>> 0 < file.length ? file.charCodeAt(i) : $oob())) {
        return undefined;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 65;
  while (true) {
    const i = _tmp$2;
    if (i < n) {
      const c = i >>> 0 < file.length ? file.charCodeAt(i) : $oob();
      if (!(c >= 48 && c <= 57 || c >= 97 && c <= 122)) {
        return undefined;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: file.substring(0, 64), _1: file.substring(65, n) };
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__ext(ext) {
  switch (ext) {
    case "pdf": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5508;
    }
    case "txt": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5509;
    }
    case "md": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5510;
    }
    case "csv": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5511;
    }
    case "json": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5512;
    }
    case "zip": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5513;
    }
    case "mp3": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5514;
    }
    case "m4a": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5515;
    }
    case "aac": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5516;
    }
    case "wav": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5517;
    }
    case "flac": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5518;
    }
    case "ogg": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5519;
    }
    case "weba": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5520;
    }
    case "doc": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5521;
    }
    case "docx": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5522;
    }
    case "xls": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5523;
    }
    case "xlsx": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5524;
    }
    case "ppt": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5525;
    }
    case "pptx": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5526;
    }
    case "bin": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__extN6constrS5527;
    }
    default: {
      return undefined;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mime(bare) {
  switch (bare) {
    case "application/pdf": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5529;
    }
    case "text/plain": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5530;
    }
    case "text/markdown": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5531;
    }
    case "text/csv": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5532;
    }
    case "application/json": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5533;
    }
    case "application/zip": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5534;
    }
    case "audio/mpeg": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5535;
    }
    case "audio/mp4": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5536;
    }
    case "audio/aac": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5537;
    }
    case "audio/wav": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5538;
    }
    case "audio/flac": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5539;
    }
    case "audio/ogg": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5540;
    }
    case "audio/webm": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5541;
    }
    case "application/msword": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5542;
    }
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5543;
    }
    case "application/vnd.ms-excel": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5544;
    }
    case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5545;
    }
    case "application/vnd.ms-powerpoint": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5546;
    }
    case "application/vnd.openxmlformats-officedocument.presentationml.presentation": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5547;
    }
    case "application/octet-stream": {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mimeN6constrS5548;
    }
    default: {
      return undefined;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22page__file__entry__mbt(file) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards21parse__hash__dot__ext(file);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _x = _Some;
    const _hash = _x._0;
    const _ext = _x._1;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__ext(_ext);
    if (_bind$2 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$2;
      const _mime_type = _Some$2;
      return new _M0TP37xmatrix13protocol__mbt17page__diff__cards21RawPageFileAttachment(file, _hash, _mime_type);
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__reference__mbt(scheme, content_hash, mime_type, filename, ext_from_mime_helper) {
  if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards15is__sha256__hex(content_hash)) {
    return undefined;
  }
  const trimmed_name = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(filename);
  let dot = -1;
  let k = trimmed_name.length - 1 | 0;
  while (true) {
    if (k >= 0) {
      const _tmp = k;
      if ((_tmp >>> 0 < trimmed_name.length ? trimmed_name.charCodeAt(_tmp) : $oob()) === 46) {
        dot = k;
        break;
      }
      k = k - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (dot >= 0) {
    const ext_raw = _M0FP37xmatrix13protocol__mbt17page__diff__cards14to__lower__str(trimmed_name.substring(dot + 1 | 0, trimmed_name.length));
    if (ext_raw.length >= 2 && ext_raw.length <= 5) {
      let all_valid = true;
      let _tmp = 0;
      while (true) {
        const j = _tmp;
        if (j < ext_raw.length) {
          const c = j >>> 0 < ext_raw.length ? ext_raw.charCodeAt(j) : $oob();
          if (!(c >= 48 && c <= 57 || c >= 97 && c <= 122)) {
            all_valid = false;
            break;
          }
          _tmp = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let _tmp$2;
      if (all_valid) {
        const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__ext(ext_raw);
        _tmp$2 = !(_bind === undefined);
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        return `${scheme}${content_hash}.${ext_raw}`;
      }
    }
  }
  let _tmp;
  if (ext_from_mime_helper.length > 0) {
    const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__mime__for__ext(ext_from_mime_helper);
    _tmp = !(_bind === undefined);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return `${scheme}${content_hash}.${ext_from_mime_helper}`;
  }
  const semi = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(mime_type, 59, 0);
  const bare_raw = semi >= 0 ? mime_type.substring(0, semi) : mime_type;
  const bare = _M0FP37xmatrix13protocol__mbt17page__diff__cards14to__lower__str(_M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(bare_raw));
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards32page__file__ext__for__bare__mime(bare);
  if (_bind === undefined) {
    return `${scheme}${content_hash}.bin`;
  } else {
    const _Some = _bind;
    const _ext = _Some;
    return `${scheme}${content_hash}.${_ext}`;
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards33extract__scheme__hash__files__mbt(markdown, scheme) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const n = markdown.length;
  const slen = scheme.length;
  let pos = 0;
  while (true) {
    if (pos < n) {
      const at = _M0FP37xmatrix13protocol__mbt17page__diff__cards14index__of__str(markdown, scheme, pos);
      if (at < 0) {
        break;
      }
      const f_start = at + slen | 0;
      if ((f_start + 67 | 0) <= n) {
        let f_end = f_start + 65 | 0;
        while (true) {
          if (f_end < n && f_end < (f_start + 70 | 0)) {
            const _tmp = f_end;
            const c = _tmp >>> 0 < markdown.length ? markdown.charCodeAt(_tmp) : $oob();
            if (c >= 48 && c <= 57 || c >= 97 && c <= 122) {
              f_end = f_end + 1 | 0;
            } else {
              break;
            }
            continue;
          } else {
            break;
          }
        }
        const cand = markdown.substring(f_start, f_end);
        const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21parse__hash__dot__ext(cand);
        if (_bind$2 === undefined) {
        } else {
          if (!_M0MPB3Map8containsGsbE(seen, cand)) {
            _M0MPB3Map3setGsbE(seen, cand, true);
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, cand);
          }
          pos = f_end;
          continue;
        }
      }
      pos = f_start;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards26parse__hash__dot__ext__mbt(file) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards21parse__hash__dot__ext(file);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _x = _Some;
    const _hash = _x._0;
    const _ext = _x._1;
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards12RawPageMedia(file, _hash, _ext, false);
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards20is__sha256__hex__mbt(s) {
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards15is__sha256__hex(s);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards43is__duplicated__full__page__corruption__mbt(base, live) {
  const min_live = _M0MPC16double6Double7to__int(_M0MPC16double6Double5floor((base.length + 0) * 1.75));
  if (base.length < 2048 || live.length < min_live) {
    return false;
  }
  const _bind = [];
  const base_counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  const base_order = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards18split__lines__crlf(base);
  const _bind$3 = _bind$2.len;
  const _bind$4 = _bind$2.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const raw = _bind$4[_];
      _L: {
        const line = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(raw);
        if (line.length < 20) {
          break _L;
        }
        const _bind$5 = _M0MPB3Map3getGsiE(base_counts, line);
        if (_bind$5 === undefined) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(base_order, line);
          _M0MPB3Map3setGsiE(base_counts, line, 1);
        } else {
          const _Some = _bind$5;
          const _c = _Some;
          _M0MPB3Map3setGsiE(base_counts, line, _c + 1 | 0);
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const unique_lines = new _M0TPB5ArrayGsE([], 0);
  const _bind$5 = base_order.len;
  const _bind$6 = base_order.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$5) {
      const line = _bind$6[_];
      const _bind$7 = _M0MPB3Map3getGsiE(base_counts, line);
      if (_bind$7 === undefined) {
      } else {
        const _Some = _bind$7;
        const _x = _Some;
        if (_x === 1) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(unique_lines, line);
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (unique_lines.len < 8) {
    return false;
  }
  const _bind$7 = [];
  const live_counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$7, 0, 0), undefined);
  const _bind$8 = _M0FP37xmatrix13protocol__mbt17page__diff__cards18split__lines__crlf(live);
  const _bind$9 = _bind$8.len;
  const _bind$10 = _bind$8.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$9) {
      const raw = _bind$10[_];
      _L: {
        const line = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(raw);
        if (line.length < 20 || !_M0MPB3Map8containsGsiE(base_counts, line)) {
          break _L;
        }
        const _bind$11 = _M0MPB3Map3getGsiE(live_counts, line);
        let c;
        if (_bind$11 === undefined) {
          c = 0;
        } else {
          const _Some = _bind$11;
          c = _Some;
        }
        _M0MPB3Map3setGsiE(live_counts, line, c + 1 | 0);
        break _L;
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let duplicated = 0;
  const _bind$11 = unique_lines.len;
  const _bind$12 = unique_lines.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$11) {
      const line = _bind$12[_];
      const _bind$13 = _M0MPB3Map3getGsiE(live_counts, line);
      if (_bind$13 === undefined) {
      } else {
        const _Some = _bind$13;
        const _c = _Some;
        if (_c >= 2) {
          duplicated = duplicated + 1 | 0;
        }
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return (Math.imul(duplicated, 5) | 0) >= (Math.imul(unique_lines.len, 4) | 0);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__worded__type(t) {
  return t === "paragraph" || (t === "heading" || (t === "table_cell" || t === "table_header"));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards19is__textblock__type(t) {
  return t === "paragraph" || (t === "heading" || (t === "code_block" || (t === "table_cell" || (t === "table_header" || t === "markdown"))));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards14is__leaf__type(t) {
  return t === "text" || (t === "image" || (t === "hard_break" || (t === "horizontal_rule" || t === "markdown_inline")));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21tokenize__diff__words(text) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const n = text.length;
  let i = 0;
  while (true) {
    if (i < n) {
      const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(text, i);
      const _cp = _bind._0;
      const _step = _bind._1;
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards11is__cjk__cp(_cp)) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(i, i + _step | 0));
        i = i + _step | 0;
      } else {
        if (_M0FP37xmatrix13protocol__mbt17page__diff__cards24is__merge__word__run__cp(_cp)) {
          const start = i;
          i = i + _step | 0;
          while (true) {
            if (i < n) {
              const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(text, i);
              const _ncp = _bind$2._0;
              const _nstep = _bind$2._1;
              if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards24is__merge__word__run__cp(_ncp)) {
                break;
              }
              i = i + _nstep | 0;
              continue;
            } else {
              break;
            }
          }
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(start, i));
        } else {
          if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_cp)) {
            const start = i;
            i = i + _step | 0;
            while (true) {
              if (i < n) {
                const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(text, i);
                const _ncp = _bind$2._0;
                const _nstep = _bind$2._1;
                if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(_ncp)) {
                  break;
                }
                i = i + _nstep | 0;
                continue;
              } else {
                break;
              }
            }
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(start, i));
          } else {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, text.substring(i, i + _step | 0));
            i = i + _step | 0;
          }
        }
      }
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(node) {
  if (node.$tag === 6) {
    const _Object = node;
    const _m = _Object._0;
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, "type");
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
  } else {
    return "";
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__attrs(node) {
  if (node.$tag === 6) {
    const _Object = node;
    const _m = _Object._0;
    _L: {
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, "attrs");
      if (_bind === undefined) {
        break _L;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object$2 = _x;
          const _a = _Object$2._0;
          return _a;
        } else {
          break _L;
        }
      }
    }
    return undefined;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(node) {
  if (node.$tag === 6) {
    const _Object = node;
    const _m = _Object._0;
    _L: {
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, "content");
      if (_bind === undefined) {
        break _L;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          return _Array._0;
        } else {
          break _L;
        }
      }
    }
    return new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    return new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__text(node) {
  if (node.$tag === 6) {
    const _Object = node;
    const _m = _Object._0;
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, "text");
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
  } else {
    return "";
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__marks(node) {
  if (node.$tag === 6) {
    const _Object = node;
    const _m = _Object._0;
    _L: {
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, "marks");
      if (_bind === undefined) {
        break _L;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          return _Array._0;
        } else {
          break _L;
        }
      }
    }
    return new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    return new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards18j__diff__separator(node) {
  if (node.$tag === 6) {
    const _Object = node;
    const _m = _Object._0;
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, "diffSeparator");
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
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(node) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__attrs(node);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _a = _Some;
    _L: {
      const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(_a, "change");
      if (_bind$2 === undefined) {
        break _L;
      } else {
        const _Some$2 = _bind$2;
        const _x = _Some$2;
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
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards18j__has__mark__type(node, mark_type) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__marks(node);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const m = _bind$3[_];
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(m) === mark_type) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(node) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  if (node.$tag === 6) {
    const _Object = node;
    const _m = _Object._0;
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
    while (true) {
      const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        const _k = _x._0;
        const _v = _x._1;
        if (_k === "attrs") {
          if (_v.$tag === 6) {
            const _Object$2 = _v;
            const _a = _Object$2._0;
            const _bind$3 = [];
            const na = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
            const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(_a);
            while (true) {
              const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
              if (_bind$4 === undefined) {
                break;
              } else {
                const _Some$2 = _bind$4;
                const _x$2 = _Some$2;
                const _ak = _x$2._0;
                const _av = _x$2._1;
                _M0MPB3Map3setGsRPC14json4JsonE(na, _ak, _av);
                continue;
              }
            }
            _M0MPB3Map3setGsRPC14json4JsonE(out, "attrs", new _M0DTPC14json4Json6Object(na));
          }
        } else {
          if (_k === "marks") {
            if (_v.$tag === 5) {
              const _Array = _v;
              const _ms = _Array._0;
              const nms = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
              const _bind$3 = _ms.len;
              const _bind$4 = _ms.buf;
              let _tmp = 0;
              while (true) {
                const _ = _tmp;
                if (_ < _bind$3) {
                  const mk = _bind$4[_];
                  if (mk.$tag === 6) {
                    const _Object$2 = mk;
                    const _mm = _Object$2._0;
                    const _bind$5 = [];
                    const nmm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
                    const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(_mm);
                    while (true) {
                      const _bind$6 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
                      if (_bind$6 === undefined) {
                        break;
                      } else {
                        const _Some$2 = _bind$6;
                        const _x$2 = _Some$2;
                        const _mkk = _x$2._0;
                        const _mkv = _x$2._1;
                        _M0MPB3Map3setGsRPC14json4JsonE(nmm, _mkk, _mkv);
                        continue;
                      }
                    }
                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(nms, new _M0DTPC14json4Json6Object(nmm));
                  }
                  _tmp = _ + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              _M0MPB3Map3setGsRPC14json4JsonE(out, "marks", new _M0DTPC14json4Json5Array(nms));
            }
          } else {
            if (_k === "content") {
              if (_v.$tag === 5) {
                const _Array = _v;
                const _cs = _Array._0;
                const ncs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
                const _bind$3 = _cs.len;
                const _bind$4 = _cs.buf;
                let _tmp = 0;
                while (true) {
                  const _ = _tmp;
                  if (_ < _bind$3) {
                    const ch = _bind$4[_];
                    const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(ch);
                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(ncs, new _M0DTPC14json4Json6Object(_p));
                    _tmp = _ + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                _M0MPB3Map3setGsRPC14json4JsonE(out, "content", new _M0DTPC14json4Json5Array(ncs));
              }
            } else {
              _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _v);
            }
          }
        }
        continue;
      }
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__whole__node(node, change) {
  const out = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(node);
  const _bind = [];
  const next_attrs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(out, "attrs");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _a = _Object._0;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_a);
      while (true) {
        const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$3 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$3;
          const _x$2 = _Some$2;
          const _k = _x$2._0;
          const _v = _x$2._1;
          _M0MPB3Map3setGsRPC14json4JsonE(next_attrs, _k, _v);
          continue;
        }
      }
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(next_attrs, "change", new _M0DTPC14json4Json6String(change));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "attrs", new _M0DTPC14json4Json6Object(next_attrs));
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(node) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__attrs(node);
  if (_bind === undefined) {
    return node;
  } else {
    const _Some = _bind;
    const _a = _Some;
    if (!_M0MPB3Map8containsGsRPC14json4JsonE(_a, "change")) {
      return node;
    } else {
      const out = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(node);
      const _bind$2 = [];
      const next_attrs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_a);
      while (true) {
        const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$3 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$3;
          const _x = _Some$2;
          const _k = _x._0;
          const _v = _x._1;
          const _p = "change";
          if (!(_k === _p)) {
            _M0MPB3Map3setGsRPC14json4JsonE(next_attrs, _k, _v);
          }
          continue;
        }
      }
      if (next_attrs.size > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "attrs", new _M0DTPC14json4Json6Object(next_attrs));
      } else {
        _M0MPB3Map6removeGsRPC14json4JsonE(out, "attrs");
      }
      return new _M0DTPC14json4Json6Object(out);
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__between(node) {
  const t = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(node);
  if (t === "text") {
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__text(node);
  }
  if (t === "markdown_inline") {
    const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__attrs(node);
    if (_bind === undefined) {
      return "￼";
    } else {
      const _Some = _bind;
      const _a = _Some;
      _L: {
        const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(_a, "source");
        if (_bind$2 === undefined) {
          break _L;
        } else {
          const _Some$2 = _bind$2;
          const _x = _Some$2;
          if (_x.$tag === 4) {
            const _String = _x;
            const _s = _String._0;
            return _s;
          } else {
            break _L;
          }
        }
      }
      return "￼";
    }
  }
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards14is__leaf__type(t)) {
    return "￼";
  }
  const children = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(node);
  if (children.len === 0) {
    return "";
  }
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards19is__textblock__type(t)) {
    const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _bind = children.len;
    const _bind$2 = children.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const ch = _bind$2[_];
        const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__between(ch);
        sb.val = `${sb.val}${_p}`;
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return sb.val;
  }
  const parts = new _M0TPB5ArrayGsE([], 0);
  const _bind = children.len;
  const _bind$2 = children.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const ch = _bind$2[_];
      const part = _M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__between(ch);
      if (part.length > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(parts, part);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < parts.len) {
      if (i > 0) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, 10);
      }
      if (i < 0 || i >= parts.len) {
        $panic();
      }
      const _p = parts.buf[i];
      sb.val = `${sb.val}${_p}`;
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__content(node) {
  const t = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(node);
  if (t === "text") {
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__text(node);
  }
  if (t === "markdown_inline") {
    const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__attrs(node);
    if (_bind === undefined) {
      return "";
    } else {
      const _Some = _bind;
      const _a = _Some;
      _L: {
        const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(_a, "source");
        if (_bind$2 === undefined) {
          break _L;
        } else {
          const _Some$2 = _bind$2;
          const _x = _Some$2;
          if (_x.$tag === 4) {
            const _String = _x;
            const _s = _String._0;
            return _s;
          } else {
            break _L;
          }
        }
      }
      return "";
    }
  }
  if (t === "hard_break") {
    return "\n";
  }
  const children = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(node);
  if (children.len === 0) {
    return "";
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _bind = children.len;
  const _bind$2 = children.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const ch = _bind$2[_];
      const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__content(ch);
      sb.val = `${sb.val}${_p}`;
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards26j__node__plain__text__walk(node, include_deleted) {
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards18j__diff__separator(node)) {
    return "";
  }
  if (!include_deleted) {
    if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(node), _M0FP37xmatrix13protocol__mbt17page__diff__cards26j__node__plain__text__walkN6constrS5864) || _M0FP37xmatrix13protocol__mbt17page__diff__cards18j__has__mark__type(node, "deleted")) {
      return "";
    }
  }
  const t = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(node);
  if (t === "text") {
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__text(node);
  }
  if (t === "markdown_inline") {
    const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__attrs(node);
    if (_bind === undefined) {
      return "";
    } else {
      const _Some = _bind;
      const _a = _Some;
      _L: {
        const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(_a, "source");
        if (_bind$2 === undefined) {
          break _L;
        } else {
          const _Some$2 = _bind$2;
          const _x = _Some$2;
          if (_x.$tag === 4) {
            const _String = _x;
            const _s = _String._0;
            return _s;
          } else {
            break _L;
          }
        }
      }
      return "";
    }
  }
  if (t === "hard_break") {
    return " ";
  }
  const children = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(node);
  if (children.len === 0) {
    return "";
  }
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards19is__textblock__type(t)) {
    const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _bind = children.len;
    const _bind$2 = children.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const ch = _bind$2[_];
        const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards26j__node__plain__text__walk(ch, include_deleted);
        sb.val = `${sb.val}${_p}`;
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return sb.val;
  }
  const parts = new _M0TPB5ArrayGsE([], 0);
  const _bind = children.len;
  const _bind$2 = children.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const ch = _bind$2[_];
      const part = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards26j__node__plain__text__walk(ch, include_deleted));
      if (part.length > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(parts, part);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < parts.len) {
      if (i > 0) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, 10);
      }
      if (i < 0 || i >= parts.len) {
        $panic();
      }
      const _p = parts.buf[i];
      sb.val = `${sb.val}${_p}`;
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards40page__diff__node__plain__text__json__mbt(node_json, include_deleted) {
  let node;
  let _try_err;
  _L: {
    _L$2: {
      const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(node_json, 0, node_json.length), 128, false, false);
      if (_bind.$tag === 1) {
        const _ok = _bind;
        node = _ok._0;
      } else {
        const _err = _bind;
        _try_err = _err._0;
        break _L$2;
      }
      break _L;
    }
    return "";
  }
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards26j__node__plain__text__walk(node, include_deleted));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards18bag__of__text__map(text) {
  const _bind = [];
  const bag = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21tokenize__diff__words(text);
  const _bind$3 = _bind$2.len;
  const _bind$4 = _bind$2.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const tok = _bind$4[_];
      if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards9is__blank(tok)) {
        const _bind$5 = _M0MPB3Map3getGsiE(bag, tok);
        let c;
        if (_bind$5 === undefined) {
          c = 0;
        } else {
          const _Some = _bind$5;
          c = _Some;
        }
        _M0MPB3Map3setGsiE(bag, tok, c + 1 | 0);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return bag;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards29shared__bag__counts__internal(x, y) {
  let shared = 0;
  let in_a = 0;
  let in_b = 0;
  const _it = _M0MPB3Map5iter2GsiE(x);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsiE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _word = _x._0;
      const _count = _x._1;
      in_a = in_a + _count | 0;
      const _bind$2 = _M0MPB3Map3getGsiE(y, _word);
      if (_bind$2 === undefined) {
      } else {
        const _Some$2 = _bind$2;
        const _yc = _Some$2;
        shared = shared + (_count < _yc ? _count : _yc) | 0;
      }
      continue;
    }
  }
  const _it$2 = _M0MPB3Map5iter2GsiE(y);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsiE(_it$2);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _count = _x._1;
      in_b = in_b + _count | 0;
      continue;
    }
  }
  const both = (in_a + in_b | 0) > 0 ? ((Math.imul(2, shared) | 0) + 0) / ((in_a + in_b | 0) + 0) : 1;
  const _tmp = shared;
  const _p = in_a;
  const _p$2 = in_b;
  return { _0: both, _1: _tmp, _2: _p < _p$2 ? _p : _p$2 };
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23diff__key__indices__mbt(old_keys, new_keys) {
  const a = new _M0TPB5ArrayGsE([], 0);
  const _bind = old_keys.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const s = old_keys[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(a, s);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const b = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = new_keys.length;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$2) {
      const s = new_keys[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(b, s);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards14RawDiffKeyHunkE([], 0);
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards22diff__indices__strings(a, b);
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$4) {
      const h = _bind$5[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, new _M0TP37xmatrix13protocol__mbt17page__diff__cards14RawDiffKeyHunk(h.start1, h.len1, h.start2, h.len2));
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards14RawDiffKeyHunkE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards31shared__words__stats__json__mbt(was_json, is_json) {
  let was;
  let _try_err;
  _L: {
    _L$2: {
      const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(was_json, 0, was_json.length), 128, false, false);
      if (_bind.$tag === 1) {
        const _ok = _bind;
        was = _ok._0;
      } else {
        const _err = _bind;
        _try_err = _err._0;
        break _L$2;
      }
      break _L;
    }
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards31shared__words__stats__json__mbtN6recordS5952;
  }
  let is_node;
  let _try_err$2;
  _L$2: {
    _L$3: {
      const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(is_json, 0, is_json.length), 128, false, false);
      if (_bind.$tag === 1) {
        const _ok = _bind;
        is_node = _ok._0;
      } else {
        const _err = _bind;
        _try_err$2 = _err._0;
        break _L$3;
      }
      break _L$2;
    }
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards31shared__words__stats__json__mbtN6recordS5953;
  }
  const wt = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(was);
  const it = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(is_node);
  if (wt === it && wt === "table_row") {
    const wc = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(was);
    const ic = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(is_node);
    if (wc.len > 0 && ic.len > 0) {
      if (0 >= wc.len) {
        $panic();
      }
      const name = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__content(wc.buf[0]));
      let _tmp;
      if (name.length > 0) {
        if (0 >= ic.len) {
          $panic();
        }
        _tmp = name === _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__content(ic.buf[0]));
      } else {
        _tmp = false;
      }
      if (_tmp) {
        return _M0FP37xmatrix13protocol__mbt17page__diff__cards31shared__words__stats__json__mbtN6recordS5954;
      }
    }
  }
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards29shared__bag__counts__internal(_M0FP37xmatrix13protocol__mbt17page__diff__cards18bag__of__text__map(_M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__between(was)), _M0FP37xmatrix13protocol__mbt17page__diff__cards18bag__of__text__map(_M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__between(is_node)));
  const _both = _bind._0;
  const _shared = _bind._1;
  const _min_len = _bind._2;
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards19RawSharedWordsStats(false, _shared, _min_len, _both, wt === it && _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__worded__type(wt));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards24align__from__scores__mbt(removed_len, added_len, scores) {
  if (removed_len <= 0 || added_len <= 0) {
    const _bind = [];
    return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards12RawAlignPairE(_bind, 0, 0));
  }
  const width = added_len + 1 | 0;
  const best = _M0MPC15array5Array4makeGdE(Math.imul(removed_len + 1 | 0, width) | 0, 0);
  let i = removed_len - 1 | 0;
  while (true) {
    if (i >= 0) {
      let j = added_len - 1 | 0;
      while (true) {
        if (j >= 0) {
          const _tmp = (Math.imul(i, added_len) | 0) + j | 0;
          const score = _tmp >>> 0 < scores.length ? scores[_tmp] : $oob();
          const _bind = (Math.imul(i + 1 | 0, width) | 0) + j | 0;
          if (_bind < 0 || _bind >= best.len) {
            $panic();
          }
          const down = best.buf[_bind];
          const _bind$2 = ((Math.imul(i, width) | 0) + j | 0) + 1 | 0;
          if (_bind$2 < 0 || _bind$2 >= best.len) {
            $panic();
          }
          const right = best.buf[_bind$2];
          let diag;
          if (score > 0) {
            const _bind$3 = ((Math.imul(i + 1 | 0, width) | 0) + j | 0) + 1 | 0;
            if (_bind$3 < 0 || _bind$3 >= best.len) {
              $panic();
            }
            diag = score + best.buf[_bind$3];
          } else {
            diag = 0;
          }
          let m = down >= right ? down : right;
          if (diag > m) {
            m = diag;
          }
          const _bind$3 = (Math.imul(i, width) | 0) + j | 0;
          const _bind$4 = m;
          if (_bind$3 < 0 || _bind$3 >= best.len) {
            $panic();
          }
          best.buf[_bind$3] = _bind$4;
          j = j - 1 | 0;
          continue;
        } else {
          break;
        }
      }
      i = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const pairs = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards12RawAlignPairE([], 0);
  let pi = 0;
  let pj = 0;
  while (true) {
    if (pi < removed_len && pj < added_len) {
      const _tmp = (Math.imul(pi, added_len) | 0) + pj | 0;
      const score = _tmp >>> 0 < scores.length ? scores[_tmp] : $oob();
      let _tmp$2;
      if (score > 0) {
        const _bind = (Math.imul(pi, width) | 0) + pj | 0;
        if (_bind < 0 || _bind >= best.len) {
          $panic();
        }
        const _tmp$3 = best.buf[_bind];
        const _bind$2 = ((Math.imul(pi + 1 | 0, width) | 0) + pj | 0) + 1 | 0;
        if (_bind$2 < 0 || _bind$2 >= best.len) {
          $panic();
        }
        _tmp$2 = _tmp$3 === score + best.buf[_bind$2];
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(pairs, new _M0TP37xmatrix13protocol__mbt17page__diff__cards12RawAlignPair(pi, pj));
        pi = pi + 1 | 0;
        pj = pj + 1 | 0;
      } else {
        const _bind = (Math.imul(pi, width) | 0) + pj | 0;
        if (_bind < 0 || _bind >= best.len) {
          $panic();
        }
        const _tmp$3 = best.buf[_bind];
        const _bind$2 = (Math.imul(pi + 1 | 0, width) | 0) + pj | 0;
        if (_bind$2 < 0 || _bind$2 >= best.len) {
          $panic();
        }
        if (_tmp$3 === best.buf[_bind$2]) {
          pi = pi + 1 | 0;
        } else {
          pj = pj + 1 | 0;
        }
      }
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards12RawAlignPairE(pairs.buf, 0, pairs.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__words__of(node) {
  const words = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0);
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(node);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const child = _bind$3[_];
      _L: {
        const cloned = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(child);
        const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(child);
        const _p$2 = "text";
        if (!(_p === _p$2)) {
          const cj = new _M0DTPC14json4Json6Object(cloned);
          const tc = _M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__content(child);
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(words, new _M0TP37xmatrix13protocol__mbt17page__diff__cards8DiffWord(`\u0001${_M0MPC14json4Json17stringify_2einner(cj, false, 0, undefined)}`, cj, tc.length > 0 ? tc : "￼"));
          break _L;
        }
        const _p$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__marks(child);
        const marks_str = _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(_p$3), false, 0, undefined);
        const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21tokenize__diff__words(_M0FP37xmatrix13protocol__mbt17page__diff__cards7j__text(child));
        const _bind$5 = _bind$4.len;
        const _bind$6 = _bind$4.buf;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$5) {
            const tok = _bind$6[_$2];
            const _bind$7 = [];
            const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
            const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(cloned);
            while (true) {
              const _bind$8 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
              if (_bind$8 === undefined) {
                break;
              } else {
                const _Some = _bind$8;
                const _x = _Some;
                const _k = _x._0;
                const _v = _x._1;
                _M0MPB3Map3setGsRPC14json4JsonE(item, _k, _v);
                continue;
              }
            }
            _M0MPB3Map3setGsRPC14json4JsonE(item, "text", new _M0DTPC14json4Json6String(tok));
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(words, new _M0TP37xmatrix13protocol__mbt17page__diff__cards8DiffWord(`${marks_str}\u0002${tok}`, new _M0DTPC14json4Json6Object(item), tok));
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
  return words;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards12inked__words(words) {
  let sum = 0;
  const _bind = words.len;
  const _bind$2 = words.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const w = _bind$2[_];
      sum = sum + _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(w.text).length | 0;
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sum;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards18marked__word__json(w, mark) {
  const out = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(w.json);
  const new_marks = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(m, "type", new _M0DTPC14json4Json6String(mark));
  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(new_marks, new _M0DTPC14json4Json6Object(m));
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__marks(w.json);
  const _bind$3 = _bind$2.len;
  const _bind$4 = _bind$2.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const existing = _bind$4[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(new_marks, existing);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "marks", new _M0DTPC14json4Json5Array(new_marks));
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards18slice__diff__words(arr, start, end) {
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0);
  const _p = arr.len;
  const _p$2 = start < _p ? start : _p;
  const s = 0 > _p$2 ? 0 : _p$2;
  const _p$3 = arr.len;
  const _p$4 = end < _p$3 ? end : _p$3;
  const e = s > _p$4 ? s : _p$4;
  let _tmp = s;
  while (true) {
    const i = _tmp;
    if (i < e) {
      if (i < 0 || i >= arr.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, arr.buf[i]);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23build__raw__word__spans(a, b) {
  const old_keys = new _M0TPB5ArrayGsE([], 0);
  const _bind = a.len;
  const _bind$2 = a.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const w = _bind$2[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(old_keys, w.key);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const new_keys = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = b.len;
  const _bind$4 = b.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const w = _bind$4[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(new_keys, w.key);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt17page__diff__cards22edit__window__internal(old_keys, new_keys);
  const _prefix = _bind$5._0;
  const _suffix = _bind$5._1;
  const old_mid = _M0FP37xmatrix13protocol__mbt17page__diff__cards14slice__strings(old_keys, _prefix, old_keys.len - _suffix | 0);
  const new_mid = _M0FP37xmatrix13protocol__mbt17page__diff__cards14slice__strings(new_keys, _prefix, new_keys.len - _suffix | 0);
  const spans = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards12WordDiffSpanE([], 0);
  let at = 0;
  const _bind$6 = _M0FP37xmatrix13protocol__mbt17page__diff__cards22diff__indices__strings(old_mid, new_mid);
  const _bind$7 = _bind$6.len;
  const _bind$8 = _bind$6.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$7) {
      const hunk = _bind$8[_];
      const taken_start = _prefix + hunk.start1 | 0;
      const put_start = _prefix + hunk.start2 | 0;
      if (put_start > at) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(spans, new _M0TP37xmatrix13protocol__mbt17page__diff__cards12WordDiffSpan(true, _M0FP37xmatrix13protocol__mbt17page__diff__cards18slice__diff__words(b, at, put_start), new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0), new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0)));
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(spans, new _M0TP37xmatrix13protocol__mbt17page__diff__cards12WordDiffSpan(false, new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0), _M0FP37xmatrix13protocol__mbt17page__diff__cards18slice__diff__words(a, taken_start, taken_start + hunk.len1 | 0), _M0FP37xmatrix13protocol__mbt17page__diff__cards18slice__diff__words(b, put_start, put_start + hunk.len2 | 0)));
      at = put_start + hunk.len2 | 0;
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (at < b.len) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(spans, new _M0TP37xmatrix13protocol__mbt17page__diff__cards12WordDiffSpan(true, _M0FP37xmatrix13protocol__mbt17page__diff__cards18slice__diff__words(b, at, b.len), new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0), new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0)));
  }
  return { _0: old_mid.len, _1: new_mid.len, _2: spans };
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN10push__nodeS6085(out, node) {
  if (out.len > 0) {
    const _bind = out.len - 1 | 0;
    if (_bind < 0 || _bind >= out.len) {
      $panic();
    }
    const last = out.buf[_bind];
    let _tmp;
    if (_M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(last) === "text") {
      let _tmp$2;
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(node) === "text") {
        let _tmp$3;
        if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards18j__diff__separator(last)) {
          let _tmp$4;
          if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards18j__diff__separator(node)) {
            const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__marks(last);
            const _tmp$5 = _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(_p), false, 0, undefined);
            const _p$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__marks(node);
            _tmp$4 = _tmp$5 === _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(_p$2), false, 0, undefined);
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
      const merged = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(last);
      const _p = `${_M0FP37xmatrix13protocol__mbt17page__diff__cards7j__text(last)}${_M0FP37xmatrix13protocol__mbt17page__diff__cards7j__text(node)}`;
      _M0MPB3Map3setGsRPC14json4JsonE(merged, "text", new _M0DTPC14json4Json6String(_p));
      const _bind$2 = out.len - 1 | 0;
      const _bind$3 = new _M0DTPC14json4Json6Object(merged);
      if (_bind$2 < 0 || _bind$2 >= out.len) {
        $panic();
      }
      out.buf[_bind$2] = _bind$3;
      return undefined;
    }
  }
  const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(node);
  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, new _M0DTPC14json4Json6Object(_p));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN15is__blank__wordS6086(w) {
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(w.json) === "text" && _M0FP37xmatrix13protocol__mbt17page__diff__cards9is__blank(w.text);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN12reads__wordsS6087(ws) {
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _bind = ws.len;
  const _bind$2 = ws.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const w = _bind$2[_];
      const _p = w.text;
      sb.val = `${sb.val}${_p}`;
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(sb.val);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spans(a, b, spans, bridge_map) {
  const joined = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards12WordDiffSpanE([], 0);
  let idx = 0;
  while (true) {
    if (idx < spans.len) {
      const _bind = idx;
      if (_bind < 0 || _bind >= spans.len) {
        $panic();
      }
      const span = spans.buf[_bind];
      const _bind$2 = _M0MPB3Map3getGibE(bridge_map, idx);
      let should_bridge;
      if (_bind$2 === -1) {
        should_bridge = false;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x === true) {
          should_bridge = true;
        } else {
          should_bridge = false;
        }
      }
      let _tmp;
      if (span.is_kept) {
        let _tmp$2;
        if (should_bridge) {
          let _tmp$3;
          if (joined.len > 0) {
            let _tmp$4;
            const _bind$3 = joined.len - 1 | 0;
            if (_bind$3 < 0 || _bind$3 >= joined.len) {
              $panic();
            }
            if (!joined.buf[_bind$3].is_kept) {
              let _tmp$5;
              if ((idx + 1 | 0) < spans.len) {
                const _bind$4 = idx + 1 | 0;
                if (_bind$4 < 0 || _bind$4 >= spans.len) {
                  $panic();
                }
                _tmp$5 = !spans.buf[_bind$4].is_kept;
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
        const _bind$3 = joined.len - 1 | 0;
        if (_bind$3 < 0 || _bind$3 >= joined.len) {
          $panic();
        }
        const before = joined.buf[_bind$3];
        const _bind$4 = idx + 1 | 0;
        if (_bind$4 < 0 || _bind$4 >= spans.len) {
          $panic();
        }
        const after = spans.buf[_bind$4];
        const _bind$5 = span.kept;
        const _bind$6 = _bind$5.len;
        const _bind$7 = _bind$5.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$6) {
            const w = _bind$7[_];
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(before.taken, w);
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(before.put, w);
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$8 = after.taken;
        const _bind$9 = _bind$8.len;
        const _bind$10 = _bind$8.buf;
        let _tmp$3 = 0;
        while (true) {
          const _ = _tmp$3;
          if (_ < _bind$9) {
            const w = _bind$10[_];
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(before.taken, w);
            _tmp$3 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$11 = after.put;
        const _bind$12 = _bind$11.len;
        const _bind$13 = _bind$11.buf;
        let _tmp$4 = 0;
        while (true) {
          const _ = _tmp$4;
          if (_ < _bind$12) {
            const w = _bind$13[_];
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(before.put, w);
            _tmp$4 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        idx = idx + 2 | 0;
        continue;
      }
      if (span.is_kept) {
        const kc = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0);
        const _bind$3 = span.kept;
        const _bind$4 = _bind$3.len;
        const _bind$5 = _bind$3.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$4) {
            const w = _bind$5[_];
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(kc, w);
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(joined, new _M0TP37xmatrix13protocol__mbt17page__diff__cards12WordDiffSpan(true, kc, new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0), new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0)));
      } else {
        const tc = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0);
        const _bind$3 = span.taken;
        const _bind$4 = _bind$3.len;
        const _bind$5 = _bind$3.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$4) {
            const w = _bind$5[_];
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(tc, w);
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const pc = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0);
        const _bind$6 = span.put;
        const _bind$7 = _bind$6.len;
        const _bind$8 = _bind$6.buf;
        let _tmp$3 = 0;
        while (true) {
          const _ = _tmp$3;
          if (_ < _bind$7) {
            const w = _bind$8[_];
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(pc, w);
            _tmp$3 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(joined, new _M0TP37xmatrix13protocol__mbt17page__diff__cards12WordDiffSpan(false, new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0), tc, pc));
      }
      idx = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let kept = 0;
  const _bind = joined.len;
  const _bind$2 = joined.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const span = _bind$2[_];
      if (span.is_kept) {
        kept = kept + _M0FP37xmatrix13protocol__mbt17page__diff__cards12inked__words(span.kept) | 0;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const ink_a = _M0FP37xmatrix13protocol__mbt17page__diff__cards12inked__words(a);
  const ink_b = _M0FP37xmatrix13protocol__mbt17page__diff__cards12inked__words(b);
  const shorter = ink_a < ink_b ? ink_a : ink_b;
  if (shorter > 0 && (kept + 0) / (shorter + 0) < 0.5) {
    return undefined;
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$3 = joined.len;
  const _bind$4 = joined.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const span = _bind$4[_];
      _L: {
        if (span.is_kept) {
          const _bind$5 = span.kept;
          const _bind$6 = _bind$5.len;
          const _bind$7 = _bind$5.buf;
          let _tmp$3 = 0;
          while (true) {
            const _$2 = _tmp$3;
            if (_$2 < _bind$6) {
              const w = _bind$7[_$2];
              _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN10push__nodeS6085(out, w.json);
              _tmp$3 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          break _L;
        }
        const taken = span.taken;
        const put = span.put;
        let from = 0;
        let to = put.len;
        while (true) {
          let _tmp$3;
          if (from < to) {
            const _bind$5 = from;
            if (_bind$5 < 0 || _bind$5 >= put.len) {
              $panic();
            }
            _tmp$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN15is__blank__wordS6086(put.buf[_bind$5]);
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            from = from + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        while (true) {
          let _tmp$3;
          if (to > from) {
            const _bind$5 = to - 1 | 0;
            if (_bind$5 < 0 || _bind$5 >= put.len) {
              $panic();
            }
            _tmp$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN15is__blank__wordS6086(put.buf[_bind$5]);
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            to = to - 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$3 = 0;
        while (true) {
          const k = _tmp$3;
          if (k < from) {
            if (k < 0 || k >= put.len) {
              $panic();
            }
            _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN10push__nodeS6085(out, put.buf[k].json);
            _tmp$3 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let start = 0;
        let end = taken.len;
        if (to > from) {
          while (true) {
            let _tmp$4;
            if (start < end) {
              const _bind$5 = start;
              if (_bind$5 < 0 || _bind$5 >= taken.len) {
                $panic();
              }
              _tmp$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN15is__blank__wordS6086(taken.buf[_bind$5]);
            } else {
              _tmp$4 = false;
            }
            if (_tmp$4) {
              start = start + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          while (true) {
            let _tmp$4;
            if (end > start) {
              const _bind$5 = end - 1 | 0;
              if (_bind$5 < 0 || _bind$5 >= taken.len) {
                $panic();
              }
              _tmp$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN15is__blank__wordS6086(taken.buf[_bind$5]);
            } else {
              _tmp$4 = false;
            }
            if (_tmp$4) {
              end = end - 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        let _tmp$4;
        const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN12reads__wordsS6087(taken);
        const _p$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN12reads__wordsS6087(put);
        if (!(_p === _p$2)) {
          _tmp$4 = end > start;
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          let _tmp$5 = start;
          while (true) {
            const k = _tmp$5;
            if (k < end) {
              if (k < 0 || k >= taken.len) {
                $panic();
              }
              _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN10push__nodeS6085(out, _M0FP37xmatrix13protocol__mbt17page__diff__cards18marked__word__json(taken.buf[k], "deleted"));
              _tmp$5 = k + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (to > from) {
            const _bind$5 = [];
            const sep = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
            const _p$3 = "text";
            _M0MPB3Map3setGsRPC14json4JsonE(sep, "type", new _M0DTPC14json4Json6String(_p$3));
            const _p$4 = " ";
            _M0MPB3Map3setGsRPC14json4JsonE(sep, "text", new _M0DTPC14json4Json6String(_p$4));
            _M0MPB3Map3setGsRPC14json4JsonE(sep, "diffSeparator", _M0DTPC14json4Json4True__);
            _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN10push__nodeS6085(out, new _M0DTPC14json4Json6Object(sep));
          }
        }
        let _tmp$5 = from;
        while (true) {
          const k = _tmp$5;
          if (k < to) {
            if (k < 0 || k >= put.len) {
              $panic();
            }
            _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN10push__nodeS6085(out, _M0FP37xmatrix13protocol__mbt17page__diff__cards18marked__word__json(put.buf[k], "inserted"));
            _tmp$5 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let _tmp$6 = to;
        while (true) {
          const k = _tmp$6;
          if (k < put.len) {
            if (k < 0 || k >= put.len) {
              $panic();
            }
            _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spansN10push__nodeS6085(out, put.buf[k].json);
            _tmp$6 = k + 1 | 0;
            continue;
          } else {
            break;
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
  const all = ink_a + ink_b | 0;
  let alike;
  if (all > 0) {
    const r = ((Math.imul(2, kept) | 0) + 0) / (all + 0);
    alike = r > 2.22044604925031308e-16 ? r : 2.22044604925031308e-16;
  } else {
    alike = 1;
  }
  return { _0: out, _1: alike };
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards31prepare__word__merge__json__mbt(was_json, is_json) {
  const _bind = [];
  const empty_b = _M0MPC15array10FixedArray11from__arrayGbE(new _M0TPB9ArrayViewGbE(_bind, 0, 0));
  const _bind$2 = [];
  const empty_i = _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(_bind$2, 0, 0));
  let was;
  let _try_err;
  _L: {
    _L$2: {
      const _bind$3 = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(was_json, 0, was_json.length), 128, false, false);
      if (_bind$3.$tag === 1) {
        const _ok = _bind$3;
        was = _ok._0;
      } else {
        const _err = _bind$3;
        _try_err = _err._0;
        break _L$2;
      }
      break _L;
    }
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards20RawPreparedWordMerge(0, 0, empty_b, empty_i, empty_i, empty_i);
  }
  let is_node;
  let _try_err$2;
  _L$2: {
    _L$3: {
      const _bind$3 = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(is_json, 0, is_json.length), 128, false, false);
      if (_bind$3.$tag === 1) {
        const _ok = _bind$3;
        is_node = _ok._0;
      } else {
        const _err = _bind$3;
        _try_err$2 = _err._0;
        break _L$3;
      }
      break _L$2;
    }
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards20RawPreparedWordMerge(0, 0, empty_b, empty_i, empty_i, empty_i);
  }
  const a = _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__words__of(was);
  const b = _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__words__of(is_node);
  const old_keys = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = a.len;
  const _bind$4 = a.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const w = _bind$4[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(old_keys, w.key);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const new_keys = new _M0TPB5ArrayGsE([], 0);
  const _bind$5 = b.len;
  const _bind$6 = b.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$5) {
      const w = _bind$6[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(new_keys, w.key);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$7 = _M0FP37xmatrix13protocol__mbt17page__diff__cards22edit__window__internal(old_keys, new_keys);
  const _prefix = _bind$7._0;
  const _suffix = _bind$7._1;
  const old_middle_len = (old_keys.len - _prefix | 0) - _suffix | 0;
  const new_middle_len = (new_keys.len - _prefix | 0) - _suffix | 0;
  if ((old_middle_len + new_middle_len | 0) > 6000) {
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards20RawPreparedWordMerge(old_middle_len, new_middle_len, empty_b, empty_i, empty_i, empty_i);
  }
  const _bind$8 = _M0FP37xmatrix13protocol__mbt17page__diff__cards23build__raw__word__spans(a, b);
  const _spans = _bind$8._2;
  const is_kept_arr = new _M0TPB5ArrayGbE([], 0);
  const kept_ink_arr = new _M0TPB5ArrayGiE([], 0);
  const taken_ink_arr = new _M0TPB5ArrayGiE([], 0);
  const put_ink_arr = new _M0TPB5ArrayGiE([], 0);
  const _bind$9 = _spans.len;
  const _bind$10 = _spans.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$9) {
      const s = _bind$10[_];
      _M0MPC15array5Array4pushGbE(is_kept_arr, s.is_kept);
      if (s.is_kept) {
        _M0MPC15array5Array4pushGiE(kept_ink_arr, _M0FP37xmatrix13protocol__mbt17page__diff__cards12inked__words(s.kept));
        _M0MPC15array5Array4pushGiE(taken_ink_arr, 0);
        _M0MPC15array5Array4pushGiE(put_ink_arr, 0);
      } else {
        _M0MPC15array5Array4pushGiE(kept_ink_arr, 0);
        _M0MPC15array5Array4pushGiE(taken_ink_arr, _M0FP37xmatrix13protocol__mbt17page__diff__cards12inked__words(s.taken));
        _M0MPC15array5Array4pushGiE(put_ink_arr, _M0FP37xmatrix13protocol__mbt17page__diff__cards12inked__words(s.put));
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards20RawPreparedWordMerge(old_middle_len, new_middle_len, _M0MPC15array10FixedArray11from__arrayGbE(new _M0TPB9ArrayViewGbE(is_kept_arr.buf, 0, is_kept_arr.len)), _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(kept_ink_arr.buf, 0, kept_ink_arr.len)), _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(taken_ink_arr.buf, 0, taken_ink_arr.len)), _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(put_ink_arr.buf, 0, put_ink_arr.len)));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards32finalize__word__merge__json__mbt(was_json, is_json, bridge_span_indices, bridge_decisions) {
  let was;
  let _try_err;
  _L: {
    _L$2: {
      const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(was_json, 0, was_json.length), 128, false, false);
      if (_bind.$tag === 1) {
        const _ok = _bind;
        was = _ok._0;
      } else {
        const _err = _bind;
        _try_err = _err._0;
        break _L$2;
      }
      break _L;
    }
    return undefined;
  }
  let is_node;
  let _try_err$2;
  _L$2: {
    _L$3: {
      const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(is_json, 0, is_json.length), 128, false, false);
      if (_bind.$tag === 1) {
        const _ok = _bind;
        is_node = _ok._0;
      } else {
        const _err = _bind;
        _try_err$2 = _err._0;
        break _L$3;
      }
      break _L$2;
    }
    return undefined;
  }
  const a = _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__words__of(was);
  const b = _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__words__of(is_node);
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards23build__raw__word__spans(a, b);
  const _spans = _bind._2;
  const _bind$2 = [];
  const bridge_map = _M0MPB3Map3MapGibE(new _M0TPB9ArrayViewGUibEE(_bind$2, 0, 0), undefined);
  const _p = bridge_span_indices.length;
  const _p$2 = bridge_decisions.length;
  const n = _p < _p$2 ? _p : _p$2;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if (i >>> 0 < bridge_decisions.length ? bridge_decisions[i] : $oob()) {
        _M0MPB3Map3setGibE(bridge_map, i >>> 0 < bridge_span_indices.length ? bridge_span_indices[i] : $oob(), true);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spans(a, b, _spans, bridge_map);
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    const _content = _x._0;
    const _alike = _x._1;
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards21RawFinalizedWordMerge(_M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(_content), false, 0, undefined), _alike);
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25j__merge__words__internal(was, is_node) {
  const a = _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__words__of(was);
  const b = _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__words__of(is_node);
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards23build__raw__word__spans(a, b);
  const _old_mid_len = _bind._0;
  const _new_mid_len = _bind._1;
  const _spans = _bind._2;
  if ((_old_mid_len + _new_mid_len | 0) > 6000) {
    return undefined;
  }
  const joined = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards12WordDiffSpanE([], 0);
  let idx = 0;
  while (true) {
    if (idx < _spans.len) {
      const _bind$2 = idx;
      if (_bind$2 < 0 || _bind$2 >= _spans.len) {
        $panic();
      }
      const span = _spans.buf[_bind$2];
      let _tmp;
      if (span.is_kept) {
        let _tmp$2;
        if (joined.len > 0) {
          let _tmp$3;
          const _bind$3 = joined.len - 1 | 0;
          if (_bind$3 < 0 || _bind$3 >= joined.len) {
            $panic();
          }
          if (!joined.buf[_bind$3].is_kept) {
            let _tmp$4;
            if ((idx + 1 | 0) < _spans.len) {
              const _bind$4 = idx + 1 | 0;
              if (_bind$4 < 0 || _bind$4 >= _spans.len) {
                $panic();
              }
              _tmp$4 = !_spans.buf[_bind$4].is_kept;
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
        const _bind$3 = joined.len - 1 | 0;
        if (_bind$3 < 0 || _bind$3 >= joined.len) {
          $panic();
        }
        const before = joined.buf[_bind$3];
        const _bind$4 = idx + 1 | 0;
        if (_bind$4 < 0 || _bind$4 >= _spans.len) {
          $panic();
        }
        const after = _spans.buf[_bind$4];
        const size = _M0FP37xmatrix13protocol__mbt17page__diff__cards12inked__words(span.kept);
        const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards12inked__words(before.taken);
        const _p$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards12inked__words(before.put);
        const b_ink = _p > _p$2 ? _p : _p$2;
        const _p$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards12inked__words(after.taken);
        const _p$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards12inked__words(after.put);
        const a_ink = _p$3 > _p$4 ? _p$3 : _p$4;
        if (size <= 3 && (size < b_ink && size < a_ink)) {
          const _bind$5 = span.kept;
          const _bind$6 = _bind$5.len;
          const _bind$7 = _bind$5.buf;
          let _tmp$2 = 0;
          while (true) {
            const _ = _tmp$2;
            if (_ < _bind$6) {
              const w = _bind$7[_];
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(before.taken, w);
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(before.put, w);
              _tmp$2 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const _bind$8 = after.taken;
          const _bind$9 = _bind$8.len;
          const _bind$10 = _bind$8.buf;
          let _tmp$3 = 0;
          while (true) {
            const _ = _tmp$3;
            if (_ < _bind$9) {
              const w = _bind$10[_];
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(before.taken, w);
              _tmp$3 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const _bind$11 = after.put;
          const _bind$12 = _bind$11.len;
          const _bind$13 = _bind$11.buf;
          let _tmp$4 = 0;
          while (true) {
            const _ = _tmp$4;
            if (_ < _bind$12) {
              const w = _bind$13[_];
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(before.put, w);
              _tmp$4 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          idx = idx + 2 | 0;
          continue;
        }
      }
      if (span.is_kept) {
        const kc = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0);
        const _bind$3 = span.kept;
        const _bind$4 = _bind$3.len;
        const _bind$5 = _bind$3.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$4) {
            const w = _bind$5[_];
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(kc, w);
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(joined, new _M0TP37xmatrix13protocol__mbt17page__diff__cards12WordDiffSpan(true, kc, new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0), new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0)));
      } else {
        const tc = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0);
        const _bind$3 = span.taken;
        const _bind$4 = _bind$3.len;
        const _bind$5 = _bind$3.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$4) {
            const w = _bind$5[_];
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(tc, w);
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const pc = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0);
        const _bind$6 = span.put;
        const _bind$7 = _bind$6.len;
        const _bind$8 = _bind$6.buf;
        let _tmp$3 = 0;
        while (true) {
          const _ = _tmp$3;
          if (_ < _bind$7) {
            const w = _bind$8[_];
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(pc, w);
            _tmp$3 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(joined, new _M0TP37xmatrix13protocol__mbt17page__diff__cards12WordDiffSpan(false, new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE([], 0), tc, pc));
      }
      idx = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const empty_map = _M0MPB3Map3MapGibE(new _M0TPB9ArrayViewGUibEE(_bind$2, 0, 0), undefined);
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards21finalize__word__spans(a, b, joined, empty_map);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__all__marked(node, mark) {
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(node);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const ch = _bind$3[_];
      const c = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(ch);
      const ms = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _bind$4 = [];
      const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(m, "type", new _M0DTPC14json4Json6String(mark));
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(ms, new _M0DTPC14json4Json6Object(m));
      const _bind$5 = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__marks(ch);
      const _bind$6 = _bind$5.len;
      const _bind$7 = _bind$5.buf;
      let _tmp$2 = 0;
      while (true) {
        const _$2 = _tmp$2;
        if (_$2 < _bind$6) {
          const existing = _bind$7[_$2];
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(ms, existing);
          _tmp$2 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPB3Map3setGsRPC14json4JsonE(c, "marks", new _M0DTPC14json4Json5Array(ms));
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, new _M0DTPC14json4Json6Object(c));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__related(was, is_node) {
  const wt = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(was);
  const it = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(is_node);
  if (wt === it && wt === "table_row") {
    const wc = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(was);
    const ic = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(is_node);
    if (wc.len > 0 && ic.len > 0) {
      if (0 >= wc.len) {
        $panic();
      }
      const name = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__content(wc.buf[0]));
      let _tmp;
      if (name.length > 0) {
        if (0 >= ic.len) {
          $panic();
        }
        _tmp = name === _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__content(ic.buf[0]));
      } else {
        _tmp = false;
      }
      if (_tmp) {
        return 1;
      }
    }
  }
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards29shared__bag__counts__internal(_M0FP37xmatrix13protocol__mbt17page__diff__cards18bag__of__text__map(_M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__between(was)), _M0FP37xmatrix13protocol__mbt17page__diff__cards18bag__of__text__map(_M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__between(is_node)));
  const _both = _bind._0;
  const _shared = _bind._1;
  const _min_len = _bind._2;
  if (!(_min_len === 0 || (Math.imul(_shared, 2) | 0) >= _min_len)) {
    return 0;
  }
  if (wt === it && _M0FP37xmatrix13protocol__mbt17page__diff__cards16is__worded__type(wt)) {
    const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards25j__merge__words__internal(was, is_node);
    let _tmp;
    if (_bind$2 === undefined) {
      _tmp = 0;
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      _tmp = _x._1;
    }
    return _tmp;
  }
  return _both > 2.22044604925031308e-16 ? _both : 2.22044604925031308e-16;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__merge__pair(was, is_node) {
  const wt = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(was);
  const it = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(is_node);
  if (!(wt === it) && !((wt === "table_cell" || wt === "table_header") && (it === "table_cell" || it === "table_header"))) {
    return new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards14j__whole__node(was, "removed"), _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__whole__node(is_node, "added")], 2);
  }
  const out_obj = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(is_node);
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__worded__type(it)) {
    if (wt === it) {
      const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards25j__merge__words__internal(was, is_node);
      if (_bind === undefined) {
      } else {
        const _Some = _bind;
        const _x = _Some;
        const _content = _x._0;
        const _bind$2 = [];
        const na = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
        const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(out_obj, "attrs");
        if (_bind$3 === undefined) {
        } else {
          const _Some$2 = _bind$3;
          const _x$2 = _Some$2;
          if (_x$2.$tag === 6) {
            const _Object = _x$2;
            const _a = _Object._0;
            const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_a);
            while (true) {
              const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
              if (_bind$4 === undefined) {
                break;
              } else {
                const _Some$3 = _bind$4;
                const _x$3 = _Some$3;
                const _k = _x$3._0;
                const _v = _x$3._1;
                _M0MPB3Map3setGsRPC14json4JsonE(na, _k, _v);
                continue;
              }
            }
          }
        }
        const _p = "edited";
        _M0MPB3Map3setGsRPC14json4JsonE(na, "change", new _M0DTPC14json4Json6String(_p));
        _M0MPB3Map3setGsRPC14json4JsonE(out_obj, "attrs", new _M0DTPC14json4Json6Object(na));
        _M0MPB3Map3setGsRPC14json4JsonE(out_obj, "content", new _M0DTPC14json4Json5Array(_content));
        return new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(out_obj)], 1);
      }
    }
    if (it === "table_cell" || it === "table_header") {
      const _bind = [];
      const na = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
      const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(out_obj, "attrs");
      if (_bind$2 === undefined) {
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          const _a = _Object._0;
          const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_a);
          while (true) {
            const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
            if (_bind$3 === undefined) {
              break;
            } else {
              const _Some$2 = _bind$3;
              const _x$2 = _Some$2;
              const _k = _x$2._0;
              const _v = _x$2._1;
              _M0MPB3Map3setGsRPC14json4JsonE(na, _k, _v);
              continue;
            }
          }
        }
      }
      const _p = "replaced";
      _M0MPB3Map3setGsRPC14json4JsonE(na, "change", new _M0DTPC14json4Json6String(_p));
      _M0MPB3Map3setGsRPC14json4JsonE(out_obj, "attrs", new _M0DTPC14json4Json6Object(na));
      const combined = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__all__marked(was, "deleted");
      const _bind$4 = _bind$3.len;
      const _bind$5 = _bind$3.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$4) {
          const n = _bind$5[_];
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(combined, n);
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind$6 = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__all__marked(is_node, "inserted");
      const _bind$7 = _bind$6.len;
      const _bind$8 = _bind$6.buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$7) {
          const n = _bind$8[_];
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(combined, n);
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPB3Map3setGsRPC14json4JsonE(out_obj, "content", new _M0DTPC14json4Json5Array(combined));
      return new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(out_obj)], 1);
    }
    return new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards14j__whole__node(was, "removed"), _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__whole__node(is_node, "added")], 2);
  }
  if (it === "table_row") {
    const old_cells = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(was);
    const new_cells = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(is_node);
    const cells = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _p = old_cells.len;
    const _p$2 = new_cells.len;
    const lim = _p > _p$2 ? _p : _p$2;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < lim) {
        if (i < old_cells.len && i < new_cells.len) {
          if (i < 0 || i >= old_cells.len) {
            $panic();
          }
          const _tmp$2 = _M0MPC14json4Json17stringify_2einner(old_cells.buf[i], false, 0, undefined);
          if (i < 0 || i >= new_cells.len) {
            $panic();
          }
          if (_tmp$2 === _M0MPC14json4Json17stringify_2einner(new_cells.buf[i], false, 0, undefined)) {
            if (i < 0 || i >= new_cells.len) {
              $panic();
            }
            const _p$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(new_cells.buf[i]);
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(cells, new _M0DTPC14json4Json6Object(_p$3));
          } else {
            if (i < 0 || i >= old_cells.len) {
              $panic();
            }
            const _tmp$3 = old_cells.buf[i];
            if (i < 0 || i >= new_cells.len) {
              $panic();
            }
            const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__merge__pair(_tmp$3, new_cells.buf[i]);
            if (0 >= _bind.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(cells, _bind.buf[0]);
          }
        } else {
          if (i < new_cells.len) {
            if (i < 0 || i >= new_cells.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(cells, _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__whole__node(new_cells.buf[i], "added"));
          } else {
            if (i < 0 || i >= old_cells.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(cells, _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__whole__node(old_cells.buf[i], "removed"));
          }
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out_obj, "content", new _M0DTPC14json4Json5Array(cells));
    return new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(out_obj)], 1);
  }
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards19is__textblock__type(it) || _M0FP37xmatrix13protocol__mbt17page__diff__cards14is__leaf__type(it)) {
    return new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards14j__whole__node(was, "removed"), _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__whole__node(is_node, "added")], 2);
  }
  const merged_content = _M0FP37xmatrix13protocol__mbt17page__diff__cards18j__merge__children(_M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(was), _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(is_node));
  let checked_changed;
  if (it === "list_item") {
    const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__attrs(was);
    const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__attrs(is_node);
    let _tmp;
    if (_bind === undefined) {
      if (_bind$2 === undefined) {
        _tmp = false;
      } else {
        const _Some = _bind$2;
        const _ia = _Some;
        _tmp = _M0MPB3Map8containsGsRPC14json4JsonE(_ia, "checked");
      }
    } else {
      const _Some = _bind;
      const _wa = _Some;
      if (_bind$2 === undefined) {
        _tmp = _M0MPB3Map8containsGsRPC14json4JsonE(_wa, "checked");
      } else {
        const _Some$2 = _bind$2;
        const _ia = _Some$2;
        _tmp = _M0IP016_24default__implPB2Eq10not__equalGORPC14json4JsonE(_M0MPB3Map3getGsRPC14json4JsonE(_wa, "checked"), _M0MPB3Map3getGsRPC14json4JsonE(_ia, "checked"));
      }
    }
    checked_changed = _tmp;
  } else {
    checked_changed = false;
  }
  if (checked_changed) {
    const _bind = [];
    const na = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
    const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(out_obj, "attrs");
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _a = _Object._0;
        const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_a);
        while (true) {
          const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
          if (_bind$3 === undefined) {
            break;
          } else {
            const _Some$2 = _bind$3;
            const _x$2 = _Some$2;
            const _k = _x$2._0;
            const _v = _x$2._1;
            _M0MPB3Map3setGsRPC14json4JsonE(na, _k, _v);
            continue;
          }
        }
      }
    }
    const _p = "edited";
    _M0MPB3Map3setGsRPC14json4JsonE(na, "change", new _M0DTPC14json4Json6String(_p));
    _M0MPB3Map3setGsRPC14json4JsonE(out_obj, "attrs", new _M0DTPC14json4Json6Object(na));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out_obj, "content", new _M0DTPC14json4Json5Array(merged_content));
  return new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(out_obj)], 1);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards18j__merge__children(old, now) {
  const old_keys = new _M0TPB5ArrayGsE([], 0);
  const _bind = old.len;
  const _bind$2 = old.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const n = _bind$2[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(old_keys, _M0MPC14json4Json17stringify_2einner(n, false, 0, undefined));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const new_keys = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = now.len;
  const _bind$4 = now.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const n = _bind$4[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(new_keys, _M0MPC14json4Json17stringify_2einner(n, false, 0, undefined));
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let kept = 0;
  const _bind$5 = _M0FP37xmatrix13protocol__mbt17page__diff__cards22diff__indices__strings(old_keys, new_keys);
  const _bind$6 = _bind$5.len;
  const _bind$7 = _bind$5.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$6) {
      const hunk = _bind$7[_];
      while (true) {
        if (kept < hunk.start2) {
          const _bind$8 = kept;
          if (_bind$8 < 0 || _bind$8 >= now.len) {
            $panic();
          }
          const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(now.buf[_bind$8]);
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, new _M0DTPC14json4Json6Object(_p));
          kept = kept + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      kept = hunk.start2 + hunk.len2 | 0;
      const rem_len = hunk.len1;
      const add_len = hunk.len2;
      let pairs;
      if (rem_len > 0 && (add_len > 0 && (Math.imul(rem_len, add_len) | 0) <= 2500)) {
        const scores = _M0MPC15array5Array4makeGdE(Math.imul(rem_len, add_len) | 0, 0);
        let _tmp$4 = 0;
        while (true) {
          const ri = _tmp$4;
          if (ri < rem_len) {
            let _tmp$5 = 0;
            while (true) {
              const ai = _tmp$5;
              if (ai < add_len) {
                const _bind$8 = (Math.imul(ri, add_len) | 0) + ai | 0;
                const _bind$9 = hunk.start1 + ri | 0;
                if (_bind$9 < 0 || _bind$9 >= old.len) {
                  $panic();
                }
                const _tmp$6 = old.buf[_bind$9];
                const _bind$10 = hunk.start2 + ai | 0;
                if (_bind$10 < 0 || _bind$10 >= now.len) {
                  $panic();
                }
                const _bind$11 = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__related(_tmp$6, now.buf[_bind$10]);
                if (_bind$8 < 0 || _bind$8 >= scores.len) {
                  $panic();
                }
                scores.buf[_bind$8] = _bind$11;
                _tmp$5 = ai + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            _tmp$4 = ri + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        pairs = _M0FP37xmatrix13protocol__mbt17page__diff__cards24align__from__scores__mbt(rem_len, add_len, _M0MPC15array10FixedArray11from__arrayGdE(new _M0TPB9ArrayViewGdE(scores.buf, 0, scores.len)));
      } else {
        const _bind$8 = [];
        pairs = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards12RawAlignPairE(_bind$8, 0, 0));
      }
      let i = 0;
      let j = 0;
      const _bind$8 = pairs.length;
      let _tmp$4 = 0;
      while (true) {
        const _$2 = _tmp$4;
        if (_$2 < _bind$8) {
          const pair = pairs[_$2];
          while (true) {
            if (i < pair.removed_index) {
              const _bind$9 = hunk.start1 + i | 0;
              if (_bind$9 < 0 || _bind$9 >= old.len) {
                $panic();
              }
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__whole__node(old.buf[_bind$9], "removed"));
              i = i + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          while (true) {
            if (j < pair.added_index) {
              const _bind$9 = hunk.start2 + j | 0;
              if (_bind$9 < 0 || _bind$9 >= now.len) {
                $panic();
              }
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__whole__node(now.buf[_bind$9], "added"));
              j = j + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const _bind$9 = hunk.start1 + pair.removed_index | 0;
          if (_bind$9 < 0 || _bind$9 >= old.len) {
            $panic();
          }
          const _tmp$5 = old.buf[_bind$9];
          const _bind$10 = hunk.start2 + pair.added_index | 0;
          if (_bind$10 < 0 || _bind$10 >= now.len) {
            $panic();
          }
          const _bind$11 = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__merge__pair(_tmp$5, now.buf[_bind$10]);
          const _bind$12 = _bind$11.len;
          const _bind$13 = _bind$11.buf;
          let _tmp$6 = 0;
          while (true) {
            const _$3 = _tmp$6;
            if (_$3 < _bind$12) {
              const merged = _bind$13[_$3];
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, merged);
              _tmp$6 = _$3 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          i = pair.removed_index + 1 | 0;
          j = pair.added_index + 1 | 0;
          _tmp$4 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      while (true) {
        if (i < rem_len) {
          const _bind$9 = hunk.start1 + i | 0;
          if (_bind$9 < 0 || _bind$9 >= old.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__whole__node(old.buf[_bind$9], "removed"));
          i = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      while (true) {
        if (j < add_len) {
          const _bind$9 = hunk.start2 + j | 0;
          if (_bind$9 < 0 || _bind$9 >= now.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__whole__node(now.buf[_bind$9], "added"));
          j = j + 1 | 0;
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
  while (true) {
    if (kept < now.len) {
      const _bind$8 = kept;
      if (_bind$8 < 0 || _bind$8 >= now.len) {
        $panic();
      }
      const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(now.buf[_bind$8]);
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, new _M0DTPC14json4Json6Object(_p));
      kept = kept + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards20j__node__has__change(node) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(node);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _s = _Some;
    if (_s.length > 0) {
      return true;
    }
  }
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards18j__has__mark__type(node, "inserted") || _M0FP37xmatrix13protocol__mbt17page__diff__cards18j__has__mark__type(node, "deleted")) {
    return true;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(node);
  const _bind$3 = _bind$2.len;
  const _bind$4 = _bind$2.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const ch = _bind$4[_];
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards20j__node__has__change(ch)) {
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__title__of(node) {
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards18j__diff__separator(node) || _M0FP37xmatrix13protocol__mbt17page__diff__cards18j__has__mark__type(node, "deleted")) {
    return "";
  }
  if (node.$tag === 6) {
    const _Object = node;
    const _m = _Object._0;
    _L: {
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, "text");
      if (_bind === undefined) {
        break _L;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          return _String._0;
        } else {
          break _L;
        }
      }
    }
    const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(node);
    const _bind$2 = _bind.len;
    const _bind$3 = _bind.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const ch = _bind$3[_];
        const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__title__of(ch);
        sb.val = `${sb.val}${_p}`;
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return sb.val;
  } else {
    return "";
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards34extract__diff__sections__json__mbt(content_json) {
  let parsed;
  let _try_err;
  _L: {
    _L$2: {
      const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(content_json, 0, content_json.length), 128, false, false);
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
    const _bind = [];
    return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards21RawPageDocDiffSectionE(_bind, 0, 0));
  }
  let arr;
  if (parsed.$tag === 5) {
    const _Array = parsed;
    arr = _Array._0;
  } else {
    const _bind = [];
    return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards21RawPageDocDiffSectionE(_bind, 0, 0));
  }
  const sections = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards21RawPageDocDiffSectionE([], 0);
  let title = "";
  let told = false;
  let _tmp = 0;
  while (true) {
    const index = _tmp;
    if (index < arr.len) {
      _L$2: {
        if (index < 0 || index >= arr.len) {
          $panic();
        }
        const block = arr.buf[index];
        if (_M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(block) === "heading" && _M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(block), _M0FP37xmatrix13protocol__mbt17page__diff__cards34extract__diff__sections__json__mbtN6constrS6539)) {
          title = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards12j__title__of(block));
          told = false;
        }
        if (told || !_M0FP37xmatrix13protocol__mbt17page__diff__cards20j__node__has__change(block)) {
          break _L$2;
        }
        told = true;
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(sections, new _M0TP37xmatrix13protocol__mbt17page__diff__cards21RawPageDocDiffSection(title, index));
        break _L$2;
      }
      _tmp = index + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards21RawPageDocDiffSectionE(sections.buf, 0, sections.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(nodes) {
  const _bind = [];
  const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = "doc";
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "type", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "content", new _M0DTPC14json4Json5Array(nodes));
  return new _M0DTPC14json4Json6Object(obj);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards13j__wrap__list(list, items, has_order, order) {
  const _bind = [];
  const attrs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__attrs(list);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _a = _Some;
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_a);
    while (true) {
      const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$3 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$3;
        const _x = _Some$2;
        const _k = _x._0;
        const _v = _x._1;
        const _p = "change";
        if (!(_k === _p)) {
          _M0MPB3Map3setGsRPC14json4JsonE(attrs, _k, _v);
        }
        continue;
      }
    }
  }
  const lt = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(list);
  if (lt === "ordered_list" && has_order) {
    const _p = order + 0;
    const _p$2 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(attrs, "order", new _M0DTPC14json4Json6Number(_p, _p$2));
  }
  const _bind$3 = [];
  const list_obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(list_obj, "type", new _M0DTPC14json4Json6String(lt));
  _M0MPB3Map3setGsRPC14json4JsonE(list_obj, "attrs", new _M0DTPC14json4Json6Object(attrs));
  _M0MPB3Map3setGsRPC14json4JsonE(list_obj, "content", new _M0DTPC14json4Json5Array(items));
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(list_obj)], 1));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards31j__should__pair__rewrite__nodes(removed, added) {
  const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(removed);
  const _p$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(added);
  if (!(_p === _p$2)) {
    return false;
  }
  const old_text = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards26j__node__plain__text__walk(removed, true));
  const new_text = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards26j__node__plain__text__walk(added, false));
  if (old_text.length === 0 || new_text.length === 0) {
    return false;
  }
  const old_chars = _M0FP37xmatrix13protocol__mbt17page__diff__cards19count__code__points(old_text);
  const new_chars = _M0FP37xmatrix13protocol__mbt17page__diff__cards19count__code__points(new_text);
  const old_topic = _M0FP37xmatrix13protocol__mbt17page__diff__cards16lead__topic__mbt(old_text);
  const new_topic = _M0FP37xmatrix13protocol__mbt17page__diff__cards16lead__topic__mbt(new_text);
  if (_M0FP37xmatrix13protocol__mbt17page__diff__cards18topics__alike__mbt(old_topic, new_topic)) {
    return true;
  }
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards29shared__bag__counts__internal(_M0FP37xmatrix13protocol__mbt17page__diff__cards18bag__of__text__map(old_text), _M0FP37xmatrix13protocol__mbt17page__diff__cards18bag__of__text__map(new_text));
  const _shared = _bind._1;
  const _min_len = _bind._2;
  if (_min_len >= 6 && (_shared + 0) / (_min_len + 0) >= 0.35) {
    return true;
  }
  return old_chars >= 40 && new_chars >= 40;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards34j__prune__unchanged__nested__lists(node) {
  const children = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(node);
  if (children.len === 0) {
    return node;
  }
  const next_content = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = children.len;
  const _bind$2 = children.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const ch = _bind$2[_];
      _L: {
        const ct = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(ch);
        _L$2: {
          _L$3: {
            if (ct === "bullet_list") {
              break _L$3;
            } else {
              if (ct === "ordered_list") {
                break _L$3;
              }
            }
            break _L$2;
          }
          const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(ch);
          if (_bind$3 === undefined) {
            const changed_items = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
            const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(ch);
            const _bind$5 = _bind$4.len;
            const _bind$6 = _bind$4.buf;
            let _tmp$2 = 0;
            while (true) {
              const _$2 = _tmp$2;
              if (_$2 < _bind$5) {
                const item = _bind$6[_$2];
                if (_M0FP37xmatrix13protocol__mbt17page__diff__cards20j__node__has__change(item)) {
                  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(changed_items, _M0FP37xmatrix13protocol__mbt17page__diff__cards34j__prune__unchanged__nested__lists(item));
                }
                _tmp$2 = _$2 + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (changed_items.len > 0) {
              const obj = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(ch);
              _M0MPB3Map3setGsRPC14json4JsonE(obj, "content", new _M0DTPC14json4Json5Array(changed_items));
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(next_content, new _M0DTPC14json4Json6Object(obj));
            }
            break _L;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(next_content, _M0FP37xmatrix13protocol__mbt17page__diff__cards34j__prune__unchanged__nested__lists(ch));
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(node);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "content", new _M0DTPC14json4Json5Array(next_content));
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards32j__prune__unchanged__table__rows(table) {
  const rows = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(table);
  if (rows.len <= 1) {
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(table);
  }
  const kept = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < rows.len) {
      let _tmp$2;
      if (idx === 0) {
        _tmp$2 = true;
      } else {
        if (idx < 0 || idx >= rows.len) {
          $panic();
        }
        _tmp$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards20j__node__has__change(rows.buf[idx]);
      }
      if (_tmp$2) {
        if (idx < 0 || idx >= rows.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(kept, rows.buf[idx]);
      }
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(table));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "content", new _M0DTPC14json4Json5Array(kept));
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, kind, doc, replaced_doc) {
  const plain_text = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards26j__node__plain__text__walk(doc, kind === "removed"));
  let replaced_plain_text;
  if (replaced_doc === undefined) {
    replaced_plain_text = undefined;
  } else {
    const _Some = replaced_doc;
    const _rd = _Some;
    replaced_plain_text = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards26j__node__plain__text__walk(_rd, true));
  }
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards21RichDiffEntryInternal(block_id, section, kind, doc, replaced_doc, plain_text, replaced_plain_text);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21rich__entry__to__json(entry) {
  const _bind = [];
  const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = entry.block_id;
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "blockId", new _M0DTPC14json4Json6String(_p));
  const _p$2 = entry.section;
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "section", new _M0DTPC14json4Json6String(_p$2));
  const _p$3 = entry.kind;
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "kind", new _M0DTPC14json4Json6String(_p$3));
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "doc", entry.doc);
  const _bind$2 = entry.replaced_doc;
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _rd = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "replacedDoc", _rd);
  }
  const _p$4 = entry.plain_text;
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "plainText", new _M0DTPC14json4Json6String(_p$4));
  const _bind$3 = entry.replaced_plain_text;
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _rpt = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "replacedPlainText", new _M0DTPC14json4Json6String(_rpt));
  }
  return new _M0DTPC14json4Json6Object(obj);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internal(list, block_id, section) {
  const list_change = _M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(list);
  if (_M0IPC16option6OptionPB2Eq5equalGsE(list_change, _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6633) || _M0IPC16option6OptionPB2Eq5equalGsE(list_change, _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6634)) {
    let kind;
    if (list_change === undefined) {
      kind = "changed";
    } else {
      const _Some = list_change;
      kind = _Some;
    }
    return new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards21RichDiffEntryInternalE([_M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, kind, _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(list)], 1)), undefined)], 1);
  }
  const items = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(list);
  const entries = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards21RichDiffEntryInternalE([], 0);
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards8j__attrs(list);
  let order;
  if (_bind === undefined) {
    order = 1;
  } else {
    const _Some = _bind;
    const _a = _Some;
    const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(_a, "order");
    if (_bind$2 === undefined) {
      order = 1;
    } else {
      const _Some$2 = _bind$2;
      const _x = _Some$2;
      if (_x.$tag === 3) {
        const _Number = _x;
        const _n = _Number._0;
        order = _M0MPC16double6Double7to__int(_n);
      } else {
        order = 1;
      }
    }
  }
  let i = 0;
  while (true) {
    if (i < items.len) {
      const _bind$2 = i;
      if (_bind$2 < 0 || _bind$2 >= items.len) {
        $panic();
      }
      const item = items.buf[_bind$2];
      const item_change = _M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(item);
      const item_order = order;
      if (_M0IP016_24default__implPB2Eq10not__equalGOsE(item_change, _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6635)) {
        order = order + 1 | 0;
      }
      if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards20j__node__has__change(item)) {
        i = i + 1 | 0;
        continue;
      }
      if (_M0IPC16option6OptionPB2Eq5equalGsE(item_change, _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6636)) {
        if ((i + 1 | 0) < items.len) {
          const _bind$3 = i + 1 | 0;
          if (_bind$3 < 0 || _bind$3 >= items.len) {
            $panic();
          }
          const next = items.buf[_bind$3];
          if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(next), _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6637) && _M0FP37xmatrix13protocol__mbt17page__diff__cards31j__should__pair__rewrite__nodes(item, next)) {
            order = order + 1 | 0;
            i = i + 2 | 0;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, "changed", _M0FP37xmatrix13protocol__mbt17page__diff__cards13j__wrap__list(list, new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(next)], 1), true, item_order), _M0FP37xmatrix13protocol__mbt17page__diff__cards13j__wrap__list(list, new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(item)], 1), true, item_order)));
            continue;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, "removed", _M0FP37xmatrix13protocol__mbt17page__diff__cards13j__wrap__list(list, new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(item)], 1), true, item_order), undefined));
        i = i + 1 | 0;
        continue;
      }
      if (_M0IPC16option6OptionPB2Eq5equalGsE(item_change, _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6638)) {
        const batch = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(item)], 1);
        while (true) {
          let _tmp;
          if ((i + 1 | 0) < items.len) {
            const _bind$3 = i + 1 | 0;
            if (_bind$3 < 0 || _bind$3 >= items.len) {
              $panic();
            }
            _tmp = _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(items.buf[_bind$3]), _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6639);
          } else {
            _tmp = false;
          }
          if (_tmp) {
            i = i + 1 | 0;
            order = order + 1 | 0;
            const _bind$3 = i;
            if (_bind$3 < 0 || _bind$3 >= items.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(batch, _M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(items.buf[_bind$3]));
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, "added", _M0FP37xmatrix13protocol__mbt17page__diff__cards13j__wrap__list(list, batch, true, item_order), undefined));
        i = i + 1 | 0;
        continue;
      }
      const children = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(item);
      let _tmp;
      if (children.len === 2) {
        let _tmp$2;
        if (0 >= children.len) {
          $panic();
        }
        if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(children.buf[0]), _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6640)) {
          let _tmp$3;
          if (1 >= children.len) {
            $panic();
          }
          if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(children.buf[1]), _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internalN6constrS6641)) {
            if (0 >= children.len) {
              $panic();
            }
            const _tmp$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(children.buf[0]);
            if (1 >= children.len) {
              $panic();
            }
            _tmp$3 = _tmp$4 === _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(children.buf[1]);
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
        const after_obj = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(item));
        if (1 >= children.len) {
          $panic();
        }
        const _p = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(children.buf[1])], 1);
        _M0MPB3Map3setGsRPC14json4JsonE(after_obj, "content", new _M0DTPC14json4Json5Array(_p));
        const before_obj = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(item));
        if (0 >= children.len) {
          $panic();
        }
        const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(children.buf[0])], 1);
        _M0MPB3Map3setGsRPC14json4JsonE(before_obj, "content", new _M0DTPC14json4Json5Array(_p$2));
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, "changed", _M0FP37xmatrix13protocol__mbt17page__diff__cards13j__wrap__list(list, new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(after_obj)], 1), true, item_order), _M0FP37xmatrix13protocol__mbt17page__diff__cards13j__wrap__list(list, new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(before_obj)], 1), true, item_order)));
        i = i + 1 | 0;
        continue;
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, "changed", _M0FP37xmatrix13protocol__mbt17page__diff__cards13j__wrap__list(list, new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards34j__prune__unchanged__nested__lists(item)], 1), true, item_order), undefined));
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return entries;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN14flush__pendingS6674(_env) {
  const has_pending_heading = _env._5;
  const pending_node = _env._4;
  const pending_start_count = _env._3;
  const pending_sec = _env._2;
  const raw_entries = _env._1;
  const pending_bid = _env._0;
  if (!has_pending_heading.val) {
    return undefined;
  }
  if (raw_entries.len === pending_start_count.val) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(raw_entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(pending_bid.val, pending_sec.val, "added", _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(pending_node.val)], 1)), undefined));
  }
  has_pending_heading.val = false;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN8identityS6675(e) {
  const _p = e.block_id;
  const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6String(_p), e.doc], 2);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(_p$2), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbt(diff_doc_json, before_md, after_md) {
  let doc;
  let _try_err;
  _L: {
    _L$2: {
      const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(diff_doc_json, 0, diff_doc_json.length), 128, false, false);
      if (_bind.$tag === 1) {
        const _ok = _bind;
        doc = _ok._0;
      } else {
        const _err = _bind;
        _try_err = _err._0;
        break _L$2;
      }
      break _L;
    }
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6recordS6676;
  }
  const blocks = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(doc);
  const headings = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards12RawPageBlockE([], 0);
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__arr(after_md);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const b = _bind$3[_];
      if (b.depth > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(headings, b);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const old_headings = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards12RawPageBlockE([], 0);
  const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__arr(before_md);
  const _bind$5 = _bind$4.len;
  const _bind$6 = _bind$4.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$5) {
      const b = _bind$6[_];
      if (b.depth > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(old_headings, b);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let next_heading = 0;
  let old_heading = 0;
  let block_id = "";
  let section = "";
  const raw_entries = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards21RichDiffEntryInternalE([], 0);
  const has_pending_heading = new _M0TPB8MutLocalGbE(false);
  const pending_bid = new _M0TPB8MutLocalGsE("");
  const pending_sec = new _M0TPB8MutLocalGsE("");
  const pending_node = new _M0TPB8MutLocalGRPC14json4JsonE(_M0DTPC14json4Json4Null__);
  const pending_start_count = new _M0TPB8MutLocalGiE(0);
  const _env = { _0: pending_bid, _1: raw_entries, _2: pending_sec, _3: pending_start_count, _4: pending_node, _5: has_pending_heading };
  let i = 0;
  while (true) {
    if (i < blocks.len) {
      const _bind$7 = i;
      if (_bind$7 < 0 || _bind$7 >= blocks.len) {
        $panic();
      }
      const block = blocks.buf[_bind$7];
      const change = _M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(block);
      const bt = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(block);
      if (bt === "heading") {
        let prev_h;
        if (_M0IP016_24default__implPB2Eq10not__equalGOsE(change, _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6677) && old_heading < old_headings.len) {
          const _bind$8 = old_heading;
          if (_bind$8 < 0 || _bind$8 >= old_headings.len) {
            $panic();
          }
          const h = old_headings.buf[_bind$8];
          old_heading = old_heading + 1 | 0;
          prev_h = h;
        } else {
          prev_h = undefined;
        }
        _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN14flush__pendingS6674(_env);
        if (_M0IP016_24default__implPB2Eq10not__equalGOsE(change, _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6678)) {
          section = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards12j__title__of(block));
          let _tmp$3;
          if (next_heading < headings.len) {
            const _bind$8 = next_heading;
            if (_bind$8 < 0 || _bind$8 >= headings.len) {
              $panic();
            }
            const h = headings.buf[_bind$8];
            next_heading = next_heading + 1 | 0;
            _tmp$3 = h.id;
          } else {
            _tmp$3 = "";
          }
          block_id = _tmp$3;
          if (_M0IPC16option6OptionPB2Eq5equalGsE(change, _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6679)) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(raw_entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, "changed", _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(block)], 1)), undefined));
          } else {
            if (_M0IPC16option6OptionPB2Eq5equalGsE(change, _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6680)) {
              has_pending_heading.val = true;
              pending_bid.val = block_id;
              pending_sec.val = section;
              pending_node.val = block;
              pending_start_count.val = raw_entries.len;
            }
          }
          i = i + 1 | 0;
          continue;
        }
        if ((i + 1 | 0) < blocks.len) {
          const _bind$8 = i + 1 | 0;
          if (_bind$8 < 0 || _bind$8 >= blocks.len) {
            $panic();
          }
          const next = blocks.buf[_bind$8];
          if (_M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(next) === "heading" && _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(next), _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6681)) {
            section = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards12j__title__of(next));
            let _tmp$3;
            if (next_heading < headings.len) {
              const _bind$9 = next_heading;
              if (_bind$9 < 0 || _bind$9 >= headings.len) {
                $panic();
              }
              const h = headings.buf[_bind$9];
              next_heading = next_heading + 1 | 0;
              _tmp$3 = h.id;
            } else {
              _tmp$3 = "";
            }
            block_id = _tmp$3;
            i = i + 2 | 0;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(raw_entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, "changed", _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(next)], 1)), _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(block)], 1))));
            continue;
          }
        }
        section = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_M0FP37xmatrix13protocol__mbt17page__diff__cards12j__title__of(block));
        let _tmp$3;
        if (prev_h === undefined) {
          _tmp$3 = "";
        } else {
          const _Some = prev_h;
          const _h = _Some;
          _tmp$3 = _h.id;
        }
        block_id = _tmp$3;
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(raw_entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, "removed", _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(block)], 1)), undefined));
        i = i + 1 | 0;
        continue;
      }
      if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards20j__node__has__change(block)) {
        i = i + 1 | 0;
        continue;
      }
      if (bt === "bullet_list" || bt === "ordered_list") {
        if (_M0IPC16option6OptionPB2Eq5equalGsE(change, _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6682) && (i + 1 | 0) < blocks.len) {
          const _bind$8 = i + 1 | 0;
          if (_bind$8 < 0 || _bind$8 >= blocks.len) {
            $panic();
          }
          const next = blocks.buf[_bind$8];
          if (_M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(next) === bt && _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(next), _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6683)) {
            i = i + 2 | 0;
            const merged_obj = _M0FP37xmatrix13protocol__mbt17page__diff__cards14j__clone__node(_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(next));
            const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards18j__merge__children(_M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(block), _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(next));
            _M0MPB3Map3setGsRPC14json4JsonE(merged_obj, "content", new _M0DTPC14json4Json5Array(_p));
            const _bind$9 = _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internal(new _M0DTPC14json4Json6Object(merged_obj), block_id, section);
            const _bind$10 = _bind$9.len;
            const _bind$11 = _bind$9.buf;
            let _tmp$3 = 0;
            while (true) {
              const _ = _tmp$3;
              if (_ < _bind$10) {
                const e = _bind$11[_];
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(raw_entries, e);
                _tmp$3 = _ + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            continue;
          }
        }
        const _bind$8 = _M0FP37xmatrix13protocol__mbt17page__diff__cards32extract__list__entries__internal(block, block_id, section);
        const _bind$9 = _bind$8.len;
        const _bind$10 = _bind$8.buf;
        let _tmp$3 = 0;
        while (true) {
          const _ = _tmp$3;
          if (_ < _bind$9) {
            const e = _bind$10[_];
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(raw_entries, e);
            _tmp$3 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        i = i + 1 | 0;
        continue;
      }
      if (bt === "table") {
        if (_M0IPC16option6OptionPB2Eq5equalGsE(change, _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6684) || _M0IPC16option6OptionPB2Eq5equalGsE(change, _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6685)) {
          let kind;
          if (change === undefined) {
            kind = "changed";
          } else {
            const _Some = change;
            kind = _Some;
          }
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(raw_entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, kind, _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(block)], 1)), undefined));
        } else {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(raw_entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, "changed", _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards32j__prune__unchanged__table__rows(block)], 1)), undefined));
        }
        i = i + 1 | 0;
        continue;
      }
      if (_M0IPC16option6OptionPB2Eq5equalGsE(change, _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6686)) {
        if ((i + 1 | 0) < blocks.len) {
          const _bind$8 = i + 1 | 0;
          if (_bind$8 < 0 || _bind$8 >= blocks.len) {
            $panic();
          }
          const next = blocks.buf[_bind$8];
          if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix13protocol__mbt17page__diff__cards9j__change(next), _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6687) && _M0FP37xmatrix13protocol__mbt17page__diff__cards31j__should__pair__rewrite__nodes(block, next)) {
            i = i + 2 | 0;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(raw_entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, "changed", _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(next)], 1)), _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(block)], 1))));
            continue;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(raw_entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, "removed", _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(block)], 1)), undefined));
        i = i + 1 | 0;
        continue;
      }
      if (_M0IPC16option6OptionPB2Eq5equalGsE(change, _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN6constrS6688)) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(raw_entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, "added", _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(block)], 1)), undefined));
        i = i + 1 | 0;
        continue;
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(raw_entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(block_id, section, "changed", _M0FP37xmatrix13protocol__mbt17page__diff__cards12j__wrap__doc(new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix13protocol__mbt17page__diff__cards23j__strip__outer__change(block)], 1)), undefined));
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN14flush__pendingS6674(_env);
  const removed_indices = new _M0TPB5ArrayGiE([], 0);
  const added_indices = new _M0TPB5ArrayGiE([], 0);
  const _bind$7 = [];
  const identical = _M0MPB3Map3MapGsRPB5ArrayGiEE(new _M0TPB9ArrayViewGUsRPB5ArrayGiEEE(_bind$7, 0, 0), undefined);
  let _tmp$3 = 0;
  while (true) {
    const idx = _tmp$3;
    if (idx < raw_entries.len) {
      if (idx < 0 || idx >= raw_entries.len) {
        $panic();
      }
      const e = raw_entries.buf[idx];
      if (e.kind === "removed") {
        _M0MPC15array5Array4pushGiE(removed_indices, idx);
      } else {
        if (e.kind === "added") {
          _M0MPC15array5Array4pushGiE(added_indices, idx);
          const key = _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN8identityS6675(e);
          const _bind$8 = _M0MPB3Map3getGsRPB5ArrayGiEE(identical, key);
          if (_bind$8 === undefined) {
            _M0MPB3Map3setGsRPB5ArrayGiEE(identical, key, new _M0TPB5ArrayGiE([idx], 1));
          } else {
            const _Some = _bind$8;
            const _arr = _Some;
            _M0MPC15array5Array4pushGiE(_arr, idx);
          }
        }
      }
      _tmp$3 = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$8 = [];
  const suppressed = _M0MPB3Map3MapGibE(new _M0TPB9ArrayViewGUibEE(_bind$8, 0, 0), undefined);
  const _bind$9 = removed_indices.len;
  const _bind$10 = removed_indices.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$9) {
      const idx = _bind$10[_];
      if (idx < 0 || idx >= raw_entries.len) {
        $panic();
      }
      const key = _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbtN8identityS6675(raw_entries.buf[idx]);
      const _bind$11 = _M0MPB3Map3getGsRPB5ArrayGiEE(identical, key);
      if (_bind$11 === undefined) {
      } else {
        const _Some = _bind$11;
        const _arr = _Some;
        const _bind$12 = _M0MPC15array5Array3popGiE(_arr);
        if (_bind$12 === undefined) {
        } else {
          const _Some$2 = _bind$12;
          const _matched = _Some$2;
          _M0MPB3Map3setGibE(suppressed, idx, true);
          _M0MPB3Map3setGibE(suppressed, _matched, true);
        }
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const kept_entries = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let rem_count = 0;
  let add_count = 0;
  let _tmp$5 = 0;
  while (true) {
    const idx = _tmp$5;
    if (idx < raw_entries.len) {
      _L$2: {
        if (_M0MPB3Map8containsGibE(suppressed, idx)) {
          break _L$2;
        }
        if (idx < 0 || idx >= raw_entries.len) {
          $panic();
        }
        const e = raw_entries.buf[idx];
        if (e.kind === "removed") {
          rem_count = rem_count + 1 | 0;
        } else {
          if (e.kind === "added") {
            add_count = add_count + 1 | 0;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(kept_entries, _M0FP37xmatrix13protocol__mbt17page__diff__cards21rich__entry__to__json(e));
        break _L$2;
      }
      _tmp$5 = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards15RawRichDiffPlan(_M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(kept_entries), false, 0, undefined), rem_count, add_count);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards40finish__rich__diff__reconcile__json__mbt(plan_json, allow_rewrite_pairing) {
  if (!allow_rewrite_pairing) {
    return plan_json;
  }
  let parsed;
  let _try_err;
  _L: {
    _L$2: {
      const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(plan_json, 0, plan_json.length), 128, false, false);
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
    return plan_json;
  }
  let arr;
  if (parsed.$tag === 5) {
    const _Array = parsed;
    arr = _Array._0;
  } else {
    return plan_json;
  }
  const remaining = new _M0TPB5ArrayGiE([], 0);
  const candidates = new _M0TPB5ArrayGiE([], 0);
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < arr.len) {
      if (idx < 0 || idx >= arr.len) {
        $panic();
      }
      const _bind = arr.buf[idx];
      if (_bind.$tag === 6) {
        const _Object = _bind;
        const _m = _Object._0;
        const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(_m, "kind");
        if (_bind$2 === undefined) {
        } else {
          const _Some = _bind$2;
          const _x = _Some;
          if (_x.$tag === 4) {
            const _String = _x;
            const _x$2 = _String._0;
            switch (_x$2) {
              case "removed": {
                _M0MPC15array5Array4pushGiE(remaining, idx);
                break;
              }
              case "added": {
                _M0MPC15array5Array4pushGiE(candidates, idx);
                break;
              }
            }
          }
        }
      }
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind = [];
  const suppressed = _M0MPB3Map3MapGibE(new _M0TPB9ArrayViewGUibEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const rewrite_added = _M0MPB3Map3MapGiRPC14json4JsonE(new _M0TPB9ArrayViewGUiRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _bind$3 = remaining.len;
  const _bind$4 = remaining.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const i = _bind$4[_];
      _L$2: {
        if (i < 0 || i >= arr.len) {
          $panic();
        }
        const _bind$5 = arr.buf[i];
        let rem_obj;
        if (_bind$5.$tag === 6) {
          const _Object = _bind$5;
          rem_obj = _Object._0;
        } else {
          break _L$2;
        }
        const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(rem_obj, "doc");
        let rem_doc;
        if (_bind$6 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$6;
          rem_doc = _Some;
        }
        const rem_content = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(rem_doc);
        if (rem_content.len === 0) {
          break _L$2;
        }
        if (0 >= rem_content.len) {
          $panic();
        }
        const rem_root = rem_content.buf[0];
        const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(rem_obj, "blockId");
        let rem_bid;
        if (_bind$7 === undefined) {
          rem_bid = "";
        } else {
          const _Some = _bind$7;
          const _x = _Some;
          if (_x.$tag === 4) {
            const _String = _x;
            rem_bid = _String._0;
          } else {
            rem_bid = "";
          }
        }
        const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(rem_obj, "plainText");
        let rem_plain;
        if (_bind$8 === undefined) {
          rem_plain = "";
        } else {
          const _Some = _bind$8;
          const _x = _Some;
          if (_x.$tag === 4) {
            const _String = _x;
            rem_plain = _String._0;
          } else {
            rem_plain = "";
          }
        }
        const rem_bag = _M0FP37xmatrix13protocol__mbt17page__diff__cards18bag__of__text__map(_M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__between(rem_root));
        const rem_topic = _M0FP37xmatrix13protocol__mbt17page__diff__cards16lead__topic__mbt(rem_plain);
        let best_index = -1;
        let best_score = 0;
        const _bind$9 = candidates.len;
        const _bind$10 = candidates.buf;
        let _tmp$3 = 0;
        while (true) {
          const _$2 = _tmp$3;
          if (_$2 < _bind$9) {
            const j = _bind$10[_$2];
            _L$3: {
              if (_M0MPB3Map8containsGiRPC14json4JsonE(rewrite_added, j)) {
                break _L$3;
              }
              if (j < 0 || j >= arr.len) {
                $panic();
              }
              const _bind$11 = arr.buf[j];
              let add_obj;
              if (_bind$11.$tag === 6) {
                const _Object = _bind$11;
                add_obj = _Object._0;
              } else {
                break _L$3;
              }
              const _bind$12 = _M0MPB3Map3getGsRPC14json4JsonE(add_obj, "blockId");
              let add_bid;
              if (_bind$12 === undefined) {
                add_bid = "";
              } else {
                const _Some = _bind$12;
                const _x = _Some;
                if (_x.$tag === 4) {
                  const _String = _x;
                  add_bid = _String._0;
                } else {
                  add_bid = "";
                }
              }
              if (!(add_bid === rem_bid)) {
                break _L$3;
              }
              const _bind$13 = _M0MPB3Map3getGsRPC14json4JsonE(add_obj, "doc");
              let add_doc;
              if (_bind$13 === undefined) {
                break _L$3;
              } else {
                const _Some = _bind$13;
                add_doc = _Some;
              }
              const add_content = _M0FP37xmatrix13protocol__mbt17page__diff__cards10j__content(add_doc);
              if (add_content.len === 0) {
                break _L$3;
              }
              if (0 >= add_content.len) {
                $panic();
              }
              const add_root = add_content.buf[0];
              const _p = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(add_root);
              const _p$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards7j__type(rem_root);
              if (!(_p === _p$2)) {
                break _L$3;
              }
              const _bind$14 = _M0MPB3Map3getGsRPC14json4JsonE(add_obj, "plainText");
              let add_plain;
              if (_bind$14 === undefined) {
                add_plain = "";
              } else {
                const _Some = _bind$14;
                const _x = _Some;
                if (_x.$tag === 4) {
                  const _String = _x;
                  add_plain = _String._0;
                } else {
                  add_plain = "";
                }
              }
              const same_topic = _M0FP37xmatrix13protocol__mbt17page__diff__cards18topics__alike__mbt(rem_topic, _M0FP37xmatrix13protocol__mbt17page__diff__cards16lead__topic__mbt(add_plain));
              const _bind$15 = _M0FP37xmatrix13protocol__mbt17page__diff__cards29shared__bag__counts__internal(rem_bag, _M0FP37xmatrix13protocol__mbt17page__diff__cards18bag__of__text__map(_M0FP37xmatrix13protocol__mbt17page__diff__cards22j__node__text__between(add_root)));
              const _shared = _bind$15._1;
              const _min_len = _bind$15._2;
              const share = _min_len > 0 ? (_shared + 0) / (_min_len + 0) : 0;
              const qualifies = _min_len >= 6 && (share >= 0.5 || same_topic && share >= 0.35);
              if (!qualifies) {
                break _L$3;
              }
              const score = share + (same_topic ? 0.1 : 0);
              if (score > best_score) {
                best_score = score;
                best_index = j;
              }
              break _L$3;
            }
            _tmp$3 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (best_index >= 0) {
          const _bind$11 = best_index;
          if (_bind$11 < 0 || _bind$11 >= arr.len) {
            $panic();
          }
          const _bind$12 = arr.buf[_bind$11];
          let add_obj;
          if (_bind$12.$tag === 6) {
            const _Object = _bind$12;
            add_obj = _Object._0;
          } else {
            break _L$2;
          }
          const _bind$13 = _M0MPB3Map3getGsRPC14json4JsonE(add_obj, "blockId");
          let add_bid;
          if (_bind$13 === undefined) {
            add_bid = "";
          } else {
            const _Some = _bind$13;
            const _x = _Some;
            if (_x.$tag === 4) {
              const _String = _x;
              add_bid = _String._0;
            } else {
              add_bid = "";
            }
          }
          const _bind$14 = _M0MPB3Map3getGsRPC14json4JsonE(add_obj, "section");
          let add_sec;
          if (_bind$14 === undefined) {
            add_sec = "";
          } else {
            const _Some = _bind$14;
            const _x = _Some;
            if (_x.$tag === 4) {
              const _String = _x;
              add_sec = _String._0;
            } else {
              add_sec = "";
            }
          }
          const _bind$15 = _M0MPB3Map3getGsRPC14json4JsonE(add_obj, "doc");
          let add_doc;
          if (_bind$15 === undefined) {
            break _L$2;
          } else {
            const _Some = _bind$15;
            add_doc = _Some;
          }
          _M0MPB3Map3setGibE(suppressed, i, true);
          _M0MPB3Map3setGiRPC14json4JsonE(rewrite_added, best_index, _M0FP37xmatrix13protocol__mbt17page__diff__cards21rich__entry__to__json(_M0FP37xmatrix13protocol__mbt17page__diff__cards17make__rich__entry(add_bid, add_sec, "changed", add_doc, rem_doc)));
        }
        break _L$2;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const idx = _tmp$3;
    if (idx < arr.len) {
      _L$2: {
        if (_M0MPB3Map8containsGibE(suppressed, idx)) {
          break _L$2;
        }
        const _bind$5 = _M0MPB3Map3getGiRPC14json4JsonE(rewrite_added, idx);
        if (_bind$5 === undefined) {
          if (idx < 0 || idx >= arr.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, arr.buf[idx]);
        } else {
          const _Some = _bind$5;
          const _replaced = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, _replaced);
        }
        break _L$2;
      }
      _tmp$3 = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards35is__valid__norn__resolution__status(s) {
  return s === "answered" || (s === "refused" || (s === "broke" || (s === "no_reply" || (s === "cancelled" || (s === "revoked" || (s === "delegated" || s === "given_back"))))));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards35strip__leading__recommended__prefix(s) {
  const lower = _M0FP37xmatrix13protocol__mbt17page__diff__cards14to__lower__str(s);
  const matched_len = _M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(s, "[推荐]", 0) ? 4 : _M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(lower, "[recommended]", 0) ? 13 : _M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(s, "推荐:", 0) || _M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(s, "推荐：", 0) ? 3 : _M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(lower, "recommended:", 0) || _M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(lower, "recommended：", 0) ? 12 : 0;
  return matched_len > 0 ? { _0: _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(s.substring(matched_len, s.length)), _1: true } : { _0: s, _1: false };
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards33norn__option__strip__leading__mbt(raw) {
  const trimmed = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(raw);
  if (trimmed.length === 0) {
    return undefined;
  }
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards35strip__leading__recommended__prefix(trimmed);
  const _rest = _bind._0;
  const _recommended = _bind._1;
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards20RawNornOptionLeading(_rest, _recommended);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards31norn__option__split__parts__mbt(text, recommended) {
  let rest = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(text);
  let description = undefined;
  const colon_idx = _M0FP37xmatrix13protocol__mbt17page__diff__cards14index__of__str(rest, "::", 0);
  if (colon_idx >= 0) {
    description = _M0FP37xmatrix13protocol__mbt17page__diff__cards18trim__bounded__str(rest.substring(colon_idx + 2 | 0, rest.length), 600);
    rest = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(rest.substring(0, colon_idx));
  } else {
    const pipe_idx = _M0FP37xmatrix13protocol__mbt17page__diff__cards14index__of__str(rest, " | ", 0);
    if (pipe_idx >= 0) {
      description = _M0FP37xmatrix13protocol__mbt17page__diff__cards18trim__bounded__str(rest.substring(pipe_idx + 3 | 0, rest.length), 600);
      rest = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(rest.substring(0, pipe_idx));
    }
  }
  const eq_idx = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(rest, 61, 0);
  if (eq_idx >= 1 && (eq_idx <= 41 && (eq_idx + 1 | 0) < rest.length)) {
    const _tmp = rest;
    const first = 0 >>> 0 < _tmp.length ? _tmp.charCodeAt(0) : $oob();
    if (first >= 65 && first <= 90) {
      let all_alnum = true;
      let _tmp$2 = 1;
      while (true) {
        const i = _tmp$2;
        if (i < eq_idx) {
          const _tmp$3 = rest;
          if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__ascii__alnum(i >>> 0 < _tmp$3.length ? _tmp$3.charCodeAt(i) : $oob())) {
            all_alnum = false;
            break;
          }
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (all_alnum) {
        const rhs = rest.substring(eq_idx + 1 | 0, rest.length);
        if (_M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(rhs, 10, 0) < 0) {
          return new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawNornOptionSplit(_M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(rest.substring(0, eq_idx)), _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(rhs), true, description, recommended);
        }
      }
    }
  }
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawNornOptionSplit(rest, rest, false, description, recommended);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards27norn__option__finalize__mbt(value, label, has_eq, description, recommended, label_rec_matched, label_rec_text) {
  const final_rec = recommended || label_rec_matched;
  const final_label_raw = label_rec_matched ? _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(label_rec_text) : label;
  const final_value_raw = label_rec_matched && !has_eq ? final_label_raw : value;
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards18trim__bounded__str(final_label_raw, 200);
  let bounded_label;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    bounded_label = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards18trim__bounded__str(final_value_raw, 200);
  let bounded_value;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    bounded_value = _Some;
  }
  const takes_words = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(bounded_value, 40, 0) >= 0;
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards13RawNornOption(bounded_value, bounded_label, description, undefined, final_rec, takes_words);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(m, key, max_len) {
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
        return _M0FP37xmatrix13protocol__mbt17page__diff__cards18trim__bounded__str(_s, max_len);
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards21json__non__blank__raw(m, key) {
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
        return !_M0FP37xmatrix13protocol__mbt17page__diff__cards9is__blank(_s) ? _s : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards29normalize__rich__option__json(raw) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(raw);
  let rec;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    rec = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "label", 200);
  let label;
  if (_bind$2 === undefined) {
    const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "value", 200);
    if (_bind$3 === undefined) {
      return undefined;
    } else {
      const _Some = _bind$3;
      label = _Some;
    }
  } else {
    const _Some = _bind$2;
    label = _Some;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "value", 200);
  let value;
  if (_bind$3 === undefined) {
    value = label;
  } else {
    const _Some = _bind$3;
    value = _Some;
  }
  const _bind$4 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "value", new _M0DTPC14json4Json6String(value));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "label", new _M0DTPC14json4Json6String(label));
  const _bind$5 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "description", 600);
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _d = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "description", new _M0DTPC14json4Json6String(_d));
  }
  const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "preview");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _p = _String._0;
      const tp = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_p);
      if (tp.length > 0) {
        const bounded = tp.length > 4000 ? tp.substring(0, 4000) : tp;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "preview", new _M0DTPC14json4Json6String(bounded));
      }
    }
  }
  const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "recommended");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _x = _Some;
    if (_x.$tag === 1) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "recommended", _M0DTPC14json4Json4True__);
    }
  }
  let takes_words;
  _L: {
    _L$2: {
      const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "takesWords");
      if (_bind$8 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$8;
        const _x = _Some;
        if (_x.$tag === 1) {
          takes_words = true;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    takes_words = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(value, 40, 0) >= 0;
  }
  if (takes_words) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "takesWords", _M0DTPC14json4Json4True__);
  }
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards31normalize__form__question__json(raw, index) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(raw);
  let rec;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    rec = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "label", 600);
  let label;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    label = _Some;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "id", 80);
  let id;
  if (_bind$3 === undefined) {
    id = `q${_M0MPC13int3Int18to__string_2einner(index + 1 | 0, 10)}`;
  } else {
    const _Some = _bind$3;
    id = _Some;
  }
  const header = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "header", 48);
  const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "selectionMode");
  let selection_mode;
  if (_bind$4 === undefined) {
    selection_mode = "single";
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _x$2 = _String._0;
      if (_x$2 === "multiple") {
        selection_mode = "multiple";
      } else {
        selection_mode = "single";
      }
    } else {
      selection_mode = "single";
    }
  }
  const options = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "options");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      const _p = _arr.len;
      const lim = _p < 24 ? _p : 24;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < lim) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind$6 = _M0FP37xmatrix13protocol__mbt17page__diff__cards29normalize__rich__option__json(_arr.buf[i]);
          if (_bind$6 === undefined) {
          } else {
            const _Some$2 = _bind$6;
            const _opt = _Some$2;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(options, _opt);
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  let allow_other;
  _L: {
    _L$2: {
      const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "allowOther");
      if (_bind$6 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$6;
        const _x = _Some;
        if (_x.$tag === 1) {
          allow_other = true;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    allow_other = options.len === 0;
  }
  const _bind$6 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "id", new _M0DTPC14json4Json6String(id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "label", new _M0DTPC14json4Json6String(label));
  if (header === undefined) {
  } else {
    const _Some = header;
    const _h = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "header", new _M0DTPC14json4Json6String(_h));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "selectionMode", new _M0DTPC14json4Json6String(selection_mode));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "allowOther", allow_other ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "options", new _M0DTPC14json4Json5Array(options));
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards32normalize__harness__bridge__json(raw) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(raw);
  let rec;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    rec = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "requestKey", 200);
  let request_key;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    request_key = _Some;
  }
  const _bind$3 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "requestKey", new _M0DTPC14json4Json6String(request_key));
  const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "harness", 80);
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "harness", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "source", 80);
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "source", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$6 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "cardMessageId", 240);
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "cardMessageId", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$7 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "instanceId", 300);
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceId", new _M0DTPC14json4Json6String(_v));
  }
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards28normalize__presentation__obj(rec) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  let has_any = false;
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "header", 48);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _h = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "header", new _M0DTPC14json4Json6String(_h));
    has_any = true;
  }
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "selectionMode");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _x$2 = _String._0;
      switch (_x$2) {
        case "multiple": {
          const _p = "multiple";
          _M0MPB3Map3setGsRPC14json4JsonE(out, "selectionMode", new _M0DTPC14json4Json6String(_p));
          has_any = true;
          break;
        }
        case "single": {
          const _p$2 = "single";
          _M0MPB3Map3setGsRPC14json4JsonE(out, "selectionMode", new _M0DTPC14json4Json6String(_p$2));
          has_any = true;
          break;
        }
      }
    }
  }
  const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "allowOther");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    switch (_x.$tag) {
      case 1: {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "allowOther", _M0DTPC14json4Json4True__);
        has_any = true;
        break;
      }
      case 2: {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "allowOther", _M0DTPC14json4Json5False__);
        has_any = true;
        break;
      }
    }
  }
  const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "richOptions");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      const opts = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _p = _arr.len;
      const lim = _p < 24 ? _p : 24;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < lim) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind$6 = _M0FP37xmatrix13protocol__mbt17page__diff__cards29normalize__rich__option__json(_arr.buf[i]);
          if (_bind$6 === undefined) {
          } else {
            const _Some$2 = _bind$6;
            const _o = _Some$2;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(opts, _o);
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (opts.len > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "richOptions", new _M0DTPC14json4Json5Array(opts));
        has_any = true;
      }
    }
  }
  const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "questions");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      const qs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _p = _arr.len;
      const lim = _p < 8 ? _p : 8;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < lim) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind$7 = _M0FP37xmatrix13protocol__mbt17page__diff__cards31normalize__form__question__json(_arr.buf[i], i);
          if (_bind$7 === undefined) {
          } else {
            const _Some$2 = _bind$7;
            const _q = _Some$2;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(qs, _q);
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (qs.len > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "questions", new _M0DTPC14json4Json5Array(qs));
        has_any = true;
      }
    }
  }
  const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "harnessBridge");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _hb = _Some;
    const _bind$8 = _M0FP37xmatrix13protocol__mbt17page__diff__cards32normalize__harness__bridge__json(_hb);
    if (_bind$8 === undefined) {
    } else {
      const _Some$2 = _bind$8;
      const _v = _Some$2;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "harnessBridge", _v);
      has_any = true;
    }
  }
  const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "suggestions");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      const sugs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _p = _arr.len;
      const lim = _p < 12 ? _p : 12;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < lim) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind$9 = _arr.buf[i];
          if (_bind$9.$tag === 4) {
            const _String = _bind$9;
            const _s = _String._0;
            const _bind$10 = _M0FP37xmatrix13protocol__mbt17page__diff__cards18trim__bounded__str(_s, 200);
            if (_bind$10 === undefined) {
            } else {
              const _Some$2 = _bind$10;
              const _t = _Some$2;
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(sugs, new _M0DTPC14json4Json6String(_t));
            }
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (sugs.len > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "suggestions", new _M0DTPC14json4Json5Array(sugs));
        has_any = true;
      }
    }
  }
  return has_any ? out : undefined;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards46normalize__norn__card__presentation__json__mbt(raw_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__sentinel__envelope(raw_json);
  let root;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(root);
  let rec;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    rec = _Some;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards28normalize__presentation__obj(rec);
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    const _out = _Some;
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_out), false, 0, undefined);
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards46serialize__norn__card__presentation__json__mbt(raw_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards46normalize__norn__card__presentation__json__mbt(raw_json);
  let normalized;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    normalized = _Some;
  }
  if (normalized.length > 16384) {
    return undefined;
  }
  return `// @xmatrix-card ${normalized}`;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards36parse__norn__card__presentation__mbt(source) {
  const lines = _M0FP37xmatrix13protocol__mbt17page__diff__cards16split__lines__lf(source);
  const _bind = lines.len;
  const _bind$2 = lines.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const line = _bind$2[_];
      _L: {
        const trimmed = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(line);
        if (trimmed.length === 0) {
          break _L;
        }
        if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(trimmed, "// @xmatrix-card ", 0)) {
          const payload = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(trimmed.substring("// @xmatrix-card ".length, trimmed.length));
          if (payload.length === 0 || payload.length > 16384) {
            return undefined;
          }
          let parsed;
          let _try_err;
          _L$2: {
            _L$3: {
              const _bind$3 = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(payload, 0, payload.length), 128, false, false);
              if (_bind$3.$tag === 1) {
                const _ok = _bind$3;
                parsed = _ok._0;
              } else {
                const _err = _bind$3;
                _try_err = _err._0;
                break _L$3;
              }
              break _L$2;
            }
            return undefined;
          }
          const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(parsed);
          let rec;
          if (_bind$3 === undefined) {
            return undefined;
          } else {
            const _Some = _bind$3;
            rec = _Some;
          }
          const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards28normalize__presentation__obj(rec);
          let _tmp$2;
          if (_bind$4 === undefined) {
            _tmp$2 = undefined;
          } else {
            const _Some = _bind$4;
            const _out = _Some;
            _tmp$2 = _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_out), false, 0, undefined);
          }
          return _tmp$2;
        }
        if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(trimmed, "//", 0)) {
          break;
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards43parse__norn__request__resolution__json__mbt(raw_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__sentinel__envelope(raw_json);
  let root;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(root);
  let rec;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    rec = _Some;
  }
  let status;
  _L: {
    _L$2: {
      const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "status");
      if (_bind$3 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _s = _String._0;
          if (_M0FP37xmatrix13protocol__mbt17page__diff__cards35is__valid__norn__resolution__status(_s)) {
            status = _s;
          } else {
            return undefined;
          }
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return undefined;
  }
  let actor_kind;
  _L$2: {
    _L$3: {
      const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "actorKind");
      if (_bind$3 === undefined) {
        break _L$3;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _x$2 = _String._0;
          switch (_x$2) {
            case "person": {
              actor_kind = "person";
              break;
            }
            case "agent": {
              actor_kind = "agent";
              break;
            }
            case "system": {
              actor_kind = "system";
              break;
            }
            default: {
              break _L$3;
            }
          }
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    return undefined;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "actorLabel", 160);
  let actor_label;
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    actor_label = _Some;
  }
  const _bind$4 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", new _M0DTPC14json4Json6String(status));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "actorKind", new _M0DTPC14json4Json6String(actor_kind));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "actorLabel", new _M0DTPC14json4Json6String(actor_label));
  const _bind$5 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "actorId", 200);
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "actorId", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "selectedValues");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      const vals = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _p = _arr.len;
      const lim = _p < 24 ? _p : 24;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < lim) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind$7 = _arr.buf[i];
          if (_bind$7.$tag === 4) {
            const _String = _bind$7;
            const _s = _String._0;
            const _bind$8 = _M0FP37xmatrix13protocol__mbt17page__diff__cards18trim__bounded__str(_s, 200);
            if (_bind$8 === undefined) {
            } else {
              const _Some$2 = _bind$8;
              const _t = _Some$2;
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(vals, new _M0DTPC14json4Json6String(_t));
            }
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (vals.len > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "selectedValues", new _M0DTPC14json4Json5Array(vals));
      }
    }
  }
  const _bind$7 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "text", 4000);
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "text", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$8 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "delegatedBy", 160);
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "delegatedBy", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$9 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "delegatedTo", 160);
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "delegatedTo", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$10 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "answerMessageId", 240);
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "answerMessageId", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$11 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "otherwise", 200);
  if (_bind$11 === undefined) {
  } else {
    const _Some = _bind$11;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "otherwise", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$12 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "revised");
  if (_bind$12 === undefined) {
  } else {
    const _Some = _bind$12;
    const _x = _Some;
    if (_x.$tag === 1) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "revised", _M0DTPC14json4Json4True__);
    }
  }
  const _bind$13 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "previousText", 4000);
  if (_bind$13 === undefined) {
  } else {
    const _Some = _bind$13;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "previousText", new _M0DTPC14json4Json6String(_v));
  }
  const _bind$14 = _M0MPB3Map3getGsRPC14json4JsonE(rec, "formAnswers");
  if (_bind$14 === undefined) {
  } else {
    const _Some = _bind$14;
    const _fa = _Some;
    const _bind$15 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(_fa);
    if (_bind$15 === undefined) {
    } else {
      const _Some$2 = _bind$15;
      const _fam = _Some$2;
      const _bind$16 = [];
      const fa_out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$16, 0, 0), undefined);
      let count = 0;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_fam);
      while (true) {
        const _bind$17 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$17 === undefined) {
          break;
        } else {
          const _Some$3 = _bind$17;
          const _x = _Some$3;
          const _k = _x._0;
          const _v = _x._1;
          if (count >= 12) {
            break;
          }
          count = count + 1 | 0;
          if (_v.$tag === 5) {
            const _Array = _v;
            const _arr = _Array._0;
            const items = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
            const _p = _arr.len;
            const lim = _p < 24 ? _p : 24;
            let _tmp = 0;
            while (true) {
              const i = _tmp;
              if (i < lim) {
                if (i < 0 || i >= _arr.len) {
                  $panic();
                }
                const _bind$18 = _arr.buf[i];
                if (_bind$18.$tag === 4) {
                  const _String = _bind$18;
                  const _s = _String._0;
                  const _bind$19 = _M0FP37xmatrix13protocol__mbt17page__diff__cards18trim__bounded__str(_s, 200);
                  if (_bind$19 === undefined) {
                  } else {
                    const _Some$4 = _bind$19;
                    const _t = _Some$4;
                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(items, new _M0DTPC14json4Json6String(_t));
                  }
                }
                _tmp = i + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (items.len > 0) {
              _M0MPB3Map3setGsRPC14json4JsonE(fa_out, _k, new _M0DTPC14json4Json5Array(items));
            }
          }
          continue;
        }
      }
      if (fa_out.size > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "formAnswers", new _M0DTPC14json4Json6Object(fa_out));
      }
    }
  }
  const _bind$15 = _M0FP37xmatrix13protocol__mbt17page__diff__cards19json__trim__bounded(rec, "at", 64);
  if (_bind$15 === undefined) {
  } else {
    const _Some = _bind$15;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "at", new _M0DTPC14json4Json6String(_v));
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards47parse__norn__request__card__metadata__json__mbt(raw_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__sentinel__envelope(raw_json);
  let root;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(root);
  let meta;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    meta = _Some;
  }
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(meta, "nornRequest");
  let record;
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    const _v = _Some;
    const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(_v);
    if (_bind$4 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$4;
      record = _Some$2;
    }
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21json__non__blank__raw(record, "ref");
  let ref_val;
  if (_bind$4 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$4;
    ref_val = _Some;
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21json__non__blank__raw(record, "verb");
  let verb;
  if (_bind$5 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$5;
    verb = _Some;
  }
  const _bind$6 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21json__non__blank__raw(record, "holder");
  let holder;
  if (_bind$6 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$6;
    holder = _Some;
  }
  const _bind$7 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21json__non__blank__raw(record, "text");
  let asked;
  if (_bind$7 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$7;
    asked = _Some;
  }
  const holder_user_id = _M0FP37xmatrix13protocol__mbt17page__diff__cards21json__non__blank__raw(record, "holderUserId");
  const holder_instance_id = _M0FP37xmatrix13protocol__mbt17page__diff__cards21json__non__blank__raw(record, "holderInstanceId");
  let holder_kind;
  _L: {
    _L$2: {
      const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(record, "holderKind");
      if (_bind$8 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$8;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _x$2 = _String._0;
          switch (_x$2) {
            case "agent": {
              holder_kind = "agent";
              break;
            }
            case "person": {
              holder_kind = "person";
              break;
            }
            default: {
              break _L$2;
            }
          }
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    holder_kind = holder_user_id === undefined ? "agent" : "person";
  }
  if (holder_kind === "person") {
    if (holder_user_id === undefined) {
      return undefined;
    }
  }
  const options = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(record, "options");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      const _bind$9 = _arr.len;
      const _bind$10 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$9) {
          const item = _bind$10[_];
          if (item.$tag === 4) {
            const _String = item;
            const _s = _String._0;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(options, new _M0DTPC14json4Json6String(_s));
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const _bind$9 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "ref", new _M0DTPC14json4Json6String(ref_val));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "verb", new _M0DTPC14json4Json6String(verb));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "holder", new _M0DTPC14json4Json6String(holder));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "holderKind", new _M0DTPC14json4Json6String(holder_kind));
  let _tmp;
  if (holder_user_id === undefined) {
    _tmp = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = holder_user_id;
    const _s = _Some;
    _tmp = new _M0DTPC14json4Json6String(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "holderUserId", _tmp);
  if (holder_instance_id === undefined) {
  } else {
    const _Some = holder_instance_id;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "holderInstanceId", new _M0DTPC14json4Json6String(_s));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "text", new _M0DTPC14json4Json6String(asked));
  const _bind$10 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21json__non__blank__raw(record, "about");
  let _tmp$2;
  if (_bind$10 === undefined) {
    _tmp$2 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$10;
    const _s = _Some;
    _tmp$2 = new _M0DTPC14json4Json6String(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "about", _tmp$2);
  const _bind$11 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21json__non__blank__raw(record, "context");
  let _tmp$3;
  if (_bind$11 === undefined) {
    _tmp$3 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$11;
    const _s = _Some;
    _tmp$3 = new _M0DTPC14json4Json6String(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "context", _tmp$3);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "options", new _M0DTPC14json4Json5Array(options));
  const _bind$12 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21json__non__blank__raw(record, "by");
  let _tmp$4;
  if (_bind$12 === undefined) {
    _tmp$4 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$12;
    const _s = _Some;
    _tmp$4 = new _M0DTPC14json4Json6String(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "by", _tmp$4);
  const _bind$13 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21json__non__blank__raw(record, "asker");
  let _tmp$5;
  if (_bind$13 === undefined) {
    _tmp$5 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$13;
    const _s = _Some;
    _tmp$5 = new _M0DTPC14json4Json6String(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "asker", _tmp$5);
  const _bind$14 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21json__non__blank__raw(record, "otherwise");
  let _tmp$6;
  if (_bind$14 === undefined) {
    _tmp$6 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$14;
    const _s = _Some;
    _tmp$6 = new _M0DTPC14json4Json6String(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "otherwise", _tmp$6);
  const _bind$15 = _M0FP37xmatrix13protocol__mbt17page__diff__cards21json__non__blank__raw(record, "delegatedBy");
  let _tmp$7;
  if (_bind$15 === undefined) {
    _tmp$7 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$15;
    const _s = _Some;
    _tmp$7 = new _M0DTPC14json4Json6String(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "delegatedBy", _tmp$7);
  const _bind$16 = _M0FP37xmatrix13protocol__mbt17page__diff__cards28normalize__presentation__obj(record);
  if (_bind$16 === undefined) {
  } else {
    const _Some = _bind$16;
    const _pres = _Some;
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_pres);
    while (true) {
      const _bind$17 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$17 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$17;
        const _x = _Some$2;
        const _k = _x._0;
        const _v = _x._1;
        _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _v);
        continue;
      }
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards30norn__form__answers__plan__mbt(answer_text, questions, explicit_keys, explicit_vals) {
  if (explicit_keys.length > 0) {
    const _bind = [];
    const exp_map = _M0MPB3Map3MapGsRPB5ArrayGsEE(new _M0TPB9ArrayViewGUsRPB5ArrayGsEEE(_bind, 0, 0), undefined);
    const _p = explicit_keys.length;
    const _p$2 = explicit_vals.length;
    const n = _p < _p$2 ? _p : _p$2;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < n) {
        const cleaned = new _M0TPB5ArrayGsE([], 0);
        const _bind$2 = i >>> 0 < explicit_vals.length ? explicit_vals[i] : $oob();
        const _bind$3 = _bind$2.length;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$3) {
            const v = _bind$2[_];
            const t = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(v);
            if (t.length > 0) {
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(cleaned, t);
            }
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPB3Map3setGsRPB5ArrayGsEE(exp_map, i >>> 0 < explicit_keys.length ? explicit_keys[i] : $oob(), cleaned);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE([], 0);
    const _bind$2 = questions.length;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$2) {
        const q = questions[_];
        const _bind$3 = _M0MPB3Map3getGsRPB5ArrayGsEE(exp_map, q.id);
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _vals = _Some;
          if (_vals.len > 0) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, new _M0TP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntry(q.id, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(_vals.buf, 0, _vals.len)), false, "", false));
          }
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (out.len > 0) {
      return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(out.buf, 0, out.len));
    }
  }
  const trimmed = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(answer_text);
  if (trimmed.length === 0 || questions.length === 0) {
    const _bind = [];
    return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(_bind, 0, 0));
  }
  if (questions.length === 1) {
    const only = 0 >>> 0 < questions.length ? questions[0] : $oob();
    if (only.is_multiple) {
      const _tmp = only.id;
      const _bind = [];
      const _bind$2 = [new _M0TP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntry(_tmp, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(_bind, 0, 0)), true, trimmed, true)];
      return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(_bind$2, 0, 1));
    }
    const _tmp = only.id;
    const _bind = [trimmed];
    const _bind$2 = [new _M0TP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntry(_tmp, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(_bind, 0, 1)), false, "", false)];
    return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(_bind$2, 0, 1));
  }
  const _bind = [];
  const by_id = _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(new _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryEE(_bind, 0, 0), undefined);
  const order = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16split__lines__lf(trimmed);
  const _bind$3 = _bind$2.len;
  const _bind$4 = _bind$2.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const raw_line = _bind$4[_];
      _L: {
        const line = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(raw_line);
        if (line.length === 0) {
          break _L;
        }
        const sep = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(line, 58, 0);
        if (sep <= 0) {
          break _L;
        }
        const key = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(line.substring(0, sep));
        const val = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(line.substring(sep + 1 | 0, line.length));
        if (val.length === 0) {
          break _L;
        }
        let matched = undefined;
        const _bind$5 = questions.length;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$5) {
            const cand = questions[_$2];
            if (cand.id === key || (cand.label === key || cand.header.length > 0 && cand.header === key)) {
              matched = cand;
              break;
            }
            _tmp$2 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$6 = matched;
        if (_bind$6 === undefined) {
          break _L;
        } else {
          const _Some = _bind$6;
          const _q = _Some;
          if (!_M0MPB3Map8containsGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(by_id, _q.id)) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(order, _q.id);
          }
          if (_q.is_multiple) {
            const _tmp$3 = _q.id;
            const _tmp$4 = _q.id;
            const _bind$7 = [];
            _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(by_id, _tmp$3, new _M0TP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntry(_tmp$4, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(_bind$7, 0, 0)), true, val, false));
          } else {
            const _tmp$3 = _q.id;
            const _tmp$4 = _q.id;
            const _bind$7 = [val];
            _M0MPB3Map3setGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(by_id, _tmp$3, new _M0TP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntry(_tmp$4, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(_bind$7, 0, 1)), false, "", false));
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
  if (order.len === 0) {
    const _tmp$2 = (0 >>> 0 < questions.length ? questions[0] : $oob()).id;
    const _bind$5 = [trimmed];
    const _bind$6 = [new _M0TP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntry(_tmp$2, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(_bind$5, 0, 1)), false, "", false)];
    return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(_bind$6, 0, 1));
  }
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE([], 0);
  const _bind$5 = order.len;
  const _bind$6 = order.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$5) {
      const qid = _bind$6[_];
      const _bind$7 = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(by_id, qid);
      if (_bind$7 === undefined) {
      } else {
        const _Some = _bind$7;
        const _entry = _Some;
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, _entry);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards26RawNornFormAnswerPlanEntryE(out.buf, 0, out.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards34norn__infer__selected__single__mbt(answer_text, option_values, option_labels) {
  const trimmed = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(answer_text);
  const _p = option_values.length;
  const _p$2 = option_labels.length;
  const n = _p < _p$2 ? _p : _p$2;
  if (trimmed.length === 0 || n === 0) {
    return undefined;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if ((i >>> 0 < option_values.length ? option_values[i] : $oob()) === trimmed || (i >>> 0 < option_labels.length ? option_labels[i] : $oob()) === trimmed) {
        return i >>> 0 < option_values.length ? option_values[i] : $oob();
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const open_idx = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(trimmed, 40, 0);
  if (open_idx >= 1) {
    const first = 0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob();
    if (first >= 65 && first <= 90) {
      let all_alnum = true;
      let _tmp$2 = 1;
      while (true) {
        const i = _tmp$2;
        if (i < open_idx) {
          if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__ascii__alnum(i >>> 0 < trimmed.length ? trimmed.charCodeAt(i) : $oob())) {
            all_alnum = false;
            break;
          }
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (all_alnum) {
        const prefix = trimmed.substring(0, open_idx + 1 | 0);
        let _tmp$3 = 0;
        while (true) {
          const i = _tmp$3;
          if (i < n) {
            if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(i >>> 0 < option_values.length ? option_values[i] : $oob(), prefix, 0)) {
              return i >>> 0 < option_values.length ? option_values[i] : $oob();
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards33norn__match__selected__parts__mbt(parts, option_values, option_labels) {
  const _p = option_values.length;
  const _p$2 = option_labels.length;
  const n = _p < _p$2 ? _p : _p$2;
  const matched = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = parts.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const part = parts[_];
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < n) {
          if ((i >>> 0 < option_values.length ? option_values[i] : $oob()) === part || (i >>> 0 < option_labels.length ? option_labels[i] : $oob()) === part) {
            const val = i >>> 0 < option_values.length ? option_values[i] : $oob();
            if (!_M0MPB3Map8containsGsbE(seen, val)) {
              _M0MPB3Map3setGsbE(seen, val, true);
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(matched, val);
            }
            break;
          }
          _tmp$2 = i + 1 | 0;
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
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(matched.buf, 0, matched.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards37sanitize__inline__comment__quote__mbt(raw) {
  const n = raw.length;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  let pending_space = false;
  let wrote_any = false;
  while (true) {
    if (i < n) {
      const _tmp = i;
      const c = _tmp >>> 0 < raw.length ? raw.charCodeAt(_tmp) : $oob();
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(c)) {
        if (wrote_any) {
          pending_space = true;
        }
        i = i + 1 | 0;
      } else {
        if (c === 96) {
          if (pending_space) {
            _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
            pending_space = false;
          }
          while (true) {
            let _tmp$2;
            if (i < n) {
              const _tmp$3 = i;
              _tmp$2 = (_tmp$3 >>> 0 < raw.length ? raw.charCodeAt(_tmp$3) : $oob()) === 96;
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
          _M0IPB13StringBuilderPB6Logger11write__char(sb, 39);
          wrote_any = true;
        } else {
          if (pending_space) {
            _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
            pending_space = false;
          }
          const start = i;
          i = i + 1 | 0;
          while (true) {
            if (i < n) {
              const _tmp$2 = i;
              const nc = _tmp$2 >>> 0 < raw.length ? raw.charCodeAt(_tmp$2) : $oob();
              if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16is__js__ws__code(nc) || nc === 96) {
                break;
              }
              i = i + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const _p = raw.substring(start, i);
          sb.val = `${sb.val}${_p}`;
          wrote_any = true;
        }
      }
      continue;
    } else {
      break;
    }
  }
  const collapsed = sb.val;
  if (collapsed.length <= 240) {
    return collapsed;
  }
  return `${_M0FP37xmatrix13protocol__mbt17page__diff__cards17trim__js__ws__end(collapsed.substring(0, 239))}…`;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__anchor__range__str(value) {
  const colon = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(value, 58, 0);
  if (colon <= 0 || (colon + 1 | 0) >= value.length) {
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__anchor__range__strN5tupleS7428;
  }
  const left = value.substring(0, colon);
  const right = value.substring(colon + 1 | 0, value.length);
  _L: {
    const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards31parse__non__neg__safe__int__str(left);
    const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards31parse__non__neg__safe__int__str(right);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _s = _Some;
      if (_bind$2 === undefined) {
        break _L;
      } else {
        const _Some$2 = _bind$2;
        const _e = _Some$2;
        return _e > _s ? { _0: true, _1: _s, _2: _e } : _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__anchor__range__strN5tupleS7430;
      }
    }
  }
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__anchor__range__strN5tupleS7429;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards34parse__inline__comment__block__mbt(body) {
  if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(body, "```comment", 0)) {
    return undefined;
  }
  const n = body.length;
  let pos = 10;
  while (true) {
    let _tmp;
    if (pos < n) {
      let _tmp$2;
      const _tmp$3 = pos;
      if ((_tmp$3 >>> 0 < body.length ? body.charCodeAt(_tmp$3) : $oob()) === 32) {
        _tmp$2 = true;
      } else {
        const _tmp$4 = pos;
        _tmp$2 = (_tmp$4 >>> 0 < body.length ? body.charCodeAt(_tmp$4) : $oob()) === 9;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      pos = pos + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp;
  if (pos < n) {
    const _tmp$2 = pos;
    _tmp = (_tmp$2 >>> 0 < body.length ? body.charCodeAt(_tmp$2) : $oob()) === 13;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    pos = pos + 1 | 0;
  }
  let _tmp$2;
  if (pos >= n) {
    _tmp$2 = true;
  } else {
    const _tmp$3 = pos;
    _tmp$2 = (_tmp$3 >>> 0 < body.length ? body.charCodeAt(_tmp$3) : $oob()) !== 10;
  }
  if (_tmp$2) {
    return undefined;
  }
  const header_start = pos + 1 | 0;
  let scan = header_start;
  let header_end = -1;
  let after_fence = -1;
  while (true) {
    if (scan <= n) {
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards16starts__with__at(body, "```", scan) && scan > header_start) {
        const prev_nl = scan - 1 | 0;
        if ((prev_nl >>> 0 < body.length ? body.charCodeAt(prev_nl) : $oob()) === 10) {
          let t = scan + 3 | 0;
          while (true) {
            let _tmp$3;
            if (t < n) {
              let _tmp$4;
              const _tmp$5 = t;
              if ((_tmp$5 >>> 0 < body.length ? body.charCodeAt(_tmp$5) : $oob()) === 32) {
                _tmp$4 = true;
              } else {
                const _tmp$6 = t;
                _tmp$4 = (_tmp$6 >>> 0 < body.length ? body.charCodeAt(_tmp$6) : $oob()) === 9;
              }
              _tmp$3 = _tmp$4;
            } else {
              _tmp$3 = false;
            }
            if (_tmp$3) {
              t = t + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          let valid_end;
          if (t === n) {
            after_fence = n;
            valid_end = true;
          } else {
            const _tmp$3 = t;
            if ((_tmp$3 >>> 0 < body.length ? body.charCodeAt(_tmp$3) : $oob()) === 10) {
              after_fence = t + 1 | 0;
              valid_end = true;
            } else {
              let _tmp$4;
              const _tmp$5 = t;
              if ((_tmp$5 >>> 0 < body.length ? body.charCodeAt(_tmp$5) : $oob()) === 13) {
                let _tmp$6;
                if ((t + 1 | 0) < n) {
                  const _tmp$7 = t + 1 | 0;
                  _tmp$6 = (_tmp$7 >>> 0 < body.length ? body.charCodeAt(_tmp$7) : $oob()) === 10;
                } else {
                  _tmp$6 = false;
                }
                _tmp$4 = _tmp$6;
              } else {
                _tmp$4 = false;
              }
              if (_tmp$4) {
                after_fence = t + 2 | 0;
                valid_end = true;
              } else {
                valid_end = false;
              }
            }
          }
          if (valid_end) {
            let _tmp$3;
            let _tmp$4;
            if (prev_nl > header_start) {
              const _tmp$5 = prev_nl - 1 | 0;
              _tmp$4 = (_tmp$5 >>> 0 < body.length ? body.charCodeAt(_tmp$5) : $oob()) === 13;
            } else {
              _tmp$4 = false;
            }
            if (_tmp$4) {
              _tmp$3 = prev_nl - 1 | 0;
            } else {
              _tmp$3 = prev_nl;
            }
            header_end = _tmp$3;
            break;
          }
        }
      }
      const next_nl = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(body, 10, scan);
      if (next_nl < 0) {
        break;
      }
      scan = next_nl + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (header_end < 0) {
    return undefined;
  }
  const header_text = body.substring(header_start, header_end);
  let target_message_id = "";
  let quote = "";
  let has_range = false;
  let range_start = 0;
  let range_end = 0;
  let status = "open";
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards18split__lines__crlf(header_text);
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$2) {
      const raw_line = _bind$3[_];
      _L: {
        const colon = _M0FP37xmatrix13protocol__mbt17page__diff__cards21index__of__code__unit(raw_line, 58, 0);
        if (colon <= 0) {
          break _L;
        }
        const key = _M0FP37xmatrix13protocol__mbt17page__diff__cards14to__lower__str(_M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(raw_line.substring(0, colon)));
        const value = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(raw_line.substring(colon + 1 | 0, raw_line.length));
        if (key === "target") {
          target_message_id = value;
        } else {
          if (key === "quote") {
            quote = value;
          } else {
            if (key === "range") {
              const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__anchor__range__str(value);
              const _ok = _bind$4._0;
              const _s = _bind$4._1;
              const _e = _bind$4._2;
              has_range = _ok;
              range_start = _s;
              range_end = _e;
            } else {
              if (key === "status" && (value === "open" || (value === "resolving" || value === "resolved"))) {
                status = value;
              }
            }
          }
        }
        break _L;
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (target_message_id.length === 0) {
    return undefined;
  }
  let c_start = after_fence;
  let _tmp$4;
  if (c_start < n) {
    let _tmp$5;
    const _tmp$6 = c_start;
    if ((_tmp$6 >>> 0 < body.length ? body.charCodeAt(_tmp$6) : $oob()) === 13) {
      let _tmp$7;
      if ((c_start + 1 | 0) < n) {
        const _tmp$8 = c_start + 1 | 0;
        _tmp$7 = (_tmp$8 >>> 0 < body.length ? body.charCodeAt(_tmp$8) : $oob()) === 10;
      } else {
        _tmp$7 = false;
      }
      _tmp$5 = _tmp$7;
    } else {
      _tmp$5 = false;
    }
    _tmp$4 = _tmp$5;
  } else {
    _tmp$4 = false;
  }
  if (_tmp$4) {
    c_start = c_start + 2 | 0;
  }
  while (true) {
    let _tmp$5;
    if (c_start < n) {
      const _tmp$6 = c_start;
      _tmp$5 = (_tmp$6 >>> 0 < body.length ? body.charCodeAt(_tmp$6) : $oob()) === 10;
    } else {
      _tmp$5 = false;
    }
    if (_tmp$5) {
      c_start = c_start + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const content = body.substring(c_start, n);
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards22RawParsedInlineComment(target_message_id, quote, has_range, range_start, range_end, status, content);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards35format__inline__comment__block__mbt(target_message_id, quote, has_range, range_start, range_end, status, content) {
  const target = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(target_message_id);
  const clean_quote = quote.length > 0 ? _M0FP37xmatrix13protocol__mbt17page__diff__cards37sanitize__inline__comment__quote__mbt(quote) : "";
  const eff_status = status.length > 0 ? status : "open";
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _p = "```comment\ntarget: ";
  sb.val = `${sb.val}${_p}`;
  sb.val = `${sb.val}${target}`;
  if (clean_quote.length > 0) {
    const _p$2 = "\nquote: ";
    sb.val = `${sb.val}${_p$2}`;
    sb.val = `${sb.val}${clean_quote}`;
  }
  if (has_range && range_end > range_start) {
    const _p$2 = "\nrange: ";
    sb.val = `${sb.val}${_p$2}`;
    const _p$3 = _M0MPC13int3Int18to__string_2einner(range_start, 10);
    sb.val = `${sb.val}${_p$3}`;
    _M0IPB13StringBuilderPB6Logger11write__char(sb, 58);
    const _p$4 = _M0MPC13int3Int18to__string_2einner(range_end, 10);
    sb.val = `${sb.val}${_p$4}`;
  }
  if (eff_status === "resolving" || eff_status === "resolved") {
    const _p$2 = "\nstatus: ";
    sb.val = `${sb.val}${_p$2}`;
    sb.val = `${sb.val}${eff_status}`;
  }
  const _p$2 = "\n```";
  sb.val = `${sb.val}${_p$2}`;
  const body = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(content);
  if (body.length > 0) {
    _M0IPB13StringBuilderPB6Logger11write__char(sb, 10);
    sb.val = `${sb.val}${body}`;
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards34with__inline__comment__status__mbt(raw_body, status) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards34parse__inline__comment__block__mbt(raw_body);
  if (_bind === undefined) {
    return raw_body;
  } else {
    const _Some = _bind;
    const _p = _Some;
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards35format__inline__comment__block__mbt(_p.target_message_id, _p.quote, _p.has_range, _p.range_start, _p.range_end, status, _p.content);
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards34with__inline__comment__anchor__mbt(raw_body, has_quote, quote, has_range, range_start, range_end, clear_range) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards34parse__inline__comment__block__mbt(raw_body);
  if (_bind === undefined) {
    return raw_body;
  } else {
    const _Some = _bind;
    const _p = _Some;
    const next_quote = has_quote ? quote : _p.quote;
    let next_has_range;
    let next_start;
    let next_end;
    _L: {
      if (clear_range) {
        next_has_range = false;
        next_start = 0;
        next_end = 0;
        break _L;
      } else {
        if (has_range) {
          next_has_range = true;
          next_start = range_start;
          next_end = range_end;
          break _L;
        } else {
          next_has_range = _p.has_range;
          next_start = _p.range_start;
          next_end = _p.range_end;
          break _L;
        }
      }
    }
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards35format__inline__comment__block__mbt(_p.target_message_id, next_quote, next_has_range, next_start, next_end, _p.status, _p.content);
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards35prepare__comment__reply__order__mbt(a_id, a_writing, a_has_seq, a_seq, a_has_time, a_time_ms, b_id, b_writing, b_has_seq, b_seq, b_has_time, b_time_ms) {
  const eff_a_seq = !a_writing && (a_has_seq && a_seq > 0);
  const eff_b_seq = !b_writing && (b_has_seq && b_seq > 0);
  const id_cmp = _M0IP016_24default__implPB7Compare2ltGsE(a_id, b_id) ? -1 : _M0IP016_24default__implPB7Compare2gtGsE(a_id, b_id) ? 1 : 0;
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards25RawCommentReplyOrderInput(eff_a_seq, eff_a_seq ? a_seq : 0, a_has_time, a_has_time ? a_time_ms : 0, eff_b_seq, eff_b_seq ? b_seq : 0, b_has_time, b_has_time ? b_time_ms : 0, id_cmp);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards24opt__trimmed__str__field(obj, key, max_len) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
  if (_bind === undefined) {
    return { _0: true, _1: undefined };
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 0) {
      return { _0: true, _1: undefined };
    } else {
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__sentinel__undefined(_x)) {
        return { _0: true, _1: undefined };
      } else {
        if (_x.$tag === 4) {
          const _String = _x;
          const _s = _String._0;
          const trimmed = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(_s);
          return trimmed.length === 0 ? { _0: true, _1: undefined } : trimmed.length > max_len ? { _0: false, _1: undefined } : { _0: true, _1: trimmed };
        } else {
          return { _0: false, _1: undefined };
        }
      }
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards20opt__raw__str__field(obj, key, max_len) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
  if (_bind === undefined) {
    return { _0: true, _1: undefined };
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 0) {
      return { _0: true, _1: undefined };
    } else {
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__sentinel__undefined(_x)) {
        return { _0: true, _1: undefined };
      } else {
        if (_x.$tag === 4) {
          const _String = _x;
          const _s = _String._0;
          return _s.length === 0 ? { _0: true, _1: undefined } : _s.length > max_len ? { _0: false, _1: undefined } : { _0: true, _1: _s };
        } else {
          return { _0: false, _1: undefined };
        }
      }
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards16opt__bool__field(obj, key) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, key);
  if (_bind === undefined) {
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards16opt__bool__fieldN5tupleS7545;
  } else {
    const _Some = _bind;
    const _v = _Some;
    if (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__sentinel__undefined(_v)) {
      return _M0FP37xmatrix13protocol__mbt17page__diff__cards16opt__bool__fieldN5tupleS7546;
    } else {
      switch (_v.$tag) {
        case 2: {
          return _M0FP37xmatrix13protocol__mbt17page__diff__cards16opt__bool__fieldN5tupleS7547;
        }
        case 1: {
          return _M0FP37xmatrix13protocol__mbt17page__diff__cards16opt__bool__fieldN5tupleS7548;
        }
        default: {
          return _M0FP37xmatrix13protocol__mbt17page__diff__cards16opt__bool__fieldN5tupleS7549;
        }
      }
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23append__delivery__flags(obj, out) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards16opt__bool__field(obj, "launch");
  const _ok_l = _bind._0;
  const _launch = _bind._1;
  if (!_ok_l) {
    return false;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16opt__bool__field(obj, "wait");
  const _ok_w = _bind$2._0;
  const _wait = _bind$2._1;
  if (!_ok_w) {
    return false;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards24opt__trimmed__str__field(obj, "finalForExecutionId", 200);
  const _ok_f = _bind$3._0;
  const _final_exec = _bind$3._1;
  if (!_ok_f) {
    return false;
  }
  if (_launch === 1) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "launch", _M0DTPC14json4Json5False__);
  } else {
    if (_launch === 2) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "launch", _M0DTPC14json4Json4True__);
    }
  }
  if (_wait === 1) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "wait", _M0DTPC14json4Json5False__);
  } else {
    if (_wait === 2) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "wait", _M0DTPC14json4Json4True__);
    }
  }
  if (_final_exec === undefined) {
  } else {
    const _Some = _final_exec;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "finalForExecutionId", new _M0DTPC14json4Json6String(_s));
  }
  return true;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards59parse__channel__inline__comment__create__request__json__mbt(raw_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__sentinel__envelope(raw_json);
  let root;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(root);
  let obj;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    obj = _Some;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards24opt__trimmed__str__field(obj, "body", 16000);
  const _ok_b = _bind$3._0;
  const _body_opt = _bind$3._1;
  let body;
  _L: {
    _L$2: {
      if (_ok_b === true) {
        if (_body_opt === undefined) {
          break _L$2;
        } else {
          const _Some = _body_opt;
          body = _Some;
        }
      } else {
        break _L$2;
      }
      break _L;
    }
    return undefined;
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards24opt__trimmed__str__field(obj, "targetMessageId", 200);
  const _ok_t = _bind$4._0;
  const _target_opt = _bind$4._1;
  if (!_ok_t) {
    return undefined;
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt17page__diff__cards20opt__raw__str__field(obj, "quote", 960);
  const _ok_q = _bind$5._0;
  const _quote_opt = _bind$5._1;
  let quote;
  _L$2: {
    _L$3: {
      if (_ok_q === true) {
        if (_quote_opt === undefined) {
          break _L$3;
        } else {
          const _Some = _quote_opt;
          const _q = _Some;
          if (_M0FP37xmatrix13protocol__mbt17page__diff__cards9is__blank(_q)) {
            return undefined;
          } else {
            quote = _q;
          }
        }
      } else {
        break _L$3;
      }
      break _L$2;
    }
    return undefined;
  }
  const _bind$6 = _M0FP37xmatrix13protocol__mbt17page__diff__cards20opt__raw__str__field(obj, "contextBefore", 400);
  const _ok_cb = _bind$6._0;
  const _ctx_before = _bind$6._1;
  if (!_ok_cb) {
    return undefined;
  }
  const _bind$7 = _M0FP37xmatrix13protocol__mbt17page__diff__cards20opt__raw__str__field(obj, "contextAfter", 400);
  const _ok_ca = _bind$7._0;
  const _ctx_after = _bind$7._1;
  if (!_ok_ca) {
    return undefined;
  }
  const _bind$8 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
  if (_target_opt === undefined) {
  } else {
    const _Some = _target_opt;
    const _t = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "targetMessageId", new _M0DTPC14json4Json6String(_t));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "quote", new _M0DTPC14json4Json6String(quote));
  if (_ctx_before === undefined) {
  } else {
    const _Some = _ctx_before;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "contextBefore", new _M0DTPC14json4Json6String(_s));
  }
  if (_ctx_after === undefined) {
  } else {
    const _Some = _ctx_after;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "contextAfter", new _M0DTPC14json4Json6String(_s));
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "body", new _M0DTPC14json4Json6String(body));
  if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards23append__delivery__flags(obj, out)) {
    return undefined;
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards58parse__channel__inline__comment__reply__request__json__mbt(raw_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__sentinel__envelope(raw_json);
  let root;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(root);
  let obj;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    obj = _Some;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards24opt__trimmed__str__field(obj, "body", 16000);
  const _ok_b = _bind$3._0;
  const _body_opt = _bind$3._1;
  let body;
  _L: {
    _L$2: {
      if (_ok_b === true) {
        if (_body_opt === undefined) {
          break _L$2;
        } else {
          const _Some = _body_opt;
          body = _Some;
        }
      } else {
        break _L$2;
      }
      break _L;
    }
    return undefined;
  }
  const _bind$4 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "body", new _M0DTPC14json4Json6String(body));
  if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards23append__delivery__flags(obj, out)) {
    return undefined;
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards59parse__channel__inline__comment__update__request__json__mbt(raw_json) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__sentinel__envelope(raw_json);
  let root;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    root = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(root);
  let obj;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    obj = _Some;
  }
  let status;
  _L: {
    _L$2: {
      const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(obj, "status");
      if (_bind$3 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _s = _String._0;
          if (_s === "open" || (_s === "resolving" || _s === "resolved")) {
            status = _s;
          } else {
            return undefined;
          }
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return undefined;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards24opt__trimmed__str__field(obj, "note", 16000);
  const _ok_n = _bind$3._0;
  const _note_opt = _bind$3._1;
  if (!_ok_n) {
    return undefined;
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards24opt__trimmed__str__field(obj, "finalForExecutionId", 200);
  const _ok_f = _bind$4._0;
  const _final_opt = _bind$4._1;
  if (!_ok_f) {
    return undefined;
  }
  const _bind$5 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", new _M0DTPC14json4Json6String(status));
  if (_note_opt === undefined) {
  } else {
    const _Some = _note_opt;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "note", new _M0DTPC14json4Json6String(_s));
  }
  if (_final_opt === undefined) {
  } else {
    const _Some = _final_opt;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "finalForExecutionId", new _M0DTPC14json4Json6String(_s));
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards24candidate__mention__name(c) {
  const raw = c.label.length > 0 ? c.label : c.agent_name;
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(raw);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards31filter__addressable__candidates(candidates, exclude_instance_id) {
  const excluded = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(exclude_instance_id);
  const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards20RawResolverCandidateE([], 0);
  const _bind = candidates.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const inst = candidates[_];
      _L: {
        if (excluded.length > 0 && inst.id === excluded) {
          break _L;
        }
        if (inst.is_addressable && _M0FP37xmatrix13protocol__mbt17page__diff__cards24candidate__mention__name(inst).length > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, inst);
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
function _M0FP37xmatrix13protocol__mbt17page__diff__cards24match__author__candidate(sender_kind, sender_instance_id, author, addressable) {
  const inst_id = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(sender_instance_id);
  if (inst_id.length > 0) {
    const _bind = addressable.len;
    const _bind$2 = addressable.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const c = _bind$2[_];
        if (c.id.length > 0 && c.id === inst_id) {
          return _M0FP37xmatrix13protocol__mbt17page__diff__cards24candidate__mention__name(c);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const trimmed_author = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(author);
  if (sender_kind === "agent" && trimmed_author.length > 0) {
    const author_lower = _M0FP37xmatrix13protocol__mbt17page__diff__cards14to__lower__str(trimmed_author);
    const _bind = addressable.len;
    const _bind$2 = addressable.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const c = _bind$2[_];
        const name = _M0FP37xmatrix13protocol__mbt17page__diff__cards24candidate__mention__name(c);
        if (_M0FP37xmatrix13protocol__mbt17page__diff__cards14to__lower__str(name) === author_lower) {
          return name;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23pick__best__addressable(addressable) {
  if (addressable.len === 0) {
    return undefined;
  }
  const _bind = addressable.len;
  const _bind$2 = addressable.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const c = _bind$2[_];
      if (c.status === "idle" || c.status === "online") {
        return _M0FP37xmatrix13protocol__mbt17page__diff__cards24candidate__mention__name(c);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = addressable.len;
  const _bind$4 = addressable.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const c = _bind$4[_];
      if (c.is_live) {
        return _M0FP37xmatrix13protocol__mbt17page__diff__cards24candidate__mention__name(c);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (0 >= addressable.len) {
    $panic();
  }
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards24candidate__mention__name(addressable.buf[0]);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards37select__comment__resolver__agent__mbt(candidates, thread_messages, has_target, target_sender_kind, target_sender_instance_id, target_author, exclude_instance_id) {
  const addressable = _M0FP37xmatrix13protocol__mbt17page__diff__cards31filter__addressable__candidates(candidates, exclude_instance_id);
  if (addressable.len === 0) {
    return undefined;
  }
  let i = thread_messages.length - 1 | 0;
  while (true) {
    if (i >= 0) {
      const _tmp = i;
      const m = _tmp >>> 0 < thread_messages.length ? thread_messages[_tmp] : $oob();
      const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards24match__author__candidate(m.sender_kind, m.sender_instance_id, m.author, addressable);
      if (_bind === undefined) {
      } else {
        const _Some = _bind;
        const _name = _Some;
        return _name;
      }
      i = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (has_target) {
    const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards24match__author__candidate(target_sender_kind, target_sender_instance_id, target_author, addressable);
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _name = _Some;
      return _name;
    }
  }
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards23pick__best__addressable(addressable);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards39select__page__discussion__resolver__mbt(candidates, listed, exclude_instance_id) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards23pick__best__addressable(_M0FP37xmatrix13protocol__mbt17page__diff__cards31filter__addressable__candidates(candidates, exclude_instance_id));
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _name = _Some;
    return _name;
  }
  const non_empty = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards14RawListedAgentE([], 0);
  const _bind$2 = listed.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const a = listed[_];
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(a.name).length > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(non_empty, a);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = non_empty.len;
  const _bind$4 = non_empty.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const a = _bind$4[_];
      if (a.status === "idle" || a.status === "online") {
        return _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(a.name);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$5 = non_empty.len;
  const _bind$6 = non_empty.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$5) {
      const a = _bind$6[_];
      if (a.is_live) {
        return _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(a.name);
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25strip__leading__at__signs(s) {
  const trimmed = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(s);
  const n = trimmed.length;
  let i = 0;
  while (true) {
    if (i < n) {
      const _tmp = i;
      const c = _tmp >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp) : $oob();
      if (c === 64 || c === 65312) {
        i = i + 1 | 0;
      } else {
        break;
      }
      continue;
    } else {
      break;
    }
  }
  return trimmed.substring(i, n);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards30format__resolver__mention__str(resolver_agent_name) {
  const cleaned = _M0FP37xmatrix13protocol__mbt17page__diff__cards25strip__leading__at__signs(resolver_agent_name);
  return cleaned.length > 0 ? `@${cleaned}` : "@auto";
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards26format__quote__suffix__str(raw_quote, sanitize) {
  if (raw_quote.length === 0) {
    return "";
  }
  const text = sanitize ? _M0FP37xmatrix13protocol__mbt17page__diff__cards37sanitize__inline__comment__quote__mbt(raw_quote) : _M0FP37xmatrix13protocol__mbt17page__diff__cards23collapse__ws__and__trim(raw_quote);
  return text.length > 0 ? `（围绕「${text}」）` : "";
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards40append__optional__crystallize__note__str(base, note) {
  const trimmed = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(note);
  return trimmed.length > 0 ? `${base}\n\n补充说明：${trimmed}` : base;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards47format__channel__comment__resolve__message__mbt(comment_message_id, target_message_id, quote, resolver_agent_name, note) {
  const target_id = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(target_message_id);
  const target_part = target_id.length > 0 ? `原块 \`${target_id}\`` : "原段正文";
  const cid = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(comment_message_id);
  const base = `${_M0FP37xmatrix13protocol__mbt17page__diff__cards30format__resolver__mention__str(resolver_agent_name)} 发起解决：请总结这条评论讨论${_M0FP37xmatrix13protocol__mbt17page__diff__cards26format__quote__suffix__str(quote, true)}，将结论结晶写入相关页面（如有）并按需更新${target_part}，并在原评论串 \`${cid}\` 回复说明改动位置（如有改动可附 \`#doc:<id>\` / \`#section:<slug>\` / \`page:<id>#<section>\` 引用），完成后将评论块 \`${cid}\` 标记为 \`status: resolved\`。`;
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards40append__optional__crystallize__note__str(base, note);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards44format__page__comment__resolve__message__mbt(page_id, block_id, quote, comment_id, body, reply_authors, reply_bodies, resolver_agent_name, note) {
  const target_ref = _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__ref__token__internal(page_id, block_id);
  const header = `${_M0FP37xmatrix13protocol__mbt17page__diff__cards30format__resolver__mention__str(resolver_agent_name)} 发起解决：请结合这条页面原位评论${_M0FP37xmatrix13protocol__mbt17page__diff__cards26format__quote__suffix__str(quote, false)}「${_M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(body)}」将结论结晶写入 ${target_ref}，并在原评论串回复说明改动位置，写完后将该评论标记为已解决（comment: ${_M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(comment_id)}）。`;
  const _p = reply_authors.length;
  const _p$2 = reply_bodies.length;
  const n = _p < _p$2 ? _p : _p$2;
  let with_replies;
  if (n > 0) {
    const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    sb.val = `${sb.val}${header}`;
    const _p$3 = "\n\n原位回复：";
    sb.val = `${sb.val}${_p$3}`;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < n) {
        const _p$4 = "\n- ";
        sb.val = `${sb.val}${_p$4}`;
        const _p$5 = i >>> 0 < reply_authors.length ? reply_authors[i] : $oob();
        sb.val = `${sb.val}${_p$5}`;
        const _p$6 = ": ";
        sb.val = `${sb.val}${_p$6}`;
        const _p$7 = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(i >>> 0 < reply_bodies.length ? reply_bodies[i] : $oob());
        sb.val = `${sb.val}${_p$7}`;
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    with_replies = sb.val;
  } else {
    with_replies = header;
  }
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards40append__optional__crystallize__note__str(with_replies, note);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards47format__page__discussion__resolve__message__mbt(page_id, block_id, quote, link_id, resolver_agent_name, note) {
  const page_ref = _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__ref__token__internal(page_id, block_id);
  const base = `${_M0FP37xmatrix13protocol__mbt17page__diff__cards30format__resolver__mention__str(resolver_agent_name)} 发起解决：请总结这段讨论${_M0FP37xmatrix13protocol__mbt17page__diff__cards26format__quote__suffix__str(quote, false)}，将结论结晶写入 ${page_ref}，写完后标记该讨论已解决（link: ${_M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(link_id)}）。`;
  return _M0FP37xmatrix13protocol__mbt17page__diff__cards40append__optional__crystallize__note__str(base, note);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards35is__valid__crystallize__target__str(s) {
  const n = s.length;
  if (n === 0 || n > 120) {
    return false;
  }
  let i = 0;
  while (true) {
    if (i < n) {
      const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards17next__code__point(s, i);
      const _cp = _bind._0;
      const _step = _bind._1;
      const ok = _M0FP37xmatrix13protocol__mbt17page__diff__cards23is__unicode__letter__cp(_cp) || (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__unicode__number__cp(_cp) || (_cp === 95 || (_cp === 46 || (_cp === 58 || _cp === 45))));
      if (!ok) {
        return false;
      }
      i = i + _step | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards34classify__crystallize__target__mbt(has_raw, raw_to) {
  if (!has_raw || _M0FP37xmatrix13protocol__mbt17page__diff__cards9is__blank(raw_to)) {
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards30RawClassifiedCrystallizeTarget(true, "auto_delegate", undefined, false, "");
  }
  const normalized = _M0FP37xmatrix13protocol__mbt17page__diff__cards25strip__leading__at__signs(raw_to);
  if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards35is__valid__crystallize__target__str(normalized)) {
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards30RawClassifiedCrystallizeTarget(false, "", undefined, false, "Invalid crystallize target; pass @agent:instance, @auto, or self.");
  }
  const lowered = _M0FP37xmatrix13protocol__mbt17page__diff__cards14to__lower__str(normalized);
  if (lowered === "self") {
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards30RawClassifiedCrystallizeTarget(true, "self_crystallize", undefined, false, "");
  }
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards30RawClassifiedCrystallizeTarget(true, "explicit_target", normalized, lowered === "auto", "");
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards38parse__crystallize__request__json__mbt(raw_json, disallow_self, allow_channel_id) {
  const _bind = _M0FP37xmatrix13protocol__mbt17page__diff__cards25parse__sentinel__envelope(raw_json);
  let root;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    root = _Some;
  }
  _L: {
    _L$2: {
      if (root.$tag === 0) {
        break _L$2;
      } else {
        if (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__sentinel__undefined(root)) {
          break _L$2;
        }
      }
      break _L;
    }
    return _M0FP37xmatrix13protocol__mbt17page__diff__cards38parse__crystallize__request__json__mbtN6constrS7783;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt17page__diff__cards16json__plain__obj(root);
  let obj;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    obj = _Some;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt17page__diff__cards24opt__trimmed__str__field(obj, "to", 128);
  const _ok_to = _bind$3._0;
  const _to_opt = _bind$3._1;
  if (!_ok_to) {
    return undefined;
  }
  if (_to_opt === undefined) {
  } else {
    const _Some = _to_opt;
    const _to_val = _Some;
    const cls = _M0FP37xmatrix13protocol__mbt17page__diff__cards34classify__crystallize__target__mbt(true, _to_val);
    if (!cls.ok) {
      return undefined;
    }
    if (disallow_self && cls.mode === "self_crystallize") {
      return undefined;
    }
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards24opt__trimmed__str__field(obj, "note", 16000);
  const _ok_note = _bind$4._0;
  const _note_opt = _bind$4._1;
  if (!_ok_note) {
    return undefined;
  }
  const _bind$5 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  if (_to_opt === undefined) {
  } else {
    const _Some = _to_opt;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "to", new _M0DTPC14json4Json6String(_s));
  }
  if (_note_opt === undefined) {
  } else {
    const _Some = _note_opt;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "note", new _M0DTPC14json4Json6String(_s));
  }
  if (!_M0FP37xmatrix13protocol__mbt17page__diff__cards23append__delivery__flags(obj, out)) {
    return undefined;
  }
  if (allow_channel_id) {
    const _bind$6 = _M0FP37xmatrix13protocol__mbt17page__diff__cards24opt__trimmed__str__field(obj, "channelId", 200);
    const _ok_ch = _bind$6._0;
    const _ch_opt = _bind$6._1;
    if (!_ok_ch) {
      return undefined;
    }
    if (_ch_opt === undefined) {
    } else {
      const _Some = _ch_opt;
      const _s = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", new _M0DTPC14json4Json6String(_s));
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards23is__foldable__pr__event(ev) {
  return ev === "status" || (ev === "subscribed" || (ev === "ci_passed" || (ev === "ci_failed" || (ev === "merged" || ev === "closed"))));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards52visible__owned__private__connector__result__ids__mbt(messages, owner_user_id, has_max_ids, max_ids) {
  if (owner_user_id.length === 0 || (messages.length === 0 || has_max_ids && max_ids <= 0)) {
    const _bind = [];
    return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(_bind, 0, 0));
  }
  const _bind = [];
  const active_command_ids = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const visible_ids = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = [];
  const seen_visible = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < messages.length) {
      _L: {
        const msg = i >>> 0 < messages.length ? messages[i] : $oob();
        const id = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(msg.message_id);
        let _tmp$2;
        if (id.length > 0) {
          let _tmp$3;
          const _p = msg.sender_kind;
          const _p$2 = "app";
          if (!(_p === _p$2)) {
            _tmp$3 = !msg.recalled && (!msg.edited && msg.has_connector_invocation);
          } else {
            _tmp$3 = false;
          }
          _tmp$2 = _tmp$3;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          _M0MPB3Map3setGsbE(active_command_ids, id, true);
        }
        let _tmp$3;
        if (id.length === 0) {
          _tmp$3 = true;
        } else {
          let _tmp$4;
          const _p = msg.sender_kind;
          const _p$2 = "app";
          if (!(_p === _p$2)) {
            _tmp$4 = true;
          } else {
            let _tmp$5;
            if (msg.recalled) {
              _tmp$5 = true;
            } else {
              let _tmp$6;
              const _p$3 = msg.private_result_owner;
              if (!(_p$3 === owner_user_id)) {
                _tmp$6 = true;
              } else {
                _tmp$6 = _M0MPB3Map8containsGsbE(seen_visible, id);
              }
              _tmp$5 = _tmp$6;
            }
            _tmp$4 = _tmp$5;
          }
          _tmp$3 = _tmp$4;
        }
        if (_tmp$3) {
          break _L;
        }
        const reply_to = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(msg.reply_to_id);
        const absorbed = reply_to.length > 0 && (_M0MPB3Map8containsGsbE(active_command_ids, reply_to) && (msg.is_system_fact && (msg.has_connector_receipt && !msg.has_receipt_fixes)));
        if (absorbed) {
          break _L;
        }
        _M0MPB3Map3setGsbE(seen_visible, id, true);
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(visible_ids, id);
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (has_max_ids && visible_ids.len > max_ids) {
    const start = visible_ids.len - max_ids | 0;
    const out = new _M0TPB5ArrayGsE([], 0);
    let _tmp$2 = start;
    while (true) {
      const i = _tmp$2;
      if (i < visible_ids.len) {
        if (i < 0 || i >= visible_ids.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out, visible_ids.buf[i]);
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGsE(visible_ids.buf, 0, visible_ids.len));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards15actor__key__mbt(sender_kind, identity_id, instance_id) {
  if (identity_id.length === 0) {
    return undefined;
  }
  if (sender_kind === "agent") {
    return `${identity_id}#${instance_id}`;
  } else {
    const kind_label = sender_kind.length > 0 ? sender_kind : "user";
    return `${kind_label}:${identity_id}`;
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards22explicit__subject__mbt(activity_subject, meta_subject, after_id, parent_id) {
  const act_s = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(activity_subject);
  if (act_s.length > 0) {
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawExplicitSubject(act_s, true);
  }
  const meta_s = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(meta_subject);
  if (meta_s.length > 0) {
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawExplicitSubject(meta_s, true);
  }
  const after_s = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(after_id);
  if (after_s.length > 0) {
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawExplicitSubject(after_s, false);
  }
  const parent_s = _M0FP37xmatrix13protocol__mbt17page__diff__cards12trim__js__ws(parent_id);
  if (parent_s.length > 0) {
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawExplicitSubject(parent_s, false);
  }
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards18RawExplicitSubject(undefined, false);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards37classify__foldable__history__row__mbt(input) {
  if (!input.is_document_block) {
    return "zero";
  }
  if (!input.recalled && input.activity_kind === "work") {
    return "work_trace";
  }
  if (!input.recalled && (input.sender_kind === "app" && (input.is_system_fact && (input.has_reply_to && (input.has_connector_receipt && !input.has_receipt_fixes))))) {
    return "zero";
  }
  if (!input.recalled) {
    if (input.activity_kind === "pull_request") {
      return "pr_activity";
    }
    if (input.sender_kind === "app") {
      if (_M0FP37xmatrix13protocol__mbt17page__diff__cards23is__foldable__pr__event(input.pr_fact_event)) {
        return "pr_activity";
      }
      if (input.has_workflow_run_fact) {
        return "pr_activity";
      }
    }
  }
  let _tmp;
  if (!input.recalled) {
    let _tmp$2;
    if (!input.edited) {
      let _tmp$3;
      const _p = input.sender_kind;
      const _p$2 = "app";
      if (!(_p === _p$2)) {
        _tmp$3 = !input.has_attachments && (!input.has_thread_replies && (!input.has_owned_connector_fixes && (!input.has_provenance && (!input.has_link_origin && (input.has_connector_invocation && (input.invocation_tail_blank || input.has_connector_result_visibility))))));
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
    return input.has_connector_result_visibility ? "readonly_connector_trace" : "connector_call";
  }
  return "block";
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25option__str__eq__nonempty(a, b) {
  if (a === undefined) {
    return false;
  } else {
    const _Some = a;
    const _x = _Some;
    if (b === undefined) {
      return false;
    } else {
      const _Some$2 = b;
      const _y = _Some$2;
      return _x.length > 0 && _x === _y;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25project__fold__slice__mbtN11flush__slipS7855(_env) {
  const in_slip = _env._2;
  const rows = _env._1;
  const slip_members = _env._0;
  if (!in_slip.val) {
    return undefined;
  }
  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(rows, new _M0TP37xmatrix13protocol__mbt17page__diff__cards16FoldProjectedRow(true, undefined, slip_members.val));
  in_slip.val = false;
  slip_members.val = new _M0TPB5ArrayGsE([], 0);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25project__fold__slice__mbtN17flush__connectorsS7856(_env) {
  const in_conn = _env._3;
  const conn_members = _env._2;
  const conn_actor = _env._1;
  const rows = _env._0;
  if (!in_conn.val) {
    return undefined;
  }
  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(rows, new _M0TP37xmatrix13protocol__mbt17page__diff__cards16FoldProjectedRow(false, conn_actor.val, conn_members.val));
  in_conn.val = false;
  conn_actor.val = undefined;
  conn_members.val = new _M0TPB5ArrayGsE([], 0);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25project__fold__slice__mbt(entries, start_index) {
  const rows = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards16FoldProjectedRowE([], 0);
  const pending = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards17FoldBufferedTraceE([], 0);
  const in_slip = new _M0TPB8MutLocalGbE(false);
  const slip_members = new _M0TPB8MutLocalGRPB5ArrayGsEE(new _M0TPB5ArrayGsE([], 0));
  const in_conn = new _M0TPB8MutLocalGbE(false);
  const conn_actor = new _M0TPB8MutLocalGOsE(undefined);
  const conn_members = new _M0TPB8MutLocalGRPB5ArrayGsEE(new _M0TPB5ArrayGsE([], 0));
  const _env = { _0: slip_members, _1: rows, _2: in_slip };
  const _env$2 = { _0: rows, _1: conn_actor, _2: conn_members, _3: in_conn };
  const start = start_index < 0 ? 0 : start_index;
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i < entries.length) {
      _L: {
        const entry = i >>> 0 < entries.length ? entries[i] : $oob();
        if (entry.kind === "zero") {
          break _L;
        }
        if (entry.kind === "work_trace") {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(pending, new _M0TP37xmatrix13protocol__mbt17page__diff__cards17FoldBufferedTrace("work", rows.len, entry));
          break _L;
        }
        if (entry.kind === "readonly_connector_trace") {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(pending, new _M0TP37xmatrix13protocol__mbt17page__diff__cards17FoldBufferedTrace("connector", rows.len, entry));
          break _L;
        }
        if (entry.kind === "connector_call") {
          _M0FP37xmatrix13protocol__mbt17page__diff__cards25project__fold__slice__mbtN11flush__slipS7855(_env);
          if (in_conn.val && !_M0FP37xmatrix13protocol__mbt17page__diff__cards25option__str__eq__nonempty(entry.actor, conn_actor.val)) {
            _M0FP37xmatrix13protocol__mbt17page__diff__cards25project__fold__slice__mbtN17flush__connectorsS7856(_env$2);
          }
          in_conn.val = true;
          conn_actor.val = entry.actor;
          const _bind = entry.message_id;
          if (_bind === undefined) {
          } else {
            const _Some = _bind;
            const _mid = _Some;
            if (_mid.length > 0) {
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(conn_members.val, _mid);
            }
          }
          break _L;
        }
        _M0FP37xmatrix13protocol__mbt17page__diff__cards25project__fold__slice__mbtN17flush__connectorsS7856(_env$2);
        if (entry.kind === "pr_activity") {
          in_slip.val = true;
          const _bind = entry.message_id;
          if (_bind === undefined) {
          } else {
            const _Some = _bind;
            const _mid = _Some;
            if (_mid.length > 0) {
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(slip_members.val, _mid);
            }
          }
          break _L;
        }
        _M0FP37xmatrix13protocol__mbt17page__diff__cards25project__fold__slice__mbtN11flush__slipS7855(_env);
        const mids = new _M0TPB5ArrayGsE([], 0);
        const _bind = entry.message_id;
        if (_bind === undefined) {
        } else {
          const _Some = _bind;
          const _mid = _Some;
          if (_mid.length > 0) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(mids, _mid);
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(rows, new _M0TP37xmatrix13protocol__mbt17page__diff__cards16FoldProjectedRow(false, entry.actor, mids));
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0FP37xmatrix13protocol__mbt17page__diff__cards25project__fold__slice__mbtN11flush__slipS7855(_env);
  _M0FP37xmatrix13protocol__mbt17page__diff__cards25project__fold__slice__mbtN17flush__connectorsS7856(_env$2);
  if (pending.len === 0) {
    const _tmp$2 = rows.len;
    const _bind = [];
    return new _M0TP37xmatrix13protocol__mbt17page__diff__cards22RawFoldSliceProjection(_tmp$2, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(_bind, 0, 0)));
  }
  const _bind = [];
  const host_by_msg = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < rows.len) {
      if (i < 0 || i >= rows.len) {
        $panic();
      }
      const _bind$2 = rows.buf[i].member_ids;
      const _bind$3 = _bind$2.len;
      const _bind$4 = _bind$2.buf;
      let _tmp$3 = 0;
      while (true) {
        const _ = _tmp$3;
        if (_ < _bind$3) {
          const mid = _bind$4[_];
          _M0MPB3Map3setGsiE(host_by_msg, mid, i);
          _tmp$3 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out_traces = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE([], 0);
  const _bind$2 = pending.len;
  const _bind$3 = pending.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$2) {
      const trace = _bind$3[_];
      const has_next = trace.host_index < rows.len;
      const has_prev = trace.host_index > 0;
      const trace_actor = trace.entry.actor;
      let has_explicit_subject = false;
      const _bind$4 = trace.entry.subject_id;
      if (_bind$4 === undefined) {
      } else {
        const _Some = _bind$4;
        const _sid = _Some;
        const _bind$5 = _M0MPB3Map3getGsiE(host_by_msg, _sid);
        if (_bind$5 === undefined) {
        } else {
          const _Some$2 = _bind$5;
          const _idx = _Some$2;
          if (_idx < 0 || _idx >= rows.len) {
            $panic();
          }
          const candidate = rows.buf[_idx];
          has_explicit_subject = trace.entry.subject_hard || (candidate.is_github_slip || _M0FP37xmatrix13protocol__mbt17page__diff__cards25option__str__eq__nonempty(trace_actor, candidate.actor));
        }
      }
      let has_next_same_actor;
      if (has_next) {
        let _tmp$4;
        const _bind$5 = trace.host_index;
        if (_bind$5 < 0 || _bind$5 >= rows.len) {
          $panic();
        }
        if (!rows.buf[_bind$5].is_github_slip) {
          const _bind$6 = trace.host_index;
          if (_bind$6 < 0 || _bind$6 >= rows.len) {
            $panic();
          }
          _tmp$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards25option__str__eq__nonempty(trace_actor, rows.buf[_bind$6].actor);
        } else {
          _tmp$4 = false;
        }
        has_next_same_actor = _tmp$4;
      } else {
        has_next_same_actor = false;
      }
      let has_next_fact;
      if (has_next) {
        const _bind$5 = trace.host_index;
        if (_bind$5 < 0 || _bind$5 >= rows.len) {
          $panic();
        }
        has_next_fact = rows.buf[_bind$5].is_github_slip;
      } else {
        has_next_fact = false;
      }
      let has_prev_same_actor;
      if (has_prev) {
        let _tmp$4;
        const _bind$5 = trace.host_index - 1 | 0;
        if (_bind$5 < 0 || _bind$5 >= rows.len) {
          $panic();
        }
        if (!rows.buf[_bind$5].is_github_slip) {
          const _bind$6 = trace.host_index - 1 | 0;
          if (_bind$6 < 0 || _bind$6 >= rows.len) {
            $panic();
          }
          _tmp$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards25option__str__eq__nonempty(trace_actor, rows.buf[_bind$6].actor);
        } else {
          _tmp$4 = false;
        }
        has_prev_same_actor = _tmp$4;
      } else {
        has_prev_same_actor = false;
      }
      let has_prev_fact;
      if (has_prev) {
        const _bind$5 = trace.host_index - 1 | 0;
        if (_bind$5 < 0 || _bind$5 >= rows.len) {
          $panic();
        }
        has_prev_fact = rows.buf[_bind$5].is_github_slip;
      } else {
        has_prev_fact = false;
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(out_traces, new _M0TP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTrace(trace.kind, trace.host_index, trace_actor, has_explicit_subject, has_next_same_actor, has_next_fact, has_prev_same_actor, has_prev_fact));
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards22RawFoldSliceProjection(rows.len, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE(out_traces.buf, 0, out_traces.len)));
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards31count__fold__visible__rows__mbt(base_row_count, pending_traces, is_unanchored) {
  const slot_order = new _M0TPB5ArrayGiE([], 0);
  const _bind = [];
  const buckets = _M0MPB3Map3MapGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(new _M0TPB9ArrayViewGUiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEEE(_bind, 0, 0), undefined);
  const _p = pending_traces.length;
  const _p$2 = is_unanchored.length;
  const n = _p < _p$2 ? _p : _p$2;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      _L: {
        if (!(i >>> 0 < is_unanchored.length ? is_unanchored[i] : $oob())) {
          break _L;
        }
        const tr = i >>> 0 < pending_traces.length ? pending_traces[i] : $oob();
        const _bind$2 = _M0MPB3Map3getGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(buckets, tr.host_index);
        if (_bind$2 === undefined) {
          _M0MPC15array5Array4pushGiE(slot_order, tr.host_index);
          _M0MPB3Map3setGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(buckets, tr.host_index, new _M0TPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceE([tr], 1));
        } else {
          const _Some = _bind$2;
          const _arr = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt17page__diff__cards8DiffWordE(_arr, tr);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let extra = 0;
  const _bind$2 = slot_order.len;
  const _bind$3 = slot_order.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$2) {
      const slot = _bind$3[_];
      const _bind$4 = _M0MPB3Map3getGiRPB5ArrayGRP37xmatrix13protocol__mbt17page__diff__cards19RawPendingFoldTraceEE(buckets, slot);
      if (_bind$4 === undefined) {
      } else {
        const _Some = _bind$4;
        const _traces = _Some;
        let active_kind = "";
        let active_actor = undefined;
        const _bind$5 = _traces.len;
        const _bind$6 = _traces.buf;
        let _tmp$3 = 0;
        while (true) {
          const _$2 = _tmp$3;
          if (_$2 < _bind$5) {
            const tr = _bind$6[_$2];
            let _tmp$4;
            const _p$3 = active_kind;
            const _p$4 = tr.trace_kind;
            if (!(_p$3 === _p$4)) {
              _tmp$4 = true;
            } else {
              _tmp$4 = !_M0FP37xmatrix13protocol__mbt17page__diff__cards25option__str__eq__nonempty(tr.actor, active_actor);
            }
            if (_tmp$4) {
              extra = extra + 1 | 0;
            }
            active_kind = tr.trace_kind;
            active_actor = tr.actor;
            _tmp$3 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return base_row_count + extra | 0;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards25fold__window__bounds__mbt(total_len, target_visible, has_min_raw, min_raw, has_max_raw, max_raw) {
  const tv = 1 > target_visible ? 1 : target_visible;
  const _p = has_min_raw ? min_raw : tv;
  const mr = 1 > _p ? 1 : _p;
  const _p$2 = has_max_raw ? max_raw : 100;
  const xr = mr > _p$2 ? mr : _p$2;
  const _p$3 = total_len - xr | 0;
  const floor_index = 0 > _p$3 ? 0 : _p$3;
  const _p$4 = total_len - mr | 0;
  const initial_start = floor_index > _p$4 ? floor_index : _p$4;
  return new _M0TP37xmatrix13protocol__mbt17page__diff__cards19RawFoldWindowBounds(tv, mr, xr, floor_index, initial_start);
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards38absorb__connector__stretch__start__mbt(entries, start_index, floor_index) {
  let idx = start_index;
  while (true) {
    if (idx > floor_index) {
      const _tmp = idx;
      const boundary = _tmp >>> 0 < entries.length ? entries[_tmp] : $oob();
      const _p = boundary.kind;
      if (!(_p === "connector_call" || _p === "readonly_connector_trace")) {
        break;
      }
      const _tmp$2 = idx - 1 | 0;
      const next_older = _tmp$2 >>> 0 < entries.length ? entries[_tmp$2] : $oob();
      let _tmp$3;
      if (next_older.kind === "zero") {
        _tmp$3 = true;
      } else {
        let _tmp$4;
        const _p$2 = next_older.kind;
        if (_p$2 === "connector_call" || _p$2 === "readonly_connector_trace") {
          _tmp$4 = _M0FP37xmatrix13protocol__mbt17page__diff__cards25option__str__eq__nonempty(boundary.actor, next_older.actor);
        } else {
          _tmp$4 = false;
        }
        _tmp$3 = _tmp$4;
      }
      if (_tmp$3) {
        idx = idx - 1 | 0;
        continue;
      }
      break;
    } else {
      break;
    }
  }
  return idx;
}
function _M0FP37xmatrix13protocol__mbt17page__diff__cards32should__absorb__small__head__mbt(absorb_flag, start_index, floor_index, initial_start, target_visible, full_visible) {
  return absorb_flag && (start_index > floor_index && (floor_index === 0 && (start_index < initial_start && (start_index <= target_visible && full_visible <= (Math.imul(target_visible, 2) | 0)))));
}
export { _M0FP37xmatrix13protocol__mbt17page__diff__cards20markdown__lines__mbt as markdownLinesMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards24page__heading__slug__mbt as pageHeadingSlugMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards22page__title__line__mbt as pageTitleLineMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards26sanitize__page__title__mbt as sanitizePageTitleMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards17page__blocks__mbt as pageBlocksMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards28page__removed__sections__mbt as pageRemovedSectionsMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards18page__section__mbt as pageSectionMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards18page__outline__mbt as pageOutlineMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards31replace__page__section__at__mbt as replacePageSectionAtMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards20page__block__at__mbt as pageBlockAtMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__changed__blocks__mbt as pageChangedBlocksMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards22merge__page__text__mbt as mergePageTextMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards23merge__page__words__mbt as mergePageWordsMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards28merge__page__converging__mbt as mergePageConvergingMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards21page__line__diff__mbt as pageLineDiffMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards23page__change__gist__mbt as pageChangeGistMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards23page__edit__window__mbt as pageEditWindowMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards16lead__topic__mbt as leadTopicMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards18topics__alike__mbt as topicsAlikeMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards25page__edit__glimpses__mbt as pageEditGlimpsesMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards25page__references__in__mbt as pageReferencesInMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards27page__reference__token__mbt as pageReferenceTokenMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards27page__reference__spans__mbt as pageReferenceSpansMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards32validate__github__file__ref__mbt as validateGitHubFileRefMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards38extract__github__file__raw__links__mbt as extractGitHubFileRawLinksMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards22page__file__entry__mbt as pageFileEntryMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards26page__file__reference__mbt as pageFileReferenceMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards33extract__scheme__hash__files__mbt as extractSchemeHashFilesMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards26parse__hash__dot__ext__mbt as parseHashDotExtMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards20is__sha256__hex__mbt as isSha256HexMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards43is__duplicated__full__page__corruption__mbt as isDuplicatedFullPageCorruptionMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards40page__diff__node__plain__text__json__mbt as pageDiffNodePlainTextJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards23diff__key__indices__mbt as diffKeyIndicesMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards31shared__words__stats__json__mbt as sharedWordsStatsJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards24align__from__scores__mbt as alignFromScoresMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards31prepare__word__merge__json__mbt as prepareWordMergeJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards32finalize__word__merge__json__mbt as finalizeWordMergeJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards34extract__diff__sections__json__mbt as extractDiffSectionsJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards35extract__rich__diff__raw__json__mbt as extractRichDiffRawJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards40finish__rich__diff__reconcile__json__mbt as finishRichDiffReconcileJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards33norn__option__strip__leading__mbt as nornOptionStripLeadingMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards31norn__option__split__parts__mbt as nornOptionSplitPartsMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards27norn__option__finalize__mbt as nornOptionFinalizeMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards46normalize__norn__card__presentation__json__mbt as normalizeNornCardPresentationJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards46serialize__norn__card__presentation__json__mbt as serializeNornCardPresentationJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards36parse__norn__card__presentation__mbt as parseNornCardPresentationMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards43parse__norn__request__resolution__json__mbt as parseNornRequestResolutionJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards47parse__norn__request__card__metadata__json__mbt as parseNornRequestCardMetadataJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards30norn__form__answers__plan__mbt as nornFormAnswersPlanMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards34norn__infer__selected__single__mbt as nornInferSelectedSingleMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards33norn__match__selected__parts__mbt as nornMatchSelectedPartsMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards37sanitize__inline__comment__quote__mbt as sanitizeInlineCommentQuoteMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards34parse__inline__comment__block__mbt as parseInlineCommentBlockMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards35format__inline__comment__block__mbt as formatInlineCommentBlockMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards34with__inline__comment__status__mbt as withInlineCommentStatusMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards34with__inline__comment__anchor__mbt as withInlineCommentAnchorMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards35prepare__comment__reply__order__mbt as prepareCommentReplyOrderMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards59parse__channel__inline__comment__create__request__json__mbt as parseChannelInlineCommentCreateRequestJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards58parse__channel__inline__comment__reply__request__json__mbt as parseChannelInlineCommentReplyRequestJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards59parse__channel__inline__comment__update__request__json__mbt as parseChannelInlineCommentUpdateRequestJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards37select__comment__resolver__agent__mbt as selectCommentResolverAgentMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards39select__page__discussion__resolver__mbt as selectPageDiscussionResolverMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards47format__channel__comment__resolve__message__mbt as formatChannelCommentResolveMessageMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards44format__page__comment__resolve__message__mbt as formatPageCommentResolveMessageMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards47format__page__discussion__resolve__message__mbt as formatPageDiscussionResolveMessageMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards34classify__crystallize__target__mbt as classifyCrystallizeTargetMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards38parse__crystallize__request__json__mbt as parseCrystallizeRequestJsonMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards52visible__owned__private__connector__result__ids__mbt as visibleOwnedPrivateConnectorResultIdsMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards15actor__key__mbt as actorKeyMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards22explicit__subject__mbt as explicitSubjectMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards37classify__foldable__history__row__mbt as classifyFoldableHistoryRowMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards25project__fold__slice__mbt as projectFoldSliceMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards31count__fold__visible__rows__mbt as countFoldVisibleRowsMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards25fold__window__bounds__mbt as foldWindowBoundsMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards38absorb__connector__stretch__start__mbt as absorbConnectorStretchStartMbt, _M0FP37xmatrix13protocol__mbt17page__diff__cards32should__absorb__small__head__mbt as shouldAbsorbSmallHeadMbt }
//# sourceMappingURL=page_diff_cards.js.map
