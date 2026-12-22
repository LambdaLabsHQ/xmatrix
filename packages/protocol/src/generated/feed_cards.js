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
function _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords(param0, param1) {
  this.en = param0;
  this.zh = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor(param0, param1, param2, param3) {
  this.en = param0;
  this.zh = param1;
  this.tone = param2;
  this.note = param3;
}
function _M0DTPC16option6OptionGdE4None() {}
_M0DTPC16option6OptionGdE4None.prototype.$tag = 0;
var _M0DTPC16option6OptionGdE4None__ = new _M0DTPC16option6OptionGdE4None();
function _M0DTPC16option6OptionGdE4Some(param0) {
  this._0 = param0;
}
_M0DTPC16option6OptionGdE4Some.prototype.$tag = 1;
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
function _M0TPB5EntryGsbE(param0, param1, param2, param3, param4, param5) {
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
function _M0DTPB6ResultGRPC14json4JsonuE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonuE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRPC14json4JsonuE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonuE2Ok.prototype.$tag = 1;
function _M0TP37xmatrix13protocol__mbt11feed__cards15MbtWakeDecision(param0, param1, param2) {
  this.terminal = param0;
  this.lastWokeAt = param1;
  this.pendingWakeSince = param2;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItem(param0, param1, param2, param3, param4) {
  this.channelId = param0;
  this.name = param1;
  this.summary = param2;
  this.kind = param3;
  this.at = param4;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedItem(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.pageId = param0;
  this.title = param1;
  this.revision = param2;
  this.summary = param3;
  this.resultKind = param4;
  this.resultText = param5;
  this.blockId = param6;
  this.blockTitle = param7;
  this.at = param8;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItemE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedFact(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.version = param0;
  this.spaceId = param1;
  this.scope = param2;
  this.updatedAt = param3;
  this.lastWokeAt = param4;
  this.pendingWakeSince = param5;
  this.latest = param6;
  this.items = param7;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItemE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedItemE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedFact(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.version = param0;
  this.spaceId = param1;
  this.scope = param2;
  this.updatedAt = param3;
  this.lastWokeAt = param4;
  this.pendingWakeSince = param5;
  this.latest = param6;
  this.items = param7;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedItemE(param0, param1, param2) {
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
function _M0TP37xmatrix13protocol__mbt11feed__cards12MbtBlockFold(param0, param1, param2, param3) {
  this.defaultCollapsed = param0;
  this.kind = param1;
  this.summary = param2;
  this.updatedAt = param3;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpaceFlowMergeResult(param0, param1, param2, param3, param4) {
  this.body = param0;
  this.fold = param1;
  this.terminal = param2;
  this.unchanged = param3;
  this.fact = param4;
}
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpacePageMergeResult(param0, param1, param2, param3, param4) {
  this.body = param0;
  this.fold = param1;
  this.terminal = param2;
  this.unchanged = param3;
  this.fact = param4;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpaceFlowFlushResult(param0, param1, param2, param3, param4, param5) {
  this.body = param0;
  this.hasMetadata = param1;
  this.fold = param2;
  this.terminal = param3;
  this.unchanged = param4;
  this.fact = param5;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpacePageFlushResult(param0, param1, param2, param3, param4, param5) {
  this.body = param0;
  this.hasMetadata = param1;
  this.fold = param2;
  this.terminal = param3;
  this.unchanged = param4;
  this.fact = param5;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards16MbtEventCardLink(param0, param1) {
  this.url = param0;
  this.label = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards12MbtEventCard(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.tone = param0;
  this.provider = param1;
  this.title = param2;
  this.value = param3;
  this.note = param4;
  this.excerpt = param5;
  this.meta = param6;
  this.link = param7;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards21ExtractedMarkdownLinkE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards21ExtractedMarkdownLink(param0, param1, param2, param3) {
  this.start = param0;
  this.end = param1;
  this.label = param2;
  this.url = param3;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards21ParsedLinkedEventLine(param0, param1, param2, param3, param4, param5) {
  this.title = param0;
  this.source = param1;
  this.url = param2;
  this.details = param3;
  this.fact_key = param4;
  this.fact_rank = param5;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards15MbtFactIdentity(param0, param1) {
  this.factKey = param0;
  this.factRank = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards20MbtAppStoreCardInput(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13) {
  this.kind = param0;
  this.app = param1;
  this.previous = param2;
  this.next = param3;
  this.url = param4;
  this.feedbackKind = param5;
  this.feedbackId = param6;
  this.build = param7;
  this.device = param8;
  this.os = param9;
  this.comment = param10;
  this.screenshotCount = param11;
  this.productKind = param12;
  this.productId = param13;
}
function _M0TPB9ArrayViewGsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfo(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12) {
  this.id = param0;
  this.model = param1;
  this.aliases = param2;
  this.displayName = param3;
  this.description = param4;
  this.hidden = param5;
  this.isDefault = param6;
  this.defaultReasoningEffort = param7;
  this.supportedReasoningEfforts = param8;
  this.inputModalities = param9;
  this.supportsPersonality = param10;
  this.upgrade = param11;
  this.quotaScopes = param12;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards18MbtReasoningEffortE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards18MbtReasoningEffort(param0, param1) {
  this.reasoningEffort = param0;
  this.description = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards18MbtReasoningEffortE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards15MbtAgentCommandE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards15MbtAgentCommand(param0, param1, param2, param3, param4, param5) {
  this.token = param0;
  this.label = param1;
  this.description = param2;
  this.mode = param3;
  this.argumentSource = param4;
  this.freeform = param5;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards15MbtAgentCommandE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards19MbtHarnessParameterE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards25MbtHarnessParameterChoiceE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards25MbtHarnessParameterChoice(param0, param1, param2) {
  this.value = param0;
  this.label = param1;
  this.description = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards25MbtHarnessParameterChoiceE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards19MbtHarnessParameter(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.id = param0;
  this.label = param1;
  this.description = param2;
  this.category = param3;
  this.kind = param4;
  this.options = param5;
  this.choices = param6;
  this.currentValue = param7;
  this.notice = param8;
  this.aliasOf = param9;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards19MbtHarnessParameterE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards15MbtWorkspaceRef(param0, param1) {
  this.machineId = param0;
  this.canonicalCwd = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards15MbtRuntimeIssue(param0, param1) {
  this.kind = param0;
  this.sinceMillis = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards16MbtRuntimeNotice(param0, param1) {
  this.severity = param0;
  this.sinceMillis = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards17MbtRuntimeWaiting(param0, param1, param2, param3, param4) {
  this.kind = param0;
  this.label = param1;
  this.count = param2;
  this.details = param3;
  this.sinceMillis = param4;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards15MbtRuntimeState(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10) {
  this.status = param0;
  this.source = param1;
  this.activeChannelId = param2;
  this.activeMessageId = param3;
  this.activeThreadId = param4;
  this.activeTurnId = param5;
  this.startedAtMillis = param6;
  this.updatedAtMillis = param7;
  this.waiting = param8;
  this.issue = param9;
  this.notice = param10;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards13MbtGoalStatus(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10) {
  this.active = param0;
  this.objective = param1;
  this.status = param2;
  this.updatedAt = param3;
  this.reason = param4;
  this.nextAction = param5;
  this.tokensUsed = param6;
  this.timeUsedSeconds = param7;
  this.iterationCount = param8;
  this.contextUsed = param9;
  this.toolCallCount = param10;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards13MbtStatusChip(param0, param1, param2, param3, param4, param5, param6) {
  this.id = param0;
  this.label = param1;
  this.value = param2;
  this.source = param3;
  this.percent = param4;
  this.resetAt = param5;
  this.parameterKind = param6;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards18MbtLlmQuotaCredits(param0, param1, param2) {
  this.balance = param0;
  this.currency = param1;
  this.unlimited = param2;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards23MbtLlmQuotaResetCredits(param0, param1) {
  this.availableCount = param0;
  this.nextExpiresAt = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards18MbtLlmQuotaAccount(param0, param1, param2, param3) {
  this.allowed = param0;
  this.windowless = param1;
  this.credits = param2;
  this.resetCredits = param3;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards16MbtLlmQuotaUsageE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards16MbtLlmQuotaUsage(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.label = param0;
  this.window = param1;
  this.used = param2;
  this.limit = param3;
  this.remaining = param4;
  this.percent = param5;
  this.resetAt = param6;
  this.scope = param7;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards16MbtLlmQuotaUsageE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards11MbtLlmUsage(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14, param15, param16, param17) {
  this.inputTokens = param0;
  this.outputTokens = param1;
  this.totalTokens = param2;
  this.contextUsedTokens = param3;
  this.contextWindowTokens = param4;
  this.contextUsagePercent = param5;
  this.quotaSource = param6;
  this.quotaState = param7;
  this.quotaObservedAt = param8;
  this.quotaUsages = param9;
  this.scopedQuotaUsages = param10;
  this.quotaAccount = param11;
  this.cachedInputTokens = param12;
  this.cacheCreationInputTokens = param13;
  this.cacheReadInputTokens = param14;
  this.reasoningTokens = param15;
  this.toolCallCount = param16;
  this.costUsd = param17;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards20MbtAgentPresentation(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14, param15, param16, param17, param18, param19, param20, param21, param22) {
  this.clientVersion = param0;
  this.hostName = param1;
  this.workspace = param2;
  this.workspaceName = param3;
  this.runWorktreeBaseRef = param4;
  this.gitBranch = param5;
  this.capabilities = param6;
  this.goal = param7;
  this.model = param8;
  this.models = param9;
  this.modelsObservedAt = param10;
  this.effort = param11;
  this.pendingModel = param12;
  this.pendingEffort = param13;
  this.commands = param14;
  this.parameters = param15;
  this.parametersObservedAt = param16;
  this.statusChips = param17;
  this.usage = param18;
  this.activity = param19;
  this.files = param20;
  this.intent = param21;
  this.runtimeState = param22;
}
function _M0TP37xmatrix13protocol__mbt11feed__cards27MbtAgentMessagePresentation(param0, param1, param2, param3, param4) {
  this.goal = param0;
  this.gitBranch = param1;
  this.model = param2;
  this.effort = param3;
  this.statusChips = param4;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS483GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4nextN6constrS484GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4IterN6constrS495GUsRPC14json4JsonEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1258 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1259 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1260 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1261 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1262 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1263 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1264 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1265 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1266 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1267 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1268 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1269 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1270 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1271 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1272 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1273 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1274 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1275 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1276 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1277 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1278 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1279 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1280 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1281 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1282 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1283 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1284 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1285 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1286 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1287 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1288 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1289 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1290 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1291 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1292 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1293 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1294 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1295 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1296 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1297 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1298 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1299 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1300 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1301 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1302 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1303 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1304 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1305 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1306 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1307 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1308 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1309 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1310 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1311 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1312 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1313 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1314 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1315 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1316 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1317 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1318 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS1258, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1259, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1260, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1261, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1262, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1263, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1264, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1265, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1266, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1267, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1268, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1269, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1270, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1271, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1272, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1273, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1274, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1275, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1276, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1277, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1278, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1279, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1280, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1281, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1282, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1283, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1284, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1285, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1286, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1287, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1288, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1289, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1290, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1291, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1292, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1293, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1294, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1295, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1296, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1297, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1298, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1299, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1300, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1301, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1302, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1303, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1304, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1305, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1306, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1307, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1308, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1309, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1310, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1311, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1312, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1313, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1314, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1315, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1316, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1317, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1318];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS1484 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS1765 = 0n;
var _M0FP37xmatrix13protocol__mbt11feed__cards17js__sentinel__key = "\u0000$xm";
var _M0FP37xmatrix13protocol__mbt11feed__cards32space__flow__feed__metadata__key = "xmatrixSpaceFlowFeed";
var _M0FP37xmatrix13protocol__mbt11feed__cards32space__page__feed__metadata__key = "xmatrixSpacePageFeed";
var _M0FP37xmatrix13protocol__mbt11feed__cards34space__flow__feed__message__prefix = "app:xmatrix:source:space-flows:";
var _M0FP37xmatrix13protocol__mbt11feed__cards34space__page__feed__message__prefix = "app:xmatrix:source:space-pages:";
var _M0FP37xmatrix13protocol__mbt11feed__cards42legacy__space__flow__feed__message__prefix = "app:xmatrix:space-flows:";
var _M0FP37xmatrix13protocol__mbt11feed__cards22parameter__tag__prefix = "parameter:";
var _M0FP37xmatrix13protocol__mbt11feed__cards22synthetic__model__name = "<synthetic>";
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3150 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Submitted; waiting for App Review", "已提交，等待 App Store 审核");
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3151 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3150;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3152 = new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Waiting for review", "等待审核", "plain", _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3151);
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3153 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3152;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3154 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("App Review started", "App Store 已开始审核");
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3155 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3154;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3156 = new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("In review", "审核中", "plain", _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3155);
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3157 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3156;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3158 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Withdrawn by developer", "开发者主动撤回");
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3159 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3158;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3160 = new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Withdrawn from review", "已撤回审核", "plain", _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3159);
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3161 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3160;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3162 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Run review_messages to read Apple's feedback", "可用 review_messages 查看拒审原因");
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3163 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3162;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3164 = new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("App Review rejected", "审核被拒", "bad", _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3163);
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3165 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3164;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3166 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Listing rejected; the build can stay. Run review_messages to read why", "商品信息被拒，构建包可保留；可用 review_messages 查看原因");
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3167 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3166;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3168 = new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Metadata rejected", "元数据被拒", "bad", _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3167);
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3169 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3168;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3170 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Apple refused the build; upload a new one", "苹果拒绝了该构建包，请重新上传");
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3171 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3170;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3172 = new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Invalid binary", "构建包无效", "bad", _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3171);
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3173 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3172;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3174 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Waiting for you to release it", "已过审，等待手动发布");
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3175 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3174;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3176 = new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Approved · ready to release", "审核通过 · 待手动发布", "good", _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3175);
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3177 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3176;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3178 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Apple will release it on its scheduled date", "已过审，苹果将按预定时间发布");
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3179 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3178;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3180 = new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Approved · scheduled release", "审核通过 · 待定时发布", "good", _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3179);
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3181 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3180;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3182 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Approved; being published to the App Store", "已过审，正在发布到 App Store");
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3183 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3182;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3184 = new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Processing for distribution", "发布处理中", "good", _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3183);
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3185 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3184;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3186 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Waiting for export compliance answers", "等待完成出口合规声明");
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3187 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3186;
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3188 = new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Export compliance needed", "待填写出口合规", "bad", _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3187);
var _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3189 = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6recordS3188;
var _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6recordS3191 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Ready to attach to an App Store version", "已可关联到 App Store 版本");
var _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6constrS3192 = _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6recordS3191;
var _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6recordS3193 = new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Build processed", "构建已处理完成", "good", _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6constrS3192);
var _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6constrS3194 = _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6recordS3193;
var _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6recordS3195 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Apple could not process the upload; read the reason in App Store Connect", "苹果无法处理该构建，请在 App Store Connect 查看原因");
var _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6constrS3196 = _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6recordS3195;
var _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6recordS3197 = new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Build upload failed", "构建上传失败", "bad", _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6constrS3196);
var _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6constrS3198 = _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6recordS3197;
var _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3445 = 10;
var _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3446 = 20;
var _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3447 = 30;
var _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3448 = 30;
var _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3449 = 35;
var _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3450 = 40;
var _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3451 = 50;
var _M0FP37xmatrix13protocol__mbt11feed__cards25parameter__tag__rule__forN5tupleS4203 = { _0: "fast", _1: "Fast" };
var _M0FP37xmatrix13protocol__mbt11feed__cards25parameter__tag__rule__forN6constrS4204 = _M0FP37xmatrix13protocol__mbt11feed__cards25parameter__tag__rule__forN5tupleS4203;
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FPC28internal7strconv17parse__scientificN8exp__numS1356 = 0n;
var _M0FP37xmatrix13protocol__mbt11feed__cards15open__in__labelN6recordS3064 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Open link", "打开链接");
var _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6constrS3215 = "App Store Connect";
var _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3216 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("TestFlight", "TestFlight");
var _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6constrS3217 = "appstoreconnect";
var _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3218 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("TestFlight crash report", "收到 TestFlight 崩溃报告");
var _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3219 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("TestFlight screenshot feedback", "收到 TestFlight 截图反馈");
var _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6constrS3220 = "appstoreconnect";
var _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3221 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("App Store version", "App Store 版本");
var _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3222 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Build upload", "构建上传");
var _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3223 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("TestFlight external build", "TestFlight 外部测试");
var _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3224 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("Subscription", "订阅商品");
var _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3225 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("In-app purchase", "内购商品");
var _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3226 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords("In-app purchase", "内购商品");
var _M0FP37xmatrix13protocol__mbt11feed__cards23parse__asc__product__idN6prefixS3629 = "Apple product id:";
var _M0FP37xmatrix13protocol__mbt11feed__cards28clean__runtime__waiting__valN6constrS4281 = 4;
var _M0FP37xmatrix13protocol__mbt11feed__cards20clean__commands__valN6constrS3942 = true;
var _M0FP37xmatrix13protocol__mbt11feed__cards20clean__commands__valN6constrS3943 = false;
var _M0FP37xmatrix13protocol__mbt11feed__cards16clean__goal__valN6constrS4486 = true;
var _M0FP37xmatrix13protocol__mbt11feed__cards16clean__goal__valN6constrS4487 = false;
var _M0FP37xmatrix13protocol__mbt11feed__cards31parse__llm__quota__account__valN6constrS4562 = true;
var _M0FP37xmatrix13protocol__mbt11feed__cards31parse__llm__quota__account__valN6constrS4563 = true;
var _M0FP37xmatrix13protocol__mbt11feed__cards31parse__llm__quota__account__valN6constrS4564 = false;
var _M0FP37xmatrix13protocol__mbt11feed__cards31parse__llm__quota__account__valN6constrS4565 = true;
var _M0FP37xmatrix13protocol__mbt11feed__cards17clean__usage__valN6constrS4677 = true;
var _M0FP37xmatrix13protocol__mbt11feed__cards17clean__usage__valN6constrS4678 = "provider_api";
var _M0FP37xmatrix13protocol__mbt11feed__cards17clean__usage__valN6constrS4679 = "unknown";
var _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3787 = true;
var _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3788 = true;
var _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3789 = false;
var _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3790 = true;
var _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3791 = false;
var _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3792 = true;
var _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3793 = false;
var _M0FP37xmatrix13protocol__mbt11feed__cards19clean__percent__valN6constrS4209 = new _M0DTPC16option6OptionGdE4Some(0);
var _M0FP37xmatrix13protocol__mbt11feed__cards19clean__percent__valN6constrS4210 = new _M0DTPC16option6OptionGdE4Some(100);
var _M0FP37xmatrix13protocol__mbt11feed__cards34sanitize__presentation__from__jsonN6constrS5124 = 64;
var _M0FP37xmatrix13protocol__mbt11feed__cards29has__provider__quota__readingN6constrS4747 = "provider_api";
var _M0FP37xmatrix13protocol__mbt11feed__cards29has__provider__quota__readingN6constrS4748 = true;
var _M0FP37xmatrix13protocol__mbt11feed__cards42merge__agent__instance__presentation__jsonN6constrS5304 = 64;
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix13protocol__mbt11feed__cards21ExtractedMarkdownLinkEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix13protocol__mbt11feed__cards21ExtractedMarkdownLinkEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(dst, dst_offset, src, src_offset, blit_len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPC14byte4Byte7to__hexN14to__hex__digitS446(i) {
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
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS446((b / 16 | 0) & 255));
  if (16 === 0) {
    $panic();
  }
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS446((b % 16 | 0) & 255));
  const _p = _self;
  return _p.val;
}
function _M0IP016_24default__implPB2Eq10not__equalGOsE(x, y) {
  return !_M0IPC16option6OptionPB2Eq5equalGsE(x, y);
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
    self.size_hint = _M0MPB4Iter4nextN6constrS484GUsRPC14json4JsonEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS483GUsRPC14json4JsonEE;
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
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS495GUsRPC14json4JsonEE;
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
function _M0MPC15array5Array8capacityGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array7reallocGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(self, new_cap);
}
function _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(self, self.len + 1 | 0);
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
function _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(array) {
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
function _M0MPB3Map3setGsiE(self, key, value) {
  _M0MPB3Map15set__with__hashGsiE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPC14json4JsonE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS1356, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS1484;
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
    return _M0FPC14json12checked__mulN6constrS1765;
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
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(_vec, value$2);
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
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(vec, value);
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
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(cache, "\n");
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
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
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
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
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
function _M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(c) {
  return c === 32 || (c >= 9 && c <= 13 || (c === 160 || (c === 5760 || (c >= 8192 && c <= 8202 || (c === 8232 || (c === 8233 || (c === 8239 || (c === 8287 || (c === 12288 || c === 65279)))))))));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(s, start, end) {
  const len = s.length;
  const a = start < 0 ? 0 : start > len ? len : start;
  const b = end < a ? a : end > len ? len : end;
  return a === 0 && b === len ? s : s.substring(a, b);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
      _tmp = _M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(s, start, end);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards15trim__start__js(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(s, start, len);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards13trim__end__js(s) {
  const len = s.length;
  let end = len;
  while (true) {
    let _tmp;
    if (end > 0) {
      const _tmp$2 = end - 1 | 0;
      _tmp = _M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(s, 0, end);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards23collapse__ws__and__trim(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let in_ws = true;
  let has_any = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const cu = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(cu)) {
        in_ws = true;
      } else {
        if (in_ws && has_any) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
        }
        in_ws = false;
        has_any = true;
        const _p = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__text(s, limit) {
  const trimmed = _M0FP37xmatrix13protocol__mbt11feed__cards23collapse__ws__and__trim(s);
  return trimmed.length === 0 ? undefined : trimmed.length <= limit ? trimmed : `${_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(trimmed, 0, limit - 1 | 0)}…`;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(v, limit) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        return _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__text(_s, limit);
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards16iso__field__json(v) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        const t = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_s);
        return t.length > 0 ? t : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards14is__leap__year(y) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards15days__in__month(y, m) {
  return m === 2 ? (_M0FP37xmatrix13protocol__mbt11feed__cards14is__leap__year(y) ? 29 : 28) : m === 4 || (m === 6 || (m === 9 || m === 11)) ? 30 : 31;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards17days__from__civil(year, month, day) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards17civil__from__days(z_in) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards20parse__fixed__digits(s, pos, count) {
  if ((pos + count | 0) > s.length) {
    return undefined;
  }
  let acc = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < count) {
      const _tmp$2 = pos + i | 0;
      const c = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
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
function _M0FP37xmatrix13protocol__mbt11feed__cards14parse__iso__ms(raw) {
  const s = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(raw);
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
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__fixed__digits(s, pos, year_digits);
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
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__fixed__digits(s, pos, 2);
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
      const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__fixed__digits(s, pos, 2);
      let _tmp$4;
      if (_bind$3 === undefined) {
        return _M0DTPC16option6OptionGdE4None__;
      } else {
        const _Some = _bind$3;
        _tmp$4 = _Some;
      }
      day = _tmp$4;
      if (day < 1 || day > _M0FP37xmatrix13protocol__mbt11feed__cards15days__in__month(year, month)) {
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
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__fixed__digits(s, pos, 2);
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
    const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__fixed__digits(s, pos, 2);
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
      const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__fixed__digits(s, pos, 2);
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
          if (pos < len) {
            const _tmp$9 = pos;
            const c = _tmp$9 >>> 0 < s.length ? s.charCodeAt(_tmp$9) : $oob();
            if (c >= 48 && c <= 57) {
              pos = pos + 1 | 0;
            } else {
              break;
            }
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
          const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__fixed__digits(s, pos, 2);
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
            const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__fixed__digits(s, pos, 2);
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
              const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__fixed__digits(s, pos, 2);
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
  const days = _M0FP37xmatrix13protocol__mbt11feed__cards17days__from__civil(year, month, day);
  const day_ms = (days + 0) * 86400000;
  const time_ms = ((Math.imul(((Math.imul(hour, 3600) | 0) + (Math.imul(minute, 60) | 0) | 0) + second | 0, 1000) | 0) + millis | 0) + 0;
  const total_ms = day_ms + time_ms - (offset_minutes + 0) * 60000;
  return Math.abs(total_ms) > 8.64e+15 ? _M0DTPC16option6OptionGdE4None__ : new _M0DTPC16option6OptionGdE4Some(total_ms);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards8pad__int(n, width) {
  const raw = _M0MPC13int3Int18to__string_2einner(n, 10);
  if (raw.length >= width) {
    return raw;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = raw.length;
  while (true) {
    const i = _tmp;
    if (i < width) {
      _M0IPB13StringBuilderPB6Logger11write__char(buf, 48);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  buf.val = `${buf.val}${raw}`;
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards15format__iso__ms(ms) {
  const days_f = _M0MPC16double6Double5floor(ms / 86400000);
  const rem = _M0MPC16double6Double7to__int(ms - days_f * 86400000);
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards17civil__from__days(_M0MPC16double6Double7to__int(days_f));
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
  const year_str = _year < 0 ? `-${_M0FP37xmatrix13protocol__mbt11feed__cards8pad__int(-_year | 0, 6)}` : _year > 9999 ? `+${_M0FP37xmatrix13protocol__mbt11feed__cards8pad__int(_year, 6)}` : _M0FP37xmatrix13protocol__mbt11feed__cards8pad__int(_year, 4);
  return `${year_str}-${_M0FP37xmatrix13protocol__mbt11feed__cards8pad__int(_month, 2)}-${_M0FP37xmatrix13protocol__mbt11feed__cards8pad__int(_day, 2)}T${_M0FP37xmatrix13protocol__mbt11feed__cards8pad__int(hour, 2)}:${_M0FP37xmatrix13protocol__mbt11feed__cards8pad__int(minute, 2)}:${_M0FP37xmatrix13protocol__mbt11feed__cards8pad__int(second, 2)}.${_M0FP37xmatrix13protocol__mbt11feed__cards8pad__int(millis, 3)}Z`;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards15j__is__sentinel(j) {
  if (j.$tag === 6) {
    const _Object = j;
    const _m = _Object._0;
    return _m.size === 1 && _M0MPB3Map8containsGsRPC14json4JsonE(_m, _M0FP37xmatrix13protocol__mbt11feed__cards17js__sentinel__key);
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards12j__is__undef(j) {
  if (j.$tag === 6) {
    const _Object = j;
    const _m = _Object._0;
    if (_m.size === 1) {
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, _M0FP37xmatrix13protocol__mbt11feed__cards17js__sentinel__key);
      if (_bind === undefined) {
        return false;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _tag = _String._0;
          return _tag === "u";
        } else {
          return false;
        }
      }
    } else {
      return false;
    }
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(j) {
  if (j.$tag === 6) {
    const _Object = j;
    const _m = _Object._0;
    return _M0FP37xmatrix13protocol__mbt11feed__cards15j__is__sentinel(j) ? undefined : _m;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, key) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    return _M0FP37xmatrix13protocol__mbt11feed__cards12j__is__undef(_v) ? undefined : _v;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(raw) {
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
  _L$2: {
    if (parsed.$tag === 1) {
      const _Ok = parsed;
      const _x = _Ok._0;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _wrapper = _Object._0;
        const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_wrapper, "v");
        if (_bind === undefined) {
          return undefined;
        } else {
          const _Some = _bind;
          const _v = _Some;
          return _M0FP37xmatrix13protocol__mbt11feed__cards12j__is__undef(_v) ? undefined : _v;
        }
      } else {
        break _L$2;
      }
    } else {
      break _L$2;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards30space__flow__feed__message__id(channelId) {
  return `${_M0FP37xmatrix13protocol__mbt11feed__cards34space__flow__feed__message__prefix}${_M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(channelId)}`;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards30space__page__feed__message__id(channelId) {
  return `${_M0FP37xmatrix13protocol__mbt11feed__cards34space__page__feed__message__prefix}${_M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(channelId)}`;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards38legacy__space__flow__feed__message__id(channelId) {
  return `${_M0FP37xmatrix13protocol__mbt11feed__cards42legacy__space__flow__feed__message__prefix}${_M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(channelId)}`;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards33allows__space__flow__fanout__edge(sourceChannelId, sourceChannelMode, sourceIsSubscriber, targetChannelId) {
  const _p = "open";
  if (!(sourceChannelMode === _p)) {
    return false;
  }
  if (sourceChannelId.length === 0 || targetChannelId.length === 0) {
    return false;
  }
  if (sourceChannelId === targetChannelId) {
    return false;
  }
  if (sourceIsSubscriber) {
    return false;
  }
  return true;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards23wake__cooldown__elapsed(last_woke_at, at, cooldown_ms) {
  const effective = !(cooldown_ms !== cooldown_ms || (cooldown_ms > _M0FPB18double__max__value || cooldown_ms < _M0FPB18double__min__value)) && cooldown_ms > 0 ? cooldown_ms : 0;
  if (effective === 0) {
    return true;
  }
  let last_str;
  if (last_woke_at === undefined) {
    return true;
  } else {
    const _Some = last_woke_at;
    const _s = _Some;
    if (_s.length > 0) {
      last_str = _s;
    } else {
      return true;
    }
  }
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards14parse__iso__ms(last_str);
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards14parse__iso__ms(at);
  if (_bind.$tag === 1) {
    const _Some = _bind;
    const _last_ms = _Some._0;
    if (_bind$2.$tag === 1) {
      const _Some$2 = _bind$2;
      const _now_ms = _Some$2._0;
      return _now_ms - _last_ms >= effective;
    } else {
      return true;
    }
  } else {
    return true;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards25decide__space__feed__wake(previousLastWokeAt, previousPendingWakeSince, at, urgent, cooldownMs) {
  if (urgent || _M0FP37xmatrix13protocol__mbt11feed__cards23wake__cooldown__elapsed(previousLastWokeAt, at, cooldownMs)) {
    return new _M0TP37xmatrix13protocol__mbt11feed__cards15MbtWakeDecision(true, at, undefined);
  } else {
    let kept_last;
    if (previousLastWokeAt === undefined) {
      kept_last = undefined;
    } else {
      const _Some = previousLastWokeAt;
      const _s = _Some;
      kept_last = _s.length > 0 ? _s : undefined;
    }
    let pending;
    if (previousPendingWakeSince === undefined) {
      pending = at;
    } else {
      const _Some = previousPendingWakeSince;
      pending = _Some;
    }
    return new _M0TP37xmatrix13protocol__mbt11feed__cards15MbtWakeDecision(false, kept_last, pending);
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards22is__page__result__kind(s) {
  return s === "shipped" || (s === "decided" || (s === "problem" || (s === "fixed" || s === "number")));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards17clone__flow__item(item) {
  return new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItem(item.channelId, item.name, item.summary, item.kind, item.at);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards17clone__page__item(item) {
  return new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedItem(item.pageId, item.title, item.revision, item.summary, item.resultKind, item.resultText, item.blockId, item.blockTitle, item.at);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards29parse__flow__feed__item__json(v) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(v);
  let raw;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    raw = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "channelId"), 200);
  let channel_id;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    channel_id = _Some;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "name"), 200);
  let name;
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    name = _Some;
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards16iso__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "at"));
  let at;
  if (_bind$4 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$4;
    at = _Some;
  }
  let kind;
  _L: {
    _L$2: {
      const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "kind");
      if (_bind$5 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$5;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _k = _String._0;
          if (_k === "created" || (_k === "summary" || _k === "renamed")) {
            kind = _k;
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
  const summary = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "summary"), 400);
  return new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItem(channel_id, name, summary, kind, at);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards22is__safe__pos__integer(n) {
  return !(n !== n || (n > _M0FPB18double__max__value || n < _M0FPB18double__min__value)) && (n >= 1 && (n <= 9007199254740991 && _M0MPC16double6Double5floor(n) === n));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards37build__page__feed__item__from__fields(page_id, title, revision, summary_raw, result_kind_raw, result_text_raw, block_id_raw, block_title_raw, at) {
  const summary = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(summary_raw, 400);
  let result_kind;
  _L: {
    _L$2: {
      if (result_kind_raw === undefined) {
        break _L$2;
      } else {
        const _Some = result_kind_raw;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _rk = _String._0;
          result_kind = _M0FP37xmatrix13protocol__mbt11feed__cards22is__page__result__kind(_rk) ? _rk : undefined;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    result_kind = undefined;
  }
  const result_text = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(result_text_raw, 260);
  const block_id = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(block_id_raw, 200);
  const block_title = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(block_title_raw, 200);
  return new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedItem(page_id, title, revision, summary, result_kind, result_text, block_id, block_title, at);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards29parse__page__feed__item__json(v) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(v);
  let raw;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    raw = _Some;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "pageId"), 200);
  let page_id;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    page_id = _Some;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "title"), 200);
  let title;
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    title = _Some;
  }
  let revision;
  _L: {
    _L$2: {
      const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "revision");
      if (_bind$4 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$4;
        const _x = _Some;
        if (_x.$tag === 3) {
          const _Number = _x;
          const _n = _Number._0;
          if (_M0FP37xmatrix13protocol__mbt11feed__cards22is__safe__pos__integer(_n)) {
            revision = _n;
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
  const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards16iso__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "at"));
  let at;
  if (_bind$4 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$4;
    at = _Some;
  }
  return _M0FP37xmatrix13protocol__mbt11feed__cards37build__page__feed__item__from__fields(page_id, title, revision, _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "summary"), _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "resultKind"), _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "resultText"), _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "blockId"), _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "blockTitle"), at);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards35parse__flow__feed__fact__from__json(root_val) {
  let root;
  if (root_val === undefined) {
    return undefined;
  } else {
    const _Some = root_val;
    const _v = _Some;
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_v);
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind;
      root = _Some$2;
    }
  }
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(root, _M0FP37xmatrix13protocol__mbt11feed__cards32space__flow__feed__metadata__key);
  let raw;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_v);
    if (_bind$2 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$2;
      raw = _Some$2;
    }
  }
  _L: {
    _L$2: {
      const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "version");
      const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "scope");
      if (_bind$2 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 3) {
          const _Number = _x;
          const _ver = _Number._0;
          if (_bind$3 === undefined) {
            break _L$2;
          } else {
            const _Some$2 = _bind$3;
            const _x$2 = _Some$2;
            if (_x$2.$tag === 4) {
              const _String = _x$2;
              const _sc = _String._0;
              let _tmp;
              if (_ver !== 1) {
                _tmp = true;
              } else {
                const _p = "open";
                _tmp = !(_sc === _p);
              }
              if (_tmp) {
                return undefined;
              }
            } else {
              break _L$2;
            }
          }
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return undefined;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "spaceId"), 200);
  let space_id;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    space_id = _Some;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards16iso__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "updatedAt"));
  let updated_at;
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    updated_at = _Some;
  }
  const last_woke_at = _M0FP37xmatrix13protocol__mbt11feed__cards16iso__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "lastWokeAt"));
  const pending_wake_since = _M0FP37xmatrix13protocol__mbt11feed__cards16iso__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "pendingWakeSince"));
  const items = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItemE([], 0);
  const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "items");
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
          const el = _bind$6[_];
          if (items.len >= 12) {
            break;
          }
          const _bind$7 = _M0FP37xmatrix13protocol__mbt11feed__cards29parse__flow__feed__item__json(el);
          if (_bind$7 === undefined) {
          } else {
            const _Some$2 = _bind$7;
            const _item = _Some$2;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(items, _item);
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "latest");
  let parsed_latest;
  if (_bind$5 === undefined) {
    parsed_latest = undefined;
  } else {
    const _Some = _bind$5;
    const _lv = _Some;
    parsed_latest = _M0FP37xmatrix13protocol__mbt11feed__cards29parse__flow__feed__item__json(_lv);
  }
  let latest;
  if (parsed_latest === undefined) {
    if (items.len > 0) {
      if (0 >= items.len) {
        $panic();
      }
      latest = _M0FP37xmatrix13protocol__mbt11feed__cards17clone__flow__item(items.buf[0]);
    } else {
      latest = undefined;
    }
  } else {
    const _Some = parsed_latest;
    const _l = _Some;
    latest = _l;
  }
  return new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedFact(1, space_id, "open", updated_at, last_woke_at, pending_wake_since, latest, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItemE(items.buf, 0, items.len)));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards35parse__page__feed__fact__from__json(root_val) {
  let root;
  if (root_val === undefined) {
    return undefined;
  } else {
    const _Some = root_val;
    const _v = _Some;
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_v);
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind;
      root = _Some$2;
    }
  }
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(root, _M0FP37xmatrix13protocol__mbt11feed__cards32space__page__feed__metadata__key);
  let raw;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_v);
    if (_bind$2 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$2;
      raw = _Some$2;
    }
  }
  _L: {
    _L$2: {
      const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "version");
      const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "scope");
      if (_bind$2 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 3) {
          const _Number = _x;
          const _ver = _Number._0;
          if (_bind$3 === undefined) {
            break _L$2;
          } else {
            const _Some$2 = _bind$3;
            const _x$2 = _Some$2;
            if (_x$2.$tag === 4) {
              const _String = _x$2;
              const _sc = _String._0;
              let _tmp;
              if (_ver !== 1) {
                _tmp = true;
              } else {
                const _p = "open";
                _tmp = !(_sc === _p);
              }
              if (_tmp) {
                return undefined;
              }
            } else {
              break _L$2;
            }
          }
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return undefined;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "spaceId"), 200);
  let space_id;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    space_id = _Some;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards16iso__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "updatedAt"));
  let updated_at;
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    updated_at = _Some;
  }
  const last_woke_at = _M0FP37xmatrix13protocol__mbt11feed__cards16iso__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "lastWokeAt"));
  const pending_wake_since = _M0FP37xmatrix13protocol__mbt11feed__cards16iso__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "pendingWakeSince"));
  const items = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedItemE([], 0);
  const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "items");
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
          const el = _bind$6[_];
          if (items.len >= 12) {
            break;
          }
          const _bind$7 = _M0FP37xmatrix13protocol__mbt11feed__cards29parse__page__feed__item__json(el);
          if (_bind$7 === undefined) {
          } else {
            const _Some$2 = _bind$7;
            const _item = _Some$2;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(items, _item);
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(raw, "latest");
  let parsed_latest;
  if (_bind$5 === undefined) {
    parsed_latest = undefined;
  } else {
    const _Some = _bind$5;
    const _lv = _Some;
    parsed_latest = _M0FP37xmatrix13protocol__mbt11feed__cards29parse__page__feed__item__json(_lv);
  }
  let latest;
  if (parsed_latest === undefined) {
    if (items.len > 0) {
      if (0 >= items.len) {
        $panic();
      }
      latest = _M0FP37xmatrix13protocol__mbt11feed__cards17clone__page__item(items.buf[0]);
    } else {
      latest = undefined;
    }
  } else {
    const _Some = parsed_latest;
    const _l = _Some;
    latest = _l;
  }
  return new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedFact(1, space_id, "open", updated_at, last_woke_at, pending_wake_since, latest, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedItemE(items.buf, 0, items.len)));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards33space__flow__feed__fact__of__json(metadataJson) {
  return _M0FP37xmatrix13protocol__mbt11feed__cards35parse__flow__feed__fact__from__json(_M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(metadataJson));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards33space__page__feed__fact__of__json(metadataJson) {
  return _M0FP37xmatrix13protocol__mbt11feed__cards35parse__page__feed__fact__from__json(_M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(metadataJson));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards39is__space__live__source__metadata__json(metadataJson) {
  const root = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(metadataJson);
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards35parse__flow__feed__fact__from__json(root);
  if (_bind === undefined) {
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards35parse__page__feed__fact__from__json(root);
    return !(_bind$2 === undefined);
  } else {
    return true;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards31format__space__flow__feed__line(item) {
  const label = `channel:${item.channelId}（${item.name}）`;
  const _bind = item.summary;
  if (_bind === undefined) {
    return item.kind === "created" ? `${label}（新建 Flow）` : label;
  } else {
    const _Some = _bind;
    const _s = _Some;
    return _s.length > 0 ? `${label} — ${_s}` : item.kind === "created" ? `${label}（新建 Flow）` : label;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards31format__space__page__feed__line(item) {
  const _bind = item.blockId;
  let pref;
  if (_bind === undefined) {
    pref = `page:${item.pageId}`;
  } else {
    const _Some = _bind;
    const _bid = _Some;
    pref = _bid.length > 0 ? `page:${item.pageId}#${_bid}` : `page:${item.pageId}`;
  }
  const _bind$2 = item.blockTitle;
  let heading;
  if (_bind$2 === undefined) {
    heading = item.title;
  } else {
    const _Some = _bind$2;
    const _bt = _Some;
    heading = _bt.length > 0 ? `${item.title} › ${_bt}` : item.title;
  }
  const rev_str = _M0MPC15int645Int6418to__string_2einner($i64_trunc_f64(item.revision), 10);
  const label = `${pref}（${heading} · r${rev_str}）`;
  const _bind$3 = item.resultKind;
  let tag;
  if (_bind$3 === undefined) {
    tag = "";
  } else {
    const _Some = _bind$3;
    const _rk = _Some;
    tag = _rk.length > 0 ? `[${_rk}] ` : "";
  }
  const _bind$4 = item.resultText;
  let detail;
  if (_bind$4 === undefined) {
    detail = item.summary;
  } else {
    const _Some = _bind$4;
    const _rt = _Some;
    detail = _rt.length > 0 ? _rt : item.summary;
  }
  if (detail === undefined) {
    return label;
  } else {
    const _Some = detail;
    const _d = _Some;
    return _d.length > 0 ? `${label} — ${tag}${_d}` : label;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards30space__flow__feed__block__fold(fact) {
  const _bind = fact.latest;
  let latest_opt;
  if (_bind === undefined) {
    if (fact.items.length > 0) {
      const _tmp = fact.items;
      latest_opt = 0 >>> 0 < _tmp.length ? _tmp[0] : $oob();
    } else {
      latest_opt = undefined;
    }
  } else {
    const _Some = _bind;
    const _l = _Some;
    latest_opt = _l;
  }
  if (latest_opt === undefined) {
    return new _M0TP37xmatrix13protocol__mbt11feed__cards12MbtBlockFold(true, "source", "Space Flows · 实时监听公开 Flow 动态（暂无更新）", fact.updatedAt);
  } else {
    const _Some = latest_opt;
    const _latest = _Some;
    const _bind$2 = _latest.summary;
    let detail;
    if (_bind$2 === undefined) {
      detail = _latest.kind === "created" ? `${_latest.name}（新建）` : _latest.name;
    } else {
      const _Some$2 = _bind$2;
      const _s = _Some$2;
      detail = _s.length > 0 ? `${_latest.name} — ${_s}` : _latest.kind === "created" ? `${_latest.name}（新建）` : _latest.name;
    }
    const raw_summary = `Space Flows · ${detail}（${_M0MPC13int3Int18to__string_2einner(fact.items.length, 10)} 条动态）`;
    const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__text(raw_summary, 160);
    let summary;
    if (_bind$3 === undefined) {
      summary = "Space Flows · 实时动态源";
    } else {
      const _Some$2 = _bind$3;
      summary = _Some$2;
    }
    return new _M0TP37xmatrix13protocol__mbt11feed__cards12MbtBlockFold(true, "source", summary, fact.updatedAt);
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards30space__page__feed__block__fold(fact) {
  const _bind = fact.latest;
  let latest_opt;
  if (_bind === undefined) {
    if (fact.items.length > 0) {
      const _tmp = fact.items;
      latest_opt = 0 >>> 0 < _tmp.length ? _tmp[0] : $oob();
    } else {
      latest_opt = undefined;
    }
  } else {
    const _Some = _bind;
    const _l = _Some;
    latest_opt = _l;
  }
  if (latest_opt === undefined) {
    return new _M0TP37xmatrix13protocol__mbt11feed__cards12MbtBlockFold(true, "source", "Space Pages · 实时监听公开 Memory 动态（暂无更新）", fact.updatedAt);
  } else {
    const _Some = latest_opt;
    const _latest = _Some;
    const _bind$2 = _latest.resultText;
    let detail;
    if (_bind$2 === undefined) {
      const _bind$3 = _latest.summary;
      if (_bind$3 === undefined) {
        detail = _latest.title;
      } else {
        const _Some$2 = _bind$3;
        const _s = _Some$2;
        detail = _s.length > 0 ? `${_latest.title} — ${_s}` : _latest.title;
      }
    } else {
      const _Some$2 = _bind$2;
      const _rt = _Some$2;
      if (_rt.length > 0) {
        const _bind$3 = _latest.resultKind;
        let rk_tag;
        if (_bind$3 === undefined) {
          rk_tag = "";
        } else {
          const _Some$3 = _bind$3;
          const _rk = _Some$3;
          rk_tag = _rk.length > 0 ? `[${_rk}] ` : "";
        }
        detail = `${_latest.title} — ${rk_tag}${_rt}`;
      } else {
        const _bind$3 = _latest.summary;
        if (_bind$3 === undefined) {
          detail = _latest.title;
        } else {
          const _Some$3 = _bind$3;
          const _s = _Some$3;
          detail = _s.length > 0 ? `${_latest.title} — ${_s}` : _latest.title;
        }
      }
    }
    const raw_summary = `Space Pages · ${detail}（${_M0MPC13int3Int18to__string_2einner(fact.items.length, 10)} 条动态）`;
    const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__text(raw_summary, 160);
    let summary;
    if (_bind$3 === undefined) {
      summary = "Space Pages · 实时动态源";
    } else {
      const _Some$2 = _bind$3;
      summary = _Some$2;
    }
    return new _M0TP37xmatrix13protocol__mbt11feed__cards12MbtBlockFold(true, "source", summary, fact.updatedAt);
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards31format__space__flow__feed__body(fact) {
  if (fact.items.length === 0) {
    return "Space Flows 实时推送已开启（监听本 Space 所有公开 Flow 的新建与摘要更新）。";
  }
  const _bind = fact.latest;
  let latest;
  if (_bind === undefined) {
    const _tmp = fact.items;
    latest = 0 >>> 0 < _tmp.length ? _tmp[0] : $oob();
  } else {
    const _Some = _bind;
    latest = _Some;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _p = "Space Flows 实时推送 · 最新：";
  buf.val = `${buf.val}${_p}`;
  const _p$2 = _M0FP37xmatrix13protocol__mbt11feed__cards31format__space__flow__feed__line(latest);
  buf.val = `${buf.val}${_p$2}`;
  const _bind$2 = fact.items;
  const _bind$3 = _bind$2.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const item = _bind$2[_];
      const _p$3 = "\n- ";
      buf.val = `${buf.val}${_p$3}`;
      const _p$4 = _M0FP37xmatrix13protocol__mbt11feed__cards31format__space__flow__feed__line(item);
      buf.val = `${buf.val}${_p$4}`;
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards31format__space__page__feed__body(fact) {
  if (fact.items.length === 0) {
    return "Space Pages 实时推送已开启（监听本 Space 所有公开 Memory 页面的摘要与结果更新）。";
  }
  const _bind = fact.latest;
  let latest;
  if (_bind === undefined) {
    const _tmp = fact.items;
    latest = 0 >>> 0 < _tmp.length ? _tmp[0] : $oob();
  } else {
    const _Some = _bind;
    latest = _Some;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _p = "Space Pages 实时推送 · 最新：";
  buf.val = `${buf.val}${_p}`;
  const _p$2 = _M0FP37xmatrix13protocol__mbt11feed__cards31format__space__page__feed__line(latest);
  buf.val = `${buf.val}${_p$2}`;
  const _bind$2 = fact.items;
  const _bind$3 = _bind$2.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const item = _bind$2[_];
      const _p$3 = "\n- ";
      buf.val = `${buf.val}${_p$3}`;
      const _p$4 = _M0FP37xmatrix13protocol__mbt11feed__cards31format__space__page__feed__line(item);
      buf.val = `${buf.val}${_p$4}`;
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards33normalize__flow__item__from__json(m) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "channelId");
  let raw_cid;
  if (_bind === undefined) {
    raw_cid = "";
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      raw_cid = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_s);
    } else {
      raw_cid = "";
    }
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "name"), 200);
  let name;
  if (_bind$2 === undefined) {
    name = raw_cid;
  } else {
    const _Some = _bind$2;
    name = _Some;
  }
  const summary = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "summary"), 400);
  const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "kind");
  let kind;
  if (_bind$3 === undefined) {
    kind = "summary";
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      kind = _String._0;
    } else {
      kind = "summary";
    }
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "at");
  let at;
  if (_bind$4 === undefined) {
    at = "";
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      at = _String._0;
    } else {
      at = "";
    }
  }
  return new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItem(raw_cid, name, summary, kind, at);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards33normalize__page__item__from__json(m) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "pageId");
  let raw_pid;
  if (_bind === undefined) {
    raw_pid = "";
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      raw_pid = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_s);
    } else {
      raw_pid = "";
    }
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards20compact__field__json(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "title"), 200);
  let title;
  if (_bind$2 === undefined) {
    title = raw_pid;
  } else {
    const _Some = _bind$2;
    title = _Some;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "revision");
  let revision;
  if (_bind$3 === undefined) {
    revision = 1;
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      revision = _Number._0;
    } else {
      revision = 1;
    }
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "at");
  let at;
  if (_bind$4 === undefined) {
    at = "";
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      at = _String._0;
    } else {
      at = "";
    }
  }
  return _M0FP37xmatrix13protocol__mbt11feed__cards37build__page__feed__item__from__fields(raw_pid, title, revision, _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "summary"), _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "resultKind"), _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "resultText"), _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "blockId"), _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(m, "blockTitle"), at);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards20same__flow__incoming(prior, incoming) {
  if (prior.name === incoming.name) {
    let _tmp;
    const _p = prior.summary;
    let _tmp$2;
    if (_p === undefined) {
      _tmp$2 = "";
    } else {
      const _p$2 = _p;
      _tmp$2 = _p$2;
    }
    const _tmp$3 = _tmp$2;
    const _p$2 = incoming.summary;
    let _tmp$4;
    if (_p$2 === undefined) {
      _tmp$4 = "";
    } else {
      const _p$3 = _p$2;
      _tmp$4 = _p$3;
    }
    if (_tmp$3 === _tmp$4) {
      _tmp = prior.kind === incoming.kind || incoming.kind === "created";
    } else {
      _tmp = false;
    }
    return _tmp;
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards27same__flow__snapshot__entry(prior, next) {
  if (prior.channelId === next.channelId) {
    let _tmp;
    if (prior.name === next.name) {
      const _p = prior.summary;
      let _tmp$2;
      if (_p === undefined) {
        _tmp$2 = "";
      } else {
        const _p$2 = _p;
        _tmp$2 = _p$2;
      }
      const _tmp$3 = _tmp$2;
      const _p$2 = next.summary;
      let _tmp$4;
      if (_p$2 === undefined) {
        _tmp$4 = "";
      } else {
        const _p$3 = _p$2;
        _tmp$4 = _p$3;
      }
      _tmp = _tmp$3 === _tmp$4;
    } else {
      _tmp = false;
    }
    return _tmp;
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards19same__page__content(prior, next) {
  if (prior.pageId === next.pageId) {
    let _tmp;
    if (prior.revision === next.revision) {
      let _tmp$2;
      if (prior.title === next.title) {
        let _tmp$3;
        const _p = prior.summary;
        let _tmp$4;
        if (_p === undefined) {
          _tmp$4 = "";
        } else {
          const _p$2 = _p;
          _tmp$4 = _p$2;
        }
        const _tmp$5 = _tmp$4;
        const _p$2 = next.summary;
        let _tmp$6;
        if (_p$2 === undefined) {
          _tmp$6 = "";
        } else {
          const _p$3 = _p$2;
          _tmp$6 = _p$3;
        }
        if (_tmp$5 === _tmp$6) {
          let _tmp$7;
          const _p$3 = prior.resultKind;
          let _tmp$8;
          if (_p$3 === undefined) {
            _tmp$8 = "";
          } else {
            const _p$4 = _p$3;
            _tmp$8 = _p$4;
          }
          const _tmp$9 = _tmp$8;
          const _p$4 = next.resultKind;
          let _tmp$10;
          if (_p$4 === undefined) {
            _tmp$10 = "";
          } else {
            const _p$5 = _p$4;
            _tmp$10 = _p$5;
          }
          if (_tmp$9 === _tmp$10) {
            const _p$5 = prior.resultText;
            let _tmp$11;
            if (_p$5 === undefined) {
              _tmp$11 = "";
            } else {
              const _p$6 = _p$5;
              _tmp$11 = _p$6;
            }
            const _tmp$12 = _tmp$11;
            const _p$6 = next.resultText;
            let _tmp$13;
            if (_p$6 === undefined) {
              _tmp$13 = "";
            } else {
              const _p$7 = _p$6;
              _tmp$13 = _p$7;
            }
            _tmp$7 = _tmp$12 === _tmp$13;
          } else {
            _tmp$7 = false;
          }
          _tmp$3 = _tmp$7;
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
    return _tmp;
  } else {
    return false;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards36merge__space__flow__feed__fact__json(existingMetadataJson, inputJson) {
  const previous = _M0FP37xmatrix13protocol__mbt11feed__cards33space__flow__feed__fact__of__json(existingMetadataJson);
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(inputJson);
  let input_map;
  if (_bind === undefined) {
    const _bind$2 = [];
    input_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_v);
    if (_bind$2 === undefined) {
      const _bind$3 = [];
      input_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
    } else {
      const _Some$2 = _bind$2;
      input_map = _Some$2;
    }
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(input_map, "spaceId");
  let space_id;
  if (_bind$2 === undefined) {
    space_id = "";
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      space_id = _String._0;
    } else {
      space_id = "";
    }
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(input_map, "at");
  let at;
  if (_bind$3 === undefined) {
    at = "";
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      at = _String._0;
    } else {
      at = "";
    }
  }
  let cooldown_ms;
  _L: {
    _L$2: {
      const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(input_map, "cooldownMs");
      if (_bind$4 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$4;
        const _x = _Some;
        if (_x.$tag === 3) {
          const _Number = _x;
          cooldown_ms = _Number._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    cooldown_ms = 180000;
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(input_map, "urgent");
  let explicit_urgent;
  if (_bind$4 === undefined) {
    explicit_urgent = false;
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    if (_x.$tag === 1) {
      explicit_urgent = true;
    } else {
      explicit_urgent = false;
    }
  }
  const existing_items = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItemE([], 0);
  if (previous === undefined) {
  } else {
    const _Some = previous;
    const _prev = _Some;
    const _bind$5 = _prev.items;
    const _bind$6 = _bind$5.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$6) {
        const it = _bind$5[_];
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(existing_items, it);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(input_map, "item");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _item_val = _Some;
    const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_item_val);
    if (_bind$6 === undefined) {
    } else {
      const _Some$2 = _bind$6;
      const _item_map = _Some$2;
      const incoming = _M0FP37xmatrix13protocol__mbt11feed__cards33normalize__flow__item__from__json(_item_map);
      const incoming_key = incoming.channelId;
      let prior_opt = undefined;
      const _bind$7 = existing_items.len;
      const _bind$8 = existing_items.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$7) {
          const entry = _bind$8[_];
          if (entry.channelId === incoming_key) {
            prior_opt = entry;
            break;
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind$9 = prior_opt;
      if (_bind$9 === undefined) {
      } else {
        const _Some$3 = _bind$9;
        const _prior = _Some$3;
        if (previous === undefined) {
        } else {
          const _Some$4 = previous;
          const _prev = _Some$4;
          if (_M0FP37xmatrix13protocol__mbt11feed__cards20same__flow__incoming(_prior, incoming)) {
            return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpaceFlowMergeResult(_M0FP37xmatrix13protocol__mbt11feed__cards31format__space__flow__feed__body(_prev), _M0FP37xmatrix13protocol__mbt11feed__cards30space__flow__feed__block__fold(_prev), false, true, _prev);
          }
        }
      }
      const merged = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItemE([incoming], 1);
      const _bind$10 = existing_items.len;
      const _bind$11 = existing_items.buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$10) {
          const entry = _bind$11[_];
          if (merged.len >= 12) {
            break;
          }
          const _p = entry.channelId;
          if (!(_p === incoming_key)) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(merged, entry);
          }
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let prev_last;
      if (previous === undefined) {
        prev_last = undefined;
      } else {
        const _Some$3 = previous;
        const _p = _Some$3;
        prev_last = _p.lastWokeAt;
      }
      let prev_pending;
      if (previous === undefined) {
        prev_pending = undefined;
      } else {
        const _Some$3 = previous;
        const _p = _Some$3;
        prev_pending = _p.pendingWakeSince;
      }
      const wake = _M0FP37xmatrix13protocol__mbt11feed__cards25decide__space__feed__wake(prev_last, prev_pending, at, explicit_urgent, cooldown_ms);
      const fact = new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedFact(1, space_id, "open", at, wake.lastWokeAt, wake.pendingWakeSince, _M0FP37xmatrix13protocol__mbt11feed__cards17clone__flow__item(incoming), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItemE(merged.buf, 0, merged.len)));
      return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpaceFlowMergeResult(_M0FP37xmatrix13protocol__mbt11feed__cards31format__space__flow__feed__body(fact), _M0FP37xmatrix13protocol__mbt11feed__cards30space__flow__feed__block__fold(fact), wake.terminal, false, fact);
    }
  }
  const seeded = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItemE([], 0);
  const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(input_map, "initialItems");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      const _bind$7 = _arr.len;
      const _bind$8 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$7) {
          const el = _bind$8[_];
          const _bind$9 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(el);
          if (_bind$9 === undefined) {
          } else {
            const _Some$2 = _bind$9;
            const _m = _Some$2;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(seeded, _M0FP37xmatrix13protocol__mbt11feed__cards33normalize__flow__item__from__json(_m));
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const deduped = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItemE([], 0);
  const _bind$7 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$7, 0, 0), undefined);
  const _bind$8 = existing_items.len;
  const _bind$9 = existing_items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$8) {
      const entry = _bind$9[_];
      if (deduped.len >= 12) {
        break;
      }
      const key = entry.channelId;
      if (key.length > 0 && !_M0MPB3Map8containsGsbE(seen, key)) {
        _M0MPB3Map3setGsbE(seen, key, true);
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(deduped, entry);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$10 = seeded.len;
  const _bind$11 = seeded.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$10) {
      const entry = _bind$11[_];
      if (deduped.len >= 12) {
        break;
      }
      const key = entry.channelId;
      if (key.length > 0 && !_M0MPB3Map8containsGsbE(seen, key)) {
        _M0MPB3Map3setGsbE(seen, key, true);
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(deduped, entry);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let unchanged;
  if (previous === undefined) {
    unchanged = false;
  } else {
    const _Some = previous;
    const _prev = _Some;
    if (_prev.items.length === deduped.len) {
      let all_same = true;
      let _tmp$3 = 0;
      while (true) {
        const i = _tmp$3;
        if (i < deduped.len) {
          const _tmp$4 = _prev.items;
          const _tmp$5 = i >>> 0 < _tmp$4.length ? _tmp$4[i] : $oob();
          if (i < 0 || i >= deduped.len) {
            $panic();
          }
          if (!_M0FP37xmatrix13protocol__mbt11feed__cards27same__flow__snapshot__entry(_tmp$5, deduped.buf[i])) {
            all_same = false;
            break;
          }
          _tmp$3 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      unchanged = all_same;
    } else {
      unchanged = false;
    }
  }
  const terminal = deduped.len > 0 && !unchanged;
  let last_woke_at;
  if (terminal) {
    last_woke_at = at;
  } else {
    if (previous === undefined) {
      last_woke_at = undefined;
    } else {
      const _Some = previous;
      const _p = _Some;
      last_woke_at = _p.lastWokeAt;
    }
  }
  let pending_wake_since;
  if (terminal) {
    pending_wake_since = undefined;
  } else {
    if (previous === undefined) {
      pending_wake_since = undefined;
    } else {
      const _Some = previous;
      const _p = _Some;
      pending_wake_since = _p.pendingWakeSince;
    }
  }
  let updated_at;
  if (previous === undefined) {
    updated_at = at;
  } else {
    const _Some = previous;
    const _p = _Some;
    updated_at = _p.updatedAt;
  }
  let latest;
  if (deduped.len > 0) {
    if (0 >= deduped.len) {
      $panic();
    }
    latest = _M0FP37xmatrix13protocol__mbt11feed__cards17clone__flow__item(deduped.buf[0]);
  } else {
    latest = undefined;
  }
  const fact = new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedFact(1, space_id, "open", updated_at, last_woke_at, pending_wake_since, latest, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedItemE(deduped.buf, 0, deduped.len)));
  return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpaceFlowMergeResult(_M0FP37xmatrix13protocol__mbt11feed__cards31format__space__flow__feed__body(fact), _M0FP37xmatrix13protocol__mbt11feed__cards30space__flow__feed__block__fold(fact), terminal, unchanged, fact);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards36merge__space__page__feed__fact__json(existingMetadataJson, inputJson) {
  const previous = _M0FP37xmatrix13protocol__mbt11feed__cards33space__page__feed__fact__of__json(existingMetadataJson);
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(inputJson);
  let input_map;
  if (_bind === undefined) {
    const _bind$2 = [];
    input_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    const _v = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_v);
    if (_bind$2 === undefined) {
      const _bind$3 = [];
      input_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
    } else {
      const _Some$2 = _bind$2;
      input_map = _Some$2;
    }
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(input_map, "spaceId");
  let space_id;
  if (_bind$2 === undefined) {
    space_id = "";
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      space_id = _String._0;
    } else {
      space_id = "";
    }
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(input_map, "at");
  let at;
  if (_bind$3 === undefined) {
    at = "";
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      at = _String._0;
    } else {
      at = "";
    }
  }
  let cooldown_ms;
  _L: {
    _L$2: {
      const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(input_map, "cooldownMs");
      if (_bind$4 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$4;
        const _x = _Some;
        if (_x.$tag === 3) {
          const _Number = _x;
          cooldown_ms = _Number._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    cooldown_ms = 180000;
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(input_map, "urgent");
  let explicit_urgent;
  if (_bind$4 === undefined) {
    explicit_urgent = false;
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    if (_x.$tag === 1) {
      explicit_urgent = true;
    } else {
      explicit_urgent = false;
    }
  }
  const existing_items = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedItemE([], 0);
  if (previous === undefined) {
  } else {
    const _Some = previous;
    const _prev = _Some;
    const _bind$5 = _prev.items;
    const _bind$6 = _bind$5.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$6) {
        const it = _bind$5[_];
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(existing_items, it);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(input_map, "item");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _item_val = _Some;
    const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_item_val);
    if (_bind$6 === undefined) {
    } else {
      const _Some$2 = _bind$6;
      const _item_map = _Some$2;
      const incoming = _M0FP37xmatrix13protocol__mbt11feed__cards33normalize__page__item__from__json(_item_map);
      const incoming_key = incoming.pageId;
      let prior_opt = undefined;
      const _bind$7 = existing_items.len;
      const _bind$8 = existing_items.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$7) {
          const entry = _bind$8[_];
          if (entry.pageId === incoming_key) {
            prior_opt = entry;
            break;
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _bind$9 = prior_opt;
      if (_bind$9 === undefined) {
      } else {
        const _Some$3 = _bind$9;
        const _prior = _Some$3;
        if (previous === undefined) {
        } else {
          const _Some$4 = previous;
          const _prev = _Some$4;
          if (_M0FP37xmatrix13protocol__mbt11feed__cards19same__page__content(_prior, incoming)) {
            return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpacePageMergeResult(_M0FP37xmatrix13protocol__mbt11feed__cards31format__space__page__feed__body(_prev), _M0FP37xmatrix13protocol__mbt11feed__cards30space__page__feed__block__fold(_prev), false, true, _prev);
          }
        }
      }
      const merged = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedItemE([incoming], 1);
      const _bind$10 = existing_items.len;
      const _bind$11 = existing_items.buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind$10) {
          const entry = _bind$11[_];
          if (merged.len >= 12) {
            break;
          }
          const _p = entry.pageId;
          if (!(_p === incoming_key)) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(merged, entry);
          }
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let prev_last;
      if (previous === undefined) {
        prev_last = undefined;
      } else {
        const _Some$3 = previous;
        const _p = _Some$3;
        prev_last = _p.lastWokeAt;
      }
      let prev_pending;
      if (previous === undefined) {
        prev_pending = undefined;
      } else {
        const _Some$3 = previous;
        const _p = _Some$3;
        prev_pending = _p.pendingWakeSince;
      }
      const _bind$12 = incoming.resultKind;
      let is_problem;
      if (_bind$12 === undefined) {
        is_problem = false;
      } else {
        const _Some$3 = _bind$12;
        const _rk = _Some$3;
        is_problem = _rk === "problem";
      }
      const wake = _M0FP37xmatrix13protocol__mbt11feed__cards25decide__space__feed__wake(prev_last, prev_pending, at, explicit_urgent || is_problem, cooldown_ms);
      const fact = new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedFact(1, space_id, "open", at, wake.lastWokeAt, wake.pendingWakeSince, _M0FP37xmatrix13protocol__mbt11feed__cards17clone__page__item(incoming), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedItemE(merged.buf, 0, merged.len)));
      return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpacePageMergeResult(_M0FP37xmatrix13protocol__mbt11feed__cards31format__space__page__feed__body(fact), _M0FP37xmatrix13protocol__mbt11feed__cards30space__page__feed__block__fold(fact), wake.terminal, false, fact);
    }
  }
  const seeded = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedItemE([], 0);
  const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(input_map, "initialItems");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      const _bind$7 = _arr.len;
      const _bind$8 = _arr.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$7) {
          const el = _bind$8[_];
          const _bind$9 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(el);
          if (_bind$9 === undefined) {
          } else {
            const _Some$2 = _bind$9;
            const _m = _Some$2;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(seeded, _M0FP37xmatrix13protocol__mbt11feed__cards33normalize__page__item__from__json(_m));
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const deduped = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedItemE([], 0);
  const _bind$7 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$7, 0, 0), undefined);
  const _bind$8 = existing_items.len;
  const _bind$9 = existing_items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$8) {
      const entry = _bind$9[_];
      if (deduped.len >= 12) {
        break;
      }
      const key = entry.pageId;
      if (key.length > 0 && !_M0MPB3Map8containsGsbE(seen, key)) {
        _M0MPB3Map3setGsbE(seen, key, true);
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(deduped, entry);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$10 = seeded.len;
  const _bind$11 = seeded.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$10) {
      const entry = _bind$11[_];
      if (deduped.len >= 12) {
        break;
      }
      const key = entry.pageId;
      if (key.length > 0 && !_M0MPB3Map8containsGsbE(seen, key)) {
        _M0MPB3Map3setGsbE(seen, key, true);
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(deduped, entry);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let unchanged;
  if (previous === undefined) {
    unchanged = false;
  } else {
    const _Some = previous;
    const _prev = _Some;
    if (_prev.items.length === deduped.len) {
      let all_same = true;
      let _tmp$3 = 0;
      while (true) {
        const i = _tmp$3;
        if (i < deduped.len) {
          const _tmp$4 = _prev.items;
          const _tmp$5 = i >>> 0 < _tmp$4.length ? _tmp$4[i] : $oob();
          if (i < 0 || i >= deduped.len) {
            $panic();
          }
          if (!_M0FP37xmatrix13protocol__mbt11feed__cards19same__page__content(_tmp$5, deduped.buf[i])) {
            all_same = false;
            break;
          }
          _tmp$3 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      unchanged = all_same;
    } else {
      unchanged = false;
    }
  }
  const terminal = deduped.len > 0 && !unchanged;
  let last_woke_at;
  if (terminal) {
    last_woke_at = at;
  } else {
    if (previous === undefined) {
      last_woke_at = undefined;
    } else {
      const _Some = previous;
      const _p = _Some;
      last_woke_at = _p.lastWokeAt;
    }
  }
  let pending_wake_since;
  if (terminal) {
    pending_wake_since = undefined;
  } else {
    if (previous === undefined) {
      pending_wake_since = undefined;
    } else {
      const _Some = previous;
      const _p = _Some;
      pending_wake_since = _p.pendingWakeSince;
    }
  }
  let updated_at;
  if (previous === undefined) {
    updated_at = at;
  } else {
    const _Some = previous;
    const _p = _Some;
    updated_at = _p.updatedAt;
  }
  let latest;
  if (deduped.len > 0) {
    if (0 >= deduped.len) {
      $panic();
    }
    latest = _M0FP37xmatrix13protocol__mbt11feed__cards17clone__page__item(deduped.buf[0]);
  } else {
    latest = undefined;
  }
  const fact = new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedFact(1, space_id, "open", updated_at, last_woke_at, pending_wake_since, latest, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedItemE(deduped.buf, 0, deduped.len)));
  return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpacePageMergeResult(_M0FP37xmatrix13protocol__mbt11feed__cards31format__space__page__feed__body(fact), _M0FP37xmatrix13protocol__mbt11feed__cards30space__page__feed__block__fold(fact), terminal, unchanged, fact);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards45flush__space__flow__feed__pending__wake__json(existingMetadataJson, at, hasCooldownMs, cooldownMs) {
  const previous = _M0FP37xmatrix13protocol__mbt11feed__cards33space__flow__feed__fact__of__json(existingMetadataJson);
  if (previous === undefined) {
    return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpaceFlowFlushResult("", false, undefined, false, true, undefined);
  } else {
    const _Some = previous;
    const _prev = _Some;
    const _bind = _prev.pendingWakeSince;
    let has_pending;
    if (_bind === undefined) {
      has_pending = false;
    } else {
      const _Some$2 = _bind;
      const _p = _Some$2;
      has_pending = _p.length > 0;
    }
    if (!has_pending) {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpaceFlowFlushResult(_M0FP37xmatrix13protocol__mbt11feed__cards31format__space__flow__feed__body(_prev), true, _M0FP37xmatrix13protocol__mbt11feed__cards30space__flow__feed__block__fold(_prev), false, true, _prev);
    }
    const cooldown = hasCooldownMs ? cooldownMs : 180000;
    if (!_M0FP37xmatrix13protocol__mbt11feed__cards23wake__cooldown__elapsed(_prev.lastWokeAt, at, cooldown)) {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpaceFlowFlushResult(_M0FP37xmatrix13protocol__mbt11feed__cards31format__space__flow__feed__body(_prev), true, _M0FP37xmatrix13protocol__mbt11feed__cards30space__flow__feed__block__fold(_prev), false, true, _prev);
    }
    const _bind$2 = _prev.version;
    const _bind$3 = _prev.spaceId;
    const _bind$4 = _prev.scope;
    const _bind$5 = _prev.updatedAt;
    const _bind$6 = at;
    const _bind$7 = undefined;
    const _bind$8 = _prev.latest;
    let _bind$9;
    if (_bind$8 === undefined) {
      _bind$9 = undefined;
    } else {
      const _Some$2 = _bind$8;
      const _l = _Some$2;
      _bind$9 = _M0FP37xmatrix13protocol__mbt11feed__cards17clone__flow__item(_l);
    }
    const _bind$10 = _prev.items;
    const flushed = new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpaceFlowFeedFact(_bind$2, _bind$3, _bind$4, _bind$5, _bind$6, _bind$7, _bind$9, _bind$10);
    return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpaceFlowFlushResult(_M0FP37xmatrix13protocol__mbt11feed__cards31format__space__flow__feed__body(flushed), true, _M0FP37xmatrix13protocol__mbt11feed__cards30space__flow__feed__block__fold(flushed), _bind$10.length > 0, false, flushed);
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards45flush__space__page__feed__pending__wake__json(existingMetadataJson, at, hasCooldownMs, cooldownMs) {
  const previous = _M0FP37xmatrix13protocol__mbt11feed__cards33space__page__feed__fact__of__json(existingMetadataJson);
  if (previous === undefined) {
    return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpacePageFlushResult("", false, undefined, false, true, undefined);
  } else {
    const _Some = previous;
    const _prev = _Some;
    const _bind = _prev.pendingWakeSince;
    let has_pending;
    if (_bind === undefined) {
      has_pending = false;
    } else {
      const _Some$2 = _bind;
      const _p = _Some$2;
      has_pending = _p.length > 0;
    }
    if (!has_pending) {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpacePageFlushResult(_M0FP37xmatrix13protocol__mbt11feed__cards31format__space__page__feed__body(_prev), true, _M0FP37xmatrix13protocol__mbt11feed__cards30space__page__feed__block__fold(_prev), false, true, _prev);
    }
    const cooldown = hasCooldownMs ? cooldownMs : 180000;
    if (!_M0FP37xmatrix13protocol__mbt11feed__cards23wake__cooldown__elapsed(_prev.lastWokeAt, at, cooldown)) {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpacePageFlushResult(_M0FP37xmatrix13protocol__mbt11feed__cards31format__space__page__feed__body(_prev), true, _M0FP37xmatrix13protocol__mbt11feed__cards30space__page__feed__block__fold(_prev), false, true, _prev);
    }
    const _bind$2 = _prev.version;
    const _bind$3 = _prev.spaceId;
    const _bind$4 = _prev.scope;
    const _bind$5 = _prev.updatedAt;
    const _bind$6 = at;
    const _bind$7 = undefined;
    const _bind$8 = _prev.latest;
    let _bind$9;
    if (_bind$8 === undefined) {
      _bind$9 = undefined;
    } else {
      const _Some$2 = _bind$8;
      const _l = _Some$2;
      _bind$9 = _M0FP37xmatrix13protocol__mbt11feed__cards17clone__page__item(_l);
    }
    const _bind$10 = _prev.items;
    const flushed = new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtSpacePageFeedFact(_bind$2, _bind$3, _bind$4, _bind$5, _bind$6, _bind$7, _bind$9, _bind$10);
    return new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtSpacePageFlushResult(_M0FP37xmatrix13protocol__mbt11feed__cards31format__space__page__feed__body(flushed), true, _M0FP37xmatrix13protocol__mbt11feed__cards30space__page__feed__block__fold(flushed), _bind$10.length > 0, false, flushed);
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards11same__words(v) {
  return new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords(v, v);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards15open__in__label(provider_name) {
  let name;
  if (provider_name === undefined) {
    name = "";
  } else {
    const _Some = provider_name;
    const _p = _Some;
    name = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_p);
  }
  return name.length === 0 || _M0MPC16string6String9to__lower(name) === "webhook" ? _M0FP37xmatrix13protocol__mbt11feed__cards15open__in__labelN6recordS3064 : new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords(`Open in ${name}`, `在 ${name} 中查看`);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(s, prefix) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards15str__ends__with(s, suffix) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(s, needle, from_idx) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards19str__contains__char(s, target) {
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === target) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards10split__str(s, delim) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const dlen = delim.length;
  if (dlen === 0) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(out, s);
    return out;
  }
  let pos = 0;
  const slen = s.length;
  while (true) {
    if (pos <= slen) {
      const idx = _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(s, delim, pos);
      if (idx === -1) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(out, _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(s, pos, slen));
        break;
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(out, _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(s, pos, idx));
      pos = idx + dlen | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards10join__strs(parts, sep) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards13replace__crlf(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      let _tmp$2;
      if (c === 13) {
        let _tmp$3;
        if ((i + 1 | 0) < len) {
          const _tmp$4 = i + 1 | 0;
          _tmp$3 = (_tmp$4 >>> 0 < s.length ? s.charCodeAt(_tmp$4) : $oob()) === 10;
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 10);
        i = i + 2 | 0;
      } else {
        const _p = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix13protocol__mbt11feed__cards16safe__https__url(value) {
  let v;
  if (value === undefined) {
    return undefined;
  } else {
    const _Some = value;
    const _s = _Some;
    v = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_s);
  }
  if (v.length <= 8 || !_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(v, "https://")) {
    return undefined;
  }
  let _tmp = 8;
  while (true) {
    const i = _tmp;
    if (i < v.length) {
      const c = i >>> 0 < v.length ? v.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(c) || (c === 60 || c === 62)) {
        return undefined;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return v;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards23is__valid__provider__id(s) {
  const len = s.length;
  if (len < 1 || len > 64) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      const ok = c >= 97 && c <= 122 || (c >= 48 && c <= 57 || c === 45);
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
function _M0FP37xmatrix13protocol__mbt11feed__cards19ascii__upper__first(s) {
  if (s.length === 0) {
    return s;
  }
  const c = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (c >= 97 && c <= 122) {
    const ch = c - 32 | 0;
    const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    _M0IPB13StringBuilderPB6Logger11write__char(buf, ch);
    const _p = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(s, 1, s.length);
    buf.val = `${buf.val}${_p}`;
    return buf.val;
  } else {
    return s;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards15humanize__token(code) {
  const t = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(code);
  const step1 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let in_sep = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < t.length) {
      const c = i >>> 0 < t.length ? t.charCodeAt(i) : $oob();
      if (c === 95 || c === 45) {
        if (!in_sep) {
          _M0IPB13StringBuilderPB6Logger11write__char(step1, 32);
          in_sep = true;
        }
      } else {
        in_sep = false;
        const _p = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(t, i, i + 1 | 0);
        step1.val = `${step1.val}${_p}`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const s1 = step1.val;
  const step2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let in_ws = false;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < s1.length) {
      const c = i >>> 0 < s1.length ? s1.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(c)) {
        if (!in_ws) {
          _M0IPB13StringBuilderPB6Logger11write__char(step2, 32);
          in_ws = true;
        }
      } else {
        in_ws = false;
        const _p = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(s1, i, i + 1 | 0);
        step2.val = `${step2.val}${_p}`;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const words = _M0MPC16string6String9to__lower(step2.val);
  return words.length > 0 ? _M0FP37xmatrix13protocol__mbt11feed__cards19ascii__upper__first(words) : code;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards20capitalize__sentence(value) {
  const trimmed = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(value);
  if (trimmed.length === 0) {
    return "";
  }
  return _M0FP37xmatrix13protocol__mbt11feed__cards19ascii__upper__first(trimmed);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__state(code) {
  switch (code) {
    case "PREPARE_FOR_SUBMISSION": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Prepare for submission", "准备提交", "plain", undefined);
    }
    case "READY_FOR_REVIEW": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Ready for review", "待送审", "plain", undefined);
    }
    case "WAITING_FOR_REVIEW": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3153;
    }
    case "IN_REVIEW": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3157;
    }
    case "DEVELOPER_REJECTED": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3161;
    }
    case "REJECTED": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3165;
    }
    case "METADATA_REJECTED": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3169;
    }
    case "INVALID_BINARY": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3173;
    }
    case "PENDING_DEVELOPER_RELEASE": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3177;
    }
    case "PENDING_APPLE_RELEASE": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3181;
    }
    case "PROCESSING_FOR_DISTRIBUTION": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3185;
    }
    case "READY_FOR_DISTRIBUTION": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Live on the App Store", "已上架 App Store", "good", undefined);
    }
    case "READY_FOR_SALE": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Live on the App Store", "已上架 App Store", "good", undefined);
    }
    case "PREORDER_READY_FOR_SALE": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Pre-order live", "已开启预订", "good", undefined);
    }
    case "WAITING_FOR_EXPORT_COMPLIANCE": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__stateN6constrS3189;
    }
    case "PENDING_CONTRACT": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Pending contract", "待签署协议", "bad", undefined);
    }
    case "REMOVED_FROM_SALE": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Removed from sale", "已下架", "plain", undefined);
    }
    case "DEVELOPER_REMOVED_FROM_SALE": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Removed from sale", "已下架", "plain", undefined);
    }
    case "REPLACED_WITH_NEW_VERSION": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Replaced by new version", "已被新版本替代", "plain", undefined);
    }
    default: {
      return undefined;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__state(code) {
  switch (code) {
    case "COMPLETE": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6constrS3194;
    }
    case "FAILED": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__stateN6constrS3198;
    }
    case "PROCESSING": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Processing build", "构建处理中", "plain", undefined);
    }
    case "AWAITING_UPLOAD": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Awaiting build upload", "等待构建上传", "plain", undefined);
    }
    default: {
      return undefined;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards19lookup__beta__state(code) {
  switch (code) {
    case "BETA_APPROVED": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("TestFlight approved", "TestFlight 审核通过", "good", undefined);
    }
    case "IN_BETA_TESTING": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Live on TestFlight", "TestFlight 测试中", "good", undefined);
    }
    case "READY_FOR_BETA_TESTING": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Ready for TestFlight testing", "已可开始 TestFlight 测试", "good", undefined);
    }
    case "WAITING_FOR_BETA_REVIEW": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Waiting for TestFlight review", "等待 TestFlight 审核", "plain", undefined);
    }
    case "IN_BETA_REVIEW": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("In TestFlight review", "TestFlight 审核中", "plain", undefined);
    }
    case "READY_FOR_BETA_SUBMISSION": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Ready for TestFlight submission", "待提交 TestFlight", "plain", undefined);
    }
    case "BETA_REJECTED": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("TestFlight rejected", "TestFlight 审核被拒", "bad", undefined);
    }
    case "EXPIRED": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("TestFlight build expired", "TestFlight 构建已过期", "bad", undefined);
    }
    case "MISSING_EXPORT_COMPLIANCE": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Export compliance needed", "待填写出口合规", "bad", undefined);
    }
    default: {
      return undefined;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards23lookup__commerce__state(code) {
  switch (code) {
    case "APPROVED": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Approved", "审核通过", "good", undefined);
    }
    case "WAITING_FOR_REVIEW": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Waiting for review", "等待审核", "plain", undefined);
    }
    case "IN_REVIEW": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("In review", "审核中", "plain", undefined);
    }
    case "SUBMITTED": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Submitted", "已提交", "plain", undefined);
    }
    case "READY_TO_SUBMIT": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Ready to submit", "待提交", "plain", undefined);
    }
    case "REJECTED": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Rejected", "审核被拒", "bad", undefined);
    }
    case "DEVELOPER_ACTION_NEEDED": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Action needed", "需要开发者处理", "bad", undefined);
    }
    case "MISSING_METADATA": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Missing metadata", "缺少商品信息", "bad", undefined);
    }
    case "REMOVED_FROM_SALE": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Removed from sale", "已下架", "plain", undefined);
    }
    case "DEVELOPER_REMOVED_FROM_SALE": {
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor("Removed from sale", "已下架", "plain", undefined);
    }
    default: {
      return undefined;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards15describe__state(kind, code) {
  let found;
  switch (kind) {
    case "version": {
      found = _M0FP37xmatrix13protocol__mbt11feed__cards22lookup__version__state(code);
      break;
    }
    case "build": {
      found = _M0FP37xmatrix13protocol__mbt11feed__cards20lookup__build__state(code);
      break;
    }
    case "beta": {
      found = _M0FP37xmatrix13protocol__mbt11feed__cards19lookup__beta__state(code);
      break;
    }
    default: {
      found = _M0FP37xmatrix13protocol__mbt11feed__cards23lookup__commerce__state(code);
    }
  }
  if (found === undefined) {
    const label = _M0FP37xmatrix13protocol__mbt11feed__cards15humanize__token(code);
    return new _M0TP37xmatrix13protocol__mbt11feed__cards15StateDescriptor(label, label, "plain", undefined);
  } else {
    const _Some = found;
    return _Some;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards25combine__transition__note(previous, note) {
  if (note === undefined) {
    if (previous === undefined) {
      return undefined;
    } else {
      const _Some = previous;
      const _p = _Some;
      return new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords(`From ${_p.en}`, `原状态：${_p.zh}`);
    }
  } else {
    const _Some = note;
    const _n = _Some;
    if (previous === undefined) {
      return _n;
    } else {
      const _Some$2 = previous;
      const _p = _Some$2;
      return new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords(`${_n.en} · From ${_p.en}`, `${_n.zh} · 原状态：${_p.zh}`);
    }
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__card(input) {
  const url = _M0FP37xmatrix13protocol__mbt11feed__cards16safe__https__url(input.url);
  let link;
  if (url === undefined) {
    link = undefined;
  } else {
    const _Some = url;
    const _u = _Some;
    link = new _M0TP37xmatrix13protocol__mbt11feed__cards16MbtEventCardLink(_u, _M0FP37xmatrix13protocol__mbt11feed__cards15open__in__label(_M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6constrS3215));
  }
  const _bind = input.app;
  let app_meta;
  if (_bind === undefined) {
    app_meta = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE([], 0);
  } else {
    const _Some = _bind;
    const _a = _Some;
    let _tmp;
    if (_a.length > 0) {
      const _p = "app";
      _tmp = !(_a === _p);
    } else {
      _tmp = false;
    }
    if (_tmp) {
      app_meta = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE([_M0FP37xmatrix13protocol__mbt11feed__cards11same__words(_a)], 1);
    } else {
      app_meta = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE([], 0);
    }
  }
  if (input.kind === "feedback") {
    const _bind$2 = input.feedbackKind;
    let is_crash;
    if (_bind$2 === undefined) {
      is_crash = false;
    } else {
      const _Some = _bind$2;
      const _fk = _Some;
      is_crash = _fk === "crash";
    }
    const meta = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE([], 0);
    const _bind$3 = app_meta.len;
    const _bind$4 = app_meta.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const m = _bind$4[_];
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(meta, m);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(meta, _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3216);
    const _bind$5 = input.build;
    if (_bind$5 === undefined) {
    } else {
      const _Some = _bind$5;
      const _b = _Some;
      if (_b.length > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(meta, new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords(`Build ${_b}`, `构建 ${_b}`));
      }
    }
    const _bind$6 = input.device;
    if (_bind$6 === undefined) {
    } else {
      const _Some = _bind$6;
      const _d = _Some;
      if (_d.length > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(meta, _M0FP37xmatrix13protocol__mbt11feed__cards11same__words(_d));
      }
    }
    const _bind$7 = input.os;
    if (_bind$7 === undefined) {
    } else {
      const _Some = _bind$7;
      const _o = _Some;
      if (_o.length > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(meta, _M0FP37xmatrix13protocol__mbt11feed__cards11same__words(_o));
      }
    }
    const _bind$8 = input.screenshotCount;
    if (_bind$8 === undefined) {
    } else {
      const _Some = _bind$8;
      const _cnt = _Some;
      if (_cnt > 0) {
        const noun = _cnt === 1 ? "screenshot" : "screenshots";
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(meta, new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords(`${_M0MPC13int3Int18to__string_2einner(_cnt, 10)} ${noun}`, `${_M0MPC13int3Int18to__string_2einner(_cnt, 10)} 张截图`));
      }
    }
    const _bind$9 = input.feedbackId;
    if (_bind$9 === undefined) {
    } else {
      const _Some = _bind$9;
      const _fid = _Some;
      if (_fid.length > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(meta, _M0FP37xmatrix13protocol__mbt11feed__cards11same__words(_fid));
      }
    }
    const _bind$10 = input.comment;
    let excerpt;
    if (_bind$10 === undefined) {
      excerpt = undefined;
    } else {
      const _Some = _bind$10;
      const _c = _Some;
      const tc = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_c);
      excerpt = tc.length > 0 ? _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(tc, 0, 280) : undefined;
    }
    return new _M0TP37xmatrix13protocol__mbt11feed__cards12MbtEventCard(is_crash ? "bad" : "plain", _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6constrS3217, is_crash ? _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3218 : _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3219, undefined, undefined, excerpt, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE(meta.buf, 0, meta.len)), link);
  }
  const _bind$2 = input.next;
  let next_code;
  if (_bind$2 === undefined) {
    next_code = "";
  } else {
    const _Some = _bind$2;
    next_code = _Some;
  }
  const _bind$3 = input.previous;
  let prev_code;
  if (_bind$3 === undefined) {
    prev_code = undefined;
  } else {
    const _Some = _bind$3;
    const _p = _Some;
    prev_code = _p.length > 0 ? _p : undefined;
  }
  let table_kind;
  let extra_meta;
  let title_prefix;
  _L: {
    if (input.kind === "version") {
      table_kind = "version";
      extra_meta = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE([_M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3221], 1);
      title_prefix = undefined;
      break _L;
    } else {
      if (input.kind === "build") {
        table_kind = "build";
        extra_meta = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE([_M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3222], 1);
        title_prefix = undefined;
        break _L;
      } else {
        if (input.kind === "beta") {
          table_kind = "beta";
          extra_meta = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE([_M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3223], 1);
          title_prefix = undefined;
          break _L;
        } else {
          const _bind$4 = input.productKind;
          let kind_label;
          if (_bind$4 === undefined) {
            kind_label = _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3226;
          } else {
            const _Some = _bind$4;
            const _pk = _Some;
            kind_label = _pk === "subscription" ? _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3224 : _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6recordS3225;
          }
          const _bind$5 = input.productId;
          let prod_meta;
          if (_bind$5 === undefined) {
            prod_meta = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE([], 0);
          } else {
            const _Some = _bind$5;
            const _pid = _Some;
            prod_meta = _pid.length > 0 ? new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE([_M0FP37xmatrix13protocol__mbt11feed__cards11same__words(`ID ${_pid}`)], 1) : new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE([], 0);
          }
          table_kind = "commerce";
          extra_meta = prod_meta;
          title_prefix = kind_label;
          break _L;
        }
      }
    }
  }
  const eff_prev = table_kind === "build" ? undefined : prev_code;
  const next_desc = _M0FP37xmatrix13protocol__mbt11feed__cards15describe__state(table_kind, next_code);
  let prev_desc;
  if (eff_prev === undefined) {
    prev_desc = undefined;
  } else {
    const _Some = eff_prev;
    const _pc = _Some;
    prev_desc = _M0FP37xmatrix13protocol__mbt11feed__cards15describe__state(table_kind, _pc);
  }
  const note = _M0FP37xmatrix13protocol__mbt11feed__cards25combine__transition__note(prev_desc, next_desc.note);
  let title;
  if (title_prefix === undefined) {
    title = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords(next_desc.en, next_desc.zh);
  } else {
    const _Some = title_prefix;
    const _tp = _Some;
    title = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWords(`${_tp.en} · ${next_desc.en}`, `${_tp.zh} · ${next_desc.zh}`);
  }
  const meta = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE([], 0);
  const _bind$4 = app_meta.len;
  const _bind$5 = app_meta.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$4) {
      const m = _bind$5[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(meta, m);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = extra_meta.len;
  const _bind$7 = extra_meta.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$6) {
      const m = _bind$7[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(meta, m);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix13protocol__mbt11feed__cards12MbtEventCard(next_desc.tone, _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__cardN6constrS3220, title, undefined, note, undefined, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE(meta.buf, 0, meta.len)), link);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards29strip__leading__status__emoji(title) {
  const len = title.length;
  if (len === 0) {
    return "";
  }
  const c0 = 0 >>> 0 < title.length ? title.charCodeAt(0) : $oob();
  let skip = 0;
  if (c0 === 9989 || c0 === 10060) {
    skip = 1;
  } else {
    if (c0 === 9888 && (len >= 2 && (1 >>> 0 < title.length ? title.charCodeAt(1) : $oob()) === 65039)) {
      skip = 2;
    } else {
      if (c0 === 55357 && len >= 2) {
        const c1 = 1 >>> 0 < title.length ? title.charCodeAt(1) : $oob();
        if (c1 === 56628 || (c1 === 57314 || c1 === 57313)) {
          skip = 2;
        }
      }
    }
  }
  if (skip > 0) {
    while (true) {
      let _tmp;
      if (skip < len) {
        const _tmp$2 = skip;
        _tmp = _M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp$2 >>> 0 < title.length ? title.charCodeAt(_tmp$2) : $oob());
      } else {
        _tmp = false;
      }
      if (_tmp) {
        skip = skip + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(title, skip, len));
  } else {
    return _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(title);
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards21is__ascii__word__char(c) {
  return c >= 97 && c <= 122 || (c >= 65 && c <= 90 || (c >= 48 && c <= 57 || c === 95));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower_text, phrase) {
  const tlen = lower_text.length;
  const plen = phrase.length;
  if (plen === 0 || plen > tlen) {
    return false;
  }
  let pos = 0;
  while (true) {
    if (pos <= (tlen - plen | 0)) {
      const idx = _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(lower_text, phrase, pos);
      if (idx === -1) {
        return false;
      }
      let left_ok;
      if (idx === 0) {
        left_ok = true;
      } else {
        const _tmp = idx - 1 | 0;
        left_ok = !_M0FP37xmatrix13protocol__mbt11feed__cards21is__ascii__word__char(_tmp >>> 0 < lower_text.length ? lower_text.charCodeAt(_tmp) : $oob());
      }
      const end = idx + plen | 0;
      const right_ok = end === tlen || !_M0FP37xmatrix13protocol__mbt11feed__cards21is__ascii__word__char(end >>> 0 < lower_text.length ? lower_text.charCodeAt(end) : $oob());
      if (left_ok && right_ok) {
        return true;
      }
      pos = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards27starts__with__bounded__word(lower_text, word) {
  if (!_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(lower_text, word)) {
    return false;
  }
  const wlen = word.length;
  return wlen === lower_text.length || !_M0FP37xmatrix13protocol__mbt11feed__cards21is__ascii__word__char(wlen >>> 0 < lower_text.length ? lower_text.charCodeAt(wlen) : $oob());
}
function _M0FP37xmatrix13protocol__mbt11feed__cards11infer__tone(feature, title) {
  if (feature === undefined) {
  } else {
    const _Some = feature;
    const _f = _Some;
    if (_f.length > 0) {
      if (_f === "succeeded" || (_f === "resolved" || (_f === "issue.resolved" || _f === "closed"))) {
        return "good";
      }
      if (_f === "failed" || (_f === "fired" || (_f === "firing" || (_f === "triggered" || (_f === "alert" || (_f === "issue.regressed" || _f === "issue.created")))))) {
        return "bad";
      }
    }
  }
  const lower = _M0MPC16string6String9to__lower(title);
  const starts_check = lower.length >= 1 && (0 >>> 0 < lower.length ? lower.charCodeAt(0) : $oob()) === 9989;
  const has_good = starts_check || (_M0FP37xmatrix13protocol__mbt11feed__cards27starts__with__bounded__word(lower, "resolved") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "succeeded") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "passed") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "ready") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "deployed") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "merged") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "resolved") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "approved") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "complete") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "published") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "released") || _M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "fixed"))))))))))));
  if (has_good) {
    const negated = _M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "failed") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "failure") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "error") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "rejected") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "unresolved") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "not ready") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "unpublished") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "prereleased") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "deleted") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "cancelled") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "canceled") || _M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "unfixed")))))))))));
    if (!negated) {
      return "good";
    }
  }
  const starts_red = lower.length >= 2 && ((0 >>> 0 < lower.length ? lower.charCodeAt(0) : $oob()) === 55357 && (1 >>> 0 < lower.length ? lower.charCodeAt(1) : $oob()) === 56628) || lower.length >= 1 && (0 >>> 0 < lower.length ? lower.charCodeAt(0) : $oob()) === 10060;
  const has_bad = starts_red || (_M0FP37xmatrix13protocol__mbt11feed__cards27starts__with__bounded__word(lower, "fired") || (_M0FP37xmatrix13protocol__mbt11feed__cards27starts__with__bounded__word(lower, "firing") || (_M0FP37xmatrix13protocol__mbt11feed__cards27starts__with__bounded__word(lower, "critical") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "failed") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "failure") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "error") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "crashed") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "rejected") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "triggered") || (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "critical") || _M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower, "alert")))))))))));
  if (has_bad) {
    return "bad";
  }
  return "plain";
}
function _M0FP37xmatrix13protocol__mbt11feed__cards29extract__fenced__block__inner(detail) {
  const first_nl = _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(detail, "\n", 0);
  if (first_nl < 3) {
    return undefined;
  }
  let last_nl = -1;
  let _tmp = detail.length - 1 | 0;
  while (true) {
    const i = _tmp;
    if (i > first_nl) {
      if ((i >>> 0 < detail.length ? detail.charCodeAt(i) : $oob()) === 10) {
        last_nl = i;
        break;
      }
      _tmp = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (last_nl <= first_nl) {
    return undefined;
  }
  const close_len = detail.length - (last_nl + 1 | 0) | 0;
  if (close_len < 3 || close_len > first_nl) {
    return undefined;
  }
  const _tmp$2 = last_nl + 1 | 0;
  const marker = _tmp$2 >>> 0 < detail.length ? detail.charCodeAt(_tmp$2) : $oob();
  if (marker !== 96 && marker !== 126) {
    return undefined;
  }
  let _tmp$3 = last_nl + 1 | 0;
  while (true) {
    const i = _tmp$3;
    if (i < detail.length) {
      if ((i >>> 0 < detail.length ? detail.charCodeAt(i) : $oob()) !== marker) {
        return undefined;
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
    if (i < close_len) {
      if ((i >>> 0 < detail.length ? detail.charCodeAt(i) : $oob()) !== marker) {
        return undefined;
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(detail, first_nl + 1 | 0, last_nl));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards21has__line__terminator(s, from_idx) {
  let _tmp = from_idx;
  while (true) {
    const i = _tmp;
    if (i < s.length) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards22is__inline__key__value(detail) {
  const len = detail.length;
  if (len < 3) {
    return false;
  }
  const c0 = 0 >>> 0 < detail.length ? detail.charCodeAt(0) : $oob();
  if (!(c0 >= 65 && c0 <= 90 || c0 >= 97 && c0 <= 122)) {
    return false;
  }
  const colon = _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(detail, ":", 1);
  if (colon < 1 || colon > 25) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < colon) {
      const c = i >>> 0 < detail.length ? detail.charCodeAt(i) : $oob();
      const ok = c >= 65 && c <= 90 || (c >= 97 && c <= 122 || (c >= 48 && c <= 57 || (c === 32 || (c === 95 || c === 45))));
      if (!ok) {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let pos = colon + 1 | 0;
  let _tmp$2;
  if (pos >= len) {
    _tmp$2 = true;
  } else {
    const _tmp$3 = pos;
    _tmp$2 = !_M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp$3 >>> 0 < detail.length ? detail.charCodeAt(_tmp$3) : $oob());
  }
  if (_tmp$2) {
    return false;
  }
  while (true) {
    let _tmp$3;
    if (pos < len) {
      const _tmp$4 = pos;
      _tmp$3 = _M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp$4 >>> 0 < detail.length ? detail.charCodeAt(_tmp$4) : $oob());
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
  if (pos >= len) {
    return false;
  }
  return !_M0FP37xmatrix13protocol__mbt11feed__cards21has__line__terminator(detail, pos);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards22is__inline__code__fact(detail) {
  const len = detail.length;
  let _tmp;
  if (len < 3) {
    _tmp = true;
  } else {
    let _tmp$2;
    if ((0 >>> 0 < detail.length ? detail.charCodeAt(0) : $oob()) !== 96) {
      _tmp$2 = true;
    } else {
      const _tmp$3 = len - 1 | 0;
      _tmp$2 = (_tmp$3 >>> 0 < detail.length ? detail.charCodeAt(_tmp$3) : $oob()) !== 96;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return false;
  }
  let _tmp$2 = 1;
  while (true) {
    const i = _tmp$2;
    if (i < (len - 1 | 0)) {
      const c = i >>> 0 < detail.length ? detail.charCodeAt(i) : $oob();
      if (c === 96 || c === 10) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards20is__inline__by__fact(detail) {
  const len = detail.length;
  if (len < 4 || !_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(detail, "By")) {
    return false;
  }
  let pos = 2;
  const _tmp = pos;
  if (!_M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp >>> 0 < detail.length ? detail.charCodeAt(_tmp) : $oob())) {
    return false;
  }
  while (true) {
    let _tmp$2;
    if (pos < len) {
      const _tmp$3 = pos;
      _tmp$2 = _M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp$3 >>> 0 < detail.length ? detail.charCodeAt(_tmp$3) : $oob());
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      pos = pos + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (pos >= len) {
    return false;
  }
  return !_M0FP37xmatrix13protocol__mbt11feed__cards21has__line__terminator(detail, pos);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards28is__inline__transition__fact(detail) {
  if (_M0FP37xmatrix13protocol__mbt11feed__cards19str__contains__char(detail, 46) || _M0FP37xmatrix13protocol__mbt11feed__cards19str__contains__char(detail, 10)) {
    return false;
  }
  let arrow = _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(detail, "→", 0);
  while (true) {
    if (arrow !== -1) {
      const left_raw = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(detail, 0, arrow);
      const right_raw = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(detail, arrow + 1 | 0, detail.length);
      const left = _M0FP37xmatrix13protocol__mbt11feed__cards13trim__end__js(left_raw);
      const right = _M0FP37xmatrix13protocol__mbt11feed__cards15trim__start__js(right_raw);
      if (left.length > 0 && (left.length < left_raw.length && (left.length <= 60 && (right.length > 0 && (right.length < right_raw.length && right.length <= 60))))) {
        return true;
      }
      arrow = _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(detail, "→", arrow + 1 | 0);
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards16is__inline__fact(detail) {
  const len = detail.length;
  if (len === 0 || len > 120) {
    return false;
  }
  return _M0FP37xmatrix13protocol__mbt11feed__cards22is__inline__key__value(detail) || (_M0FP37xmatrix13protocol__mbt11feed__cards22is__inline__code__fact(detail) || (_M0FP37xmatrix13protocol__mbt11feed__cards20is__inline__by__fact(detail) || _M0FP37xmatrix13protocol__mbt11feed__cards28is__inline__transition__fact(detail)));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards19clean__inline__fact(line) {
  const trimmed = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(line);
  const len = trimmed.length;
  let _tmp;
  if (len > 2) {
    let _tmp$2;
    if ((0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob()) === 96) {
      const _tmp$3 = len - 1 | 0;
      _tmp$2 = (_tmp$3 >>> 0 < trimmed.length ? trimmed.charCodeAt(_tmp$3) : $oob()) === 96;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(trimmed, 1, len - 1 | 0));
  } else {
    return trimmed;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards26is__generic__source__noise(lower) {
  return lower === "app" || (lower === "issue" || (lower === "project" || (lower === "repository" || (lower === "deployment" || (lower === "pipeline" || (lower === "site" || lower === "incident"))))));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards31generic__connector__event__card(providerId, providerName, providerLabel, feature, title, url, details, excerpt) {
  const raw_parts = _M0FP37xmatrix13protocol__mbt11feed__cards10split__str(providerLabel, " · ");
  const provider_parts = new _M0TPB5ArrayGsE([], 0);
  const _bind = raw_parts.len;
  const _bind$2 = raw_parts.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const part = _bind$2[_];
      const tp = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(part);
      if (tp.length > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(provider_parts, tp);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let base_provider;
  if (provider_parts.len > 0) {
    if (0 >= provider_parts.len) {
      $panic();
    }
    base_provider = provider_parts.buf[0];
  } else {
    if (providerName === undefined) {
      base_provider = "App";
    } else {
      const _Some = providerName;
      const _pn = _Some;
      base_provider = _pn.length > 0 ? _pn : "App";
    }
  }
  const raw_title = _M0FP37xmatrix13protocol__mbt11feed__cards29strip__leading__status__emoji(_M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(title));
  const cap_title = _M0FP37xmatrix13protocol__mbt11feed__cards20capitalize__sentence(raw_title);
  const title_text = cap_title.length > 0 ? cap_title : base_provider;
  const tone = _M0FP37xmatrix13protocol__mbt11feed__cards11infer__tone(feature, title);
  const clean_url = _M0FP37xmatrix13protocol__mbt11feed__cards16safe__https__url(url);
  let label_provider;
  if (providerName === undefined) {
    label_provider = base_provider;
  } else {
    const _Some = providerName;
    const _pn = _Some;
    label_provider = _pn.length > 0 ? _pn : base_provider;
  }
  const link_label = _M0FP37xmatrix13protocol__mbt11feed__cards15open__in__label(label_provider);
  const meta = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE([], 0);
  let _tmp$2 = 1;
  while (true) {
    const i = _tmp$2;
    if (i < provider_parts.len) {
      if (i < 0 || i >= provider_parts.len) {
        $panic();
      }
      const part = provider_parts.buf[i];
      if (part.length > 0 && !_M0FP37xmatrix13protocol__mbt11feed__cards26is__generic__source__noise(_M0MPC16string6String9to__lower(part))) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(meta, _M0FP37xmatrix13protocol__mbt11feed__cards11same__words(part));
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let note_text = undefined;
  const excerpt_parts = new _M0TPB5ArrayGsE([], 0);
  if (excerpt === undefined) {
  } else {
    const _Some = excerpt;
    const _ex = _Some;
    const tex = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_ex);
    if (tex.length > 0) {
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(excerpt_parts, tex);
    }
  }
  const bullet_lines = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = details.length;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$3) {
      const raw_detail = details[_];
      _L: {
        const detail = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(raw_detail);
        if (detail.length === 0) {
          break _L;
        }
        const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards29extract__fenced__block__inner(detail);
        if (_bind$4 === undefined) {
        } else {
          const _Some = _bind$4;
          const _inner = _Some;
          if (_inner.length > 0) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(excerpt_parts, _inner);
          }
          break _L;
        }
        if (_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(detail, "- ")) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(bullet_lines, detail);
          break _L;
        }
        if (detail.length <= 120 && (meta.len < 4 && _M0FP37xmatrix13protocol__mbt11feed__cards16is__inline__fact(detail))) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(meta, _M0FP37xmatrix13protocol__mbt11feed__cards11same__words(_M0FP37xmatrix13protocol__mbt11feed__cards19clean__inline__fact(detail)));
          break _L;
        }
        const _bind$5 = note_text;
        if (_bind$5 === undefined) {
          note_text = detail;
        } else {
          if (meta.len < 4 && detail.length <= 100) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(meta, _M0FP37xmatrix13protocol__mbt11feed__cards11same__words(detail));
          } else {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(excerpt_parts, detail);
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
  if (bullet_lines.len > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(excerpt_parts, _M0FP37xmatrix13protocol__mbt11feed__cards10join__strs(bullet_lines, "\n"));
  }
  const has_url = !(clean_url === undefined);
  if (meta.len === 0 && (!has_url && base_provider.length > 0)) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(meta, _M0FP37xmatrix13protocol__mbt11feed__cards11same__words(base_provider));
  }
  const full_excerpt = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(_M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10join__strs(excerpt_parts, "\n\n")), 0, 1200);
  const out_excerpt = full_excerpt.length > 0 ? full_excerpt : undefined;
  let out_provider;
  if (providerId === undefined) {
    out_provider = undefined;
  } else {
    const _Some = providerId;
    const _pid = _Some;
    out_provider = _M0FP37xmatrix13protocol__mbt11feed__cards23is__valid__provider__id(_pid) ? _pid : undefined;
  }
  const _bind$4 = note_text;
  let out_note;
  if (_bind$4 === undefined) {
    out_note = undefined;
  } else {
    const _Some = _bind$4;
    const _nt = _Some;
    out_note = _M0FP37xmatrix13protocol__mbt11feed__cards11same__words(_nt);
  }
  let out_link;
  if (clean_url === undefined) {
    out_link = undefined;
  } else {
    const _Some = clean_url;
    const _u = _Some;
    out_link = new _M0TP37xmatrix13protocol__mbt11feed__cards16MbtEventCardLink(_u, link_label);
  }
  return new _M0TP37xmatrix13protocol__mbt11feed__cards12MbtEventCard(tone, out_provider, _M0FP37xmatrix13protocol__mbt11feed__cards11same__words(title_text), undefined, out_note, out_excerpt, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards17MbtEventCardWordsE(meta.buf, 0, meta.len)), out_link);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rank(action_lower) {
  switch (action_lower) {
    case "created": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3445;
    }
    case "prereleased": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3446;
    }
    case "published": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3447;
    }
    case "released": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3448;
    }
    case "edited": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3449;
    }
    case "unpublished": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3450;
    }
    case "deleted": {
      return _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rankN6constrS3451;
    }
    default: {
      return undefined;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards32extract__inline__markdown__links(line) {
  const links = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards21ExtractedMarkdownLinkE([], 0);
  const len = line.length;
  let cursor = 0;
  while (true) {
    if (cursor < len && links.len < 16) {
      const open_bracket = _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(line, "[", cursor);
      if (open_bracket === -1) {
        break;
      }
      const close_bracket = _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(line, "](", open_bracket + 1 | 0);
      if (close_bracket === -1) {
        break;
      }
      const nested_open = _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(line, "[", open_bracket + 1 | 0);
      if (nested_open !== -1 && nested_open < close_bracket) {
        cursor = nested_open;
        continue;
      }
      const close_paren = _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(line, ")", close_bracket + 2 | 0);
      if (close_paren === -1) {
        break;
      }
      const label = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(line, open_bracket + 1 | 0, close_bracket));
      const raw_url = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(line, close_bracket + 2 | 0, close_paren));
      const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards16safe__https__url(raw_url);
      if (_bind === undefined) {
        cursor = open_bracket + 1 | 0;
      } else {
        const _Some = _bind;
        const _url = _Some;
        if (label.length > 0) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(links, new _M0TP37xmatrix13protocol__mbt11feed__cards21ExtractedMarkdownLink(open_bracket, close_paren + 1 | 0, label, _url));
          cursor = close_paren + 1 | 0;
        } else {
          cursor = open_bracket + 1 | 0;
        }
      }
      continue;
    } else {
      break;
    }
  }
  return links;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards31unwrap__inline__markdown__links(line) {
  const links = _M0FP37xmatrix13protocol__mbt11feed__cards32extract__inline__markdown__links(line);
  if (links.len === 0) {
    return line;
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let pos = 0;
  const _bind = links.len;
  const _bind$2 = links.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const link = _bind$2[_];
      const _p = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(line, pos, link.start);
      buf.val = `${buf.val}${_p}`;
      const _p$2 = link.label;
      buf.val = `${buf.val}${_p$2}`;
      pos = link.end;
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(line, pos, line.length);
  buf.val = `${buf.val}${_p}`;
  return buf.val;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards32strip__leading__provider__prefix(text, provider_name) {
  const plen = provider_name.length;
  if (plen === 0) {
    return text;
  }
  return text.length > (plen + 1 | 0) && (_M0MPC16string6String9to__lower(_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(text, 0, plen)) === _M0MPC16string6String9to__lower(provider_name) && (plen >>> 0 < text.length ? text.charCodeAt(plen) : $oob()) === 32) ? _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(text, plen + 1 | 0, text.length)) : text;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards26parse__open__fence__marker(trimmed_line) {
  const len = trimmed_line.length;
  if (len < 3) {
    return undefined;
  }
  const c0 = 0 >>> 0 < trimmed_line.length ? trimmed_line.charCodeAt(0) : $oob();
  if (c0 !== 96 && c0 !== 126) {
    return undefined;
  }
  let run = 0;
  while (true) {
    let _tmp;
    if (run < len) {
      const _tmp$2 = run;
      _tmp = (_tmp$2 >>> 0 < trimmed_line.length ? trimmed_line.charCodeAt(_tmp$2) : $oob()) === c0;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      run = run + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (run < 3) {
    return undefined;
  }
  let _tmp = run;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < trimmed_line.length ? trimmed_line.charCodeAt(i) : $oob()) === 10) {
        return undefined;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(trimmed_line, 0, run);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards22split__legacy__details(lines) {
  const details = new _M0TPB5ArrayGsE([], 0);
  const excerpt_blocks = new _M0TPB5ArrayGsE([], 0);
  let in_fence = undefined;
  let fence_lines = new _M0TPB5ArrayGsE([], 0);
  const _bind = lines.len;
  const _bind$2 = lines.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const line = _bind$2[_];
      _L: {
        const _bind$3 = in_fence;
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _fence_marker = _Some;
          if (_M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(line) === _fence_marker) {
            const block = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10join__strs(fence_lines, "\n"));
            if (block.length > 0) {
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(excerpt_blocks, block);
            }
            in_fence = undefined;
            fence_lines = new _M0TPB5ArrayGsE([], 0);
          } else {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(fence_lines, line);
          }
          break _L;
        }
        const trimmed = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(line);
        const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards26parse__open__fence__marker(trimmed);
        if (_bind$4 === undefined) {
          if (trimmed.length > 0) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(details, trimmed);
          }
        } else {
          const _Some = _bind$4;
          const _marker = _Some;
          in_fence = _marker;
          fence_lines = new _M0TPB5ArrayGsE([], 0);
        }
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = in_fence;
  if (_bind$3 === undefined) {
  } else {
    if (fence_lines.len > 0) {
      const block = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10join__strs(fence_lines, "\n"));
      if (block.length > 0) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(excerpt_blocks, block);
      }
    }
  }
  const excerpt = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10join__strs(excerpt_blocks, "\n\n"));
  const out_excerpt = excerpt.length > 0 ? excerpt : undefined;
  return { _0: details, _1: out_excerpt };
}
function _M0FP37xmatrix13protocol__mbt11feed__cards34replace__underscores__with__spaces(s) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < s.length) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === 95) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
      } else {
        const _p = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix13protocol__mbt11feed__cards26parse__linked__event__line(provider_id, provider_name_opt, first_line, rest_lines) {
  const links = _M0FP37xmatrix13protocol__mbt11feed__cards32extract__inline__markdown__links(first_line);
  if (links.len === 0) {
    return undefined;
  }
  let provider_name;
  if (provider_name_opt === undefined) {
    provider_name = _M0FP37xmatrix13protocol__mbt11feed__cards15humanize__token(provider_id);
  } else {
    const _Some = provider_name_opt;
    const _pn = _Some;
    provider_name = _pn.length > 0 ? _pn : _M0FP37xmatrix13protocol__mbt11feed__cards15humanize__token(provider_id);
  }
  let working = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(first_line);
  if (_M0FP37xmatrix13protocol__mbt11feed__cards15str__ends__with(working, ".")) {
    working = _M0FP37xmatrix13protocol__mbt11feed__cards13trim__end__js(_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(working, 0, working.length - 1 | 0));
  }
  let primary_url = undefined;
  let working_links = _M0FP37xmatrix13protocol__mbt11feed__cards32extract__inline__markdown__links(working);
  if (working_links.len > 0) {
    const _bind = working_links;
    const _bind$2 = working_links.len - 1 | 0;
    if (_bind$2 < 0 || _bind$2 >= _bind.len) {
      $panic();
    }
    const last_link = _bind.buf[_bind$2];
    const lbl_low = _M0MPC16string6String9to__lower(last_link.label);
    const is_action_lbl = lbl_low === "details" || (lbl_low === "view" || (lbl_low === "open" || lbl_low === "link"));
    let _tmp;
    if (last_link.end === (working.length - 1 | 0)) {
      let _tmp$2;
      const _tmp$3 = working;
      const _tmp$4 = working.length - 1 | 0;
      if ((_tmp$4 >>> 0 < _tmp$3.length ? _tmp$3.charCodeAt(_tmp$4) : $oob()) === 41) {
        let _tmp$5;
        if (last_link.start >= 2) {
          let _tmp$6;
          const _tmp$7 = working;
          const _tmp$8 = last_link.start - 1 | 0;
          if ((_tmp$8 >>> 0 < _tmp$7.length ? _tmp$7.charCodeAt(_tmp$8) : $oob()) === 40) {
            let _tmp$9;
            const _tmp$10 = working;
            const _tmp$11 = last_link.start - 2 | 0;
            if ((_tmp$11 >>> 0 < _tmp$10.length ? _tmp$10.charCodeAt(_tmp$11) : $oob()) === 32) {
              _tmp$9 = is_action_lbl;
            } else {
              _tmp$9 = false;
            }
            _tmp$6 = _tmp$9;
          } else {
            _tmp$6 = false;
          }
          _tmp$5 = _tmp$6;
        } else {
          _tmp$5 = false;
        }
        _tmp$2 = _tmp$5;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      primary_url = last_link.url;
      working = _M0FP37xmatrix13protocol__mbt11feed__cards13trim__end__js(_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(working, 0, last_link.start - 2 | 0));
      working_links = _M0FP37xmatrix13protocol__mbt11feed__cards32extract__inline__markdown__links(working);
    }
  }
  let source = undefined;
  let source_url = undefined;
  let idx = working_links.len - 1 | 0;
  while (true) {
    if (idx >= 0) {
      const _bind = working_links;
      const _bind$2 = idx;
      if (_bind$2 < 0 || _bind$2 >= _bind.len) {
        $panic();
      }
      const candidate = _bind.buf[_bind$2];
      if (candidate.start >= 4 && _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(working, candidate.start - 4 | 0, candidate.start) === " in ") {
        const after = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(working, candidate.end, working.length);
        if (after.length === 0 || (_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(after, ":") || _M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(after, " "))) {
          source = candidate.label;
          source_url = candidate.url;
          working = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(`${_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(working, 0, candidate.start - 4 | 0)}${after}`);
          break;
        }
      }
      idx = idx - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const remaining_links = _M0FP37xmatrix13protocol__mbt11feed__cards32extract__inline__markdown__links(working);
  let fallback_url;
  if (remaining_links.len > 0) {
    if (0 >= remaining_links.len) {
      $panic();
    }
    fallback_url = remaining_links.buf[0].url;
  } else {
    fallback_url = source_url;
  }
  const _bind = primary_url;
  let url;
  if (_bind === undefined) {
    url = fallback_url;
  } else {
    const _Some = _bind;
    const _u = _Some;
    url = _u;
  }
  const _bind$2 = source;
  if (_bind$2 === undefined) {
    let _tmp;
    if (remaining_links.len === 1) {
      if (0 >= remaining_links.len) {
        $panic();
      }
      _tmp = _M0FP37xmatrix13protocol__mbt11feed__cards19str__contains__char(remaining_links.buf[0].label, 47);
    } else {
      _tmp = false;
    }
    if (_tmp) {
      if (0 >= remaining_links.len) {
        $panic();
      }
      source = remaining_links.buf[0].label;
    }
  }
  const plain = _M0FP37xmatrix13protocol__mbt11feed__cards32strip__leading__provider__prefix(_M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards31unwrap__inline__markdown__links(working)), provider_name);
  let fact_key = undefined;
  let fact_rank = undefined;
  const colon_idx = _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(plain, ": ", 0);
  let title = plain;
  const extra_details = new _M0TPB5ArrayGsE([], 0);
  if (colon_idx > 0) {
    const left = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(plain, 0, colon_idx));
    const right = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(plain, colon_idx + 2 | 0, plain.length));
    const is_short_state = right.length > 0 && (right.length <= 32 && !_M0FP37xmatrix13protocol__mbt11feed__cards19str__contains__char(right, 32));
    if (is_short_state) {
      const lower_left = _M0MPC16string6String9to__lower(left);
      const _bind$3 = source;
      if (_bind$3 === undefined) {
      } else {
        const _Some = _bind$3;
        const _src = _Some;
        if (_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(lower_left, "release ") && left.length > 8) {
          const release_name = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(left, 8, left.length));
          if (release_name.length > 0) {
            fact_key = `release:${_M0MPC16string6String9to__lower(_src)}:${_M0MPC16string6String9to__lower(release_name)}`;
            fact_rank = _M0FP37xmatrix13protocol__mbt11feed__cards29github__release__action__rank(_M0MPC16string6String9to__lower(right));
          }
        }
      }
      title = `${left} · ${_M0FP37xmatrix13protocol__mbt11feed__cards34replace__underscores__with__spaces(right)}`;
    } else {
      if (right.length > 0) {
        const lower_left = _M0MPC16string6String9to__lower(left);
        if (_M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower_left, "pull request") || _M0FP37xmatrix13protocol__mbt11feed__cards20has__bounded__phrase(lower_left, "issue")) {
          title = right;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(extra_details, left);
        }
      }
    }
  }
  const cleaned_rest = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = rest_lines.len;
  const _bind$4 = rest_lines.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const line = _bind$4[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(cleaned_rest, _M0FP37xmatrix13protocol__mbt11feed__cards31unwrap__inline__markdown__links(line));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards22split__legacy__details(cleaned_rest);
  const _details = _bind$5._0;
  const _excerpt = _bind$5._1;
  const combined = new _M0TPB5ArrayGsE([], 0);
  const _bind$6 = extra_details.len;
  const _bind$7 = extra_details.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$6) {
      const d = _bind$7[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(combined, d);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$8 = _details.len;
  const _bind$9 = _details.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$8) {
      const d = _bind$9[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(combined, d);
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (_excerpt === undefined) {
  } else {
    const _Some = _excerpt;
    const _ex = _Some;
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(combined, `\`\`\`\n${_ex}\n\`\`\``);
  }
  return new _M0TP37xmatrix13protocol__mbt11feed__cards21ParsedLinkedEventLine(title, source, url, combined, fact_key, fact_rank);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards29extract__sender__provider__id(sender_id) {
  if (sender_id === undefined) {
    return undefined;
  } else {
    const _Some = sender_id;
    const _s = _Some;
    if (_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(_s, "app:")) {
      const pid = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(_s, 4, _s.length);
      return _M0FP37xmatrix13protocol__mbt11feed__cards23is__valid__provider__id(pid) ? pid : undefined;
    } else {
      return undefined;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards40legacy__connector__event__fact__identity(senderId, providerName, body) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards29extract__sender__provider__id(senderId);
  let provider_id;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    provider_id = _Some;
  }
  const normalized = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards13replace__crlf(body));
  if (normalized.length === 0) {
    return undefined;
  }
  const nl = _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(normalized, "\n", 0);
  const first_line = nl === -1 ? normalized : _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(normalized, 0, nl);
  if (_M0FP37xmatrix13protocol__mbt11feed__cards19str__contains__char(first_line, 13) || _M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(first_line, "**")) {
    return undefined;
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards26parse__linked__event__line(provider_id, providerName, first_line, new _M0TPB5ArrayGsE([], 0));
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    const _parsed = _Some;
    const _bind$3 = _parsed.fact_key;
    if (_bind$3 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$3;
      const _fk = _Some$2;
      return new _M0TP37xmatrix13protocol__mbt11feed__cards15MbtFactIdentity(_fk, _parsed.fact_rank);
    }
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards19count__code__points(s) {
  const len = s.length;
  let count = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < len)) {
        const _tmp$2 = i + 1 | 0;
        const n = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
        if (n >= 56320 && n <= 57343) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards26parse__legacy__event__head(first_line) {
  const len = first_line.length;
  if (len < 5 || !_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(first_line, "**")) {
    return undefined;
  }
  let close_star = -1;
  let _tmp = 2;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < first_line.length ? first_line.charCodeAt(i) : $oob();
      if (c === 10) {
        return undefined;
      }
      if (c === 42) {
        close_star = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2;
  if (close_star <= 2) {
    _tmp$2 = true;
  } else {
    let _tmp$3;
    if ((close_star + 1 | 0) >= len) {
      _tmp$3 = true;
    } else {
      const _tmp$4 = close_star + 1 | 0;
      _tmp$3 = (_tmp$4 >>> 0 < first_line.length ? first_line.charCodeAt(_tmp$4) : $oob()) !== 42;
    }
    _tmp$2 = _tmp$3;
  }
  if (_tmp$2) {
    return undefined;
  }
  const raw_head = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(first_line, 2, close_star);
  const cp_len = _M0FP37xmatrix13protocol__mbt11feed__cards19count__code__points(raw_head);
  if (cp_len < 1 || cp_len > 120) {
    return undefined;
  }
  let pos = close_star + 2 | 0;
  if (pos === len) {
    return { _0: _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(raw_head), _1: "" };
  }
  const _tmp$3 = pos;
  if (!_M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp$3 >>> 0 < first_line.length ? first_line.charCodeAt(_tmp$3) : $oob())) {
    return undefined;
  }
  while (true) {
    let _tmp$4;
    if (pos < len) {
      const _tmp$5 = pos;
      _tmp$4 = _M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp$5 >>> 0 < first_line.length ? first_line.charCodeAt(_tmp$5) : $oob());
    } else {
      _tmp$4 = false;
    }
    if (_tmp$4) {
      pos = pos + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$4;
  if (pos >= len) {
    _tmp$4 = true;
  } else {
    const _tmp$5 = pos;
    _tmp$4 = (_tmp$5 >>> 0 < first_line.length ? first_line.charCodeAt(_tmp$5) : $oob()) !== 8212;
  }
  if (_tmp$4) {
    return undefined;
  }
  pos = pos + 1 | 0;
  let _tmp$5;
  if (pos >= len) {
    _tmp$5 = true;
  } else {
    const _tmp$6 = pos;
    _tmp$5 = !_M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp$6 >>> 0 < first_line.length ? first_line.charCodeAt(_tmp$6) : $oob());
  }
  if (_tmp$5) {
    return undefined;
  }
  while (true) {
    let _tmp$6;
    if (pos < len) {
      const _tmp$7 = pos;
      _tmp$6 = _M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp$7 >>> 0 < first_line.length ? first_line.charCodeAt(_tmp$7) : $oob());
    } else {
      _tmp$6 = false;
    }
    if (_tmp$6) {
      pos = pos + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (pos >= len || _M0FP37xmatrix13protocol__mbt11feed__cards21has__line__terminator(first_line, pos)) {
    return undefined;
  }
  return { _0: _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(raw_head), _1: _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(first_line, pos, len)) };
}
function _M0FP37xmatrix13protocol__mbt11feed__cards22is__upper__snake__code(s) {
  const len = s.length;
  if (len === 0) {
    return false;
  }
  const c0 = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (c0 < 65 || c0 > 90) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      const ok = c >= 65 && c <= 90 || (c >= 48 && c <= 57 || c === 95);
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
function _M0FP37xmatrix13protocol__mbt11feed__cards30parse__state__transition__tail(rest) {
  const arrow = _M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(rest, " → ", 0);
  if (arrow === -1) {
    return _M0FP37xmatrix13protocol__mbt11feed__cards22is__upper__snake__code(rest) ? { _0: undefined, _1: rest } : undefined;
  } else {
    const prev = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(rest, 0, arrow);
    const next = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(rest, arrow + 3 | 0, rest.length);
    return _M0FP37xmatrix13protocol__mbt11feed__cards22is__upper__snake__code(prev) && _M0FP37xmatrix13protocol__mbt11feed__cards22is__upper__snake__code(next) ? { _0: prev, _1: next } : undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards23parse__asc__product__id(detail) {
  if (!_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(detail, _M0FP37xmatrix13protocol__mbt11feed__cards23parse__asc__product__idN6prefixS3629)) {
    return undefined;
  }
  const len = detail.length;
  let pos = _M0FP37xmatrix13protocol__mbt11feed__cards23parse__asc__product__idN6prefixS3629.length;
  while (true) {
    let _tmp;
    if (pos < len) {
      const _tmp$2 = pos;
      _tmp = _M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(_tmp$2 >>> 0 < detail.length ? detail.charCodeAt(_tmp$2) : $oob());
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
  const start = pos;
  while (true) {
    if (pos < len) {
      const _tmp = pos;
      const c = _tmp >>> 0 < detail.length ? detail.charCodeAt(_tmp) : $oob();
      const ok = c >= 65 && c <= 90 || (c >= 97 && c <= 122 || (c >= 48 && c <= 57 || c === 45));
      if (ok) {
        pos = pos + 1 | 0;
      } else {
        break;
      }
      continue;
    } else {
      break;
    }
  }
  let _tmp;
  if (pos > start) {
    let _tmp$2;
    if (pos < len) {
      const _tmp$3 = pos;
      _tmp$2 = (_tmp$3 >>> 0 < detail.length ? detail.charCodeAt(_tmp$3) : $oob()) === 46;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(detail, start, pos);
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards30legacy__connector__event__card(senderId, providerName, body) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards29extract__sender__provider__id(senderId);
  let provider_id;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    provider_id = _Some;
  }
  const lines = _M0FP37xmatrix13protocol__mbt11feed__cards10split__str(_M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards13replace__crlf(body)), "\n");
  let first_line;
  if (lines.len > 0) {
    if (0 >= lines.len) {
      $panic();
    }
    first_line = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(lines.buf[0]);
  } else {
    first_line = "";
  }
  if (first_line.length === 0 || _M0FP37xmatrix13protocol__mbt11feed__cards19str__contains__char(first_line, 13)) {
    return undefined;
  }
  if (_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(first_line, "**")) {
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards26parse__legacy__event__head(first_line);
    let _bind$3;
    if (_bind$2 === undefined) {
      return undefined;
    } else {
      const _Some = _bind$2;
      _bind$3 = _Some;
    }
    const _provider_label = _bind$3._0;
    const _title = _bind$3._1;
    let index = 1;
    let url = undefined;
    if (index < lines.len) {
      const _bind$4 = index;
      if (_bind$4 < 0 || _bind$4 >= lines.len) {
        $panic();
      }
      const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards16safe__https__url(lines.buf[_bind$4]);
      if (_bind$5 === undefined) {
      } else {
        const _Some = _bind$5;
        const _u = _Some;
        url = _u;
        index = index + 1 | 0;
      }
    }
    const tail_lines = new _M0TPB5ArrayGsE([], 0);
    let _tmp = index;
    while (true) {
      const i = _tmp;
      if (i < lines.len) {
        if (i < 0 || i >= lines.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(tail_lines, lines.buf[i]);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards22split__legacy__details(tail_lines);
    const _details = _bind$4._0;
    const _excerpt = _bind$4._1;
    if (provider_id === "appstoreconnect") {
      const label_parts = _M0FP37xmatrix13protocol__mbt11feed__cards10split__str(_provider_label, " · ");
      const app_tail_parts = new _M0TPB5ArrayGsE([], 0);
      let _tmp$2 = 1;
      while (true) {
        const i = _tmp$2;
        if (i < label_parts.len) {
          if (i < 0 || i >= label_parts.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(app_tail_parts, label_parts.buf[i]);
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const app_raw = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_M0FP37xmatrix13protocol__mbt11feed__cards10join__strs(app_tail_parts, " · "));
      const app = app_raw.length > 0 ? app_raw : undefined;
      if (_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(_title, "Version state ")) {
        const rest = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(_title, "Version state ".length, _title.length);
        const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards30parse__state__transition__tail(rest);
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _x = _Some;
          const _prev = _x._0;
          const _next = _x._1;
          return _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__card(new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtAppStoreCardInput("version", app, _prev, _next, url, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined));
        }
      }
      if (_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(_title, "Build upload ")) {
        const rest = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(_title, "Build upload ".length, _title.length);
        if (_M0FP37xmatrix13protocol__mbt11feed__cards22is__upper__snake__code(rest)) {
          return _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__card(new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtAppStoreCardInput("build", app, undefined, rest, url, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined));
        }
      }
      if (_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(_title, "TestFlight external build state ")) {
        const rest = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(_title, "TestFlight external build state ".length, _title.length);
        const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards30parse__state__transition__tail(rest);
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _x = _Some;
          const _prev = _x._0;
          const _next = _x._1;
          return _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__card(new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtAppStoreCardInput("beta", app, _prev, _next, url, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined));
        }
      }
      if (_title === "TestFlight crash feedback received" || (_title === "TestFlight crash report" || (_title === "TestFlight screenshot feedback received" || _title === "TestFlight screenshot report"))) {
        const fk = _M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(_title, "TestFlight crash ") ? "crash" : "screenshot";
        return _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__card(new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtAppStoreCardInput("feedback", app, undefined, undefined, url, fk, undefined, undefined, undefined, undefined, _excerpt, undefined, undefined, undefined));
      }
      const commerce_kind = _M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(_title, "subscription review state ") ? { _0: "subscription", _1: _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(_title, "subscription review state ".length, _title.length) } : _M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(_title, "inAppPurchase review state ") ? { _0: "inAppPurchase", _1: _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(_title, "inAppPurchase review state ".length, _title.length) } : undefined;
      if (commerce_kind === undefined) {
      } else {
        const _Some = commerce_kind;
        const _x = _Some;
        const _pk = _x._0;
        const _rest = _x._1;
        const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards30parse__state__transition__tail(_rest);
        if (_bind$5 === undefined) {
        } else {
          const _Some$2 = _bind$5;
          const _x$2 = _Some$2;
          const _x$3 = _x$2._0;
          if (_x$3 === undefined) {
          } else {
            const _Some$3 = _x$3;
            const _prev = _Some$3;
            const _next = _x$2._1;
            let product_id = undefined;
            const _bind$6 = _details.len;
            const _bind$7 = _details.buf;
            let _tmp$3 = 0;
            while (true) {
              const _ = _tmp$3;
              if (_ < _bind$6) {
                const d = _bind$7[_];
                const _bind$8 = _M0FP37xmatrix13protocol__mbt11feed__cards23parse__asc__product__id(d);
                if (_bind$8 === undefined) {
                } else {
                  const _Some$4 = _bind$8;
                  const _pid = _Some$4;
                  product_id = _pid;
                  break;
                }
                _tmp$3 = _ + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            return _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__card(new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtAppStoreCardInput("commerce", app, _prev, _next, url, undefined, undefined, undefined, undefined, undefined, undefined, undefined, _pk, product_id));
          }
        }
      }
    }
    return _M0FP37xmatrix13protocol__mbt11feed__cards31generic__connector__event__card(provider_id, providerName, _provider_label, undefined, _title, url, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGsE(_details.buf, 0, _details.len)), _excerpt);
  }
  const rest_lines = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < lines.len) {
      if (i < 0 || i >= lines.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(rest_lines, lines.buf[i]);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards26parse__linked__event__line(provider_id, providerName, first_line, rest_lines);
  let linked;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    linked = _Some;
  }
  let resolved_name;
  if (providerName === undefined) {
    resolved_name = _M0FP37xmatrix13protocol__mbt11feed__cards15humanize__token(provider_id);
  } else {
    const _Some = providerName;
    const _pn = _Some;
    resolved_name = _pn.length > 0 ? _pn : _M0FP37xmatrix13protocol__mbt11feed__cards15humanize__token(provider_id);
  }
  const _bind$3 = linked.source;
  let provider_label;
  if (_bind$3 === undefined) {
    provider_label = resolved_name;
  } else {
    const _Some = _bind$3;
    const _src = _Some;
    provider_label = _src.length > 0 ? `${resolved_name} · ${_src}` : resolved_name;
  }
  const _tmp$2 = linked.title;
  const _tmp$3 = linked.url;
  const _bind$4 = linked.details;
  return _M0FP37xmatrix13protocol__mbt11feed__cards31generic__connector__event__card(provider_id, providerName, provider_label, undefined, _tmp$2, _tmp$3, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGsE(_bind$4.buf, 0, _bind$4.len)), undefined);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards21is__presentation__key(k) {
  return k === "clientVersion" || (k === "hostName" || (k === "workspace" || (k === "workspaceName" || (k === "runWorktreeBaseRef" || (k === "gitBranch" || (k === "capabilities" || (k === "goal" || (k === "model" || (k === "models" || (k === "modelsObservedAt" || (k === "effort" || (k === "pendingModel" || (k === "pendingEffort" || (k === "commands" || (k === "parameters" || (k === "parametersObservedAt" || (k === "statusChips" || (k === "usage" || (k === "activity" || (k === "files" || (k === "intent" || k === "runtimeState")))))))))))))))))))));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(v, max_len) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        const t = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_s);
        return t.length > 0 ? _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(t, 0, max_len) : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__str(s, max_len) {
  if (s === undefined) {
    return undefined;
  } else {
    const _Some = s;
    const _raw = _Some;
    const t = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_raw);
    return t.length > 0 ? _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(t, 0, max_len) : undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards22clean__text__list__val(v, lead_cap, max_len) {
  let arr;
  _L: {
    _L$2: {
      if (v === undefined) {
        break _L$2;
      } else {
        const _Some = v;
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
    return undefined;
  }
  let limit;
  if (lead_cap === undefined) {
    limit = arr.len;
  } else {
    const _Some = lead_cap;
    const _c = _Some;
    limit = _c < arr.len ? _c : arr.len;
  }
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < limit) {
      if (i < 0 || i >= arr.len) {
        $panic();
      }
      const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(arr.buf[i], max_len);
      if (_bind$2 === undefined) {
      } else {
        const _Some = _bind$2;
        const _s = _Some;
        if (!_M0MPB3Map8containsGsbE(seen, _s)) {
          _M0MPB3Map3setGsbE(seen, _s, true);
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(out, _s);
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out.len > 0 ? _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len)) : undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards31clean__agent__capabilities__val(v) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards22clean__text__list__val(v, undefined, 128);
        if (_bind === undefined) {
          return [];
        } else {
          const _Some$2 = _bind;
          const _list = _Some$2;
          return _list;
        }
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards23has__control__character(s) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < s.length) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c < 32 || c === 127) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards16has__unicode__cc(s) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < s.length) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c <= 31 || c >= 127 && c <= 159) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards18utf8__byte__length(s) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards26clean__catalog__identifier(v, max_len) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(v, max_len);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _s = _Some;
    return !_M0FP37xmatrix13protocol__mbt11feed__cards23has__control__character(_s) ? _s : undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards15dedupe__strings(items) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = items.len;
  const _bind$3 = items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      if (!_M0MPB3Map8containsGsbE(seen, item)) {
        _M0MPB3Map3setGsbE(seen, item, true);
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(out, item);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__val(v) {
  let arr;
  _L: {
    _L$2: {
      if (v === undefined) {
        break _L$2;
      } else {
        const _Some = v;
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
    return undefined;
  }
  const _bind = [];
  const seen = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  const models = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE([], 0);
  const _bind$2 = arr.len;
  const _bind$3 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const candidate_json = _bind$3[_];
      _L$2: {
        const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(candidate_json);
        let candidate;
        if (_bind$4 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$4;
          candidate = _Some;
        }
        const raw_id = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__catalog__identifier(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "id"), 160);
        const raw_model = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__catalog__identifier(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "model"), 160);
        let model_opt;
        if (raw_model === undefined) {
          model_opt = raw_id;
        } else {
          const _Some = raw_model;
          const _m = _Some;
          model_opt = _m;
        }
        let id_opt;
        if (raw_id === undefined) {
          id_opt = model_opt;
        } else {
          const _Some = raw_id;
          const _i = _Some;
          id_opt = _i;
        }
        _L$3: {
          _L$4: {
            if (id_opt === undefined) {
              break _L$4;
            } else {
              const _Some = id_opt;
              const _i = _Some;
              if (model_opt === undefined) {
                break _L$4;
              } else {
                const _Some$2 = model_opt;
                const _m = _Some$2;
                const display_name = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__catalog__identifier(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "displayName"), 160);
                const raw_aliases = new _M0TPB5ArrayGsE([], 0);
                const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "aliases");
                if (_bind$5 === undefined) {
                } else {
                  const _Some$3 = _bind$5;
                  const _x = _Some$3;
                  if (_x.$tag === 5) {
                    const _Array = _x;
                    const _als = _Array._0;
                    const _bind$6 = _als.len;
                    const _bind$7 = _als.buf;
                    let _tmp$2 = 0;
                    while (true) {
                      const _$2 = _tmp$2;
                      if (_$2 < _bind$6) {
                        const al = _bind$7[_$2];
                        const _bind$8 = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__catalog__identifier(al, 160);
                        if (_bind$8 === undefined) {
                        } else {
                          const _Some$4 = _bind$8;
                          const _s = _Some$4;
                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(raw_aliases, _s);
                        }
                        _tmp$2 = _$2 + 1 | 0;
                        continue;
                      } else {
                        break;
                      }
                    }
                  }
                }
                const key = _M0MPC16string6String9to__lower(_m);
                const _bind$6 = _M0MPB3Map3getGsiE(seen, key);
                if (_bind$6 === undefined) {
                } else {
                  const _Some$3 = _bind$6;
                  const _existing_idx = _Some$3;
                  if (_existing_idx < 0 || _existing_idx >= models.len) {
                    $panic();
                  }
                  const known = models.buf[_existing_idx];
                  const combined = new _M0TPB5ArrayGsE([], 0);
                  const _bind$7 = known.aliases;
                  if (_bind$7 === undefined) {
                  } else {
                    const _Some$4 = _bind$7;
                    const _ka = _Some$4;
                    const _bind$8 = _ka.length;
                    let _tmp$2 = 0;
                    while (true) {
                      const _$2 = _tmp$2;
                      if (_$2 < _bind$8) {
                        const a = _ka[_$2];
                        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(combined, a);
                        _tmp$2 = _$2 + 1 | 0;
                        continue;
                      } else {
                        break;
                      }
                    }
                  }
                  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(combined, _i);
                  if (display_name === undefined) {
                  } else {
                    const _Some$4 = display_name;
                    const _dn = _Some$4;
                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(combined, _dn);
                  }
                  const _bind$8 = raw_aliases.len;
                  const _bind$9 = raw_aliases.buf;
                  let _tmp$2 = 0;
                  while (true) {
                    const _$2 = _tmp$2;
                    if (_$2 < _bind$8) {
                      const a = _bind$9[_$2];
                      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(combined, a);
                      _tmp$2 = _$2 + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  const filtered = new _M0TPB5ArrayGsE([], 0);
                  const _bind$10 = _M0FP37xmatrix13protocol__mbt11feed__cards15dedupe__strings(combined);
                  const _bind$11 = _bind$10.len;
                  const _bind$12 = _bind$10.buf;
                  let _tmp$3 = 0;
                  while (true) {
                    const _$2 = _tmp$3;
                    if (_$2 < _bind$11) {
                      const name = _bind$12[_$2];
                      const _bind$13 = known.displayName;
                      let is_dn;
                      if (_bind$13 === undefined) {
                        is_dn = false;
                      } else {
                        const _Some$4 = _bind$13;
                        const _kdn = _Some$4;
                        is_dn = name === _kdn;
                      }
                      let _tmp$4;
                      const _p = known.id;
                      if (!(name === _p)) {
                        let _tmp$5;
                        const _p$2 = known.model;
                        if (!(name === _p$2)) {
                          _tmp$5 = !is_dn;
                        } else {
                          _tmp$5 = false;
                        }
                        _tmp$4 = _tmp$5;
                      } else {
                        _tmp$4 = false;
                      }
                      if (_tmp$4) {
                        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(filtered, name);
                      }
                      _tmp$3 = _$2 + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  const next_aliases = filtered.len > 0 ? _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGsE(filtered.buf, 0, filtered.len)) : known.aliases;
                  let next_default;
                  _L$5: {
                    _L$6: {
                      const _bind$13 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "isDefault");
                      if (_bind$13 === undefined) {
                        break _L$6;
                      } else {
                        const _Some$4 = _bind$13;
                        const _x = _Some$4;
                        if (_x.$tag === 1) {
                          next_default = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3787;
                        } else {
                          break _L$6;
                        }
                      }
                      break _L$5;
                    }
                    next_default = known.isDefault;
                  }
                  const _bind$13 = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfo(known.id, known.model, next_aliases, known.displayName, known.description, known.hidden, next_default, known.defaultReasoningEffort, known.supportedReasoningEfforts, known.inputModalities, known.supportsPersonality, known.upgrade, known.quotaScopes);
                  if (_existing_idx < 0 || _existing_idx >= models.len) {
                    $panic();
                  }
                  models.buf[_existing_idx] = _bind$13;
                  break _L$2;
                }
                const efforts = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards18MbtReasoningEffortE([], 0);
                const _bind$7 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "supportedReasoningEfforts");
                if (_bind$7 === undefined) {
                } else {
                  const _Some$3 = _bind$7;
                  const _x = _Some$3;
                  if (_x.$tag === 5) {
                    const _Array = _x;
                    const _eff_arr = _Array._0;
                    const _bind$8 = _eff_arr.len;
                    const _bind$9 = _eff_arr.buf;
                    let _tmp$2 = 0;
                    while (true) {
                      const _$2 = _tmp$2;
                      if (_$2 < _bind$8) {
                        const eff_json = _bind$9[_$2];
                        const _bind$10 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(eff_json);
                        if (_bind$10 === undefined) {
                        } else {
                          const _Some$4 = _bind$10;
                          const _eff_map = _Some$4;
                          const _bind$11 = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__catalog__identifier(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_eff_map, "reasoningEffort"), 80);
                          if (_bind$11 === undefined) {
                          } else {
                            const _Some$5 = _bind$11;
                            const _re = _Some$5;
                            const desc = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_eff_map, "description"), 512);
                            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(efforts, new _M0TP37xmatrix13protocol__mbt11feed__cards18MbtReasoningEffort(_re, desc));
                          }
                        }
                        _tmp$2 = _$2 + 1 | 0;
                        continue;
                      } else {
                        break;
                      }
                    }
                  }
                }
                const dedup_aliases = _M0FP37xmatrix13protocol__mbt11feed__cards15dedupe__strings(raw_aliases);
                const aliases_opt = dedup_aliases.len > 0 ? _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGsE(dedup_aliases.buf, 0, dedup_aliases.len)) : undefined;
                const raw_scopes = new _M0TPB5ArrayGsE([], 0);
                const _bind$8 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "quotaScopes");
                if (_bind$8 === undefined) {
                } else {
                  const _Some$3 = _bind$8;
                  const _x = _Some$3;
                  if (_x.$tag === 5) {
                    const _Array = _x;
                    const _sc_arr = _Array._0;
                    const _bind$9 = _sc_arr.len;
                    const _bind$10 = _sc_arr.buf;
                    let _tmp$2 = 0;
                    while (true) {
                      const _$2 = _tmp$2;
                      if (_$2 < _bind$9) {
                        const sc = _bind$10[_$2];
                        const _bind$11 = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__catalog__identifier(sc, 64);
                        if (_bind$11 === undefined) {
                        } else {
                          const _Some$4 = _bind$11;
                          const _s = _Some$4;
                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(raw_scopes, _s);
                        }
                        _tmp$2 = _$2 + 1 | 0;
                        continue;
                      } else {
                        break;
                      }
                    }
                  }
                }
                const dedup_scopes = _M0FP37xmatrix13protocol__mbt11feed__cards15dedupe__strings(raw_scopes);
                const scopes_opt = dedup_scopes.len > 0 ? _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGsE(dedup_scopes.buf, 0, dedup_scopes.len)) : undefined;
                const description = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "description"), 512);
                const default_effort = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__catalog__identifier(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "defaultReasoningEffort"), 80);
                const input_modalities = _M0FP37xmatrix13protocol__mbt11feed__cards22clean__text__list__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "inputModalities"), undefined, 32);
                const upgrade = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__catalog__identifier(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "upgrade"), 160);
                let hidden;
                _L$5: {
                  _L$6: {
                    const _bind$9 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "hidden");
                    if (_bind$9 === undefined) {
                      break _L$6;
                    } else {
                      const _Some$3 = _bind$9;
                      const _x = _Some$3;
                      switch (_x.$tag) {
                        case 1: {
                          hidden = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3788;
                          break;
                        }
                        case 2: {
                          hidden = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3789;
                          break;
                        }
                        default: {
                          break _L$6;
                        }
                      }
                    }
                    break _L$5;
                  }
                  hidden = -1;
                }
                let is_default;
                _L$6: {
                  _L$7: {
                    const _bind$9 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "isDefault");
                    if (_bind$9 === undefined) {
                      break _L$7;
                    } else {
                      const _Some$3 = _bind$9;
                      const _x = _Some$3;
                      switch (_x.$tag) {
                        case 1: {
                          is_default = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3790;
                          break;
                        }
                        case 2: {
                          is_default = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3791;
                          break;
                        }
                        default: {
                          break _L$7;
                        }
                      }
                    }
                    break _L$6;
                  }
                  is_default = -1;
                }
                let supports_personality;
                _L$7: {
                  _L$8: {
                    const _bind$9 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(candidate, "supportsPersonality");
                    if (_bind$9 === undefined) {
                      break _L$8;
                    } else {
                      const _Some$3 = _bind$9;
                      const _x = _Some$3;
                      switch (_x.$tag) {
                        case 1: {
                          supports_personality = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3792;
                          break;
                        }
                        case 2: {
                          supports_personality = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__valN6constrS3793;
                          break;
                        }
                        default: {
                          break _L$8;
                        }
                      }
                    }
                    break _L$7;
                  }
                  supports_personality = -1;
                }
                const efforts_opt = efforts.len > 0 ? _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards18MbtReasoningEffortE(efforts.buf, 0, efforts.len)) : undefined;
                const entry = new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfo(_i, _m, aliases_opt, display_name, description, hidden, is_default, default_effort, efforts_opt, input_modalities, supports_personality, upgrade, scopes_opt);
                _M0MPB3Map3setGsiE(seen, key, models.len);
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(models, entry);
              }
            }
            break _L$3;
          }
          break _L$2;
        }
        break _L$2;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(models.buf, 0, models.len));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards25is__valid__command__token(token) {
  const len = token.length;
  if (len < 2 || (len > 64 || (0 >>> 0 < token.length ? token.charCodeAt(0) : $oob()) !== 47)) {
    return false;
  }
  const c1 = 1 >>> 0 < token.length ? token.charCodeAt(1) : $oob();
  if (!(c1 >= 65 && c1 <= 90 || c1 >= 97 && c1 <= 122)) {
    return false;
  }
  let _tmp = 2;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < token.length ? token.charCodeAt(i) : $oob();
      const ok = c >= 65 && c <= 90 || (c >= 97 && c <= 122 || (c >= 48 && c <= 57 || (c === 95 || c === 45)));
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
function _M0FP37xmatrix13protocol__mbt11feed__cards20clean__commands__val(v) {
  let arr;
  _L: {
    _L$2: {
      if (v === undefined) {
        break _L$2;
      } else {
        const _Some = v;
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
    return undefined;
  }
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const commands = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards15MbtAgentCommandE([], 0);
  const _bind$2 = arr.len;
  const _bind$3 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const cand_json = _bind$3[_];
      _L$2: {
        const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(cand_json);
        let cand;
        if (_bind$4 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$4;
          cand = _Some;
        }
        const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "token"), 64);
        let raw_token;
        if (_bind$5 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$5;
          raw_token = _Some;
        }
        const token = _M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(raw_token, "/") ? raw_token : `/${raw_token}`;
        const key = _M0MPC16string6String9to__lower(token);
        if (!_M0FP37xmatrix13protocol__mbt11feed__cards25is__valid__command__token(token) || _M0MPB3Map8containsGsbE(seen, key)) {
          break _L$2;
        }
        _M0MPB3Map3setGsbE(seen, key, true);
        let mode;
        _L$3: {
          _L$4: {
            const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "mode");
            if (_bind$6 === undefined) {
              break _L$4;
            } else {
              const _Some = _bind$6;
              const _x = _Some;
              if (_x.$tag === 4) {
                const _String = _x;
                const _m = _String._0;
                mode = _m === "typed" || _m === "passthrough" ? _m : undefined;
              } else {
                break _L$4;
              }
            }
            break _L$3;
          }
          mode = undefined;
        }
        let arg_source;
        _L$4: {
          _L$5: {
            const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "argumentSource");
            if (_bind$6 === undefined) {
              break _L$5;
            } else {
              const _Some = _bind$6;
              const _x = _Some;
              if (_x.$tag === 4) {
                const _String = _x;
                const _s = _String._0;
                arg_source = _s === "agent-models" || _s === "agent-efforts" ? _s : undefined;
              } else {
                break _L$5;
              }
            }
            break _L$4;
          }
          arg_source = undefined;
        }
        const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "label"), 64);
        let label;
        if (_bind$6 === undefined) {
          label = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(token, 1, token.length);
        } else {
          const _Some = _bind$6;
          label = _Some;
        }
        const description = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "description"), 256);
        let freeform;
        _L$5: {
          _L$6: {
            const _bind$7 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "freeform");
            if (_bind$7 === undefined) {
              break _L$6;
            } else {
              const _Some = _bind$7;
              const _x = _Some;
              switch (_x.$tag) {
                case 1: {
                  freeform = _M0FP37xmatrix13protocol__mbt11feed__cards20clean__commands__valN6constrS3942;
                  break;
                }
                case 2: {
                  freeform = _M0FP37xmatrix13protocol__mbt11feed__cards20clean__commands__valN6constrS3943;
                  break;
                }
                default: {
                  break _L$6;
                }
              }
            }
            break _L$5;
          }
          freeform = -1;
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(commands, new _M0TP37xmatrix13protocol__mbt11feed__cards15MbtAgentCommand(token, label, description, mode, arg_source, freeform));
        break _L$2;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards15MbtAgentCommandE(commands.buf, 0, commands.len));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards23is__affirmative__option(s) {
  const low = _M0MPC16string6String9to__lower(s);
  return low === "on" || low === "true";
}
function _M0FP37xmatrix13protocol__mbt11feed__cards20is__negative__option(s) {
  const low = _M0MPC16string6String9to__lower(s);
  return low === "off" || low === "false";
}
function _M0FP37xmatrix13protocol__mbt11feed__cards27infer__harness__param__kind(declared_kind, options) {
  if (declared_kind === undefined) {
    if (options.length === 2) {
      let has_aff = false;
      let has_neg = false;
      const _bind = options.length;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const opt = options[_];
          if (_M0FP37xmatrix13protocol__mbt11feed__cards23is__affirmative__option(opt)) {
            has_aff = true;
          }
          if (_M0FP37xmatrix13protocol__mbt11feed__cards20is__negative__option(opt)) {
            has_neg = true;
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return has_aff && has_neg ? "boolean" : "enum";
    } else {
      return "enum";
    }
  } else {
    const _Some = declared_kind;
    return _Some;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards28harness__param__value__label(param, val) {
  const _bind = param.choices;
  if (_bind === undefined) {
    return val;
  } else {
    const _Some = _bind;
    const _choices = _Some;
    const _bind$2 = _choices.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const ch = _choices[_];
        if (ch.value === val) {
          const _bind$3 = ch.label;
          if (_bind$3 === undefined) {
            return val;
          } else {
            const _Some$2 = _bind$3;
            const _l = _Some$2;
            return _l;
          }
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return val;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards24is__authority__param__id(lower) {
  let blocked_buf = ["permission", "approv", "auth", "bypass", "unsafe", "yolo", "execute", "shell", "terminal", "spawn", "subagent", "sandbox", "secret", "credential", "token", "environment", "developer", "instruction", "command", "hook", "plugin", "mcp", "access", "network", "trust", "security", "system", "tools", "filesystem", "multiagent", "delegate", "cyber"];
  let blocked_len = 32;
  const _bind = blocked_len;
  const _bind$2 = blocked_buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const word = _bind$2[_];
      if (_M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(lower, word, 0) !== -1) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards26is__harness__parameter__id(id) {
  const len = id.length;
  if (len < 1 || len > 64) {
    return false;
  }
  const c0 = 0 >>> 0 < id.length ? id.charCodeAt(0) : $oob();
  if (!(c0 >= 65 && c0 <= 90 || c0 >= 97 && c0 <= 122)) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < id.length ? id.charCodeAt(i) : $oob();
      const ok = c >= 65 && c <= 90 || (c >= 97 && c <= 122 || (c >= 48 && c <= 57 || (c === 95 || (c === 46 || c === 45))));
      if (!ok) {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const low = _M0MPC16string6String9to__lower(id);
  if (_M0FP37xmatrix13protocol__mbt11feed__cards24is__authority__param__id(low)) {
    return false;
  }
  let _tmp$2;
  if (_M0FP37xmatrix13protocol__mbt11feed__cards20str__index__of__from(low, "model", 0) !== -1) {
    let _tmp$3;
    const _p = "model";
    if (!(low === _p)) {
      const _p$2 = "models";
      _tmp$3 = !(low === _p$2);
    } else {
      _tmp$3 = false;
    }
    _tmp$2 = _tmp$3;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    return false;
  }
  return true;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards21is__param__text__json(v, max_bytes) {
  if (v.$tag === 4) {
    const _String = v;
    const _s = _String._0;
    return _s.length > 0 && (_M0FP37xmatrix13protocol__mbt11feed__cards18utf8__byte__length(_s) <= max_bytes && (_s === _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_s) && !_M0FP37xmatrix13protocol__mbt11feed__cards16has__unicode__cc(_s))) ? _s : undefined;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards26is__valid__param__category(s) {
  const len = s.length;
  if (len === 0) {
    return false;
  }
  let pos = 0;
  if ((0 >>> 0 < s.length ? s.charCodeAt(0) : $oob()) === 95) {
    pos = 1;
  }
  const rem = len - pos | 0;
  if (rem < 1 || rem > 32) {
    return false;
  }
  const _tmp = pos;
  const first = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
  if (first < 97 || first > 122) {
    return false;
  }
  let _tmp$2 = pos + 1 | 0;
  while (true) {
    const i = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      const ok = c >= 97 && c <= 122 || (c >= 48 && c <= 57 || c === 95);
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
function _M0FP37xmatrix13protocol__mbt11feed__cards27is__allowed__parameter__key(k) {
  return k === "id" || (k === "label" || (k === "description" || (k === "category" || (k === "kind" || (k === "options" || (k === "choices" || (k === "currentValue" || (k === "notice" || k === "aliasOf"))))))));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards22clean__parameters__val(v) {
  let arr;
  _L: {
    _L$2: {
      if (v === undefined) {
        break _L$2;
      } else {
        const _Some = v;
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
    return undefined;
  }
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const params = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards19MbtHarnessParameterE([], 0);
  const _bind$2 = arr.len;
  const _bind$3 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const raw_json = _bind$3[_];
      const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(raw_json);
      let row;
      if (_bind$4 === undefined) {
        return undefined;
      } else {
        const _Some = _bind$4;
        row = _Some;
      }
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(row);
      while (true) {
        const _bind$5 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$5 === undefined) {
          break;
        } else {
          const _Some = _bind$5;
          const _x = _Some;
          const _k = _x._0;
          if (!_M0FP37xmatrix13protocol__mbt11feed__cards27is__allowed__parameter__key(_k)) {
            return undefined;
          }
          continue;
        }
      }
      let id;
      _L$2: {
        _L$3: {
          const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "id");
          if (_bind$5 === undefined) {
            break _L$3;
          } else {
            const _Some = _bind$5;
            const _x = _Some;
            if (_x.$tag === 4) {
              const _String = _x;
              const _s = _String._0;
              if (_M0FP37xmatrix13protocol__mbt11feed__cards26is__harness__parameter__id(_s) && !_M0MPB3Map8containsGsbE(seen, _s)) {
                id = _s;
              } else {
                return undefined;
              }
            } else {
              break _L$3;
            }
          }
          break _L$2;
        }
        return undefined;
      }
      const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "label");
      let label;
      if (_bind$5 === undefined) {
        return undefined;
      } else {
        const _Some = _bind$5;
        const _jv = _Some;
        const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards21is__param__text__json(_jv, 160);
        if (_bind$6 === undefined) {
          return undefined;
        } else {
          const _Some$2 = _bind$6;
          label = _Some$2;
        }
      }
      const options = new _M0TPB5ArrayGsE([], 0);
      const _bind$6 = [];
      const opt_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$6, 0, 0), undefined);
      _L$3: {
        _L$4: {
          const _bind$7 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "options");
          if (_bind$7 === undefined) {
            break _L$4;
          } else {
            const _Some = _bind$7;
            const _x = _Some;
            if (_x.$tag === 5) {
              const _Array = _x;
              const _opt_arr = _Array._0;
              if (_opt_arr.len === 0) {
                return undefined;
              }
              const _bind$8 = _opt_arr.len;
              const _bind$9 = _opt_arr.buf;
              let _tmp$2 = 0;
              while (true) {
                const _$2 = _tmp$2;
                if (_$2 < _bind$8) {
                  const oj = _bind$9[_$2];
                  const _bind$10 = _M0FP37xmatrix13protocol__mbt11feed__cards21is__param__text__json(oj, 160);
                  if (_bind$10 === undefined) {
                    return undefined;
                  } else {
                    const _Some$2 = _bind$10;
                    const _os = _Some$2;
                    if (_M0MPB3Map8containsGsbE(opt_seen, _os)) {
                      return undefined;
                    }
                    _M0MPB3Map3setGsbE(opt_seen, _os, true);
                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(options, _os);
                  }
                  _tmp$2 = _$2 + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            } else {
              break _L$4;
            }
          }
          break _L$3;
        }
        return undefined;
      }
      const fixed_opts = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGsE(options.buf, 0, options.len));
      const _bind$7 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "currentValue");
      let current_value;
      if (_bind$7 === undefined) {
        current_value = undefined;
      } else {
        const _Some = _bind$7;
        const _cv = _Some;
        const _bind$8 = _M0FP37xmatrix13protocol__mbt11feed__cards21is__param__text__json(_cv, 160);
        if (_bind$8 === undefined) {
          return undefined;
        } else {
          const _Some$2 = _bind$8;
          const _cs = _Some$2;
          if (_M0MPB3Map8containsGsbE(opt_seen, _cs)) {
            current_value = _cs;
          } else {
            return undefined;
          }
        }
      }
      const _bind$8 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "kind");
      let kind;
      if (_bind$8 === undefined) {
        kind = undefined;
      } else {
        const _Some = _bind$8;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _k = _String._0;
          if (_k === "boolean") {
            if (_M0FP37xmatrix13protocol__mbt11feed__cards27infer__harness__param__kind(undefined, fixed_opts) === "boolean") {
              kind = _k;
            } else {
              return undefined;
            }
          } else {
            if (_k === "enum") {
              kind = _k;
            } else {
              return undefined;
            }
          }
        } else {
          return undefined;
        }
      }
      const _bind$9 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "description");
      let description;
      if (_bind$9 === undefined) {
        description = undefined;
      } else {
        const _Some = _bind$9;
        const _dv = _Some;
        const _bind$10 = _M0FP37xmatrix13protocol__mbt11feed__cards21is__param__text__json(_dv, 512);
        if (_bind$10 === undefined) {
          return undefined;
        } else {
          const _Some$2 = _bind$10;
          const _ds = _Some$2;
          description = _ds;
        }
      }
      const _bind$10 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "category");
      let category;
      if (_bind$10 === undefined) {
        category = undefined;
      } else {
        const _Some = _bind$10;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _cs = _String._0;
          if (_M0FP37xmatrix13protocol__mbt11feed__cards26is__valid__param__category(_cs)) {
            category = _cs;
          } else {
            return undefined;
          }
        } else {
          return undefined;
        }
      }
      const _bind$11 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "choices");
      let choices;
      if (_bind$11 === undefined) {
        choices = undefined;
      } else {
        const _Some = _bind$11;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          const _ch_arr = _Array._0;
          if (_ch_arr.len !== options.len) {
            return undefined;
          }
          const parsed_choices = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards25MbtHarnessParameterChoiceE([], 0);
          let _tmp$2 = 0;
          while (true) {
            const idx = _tmp$2;
            if (idx < _ch_arr.len) {
              if (idx < 0 || idx >= _ch_arr.len) {
                $panic();
              }
              const _bind$12 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_ch_arr.buf[idx]);
              let ch_map;
              if (_bind$12 === undefined) {
                return undefined;
              } else {
                const _Some$2 = _bind$12;
                ch_map = _Some$2;
              }
              const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(ch_map);
              while (true) {
                const _bind$13 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
                if (_bind$13 === undefined) {
                  break;
                } else {
                  const _Some$2 = _bind$13;
                  const _x$2 = _Some$2;
                  const _ck = _x$2._0;
                  let _tmp$3;
                  const _p = "value";
                  if (!(_ck === _p)) {
                    let _tmp$4;
                    const _p$2 = "label";
                    if (!(_ck === _p$2)) {
                      const _p$3 = "description";
                      _tmp$4 = !(_ck === _p$3);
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
                  continue;
                }
              }
              let ch_val;
              _L$4: {
                _L$5: {
                  const _bind$13 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(ch_map, "value");
                  if (_bind$13 === undefined) {
                    break _L$5;
                  } else {
                    const _Some$2 = _bind$13;
                    const _x$2 = _Some$2;
                    if (_x$2.$tag === 4) {
                      const _String = _x$2;
                      const _vs = _String._0;
                      if (idx < 0 || idx >= options.len) {
                        $panic();
                      }
                      if (_vs === options.buf[idx]) {
                        ch_val = _vs;
                      } else {
                        return undefined;
                      }
                    } else {
                      break _L$5;
                    }
                  }
                  break _L$4;
                }
                return undefined;
              }
              const _bind$13 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(ch_map, "label");
              let ch_lbl;
              if (_bind$13 === undefined) {
                ch_lbl = undefined;
              } else {
                const _Some$2 = _bind$13;
                const _lv = _Some$2;
                const _bind$14 = _M0FP37xmatrix13protocol__mbt11feed__cards21is__param__text__json(_lv, 160);
                if (_bind$14 === undefined) {
                  return undefined;
                } else {
                  const _Some$3 = _bind$14;
                  const _ls = _Some$3;
                  ch_lbl = _ls;
                }
              }
              const _bind$14 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(ch_map, "description");
              let ch_desc;
              if (_bind$14 === undefined) {
                ch_desc = undefined;
              } else {
                const _Some$2 = _bind$14;
                const _dv = _Some$2;
                const _bind$15 = _M0FP37xmatrix13protocol__mbt11feed__cards21is__param__text__json(_dv, 512);
                if (_bind$15 === undefined) {
                  return undefined;
                } else {
                  const _Some$3 = _bind$15;
                  const _ds = _Some$3;
                  ch_desc = _ds;
                }
              }
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(parsed_choices, new _M0TP37xmatrix13protocol__mbt11feed__cards25MbtHarnessParameterChoice(ch_val, ch_lbl, ch_desc));
              _tmp$2 = idx + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          choices = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards25MbtHarnessParameterChoiceE(parsed_choices.buf, 0, parsed_choices.len));
        } else {
          return undefined;
        }
      }
      const _bind$12 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "notice");
      let notice;
      if (_bind$12 === undefined) {
        notice = undefined;
      } else {
        const _Some = _bind$12;
        const _nv = _Some;
        const _bind$13 = _M0FP37xmatrix13protocol__mbt11feed__cards21is__param__text__json(_nv, 160);
        if (_bind$13 === undefined) {
          return undefined;
        } else {
          const _Some$2 = _bind$13;
          const _ns = _Some$2;
          notice = _ns;
        }
      }
      const _bind$13 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "aliasOf");
      let alias_of;
      if (_bind$13 === undefined) {
        alias_of = undefined;
      } else {
        const _Some = _bind$13;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _as_ = _String._0;
          if (_M0FP37xmatrix13protocol__mbt11feed__cards26is__harness__parameter__id(_as_) && !(_as_ === id)) {
            alias_of = _as_;
          } else {
            return undefined;
          }
        } else {
          return undefined;
        }
      }
      _M0MPB3Map3setGsbE(seen, id, true);
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(params, new _M0TP37xmatrix13protocol__mbt11feed__cards19MbtHarnessParameter(id, label, description, category, kind, fixed_opts, choices, current_value, notice, alias_of));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = params.len;
  const _bind$5 = params.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const p = _bind$5[_];
      const _bind$6 = p.aliasOf;
      if (_bind$6 === undefined) {
      } else {
        const _Some = _bind$6;
        const _target = _Some;
        if (!_M0MPB3Map8containsGsbE(seen, _target)) {
          return undefined;
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards19MbtHarnessParameterE(params.buf, 0, params.len));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards42is__cursor__default__variants__placeholder(s) {
  const low = _M0MPC16string6String9to__lower(s);
  if (!_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(low, "default[") || !_M0FP37xmatrix13protocol__mbt11feed__cards15str__ends__with(low, "]")) {
    return false;
  }
  let _tmp = 8;
  while (true) {
    const i = _tmp;
    if (i < (low.length - 1 | 0)) {
      if (!_M0FP37xmatrix13protocol__mbt11feed__cards10is__js__ws(i >>> 0 < low.length ? low.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards21clean__model__id__val(v) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(v, 128);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _s = _Some;
    return _M0FP37xmatrix13protocol__mbt11feed__cards42is__cursor__default__variants__placeholder(_s) ? undefined : _s;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__id__opt__str(v) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__str(v, 128);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _s = _Some;
    return _M0FP37xmatrix13protocol__mbt11feed__cards42is__cursor__default__variants__placeholder(_s) ? undefined : _s;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards30is__default__agent__mode__chip(id, value) {
  if (id === undefined) {
    return false;
  } else {
    const _Some = id;
    const _i = _Some;
    if (value === undefined) {
      return false;
    } else {
      const _Some$2 = value;
      const _v = _Some$2;
      return _M0MPC16string6String9to__lower(_i) === "mode" && _M0MPC16string6String9to__lower(_M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_v)) === "agent";
    }
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards28is__unlisted__parameter__tag(tag_id) {
  const low = _M0MPC16string6String9to__lower(tag_id);
  if (!_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(low, _M0FP37xmatrix13protocol__mbt11feed__cards22parameter__tag__prefix)) {
    return false;
  }
  const key = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(low, _M0FP37xmatrix13protocol__mbt11feed__cards22parameter__tag__prefix.length, low.length);
  const _p = "fast";
  return !(key === _p);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards19clean__percent__val(v) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
      const _x = _Some;
      if (_x.$tag === 3) {
        const _Number = _x;
        const _n = _Number._0;
        return _n !== _n || (_n > _M0FPB18double__max__value || _n < _M0FPB18double__min__value) ? _M0DTPC16option6OptionGdE4None__ : _n < 0 ? _M0FP37xmatrix13protocol__mbt11feed__cards19clean__percent__valN6constrS4209 : _n > 100 ? _M0FP37xmatrix13protocol__mbt11feed__cards19clean__percent__valN6constrS4210 : new _M0DTPC16option6OptionGdE4Some(_n);
      } else {
        break _L;
      }
    }
  }
  return _M0DTPC16option6OptionGdE4None__;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(v) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
      const _x = _Some;
      if (_x.$tag === 3) {
        const _Number = _x;
        const _n = _Number._0;
        return !(_n !== _n || (_n > _M0FPB18double__max__value || _n < _M0FPB18double__min__value)) && _n >= 0 ? new _M0DTPC16option6OptionGdE4Some(_n) : _M0DTPC16option6OptionGdE4None__;
      } else {
        break _L;
      }
    }
  }
  return _M0DTPC16option6OptionGdE4None__;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards32clean__nonnegative__integer__val(v) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
      const _x = _Some;
      if (_x.$tag === 3) {
        const _Number = _x;
        const _n = _Number._0;
        if (!(_n !== _n || (_n > _M0FPB18double__max__value || _n < _M0FPB18double__min__value)) && _n >= 0) {
          const f = _M0MPC16double6Double5floor(_n);
          return new _M0DTPC16option6OptionGdE4Some(f === 0 ? 0 : f);
        } else {
          return _M0DTPC16option6OptionGdE4None__;
        }
      } else {
        break _L;
      }
    }
  }
  return _M0DTPC16option6OptionGdE4None__;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards38clean__safe__nonnegative__integer__val(v) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
      const _x = _Some;
      if (_x.$tag === 3) {
        const _Number = _x;
        const _n = _Number._0;
        return !(_n !== _n || (_n > _M0FPB18double__max__value || _n < _M0FPB18double__min__value)) && (_n >= 0 && (_n <= 9007199254740991 && _M0MPC16double6Double5floor(_n) === _n)) ? new _M0DTPC16option6OptionGdE4Some(_n === 0 ? 0 : _n) : _M0DTPC16option6OptionGdE4None__;
      } else {
        break _L;
      }
    }
  }
  return _M0DTPC16option6OptionGdE4None__;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards26clean__workspace__ref__val(v) {
  let rec;
  if (v === undefined) {
    return undefined;
  } else {
    const _Some = v;
    const _jv = _Some;
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_jv);
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind;
      rec = _Some$2;
    }
  }
  _L: {
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "machineId"), 256);
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "canonicalCwd"), 4096);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _mid = _Some;
      if (_bind$2 === undefined) {
        break _L;
      } else {
        const _Some$2 = _bind$2;
        const _cwd = _Some$2;
        return new _M0TP37xmatrix13protocol__mbt11feed__cards15MbtWorkspaceRef(_mid, _cwd);
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards26clean__runtime__issue__val(v) {
  let rec;
  if (v === undefined) {
    return undefined;
  } else {
    const _Some = v;
    const _jv = _Some;
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_jv);
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind;
      rec = _Some$2;
    }
  }
  let kind;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "kind");
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _k = _String._0;
          if (_k === "retrying" || (_k === "failed" || _k === "stalled")) {
            kind = _k;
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
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards38clean__safe__nonnegative__integer__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "sinceMillis"));
  if (_bind.$tag === 1) {
    const _Some = _bind;
    const _since = _Some._0;
    return new _M0TP37xmatrix13protocol__mbt11feed__cards15MbtRuntimeIssue(kind, _since);
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards27clean__runtime__notice__val(v) {
  let rec;
  if (v === undefined) {
    return undefined;
  } else {
    const _Some = v;
    const _jv = _Some;
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_jv);
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind;
      rec = _Some$2;
    }
  }
  let severity;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "severity");
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _s = _String._0;
          if (_s === "info" || (_s === "warning" || (_s === "error" || _s === "unknown"))) {
            severity = _s;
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
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards38clean__safe__nonnegative__integer__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "sinceMillis"));
  if (_bind.$tag === 1) {
    const _Some = _bind;
    const _since = _Some._0;
    return new _M0TP37xmatrix13protocol__mbt11feed__cards16MbtRuntimeNotice(severity, _since);
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards28clean__runtime__waiting__val(v) {
  let rec;
  if (v === undefined) {
    return undefined;
  } else {
    const _Some = v;
    const _jv = _Some;
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_jv);
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind;
      rec = _Some$2;
    }
  }
  let kind;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "kind");
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _k = _String._0;
          if (_k === "tool" || _k === "background") {
            kind = _k;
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
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards32clean__nonnegative__integer__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "sinceMillis"));
  let since;
  if (_bind.$tag === 1) {
    const _Some = _bind;
    since = _Some._0;
  } else {
    return undefined;
  }
  const label = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "label"), 160);
  const details = _M0FP37xmatrix13protocol__mbt11feed__cards22clean__text__list__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "details"), _M0FP37xmatrix13protocol__mbt11feed__cards28clean__runtime__waiting__valN6constrS4281, 300);
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards32clean__nonnegative__integer__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "count"));
  let count;
  if (_bind$2.$tag === 1) {
    const _Some = _bind$2;
    const _c = _Some._0;
    count = _c <= 100000 ? new _M0DTPC16option6OptionGdE4Some(_c) : _M0DTPC16option6OptionGdE4None__;
  } else {
    count = _M0DTPC16option6OptionGdE4None__;
  }
  return new _M0TP37xmatrix13protocol__mbt11feed__cards17MbtRuntimeWaiting(kind, label, count, details, since);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards26clean__runtime__state__val(v) {
  let rec;
  if (v === undefined) {
    return undefined;
  } else {
    const _Some = v;
    const _jv = _Some;
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_jv);
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind;
      rec = _Some$2;
    }
  }
  let status;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "status");
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _s = _String._0;
          if (_s === "idle" || _s === "running") {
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
  return new _M0TP37xmatrix13protocol__mbt11feed__cards15MbtRuntimeState(status, _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "source"), 128), _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "activeChannelId"), 128), _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "activeMessageId"), 128), _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "activeThreadId"), 128), _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "activeTurnId"), 128), _M0FP37xmatrix13protocol__mbt11feed__cards32clean__nonnegative__integer__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "startedAtMillis")), _M0FP37xmatrix13protocol__mbt11feed__cards32clean__nonnegative__integer__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "updatedAtMillis")), _M0FP37xmatrix13protocol__mbt11feed__cards28clean__runtime__waiting__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "waiting")), _M0FP37xmatrix13protocol__mbt11feed__cards26clean__runtime__issue__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "issue")), _M0FP37xmatrix13protocol__mbt11feed__cards27clean__runtime__notice__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "notice")));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, k, v) {
  if (v === undefined) {
    return;
  } else {
    const _Some = v;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, k, new _M0DTPC14json4Json6String(_s));
    return;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, k, v) {
  if (v.$tag === 1) {
    const _Some = v;
    const _n = _Some._0;
    const _p = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(m, k, new _M0DTPC14json4Json6Number(_n, _p));
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards14set__opt__bool(m, k, v) {
  if (v === -1) {
    return;
  } else {
    const _Some = v;
    const _b = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, k, _b ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
    return;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards18set__opt__str__arr(m, k, v) {
  if (v === undefined) {
    return;
  } else {
    const _Some = v;
    const _list = _Some;
    const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind = _list.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const s = _list[_];
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(arr, new _M0DTPC14json4Json6String(s));
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(m, k, new _M0DTPC14json4Json5Array(arr));
    return;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards24runtime__state__to__json(rs) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = rs.status;
  _M0MPB3Map3setGsRPC14json4JsonE(m, "status", new _M0DTPC14json4Json6String(_p));
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "source", rs.source);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "activeChannelId", rs.activeChannelId);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "activeMessageId", rs.activeMessageId);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "activeThreadId", rs.activeThreadId);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "activeTurnId", rs.activeTurnId);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "startedAtMillis", rs.startedAtMillis);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "updatedAtMillis", rs.updatedAtMillis);
  const _bind$2 = rs.waiting;
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _w = _Some;
    const _bind$3 = [];
    const wm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
    const _p$2 = _w.kind;
    _M0MPB3Map3setGsRPC14json4JsonE(wm, "kind", new _M0DTPC14json4Json6String(_p$2));
    _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(wm, "label", _w.label);
    _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(wm, "count", _w.count);
    _M0FP37xmatrix13protocol__mbt11feed__cards18set__opt__str__arr(wm, "details", _w.details);
    const _p$3 = _w.sinceMillis;
    const _p$4 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(wm, "sinceMillis", new _M0DTPC14json4Json6Number(_p$3, _p$4));
    _M0MPB3Map3setGsRPC14json4JsonE(m, "waiting", new _M0DTPC14json4Json6Object(wm));
  }
  const _bind$3 = rs.issue;
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _iss = _Some;
    const _bind$4 = [];
    const im = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
    const _p$2 = _iss.kind;
    _M0MPB3Map3setGsRPC14json4JsonE(im, "kind", new _M0DTPC14json4Json6String(_p$2));
    const _p$3 = _iss.sinceMillis;
    const _p$4 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(im, "sinceMillis", new _M0DTPC14json4Json6Number(_p$3, _p$4));
    _M0MPB3Map3setGsRPC14json4JsonE(m, "issue", new _M0DTPC14json4Json6Object(im));
  }
  const _bind$4 = rs.notice;
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _nt = _Some;
    const _bind$5 = [];
    const nm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
    const _p$2 = _nt.severity;
    _M0MPB3Map3setGsRPC14json4JsonE(nm, "severity", new _M0DTPC14json4Json6String(_p$2));
    const _p$3 = _nt.sinceMillis;
    const _p$4 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(nm, "sinceMillis", new _M0DTPC14json4Json6Number(_p$3, _p$4));
    _M0MPB3Map3setGsRPC14json4JsonE(m, "notice", new _M0DTPC14json4Json6Object(nm));
  }
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards14goal__to__json(g) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0FP37xmatrix13protocol__mbt11feed__cards14set__opt__bool(m, "active", g.active);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "objective", g.objective);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "status", g.status);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "updatedAt", g.updatedAt);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "reason", g.reason);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "nextAction", g.nextAction);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "tokensUsed", g.tokensUsed);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "timeUsedSeconds", g.timeUsedSeconds);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "iterationCount", g.iterationCount);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "contextUsed", g.contextUsed);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "toolCallCount", g.toolCallCount);
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards15chips__to__json(list) {
  const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = list.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const c = list[_];
      const _bind$2 = [];
      const cm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
      const _p = c.id;
      _M0MPB3Map3setGsRPC14json4JsonE(cm, "id", new _M0DTPC14json4Json6String(_p));
      const _p$2 = c.label;
      _M0MPB3Map3setGsRPC14json4JsonE(cm, "label", new _M0DTPC14json4Json6String(_p$2));
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(cm, "value", c.value);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(cm, "source", c.source);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(cm, "percent", c.percent);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(cm, "resetAt", c.resetAt);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(cm, "parameterKind", c.parameterKind);
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(arr, new _M0DTPC14json4Json6Object(cm));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPC14json4Json5Array(arr);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards23quota__usages__to__json(list) {
  const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = list.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const q = list[_];
      const _bind$2 = [];
      const qm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(qm, "label", q.label);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(qm, "window", q.window);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(qm, "used", q.used);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(qm, "limit", q.limit);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(qm, "remaining", q.remaining);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(qm, "percent", q.percent);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(qm, "resetAt", q.resetAt);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(qm, "scope", q.scope);
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(arr, new _M0DTPC14json4Json6Object(qm));
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0DTPC14json4Json5Array(arr);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards15usage__to__json(u) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "inputTokens", u.inputTokens);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "outputTokens", u.outputTokens);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "totalTokens", u.totalTokens);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "contextUsedTokens", u.contextUsedTokens);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "contextWindowTokens", u.contextWindowTokens);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "contextUsagePercent", u.contextUsagePercent);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "quotaSource", u.quotaSource);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "quotaState", u.quotaState);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "quotaObservedAt", u.quotaObservedAt);
  const _bind$2 = u.quotaUsages;
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _qu = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "quotaUsages", _M0FP37xmatrix13protocol__mbt11feed__cards23quota__usages__to__json(_qu));
  }
  const _bind$3 = u.scopedQuotaUsages;
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _squ = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "scopedQuotaUsages", _M0FP37xmatrix13protocol__mbt11feed__cards23quota__usages__to__json(_squ));
  }
  const _bind$4 = u.quotaAccount;
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _qa = _Some;
    const _bind$5 = [];
    const am = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
    _M0FP37xmatrix13protocol__mbt11feed__cards14set__opt__bool(am, "allowed", _qa.allowed);
    _M0FP37xmatrix13protocol__mbt11feed__cards14set__opt__bool(am, "windowless", _qa.windowless);
    const _bind$6 = _qa.credits;
    if (_bind$6 === undefined) {
    } else {
      const _Some$2 = _bind$6;
      const _cr = _Some$2;
      const _bind$7 = [];
      const crm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(crm, "balance", _cr.balance);
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(crm, "currency", _cr.currency);
      _M0FP37xmatrix13protocol__mbt11feed__cards14set__opt__bool(crm, "unlimited", _cr.unlimited);
      _M0MPB3Map3setGsRPC14json4JsonE(am, "credits", new _M0DTPC14json4Json6Object(crm));
    }
    const _bind$7 = _qa.resetCredits;
    if (_bind$7 === undefined) {
    } else {
      const _Some$2 = _bind$7;
      const _rc = _Some$2;
      const _bind$8 = [];
      const rcm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
      const _p = _rc.availableCount;
      const _p$2 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(rcm, "availableCount", new _M0DTPC14json4Json6Number(_p, _p$2));
      _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(rcm, "nextExpiresAt", _rc.nextExpiresAt);
      _M0MPB3Map3setGsRPC14json4JsonE(am, "resetCredits", new _M0DTPC14json4Json6Object(rcm));
    }
    _M0MPB3Map3setGsRPC14json4JsonE(m, "quotaAccount", new _M0DTPC14json4Json6Object(am));
  }
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "cachedInputTokens", u.cachedInputTokens);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "cacheCreationInputTokens", u.cacheCreationInputTokens);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "cacheReadInputTokens", u.cacheReadInputTokens);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "reasoningTokens", u.reasoningTokens);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "toolCallCount", u.toolCallCount);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__num(m, "costUsd", u.costUsd);
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards22presentation__to__json(p) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "clientVersion", p.clientVersion);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "hostName", p.hostName);
  const _bind$2 = p.workspace;
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _ws = _Some;
    const _bind$3 = [];
    const wm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
    const _p = _ws.machineId;
    _M0MPB3Map3setGsRPC14json4JsonE(wm, "machineId", new _M0DTPC14json4Json6String(_p));
    const _p$2 = _ws.canonicalCwd;
    _M0MPB3Map3setGsRPC14json4JsonE(wm, "canonicalCwd", new _M0DTPC14json4Json6String(_p$2));
    _M0MPB3Map3setGsRPC14json4JsonE(m, "workspace", new _M0DTPC14json4Json6Object(wm));
  }
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "workspaceName", p.workspaceName);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "runWorktreeBaseRef", p.runWorktreeBaseRef);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "gitBranch", p.gitBranch);
  _M0FP37xmatrix13protocol__mbt11feed__cards18set__opt__str__arr(m, "capabilities", p.capabilities);
  const _bind$3 = p.goal;
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _g = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "goal", _M0FP37xmatrix13protocol__mbt11feed__cards14goal__to__json(_g));
  }
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "model", p.model);
  const _bind$4 = p.models;
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _models = _Some;
    const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$5 = _models.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$5) {
        const mi = _models[_];
        const _bind$6 = [];
        const mm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
        const _p = mi.id;
        _M0MPB3Map3setGsRPC14json4JsonE(mm, "id", new _M0DTPC14json4Json6String(_p));
        const _p$2 = mi.model;
        _M0MPB3Map3setGsRPC14json4JsonE(mm, "model", new _M0DTPC14json4Json6String(_p$2));
        _M0FP37xmatrix13protocol__mbt11feed__cards18set__opt__str__arr(mm, "aliases", mi.aliases);
        _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(mm, "displayName", mi.displayName);
        _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(mm, "description", mi.description);
        _M0FP37xmatrix13protocol__mbt11feed__cards14set__opt__bool(mm, "hidden", mi.hidden);
        _M0FP37xmatrix13protocol__mbt11feed__cards14set__opt__bool(mm, "isDefault", mi.isDefault);
        _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(mm, "defaultReasoningEffort", mi.defaultReasoningEffort);
        const _bind$7 = mi.supportedReasoningEfforts;
        if (_bind$7 === undefined) {
        } else {
          const _Some$2 = _bind$7;
          const _effs = _Some$2;
          const earr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          const _bind$8 = _effs.length;
          let _tmp$2 = 0;
          while (true) {
            const _$2 = _tmp$2;
            if (_$2 < _bind$8) {
              const ef = _effs[_$2];
              const _bind$9 = [];
              const em = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
              const _p$3 = ef.reasoningEffort;
              _M0MPB3Map3setGsRPC14json4JsonE(em, "reasoningEffort", new _M0DTPC14json4Json6String(_p$3));
              _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(em, "description", ef.description);
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(earr, new _M0DTPC14json4Json6Object(em));
              _tmp$2 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          _M0MPB3Map3setGsRPC14json4JsonE(mm, "supportedReasoningEfforts", new _M0DTPC14json4Json5Array(earr));
        }
        _M0FP37xmatrix13protocol__mbt11feed__cards18set__opt__str__arr(mm, "inputModalities", mi.inputModalities);
        _M0FP37xmatrix13protocol__mbt11feed__cards14set__opt__bool(mm, "supportsPersonality", mi.supportsPersonality);
        _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(mm, "upgrade", mi.upgrade);
        _M0FP37xmatrix13protocol__mbt11feed__cards18set__opt__str__arr(mm, "quotaScopes", mi.quotaScopes);
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(arr, new _M0DTPC14json4Json6Object(mm));
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(m, "models", new _M0DTPC14json4Json5Array(arr));
  }
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "modelsObservedAt", p.modelsObservedAt);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "effort", p.effort);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "pendingModel", p.pendingModel);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "pendingEffort", p.pendingEffort);
  const _bind$5 = p.commands;
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _cmds = _Some;
    const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$6 = _cmds.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$6) {
        const cmd = _cmds[_];
        const _bind$7 = [];
        const cm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
        const _p = cmd.token;
        _M0MPB3Map3setGsRPC14json4JsonE(cm, "token", new _M0DTPC14json4Json6String(_p));
        const _p$2 = cmd.label;
        _M0MPB3Map3setGsRPC14json4JsonE(cm, "label", new _M0DTPC14json4Json6String(_p$2));
        _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(cm, "description", cmd.description);
        _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(cm, "mode", cmd.mode);
        _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(cm, "argumentSource", cmd.argumentSource);
        _M0FP37xmatrix13protocol__mbt11feed__cards14set__opt__bool(cm, "freeform", cmd.freeform);
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(arr, new _M0DTPC14json4Json6Object(cm));
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(m, "commands", new _M0DTPC14json4Json5Array(arr));
  }
  const _bind$6 = p.parameters;
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _params = _Some;
    const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    const _bind$7 = _params.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$7) {
        const pr = _params[_];
        const _bind$8 = [];
        const pm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
        const _p = pr.id;
        _M0MPB3Map3setGsRPC14json4JsonE(pm, "id", new _M0DTPC14json4Json6String(_p));
        const _p$2 = pr.label;
        _M0MPB3Map3setGsRPC14json4JsonE(pm, "label", new _M0DTPC14json4Json6String(_p$2));
        _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(pm, "description", pr.description);
        _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(pm, "category", pr.category);
        _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(pm, "kind", pr.kind);
        _M0FP37xmatrix13protocol__mbt11feed__cards18set__opt__str__arr(pm, "options", pr.options);
        const _bind$9 = pr.choices;
        if (_bind$9 === undefined) {
        } else {
          const _Some$2 = _bind$9;
          const _chs = _Some$2;
          const carr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          const _bind$10 = _chs.length;
          let _tmp$2 = 0;
          while (true) {
            const _$2 = _tmp$2;
            if (_$2 < _bind$10) {
              const ch = _chs[_$2];
              const _bind$11 = [];
              const chm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
              const _p$3 = ch.value;
              _M0MPB3Map3setGsRPC14json4JsonE(chm, "value", new _M0DTPC14json4Json6String(_p$3));
              _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(chm, "label", ch.label);
              _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(chm, "description", ch.description);
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(carr, new _M0DTPC14json4Json6Object(chm));
              _tmp$2 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          _M0MPB3Map3setGsRPC14json4JsonE(pm, "choices", new _M0DTPC14json4Json5Array(carr));
        }
        _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(pm, "currentValue", pr.currentValue);
        _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(pm, "notice", pr.notice);
        _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(pm, "aliasOf", pr.aliasOf);
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(arr, new _M0DTPC14json4Json6Object(pm));
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(m, "parameters", new _M0DTPC14json4Json5Array(arr));
  }
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "parametersObservedAt", p.parametersObservedAt);
  const _bind$7 = p.statusChips;
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _chips = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "statusChips", _M0FP37xmatrix13protocol__mbt11feed__cards15chips__to__json(_chips));
  }
  const _bind$8 = p.usage;
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _u = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "usage", _M0FP37xmatrix13protocol__mbt11feed__cards15usage__to__json(_u));
  }
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "activity", p.activity);
  _M0FP37xmatrix13protocol__mbt11feed__cards18set__opt__str__arr(m, "files", p.files);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "intent", p.intent);
  const _bind$9 = p.runtimeState;
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _rs = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "runtimeState", _M0FP37xmatrix13protocol__mbt11feed__cards24runtime__state__to__json(_rs));
  }
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards31message__presentation__to__json(mp) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _bind$2 = mp.goal;
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _g = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "goal", _M0FP37xmatrix13protocol__mbt11feed__cards14goal__to__json(_g));
  }
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "gitBranch", mp.gitBranch);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "model", mp.model);
  _M0FP37xmatrix13protocol__mbt11feed__cards13set__opt__str(m, "effort", mp.effort);
  const _bind$3 = mp.statusChips;
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _chips = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(m, "statusChips", _M0FP37xmatrix13protocol__mbt11feed__cards15chips__to__json(_chips));
  }
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards34agent__runtime__presentation__json(rawJson) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__runtime__state__val(_M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(rawJson));
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _rs = _Some;
    return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix13protocol__mbt11feed__cards24runtime__state__to__json(_rs), false, 0, undefined);
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards16clean__goal__val(v) {
  let rec;
  if (v === undefined) {
    return undefined;
  } else {
    const _Some = v;
    const _jv = _Some;
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_jv);
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind;
      rec = _Some$2;
    }
  }
  let active;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "active");
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        switch (_x.$tag) {
          case 1: {
            active = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__goal__valN6constrS4486;
            break;
          }
          case 2: {
            active = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__goal__valN6constrS4487;
            break;
          }
          default: {
            break _L$2;
          }
        }
      }
      break _L;
    }
    active = -1;
  }
  const objective = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "objective"), 1024);
  const status = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "status"), 128);
  const updated_at = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "updatedAt"), 64);
  const reason = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "reason"), 512);
  const next_action = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "nextAction"), 512);
  const tokens_used = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "tokensUsed"));
  const time_used = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "timeUsedSeconds"));
  const iter_count = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "iterationCount"));
  const ctx_used = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "contextUsed"));
  const tool_count = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "toolCallCount"));
  let has_any;
  if (active === -1) {
    if (objective === undefined) {
      if (status === undefined) {
        if (updated_at === undefined) {
          if (reason === undefined) {
            if (next_action === undefined) {
              if (tokens_used.$tag === 1) {
                has_any = true;
              } else {
                if (time_used.$tag === 1) {
                  has_any = true;
                } else {
                  if (iter_count.$tag === 1) {
                    has_any = true;
                  } else {
                    if (ctx_used.$tag === 1) {
                      has_any = true;
                    } else {
                      if (tool_count.$tag === 1) {
                        has_any = true;
                      } else {
                        has_any = false;
                      }
                    }
                  }
                }
              }
            } else {
              has_any = true;
            }
          } else {
            has_any = true;
          }
        } else {
          has_any = true;
        }
      } else {
        has_any = true;
      }
    } else {
      has_any = true;
    }
  } else {
    has_any = true;
  }
  return has_any ? new _M0TP37xmatrix13protocol__mbt11feed__cards13MbtGoalStatus(active, objective, status, updated_at, reason, next_action, tokens_used, time_used, iter_count, ctx_used, tool_count) : undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards25clean__status__chips__val(v) {
  let arr;
  _L: {
    _L$2: {
      if (v === undefined) {
        break _L$2;
      } else {
        const _Some = v;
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
    return undefined;
  }
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const chips = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE([], 0);
  const limit = arr.len < 16 ? arr.len : 16;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < limit) {
      _L$2: {
        if (i < 0 || i >= arr.len) {
          $panic();
        }
        const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(arr.buf[i]);
        let cand;
        if (_bind$2 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$2;
          cand = _Some;
        }
        const id_opt = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "id"), 64);
        const label_opt = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "label"), 64);
        let chip_val = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "value"), 128);
        if (id_opt === undefined) {
        } else {
          const _Some = id_opt;
          const _id_s = _Some;
          if (_M0MPC16string6String9to__lower(_id_s) === "model") {
            chip_val = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__id__opt__str(chip_val);
          }
        }
        if (_M0FP37xmatrix13protocol__mbt11feed__cards30is__default__agent__mode__chip(id_opt, chip_val)) {
          break _L$2;
        }
        if (id_opt === undefined) {
        } else {
          const _Some = id_opt;
          const _id_s = _Some;
          if (_M0FP37xmatrix13protocol__mbt11feed__cards28is__unlisted__parameter__tag(_id_s)) {
            break _L$2;
          }
        }
        const percent = _M0FP37xmatrix13protocol__mbt11feed__cards19clean__percent__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "percent"));
        _L$3: {
          _L$4: {
            if (id_opt === undefined) {
              break _L$4;
            } else {
              const _Some = id_opt;
              const _i_s = _Some;
              if (label_opt === undefined) {
                break _L$4;
              } else {
                const _Some$2 = label_opt;
                const _l_s = _Some$2;
                const _bind$3 = chip_val;
                if (_bind$3 === undefined) {
                  if (percent.$tag === 0) {
                    break _L$2;
                  }
                }
                const low_id = _M0MPC16string6String9to__lower(_i_s);
                if (_M0MPB3Map8containsGsbE(seen, low_id)) {
                  break _L$2;
                }
                _M0MPB3Map3setGsbE(seen, low_id, true);
                const source = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "source"), 64);
                const reset_at = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "resetAt"), 64);
                let param_kind;
                _L$5: {
                  _L$6: {
                    const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "parameterKind");
                    if (_bind$4 === undefined) {
                      break _L$6;
                    } else {
                      const _Some$3 = _bind$4;
                      const _x = _Some$3;
                      if (_x.$tag === 4) {
                        const _String = _x;
                        const _pk = _String._0;
                        param_kind = _pk === "boolean" || _pk === "enum" ? _pk : undefined;
                      } else {
                        break _L$6;
                      }
                    }
                    break _L$5;
                  }
                  param_kind = undefined;
                }
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(chips, new _M0TP37xmatrix13protocol__mbt11feed__cards13MbtStatusChip(_i_s, _l_s, chip_val, source, percent, reset_at, param_kind));
              }
            }
            break _L$3;
          }
          break _L$2;
        }
        break _L$2;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return chips.len > 0 ? _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE(chips.buf, 0, chips.len)) : undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards31parse__quota__observed__at__val(v) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        _L$2: {
          if (_s.length <= 40) {
            const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards14parse__iso__ms(_s);
            if (_bind.$tag === 1) {
              return _s;
            } else {
              break _L$2;
            }
          } else {
            break _L$2;
          }
        }
        return undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards20is__iso__currency__3(s) {
  if (s.length !== 3) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 3) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c < 65 || c > 90) {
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
function _M0FP37xmatrix13protocol__mbt11feed__cards31parse__llm__quota__account__val(v) {
  let row;
  if (v === undefined) {
    return undefined;
  } else {
    const _Some = v;
    const _jv = _Some;
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_jv);
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind;
      row = _Some$2;
    }
  }
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "credits");
  let credits;
  if (_bind === undefined) {
    credits = undefined;
  } else {
    const _Some = _bind;
    const _cv = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_cv);
    if (_bind$2 === undefined) {
      credits = undefined;
    } else {
      const _Some$2 = _bind$2;
      const _cm = _Some$2;
      const balance = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_cm, "balance"));
      let currency;
      _L: {
        _L$2: {
          const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_cm, "currency");
          if (_bind$3 === undefined) {
            break _L$2;
          } else {
            const _Some$3 = _bind$3;
            const _x = _Some$3;
            if (_x.$tag === 4) {
              const _String = _x;
              const _cs = _String._0;
              currency = _M0FP37xmatrix13protocol__mbt11feed__cards20is__iso__currency__3(_cs) ? _cs : undefined;
            } else {
              break _L$2;
            }
          }
          break _L;
        }
        currency = undefined;
      }
      let unlimited;
      _L$2: {
        _L$3: {
          const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_cm, "unlimited");
          if (_bind$3 === undefined) {
            break _L$3;
          } else {
            const _Some$3 = _bind$3;
            const _x = _Some$3;
            if (_x.$tag === 1) {
              unlimited = _M0FP37xmatrix13protocol__mbt11feed__cards31parse__llm__quota__account__valN6constrS4562;
            } else {
              break _L$3;
            }
          }
          break _L$2;
        }
        unlimited = -1;
      }
      credits = new _M0TP37xmatrix13protocol__mbt11feed__cards18MbtLlmQuotaCredits(balance, currency, unlimited);
    }
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "resetCredits");
  let reset_credits;
  if (_bind$2 === undefined) {
    reset_credits = undefined;
  } else {
    const _Some = _bind$2;
    const _rv = _Some;
    const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_rv);
    if (_bind$3 === undefined) {
      reset_credits = undefined;
    } else {
      const _Some$2 = _bind$3;
      const _rm = _Some$2;
      const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards38clean__safe__nonnegative__integer__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_rm, "availableCount"));
      if (_bind$4.$tag === 1) {
        const _Some$3 = _bind$4;
        const _cnt = _Some$3._0;
        const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_rm, "nextExpiresAt");
        let raw_exp;
        if (_bind$5 === undefined) {
          raw_exp = "";
        } else {
          const _Some$4 = _bind$5;
          const _x = _Some$4;
          if (_x.$tag === 4) {
            const _String = _x;
            const _es = _String._0;
            raw_exp = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_es);
          } else {
            raw_exp = "";
          }
        }
        let next_exp;
        _L: {
          _L$2: {
            if (raw_exp.length > 0) {
              if (raw_exp.length <= 40) {
                const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards14parse__iso__ms(raw_exp);
                if (_bind$6.$tag === 1) {
                  next_exp = raw_exp;
                } else {
                  break _L$2;
                }
              } else {
                break _L$2;
              }
            } else {
              break _L$2;
            }
            break _L;
          }
          next_exp = undefined;
        }
        reset_credits = new _M0TP37xmatrix13protocol__mbt11feed__cards23MbtLlmQuotaResetCredits(_cnt, next_exp);
      } else {
        reset_credits = undefined;
      }
    }
  }
  let allowed;
  _L: {
    _L$2: {
      const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "allowed");
      if (_bind$3 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        switch (_x.$tag) {
          case 1: {
            allowed = _M0FP37xmatrix13protocol__mbt11feed__cards31parse__llm__quota__account__valN6constrS4563;
            break;
          }
          case 2: {
            allowed = _M0FP37xmatrix13protocol__mbt11feed__cards31parse__llm__quota__account__valN6constrS4564;
            break;
          }
          default: {
            break _L$2;
          }
        }
      }
      break _L;
    }
    allowed = -1;
  }
  let windowless;
  _L$2: {
    _L$3: {
      const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(row, "windowless");
      if (_bind$3 === undefined) {
        break _L$3;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        if (_x.$tag === 1) {
          if (allowed === -1) {
            break _L$3;
          } else {
            const _Some$2 = allowed;
            const _x$2 = _Some$2;
            if (_x$2 === true) {
              windowless = _M0FP37xmatrix13protocol__mbt11feed__cards31parse__llm__quota__account__valN6constrS4565;
            } else {
              break _L$3;
            }
          }
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    windowless = -1;
  }
  _L$3: {
    if (allowed === -1) {
      if (windowless === -1) {
        if (credits === undefined) {
          if (reset_credits === undefined) {
            return undefined;
          } else {
            break _L$3;
          }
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
  return new _M0TP37xmatrix13protocol__mbt11feed__cards18MbtLlmQuotaAccount(allowed, windowless, credits, reset_credits);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards28has__quota__account__balance(acc) {
  if (acc === undefined) {
    return false;
  } else {
    const _Some = acc;
    const _a = _Some;
    const _bind = _a.credits;
    if (_bind === undefined) {
      return false;
    } else {
      const _Some$2 = _bind;
      const _cr = _Some$2;
      const _bind$2 = _cr.balance;
      const _bind$3 = _cr.currency;
      if (_bind$2.$tag === 1) {
        if (_bind$3 === undefined) {
          return false;
        } else {
          const _Some$3 = _bind$3;
          const _cur = _Some$3;
          return _cur.length > 0;
        }
      } else {
        return false;
      }
    }
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards25clean__quota__usages__val(v, max_windows) {
  let arr;
  _L: {
    _L$2: {
      if (v === undefined) {
        break _L$2;
      } else {
        const _Some = v;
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
    return undefined;
  }
  const quotas = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards16MbtLlmQuotaUsageE([], 0);
  const limit = arr.len < max_windows ? arr.len : max_windows;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < limit) {
      _L$2: {
        if (i < 0 || i >= arr.len) {
          $panic();
        }
        const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(arr.buf[i]);
        let cand;
        if (_bind === undefined) {
          break _L$2;
        } else {
          const _Some = _bind;
          cand = _Some;
        }
        const label = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "label"), 64);
        const window = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "window"), 64);
        const reset_at = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "resetAt"), 64);
        const scope = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "scope"), 64);
        const used = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "used"));
        const lim = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "limit"));
        const rem = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "remaining"));
        const pct = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(cand, "percent"));
        let has_any;
        if (label === undefined) {
          if (window === undefined) {
            if (reset_at === undefined) {
              if (scope === undefined) {
                if (used.$tag === 1) {
                  has_any = true;
                } else {
                  if (lim.$tag === 1) {
                    has_any = true;
                  } else {
                    if (rem.$tag === 1) {
                      has_any = true;
                    } else {
                      if (pct.$tag === 1) {
                        has_any = true;
                      } else {
                        has_any = false;
                      }
                    }
                  }
                }
              } else {
                has_any = true;
              }
            } else {
              has_any = true;
            }
          } else {
            has_any = true;
          }
        } else {
          has_any = true;
        }
        if (has_any) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(quotas, new _M0TP37xmatrix13protocol__mbt11feed__cards16MbtLlmQuotaUsage(label, window, used, lim, rem, pct, reset_at, scope));
        }
        break _L$2;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return quotas.len > 0 ? _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards16MbtLlmQuotaUsageE(quotas.buf, 0, quotas.len)) : undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards21is__usage__non__empty(u) {
  const _bind = u.inputTokens;
  if (_bind.$tag === 1) {
    return true;
  } else {
    const _bind$2 = u.outputTokens;
    if (_bind$2.$tag === 1) {
      return true;
    } else {
      const _bind$3 = u.totalTokens;
      if (_bind$3.$tag === 1) {
        return true;
      } else {
        const _bind$4 = u.contextUsedTokens;
        if (_bind$4.$tag === 1) {
          return true;
        } else {
          const _bind$5 = u.contextWindowTokens;
          if (_bind$5.$tag === 1) {
            return true;
          } else {
            const _bind$6 = u.contextUsagePercent;
            if (_bind$6.$tag === 1) {
              return true;
            } else {
              const _bind$7 = u.quotaSource;
              if (_bind$7 === undefined) {
                const _bind$8 = u.quotaState;
                if (_bind$8 === undefined) {
                  const _bind$9 = u.quotaObservedAt;
                  if (_bind$9 === undefined) {
                    const _bind$10 = u.quotaUsages;
                    if (_bind$10 === undefined) {
                      const _bind$11 = u.scopedQuotaUsages;
                      if (_bind$11 === undefined) {
                        const _bind$12 = u.quotaAccount;
                        if (_bind$12 === undefined) {
                          const _bind$13 = u.cachedInputTokens;
                          if (_bind$13.$tag === 1) {
                            return true;
                          } else {
                            const _bind$14 = u.cacheCreationInputTokens;
                            if (_bind$14.$tag === 1) {
                              return true;
                            } else {
                              const _bind$15 = u.cacheReadInputTokens;
                              if (_bind$15.$tag === 1) {
                                return true;
                              } else {
                                const _bind$16 = u.reasoningTokens;
                                if (_bind$16.$tag === 1) {
                                  return true;
                                } else {
                                  const _bind$17 = u.toolCallCount;
                                  if (_bind$17.$tag === 1) {
                                    return true;
                                  } else {
                                    const _bind$18 = u.costUsd;
                                    if (_bind$18.$tag === 1) {
                                      return true;
                                    } else {
                                      return false;
                                    }
                                  }
                                }
                              }
                            }
                          }
                        } else {
                          return true;
                        }
                      } else {
                        return true;
                      }
                    } else {
                      return true;
                    }
                  } else {
                    return true;
                  }
                } else {
                  return true;
                }
              } else {
                return true;
              }
            }
          }
        }
      }
    }
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards17clean__usage__val(v, max_quota_windows) {
  let rec;
  if (v === undefined) {
    return undefined;
  } else {
    const _Some = v;
    const _jv = _Some;
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_jv);
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind;
      rec = _Some$2;
    }
  }
  const input_tokens = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "inputTokens"));
  const output_tokens = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "outputTokens"));
  const total_tokens = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "totalTokens"));
  const ctx_used = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "contextUsedTokens"));
  const ctx_win = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "contextWindowTokens"));
  const cached_in = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "cachedInputTokens"));
  const cache_create = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "cacheCreationInputTokens"));
  const cache_read = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "cacheReadInputTokens"));
  const reasoning = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "reasoningTokens"));
  const tool_calls = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "toolCallCount"));
  const ctx_pct = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "contextUsagePercent"));
  const cost_usd = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__nonnegative__number__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "costUsd"));
  let quota_source = undefined;
  let quota_state = undefined;
  let quota_observed_at = undefined;
  let quota_usages = undefined;
  let scoped_quota_usages = undefined;
  let quota_account = undefined;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "quotaState");
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _x$2 = _String._0;
          if (_x$2 === "unknown") {
            quota_state = _M0FP37xmatrix13protocol__mbt11feed__cards17clean__usage__valN6constrS4679;
            quota_observed_at = _M0FP37xmatrix13protocol__mbt11feed__cards31parse__quota__observed__at__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "quotaObservedAt"));
          } else {
            break _L$2;
          }
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "quotaSource");
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _x$2 = _String._0;
        if (_x$2 === "provider_api") {
          const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "quotaState");
          if (_bind$2 === undefined) {
          } else {
            const _Some$2 = _bind$2;
            const _x$3 = _Some$2;
            if (_x$3.$tag === 4) {
              const _String$2 = _x$3;
              const _qs = _String$2._0;
              if (_qs === "observed" || _qs === "exhausted") {
                quota_state = _qs;
              }
            }
          }
          const qu = _M0FP37xmatrix13protocol__mbt11feed__cards25clean__quota__usages__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "quotaUsages"), max_quota_windows);
          let squ;
          _L$3: {
            _L$4: {
              const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "scopedQuotaUsages");
              if (_bind$3 === undefined) {
                break _L$4;
              } else {
                const _Some$2 = _bind$3;
                const _x$3 = _Some$2;
                if (_x$3.$tag === 5) {
                  const raw_scoped = _M0FP37xmatrix13protocol__mbt11feed__cards25clean__quota__usages__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "scopedQuotaUsages"), 16);
                  const filtered = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards16MbtLlmQuotaUsageE([], 0);
                  if (raw_scoped === undefined) {
                  } else {
                    const _Some$3 = raw_scoped;
                    const _list = _Some$3;
                    const _bind$4 = _list.length;
                    let _tmp = 0;
                    while (true) {
                      const _ = _tmp;
                      if (_ < _bind$4) {
                        const w = _list[_];
                        const _bind$5 = w.scope;
                        if (_bind$5 === undefined) {
                        } else {
                          const _Some$4 = _bind$5;
                          const _sc = _Some$4;
                          if (_sc.length > 0) {
                            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(filtered, w);
                          }
                        }
                        _tmp = _ + 1 | 0;
                        continue;
                      } else {
                        break;
                      }
                    }
                  }
                  squ = _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards16MbtLlmQuotaUsageE(filtered.buf, 0, filtered.len));
                } else {
                  break _L$4;
                }
              }
              break _L$3;
            }
            squ = undefined;
          }
          const qa = _M0FP37xmatrix13protocol__mbt11feed__cards31parse__llm__quota__account__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "quotaAccount"));
          let has_scoped;
          if (squ === undefined) {
            has_scoped = false;
          } else {
            const _Some$2 = squ;
            const _list = _Some$2;
            has_scoped = _list.length > 0;
          }
          let qa_allowed;
          if (qa === undefined) {
            qa_allowed = false;
          } else {
            const _Some$2 = qa;
            const _a = _Some$2;
            qa_allowed = _M0IPC16option6OptionPB2Eq5equalGbE(_a.allowed, _M0FP37xmatrix13protocol__mbt11feed__cards17clean__usage__valN6constrS4677);
          }
          _L$4: {
            _L$5: {
              if (qu === undefined) {
                if (has_scoped) {
                  break _L$5;
                } else {
                  if (_M0FP37xmatrix13protocol__mbt11feed__cards28has__quota__account__balance(qa)) {
                    break _L$5;
                  } else {
                    if (qa_allowed) {
                      break _L$5;
                    }
                  }
                }
              } else {
                break _L$5;
              }
              break _L$4;
            }
            quota_source = _M0FP37xmatrix13protocol__mbt11feed__cards17clean__usage__valN6constrS4678;
            quota_usages = qu;
            scoped_quota_usages = squ;
            quota_observed_at = _M0FP37xmatrix13protocol__mbt11feed__cards31parse__quota__observed__at__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "quotaObservedAt"));
            quota_account = qa;
          }
        }
      }
    }
  }
  const usage = new _M0TP37xmatrix13protocol__mbt11feed__cards11MbtLlmUsage(input_tokens, output_tokens, total_tokens, ctx_used, ctx_win, ctx_pct, quota_source, quota_state, quota_observed_at, quota_usages, scoped_quota_usages, quota_account, cached_in, cache_create, cache_read, reasoning, tool_calls, cost_usd);
  return _M0FP37xmatrix13protocol__mbt11feed__cards21is__usage__non__empty(usage) ? usage : undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards29has__provider__quota__reading(u) {
  if (u === undefined) {
    return false;
  } else {
    const _Some = u;
    const _usage = _Some;
    if (_M0IPC16option6OptionPB2Eq5equalGsE(_usage.quotaSource, _M0FP37xmatrix13protocol__mbt11feed__cards29has__provider__quota__readingN6constrS4747)) {
      const _bind = _usage.quotaUsages;
      let has_qu;
      if (_bind === undefined) {
        has_qu = false;
      } else {
        const _Some$2 = _bind;
        const _l = _Some$2;
        has_qu = _l.length > 0;
      }
      const _bind$2 = _usage.scopedQuotaUsages;
      let has_squ;
      if (_bind$2 === undefined) {
        has_squ = false;
      } else {
        const _Some$2 = _bind$2;
        const _l = _Some$2;
        has_squ = _l.length > 0;
      }
      const _bind$3 = _usage.quotaAccount;
      let qa_allowed;
      if (_bind$3 === undefined) {
        qa_allowed = false;
      } else {
        const _Some$2 = _bind$3;
        const _a = _Some$2;
        qa_allowed = _M0IPC16option6OptionPB2Eq5equalGbE(_a.allowed, _M0FP37xmatrix13protocol__mbt11feed__cards29has__provider__quota__readingN6constrS4748);
      }
      return has_qu || (has_squ || (qa_allowed || _M0FP37xmatrix13protocol__mbt11feed__cards28has__quota__account__balance(_usage.quotaAccount)));
    } else {
      return false;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards17local__llm__usage(u) {
  if (u === undefined) {
    return undefined;
  } else {
    const _Some = u;
    const _usage = _Some;
    const local_only = new _M0TP37xmatrix13protocol__mbt11feed__cards11MbtLlmUsage(_usage.inputTokens, _usage.outputTokens, _usage.totalTokens, _usage.contextUsedTokens, _usage.contextWindowTokens, _usage.contextUsagePercent, undefined, undefined, undefined, undefined, undefined, undefined, _usage.cachedInputTokens, _usage.cacheCreationInputTokens, _usage.cacheReadInputTokens, _usage.reasoningTokens, _usage.toolCallCount, _usage.costUsd);
    return _M0FP37xmatrix13protocol__mbt11feed__cards21is__usage__non__empty(local_only) ? local_only : undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards32without__untrusted__quota__usage(u) {
  return u === undefined ? undefined : _M0FP37xmatrix13protocol__mbt11feed__cards29has__provider__quota__reading(u) ? u : _M0FP37xmatrix13protocol__mbt11feed__cards17local__llm__usage(u);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards10or__double(patch, base) {
  if (patch.$tag === 1) {
    const _Some = patch;
    const _v = _Some._0;
    return new _M0DTPC16option6OptionGdE4Some(_v);
  } else {
    return base;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards7or__str(patch, base) {
  if (patch === undefined) {
    return base;
  } else {
    const _Some = patch;
    const _v = _Some;
    return _v;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards14overlay__usage(base, patch) {
  const _tmp = _M0FP37xmatrix13protocol__mbt11feed__cards10or__double(patch.inputTokens, base.inputTokens);
  const _tmp$2 = _M0FP37xmatrix13protocol__mbt11feed__cards10or__double(patch.outputTokens, base.outputTokens);
  const _tmp$3 = _M0FP37xmatrix13protocol__mbt11feed__cards10or__double(patch.totalTokens, base.totalTokens);
  const _tmp$4 = _M0FP37xmatrix13protocol__mbt11feed__cards10or__double(patch.contextUsedTokens, base.contextUsedTokens);
  const _tmp$5 = _M0FP37xmatrix13protocol__mbt11feed__cards10or__double(patch.contextWindowTokens, base.contextWindowTokens);
  const _tmp$6 = _M0FP37xmatrix13protocol__mbt11feed__cards10or__double(patch.contextUsagePercent, base.contextUsagePercent);
  const _tmp$7 = _M0FP37xmatrix13protocol__mbt11feed__cards7or__str(patch.quotaSource, base.quotaSource);
  const _tmp$8 = _M0FP37xmatrix13protocol__mbt11feed__cards7or__str(patch.quotaState, base.quotaState);
  const _tmp$9 = _M0FP37xmatrix13protocol__mbt11feed__cards7or__str(patch.quotaObservedAt, base.quotaObservedAt);
  const _bind = patch.quotaUsages;
  let _tmp$10;
  if (_bind === undefined) {
    _tmp$10 = base.quotaUsages;
  } else {
    const _Some = _bind;
    const _v = _Some;
    _tmp$10 = _v;
  }
  const _tmp$11 = _tmp$10;
  const _bind$2 = patch.scopedQuotaUsages;
  let _tmp$12;
  if (_bind$2 === undefined) {
    _tmp$12 = base.scopedQuotaUsages;
  } else {
    const _Some = _bind$2;
    const _v = _Some;
    _tmp$12 = _v;
  }
  const _tmp$13 = _tmp$12;
  const _bind$3 = patch.quotaAccount;
  let _tmp$14;
  if (_bind$3 === undefined) {
    _tmp$14 = base.quotaAccount;
  } else {
    const _Some = _bind$3;
    const _v = _Some;
    _tmp$14 = _v;
  }
  return new _M0TP37xmatrix13protocol__mbt11feed__cards11MbtLlmUsage(_tmp, _tmp$2, _tmp$3, _tmp$4, _tmp$5, _tmp$6, _tmp$7, _tmp$8, _tmp$9, _tmp$11, _tmp$13, _tmp$14, _M0FP37xmatrix13protocol__mbt11feed__cards10or__double(patch.cachedInputTokens, base.cachedInputTokens), _M0FP37xmatrix13protocol__mbt11feed__cards10or__double(patch.cacheCreationInputTokens, base.cacheCreationInputTokens), _M0FP37xmatrix13protocol__mbt11feed__cards10or__double(patch.cacheReadInputTokens, base.cacheReadInputTokens), _M0FP37xmatrix13protocol__mbt11feed__cards10or__double(patch.reasoningTokens, base.reasoningTokens), _M0FP37xmatrix13protocol__mbt11feed__cards10or__double(patch.toolCallCount, base.toolCallCount), _M0FP37xmatrix13protocol__mbt11feed__cards10or__double(patch.costUsd, base.costUsd));
}
function _M0FP37xmatrix13protocol__mbt11feed__cards32merge__usage__preferring__quotas(current_in, incoming_in) {
  const current = _M0FP37xmatrix13protocol__mbt11feed__cards32without__untrusted__quota__usage(current_in);
  const incoming = _M0FP37xmatrix13protocol__mbt11feed__cards32without__untrusted__quota__usage(incoming_in);
  let inc;
  if (incoming === undefined) {
    return current;
  } else {
    const _Some = incoming;
    const _u = _Some;
    if (_M0FP37xmatrix13protocol__mbt11feed__cards21is__usage__non__empty(_u)) {
      inc = _u;
    } else {
      return current;
    }
  }
  let cur;
  if (current === undefined) {
    return inc;
  } else {
    const _Some = current;
    cur = _Some;
  }
  if (_M0FP37xmatrix13protocol__mbt11feed__cards29has__provider__quota__reading(inc)) {
    const _bind = cur.quotaObservedAt;
    let prev_ms;
    if (_bind === undefined) {
      prev_ms = _M0DTPC16option6OptionGdE4None__;
    } else {
      const _Some = _bind;
      const _s = _Some;
      prev_ms = _M0FP37xmatrix13protocol__mbt11feed__cards14parse__iso__ms(_s);
    }
    const _bind$2 = inc.quotaObservedAt;
    let inc_ms;
    if (_bind$2 === undefined) {
      inc_ms = _M0DTPC16option6OptionGdE4None__;
    } else {
      const _Some = _bind$2;
      const _s = _Some;
      inc_ms = _M0FP37xmatrix13protocol__mbt11feed__cards14parse__iso__ms(_s);
    }
    if (prev_ms.$tag === 1) {
      const _Some = prev_ms;
      const _p_t = _Some._0;
      if (inc_ms.$tag === 1) {
        const _Some$2 = inc_ms;
        const _i_t = _Some$2._0;
        if (_i_t < _p_t) {
          const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards17local__llm__usage(inc);
          let _tmp;
          if (_bind$3 === undefined) {
            _tmp = cur;
          } else {
            const _Some$3 = _bind$3;
            const _loc = _Some$3;
            _tmp = _M0FP37xmatrix13protocol__mbt11feed__cards14overlay__usage(cur, _loc);
          }
          return _tmp;
        }
      }
    }
    const rest = new _M0TP37xmatrix13protocol__mbt11feed__cards11MbtLlmUsage(cur.inputTokens, cur.outputTokens, cur.totalTokens, cur.contextUsedTokens, cur.contextWindowTokens, cur.contextUsagePercent, cur.quotaSource, cur.quotaState, undefined, cur.quotaUsages, undefined, cur.quotaAccount, cur.cachedInputTokens, cur.cacheCreationInputTokens, cur.cacheReadInputTokens, cur.reasoningTokens, cur.toolCallCount, cur.costUsd);
    const merged = _M0FP37xmatrix13protocol__mbt11feed__cards14overlay__usage(rest, inc);
    return new _M0TP37xmatrix13protocol__mbt11feed__cards11MbtLlmUsage(merged.inputTokens, merged.outputTokens, merged.totalTokens, merged.contextUsedTokens, merged.contextWindowTokens, merged.contextUsagePercent, merged.quotaSource, merged.quotaState, inc.quotaObservedAt, merged.quotaUsages, merged.scopedQuotaUsages, merged.quotaAccount, merged.cachedInputTokens, merged.cacheCreationInputTokens, merged.cacheReadInputTokens, merged.reasoningTokens, merged.toolCallCount, merged.costUsd);
  }
  const _bind = cur.quotaUsages;
  let cur_has_qu;
  if (_bind === undefined) {
    cur_has_qu = false;
  } else {
    const _Some = _bind;
    const _l = _Some;
    cur_has_qu = _l.length > 0;
  }
  const merged = _M0FP37xmatrix13protocol__mbt11feed__cards14overlay__usage(cur, inc);
  return cur_has_qu ? new _M0TP37xmatrix13protocol__mbt11feed__cards11MbtLlmUsage(merged.inputTokens, merged.outputTokens, merged.totalTokens, merged.contextUsedTokens, merged.contextWindowTokens, merged.contextUsagePercent, merged.quotaSource, merged.quotaState, merged.quotaObservedAt, cur.quotaUsages, merged.scopedQuotaUsages, merged.quotaAccount, merged.cachedInputTokens, merged.cacheCreationInputTokens, merged.cacheReadInputTokens, merged.reasoningTokens, merged.toolCallCount, merged.costUsd) : merged;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards19agent__model__label(model, hasModels, models, existingLabel) {
  if (hasModels) {
    const _bind = models.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const item = models[_];
        if (item.id === model) {
          const _bind$2 = item.displayName;
          if (_bind$2 === undefined) {
            return model;
          } else {
            const _Some = _bind$2;
            const _dn = _Some;
            const t = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_dn);
            if (t.length > 0) {
              return t;
            } else {
              return model;
            }
          }
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return model;
  }
  if (existingLabel === undefined) {
    return model;
  } else {
    const _Some = existingLabel;
    const _el = _Some;
    const t = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_el);
    return t.length > 0 ? t : model;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards34agent__model__label__from__catalog(model, models, existing_label) {
  if (models === undefined) {
    if (existing_label === undefined) {
      return model;
    } else {
      const _Some = existing_label;
      const _el = _Some;
      const t = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_el);
      return t.length > 0 ? t : model;
    }
  } else {
    const _Some = models;
    const _list = _Some;
    const _bind = _list.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const item = _list[_];
        if (item.id === model) {
          const _bind$2 = item.displayName;
          if (_bind$2 === undefined) {
            return model;
          } else {
            const _Some$2 = _bind$2;
            const _dn = _Some$2;
            const t = _M0FP37xmatrix13protocol__mbt11feed__cards8trim__js(_dn);
            if (t.length > 0) {
              return t;
            } else {
              return model;
            }
          }
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return model;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards18model__chip__label(chips) {
  if (chips === undefined) {
    return undefined;
  } else {
    const _Some = chips;
    const _list = _Some;
    const _bind = _list.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const chip = _list[_];
        if (_M0MPC16string6String9to__lower(chip.id) === "model") {
          return chip.value;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards34status__chips__from__model__effort(model, effort, existing, models, keep_existing_model_label, fallback_model_label, max_chips) {
  let existing_model = undefined;
  let existing_effort = undefined;
  if (existing === undefined) {
  } else {
    const _Some = existing;
    const _list = _Some;
    const _bind = _list.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const chip = _list[_];
        const low = _M0MPC16string6String9to__lower(chip.id);
        _L: {
          _L$2: {
            if (low === "model") {
              const _bind$2 = existing_model;
              if (_bind$2 === undefined) {
                existing_model = chip;
              } else {
                break _L$2;
              }
            } else {
              break _L$2;
            }
            break _L;
          }
          if (low === "effort") {
            const _bind$2 = existing_effort;
            if (_bind$2 === undefined) {
              existing_effort = chip;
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
  let retained_label;
  if (keep_existing_model_label) {
    if (fallback_model_label === undefined) {
      const _bind = existing_model;
      if (_bind === undefined) {
        retained_label = undefined;
      } else {
        const _Some = _bind;
        const _em = _Some;
        retained_label = _em.value;
      }
    } else {
      const _Some = fallback_model_label;
      const _fl = _Some;
      retained_label = _fl;
    }
  } else {
    retained_label = undefined;
  }
  const built_ins = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE([], 0);
  if (model === undefined) {
  } else {
    const _Some = model;
    const _m = _Some;
    if (_m.length > 0) {
      const _bind = existing_model;
      let lbl;
      if (_bind === undefined) {
        lbl = "Model";
      } else {
        const _Some$2 = _bind;
        const _em = _Some$2;
        lbl = _em.label.length > 0 ? _em.label : "Model";
      }
      const val = _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(_M0FP37xmatrix13protocol__mbt11feed__cards34agent__model__label__from__catalog(_m, models, retained_label), 0, 128);
      const _bind$2 = existing_model;
      let _tmp;
      if (_bind$2 === undefined) {
        _tmp = undefined;
      } else {
        const _Some$2 = _bind$2;
        const _em = _Some$2;
        _tmp = _em.source;
      }
      const _tmp$2 = _tmp;
      const _bind$3 = existing_model;
      let _tmp$3;
      if (_bind$3 === undefined) {
        _tmp$3 = _M0DTPC16option6OptionGdE4None__;
      } else {
        const _Some$2 = _bind$3;
        const _em = _Some$2;
        _tmp$3 = _em.percent;
      }
      const _tmp$4 = _tmp$3;
      const _bind$4 = existing_model;
      let _tmp$5;
      if (_bind$4 === undefined) {
        _tmp$5 = undefined;
      } else {
        const _Some$2 = _bind$4;
        const _em = _Some$2;
        _tmp$5 = _em.resetAt;
      }
      const _tmp$6 = _tmp$5;
      const _bind$5 = existing_model;
      let _tmp$7;
      if (_bind$5 === undefined) {
        _tmp$7 = undefined;
      } else {
        const _Some$2 = _bind$5;
        const _em = _Some$2;
        _tmp$7 = _em.parameterKind;
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(built_ins, new _M0TP37xmatrix13protocol__mbt11feed__cards13MbtStatusChip("model", lbl, val, _tmp$2, _tmp$4, _tmp$6, _tmp$7));
    }
  }
  if (effort === undefined) {
  } else {
    const _Some = effort;
    const _e = _Some;
    if (_e.length > 0) {
      const _bind = existing_effort;
      let lbl;
      if (_bind === undefined) {
        lbl = "Effort";
      } else {
        const _Some$2 = _bind;
        const _ee = _Some$2;
        lbl = _ee.label.length > 0 ? _ee.label : "Effort";
      }
      const _bind$2 = existing_effort;
      let _tmp;
      if (_bind$2 === undefined) {
        _tmp = undefined;
      } else {
        const _Some$2 = _bind$2;
        const _ee = _Some$2;
        _tmp = _ee.source;
      }
      const _tmp$2 = _tmp;
      const _bind$3 = existing_effort;
      let _tmp$3;
      if (_bind$3 === undefined) {
        _tmp$3 = _M0DTPC16option6OptionGdE4None__;
      } else {
        const _Some$2 = _bind$3;
        const _ee = _Some$2;
        _tmp$3 = _ee.percent;
      }
      const _tmp$4 = _tmp$3;
      const _bind$4 = existing_effort;
      let _tmp$5;
      if (_bind$4 === undefined) {
        _tmp$5 = undefined;
      } else {
        const _Some$2 = _bind$4;
        const _ee = _Some$2;
        _tmp$5 = _ee.resetAt;
      }
      const _tmp$6 = _tmp$5;
      const _bind$5 = existing_effort;
      let _tmp$7;
      if (_bind$5 === undefined) {
        _tmp$7 = undefined;
      } else {
        const _Some$2 = _bind$5;
        const _ee = _Some$2;
        _tmp$7 = _ee.parameterKind;
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(built_ins, new _M0TP37xmatrix13protocol__mbt11feed__cards13MbtStatusChip("effort", lbl, _e, _tmp$2, _tmp$4, _tmp$6, _tmp$7));
    }
  }
  const raw_limit = max_chips - built_ins.len | 0;
  const dynamic_limit = raw_limit > 0 ? raw_limit : 0;
  const chips = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE([], 0);
  if (existing === undefined) {
  } else {
    const _Some = existing;
    const _list = _Some;
    const _bind = _list.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const chip = _list[_];
        if (chips.len >= dynamic_limit) {
          break;
        }
        const low = _M0MPC16string6String9to__lower(chip.id);
        let _tmp$2;
        const _p = "model";
        if (!(low === _p)) {
          const _p$2 = "effort";
          _tmp$2 = !(low === _p$2);
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(chips, chip);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind = built_ins.len;
  const _bind$2 = built_ins.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const bi = _bind$2[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(chips, bi);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return chips.len > 0 ? _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE(chips.buf, 0, chips.len)) : undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards28without__quota__meter__chips(chips) {
  if (chips === undefined) {
    return undefined;
  } else {
    const _Some = chips;
    const _list = _Some;
    const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE([], 0);
    const _bind = _list.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const chip = _list[_];
        if (!_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(_M0MPC16string6String9to__lower(chip.id), "quota:")) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(out, chip);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out.len > 0 ? _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE(out.buf, 0, out.len)) : undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards35without__stale__usage__meter__chips(chips, usage, clear_all) {
  let has_quota;
  if (usage === undefined) {
    has_quota = false;
  } else {
    const _Some = usage;
    const _u = _Some;
    const _bind = _u.quotaUsages;
    if (_bind === undefined) {
      has_quota = false;
    } else {
      const _Some$2 = _bind;
      const _l = _Some$2;
      has_quota = _l.length > 0;
    }
  }
  let has_ctx;
  if (usage === undefined) {
    has_ctx = false;
  } else {
    const _Some = usage;
    const _u = _Some;
    const _bind = _u.contextUsagePercent;
    if (_bind.$tag === 1) {
      has_ctx = true;
    } else {
      const _bind$2 = _u.contextUsedTokens;
      if (_bind$2.$tag === 1) {
        const _bind$3 = _u.contextWindowTokens;
        if (_bind$3.$tag === 1) {
          has_ctx = true;
        } else {
          has_ctx = false;
        }
      } else {
        has_ctx = false;
      }
    }
  }
  const refresh_quota = clear_all || has_quota;
  const refresh_ctx = clear_all || has_ctx;
  if (chips === undefined) {
    return undefined;
  } else {
    const _Some = chips;
    const _list = _Some;
    if (_list.length === 0 || !refresh_quota && !refresh_ctx) {
      return chips;
    }
    const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE([], 0);
    const _bind = _list.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const chip = _list[_];
        const low = _M0MPC16string6String9to__lower(chip.id);
        const drop_q = refresh_quota && _M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(low, "quota:");
        const drop_c = refresh_ctx && low === "ctx";
        if (!drop_q && !drop_c) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(out, chip);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out.len > 0 ? _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE(out.buf, 0, out.len)) : undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards16is__param__shown(param) {
  const _bind = param.currentValue;
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _cv = _Some;
    const kind = _M0FP37xmatrix13protocol__mbt11feed__cards27infer__harness__param__kind(param.kind, param.options);
    return kind === "enum" || _M0FP37xmatrix13protocol__mbt11feed__cards23is__affirmative__option(_cv);
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards22with__parameter__chips(parameters, chips, previous_raw_chips) {
  const base = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE([], 0);
  const _bind = [];
  const taken = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  if (chips === undefined) {
  } else {
    const _Some = chips;
    const _list = _Some;
    const _bind$2 = _list.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const chip = _list[_];
        if (!_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(chip.id, _M0FP37xmatrix13protocol__mbt11feed__cards22parameter__tag__prefix)) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(base, chip);
          _M0MPB3Map3setGsbE(taken, _M0MPC16string6String9to__lower(chip.id), true);
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const derived = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE([], 0);
  if (parameters === undefined) {
    if (previous_raw_chips === undefined) {
    } else {
      const _Some = previous_raw_chips;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _prev_arr = _Array._0;
        const _bind$2 = _prev_arr.len;
        const _bind$3 = _prev_arr.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind$2) {
            const prev_el = _bind$3[_];
            const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(prev_el);
            if (_bind$4 === undefined) {
            } else {
              const _Some$2 = _bind$4;
              const _pm = _Some$2;
              const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_pm, "id");
              if (_bind$5 === undefined) {
              } else {
                const _Some$3 = _bind$5;
                const _x$2 = _Some$3;
                if (_x$2.$tag === 4) {
                  const _String = _x$2;
                  const _pid = _String._0;
                  if (_M0FP37xmatrix13protocol__mbt11feed__cards17str__starts__with(_pid, _M0FP37xmatrix13protocol__mbt11feed__cards22parameter__tag__prefix) && !_M0FP37xmatrix13protocol__mbt11feed__cards28is__unlisted__parameter__tag(_pid)) {
                    const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_pm, "label");
                    let lbl;
                    if (_bind$6 === undefined) {
                      lbl = "";
                    } else {
                      const _Some$4 = _bind$6;
                      const _x$3 = _Some$4;
                      if (_x$3.$tag === 4) {
                        const _String$2 = _x$3;
                        lbl = _String$2._0;
                      } else {
                        lbl = "";
                      }
                    }
                    let val;
                    _L: {
                      _L$2: {
                        const _bind$7 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_pm, "value");
                        if (_bind$7 === undefined) {
                          break _L$2;
                        } else {
                          const _Some$4 = _bind$7;
                          const _x$3 = _Some$4;
                          if (_x$3.$tag === 4) {
                            const _String$2 = _x$3;
                            const _vs = _String$2._0;
                            val = _vs;
                          } else {
                            break _L$2;
                          }
                        }
                        break _L;
                      }
                      val = undefined;
                    }
                    let src;
                    _L$2: {
                      _L$3: {
                        const _bind$7 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_pm, "source");
                        if (_bind$7 === undefined) {
                          break _L$3;
                        } else {
                          const _Some$4 = _bind$7;
                          const _x$3 = _Some$4;
                          if (_x$3.$tag === 4) {
                            const _String$2 = _x$3;
                            const _ss = _String$2._0;
                            src = _ss;
                          } else {
                            break _L$3;
                          }
                        }
                        break _L$2;
                      }
                      src = undefined;
                    }
                    const pct = _M0FP37xmatrix13protocol__mbt11feed__cards19clean__percent__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_pm, "percent"));
                    let rst;
                    _L$3: {
                      _L$4: {
                        const _bind$7 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_pm, "resetAt");
                        if (_bind$7 === undefined) {
                          break _L$4;
                        } else {
                          const _Some$4 = _bind$7;
                          const _x$3 = _Some$4;
                          if (_x$3.$tag === 4) {
                            const _String$2 = _x$3;
                            const _rs = _String$2._0;
                            rst = _rs;
                          } else {
                            break _L$4;
                          }
                        }
                        break _L$3;
                      }
                      rst = undefined;
                    }
                    let pk;
                    _L$4: {
                      _L$5: {
                        const _bind$7 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_pm, "parameterKind");
                        if (_bind$7 === undefined) {
                          break _L$5;
                        } else {
                          const _Some$4 = _bind$7;
                          const _x$3 = _Some$4;
                          if (_x$3.$tag === 4) {
                            const _String$2 = _x$3;
                            const _pks = _String$2._0;
                            pk = _pks === "boolean" || _pks === "enum" ? _pks : undefined;
                          } else {
                            break _L$5;
                          }
                        }
                        break _L$4;
                      }
                      pk = undefined;
                    }
                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(derived, new _M0TP37xmatrix13protocol__mbt11feed__cards13MbtStatusChip(_pid, lbl, val, src, pct, rst, pk));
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
  } else {
    const _Some = parameters;
    const _param_list = _Some;
    const _bind$2 = [];
    const covered = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
    const _bind$3 = _param_list.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const p = _param_list[_];
        const _bind$4 = p.aliasOf;
        if (_bind$4 === undefined) {
        } else {
          const _Some$2 = _bind$4;
          const _target = _Some$2;
          const _p = p.id;
          const _bind$5 = _p === "fast" ? _M0FP37xmatrix13protocol__mbt11feed__cards25parameter__tag__rule__forN6constrS4204 : undefined;
          if (_bind$5 === undefined) {
          } else {
            if (_M0FP37xmatrix13protocol__mbt11feed__cards16is__param__shown(p)) {
              _M0MPB3Map3setGsbE(covered, _target, true);
            }
          }
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$4 = [];
    const keys = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$4, 0, 0), undefined);
    const _bind$5 = _param_list.length;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$5) {
        const p = _param_list[_];
        _L: {
          const _p = p.id;
          const _bind$6 = _p === "fast" ? _M0FP37xmatrix13protocol__mbt11feed__cards25parameter__tag__rule__forN6constrS4204 : undefined;
          if (_bind$6 === undefined) {
          } else {
            const _Some$2 = _bind$6;
            const _x = _Some$2;
            const _rule_key = _x._0;
            const _rule_label = _x._1;
            if (_M0MPB3Map8containsGsbE(keys, _rule_key) || (_M0MPB3Map8containsGsbE(taken, _rule_key) || (_M0MPB3Map8containsGsbE(covered, p.id) || !_M0FP37xmatrix13protocol__mbt11feed__cards16is__param__shown(p)))) {
              break _L;
            }
            _M0MPB3Map3setGsbE(keys, _rule_key, true);
            const kind = _M0FP37xmatrix13protocol__mbt11feed__cards27infer__harness__param__kind(p.kind, p.options);
            const _bind$7 = p.currentValue;
            let cv;
            if (_bind$7 === undefined) {
              break _L;
            } else {
              const _Some$3 = _bind$7;
              cv = _Some$3;
            }
            const val = kind === "boolean" ? _rule_label : _M0FP37xmatrix13protocol__mbt11feed__cards28harness__param__value__label(p, cv);
            const _bind$8 = p.notice;
            let qualified;
            if (_bind$8 === undefined) {
              qualified = val;
            } else {
              const _Some$3 = _bind$8;
              const _n = _Some$3;
              qualified = `${val} · ${_n}`;
            }
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(derived, new _M0TP37xmatrix13protocol__mbt11feed__cards13MbtStatusChip(`${_M0FP37xmatrix13protocol__mbt11feed__cards22parameter__tag__prefix}${_rule_key}`, _rule_label, _M0FP37xmatrix13protocol__mbt11feed__cards10slice__str(qualified, 0, 128), undefined, _M0DTPC16option6OptionGdE4None__, undefined, kind));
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
  const combined = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE([], 0);
  const _bind$2 = base.len;
  const _bind$3 = base.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const c = _bind$3[_];
      if (combined.len >= 16) {
        break;
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(combined, c);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = derived.len;
  const _bind$5 = derived.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const c = _bind$5[_];
      if (combined.len >= 16) {
        break;
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(combined, c);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return combined.len > 0 ? _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt11feed__cards17MbtAgentModelInfoE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt11feed__cards13MbtStatusChipE(combined.buf, 0, combined.len)) : undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards17observed__at__val(v) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards14parse__iso__ms(_s);
        if (_bind.$tag === 1) {
          const _Some$2 = _bind;
          const _ms = _Some$2._0;
          return _M0FP37xmatrix13protocol__mbt11feed__cards15format__iso__ms(_ms);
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
function _M0FP37xmatrix13protocol__mbt11feed__cards29normalize__durable__from__map(rec, max_chips, max_quota_windows) {
  const model = _M0FP37xmatrix13protocol__mbt11feed__cards21clean__model__id__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "model"));
  const effort = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "effort"), 64);
  const models = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "models"));
  const raw_chips = _M0FP37xmatrix13protocol__mbt11feed__cards25clean__status__chips__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "statusChips"));
  const status_chips = _M0FP37xmatrix13protocol__mbt11feed__cards28without__quota__meter__chips(_M0FP37xmatrix13protocol__mbt11feed__cards34status__chips__from__model__effort(model, effort, raw_chips, models, true, undefined, max_chips));
  return new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtAgentPresentation(_M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "clientVersion"), 64), _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "hostName"), 256), _M0FP37xmatrix13protocol__mbt11feed__cards26clean__workspace__ref__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "workspace")), _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "workspaceName"), 256), _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "runWorktreeBaseRef"), 256), _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "gitBranch"), 256), _M0FP37xmatrix13protocol__mbt11feed__cards31clean__agent__capabilities__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "capabilities")), _M0FP37xmatrix13protocol__mbt11feed__cards16clean__goal__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "goal")), model, models, _M0FP37xmatrix13protocol__mbt11feed__cards17observed__at__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "modelsObservedAt")), effort, _M0FP37xmatrix13protocol__mbt11feed__cards21clean__model__id__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "pendingModel")), _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "pendingEffort"), 64), _M0FP37xmatrix13protocol__mbt11feed__cards20clean__commands__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "commands")), _M0FP37xmatrix13protocol__mbt11feed__cards22clean__parameters__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "parameters")), _M0FP37xmatrix13protocol__mbt11feed__cards17observed__at__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "parametersObservedAt")), status_chips, _M0FP37xmatrix13protocol__mbt11feed__cards17clean__usage__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "usage"), max_quota_windows), undefined, undefined, undefined, undefined);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards28is__presentation__non__empty(p) {
  const _bind = p.clientVersion;
  if (_bind === undefined) {
    const _bind$2 = p.hostName;
    if (_bind$2 === undefined) {
      const _bind$3 = p.workspace;
      if (_bind$3 === undefined) {
        const _bind$4 = p.workspaceName;
        if (_bind$4 === undefined) {
          const _bind$5 = p.runWorktreeBaseRef;
          if (_bind$5 === undefined) {
            const _bind$6 = p.gitBranch;
            if (_bind$6 === undefined) {
              const _bind$7 = p.capabilities;
              if (_bind$7 === undefined) {
                const _bind$8 = p.goal;
                if (_bind$8 === undefined) {
                  const _bind$9 = p.model;
                  if (_bind$9 === undefined) {
                    const _bind$10 = p.models;
                    if (_bind$10 === undefined) {
                      const _bind$11 = p.modelsObservedAt;
                      if (_bind$11 === undefined) {
                        const _bind$12 = p.effort;
                        if (_bind$12 === undefined) {
                          const _bind$13 = p.pendingModel;
                          if (_bind$13 === undefined) {
                            const _bind$14 = p.pendingEffort;
                            if (_bind$14 === undefined) {
                              const _bind$15 = p.commands;
                              if (_bind$15 === undefined) {
                                const _bind$16 = p.parameters;
                                if (_bind$16 === undefined) {
                                  const _bind$17 = p.parametersObservedAt;
                                  if (_bind$17 === undefined) {
                                    const _bind$18 = p.statusChips;
                                    if (_bind$18 === undefined) {
                                      const _bind$19 = p.usage;
                                      if (_bind$19 === undefined) {
                                        const _bind$20 = p.activity;
                                        if (_bind$20 === undefined) {
                                          const _bind$21 = p.files;
                                          if (_bind$21 === undefined) {
                                            const _bind$22 = p.intent;
                                            if (_bind$22 === undefined) {
                                              const _bind$23 = p.runtimeState;
                                              return !(_bind$23 === undefined);
                                            } else {
                                              return true;
                                            }
                                          } else {
                                            return true;
                                          }
                                        } else {
                                          return true;
                                        }
                                      } else {
                                        return true;
                                      }
                                    } else {
                                      return true;
                                    }
                                  } else {
                                    return true;
                                  }
                                } else {
                                  return true;
                                }
                              } else {
                                return true;
                              }
                            } else {
                              return true;
                            }
                          } else {
                            return true;
                          }
                        } else {
                          return true;
                        }
                      } else {
                        return true;
                      }
                    } else {
                      return true;
                    }
                  } else {
                    return true;
                  }
                } else {
                  return true;
                }
              } else {
                return true;
              }
            } else {
              return true;
            }
          } else {
            return true;
          }
        } else {
          return true;
        }
      } else {
        return true;
      }
    } else {
      return true;
    }
  } else {
    return true;
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards34sanitize__presentation__from__json(v, max_quota_windows) {
  let rec;
  if (v === undefined) {
    return undefined;
  } else {
    const _Some = v;
    const _jv = _Some;
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_jv);
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind;
      rec = _Some$2;
    }
  }
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(rec);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _k = _x._0;
      if (!_M0FP37xmatrix13protocol__mbt11feed__cards21is__presentation__key(_k)) {
        return undefined;
      }
      continue;
    }
  }
  const durable = _M0FP37xmatrix13protocol__mbt11feed__cards29normalize__durable__from__map(rec, 16, max_quota_windows);
  const full = new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtAgentPresentation(durable.clientVersion, durable.hostName, durable.workspace, durable.workspaceName, durable.runWorktreeBaseRef, durable.gitBranch, durable.capabilities, durable.goal, durable.model, durable.models, durable.modelsObservedAt, durable.effort, durable.pendingModel, durable.pendingEffort, durable.commands, durable.parameters, durable.parametersObservedAt, durable.statusChips, durable.usage, _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "activity"), 512), _M0FP37xmatrix13protocol__mbt11feed__cards22clean__text__list__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "files"), _M0FP37xmatrix13protocol__mbt11feed__cards34sanitize__presentation__from__jsonN6constrS5124, 512), _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "intent"), 512), _M0FP37xmatrix13protocol__mbt11feed__cards26clean__runtime__state__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "runtimeState")));
  return _M0FP37xmatrix13protocol__mbt11feed__cards28is__presentation__non__empty(full) ? full : undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards55normalize__agent__instance__durable__presentation__json(inputJson) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(inputJson);
  let rec;
  if (_bind === undefined) {
    const _bind$2 = [];
    rec = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    const _jv = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_jv);
    if (_bind$2 === undefined) {
      const _bind$3 = [];
      rec = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
    } else {
      const _Some$2 = _bind$2;
      rec = _Some$2;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix13protocol__mbt11feed__cards22presentation__to__json(_M0FP37xmatrix13protocol__mbt11feed__cards29normalize__durable__from__map(rec, 16, 16)), false, 0, undefined);
}
function _M0FP37xmatrix13protocol__mbt11feed__cards45sanitize__agent__instance__presentation__json(valueJson) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards34sanitize__presentation__from__json(_M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(valueJson), 16);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _p = _Some;
    return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix13protocol__mbt11feed__cards22presentation__to__json(_p), false, 0, undefined);
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards44initial__agent__instance__presentation__json(messageJson, runMetadataJson, hasWorkspace, workspaceJson) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(messageJson);
  let msg;
  if (_bind === undefined) {
    const _bind$2 = [];
    msg = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    const _jv = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_jv);
    if (_bind$2 === undefined) {
      const _bind$3 = [];
      msg = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
    } else {
      const _Some$2 = _bind$2;
      msg = _Some$2;
    }
  }
  const _bind$2 = [];
  const metadata = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(runMetadataJson);
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _jv = _Some;
    const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_jv);
    if (_bind$4 === undefined) {
    } else {
      const _Some$2 = _bind$4;
      const _rm = _Some$2;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_rm);
      while (true) {
        const _bind$5 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$5 === undefined) {
          break;
        } else {
          const _Some$3 = _bind$5;
          const _x = _Some$3;
          const _k = _x._0;
          const _val = _x._1;
          _M0MPB3Map3setGsRPC14json4JsonE(metadata, _k, _val);
          continue;
        }
      }
    }
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(msg, "runContext");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _rcv = _Some;
    const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_rcv);
    if (_bind$5 === undefined) {
    } else {
      const _Some$2 = _bind$5;
      const _rcm = _Some$2;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_rcm);
      while (true) {
        const _bind$6 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$6 === undefined) {
          break;
        } else {
          const _Some$3 = _bind$6;
          const _x = _Some$3;
          const _k = _x._0;
          const _val = _x._1;
          _M0MPB3Map3setGsRPC14json4JsonE(metadata, _k, _val);
          continue;
        }
      }
    }
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(msg, "runtime");
  let runtime;
  if (_bind$5 === undefined) {
    const _bind$6 = [];
    runtime = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
  } else {
    const _Some = _bind$5;
    const _rtv = _Some;
    const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_rtv);
    if (_bind$6 === undefined) {
      const _bind$7 = [];
      runtime = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
    } else {
      const _Some$2 = _bind$6;
      runtime = _Some$2;
    }
  }
  let client_ver_json;
  _L: {
    _L$2: {
      const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(runtime, "clientVersion");
      if (_bind$6 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$6;
        const _x = _Some;
        if (_x.$tag === 0) {
          break _L$2;
        } else {
          client_ver_json = _x;
        }
      }
      break _L;
    }
    client_ver_json = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(metadata, "clientVersion");
  }
  let host_name_json;
  _L$2: {
    _L$3: {
      const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(metadata, "hostName");
      if (_bind$6 === undefined) {
        break _L$3;
      } else {
        const _Some = _bind$6;
        const _x = _Some;
        if (_x.$tag === 0) {
          break _L$3;
        } else {
          host_name_json = _x;
        }
      }
      break _L$2;
    }
    host_name_json = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(metadata, "hostname");
  }
  const ws_from_input = hasWorkspace ? _M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(workspaceJson) : undefined;
  let workspace_val;
  _L$3: {
    _L$4: {
      if (ws_from_input === undefined) {
        break _L$4;
      } else {
        const _Some = ws_from_input;
        const _x = _Some;
        if (_x.$tag === 0) {
          break _L$4;
        } else {
          workspace_val = _x;
        }
      }
      break _L$3;
    }
    _L$5: {
      _L$6: {
        const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(metadata, "workspaceMachineId");
        const _bind$7 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(metadata, "workspaceCwd");
        if (_bind$6 === undefined) {
          break _L$6;
        } else {
          const _Some = _bind$6;
          const _x = _Some;
          if (_x.$tag === 4) {
            const _String = _x;
            const _mid = _String._0;
            if (_bind$7 === undefined) {
              break _L$6;
            } else {
              const _Some$2 = _bind$7;
              const _x$2 = _Some$2;
              if (_x$2.$tag === 4) {
                const _String$2 = _x$2;
                const _cwd = _String$2._0;
                const _bind$8 = [];
                const wm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
                _M0MPB3Map3setGsRPC14json4JsonE(wm, "machineId", new _M0DTPC14json4Json6String(_mid));
                _M0MPB3Map3setGsRPC14json4JsonE(wm, "canonicalCwd", new _M0DTPC14json4Json6String(_cwd));
                workspace_val = new _M0DTPC14json4Json6Object(wm);
              } else {
                break _L$6;
              }
            }
          } else {
            break _L$6;
          }
        }
        break _L$5;
      }
      workspace_val = undefined;
    }
  }
  const _bind$6 = [];
  const synth = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
  if (client_ver_json === undefined) {
  } else {
    const _Some = client_ver_json;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(synth, "clientVersion", _v);
  }
  if (host_name_json === undefined) {
  } else {
    const _Some = host_name_json;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(synth, "hostName", _v);
  }
  if (workspace_val === undefined) {
  } else {
    const _Some = workspace_val;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(synth, "workspace", _v);
  }
  const _bind$7 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(metadata, "workspaceName");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(synth, "workspaceName", _v);
  }
  const _bind$8 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(metadata, "runWorktreeBaseRef");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(synth, "runWorktreeBaseRef", _v);
  }
  const _bind$9 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(metadata, "gitBranch");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(synth, "gitBranch", _v);
  }
  const _bind$10 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(runtime, "capabilities");
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _v = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(synth, "capabilities", _v);
  }
  const _bind$11 = _M0FP37xmatrix13protocol__mbt11feed__cards34sanitize__presentation__from__json(new _M0DTPC14json4Json6Object(synth), 16);
  if (_bind$11 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$11;
    const _p = _Some;
    return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix13protocol__mbt11feed__cards22presentation__to__json(_p), false, 0, undefined);
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards34agent__message__presentation__json(presentationJson) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards34sanitize__presentation__from__json(_M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(presentationJson), 16);
  let canonical;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    canonical = _Some;
  }
  const _bind$2 = canonical.statusChips;
  let chips;
  if (_bind$2 === undefined) {
    chips = undefined;
  } else {
    const _Some = _bind$2;
    const _list = _Some;
    chips = _list.length > 0 ? _list : undefined;
  }
  const _bind$3 = canonical.goal;
  let has_any;
  if (_bind$3 === undefined) {
    const _bind$4 = canonical.gitBranch;
    if (_bind$4 === undefined) {
      const _bind$5 = canonical.model;
      if (_bind$5 === undefined) {
        const _bind$6 = canonical.effort;
        has_any = _bind$6 === undefined ? !(chips === undefined) : true;
      } else {
        has_any = true;
      }
    } else {
      has_any = true;
    }
  } else {
    has_any = true;
  }
  return has_any ? _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix13protocol__mbt11feed__cards31message__presentation__to__json(new _M0TP37xmatrix13protocol__mbt11feed__cards27MbtAgentMessagePresentation(canonical.goal, canonical.gitBranch, canonical.model, canonical.effort, chips)), false, 0, undefined) : undefined;
}
function _M0FP37xmatrix13protocol__mbt11feed__cards62compact__agent__instance__presentation__for__hibernation__json(presentationJson) {
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(presentationJson);
  let rec;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _jv = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_jv);
    if (_bind$2 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$2;
      rec = _Some$2;
    }
  }
  const compact_chips = _M0FP37xmatrix13protocol__mbt11feed__cards34status__chips__from__model__effort(_M0FP37xmatrix13protocol__mbt11feed__cards21clean__model__id__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "model")), _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "effort"), 64), _M0FP37xmatrix13protocol__mbt11feed__cards25clean__status__chips__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "statusChips")), _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "models")), true, undefined, 8);
  const _bind$2 = [];
  const synth = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "parameters");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _pa = _Array._0;
      if (_pa.len === 0) {
        const _p = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        _M0MPB3Map3setGsRPC14json4JsonE(synth, "parameters", new _M0DTPC14json4Json5Array(_p));
        const _bind$4 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, "parametersObservedAt");
        if (_bind$4 === undefined) {
        } else {
          const _Some$2 = _bind$4;
          const _poa = _Some$2;
          _M0MPB3Map3setGsRPC14json4JsonE(synth, "parametersObservedAt", _poa);
        }
      }
    }
  }
  let copied_keys_buf = ["clientVersion", "hostName", "workspace", "workspaceName", "runWorktreeBaseRef", "activity", "intent", "gitBranch", "runtimeState", "goal", "model", "effort", "usage"];
  let copied_keys_len = 13;
  const _bind$4 = copied_keys_len;
  const _bind$5 = copied_keys_buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$4) {
      const k = _bind$5[_];
      const _bind$6 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(rec, k);
      if (_bind$6 === undefined) {
      } else {
        const _Some = _bind$6;
        const _v = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(synth, k, _v);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const base_opt = _M0FP37xmatrix13protocol__mbt11feed__cards34sanitize__presentation__from__json(new _M0DTPC14json4Json6Object(synth), 8);
  const final_chips = _M0FP37xmatrix13protocol__mbt11feed__cards28without__quota__meter__chips(compact_chips);
  let out_opt;
  if (base_opt === undefined) {
    if (final_chips === undefined) {
      out_opt = undefined;
    } else {
      const _Some = final_chips;
      const _chips = _Some;
      out_opt = new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtAgentPresentation(undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, _chips, undefined, undefined, undefined, undefined, undefined);
    }
  } else {
    const _Some = base_opt;
    const _base = _Some;
    const merged_chips = _M0FP37xmatrix13protocol__mbt11feed__cards28without__quota__meter__chips(_M0FP37xmatrix13protocol__mbt11feed__cards34status__chips__from__model__effort(_base.model, _base.effort, final_chips, undefined, true, undefined, 8));
    const res = new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtAgentPresentation(_base.clientVersion, _base.hostName, _base.workspace, _base.workspaceName, _base.runWorktreeBaseRef, _base.gitBranch, _base.capabilities, _base.goal, _base.model, _base.models, _base.modelsObservedAt, _base.effort, _base.pendingModel, _base.pendingEffort, _base.commands, _base.parameters, _base.parametersObservedAt, merged_chips, _base.usage, _base.activity, _base.files, _base.intent, _base.runtimeState);
    out_opt = _M0FP37xmatrix13protocol__mbt11feed__cards28is__presentation__non__empty(res) ? res : undefined;
  }
  if (out_opt === undefined) {
    return undefined;
  } else {
    const _Some = out_opt;
    const _p = _Some;
    return _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix13protocol__mbt11feed__cards22presentation__to__json(_p), false, 0, undefined);
  }
}
function _M0FP37xmatrix13protocol__mbt11feed__cards42merge__agent__instance__presentation__json(currentJson, updateJson, nowIso) {
  const current_val = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(currentJson);
  let current_raw_chips;
  if (current_val === undefined) {
    current_raw_chips = undefined;
  } else {
    const _Some = current_val;
    const _cv = _Some;
    const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_cv);
    if (_bind === undefined) {
      current_raw_chips = undefined;
    } else {
      const _Some$2 = _bind;
      const _cm = _Some$2;
      current_raw_chips = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(_cm, "statusChips");
    }
  }
  const sanitized_cur = _M0FP37xmatrix13protocol__mbt11feed__cards34sanitize__presentation__from__json(current_val, 16);
  let client_version;
  if (sanitized_cur === undefined) {
    client_version = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    client_version = _c.clientVersion;
  }
  let host_name;
  if (sanitized_cur === undefined) {
    host_name = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    host_name = _c.hostName;
  }
  let workspace;
  if (sanitized_cur === undefined) {
    workspace = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    workspace = _c.workspace;
  }
  let workspace_name;
  if (sanitized_cur === undefined) {
    workspace_name = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    workspace_name = _c.workspaceName;
  }
  let run_worktree_base_ref;
  if (sanitized_cur === undefined) {
    run_worktree_base_ref = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    run_worktree_base_ref = _c.runWorktreeBaseRef;
  }
  let git_branch;
  if (sanitized_cur === undefined) {
    git_branch = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    git_branch = _c.gitBranch;
  }
  let capabilities;
  if (sanitized_cur === undefined) {
    capabilities = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    capabilities = _c.capabilities;
  }
  let goal;
  if (sanitized_cur === undefined) {
    goal = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    goal = _c.goal;
  }
  let model;
  if (sanitized_cur === undefined) {
    model = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    model = _c.model;
  }
  let models;
  if (sanitized_cur === undefined) {
    models = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    models = _c.models;
  }
  let models_observed_at;
  if (sanitized_cur === undefined) {
    models_observed_at = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    models_observed_at = _c.modelsObservedAt;
  }
  let effort;
  if (sanitized_cur === undefined) {
    effort = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    effort = _c.effort;
  }
  let pending_model;
  if (sanitized_cur === undefined) {
    pending_model = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    pending_model = _c.pendingModel;
  }
  let pending_effort;
  if (sanitized_cur === undefined) {
    pending_effort = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    pending_effort = _c.pendingEffort;
  }
  let commands;
  if (sanitized_cur === undefined) {
    commands = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    commands = _c.commands;
  }
  let parameters;
  if (sanitized_cur === undefined) {
    parameters = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    parameters = _c.parameters;
  }
  let parameters_observed_at;
  if (sanitized_cur === undefined) {
    parameters_observed_at = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    parameters_observed_at = _c.parametersObservedAt;
  }
  let status_chips;
  if (sanitized_cur === undefined) {
    status_chips = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    status_chips = _c.statusChips;
  }
  let usage;
  if (sanitized_cur === undefined) {
    usage = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    usage = _c.usage;
  }
  let activity;
  if (sanitized_cur === undefined) {
    activity = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    activity = _c.activity;
  }
  let files;
  if (sanitized_cur === undefined) {
    files = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    files = _c.files;
  }
  let intent;
  if (sanitized_cur === undefined) {
    intent = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    intent = _c.intent;
  }
  let runtime_state;
  if (sanitized_cur === undefined) {
    runtime_state = undefined;
  } else {
    const _Some = sanitized_cur;
    const _c = _Some;
    runtime_state = _c.runtimeState;
  }
  const _bind = _M0FP37xmatrix13protocol__mbt11feed__cards20parse__wrapped__json(updateJson);
  let upd;
  if (_bind === undefined) {
    const _bind$2 = [];
    upd = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    const _uv = _Some;
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards9j__record(_uv);
    if (_bind$2 === undefined) {
      const _bind$3 = [];
      upd = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
    } else {
      const _Some$2 = _bind$2;
      upd = _Some$2;
    }
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "activity")) {
    activity = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "activity"), 512);
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "files")) {
    files = _M0FP37xmatrix13protocol__mbt11feed__cards22clean__text__list__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "files"), _M0FP37xmatrix13protocol__mbt11feed__cards42merge__agent__instance__presentation__jsonN6constrS5304, 512);
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "intent")) {
    intent = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "intent"), 512);
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "gitBranch")) {
    git_branch = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "gitBranch"), 256);
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "runtimeState")) {
    runtime_state = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__runtime__state__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "runtimeState"));
  } else {
    const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "status");
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _st = _String._0;
        let _tmp;
        if (_st.length > 0) {
          const _p = "busy";
          _tmp = !(_st === _p);
        } else {
          _tmp = false;
        }
        if (_tmp) {
          runtime_state = undefined;
        }
      }
    }
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "capabilities")) {
    capabilities = _M0FP37xmatrix13protocol__mbt11feed__cards31clean__agent__capabilities__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "capabilities"));
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "goal")) {
    let _tmp;
    let other;
    _L: {
      _L$2: {
        const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "goal");
        if (_bind$2 === undefined) {
          other = _bind$2;
          break _L$2;
        } else {
          const _Some = _bind$2;
          const _x = _Some;
          if (_x.$tag === 0) {
            _tmp = undefined;
          } else {
            other = _bind$2;
            break _L$2;
          }
        }
        break _L;
      }
      _tmp = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__goal__val(other);
    }
    goal = _tmp;
  }
  const previous_model = model;
  const previous_model_label = _M0FP37xmatrix13protocol__mbt11feed__cards18model__chip__label(status_chips);
  let model_changed = false;
  const _bind$2 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "model");
  let is_synthetic_model;
  if (_bind$2 === undefined) {
    is_synthetic_model = false;
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _ms = _String._0;
      is_synthetic_model = _ms === _M0FP37xmatrix13protocol__mbt11feed__cards22synthetic__model__name;
    } else {
      is_synthetic_model = false;
    }
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "model") && !is_synthetic_model) {
    const next_model = _M0FP37xmatrix13protocol__mbt11feed__cards21clean__model__id__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "model"));
    model_changed = _M0IP016_24default__implPB2Eq10not__equalGOsE(next_model, previous_model);
    if (model_changed) {
      if (!_M0MPB3Map8containsGsRPC14json4JsonE(upd, "parameters")) {
        const _bind$3 = parameters;
        if (_bind$3 === undefined) {
        } else {
          parameters = [];
          parameters_observed_at = nowIso;
        }
      }
    }
    model = next_model;
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "models")) {
    const next_models = _M0FP37xmatrix13protocol__mbt11feed__cards26clean__model__catalog__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "models"));
    models = next_models;
    let _tmp;
    if (next_models === undefined) {
      _tmp = undefined;
    } else {
      const _Some = next_models;
      const _list = _Some;
      _tmp = _list.length > 0 ? nowIso : undefined;
    }
    models_observed_at = _tmp;
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "effort")) {
    effort = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "effort"), 64);
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "pendingModel")) {
    let _tmp;
    let other;
    _L: {
      _L$2: {
        const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "pendingModel");
        if (_bind$3 === undefined) {
          other = _bind$3;
          break _L$2;
        } else {
          const _Some = _bind$3;
          const _x = _Some;
          if (_x.$tag === 0) {
            _tmp = undefined;
          } else {
            other = _bind$3;
            break _L$2;
          }
        }
        break _L;
      }
      _tmp = _M0FP37xmatrix13protocol__mbt11feed__cards21clean__model__id__val(other);
    }
    pending_model = _tmp;
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "pendingEffort")) {
    let _tmp;
    let other;
    _L: {
      _L$2: {
        const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "pendingEffort");
        if (_bind$3 === undefined) {
          other = _bind$3;
          break _L$2;
        } else {
          const _Some = _bind$3;
          const _x = _Some;
          if (_x.$tag === 0) {
            _tmp = undefined;
          } else {
            other = _bind$3;
            break _L$2;
          }
        }
        break _L;
      }
      _tmp = _M0FP37xmatrix13protocol__mbt11feed__cards16clean__text__val(other, 64);
    }
    pending_effort = _tmp;
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "parameters")) {
    const _bind$3 = _M0FP37xmatrix13protocol__mbt11feed__cards22clean__parameters__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "parameters"));
    let next_params;
    if (_bind$3 === undefined) {
      next_params = [];
    } else {
      const _Some = _bind$3;
      next_params = _Some;
    }
    parameters = next_params;
    parameters_observed_at = nowIso;
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "commands")) {
    commands = _M0FP37xmatrix13protocol__mbt11feed__cards20clean__commands__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "commands"));
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "statusChips")) {
    const incoming_chips = _M0FP37xmatrix13protocol__mbt11feed__cards25clean__status__chips__val(_M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "statusChips"));
    const incoming_model_label = _M0FP37xmatrix13protocol__mbt11feed__cards18model__chip__label(incoming_chips);
    let fallback_model_label;
    _L: {
      _L$2: {
        const _bind$3 = !model_changed;
        if (_bind$3 === true) {
          if (previous_model_label === undefined) {
            break _L$2;
          } else {
            const _Some = previous_model_label;
            const _pml = _Some;
            if (incoming_model_label === undefined) {
              fallback_model_label = _pml;
            } else {
              const _Some$2 = incoming_model_label;
              const _iml = _Some$2;
              fallback_model_label = _M0IPC16option6OptionPB2Eq5equalGsE(_iml, model) ? _pml : incoming_model_label;
            }
          }
        } else {
          break _L$2;
        }
        break _L;
      }
      fallback_model_label = incoming_model_label;
    }
    status_chips = _M0FP37xmatrix13protocol__mbt11feed__cards34status__chips__from__model__effort(model, effort, incoming_chips, models, true, fallback_model_label, 16);
  } else {
    if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "model") || (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "models") || _M0MPB3Map8containsGsRPC14json4JsonE(upd, "effort"))) {
      status_chips = _M0FP37xmatrix13protocol__mbt11feed__cards34status__chips__from__model__effort(model, effort, status_chips, models, !model_changed, undefined, 16);
    }
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "parameters") || (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "statusChips") || (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "model") || (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "models") || _M0MPB3Map8containsGsRPC14json4JsonE(upd, "effort"))))) {
    status_chips = _M0FP37xmatrix13protocol__mbt11feed__cards22with__parameter__chips(parameters, status_chips, current_raw_chips);
  }
  if (_M0MPB3Map8containsGsRPC14json4JsonE(upd, "usage")) {
    const raw_usage_prop = _M0FP37xmatrix13protocol__mbt11feed__cards7j__prop(upd, "usage");
    let is_null_usage;
    if (raw_usage_prop === undefined) {
      is_null_usage = false;
    } else {
      const _Some = raw_usage_prop;
      const _x = _Some;
      if (_x.$tag === 0) {
        is_null_usage = true;
      } else {
        is_null_usage = false;
      }
    }
    const incoming_usage = is_null_usage ? undefined : _M0FP37xmatrix13protocol__mbt11feed__cards17clean__usage__val(raw_usage_prop, 16);
    usage = is_null_usage ? undefined : _M0FP37xmatrix13protocol__mbt11feed__cards32merge__usage__preferring__quotas(usage, incoming_usage);
    if (!_M0MPB3Map8containsGsRPC14json4JsonE(upd, "statusChips")) {
      status_chips = _M0FP37xmatrix13protocol__mbt11feed__cards35without__stale__usage__meter__chips(status_chips, incoming_usage, is_null_usage);
    }
  }
  status_chips = _M0FP37xmatrix13protocol__mbt11feed__cards28without__quota__meter__chips(status_chips);
  client_version = client_version;
  host_name = host_name;
  workspace = workspace;
  workspace_name = workspace_name;
  run_worktree_base_ref = run_worktree_base_ref;
  const res = new _M0TP37xmatrix13protocol__mbt11feed__cards20MbtAgentPresentation(client_version, host_name, workspace, workspace_name, run_worktree_base_ref, git_branch, capabilities, goal, model, models, models_observed_at, effort, pending_model, pending_effort, commands, parameters, parameters_observed_at, status_chips, usage, activity, files, intent, runtime_state);
  return _M0FP37xmatrix13protocol__mbt11feed__cards28is__presentation__non__empty(res) ? _M0MPC14json4Json17stringify_2einner(_M0FP37xmatrix13protocol__mbt11feed__cards22presentation__to__json(res), false, 0, undefined) : undefined;
}
export { _M0FP37xmatrix13protocol__mbt11feed__cards30space__flow__feed__message__id as spaceFlowFeedMessageId, _M0FP37xmatrix13protocol__mbt11feed__cards30space__page__feed__message__id as spacePageFeedMessageId, _M0FP37xmatrix13protocol__mbt11feed__cards38legacy__space__flow__feed__message__id as legacySpaceFlowFeedMessageId, _M0FP37xmatrix13protocol__mbt11feed__cards33allows__space__flow__fanout__edge as allowsSpaceFlowFanoutEdge, _M0FP37xmatrix13protocol__mbt11feed__cards25decide__space__feed__wake as decideSpaceFeedWake, _M0FP37xmatrix13protocol__mbt11feed__cards33space__flow__feed__fact__of__json as spaceFlowFeedFactOfJson, _M0FP37xmatrix13protocol__mbt11feed__cards33space__page__feed__fact__of__json as spacePageFeedFactOfJson, _M0FP37xmatrix13protocol__mbt11feed__cards39is__space__live__source__metadata__json as isSpaceLiveSourceMetadataJson, _M0FP37xmatrix13protocol__mbt11feed__cards30space__flow__feed__block__fold as spaceFlowFeedBlockFold, _M0FP37xmatrix13protocol__mbt11feed__cards30space__page__feed__block__fold as spacePageFeedBlockFold, _M0FP37xmatrix13protocol__mbt11feed__cards31format__space__flow__feed__body as formatSpaceFlowFeedBody, _M0FP37xmatrix13protocol__mbt11feed__cards31format__space__page__feed__body as formatSpacePageFeedBody, _M0FP37xmatrix13protocol__mbt11feed__cards36merge__space__flow__feed__fact__json as mergeSpaceFlowFeedFactJson, _M0FP37xmatrix13protocol__mbt11feed__cards36merge__space__page__feed__fact__json as mergeSpacePageFeedFactJson, _M0FP37xmatrix13protocol__mbt11feed__cards45flush__space__flow__feed__pending__wake__json as flushSpaceFlowFeedPendingWakeJson, _M0FP37xmatrix13protocol__mbt11feed__cards45flush__space__page__feed__pending__wake__json as flushSpacePageFeedPendingWakeJson, _M0FP37xmatrix13protocol__mbt11feed__cards32app__store__connect__event__card as appStoreConnectEventCard, _M0FP37xmatrix13protocol__mbt11feed__cards31generic__connector__event__card as genericConnectorEventCard, _M0FP37xmatrix13protocol__mbt11feed__cards40legacy__connector__event__fact__identity as legacyConnectorEventFactIdentity, _M0FP37xmatrix13protocol__mbt11feed__cards30legacy__connector__event__card as legacyConnectorEventCard, _M0FP37xmatrix13protocol__mbt11feed__cards34agent__runtime__presentation__json as agentRuntimePresentationJson, _M0FP37xmatrix13protocol__mbt11feed__cards19agent__model__label as agentModelLabel, _M0FP37xmatrix13protocol__mbt11feed__cards55normalize__agent__instance__durable__presentation__json as normalizeAgentInstanceDurablePresentationJson, _M0FP37xmatrix13protocol__mbt11feed__cards45sanitize__agent__instance__presentation__json as sanitizeAgentInstancePresentationJson, _M0FP37xmatrix13protocol__mbt11feed__cards44initial__agent__instance__presentation__json as initialAgentInstancePresentationJson, _M0FP37xmatrix13protocol__mbt11feed__cards34agent__message__presentation__json as agentMessagePresentationJson, _M0FP37xmatrix13protocol__mbt11feed__cards62compact__agent__instance__presentation__for__hibernation__json as compactAgentInstancePresentationForHibernationJson, _M0FP37xmatrix13protocol__mbt11feed__cards42merge__agent__instance__presentation__json as mergeAgentInstancePresentationJson }
//# sourceMappingURL=feed_cards.js.map
