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
function _M0TPC16string10StringView(param0, param1, param2) {
  this.str = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt6notion17MbtCsvTableResult(param0, param1, param2) {
  this.markdown = param0;
  this.rowCount = param1;
  this.truncated = param2;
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
function _M0TPB4IterGcE(param0, param1) {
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
function _M0TPB8MutLocalGiE(param0) {
  this.val = param0;
}
function $compare_int(a, b) {
  return (a >= b) - (a <= b);
}
var _M0FPB13js__index__of = (s, start, end, p) => {
  if (end - start < p.length) return -1;
  if (end === s.length) return s.indexOf(p, start);
  const i = s.substring(start, end).indexOf(p);
  return i < 0 ? i : start + i;
};
var _M0FPB13js__substring = (s, start, end) => start === 0 && end === s.length ? s : s.substring(start, end);
var _M0FPB22js__code__unit__string = (c) => String.fromCharCode(c);
var _M0FPB19js__last__index__of = (s, start, end, p) => {
  if (end - start < p.length) return -1;
  if (start === 0) return s.lastIndexOf(p, end - p.length);
  const i = s.substring(start, end).lastIndexOf(p);
  return i < 0 ? i : start + i;
};
function _M0TPB4IterGRPC16string10StringViewE(param0, param1) {
  this.f = param0;
  this.size_hint = param1;
}
function _M0TPB8MutLocalGORPC16string10StringViewE(param0) {
  this.val = param0;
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
function _M0TPB3MapGsOsE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB5EntryGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB12MutArrayViewGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(param0, param1, param2) {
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
function _M0TP37xmatrix13protocol__mbt6notion17MbtNotionIdSuffix(param0, param1) {
  this.title = param0;
  this.notionId = param1;
}
function _M0TP37xmatrix13protocol__mbt6notion23MbtPlannedMigrationNode(param0, param1, param2, param3, param4, param5, param6) {
  this.sourceKey = param0;
  this.parentSourceKey = param1;
  this.title = param2;
  this.sourceKind = param3;
  this.effectiveParentSourceKey = param4;
  this.depth = param5;
  this.clampedFromDepth = param6;
}
function _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGsE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInput(param0, param1, param2, param3) {
  this.sourceKey = param0;
  this.parentSourceKey = param1;
  this.title = param2;
  this.sourceKind = param3;
}
function _M0TPB9ArrayViewGUsOsEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGsEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion23MbtPlannedMigrationNodeE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt6notion20MbtMigrationTreePlan(param0, param1, param2, param3, param4) {
  this.nodes = param0;
  this.cyclesBroken = param1;
  this.depthClampedCount = param2;
  this.remainingBudget = param3;
  this.exceedsPageLimit = param4;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt6notion23MbtPlannedMigrationNodeE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGAsE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGAsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUssEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt6notion12FenceTracker(param0, param1) {
  this.active = param0;
  this.marker = param1;
}
function _M0TP37xmatrix13protocol__mbt6notion22MbtAssetLinkOccurrence(param0, param1, param2, param3, param4) {
  this.start = param0;
  this.end = param1;
  this.resolvedPath = param2;
  this.label = param3;
  this.cleanLabel = param4;
}
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion22MbtAssetLinkOccurrenceE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt6notion20MbtLinkRewriteResult(param0, param1, param2, param3) {
  this.markdown = param0;
  this.referencedAssets = param1;
  this.rewrittenLinks = param2;
  this.assetOccurrences = param3;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt6notion22MbtAssetLinkOccurrenceE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt6notion11FolderOwner(param0, param1) {
  this.source_key = param0;
  this.kind = param1;
}
function _M0TP37xmatrix13protocol__mbt6notion19MbtParsedExportPage(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.sourceKey = param0;
  this.notionId = param1;
  this.parentSourceKey = param2;
  this.exportPath = param3;
  this.title = param4;
  this.rawBody = param5;
  this.sourceKind = param6;
  this.aliasPaths = param7;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion18MbtExportFileEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt6notion18MbtExportFileEntry(param0, param1) {
  this.path = param0;
  this.text = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt6notion13TextFileEntry(param0, param1) {
  this.path = param0;
  this.text = param1;
}
function _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix13protocol__mbt6notion17CsvCanonicalEntry(param0, param1, param2, param3) {
  this.path = param0;
  this.text = param1;
  this.aliases = param2;
  this.is_all = param3;
}
function _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt6notion11FolderOwnerEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion13RawExportPageE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt6notion13RawExportPage(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.source_key = param0;
  this.notion_id = param1;
  this.dir_path = param2;
  this.folder_owned = param3;
  this.export_path = param4;
  this.title = param5;
  this.raw_body = param6;
  this.source_kind = param7;
  this.alias_paths = param8;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt6notion11MbtKeyValueE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt6notion21MbtParsedNotionExport(param0, param1, param2) {
  this.workspaceName = param0;
  this.pages = param1;
  this.assetPaths = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0DTPB6ResultGRPC14json4JsonRPC15error5ErrorE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonRPC15error5ErrorE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRPC14json4JsonRPC15error5ErrorE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonRPC15error5ErrorE2Ok.prototype.$tag = 1;
function _M0TP37xmatrix13protocol__mbt6notion9MediaInfo(param0, param1, param2) {
  this.source_type = param0;
  this.url = param1;
  this.filename = param2;
}
function _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRPB5ArrayGsEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt6notion18MbtDiscoveredChild(param0, param1, param2, param3) {
  this.id = param0;
  this.kind = param1;
  this.title = param2;
  this.parentId = param3;
}
function _M0TP37xmatrix13protocol__mbt6notion14MbtApiMediaRef(param0, param1, param2, param3, param4, param5) {
  this.placeholder = param0;
  this.kind = param1;
  this.sourceType = param2;
  this.url = param3;
  this.caption = param4;
  this.filename = param5;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion18MbtDiscoveredChildE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt6notion21MbtBlocksRenderResult(param0, param1, param2) {
  this.markdown = param0;
  this.discoveredChildren = param1;
  this.mediaRefs = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt6notion18MbtDiscoveredChildE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0MPB4Iter4nextN6constrS466GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4nextN6constrS467GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4nextN6constrS482GcE = 0;
var _M0MPB4Iter4nextN6constrS483GcE = 0;
var _M0MPB4Iter4IterN6constrS508GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4IterN6constrS520GcE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2523 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2524 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2525 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2526 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2527 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2528 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2529 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2530 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2531 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2532 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2533 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2534 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2535 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2536 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2537 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2538 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2539 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2540 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2541 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2542 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2543 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2544 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2545 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2546 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2547 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2548 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2549 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2550 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2551 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2552 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2553 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2554 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2555 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2556 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2557 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2558 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2559 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2560 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2561 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2562 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2563 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2564 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2565 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2566 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2567 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2568 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2569 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2570 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2571 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2572 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2573 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2574 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2575 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2576 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2577 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2578 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2579 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2580 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2581 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2582 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2583 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS2523, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2524, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2525, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2526, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2527, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2528, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2529, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2530, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2531, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2532, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2533, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2534, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2535, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2536, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2537, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2538, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2539, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2540, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2541, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2542, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2543, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2544, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2545, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2546, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2547, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2548, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2549, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2550, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2551, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2552, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2553, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2554, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2555, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2556, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2557, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2558, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2559, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2560, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2561, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2562, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2563, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2564, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2565, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2566, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2567, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2568, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2569, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2570, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2571, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2572, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2573, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2574, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2575, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2576, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2577, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2578, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2579, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2580, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2581, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2582, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2583];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS2749 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS3028 = 0n;
var _M0MPC16string10StringView4findN6constrS779 = 0;
var _M0FP37xmatrix13protocol__mbt6notion33parse__http__url__host__and__pathN6recordS3518 = new _M0TPC16string10StringView("@", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion33parse__http__url__host__and__pathN6recordS3519 = new _M0TPC16string10StringView(":", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion16is__notion__hostN6recordS3515 = new _M0TPC16string10StringView(".notion.site", 0, 12);
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FP37xmatrix13protocol__mbt6notion35plan__notion__migration__tree__syncN6constrS3627 = "folder";
var _M0FP37xmatrix13protocol__mbt6notion35plan__notion__migration__tree__syncN6constrS3628 = 2;
var _M0FP37xmatrix13protocol__mbt6notion24csv__to__markdown__tableN6recordS3782 = new _M0TP37xmatrix13protocol__mbt6notion17MbtCsvTableResult("_(Empty database)_", 0, false);
var _M0FP37xmatrix13protocol__mbt6notion16split__lines__lfN6recordS3820 = new _M0TPC16string10StringView("\n", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion22collapse__blank__linesN6recordS3828 = new _M0TPC16string10StringView("\n\n\n", 0, 3);
var _M0FP37xmatrix13protocol__mbt6notion23replace__crlf__with__lfN6recordS3816 = new _M0TPC16string10StringView("\r\n", 0, 2);
var _M0FP37xmatrix13protocol__mbt6notion23replace__crlf__with__lfN6recordS3817 = new _M0TPC16string10StringView("\r\n", 0, 2);
var _M0FP37xmatrix13protocol__mbt6notion23replace__crlf__with__lfN6recordS3818 = new _M0TPC16string10StringView("\n", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion30normalize__notion__posix__pathN6recordS3862 = new _M0TPC16string10StringView("\\", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion30normalize__notion__posix__pathN6recordS3863 = new _M0TPC16string10StringView("\\", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion30normalize__notion__posix__pathN6recordS3864 = new _M0TPC16string10StringView("/", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion30normalize__notion__posix__pathN6recordS3865 = new _M0TPC16string10StringView("/", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion15basename__posixN6recordS3880 = new _M0TPC16string10StringView("/", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion27decode__uri__component__optN6recordS3889 = new _M0TPC16string10StringView("%", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion14dirname__posixN6recordS3875 = new _M0TPC16string10StringView("/", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN6recordS3956 = new _M0TPC16string10StringView("#", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN6recordS3957 = new _M0TPC16string10StringView("mailto:", 0, 7);
var _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN6recordS3958 = new _M0TPC16string10StringView("xmatrix:", 0, 8);
var _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN6recordS3959 = new _M0TPC16string10StringView("#", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN6recordS3960 = new _M0TPC16string10StringView("`", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion21first__slash__segmentN6recordS4088 = new _M0TPC16string10StringView("/", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion28has__ignored__macos__segmentN6recordS4079 = new _M0TPC16string10StringView("/", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion28has__ignored__macos__segmentN6recordS4080 = new _M0TPC16string10StringView("__MACOSX", 0, 8);
var _M0FP37xmatrix13protocol__mbt6notion28has__ignored__macos__segmentN6recordS4081 = new _M0TPC16string10StringView(".DS_Store", 0, 9);
var _M0FP37xmatrix13protocol__mbt6notion30parse__notion__export__entriesN6recordS4105 = new _M0TPC16string10StringView("/", 0, 1);
var _M0FPC28internal7strconv17parse__scientificN8exp__numS2621 = 0n;
var _M0FP37xmatrix13protocol__mbt6notion36rich__text__to__markdown__from__jsonN6recordS4355 = new _M0TPC16string10StringView("`", 0, 1);
var _M0FP37xmatrix13protocol__mbt6notion34extract__url__pathname__for__mediaN6constrS4570 = "/";
var _M0FP37xmatrix13protocol__mbt6notion21media__url__and__nameN6recordS4586 = new _M0TPC16string10StringView("/", 0, 1);
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix13protocol__mbt6notion18MbtDiscoveredChildEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix13protocol__mbt6notion18MbtDiscoveredChildEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB13StringBuilder13write__objectGiE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGiE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0MPB4Iter4nextGUsRPC14json4JsonEE(self) {
  const _func = self.f;
  const result = _func();
  const _bind = self.size_hint;
  if (result === undefined) {
    self.size_hint = _M0MPB4Iter4nextN6constrS467GUsRPC14json4JsonEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS466GUsRPC14json4JsonEE;
    }
  }
  return result;
}
function _M0MPB4Iter4nextGcE(self) {
  const _func = self.f;
  const result = _func();
  const _bind = self.size_hint;
  if (result === -1) {
    self.size_hint = _M0MPB4Iter4nextN6constrS483GcE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS482GcE;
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
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS508GUsRPC14json4JsonEE;
  }
  return new _M0TPB4IterGUsRPC14json4JsonEE(f, size_hint$2);
}
function _M0MPB4Iter4IterGcE(f, size_hint) {
  let size_hint$2;
  if (size_hint === undefined) {
    size_hint$2 = undefined;
  } else {
    const _Some = size_hint;
    const _n = _Some;
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS520GcE;
  }
  return new _M0TPB4IterGcE(f, size_hint$2);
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
function _M0MPC16string10StringView4iter(self) {
  const start = self.start;
  const end = self.end;
  const index = new _M0TPB8MutLocalGiE(start);
  return _M0MPB4Iter4IterGcE(() => {
    if (index.val < end) {
      const c1 = self.str.charCodeAt(index.val);
      if (c1 >= 55296 && c1 <= 56319 && (index.val + 1 | 0) < self.end) {
        const c2 = self.str.charCodeAt(index.val + 1 | 0);
        if (c2 >= 56320 && c2 <= 57343) {
          index.val = index.val + 2 | 0;
          return _M0FPB32code__point__of__surrogate__pair(c1, c2);
        }
      }
      index.val = index.val + 1 | 0;
      return c1;
    } else {
      return -1;
    }
  }, undefined);
}
function _M0MPC16string6String20unsafe__range__equal(self, start, other, other_start, len) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (self.charCodeAt(start + i | 0) === other.charCodeAt(other_start + i | 0)) {
      } else {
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
function _M0IPC16string10StringViewPB2Eq5equal(self, other) {
  const len = self.end - self.start | 0;
  if (len === (other.end - other.start | 0)) {
    if (self.str === other.str && self.start === other.start) {
      return true;
    }
    return _M0MPC16string6String20unsafe__range__equal(self.str, self.start, other.str, other.start, len);
  } else {
    return false;
  }
}
function _M0MPC16string10StringView16lexical__compare(self, other) {
  const self_len = self.end - self.start | 0;
  const other_len = other.end - other.start | 0;
  const min_len = self_len < other_len ? self_len : other_len;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < min_len) {
      const x = self.str.charCodeAt(self.start + i | 0);
      const y = other.str.charCodeAt(other.start + i | 0);
      if (x !== y) {
        return x < y ? -1 : 1;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return $compare_int(self_len, other_len);
}
function _M0FPB23ascii__fold__lower__u16(c) {
  return ((c - 65 | 0) & 65535) < 26 ? (c | 32) & 65535 : c;
}
function _M0FPB22ascii__case__pair__u16(a, b) {
  if (((a ^ b) & 65535) === 32) {
    const _p = (a | 32) & 65535;
    return ((_p - 97 | 0) & 65535) < 26;
  } else {
    return false;
  }
}
function _M0MPC16string10StringView28compare__ignore__ascii__case(self, other) {
  const self_len = self.end - self.start | 0;
  const other_len = other.end - other.start | 0;
  const min_len = self_len < other_len ? self_len : other_len;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < min_len) {
      _L: {
        const a = self.str.charCodeAt(self.start + i | 0);
        const b = other.str.charCodeAt(other.start + i | 0);
        if (a === b || _M0FPB22ascii__case__pair__u16(a, b)) {
          break _L;
        }
        return _M0FPB23ascii__fold__lower__u16(a) < _M0FPB23ascii__fold__lower__u16(b) ? -1 : 1;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return $compare_int(self_len, other_len);
}
function _M0MPC16string10StringView26equal__ignore__ascii__case(self, other) {
  const len = self.end - self.start | 0;
  if (len !== (other.end - other.start | 0)) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const a = self.str.charCodeAt(self.start + i | 0);
      const b = other.str.charCodeAt(other.start + i | 0);
      if (a !== b && !_M0FPB22ascii__case__pair__u16(a, b)) {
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
      return _M0MPC16string10StringView4findN6constrS779;
    }
    case 1: {
      return _M0MPC16string10StringView16find__code__unit(self, str.str.charCodeAt(str.start));
    }
    default: {
      return pattern_len > (self.end - self.start | 0) ? undefined : _M0FPB13find__pattern(self, str);
    }
  }
}
function _M0MPC16string6String4find(self, str) {
  return _M0MPC16string10StringView4find(new _M0TPC16string10StringView(self, 0, self.length), str);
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
function _M0FPB31rev__find__pattern__kmp__before(target, pattern, candidate_end) {
  if (candidate_end > 0) {
    const m = pattern.end - pattern.start | 0;
    const table = _M0FPB19kmp__failure__table(pattern);
    const scan_end = (candidate_end + m | 0) - 1 | 0;
    let k = 0;
    let best = -1;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < scan_end) {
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
          best = (i - m | 0) + 1 | 0;
          const _tmp$2 = k - 1 | 0;
          k = _tmp$2 >>> 0 < table.length ? table[_tmp$2] : $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return best >= 0 ? best : undefined;
  } else {
    return undefined;
  }
}
function _M0FPB41rev__find__two__anchor__candidate__scalar(data, start, candidate_end, first, last_offset, last) {
  let _tmp = candidate_end - 1 | 0;
  let _tmp$2 = candidate_end > start;
  while (true) {
    const pos = _tmp;
    const _more = _tmp$2;
    if (_more) {
      if (data.charCodeAt(pos) === first && data.charCodeAt(pos + last_offset | 0) === last) {
        return pos;
      }
      _tmp = pos - 1 | 0;
      _tmp$2 = pos > start;
      continue;
    } else {
      return -1;
    }
  }
}
function _M0FPB47rev__find__two__anchor__candidate__from__string(data, start, candidate_end, first, last_offset, last) {
  return _M0FPB41rev__find__two__anchor__candidate__scalar(data, start, candidate_end, first, last_offset, last);
}
function _M0FPB27rev__find__by__two__anchors(target, pattern) {
  const target_len = target.end - target.start | 0;
  const pattern_len = pattern.end - pattern.start | 0;
  const target_start = target.start;
  const pattern_start = pattern.start;
  const last_offset = pattern_len - 1 | 0;
  const first = pattern.str.charCodeAt(pattern.start);
  const last = pattern.str.charCodeAt(pattern.start + last_offset | 0);
  const middle_len = last_offset - 1 | 0;
  const last_candidate = target_len - pattern_len | 0;
  let _tmp = (target_start + last_candidate | 0) + 1 | 0;
  let _tmp$2 = 0;
  while (true) {
    const candidate_end = _tmp;
    const failures = _tmp$2;
    if (candidate_end > target_start) {
      const found = _M0FPB47rev__find__two__anchor__candidate__from__string(target.str, target_start, candidate_end, first, last_offset, last);
      if (found < 0) {
        return undefined;
      }
      if (_M0FPB21string__ranges__equal(target.str, found + 1 | 0, pattern.str, pattern_start + 1 | 0, middle_len)) {
        return found - target_start | 0;
      }
      const candidate = found - target_start | 0;
      const failures$2 = failures + 1 | 0;
      const scanned = last_candidate - candidate | 0;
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
        return _M0FPB31rev__find__pattern__kmp__before(target, pattern, candidate);
      }
      _tmp = found;
      _tmp$2 = failures$2;
      continue;
    } else {
      return undefined;
    }
  }
}
function _M0FPB29rev__find__code__unit__scalar(data, start, end, code) {
  let _tmp = end - 1 | 0;
  let _tmp$2 = end > start;
  while (true) {
    const pos = _tmp;
    const _more = _tmp$2;
    if (_more) {
      if (data.charCodeAt(pos) === code) {
        return pos;
      }
      _tmp = pos - 1 | 0;
      _tmp$2 = pos > start;
      continue;
    } else {
      return -1;
    }
  }
}
function _M0FPB35rev__find__code__unit__from__string(data, start, end, code) {
  return (end - start | 0) <= 8 ? _M0FPB29rev__find__code__unit__scalar(data, start, end, code) : _M0FPB19js__last__index__of(data, start, end, _M0FPB22js__code__unit__string(code));
}
function _M0FPB33rev__find__code__unit__from__view(target, start, end, code) {
  const target_start = target.start;
  const found = _M0FPB35rev__find__code__unit__from__string(target.str, target_start + start | 0, target_start + end | 0, code);
  return found < 0 ? -1 : found - target_start | 0;
}
function _M0MPC16string10StringView21rev__find__code__unit(self, code) {
  const found = _M0FPB33rev__find__code__unit__from__view(self, 0, self.end - self.start | 0, code);
  return found < 0 ? undefined : found;
}
function _M0MPC16string10StringView9rev__find(self, str) {
  const pattern_len = str.end - str.start | 0;
  switch (pattern_len) {
    case 0: {
      return self.end - self.start | 0;
    }
    case 1: {
      return _M0MPC16string10StringView21rev__find__code__unit(self, str.str.charCodeAt(str.start));
    }
    default: {
      return pattern_len > (self.end - self.start | 0) ? undefined : _M0FPB27rev__find__by__two__anchors(self, str);
    }
  }
}
function _M0MPC16string6String9rev__find(self, str) {
  return _M0MPC16string10StringView9rev__find(new _M0TPC16string10StringView(self, 0, self.length), str);
}
function _M0MPC16string10StringView11has__suffix(self, str) {
  const self_len = self.end - self.start | 0;
  const str_len = str.end - str.start | 0;
  if (str_len <= self_len) {
    const start = self_len - str_len | 0;
    return str_len === 0 || self.str.charCodeAt(self.start + start | 0) === str.str.charCodeAt(str.start) ? _M0MPC16string6String20unsafe__range__equal(self.str, self.start + start | 0, str.str, str.start, str_len) : false;
  } else {
    return false;
  }
}
function _M0MPC16string6String11has__suffix(self, str) {
  return _M0MPC16string10StringView11has__suffix(new _M0TPC16string10StringView(self, 0, self.length), str);
}
function _M0MPC16string10StringView11has__prefix(self, str) {
  const str_len = str.end - str.start | 0;
  return str_len <= (self.end - self.start | 0) ? (str_len === 0 || self.str.charCodeAt(self.start) === str.str.charCodeAt(str.start) ? _M0MPC16string6String20unsafe__range__equal(self.str, self.start, str.str, str.start, str_len) : false) : false;
}
function _M0MPC16string6String11has__prefix(self, str) {
  return _M0MPC16string10StringView11has__prefix(new _M0TPC16string10StringView(self, 0, self.length), str);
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
function _M0MPC15array5Array8capacityGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array7reallocGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(self, new_cap);
}
function _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(self, self.len + 1 | 0);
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
function _M0MPB4Iter3mapGcRPC16string10StringViewE(self, f) {
  return new _M0TPB4IterGRPC16string10StringViewE(() => {
    const _bind = _M0MPB4Iter4nextGcE(self);
    if (_bind === -1) {
      return undefined;
    } else {
      const _Some = _bind;
      const _x = _Some;
      return f(_x);
    }
  }, self.size_hint);
}
function _M0IPC14char4CharPB4Show10to__string(self) {
  return String.fromCodePoint(self);
}
function _M0MPC16string10StringView5split(self, sep) {
  const sep_len = sep.end - sep.start | 0;
  if (sep_len === 0) {
    return _M0MPB4Iter3mapGcRPC16string10StringViewE(_M0MPC16string10StringView4iter(self), (c) => {
      const _bind = _M0IPC14char4CharPB4Show10to__string(c);
      return new _M0TPC16string10StringView(_bind, 0, _bind.length);
    });
  }
  const remaining = new _M0TPB8MutLocalGORPC16string10StringViewE(self);
  return _M0MPB4Iter4IterGUsRPC14json4JsonEE(() => {
    const _bind = remaining.val;
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some = _bind;
      const _view = _Some;
      const _bind$2 = _M0MPC16string10StringView4find(_view, sep);
      if (_bind$2 === undefined) {
        remaining.val = undefined;
        return _view;
      } else {
        const _Some$2 = _bind$2;
        const _end = _Some$2;
        remaining.val = _M0MPC16string10StringView12unsafe__view(_view, _end + sep_len | 0, _view.end - _view.start | 0);
        return _M0MPC16string10StringView12unsafe__view(_view, 0, _end);
      }
    }
  }, undefined);
}
function _M0MPC16string6String5split(self, sep) {
  return _M0MPC16string10StringView5split(new _M0TPC16string10StringView(self, 0, self.length), sep);
}
function _M0MPC16string6String12replace__all(self, old, new$$) {
  const len = self.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(len);
  const old_len = old.end - old.start | 0;
  const new$2 = _M0MPC16string10StringView9to__owned(new$$);
  if (old_len === 0) {
    buf.val = `${buf.val}${new$2}`;
    const _bind = self.length;
    let _tmp = 0;
    while (true) {
      const _string_index = _tmp;
      if (_string_index < _bind) {
        let _decoded_next_string_index;
        let _decoded_char;
        _L: {
          const _bind$2 = self.charCodeAt(_string_index);
          if (_bind$2 >= 55296 && _bind$2 <= 56319 && (_string_index + 1 | 0) < _bind) {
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
        _M0IPB13StringBuilderPB6Logger11write__char(buf, _decoded_char);
        buf.val = `${buf.val}${new$2}`;
        _tmp = _decoded_next_string_index;
        continue;
      } else {
        break;
      }
    }
    return buf.val;
  } else {
    const first_end = _M0MPC16string6String4find(self, old);
    if (first_end === undefined) {
      return self;
    } else {
      const _Some = first_end;
      const _end = _Some;
      let _tmp = new _M0TPC16string10StringView(self, 0, self.length);
      let _tmp$2 = _end;
      while (true) {
        const view = _tmp;
        const end = _tmp$2;
        const seg = _M0MPC16string10StringView12unsafe__view(view, 0, end);
        _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE(buf, seg.str, seg.start, seg.end - seg.start | 0);
        buf.val = `${buf.val}${new$2}`;
        if ((end + old_len | 0) <= len) {
          const next_view = _M0MPC16string10StringView12unsafe__view(view, end + old_len | 0, view.end - view.start | 0);
          const _bind = _M0MPC16string10StringView4find(next_view, old);
          if (_bind === undefined) {
            _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE(buf, next_view.str, next_view.start, next_view.end - next_view.start | 0);
            break;
          } else {
            const _Some$2 = _bind;
            const _next_end = _Some$2;
            _tmp = next_view;
            _tmp$2 = _next_end;
            continue;
          }
        } else {
          break;
        }
      }
      return buf.val;
    }
  }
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
function _M0MPC16string6String16lexical__compare(self, other) {
  return _M0MPC16string10StringView16lexical__compare(new _M0TPC16string10StringView(self, 0, self.length), new _M0TPC16string10StringView(other, 0, other.length));
}
function _M0MPC16string6String28compare__ignore__ascii__case(self, other) {
  return _M0MPC16string10StringView28compare__ignore__ascii__case(new _M0TPC16string10StringView(self, 0, self.length), new _M0TPC16string10StringView(other, 0, other.length));
}
function _M0MPC16string6String26equal__ignore__ascii__case(self, other) {
  return _M0MPC16string10StringView26equal__ignore__ascii__case(new _M0TPC16string10StringView(self, 0, self.length), new _M0TPC16string10StringView(other, 0, other.length));
}
function _M0IPC13int3IntPB4Show10to__string(self) {
  return _M0MPC13int3Int18to__string_2einner(self, 10);
}
function _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(array) {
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
function _M0IPC16option6OptionPB2Eq5equalGiE(self, other) {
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
function _M0MPC16option6Option10unwrap__orGOsE(self, default$$) {
  if (self.$tag === 1) {
    const _Some = self;
    const _t = _Some._0;
    return _t;
  } else {
    return default$$;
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
function _M0FPB8new__mapGsOsE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsOsE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(_bind$2, _bind$3, psl, hash, key, value);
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
function _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE(_bind$2, _bind$3, psl, hash, key, value);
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
function _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(_bind$2, _bind$3, psl, hash, key, value);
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
function _M0MPB3Map3setGssE(self, key, value) {
  _M0MPB3Map15set__with__hashGssE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsiE(self, key, value) {
  _M0MPB3Map15set__with__hashGsiE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGsEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGsEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsOsE(self, key, value) {
  _M0MPB3Map15set__with__hashGsOsE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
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
function _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(m, e._0, e._1);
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
function _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE(m, e._0, e._1);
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
function _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(arr, capacity) {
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
      _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(m, e._0, e._1);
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
function _M0MPB3Map3getGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE(self, key) {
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
function _M0MPB3Map3getGsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(self, key) {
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
function _M0MPB3Map2atGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      $panic();
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return _entry.value;
      }
      if (i <= _entry.psl) {
        _tmp = i + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      } else {
        $panic();
      }
    }
    continue;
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
function _M0MPB3Map8containsGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(self, key) {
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
function _M0MPB3Map8containsGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(self, key) {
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
function _M0MPC14char4Char21is__ascii__alphabetic(self) {
  return self >= 65 && self <= 90 ? true : self >= 97 && self <= 122;
}
function _M0MPC14char4Char11is__numeric(self) {
  if (self >= 48 && self <= 57) {
    return true;
  }
  if (self < 178) {
    return false;
  }
  return self === 178 ? true : self === 179 ? true : self === 185 ? true : self === 188 ? true : self === 189 ? true : self === 190 ? true : self >= 1632 && self <= 1641 ? true : self >= 1776 && self <= 1785 ? true : self >= 1984 && self <= 1993 ? true : self >= 2406 && self <= 2415 ? true : self >= 2534 && self <= 2543 ? true : self >= 2548 && self <= 2553 ? true : self >= 2662 && self <= 2671 ? true : self >= 2790 && self <= 2799 ? true : self >= 2918 && self <= 2927 ? true : self >= 2930 && self <= 2935 ? true : self >= 3046 && self <= 3055 ? true : self >= 3056 && self <= 3058 ? true : self >= 3174 && self <= 3183 ? true : self >= 3192 && self <= 3198 ? true : self >= 3302 && self <= 3311 ? true : self >= 3416 && self <= 3422 ? true : self >= 3430 && self <= 3439 ? true : self >= 3440 && self <= 3448 ? true : self >= 3558 && self <= 3567 ? true : self >= 3664 && self <= 3673 ? true : self >= 3792 && self <= 3801 ? true : self >= 3872 && self <= 3891 ? true : self >= 4160 && self <= 4169 ? true : self >= 4240 && self <= 4249 ? true : self >= 4969 && self <= 4988 ? true : self >= 5870 && self <= 5872 ? true : self >= 6112 && self <= 6121 ? true : self >= 6128 && self <= 6137 ? true : self >= 6160 && self <= 6169 ? true : self >= 6470 && self <= 6479 ? true : self >= 6608 && self <= 6618 ? true : self >= 6784 && self <= 6793 ? true : self >= 6800 && self <= 6809 ? true : self >= 6992 && self <= 7001 ? true : self >= 7088 && self <= 7097 ? true : self >= 7232 && self <= 7241 ? true : self >= 7248 && self <= 7257 ? true : self === 8304 ? true : self >= 8308 && self <= 8313 ? true : self >= 8320 && self <= 8329 ? true : self >= 8528 && self <= 8578 ? true : self >= 8581 && self <= 8585 ? true : self >= 9312 && self <= 9371 ? true : self >= 9450 && self <= 9471 ? true : self >= 10102 && self <= 10131 ? true : self === 11517 ? true : self === 12295 ? true : self >= 12321 && self <= 12329 ? true : self >= 12344 && self <= 12346 ? true : self >= 12690 && self <= 12693 ? true : self >= 12832 && self <= 12841 ? true : self >= 12872 && self <= 12879 ? true : self >= 12881 && self <= 12895 ? true : self >= 12928 && self <= 12937 ? true : self >= 12977 && self <= 12991 ? true : self >= 42528 && self <= 42537 ? true : self >= 42726 && self <= 42735 ? true : self >= 43056 && self <= 43061 ? true : self >= 43216 && self <= 43225 ? true : self >= 43264 && self <= 43273 ? true : self >= 43472 && self <= 43481 ? true : self >= 43504 && self <= 43513 ? true : self >= 43600 && self <= 43609 ? true : self >= 44016 && self <= 44025 ? true : self >= 65296 && self <= 65305 ? true : self >= 65799 && self <= 65843 ? true : self >= 65856 && self <= 65912 ? true : self >= 65930 && self <= 65931 ? true : self >= 66273 && self <= 66299 ? true : self >= 66336 && self <= 66339 ? true : self === 66369 ? true : self === 66378 ? true : self >= 66513 && self <= 66517 ? true : self >= 66720 && self <= 66729 ? true : self >= 67672 && self <= 67679 ? true : self >= 67705 && self <= 67711 ? true : self >= 67751 && self <= 67759 ? true : self >= 67835 && self <= 67839 ? true : self >= 67862 && self <= 67867 ? true : self >= 68028 && self <= 68029 ? true : self >= 68032 && self <= 68047 ? true : self >= 68050 && self <= 68095 ? true : self >= 68160 && self <= 68168 ? true : self >= 68221 && self <= 68222 ? true : self >= 68253 && self <= 68255 ? true : self >= 68331 && self <= 68335 ? true : self >= 68440 && self <= 68447 ? true : self >= 68472 && self <= 68479 ? true : self >= 68521 && self <= 68527 ? true : self >= 68858 && self <= 68863 ? true : self >= 68912 && self <= 68921 ? true : self >= 68928 && self <= 68937 ? true : self >= 69216 && self <= 69246 ? true : self >= 69405 && self <= 69414 ? true : self >= 69457 && self <= 69460 ? true : self >= 69573 && self <= 69579 ? true : self >= 69714 && self <= 69743 ? true : self >= 69872 && self <= 69881 ? true : self >= 69942 && self <= 69951 ? true : self >= 70096 && self <= 70105 ? true : self >= 70113 && self <= 70132 ? true : self >= 70384 && self <= 70393 ? true : self >= 70736 && self <= 70745 ? true : self >= 70864 && self <= 70873 ? true : self >= 71248 && self <= 71257 ? true : self >= 71360 && self <= 71369 ? true : self >= 71376 && self <= 71395 ? true : self >= 71472 && self <= 71483 ? true : self >= 71904 && self <= 71922 ? true : self >= 72016 && self <= 72025 ? true : self >= 72688 && self <= 72697 ? true : self >= 72784 && self <= 72812 ? true : self >= 73040 && self <= 73049 ? true : self >= 73120 && self <= 73129 ? true : self >= 73552 && self <= 73561 ? true : self >= 73664 && self <= 73684 ? true : self >= 74752 && self <= 74862 ? true : self >= 90416 && self <= 90425 ? true : self >= 92768 && self <= 92777 ? true : self >= 92864 && self <= 92873 ? true : self >= 93008 && self <= 93017 ? true : self >= 93019 && self <= 93025 ? true : self >= 93552 && self <= 93561 ? true : self >= 93824 && self <= 93846 ? true : self >= 118000 && self <= 118009 ? true : self >= 119488 && self <= 119507 ? true : self >= 119520 && self <= 119539 ? true : self >= 119648 && self <= 119672 ? true : self >= 120782 && self <= 120831 ? true : self >= 123200 && self <= 123209 ? true : self >= 123632 && self <= 123641 ? true : self >= 124144 && self <= 124153 ? true : self >= 124401 && self <= 124410 ? true : self >= 125127 && self <= 125135 ? true : self >= 125264 && self <= 125273 ? true : self >= 126065 && self <= 126123 ? true : self >= 126125 && self <= 126127 ? true : self >= 126129 && self <= 126132 ? true : self >= 126209 && self <= 126253 ? true : self >= 126255 && self <= 126269 ? true : self >= 127232 && self <= 127244 ? true : self >= 130032 && self <= 130041;
}
function _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, i, j) {
  const temp = arr.buf[arr.start + i | 0];
  arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
  arr.buf[arr.start + j | 0] = temp;
}
function _M0MPC15array12MutArrayView5sliceGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, start, end) {
  const _bind = arr.end - arr.start | 0;
  if (start < 0 || (start > end || end > _bind)) {
    $panic();
  }
  return new _M0TPB12MutArrayViewGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr.buf, start + arr.start | 0, end + arr.start | 0);
}
function _M0MPC15array12MutArrayView14rev__in__placeGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr) {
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
function _M0FPB23fixed__bubble__sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, cmp) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, j, j - 1 | 0);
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
function _M0FPB24fixed__choose__pivot__byN7sort__2S2252GRP37xmatrix13protocol__mbt6notion13TextFileEntryE(_env, a, b) {
  const swaps = _env._2;
  const cmp = _env._1;
  const arr = _env._0;
  if (cmp(arr.buf[arr.start + a | 0], arr.buf[arr.start + b | 0]) > 0) {
    _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, a, b);
    swaps.val = swaps.val + 1 | 0;
    return;
  } else {
    return;
  }
}
function _M0FPB24fixed__choose__pivot__byN7sort__3S2253GRP37xmatrix13protocol__mbt6notion13TextFileEntryE(_env, a, b, c) {
  _M0FPB24fixed__choose__pivot__byN7sort__2S2252GRP37xmatrix13protocol__mbt6notion13TextFileEntryE(_env, a, b);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2252GRP37xmatrix13protocol__mbt6notion13TextFileEntryE(_env, b, c);
  _M0FPB24fixed__choose__pivot__byN7sort__2S2252GRP37xmatrix13protocol__mbt6notion13TextFileEntryE(_env, a, b);
}
function _M0FPB24fixed__choose__pivot__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, cmp) {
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
      _M0FPB24fixed__choose__pivot__byN7sort__3S2253GRP37xmatrix13protocol__mbt6notion13TextFileEntryE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2253GRP37xmatrix13protocol__mbt6notion13TextFileEntryE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S2253GRP37xmatrix13protocol__mbt6notion13TextFileEntryE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB24fixed__choose__pivot__byN7sort__3S2253GRP37xmatrix13protocol__mbt6notion13TextFileEntryE(_env, a, b, c);
  }
  if (swaps.val === 12) {
    _M0MPC15array12MutArrayView14rev__in__placeGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr);
    return { _0: (len - b | 0) - 1 | 0, _1: true };
  } else {
    return { _0: b, _1: swaps.val === 0 };
  }
}
function _M0FPB21fixed__sift__down__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, index, cmp) {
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
      _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, index$2, child$2);
      _tmp = child$2;
      _tmp$2 = (Math.imul(child$2, 2) | 0) + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB21fixed__heap__sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, cmp) {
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
      _M0FPB21fixed__sift__down__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, i, cmp);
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
      _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, 0, i);
      _M0FPB21fixed__sift__down__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(_M0MPC15array12MutArrayView5sliceGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, 0, i), 0, cmp);
      _tmp$3 = i - 1 | 0;
      _tmp$4 = i > 1;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB20fixed__partition__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, cmp, pivot_index) {
  _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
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
          _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, i, j);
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
      _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
      return { _0: i, _1: partitioned };
    }
  }
}
function _M0FPB28fixed__try__bubble__sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, cmp) {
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
          _M0MPC15array12MutArrayView4swapGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, j, j - 1 | 0);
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
function _M0FPB22fixed__quick__sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr, cmp, pred, limit) {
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
        _M0FPB23fixed__bubble__sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr$2, cmp);
      }
      return undefined;
    }
    if (limit$2 === 0) {
      _M0FPB21fixed__heap__sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr$2, cmp);
      return undefined;
    }
    const _bind = _M0FPB24fixed__choose__pivot__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr$2, cmp);
    const _pivot_index = _bind._0;
    const _likely_sorted = _bind._1;
    if (was_partitioned && (balanced && _likely_sorted)) {
      if (_M0FPB28fixed__try__bubble__sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr$2, cmp)) {
        return undefined;
      }
    }
    const _bind$2 = _M0FPB20fixed__partition__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr$2, cmp, _pivot_index);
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
        _tmp$2 = _M0MPC15array12MutArrayView5sliceGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr$2, i, len);
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
    const left = _M0MPC15array12MutArrayView5sliceGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr$2, 0, _pivot);
    const right = _M0MPC15array12MutArrayView5sliceGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(arr$2, _pivot + 1 | 0, len);
    if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
      _M0FPB22fixed__quick__sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(left, cmp, pred$2, limit$3);
      _tmp = limit$3;
      _tmp$2 = right;
      _tmp$3 = arr$2.buf[arr$2.start + _pivot | 0];
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    } else {
      _M0FPB22fixed__quick__sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(right, cmp, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
      _tmp = limit$3;
      _tmp$2 = left;
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    }
  }
}
function _M0MPC15array12MutArrayView8sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(self, cmp) {
  _M0FPB22fixed__quick__sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(self, cmp, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
}
function _M0MPC15array5Array8sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(self, cmp) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView8sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(new _M0TPB12MutArrayViewGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(self.buf, 0, _bind), cmp);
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS2621, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS2749;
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
    return _M0FPC14json12checked__mulN6constrS3028;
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
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(_vec, value$2);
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
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(vec, value);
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
function _M0FP37xmatrix13protocol__mbt6notion16is__js__ws__code(c) {
  return c === 32 || (c >= 9 && c <= 13 || (c === 160 || (c === 5760 || (c >= 8192 && c <= 8202 || (c === 8232 || (c === 8233 || (c === 8239 || (c === 8287 || (c === 12288 || c === 65279)))))))));
}
function _M0FP37xmatrix13protocol__mbt6notion20trim__js__ws__bounds(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _p = start;
      _tmp = _M0FP37xmatrix13protocol__mbt6notion16is__js__ws__code(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
      const _p = end - 1 | 0;
      _tmp = _M0FP37xmatrix13protocol__mbt6notion16is__js__ws__code(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
  return { _0: start, _1: end };
}
function _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(s) {
  const _bind = _M0FP37xmatrix13protocol__mbt6notion20trim__js__ws__bounds(s);
  const _start = _bind._0;
  const _end = _bind._1;
  return _start === 0 && _end === s.length ? s : s.substring(_start, _end);
}
function _M0FP37xmatrix13protocol__mbt6notion19trim__js__ws__start(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _p = start;
      _tmp = _M0FP37xmatrix13protocol__mbt6notion16is__js__ws__code(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
  return start === 0 ? s : s.substring(start, len);
}
function _M0FP37xmatrix13protocol__mbt6notion17trim__js__ws__end(s) {
  const len = s.length;
  let end = len;
  while (true) {
    let _tmp;
    if (end > 0) {
      const _p = end - 1 | 0;
      _tmp = _M0FP37xmatrix13protocol__mbt6notion16is__js__ws__code(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
  return end === len ? s : s.substring(0, end);
}
function _M0FP37xmatrix13protocol__mbt6notion20unicode__lower__char(c) {
  const code = c;
  return code >= 65 && code <= 90 ? code + 32 | 0 : code < 128 ? c : code >= 192 && code <= 214 || code >= 216 && code <= 222 ? code + 32 | 0 : code >= 256 && (code <= 302 && (code & 1) === 0) ? code + 1 | 0 : code >= 306 && (code <= 310 && (code & 1) === 0) ? code + 1 | 0 : code >= 313 && (code <= 327 && (code & 1) === 1) ? code + 1 | 0 : code >= 330 && (code <= 374 && (code & 1) === 0) ? code + 1 | 0 : code === 376 ? 255 : code >= 377 && (code <= 381 && (code & 1) === 1) ? code + 1 | 0 : code >= 913 && code <= 929 || code >= 931 && code <= 939 ? code + 32 | 0 : code === 1025 ? 1105 : code >= 1040 && code <= 1071 ? code + 32 | 0 : code >= 65313 && code <= 65338 ? code + 32 | 0 : c;
}
function _M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(s) {
  let changed = false;
  const _bind = s.length;
  let _tmp = 0;
  while (true) {
    const _string_index = _tmp;
    if (_string_index < _bind) {
      let _decoded_next_string_index;
      let _decoded_char;
      _L: {
        const _bind$2 = s.charCodeAt(_string_index);
        if (_bind$2 >= 55296 && _bind$2 <= 56319 && (_string_index + 1 | 0) < _bind) {
          const _bind$3 = s.charCodeAt(_string_index + 1 | 0);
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
      if (_M0FP37xmatrix13protocol__mbt6notion20unicode__lower__char(_decoded_char) !== _decoded_char) {
        changed = true;
        break;
      }
      _tmp = _decoded_next_string_index;
      continue;
    } else {
      break;
    }
  }
  if (!changed) {
    return s;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _bind$2 = s.length;
  let _tmp$2 = 0;
  while (true) {
    const _string_index = _tmp$2;
    if (_string_index < _bind$2) {
      let _decoded_next_string_index;
      let _decoded_char;
      _L: {
        const _bind$3 = s.charCodeAt(_string_index);
        if (_bind$3 >= 55296 && _bind$3 <= 56319 && (_string_index + 1 | 0) < _bind$2) {
          const _bind$4 = s.charCodeAt(_string_index + 1 | 0);
          if (_bind$4 >= 56320 && _bind$4 <= 57343) {
            const _tmp$3 = _string_index + 2 | 0;
            const _p = (((Math.imul(_bind$3 - 55296 | 0, 1024) | 0) + _bind$4 | 0) - 56320 | 0) + 65536 | 0;
            _decoded_next_string_index = _tmp$3;
            _decoded_char = _p;
            break _L;
          } else {
            const _tmp$3 = _string_index + 1 | 0;
            const _p = _bind$3;
            _decoded_next_string_index = _tmp$3;
            _decoded_char = _p;
            break _L;
          }
        } else {
          const _tmp$3 = _string_index + 1 | 0;
          const _p = _bind$3;
          _decoded_next_string_index = _tmp$3;
          _decoded_char = _p;
          break _L;
        }
      }
      _M0IPB13StringBuilderPB6Logger11write__char(sb, _M0FP37xmatrix13protocol__mbt6notion20unicode__lower__char(_decoded_char));
      _tmp$2 = _decoded_next_string_index;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt6notion13is__hex__code(c) {
  return c >= 48 && c <= 57 || (c >= 65 && c <= 70 || c >= 97 && c <= 102);
}
function _M0FP37xmatrix13protocol__mbt6notion8hex__val(c) {
  return c >= 48 && c <= 57 ? c - 48 | 0 : c >= 65 && c <= 70 ? (c - 65 | 0) + 10 | 0 : c >= 97 && c <= 102 ? (c - 97 | 0) + 10 | 0 : -1;
}
function _M0FP37xmatrix13protocol__mbt6notion19format__hex32__uuid(hex_codes) {
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 32) {
      if (i === 8 || (i === 12 || (i === 16 || i === 20))) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, 45);
      }
      const _p = i >>> 0 < hex_codes.length ? hex_codes[i] : $oob();
      _M0IPB13StringBuilderPB6Logger11write__char(sb, _p >= 65 && _p <= 90 ? _p + 32 | 0 : _p);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt6notion21normalize__notion__id(raw) {
  const _bind = _M0FP37xmatrix13protocol__mbt6notion20trim__js__ws__bounds(raw);
  const _start = _bind._0;
  const _end = _bind._1;
  const buf = $make_array_len_and_init(32, 0);
  let count = 0;
  let _tmp = _start;
  while (true) {
    const i = _tmp;
    if (i < _end) {
      _L: {
        const c = i >>> 0 < raw.length ? raw.charCodeAt(i) : $oob();
        if (c === 45) {
          break _L;
        }
        if (!_M0FP37xmatrix13protocol__mbt6notion13is__hex__code(c) || count >= 32) {
          return undefined;
        }
        const _tmp$2 = count;
        if (_tmp$2 >>> 0 < buf.length) {
          buf[_tmp$2] = c;
        } else {
          $oob();
        }
        count = count + 1 | 0;
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return count !== 32 ? undefined : _M0FP37xmatrix13protocol__mbt6notion19format__hex32__uuid(buf);
}
function _M0FP37xmatrix13protocol__mbt6notion19is__valid__hostname(host) {
  const len = host.length;
  if (len === 0 || (0 >>> 0 < host.length ? host.charCodeAt(0) : $oob()) === 46) {
    return false;
  }
  let prev_dot = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < host.length ? host.charCodeAt(i) : $oob();
      if (c === 46) {
        if (prev_dot) {
          return false;
        }
        prev_dot = true;
      } else {
        prev_dot = false;
        const ok = c >= 97 && c <= 122 || (c >= 48 && c <= 57 || (c === 45 || c === 95));
        if (!ok) {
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
function _M0FP37xmatrix13protocol__mbt6notion16is__notion__host(hostname) {
  const host = _M0MPC16string6String9to__lower(hostname);
  if (!_M0FP37xmatrix13protocol__mbt6notion19is__valid__hostname(host)) {
    return false;
  }
  return host === "notion.so" || (host === "www.notion.so" || (host === "notion.site" || (host === "www.notion.site" || (host.length > 12 && _M0MPC16string6String11has__suffix(host, _M0FP37xmatrix13protocol__mbt6notion16is__notion__hostN6recordS3515) || (host === "app.notion.com" || host === "www.app.notion.com")))));
}
function _M0FP37xmatrix13protocol__mbt6notion33parse__http__url__host__and__path(raw) {
  const s = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(raw);
  const len = s.length;
  let pos = 0;
  if (len >= 8 && _M0MPC16string6String26equal__ignore__ascii__case(s.substring(0, 6), "https:")) {
    pos = 6;
  } else {
    if (len >= 7 && _M0MPC16string6String26equal__ignore__ascii__case(s.substring(0, 5), "http:")) {
      pos = 5;
    } else {
      return undefined;
    }
  }
  while (true) {
    let _tmp;
    if (pos < len) {
      let _tmp$2;
      const _p = pos;
      if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 47) {
        _tmp$2 = true;
      } else {
        const _p$2 = pos;
        _tmp$2 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 92;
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
  if (pos <= 6) {
    let _tmp$2;
    const _p = pos - 1 | 0;
    if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) !== 47) {
      const _p$2 = pos - 1 | 0;
      _tmp$2 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) !== 92;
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
  const auth_start = pos;
  while (true) {
    if (pos < len) {
      const _p = pos;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c === 47 || (c === 92 || (c === 63 || c === 35))) {
        break;
      }
      if (c <= 32 || c === 127) {
        return undefined;
      }
      pos = pos + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (pos === auth_start) {
    return undefined;
  }
  const authority = s.substring(auth_start, pos);
  const _bind = _M0MPC16string6String9rev__find(authority, _M0FP37xmatrix13protocol__mbt6notion33parse__http__url__host__and__pathN6recordS3518);
  let hostport;
  if (_bind === undefined) {
    hostport = authority;
  } else {
    const _Some = _bind;
    const _at_idx = _Some;
    hostport = authority.substring(_at_idx + 1 | 0, authority.length);
  }
  if (hostport.length === 0) {
    return undefined;
  }
  const _bind$2 = _M0MPC16string6String4find(hostport, _M0FP37xmatrix13protocol__mbt6notion33parse__http__url__host__and__pathN6recordS3519);
  let hostname;
  if (_bind$2 === undefined) {
    hostname = hostport;
  } else {
    const _Some = _bind$2;
    const _colon_idx = _Some;
    const port_str = hostport.substring(_colon_idx + 1 | 0, hostport.length);
    let _tmp$2 = 0;
    while (true) {
      const j = _tmp$2;
      if (j < port_str.length) {
        const pc = j >>> 0 < port_str.length ? port_str.charCodeAt(j) : $oob();
        if (pc < 48 || pc > 57) {
          return undefined;
        }
        _tmp$2 = j + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    hostname = hostport.substring(0, _colon_idx);
  }
  if (hostname.length === 0) {
    return undefined;
  }
  let _tmp$2;
  if (pos >= len) {
    _tmp$2 = true;
  } else {
    let _tmp$3;
    const _p = pos;
    if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 63) {
      _tmp$3 = true;
    } else {
      const _p$2 = pos;
      _tmp$3 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 35;
    }
    _tmp$2 = _tmp$3;
  }
  if (_tmp$2) {
    return { _0: hostname, _1: "/" };
  }
  const path_start = pos;
  while (true) {
    if (pos < len) {
      const _p = pos;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c === 63 || c === 35) {
        break;
      }
      pos = pos + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: hostname, _1: s.substring(path_start, pos) };
}
function _M0FP37xmatrix13protocol__mbt6notion30extract__notion__id__from__url(url) {
  const _bind = _M0FP37xmatrix13protocol__mbt6notion33parse__http__url__host__and__path(url);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _x = _Some;
    const _hostname = _x._0;
    const _pathname = _x._1;
    if (!_M0FP37xmatrix13protocol__mbt6notion16is__notion__host(_hostname)) {
      return undefined;
    }
    const plen = _pathname.length;
    let run_start = 0;
    let run_len = 0;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < plen) {
        if (_M0FP37xmatrix13protocol__mbt6notion13is__hex__code(i >>> 0 < _pathname.length ? _pathname.charCodeAt(i) : $oob())) {
          if (run_len === 0) {
            run_start = i;
          }
          run_len = run_len + 1 | 0;
          if (run_len === 32) {
            return _M0FP37xmatrix13protocol__mbt6notion21normalize__notion__id(_pathname.substring(run_start, run_start + 32 | 0));
          }
        } else {
          run_len = 0;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt6notion28notion__migrated__page__seed(space_id, source_key) {
  return `xmatrix-notion-migration:${space_id}:${source_key}`;
}
function _M0FP37xmatrix13protocol__mbt6notion30notion__migration__space__seed(owner_user_id, import_key) {
  return `xmatrix-notion-space:${owner_user_id}:${import_key}`;
}
function _M0FP37xmatrix13protocol__mbt6notion25strip__notion__id__suffix(raw_segment) {
  const trimmed = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(raw_segment);
  const tlen = trimmed.length;
  if (tlen > 32) {
    const _p = tlen - 33 | 0;
    const sep = _p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob();
    if (sep === 45 || (sep === 95 || _M0FP37xmatrix13protocol__mbt6notion16is__js__ws__code(sep))) {
      let all_hex = true;
      const buf = $make_array_len_and_init(32, 0);
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < 32) {
          const _p$2 = (tlen - 32 | 0) + i | 0;
          const c = _p$2 >>> 0 < trimmed.length ? trimmed.charCodeAt(_p$2) : $oob();
          if (!_M0FP37xmatrix13protocol__mbt6notion13is__hex__code(c)) {
            all_hex = false;
            break;
          }
          if (i >>> 0 < buf.length) {
            buf[i] = c;
          } else {
            $oob();
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (all_hex) {
        const notion_id = _M0FP37xmatrix13protocol__mbt6notion19format__hex32__uuid(buf);
        const cleaned = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(trimmed.substring(0, tlen - 33 | 0));
        const title = cleaned.length === 0 ? "Untitled" : cleaned;
        return new _M0TP37xmatrix13protocol__mbt6notion17MbtNotionIdSuffix(title, notion_id);
      }
    }
  }
  const _bind = _M0FP37xmatrix13protocol__mbt6notion21normalize__notion__id(trimmed);
  if (_bind === undefined) {
    const title = trimmed.length === 0 ? "Untitled" : trimmed;
    return new _M0TP37xmatrix13protocol__mbt6notion17MbtNotionIdSuffix(title, undefined);
  } else {
    const _Some = _bind;
    const _pure = _Some;
    return new _M0TP37xmatrix13protocol__mbt6notion17MbtNotionIdSuffix("Untitled", _pure);
  }
}
function _M0FP37xmatrix13protocol__mbt6notion21find__code__from__str(s, from, target) {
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
function _M0FP37xmatrix13protocol__mbt6notion23find__image__open__from(s, from) {
  const limit = s.length - 1 | 0;
  let _tmp = from;
  while (true) {
    const i = _tmp;
    if (i < limit) {
      let _tmp$2;
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === 33) {
        const _p = i + 1 | 0;
        _tmp$2 = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 91;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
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
function _M0FP37xmatrix13protocol__mbt6notion23strip__markdown__images(text) {
  const len = text.length;
  if (len < 5) {
    return text;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cursor = 0;
  let scan = 0;
  let close_b = -1;
  let close_p = -1;
  while (true) {
    if (scan < len) {
      const hit = _M0FP37xmatrix13protocol__mbt6notion23find__image__open__from(text, scan);
      if (hit === -1) {
        break;
      }
      const label_start = hit + 2 | 0;
      const next_b = close_b < label_start ? _M0FP37xmatrix13protocol__mbt6notion21find__code__from__str(text, label_start, 93) : close_b;
      if (next_b === -1) {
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
        const next_p = close_p < url_start ? _M0FP37xmatrix13protocol__mbt6notion21find__code__from__str(text, url_start, 41) : close_p;
        if (next_p === -1) {
          break;
        }
        close_p = next_p;
        if (next_p > url_start) {
          if (hit > cursor) {
            const _p = text.substring(cursor, hit);
            sb.val = `${sb.val}${_p}`;
          }
          _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
          cursor = next_p + 1 | 0;
          scan = cursor;
          continue;
        }
      }
      scan = label_start;
      continue;
    } else {
      break;
    }
  }
  if (cursor === 0) {
    return text;
  } else {
    if (cursor < len) {
      const _p = text.substring(cursor, len);
      sb.val = `${sb.val}${_p}`;
    }
    return sb.val;
  }
}
function _M0FP37xmatrix13protocol__mbt6notion27collapse__js__ws__and__trim(s) {
  const _bind = _M0FP37xmatrix13protocol__mbt6notion20trim__js__ws__bounds(s);
  const _start = _bind._0;
  const _end = _bind._1;
  if (_start >= _end) {
    return "";
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let in_ws = false;
  let _tmp = _start;
  while (true) {
    const i = _tmp;
    if (i < _end) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix13protocol__mbt6notion16is__js__ws__code(c)) {
        if (!in_ws) {
          _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
          in_ws = true;
        }
      } else {
        in_ws = false;
        const _p = s.substring(i, i + 1 | 0);
        sb.val = `${sb.val}${_p}`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt6notion26sanitize__page__title__str(raw) {
  if (raw === undefined) {
    return undefined;
  } else {
    const _Some = raw;
    const _s = _Some;
    const stripped = _M0FP37xmatrix13protocol__mbt6notion23strip__markdown__images(_s);
    const cleaned = !(stripped === _s) ? _M0FP37xmatrix13protocol__mbt6notion27collapse__js__ws__and__trim(stripped) : _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_s);
    return cleaned.length > 0 ? cleaned : undefined;
  }
}
function _M0FP37xmatrix13protocol__mbt6notion27truncate__code__points__200(s) {
  const len = s.length;
  if (len <= 200) {
    return s;
  }
  let i = 0;
  let cp = 0;
  while (true) {
    if (i < len && cp < 200) {
      const _p = i;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < len)) {
        const _p$2 = i + 1 | 0;
        const c2 = _p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob();
        if (c2 >= 56320 && c2 <= 57343) {
          i = i + 2 | 0;
        } else {
          i = i + 1 | 0;
        }
      } else {
        i = i + 1 | 0;
      }
      cp = cp + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return i === len ? s : s.substring(0, i);
}
function _M0FP37xmatrix13protocol__mbt6notion25safe__notion__page__title(title, fallback) {
  const _bind = _M0FP37xmatrix13protocol__mbt6notion26sanitize__page__title__str(title);
  if (_bind === undefined) {
    const fb = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix13protocol__mbt6notion26sanitize__page__title__str(fallback), "Untitled");
    return _M0FP37xmatrix13protocol__mbt6notion27truncate__code__points__200(fb);
  } else {
    const _Some = _bind;
    const _normalized = _Some;
    return _M0FP37xmatrix13protocol__mbt6notion27truncate__code__points__200(_normalized);
  }
}
function _M0FP37xmatrix13protocol__mbt6notion35plan__notion__migration__tree__syncN5visitS3626(_env, key, effective_parent, natural_depth, deepest_allowed_key) {
  const depth_clamped_count = _env._4;
  const planned = _env._3;
  const unique = _env._2;
  const children_of = _env._1;
  const max_depth = _env._0;
  const node = _M0MPB3Map2atGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(unique, key);
  const clamped = natural_depth > max_depth;
  const final_parent = clamped ? deepest_allowed_key : effective_parent;
  const final_depth = clamped ? max_depth : natural_depth;
  if (clamped) {
    depth_clamped_count.val = depth_clamped_count.val + 1 | 0;
  }
  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(planned, new _M0TP37xmatrix13protocol__mbt6notion23MbtPlannedMigrationNode(node.sourceKey, node.parentSourceKey, node.title, node.sourceKind, final_parent, final_depth, clamped ? natural_depth : undefined));
  const next_allowed_anchor = final_depth < max_depth ? key : deepest_allowed_key === undefined ? final_parent : deepest_allowed_key;
  const _bind = _M0MPB3Map3getGsRPB5ArrayGsEE(children_of, key);
  if (_bind === undefined) {
    return;
  } else {
    const _Some = _bind;
    const _kids = _Some;
    const _bind$2 = _kids.len;
    const _bind$3 = _kids.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const child_key = _bind$3[_];
        _M0FP37xmatrix13protocol__mbt6notion35plan__notion__migration__tree__syncN5visitS3626(_env, child_key, key, natural_depth + 1 | 0, next_allowed_anchor);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0FP37xmatrix13protocol__mbt6notion35plan__notion__migration__tree__sync(items, existing_page_count, max_pages, parent_depth, max_depth, wrap_in_root_title, wrap_source_key) {
  const base_depth = parent_depth > 0 ? parent_depth : 0;
  const _bind = [];
  const unique = _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(new _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputEE(_bind, 0, 0), undefined);
  const ordered_keys = new _M0TPB5ArrayGsE([], 0);
  let wrap_title_trimmed;
  if (wrap_in_root_title === undefined) {
    wrap_title_trimmed = undefined;
  } else {
    const _Some = wrap_in_root_title;
    const _wt = _Some;
    const t = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_wt);
    wrap_title_trimmed = t.length > 0 ? t : undefined;
  }
  let wrap_key;
  if (wrap_title_trimmed === undefined) {
    wrap_key = undefined;
  } else {
    const _Some = wrap_title_trimmed;
    const _wt = _Some;
    let custom_wk;
    if (wrap_source_key === undefined) {
      custom_wk = undefined;
    } else {
      const _Some$2 = wrap_source_key;
      const _wk = _Some$2;
      const t = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_wk);
      custom_wk = t.length > 0 ? t : undefined;
    }
    let wk;
    if (custom_wk === undefined) {
      wk = `notion-root:${_M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(_wt)}`;
    } else {
      const _Some$2 = custom_wk;
      wk = _Some$2;
    }
    _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(unique, wk, new _M0TP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInput(wk, undefined, _M0FP37xmatrix13protocol__mbt6notion25safe__notion__page__title(_wt, "Notion Import"), _M0FP37xmatrix13protocol__mbt6notion35plan__notion__migration__tree__syncN6constrS3627));
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(ordered_keys, wk);
    wrap_key = wk;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < items.length) {
      _L: {
        const item = i >>> 0 < items.length ? items[i] : $oob();
        const key = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(item.sourceKey);
        if (key.length === 0 || _M0MPB3Map8containsGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(unique, key)) {
          break _L;
        }
        const _bind$2 = item.parentSourceKey;
        let parent_sk;
        if (_bind$2 === undefined) {
          parent_sk = undefined;
        } else {
          const _Some = _bind$2;
          const _p = _Some;
          const tp = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_p);
          parent_sk = tp.length > 0 ? tp : undefined;
        }
        _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(unique, key, new _M0TP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInput(key, parent_sk, _M0FP37xmatrix13protocol__mbt6notion25safe__notion__page__title(item.title, "Untitled"), item.sourceKind));
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(ordered_keys, key);
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const parent_of = _M0MPB3Map3MapGsOsE(new _M0TPB9ArrayViewGUsOsEE(_bind$2, 0, 0), undefined);
  const _bind$3 = ordered_keys.len;
  const _bind$4 = ordered_keys.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const key = _bind$4[_];
      _L: {
        if (_M0IPC16option6OptionPB2Eq5equalGsE(key, wrap_key)) {
          _M0MPB3Map3setGsOsE(parent_of, key, undefined);
          break _L;
        }
        const node = _M0MPB3Map2atGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(unique, key);
        const _bind$5 = node.parentSourceKey;
        if (_bind$5 === undefined) {
          _M0MPB3Map3setGsOsE(parent_of, key, wrap_key);
        } else {
          const _Some = _bind$5;
          const _candidate = _Some;
          if (!(_candidate === key) && _M0MPB3Map8containsGsRP37xmatrix13protocol__mbt6notion25MbtMigrationTreeNodeInputE(unique, _candidate)) {
            _M0MPB3Map3setGsOsE(parent_of, key, _candidate);
          } else {
            _M0MPB3Map3setGsOsE(parent_of, key, wrap_key);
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
  let cycles_broken = 0;
  const _bind$5 = [];
  const state = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$5, 0, 0), undefined);
  const _bind$6 = ordered_keys.len;
  const _bind$7 = ordered_keys.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$6) {
      const key = _bind$7[_];
      _L: {
        if (_M0IPC16option6OptionPB2Eq5equalGiE(_M0MPB3Map3getGsiE(state, key), _M0FP37xmatrix13protocol__mbt6notion35plan__notion__migration__tree__syncN6constrS3628)) {
          break _L;
        }
        const chain = new _M0TPB5ArrayGsE([], 0);
        let current = key;
        while (true) {
          const _bind$8 = current;
          if (_bind$8 === undefined) {
            break;
          } else {
            const _Some = _bind$8;
            const _curr = _Some;
            const st = _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(state, _curr), 0);
            if (st === 2) {
              break;
            }
            if (st === 1) {
              const _bind$9 = chain.len - 1 | 0;
              if (_bind$9 < 0 || _bind$9 >= chain.len) {
                $panic();
              }
              const breaker = chain.buf[_bind$9];
              _M0MPB3Map3setGsOsE(parent_of, breaker, _M0IPC16option6OptionPB2Eq5equalGsE(breaker, wrap_key) ? undefined : wrap_key);
              cycles_broken = cycles_broken + 1 | 0;
              break;
            }
            _M0MPB3Map3setGsiE(state, _curr, 1);
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(chain, _curr);
            current = _M0MPC16option6Option10unwrap__orGOsE(_M0MPB3Map3getGsOsE(parent_of, _curr), undefined);
            continue;
          }
        }
        const _bind$8 = chain.len;
        const _bind$9 = chain.buf;
        let _tmp$4 = 0;
        while (true) {
          const _$2 = _tmp$4;
          if (_$2 < _bind$8) {
            const visited = _bind$9[_$2];
            _M0MPB3Map3setGsiE(state, visited, 2);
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
  const root_children = new _M0TPB5ArrayGsE([], 0);
  const _bind$8 = [];
  const children_of = _M0MPB3Map3MapGsRPB5ArrayGsEE(new _M0TPB9ArrayViewGUsRPB5ArrayGsEEE(_bind$8, 0, 0), undefined);
  const _bind$9 = ordered_keys.len;
  const _bind$10 = ordered_keys.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$9) {
      const key = _bind$10[_];
      const _bind$11 = _M0MPC16option6Option10unwrap__orGOsE(_M0MPB3Map3getGsOsE(parent_of, key), undefined);
      if (_bind$11 === undefined) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(root_children, key);
      } else {
        const _Some = _bind$11;
        const _p = _Some;
        const _bind$12 = _M0MPB3Map3getGsRPB5ArrayGsEE(children_of, _p);
        if (_bind$12 === undefined) {
          _M0MPB3Map3setGsRPB5ArrayGsEE(children_of, _p, new _M0TPB5ArrayGsE([key], 1));
        } else {
          const _Some$2 = _bind$12;
          const _list = _Some$2;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(_list, key);
        }
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const planned = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion23MbtPlannedMigrationNodeE([], 0);
  const depth_clamped_count = new _M0TPB8MutLocalGiE(0);
  const _env = { _0: max_depth, _1: children_of, _2: unique, _3: planned, _4: depth_clamped_count };
  const _bind$11 = root_children.len;
  const _bind$12 = root_children.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$11) {
      const root_key = _bind$12[_];
      _M0FP37xmatrix13protocol__mbt6notion35plan__notion__migration__tree__syncN5visitS3626(_env, root_key, undefined, base_depth + 1 | 0, undefined);
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const clamped_existing = existing_page_count > 0 ? existing_page_count : 0;
  const raw_budget = max_pages - clamped_existing | 0;
  const remaining_budget = raw_budget > 0 ? raw_budget : 0;
  return new _M0TP37xmatrix13protocol__mbt6notion20MbtMigrationTreePlan(_M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt6notion23MbtPlannedMigrationNodeE(planned.buf, 0, planned.len)), cycles_broken, depth_clamped_count.val, remaining_budget, planned.len > remaining_budget);
}
function _M0FP37xmatrix13protocol__mbt6notion20row__has__non__empty(row) {
  const _bind = row.len;
  const _bind$2 = row.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const cell = _bind$2[_];
      if (cell.length > 0) {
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
function _M0FP37xmatrix13protocol__mbt6notion16parse__csv__rows(input) {
  const text = input.length > 0 && (0 >>> 0 < input.length ? input.charCodeAt(0) : $oob()) === 65279 ? input.substring(1, input.length) : input;
  const len = text.length;
  const rows = new _M0TPB5ArrayGAsE([], 0);
  let row = new _M0TPB5ArrayGsE([], 0);
  let cell = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let cell_len = 0;
  let in_quotes = false;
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
          } else {
            in_quotes = false;
            i = i + 1 | 0;
          }
        } else {
          const _p$2 = cell;
          const _p$3 = text.substring(i, i + 1 | 0);
          _p$2.val = `${_p$2.val}${_p$3}`;
          cell_len = cell_len + 1 | 0;
          i = i + 1 | 0;
        }
        continue;
      }
      if (ch === 34 && cell_len === 0) {
        in_quotes = true;
        i = i + 1 | 0;
      } else {
        if (ch === 44) {
          const _tmp = row;
          const _p$2 = cell;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(_tmp, _p$2.val);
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
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(_tmp$2, _p$2.val);
            cell = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            cell_len = 0;
            if (_M0FP37xmatrix13protocol__mbt6notion20row__has__non__empty(row)) {
              const _bind = row;
              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(rows, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(new _M0TPB9ArrayViewGsE(_bind.buf, 0, _bind.len)));
            }
            row = new _M0TPB5ArrayGsE([], 0);
          } else {
            const _p$2 = cell;
            const _p$3 = text.substring(i, i + 1 | 0);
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
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(_tmp, _p.val);
    if (_M0FP37xmatrix13protocol__mbt6notion20row__has__non__empty(row)) {
      const _bind = row;
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(rows, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(new _M0TPB9ArrayViewGsE(_bind.buf, 0, _bind.len)));
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(new _M0TPB9ArrayViewGAsE(rows.buf, 0, rows.len));
}
function _M0FP37xmatrix13protocol__mbt6notion19escape__table__cell(value) {
  const len = value.length;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < value.length ? value.charCodeAt(_p) : $oob();
      let _tmp;
      if (c === 13) {
        let _tmp$2;
        if ((i + 1 | 0) < len) {
          const _p$2 = i + 1 | 0;
          _tmp$2 = (_p$2 >>> 0 < value.length ? value.charCodeAt(_p$2) : $oob()) === 10;
        } else {
          _tmp$2 = false;
        }
        _tmp = _tmp$2;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        const _p$2 = "<br>";
        sb.val = `${sb.val}${_p$2}`;
        i = i + 2 | 0;
      } else {
        if (c === 10) {
          const _p$2 = "<br>";
          sb.val = `${sb.val}${_p$2}`;
          i = i + 1 | 0;
        } else {
          if (c === 92 || c === 124) {
            _M0IPB13StringBuilderPB6Logger11write__char(sb, 92);
            _M0IPB13StringBuilderPB6Logger11write__char(sb, c);
            i = i + 1 | 0;
          } else {
            const _p$2 = value.substring(i, i + 1 | 0);
            sb.val = `${sb.val}${_p$2}`;
            i = i + 1 | 0;
          }
        }
      }
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(sb.val);
}
function _M0FP37xmatrix13protocol__mbt6notion18kv__array__to__map(entries) {
  const _bind = [];
  const m = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.length) {
      const e = i >>> 0 < entries.length ? entries[i] : $oob();
      _M0MPB3Map3setGssE(m, e.key, e.value);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0FP37xmatrix13protocol__mbt6notion13join__strings(items, sep) {
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < items.len) {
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
function _M0FP37xmatrix13protocol__mbt6notion24csv__to__markdown__table(csv, row_page_ids, max_rows) {
  const rows = _M0FP37xmatrix13protocol__mbt6notion16parse__csv__rows(csv);
  if (rows.length === 0) {
    return _M0FP37xmatrix13protocol__mbt6notion24csv__to__markdown__tableN6recordS3782;
  }
  const has_row_links = row_page_ids.length > 0;
  let row_map;
  if (has_row_links) {
    row_map = _M0FP37xmatrix13protocol__mbt6notion18kv__array__to__map(row_page_ids);
  } else {
    const _bind = [];
    row_map = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  }
  const header_row = 0 >>> 0 < rows.length ? rows[0] : $oob();
  const col_count = header_row.length;
  const headers = new _M0TPB5ArrayGsE([], 0);
  const dividers = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < col_count) {
      const esc = _M0FP37xmatrix13protocol__mbt6notion19escape__table__cell(idx >>> 0 < header_row.length ? header_row[idx] : $oob());
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(headers, esc.length > 0 ? esc : `Column ${_M0MPC13int3Int18to__string_2einner(idx + 1 | 0, 10)}`);
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(dividers, "---");
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const data_count = rows.length - 1 | 0;
  const clamped_max = max_rows < 0 ? 0 : max_rows;
  const shown_count = data_count < clamped_max ? data_count : clamped_max;
  const lines = new _M0TPB5ArrayGsE([`| ${_M0FP37xmatrix13protocol__mbt6notion13join__strings(headers, " | ")} |`, `| ${_M0FP37xmatrix13protocol__mbt6notion13join__strings(dividers, " | ")} |`], 2);
  let _tmp$2 = 0;
  while (true) {
    const r = _tmp$2;
    if (r < shown_count) {
      const _tmp$3 = r + 1 | 0;
      const raw_row = _tmp$3 >>> 0 < rows.length ? rows[_tmp$3] : $oob();
      const cells = new _M0TPB5ArrayGsE([], 0);
      let _tmp$4 = 0;
      while (true) {
        const col = _tmp$4;
        if (col < col_count) {
          _L: {
            const raw_cell = col < raw_row.length ? _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(col >>> 0 < raw_row.length ? raw_row[col] : $oob()) : "";
            if (col === 0 && (raw_cell.length > 0 && has_row_links)) {
              const _bind = _M0MPB3Map3getGssE(row_map, _M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(raw_cell));
              if (_bind === undefined) {
              } else {
                const _Some = _bind;
                const _linked_id = _Some;
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(cells, `page:${_linked_id}`);
                break _L;
              }
            }
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(cells, _M0FP37xmatrix13protocol__mbt6notion19escape__table__cell(raw_cell));
            break _L;
          }
          _tmp$4 = col + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `| ${_M0FP37xmatrix13protocol__mbt6notion13join__strings(cells, " | ")} |`);
      _tmp$2 = r + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const truncated = data_count > shown_count;
  if (truncated) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, "");
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `_Showing ${_M0MPC13int3Int18to__string_2einner(shown_count, 10)} of ${_M0MPC13int3Int18to__string_2einner(data_count, 10)} rows._`);
  }
  return new _M0TP37xmatrix13protocol__mbt6notion17MbtCsvTableResult(_M0FP37xmatrix13protocol__mbt6notion13join__strings(lines, "\n"), data_count, truncated);
}
function _M0FP37xmatrix13protocol__mbt6notion20update__fence__state(trimmed, fence) {
  if (trimmed.length < 3) {
    return false;
  }
  const c0 = 0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob();
  if (c0 !== 96 && c0 !== 126) {
    return false;
  }
  if ((1 >>> 0 < trimmed.length ? trimmed.charCodeAt(1) : $oob()) !== c0 || (2 >>> 0 < trimmed.length ? trimmed.charCodeAt(2) : $oob()) !== c0) {
    return false;
  }
  if (!fence.active) {
    fence.active = true;
    fence.marker = c0;
  } else {
    if (c0 === fence.marker) {
      fence.active = false;
    }
  }
  return true;
}
function _M0FP37xmatrix13protocol__mbt6notion23replace__crlf__with__lf(s) {
  if (!_M0MPC16string6String8contains(s, _M0FP37xmatrix13protocol__mbt6notion23replace__crlf__with__lfN6recordS3816)) {
    return s;
  }
  return _M0MPC16string6String12replace__all(s, _M0FP37xmatrix13protocol__mbt6notion23replace__crlf__with__lfN6recordS3817, _M0FP37xmatrix13protocol__mbt6notion23replace__crlf__with__lfN6recordS3818);
}
function _M0FP37xmatrix13protocol__mbt6notion16split__lines__lf(s) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const _it = _M0MPC16string6String5split(s, _M0FP37xmatrix13protocol__mbt6notion16split__lines__lfN6recordS3820);
  while (true) {
    const _bind = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _part = _Some;
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(out, _M0MPC16string10StringView9to__owned(_part));
      continue;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt6notion22collapse__blank__lines(s) {
  const len = s.length;
  if (!_M0MPC16string6String8contains(s, _M0FP37xmatrix13protocol__mbt6notion22collapse__blank__linesN6recordS3828)) {
    return s;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let nl_run = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c === 10) {
        nl_run = nl_run + 1 | 0;
        if (nl_run <= 2) {
          _M0IPB13StringBuilderPB6Logger11write__char(sb, 10);
        }
      } else {
        nl_run = 0;
        const _p = s.substring(i, i + 1 | 0);
        sb.val = `${sb.val}${_p}`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt6notion29match__details__summary__line(trimmed) {
  const len = trimmed.length;
  if (len < 28) {
    return undefined;
  }
  if (!_M0MPC16string6String26equal__ignore__ascii__case(trimmed.substring(0, 9), "<details>")) {
    return undefined;
  }
  let p = 9;
  while (true) {
    let _tmp;
    if (p < len) {
      const _p = p;
      _tmp = _M0FP37xmatrix13protocol__mbt6notion16is__js__ws__code(_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob());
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
  if ((p + 19 | 0) > len) {
    return undefined;
  }
  if (!_M0MPC16string6String26equal__ignore__ascii__case(trimmed.substring(p, p + 9 | 0), "<summary>")) {
    return undefined;
  }
  if (!_M0MPC16string6String26equal__ignore__ascii__case(trimmed.substring(len - 10 | 0, len), "</summary>")) {
    return undefined;
  }
  return _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(trimmed.substring(p + 9 | 0, len - 10 | 0));
}
function _M0FP37xmatrix13protocol__mbt6notion28match__inline__summary__line(trimmed) {
  const len = trimmed.length;
  if (len < 19) {
    return undefined;
  }
  if (!_M0MPC16string6String26equal__ignore__ascii__case(trimmed.substring(0, 9), "<summary>")) {
    return undefined;
  }
  if (!_M0MPC16string6String26equal__ignore__ascii__case(trimmed.substring(len - 10 | 0, len), "</summary>")) {
    return undefined;
  }
  return _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(trimmed.substring(9, len - 10 | 0));
}
function _M0FP37xmatrix13protocol__mbt6notion31clean__notion__export__markdown(markdown) {
  const no_bom = markdown.length > 0 && (0 >>> 0 < markdown.length ? markdown.charCodeAt(0) : $oob()) === 65279 ? markdown.substring(1, markdown.length) : markdown;
  const lines = _M0FP37xmatrix13protocol__mbt6notion16split__lines__lf(_M0FP37xmatrix13protocol__mbt6notion23replace__crlf__with__lf(no_bom));
  const out = new _M0TPB5ArrayGsE([], 0);
  const fence = new _M0TP37xmatrix13protocol__mbt6notion12FenceTracker(false, 0);
  let in_aside = false;
  const _bind = lines.len;
  const _bind$2 = lines.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const line = _bind$2[_];
      _L: {
        const trimmed = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(line);
        const toggled = _M0FP37xmatrix13protocol__mbt6notion20update__fence__state(trimmed, fence);
        if (toggled || fence.active) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(out, line);
          break _L;
        }
        if (trimmed === "<aside>") {
          in_aside = true;
          break _L;
        }
        if (trimmed === "</aside>") {
          in_aside = false;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(out, "");
          break _L;
        }
        if (in_aside) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(out, trimmed.length > 0 ? `> ${line}` : ">");
          break _L;
        }
        const _bind$3 = _M0FP37xmatrix13protocol__mbt6notion29match__details__summary__line(trimmed);
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _summary = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(out, `**${_summary}**`);
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(out, "");
          break _L;
        }
        if (trimmed === "<details>" || trimmed === "</details>") {
          break _L;
        }
        const _bind$4 = _M0FP37xmatrix13protocol__mbt6notion28match__inline__summary__line(trimmed);
        if (_bind$4 === undefined) {
        } else {
          const _Some = _bind$4;
          const _summary = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(out, `**${_summary}**`);
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(out, "");
          break _L;
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(out, line);
        break _L;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_M0FP37xmatrix13protocol__mbt6notion22collapse__blank__lines(_M0FP37xmatrix13protocol__mbt6notion13join__strings(out, "\n")));
}
function _M0FP37xmatrix13protocol__mbt6notion30normalize__notion__posix__path(path) {
  const normalized_slashes = _M0MPC16string6String8contains(path, _M0FP37xmatrix13protocol__mbt6notion30normalize__notion__posix__pathN6recordS3862) ? _M0MPC16string6String12replace__all(path, _M0FP37xmatrix13protocol__mbt6notion30normalize__notion__posix__pathN6recordS3863, _M0FP37xmatrix13protocol__mbt6notion30normalize__notion__posix__pathN6recordS3864) : path;
  const stack = new _M0TPB5ArrayGsE([], 0);
  const _it = _M0MPC16string6String5split(normalized_slashes, _M0FP37xmatrix13protocol__mbt6notion30normalize__notion__posix__pathN6recordS3865);
  while (true) {
    const _bind = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _raw_part = _Some;
      const part = _M0MPC16string10StringView9to__owned(_raw_part);
      if (part.length === 0 || part === ".") {
        continue;
      }
      if (part === "..") {
        _M0MPC15array5Array3popGsE(stack);
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(stack, part);
      }
      continue;
    }
  }
  return _M0FP37xmatrix13protocol__mbt6notion13join__strings(stack, "/");
}
function _M0FP37xmatrix13protocol__mbt6notion14dirname__posix(path) {
  const _bind = _M0MPC16string6String9rev__find(path, _M0FP37xmatrix13protocol__mbt6notion14dirname__posixN6recordS3875);
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    const _idx = _Some;
    return path.substring(0, _idx);
  }
}
function _M0FP37xmatrix13protocol__mbt6notion15basename__posix(path) {
  const _bind = _M0MPC16string6String9rev__find(path, _M0FP37xmatrix13protocol__mbt6notion15basename__posixN6recordS3880);
  if (_bind === undefined) {
    return path;
  } else {
    const _Some = _bind;
    const _idx = _Some;
    return path.substring(_idx + 1 | 0, path.length);
  }
}
function _M0FP37xmatrix13protocol__mbt6notion21decode__percent__byte(s, pos) {
  if ((pos + 2 | 0) >= s.length || (pos >>> 0 < s.length ? s.charCodeAt(pos) : $oob()) !== 37) {
    return -1;
  }
  const _p = pos + 1 | 0;
  const hi = _M0FP37xmatrix13protocol__mbt6notion8hex__val(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
  const _p$2 = pos + 2 | 0;
  const lo = _M0FP37xmatrix13protocol__mbt6notion8hex__val(_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob());
  return hi < 0 || lo < 0 ? -1 : hi << 4 | lo;
}
function _M0FP37xmatrix13protocol__mbt6notion27decode__uri__component__opt(s) {
  if (!_M0MPC16string6String8contains(s, _M0FP37xmatrix13protocol__mbt6notion27decode__uri__component__optN6recordS3889)) {
    return s;
  }
  const len = s.length;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c !== 37) {
        const _p$2 = s.substring(i, i + 1 | 0);
        sb.val = `${sb.val}${_p$2}`;
        i = i + 1 | 0;
        continue;
      }
      const b0 = _M0FP37xmatrix13protocol__mbt6notion21decode__percent__byte(s, i);
      if (b0 < 0) {
        return undefined;
      }
      if (b0 < 128) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, b0);
        i = i + 3 | 0;
      } else {
        if (b0 >= 194 && b0 <= 223) {
          const b1 = _M0FP37xmatrix13protocol__mbt6notion21decode__percent__byte(s, i + 3 | 0);
          if (b1 < 128 || b1 > 191) {
            return undefined;
          }
          const cp = (b0 & 31) << 6 | b1 & 63;
          _M0IPB13StringBuilderPB6Logger11write__char(sb, cp);
          i = i + 6 | 0;
        } else {
          if (b0 >= 224 && b0 <= 239) {
            const b1 = _M0FP37xmatrix13protocol__mbt6notion21decode__percent__byte(s, i + 3 | 0);
            const b2 = _M0FP37xmatrix13protocol__mbt6notion21decode__percent__byte(s, i + 6 | 0);
            if (b1 < 128 || (b1 > 191 || (b2 < 128 || b2 > 191))) {
              return undefined;
            }
            if (b0 === 224 && b1 < 160 || b0 === 237 && b1 > 159) {
              return undefined;
            }
            const cp = (b0 & 15) << 12 | (b1 & 63) << 6 | b2 & 63;
            _M0IPB13StringBuilderPB6Logger11write__char(sb, cp);
            i = i + 9 | 0;
          } else {
            if (b0 >= 240 && b0 <= 244) {
              const b1 = _M0FP37xmatrix13protocol__mbt6notion21decode__percent__byte(s, i + 3 | 0);
              const b2 = _M0FP37xmatrix13protocol__mbt6notion21decode__percent__byte(s, i + 6 | 0);
              const b3 = _M0FP37xmatrix13protocol__mbt6notion21decode__percent__byte(s, i + 9 | 0);
              if (b1 < 128 || (b1 > 191 || (b2 < 128 || (b2 > 191 || (b3 < 128 || b3 > 191))))) {
                return undefined;
              }
              if (b0 === 240 && b1 < 144 || b0 === 244 && b1 > 143) {
                return undefined;
              }
              const cp = (b0 & 7) << 18 | (b1 & 63) << 12 | (b2 & 63) << 6 | b3 & 63;
              _M0IPB13StringBuilderPB6Logger11write__char(sb, cp);
              i = i + 12 | 0;
            } else {
              return undefined;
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
function _M0FP37xmatrix13protocol__mbt6notion17safe__decode__uri(value) {
  return _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix13protocol__mbt6notion27decode__uri__component__opt(value), value);
}
function _M0FP37xmatrix13protocol__mbt6notion28strip__optional__link__title(trimmed_target) {
  const len = trimmed_target.length;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      let _tmp$2;
      if ((i >>> 0 < trimmed_target.length ? trimmed_target.charCodeAt(i) : $oob()) === 34) {
        const _p = i - 1 | 0;
        _tmp$2 = _M0FP37xmatrix13protocol__mbt6notion16is__js__ws__code(_p >>> 0 < trimmed_target.length ? trimmed_target.charCodeAt(_p) : $oob());
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        return _M0FP37xmatrix13protocol__mbt6notion17trim__js__ws__end(trimmed_target.substring(0, i));
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return trimmed_target;
}
function _M0FP37xmatrix13protocol__mbt6notion29strip__outer__angle__brackets(s) {
  const len = s.length;
  if (len === 0) {
    return s;
  }
  const start = (0 >>> 0 < s.length ? s.charCodeAt(0) : $oob()) === 60 ? 1 : 0;
  let end;
  let _tmp;
  if (len > start) {
    const _p = len - 1 | 0;
    _tmp = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 62;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    end = len - 1 | 0;
  } else {
    end = len;
  }
  return start === 0 && end === len ? s : s.substring(start, end);
}
function _M0FP37xmatrix13protocol__mbt6notion25is__unicode__letter__char(c) {
  if (_M0MPC14char4Char21is__ascii__alphabetic(c)) {
    return true;
  }
  if (c < 170) {
    return false;
  }
  return c === 170 ? true : c === 181 ? true : c === 186 ? true : c >= 192 && c <= 214 ? true : c >= 216 && c <= 246 ? true : c >= 248 && c <= 705 ? true : c >= 710 && c <= 721 ? true : c >= 736 && c <= 740 ? true : c === 748 ? true : c === 750 ? true : c >= 880 && c <= 884 ? true : c >= 886 && c <= 887 ? true : c >= 890 && c <= 893 ? true : c === 895 ? true : c === 902 ? true : c >= 904 && c <= 906 ? true : c === 908 ? true : c >= 910 && c <= 929 ? true : c >= 931 && c <= 1013 ? true : c >= 1015 && c <= 1153 ? true : c >= 1162 && c <= 1327 ? true : c >= 1329 && c <= 1366 ? true : c === 1369 ? true : c >= 1376 && c <= 1416 ? true : c >= 1488 && c <= 1514 ? true : c >= 1519 && c <= 1522 ? true : c >= 1568 && c <= 1610 ? true : c >= 1646 && c <= 1647 ? true : c >= 1649 && c <= 1747 ? true : c === 1749 ? true : c >= 1765 && c <= 1766 ? true : c >= 1774 && c <= 1775 ? true : c >= 1786 && c <= 1788 ? true : c === 1791 ? true : c === 1808 ? true : c >= 1810 && c <= 1839 ? true : c >= 1869 && c <= 1957 ? true : c === 1969 ? true : c >= 1994 && c <= 2026 ? true : c >= 2048 && c <= 2069 ? true : c >= 2112 && c <= 2136 ? true : c >= 2208 && c <= 2249 ? true : c >= 2308 && c <= 2361 ? true : c === 2365 ? true : c === 2384 ? true : c >= 2392 && c <= 2401 ? true : c >= 2417 && c <= 2432 ? true : c >= 2437 && c <= 2489 ? true : c >= 2565 && c <= 2617 ? true : c >= 2693 && c <= 2745 ? true : c >= 2821 && c <= 2873 ? true : c >= 2949 && c <= 3001 ? true : c >= 3077 && c <= 3129 ? true : c >= 3205 && c <= 3257 ? true : c >= 3333 && c <= 3386 ? true : c >= 3461 && c <= 3526 ? true : c >= 3585 && c <= 3632 ? true : c >= 3634 && c <= 3635 ? true : c >= 3648 && c <= 3654 ? true : c >= 3713 && c <= 3760 ? true : c >= 3904 && c <= 3948 ? true : c >= 4096 && c <= 4138 ? true : c >= 4256 && c <= 4346 ? true : c >= 4352 && c <= 4680 ? true : c >= 5024 && c <= 5740 ? true : c >= 5792 && c <= 5866 ? true : c >= 6016 && c <= 6067 ? true : c >= 6176 && c <= 6264 ? true : c >= 7424 && c <= 7615 ? true : c >= 7680 && c <= 8124 ? true : c === 8305 ? true : c === 8319 ? true : c >= 8336 && c <= 8348 ? true : c >= 11264 && c <= 11775 ? true : c >= 12293 && c <= 12294 ? true : c >= 12337 && c <= 12341 ? true : c >= 12347 && c <= 12348 ? true : c >= 12353 && c <= 12438 ? true : c >= 12445 && c <= 12447 ? true : c >= 12449 && c <= 12538 ? true : c >= 12540 && c <= 12543 ? true : c >= 12549 && c <= 12591 ? true : c >= 12593 && c <= 12686 ? true : c >= 12704 && c <= 12735 ? true : c >= 12784 && c <= 12799 ? true : c >= 13312 && c <= 19903 ? true : c >= 19968 && c <= 40959 ? true : c >= 40960 && c <= 42124 ? true : c >= 42192 && c <= 42508 ? true : c >= 42560 && c <= 42606 ? true : c >= 42786 && c <= 43007 ? true : c >= 44032 && c <= 55203 ? true : c >= 63744 && c <= 64255 ? true : c >= 64256 && c <= 64829 ? true : c >= 65136 && c <= 65276 ? true : c >= 65313 && c <= 65338 ? true : c >= 65345 && c <= 65370 ? true : c >= 65382 && c <= 65500 ? true : c >= 65536 && c <= 68095 ? true : c >= 131072 && c <= 195103 ? true : c >= 196608 && c <= 205743;
}
function _M0FP37xmatrix13protocol__mbt6notion16is__safe__anchor(anchor) {
  if (anchor.length === 0) {
    return false;
  }
  let count = 0;
  const _bind = anchor.length;
  let _tmp = 0;
  while (true) {
    const _string_index = _tmp;
    if (_string_index < _bind) {
      let _decoded_next_string_index;
      let _decoded_char;
      _L: {
        const _bind$2 = anchor.charCodeAt(_string_index);
        if (_bind$2 >= 55296 && _bind$2 <= 56319 && (_string_index + 1 | 0) < _bind) {
          const _bind$3 = anchor.charCodeAt(_string_index + 1 | 0);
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
      count = count + 1 | 0;
      if (count > 120) {
        return false;
      }
      if (_decoded_char !== 95 && (_decoded_char !== 45 && (!_M0FP37xmatrix13protocol__mbt6notion25is__unicode__letter__char(_decoded_char) && !_M0MPC14char4Char11is__numeric(_decoded_char)))) {
        return false;
      }
      _tmp = _decoded_next_string_index;
      continue;
    } else {
      break;
    }
  }
  return count >= 1;
}
function _M0FP37xmatrix13protocol__mbt6notion29format__rewritten__page__link(label, page_id, anchor, title_by_page_id) {
  const safe_anchor = _M0FP37xmatrix13protocol__mbt6notion16is__safe__anchor(anchor) ? `#${anchor}` : "";
  const token = `page:${page_id}${safe_anchor}`;
  const trimmed_label = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(label);
  const _bind = _M0MPB3Map3getGssE(title_by_page_id, page_id);
  let target_title;
  if (_bind === undefined) {
    target_title = "";
  } else {
    const _Some = _bind;
    const _t = _Some;
    target_title = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_t);
  }
  return trimmed_label.length === 0 || (target_title.length === 0 || _M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(trimmed_label) === _M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(target_title)) ? token : `${trimmed_label} (${token})`;
}
function _M0FP37xmatrix13protocol__mbt6notion21find__substring__from(s, needle, from) {
  const slen = s.length;
  const nlen = needle.length;
  if ((from + nlen | 0) > slen) {
    return -1;
  }
  const view = new _M0TPC16string10StringView(s, from, slen);
  const _bind = _M0MPC16string10StringView4find(view, new _M0TPC16string10StringView(needle, 0, needle.length));
  if (_bind === undefined) {
    return -1;
  } else {
    const _Some = _bind;
    const _rel = _Some;
    return from + _rel | 0;
  }
}
function _M0FP37xmatrix13protocol__mbt6notion30has__md__or__markdown__ext__ci(path) {
  const len = path.length;
  return len >= 3 && _M0MPC16string6String26equal__ignore__ascii__case(path.substring(len - 3 | 0, len), ".md") ? 3 : len >= 9 && _M0MPC16string6String26equal__ignore__ascii__case(path.substring(len - 9 | 0, len), ".markdown") ? 9 : 0;
}
function _M0FP37xmatrix13protocol__mbt6notion17has__csv__ext__ci(path) {
  const len = path.length;
  return len >= 4 && _M0MPC16string6String26equal__ignore__ascii__case(path.substring(len - 4 | 0, len), ".csv");
}
function _M0FP37xmatrix13protocol__mbt6notion17doc__ext__len__ci(file_name) {
  const md_len = _M0FP37xmatrix13protocol__mbt6notion30has__md__or__markdown__ext__ci(file_name);
  return md_len > 0 ? md_len : _M0FP37xmatrix13protocol__mbt6notion17has__csv__ext__ci(file_name) ? 4 : 0;
}
function _M0FP37xmatrix13protocol__mbt6notion24strip__trailing__all__ci(stem) {
  const len = stem.length;
  return len >= 4 && _M0MPC16string6String26equal__ignore__ascii__case(stem.substring(len - 4 | 0, len), "_all") ? stem.substring(0, len - 4 | 0) : stem;
}
function _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN11append__outS3954(_env, chunk) {
  const out_offset = _env._1;
  const out = _env._0;
  if (chunk.length > 0) {
    out.val = `${out.val}${chunk}`;
    out_offset.val = out_offset.val + chunk.length | 0;
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN16rewrite__segmentS3955(_env, segment) {
  const out_offset = _env._9;
  const seen_assets = _env._8;
  const base_dir = _env._7;
  const notion_id_map = _env._6;
  const export_path_map = _env._5;
  const rewritten_links = _env._4;
  const asset_occurrences = _env._3;
  const _env$2 = _env._2;
  const referenced_assets = _env._1;
  const title_map = _env._0;
  const slen = segment.length;
  let cursor = 0;
  let i = 0;
  let cached_close_b = -1;
  let cached_inner_open = -1;
  let cached_close_p = -1;
  while (true) {
    if (i < slen) {
      const _p = i;
      if ((_p >>> 0 < segment.length ? segment.charCodeAt(_p) : $oob()) !== 91) {
        i = i + 1 | 0;
        continue;
      }
      const close_b = cached_close_b >= (i + 1 | 0) ? cached_close_b : _M0FP37xmatrix13protocol__mbt6notion21find__code__from__str(segment, i + 1 | 0, 93);
      if (close_b < 0) {
        break;
      }
      cached_close_b = close_b;
      const inner_open = cached_inner_open >= (i + 1 | 0) ? cached_inner_open : _M0FP37xmatrix13protocol__mbt6notion21find__code__from__str(segment, i + 1 | 0, 91);
      if (inner_open >= 0) {
        cached_inner_open = inner_open;
      }
      if (inner_open >= 0 && inner_open < close_b) {
        i = inner_open;
        continue;
      }
      let _tmp;
      if ((close_b + 1 | 0) >= slen) {
        _tmp = true;
      } else {
        const _p$2 = close_b + 1 | 0;
        _tmp = (_p$2 >>> 0 < segment.length ? segment.charCodeAt(_p$2) : $oob()) !== 40;
      }
      if (_tmp) {
        i = close_b + 1 | 0;
        continue;
      }
      const close_p = cached_close_p >= (close_b + 2 | 0) ? cached_close_p : _M0FP37xmatrix13protocol__mbt6notion21find__code__from__str(segment, close_b + 2 | 0, 41);
      if (close_p < 0) {
        break;
      }
      cached_close_p = close_p;
      if (close_p === (close_b + 2 | 0)) {
        i = close_p + 1 | 0;
        continue;
      }
      let start;
      let _tmp$2;
      if (i > cursor) {
        const _p$2 = i - 1 | 0;
        _tmp$2 = (_p$2 >>> 0 < segment.length ? segment.charCodeAt(_p$2) : $oob()) === 33;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        start = i - 1 | 0;
      } else {
        start = i;
      }
      const full = segment.substring(start, close_p + 1 | 0);
      const label = segment.substring(i + 1 | 0, close_b);
      const raw_target = segment.substring(close_b + 2 | 0, close_p);
      if (start > cursor) {
        _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN11append__outS3954(_env$2, segment.substring(cursor, start));
      }
      let _return_value;
      _L: {
        _L$2: {
          const trimmed_target = _M0FP37xmatrix13protocol__mbt6notion29strip__outer__angle__brackets(_M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(raw_target));
          const target = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_M0FP37xmatrix13protocol__mbt6notion28strip__optional__link__title(trimmed_target));
          if (target.length === 0 || (_M0MPC16string6String11has__prefix(target, _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN6recordS3956) || (_M0MPC16string6String11has__prefix(target, _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN6recordS3957) || _M0MPC16string6String11has__prefix(target, _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN6recordS3958)))) {
            _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN11append__outS3954(_env$2, full);
            _return_value = undefined;
            break _L$2;
          }
          let path_part;
          let anchor_part;
          _L$3: {
            const _bind = _M0MPC16string6String4find(target, _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN6recordS3959);
            if (_bind === undefined) {
              path_part = target;
              anchor_part = "";
              break _L$3;
            } else {
              const _Some = _bind;
              const _h = _Some;
              path_part = target.substring(0, _h);
              anchor_part = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(target.substring(_h + 1 | 0, target.length));
              break _L$3;
            }
          }
          const is_http = target.length >= 7 && _M0MPC16string6String26equal__ignore__ascii__case(target.substring(0, 7), "http://") || target.length >= 8 && _M0MPC16string6String26equal__ignore__ascii__case(target.substring(0, 8), "https://");
          if (is_http) {
            const _bind = _M0FP37xmatrix13protocol__mbt6notion30extract__notion__id__from__url(target);
            if (_bind === undefined) {
            } else {
              const _Some = _bind;
              const _notion_id = _Some;
              const _bind$2 = _M0MPB3Map3getGssE(notion_id_map, _notion_id);
              if (_bind$2 === undefined) {
              } else {
                const _Some$2 = _bind$2;
                const _target_page_id = _Some$2;
                rewritten_links.val = rewritten_links.val + 1 | 0;
                _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN11append__outS3954(_env$2, _M0FP37xmatrix13protocol__mbt6notion29format__rewritten__page__link(label, _target_page_id, anchor_part, title_map));
                _return_value = undefined;
                break _L$2;
              }
            }
            _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN11append__outS3954(_env$2, full);
            _return_value = undefined;
            break _L$2;
          }
          const decoded_path = _M0FP37xmatrix13protocol__mbt6notion17safe__decode__uri(path_part);
          const joined = base_dir.length > 0 ? `${base_dir}/${decoded_path}` : decoded_path;
          const resolved = _M0FP37xmatrix13protocol__mbt6notion30normalize__notion__posix__path(joined);
          const lower_resolved = _M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(resolved);
          const _bind = _M0MPB3Map3getGssE(export_path_map, lower_resolved);
          if (_bind === undefined) {
          } else {
            const _Some = _bind;
            const _by_path = _Some;
            rewritten_links.val = rewritten_links.val + 1 | 0;
            _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN11append__outS3954(_env$2, _M0FP37xmatrix13protocol__mbt6notion29format__rewritten__page__link(label, _by_path, anchor_part, title_map));
            _return_value = undefined;
            break _L$2;
          }
          const file_name = _M0FP37xmatrix13protocol__mbt6notion15basename__posix(resolved);
          const ext_len = _M0FP37xmatrix13protocol__mbt6notion17doc__ext__len__ci(file_name);
          if (ext_len > 0) {
            const stem_no_ext = file_name.substring(0, file_name.length - ext_len | 0);
            const stem = _M0FP37xmatrix13protocol__mbt6notion24strip__trailing__all__ci(stem_no_ext);
            const _bind$2 = _M0FP37xmatrix13protocol__mbt6notion25strip__notion__id__suffix(stem).notionId;
            if (_bind$2 === undefined) {
            } else {
              const _Some = _bind$2;
              const _path_notion_id = _Some;
              const _bind$3 = _M0MPB3Map3getGssE(notion_id_map, _path_notion_id);
              if (_bind$3 === undefined) {
              } else {
                const _Some$2 = _bind$3;
                const _by_id = _Some$2;
                rewritten_links.val = rewritten_links.val + 1 | 0;
                _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN11append__outS3954(_env$2, _M0FP37xmatrix13protocol__mbt6notion29format__rewritten__page__link(label, _by_id, anchor_part, title_map));
                _return_value = undefined;
                break _L$2;
              }
            }
          }
          if (!_M0MPB3Map8containsGsbE(seen_assets, resolved)) {
            _M0MPB3Map3setGsbE(seen_assets, resolved, true);
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(referenced_assets, resolved);
          }
          const trimmed_lbl = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(label);
          const clean_label = trimmed_lbl.length > 0 ? trimmed_lbl : _M0FP37xmatrix13protocol__mbt6notion15basename__posix(resolved);
          const span_start = out_offset.val;
          _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN11append__outS3954(_env$2, full);
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(asset_occurrences, new _M0TP37xmatrix13protocol__mbt6notion22MbtAssetLinkOccurrence(span_start, out_offset.val, resolved, label, clean_label));
          break _L;
        }
      }
      cursor = close_p + 1 | 0;
      i = cursor;
      continue;
    } else {
      break;
    }
  }
  if (cursor === 0) {
    _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN11append__outS3954(_env$2, segment);
    return;
  } else {
    if (cursor < slen) {
      _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN11append__outS3954(_env$2, segment.substring(cursor, slen));
      return;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__core(markdown, current_path, export_path_entries, notion_id_entries, title_by_page_id_entries) {
  const base_dir = _M0FP37xmatrix13protocol__mbt6notion14dirname__posix(current_path);
  const export_path_map = _M0FP37xmatrix13protocol__mbt6notion18kv__array__to__map(export_path_entries);
  const notion_id_map = _M0FP37xmatrix13protocol__mbt6notion18kv__array__to__map(notion_id_entries);
  const title_map = _M0FP37xmatrix13protocol__mbt6notion18kv__array__to__map(title_by_page_id_entries);
  const referenced_assets = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const seen_assets = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const asset_occurrences = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion22MbtAssetLinkOccurrenceE([], 0);
  const rewritten_links = new _M0TPB8MutLocalGiE(0);
  const out = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const out_offset = new _M0TPB8MutLocalGiE(0);
  const _env = { _0: out, _1: out_offset };
  const _env$2 = { _0: title_map, _1: referenced_assets, _2: _env, _3: asset_occurrences, _4: rewritten_links, _5: export_path_map, _6: notion_id_map, _7: base_dir, _8: seen_assets, _9: out_offset };
  const lines = _M0FP37xmatrix13protocol__mbt6notion16split__lines__lf(markdown);
  const fence = new _M0TP37xmatrix13protocol__mbt6notion12FenceTracker(false, 0);
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < lines.len) {
      if (idx > 0) {
        _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN11append__outS3954(_env, "\n");
      }
      if (idx < 0 || idx >= lines.len) {
        $panic();
      }
      const line = lines.buf[idx];
      const toggled = _M0FP37xmatrix13protocol__mbt6notion20update__fence__state(_M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(line), fence);
      if (toggled || fence.active) {
        _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN11append__outS3954(_env, line);
      } else {
        let _return_value;
        _L: {
          _L$2: {
            if (!_M0MPC16string6String8contains(line, _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN6recordS3960)) {
              _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN16rewrite__segmentS3955(_env$2, line);
              _return_value = undefined;
              break _L$2;
            }
            const llen = line.length;
            let cursor = 0;
            let i = 0;
            while (true) {
              if (i < llen) {
                const _p = i;
                if ((_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob()) !== 96) {
                  i = i + 1 | 0;
                  continue;
                }
                let tick_end = i;
                while (true) {
                  let _tmp$2;
                  if (tick_end < llen) {
                    const _p$2 = tick_end;
                    _tmp$2 = (_p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob()) === 96;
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
                const fence_str = line.substring(i, tick_end);
                const close = _M0FP37xmatrix13protocol__mbt6notion21find__substring__from(line, fence_str, tick_end);
                if (close < 0) {
                  break;
                }
                _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN16rewrite__segmentS3955(_env$2, line.substring(cursor, i));
                const after_close = close + fence_str.length | 0;
                _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN11append__outS3954(_env, line.substring(i, after_close));
                cursor = after_close;
                i = cursor;
                continue;
              } else {
                break;
              }
            }
            _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__coreN16rewrite__segmentS3955(_env$2, line.substring(cursor, llen));
            break _L;
          }
        }
      }
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix13protocol__mbt6notion20MbtLinkRewriteResult(out.val, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(new _M0TPB9ArrayViewGsE(referenced_assets.buf, 0, referenced_assets.len)), rewritten_links.val, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt6notion22MbtAssetLinkOccurrenceE(asset_occurrences.buf, 0, asset_occurrences.len)));
}
function _M0FP37xmatrix13protocol__mbt6notion18strip__leading__h1(markdown) {
  const trimmed = _M0FP37xmatrix13protocol__mbt6notion19trim__js__ws__start(markdown);
  const len = trimmed.length;
  if (len < 3 || ((0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob()) !== 35 || !_M0FP37xmatrix13protocol__mbt6notion16is__js__ws__code(1 >>> 0 < trimmed.length ? trimmed.charCodeAt(1) : $oob()))) {
    return { _0: undefined, _1: trimmed };
  }
  let ws_end = 1;
  while (true) {
    let _tmp;
    if (ws_end < len) {
      const _p = ws_end;
      _tmp = _M0FP37xmatrix13protocol__mbt6notion16is__js__ws__code(_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob());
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
  let _tmp;
  if (ws_end < len) {
    const _p = ws_end;
    _tmp = (_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob()) !== 10;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    const nl = _M0FP37xmatrix13protocol__mbt6notion21find__code__from__str(trimmed, ws_end, 10);
    const line_end = nl >= 0 ? nl : len;
    const h1 = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(trimmed.substring(ws_end, line_end));
    const match_end = nl >= 0 ? nl + 1 | 0 : len;
    const rest = _M0FP37xmatrix13protocol__mbt6notion19trim__js__ws__start(trimmed.substring(match_end, len));
    return { _0: h1, _1: rest };
  }
  let pos = 1;
  while (true) {
    let _tmp$2;
    if (pos < len) {
      const _p = pos;
      _tmp$2 = _M0FP37xmatrix13protocol__mbt6notion16is__js__ws__code(_p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob());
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
  const first_nl = _M0FP37xmatrix13protocol__mbt6notion21find__code__from__str(trimmed, 1, 10);
  if (first_nl > 2) {
    const h1 = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(trimmed.substring(first_nl - 1 | 0, first_nl));
    const rest = _M0FP37xmatrix13protocol__mbt6notion19trim__js__ws__start(trimmed.substring(first_nl + 1 | 0, len));
    return { _0: h1, _1: rest };
  }
  if (first_nl < 0 && len >= 3) {
    const h1 = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(trimmed.substring(len - 1 | 0, len));
    return { _0: h1, _1: "" };
  }
  return { _0: undefined, _1: trimmed };
}
function _M0FP37xmatrix13protocol__mbt6notion28has__ignored__macos__segment(path) {
  const _it = _M0MPC16string6String5split(path, _M0FP37xmatrix13protocol__mbt6notion28has__ignored__macos__segmentN6recordS4079);
  while (true) {
    const _bind = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _seg = _Some;
      if (_M0IPC16string10StringViewPB2Eq5equal(_seg, _M0FP37xmatrix13protocol__mbt6notion28has__ignored__macos__segmentN6recordS4080) || _M0IPC16string10StringViewPB2Eq5equal(_seg, _M0FP37xmatrix13protocol__mbt6notion28has__ignored__macos__segmentN6recordS4081)) {
        return true;
      }
      continue;
    }
  }
  return false;
}
function _M0FP37xmatrix13protocol__mbt6notion21first__slash__segment(path) {
  const _bind = _M0MPC16string6String4find(path, _M0FP37xmatrix13protocol__mbt6notion21first__slash__segmentN6recordS4088);
  if (_bind === undefined) {
    return path;
  } else {
    const _Some = _bind;
    const _idx = _Some;
    return path.substring(0, _idx);
  }
}
function _M0FP37xmatrix13protocol__mbt6notion27compare__path__locale__like(a, b) {
  const cmp_ci = _M0MPC16string6String28compare__ignore__ascii__case(a, b);
  if (cmp_ci !== 0) {
    return cmp_ci;
  } else {
    const min_len = a.length < b.length ? a.length : b.length;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < min_len) {
        const ca = i >>> 0 < a.length ? a.charCodeAt(i) : $oob();
        const cb = i >>> 0 < b.length ? b.charCodeAt(i) : $oob();
        if (ca !== cb) {
          const la = ca >= 65 && ca <= 90 ? ca + 32 | 0 : ca;
          const lb = cb >= 65 && cb <= 90 ? cb + 32 | 0 : cb;
          if (la === lb) {
            return ca > cb ? -1 : 1;
          }
          return ca < cb ? -1 : 1;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0MPC16string6String16lexical__compare(a, b);
  }
}
function _M0FP37xmatrix13protocol__mbt6notion30parse__notion__export__entriesN19unique__source__keyS4103(used_source_keys, notion_id, fallback_path) {
  let base;
  if (notion_id === undefined) {
    base = `notion-path:${_M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(fallback_path)}`;
  } else {
    const _Some = notion_id;
    const _nid = _Some;
    base = `notion:${_nid}`;
  }
  if (!_M0MPB3Map8containsGsbE(used_source_keys, base)) {
    _M0MPB3Map3setGsbE(used_source_keys, base, true);
    return base;
  }
  const disambiguated = `notion-path:${_M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(fallback_path)}`;
  _M0MPB3Map3setGsbE(used_source_keys, disambiguated, true);
  return disambiguated;
}
function _M0FP37xmatrix13protocol__mbt6notion30parse__notion__export__entriesN14ensure__folderS4104(_env, folder_path) {
  const page_by_folder_path = _env._2;
  const folder_pages = _env._1;
  const used_source_keys = _env._0;
  if (folder_path.length === 0) {
    return undefined;
  }
  const lower = _M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(folder_path);
  const _bind = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(page_by_folder_path, lower);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _direct = _Some;
    return _direct.source_key;
  }
  const _bind$2 = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(folder_pages, lower);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _existing_synth = _Some;
    return _existing_synth.sourceKey;
  }
  const parent_folder = _M0FP37xmatrix13protocol__mbt6notion14dirname__posix(folder_path);
  const parent_sk = _M0FP37xmatrix13protocol__mbt6notion30parse__notion__export__entriesN14ensure__folderS4104(_env, parent_folder);
  const seg = _M0FP37xmatrix13protocol__mbt6notion15basename__posix(folder_path);
  const suffix_res = _M0FP37xmatrix13protocol__mbt6notion25strip__notion__id__suffix(seg);
  const source_key = _M0FP37xmatrix13protocol__mbt6notion30parse__notion__export__entriesN19unique__source__keyS4103(used_source_keys, suffix_res.notionId, `folder:${folder_path}`);
  _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(page_by_folder_path, lower, new _M0TP37xmatrix13protocol__mbt6notion11FolderOwner(source_key, "folder"));
  const _tmp = suffix_res.notionId;
  const _tmp$2 = _M0FP37xmatrix13protocol__mbt6notion25safe__notion__page__title(suffix_res.title, "Untitled");
  const _bind$3 = [];
  _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(folder_pages, lower, new _M0TP37xmatrix13protocol__mbt6notion19MbtParsedExportPage(source_key, _tmp, parent_sk, folder_path, _tmp$2, "", "folder", _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(new _M0TPB9ArrayViewGsE(_bind$3, 0, 0))));
  return source_key;
}
function _M0FP37xmatrix13protocol__mbt6notion30parse__notion__export__entries(entries, default_workspace_name) {
  const cleaned = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion18MbtExportFileEntryE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.length) {
      const e = i >>> 0 < entries.length ? entries[i] : $oob();
      const norm_path = _M0FP37xmatrix13protocol__mbt6notion30normalize__notion__posix__path(e.path);
      if (norm_path.length > 0 && !_M0FP37xmatrix13protocol__mbt6notion28has__ignored__macos__segment(norm_path)) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(cleaned, new _M0TP37xmatrix13protocol__mbt6notion18MbtExportFileEntry(norm_path, e.text));
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let workspace_name = default_workspace_name;
  const top_segments = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const seen_top = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = cleaned.len;
  const _bind$3 = cleaned.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$2) {
      const entry = _bind$3[_];
      const top = _M0FP37xmatrix13protocol__mbt6notion21first__slash__segment(entry.path);
      if (!_M0MPB3Map8containsGsbE(seen_top, top)) {
        _M0MPB3Map3setGsbE(seen_top, top, true);
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(top_segments, top);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let normalized_entries;
  if (top_segments.len === 1) {
    if (0 >= top_segments.len) {
      $panic();
    }
    const sole = top_segments.buf[0];
    let all_nested = true;
    const _bind$4 = cleaned.len;
    const _bind$5 = cleaned.buf;
    let _tmp$3 = 0;
    while (true) {
      const _ = _tmp$3;
      if (_ < _bind$4) {
        const entry = _bind$5[_];
        if (!_M0MPC16string6String8contains(entry.path, _M0FP37xmatrix13protocol__mbt6notion30parse__notion__export__entriesN6recordS4105)) {
          all_nested = false;
          break;
        }
        _tmp$3 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (all_nested) {
      const stripped_root = _M0FP37xmatrix13protocol__mbt6notion25strip__notion__id__suffix(sole).title;
      const is_export_prefix = stripped_root.length >= 7 && _M0MPC16string6String26equal__ignore__ascii__case(stripped_root.substring(0, 7), "export-");
      if (stripped_root.length > 0 && !is_export_prefix) {
        workspace_name = stripped_root;
      }
      const sliced = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion18MbtExportFileEntryE([], 0);
      const cut = sole.length + 1 | 0;
      const _bind$6 = cleaned.len;
      const _bind$7 = cleaned.buf;
      let _tmp$4 = 0;
      while (true) {
        const _ = _tmp$4;
        if (_ < _bind$6) {
          const entry = _bind$7[_];
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(sliced, new _M0TP37xmatrix13protocol__mbt6notion18MbtExportFileEntry(entry.path.substring(cut, entry.path.length), entry.text));
          _tmp$4 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      normalized_entries = sliced;
    } else {
      normalized_entries = cleaned;
    }
  } else {
    normalized_entries = cleaned;
  }
  const md_entries = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion13TextFileEntryE([], 0);
  const csv_entries = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion13TextFileEntryE([], 0);
  const asset_paths = new _M0TPB5ArrayGsE([], 0);
  const _bind$4 = normalized_entries.len;
  const _bind$5 = normalized_entries.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$4) {
      const entry = _bind$5[_];
      if (_M0FP37xmatrix13protocol__mbt6notion30has__md__or__markdown__ext__ci(entry.path) > 0) {
        const _bind$6 = entry.text;
        if (_bind$6 === undefined) {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(asset_paths, entry.path);
        } else {
          const _Some = _bind$6;
          const _t = _Some;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(md_entries, new _M0TP37xmatrix13protocol__mbt6notion13TextFileEntry(entry.path, _t));
        }
      } else {
        if (_M0FP37xmatrix13protocol__mbt6notion17has__csv__ext__ci(entry.path)) {
          const _bind$6 = entry.text;
          if (_bind$6 === undefined) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(asset_paths, entry.path);
          } else {
            const _Some = _bind$6;
            const _t = _Some;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(csv_entries, new _M0TP37xmatrix13protocol__mbt6notion13TextFileEntry(entry.path, _t));
          }
        } else {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(asset_paths, entry.path);
        }
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$6 = [];
  const csv_by_canonical = _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE(new _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryEE(_bind$6, 0, 0), undefined);
  const _bind$7 = csv_entries.len;
  const _bind$8 = csv_entries.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$7) {
      const entry = _bind$8[_];
      const plen = entry.path.length;
      const is_all = plen >= 8 && _M0MPC16string6String26equal__ignore__ascii__case(entry.path.substring(plen - 8 | 0, plen), "_all.csv");
      const canonical = is_all ? _M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(`${entry.path.substring(0, plen - 8 | 0)}.csv`) : _M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(entry.path);
      const lower_path = _M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(entry.path);
      const _bind$9 = _M0MPB3Map3getGsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE(csv_by_canonical, canonical);
      if (_bind$9 === undefined) {
        _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE(csv_by_canonical, canonical, new _M0TP37xmatrix13protocol__mbt6notion17CsvCanonicalEntry(entry.path, entry.text, new _M0TPB5ArrayGsE([lower_path], 1), is_all));
      } else {
        const _Some = _bind$9;
        const _existing = _Some;
        if (is_all && !_existing.is_all) {
          _existing.path = entry.path;
          _existing.text = entry.text;
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(_existing.aliases, lower_path);
          _existing.is_all = true;
        } else {
          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(_existing.aliases, lower_path);
        }
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$9 = [];
  const page_by_folder_path = _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(new _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt6notion11FolderOwnerEE(_bind$9, 0, 0), undefined);
  const raw_pages = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion13RawExportPageE([], 0);
  const _bind$10 = [];
  const used_source_keys = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$10, 0, 0), undefined);
  _M0MPC15array5Array8sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(md_entries, (a, b) => _M0FP37xmatrix13protocol__mbt6notion27compare__path__locale__like(a.path, b.path));
  const _bind$11 = md_entries.len;
  const _bind$12 = md_entries.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$11) {
      const entry = _bind$12[_];
      const dir_path = _M0FP37xmatrix13protocol__mbt6notion14dirname__posix(entry.path);
      const file_name = _M0FP37xmatrix13protocol__mbt6notion15basename__posix(entry.path);
      const ext_len = _M0FP37xmatrix13protocol__mbt6notion30has__md__or__markdown__ext__ci(file_name);
      const base_name = file_name.substring(0, file_name.length - ext_len | 0);
      const suffix_res = _M0FP37xmatrix13protocol__mbt6notion25strip__notion__id__suffix(base_name);
      const cleaned_md = _M0FP37xmatrix13protocol__mbt6notion31clean__notion__export__markdown(entry.text);
      const _bind$13 = _M0FP37xmatrix13protocol__mbt6notion18strip__leading__h1(cleaned_md);
      const _h1_opt = _bind$13._0;
      const _rest = _bind$13._1;
      let raw_title;
      if (_h1_opt === undefined) {
        raw_title = suffix_res.title;
      } else {
        const _Some = _h1_opt;
        const _h1 = _Some;
        raw_title = _h1.length > 0 ? _h1 : suffix_res.title;
      }
      const title = _M0FP37xmatrix13protocol__mbt6notion25safe__notion__page__title(raw_title, "Untitled");
      const source_key = _M0FP37xmatrix13protocol__mbt6notion30parse__notion__export__entriesN19unique__source__keyS4103(used_source_keys, suffix_res.notionId, entry.path);
      const folder_owned = dir_path.length > 0 ? `${dir_path}/${base_name}` : base_name;
      _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(page_by_folder_path, _M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(folder_owned), new _M0TP37xmatrix13protocol__mbt6notion11FolderOwner(source_key, "page"));
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(raw_pages, new _M0TP37xmatrix13protocol__mbt6notion13RawExportPage(source_key, suffix_res.notionId, dir_path, folder_owned, entry.path, title, _rest, "page", new _M0TPB5ArrayGsE([_M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(entry.path)], 1)));
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const csv_canon_list = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion17CsvCanonicalEntryE([], 0);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(csv_by_canonical);
  while (true) {
    const _bind$13 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$13 === undefined) {
      break;
    } else {
      const _Some = _bind$13;
      const _x = _Some;
      const _v = _x._1;
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(csv_canon_list, _v);
      continue;
    }
  }
  _M0MPC15array5Array8sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(csv_canon_list, (a, b) => _M0FP37xmatrix13protocol__mbt6notion27compare__path__locale__like(a.path, b.path));
  const _bind$13 = csv_canon_list.len;
  const _bind$14 = csv_canon_list.buf;
  let _tmp$6 = 0;
  while (true) {
    const _ = _tmp$6;
    if (_ < _bind$13) {
      const entry = _bind$14[_];
      _L: {
        const dir_path = _M0FP37xmatrix13protocol__mbt6notion14dirname__posix(entry.path);
        const file_name = _M0FP37xmatrix13protocol__mbt6notion15basename__posix(entry.path);
        const cut_ext = file_name.length >= 8 && _M0MPC16string6String26equal__ignore__ascii__case(file_name.substring(file_name.length - 8 | 0, file_name.length), "_all.csv") ? 8 : 4;
        const base_name = file_name.substring(0, file_name.length - cut_ext | 0);
        const suffix_res = _M0FP37xmatrix13protocol__mbt6notion25strip__notion__id__suffix(base_name);
        const folder_owned = dir_path.length > 0 ? `${dir_path}/${base_name}` : base_name;
        const lower_owned = _M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(folder_owned);
        if (_M0MPB3Map8containsGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(page_by_folder_path, lower_owned)) {
          let attached = false;
          const _bind$15 = raw_pages.len;
          const _bind$16 = raw_pages.buf;
          let _tmp$7 = 0;
          while (true) {
            const _$2 = _tmp$7;
            if (_$2 < _bind$15) {
              const p = _bind$16[_$2];
              if (_M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(p.folder_owned) === lower_owned) {
                const _bind$17 = entry.aliases;
                const _bind$18 = _bind$17.len;
                const _bind$19 = _bind$17.buf;
                let _tmp$8 = 0;
                while (true) {
                  const _$3 = _tmp$8;
                  if (_$3 < _bind$18) {
                    const al = _bind$19[_$3];
                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(p.alias_paths, al);
                    _tmp$8 = _$3 + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                const _tmp$9 = entry.text;
                const _bind$20 = [];
                const table_md = _M0FP37xmatrix13protocol__mbt6notion24csv__to__markdown__table(_tmp$9, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt6notion11MbtKeyValueE(_bind$20, 0, 0)), 500).markdown;
                p.raw_body = p.raw_body.length > 0 ? `${p.raw_body}\n\n${table_md}` : table_md;
                attached = true;
                break;
              }
              _tmp$7 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (attached) {
            break _L;
          }
        }
        const source_key = _M0FP37xmatrix13protocol__mbt6notion30parse__notion__export__entriesN19unique__source__keyS4103(used_source_keys, suffix_res.notionId, entry.path);
        _M0MPB3Map3setGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(page_by_folder_path, lower_owned, new _M0TP37xmatrix13protocol__mbt6notion11FolderOwner(source_key, "database"));
        const aliases_copy = new _M0TPB5ArrayGsE([], 0);
        const _bind$15 = entry.aliases;
        const _bind$16 = _bind$15.len;
        const _bind$17 = _bind$15.buf;
        let _tmp$7 = 0;
        while (true) {
          const _$2 = _tmp$7;
          if (_$2 < _bind$16) {
            const al = _bind$17[_$2];
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(aliases_copy, al);
            _tmp$7 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(raw_pages, new _M0TP37xmatrix13protocol__mbt6notion13RawExportPage(source_key, suffix_res.notionId, dir_path, folder_owned, entry.path, _M0FP37xmatrix13protocol__mbt6notion25safe__notion__page__title(suffix_res.title, "Database"), entry.text, "database", aliases_copy));
        break _L;
      }
      _tmp$6 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$15 = [];
  const folder_pages = _M0MPB3Map3MapGsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(new _M0TPB9ArrayViewGUsRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageEE(_bind$15, 0, 0), undefined);
  const _env = { _0: used_source_keys, _1: folder_pages, _2: page_by_folder_path };
  const all_pages = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE([], 0);
  const finalized = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE([], 0);
  const _bind$16 = raw_pages.len;
  const _bind$17 = raw_pages.buf;
  let _tmp$7 = 0;
  while (true) {
    const _ = _tmp$7;
    if (_ < _bind$16) {
      const page = _bind$17[_];
      const parent_owner = page.dir_path.length > 0 ? _M0MPB3Map3getGsRP37xmatrix13protocol__mbt6notion11FolderOwnerE(page_by_folder_path, _M0FP37xmatrix13protocol__mbt6notion18unicode__to__lower(page.dir_path)) : undefined;
      let parent_sk;
      if (parent_owner === undefined) {
        parent_sk = _M0FP37xmatrix13protocol__mbt6notion30parse__notion__export__entriesN14ensure__folderS4104(_env, page.dir_path);
      } else {
        const _Some = parent_owner;
        const _owner = _Some;
        parent_sk = _owner.source_key;
      }
      let final_kind;
      if (parent_owner === undefined) {
        final_kind = page.source_kind;
      } else {
        const _Some = parent_owner;
        const _owner = _Some;
        final_kind = page.source_kind === "page" && _owner.kind === "database" ? "database_row" : page.source_kind;
      }
      const _tmp$8 = page.source_key;
      const _tmp$9 = page.notion_id;
      const _tmp$10 = page.export_path;
      const _tmp$11 = page.title;
      const _tmp$12 = page.raw_body;
      const _bind$18 = page.alias_paths;
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(finalized, new _M0TP37xmatrix13protocol__mbt6notion19MbtParsedExportPage(_tmp$8, _tmp$9, parent_sk, _tmp$10, _tmp$11, _tmp$12, final_kind, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(new _M0TPB9ArrayViewGsE(_bind$18.buf, 0, _bind$18.len))));
      _tmp$7 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(folder_pages);
  while (true) {
    const _bind$18 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
    if (_bind$18 === undefined) {
      break;
    } else {
      const _Some = _bind$18;
      const _x = _Some;
      const _fp = _x._1;
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(all_pages, _fp);
      continue;
    }
  }
  const _bind$18 = finalized.len;
  const _bind$19 = finalized.buf;
  let _tmp$8 = 0;
  while (true) {
    const _ = _tmp$8;
    if (_ < _bind$18) {
      const fp = _bind$19[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(all_pages, fp);
      _tmp$8 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGRP37xmatrix13protocol__mbt6notion13TextFileEntryE(asset_paths, (a, b) => _M0MPC16string6String16lexical__compare(a, b));
  return new _M0TP37xmatrix13protocol__mbt6notion21MbtParsedNotionExport(workspace_name, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt6notion19MbtParsedExportPageE(all_pages.buf, 0, all_pages.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(new _M0TPB9ArrayViewGsE(asset_paths.buf, 0, asset_paths.len)));
}
function _M0FP37xmatrix13protocol__mbt6notion17parse__json__safe(raw) {
  let res;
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
      res = new _M0DTPB6ResultGRPC14json4JsonRPC15error5ErrorE2Ok(_tmp);
      break _L;
    }
    res = new _M0DTPB6ResultGRPC14json4JsonRPC15error5ErrorE3Err(new _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure("invalid json"));
  }
  if (res.$tag === 1) {
    const _Ok = res;
    return _Ok._0;
  } else {
    return _M0DTPC14json4Json4Null__;
  }
}
function _M0FP37xmatrix13protocol__mbt6notion7as__obj(v) {
  if (v.$tag === 6) {
    const _Object = v;
    return _Object._0;
  } else {
    const _bind = [];
    return _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  }
}
function _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(v) {
  _L: {
    if (v === undefined) {
      break _L;
    } else {
      const _Some = v;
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
function _M0FP37xmatrix13protocol__mbt6notion9json__str(v) {
  if (v === undefined) {
    return "";
  } else {
    const _Some = v;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      return _String._0;
    } else {
      return "";
    }
  }
}
function _M0FP37xmatrix13protocol__mbt6notion16json__bool__true(v) {
  if (v === undefined) {
    return false;
  } else {
    const _Some = v;
    const _x = _Some;
    if (_x.$tag === 1) {
      return true;
    } else {
      return false;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt6notion14json__num__str(v) {
  if (v === undefined) {
    return "";
  } else {
    const _Some = v;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      const _n = _Number._0;
      return String(_n);
    } else {
      return "";
    }
  }
}
function _M0FP37xmatrix13protocol__mbt6notion29rich__text__plain__from__json(items_opt) {
  if (items_opt === undefined) {
    return "";
  } else {
    const _Some = items_opt;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _items = _Array._0;
      const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _bind = _items.len;
      const _bind$2 = _items.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const raw = _bind$2[_];
          const r = _M0FP37xmatrix13protocol__mbt6notion7as__obj(raw);
          const plain = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(r, "plain_text"));
          if (plain.length > 0) {
            sb.val = `${sb.val}${plain}`;
          } else {
            const _p = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(r, "text")), "content"));
            sb.val = `${sb.val}${_p}`;
          }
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
}
function _M0FP37xmatrix13protocol__mbt6notion27notion__object__title__json(obj_json) {
  const obj = _M0FP37xmatrix13protocol__mbt6notion7as__obj(_M0FP37xmatrix13protocol__mbt6notion17parse__json__safe(obj_json));
  if (_M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(obj, "object")) === "database") {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, "title");
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 5) {
        return _M0FP37xmatrix13protocol__mbt6notion25safe__notion__page__title(_M0FP37xmatrix13protocol__mbt6notion29rich__text__plain__from__json(_M0MPB3Map3getGsRPC14json4JsonE(obj, "title")), "Untitled Database");
      }
    }
  }
  const properties = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(obj, "properties"));
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(properties);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _raw_prop = _x._1;
      const prop = _M0FP37xmatrix13protocol__mbt6notion7as__obj(_raw_prop);
      if (_M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(prop, "type")) === "title") {
        _L: {
          const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(prop, "title");
          if (_bind$2 === undefined) {
            break _L;
          } else {
            const _Some$2 = _bind$2;
            const _x$2 = _Some$2;
            if (_x$2.$tag === 5) {
              return _M0FP37xmatrix13protocol__mbt6notion25safe__notion__page__title(_M0FP37xmatrix13protocol__mbt6notion29rich__text__plain__from__json(_M0MPB3Map3getGsRPC14json4JsonE(prop, "title")), "Untitled");
            } else {
              break _L;
            }
          }
        }
      }
      continue;
    }
  }
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(obj, "title");
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 5) {
      return _M0FP37xmatrix13protocol__mbt6notion25safe__notion__page__title(_M0FP37xmatrix13protocol__mbt6notion29rich__text__plain__from__json(_M0MPB3Map3getGsRPC14json4JsonE(obj, "title")), "Untitled");
    }
  }
  return "Untitled";
}
function _M0FP37xmatrix13protocol__mbt6notion31notion__rich__text__plain__json(items_json) {
  return _M0FP37xmatrix13protocol__mbt6notion29rich__text__plain__from__json(_M0FP37xmatrix13protocol__mbt6notion17parse__json__safe(items_json));
}
function _M0FP37xmatrix13protocol__mbt6notion36rich__text__to__markdown__from__json(items_opt, page_id_map) {
  if (items_opt === undefined) {
    return "";
  } else {
    const _Some = items_opt;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _items = _Array._0;
      const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _bind = _items.len;
      const _bind$2 = _items.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind) {
          const raw = _bind$2[_];
          _L: {
            const item = _M0FP37xmatrix13protocol__mbt6notion7as__obj(raw);
            const item_type = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(item, "type"));
            const annotations = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(item, "annotations"));
            if (item_type === "mention") {
              const mention = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(item, "mention"));
              const m_type = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(mention, "type"));
              if (m_type === "page" || m_type === "database") {
                const raw_id = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(mention, m_type)), "id"));
                const _bind$3 = _M0FP37xmatrix13protocol__mbt6notion21normalize__notion__id(raw_id);
                if (_bind$3 === undefined) {
                } else {
                  const _Some$2 = _bind$3;
                  const _target_id = _Some$2;
                  const _bind$4 = _M0MPB3Map3getGssE(page_id_map, _target_id);
                  if (_bind$4 === undefined) {
                  } else {
                    const _Some$3 = _bind$4;
                    const _xmatrix_id = _Some$3;
                    const _p = `page:${_xmatrix_id}`;
                    sb.val = `${sb.val}${_p}`;
                    break _L;
                  }
                }
              }
              if (m_type === "date") {
                const d = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(mention, "date"));
                const start = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(d, "start"));
                const end = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(d, "end"));
                if (end.length > 0) {
                  const _p = `${start} → ${end}`;
                  sb.val = `${sb.val}${_p}`;
                } else {
                  if (start.length > 0) {
                    sb.val = `${sb.val}${start}`;
                  } else {
                    const _p = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(item, "plain_text"));
                    sb.val = `${sb.val}${_p}`;
                  }
                }
                break _L;
              }
              const plain = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(item, "plain_text"));
              const href = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(item, "href"));
              if (href.length > 0) {
                const lbl = plain.length > 0 ? plain : href;
                const _p = `[${lbl}](${href})`;
                sb.val = `${sb.val}${_p}`;
              } else {
                sb.val = `${sb.val}${plain}`;
              }
              break _L;
            }
            if (item_type === "equation") {
              const eq_expr = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(item, "equation")), "expression"));
              const expr = eq_expr.length > 0 ? eq_expr : _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(item, "plain_text"));
              if (expr.length > 0) {
                const _p = `\`${expr}\``;
                sb.val = `${sb.val}${_p}`;
              }
              break _L;
            }
            const plain_t = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(item, "plain_text"));
            const text = plain_t.length > 0 ? plain_t : _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(item, "text")), "content"));
            if (text.length === 0) {
              break _L;
            }
            const trimmed_start = _M0FP37xmatrix13protocol__mbt6notion19trim__js__ws__start(text);
            const leading_len = text.length - trimmed_start.length | 0;
            const leading = text.substring(0, leading_len);
            const core = _M0FP37xmatrix13protocol__mbt6notion17trim__js__ws__end(trimmed_start);
            if (core.length === 0) {
              sb.val = `${sb.val}${text}`;
              break _L;
            }
            const trailing = trimmed_start.substring(core.length, trimmed_start.length);
            let out = core;
            if (_M0FP37xmatrix13protocol__mbt6notion16json__bool__true(_M0MPB3Map3getGsRPC14json4JsonE(annotations, "code"))) {
              out = _M0MPC16string6String8contains(out, _M0FP37xmatrix13protocol__mbt6notion36rich__text__to__markdown__from__jsonN6recordS4355) ? `\`\` ${out} \`\`` : `\`${out}\``;
            } else {
              if (_M0FP37xmatrix13protocol__mbt6notion16json__bool__true(_M0MPB3Map3getGsRPC14json4JsonE(annotations, "bold"))) {
                out = `**${out}**`;
              }
              if (_M0FP37xmatrix13protocol__mbt6notion16json__bool__true(_M0MPB3Map3getGsRPC14json4JsonE(annotations, "italic"))) {
                out = `*${out}*`;
              }
              if (_M0FP37xmatrix13protocol__mbt6notion16json__bool__true(_M0MPB3Map3getGsRPC14json4JsonE(annotations, "strikethrough"))) {
                out = `~~${out}~~`;
              }
            }
            const item_href = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(item, "href"));
            const href = item_href.length > 0 ? item_href : _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(item, "text")), "link")), "url"));
            if (href.length > 0) {
              const _bind$3 = _M0FP37xmatrix13protocol__mbt6notion30extract__notion__id__from__url(href);
              if (_bind$3 === undefined) {
                out = `[${out}](${href})`;
              } else {
                const _Some$2 = _bind$3;
                const _notion_id = _Some$2;
                const _bind$4 = _M0MPB3Map3getGssE(page_id_map, _notion_id);
                if (_bind$4 === undefined) {
                  out = `[${out}](${href})`;
                } else {
                  const _Some$3 = _bind$4;
                  const _xmatrix_id = _Some$3;
                  out = `${out} (page:${_xmatrix_id})`;
                }
              }
            }
            sb.val = `${sb.val}${leading}`;
            const _p = out;
            sb.val = `${sb.val}${_p}`;
            sb.val = `${sb.val}${trailing}`;
            break _L;
          }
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
}
function _M0FP37xmatrix13protocol__mbt6notion38notion__rich__text__to__markdown__json(items_json, notion_id_entries) {
  const page_id_map = _M0FP37xmatrix13protocol__mbt6notion18kv__array__to__map(notion_id_entries);
  return _M0FP37xmatrix13protocol__mbt6notion36rich__text__to__markdown__from__json(_M0FP37xmatrix13protocol__mbt6notion17parse__json__safe(items_json), page_id_map);
}
function _M0FP37xmatrix13protocol__mbt6notion35format__property__value__from__json(raw_prop, page_id_map) {
  const prop = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(raw_prop);
  const prop_type = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(prop, "type"));
  switch (prop_type) {
    case "title": {
      return _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_M0FP37xmatrix13protocol__mbt6notion29rich__text__plain__from__json(_M0MPB3Map3getGsRPC14json4JsonE(prop, "title")));
    }
    case "rich_text": {
      return _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_M0FP37xmatrix13protocol__mbt6notion36rich__text__to__markdown__from__json(_M0MPB3Map3getGsRPC14json4JsonE(prop, "rich_text"), page_id_map));
    }
    case "number": {
      return _M0FP37xmatrix13protocol__mbt6notion14json__num__str(_M0MPB3Map3getGsRPC14json4JsonE(prop, "number"));
    }
    case "select": {
      return _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(prop, "select")), "name"));
    }
    case "status": {
      return _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(prop, "status")), "name"));
    }
    case "multi_select": {
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(prop, "multi_select");
      if (_bind === undefined) {
        return "";
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          const _arr = _Array._0;
          const parts = new _M0TPB5ArrayGsE([], 0);
          const _bind$2 = _arr.len;
          const _bind$3 = _arr.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind$2) {
              const opt = _bind$3[_];
              const name = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion7as__obj(opt), "name"));
              if (name.length > 0) {
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(parts, name);
              }
              _tmp = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          return _M0FP37xmatrix13protocol__mbt6notion13join__strings(parts, ", ");
        } else {
          return "";
        }
      }
    }
    case "date": {
      const d = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(prop, "date"));
      const start = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(d, "start"));
      const end = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(d, "end"));
      return end.length > 0 ? `${start} → ${end}` : start;
    }
    case "checkbox": {
      return _M0FP37xmatrix13protocol__mbt6notion16json__bool__true(_M0MPB3Map3getGsRPC14json4JsonE(prop, "checkbox")) ? "Yes" : "No";
    }
    case "url": {
      const u = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(prop, "url"));
      return u.length > 0 ? `[${u}](${u})` : "";
    }
    case "email": {
      return _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(prop, "email"));
    }
    case "phone_number": {
      return _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(prop, "phone_number"));
    }
    case "people": {
      const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(prop, "people");
      if (_bind$2 === undefined) {
        return "";
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          const _arr = _Array._0;
          const parts = new _M0TPB5ArrayGsE([], 0);
          const _bind$3 = _arr.len;
          const _bind$4 = _arr.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind$3) {
              const u$2 = _bind$4[_];
              const uo = _M0FP37xmatrix13protocol__mbt6notion7as__obj(u$2);
              const name = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(uo, "name"));
              const val = name.length > 0 ? name : _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(uo, "id"));
              if (val.length > 0) {
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(parts, val);
              }
              _tmp = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          return _M0FP37xmatrix13protocol__mbt6notion13join__strings(parts, ", ");
        } else {
          return "";
        }
      }
    }
    case "relation": {
      const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(prop, "relation");
      if (_bind$3 === undefined) {
        return "";
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          const _arr = _Array._0;
          const parts = new _M0TPB5ArrayGsE([], 0);
          const _bind$4 = _arr.len;
          const _bind$5 = _arr.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind$4) {
              const rel = _bind$5[_];
              const raw_id = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion7as__obj(rel), "id"));
              const _bind$6 = _M0FP37xmatrix13protocol__mbt6notion21normalize__notion__id(raw_id);
              if (_bind$6 === undefined) {
              } else {
                const _Some$2 = _bind$6;
                const _id = _Some$2;
                const _bind$7 = _M0MPB3Map3getGssE(page_id_map, _id);
                if (_bind$7 === undefined) {
                  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(parts, _id);
                } else {
                  const _Some$3 = _bind$7;
                  const _mapped = _Some$3;
                  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(parts, `page:${_mapped}`);
                }
              }
              _tmp = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          return _M0FP37xmatrix13protocol__mbt6notion13join__strings(parts, ", ");
        } else {
          return "";
        }
      }
    }
    case "files": {
      const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(prop, "files");
      if (_bind$4 === undefined) {
        return "";
      } else {
        const _Some = _bind$4;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          const _arr = _Array._0;
          const parts = new _M0TPB5ArrayGsE([], 0);
          const _bind$5 = _arr.len;
          const _bind$6 = _arr.buf;
          let _tmp = 0;
          while (true) {
            const _ = _tmp;
            if (_ < _bind$5) {
              const f = _bind$6[_];
              const file = _M0FP37xmatrix13protocol__mbt6notion7as__obj(f);
              const raw_name = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(file, "name"));
              const name = raw_name.length > 0 ? raw_name : "file";
              const ext_url = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(file, "external")), "url"));
              const url = ext_url.length > 0 ? ext_url : _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(file, "file")), "url"));
              const rendered = url.length > 0 ? `[${name}](${url})` : name;
              if (rendered.length > 0) {
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(parts, rendered);
              }
              _tmp = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          return _M0FP37xmatrix13protocol__mbt6notion13join__strings(parts, ", ");
        } else {
          return "";
        }
      }
    }
    case "created_time": {
      return _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(prop, "created_time"));
    }
    case "last_edited_time": {
      return _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(prop, "last_edited_time"));
    }
    case "created_by": {
      return _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(prop, "created_by")), "name"));
    }
    case "last_edited_by": {
      return _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(prop, "last_edited_by")), "name"));
    }
    case "unique_id": {
      const uid = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(prop, "unique_id"));
      const prefix = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(uid, "prefix"));
      const num = _M0FP37xmatrix13protocol__mbt6notion14json__num__str(_M0MPB3Map3getGsRPC14json4JsonE(uid, "number"));
      return prefix.length > 0 && num.length > 0 ? `${prefix}-${num}` : num;
    }
    case "formula": {
      const f = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(prop, "formula"));
      const ft = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(f, "type"));
      switch (ft) {
        case "string": {
          return _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(f, "string"));
        }
        case "number": {
          return _M0FP37xmatrix13protocol__mbt6notion14json__num__str(_M0MPB3Map3getGsRPC14json4JsonE(f, "number"));
        }
        case "boolean": {
          return _M0FP37xmatrix13protocol__mbt6notion16json__bool__true(_M0MPB3Map3getGsRPC14json4JsonE(f, "boolean")) ? "Yes" : "No";
        }
        case "date": {
          return _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(f, "date")), "start"));
        }
        default: {
          return "";
        }
      }
    }
    case "rollup": {
      const r = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(prop, "rollup"));
      const rt = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(r, "type"));
      switch (rt) {
        case "number": {
          return _M0FP37xmatrix13protocol__mbt6notion14json__num__str(_M0MPB3Map3getGsRPC14json4JsonE(r, "number"));
        }
        case "date": {
          return _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(r, "date")), "start"));
        }
        case "array": {
          const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(r, "array");
          if (_bind$5 === undefined) {
            return "";
          } else {
            const _Some = _bind$5;
            const _x = _Some;
            if (_x.$tag === 5) {
              const _Array = _x;
              const _arr = _Array._0;
              const parts = new _M0TPB5ArrayGsE([], 0);
              const _bind$6 = _arr.len;
              const _bind$7 = _arr.buf;
              let _tmp = 0;
              while (true) {
                const _ = _tmp;
                if (_ < _bind$6) {
                  const item = _bind$7[_];
                  const fmt = _M0FP37xmatrix13protocol__mbt6notion35format__property__value__from__json(item, page_id_map);
                  if (fmt.length > 0) {
                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(parts, fmt);
                  }
                  _tmp = _ + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              return _M0FP37xmatrix13protocol__mbt6notion13join__strings(parts, ", ");
            } else {
              return "";
            }
          }
        }
        default: {
          return "";
        }
      }
    }
    default: {
      return "";
    }
  }
}
function _M0FP37xmatrix13protocol__mbt6notion37format__notion__property__value__json(prop_json, notion_id_entries) {
  const page_id_map = _M0FP37xmatrix13protocol__mbt6notion18kv__array__to__map(notion_id_entries);
  return _M0FP37xmatrix13protocol__mbt6notion35format__property__value__from__json(_M0FP37xmatrix13protocol__mbt6notion17parse__json__safe(prop_json), page_id_map);
}
function _M0FP37xmatrix13protocol__mbt6notion44notion__page__properties__to__markdown__json(page_json, notion_id_entries) {
  const page_id_map = _M0FP37xmatrix13protocol__mbt6notion18kv__array__to__map(notion_id_entries);
  const page = _M0FP37xmatrix13protocol__mbt6notion7as__obj(_M0FP37xmatrix13protocol__mbt6notion17parse__json__safe(page_json));
  const properties = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(page, "properties"));
  const lines = new _M0TPB5ArrayGsE([], 0);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(properties);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _name = _x._0;
      const _raw_prop = _x._1;
      const prop = _M0FP37xmatrix13protocol__mbt6notion7as__obj(_raw_prop);
      if (_M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(prop, "type")) === "title") {
        continue;
      }
      const formatted = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_M0FP37xmatrix13protocol__mbt6notion35format__property__value__from__json(_raw_prop, page_id_map));
      if (formatted.length === 0) {
        continue;
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `- **${_name}**: ${formatted}`);
      continue;
    }
  }
  return _M0FP37xmatrix13protocol__mbt6notion13join__strings(lines, "\n");
}
function _M0FP37xmatrix13protocol__mbt6notion36notion__database__to__markdown__json(database_json, rows_json, notion_id_entries) {
  const page_id_map = _M0FP37xmatrix13protocol__mbt6notion18kv__array__to__map(notion_id_entries);
  const database = _M0FP37xmatrix13protocol__mbt6notion7as__obj(_M0FP37xmatrix13protocol__mbt6notion17parse__json__safe(database_json));
  const _bind = _M0FP37xmatrix13protocol__mbt6notion17parse__json__safe(rows_json);
  let rows;
  if (_bind.$tag === 5) {
    const _Array = _bind;
    rows = _Array._0;
  } else {
    rows = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  const desc = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_M0FP37xmatrix13protocol__mbt6notion36rich__text__to__markdown__from__json(_M0MPB3Map3getGsRPC14json4JsonE(database, "description"), page_id_map));
  const schema_props = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(database, "properties"));
  const prop_names = new _M0TPB5ArrayGsE([], 0);
  let found_title = undefined;
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(schema_props);
  while (true) {
    const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$2 === undefined) {
      break;
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      const _name = _x._0;
      const _raw_schema = _x._1;
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(prop_names, _name);
      const _bind$3 = found_title;
      if (_bind$3 === undefined) {
        if (_M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion7as__obj(_raw_schema), "type")) === "title") {
          found_title = _name;
        }
      }
      continue;
    }
  }
  const _bind$2 = found_title;
  let title_prop_name;
  if (_bind$2 === undefined) {
    if (prop_names.len > 0) {
      if (0 >= prop_names.len) {
        $panic();
      }
      title_prop_name = prop_names.buf[0];
    } else {
      title_prop_name = "Name";
    }
  } else {
    const _Some = _bind$2;
    title_prop_name = _Some;
  }
  const ordered_columns = new _M0TPB5ArrayGsE([title_prop_name], 1);
  const _bind$3 = prop_names.len;
  const _bind$4 = prop_names.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const name = _bind$4[_];
      if (!(name === title_prop_name)) {
        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(ordered_columns, name);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const parts = new _M0TPB5ArrayGsE([], 0);
  if (desc.length > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(parts, desc);
  }
  if (rows.len === 0) {
    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(parts, "_(No rows in this database)_");
    return _M0FP37xmatrix13protocol__mbt6notion13join__strings(parts, "\n\n");
  }
  const escaped_cols = new _M0TPB5ArrayGsE([], 0);
  const dividers = new _M0TPB5ArrayGsE([], 0);
  const _bind$5 = ordered_columns.len;
  const _bind$6 = ordered_columns.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$5) {
      const col = _bind$6[_];
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(escaped_cols, _M0FP37xmatrix13protocol__mbt6notion19escape__table__cell(col));
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(dividers, "---");
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const lines = new _M0TPB5ArrayGsE([`| ${_M0FP37xmatrix13protocol__mbt6notion13join__strings(escaped_cols, " | ")} |`, `| ${_M0FP37xmatrix13protocol__mbt6notion13join__strings(dividers, " | ")} |`], 2);
  const _bind$7 = rows.len;
  const _bind$8 = rows.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$7) {
      const raw_row = _bind$8[_];
      const row = _M0FP37xmatrix13protocol__mbt6notion7as__obj(raw_row);
      const _bind$9 = _M0FP37xmatrix13protocol__mbt6notion21normalize__notion__id(_M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(row, "id")));
      let row_xmatrix_id;
      if (_bind$9 === undefined) {
        row_xmatrix_id = undefined;
      } else {
        const _Some = _bind$9;
        const _rnid = _Some;
        row_xmatrix_id = _M0MPB3Map3getGssE(page_id_map, _rnid);
      }
      const row_props = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(row, "properties"));
      const cells = new _M0TPB5ArrayGsE([], 0);
      let _tmp$4 = 0;
      while (true) {
        const idx = _tmp$4;
        if (idx < ordered_columns.len) {
          _L: {
            if (idx < 0 || idx >= ordered_columns.len) {
              $panic();
            }
            const col = ordered_columns.buf[idx];
            if (idx === 0) {
              if (row_xmatrix_id === undefined) {
              } else {
                const _Some = row_xmatrix_id;
                const _xid = _Some;
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(cells, `page:${_xid}`);
                break _L;
              }
            }
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(cells, _M0FP37xmatrix13protocol__mbt6notion19escape__table__cell(_M0FP37xmatrix13protocol__mbt6notion35format__property__value__from__json(_M0MPB3Map3getGsRPC14json4JsonE(row_props, col), page_id_map)));
            break _L;
          }
          _tmp$4 = idx + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `| ${_M0FP37xmatrix13protocol__mbt6notion13join__strings(cells, " | ")} |`);
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(parts, _M0FP37xmatrix13protocol__mbt6notion13join__strings(lines, "\n"));
  return _M0FP37xmatrix13protocol__mbt6notion13join__strings(parts, "\n\n");
}
function _M0FP37xmatrix13protocol__mbt6notion34extract__url__pathname__for__media(url) {
  const len = url.length;
  if (len === 0) {
    return undefined;
  }
  const c0 = 0 >>> 0 < url.length ? url.charCodeAt(0) : $oob();
  if (!(c0 >= 65 && c0 <= 90 || c0 >= 97 && c0 <= 122)) {
    return undefined;
  }
  let colon = -1;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < url.length ? url.charCodeAt(i) : $oob();
      if (c === 58) {
        colon = i;
        break;
      }
      const ok = c >= 65 && c <= 90 || (c >= 97 && c <= 122 || (c >= 48 && c <= 57 || (c === 43 || (c === 45 || c === 46))));
      if (!ok) {
        return undefined;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (colon < 0) {
    return undefined;
  }
  let pos = colon + 1 | 0;
  let _tmp$2;
  if ((pos + 1 | 0) < len) {
    let _tmp$3;
    const _p = pos;
    if ((_p >>> 0 < url.length ? url.charCodeAt(_p) : $oob()) === 47) {
      const _p$2 = pos + 1 | 0;
      _tmp$3 = (_p$2 >>> 0 < url.length ? url.charCodeAt(_p$2) : $oob()) === 47;
    } else {
      _tmp$3 = false;
    }
    _tmp$2 = _tmp$3;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    pos = pos + 2 | 0;
    const auth_start = pos;
    while (true) {
      if (pos < len) {
        const _p = pos;
        const c = _p >>> 0 < url.length ? url.charCodeAt(_p) : $oob();
        if (c === 47 || (c === 63 || c === 35)) {
          break;
        }
        if (c <= 32 || c === 127) {
          return undefined;
        }
        pos = pos + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (pos === auth_start) {
      return undefined;
    }
    let _tmp$3;
    if (pos >= len) {
      _tmp$3 = true;
    } else {
      let _tmp$4;
      const _p = pos;
      if ((_p >>> 0 < url.length ? url.charCodeAt(_p) : $oob()) === 63) {
        _tmp$4 = true;
      } else {
        const _p$2 = pos;
        _tmp$4 = (_p$2 >>> 0 < url.length ? url.charCodeAt(_p$2) : $oob()) === 35;
      }
      _tmp$3 = _tmp$4;
    }
    if (_tmp$3) {
      return _M0FP37xmatrix13protocol__mbt6notion34extract__url__pathname__for__mediaN6constrS4570;
    }
  }
  const path_start = pos;
  while (true) {
    if (pos < len) {
      const _p = pos;
      const c = _p >>> 0 < url.length ? url.charCodeAt(_p) : $oob();
      if (c === 63 || c === 35) {
        break;
      }
      pos = pos + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return url.substring(path_start, pos);
}
function _M0FP37xmatrix13protocol__mbt6notion21media__url__and__name(content, kind) {
  const ctype = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(content, "type"));
  let source_type;
  if (ctype === "file" || ctype === "external") {
    source_type = ctype;
  } else {
    return undefined;
  }
  const payload = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(content, source_type));
  const url = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(payload, "url")));
  if (url.length === 0) {
    return undefined;
  }
  const explicit_name = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(content, "name")));
  let filename = explicit_name;
  if (filename.length === 0) {
    const _bind = _M0FP37xmatrix13protocol__mbt6notion34extract__url__pathname__for__media(url);
    let _tmp;
    if (_bind === undefined) {
      _tmp = "";
    } else {
      const _Some = _bind;
      const _pathname = _Some;
      let last_non_empty = "";
      const _it = _M0MPC16string6String5split(_pathname, _M0FP37xmatrix13protocol__mbt6notion21media__url__and__nameN6recordS4586);
      while (true) {
        const _bind$2 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
        if (_bind$2 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$2;
          const _seg = _Some$2;
          if ((_seg.end - _seg.start | 0) > 0) {
            last_non_empty = _M0MPC16string10StringView9to__owned(_seg);
          }
          continue;
        }
      }
      _tmp = _M0MPC16option6Option10unwrap__orGsE(_M0FP37xmatrix13protocol__mbt6notion27decode__uri__component__opt(last_non_empty), "");
    }
    filename = _tmp;
  }
  const final_name = filename.length > 0 ? filename : kind;
  return new _M0TP37xmatrix13protocol__mbt6notion9MediaInfo(source_type, url, final_name);
}
function _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN16render__childrenS4605(_env, child_indent) {
  const block = _env._1;
  const _env$2 = _env._0;
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(block, "children");
  if (_bind === undefined) {
    return "";
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _kids = _Array._0;
      return _kids.len > 0 ? _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN12render__listS4607(_env$2, _kids, child_indent) : "";
    } else {
      return "";
    }
  }
}
function _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN14normalize__rowS4606(col_count, r) {
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const idx = _tmp;
    if (idx < col_count.val) {
      let _tmp$2;
      if (idx < r.len) {
        if (idx < 0 || idx >= r.len) {
          $panic();
        }
        _tmp$2 = r.buf[idx];
      } else {
        _tmp$2 = "";
      }
      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(out, _tmp$2);
      _tmp = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN12render__listS4607(_env, items, indent) {
  const media_refs = _env._4;
  const page_id_map = _env._3;
  const media_counter = _env._2;
  const discovered_children = _env._1;
  const parent_notion_id = _env._0;
  const lines = new _M0TPB5ArrayGsE([], 0);
  const pad = _M0MPC16string6String6repeat("  ", indent);
  let numbered_index = 0;
  const _bind = items.len;
  const _bind$2 = items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const raw_block = _bind$2[_];
      _L: {
        const block = _M0FP37xmatrix13protocol__mbt6notion7as__obj(raw_block);
        if (_M0FP37xmatrix13protocol__mbt6notion16json__bool__true(_M0MPB3Map3getGsRPC14json4JsonE(block, "archived")) || _M0FP37xmatrix13protocol__mbt6notion16json__bool__true(_M0MPB3Map3getGsRPC14json4JsonE(block, "in_trash"))) {
          break _L;
        }
        const block_type = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(block, "type"));
        const content = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(block, block_type));
        const text = _M0FP37xmatrix13protocol__mbt6notion36rich__text__to__markdown__from__json(_M0MPB3Map3getGsRPC14json4JsonE(content, "rich_text"), page_id_map);
        const _p = "numbered_list_item";
        if (!(block_type === _p)) {
          numbered_index = 0;
        }
        const _env$2 = { _0: _env, _1: block };
        let line_opt;
        _L$2: {
          _L$3: {
            _L$4: {
              _L$5: {
                _L$6: {
                  _L$7: {
                    _L$8: {
                      _L$9: {
                        _L$10: {
                          _L$11: {
                            _L$12: {
                              _L$13: {
                                _L$14: {
                                  _L$15: {
                                    switch (block_type) {
                                      case "paragraph": {
                                        line_opt = text.length > 0 ? `${pad}${text}` : undefined;
                                        break _L$3;
                                      }
                                      case "heading_1": {
                                        break _L$15;
                                      }
                                      case "heading_2": {
                                        break _L$15;
                                      }
                                      case "heading_3": {
                                        break _L$15;
                                      }
                                      case "bulleted_list_item": {
                                        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}- ${text}`);
                                        const sub = _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN16render__childrenS4605(_env$2, indent + 1 | 0);
                                        if (sub.length > 0) {
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, sub);
                                        }
                                        break;
                                      }
                                      case "numbered_list_item": {
                                        numbered_index = numbered_index + 1 | 0;
                                        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}${_M0MPC13int3Int18to__string_2einner(numbered_index, 10)}. ${text}`);
                                        const sub$2 = _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN16render__childrenS4605(_env$2, indent + 1 | 0);
                                        if (sub$2.length > 0) {
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, sub$2);
                                        }
                                        break;
                                      }
                                      case "to_do": {
                                        const checked = _M0FP37xmatrix13protocol__mbt6notion16json__bool__true(_M0MPB3Map3getGsRPC14json4JsonE(content, "checked")) ? "x" : " ";
                                        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}- [${checked}] ${text}`);
                                        const sub$3 = _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN16render__childrenS4605(_env$2, indent + 1 | 0);
                                        if (sub$3.length > 0) {
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, sub$3);
                                        }
                                        break;
                                      }
                                      case "toggle": {
                                        const t_text = text.length > 0 ? text : "Details";
                                        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}**${t_text}**`);
                                        const sub$4 = _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN16render__childrenS4605(_env$2, indent + 1 | 0);
                                        if (sub$4.length > 0) {
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, sub$4);
                                        }
                                        if (indent === 0) {
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, "");
                                        }
                                        break;
                                      }
                                      case "quote": {
                                        break _L$13;
                                      }
                                      case "callout": {
                                        break _L$13;
                                      }
                                      case "code": {
                                        const raw_lang = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(content, "language"));
                                        const lang = _M0MPC16string6String26equal__ignore__ascii__case(raw_lang, "plain text") ? "" : raw_lang;
                                        const code = _M0FP37xmatrix13protocol__mbt6notion29rich__text__plain__from__json(_M0MPB3Map3getGsRPC14json4JsonE(content, "rich_text"));
                                        const caption = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_M0FP37xmatrix13protocol__mbt6notion36rich__text__to__markdown__from__json(_M0MPB3Map3getGsRPC14json4JsonE(content, "caption"), page_id_map));
                                        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}\`\`\`${lang}`);
                                        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, code);
                                        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}\`\`\``);
                                        if (caption.length > 0) {
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}_${caption}_`);
                                        }
                                        if (indent === 0) {
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, "");
                                        }
                                        break;
                                      }
                                      case "equation": {
                                        const expr = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(content, "expression"));
                                        if (expr.length > 0) {
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}\`\`\`math`);
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, expr);
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}\`\`\``);
                                        }
                                        if (indent === 0) {
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, "");
                                        }
                                        break;
                                      }
                                      case "divider": {
                                        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}---`);
                                        if (indent === 0) {
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, "");
                                        }
                                        break;
                                      }
                                      case "table": {
                                        const table_rows = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
                                        const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(block, "children");
                                        if (_bind$3 === undefined) {
                                        } else {
                                          const _Some = _bind$3;
                                          const _x = _Some;
                                          if (_x.$tag === 5) {
                                            const _Array = _x;
                                            const _kids = _Array._0;
                                            const _bind$4 = _kids.len;
                                            const _bind$5 = _kids.buf;
                                            let _tmp$2 = 0;
                                            while (true) {
                                              const _$2 = _tmp$2;
                                              if (_$2 < _bind$4) {
                                                const child = _bind$5[_$2];
                                                const co = _M0FP37xmatrix13protocol__mbt6notion7as__obj(child);
                                                if (_M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(co, "type")) === "table_row") {
                                                  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(table_rows, co);
                                                }
                                                _tmp$2 = _$2 + 1 | 0;
                                                continue;
                                              } else {
                                                break;
                                              }
                                            }
                                          }
                                        }
                                        if (table_rows.len > 0) {
                                          const matrix = new _M0TPB5ArrayGRPB5ArrayGsEE([], 0);
                                          const col_count = new _M0TPB8MutLocalGiE(1);
                                          const _bind$4 = table_rows.len;
                                          const _bind$5 = table_rows.buf;
                                          let _tmp$2 = 0;
                                          while (true) {
                                            const _$2 = _tmp$2;
                                            if (_$2 < _bind$4) {
                                              const row = _bind$5[_$2];
                                              const row_cells = new _M0TPB5ArrayGsE([], 0);
                                              const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(_M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(row, "table_row")), "cells");
                                              if (_bind$6 === undefined) {
                                              } else {
                                                const _Some = _bind$6;
                                                const _x = _Some;
                                                if (_x.$tag === 5) {
                                                  const _Array = _x;
                                                  const _cells = _Array._0;
                                                  const _bind$7 = _cells.len;
                                                  const _bind$8 = _cells.buf;
                                                  let _tmp$3 = 0;
                                                  while (true) {
                                                    const _$3 = _tmp$3;
                                                    if (_$3 < _bind$7) {
                                                      const cell = _bind$8[_$3];
                                                      _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(row_cells, _M0FP37xmatrix13protocol__mbt6notion19escape__table__cell(_M0FP37xmatrix13protocol__mbt6notion36rich__text__to__markdown__from__json(cell, page_id_map)));
                                                      _tmp$3 = _$3 + 1 | 0;
                                                      continue;
                                                    } else {
                                                      break;
                                                    }
                                                  }
                                                }
                                              }
                                              if (row_cells.len > col_count.val) {
                                                col_count.val = row_cells.len;
                                              }
                                              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(matrix, row_cells);
                                              _tmp$2 = _$2 + 1 | 0;
                                              continue;
                                            } else {
                                              break;
                                            }
                                          }
                                          if (0 >= matrix.len) {
                                            $panic();
                                          }
                                          const header = _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN14normalize__rowS4606(col_count, matrix.buf[0]);
                                          const dividers = new _M0TPB5ArrayGsE([], 0);
                                          let _tmp$3 = 0;
                                          while (true) {
                                            const _i = _tmp$3;
                                            if (_i < col_count.val) {
                                              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(dividers, "---");
                                              _tmp$3 = _i + 1 | 0;
                                              continue;
                                            } else {
                                              break;
                                            }
                                          }
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}| ${_M0FP37xmatrix13protocol__mbt6notion13join__strings(header, " | ")} |`);
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}| ${_M0FP37xmatrix13protocol__mbt6notion13join__strings(dividers, " | ")} |`);
                                          let _tmp$4 = 1;
                                          while (true) {
                                            const r_idx = _tmp$4;
                                            if (r_idx < matrix.len) {
                                              if (r_idx < 0 || r_idx >= matrix.len) {
                                                $panic();
                                              }
                                              const norm = _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN14normalize__rowS4606(col_count, matrix.buf[r_idx]);
                                              _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}| ${_M0FP37xmatrix13protocol__mbt6notion13join__strings(norm, " | ")} |`);
                                              _tmp$4 = r_idx + 1 | 0;
                                              continue;
                                            } else {
                                              break;
                                            }
                                          }
                                          if (indent === 0) {
                                            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, "");
                                          }
                                        }
                                        break;
                                      }
                                      case "column_list": {
                                        break _L$11;
                                      }
                                      case "column": {
                                        break _L$11;
                                      }
                                      case "synced_block": {
                                        break _L$11;
                                      }
                                      case "child_page": {
                                        break _L$9;
                                      }
                                      case "child_database": {
                                        break _L$9;
                                      }
                                      case "link_to_page": {
                                        const pid = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(content, "page_id"));
                                        const raw_tid = pid.length > 0 ? pid : _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(content, "database_id"));
                                        const _bind$4 = _M0FP37xmatrix13protocol__mbt6notion21normalize__notion__id(raw_tid);
                                        if (_bind$4 === undefined) {
                                        } else {
                                          const _Some = _bind$4;
                                          const _tid = _Some;
                                          const _bind$5 = _M0MPB3Map3getGssE(page_id_map, _tid);
                                          if (_bind$5 === undefined) {
                                          } else {
                                            const _Some$2 = _bind$5;
                                            const _mapped = _Some$2;
                                            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}page:${_mapped}`);
                                          }
                                        }
                                        if (indent === 0) {
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, "");
                                        }
                                        break;
                                      }
                                      case "bookmark": {
                                        break _L$7;
                                      }
                                      case "embed": {
                                        break _L$7;
                                      }
                                      case "link_preview": {
                                        break _L$7;
                                      }
                                      case "image": {
                                        break _L$5;
                                      }
                                      case "video": {
                                        break _L$5;
                                      }
                                      case "file": {
                                        break _L$5;
                                      }
                                      case "pdf": {
                                        break _L$5;
                                      }
                                      case "audio": {
                                        break _L$5;
                                      }
                                      case "table_of_contents": {
                                        break;
                                      }
                                      case "breadcrumb": {
                                        break;
                                      }
                                      default: {
                                        if (text.length > 0) {
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}${text}`);
                                        }
                                        const sub$5 = _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN16render__childrenS4605(_env$2, indent);
                                        if (sub$5.length > 0) {
                                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, sub$5);
                                        }
                                      }
                                    }
                                    break _L$14;
                                  }
                                  const hashes = block_type === "heading_1" ? "##" : block_type === "heading_2" ? "###" : "####";
                                  const h_text = text.length > 0 ? text : "Untitled";
                                  line_opt = `${pad}${hashes} ${h_text}`;
                                  break _L$3;
                                }
                                break _L$12;
                              }
                              let icon;
                              if (block_type === "callout") {
                                icon = _M0FP37xmatrix13protocol__mbt6notion12as__obj__opt(_M0MPB3Map3getGsRPC14json4JsonE(content, "icon"));
                              } else {
                                const _bind$3 = [];
                                icon = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
                              }
                              const emoji = _M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(icon, "type")) === "emoji" ? `${_M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(icon, "emoji"))} ` : "";
                              const quote_text = `${emoji}${text}`;
                              const _bind$3 = _M0FP37xmatrix13protocol__mbt6notion16split__lines__lf(quote_text);
                              const _bind$4 = _bind$3.len;
                              const _bind$5 = _bind$3.buf;
                              let _tmp$2 = 0;
                              while (true) {
                                const _$2 = _tmp$2;
                                if (_$2 < _bind$4) {
                                  const ql = _bind$5[_$2];
                                  _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}> ${ql}`);
                                  _tmp$2 = _$2 + 1 | 0;
                                  continue;
                                } else {
                                  break;
                                }
                              }
                              const sub = _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN16render__childrenS4605(_env$2, indent);
                              if (sub.length > 0) {
                                const _bind$6 = _M0FP37xmatrix13protocol__mbt6notion16split__lines__lf(sub);
                                const _bind$7 = _bind$6.len;
                                const _bind$8 = _bind$6.buf;
                                let _tmp$3 = 0;
                                while (true) {
                                  const _$2 = _tmp$3;
                                  if (_$2 < _bind$7) {
                                    const sl = _bind$8[_$2];
                                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}> ${sl}`);
                                    _tmp$3 = _$2 + 1 | 0;
                                    continue;
                                  } else {
                                    break;
                                  }
                                }
                              }
                              if (indent === 0) {
                                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, "");
                              }
                            }
                            break _L$10;
                          }
                          const sub = _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN16render__childrenS4605(_env$2, indent);
                          if (sub.length > 0) {
                            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, sub);
                          }
                          if (indent === 0) {
                            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, "");
                          }
                        }
                        break _L$8;
                      }
                      const child_id = _M0FP37xmatrix13protocol__mbt6notion21normalize__notion__id(_M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(block, "id")));
                      const fallback = block_type === "child_database" ? "Database" : "Untitled";
                      const child_title = _M0FP37xmatrix13protocol__mbt6notion25safe__notion__page__title(_M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(content, "title")), fallback);
                      if (child_id === undefined) {
                        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}- ${child_title}`);
                      } else {
                        const _Some = child_id;
                        const _cid = _Some;
                        _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(discovered_children, new _M0TP37xmatrix13protocol__mbt6notion18MbtDiscoveredChild(_cid, block_type === "child_database" ? "database" : "page", child_title, parent_notion_id));
                        const _bind$3 = _M0MPB3Map3getGssE(page_id_map, _cid);
                        if (_bind$3 === undefined) {
                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}- ${child_title}`);
                        } else {
                          const _Some$2 = _bind$3;
                          const _mapped = _Some$2;
                          _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}- page:${_mapped}`);
                        }
                      }
                    }
                    break _L$6;
                  }
                  const url = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_M0FP37xmatrix13protocol__mbt6notion9json__str(_M0MPB3Map3getGsRPC14json4JsonE(content, "url")));
                  const caption = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_M0FP37xmatrix13protocol__mbt6notion36rich__text__to__markdown__from__json(_M0MPB3Map3getGsRPC14json4JsonE(content, "caption"), page_id_map));
                  if (url.length > 0) {
                    const lbl = caption.length > 0 ? caption : url;
                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}[${lbl}](${url})`);
                  }
                  if (indent === 0) {
                    _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, "");
                  }
                }
                break _L$4;
              }
              const info = _M0FP37xmatrix13protocol__mbt6notion21media__url__and__name(content, block_type);
              const caption = _M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_M0FP37xmatrix13protocol__mbt6notion36rich__text__to__markdown__from__json(_M0MPB3Map3getGsRPC14json4JsonE(content, "caption"), page_id_map));
              if (info === undefined) {
              } else {
                const _Some = info;
                const _inf = _Some;
                media_counter.val = media_counter.val + 1 | 0;
                const placeholder = `__XMATRIX_NOTION_MEDIA_${_M0MPC13int3Int18to__string_2einner(media_counter.val, 10)}__`;
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(media_refs, new _M0TP37xmatrix13protocol__mbt6notion14MbtApiMediaRef(placeholder, block_type, _inf.source_type, _inf.url, caption, _inf.filename));
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, `${pad}${placeholder}`);
              }
              if (indent === 0) {
                _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, "");
              }
            }
            break _L$2;
          }
          if (line_opt === undefined) {
          } else {
            const _Some = line_opt;
            const _line = _Some;
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, _line);
          }
          const sub = _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN16render__childrenS4605(_env$2, indent);
          if (sub.length > 0) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, sub);
          }
          if (indent === 0) {
            _M0MPC15array5Array4pushGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(lines, "");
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
  return _M0FP37xmatrix13protocol__mbt6notion17trim__js__ws__end(_M0FP37xmatrix13protocol__mbt6notion22collapse__blank__lines(_M0FP37xmatrix13protocol__mbt6notion13join__strings(lines, "\n")));
}
function _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__json(blocks_json, parent_notion_id, notion_id_entries) {
  const page_id_map = _M0FP37xmatrix13protocol__mbt6notion18kv__array__to__map(notion_id_entries);
  const _bind = _M0FP37xmatrix13protocol__mbt6notion17parse__json__safe(blocks_json);
  let top_blocks;
  if (_bind.$tag === 5) {
    const _Array = _bind;
    top_blocks = _Array._0;
  } else {
    top_blocks = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  }
  const discovered_children = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion18MbtDiscoveredChildE([], 0);
  const media_refs = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE([], 0);
  const media_counter = new _M0TPB8MutLocalGiE(0);
  const _env = { _0: parent_notion_id, _1: discovered_children, _2: media_counter, _3: page_id_map, _4: media_refs };
  return new _M0TP37xmatrix13protocol__mbt6notion21MbtBlocksRenderResult(_M0FP37xmatrix13protocol__mbt6notion12trim__js__ws(_M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__jsonN12render__listS4607(_env, top_blocks, 0)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt6notion18MbtDiscoveredChildE(discovered_children.buf, 0, discovered_children.len)), _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt6notion14MbtApiMediaRefE(media_refs.buf, 0, media_refs.len)));
}
export { _M0FP37xmatrix13protocol__mbt6notion21normalize__notion__id as normalizeNotionId, _M0FP37xmatrix13protocol__mbt6notion30extract__notion__id__from__url as extractNotionIdFromUrl, _M0FP37xmatrix13protocol__mbt6notion28notion__migrated__page__seed as notionMigratedPageSeed, _M0FP37xmatrix13protocol__mbt6notion30notion__migration__space__seed as notionMigrationSpaceSeed, _M0FP37xmatrix13protocol__mbt6notion25strip__notion__id__suffix as stripNotionIdSuffix, _M0FP37xmatrix13protocol__mbt6notion25safe__notion__page__title as safeNotionPageTitle, _M0FP37xmatrix13protocol__mbt6notion35plan__notion__migration__tree__sync as planNotionMigrationTreeSync, _M0FP37xmatrix13protocol__mbt6notion16parse__csv__rows as parseCsvRows, _M0FP37xmatrix13protocol__mbt6notion24csv__to__markdown__table as csvToMarkdownTable, _M0FP37xmatrix13protocol__mbt6notion31clean__notion__export__markdown as cleanNotionExportMarkdown, _M0FP37xmatrix13protocol__mbt6notion30normalize__notion__posix__path as normalizeNotionPosixPath, _M0FP37xmatrix13protocol__mbt6notion38rewrite__notion__markdown__links__core as rewriteNotionMarkdownLinksCore, _M0FP37xmatrix13protocol__mbt6notion30parse__notion__export__entries as parseNotionExportEntries, _M0FP37xmatrix13protocol__mbt6notion27notion__object__title__json as notionObjectTitleJson, _M0FP37xmatrix13protocol__mbt6notion31notion__rich__text__plain__json as notionRichTextPlainJson, _M0FP37xmatrix13protocol__mbt6notion38notion__rich__text__to__markdown__json as notionRichTextToMarkdownJson, _M0FP37xmatrix13protocol__mbt6notion37format__notion__property__value__json as formatNotionPropertyValueJson, _M0FP37xmatrix13protocol__mbt6notion44notion__page__properties__to__markdown__json as notionPagePropertiesToMarkdownJson, _M0FP37xmatrix13protocol__mbt6notion36notion__database__to__markdown__json as notionDatabaseToMarkdownJson, _M0FP37xmatrix13protocol__mbt6notion34notion__blocks__to__markdown__json as notionBlocksToMarkdownJson }
//# sourceMappingURL=notion.js.map
