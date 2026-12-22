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
function _M0TPB4IterGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(param0, param1) {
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
var _M0FPB13js__index__of = (s, start, end, p) => {
  if (end - start < p.length) return -1;
  if (end === s.length) return s.indexOf(p, start);
  const i = s.substring(start, end).indexOf(p);
  return i < 0 ? i : start + i;
};
var _M0FPB13js__substring = (s, start, end) => start === 0 && end === s.length ? s : s.substring(start, end);
var _M0FPB22js__code__unit__string = (c) => String.fromCharCode(c);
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
function _M0TPB3MapGsbE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB3MapGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB5EntryGsdE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGsRPB5ArrayGRPC14json4JsonEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsUOsRPB5ArrayGsEEE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB8MutLocalGORPB5EntryGsdEE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGORPB5EntryGsbEE(param0) {
  this.val = param0;
}
function _M0TPB8MutLocalGORPB5EntryGiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(param0) {
  this.val = param0;
}
function _M0TPB12MutArrayViewGUssEE(param0, param1, param2) {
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
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGUsRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUssEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt10norn__core12TraceUserLetE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt10norn__core12TraceUserLet(param0, param1, param2) {
  this.id = param0;
  this.node = param1;
  this.binding_name = param2;
}
function _M0TP37xmatrix8hub__mbt10norn__core13TraceAstIndex(param0, param1, param2, param3, param4, param5) {
  this.user_nodes = param0;
  this.nodes = param1;
  this.top_statements = param2;
  this.top_set = param3;
  this.parent_of = param4;
  this.user_lets = param5;
}
function _M0DTPB6ResultGRPC14json4JsonuE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonuE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRPC14json4JsonuE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonuE2Ok.prototype.$tag = 1;
function _M0TP37xmatrix8hub__mbt10norn__core14EvalBoundState(param0) {
  this.truncated = param0;
}
function _M0TPB9ArrayViewGUsUOsRPB5ArrayGsEEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt10norn__core10TraceDraft(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12) {
  this.start_line = param0;
  this.end_line = param1;
  this.anchor_line = param2;
  this.kind = param3;
  this.status = param4;
  this.binding = param5;
  this.request_index = param6;
  this.shape = param7;
  this.inline_text = param8;
  this.preview = param9;
  this.is_private = param10;
  this.hits = param11;
  this.note = param12;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt10norn__core10TraceDraftE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(param0, param1, param2) {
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
function _M0TPB9ArrayViewGUsdEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGUsbEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRPB5ArrayGUsbEEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGUsRPB5ArrayGRPC14json4JsonEEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGRPC14json4JsonEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0DTPB6ResultGUssEsE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGUssEsE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGUssEsE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGUssEsE2Ok.prototype.$tag = 1;
function _M0TPB9ArrayViewGUsRPB5ArrayGsEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGUssEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGUsdEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGUsssbOsEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS455GUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE = 0;
var _M0MPB4Iter4nextN6constrS456GUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE = 0;
var _M0MPB4Iter4IterN6constrS507GUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2600 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2601 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2602 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2603 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2604 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2605 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2606 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2607 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2608 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2609 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2610 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2611 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2612 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2613 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2614 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2615 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2616 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2617 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2618 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2619 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2620 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2621 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2622 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2623 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2624 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2625 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2626 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2627 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2628 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2629 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2630 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2631 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2632 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2633 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2634 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2635 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2636 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2637 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2638 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2639 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2640 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2641 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2642 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2643 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2644 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2645 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2646 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2647 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2648 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2649 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2650 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2651 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2652 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2653 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2654 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2655 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2656 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2657 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2658 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2659 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2660 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS2600, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2601, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2602, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2603, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2604, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2605, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2606, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2607, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2608, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2609, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2610, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2611, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2612, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2613, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2614, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2615, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2616, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2617, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2618, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2619, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2620, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2621, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2622, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2623, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2624, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2625, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2626, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2627, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2628, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2629, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2630, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2631, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2632, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2633, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2634, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2635, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2636, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2637, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2638, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2639, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2640, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2641, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2642, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2643, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2644, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2645, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2646, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2647, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2648, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2649, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2650, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2651, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2652, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2653, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2654, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2655, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2656, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2657, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2658, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2659, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2660];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS2826 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS3107 = 0n;
var _M0FP37xmatrix8hub__mbt10norn__core15plan__unwritten = "…";
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FP37xmatrix8hub__mbt10norn__core24trace__binding__name__ofN6constrS3608 = "VarPattern";
var _M0FPC28internal7strconv17parse__scientificN8exp__numS2698 = 0n;
var _M0FP37xmatrix8hub__mbt10norn__core26trace__is__synthetic__itemN6constrS3634 = "Identifier";
var _M0FP37xmatrix8hub__mbt10norn__core12j__get__boolN6constrS3905 = true;
var _M0FP37xmatrix8hub__mbt10norn__core12j__get__boolN6constrS3906 = false;
var _M0FP37xmatrix8hub__mbt10norn__core31trace__format__failure__outcomeN6constrS4166 = "variant";
var _M0FP37xmatrix8hub__mbt10norn__core31trace__format__failure__outcomeN6constrS4167 = "string";
var _M0FP37xmatrix8hub__mbt10norn__core28trace__compact__inline__textN6constrS4002 = "None";
var _M0FP37xmatrix8hub__mbt10norn__core28trace__compact__inline__textN6constrS4003 = "Some(…)";
var _M0FP37xmatrix8hub__mbt10norn__core34trace__is__aggregate__scalar__exprN6constrS3790 = "QualifiedIdentifier";
var _M0FP37xmatrix8hub__mbt10norn__core22unwrap__answered__jsonN6constrS4101 = "variant";
var _M0FP37xmatrix8hub__mbt10norn__core22unwrap__answered__jsonN6constrS4102 = "Answered";
var _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__valN6constrS4121 = "Prepared";
var _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__valN6constrS4122 = "approved";
var _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__valN6constrS4123 = "empty";
var _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__valN6constrS4124 = "planned";
var _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__valN6constrS4125 = "ok";
var _M0FP37xmatrix8hub__mbt10norn__core36trace__is__opaque__definition__valueN6constrS4025 = "Action";
var _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN6constrS4287 = "read";
var _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN6constrS4288 = "Answered";
var _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN6constrS4289 = "Answered";
var _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN6constrS4290 = true;
var _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN6constrS4291 = true;
var _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN6constrS4870 = "Answered";
var _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN6constrS4871 = "named";
var _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN6constrS4872 = "variant";
var _M0FP37xmatrix8hub__mbt10norn__core18plan__stream__wordN6constrS5004 = "string";
var _M0FP37xmatrix8hub__mbt10norn__core23plan__stream__text__valN6constrS5010 = "variant";
var _M0FP37xmatrix8hub__mbt10norn__core23plan__stream__text__valN6constrS5011 = "EventKind";
var _M0FP37xmatrix8hub__mbt10norn__core24plan__waits__begun__jsonN6constrS5047 = "forEach";
var _M0FP37xmatrix8hub__mbt10norn__core32format__norn__reply__value__jsonN6constrS5241 = "string";
var _M0MPC16string10StringView4findN6constrS708 = 0;
var _M0FP37xmatrix8hub__mbt10norn__core27extract__string__field__valN6constrS5567 = "string";
var _M0FP37xmatrix8hub__mbt10norn__core31norn__action__statement__resultN6constrS5578 = "record";
var _M0FP37xmatrix8hub__mbt10norn__core16is__host__reportN6constrS6196 = "named";
var _M0FP37xmatrix8hub__mbt10norn__core16is__host__reportN6constrS6197 = "host";
var _M0FP37xmatrix8hub__mbt10norn__core21request__answer__textN6constrS6215 = "string";
var _M0FP37xmatrix8hub__mbt10norn__core20norn__delivery__jsonN6constrS6292 = true;
var _M0FP37xmatrix8hub__mbt10norn__core20norn__delivery__jsonN6constrS6293 = true;
var _M0FP37xmatrix8hub__mbt10norn__core20norn__delivery__jsonN6constrS6294 = true;
var _M0FP37xmatrix8hub__mbt10norn__core20norn__delivery__jsonN6constrS6295 = true;
var _M0FP37xmatrix8hub__mbt10norn__core29norn__asking__otherwise__jsonN6prefixS6444 = "| NoReply => Answered(";
var _M0FP37xmatrix8hub__mbt10norn__core35format__norn__reply__text__internalN6constrS6545 = "";
var _M0FP37xmatrix8hub__mbt10norn__core35format__norn__reply__text__internalN6constrS6546 = "It closed without an answer.";
var _M0FP37xmatrix8hub__mbt10norn__core35format__norn__reply__text__internalN6constrS6547 = "It closed without an answer.";
var _M0FP37xmatrix8hub__mbt10norn__core35format__norn__reply__text__internalN6constrS6548 = "The program no longer asks this.";
var _M0FP37xmatrix8hub__mbt10norn__core35format__norn__reply__text__internalN6constrS6549 = "The program lost the authority to ask this.";
var _M0FP37xmatrix8hub__mbt10norn__core27norn__question__build__jsonN6constrS6668 = true;
var _M0FP37xmatrix8hub__mbt10norn__core27norn__question__build__jsonN6constrS6669 = true;
var _M0FP37xmatrix8hub__mbt10norn__core27norn__question__build__jsonN6constrS6670 = true;
var _M0FP37xmatrix8hub__mbt10norn__core27norn__question__build__jsonN6constrS6671 = true;
var _M0FP37xmatrix8hub__mbt10norn__core27norn__question__build__jsonN6constrS6672 = true;
var _M0FP37xmatrix8hub__mbt10norn__core25norn__end__body__internalN6constrS6811 = "completed";
var _M0FP37xmatrix8hub__mbt10norn__core21norn__page__end__jsonN6constrS6859 = "completed";
var _M0FP37xmatrix8hub__mbt10norn__core21norn__page__end__jsonN6constrS6860 = true;
var _M0FP37xmatrix8hub__mbt10norn__core21norn__page__end__jsonN6constrS6861 = "Answered";
var _M0FP37xmatrix8hub__mbt10norn__core21norn__page__end__jsonN6constrS6862 = true;
var _M0FP37xmatrix8hub__mbt10norn__core32norn__step__plan__branches__jsonN6constrS7029 = "spawn";
var _M0FP37xmatrix8hub__mbt10norn__core32norn__step__plan__branches__jsonN6constrS7030 = "spawn";
var _M0FP37xmatrix8hub__mbt10norn__core22is__norn__stream__jsonN6constrS7191 = "source";
var _M0FP37xmatrix8hub__mbt10norn__core22is__norn__stream__jsonN6constrS7192 = "stream";
var _M0FP37xmatrix8hub__mbt10norn__core19stream__string__valN6constrS7201 = "string";
var _M0FP37xmatrix8hub__mbt10norn__core29matches__events__stream__jsonN6constrS7208 = "Events.events";
var _M0FP37xmatrix8hub__mbt10norn__core29matches__events__stream__jsonN6constrS7209 = "variant";
var _M0FP37xmatrix8hub__mbt10norn__core29matches__events__stream__jsonN6constrS7210 = "EventKind";
var _M0FP37xmatrix8hub__mbt10norn__core26matches__app__stream__jsonN6constrS7248 = "appEvent";
var _M0FP37xmatrix8hub__mbt10norn__core31extract__action__bindings__jsonN6constrS7273 = "read";
var _M0FP37xmatrix8hub__mbt10norn__core31extract__action__bindings__jsonN6constrS7274 = "prepare";
var _M0FP37xmatrix8hub__mbt10norn__core31extract__action__bindings__jsonN6constrS7275 = "perform";
var _M0FP37xmatrix8hub__mbt10norn__core27read__record__string__fieldN6constrS7349 = "record";
var _M0FP37xmatrix8hub__mbt10norn__core27read__record__string__fieldN6constrS7350 = "string";
var _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__jsonN6constrS7368 = "GET";
var _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__jsonN6constrS7369 = "QUERY";
var _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__jsonN6constrS7370 = "MUTATION";
var _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__jsonN6constrS7371 = "MCP";
var _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__jsonN6constrS7372 = "MCP WRITE";
var _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__jsonN6constrS7373 = "Answered";
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix8hub__mbt10norn__core12TraceUserLetEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPB18UninitializedArray12unsafe__blitGUssEE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix8hub__mbt10norn__core12TraceUserLetEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGUssEE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGUssEE(dst, dst_offset, src, src_offset, blit_len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGUssEE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGUssEE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPC14byte4Byte7to__hexN14to__hex__digitS416(i) {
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
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS416((b / 16 | 0) & 255));
  if (16 === 0) {
    $panic();
  }
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS416((b % 16 | 0) & 255));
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
function _M0IP016_24default__implPB4Show6outputGiE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC13int3IntPB4Show10to__string(self));
}
function _M0IP016_24default__implPB4Show6outputGsE(self, logger) {
  logger.method_table.method_0(logger.self, self);
}
function _M0IP016_24default__implPB4Show6outputGdE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC16double6DoublePB4Show10to__string(self));
}
function _M0MPB4Iter4nextGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(self) {
  const _func = self.f;
  const result = _func();
  const _bind = self.size_hint;
  if (result === undefined) {
    self.size_hint = _M0MPB4Iter4nextN6constrS456GUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS455GUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE;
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
function _M0MPB4Iter4IterGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(f, size_hint) {
  let size_hint$2;
  if (size_hint === undefined) {
    size_hint$2 = undefined;
  } else {
    const _Some = size_hint;
    const _n = _Some;
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS507GUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE;
  }
  return new _M0TPB4IterGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(f, size_hint$2);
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
function _M0FPB19kmp__failure__table(pattern) {
  const m = pattern.end - pattern.start | 0;
  const table = $make_array_len_and_init(m, 0);
  let k = 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < m) {
      const c = pattern.str.charCodeAt(pattern.start + i | 0);
      while (true) {
        if (k > 0 && c !== pattern.str.charCodeAt(pattern.start + k | 0)) {
          const _tmp$2 = k - 1 | 0;
          k = _tmp$2 >>> 0 < table.length ? table[_tmp$2] : $oob();
          continue;
        } else {
          break;
        }
      }
      if (c === pattern.str.charCodeAt(pattern.start + k | 0)) {
        k = k + 1 | 0;
      }
      if (i >>> 0 < table.length) {
        table[i] = k;
      } else {
        $oob();
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return table;
}
function _M0FPB24find__pattern__kmp__from(target, pattern, start) {
  const n = target.end - target.start | 0;
  const m = pattern.end - pattern.start | 0;
  const table = _M0FPB19kmp__failure__table(pattern);
  let k = 0;
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const c = target.str.charCodeAt(target.start + i | 0);
      while (true) {
        if (k > 0 && c !== pattern.str.charCodeAt(pattern.start + k | 0)) {
          const _tmp$2 = k - 1 | 0;
          k = _tmp$2 >>> 0 < table.length ? table[_tmp$2] : $oob();
          continue;
        } else {
          break;
        }
      }
      if (c === pattern.str.charCodeAt(pattern.start + k | 0)) {
        k = k + 1 | 0;
      }
      if (k === m) {
        return (i - m | 0) + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FPB36find__two__anchor__candidate__scalar(data, start, candidate_end, first, last_offset, last) {
  let _tmp = start;
  while (true) {
    const pos = _tmp;
    if (pos < candidate_end) {
      if (data.charCodeAt(pos) === first && data.charCodeAt(pos + last_offset | 0) === last) {
        return pos;
      }
      _tmp = pos + 1 | 0;
      continue;
    } else {
      return -1;
    }
  }
}
function _M0FPB42find__two__anchor__candidate__from__string(data, start, candidate_end, first, last_offset, last) {
  return _M0FPB36find__two__anchor__candidate__scalar(data, start, candidate_end, first, last_offset, last);
}
function _M0FPB21string__ranges__equal(left, left_start, right, right_start, length) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < length) {
      if (left.charCodeAt(left_start + i | 0) !== right.charCodeAt(right_start + i | 0)) {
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
function _M0FPB22find__by__two__anchors(target, pattern) {
  const target_len = target.end - target.start | 0;
  const pattern_len = pattern.end - pattern.start | 0;
  const target_start = target.start;
  const pattern_start = pattern.start;
  const last_offset = pattern_len - 1 | 0;
  const candidate_end = ((target_start + target_len | 0) - pattern_len | 0) + 1 | 0;
  const first = pattern.str.charCodeAt(pattern.start);
  const last = pattern.str.charCodeAt(pattern.start + last_offset | 0);
  const middle_len = last_offset - 1 | 0;
  let _tmp = target_start;
  let _tmp$2 = 0;
  while (true) {
    const pos = _tmp;
    const failures = _tmp$2;
    if (pos < candidate_end) {
      const found = _M0FPB42find__two__anchor__candidate__from__string(target.str, pos, candidate_end, first, last_offset, last);
      if (found < 0) {
        return undefined;
      }
      if (_M0FPB21string__ranges__equal(target.str, found + 1 | 0, pattern.str, pattern_start + 1 | 0, middle_len)) {
        return found - target_start | 0;
      }
      const failures$2 = failures + 1 | 0;
      const scanned = found - target_start | 0;
      let _tmp$3;
      if (failures$2 > 64) {
        _tmp$3 = true;
      } else {
        if (8 === 0) {
          $panic();
        }
        _tmp$3 = failures$2 > (4 + (scanned / 8 | 0) | 0);
      }
      if (_tmp$3) {
        return _M0FPB24find__pattern__kmp__from(target, pattern, scanned + 1 | 0);
      }
      _tmp = found + 1 | 0;
      _tmp$2 = failures$2;
      continue;
    } else {
      return undefined;
    }
  }
}
function _M0FPB13find__pattern(target, pattern) {
  if ((pattern.end - pattern.start | 0) <= 250) {
    const target_start = target.start;
    const pattern_start = pattern.start;
    const found = _M0FPB13js__index__of(target.str, target_start, target_start + (target.end - target.start | 0) | 0, _M0FPB13js__substring(pattern.str, pattern_start, pattern_start + (pattern.end - pattern.start | 0) | 0));
    return found < 0 ? undefined : found - target_start | 0;
  } else {
    return _M0FPB22find__by__two__anchors(target, pattern);
  }
}
function _M0FPB24find__code__unit__scalar(data, start, end, code) {
  let _tmp = start;
  while (true) {
    const pos = _tmp;
    if (pos < end) {
      if (data.charCodeAt(pos) === code) {
        return pos;
      }
      _tmp = pos + 1 | 0;
      continue;
    } else {
      return -1;
    }
  }
}
function _M0FPB30find__code__unit__from__string(data, start, end, code) {
  return (end - start | 0) <= 8 ? _M0FPB24find__code__unit__scalar(data, start, end, code) : _M0FPB13js__index__of(data, start, end, _M0FPB22js__code__unit__string(code));
}
function _M0FPB28find__code__unit__from__view(target, start, end, code) {
  const target_start = target.start;
  const found = _M0FPB30find__code__unit__from__string(target.str, target_start + start | 0, target_start + end | 0, code);
  return found < 0 ? -1 : found - target_start | 0;
}
function _M0MPC16string10StringView16find__code__unit(self, code) {
  const found = _M0FPB28find__code__unit__from__view(self, 0, self.end - self.start | 0, code);
  return found < 0 ? undefined : found;
}
function _M0MPC16string10StringView4find(self, str) {
  const pattern_len = str.end - str.start | 0;
  switch (pattern_len) {
    case 0: {
      return _M0MPC16string10StringView4findN6constrS708;
    }
    case 1: {
      return _M0MPC16string10StringView16find__code__unit(self, str.str.charCodeAt(str.start));
    }
    default: {
      return pattern_len > (self.end - self.start | 0) ? undefined : _M0FPB13find__pattern(self, str);
    }
  }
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
function _M0MPC15array5Array8capacityGUssEE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGUssEE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGUssEE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array7reallocGUssEE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGUssEE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGUssEE(self, new_cap);
}
function _M0MPC15array5Array4pushGUssEE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGUssEE(self, self.len + 1 | 0);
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
function _M0MPC16string10StringView8contains(self, str) {
  const _bind = str.end - str.start | 0;
  switch (_bind) {
    case 0: {
      return true;
    }
    case 1: {
      return _M0MPC16string10StringView20contains__code__unit(self, str.str.charCodeAt(str.start));
    }
    default: {
      const _bind$2 = _M0MPC16string10StringView4find(self, str);
      return !(_bind$2 === undefined);
    }
  }
}
function _M0MPC16string6String8contains(self, str) {
  return _M0MPC16string10StringView8contains(new _M0TPC16string10StringView(self, 0, self.length), str);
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
function _M0FPB8new__mapGsbE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsbE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0MPB3Map20add__entry__to__tailGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, idx, entry) {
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
function _M0MPB3Map10set__entryGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, entry, new_idx) {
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
function _M0MPB3Map10push__awayGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, entry$2, idx$2);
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
function _M0MPB3Map20rehash__place__entryGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, idx, outer);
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
function _M0MPB3Map4growGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self) {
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
      _M0MPB3Map20rehash__place__entryGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, _e);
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
function _M0MPB3Map15set__with__hashGsRPB5ArrayGsEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB5ArrayGsEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB5ArrayGsEE(_bind$2, _bind$3, psl, hash, key, value);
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
function _M0MPB3Map15set__with__hashGsUOsRPB5ArrayGsEEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsUOsRPB5ArrayGsEEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsUOsRPB5ArrayGsEEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, idx, entry);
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
          _M0MPB3Map4growGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, idx, entry);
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
function _M0MPB3Map3setGsdE(self, key, value) {
  _M0MPB3Map15set__with__hashGsdE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGsEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGsEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGRPC14json4JsonEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGRPC14json4JsonEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsUOsRPB5ArrayGsEEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsUOsRPB5ArrayGsEEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, key, value) {
  _M0MPB3Map15set__with__hashGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, key, value, _M0IPC13int3IntPB4Hash4hash(key));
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
  const m = _M0FPB8new__mapGssE(capacity$2);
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
function _M0MPB3Map3MapGsUOsRPB5ArrayGsEEE(arr, capacity) {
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
      _M0MPB3Map3setGsUOsRPB5ArrayGsEEE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(m, e._0, e._1);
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
function _M0MPB3Map3getGsUOsRPB5ArrayGsEEE(self, key) {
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
function _M0MPB3Map3getGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, key) {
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
function _M0MPB3Map8containsGsUOsRPB5ArrayGsEEE(self, key) {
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
function _M0MPB3Map8containsGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self, key) {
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
function _M0MPB3Map6removeGsRPC14json4JsonE(self, key) {
  _M0MPB3Map18remove__with__hashGsRPC14json4JsonE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map4iterGsRPC14json4JsonE(self) {
  const curr_entry = new _M0TPB8MutLocalGORPB5EntryGsRPC14json4JsonEE(self.head);
  const len = self.size;
  const remaining = new _M0TPB8MutLocalGiE(len);
  return _M0MPB4Iter4IterGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(() => {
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
function _M0MPB3Map4iterGsdE(self) {
  const curr_entry = new _M0TPB8MutLocalGORPB5EntryGsdEE(self.head);
  const len = self.size;
  const remaining = new _M0TPB8MutLocalGiE(len);
  return _M0MPB4Iter4IterGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(() => {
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
  return _M0MPB4Iter4IterGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(() => {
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
function _M0MPB3Map4iterGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self) {
  const curr_entry = new _M0TPB8MutLocalGORPB5EntryGiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(self.head);
  const len = self.size;
  const remaining = new _M0TPB8MutLocalGiE(len);
  return _M0MPB4Iter4IterGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(() => {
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
function _M0MPB3Map5iter2GsdE(self) {
  return _M0MPB3Map4iterGsdE(self);
}
function _M0MPB3Map5iter2GsbE(self) {
  return _M0MPB3Map4iterGsbE(self);
}
function _M0MPB3Map5iter2GiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self) {
  return _M0MPB3Map4iterGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self);
}
function _M0MPB5Iter24nextGsRPC14json4JsonE(self) {
  return _M0MPB4Iter4nextGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(self);
}
function _M0MPB5Iter24nextGsdE(self) {
  return _M0MPB4Iter4nextGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(self);
}
function _M0MPB5Iter24nextGsbE(self) {
  return _M0MPB4Iter4nextGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(self);
}
function _M0MPB5Iter24nextGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(self) {
  return _M0MPB4Iter4nextGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(self);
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
function _M0FPB24fixed__choose__pivot__byN7sort__2S2139GUssEE(_env, a, b) {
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
function _M0FPB24fixed__choose__pivot__byN7sort__3S2140GUssEE(_env, a, b, c) {
  _M0FPB24fixed__choose__pivot__byN7sort__2S2139GUssEE(_env, a, b);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2139GUssEE(_env, b, c);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2139GUssEE(_env, a, b);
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
      _M0FPB24fixed__choose__pivot__byN7sort__3S2140GUssEE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2140GUssEE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2140GUssEE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB24fixed__choose__pivot__byN7sort__3S2140GUssEE(_env, a, b, c);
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
function _M0MPC15array5Array8sort__byGUssEE(self, cmp) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView8sort__byGUssEE(new _M0TPB12MutArrayViewGUssEE(self.buf, 0, _bind), cmp);
}
function _M0MPC15array5Array3popGUsRPC14json4JsonEE(self) {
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS2698, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS2826;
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
    return _M0FPC14json12checked__mulN6constrS3107;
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
          _M0MPC15array5Array4pushGUssEE(_vec, value$2);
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
    _M0MPC15array5Array4pushGUssEE(vec, value);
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
        _M0MPC15array5Array4pushGUssEE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGUssEE(cache, "\n");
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
            _M0MPC15array5Array3popGUsRPC14json4JsonEE(stack);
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
          const _bind$2 = _M0MPB4Iter4nextGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(_iterator);
          if (_bind$2 === undefined) {
            depth = depth - 1 | 0;
            _M0MPC15array5Array3popGUsRPC14json4JsonEE(stack);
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
            _M0MPC15array5Array4pushGUssEE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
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
            _M0MPC15array5Array4pushGUssEE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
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
function _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, key) {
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
function _M0FP37xmatrix8hub__mbt10norn__core24trace__binding__name__of(pattern) {
  _L: {
    if (pattern === undefined) {
      break _L;
    } else {
      const _Some = pattern;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _m = _Object._0;
        return _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "kind"), _M0FP37xmatrix8hub__mbt10norn__core24trace__binding__name__ofN6constrS3608) ? _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "name") : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(m, key) {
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
function _M0FP37xmatrix8hub__mbt10norn__core6j__obj(j) {
  if (j.$tag === 6) {
    const _Object = j;
    const _m = _Object._0;
    return _m;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(s, pos, prefix) {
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
function _M0FP37xmatrix8hub__mbt10norn__core26trace__is__synthetic__item(item) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(item);
  let m;
  if (_bind === undefined) {
    return true;
  } else {
    const _Some = _bind;
    m = _Some;
  }
  const kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "kind"), "");
  if (kind === "TypeDecl" || (kind === "External" || (kind === "Open" || kind === "Needs"))) {
    return true;
  }
  if (kind === "Let") {
    const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core24trace__binding__name__of(_M0MPB3Map3getGsRPC14json4JsonE(m, "pattern"));
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _name = _Some;
      if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(_name, 0, "__norn_")) {
        return true;
      }
    }
    const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(m, "value");
    if (_bind$3 === undefined) {
    } else {
      const _Some = _bind$3;
      const _vm = _Some;
      if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_vm, "kind"), _M0FP37xmatrix8hub__mbt10norn__core26trace__is__synthetic__itemN6constrS3634)) {
        const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_vm, "name");
        if (_bind$4 === undefined) {
        } else {
          const _Some$2 = _bind$4;
          const _name = _Some$2;
          if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(_name, 0, "__norn_")) {
            return true;
          }
        }
      }
    }
  }
  return false;
}
function _M0FP37xmatrix8hub__mbt10norn__core24trace__visit__ast__child(child, parent_id, parent_of, stack) {
  switch (child.$tag) {
    case 5: {
      const _Array = child;
      const _arr = _Array._0;
      const _bind = _arr.len;
      const _bind$2 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const entry = _bind$2[_];
          _M0FP37xmatrix8hub__mbt10norn__core24trace__visit__ast__child(entry, parent_id, parent_of, stack);
          _tmp = _ + 1 | 0;
          continue;
        } else {
          return;
        }
      }
    }
    case 6: {
      const _Object = child;
      const _cm = _Object._0;
      if (_M0MPB3Map8containsGsRPC14json4JsonE(_cm, "kind") && _M0MPB3Map8containsGsRPC14json4JsonE(_cm, "span")) {
        const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_cm, "__id");
        if (_bind$3 === undefined) {
          return;
        } else {
          const _Some = _bind$3;
          const _cid = _Some;
          if (!_M0MPB3Map8containsGssE(parent_of, _cid)) {
            _M0MPB3Map3setGssE(parent_of, _cid, parent_id);
            _M0MPC15array5Array4pushGUssEE(stack, { _0: _cid, _1: child });
            return;
          } else {
            return;
          }
        }
      } else {
        return;
      }
    }
    default: {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core23trace__index__user__ast(user_nodes_arr, body_arr) {
  const _bind = [];
  const user_nodes = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = user_nodes_arr.len;
  const _bind$3 = user_nodes_arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      if (item.$tag === 4) {
        const _String = item;
        const _id = _String._0;
        _M0MPB3Map3setGsbE(user_nodes, _id, true);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = [];
  const nodes = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  const top_statements = new _M0TPB5ArrayGUsRPC14json4JsonEE([], 0);
  const _bind$5 = [];
  const top_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$5, 0, 0), undefined);
  const _bind$6 = [];
  const parent_of = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$6, 0, 0), undefined);
  const user_lets = new _M0TPB5ArrayGRP37xmatrix8hub__mbt10norn__core12TraceUserLetE([], 0);
  const _bind$7 = body_arr.len;
  const _bind$8 = body_arr.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$7) {
      const item = _bind$8[_];
      _L: {
        if (_M0FP37xmatrix8hub__mbt10norn__core26trace__is__synthetic__item(item)) {
          break _L;
        }
        const _bind$9 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(item);
        let top_id;
        if (_bind$9 === undefined) {
          top_id = "";
        } else {
          const _Some = _bind$9;
          const _m = _Some;
          top_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "__id"), "");
        }
        if (top_id.length === 0) {
          break _L;
        }
        _M0MPC15array5Array4pushGUssEE(top_statements, { _0: top_id, _1: item });
        _M0MPB3Map3setGsbE(top_set, top_id, true);
        const stack = new _M0TPB5ArrayGUsRPC14json4JsonEE([{ _0: top_id, _1: item }], 1);
        while (true) {
          if (stack.len > 0) {
            const _p = _M0MPC15array5Array3popGUsRPC14json4JsonEE(stack);
            let _bind$10;
            if (_p === undefined) {
              _bind$10 = $panic();
            } else {
              const _p$2 = _p;
              _bind$10 = _p$2;
            }
            const _cur_id = _bind$10._0;
            const _cur_node = _bind$10._1;
            _M0MPB3Map3setGsRPC14json4JsonE(nodes, _cur_id, _cur_node);
            const _bind$11 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(_cur_node);
            if (_bind$11 === undefined) {
            } else {
              const _Some = _bind$11;
              const _cm = _Some;
              const kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_cm, "kind"), "");
              if (kind === "Let") {
                _M0MPC15array5Array4pushGUssEE(user_lets, new _M0TP37xmatrix8hub__mbt10norn__core12TraceUserLet(_cur_id, _cur_node, _M0FP37xmatrix8hub__mbt10norn__core24trace__binding__name__of(_M0MPB3Map3getGsRPC14json4JsonE(_cm, "pattern"))));
              }
              const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_cm);
              while (true) {
                const _bind$12 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
                if (_bind$12 === undefined) {
                  break;
                } else {
                  const _Some$2 = _bind$12;
                  const _x = _Some$2;
                  const _k = _x._0;
                  const _v = _x._1;
                  if (_k === "kind" || (_k === "span" || _k === "__id")) {
                    continue;
                  }
                  _M0FP37xmatrix8hub__mbt10norn__core24trace__visit__ast__child(_v, _cur_id, parent_of, stack);
                  continue;
                }
              }
            }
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
  return new _M0TP37xmatrix8hub__mbt10norn__core13TraceAstIndex(user_nodes, nodes, top_statements, top_set, parent_of, user_lets);
}
function _M0FP37xmatrix8hub__mbt10norn__core17trace__node__kind(index, id) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(index.nodes, id);
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _m = _Object._0;
      return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "kind"), "");
    } else {
      return "";
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core11j__get__num(m, key) {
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
function _M0FP37xmatrix8hub__mbt10norn__core24trace__node__span__lines(index, id) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(index.nodes, id);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _m = _Object._0;
        const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_m, "span");
        if (_bind$2 === undefined) {
          return undefined;
        } else {
          const _Some$2 = _bind$2;
          const _span = _Some$2;
          const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_span, "start");
          let s_line;
          if (_bind$3 === undefined) {
            s_line = 1;
          } else {
            const _Some$3 = _bind$3;
            const _st = _Some$3;
            s_line = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__num(_st, "line"), 1));
          }
          const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_span, "end");
          let e_line;
          if (_bind$4 === undefined) {
            e_line = s_line;
          } else {
            const _Some$3 = _bind$4;
            const _en = _Some$3;
            e_line = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__num(_en, "line"), s_line + 0));
          }
          return { _0: s_line, _1: e_line };
        }
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt10norn__core25trace__enclosing__let__id(index, node_id) {
  let cur = node_id;
  while (true) {
    const _bind = cur;
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _cid = _Some;
      if (_M0FP37xmatrix8hub__mbt10norn__core17trace__node__kind(index, _cid) === "Let") {
        return _cid;
      }
      cur = _M0MPB3Map3getGssE(index.parent_of, _cid);
      continue;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt10norn__core31trace__enclosing__statement__id(index, node_id) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core25trace__enclosing__let__id(index, node_id);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _lid = _Some;
    return _lid;
  }
  let cur = node_id;
  while (true) {
    if (_M0MPB3Map8containsGsbE(index.top_set, cur)) {
      return cur;
    }
    const _bind$2 = _M0MPB3Map3getGssE(index.parent_of, cur);
    if (_bind$2 === undefined) {
      return cur;
    } else {
      const _Some = _bind$2;
      const _parent = _Some;
      const pkind = _M0FP37xmatrix8hub__mbt10norn__core17trace__node__kind(index, _parent);
      if (pkind === "Block" || pkind === "Case") {
        return cur;
      }
      cur = _parent;
    }
    continue;
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core33trace__collect__referenced__names(node, out) {
  const stack = new _M0TPB5ArrayGRPC14json4JsonE([node], 1);
  _L: while (true) {
    if (stack.len > 0) {
      const _p = _M0MPC15array5Array3popGUsRPC14json4JsonEE(stack);
      let item;
      if (_p === undefined) {
        item = $panic();
      } else {
        const _p$2 = _p;
        item = _p$2;
      }
      switch (item.$tag) {
        case 5: {
          const _Array = item;
          const _arr = _Array._0;
          const _bind = _arr.len;
          const _bind$2 = _arr.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind) {
              const entry = _bind$2[_];
              _M0MPC15array5Array4pushGUssEE(stack, entry);
              _tmp = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          break;
        }
        case 6: {
          const _Object = item;
          const _m = _Object._0;
          const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "kind");
          let kind;
          if (_bind$3 === undefined) {
            continue _L;
          } else {
            const _Some = _bind$3;
            kind = _Some;
          }
          if (kind === "Identifier") {
            const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "name");
            if (_bind$4 === undefined) {
            } else {
              const _Some = _bind$4;
              const _n = _Some;
              _M0MPB3Map3setGsbE(out, _n, true);
            }
            continue _L;
          }
          const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
          while (true) {
            const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
            if (_bind$4 === undefined) {
              break;
            } else {
              const _Some = _bind$4;
              const _x = _Some;
              const _k = _x._0;
              const _v = _x._1;
              if (_k === "kind" || (_k === "span" || _k === "__id")) {
                continue;
              }
              _M0MPC15array5Array4pushGUssEE(stack, _v);
              continue;
            }
          }
          break;
        }
      }
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core37trace__is__aggregate__scalar__builtin(qname) {
  return qname === "List.length" || (qname === "List.isEmpty" || (qname === "String.length" || (qname === "Option.isSome" || (qname === "Option.isNone" || (qname === "Result.isOk" || qname === "Result.isError")))));
}
function _M0FP37xmatrix8hub__mbt10norn__core34trace__is__aggregate__scalar__expr(expr) {
  let m;
  _L: {
    _L$2: {
      if (expr === undefined) {
        break _L$2;
      } else {
        const _Some = expr;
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
    return false;
  }
  const kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "kind"), "");
  if (kind === "Call" || kind === "Pipe") {
    const _bind = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(m, "callee");
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _cm = _Some;
      if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_cm, "kind"), _M0FP37xmatrix8hub__mbt10norn__core34trace__is__aggregate__scalar__exprN6constrS3790)) {
        const qname = `${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_cm, "module"), "")}.${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_cm, "name"), "")}`;
        return _M0FP37xmatrix8hub__mbt10norn__core37trace__is__aggregate__scalar__builtin(qname);
      }
    }
    return false;
  }
  if (kind === "Binary") {
    const op = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "op"), "");
    return op === "==" || (op === "!=" || (op === "<" || (op === "<=" || (op === ">" || (op === ">=" || (op === "+" || (op === "-" || (op === "*" || (op === "/" || (op === "+." || (op === "-." || (op === "*." || (op === "/." || (op === "&&" || op === "||"))))))))))))));
  }
  if (kind === "Unary") {
    const op = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "op"), "");
    return op === "!" || (op === "-" || op === "-.");
  }
  return false;
}
function _M0FP37xmatrix8hub__mbt10norn__core33trace__compute__tainted__bindings(index, private_read_let_ids) {
  const _bind = [];
  const tainted = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = index.user_lets;
  const _bind$3 = _bind$2.len;
  const _bind$4 = _bind$2.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const entry = _bind$4[_];
      if (_M0MPB3Map8containsGsbE(private_read_let_ids, entry.id)) {
        const _bind$5 = entry.binding_name;
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _name = _Some;
          _M0MPB3Map3setGsbE(tainted, _name, true);
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let changed = true;
  while (true) {
    if (changed) {
      changed = false;
      const _bind$5 = index.user_lets;
      const _bind$6 = _bind$5.len;
      const _bind$7 = _bind$5.buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$6) {
          const entry = _bind$7[_];
          _L: {
            const _bind$8 = entry.binding_name;
            let bname;
            if (_bind$8 === undefined) {
              break _L;
            } else {
              const _Some = _bind$8;
              bname = _Some;
            }
            if (_M0MPB3Map8containsGsbE(tainted, bname)) {
              break _L;
            }
            const _bind$9 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(entry.node);
            let val_expr;
            if (_bind$9 === undefined) {
              val_expr = undefined;
            } else {
              const _Some = _bind$9;
              const _m = _Some;
              val_expr = _M0MPB3Map3getGsRPC14json4JsonE(_m, "value");
            }
            if (_M0FP37xmatrix8hub__mbt10norn__core34trace__is__aggregate__scalar__expr(val_expr)) {
              break _L;
            }
            if (val_expr === undefined) {
            } else {
              const _Some = val_expr;
              const _ve = _Some;
              const _bind$10 = [];
              const refs = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$10, 0, 0), undefined);
              _M0FP37xmatrix8hub__mbt10norn__core33trace__collect__referenced__names(_ve, refs);
              const _it = _M0MPB3Map5iter2GsbE(refs);
              while (true) {
                const _bind$11 = _M0MPB5Iter24nextGsbE(_it);
                if (_bind$11 === undefined) {
                  break;
                } else {
                  const _Some$2 = _bind$11;
                  const _x = _Some$2;
                  const _r = _x._0;
                  if (_M0MPB3Map8containsGsbE(tainted, _r)) {
                    _M0MPB3Map3setGsbE(tainted, bname, true);
                    changed = true;
                    break;
                  }
                  continue;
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
      continue;
    } else {
      break;
    }
  }
  return tainted;
}
function _M0FP37xmatrix8hub__mbt10norn__core13is__js__space(cu) {
  return cu === 32 || (cu >= 9 && cu <= 13 || (cu === 160 || (cu === 5760 || (cu >= 8192 && cu <= 8202 || (cu === 8232 || (cu === 8233 || (cu === 8239 || (cu === 8287 || (cu === 12288 || cu === 65279)))))))));
}
function _M0FP37xmatrix8hub__mbt10norn__core8sub__str(s, start, end) {
  const len = s.length;
  const a = start < 0 ? 0 : start > len ? len : start;
  const b = end < a ? a : end > len ? len : end;
  return a === 0 && b === len ? s : b <= a ? "" : s.substring(a, b);
}
function _M0FP37xmatrix8hub__mbt10norn__core8js__trim(s) {
  const len = s.length;
  let a = 0;
  while (true) {
    let _tmp;
    if (a < len) {
      const _p = a;
      _tmp = _M0FP37xmatrix8hub__mbt10norn__core13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
      _tmp = _M0FP37xmatrix8hub__mbt10norn__core13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
  return _M0FP37xmatrix8hub__mbt10norn__core8sub__str(s, a, b);
}
function _M0FP37xmatrix8hub__mbt10norn__core21collapse__ws__trimmed(s) {
  const trimmed = _M0FP37xmatrix8hub__mbt10norn__core8js__trim(s);
  const len = trimmed.length;
  if (len === 0) {
    return "";
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  let chunk_start = 0;
  let changed = false;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob();
      if (_M0FP37xmatrix8hub__mbt10norn__core13is__js__space(c)) {
        let _tmp;
        if (c === 32) {
          let _tmp$2;
          if ((i + 1 | 0) < len) {
            const _p$2 = i + 1 | 0;
            _tmp$2 = !_M0FP37xmatrix8hub__mbt10norn__core13is__js__space(_p$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_p$2) : $oob());
          } else {
            _tmp$2 = false;
          }
          _tmp = _tmp$2;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          i = i + 1 | 0;
        } else {
          changed = true;
          if (i > chunk_start) {
            const _p$2 = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(trimmed, chunk_start, i);
            sb.val = `${sb.val}${_p$2}`;
          }
          _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
          i = i + 1 | 0;
          while (true) {
            let _tmp$2;
            if (i < len) {
              const _p$2 = i;
              _tmp$2 = _M0FP37xmatrix8hub__mbt10norn__core13is__js__space(_p$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_p$2) : $oob());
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
          chunk_start = i;
        }
      } else {
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  if (!changed) {
    return trimmed;
  }
  if (len > chunk_start) {
    const _p = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(trimmed, chunk_start, len);
    sb.val = `${sb.val}${_p}`;
  }
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt10norn__core17civil__from__days(z_in) {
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
function _M0FP37xmatrix8hub__mbt10norn__core8pad__int(n, width) {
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
function _M0FP37xmatrix8hub__mbt10norn__core15format__iso__ms(ms) {
  const days_f = _M0MPC16double6Double5floor(ms / 86400000);
  const rem = _M0MPC16double6Double7to__int(ms - days_f * 86400000);
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core17civil__from__days(_M0MPC16double6Double7to__int(days_f));
  const _year = _bind._0;
  const _month = _bind._1;
  const _day = _bind._2;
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
  const year_str = _year < 0 ? `-${_M0FP37xmatrix8hub__mbt10norn__core8pad__int(-_year | 0, 6)}` : _year > 9999 ? `+${_M0FP37xmatrix8hub__mbt10norn__core8pad__int(_year, 6)}` : _M0FP37xmatrix8hub__mbt10norn__core8pad__int(_year, 4);
  return `${year_str}-${_M0FP37xmatrix8hub__mbt10norn__core8pad__int(_month, 2)}-${_M0FP37xmatrix8hub__mbt10norn__core8pad__int(_day, 2)}T${_M0FP37xmatrix8hub__mbt10norn__core8pad__int(hour, 2)}:${_M0FP37xmatrix8hub__mbt10norn__core8pad__int(minute, 2)}:${_M0FP37xmatrix8hub__mbt10norn__core8pad__int(second, 2)}.${_M0FP37xmatrix8hub__mbt10norn__core8pad__int(millis, 3)}Z`;
}
function _M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(m, key) {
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
function _M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(m, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      switch (_x.$tag) {
        case 1: {
          return _M0FP37xmatrix8hub__mbt10norn__core12j__get__boolN6constrS3905;
        }
        case 2: {
          return _M0FP37xmatrix8hub__mbt10norn__core12j__get__boolN6constrS3906;
        }
        default: {
          break _L;
        }
      }
    }
  }
  return -1;
}
function _M0FP37xmatrix8hub__mbt10norn__core17parse__int64__str(raw) {
  const s = _M0FP37xmatrix8hub__mbt10norn__core8js__trim(raw);
  const len = s.length;
  if (len === 0) {
    return undefined;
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
function _M0FP37xmatrix8hub__mbt10norn__core25format__duration__ms__str(raw) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core17parse__int64__str(raw);
  if (_bind === undefined) {
    return `${raw}ms`;
  } else {
    const _Some = _bind;
    const _ms = _Some;
    if (BigInt.asUintN(64, _ms) !== BigInt.asUintN(64, 0n)) {
      if (604800000n === 0n) {
        $panic();
      }
      if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, _ms) % BigInt.asIntN(64, 604800000n))) === BigInt.asUintN(64, 0n)) {
        if (604800000n === 0n) {
          $panic();
        }
        return `${_M0MPC15int645Int6418to__string_2einner(BigInt.asUintN(64, BigInt.asIntN(64, _ms) / BigInt.asIntN(64, 604800000n)), 10)}w`;
      } else {
        if (86400000n === 0n) {
          $panic();
        }
        if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, _ms) % BigInt.asIntN(64, 86400000n))) === BigInt.asUintN(64, 0n)) {
          if (86400000n === 0n) {
            $panic();
          }
          return `${_M0MPC15int645Int6418to__string_2einner(BigInt.asUintN(64, BigInt.asIntN(64, _ms) / BigInt.asIntN(64, 86400000n)), 10)}d`;
        } else {
          if (3600000n === 0n) {
            $panic();
          }
          if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, _ms) % BigInt.asIntN(64, 3600000n))) === BigInt.asUintN(64, 0n)) {
            if (3600000n === 0n) {
              $panic();
            }
            return `${_M0MPC15int645Int6418to__string_2einner(BigInt.asUintN(64, BigInt.asIntN(64, _ms) / BigInt.asIntN(64, 3600000n)), 10)}h`;
          } else {
            if (60000n === 0n) {
              $panic();
            }
            if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, _ms) % BigInt.asIntN(64, 60000n))) === BigInt.asUintN(64, 0n)) {
              if (60000n === 0n) {
                $panic();
              }
              return `${_M0MPC15int645Int6418to__string_2einner(BigInt.asUintN(64, BigInt.asIntN(64, _ms) / BigInt.asIntN(64, 60000n)), 10)}m`;
            } else {
              return `${_M0MPC15int645Int6418to__string_2einner(_ms, 10)}ms`;
            }
          }
        }
      }
    } else {
      return "0ms";
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core13join__strings(items, sep) {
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
function _M0FP37xmatrix8hub__mbt10norn__core18parse__double__str(raw) {
  const s = _M0FP37xmatrix8hub__mbt10norn__core8js__trim(raw);
  if (s.length === 0) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  let parsed;
  let _try_err;
  _L: {
    _L$2: {
      const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(s, 0, s.length), 128, false, false);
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
      const _x = _Ok._0;
      if (_x.$tag === 3) {
        const _Number = _x;
        const _n = _Number._0;
        return new _M0DTPC16option6OptionGdE4Some(_n);
      } else {
        break _L$2;
      }
    } else {
      break _L$2;
    }
  }
  return _M0DTPC16option6OptionGdE4None__;
}
function _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(val) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(val);
  let m;
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    m = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "type");
  let typ;
  if (_bind$2 === undefined) {
    return "";
  } else {
    const _Some = _bind$2;
    typ = _Some;
  }
  _L: {
    switch (typ) {
      case "unit": {
        return "()";
      }
      case "bool": {
        const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(m, "value");
        if (_bind$3 === -1) {
          return "false";
        } else {
          const _Some = _bind$3;
          const _x = _Some;
          if (_x === true) {
            return "true";
          } else {
            return "false";
          }
        }
      }
      case "string": {
        break _L;
      }
      case "int": {
        break _L;
      }
      case "float": {
        break _L;
      }
      case "time": {
        const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "value");
        let ms;
        if (_bind$4 === undefined) {
          ms = 0;
        } else {
          const _Some = _bind$4;
          const _raw = _Some;
          ms = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core18parse__double__str(_raw), 0);
        }
        return _M0FP37xmatrix8hub__mbt10norn__core15format__iso__ms(ms);
      }
      case "duration": {
        return _M0FP37xmatrix8hub__mbt10norn__core25format__duration__ms__str(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "value"), "0"));
      }
      case "participant": {
        const name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "name"), "");
        if (name === "anyOf") {
          const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(m, "labels");
          const _bind$5 = [];
          const labels = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined));
          const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(labels, "of");
          let of_str;
          if (_bind$6 === undefined) {
            of_str = "";
          } else {
            const _Some = _bind$6;
            const _v = _Some;
            of_str = _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(_v);
          }
          const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(labels, "except");
          if (_bind$7 === undefined) {
            return `anyOf(${of_str})`;
          } else {
            const _Some = _bind$7;
            const _ex = _Some;
            if (_ex.$tag === 0) {
              return `anyOf(${of_str})`;
            } else {
              return `anyOf(${of_str}, ~except=${_M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(_ex)})`;
            }
          }
        } else {
          const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "instance");
          if (_bind$5 === undefined) {
            return `@${name}`;
          } else {
            const _Some = _bind$5;
            const _inst = _Some;
            return `@${name}:${_inst}`;
          }
        }
      }
      case "ref": {
        return `${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "kind"), "")}\"${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "value"), "")}\"`;
      }
      case "variant": {
        const name$2 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "name"), "");
        const args = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(m, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        if (args.len === 0) {
          return name$2;
        } else {
          const parts = new _M0TPB5ArrayGsE([], 0);
          const _bind$5 = args.len;
          const _bind$6 = args.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind$5) {
              const a = _bind$6[_];
              _M0MPC15array5Array4pushGUssEE(parts, _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(a));
              _tmp = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          return `${name$2}(${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(parts, ", ")})`;
        }
      }
      case "list": {
        const vals = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(m, "values"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const parts = new _M0TPB5ArrayGsE([], 0);
        const _bind$5 = vals.len;
        const _bind$6 = vals.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind$5) {
            const v = _bind$6[_];
            _M0MPC15array5Array4pushGUssEE(parts, _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(v));
            _tmp = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return `[${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(parts, ", ")}]`;
      }
      case "tuple": {
        const vals$2 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(m, "values"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const parts$2 = new _M0TPB5ArrayGsE([], 0);
        const _bind$7 = vals$2.len;
        const _bind$8 = vals$2.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$7) {
            const v = _bind$8[_];
            _M0MPC15array5Array4pushGUssEE(parts$2, _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(v));
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return `(${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(parts$2, ", ")})`;
      }
      case "record": {
        const _tmp$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(m, "fields");
        const _bind$9 = [];
        const fields = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$3, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined));
        const parts$3 = new _M0TPB5ArrayGsE([], 0);
        const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(fields);
        while (true) {
          const _bind$10 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
          if (_bind$10 === undefined) {
            break;
          } else {
            const _Some = _bind$10;
            const _x = _Some;
            const _k = _x._0;
            const _v = _x._1;
            _M0MPC15array5Array4pushGUssEE(parts$3, `${_k}: ${_M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(_v)}`);
            continue;
          }
        }
        return `{${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(parts$3, ", ")}}`;
      }
      case "closure": {
        return "<function>";
      }
      case "builtin": {
        return "<function>";
      }
      case "request": {
        return `<request ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "id"), "")}>`;
      }
      case "source": {
        return `<${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "kind"), "")} ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "name"), "")}>`;
      }
      case "opaque": {
        return `<${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "library"), "")}.${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "typeName"), "")}>`;
      }
      default: {
        return "";
      }
    }
  }
  return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "value"), "");
}
function _M0FP37xmatrix8hub__mbt10norn__core28trace__compact__inline__text(val) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(val);
  let m;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    m = _Some;
  }
  const typ = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "type"), "");
  _L: {
    _L$2: {
      switch (typ) {
        case "int": {
          break _L$2;
        }
        case "float": {
          break _L$2;
        }
        case "bool": {
          const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(m, "value");
          if (_bind$2 === -1) {
            return "false";
          } else {
            const _Some = _bind$2;
            const _x = _Some;
            if (_x === true) {
              return "true";
            } else {
              return "false";
            }
          }
        }
        case "string": {
          const collapsed = _M0FP37xmatrix8hub__mbt10norn__core21collapse__ws__trimmed(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "value"), ""));
          const clipped = collapsed.length > 72 ? `${_M0FP37xmatrix8hub__mbt10norn__core8sub__str(collapsed, 0, 71)}…` : collapsed;
          return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6String(clipped), false, 0, undefined);
        }
        case "time": {
          const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "value");
          let ms;
          if (_bind$3 === undefined) {
            ms = 0;
          } else {
            const _Some = _bind$3;
            const _raw = _Some;
            ms = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core18parse__double__str(_raw), 0);
          }
          return _M0FP37xmatrix8hub__mbt10norn__core15format__iso__ms(ms);
        }
        case "duration": {
          break _L;
        }
        case "participant": {
          break _L;
        }
        case "ref": {
          break _L;
        }
        case "variant": {
          const name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "name"), "");
          if (name === "Action") {
            return undefined;
          }
          const args = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(m, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
          if (name === "None" && args.len === 0) {
            return _M0FP37xmatrix8hub__mbt10norn__core28trace__compact__inline__textN6constrS4002;
          }
          if (name === "Some" && args.len === 1) {
            if (0 >= args.len) {
              $panic();
            }
            const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core28trace__compact__inline__text(args.buf[0]);
            let _tmp;
            if (_bind$4 === undefined) {
              _tmp = _M0FP37xmatrix8hub__mbt10norn__core28trace__compact__inline__textN6constrS4003;
            } else {
              const _Some = _bind$4;
              const _inner = _Some;
              _tmp = `Some(${_inner})`;
            }
            return _tmp;
          }
          if (args.len === 0) {
            return name;
          }
          return undefined;
        }
        default: {
          return undefined;
        }
      }
    }
    return _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "value");
  }
  return _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(val);
}
function _M0FP37xmatrix8hub__mbt10norn__core36trace__is__opaque__definition__value(val) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(val);
  if (_bind === undefined) {
    return true;
  } else {
    const _Some = _bind;
    const _m = _Some;
    const typ = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "type"), "");
    if (typ === "closure" || (typ === "builtin" || (typ === "unit" || typ === "source"))) {
      return true;
    }
    if (typ === "variant" && _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "name"), _M0FP37xmatrix8hub__mbt10norn__core36trace__is__opaque__definition__valueN6constrS4025)) {
      return true;
    }
    return false;
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core20compact__type__label(val) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(val);
  let m;
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    m = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "type");
  let typ;
  if (_bind$2 === undefined) {
    return "";
  } else {
    const _Some = _bind$2;
    typ = _Some;
  }
  switch (typ) {
    case "unit": {
      return "unit";
    }
    case "bool": {
      return "bool";
    }
    case "int": {
      return "int";
    }
    case "float": {
      return "float";
    }
    case "string": {
      return "string";
    }
    case "time": {
      return "time";
    }
    case "duration": {
      return "duration";
    }
    case "participant": {
      return "participant";
    }
    case "ref": {
      return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "kind"), "ref");
    }
    case "list": {
      return `list<${_M0MPC13int3Int18to__string_2einner(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(m, "values"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)).len, 10)}>`;
    }
    case "tuple": {
      return `tuple<${_M0MPC13int3Int18to__string_2einner(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(m, "values"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)).len, 10)}>`;
    }
    case "record": {
      const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(m, "fields");
      const _bind$3 = [];
      const _p = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
      const count = _p.size;
      return count > 0 ? `record(${_M0MPC13int3Int18to__string_2einner(count, 10)})` : "record";
    }
    case "variant": {
      const name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "name"), "");
      const args = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(m, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
      return args.len > 0 ? `${name}(…)` : name;
    }
    case "opaque": {
      return `${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "library"), "")}.${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "typeName"), "")}`;
    }
    case "closure": {
      return "fn";
    }
    case "builtin": {
      return "fn";
    }
    case "request": {
      return "request";
    }
    case "source": {
      return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "kind"), "source");
    }
    default: {
      return typ;
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core19bound__eval__string(raw, state) {
  if (raw.length <= 4000) {
    return raw;
  }
  state.truncated = true;
  return `${_M0FP37xmatrix8hub__mbt10norn__core8sub__str(raw, 0, 4000)}…`;
}
function _M0FP37xmatrix8hub__mbt10norn__core26norn__val__to__plain__json(val, depth, state) {
  let _tmp = val;
  let _tmp$2 = depth;
  _L: while (true) {
    const val$2 = _tmp;
    const depth$2 = _tmp$2;
    if (depth$2 > 6) {
      state.truncated = true;
      const _p = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(_M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(val$2), 0, 120);
      return new _M0DTPC14json4Json6String(_p);
    }
    const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(val$2);
    let m;
    if (_bind === undefined) {
      return _M0DTPC14json4Json4Null__;
    } else {
      const _Some = _bind;
      m = _Some;
    }
    const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "type");
    let typ;
    if (_bind$2 === undefined) {
      return _M0DTPC14json4Json4Null__;
    } else {
      const _Some = _bind$2;
      typ = _Some;
    }
    _L$2: {
      _L$3: {
        switch (typ) {
          case "unit": {
            return _M0DTPC14json4Json4Null__;
          }
          case "bool": {
            const _p = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(m, "value"), false);
            return _p ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__;
          }
          case "int": {
            const raw = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "value"), "0");
            const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core17parse__int64__str(raw);
            if (_bind$3 === undefined) {
              return new _M0DTPC14json4Json6String(raw);
            } else {
              const _Some = _bind$3;
              const _n = _Some;
              if (BigInt.asIntN(64, _n) >= BigInt.asIntN(64, 18437736874454810625n) && BigInt.asIntN(64, _n) <= BigInt.asIntN(64, 9007199254740991n)) {
                const _p$2 = $f64_convert_i64(BigInt.asIntN(64, _n));
                const _p$3 = undefined;
                return new _M0DTPC14json4Json6Number(_p$2, _p$3);
              } else {
                return new _M0DTPC14json4Json6String(raw);
              }
            }
          }
          case "float": {
            const raw$2 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "value"), "0");
            const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core18parse__double__str(raw$2);
            if (_bind$4.$tag === 1) {
              const _Some = _bind$4;
              const _n = _Some._0;
              if (!(_n !== _n) && !(_n > _M0FPB18double__max__value || _n < _M0FPB18double__min__value)) {
                const _p$2 = undefined;
                return new _M0DTPC14json4Json6Number(_n, _p$2);
              } else {
                return new _M0DTPC14json4Json6String(raw$2);
              }
            } else {
              return new _M0DTPC14json4Json6String(raw$2);
            }
          }
          case "string": {
            const _p$2 = _M0FP37xmatrix8hub__mbt10norn__core19bound__eval__string(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "value"), ""), state);
            return new _M0DTPC14json4Json6String(_p$2);
          }
          case "time": {
            const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "value");
            let ms;
            if (_bind$5 === undefined) {
              ms = 0;
            } else {
              const _Some = _bind$5;
              const _raw = _Some;
              ms = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core18parse__double__str(_raw), 0);
            }
            const _p$3 = _M0FP37xmatrix8hub__mbt10norn__core15format__iso__ms(ms);
            return new _M0DTPC14json4Json6String(_p$3);
          }
          case "duration": {
            break _L$3;
          }
          case "participant": {
            break _L$3;
          }
          case "ref": {
            break _L$3;
          }
          case "closure": {
            break _L$3;
          }
          case "builtin": {
            break _L$3;
          }
          case "request": {
            break _L$3;
          }
          case "source": {
            break _L$3;
          }
          case "opaque": {
            const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(m, "value");
            if (_bind$6 === undefined) {
              return _M0DTPC14json4Json4Null__;
            } else {
              const _Some = _bind$6;
              const _inner = _Some;
              _tmp = _inner;
              _tmp$2 = depth$2 + 1 | 0;
              continue _L;
            }
          }
          case "list": {
            break _L$2;
          }
          case "tuple": {
            break _L$2;
          }
          case "record": {
            const _tmp$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(m, "fields");
            const _bind$7 = [];
            const fields = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$3, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined));
            const _bind$8 = [];
            const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
            let count = 0;
            const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(fields);
            while (true) {
              const _bind$9 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
              if (_bind$9 === undefined) {
                break;
              } else {
                const _Some = _bind$9;
                const _x = _Some;
                const _k = _x._0;
                const _v = _x._1;
                if (count >= 64) {
                  state.truncated = true;
                  break;
                }
                _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _M0FP37xmatrix8hub__mbt10norn__core26norn__val__to__plain__json(_v, depth$2 + 1 | 0, state));
                count = count + 1 | 0;
                continue;
              }
            }
            return new _M0DTPC14json4Json6Object(out);
          }
          case "variant": {
            const name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "name"), "");
            const args = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(m, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
            if (name === "None" && args.len === 0) {
              return _M0DTPC14json4Json4Null__;
            }
            if (name === "Some" && args.len === 1) {
              if (0 >= args.len) {
                $panic();
              }
              _tmp = args.buf[0];
              _tmp$2 = depth$2 + 1 | 0;
              continue _L;
            }
            if (args.len === 0) {
              return new _M0DTPC14json4Json6String(name);
            }
            const _bind$9 = [];
            const out$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
            if (args.len === 1) {
              if (0 >= args.len) {
                $panic();
              }
              _M0MPB3Map3setGsRPC14json4JsonE(out$2, name, _M0FP37xmatrix8hub__mbt10norn__core26norn__val__to__plain__json(args.buf[0], depth$2 + 1 | 0, state));
            } else {
              const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
              const _bind$10 = args.len;
              const _bind$11 = args.buf;
              let _tmp$4 = 0;
              while (true) {
                const _ = _tmp$4;
                if (_ < _bind$10) {
                  const a = _bind$11[_];
                  _M0MPC15array5Array4pushGUssEE(arr, _M0FP37xmatrix8hub__mbt10norn__core26norn__val__to__plain__json(a, depth$2 + 1 | 0, state));
                  _tmp$4 = _ + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              _M0MPB3Map3setGsRPC14json4JsonE(out$2, name, new _M0DTPC14json4Json5Array(arr));
            }
            return new _M0DTPC14json4Json6Object(out$2);
          }
          default: {
            return _M0DTPC14json4Json4Null__;
          }
        }
      }
      const _p = _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(val$2);
      return new _M0DTPC14json4Json6String(_p);
    }
    const vals = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(m, "values"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    const total = vals.len;
    let limit;
    if (total > 100) {
      state.truncated = true;
      limit = 100;
    } else {
      limit = total;
    }
    const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    let _tmp$3 = 0;
    while (true) {
      const i = _tmp$3;
      if (i < limit) {
        if (i < 0 || i >= vals.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGUssEE(out, _M0FP37xmatrix8hub__mbt10norn__core26norn__val__to__plain__json(vals.buf[i], depth$2 + 1 | 0, state));
        _tmp$3 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0DTPC14json4Json5Array(out);
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core22unwrap__answered__json(val) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(val);
  if (_bind === undefined) {
    return val;
  } else {
    const _Some = _bind;
    const _m = _Some;
    if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "type"), _M0FP37xmatrix8hub__mbt10norn__core22unwrap__answered__jsonN6constrS4101) && _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "name"), _M0FP37xmatrix8hub__mbt10norn__core22unwrap__answered__jsonN6constrS4102)) {
      const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_m, "args");
      if (_bind$2 === undefined) {
        return val;
      } else {
        const _Some$2 = _bind$2;
        const _args = _Some$2;
        if (_args.len === 1) {
          if (0 >= _args.len) {
            $panic();
          }
          return _args.buf[0];
        } else {
          return val;
        }
      }
    } else {
      return val;
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core38norn__value__to__evaluated__value__obj(raw) {
  const val = _M0FP37xmatrix8hub__mbt10norn__core22unwrap__answered__json(raw);
  const state = new _M0TP37xmatrix8hub__mbt10norn__core14EvalBoundState(false);
  const plain = _M0FP37xmatrix8hub__mbt10norn__core26norn__val__to__plain__json(val, 0, state);
  const type_label = _M0FP37xmatrix8hub__mbt10norn__core20compact__type__label(val);
  const _tmp = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(val);
  const _bind = [];
  const m = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const typ = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "type"), "opaque");
  let kind;
  switch (typ) {
    case "float": {
      kind = "number";
      break;
    }
    case "closure": {
      kind = "opaque";
      break;
    }
    case "builtin": {
      kind = "opaque";
      break;
    }
    case "request": {
      kind = "opaque";
      break;
    }
    case "source": {
      kind = "opaque";
      break;
    }
    default: {
      kind = typ;
    }
  }
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", new _M0DTPC14json4Json6String(kind));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "typeLabel", new _M0DTPC14json4Json6String(type_label));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "value", plain);
  if (typ === "variant") {
    const _p = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "name"), "");
    _M0MPB3Map3setGsRPC14json4JsonE(out, "variantName", new _M0DTPC14json4Json6String(_p));
  }
  if (typ === "list") {
    const _p = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(m, "values"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)).len + 0;
    const _p$2 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "totalItems", new _M0DTPC14json4Json6Number(_p, _p$2));
  }
  if (state.truncated) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "truncated", _M0DTPC14json4Json4True__);
  }
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__val(val) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(val);
  let m;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    m = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "type");
  let typ;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    typ = _Some;
  }
  if (typ === "variant" && _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "name"), _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__valN6constrS4121)) {
    return _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__valN6constrS4122;
  }
  if (typ === "record") {
    const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(m, "fields");
    const _bind$3 = [];
    const fields = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
    const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(fields, "body");
    let body;
    if (_bind$4 === undefined) {
      const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(fields, "before");
      if (_bind$5 === undefined) {
        body = _M0MPB3Map3getGsRPC14json4JsonE(fields, "rows");
      } else {
        const _Some = _bind$5;
        const _b = _Some;
        body = _b;
      }
    } else {
      const _Some = _bind$4;
      const _b = _Some;
      body = _b;
    }
    if (body === undefined) {
    } else {
      const _Some = body;
      const _b = _Some;
      const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(_b);
      if (_bind$5 === undefined) {
      } else {
        const _Some$2 = _bind$5;
        const _bm = _Some$2;
        const bt = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_bm, "type"), "");
        if (bt === "list") {
          return `list<${_M0MPC13int3Int18to__string_2einner(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_bm, "values"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)).len, 10)}>`;
        }
        if (bt === "record") {
          const _tmp$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_bm, "fields");
          const _bind$6 = [];
          const _p = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined));
          return `record(${_M0MPC13int3Int18to__string_2einner(_p.size, 10)})`;
        }
        if (bt === "unit") {
          return _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__valN6constrS4123;
        }
        return bt;
      }
    }
    const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(fields, "digest");
    if (_bind$5 === undefined) {
    } else {
      const _Some = _bind$5;
      const _x = _Some;
      if (_x.$tag === 0) {
      } else {
        return _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__valN6constrS4124;
      }
    }
    return _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__valN6constrS4125;
  }
  const lbl = _M0FP37xmatrix8hub__mbt10norn__core20compact__type__label(val);
  return lbl.length > 0 ? lbl : undefined;
}
function _M0FP37xmatrix8hub__mbt10norn__core30trace__project__binding__value(val, tainted) {
  if (_M0FP37xmatrix8hub__mbt10norn__core36trace__is__opaque__definition__value(val)) {
    return { _0: undefined, _1: undefined, _2: undefined, _3: false };
  }
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(val);
  let typ;
  if (_bind === undefined) {
    typ = "";
  } else {
    const _Some = _bind;
    const _m = _Some;
    typ = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "type"), "");
  }
  if (tainted) {
    if (typ === "int" || (typ === "float" || typ === "bool")) {
      return { _0: undefined, _1: _M0FP37xmatrix8hub__mbt10norn__core28trace__compact__inline__text(val), _2: _M0FP37xmatrix8hub__mbt10norn__core38norn__value__to__evaluated__value__obj(val), _3: false };
    }
    return { _0: _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__val(val), _1: undefined, _2: undefined, _3: true };
  }
  const evaluated = _M0FP37xmatrix8hub__mbt10norn__core38norn__value__to__evaluated__value__obj(val);
  const inline_text = _M0FP37xmatrix8hub__mbt10norn__core28trace__compact__inline__text(val);
  const is_container = typ === "list" || (typ === "record" || typ === "tuple");
  let shape;
  if (is_container) {
    const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(evaluated);
    if (_bind$2 === undefined) {
      shape = undefined;
    } else {
      const _Some = _bind$2;
      const _em = _Some;
      shape = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_em, "typeLabel");
    }
  } else {
    shape = undefined;
  }
  return { _0: shape, _1: inline_text, _2: evaluated, _3: false };
}
function _M0FP37xmatrix8hub__mbt10norn__core31trace__format__failure__outcome(val) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(val);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _m = _Some;
    if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "type"), _M0FP37xmatrix8hub__mbt10norn__core31trace__format__failure__outcomeN6constrS4166)) {
      const name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "name"), "");
      const args = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_m, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
      if ((name === "Broke" || name === "Refused") && args.len > 0) {
        if (0 >= args.len) {
          $panic();
        }
        const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(args.buf[0]);
        if (_bind$2 === undefined) {
        } else {
          const _Some$2 = _bind$2;
          const _am = _Some$2;
          if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_am, "type"), _M0FP37xmatrix8hub__mbt10norn__core31trace__format__failure__outcomeN6constrS4167)) {
            return _M0FP37xmatrix8hub__mbt10norn__core8sub__str(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_am, "value"), ""), 0, 120);
          }
        }
      }
      return name;
    }
  }
  return _M0FP37xmatrix8hub__mbt10norn__core8sub__str(_M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(val), 0, 120);
}
function _M0FP37xmatrix8hub__mbt10norn__core28trace__resolve__user__anchor(user_nodes, site, call_stack) {
  if (site === undefined) {
  } else {
    const _Some = site;
    const _s = _Some;
    if (_s.length > 0 && _M0MPB3Map8containsGsbE(user_nodes, _s)) {
      return _s;
    }
  }
  let i = call_stack.len - 1 | 0;
  while (true) {
    if (i >= 0) {
      const _bind = i;
      if (_bind < 0 || _bind >= call_stack.len) {
        $panic();
      }
      const caller = call_stack.buf[_bind];
      if (_M0MPB3Map8containsGsbE(user_nodes, caller)) {
        return caller;
      }
      i = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt10norn__core11j__str__arr(m, key) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(m, key);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _arr = _Some;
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
          _M0MPC15array5Array4pushGUssEE(out, _s);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt10norn__core34trace__resolve__bindings__internal(index, observed, requests) {
  const _bind = [];
  const out = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const site_by_id = _M0MPB3Map3MapGsUOsRPB5ArrayGsEEE(new _M0TPB9ArrayViewGUsUOsRPB5ArrayGsEEEE(_bind$2, 0, 0), undefined);
  const _bind$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(observed, "requestSites"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$4) {
      const rs = _bind$5[_];
      const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(rs);
      if (_bind$6 === undefined) {
      } else {
        const _Some = _bind$6;
        const _rsm = _Some;
        const req_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rsm, "requestId"), "");
        if (req_id.length > 0) {
          _M0MPB3Map3setGsUOsRPB5ArrayGsEEE(site_by_id, req_id, { _0: _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rsm, "site"), _1: _M0FP37xmatrix8hub__mbt10norn__core11j__str__arr(_rsm, "callStack") });
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = requests.len;
  const _bind$7 = requests.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$6) {
      const req_val = _bind$7[_];
      _L: {
        const _bind$8 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(req_val);
        let req;
        if (_bind$8 === undefined) {
          break _L;
        } else {
          const _Some = _bind$8;
          req = _Some;
        }
        const req_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "id"), "");
        const _bind$9 = _M0MPB3Map3getGsUOsRPB5ArrayGsEEE(site_by_id, req_id);
        let prov;
        if (_bind$9 === undefined) {
          const rs = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "site");
          const rcs = _M0FP37xmatrix8hub__mbt10norn__core11j__str__arr(req, "callStack");
          _L$2: {
            _L$3: {
              if (rs === undefined) {
                if (rcs.len > 0) {
                  break _L$3;
                } else {
                  prov = undefined;
                }
              } else {
                break _L$3;
              }
              break _L$2;
            }
            prov = { _0: rs, _1: rcs };
          }
        } else {
          const _Some = _bind$9;
          const _p = _Some;
          prov = _p;
        }
        let _bind$10;
        if (prov === undefined) {
          break _L;
        } else {
          const _Some = prov;
          _bind$10 = _Some;
        }
        const _site = _bind$10._0;
        const _call_stack = _bind$10._1;
        const _bind$11 = _M0FP37xmatrix8hub__mbt10norn__core28trace__resolve__user__anchor(index.user_nodes, _site, _call_stack);
        let anchor;
        if (_bind$11 === undefined) {
          break _L;
        } else {
          const _Some = _bind$11;
          anchor = _Some;
        }
        const candidates = new _M0TPB5ArrayGsE([anchor], 1);
        let i = _call_stack.len - 1 | 0;
        while (true) {
          if (i >= 0) {
            const _bind$12 = i;
            if (_bind$12 < 0 || _bind$12 >= _call_stack.len) {
              $panic();
            }
            const c = _call_stack.buf[_bind$12];
            if (_M0MPB3Map8containsGsbE(index.user_nodes, c)) {
              _M0MPC15array5Array4pushGUssEE(candidates, c);
            }
            i = i - 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$12 = candidates.len;
        const _bind$13 = candidates.buf;
        let _tmp$3 = 0;
        while (true) {
          const _$2 = _tmp$3;
          if (_$2 < _bind$12) {
            const cand = _bind$13[_$2];
            const _bind$14 = _M0FP37xmatrix8hub__mbt10norn__core25trace__enclosing__let__id(index, cand);
            if (_bind$14 === undefined) {
            } else {
              const _Some = _bind$14;
              const _let_id = _Some;
              const _bind$15 = _M0MPB3Map3getGsRPC14json4JsonE(index.nodes, _let_id);
              if (_bind$15 === undefined) {
              } else {
                const _Some$2 = _bind$15;
                const _x = _Some$2;
                if (_x.$tag === 6) {
                  const _Object = _x;
                  const _lm = _Object._0;
                  const _bind$16 = _M0FP37xmatrix8hub__mbt10norn__core24trace__binding__name__of(_M0MPB3Map3getGsRPC14json4JsonE(_lm, "pattern"));
                  if (_bind$16 === undefined) {
                  } else {
                    const _Some$3 = _bind$16;
                    const _name = _Some$3;
                    _M0MPB3Map3setGssE(out, req_id, _name);
                    break;
                  }
                }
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
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt10norn__core23trace__status__priority(status) {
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
    case "done": {
      return 3;
    }
    case "skipped": {
      return 2;
    }
    default: {
      return 1;
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core22trace__draft__to__json(d) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = d.start_line + 0;
  const _p$2 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(m, "startLine", new _M0DTPC14json4Json6Number(_p, _p$2));
  const _p$3 = d.end_line + 0;
  const _p$4 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(m, "endLine", new _M0DTPC14json4Json6Number(_p$3, _p$4));
  const _p$5 = d.anchor_line + 0;
  const _p$6 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(m, "anchorLine", new _M0DTPC14json4Json6Number(_p$5, _p$6));
  const _p$7 = d.kind;
  _M0MPB3Map3setGsRPC14json4JsonE(m, "kind", new _M0DTPC14json4Json6String(_p$7));
  const _p$8 = d.status;
  _M0MPB3Map3setGsRPC14json4JsonE(m, "status", new _M0DTPC14json4Json6String(_p$8));
  const _bind$2 = d.binding;
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _b = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "binding", new _M0DTPC14json4Json6String(_b));
  }
  const _bind$3 = d.request_index;
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _ri = _Some;
    const _p$9 = _ri + 0;
    const _p$10 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "requestIndex", new _M0DTPC14json4Json6Number(_p$9, _p$10));
  }
  const _bind$4 = d.shape;
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "shape", new _M0DTPC14json4Json6String(_s));
  }
  const _bind$5 = d.inline_text;
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _it = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "inlineText", new _M0DTPC14json4Json6String(_it));
  }
  const _bind$6 = d.preview;
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _p$9 = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "preview", _p$9);
  }
  if (d.is_private) {
    _M0MPB3Map3setGsRPC14json4JsonE(m, "private", _M0DTPC14json4Json4True__);
  }
  const _bind$7 = d.hits;
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _h = _Some;
    const _p$9 = _h + 0;
    const _p$10 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "hits", new _M0DTPC14json4Json6Number(_p$9, _p$10));
  }
  const _bind$8 = d.note;
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _n = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "note", new _M0DTPC14json4Json6String(_n));
  }
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN13ensure__draftS4286(_env, node_id, kind, status) {
  const drafts = _env._1;
  const index = _env._0;
  const _bind = _M0MPB3Map3getGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(drafts, node_id);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _existing = _Some;
    return _existing;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core24trace__node__span__lines(index, node_id);
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    const _s_line = _x._0;
    const _e_line = _x._1;
    const d = new _M0TP37xmatrix8hub__mbt10norn__core10TraceDraft(_s_line, _e_line, _s_line, kind, status, undefined, undefined, undefined, undefined, undefined, false, undefined, undefined);
    _M0MPB3Map3setGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(drafts, node_id, d);
    return d;
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internal(index, observed, sorted_requests) {
  if (index.top_statements.len === 0) {
    return undefined;
  }
  const _bind = [];
  const request_index_by_id = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < sorted_requests.len) {
      if (idx < 0 || idx >= sorted_requests.len) {
        $panic();
      }
      const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(sorted_requests.buf[idx]);
      if (_bind$2 === undefined) {
      } else {
        const _Some = _bind$2;
        const _rm = _Some;
        const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "id");
        if (_bind$3 === undefined) {
        } else {
          const _Some$2 = _bind$3;
          const _id = _Some$2;
          _M0MPB3Map3setGsiE(request_index_by_id, _id, idx);
        }
      }
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const drafts = _M0MPB3Map3MapGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(new _M0TPB9ArrayViewGUsRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(_bind$2, 0, 0), undefined);
  const _env = { _0: index, _1: drafts };
  const _bind$3 = [];
  const private_read_let_ids = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const _bind$4 = [];
  const request_provenance = _M0MPB3Map3MapGsUOsRPB5ArrayGsEEE(new _M0TPB9ArrayViewGUsUOsRPB5ArrayGsEEEE(_bind$4, 0, 0), undefined);
  const _bind$5 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(observed, "requestSites"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$6 = _bind$5.len;
  const _bind$7 = _bind$5.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$6) {
      const rs = _bind$7[_];
      const _bind$8 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(rs);
      if (_bind$8 === undefined) {
      } else {
        const _Some = _bind$8;
        const _rsm = _Some;
        const req_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rsm, "requestId"), "");
        if (req_id.length > 0) {
          _M0MPB3Map3setGsUOsRPB5ArrayGsEEE(request_provenance, req_id, { _0: _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rsm, "site"), _1: _M0FP37xmatrix8hub__mbt10norn__core11j__str__arr(_rsm, "callStack") });
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$8 = sorted_requests.len;
  const _bind$9 = sorted_requests.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$8) {
      const req_val = _bind$9[_];
      const _bind$10 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(req_val);
      if (_bind$10 === undefined) {
      } else {
        const _Some = _bind$10;
        const _rm = _Some;
        const req_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "id"), "");
        if (req_id.length > 0 && !_M0MPB3Map8containsGsUOsRPB5ArrayGsEEE(request_provenance, req_id)) {
          const rs = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "site");
          const rcs = _M0FP37xmatrix8hub__mbt10norn__core11j__str__arr(_rm, "callStack");
          _L: {
            _L$2: {
              if (rs === undefined) {
                if (rcs.len > 0) {
                  break _L$2;
                }
              } else {
                break _L$2;
              }
              break _L;
            }
            _M0MPB3Map3setGsUOsRPB5ArrayGsEEE(request_provenance, req_id, { _0: rs, _1: rcs });
          }
        }
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$10 = sorted_requests.len;
  const _bind$11 = sorted_requests.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$10) {
      const req_val = _bind$11[_];
      _L: {
        const _bind$12 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(req_val);
        let req;
        if (_bind$12 === undefined) {
          break _L;
        } else {
          const _Some = _bind$12;
          req = _Some;
        }
        const req_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "id"), "");
        const _bind$13 = _M0MPB3Map3getGsiE(request_index_by_id, req_id);
        let req_idx;
        if (_bind$13 === undefined) {
          break _L;
        } else {
          const _Some = _bind$13;
          req_idx = _Some;
        }
        const _bind$14 = _M0MPB3Map3getGsUOsRPB5ArrayGsEEE(request_provenance, req_id);
        let _bind$15;
        if (_bind$14 === undefined) {
          break _L;
        } else {
          const _Some = _bind$14;
          _bind$15 = _Some;
        }
        const _site = _bind$15._0;
        const _call_stack = _bind$15._1;
        const _bind$16 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(req, "action");
        const is_private_read = _bind$16 === undefined ? false : _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "verb"), _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN6constrS4287);
        const user_call_sites = new _M0TPB5ArrayGsE([], 0);
        const _bind$17 = [];
        const seen_sites = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$17, 0, 0), undefined);
        const _bind$18 = _M0FP37xmatrix8hub__mbt10norn__core28trace__resolve__user__anchor(index.user_nodes, _site, _call_stack);
        if (_bind$18 === undefined) {
        } else {
          const _Some = _bind$18;
          const _a = _Some;
          _M0MPB3Map3setGsbE(seen_sites, _a, true);
          _M0MPC15array5Array4pushGUssEE(user_call_sites, _a);
        }
        const _bind$19 = _call_stack.len;
        const _bind$20 = _call_stack.buf;
        let _tmp$5 = 0;
        while (true) {
          const _$2 = _tmp$5;
          if (_$2 < _bind$19) {
            const caller = _bind$20[_$2];
            if (_M0MPB3Map8containsGsbE(index.user_nodes, caller) && !_M0MPB3Map8containsGsbE(seen_sites, caller)) {
              _M0MPB3Map3setGsbE(seen_sites, caller, true);
              _M0MPC15array5Array4pushGUssEE(user_call_sites, caller);
            }
            _tmp$5 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const reply_obj = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(req, "reply");
        let req_status;
        if (reply_obj === undefined) {
          req_status = "waiting";
        } else {
          const _Some = reply_obj;
          const _rm = _Some;
          req_status = _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "tag"), _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN6constrS4288) ? "done" : "failed";
        }
        const _bind$21 = user_call_sites.len;
        const _bind$22 = user_call_sites.buf;
        let _tmp$6 = 0;
        while (true) {
          const _$2 = _tmp$6;
          if (_$2 < _bind$21) {
            const site_id = _bind$22[_$2];
            _L$2: {
              const stmt_id = _M0FP37xmatrix8hub__mbt10norn__core31trace__enclosing__statement__id(index, site_id);
              if (!_M0MPB3Map8containsGsRPC14json4JsonE(index.nodes, stmt_id)) {
                break _L$2;
              }
              const stmt_kind = _M0FP37xmatrix8hub__mbt10norn__core17trace__node__kind(index, stmt_id);
              if (is_private_read && stmt_kind === "Let") {
                _M0MPB3Map3setGsbE(private_read_let_ids, stmt_id, true);
              }
              const _bind$23 = _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN13ensure__draftS4286(_env, stmt_id, stmt_kind === "Let" ? "binding" : "effect", req_status);
              let draft;
              if (_bind$23 === undefined) {
                break _L$2;
              } else {
                const _Some = _bind$23;
                draft = _Some;
              }
              draft.request_index = req_idx;
              draft.hits = _M0MPC16option6Option10unwrap__orGiE(draft.hits, 0) + 1 | 0;
              if (stmt_kind === "Let") {
                const _bind$24 = _M0MPB3Map3getGsRPC14json4JsonE(index.nodes, stmt_id);
                if (_bind$24 === undefined) {
                } else {
                  const _Some = _bind$24;
                  const _x = _Some;
                  if (_x.$tag === 6) {
                    const _Object = _x;
                    const _lm = _Object._0;
                    const _bind$25 = _M0FP37xmatrix8hub__mbt10norn__core24trace__binding__name__of(_M0MPB3Map3getGsRPC14json4JsonE(_lm, "pattern"));
                    if (_bind$25 === undefined) {
                    } else {
                      const _Some$2 = _bind$25;
                      const _name = _Some$2;
                      draft.binding = _name;
                    }
                  }
                }
              }
              if (req_status === "waiting") {
                draft.status = "waiting";
              } else {
                let _tmp$7;
                if (req_status === "failed") {
                  const _p = draft.status;
                  const _p$2 = "waiting";
                  _tmp$7 = !(_p === _p$2);
                } else {
                  _tmp$7 = false;
                }
                if (_tmp$7) {
                  draft.status = "failed";
                  if (reply_obj === undefined) {
                  } else {
                    const _Some = reply_obj;
                    const _rm = _Some;
                    const _bind$24 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "reason");
                    if (_bind$24 === undefined) {
                      const _bind$25 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "tag");
                      if (_bind$25 === undefined) {
                      } else {
                        const _Some$2 = _bind$25;
                        const _tag = _Some$2;
                        draft.note = _tag;
                      }
                    } else {
                      const _Some$2 = _bind$24;
                      const _reason = _Some$2;
                      draft.note = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(_reason, 0, 120);
                    }
                  }
                }
              }
              if (is_private_read) {
                draft.is_private = true;
                if (reply_obj === undefined) {
                } else {
                  const _Some = reply_obj;
                  const _rm = _Some;
                  if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "tag"), _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN6constrS4289)) {
                    const _bind$24 = _M0MPB3Map3getGsRPC14json4JsonE(_rm, "value");
                    if (_bind$24 === undefined) {
                    } else {
                      const _Some$2 = _bind$24;
                      const _rv = _Some$2;
                      const _bind$25 = _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__val(_rv);
                      if (_bind$25 === undefined) {
                      } else {
                        const _Some$3 = _bind$25;
                        const _sh = _Some$3;
                        draft.shape = _sh;
                      }
                    }
                  }
                }
              }
              break _L$2;
            }
            _tmp$6 = _$2 + 1 | 0;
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
  const tainted_names = _M0FP37xmatrix8hub__mbt10norn__core33trace__compute__tainted__bindings(index, private_read_let_ids);
  const _bind$12 = [];
  const taken_branches = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$12, 0, 0), undefined);
  const skipped_branches = new _M0TPB5ArrayGsE([], 0);
  const _bind$13 = [];
  const skipped_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$13, 0, 0), undefined);
  let failed_try_handled = false;
  const _bind$14 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(observed, "events"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$15 = _bind$14.len;
  const _bind$16 = _bind$14.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$15) {
      const ev_val = _bind$16[_];
      _L: {
        const _bind$17 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(ev_val);
        let ev;
        if (_bind$17 === undefined) {
          break _L;
        } else {
          const _Some = _bind$17;
          ev = _Some;
        }
        const kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(ev, "kind"), "");
        if (kind === "bind") {
          const node_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(ev, "node"), "");
          if (!_M0MPB3Map8containsGsbE(index.user_nodes, node_id)) {
            break _L;
          }
          const _p = _M0FP37xmatrix8hub__mbt10norn__core17trace__node__kind(index, node_id);
          const _p$2 = "Let";
          if (!(_p === _p$2)) {
            break _L;
          }
          const _bind$18 = _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN13ensure__draftS4286(_env, node_id, "binding", "done");
          let draft;
          if (_bind$18 === undefined) {
            break _L;
          } else {
            const _Some = _bind$18;
            draft = _Some;
          }
          let bname;
          _L$2: {
            _L$3: {
              const _bind$19 = _M0MPB3Map3getGsRPC14json4JsonE(index.nodes, node_id);
              if (_bind$19 === undefined) {
                break _L$3;
              } else {
                const _Some = _bind$19;
                const _x = _Some;
                if (_x.$tag === 6) {
                  const _Object = _x;
                  const _lm = _Object._0;
                  bname = _M0FP37xmatrix8hub__mbt10norn__core24trace__binding__name__of(_M0MPB3Map3getGsRPC14json4JsonE(_lm, "pattern"));
                } else {
                  break _L$3;
                }
              }
              break _L$2;
            }
            bname = undefined;
          }
          if (bname === undefined) {
          } else {
            const _Some = bname;
            const _n = _Some;
            draft.binding = _n;
          }
          draft.status = "done";
          const prev_hits = _M0MPC16option6Option10unwrap__orGiE(draft.hits, 0);
          draft.hits = prev_hits > 1 ? prev_hits : 1;
          let is_tainted;
          if (bname === undefined) {
            is_tainted = false;
          } else {
            const _Some = bname;
            const _n = _Some;
            is_tainted = _M0MPB3Map8containsGsbE(tainted_names, _n);
          }
          const _bind$19 = _M0MPB3Map3getGsRPC14json4JsonE(ev, "value");
          if (_bind$19 === undefined) {
          } else {
            const _Some = _bind$19;
            const _val = _Some;
            const _bind$20 = _M0FP37xmatrix8hub__mbt10norn__core30trace__project__binding__value(_val, is_tainted);
            const _p_shape = _bind$20._0;
            const _p_inline = _bind$20._1;
            const _p_preview = _bind$20._2;
            const _p_priv = _bind$20._3;
            if (_p_shape === undefined) {
            } else {
              const _Some$2 = _p_shape;
              const _sh = _Some$2;
              const _bind$21 = draft.shape;
              if (_bind$21 === undefined) {
                draft.shape = _sh;
              }
            }
            const _bind$21 = draft.request_index;
            if (_bind$21 === undefined) {
              if (_p_inline === undefined) {
              } else {
                const _Some$2 = _p_inline;
                const _it = _Some$2;
                draft.inline_text = _it;
              }
              if (_p_preview === undefined) {
              } else {
                const _Some$2 = _p_preview;
                const _pr = _Some$2;
                draft.preview = _pr;
              }
            }
            if (_p_priv) {
              draft.is_private = true;
            }
          }
        } else {
          if (kind === "branch") {
            const node_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(ev, "node"), "");
            if (!_M0MPB3Map8containsGsbE(index.user_nodes, node_id)) {
              break _L;
            }
            const _bind$18 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(ev, "taken");
            if (_bind$18 === undefined) {
            } else {
              const _Some = _bind$18;
              const _tid = _Some;
              if (_M0MPB3Map8containsGsbE(index.user_nodes, _tid)) {
                _M0MPB3Map3setGsbE(taken_branches, _tid, true);
              }
            }
            const _bind$19 = _M0FP37xmatrix8hub__mbt10norn__core11j__str__arr(ev, "skipped");
            const _bind$20 = _bind$19.len;
            const _bind$21 = _bind$19.buf;
            let _tmp$6 = 0;
            while (true) {
              const _$2 = _tmp$6;
              if (_$2 < _bind$20) {
                const sid = _bind$21[_$2];
                if (_M0MPB3Map8containsGsbE(index.user_nodes, sid) && !_M0MPB3Map8containsGsbE(skipped_seen, sid)) {
                  _M0MPB3Map3setGsbE(skipped_seen, sid, true);
                  _M0MPC15array5Array4pushGUssEE(skipped_branches, sid);
                }
                _tmp$6 = _$2 + 1 | 0;
                continue;
              } else {
                break;
              }
            }
          } else {
            if (kind === "try" && _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(ev, "failed"), _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN6constrS4290)) {
              const node_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(ev, "node"), "");
              if (!_M0MPB3Map8containsGsbE(index.user_nodes, node_id)) {
                break _L;
              }
              const stmt_id = _M0FP37xmatrix8hub__mbt10norn__core31trace__enclosing__statement__id(index, node_id);
              const _bind$18 = _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN13ensure__draftS4286(_env, stmt_id, "effect", "failed");
              if (_bind$18 === undefined) {
              } else {
                const _Some = _bind$18;
                const _draft = _Some;
                _draft.status = "failed";
                const _bind$19 = _M0MPB3Map3getGsRPC14json4JsonE(ev, "value");
                if (_bind$19 === undefined) {
                } else {
                  const _Some$2 = _bind$19;
                  const _v = _Some$2;
                  _draft.note = _M0FP37xmatrix8hub__mbt10norn__core31trace__format__failure__outcome(_v);
                }
                failed_try_handled = true;
              }
            } else {
              if (kind === "evalEnd") {
                const _bind$18 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(ev, "node");
                let target_id_opt;
                if (_bind$18 === undefined) {
                  if (index.top_statements.len > 0) {
                    const _bind$19 = index.top_statements;
                    const _bind$20 = index.top_statements.len - 1 | 0;
                    if (_bind$20 < 0 || _bind$20 >= _bind$19.len) {
                      $panic();
                    }
                    target_id_opt = _bind$19.buf[_bind$20]._0;
                  } else {
                    target_id_opt = undefined;
                  }
                } else {
                  const _Some = _bind$18;
                  const _nid = _Some;
                  if (_M0MPB3Map8containsGsbE(index.user_nodes, _nid)) {
                    target_id_opt = _M0FP37xmatrix8hub__mbt10norn__core31trace__enclosing__statement__id(index, _nid);
                  } else {
                    if (index.top_statements.len > 0) {
                      const _bind$19 = index.top_statements;
                      const _bind$20 = index.top_statements.len - 1 | 0;
                      if (_bind$20 < 0 || _bind$20 >= _bind$19.len) {
                        $panic();
                      }
                      target_id_opt = _bind$19.buf[_bind$20]._0;
                    } else {
                      target_id_opt = undefined;
                    }
                  }
                }
                let target_id;
                if (target_id_opt === undefined) {
                  break _L;
                } else {
                  const _Some = target_id_opt;
                  target_id = _Some;
                }
                if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(ev, "failed"), _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN6constrS4291)) {
                  if (!failed_try_handled) {
                    const _bind$19 = _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN13ensure__draftS4286(_env, target_id, "return", "failed");
                    if (_bind$19 === undefined) {
                    } else {
                      const _Some = _bind$19;
                      const _draft = _Some;
                      _draft.status = "failed";
                      const _bind$20 = _M0MPB3Map3getGsRPC14json4JsonE(ev, "value");
                      if (_bind$20 === undefined) {
                      } else {
                        const _Some$2 = _bind$20;
                        const _v = _Some$2;
                        _draft.note = _M0FP37xmatrix8hub__mbt10norn__core31trace__format__failure__outcome(_v);
                      }
                    }
                  }
                } else {
                  const _bind$19 = _M0MPB3Map3getGsRPC14json4JsonE(ev, "value");
                  if (_bind$19 === undefined) {
                  } else {
                    const _Some = _bind$19;
                    const _val = _Some;
                    const _bind$20 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(_val);
                    let vtyp;
                    if (_bind$20 === undefined) {
                      vtyp = "";
                    } else {
                      const _Some$2 = _bind$20;
                      const _vm = _Some$2;
                      vtyp = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_vm, "type"), "");
                    }
                    const _p = "unit";
                    if (!(vtyp === _p)) {
                      const _bind$21 = _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN13ensure__draftS4286(_env, target_id, "return", "done");
                      if (_bind$21 === undefined) {
                      } else {
                        const _Some$2 = _bind$21;
                        const _draft = _Some$2;
                        _draft.kind = "return";
                        _draft.status = "done";
                        const evaluated = _M0FP37xmatrix8hub__mbt10norn__core38norn__value__to__evaluated__value__obj(_val);
                        _draft.preview = evaluated;
                        const _bind$22 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(evaluated);
                        if (_bind$22 === undefined) {
                        } else {
                          const _Some$3 = _bind$22;
                          const _em = _Some$3;
                          _draft.shape = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_em, "typeLabel");
                        }
                        const unwrapped = _M0FP37xmatrix8hub__mbt10norn__core22unwrap__answered__json(_val);
                        const _bind$23 = _M0FP37xmatrix8hub__mbt10norn__core28trace__compact__inline__text(unwrapped);
                        if (_bind$23 === undefined) {
                        } else {
                          const _Some$3 = _bind$23;
                          const _it = _Some$3;
                          _draft.inline_text = _it;
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
        break _L;
      }
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$17 = skipped_branches.len;
  const _bind$18 = skipped_branches.buf;
  let _tmp$6 = 0;
  while (true) {
    const _ = _tmp$6;
    if (_ < _bind$17) {
      const sid = _bind$18[_];
      _L: {
        if (_M0MPB3Map8containsGsbE(taken_branches, sid)) {
          break _L;
        }
        if (!_M0MPB3Map8containsGsRPC14json4JsonE(index.nodes, sid)) {
          break _L;
        }
        const _bind$19 = _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN13ensure__draftS4286(_env, sid, "branch", "skipped");
        if (_bind$19 === undefined) {
        } else {
          const _Some = _bind$19;
          const _draft = _Some;
          _draft.status = "skipped";
        }
        break _L;
      }
      _tmp$6 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const replayed = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(observed, "replayed"), false);
  const _bind$19 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(observed, "fibers"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$20 = _bind$19.len;
  const _bind$21 = _bind$19.buf;
  let _tmp$7 = 0;
  while (true) {
    const _ = _tmp$7;
    if (_ < _bind$20) {
      const f_val = _bind$21[_];
      _L: {
        const _bind$22 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(f_val);
        let fiber;
        if (_bind$22 === undefined) {
          break _L;
        } else {
          const _Some = _bind$22;
          fiber = _Some;
        }
        const f_call_stack = _M0FP37xmatrix8hub__mbt10norn__core11j__str__arr(fiber, "callStack");
        const _bind$23 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(fiber, "loops"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$24 = _bind$23.len;
        const _bind$25 = _bind$23.buf;
        let _tmp$8 = 0;
        while (true) {
          const _$2 = _tmp$8;
          if (_$2 < _bind$24) {
            const l_val = _bind$25[_$2];
            _L$2: {
              const _bind$26 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(l_val);
              let loop_m;
              if (_bind$26 === undefined) {
                break _L$2;
              } else {
                const _Some = _bind$26;
                loop_m = _Some;
              }
              const _bind$27 = _M0FP37xmatrix8hub__mbt10norn__core28trace__resolve__user__anchor(index.user_nodes, _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(loop_m, "site"), f_call_stack);
              let loop_anchor;
              if (_bind$27 === undefined) {
                break _L$2;
              } else {
                const _Some = _bind$27;
                loop_anchor = _Some;
              }
              const stmt_id = _M0FP37xmatrix8hub__mbt10norn__core31trace__enclosing__statement__id(index, loop_anchor);
              const is_active = _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(loop_m, "active"), false);
              const st = is_active ? "active" : "waiting";
              const _bind$28 = _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN13ensure__draftS4286(_env, stmt_id, "loop", st);
              if (_bind$28 === undefined) {
              } else {
                const _Some = _bind$28;
                const _draft = _Some;
                _draft.kind = "loop";
                _draft.status = st;
                const sealed_count = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__num(loop_m, "sealedRounds"), 0));
                if (sealed_count > 0) {
                  _draft.hits = sealed_count;
                }
              }
              break _L$2;
            }
            _tmp$8 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$26 = _M0FP37xmatrix8hub__mbt10norn__core28trace__resolve__user__anchor(index.user_nodes, _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(fiber, "activeSite"), f_call_stack);
        let active_anchor;
        if (_bind$26 === undefined) {
          const cur_stmts = _M0FP37xmatrix8hub__mbt10norn__core11j__str__arr(fiber, "currentStatements");
          let found = undefined;
          let i = cur_stmts.len - 1 | 0;
          while (true) {
            if (i >= 0) {
              const _tmp$9 = index.user_nodes;
              const _bind$27 = i;
              if (_bind$27 < 0 || _bind$27 >= cur_stmts.len) {
                $panic();
              }
              if (_M0MPB3Map8containsGsbE(_tmp$9, cur_stmts.buf[_bind$27])) {
                const _bind$28 = i;
                if (_bind$28 < 0 || _bind$28 >= cur_stmts.len) {
                  $panic();
                }
                found = cur_stmts.buf[_bind$28];
                break;
              }
              i = i - 1 | 0;
              continue;
            } else {
              break;
            }
          }
          active_anchor = found;
        } else {
          const _Some = _bind$26;
          const _a = _Some;
          active_anchor = _a;
        }
        if (active_anchor === undefined) {
        } else {
          const _Some = active_anchor;
          const _aa = _Some;
          const stmt_id = _M0FP37xmatrix8hub__mbt10norn__core31trace__enclosing__statement__id(index, _aa);
          const skind = _M0FP37xmatrix8hub__mbt10norn__core17trace__node__kind(index, stmt_id);
          const _bind$27 = _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN13ensure__draftS4286(_env, stmt_id, skind === "Let" ? "binding" : "effect", "waiting");
          if (_bind$27 === undefined) {
          } else {
            const _Some$2 = _bind$27;
            const _draft = _Some$2;
            _draft.status = "waiting";
            if (skind === "Let") {
              const _bind$28 = _M0MPB3Map3getGsRPC14json4JsonE(index.nodes, stmt_id);
              if (_bind$28 === undefined) {
              } else {
                const _Some$3 = _bind$28;
                const _x = _Some$3;
                if (_x.$tag === 6) {
                  const _Object = _x;
                  const _lm = _Object._0;
                  const _bind$29 = _M0FP37xmatrix8hub__mbt10norn__core24trace__binding__name__of(_M0MPB3Map3getGsRPC14json4JsonE(_lm, "pattern"));
                  if (_bind$29 === undefined) {
                  } else {
                    const _Some$4 = _bind$29;
                    const _n = _Some$4;
                    _draft.binding = _n;
                  }
                }
              }
            }
            const wait_reqs = _M0FP37xmatrix8hub__mbt10norn__core11j__str__arr(fiber, "waitingRequestIds");
            if (wait_reqs.len > 0) {
              if (0 >= wait_reqs.len) {
                $panic();
              }
              const _bind$28 = _M0MPB3Map3getGsiE(request_index_by_id, wait_reqs.buf[0]);
              if (_bind$28 === undefined) {
              } else {
                const _Some$3 = _bind$28;
                const _idx = _Some$3;
                _draft.request_index = _idx;
              }
            }
          }
        }
        if (!replayed) {
          const _tmp$9 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(fiber, "bindings");
          const _bind$27 = [];
          const bindings = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$9, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$27, 0, 0), undefined));
          const _bind$28 = index.user_lets;
          const _bind$29 = _bind$28.len;
          const _bind$30 = _bind$28.buf;
          let _tmp$10 = 0;
          while (true) {
            const _$2 = _tmp$10;
            if (_$2 < _bind$29) {
              const entry = _bind$30[_$2];
              _L$2: {
                const _bind$31 = entry.binding_name;
                let bname;
                if (_bind$31 === undefined) {
                  break _L$2;
                } else {
                  const _Some = _bind$31;
                  bname = _Some;
                }
                if (_M0MPB3Map8containsGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(drafts, entry.id)) {
                  break _L$2;
                }
                const _bind$32 = _M0MPB3Map3getGsRPC14json4JsonE(bindings, bname);
                if (_bind$32 === undefined) {
                } else {
                  const _Some = _bind$32;
                  const _val = _Some;
                  const _bind$33 = _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN13ensure__draftS4286(_env, entry.id, "binding", "done");
                  if (_bind$33 === undefined) {
                  } else {
                    const _Some$2 = _bind$33;
                    const _draft = _Some$2;
                    _draft.binding = bname;
                    const _bind$34 = _M0FP37xmatrix8hub__mbt10norn__core30trace__project__binding__value(_val, _M0MPB3Map8containsGsbE(tainted_names, bname));
                    const _p_shape = _bind$34._0;
                    const _p_inline = _bind$34._1;
                    const _p_preview = _bind$34._2;
                    const _p_priv = _bind$34._3;
                    if (_p_shape === undefined) {
                    } else {
                      const _Some$3 = _p_shape;
                      const _sh = _Some$3;
                      _draft.shape = _sh;
                    }
                    if (_p_inline === undefined) {
                    } else {
                      const _Some$3 = _p_inline;
                      const _it = _Some$3;
                      _draft.inline_text = _it;
                    }
                    if (_p_preview === undefined) {
                    } else {
                      const _Some$3 = _p_preview;
                      const _pr = _Some$3;
                      _draft.preview = _pr;
                    }
                    if (_p_priv) {
                      _draft.is_private = true;
                    }
                  }
                }
                break _L$2;
              }
              _tmp$10 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const _bind$27 = _M0FP37xmatrix8hub__mbt10norn__core11j__str__arr(fiber, "remainingStatements");
        const _bind$28 = _bind$27.len;
        const _bind$29 = _bind$27.buf;
        let _tmp$9 = 0;
        while (true) {
          const _$2 = _tmp$9;
          if (_$2 < _bind$28) {
            const rem_id = _bind$29[_$2];
            _L$2: {
              if (!_M0MPB3Map8containsGsbE(index.user_nodes, rem_id) || _M0MPB3Map8containsGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(drafts, rem_id)) {
                break _L$2;
              }
              if (!_M0MPB3Map8containsGsRPC14json4JsonE(index.nodes, rem_id)) {
                break _L$2;
              }
              const rkind = _M0FP37xmatrix8hub__mbt10norn__core17trace__node__kind(index, rem_id);
              _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN13ensure__draftS4286(_env, rem_id, rkind === "Let" ? "binding" : "effect", "unreached");
              break _L$2;
            }
            _tmp$9 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        break _L;
      }
      _tmp$7 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let halted = false;
  const _bind$22 = index.top_statements;
  const _bind$23 = _bind$22.len;
  const _bind$24 = _bind$22.buf;
  let _tmp$8 = 0;
  while (true) {
    const _ = _tmp$8;
    if (_ < _bind$23) {
      const pair = _bind$24[_];
      const _stmt_id = pair._0;
      const _bind$25 = _M0MPB3Map3getGsRP37xmatrix8hub__mbt10norn__core10TraceDraftE(drafts, _stmt_id);
      if (_bind$25 === undefined) {
        if (halted) {
          const skind = _M0FP37xmatrix8hub__mbt10norn__core17trace__node__kind(index, _stmt_id);
          _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internalN13ensure__draftS4286(_env, _stmt_id, skind === "Let" ? "binding" : "effect", "unreached");
        }
      } else {
        const _Some = _bind$25;
        const _existing = _Some;
        if (_existing.status === "waiting" || (_existing.status === "active" || _existing.status === "failed")) {
          halted = true;
        }
      }
      _tmp$8 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const all_drafts = new _M0TPB5ArrayGRP37xmatrix8hub__mbt10norn__core10TraceDraftE([], 0);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(drafts);
  while (true) {
    const _bind$25 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$25 === undefined) {
      break;
    } else {
      const _Some = _bind$25;
      const _x = _Some;
      const _d = _x._1;
      _M0MPC15array5Array4pushGUssEE(all_drafts, _d);
      continue;
    }
  }
  _M0MPC15array5Array8sort__byGUssEE(all_drafts, (a, b) => a.start_line !== b.start_line ? a.start_line - b.start_line | 0 : a.end_line - b.end_line | 0);
  const _bind$25 = [];
  const by_anchor = _M0MPB3Map3MapGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(new _M0TPB9ArrayViewGUiRP37xmatrix8hub__mbt10norn__core10TraceDraftEE(_bind$25, 0, 0), undefined);
  const _bind$26 = all_drafts.len;
  const _bind$27 = all_drafts.buf;
  let _tmp$9 = 0;
  while (true) {
    const _ = _tmp$9;
    if (_ < _bind$26) {
      const entry = _bind$27[_];
      const _bind$28 = _M0MPB3Map3getGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(by_anchor, entry.anchor_line);
      if (_bind$28 === undefined) {
        _M0MPB3Map3setGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(by_anchor, entry.anchor_line, entry);
      } else {
        const _Some = _bind$28;
        const _prev = _Some;
        const ep = _M0FP37xmatrix8hub__mbt10norn__core23trace__status__priority(entry.status);
        const pp = _M0FP37xmatrix8hub__mbt10norn__core23trace__status__priority(_prev.status);
        _L: {
          _L$2: {
            if (ep > pp) {
              break _L$2;
            } else {
              if (ep === pp) {
                const _bind$29 = entry.request_index;
                if (_bind$29 === undefined) {
                } else {
                  const _bind$30 = _prev.request_index;
                  if (_bind$30 === undefined) {
                    break _L$2;
                  }
                }
              }
            }
            break _L;
          }
          _M0MPB3Map3setGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(by_anchor, entry.anchor_line, entry);
        }
      }
      _tmp$9 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const deduped = new _M0TPB5ArrayGRP37xmatrix8hub__mbt10norn__core10TraceDraftE([], 0);
  const _it$2 = _M0MPB3Map5iter2GiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(by_anchor);
  while (true) {
    const _bind$28 = _M0MPB5Iter24nextGiRP37xmatrix8hub__mbt10norn__core10TraceDraftE(_it$2);
    if (_bind$28 === undefined) {
      break;
    } else {
      const _Some = _bind$28;
      const _x = _Some;
      const _d = _x._1;
      _M0MPC15array5Array4pushGUssEE(deduped, _d);
      continue;
    }
  }
  _M0MPC15array5Array8sort__byGUssEE(deduped, (a, b) => a.start_line !== b.start_line ? a.start_line - b.start_line | 0 : a.anchor_line - b.anchor_line | 0);
  if (deduped.len === 0) {
    return undefined;
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$28 = deduped.len;
  const _bind$29 = deduped.buf;
  let _tmp$10 = 0;
  while (true) {
    const _ = _tmp$10;
    if (_ < _bind$28) {
      const d = _bind$29[_];
      _M0MPC15array5Array4pushGUssEE(out, _M0FP37xmatrix8hub__mbt10norn__core22trace__draft__to__json(d));
      _tmp$10 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(raw) {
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
function _M0FP37xmatrix8hub__mbt10norn__core45resolve__request__bindings__from__trace__json(payload_json) {
  let root;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(payload_json);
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
    return "{}";
  }
  const index = _M0FP37xmatrix8hub__mbt10norn__core23trace__index__user__ast(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(root, "userNodes"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(root, "body"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
  const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(root, "observed");
  const _bind = [];
  const observed = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const requests = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(root, "requests"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const bindings = _M0FP37xmatrix8hub__mbt10norn__core34trace__resolve__bindings__internal(index, observed, requests);
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(bindings);
  while (true) {
    const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$3 === undefined) {
      break;
    } else {
      const _Some = _bind$3;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(out, _k, new _M0DTPC14json4Json6String(_v));
      continue;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core29project__program__trace__json(payload_json) {
  let root;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(payload_json);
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
    return "null";
  }
  const index = _M0FP37xmatrix8hub__mbt10norn__core23trace__index__user__ast(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(root, "userNodes"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(root, "body"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
  const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(root, "observed");
  const _bind = [];
  const observed = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const sorted_requests = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(root, "sortedRequests"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internal(index, observed, sorted_requests);
  if (_bind$2 === undefined) {
    return "null";
  } else {
    const _Some = _bind$2;
    const _arr = _Some;
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(_arr), false, 0, undefined);
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core44project__program__trace__and__bindings__json(payload_json) {
  let root;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(payload_json);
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
    return "{\"requestBindings\":{}}";
  }
  const index = _M0FP37xmatrix8hub__mbt10norn__core23trace__index__user__ast(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(root, "userNodes"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)), _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(root, "body"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
  const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(root, "observed");
  const _bind = [];
  const observed = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const sorted_requests = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(root, "sortedRequests"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const bindings = _M0FP37xmatrix8hub__mbt10norn__core34trace__resolve__bindings__internal(index, observed, sorted_requests);
  const _bind$2 = [];
  const b_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(bindings);
  while (true) {
    const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$3 === undefined) {
      break;
    } else {
      const _Some = _bind$3;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(b_map, _k, new _M0DTPC14json4Json6String(_v));
      continue;
    }
  }
  const _bind$3 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "requestBindings", new _M0DTPC14json4Json6Object(b_map));
  const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core24trace__project__internal(index, observed, sorted_requests);
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _arr = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "trace", new _M0DTPC14json4Json5Array(_arr));
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core15norn__bool__val(b) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = "bool";
  _M0MPB3Map3setGsRPC14json4JsonE(m, "type", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "value", b ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix8hub__mbt10norn__core15norn__text__val(s) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = "string";
  _M0MPB3Map3setGsRPC14json4JsonE(m, "type", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "value", new _M0DTPC14json4Json6String(s));
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix8hub__mbt10norn__core15norn__unit__val() {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = "unit";
  _M0MPB3Map3setGsRPC14json4JsonE(m, "type", new _M0DTPC14json4Json6String(_p));
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix8hub__mbt10norn__core18norn__variant__val(name, args) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = "variant";
  _M0MPB3Map3setGsRPC14json4JsonE(m, "type", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "name", new _M0DTPC14json4Json6String(name));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "args", new _M0DTPC14json4Json5Array(args));
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix8hub__mbt10norn__core19plan__sample__value(form, definitions, depth) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(form);
  let fm;
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt10norn__core15norn__text__val(_M0FP37xmatrix8hub__mbt10norn__core15plan__unwritten);
  } else {
    const _Some = _bind;
    fm = _Some;
  }
  const kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(fm, "kind"), "");
  if (kind === "list") {
    const _p = "list";
    const _tmp = { _0: "type", _1: new _M0DTPC14json4Json6String(_p) };
    const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$2 = [_tmp, { _0: "values", _1: new _M0DTPC14json4Json5Array(_p$2) }];
    const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 2), undefined);
    return new _M0DTPC14json4Json6Object(_p$3);
  }
  if (kind === "tuple") {
    const elems = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(fm, "elements"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    const vals = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$2 = elems.len;
    const _bind$3 = elems.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const el = _bind$3[_];
        _M0MPC15array5Array4pushGUssEE(vals, _M0FP37xmatrix8hub__mbt10norn__core19plan__sample__value(el, definitions, depth + 1 | 0));
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _p = "tuple";
    const _bind$4 = [{ _0: "type", _1: new _M0DTPC14json4Json6String(_p) }, { _0: "values", _1: new _M0DTPC14json4Json5Array(vals) }];
    const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 2), undefined);
    return new _M0DTPC14json4Json6Object(_p$2);
  }
  if (kind === "base") {
    const name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(fm, "name"), "");
    if (name === "bool") {
      return _M0FP37xmatrix8hub__mbt10norn__core15norn__bool__val(true);
    }
    if (name === "unit") {
      return _M0FP37xmatrix8hub__mbt10norn__core15norn__unit__val();
    }
    if (name === "int" || (name === "float" || (name === "time" || name === "duration"))) {
      const _tmp = { _0: "type", _1: new _M0DTPC14json4Json6String(name) };
      const _p = "0";
      const _bind$2 = [_tmp, { _0: "value", _1: new _M0DTPC14json4Json6String(_p) }];
      const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 2), undefined);
      return new _M0DTPC14json4Json6Object(_p$2);
    }
    return _M0FP37xmatrix8hub__mbt10norn__core15norn__text__val(_M0FP37xmatrix8hub__mbt10norn__core15plan__unwritten);
  }
  let def_opt;
  if (kind === "named") {
    const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(fm, "name");
    if (_bind$2 === undefined) {
      def_opt = undefined;
    } else {
      const _Some = _bind$2;
      const _n = _Some;
      _L: {
        _L$2: {
          const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(definitions, _n);
          if (_bind$3 === undefined) {
            break _L$2;
          } else {
            const _Some$2 = _bind$3;
            const _x = _Some$2;
            if (_x.$tag === 6) {
              const _Object = _x;
              const _dm = _Object._0;
              def_opt = _dm;
            } else {
              break _L$2;
            }
          }
          break _L;
        }
        def_opt = undefined;
      }
    }
  } else {
    def_opt = undefined;
  }
  if (def_opt === undefined) {
  } else {
    const _Some = def_opt;
    const _def = _Some;
    const dkind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_def, "kind"), "");
    if (dkind === "record") {
      const _bind$2 = [];
      const fields = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
      const _bind$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_def, "fields"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
      const _bind$4 = _bind$3.len;
      const _bind$5 = _bind$3.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$4) {
          const f = _bind$5[_];
          const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(f);
          if (_bind$6 === undefined) {
          } else {
            const _Some$2 = _bind$6;
            const _fobj = _Some$2;
            const fname = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_fobj, "name"), "");
            const fform = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_fobj, "form"), _M0DTPC14json4Json4Null__);
            _M0MPB3Map3setGsRPC14json4JsonE(fields, fname, _M0FP37xmatrix8hub__mbt10norn__core19plan__sample__value(fform, definitions, depth + 1 | 0));
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _p = "record";
      const _bind$6 = [{ _0: "type", _1: new _M0DTPC14json4Json6String(_p) }, { _0: "fields", _1: new _M0DTPC14json4Json6Object(fields) }];
      const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 2), undefined);
      return new _M0DTPC14json4Json6Object(_p$2);
    }
    if (dkind === "variant") {
      const ctors = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_def, "constructors"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
      if (ctors.len > 0) {
        if (0 >= ctors.len) {
          $panic();
        }
        let chosen = ctors.buf[0];
        if (depth > 4) {
          const _bind$2 = ctors.len;
          const _bind$3 = ctors.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind$2) {
              const c = _bind$3[_];
              const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(c);
              if (_bind$4 === undefined) {
              } else {
                const _Some$2 = _bind$4;
                const _cm = _Some$2;
                if (_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_cm, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)).len === 0) {
                  chosen = c;
                  break;
                }
              }
              _tmp = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(chosen);
        if (_bind$2 === undefined) {
        } else {
          const _Some$2 = _bind$2;
          const _cm = _Some$2;
          const cname = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_cm, "name"), "");
          const cargs = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_cm, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
          const sampled_args = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          const _bind$3 = cargs.len;
          const _bind$4 = cargs.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind$3) {
              const a = _bind$4[_];
              _M0MPC15array5Array4pushGUssEE(sampled_args, _M0FP37xmatrix8hub__mbt10norn__core19plan__sample__value(a, definitions, depth + 1 | 0));
              _tmp = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          return _M0FP37xmatrix8hub__mbt10norn__core18norn__variant__val(cname, sampled_args);
        }
      }
    }
    if (dkind === "host") {
      const _p = "record";
      const _tmp = { _0: "type", _1: new _M0DTPC14json4Json6String(_p) };
      const _bind$2 = [{ _0: "text", _1: _M0FP37xmatrix8hub__mbt10norn__core15norn__text__val(_M0FP37xmatrix8hub__mbt10norn__core15plan__unwritten) }];
      const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 1), undefined);
      const _bind$3 = [_tmp, { _0: "fields", _1: new _M0DTPC14json4Json6Object(_p$2) }];
      const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 2), undefined);
      return new _M0DTPC14json4Json6Object(_p$3);
    }
  }
  return _M0FP37xmatrix8hub__mbt10norn__core15norn__text__val(_M0FP37xmatrix8hub__mbt10norn__core15plan__unwritten);
}
function _M0FP37xmatrix8hub__mbt10norn__core25plan__sample__value__json(form_json, definitions_json, depth) {
  const form = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(form_json), _M0DTPC14json4Json4Null__);
  let defs;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(definitions_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          defs = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    const _bind = [];
    defs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix8hub__mbt10norn__core19plan__sample__value(form, defs, depth), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core28plain__json__to__norn__value(raw) {
  switch (raw.$tag) {
    case 0: {
      return _M0FP37xmatrix8hub__mbt10norn__core15norn__unit__val();
    }
    case 1: {
      return _M0FP37xmatrix8hub__mbt10norn__core15norn__bool__val(true);
    }
    case 2: {
      return _M0FP37xmatrix8hub__mbt10norn__core15norn__bool__val(false);
    }
    case 3: {
      const _Number = raw;
      const _n = _Number._0;
      const _bind = [];
      const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
      if (_M0MPC16double6Double5floor(_n) === _n && (_n >= -9007199254740991 && _n <= 9007199254740991)) {
        const _p = "int";
        _M0MPB3Map3setGsRPC14json4JsonE(m, "type", new _M0DTPC14json4Json6String(_p));
        const s = _n === 0 ? "0" : _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10);
        _M0MPB3Map3setGsRPC14json4JsonE(m, "value", new _M0DTPC14json4Json6String(s));
      } else {
        const _p = "float";
        _M0MPB3Map3setGsRPC14json4JsonE(m, "type", new _M0DTPC14json4Json6String(_p));
        const _p$2 = String(_n);
        _M0MPB3Map3setGsRPC14json4JsonE(m, "value", new _M0DTPC14json4Json6String(_p$2));
      }
      return new _M0DTPC14json4Json6Object(m);
    }
    case 4: {
      const _String = raw;
      const _s = _String._0;
      return _M0FP37xmatrix8hub__mbt10norn__core15norn__text__val(_s);
    }
    case 5: {
      const _Array = raw;
      const _items = _Array._0;
      const vals = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _bind$2 = _items.len;
      const _bind$3 = _items.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$2) {
          const item = _bind$3[_];
          _M0MPC15array5Array4pushGUssEE(vals, _M0FP37xmatrix8hub__mbt10norn__core28plain__json__to__norn__value(item));
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind$4 = [];
      const m$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
      const _p = "list";
      _M0MPB3Map3setGsRPC14json4JsonE(m$2, "type", new _M0DTPC14json4Json6String(_p));
      _M0MPB3Map3setGsRPC14json4JsonE(m$2, "values", new _M0DTPC14json4Json5Array(vals));
      return new _M0DTPC14json4Json6Object(m$2);
    }
    default: {
      const _Object = raw;
      const _obj = _Object._0;
      const _bind$5 = [];
      const fields = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_obj);
      while (true) {
        const _bind$6 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$6 === undefined) {
          break;
        } else {
          const _Some = _bind$6;
          const _x = _Some;
          const _k = _x._0;
          const _v = _x._1;
          _M0MPB3Map3setGsRPC14json4JsonE(fields, _k, _M0FP37xmatrix8hub__mbt10norn__core28plain__json__to__norn__value(_v));
          continue;
        }
      }
      const _bind$6 = [];
      const m$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
      const _p$2 = "record";
      _M0MPB3Map3setGsRPC14json4JsonE(m$3, "type", new _M0DTPC14json4Json6String(_p$2));
      _M0MPB3Map3setGsRPC14json4JsonE(m$3, "fields", new _M0DTPC14json4Json6Object(fields));
      return new _M0DTPC14json4Json6Object(m$3);
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN12push__answerS4869(out, label, val) {
  const _bind = [{ _0: "label", _1: new _M0DTPC14json4Json6String(label) }, { _0: "value", _1: val }];
  const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 2), undefined);
  _M0MPC15array5Array4pushGUssEE(out, new _M0DTPC14json4Json6Object(_p));
}
function _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__json(request_json, action_specs_json, has_prepared_reply, prepared_reply_json) {
  let req;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(request_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          req = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "[]";
  }
  const verb = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "verb"), "");
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  if (verb === "confirm") {
    _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN12push__answerS4869(out, "Yes", _M0FP37xmatrix8hub__mbt10norn__core18norn__variant__val("Yes", new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
    _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN12push__answerS4869(out, "No", _M0FP37xmatrix8hub__mbt10norn__core18norn__variant__val("No", new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
  }
  if (verb === "choose") {
    const _bind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(req, "options"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    const _bind$2 = _bind.len;
    const _bind$3 = _bind.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const opt = _bind$3[_];
        _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN12push__answerS4869(out, _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(opt), opt);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
  }
  if (verb === "judge") {
    _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN12push__answerS4869(out, "true", _M0FP37xmatrix8hub__mbt10norn__core15norn__bool__val(true));
    _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN12push__answerS4869(out, "false", _M0FP37xmatrix8hub__mbt10norn__core15norn__bool__val(false));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
  }
  if (verb === "ask") {
    _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN12push__answerS4869(out, "answered", _M0FP37xmatrix8hub__mbt10norn__core15norn__text__val(_M0FP37xmatrix8hub__mbt10norn__core15plan__unwritten));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
  }
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(req, "action");
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _action = _Some;
    if (verb === "prepare") {
      if (has_prepared_reply) {
        const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(prepared_reply_json);
        if (_bind$2 === undefined) {
        } else {
          const _Some$2 = _bind$2;
          const _x = _Some$2;
          if (_x.$tag === 6) {
            const _Object = _x;
            const _rm = _Object._0;
            if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "tag"), _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN6constrS4870)) {
              const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(_rm, "value");
              if (_bind$3 === undefined) {
              } else {
                const _Some$3 = _bind$3;
                const _v = _Some$3;
                _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN12push__answerS4869(out, "approved", _v);
              }
            }
          }
        }
      }
      return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
    }
    const action_name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_action, "name"), "");
    const _bind$2 = [];
    const fields = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(fields, "summary", _M0FP37xmatrix8hub__mbt10norn__core15norn__text__val(_M0FP37xmatrix8hub__mbt10norn__core15plan__unwritten));
    _M0MPB3Map3setGsRPC14json4JsonE(fields, "url", _M0FP37xmatrix8hub__mbt10norn__core18norn__variant__val("None", new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
    const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(action_specs_json);
    if (_bind$3 === undefined) {
    } else {
      const _Some$2 = _bind$3;
      const _x = _Some$2;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _specs = _Array._0;
        const _bind$4 = _specs.len;
        const _bind$5 = _specs.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind$4) {
            const sp = _bind$5[_];
            const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(sp);
            if (_bind$6 === undefined) {
            } else {
              const _Some$3 = _bind$6;
              const _sm = _Some$3;
              if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_sm, "name"), action_name)) {
                const _bind$7 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_sm, "output"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
                const _bind$8 = _bind$7.len;
                const _bind$9 = _bind$7.buf;
                let _tmp$2 = 0;
                while (true) {
                  const _$2 = _tmp$2;
                  if (_$2 < _bind$8) {
                    const f = _bind$9[_$2];
                    _L$2: {
                      const _bind$10 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(f);
                      if (_bind$10 === undefined) {
                      } else {
                        const _Some$4 = _bind$10;
                        const _fm = _Some$4;
                        const fname = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_fm, "name"), "");
                        if (fname === "summary" || fname === "url") {
                          break _L$2;
                        }
                        const ftype = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_fm, "type"), "");
                        let sample_raw;
                        if (ftype === "int" || ftype === "float") {
                          const _p = undefined;
                          sample_raw = new _M0DTPC14json4Json6Number(0, _p);
                        } else {
                          if (ftype === "bool") {
                            sample_raw = _M0DTPC14json4Json5False__;
                          } else {
                            if (ftype === "string") {
                              sample_raw = new _M0DTPC14json4Json6String(_M0FP37xmatrix8hub__mbt10norn__core15plan__unwritten);
                            } else {
                              const _p = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
                              sample_raw = new _M0DTPC14json4Json5Array(_p);
                            }
                          }
                        }
                        _M0MPB3Map3setGsRPC14json4JsonE(fields, fname, _M0FP37xmatrix8hub__mbt10norn__core28plain__json__to__norn__value(sample_raw));
                      }
                      break _L$2;
                    }
                    _tmp$2 = _$2 + 1 | 0;
                    continue;
                  } else {
                    break;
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
      }
    }
    const lbl = verb === "read" ? "read" : "done";
    const _p = "record";
    const _bind$4 = [{ _0: "type", _1: new _M0DTPC14json4Json6String(_p) }, { _0: "fields", _1: new _M0DTPC14json4Json6Object(fields) }];
    const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 2), undefined);
    _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN12push__answerS4869(out, lbl, new _M0DTPC14json4Json6Object(_p$2));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(req, "form");
  if (_bind$2 === undefined) {
    const _p = "record";
    const _tmp = { _0: "type", _1: new _M0DTPC14json4Json6String(_p) };
    const _bind$3 = [{ _0: "text", _1: _M0FP37xmatrix8hub__mbt10norn__core15norn__text__val(_M0FP37xmatrix8hub__mbt10norn__core15plan__unwritten) }];
    const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 1), undefined);
    const _bind$4 = [_tmp, { _0: "fields", _1: new _M0DTPC14json4Json6Object(_p$2) }];
    const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 2), undefined);
    _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN12push__answerS4869(out, "answered", new _M0DTPC14json4Json6Object(_p$3));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
  } else {
    const _Some = _bind$2;
    const _report = _Some;
    const form = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_report, "form"), _M0DTPC14json4Json4Null__);
    const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_report, "definitions");
    const _bind$3 = [];
    const defs = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
    const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(form);
    let def_opt;
    if (_bind$4 === undefined) {
      def_opt = undefined;
    } else {
      const _Some$2 = _bind$4;
      const _fm = _Some$2;
      if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_fm, "kind"), _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN6constrS4871)) {
        const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_fm, "name");
        if (_bind$5 === undefined) {
          def_opt = undefined;
        } else {
          const _Some$3 = _bind$5;
          const _n = _Some$3;
          _L$2: {
            _L$3: {
              const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(defs, _n);
              if (_bind$6 === undefined) {
                break _L$3;
              } else {
                const _Some$4 = _bind$6;
                const _x = _Some$4;
                if (_x.$tag === 6) {
                  const _Object = _x;
                  const _dm = _Object._0;
                  def_opt = _dm;
                } else {
                  break _L$3;
                }
              }
              break _L$2;
            }
            def_opt = undefined;
          }
        }
      } else {
        def_opt = undefined;
      }
    }
    if (def_opt === undefined) {
    } else {
      const _Some$2 = def_opt;
      const _def = _Some$2;
      if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_def, "kind"), _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN6constrS4872)) {
        const _bind$5 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_def, "constructors"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$6 = _bind$5.len;
        const _bind$7 = _bind$5.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$6) {
            const ctor = _bind$7[_];
            const _bind$8 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(ctor);
            if (_bind$8 === undefined) {
            } else {
              const _Some$3 = _bind$8;
              const _cm = _Some$3;
              const cname = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_cm, "name"), "");
              const cargs = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_cm, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
              const sampled = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
              const _bind$9 = cargs.len;
              const _bind$10 = cargs.buf;
              let _tmp$3 = 0;
              while (true) {
                const _$2 = _tmp$3;
                if (_$2 < _bind$9) {
                  const a = _bind$10[_$2];
                  _M0MPC15array5Array4pushGUssEE(sampled, _M0FP37xmatrix8hub__mbt10norn__core19plan__sample__value(a, defs, 1));
                  _tmp$3 = _$2 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN12push__answerS4869(out, cname, _M0FP37xmatrix8hub__mbt10norn__core18norn__variant__val(cname, sampled));
            }
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
      }
    }
    _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__jsonN12push__answerS4869(out, "answered", _M0FP37xmatrix8hub__mbt10norn__core19plan__sample__value(form, defs, 0));
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core26plan__ways__text__internal(some_ways, all_ways) {
  const given = new _M0TPB5ArrayGsE([], 0);
  const failed = new _M0TPB5ArrayGsE([], 0);
  const _bind = some_ways.len;
  const _bind$2 = some_ways.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const pair = _bind$2[_];
      if (pair._1) {
        _M0MPC15array5Array4pushGUssEE(failed, pair._0);
      } else {
        _M0MPC15array5Array4pushGUssEE(given, pair._0);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let all_given = 0;
  let all_failed = 0;
  const _bind$3 = all_ways.len;
  const _bind$4 = all_ways.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const pair = _bind$4[_];
      if (pair._1) {
        all_failed = all_failed + 1 | 0;
      } else {
        all_given = all_given + 1 | 0;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const parts = new _M0TPB5ArrayGsE([], 0);
  if (given.len > 0) {
    if (given.len === all_given) {
      _M0MPC15array5Array4pushGUssEE(parts, "answered");
    } else {
      const _bind$5 = given.len;
      const _bind$6 = given.buf;
      let _tmp$3 = 0;
      while (true) {
        const _ = _tmp$3;
        if (_ < _bind$5) {
          const g = _bind$6[_];
          _M0MPC15array5Array4pushGUssEE(parts, g);
          _tmp$3 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  if (failed.len > 0) {
    if (failed.len === all_failed) {
      _M0MPC15array5Array4pushGUssEE(parts, "otherwise");
    } else {
      const _bind$5 = failed.len;
      const _bind$6 = failed.buf;
      let _tmp$3 = 0;
      while (true) {
        const _ = _tmp$3;
        if (_ < _bind$5) {
          const f = _bind$6[_];
          _M0MPC15array5Array4pushGUssEE(parts, f);
          _tmp$3 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  return _M0FP37xmatrix8hub__mbt10norn__core13join__strings(parts, ", ");
}
function _M0FP37xmatrix8hub__mbt10norn__core18plan__stream__word(val) {
  if (val === undefined) {
    return "";
  } else {
    const _Some = val;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _m = _Object._0;
      return _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "type"), _M0FP37xmatrix8hub__mbt10norn__core18plan__stream__wordN6constrS5004) ? _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "value"), "") : "";
    } else {
      return "";
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core23plan__stream__text__val(stream) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(stream);
  let m;
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    m = _Some;
  }
  const name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(m, "name"), "");
  const args = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(m, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(m, "labels");
  const _bind$2 = [];
  const labels = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  let arg0;
  if (args.len > 0) {
    if (0 >= args.len) {
      $panic();
    }
    arg0 = args.buf[0];
  } else {
    arg0 = undefined;
  }
  if (name === "ciFailed") {
    return `CI fails on ${_M0FP37xmatrix8hub__mbt10norn__core18plan__stream__word(arg0)}`;
  }
  if (name === "prMerged") {
    return `a pull request merges on ${_M0FP37xmatrix8hub__mbt10norn__core18plan__stream__word(arg0)}`;
  }
  if (name === "appEvent") {
    const feat = _M0FP37xmatrix8hub__mbt10norn__core18plan__stream__word(_M0MPB3Map3getGsRPC14json4JsonE(labels, "feature"));
    const fword = feat.length > 0 ? feat : "an event";
    return `${_M0FP37xmatrix8hub__mbt10norn__core18plan__stream__word(arg0)} reports ${fword}`;
  }
  if (name === "Events.events") {
    let app = "";
    let kind = "";
    if (arg0 === undefined) {
    } else {
      const _Some = arg0;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _km = _Object._0;
        if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_km, "type"), _M0FP37xmatrix8hub__mbt10norn__core23plan__stream__text__valN6constrS5010) && _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_km, "name"), _M0FP37xmatrix8hub__mbt10norn__core23plan__stream__text__valN6constrS5011)) {
          const kargs = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_km, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
          if (kargs.len > 0) {
            if (0 >= kargs.len) {
              $panic();
            }
            app = _M0FP37xmatrix8hub__mbt10norn__core18plan__stream__word(kargs.buf[0]);
          }
          if (kargs.len > 1) {
            if (1 >= kargs.len) {
              $panic();
            }
            kind = _M0FP37xmatrix8hub__mbt10norn__core18plan__stream__word(kargs.buf[1]);
          }
        }
      }
    }
    const source = _M0FP37xmatrix8hub__mbt10norn__core18plan__stream__word(_M0MPB3Map3getGsRPC14json4JsonE(labels, "source"));
    const app_str = app.length > 0 ? app : "event";
    const kind_str = kind.length > 0 ? kind : "event";
    return `${app_str} ${kind_str}${source.length > 0 ? ` on ${source}` : ""}`;
  }
  return name;
}
function _M0FP37xmatrix8hub__mbt10norn__core24plan__stream__text__json(stream_json) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(stream_json);
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _M0FP37xmatrix8hub__mbt10norn__core23plan__stream__text__val(_v);
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core15ends__with__str(s, suffix) {
  const slen = s.length;
  const nlen = suffix.length;
  if (nlen > slen) {
    return false;
  }
  return _M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(s, slen - nlen | 0, suffix);
}
function _M0FP37xmatrix8hub__mbt10norn__core15index__of__char(s, target, from) {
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
function _M0FP37xmatrix8hub__mbt10norn__core24plan__waits__begun__json(ledger_json) {
  let ledger;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(ledger_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          ledger = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "{}";
  }
  const _bind = [];
  const waits = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(ledger, "continuation");
  if (_bind$2 === undefined) {
    const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(ledger, "entries");
    const _bind$3 = [];
    const entries = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(entries);
    while (true) {
      const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$4 === undefined) {
        break;
      } else {
        const _Some = _bind$4;
        const _x = _Some;
        const _key = _x._0;
        const _eval = _x._1;
        if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(_key, 0, "loop:")) {
          const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(_eval);
          if (_bind$5 === undefined) {
          } else {
            const _Some$2 = _bind$5;
            const _em = _Some$2;
            const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_em, "value");
            if (_bind$6 === undefined) {
            } else {
              const _Some$3 = _bind$6;
              const _st = _Some$3;
              const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(_st, "active");
              let active_is_null;
              if (_bind$7 === undefined) {
                active_is_null = false;
              } else {
                const _Some$4 = _bind$7;
                const _x$2 = _Some$4;
                if (_x$2.$tag === 0) {
                  active_is_null = true;
                } else {
                  active_is_null = false;
                }
              }
              const _bind$8 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__num(_st, "sealedRounds");
              if (_bind$8.$tag === 1) {
                const _Some$4 = _bind$8;
                const _sr = _Some$4._0;
                if (active_is_null) {
                  _M0MPB3Map3setGsdE(waits, _key, _sr);
                }
              }
            }
          }
          continue;
        }
        if (!_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(_key, 0, "wait:") || !_M0FP37xmatrix8hub__mbt10norn__core15ends__with__str(_key, "/began")) {
          continue;
        }
        const base = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(_key, 0, _key.length - 6 | 0);
        if (_M0MPB3Map8containsGsRPC14json4JsonE(entries, base)) {
          continue;
        }
        const hash = _M0FP37xmatrix8hub__mbt10norn__core15index__of__char(base, 35, 0);
        const place = hash >= 0 ? _M0FP37xmatrix8hub__mbt10norn__core8sub__str(base, 0, hash) : base;
        const count = hash >= 0 ? _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core18parse__double__str(_M0FP37xmatrix8hub__mbt10norn__core8sub__str(base, hash + 1 | 0, base.length)), 0) : 0;
        const prev = _M0MPC16option6Option10unwrap__orGdE(_M0MPB3Map3getGsdE(waits, place), 0);
        _M0MPB3Map3setGsdE(waits, place, count > prev ? count : prev);
        continue;
      }
    }
  } else {
    const _Some = _bind$2;
    const _cont = _Some;
    const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_cont, "fibers");
    const _bind$3 = [];
    const fibers = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(fibers);
    while (true) {
      const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$4 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$4;
        const _x = _Some$2;
        const _fval = _x._1;
        const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(_fval);
        if (_bind$5 === undefined) {
        } else {
          const _Some$3 = _bind$5;
          const _fm = _Some$3;
          const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_fm, "wait");
          if (_bind$6 === undefined) {
          } else {
            const _Some$4 = _bind$6;
            const _wm = _Some$4;
            if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_wm, "kind"), _M0FP37xmatrix8hub__mbt10norn__core24plan__waits__begun__jsonN6constrS5047)) {
              const fid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_fm, "id"), "");
              const lid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_wm, "loopId"), "");
              const _bind$7 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_wm, "state");
              let sealed_count;
              if (_bind$7 === undefined) {
                sealed_count = 0;
              } else {
                const _Some$5 = _bind$7;
                const _sm = _Some$5;
                sealed_count = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__num(_sm, "sealedRounds"), 0);
              }
              _M0MPB3Map3setGsdE(waits, `cont:${fid}:${lid}`, sealed_count);
            }
          }
        }
        continue;
      }
    }
  }
  const _bind$3 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsdE(waits);
  while (true) {
    const _bind$4 = _M0MPB5Iter24nextGsdE(_it);
    if (_bind$4 === undefined) {
      break;
    } else {
      const _Some = _bind$4;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      const _p = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(out, _k, new _M0DTPC14json4Json6Number(_v, _p));
      continue;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core23js__json__to__sort__key(val) {
  switch (val.$tag) {
    case 0: {
      return "";
    }
    case 1: {
      return "true";
    }
    case 2: {
      return "false";
    }
    case 3: {
      const _Number = val;
      const _n = _Number._0;
      return _M0MPC16double6Double5floor(_n) === _n && (_n >= -9007199254740991 && _n <= 9007199254740991) ? _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(_n), 10) : String(_n);
    }
    case 4: {
      const _String = val;
      return _String._0;
    }
    case 5: {
      const _Array = val;
      const _arr = _Array._0;
      const parts = new _M0TPB5ArrayGsE([], 0);
      const _bind = _arr.len;
      const _bind$2 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const item = _bind$2[_];
          _M0MPC15array5Array4pushGUssEE(parts, _M0FP37xmatrix8hub__mbt10norn__core23js__json__to__sort__key(item));
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return _M0FP37xmatrix8hub__mbt10norn__core13join__strings(parts, ",");
    }
    default: {
      return "[object Object]";
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core16compare__strings(a, b) {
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
function _M0FP37xmatrix8hub__mbt10norn__core27plan__rounds__handled__json(ledger_json) {
  let ledger;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(ledger_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          ledger = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "[]";
  }
  const pairs = new _M0TPB5ArrayGUsRPC14json4JsonEE([], 0);
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(ledger, "continuation");
  if (_bind === undefined) {
    const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(ledger, "entries");
    const _bind$2 = [];
    const entries = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(entries);
    while (true) {
      const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$3 === undefined) {
        break;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        const _key = _x._0;
        const _eval = _x._1;
        if (_M0FP37xmatrix8hub__mbt10norn__core15ends__with__str(_key, "/handled") || _M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(_key, 0, "loop:")) {
          let v;
          if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(_key, 0, "loop:")) {
            const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(_eval);
            let sr;
            if (_bind$4 === undefined) {
              sr = 0;
            } else {
              const _Some$2 = _bind$4;
              const _em = _Some$2;
              const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_em, "value");
              if (_bind$5 === undefined) {
                sr = 0;
              } else {
                const _Some$3 = _bind$5;
                const _st = _Some$3;
                sr = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__num(_st, "sealedRounds"), 0);
              }
            }
            const _p = undefined;
            v = new _M0DTPC14json4Json6Number(sr, _p);
          } else {
            const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(_eval);
            if (_bind$4 === undefined) {
              v = _M0DTPC14json4Json4Null__;
            } else {
              const _Some$2 = _bind$4;
              const _em = _Some$2;
              v = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_em, "value"), _M0DTPC14json4Json4Null__);
            }
          }
          const _p = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6String(_key), v], 2);
          const entry = new _M0DTPC14json4Json5Array(_p);
          _M0MPC15array5Array4pushGUssEE(pairs, { _0: _M0FP37xmatrix8hub__mbt10norn__core23js__json__to__sort__key(entry), _1: entry });
        }
        continue;
      }
    }
  } else {
    const _Some = _bind;
    const _cont = _Some;
    const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_cont, "fibers");
    const _bind$2 = [];
    const fibers = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(fibers);
    while (true) {
      const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$3 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$3;
        const _x = _Some$2;
        const _fval = _x._1;
        const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(_fval);
        if (_bind$4 === undefined) {
        } else {
          const _Some$3 = _bind$4;
          const _fm = _Some$3;
          const fid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_fm, "id"), "");
          const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_fm, "wait");
          if (_bind$5 === undefined) {
          } else {
            const _Some$4 = _bind$5;
            const _wm = _Some$4;
            const wk = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_wm, "kind"), "");
            if (wk === "forEach" || wk === "together") {
              const lid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_wm, "loopId"), "");
              const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_wm, "state");
              let sr;
              if (_bind$6 === undefined) {
                sr = 0;
              } else {
                const _Some$5 = _bind$6;
                const _sm = _Some$5;
                sr = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__num(_sm, "sealedRounds"), 0);
              }
              const _p = `${fid}:${lid}`;
              const _tmp$2 = new _M0DTPC14json4Json6String(_p);
              const _p$2 = undefined;
              const _p$3 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$2, new _M0DTPC14json4Json6Number(sr, _p$2)], 2);
              const entry = new _M0DTPC14json4Json5Array(_p$3);
              _M0MPC15array5Array4pushGUssEE(pairs, { _0: _M0FP37xmatrix8hub__mbt10norn__core23js__json__to__sort__key(entry), _1: entry });
            }
          }
          const _bind$6 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_fm, "loops"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
          const _bind$7 = _bind$6.len;
          const _bind$8 = _bind$6.buf;
          let _tmp$2 = 0;
          while (true) {
            const _ = _tmp$2;
            if (_ < _bind$7) {
              const lf = _bind$8[_];
              const _bind$9 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(lf);
              if (_bind$9 === undefined) {
              } else {
                const _Some$4 = _bind$9;
                const _lfm = _Some$4;
                const lid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_lfm, "loopId"), "");
                const _bind$10 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_lfm, "state");
                let sr;
                if (_bind$10 === undefined) {
                  sr = 0;
                } else {
                  const _Some$5 = _bind$10;
                  const _sm = _Some$5;
                  sr = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__num(_sm, "sealedRounds"), 0);
                }
                const _p = `${fid}:${lid}`;
                const _tmp$3 = new _M0DTPC14json4Json6String(_p);
                const _p$2 = undefined;
                const _p$3 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$3, new _M0DTPC14json4Json6Number(sr, _p$2)], 2);
                const entry = new _M0DTPC14json4Json5Array(_p$3);
                _M0MPC15array5Array4pushGUssEE(pairs, { _0: _M0FP37xmatrix8hub__mbt10norn__core23js__json__to__sort__key(entry), _1: entry });
              }
              _tmp$2 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        continue;
      }
    }
  }
  _M0MPC15array5Array8sort__byGUssEE(pairs, (a, b) => _M0FP37xmatrix8hub__mbt10norn__core16compare__strings(a._0, b._0));
  const sorted = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = pairs.len;
  const _bind$3 = pairs.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const p = _bind$3[_];
      _M0MPC15array5Array4pushGUssEE(sorted, p._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(sorted), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core27plan__strip__flow__volatile(val) {
  switch (val.$tag) {
    case 5: {
      const _Array = val;
      const _arr = _Array._0;
      const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _bind = _arr.len;
      const _bind$2 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const item = _bind$2[_];
          _M0MPC15array5Array4pushGUssEE(out, _M0FP37xmatrix8hub__mbt10norn__core27plan__strip__flow__volatile(item));
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return new _M0DTPC14json4Json5Array(out);
    }
    case 6: {
      const _Object = val;
      const _m = _Object._0;
      const _bind$3 = [];
      const out$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
      while (true) {
        const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$4 === undefined) {
          break;
        } else {
          const _Some = _bind$4;
          const _x = _Some;
          const _k = _x._0;
          const _v = _x._1;
          if (_k === "result" || (_k === "at" || _k === "by")) {
            continue;
          }
          _M0MPB3Map3setGsRPC14json4JsonE(out$2, _k, _M0FP37xmatrix8hub__mbt10norn__core27plan__strip__flow__volatile(_v));
          continue;
        }
      }
      return new _M0DTPC14json4Json6Object(out$2);
    }
    default: {
      return val;
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core22plan__same__flow__json(steps_json) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(steps_json);
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix8hub__mbt10norn__core27plan__strip__flow__volatile(_v), false, 0, undefined);
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core18plan__pass__budget(ledger_json_len) {
  const denom = ledger_json_len <= 0 ? 1 : ledger_json_len;
  if (denom === 0) {
    $panic();
  }
  const raw = 20000000 / denom | 0;
  return raw < 24 ? 24 : raw > 300 ? 300 : raw;
}
function _M0FP37xmatrix8hub__mbt10norn__core32format__norn__reply__value__json(val) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(val);
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    const _m = _Some;
    const typ = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "type"), "");
    if (typ === "string") {
      return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "value"), "");
    }
    if (typ === "record") {
      const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_m, "fields");
      if (_bind$2 === undefined) {
      } else {
        const _Some$2 = _bind$2;
        const _fields = _Some$2;
        if (_fields.size === 1) {
          const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(_fields, "text");
          if (_bind$3 === undefined) {
          } else {
            const _Some$3 = _bind$3;
            const _x = _Some$3;
            if (_x.$tag === 6) {
              const _Object = _x;
              const _tm = _Object._0;
              if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_tm, "type"), _M0FP37xmatrix8hub__mbt10norn__core32format__norn__reply__value__jsonN6constrS5241)) {
                return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_tm, "value"), "");
              }
            }
          }
        }
      }
    }
    return _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(val);
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core25plan__classify__end__json(status, has_error, error, has_result, result_json) {
  let raw_result;
  if (has_error) {
    raw_result = error;
  } else {
    if (has_result) {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(result_json);
      if (_bind === undefined) {
        raw_result = "";
      } else {
        const _Some = _bind;
        const _val = _Some;
        const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(_val);
        let typ;
        if (_bind$2 === undefined) {
          typ = "";
        } else {
          const _Some$2 = _bind$2;
          const _m = _Some$2;
          typ = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "type"), "");
        }
        const _p = "unit";
        if (!(typ === _p)) {
          raw_result = _M0FP37xmatrix8hub__mbt10norn__core32format__norn__reply__value__json(_M0FP37xmatrix8hub__mbt10norn__core22unwrap__answered__json(_val));
        } else {
          raw_result = "";
        }
      }
    } else {
      raw_result = "";
    }
  }
  const result = raw_result === _M0FP37xmatrix8hub__mbt10norn__core15plan__unwritten ? "the answer" : _M0MPC16string6String8contains(raw_result, new _M0TPC16string10StringView(_M0FP37xmatrix8hub__mbt10norn__core15plan__unwritten, 0, _M0FP37xmatrix8hub__mbt10norn__core15plan__unwritten.length)) ? "" : raw_result;
  const _p = "end";
  const _tmp = { _0: "kind", _1: new _M0DTPC14json4Json6String(_p) };
  const _p$2 = status === "failed";
  const _bind = [_tmp, { _0: "failed", _1: _p$2 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__ }, { _0: "result", _1: new _M0DTPC14json4Json6String(result) }];
  const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 3), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$3), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core29plan__build__wait__step__json(has_at, at_ms, outside_streams_json) {
  const on_arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(outside_streams_json);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _streams = _Array._0;
      const _bind$2 = _streams.len;
      const _bind$3 = _streams.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$2) {
          const st = _bind$3[_];
          const _p = _M0FP37xmatrix8hub__mbt10norn__core23plan__stream__text__val(st);
          _M0MPC15array5Array4pushGUssEE(on_arr, new _M0DTPC14json4Json6String(_p));
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const _p = "wait";
  const _tmp = { _0: "kind", _1: new _M0DTPC14json4Json6String(_p) };
  let _tmp$2;
  if (has_at) {
    const _p$2 = _M0FP37xmatrix8hub__mbt10norn__core15format__iso__ms(at_ms);
    _tmp$2 = new _M0DTPC14json4Json6String(_p$2);
  } else {
    _tmp$2 = _M0DTPC14json4Json4Null__;
  }
  const _bind$2 = [_tmp, { _0: "at", _1: _tmp$2 }, { _0: "on", _1: new _M0DTPC14json4Json5Array(on_arr) }, { _0: "repeats", _1: _M0DTPC14json4Json5False__ }, { _0: "every", _1: _M0DTPC14json4Json4Null__ }];
  const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 5), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$2), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core30norn__request__words__internal(req, app_display_name) {
  const holder = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "holder"), "");
  const text = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "text"), "");
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(req, "action");
  if (_bind === undefined) {
    return { _0: holder, _1: text };
  } else {
    const verb = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "verb"), "");
    const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "context");
    let ctx_suffix;
    if (_bind$2 === undefined) {
      ctx_suffix = "";
    } else {
      const _Some = _bind$2;
      const _c = _Some;
      ctx_suffix = _c.length > 0 ? `: ${_c}` : "";
    }
    const words = verb === "prepare" ? `Approve ${text}${ctx_suffix}` : verb === "read" ? `Read ${text}${ctx_suffix}` : `Do ${text}, as approved`;
    return { _0: `@${app_display_name}`, _1: words };
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core28plan__build__ask__step__json(request_json, app_display_name, is_open) {
  let req;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(request_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          req = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "{}";
  }
  const verb = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "verb"), "");
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core30norn__request__words__internal(req, app_display_name);
  const _holder = _bind._0;
  const _text = _bind._1;
  const options = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(req, "options"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$3 = _bind$2.len;
  const _bind$4 = _bind$2.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const opt = _bind$4[_];
      const _p = _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(opt);
      _M0MPC15array5Array4pushGUssEE(options, new _M0DTPC14json4Json6String(_p));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const by_num = _M0FP37xmatrix8hub__mbt10norn__core11j__get__num(req, "by");
  const opened_at = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__num(req, "openedAt"), 0);
  let by_json;
  if (by_num.$tag === 1) {
    const _Some = by_num;
    const _b = _Some._0;
    if (is_open) {
      const _p = _M0FP37xmatrix8hub__mbt10norn__core15format__iso__ms(_b);
      by_json = new _M0DTPC14json4Json6String(_p);
    } else {
      by_json = _M0DTPC14json4Json4Null__;
    }
  } else {
    by_json = _M0DTPC14json4Json4Null__;
  }
  let within_json;
  if (by_num.$tag === 1) {
    const _Some = by_num;
    const _b = _Some._0;
    if (is_open) {
      within_json = _M0DTPC14json4Json4Null__;
    } else {
      const _p = _b - opened_at;
      const _p$2 = undefined;
      within_json = new _M0DTPC14json4Json6Number(_p, _p$2);
    }
  } else {
    within_json = _M0DTPC14json4Json4Null__;
  }
  const _tmp$2 = _M0MPB3Map3getGsRPC14json4JsonE(req, "conditions");
  const _bind$5 = [];
  const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  const conditions = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, new _M0DTPC14json4Json6Object(_p));
  const _p$2 = "ask";
  const _tmp$3 = { _0: "kind", _1: new _M0DTPC14json4Json6String(_p$2) };
  const _tmp$4 = { _0: "verb", _1: new _M0DTPC14json4Json6String(verb) };
  const _tmp$5 = { _0: "holder", _1: new _M0DTPC14json4Json6String(_holder) };
  const _tmp$6 = { _0: "text", _1: new _M0DTPC14json4Json6String(_text) };
  const _tmp$7 = { _0: "conditions", _1: conditions };
  const _tmp$8 = { _0: "options", _1: new _M0DTPC14json4Json5Array(options) };
  const _tmp$9 = { _0: "open", _1: is_open ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__ };
  const _tmp$10 = { _0: "by", _1: by_json };
  const _tmp$11 = { _0: "within", _1: within_json };
  const _tmp$12 = { _0: "main", _1: _M0DTPC14json4Json4Null__ };
  const _p$3 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$6 = [_tmp$3, _tmp$4, _tmp$5, _tmp$6, _tmp$7, _tmp$8, _tmp$9, _tmp$10, _tmp$11, _tmp$12, { _0: "otherwise", _1: new _M0DTPC14json4Json5Array(_p$3) }];
  const _p$4 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 11), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$4), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core6j__num(j) {
  if (j.$tag === 3) {
    const _Number = j;
    const _n = _Number._0;
    return new _M0DTPC16option6OptionGdE4Some(_n);
  } else {
    return _M0DTPC16option6OptionGdE4None__;
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core17days__from__civil(y_in, m, d) {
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
function _M0FP37xmatrix8hub__mbt10norn__core20parse__fixed__digits(s, pos, count) {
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
function _M0FP37xmatrix8hub__mbt10norn__core19parse__iso__utc__ms(raw) {
  const s = _M0FP37xmatrix8hub__mbt10norn__core8js__trim(raw);
  const len = s.length;
  if (len < 20 || ((4 >>> 0 < s.length ? s.charCodeAt(4) : $oob()) !== 45 || ((7 >>> 0 < s.length ? s.charCodeAt(7) : $oob()) !== 45 || ((10 >>> 0 < s.length ? s.charCodeAt(10) : $oob()) !== 84 || ((13 >>> 0 < s.length ? s.charCodeAt(13) : $oob()) !== 58 || (16 >>> 0 < s.length ? s.charCodeAt(16) : $oob()) !== 58))))) {
    return _M0DTPC16option6OptionGdE4None__;
  }
  _L: {
    const _bind = _M0FP37xmatrix8hub__mbt10norn__core20parse__fixed__digits(s, 0, 4);
    const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core20parse__fixed__digits(s, 5, 2);
    const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core20parse__fixed__digits(s, 8, 2);
    const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core20parse__fixed__digits(s, 11, 2);
    const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core20parse__fixed__digits(s, 14, 2);
    const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core20parse__fixed__digits(s, 17, 2);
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
                }
                let _tmp$2;
                if (pos >= len) {
                  _tmp$2 = true;
                } else {
                  const _p = pos;
                  _tmp$2 = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) !== 90;
                }
                if (_tmp$2) {
                  return _M0DTPC16option6OptionGdE4None__;
                }
                const days = _M0FP37xmatrix8hub__mbt10norn__core17days__from__civil(_year, _month, _day);
                return new _M0DTPC16option6OptionGdE4Some((days + 0) * 86400000 + (((Math.imul(((Math.imul(_hour, 3600) | 0) + (Math.imul(_minute, 60) | 0) | 0) + _second | 0, 1000) | 0) + millis | 0) + 0));
              }
            }
          }
        }
      }
    }
  }
  return _M0DTPC16option6OptionGdE4None__;
}
function _M0FP37xmatrix8hub__mbt10norn__core30plan__find__loop__return__json(stood_json, waits_json, rounds, has_at, at_ms) {
  const _bind = [];
  const waits = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(waits_json);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _wm = _Object._0;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_wm);
      while (true) {
        const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$3 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$3;
          const _x$2 = _Some$2;
          const _k = _x$2._0;
          const _v = _x$2._1;
          const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core6j__num(_v);
          if (_bind$4.$tag === 1) {
            const _Some$3 = _bind$4;
            const _n = _Some$3._0;
            _M0MPB3Map3setGsdE(waits, _k, _n);
          }
          continue;
        }
      }
    }
  }
  let stood;
  _L: {
    _L$2: {
      const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(stood_json);
      if (_bind$3 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          stood = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "{\"matchedIndex\":-1,\"hasEvery\":false,\"everyMs\":0}";
  }
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < stood.len) {
      _L$2: {
        if (idx < 0 || idx >= stood.len) {
          $panic();
        }
        const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(stood.buf[idx]);
        let entry;
        if (_bind$3 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$3;
          entry = _Some;
        }
        const s_rounds = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(entry, "rounds"), "");
        if (s_rounds === rounds) {
          break _L$2;
        }
        const _tmp$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(entry, "waits");
        const _bind$4 = [];
        const s_waits = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined));
        let advanced = false;
        const _it = _M0MPB3Map5iter2GsdE(waits);
        while (true) {
          const _bind$5 = _M0MPB5Iter24nextGsdE(_it);
          if (_bind$5 === undefined) {
            break;
          } else {
            const _Some = _bind$5;
            const _x = _Some;
            const _place = _x._0;
            const _count = _x._1;
            const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__num(s_waits, _place);
            if (_bind$6.$tag === 1) {
              const _Some$2 = _bind$6;
              const _prev_count = _Some$2._0;
              if (_count > _prev_count) {
                advanced = true;
                break;
              }
            }
            continue;
          }
        }
        if (advanced) {
          let has_every = false;
          let every_ms = 0;
          if (has_at) {
            const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(entry, "stepAt");
            if (_bind$5 === undefined) {
            } else {
              const _Some = _bind$5;
              const _at_str = _Some;
              const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core19parse__iso__utc__ms(_at_str);
              if (_bind$6.$tag === 1) {
                const _Some$2 = _bind$6;
                const _prev_ms = _Some$2._0;
                has_every = true;
                every_ms = at_ms - _prev_ms;
              }
            }
          }
          const _p = idx + 0;
          const _p$2 = undefined;
          const _tmp$3 = { _0: "matchedIndex", _1: new _M0DTPC14json4Json6Number(_p, _p$2) };
          const _p$3 = has_every;
          const _tmp$4 = { _0: "hasEvery", _1: _p$3 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__ };
          const _p$4 = every_ms;
          const _p$5 = undefined;
          const _bind$5 = [_tmp$3, _tmp$4, { _0: "everyMs", _1: new _M0DTPC14json4Json6Number(_p$4, _p$5) }];
          const _p$6 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 3), undefined);
          return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$6), false, 0, undefined);
        }
        break _L$2;
      }
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return "{\"matchedIndex\":-1,\"hasEvery\":false,\"everyMs\":0}";
}
function _M0FP37xmatrix8hub__mbt10norn__core27plan__group__outcomes__json(ways_json, outcomes_json) {
  const all_ways = new _M0TPB5ArrayGUsbEE([], 0);
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(ways_json);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      const _bind$2 = _arr.len;
      const _bind$3 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$2) {
          const w = _bind$3[_];
          const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(w);
          if (_bind$4 === undefined) {
          } else {
            const _Some$2 = _bind$4;
            const _wm = _Some$2;
            _M0MPC15array5Array4pushGUssEE(all_ways, { _0: _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_wm, "label"), ""), _1: _M0MPC16option6Option10unwrap__orGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(_wm, "failure"), false) });
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  let outcomes;
  _L: {
    _L$2: {
      const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(outcomes_json);
      if (_bind$2 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          outcomes = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "{\"main\":null,\"otherwise\":[],\"mainSteps\":[]}";
  }
  const groups_same = new _M0TPB5ArrayGsE([], 0);
  const groups_ways = new _M0TPB5ArrayGRPB5ArrayGUsbEEE([], 0);
  const groups_steps = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = outcomes.len;
  const _bind$3 = outcomes.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      _L$2: {
        const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(item);
        let om;
        if (_bind$4 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$4;
          om = _Some;
        }
        const idx = _M0MPC16double6Double7to__int(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__num(om, "wayIndex"), -1));
        if (idx < 0 || idx >= all_ways.len) {
          break _L$2;
        }
        const _tmp$2 = _M0MPB3Map3getGsRPC14json4JsonE(om, "steps");
        const _p = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const steps = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, new _M0DTPC14json4Json5Array(_p));
        const same = _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix8hub__mbt10norn__core27plan__strip__flow__volatile(steps), false, 0, undefined);
        let found = -1;
        let _tmp$3 = 0;
        while (true) {
          const gi = _tmp$3;
          if (gi < groups_same.len) {
            if (gi < 0 || gi >= groups_same.len) {
              $panic();
            }
            if (groups_same.buf[gi] === same) {
              found = gi;
              break;
            }
            _tmp$3 = gi + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (found >= 0) {
          const _bind$5 = found;
          if (_bind$5 < 0 || _bind$5 >= groups_ways.len) {
            $panic();
          }
          const _tmp$4 = groups_ways.buf[_bind$5];
          if (idx < 0 || idx >= all_ways.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGUssEE(_tmp$4, all_ways.buf[idx]);
        } else {
          _M0MPC15array5Array4pushGUssEE(groups_same, same);
          if (idx < 0 || idx >= all_ways.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGUssEE(groups_ways, new _M0TPB5ArrayGUsbEE([all_ways.buf[idx]], 1));
          _M0MPC15array5Array4pushGUssEE(groups_steps, steps);
        }
        break _L$2;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (groups_same.len === 0) {
    return "{\"main\":null,\"otherwise\":[],\"mainSteps\":[]}";
  }
  let main_json;
  if (groups_same.len > 1) {
    if (0 >= groups_ways.len) {
      $panic();
    }
    const _p = _M0FP37xmatrix8hub__mbt10norn__core26plan__ways__text__internal(groups_ways.buf[0], all_ways);
    main_json = new _M0DTPC14json4Json6String(_p);
  } else {
    main_json = _M0DTPC14json4Json4Null__;
  }
  const otherwise = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$2 = 1;
  while (true) {
    const gi = _tmp$2;
    if (gi < groups_same.len) {
      if (gi < 0 || gi >= groups_ways.len) {
        $panic();
      }
      const _p = _M0FP37xmatrix8hub__mbt10norn__core26plan__ways__text__internal(groups_ways.buf[gi], all_ways);
      const _tmp$3 = { _0: "when", _1: new _M0DTPC14json4Json6String(_p) };
      if (gi < 0 || gi >= groups_steps.len) {
        $panic();
      }
      const _bind$4 = [_tmp$3, { _0: "steps", _1: groups_steps.buf[gi] }];
      const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 2), undefined);
      _M0MPC15array5Array4pushGUssEE(otherwise, new _M0DTPC14json4Json6Object(_p$2));
      _tmp$2 = gi + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _tmp$3 = { _0: "main", _1: main_json };
  const _tmp$4 = { _0: "otherwise", _1: new _M0DTPC14json4Json5Array(otherwise) };
  if (0 >= groups_steps.len) {
    $panic();
  }
  const _bind$4 = [_tmp$3, _tmp$4, { _0: "mainSteps", _1: groups_steps.buf[0] }];
  const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 3), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json(name, typ, required) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(m, "name", new _M0DTPC14json4Json6String(name));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "type", new _M0DTPC14json4Json6String(typ));
  _M0MPB3Map3setGsRPC14json4JsonE(m, "required", required ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix8hub__mbt10norn__core20summary__event__json(kind) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(m, "kind", new _M0DTPC14json4Json6String(kind));
  const _p = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("summary", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("url", "string", false)], 2);
  _M0MPB3Map3setGsRPC14json4JsonE(m, "fields", new _M0DTPC14json4Json5Array(_p));
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix8hub__mbt10norn__core22action__output__fields(app, action_id) {
  const base = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("summary", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("url", "string", false)], 2);
  if (app === "cloudflare" && action_id === "query_database") {
    _M0MPC15array5Array4pushGUssEE(base, _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("rows", "json", true));
    return base;
  }
  if (app === "cloudflare" && action_id === "query_logs") {
    _M0MPC15array5Array4pushGUssEE(base, _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("counts", "json", true));
    return base;
  }
  if (action_id === "api_read" || (action_id === "graphql_read" || (action_id === "mcp_read" || (action_id === "api_write" || (action_id === "graphql_write" || action_id === "mcp_write"))))) {
    _M0MPC15array5Array4pushGUssEE(base, _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("body", "json", true));
    return base;
  }
  if (action_id === "api_plan" || action_id === "graphql_plan") {
    _M0MPC15array5Array4pushGUssEE(base, _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("digest", "string", true));
    _M0MPC15array5Array4pushGUssEE(base, _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("before", "json", true));
    return base;
  }
  return base;
}
function _M0FP37xmatrix8hub__mbt10norn__core24build__manifest__actions(app, provider_actions) {
  if (app === "github") {
    return new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = provider_actions.len;
  const _bind$2 = provider_actions.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      _L: {
        const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(item);
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _am = _Some;
          const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_am, "effect");
          let effect;
          if (_bind$4 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$4;
            const _e = _Some$2;
            if (_e.length > 0) {
              effect = _e;
            } else {
              break _L;
            }
          }
          const id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_am, "id"), "");
          const _bind$5 = [];
          const spec = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(spec, "name", new _M0DTPC14json4Json6String(id));
          _M0MPB3Map3setGsRPC14json4JsonE(spec, "effect", new _M0DTPC14json4Json6String(effect));
          if (app === "x" && id === "post") {
            const _p = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("account", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("text", "string", true)], 2);
            _M0MPB3Map3setGsRPC14json4JsonE(spec, "input", new _M0DTPC14json4Json5Array(_p));
            const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("summary", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("url", "string", false)], 2);
            _M0MPB3Map3setGsRPC14json4JsonE(spec, "output", new _M0DTPC14json4Json5Array(_p$2));
          } else {
            if (app === "x" && id === "publish_video") {
              const _p = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("account", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("text", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("video", "string", true)], 3);
              _M0MPB3Map3setGsRPC14json4JsonE(spec, "input", new _M0DTPC14json4Json5Array(_p));
              const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("summary", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("url", "string", false)], 2);
              _M0MPB3Map3setGsRPC14json4JsonE(spec, "output", new _M0DTPC14json4Json5Array(_p$2));
            } else {
              const _p = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("target", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("text", "string", true)], 2);
              _M0MPB3Map3setGsRPC14json4JsonE(spec, "input", new _M0DTPC14json4Json5Array(_p));
              const _p$2 = _M0FP37xmatrix8hub__mbt10norn__core22action__output__fields(app, id);
              _M0MPB3Map3setGsRPC14json4JsonE(spec, "output", new _M0DTPC14json4Json5Array(_p$2));
            }
          }
          _M0MPC15array5Array4pushGUssEE(out, new _M0DTPC14json4Json6Object(spec));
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
function _M0FP37xmatrix8hub__mbt10norn__core24static__event__manifests() {
  let gh_branch_buf = [_M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("branch", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("defaultBranch", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("url", "string", true)];
  let gh_branch_len = 3;
  const _p = "issues.opened";
  const _tmp = { _0: "kind", _1: new _M0DTPC14json4Json6String(_p) };
  const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("number", "int", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("title", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("author", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("url", "string", true)], 4);
  const _bind = [_tmp, { _0: "fields", _1: new _M0DTPC14json4Json5Array(_p$2) }];
  const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 2), undefined);
  const _tmp$2 = new _M0DTPC14json4Json6Object(_p$3);
  const _p$4 = "workflow_run.completed";
  const _tmp$3 = { _0: "kind", _1: new _M0DTPC14json4Json6String(_p$4) };
  const _tmp$4 = _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("workflow", "string", true);
  const _tmp$5 = _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("displayTitle", "string", false);
  const _tmp$6 = _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("conclusion", "string", true);
  if (0 >= gh_branch_len) {
    $panic();
  }
  const _tmp$7 = gh_branch_buf[0];
  if (1 >= gh_branch_len) {
    $panic();
  }
  const _tmp$8 = gh_branch_buf[1];
  if (2 >= gh_branch_len) {
    $panic();
  }
  const _p$5 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$4, _tmp$5, _tmp$6, _tmp$7, _tmp$8, gh_branch_buf[2]], 6);
  const _bind$2 = [_tmp$3, { _0: "fields", _1: new _M0DTPC14json4Json5Array(_p$5) }];
  const _p$6 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 2), undefined);
  const _tmp$9 = new _M0DTPC14json4Json6Object(_p$6);
  const _p$7 = "pull_request.closed";
  const _tmp$10 = { _0: "kind", _1: new _M0DTPC14json4Json6String(_p$7) };
  const _tmp$11 = _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("number", "int", true);
  const _tmp$12 = _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("title", "string", true);
  const _tmp$13 = _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("merged", "bool", true);
  if (0 >= gh_branch_len) {
    $panic();
  }
  const _tmp$14 = gh_branch_buf[0];
  if (1 >= gh_branch_len) {
    $panic();
  }
  const _tmp$15 = gh_branch_buf[1];
  if (2 >= gh_branch_len) {
    $panic();
  }
  const _p$8 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$11, _tmp$12, _tmp$13, _tmp$14, _tmp$15, gh_branch_buf[2]], 6);
  const _bind$3 = [_tmp$10, { _0: "fields", _1: new _M0DTPC14json4Json5Array(_p$8) }];
  const _p$9 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 2), undefined);
  const gh_events = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$2, _tmp$9, new _M0DTPC14json4Json6Object(_p$9)], 3);
  const _p$10 = "message.received";
  const _tmp$16 = { _0: "kind", _1: new _M0DTPC14json4Json6String(_p$10) };
  const _p$11 = new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("messageId", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("to", "list<string>", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("subject", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("from", "string", false)], 4);
  const _bind$4 = [_tmp$16, { _0: "fields", _1: new _M0DTPC14json4Json5Array(_p$11) }];
  const _p$12 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 2), undefined);
  const gmail_events = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(_p$12)], 1);
  let asc_summary_buf = [_M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("summary", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("url", "string", false), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("app", "string", true)];
  let asc_summary_len = 3;
  if (0 >= asc_summary_len) {
    $panic();
  }
  const _tmp$17 = asc_summary_buf[0];
  if (1 >= asc_summary_len) {
    $panic();
  }
  const _tmp$18 = asc_summary_buf[1];
  if (2 >= asc_summary_len) {
    $panic();
  }
  const asc_transition = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$17, _tmp$18, asc_summary_buf[2], _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("previous", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("next", "string", true)], 5);
  const _p$13 = "feedback";
  const _tmp$19 = { _0: "kind", _1: new _M0DTPC14json4Json6String(_p$13) };
  if (0 >= asc_summary_len) {
    $panic();
  }
  const _tmp$20 = asc_summary_buf[0];
  if (1 >= asc_summary_len) {
    $panic();
  }
  const _tmp$21 = asc_summary_buf[1];
  if (2 >= asc_summary_len) {
    $panic();
  }
  const _p$14 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$20, _tmp$21, asc_summary_buf[2], _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("feedbackKind", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("feedbackId", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("build", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("device", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("os", "string", true), _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("comment", "string", true)], 9);
  const _bind$5 = [_tmp$19, { _0: "fields", _1: new _M0DTPC14json4Json5Array(_p$14) }];
  const _p$15 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 2), undefined);
  const _tmp$22 = new _M0DTPC14json4Json6Object(_p$15);
  const _p$16 = "version";
  const _bind$6 = [{ _0: "kind", _1: new _M0DTPC14json4Json6String(_p$16) }, { _0: "fields", _1: new _M0DTPC14json4Json5Array(asc_transition) }];
  const _p$17 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 2), undefined);
  const _tmp$23 = new _M0DTPC14json4Json6Object(_p$17);
  const _p$18 = "build";
  const _tmp$24 = { _0: "kind", _1: new _M0DTPC14json4Json6String(_p$18) };
  if (0 >= asc_summary_len) {
    $panic();
  }
  const _tmp$25 = asc_summary_buf[0];
  if (1 >= asc_summary_len) {
    $panic();
  }
  const _tmp$26 = asc_summary_buf[1];
  if (2 >= asc_summary_len) {
    $panic();
  }
  const _p$19 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$25, _tmp$26, asc_summary_buf[2], _M0FP37xmatrix8hub__mbt10norn__core17field__spec__json("next", "string", true)], 4);
  const _bind$7 = [_tmp$24, { _0: "fields", _1: new _M0DTPC14json4Json5Array(_p$19) }];
  const _p$20 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 2), undefined);
  const _tmp$27 = new _M0DTPC14json4Json6Object(_p$20);
  const _p$21 = "beta";
  const _bind$8 = [{ _0: "kind", _1: new _M0DTPC14json4Json6String(_p$21) }, { _0: "fields", _1: new _M0DTPC14json4Json5Array(asc_transition) }];
  const _p$22 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 2), undefined);
  const asc_events = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$22, _tmp$23, _tmp$27, new _M0DTPC14json4Json6Object(_p$22), _M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("commerce")], 5);
  return new _M0TPB5ArrayGUsRPB5ArrayGRPC14json4JsonEEE([{ _0: "github", _1: gh_events }, { _0: "gmail", _1: gmail_events }, { _0: "webhook", _1: new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("delivery")], 1) }, { _0: "cloudflare", _1: new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("fired"), _M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("resolved")], 2) }, { _0: "sentry", _1: new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("issue.created"), _M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("issue.regressed"), _M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("issue.resolved"), _M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("alert")], 4) }, { _0: "gcp", _1: new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("fired"), _M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("resolved")], 2) }, { _0: "stripe", _1: new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("invoice.payment_failed"), _M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("charge.succeeded")], 2) }, { _0: "vercel", _1: new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("deployment.error"), _M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("deployment.succeeded")], 2) }, { _0: "linear", _1: new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("issue.created"), _M0FP37xmatrix8hub__mbt10norn__core20summary__event__json("issue.updated")], 2) }, { _0: "appstoreconnect", _1: asc_events }], 10);
}
function _M0FP37xmatrix8hub__mbt10norn__core40build__connector__event__manifests__json(provider_manifests_json) {
  const providers = new _M0TPB5ArrayGUsRPB5ArrayGRPC14json4JsonEEE([], 0);
  const _bind = [];
  const provider_actions_map = _M0MPB3Map3MapGsRPB5ArrayGRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB5ArrayGRPC14json4JsonEEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(provider_manifests_json);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      const _bind$3 = _arr.len;
      const _bind$4 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$3) {
          const item = _bind$4[_];
          const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(item);
          if (_bind$5 === undefined) {
          } else {
            const _Some$2 = _bind$5;
            const _pm = _Some$2;
            const id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_pm, "id"), "");
            const actions = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_pm, "actions"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
            _M0MPC15array5Array4pushGUssEE(providers, { _0: id, _1: actions });
            _M0MPB3Map3setGsRPB5ArrayGRPC14json4JsonEE(provider_actions_map, id, actions);
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const statics = _M0FP37xmatrix8hub__mbt10norn__core24static__event__manifests();
  const _bind$3 = [];
  const known = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$4 = statics.len;
  const _bind$5 = statics.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$4) {
      const pair = _bind$5[_];
      const _app = pair._0;
      const _events = pair._1;
      _M0MPB3Map3setGsbE(known, _app, true);
      const raw_actions = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPB5ArrayGRPC14json4JsonEE(provider_actions_map, _app), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
      const actions = _M0FP37xmatrix8hub__mbt10norn__core24build__manifest__actions(_app, raw_actions);
      if (_events.len > 0 || actions.len > 0) {
        const _bind$6 = [{ _0: "app", _1: new _M0DTPC14json4Json6String(_app) }, { _0: "events", _1: new _M0DTPC14json4Json5Array(_events) }, { _0: "actions", _1: new _M0DTPC14json4Json5Array(actions) }];
        const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 3), undefined);
        _M0MPC15array5Array4pushGUssEE(out, new _M0DTPC14json4Json6Object(_p));
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = providers.len;
  const _bind$7 = providers.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$6) {
      const pair = _bind$7[_];
      _L: {
        const _app = pair._0;
        const _raw_actions = pair._1;
        if (_M0MPB3Map8containsGsbE(known, _app)) {
          break _L;
        }
        const actions = _M0FP37xmatrix8hub__mbt10norn__core24build__manifest__actions(_app, _raw_actions);
        if (actions.len > 0) {
          const _tmp$3 = { _0: "app", _1: new _M0DTPC14json4Json6String(_app) };
          const _p = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          const _bind$8 = [_tmp$3, { _0: "events", _1: new _M0DTPC14json4Json5Array(_p) }, { _0: "actions", _1: new _M0DTPC14json4Json5Array(actions) }];
          const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 3), undefined);
          _M0MPC15array5Array4pushGUssEE(out, new _M0DTPC14json4Json6Object(_p$2));
        }
        break _L;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core27extract__string__field__val(fields, key) {
  if (fields === undefined) {
    return undefined;
  } else {
    const _Some = fields;
    const _f = _Some;
    _L: {
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_f, key);
      if (_bind === undefined) {
        break _L;
      } else {
        const _Some$2 = _bind;
        const _x = _Some$2;
        if (_x.$tag === 6) {
          const _Object = _x;
          const _vm = _Object._0;
          return _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_vm, "type"), _M0FP37xmatrix8hub__mbt10norn__core27extract__string__field__valN6constrS5567) ? _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_vm, "value") : undefined;
        } else {
          break _L;
        }
      }
    }
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core31norn__action__statement__result(app, action, input) {
  let fields;
  _L: {
    _L$2: {
      if (input === undefined) {
        break _L$2;
      } else {
        const _Some = input;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          const _m = _Object._0;
          fields = _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "type"), _M0FP37xmatrix8hub__mbt10norn__core31norn__action__statement__resultN6constrS5578) ? _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_m, "fields") : undefined;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    fields = undefined;
  }
  if (app === "x" && (action === "post" || action === "publish_video")) {
    const account = _M0FP37xmatrix8hub__mbt10norn__core27extract__string__field__val(fields, "account");
    const words = _M0FP37xmatrix8hub__mbt10norn__core27extract__string__field__val(fields, "text");
    const video = _M0FP37xmatrix8hub__mbt10norn__core27extract__string__field__val(fields, "video");
    _L$2: {
      if (account === undefined) {
        break _L$2;
      } else {
        const _Some = account;
        const _acc = _Some;
        if (words === undefined) {
          break _L$2;
        } else {
          const _Some$2 = words;
          const _w = _Some$2;
          if (action === "publish_video") {
            if (video === undefined) {
              return new _M0DTPB6ResultGUssEsE3Err(`${app} ${action} takes account, text, video as text`);
            } else {
              const _Some$3 = video;
              const _vid = _Some$3;
              const _bind = [{ _0: "text", _1: new _M0DTPC14json4Json6String(_w) }, { _0: "video", _1: new _M0DTPC14json4Json6String(_vid) }];
              const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 2), undefined);
              const payload = _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
              return new _M0DTPB6ResultGUssEsE2Ok({ _0: _acc, _1: payload });
            }
          } else {
            const _bind = [{ _0: "text", _1: new _M0DTPC14json4Json6String(_w) }];
            const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 1), undefined);
            const payload = _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
            return new _M0DTPB6ResultGUssEsE2Ok({ _0: _acc, _1: payload });
          }
        }
      }
    }
    const names = action === "post" ? "account, text" : "account, text, video";
    return new _M0DTPB6ResultGUssEsE3Err(`${app} ${action} takes ${names} as text`);
  } else {
    const target = _M0FP37xmatrix8hub__mbt10norn__core27extract__string__field__val(fields, "target");
    const words = _M0FP37xmatrix8hub__mbt10norn__core27extract__string__field__val(fields, "text");
    _L$2: {
      if (target === undefined) {
        break _L$2;
      } else {
        const _Some = target;
        const _t = _Some;
        if (words === undefined) {
          break _L$2;
        } else {
          const _Some$2 = words;
          const _w = _Some$2;
          return new _M0DTPB6ResultGUssEsE2Ok({ _0: _t, _1: _w });
        }
      }
    }
    return new _M0DTPB6ResultGUssEsE3Err(`${app} ${action} takes target, text as text`);
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core29norn__action__statement__json(app, action, input_json) {
  const input = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(input_json);
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core31norn__action__statement__result(app, action, input);
  if (_bind.$tag === 1) {
    const _Ok = _bind;
    const _x = _Ok._0;
    const _target = _x._0;
    const _text = _x._1;
    const _bind$2 = [{ _0: "target", _1: new _M0DTPC14json4Json6String(_target) }, { _0: "text", _1: new _M0DTPC14json4Json6String(_text) }];
    const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 2), undefined);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
  } else {
    const _Err = _bind;
    const _refusal = _Err._0;
    const _bind$2 = [{ _0: "refusal", _1: new _M0DTPC14json4Json6String(_refusal) }];
    const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 1), undefined);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alpha(c) {
  return c >= 65 && c <= 90 || c >= 97 && c <= 122;
}
function _M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alnum(c) {
  return _M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alpha(c) || c >= 48 && c <= 57;
}
function _M0FP37xmatrix8hub__mbt10norn__core22is__email__local__char(c) {
  return _M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alnum(c) || (c === 46 || (c === 95 || (c === 37 || (c === 43 || c === 45))));
}
function _M0FP37xmatrix8hub__mbt10norn__core23is__email__domain__char(c) {
  return _M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alnum(c) || (c === 46 || c === 45);
}
function _M0FP37xmatrix8hub__mbt10norn__core12ascii__lower(s) {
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
        const _p = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix8hub__mbt10norn__core27extract__emails__from__line(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      if (_M0FP37xmatrix8hub__mbt10norn__core22is__email__local__char(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob())) {
        const start = i;
        while (true) {
          let _tmp;
          if (i < len) {
            const _p$2 = i;
            _tmp = _M0FP37xmatrix8hub__mbt10norn__core22is__email__local__char(_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob());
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
        if (i < len) {
          const _p$2 = i;
          _tmp = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 64;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          const at_pos = i;
          i = i + 1 | 0;
          const dom_start = i;
          while (true) {
            let _tmp$2;
            if (i < len) {
              const _p$2 = i;
              _tmp$2 = _M0FP37xmatrix8hub__mbt10norn__core23is__email__domain__char(_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob());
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
          const dom_end = i;
          if (at_pos > start && dom_end > dom_start) {
            let last_dot = -1;
            let _tmp$2 = dom_start;
            while (true) {
              const k = _tmp$2;
              if (k < dom_end) {
                if ((k >>> 0 < s.length ? s.charCodeAt(k) : $oob()) === 46) {
                  last_dot = k;
                }
                _tmp$2 = k + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (last_dot > dom_start) {
              let tld_end = last_dot + 1 | 0;
              while (true) {
                let _tmp$3;
                if (tld_end < dom_end) {
                  const _p$2 = tld_end;
                  _tmp$3 = _M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alpha(_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob());
                } else {
                  _tmp$3 = false;
                }
                if (_tmp$3) {
                  tld_end = tld_end + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              if ((tld_end - (last_dot + 1 | 0) | 0) >= 2) {
                _M0MPC15array5Array4pushGUssEE(out, _M0FP37xmatrix8hub__mbt10norn__core12ascii__lower(_M0FP37xmatrix8hub__mbt10norn__core8sub__str(s, start, tld_end)));
                i = tld_end;
                continue;
              }
            }
          }
        }
      } else {
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt10norn__core18split__lines__crlf(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let start = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      let _tmp;
      if (c === 13) {
        let _tmp$2;
        if ((i + 1 | 0) < len) {
          const _p$2 = i + 1 | 0;
          _tmp$2 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 10;
        } else {
          _tmp$2 = false;
        }
        _tmp = _tmp$2;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        _M0MPC15array5Array4pushGUssEE(out, _M0FP37xmatrix8hub__mbt10norn__core8sub__str(s, start, i));
        i = i + 2 | 0;
        start = i;
      } else {
        if (c === 10) {
          _M0MPC15array5Array4pushGUssEE(out, _M0FP37xmatrix8hub__mbt10norn__core8sub__str(s, start, i));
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
  _M0MPC15array5Array4pushGUssEE(out, _M0FP37xmatrix8hub__mbt10norn__core8sub__str(s, start, len));
  return out;
}
function _M0FP37xmatrix8hub__mbt10norn__core16starts__with__ci(s, prefix_lower) {
  const plen = prefix_lower.length;
  if (s.length < plen) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < plen) {
      let c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 65 && c <= 90) {
        c = c + 32 | 0;
      }
      if (c !== (i >>> 0 < prefix_lower.length ? prefix_lower.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8hub__mbt10norn__core33extract__gmail__event__data__json(message_id, mailbox_address, has_private_detail, private_detail) {
  let subject = "";
  let from = "";
  const to_list = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const to_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  if (has_private_detail && private_detail.length > 0) {
    const lines = _M0FP37xmatrix8hub__mbt10norn__core18split__lines__crlf(private_detail);
    const limit = lines.len < 20 ? lines.len : 20;
    let _tmp = 0;
    while (true) {
      const idx = _tmp;
      if (idx < limit) {
        if (idx < 0 || idx >= lines.len) {
          $panic();
        }
        const raw_line = lines.buf[idx];
        if (subject.length === 0 && _M0FP37xmatrix8hub__mbt10norn__core16starts__with__ci(raw_line, "subject:")) {
          const rest = _M0FP37xmatrix8hub__mbt10norn__core8js__trim(_M0FP37xmatrix8hub__mbt10norn__core8sub__str(raw_line, 8, raw_line.length));
          if (rest.length > 0) {
            subject = rest;
          }
        } else {
          if (from.length === 0 && _M0FP37xmatrix8hub__mbt10norn__core16starts__with__ci(raw_line, "from:")) {
            const rest = _M0FP37xmatrix8hub__mbt10norn__core8js__trim(_M0FP37xmatrix8hub__mbt10norn__core8sub__str(raw_line, 5, raw_line.length));
            if (rest.length > 0) {
              from = rest;
            }
          } else {
            if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__ci(raw_line, "to:")) {
              const rest = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(raw_line, 3, raw_line.length);
              const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core27extract__emails__from__line(rest);
              const _bind$3 = _bind$2.len;
              const _bind$4 = _bind$2.buf;
              let _tmp$2 = 0;
              while (true) {
                const _ = _tmp$2;
                if (_ < _bind$3) {
                  const email = _bind$4[_];
                  if (!_M0MPB3Map8containsGsbE(to_seen, email)) {
                    _M0MPB3Map3setGsbE(to_seen, email, true);
                    _M0MPC15array5Array4pushGUssEE(to_list, email);
                  }
                  _tmp$2 = _ + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            } else {
              if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__ci(raw_line, "cc:")) {
                const rest = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(raw_line, 3, raw_line.length);
                const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core27extract__emails__from__line(rest);
                const _bind$3 = _bind$2.len;
                const _bind$4 = _bind$2.buf;
                let _tmp$2 = 0;
                while (true) {
                  const _ = _tmp$2;
                  if (_ < _bind$3) {
                    const email = _bind$4[_];
                    if (!_M0MPB3Map8containsGsbE(to_seen, email)) {
                      _M0MPB3Map3setGsbE(to_seen, email, true);
                      _M0MPC15array5Array4pushGUssEE(to_list, email);
                    }
                    _tmp$2 = _ + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
              } else {
                if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__ci(raw_line, "delivered-to:")) {
                  const rest = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(raw_line, 13, raw_line.length);
                  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core27extract__emails__from__line(rest);
                  const _bind$3 = _bind$2.len;
                  const _bind$4 = _bind$2.buf;
                  let _tmp$2 = 0;
                  while (true) {
                    const _ = _tmp$2;
                    if (_ < _bind$3) {
                      const email = _bind$4[_];
                      if (!_M0MPB3Map8containsGsbE(to_seen, email)) {
                        _M0MPB3Map3setGsbE(to_seen, email, true);
                        _M0MPC15array5Array4pushGUssEE(to_list, email);
                      }
                      _tmp$2 = _ + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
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
  }
  if (to_list.len === 0 && mailbox_address.length > 0) {
    _M0MPC15array5Array4pushGUssEE(to_list, _M0FP37xmatrix8hub__mbt10norn__core12ascii__lower(mailbox_address));
  }
  const to_json = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = to_list.len;
  const _bind$3 = to_list.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      _M0MPC15array5Array4pushGUssEE(to_json, new _M0DTPC14json4Json6String(item));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _tmp$2 = { _0: "messageId", _1: new _M0DTPC14json4Json6String(message_id) };
  const _tmp$3 = { _0: "to", _1: new _M0DTPC14json4Json5Array(to_json) };
  const _p = subject;
  const _tmp$4 = { _0: "subject", _1: new _M0DTPC14json4Json6String(_p) };
  const _p$2 = from;
  const _bind$4 = [_tmp$2, _tmp$3, _tmp$4, { _0: "from", _1: new _M0DTPC14json4Json6String(_p$2) }];
  const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 4), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$3), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core21norn__github__library() {
  return "/** GitHub repository events built on the standard Events capability. */\npub type issue = { number: int, title: string, author: string, url: string }\npub type ciFailure = { workflow: string, branch: string, conclusion: string, url: string }\npub type mergedPr = { number: int, title: string, branch: string, url: string }\n\ntype workflowData = { workflow: string, conclusion: string, branch: string, defaultBranch: string, url: string }\ntype pullData = { number: int, title: string, merged: bool, branch: string, defaultBranch: string, url: string }\n\nlet issueKind: Events.kind<issue> = Events.kind(\"github\", \"issues.opened\")\nlet workflowKind: Events.kind<workflowData> = Events.kind(\"github\", \"workflow_run.completed\")\nlet pullKind: Events.kind<pullData> = Events.kind(\"github\", \"pull_request.closed\")\n\n/** Stream of newly opened issues on `repo` (\"owner/repo\"). */\npub let issueOpened = (repo: string) =>\n  Events.events(issueKind, ~source=repo)->map(env => env.data)\n\n/** Stream of failed workflow runs on `repo`'s default branch. */\npub let ciFailed = (repo: string) =>\n  Events.events(workflowKind, ~source=repo)->filterMap(env =>\n    if env.data.conclusion == \"failure\" && env.data.branch == env.data.defaultBranch {\n      Some({ workflow: env.data.workflow, branch: env.data.branch, conclusion: env.data.conclusion, url: env.data.url })\n    } else {\n      None\n    })\n\n/** Stream of pull requests merged into `repo`'s default branch. */\npub let prMerged = (repo: string) =>\n  Events.events(pullKind, ~source=repo)->filterMap(env =>\n    if env.data.merged && env.data.branch == env.data.defaultBranch {\n      Some({ number: env.data.number, title: env.data.title, branch: env.data.branch, url: env.data.url })\n    } else {\n      None\n    })\n";
}
function _M0FP37xmatrix8hub__mbt10norn__core20norn__gmail__library() {
  return "/** Gmail mailbox events built on the standard Events capability. */\npub type mailRef = { messageId: string }\n\ntype mailData = { messageId: string, to: list<string>, subject: string }\n\nlet mailKind: Events.kind<mailData> = Events.kind(\"gmail\", \"message.received\")\n\n/**\n * Stream of stable message references for mail addressed to `address`\n * (and optionally matching `~subjectContains`). Filtering happens inside the\n * authorized scope; downstream requests receive only `mailRef` (zero PII).\n */\npub let receivedAt = (address: string, ~subjectContains: string=\"\") =>\n  Events.events(mailKind)->filterMap(env => {\n    let target = String.toLowerCase(address)\n    let matchedTo = List.some(env.data.to, a => String.toLowerCase(a) == target)\n    let matchedSubject = subjectContains == \"\" || String.includes(String.toLowerCase(env.data.subject), String.toLowerCase(subjectContains))\n    if matchedTo && matchedSubject {\n      Some({ messageId: env.data.messageId })\n    } else {\n      None\n    }\n  })\n";
}
function _M0FP37xmatrix8hub__mbt10norn__core16norn__x__library() {
  return "/** Posts on X, built on the standard Actions capability. */\npub type posted = { summary: string, url: option<string> }\n\ntype post = { account: string, text: string }\ntype videoPost = { account: string, text: string, video: string }\n\nlet postAction: Actions.action<post, posted> = Actions.action(\"x\", \"post\")\nlet videoAction: Actions.action<videoPost, posted> = Actions.action(\"x\", \"publish_video\")\n\n/**\n * Fixes one text post as `account` (\"@handle\" or the account ID) and has it\n * admitted under the X connection's permission. Nothing is posted yet.\n */\npub let preparePost = (account: string, text: string) =>\n  Actions.prepare(postAction, { account, text })\n\n/**\n * Fixes one post with a video: `video` is \"<message ID>/<attachment ID>\" of an\n * MP4 in the program's conversation. Nothing is uploaded or posted yet.\n */\npub let prepareVideo = (account: string, video: string, text: string) =>\n  Actions.prepare(videoAction, { account, text, video })\n\n/** Publishes what was prepared, once. The video is uploaded now. */\npub let publish = ready => Actions.perform(ready)\n";
}
function _M0FP37xmatrix8hub__mbt10norn__core34norn__app__store__connect__library() {
  return "/** App Store Connect & TestFlight events built on the standard Events capability. */\npub type feedback = {\n  summary: string,\n  feedbackKind: string,\n  feedbackId: string,\n  app: string,\n  build: string,\n  device: string,\n  os: string,\n  comment: string,\n}\n\nlet feedbackKind: Events.kind<feedback> = Events.kind(\"appstoreconnect\", \"feedback\")\n\nlet feedbackStream = (bundleId: string) =>\n  if bundleId == \"*\" {\n    Events.events(feedbackKind)\n  } else {\n    Events.events(feedbackKind, ~source=\"appstoreconnect:\" ++ String.toLowerCase(bundleId))\n  }\n\n/** Stream of TestFlight tester feedback (both crash reports and screenshot feedback) for `bundleId` (or `\"*\"` for all apps). */\npub let testflightFeedback = (bundleId: string) =>\n  feedbackStream(bundleId)->map(env => env.data)\n\n/** Stream of TestFlight crash reports for `bundleId` (or `\"*\"` for all apps). */\npub let testflightCrash = (bundleId: string) =>\n  feedbackStream(bundleId)->filterMap(env =>\n    if env.data.feedbackKind == \"crash\" {\n      Some(env.data)\n    } else {\n      None\n    })\n\n/** Stream of TestFlight screenshot feedback for `bundleId` (or `\"*\"` for all apps). */\npub let testflightScreenshot = (bundleId: string) =>\n  feedbackStream(bundleId)->filterMap(env =>\n    if env.data.feedbackKind == \"screenshot\" {\n      Some(env.data)\n    } else {\n      None\n    })\n";
}
function _M0FP37xmatrix8hub__mbt10norn__core12ascii__upper(s) {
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
        const _p = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix8hub__mbt10norn__core14is__word__char(c) {
  return _M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alnum(c) || c === 95;
}
function _M0FP37xmatrix8hub__mbt10norn__core16split__lines__lf(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let start = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === 10) {
        _M0MPC15array5Array4pushGUssEE(out, _M0FP37xmatrix8hub__mbt10norn__core8sub__str(s, start, i));
        start = i + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGUssEE(out, _M0FP37xmatrix8hub__mbt10norn__core8sub__str(s, start, len));
  return out;
}
function _M0FP37xmatrix8hub__mbt10norn__core15normalize__crlf(s) {
  const len = s.length;
  let has_cr = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < (len - 1 | 0)) {
      let _tmp$2;
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === 13) {
        const _p = i + 1 | 0;
        _tmp$2 = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 10;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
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
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      let _tmp$2;
      const _p = i;
      if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 13) {
        let _tmp$3;
        if ((i + 1 | 0) < len) {
          const _p$2 = i + 1 | 0;
          _tmp$3 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 10;
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, 10);
        i = i + 2 | 0;
      } else {
        const _p$2 = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(s, i, i + 1 | 0);
        sb.val = `${sb.val}${_p$2}`;
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt10norn__core30strip__markdown__inline__chars(s) {
  const len = s.length;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      _L: {
        const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
        if (c === 96 || (c === 42 || (c === 95 || (c === 91 || c === 93)))) {
          break _L;
        }
        const _p = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(s, i, i + 1 | 0);
        sb.val = `${sb.val}${_p}`;
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt10norn__core8js__trim(sb.val);
}
function _M0FP37xmatrix8hub__mbt10norn__core11repeat__str(ch, count) {
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < count) {
      _M0IPB13StringBuilderPB6Logger11write__char(sb, ch);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt10norn__core11fence__text(body) {
  const len = body.length;
  let max_run = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      if ((_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 96) {
        const start = i;
        while (true) {
          let _tmp;
          if (i < len) {
            const _p$2 = i;
            _tmp = (_p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob()) === 96;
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
        const run = i - start | 0;
        if (run > max_run) {
          max_run = run;
        }
      } else {
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  const ticks_len = (max_run + 1 | 0) > 3 ? max_run + 1 | 0 : 3;
  const ticks = _M0FP37xmatrix8hub__mbt10norn__core11repeat__str(96, ticks_len);
  return `${ticks}text\n${body}\n${ticks}`;
}
function _M0FP37xmatrix8hub__mbt10norn__core6j__str(j) {
  if (j.$tag === 4) {
    const _String = j;
    const _s = _String._0;
    return _s;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core6j__get(m, key) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 0) {
      return undefined;
    } else {
      return _x;
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core21norn__host__interface() {
  return "// A workflow failed on the default branch of the repository \"owner/repo\".\nexternal ciFailed: (string) => stream<string>\n\n// A pull request was merged into the default branch of the repository \"owner/repo\".\nexternal prMerged: (string) => stream<string>\n\n// A connected app delivered an event: appEvent(\"sentry\", ~feature=\"issue.created\").\nexternal appEvent: (string, ~feature: string=?) => stream<string>\n";
}
function _M0FP37xmatrix8hub__mbt10norn__core30reserved__norn__library__names() {
  return ["Std", "Events", "Actions", "Holds", "Admission", "GitHub", "Gmail", "X", "AppStoreConnect"];
}
function _M0FP37xmatrix8hub__mbt10norn__core27is__reserved__library__name(name) {
  return name === "Std" || (name === "Events" || (name === "Actions" || (name === "Holds" || (name === "Admission" || (name === "GitHub" || (name === "Gmail" || (name === "X" || name === "AppStoreConnect")))))));
}
function _M0FP37xmatrix8hub__mbt10norn__core19norn__block__source(name, has_edition, edition) {
  return !has_edition ? `\`\`\`norn run ${name}` : `\`\`\`norn ${edition} run ${name}`;
}
function _M0FP37xmatrix8hub__mbt10norn__core23finalize__named__blocks(raw_blocks_json, key_field, dup_prefix, dup_suffix) {
  let blocks;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(raw_blocks_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          blocks = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "[]";
  }
  const _bind = [];
  const counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  const _bind$2 = blocks.len;
  const _bind$3 = blocks.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(item);
      if (_bind$4 === undefined) {
      } else {
        const _Some = _bind$4;
        const _m = _Some;
        const key = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, key_field), "");
        _M0MPB3Map3setGsiE(counts, key, _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(counts, key), 0) + 1 | 0);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$4 = blocks.len;
  const _bind$5 = blocks.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const item = _bind$5[_];
      const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(item);
      if (_bind$6 === undefined) {
      } else {
        const _Some = _bind$6;
        const _m = _Some;
        const key = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, key_field), "");
        const _bind$7 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "problem");
        const has_problem = !(_bind$7 === undefined);
        if (has_problem || _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(counts, key), 0) < 2) {
          _M0MPC15array5Array4pushGUssEE(out, item);
        } else {
          const _bind$8 = [];
          const copy = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
          const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
          while (true) {
            const _bind$9 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
            if (_bind$9 === undefined) {
              break;
            } else {
              const _Some$2 = _bind$9;
              const _x = _Some$2;
              const _k = _x._0;
              const _v = _x._1;
              _M0MPB3Map3setGsRPC14json4JsonE(copy, _k, _v);
              continue;
            }
          }
          const _p = `${dup_prefix}${key}${dup_suffix}`;
          _M0MPB3Map3setGsRPC14json4JsonE(copy, "problem", new _M0DTPC14json4Json6String(_p));
          _M0MPC15array5Array4pushGUssEE(out, new _M0DTPC14json4Json6Object(copy));
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core33finalize__norn__lib__blocks__json(raw_blocks_json) {
  return _M0FP37xmatrix8hub__mbt10norn__core23finalize__named__blocks(raw_blocks_json, "name", "Two library blocks are named ", "; rename one.");
}
function _M0FP37xmatrix8hub__mbt10norn__core34finalize__norn__fact__blocks__json(raw_blocks_json) {
  return _M0FP37xmatrix8hub__mbt10norn__core23finalize__named__blocks(raw_blocks_json, "typeName", "Two fact blocks declare ", " on this page; keep only one.");
}
function _M0FP37xmatrix8hub__mbt10norn__core33finalize__norn__run__blocks__json(raw_blocks_json) {
  return _M0FP37xmatrix8hub__mbt10norn__core23finalize__named__blocks(raw_blocks_json, "name", "Two blocks are named ", "; rename one.");
}
function _M0FP37xmatrix8hub__mbt10norn__core24norn__programs__in__json(raw_blocks_json, max_programs) {
  let blocks;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(raw_blocks_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          blocks = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "null";
  }
  if (blocks.len === 0) {
    return "null";
  }
  if (blocks.len > max_programs) {
    const _p = `A message can start at most ${_M0MPC13int3Int18to__string_2einner(max_programs, 10)} programs: it has ${_M0MPC13int3Int18to__string_2einner(blocks.len, 10)} \`norn run\` blocks.`;
    const _bind = [{ _0: "refusal", _1: new _M0DTPC14json4Json6String(_p) }];
    const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 1), undefined);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$2), false, 0, undefined);
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < blocks.len) {
      if (idx < 0 || idx >= blocks.len) {
        $panic();
      }
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(blocks.buf[idx]);
      if (_bind === undefined) {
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
        const _p = idx + 0;
        const _p$2 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(copy, "index", new _M0DTPC14json4Json6Number(_p, _p$2));
        _M0MPC15array5Array4pushGUssEE(out, new _M0DTPC14json4Json6Object(copy));
      }
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core22page__facts__key__json(fact_blocks_json) {
  let blocks;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(fact_blocks_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          blocks = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "[]";
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = blocks.len;
  const _bind$2 = blocks.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(item);
      if (_bind$3 === undefined) {
      } else {
        const _Some = _bind$3;
        const _m = _Some;
        const _p = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "typeName"), "");
        const _tmp$2 = new _M0DTPC14json4Json6String(_p);
        const _p$2 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "edition"), "");
        const _tmp$3 = new _M0DTPC14json4Json6String(_p$2);
        const _p$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "source"), "");
        const _tmp$4 = new _M0DTPC14json4Json6String(_p$3);
        const _p$4 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "problem"), "");
        const _p$5 = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$2, _tmp$3, _tmp$4, new _M0DTPC14json4Json6String(_p$4)], 4);
        _M0MPC15array5Array4pushGUssEE(out, new _M0DTPC14json4Json5Array(_p$5));
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core31collect__space__libraries__json(pages_blocks_json, has_override, override_page_id, override_blocks_json) {
  let pages;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(pages_blocks_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          pages = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    pages = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  let override_blocks;
  if (has_override) {
    _L$2: {
      _L$3: {
        const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(override_blocks_json);
        if (_bind === undefined) {
          break _L$3;
        } else {
          const _Some = _bind;
          const _x = _Some;
          if (_x.$tag === 5) {
            const _Array = _x;
            override_blocks = _Array._0;
          } else {
            break _L$3;
          }
        }
        break _L$2;
      }
      override_blocks = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    }
  } else {
    override_blocks = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  const effective = new _M0TPB5ArrayGUsRPB5ArrayGRPC14json4JsonEEE([], 0);
  let replaced = false;
  const _bind = pages.len;
  const _bind$2 = pages.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const p = _bind$2[_];
      const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(p);
      if (_bind$3 === undefined) {
      } else {
        const _Some = _bind$3;
        const _pm = _Some;
        const pid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_pm, "pageId"), "");
        if (has_override && pid === override_page_id) {
          _M0MPC15array5Array4pushGUssEE(effective, { _0: pid, _1: override_blocks });
          replaced = true;
        } else {
          _M0MPC15array5Array4pushGUssEE(effective, { _0: pid, _1: _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_pm, "blocks"), new _M0TPB5ArrayGRPC14json4JsonE([], 0)) });
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (has_override && !replaced) {
    _M0MPC15array5Array4pushGUssEE(effective, { _0: override_page_id, _1: override_blocks });
  }
  const _bind$3 = [];
  const libraries = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  const _bind$4 = [];
  const problems = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  const _bind$5 = [];
  const owners = _M0MPB3Map3MapGsRPB5ArrayGsEE(new _M0TPB9ArrayViewGUsRPB5ArrayGsEEE(_bind$5, 0, 0), undefined);
  const _bind$6 = effective.len;
  const _bind$7 = effective.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$6) {
      const pair = _bind$7[_];
      const _page_id = pair._0;
      const _blocks = pair._1;
      const _bind$8 = _blocks.len;
      const _bind$9 = _blocks.buf;
      let _tmp$3 = 0;
      while (true) {
        const _$2 = _tmp$3;
        if (_$2 < _bind$8) {
          const b = _bind$9[_$2];
          _L$2: {
            const _bind$10 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(b);
            if (_bind$10 === undefined) {
            } else {
              const _Some = _bind$10;
              const _bm = _Some;
              const name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_bm, "name"), "");
              if (name.length === 0) {
                break _L$2;
              }
              const _bind$11 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_bm, "problem");
              if (_bind$11 === undefined) {
              } else {
                const _Some$2 = _bind$11;
                const _prob = _Some$2;
                if (!_M0MPB3Map8containsGsRPC14json4JsonE(problems, name)) {
                  _M0MPB3Map3setGsRPC14json4JsonE(problems, name, new _M0DTPC14json4Json6String(_prob));
                }
                break _L$2;
              }
              if (_M0FP37xmatrix8hub__mbt10norn__core27is__reserved__library__name(name)) {
                const _p = `Library ${name} conflicts with built-in module ${name}; rename it.`;
                _M0MPB3Map3setGsRPC14json4JsonE(problems, name, new _M0DTPC14json4Json6String(_p));
                break _L$2;
              }
              const _bind$12 = _M0MPB3Map3getGsRPB5ArrayGsEE(owners, name);
              let list;
              if (_bind$12 === undefined) {
                const fresh = new _M0TPB5ArrayGsE([], 0);
                _M0MPB3Map3setGsRPB5ArrayGsEE(owners, name, fresh);
                list = fresh;
              } else {
                const _Some$2 = _bind$12;
                list = _Some$2;
              }
              _M0MPC15array5Array4pushGUssEE(list, _page_id);
              if (list.len === 1) {
                const _p = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_bm, "source"), "");
                _M0MPB3Map3setGsRPC14json4JsonE(libraries, name, new _M0DTPC14json4Json6String(_p));
              } else {
                _M0MPB3Map6removeGsRPC14json4JsonE(libraries, name);
                const page_refs = new _M0TPB5ArrayGsE([], 0);
                const _bind$13 = list.len;
                const _bind$14 = list.buf;
                let _tmp$4 = 0;
                while (true) {
                  const _$3 = _tmp$4;
                  if (_$3 < _bind$13) {
                    const pid = _bind$14[_$3];
                    _M0MPC15array5Array4pushGUssEE(page_refs, `page:${pid}`);
                    _tmp$4 = _$3 + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                const _p = `Library ${name} is defined on multiple pages (${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(page_refs, ", ")}); rename or remove one.`;
                _M0MPB3Map3setGsRPC14json4JsonE(problems, name, new _M0DTPC14json4Json6String(_p));
              }
            }
            break _L$2;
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
  const _bind$8 = [{ _0: "libraries", _1: new _M0DTPC14json4Json6Object(libraries) }, { _0: "problems", _1: new _M0DTPC14json4Json6Object(problems) }];
  const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 2), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core31collect__ast__module__refs__rec(node, out) {
  switch (node.$tag) {
    case 5: {
      const _Array = node;
      const _arr = _Array._0;
      const _bind = _arr.len;
      const _bind$2 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const item = _bind$2[_];
          _M0FP37xmatrix8hub__mbt10norn__core31collect__ast__module__refs__rec(item, out);
          _tmp = _ + 1 | 0;
          continue;
        } else {
          return;
        }
      }
    }
    case 6: {
      const _Object = node;
      const _m = _Object._0;
      const kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "kind"), "");
      if (kind === "Open" || (kind === "Needs" || kind === "QualifiedIdentifier")) {
        const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "module");
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _mod_name = _Some;
          _M0MPB3Map3setGsbE(out, _mod_name, true);
        }
      }
      if (kind === "TypeName" || (kind === "Constructor" || kind === "ConstructorPattern")) {
        const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "name");
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _name = _Some;
          const dot = _M0FP37xmatrix8hub__mbt10norn__core15index__of__char(_name, 46, 0);
          if (dot >= 0) {
            _M0MPB3Map3setGsbE(out, _M0FP37xmatrix8hub__mbt10norn__core8sub__str(_name, 0, dot), true);
          }
        }
      }
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
      while (true) {
        const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$3 === undefined) {
          return;
        } else {
          const _Some = _bind$3;
          const _x = _Some;
          const _k = _x._0;
          const _v = _x._1;
          if (_k === "span") {
            continue;
          }
          _M0FP37xmatrix8hub__mbt10norn__core31collect__ast__module__refs__rec(_v, out);
          continue;
        }
      }
    }
    default: {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core32collect__ast__module__refs__json(ast_json) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(ast_json);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _root = _Some;
    _M0FP37xmatrix8hub__mbt10norn__core31collect__ast__module__refs__rec(_root, out);
  }
  const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _it = _M0MPB3Map5iter2GsbE(out);
  while (true) {
    const _bind$3 = _M0MPB5Iter24nextGsbE(_it);
    if (_bind$3 === undefined) {
      break;
    } else {
      const _Some = _bind$3;
      const _x = _Some;
      const _k = _x._0;
      _M0MPC15array5Array4pushGUssEE(arr, new _M0DTPC14json4Json6String(_k));
      continue;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(arr), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core33resolve__program__libraries__jsonN5visitS5957(_env, name) {
  const order = _env._5;
  const problems = _env._4;
  const visited = _env._3;
  const catalog = _env._2;
  const catalog_refs = _env._1;
  const visiting = _env._0;
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(problems, name);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _p = _Some;
    if (_p.length > 0) {
      return _p;
    }
  }
  if (!_M0MPB3Map8containsGsRPC14json4JsonE(catalog, name)) {
    return undefined;
  }
  if (_M0MPB3Map8containsGsbE(visited, name)) {
    return undefined;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < visiting.len) {
      if (i < 0 || i >= visiting.len) {
        $panic();
      }
      if (visiting.buf[i] === name) {
        const cycle = new _M0TPB5ArrayGsE([], 0);
        let _tmp$2 = i;
        while (true) {
          const j = _tmp$2;
          if (j < visiting.len) {
            if (j < 0 || j >= visiting.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGUssEE(cycle, visiting.buf[j]);
            _tmp$2 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGUssEE(cycle, name);
        return `Circular library dependency: ${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(cycle, " -> ")}`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGUssEE(visiting, name);
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__str__arr(catalog_refs, name);
  const _bind$3 = _bind$2.len;
  const _bind$4 = _bind$2.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const dep = _bind$4[_];
      _L: {
        if (dep === name) {
          break _L;
        }
        const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core33resolve__program__libraries__jsonN5visitS5957(_env, dep);
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _err = _Some;
          return _err;
        }
        break _L;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array3popGUsRPC14json4JsonEE(visiting);
  _M0MPB3Map3setGsbE(visited, name, true);
  _M0MPC15array5Array4pushGUssEE(order, name);
  return undefined;
}
function _M0FP37xmatrix8hub__mbt10norn__core33resolve__program__libraries__json(roots_json, catalog_json, catalog_refs_json, problems_json) {
  const roots = new _M0TPB5ArrayGsE([], 0);
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(roots_json);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _a = _Array._0;
      const _bind$2 = _a.len;
      const _bind$3 = _a.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$2) {
          const item = _bind$3[_];
          if (item.$tag === 4) {
            const _String = item;
            const _s = _String._0;
            _M0MPC15array5Array4pushGUssEE(roots, _s);
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  let catalog;
  _L: {
    _L$2: {
      const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(catalog_json);
      if (_bind$2 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          catalog = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    const _bind$2 = [];
    catalog = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  }
  let catalog_refs;
  _L$2: {
    _L$3: {
      const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(catalog_refs_json);
      if (_bind$2 === undefined) {
        break _L$3;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          catalog_refs = _Object._0;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    const _bind$2 = [];
    catalog_refs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  }
  let problems;
  _L$3: {
    _L$4: {
      const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(problems_json);
      if (_bind$2 === undefined) {
        break _L$4;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          problems = _Object._0;
        } else {
          break _L$4;
        }
      }
      break _L$3;
    }
    const _bind$2 = [];
    problems = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  }
  const _bind$2 = [];
  const visited = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const visiting = new _M0TPB5ArrayGsE([], 0);
  const order = new _M0TPB5ArrayGsE([], 0);
  const _env = { _0: visiting, _1: catalog_refs, _2: catalog, _3: visited, _4: problems, _5: order };
  const _bind$3 = roots.len;
  const _bind$4 = roots.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const r = _bind$4[_];
      const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core33resolve__program__libraries__jsonN5visitS5957(_env, r);
      if (_bind$5 === undefined) {
      } else {
        const _Some = _bind$5;
        const _err = _Some;
        const _bind$6 = [{ _0: "refusal", _1: new _M0DTPC14json4Json6String(_err) }];
        const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 1), undefined);
        return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$5 = [];
  const libs = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  const order_json = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$6 = order.len;
  const _bind$7 = order.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$6) {
      const name = _bind$7[_];
      const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(catalog, name);
      if (_bind$8 === undefined) {
      } else {
        const _Some = _bind$8;
        const _src = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(libs, name, _src);
      }
      _M0MPC15array5Array4pushGUssEE(order_json, new _M0DTPC14json4Json6String(name));
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$8 = [{ _0: "libraries", _1: new _M0DTPC14json4Json6Object(libs) }, { _0: "order", _1: new _M0DTPC14json4Json5Array(order_json) }];
  const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 2), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core16is__handle__char(c) {
  return !_M0FP37xmatrix8hub__mbt10norn__core13is__js__space(c) && (c !== 64 && (c !== 58 && (c !== 40 && c !== 41)));
}
function _M0FP37xmatrix8hub__mbt10norn__core25is__positive__seq__digits(s, start, end) {
  const len = end - start | 0;
  if (len < 1 || len > 9) {
    return false;
  }
  const c0 = start >>> 0 < s.length ? s.charCodeAt(start) : $oob();
  if (c0 < 49 || c0 > 57) {
    return false;
  }
  let _tmp = start + 1 | 0;
  while (true) {
    const i = _tmp;
    if (i < end) {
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
function _M0FP37xmatrix8hub__mbt10norn__core20is__instance__holder(holder) {
  const len = holder.length;
  if (len < 4 || (0 >>> 0 < holder.length ? holder.charCodeAt(0) : $oob()) !== 64) {
    return false;
  }
  const colon = _M0FP37xmatrix8hub__mbt10norn__core15index__of__char(holder, 58, 1);
  if (colon <= 1 || (colon - 1 | 0) > 80) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < colon) {
      if (!_M0FP37xmatrix8hub__mbt10norn__core16is__handle__char(i >>> 0 < holder.length ? holder.charCodeAt(i) : $oob())) {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt10norn__core25is__positive__seq__digits(holder, colon + 1 | 0, len);
}
function _M0FP37xmatrix8hub__mbt10norn__core17is__agent__holder(holder, harness_mention_count) {
  return holder === "@auto" || (holder === "@auto?" || _M0FP37xmatrix8hub__mbt10norn__core15index__of__char(holder, 58, 0) < 0 && harness_mention_count === 1);
}
function _M0FP37xmatrix8hub__mbt10norn__core18is__person__holder(holder, harness_mention_count) {
  return _M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(holder, 0, "@") && (_M0FP37xmatrix8hub__mbt10norn__core15index__of__char(holder, 58, 0) < 0 && !_M0FP37xmatrix8hub__mbt10norn__core17is__agent__holder(holder, harness_mention_count));
}
function _M0FP37xmatrix8hub__mbt10norn__core22is__valid__who__handle(who, allow_instance) {
  const len = who.length;
  if (len < 2 || (0 >>> 0 < who.length ? who.charCodeAt(0) : $oob()) !== 64) {
    return false;
  }
  const colon = _M0FP37xmatrix8hub__mbt10norn__core15index__of__char(who, 58, 1);
  if (colon < 0) {
    const name_len = len - 1 | 0;
    if (name_len < 1 || name_len > 80) {
      return false;
    }
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < len) {
        if (!_M0FP37xmatrix8hub__mbt10norn__core16is__handle__char(i >>> 0 < who.length ? who.charCodeAt(i) : $oob())) {
          return false;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return true;
  } else {
    return allow_instance ? _M0FP37xmatrix8hub__mbt10norn__core20is__instance__holder(who) : false;
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core26norn__request__words__json(request_json, app_display_name) {
  let req;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(request_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          req = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "{\"holder\":\"\",\"text\":\"\"}";
  }
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core30norn__request__words__internal(req, app_display_name);
  const _holder = _bind._0;
  const _text = _bind._1;
  const _bind$2 = [{ _0: "holder", _1: new _M0DTPC14json4Json6String(_holder) }, { _0: "text", _1: new _M0DTPC14json4Json6String(_text) }];
  const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 2), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core26norn__action__answer__json(summary, has_url, url, has_data, data_json) {
  const _bind = [];
  const fields = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(fields, "summary", _M0FP37xmatrix8hub__mbt10norn__core15norn__text__val(summary));
  _M0MPB3Map3setGsRPC14json4JsonE(fields, "url", has_url && url.length > 0 ? _M0FP37xmatrix8hub__mbt10norn__core18norn__variant__val("Some", new _M0TPB5ArrayGRPC14json4JsonE([_M0FP37xmatrix8hub__mbt10norn__core15norn__text__val(url)], 1)) : _M0FP37xmatrix8hub__mbt10norn__core18norn__variant__val("None", new _M0TPB5ArrayGRPC14json4JsonE([], 0)));
  if (has_data) {
    const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(data_json);
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _dm = _Object._0;
        const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_dm);
        while (true) {
          const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
          if (_bind$3 === undefined) {
            break;
          } else {
            const _Some$2 = _bind$3;
            const _x$2 = _Some$2;
            const _k = _x$2._0;
            const _v = _x$2._1;
            if (_k === "summary" || _k === "url") {
              continue;
            }
            _M0MPB3Map3setGsRPC14json4JsonE(fields, _k, _M0FP37xmatrix8hub__mbt10norn__core28plain__json__to__norn__value(_v));
            continue;
          }
        }
      }
    }
  }
  const _p = "Answered";
  const _tmp = { _0: "tag", _1: new _M0DTPC14json4Json6String(_p) };
  const _p$2 = "record";
  const _bind$2 = [{ _0: "type", _1: new _M0DTPC14json4Json6String(_p$2) }, { _0: "fields", _1: new _M0DTPC14json4Json6Object(fields) }];
  const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 2), undefined);
  const _bind$3 = [_tmp, { _0: "value", _1: new _M0DTPC14json4Json6Object(_p$3) }];
  const _p$4 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 2), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$4), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core23norn__app__refusal__str(request_json, specs_json) {
  let req;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(request_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          req = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "";
  }
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(req, "action");
  let action;
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    action = _Some;
  }
  const app = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(action, "app"), "");
  const name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(action, "name"), "");
  const verb = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "verb"), "");
  let found_effect = undefined;
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(specs_json);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _specs = _Array._0;
      const _bind$3 = _specs.len;
      const _bind$4 = _specs.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$3) {
          const sp = _bind$4[_];
          const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(sp);
          if (_bind$5 === undefined) {
          } else {
            const _Some$2 = _bind$5;
            const _sm = _Some$2;
            if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_sm, "name"), name)) {
              found_effect = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_sm, "effect");
              break;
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
  const _bind$3 = found_effect;
  if (_bind$3 === undefined) {
    return `This host has no action ${name} of the app ${app}`;
  } else {
    const _Some = _bind$3;
    const _eff = _Some;
    let _tmp;
    if (verb === "read") {
      const _p = "read";
      _tmp = !(_eff === _p);
    } else {
      _tmp = false;
    }
    if (_tmp) {
      return `${app} ${name} is not a read-only action`;
    }
  }
  let _tmp;
  const _p = "prepare";
  if (!(verb === _p)) {
    const _p$2 = "read";
    _tmp = !(verb === _p$2);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return "";
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core31norn__action__statement__result(app, name, _M0MPB3Map3getGsRPC14json4JsonE(action, "input"));
  if (_bind$4.$tag === 1) {
    return "";
  } else {
    const _Err = _bind$4;
    return _Err._0;
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core16form__type__text(form) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(form);
  let fm;
  if (_bind === undefined) {
    return "_";
  } else {
    const _Some = _bind;
    fm = _Some;
  }
  const kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(fm, "kind"), "");
  if (kind === "base" || kind === "named") {
    return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(fm, "name"), "_");
  }
  if (kind === "list") {
    return `list<${_M0FP37xmatrix8hub__mbt10norn__core16form__type__text(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(fm, "element"), _M0DTPC14json4Json4Null__))}>`;
  }
  if (kind === "tuple") {
    const parts = new _M0TPB5ArrayGsE([], 0);
    const _bind$2 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(fm, "elements"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    const _bind$3 = _bind$2.len;
    const _bind$4 = _bind$2.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const el = _bind$4[_];
        _M0MPC15array5Array4pushGUssEE(parts, _M0FP37xmatrix8hub__mbt10norn__core16form__type__text(el));
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return `(${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(parts, ", ")})`;
  }
  return "_";
}
function _M0FP37xmatrix8hub__mbt10norn__core18form__report__text(report) {
  const text = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(report, "text"), "");
  const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(report, "definitions");
  const _bind = [];
  const defs = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const lines = new _M0TPB5ArrayGsE([text], 1);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(defs);
  while (true) {
    const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$2 === undefined) {
      break;
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      const _name = _x._0;
      const _dval = _x._1;
      const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(_dval);
      if (_bind$3 === undefined) {
      } else {
        const _Some$2 = _bind$3;
        const _dm = _Some$2;
        const dkind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_dm, "kind"), "");
        if (dkind === "host") {
          continue;
        }
        let rhs;
        if (dkind === "record") {
          const fparts = new _M0TPB5ArrayGsE([], 0);
          const _bind$4 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_dm, "fields"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
          const _bind$5 = _bind$4.len;
          const _bind$6 = _bind$4.buf;
          let _tmp$2 = 0;
          while (true) {
            const _ = _tmp$2;
            if (_ < _bind$5) {
              const f = _bind$6[_];
              const _bind$7 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(f);
              if (_bind$7 === undefined) {
              } else {
                const _Some$3 = _bind$7;
                const _fobj = _Some$3;
                _M0MPC15array5Array4pushGUssEE(fparts, `${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_fobj, "name"), "")}: ${_M0FP37xmatrix8hub__mbt10norn__core16form__type__text(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_fobj, "form"), _M0DTPC14json4Json4Null__))}`);
              }
              _tmp$2 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          rhs = `{${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(fparts, ", ")}}`;
        } else {
          const cparts = new _M0TPB5ArrayGsE([], 0);
          const _bind$4 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_dm, "constructors"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
          const _bind$5 = _bind$4.len;
          const _bind$6 = _bind$4.buf;
          let _tmp$2 = 0;
          while (true) {
            const _ = _tmp$2;
            if (_ < _bind$5) {
              const c = _bind$6[_];
              const _bind$7 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(c);
              if (_bind$7 === undefined) {
              } else {
                const _Some$3 = _bind$7;
                const _cm = _Some$3;
                const cname = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_cm, "name"), "");
                const args = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_cm, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
                if (args.len === 0) {
                  _M0MPC15array5Array4pushGUssEE(cparts, cname);
                } else {
                  const aparts = new _M0TPB5ArrayGsE([], 0);
                  const _bind$8 = args.len;
                  const _bind$9 = args.buf;
                  let _tmp$3 = 0;
                  while (true) {
                    const _$2 = _tmp$3;
                    if (_$2 < _bind$8) {
                      const a = _bind$9[_$2];
                      _M0MPC15array5Array4pushGUssEE(aparts, _M0FP37xmatrix8hub__mbt10norn__core16form__type__text(a));
                      _tmp$3 = _$2 + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  _M0MPC15array5Array4pushGUssEE(cparts, `${cname}(${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(aparts, ", ")})`);
                }
              }
              _tmp$2 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          rhs = _M0FP37xmatrix8hub__mbt10norn__core13join__strings(cparts, " | ");
        }
        const line = `${_name} = ${rhs}`;
        const _p = `${text} = ${text}`;
        if (!(line === _p)) {
          _M0MPC15array5Array4pushGUssEE(lines, line);
        }
      }
      continue;
    }
  }
  return _M0FP37xmatrix8hub__mbt10norn__core13join__strings(lines, "\n");
}
function _M0FP37xmatrix8hub__mbt10norn__core16is__host__report(report_opt) {
  if (report_opt === undefined) {
    return true;
  } else {
    const _Some = report_opt;
    const _report = _Some;
    const _bind = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_report, "form");
    if (_bind === undefined) {
      return false;
    } else {
      const _Some$2 = _bind;
      const _fm = _Some$2;
      if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_fm, "kind"), _M0FP37xmatrix8hub__mbt10norn__core16is__host__reportN6constrS6196)) {
        const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_fm, "name");
        if (_bind$2 === undefined) {
          return false;
        } else {
          const _Some$3 = _bind$2;
          const _n = _Some$3;
          const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_report, "definitions");
          if (_bind$3 === undefined) {
            return false;
          } else {
            const _Some$4 = _bind$3;
            const _defs = _Some$4;
            const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(_defs, _n);
            if (_bind$4 === undefined) {
              return false;
            } else {
              const _Some$5 = _bind$4;
              const _x = _Some$5;
              if (_x.$tag === 6) {
                const _Object = _x;
                const _dm = _Object._0;
                return _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_dm, "kind"), _M0FP37xmatrix8hub__mbt10norn__core16is__host__reportN6constrS6197);
              } else {
                return false;
              }
            }
          }
        }
      } else {
        return false;
      }
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core21request__answer__text(req) {
  const verb = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "verb"), "");
  if (verb === "ask") {
    return "any text";
  }
  if (verb === "confirm") {
    return "Yes or No";
  }
  if (verb === "choose") {
    const opts = new _M0TPB5ArrayGsE([], 0);
    const _bind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(req, "options"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    const _bind$2 = _bind.len;
    const _bind$3 = _bind.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const o = _bind$3[_];
        _M0MPC15array5Array4pushGUssEE(opts, _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(o));
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return `one of: ${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(opts, ", ")}`;
  }
  if (verb === "judge") {
    return "true or false";
  }
  const report_opt = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(req, "form");
  if (report_opt === undefined) {
    return "any text: your report";
  } else {
    const _Some = report_opt;
    const _report = _Some;
    const _bind = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_report, "form");
    let form_kind;
    if (_bind === undefined) {
      form_kind = "";
    } else {
      const _Some$2 = _bind;
      const _fm = _Some$2;
      form_kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_fm, "kind"), "");
    }
    return _M0FP37xmatrix8hub__mbt10norn__core16is__host__report(report_opt) || (form_kind === "any" || _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_report, "text"), _M0FP37xmatrix8hub__mbt10norn__core21request__answer__textN6constrS6215)) ? "any text: your report" : `a Norn value of this type:\n${_M0FP37xmatrix8hub__mbt10norn__core18form__report__text(_report)}`;
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core27is__known__condition__label(label) {
  if (label === "repo" || (label === "pwd" || (label === "machine" || (label === "harness" || (label === "model" || (label === "effort" || (label === "goal" || label === "fast"))))))) {
    return true;
  }
  if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(label, 0, "param.")) {
    const rest_len = label.length - 6 | 0;
    if (rest_len < 1 || rest_len > 64) {
      return false;
    }
    if (!_M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alpha(6 >>> 0 < label.length ? label.charCodeAt(6) : $oob())) {
      return false;
    }
    let _tmp = 7;
    while (true) {
      const i = _tmp;
      if (i < label.length) {
        const c = i >>> 0 < label.length ? label.charCodeAt(i) : $oob();
        if (!_M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alnum(c) && (c !== 95 && (c !== 46 && c !== 45))) {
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
  return false;
}
function _M0FP37xmatrix8hub__mbt10norn__core23quote__condition__value(val) {
  const len = val.length;
  let needs_quote = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < val.length ? val.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix8hub__mbt10norn__core13is__js__space(c) || c === 34) {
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
    return val;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0IPB13StringBuilderPB6Logger11write__char(sb, 34);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < val.length ? val.charCodeAt(i) : $oob();
      if (c === 34) {
        const _p = "\"\"";
        sb.val = `${sb.val}${_p}`;
      } else {
        const _p = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(val, i, i + 1 | 0);
        sb.val = `${sb.val}${_p}`;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0IPB13StringBuilderPB6Logger11write__char(sb, 34);
  return sb.val;
}
function _M0FP37xmatrix8hub__mbt10norn__core28summon__conditions__internal(conditions) {
  const words = new _M0TPB5ArrayGsE([], 0);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(conditions);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _label = _x._0;
      const _v = _x._1;
      if (!_M0FP37xmatrix8hub__mbt10norn__core27is__known__condition__label(_label)) {
        return { _0: words, _1: `This host does not know the condition ${_label}; it knows repo, pwd, machine, harness, model, effort, goal, fast, param.<id>` };
      }
      const val = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core6j__str(_v), "");
      if (val.length === 0 || _M0FP37xmatrix8hub__mbt10norn__core15index__of__char(val, 10, 0) >= 0) {
        return { _0: words, _1: `The condition ${_label} cannot be written in a summon` };
      }
      _M0MPC15array5Array4pushGUssEE(words, `${_label}:${_M0FP37xmatrix8hub__mbt10norn__core23quote__condition__value(val)}`);
      continue;
    }
  }
  return { _0: words, _1: undefined };
}
function _M0FP37xmatrix8hub__mbt10norn__core24summon__conditions__json(conditions_json) {
  let conds;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(conditions_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          conds = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    const _bind = [];
    conds = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  }
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core28summon__conditions__internal(conds);
  const _words = _bind._0;
  const _refusal = _bind._1;
  const w_arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = _words.len;
  const _bind$3 = _words.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const w = _bind$3[_];
      _M0MPC15array5Array4pushGUssEE(w_arr, new _M0DTPC14json4Json6String(w));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "words", new _M0DTPC14json4Json5Array(w_arr));
  if (_refusal === undefined) {
  } else {
    const _Some = _refusal;
    const _r = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "refusal", new _M0DTPC14json4Json6String(_r));
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core18strip__leading__at(s) {
  return _M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(s, 0, "@") ? _M0FP37xmatrix8hub__mbt10norn__core8sub__str(s, 1, s.length) : s;
}
function _M0FP37xmatrix8hub__mbt10norn__core24build__delegation__lines(holder, delegated_by, delegation, reader) {
  let del;
  if (delegation === undefined) {
    return new _M0TPB5ArrayGsE([], 0);
  } else {
    const _Some = delegation;
    del = _Some;
  }
  const kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(del, "kind"), "");
  const to = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(del, "to"), "");
  const from = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(del, "from"), "");
  const reason = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(del, "reason"), "");
  const lines = new _M0TPB5ArrayGsE([], 0);
  if (delegated_by === undefined) {
    if (kind === "returned" && to === holder) {
      _M0MPC15array5Array4pushGUssEE(lines, "");
      _M0MPC15array5Array4pushGUssEE(lines, `${_M0FP37xmatrix8hub__mbt10norn__core18strip__leading__at(from)}, to whom you delegated this request, gave it back: it is yours to answer again.`);
      if (reason.length > 0) {
        _M0MPC15array5Array4pushGUssEE(lines, "Their words:");
        _M0MPC15array5Array4pushGUssEE(lines, _M0FP37xmatrix8hub__mbt10norn__core11fence__text(reason));
      }
      return lines;
    }
  } else {
    const _Some = delegated_by;
    const _db = _Some;
    if (_db.length > 0 && (kind === "delegated" && to === holder)) {
      _M0MPC15array5Array4pushGUssEE(lines, "");
      _M0MPC15array5Array4pushGUssEE(lines, `${_M0FP37xmatrix8hub__mbt10norn__core18strip__leading__at(_db)} delegated this request to you: you answer it for them.`);
      if (reason.length > 0) {
        _M0MPC15array5Array4pushGUssEE(lines, "Their words:");
        _M0MPC15array5Array4pushGUssEE(lines, _M0FP37xmatrix8hub__mbt10norn__core11fence__text(reason));
      }
      if (reader === "agent") {
        _M0MPC15array5Array4pushGUssEE(lines, `Declining or reporting a failure gives it back to ${_M0FP37xmatrix8hub__mbt10norn__core18strip__leading__at(_db)} without ending the request.`);
      } else {
        _M0MPC15array5Array4pushGUssEE(lines, `Declining gives it back to ${_M0FP37xmatrix8hub__mbt10norn__core18strip__leading__at(_db)}.`);
      }
      return lines;
    }
  }
  return lines;
}
function _M0FP37xmatrix8hub__mbt10norn__core20norn__delivery__json(request_json, request_ref, request_ref_token, opts_json) {
  let req;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(request_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          req = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "{\"body\":\"\",\"answerFrom\":0}";
  }
  let opts;
  _L$2: {
    _L$3: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(opts_json);
      if (_bind === undefined) {
        break _L$3;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          opts = _Object._0;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    const _bind = [];
    opts = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  }
  const ans_lines = _M0FP37xmatrix8hub__mbt10norn__core16split__lines__lf(_M0FP37xmatrix8hub__mbt10norn__core21request__answer__text(req));
  let answer;
  if (ans_lines.len > 0) {
    if (0 >= ans_lines.len) {
      $panic();
    }
    answer = ans_lines.buf[0];
  } else {
    answer = "";
  }
  const types = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < ans_lines.len) {
      if (i < 0 || i >= ans_lines.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGUssEE(types, ans_lines.buf[i]);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const holder = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "holder"), "");
  const _tmp$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(req, "conditions");
  const _bind = [];
  const conds = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core28summon__conditions__internal(conds);
  const _cond_words = _bind$2._0;
  const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(opts, "there");
  let summon_head;
  if (_bind$3 === undefined) {
    const parts = new _M0TPB5ArrayGsE([holder], 1);
    const _bind$4 = _cond_words.len;
    const _bind$5 = _cond_words.buf;
    let _tmp$3 = 0;
    while (true) {
      const _ = _tmp$3;
      if (_ < _bind$4) {
        const w = _bind$5[_];
        _M0MPC15array5Array4pushGUssEE(parts, w);
        _tmp$3 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    summon_head = _M0FP37xmatrix8hub__mbt10norn__core13join__strings(parts, " ");
  } else {
    const _Some = _bind$3;
    summon_head = _Some;
  }
  const asked = `${summon_head}\n\n**Request** \`${request_ref_token}\``;
  const lines = new _M0TPB5ArrayGsE(["", "", _M0FP37xmatrix8hub__mbt10norn__core11fence__text(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "text"), ""))], 3);
  const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "about");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _about = _Some;
    _M0MPC15array5Array4pushGUssEE(lines, "");
    _M0MPC15array5Array4pushGUssEE(lines, "About:");
    _M0MPC15array5Array4pushGUssEE(lines, _M0FP37xmatrix8hub__mbt10norn__core11fence__text(_about));
  }
  const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "context");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _ctx = _Some;
    _M0MPC15array5Array4pushGUssEE(lines, "");
    _M0MPC15array5Array4pushGUssEE(lines, "Given:");
    _M0MPC15array5Array4pushGUssEE(lines, _M0FP37xmatrix8hub__mbt10norn__core11fence__text(_ctx));
  }
  if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(opts, "handedOn"), _M0FP37xmatrix8hub__mbt10norn__core20norn__delivery__jsonN6constrS6292)) {
    _M0MPC15array5Array4pushGUssEE(lines, "");
    _M0MPC15array5Array4pushGUssEE(lines, "An earlier attempt at this request broke off before it answered. First read this conversation (`xmatrix channel history`) and the pages the request names for what that attempt already did, and go on from there: do not redo completed external side effects or edits, and note that results of prior `--private` connector calls appear as `[hidden — private call]` to a new Instance — re-run those read-only queries yourself as needed.");
  }
  const delegated_by = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "delegatedBy");
  const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core24build__delegation__lines(holder, delegated_by, _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(opts, "delegation"), "agent");
  const _bind$7 = _bind$6.len;
  const _bind$8 = _bind$6.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$7) {
      const dl = _bind$8[_];
      _M0MPC15array5Array4pushGUssEE(lines, dl);
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGUssEE(lines, "");
  _M0MPC15array5Array4pushGUssEE(lines, "The request is from a program. xMatrix records your answer on this request card under your name and gives it to the program.");
  const with_person = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(opts, "withPerson"), _M0FP37xmatrix8hub__mbt10norn__core20norn__delivery__jsonN6constrS6293);
  _M0MPC15array5Array4pushGUssEE(lines, with_person ? "A person takes part in this program and reads this conversation: say here what you are doing, as you would on a task they gave you." : "Say nothing else in the conversation.");
  const kept = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(opts, "kept"), _M0FP37xmatrix8hub__mbt10norn__core20norn__delivery__jsonN6constrS6294);
  if (kept) {
    _M0MPC15array5Array4pushGUssEE(lines, "When writing Memory pages: rewrite the current-status section in place. Do not append dated inspection chronologies, successive PR/Build lists, or intermediate release states (in review, TestFlight, pending).");
  }
  _M0MPC15array5Array4pushGUssEE(lines, "If a person must decide or act, send them a card first. Use `⟦doc ask @name⟧Question⟦/doc⟧`, `⟦doc confirm @name⟧Question⟦/doc⟧` or `⟦doc choose @name option:\"A\" option:\"B\"⟧Question⟦/doc⟧`. Their answer comes back here.");
  _M0MPC15array5Array4pushGUssEE(lines, "Write each control directly in your response, outside code. Replace the placeholders and keep the request reference unchanged.");
  const at_work = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(opts, "atWork"), _M0FP37xmatrix8hub__mbt10norn__core20norn__delivery__jsonN6constrS6295);
  _M0MPC15array5Array4pushGUssEE(lines, at_work ? "Answer it with exactly one of these. It does not end your Run: you were at work here before it came, and you go on:" : kept ? "End this turn with exactly one of these. You stay in this conversation afterwards: the program may ask you again here, and a person who writes here reaches you:" : "End this turn with exactly one of these. It ends your Run, so do it last:");
  _M0MPC15array5Array4pushGUssEE(lines, "");
  _M0MPC15array5Array4pushGUssEE(lines, `- \`⟦doc request reply:${request_ref}⟧<answer>⟦/doc⟧\` when it is done. The answer must be ${answer}`);
  if (types.len > 0) {
    _M0MPC15array5Array4pushGUssEE(lines, "");
    _M0MPC15array5Array4pushGUssEE(lines, _M0FP37xmatrix8hub__mbt10norn__core11fence__text(_M0FP37xmatrix8hub__mbt10norn__core13join__strings(types, "\n")));
    _M0MPC15array5Array4pushGUssEE(lines, "");
  }
  _M0MPC15array5Array4pushGUssEE(lines, `- \`⟦doc request refuse:${request_ref}⟧<why>⟦/doc⟧\` when you will not do it.`);
  _M0MPC15array5Array4pushGUssEE(lines, `- \`⟦doc request broke:${request_ref}⟧<why>⟦/doc⟧\` when you tried and could not.`);
  let has_delegated_by;
  if (delegated_by === undefined) {
    has_delegated_by = false;
  } else {
    const _Some = delegated_by;
    const _s = _Some;
    has_delegated_by = _s.length > 0;
  }
  if (!has_delegated_by) {
    _M0MPC15array5Array4pushGUssEE(lines, `- \`⟦doc request delegate:${request_ref} @name⟧<why>⟦/doc⟧\` when another person or Agent here should answer the whole request.`);
  }
  const _bind$9 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__num(req, "by");
  let by_suffix;
  if (_bind$9.$tag === 1) {
    const _Some = _bind$9;
    const _b = _Some._0;
    by_suffix = ` The request closes at ${_M0FP37xmatrix8hub__mbt10norn__core15format__iso__ms(_b)}.`;
  } else {
    by_suffix = "";
  }
  _M0MPC15array5Array4pushGUssEE(lines, "");
  _M0MPC15array5Array4pushGUssEE(lines, `A turn that ends without one of these is recorded as failed.${by_suffix}`);
  const body = `${asked}${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(lines, "\n")}`;
  const _tmp$4 = { _0: "body", _1: new _M0DTPC14json4Json6String(body) };
  const _p = asked.length + 0;
  const _p$2 = undefined;
  const _bind$10 = [_tmp$4, { _0: "answerFrom", _1: new _M0DTPC14json4Json6Number(_p, _p$2) }];
  const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 2), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$3), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core25norn__request__card__json(request_json, request_ref, holder_json, asking_json) {
  let req;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(request_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          req = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "{}";
  }
  const holder_val = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(holder_json), _M0DTPC14json4Json4Null__);
  let holder_kind;
  let holder_user_id;
  let holder_instance_id;
  _L$2: {
    switch (holder_val.$tag) {
      case 4: {
        const _String = holder_val;
        const _uid = _String._0;
        holder_kind = "person";
        holder_user_id = _uid;
        holder_instance_id = undefined;
        break _L$2;
      }
      case 6: {
        const _Object = holder_val;
        const _hm = _Object._0;
        const k = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_hm, "kind"), "person");
        if (k === "person") {
          holder_kind = "person";
          holder_user_id = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_hm, "userId");
          holder_instance_id = undefined;
          break _L$2;
        } else {
          holder_kind = "agent";
          holder_user_id = undefined;
          holder_instance_id = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_hm, "instanceId");
          break _L$2;
        }
      }
      default: {
        holder_kind = "person";
        holder_user_id = undefined;
        holder_instance_id = undefined;
        break _L$2;
      }
    }
  }
  let asking;
  _L$3: {
    _L$4: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(asking_json);
      if (_bind === undefined) {
        break _L$4;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          asking = _Object._0;
        } else {
          break _L$4;
        }
      }
      break _L$3;
    }
    const _bind = [];
    asking = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  }
  const pres = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(asking, "presentation");
  const base_options = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(req, "options"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const o = _bind$3[_];
      const _p = _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(o);
      _M0MPC15array5Array4pushGUssEE(base_options, new _M0DTPC14json4Json6String(_p));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let rich_options;
  if (pres === undefined) {
    rich_options = undefined;
  } else {
    const _Some = pres;
    const _pm = _Some;
    rich_options = _M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_pm, "richOptions");
  }
  let options;
  if (base_options.len > 0) {
    options = base_options;
  } else {
    if (rich_options === undefined) {
      options = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    } else {
      const _Some = rich_options;
      const _ro = _Some;
      const vals = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _bind$4 = _ro.len;
      const _bind$5 = _ro.buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$4) {
          const item = _bind$5[_];
          const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(item);
          if (_bind$6 === undefined) {
          } else {
            const _Some$2 = _bind$6;
            const _im = _Some$2;
            const _p = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_im, "value"), "");
            _M0MPC15array5Array4pushGUssEE(vals, new _M0DTPC14json4Json6String(_p));
          }
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      options = vals;
    }
  }
  const _bind$4 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "ref", new _M0DTPC14json4Json6String(request_ref));
  const _p = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "verb"), "");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "verb", new _M0DTPC14json4Json6String(_p));
  const _p$2 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "holder"), "");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "holder", new _M0DTPC14json4Json6String(_p$2));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "holderKind", new _M0DTPC14json4Json6String(holder_kind));
  let _tmp$2;
  if (holder_user_id === undefined) {
    _tmp$2 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = holder_user_id;
    const _uid = _Some;
    _tmp$2 = new _M0DTPC14json4Json6String(_uid);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "holderUserId", _tmp$2);
  if (holder_instance_id === undefined) {
  } else {
    const _Some = holder_instance_id;
    const _iid = _Some;
    if (holder_kind === "agent" && _iid.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "holderInstanceId", new _M0DTPC14json4Json6String(_iid));
    }
  }
  const _p$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "text"), "");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "text", new _M0DTPC14json4Json6String(_p$3));
  const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "about");
  let _tmp$3;
  if (_bind$5 === undefined) {
    _tmp$3 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$5;
    const _s = _Some;
    _tmp$3 = new _M0DTPC14json4Json6String(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "about", _tmp$3);
  const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "context");
  let _tmp$4;
  if (_bind$6 === undefined) {
    _tmp$4 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$6;
    const _s = _Some;
    _tmp$4 = new _M0DTPC14json4Json6String(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "context", _tmp$4);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "options", new _M0DTPC14json4Json5Array(options));
  const _bind$7 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__num(req, "by");
  let _tmp$5;
  if (_bind$7.$tag === 1) {
    const _Some = _bind$7;
    const _b = _Some._0;
    const _p$4 = _M0FP37xmatrix8hub__mbt10norn__core15format__iso__ms(_b);
    _tmp$5 = new _M0DTPC14json4Json6String(_p$4);
  } else {
    _tmp$5 = _M0DTPC14json4Json4Null__;
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "by", _tmp$5);
  const _bind$8 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(asking, "asker");
  let _tmp$6;
  if (_bind$8 === undefined) {
    _tmp$6 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$8;
    const _a = _Some;
    _tmp$6 = new _M0DTPC14json4Json6String(_a);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "asker", _tmp$6);
  const _bind$9 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(asking, "otherwise");
  let _tmp$7;
  if (_bind$9 === undefined) {
    _tmp$7 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$9;
    const _o = _Some;
    _tmp$7 = new _M0DTPC14json4Json6String(_o);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "otherwise", _tmp$7);
  const _bind$10 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "delegatedBy");
  let _tmp$8;
  if (_bind$10 === undefined) {
    _tmp$8 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$10;
    const _d = _Some;
    _tmp$8 = new _M0DTPC14json4Json6String(_d);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "delegatedBy", _tmp$8);
  if (pres === undefined) {
  } else {
    const _Some = pres;
    const _pm = _Some;
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_pm);
    while (true) {
      const _bind$11 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$11 === undefined) {
        break;
      } else {
        const _Some$2 = _bind$11;
        const _x = _Some$2;
        const _k = _x._0;
        const _v = _x._1;
        _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _v);
        continue;
      }
    }
  }
  if (rich_options === undefined) {
  } else {
    const _Some = rich_options;
    const _ro = _Some;
    if (_ro.len > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "richOptions", new _M0DTPC14json4Json5Array(_ro));
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core29norn__asking__otherwise__json(source, asked_with_command) {
  if (!asked_with_command) {
    return "null";
  }
  const lines = _M0FP37xmatrix8hub__mbt10norn__core18split__lines__crlf(source);
  const plen = _M0FP37xmatrix8hub__mbt10norn__core29norn__asking__otherwise__jsonN6prefixS6444.length;
  const _bind = lines.len;
  const _bind$2 = lines.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const line = _bind$2[_];
      if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(line, 0, _M0FP37xmatrix8hub__mbt10norn__core29norn__asking__otherwise__jsonN6prefixS6444) && _M0FP37xmatrix8hub__mbt10norn__core15ends__with__str(line, ")")) {
        const inner = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(line, plen, line.length - 1 | 0);
        if (inner.length > 0 && (_M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alpha(0 >>> 0 < inner.length ? inner.charCodeAt(0) : $oob()) && ((0 >>> 0 < inner.length ? inner.charCodeAt(0) : $oob()) >= 65 && (0 >>> 0 < inner.length ? inner.charCodeAt(0) : $oob()) <= 90))) {
          let all_alnum = true;
          let _tmp$2 = 1;
          while (true) {
            const i = _tmp$2;
            if (i < inner.length) {
              if (!_M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alnum(i >>> 0 < inner.length ? inner.charCodeAt(i) : $oob())) {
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
            return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6String(inner), false, 0, undefined);
          }
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = lines.len;
  const _bind$4 = lines.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const line = _bind$4[_];
      if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(line, 0, _M0FP37xmatrix8hub__mbt10norn__core29norn__asking__otherwise__jsonN6prefixS6444) && _M0FP37xmatrix8hub__mbt10norn__core15ends__with__str(line, ")")) {
        const inner = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(line, plen, line.length - 1 | 0);
        let _tmp$3;
        if (inner.length >= 2) {
          let _tmp$4;
          if ((0 >>> 0 < inner.length ? inner.charCodeAt(0) : $oob()) === 34) {
            const _p = inner.length - 1 | 0;
            _tmp$4 = (_p >>> 0 < inner.length ? inner.charCodeAt(_p) : $oob()) === 34;
          } else {
            _tmp$4 = false;
          }
          _tmp$3 = _tmp$4;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(inner);
          if (_bind$5 === undefined) {
          } else {
            const _Some = _bind$5;
            const _x = _Some;
            if (_x.$tag === 4) {
              const _String = _x;
              const _s = _String._0;
              return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6String(_s), false, 0, undefined);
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
  return "null";
}
function _M0FP37xmatrix8hub__mbt10norn__core24norn__person__body__json(request_json, asking_json, delegation_json) {
  let req;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(request_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          req = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "";
  }
  let asking;
  _L$2: {
    _L$3: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(asking_json);
      if (_bind === undefined) {
        break _L$3;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          asking = _Object._0;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    const _bind = [];
    asking = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  }
  let delegation;
  _L$3: {
    _L$4: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(delegation_json);
      if (_bind === undefined) {
        break _L$4;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          const _m = _Object._0;
          delegation = _m;
        } else {
          break _L$4;
        }
      }
      break _L$3;
    }
    delegation = undefined;
  }
  const req_text = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "text"), "");
  const text_lines = _M0FP37xmatrix8hub__mbt10norn__core16split__lines__lf(req_text);
  let first;
  if (text_lines.len > 0) {
    if (0 >= text_lines.len) {
      $panic();
    }
    first = text_lines.buf[0];
  } else {
    first = "";
  }
  const more_sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < text_lines.len) {
      if (i < 0 || i >= text_lines.len) {
        $panic();
      }
      const _p = text_lines.buf[i];
      more_sb.val = `${more_sb.val}${_p}`;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const has_more = _M0FP37xmatrix8hub__mbt10norn__core8js__trim(more_sb.val).length > 0;
  const pres = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(asking, "presentation");
  const rich_labels = new _M0TPB5ArrayGsE([], 0);
  if (pres === undefined) {
  } else {
    const _Some = pres;
    const _pm = _Some;
    const _bind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_pm, "richOptions"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    const _bind$2 = _bind.len;
    const _bind$3 = _bind.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$2) {
        const opt = _bind$3[_];
        const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(opt);
        if (_bind$4 === undefined) {
        } else {
          const _Some$2 = _bind$4;
          const _om = _Some$2;
          _M0MPC15array5Array4pushGUssEE(rich_labels, _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_om, "label"), ""));
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  let answer_summary;
  if (rich_labels.len > 0) {
    let sel_mode;
    if (pres === undefined) {
      sel_mode = "single";
    } else {
      const _Some = pres;
      const _pm = _Some;
      sel_mode = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_pm, "selectionMode"), "single");
    }
    const prefix = sel_mode === "multiple" ? "one or more of" : "one of";
    answer_summary = `${prefix}: ${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(rich_labels, ", ")}`;
  } else {
    const ans = _M0FP37xmatrix8hub__mbt10norn__core16split__lines__lf(_M0FP37xmatrix8hub__mbt10norn__core21request__answer__text(req));
    if (ans.len > 0) {
      if (0 >= ans.len) {
        $panic();
      }
      answer_summary = ans.buf[0];
    } else {
      answer_summary = "";
    }
  }
  const holder = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "holder"), "");
  const lines = new _M0TPB5ArrayGsE([`${holder} ${_M0FP37xmatrix8hub__mbt10norn__core30strip__markdown__inline__chars(first)}`], 1);
  if (has_more) {
    _M0MPC15array5Array4pushGUssEE(lines, "");
    _M0MPC15array5Array4pushGUssEE(lines, _M0FP37xmatrix8hub__mbt10norn__core11fence__text(req_text));
  }
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "about");
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _about = _Some;
    _M0MPC15array5Array4pushGUssEE(lines, "");
    _M0MPC15array5Array4pushGUssEE(lines, "About:");
    _M0MPC15array5Array4pushGUssEE(lines, _M0FP37xmatrix8hub__mbt10norn__core11fence__text(_about));
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "context");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _ctx = _Some;
    _M0MPC15array5Array4pushGUssEE(lines, "");
    _M0MPC15array5Array4pushGUssEE(lines, "Given:");
    _M0MPC15array5Array4pushGUssEE(lines, _M0FP37xmatrix8hub__mbt10norn__core11fence__text(_ctx));
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core24build__delegation__lines(holder, _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "delegatedBy"), delegation, "person");
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const dl = _bind$5[_];
      _M0MPC15array5Array4pushGUssEE(lines, dl);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const otherwise = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(asking, "otherwise");
  const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__num(req, "by");
  let by_clause;
  if (_bind$6.$tag === 0) {
    by_clause = "";
  } else {
    const _Some = _bind$6;
    const _b = _Some._0;
    let ow_clause;
    if (otherwise === undefined) {
      ow_clause = "";
    } else {
      const _Some$2 = otherwise;
      const _ow = _Some$2;
      ow_clause = `; without an answer, ${_ow}`;
    }
    by_clause = ` It closes at ${_M0FP37xmatrix8hub__mbt10norn__core15format__iso__ms(_b)}${ow_clause}.`;
  }
  const asker = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(asking, "asker"), "A program");
  _M0MPC15array5Array4pushGUssEE(lines, "");
  _M0MPC15array5Array4pushGUssEE(lines, `Answer on this card: ${answer_summary}.${by_clause} ${asker} asks.`);
  return _M0FP37xmatrix8hub__mbt10norn__core13join__strings(lines, "\n");
}
function _M0FP37xmatrix8hub__mbt10norn__core31format__norn__reply__value__str(value_json) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(value_json);
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _M0FP37xmatrix8hub__mbt10norn__core32format__norn__reply__value__json(_v);
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core35format__norn__reply__text__internal(reply, otherwise, omit_private_read) {
  const tag = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(reply, "tag"), "");
  _L: {
    switch (tag) {
      case "Answered": {
        if (omit_private_read) {
          return undefined;
        } else {
          const _bind = _M0MPB3Map3getGsRPC14json4JsonE(reply, "value");
          if (_bind === undefined) {
            return _M0FP37xmatrix8hub__mbt10norn__core35format__norn__reply__text__internalN6constrS6545;
          } else {
            const _Some = _bind;
            const _v = _Some;
            return _M0FP37xmatrix8hub__mbt10norn__core32format__norn__reply__value__json(_v);
          }
        }
      }
      case "Refused": {
        break _L;
      }
      case "Broke": {
        break _L;
      }
      case "NoReply": {
        if (otherwise === undefined) {
          return _M0FP37xmatrix8hub__mbt10norn__core35format__norn__reply__text__internalN6constrS6547;
        } else {
          const _Some = otherwise;
          const _ow = _Some;
          return _ow.length > 0 ? `It closed without an answer, so ${_ow}.` : _M0FP37xmatrix8hub__mbt10norn__core35format__norn__reply__text__internalN6constrS6546;
        }
      }
      case "Cancelled": {
        return _M0FP37xmatrix8hub__mbt10norn__core35format__norn__reply__text__internalN6constrS6548;
      }
      case "Revoked": {
        return _M0FP37xmatrix8hub__mbt10norn__core35format__norn__reply__text__internalN6constrS6549;
      }
      default: {
        return undefined;
      }
    }
  }
  return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(reply, "reason"), "");
}
function _M0FP37xmatrix8hub__mbt10norn__core31format__norn__reply__text__json(reply_json, has_otherwise, otherwise, omit_private_read) {
  let reply;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(reply_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          reply = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "null";
  }
  const ow = has_otherwise ? otherwise : undefined;
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core35format__norn__reply__text__internal(reply, ow, omit_private_read);
  if (_bind === undefined) {
    return "null";
  } else {
    const _Some = _bind;
    const _s = _Some;
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6String(_s), false, 0, undefined);
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core24norn__outcome__text__str(holder, reply_json, has_otherwise, otherwise) {
  let reply;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(reply_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          reply = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "";
  }
  const tag = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(reply, "tag"), "");
  const ow = has_otherwise ? otherwise : undefined;
  _L$2: {
    switch (tag) {
      case "Answered": {
        return `${holder} answered: ${_M0FP37xmatrix8hub__mbt10norn__core32format__norn__reply__value__json(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(reply, "value"), _M0DTPC14json4Json4Null__))}`;
      }
      case "Refused": {
        return `${holder} declined: ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(reply, "reason"), "")}`;
      }
      case "NoReply": {
        break _L$2;
      }
      case "Cancelled": {
        break _L$2;
      }
      case "Revoked": {
        break _L$2;
      }
      default: {
        return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(reply, "reason"), "");
      }
    }
  }
  return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core35format__norn__reply__text__internal(reply, ow, false), "");
}
function _M0FP37xmatrix8hub__mbt10norn__core31norn__request__resolution__json(input_json) {
  let inp;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(input_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          inp = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "{}";
  }
  const holder = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(inp, "holder"), "");
  const actor_kind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(inp, "actorKind"), "person");
  const actor_id = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(inp, "actorId");
  const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(inp, "reply");
  const _bind = [];
  const reply = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const otherwise = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(inp, "otherwise");
  const delegated_by = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(inp, "delegatedBy");
  const answer_msg_id = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(inp, "answerMessageId");
  const selected_values = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(inp, "selectedValues"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const resolved_form_answers = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(inp, "resolvedFormAnswers");
  const tag = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(reply, "tag"), "");
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  switch (tag) {
    case "Answered": {
      const answer_val = _M0FP37xmatrix8hub__mbt10norn__core32format__norn__reply__value__json(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(reply, "value"), _M0DTPC14json4Json4Null__));
      const _p = "answered";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "status", new _M0DTPC14json4Json6String(_p));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "actorKind", new _M0DTPC14json4Json6String(actor_kind));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "actorLabel", new _M0DTPC14json4Json6String(holder));
      if (actor_id === undefined) {
      } else {
        const _Some = actor_id;
        const _id = _Some;
        if (_id.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "actorId", new _M0DTPC14json4Json6String(_id));
        }
      }
      if (selected_values.len > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "selectedValues", new _M0DTPC14json4Json5Array(selected_values));
      }
      if (resolved_form_answers === undefined) {
      } else {
        const _Some = resolved_form_answers;
        const _fa = _Some;
        if (_fa.size > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "formAnswers", new _M0DTPC14json4Json6Object(_fa));
        }
      }
      _M0MPB3Map3setGsRPC14json4JsonE(out, "text", new _M0DTPC14json4Json6String(answer_val));
      if (delegated_by === undefined) {
      } else {
        const _Some = delegated_by;
        const _db = _Some;
        if (_db.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "delegatedBy", new _M0DTPC14json4Json6String(_db));
        }
      }
      if (answer_msg_id === undefined) {
      } else {
        const _Some = answer_msg_id;
        const _am = _Some;
        if (_am.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "answerMessageId", new _M0DTPC14json4Json6String(_am));
        }
      }
      break;
    }
    case "Refused": {
      const _p$2 = "refused";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "status", new _M0DTPC14json4Json6String(_p$2));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "actorKind", new _M0DTPC14json4Json6String(actor_kind));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "actorLabel", new _M0DTPC14json4Json6String(holder));
      if (actor_id === undefined) {
      } else {
        const _Some = actor_id;
        const _id = _Some;
        if (_id.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "actorId", new _M0DTPC14json4Json6String(_id));
        }
      }
      const _p$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(reply, "reason"), "");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "text", new _M0DTPC14json4Json6String(_p$3));
      if (delegated_by === undefined) {
      } else {
        const _Some = delegated_by;
        const _db = _Some;
        if (_db.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "delegatedBy", new _M0DTPC14json4Json6String(_db));
        }
      }
      if (answer_msg_id === undefined) {
      } else {
        const _Some = answer_msg_id;
        const _am = _Some;
        if (_am.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "answerMessageId", new _M0DTPC14json4Json6String(_am));
        }
      }
      break;
    }
    case "Broke": {
      const _p$4 = "broke";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "status", new _M0DTPC14json4Json6String(_p$4));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "actorKind", new _M0DTPC14json4Json6String(actor_kind));
      _M0MPB3Map3setGsRPC14json4JsonE(out, "actorLabel", new _M0DTPC14json4Json6String(holder));
      if (actor_id === undefined) {
      } else {
        const _Some = actor_id;
        const _id = _Some;
        if (_id.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "actorId", new _M0DTPC14json4Json6String(_id));
        }
      }
      const _p$5 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(reply, "reason"), "");
      _M0MPB3Map3setGsRPC14json4JsonE(out, "text", new _M0DTPC14json4Json6String(_p$5));
      if (answer_msg_id === undefined) {
      } else {
        const _Some = answer_msg_id;
        const _am = _Some;
        if (_am.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "answerMessageId", new _M0DTPC14json4Json6String(_am));
        }
      }
      break;
    }
    case "NoReply": {
      const _p$6 = "no_reply";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "status", new _M0DTPC14json4Json6String(_p$6));
      const _p$7 = "system";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "actorKind", new _M0DTPC14json4Json6String(_p$7));
      const _p$8 = "System";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "actorLabel", new _M0DTPC14json4Json6String(_p$8));
      if (otherwise === undefined) {
      } else {
        const _Some = otherwise;
        const _ow = _Some;
        if (_ow.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "otherwise", new _M0DTPC14json4Json6String(_ow));
          const _p$9 = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6String(_ow)], 1);
          _M0MPB3Map3setGsRPC14json4JsonE(out, "selectedValues", new _M0DTPC14json4Json5Array(_p$9));
        }
      }
      break;
    }
    case "Cancelled": {
      const _p$9 = "cancelled";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "status", new _M0DTPC14json4Json6String(_p$9));
      const _p$10 = "system";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "actorKind", new _M0DTPC14json4Json6String(_p$10));
      const _p$11 = "Program";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "actorLabel", new _M0DTPC14json4Json6String(_p$11));
      break;
    }
    default: {
      const _p$12 = "revoked";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "status", new _M0DTPC14json4Json6String(_p$12));
      const _p$13 = "system";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "actorKind", new _M0DTPC14json4Json6String(_p$13));
      const _p$14 = "Program";
      _M0MPB3Map3setGsRPC14json4JsonE(out, "actorLabel", new _M0DTPC14json4Json6String(_p$14));
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core24is__reserved__norn__ctor(v) {
  return v === "Yes" || (v === "No" || (v === "Answered" || (v === "Refused" || (v === "Broke" || (v === "NoReply" || (v === "Cancelled" || (v === "Revoked" || (v === "Some" || (v === "None" || (v === "Ok" || (v === "Error" || (v === "First" || v === "Second"))))))))))));
}
function _M0FP37xmatrix8hub__mbt10norn__core28is__valid__norn__constructor(v) {
  const len = v.length;
  if (len < 1 || (len > 41 || _M0FP37xmatrix8hub__mbt10norn__core24is__reserved__norn__ctor(v))) {
    return false;
  }
  const c0 = 0 >>> 0 < v.length ? v.charCodeAt(0) : $oob();
  if (c0 < 65 || c0 > 90) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (!_M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alnum(i >>> 0 < v.length ? v.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix8hub__mbt10norn__core23is__valid__question__by(raw) {
  const len = raw.length;
  if (len >= 2 && len <= 5) {
    const _p = len - 1 | 0;
    const last = _p >>> 0 < raw.length ? raw.charCodeAt(_p) : $oob();
    if ((last === 109 || (last === 104 || last === 100)) && ((0 >>> 0 < raw.length ? raw.charCodeAt(0) : $oob()) >= 49 && (0 >>> 0 < raw.length ? raw.charCodeAt(0) : $oob()) <= 57)) {
      let ok = true;
      let _tmp = 1;
      while (true) {
        const i = _tmp;
        if (i < (len - 1 | 0)) {
          const _p$2 = i >>> 0 < raw.length ? raw.charCodeAt(i) : $oob();
          if (!(_p$2 >= 48 && _p$2 <= 57)) {
            ok = false;
            break;
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (ok) {
        return true;
      }
    }
  }
  if (len === 17 && ((4 >>> 0 < raw.length ? raw.charCodeAt(4) : $oob()) === 45 && ((7 >>> 0 < raw.length ? raw.charCodeAt(7) : $oob()) === 45 && ((10 >>> 0 < raw.length ? raw.charCodeAt(10) : $oob()) === 84 && ((13 >>> 0 < raw.length ? raw.charCodeAt(13) : $oob()) === 58 && (16 >>> 0 < raw.length ? raw.charCodeAt(16) : $oob()) === 90))))) {
    const _bind = _M0FP37xmatrix8hub__mbt10norn__core20parse__fixed__digits(raw, 0, 4);
    let _tmp;
    if (_bind === undefined) {
      _tmp = false;
    } else {
      const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core20parse__fixed__digits(raw, 5, 2);
      if (_bind$2 === undefined) {
        _tmp = false;
      } else {
        const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core20parse__fixed__digits(raw, 8, 2);
        if (_bind$3 === undefined) {
          _tmp = false;
        } else {
          const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core20parse__fixed__digits(raw, 11, 2);
          if (_bind$4 === undefined) {
            _tmp = false;
          } else {
            const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core20parse__fixed__digits(raw, 14, 2);
            _tmp = !(_bind$5 === undefined);
          }
        }
      }
    }
    return _tmp;
  }
  return false;
}
function _M0FP37xmatrix8hub__mbt10norn__core34extract__body__bullet__lines__json(question) {
  const norm = _M0FP37xmatrix8hub__mbt10norn__core15normalize__crlf(question);
  const lines = _M0FP37xmatrix8hub__mbt10norn__core16split__lines__lf(norm);
  const bullets = new _M0TPB5ArrayGsE([], 0);
  let cut_index = lines.len;
  let i = lines.len - 1 | 0;
  while (true) {
    if (i >= 0) {
      const _bind = i;
      if (_bind < 0 || _bind >= lines.len) {
        $panic();
      }
      const trimmed = _M0FP37xmatrix8hub__mbt10norn__core8js__trim(lines.buf[_bind]);
      if (trimmed.length === 0) {
        if (bullets.len > 0) {
          cut_index = i;
        }
        i = i - 1 | 0;
        continue;
      }
      if (trimmed.length >= 3 && (((0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob()) === 45 || (0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob()) === 42) && _M0FP37xmatrix8hub__mbt10norn__core13is__js__space(1 >>> 0 < trimmed.length ? trimmed.charCodeAt(1) : $oob()))) {
        let p = 1;
        while (true) {
          let _tmp;
          if (p < trimmed.length) {
            const _p = p;
            _tmp = _M0FP37xmatrix8hub__mbt10norn__core13is__js__space(_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob());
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
        const rest = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(trimmed, p, trimmed.length);
        if (rest.length === 0) {
          break;
        }
        _M0MPC15array5Array4pushGUssEE(bullets, rest);
        cut_index = i;
        i = i - 1 | 0;
      } else {
        break;
      }
      continue;
    } else {
      break;
    }
  }
  if (bullets.len < 2) {
    const _tmp = { _0: "prompt", _1: new _M0DTPC14json4Json6String(question) };
    const _p = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind = [_tmp, { _0: "bullets", _1: new _M0DTPC14json4Json5Array(_p) }];
    const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 2), undefined);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$2), false, 0, undefined);
  }
  const ordered = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let k = bullets.len - 1 | 0;
  while (true) {
    if (k >= 0) {
      const _bind = k;
      if (_bind < 0 || _bind >= bullets.len) {
        $panic();
      }
      const _p = bullets.buf[_bind];
      _M0MPC15array5Array4pushGUssEE(ordered, new _M0DTPC14json4Json6String(_p));
      k = k - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const head_lines = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const j = _tmp;
    if (j < cut_index) {
      if (j < 0 || j >= lines.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGUssEE(head_lines, lines.buf[j]);
      _tmp = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const prompt = _M0FP37xmatrix8hub__mbt10norn__core8js__trim(_M0FP37xmatrix8hub__mbt10norn__core13join__strings(head_lines, "\n"));
  if (prompt.length === 0) {
    const _tmp$2 = { _0: "prompt", _1: new _M0DTPC14json4Json6String(question) };
    const _p = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind = [_tmp$2, { _0: "bullets", _1: new _M0DTPC14json4Json5Array(_p) }];
    const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 2), undefined);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$2), false, 0, undefined);
  }
  const _bind = [{ _0: "prompt", _1: new _M0DTPC14json4Json6String(prompt) }, { _0: "bullets", _1: new _M0DTPC14json4Json5Array(ordered) }];
  const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 2), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core27norn__question__build__json(input_json) {
  let inp;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(input_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          inp = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "{\"refusal\":\"Invalid question input\"}";
  }
  const verb = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(inp, "verb"), "");
  const who = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(inp, "who"), "");
  const prompt = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(inp, "prompt"), "");
  const by_opt = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(inp, "by");
  const otherwise_opt = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(inp, "otherwise");
  const header_opt = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(inp, "header");
  const multiple = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(inp, "multiple"), _M0FP37xmatrix8hub__mbt10norn__core27norn__question__build__jsonN6constrS6668);
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(inp, "allowOther");
  const has_allow_other = !(_bind === -1);
  const allow_other = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(inp, "allowOther"), _M0FP37xmatrix8hub__mbt10norn__core27norn__question__build__jsonN6constrS6669);
  const confirm_has_custom_rich = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(inp, "confirmHasCustomRich"), _M0FP37xmatrix8hub__mbt10norn__core27norn__question__build__jsonN6constrS6670);
  const suggestions = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(inp, "suggestions"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const rich_options = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(inp, "richOptions"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const ask_gate_ok = _M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(inp, "askGateOk"), _M0FP37xmatrix8hub__mbt10norn__core27norn__question__build__jsonN6constrS6671);
  if (!_M0FP37xmatrix8hub__mbt10norn__core22is__valid__who__handle(who, true)) {
    const _p = "Name whom to ask, as in @Daniel";
    const _bind$2 = [{ _0: "refusal", _1: new _M0DTPC14json4Json6String(_p) }];
    const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 1), undefined);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$2), false, 0, undefined);
  }
  if (by_opt === undefined) {
  } else {
    const _Some = by_opt;
    const _by_str = _Some;
    if (!_M0FP37xmatrix8hub__mbt10norn__core23is__valid__question__by(_by_str)) {
      const _p = "--by is a duration such as 4h or 2d, or a UTC time such as 2026-11-20T09:00Z";
      const _bind$2 = [{ _0: "refusal", _1: new _M0DTPC14json4Json6String(_p) }];
      const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 1), undefined);
      return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$2), false, 0, undefined);
    }
  }
  const option_values = new _M0TPB5ArrayGsE([], 0);
  const option_labels = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = [];
  const unique_vals = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  let has_rich_meta = false;
  const _bind$3 = rich_options.len;
  const _bind$4 = rich_options.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const opt = _bind$4[_];
      const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(opt);
      if (_bind$5 === undefined) {
      } else {
        const _Some = _bind$5;
        const _om = _Some;
        const v = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_om, "value"), "");
        const l = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_om, "label"), "");
        _M0MPC15array5Array4pushGUssEE(option_values, v);
        _M0MPC15array5Array4pushGUssEE(option_labels, l);
        _M0MPB3Map3setGsbE(unique_vals, v, true);
        _L$2: {
          _L$3: {
            if (!(l === v)) {
              break _L$3;
            } else {
              const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_om, "description");
              if (_bind$6 === undefined) {
                const _bind$7 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_om, "preview");
                if (_bind$7 === undefined) {
                  if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(_om, "recommended"), _M0FP37xmatrix8hub__mbt10norn__core27norn__question__build__jsonN6constrS6672)) {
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
          }
          has_rich_meta = true;
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (verb === "choose") {
    if (!ask_gate_ok || unique_vals.size !== option_values.len) {
      const _p = "Give two or more different options for choose";
      const _bind$5 = [{ _0: "refusal", _1: new _M0DTPC14json4Json6String(_p) }];
      const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 1), undefined);
      return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$2), false, 0, undefined);
    }
  }
  let all_valid_ctors = true;
  const _bind$5 = option_values.len;
  const _bind$6 = option_values.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$5) {
      const v = _bind$6[_];
      if (!_M0FP37xmatrix8hub__mbt10norn__core28is__valid__norn__constructor(v)) {
        all_valid_ctors = false;
        break;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const is_strict_ctor_choose = verb === "choose" && (!multiple && (!allow_other && all_valid_ctors));
  const is_rich_ask_choose = verb === "choose" && !is_strict_ctor_choose;
  if (otherwise_opt === undefined) {
  } else {
    const _Some = otherwise_opt;
    const _ow = _Some;
    if (by_opt === undefined) {
      const msg = option_values.len > 0 ? `--otherwise is one of ${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(option_values, ", ")}, and needs --by: it is the answer taken when that time passes` : "--otherwise needs a question with options, and --by";
      const _bind$7 = [{ _0: "refusal", _1: new _M0DTPC14json4Json6String(msg) }];
      const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 1), undefined);
      return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
    }
    const in_values = _M0MPB3Map8containsGsbE(unique_vals, _ow);
    if (!is_rich_ask_choose && !in_values) {
      const msg = option_values.len > 0 ? `--otherwise is one of ${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(option_values, ", ")}, and needs --by: it is the answer taken when that time passes` : "--otherwise needs a question with options, and --by";
      const _bind$7 = [{ _0: "refusal", _1: new _M0DTPC14json4Json6String(msg) }];
      const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 1), undefined);
      return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
    }
    if (is_rich_ask_choose && !in_values) {
      let in_labels = false;
      const _bind$7 = option_labels.len;
      const _bind$8 = option_labels.buf;
      let _tmp$3 = 0;
      while (true) {
        const _ = _tmp$3;
        if (_ < _bind$7) {
          const l = _bind$8[_];
          if (l === _ow) {
            in_labels = true;
            break;
          }
          _tmp$3 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (!in_labels) {
        const _p = `--otherwise must match one of the options (${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(option_values, ", ")})`;
        const _bind$9 = [{ _0: "refusal", _1: new _M0DTPC14json4Json6String(_p) }];
        const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 1), undefined);
        return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$2), false, 0, undefined);
      }
    }
  }
  let has_header;
  if (header_opt === undefined) {
    has_header = false;
  } else {
    const _Some = header_opt;
    const _h = _Some;
    has_header = _h.length > 0;
  }
  const need_pres = has_header || (multiple || (allow_other || (is_rich_ask_choose || (has_rich_meta || suggestions.len > 0))));
  let pres_json;
  if (need_pres) {
    const _bind$7 = [];
    const pm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
    if (header_opt === undefined) {
    } else {
      const _Some = header_opt;
      const _h = _Some;
      if (_h.length > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(pm, "header", new _M0DTPC14json4Json6String(_h));
      }
    }
    if (verb === "choose" && (multiple || (is_rich_ask_choose || has_rich_meta))) {
      const _p = multiple ? "multiple" : "single";
      _M0MPB3Map3setGsRPC14json4JsonE(pm, "selectionMode", new _M0DTPC14json4Json6String(_p));
    }
    if (has_allow_other) {
      _M0MPB3Map3setGsRPC14json4JsonE(pm, "allowOther", allow_other ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
    }
    if (is_rich_ask_choose || (has_rich_meta || verb === "confirm" && confirm_has_custom_rich)) {
      _M0MPB3Map3setGsRPC14json4JsonE(pm, "richOptions", new _M0DTPC14json4Json5Array(rich_options));
    }
    if (suggestions.len > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(pm, "suggestions", new _M0DTPC14json4Json5Array(suggestions));
    }
    pres_json = new _M0DTPC14json4Json6Object(pm);
  } else {
    pres_json = _M0DTPC14json4Json4Null__;
  }
  let by_arg;
  if (by_opt === undefined) {
    by_arg = "";
  } else {
    const _Some = by_opt;
    const _b = _Some;
    by_arg = `, ~by=${_b}`;
  }
  const prompt_lit = _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6String(prompt), false, 0, undefined);
  const body_lines = new _M0TPB5ArrayGsE([], 0);
  if (is_strict_ctor_choose) {
    const req_expr = `choose(${who}, ${prompt_lit}, [${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(option_values, ", ")}]${by_arg})->wait`;
    _M0MPC15array5Array4pushGUssEE(body_lines, `type choice = ${_M0FP37xmatrix8hub__mbt10norn__core13join__strings(option_values, " | ")}`);
    if (otherwise_opt === undefined) {
      _M0MPC15array5Array4pushGUssEE(body_lines, req_expr);
    } else {
      const _Some = otherwise_opt;
      const _ow = _Some;
      _M0MPC15array5Array4pushGUssEE(body_lines, `switch ${req_expr} {`);
      _M0MPC15array5Array4pushGUssEE(body_lines, `| NoReply => Answered(${_ow})`);
      _M0MPC15array5Array4pushGUssEE(body_lines, "| other => other");
      _M0MPC15array5Array4pushGUssEE(body_lines, "}");
    }
  } else {
    if (is_rich_ask_choose) {
      const req_expr = `ask(${who}, ${prompt_lit}${by_arg})->wait`;
      if (otherwise_opt === undefined) {
        _M0MPC15array5Array4pushGUssEE(body_lines, req_expr);
      } else {
        const _Some = otherwise_opt;
        const _ow = _Some;
        _M0MPC15array5Array4pushGUssEE(body_lines, `switch ${req_expr} {`);
        _M0MPC15array5Array4pushGUssEE(body_lines, `| NoReply => Answered(${_M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6String(_ow), false, 0, undefined)})`);
        _M0MPC15array5Array4pushGUssEE(body_lines, "| other => other");
        _M0MPC15array5Array4pushGUssEE(body_lines, "}");
      }
    } else {
      const req_expr = `${verb}(${who}, ${prompt_lit}${by_arg})->wait`;
      if (otherwise_opt === undefined) {
        _M0MPC15array5Array4pushGUssEE(body_lines, req_expr);
      } else {
        const _Some = otherwise_opt;
        const _ow = _Some;
        _M0MPC15array5Array4pushGUssEE(body_lines, `switch ${req_expr} {`);
        _M0MPC15array5Array4pushGUssEE(body_lines, `| NoReply => Answered(${_ow})`);
        _M0MPC15array5Array4pushGUssEE(body_lines, "| other => other");
        _M0MPC15array5Array4pushGUssEE(body_lines, "}");
      }
    }
  }
  const _p = _M0FP37xmatrix8hub__mbt10norn__core13join__strings(body_lines, "\n");
  const _bind$7 = [{ _0: "body", _1: new _M0DTPC14json4Json6String(_p) }, { _0: "presentation", _1: pres_json }];
  const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 2), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$2), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core37norn__harness__question__prompt__json(questions_json) {
  let qs;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(questions_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          qs = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "";
  }
  if (qs.len === 1) {
    if (0 >= qs.len) {
      $panic();
    }
    const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(qs.buf[0]);
    let _tmp;
    if (_bind === undefined) {
      _tmp = "";
    } else {
      const _Some = _bind;
      const _m = _Some;
      _tmp = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "label"), "");
    }
    return _tmp;
  }
  const lines = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < qs.len) {
      if (i < 0 || i >= qs.len) {
        $panic();
      }
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(qs.buf[i]);
      let lbl;
      if (_bind === undefined) {
        lbl = "";
      } else {
        const _Some = _bind;
        const _m = _Some;
        lbl = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "label"), "");
      }
      _M0MPC15array5Array4pushGUssEE(lines, `${_M0MPC13int3Int18to__string_2einner(i + 1 | 0, 10)}. ${lbl}`);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt10norn__core13join__strings(lines, "\n");
}
function _M0FP37xmatrix8hub__mbt10norn__core36norn__harness__question__build__json(who, questions_json, bridge_json) {
  let qs;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(questions_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          qs = _Array._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    qs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  if (!_M0FP37xmatrix8hub__mbt10norn__core22is__valid__who__handle(who, false) || qs.len === 0) {
    const _p = "Harness question requires a valid holder and at least one question";
    const _bind = [{ _0: "refusal", _1: new _M0DTPC14json4Json6String(_p) }];
    const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 1), undefined);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$2), false, 0, undefined);
  }
  const prompt = _M0FP37xmatrix8hub__mbt10norn__core37norn__harness__question__prompt__json(questions_json);
  const _bind = [];
  const pres = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  if (qs.len === 1) {
    if (0 >= qs.len) {
      $panic();
    }
    const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(qs.buf[0]);
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _lone = _Some;
      const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_lone, "header");
      if (_bind$3 === undefined) {
      } else {
        const _Some$2 = _bind$3;
        const _h = _Some$2;
        if (_h.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(pres, "header", new _M0DTPC14json4Json6String(_h));
        }
      }
      const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(_lone, "selectionMode");
      if (_bind$4 === undefined) {
      } else {
        const _Some$2 = _bind$4;
        const _sm = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(pres, "selectionMode", _sm);
      }
      const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(_lone, "allowOther");
      if (_bind$5 === undefined) {
      } else {
        const _Some$2 = _bind$5;
        const _ao = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(pres, "allowOther", _ao);
      }
      const opts = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_lone, "options"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
      if (opts.len > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(pres, "richOptions", new _M0DTPC14json4Json5Array(opts));
      }
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(pres, "questions", new _M0DTPC14json4Json5Array(qs));
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(bridge_json);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _b = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(pres, "harnessBridge", _b);
  }
  const body = `ask(${who}, ${_M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6String(prompt), false, 0, undefined)})->wait`;
  const _bind$3 = [{ _0: "body", _1: new _M0DTPC14json4Json6String(body) }, { _0: "presentation", _1: new _M0DTPC14json4Json6Object(pres) }];
  const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 2), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core25norn__end__body__internal(ended_opt, on_page) {
  let finished;
  let stopped;
  let lost;
  _L: {
    if (on_page) {
      finished = "Finished";
      stopped = "Stopped";
      lost = "Ended without its result";
      break _L;
    } else {
      finished = "The program finished";
      stopped = "The program stopped";
      lost = "The program ended without its result";
      break _L;
    }
  }
  let ended;
  if (ended_opt === undefined) {
    return on_page ? "Ended." : "The program ended.";
  } else {
    const _Some = ended_opt;
    ended = _Some;
  }
  if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(ended, "status"), _M0FP37xmatrix8hub__mbt10norn__core25norn__end__body__internalN6constrS6811)) {
    const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__get(ended, "result");
    let res;
    if (_bind === undefined) {
      res = "()";
    } else {
      const _Some = _bind;
      const _r = _Some;
      res = _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(_r);
    }
    return `${finished}: ${res}`;
  }
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(ended, "error");
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _err = _Some;
    if (_err.length > 0) {
      return `${stopped}: ${_err}`;
    }
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core6j__get(ended, "result");
  let res;
  if (_bind$2 === undefined) {
    res = "failed";
  } else {
    const _Some = _bind$2;
    const _r = _Some;
    res = _M0FP37xmatrix8hub__mbt10norn__core17norn__value__show(_r);
  }
  return `${lost}: ${res}`;
}
function _M0FP37xmatrix8hub__mbt10norn__core20norn__end__body__str(ended_json, on_page) {
  let ended;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(ended_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          const _m = _Object._0;
          ended = _m;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    ended = undefined;
  }
  return _M0FP37xmatrix8hub__mbt10norn__core25norn__end__body__internal(ended, on_page);
}
function _M0FP37xmatrix8hub__mbt10norn__core25norn__end__delivery__json(has_author_instance, author_instance_id, has_page, page_waits_on_json) {
  if (has_page) {
    const _tmp = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(page_waits_on_json);
    const _p = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const waits = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, new _M0DTPC14json4Json5Array(_p));
    const _bind = [{ _0: "quiet", _1: _M0DTPC14json4Json4True__ }, { _0: "waitsOn", _1: waits }];
    const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 2), undefined);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$2), false, 0, undefined);
  }
  if (has_author_instance && author_instance_id.length > 0) {
    const _bind = [{ _0: "onlyInstanceId", _1: new _M0DTPC14json4Json6String(author_instance_id) }];
    const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 1), undefined);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
  }
  return "{\"quiet\":true}";
}
function _M0FP37xmatrix8hub__mbt10norn__core18plain__result__str(value_json) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(value_json);
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _M0FP37xmatrix8hub__mbt10norn__core32format__norn__reply__value__json(_M0FP37xmatrix8hub__mbt10norn__core22unwrap__answered__json(_v));
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core18unanswered__reason(reply) {
  const _bind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(reply, "tag"), "");
  switch (_bind) {
    case "Broke": {
      return `did not finish: ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(reply, "reason"), "")}`;
    }
    case "Refused": {
      return `declined: ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(reply, "reason"), "")}`;
    }
    case "NoReply": {
      return "did not answer in time";
    }
    default: {
      return "was not answered";
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core22is__valid__at__mention(name) {
  const len = name.length;
  if (len < 2 || (0 >>> 0 < name.length ? name.charCodeAt(0) : $oob()) !== 64) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < name.length ? name.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix8hub__mbt10norn__core13is__js__space(c) || c === 64) {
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
function _M0FP37xmatrix8hub__mbt10norn__core21norn__page__end__json(program_json, app_names_json) {
  let prog;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(program_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          prog = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "{\"body\":\"Ended.\",\"waitsOn\":[]}";
  }
  let app_names;
  _L$2: {
    _L$3: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(app_names_json);
      if (_bind === undefined) {
        break _L$3;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          app_names = _Object._0;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    const _bind = [];
    app_names = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  }
  const ended = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(prog, "ended");
  const requests = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(prog, "requests"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const r = _bind$3[_];
      const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(r);
      if (_bind$4 === undefined) {
      } else {
        const _Some = _bind$4;
        const _rm = _Some;
        _M0MPC15array5Array4pushGUssEE(requests, _rm);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGUssEE(requests, (a, b) => {
    const sa = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__num(a, "settledAt"), 0);
    const sb = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__num(b, "settledAt"), 0);
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  });
  if (ended === undefined) {
  } else {
    const _Some = ended;
    const _em = _Some;
    if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_em, "status"), _M0FP37xmatrix8hub__mbt10norn__core21norn__page__end__jsonN6constrS6859)) {
      const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core6j__get(_em, "result");
      let result;
      if (_bind$4 === undefined) {
        result = "";
      } else {
        const _Some$2 = _bind$4;
        const _rv = _Some$2;
        result = _M0FP37xmatrix8hub__mbt10norn__core32format__norn__reply__value__json(_M0FP37xmatrix8hub__mbt10norn__core22unwrap__answered__json(_rv));
      }
      let told = false;
      const _bind$5 = requests.len;
      const _bind$6 = requests.buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$5) {
          const req = _bind$6[_];
          if (_M0IP016_24default__implPB2Eq10not__equalGObE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(req, "isPersonHolder"), _M0FP37xmatrix8hub__mbt10norn__core21norn__page__end__jsonN6constrS6860)) {
            const _bind$7 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(req, "reply");
            if (_bind$7 === undefined) {
            } else {
              const _Some$2 = _bind$7;
              const _rm = _Some$2;
              if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "tag"), _M0FP37xmatrix8hub__mbt10norn__core21norn__page__end__jsonN6constrS6861)) {
                const ans = _M0FP37xmatrix8hub__mbt10norn__core32format__norn__reply__value__json(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_rm, "value"), _M0DTPC14json4Json4Null__));
                if (ans === result) {
                  told = true;
                  break;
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
      const body = told || (result.length === 0 || result === "()") ? "Finished." : `Finished: ${result}`;
      const _tmp$3 = { _0: "body", _1: new _M0DTPC14json4Json6String(body) };
      const _p = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _bind$7 = [_tmp$3, { _0: "waitsOn", _1: new _M0DTPC14json4Json5Array(_p) }];
      const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 2), undefined);
      return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$2), false, 0, undefined);
    }
  }
  if (ended === undefined) {
    const _p = _M0FP37xmatrix8hub__mbt10norn__core25norn__end__body__internal(undefined, true);
    const _tmp$2 = { _0: "body", _1: new _M0DTPC14json4Json6String(_p) };
    const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$4 = [_tmp$2, { _0: "waitsOn", _1: new _M0DTPC14json4Json5Array(_p$2) }];
    const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 2), undefined);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$3), false, 0, undefined);
  } else {
    const _Some = ended;
    const _em = _Some;
    const err_opt = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_em, "error");
    if (err_opt === undefined) {
    } else {
      const _Some$2 = err_opt;
      const _err = _Some$2;
      if (_err === "Stopped in the conversation" || (_err === "Removed from its page" || _err === "Removed with its page")) {
        const _p = _M0FP37xmatrix8hub__mbt10norn__core25norn__end__body__internal(ended, true);
        const _tmp$2 = { _0: "body", _1: new _M0DTPC14json4Json6String(_p) };
        const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind$4 = [_tmp$2, { _0: "waitsOn", _1: new _M0DTPC14json4Json5Array(_p$2) }];
        const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 2), undefined);
        return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$3), false, 0, undefined);
      }
    }
    let last_opt = undefined;
    const _bind$4 = requests.len;
    const _bind$5 = requests.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$4) {
        const req = _bind$5[_];
        const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(req, "reply");
        if (_bind$6 === undefined) {
        } else {
          const _Some$2 = _bind$6;
          const _rm = _Some$2;
          const tag = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "tag"), "");
          let _tmp$3;
          const _p = "Answered";
          if (!(tag === _p)) {
            const _p$2 = "Cancelled";
            _tmp$3 = !(tag === _p$2);
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            last_opt = req;
          }
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (err_opt === undefined) {
      const _bind$6 = last_opt;
      if (_bind$6 === undefined) {
      } else {
        const _Some$2 = _bind$6;
        const _last = _Some$2;
        if (_M0IPC16option6OptionPB2Eq5equalGbE(_M0FP37xmatrix8hub__mbt10norn__core12j__get__bool(_last, "isPersonHolder"), _M0FP37xmatrix8hub__mbt10norn__core21norn__page__end__jsonN6constrS6862)) {
          const _p = _M0FP37xmatrix8hub__mbt10norn__core25norn__end__body__internal(ended, true);
          const _tmp$3 = { _0: "body", _1: new _M0DTPC14json4Json6String(_p) };
          const _p$2 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          const _bind$7 = [_tmp$3, { _0: "waitsOn", _1: new _M0DTPC14json4Json5Array(_p$2) }];
          const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 2), undefined);
          return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$3), false, 0, undefined);
        }
      }
    }
    const people = new _M0TPB5ArrayGUssEE([], 0);
    const raw_people = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(prog, "people"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    if (raw_people.len > 0) {
      const _bind$6 = raw_people.len;
      const _bind$7 = raw_people.buf;
      let _tmp$3 = 0;
      while (true) {
        const _ = _tmp$3;
        if (_ < _bind$6) {
          const p = _bind$7[_];
          const _bind$8 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(p);
          if (_bind$8 === undefined) {
          } else {
            const _Some$2 = _bind$8;
            const _pm = _Some$2;
            _M0MPC15array5Array4pushGUssEE(people, { _0: _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_pm, "userId"), ""), _1: _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_pm, "name"), "") });
          }
          _tmp$3 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    } else {
      const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(prog, "authority");
      if (_bind$6 === undefined) {
      } else {
        const _Some$2 = _bind$6;
        const _auth = _Some$2;
        const uid = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_auth, "userId"), "");
        const _bind$7 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_auth, "name");
        let aname;
        if (_bind$7 === undefined) {
          aname = "";
        } else {
          const _Some$3 = _bind$7;
          const _n = _Some$3;
          aname = _n.length > 0 ? `@${_n}` : "";
        }
        _M0MPC15array5Array4pushGUssEE(people, { _0: uid, _1: aname });
      }
    }
    let where_str;
    if (err_opt === undefined) {
      const _bind$6 = last_opt;
      if (_bind$6 === undefined) {
        where_str = _M0FP37xmatrix8hub__mbt10norn__core25norn__end__body__internal(ended, true);
      } else {
        const _Some$2 = _bind$6;
        const _last = _Some$2;
        const _tmp$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_last, "reply");
        const _bind$7 = [];
        const lreply = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$3, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined));
        const _bind$8 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_last, "action");
        if (_bind$8 === undefined) {
          const llines = _M0FP37xmatrix8hub__mbt10norn__core16split__lines__lf(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_last, "text"), ""));
          let first_l;
          if (llines.len > 0) {
            if (0 >= llines.len) {
              $panic();
            }
            first_l = llines.buf[0];
          } else {
            first_l = "";
          }
          const asked = _M0FP37xmatrix8hub__mbt10norn__core30strip__markdown__inline__chars(first_l);
          const clipped = asked.length > 200 ? `${_M0FP37xmatrix8hub__mbt10norn__core8sub__str(asked, 0, 200)}…` : asked;
          where_str = `${_M0FP37xmatrix8hub__mbt10norn__core18strip__leading__at(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_last, "holder"), ""))}, asked “${clipped}”, ${_M0FP37xmatrix8hub__mbt10norn__core18unanswered__reason(lreply)}`;
        } else {
          const _Some$3 = _bind$8;
          const _act = _Some$3;
          const app_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_act, "app"), "");
          const disp = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(app_names, app_id), app_id);
          where_str = `${disp} ${_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_last, "text"), "")} ${_M0FP37xmatrix8hub__mbt10norn__core18unanswered__reason(lreply)}`;
        }
      }
    } else {
      const _Some$2 = err_opt;
      const _err = _Some$2;
      where_str = `the program stopped: ${_err}`;
    }
    const _bind$6 = [];
    const seen_names = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$6, 0, 0), undefined);
    const unique_names = new _M0TPB5ArrayGsE([], 0);
    const _bind$7 = [];
    const seen_uids = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$7, 0, 0), undefined);
    const unique_uids = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$8 = people.len;
    const _bind$9 = people.buf;
    let _tmp$3 = 0;
    while (true) {
      const _ = _tmp$3;
      if (_ < _bind$8) {
        const pair = _bind$9[_];
        const _uid = pair._0;
        const _pname = pair._1;
        if (_M0FP37xmatrix8hub__mbt10norn__core22is__valid__at__mention(_pname) && !_M0MPB3Map8containsGsbE(seen_names, _pname)) {
          _M0MPB3Map3setGsbE(seen_names, _pname, true);
          _M0MPC15array5Array4pushGUssEE(unique_names, _pname);
        }
        if (!_M0MPB3Map8containsGsbE(seen_uids, _uid)) {
          _M0MPB3Map3setGsbE(seen_uids, _uid, true);
          _M0MPC15array5Array4pushGUssEE(unique_uids, new _M0DTPC14json4Json6String(_uid));
        }
        _tmp$3 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const names_str = _M0FP37xmatrix8hub__mbt10norn__core13join__strings(unique_names, " ");
    const prefix = names_str.length > 0 ? `${names_str} ` : "";
    const body = `${prefix}This stopped before it was finished: ${where_str}. Nothing more happens by itself: say here what to do next.`;
    const _bind$10 = [{ _0: "body", _1: new _M0DTPC14json4Json6String(body) }, { _0: "waitsOn", _1: new _M0DTPC14json4Json5Array(unique_uids) }];
    const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 2), undefined);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core24delegation__refusal__str(conditions_count, to, to_is_agent, to_is_person, to_is_instance) {
  if (!to_is_agent && (!to_is_person && !to_is_instance)) {
    return `This host cannot deliver a request to ${to}`;
  }
  if (to_is_person && conditions_count > 0) {
    return `${to} is a person: the request's conditions, such as ~repo, apply to an Agent`;
  }
  return "";
}
function _M0FP37xmatrix8hub__mbt10norn__core33compact__norn__seen__events__json(seen_events_json, now_ms, ttl_ms, max_keys) {
  let seen;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(seen_events_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          seen = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "{\"dropped\":0,\"deleteField\":false,\"seenEvents\":null}";
  }
  const total = seen.size;
  if (total === 0) {
    return "{\"dropped\":0,\"deleteField\":true,\"seenEvents\":null}";
  }
  const safe_ttl = ttl_ms < 0 ? 0 : ttl_ms;
  const safe_max = max_keys < 0 ? 0 : max_keys;
  const cutoff = now_ms - safe_ttl;
  const kept = new _M0TPB5ArrayGUsdEE([], 0);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(seen);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _key = _x._0;
      const _val = _x._1;
      const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core6j__num(_val);
      if (_bind$2.$tag === 1) {
        const _Some$2 = _bind$2;
        const _at = _Some$2._0;
        if (!(_at !== _at) && (!(_at > _M0FPB18double__max__value || _at < _M0FPB18double__min__value) && _at >= cutoff)) {
          _M0MPC15array5Array4pushGUssEE(kept, { _0: _key, _1: _at });
        }
      }
      continue;
    }
  }
  if (kept.len > safe_max) {
    _M0MPC15array5Array8sort__byGUssEE(kept, (a, b) => a._1 !== b._1 ? (b._1 > a._1 ? 1 : -1) : _M0FP37xmatrix8hub__mbt10norn__core16compare__strings(a._0, b._0));
  }
  const final_len = kept.len > safe_max ? safe_max : kept.len;
  const dropped = total - final_len | 0;
  if (dropped === 0) {
    return "{\"dropped\":0,\"deleteField\":false,\"seenEvents\":null}";
  }
  if (final_len === 0) {
    const _p = dropped + 0;
    const _p$2 = undefined;
    const _bind = [{ _0: "dropped", _1: new _M0DTPC14json4Json6Number(_p, _p$2) }, { _0: "deleteField", _1: _M0DTPC14json4Json4True__ }, { _0: "seenEvents", _1: _M0DTPC14json4Json4Null__ }];
    const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 3), undefined);
    return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$3), false, 0, undefined);
  }
  const _bind = [];
  const out_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < final_len) {
      if (i < 0 || i >= kept.len) {
        $panic();
      }
      const _tmp$2 = kept.buf[i]._0;
      if (i < 0 || i >= kept.len) {
        $panic();
      }
      const _p = kept.buf[i]._1;
      const _p$2 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(out_map, _tmp$2, new _M0DTPC14json4Json6Number(_p, _p$2));
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p = dropped + 0;
  const _p$2 = undefined;
  const _bind$2 = [{ _0: "dropped", _1: new _M0DTPC14json4Json6Number(_p, _p$2) }, { _0: "deleteField", _1: _M0DTPC14json4Json5False__ }, { _0: "seenEvents", _1: new _M0DTPC14json4Json6Object(out_map) }];
  const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 3), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p$3), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core24normalize__branch__scope(scope) {
  let p = 0;
  while (true) {
    if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(scope, p, "loop:")) {
      p = p + 5 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt10norn__core8sub__str(scope, p, scope.length);
}
function _M0FP37xmatrix8hub__mbt10norn__core22scope__matches__prefix(child_norm, parent_norm) {
  return child_norm === parent_norm || _M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(child_norm, 0, `${parent_norm}/`);
}
function _M0FP37xmatrix8hub__mbt10norn__core32norn__step__plan__branches__json(payload_json) {
  let root;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(payload_json);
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
    return "{\"descriptors\":[],\"requestBranchAssignments\":{}}";
  }
  const pass_branches = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(root, "latestPassBranches"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const requests = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(root, "requests"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(root, "existingRequestBranches");
  const _bind = [];
  const existing_req_branches = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const descriptors = new _M0TPB5ArrayGUsssbOsEE([], 0);
  const _bind$2 = pass_branches.len;
  const _bind$3 = pass_branches.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$2) {
      const b = _bind$3[_];
      const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(b);
      if (_bind$4 === undefined) {
      } else {
        const _Some = _bind$4;
        const _bm = _Some;
        const raw_loop = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_bm, "loop"), "");
        const loop_name = _M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(raw_loop, 0, "loop:") ? _M0FP37xmatrix8hub__mbt10norn__core8sub__str(raw_loop, 5, raw_loop.length) : raw_loop;
        const raw_part = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_bm, "partition"), "");
        let partition;
        let _tmp$3;
        if (raw_part.length >= 2) {
          let _tmp$4;
          if ((0 >>> 0 < raw_part.length ? raw_part.charCodeAt(0) : $oob()) === 34) {
            const _p = raw_part.length - 1 | 0;
            _tmp$4 = (_p >>> 0 < raw_part.length ? raw_part.charCodeAt(_p) : $oob()) === 34;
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
              const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(raw_part);
              if (_bind$5 === undefined) {
                break _L$3;
              } else {
                const _Some$2 = _bind$5;
                const _x = _Some$2;
                if (_x.$tag === 4) {
                  const _String = _x;
                  partition = _String._0;
                } else {
                  break _L$3;
                }
              }
              break _L$2;
            }
            partition = raw_part;
          }
        } else {
          partition = raw_part;
        }
        const key = `${loop_name}:${partition}`;
        const scope = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_bm, "scope"), "");
        _M0MPC15array5Array4pushGUssEE(descriptors, { _0: key, _1: partition, _2: scope, _3: true, _4: undefined });
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = requests.len;
  const _bind$5 = requests.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$4) {
      const r = _bind$5[_];
      _L$2: {
        const _bind$6 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(r);
        if (_bind$6 === undefined) {
        } else {
          const _Some = _bind$6;
          const _rm = _Some;
          if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "verb"), _M0FP37xmatrix8hub__mbt10norn__core32norn__step__plan__branches__jsonN6constrS7029)) {
            break _L$2;
          }
          const text = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "text"), "");
          if (text === "$spawn") {
            break _L$2;
          }
          const _bind$7 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "spawnScope");
          let spawn_scope;
          if (_bind$7 === undefined) {
            break _L$2;
          } else {
            const _Some$2 = _bind$7;
            const _sc = _Some$2;
            if (_sc.length > 0) {
              spawn_scope = _sc;
            } else {
              break _L$2;
            }
          }
          const spawn_norm = _M0FP37xmatrix8hub__mbt10norn__core24normalize__branch__scope(spawn_scope);
          let best_outer = undefined;
          const _bind$8 = descriptors.len;
          const _bind$9 = descriptors.buf;
          let _tmp$4 = 0;
          while (true) {
            const _$2 = _tmp$4;
            if (_$2 < _bind$8) {
              const d = _bind$9[_$2];
              _L$3: {
                const _bind$10 = d._4;
                if (_bind$10 === undefined) {
                } else {
                  break _L$3;
                }
                const d_norm = _M0FP37xmatrix8hub__mbt10norn__core24normalize__branch__scope(d._2);
                if (_M0FP37xmatrix8hub__mbt10norn__core22scope__matches__prefix(spawn_norm, d_norm)) {
                  const len = d_norm.length;
                  const _bind$11 = best_outer;
                  if (_bind$11 === undefined) {
                    best_outer = { _0: d._0, _1: d._1, _2: len };
                  } else {
                    const _Some$2 = _bind$11;
                    const _prev = _Some$2;
                    if (len > _prev._2) {
                      best_outer = { _0: d._0, _1: d._1, _2: len };
                    }
                  }
                }
                break _L$3;
              }
              _tmp$4 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          let key;
          let label;
          _L$3: {
            const _bind$10 = best_outer;
            if (_bind$10 === undefined) {
              key = `spawn:${text}`;
              label = text;
              break _L$3;
            } else {
              const _Some$2 = _bind$10;
              const _x = _Some$2;
              const _okey = _x._0;
              const _olabel = _x._1;
              key = `${_okey}/spawn:${text}`;
              label = `${_olabel} · ${text}`;
              break _L$3;
            }
          }
          const _bind$10 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_rm, "reply");
          const is_active = _bind$10 === undefined;
          const req_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "id"), "");
          _M0MPC15array5Array4pushGUssEE(descriptors, { _0: key, _1: label, _2: spawn_scope, _3: is_active, _4: req_id });
        }
        break _L$2;
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const by_scope = new _M0TPB5ArrayGUssEE([], 0);
  const _bind$6 = [];
  const by_spawn_id = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$6, 0, 0), undefined);
  const _bind$7 = descriptors.len;
  const _bind$8 = descriptors.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$7) {
      const d = _bind$8[_];
      _M0MPC15array5Array4pushGUssEE(by_scope, { _0: d._0, _1: _M0FP37xmatrix8hub__mbt10norn__core24normalize__branch__scope(d._2) });
      const _bind$9 = d._4;
      if (_bind$9 === undefined) {
      } else {
        const _Some = _bind$9;
        const _sid = _Some;
        _M0MPB3Map3setGssE(by_spawn_id, _sid, d._0);
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGUssEE(by_scope, (a, b) => b._1.length - a._1.length | 0);
  const _bind$9 = [];
  const assignments = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
  const _bind$10 = requests.len;
  const _bind$11 = requests.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$10) {
      const r = _bind$11[_];
      _L$2: {
        const _bind$12 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(r);
        if (_bind$12 === undefined) {
        } else {
          const _Some = _bind$12;
          const _rm = _Some;
          const req_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "id"), "");
          if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "verb"), _M0FP37xmatrix8hub__mbt10norn__core32norn__step__plan__branches__jsonN6constrS7030)) {
            break _L$2;
          } else {
            if (_M0MPB3Map8containsGsRPC14json4JsonE(existing_req_branches, req_id)) {
              break _L$2;
            } else {
              const _bind$13 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_rm, "action");
              if (_bind$13 === undefined) {
              } else {
                break _L$2;
              }
            }
          }
          const _bind$13 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "scope");
          let raw_scope;
          if (_bind$13 === undefined) {
            raw_scope = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "openedBy"), "");
          } else {
            const _Some$2 = _bind$13;
            raw_scope = _Some$2;
          }
          const req_norm = _M0FP37xmatrix8hub__mbt10norn__core24normalize__branch__scope(raw_scope);
          let matched_key = undefined;
          const _bind$14 = by_scope.len;
          const _bind$15 = by_scope.buf;
          let _tmp$6 = 0;
          while (true) {
            const _$2 = _tmp$6;
            if (_$2 < _bind$14) {
              const pair = _bind$15[_$2];
              if (_M0FP37xmatrix8hub__mbt10norn__core22scope__matches__prefix(req_norm, pair._1)) {
                matched_key = pair._0;
                break;
              }
              _tmp$6 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const _bind$16 = matched_key;
          if (_bind$16 === undefined) {
            const _bind$17 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "spawnOwner");
            if (_bind$17 === undefined) {
            } else {
              const _Some$2 = _bind$17;
              const _owner = _Some$2;
              matched_key = _M0MPB3Map3getGssE(by_spawn_id, _owner);
            }
          }
          const _bind$17 = matched_key;
          if (_bind$17 === undefined) {
          } else {
            const _Some$2 = _bind$17;
            const _k = _Some$2;
            _M0MPB3Map3setGsRPC14json4JsonE(assignments, req_id, new _M0DTPC14json4Json6String(_k));
          }
        }
        break _L$2;
      }
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const desc_json = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$12 = descriptors.len;
  const _bind$13 = descriptors.buf;
  let _tmp$6 = 0;
  while (true) {
    const _ = _tmp$6;
    if (_ < _bind$12) {
      const d = _bind$13[_];
      const _p = d._0;
      const _tmp$7 = { _0: "key", _1: new _M0DTPC14json4Json6String(_p) };
      const _p$2 = d._1;
      const _tmp$8 = { _0: "label", _1: new _M0DTPC14json4Json6String(_p$2) };
      const _p$3 = d._2;
      const _tmp$9 = { _0: "scope", _1: new _M0DTPC14json4Json6String(_p$3) };
      const _p$4 = d._3;
      const _bind$14 = [_tmp$7, _tmp$8, _tmp$9, { _0: "active", _1: _p$4 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__ }];
      const _p$5 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$14, 0, 4), undefined);
      _M0MPC15array5Array4pushGUssEE(desc_json, new _M0DTPC14json4Json6Object(_p$5));
      _tmp$6 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$14 = [{ _0: "descriptors", _1: new _M0DTPC14json4Json5Array(desc_json) }, { _0: "requestBranchAssignments", _1: new _M0DTPC14json4Json6Object(assignments) }];
  const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$14, 0, 2), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core40norn__step__extract__v2__carryover__json(entries_json) {
  let entries;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(entries_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          entries = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "[]";
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(entries);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _key = _x._0;
      const _eval = _x._1;
      if (!_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(_key, 0, "loop:")) {
        continue;
      }
      const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(_eval);
      if (_bind$2 === undefined) {
      } else {
        const _Some$2 = _bind$2;
        const _em = _Some$2;
        const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_em, "value");
        if (_bind$3 === undefined) {
        } else {
          const _Some$3 = _bind$3;
          const _v = _Some$3;
          const last_timer = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_v, "lastTimerAt"), _M0DTPC14json4Json4Null__);
          const timer_spec = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPC14json4JsonE(_v, "timerSpec"), _M0DTPC14json4Json4Null__);
          const sealed_rounds = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__num(_v, "sealedRounds"), 0);
          const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_v, "sealedTimerInstants");
          let sealed_instants;
          if (_bind$4 === undefined) {
            const _p = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
            sealed_instants = new _M0DTPC14json4Json5Array(_p);
          } else {
            const _Some$4 = _bind$4;
            const _a = _Some$4;
            sealed_instants = new _M0DTPC14json4Json5Array(_a);
          }
          const _bind$5 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_v, "streams");
          let streams;
          if (_bind$5 === undefined) {
            const _bind$6 = [];
            const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
            streams = new _M0DTPC14json4Json6Object(_p);
          } else {
            const _Some$4 = _bind$5;
            const _sm = _Some$4;
            streams = new _M0DTPC14json4Json6Object(_sm);
          }
          const _tmp = { _0: "lastTimerAt", _1: last_timer };
          const _tmp$2 = { _0: "timerSpec", _1: timer_spec };
          const _p = undefined;
          const _bind$6 = [_tmp, _tmp$2, { _0: "sealedRounds", _1: new _M0DTPC14json4Json6Number(sealed_rounds, _p) }, { _0: "sealedTimerInstants", _1: sealed_instants }, { _0: "streams", _1: streams }];
          const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 5), undefined);
          _M0MPC15array5Array4pushGUssEE(out, new _M0DTPC14json4Json6Object(_p$2));
        }
      }
      continue;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core29norn__step__abandoned__reason(is_app, verb, is_person, holder, handed_on) {
  return is_app ? (verb === "prepare" ? "Nobody answered this approval request in 30 days" : verb === "read" ? "The read stopped without a confirmed result" : "The action stopped without a confirmed result; it was not tried again") : is_person ? `${holder} can no longer read this conversation` : handed_on ? "The Agent's work on this request ended without an answer, the second time on a new Instance" : "The Agent's work on this request ended without an answer";
}
function _M0FP37xmatrix8hub__mbt10norn__core22is__norn__stream__json(value_json) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(value_json);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _m = _Object._0;
      if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "type"), _M0FP37xmatrix8hub__mbt10norn__core22is__norn__stream__jsonN6constrS7191)) {
        let _tmp;
        if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "kind"), _M0FP37xmatrix8hub__mbt10norn__core22is__norn__stream__jsonN6constrS7192)) {
          const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "name");
          let _tmp$2;
          if (_bind$2 === undefined) {
            _tmp$2 = false;
          } else {
            const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_m, "args");
            _tmp$2 = !(_bind$3 === undefined);
          }
          _tmp = _tmp$2;
        } else {
          _tmp = false;
        }
        return _tmp;
      } else {
        return false;
      }
    } else {
      return false;
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core19stream__string__val(val) {
  _L: {
    if (val === undefined) {
      break _L;
    } else {
      const _Some = val;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _m = _Object._0;
        return _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "type"), _M0FP37xmatrix8hub__mbt10norn__core19stream__string__valN6constrS7201) ? _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "value") : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt10norn__core29matches__events__stream__json(stream_json, app, kind, has_source, source, has_subject, subject) {
  let st;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(stream_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          st = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return false;
  }
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(st, "name"), _M0FP37xmatrix8hub__mbt10norn__core29matches__events__stream__jsonN6constrS7208)) {
    return false;
  }
  const args = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(st, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  if (args.len === 0) {
    return false;
  }
  if (0 >= args.len) {
    $panic();
  }
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core6j__obj(args.buf[0]);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _km = _Some;
    if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_km, "type"), _M0FP37xmatrix8hub__mbt10norn__core29matches__events__stream__jsonN6constrS7209) || _M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_km, "name"), _M0FP37xmatrix8hub__mbt10norn__core29matches__events__stream__jsonN6constrS7210)) {
      return false;
    }
    const kargs = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(_km, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    if (kargs.len !== 2) {
      return false;
    }
    let _tmp;
    if (0 >= kargs.len) {
      $panic();
    }
    if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix8hub__mbt10norn__core19stream__string__val(kargs.buf[0]), app)) {
      _tmp = true;
    } else {
      if (1 >= kargs.len) {
        $panic();
      }
      _tmp = _M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix8hub__mbt10norn__core19stream__string__val(kargs.buf[1]), kind);
    }
    if (_tmp) {
      return false;
    }
  }
  const _tmp = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(st, "labels");
  const _bind$2 = [];
  const labels = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(labels, "source");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _lv = _Some;
    if (_lv.$tag === 0) {
    } else {
      if (!has_source || _M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix8hub__mbt10norn__core19stream__string__val(_lv), source)) {
        return false;
      }
    }
  }
  const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(labels, "subject");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _lv = _Some;
    if (_lv.$tag === 0) {
    } else {
      if (!has_subject || _M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix8hub__mbt10norn__core19stream__string__val(_lv), subject)) {
        return false;
      }
    }
  }
  return true;
}
function _M0FP37xmatrix8hub__mbt10norn__core29matches__github__stream__json(stream_json, kind, repository) {
  let st;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(stream_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          st = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return false;
  }
  const expected = kind === "ci-failed" ? "ciFailed" : "prMerged";
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(st, "name"), expected)) {
    return false;
  }
  const args = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(st, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  if (args.len > 0) {
    if (0 >= args.len) {
      $panic();
    }
    return _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core19stream__string__val(args.buf[0]), repository);
  } else {
    return false;
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core26matches__app__stream__json(stream_json, provider, feature) {
  let st;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(stream_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          st = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return false;
  }
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(st, "name"), _M0FP37xmatrix8hub__mbt10norn__core26matches__app__stream__jsonN6constrS7248)) {
    return false;
  }
  const args = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__arr(st, "args"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  let _tmp;
  if (args.len === 0) {
    _tmp = true;
  } else {
    if (0 >= args.len) {
      $panic();
    }
    _tmp = _M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix8hub__mbt10norn__core19stream__string__val(args.buf[0]), provider);
  }
  if (_tmp) {
    return false;
  }
  const _tmp$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(st, "labels");
  const _bind = [];
  const labels = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(labels, "feature");
  if (_bind$2 === undefined) {
    return true;
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 0) {
      return true;
    } else {
      return _M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core19stream__string__val(_x), feature);
    }
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core39norn__value__to__evaluated__value__json(raw_value_json) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(raw_value_json);
  if (_bind === undefined) {
    return "{\"kind\":\"opaque\",\"typeLabel\":\"\",\"value\":null}";
  } else {
    const _Some = _bind;
    const _val = _Some;
    return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix8hub__mbt10norn__core38norn__value__to__evaluated__value__obj(_val), false, 0, undefined);
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core35summarize__norn__value__shape__json(reply_value_json) {
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(reply_value_json);
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    const _val = _Some;
    return _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__val(_val), "");
  }
}
function _M0FP37xmatrix8hub__mbt10norn__core16is__ident__start(c) {
  return _M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alpha(c) || c === 95;
}
function _M0FP37xmatrix8hub__mbt10norn__core31extract__action__bindings__json(source) {
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const len = source.length;
  let i = 0;
  while (true) {
    if ((i + 3 | 0) <= len) {
      let _tmp;
      if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(source, i, "let")) {
        let _tmp$2;
        if (i === 0) {
          _tmp$2 = true;
        } else {
          const _p = i - 1 | 0;
          _tmp$2 = !_M0FP37xmatrix8hub__mbt10norn__core14is__word__char(_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob());
        }
        _tmp = _tmp$2;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        let p = i + 3 | 0;
        const ws_start = p;
        while (true) {
          let _tmp$2;
          if (p < len) {
            const _p = p;
            _tmp$2 = _M0FP37xmatrix8hub__mbt10norn__core13is__js__space(_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob());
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
        if (p > ws_start) {
          let _tmp$3;
          if (p < len) {
            const _p = p;
            _tmp$3 = _M0FP37xmatrix8hub__mbt10norn__core16is__ident__start(_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob());
          } else {
            _tmp$3 = false;
          }
          _tmp$2 = _tmp$3;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          const name_start = p;
          p = p + 1 | 0;
          while (true) {
            let _tmp$3;
            if (p < len) {
              let _tmp$4;
              const _p = p;
              if (_M0FP37xmatrix8hub__mbt10norn__core14is__word__char(_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob())) {
                _tmp$4 = (p - name_start | 0) < 40;
              } else {
                _tmp$4 = false;
              }
              _tmp$3 = _tmp$4;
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
          const binding = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(source, name_start, p);
          let q = p;
          while (true) {
            let _tmp$3;
            if (q < len) {
              const _p = q;
              _tmp$3 = _M0FP37xmatrix8hub__mbt10norn__core13is__js__space(_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob());
            } else {
              _tmp$3 = false;
            }
            if (_tmp$3) {
              q = q + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          let _tmp$3;
          if (q < len) {
            const _p = q;
            _tmp$3 = (_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) === 58;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            q = q + 1 | 0;
            const type_start = q;
            while (true) {
              let _tmp$4;
              if (q < len) {
                const _p = q;
                _tmp$4 = (_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) !== 61;
              } else {
                _tmp$4 = false;
              }
              if (_tmp$4) {
                q = q + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (q > type_start) {
              p = q;
            }
          }
          while (true) {
            let _tmp$4;
            if (p < len) {
              const _p = p;
              _tmp$4 = _M0FP37xmatrix8hub__mbt10norn__core13is__js__space(_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob());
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
          if (p < len) {
            const _p = p;
            _tmp$4 = (_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) === 61;
          } else {
            _tmp$4 = false;
          }
          if (_tmp$4) {
            p = p + 1 | 0;
            while (true) {
              let _tmp$5;
              if (p < len) {
                const _p = p;
                _tmp$5 = _M0FP37xmatrix8hub__mbt10norn__core13is__js__space(_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob());
              } else {
                _tmp$5 = false;
              }
              if (_tmp$5) {
                p = p + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(source, p, "Actions.")) {
              p = p + 8 | 0;
              let verb_opt;
              let _tmp$5;
              if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(source, p, "read")) {
                let _tmp$6;
                if ((p + 4 | 0) === len) {
                  _tmp$6 = true;
                } else {
                  const _p = p + 4 | 0;
                  _tmp$6 = !_M0FP37xmatrix8hub__mbt10norn__core14is__word__char(_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob());
                }
                _tmp$5 = _tmp$6;
              } else {
                _tmp$5 = false;
              }
              if (_tmp$5) {
                p = p + 4 | 0;
                verb_opt = _M0FP37xmatrix8hub__mbt10norn__core31extract__action__bindings__jsonN6constrS7273;
              } else {
                let _tmp$6;
                if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(source, p, "prepare")) {
                  let _tmp$7;
                  if ((p + 7 | 0) === len) {
                    _tmp$7 = true;
                  } else {
                    const _p = p + 7 | 0;
                    _tmp$7 = !_M0FP37xmatrix8hub__mbt10norn__core14is__word__char(_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob());
                  }
                  _tmp$6 = _tmp$7;
                } else {
                  _tmp$6 = false;
                }
                if (_tmp$6) {
                  p = p + 7 | 0;
                  verb_opt = _M0FP37xmatrix8hub__mbt10norn__core31extract__action__bindings__jsonN6constrS7274;
                } else {
                  let _tmp$7;
                  if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(source, p, "perform")) {
                    let _tmp$8;
                    if ((p + 7 | 0) === len) {
                      _tmp$8 = true;
                    } else {
                      const _p = p + 7 | 0;
                      _tmp$8 = !_M0FP37xmatrix8hub__mbt10norn__core14is__word__char(_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob());
                    }
                    _tmp$7 = _tmp$8;
                  } else {
                    _tmp$7 = false;
                  }
                  if (_tmp$7) {
                    p = p + 7 | 0;
                    verb_opt = _M0FP37xmatrix8hub__mbt10norn__core31extract__action__bindings__jsonN6constrS7275;
                  } else {
                    verb_opt = undefined;
                  }
                }
              }
              if (verb_opt === undefined) {
              } else {
                const _Some = verb_opt;
                const _verb = _Some;
                const _bind = [];
                const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
                _M0MPB3Map3setGsRPC14json4JsonE(entry, "verb", new _M0DTPC14json4Json6String(_verb));
                _M0MPB3Map3setGsRPC14json4JsonE(entry, "binding", new _M0DTPC14json4Json6String(binding));
                _M0MPC15array5Array4pushGUssEE(out, new _M0DTPC14json4Json6Object(entry));
                i = p;
                continue;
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
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix8hub__mbt10norn__core23is__http__method__upper(s) {
  return s === "GET" || (s === "POST" || (s === "PUT" || (s === "PATCH" || s === "DELETE")));
}
function _M0FP37xmatrix8hub__mbt10norn__core34starts__with__method__colon__slash(s) {
  const len = s.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      const _p = i;
      _tmp = _M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alpha(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
function _M0FP37xmatrix8hub__mbt10norn__core27parse__repl__target__simple(raw_target) {
  const trimmed = _M0FP37xmatrix8hub__mbt10norn__core8js__trim(raw_target);
  const q_idx = _M0FP37xmatrix8hub__mbt10norn__core15index__of__char(trimmed, 63, 0);
  const head = q_idx >= 0 ? _M0FP37xmatrix8hub__mbt10norn__core8sub__str(trimmed, 0, q_idx) : trimmed;
  if (q_idx >= 0) {
    const raw_query = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(trimmed, q_idx + 1 | 0, trimmed.length);
    if (raw_query.length > 0) {
      let pos = 0;
      const qlen = raw_query.length;
      while (true) {
        if (pos < qlen) {
          const amp = _M0FP37xmatrix8hub__mbt10norn__core15index__of__char(raw_query, 38, pos);
          const part_end = amp >= 0 ? amp : qlen;
          const part = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(raw_query, pos, part_end);
          if (part.length > 0) {
            const eq = _M0FP37xmatrix8hub__mbt10norn__core15index__of__char(part, 61, 0);
            const key = eq >= 0 ? _M0FP37xmatrix8hub__mbt10norn__core8sub__str(part, 0, eq) : part;
            if (key.length === 0 || (key === "__proto__" || (key === "constructor" || key === "prototype"))) {
              return undefined;
            }
          }
          if (amp < 0) {
            break;
          }
          pos = amp + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  let cursor = head;
  let account = undefined;
  const colon = _M0FP37xmatrix8hub__mbt10norn__core15index__of__char(cursor, 58, 0);
  if (colon > 0) {
    const candidate = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(cursor, 0, colon);
    const rest = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(cursor, colon + 1 | 0, cursor.length);
    if (!_M0FP37xmatrix8hub__mbt10norn__core23is__http__method__upper(_M0FP37xmatrix8hub__mbt10norn__core12ascii__upper(candidate)) && (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(rest, 0, "/") || _M0FP37xmatrix8hub__mbt10norn__core34starts__with__method__colon__slash(rest))) {
      account = candidate;
      cursor = rest;
    }
  }
  let http_method = undefined;
  if (_M0FP37xmatrix8hub__mbt10norn__core34starts__with__method__colon__slash(cursor)) {
    const c2 = _M0FP37xmatrix8hub__mbt10norn__core15index__of__char(cursor, 58, 0);
    const m_raw = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(cursor, 0, c2);
    const upper = _M0FP37xmatrix8hub__mbt10norn__core12ascii__upper(m_raw);
    if (!_M0FP37xmatrix8hub__mbt10norn__core23is__http__method__upper(upper)) {
      return undefined;
    }
    http_method = upper;
    cursor = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(cursor, c2 + 1 | 0, cursor.length);
  }
  const _bind = account;
  let final_target;
  if (_bind === undefined) {
    final_target = cursor;
  } else {
    const _Some = _bind;
    const _acc = _Some;
    final_target = `${_acc}:${cursor}`;
  }
  return { _0: http_method, _1: final_target };
}
function _M0FP37xmatrix8hub__mbt10norn__core23is__modifier__key__char(c) {
  return _M0FP37xmatrix8hub__mbt10norn__core16is__ascii__alnum(c) || (c === 95 || (c === 46 || c === 45));
}
function _M0FP37xmatrix8hub__mbt10norn__core29parse__modifier__line__simple(line) {
  const trimmed = _M0FP37xmatrix8hub__mbt10norn__core8js__trim(line);
  if (trimmed.length === 0) {
    const _bind = [];
    return _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  }
  if (_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(trimmed, 0, "{") || _M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(trimmed, 0, "[")) {
    return undefined;
  }
  const _bind = [];
  const out = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const len = trimmed.length;
  let i = 0;
  while (true) {
    if (i < len) {
      while (true) {
        let _tmp;
        if (i < len) {
          const _p = i;
          _tmp = _M0FP37xmatrix8hub__mbt10norn__core13is__js__space(_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob());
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
          _tmp = _M0FP37xmatrix8hub__mbt10norn__core23is__modifier__key__char(_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob());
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
      const key = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(trimmed, key_start, i);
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
        return undefined;
      }
      if (key === "__proto__" || (key === "constructor" || key === "prototype") || _M0MPB3Map8containsGssE(out, key)) {
        return undefined;
      }
      i = i + 1 | 0;
      const val_sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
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
                _M0IPB13StringBuilderPB6Logger11write__char(val_sb, 10);
              } else {
                if (esc === 116) {
                  _M0IPB13StringBuilderPB6Logger11write__char(val_sb, 9);
                } else {
                  const _p$4 = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(trimmed, i, i + 1 | 0);
                  val_sb.val = `${val_sb.val}${_p$4}`;
                }
              }
            } else {
              const _p$3 = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(trimmed, i, i + 1 | 0);
              val_sb.val = `${val_sb.val}${_p$3}`;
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
          return undefined;
        }
        i = i + 1 | 0;
        let _tmp$4;
        if (i < len) {
          const _p$2 = i;
          _tmp$4 = !_M0FP37xmatrix8hub__mbt10norn__core13is__js__space(_p$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_p$2) : $oob());
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          return undefined;
        }
      } else {
        const val_start = i;
        while (true) {
          let _tmp$3;
          if (i < len) {
            const _p = i;
            _tmp$3 = !_M0FP37xmatrix8hub__mbt10norn__core13is__js__space(_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob());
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
        const _p = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(trimmed, val_start, i);
        val_sb.val = `${val_sb.val}${_p}`;
      }
      _M0MPB3Map3setGssE(out, key, val_sb.val);
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt10norn__core27read__record__string__field(input, key) {
  _L: {
    if (input === undefined) {
      break _L;
    } else {
      const _Some = input;
      const _x = _Some;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _m = _Object._0;
        if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_m, "type"), _M0FP37xmatrix8hub__mbt10norn__core27read__record__string__fieldN6constrS7349)) {
          const _bind = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(_m, "fields");
          if (_bind === undefined) {
            return undefined;
          } else {
            const _Some$2 = _bind;
            const _fields = _Some$2;
            _L$2: {
              const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(_fields, key);
              if (_bind$2 === undefined) {
                break _L$2;
              } else {
                const _Some$3 = _bind$2;
                const _x$2 = _Some$3;
                if (_x$2.$tag === 6) {
                  const _Object$2 = _x$2;
                  const _fm = _Object$2._0;
                  if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_fm, "type"), _M0FP37xmatrix8hub__mbt10norn__core27read__record__string__fieldN6constrS7350)) {
                    const trimmed = _M0FP37xmatrix8hub__mbt10norn__core8js__trim(_M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_fm, "value"), ""));
                    return trimmed.length > 0 ? trimmed : undefined;
                  } else {
                    return undefined;
                  }
                } else {
                  break _L$2;
                }
              }
            }
            return undefined;
          }
        } else {
          return undefined;
        }
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__json(request_json, app_name, has_binding, binding) {
  let req;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt10norn__core16parse__json__opt(request_json);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          req = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return "";
  }
  const _bind = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(req, "action");
  let action;
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    action = _Some;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__str(req, "verb");
  let verb;
  if (_bind$2 === undefined) {
    return "";
  } else {
    const _Some = _bind$2;
    const _v = _Some;
    if (_v === "read" || (_v === "prepare" || _v === "perform")) {
      verb = _v;
    } else {
      return "";
    }
  }
  const app_id = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(action, "app"), "");
  const action_name = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(action, "name"), "");
  const input_val = _M0MPB3Map3getGsRPC14json4JsonE(action, "input");
  const raw_target = _M0FP37xmatrix8hub__mbt10norn__core27read__record__string__field(input_val, "target");
  const raw_text = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix8hub__mbt10norn__core27read__record__string__field(input_val, "text"), "");
  let http_method = undefined;
  let target = raw_target;
  if (raw_target === undefined) {
  } else {
    const _Some = raw_target;
    const _rt = _Some;
    const _bind$3 = _M0FP37xmatrix8hub__mbt10norn__core27parse__repl__target__simple(_rt);
    if (_bind$3 === undefined) {
      target = _rt;
    } else {
      const _Some$2 = _bind$3;
      const _x = _Some$2;
      const _m_opt = _x._0;
      const _t_str = _x._1;
      http_method = _m_opt;
      target = _t_str;
    }
  }
  const _bind$3 = http_method;
  if (_bind$3 === undefined) {
    if (action_name === "api_read") {
      http_method = _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__jsonN6constrS7368;
    } else {
      if (action_name === "graphql_read") {
        http_method = _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__jsonN6constrS7369;
      } else {
        if (action_name === "graphql_plan" || action_name === "graphql_write") {
          http_method = _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__jsonN6constrS7370;
        } else {
          if (action_name === "mcp_read") {
            http_method = _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__jsonN6constrS7371;
          } else {
            if (action_name === "mcp_write") {
              http_method = _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__jsonN6constrS7372;
            }
          }
        }
      }
    }
  }
  let select_opt = undefined;
  let intent_opt = undefined;
  const lines = _M0FP37xmatrix8hub__mbt10norn__core18split__lines__crlf(raw_text);
  let first_line;
  if (lines.len > 0) {
    if (0 >= lines.len) {
      $panic();
    }
    first_line = _M0FP37xmatrix8hub__mbt10norn__core8js__trim(lines.buf[0]);
  } else {
    first_line = "";
  }
  if (first_line.length > 0 && (!_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(first_line, 0, "{") && !_M0FP37xmatrix8hub__mbt10norn__core16starts__with__at(first_line, 0, "["))) {
    const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core29parse__modifier__line__simple(first_line);
    if (_bind$4 === undefined) {
    } else {
      const _Some = _bind$4;
      const _mods = _Some;
      const _bind$5 = _M0MPB3Map3getGssE(_mods, "select");
      if (_bind$5 === undefined) {
      } else {
        const _Some$2 = _bind$5;
        const _s = _Some$2;
        if (_s.length > 0) {
          select_opt = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(_s, 0, 160);
        }
      }
      const _bind$6 = _M0MPB3Map3getGssE(_mods, "intent");
      if (_bind$6 === undefined) {
      } else {
        const _Some$2 = _bind$6;
        const _s = _Some$2;
        if (_s.length > 0) {
          intent_opt = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(_s, 0, 160);
        }
      }
    }
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt10norn__core11j__get__obj(req, "reply");
  let shape_opt;
  if (_bind$4 === undefined) {
    shape_opt = undefined;
  } else {
    const _Some = _bind$4;
    const _rm = _Some;
    if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix8hub__mbt10norn__core11j__get__str(_rm, "tag"), _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__jsonN6constrS7373)) {
      const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(_rm, "value");
      if (_bind$5 === undefined) {
        shape_opt = undefined;
      } else {
        const _Some$2 = _bind$5;
        const _rv = _Some$2;
        shape_opt = _M0FP37xmatrix8hub__mbt10norn__core34summarize__norn__value__shape__val(_rv);
      }
    } else {
      shape_opt = undefined;
    }
  }
  const _bind$5 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "appId", new _M0DTPC14json4Json6String(app_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "appName", new _M0DTPC14json4Json6String(app_name));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "action", new _M0DTPC14json4Json6String(action_name));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "verb", new _M0DTPC14json4Json6String(verb));
  if (has_binding && binding.length > 0) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "binding", new _M0DTPC14json4Json6String(binding));
  }
  const _bind$6 = http_method;
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _hm = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "method", new _M0DTPC14json4Json6String(_hm));
  }
  const _bind$7 = target;
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _t = _Some;
    const _p = _M0FP37xmatrix8hub__mbt10norn__core8sub__str(_t, 0, 200);
    _M0MPB3Map3setGsRPC14json4JsonE(out, "target", new _M0DTPC14json4Json6String(_p));
  }
  const _bind$8 = select_opt;
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "select", new _M0DTPC14json4Json6String(_s));
  }
  const _bind$9 = intent_opt;
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "intent", new _M0DTPC14json4Json6String(_s));
  }
  if (shape_opt === undefined) {
  } else {
    const _Some = shape_opt;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "shape", new _M0DTPC14json4Json6String(_s));
  }
  if (verb === "read") {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "private", _M0DTPC14json4Json4True__);
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
export { _M0FP37xmatrix8hub__mbt10norn__core45resolve__request__bindings__from__trace__json as resolveRequestBindingsFromTraceJson, _M0FP37xmatrix8hub__mbt10norn__core29project__program__trace__json as projectProgramTraceJson, _M0FP37xmatrix8hub__mbt10norn__core44project__program__trace__and__bindings__json as projectProgramTraceAndBindingsJson, _M0FP37xmatrix8hub__mbt10norn__core25plan__sample__value__json as planSampleValueJson, _M0FP37xmatrix8hub__mbt10norn__core28plan__request__answers__json as planRequestAnswersJson, _M0FP37xmatrix8hub__mbt10norn__core24plan__stream__text__json as planStreamTextJson, _M0FP37xmatrix8hub__mbt10norn__core24plan__waits__begun__json as planWaitsBegunJson, _M0FP37xmatrix8hub__mbt10norn__core27plan__rounds__handled__json as planRoundsHandledJson, _M0FP37xmatrix8hub__mbt10norn__core22plan__same__flow__json as planSameFlowJson, _M0FP37xmatrix8hub__mbt10norn__core18plan__pass__budget as planPassBudget, _M0FP37xmatrix8hub__mbt10norn__core25plan__classify__end__json as planClassifyEndJson, _M0FP37xmatrix8hub__mbt10norn__core29plan__build__wait__step__json as planBuildWaitStepJson, _M0FP37xmatrix8hub__mbt10norn__core28plan__build__ask__step__json as planBuildAskStepJson, _M0FP37xmatrix8hub__mbt10norn__core30plan__find__loop__return__json as planFindLoopReturnJson, _M0FP37xmatrix8hub__mbt10norn__core27plan__group__outcomes__json as planGroupOutcomesJson, _M0FP37xmatrix8hub__mbt10norn__core40build__connector__event__manifests__json as buildConnectorEventManifestsJson, _M0FP37xmatrix8hub__mbt10norn__core29norn__action__statement__json as nornActionStatementJson, _M0FP37xmatrix8hub__mbt10norn__core33extract__gmail__event__data__json as extractGmailEventDataJson, _M0FP37xmatrix8hub__mbt10norn__core21norn__github__library as nornGithubLibrary, _M0FP37xmatrix8hub__mbt10norn__core20norn__gmail__library as nornGmailLibrary, _M0FP37xmatrix8hub__mbt10norn__core16norn__x__library as nornXLibrary, _M0FP37xmatrix8hub__mbt10norn__core34norn__app__store__connect__library as nornAppStoreConnectLibrary, _M0FP37xmatrix8hub__mbt10norn__core21norn__host__interface as nornHostInterface, _M0FP37xmatrix8hub__mbt10norn__core30reserved__norn__library__names as reservedNornLibraryNames, _M0FP37xmatrix8hub__mbt10norn__core19norn__block__source as nornBlockSource, _M0FP37xmatrix8hub__mbt10norn__core33finalize__norn__lib__blocks__json as finalizeNornLibBlocksJson, _M0FP37xmatrix8hub__mbt10norn__core34finalize__norn__fact__blocks__json as finalizeNornFactBlocksJson, _M0FP37xmatrix8hub__mbt10norn__core33finalize__norn__run__blocks__json as finalizeNornRunBlocksJson, _M0FP37xmatrix8hub__mbt10norn__core24norn__programs__in__json as nornProgramsInJson, _M0FP37xmatrix8hub__mbt10norn__core22page__facts__key__json as pageFactsKeyJson, _M0FP37xmatrix8hub__mbt10norn__core31collect__space__libraries__json as collectSpaceLibrariesJson, _M0FP37xmatrix8hub__mbt10norn__core32collect__ast__module__refs__json as collectAstModuleRefsJson, _M0FP37xmatrix8hub__mbt10norn__core33resolve__program__libraries__json as resolveProgramLibrariesJson, _M0FP37xmatrix8hub__mbt10norn__core20is__instance__holder as isInstanceHolder, _M0FP37xmatrix8hub__mbt10norn__core17is__agent__holder as isAgentHolder, _M0FP37xmatrix8hub__mbt10norn__core18is__person__holder as isPersonHolder, _M0FP37xmatrix8hub__mbt10norn__core26norn__request__words__json as nornRequestWordsJson, _M0FP37xmatrix8hub__mbt10norn__core26norn__action__answer__json as nornActionAnswerJson, _M0FP37xmatrix8hub__mbt10norn__core23norn__app__refusal__str as nornAppRefusalStr, _M0FP37xmatrix8hub__mbt10norn__core24summon__conditions__json as summonConditionsJson, _M0FP37xmatrix8hub__mbt10norn__core20norn__delivery__json as nornDeliveryJson, _M0FP37xmatrix8hub__mbt10norn__core25norn__request__card__json as nornRequestCardJson, _M0FP37xmatrix8hub__mbt10norn__core29norn__asking__otherwise__json as nornAskingOtherwiseJson, _M0FP37xmatrix8hub__mbt10norn__core24norn__person__body__json as nornPersonBodyJson, _M0FP37xmatrix8hub__mbt10norn__core31format__norn__reply__value__str as formatNornReplyValueStr, _M0FP37xmatrix8hub__mbt10norn__core31format__norn__reply__text__json as formatNornReplyTextJson, _M0FP37xmatrix8hub__mbt10norn__core24norn__outcome__text__str as nornOutcomeTextStr, _M0FP37xmatrix8hub__mbt10norn__core31norn__request__resolution__json as nornRequestResolutionJson, _M0FP37xmatrix8hub__mbt10norn__core34extract__body__bullet__lines__json as extractBodyBulletLinesJson, _M0FP37xmatrix8hub__mbt10norn__core27norn__question__build__json as nornQuestionBuildJson, _M0FP37xmatrix8hub__mbt10norn__core37norn__harness__question__prompt__json as nornHarnessQuestionPromptJson, _M0FP37xmatrix8hub__mbt10norn__core36norn__harness__question__build__json as nornHarnessQuestionBuildJson, _M0FP37xmatrix8hub__mbt10norn__core20norn__end__body__str as nornEndBodyStr, _M0FP37xmatrix8hub__mbt10norn__core25norn__end__delivery__json as nornEndDeliveryJson, _M0FP37xmatrix8hub__mbt10norn__core18plain__result__str as plainResultStr, _M0FP37xmatrix8hub__mbt10norn__core21norn__page__end__json as nornPageEndJson, _M0FP37xmatrix8hub__mbt10norn__core24delegation__refusal__str as delegationRefusalStr, _M0FP37xmatrix8hub__mbt10norn__core33compact__norn__seen__events__json as compactNornSeenEventsJson, _M0FP37xmatrix8hub__mbt10norn__core32norn__step__plan__branches__json as nornStepPlanBranchesJson, _M0FP37xmatrix8hub__mbt10norn__core40norn__step__extract__v2__carryover__json as nornStepExtractV2CarryoverJson, _M0FP37xmatrix8hub__mbt10norn__core29norn__step__abandoned__reason as nornStepAbandonedReason, _M0FP37xmatrix8hub__mbt10norn__core22is__norn__stream__json as isNornStreamJson, _M0FP37xmatrix8hub__mbt10norn__core29matches__events__stream__json as matchesEventsStreamJson, _M0FP37xmatrix8hub__mbt10norn__core29matches__github__stream__json as matchesGithubStreamJson, _M0FP37xmatrix8hub__mbt10norn__core26matches__app__stream__json as matchesAppStreamJson, _M0FP37xmatrix8hub__mbt10norn__core39norn__value__to__evaluated__value__json as nornValueToEvaluatedValueJson, _M0FP37xmatrix8hub__mbt10norn__core35summarize__norn__value__shape__json as summarizeNornValueShapeJson, _M0FP37xmatrix8hub__mbt10norn__core31extract__action__bindings__json as extractActionBindingsJson, _M0FP37xmatrix8hub__mbt10norn__core35extract__app__request__effect__json as extractAppRequestEffectJson }
//# sourceMappingURL=norn_core.js.map
